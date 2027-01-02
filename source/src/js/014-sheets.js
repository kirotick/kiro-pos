  // ---------- sheets ----------
  var SHEETS = {};
  // Number keypad opens straight away for money boxes (owner, 7 Dec 2026). iPhone shows a keyboard only when focus
  // happens inside the tap itself, so we focus a hidden number box at once, then hand the keyboard to the real field.
  var KB_NOW = {};   // emptied 20 Dec 2026: no keyboard by itself except PIN / password
  function kbPrime(sel) {
    var pr = document.getElementById('kb-primer');
    if (!pr) { pr = document.createElement('input'); pr.id = 'kb-primer'; pr.type = 'text'; pr.setAttribute('inputmode', 'decimal'); pr.setAttribute('aria-hidden', 'true'); pr.tabIndex = -1;
      pr.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;pointer-events:none;'; document.body.appendChild(pr); }
    try { pr.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    var hand = function () { var f = document.querySelector('.sheet ' + sel); if (f && document.activeElement !== f) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } };
    setTimeout(hand, 0); setTimeout(hand, 380);
  }
  function openSheet(name, args) {
    var returnTo = document.activeElement;
    if (KB_NOW[name]) kbPrime(KB_NOW[name]);
    UI.sheet = { name: name, args: args || {}, state: {}, returnTo: returnTo };
    renderSheet(true);
  }
  // Background refreshes must not wipe what someone is typing (owner video 2 Jan 2027: the expense amount went back
  // to 0 and the ledger back to the first one a second after picking it, because a sync or table-call refresh redrew
  // the open form). Once a person types or picks anything in an open form, render() leaves that form alone; the
  // form's own buttons still redraw it, and a new form starts clean.
  var sheetDirty = false;
  document.addEventListener('input', function (ev) { if (sheetRoot.contains(ev.target)) sheetDirty = true; }, true);
  document.addEventListener('change', function (ev) { if (sheetRoot.contains(ev.target)) sheetDirty = true; }, true);
  function sheetKeep() { return sheetDirty && !!sheetRoot.querySelector('.sheet form'); }
  function renderSheet(first) {
    if (first) sheetDirty = false;
    if (!UI.sheet) { sheetRoot.innerHTML = ''; sheetDirty = false; return; }
    var def = SHEETS[UI.sheet.name](UI.sheet.args, UI.sheet.state);
    var active = document.activeElement, key = !first && sheetRoot.contains(active) ? focusKey(active) : null;
    var sel = null;
    try { if (key && typeof active.selectionStart === 'number') sel = [active.selectionStart, active.selectionEnd]; } catch (e) { sel = null; }
    var scroll = sheetRoot.querySelector('.sheet');
    var st = scroll ? scroll.scrollTop : 0;
    var ae = document.activeElement, typing = ae && ae.closest && ae.closest('.scrim') && /^(INPUT|TEXTAREA)$/.test(ae.tagName);
    var hasForm = /data-submit=/.test(def.body) && !def.noOk;
    sheetRoot.innerHTML = '<div class="scrim ws' + (first ? ' ws-enter' : '') + (UI.sheet.kbTop ? ' kb-top' : '') + (UI.sheet.kbTop && typing ? ' kb-typing' : '') + '" data-act="scrim"><div class="sheet' + (def.cls ? ' ' + def.cls : '') + '" role="dialog" aria-modal="true" aria-labelledby="sheet-title">' +
      '<div class="sheet-head ws-head"><button class="ws-btn" type="button" data-act="closeSheet" aria-label="Close">' + ic('x', 20, 2.2) + '</button><h2 id="sheet-title" tabindex="-1">' + def.title + '</h2>' +
      (hasForm ? '<button class="ws-btn ws-ok" type="button" data-act="sheetOk" aria-label="Save">' + ic('check', 21, 2.4) + '</button>' : '<span class="ws-btn ws-spacer" aria-hidden="true"></span>') + '</div>' + def.body + '</div></div>';
    if (first) try { document.documentElement.style.setProperty('--ws-oy', (window.scrollY || 0) + 'px'); } catch (e) { /* ignore */ }
    document.body.classList.add('sheet-on');
    if (window.KiroI18N) KiroI18N.apply(sheetRoot);
    var sh = sheetRoot.querySelector('.sheet');
    if (sh) sh.scrollTop = st;
    if (first) {
      // Only jump into a text box when typing is the whole point, so phones don't pop the keyboard up for nothing.
      var f = def.autofocus ? sheetRoot.querySelector('.sheet input, .sheet select, .sheet textarea') : null;
      if (!f || !kbAuto(f)) f = sheetRoot.querySelector('#sheet-title');
      if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    } else if (key) {
      var t = sheetRoot.querySelector(key);
      if (t) try { t.focus({ preventScroll: true }); if (sel && t.setSelectionRange) t.setSelectionRange(sel[0], sel[1]); } catch (e) { /* ignore */ }
    }
  }
  function closeSheet(silent) {
    if (!UI.sheet) return;
    var s = UI.sheet;
    UI.sheet = null;
    sheetRoot.innerHTML = '';
    document.body.classList.remove('sheet-on');
    if (s.args && s.args.resolve && !s.done) s.args.resolve(false);
    if (!silent && s.returnTo && document.body.contains(s.returnTo)) try { s.returnTo.focus(); } catch (e) { /* ignore */ }
  }
  function sheetErr(msg) {
    var el = sheetRoot.querySelector('#sheet-err');
    if (el) el.textContent = msg || '';
  }

  SHEETS.pin = function (a, st) {
    if (a.setting) {
      return { autofocus: true, title: 'Set a manager PIN', body: '<form class="form" data-submit="pinCreate" novalidate><p class="t2" style="margin:0">' + esc(a.why) + ' needs a manager. Set a 4 to 6 digit PIN now. Keep it away from cashiers.</p>' +
        field('pc-1', 'New PIN', '<input class="input" id="pc-1" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
        field('pc-2', 'Type it again', '<input class="input" id="pc-2" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
        '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save PIN and continue</button></form>' };
    }
    return { autofocus: true, title: 'Manager PIN', body: '<form class="form" data-submit="pinCheck" novalidate><p class="t2" style="margin:0">' + esc(a.why) + ' needs the manager PIN.</p>' +
      field('pin-in', 'PIN', '<input class="input" id="pin-in" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
      '<span class="err" id="sheet-err" role="alert">' + (st.msg ? esc(st.msg) : '') + '</span><button class="btn btn-primary block" type="submit">Confirm</button></form>' };
  };

  SHEETS.bill = function () {
    var o = curOrder();
    if (!o) return { title: 'Bill', body: '' };
    var bill = billOf(o);
    var lines = liveLines(o);
    var t = S.settings.tax;
    var rows = lines.map(function (l, i) {
      var sub = lineSub(l);
      var stepper = l.unit === 'kg'
        ? '<button class="iconbtn" data-act="lineMinus" data-arg="' + l.id + '" aria-label="Remove ' + esc(lineTitle(l)) + '">' + ic('trash', 18) + '</button>'
        : '<span class="stepper"><button data-act="lineMinus" data-arg="' + l.id + '" aria-label="One less ' + esc(lineTitle(l)) + '">' + ic('minus', 18, 2.2) + '</button><span aria-label="Quantity">' + l.qty + '</span><button data-act="linePlus" data-arg="' + l.id + '" aria-label="One more ' + esc(lineTitle(l)) + '">' + ic('plus', 18, 2.2) + '</button></span>';
      return '<div class="cline"><span class="info"><span class="t1" style="display:flex;align-items:center;gap:6px">' + mark(l.foodType) + esc(lineTitle(l)) + (l.unit === 'kg' ? ', ' + E.qtyLabel(l) : '') + '</span>' +
        (sub ? '<span class="t2">' + esc(sub) + '</span>' : '') +
        '<span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="t2">' + money(bill.lines[i].gross) + '</span>' + (l.nc ? '<span class="tag nc-tag" title="' + esc('Free: ' + l.nc.reason) + '">NC</span>' : '') + (l.charge ? '<span class="tag">Packaging</span>' : l.kotNo ? '<span class="tag">KOT ' + l.kotNo + '</span>' : '<button class="link" style="min-height:36px;padding:0" data-act="lineNote" data-arg="' + l.id + '">' + (l.note ? 'Change note' : 'Add note') + '</button>' + '<button class="link' + (l.hold ? ' hold-on' : '') + '" style="min-height:36px;padding:0" data-act="lineHold" data-arg="' + l.id + '" aria-pressed="' + !!l.hold + '">' + (l.hold ? 'Held: fire later' : 'Hold') + '</button>') + (l.charge ? '' : l.nc ? '<button class="link" style="min-height:36px;padding:0" data-act="lineNcUndo" data-arg="' + l.id + '">Charge again</button>' : '<button class="link" style="min-height:36px;padding:0" data-act="lineNc" data-arg="' + l.id + '">Free (NC)</button>') + (l.pack && l.kotNo ? '<button class="link" style="min-height:36px;padding:0" data-act="packChange" data-arg="' + l.id + '">Change items</button>' : '') + '</span>' +
        (l.pack && !l.kotNo ? '<span class="pk-inl">' + l.pack.map(function (p) { var d = p.qty - p.inc; return '<span class="pk-ichip' + (d ? ' on' : '') + '"><span>' + esc(p.name) + '</span><span class="stepper sm"><button type="button" data-act="packInline" data-arg="' + l.id + ':' + p.id + ':-1" aria-label="One less ' + esc(p.name) + '"' + (p.qty <= 0 ? ' disabled' : '') + '>' + ic('minus', 14, 2.4) + '</button><span>' + p.qty + '</span><button type="button" data-act="packInline" data-arg="' + l.id + ':' + p.id + ':1" aria-label="One more ' + esc(p.name) + '"' + (p.qty >= 20 ? ' disabled' : '') + '>' + ic('plus', 14, 2.4) + '</button></span></span>'; }).join('') + '</span>' : '') +
        '</span>' + stepper + '</div>';
    }).join('');
    var disc = o.discount ? '<div class="switchrow"><span class="grow"><span class="t1">Discount ' + (o.discount.type === 'percent' ? E.percentLabel(o.discount.bp) : money(o.discount.paise)) + '</span><span class="t2">' + esc(o.discount.reason || 'No reason given') + '</span></span><button class="link" data-act="discountSheet">Change</button></div>'
      : '<button class="btn btn-soft block btn-sm" data-act="discountSheet">Add discount</button>';
    var sc = t.serviceChargeBp ? '<label class="switchrow"><span class="grow"><span class="t1">Service charge ' + E.percentLabel(t.serviceChargeBp) + '</span><span class="t2">Only if the customer agrees. It can’t be added by default.</span></span><input type="checkbox" class="switch" data-ch="serviceCharge"' + (o.serviceChargeOn ? ' checked' : '') + '></label>' : '';
    if (!lines.length) {
      return { title: 'Bill, ' + esc(whereOf(o)), body: '<p class="t2" style="margin:0">No items left on this order. Add dishes again, or cancel the order.</p><button class="link danger" style="align-self:center" data-act="cancelOrderAsk">Cancel this order</button>' };
    }
    var held = lines.filter(function (l) { return l.hold && !l.kotNo; }).length;
    var fire = held ? '<button class="btn btn-primary block btn-sm" data-act="fireHeld">Send held items to the kitchen (' + held + ')</button>' : '';
    return { title: 'Bill, ' + esc(whereOf(o)), body: '<div>' + rows + '</div>' + fire + disc + sc +
      // Caption and kitchen note stay folded as two small buttons until tapped (owner 7 Dec 2026).
      (UI.billExtra === 'cap' ? field('order-cap', 'Caption', '<input class="input" id="order-cap" data-ch="orderCaption" maxlength="30" value="' + esc(o.caption || '') + '" placeholder="For example: Birthday">') :
       UI.billExtra === 'note' ? field('order-note', 'Note for the kitchen', '<input class="input" id="order-note" data-ch="orderNote" maxlength="120" value="' + esc(o.note) + '" placeholder="For example: serve together">') + noteChips(o.note, 'orderQuickNote') : '') +
      '<div class="bx-row">' +
        (UI.billExtra === 'cap' ? '' : '<button type="button" class="bx-btn" data-act="billExtra" data-arg="cap">' + (o.caption ? ic('pencil', 16, 2) + '<span>' + esc(o.caption) + '</span>' : ic('plus', 16, 2.4) + '<span>Caption</span>') + '</button>') +
        (UI.billExtra === 'note' ? '' : '<button type="button" class="bx-btn" data-act="billExtra" data-arg="note">' + (o.note ? ic('pencil', 16, 2) + '<span>' + esc(o.note) + '</span>' : ic('plus', 16, 2.4) + '<span>Kitchen note</span>') + '</button>') +
        (UI.billExtra ? '<button type="button" class="bx-btn bx-done" data-act="billExtra" data-arg="">Done</button>' : '') +
      '</div>' +
      sumsHtml(bill) +
      /* "All correct?" line removed (owner 20 Dec 2026) */
      billActions(o, bill, lines.length, true) +
      '<button class="link danger" style="align-self:center" data-act="cancelOrderAsk">Cancel this order</button>' };
  };

  function packStepHtml(pk, act) {
    return '<div class="field"><span class="flabel" id="pk-h">Comes with</span><div class="pk-list" role="group" aria-labelledby="pk-h">' + pk.map(function (p) {
      var d = p.qty - p.inc;
      return '<div class="pk-row' + (d ? ' pk-chg' : '') + '"><span class="grow"><span class="t1">' + esc(p.name) + '</span><span class="t2">' + money(p.pricePaise) + ' each · comes with ' + p.inc + (d ? '<br><b>' + (d > 0 ? d + ' extra, +' + money(d * p.pricePaise) : (-d) + ' removed, −' + money(-d * p.pricePaise)) + '</b>' : '') + '</span></span>' +
        '<span class="stepper"><button type="button" data-act="' + act + '" data-arg="' + p.id + ':-1" aria-label="One less ' + esc(p.name) + '"' + (p.qty <= 0 ? ' disabled' : '') + '>' + ic('minus', 18, 2.2) + '</button><span aria-label="' + esc(p.name) + ' count">' + p.qty + '</span><button type="button" data-act="' + act + '" data-arg="' + p.id + ':1" aria-label="One more ' + esc(p.name) + '"' + (p.qty >= 20 ? ' disabled' : '') + '>' + ic('plus', 18, 2.2) + '</button></span></div>';
    }).join('') + '</div></div>';
  }
  // Change the items inside a pack that is already on the bill. Before the KOT it just updates the line.
  // After the KOT: one pack is changed (split from the rest), a change KOT goes to the kitchen, and taking
  // items out needs the owner, a manager or the Manager PIN, like any cancel after a KOT.
  SHEETS.packChange = function (a, st) {
    var o = curOrder(), l = o && o.lines.filter(function (x) { return x.id === a.lineId; })[0];
    if (!l) return { title: 'Pack', body: '' };
    if (!st.init) { st.init = true; st.pack = {}; l.pack.forEach(function (p) { st.pack[p.id] = p.qty; }); }
    var base = l.unitPricePaise - l.pack.reduce(function (t, p) { return t + (p.qty - p.inc) * p.pricePaise; }, 0);
    var pk = l.pack.map(function (p) { return Object.assign({}, p, { qty: st.pack[p.id] }); });
    var calc = packCalc(base, pk), diff = calc.unit - l.unitPricePaise;
    return { title: esc(lineTitle(l)), body: '<div class="form">' + (l.kotNo ? '<p class="t2" style="margin:0">Already sent to the kitchen' + (l.qty > 1 ? '. This changes one of the ' + l.qty : '') + '. A change KOT will print.</p>' : '') +
      packStepHtml(pk, 'packStep') +
      '<div class="switchrow"><span class="grow"><span class="t1">Price</span><span class="t2">' + (diff ? (diff > 0 ? 'Up ' : 'Down ') + money(Math.abs(diff)) : 'No change') + '</span></span><b class="tnum">' + money(Math.max(0, calc.unit)) + '</b></div>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" data-act="packSave"' + (calc.unit < 0 ? ' disabled' : '') + '>' + (l.kotNo ? 'Save and send change KOT' : 'Save') + '</button></div>' };
  };
  SHEETS.options = function (a, st) {
    var it = itemById(a.itemId);
    if (!st.init) { st.init = true; st.variant = it.variants.length ? it.variants[0].id : null; st.addons = []; st.qty = 1; st.note = ''; st.pack = {}; packOf(it).forEach(function (p) { st.pack[p.id] = p.qty; }); }
    var v = it.variants.filter(function (x) { return x.id === st.variant; })[0];
    var pb = packOf(it).length ? packBuild(it, st.pack, v ? v.pricePaise : it.pricePaise) : null;
    var unit = (pb ? pb.unit : v ? v.pricePaise : it.pricePaise) + it.addons.filter(function (x) { return st.addons.indexOf(x.id) >= 0; }).reduce(function (s, x) { return s + x.pricePaise; }, 0);
    var body = '';
    if (it.variants.length) body += '<div class="field"><span class="flabel" id="opt-size">Size</span><div class="optlist" role="radiogroup" aria-labelledby="opt-size">' + it.variants.map(function (x) { return '<button class="opt" role="radio" data-act="optVariant" data-arg="' + x.id + '" aria-checked="' + (st.variant === x.id) + '"><span>' + esc(x.name) + '</span><span style="display:flex;align-items:center;gap:8px">' + moneyC(x.pricePaise) + (st.variant === x.id ? ic('check', 18, 2.4) : '') + '</span></button>'; }).join('') + '</div></div>';
    if (it.addons.length) body += '<div class="field"><span class="flabel" id="opt-add">Add-ons</span><div class="optlist" role="group" aria-labelledby="opt-add">' + it.addons.map(function (x) { var on = st.addons.indexOf(x.id) >= 0; return '<button class="opt" role="checkbox" data-act="optAddon" data-arg="' + x.id + '" aria-checked="' + on + '"><span>' + esc(x.name) + '</span><span style="display:flex;align-items:center;gap:8px">+' + moneyC(x.pricePaise) + (on ? ic('check', 18, 2.4) : '') + '</span></button>'; }).join('') + '</div></div>';
    if (pb) body += packStepHtml(pb.pack, 'optPack');
    body += noteField(st.note);
    body += '<div class="switchrow"><span class="t1">How many</span><span class="stepper"><button data-act="optQty" data-arg="-1" aria-label="One less">' + ic('minus', 18, 2.2) + '</button><span>' + st.qty + '</span><button data-act="optQty" data-arg="1" aria-label="One more">' + ic('plus', 18, 2.2) + '</button></span></div>';
    body += '<button class="btn btn-primary block" data-act="optAdd"' + (unit < 0 ? ' disabled' : '') + '>Add for ' + money(Math.max(0, unit) * st.qty) + '</button>';
    return { title: esc(it.name), body: body };
  };
  var QUICK_NOTES = ['Less spicy', 'Medium spicy', 'Extra spicy', 'No onion', 'No garlic', 'Jain', 'Less oil', 'Parcel'];
  function quickNotes() { return (S.settings && Array.isArray(S.settings.quickNotes)) ? S.settings.quickNotes : QUICK_NOTES; }
  function noteChips(cur, act) {
    var list = quickNotes(); if (!list.length) return '';
    return '<div class="qchips" role="group" aria-label="Ready-made notes">' + list.map(function (n) { var on = (cur || '').indexOf(n) >= 0;
      return '<button type="button" class="chip" data-act="' + act + '" data-arg="' + esc(n) + '" aria-pressed="' + on + '">' + esc(n) + '</button>'; }).join('') + '</div>';
  }
  function noteField(val) {
    return field('opt-note', 'Note for the kitchen (optional)', '<input class="input" id="opt-note" data-in="optNote" maxlength="80" value="' + esc(val) + '" placeholder="Less spicy">') + noteChips(val, 'quickNote');
  }
  // Tap a ready-made note to add it, tap again to take it off.
  function toggleNote(cur, n, max) {
    var parts = (cur || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    var i = parts.indexOf(n);
    if (i >= 0) parts.splice(i, 1); else parts.push(n);
    return parts.join(', ').slice(0, max);
  }

  SHEETS.weight = function (a, st) {
    var it = itemById(a.itemId);
    var g = st.grams || 0;
    var price = g ? E.lineGrossPaise({ unitPricePaise: it.pricePaise, qty: g / 1000, addons: [] }) : 0;
    return { title: esc(it.name) + ', ' + moneyC(it.pricePaise) + ' per kg', body: scaleBox('w-grams', 'g') +
      field('w-grams', 'Weight in grams', '<input class="input" id="w-grams" data-in="grams" inputmode="numeric" maxlength="5" autocomplete="off" value="' + (g || '') + '" placeholder="250">') +
      '<div class="qchips" role="group" aria-label="Quick weights">' + [100, 250, 500, 1000].map(function (x) { return '<button class="chip" data-act="gramsQuick" data-arg="' + x + '" aria-pressed="' + (g === x) + '">' + (x < 1000 ? x + ' g' : '1 kg') + '</button>'; }).join('') + '</div>' +
      '<p class="t1" style="margin:0;font-size:18px" id="w-price" aria-live="polite">' + (g ? E.qtyLabel({ unit: 'kg', qty: g / 1000 }) + ' costs ' + money(price) + (st.fromScale ? ' (from the scale)' : '') : 'Type the weight or tap one.') + '</p>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" data-act="weightAdd">Add to bill</button>' };
  };

  SHEETS.lineNote = function (a, st) {
    var o = curOrder(), l = o && o.lines.filter(function (x) { return x.id === a.lineId; })[0];
    if (!l) return { title: 'Note', body: '' };
    if (st.note == null) st.note = l.note || '';
    return { title: 'Note for ' + esc(lineTitle(l)), body: noteField(st.note) + '<button class="btn btn-primary block" data-act="lineNoteSave">Save note</button>' };
  };

  SHEETS.discount = function (a, st) {
    var o = curOrder();
    var bill = billOf(o);
    if (!st.init) { st.init = true; st.type = o.discount ? o.discount.type : 'percent'; st.value = o.discount ? (o.discount.type === 'percent' ? String(o.discount.bp / 100) : E.paiseToDecimal(o.discount.paise)) : ''; st.reason = o.discount ? o.discount.reason || '' : ''; }
    var limit = S.settings.tax.cashierDiscountLimitBp;
    return { title: 'Discount', body: '<div class="seg" role="group" aria-label="Discount type"><button data-act="discType" data-arg="percent" aria-pressed="' + (st.type === 'percent') + '">Percent</button><button data-act="discType" data-arg="amount" aria-pressed="' + (st.type === 'amount') + '">Amount (₹)</button></div>' +
      field('disc-val', st.type === 'percent' ? 'Discount %' : 'Discount in ' + CURSYM(), '<input class="input" id="disc-val" data-in="discVal" inputmode="decimal" maxlength="8" autocomplete="off" value="' + esc(st.value) + '">', 'Bill items come to ' + money(bill.subtotal) + '. Up to ' + E.percentLabel(limit) + ' without the manager PIN.') +
      (st.type === 'percent' ? '<div class="qchips" role="group" aria-label="Quick percent">' + ['5', '10', '15', '20'].map(function (p) { return '<button class="chip" data-act="discQuick" data-arg="' + p + '" aria-pressed="' + (st.value === p) + '">' + p + '%</button>'; }).join('') + '</div>' : '') +
      field('disc-reason', 'Reason', '<input class="input" id="disc-reason" data-in="discReason" maxlength="60" value="' + esc(st.reason) + '" placeholder="Regular customer">') +
      '<span class="err" id="sheet-err" role="alert"></span>' +
      '<div class="btnrow">' + (o.discount ? '<button class="btn btn-soft flex1" data-act="discRemove">Remove</button>' : '') + '<button class="btn btn-primary flex15" data-act="discApply">Apply discount</button></div>' };
  };

  SHEETS.customer = function () {
    var o = curOrder();
    return { autofocus: true, title: 'Customer', body: '<form class="form" data-submit="customer" novalidate>' +
      field('cu-name', 'Name', '<input class="input" id="cu-name" maxlength="50" autocomplete="off" value="' + esc(o.customer.name) + '">') +
      '<div class="field"><label for="cu-phone">Mobile number</label><div class="prefix">' + dialPre() + '<input class="input" id="cu-phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="off" value="' + esc(o.customer.phone) + '"></div><span class="hint">Used only to send this bill. Ask the customer first.</span><span class="err" id="cu-phone-err" role="alert"></span></div>' +
      '<button class="btn btn-primary block" type="submit">Save</button></form>' };
  };

  SHEETS.pickTable = function (pa) {
    var o = curOrder();
    var legend = '<div class="tbl-legend" aria-hidden="true"><span><i class="sw-free"></i>Free</span><span><i class="sw-run"></i>Open bill</span><span><i class="sw-billed"></i>Bill printed, not paid</span></div>';
    var body = S.areas.map(function (a) {
      var ts = S.tables.filter(function (t) { return t.areaId === a.id; });
      if (!ts.length) return '';
      return '<div class="field"><span class="flabel">' + esc(a.name) + '</span><div class="qchips">' + ts.map(function (t) {
        var busy = tableOrder(t.id);
        var mine = o.tableId === t.id;
        var st = !busy ? 'free' : (busy.status === 'billed' ? 'billed' : 'run');
        var word = st === 'free' ? 'free' : st === 'run' ? 'open bill' : 'bill printed, not paid';
        return '<button class="chip tbl-' + st + '" data-act="tablePick" data-arg="' + t.id + '" aria-pressed="' + mine + '" aria-label="' + esc(t.name) + ', ' + word + '">' + esc(t.name) + '</button>';
      }).join('') + '</div></div>';
    }).join('');
    return { title: pa && pa.move ? 'Move to which table?' : 'Choose a table', body: (body ? legend + body : '<p class="empty">No tables yet. Add them in Tables, Edit.</p>') };
  };

  SHEETS.reason = function (a, st) {
    // Owner 20 Dec 2026: quick reasons first, then a roomy text box under them (like a chat box); no extra line on top.
    var v = st.value || '';
    return { title: esc(a.title), body: '<form class="form rs-form" data-submit="reason" novalidate>' + (a.text ? '<p class="t2" style="margin:0">' + esc(a.text) + '</p>' : '') +
      ((a.quick || []).length ? '<div class="qchips rs-chips" role="group" aria-label="Quick reasons">' + a.quick.map(function (q) { var on = q === v; return '<button type="button" class="chip rs-chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="reasonQuick" data-arg="' + esc(q) + '">' + esc(q) + '</button>'; }).join('') + '</div>' : '') +
      '<label class="rs-box"><span class="sr-only">Reason</span><textarea class="rs-in" id="reason-in" maxlength="80" rows="3" autocomplete="off" placeholder="' + ((a.quick || []).length ? 'Or type a reason…' : 'Type a reason…') + '">' + esc(v) + '</textarea></label>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn ' + (a.danger ? 'btn-danger' : 'btn-primary') + ' block" type="submit">' + esc(a.button) + '</button></form>' };
  };

  SHEETS.confirm = function (a) {
    return { title: esc(a.title), body: '<p style="margin:0">' + esc(a.text) + '</p><div class="btnrow"><button class="btn btn-soft flex1" data-act="closeSheet">Keep it</button><button class="btn ' + (a.danger ? 'btn-danger' : 'btn-primary') + ' flex1" data-act="confirmYes">' + esc(a.button) + '</button></div>' };
  };

  // Cancelled dishes on a bill, with every detail (owner request 9 Dec 2026): what, how many, price, which KOT,
  // when, who cancelled it and why. Comes from the cancel log, which is kept for food already sent to the kitchen.
  function cxDetailHtml(o) {
    var log = o.cxLog || []; if (!log.length) return '';
    var priceOf = function (e) {
      if (e.pricePaise != null) return e.pricePaise;
      var l = o.lines.filter(function (x) { return x.itemId === e.itemId && x.name === e.name && (x.variant || '') === (e.variant || ''); })[0];
      if (!l || e.unit === 'kg') return null;
      var one = (l.unitPricePaise || 0) + (l.addons || []).reduce(function (t, x) { return t + (x.pricePaise || 0); }, 0);
      return one * (+e.qty || 0);
    };
    var total = 0, count = 0;
    var rows = log.map(function (c) {
      var items = (c.entries || []).map(function (e) {
        var p = priceOf(e); if (p != null) total += p; count += e.unit === 'kg' ? 1 : (+e.qty || 0);
        return '<div class="cx-it"><span class="cx-q">' + esc(e.unit === 'kg' ? E.qtyLabel(e) : String(e.qty)) + ' ×</span><span class="cx-n">' + esc(e.name) + (e.variant ? ' (' + esc(e.variant) + ')' : '') + '<em>KOT ' + esc(String(e.kno)) + '</em></span><span class="cx-a tnum">' + (p != null ? money(p) : '') + '</span></div>';
      }).join('');
      return '<div class="cx-ev">' + (c.whole ? '<span class="cx-whole">Whole order cancelled</span>' : '') + items +
        '<div class="cx-meta">' + fmtDate(c.at) + ', ' + fmtTime(c.at) + (c.by ? ' · by ' + esc(c.by) : '') + '</div>' +
        '<div class="cx-why">Reason: ' + esc(c.reason || 'not given') + '</div></div>';
    }).join('');
    return '<div class="cx-box" aria-label="Cancelled items"><div class="cx-head"><span class="t1">Cancelled items</span><span class="cx-sum">' + plural(count, 'item', 'items') + (total ? ' · ' + money(total) + ' before tax' : '') + '</span></div>' + rows +
      '<p class="hint" style="margin:0">Not charged on this bill. Dishes removed before the KOT was sent are not listed, because the kitchen never got them.</p></div>';
  }
  SHEETS.billDetail = function (a) {
    var o = getOrder(a.orderId);
    if (!o) return { title: 'Bill', body: '' };
    var b = o.snapshot || billOf(o);
    var lines = liveLines(o);
    var acts = [];
    if (o.status === 'open') acts.push('<button class="btn btn-primary flex1" data-act="openOrder" data-arg="' + o.id + '">Open order</button>');
    if (o.status === 'billed') acts.push('<button class="btn btn-primary flex1" data-act="openCollect" data-arg="' + o.id + '">Collect ' + moneyC(E.paymentState(b.total, o.payments).due) + '</button>');
    if (o.status === 'billed' && !o.payments.length && can('sell')) acts.push('<button class="btn btn-outline flex1" data-act="editBill" data-arg="' + o.id + '">' + ic('pencil', 18, 2) + 'Edit bill</button>');
    if (o.invoiceNo) acts.push('<button class="btn btn-outline flex1" data-act="printBill" data-arg="' + o.id + '">' + ic('printer', 20) + (o.printCount ? 'Reprint' : 'Print') + '</button>');
    // Every slip that went to a printer can be printed again from here (owner request 6 Dec 2026).
    var slipRows = (o.kots || []).map(function (k, i) {
      return '<div class="li rp-li"><span class="grow"><span class="t1">KOT ' + k.no + '</span><span class="t2">' + fmtTime(k.at) + ' · ' + plural(k.items.length, 'dish', 'dishes') + ' · printed ' + plural(k.printCount || 0, 'time', 'times') + '</span></span><button type="button" class="rp-btn" data-act="printKot" data-arg="' + o.id + ':' + i + ':" aria-label="Reprint KOT ' + k.no + '">' + ic('printer', 16, 2.1) + '<span>Reprint</span></button></div>';
    }).join('') + ((o.cxLog || []).length ? '<div class="li rp-li"><span class="grow"><span class="t1">Cancel slip</span><span class="t2">' + plural(o.cxLog.length, 'cancel', 'cancels') + ' · last ' + fmtTime(o.cxLog[o.cxLog.length - 1].at) + ' · printed ' + plural(o.cxPrintCount || 0, 'time', 'times') + '</span></span><button type="button" class="rp-btn" data-act="cxReprint" data-arg="' + o.id + '" aria-label="Reprint cancel slip">' + ic('printer', 16, 2.1) + '<span>Reprint</span></button></div>' : '');
    if (o.invoiceNo) slipRows = '<div class="li rp-li"><span class="grow"><span class="t1">Bill</span><span class="t2">' + esc(o.invoiceNo) + ' · printed ' + plural(o.printCount || 0, 'time', 'times') + '</span></span><button type="button" class="rp-btn" data-act="printBill" data-arg="' + o.id + '" aria-label="Reprint bill">' + ic('printer', 16, 2.1) + '<span>' + (o.printCount ? 'Reprint' : 'Print') + '</span></button></div>' + slipRows;
    var slipsHtml = slipRows ? '<div><p class="t2" style="margin:0 0 6px;font-weight:700">Printed slips</p><div class="panel">' + slipRows + '</div></div>' : '';
    return { title: o.token ? tokenOf(o) + (o.invoiceNo ? ' · ' + esc(o.invoiceNo) : '') : o.invoiceNo ? 'Bill ' + esc(o.invoiceNo) : 'Open order', body:
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><span class="t2">' + esc(whereOf(o)) + ', ' + fmtDate(o.billedAt || o.createdAt) + ', ' + fmtTime(o.billedAt || o.createdAt) + (o.customer.name ? ', ' + esc(o.customer.name) : '') + '</span>' + statusTag(o) + '</div>' +
      (o.status === 'void' ? '<p class="err" style="margin:0">Bill cancelled at ' + fmtTime(o.voidedAt) + '. Reason: ' + esc(o.voidReason) + (o.payments.length ? '. Refund ' + money(E.paymentState(b.total, o.payments).paid) + ' to the customer.' : '') + '</p>' : '') +
      (o.status === 'cancelled' ? '<p class="err" style="margin:0">Cancelled. Reason: ' + esc(o.voidReason) + '</p>' : '') +
      '<div class="sums">' + lines.map(function (l, i) { return '<div class="sumrow"><span>' + esc(lineTitle(l)) + (l.unit === 'kg' ? ', ' + E.qtyLabel(l) : l.qty > 1 ? ' × ' + l.qty : '') + '</span><span>' + money(b.lines[i] ? b.lines[i].gross : 0) + '</span></div>'; }).join('') + '</div>' +
      '<div class="dash"></div>' + sumsHtml(b) + cxDetailHtml(o) +
      (o.payments.length ? '<div class="sums"><span class="t1">Payments</span>' + o.payments.map(function (p) { return '<div class="sumrow muted"><span>' + payLabel(p) + (p.method === 'upi' ? ' · ' + (p.ref ? esc(p.ref) : 'no reference') : '') + ', ' + fmtTime(p.at) + (p.ref ? ', ref ' + esc(p.ref) : '') + '</span><span>' + money(p.amountPaise) + '</span></div>'; }).join('') + '</div>' : '') +
      (acts.length ? '<div class="btnrow">' + acts.join('') + '</div>' : '') + slipsHtml +
      (o.invoiceNo ? '<button class="btn btn-soft block btn-sm" data-act="shareBill" data-arg="' + o.id + '">' + ic('send', 18) + 'Send on WhatsApp</button>' : '') +
      ((o.status === 'billed' || o.status === 'paid') ? '<button class="link danger" style="align-self:center" data-act="voidAsk" data-arg="' + o.id + '">Void this bill</button>' : '') };
  };

  SHEETS.itemEdit = function (a, st) {
    var it = a.itemId ? itemById(a.itemId) : null;
    if (!st.init) {
      st.init = true;
      st.foodType = it ? it.foodType : 'veg';
      st.soldBy = it ? it.soldBy : 'unit';
      st.variants = it ? it.variants.map(function (v) { return { id: v.id, name: v.name, price: E.paiseToDecimal(v.pricePaise) }; }) : [];
      st.addons = it ? it.addons.map(function (v) { return { id: v.id, name: v.name, price: E.paiseToDecimal(v.pricePaise) }; }) : [];
      st.pack = it ? packOf(it).map(function (v) { return { id: v.id, name: v.name, qty: String(v.qty), price: E.paiseToDecimal(v.pricePaise) }; }) : [];
    }
    st.pack = st.pack || [];
    var cats = S.categories.slice().sort(function (x, y) { return x.sort - y.sort; });
    var rowsOf = function (kind, list) {
      if (kind === 'pack') return list.map(function (r, i) {
        var q = Number(r.qty) || 1;
        return '<div class="pk-erow"><div class="editrow"><input class="input" aria-label="Item ' + (i + 1) + '" data-in="editRow" data-arg="pack:' + i + ':name" maxlength="30" value="' + esc(r.name) + '" placeholder="Juicy">' +
          '<input class="input" aria-label="Price of one ' + (i + 1) + '" data-in="editRow" data-arg="pack:' + i + ':price" inputmode="decimal" maxlength="9" value="' + esc(r.price) + '" placeholder="₹">' +
          '<button type="button" class="iconbtn" data-act="editRowRemove" data-arg="pack:' + i + '" aria-label="Remove">' + ic('x', 18, 2) + '</button></div>' +
          '<div class="pk-eq"><span class="t2">Comes with</span><span class="stepper sm"><button type="button" data-act="packEditQty" data-arg="' + i + ':-1" aria-label="One less"' + (q <= 1 ? ' disabled' : '') + '>' + ic('minus', 16, 2.2) + '</button><span>' + q + '</span><button type="button" data-act="packEditQty" data-arg="' + i + ':1" aria-label="One more"' + (q >= 20 ? ' disabled' : '') + '>' + ic('plus', 16, 2.2) + '</button></span></div></div>';
      }).join('');
      return list.map(function (r, i) {
        return '<div class="editrow"><input class="input" aria-label="' + (kind === 'variants' ? 'Size name' : 'Add-on name') + ' ' + (i + 1) + '" data-in="editRow" data-arg="' + kind + ':' + i + ':name" maxlength="30" value="' + esc(r.name) + '" placeholder="' + (kind === 'variants' ? 'Half' : 'Extra cheese') + '">' +
          '<input class="input" aria-label="Price ' + (i + 1) + '" data-in="editRow" data-arg="' + kind + ':' + i + ':price" inputmode="decimal" maxlength="9" value="' + esc(r.price) + '" placeholder="₹">' +
          '<button type="button" class="iconbtn" data-act="editRowRemove" data-arg="' + kind + ':' + i + '" aria-label="Remove">' + ic('x', 18, 2) + '</button></div>';
      }).join('');
    };
    var seg = function (key, opts) {
      return '<div class="seg" role="group">' + opts.map(function (o) { return '<button type="button" data-act="editSeg" data-arg="' + key + ':' + o[0] + '" aria-pressed="' + (st[key] === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
    };
    return { autofocus: !it, title: it ? 'Edit dish' : 'Add a dish', body: '<form class="form" data-submit="itemSave" novalidate>' +
      field('it-name', 'Name', '<input class="input" id="it-name" maxlength="60" autocomplete="off" value="' + esc(it ? it.name : '') + '" placeholder="Masala dosa">') +
      '<div class="field"><label for="it-cat">Section</label><select class="input" id="it-cat">' + cats.map(function (c) { return '<option value="' + c.id + '"' + ((it ? it.categoryId : UI.cat) === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><span class="flabel">Sold by</span>' + seg('soldBy', [['unit', 'Piece or plate'], ['weight', 'Weight (kg)']]) + '</div>' +
      '<div class="row2">' + field('it-price', st.soldBy === 'weight' ? 'Price per kg (' + CURSYM() + ')' : 'Price (' + CURSYM() + ')', '<input class="input" id="it-price" inputmode="decimal" maxlength="9" autocomplete="off" value="' + (it ? E.paiseToDecimal(it.pricePaise) : '') + '">') +
      '<div class="field"><label for="it-tax">GST</label><select class="input" id="it-tax">' + S.taxRates.map(function (t) { return '<option value="' + t.id + '"' + ((it ? it.taxRateId : 'gst5') === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select>' +
        (anyAlcohol() ? '<span class="hint">Dishes in an Alcohol section use the liquor tax instead (' + esc(liquorRate().name) + ').</span>' : '') + '</div></div>' +
      (anyAlcohol() && featOK('stock') ? '<div class="row2">' + field('it-bottle', 'Bar bottle (drinks only)', '<select class="input" id="it-bottle"><option value="">Not linked</option>' + (S.stock || []).filter(function (x) { return x.unit === 'litre' || x.unit === 'ml'; }).map(function (x) {
          var cur = st.draft && st.draft['it-bottle'] != null ? st.draft['it-bottle'] : it && it.stockId; return '<option value="' + x.id + '"' + (cur === x.id ? ' selected' : '') + '>' + esc(x.name) + ' (' + x.unit + ')</option>'; }).join('') + '</select>', 'Stock item in litre or ml. Selling takes the ml off it.') +
        field('it-ml', 'One serving in ml', '<input class="input" id="it-ml" inputmode="numeric" maxlength="5" value="' + esc(st.draft && st.draft['it-ml'] != null ? st.draft['it-ml'] : it && it.ml ? String(it.ml) : '') + '" placeholder="For example: 60">', 'Not needed if size names say the ml, like “30 ml”, “60 ml”, “Bottle 750 ml”.') + '</div>' : '') +
      field('it-cost', 'Cost to make one (' + CURSYM() + ', optional)', '<input class="input" id="it-cost" inputmode="decimal" maxlength="9" autocomplete="off" value="' + (st.draft && st.draft['it-cost'] != null ? esc(st.draft['it-cost']) : it && it.costPaise != null ? E.paiseToDecimal(it.costPaise) : '') + '" placeholder="Ingredients and packing">', 'Only owners and managers see this. Used for profit reports.') +
      '<div class="field"><span class="flabel">Food type</span>' + seg('foodType', [['veg', 'Veg'], ['nonveg', 'Non-veg'], ['egg', 'Egg'], ['none', 'Other']]) + '</div>' +
      field('it-code', 'Short code (optional)', '<input class="input" id="it-code" maxlength="6" autocomplete="off" value="' + esc(it ? it.code : '') + '">') +
      (st.soldBy === 'unit' ? '<div class="field"><span class="flabel">Sizes, like half and full (optional)</span>' + rowsOf('variants', st.variants) + '<button type="button" class="link" data-act="editRowAdd" data-arg="variants">' + ic('plus', 18, 2) + 'Add a size</button></div>' +
        '<div class="field"><span class="flabel">Add-ons (optional)</span>' + rowsOf('addons', st.addons) + '<button type="button" class="link" data-act="editRowAdd" data-arg="addons">' + ic('plus', 18, 2) + 'Add an add-on</button></div>' +
        '<div class="field"><span class="flabel">Comes with this dish (optional)</span><span class="hint">Like Juicy or Fry in a Mandi. At the table the captain taps − or + and the bill goes down or up by its price.</span>' + rowsOf('pack', st.pack) + '<button type="button" class="link" data-act="editRowAdd" data-arg="pack">' + ic('plus', 18, 2) + 'Add an item</button></div>' : '') +
      '<span class="err" id="sheet-err" role="alert"></span>' +
      '<button class="btn btn-primary block" type="submit">Save dish</button>' +
      (it ? '<button type="button" class="link danger" style="align-self:center" data-act="itemRemove">Remove from menu</button>' : '') + '</form>' };
  };

  SHEETS.nameEdit = function (a) {
    return { autofocus: true, title: esc(a.title), body: '<form class="form" data-submit="nameEdit" novalidate>' + field('name-in', a.label, '<input class="input" id="name-in" maxlength="30" autocomplete="off" value="' + esc(a.value || '') + '" placeholder="' + esc(a.placeholder || '') + '">') +
      (a.kind === 'cat' && can('menu') ? '<label class="switchrow"><span class="grow"><span class="t1">Alcohol (liquor) section</span><span class="t2">Drinks here are charged ' + (isIN() ? 'your state’s liquor VAT, not GST' : 'the liquor tax') + ', and can take ml off the bar stock.</span></span><input type="checkbox" class="switch" id="name-alc"' + (a.id && catIsAlcohol(a.id) ? ' checked' : '') + '></label>' : '') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>' +
      (a.kind === 'cat' && a.id && can('void') ? '<button type="button" class="btn btn-soft block del-sec" data-act="delAsk" data-kind="category" data-arg="' + esc(a.id) + '">Delete this section</button>' : '') };
  };

  SHEETS.alerts = function () {
    var al = notifAlerts(), setup = setupPending() ? setupCardHtml() : '';
    var list = al.length ? '<div class="panel" style="padding:0">' + al.map(alertRow).join('') + '</div>' : '';
    var st = cxSysState(), sys = st === 'granted' ? '' :
      '<div class="panel cxn-ask"><div class="li"><span class="grow"><span class="t1">Phone notifications</span><span class="t2">' +
      (st === 'denied' ? 'Blocked for KIRO. Turn them on in your phone or browser settings.' : st === 'none' ? 'Not available in this window. Open KIRO from its own link or the Home Screen app.' : 'Get a phone notification when an order or dish is cancelled.') +
      '</span></span>' + (st === 'default' ? '<button class="btn btn-primary btn-sm" data-act="cxSysAsk">Turn on</button>' : '') + '</div></div>';
    return { title: 'Notifications', body: '<div class="notif">' + sys + setup + list +
      (!setup && !al.length ? '<p class="empty">All clear. Nothing needs you right now.</p>' : '') + '</div>' };
  };

  SHEETS.showQr = function () {
    var p = S.settings.pay;
    if (!p.upiId) return { title: 'Your shop QR', body: '<p style="margin:0">Add your UPI ID first.</p><button class="btn btn-primary block" data-act="goto" data-arg="upi">Add UPI ID</button>' };
    return { title: 'Your shop QR', body: '<div style="display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center"><div class="qrbox">' + qrSvg(E.upiLink({ vpa: p.upiId, name: p.payeeName || S.settings.shop.name }), 240) + '</div><span class="t1">' + esc(p.payeeName || S.settings.shop.name) + '</span><span class="t2">' + esc(p.upiId) + '. The customer types the amount in their UPI app. For a bill, use Collect instead so the amount is filled in.</span></div>' };
  };

  var SOON = {
    online: ['Online orders', 'Zomato, Swiggy and your own ordering page come in the online and delivery stage. Each platform has to approve KIRO first.'],
    credit: ['Credit book', 'Credit for regular customers comes in the customers stage, with reminders and part payments.'],
    expenses: ['Expenses', 'Daily expenses like milk, gas and wages come in the reports and GST stage, so day close shows real profit.']
  };
  SHEETS.soon = function (a) {
    var s = SOON[a.kind];
    return { title: s[0] + ' is coming', body: '<p style="margin:0">' + s[1] + '</p><button class="btn btn-soft block" data-act="closeSheet">OK</button>' };
  };

  SHEETS.reset = function (a, st) {
    return { autofocus: true, title: 'Reset this device', body: '<form class="form" data-submit="reset" novalidate><p style="margin:0">This deletes every bill, the menu and all settings on this device. It can’t be undone. Download a backup first if you need the bills.</p>' +
      field('reset-word', 'Type RESET to confirm', '<input class="input" id="reset-word" maxlength="10" autocomplete="off" autocapitalize="characters">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-danger block" type="submit">Delete everything</button></form>' };
  };
