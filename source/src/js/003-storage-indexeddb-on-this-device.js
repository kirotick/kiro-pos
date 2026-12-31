  // ---------- storage (IndexedDB on this device) ----------
  var DB_VERSION = 2;
  var DB = {
    db: null,
    open: function () {
      var self = this;
      return new Promise(function (resolve) {
        var req;
        try { req = indexedDB.open('kiro-pos', DB_VERSION); } catch (e) { return resolve(false); }
        // Versioned migrations. Each step only ever adds things; it never deletes or rewrites saved data.
        req.onupgradeneeded = function (ev) {
          var d = req.result;
          var tx = req.transaction;
          var from = ev.oldVersion || 0;
          if (from < 1) {
            if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
            if (!d.objectStoreNames.contains('orders')) d.createObjectStore('orders', { keyPath: 'id' });
            if (!d.objectStoreNames.contains('audit')) d.createObjectStore('audit', { keyPath: 'id' });
          }
          if (from < 2) {
            // v2: look up bills by their number quickly (used by search and GST checks).
            var orders = tx.objectStore('orders');
            if (!orders.indexNames.contains('byInvoice')) orders.createIndex('byInvoice', 'invoiceNo', { unique: false });
          }
        };
        req.onsuccess = function () {
          self.db = req.result;
          // Another tab or a newer KIRO needs to upgrade or delete the database: let go at once,
          // so the upgrade is never stuck behind this window.
          self.db.onversionchange = function () {
            try { self.db.close(); } catch (e) { /* already closed */ }
            self.db = null;
            UI.storageError = 'KIRO was updated in another window. Close this window and open KIRO again to keep working.';
            render();
          };
          resolve(true);
        };
        req.onerror = function () { resolve(false); };
        req.onblocked = function () {
          // Another open window is still holding the old version. Tell the cashier instead of waiting forever.
          UI.storageError = 'Another KIRO window is open on this device. Close the other windows, then reload this one.';
          resolve(false);
        };
      });
    },
    readAll: function () {
      var db = this.db;
      if (!db) return Promise.resolve({ kv: {}, orders: [], audit: [] });
      return new Promise(function (resolve, reject) {
        var out = { kv: {}, orders: [], audit: [] };
        var tx = db.transaction(['kv', 'orders', 'audit'], 'readonly');
        var cur = tx.objectStore('kv').openCursor();
        cur.onsuccess = function () { var c = cur.result; if (c) { out.kv[c.key] = c.value; c.continue(); } };
        var o = tx.objectStore('orders').getAll();
        o.onsuccess = function () { out.orders = o.result || []; };
        var a = tx.objectStore('audit').getAll();
        a.onsuccess = function () { out.audit = a.result || []; };
        tx.oncomplete = function () { resolve(out); };
        tx.onerror = function () { reject(tx.error); };
      });
    },
    // Several changes in one transaction: they all save, or none do.
    write: function (ops) {
      var db = this.db;
      if (!db) return Promise.reject(new Error('Storage is not available on this device'));
      return new Promise(function (resolve, reject) {
        var tx;
        try {
          var stores = ops.map(function (o) { return o.store; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
          tx = db.transaction(stores, 'readwrite');
          ops.forEach(function (o) {
            var st = tx.objectStore(o.store);
            if (o.del) st.delete(o.key);
            else if (o.store === 'kv') { if (o.value !== undefined) st.put(JSON.parse(JSON.stringify(o.value)), o.key); }   // a list this backup does not have: nothing to save
            else st.put(JSON.parse(JSON.stringify(o.value)));
          });
        } catch (e) {
          // A synchronous failure (for example a full disk) must still reach the caller as a rejected save.
          try { if (tx) tx.abort(); } catch (e2) { /* already finished */ }
          return reject(e);
        }
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error || new Error('Save failed')); };
        tx.onabort = function () { reject(tx.error || new Error('Save stopped')); };
      });
    },
    clearAll: function () {
      var db = this.db;
      if (!db) return Promise.resolve();
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(['kv', 'orders', 'audit'], 'readwrite');
        ['kv', 'orders', 'audit'].forEach(function (n) { tx.objectStore(n).clear(); });
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    }
  };

  var chain = Promise.resolve();
  var failing = false;
  // Waits for the device. Resolves only when the write has really finished.
  // View-only sign-ins (auditor): their own attendance marks and the activity log are saved; nothing else.
  function viewOnlyBlocks(ops) {
    if (typeof viewOnly !== 'function' || !viewOnly()) return false;
    return (ops || []).some(function (o) { return !(o.store === 'audit' || (o.store === 'kv' && (o.key === 'attMarks' || o.key === 'attendance' || o.key === '__probe'))); });
  }
  function viewOnlyRefuse() {
    toast('You signed in as an auditor: you can look, but not change anything. Nothing was saved.');
    refreshData(false);   // put the screen back to what is saved
  }
  function saveAll(ops) {
    if (viewOnlyBlocks(ops)) { viewOnlyRefuse(); return Promise.reject(new Error('This sign-in can only look. Nothing was saved.')); }
    var run = chain.then(function () { return DB.write(ops); });
    chain = run.catch(function () { /* keep the queue moving; the caller handles the error */ });
    return run.then(function () {
      if (failing) { failing = false; UI.storageError = null; render(); }
    }, function (err) {
      failing = true;
      UI.storageError = 'This device cannot save right now, so new bills are paused. Free some space or close other apps. Your bills are safe on screen.';
      render();
      scheduleRetry();
      throw err;
    });
  }
  // While the device cannot save, try again every few seconds. Stops as soon as a save works.
  var retryTimer = null;
  function scheduleRetry() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(function () {
      if (!failing) return;
      // A tiny probe write: if it succeeds, the device can save again and the banner clears.
      DB.write([{ store: 'kv', key: '__probe', value: { at: nowIso() } }]).then(function () {
        failing = false; UI.storageError = null; render();
      }, function () { scheduleRetry(); });
    }, 3000);
  }
  // Refresh (owner request 7 Dec 2026): reload everything saved on this device, after any save still in progress,
  // so screens show changes made in another tab or window. Runs by itself every minute when nobody is typing.
  // Other phones and tablets appear only after the online database is switched on.
  function refreshData(manual) {
    if (UI.refreshing) return chain;
    if (manual) { UI.refreshing = true; render(); }
    return chain.then(function () { return DB.readAll(); }).then(function (all) {
      var before = JSON.stringify([S.orders, S.audit.length, KV_KEYS.map(function (k) { return S[k]; })]);
      KV_KEYS.forEach(function (k) { if (all.kv[k] !== undefined) S[k] = all.kv[k]; });
      var split = validOrders(all.orders); S.orders = split.good; UI.damaged = split.bad; S.audit = all.audit || [];
      window.__kiro.S = S;
      var changed = before !== JSON.stringify([S.orders, S.audit.length, KV_KEYS.map(function (k) { return S[k]; })]);
      UI.lastRefresh = Date.now(); UI.refreshing = false;
      if (manual || changed) render();
      if (manual) toast(changed ? 'Updated. New changes loaded.' : 'Up to date at ' + tFmt.format(new Date()) + '.');
    }).catch(function (e) { UI.refreshing = false; if (manual) { render(); toast('Could not refresh. Try again.'); } console.error(e); });
  }
  setInterval(function () {
    if (document.hidden || !S.settings || UI.sheet || UI.refreshing) return;
    if (UI.screen === 'order' || UI.screen === 'collect') return;
    var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    refreshData(false);
  }, 60000);
  function persist(ops) {
    if (viewOnlyBlocks(ops)) { viewOnlyRefuse(); return chain; }
    chain = chain.then(function () { return DB.write(ops); }).then(function () {
      if (UI.storageError) { UI.storageError = null; render(); }
    }).catch(function (err) {
      console.error(err);
      UI.storageError = 'This device could not save the last change. Keep the app open and download a backup from More.';
      render();
    });
    return chain;
  }
  function kvOp(key) { return { store: 'kv', key: key, value: S[key] }; }
  function orderOp(o) { return { store: 'orders', value: o }; }
  function auditOp(action, detail, order) {
    var entry = { id: uid(), at: nowIso(), action: action, detail: detail || '', orderId: order ? order.id : null, billNo: order ? order.invoiceNo : null, device: S.settings ? S.settings.device.name : '', by: UI.user ? UI.user.name : '' };
    S.audit.push(entry);
    return { store: 'audit', value: entry };
  }
