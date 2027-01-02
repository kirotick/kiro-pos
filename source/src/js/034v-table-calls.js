  // ---------- Table calls (QR plan Stage 2, 1 Jan 2027; server 0035) ----------
  // From the table QR page a guest calls a waiter, asks for the bill or asks for water. This device rings; a waiter taps
  // "I'm going" (one device wins, the others see who is going), then "Done". The guest sees "<first name> is coming".
  // Owner, manager, cashier and waiter get calls; the kitchen does not (the server decides; this only saves asking).
  // "Call the manager" reaches only the owner and managers (the server filters it, 0036).
  // Accepting QR orders (KOT to the kitchen) is unchanged (034i).
  var TC = { list: [], seen: {}, busy: {}, rings: {}, polling: false, off: false, missing: false, err: null };
  var TC_KIND = { waiter: ['Calling a waiter', 'bell'], bill: ['Asks for the bill', 'receipt'], water: ['Asks for water', 'cup'], manager: ['Asks for the manager', 'user'], phone: ['New phone wants to order', 'phone'], code: ['Tell the guest this code', 'lock'] };
  // 0036: what the guest picked. Water: normal / bottled / warm. Bill: how they will pay.
  var TC_DETAIL = { normal: 'Normal water', bottle: 'Bottled water', warm: 'Warm water', cash: 'Will pay by cash', upi: 'Will pay by UPI', card: 'Will pay by card: take the card machine' };
  function tcWhat(c) { return (TC_KIND[c.kind] || TC_KIND.waiter)[0] + (TC_DETAIL[c.detail] ? ' (' + TC_DETAIL[c.detail].replace(/^Will pay/, 'pays').replace(': take the card machine', '') + ')' : ''); }
  function tcWho() { return !!(UI.user && UI.user.role !== 'kitchen' && (can('kot') || can('collect'))); }
  function tcLive() { return tqrLive() && tcWho() && !TC.missing; }
  function tcAgo(at) { var m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000)); return m < 1 ? 'just now' : m + ' min ago'; }
  // ---------- Sound for the waiter (owner 2 Jan 2027: "I need sound for the captain") ----------
  // iPhones play no sound until the screen has been touched once, and the silent switch mutes web sound.
  // So: on the first touch the sound is switched on (a silent note), the sound is set to play like music
  // (iOS 17+: rings even with the silent switch on), and an unanswered call rings again every 15 seconds,
  // 4 times (1 minute), until someone taps I'm going or Later. Sound needs the app open on screen:
  // a locked phone or an app in the background cannot ring (that needs push notifications, a later stage).
  function tcSession() { try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {} }
  function tcUnlock() {
    tcSession();
    try {
      var ctx = kdAudioCtx(); if (!ctx) return;
      var b = ctx.createBuffer(1, 1, 22050), src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); src.start(0);
      if (ctx.state === 'running') { document.removeEventListener('pointerdown', tcUnlock, true); document.removeEventListener('keydown', tcUnlock, true); TC.soundOn = true; }
    } catch (e) {}
  }
  document.addEventListener('pointerdown', tcUnlock, true); document.addEventListener('keydown', tcUnlock, true);
  function tcBell() {
    TC.bellCount = (TC.bellCount || 0) + 1;
    tcSession();
    try { var ctx = kdAudioCtx(); if (ctx) { var t0 = ctx.currentTime + 0.02; kdBellStrike(ctx, t0); kdBellStrike(ctx, t0 + 0.3); kdBellStrike(ctx, t0 + 0.6); } } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate([150, 80, 150, 80, 150]); } catch (e) {}
  }
  var TC_AGAIN_MS = 15000, TC_AGAIN_MAX = 4;
  function tcAlarm(c) {
    tcBell();
    TC.rings[c.id] = { at: Date.now(), n: 0 };
    tcPop(c);
  }
  function tcRingAgain() {
    var now = Date.now();
    Object.keys(TC.rings).forEach(function (id) {
      var r = TC.rings[id], c = tcFind(id);
      if (!c || c.status !== 'open' || r.stop || r.n >= TC_AGAIN_MAX) { delete TC.rings[id]; return; }
      if (now - r.at >= TC_AGAIN_MS) { r.at = now; r.n++; tcBell(); }
    });
  }
  function tcQuiet(id) { if (TC.rings[id]) TC.rings[id].stop = true; }
  // ---------- The call card (owner, 1 Jan 2027: "a note with card for 20 sec", not the small bar) ----------
  // A big card at the top of the screen for 20 seconds, with the table, what they want and two buttons.
  // Several calls stack (newest on top, at most 3). It goes away by itself, on "I'm going", or on "Later".
  var TC_POP_MS = 20000, tcPops = [];
  function tcShort(c) {
    var d = { normal: 'Normal', bottle: 'Bottled', warm: 'Warm', cash: 'Cash', upi: 'UPI', card: 'Card' }[c.detail];
    return c.kind === 'bill' ? 'Bill' + (d ? ' · ' + d : '') : c.kind === 'water' ? 'Water' + (d ? ' · ' + d : '') : c.kind === 'manager' ? 'Wants manager' : 'Calling waiter';
  }
  function tcPopHost() {
    var h = document.getElementById('tc-pops');
    if (!h) { h = document.createElement('div'); h.id = 'tc-pops'; h.setAttribute('aria-live', 'assertive'); document.body.appendChild(h); }
    return h;
  }
  function tcPopDraw() {
    var h = tcPopHost(), shown = tcPops.slice(0, 3);
    h.innerHTML = '<div class="tc-stack">' + shown.slice().reverse().map(function (p) {
      var c = p.c, k = TC_KIND[c.kind] || TC_KIND.waiter, n = shown.indexOf(p);
      var foot = c.escalated ? '<span class="tc-pop-e">Not taken in 2 min' + (c.assignedName ? ' by ' + esc(c.assignedName.split(' ')[0]) : '') + '</span>'
        : (c.forMe ? 'Your table' : c.assignedName ? esc(c.assignedName.split(' ')[0]) + '\u2019s table' : 'Just now');
      return '<div class="tc-pop n' + n + ' tck-' + esc(c.kind) + (c.escalated ? ' esc' : '') + '" role="alertdialog" aria-label="Table ' + esc(c.tableName) + ', ' + esc(tcWhat(c)) + '"' + (n ? ' aria-hidden="true"' : '') + '>' +
        '<div class="tc-pop-head"><span class="tc-pop-ic" aria-hidden="true">' + ic(k[1], 64, 1.4) + '</span>' +
        '<span class="tc-pop-no"><b>' + esc(c.tableName) + '</b><small>Table</small></span></div>' +
        '<div class="tc-pop-what">' + esc(k[0]) + '</div>' +
        (TC_DETAIL[c.detail] ? '<div class="tc-pop-d">' + esc(TC_DETAIL[c.detail]) + '</div>' : '') +
        (c.kind === 'phone' ? '<div class="tc-pop-d">' + esc(c.label || 'A phone') + (c.opens ? ' · this opens the table' : '') + '</div>' : '') +
        // 0040 test mode: the guest's 6-digit code, to read out at the table (no SMS yet).
        (c.kind === 'code' ? '<div class="tc-pop-code" aria-label="Code ' + esc(String(c.code).split('').join(' ')) + '">' + esc(c.code) + '</div><div class="tc-pop-d">' + esc(c.label || '') + '</div>' : '') +
        '<div class="tc-pop-foot">' + (c.kind === 'phone' ? 'Allow only phones you can see at the table' : c.kind === 'code' ? 'Test mode: SMS is not switched on yet. Tell the code only to this guest.' : foot) + '</div>' +
        (c.kind === 'code' ? '<div class="tc-pop-b"><button class="btn btn-primary" data-act="tcPopLater" data-arg="' + esc(c.id) + '">Done</button></div>' +
          '<span class="tc-pop-bar" style="animation-duration:' + TC_POP_MS + 'ms" aria-hidden="true"></span></div>' :
        // 0039: a phone asking to order gets Allow / Don't allow instead of I'm going.
        (c.kind === 'phone' ? '<div class="tc-pop-b"><button class="btn" data-act="tsDeny" data-arg="' + esc(c.deviceId) + '">Don\u2019t allow</button>' +
          '<button class="btn btn-primary" data-act="tsAllow" data-arg="' + esc(c.deviceId) + '">Allow</button></div>' +
          '<span class="tc-pop-bar" style="animation-duration:' + TC_POP_MS + 'ms" aria-hidden="true"></span></div>' :
        '<div class="tc-pop-b"><button class="btn" data-act="tcPopLater" data-arg="' + c.id + '">Later</button>' +
        (c.kind === 'bill' && can('collect') ? '<button class="btn" data-act="tcPopBill" data-arg="' + c.id + '">Open bill</button>' : '') +
        '<button class="btn btn-primary" data-act="tcPopGo" data-arg="' + c.id + '">I\u2019m going</button></div>' +
        '<span class="tc-pop-bar" style="animation-duration:' + TC_POP_MS + 'ms" aria-hidden="true"></span></div>'));
    }).join('') + '</div>';
    h.hidden = !tcPops.length;
  }
  function tcPopClose(id) {
    tcPops = tcPops.filter(function (p) { if (p.c.id === id) clearTimeout(p.t); return p.c.id !== id; });
    tcPopDraw();
  }
  function tcPop(c) {
    tcPops = tcPops.filter(function (p) { if (p.c.id === c.id) clearTimeout(p.t); return p.c.id !== c.id; });
    tcPops.unshift({ c: c, t: setTimeout(function () { tcPopClose(c.id); }, TC_POP_MS) });
    tcPopDraw();
  }
  ACT.tcPopGo = function (el) { var id = el.dataset.arg; tcQuiet(id); tcPopClose(id); tcAck(id); };
  ACT.tcPopLater = function (el) { tcQuiet(el.dataset.arg); tcPopClose(el.dataset.arg); };
  ACT.tcPopBill = function (el) { var id = el.dataset.arg; tcPopClose(id); ACT.tcBill(el); };
  // The note on the table's tile (Tables screen).
  function tcTileTags(html) {
    var live = TC.list.filter(function (c) { return c.status === 'open' || c.status === 'coming'; });
    if (!live.length) return html;
    return html.replace(/(<button class="ttile )([^"]*" data-act="tableTap" data-arg=")([^"]+)("[^>]*>)/g, function (m, a0, a1, id, a3) {
      var mine = live.filter(function (c) { return c.tableId === id; });
      if (!mine.length) return m;
      var open = mine.some(function (c) { return c.status === 'open'; });
      // Only small icons on the tile (owner 2 Jan 2027): orange and pulsing while nobody is going, green once someone is.
      // The words stay for screen readers; the details are in the bill's Alerts button.
      var tag = mine.map(function (c) { var w = tcShort(c) + (c.status === 'coming' ? ' · ' + (String(c.ackName || '').split(' ')[0] || 'going') : '');
        return '<span class="tc-tag tc-ico' + (c.status === 'open' ? '' : ' going') + '" title="' + esc(w) + '">' + ic((TC_KIND[c.kind] || TC_KIND.waiter)[1], 16, 2.4) + '<span class="sr-only">' + esc(w) + '</span></span>'; }).join('');
      return a0 + (open ? 'tc-calling ' : '') + a1 + id + a3 + '<span class="tc-tags">' + tag + '</span>';
    });
  }
  function tcPoll() {
    if (TC.polling || !tcLive()) return Promise.resolve();
    TC.polling = true;
    return tqrRpc('qr_calls', { p_company: tqrCompany() }).then(function (list) {
      var before = JSON.stringify(TC.list.map(function (c) { return c.id + c.status; }));
      TC.list = Array.isArray(list) ? list : []; TC.err = null;
      TC.changed = before !== JSON.stringify(TC.list.map(function (c) { return c.id + c.status; }));
      tcPops.slice().forEach(function (p) { if (p.c.kind === 'phone' || p.c.kind === 'code') return; var c = tcFind(p.c.id); if (!c || c.status !== 'open') tcPopClose(p.c.id); });
      // 0037: the server says which calls ring on this device (the table's waiter first; owner/manager after 2 min).
      // An older server sends no "ring": then every open call rings, as before.
      TC.list.forEach(function (c) {
        var rings = c.status === 'open' && (c.ring === undefined ? true : !!c.ring), k = c.id + (c.escalated ? ':esc' : '');
        if (rings && !TC.seen[k]) { TC.seen[k] = true; tcAlarm(c); }
      });
    }).catch(function (e) {
      var m = String(e.message || '');
      if (/qr_calls|function|schema cache/i.test(m)) TC.missing = true;   // the server does not have calls yet (0035): stay quiet
      else if (/cannot do that/i.test(m)) TC.off = true;
      else TC.err = m;
    }).then(function () {
      TC.polling = false;
      if (UI.screen === 'tqrInbox' || (TC.changed && UI.screen === 'tables' && !UI.sheet)) render();
    });
  }
  function tcFind(id) { return TC.list.filter(function (c) { return c.id === id; })[0]; }
  function tcAck(id, quiet) {
    var c = tcFind(id); if (!c || TC.busy[id]) return Promise.resolve();
    TC.busy[id] = true;
    return tqrRpc('qr_call_ack', { p_id: id }).then(function (r) {
      if (r && r.ok) { c.status = 'coming'; c.mine = true; c.ackName = r.ackName; if (!quiet) toast('Table ' + c.tableName + ': they see that ' + String(r.ackName || 'you').split(' ')[0] + ' is coming.'); }
      else { c.status = (r && r.status) || c.status; c.ackName = r && r.ackName; toast(r && r.ackName ? r.ackName + ' is already going to table ' + c.tableName + '.' : 'Someone already answered this call.'); }
    }).catch(function (e) { toast(e.message); }).then(function () { delete TC.busy[id]; render(); tcSheetRedraw(); });
  }
  function tcDone(id) {
    var c = tcFind(id); if (!c || TC.busy[id]) return Promise.resolve();
    TC.busy[id] = true;
    return tqrRpc('qr_call_done', { p_id: id }).then(function () {
      TC.list = TC.list.filter(function (x) { return x.id !== id; });
    }).catch(function (e) { toast(e.message); }).then(function () { delete TC.busy[id]; render(); tcSheetRedraw(); });
  }
  ACT.tcAck = function (el) { tcQuiet(el.dataset.arg); tcAck(el.dataset.arg); };
  // Ask for the bill: go straight to that table's bill (print it or take the payment), and tell the guest someone is coming.
  ACT.tcBill = function (el) {
    var c = tcFind(el.dataset.arg); if (!c) return;
    var t = tableById(c.tableId);
    if (!t) { toast('Table ' + c.tableName + ' is not on this device. Open it from Tables.'); return; }
    var all = tableOrdersAll(t.id), o = tableOrder(t.id);
    if (c.status === 'open') tcAck(c.id, true);
    UI.cat = 'all'; UI.q = '';
    if (all.length >= 2) { openSheet('tableBills', { tableId: t.id }); return; }
    if (!o) { toast('Table ' + c.tableName + ' has no open bill on this device.'); return; }
    if (o.status === 'billed') { UI.payMethod = c.detail === 'cash' ? 'cash' : c.detail === 'card' ? 'card' : 'upi'; UI.splitAmount = null; go('collect', { orderId: o.id }); }
    else go('order', { orderId: o.id });
  };
  ACT.tcDone = function (el) { tcDone(el.dataset.arg); };
  function tcHead() { return '<div class="tc-hrow"><h2 class="tc-h">Table calls</h2><button class="btn btn-soft tc-tw" data-act="goto" data-arg="tableWaiters">' + ic('users', 18, 2) + 'Table waiters</button></div>'; }
  function tcCards() {
    if (!tcWho() || TC.missing) return '';
    var list = TC.list.slice().sort(function (a, b) { return (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || (a.createdAt < b.createdAt ? -1 : 1); });
    var err = TC.err ? '<p class="err" role="alert">' + esc(TC.err) + '</p>' : '';
    if (!list.length) return '<section class="tc-wrap" aria-label="Table calls">' + tcHead() + err + '<p class="t2 tc-none">No table is calling. A call rings this device.</p></section>';
    return '<section class="tc-wrap" aria-label="Table calls">' + tcHead() + err + list.map(tcCard).join('') + '</section>';
  }
  function tcCard(c) {
      var k = TC_KIND[c.kind] || TC_KIND.waiter, open = c.status === 'open';
      var quiet = open && c.ring === false && c.assignedName && !c.forMe;   // someone else's table, not yet 2 minutes
      var who = c.assignedName && !c.forMe ? (c.escalated && open ? '<em class="tc-esc">Not taken in 2 min · ' + esc(c.assignedName.split(' ')[0]) + '\u2019s table</em>'
        : '<em class="tc-who">' + esc(c.assignedName.split(' ')[0]) + '\u2019s table' + (quiet ? ' · waiting for them' : '') + '</em>') : (c.forMe ? '<em class="tc-who">Your table</em>' : '');
      return '<div class="tc-card' + (open && !quiet ? ' open' : '') + (quiet ? ' quiet' : '') + (c.escalated && open ? ' esc' : '') + '" role="group" aria-label="Table ' + esc(c.tableName) + ', ' + k[0] + '">' +
        '<span class="tc-ic" aria-hidden="true">' + ic(k[1], 22, 2.2) + '</span>' +
        '<span class="tc-tx"><b>Table ' + esc(c.tableName) + '</b>' + who + (TC_DETAIL[c.detail] ? '<em class="tc-d">' + TC_DETAIL[c.detail] + '</em>' : '') + '<span>' + k[0] + ' · ' + tcAgo(c.createdAt) + (open ? '' : ' · ' + (c.mine ? 'you are going' : esc(String(c.ackName || 'Someone').split(' ')[0]) + ' is going')) + '</span></span>' +
        (c.kind === 'bill' && can('collect') ? '<button class="btn btn-soft tc-b" data-act="tcBill" data-arg="' + c.id + '">Open bill</button>' : '') +
        (open ? '<button class="btn btn-primary tc-b" data-act="tcAck" data-arg="' + c.id + '"' + (TC.busy[c.id] ? ' disabled' : '') + '>I\u2019m going</button>'
          : '<button class="btn btn-soft tc-b" data-act="tcDone" data-arg="' + c.id + '"' + (TC.busy[c.id] ? ' disabled' : '') + '>Done</button>') + '</div>';
  }
  // The QR orders screen gets the calls on top (calls are quick; orders need a look).
  var tcInboxBase = SCREENS.tqrInbox;
  SCREENS.tqrInbox = function () {
    var h = tcInboxBase.apply(this, arguments), cut = h.indexOf('</h1></div>');
    return cut > 0 ? h.slice(0, cut + 11) + tcCards() + h.slice(cut + 11) : h;
  };
  // ---------- Table waiters card (0037): who looks after each table ----------
  var TW = { data: null, err: null, busy: {}, loading: false };
  function twLoad() {
    if (TW.loading || !tqrCompany()) return;
    TW.loading = true;
    tqrRpc('qr_waiters', { p_company: tqrCompany() }).then(function (d) { TW.data = d; TW.err = null; })
      .catch(function (e) { TW.err = /qr_waiters|function|schema cache/i.test(String(e.message)) ? 'This needs the latest server update. Ask the owner to run the new KIRO update.' : e.message; })
      .then(function () { TW.loading = false; if (UI.screen === 'tableWaiters') render(); });
  }
  function twOf(tid) { var x = ((TW.data && TW.data.tables) || []).filter(function (r) { return r.tableId === tid; })[0]; return x ? x.userId : ''; }
  SCREENS.tableWaiters = function () {
    setTop('surface');
    if (!TW.data && !TW.err && !TW.loading) twLoad();
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Table waiters</h1></div>';
    var intro = '<p class="t2 tw-intro">A call from a table rings only the person who looks after it. If they do not take it in 2 minutes, it rings the manager and the owner. Tables with nobody set ring every waiter.</p>';
    if (!tqrCompany()) return '<div class="screen">' + head + '<p class="empty">Sign in to the KIRO cloud first (Table QR needs it).</p></div>';
    if (TW.err) return '<div class="screen">' + head + intro + '<p class="err" role="alert">' + esc(TW.err) + '</p></div>';
    if (!TW.data) return '<div class="screen">' + head + intro + '<p class="empty">Loading…</p></div>';
    var people = TW.data.people || [], edit = !!TW.data.canEdit, tables = (S.tables || []).filter(function (t) { return t.active !== false; });
    if (!tables.length) return '<div class="screen">' + head + intro + '<p class="empty">No tables yet. Add tables in Settings first.</p></div>';
    var ROLE = { waiter: 'Waiter', cashier: 'Captain / cashier', manager: 'Manager', owner: 'Owner' };
    var rows = tables.map(function (t) {
      var cur = twOf(t.id), name = (people.filter(function (p) { return p.userId === cur; })[0] || {}).name;
      var ctl = edit ? '<select class="tw-sel" data-ch="twSet" data-arg="' + esc(t.id) + '" aria-label="Who looks after table ' + esc(t.name) + '"' + (TW.busy[t.id] ? ' disabled' : '') + '>' +
          '<option value="">Nobody (every waiter)</option>' + people.map(function (p) { return '<option value="' + esc(p.userId) + '"' + (p.userId === cur ? ' selected' : '') + '>' + esc(p.name) + ' · ' + (ROLE[p.role] || p.role) + '</option>'; }).join('') + '</select>'
        : '<span class="tw-name">' + (name ? esc(name) : 'Nobody') + '</span>';
      return '<div class="tw-row"><span class="tw-t">Table ' + esc(t.name) + '</span>' + ctl + '</div>';
    }).join('');
    var note = edit ? (people.length ? '' : '<p class="t2">Only staff with a KIRO login can be picked. Add logins in Settings → Staff.</p>') : '<p class="t2">Only the owner or a manager can change this.</p>';
    return '<div class="screen">' + head + intro + note + '<div class="card tw-list">' + rows + '</div></div>';
  };
  CH.twSet = function (el) {
    var tid = el.dataset.arg, uid = el.value || null;
    TW.busy[tid] = true; el.disabled = true;
    tqrRpc('qr_waiter_set', { p_company: tqrCompany(), p_table_id: tid, p_user: uid }).then(function () {
      var list = (TW.data.tables || []).filter(function (r) { return r.tableId !== tid; });
      if (uid) list.push({ tableId: tid, userId: uid });
      TW.data.tables = list;
      var t = tableById(tid), p = (TW.data.people || []).filter(function (x) { return x.userId === uid; })[0];
      toast('Table ' + (t ? t.name : tid) + ': ' + (p ? p.name + ' looks after it.' : 'every waiter gets its calls.'));
    }).catch(function (e) { toast(e.message.replace(/^invalid_input:\s*/, '')); })
      .then(function () { delete TW.busy[tid]; render(); });
  };
  window.__kiroTw = { state: TW, load: twLoad };

  // ---------- Alerts on the bill (owner 2 Jan 2027) ----------
  // A table bill gets an "Alerts" button (beside Customer, or before Options): this table's calls with
  // I'm going / Done. It is highlighted with a count while the table is calling.
  function tcOfTable(tid) { return TC.list.filter(function (c) { return c.tableId === tid && (c.status === 'open' || c.status === 'coming'); }); }
  function tcSheetRedraw() { if (document.querySelector('.tc-al')) renderSheet(); }
  var tcOrderBase = SCREENS.order;
  SCREENS.order = function () {
    var h = tcOrderBase.apply(this, arguments), o = curOrder();
    if (!o || o.type !== 'dine_in' || !o.tableId || !tcLive()) return h;
    var mine = tcOfTable(o.tableId), n = mine.length, open = mine.some(function (c) { return c.status === 'open'; });
    var btn = '<button type="button" class="iconbtn cap-btn tc-al-btn' + (n ? ' on' : '') + (open ? ' calling' : '') + '" data-act="tcAlerts" aria-label="Alerts: ' +
      (n ? n + ' from this table' : 'none from this table') + '">' + ic('bell', 20, 2) + '<span class="cap" aria-hidden="true">Alerts</span>' + (n ? '<i class="tc-al-n" aria-hidden="true">' + n + '</i>' : '') + '</button>';
    var row = h.indexOf('<div class="ow-side">');
    if (row >= 0) { var end = h.indexOf('</div></div>', row); if (end > 0) return h.slice(0, end + 6) + '<div class="ow-side tc-al-side">' + btn + '</div>' + h.slice(end + 6); }
    var bo = h.indexOf('<button type="button" class="iconbtn cap-btn bo-btn"');
    if (bo >= 0) return h.slice(0, bo) + btn + h.slice(bo);
    var g = h.indexOf('<div class="otype"'), i = g >= 0 ? h.indexOf('</div>', g) + 6 : -1;
    return i > 5 ? h.slice(0, i) + btn + h.slice(i) : h;
  };
  ACT.tcAlerts = function () { var o = curOrder(); if (o && o.tableId) openSheet('tcAlerts', { tableId: o.tableId }); };
  SHEETS.tcAlerts = function (a) {
    var t = tableById(a.tableId), list = tcOfTable(a.tableId).sort(function (x, y) { return (x.status === 'open' ? 0 : 1) - (y.status === 'open' ? 0 : 1) || (x.createdAt < y.createdAt ? -1 : 1); });
    return { title: 'Alerts' + (t ? ' · ' + t.name : ''), body: '<div class="tc-al">' + (list.length ? list.map(tcCard).join('') : '<p class="t2 tc-none">No calls from this table right now. A call rings this device.</p>') + '</div>' };
  };
  window.__kiroTc = { poll: tcPoll, state: TC, again: function (ms, max) { TC_AGAIN_MS = ms; if (max != null) TC_AGAIN_MAX = max; }, bells: function () { return TC.bellCount || 0; }, pops: function () { return tcPops.length; }, popMs: function (ms) { TC_POP_MS = ms; } };
  setInterval(function () { if (S.settings && !document.hidden) tcPoll(); }, 8000);
  setInterval(function () { if (!document.hidden) tcRingAgain(); }, 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tcPoll(); });
