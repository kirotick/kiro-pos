  // ---------- Staff tips (owner request 18 Dec 2026) ----------
  // Each person can have their own UPI ID for tips. When "Tip QR for staff" is on (Payments), the printed bill carries a
  // UPI QR with no amount for the person chosen on the bill, or the team tip UPI ID. Tips never touch the bill total,
  // sales or reports: the customer pays them straight to the staff member's own UPI.
  var personTips = SCREENS.person;
  SCREENS.person = function () {
    var html = personTips(), st = staffById(UI.personId);
    if (!st || !isIN() || !can('staff')) return html;
    var card = '<div class="card tip-card"><h2 class="h2" style="margin:0">Tips</h2>' +
      sumRow('UPI ID for tips', st.tipUpi ? esc(st.tipUpi) : 'Not added') +
      '<button class="btn btn-outline block" data-act="tipUpiEdit" data-arg="' + st.id + '">' + ic('qr', 20) + (st.tipUpi ? 'Change tip UPI ID' : 'Add tip UPI ID') + '</button>' +
      (tipsOn() ? '' : '<span class="t2">Tip QR on bills is off. Turn it on in Settings → Payment methods.</span>') + '</div>';
    var at = html.indexOf('<div class="card"><h2 class="h2" style="margin:0">Work in ');
    return at > 0 ? html.slice(0, at) + card + html.slice(at) : html + card;
  };
  ACT.tipUpiEdit = function (el) { openSheet('tipUpi', { id: el.dataset.arg }); };
  SHEETS.tipUpi = function (a) {
    var st = staffById(a.id) || {};
    return { autofocus: true, title: 'Tip UPI ID for ' + esc(st.name || ''), body: '<form class="form" data-submit="tipUpi" novalidate><input type="hidden" id="tu-id" value="' + esc(st.id || '') + '">' +
      field('tu-vpa', 'Their UPI ID', '<input class="input" id="tu-vpa" maxlength="80" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(st.tipUpi || '') + '" placeholder="name@okaxis">',
        'Ask them to check it in their own UPI app. Leave empty to remove it.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>' };
  };
  SUB.tipUpi = function (form) {
    if (!can('staff')) return sheetErr('Only an owner or manager can change this.');
    var st = staffById(form.querySelector('#tu-id').value);
    if (!st) return sheetErr('This person was not found.');
    var v = form.querySelector('#tu-vpa').value.trim().toLowerCase();
    if (v && !E.valid.vpa(v)) return showErr('tu-vpa', 'This doesn’t look like a UPI ID. It looks like name@bank.');
    st.tipUpi = v;
    persist([kvOp('staff'), auditOp('Tip UPI ID ' + (v ? 'set' : 'removed'), st.name + (v ? ': ' + v : ''))]);
    closeSheet(true); render(); toast(v ? 'Saved. Bills can now carry a tip QR for ' + st.name + '.' : 'Tip UPI ID removed.');
  };
  // On the bill: who the tip QR is for.
  function tipPeople() { return (S.staff || []).filter(function (x) { return x.tipUpi && E.valid.vpa(x.tipUpi); }); }
  ACT.tipToPick = function () { openSheet('tipTo'); };
  SHEETS.tipTo = function () {
    var o = curOrder(), cur = (o && o.tipTo) || '';
    var rows = [['', 'Our team' + (S.settings.pay.tipUpi ? '' : ' (no team UPI ID yet)')]].concat(tipPeople().map(function (x) { return [x.id, x.name]; })).concat([['none', 'No tip QR on this bill']]);
    return { title: 'Tip QR on this bill', body: '<div class="optlist" role="radiogroup">' + rows.map(function (r) {
      return '<button class="opt" role="radio" data-act="tipToSet" data-arg="' + r[0] + '" aria-checked="' + (cur === r[0]) + '"><span>' + esc(r[1]) + '</span>' + (cur === r[0] ? ic('check', 18, 2.4) : '') + '</button>';
    }).join('') + '</div>' };
  };
  ACT.tipToSet = function (el) {
    var o = curOrder(); if (!o) return;
    o.tipTo = el.dataset.arg || '';
    persist([orderOp(o)]); closeSheet(true); openSheet('bill');
  };
  // The bill sheet gets one small row when tips are on.
  var billSheetTips = SHEETS.bill;
  SHEETS.bill = function (a) {
    var r = billSheetTips(a), o = curOrder();
    if (!o || !tipsOn() || !isIN() || !r || !r.body) return r;
    var who = o.tipTo === 'none' ? 'None on this bill' : (o.tipTo && staffById(o.tipTo) ? staffById(o.tipTo).name : 'Our team');
    var row = '<button type="button" class="tip-row" data-act="tipToPick">' + ic('qr', 18, 2) + '<span class="grow">Tip QR for <b>' + esc(who) + '</b></span>' + ic('chevron', 16, 2.4) + '</button>';
    var at = r.body.indexOf('<div class="bx-row">');
    r.body = at >= 0 ? r.body.slice(0, at) + row + r.body.slice(at) : row + r.body;
    return r;
  };
