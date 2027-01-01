  // ---------- Table calls (QR plan Stage 2, 1 Jan 2027; server 0035) ----------
  // From the table QR page a guest calls a waiter, asks for the bill or asks for water. This device rings; a waiter taps
  // "I'm going" (one device wins, the others see who is going), then "Done". The guest sees "<first name> is coming".
  // Owner, manager, cashier and waiter get calls; the kitchen does not (the server decides; this only saves asking).
  // "Call the manager" reaches only the owner and managers (the server filters it, 0036).
  // Accepting QR orders (KOT to the kitchen) is unchanged (034i).
  var TC = { list: [], seen: {}, busy: {}, polling: false, off: false, missing: false, err: null };
  var TC_KIND = { waiter: ['Calling a waiter', 'bell'], bill: ['Asks for the bill', 'receipt'], water: ['Asks for water', 'cup'], manager: ['Asks for the manager', 'user'] };
  // 0036: what the guest picked. Water: normal / bottled / warm. Bill: how they will pay.
  var TC_DETAIL = { normal: 'Normal water', bottle: 'Bottled water', warm: 'Warm water', cash: 'Will pay by cash', upi: 'Will pay by UPI', card: 'Will pay by card: take the card machine' };
  function tcWhat(c) { return (TC_KIND[c.kind] || TC_KIND.waiter)[0] + (TC_DETAIL[c.detail] ? ' (' + TC_DETAIL[c.detail].replace(/^Will pay/, 'pays').replace(': take the card machine', '') + ')' : ''); }
  function tcWho() { return !!(UI.user && UI.user.role !== 'kitchen' && (can('kot') || can('collect'))); }
  function tcLive() { return tqrLive() && tcWho() && !TC.missing; }
  function tcAgo(at) { var m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000)); return m < 1 ? 'just now' : m + ' min ago'; }
  function tcAlarm(c) {
    try { var ctx = kdAudioCtx(); if (ctx) { var t0 = ctx.currentTime + 0.02; kdBellStrike(ctx, t0); kdBellStrike(ctx, t0 + 0.3); kdBellStrike(ctx, t0 + 0.6); } } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate([150, 80, 150, 80, 150]); } catch (e) {}
    toast('Table ' + c.tableName + ': ' + tcWhat(c).charAt(0).toLowerCase() + tcWhat(c).slice(1), { label: 'I\u2019m going', fn: function () { tcAck(c.id); } });
  }
  function tcPoll() {
    if (TC.polling || !tcLive()) return Promise.resolve();
    TC.polling = true;
    return tqrRpc('qr_calls', { p_company: tqrCompany() }).then(function (list) {
      TC.list = Array.isArray(list) ? list : []; TC.err = null;
      TC.list.filter(function (c) { return c.status === 'open' && !TC.seen[c.id]; }).forEach(function (c) { TC.seen[c.id] = true; tcAlarm(c); });
    }).catch(function (e) {
      var m = String(e.message || '');
      if (/qr_calls|function|schema cache/i.test(m)) TC.missing = true;   // the server does not have calls yet (0035): stay quiet
      else if (/cannot do that/i.test(m)) TC.off = true;
      else TC.err = m;
    }).then(function () {
      TC.polling = false;
      if (UI.screen === 'tqrInbox') render();
    });
  }
  function tcFind(id) { return TC.list.filter(function (c) { return c.id === id; })[0]; }
  function tcAck(id, quiet) {
    var c = tcFind(id); if (!c || TC.busy[id]) return Promise.resolve();
    TC.busy[id] = true;
    return tqrRpc('qr_call_ack', { p_id: id }).then(function (r) {
      if (r && r.ok) { c.status = 'coming'; c.mine = true; c.ackName = r.ackName; if (!quiet) toast('Table ' + c.tableName + ': they see that ' + String(r.ackName || 'you').split(' ')[0] + ' is coming.'); }
      else { c.status = (r && r.status) || c.status; c.ackName = r && r.ackName; toast(r && r.ackName ? r.ackName + ' is already going to table ' + c.tableName + '.' : 'Someone already answered this call.'); }
    }).catch(function (e) { toast(e.message); }).then(function () { delete TC.busy[id]; render(); });
  }
  function tcDone(id) {
    var c = tcFind(id); if (!c || TC.busy[id]) return Promise.resolve();
    TC.busy[id] = true;
    return tqrRpc('qr_call_done', { p_id: id }).then(function () {
      TC.list = TC.list.filter(function (x) { return x.id !== id; });
    }).catch(function (e) { toast(e.message); }).then(function () { delete TC.busy[id]; render(); });
  }
  ACT.tcAck = function (el) { tcAck(el.dataset.arg); };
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
  function tcCards() {
    if (!tcWho() || TC.missing) return '';
    var list = TC.list.slice().sort(function (a, b) { return (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || (a.createdAt < b.createdAt ? -1 : 1); });
    var err = TC.err ? '<p class="err" role="alert">' + esc(TC.err) + '</p>' : '';
    if (!list.length) return '<section class="tc-wrap" aria-label="Table calls"><h2 class="tc-h">Table calls</h2>' + err + '<p class="t2 tc-none">No table is calling. A call rings this device.</p></section>';
    return '<section class="tc-wrap" aria-label="Table calls"><h2 class="tc-h">Table calls</h2>' + err + list.map(function (c) {
      var k = TC_KIND[c.kind] || TC_KIND.waiter, open = c.status === 'open';
      return '<div class="tc-card' + (open ? ' open' : '') + '" role="group" aria-label="Table ' + esc(c.tableName) + ', ' + k[0] + '">' +
        '<span class="tc-ic" aria-hidden="true">' + ic(k[1], 22, 2.2) + '</span>' +
        '<span class="tc-tx"><b>Table ' + esc(c.tableName) + '</b>' + (TC_DETAIL[c.detail] ? '<em class="tc-d">' + TC_DETAIL[c.detail] + '</em>' : '') + '<span>' + k[0] + ' · ' + tcAgo(c.createdAt) + (open ? '' : ' · ' + (c.mine ? 'you are going' : esc(String(c.ackName || 'Someone').split(' ')[0]) + ' is going')) + '</span></span>' +
        (c.kind === 'bill' && can('collect') ? '<button class="btn btn-soft tc-b" data-act="tcBill" data-arg="' + c.id + '">Open bill</button>' : '') +
        (open ? '<button class="btn btn-primary tc-b" data-act="tcAck" data-arg="' + c.id + '"' + (TC.busy[c.id] ? ' disabled' : '') + '>I\u2019m going</button>'
          : '<button class="btn btn-soft tc-b" data-act="tcDone" data-arg="' + c.id + '"' + (TC.busy[c.id] ? ' disabled' : '') + '>Done</button>') + '</div>';
    }).join('') + '</section>';
  }
  // The QR orders screen gets the calls on top (calls are quick; orders need a look).
  var tcInboxBase = SCREENS.tqrInbox;
  SCREENS.tqrInbox = function () {
    var h = tcInboxBase.apply(this, arguments), cut = h.indexOf('</h1></div>');
    return cut > 0 ? h.slice(0, cut + 11) + tcCards() + h.slice(cut + 11) : h;
  };
  window.__kiroTc = { poll: tcPoll, state: TC };
  setInterval(function () { if (S.settings && !document.hidden) tcPoll(); }, 8000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tcPoll(); });
