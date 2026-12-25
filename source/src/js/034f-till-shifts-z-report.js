  // ---------- Cash shifts and Z-report (audit batch 2, 25 Dec 2026) ----------
  // A cashier starts a shift with the opening cash (float), records cash put in or taken out (with a reason; taking
  // cash out needs the Manager PIN), and closes the shift by counting the drawer. Expected cash for the shift =
  // float + cash from bills + credit paid back in cash − cash expenses + cash in − cash out, all in the shift's time.
  // The difference is saved and logged. The Z-report is the day-end print with its own running number per branch.
  // Money is whole paise. Data: S.tills (saved like other lists), Z numbers in S.counters.z.
  if (KV_KEYS.indexOf('tills') < 0) KV_KEYS.push('tills');
  if (!S.tills) S.tills = [];
  function tills() { return (S.tills || []).filter(function (t) { return inBranch(t); }); }
  function tillOpen() { return tills().filter(function (t) { return !t.closedAt; })[0] || null; }
  function tillCan() { return !!UI.user && (can('collect') || can('reports')); }
  function inWin(t, end) { var a = t.openedAt, b = end || nowIso(); return function (at) { return !!at && at >= a && at <= b; }; }
  function tillCalc(t, end) {
    var w = inWin(t, end || t.closedAt), cashBills = 0, bills = 0, by = {};
    S.orders.forEach(function (o) {
      if (!inBranch(o)) return;
      var hit = false;
      (o.payments || []).forEach(function (p) { if (w(p.at)) { by[p.method] = (by[p.method] || 0) + p.amountPaise; if (p.method === 'cash') cashBills += p.amountPaise; hit = true; } });
      if (hit) bills++;
    });
    var repay = (S.ledger || []).filter(function (e) { return e.type === 'repayment' && e.method === 'cash' && w(e.at); }).reduce(function (s, e) { return s + e.amountPaise; }, 0);
    var exp = expCashOut(w);
    var cin = (t.moves || []).filter(function (m) { return m.kind === 'in'; }).reduce(function (s, m) { return s + m.amountPaise; }, 0);
    var cout = (t.moves || []).filter(function (m) { return m.kind === 'out'; }).reduce(function (s, m) { return s + m.amountPaise; }, 0);
    return { float: t.floatPaise, cashBills: cashBills, repay: repay, exp: exp, cin: cin, cout: cout, by: by, bills: bills,
      expected: t.floatPaise + cashBills + repay - exp + cin - cout };
  }
  window.__kiroTillCalc = function () { var t = tillOpen(); return t ? tillCalc(t) : null; };
  function tillSave(extra) { persist([kvOp('tills')].concat(extra || [])); }
  function lastCounted() {
    var c = tills().filter(function (t) { return t.closedAt; }).sort(function (a, b) { return a.closedAt < b.closedAt ? 1 : -1; })[0];
    return c ? c.countedPaise : 0;
  }

  // Entry in More → Accounts group.
  var moreItemsTill = moreItems;
  moreItems = function () {
    var items = moreItemsTill.apply(this, arguments);
    if (!tillCan()) return items;
    var t = tillOpen();
    var sub = t ? 'Shift open since ' + fmtTime(t.openedAt) + ' \u00b7 ' + esc(t.byName || '') : 'Start a shift, cash in and out, Z-report';
    var it = { group: 'accounting', act: 'goto', arg: 'till', icon: 'cash', title: 'Cash shifts and Z-report', sub: sub,
      html: '<button class="li" data-act="goto" data-arg="till"><span class="aic info" aria-hidden="true">' + ic('cash', 22) + '</span><span class="grow"><span class="t1">Cash shifts and Z-report</span><span class="t2">' + sub + '</span></span>' + ic('chevron', 20) + '</button>' };
    var at = -1; items.forEach(function (x, i) { if (x.arg === 'closeday') at = i; });
    items.splice(at >= 0 ? at + 1 : items.length, 0, it);
    return items;
  };

  function zsRow(t, v, s) { return '<div class="zs-row"><span class="zs-tx"><span class="zs-t">' + t + '</span>' + (s ? '<span class="zs-s">' + s + '</span>' : '') + '</span><span class="zs-r tnum">' + v + '</span></div>'; }
  SCREENS.till = function () {
    setTop('surface');
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Cash shifts</h1></div>';
    if (!tillCan()) return '<div class="screen">' + head + '<p class="t2">Ask the owner, a manager or a cashier.</p></div>';
    var t = tillOpen(), tk = todayKey(), body;
    if (!t) {
      body = '<section class="card"><h2 class="t1" style="margin:0 0 6px">No shift open</h2><p class="t2" style="margin:0 0 12px">Count the cash in the drawer and start a shift. Every cash bill, cash in and cash out is then counted to your shift.</p>' +
        '<button class="btn btn-primary block" data-act="tillStart">Start shift</button></section>';
    } else {
      var c = tillCalc(t);
      body = '<section class="card"><h2 class="t1" style="margin:0">Shift ' + t.no + ' \u00b7 ' + esc(t.byName || '') + '</h2><p class="t2" style="margin:2px 0 10px">Open since ' + fmtTime(t.openedAt) + '</p><div class="zs">' +
        zsRow('Opening cash', money(c.float)) + zsRow('+ Cash from bills', money(c.cashBills), c.bills + ' bill(s) paid in this shift') + zsRow('+ Credit paid back in cash', money(c.repay)) +
        zsRow('\u2212 Cash expenses', money(c.exp)) + zsRow('+ Cash put in', money(c.cin)) + zsRow('\u2212 Cash taken out', money(c.cout)) +
        '<div class="zs-row zs-tot"><span class="zs-tx"><span class="zs-t"><b>Cash that should be in the drawer</b></span></span><span class="zs-r tnum"><b>' + money(c.expected) + '</b></span></div></div>' +
        '<div class="row" style="gap:8px;margin-top:12px"><button class="btn btn-soft grow" data-act="tillMove" data-arg="in">Cash in</button><button class="btn btn-soft grow" data-act="tillMove" data-arg="out">Cash out</button></div>' +
        '<button class="btn btn-primary block" style="margin-top:8px" data-act="tillClose">Close shift and count</button></section>' +
        ((t.moves || []).length ? '<section class="card"><h3 class="t1" style="margin:0 0 6px">Cash in and out</h3>' + t.moves.map(function (m) {
          return '<div class="switchrow"><span class="grow"><span class="t1">' + (m.kind === 'in' ? 'In ' : 'Out ') + money(m.amountPaise) + '</span><span class="t2">' + esc(m.reason) + ' \u00b7 ' + fmtTime(m.at) + ' \u00b7 ' + esc(m.by) + '</span></span></div>'; }).join('') + '</section>' : '');
    }
    var done = tills().filter(function (x) { return x.closedAt && x.day === tk; });
    var list = done.length ? '<section class="card"><h3 class="t1" style="margin:0 0 6px">Shifts closed today</h3>' + done.map(function (x) {
      return '<div class="switchrow"><span class="grow"><span class="t1">Shift ' + x.no + ' \u00b7 ' + esc(x.byName) + '</span><span class="t2">' + fmtTime(x.openedAt) + '\u2013' + fmtTime(x.closedAt) + ' \u00b7 counted ' + money(x.countedPaise) + ' \u00b7 ' + dcDiffWord(x.diffPaise) + '</span></span>' +
        '<button class="btn btn-soft btn-sm" data-act="tillPrint" data-arg="' + x.id + '">Print</button></div>'; }).join('') + '</section>' : '';
    var zDone = (S.counters.zDays || {})[curBranch().id + '|' + tk];
    var z = '<section class="card"><h3 class="t1" style="margin:0 0 4px">Z-report (day end)</h3><p class="t2" style="margin:0 0 10px">' + (zDone ? 'Z-report ' + zDone + ' printed for today. Print again marks it REPRINT.' : 'Print once at closing: sales, payments, GST, discounts, free items, cancels and every shift. It gets the next Z number.') + '</p>' +
      '<button class="btn ' + (zDone ? 'btn-soft' : 'btn-primary') + ' block" data-act="zPrint">' + (zDone ? 'Print Z-report again' : 'Print Z-report') + '</button></section>';
    return '<div class="screen">' + head + '<div class="stack">' + body + list + z + '</div></div>';
  };

  // Start shift
  ACT.tillStart = function () { if (!tillCan()) return; if (tillOpen()) return toast('A shift is already open.'); openSheet('tillStart'); };
  SHEETS.tillStart = function () {
    return { title: 'Start shift', body: '<form class="form" data-submit="tillStart" novalidate>' +
      field('till-float', 'Cash in the drawer now', '<div class="prefix"><span class="pre">' + CURSYM() + '</span><input class="input" id="till-float" inputmode="decimal" autocomplete="off" value="' + esc(E.paiseToDecimal(lastCounted())) + '"></div>', 'Count it. It is the opening cash (float) of your shift.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Start shift</button></form>' };
  };
  SUB.tillStart = function (form) {
    var v = E.parseRupees(form.querySelector('#till-float').value);
    if (v == null || isNaN(v) || v < 0 || v > 1000000000) return sheetErr('Type the amount in rupees, like 2000.');
    if (tillOpen()) return sheetErr('A shift is already open.');
    var tk = todayKey(), no = tills().filter(function (x) { return x.day === tk; }).length + 1;
    var t = { id: uid(), branchId: S.settings ? curBranch().id : null, day: tk, no: no, byId: UI.user ? UI.user.id : null, byName: UI.user ? UI.user.name : '',
      openedAt: nowIso(), floatPaise: v, moves: [], closedAt: null };
    S.tills.push(t);
    tillSave([auditOp('Shift started', 'Shift ' + no + ' by ' + t.byName + ', opening cash ' + money(v))]);
    closeSheet(true); render(); toast('Shift ' + no + ' started.');
  };

  // Cash in / out
  ACT.tillMove = function (el) { if (!tillOpen()) return; openSheet('tillMove', { kind: el.dataset.arg === 'out' ? 'out' : 'in' }); };
  SHEETS.tillMove = function (a) {
    var out = a.kind === 'out';
    return { title: out ? 'Cash taken out' : 'Cash put in', body: '<form class="form" data-submit="tillMove" data-kind="' + a.kind + '" novalidate>' +
      field('tm-amt', 'Amount', '<div class="prefix"><span class="pre">' + CURSYM() + '</span><input class="input" id="tm-amt" inputmode="decimal" autocomplete="off"></div>') +
      field('tm-why', 'Reason', '<input class="input" id="tm-why" maxlength="80" placeholder="' + (out ? 'For example: paid the milk man' : 'For example: change from the bank') + '">', out ? 'Taking cash out needs the Manager PIN.' : '') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">' + (out ? 'Take out' : 'Put in') + '</button></form>' };
  };
  SUB.tillMove = function (form) {
    var kind = form.dataset.kind === 'out' ? 'out' : 'in', v = E.parseRupees(form.querySelector('#tm-amt').value), why = form.querySelector('#tm-why').value.trim();
    if (v == null || isNaN(v) || v <= 0 || v > 1000000000) return sheetErr('Type the amount in rupees, like 500.');
    if (why.length < 3) return sheetErr('Write a short reason.');
    var t = tillOpen(); if (!t) return sheetErr('No shift is open.');
    if (kind === 'out' && v > tillCalc(t).expected) return sheetErr('That is more than the cash that should be in the drawer (' + money(tillCalc(t).expected) + ').');
    var go2 = function () {
      var t2 = tillOpen(); if (!t2) return;
      t2.moves = t2.moves || [];
      t2.moves.push({ id: uid(), kind: kind, amountPaise: v, reason: why.slice(0, 80), at: nowIso(), by: UI.user ? UI.user.name : '', pin: kind === 'out' });
      tillSave([auditOp(kind === 'out' ? 'Cash taken out' : 'Cash put in', money(v) + ' \u00b7 ' + why.slice(0, 80) + ' \u00b7 shift ' + t2.no + (kind === 'out' ? ' (Manager PIN)' : ''))]);
      closeSheet(true); render(); toast(kind === 'out' ? money(v) + ' taken out.' : money(v) + ' put in.');
    };
    if (kind === 'in') return go2();
    closeSheet(true);
    askPin('Taking ' + money(v) + ' out of the drawer').then(function (ok) { if (ok) go2(); });
  };

  // Close shift
  ACT.tillClose = function () { if (!tillOpen()) return; openSheet('tillClose'); };
  SHEETS.tillClose = function () {
    var c = tillCalc(tillOpen());
    return { title: 'Close shift and count', body: '<form class="form" data-submit="tillClose" novalidate><p class="t2" style="margin:0">Count every note and coin in the drawer.</p>' +
      field('tc-count', 'Cash you counted', '<div class="prefix"><span class="pre">' + CURSYM() + '</span><input class="input" id="tc-count" inputmode="decimal" autocomplete="off"></div>', 'Should be ' + money(c.expected) + '.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Close shift</button></form>' };
  };
  SUB.tillClose = function (form) {
    var v = E.parseRupees(form.querySelector('#tc-count').value);
    if (v == null || isNaN(v) || v < 0 || v > 1000000000) return sheetErr('Type the amount in rupees, like 5400.');
    var t = tillOpen(); if (!t) return sheetErr('No shift is open.');
    t.closedAt = nowIso();
    var c = tillCalc(t);
    t.expectedPaise = c.expected; t.countedPaise = v; t.diffPaise = v - c.expected; t.closedBy = UI.user ? UI.user.name : '';
    tillSave([auditOp('Shift closed', 'Shift ' + t.no + ' by ' + t.byName + ': counted ' + money(v) + ', should be ' + money(c.expected) + ', ' + dcDiffWord(t.diffPaise))]);
    closeSheet(true); render();
    toast('Shift ' + t.no + ' closed. The drawer ' + dcDiffWord(t.diffPaise) + '.', { label: 'Print', fn: function () { printTill(t); } });
  };

  // Prints
  var M3 = { cash: 'Cash', upi: 'UPI', card: 'Card', credit: 'Credit', platform: 'Online apps' };
  function slipHead(title) { var sh = S.settings.shop; return '<div class="r-center r-title">' + esc(sh.name || '') + '</div><div class="r-center">' + esc(title) + '</div><div class="r-hr"></div>'; }
  function printTill(t, reprint) {
    var c = tillCalc(t), h = slipHead('Shift ' + t.no + ' report \u00b7 ' + fmtDate(t.openedAt));
    h += rRow('Cashier', esc(t.byName)) + rRow('Open', fmtTime(t.openedAt)) + rRow('Closed', t.closedAt ? fmtTime(t.closedAt) : 'still open') + '<div class="r-hr"></div>';
    Object.keys(c.by).forEach(function (k) { h += rRow(M3[k] || k, money(c.by[k])); });
    h += '<div class="r-hr"></div>' + rRow('Opening cash', money(c.float)) + rRow('+ Cash from bills', money(c.cashBills)) + rRow('+ Credit paid in cash', money(c.repay)) +
      rRow('\u2212 Cash expenses', money(c.exp)) + rRow('+ Cash in', money(c.cin)) + rRow('\u2212 Cash out', money(c.cout)) + rRow('<b>Expected cash</b>', '<b>' + money(c.expected) + '</b>');
    if (t.closedAt) h += rRow('Counted', money(t.countedPaise)) + rRow('<b>Difference</b>', '<b>' + (t.diffPaise > 0 ? '+' : '') + money(t.diffPaise) + '</b>');
    (t.moves || []).forEach(function (m) { h += rRow((m.kind === 'in' ? 'In: ' : 'Out: ') + esc(m.reason), money(m.amountPaise)); });
    printHtml('<div class="r-slip">' + h + (reprint ? REPRINT_MARK : '') + '</div>', 'report');
  }
  ACT.tillPrint = function (el) { var t = tills().filter(function (x) { return x.id === el.dataset.arg; })[0]; if (t) printTill(t, true); };
  function zData(day) {
    var st = dayStats(day), nc = window.__kiroNcTotal(st.bills);
    var cancels = 0; S.orders.forEach(function (o) { if (!inBranch(o)) return; (o.lines || []).forEach(function (l) { if (l.cancelled && l.kotNo && dayKeyOf(o.createdAt) === day) cancels++; }); });
    return { st: st, nc: nc, cancels: cancels, shifts: tills().filter(function (x) { return x.day === day; }) };
  }
  window.__kiroZData = function () { var d = zData(todayKey()); return { sales: d.st.sales, count: d.st.count, nc: d.nc, discounts: d.st.discounts, voids: d.st.voidCount, shifts: d.shifts.length }; };
  ACT.zPrint = function () {
    if (!tillCan()) return;
    var tk = todayKey(), key = curBranch().id + '|' + tk;
    S.counters.zDays = S.counters.zDays || {}; S.counters.z = S.counters.z || {};
    var again = !!S.counters.zDays[key], no = S.counters.zDays[key];
    if (!again) { no = (S.counters.z[curBranch().id] || 0) + 1; S.counters.z[curBranch().id] = no; S.counters.zDays[key] = no; }
    var d = zData(tk), st = d.st, h = slipHead('Z-REPORT ' + no + ' \u00b7 ' + fmtDate(tk + 'T12:00:00'));
    h += rRow('Printed', fmtTime(nowIso()) + ' by ' + esc(UI.user ? UI.user.name : '')) + '<div class="r-hr"></div>';
    h += rRow('Bills paid', String(st.count)) + rRow('<b>Sales</b>', '<b>' + money(st.sales) + '</b>') + rRow('Taxable value', money(st.taxable));
    Object.keys(st.taxRows).forEach(function (k) { h += rRow(k, money(st.taxRows[k])); });
    h += '<div class="r-hr"></div>';
    Object.keys(st.by).forEach(function (k) { if (st.by[k]) h += rRow(M3[k] || k, money(st.by[k])); });
    h += '<div class="r-hr"></div>' + rRow('Discounts', money(st.discounts)) + rRow('Free items (NC)', money(d.nc)) + rRow('Bills cancelled', st.voidCount + ' (' + money(st.voidTotal) + ')') +
      rRow('Items cancelled after KOT', String(d.cancels)) + rRow('Unpaid bills', st.pendingCount + ' (' + money(st.unpaid) + ')') + rRow('Cash expenses', money(st.cashExp));
    if (d.shifts.length) {
      h += '<div class="r-hr"></div>';
      d.shifts.forEach(function (x) { h += rRow('Shift ' + x.no + ' ' + esc(x.byName), x.closedAt ? money(x.countedPaise) + ' (' + (x.diffPaise > 0 ? '+' : '') + money(x.diffPaise) + ')' : 'open'); });
    }
    persist([kvOp('counters')].concat(again ? [] : [auditOp('Z-report printed', 'Z ' + no + ' for ' + fmtDate(tk + 'T12:00:00') + ': sales ' + money(st.sales) + ', ' + st.count + ' bills')]));
    printHtml('<div class="r-slip">' + h + (again ? REPRINT_MARK : '') + '</div>', 'report');
    render();
  };
