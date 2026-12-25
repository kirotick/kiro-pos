  // ---------- Audit batch 1 (25 Dec 2026): complimentary items, course hold and fire, KOTs not printed ----------

  // Complimentary (NC, "no charge"): a manager PIN and a reason, the line's price becomes 0, the old price is kept,
  // and the audit log records what, how much, why, who asked and that the PIN was given. "Charge again" undoes it
  // (also with the PIN). Allowed until the bill is paid.
  function lineById(o, id) { return o.lines.filter(function (x) { return x.id === id; })[0] || null; }
  function lineValue(l) { return Math.round((l.unitPricePaise + (l.addons || []).reduce(function (s, a) { return s + (a.pricePaise || 0); }, 0)) * (l.unit === 'kg' ? Number(l.qty) : l.qty)); }
  ACT.lineNc = function (el) {
    var o = curOrder(), l = o && lineById(o, el.dataset.arg);
    if (!l || l.cancelled || l.nc) return;
    if (o.status === 'paid') return toast('This bill is already paid.');
    askPin('Giving ' + lineTitle(l) + ' free (NC)').then(function (ok) {
      if (!ok) return;
      openSheet('reason', { title: 'Why is ' + lineTitle(l) + ' free?', button: 'Make it free', quick: ['Guest complaint', 'Owner\u2019s guest', 'Staff meal', 'Birthday treat', 'Long wait'],
        onDone: function (reason) {
          var o2 = curOrder(), x = o2 && lineById(o2, l.id);
          if (!x || x.nc) return;
          var value = lineValue(x);
          x.nc = { reason: String(reason || '').trim().slice(0, 120), by: UI.user ? UI.user.name : '', approved: 'Manager PIN', at: nowIso(),
            unitPricePaise: x.unitPricePaise, addons: (x.addons || []).map(function (a) { return a.pricePaise || 0; }) };
          x.unitPricePaise = 0; (x.addons || []).forEach(function (a) { a.pricePaise = 0; });
          saveOrder(o2, [auditOp('Item made free (NC)', lineTitle(x) + ' \u00d7 ' + (x.unit === 'kg' ? E.qtyLabel(x) : x.qty) + ', worth ' + money(value) + ' on ' + whereOf(o2) + '. Reason: ' + x.nc.reason + '. Approved with the Manager PIN.', o2)]);
          openSheet('bill'); render(); toast(lineTitle(x) + ' is free (NC).');
        } });
    });
  };
  ACT.lineNcUndo = function (el) {
    var o = curOrder(), l = o && lineById(o, el.dataset.arg);
    if (!l || !l.nc) return;
    if (o.status === 'paid') return toast('This bill is already paid.');
    askPin('Charging ' + lineTitle(l) + ' again').then(function (ok) {
      if (!ok) return;
      var o2 = curOrder(), x = o2 && lineById(o2, l.id);
      if (!x || !x.nc) return;
      x.unitPricePaise = x.nc.unitPricePaise;
      (x.addons || []).forEach(function (a, i) { a.pricePaise = x.nc.addons[i] || 0; });
      var was = x.nc.reason; delete x.nc;
      saveOrder(o2, [auditOp('Free item charged again', lineTitle(x) + ' on ' + whereOf(o2) + ' (was free: ' + was + '). Approved with the Manager PIN.', o2)]);
      openSheet('bill'); render(); toast(lineTitle(x) + ' is charged again.');
    });
  };
  window.__kiroNcTotal = function (orders) {  // free value per paid bill list (reports, tests)
    return (orders || S.orders).reduce(function (s, o) { return s + o.lines.filter(function (l) { return l.nc && !l.cancelled; }).reduce(function (t, l) {
      return t + Math.round((l.nc.unitPricePaise + l.nc.addons.reduce(function (a, b) { return a + b; }, 0)) * (l.unit === 'kg' ? Number(l.qty) : l.qty)); }, 0); }, 0);
  };

  // Course hold and fire: "Hold" keeps a line out of the next KOT (mains wait while starters go). "Send held items to
  // the kitchen" sends every held line in one KOT. Held lines are on the bill as usual.
  ACT.lineHold = function (el) {
    var o = curOrder(), l = o && lineById(o, el.dataset.arg);
    if (!l || l.kotNo || l.cancelled) return;
    l.hold = !l.hold;
    saveOrder(o); openSheet('bill'); render();
  };
  ACT.fireHeld = function () {
    if (!need('kot', 'You cannot send orders to the kitchen.')) return;
    var o = curOrder();
    if (!o) return;
    if (o.type === 'dine_in' && !o.tableId) { openSheet('pickTable'); toast('Choose a table first.'); return; }
    var held = liveLines(o).filter(function (l) { return l.hold && !l.kotNo; });
    if (!held.length) return;
    o.firing = true;
    var k;
    try { k = sendKot(o); } finally { delete o.firing; }
    held.forEach(function (l) { delete l.hold; });
    if (k) { k.fire = true; saveOrder(o, [auditOp('Held items sent to the kitchen', held.length + ' item(s) on ' + whereOf(o) + ' (KOT ' + k.no + ')', o)]); }
    if (UI.sheet) closeSheet(true);
    render();
    if (k) toast('Held items sent to the kitchen (KOT ' + k.no + ').', { label: 'Reprint', fn: function () { printKot(o, k, '', true); } });
  };
  // "Send KOT" with only held lines left: say why nothing was sent.
  var sendKotBase = ACT.sendKot;
  ACT.sendKot = function () {
    var o = curOrder();
    var unsent = o ? liveLines(o).filter(function (l) { return !l.kotNo; }) : [];
    if (unsent.length && unsent.every(function (l) { return l.hold; })) { toast('Only held items are left. Tap \u201cSend held items to the kitchen\u201d when they are wanted.'); return; }
    return sendKotBase.apply(this, arguments);
  };

  // KOTs not printed today: the print could not open, or automatic KOT printing is off and it was never printed.
  // (A browser cannot see a printer that is out of paper; the kitchen screen still shows every KOT.)
  function kotsNotPrinted() {
    var tk = todayKey(), out = [];
    S.orders.forEach(function (o) {
      if (o.status === 'cancelled' || o.status === 'void') return;
      (o.kots || []).forEach(function (k) {
        if (k.day === tk && (k.printOk === false || (!k.printCount && k.printOk !== true))) out.push({ o: o, k: k });
      });
    });
    return out;
  }
  window.__kiroKotsNotPrinted = function () { return kotsNotPrinted().map(function (x) { return x.k.no; }); };
  SHEETS.kotsNotPrinted = function () {
    var list = kotsNotPrinted();
    if (!list.length) return { title: 'KOTs not printed', body: '<p class="t2" style="margin:0">Every KOT today has printed.</p>' };
    return { title: 'KOTs not printed (' + list.length + ')', body: '<p class="t2" style="margin:0">These KOTs did not print. Check the printer (power, paper, cable or Wi-Fi), then reprint.</p>' +
      list.map(function (x) {
        return '<div class="switchrow"><span class="grow"><span class="t1">KOT ' + x.k.no + ' \u00b7 ' + esc(whereOf(x.o)) + '</span><span class="t2">' + x.k.items.length + ' item(s) \u00b7 ' + esc(fmtTime ? fmtTime(x.k.at) : x.k.at) + '</span></span>' +
          '<button class="btn btn-soft btn-sm" data-act="kotRetry" data-arg="' + x.o.id + ':' + x.k.no + '">Reprint</button></div>';
      }).join('') + (list.length > 1 ? '<button class="btn btn-primary block" data-act="kotRetryAll">Reprint all</button>' : '') };
  };
  ACT.kotsNotPrinted = function () { openSheet('kotsNotPrinted'); };
  ACT.kotRetry = function (el) {
    var p = String(el.dataset.arg).split(':'), o = S.orders.filter(function (x) { return x.id === p[0]; })[0];
    var k = o && (o.kots || []).filter(function (x) { return String(x.no) === p[1] && x.day === todayKey(); })[0];
    if (!k) return;
    printKot(o, k, '', true);
    renderSheet && renderSheet();
  };
  ACT.kotRetryAll = function () { kotsNotPrinted().forEach(function (x) { printKot(x.o, x.k, '', true); }); renderSheet && renderSheet(); };
  // A small red strip on the main screens while any KOT is not printed (only when automatic KOT printing is on).
  var renderBase = render;
  render = function () {
    var r = renderBase.apply(this, arguments);
    try {
      var bar = document.getElementById('kot-np-bar');
      var n = S.settings && kotAutoOn() && ['home', 'tables', 'order', 'kitchen'].indexOf(UI.screen) >= 0 ? kotsNotPrinted().length : 0;
      if (!n) { if (bar) bar.remove(); return r; }
      if (!bar) { bar = document.createElement('button'); bar.id = 'kot-np-bar'; bar.type = 'button'; bar.className = 'kot-np-bar'; bar.setAttribute('data-act', 'kotsNotPrinted'); document.body.appendChild(bar); }
      bar.textContent = n === 1 ? '1 KOT did not print \u2014 tap to reprint' : n + ' KOTs did not print \u2014 tap to reprint';
    } catch (e) {}
    return r;
  };
