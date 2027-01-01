  // ---------- cloud sync (roadmap P0-1, 27 Dec 2026) ----------
  // Every save on this device still goes to the device first, so billing never waits for the internet. When the
  // device is signed in to the shop and online, the changes are also sent to the shop's online database
  // (pos_push, migration 0024), and changes made on the shop's other devices are brought in (pos_pull).
  // Rules:
  //   - Each bill, dish, table, booking... is one record with a version number. The server refuses an edit made from
  //     an old version and sends its copy back. Bills: the newer edit (updatedAt) wins. Other records: the last
  //     device to send wins.
  //   - Bill and KOT counters merge (highest number wins). Each device keeps its own bill series (Settings > This
  //     counter), so two devices never make the same number. If two devices do share a series, the server refuses
  //     the second bill and this device shows how to fix it.
  //   - This device's name, bill series, printer, theme, PINs and the staff list stay on this device.
  //   - Nothing is pulled in while a bill is open on screen; it comes in as soon as the bill is closed.
  //   - What is waiting to be sent is kept on the device ('__sync'), so it survives a closed app or a power cut.
  var SY = { st: null, busy: false, timer: null, every: null, err: '', at: 0, taken: null, refused: 0, client: null, raw: null, saveT: null };
  var SY_ROW_KIND = /^[a-zA-Z][a-zA-Z0-9]{0,31}$/;
  // Kept on this device only. PINs never leave the device: every person in the shop can read the shop's synced
  // records, and a 4-digit PIN check value is quick to break. The staff list (with PINs) stays on each device too.
  var SY_LOCAL_SETTINGS = ['device', 'theme', 'print', 'pin'];
  var SY_LOCAL_LISTS = ['staff', 'channels'];   // channels: delivery-platform links can carry private tokens
  // The shop this device syncs with: the cloud sign-in's shop, or (on every live device) the shop this device was
  // linked to by sign-in, owner code or KIRO QR (kiro-link). Fixed 27 Dec 2026: v3.8.0 waited for the cloud sign-in,
  // which live builds do not use, so devices never synced.
  function syLinked() { var l = typeof kiroLink === 'function' ? kiroLink() : null; return l && /^[0-9a-f-]{36}$/i.test(l.companyId || '') ? l : null; }
  function syCompany() { return (UI.cloudUser && UI.cloud && UI.cloud.company && UI.cloud.company.id) || (syLinked() && syLinked().companyId) || null; }
  function syOn() {
    if (!DB.db || !S.settings || !syCompany()) return false;
    if (UI.cloudUser && UI.cloud && UI.cloud.company) return !!(CLOUD_OK || SY.client) && typeof planActive === 'function' && planActive(UI.cloud);
    return !!syLinked();            // the server refuses changes from a shop whose plan has ended
  }
  function syHash(x) {
    var s = JSON.stringify(x === undefined ? null : x), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + '.' + s.length;
  }
  function syKey(kind, id) { return kind + '\u0001' + id; }
  function syKinds() { return KV_KEYS.filter(function (k) { return SY_ROW_KIND.test(k) && SY_LOCAL_LISTS.indexOf(k) < 0; }); }
  function syElemId(e) { return e && typeof e.id === 'string' && e.id && e.id.length <= 80 ? e.id : 'h' + syHash(e).replace('.', ''); }
  function sySettingsOut(s) {
    var o = JSON.parse(JSON.stringify(s || {}));
    SY_LOCAL_SETTINGS.forEach(function (k) { delete o[k]; });
    return o;
  }
  // The records one list of the app makes: a list becomes one record per entry, anything else one record '_'.
  function syRecs(k) {
    var v = S[k], out = {};
    if (v === undefined || v === null) return out;
    if (Array.isArray(v)) v.forEach(function (e) { out[syElemId(e)] = e; });
    else if (k === 'counters') out._ = v;
    else if (k === 'settings') out._ = { v: sySettingsOut(v) };
    else out._ = { v: v };
    return out;
  }
  function syVer(kind, id) { var m = SY.st.v[kind]; return m && m[id]; }
  function sySetVer(kind, id, ver, h) { (SY.st.v[kind] = SY.st.v[kind] || {})[id] = [ver, h]; }
  function syQueue(kind, id, data, deleted) {
    var h = deleted ? '-' : syHash(data), cur = syVer(kind, id);
    var k = syKey(kind, id);
    if (cur && cur[1] === h) { delete SY.st.out[k]; return; }
    SY.st.out[k] = { kind: kind, id: id, data: deleted ? {} : data, deleted: !!deleted, h: h };
  }
  function syDiffKey(k) {
    var recs = syRecs(k), known = SY.st.v[k] || {};
    Object.keys(recs).forEach(function (id) { syQueue(k, id, recs[id], false); });
    Object.keys(known).forEach(function (id) { if (!(id in recs) && known[id][1] !== '-') syQueue(k, id, null, true); });
  }
  // Called after every save on this device: works out what changed and queues it.
  function syNote(ops) {
    if (!SY.st || SY.st.company !== syCompany()) return;
    var keys = {};
    (ops || []).forEach(function (o) {
      if (o.store === 'kv') { if (syKinds().indexOf(o.key) >= 0) keys[o.key] = 1; }
      else if (o.store === 'orders') { if (o.del) syQueue('order', o.key, null, true); else if (o.value && o.value.id) syQueue('order', o.value.id, o.value, false); }
      else if (o.store === 'audit' && o.value && o.value.id && !syVer('audit', o.value.id)) syQueue('audit', o.value.id, o.value, false);
    });
    Object.keys(keys).forEach(syDiffKey);
    sySaveSoon(); sySoon(250);   // send within a quarter second (owner 29 Dec 2026: devices must keep up)
  }
  // Checks everything against what was last sent. The first time: every bill and activity entry. After that only
  // the last 3 days (older ones were sent before; any later edit to them is noted when it is saved).
  function syFull(all) {
    var cut = all ? 0 : Date.now() - 3 * 864e5;
    syKinds().forEach(syDiffKey);
    S.orders.forEach(function (o) { if (all || new Date(o.updatedAt || o.createdAt || 0).getTime() > cut) syQueue('order', o.id, o, false); });
    S.audit.forEach(function (e) { if (!syVer('audit', e.id) && (all || new Date(e.at || 0).getTime() > cut)) syQueue('audit', e.id, e, false); });
  }
  function syWaiting() { return SY.st ? Object.keys(SY.st.out).length : 0; }
  // Keep the sync notes small: bills and activity older than 3 days drop their version note. If one of them is
  // changed later, the server answers "changed since" with its version and the change is sent again with it.
  function syPrune() {
    var cut = Date.now() - 3 * 864e5, keep = {};
    S.orders.forEach(function (o) { if (new Date(o.updatedAt || o.createdAt || 0).getTime() > cut) keep[o.id] = 1; });
    S.audit.forEach(function (e) { if (new Date(e.at || 0).getTime() > cut) keep['a' + e.id] = 1; });
    ['order', 'audit'].forEach(function (kind) {
      var m = SY.st.v[kind]; if (!m) return;
      Object.keys(m).forEach(function (id) {
        if (SY.st.out[syKey(kind, id)]) return;
        if (!keep[kind === 'order' ? id : 'a' + id]) delete m[id];
      });
    });
  }
  function sySave() {
    clearTimeout(SY.saveT); SY.saveT = null;
    if (!SY.st || !SY.raw) return Promise.resolve();
    return SY.raw.call(DB, [{ store: 'kv', key: '__sync', value: SY.st }]).catch(function (e) { console.error(e); });
  }
  function sySaveSoon() { if (!SY.saveT) SY.saveT = setTimeout(sySave, 400); }
  function sySoon(ms) { clearTimeout(SY.timer); SY.timer = setTimeout(syRun, ms); }

  // Local merge of counters, same rule as the server: the higher number wins for each series.
  function syMergeCounters(a, b) {
    var out = JSON.parse(JSON.stringify(a || {}));
    Object.keys(b || {}).forEach(function (g) {
      var bv = b[g];
      if (bv && typeof bv === 'object' && !Array.isArray(bv)) {
        var o = out[g] && typeof out[g] === 'object' ? out[g] : (out[g] = {});
        Object.keys(bv).forEach(function (k) { if (typeof bv[k] === 'number' && !(typeof o[k] === 'number' && o[k] >= bv[k])) o[k] = bv[k]; });
      } else if (!(g in out)) out[g] = bv;
    });
    return out;
  }
  function syGetClient() {
    if (SY.client) return Promise.resolve(SY.client);
    return UI.cloudUser && CLOUD_OK ? cloudClient() : ownClient();   // ownClient: this device's own sign-in (kiro-device-auth)
  }
  function syRpc(name, args) {
    return syGetClient().then(function (c) { return c.rpc(name, args); }).then(function (r) {
      if (r && r.error) throw new Error(r.error.message || String(r.error));
      return r ? r.data : null;
    });
  }

  // ---------- bringing in changes from other devices ----------
  function syEditing() {
    var a = document.activeElement;
    return UI.screen === 'order' || UI.screen === 'collect' || !!UI.sheet || !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  function syApply(rows) {
    var ops = [], dirty = {}, changed = false, kinds = syKinds();
    rows.forEach(function (r) {
      if (SY.protect && r.kind === 'order' && r.id === SY.protect) { SY.skipped = true; return; }
      var k = syKey(r.kind, r.id), have = syVer(r.kind, r.id);
      if (SY.st.out[k]) return;                          // this device has its own change waiting: it is sent first
      if (have && have[0] >= r.version) return;          // already have this version
      var h = r.deleted ? '-' : syHash(r.data);
      if (r.kind === 'order') {
        var i = S.orders.findIndex(function (o) { return o.id === r.id; });
        if (r.deleted) { if (i >= 0) { S.orders.splice(i, 1); ops.push({ store: 'orders', del: true, key: r.id }); changed = true; } }
        else if (isUsableOrder(r.data) && r.data.id === r.id) {
          var mine = i >= 0 ? S.orders[i] : null;
          if (!mine || syHash(mine) !== h) { if (i >= 0) S.orders[i] = r.data; else S.orders.push(r.data); ops.push({ store: 'orders', value: r.data }); changed = true; }
        } else return;                                   // a damaged bill is never brought in
      } else if (r.kind === 'audit') {
        if (!r.deleted && r.data && r.data.id === r.id && !S.audit.some(function (e) { return e.id === r.id; })) { S.audit.push(r.data); ops.push({ store: 'audit', value: r.data }); changed = true; }
      } else if (kinds.indexOf(r.kind) >= 0) {
        var K = r.kind;
        if (Array.isArray(S[K]) || (S[K] == null && r.id !== '_')) {
          var list = S[K] = Array.isArray(S[K]) ? S[K] : [];
          var j = list.findIndex(function (e) { return syElemId(e) === r.id; });
          if (r.deleted) { if (j >= 0) { list.splice(j, 1); dirty[K] = 1; } }
          else if (r.data && typeof r.data === 'object') { if (j >= 0) list[j] = r.data; else list.push(r.data); dirty[K] = 1; }
        } else if (r.id === '_' && !r.deleted && r.data) {
          if (K === 'counters') { S.counters = syMergeCounters(S.counters, r.data); h = syHash(S.counters) === h ? h : syHash(r.data); }
          else if (K === 'settings') {
            var keep = {}; SY_LOCAL_SETTINGS.forEach(function (x) { if (S.settings && x in S.settings) keep[x] = S.settings[x]; });
            S.settings = Object.assign({}, r.data.v || {}, keep);
          } else S[K] = r.data.v;
          dirty[K] = 1;
        }
      } else return;                                     // a kind this version of KIRO does not know
      sySetVer(r.kind, r.id, r.version, h);
    });
    Object.keys(dirty).forEach(function (K) { ops.push({ store: 'kv', key: K, value: S[K] }); changed = true; });
    // The counters merged in may be ahead of or behind this device: queue the merged copy if it differs.
    if (dirty.counters) syDiffKey('counters');
    if (!ops.length) return Promise.resolve(false);
    return SY.raw.call(DB, ops).then(function () { window.__kiro.S = S; return changed; });
  }
  function syPull() {
    var since = SY.st.cursor ? new Date(new Date(SY.st.cursor).getTime() - 10000).toISOString() : null, pages = 0, any = false;
    function page() {
      return syRpc('pos_pull', { p_company: SY.st.company, p_since: since, p_limit: 500 }).then(function (r) {
        pages++;
        return syApply((r && r.rows) || []).then(function (ch) {
          any = any || ch;
          if (r && r.next) { SY.st.cursor = r.next; since = r.next; }
          if (r && r.more && pages < 40) return page();
        });
      });
    }
    return page().then(function () { return any; });
  }

  // ---------- sending this device's changes ----------
  function syPush() {
    var rounds = 0;
    function round() {
      var keys = Object.keys(SY.st.out).slice(0, 200);
      if (!keys.length || rounds++ >= 10) return Promise.resolve();
      var sent = keys.map(function (k) { return SY.st.out[k]; });
      var body = sent.map(function (c) { var v = syVer(c.kind, c.id); return { kind: c.kind, id: c.id, data: c.data, deleted: c.deleted, base_version: v ? v[0] : 0 }; });
      return syRpc('pos_push', { p_company: SY.st.company, p_changes: body, p_device: (S.settings.device && S.settings.device.name) || '' }).then(function (r) {
        var byKey = {}; sent.forEach(function (c) { byKey[syKey(c.kind, c.id)] = c; });
        var done = function (kind, id) { var k = syKey(kind, id), c = byKey[k]; if (c && SY.st.out[k] === c) delete SY.st.out[k]; return c; };
        var later = [];
        if ((r.applied || []).length) SY.sent = true;
        (r.applied || []).forEach(function (a) {
          var c = done(a.kind, a.id); if (!c) return;
          if (a.kind === 'counters' && a.data) {
            S.counters = syMergeCounters(S.counters, a.data);
            sySetVer(a.kind, a.id, a.version, syHash(a.data));
            later.push({ store: 'kv', key: 'counters', value: S.counters });
          } else sySetVer(a.kind, a.id, a.version, c.h);
        });
        (r.conflicts || []).forEach(function (x) {
          var k = syKey(x.kind, x.id), c = byKey[k]; if (!c || SY.st.out[k] !== c) return;
          if (x.server_version == null) { sySetVer(x.kind, x.id, 0, ''); return; }       // the server never had it: send as new
          if (x.kind === 'order' && !x.server_deleted && x.server_data && !c.deleted &&
              String(x.server_data.updatedAt || '') > String((c.data && c.data.updatedAt) || '')) {
            delete SY.st.out[k];                                                           // the other device's edit is newer
            sySetVer(x.kind, x.id, x.server_version - 1, '');
            syApplyLater.push({ kind: x.kind, id: x.id, data: x.server_data, version: x.server_version, deleted: false });
            return;
          }
          sySetVer(x.kind, x.id, x.server_version, '');                                   // this edit wins: send again on that version
        });
        (r.refused || []).forEach(function (x) {
          var c = done(x.kind, x.id); if (!c) return;
          sySetVer(x.kind, x.id, (syVer(x.kind, x.id) || [0])[0], c.h);                   // never send the same refused change again
          SY.refused++;
          if (x.reason === 'bill_number_taken') SY.taken = x.invoice_no || 'a bill number';
          console.warn('KIRO sync: not saved online', x.kind, x.id, x.reason);
        });
        var w = later.filter(Boolean);
        var p = w.length ? SY.raw.call(DB, w) : Promise.resolve();
        return p.then(function () {
          var take = syApplyLater.splice(0);
          return take.length ? syApply(take) : null;
        }).then(round);
      });
    }
    return round();
  }
  var syApplyLater = [];

  function syStart() {
    var co = syCompany();
    if (SY.st && SY.st.company === co) return Promise.resolve(false);
    return DB.readAll().then(function (all) {
      var st = all.kv.__sync;
      if (st && st.company === co && st.v && st.out) { SY.st = st; syFull(false); return false; }
      // First time this device syncs with this shop: bring in what the shop already has, then send what is only here.
      SY.st = { company: co, cursor: null, v: {}, out: {}, first: true };
      return true;
    });
  }
  // The reason in plain words, for the strip and the Sync check.
  function syWhy(m) {
    m = String(m || '');
    // Not logged in to the server any more (a sign-out elsewhere, or an expired login): the server sees a stranger.
    SY.noAuth = /permission denied for function|not authenticated|JWT|jwt|401/i.test(m);
    if (SY.noAuth) return 'This device is no longer logged in, so changes are not shared. Bills on this device stay safe.';
    if (/not_allowed/.test(m)) return 'This device is signed in with a login that is not part of this shop. Log out, then log in with this shop\u2019s owner or staff login.';
    if (/plan_ended/.test(m)) return 'This shop\u2019s plan has ended, so changes are not sent. Renew the plan to sync again.';
    if (/JWT|jwt|401|session|token/i.test(m)) return 'The sign-in on this device has expired. Log out, then log in again.';
    if (/fetch|network|Failed|timeout|Load failed/i.test(m)) return 'Could not reach the online database. KIRO tries again by itself.';
    return 'Could not sync (' + m.slice(0, 80) + '). KIRO tries again by itself.';
  }
  function syRun() {
    clearTimeout(SY.timer); SY.timer = null;
    if (SY.busy || !syOn()) return Promise.resolve();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { SY.err = 'offline'; return Promise.resolve(); }
    SY.busy = true;
    var changed = false;
    return syStart().then(function () {
      if (SY.st.first) {
        if (syEditing()) return null;
        return syPull().then(function (ch) { changed = ch; syFull(true); SY.st.first = false; return syPush(); });
      }
      // A refused send must never stop this device from receiving: fetch anyway, then report the send problem.
      var pushErr = null;
      return syPush().catch(function (e) { pushErr = e; }).then(function () {
        // Keep fetching while someone works here; only the order open on this device is left alone until they leave it.
        SY.protect = syEditing() ? UI.orderId || null : null; SY.skipped = false;
        var from = SY.st.cursor;
        return syPull().then(function (ch) {
          changed = ch;
          if (SY.skipped) { SY.st.cursor = from; SY.again = true; }   // fetch that order again once it is closed here
          SY.protect = null;
          if (pushErr) throw pushErr;
        });
      });
    }).then(function () {
      SY.err = ''; SY.why = ''; SY.at = Date.now(); syPrune();
      return sySave();
    }, function (e) {
      SY.err = (e && e.message) || 'error';
      SY.why = syWhy(SY.err);
      if (/not_allowed/.test(SY.err) && window.__kiroDsCheck) window.__kiroDsCheck(true);   // signed out on another device, or the monthly sign-in
      console.error('KIRO sync', e);
      return sySave();
    }).then(function () {
      SY.busy = false;
      if (changed || SY.taken) { if (syTyping()) SY.needRender = true; else render(); }
      else if (typeof sideOn === 'function' && document.getElementById('erp-sync')) syPaint();
      if (!SY.err && SY.sent) { SY.sent = false; syNudge(); }
      if (SY.err !== 'offline') syLive();                  // stay on the live link even while sending is refused
      if (SY.err && SY.err !== 'offline' && !SY.shown) { SY.shown = true; if (syTyping()) SY.needRender = true; else render(); }
      if (!SY.err && SY.shown) { SY.shown = false; if (syTyping()) SY.needRender = true; else render(); }
      if (syWaiting() && !SY.err) sySoon(3000);
      else if (SY.again && !syEditing()) { SY.again = false; sySoon(100); }
    });
  }

  // Every save on the device is noted for sending (the sync's own saves are not).
  SY.raw = DB.write;
  DB.write = function (ops) {
    var p = SY.raw.call(DB, ops);
    return p.then(function (v) { try { if (syOn()) syNote(ops); } catch (e) { console.error(e); } return v; });
  };
  SY.every = setInterval(function () { if (!document.hidden) syRun(); }, 10000);   // a safety net; the live channel is the fast way
  // ---------- live channel (owner 29 Dec 2026): the moment one device saves, the others fetch ----------
  // Supabase Realtime, private channel "kiro-shop:<shop id>" (rules in migration 0028: only that shop's people). It
  // carries no shop data, only "changed" and the speed check's ping/pong; the data still comes through pos_pull.
  SY.me = Math.random().toString(36).slice(2, 10);
  // Also waits while the Home board is being arranged (a redraw mid-drag dropped the card being moved, 1 Jan 2027).
  function syTyping() { var a = document.activeElement; return !!UI.sheet || !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || (typeof BOARD !== 'undefined' && BOARD.edit && UI.screen === 'home'); }
  setInterval(function () { if (SY.needRender && !syTyping()) { SY.needRender = false; render(); } if (SY.again && !syEditing() && !SY.busy) { SY.again = false; syRun(); } }, 700);
  function syDevName() { return ((S.settings && S.settings.device && S.settings.device.name) || 'A device') + (UI.user && UI.user.name ? ' \u00b7 ' + UI.user.name : ''); }
  function syLive() {
    var co = SY.st && SY.st.company;
    if (!co || (SY.ch && SY.chCo === co && SY.liveState !== 'CLOSED' && SY.liveState !== 'CHANNEL_ERROR' && SY.liveState !== 'TIMED_OUT')) return;
    if (SY.liveBusy || Date.now() < (SY.liveRetry || 0)) return;
    SY.liveBusy = true;
    syGetClient().then(function (c) {
      if (!c || !c.channel) { SY.liveBusy = false; return; }
      return c.auth.getSession().then(function (r) {
        var tok = r && r.data && r.data.session && r.data.session.access_token;
        if (!tok) { SY.liveBusy = false; return; }
        try { if (SY.ch) c.removeChannel(SY.ch); } catch (e) { /* old channel already gone */ }
        c.realtime.setAuth(tok);
        SY.chCo = co; SY.cl = c;
        SY.ch = c.channel('kiro-shop:' + co, { config: { private: true, broadcast: { self: false } } })
          .on('broadcast', { event: 'changed' }, function (m) { SY.nudgedAt = Date.now(); if (!m || !m.payload || m.payload.from !== SY.me) sySoon(15); })
          .on('broadcast', { event: 'session-ended' }, function () { if (window.__kiroDsCheck) window.__kiroDsCheck(true); })
          .on('broadcast', { event: 'ping' }, function (m) {
            var p = m && m.payload; if (!p || p.from === SY.me) return;
            SY.ch.send({ type: 'broadcast', event: 'pong', payload: { to: p.from, id: p.id, from: SY.me, name: syDevName() } });
          })
          .on('broadcast', { event: 'pong' }, function (m) {
            var p = m && m.payload; if (!p || p.to !== SY.me || !SY.check || p.id !== SY.check.id) return;
            if (!SY.check.got[p.from]) { SY.check.got[p.from] = { name: p.name, ms: Math.round(performance.now() - SY.check.t0) }; syCheckPaint(); }
          })
          .subscribe(function (status) {
            SY.liveState = status; SY.liveBusy = false;
            if (status === 'SUBSCRIBED' && SY.say && SY.say.length) SY.say.splice(0).forEach(function (x) { SY.ch.send({ type: 'broadcast', event: x[0], payload: x[1] }); });
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') SY.liveRetry = Date.now() + 5000;
            if (document.getElementById('sy-check')) syCheckPaint();
          });
      });
    }).catch(function () { SY.liveBusy = false; SY.liveRetry = Date.now() + 5000; });
  }
  function syNudge() {
    if (SY.ch && SY.liveState === 'SUBSCRIBED') SY.ch.send({ type: 'broadcast', event: 'changed', payload: { from: SY.me, at: Date.now() } });
  }
  // ---------- Sync check: how fast this device reaches the server and the shop's other devices ----------
  function syMs(ms) { return '<b class="sy-ms ' + (ms <= 300 ? 'ok' : ms <= 500 ? 'mid' : 'slow') + '">' + ms + ' ms</b>'; }
  function syCheckBody() {
    var k = SY.check || {}, live = SY.liveState === 'SUBSCRIBED', got = k.got || {}, ids = Object.keys(got);
    return '<div id="sy-check" class="form">' +
      '<p class="t2" style="margin:0">Half a second is 500 ms. Green is under 300 ms.</p>' +
      '<dl class="sy-dl"><dt>Live link to your devices</dt><dd>' + (live ? '<b class="sy-ms ok">On</b>' : SY.liveState ? esc(SY.liveState === 'SUBSCRIBED' ? 'On' : 'Connecting…') : 'Connecting…') + '</dd>' +
      '<dt>This device to the server</dt><dd>' + (k.server == null ? (k.t0 ? 'Checking…' : '—') : k.server < 0 ? 'Not reached' : syMs(k.server)) + '</dd>' +
      (SY.err && SY.err !== 'offline' ? '<dt>Problem</dt><dd><b class="sy-ms slow">' + esc(SY.why || 'Not synced') + '</b></dd>' : '') +
      '<dt>Last full sync</dt><dd>' + (SY.at ? esc(new Date(SY.at).toLocaleTimeString()) : '—') + '</dd></dl>' +
      '<h3 class="km-h" style="margin:4px 0 0">Other devices of this shop</h3>' +
      (ids.length ? '<ul class="sy-devs">' + ids.map(function (i) { return '<li><span>' + esc(got[i].name) + '</span>' + syMs(got[i].ms) + '</li>'; }).join('') + '</ul>'
        : '<p class="t2" style="margin:0">' + (k.t0 && performance.now() - k.t0 < 3000 ? 'Asking the other devices…' : 'No other device answered. Open KIRO on them, signed in to this shop.') + '</p>') +
      '<p class="t2" style="margin:0">Each number is the time for a message to go to that device and come back.</p>' +
      '<button type="button" class="btn btn-primary block" data-act="syCheckRun">Check again</button>' +
      '<button type="button" class="btn block" data-act="syncNow">Sync now</button></div>';
  }
  function syCheckPaint() { var el = document.getElementById('sy-check'); if (el) el.outerHTML = syCheckBody(); }
  SHEETS.syCheck = function () { return { title: 'Sync check', body: syCheckBody() }; };
  ACT.syCheck = function () { openSheet('syCheck'); ACT.syCheckRun(); };
  ACT.syCheckRun = function () {
    syLive();
    var k = SY.check = { id: Math.random().toString(36).slice(2, 8), t0: performance.now(), got: {}, server: null };
    syCheckPaint();
    var t = performance.now();
    syRpc('pos_pull', { p_company: SY.st && SY.st.company, p_since: new Date().toISOString(), p_limit: 1 })
      .then(function () { if (SY.check === k) { k.server = Math.round(performance.now() - t); syCheckPaint(); } },
            function () { if (SY.check === k) { k.server = -1; syCheckPaint(); } });
    var ping = function () { if (SY.ch && SY.liveState === 'SUBSCRIBED') { k.t0 = performance.now(); SY.ch.send({ type: 'broadcast', event: 'ping', payload: { from: SY.me, id: k.id } }); } };
    if (SY.liveState === 'SUBSCRIBED') ping(); else setTimeout(ping, 1200);
    setTimeout(syCheckPaint, 3200);
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', function () { sySoon(500); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) sySoon(800); });
  }
  setTimeout(function () { sySoon(1500); }, 0);

  // ---------- what the people at the counter see ----------
  function syLine() {
    if (!syOn()) return null;
    var n = syWaiting();
    if (SY.err === 'offline' || (typeof navigator !== 'undefined' && navigator.onLine === false)) return { cls: 'off', t: 'Offline' + (n ? ' · ' + n + ' to send' : ''), tip: 'No internet. Bills are saved on this device and are sent when the internet is back.' };
    if (SY.err) return { cls: 'err', t: 'Not synced' + (n ? ' · ' + n + ' waiting' : ''), tip: (SY.why || 'Could not reach the online database. KIRO tries again by itself.') + ' Bills are safe on this device.' };
    if (n) return { cls: 'busy', t: 'Sending ' + n + '…', tip: 'Sending changes to your other devices.' };
    if (!SY.at) return { cls: 'busy', t: 'Syncing…', tip: 'Connecting to your other devices.' };
    var m = Math.floor((Date.now() - SY.at) / 60000);
    return { cls: 'ok', t: m < 1 ? 'Synced' : 'Synced ' + m + ' min ago', tip: 'All devices of this shop are up to date.' };
  }
  function syChip() {
    var l = syLine(); if (!l) return '';
    return '<button type="button" id="erp-sync" class="erp-sync ' + l.cls + '" data-act="syCheck" data-tip="' + esc(l.tip) + '" aria-label="' + esc(l.t + '. ' + l.tip + ' Click to check the sync speed.') + '"><i aria-hidden="true"></i><span>' + esc(l.t) + '</span></button>';
  }
  function syPaint() { var el = document.getElementById('erp-sync'); if (el) el.outerHTML = syChip(); }
  ACT.syncNow = function () { SY.err = ''; syPaint(); syRun().then(function () { toast(SY.err ? 'Could not sync now. KIRO will try again by itself.' : 'All synced.'); }); };
  ACT.syncSeries = function () { SY.taken = null; go('msettings'); };
  // On every screen (phones have no top-bar chip): a red strip when this device is not syncing, tap to see why.
  var bannerSyErr = banner;
  banner = function () {
    var b = bannerSyErr.apply(this, arguments);
    if (!syOn() || !SY.err || SY.err === 'offline') return b;
    return b + '<button type="button" class="sy-strip" data-act="' + (SY.noAuth && ACT.dsLogout ? 'dsLogout' : 'syCheck') + '" role="alert"><b>Not syncing with your other devices.</b> <span>' + esc(SY.why || '') + '</span> <u>' + (SY.noAuth && ACT.dsLogout ? 'Tap to log in again' : 'Tap to check') + '</u></button>';
  };
  // On computers and tablets the status sits in the top bar, just before the refresh button.
  var deskbarSy = deskbarHtml;
  deskbarHtml = function () { return deskbarSy.apply(this, arguments).replace('<div class="dright">', '<div class="dright">' + syChip()); };
  var deskSideSy = deskSideHtml;
  deskSideHtml = function () { return deskSideSy.apply(this, arguments).replace('<div class="dtop">', '<div class="dtop">' + syChip()); };
  var bannerSy = banner;
  banner = function () {
    var b = bannerSy.apply(this, arguments);
    if (!SY.taken) return b;
    return b + '<div class="banner" role="alert">Bill ' + esc(SY.taken) + ' was already made on another device, so it was not saved online. ' +
      'Give each device its own bill series in Settings &gt; This counter. <button type="button" class="linkbtn" data-act="syncSeries">Open Settings</button></div>';
  };
  // Tell the shop's other devices something (sent once this device is on the live channel).
  function sySay(ev, payload) {
    if (SY.ch && SY.liveState === 'SUBSCRIBED') SY.ch.send({ type: 'broadcast', event: ev, payload: payload || {} });
    else { (SY.say = SY.say || []).push([ev, payload || {}]); syLive(); }
  }
  window.__kiroSync = { st: function () { return SY.st; }, run: syRun, say: sySay, live: function () { return SY.liveState; }, me: function () { return SY.me; }, waiting: syWaiting, line: syLine, merge: syMergeCounters, hash: syHash,
    use: function (c) { SY.client = c; }, reset: function () { SY.st = null; SY.taken = null; SY.err = ''; SY.at = 0; } };
