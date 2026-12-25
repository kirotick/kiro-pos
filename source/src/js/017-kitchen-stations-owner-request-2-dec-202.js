  // ---------- kitchen stations (owner request 2 Dec 2026) ----------
  // A restaurant can run more than one kitchen (Tiffin, Main kitchen, Juice bar). Each station cooks some menu
  // categories. A station's screen shows only its dishes and its KOT slip lists only its dishes.
  // Categories not ticked for any station go to the first station. With 0 or 1 station, everything works as before.
  var KOT_ORDER = ['new', 'preparing', 'ready', 'served'];
  var STATION_ICONS = [['pot', 'Hot food'], ['plate', 'Tiffin'], ['utensils', 'Meals'], ['snow', 'Cold drinks'], ['box', 'Packing']];
  function stations() { return (S.settings && Array.isArray(S.settings.stations)) ? S.settings.stations : []; }
  function multiStation() { return stations().length >= 2; }
  function stationById(id) { return stations().filter(function (x) { return x.id === id; })[0] || null; }
  function stationName(id) { var x = stationById(id); return x ? x.name : 'Kitchen'; }
  function kItemCat(it) {
    var item = it.itemId ? itemById(it.itemId) : null;
    if (!item) for (var i = 0; i < S.items.length; i++) if (S.items[i].name === it.name) { item = S.items[i]; break; }
    return item ? item.categoryId : '';
  }
  function stationOfCat(c) { var st = stations(); if (!st.length) return ''; for (var i = 0; i < st.length; i++) if ((st[i].cats || []).indexOf(c) >= 0) return st[i].id; return st[0].id; }
  function stationOfItem(it) { return stationOfCat(kItemCat(it)); }
  function kotStations(k) { var out = []; k.items.forEach(function (it) { var x = stationOfItem(it); if (out.indexOf(x) < 0) out.push(x); }); return out; }
  // Status of a KOT for one station; KOTs from before stations existed follow the KOT's own status.
  function kSt(k, sid) { return (sid && k.st && k.st[sid]) || k.status; }
  // Moves one station (or, with no station, the whole KOT) to a new status. The KOT's own status is the
  // slowest station, so the bill screen says "cooking" until every kitchen is ready.
  function setKotStatus(k, sid, status) {
    var now = nowIso(), inv = multiStation() ? kotStations(k) : [];
    if (!sid || !inv.length) {
      k.status = status; k['at_' + status] = now;
      if (inv.length) { k.st = k.st || {}; k.st_at = k.st_at || {}; inv.forEach(function (x) { k.st[x] = status; k.st_at[x + ':' + status] = now; }); }
      return;
    }
    k.st = k.st || {}; k.st_at = k.st_at || {};
    inv.forEach(function (x) { if (!k.st[x]) k.st[x] = k.status; });
    k.st[sid] = status; k.st_at[sid + ':' + status] = now;
    var lo = Math.min.apply(null, inv.map(function (x) { return KOT_ORDER.indexOf(k.st[x]); }));
    var ns = KOT_ORDER[Math.max(0, lo)];
    if (ns !== k.status) { k.status = ns; k['at_' + ns] = now; }
  }
  // Which station this screen shows. Remembered on this device, so the Tiffin screen stays the Tiffin screen.
  function curStation() {
    if (!multiStation()) return '';
    var v = UI.kdStation;
    if (v == null) { try { v = localStorage.getItem('kiro.kdStation') || ''; } catch (e) { v = ''; } UI.kdStation = v; }
    return v && stationById(v) ? v : '';
  }
  function kotSlipHtml(o, k, sid, items, reprint) {
    items = items.filter(function (it) { return !it.cancelled; }).map(function (it) { return it.cxQty && it.unit !== 'kg' ? Object.assign({}, it, { qty: it.qty - it.cxQty }) : it; });
    var h = (sid ? '<div class="r-center r-big" style="font-size:20px">' + esc(stationName(sid).toUpperCase()) + '</div>' : '') +
      (o.token ? '<div class="r-center r-big" style="font-size:22px">TOKEN ' + o.token + '</div>' : '') + '<div class="r-center r-big">KOT ' + k.no + '</div><div class="r-center">' + esc(whereOf(o)) + ', ' + fmtTime(k.at) + '</div><div class="r-hr"></div>';
    items.forEach(function (it) {
      h += '<div class="r-big">' + (it.unit === 'kg' ? E.qtyLabel(it) : it.qty + ' x') + ' ' + esc(it.name + (it.variant ? ' (' + it.variant + ')' : '')) + '</div>';
      if (it.addons && it.addons.length) h += '<div>+ ' + esc(it.addons.join(', ')) + '</div>';
      if (it.note) h += '<div>Note: ' + esc(it.note) + '</div>';
    });
    if (k.note) h += '<div class="r-hr"></div><div>' + esc(k.note) + '</div>';
    if (reprint) h += REPRINT_MARK;
    return h;
  }
  // Cancel slip for kitchens that only have a printer (owner request 6 Dec 2026).
  // entries: [{ kno, name, variant, unit, qty, itemId }]; one slip per kitchen station when there are several.
  function cancelSlipHtml(o, entries, reason, whole, sid) {
    var h = '<div class="r-center r-big" style="font-size:24px;border:3px solid #000;padding:4px 0;margin-bottom:6px">*** CANCELLED ***</div>' +
      (sid ? '<div class="r-center r-big" style="font-size:20px">' + esc(stationName(sid).toUpperCase()) + '</div>' : '') +
      (o.token ? '<div class="r-center r-big" style="font-size:22px">TOKEN ' + o.token + '</div>' : '') +
      '<div class="r-center r-big">' + esc(whereOf(o)) + '</div>' +
      '<div class="r-center">KOT ' + uniq(entries.map(function (e) { return e.kno; })).join(', ') + ' · ' + fmtTime(nowIso()) + '</div>' +
      (whole ? '<div class="r-center r-bold" style="margin-top:4px">WHOLE ORDER CANCELLED</div>' : '') + '<div class="r-hr"></div>';
    entries.forEach(function (e) {
      h += '<div class="r-big">STOP ' + (e.unit === 'kg' ? E.qtyLabel(e) : e.qty + ' x') + ' ' + esc(e.name + (e.variant ? ' (' + e.variant + ')' : '')) + '</div>';
    });
    if (reason) h += '<div class="r-hr"></div><div>Reason: ' + esc(reason) + '</div>';
    if (UI.user && UI.user.name) h += '<div>By: ' + esc(UI.user.name) + '</div>';
    return h;
  }
  // Kitchen slips: one print job per kitchen printer when kitchens have their own printers, otherwise one job
  // with a page break between kitchens (as before).
  function printSlips(slips, html) {
    var byPrn = {}, order = [], allOk = true;
    slips.forEach(function (g) { var p = typeof printerFor === 'function' ? printerFor('kot', g[0]) : null, key = p ? p.id : '';
      if (!byPrn[key]) { byPrn[key] = []; order.push(key); } byPrn[key].push(g); });
    order.forEach(function (key) {
      var gs = byPrn[key];
      if (printHtml(gs.map(function (g, i) { return '<div class="r-slip"' + (i < gs.length - 1 ? ' style="break-after:page;page-break-after:always"' : '') + '>' + html(g) + '</div>'; }).join(''), 'kot', gs[0][0]) === false) allOk = false;
    });
    return allOk;
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function printCancel(o, entries, reason, whole, reprint) {
    if (!entries.length) return;
    o.cxPrintCount = (o.cxPrintCount || 0) + 1;
    try { persist([orderOp(o)]); } catch (e) {}
    var groups = multiStation() ? uniq(entries.map(function (e) { return stationOfItem(e); })) : [''];
    var slips = groups.map(function (x) { return [x, x ? entries.filter(function (e) { return stationOfItem(e) === x; }) : entries]; }).filter(function (g) { return g[1].length; });
    printSlips(slips, function (g) { return cancelSlipHtml(o, g[1], reason, whole, multiStation() ? g[0] : '') + (reprint ? REPRINT_MARK : ''); });
  }
  function kotAutoOn() { return !(S.settings && S.settings.kotAutoPrint === false); }
  function cancelPrintOn() { return !(S.settings && S.settings.kotCancelPrint === false); }
  // After a cancel: print the slip straight away when the setting is on; always offer a Print button too.
  function reprintCancel(o, kno) {
    var logs = (o.cxLog || []).filter(function (c) { return kno == null || c.entries.some(function (e) { return e.kno === kno; }); });
    if (!logs.length) return toast('No cancel slip for this order.');
    var all = [], reasons = [];
    logs.forEach(function (c) { c.entries.forEach(function (e) { if (kno == null || e.kno === kno) all.push(e); }); if (c.reason && reasons.indexOf(c.reason) < 0) reasons.push(c.reason); });
    printCancel(o, all, reasons.join('; '), logs.some(function (c) { return c.whole; }), true);
  }
  // Cancel notice for EVERYONE (owner request 6 Dec 2026): owner, manager, cashier, waiter and kitchen all hear the
  // cancel sound and see a red notice on whatever screen they are on, on this device and in other open tabs of it.
  function cxWhere(o) { var w = whereOf(o) || 'Order'; return o.type === 'dine_in' || !o.token ? w : 'Token #' + o.token + ' · ' + w.split(' #')[0]; }
  function cxSoundOn() { return !(S.settings && S.settings.cancelSound === false); }
  function cxNotify(n, fromOtherTab) {
    UI.cxNotes = (UI.cxNotes || []).filter(function (x) { return x.id !== n.id; }).concat([n]).slice(-6);
    UI.cxNoteSeen = UI.cxNoteSeen || {};
    if (!fromOtherTab) { try { if (window.kiroCxBc) window.kiroCxBc(n); } catch (e) {} }
    // The kitchen screen marks this cancel as known so it does not ring a second time for it.
    if (n.kid) { UI.kdCxKnown = UI.kdCxKnown || {}; UI.kdCxKnown[n.kid] = 1; }
    if (cxSoundOn()) kdQueue('cancel');
    cxNoteDraw();
    if (!fromOtherTab) cxSysNotify(n);
  }
  // Real phone / computer notification (owner request 6 Dec 2026), shown by the phone itself like WhatsApp,
  // once the person has allowed notifications for KIRO on that device. Same tag = one notification, never two.
  function cxSysState() {
    if (!('Notification' in window)) return 'none';
    try { return Notification.permission; } catch (e) { return 'none'; }
  }
  function cxSysNotify(n) {
    if (cxSysState() !== 'granted') return;
    var title = (/^Whole order/.test(n.text) ? 'Order cancelled' : 'Item cancelled') + ' · ' + n.where;
    var opt = { body: (n.kots ? 'KOT ' + n.kots + ' · ' : '') + n.text + (n.by ? ' · by ' + n.by : ''), tag: 'kiro-cx-' + n.id, renotify: true, requireInteraction: true, vibrate: [300, 150, 300], silent: false };
    UI.cxSysSent = (UI.cxSysSent || 0) + 1;
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(function (r) { if (r && r.showNotification) return r.showNotification(title, opt); new Notification(title, opt); }).catch(function () { try { new Notification(title, opt); } catch (e) {} });
      } else new Notification(title, opt);
    } catch (e) { /* this browser does not allow it here */ }
  }
  function cxSysAsk() {
    var st = cxSysState();
    if (st === 'none') return toast('This browser cannot show phone notifications here. Open KIRO from its own link or the Home Screen app, then try again.');
    if (st === 'denied') return toast('Notifications are blocked for KIRO. Turn them on in your phone or browser settings, then try again.');
    if (st === 'granted') return toast('Phone notifications are already on for this device.');
    try {
      var pr = Notification.requestPermission(function () {});
      if (pr && pr.then) pr.then(function (r) { render(); if (UI.sheet && UI.sheet.name === 'alerts') openSheet('alerts'); toast(r === 'granted' ? 'Phone notifications are on. Cancelled orders will now show as a phone notification.' : 'Notifications were not allowed.'); });
    } catch (e) { toast('This browser cannot show phone notifications here.'); }
  }
  window.kiroCxNotify = cxNotify;
  function cxNoteDraw() {
    var el = document.getElementById('cx-note');
    var list = (UI.cxNotes || []).filter(function (n) { return !(UI.cxNoteSeen || {})[n.id]; });
    // The kitchen screen has its own red bar; everywhere else this shows like a phone notification at the top.
    if (!list.length || UI.screen === 'kitchen' || !S.settings) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'cx-note'; el.setAttribute('role', 'alert'); document.body.appendChild(el); }
    el.innerHTML = list.slice(-3).reverse().map(function (n, i) {
      var title = /^Whole order/.test(n.text) ? 'Order cancelled' : 'Item cancelled';
      return '<button type="button" class="cxn-card' + (i ? ' cxn-under' : '') + '" data-act="cxNoteOk" aria-label="' + esc(title + ', ' + n.where + '. Tap to close') + '">' +
        '<span class="cxn-app" aria-hidden="true">K</span><span class="cxn-txt"><span class="cxn-top"><span class="cxn-name">KIRO</span><span class="cxn-when">' + esc(n.at ? fmtTime(n.at) : 'now') + '</span></span>' +
        '<span class="cxn-title">' + esc(title) + ' · ' + esc(n.where) + '</span><span class="cxn-body">' + (n.kots ? 'KOT ' + esc(n.kots) + ' · ' : '') + esc(n.text) + (n.by ? ' · by ' + esc(n.by) : '') + '</span></span></button>';
    }).join('') + (list.length > 3 ? '<span class="cxn-more">+' + (list.length - 3) + ' more</span>' : '');
  }
  function afterCancel(o, entries, reason, whole, msg) {
    if (entries.length) {
      o.cxLog = (o.cxLog || []).concat([{ at: nowIso(), reason: reason || '', whole: !!whole, by: UI.user ? UI.user.name : '', entries: entries }]);
      persist([orderOp(o)]);
      var kn = uniq(entries.map(function (e) { return e.kno; }));
      try { kdCancels(todayKey(), '').forEach(function (c) { UI.kdCxKnown = UI.kdCxKnown || {}; if (UI.kdCxKnown) UI.kdCxKnown[c.id] = 1; }); } catch (e) {}
      cxNotify({ id: o.id + ':' + o.cxLog.length, at: nowIso(), where: cxWhere(o), kots: kn.join(', '), by: UI.user ? UI.user.name : '',
        text: whole ? 'Whole order cancelled' : entries.map(function (e) { return (e.unit === 'kg' ? E.qtyLabel(e) : e.qty) + ' × ' + e.name + (e.variant ? ' (' + e.variant + ')' : ''); }).join(', ') + ' cancelled' });
    }
    var again = entries.length ? { label: 'Reprint slip', fn: function () { printCancel(o, entries, reason, whole, true); } } : null;
    if (entries.length && cancelPrintOn()) setTimeout(function () { printCancel(o, entries, reason, whole); }, 250);
    toast(msg + (entries.length && cancelPrintOn() ? ' Cancel slip sent to the kitchen printer.' : ''), again);
  }
  // One slip per station: a station screen prints only its own slip; the counter prints one slip for each kitchen.
  function printKot(o, k, sid, reprint) {
    // Count every KOT print, first or reprint (owner request 6 Dec 2026: "how many times printed").
    k.printCount = (k.printCount || 0) + 1;
    try { persist([orderOp(o)]); } catch (e) {}
    var groups = sid ? [sid] : multiStation() ? kotStations(k) : [''];
    var slips = groups.map(function (x) { return [x, x ? k.items.filter(function (it) { return stationOfItem(it) === x; }) : k.items]; }).filter(function (g) { return g[1].length; });
    var ok = printSlips(slips, function (g) { return kotSlipHtml(o, k, multiStation() ? g[0] : '', g[1], reprint); });
    // Print record (audit 25 Dec 2026): a KOT whose print could not open is listed under "KOTs not printed".
    k.printOk = ok !== false; k.printAt = nowIso();
    try { persist([orderOp(o)]); } catch (e) {}
    return ok;
  }
