  // ---------- Deleting entries (owner request 6 Dec 2026) ----------
  // Owner or manager only, PIN confirmed like a bill void, written to the activity log. Anything linked goes with it,
  // so cash, salaries, credit and stock still add up. Bills are never deleted (GST): they are voided instead.
  function delStaffName(id) { var st = staffById(id); return st ? st.name : 'staff'; }
  var DEL = {
    expense: {
      find: function (id) { return (S.expenses || []).filter(function (e) { return e.id === id; })[0]; },
      title: function (e) { return money(e.amountPaise) + ', ' + e.category + (e.supplier ? ' · ' + e.supplier : ''); },
      block: function (e) {
        if (e.salaryId || e.advanceId || (!e.staffId && e.category === 'Staff wages' && /^(Salary |Advance)/.test(e.note || ''))) return 'This came from Salaries. Delete it on the staff member’s page, so their salary record stays right.';
        if ((S.stockMoves || []).some(function (m) { return m.expId === e.id; })) return 'This is a stock purchase. Delete it in Stock, so the stock count stays right.';
        return null;
      },
      effects: function (e) { var n = (S.expensePays || []).filter(function (p) { return p.expId === e.id; }).length; return ['Your expenses and cash drop by ' + money(e.amountPaise) + '.'].concat(n ? ['Its ' + n + ' later payment' + (n === 1 ? '' : 's') + ' go too.'] : []); },
      apply: function (e) {
        S.expenses = S.expenses.filter(function (x) { return x !== e; });
        var ops = [kvOp('expenses')];
        if ((S.expensePays || []).some(function (p) { return p.expId === e.id; })) { S.expensePays = S.expensePays.filter(function (p) { return p.expId !== e.id; }); ops.push(kvOp('expensePays')); }
        return ops;
      }
    },
    salary: {
      find: function (id) { return (S.salaries || []).filter(function (x) { return x.id === id; })[0]; },
      title: function (sl) { return 'Salary ' + monthName(sl.month) + ', ' + delStaffName(sl.staffId) + ', ' + money(sl.netPaise); },
      block: function () { return null; },
      linked: function (sl) {
        var nm = delStaffName(sl.staffId);
        return (S.expenses || []).filter(function (e) { return e.salaryId === sl.id; })[0] ||
          (S.expenses || []).filter(function (e) { return !e.salaryId && e.category === 'Staff wages' && e.supplier === nm && e.note === 'Salary ' + monthName(sl.month) && e.amountPaise === sl.netPaise; })[0] || null;
      },
      effects: function (sl) { var e = DEL.salary.linked(sl); return ['The month shows as not paid again.'].concat(e ? ['Its Staff wages expense of ' + money(e.amountPaise) + ' goes too.'] : []).concat(sl.advancePaise ? ['The advance cut of ' + money(sl.advancePaise) + ' is owed again.'] : []); },
      apply: function (sl) {
        var e = DEL.salary.linked(sl), ops = [kvOp('salaries')];
        S.salaries = S.salaries.filter(function (x) { return x !== sl; });
        if (e) { S.expenses = S.expenses.filter(function (x) { return x !== e; }); ops.push(kvOp('expenses')); }
        if ((S.advances || []).some(function (a) { return a.salaryId === sl.id; })) { S.advances = S.advances.filter(function (a) { return a.salaryId !== sl.id; }); ops.push(kvOp('advances')); }
        return ops;
      }
    },
    advance: {
      find: function (id) { return (S.advances || []).filter(function (x) { return x.id === id; })[0]; },
      title: function (a) { return 'Advance ' + money(a.amountPaise) + ' to ' + (a.name || delStaffName(a.staffId)); },
      block: function (a) { return a.kind !== 'given' ? 'This was taken back from a salary. Delete that salary instead.' : null; },
      linked: function (a) {
        return (S.expenses || []).filter(function (e) { return e.advanceId === a.id; })[0] ||
          (S.expenses || []).filter(function (e) { return !e.advanceId && e.category === 'Staff wages' && e.supplier === a.name && e.at === a.at && e.amountPaise === a.amountPaise && /^Advance/.test(e.note || ''); })[0] || null;
      },
      effects: function (a) { var e = DEL.advance.linked(a); return ['They owe ' + money(a.amountPaise) + ' less.'].concat(e ? ['Its Staff wages expense goes too.'] : []); },
      apply: function (a) {
        var e = DEL.advance.linked(a), ops = [kvOp('advances')];
        S.advances = S.advances.filter(function (x) { return x !== a; });
        if (e) { S.expenses = S.expenses.filter(function (x) { return x !== e; }); ops.push(kvOp('expenses')); }
        return ops;
      }
    },
    attendance: {
      find: function (id) { return (S.attendance || []).filter(function (x) { return x.id === id; })[0]; },
      title: function (r) { return (r.name || delStaffName(r.staffId)) + ', ' + fmtDate(r.in) + ' ' + tFmt.format(new Date(r.in)) + ' to ' + (r.out ? tFmt.format(new Date(r.out)) : 'now'); },
      block: function () { return null; },
      effects: function () { return ['Days present and hours worked change for that month.']; },
      apply: function (r) { S.attendance = S.attendance.filter(function (x) { return x !== r; }); return [kvOp('attendance')]; }
    },
    repay: {
      find: function (id) { return (S.ledger || []).filter(function (x) { return x.id === id; })[0]; },
      title: function (e) { return 'Credit payment ' + money(e.amountPaise) + ', ' + fmtDate(e.at); },
      block: function () { return null; },
      effects: function (e) { return ['The customer owes ' + money(e.amountPaise) + ' more again.', 'Cash for that day drops if it was paid in cash.']; },
      apply: function (e) { S.ledger = S.ledger.filter(function (x) { return x !== e; }); return [kvOp('ledger')]; }
    },
    stockMove: {
      find: function (id) { return (S.stockMoves || []).filter(function (x) { return x.id === id; })[0]; },
      title: function (m) { var x = stockById(m.itemId); return (x ? x.name : 'Stock') + ': ' + (m.delta > 0 ? '+' : '') + qtyText(m.delta) + (x ? ' ' + x.unit : '') + ' (' + m.reason + ')'; },
      block: function (m) {
        var x = stockById(m.itemId); if (!x) return 'That stock item is gone.';
        var mine = (S.stockMoves || []).filter(function (y) { return y.itemId === m.itemId; });
        if (mine[mine.length - 1] !== m) return 'Only the newest entry of an item can be deleted. Delete the newer ones first.';
        if (m.reason === 'Starting stock') return 'This is the starting count. Use Count to correct it.';
        if (Math.abs(x.qty - m.after) > 0.0005) return 'The count changed after this entry. Use Count to correct it.';
        return null;
      },
      effects: function (m) { var x = stockById(m.itemId), e = m.expId && DEL.expense.find(m.expId); return ['Stock goes back to ' + qtyText(x.qty - m.delta) + ' ' + x.unit + '.'].concat(e ? ['Its purchase expense of ' + money(e.amountPaise) + ' goes too.'] : []); },
      apply: function (m) {
        var x = stockById(m.itemId), ops = [kvOp('stock'), kvOp('stockMoves')];
        x.qty = Math.round((x.qty - m.delta) * 1000) / 1000;
        if (m.kind === 'in' && 'prevAvg' in m) { if (m.prevAvg == null) delete x.avgCost; else x.avgCost = m.prevAvg; if (m.prevLast == null) delete x.lastCost; else x.lastCost = m.prevLast; }
        S.stockMoves = S.stockMoves.filter(function (y) { return y !== m; });
        if (m.expId && DEL.expense.find(m.expId)) { S.expenses = S.expenses.filter(function (e) { return e.id !== m.expId; }); ops.push(kvOp('expenses')); }
        return ops;
      }
    },
    category: {
      find: function (id) { return S.categories.filter(function (c) { return c.id === id; })[0]; },
      title: function (c) { return 'Menu section ' + c.name; },
      block: function (c) { var n = S.items.filter(function (i) { return i.active && i.categoryId === c.id; }).length; return n ? 'Move or remove its ' + n + ' dish' + (n === 1 ? '' : 'es') + ' first.' : null; },
      effects: function () { return ['The section disappears from the menu. Old bills are not changed.']; },
      apply: function (c) { S.categories = S.categories.filter(function (x) { return x !== c; }); return [kvOp('categories')]; }
    }
  };
  function delLink(kind, id) { return can('void') ? '<button type="button" class="link link-del" data-act="delAsk" data-kind="' + kind + '" data-arg="' + esc(id) + '">Delete</button>' : ''; }
  ACT.delAsk = function (el) {
    if (!need('void', 'Only a manager or owner can delete entries.')) return;
    var k = DEL[el.dataset.kind], x = k && k.find(el.dataset.arg);
    if (!x) return toast('That entry is already gone.');
    var why = k.block(x); if (why) return toast(why);
    var args = { kind: el.dataset.kind, id: el.dataset.arg, back: UI.sheet ? { name: UI.sheet.name, args: UI.sheet.args } : null };
    askPin('Deleting an entry').then(function (ok) { if (ok) openSheet('delConfirm', args); });
  };
  SHEETS.delConfirm = function (a) {
    var k = DEL[a.kind], x = k && k.find(a.id);
    if (!x) return { title: 'Delete', body: '<p style="margin:0">That entry is already gone.</p>' };
    return { title: 'Delete this entry?', body: '<div class="del-box"><p class="t1" style="margin:0">' + esc(k.title(x)) + '</p><ul class="del-fx">' + k.effects(x).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      '<p class="t2" style="margin:0">This cannot be undone. It is written in the activity log with your name.</p></div>' +
      '<div class="btnrow"><button class="btn btn-soft flex1" data-act="delCancel">Keep it</button><button class="btn btn-danger flex1" data-act="delDo">Delete</button></div>' };
  };
  ACT.delCancel = function () { var b = UI.sheet && UI.sheet.args && UI.sheet.args.back; closeSheet(true); if (b) openSheet(b.name, b.args); };
  ACT.delDo = function () {
    var a = UI.sheet && UI.sheet.args; if (!a) return;
    if (!can('void')) { closeSheet(true); return toast('Only a manager or owner can delete entries.'); }
    var k = DEL[a.kind], x = k && k.find(a.id);
    if (!x) { closeSheet(true); return toast('That entry is already gone.'); }
    var why = k.block(x); if (why) { closeSheet(true); return toast(why); }
    var label = k.title(x), ops = k.apply(x);
    ops.push(auditOp('Entry deleted', label));
    persist(ops);
    var b = a.back; closeSheet(true); render();
    if (b && b.name !== 'delConfirm') openSheet(b.name, b.args);
    toast('Deleted: ' + label);
  };
  SHEETS.expense = function (a) {
    var pre = a && a.cat, parties = (S.ledgers || []).filter(function (l) { return l.kind === 'party'; });
    return { autofocus: true, title: 'Add an expense', body: '<form class="form exp-modern" data-submit="expense" novalidate>' +
      field('exp-amt', 'Amount (' + CURSYM() + ')', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="exp-amt" inputmode="decimal" maxlength="9" autocomplete="off" placeholder="0" data-in="expAmtFit"></div>') +
      /* Quick +₹100…+₹2,000 buttons removed at the owner's request (7 Dec 2026). */
      '<div class="field"><label for="exp-cat">Ledger</label><select class="input" id="exp-cat">' +
        (parties.length ? '<optgroup label="People and shops">' + parties.map(function (l) { return '<option value="P:' + esc(l.id) + '"' + (a && a.party === l.id ? ' selected' : '') + '>' + esc(l.name) + '</option>'; }).join('') + '</optgroup><optgroup label="Spending">' : '') +
        expCats().map(function (c, i) { return '<option' + (EXP_WAGE_RE.test(c) ? ' data-wage="1"' : '') + (c === pre || (!pre && !(a && a.party) && i === 0) ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + (parties.length ? '</optgroup>' : '') + '<option value="__new">+ New ledger…</option></select></div>' +
      expStaffHtml() +
      (parties.length ? '<div class="field exp-for"><label for="exp-for">What for?</label><select class="input" id="exp-for">' + expCats().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></div>' : '') +
      '<div class="exp-new">' + field('exp-newcat', 'New ledger name', '<input class="input" id="exp-newcat" maxlength="40" autocomplete="off" placeholder="Like Electricity or Gas cylinder">') + '</div>' +
      '<div class="field"><span class="flabel">Is it paid?</span><div class="lk-side exp-paid"><label class="lk-opt lk-sm"><input type="radio" name="exp-paid" value="now" checked><span class="t1">Paid now</span></label><label class="lk-opt lk-sm"><input type="radio" name="exp-paid" value="later"><span class="t1">Pay later</span></label></div></div>' +
      '<div class="field exp-method-f"><label for="exp-method">Paid by</label><select class="input exp-msel" id="exp-method">' + methodOptions('cash') + '</select>' +
        '<div class="exp-mchips" role="radiogroup" aria-label="Paid by">' + [['cash', 'cash'], ['upi', 'qr'], ['card', 'card'], ['bank', 'wallet'], ['other', 'dots']].map(function (m) { return '<button type="button" class="exp-mc' + (m[0] === 'cash' ? ' on' : '') + '" role="radio" aria-checked="' + (m[0] === 'cash') + '" data-act="expMethod" data-arg="' + m[0] + '">' + ic(m[1], 18, 2) + '<span>' + esc(EXP_METHODS[m[0]]) + '</span></button>'; }).join('') + '</div></div>' +
      field('exp-supplier', 'Supplier or shop (optional)', '<input class="input" id="exp-supplier" maxlength="60" autocomplete="off" list="exp-parties">' + (parties.length ? '<datalist id="exp-parties">' + parties.map(function (l) { return '<option value="' + esc(l.name) + '"></option>'; }).join('') + '</datalist>' : ''), parties.length ? 'Pick one of your ledgers and it is added to that ledger.' : '') +
      field('exp-note', 'Note (optional)', '<input class="input" id="exp-note" maxlength="80" autocomplete="off">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block exp-save" type="submit">' + ic('check', 20, 2.6) + 'Save expense</button></form>' };
  };
  SUB.expense = function (form) {
    var amt = E.parseRupees(form.querySelector('#exp-amt').value);
    showErr('exp-amt', '');
    if (amt == null || amt <= 0) return showErr('exp-amt', 'Type the amount' + inCur() + ', like 120 or 45.50.');
    var pick = form.querySelector('#exp-cat').value, fromParty = null;
    if (pick.indexOf('P:') === 0) {
      fromParty = (S.ledgers || []).filter(function (l) { return 'P:' + l.id === pick; })[0];
      if (!fromParty) return showErr('exp-amt', 'That ledger can no longer be found.');
      pick = form.querySelector('#exp-for').value;
    }
    var typed = pick === '__new' ? form.querySelector('#exp-newcat').value.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
    if (pick === '__new') {
      showErr('exp-newcat', '');
      if (!typed) return showErr('exp-newcat', 'Type a name for the new ledger.');
      var same = expCats().filter(function (c) { return c.toLowerCase() === typed.toLowerCase(); })[0];
      if (same) typed = same;
      else { vouchers(); if (Object.keys(ACC).some(function (k) { return k.indexOf('exp:') !== 0 && accName(k).toLowerCase() === typed.toLowerCase(); })) return showErr('exp-newcat', 'A ledger called ' + typed + ' already exists. Choose another name.'); }
    }
    var cat = typed || pick;
    var pEl = form.querySelector('input[name=exp-paid]:checked'), paidNow = !pEl || pEl.value === 'now';
    var method = paidNow ? form.querySelector('#exp-method').value : null;
    var supplier = fromParty ? fromParty.name : form.querySelector('#exp-supplier').value.trim().slice(0, 60);
    var stEl = form.querySelector('#exp-staff'), staffPick = null;
    if (!fromParty && EXP_WAGE_RE.test(cat) && stEl && stEl.value) {
      staffPick = (S.staff || []).filter(function (st) { return st.id === stEl.value; })[0] || null;
      if (staffPick) supplier = staffPick.name;
    }
    var pm = (S.ledgers || []).filter(function (l) { return l.kind === 'party' && l.name.toLowerCase() === supplier.toLowerCase(); })[0];
    if (pm) supplier = pm.name;
    var note = form.querySelector('#exp-note').value.trim().slice(0, 80);
    S.expenses = S.expenses || [];
    S.expenseCats = S.expenseCats || [];
    var ops = [];
    if (typed && expCats().indexOf(typed) < 0) { S.expenseCats.push(typed); ops.push(kvOp('expenseCats')); }
    S.expenses.push({ id: uid(), at: nowIso(), amountPaise: amt, category: cat, paid: paidNow, method: method, supplier: supplier, staffId: staffPick ? staffPick.id : null, note: note, by: UI.user ? UI.user.name : '', branchId: curBranch().id });
    persist(ops.concat([kvOp('expenses'), auditOp('Expense added', money(amt) + ', ' + cat + (staffPick ? ' to ' + staffPick.name : '') + (paidNow ? ', paid ' + EXP_METHODS[method] : ', to pay later'))]));
    if (UI.screen === 'accounts') { UI.accTab = 'ledger'; UI.accAcc = fromParty ? 'L:' + fromParty.id : 'exp:' + cat; }
    closeSheet(true);
    render();
    toast('Expense saved' + (typed && typed !== pick ? ' in the new ledger ' + typed : '') + '.');
  };
  SHEETS.expPay = function (a) {
    var e = (S.expenses || []).filter(function (x) { return x.id === a.expId; })[0];
    var owed = e ? expOwed(e) : 0;
    if (!e || owed <= 0) return { title: 'Record payment', body: '<p class="empty">This expense is already paid.</p>' };
    return { autofocus: true, title: 'Record payment', body: '<form class="form" data-submit="expPay" data-exp="' + esc(e.id) + '" novalidate>' +
      '<p class="t2" style="margin:0">' + esc(e.category) + (e.supplier ? ' · ' + esc(e.supplier) : '') + '. Still to pay ' + money(owed) + '.</p>' +
      field('pay-amt', 'Paying now (' + CURSYM() + ')', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="pay-amt" inputmode="decimal" maxlength="9" autocomplete="off" value="' + (owed / 100).toFixed(2) + '"></div>') +
      '<div class="field"><label for="pay-method">Paid by</label><select class="input" id="pay-method">' + methodOptions('cash') + '</select></div>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save payment</button></form>' };
  };
  SUB.expPay = function (form) {
    var id = form.getAttribute('data-exp');
    var e = (S.expenses || []).filter(function (x) { return x.id === id; })[0];
    if (!e) return showErr('pay-amt', 'This expense can no longer be found.');
    var owed = expOwed(e);
    if (owed <= 0) return showErr('pay-amt', 'This expense is already paid.');
    var amt = E.parseRupees(form.querySelector('#pay-amt').value);
    showErr('pay-amt', '');
    if (amt == null || amt <= 0) return showErr('pay-amt', 'Type the amount' + inCur() + ', like 120 or 45.50.');
    if (amt > owed) return showErr('pay-amt', 'That is more than the ' + money(owed) + ' still to pay.');
    var method = form.querySelector('#pay-method').value;
    S.expensePays = S.expensePays || [];
    S.expensePays.push({ id: uid(), expId: e.id, amountPaise: amt, method: method, at: nowIso(), by: UI.user ? UI.user.name : '', branchId: branchOf(e).id });
    persist([kvOp('expensePays'), auditOp('Expense payment', money(amt) + ' ' + EXP_METHODS[method] + ' for ' + e.category)]);
    closeSheet(true);
    render();
    toast('Payment saved.');
  };

  // The old Money summary screen was the same as Accounts > Summary, so it was removed.
  // Old links and saved shortcuts open Accounts > Summary instead.
  SCREENS.money = function () { UI.screen = 'accounts'; UI.accTab = 'simple'; return SCREENS.accounts(); };

  // ----- credit book -----
  SCREENS.credit = function () {
    setTop('surface');
    if (isDesk()) return deskCredit();
    var rows = creditBook().filter(function (r) { return r.owed > 0; });
    var total = rows.reduce(function (s, r) { return s + r.owed; }, 0);
    var list = rows.map(function (r) {
      return '<button class="li" data-act="creditOpen" data-arg="' + esc(r.key) + '"><span class="grow"><span class="t1">' + esc(r.name || 'No name') + '</span><span class="t2">' + (r.phone ? esc(fmtPhone(r.phone)) : 'No mobile number') + ', ' + r.sales.length + ' credit ' + (r.sales.length === 1 ? 'bill' : 'bills') + '</span></span><span class="amt">' + money(r.owed) + '</span></button>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Credit book</h1></div>' +
      '<div class="content"><div class="card"><span class="t2">Customers owe you</span><span style="font-size:30px;font-weight:700">' + money(total) + '</span></div>' +
      (list ? '<div class="panel">' + list + '</div>' : '<p class="empty">Nobody owes you money. When you record a sale on credit, the customer appears here.</p>') +
      '<p class="hint">Balances come from the bills and repayments, never typed in. Cancelled bills are left out.</p></div></div>' + navHtml('');
  };
  ACT.creditOpen = function (el) { openSheet('creditStatement', { key: el.dataset.arg }); };
  SHEETS.creditStatement = function (a) {
    var r = creditBook().filter(function (x) { return x.key === a.key; })[0];
    if (!r) return { title: 'Customer', body: '<p style="margin:0">No credit record.</p>' };
    var lines = r.sales.map(function (x) { return { at: x.at, label: 'Bill ' + (x.bill || '') + ' on credit', amt: '+' + money(x.amountPaise) }; })
      .concat(r.repays.map(function (x) { return { at: x.at, label: 'Paid, ' + EXP_METHODS[x.method], amt: '−' + money(x.amountPaise), del: x.id ? delLink('repay', x.id) : '' }; }))
      .sort(function (x, y) { return x.at < y.at ? 1 : -1; });
    return { title: esc(r.name || 'Customer'), body: '<p class="t2" style="margin:0">' + (r.phone ? esc(fmtPhone(r.phone)) : 'No mobile number') + '</p>' +
      '<div class="card" style="padding:12px 14px"><span class="t2">Owes now</span><span style="font-size:26px;font-weight:700">' + money(Math.max(0, r.owed)) + '</span></div>' +
      '<div class="sums">' + lines.map(function (l) { return '<div class="sumrow"><span>' + esc(l.label) + ', ' + fmtDate(l.at) + '</span><span>' + l.amt + (l.del ? ' ' + l.del : '') + '</span></div>'; }).join('') + '</div>' +
      (r.owed > 0 ? '<button class="btn btn-primary block" data-act="creditRepayOpen" data-arg="' + esc(r.key) + '">Receive payment</button>' : '<p class="t2" style="margin:0">Nothing owed.</p>') };
  };
  ACT.creditRepayOpen = function (el) { openSheet('repay', { key: el.dataset.arg }); };
  SHEETS.repay = function (a) {
    var r = creditBook().filter(function (x) { return x.key === a.key; })[0];
    var owed = r ? Math.max(0, r.owed) : 0;
    return { autofocus: true, title: 'Receive payment', body: '<form class="form" data-submit="repay" novalidate>' +
      '<p class="t2" style="margin:0">' + esc(r ? (r.name || 'Customer') : 'Customer') + ' owes ' + money(owed) + '.</p>' +
      field('rep-amt', 'Amount received (' + CURSYM() + ')', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="rep-amt" inputmode="decimal" maxlength="9" autocomplete="off" value="' + E.paiseToDecimal(owed) + '"></div>') +
      '<div class="field"><label for="rep-method">How was it paid?</label><select class="input" id="rep-method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option></select></div>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Record payment</button></form>' };
  };
  SUB.repay = function (form) {
    var a = UI.sheet.args;
    var r = creditBook().filter(function (x) { return x.key === a.key; })[0];
    var owed = r ? Math.max(0, r.owed) : 0;
    var amt = E.parseRupees(form.querySelector('#rep-amt').value);
    showErr('rep-amt', '');
    if (amt == null || amt <= 0) return showErr('rep-amt', 'Type the amount' + inCur() + '.');
    if (amt > owed) return showErr('rep-amt', 'More than the ' + money(owed) + ' owed.');
    var method = form.querySelector('#rep-method').value;
    S.ledger = S.ledger || [];
    S.ledger.push({ id: uid(), type: 'repayment', key: a.key, amountPaise: amt, method: method, at: nowIso(), by: UI.user ? UI.user.name : '' });
    persist([kvOp('ledger'), auditOp('Credit payment received', money(amt) + ' ' + EXP_METHODS[method] + ' from ' + (r && r.name ? r.name : 'customer'))]);
    closeSheet(true);
    render();
    toast('Payment recorded.');
  };

  // ----- Bills screen: filters and the money ledger -----
  // Filters: day, order type and how it was paid. Ledger: every rupee in and out, in time order, with a running balance.
  // Filter concept: WHEN is always on screen (one row). Everything else (status, type, paid by) sits behind one
  // Filters button with a count; what is switched on shows as chips you can tap to remove. A line under it says
  // how many bills and how much money you are looking at, and how many are not paid.
  var BF = {
    status: [['all', 'All'], ['paid', 'Paid'], ['notpaid', 'Not paid'], ['void', 'Cancelled']],
    type: [['all', 'All'], ['dine_in', 'Dine-in'], ['takeaway', 'Takeaway'], ['delivery', 'Delivery']],
    pay: [['all', 'All'], ['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['credit', 'Credit']]
  };
  var BF_DAY = [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'Last 7 days'], ['all', 'All']];
  function billsF() {
    if (UI.billsFilter === 'open') UI.billsFilter = 'all';
    if (UI.billsStatus === 'running') UI.billsStatus = 'notpaid'; // owner 18 Dec 2026: running and unpaid orders show on Bills again, under Not paid
    if (UI.billsFilter === 'range' && !(UI.billsFrom && UI.billsTo)) UI.billsFilter = 'today';
    if (billsTodayOnly()) { UI.billsFilter = 'today'; UI.billsFrom = UI.billsTo = ''; }
    return { day: UI.billsFilter || 'today', from: UI.billsFrom || '', to: UI.billsTo || '', status: UI.billsStatus || 'all', type: UI.billsType || 'all', pay: UI.billsPay || 'all' };
  }
  function billsList(f) {
    var tk = todayKey(), yk = shiftDay(tk, -1), wk = shiftDay(tk, -6);
    return S.orders.filter(function (o) {
      if (!inBranch(o)) return false;
      // Owner 18 Dec 2026: All includes orders not paid yet (running with saved items, or bill printed); Not paid shows only them.
      var unpaidO = (o.status === 'open' && orderSaved(o) && liveLines(o).length > 0) || o.status === 'billed';
      if (o.status === 'open' && !unpaidO) return false;
      if (f.status === 'notpaid' && !unpaidO) return false;
      if (f.type !== 'all' && o.type !== f.type) return false;
      if (f.pay !== 'all' && !(o.payments || []).some(function (p) { return p.method === f.pay; })) return false;
      if (f.status === 'running' && o.status !== 'open') return false;
      if (f.status === 'paid' && o.status !== 'paid') return false;
      if (f.status === 'void' && !(o.status === 'void' || o.status === 'cancelled')) return false;
      var day = dayKeyOf(o.billedAt || o.createdAt);
      if (f.day === 'today' && day !== tk && o.status !== 'open') return false;
      if (f.day === 'yesterday' && day !== yk && !unpaidO) return false;
      if (f.day === 'week' && day < wk && o.status !== 'open') return false;
      if (f.day === 'range' && (day < f.from || day > f.to)) return false;
      return true;
    });
  }
  function billsTotal(list) {
    return list.reduce(function (t, o) { return (o.status === 'void' || o.status === 'cancelled') ? t : t + ((o.snapshot || billOf(o)).total || 0); }, 0);
  }
  function billsActive(f) { return ['status', 'type', 'pay'].filter(function (k) { return f[k] !== 'all'; }); }
  function bfLabel(k, v) { return BF[k].filter(function (x) { return x[0] === v; })[0][1]; }
  // Rich colour icon tiles for the Bills bar (owner request 28 Nov 2026): white glyph on a coloured rounded square.
  var TILE_SVG = {
    today: '<circle cx="12" cy="12" r="4.2" fill="#fff" stroke="none"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    yesterday: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.2 4.2v3.6h3.6"/><path d="M12 8.2V12l2.6 1.7"/>',
    week: '<rect x="3.8" y="5" width="16.4" height="15" rx="3"/><path d="M3.8 5h16.4v4.6H3.8z" fill="#fff" fill-opacity=".9" stroke="none"/><path d="M8.2 3v3.6M15.8 3v3.6"/><path d="M9.6 12.6h4.8l-2.6 5"/>',
    all: '<path d="M12 3.6l8.4 4.4-8.4 4.4-8.4-4.4z" fill="#fff" fill-opacity=".95"/><path d="M3.6 12.2l8.4 4.4 8.4-4.4"/><path d="M3.6 16.2l8.4 4.4 8.4-4.4"/>',
    date: '<rect x="3.8" y="5" width="16.4" height="15" rx="3"/><path d="M3.8 5h16.4v4.6H3.8z" fill="#fff" fill-opacity=".9" stroke="none"/><path d="M8.2 3v3.6M15.8 3v3.6"/><path d="M8.6 14.6l2.4 2.4 4.6-4.6"/>',
    filters: '<path d="M3.5 5h17l-6.5 8v5.5l-4 2V13z" fill="#fff" fill-opacity=".95"/>',
    stall: '<rect x="4" y="4" width="16" height="16" rx="3" fill="#fff" fill-opacity=".22"/><path d="M8 9h8M8 12h8M8 15h5"/>',
    run: '<circle cx="12" cy="12" r="8" fill="#fff" fill-opacity=".22"/><path d="M12 7.5V12l3 2"/>',
    unpaid: '<rect x="3.5" y="6" width="17" height="12" rx="2.5" fill="#fff" fill-opacity=".22"/><path d="M9.5 9.5h5M9.5 11.8h5M11 9.5c2.2 0 2.2 2.3 0 2.3h-1.5l3.5 3"/>',
    paid: '<circle cx="12" cy="12" r="8" fill="#fff" fill-opacity=".22"/><path d="M8.3 12.2l2.5 2.5 4.9-5"/>',
    void: '<circle cx="12" cy="12" r="8" fill="#fff" fill-opacity=".22"/><path d="M9 9l6 6M15 9l-6 6"/>',
    gear: '<circle cx="12" cy="12" r="3" fill="#fff" fill-opacity=".95"/><path fill="#fff" fill-opacity=".22" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z" fill="#fff" fill-opacity=".95"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    summary: '<rect x="4" y="4" width="7" height="7" rx="2" fill="#fff" fill-opacity=".95"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2" fill="#fff" fill-opacity=".95"/>',
    ledger: '<path d="M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z" fill="#fff" fill-opacity=".22"/><path d="M5 16.5a3 3 0 0 1 3-3h11"/><path d="M9 8h6"/>',
    scale: '<path d="M12 4v16"/><path d="M7 20h10"/><path d="M4.5 7.5h15"/><path d="M6.5 7.5l-2.5 6h5z" fill="#fff" fill-opacity=".95"/><path d="M17.5 7.5l-2.5 6h5z" fill="#fff" fill-opacity=".95"/>',
    daybook: '<rect x="4.5" y="3.5" width="15" height="17" rx="2.5" fill="#fff" fill-opacity=".22"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    month: '<rect x="3.8" y="5" width="16.4" height="15" rx="3"/><path d="M3.8 5h16.4v4.6H3.8z" fill="#fff" fill-opacity=".9" stroke="none"/><path d="M8.2 3v3.6M15.8 3v3.6"/><path d="M8 13.2h.01M12 13.2h.01M16 13.2h.01M8 16.8h.01M12 16.8h.01" stroke-width="2.6"/>'
  };
  function tileIc(kind, size) {
    return '<span class="ti ti-' + kind + '" aria-hidden="true"><svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' + TILE_SVG[kind] + '</svg></span>';
  }
  var BF_TILE = { today: 'today', yesterday: 'yesterday', week: 'week', all: 'all' };
  // Bills = finished bills only; running and printed-unpaid orders are on the Orders page (owner 8 Dec 2026).
  var BF_ST = [['all', 'All', 'stall'], ['paid', 'Paid', 'paid'], ['notpaid', 'Not paid', 'unpaid'], ['void', 'Cancelled', 'void']];
  function billsBar() {
    var f = billsF(), list = billsList(f), act = billsActive(f).filter(function (k) { return k !== 'status'; });
    // One rounded pill holds the days and Filters, in the same colours as the Tables area bar (owner request 28 Nov 2026).
    // Top pill = bill status (owner request 7 Dec 2026). Dates are picked with the calendar button beside the count.
    var out = '<div class="bfbar"><div class="bf-top bfp"><div class="bf-when bf-status" role="group" aria-label="Bill status">' + BF_ST.map(function (d) {
      return '<button class="ap' + (f.status === d[0] ? ' on' : '') + '" data-act="billsStatus" data-arg="' + d[0] + '" aria-pressed="' + (f.status === d[0]) + '">' + tileIc(d[2]) + '<span>' + d[1] + '</span></button>'; }).join('') + '</div>' +
      (billsTodayOnly() ? '' : '<button class="ap bf-date' + (f.day === 'range' ? ' on' : '') + '" data-act="billsDate" aria-pressed="' + (f.day === 'range') + '" aria-label="' + (f.day === 'range' ? 'Dates ' + rangeLabel(f.from, f.to) + ', change' : 'Pick dates') + '">' + tileIc('date') + '<span>' + (f.day === 'range' ? rangeLabel(f.from, f.to) : 'Date') + '</span></button>') +
      '</div>';
    var np = liveOrders();
    // Phones: Date and Filters move out of the pill into round buttons beside the summary, so the four day buttons keep their room.
    out += '<div class="bf-row2"><p class="bf-sum">' + (f.day !== 'today' ? '<button type="button" class="link bf-dl" data-act="billsDate">' + (f.day === 'range' ? rangeLabel(f.from, f.to) : BF_DAY.filter(function (d) { return d[0] === f.day; })[0][1].replace(/^All$/, 'All dates')) + '</button> · ' : '') + (function () {
        var un = list.filter(function (o) { return o.status === 'open' || o.status === 'billed'; }), done = list.filter(function (o) { return un.indexOf(o) < 0; });
        if (f.status === 'notpaid') return '<b>' + plural(un.length, 'order', 'orders') + ' not paid</b> · ' + moneyC(billsTotal(un)) + ' to collect';
        return '<b>' + plural(done.length, 'bill', 'bills') + '</b> · ' + moneyC(billsTotal(done)) + (un.length ? ' · <span class="bf-unp">' + un.length + ' not paid (' + moneyC(billsTotal(un)) + ')</span>' : '');
      })() +
      (np.length && f.status !== 'all' && f.status !== 'notpaid' ? ' · <button class="link bf-np" data-act="billsNotPaid">' + np.length + (np.length === 1 ? ' order' : ' orders') + ' not paid yet (' + moneyC(np.reduce(function (t, o) { return t + billOf(o).total; }, 0)) + ') ›</button>' : '') + '</p>' +
      '<div class="bf-tools"><button class="bf-btn bf-fbig' + (act.length ? ' on' : '') + '" data-act="billsFilters" aria-label="Filters' + (act.length ? ', ' + act.length + ' on' : '') + '">' + tileIc('filters') + '<span>Filters</span>' + (act.length ? '<span class="bf-n">' + act.length + '</span>' : '') + '</button>' + (billsTodayOnly() ? '' : '<button class="bf-mini' + (f.day === 'range' ? ' on' : '') + '" data-act="billsDate" aria-pressed="' + (f.day === 'range') + '" aria-label="' + (f.day === 'range' ? 'Dates ' + rangeLabel(f.from, f.to) + ', change' : 'Pick dates') + '">' + tileIc('date', 20) + '</button>') +
      '<button class="bf-mini' + (act.length ? ' on' : '') + '" data-act="billsFilters" aria-label="Filters' + (act.length ? ', ' + act.length + ' on' : '') + '">' + tileIc('filters', 20) + (act.length ? '<span class="bf-mc">' + act.length + '</span>' : '') + '</button></div></div>';
    if (act.length) out += '<div class="bf-on-row">' + act.map(function (k) {
      return '<button class="bf-pill" data-act="billsDrop" data-arg="' + k + '" aria-label="Remove filter ' + bfLabel(k, f[k]) + '">' + bfLabel(k, f[k]) + ic('x', 16, 2.4) + '</button>'; }).join('') +
      '<button class="link bf-clear" data-act="billsClear">Clear all</button></div>';
    return out + '</div>';
  }
  // Date search (owner request 28 Nov 2026): pick one day or a from-to range; it sits in the same pill as Today/Yesterday.
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function keyLabel(k, withYear) { var p = k.split('-'); return (+p[2]) + ' ' + MON[+p[1] - 1] + (withYear ? ' ' + p[0] : ''); }
  function rangeLabel(a, b) {
    if (!a || !b) return 'Date';
    var y = a.slice(0, 4) !== todayKey().slice(0, 4) || b.slice(0, 4) !== a.slice(0, 4);
    if (a === b) return keyLabel(a, y);
    if (a.slice(0, 7) === b.slice(0, 7) && !y) return (+a.slice(8)) + '–' + keyLabel(b);
    return keyLabel(a, y) + ' – ' + keyLabel(b, y);
  }
  function monthStart(k) { return k.slice(0, 8) + '01'; }
  function billsQuick() {
    var t = todayKey(), ms = monthStart(t), lmEnd = shiftDay(ms, -1);
    return [['month', 'This month', ms, t], ['lastmonth', 'Last month', monthStart(lmEnd), lmEnd], ['d30', 'Last 30 days', shiftDay(t, -29), t]];
  }
  ACT.billsDate = function () { if (billsTodayOnly()) return toast('You can see today’s bills only.'); closeSheet(true); openSheet('billsDate'); };
  SHEETS.billsDate = function () {
    var f = billsF(), t = todayKey();
    var from = f.day === 'range' ? f.from : (f.day === 'yesterday' ? shiftDay(t, -1) : f.day === 'week' ? shiftDay(t, -6) : t);
    var to = f.day === 'range' ? f.to : (f.day === 'yesterday' ? shiftDay(t, -1) : t);
    return { title: 'Search by date', body: '<form class="form bfs bfd" data-submit="billsDate" novalidate>' +
      '<div class="bfs-g"><h3 class="bfs-h">Quick pick</h3><div class="bfs-chips" role="group" aria-label="Quick pick">' + BF_DAY.map(function (d) {
        return '<button type="button" class="chip" data-act="billsDay" data-arg="' + d[0] + '" aria-pressed="' + (f.day === d[0]) + '">' + (d[0] === 'all' ? 'All dates' : d[1]) + '</button>'; }).join('') + billsQuick().map(function (q) {
        var on = f.day === 'range' && f.from === q[2] && f.to === q[3];
        return '<button type="button" class="chip" data-act="billsQuick" data-arg="' + q[0] + '" aria-pressed="' + on + '">' + q[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="bfd-row">' + field('bd-from', 'From', '<input class="input" type="date" id="bd-from" max="' + t + '" value="' + from + '">') +
      field('bd-to', 'To', '<input class="input" type="date" id="bd-to" max="' + t + '" value="' + to + '">') + '</div>' +
      '<p class="t2 bfd-tip">For one day, pick the same date in both.</p>' +
      '<div class="bfs-foot">' + (f.day !== 'today' ? '<button type="button" class="btn btn-soft" data-act="billsDateClear">Back to today</button>' : '') +
      '<button class="btn btn-primary grow" type="submit">Show bills</button></div></form>' };
  };
  function setBillsRange(a, b) { UI.billsFrom = a; UI.billsTo = b; UI.billsFilter = 'range'; }
  SUB.billsDate = function (form) {
    var a = form.querySelector('#bd-from').value, b = form.querySelector('#bd-to').value, t = todayKey();
    showErr('bd-from', ''); showErr('bd-to', '');
    if (!/^\d{4}-\d\d-\d\d$/.test(a)) return showErr('bd-from', 'Pick the first date.');
    if (!/^\d{4}-\d\d-\d\d$/.test(b)) return showErr('bd-to', 'Pick the last date.');
    if (a > t) return showErr('bd-from', 'This date has not come yet.');
    if (b > t) b = t;
    if (a > b) { var x = a; a = b; b = x; }
    setBillsRange(a, b); closeSheet(true); render();
  };
  ACT.billsQuick = function (el) {
    var q = billsQuick().filter(function (x) { return x[0] === el.dataset.arg; })[0];
    if (!q) return; setBillsRange(q[2], q[3]); closeSheet(true); render();
  };
  ACT.billsDay = function (el) { UI.billsFilter = el.dataset.arg; UI.billsFrom = UI.billsTo = ''; closeSheet(true); render(); };
  ACT.billsDateClear = function () { UI.billsFilter = 'today'; UI.billsFrom = UI.billsTo = ''; closeSheet(true); render(); };
  ACT.billsFilters = function () { openSheet('billsFilters'); };
  SHEETS.billsFilters = function () {
    var f = billsF(), n = billsList(f).length;
    var group = function (k, title, act) {
      return '<div class="bfs-g"><h3 class="bfs-h">' + title + '</h3><div class="bfs-chips" role="group" aria-label="' + title + '">' + BF[k].map(function (x) {
        return '<button class="chip" data-act="' + act + '" data-arg="' + x[0] + '" aria-pressed="' + (f[k] === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    };
    var dateRow = billsTodayOnly() ? '' : '<div class="bfs-g"><h3 class="bfs-h">Date</h3><button class="bfs-date" data-act="billsDate">' + ic('calendar', 20, 2) + '<span>' + (f.day === 'range' ? rangeLabel(f.from, f.to) : BF_DAY.filter(function (d) { return d[0] === f.day; })[0][1]) + '</span><span class="bfs-date-go">Change' + ic('chevron', 16, 2.2) + '</span></button></div>';
    return { title: 'Filter bills', body: '<div class="form bfs">' + dateRow + group('status', 'Status', 'billsStatus') + group('type', 'Order type', 'billsType') + group('pay', 'Paid by', 'billsPay') +
      '<div class="bfs-foot">' + (billsActive(f).length ? '<button class="btn btn-soft" data-act="billsClear">Clear all</button>' : '') +
      '<button class="btn btn-primary grow" data-act="closeSheet">Show ' + plural(n, 'bill', 'bills') + '</button></div></div>' };
  };
  ACT.billsStatus = function (el) { UI.billsStatus = el.dataset.arg; render(); };
  ACT.billsType = function (el) { UI.billsType = el.dataset.arg; render(); };
  ACT.billsPay = function (el) { UI.billsPay = el.dataset.arg; render(); };
  ACT.billsDrop = function (el) { var k = el.dataset.arg; if (k === 'status') UI.billsStatus = 'all'; if (k === 'type') UI.billsType = 'all'; if (k === 'pay') UI.billsPay = 'all'; render(); };
  ACT.billsNotPaid = function () { UI.ordTab = 'all'; go('orders'); };
  ACT.billsClear = function () { UI.billsStatus = 'all'; UI.billsType = 'all'; UI.billsPay = 'all'; render(); };


  // ----- Company ledger -----
  // One book for the whole business, built from what KIRO already records (bills, payments, credit, expenses, salaries).
  // Nothing is typed twice and nothing can be edited here: fix the bill or expense itself and the ledger follows.
  var LEDGER_ACCOUNTS = [
    ['all', 'All money', 'Cash, UPI, card and bank together'], ['cash', 'Cash', 'The cash drawer'], ['upi', 'UPI', 'UPI payments'],
    ['card', 'Card', 'Card machine'], ['bank', 'Bank', 'Bank transfers'], ['customers', 'Customers', 'Sold on credit and paid back'],
    ['sales', 'Sales', 'Bills before GST'], ['gst', 'GST', 'GST collected on bills'], ['expenses', 'Expenses', 'Shop costs'],
    ['staff', 'Staff pay', 'Salaries and advances']
  ];
  var MONEY_ACCTS = ['cash', 'upi', 'card', 'bank'];
  function ledgerPeriodOk(at) {
    var p = UI.ledgerPeriod || 'today', d = dayKeyOf(at), tk = todayKey();
    if (p === 'today') return d === tk;
    if (p === 'yesterday') return d === shiftDay(tk, -1);
    if (p === 'month') return d.slice(0, 7) === tk.slice(0, 7);
    return true;
  }
  // Every entry: { at, what, ref, party, acct, inP, outP } — one line per account it touches.
  function companyEntries() {
    var out = [];
    var push = function (e) { if (e.at && ledgerPeriodOk(e.at)) out.push(e); };
    S.orders.forEach(function (o) {
      if (o.status !== 'billed' && o.status !== 'paid') return;
      var b = o.snapshot || billOf(o), party = o.customer && (o.customer.name || o.customer.phone) ? (o.customer.name || o.customer.phone) : whereOf(o);
      var at = o.billedAt || o.createdAt, ref = o.invoiceNo || '';
      push({ at: at, what: 'Bill', ref: ref, party: party, acct: 'sales', inP: b.total - b.tax, outP: 0, orderId: o.id });
      if (b.tax) push({ at: at, what: 'GST on bill', ref: ref, party: party, acct: 'gst', inP: b.tax, outP: 0, orderId: o.id });
      (o.payments || []).forEach(function (p) {
        if (p.method === 'credit') push({ at: p.at, what: 'Sold on credit', ref: ref, party: party, acct: 'customers', inP: p.amountPaise, outP: 0, orderId: o.id });
        else if (MONEY_ACCTS.indexOf(p.method) >= 0) push({ at: p.at, what: 'Bill paid', ref: ref, party: party, acct: p.method, inP: p.amountPaise, outP: 0, orderId: o.id });
      });
    });
    (S.ledger || []).forEach(function (e) {
      if (e.type !== 'repayment') return;
      push({ at: e.at, what: 'Credit paid back', ref: '', party: e.key || '', acct: 'customers', inP: 0, outP: e.amountPaise });
      if (MONEY_ACCTS.indexOf(e.method) >= 0) push({ at: e.at, what: 'Credit paid back', ref: '', party: e.key || '', acct: e.method, inP: e.amountPaise, outP: 0 });
    });
    (S.expenses || []).forEach(function (e) {
      var at = e.paidAt || e.at;
      if (!e.paid) return;
      var staff = e.category === 'Staff wages';
      push({ at: at, what: e.category || 'Expense', ref: e.note || '', party: e.supplier || '', acct: staff ? 'staff' : 'expenses', inP: e.amountPaise, outP: 0 });
      if (MONEY_ACCTS.indexOf(e.method) >= 0) push({ at: at, what: e.category || 'Expense', ref: e.note || '', party: e.supplier || '', acct: e.method, inP: 0, outP: e.amountPaise });
    });
    out.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
    return out;
  }
  function ledgerTotals(all, acct) {
    var rows = acct === 'all' ? all.filter(function (e) { return MONEY_ACCTS.indexOf(e.acct) >= 0; }) : all.filter(function (e) { return e.acct === acct; });
    var tin = 0, tout = 0;
    rows.forEach(function (r) { tin += r.inP; tout += r.outP; });
    return { rows: rows, tin: tin, tout: tout };
  }
  // Column words per account, so each book reads naturally.
  function ledgerWords(acct) {
    if (acct === 'customers') return ['Given on credit', 'Paid back', 'Still to collect'];
    if (acct === 'sales' || acct === 'gst') return ['Billed', '—', 'Total'];
    if (acct === 'expenses' || acct === 'staff') return ['Spent', '—', 'Total'];
    return ['Money in', 'Money out', 'Balance'];
  }
  ACT.ledgerPeriod = function (el) { UI.ledgerPeriod = el.dataset.arg; render(); };
  ACT.ledgerAcct = function (el) { UI.ledgerAcct = el.dataset.arg; render(); };
  SCREENS.ledger = function () {
    setTop('surface');
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Company ledger</h1>' +
      '<button class="chipbtn" data-act="ledgerCsv">' + ic('download', 18) + '<span>Download</span></button></div>';
    var period = UI.ledgerPeriod || 'today', acct = UI.ledgerAcct || 'all';
    var all = companyEntries();
    var chip = function (act, cur, k, label) { return '<button class="chip" data-act="' + act + '" data-arg="' + k + '" aria-pressed="' + (cur === k) + '">' + label + '</button>'; };
    var bar = '<div class="bfbar"><div class="bf-row"><span class="bf-l">Period</span><div class="chips bf-chips" role="group" aria-label="Period">' +
      chip('ledgerPeriod', period, 'today', 'Today') + chip('ledgerPeriod', period, 'yesterday', 'Yesterday') + chip('ledgerPeriod', period, 'month', 'This month') + chip('ledgerPeriod', period, 'all', 'All time') + '</div></div></div>';
    // Account cards: tap one to open its book
    var cards = '<div class="lg-accts">' + LEDGER_ACCOUNTS.map(function (a) {
      var tt = ledgerTotals(all, a[0]), w = ledgerWords(a[0]);
      var val = w[1] === '—' ? tt.tin : tt.tin - tt.tout;
      return '<button class="lg-acct" data-act="ledgerAcct" data-arg="' + a[0] + '" aria-pressed="' + (acct === a[0]) + '"><span class="t2">' + a[1] + '</span>' +
        '<span class="lg-v">' + (val < 0 ? '− ' : '') + moneyC(Math.abs(val)) + '</span><span class="lg-s">' + a[2] + '</span></button>';
    }).join('') + '</div>';
    var cur = ledgerTotals(all, acct), words = ledgerWords(acct), name = LEDGER_ACCOUNTS.filter(function (a) { return a[0] === acct; })[0][1];
    var bal = 0, rows = cur.rows.map(function (r) { bal += r.inP - r.outP; return { r: r, bal: bal }; });
    var acctLabel = function (k) { var a = LEDGER_ACCOUNTS.filter(function (x) { return x[0] === k; })[0]; return a ? a[1] : k; };
    var body;
    if (!rows.length) body = '<p class="empty">Nothing in ' + esc(name) + ' for this period.</p>';
    else if (isDesk()) {
      var cols = [['Date and time'], ['Entry'], ['Party']];
      if (acct === 'all') cols.push(['Account']);
      cols.push([words[0], 'tnum']); if (words[1] !== '—') cols.push([words[1], 'tnum']); cols.push([words[2], 'tnum']);
      body = dtable(cols, rows.map(function (x) {
        var r = x.r;
        return '<tr' + (r.orderId ? ' data-act="billDetail" data-arg="' + r.orderId + '" class="drow"' : '') + '><td>' + fmtDate(r.at) + ', ' + fmtTime(r.at) + '</td>' +
          '<td>' + esc(r.what) + (r.ref ? ' <span class="t2">' + esc(r.ref) + '</span>' : '') + '</td><td>' + (r.party ? esc(r.party) : '—') + '</td>' +
          (acct === 'all' ? '<td>' + esc(acctLabel(r.acct)) + '</td>' : '') +
          '<td class="tnum">' + (r.inP ? '<span class="lg-plus">' + moneyC(r.inP) + '</span>' : '—') + '</td>' +
          (words[1] !== '—' ? '<td class="tnum">' + (r.outP ? '<span class="lg-minus">' + moneyC(r.outP) + '</span>' : '—') + '</td>' : '') +
          '<td class="tnum"><b>' + (x.bal < 0 ? '− ' : '') + moneyC(Math.abs(x.bal)) + '</b></td></tr>';
      }));
    } else {
      body = '<div class="panel">' + rows.slice().reverse().map(function (x) {
        var r = x.r, v = r.inP ? '<span class="lg-plus">+ ' + moneyC(r.inP) + '</span>' : '<span class="lg-minus">− ' + moneyC(r.outP) + '</span>';
        return '<div class="li"' + (r.orderId ? ' data-act="billDetail" data-arg="' + r.orderId + '"' : '') + '><span class="grow"><span class="t1">' + esc(r.what) + (r.party ? ' · ' + esc(r.party) : '') + '</span>' +
          '<span class="t2">' + fmtDate(r.at) + ', ' + fmtTime(r.at) + (acct === 'all' ? ' · ' + esc(acctLabel(r.acct)) : '') + (r.ref ? ' · ' + esc(r.ref) : '') + '</span></span>' +
          '<span style="text-align:right;display:flex;flex-direction:column;gap:2px">' + v + '<span class="t2">' + (x.bal < 0 ? '− ' : '') + moneyC(Math.abs(x.bal)) + '</span></span></div>';
      }).join('') + '</div>';
    }
    var sum = '<div class="lg-sum">' +
      '<div class="lg-box lg-in"><span class="t2">' + words[0] + '</span><span class="lg-v">' + moneyC(cur.tin) + '</span></div>' +
      (words[1] !== '—' ? '<div class="lg-box lg-out"><span class="t2">' + words[1] + '</span><span class="lg-v">' + moneyC(cur.tout) + '</span></div>' : '') +
      '<div class="lg-box lg-net"><span class="t2">' + words[2] + '</span><span class="lg-v">' + (cur.tin - cur.tout < 0 ? '− ' : '') + moneyC(Math.abs(cur.tin - cur.tout)) + '</span></div></div>';
    return '<div class="screen">' + banner() + head + bar + '<div class="content lg-content">' + cards +
      '<h2 class="h2" style="margin:4px 0 0">' + esc(name) + '</h2>' + sum + body +
      '<p class="hint" style="margin:0">Built from your bills, payments, credit, expenses and salaries, so it always matches them. Sales are before GST; GST is kept in its own book. Credit sales count as money in only when the customer pays. Balances start from the first entry in the period; opening balances are not entered yet.</p></div></div>' + navHtml('');
  };
  ACT.ledgerCsv = function () {
    if (!need('reports', 'Only an owner or manager can download the ledger.')) return;
    var acctName = {}; LEDGER_ACCOUNTS.forEach(function (a) { acctName[a[0]] = a[1]; });
    var q = function (s) { s = String(s == null ? '' : s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var lines = ['Date,Time,Account,Entry,Reference,Party,In (Rs),Out (Rs)'];
    companyEntries().forEach(function (r) {
      lines.push([fmtDate(r.at), fmtTime(r.at), acctName[r.acct] || r.acct, r.what, r.ref, r.party, E.paiseToDecimal(r.inP), E.paiseToDecimal(r.outP)].map(q).join(','));
    });
    var data = '\ufeff' + lines.join('\n'), filename = 'kiro-ledger-' + (UI.ledgerPeriod || 'today') + '-' + todayKey() + '.csv';
    try {
      var blob = new Blob([data], { type: 'text/csv' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast('Ledger downloaded.');
    } catch (e) { toast('This screen can’t save files.'); }
  };

  // ----- Report graph cards (Sales, Bills, Expenses): 7, 14 or 30 days, change vs the period before, tap a day to see it -----
  var RG_CARDS = [
    { id: 'sales', title: 'Sales', colour: '#16A34A', val: function (st) { return st.sales; }, money: true, act: 'goto', arg: 'bills' },
    { id: 'bills', title: 'Bills', colour: '#2563EB', val: function (st) { return st.count; }, money: false, act: 'goto', arg: 'bills' },
    { id: 'exp', title: 'Expenses', colour: '#EA580C', val: function (st) { return st.expTotal; }, money: true, act: 'goto', arg: 'expenses', downIsGood: true }
  ];
  var rgDayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short' });

  // ----- Stock (inventory): everything the shop keeps, not just dishes -----
  // Kitchen supplies, cleaning, plates and cutlery, packaging and anything else. Quantities are whole thousandths
  // (1.5 kg is 1500), never floats. Every change is a movement (in, out, count) with who and why; nothing is edited.
  var STOCK_CATS = [['kitchen', 'Kitchen supplies'], ['cleaning', 'Cleaning'], ['plates', 'Utensils'], ['packing', 'Packaging'], ['other', 'Other']];
  var STOCK_UNITS = ['kg', 'g', 'litre', 'ml', 'piece', 'packet', 'box', 'bottle', 'dozen'];
  var OUT_REASONS = [['staff', 'Given to staff'], ['used', 'Used'], ['expired', 'Expired, thrown away'], ['wasted', 'Wasted or spoiled'], ['broken', 'Broken or lost'], ['other', 'Other']];
  function qtyText(m) { var s = (m / 1000).toFixed(3).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; }
  function parseQty(v) { v = String(v || '').trim(); if (!/^\d{1,7}(\.\d{1,3})?$/.test(v)) return null; return Math.round(parseFloat(v) * 1000); }
  function stockById(id) { return (S.stock || []).filter(function (x) { return x.id === id; })[0] || null; }
  function stockLowList() { return (S.stock || []).filter(function (x) { return x.low > 0 && x.qty <= x.low; }); }
  function stockCatName(k) { var c = STOCK_CATS.filter(function (x) { return x[0] === k; })[0]; return c ? c[1] : 'Other'; }
  // ----- Inventory helpers. Quantities are thousandths of a unit; money is paise; costs are paise per 1 unit. -----
  // avgCost is the weighted average price paid (what a unit in stock cost you). Value = qty x avgCost.
  function stockAvg(x) { return x.avgCost != null ? x.avgCost : (x.lastCost || 0); }
  function stockValue(x) { return Math.round(Math.max(0, x.qty) * stockAvg(x) / 1000); }
  function stockState(x) { return x.qty <= 0 ? 'out' : (x.low > 0 && x.qty <= x.low ? 'low' : 'ok'); }
  function stockTarget(x) { return x.par > 0 ? x.par : (x.low > 0 ? x.low * 2 : 0); }
  function stockToBuy(x) { var t = stockTarget(x); return t > x.qty ? t - x.qty : 0; }
  // Used per day over the last 14 days (thousandths), from Out moves except corrections.
  function stockDaily(x) {
    var since = Date.now() - 14 * 864e5, used = 0;
    (S.stockMoves || []).forEach(function (m) { if (m.itemId === x.id && m.kind === 'out' && m.why !== 'reversed' && Date.parse(m.at) >= since) used += -m.delta; });
    return used / 14;
  }
  function stockDaysLeft(x) { var d = stockDaily(x); return d > 0 ? Math.floor(x.qty / d) : null; }
  function stockNeedsBuy() { return (S.stock || []).filter(function (x) { return stockState(x) !== 'ok' && stockToBuy(x) > 0 || (stockState(x) === 'out'); }); }
  var STOCK_STATE = { ok: ['In stock', 'ok'], low: ['Low', 'low'], out: ['Out of stock', 'out'] };

  // Expiry: x.expiry is a date like 2026-12-31 (optional). Only matters while there is stock left.
  var EXP_SOON_DAYS = 7;
  function expiryInfo(x) {
    if (!x || !x.expiry || !(x.qty > 0)) return null;
    var d = Math.round((new Date(x.expiry + 'T00:00:00Z') - new Date(todayKey() + 'T00:00:00Z')) / 86400000);
    var when = new Date(x.expiry + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    if (d < 0) return { state: 'expired', days: d, label: 'Expired', text: 'Expired on ' + when };
    if (d <= EXP_SOON_DAYS) return { state: 'soon', days: d, label: d === 0 ? 'Expires today' : 'Expires in ' + d + ' day' + (d === 1 ? '' : 's'), text: 'Expires ' + when };
    return { state: 'ok', days: d, label: '', text: 'Expires ' + when };
  }
  function expiringList() { return (S.stock || []).filter(function (x) { var e = expiryInfo(x); return e && e.state !== 'ok'; }); }
  ACT.saExp = function (el) {
    var i = document.getElementById(el.dataset.id || 'sa-exp'); if (!i) return;
    if (el.dataset.arg !== 'none') i.type = 'date'; else i.type = 'text';
    var n = el.dataset.arg;
    if (n === 'none') i.value = '';
    else { var d = new Date(todayKey() + 'T12:00:00Z'); if (n.slice(-1) === 'm') d.setUTCMonth(d.getUTCMonth() + parseInt(n, 10)); else d.setUTCDate(d.getUTCDate() + parseInt(n, 10)); i.value = d.toISOString().slice(0, 10); }
  };
  function expiryField(id, val, label) {
    var q = function (a, l) { return '<button type="button" class="chip" data-act="saExp" data-id="' + id + '" data-arg="' + a + '">' + l + '</button>'; };
    return '<div class="field lx-exp"><label class="lx-cap' + (id === 'sa-exp' ? ' lx-step' : '') + '" for="' + id + '">' + (id === 'sa-exp' ? '<i>4</i>' : '') + label + ' <span class="t2">· optional</span></label>' +
      '<input class="input date-lazy" type="' + (val ? 'date' : 'text') + '" id="' + id + '" value="' + esc(val || '') + '" placeholder="Tap to pick a date" min="2000-01-01" max="2099-12-31" autocomplete="off">' +
      '<div class="chips exp-q" role="group" aria-label="Quick expiry">' + q('7', '1 week') + q('1m', '1 month') + q('3m', '3 months') + q('6m', '6 months') + q('none', 'No expiry') + '</div></div>';
  }
  SCREENS.stock = function () {
    setTop('surface');
    var all = (S.stock || []), f = UI.stockCat || 'all', q = (UI.stockQ || '').trim().toLowerCase();
    var counts = { low: 0, out: 0 }, total = 0;
    all.forEach(function (x) { var st = stockState(x); if (st !== 'ok') counts[st]++; total += stockValue(x); });
    var list = all.slice().sort(function (a, b) { var r = { out: 0, low: 1, ok: 2 }; return (r[stockState(a)] - r[stockState(b)]) || a.name.localeCompare(b.name); });
    if (f === 'low') list = list.filter(function (x) { return stockState(x) === 'low'; });
    else if (f === 'out') list = list.filter(function (x) { return stockState(x) === 'out'; });
    else if (f === 'exp') list = list.filter(function (x) { var e = expiryInfo(x); return e && e.state !== 'ok'; }).sort(function (a, b) { return a.expiry < b.expiry ? -1 : 1; });
    else if (f !== 'all') list = list.filter(function (x) { return x.cat === f; });
    if (q) list = list.filter(function (x) { return x.name.toLowerCase().indexOf(q) >= 0 || (x.supplier || '').toLowerCase().indexOf(q) >= 0; });
    var chip = function (k, l) { return '<button class="chip" data-act="stockCat" data-arg="' + k + '" aria-pressed="' + (f === k) + '">' + l + '</button>'; };
    var chips = '<div class="chips" role="group" aria-label="Show">' + chip('all', 'All (' + all.length + ')') + chip('low', 'Low (' + counts.low + ')') + chip('out', 'Out of stock (' + counts.out + ')') + (expiringList().length ? chip('exp', 'Expiring (' + expiringList().length + ')') : '') +
      STOCK_CATS.filter(function (c) { return all.some(function (x) { return x.cat === c[0]; }); }).map(function (c) { return chip(c[0], c[1]); }).join('') + '</div>';
    var kpi = function (k, v, sub, cls, act) { return '<button class="inv-kpi' + (cls ? ' ' + cls : '') + '"' + (act ? ' data-act="stockCat" data-arg="' + act + '"' : ' tabindex="-1"') + '><span class="inv-k">' + k + '</span><span class="inv-v">' + v + '</span><span class="inv-s">' + sub + '</span></button>'; };
    var buyN = stockNeedsBuy().length;
    var summary = all.length ? '<div class="inv-kpis">' + kpi('Stock value', moneyC(total), 'What your stock cost you', '', null) + kpi('Items', String(all.length), 'Things you keep', '', 'all') +
      kpi('Low', String(counts.low), 'Below the warning level', counts.low ? 'warn' : '', 'low') + kpi('Out of stock', String(counts.out), 'Nothing left', counts.out ? 'bad' : '', 'out') + '</div>' : '';
    var tools = all.length ? '<div class="inv-tools"><button class="inv-tool" data-act="stockBuyList">' + ic('receipt', 20, 2) + '<span>Shopping list' + (buyN ? ' <b class="inv-badge">' + buyN + '</b>' : '') + '</span></button>' +
      '<button class="inv-tool" data-act="goto" data-arg="stockCount">' + ic('check', 20, 2) + '<span>Count all</span></button>' +
      '<button class="inv-tool" data-act="stockReport">' + ic('chart', 20, 2) + '<span>Stock report</span></button>' +
      '<button class="inv-tool" data-act="stockGiven">' + ic('userplus', 20, 2) + '<span>Given to staff</span></button></div>' : '';
    var rows = list.map(function (x) {
      var st = stockState(x), lab = STOCK_STATE[st], tgt = stockTarget(x), pct = tgt ? Math.min(100, Math.round(x.qty * 100 / tgt)) : (x.qty > 0 ? 100 : 0);
      var days = stockDaysLeft(x), v = stockValue(x);
      return '<div class="li st-row inv-row ' + st + '"><button class="grow st-name" data-act="stockOpen" data-arg="' + x.id + '">' +
        '<span class="t1">' + esc(x.name) + ' <span class="inv-pill ' + lab[1] + '">' + lab[0] + '</span>' + (function () { var e = expiryInfo(x); return e && e.state !== 'ok' ? ' <span class="inv-pill exp-' + e.state + '">' + e.label + '</span>' : ''; })() + '</span>' +
        '<span class="t2">' + esc(stockCatName(x.cat)) + (function () { var e = expiryInfo(x); return e && e.state === 'ok' ? ' · ' + e.text : ''; })() + (v ? ' · worth ' + moneyC(v) : '') + (days != null && x.qty > 0 ? ' · lasts about ' + days + ' day' + (days === 1 ? '' : 's') : '') + '</span>' +
        (tgt ? '<span class="inv-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' : '') + '</button>' +
        '<span class="st-qty' + (st !== 'ok' ? ' bad' : '') + '">' + qtyText(x.qty) + ' <small>' + esc(x.unit) + '</small></span>' +
        '<button class="btn btn-soft st-b" data-act="stockMove" data-arg="out|' + x.id + '" aria-label="Take out ' + esc(x.name) + '">− Out</button>' +
        '<button class="btn btn-soft st-b st-in" data-act="stockMove" data-arg="in|' + x.id + '" aria-label="Buy ' + esc(x.name) + '">+ In</button></div>';
    }).join('');
    var empty = all.length ? '<p class="empty">No items match.</p>' :
      '<div class="card"><h2 class="h2" style="margin:0">Keep track of everything you buy</h2><p class="t2" style="margin:0">Add kitchen supplies (rice, oil, paneer), cleaning items, utensils, spoons, parcel boxes and anything else. Tap + In when you buy, − Out when you use, give or lose something. KIRO shows what it is worth, warns you before it runs out and makes your shopping list.</p>' +
      '<button class="btn btn-primary block" data-act="stockAdd">' + ic('plus', 20, 2.2) + 'Add your first item</button></div>';
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Stock</h1><button class="btn btn-primary" data-act="stockAdd">' + ic('plus', 18, 2.2) + 'Add item</button></div>' +
      '<div class="content st-content">' + summary + tools +
      (all.length ? '<label class="search inv-search">' + ic('search', 20, 1.9) + '<span class="sr">Search stock</span><input type="search" id="stock-q" data-in="stockQ" autocomplete="off" placeholder="Search an item or supplier" value="' + esc(UI.stockQ || '') + '"></label>' + chips : '') +
      (rows ? '<div class="panel">' + rows + '</div>' : empty) +
      '<p class="hint" style="margin:0">Dishes and prices are in Menu. This page is for things you buy and use up. Worth is what you paid, on average.</p></div></div>' + navHtml('');
  };
  ACT.kitchenToggle = function () {
    if (staffMode() && !(UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager'))) return toast('Only the owner or a manager can change this.');
    openSheet('kitchenMode', {});
  };
  SHEETS.kitchenMode = function () {
    var on = kitchenOn();
    return { title: 'Kitchen and KOT', body: '<div class="zs-wrap">' +
      sgGroup(sgRow({ icon: 'pot', tone: on ? 'green' : 'grey', title: 'Use Kitchen and KOT', sub: on ? 'On. Orders go to the kitchen.' : 'Off. Billing only.', right: sgSwitch('kitchenSet', on, 'Use Kitchen and KOT', on ? 'off' : 'on') }), 'Off hides KOT and Kitchen. Nothing is deleted.') +
      sgHead('Alerts' + (on ? ' and printing' : '')) +
      sgGroup(sgRow({ icon: 'bell', tone: 'red', title: 'Cancel alert sound', sub: 'Sound and red notice when a sent dish is cancelled.', right: sgSwitch('cxSoundSet', cxSoundOn(), 'Cancel alert sound') }) +
        (on ? sgRow({ icon: 'printer', tone: 'blue', title: 'Print KOT automatically', sub: 'Prints as soon as an order is sent.', right: sgSwitch('kotAutoSet', kotAutoOn(), 'Print KOT automatically') }) : '') +
        (on ? sgRow({ icon: 'x', tone: 'amber', title: 'Print a cancel slip', sub: 'Prints CANCELLED on the kitchen printer.', right: sgSwitch('cancelPrintSet', cancelPrintOn(), 'Print a cancel slip') }) : '')) +
      (on ? sgHead('Kitchens') + sgGroup(sgRow({ icon: 'utensils', tone: 'violet', title: 'Kitchen stations', sub: multiStation() ? stations().length + ' kitchens' : 'One kitchen. Add more to split orders.', act: 'goto', arg: 'stations' })) : '') +
      '</div>' };
  };
  ACT.cxSoundSet = function () {
    if (staffMode() && !(UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager'))) return toast('Only the owner or a manager can change this.');
    S.settings.cancelSound = !cxSoundOn();
    persist([kvOp('settings'), auditOp('Cancel alert sound ' + (cxSoundOn() ? 'turned on' : 'turned off'), '')]);
    openSheet('kitchenMode', {}); render();
    toast(cxSoundOn() ? 'Everyone will hear the cancel sound.' : 'Cancel sound is off. The red notice still shows.');
  };
  ACT.kotAutoSet = function () {
    if (staffMode() && !(UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager'))) return toast('Only the owner or a manager can change this.');
    S.settings.kotAutoPrint = !kotAutoOn();
    persist([kvOp('settings'), auditOp('Automatic KOT printing ' + (kotAutoOn() ? 'turned on' : 'turned off'), '')]);
    openSheet('kitchenMode', {}); render();
    toast(kotAutoOn() ? 'KOTs will print automatically.' : 'KOTs will not print by themselves. Use Reprint when you need a slip.');
  };
  ACT.cancelPrintSet = function () {
    if (staffMode() && !(UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager'))) return toast('Only the owner or a manager can change this.');
    S.settings.kotCancelPrint = !cancelPrintOn();
    persist([kvOp('settings'), auditOp('Cancel slip printing ' + (cancelPrintOn() ? 'turned on' : 'turned off'), '')]);
    openSheet('kitchenMode', {}); render();
    toast(cancelPrintOn() ? 'A cancel slip will print for the kitchen.' : 'Cancel slips will not print. You can still print one from the message after cancelling.');
  };
  ACT.kitchenSet = function (el) {
    if (staffMode() && !(UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager'))) return toast('Only the owner or a manager can change this.');
    var on = el.dataset.arg === 'on';
    S.settings.kitchenOn = on;
    persist([kvOp('settings'), auditOp('Kitchen and KOT ' + (on ? 'turned on' : 'turned off'), '')]);
    closeSheet(true); render();
    toast(on ? 'Kitchen and KOT is on.' : 'Kitchen and KOT is off. Billing and accounts only.');
  };
  ACT.tablesSet = function (el) {
    if (staffMode() && !(UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager'))) return toast('Only the owner or a manager can change this.');
    var on = el.dataset.arg === 'on';
    // Safety: a table with an open bill must be billed or cleared before tables are turned off.
    if (!on && S.tables.some(function (t) { return tableOrder(t.id); })) return toast('A table still has an open bill. Bill or clear it first.');
    S.settings.tablesOn = on;
    persist([kvOp('settings'), auditOp('Tables ' + (on ? 'turned on' : 'turned off'), '')]);
    render();
    toast(on ? 'Tables are on.' : 'Tables are off. Takeaway and counter bills only.');
  };
  ACT.stockCat = function (el) { UI.stockCat = el.dataset.arg; render(); };
  ACT.stockExpView = function () { if (UI.sheet) closeSheet(true); UI.stockCat = 'exp'; go('stock'); };
  ACT.stockAdd = function () { if (!need('menu', 'Only an owner or manager can add stock items.')) return; openSheet('stockAdd', {}); };
  var STOCK_CAT_ICON = { kitchen: 'pot', cleaning: 'spray', plates: 'utensils', packing: 'box', other: 'dots' };
  var STOCK_CAT_COL = { kitchen: '#E4572E', cleaning: '#0E9BD8', plates: '#8B5CF6', packing: '#E59A0B', other: '#64748B' };
  var UNIT_GROUPS = [['Weight', ['kg', 'g']], ['Volume', ['litre', 'ml']], ['Count', ['piece', 'packet', 'box', 'bottle', 'dozen']]];
  function stockForm(x) {
    x = x || {};
    var o = function (v) { return v ? qtyText(v) : ''; };
    var cat = x.cat || 'kitchen', unit = x.unit || 'kg';
    var types = '<input type="hidden" id="sa-cat" value="' + esc(cat) + '"><div class="lx-types" role="radiogroup" aria-label="Type">' + STOCK_CATS.map(function (c) {
      return '<button type="button" class="pick-chip lx-type" role="radio" data-act="saCat" data-arg="' + c[0] + '" aria-checked="' + (c[0] === cat) + '" style="--tc:' + (STOCK_CAT_COL[c[0]] || '#64748B') + '">' +
        '<span class="lx-chk" aria-hidden="true">' + ic('check', 12, 3.2) + '</span><span class="lx-ti">' + ic(STOCK_CAT_ICON[c[0]] || 'box', 22, 1.9) + '</span><span class="lx-tl">' + esc(c[1].replace(' supplies', '').replace(' and cutlery', '')) + '</span></button>'; }).join('') + '</div>';
    var units = '<input type="hidden" id="sa-unit" value="' + esc(unit) + '"><div class="lx-units" role="radiogroup" aria-label="Counted in">' + UNIT_GROUPS.map(function (g) {
      return '<div class="lx-ug"><span class="lx-cap">' + g[0] + '</span><div class="lx-seg">' + g[1].map(function (u) {
        return '<button type="button" class="pick-chip lx-u" role="radio" data-act="saUnit" data-arg="' + u + '" aria-checked="' + (u === unit) + '">' + u.charAt(0).toUpperCase() + u.slice(1) + '</button>'; }).join('') + '</div></div>'; }).join('') + '</div>';
    var more = !!(x.low || x.par || x.supplier);
    var meter = function (id, cap, pre, sufUnit, ph, val, inAttr) {
      return '<label class="lx-meter" for="' + id + '"><span class="lx-cap">' + cap + '</span><span class="lx-mrow">' + (pre ? '<span class="lx-pre">' + pre + '</span>' : '') +
        '<input class="lx-num" id="' + id + '" inputmode="decimal" autocomplete="off" placeholder="' + ph + '" value="' + esc(val || '') + '"' + (inAttr || '') + '>' +
        (sufUnit ? '<span class="lx-suf" data-unit>' + esc(unit) + '</span>' : '<span class="lx-suf">/ <span data-unit>' + esc(unit) + '</span></span>') + '</span></label>';
    };
    return '<div class="field lx-name"><label class="lx-cap lx-step" for="sa-name"><i>1</i>Item name</label><div class="lx-namebox"><span class="lx-nic">' + ic('box', 20, 2) + '</span>' +
        '<input class="input" id="sa-name" maxlength="60" autocomplete="off" autocapitalize="words" placeholder="Rice, oil, dish soap, spoons…" value="' + esc(x.name || '') + '"></div></div>' +
      '<div class="field lx-sec"><span class="lx-cap lx-step"><i>2</i>Type</span>' + types + '</div>' +
      (x.id ? '<div class="field"><span class="lx-cap">Counted in</span><p class="t1" style="margin:0">' + esc(x.unit) + '</p><span class="hint">The unit can’t change once an item has history.</span></div>'
        : '<div class="field lx-sec"><span class="lx-cap lx-step"><i>3</i>Counted in</span>' + units + '</div>' +
          '<div class="lx-meters">' + meter('sa-qty', 'In stock now', '', true, '0', '', ' data-in="saCalc"') + meter('sa-cost', 'Price', CURSYM(), false, '0.00', '', ' data-in="saCalc"') + '</div>' +
          '<div class="lx-worth" aria-live="polite"><span class="lx-wl"><span class="lx-cap">Stock value</span><span class="lx-wf" id="sa-wf">Quantity × price</span></span><b id="sa-worth">₹0</b></div>') +
      expiryField('sa-exp', x.expiry, 'Expires on') +
      '<details class="more-d lx-more"' + (more ? ' open' : '') + '><summary>' + ic('back', 16, 2.4) + '<span>Alerts and supplier <span class="t2">· optional</span></span></summary><div class="more-b">' +
        '<div class="lx-meters">' + meter('sa-low', 'Warn me at', '', true, '—', o(x.low)) + meter('sa-par', 'Fill up to', '', true, '—', o(x.par)) + '</div>' +
        '<p class="hint" style="margin:0">Falls to the warning level → shows as Low. The shopping list buys up to “Fill up to”.</p>' +
        field('sa-sup', 'Usual supplier', '<input class="input" id="sa-sup" maxlength="60" autocomplete="off" autocapitalize="words" placeholder="Sri Balaji Traders" value="' + esc(x.supplier || '') + '">') +
        field('sa-sph', 'Supplier’s WhatsApp', '<div class="prefix">' + dialPre() + '<input class="input" id="sa-sph" type="tel" inputmode="numeric" maxlength="10" autocomplete="off" value="' + esc(x.supplierPhone || '') + '"></div>') +
      '</div></details>';
  }
  // Live "Stock value" while typing: quantity x price, worked out in paise like everything else.
  INP.saCalc = function () {
    var q = parseQty((document.getElementById('sa-qty') || {}).value || '0'), c = E.parseRupees(((document.getElementById('sa-cost') || {}).value || '').trim() || '0');
    var out = document.getElementById('sa-worth'); if (!out) return;
    out.textContent = q != null && c != null ? moneyC(Math.round(q * c / 1000)) : '—';
    var f = document.getElementById('sa-wf'), u = (document.getElementById('sa-unit') || {}).value || '';
    if (f) f.textContent = q && c ? qtyText(q) + ' ' + u + ' × ' + moneyC(c) : 'Quantity × price';
  };
  ACT.saCat = function (el) { stockPick(el, 'sa-cat'); };
  ACT.saUnit = function (el) {
    stockPick(el, 'sa-unit');
    [].forEach.call(document.querySelectorAll('.sheet [data-unit]'), function (n) { n.textContent = el.dataset.arg; });
    // units sit in three groups: clear the choice in the other groups too
    [].forEach.call(document.querySelectorAll('.sheet .lx-u'), function (b) { b.setAttribute('aria-checked', b === el ? 'true' : 'false'); });
    if (INP.saCalc) INP.saCalc();
  };
  function stockPick(el, id) {
    var h = document.getElementById(id); if (h) h.value = el.dataset.arg;
    [].forEach.call(el.parentNode.children, function (b) { b.setAttribute('aria-checked', b === el ? 'true' : 'false'); });
  }
  function stockReadForm(form, isNew) {
    var v = function (id) { var e = form.querySelector('#' + id); return e ? e.value.trim() : ''; };
    var r = { name: v('sa-name').slice(0, 60), cat: v('sa-cat'), supplier: v('sa-sup').slice(0, 60), supplierPhone: v('sa-sph').replace(/\D/g, ''), expiry: v('sa-exp') };
    if (r.expiry && !/^\d{4}-\d{2}-\d{2}$/.test(r.expiry)) return 'Pick the expiry date from the calendar.';
    r.low = v('sa-low') === '' ? 0 : parseQty(v('sa-low'));
    r.par = v('sa-par') === '' ? 0 : parseQty(v('sa-par'));
    if (!r.name) return 'Type the item name.';
    if (!STOCK_CATS.some(function (c) { return c[0] === r.cat; })) return 'Choose the type.';
    var openMore = function (m) { var d = form.querySelector('.more-d'); if (d) d.open = true; return m; };
    if (r.low == null) return openMore('Type the warning level, like 2 or 0.5.');
    if (r.par == null) return openMore('Type the fill-up amount, like 10 or 2.5.');
    if (r.par && r.low && r.par <= r.low) return openMore('Fill up to must be more than the warning level.');
    if (r.supplierPhone && !phoneOkAny(r.supplierPhone)) return openMore('Type a 10 digit mobile number for the supplier.');
    if (isNew) {
      r.unit = v('sa-unit'); r.qty = parseQty(v('sa-qty') || '0');
      var ct = v('sa-cost'); r.cost = ct === '' ? 0 : E.parseRupees(ct);
      if (STOCK_UNITS.indexOf(r.unit) < 0) return 'Choose the unit.';
      if (r.qty == null) return 'Type how much you have, like 5 or 2.5.';
      if (r.cost == null) return 'Type the price like 60 or 45.50.';
    }
    return r;
  }
  SHEETS.stockAdd = function () {
    return { cls: 'lx', title: '<span class="lx-eyebrow">Inventory · New item</span>Add a stock item', body: '<form class="form" data-submit="stockAdd" novalidate>' + stockForm(null) +
      '<div class="sheet-foot"><span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block lx-go" type="submit">' + ic('plus', 20, 2.2) + 'Add to stock</button></div></form>' };
  };
  SUB.stockAdd = function (form) {
    if (!can('menu')) return sheetErr('Only an owner or manager can add stock items.');
    var r = stockReadForm(form, true); if (typeof r === 'string') return sheetErr(r);
    if ((S.stock || []).some(function (x) { return x.name.toLowerCase() === r.name.toLowerCase(); })) return sheetErr('You already have an item called ' + r.name + '.');
    var it = { id: uid(), name: r.name, cat: r.cat, unit: r.unit, qty: r.qty, low: r.low, par: r.par, supplier: r.supplier, supplierPhone: r.supplierPhone, createdAt: nowIso() };
    if (r.expiry) it.expiry = r.expiry;
    if (r.cost) { it.avgCost = r.cost; it.lastCost = r.cost; }
    S.stock.push(it);
    if (r.qty) S.stockMoves.push({ id: uid(), itemId: it.id, kind: 'count', delta: r.qty, after: r.qty, reason: 'Starting stock', at: nowIso(), by: UI.user ? UI.user.name : '', valuePaise: stockValue(it) });
    persist([kvOp('stock'), kvOp('stockMoves'), auditOp('Stock item added', r.name + ', ' + qtyText(r.qty) + ' ' + r.unit)]);
    closeSheet(true); render(); toast(r.name + ' added.');
  };
  ACT.stockEdit = function (el) { if (!need('menu', 'Only an owner or manager can change stock items.')) return; openSheet('stockEdit', { id: el.dataset.arg }); };
  SHEETS.stockEdit = function (a) {
    var x = stockById(a.id); if (!x) return { title: 'Stock', body: '' };
    return { cls: 'lx', title: '<span class="lx-eyebrow">Inventory · Edit</span>' + esc(x.name), body: '<form class="form" data-submit="stockEdit" novalidate>' + stockForm(x) +
      '<div class="sheet-foot"><span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></div></form>' };
  };
  SUB.stockEdit = function (form) {
    if (!can('menu')) return sheetErr('Only an owner or manager can change stock items.');
    var x = stockById(UI.sheet.args.id); if (!x) return;
    var r = stockReadForm(form, false); if (typeof r === 'string') return sheetErr(r);
    if ((S.stock || []).some(function (y) { return y !== x && y.name.toLowerCase() === r.name.toLowerCase(); })) return sheetErr('You already have an item called ' + r.name + '.');
    var old = x.name;
    var oldExp = x.expiry || '';
    x.name = r.name; x.cat = r.cat; x.low = r.low; x.par = r.par; x.supplier = r.supplier; x.supplierPhone = r.supplierPhone;
    if (r.expiry) x.expiry = r.expiry; else delete x.expiry;
    persist([kvOp('stock'), auditOp('Stock item changed', old + (old !== r.name ? ' renamed ' + r.name : '') + (oldExp !== (r.expiry || '') ? ', expiry ' + (r.expiry || 'removed') : ''))]);
    closeSheet(true); render(); toast('Saved.');
  };
  // Home "Stock out": pick the item, then the usual take-out form (amount, why, given to).
  ACT.stockOutPick = function () {
    if (!featOK('stockMove')) return planLock('stockMove');
    if (!need('menu', 'Only an owner or manager can change stock.')) return;
    UI.soQ = ''; openSheet('stockOutPick');
  };
  INP.soFind = function (el) { UI.soQ = el.value || ''; var l = document.getElementById('so-list'); if (l) l.innerHTML = stockOutRows(); };
  function stockOutRows() {
    var q = (UI.soQ || '').trim().toLowerCase();
    var list = (S.stock || []).filter(function (x) { return x && x.name && (!q || x.name.toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
    if (!list.length) return '<p class="empty">' + (S.stock && S.stock.length ? 'No item matches.' : 'No stock items yet. Add them on the Stock page.') + '</p>';
    return list.map(function (x) {
      var low = x.low > 0 && x.qty <= x.low;
      return '<button type="button" class="li" data-act="stockMove" data-arg="out|' + esc(x.id) + '"><span class="grow"><span class="t1">' + esc(x.name) + '</span>' +
        '<span class="t2' + (low ? ' warn' : '') + '">' + qtyText(x.qty) + ' ' + esc(x.unit) + ' left' + (low ? ' · running low' : '') + '</span></span><span class="so-go" aria-hidden="true">' + ic('back', 18, 2.2) + '</span></button>';
    }).join('');
  }
  SHEETS.stockOutPick = function () {
    var has = S.stock && S.stock.length;
    return { title: 'Stock out', body: '<div class="form">' + (has && S.stock.length > 6 ? '<label class="search"><input class="input" id="so-q" placeholder="Find an item" autocomplete="off" data-in="soFind"></label>' : '') +
      '<div class="panel" id="so-list">' + stockOutRows() + '</div>' + (has ? '' : '<button class="btn btn-soft block" data-act="goto" data-arg="stock">Open Stock</button>') + '</div>' };
  };
  ACT.stockMove = function (el) {
    if (!need('menu', 'Only an owner or manager can change stock.')) return;
    var p = el.dataset.arg.split('|'); if (!stockById(p[1])) return;
    openSheet('stockMove', { kind: p[0], id: p[1] });
  };
  SHEETS.stockMove = function (a) {
    var x = stockById(a.id); if (!x) return { title: 'Stock', body: '' };
    var k = a.kind, title = k === 'in' ? 'Add ' + esc(x.name) : k === 'out' ? 'Take out ' + esc(x.name) : 'Count ' + esc(x.name);
    var weighable = x.unit === 'kg' || x.unit === 'g';
    var body = '<form class="form" data-submit="stockMove" novalidate><p class="t2" style="margin:0">You have ' + qtyText(x.qty) + ' ' + esc(x.unit) + ' now.</p>' + (weighable ? scaleBox('sm-qty', x.unit === 'kg' ? 'kg' : 'g') : '') +
      field('sm-qty', k === 'count' ? 'How much you actually have (' + esc(x.unit) + ')' : 'How much (' + esc(x.unit) + ')', '<input class="input" id="sm-qty" inputmode="decimal" autocomplete="off">');
    if (k === 'in') body += field('sm-cost', 'Total cost (optional)', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="sm-cost" inputmode="decimal" autocomplete="off"></div>', 'If you type a cost, it is also saved as a Purchases expense.') +
      '<div class="field"><label for="sm-pay">Paid by</label><select class="input" id="sm-pay">' + Object.keys(EXP_METHODS).map(function (m) { return '<option value="' + m + '">' + EXP_METHODS[m] + '</option>'; }).join('') + '</select></div>' +
      field('sm-from', 'Bought from (optional)', '<input class="input" id="sm-from" maxlength="60" autocomplete="off" value="' + esc(x.supplier || '') + '">') +
      expiryField('sm-exp', '', 'Expiry of this batch');
    if (k === 'out') {
      var givenTo = (S.staff || []).map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>'; }).join('');
      body += '<div class="field"><label for="sm-why">Why</label><select class="input" id="sm-why" data-ch="smWhy">' + OUT_REASONS.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join('') + '</select></div>' +
        '<div class="field" id="sm-to-wrap"><label for="sm-to">Given to</label>' + (givenTo ? '<select class="input" id="sm-to" data-ch="smTo">' + givenTo + '<option value="_other">Someone else…</option></select><input class="input" id="sm-to-name" maxlength="40" autocomplete="off" placeholder="Name" style="display:none;margin-top:8px">'
          : '<input class="input" id="sm-to-name" maxlength="40" autocomplete="off" placeholder="Staff name, like Ravi (cook)">') + '</div>';
    }
    if (k === 'count') body += field('sm-note', 'Reason', '<input class="input" id="sm-note" maxlength="80" autocomplete="off" placeholder="For example: weekly count">');
    body += '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>';
    return { autofocus: true, title: title, body: body };
  };
  SUB.stockMove = function (form) {
    if (!can('menu')) return sheetErr('Only an owner or manager can change stock.');
    var a = UI.sheet.args, x = stockById(a.id); if (!x) return;
    var q = parseQty(form.querySelector('#sm-qty').value);
    if (q == null || (a.kind !== 'count' && q === 0)) return sheetErr('Type how much, like 2 or 0.5.');
    var at = nowIso(), by = UI.user ? UI.user.name : '', ops = [], delta, reason;
    if (a.kind === 'in') {
      var costTxt = form.querySelector('#sm-cost').value.trim(), cost = costTxt === '' ? 0 : E.parseRupees(costTxt);
      if (cost == null) return sheetErr('Type the cost like 450 or 99.50.');
      var pay = form.querySelector('#sm-pay').value, from = form.querySelector('#sm-from').value.trim().slice(0, 60);
      delta = q; reason = 'Bought' + (from ? ' from ' + from : '');
      // New batch expiry: if the old stock was finished (or had no date), use the new date; otherwise keep the earliest one,
      // because the older packets run out first and decide when something must be thrown away.
      var nx = (form.querySelector('#sm-exp') || {}).value || '';
      if (nx && !/^\d{4}-\d{2}-\d{2}$/.test(nx)) return sheetErr('Pick the expiry date from the calendar.');
      if (nx) x.expiry = (!x.expiry || !(x.qty > 0) || nx < x.expiry) ? nx : x.expiry;
      var prevAvg = x.avgCost, prevLast = x.lastCost, buyExpId = null;
      if (cost) { buyExpId = uid(); S.expenses.push({ id: buyExpId, at: at, amountPaise: cost, category: 'Purchases', paid: true, method: pay, supplier: from, note: x.name + ', ' + qtyText(q) + ' ' + x.unit, by: by }); ops.push(kvOp('expenses')); }
      if (cost) {
        // Weighted average price: (value of what you had + what you paid now) / everything you have now.
        var had = stockValue(x), newQty = x.qty + q;
        x.lastCost = Math.round(cost * 1000 / q);
        x.avgCost = newQty > 0 ? Math.round((had + cost) * 1000 / newQty) : x.lastCost;
        if (from && !x.supplier) x.supplier = from;
      }
    } else if (a.kind === 'out') {
      if (q > x.qty) return sheetErr('You only have ' + qtyText(x.qty) + ' ' + x.unit + '. Use Count if the number is wrong.');
      var why = form.querySelector('#sm-why').value, wl = OUT_REASONS.filter(function (r) { return r[0] === why; })[0];
      delta = -q; reason = wl ? wl[1] : 'Used';
      if (why === 'staff') {
        var sel = form.querySelector('#sm-to'), typed = (form.querySelector('#sm-to-name') || {}).value || '', who = null;
        if (sel && sel.value !== '_other') { var sp = staffById(sel.value); who = sp ? sp.name : null; var toId = sp ? sp.id : null; }
        else who = typed.trim().slice(0, 40);
        if (!who) return sheetErr('Type the name of the person you gave it to.');
        reason = 'Given to ' + who; var giveTo = who, giveId = toId || null;
      }
    } else {
      var note = form.querySelector('#sm-note').value.trim().slice(0, 80);
      if (!note) return sheetErr('Type a reason for the count.');
      delta = q - x.qty; reason = 'Counted: ' + note;
    }
    x.qty += delta;
    var mvRec = { id: uid(), itemId: x.id, kind: a.kind, delta: delta, after: x.qty, reason: reason, at: at, by: by,
      valuePaise: a.kind === 'in' && cost ? cost : Math.round(Math.abs(delta) * stockAvg(x) / 1000) };
    if (a.kind === 'out') { mvRec.why = why; if (why === 'staff') { mvRec.to = giveTo; mvRec.toId = giveId; } }
    if (a.kind === 'in') { mvRec.prevAvg = prevAvg == null ? null : prevAvg; mvRec.prevLast = prevLast == null ? null : prevLast; mvRec.expId = buyExpId; }
    S.stockMoves.push(mvRec);
    ops.unshift(kvOp('stock'), kvOp('stockMoves'));
    if (a.kind !== 'in') ops.push(auditOp(a.kind === 'out' ? (why === 'staff' ? 'Stock given to staff' : 'Stock taken out') : 'Stock counted', x.name + ': ' + (delta > 0 ? '+' : '') + qtyText(delta) + ' ' + x.unit + ' (' + reason + '), now ' + qtyText(x.qty)));
    persist(ops); closeSheet(true); render();
    toast(x.name + ': now ' + qtyText(x.qty) + ' ' + x.unit + (x.low > 0 && x.qty <= x.low ? '. Running low.' : '.'));
  };
  ACT.stockOpen = function (el) { openSheet('stockItem', { id: el.dataset.arg }); };
  SHEETS.stockItem = function (a) {
    var x = stockById(a.id); if (!x) return { title: 'Stock', body: '' };
    var mv = (S.stockMoves || []).filter(function (m) { return m.itemId === x.id; }).slice(-15).reverse();
    var st = stockState(x), lab = STOCK_STATE[st], d = stockDaily(x), days = stockDaysLeft(x), buy = stockToBuy(x);
    var fact = function (k, v) { return '<div class="inv-fact"><span class="t2">' + k + '</span><b>' + v + '</b></div>'; };
    var u = esc(x.unit);
    return { title: esc(x.name), body:
      '<div class="inv-head"><span class="inv-big">' + qtyText(x.qty) + ' <small>' + u + '</small></span><span class="inv-pill ' + lab[1] + '">' + lab[0] + '</span></div>' +
      '<div class="inv-facts">' +
        fact('Worth now', stockValue(x) ? moneyC(stockValue(x)) : '—') +
        fact('Average price', stockAvg(x) ? moneyC(stockAvg(x)) + ' / ' + u : 'Not known yet') +
        fact('Last price paid', x.lastCost ? moneyC(x.lastCost) + ' / ' + u : '—') +
        fact('Used a day', d > 0 ? qtyText(Math.round(d)) + ' ' + u : 'Not enough data') +
        fact('Lasts about', days != null ? days + ' day' + (days === 1 ? '' : 's') : '—') +
        fact('Warns at', x.low ? qtyText(x.low) + ' ' + u : 'No warning') +
        fact('Fill up to', stockTarget(x) ? qtyText(stockTarget(x)) + ' ' + u : '—') +
        fact('Supplier', x.supplier ? esc(x.supplier) : '—') +
      '</div>' +
      (buy ? '<p class="inv-note">Buy about <b>' + qtyText(buy) + ' ' + u + '</b> to fill up.</p>' : '') +
      '<div class="btnrow"><button class="btn btn-soft flex1" data-act="stockMove" data-arg="out|' + x.id + '">− Out</button><button class="btn btn-soft flex1" data-act="stockMove" data-arg="count|' + x.id + '">Count</button><button class="btn btn-primary flex1" data-act="stockMove" data-arg="in|' + x.id + '">+ In</button></div>' +
      '<button class="btn btn-soft block" data-act="stockEdit" data-arg="' + x.id + '">' + ic('pencil', 18, 2) + 'Edit item, levels and supplier</button>' +
      '<h3 class="h2" style="margin:6px 0 0">History</h3>' + (mv.length ? '<div class="panel">' + mv.map(function (m, mi) {
        return '<div class="li"><span class="grow"><span class="t1">' + (m.delta > 0 ? '+' : '') + qtyText(m.delta) + ' ' + u + ' · ' + esc(m.reason) + '</span><span class="t2">' + fmtDate(m.at) + ', ' + fmtTime(m.at) + (m.by ? ' · ' + esc(m.by) : '') + ' · left ' + qtyText(m.after) + (m.valuePaise ? ' · ' + moneyC(m.valuePaise) : '') + '</span></span>' + (mi === 0 && m.reason !== 'Starting stock' ? delLink('stockMove', m.id) : '') + '</div>';
      }).join('') + '</div>' : '<p class="t2" style="margin:0">No changes yet.</p>') };
  };
  ACT.actKind = function (el) { UI.actKind = el.dataset.arg; render(); };
  ACT.actClear = function () { UI.actKind = 'all'; UI.actQ = ''; render(); };
  INP.actQ = function (el) { UI.actQ = el.value; render(); };
  INP.stockQ = function (el) { UI.stockQ = el.value; render(); };

  // Shopping list: what is low or out, how much to buy (up to "Fill up to"), grouped by supplier, ready for WhatsApp.
  ACT.stockBuyList = function () { openSheet('stockBuyList', {}); };
  function buyListText(sup, items) {
    var shop = S.settings.shop.name;
    return 'Order from ' + shop + (sup ? ' for ' + sup : '') + ':\n' + items.map(function (x, i) { return (i + 1) + '. ' + x.name + ' - ' + qtyText(stockToBuy(x) || stockTarget(x) || x.low || 1000) + ' ' + x.unit; }).join('\n') + '\nThank you.';
  }
  SHEETS.stockBuyList = function () {
    var need = stockNeedsBuy();
    if (!need.length) return { title: 'Shopping list', body: '<p style="margin:0">Nothing to buy. Every item is above its warning level.</p><p class="t2" style="margin:0">Set “Warn me when it falls to” and “Fill up to” on an item (Edit item) to have it appear here when it runs low.</p>' };
    var groups = {}, order = [];
    need.forEach(function (x) { var k = x.supplier || ''; if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(x); });
    order.sort(function (a, b) { return (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b); });
    var est = 0;
    var html = order.map(function (sup) {
      var items = groups[sup], phone = (items.filter(function (x) { return x.supplierPhone; })[0] || {}).supplierPhone, sub = 0;
      var rows = items.map(function (x) {
        var q = stockToBuy(x), c = q ? Math.round(q * stockAvg(x) / 1000) : 0; sub += c;
        return '<div class="li"><span class="grow"><span class="t1">' + esc(x.name) + ' <span class="inv-pill ' + stockState(x) + '">' + STOCK_STATE[stockState(x)][0] + '</span></span><span class="t2">Have ' + qtyText(x.qty) + ' ' + esc(x.unit) + (c ? ' · about ' + moneyC(c) : '') + '</span></span>' +
          '<b class="st-qty">' + (q ? 'Buy ' + qtyText(q) : 'Buy') + ' <small>' + esc(x.unit) + '</small></b></div>';
      }).join('');
      est += sub;
      var wa = 'https://wa.me/' + waNum(phone) + '?text=' + encodeURIComponent(buyListText(sup, items));
      return '<div class="inv-sup"><div class="inv-sup-h"><span class="t1">' + (sup ? esc(sup) : 'No supplier set') + '</span>' + (sub ? '<span class="t2">about ' + moneyC(sub) + '</span>' : '') + '</div>' +
        '<div class="panel">' + rows + '</div>' +
        '<a class="btn btn-primary block inv-wa" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ic('send', 18, 2) + 'Send on WhatsApp' + (phone ? ' to ' + esc(sup) : '') + '</a></div>';
    }).join('');
    return { title: 'Shopping list', body: '<p class="t2" style="margin:0">' + need.length + ' item' + (need.length === 1 ? '' : 's') + ' to buy' + (est ? ', about ' + moneyC(est) + ' at your usual prices' : '') + '. Amounts fill each item up to its “Fill up to” level.</p>' + html };
  };

  // Stock report: bought, used, given, wasted and count differences for a period, in money.
  ACT.stockReport = function () { openSheet('stockReport', { days: 7 }); };
  ACT.stockReportDays = function (el) { UI.sheet.args.days = +el.dataset.arg; renderSheet(); };
  SHEETS.stockReport = function (a) {
    var days = a.days || 7, since = Date.now() - days * 864e5, by = {};
    var t = { bought: 0, used: 0, staff: 0, waste: 0, missing: 0, extra: 0 };
    (S.stockMoves || []).forEach(function (m) {
      if (Date.parse(m.at) < since || m.reason === 'Starting stock') return;
      var x = stockById(m.itemId); var v = m.valuePaise != null ? m.valuePaise : (x ? Math.round(Math.abs(m.delta) * stockAvg(x) / 1000) : 0);
      var key = m.kind === 'in' ? 'bought' : m.kind === 'count' ? (m.delta < 0 ? 'missing' : 'extra') : m.why === 'staff' ? 'staff' : (m.why === 'wasted' || m.why === 'broken') ? 'waste' : 'used';
      t[key] += v;
      if (x && (key === 'used' || key === 'staff' || key === 'waste')) { var e = by[x.id] || (by[x.id] = { x: x, q: 0, v: 0 }); e.q += -m.delta; e.v += v; }
    });
    var chip = function (d) { return '<button type="button" class="chip" data-act="stockReportDays" data-arg="' + d + '" aria-pressed="' + (days === d) + '">Last ' + d + ' days</button>'; };
    var line = function (k, v, cls) { return '<div class="sumrow' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><span>' + money(v) + '</span></div>'; };
    var top = Object.keys(by).map(function (k) { return by[k]; }).sort(function (p, q) { return q.v - p.v; }).slice(0, 8);
    return { title: 'Stock report', body: '<div class="chips" role="group" aria-label="Period">' + chip(7) + chip(30) + '</div>' +
      '<div class="card">' + line('Bought', t.bought) + line('Used in the kitchen or shop', t.used) + line('Given to staff', t.staff) + line('Wasted, spoiled or broken', t.waste, t.waste ? 'warn' : '') +
        line('Missing when counted', t.missing, t.missing ? 'warn' : '') + line('Extra found when counted', t.extra) + '</div>' +
      (top.length ? '<h3 class="h2" style="margin:4px 0 0">Used the most</h3><div class="panel">' + top.map(function (e) { return '<div class="li"><span class="grow"><span class="t1">' + esc(e.x.name) + '</span><span class="t2">' + qtyText(e.q) + ' ' + esc(e.x.unit) + '</span></span><b>' + moneyC(e.v) + '</b></div>'; }).join('') + '</div>' : '') +
      '<p class="t2" style="margin:0">Money is at the price you paid (average). Missing stock is what a count found less than KIRO expected: check for waste, theft or entries not made.</p>' };
  };

  // Count all: a full stock-take on one page. Type what you actually have; KIRO shows the difference and saves only changes.
  SCREENS.stockCount = function () {
    setTop('surface');
    var list = (S.stock || []).slice().sort(function (a, b) { return a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name); });
    var cur = '', dr = UI.countDraft || (UI.countDraft = {});   // typed counts survive a redraw (the 1-minute refresh, turning the iPad)
    var rows = list.map(function (x) {
      var head = x.cat !== cur ? '<h3 class="h2 inv-ch">' + esc(stockCatName(cur = x.cat)) + '</h3>' : '';
      return head + '<div class="inv-crow"><span class="grow"><span class="t1">' + esc(x.name) + '</span><span class="t2">KIRO expects ' + qtyText(x.qty) + ' ' + esc(x.unit) + '</span><span class="inv-diff" id="cd-' + x.id + '" aria-live="polite"></span></span>' +
        '<input class="input inv-cin" id="cn-' + x.id + '" data-in="countLine" data-arg="' + x.id + '" inputmode="decimal" autocomplete="off" value="' + esc(dr[x.id] || '') + '" placeholder="' + qtyText(x.qty) + '" aria-label="' + esc(x.name) + ', what you have now in ' + esc(x.unit) + '"><span class="inv-cu">' + esc(x.unit) + '</span></div>';
    }).join('');
    setTimeout(function () { Object.keys(dr).forEach(function (id) { var el = document.getElementById('cn-' + id); if (el && INP.countLine) INP.countLine(el); }); }, 0);
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Count all stock</h1></div>' +
      '<form class="content st-content" data-submit="stockCountAll" novalidate><p class="t2" style="margin:0">Count what is on the shelf and type it. Leave a box empty if it matches. Only differences are saved, with your name and the time.</p>' +
      (rows ? '<div class="panel inv-count">' + rows + '</div>' : '<p class="empty">Add stock items first.</p>') +
      field('cnt-note', 'Reason', '<input class="input" id="cnt-note" data-in="countNote" maxlength="80" autocomplete="off" value="' + esc(UI.countNote != null ? UI.countNote : 'Full stock count') + '">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save the count</button></form></div>' + navHtml('');
  };
  INP.countNote = function (el) { UI.countNote = el.value; };
  INP.countLine = function (el) {
    var x = stockById(el.getAttribute('data-arg')), out = document.getElementById('cd-' + (x && x.id)); if (!x || !out) return;
    (UI.countDraft || (UI.countDraft = {}))[x.id] = el.value;
    var q = el.value.trim() === '' ? null : parseQty(el.value);
    if (q == null) { out.textContent = el.value.trim() ? 'Type a number like 2 or 0.5' : ''; out.className = 'inv-diff'; return; }
    var d = q - x.qty, v = Math.round(Math.abs(d) * stockAvg(x) / 1000);
    out.textContent = d === 0 ? 'Matches' : (d < 0 ? qtyText(-d) + ' ' + x.unit + ' missing' : qtyText(d) + ' ' + x.unit + ' extra') + (v ? ' (' + moneyC(v) + ')' : '');
    out.className = 'inv-diff ' + (d === 0 ? 'ok' : d < 0 ? 'bad' : 'up');
  };
  SUB.stockCountAll = function (form) {
    if (!can('count') && !can('menu')) return toast('Your login cannot count stock. Ask the owner to give you Count stock.');
    var note = (form.querySelector('#cnt-note').value || '').trim().slice(0, 80) || 'Full stock count';
    var at = nowIso(), by = UI.user ? UI.user.name : '', changed = 0, missing = 0, extra = 0, bad = null;
    var plan = [];
    (S.stock || []).forEach(function (x) {
      var el = form.querySelector('#cn-' + x.id); if (!el || el.value.trim() === '') return;
      var q = parseQty(el.value); if (q == null) { bad = bad || x.name; return; }
      if (q !== x.qty) plan.push([x, q]);
    });
    if (bad) { var e = form.querySelector('#sheet-err'); if (e) e.textContent = 'Check the number for ' + bad + '.'; return; }
    plan.forEach(function (p) {
      var x = p[0], d = p[1] - x.qty, v = Math.round(Math.abs(d) * stockAvg(x) / 1000);
      x.qty = p[1]; changed++; if (d < 0) missing += v; else extra += v;
      S.stockMoves.push({ id: uid(), itemId: x.id, kind: 'count', delta: d, after: x.qty, reason: 'Counted: ' + note, at: at, by: by, valuePaise: v });
    });
    UI.countDraft = {}; UI.countNote = null;
    if (!changed) { toast('Everything matches. Nothing to save.'); return go('stock'); }
    persist([kvOp('stock'), kvOp('stockMoves'), auditOp('Stock counted', changed + ' item' + (changed === 1 ? '' : 's') + ' changed. Missing ' + money(missing) + ', extra ' + money(extra) + '. ' + note)]);
    go('stock');
    toast('Count saved: ' + changed + ' item' + (changed === 1 ? '' : 's') + ' changed' + (missing ? ', ' + moneyC(missing) + ' missing' : '') + '.');
  };

  // ----- Weighing scale -----
  // One live connection, used by the billing weigh screen and by Stock (In, Out, Count, Give).
  // Kinds: 'ble' = Bluetooth scale (Chrome on Android, Windows, Mac), 'serial' = USB cable scale (Chrome on a computer),
  // 'test' = a practice scale inside KIRO (no hardware). Weights are whole grams; money and stock never use floats.
  // Bluetooth formats understood: the standard Weight Scale service (0x181D / 0x2A9D), and scales that send text lines
  // over a Bluetooth serial module (Nordic UART, FFE0/FFE1, FFF0/FFF1), such as "ST,GS,+ 0.250kg" or " 1.234 kg".
  var SCALE = { kind: null, status: 'off', raw: 0, tare: 0, stable: false, name: '', err: '', hist: [], dev: null, port: null, reader: null, timer: null, test: null };
  var SCALE_NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e', SCALE_NUS_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
  function scaleIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function scaleCan() { return { ble: !!navigator.bluetooth, serial: !!navigator.serial, ios: scaleIOS() }; }
  function scaleOn() { return SCALE.status === 'on'; }
  function scaleG() { return Math.round(SCALE.raw - SCALE.tare); }
  function gramsLabel(g) { var a = Math.abs(g); return (g < 0 ? '−' : '') + (a >= 1000 ? (a / 1000).toFixed(3) + ' kg' : a + ' g'); }
  // Parse one text line from a scale. Returns { g, stable } or null.
  function scaleParseText(txt) {
    var m = /([-+])?\s*(\d+(?:\.\d+)?)\s*(kg|g|lb)?/i.exec(String(txt || '')); if (!m) return null;
    var v = parseFloat(m[2]) * (m[1] === '-' ? -1 : 1), u = (m[3] || (m[2].indexOf('.') >= 0 ? 'kg' : 'g')).toLowerCase();
    var g = u === 'g' ? v : u === 'lb' ? v * 453.59237 : v * 1000;
    if (!isFinite(g) || Math.abs(g) > 1000000) return null;
    var flag = /\bST\b|stable/i.test(txt) ? true : /\bUS\b|unstable|motion/i.test(txt) ? false : null;
    return { g: Math.round(g), stable: flag };
  }
  // Standard Bluetooth Weight Measurement: flags byte, then weight uint16 (0.005 kg steps, or 0.01 lb when bit 0 is set).
  function scaleParseWSS(dv) {
    var f = dv.getUint8(0), raw = dv.getUint16(1, true);
    return { g: Math.round((f & 1) ? raw * 0.01 * 453.59237 : raw * 5), stable: true };
  }
  // Every reading goes through here. A reading counts as steady when the scale says so, or when the last 3 agree within 2 g.
  function scaleFeed(r) {
    if (!r) return;
    SCALE.hist.push(r.g); if (SCALE.hist.length > 3) SCALE.hist.shift();
    var h = SCALE.hist, same = h.length === 3 && Math.max.apply(null, h) - Math.min.apply(null, h) <= 2;
    SCALE.raw = r.g; SCALE.stable = r.stable === false ? false : (r.stable === true || same);
    scalePaint(false);
  }
  function scaleLines(onLine) { var buf = ''; return function (chunk) { buf += chunk; var parts = buf.split(/[\r\n]+/); buf = parts.pop(); if (buf.length > 200) buf = ''; parts.forEach(function (p) { if (p.trim()) onLine(p); }); }; }
  function scaleStatus(st, err) { SCALE.status = st; SCALE.err = err || ''; scalePaint(true); }
  function scaleWhyFail(e) {
    var n = e && e.name, msg = String(e && e.message || '');
    if (n === 'NotFoundError' && /cancel/i.test(msg)) return 'No scale was chosen.';
    if (n === 'NotFoundError') return 'No scale was chosen.';
    if (n === 'SecurityError' || /permissions policy|not allowed|disallowed/i.test(msg)) return 'This preview window blocks Bluetooth and USB. Open KIRO as its own website in Chrome to use a scale.';
    if (n === 'NetworkError') return 'Could not reach the scale. Turn it on, bring it closer and try again.';
    return msg || 'The scale did not connect.';
  }
  function scaleDisconnect(silent) {
    clearInterval(SCALE.timer); SCALE.timer = null;
    try { if (SCALE.dev && SCALE.dev.gatt && SCALE.dev.gatt.connected) SCALE.dev.gatt.disconnect(); } catch (e) {}
    try { if (SCALE.reader) SCALE.reader.cancel(); } catch (e) {}
    try { if (SCALE.port) SCALE.port.close(); } catch (e) {}
    SCALE.dev = SCALE.port = SCALE.reader = null; SCALE.kind = null; SCALE.raw = 0; SCALE.tare = 0; SCALE.stable = false; SCALE.hist = [];
    if (!silent) scaleStatus('off');
  }
  function scaleConnect(kind) {
    var can = scaleCan();
    scaleDisconnect(true);
    if (kind === 'test') {
      SCALE.kind = 'test'; SCALE.name = 'Test scale (practice, not real)'; SCALE.test = { target: 0, cur: 0, n: 0 };
      SCALE.timer = setInterval(function () {
        var t = SCALE.test; t.n++;
        // The test scale settles on its own weight; a new weight can be put on with scaleTestPut.
        if (t.cur !== t.target) { var d = t.target - t.cur, step = Math.abs(d) < 8 ? d : Math.round(d * 0.45); t.cur += step; scaleFeed({ g: t.cur + (t.cur !== t.target ? Math.round((Math.random() - 0.5) * 6) : 0), stable: t.cur === t.target ? null : false }); }
        else scaleFeed({ g: t.cur, stable: null });
      }, 200);
      saveScaleKind('test'); scaleStatus('on'); return Promise.resolve();
    }
    if (kind === 'ble') {
      if (!can.ble) { scaleStatus('off', can.ios ? 'iPhone and iPad do not let web pages use Bluetooth. Use the scale with an Android phone or tablet, or a computer, in Chrome. You can still type the weight here.' : 'This browser cannot use Bluetooth. Open KIRO in Chrome on Android or a computer.'); return Promise.resolve(); }
      scaleStatus('wait');
      return navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [0x181d, 0xffe0, 0xfff0, SCALE_NUS] }).then(function (dev) {
        SCALE.dev = dev; SCALE.name = dev.name || 'Bluetooth scale';
        dev.addEventListener('gattserverdisconnected', function () { if (SCALE.kind === 'ble') scaleStatus('lost', 'The scale went out of reach or was turned off. Tap Connect again.'); });
        return dev.gatt.connect();
      }).then(function (server) {
        var text = scaleLines(function (l) { scaleFeed(scaleParseText(l)); }), dec = new TextDecoder();
        var tries = [[0x181d, 0x2a9d, 'wss'], [SCALE_NUS, SCALE_NUS_TX, 'txt'], [0xffe0, 0xffe1, 'txt'], [0xfff0, 0xfff1, 'txt']];
        var i = 0;
        function next() {
          if (i >= tries.length) throw new Error('This scale talks in a way KIRO does not understand yet. Send us the scale model and we will add it.');
          var t = tries[i++];
          return server.getPrimaryService(t[0]).then(function (sv) { return sv.getCharacteristic(t[1]); }).then(function (ch) {
            ch.addEventListener('characteristicvaluechanged', function (ev) { var dv = ev.target.value; if (t[2] === 'wss') scaleFeed(scaleParseWSS(dv)); else text(dec.decode(dv, { stream: true })); });
            return ch.startNotifications();
          }).catch(function () { return next(); });
        }
        return next();
      }).then(function () { SCALE.kind = 'ble'; saveScaleKind('ble'); scaleStatus('on'); })
        .catch(function (e) { scaleDisconnect(true); scaleStatus('off', scaleWhyFail(e)); });
    }
    if (kind === 'serial') {
      if (!can.serial) { scaleStatus('off', 'This browser cannot use a USB cable scale. Use Chrome or Edge on a Windows or Mac computer.'); return Promise.resolve(); }
      scaleStatus('wait');
      var baud = (S.settings.scale && S.settings.scale.baud) || 9600;
      return navigator.serial.requestPort().then(function (port) {
        SCALE.port = port; SCALE.name = 'USB cable scale'; return port.open({ baudRate: baud });
      }).then(function () {
        SCALE.kind = 'serial'; saveScaleKind('serial'); scaleStatus('on');
        var text = scaleLines(function (l) { scaleFeed(scaleParseText(l)); }), dec = new TextDecoder();
        var reader = SCALE.reader = SCALE.port.readable.getReader();
        (function pump() { reader.read().then(function (r) { if (r.done) return; text(dec.decode(r.value, { stream: true })); pump(); }).catch(function () { if (SCALE.kind === 'serial') scaleStatus('lost', 'The USB scale was unplugged. Plug it in and tap Connect.'); }); })();
      }).catch(function (e) { scaleDisconnect(true); scaleStatus('off', scaleWhyFail(e)); });
    }
    return Promise.resolve();
  }
  function scaleTestPut(g) { if (SCALE.kind === 'test') { SCALE.test.target = g; SCALE.hist = []; } }
  function saveScaleKind(k) {
    var cur = S.settings.scale || {};
    if (cur.kind === k) return;
    S.settings.scale = { kind: k, baud: cur.baud || 9600 };
    persist([kvOp('settings')]);
  }
  // The live box shown inside weigh screens. target = id of the box it fills; per = 'g' fills grams, 'kg'/'g-unit' fill stock units.
  function scaleBox(target, per) {
    return '<div class="scale-box" data-target="' + target + '" data-per="' + (per || 'g') + '">' + scaleBoxInner() + '</div>';
  }
  function scaleBoxInner() {
    var on = scaleOn(), g = scaleG();
    if (!on) {
      var saved = S.settings.scale && S.settings.scale.kind;
      return '<div class="sb-row"><span class="sb-ic">' + ic('scale', 22, 2) + '</span><span class="grow"><span class="t1">' + (SCALE.status === 'wait' ? 'Connecting…' : SCALE.status === 'lost' ? 'Scale disconnected' : 'Weigh on a scale') + '</span>' +
        '<span class="t2">' + esc(SCALE.err || (saved ? 'Tap Connect, then put the item on the scale.' : 'Or type the weight below.')) + '</span></span>' +
        (SCALE.status === 'wait' ? '' : '<button type="button" class="btn btn-soft sb-btn" data-act="scaleConnectHere">' + (saved ? 'Connect' : 'Set up') + '</button>') + '</div>';
    }
    return '<div class="sb-live"><span class="sb-dot' + (SCALE.stable ? ' ok' : '') + '" aria-hidden="true"></span><span class="t2" data-scale-s>' + (SCALE.stable ? 'Steady' : 'Settling…') + ' · ' + esc(SCALE.name) + '</span></div>' +
      '<div class="sb-w" data-scale-w aria-live="polite">' + gramsLabel(g) + '</div>' +
      (SCALE.kind === 'test' ? '<div class="qchips sb-test" role="group" aria-label="Put a test weight">' + [0, 250, 480, 1000, 1750].map(function (x) { return '<button type="button" class="chip" data-act="scaleTestPut" data-arg="' + x + '">' + (x ? gramsLabel(x) : 'Empty') + '</button>'; }).join('') + '</div>' : '') +
      '<div class="btnrow"><button type="button" class="btn btn-soft flex1" data-act="scaleZero">Zero</button><button type="button" class="btn btn-primary flex1" data-act="scaleUse" data-scale-use' + (SCALE.stable && g > 0 ? '' : ' disabled') + '>Use this weight</button></div>';
  }
  var scaleLastKey = '';
  function scalePaint(full) {
    var boxes = document.querySelectorAll('.scale-box');
    var key = SCALE.status + '|' + SCALE.kind + '|' + SCALE.err;
    if (key !== scaleLastKey) { full = true; scaleLastKey = key; }
    var g = scaleG();
    [].forEach.call(boxes, function (b) {
      if (full) { b.innerHTML = scaleBoxInner(); return; }
      var w = b.querySelector('[data-scale-w]'), s = b.querySelector('[data-scale-s]'), d = b.querySelector('.sb-dot'), u = b.querySelector('[data-scale-use]');
      if (w) w.textContent = gramsLabel(g);
      if (s) s.textContent = (SCALE.stable ? 'Steady' : 'Settling…') + ' · ' + SCALE.name;
      if (d) d.classList.toggle('ok', SCALE.stable);
      if (u) u.disabled = !(SCALE.stable && g > 0);
    });
    // Billing weigh screen: a steady weight fills the box by itself, unless the cashier typed one.
    if (UI.sheet && UI.sheet.name === 'weight' && scaleOn() && SCALE.stable && g > 0 && UI.sheet.state.auto !== false && UI.sheet.state.grams !== g) {
      UI.sheet.state.grams = g; UI.sheet.state.fromScale = true;
      var inp = document.getElementById('w-grams'); if (inp) inp.value = g;
      weightPriceText();
    }
  }
  function weightPriceText() {
    var st = UI.sheet && UI.sheet.state, it = st && itemById(UI.sheet.args.itemId), out = document.getElementById('w-price');
    if (!it || !out) return;
    var g = st.grams || 0;
    out.textContent = g > 0 && g <= 50000 ? E.qtyLabel({ unit: 'kg', qty: g / 1000 }) + ' costs ' + money(E.lineGrossPaise({ unitPricePaise: it.pricePaise, qty: g / 1000, addons: [] })) + (st.fromScale ? ' (from the scale)' : '') : 'Type the weight or tap one.';
  }
  ACT.scaleConnectHere = function () {
    var k = S.settings.scale && S.settings.scale.kind;
    if (!k) { var c = scaleCan(); k = c.ble ? 'ble' : c.serial ? 'serial' : null; }
    if (!k) { SCALE.err = scaleCan().ios ? 'iPhone and iPad do not let web pages use Bluetooth. Type the weight, or use Settings, Weighing scale, Test scale to practise.' : 'This browser cannot connect to a scale. Use Chrome.'; scaleLastKey = ''; scalePaint(true); return; }
    scaleConnect(k);
  };
  ACT.scaleZero = function () { SCALE.tare = SCALE.raw; SCALE.hist = []; scalePaint(false); toast('Scale set to zero.'); };
  ACT.scaleTestPut = function (el) { scaleTestPut(Number(el.dataset.arg)); };
  ACT.scaleUse = function (el) {
    var box = el.closest('.scale-box'), g = scaleG();
    if (!box || !(SCALE.stable && g > 0)) return;
    var inp = document.getElementById(box.getAttribute('data-target')), per = box.getAttribute('data-per');
    if (!inp) return;
    // Stock in kg: 1250 g -> "1.25"; stock in g: "1250"; billing: grams.
    inp.value = per === 'kg' ? qtyText(g) : String(g);
    if (UI.sheet && UI.sheet.name === 'weight') { UI.sheet.state.grams = g; UI.sheet.state.fromScale = true; UI.sheet.state.auto = true; weightPriceText(); }
    try { inp.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
    toast('Weight ' + gramsLabel(g) + ' filled in.');
  };
  // Settings, Weighing scale.
  ACT.scaleSetup = function () { openSheet('scaleSetup', {}); };
  SHEETS.scaleSetup = function () {
    var c = scaleCan(), on = scaleOn(), saved = S.settings.scale || {};
    var opt = function (k, title, sub, ok) {
      return '<button type="button" class="li sc-opt" data-act="scaleSetupPick" data-arg="' + k + '"' + (ok ? '' : ' aria-disabled="true"') + '><span class="grow"><span class="t1">' + title + (SCALE.kind === k && on ? ' <span class="sc-on">Connected</span>' : '') + '</span><span class="t2">' + sub + '</span></span>' + ic('back', 18, 2) + '</button>';
    };
    return { title: 'Weighing scale', body:
      '<p class="t2" style="margin:0">Connect a scale once, and items sold by weight, stock you buy and stock you give to staff are weighed straight into KIRO.</p>' +
      scaleBox('sc-none', 'g') +
      '<div class="panel">' +
        opt('ble', 'Bluetooth scale', c.ble ? 'Turn the scale on, tap here and choose it from the list.' : c.ios ? 'Not possible on iPhone or iPad: Apple does not allow web pages to use Bluetooth. Use an Android phone or tablet, or a computer, in Chrome.' : 'Needs Chrome on Android, Windows or Mac.', c.ble) +
        opt('serial', 'USB cable scale (computer)', c.serial ? 'Plug the scale into the computer, tap here and choose its port.' : 'Needs Chrome or Edge on a Windows or Mac computer.', c.serial) +
        opt('test', 'Test scale (practice)', 'Try weighing without a real scale. Weights are pretend; use it only to learn.', true) +
      '</div>' +
      (c.serial ? '<div class="field"><label for="sc-baud">USB scale speed (only if the weight shows wrong)</label><select class="input" id="sc-baud" data-ch="scaleBaud">' + [2400, 4800, 9600, 19200].map(function (b) { return '<option' + ((saved.baud || 9600) === b ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></div>' : '') +
      (on ? '<button type="button" class="btn btn-soft block" data-act="scaleOff">Disconnect the scale</button>' : '') +
      '<p class="t2" style="margin:0">Works with scales that send their weight on their own: the standard Bluetooth weight service, and shop scales with a Bluetooth or USB serial output (most show it as RS-232 or “PC output” in the manual). If your scale does not show a weight here, send us its model name.</p>' };
  };
  ACT.scaleSetupPick = function (el) {
    if (el.getAttribute('aria-disabled') === 'true') return toast(scaleCan().ios ? 'iPhone and iPad cannot use Bluetooth from a web page.' : 'This browser cannot use that kind of scale.');
    scaleConnect(el.dataset.arg).then(function () { if (UI.sheet && UI.sheet.name === 'scaleSetup') renderSheet(); });
  };
  ACT.scaleOff = function () { scaleDisconnect(); if (UI.sheet && UI.sheet.name === 'scaleSetup') renderSheet(); toast('Scale disconnected.'); };
  // Stock Out: the "Given to" box shows only when the reason is "Given to staff"; "Someone else" shows a name box.
  CH.smWhy = function (el) { var w = document.getElementById('sm-to-wrap'); if (w) w.style.display = el.value === 'staff' ? '' : 'none'; };
  CH.smTo = function (el) { var n = document.getElementById('sm-to-name'); if (n) { n.style.display = el.value === '_other' ? '' : 'none'; if (el.value === '_other') n.focus(); } };
  CH.scaleBaud = function (el) { S.settings.scale = S.settings.scale || {}; S.settings.scale.baud = Number(el.value) || 9600; persist([kvOp('settings')]); };

  // ----- Stock given to staff: who took what, and how much -----
  function stockGivenMoves(range) {
    var since = range === 'today' ? todayKey() : range === 'week' ? dayKeyOf(new Date(Date.now() - 6 * 864e5).toISOString()) : dayKeyOf(new Date(Date.now() - 29 * 864e5).toISOString());
    return (S.stockMoves || []).filter(function (m) { return m.kind === 'out' && m.why === 'staff' && dayKeyOf(m.at) >= since; });
  }
  ACT.stockGiven = function () { openSheet('stockGiven', { range: 'today' }); };
  ACT.stockGivenRange = function (el) { UI.sheet.args.range = el.dataset.arg; renderSheet(); };
  SHEETS.stockGiven = function (a) {
    var r = a.range || 'today', mv = stockGivenMoves(r), people = {};
    mv.forEach(function (m) {
      var p = people[m.to || 'Someone'] || (people[m.to || 'Someone'] = {});
      var x = stockById(m.itemId), key = m.itemId;
      p[key] = p[key] || { name: x ? x.name : 'Removed item', unit: x ? x.unit : '', q: 0, n: 0 };
      p[key].q += -m.delta; p[key].n++;
    });
    var chip = function (k, l) { return '<button type="button" class="chip" data-act="stockGivenRange" data-arg="' + k + '" aria-pressed="' + (r === k) + '">' + l + '</button>'; };
    var names = Object.keys(people).sort();
    return { title: 'Given to staff', body: '<div class="chips" role="group" aria-label="Period">' + chip('today', 'Today') + chip('week', 'Last 7 days') + chip('month', 'Last 30 days') + '</div>' +
      (names.length ? names.map(function (n) {
        var rows = Object.keys(people[n]).map(function (k) { var e = people[n][k]; return '<div class="li"><span class="grow"><span class="t1">' + esc(e.name) + '</span><span class="t2">' + e.n + ' time' + (e.n === 1 ? '' : 's') + '</span></span><b class="st-qty">' + qtyText(e.q) + ' <small>' + esc(e.unit) + '</small></b></div>'; }).join('');
        return '<h3 class="h2" style="margin:4px 0 0">' + esc(n) + '</h3><div class="panel">' + rows + '</div>';
      }).join('') : '<p class="empty">Nothing given to staff in this period. In Stock, tap − Out and choose “Given to staff”.</p>') };
  };

  // ----- Accounts: double-entry books built from operations (trial balance, ledgers, day book) -----
  // Every sale, payment, credit, repayment and expense becomes a voucher with equal Debit and Credit lines.
  // Nothing is typed twice and nothing is edited here: fix the bill or expense and the books follow.
  // Amounts are paise (whole numbers). Voided bills post nothing.
  var ACC = {
    cash: ['Cash', 'asset'], upi: ['UPI', 'asset'], card: ['Card', 'asset'], bank: ['Bank', 'asset'],
    platform: ['Online apps (delivery apps)', 'asset'], otherpay: ['Other payments', 'asset'], debtors: ['Customers owe you', 'asset'],
    creditors: ['You owe suppliers', 'liability'], cgst: ['GST collected (CGST)', 'liability'], sgst: ['GST collected (SGST)', 'liability'], igst: ['GST collected (IGST)', 'liability'],
    sales: ['Sales', 'income'], roundoff: ['Round off', 'income'], capital: ['Owner’s own money', 'equity']
  };
  // Clean list rows for Accounts, like a payments app (owner request 2 Dec 2026): round icon, name, grey line, amount.
  var ACC_TONE = { asset: 'blue', party: 'violet', liability: 'amber', equity: 'grey', income: 'green', expense: 'red' };
  function accIcon(k) {
    var m = { cash: 'cash', upi: 'qr', card: 'card', bank: 'store', platform: 'bag', otherpay: 'card', debtors: 'users', creditors: 'users', cgst: 'receipt', sgst: 'receipt', igst: 'receipt', sales: 'chart', roundoff: 'refresh', capital: 'briefcase' };
    if (m[k]) return m[k];
    var lk = ledgerKind(k); return lk === 'party' ? 'user' : lk === 'money' ? 'store' : lk === 'expense' || k.indexOf('exp:') === 0 ? 'wallet' : lk === 'income' ? 'chart' : 'note';
  }
  // A short plain line under each account name in Trial balance.
  function accHint(k, n) {
    var m = { cash: 'Cash in hand', upi: 'Received by UPI', card: 'Received by card', bank: 'In the bank', platform: 'Waiting from Swiggy, Zomato', otherpay: 'Other ways customers paid',
      debtors: 'Not paid yet', creditors: 'Bills to pay', cgst: 'Pay to the government', sgst: 'Pay to the government', igst: 'Pay to the government', sales: 'What you sold', roundoff: 'Rounding on bills', capital: 'Your money in the business' };
    if (m[k]) return m[k];
    var lk = ledgerKind(k);
    if (lk === 'party') return n > 0 ? 'They owe you' : 'You owe them';
    if (lk === 'money') return 'Money kept here';
    if (lk === 'income') return 'Money earned';
    return 'Spent';
  }
  function accTone(k) { return ACC_TONE[(ACC[k] || [])[1]] || 'grey'; }
  function vIcon(t) { t = String(t || '').toLowerCase(); return /sale/.test(t) ? ['receipt', 'green'] : /receipt|paid you|received/.test(t) ? ['down', 'blue'] : /bought|purchase/.test(t) ? ['box', 'amber'] : /expense|spend|payment|paid/.test(t) ? ['up', 'red'] : /open/.test(t) ? ['clock', 'grey'] : ['note', 'grey']; }
  function alRow(o) {
    // o: { ic, tone, t, s, amt, sub, cls, attrs }
    return '<div class="al-row' + (o.cls ? ' ' + o.cls : '') + '"' + (o.attrs || '') + '><span class="al-ic al-' + (o.tone || 'grey') + '" aria-hidden="true">' + ic(o.ic || 'note', 20, 2.2) + '</span>' +
      '<span class="al-tx"><span class="al-t">' + o.t + '</span>' + (o.s ? '<span class="al-s">' + o.s + '</span>' : '') + '</span>' +
      (o.amt != null ? '<span class="al-amt"><b class="tnum">' + o.amt + '</b>' + (o.sub ? '<small class="tnum">' + o.sub + '</small>' : '') + '</span>' : '') +
      (o.chev ? '<span class="al-chev" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span>' : '') + '</div>';
  }
  var ACC_GROUPS = [['asset', 'Assets'], ['party', 'People and shops'], ['liability', 'Liabilities'], ['equity', 'Owner'], ['income', 'Income'], ['expense', 'Expenses']];
  // Ledgers the owner creates. Four kinds only, so there is nothing to learn:
  // money = a place money sits (a second bank, a locker); party = a person or shop you give to or take from;
  // expense = a kind of spending; income = money that comes in that is not a sale (rent you receive, interest).
  var LEDGER_KINDS = [['party', 'Person or shop', 'Someone you give money to or take money from'], ['money', 'Bank or cash box', 'A place where your money sits'],
    ['expense', 'Spending', 'A kind of cost, like Electricity or Repairs'], ['income', 'Other income', 'Money in that is not a sale, like rent you receive']];
  var KIND_TYPE = { party: 'party', money: 'asset', expense: 'expense', income: 'income' };
  // Buttons on each ledger: [side of THIS ledger, button text, question for the other side]
  var KIND_BTNS = {
    party: [['cr', 'They paid you', 'Received in'], ['dr', 'You paid them', 'Paid from'], ['buy', 'Bought from them', '']],
    money: [['dr', 'Add money', 'Where did it come from?'], ['cr', 'Take money out', 'Where did it go?']],
    expense: [['dr', 'Add spending', 'Paid from']],
    income: [['cr', 'Money received', 'Received in']]
  };
  function regLedgers() { (S.ledgers || []).forEach(function (l) { ACC['L:' + l.id] = [l.name, KIND_TYPE[l.kind] || 'asset']; }); }
  function ledgerKind(k) {
    if (k === 'cash' || k === 'upi' || k === 'bank') return 'money';
    if (k.indexOf('exp:') === 0) return 'expense';
    if (k.indexOf('L:') === 0) { var l = (S.ledgers || []).filter(function (x) { return 'L:' + x.id === k; })[0]; return l ? l.kind : null; }
    return null;
  }
  function viaKeys(self) {
    regLedgers();
    return ['cash', 'upi', 'bank'].concat((S.ledgers || []).filter(function (l) { return l.kind === 'money'; }).map(function (l) { return 'L:' + l.id; }), ['capital']).filter(function (k) { return k !== self; });
  }
  function payAcc(m) { return ({ cash: 'cash', upi: 'upi', card: 'card', bank: 'bank', platform: 'platform', other: 'otherpay' })[m] || 'otherpay'; }
  function expAcc(cat) { var k = 'exp:' + (cat || 'Other'); if (!ACC[k]) ACC[k] = [cat || 'Other expenses', 'expense']; return k; }
  function accName(k) { return ACC[k] ? ACC[k][0] : k; }
  // Build all vouchers once per call. Each: { at, type, ref, party, lines: [[acc, dr, cr]], orderId? }
  function vouchers() {
    var V = [];
    regLedgers();
    (S.ledgers || []).forEach(function (l) {
      if (!l.openPaise) return;
      var k = 'L:' + l.id, give = l.kind === 'party' && l.openSide === 'cr';
      V.push({ at: l.createdAt, type: 'Opening', ref: 'Opening amount', party: '', lines: give ? [['capital', l.openPaise, 0], [k, 0, l.openPaise]] : [[k, l.openPaise, 0], ['capital', 0, l.openPaise]] });
    });
    (S.journal || []).forEach(function (j) {
      if (!j.amountPaise || !ACC[j.ledger] || !ACC[j.via]) return;
      V.push({ at: j.at, type: j.label || 'Entry', ref: j.note || '', party: j.by || '', jId: j.id,
        lines: j.side === 'dr' ? [[j.ledger, j.amountPaise, 0], [j.via, 0, j.amountPaise]] : [[j.via, j.amountPaise, 0], [j.ledger, 0, j.amountPaise]] });
    });
    S.orders.forEach(function (o) {
      if (o.status !== 'billed' && o.status !== 'paid') return;
      var b = o.snapshot || billOf(o), at = o.billedAt || o.createdAt, ref = o.invoiceNo || '', party = o.customer && (o.customer.name || o.customer.phone) ? (o.customer.name || o.customer.phone) : whereOf(o);
      var tax = b.tax || 0, cg = Math.floor(tax / 2), sg = tax - cg, ro = b.roundOff || 0, sales = b.total - tax - ro;
      var L = [['debtors', b.total, 0], ['sales', 0, sales]];
      if (cg) L.push(['cgst', 0, cg]); if (sg) L.push(['sgst', 0, sg]);
      if (ro > 0) L.push(['roundoff', 0, ro]); if (ro < 0) L.push(['roundoff', -ro, 0]);
      V.push({ at: at, type: 'Sales', ref: ref, party: party, lines: L, orderId: o.id });
      (o.payments || []).forEach(function (p) {
        if (p.method === 'credit' || !p.amountPaise) return;
        V.push({ at: p.at || at, type: 'Receipt', ref: ref, party: party, lines: [[payAcc(p.method), p.amountPaise, 0], ['debtors', 0, p.amountPaise]], orderId: o.id });
      });
    });
    (S.ledger || []).forEach(function (e) {
      if (e.type !== 'repayment' || !e.amountPaise) return;
      V.push({ at: e.at, type: 'Receipt', ref: 'Credit paid back', party: e.key || '', lines: [[payAcc(e.method), e.amountPaise, 0], ['debtors', 0, e.amountPaise]] });
    });
    var paysByExp = {};
    (S.expensePays || []).forEach(function (p) { (paysByExp[p.expId] = paysByExp[p.expId] || []).push(p); });
    var partyKey = {};
    (S.ledgers || []).forEach(function (l) { if (l.kind === 'party') partyKey[l.name.toLowerCase()] = 'L:' + l.id; });
    (S.expenses || []).forEach(function (e) {
      if (!e.amountPaise) return;
      var ea = expAcc(e.category), party = e.supplier || '', cred = partyKey[party.toLowerCase()] || 'creditors';
      if (e.paid && cred !== 'creditors') {
        V.push({ at: e.paidAt || e.at, type: 'Bought', ref: e.note || e.category || '', party: party, lines: [[ea, e.amountPaise, 0], [cred, 0, e.amountPaise]] });
        V.push({ at: e.paidAt || e.at, type: 'Paid', ref: e.category || '', party: party, lines: [[cred, e.amountPaise, 0], [payAcc(e.method), 0, e.amountPaise]] });
      } else if (e.paid) {
        V.push({ at: e.paidAt || e.at, type: 'Payment', ref: e.note || '', party: party, lines: [[ea, e.amountPaise, 0], [payAcc(e.method), 0, e.amountPaise]] });
      } else {
        V.push({ at: e.at, type: 'Purchase / bill', ref: e.note || '', party: party, lines: [[ea, e.amountPaise, 0], [cred, 0, e.amountPaise]] });
        if (cred !== 'creditors') V[V.length - 1].type = 'Bought, to pay later';
        (paysByExp[e.id] || []).forEach(function (p) {
          V.push({ at: p.at, type: 'Payment', ref: e.category || '', party: party, lines: [[cred, p.amountPaise, 0], [payAcc(p.method), 0, p.amountPaise]] });
        });
      }
    });
    V.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
    return V;
  }
  function accPeriodEnd() {
    var p = UI.tbAsOn || 'today', tk = todayKey();
    if (p === 'yesterday') return shiftDay(tk, -1);
    if (p === 'lastmonth') { var d = new Date(Date.UTC(+tk.slice(0, 4), +tk.slice(5, 7) - 1, 0)); return d.toISOString().slice(0, 10); }
    return tk;
  }
  function balances(V, uptoDay, fromDay) {
    var bal = {};
    V.forEach(function (v) {
      var d = dayKeyOf(v.at); if (d > uptoDay || (fromDay && d < fromDay)) return;
      v.lines.forEach(function (l) { var b = bal[l[0]] || (bal[l[0]] = { dr: 0, cr: 0 }); b.dr += l[1]; b.cr += l[2]; });
    });
    return bal;
  }
  // The closing balance of a ledger in one plain sentence, coloured: good (green), bad (red) or plain.
  function balWords(k, n) {
    var nm = esc(accName(k)), a = moneyC(Math.abs(n)), kind = ledgerKind(k), t = ACC[k] ? ACC[k][1] : '';
    if (n === 0) return ['', 'Nothing here yet'];
    if (kind === 'money' || ['card', 'platform', 'otherpay'].indexOf(k) >= 0) return n > 0 ? ['good', 'You have ' + a + ' in ' + nm] : ['bad', nm + ' is short by ' + a];
    if (kind === 'party' || k === 'debtors' || k === 'creditors') { var who = k === 'debtors' ? 'Customers' : k === 'creditors' ? 'suppliers' : nm; return n > 0 ? ['warn', (k === 'debtors' ? 'Customers owe' : who + ' owes') + ' you ' + a] : ['bad', 'You owe ' + who + ' ' + a]; }
    if (t === 'expense') return ['', 'Spent ' + a];
    if (t === 'income') return ['good', 'Total ' + a];
    if (t === 'liability') return ['', a + ' collected, to pay the government'];
    if (k === 'capital') return ['', 'You put in ' + a];
    return ['', a];
  }
  function shortDate(at) { return fmtDate(at).replace(/\s\d{4}$/, ''); }
  function drcr(n) { return n === 0 ? '—' : moneyC(Math.abs(n)) + (n > 0 ? ' Dr' : ' Cr'); }
  ACT.accTab = function (el) { UI.accTab = el.dataset.arg; render(); };
  ACT.tbAsOn = function (el) { UI.tbAsOn = el.dataset.arg; render(); };
  ACT.accOpen = function (el) { UI.accTab = 'ledger'; UI.accAcc = el.dataset.arg; render(); };
  ACT.accPeriod = function (el) { UI.accPeriod = el.dataset.arg; render(); };
  CH.accPick = function (el) { UI.accAcc = el.value; render(); };
  SCREENS.accounts = function () {
    setTop('surface');
    var tab = UI.accTab || 'simple', V = vouchers();
    var chip = function (act, cur, k, l) { return '<button class="chip" data-act="' + act + '" data-arg="' + k + '" aria-pressed="' + (cur === k) + '">' + l + '</button>'; };
    // Same rich pill as Bills and Reports (owner request 29 Nov 2026): colour icon tiles.
    var tabs = '<div class="bf-top bfp acc-rich acc-tabs" role="group" aria-label="Books"><div class="bf-when">' + [['simple', 'Summary', 'summary'], ['ledger', 'Ledgers', 'ledger'], ['tb', 'Trial balance', 'scale'], ['daybook', 'Day book', 'daybook']].map(function (x) {
      return '<button class="ap' + (tab === x[0] ? ' on' : '') + '" data-act="accTab" data-arg="' + x[0] + '" aria-pressed="' + (tab === x[0]) + '">' + tileIc(x[2]) + '<span>' + x[1] + '</span></button>'; }).join('') + '</div></div>';
    var body = '';
    if (tab === 'simple') {
      // Plain-words summary for the owner. Same vouchers as the trial balance, so the numbers always agree.
      var sp = UI.accSimple || 'month', tkS = todayKey();
      if (sp === 'range' && !(UI.accFrom && UI.accTo)) sp = 'month';
      var fromS = sp === 'range' ? UI.accFrom : sp === 'today' ? tkS : sp === 'month' ? tkS.slice(0, 8) + '01' : null;
      var now = balances(V, tkS), per = balances(V, sp === 'range' ? UI.accTo : tkS, fromS);
      var net = function (B, k) { return B[k] ? (B[k].dr - B[k].cr) || 0 : 0; };
      var moneyKeys = ['cash', 'upi', 'card', 'bank', 'platform', 'otherpay'].concat((S.ledgers || []).filter(function (l) { return l.kind === 'money'; }).map(function (l) { return 'L:' + l.id; }));
      var have = moneyKeys.reduce(function (t, k) { return t + net(now, k); }, 0);
      var haveNote = moneyKeys.filter(function (k) { return net(now, k); }).map(function (k) { return esc(accName(k).split(' (')[0]) + ' ' + moneyC(net(now, k)); }).join(' · ');
      var owedToYou = net(now, 'debtors'), youOwe = (-net(now, 'creditors')) || 0;
      (S.ledgers || []).forEach(function (l) { if (l.kind !== 'party') return; var n = net(now, 'L:' + l.id); if (n > 0) owedToYou += n; else youOwe += -n; });
      var salesP = (-net(per, 'sales') - net(per, 'roundoff')) || 0, gstP = (-(net(per, 'cgst') + net(per, 'sgst') + net(per, 'igst'))) || 0;
      var expP = Object.keys(per).filter(function (k) { return ACC[k] && ACC[k][1] === 'expense'; }).reduce(function (t, k) { return t + net(per, k); }, 0);
      var otherInc = -Object.keys(per).filter(function (k) { return ACC[k] && ACC[k][1] === 'income' && k !== 'sales' && k !== 'roundoff'; }).reduce(function (t, k) { return t + net(per, k); }, 0);
      var profit = salesP + otherInc - expP;
      var box = function (cls, label, value, note, act, arg) {
        return '<button class="acs-card ' + cls + '"' + (act ? ' data-act="' + act + '" data-arg="' + arg + '"' : ' disabled') + '><span class="acs-l">' + label + '</span><span class="acs-v tnum">' + value + '</span><span class="acs-n">' + note + '</span></button>';
      };
      var pname = sp === 'range' ? (UI.accFrom === UI.accTo ? 'on ' : 'from ') + rangeLabel(UI.accFrom, UI.accTo) : sp === 'today' ? 'today' : sp === 'month' ? 'this month' : 'so far';
      body = '<h2 class="sc-group">Right now</h2><div class="acs-grid acs-now">' +
          box(have < 0 ? 'acs-bad' : 'acs-money', 'Money you have', moneyC(have), have < 0 ? 'More went out than came in. Add your opening cash and bank to fix this.' : (haveNote || 'Cash, UPI, card and bank together'), 'accOpen', 'cash') +
          box(owedToYou > 0 ? 'acs-warn' : '', 'Customers owe you', moneyC(owedToYou), owedToYou > 0 ? 'Credit not paid back yet' : 'Nobody owes you', 'goto', 'credit') +
          box(youOwe > 0 ? 'acs-bad' : '', 'You owe suppliers', moneyC(youOwe), youOwe > 0 ? 'Bills you have not paid yet' : 'All supplier bills paid', 'goto', 'expenses') +
        '</div>' +
        '<div class="bf-top bfp acc-rich acc-show" role="group" aria-label="Show"><div class="bf-when">' + [['today', 'Today', 'today'], ['month', 'This month', 'month'], ['all', 'All time', 'all']].map(function (x) {
          return '<button class="ap' + (sp === x[0] ? ' on' : '') + '" data-act="accSimple" data-arg="' + x[0] + '" aria-pressed="' + (sp === x[0]) + '">' + tileIc(x[2]) + '<span>' + x[1] + '</span></button>'; }).join('') +
          accDateBtn(sp === 'range') + '</div></div>' +
        '<div class="acs-grid">' +
          box('', 'Sales', moneyC(salesP), 'What you sold ' + pname + ', without GST', 'accOpen', 'sales') +
          box('', 'GST collected', moneyC(gstP), 'Belongs to the government; pay it when you file', 'accOpen', 'cgst') +
          box('', 'Expenses', moneyC(expP), 'Rent, salary, purchases and other spends ' + pname, 'goto', 'expenses') +
          box(profit >= 0 ? 'acs-good' : 'acs-bad', profit >= 0 ? 'Profit' : 'Loss', moneyC(Math.abs(profit)), (otherInc ? 'Sales and other income minus expenses ' : 'Sales minus expenses ') + pname, null, null) +
        '</div>' +
        ''; // tip removed (owner request 1 Dec 2026)
    } else if (tab === 'tb') {
      var asOn = UI.tbAsOn || 'today', end = accPeriodEnd(), bal = balances(V, end), tdr = 0, tcr = 0;
      var rows = '';
      ACC_GROUPS.forEach(function (g) {
        var keys = Object.keys(bal).filter(function (k) { return ACC[k] && ACC[k][1] === g[0]; }).sort(function (a, b) { return accName(a).localeCompare(accName(b)); });
        var lines = keys.map(function (k) {
          var n = bal[k].dr - bal[k].cr; if (!n) return '';
          if (n > 0) tdr += n; else tcr += -n;
          return alRow({ ic: accIcon(k), tone: accTone(k), t: esc(accName(k)), s: accHint(k, n), amt: moneyC(Math.abs(n)), sub: n > 0 ? 'Debit (Dr)' : 'Credit (Cr)', cls: 'drow', chev: true, attrs: ' role="button" tabindex="0" data-act="accOpen" data-arg="' + esc(k) + '"' });
        }).join('');
        if (lines) rows += '<div class="al-grp">' + g[1] + '</div>' + lines;
      });
      var ok = tdr === tcr;
      body = '<div class="bf-row"><span class="bf-l">As on</span><div class="chips bf-chips">' + chip('tbAsOn', asOn, 'today', 'Today') + chip('tbAsOn', asOn, 'yesterday', 'Yesterday') + chip('tbAsOn', asOn, 'lastmonth', 'Last month end') + '</div></div>' +
        '<div class="card acc-card"><div class="acc-head"><span class="t1">Trial balance as on ' + fmtDate(end + 'T12:00:00Z') + '</span><span class="acc-ok ' + (ok ? 'good' : 'bad') + '">' + (ok ? 'Balanced' : 'Not balanced') + '</span></div>' +
        (rows ? '<div class="acc-tb al-list">' + rows + '</div>' +
          '<div class="al-foot"><span>Total</span><span class="tnum">Debit <b>' + moneyC(tdr) + '</b></span><span class="tnum">Credit <b>' + moneyC(tcr) + '</b></span></div>' : '<p class="empty">No entries yet. Bills and expenses post here by themselves.</p>') + '</div>' +
        ''; // tip removed (owner request 1 Dec 2026)
    } else if (tab === 'ledger') {
      var keysAll = Object.keys(balances(V, '9999-12-31'));
      ['cash', 'upi', 'card', 'bank', 'debtors', 'creditors', 'sales', 'cgst', 'sgst'].concat((S.ledgers || []).map(function (l) { return 'L:' + l.id; }), (S.expenseCats || []).map(expAcc)).forEach(function (k) { if (keysAll.indexOf(k) < 0) keysAll.push(k); });
      keysAll.sort(function (a, b) { return accName(a).localeCompare(accName(b)); });
      var acc = UI.accAcc && keysAll.indexOf(UI.accAcc) >= 0 ? UI.accAcc : 'cash';
      var per = UI.accPeriod || 'month', tk = todayKey();
      if (per === 'range' && !(UI.accFrom && UI.accTo)) per = 'month';
      var from = per === 'range' ? UI.accFrom : per === 'today' ? tk : per === 'month' ? tk.slice(0, 8) + '01' : '0000-01-01';
      var toL = per === 'range' ? UI.accTo : '9999-12-31';
      var openBal = 0;
      var rowsL = [], run;
      V.forEach(function (v) {
        var d = dayKeyOf(v.at);
        v.lines.forEach(function (l) {
          if (l[0] !== acc) return;
          if (d < from) { openBal += l[1] - l[2]; return; }
          if (d > toL) return;
          var other = v.lines.filter(function (x) { return x[0] !== acc; }).map(function (x) { return accName(x[0]); });
          rowsL.push({ v: v, dr: l[1], cr: l[2], other: other.length > 1 ? other[0] + ' and others' : (other[0] || '') });
        });
      });
      run = openBal;
      var trs = alRow({ ic: 'clock', tone: 'grey', t: 'Opening balance', s: 'Before this period', amt: drcr(openBal), cls: 'acc-open' }) + rowsL.map(function (r) {
        run += r.dr - r.cr;
        var vi = r.v.type === 'Opening' ? ['clock', 'grey'] : vIcon(r.v.type), click = r.v.orderId ? ' role="button" tabindex="0" data-act="billDetail" data-arg="' + r.v.orderId + '"' : r.v.jId ? ' role="button" tabindex="0" data-act="jOpen" data-arg="' + esc(r.v.jId) + '"' : '';
        return alRow({ ic: vi[0], tone: vi[1], t: r.v.type === 'Opening' ? 'Opening amount' : esc(r.other || r.v.type),
          s: shortDate(r.v.at) + (r.v.type === 'Opening' ? '' : ' · ' + esc(r.v.type) + (r.v.ref && r.v.ref !== r.v.type ? ' · ' + esc(r.v.ref) : '')),
          amt: (r.dr ? moneyC(r.dr) + ' Dr' : moneyC(r.cr) + ' Cr'), sub: 'Balance ' + drcr(run), cls: (r.dr ? 'al-dr' : 'al-cr') + (click ? ' drow' : ''), attrs: click, chev: !!click });
      }).join('');
      var tdrL = rowsL.reduce(function (s, r) { return s + r.dr; }, 0), tcrL = rowsL.reduce(function (s, r) { return s + r.cr; }, 0);
      var lk = ledgerKind(acc), btns = lk ? '<div class="lk-btns">' + KIND_BTNS[lk].map(function (b) { return '<button class="btn ' + (b[0] === 'buy' ? 'lk-buy' : b[0] === 'cr' && lk !== 'money' || b[0] === 'dr' && lk === 'money' ? 'lk-in' : 'lk-out') + '" data-act="jNew" data-arg="' + esc(acc) + '|' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div>' : '';
      body = '<div class="lk-top"><div class="field"><label for="acc-pick">Ledger</label><select class="input" id="acc-pick" data-ch="accPick">' + keysAll.map(function (k) { return '<option value="' + esc(k) + '"' + (k === acc ? ' selected' : '') + '>' + esc(accName(k)) + '</option>'; }).join('') + '</select></div>' +
        '<button class="btn lk-new" data-act="ledgerNew">' + ic('plus', 18, 2.2) + '<span>New ledger</span></button></div>' + btns +
        '<div class="bf-row"><span class="bf-l">Period</span><div class="chips bf-chips">' + chip('accPeriod', per, 'today', 'Today') + chip('accPeriod', per, 'month', 'This month') + chip('accPeriod', per, 'all', 'All time') +
          '<button class="chip acc-dchip" data-act="accDate" aria-pressed="' + (per === 'range') + '">' + ic('calendar', 16, 2) + '<span>' + (per === 'range' ? rangeLabel(UI.accFrom, UI.accTo) : 'Pick dates') + '</span></button></div></div>' +
        (function () { var bw = balWords(acc, run); return '<div class="lk-bal ' + bw[0] + '">' + bw[1] + '</div>'; })() +
        '<div class="card acc-card"><div class="acc-head"><span class="t1">' + esc(accName(acc)) + ' ledger</span><span class="t2">Closing ' + drcr(run) + '</span></div>' +
        '<div class="acc-tb al-list">' + trs + '</div>' +
        '<div class="al-foot"><span>Total</span><span class="tnum">Debit <b>' + moneyC(tdrL) + '</b></span><span class="tnum">Credit <b>' + moneyC(tcrL) + '</b></span></div></div>';
    } else {
      var day = UI.dbDay || todayKey(), list = V.filter(function (v) { return dayKeyOf(v.at) === day; });
      var dchip = '<div class="bf-row"><span class="bf-l">Day</span><div class="chips bf-chips">' + chip('dbDay', day, todayKey(), 'Today') + chip('dbDay', day, shiftDay(todayKey(), -1), 'Yesterday') +
        '<label class="chip acc-dchip acc-dpick" aria-pressed="' + (day !== todayKey() && day !== shiftDay(todayKey(), -1)) + '">' + ic('calendar', 16, 2) + '<span>' + (day !== todayKey() && day !== shiftDay(todayKey(), -1) ? keyLabel(day) : 'Pick day') + '</span><input type="date" class="acc-dinp" data-ch="dbPick" max="' + todayKey() + '" value="' + day + '" aria-label="Pick a day"></label></div></div>';
      // Each voucher is one row; tap it to see its debit and credit lines.
      var vs = list.map(function (v, i) {
        var vi = vIcon(v.type), tot = v.lines.reduce(function (t, l) { return t + (l[1] || 0); }, 0);
        return '<details class="al-v"><summary>' + alRow({ ic: vi[0], tone: vi[1], t: esc(v.type), s: fmtTime(v.at) + (v.ref ? ' · ' + esc(v.ref) : '') + (v.party ? ' · ' + esc(v.party) : ''), amt: moneyC(tot), chev: true }) + '</summary>' +
          '<div class="al-lines">' + v.lines.map(function (l) { return '<div class="al-line' + (l[1] ? '' : ' to') + '"><span>' + (l[1] ? '' : 'To ') + esc(accName(l[0])) + '</span><b class="tnum">' + (l[1] ? moneyC(l[1]) + ' Dr' : moneyC(l[2]) + ' Cr') + '</b></div>'; }).join('') + '</div></details>';
      }).join('');
      body = dchip + '<div class="card acc-card"><div class="acc-head"><span class="t1">Day book, ' + fmtDate(day + 'T12:00:00Z') + '</span><span class="t2">' + list.length + ' voucher' + (list.length === 1 ? '' : 's') + '</span></div>' +
        (vs ? '<div class="acc-tb al-list">' + vs + '</div>' : '<p class="empty">No vouchers on this day.</p>') + '</div>';
    }
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Accounts</h1><button class="chipbtn" data-act="accCsv">' + ic('download', 18) + '<span>Download</span></button></div>' +
      '<div class="content acc-content">' + tabs + body + (tab === 'simple' ? '' :
      '<p class="hint" style="margin:0">Bills, payments, credit and expenses post here by themselves. Ask your accountant to check before filing GST.</p>') + '</div></div>' + navHtml('');
  };
  ACT.ledgerNew = function () { if (!need('reports', 'Only an owner or manager can create ledgers.')) return; openSheet('ledgerNew'); };
  SHEETS.ledgerNew = function () {
    return { autofocus: true, title: 'New ledger', body: '<form class="form" data-submit="ledgerNew" novalidate>' +
      field('ln-name', 'Name', '<input class="input" id="ln-name" maxlength="50" autocomplete="off" placeholder="Like Ramesh Traders or HDFC Bank">') +
      '<fieldset class="lk-kinds"><legend>What is it?</legend>' + LEDGER_KINDS.map(function (k, i) {
        return '<label class="lk-opt"><input type="radio" name="ln-kind" value="' + k[0] + '"' + (i === 0 ? ' checked' : '') + '><span class="t1">' + k[1] + '</span><span class="t2">' + k[2] + '</span></label>'; }).join('') + '</fieldset>' +
      '<div class="lk-open">' + field('ln-open', 'Opening amount (optional)', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="ln-open" inputmode="decimal" maxlength="12" autocomplete="off" placeholder="Leave empty if nothing"></div>') +
      '<div class="lk-side"><label class="lk-opt lk-sm"><input type="radio" name="ln-side" value="dr" checked><span class="t1">They owe you</span></label><label class="lk-opt lk-sm"><input type="radio" name="ln-side" value="cr"><span class="t1">You owe them</span></label></div></div>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Create ledger</button></form>' };
  };
  SUB.ledgerNew = function (form) {
    if (!can('reports')) return sheetErr('Only an owner or manager can create ledgers.');
    var name = form.querySelector('#ln-name').value.trim().replace(/\s+/g, ' ').slice(0, 50);
    var kEl = form.querySelector('input[name=ln-kind]:checked'), kind = kEl ? kEl.value : '';
    if (!name) return sheetErr('Type a name for the ledger.');
    if (!KIND_TYPE[kind]) return sheetErr('Choose what the ledger is.');
    vouchers();
    var low = name.toLowerCase();
    if (Object.keys(ACC).some(function (k) { return accName(k).toLowerCase() === low; })) return sheetErr('A ledger called ' + name + ' already exists.');
    var openTxt = (kind === 'party' || kind === 'money') ? form.querySelector('#ln-open').value.trim() : '';
    var open = openTxt === '' ? 0 : E.parseRupees(openTxt);
    if (open == null || open < 0) return sheetErr('Type the opening amount like 5000 or 250.50, or leave it empty.');
    var sEl = form.querySelector('input[name=ln-side]:checked'), side = kind === 'party' && sEl && sEl.value === 'cr' ? 'cr' : 'dr';
    if (kind === 'expense') {
      if (expCats().some(function (c) { return c.toLowerCase() === low; })) return sheetErr('A ledger called ' + name + ' already exists.');
      S.expenseCats = S.expenseCats || []; S.expenseCats.push(name); expAcc(name);
      persist([kvOp('expenseCats'), auditOp('Ledger created', name + ' (Spending)')]);
      UI.accTab = 'ledger'; UI.accAcc = 'exp:' + name;
      closeSheet(true); render(); toast(name + ' ledger created. It is also in Expenses.'); return;
    }
    var l = { id: uid(), name: name, kind: kind, openPaise: open, openSide: side, createdAt: nowIso(), by: UI.user ? UI.user.name : '' };
    S.ledgers = S.ledgers || []; S.ledgers.push(l); regLedgers();
    persist([kvOp('ledgers'), auditOp('Ledger created', name + ' (' + LEDGER_KINDS.filter(function (k) { return k[0] === kind; })[0][1] + ')' + (open ? ', opening ' + money(open) : ''))]);
    UI.accTab = 'ledger'; UI.accAcc = 'L:' + l.id;
    closeSheet(true); render(); toast(name + ' ledger created.');
  };
  ACT.jNew = function (el) {
    if (!need('reports', 'Only an owner or manager can add entries.')) return;
    var p = el.dataset.arg.split('|');
    if (p[0].indexOf('exp:') === 0) return openSheet('expense', { cat: p[0].slice(4) });
    if (p[1] === 'buy') return openSheet('expense', { party: p[0].slice(2) });
    openSheet('jEntry', { key: p[0], side: p[1] });
  };
  SHEETS.jEntry = function (a) {
    vouchers();
    var kind = ledgerKind(a.key), b = kind && KIND_BTNS[kind].filter(function (x) { return x[0] === a.side; })[0];
    if (!b) return { title: 'Entry', body: '<p class="empty">This ledger can’t take entries.</p>' };
    return { autofocus: true, title: b[1] + ' · ' + esc(accName(a.key)), body: '<form class="form" data-submit="jEntry" novalidate>' +
      field('je-amt', 'Amount (' + CURSYM() + ')', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="je-amt" inputmode="decimal" maxlength="12" autocomplete="off"></div>') +
      '<div class="field"><label for="je-via">' + b[2] + '</label><select class="input" id="je-via">' + viaKeys(a.key).map(function (k) { return '<option value="' + esc(k) + '">' + esc(accName(k)) + '</option>'; }).join('') + '</select></div>' +
      field('je-note', 'Note (optional)', '<input class="input" id="je-note" maxlength="80" autocomplete="off">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>' };
  };
  SUB.jEntry = function (form) {
    if (!can('reports')) return sheetErr('Only an owner or manager can add entries.');
    var a = UI.sheet.args; vouchers();
    var kind = ledgerKind(a.key), b = kind && KIND_BTNS[kind].filter(function (x) { return x[0] === a.side; })[0];
    if (!b) return sheetErr('This ledger can’t take entries.');
    var amt = E.parseRupees(form.querySelector('#je-amt').value);
    if (amt == null || amt <= 0) return sheetErr('Type the amount' + inCur() + ', like 500 or 45.50.');
    var via = form.querySelector('#je-via').value;
    if (viaKeys(a.key).indexOf(via) < 0) return sheetErr('Choose where the money came from or went.');
    var note = form.querySelector('#je-note').value.trim().slice(0, 80);
    S.journal = S.journal || [];
    S.journal.push({ id: uid(), at: nowIso(), ledger: a.key, side: a.side, via: via, amountPaise: amt, label: b[1], note: note, by: UI.user ? UI.user.name : '' });
    persist([kvOp('journal'), auditOp('Ledger entry', accName(a.key) + ': ' + b[1] + ' ' + money(amt) + ' (' + accName(via) + ')')]);
    closeSheet(true); render(); toast('Saved: ' + b[1].toLowerCase() + ' ' + money(amt) + '.');
  };
  ACT.jOpen = function (el) { openSheet('jView', { id: el.dataset.arg }); };
  SHEETS.jView = function (a) {
    vouchers();
    var j = (S.journal || []).filter(function (x) { return x.id === a.id; })[0];
    if (!j) return { title: 'Entry', body: '<p class="empty">This entry was deleted.</p>' };
    return { title: esc(j.label || 'Entry'), body: '<div class="form"><p class="t1" style="margin:0;font-size:24px;font-weight:800">' + money(j.amountPaise) + '</p>' +
      '<p class="t2" style="margin:0">' + esc(accName(j.ledger)) + ' · ' + esc(accName(j.via)) + '<br>' + fmtDate(j.at) + ', ' + fmtTime(j.at) + (j.by ? ' · ' + esc(j.by) : '') + (j.note ? '<br>' + esc(j.note) : '') + '</p>' +
      (can('reports') ? '<button class="btn btn-danger block" data-act="jDel" data-arg="' + esc(j.id) + '">Delete this entry</button><p class="hint" style="margin:0">Deleting is saved in the activity log.</p>' : '') + '</div>' };
  };
  ACT.jDel = function (el) {
    if (!need('reports', 'Only an owner or manager can delete entries.')) return;
    var j = (S.journal || []).filter(function (x) { return x.id === el.dataset.arg; })[0]; if (!j) return;
    vouchers();
    S.journal = S.journal.filter(function (x) { return x.id !== j.id; });
    persist([kvOp('journal'), auditOp('Ledger entry deleted', accName(j.ledger) + ': ' + (j.label || '') + ' ' + money(j.amountPaise) + ' (' + accName(j.via) + ')')]);
    closeSheet(true); render(); toast('Entry deleted.');
  };
  ACT.accSimple = function (el) { UI.accSimple = el.dataset.arg; render(); };
  ACT.dbDay = function (el) { UI.dbDay = el.dataset.arg; render(); };
  CH.dbPick = function (el) { var v = el.value; if (/^\d{4}-\d\d-\d\d$/.test(v) && v <= todayKey()) { UI.dbDay = v; render(); } };
  // Accounts: pick one day or a date range (owner request 2 Dec 2026). The same dates drive Summary and Ledgers.
  function accDateBtn(on) {
    return '<button class="ap acc-date' + (on ? ' on' : '') + '" data-act="accDate" aria-pressed="' + on + '" aria-label="' + (on ? 'Dates ' + rangeLabel(UI.accFrom, UI.accTo) + ', change' : 'Pick dates') + '">' + tileIc('date') + '<span>' + (on ? rangeLabel(UI.accFrom, UI.accTo) : 'Date') + '</span></button>';
  }
  ACT.accDate = function () { closeSheet(true); openSheet('accDate'); };
  SHEETS.accDate = function () {
    var t = todayKey(), has = UI.accFrom && UI.accTo, from = has ? UI.accFrom : t, to = has ? UI.accTo : t;
    var cur = UI.accTab === 'ledger' ? UI.accPeriod : UI.accSimple;
    return { title: 'Pick dates', body: '<form class="form bfs bfd" data-submit="accDate" novalidate>' +
      '<div class="bfs-g"><h3 class="bfs-h">Quick pick</h3><div class="bfs-chips" role="group" aria-label="Quick pick">' + [['yday', 'Yesterday', shiftDay(t, -1), shiftDay(t, -1)]].concat(billsQuick()).map(function (q) {
        var on = cur === 'range' && UI.accFrom === q[2] && UI.accTo === q[3];
        return '<button type="button" class="chip" data-act="accQuick" data-arg="' + q[0] + '" aria-pressed="' + on + '">' + q[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="bfd-row">' + field('ad-from', 'From', '<input class="input" type="date" id="ad-from" max="' + t + '" value="' + from + '">') +
      field('ad-to', 'To', '<input class="input" type="date" id="ad-to" max="' + t + '" value="' + to + '">') + '</div>' +
      '<p class="t2 bfd-tip">For one day, pick the same date in both.</p>' +
      '<div class="bfs-foot">' + (cur === 'range' ? '<button type="button" class="btn btn-soft" data-act="accDateClear">Back to this month</button>' : '') +
      '<button class="btn btn-primary grow" type="submit">Show</button></div></form>' };
  };
  function setAccRange(a, b) { UI.accFrom = a; UI.accTo = b; UI.accSimple = 'range'; UI.accPeriod = 'range'; }
  SUB.accDate = function (form) {
    var a = form.querySelector('#ad-from').value, b = form.querySelector('#ad-to').value, t = todayKey();
    showErr('ad-from', ''); showErr('ad-to', '');
    if (!/^\d{4}-\d\d-\d\d$/.test(a)) return showErr('ad-from', 'Pick the first date.');
    if (!/^\d{4}-\d\d-\d\d$/.test(b)) return showErr('ad-to', 'Pick the last date.');
    if (a > t) return showErr('ad-from', 'This date has not come yet.');
    if (b > t) b = t;
    if (a > b) { var x = a; a = b; b = x; }
    setAccRange(a, b); closeSheet(true); render();
  };
  ACT.accQuick = function (el) {
    var t = todayKey(), q = [['yday', '', shiftDay(t, -1), shiftDay(t, -1)]].concat(billsQuick()).filter(function (x) { return x[0] === el.dataset.arg; })[0];
    if (!q) return; setAccRange(q[2], q[3]); closeSheet(true); render();
  };
  ACT.accDateClear = function () { UI.accSimple = 'month'; UI.accPeriod = 'month'; UI.accFrom = UI.accTo = ''; closeSheet(true); render(); };
  ACT.accCsv = function () {
    if (!need('reports', 'Only an owner or manager can download the accounts.')) return;
    var q = function (s) { s = String(s == null ? '' : s); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var V = vouchers(), lines = ['Date,Time,Voucher type,Reference,Party,Account,Debit (Rs),Credit (Rs)'];
    V.forEach(function (v) { v.lines.forEach(function (l) { lines.push([fmtDate(v.at), fmtTime(v.at), v.type, v.ref, v.party, accName(l[0]), l[1] ? E.paiseToDecimal(l[1]) : '', l[2] ? E.paiseToDecimal(l[2]) : ''].map(q).join(',')); }); });
    var bal = balances(V, accPeriodEnd()); lines.push(''); lines.push('Trial balance as on ' + accPeriodEnd() + ',,,,,Account,Debit (Rs),Credit (Rs)');
    Object.keys(bal).forEach(function (k) { var n = bal[k].dr - bal[k].cr; if (n) lines.push([',,,,', accName(k), n > 0 ? E.paiseToDecimal(n) : '', n < 0 ? E.paiseToDecimal(-n) : ''].map(q).join(',')); });
    try {
      var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'kiro-accounts-' + todayKey() + '.csv'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast('Accounts downloaded.');
    } catch (e) { toast('This screen can’t save files.'); }
  };

  // Background line pattern on/off (saved per device)
  ACT.bgArt = function (el) {
    S.settings.bgArt = el.dataset.arg === 'on';
    persist([kvOp('settings')]);
    if (window.KIRO_BG) window.KIRO_BG.update(true);
    render();
  };
  // ----- attendance and shifts -----
  // Each signed-in person checks in and out for themselves only. One cash shift is open at a time on this counter.
  // Records are never rewritten. A missed check-out is added by an owner or manager with a reason, and goes in the activity log.
  var SHIFT_ALERT_PAISE = 10000; // ₹100: a bigger cash difference shows as an alert to the owner
  function openAttendance(staffId) {
    var a = S.attendance || [];
    for (var i = a.length - 1; i >= 0; i--) if (a[i].staffId === staffId && !a[i].out) return a[i];
    return null;
  }
  function openShift() {
    var s = S.shifts || [];
    for (var i = s.length - 1; i >= 0; i--) if (!s[i].closedAt) return s[i];
    return null;
  }
  // Expected cash = opening cash + cash bills + cash credit repayments − cash expenses, all inside the shift.
  function shiftCash(sh, untilIso) {
    var from = sh.openedAt, to = untilIso || nowIso();
    var inWin = function (at) { return !!at && at >= from && at <= to; };
    var cash = 0;
    S.orders.forEach(function (o) {
      if (o.status !== 'billed' && o.status !== 'paid') return;
      (o.payments || []).forEach(function (p) { if (p.method === 'cash' && inWin(p.at)) cash += p.amountPaise; });
    });
    var repay = (S.ledger || []).filter(function (e) { return e.type === 'repayment' && e.method === 'cash' && inWin(e.at); }).reduce(function (s, e) { return s + e.amountPaise; }, 0);
    var exp = expCashOut(inWin);
    return { cash: cash, repay: repay, exp: exp, expected: sh.openingPaise + cash + repay - exp };
  }
  function diffWord(d) { return d === 0 ? 'matches exactly' : (d > 0 ? 'over by ' : 'short by ') + money(Math.abs(d)); }
  function hoursText(ms) { var m = Math.max(0, Math.round(ms / 60000)); return Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }
  function whenText(iso) { return tFmt.format(new Date(iso)) + (dayKeyOf(iso) !== todayKey() ? ', ' + fmtDate(iso) : ''); }
  function attLine(staffId) {
    var w = attDayWord(staffId, todayKey());
    return w === 'Not marked' ? 'Not marked today' : 'Today: ' + w.charAt(0).toLowerCase() + w.slice(1);
  }
  function attById(id) { var a = S.attendance || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function sumRow(k, v) { return '<div class="sumrow"><span>' + k + '</span><span>' + v + '</span></div>'; }

  // ----- shifts, weekly offs, holidays and pay rules (owner request 7 Dec 2026) -----
  var WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function shiftList() {
    if (!S.settings.shiftList) S.settings.shiftList = [{ id: 'sm', name: 'Morning', from: '09:00', to: '15:00' }, { id: 'se', name: 'Evening', from: '15:00', to: '23:00' }, { id: 'sf', name: 'Full day', from: '09:00', to: '21:00' }];
    return S.settings.shiftList;
  }
  function shiftById(id) { return shiftList().filter(function (x) { return x.id === id; })[0] || null; }
  function hm12(t) { var h = +t.slice(0, 2), m = t.slice(3, 5); return ((h % 12) || 12) + (m === '00' ? '' : ':' + m) + (h < 12 ? ' am' : ' pm'); }
  function shiftTimes(x) { return hm12(x.from) + ' to ' + hm12(x.to); }
  function shiftText(st) { var x = st.shiftId && shiftById(st.shiftId); return x ? x.name + ', ' + shiftTimes(x) : 'No fixed shift'; }
  function holidays() { return S.settings.holidays || (S.settings.holidays = []); }
  function holidayOn(day) { return holidays().filter(function (h) { return h.day === day; })[0] || null; }
  function weekdayOf(day) { return new Date(day + 'T12:00:00Z').getUTCDay(); }
  // A day off for this person: the shop's holiday or their weekly off. No marks are needed, and it is paid for monthly pay.
  function offDay(st, day) { var h = holidayOn(day); if (h) return 'Holiday: ' + h.name; if (st && st.weekOff !== '' && st.weekOff != null && weekdayOf(day) === +st.weekOff) return 'Weekly off'; return ''; }
  function payRules() {
    var r = S.settings.payRules || {};
    return { paidLeave: r.paidLeave != null ? r.paidLeave : 1, lateEvery: r.lateEvery != null ? r.lateEvery : 3, otRatePaise: r.otRatePaise || 0 };
  }
  function attMarkerOrOwner() { return staffMode() && !!UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager'); }

  SCREENS.roster = function () {
    setTop('surface');
    var top = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Shifts and holidays</h1></div>';
    if (!attMarkerOrOwner()) return '<div class="screen">' + banner() + top + '<div class="content"><p class="empty">Only the owner or a manager can change shifts.</p></div></div>';
    var own = isOwner(), r = payRules();
    var shifts = '<section class="card rs-card rs-shifts"><header class="rs-hd"><span class="rs-ic" aria-hidden="true">' + ic('clock', 18, 2.2) + '</span><h2 class="h2">Shift timings</h2><button type="button" class="btn btn-soft btn-sm" data-act="shiftEdit" data-arg="">' + ic('plus', 16, 2.4) + 'Add</button></header><div class="panel">' + shiftList().map(function (x) {
      var n = S.staff.filter(function (st) { return st.shiftId === x.id; }).length;
      return '<button class="li" data-act="shiftEdit" data-arg="' + x.id + '"><span class="aic info" aria-hidden="true">' + ic('clock', 20) + '</span><span class="grow"><span class="t1">' + esc(x.name) + '</span><span class="t2">' + shiftTimes(x) + ' · ' + plural(n, 'person', 'people') + '</span></span><span class="att-go" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span></button>';
    }).join('') + '</div></section>';
    // This week's roster: who works which shift each day, with weekly offs and holidays.
    var tk = todayKey(), wd = weekdayOf(tk), mon = shiftDay(tk, -((wd + 6) % 7)), days = [];
    for (var i = 0; i < 7; i++) days.push(shiftDay(mon, i));
    var ppl = attPeople();
    var grid = '<section class="card rs-card rs-week"><header class="rs-hd"><span class="rs-ic" aria-hidden="true">' + ic('calendar', 18, 2.2) + '</span><h2 class="h2">This week</h2><span class="rs-tip">Tap a name to set their shift and weekly off</span></header><div class="ros-wrap"><table class="ros"><thead><tr><th scope="col">Person</th>' + days.map(function (d) {
      var h = holidayOn(d); return '<th scope="col" class="' + (d === tk ? 'ros-today' : '') + '">' + WEEKDAY[weekdayOf(d)].slice(0, 3) + '<span>' + (+d.slice(8)) + '</span>' + (h ? '<em>' + esc(h.name) + '</em>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      ppl.map(function (st) {
        var x = st.shiftId && shiftById(st.shiftId);
        return '<tr><th scope="row"><button class="link" data-act="personEditFrom" data-arg="' + st.id + '">' + esc(st.name) + '</button><span>' + jobText(st) + '</span></th>' + days.map(function (d) {
          var off = offDay(st, d);
          return '<td class="' + (off ? 'ros-off' : x ? 'ros-on' : 'ros-none') + (d === tk ? ' ros-today' : '') + '">' + (off ? (off.indexOf('Holiday') === 0 ? 'Holiday' : 'Off') : x ? esc(x.name) : '—') + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div></section>';
    var hol = holidays().filter(function (h) { return h.day >= shiftDay(tk, -31); }).sort(function (a, b) { return a.day < b.day ? -1 : 1; });
    var hols = '<section class="card rs-card rs-hols"><header class="rs-hd"><span class="rs-ic" aria-hidden="true">' + ic('sun', 18, 2.2) + '</span><h2 class="h2">Shop holidays</h2><button type="button" class="btn btn-soft btn-sm" data-act="holidayAdd">' + ic('plus', 16, 2.4) + 'Add</button></header><div class="panel">' + (hol.length ? hol.map(function (h) {
      return '<div class="li"><span class="aic warn" aria-hidden="true">' + ic('calendar', 20) + '</span><span class="grow"><span class="t1">' + esc(h.name) + '</span><span class="t2">' + rpKeyDate(h.day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + '</span></span><button class="link danger" data-act="holidayRemove" data-arg="' + h.day + '" aria-label="Remove ' + esc(h.name) + '">Remove</button></div>';
    }).join('') : '<p class="empty">No holidays added. On a holiday nobody needs to be marked, and monthly pay is not cut.</p>') + '</div></section>';
    var rules = '<section class="card rs-card rs-rules"><header class="rs-hd"><span class="rs-ic" aria-hidden="true">' + ic('note', 18, 2.2) + '</span><h2 class="h2">Leave, late and overtime</h2></header>' +
      sumRow('Paid leave each month', attDaysText(r.paidLeave)) +
      sumRow('Late marks', r.lateEvery ? 'Every ' + r.lateEvery + ' late = half day cut' : 'No cut for late') +
      sumRow('Overtime pay', r.otRatePaise ? money(r.otRatePaise) + ' an hour' : 'Same as normal pay per hour') +
      (own ? '<button class="btn btn-outline block" data-act="payRulesEdit">' + ic('pencil', 20) + 'Change rules</button>' : '<p class="hint" style="margin:0">Only the owner can change these.</p>') + '</section>';
    // Arranged as cards (owner 19 Dec 2026): week table on top, then shifts, holidays and rules side by side.
    return '<div class="screen">' + banner() + top + '<div class="content rs-page">' + grid + shifts + hols + rules + '</div></div>';
  };
  ACT.personEditFrom = function (el) { if (!need('staff', 'Only an owner or manager can edit staff.')) return; openSheet('personEdit', { id: el.dataset.arg }); };
  ACT.shiftEdit = function (el) { if (!attMarkerOrOwner()) return; openSheet('shiftEdit', { id: el.dataset.arg || null }); };
  SHEETS.shiftEdit = function (a) {
    var x = a.id ? shiftById(a.id) : null;
    return { title: x ? 'Edit shift' : 'Add a shift', body: '<form class="form" data-submit="shiftEdit" novalidate>' +
      field('sh-name', 'Shift name', '<input class="input" id="sh-name" maxlength="20" autocomplete="off" value="' + esc(x ? x.name : '') + '" placeholder="For example: Morning">') +
      '<div class="bfd-row">' + field('sh-from', 'Starts', '<input class="input" id="sh-from" type="time" value="' + (x ? x.from : '09:00') + '">') + field('sh-to', 'Ends', '<input class="input" id="sh-to" type="time" value="' + (x ? x.to : '17:00') + '">') + '</div>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">' + (x ? 'Save' : 'Add shift') + '</button>' +
      (x ? '<button type="button" class="btn btn-soft block" data-act="shiftRemove" data-arg="' + x.id + '">Remove this shift</button>' : '') + '</form>' };
  };
  SUB.shiftEdit = function (form) {
    if (!attMarkerOrOwner()) return sheetErr('Only the owner or a manager can change shifts.');
    var a = UI.sheet.args, name = form.querySelector('#sh-name').value.trim().slice(0, 20), f = form.querySelector('#sh-from').value, t = form.querySelector('#sh-to').value;
    if (!name) return sheetErr('Give the shift a name.');
    if (!/^\d\d:\d\d$/.test(f) || !/^\d\d:\d\d$/.test(t)) return sheetErr('Choose when the shift starts and ends.');
    if (f === t) return sheetErr('The start and end can’t be the same.');
    if (shiftList().some(function (x) { return x.name.toLowerCase() === name.toLowerCase() && x.id !== a.id; })) return sheetErr('Another shift has that name.');
    var x = a.id ? shiftById(a.id) : null;
    if (x) { x.name = name; x.from = f; x.to = t; } else shiftList().push({ id: uid(), name: name, from: f, to: t });
    persist([kvOp('settings'), auditOp(x ? 'Shift changed' : 'Shift added', name + ', ' + hm12(f) + ' to ' + hm12(t))]);
    closeSheet(true); render(); toast(x ? 'Saved.' : name + ' shift added.');
  };
  ACT.shiftRemove = function (el) {
    if (!attMarkerOrOwner()) return;
    var x = shiftById(el.dataset.arg); if (!x) return;
    S.settings.shiftList = shiftList().filter(function (y) { return y !== x; });
    S.staff.forEach(function (st) { if (st.shiftId === x.id) st.shiftId = ''; });
    persist([kvOp('settings'), kvOp('staff'), auditOp('Shift removed', x.name)]);
    closeSheet(true); render(); toast(x.name + ' shift removed.');
  };
  ACT.holidayAdd = function () { if (!attMarkerOrOwner()) return; openSheet('holidayAdd', {}); };
  SHEETS.holidayAdd = function () {
    return { title: 'Add a holiday', body: '<form class="form" data-submit="holidayAdd" novalidate>' +
      field('ho-name', 'Name', '<input class="input" id="ho-name" maxlength="30" autocomplete="off" placeholder="For example: Diwali">') +
      field('ho-day', 'Day', '<input class="input" id="ho-day" type="date" value="' + todayKey() + '">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Add holiday</button></form>' };
  };
  SUB.holidayAdd = function (form) {
    if (!attMarkerOrOwner()) return sheetErr('Only the owner or a manager can add holidays.');
    var name = form.querySelector('#ho-name').value.trim().slice(0, 30), d = form.querySelector('#ho-day').value;
    if (!name) return sheetErr('Type the holiday’s name.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return sheetErr('Choose the day.');
    if (holidayOn(d)) return sheetErr('That day is already a holiday.');
    if (S.staff.some(function (st) { return slipFor(st.id, d.slice(0, 7)); })) return sheetErr('Salaries for ' + monthName(d.slice(0, 7)) + ' are already paid, so that month is locked.');
    holidays().push({ day: d, name: name });
    persist([kvOp('settings'), auditOp('Holiday added', name + ', ' + keyLabel(d, true))]);
    closeSheet(true); render(); toast(name + ' added.');
  };
  ACT.holidayRemove = function (el) {
    if (!attMarkerOrOwner()) return;
    var h = holidayOn(el.dataset.arg); if (!h) return;
    if (S.staff.some(function (st) { return slipFor(st.id, h.day.slice(0, 7)); })) return toast('Salaries for that month are paid, so it is locked.');
    S.settings.holidays = holidays().filter(function (x) { return x !== h; });
    persist([kvOp('settings'), auditOp('Holiday removed', h.name + ', ' + keyLabel(h.day, true))]);
    render(); toast(h.name + ' removed.');
  };
  ACT.payRulesEdit = function () { if (!isOwner()) return toast('Only the owner can change pay rules.'); openSheet('payRules', {}); };
  SHEETS.payRules = function () {
    var r = payRules();
    return { title: 'Leave, late and overtime', body: '<form class="form" data-submit="payRules" novalidate>' +
      field('pr-leave', 'Paid leave days each month', '<input class="input" id="pr-leave" inputmode="decimal" autocomplete="off" value="' + r.paidLeave + '">', 'Leave above this is cut from pay. Use 0 for no paid leave.') +
      field('pr-late', 'Half day cut after how many late marks', '<input class="input" id="pr-late" inputmode="numeric" autocomplete="off" value="' + r.lateEvery + '">', 'For example 3: every 3 late marks in a month cut half a day. Use 0 for no cut.') +
      field('pr-ot', 'Overtime pay per hour (optional)', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="pr-ot" inputmode="decimal" autocomplete="off" value="' + (r.otRatePaise ? E.paiseToDecimal(r.otRatePaise) : '') + '"></div>', 'Leave empty to pay overtime at their normal rate (a day’s pay ÷ 8 hours).') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save rules</button></form>' };
  };
  SUB.payRules = function (form) {
    if (!isOwner()) return sheetErr('Only the owner can change pay rules.');
    var lv = form.querySelector('#pr-leave').value.trim(), lt = form.querySelector('#pr-late').value.trim(), ot = form.querySelector('#pr-ot').value.trim();
    if (!/^\d{1,2}(\.5)?$/.test(lv) || +lv > 31) return sheetErr('Type paid leave days like 1, 1.5 or 2.');
    if (!/^\d{1,2}$/.test(lt)) return sheetErr('Type a number of late marks, like 3, or 0.');
    var otP = ot === '' ? 0 : E.parseRupees(ot); if (otP == null) return sheetErr('Type overtime pay like 60 or 75.50.');
    S.settings.payRules = { paidLeave: +lv, lateEvery: +lt, otRatePaise: otP };
    persist([kvOp('settings'), auditOp('Pay rules changed', 'Paid leave ' + lv + ' days, half day cut every ' + lt + ' late, overtime ' + (otP ? money(otP) + '/hour' : 'normal rate'))]);
    closeSheet(true); render(); toast('Rules saved.');
  };

  // ----- attendance register (owner request 7 Dec 2026) -----
  // Only the owner and managers mark attendance, every day, for the morning and the afternoon: Present, Absent or
  // Leave, with a Late mark and overtime hours when needed. A manager's own attendance is marked by the owner.
  // Weekly offs and shop holidays need no marks. Changing a mark on an earlier day needs a reason and goes in the
  // activity log; every change is also kept on the mark. Salaries come only from these marks: a month must be fully
  // marked before its salary is paid, and a paid month is locked.
  // Three rounds a day from 18 Dec 2026 (owner request): Morning, Afternoon, Evening. Days before the change keep their
  // two rounds, so old salaries do not move. Each round is an equal share of the day.
  var ATT_SES = [['am', 'Morning'], ['pm', 'Afternoon'], ['ev', 'Evening']];
  var ATT_ST = { p: 'Present', a: 'Absent', l: 'Leave' };
  function att3From() {
    var f = S.settings && S.settings.att3From;
    if (!f && S.settings) { f = S.settings.att3From = todayKey(); try { persist([kvOp('settings')]); } catch (e) {} }
    return f || todayKey();
  }
  function attSesFor(day) { return day >= att3From() ? ['am', 'pm', 'ev'] : ['am', 'pm']; }
  function attSesWord(s) { return s === 'am' ? 'Morning' : s === 'pm' ? 'Afternoon' : 'Evening'; }
  // Owner, manager and cashier mark attendance (a cashier cannot mark a manager); see attCanMark.
  function attMarker() { return staffMode() && !!UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager' || UI.user.role === 'cashier'); }
  // People still to be marked for today's morning or afternoon (none on their day off).
  function attTodayOpen() { var tk = todayKey(); return attPeople().filter(function (st) { return (!UI.user || st.id !== UI.user.id) && !offDay(st, tk) && attSesFor(tk).some(function (s) { return !attMark(st.id, tk, s); }); }).length; }
  function attPeople() { return (S.staff || []).filter(function (x) { return x.role !== 'owner'; }); }
  function attMark(staffId, day, s) { var a = S.attMarks || []; for (var i = 0; i < a.length; i++) if (a[i].staffId === staffId && a[i].day === day && a[i].s === s) return a[i]; return null; }
  function attDayWord(staffId, day) {
    var ses = attSesFor(day), ms = ses.map(function (x) { return attMark(staffId, day, x); }), st = staffById(staffId), off = offDay(st, day);
    var late = ms[0] && ms[0].late ? ', late' : '', got = ms.filter(Boolean);
    if (!got.length) return off || 'Not marked';
    if (got.length === ses.length && got.every(function (m) { return m.st === got[0].st; })) return (got[0].st === 'p' ? 'Full day' : got[0].st === 'a' ? 'Absent' : 'On leave') + late + (off ? ' (' + off.toLowerCase() + ')' : '');
    return ses.map(function (x, i) { return attSesWord(x) + ' ' + (ms[i] ? ATT_ST[ms[i].st].toLowerCase() : 'not marked'); }).join(', ') + late;
  }
  // One month for one person: present / absent / leave days (a session is half a day), late marks, overtime,
  // days off (weekly off or holiday), extra days worked on a day off, and sessions still to mark.
  function attMonth(staffId, ym) {
    var st = staffById(staffId), first = ym + '-01', last = ym + '-' + String(daysIn(ym)).padStart(2, '0'), tk = todayKey();
    var from = first, to = last < tk ? last : tk, preJoin = 0;
    if (st && st.joinedOn && st.joinedOn > first) { from = st.joinedOn; preJoin = Math.min(daysIn(ym), Math.round((Date.parse(st.joinedOn + 'T12:00:00Z') - Date.parse(first + 'T12:00:00Z')) / 864e5)); }
    var r = { present: 0, absent: 0, leave: 0, late: 0, otMin: 0, offDays: 0, extra: 0, unmarked: 0, firstUnmarked: null, preJoin: preJoin };
    for (var d = from; d <= to; d = shiftDay(d, 1)) {
      var off = offDay(st, d), worked = 0;
      var sesD = attSesFor(d), w = 1 / sesD.length;
      sesD.forEach(function (x) {
        var m = attMark(staffId, d, x);
        if (!m) { if (!off) { r.unmarked++; if (!r.firstUnmarked) r.firstUnmarked = d; } return; }
        if (m.st === 'p') { if (off) worked++; else r.present += w; if (m.late) r.late++; }
        else if (m.st === 'a') { if (!off) r.absent += w; }
        else if (!off) r.leave += w;
      });
      var o = attMark(staffId, d, 'ot'); if (o) r.otMin += o.min || 0;
      if (off) { r.offDays++; r.extra += worked * w; }
    }
    return r;
  }
  function attDaysText(n) { n = Math.round(n * 100) / 100; var t = n % 1 ? (Math.abs(n * 2 - Math.round(n * 2)) < 0.01 ? n.toFixed(1) : n.toFixed(2)) : String(n); return t + (n === 1 ? ' day' : ' days'); }
  function attLocked(staffId, day) { return !!slipFor(staffId, day.slice(0, 7)); }
  // Managers mark today only; earlier days are marked or changed by the owner (owner request 7 Dec 2026).
  function attMinDay() { return isOwner() ? monthShift(monthKey(), -1) + '-01' : todayKey(); }
  function attDayOk(day) { if (day >= todayKey() || isOwner()) return true; toast('Only the owner can mark or change earlier days. Ask the owner.'); return false; }
  // Save one change. kind: 'st' (status), 'late' (true/false) or 'ot' (minutes). Changes to an existing mark are logged.
  function attSet(st, day, s, kind, val, why) {
    var by = UI.user ? UI.user.name : '', at = nowIso(), ops = [kvOp('attMarks')];
    var sk = kind === 'ot' ? 'ot' : s, m = attMark(st.id, day, sk);
    var W = function (k, v) { return k === 'st' ? ATT_ST[v] : k === 'late' ? (v ? 'late' : 'on time') : hoursText((v || 0) * 60000); };
    var cur = !m ? null : kind === 'st' ? m.st : kind === 'late' ? !!m.late : (m.min || 0);
    if (m && cur === val) return false;
    if (!m) {
      m = { id: uid(), staffId: st.id, name: st.name, day: day, s: sk, st: kind === 'st' ? val : 'p', by: by, at: at, log: [] };
      if (kind === 'late') m.late = val; if (kind === 'ot') m.min = val;
      S.attMarks.push(m);
    } else {
      m.log = (m.log || []).concat([{ kind: kind, from: cur, to: val, by: by, at: at, why: why || '' }]);
      ops.push(auditOp('Attendance changed', st.name + ', ' + keyLabel(day) + (kind === 'ot' ? ' overtime' : ' ' + attSesWord(s).toLowerCase()) + ': ' + W(kind, cur) + ' → ' + W(kind, val) + (why ? '. Reason: ' + why : '')));
      if (kind === 'st') { m.st = val; if (val !== 'p') m.late = false; } else if (kind === 'late') m.late = val; else m.min = val;
      m.by = by; m.at = at;
    }
    persist(ops);
    return true;
  }
  function attRegister() {
    var tk = todayKey(), day = UI.attDay || tk, minD = attMinDay();
    if (day > tk) day = tk; if (day < minD) day = minD; UI.attDay = day;
    var ppl = attPeople();
    if (!ppl.length) return '<div class="card"><h2 class="h2" style="margin:0">Add your team first</h2><p class="t2" style="margin:0">Attendance is marked for each person on your team, with or without an app login.</p>' +
      (can('staff') ? '<button class="btn btn-primary block" data-act="goto" data-arg="staff">' + ic('userplus', 20) + 'Add staff</button>' : '') + '</div>';
    var hol = holidayOn(day);
    var due = ppl.filter(function (st) { return !offDay(st, day); });
    var cnt = function (s) { return due.filter(function (st) { var m = attMark(st.id, day, s); return m && m.st === 'p'; }).length; };
    var open = function (s) { return due.filter(function (st) { return st.id !== UI.user.id && !attLocked(st.id, day) && !attMark(st.id, day, s); }).length; };
    var dayName = day === tk ? 'Today' : day === shiftDay(tk, -1) ? 'Yesterday' : rpKeyDate(day, { weekday: 'long' });
    var nav = '<div class="att-nav"><button type="button" class="att-nb" data-act="attDay" data-arg="-1" aria-label="Previous day"' + (day <= minD ? ' disabled' : '') + '>' + ic('back', 20, 2.4) + '</button>' +
      '<div class="att-dt"><b>' + dayName + '</b><span>' + rpKeyDate(day, { day: 'numeric', month: 'long', year: 'numeric' }) + '</span></div>' +
      '<button type="button" class="att-nb" data-act="attDay" data-arg="1" aria-label="Next day"' + (day >= tk ? ' disabled' : '') + '><span class="att-flip">' + ic('back', 20, 2.4) + '</span></button></div>' +
      (day !== tk ? '<button type="button" class="link att-today" data-act="attDay" data-arg="today">Back to today</button>' : '');
    var sum = hol ? '<p class="att-hol">' + ic('calendar', 18, 2.2) + '<span><b>' + esc(hol.name) + '</b> is a shop holiday. Nobody needs to be marked. Mark anyone who worked and it counts as an extra day.</span></p>' :
      '<div class="att-sum">' + attSesFor(day).map(function (x) { var sv = attSaved(day, x), lockR = sv && !isOwner();
        return '<div class="att-sc' + (sv ? ' att-saved' : '') + '"><span>' + attSesWord(x) + '</span><b>' + cnt(x) + ' of ' + due.length + '</b><em>present</em>' +
        (open(x) && !lockR ? '<button type="button" class="att-all" data-act="attAll" data-arg="' + x + '">' + ic('check', 16, 2.6) + 'All present</button>' : '') +
        (sv ? '<span class="att-svd">' + ic('check', 14, 2.6) + 'Saved by ' + esc(sv.by) + ', ' + fmtTime(sv.at) + '</span>'
          : '<button type="button" class="att-save" data-act="attSave" data-arg="' + day + '|' + x + '">Save ' + attSesWord(x).toLowerCase() + '</button>') + '</div>'; }).join('') + '</div>';
    // Simple rows (owner request 7 Dec 2026): one big button for the morning and one for the afternoon.
    // Tap to change: Not marked → Present → Absent → Leave → Present. Late and overtime sit behind "More".
    var rows = ppl.map(function (st) {
      var self = st.id === UI.user.id, locked = attLocked(st.id, day), off = offDay(st, day), noRole = !attCanMark(st), dis = (self || locked || noRole) ? ' disabled' : '';
      var tap = function (s) {
        var dis = (self || locked || noRole || (attSaved(day, s) && !isOwner())) ? ' disabled' : '';
        var m = attMark(st.id, day, s), v = m ? m.st : 'u', word = m ? ATT_ST[m.st] : (off ? 'Off' : 'Not marked');
        var icn = v === 'p' ? 'check' : v === 'a' ? 'x' : v === 'l' ? 'calendar' : 'minus';
        return '<button type="button" class="att-t att-t' + v + '" data-act="attTap" data-arg="' + st.id + '|' + day + '|' + s + '" aria-label="' + esc(st.name) + ', ' + attSesWord(s) + ': ' + word + '. Tap to change."' + dis + '>' +
          '<span class="att-tn">' + attSesWord(s) + '</span><span class="att-tv">' + ic(icn, 18, 2.6) + word + (m && m.late ? ' · late' : '') + '</span></button>';
      };
      var ot = attMark(st.id, day, 'ot'), otMin = ot ? ot.min || 0 : 0;
      return '<div class="att-row' + (off && !hol ? ' att-isoff' : '') + '"><div class="att-who"><span class="att-av" aria-hidden="true">' + esc(initials(st.name)) + '</span><span class="att-nm"><b>' + esc(st.name) + '</b><em>' + jobText(st) + (off ? ' · ' + esc(off) : st.shiftId ? ' · ' + esc(shiftText(st)) : '') + '</em>' +
        (otMin ? '<em class="att-dw">Overtime ' + hoursText(otMin * 60000) + '</em>' : '') + '</span>' +
        '<button type="button" class="att-more" data-act="attMore" data-arg="' + st.id + '|' + day + '" aria-label="More for ' + esc(st.name) + ': late, overtime"' + dis + '>More</button></div>' +
        '<div class="att-ss att-ss' + attSesFor(day).length + '">' + attSesFor(day).map(tap).join('') + '</div>' +
        (self ? '<p class="att-note">Your own attendance is marked by the owner.</p>' : noRole ? '<p class="att-note">A manager’s attendance is marked by the owner.</p>' : locked ? '<p class="att-note">' + monthName(day.slice(0, 7)) + ' salary is paid, so this month is locked.</p>' : '') + '</div>';
    }).join('');
    // Catch up (owner request 7 Dec 2026): earlier days of this month that are still not marked.
    var gap = [], from = isOwner() ? monthKey() + '-01' : tk;
    for (var d0 = from; d0 < tk; d0 = shiftDay(d0, 1)) if (ppl.some(function (st) { return st.id !== UI.user.id && !attLocked(st.id, d0) && !offDay(st, d0) && (!st.joinedOn || st.joinedOn <= d0) && attSesFor(d0).some(function (x) { return !attMark(st.id, d0, x); }); })) gap.push(d0);
    var catchUp = gap.length ? '<div class="att-catch"><div><b>' + plural(gap.length, 'earlier day is', 'earlier days are') + ' not marked</b><span>' + (gap.length === 1 ? keyLabel(gap[0]) : keyLabel(gap[0]) + ' to ' + keyLabel(gap[gap.length - 1])) + '</span></div>' +
      '<div class="att-cb"><button type="button" class="btn btn-primary" data-act="attFill">' + ic('check', 18, 2.4) + 'Mark all present</button><button type="button" class="btn btn-soft" data-act="attGoGap" data-arg="' + gap[0] + '">Go day by day</button></div></div>' : '';
    var ym = day.slice(0, 7);
    var month = '<h2 class="h2">' + monthName(ym) + '</h2><div class="panel">' + ppl.map(function (st) {
      var am = attMonth(st.id, ym);
      return '<button class="li" data-act="personOpen" data-arg="' + st.id + '"><span class="grow"><span class="t1">' + esc(st.name) + '</span><span class="t2">' + attDaysText(am.present) + ' present · ' + attDaysText(am.absent) + ' absent' + (am.leave ? ' · ' + attDaysText(am.leave) + ' leave' : '') + (am.late ? ' · ' + am.late + ' late' : '') + (am.otMin ? ' · overtime ' + hoursText(am.otMin * 60000) : '') +
        (am.unmarked ? ' · <b class="att-miss">' + am.unmarked + ' not marked</b>' : '') + '</span></span><span class="att-go" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span></button>';
    }).join('') + '</div>';
    return '<div class="card att-card"><div class="att-hd"><h2 class="h2" style="margin:0">Mark attendance</h2><button type="button" class="link" data-act="goto" data-arg="roster">Shifts and holidays</button></div>' + catchUp + nav + sum + '<div class="att-list">' + rows + '</div>' +
      '<p class="hint" style="margin:0">Tap a round to mark Present, Absent or Leave, then Save. ' + (isOwner() ? 'You can change saved rounds.' : 'Once saved, only the owner can change it.') + '</p></div>' + month;
  }
  // What a person (not the owner) sees: their own marks, read only.
  function attMine() {
    var me = UI.user, ym = monthKey(), am = attMonth(me.id, ym), tk = todayKey(), days = [], st = staffById(me.id);
    for (var i = 0, d = tk; i < 10 && d >= ym + '-01'; i++, d = shiftDay(d, -1)) days.push(d);
    var chip = function (d, s) { var m = attMark(me.id, d, s); return '<span class="att-chip ' + (m ? 'att-' + m.st : 'att-u') + '">' + attSesWord(s) + ': ' + (m ? ATT_ST[m.st] + (m.late ? ', late' : '') : 'Not marked') + '</span>'; };
    return '<div class="card"><span class="t2">' + esc(me.name) + ' · ' + ROLE_LABEL[me.role] + (st ? ' · ' + esc(shiftText(st)) : '') + '</span><h2 class="h2" style="margin:0">Your attendance, ' + monthName(ym) + '</h2>' +
      sumRow('Present', attDaysText(am.present)) + sumRow('Absent', attDaysText(am.absent)) + (am.leave ? sumRow('Leave', attDaysText(am.leave)) : '') + (am.late ? sumRow('Late', String(am.late)) : '') + (am.otMin ? sumRow('Overtime', hoursText(am.otMin * 60000)) : '') +
      (am.unmarked ? sumRow('Not marked yet', am.unmarked + (am.unmarked === 1 ? ' session' : ' sessions')) : '') +
      '<p class="hint" style="margin:0">The ' + (me.role === 'manager' ? 'owner' : 'owner or manager') + ' marks attendance every morning and afternoon. Ask them if something is wrong.</p></div>' +
      '<h2 class="h2">Last days</h2><div class="panel">' + days.map(function (d) { var off = st && offDay(st, d); return '<div class="li att-mine"><span class="grow"><span class="t1">' + (d === tk ? 'Today' : rpKeyDate(d, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span><span class="att-chips">' + (off && !attMark(me.id, d, 'am') && !attMark(me.id, d, 'pm') ? '<span class="att-chip att-u">' + esc(off) + '</span>' : attSesFor(d).map(function (x) { return chip(d, x); }).join('')) + '</span></span></div>'; }).join('') + '</div>';
  }

  SCREENS.attendance = function () {
    setTop('surface');
    var top = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Attendance and shifts</h1></div>';
    if (!staffMode() || !UI.user) {
      return '<div class="screen">' + banner() + top + '<div class="content"><div class="card"><h2 class="h2" style="margin:0">Add your team first</h2>' +
        '<p class="t2" style="margin:0">Attendance is kept for each person. Add yourself and your staff with a PIN. Then the owner or a manager marks attendance each morning and afternoon.</p>' +
        (can('staff') ? '<button class="btn btn-primary block" data-act="goto" data-arg="staff">' + ic('userplus', 20) + 'Add staff</button>' : '') + '</div></div></div>';
    }
    var me = UI.user;
    var myCard = me.role === 'owner' ? '' : attMine();
    var regCard = attMarker() ? attRegister() : '';

    var shiftCard = '';
    if (can('collect')) {
      var sh = openShift();
      if (sh) {
        var c = shiftCash(sh), canClose = sh.staffId === me.id || can('staff');
        var counted = UI.shiftCounted;
        shiftCard = '<div class="card"><h2 class="h2" style="margin:0">Shift open</h2><span class="t2">Opened by ' + esc(sh.name) + ' at ' + whenText(sh.openedAt) + '</span>' +
          sumRow('Cash when opened', money(sh.openingPaise)) + sumRow('Cash bills', money(c.cash)) + sumRow('Cash from credit repayments', money(c.repay)) +
          sumRow('Cash expenses', '− ' + money(c.exp)) + sumRow('<b>Expected in the drawer</b>', '<b>' + money(c.expected) + '</b>') +
          (canClose
            ? field('shift-counted', 'Cash you counted now', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="shift-counted" data-in="shiftCounted" inputmode="decimal" autocomplete="off" value="' + (counted != null ? E.paiseToDecimal(counted) : '') + '"></div>') +
              '<p class="t1" id="shift-diff" style="margin:0;font-size:17px" aria-live="polite">' + (counted == null ? 'Type the cash you counted to see if it matches.' : 'Cash ' + diffWord(counted - c.expected) + '.') + '</p>' +
              field('shift-note', 'Note (optional)', '<input class="input" id="shift-note" data-in="shiftNote" maxlength="120" autocomplete="off" value="' + esc(UI.shiftNote || '') + '" placeholder="For example: ₹50 given as change from my pocket">') +
              '<button class="btn btn-primary block" data-act="shiftClose">' + ic('moon', 20) + 'Close shift</button>'
            : '<p class="hint" style="margin:0">Only ' + esc(sh.name) + ', a manager or the owner can close this shift.</p>') +
          '</div>';
      } else {
        shiftCard = '<div class="card"><h2 class="h2" style="margin:0">No shift open</h2><span class="t2">Count the cash in the drawer, then open a shift. KIRO works out what should be there at the end.</span>' +
          field('shift-opening', 'Cash in the drawer now', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="shift-opening" data-in="shiftOpening" inputmode="decimal" autocomplete="off" placeholder="0" value="' + (UI.shiftOpening != null ? E.paiseToDecimal(UI.shiftOpening) : '') + '"></div>') +
          '<button class="btn btn-primary block" data-act="shiftOpen">' + ic('plus', 20, 2.2) + 'Open shift</button></div>';
      }
    }
    var histCard = '';
    if (can('staff')) {
      var closed = (S.shifts || []).filter(function (s) { return s.closedAt; }).slice(-10).reverse();
      if (closed.length) {
        histCard = '<h2 class="h2">Recent shifts</h2><div class="panel">' + closed.map(function (s) {
          var bad = Math.abs(s.diffPaise) > SHIFT_ALERT_PAISE;
          return '<div class="li"><span class="aic ' + (s.diffPaise === 0 ? 'good' : (bad ? 'bad' : 'warn')) + '" aria-hidden="true">' + ic('clock', 22) + '</span><span class="grow"><span class="t1">' + esc(s.name) + ' · ' + fmtDate(s.openedAt) + '</span>' +
            '<span class="t2">' + tFmt.format(new Date(s.openedAt)) + ' to ' + tFmt.format(new Date(s.closedAt)) + ' · expected ' + money(s.expectedPaise) + ', counted ' + money(s.countedPaise) + ' · ' + diffWord(s.diffPaise) + (s.note ? ' · ' + esc(s.note) : '') + '</span></span></div>';
        }).join('') + '</div>';
      }
    }
    var mySlips = (S.salaries || []).filter(function (s) { return s.staffId === me.id; }).slice(-6).reverse();
    var slipCard = mySlips.length ? '<h2 class="h2">My salary slips</h2><div class="panel">' + mySlips.map(slipRow).join('') + '</div>' : '';
    return '<div class="screen">' + banner() + top + '<div class="content">' + regCard + myCard + shiftCard + histCard + slipCard + '</div></div>';
  };
  ACT.collectCancel = function () {
    var o = curOrder(); if (!o) return;
    var run = function (approved) {
      if (o.invoiceNo && o.status === 'billed') ACT.voidAsk({ dataset: { arg: o.id } }, approved);
      else ACT.cancelOrderAsk(null, approved);
    };
    if (can('void')) return run(false);
    if (!S.settings.pin.hash) return toast('Ask a manager or the owner to cancel this bill. No Manager PIN is set yet.');
    askPin('Manager approval: cancel this bill').then(function (ok) { if (ok) run(true); });
  };
  ACT.ciMinus = function (el) {
    var o = curOrder(); if (!o || o.status !== 'open') return toast('This bill is printed. Cancel the whole bill instead.');
    ACT.lineMinus(el);
  };
  SHEETS.review = sheetReview;
  SHEETS.voice = sheetVoice;
  SHEETS.openItem = sheetOpenItem;
  SHEETS.openItemEdit = sheetOpenItemEdit;
  ACT.reviewGo = function (el) { var a = el.dataset.arg; if (['kotSave', 'savePrint', 'toCollect'].indexOf(a) < 0) return; closeSheet(true); ACT[a](el); };
  ACT.reviewToggle = function () {
    if (!isOwner()) return toast('Only the owner can change this.');
    S.settings.reviewFirst = !reviewOn() ? true : false;
    persist([kvOp('settings'), auditOp('Setting changed', 'Check order before KOT ' + (reviewOn() ? 'on' : 'off'))]);
    render(); toast('View bill before KOT is ' + (reviewOn() ? 'on' : 'off') + '.');
  };
  ACT.voiceStart = function () { if (!curOrder()) return; openSheet('voice', {}); if (voiceRec()) setTimeout(function () { ACT.voiceListen(); }, 50); };
  ACT.voiceListen = function () {
    var R = voiceRec(), st = UI.sheet && UI.sheet.state; if (!R || !st) return;
    if (st.listening && st.rec) { try { st.rec.stop(); } catch (e) {} return; }
    var rec = new R(), lang = (S.settings && S.settings.lang) || 'en';
    rec.lang = lang === 'hi' ? 'hi-IN' : lang === 'te' ? 'te-IN' : 'en-IN'; rec.interimResults = false; rec.maxAlternatives = 1;
    rec.onresult = function (e) { var txt = e.results[0][0].transcript; st.text = txt; st.res = voiceParse(txt); };
    rec.onerror = function (e) { st.listening = false; st.err = e.error; if (UI.sheet && UI.sheet.name === 'voice') { renderSheet(); sheetErr(e.error === 'not-allowed' ? 'The microphone is blocked here. Type the order instead.' : 'Didn’t catch that. Try again or type it.'); } };
    rec.onend = function () { st.listening = false; st.rec = null; if (UI.sheet && UI.sheet.name === 'voice') renderSheet(); };
    try { rec.start(); st.listening = true; st.rec = rec; renderSheet(); } catch (e) { st.listening = false; sheetErr('The microphone could not start. Type the order instead.'); }
  };
  INP.voiceText = function (el) { UI.sheet.state.text = el.value; };
  ACT.voiceRead = function () { var st = UI.sheet.state, el = document.getElementById('vc-text'); st.text = el ? el.value : st.text; st.res = voiceParse(st.text); renderSheet(); };
  ACT.voiceQty = function (el) { var st = UI.sheet.state, p = el.dataset.arg.split('|'), x = st.res && st.res.found[+p[0]]; if (!x) return; x.qty += +p[1]; if (x.qty < 1) st.res.found.splice(+p[0], 1); renderSheet(); };
  ACT.voiceAdd = function () {
    var st = UI.sheet.state, o = curOrder(), n = 0; if (!o || !st.res) return;
    st.res.found.forEach(function (x) { var it = itemById(x.itemId); if (!it || it.soldBy === 'weight' || !it.inStock) return; addLine(o, it, { qty: x.qty, variant: it.variants.length ? it.variants[0] : null }); n += x.qty; });
    closeSheet(true); render(); toast(n + (n === 1 ? ' dish' : ' dishes') + ' added. Check the bill.');
  };
  ACT.openItemSheet = function () { if (!curOrder()) return; openSheet('openItem', {}); };
  ACT.openItemPick = function (el) { UI.sheet.state.pick = el.dataset.arg; renderSheet(); };
  ACT.openItemBack = function () { UI.sheet.state.pick = null; renderSheet(); };
  SUB.openItem = function (form) {
    var o = curOrder(), st = UI.sheet.state, x = openItems().filter(function (y) { return y.id === st.pick; })[0];
    if (!o || !x) return sheetErr('Choose an item from the list.');
    var price = E.parseRupees(form.querySelector('#oi-price').value.trim()), qn = form.querySelector('#oi-qty').value.trim();
    if (price == null || price <= 0) return sheetErr('Type the price, like 15 or 20.50.');
    if (price > 1000000) return sheetErr('That price looks too high.');
    if (!/^\d{1,2}$/.test(qn) || +qn < 1) return sheetErr('Type how many, from 1 to 99.');
    var pseudo = { id: 'open:' + x.id, name: x.name, pricePaise: price, taxRateId: x.taxRateId || (S.taxRates[0] && S.taxRates[0].id), foodType: '', soldBy: 'unit', variants: [], addons: [] };
    addLine(o, pseudo, { qty: +qn, note: form.querySelector('#oi-note').value.slice(0, 60) });
    var l = o.lines[o.lines.length - 1]; l.open = true;
    saveOrder(o, [auditOp('Open item added', qn + ' x ' + x.name + ' at ' + money(price) + ', ' + whereOf(o), o)]);
    closeSheet(true); render(); toast(x.name + ' added.');
  };
  ACT.openItemEdit = function (el) { if (!need('menu', 'Only the owner or a manager can change open items.')) return; openSheet('openItemEdit', { id: el.dataset.arg || null }); };
  SUB.openItemEdit = function (form) {
    if (!can('menu')) return sheetErr('Only the owner or a manager can change open items.');
    var a = UI.sheet.args, name = form.querySelector('#oe-name').value.trim().slice(0, 30), pv = form.querySelector('#oe-price').value.trim();
    if (!name) return sheetErr('Type a name.');
    var price = pv === '' ? 0 : E.parseRupees(pv); if (price == null) return sheetErr('Type a price like 15, or leave it empty.');
    var list = S.settings.openItems = openItems().slice();
    if (list.some(function (y) { return y.name.toLowerCase() === name.toLowerCase() && y.id !== a.id; })) return sheetErr('That name is already on the list.');
    var x = a.id ? list.filter(function (y) { return y.id === a.id; })[0] : null;
    if (x) { x.name = name; x.pricePaise = price; } else list.push({ id: uid(), name: name, pricePaise: price });
    persist([kvOp('settings'), auditOp(x ? 'Open item changed' : 'Open item added to list', name + (price ? ', usually ' + money(price) : ''))]);
    closeSheet(true); render(); toast(name + (x ? ' saved.' : ' added.'));
  };
  ACT.openItemRemove = function (el) {
    if (!need('menu', 'Only the owner or a manager can change open items.')) return;
    var x = openItems().filter(function (y) { return y.id === el.dataset.arg; })[0]; if (!x) return;
    S.settings.openItems = openItems().filter(function (y) { return y !== x; });
    persist([kvOp('settings'), auditOp('Open item removed from list', x.name)]);
    render(); toast(x.name + ' removed.');
  };
  ACT.appRefresh = function () { refreshData(true); };
  ACT.ordTab = function (el) { UI.ordTab = el.dataset.arg; render(); };
  SUB.rptCommission = function (form) {
    if (!need('settings', 'Only the owner or a manager can change this.')) return;
    var o = {}, bad = '';
    deliveryAppIds().forEach(function (k) { var el = form.querySelector('#com-' + k); if (!el) return; var v = el.value.trim(); if (!v) return; var n = Number(v); if (!(n >= 0 && n <= 60)) bad = 'Type a % between 0 and 60.'; else o[k] = Math.round(n * 100); });
    if (bad) { var e = document.getElementById('com-err'); if (e) e.textContent = bad; return; }
    S.settings.appCommission = o;
    persist([kvOp('settings'), auditOp('App commission changed', deliveryAppIds().map(function (k) { return appName(k) + ' ' + (o[k] != null ? o[k] / 100 + '%' : 'not set'); }).join(', '))]);
    render(); toast('Commission saved.');
  };
  ACT.rlMode = function (el) { UI.rlMode = el.dataset.arg; S.settings.rlMode = UI.rlMode; persist([kvOp('settings')]); render(); };
  ACT.rptOpen = function (el) { UI.rptId = el.dataset.arg; var r = RPT.find(function (x) { return x.id === UI.rptId; }); if (r) UI.rlOpen = r.cat; go('rpt'); };
  ACT.rptCsv = function () {
    if (!need('reports', 'Only an owner or manager can download reports.')) return;
    var r = rptList().find(function (x) { return x.id === UI.rptId; }); if (!r) return;
    var out = rptRun(r);
    var q = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var cell = function (v, k) { return (k === 'm' || k === '*') && typeof v === 'number' ? E.paiseToDecimal(v) : v; };
    var kindOf = function (ci, ri) { var k = out.cols[ci][1]; return k === '*' ? (out.kinds ? out.kinds[ri] : '') : k; };
    var lines = [q(S.settings.shop && S.settings.shop.name || 'KIRO') + ',' + q(r.name) + ',' + q(out.periodName)];
    lines.push(out.cols.map(function (c) { return q(c[0] + (c[1] === 'm' ? ' (Rs)' : '')); }).join(','));
    out.rows.forEach(function (row, ri) { lines.push(row.map(function (v, ci) { return q(cell(v, kindOf(ci, ri))); }).join(',')); });
    if (out.total) lines.push(out.total.map(function (v, ci) { return q(cell(v, out.cols[ci][1])); }).join(','));
    var data = '\ufeff' + lines.join('\n'), filename = 'kiro-' + r.id + '-' + todayKey() + '.csv';
    try {
      var blob = new Blob([data], { type: 'text/csv' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      persist([auditOp('Report downloaded', r.name + ', ' + out.periodName)]);
      toast(r.name + ' downloaded.');
    } catch (e) { toast('This screen can’t save files.'); }
  };
  ACT.billExtra = function (el) {
    var a = UI.sheet && document.activeElement; if (a && a.blur) a.blur();
    UI.billExtra = el.dataset.arg || null; renderSheet();
    var f = UI.billExtra && document.getElementById(UI.billExtra === 'cap' ? 'order-cap' : 'order-note'); if (f && !('ontouchstart' in window)) f.focus();
  };
  SUB.liquorSave = function (form) {
    if (!need('menu', 'Only the owner or a manager can change the liquor tax.')) return;
    var e = document.getElementById('lq-err'), t = form.querySelector('#lq-rate').value.trim(), n = Number(t), region = form.querySelector('#lq-region').value.trim().slice(0, 40);
    if (!t || !(n >= 0 && n <= 100) || Math.round(n * 100) !== n * 100) { if (e) e.textContent = 'Type the VAT % like 5 or 22.5 (0 to 100).'; return; }
    var old = S.settings.liquor && S.settings.liquor.bp;
    S.settings.liquor = { bp: Math.round(n * 100), region: region };
    persist([kvOp('settings'), auditOp('Liquor tax changed', region + ': ' + (old != null ? old / 100 + '% to ' : '') + n + '%')]);
    render(); toast('Liquor VAT ' + n + '% saved. New drinks on bills use it.');
  };
  ACT.orderQuickNote = function (el) {
    var o = curOrder(); if (!o) return;
    o.note = toggleNote(o.note, el.dataset.arg, 120); saveOrder(o);
    renderSheet();
  };
  ACT.quickNoteRemove = function (el) {
    if (!need('menu', 'Only the owner or a manager can change ready-made notes.')) return;
    var n = el.dataset.arg;
    S.settings.quickNotes = quickNotes().filter(function (x) { return x !== n; });
    persist([kvOp('settings'), auditOp('Ready-made note removed', n)]);
    render();
  };
  SUB.quickNoteAdd = function (form) {
    if (!can('menu')) return;
    var inp = form.querySelector('#qn-new'), n = inp.value.replace(/[,\s]+/g, ' ').trim().slice(0, 24), errEl = document.getElementById('qn-err');
    if (!n) { if (errEl) errEl.textContent = 'Type a note first.'; return; }
    var list = quickNotes().slice();
    if (list.some(function (x) { return x.toLowerCase() === n.toLowerCase(); })) { if (errEl) errEl.textContent = 'That note is already there.'; return; }
    if (list.length >= 20) { if (errEl) errEl.textContent = 'Up to 20 notes. Remove one first.'; return; }
    list.push(n); S.settings.quickNotes = list;
    persist([kvOp('settings'), auditOp('Ready-made note added', n)]);
    render(); toast(n + ' added.');
  };
  SHEETS.leaveDraft = function () {
    var o = curOrder(), isNew = !orderSaved(o), n = unsavedDishes(o);
    return { title: isNew ? 'Save this bill?' : 'Save the new dishes?', body: '<div class="form">' +
      '<p class="t1" style="margin:0">' + (isNew ? 'This bill is not saved yet.' : n + (n === 1 ? ' dish is' : ' dishes are') + ' not saved yet.') + '</p>' +
      '<p class="t2" style="margin:0">' + (isNew ? 'If you leave without saving, the bill and its ' + n + (n === 1 ? ' dish' : ' dishes') + ' are removed.' : 'If you leave without saving, they are taken off this bill.') + '</p>' +
      '<button class="btn btn-primary block" data-act="leaveSave">' + ic('check', 20, 2.4) + 'Save and leave</button>' +
      '<div class="btnrow"><button class="btn btn-outline flex1" data-act="leaveDiscard">Don’t save</button>' +
      '<button class="btn btn-outline flex1" data-act="leaveStay">Keep billing</button></div></div>' };
  };
  ACT.leaveSave = function () {
    var o = curOrder(), p = UI.pendingGo || ['home', {}];
    if (!o) return ACT.leaveStay();
    if (o.type === 'dine_in' && !o.tableId) { UI.pendingGo = null; closeSheet(true); openSheet('pickTable'); toast('Choose a table first.'); return; }
    ensureToken(o); o.updatedAt = nowIso(); UI.editBase = null;
    persist([kvOp('counters'), orderOp(o)]);
    UI.pendingGo = null; closeSheet(true);
    var unsent = kitchenOn() && liveLines(o).some(function (l) { return !l.kotNo; });
    go(p[0], p[1] || {});
    toast(tokenOf(o) + ' saved' + (unsent ? '. Dishes not sent to the kitchen yet.' : '.'));
  };
  ACT.leaveStay = function () { UI.pendingGo = null; closeSheet(); };
  ACT.leaveDiscard = function () {
    var p = UI.pendingGo || ['home', {}]; UI.pendingGo = null;
    closeSheet(true);
    var opts = {}; for (var k in (p[1] || {})) opts[k] = p[1][k];
    opts.discardOk = true;
    go(p[0], opts);
    if (p[2]) p[2]();
  };
  ACT.attDay = function (el) {
    var a = el.dataset.arg, tk = todayKey(), d = UI.attDay || tk;
    UI.attDay = a === 'today' ? tk : shiftDay(d, +a);
    render();
  };
  ACT.attSet = function (el) {
    if (!attMarker()) return toast('Only the owner, a manager or a cashier can mark attendance.');
    var p = el.dataset.arg.split('|'), st = staffById(p[0]), day = p[1], s = p[2], kind = p[3], raw = p[4];
    if (!st || attSesFor(day).indexOf(s) < 0 || (kind !== 'st' && kind !== 'late')) return;
    if (!attCanMark(st)) return toast('A manager’s attendance is marked by the owner.');
    if (attSaved(day, s) && !isOwner()) return toast(attSesWord(s) + ' is saved. Only the owner can change it.');
    var val = kind === 'st' ? raw : raw === '1';
    if (kind === 'st' && !ATT_ST[val]) return;
    if (st.id === UI.user.id) return toast('Your own attendance is marked by the owner.');
    if (day > todayKey()) return toast('You can’t mark a day that has not come yet.');
    if (!attDayOk(day)) return;
    if (day < attMinDay()) return toast('Only this month and last month can be marked.');
    if (attLocked(st.id, day)) return toast(monthName(day.slice(0, 7)) + ' salary is paid, so this month is locked.');
    var m = attMark(st.id, day, s), cur = m ? (kind === 'st' ? m.st : !!m.late) : null;
    if (m && cur === val) return;
    if (m && day < todayKey()) return openSheet('attWhy', { id: st.id, day: day, s: s, kind: kind, val: val });
    attSet(st, day, s, kind, val, '');
    if (UI.sheet && UI.sheet.name === 'attMore') { closeSheet(true); render(); openSheet('attMore', { id: st.id, day: day }); return; }
    render();
  };
  var ATT_NEXT = { u: 'p', p: 'a', a: 'l', l: 'p' };
  ACT.attTap = function (el) {
    if (!attMarker()) return toast('Only the owner, a manager or a cashier can mark attendance.');
    var p = el.dataset.arg.split('|'), st = staffById(p[0]), day = p[1], s = p[2];
    if (!st || attSesFor(day).indexOf(s) < 0) return;
    if (!attCanMark(st)) return toast('A manager’s attendance is marked by the owner.');
    if (attSaved(day, s) && !isOwner()) return toast(attSesWord(s) + ' is saved. Only the owner can change it.');
    if (st.id === UI.user.id) return toast('Your own attendance is marked by the owner.');
    if (day > todayKey() || !attDayOk(day)) return;
    if (attLocked(st.id, day)) return toast(monthName(day.slice(0, 7)) + ' salary is paid, so this month is locked.');
    var m = attMark(st.id, day, s);
    // An earlier day that is already marked: choose the new mark and give a reason.
    if (m && day < todayKey()) return openSheet('attPick', { id: st.id, day: day, s: s });
    attSet(st, day, s, 'st', ATT_NEXT[m ? m.st : 'u'], '');
    render();
  };
  SHEETS.attPick = function (a) {
    var st = staffById(a.id), m = attMark(a.id, a.day, a.s);
    return { title: 'Change attendance', body: '<form class="form" data-submit="attPick" novalidate>' +
      '<p class="t1" style="margin:0">' + esc(st ? st.name : '') + ', ' + rpKeyDate(a.day, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + attSesWord(a.s).toLowerCase() + '</p>' +
      '<p class="t2" style="margin:0">Now: <b>' + (m ? ATT_ST[m.st] : 'Not marked') + '</b></p>' +
      '<div class="att-pick" role="radiogroup" aria-label="New mark">' + ['p', 'a', 'l'].map(function (k) { return '<label class="att-pk att-t' + k + '"><input type="radio" name="ap-st" value="' + k + '"' + (m && m.st === k ? ' disabled' : '') + '><span>' + ATT_ST[k] + '</span></label>'; }).join('') + '</div>' +
      field('ap-why', 'Reason', '<input class="input" id="ap-why" maxlength="80" autocomplete="off" placeholder="For example: marked wrong by mistake">', 'This goes in the activity log.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save change</button></form>' };
  };
  SUB.attPick = function (form) {
    if (UI.sheet && UI.sheet.args && UI.sheet.args.day < todayKey() && !isOwner()) return sheetErr('Only the owner can change earlier days. Ask the owner.');
    if (!attMarker()) return sheetErr('Only the owner or a manager can change attendance.');
    var a = UI.sheet.args, st = staffById(a.id); if (!st) return;
    if (attLocked(st.id, a.day)) return sheetErr('This month’s salary is paid, so it is locked.');
    var v = (form.querySelector('input[name="ap-st"]:checked') || {}).value;
    if (!ATT_ST[v]) return sheetErr('Choose Present, Absent or Leave.');
    var why = form.querySelector('#ap-why').value.trim().slice(0, 80);
    if (!why) return sheetErr('Type a reason. It goes in the activity log.');
    attSet(st, a.day, a.s, 'st', v, why);
    closeSheet(true); render(); toast('Attendance changed.');
  };
  ACT.attMore = function (el) {
    if (!attMarker()) return;
    var p = el.dataset.arg.split('|'), st = staffById(p[0]); if (!st) return;
    if (st.id === UI.user.id) return toast('Your own attendance is marked by the owner.');
    if (attLocked(st.id, p[1])) return toast('This month’s salary is paid, so it is locked.');
    openSheet('attMore', { id: st.id, day: p[1] });
  };
  SHEETS.attMore = function (a) {
    var st = staffById(a.id), m = attMark(a.id, a.day, 'am'), o = attMark(a.id, a.day, 'ot');
    var lateOk = m && m.st === 'p';
    return { title: esc(st ? st.name : ''), body: '<div class="form">' +
      '<p class="t2" style="margin:0">' + rpKeyDate(a.day, { weekday: 'long', day: 'numeric', month: 'long' }) + '</p>' +
      '<div class="att-mrow"><span class="grow"><b>Came late</b><span class="t2">' + (lateOk ? 'Late marks can cut pay, by your rules.' : 'Mark the morning Present first.') + '</span></span>' +
      '<button type="button" class="att-late' + (m && m.late ? ' on' : '') + '" data-act="attSet" data-arg="' + a.id + '|' + a.day + '|am|late|' + (m && m.late ? '0' : '1') + '"' + (lateOk ? '' : ' disabled') + '>' + ic('clock', 14, 2.4) + (m && m.late ? 'Late' : 'Mark late') + '</button></div>' +
      '<div class="att-mrow"><span class="grow"><b>Overtime</b><span class="t2">' + (o && o.min ? hoursText(o.min * 60000) + ' extra' : 'No extra hours') + '</span></span>' +
      '<button type="button" class="att-ot' + (o && o.min ? ' on' : '') + '" data-act="attOt" data-arg="' + a.id + '|' + a.day + '">' + ic('plus', 14, 2.6) + (o && o.min ? 'Change' : 'Add hours') + '</button></div>' +
      '<button type="button" class="btn btn-soft block" data-act="closeSheet">Done</button></div>' };
  };
  ACT.attGoGap = function (el) { UI.attDay = el.dataset.arg; render(); try { window.scrollTo(0, 0); } catch (e) {} };
  ACT.attFill = function () { if (!isOwner()) return toast('Only the owner can mark earlier days.'); openSheet('attFill', {}); };
  function attGapDays() {
    var tk = todayKey(), out = [], ppl = attPeople();
    for (var d = monthKey() + '-01'; d < tk; d = shiftDay(d, 1)) {
      var n = 0;
      ppl.forEach(function (st) { if (st.id === UI.user.id || attLocked(st.id, d) || offDay(st, d) || (st.joinedOn && st.joinedOn > d)) return; attSesFor(d).forEach(function (x) { if (!attMark(st.id, d, x)) n++; }); });
      if (n) out.push({ day: d, n: n });
    }
    return out;
  }
  SHEETS.attFill = function () {
    var g = attGapDays(), n = g.reduce(function (t, x) { return t + x.n; }, 0);
    return { title: 'Mark all present', body: '<div class="form">' +
      '<p class="t1" style="margin:0">Mark everyone present on ' + plural(g.length, 'day', 'days') + ' that are not marked yet?</p>' +
      '<p class="t2" style="margin:0">' + g.map(function (x) { return keyLabel(x.day); }).join(', ') + '</p>' +
      '<p class="t2" style="margin:0">Only empty spots are filled (' + n + ' in all). Marks already made, weekly offs and holidays are not touched. You can change any day after.</p>' +
      '<button type="button" class="btn btn-primary block" data-act="attFillGo">' + ic('check', 20, 2.4) + 'Yes, mark them present</button>' +
      '<button type="button" class="btn btn-soft block" data-act="closeSheet">Cancel</button></div>' };
  };
  ACT.attFillGo = function () {
    if (!isOwner()) return;
    var g = attGapDays(), ppl = attPeople(), n = 0, by = UI.user.name, at = nowIso();
    g.forEach(function (x) {
      ppl.forEach(function (st) {
        if (st.id === UI.user.id || attLocked(st.id, x.day) || offDay(st, x.day) || (st.joinedOn && st.joinedOn > x.day)) return;
        attSesFor(x.day).forEach(function (y0) { var y = [y0]; if (!attMark(st.id, x.day, y[0])) { S.attMarks.push({ id: uid(), staffId: st.id, name: st.name, day: x.day, s: y[0], st: 'p', by: by, at: at, log: [], filled: true }); n++; } });
      });
    });
    if (n) persist([kvOp('attMarks'), auditOp('Attendance filled', 'Marked present on ' + plural(g.length, 'day', 'days') + ' that were empty (' + g.map(function (x) { return keyLabel(x.day); }).join(', ') + ')')]);
    closeSheet(true); render(); toast(plural(g.length, 'day', 'days') + ' marked present. Change any day by going to it.');
  };
  ACT.attOt = function (el) {
    if (!attMarker()) return;
    var p = el.dataset.arg.split('|'), st = staffById(p[0]); if (!st) return;
    if (st.id === UI.user.id) return toast('Your own attendance is marked by the owner.');
    if (!attDayOk(p[1])) return;
    if (attLocked(st.id, p[1])) return toast('This month’s salary is paid, so it is locked.');
    openSheet('attOt', { id: st.id, day: p[1] });
  };
  SHEETS.attOt = function (a) {
    var st = staffById(a.id), m = attMark(a.id, a.day, 'ot'), past = a.day < todayKey() && m;
    return { title: 'Overtime', body: '<form class="form" data-submit="attOt" novalidate>' +
      '<p class="t1" style="margin:0">' + esc(st ? st.name : '') + ', ' + rpKeyDate(a.day, { weekday: 'short', day: 'numeric', month: 'short' }) + '</p>' +
      field('ot-h', 'Extra hours worked', '<input class="input" id="ot-h" inputmode="decimal" autocomplete="off" value="' + (m && m.min ? Math.round(m.min / 6) / 10 : '') + '" placeholder="For example: 2 or 1.5">', 'Paid with the salary. Use 0 to remove.') +
      (past ? field('ot-why', 'Reason for the change', '<input class="input" id="ot-why" maxlength="80" autocomplete="off">', 'This goes in the activity log.') : '') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>' };
  };
  SUB.attOt = function (form) {
    if (UI.sheet && UI.sheet.args && UI.sheet.args.day < todayKey() && !isOwner()) return sheetErr('Only the owner can change earlier days. Ask the owner.');
    if (!attMarker()) return sheetErr('Only the owner or a manager can add overtime.');
    var a = UI.sheet.args, st = staffById(a.id); if (!st) return;
    if (attLocked(st.id, a.day)) return sheetErr('This month’s salary is paid, so it is locked.');
    var h = form.querySelector('#ot-h').value.trim();
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(h) || +h > 16) return sheetErr('Type the extra hours, like 2 or 1.5 (up to 16).');
    var whyEl = form.querySelector('#ot-why'), why = whyEl ? whyEl.value.trim().slice(0, 80) : '';
    if (whyEl && !why) return sheetErr('Type a reason. It goes in the activity log.');
    attSet(st, a.day, 'ot', 'ot', Math.round(+h * 60), why);
    closeSheet(true); render(); toast('Overtime saved.');
  };
  SHEETS.attWhy = function (a) {
    var st = staffById(a.id), m = attMark(a.id, a.day, a.s);
    var from = a.kind === 'st' ? ATT_ST[m && m.st] : (m && m.late ? 'Late' : 'On time'), to = a.kind === 'st' ? ATT_ST[a.val] : (a.val ? 'Late' : 'On time');
    return { title: 'Change attendance', body: '<form class="form" data-submit="attWhy" novalidate>' +
      '<p class="t1" style="margin:0">' + esc(st ? st.name : '') + ', ' + rpKeyDate(a.day, { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + attSesWord(a.s).toLowerCase() + '</p>' +
      '<p class="t2" style="margin:0">From <b>' + from + '</b> to <b>' + to + '</b></p>' +
      field('aw-why', 'Reason', '<input class="input" id="aw-why" maxlength="80" autocomplete="off" placeholder="For example: marked wrong by mistake">', 'This goes in the activity log.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save change</button></form>' };
  };
  SUB.attWhy = function (form) {
    if (UI.sheet && UI.sheet.args && UI.sheet.args.day < todayKey() && !isOwner()) return sheetErr('Only the owner can change earlier days. Ask the owner.');
    if (!attMarker()) return sheetErr('Only the owner or a manager can change attendance.');
    var a = UI.sheet && UI.sheet.args, st = a && staffById(a.id);
    if (!st) return;
    if (attLocked(st.id, a.day)) return sheetErr('This month’s salary is paid, so it is locked.');
    var why = form.querySelector('#aw-why').value.trim().slice(0, 80);
    if (!why) return sheetErr('Type a reason. It goes in the activity log.');
    attSet(st, a.day, a.s, a.kind || 'st', a.val, why);
    closeSheet(true); render(); toast('Attendance changed.');
  };
  ACT.attAll = function (el) {
    if (!attMarker()) return;
    var s = el.dataset.arg, day = UI.attDay || todayKey(), n = 0;
    if (attSaved(day, s) && !isOwner()) return toast(attSesWord(s) + ' is saved. Only the owner can change it.');
    attPeople().forEach(function (st) { if (st.id !== UI.user.id && attCanMark(st) && !offDay(st, day) && !attLocked(st.id, day) && !attMark(st.id, day, s)) { S.attMarks.push({ id: uid(), staffId: st.id, name: st.name, day: day, s: s, st: 'p', by: UI.user.name, at: nowIso(), log: [] }); n++; } });
    if (n) persist([kvOp('attMarks')]);
    render();
    toast(n + (n === 1 ? ' person' : ' people') + ' marked present for the ' + attSesWord(s).toLowerCase() + '.');
  };
  ACT.attFix = function (el) {
    if (!need('staff', 'Only an owner or manager can fix attendance.')) return;
    openSheet('attFix', { id: el.dataset.arg });
  };
  SHEETS.attFix = function (a) {
    var rec = attById(a.id);
    if (!rec || rec.out) return { title: 'Add check-out', body: '<p style="margin:0">This check-in is already closed.</p>' };
    // Same day as the check-in: start with the time now (India time). Older days: the manager picks the time.
    var IST = function (o) { return new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: TZ }, o)).format(new Date()); };
    var nowT = IST({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    var sameDay = dayKeyOf(rec.in) === todayKey();
    return { title: 'Add check-out', body: '<form class="form" data-submit="attFix" novalidate>' +
      '<p class="t2" style="margin:0">' + esc(rec.name) + ' checked in on ' + fmtDate(rec.in) + ' at ' + tFmt.format(new Date(rec.in)) + '.</p>' +
      field('af-date', 'Day they left', '<input class="input" id="af-date" type="date" value="' + dayKeyOf(rec.in) + '">') +
      field('af-time', 'Time they left', '<input class="input" id="af-time" type="time"' + (sameDay ? ' value="' + nowT + '"' : '') + '>', sameDay ? 'Set to now. Tap to change.' : 'Tap to choose the time.') +
      field('af-reason', 'Reason', '<input class="input" id="af-reason" maxlength="80" autocomplete="off" placeholder="For example: forgot to check out">', 'This goes in the activity log.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save check-out</button></form>' };
  };
  SUB.attFix = function (form) {
    if (!can('staff')) return sheetErr('Only an owner or manager can fix attendance.');
    var a = UI.sheet && UI.sheet.args, rec = a && attById(a.id);
    if (!rec || rec.out) return sheetErr('This check-in is already closed.');
    var d = form.querySelector('#af-date').value, tm = form.querySelector('#af-time').value, reason = form.querySelector('#af-reason').value.trim().slice(0, 80);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}$/.test(tm)) return sheetErr('Choose the day and time they left.');
    if (!reason) return sheetErr('Type a reason. It goes in the activity log.');
    var out = zonedTime(d, tm);
    if (isNaN(out.getTime())) return sheetErr('Choose the day and time they left.');
    if (out.toISOString() <= rec.in) return sheetErr('The check-out must be after the check-in.');
    if (out.getTime() > Date.now()) return sheetErr('The check-out can’t be in the future.');
    rec.out = out.toISOString(); rec.fixedBy = UI.user.name; rec.fixReason = reason;
    persist([kvOp('attendance'), auditOp('Attendance corrected', rec.name + ': check-out added, ' + fmtDate(rec.out) + ' at ' + tFmt.format(out) + '. Reason: ' + reason)]);
    closeSheet(true);
    render();
    toast('Check-out saved.');
  };
  ACT.shiftOpen = function () {
    if (!staffMode() || !UI.user) return;
    if (!need('collect', 'Only a cashier, manager or owner can open a shift.')) return;
    if (openShift()) { toast('A shift is already open on this counter.'); return render(); }
    var p = UI.shiftOpening;
    if (p == null) return toast('Type the cash in the drawer now. Type 0 if it is empty.');
    var sh = { id: uid(), staffId: UI.user.id, name: UI.user.name, device: S.settings.device.name, openedAt: nowIso(), openingPaise: p, closedAt: null };
    S.shifts.push(sh);
    UI.shiftOpening = null; UI.shiftCounted = null; UI.shiftNote = '';
    persist([kvOp('shifts'), auditOp('Shift opened', sh.name + ', cash in drawer ' + money(p))]);
    render();
    toast('Shift opened.');
  };
  ACT.shiftClose = function () {
    var sh = openShift();
    if (!sh || !UI.user) return;
    if (!(sh.staffId === UI.user.id || can('staff'))) return toast('Only ' + sh.name + ', a manager or the owner can close this shift.');
    var counted = UI.shiftCounted;
    if (counted == null) return toast('Count the cash in the drawer and type it first.');
    var at = nowIso(), c = shiftCash(sh, at), diff = counted - c.expected;
    sh.closedAt = at; sh.closedBy = UI.user.name;
    sh.cashPaise = c.cash; sh.repayPaise = c.repay; sh.expensePaise = c.exp;
    sh.expectedPaise = c.expected; sh.countedPaise = counted; sh.diffPaise = diff;
    sh.note = String(UI.shiftNote || '').trim().slice(0, 120);
    var ops = [kvOp('shifts'), auditOp('Shift closed', sh.name + ': expected ' + money(c.expected) + ', counted ' + money(counted) + ', ' + diffWord(diff) + (sh.note ? '. Note: ' + sh.note : ''))];
    if (Math.abs(diff) > SHIFT_ALERT_PAISE) ops.push(auditOp('Cash difference alert', sh.name + '’s shift: cash ' + diffWord(diff) + '.'));
    UI.shiftCounted = null; UI.shiftNote = '';
    persist(ops);
    render();
    toast('Shift closed. Cash ' + diffWord(diff) + '.');
  };

  // ----- staff details, salaries, advances and NFC tags -----
  // Pay is visible to the owner only. Each person can see their own salary slips.
  // Money is in paise. A salary or advance paid is also saved as a 'Staff wages' expense, so cash and reports match.
  // Salary slips and advances are never edited. A mistake is fixed with a bonus or deduction on the next slip.
  var PAY_TYPES = { monthly: 'Monthly salary', daily: 'Per day', hourly: 'Per hour' };
  var PAY_METHODS = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };
  var mFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  function isOwner() { return !staffMode() || !!(UI.user && UI.user.role === 'owner'); }
  function monthKey() { return todayKey().slice(0, 7); }
  function monthName(ym) { return mFmt.format(new Date(ym + '-15T00:00:00Z')); }
  function monthShift(ym, d) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + d; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + String(m + 1).padStart(2, '0'); }
  function daysIn(ym) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate(); }
  function attIn(staffId, ym) { return (S.attendance || []).filter(function (a) { return a.staffId === staffId && dayKeyOf(a.in).slice(0, 7) === ym; }); }
  function presentDays(staffId, ym) { return attMonth(staffId, ym).present; }
  function minutesWorked(staffId, ym) { return attIn(staffId, ym).reduce(function (s, a) { return s + (a.out ? Math.max(0, Math.round((Date.parse(a.out) - Date.parse(a.in)) / 60000)) : 0); }, 0); }
  function advanceDue(staffId) { return (S.advances || []).reduce(function (s, a) { return a.staffId !== staffId ? s : s + (a.kind === 'given' ? a.amountPaise : -a.amountPaise); }, 0); }
  function slipFor(staffId, ym) { return (S.salaries || []).filter(function (s) { return s.staffId === staffId && s.month === ym; })[0] || null; }
  function staffResults(st, ym) {
    var bills = 0, collected = 0, kots = 0;
    S.orders.forEach(function (o) {
      if (o.status === 'billed' || o.status === 'paid') {
        var mine = (o.payments || []).filter(function (p) { return p.by === st.id && p.at && dayKeyOf(p.at).slice(0, 7) === ym; });
        if (mine.length) { bills++; mine.forEach(function (p) { collected += p.amountPaise; }); }
      }
      (o.kots || []).forEach(function (k) { if (k.by === st.name && k.at && dayKeyOf(k.at).slice(0, 7) === ym) kots++; });
    });
    return { bills: bills, collected: collected, kots: kots };
  }
  // What the person earned in the month, before bonus and deductions.
  function earnedFor(st, units, dim) {
    var pay = st.pay || {}, rate = pay.ratePaise || 0;
    if (pay.type === 'daily') return rate * units;                         // units = days worked
    if (pay.type === 'hourly') return Math.round(rate * units / 60);       // units = minutes worked
    return rate - Math.round(rate * units / dim);                          // units = unpaid days in a month of dim days
  }
  function slipRow(s) {
    return '<div class="li"><span class="aic good" aria-hidden="true">' + ic('receipt', 22) + '</span><span class="grow"><span class="t1">' + monthName(s.month) + ' · ' + money(s.netPaise) + '</span>' +
      '<span class="t2">Paid ' + fmtDate(s.paidAt) + ' by ' + PAY_METHODS[s.method] + (s.bonusPaise ? ' · bonus ' + money(s.bonusPaise) : '') + (s.advancePaise ? ' · advance cut ' + money(s.advancePaise) : '') + '</span></span>' +
      '<span class="li-acts"><button class="link" data-act="slipPrint" data-arg="' + s.id + '">Print</button>' + (isOwner() ? '<button class="link" data-act="slipWa" data-arg="' + s.id + '">WhatsApp</button>' : '') + delLink('salary', s.id) + '</span></div>';
  }
  // Salary slip as a WhatsApp message to the person's mobile (owner request 7 Dec 2026). Opens WhatsApp; nothing is sent by KIRO itself.
  function slipText(s) {
    var L = ['*' + (S.settings.shop.name || 'Salary') + '*', 'Salary slip, ' + monthName(s.month), '', 'Name: ' + s.name,
      'Days present: ' + attDaysText(s.presentDays || 0) + ' of ' + s.daysInMonth];
    if (s.absentDays) L.push('Absent: ' + attDaysText(s.absentDays));
    if (s.leaveDays) L.push('Leave: ' + attDaysText(s.leaveDays) + ' (' + attDaysText(s.paidLeave || 0) + ' paid)');
    if (s.lates) L.push('Late marks: ' + s.lates + (s.lateCut ? ' (' + attDaysText(s.lateCut) + ' cut)' : ''));
    if (s.otMin) L.push('Overtime: ' + hoursText(s.otMin * 60000) + ', ' + money(s.otPaise || 0));
    L.push('', 'Earned: ' + money(s.earnedPaise));
    if (s.bonusPaise) L.push('Bonus: ' + money(s.bonusPaise));
    if (s.deductPaise) L.push('Deduction: ' + money(s.deductPaise) + (s.deductReason ? ' (' + s.deductReason + ')' : ''));
    if (s.advancePaise) L.push('Advance cut: ' + money(s.advancePaise));
    L.push('*Paid: ' + money(s.netPaise) + '* by ' + PAY_METHODS[s.method] + ' on ' + fmtDate(s.paidAt));
    return L.join('\n');
  }
  ACT.slipWa = function (el) {
    if (!isOwner()) return toast('Only the owner can send salary slips.');
    var s = (S.salaries || []).filter(function (x) { return x.id === el.dataset.arg; })[0]; if (!s) return;
    var st = staffById(s.staffId), mob = st && st.mobile;
    var url = 'https://wa.me/' + (mob ? '91' + mob : '') + '?text=' + encodeURIComponent(slipText(s));
    if (!mob) toast('No mobile number saved for ' + s.name + '. Pick the chat in WhatsApp.');
    try { window.open(url, '_blank', 'noopener'); } catch (e) {}
  };
  function payText(st) {
    var p = st.pay;
    if (!p || !p.ratePaise) return 'Pay not set';
    return money(p.ratePaise) + (p.type === 'daily' ? ' a day' : p.type === 'hourly' ? ' an hour' : ' a month');
  }

  // --- one person's page ---
  ACT.personOpen = function (el) { UI.personId = el.dataset.arg; UI.personMonth = monthKey(); go('person'); };
  SCREENS.person = function () {
    setTop('surface');
    var st = staffById(UI.personId);
    var top = function (h) { return '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>' + h + '</h1></div>'; };
    if (!st) return '<div class="screen">' + banner() + top('Staff details') + '<div class="content"><p class="empty">This person was removed.</p></div></div>';
    var ym = UI.personMonth || monthKey(), r = staffResults(st, ym);
    var mins = minutesWorked(st.id, ym);
    var details = '<div class="card"><h2 class="h2" style="margin:0">Work and pay</h2>' +
      (isOwner() ? sumRow('Pay', payText(st)) + (st.upi ? sumRow('UPI for salary', esc(st.upi)) : '') : '') +
      sumRow('Work', jobText(st)) + sumRow('Shift', shiftText(st)) + sumRow('Weekly off', st.weekOff != null && st.weekOff !== '' ? WEEKDAY[+st.weekOff] : 'None') +
      '<div class="btnrow">' + (can('staff') ? '<button class="btn btn-outline flex1" data-act="personEdit">' + ic('pencil', 20) + 'Edit work and pay</button>' : '') + (st.role === 'member' ? '' : '<button class="btn btn-outline flex1" data-act="pinReset">' + ic('lock', 20) + 'Change PIN</button>') + '</div></div>';
    var monthNav = '<div class="btnrow"><button class="btn btn-soft" data-act="personMonth" data-arg="-1" aria-label="Previous month">' + ic('back', 20, 2) + '</button><span class="t1 flex1" style="text-align:center;align-self:center">' + monthName(ym) + '</span>' +
      '<button class="btn btn-soft" data-act="personMonth" data-arg="1" aria-label="Next month"' + (ym >= monthKey() ? ' disabled' : '') + '><span style="display:inline-flex;transform:rotate(180deg)">' + ic('back', 20, 2) + '</span></button></div>';
    var results = '<div class="card"><h2 class="h2" style="margin:0">Work in ' + monthName(ym) + '</h2>' +
      (function () { var am = attMonth(st.id, ym); return sumRow('Days present', attDaysText(am.present)) + sumRow('Days absent', attDaysText(am.absent)) + (am.unmarked ? sumRow('Not marked yet', am.unmarked + (am.unmarked === 1 ? ' session' : ' sessions')) : ''); })() +
      sumRow('Bills they collected', String(r.bills)) + sumRow('Money they collected', money(r.collected)) + sumRow('Kitchen orders sent', String(r.kots)) +
      '<p class="hint" style="margin:0">Collections count from the day this update was installed.</p></div>';
    var pay = '';
    if (isOwner()) {
      var slip = slipFor(st.id, ym), due = advanceDue(st.id);
      pay = '<div class="card"><h2 class="h2" style="margin:0">Salary</h2>' + sumRow('Advance still to recover', money(due)) +
        (slip ? sumRow(monthName(ym), 'Paid ' + money(slip.netPaise)) : sumRow(monthName(ym), 'Not paid yet')) +
        '<div class="btnrow">' + (slip ? '<button class="btn btn-outline flex1" data-act="slipPrint" data-arg="' + slip.id + '">' + ic('printer', 20) + 'Print slip</button><button class="btn btn-outline flex1" data-act="slipWa" data-arg="' + slip.id + '">' + ic('send', 20) + 'WhatsApp slip</button>'
          : '<button class="btn btn-primary flex1" data-act="salaryOpen" data-arg="' + st.id + '">' + ic('receipt', 20) + 'Pay salary</button>') +
        '<button class="btn btn-outline flex1" data-act="advanceOpen" data-arg="' + st.id + '">Give advance</button></div></div>';
      var slips = (S.salaries || []).filter(function (s) { return s.staffId === st.id; }).slice().reverse();
      var advs = (S.advances || []).filter(function (a) { return a.staffId === st.id; }).slice(-10).reverse();
      if (slips.length) pay += '<h2 class="h2">Salary slips</h2><div class="panel">' + slips.map(slipRow).join('') + '</div>';
      if (advs.length) pay += '<h2 class="h2">Advances</h2><div class="panel">' + advs.map(function (a) {
        return '<div class="li"><span class="grow"><span class="t1">' + (a.kind === 'given' ? 'Given ' : 'Recovered ') + money(a.amountPaise) + '</span><span class="t2">' + fmtDate(a.at) + (a.method ? ' · ' + PAY_METHODS[a.method] : '') + (a.note ? ' · ' + esc(a.note) : '') + '</span></span>' + (a.kind === 'given' ? delLink('advance', a.id) : '') + '</div>';
      }).join('') + '</div>';
    }
    var attRecs = can('void') ? (S.attendance || []).filter(function (a) { return a.staffId === st.id && a.in && dayKeyOf(a.in).slice(0, 7) === ym; }).slice().reverse() : [];
    var attList = attRecs.length ? '<h2 class="h2">Check-ins in ' + monthName(ym) + '</h2><div class="panel">' + attRecs.map(function (a) {
      return '<div class="li"><span class="grow"><span class="t1">' + fmtDate(a.in) + '</span><span class="t2">' + tFmt.format(new Date(a.in)) + ' to ' + (a.out ? tFmt.format(new Date(a.out)) : 'now') + (a.out ? ' · ' + hoursText(new Date(a.out) - new Date(a.in)) : '') + '</span></span>' + delLink('attendance', a.id) + '</div>';
    }).join('') + '</div>' : '';
    return '<div class="screen">' + banner() + top(UI.user && UI.user.id === st.id ? 'My details' : 'Staff details') + '<div class="content">' + personalCard(st) + details + monthNav + results + attList + pay + '</div></div>';
  };
  // Profile card on Settings opens the signed-in person's own details (owner request 9 Dec 2026).
  ACT.profOpen = function () {
    var me = UI.user ? staffById(UI.user.id) : S.staff.filter(function (x) { return x.role === 'owner'; })[0];
    if (!me) return go('shop');
    UI.personId = me.id; UI.personMonth = monthKey(); go('person');
  };
  var BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  function ageOf(dob) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob || '')) return null;
    var t = todayKey(), y = +t.slice(0, 4) - +dob.slice(0, 4);
    if (t.slice(5) < dob.slice(5)) y--;
    return y;
  }
  // Personal details: seen by the person themself and by the owner or a manager. Everyone else sees nothing.
  function personalCard(st) {
    var self = UI.user && UI.user.id === st.id, mayEdit = self || can('staff') || !UI.user;
    if (!mayEdit) return '';
    var tel = function (n) { return n ? '<a href="tel:' + esc(telOf(n)) + '" class="pf-tel">' + esc(fmtPhone(n)) + '</a>' : 'Not added'; };
    var age = ageOf(st.dob), na = '<span class="pf-na">Not added</span>';
    var role = ROLE_LABEL[st.role] || 'Team member', ini = String(st.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
    return '<div class="card pf-card"><div class="pf-top"><span class="pf-av" aria-hidden="true">' + esc(ini) + '</span><span class="grow"><span class="pf-n">' + esc(st.name) + (self ? ' (you)' : '') + '</span><span class="t2">' + esc(role) + (st.job ? ' · ' + esc(st.job) : '') + '</span></span>' +
      (st.blood ? '<span class="pf-blood" aria-label="Blood group ' + esc(st.blood) + '">' + esc(st.blood) + '</span>' : '') + '</div>' +
      '<h2 class="h2" style="margin:4px 0 0">Personal details</h2>' +
      sumRow('Blood group', st.blood ? '<b>' + esc(st.blood) + '</b>' : na) +
      sumRow('Mobile', st.mobile ? tel(st.mobile) : na) +
      sumRow('Date of birth', st.dob ? fmtDate(st.dob + 'T12:00:00Z') + (age != null ? ' (' + age + ' years)' : '') : na) +
      sumRow('Email', st.email ? esc(st.email) : na) +
      sumRow('Address', st.address ? esc(st.address) : na) +
      sumRow('Emergency contact', st.emName || st.emPhone ? esc(st.emName || '') + (st.emRel ? ' (' + esc(st.emRel) + ')' : '') + (st.emPhone ? ' · ' + tel(st.emPhone) : '') : na) +
      sumRow('Joined', st.joinedOn ? fmtDate(st.joinedOn + 'T12:00:00Z') : na) +
      '<button class="btn btn-outline block" data-act="personalEdit">' + ic('pencil', 20) + 'Edit personal details</button></div>';
  }
  ACT.personalEdit = function () {
    var self = UI.user && UI.user.id === UI.personId;
    if (!self && UI.user && !need('staff', 'Only the owner or a manager can change someone else’s details.')) return;
    openSheet('personalEdit', { id: UI.personId });
  };
  SHEETS.personalEdit = function (a) {
    var st = staffById(a.id); if (!st) return { title: 'Edit', body: '' };
    return { autofocus: true, title: 'Personal details', body: '<form class="form" data-submit="personalEdit" novalidate>' +
      '<div class="field"><label for="pd-blood">Blood group</label><select class="input" id="pd-blood"><option value="">Not known</option>' + BLOOD.map(function (b) { return '<option' + (st.blood === b ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></div>' +
      field('pd-mobile', 'Mobile number', '<input class="input" id="pd-mobile" inputmode="numeric" maxlength="10" autocomplete="off" value="' + esc(st.mobile || '') + '">') +
      field('pd-dob', 'Date of birth', '<input class="input" id="pd-dob" type="date" value="' + esc(st.dob || '') + '">') +
      field('pd-email', 'Email (optional)', '<input class="input" id="pd-email" type="email" maxlength="80" autocomplete="off" value="' + esc(st.email || '') + '">') +
      field('pd-addr', 'Home address', '<textarea class="input" id="pd-addr" rows="2" maxlength="200">' + esc(st.address || '') + '</textarea>') +
      field('pd-emname', 'Emergency contact name', '<input class="input" id="pd-emname" maxlength="40" autocomplete="off" value="' + esc(st.emName || '') + '">') +
      field('pd-emrel', 'Relation', '<input class="input" id="pd-emrel" maxlength="20" autocomplete="off" placeholder="For example: Father, Wife, Brother" value="' + esc(st.emRel || '') + '">') +
      field('pd-emphone', 'Emergency contact number', '<input class="input" id="pd-emphone" inputmode="numeric" maxlength="10" autocomplete="off" value="' + esc(st.emPhone || '') + '">') +
      '<p class="hint" style="margin:0">Saved on this device only. Seen by this person, the owner and managers. Do not type Aadhaar or bank numbers here.</p>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>' };
  };
  SUB.personalEdit = function (form) {
    var st = staffById(UI.sheet.args.id); if (!st) return;
    var self = UI.user && UI.user.id === st.id;
    if (UI.user && !self && !can('staff')) return sheetErr('Only the owner or a manager can change someone else’s details.');
    var v = function (id) { return form.querySelector('#' + id).value.trim(); };
    var blood = v('pd-blood'), mob = v('pd-mobile'), dob = v('pd-dob'), email = v('pd-email'), addr = v('pd-addr').slice(0, 200), emName = v('pd-emname').slice(0, 40), emRel = v('pd-emrel').slice(0, 20), emPhone = v('pd-emphone');
    if (blood && BLOOD.indexOf(blood) < 0) return sheetErr('Choose a blood group from the list.');
    if (mob && !phoneOkAny(mob)) return sheetErr('Type a 10 digit mobile number, or leave it empty.');
    if (dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob > todayKey() || ageOf(dob) > 100)) return sheetErr('Choose a real date of birth.');
    if (dob && ageOf(dob) < 14) return sheetErr('Staff must be at least 14 years old. Check the date of birth.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return sheetErr('That email doesn’t look right.');
    if (emPhone && !phoneOkAny(emPhone)) return sheetErr('Type a 10 digit emergency number, or leave it empty.');
    if (emPhone && emPhone === mob) return sheetErr('The emergency number should be someone else’s phone.');
    st.blood = blood; st.mobile = mob; st.dob = dob; st.email = email; st.address = addr; st.emName = emName; st.emRel = emRel; st.emPhone = emPhone;
    // The log says who changed what kind of detail, never the details themselves.
    persist([kvOp('staff'), auditOp('Personal details changed', st.name + (self ? ' (by themself)' : ''))]);
    closeSheet(true); render(); toast('Saved.');
  };
  ACT.personMonth = function (el) { var n = monthShift(UI.personMonth || monthKey(), +el.dataset.arg); if (n > monthKey()) return; UI.personMonth = n; render(); };

  ACT.personEdit = function () { if (!need('staff', 'Only an owner or manager can edit staff.')) return; openSheet('personEdit', { id: UI.personId }); };
  SHEETS.personEdit = function (a) {
    var st = staffById(a.id); if (!st) return { title: 'Edit', body: '' };
    var p = st.pay || {};
    return { autofocus: true, title: 'Edit ' + esc(st.name), body: '<form class="form" data-submit="personEdit" novalidate>' +
      (st.role === 'member' ? field('pe-job', 'Work they do', '<input class="input" id="pe-job" maxlength="30" autocomplete="off" value="' + esc(st.job || '') + '" placeholder="For example: Cook, Helper">') : '') +
      '<div class="field"><label for="pe-shift">Shift</label><select class="input" id="pe-shift"><option value="">No fixed shift</option>' + shiftList().map(function (x) { return '<option value="' + x.id + '"' + (st.shiftId === x.id ? ' selected' : '') + '>' + esc(x.name) + ', ' + shiftTimes(x) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="pe-off">Weekly off</label><select class="input" id="pe-off"><option value="">No weekly off</option>' + WEEKDAY.map(function (d, i) { return '<option value="' + i + '"' + (st.weekOff !== '' && st.weekOff != null && +st.weekOff === i ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select></div>' +
      field('pe-mobile', 'Mobile number', '<input class="input" id="pe-mobile" inputmode="numeric" maxlength="10" autocomplete="off" value="' + esc(st.mobile || '') + '">') +
      field('pe-joined', 'Joining date', '<input class="input" id="pe-joined" type="date" value="' + esc(st.joinedOn || '') + '">') +
      (isOwner() ? '<div class="field"><label for="pe-type">How they are paid</label><select class="input" id="pe-type">' + Object.keys(PAY_TYPES).map(function (k) { return '<option value="' + k + '"' + ((p.type || 'monthly') === k ? ' selected' : '') + '>' + PAY_TYPES[k] + '</option>'; }).join('') + '</select></div>' +
        field('pe-rate', 'Pay amount', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="pe-rate" inputmode="decimal" autocomplete="off" value="' + (p.ratePaise ? E.paiseToDecimal(p.ratePaise) : '') + '"></div>', 'For a month, a day or an hour, as chosen above.') +
        field('pe-upi', 'UPI ID for salary (optional)', '<input class="input" id="pe-upi" autocomplete="off" maxlength="60" value="' + esc(st.upi || '') + '">') : '') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>' };
  };
  SUB.billTax = function (form) {
    var o = curOrder(); if (!o || o.status !== 'open') return sheetErr('Open the bill first.');
    var reason = form.querySelector('#bt-reason').value.trim();
    var changes = [];
    [].forEach.call(form.querySelectorAll('select[data-line]'), function (sel) {
      var l = o.lines.filter(function (x) { return x.id === sel.getAttribute('data-line'); })[0];
      if (!l || l.liquor || l.taxRateId === sel.value) return;
      var r = S.taxRates.filter(function (x) { return x.id === sel.value; })[0]; if (!r) return;
      changes.push([l, r]);
    });
    if (!changes.length) { closeSheet(true); render(); return toast('No GST changed.'); }
    if (reason.length < 3) return sheetErr('Type a short reason for changing GST.');
    var txt = changes.map(function (c) { return lineTitle(c[0]) + ' ' + c[0].taxRateName + ' to ' + c[1].name; }).join('; ');
    changes.forEach(function (c) { var l = c[0], r = c[1]; l.taxRateId = r.id; l.taxRateName = r.name; l.taxComponents = r.components.map(function (x) { return { code: x.code, bp: x.bp }; }); });
    saveOrder(o, [auditOp('GST changed on bill', (o.invoiceNo ? 'Bill ' + o.invoiceNo + ': ' : '') + txt + '. Reason: ' + reason.slice(0, 80), o)]);
    closeSheet(true); render(); toast('GST changed. Save & Print the bill again.');
  };  SUB.personEdit = function (form) {
    if (!can('staff')) return sheetErr('Only an owner or manager can edit staff.');
    var st = staffById(UI.sheet.args.id); if (!st) return;
    var mob = form.querySelector('#pe-mobile').value.trim(), joined = form.querySelector('#pe-joined').value;
    if (mob && !phoneOkAny(mob)) return sheetErr('Type a 10 digit mobile number.');
    if (joined && (!/^\d{4}-\d{2}-\d{2}$/.test(joined) || joined > todayKey())) return sheetErr('Choose a joining date that is not in the future.');
    var changes = [];
    if (isOwner()) {
      var type = form.querySelector('#pe-type').value, rateTxt = form.querySelector('#pe-rate').value.trim(), upi = form.querySelector('#pe-upi').value.trim();
      var rate = rateTxt === '' ? 0 : E.parseRupees(rateTxt);
      if (!PAY_TYPES[type]) return sheetErr('Choose how they are paid.');
      if (rate == null) return sheetErr('Type the pay amount, like 12000 or 450.50.');
      if (upi && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi)) return sheetErr('That UPI ID doesn’t look right.');
      var old = st.pay || {};
      if (old.type !== type || (old.ratePaise || 0) !== rate) changes.push('pay ' + (old.ratePaise ? money(old.ratePaise) + ' ' + (PAY_TYPES[old.type] || '') : 'not set') + ' to ' + money(rate) + ' ' + PAY_TYPES[type]);
      st.pay = { type: type, ratePaise: rate }; st.upi = upi;
    }
    var shiftV = form.querySelector('#pe-shift').value, offV = form.querySelector('#pe-off').value;
    if (shiftV && !shiftById(shiftV)) return sheetErr('Choose a shift from the list.');
    if (offV !== '' && !/^[0-6]$/.test(offV)) return sheetErr('Choose a weekly off day.');
    if ((st.shiftId || '') !== shiftV) changes.push('shift ' + (shiftV ? shiftById(shiftV).name : 'none'));
    if (String(st.weekOff == null ? '' : st.weekOff) !== offV) changes.push('weekly off ' + (offV === '' ? 'none' : WEEKDAY[+offV]));
    st.shiftId = shiftV; st.weekOff = offV === '' ? '' : +offV;
    var jobEl = form.querySelector('#pe-job'); if (jobEl) st.job = jobEl.value.trim().slice(0, 30);
    st.mobile = mob; st.joinedOn = joined;
    persist([kvOp('staff'), auditOp('Staff details changed', st.name + (changes.length ? ': ' + changes.join(', ') : ''))]);
    closeSheet(true); render(); toast('Saved.');
  };

  // --- logins: change a PIN ---
  ACT.pinReset = function () {
    var self = UI.user && UI.user.id === UI.personId;
    if (!self && !need('staff', 'Only an owner or manager can change someone’s PIN.')) return;
    var st = staffById(UI.personId);
    if (st && st.role === 'owner' && !self && !isOwner()) return toast('Only the owner can change an owner’s PIN.');
    openSheet('pinReset', { id: UI.personId });
  };
  SHEETS.pinReset = function (a) {
    var st = staffById(a.id);
    return { autofocus: true, title: 'New PIN for ' + esc(st ? st.name : ''), body: '<form class="form" data-submit="pinReset" novalidate>' +
      field('pr-new', 'New PIN (4 to 6 digits)', '<input class="input" id="pr-new" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
      field('pr-new2', 'Type the PIN again', '<input class="input" id="pr-new2" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save PIN</button></form>' };
  };
  SUB.pinReset = function (form) {
    var st = staffById(UI.sheet.args.id); if (!st) return;
    var self = UI.user && UI.user.id === st.id;
    if (!self && !can('staff')) return sheetErr('Only an owner or manager can change someone’s PIN.');
    if (st.role === 'owner' && !self && !isOwner()) return sheetErr('Only the owner can change an owner’s PIN.');
    var a = form.querySelector('#pr-new').value, b2 = form.querySelector('#pr-new2').value;
    if (!/^\d{4,6}$/.test(a)) return sheetErr('Use a PIN of 4 to 6 digits.');
    if (a !== b2) return sheetErr('The two PINs don’t match.');
    var salt = uid();
    hashStaff(salt, a).then(function (h) {
      st.salt = salt; st.hash = h;
      persist([kvOp('staff'), auditOp('PIN changed', st.name)]);
      closeSheet(true); render(); toast('PIN changed for ' + st.name + '.');
    }).catch(function (e) { sheetErr(e.message); });
  };

  // --- advances ---
  ACT.advanceOpen = function (el) { if (!isOwner()) return toast('Only the owner can give advances.'); openSheet('advance', { id: el.dataset.arg }); };
  SHEETS.advance = function (a) {
    var st = staffById(a.id);
    return { autofocus: true, title: 'Advance for ' + esc(st ? st.name : ''), body: '<form class="form" data-submit="advance" novalidate>' +
      '<p class="t2" style="margin:0">Still to recover: ' + money(advanceDue(a.id)) + '</p>' +
      field('ad-amt', 'Amount', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="ad-amt" inputmode="decimal" autocomplete="off"></div>') +
      '<div class="field"><label for="ad-method">Paid by</label><select class="input" id="ad-method">' + Object.keys(PAY_METHODS).map(function (k) { return '<option value="' + k + '">' + PAY_METHODS[k] + '</option>'; }).join('') + '</select></div>' +
      field('ad-note', 'Note (optional)', '<input class="input" id="ad-note" maxlength="80" autocomplete="off">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Give advance</button></form>' };
  };
  SUB.advance = function (form) {
    if (!isOwner()) return sheetErr('Only the owner can give advances.');
    var st = staffById(UI.sheet.args.id); if (!st) return;
    var amt = E.parseRupees(form.querySelector('#ad-amt').value), method = form.querySelector('#ad-method').value, note = form.querySelector('#ad-note').value.trim().slice(0, 80);
    if (!amt) return sheetErr('Type the amount you are giving.');
    if (!PAY_METHODS[method]) return sheetErr('Choose how you paid.');
    var at = nowIso();
    var advId = uid();
    S.advances.push({ id: advId, staffId: st.id, name: st.name, kind: 'given', amountPaise: amt, method: method, at: at, note: note, by: UI.user ? UI.user.name : '' });
    S.expenses.push({ id: uid(), at: at, amountPaise: amt, category: 'Staff wages', paid: true, method: method, supplier: st.name, note: 'Advance' + (note ? ': ' + note : ''), advanceId: advId, by: UI.user ? UI.user.name : '' });
    persist([kvOp('advances'), kvOp('expenses'), auditOp('Advance given', st.name + ', ' + money(amt) + ' by ' + PAY_METHODS[method])]);
    closeSheet(true); render(); toast('Advance of ' + money(amt) + ' saved.');
  };

  // --- salary ---
  ACT.salaryOpen = function (el) {
    if (!isOwner()) return toast('Only the owner can pay salaries.');
    var st = staffById(el.dataset.arg), ym = UI.screen === 'payroll' ? (UI.payMonth || monthKey()) : (UI.personMonth || monthKey());
    if (!st) return;
    if (!st.pay || !st.pay.ratePaise) { toast('Set ' + st.name + '’s pay first.'); UI.personId = st.id; UI.personMonth = ym; if (UI.screen !== 'person') go('person'); openSheet('personEdit', { id: st.id }); return; }
    if (slipFor(st.id, ym)) return toast(st.name + '’s salary for ' + monthName(ym) + ' is already paid.');
    // Salary only after the month's attendance is fully marked (owner request 7 Dec 2026).
    var am = attMonth(st.id, ym);
    if (am.unmarked) { toast('Mark ' + st.name + '’s attendance first: ' + am.unmarked + (am.unmarked === 1 ? ' session' : ' sessions') + ' not marked in ' + monthName(ym) + '.'); UI.attDay = am.firstUnmarked; go('attendance'); return; }
    openSheet('salary', { id: st.id, month: ym });
    setTimeout(salRefresh, 0); // show Earned and To pay straight away, since the days come from attendance
  };
  // Pay for one month, worked out only from attendance (owner request 7 Dec 2026). Money in whole paise.
  // Monthly: full pay minus cut days (absent, unpaid leave, late cuts, days before joining) plus extra days worked
  // on a day off, plus overtime. Weekly offs, holidays and paid leave are not cut.
  // Daily: pay per day for present days, paid leave and extra days, minus late cuts, plus overtime.
  function payFor(st, ym) {
    var p = st.pay || {}, rate = p.ratePaise || 0, type = p.type || 'monthly', dim = daysIn(ym), am = attMonth(st.id, ym), r = payRules();
    var paidLeave = Math.min(am.leave, r.paidLeave), unpaidLeave = am.leave - paidLeave;
    var lateCut = r.lateEvery ? Math.floor(am.late / r.lateEvery) * 0.5 : 0;
    var dayRate = type === 'daily' ? rate : type === 'monthly' ? Math.round(rate / dim) : rate * 8;
    var otRate = r.otRatePaise || Math.round(dayRate / 8), otPay = type === 'hourly' ? 0 : Math.round(otRate * am.otMin / 60);
    var base = null, cut = 0, paidDays = 0;
    if (type === 'monthly') { cut = Math.min(dim, am.absent + unpaidLeave + lateCut + am.preJoin); base = rate - Math.round(rate * cut / dim) + Math.round(rate * am.extra / dim); }
    else if (type === 'daily') { paidDays = Math.max(0, am.present + paidLeave + am.extra - lateCut); base = Math.round(rate * paidDays); }
    return { am: am, type: type, rate: rate, dim: dim, paidLeave: paidLeave, unpaidLeave: unpaidLeave, lateCut: lateCut, cut: cut, paidDays: paidDays, otRate: otRate, otPay: otPay, base: base, earned: base == null ? null : base + otPay };
  }
  function salaryCalc(st, ym, form) {
    var v = function (id) { var e = form.querySelector('#' + id); return e ? e.value.trim() : ''; };
    var type = (st.pay || {}).type || 'monthly', units, bad = null, dim = daysIn(ym);
    var am = attMonth(st.id, ym);
    if (type === 'hourly') { var hrs = v('sl-units'); units = /^\d{1,3}(\.\d{1,2})?$/.test(hrs) ? Math.round(parseFloat(hrs) * 60) : null; }
    // Days come from the attendance marks only, never typed (owner request 7 Dec 2026).
    var pf = payFor(st, ym);
    if (type !== 'hourly') units = type === 'daily' ? pf.paidDays : pf.cut;
    if (am.unmarked) bad = 'Mark attendance first: ' + am.unmarked + ' sessions are not marked.';
    else if (units == null) bad = 'Type the hours worked, like 182.5.';
    var money0 = function (id) { var x = v(id); return x === '' ? 0 : E.parseRupees(x); };
    var bonus = money0('sl-bonus'), ded = money0('sl-ded'), adv = money0('sl-adv');
    if (!bad && (bonus == null || ded == null || adv == null)) bad = 'Type amounts like 500 or 250.50.';
    var earned = bad ? 0 : type === 'hourly' ? earnedFor(st, units, dim) : pf.earned;
    var net = earned + (bonus || 0) - (ded || 0) - (adv || 0);
    if (!bad && adv > advanceDue(st.id)) bad = 'Only ' + money(advanceDue(st.id)) + ' of advance is still to recover.';
    if (!bad && net < 0) bad = 'Deductions are more than the pay. Reduce them.';
    if (!bad && ded > 0 && !v('sl-dedwhy')) bad = 'Type the reason for the deduction.';
    return { pf: pf, type: type, units: units, earned: earned, bonus: bonus || 0, ded: ded || 0, adv: adv || 0, net: net, bad: bad, dedWhy: v('sl-dedwhy').slice(0, 80), note: v('sl-note').slice(0, 120) };
  }
  SHEETS.salary = function (a) {
    var st = staffById(a.id), ym = a.month, p = st.pay, dim = daysIn(ym), am = attMonth(st.id, ym), pres = am.present, due = advanceDue(st.id);
    var pf = payFor(st, ym), r = payRules();
    var unitsField = p.type === 'hourly'
      ? field('sl-units', 'Hours worked', '<input class="input" id="sl-units" data-in="salCalc" inputmode="decimal" autocomplete="off" value="' + (Math.round(minutesWorked(st.id, ym) / 6) / 10) + '">', 'Type the hours worked this month. Attendance: present ' + attDaysText(pres) + ', absent ' + attDaysText(am.absent) + '.')
      // From attendance only; to change it, fix the attendance (owner request 7 Dec 2026).
      : '<div class="sl-bd"><h3 class="bfs-h">From attendance</h3>' +
        sumRow('Present', attDaysText(am.present)) + sumRow('Absent', attDaysText(am.absent)) +
        (am.leave ? sumRow('Leave', attDaysText(am.leave) + ' (' + attDaysText(pf.paidLeave) + ' paid' + (pf.unpaidLeave ? ', ' + attDaysText(pf.unpaidLeave) + ' unpaid' : '') + ')') : '') +
        (am.late ? sumRow('Late marks', am.late + (pf.lateCut ? ' (' + attDaysText(pf.lateCut) + ' cut)' : '')) : '') +
        (am.offDays ? sumRow('Weekly offs and holidays', attDaysText(am.offDays) + (p.type === 'monthly' ? ', paid' : '')) : '') +
        (am.extra ? sumRow('Worked on a day off', attDaysText(am.extra) + ', paid extra') : '') +
        (am.preJoin && p.type === 'monthly' ? sumRow('Before joining', attDaysText(am.preJoin)) : '') +
        (am.otMin ? sumRow('Overtime', hoursText(am.otMin * 60000) + ' = ' + money(pf.otPay)) : '') +
        (p.type === 'monthly' ? sumRow('<b>Days cut</b>', '<b>' + attDaysText(pf.cut) + '</b>') : sumRow('<b>Days paid</b>', '<b>' + attDaysText(pf.paidDays) + '</b>')) +
        '<p class="hint" style="margin:0">To change these, fix the attendance. Rules: ' + attDaysText(r.paidLeave) + ' paid leave a month' + (r.lateEvery ? ', half day cut every ' + r.lateEvery + ' late' : '') + '.</p></div>';
    var rupee = function (id, label, val, hint) { return field(id, label, '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="' + id + '" data-in="salCalc" inputmode="decimal" autocomplete="off" value="' + val + '"></div>', hint); };
    return { autofocus: true, title: esc(st.name) + ', ' + monthName(ym), body: '<form class="form" data-submit="salary" novalidate>' +
      '<p class="t2" style="margin:0">' + payText(st) + '</p>' + unitsField +
      rupee('sl-bonus', 'Bonus', '', 'Festival bonus or incentive. Overtime is already added from attendance.') +
      rupee('sl-ded', 'Other deduction', '', '') + field('sl-dedwhy', 'Reason for deduction', '<input class="input" id="sl-dedwhy" maxlength="80" autocomplete="off">') +
      (due ? rupee('sl-adv', 'Cut from advance', E.paiseToDecimal(Math.min(due, p.type === 'monthly' ? p.ratePaise : due)), 'Still to recover: ' + money(due) + '.') : '') +
      '<div class="field"><label for="sl-method">Paid by</label><select class="input" id="sl-method">' + Object.keys(PAY_METHODS).map(function (k) { return '<option value="' + k + '">' + PAY_METHODS[k] + '</option>'; }).join('') + '</select></div>' +
      field('sl-note', 'Note (optional)', '<input class="input" id="sl-note" maxlength="120" autocomplete="off">') +
      '<div class="sumrow"><span>Earned</span><span id="sl-earned">–</span></div><div class="sumrow"><span><b>To pay now</b></span><span id="sl-net"><b>–</b></span></div>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Pay and save slip</button>' +
      '<p class="hint" style="margin:0">A saved slip can’t be edited. Fix a mistake with a bonus or deduction next month.</p></form>' };
  };
  function salRefresh() {
    var a = UI.sheet && UI.sheet.args, form = sheetRoot.querySelector('form[data-submit=salary]');
    if (!a || !form) return;
    var c = salaryCalc(staffById(a.id), a.month, form);
    var e1 = document.getElementById('sl-earned'), e2 = document.getElementById('sl-net');
    if (e1) e1.textContent = c.bad ? '–' : money(c.earned);
    if (e2) e2.innerHTML = '<b>' + (c.bad ? '–' : money(c.net)) + '</b>';
    sheetErr(c.bad || '');
  }
  INP.salCalc = function () { salRefresh(); };
  SUB.salary = function (form) {
    if (!isOwner()) return sheetErr('Only the owner can pay salaries.');
    var a = UI.sheet.args, st = staffById(a.id); if (!st) return;
    if (slipFor(st.id, a.month)) return sheetErr('This month is already paid.');
    var c = salaryCalc(st, a.month, form);
    if (c.bad) return sheetErr(c.bad);
    var method = form.querySelector('#sl-method').value; if (!PAY_METHODS[method]) return sheetErr('Choose how you paid.');
    var at = nowIso(), id = uid();
    var slip = { id: id, staffId: st.id, name: st.name, role: st.role, month: a.month, payType: c.type, ratePaise: st.pay.ratePaise, daysInMonth: daysIn(a.month), presentDays: presentDays(st.id, a.month), absentDays: c.pf.am.absent, leaveDays: c.pf.am.leave, paidLeave: c.pf.paidLeave, lates: c.pf.am.late, lateCut: c.pf.lateCut, offDays: c.pf.am.offDays, extraDays: c.pf.am.extra, otMin: c.pf.am.otMin, otPaise: c.pf.otPay,
      units: c.units, earnedPaise: c.earned, bonusPaise: c.bonus, deductPaise: c.ded, deductReason: c.dedWhy, advancePaise: c.adv, netPaise: c.net, method: method, paidAt: at, note: c.note, by: UI.user ? UI.user.name : '' };
    S.salaries.push(slip);
    var ops = [kvOp('salaries')];
    if (c.adv) { S.advances.push({ id: uid(), staffId: st.id, name: st.name, kind: 'recovered', amountPaise: c.adv, at: at, note: 'From ' + monthName(a.month) + ' salary', salaryId: id }); ops.push(kvOp('advances')); }
    if (c.net) { S.expenses.push({ id: uid(), at: at, amountPaise: c.net, category: 'Staff wages', paid: true, method: method, supplier: st.name, note: 'Salary ' + monthName(a.month), salaryId: id, by: UI.user ? UI.user.name : '' }); ops.push(kvOp('expenses')); }
    ops.push(auditOp('Salary paid', st.name + ', ' + monthName(a.month) + ': earned ' + money(c.earned) + (c.bonus ? ', bonus ' + money(c.bonus) : '') + (c.ded ? ', deduction ' + money(c.ded) + ' (' + c.dedWhy + ')' : '') + (c.adv ? ', advance cut ' + money(c.adv) : '') + ', paid ' + money(c.net) + ' by ' + PAY_METHODS[method]));
    persist(ops);
    closeSheet(true); render(); toast('Salary saved. ' + money(c.net) + ' paid to ' + st.name + '.');
  };
  ACT.slipPrint = function (el) {
    var s = (S.salaries || []).filter(function (x) { return x.id === el.dataset.arg; })[0];
    if (!s) return;
    if (!isOwner() && !(UI.user && UI.user.id === s.staffId)) return toast('You can only print your own slip.');
    var unitsTxt = s.payType === 'hourly' ? hoursText(s.units * 60000) : s.payType === 'daily' ? attDaysText(s.units) : attDaysText(s.units) + ' cut';
    var h = '<div class="r-center r-big">' + esc(S.settings.shop.name) + '</div><div class="r-center">Salary slip, ' + monthName(s.month) + '</div><div class="r-hr"></div>' +
      rRow('Name', esc(s.name)) + rRow('Role', ROLE_LABEL[s.role] || '') + rRow('Pay', money(s.ratePaise) + (s.payType === 'daily' ? '/day' : s.payType === 'hourly' ? '/hour' : '/month')) +
      rRow('Days present', attDaysText(s.presentDays) + ' of ' + s.daysInMonth) + (s.absentDays != null ? rRow('Days absent', attDaysText(s.absentDays)) : '') + (s.leaveDays ? rRow('Leave', attDaysText(s.leaveDays) + ' (' + attDaysText(s.paidLeave || 0) + ' paid)') : '') +
      (s.lates ? rRow('Late marks', s.lates + (s.lateCut ? ', ' + attDaysText(s.lateCut) + ' cut' : '')) : '') + (s.offDays ? rRow('Offs and holidays', attDaysText(s.offDays)) : '') + (s.extraDays ? rRow('Extra days', attDaysText(s.extraDays)) : '') +
      (s.otMin ? rRow('Overtime', hoursText(s.otMin * 60000) + ', ' + money(s.otPaise || 0)) : '') + rRow(s.payType === 'monthly' ? 'Unpaid leave' : 'Worked', unitsTxt) + '<div class="r-hr"></div>' +
      rRow('Earned', money(s.earnedPaise)) + (s.bonusPaise ? rRow('Bonus', money(s.bonusPaise)) : '') + (s.deductPaise ? rRow('Deduction', '− ' + money(s.deductPaise)) : '') +
      (s.deductReason ? '<div class="r-small">' + esc(s.deductReason) + '</div>' : '') + (s.advancePaise ? rRow('Advance cut', '− ' + money(s.advancePaise)) : '') +
      '<div class="r-hr"></div>' + rRow('<b>Paid</b>', '<b>' + money(s.netPaise) + '</b>') + rRow('By', PAY_METHODS[s.method]) + rRow('On', fmtDate(s.paidAt)) +
      '<div class="r-hr"></div><div class="r-small">Signature: ____________________</div>';
    printHtml(h);
  };

  // --- all salaries for a month ---
  ACT.payMonth = function (el) { var n = monthShift(UI.payMonth || monthKey(), +el.dataset.arg); if (n > monthKey()) return; UI.payMonth = n; render(); };
  SCREENS.payroll = function () {
    setTop('surface');
    var ym = UI.payMonth || monthKey();
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Salaries</h1></div>';
    if (!isOwner()) return '<div class="screen">' + banner() + head + '<div class="content"><p class="empty">Only the owner can see salaries.</p></div></div>';
    var paid = 0, adv = 0, other = 0;
    // Wages paid through Add expense with "Paid to" (owner request 6 Dec 2026). Salaries paid on this page are
    // saved without a staff tag on their expense, so nothing is counted twice.
    var wageOf = function (id) { return (S.expenses || []).filter(function (e) { return e.staffId === id && e.paid !== false && e.at && dayKeyOf(e.at).slice(0, 7) === ym; }).reduce(function (t, e) { return t + e.amountPaise; }, 0); };
    var rows = S.staff.map(function (st) {
      var s = slipFor(st.id, ym), due = advanceDue(st.id), w = wageOf(st.id);
      if (s) paid += s.netPaise; adv += due; other += w;
      return '<div class="li"><span class="aic ' + (s ? 'good' : w ? 'good' : 'info') + '" aria-hidden="true">' + ic(s || w ? 'check' : 'receipt', 22) + '</span><span class="grow"><span class="t1">' + esc(st.name) + '</span>' +
        '<span class="t2">' + payText(st) + ' · ' + attDaysText(presentDays(st.id, ym)) + ' present' + (due ? ' · advance ' + money(due) : '') + (s ? ' · paid ' + money(s.netPaise) : '') + (w ? ' · wages paid ' + money(w) : '') + '</span></span>' +
        (s ? '<button class="link" data-act="slipPrint" data-arg="' + s.id + '">Print</button>' : '<button class="link" data-act="salaryOpen" data-arg="' + st.id + '">Pay</button>') + '</div>';
    }).join('');
    return '<div class="screen">' + banner() + head + '<div class="content">' +
      '<div class="btnrow"><button class="btn btn-soft" data-act="payMonth" data-arg="-1" aria-label="Previous month">' + ic('back', 20, 2) + '</button><span class="t1 flex1" style="text-align:center;align-self:center">' + monthName(ym) + '</span>' +
      '<button class="btn btn-soft" data-act="payMonth" data-arg="1" aria-label="Next month"' + (ym >= monthKey() ? ' disabled' : '') + '><span style="display:inline-flex;transform:rotate(180deg)">' + ic('back', 20, 2) + '</span></button></div>' +
      '<div class="card">' + sumRow('Salaries paid', money(paid)) + (other ? sumRow('Wages paid from expenses', money(other)) + sumRow('Total paid to staff', money(paid + other)) : '') + sumRow('Advances still to recover', money(adv)) + '</div>' +
      '<div class="panel">' + rows + '</div>' +
      '<p class="hint" style="margin:0">Salaries and advances are also saved as Staff wages expenses, so your cash and reports match.</p></div></div>';
  };

  // --- NFC tags (Chrome on Android only) ---
  // A tag's serial number is stored only as a hash. Tags can be copied, so treat a tap as a quick check-in, not proof.
  function nfcSupported() { return 'NDEFReader' in window; }
  function nfcHash(serial) { return hashStaff(S.settings.device.series || 'kiro', 'nfc:' + String(serial).toLowerCase(), 'card-id'); }
  var NFC = { reader: null, abort: null };
  function nfcStop() { if (NFC.abort) { try { NFC.abort.abort(); } catch (e) {} } NFC.abort = null; NFC.reader = null; UI.nfcMode = null; }
  function nfcStart(onSerial) {
    nfcStop();
    if (!nfcSupported()) return Promise.reject(new Error('nosupport'));
    var r = new window.NDEFReader(), ab = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    NFC.reader = r; NFC.abort = ab;
    r.onreading = function (ev) { onSerial(ev.serialNumber || ''); };
    r.onreadingerror = function () { toast('Couldn’t read that tag. Hold it still and try again.'); };
    return r.scan(ab ? { signal: ab.signal } : undefined);
  }
  function nfcError(e) {
    nfcStop(); render();
    if (e && e.message === 'nosupport') return toast('This phone or browser can’t read NFC. Use Chrome on an Android phone with NFC on.');
    if (e && e.name === 'NotAllowedError') return toast('NFC permission was refused. Allow NFC for this site and try again.');
    toast('NFC couldn’t start here. Open KIRO directly in Chrome on Android.');
  }
  ACT.nfcLink = function () {
    if (!need('staff', 'Only an owner or manager can link tags.')) return;
    var st = staffById(UI.personId); if (!st) return;
    openSheet('nfcLink', { id: st.id });
    nfcStart(function (serial) {
      if (!(UI.sheet && UI.sheet.name === 'nfcLink')) { nfcStop(); return; }
      if (!serial) return toast('This tag has no serial number. Try another tag.');
      nfcHash(serial).then(function (h) {
        var other = S.staff.filter(function (x) { return x.nfc === h && x.id !== st.id; })[0];
        if (other) { toast('This tag is already linked to ' + other.name + '.'); return; }
        st.nfc = h; nfcStop();
        persist([kvOp('staff'), auditOp('NFC tag linked', st.name)]);
        closeSheet(true); render(); toast('Tag linked to ' + st.name + '.');
      });
    }).catch(function (e) { closeSheet(true); nfcError(e); });
  };
  SHEETS.nfcLink = function (a) {
    var st = staffById(a.id);
    return { title: 'Link a tag', body: '<p class="t1" style="margin:0">Hold ' + esc(st ? st.name : '') + '’s NFC tag or card at the back of this phone.</p><p class="t2" style="margin:0">Waiting for a tag…</p>' +
      '<button class="btn btn-outline block" data-act="nfcCancel">Cancel</button>' };
  };
  ACT.nfcCancel = function () { nfcStop(); closeSheet(true); render(); };
  // Check-in point: leave this screen open at the counter. Each tap checks that person in, or out if already in.
  function nfcPunch(serial) {
    if (UI.screen !== 'nfc' || UI.nfcMode !== 'run') { nfcStop(); return; }
    nfcHash(serial).then(function (h) {
      var st = S.staff.filter(function (x) { return x.nfc === h; })[0];
      if (!st) { UI.nfcLast = { ok: false, text: 'Unknown tag. Ask the manager to link it.' }; render(); return; }
      var last = UI.nfcSeen && UI.nfcSeen[st.id];
      if (last && Date.now() - last < 60000) { UI.nfcLast = { ok: true, text: st.name + ', you just tapped. Wait a minute to tap again.' }; render(); return; }
      UI.nfcSeen = UI.nfcSeen || {}; UI.nfcSeen[st.id] = Date.now();
      var open = openAttendance(st.id), at = nowIso();
      if (open) { open.out = at; UI.nfcLast = { ok: true, text: st.name + ' checked out at ' + tFmt.format(new Date(at)) + '. Worked ' + hoursText(Date.parse(at) - Date.parse(open.in)) + '.' }; }
      else { S.attendance.push({ id: uid(), staffId: st.id, name: st.name, in: at, out: null, device: S.settings.device.name, via: 'nfc' }); UI.nfcLast = { ok: true, text: st.name + ' checked in at ' + tFmt.format(new Date(at)) + '.' }; }
      persist([kvOp('attendance')]);
      render();
    });
  }
  ACT.nfcRun = function () {
    if (!need('staff', 'Only an owner or manager can start the check-in point.')) return;
    UI.nfcLast = null;
    nfcStart(nfcPunch).then(function () { UI.nfcMode = 'run'; render(); }).catch(nfcError);
  };
  ACT.nfcHalt = function () { nfcStop(); render(); };
  SCREENS.nfc = function () {
    setTop('surface');
    var linked = S.staff.filter(function (x) { return x.nfc; });
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>NFC check-in</h1></div>';
    var body;
    if (!nfcSupported()) {
      body = '<div class="card"><h2 class="h2" style="margin:0">This phone can’t read NFC here</h2><p class="t2" style="margin:0">NFC works in Chrome on an Android phone with NFC switched on, with KIRO opened directly as its own page. It doesn’t work on iPhone. Staff can still check in with their PIN.</p></div>';
    } else if (UI.nfcMode === 'run') {
      var l = UI.nfcLast;
      body = '<div class="card" style="text-align:center;gap:14px"><span class="aic ' + (l ? (l.ok ? 'good' : 'bad') : 'info') + '" style="margin:0 auto" aria-hidden="true">' + ic(l && !l.ok ? 'clock' : 'check', 28) + '</span>' +
        '<p class="t1" style="margin:0;font-size:22px" aria-live="polite">' + esc(l ? l.text : 'Tap your tag at the back of this phone') + '</p></div>' +
        '<button class="btn btn-outline block" data-act="nfcHalt">Stop check-in point</button>';
    } else {
      body = '<div class="card"><p class="t2" style="margin:0">Leave this phone at the counter. Each person taps their tag to check in, and taps again to check out.</p>' +
        sumRow('People with a tag', linked.length + ' of ' + S.staff.length) +
        '<button class="btn btn-primary block" data-act="nfcRun"' + (linked.length ? '' : ' disabled') + '>' + ic('device', 20) + 'Start check-in point</button>' +
        (linked.length ? '' : '<p class="hint" style="margin:0">First link a tag: Staff and PINs → Details → Link NFC tag.</p>') + '</div>';
    }
    return '<div class="screen">' + banner() + head + '<div class="content">' + body + '<p class="hint" style="margin:0">Tags can be copied, so a tap is a quick check-in, not proof. Check Team today and the activity log.</p></div></div>';
  };

  // ----- sign-in and staff -----
  // Sign-in: split screen. Left: who is working; right: a KIRO-red panel with banknote line art. Phones stack them.
  var AUTH_ART = null;
  SCREENS.signin = function () {
    setTop('brand');
    var list = pinListStaff().map(function (st) {
      return '<button class="li auth-who" data-act="staffPick" data-arg="' + st.id + '"><span class="auth-av" aria-hidden="true">' + esc(initials(st.name)) + '</span><span class="grow"><span class="t1">' + esc(st.name) + '</span><span class="t2">' + ROLE_LABEL[st.role] + '</span></span>' + ic('chevron', 20) + '</button>';
    }).join('');
    // PC / laptop (owner request 4 Dec 2026): a full-page layout. A black panel on the left with the logo, shop and
    // today's date; on the right everyone as a grid of cards. Phones keep the single card below.
    var now = new Date();
    var day = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    var cards = pinListStaff().map(function (st) {
      return '<button class="aw-card" data-act="staffPick" data-arg="' + st.id + '" data-role="' + st.role + '"><span class="aw-av" aria-hidden="true">' + esc(initials(st.name)) + '</span><span class="aw-t"><span class="aw-n">' + esc(st.name) + '</span><span class="aw-r">' + ROLE_LABEL[st.role] + '</span></span><span class="aw-go" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span></button>';
    }).join('');
    var pc = '<aside class="aw-side aw-side-mos">' + kiroMosaic(16, 4) +
      '<div class="aw-mid"><p class="aw-kick">' + esc(day) + '</p><p class="aw-big">Welcome back</p><p class="aw-shop">' + esc(S.settings.shop.name) + '</p></div>' +
      '<p class="aw-foot">Each person signs in with their own PIN and sees only what their role allows.</p></aside>' +
      '<section class="aw-main"><div class="aw-head"><h2 class="aw-h">Who is working now?</h2><p class="aw-sub">Click your name, then enter your PIN.</p></div>' +
      '<div class="aw-grid">' + cards + '</div></section>';
    // Only one of the two layouts is drawn, so every name button exists once.
    if (sideOn()) return '<div class="screen auth-screen">' + banner() + '<div class="aw-pc">' + pc.replace('<h2 class="aw-h">', '<h1 class="aw-h" tabindex="-1">').replace('</h2>', '</h1>') + '</div></div>';
    // Mosaic band on top (owner request 17 Dec 2026); its badge carries the logo, so the small logo is not repeated.
    return '<div class="screen auth-screen auth-mos">' + banner() + kiroMosaic(144) + '<div class="auth">' +
      '<section class="auth-form">' +
      '<div class="auth-head"><h1 tabindex="-1">Welcome back</h1><p class="t2">' + esc(S.settings.shop.name) + ' · Who is working now?</p></div>' +
      '<div class="auth-list">' + list + '</div>' +
      '<p class="hint">Tap your name and enter your own PIN. You see only what your role allows.</p></section>' +
      // red KIRO card removed (owner request 29 Nov 2026)
      '</div></div>';
  };
  ACT.staffPick = function (el) { openSheet('staffPin', { id: el.dataset.arg }); };
  SHEETS.staffPin = function (a, st) {
    var who = staffById(a.id);
    if (!who) return { title: 'Sign in', body: '<p style="margin:0">This person was removed.</p>' };
    return { autofocus: true, title: esc(who.name), body: '<form class="form" data-submit="staffPin" novalidate>' +
      '<p class="t2" style="margin:0">' + ROLE_LABEL[who.role] + '. Enter your PIN.</p>' +
      field('sp-pin', 'PIN', '<input class="input" id="sp-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
      '<span class="err" id="sheet-err" role="alert">' + (st.msg ? esc(st.msg) : '') + '</span><button class="btn btn-primary block" type="submit">Sign in</button></form>' };
  };
  SUB.staffPin = function (form) {
    var a = UI.sheet && UI.sheet.args;
    var who = a && staffById(a.id);
    if (!who) return;
    var pin = form.querySelector('#sp-pin').value;
    var sheet = UI.sheet;
    hashStaff(who.salt, pin, who.hash).then(function (h) {
      if (UI.sheet !== sheet) return;
      if (h === who.hash) {
        if (pinIsOld(who.hash)) hashStaff(who.salt, pin).then(function (nh) { who.hash = nh; persist([kvOp('staff')]); });
        UI.tries[who.id] = 0;
        // Chains: only at an outlet this person works at (owner request 17 Dec 2026).
        if (!enterOutlet(who)) { persist([auditOp('Sign-in refused', who.name + ' is not set up for ' + (siOutlet() || {}).name)]); return sheetErr('You are not set up for ' + (siOutlet() || {}).name + '. Ask your manager.'); }
        if (!attGateCheck(who, sheetErr)) return;   // attendance lock
        UI.user = { id: who.id, name: who.name, role: who.role };
        // No second splash after signing in (owner request 29 Nov 2026): the dashboard opens straight away and only the total flips in.
        closeSheet(true);
        UI.screen = homeFor();
        UI.scrollTop = true;
        persist([auditOp('Signed in', ROLE_LABEL[who.role])]);
        render();
        // No mobile and password yet (shops from before 17 Dec 2026): ask once, they can say Later.
        if (!who.pwHash) setTimeout(function () { openSheet('loginSet', { id: who.id, first: true }); }, 400);
        return;
      }
      UI.tries[who.id] = (UI.tries[who.id] || 0) + 1;
      var wrong = auditOp('Wrong PIN', ROLE_LABEL[who.role] + ' PIN tried');
      wrong.value.by = who.name;   // record the person whose PIN was tried, not whoever is on the device
      persist([wrong]);
      if (UI.tries[who.id] >= 5) { closeSheet(); toast('Too many wrong PINs. Ask the manager.'); return; }
      sheet.state.msg = 'That PIN is wrong. Try again.';
      renderSheet();
    }).catch(function (e) { sheetErr(e.message); });
  };
  ACT.signOut = function () {
    persist([auditOp('Signed out', UI.user ? UI.user.name : '')]);
    UI.user = null;
    UI.screen = 'signin';
    UI.orderId = null;
    UI.scrollTop = true;
    closeSheet(true);
    render();
  };

  SCREENS.staff = function () {
    setTop('surface');
    var rows = S.staff.map(function (st) {
      var me = UI.user && UI.user.id === st.id;
      var rl = ROLE_LOOK[st.role] || ['user', '#64748B'];
      return '<div class="li staff-row"><span class="role-ic" style="--rk:' + rl[1] + '" aria-hidden="true">' + ic(rl[0], 22, 2.1) + '</span><span class="grow"><span class="t1">' + esc(st.name) + (me ? ' (you)' : '') + '</span><span class="t2">' + jobText(st) + '</span></span>' +
        '<button class="link" data-act="personOpen" data-arg="' + st.id + '" aria-label="Details for ' + esc(st.name) + '">Details</button>' +
        (me ? '' : '<button class="link danger" data-act="staffRemove" data-arg="' + st.id + '" aria-label="Remove ' + esc(st.name) + '">Remove</button>') + '</div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Staff</h1></div>' +
      '<div class="content">' + (staffMode() ? (function () { var pl = curPlan(), n = loginStaff().length, full = n >= pl.users;
        return '<div class="plan-strip' + (full ? ' full' : '') + '"><span class="grow"><span class="t1">' + n + ' of ' + pl.users + ' users · ' + pl.name + ' plan</span><span class="t2">' + (full ? 'Your plan is full. Move up to add more people.' : (pl.users - n) + ' more ' + (pl.users - n === 1 ? 'person' : 'people') + ' can be added.') + '</span></span>' +
          (can('settings') ? '<button class="btn btn-soft" data-act="goto" data-arg="plan">See plans</button>' : '') + '</div>'; })() : '') +
      '<button class="btn btn-primary block" data-act="staffAdd">' + ic('plus', 20, 2.2) + 'Add a person</button>' +
      (rows ? '<div class="panel">' + rows + '</div>' : '<p class="empty">Nobody added yet. Add yourself first, as the owner.</p>') +
      roleAccessHtml() +
      '<p class="hint">Staff sign in with their own PIN. Cooks and helpers need no login.</p>' +
      '<p class="hint">A PIN is a light lock. Keep backups private.</p></div></div>';
  };
  function roleAccessHtml() {
    var roles = ['manager', 'cashier', 'waiter', 'kitchen'], r = roles.indexOf(UI.permRole) >= 0 ? UI.permRole : 'cashier';
    var mine = isOwner(), have = rolePerms(r), custom = !!(S.settings.rolePerms && S.settings.rolePerms[r]);
    var tabs = roles.map(function (x) { var m = ROLE_LOOK[x];
      return '<button type="button" class="ra-tab" style="--rk:' + m[1] + '" data-act="permRole" data-arg="' + x + '" aria-pressed="' + (x === r) + '"><span class="role-ic" aria-hidden="true">' + ic(m[0], 18, 2.2) + '</span>' + ROLE_LABEL[x] + '</button>'; }).join('');
    var rows = PERM_INFO.filter(function (pi) { return !((pi[0] === 'kot' || pi[0] === 'kitchen') && !kitchenOn()) && !(pi[0] === 'takeaway' && !tablesOn()); }).map(function (pi) {
      var on = pi[0] === 'takeaway' ? !((S.settings.takeawayOff || {})[r]) : have.indexOf(pi[0]) >= 0;
      return '<button type="button" class="li ra-row" data-act="permToggle" data-arg="' + pi[0] + '" role="switch" aria-checked="' + on + '"' + (mine ? '' : ' disabled') + '>' +
        '<span class="aic" aria-hidden="true">' + ic(pi[1], 20) + '</span><span class="grow"><span class="t1">' + pi[2] + '</span></span>' +
        '<span class="sw' + (on ? ' on' : '') + '" aria-hidden="true"><i></i></span></button>';
    }).join('');
    return '<section class="ra" style="--rk:' + ROLE_LOOK[r][1] + '"><h2 class="h2" style="margin:0">What each role can see</h2>' +
      '<p class="t2" style="margin:0">' + (mine ? 'Off = hidden for that role. The owner sees all.' : 'Only the owner can change these.') + '</p>' +
      '<div class="ra-tabs" role="group" aria-label="Role">' + tabs + '</div>' +
      '<div class="panel">' + rows + '</div>' +
      (mine && custom ? '<button class="btn btn-soft block" data-act="permReset">Back to the standard ' + ROLE_LABEL[r] + ' access</button>' : '') + '</section>';
  }
  ACT.permRole = function (el) { UI.permRole = el.dataset.arg; render(); };
  ACT.permToggle = function (el) {
    if (!isOwner()) return toast('Only the owner can change what each role can see.');
    var r = ['manager', 'cashier', 'waiter', 'kitchen'].indexOf(UI.permRole) >= 0 ? UI.permRole : 'cashier', p = el.dataset.arg;
    if (p === 'takeaway') {
      var off = S.settings.takeawayOff = S.settings.takeawayOff || {}; off[r] = !off[r];
      persist([kvOp('settings'), auditOp('Role access changed', ROLE_LABEL[r] + ': Takeaway and delivery orders ' + (off[r] ? 'off' : 'on'))]);
      return render();
    }
    var cur = rolePerms(r).slice(), i = cur.indexOf(p), on = i < 0;
    if (on) cur.push(p); else cur.splice(i, 1);
    S.settings.rolePerms = S.settings.rolePerms || {};
    S.settings.rolePerms[r] = cur;
    var info = PERM_INFO.filter(function (x) { return x[0] === p; })[0];
    persist([kvOp('settings'), auditOp('Role access changed', ROLE_LABEL[r] + ': ' + (info ? info[2] : p) + (on ? ' on' : ' off'))]);
    render();
  };
  ACT.permReset = function () {
    if (!isOwner()) return;
    var r = UI.permRole || 'cashier';
    if (S.settings.rolePerms) delete S.settings.rolePerms[r];
    persist([kvOp('settings'), auditOp('Role access reset', ROLE_LABEL[r])]);
    render(); toast(ROLE_LABEL[r] + ' is back to the standard access.');
  };
  ACT.staffAdd = function () {
    openSheet('staffEdit');
  };
  ACT.planFromSheet = function () { closeSheet(true); go('plan'); };
  // Counters (screen is drawn in SCREENS.counter).
  ACT.counterAdd = function () {
    if (!need('settings', 'Only the owner or a manager can add counters.')) return;
    var list = shopCounters(), pl = effPlan();
    if (list.length >= pl.users) return toast('Your ' + pl.name + ' plan has ' + pl.users + ' counter' + (pl.users === 1 ? '' : 's') + '.');
    openSheet('counterEdit', { id: null });
  };
  ACT.counterEdit = function (el) { if (!need('settings', 'Only the owner or a manager can change counters.')) return; openSheet('counterEdit', { id: el.dataset.arg }); };
  SHEETS.counterEdit = function (a) {
    var list = shopCounters(), c = a.id ? list.filter(function (x) { return x.id === a.id; })[0] : null;
    var name = c ? c.name : 'Counter ' + (list.length + 1), series = c ? c.series : nextSeries(list);
    var mine = c && c.series === S.settings.device.series;
    return { title: c ? 'Edit counter' : 'Add a counter', body: '<form class="form" data-submit="counterEdit" novalidate>' +
      field('ce-name', 'Counter name', '<input class="input" id="ce-name" maxlength="30" autocomplete="off" value="' + esc(name) + '">') +
      field('ce-series', 'Bill series', '<input class="input" id="ce-series" maxlength="4" autocapitalize="characters" autocomplete="off" value="' + esc(series) + '">', 'A short code at the start of every bill number from this counter, like A2.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">' + (c ? 'Save' : 'Add counter') + '</button>' +
      (c && !mine && list.length > 1 ? '<button type="button" class="btn btn-soft block" data-act="counterRemove" data-arg="' + c.id + '">Remove this counter</button>' : '') + '</form>' };
  };
  SUB.counterEdit = function (form) {
    if (!can('settings')) return sheetErr('Only the owner or a manager can change counters.');
    var a = UI.sheet && UI.sheet.args, list = shopCounters(), pl = effPlan();
    var name = form.querySelector('#ce-name').value.trim().slice(0, 30), series = form.querySelector('#ce-series').value.trim().toUpperCase();
    if (!name) return sheetErr('Give the counter a name.');
    if (!E.valid.series(series)) return sheetErr('Use 1 to 4 capital letters or digits for the series, like A2.');
    var c = a.id ? list.filter(function (x) { return x.id === a.id; })[0] : null;
    if (list.some(function (x) { return x.series === series && x !== c; })) return sheetErr('Series ' + series + ' is already used by another counter. Each counter needs its own.');
    if (list.some(function (x) { return x.name.toLowerCase() === name.toLowerCase() && x !== c; })) return sheetErr('Another counter already has that name.');
    var ops;
    if (c) {
      var wasMine = c.series === S.settings.device.series, old = c.series;
      c.name = name; c.series = series;
      if (wasMine) { S.settings.device.name = name; S.settings.device.series = series; }
      ops = [kvOp('settings')].concat(old !== series ? [auditOp('Bill series changed', name + ': ' + old + ' to ' + series)] : []);
    } else {
      if (list.length >= pl.users) return sheetErr('Your ' + pl.name + ' plan has ' + pl.users + ' counter' + (pl.users === 1 ? '' : 's') + '.');
      list.push({ id: uid(), name: name, series: series });
      ops = [kvOp('settings'), auditOp('Counter added', name + ', series ' + series)];
    }
    persist(ops); closeSheet(true); render(); toast(c ? 'Saved.' : name + ' added.');
  };
  ACT.counterRemove = function (el) {
    if (!need('settings', 'Only the owner or a manager can remove counters.')) return;
    var list = shopCounters(), c = list.filter(function (x) { return x.id === el.dataset.arg; })[0];
    if (!c || c.series === S.settings.device.series) return;
    S.settings.counterList = list.filter(function (x) { return x !== c; });
    persist([kvOp('settings'), auditOp('Counter removed', c.name + ', series ' + c.series)]); closeSheet(true); render(); toast(c.name + ' removed.');
  };
  ACT.counterUse = function (el) {
    if (!need('settings', 'Only the owner or a manager can change this device’s counter.')) return;
    var c = shopCounters().filter(function (x) { return x.id === el.dataset.arg; })[0]; if (!c) return;
    var d = S.settings.device, old = d.name + ' (' + d.series + ')';
    d.name = c.name; d.series = c.series;
    persist([kvOp('settings'), auditOp('Bill series changed', 'This device: ' + old + ' to ' + c.name + ' (' + c.series + ')')]);
    render(); toast('This device now bills as ' + c.name + ', series ' + c.series + '.');
  };

  var ROLE_LOOK = {
    owner: ['crown', '#B45309', 'Everything, including plans and staff'],
    manager: ['briefcase', '#2563EB', 'Everything: staff, menu, voids, reports'],
    cashier: ['cash', '#16A34A', 'Bills, payments, expenses, credit'],
    waiter: ['utensils', '#7C3AED', 'Takes orders, sends KOTs, sees tables'],
    kitchen: ['pot', '#EA580C', 'Kitchen tickets only'],
    accountant: ['book', '#0F766E', 'Reports, accounts, expenses and credit. No billing or payments'],
    auditor: ['note', '#6D28D9', 'Looks at bills and reports. Cannot change anything'],
    inventory: ['pencil', '#A16207', 'Dishes, prices and stock. No billing or payments'],
    member: ['user', '#475569', 'No app login. Helper, cook, cleaner or driver: attendance and pay only']
  };
  SHEETS.staffEdit = function () {
    var first = !staffMode();
    var roles = first ? ['owner'] : allowedRoles();
    // Plan logins used up: people without a login can still be added (owner request 7 Dec 2026).
    var pl = effPlan(), full = !first && loginStaff().length >= pl.users, up = PLANS.filter(function (x) { return x.users > pl.users; })[0];
    if (full) roles = ['member'];
    return { autofocus: true, title: first ? 'Add yourself first' : 'Add a person', body: '<form class="form" data-submit="staffAdd" novalidate>' +
      (full ? '<div class="plan-strip full"><span class="grow"><span class="t1">All ' + pl.users + ' logins on the ' + pl.name + ' plan are used</span><span class="t2">You can still add team members without a login. For more logins, ' + (up && up.contact ? 'talk to us about the Custom plan.' : up ? 'move up to ' + up.name + '.' : 'remove someone who left.') + '</span></span>' +
        (can('settings') ? (up && up.contact ? '<button type="button" class="btn btn-soft" data-act="planContact">Contact us</button>' : up ? '<button type="button" class="btn btn-soft" data-act="planFromSheet">See plans</button>' : '') : '') + '</div>' : '') +
      (first ? '<p class="t2" style="margin:0">Start with the owner. Your PIN signs you in on this device from now on.</p>' : '') +
      field('sp-name', 'Name', '<input class="input" id="sp-name" maxlength="40" autocomplete="off">') +
      // Order (owner 20 Dec 2026): Name, Mobile number, then Role as a drop-down.
      field('sp-mobile', 'Mobile number', mobileInput('sp-mobile', ''), 'People with a login sign in with it. Also used for salary slips on WhatsApp.') +
      (function () {
        // No role picked in advance (owner 20 Dec 2026): the bar says "Choose a role" until one is tapped.
        var def = roles.length < 2 ? roles[0] : '', m0 = ROLE_LOOK[def] || ['user', '#8E8E93', 'Tap to pick what this person does'];
        var opts = roles.map(function (r) {
          var m = ROLE_LOOK[r], on = r === def;
          return '<label class="role-opt" style="--rk:' + m[1] + '"><input type="radio" name="sp-role" value="' + r + '"' + (on ? ' checked' : '') + '>' +
            '<span class="role-ic" aria-hidden="true">' + ic(m[0], 22, 2.1) + '</span><span class="role-t"><b>' + ROLE_LABEL[r] + '</b><em>' + m[2] + '</em></span>' +
            '<span class="role-tick" aria-hidden="true">' + ic('check', 16, 3) + '</span></label>';
        }).join('');
        return '<div class="field"><span class="flabel" id="sp-role-l">Role</span>' +
          (roles.length < 2 ? '<div class="role-list" role="radiogroup" aria-labelledby="sp-role-l">' + opts + '</div>'
          : '<details class="role-dd"><summary class="role-sum" style="--rk:' + m0[1] + '"><span class="role-ic" aria-hidden="true">' + ic(m0[0], 22, 2.1) + '</span><span class="role-t"><b>' + (def ? ROLE_LABEL[def] : 'Choose a role') + '</b><em>' + m0[2] + '</em></span><span class="role-chev" aria-hidden="true">' + ic('chevron', 20, 2.2) + '</span></summary>' +
            '<div class="role-list" role="radiogroup" aria-labelledby="sp-role-l">' + opts + '</div></details>') + '</div>';
      })() +
      '<div class="sp-job">' + field('sp-job', 'Work they do', '<input class="input" id="sp-job" maxlength="30" autocomplete="off" placeholder="For example: Cook, Helper, Cleaner, Driver">') + '</div>' +
      '<div class="sp-pin">' + field('sp-pw', 'Password', pwInput('sp-pw', 'new-password'), 'At least 8 characters. Mix letters and numbers.') +
      field('sp-new', 'Quick PIN (4 to 6 digits)', '<input class="input" id="sp-new" type="password" inputmode="numeric" maxlength="6" autocomplete="off">', 'Unlocks the screen during their shift.') + '</div>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save person</button></form>' };
  };
  SUB.staffAdd = function (form) {
    var name = form.querySelector('#sp-name').value.trim().slice(0, 40);
    var role = (form.querySelector('input[name="sp-role"]:checked') || {}).value || '';
    var a = form.querySelector('#sp-new').value, pw = ((form.querySelector('#sp-pw') || {}).value || '');
    var job = ((form.querySelector('#sp-job') || {}).value || '').trim().slice(0, 30), mobRaw = ((form.querySelector('#sp-mobile') || {}).value || '').trim(), mob = normMobile(mobRaw);
    if (!name) return sheetErr('Type the person’s name.');
    if (!role) { var dd = form.querySelector('.role-dd'); if (dd) dd.open = true; return sheetErr('Choose a role.'); }
    if (mobRaw && !mob) return sheetErr(isIN() ? 'Type a 10 digit mobile number.' : 'Type a valid mobile number.');
    if (role === 'member') {
      if (!staffMode()) return sheetErr('Add yourself as the owner first.');
      if (!can('staff')) return sheetErr('Only an owner or manager can add people.');
      var recM = { id: uid(), name: name, role: 'member', job: job, mobile: mob, joinedOn: todayKey(), createdAt: nowIso() };
      S.staff.push(recM);
      persist([kvOp('staff'), auditOp('Person added', name + ', team member' + (job ? ' (' + job + ')' : '') + ', no login')]);
      closeSheet(true); render(); toast(name + ' added.');
      return;
    }
    if (staffMode() && !can('staff')) return sheetErr('Only an owner or manager can add people.');
    if (allowedRoles().indexOf(role) < 0) return sheetErr('You cannot add that role.');
    if (staffMode() && role !== 'member' && loginStaff().length >= effPlan().users) return sheetErr('Your ' + effPlan().name + ' plan allows ' + effPlan().users + ' user' + (curPlan().users === 1 ? '' : 's') + '. Move up a plan to add more.');
    if (!mob) return sheetErr('Type their mobile number. They sign in with it.');
    if (mobileTaken(mob)) return sheetErr('Someone else already signs in with this mobile number.');
    var pwBad = pwProblem(pw, mob); if (pwBad) return sheetErr('Password: ' + pwBad);
    if (!/^\d{4,6}$/.test(a)) return sheetErr('Use a quick PIN of 4 to 6 digits.');
    if (/^(\d)\1+$/.test(a) || '01234567890'.indexOf(a) >= 0 || '9876543210'.indexOf(a) >= 0) return sheetErr('That quick PIN is too easy to guess. Avoid 1111 or 1234.');
    var salt = uid();
    Promise.all([hashStaff(salt, a), makePassword(pw)]).then(function (hh) {
      var h = hh[0], first = !staffMode();
      var rec = { id: uid(), name: name, role: role, salt: salt, hash: h, mobile: mob, pwSalt: hh[1].pwSalt, pwHash: hh[1].pwHash, pwAt: hh[1].pwAt, joinedOn: todayKey(), createdAt: nowIso() };
      // Chains: a new person works at this device's outlet; change it in Details → Works at.
      if (multiBranch() && role !== 'owner') rec.access = { all: false, areas: [], branches: [curBranch().id] };
      if (role !== 'owner' && S.settings.attGateAll) rec.attGate = true;   // attendance lock for everyone
      S.staff.push(rec);
      if (first) UI.user = { id: rec.id, name: rec.name, role: rec.role };
      persist([kvOp('staff'), auditOp('Person added', name + ', ' + ROLE_LABEL[role])]);
      closeSheet(true);
      if (first) { UI.screen = homeFor(); UI.scrollTop = true; }
      render();
      toast(name + ' added.' + (rec.access ? ' Works at ' + curBranch().name + '. Change it in Details.' : ''));
    }).catch(function (e) { sheetErr(e.message); });
  };
  ACT.staffRemove = function (el) {
    if (!need('staff', 'Only an owner or manager can remove people.')) return;
    var st = staffById(el.dataset.arg);
    if (!st) return;
    var owners = S.staff.filter(function (x) { return x.role === 'owner'; }).length;
    if (st.role === 'owner' && owners <= 1) return toast('Keep at least one owner.');
    S.staff = S.staff.filter(function (x) { return x !== st; });
    persist([kvOp('staff'), auditOp('Person removed', st.name)]);
    render();
    toast(st.name + ' removed.');
  };
