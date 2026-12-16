  // ---------- inputs ----------
  var INP = {};
  // Amount box grows with the number, so ₹ always sits right beside it (owner, 7 Dec 2026).
  INP.expAmtFit = function (el) { if (!el.value) { el.style.width = ''; return; } el.style.width = '0px'; el.style.width = (el.scrollWidth + 6) + 'px'; };
  // Computer dashboard: bill search and filter (owner 16 Dec 2026)
  INP.kdQ = function (el) {
    UI.kdQ = el.value; var pos = el.selectionStart; render();
    var n = document.getElementById('kd-q'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }
  };
  INP.kdF = function (el) { UI.kdF = el.value; render(); };
  INP.setSearch = function (el) { UI.setQ = el.value; setSearchApply(); };
  INP.setupCountry = function (el) {
    var cc = el.value; UI.setupCountry = cc;
    var w = document.getElementById('setup-upi-wrap'); if (w) w.hidden = cc !== 'IN';
    var cw = document.getElementById('setup-cur-wrap'); if (cw) cw.hidden = cc !== 'ZZ';
    var sm = document.getElementById('setup-csum'); if (sm) sm.textContent = setupSummary(cc);
  };
  INP.crZoom = crZoomIn;
  INP.gbpClient = function (el) { gbpSaved().clientId = el.value.trim(); };
  INP.gbpLink = function (el) { gbpState().linkUrl = el.value; };
  INP.gbpReplyText = function (el) { gbpState().replyText = el.value; };
  INP.poId = function (el) { UI.po.orderId = el.value; if (UI.po.errs.id) { UI.po.errs.id = ''; showErr('po-id', ''); } };
  INP.poCust = function (el) { UI.po.customer = el.value; };
  INP.poQ = function (el) { UI.po.q = el.value; render(); };
  INP.poMarkup = function (el) {
    var po = UI.po; po.markup = el.value;
    var m = Number(el.value);
    if (!isNaN(m) && m >= 0 && m <= 100) po.lines.forEach(function (l) { l.pricePaise = poPrice(l.menuPaise, m); l.priceText = String(l.pricePaise / 100); });
    render();
  };
  INP.poPrice = function (el) {
    var l = UI.po.lines[Number(el.getAttribute('data-idx'))]; if (!l) return;
    l.priceText = el.value;
    var p = E.parseRupees(el.value);
    l.pricePaise = p == null ? -1 : p;  // -1 marks a price that could not be read
    render();
  };
  INP.poPartnerTotal = function (el) { UI.po.partnerTotal = el.value; render(); };
  INP.deskMenuQ = function (el) { UI.deskMenuQ = el.value; render(); };
  INP.cashInput = function (el) {
    var o = curOrder();
    var due = E.paymentState(billOf(o).total, o.payments).due;
    var t = el.value.trim() === '' ? null : E.parseRupees(el.value);
    var out = document.getElementById('cash-change');
    if (out) out.textContent = el.value.trim() !== '' && t == null ? 'Type the amount' + inCur() + ', like 500.' : changeText(t, due);
    showErr('cash-in', '');
  };
  INP.splitInput = function (el) {
    var v = el.value.trim() === '' ? null : E.parseRupees(el.value);
    var changed = (v || null) !== (UI.splitAmount || null);
    UI.splitAmount = v;
    if (changed && S.settings.pay.upiId) render();
  };
  INP.optNote = function (el) { UI.sheet.state.note = el.value; };
  INP.grams = function (el) {
    var g = parseInt(el.value, 10);
    if (UI.sheet.state.grams !== (isNaN(g) ? 0 : g)) { UI.sheet.state.auto = false; UI.sheet.state.fromScale = false; }
    UI.sheet.state.grams = isNaN(g) ? 0 : g;
    var it = itemById(UI.sheet.args.itemId);
    var out = document.getElementById('w-price');
    if (out) out.textContent = g > 0 && g <= 50000 ? E.qtyLabel({ unit: 'kg', qty: g / 1000 }) + ' costs ' + money(E.lineGrossPaise({ unitPricePaise: it.pricePaise, qty: g / 1000, addons: [] })) : 'Type the weight or tap one.';
  };
  INP.discVal = function (el) { UI.sheet.state.value = el.value; sheetErr(''); };
  INP.discReason = function (el) { UI.sheet.state.reason = el.value; };
  INP.editRow = function (el) {
    var p = el.dataset.arg.split(':');
    UI.sheet.state[p[0]][Number(p[1])][p[2]] = el.value;
  };
  INP.shiftOpening = function (el) { UI.shiftOpening = el.value.trim() === '' ? null : E.parseRupees(el.value); };
  INP.shiftCounted = function (el) {
    UI.shiftCounted = el.value.trim() === '' ? null : E.parseRupees(el.value);
    var sh = openShift(), e = document.getElementById('shift-diff');
    if (sh && e) e.textContent = UI.shiftCounted == null ? 'Type the cash you counted to see if it matches.' : 'Cash ' + diffWord(UI.shiftCounted - shiftCash(sh).expected) + '.';
  };
  INP.shiftNote = function (el) { UI.shiftNote = el.value; };
  INP.openCash = function (el) { UI.openCash = E.parseRupees(el.value) || 0; updateCashDiff(); };
  INP.countedCash = function (el) { UI.countedCash = el.value.trim() === '' ? null : E.parseRupees(el.value); updateCashDiff(); };
  function updateCashDiff() {
    var st = dayStats(todayKey());
    var expected = (UI.openCash || 0) + st.by.cash + st.repayCash - st.cashExp;
    var e1 = document.getElementById('cash-expected'), e2 = document.getElementById('cash-diff');
    if (e1) e1.textContent = money(expected);
    if (e2) e2.textContent = diffText(UI.countedCash == null ? null : UI.countedCash - expected);
  }

  var CH = {};
  CH.gbpLinkType = function (el) { gbpState().linkType = el.value; };
  CH.kdSection = function (el) { UI.kdSection = el.value; render(); };
  CH.stock = function (el) {
    var it = itemById(el.dataset.arg);
    it.inStock = el.checked;
    persist([kvOp('items'), auditOp(it.inStock ? 'Dish back in stock' : 'Dish marked sold out', it.name)]);
    render();
  };
  CH.serviceCharge = function (el) {
    var o = curOrder();
    o.serviceChargeOn = el.checked;
    saveOrder(o, el.checked ? [] : [auditOp('Service charge removed', whereOf(o), o)]);
    render();
  };
  CH.orderNote = function (el) { var o = curOrder(); o.note = el.value.trim().slice(0, 120); saveOrder(o); };
  CH.orderCaption = function (el) { var o = curOrder(); if (!o) return; var v = el.value.replace(/\s+/g, ' ').trim().slice(0, 30); if (v === (o.caption || '')) return; o.caption = v; saveOrder(o); render(); };

  // keep typed values when a form re-renders (switching a segment)
  var formDraft = null;
  function saveFormDraft() {
    formDraft = {};
    appEl.querySelectorAll('input, textarea, select').forEach(function (i) { if (i.id) formDraft[i.id] = i.type === 'checkbox' ? i.checked : i.value; });
  }
  function restoreFormDraft() {
    if (!formDraft) return;
    Object.keys(formDraft).forEach(function (id) { var i = document.getElementById(id); if (i) { if (i.type === 'checkbox') i.checked = formDraft[id]; else i.value = formDraft[id]; } });
    formDraft = null;
  }
  function keepItemForm() {
    var st = UI.sheet.state;
    st.draft = {};
    ['it-name', 'it-cat', 'it-price', 'it-cost', 'it-tax', 'it-code', 'it-hsn', 'it-bottle', 'it-ml'].forEach(function (id) { var i = document.getElementById(id); if (i) st.draft[id] = i.value; });
  }
  function restoreItemForm() {
    var d = UI.sheet && UI.sheet.state.draft;
    if (!d) return;
    Object.keys(d).forEach(function (id) { var i = document.getElementById(id); if (i) i.value = d[id]; });
  }
