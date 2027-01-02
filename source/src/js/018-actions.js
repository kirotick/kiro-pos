  // ---------- actions ----------
  var ACT = {};
  ACT.nav = function (el) { go(el.dataset.arg); };
  ACT.back = function () {
    var h = UI.history || [];
    if (!h.length) { go('home', { noBack: true }); return; }
    var prev = h[h.length - 1];
    UI.history = h.slice(0, -1);
    if (prev.moreGroup !== undefined) UI.moreGroup = prev.moreGroup;
    go(prev.screen, { noBack: true, scroll: prev.scroll });
  };
  ACT.goto = function (el) { if (UI.sheet) closeSheet(true); go(el.dataset.arg); };
  ACT.newBill = function () {
    var o = newOrder(canTakeaway() ? 'takeaway' : 'dine_in', null);
    UI.cat = 'all'; UI.q = '';
    go('order', { orderId: o.id });
    if (o.type === 'dine_in') openSheet('pickTable');
  };
  ACT.language = function () { go('language'); };
  SCREENS.language = function () {
    setTop('surface');
    var cur = (S.settings && S.settings.lang) || 'en';
    var opts = [['en', 'English'], ['hi', 'हिन्दी'], ['te', 'తెలుగు']].map(function (o) {
      return '<button class="opt" data-act="langSet" data-arg="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '" style="min-height:64px;font-size:clamp(17px,1.1rem+0.3vw,22px)"><span>' + o[1] + '</span>' + (cur === o[0] ? ic('check', 22, 2.4) : '') + '</button>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Language</h1></div>' +
      '<div class="content"><p class="t1" style="margin:0">Choose your language</p><div class="optlist">' + opts + '</div>' +
      '<p class="hint">Hindi and Telugu change the words on screen. Your bills, names and numbers stay as you typed them.</p></div></div>';
  };
  ACT.langSet = function (el) {
    var code = el.dataset.arg;
    if (['en', 'hi', 'te'].indexOf(code) < 0) return;
    S.settings.lang = code;
    persist([kvOp('settings'), auditOp('Language changed', code)]);
    applyTheme();
    render();
  };
  ACT.alertsSheet = function () { openSheet('alerts'); };
  ACT.showQr = function () { openSheet('showQr'); };
  ACT.soon = function (el) { openSheet('soon', { kind: el.dataset.arg }); };
  // WhatsApp-style pop-up: ✕ slides it down, ✓ saves (same as the form's own Save), drag the top bar down to close.
  function closeSheetAnimated() {
    var sc = sheetRoot.querySelector('.scrim'), sh = sc && sc.querySelector('.sheet');
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!sh || still || UI.sheetClosing) { closeSheet(); return; }
    UI.sheetClosing = true;
    try { if (document.activeElement && sc.contains(document.activeElement)) document.activeElement.blur(); } catch (e) { /* ignore */ }
    sc.classList.add('ws-leave'); document.body.classList.remove('sheet-on');
    setTimeout(function () { UI.sheetClosing = false; if (sheetRoot.contains(sh)) closeSheet(); }, 240);
  }
  ACT.closeSheet = function () { closeSheetAnimated(); };
  ACT.sheetOk = function () {
    var f = sheetRoot.querySelector('.sheet form[data-submit]');
    if (!f) return;
    if (typeof f.requestSubmit === 'function') f.requestSubmit();
    else { var b = f.querySelector('[type=submit]'); if (b) b.click(); else f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }
  };
  (function () {
    var drag = null;
    document.addEventListener('pointerdown', function (e) {
      var head = e.target && e.target.closest && e.target.closest('.ws-head');
      if (!head || e.target.closest('button') || e.button > 0) return;
      var sh = head.closest('.sheet'); if (!sh) return;
      drag = { sh: sh, y0: e.clientY, t0: Date.now(), dy: 0, id: e.pointerId };
      sh.classList.add('ws-drag');
    });
    document.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dy = Math.max(0, e.clientY - drag.y0);
      drag.sh.style.transform = 'translateY(' + drag.dy + 'px)';
    });
    var end = function (e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag; drag = null;
      d.sh.classList.remove('ws-drag');
      var fast = d.dy > 40 && d.dy / Math.max(1, Date.now() - d.t0) > 0.6;
      if (d.dy > 120 || fast) { d.sh.style.transform = ''; closeSheetAnimated(); }
      else d.sh.style.transform = '';
    };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  })();
  // The dark area closes a pop-up only when the finger both went down and came up on it.
  var scrimDown = null;
  document.addEventListener('pointerdown', function (e) { scrimDown = e.target; }, true);
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || !t.closest || !/^(INPUT|TEXTAREA)$/.test(t.tagName) || /^(checkbox|radio|button|submit|hidden)$/.test(t.type)) return;
    var sc = t.closest('.scrim'); if (!sc) return;
    sc.classList.add('kb-top', 'kb-typing'); if (UI.sheet) UI.sheet.kbTop = true;
    // iPad scrolls the whole page to the box, which pushed the pop-up off the top. Put the page back; the pop-up scrolls instead.
    var unscroll = function () { if (window.scrollY) window.scrollTo(0, 0); }; setTimeout(unscroll, 60); setTimeout(unscroll, 350);
    // Bring the box (and the line under it) into view inside the pop-up, without moving the page.
    var keep = function () {
      var sh = t.closest('.sheet'); if (!sh || document.activeElement !== t) return;
      var top = t.offsetTop, f = t.closest('.field'), bottom = top + (f ? f.offsetHeight : t.offsetHeight) + 12;
      var rel = t.getBoundingClientRect().top - sh.getBoundingClientRect().top + sh.scrollTop;
      // Phones where the keyboard size is not reported (e.g. inside the Claude app): the pop-up stays full height
      // and the keyboard covers its lower part, so keep the box in the part above the keyboard.
      var coarse = window.matchMedia && window.matchMedia('(any-pointer: coarse)').matches;
      var hid = document.documentElement.classList.contains('kb-open') ? 0 : window.innerWidth < 700 ? Math.round(window.innerHeight * 0.44) : coarse ? Math.round(window.innerHeight * 0.5) : 0;
      var vis = sh.clientHeight - hid, head = 84;
      if (rel - head < sh.scrollTop) sh.scrollTop = Math.max(0, rel - head);
      else if (rel + t.offsetHeight + 24 > sh.scrollTop + vis) sh.scrollTop = rel + t.offsetHeight + 24 - vis;
    };
    setTimeout(keep, 30); setTimeout(keep, 320);
  }, true);
  // Keyboard gone (no box being typed in): the pop-up keeps its top edge but grows back to full height,
  // so nothing jumps under the finger and the form is not squeezed into half the screen.
  // Empty date boxes show "Tap to pick a date"; tapping turns them into the date picker.
  document.addEventListener('focusin', function (e) { var t = e.target; if (t && t.classList && t.classList.contains('date-lazy') && t.type !== 'date') { t.type = 'date'; try { t.showPicker && t.showPicker(); } catch (er) { /* not allowed here */ } } }, true);
  document.addEventListener('focusout', function (e) { var t = e.target; if (t && t.classList && t.classList.contains('date-lazy') && !t.value) t.type = 'text'; }, true);
  document.addEventListener('focusout', function (e) {
    var sc = e.target && e.target.closest && e.target.closest('.scrim'); if (!sc) return;
    setTimeout(function () {
      var a = document.activeElement;
      if (!(a && a.closest && a.closest('.scrim') === sc && /^(INPUT|TEXTAREA)$/.test(a.tagName))) sc.classList.remove('kb-typing');
    }, 120);
  }, true);
  ACT.scrim = function (el, ev) { if (ev.target === el && scrimDown === el) closeSheetAnimated(); };
  ACT.toastAction = function () { var f = UI.toastAction; toastEl.className = ''; UI.toastAction = null; if (f) f(); };
  ACT.openOrder = function (el) { UI.cat = 'all'; UI.q = ''; go('order', { orderId: el.dataset.arg }); };
  // Edit a printed bill before payment (owner 8 Dec 2026): the bill opens again with the same number; leaving or
  // collecting prints the new total. Not allowed once any money is taken. Every change is in the Activity log.
  // A printed bill can be changed before payment (owner 8 Dec 2026). From 9 Dec 2026 a cashier needs the
  // Manager PIN for it; the owner and managers go straight in. The bill keeps its number; Save & Print again after.
  function billChangeGate(o, then) {
    if (!o || o.status !== 'billed') return;
    if (!need('sell', 'You can’t change bills.')) return;
    if (o.payments.length) return toast('Part of this bill is already paid, so it can’t be changed. Cancel it instead.');
    if (can('void')) return then(false);
    if (!S.settings.pin.hash) return toast('Ask a manager or the owner to change this bill. No Manager PIN is set yet.');
    askPin('Manager approval: change printed bill ' + (o.invoiceNo || '')).then(function (ok) { if (ok) then(true); });
  }
  function reopenBill(o, approved, what) {
    o.reopened = { invoiceNo: o.invoiceNo, series: o.series, fy: o.fy, seq: o.seq, billedAt: o.billedAt, total: o.snapshot.total };
    o.status = 'open'; o.snapshot = null; // the bill is worked out live again until it is printed again
    var ops = returnLiquorStock(o);
    saveOrder(o, ops.concat([auditOp('Printed bill opened to change', 'Bill ' + o.invoiceNo + ' (' + money(o.reopened.total) + ')' + (what ? ', ' + what : '') + (approved ? ', approved with Manager PIN' : ''), o)]));
    if (UI.sheet) closeSheet(true);
    UI.cat = 'all'; UI.q = '';
    go('order', { orderId: o.id });
  }
  ACT.editBill = function (el) {
    var o = getOrder(el.dataset.arg);
    billChangeGate(o, function (ap) { reopenBill(o, ap, 'items'); toast('Bill ' + o.invoiceNo + ' is open. Change it, then Save & Print again.'); });
  };
  ACT.editBillDisc = function (el) {
    var o = getOrder(el.dataset.arg);
    if (!can('discount') && !can('void')) return toast('You cannot give discounts.');
    billChangeGate(o, function (ap) { reopenBill(o, ap, 'discount'); openSheet('discount'); });
  };
  ACT.editBillTax = function (el) {
    var o = getOrder(el.dataset.arg);
    billChangeGate(o, function (ap) { reopenBill(o, ap, 'GST'); openSheet('billTax', { approved: ap }); });
  };
  // GST on this bill only: fix a dish that has the wrong GST rate (owner 9 Dec 2026). Liquor stays on state VAT.
  // A reason is required and the change goes in the Activity log. The Menu keeps its own rate for future bills.
  SHEETS.billTax = function (a, st) {
    var o = curOrder(); if (!o) return { title: 'GST', body: '' };
    var ls = liveLines(o).filter(function (l) { return !l.liquor; });
    var rates = S.taxRates.filter(function (r) { return r.id !== 'liquor'; });
    var rows = ls.map(function (l) {
      return '<div class="field bt-row"><label for="bt-' + l.id + '">' + esc(lineTitle(l)) + ' <span class="t2">× ' + esc(l.unit === 'kg' ? E.qtyLabel(l) : String(l.qty)) + '</span></label><select class="input" id="bt-' + l.id + '" data-line="' + l.id + '">' +
        rates.map(function (r) { return '<option value="' + r.id + '"' + (r.id === l.taxRateId ? ' selected' : '') + '>' + esc(r.name) + '</option>'; }).join('') + '</select></div>';
    }).join('');
    return { title: 'GST on this bill', body: '<form class="form" data-submit="billTax" novalidate>' +
      '<p class="t2" style="margin:0">Use this only to fix a wrong GST rate on a dish. GST is set by law for each kind of food, so you can’t lower it to give a discount. Use Discount for that: GST is worked out after the discount.</p>' +
      (rows || '<p class="empty">No dishes with GST on this bill.</p>') +
      field('bt-reason', 'Reason', '<input class="input" id="bt-reason" maxlength="80" autocomplete="off" placeholder="For example: wrong GST rate on this dish">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save GST</button></form>' };
  };

  ACT.openCollect = function (el) { UI.payMethod = 'upi'; UI.splitAmount = null; UI.collectFrom = UI.screen === 'order' ? null : UI.screen; go('collect', { orderId: el.dataset.arg }); };
  ACT.leaveOrder = function () {
    var o = curOrder();
    var had = o && liveLines(o).length && !unsavedDishes(o);
    go(o && o.type === 'dine_in' && o.tableId ? 'tables' : 'home');
    // No 'Saved. Find it in Bills…' message on leaving (owner 7 Dec 2026); the table still says it is running.
    // The table turns red on the Tables screen; no message needed (owner, 29 Dec 2026).
  };
  ACT.cat = function (el) {
  // Show only the picked section (owner request 6 Dec 2026); "all" shows every dish again, grouped by section.
  UI.catOpen = false; UI.q = ''; UI.cat = el.dataset.arg || 'all'; if (UI.secShut) UI.secShut[UI.cat] = false; render();
  try { window.scrollTo(0, 0); var it = document.getElementById('items'); if (it && it.scrollTop) it.scrollTop = 0; } catch (e) {}
};
function catSet(open) {
  UI.catOpen = !!open;
  var d = document.querySelector('.catdock'); if (!d) return;
  d.classList.toggle('open', UI.catOpen);
  var f = d.querySelector('.catfab'); if (f) f.setAttribute('aria-expanded', String(UI.catOpen));
  if (UI.catOpen) { var cur = d.querySelector('.catopt[aria-current=true]') || d.querySelector('.catopt'); if (cur) try { cur.focus({ preventScroll: true }); } catch (e) {} }
}
ACT.catMenu = function () { catSet(!UI.catOpen); };
ACT.secToggle = function (el) {
  var id = el.dataset.arg; UI.secShut = UI.secShut || {}; UI.secShut[id] = !UI.secShut[id];
  var y = window.scrollY; render(); window.scrollTo(0, y);
  var b = document.querySelector('.isec-b[data-arg="' + id + '"]'); if (b) try { b.focus({ preventScroll: true }); } catch (e) {}
};
ACT.vegF = function (el) { var k = el.dataset.arg; UI.vegF = UI.vegF === k ? null : k; render(); };
// Tapping anywhere outside the sections panel closes it.
document.addEventListener('click', function (ev) {
  if (!UI.catOpen) return;
  var t = ev.target; if (t && t.isConnected && t.closest && t.closest('.catdock')) return;
  catSet(false);
});
  ACT.orderType = function (el) {
    if (el.dataset.arg !== 'dine_in' && !canTakeaway()) return toast('Takeaway and delivery are switched off for your role. Ask the owner.');
    var o = curOrder();
    o.type = el.dataset.arg;
    if (o.type !== 'dine_in') o.tableId = null;
    saveOrder(o);
    render();
    if (o.type === 'dine_in' && !o.tableId) openSheet('pickTable');
  };
  // Table button on a saved bill (owner request 9 Dec 2026): change table, or start a separate bill
  // with its own token for other customers on the same table.
  ACT.pickTable = function () {
    var o = curOrder();
    if (o && o.type === 'dine_in' && o.tableId && tableById(o.tableId) && liveLines(o).length && orderSaved(o)) return openSheet('tableOpts');
    openSheet('pickTable');
  };
  SHEETS.tableOpts = function () {
    var o = curOrder(), t = o && tableById(o.tableId); if (!t) return { title: 'Table', body: '' };
    var jg = joinOf(t.id), nm = jg ? 'Tables ' + joinName(jg) : 'Table ' + t.name;
    var others = tableOrdersAll(t.id).filter(function (x) { return x !== o; });
    var opt = function (act, arg, icon, t1, t2, cls) { return '<button class="li to-opt' + (cls ? ' ' + cls : '') + '" data-act="' + act + '"' + (arg ? ' data-arg="' + arg + '"' : '') + '><span class="aic info" aria-hidden="true">' + ic(icon, 22) + '</span><span class="grow"><span class="t1">' + t1 + '</span><span class="t2">' + t2 + '</span></span><span class="att-go" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span></button>'; };
    return { title: esc(nm) + billPartText(o), body: '<div class="form"><div class="panel">' +
      opt('tableMoveOpen', '', 'grid', 'Change table', 'Move this bill to another table. Dishes and KOTs move with it.') +
      opt('tableNewBill', t.id, 'plus', 'New bill on this table', 'Other customers on ' + esc(nm) + ' get their own bill and token.') +
      '</div>' + (others.length ? '<h3 class="h2" style="margin:4px 0 0">Other bills on this table</h3><div class="panel">' + others.map(function (x) { var b = billOf(x);
        return '<button class="li" data-act="tableBillOpen" data-arg="' + x.id + '"><span class="aic ' + (x.status === 'billed' ? 'info' : 'warn') + '" aria-hidden="true">' + ic('receipt', 20) + '</span><span class="grow"><span class="t1">Bill ' + (x.part || 1) + (x.token ? ' · ' + esc(tokenOf(x)) : '') + '</span><span class="t2">' + plural(b.itemCount, 'item', 'items') + ' · ' + money(b.total) + (x.status === 'billed' ? ' · printed' : '') + '</span></span></button>';
      }).join('') + '</div>' : '') + '</div>' };
  };
  ACT.tableMoveOpen = function () { closeSheet(true); openSheet('pickTable', { move: true }); };
  // Moving a saved bill onto a table that already has a bill: it joins that table as a separate bill.
  SHEETS.tableMoveBusy = function (a) {
    var t = tableById(a.tableId);
    return { title: 'Table ' + esc(t ? t.name : '') + ' has a bill', body: '<p style="margin:0">Move this bill to table ' + esc(t ? t.name : '') + ' as a separate bill? Both bills stay apart, each with its own token.</p>' +
      '<div class="btnrow"><button class="btn btn-soft flex1" data-act="closeSheet">Keep it here</button><button class="btn btn-primary flex1" data-act="tableMoveYes" data-arg="' + a.tableId + '">Move here</button></div>' };
  };
  function moveOrderToTable(o, t) {
    var from = o.tableId && tableById(o.tableId), others = tableOrdersAll(t.id).filter(function (x) { return x !== o; });
    o.tableId = t.id; o.type = 'dine_in';
    o.part = others.length ? others.reduce(function (m, x) { return Math.max(m, x.part || 1); }, 0) + 1 : 1;
    saveOrder(o, (from && from.id !== t.id) ? [auditOp('Table changed', (tokenOf(o) ? tokenOf(o) + ': ' : '') + 'table ' + from.name + ' to table ' + t.name, o)] : []);
    return others.length;
  }
  ACT.tableMoveYes = function (el) {
    var o = curOrder(), t = tableById(el.dataset.arg); if (!o || !t) return;
    moveOrderToTable(o, t); closeSheet(true); render();
    toast('Moved to table ' + t.name + ' as bill ' + o.part + '.');
  };

  ACT.tablePick = function (el) {
    var o = curOrder();
    var t = tableById(el.dataset.arg);
    var busy = tableOrder(t.id);
    if (busy && busy !== o && liveLines(o).length && orderSaved(o)) { closeSheet(true); return openSheet('tableMoveBusy', { tableId: t.id }); }
    if (busy && busy !== o) {
      closeSheet(true);
      UI.cat = 'all'; UI.q = '';
      go(busy.status === 'billed' ? 'collect' : 'order', { orderId: busy.id });
      toast('Table ' + t.name + ' has an open bill. Opened it.');
      return;
    }
    var moved = o.tableId && o.tableId !== t.id && o.kots.length;
    if (o.tableId && o.tableId !== t.id && orderSaved(o)) { moveOrderToTable(o, t); closeSheet(); render(); toast('Moved to table ' + t.name + '.'); return; }
    o.tableId = t.id;
    o.type = 'dine_in';
    saveOrder(o);
    closeSheet();
    render();
    if (moved) toast('Moved to table ' + t.name + '.');
  };
  ACT.customer = function () { openSheet('customer'); };
  ACT.addItem = function (el) {
    var o = curOrder(), it = itemById(el.dataset.arg);
    if (!o || !it || !it.inStock) return;
    if (it.soldBy === 'weight') return openSheet('weight', { itemId: it.id });
    if (it.variants.length || it.addons.length || packOf(it).length) return openSheet('options', { itemId: it.id });
    addLine(o, it, { qty: 1 });
    render();
  };
  ACT.optPack = function (el) {
    var st = UI.sheet.state, p = el.dataset.arg.split(':');
    st.pack[p[0]] = Math.max(0, Math.min(20, (st.pack[p[0]] || 0) + Number(p[1]))); renderSheet();
  };
  ACT.packEditQty = function (el) {
    keepItemForm();
    var p = el.dataset.arg.split(':'), r = UI.sheet.state.pack[Number(p[0])];
    r.qty = String(Math.max(1, Math.min(20, (Number(r.qty) || 1) + Number(p[1]))));
    renderSheet(); restoreItemForm();
  };
  // − / + right on the bill for a dish not yet sent to the kitchen (owner 11 Dec 2026).
  ACT.packInline = function (el) {
    var o = curOrder(), a = el.dataset.arg.split(':'), l = o && o.lines.filter(function (x) { return x.id === a[0]; })[0];
    if (!l || !l.pack || o.status !== 'open') return;
    if (l.kotNo) return openSheet('packChange', { lineId: l.id });
    var base = l.unitPricePaise - l.pack.reduce(function (t, p) { return t + (p.qty - p.inc) * p.pricePaise; }, 0);
    var pk = l.pack.map(function (p) { return p.id === a[1] ? Object.assign({}, p, { qty: Math.max(0, Math.min(20, p.qty + Number(a[2]))) }) : p; });
    var calc = packCalc(base, pk);
    if (calc.unit < 0) return toast('The price can’t go below zero.');
    l.pack = pk; l.unitPricePaise = calc.unit;
    l.addons = (l.addons || []).filter(function (x) { return !x.pk; }).concat(packLabelAddons(calc.labels));
    saveOrder(o); render();
  };
  ACT.packChange = function (el) {
    var o = curOrder(), l = o && o.lines.filter(function (x) { return x.id === el.dataset.arg; })[0];
    if (!l || !l.pack) return;
    if (o.status !== 'open') return toast('This bill is printed. Open it with Change this bill first.');
    openSheet('packChange', { lineId: l.id });
  };
  ACT.packStep = function (el) {
    var st = UI.sheet.state, p = el.dataset.arg.split(':');
    st.pack[p[0]] = Math.max(0, Math.min(20, (st.pack[p[0]] || 0) + Number(p[1]))); renderSheet();
  };
  ACT.packSave = function () {
    var o = curOrder(), a = UI.sheet.args, st = UI.sheet.state, l = o && o.lines.filter(function (x) { return x.id === a.lineId; })[0];
    if (!l) return;
    var changes = l.pack.map(function (p) { return { p: p, d: st.pack[p.id] - p.qty }; }).filter(function (c) { return c.d; });
    if (!changes.length) { closeSheet(true); return; }
    var base = l.unitPricePaise - l.pack.reduce(function (t, p) { return t + (p.qty - p.inc) * p.pricePaise; }, 0);
    var pk = l.pack.map(function (p) { return Object.assign({}, p, { qty: st.pack[p.id] }); });
    var calc = packCalc(base, pk);
    if (calc.unit < 0) return sheetErr('The pack price can’t go below zero.');
    var apply = function (line) {
      line.pack = pk; line.unitPricePaise = calc.unit;
      line.addons = (line.addons || []).filter(function (x) { return !x.pk; }).concat(packLabelAddons(calc.labels));
    };
    if (!l.kotNo) { apply(l); saveOrder(o); closeSheet(true); render(); toast('Pack changed.'); return; }
    var takesOut = changes.some(function (c) { return c.d < 0; });
    var go2 = function (approved) {
      var line = l;
      if (l.qty > 1) { // change one pack only
        l.qty -= 1;
        line = JSON.parse(JSON.stringify(l)); line.id = uid(); line.qty = 1; line.addedAt = nowIso();
        o.lines.splice(o.lines.indexOf(l) + 1, 0, line);
      }
      var before = line.unitPricePaise;
      apply(line);
      var dk = todayKey(), no = (S.counters.kot[dk] || 0) + 1; S.counters.kot[dk] = no;
      var chLabels = changes.map(function (c) { return (c.d > 0 ? 'add ' : 'remove ') + Math.abs(c.d) + ' ' + c.p.name; });
      var kot = { no: no, day: dk, at: nowIso(), status: 'new', note: 'PACK CHANGE', by: UI.user ? UI.user.name : '', change: true,
        items: [{ lineId: line.id, itemId: line.itemId, name: 'CHANGE: ' + line.name, variant: line.variant, addons: chLabels, qty: 1, unit: line.unit, note: '' }] };
      o.kots.push(kot);
      var outs = changes.filter(function (c) { return c.d < 0; });
      if (outs.length) {
        o.cxLog = o.cxLog || [];
        o.cxLog.push({ at: nowIso(), by: UI.user ? UI.user.name : '', reason: 'Pack changed (taken out of ' + line.name + ')', entries: outs.map(function (c) { return { itemId: null, name: c.p.name + ' (in ' + line.name + ')', variant: '', qty: -c.d, unit: 'pc', kno: no, pricePaise: -c.d * c.p.pricePaise }; }) });
      }
      o.updatedAt = nowIso();
      persist([kvOp('counters'), orderOp(o), auditOp('Pack changed after KOT', line.name + ': ' + chLabels.join(', ') + '. Price ' + money(before) + ' to ' + money(line.unitPricePaise) + (approved ? ', approved with Manager PIN' : ''), o)]);
      if (kotAutoOn()) setTimeout(function () { printKot(o, kot); }, 250);
      closeSheet(true); render(); toast('Change KOT ' + no + ' sent. Pack is now ' + money(line.unitPricePaise) + '.');
    };
    if (takesOut && !can('void')) {
      if (!S.settings.pin.hash) return sheetErr('Taking items out after the KOT needs a manager. No Manager PIN is set yet.');
      return askPin('Manager approval: take items out of ' + l.name).then(function (ok) { if (ok) go2(true); });
    }
    go2(false);
  };
  ACT.optVariant = function (el) { UI.sheet.state.variant = el.dataset.arg; renderSheet(); };
  ACT.optAddon = function (el) {
    var st = UI.sheet.state, id = el.dataset.arg, i = st.addons.indexOf(id);
    if (i >= 0) st.addons.splice(i, 1); else st.addons.push(id);
    renderSheet();
  };
  ACT.optQty = function (el) { var st = UI.sheet.state; st.qty = Math.max(1, Math.min(99, st.qty + Number(el.dataset.arg))); renderSheet(); };
  ACT.quickNote = function (el) {
    var st = UI.sheet.state;
    st.note = toggleNote(st.note, el.dataset.arg, 80);
    renderSheet();
  };
  ACT.optAdd = function () {
    var st = UI.sheet.state, it = itemById(UI.sheet.args.itemId), o = curOrder();
    var v = it.variants.filter(function (x) { return x.id === st.variant; })[0] || null;
    var adds = it.addons.filter(function (x) { return st.addons.indexOf(x.id) >= 0; });
    if (addLine(o, it, { variant: v, addons: adds, qty: st.qty, note: st.note, pack: packOf(it).length ? st.pack : null }) === false) return;
    closeSheet();
    render();
  };
  ACT.gramsQuick = function (el) { UI.sheet.state.grams = Number(el.dataset.arg); UI.sheet.state.auto = false; UI.sheet.state.fromScale = false; renderSheet(); };
  ACT.weightAdd = function () {
    var g = UI.sheet.state.grams;
    if (!g || g < 1 || g > 50000) return sheetErr('Type a weight between 1 g and 50 kg.');
    var it = itemById(UI.sheet.args.itemId);
    addLine(curOrder(), it, { qty: round3(g / 1000) });
    closeSheet();
    render();
  };
  ACT.billSheet = function () { UI.billExtra = null; openSheet('bill'); };
  // "−" on a dish card: take one off. Food not yet sent to the kitchen comes off straight away;
  // food already on a KOT goes through the usual manager PIN, reason and audit (lineMinus).
  ACT.tileMinus = function (el) {
    var o = curOrder(); if (!o) return;
    var mine = liveLines(o).filter(function (l) { return l.itemId === el.dataset.arg; });
    if (!mine.length) return;
    var open = mine.filter(function (l) { return !l.kotNo; }), l = (open.length ? open : mine)[(open.length ? open : mine).length - 1];
    if (l.kotNo) return ACT.lineMinus({ dataset: { arg: l.id } });
    if (l.unit === 'kg' || l.qty <= 1) o.lines = o.lines.filter(function (x) { return x !== l; }); else l.qty -= 1;
    saveOrder(o);
    render();
  };
  ACT.linePlus = function (el) {
    var o = curOrder(), l = o.lines.filter(function (x) { return x.id === el.dataset.arg; })[0];
    if (!l) return;
    if (l.kotNo) {
      var copy = JSON.parse(JSON.stringify(l));
      copy.id = uid(); copy.qty = 1; copy.kotNo = null; copy.addedAt = nowIso();
      o.lines.push(copy);
    } else l.qty += 1;
    saveOrder(o);
    render();
  };
  ACT.lineMinus = function (el) {
    var o = curOrder(), l = o.lines.filter(function (x) { return x.id === el.dataset.arg; })[0];
    if (!l) return;
    var whole = l.unit === 'kg' || l.qty <= 1;
    var apply = function (reason) {
      var extra = [], cxEntries = [];
      if (l.kotNo) {
        extra.push(auditOp('Item cancelled after KOT', (l.unit === 'kg' ? E.qtyLabel(l) : '1') + ' x ' + lineTitle(l) + ', ' + whereOf(o) + ', KOT ' + l.kotNo + '. Reason: ' + reason, o));
        kotMarkCancel(o, l, whole ? l.qty : 1, whole);
        cxEntries = [{ kno: l.kotNo, name: l.name, variant: l.variant, unit: l.unit, qty: whole ? l.qty : 1, itemId: l.itemId }];
        if (whole) { l.cancelled = true; l.cancelReason = reason; } else l.qty -= 1;
      } else if (whole) {
        o.lines = o.lines.filter(function (x) { return x !== l; });
      } else {
        l.qty -= 1;
      }
      saveOrder(o, extra);
      if (UI.screen === 'collect') { closeSheet(true); if (!liveLines(o).length) go('order'); }
      else if (!liveLines(o).length && !o.kots.length) closeSheet(true);
      else if (!UI.sheet || UI.sheet.name !== 'bill') openSheet('bill');
      render();
      if (cxEntries.length) afterCancel(o, cxEntries, reason, false, lineTitle(l) + ' cancelled.');
    };
    if (!l.kotNo) return apply(null);
    askPin('Cancelling food already sent to the kitchen').then(function (ok) {
      if (!ok) return;
      openSheet('reason', { title: 'Why cancel ' + lineTitle(l) + '?', button: 'Cancel item', danger: true, quick: ['Customer changed mind', 'Wrong item entered', 'Took too long'], onDone: apply });
    });
  };
  ACT.lineNote = function (el) { openSheet('lineNote', { lineId: el.dataset.arg }); };
  ACT.lineNoteSave = function () {
    var o = curOrder(), l = o.lines.filter(function (x) { return x.id === UI.sheet.args.lineId; })[0];
    if (l && !l.kotNo) { l.note = (UI.sheet.state.note || '').trim().slice(0, 80); saveOrder(o); }
    openSheet('bill');
    render();
  };
  ACT.discountSheet = function () { openSheet('discount'); };
  ACT.discType = function (el) { var st = UI.sheet.state; st.type = el.dataset.arg; st.value = ''; renderSheet(); };
  ACT.discQuick = function (el) { UI.sheet.state.value = el.dataset.arg; renderSheet(); };
  ACT.discRemove = function () {
    var o = curOrder();
    var was = o.discount;
    o.discount = null;
    saveOrder(o, [auditOp('Discount removed', (was.type === 'percent' ? E.percentLabel(was.bp) : money(was.paise)) + ' on ' + whereOf(o), o)]);
    openSheet('bill');
    render();
  };
  ACT.discApply = function () {
    if (!need('discount', 'You cannot give discounts.')) return;
    var st = UI.sheet.state, o = curOrder();
    var bill = billOf(o);
    var d, pctBp;
    if (st.type === 'percent') {
      var bp = E.parsePercentBp(st.value);
      if (bp == null || bp <= 0) return sheetErr('Type a percent between 0 and 100.');
      d = { type: 'percent', bp: bp };
      pctBp = bp;
    } else {
      var p = E.parseRupees(st.value);
      if (p == null || p <= 0) return sheetErr('Type an amount' + inCur() + '.');
      if (p > bill.subtotal) return sheetErr('The discount can’t be more than ' + money(bill.subtotal) + '.');
      d = { type: 'amount', paise: p };
      pctBp = bill.subtotal ? Math.ceil(p * 10000 / bill.subtotal) : 10000;
    }
    d.reason = (st.reason || '').trim().slice(0, 60);
    var limit = S.settings.tax.cashierDiscountLimitBp;
    var applyIt = function (byManager) {
      o.discount = d;
      var label = d.type === 'percent' ? E.percentLabel(d.bp) : money(d.paise);
      saveOrder(o, [auditOp('Discount given', label + ' on ' + whereOf(o) + (byManager ? ', approved with manager PIN' : '') + '. Reason: ' + (d.reason || 'none'), o)]);
      openSheet('bill');
      render();
      toast('Discount of ' + label + ' added.');
    };
    if (pctBp > limit) {
      if (!d.reason) return sheetErr('A discount above ' + E.percentLabel(limit) + ' needs a reason.');
      askPin('A discount above ' + E.percentLabel(limit)).then(function (ok) { if (ok) applyIt(true); });
    } else applyIt(false);
  };
  ACT.sendKot = function () {
    if (!need('kot', 'You cannot send orders to the kitchen.')) return;
    var o = curOrder();
    if (o.type === 'dine_in' && !o.tableId) { openSheet('pickTable'); toast('Choose a table first.'); return; }
    var k = sendKot(o);
    if (UI.sheet) closeSheet(true);
    render();
    if (k) toast((o.token ? tokenOf(o) + ' sent to the kitchen (KOT ' + k.no + ').' : 'KOT ' + k.no + ' sent to the kitchen.'), { label: 'Reprint', fn: function () { printKot(o, k, '', true); } });
  };
  // Save: keep the order open (token kept) and go back, so the next customer can be served. Collect later.
  // KOT & Save: send any new dishes to the kitchen, keep the order open, and go back for the next customer.
  ACT.kotSave = function () {
    var o = curOrder();
    if (!o || !liveLines(o).length) return;
    if (UI.sheet && UI.sheet.name === 'bill') closeSheet(true);
    if (o.type === 'dine_in' && !o.tableId) { openSheet('pickTable'); toast('Choose a table first.'); return; }
    var k = can('kot') ? sendKot(o) : null;
    ensureToken(o); o.updatedAt = nowIso(); UI.editBase = null;
    persist([kvOp('counters'), orderOp(o)]);
    if (UI.sheet) closeSheet(true);
    go(o.type === 'dine_in' ? 'tables' : 'home');
    toast(tokenOf(o) + (k ? ' sent to the kitchen (KOT ' + k.no + ') and saved.' : ' saved.'), k ? { label: 'Reprint', fn: function () { printKot(o, k, '', true); } } : null);
  };
  // Save & Print (owner request 6 Dec 2026): send new dishes to the kitchen (when the kitchen is on), give the bill
  // its number, print it for the customer, and keep it unpaid. The table turns "Bill printed"; payment is taken later.
  ACT.savePrint = function () {
    var o = curOrder();
    if (!o || !liveLines(o).length) return;
    // Same rule as the button: only roles that may collect payment give a bill its number (Phase 0 audit, 25 Dec 2026).
    if (!can('collect')) { toast('Only the cashier or manager can print the bill. Use KOT & Save.'); return; }
    if (UI.sheet && UI.sheet.name === 'bill') closeSheet(true);
    if (o.type === 'dine_in' && !o.tableId) { openSheet('pickTable'); toast('Choose a table first.'); return; }
    var pending = liveLines(o).some(function (l) { return !l.kotNo; });
    var k = kitchenOn() && can('kot') && pending ? sendKot(o) : null;
    ensureToken(o); o.updatedAt = nowIso(); UI.editBase = null;
    persist([kvOp('counters'), orderOp(o)]);
    try { printBill(o); } catch (e) { toast(e.message); return; }
    if (UI.sheet) closeSheet(true);
    go(o.type === 'dine_in' ? 'tables' : 'home');
    toast((o.invoiceNo ? 'Bill ' + o.invoiceNo : tokenOf(o)) + ' printed and saved' + (k ? ', KOT ' + k.no + ' sent to the kitchen' : '') + '. Collect payment when the customer pays.',
      { label: 'Reprint', fn: function () { printBill(o); } });
  };
  ACT.saveOrder = function () {
    var o = curOrder();
    if (!o || !liveLines(o).length) return;
    if (o.type === 'dine_in' && !o.tableId) { openSheet('pickTable'); toast('Choose a table first.'); return; }
    ensureToken(o);
    o.updatedAt = nowIso(); UI.editBase = null;
    persist([kvOp('counters'), orderOp(o)]);
    if (UI.sheet) closeSheet(true);
    var unsent = kitchenOn() && liveLines(o).some(function (l) { return !l.kotNo; });
    go(o.type === 'dine_in' ? 'tables' : 'home');
    toast(tokenOf(o) + ' saved' + (unsent ? '. Some dishes are not sent to the kitchen yet.' : '.') + ' Collect payment from Bills when ready.');
  };
  // Takeaway / Delivery with a kitchen: send the new dishes as a KOT, save, then go straight to payment.
  ACT.kotCollect = function () {
    var o = curOrder();
    if (!o || !liveLines(o).length) return;
    if (!need('collect', 'Only a cashier or manager can take payment.')) return;
    if (UI.sheet && UI.sheet.name === 'bill') closeSheet(true);
    var k = can('kot') && liveLines(o).some(function (l) { return !l.kotNo; }) ? sendKot(o) : null;
    ensureToken(o); o.updatedAt = nowIso(); UI.editBase = null;
    persist([kvOp('counters'), orderOp(o)]);
    UI.collectFrom = null; UI.payMethod = 'upi'; UI.splitAmount = null;
    go('collect');
    if (k) toast('KOT ' + k.no + ' sent to the kitchen. Now take payment.', { label: 'Reprint', fn: function () { printKot(o, k, '', true); } });
  };
  ACT.toCollect = function () { UI.collectFrom = null;
    if (!need('collect', 'Only a cashier or manager can take payment.')) return;
    var o = curOrder();
    if (UI.sheet && UI.sheet.name === 'bill') closeSheet(true);
    if (!liveLines(o).length) return;
    UI.payMethod = 'upi';
    UI.splitAmount = null;
    go('collect');
  };
  // Back from Collect returns to where the cashier came from (Orders, Bills, Tables), not the menu (owner 8 Dec 2026).
  ACT.collectBack = function () { var o = curOrder(), from = UI.collectFrom; UI.collectFrom = null; if (from && from !== 'collect' && SCREENS[from]) return go(from, { discardOk: true }); go(o && o.status === 'open' ? 'order' : 'home'); };
  ACT.payMethod = function (el) { if (el.dataset.arg === 'credit' && !featOK('credit')) return planLock('credit'); UI.payMethod = el.dataset.arg; UI.splitAmount = null; render(); };
  function afterPay(o, st) {
    if (st.due === 0) { go('paid'); }
    else { render(); toast(money(st.due) + ' is still due.'); }
  }
  // Runs a payment, waits for the save, then goes to the next screen. Keeps the bill open on failure.
  function payThen(o, promise) {
    var btns = appEl.querySelectorAll('[data-act^="pay"], [data-act="splitPay"]');
    Array.prototype.forEach.call(btns, function (b) { b.disabled = true; });
    return promise.then(function (st) { afterPay(o, st); }, function (e) {
      // The bill is back to how it was before this payment. Show that exact state again.
      UI.screen = o.status === 'open' ? 'order' : 'collect';
      render();
      toast(e.message || 'The payment could not be saved.');
    });
  }
  ACT.payUpi = function () {
    var o = curOrder();
    var ref = ((document.getElementById('upi-ref') || {}).value || '').trim();
    if (upiRefError(ref)) { showErr('upi-ref', upiRefError(ref)); return; }
    var due = E.paymentState(billOf(o).total, o.payments).due;
    payThen(o, recordPayment(o, 'upi', due, { ref: ref.slice(0, 30) }));
  };
  ACT.payCard = function () {
    var o = curOrder();
    var ref = (document.getElementById('card-ref') || {}).value || '';
    var due = E.paymentState(billOf(o).total, o.payments).due;
    payThen(o, recordPayment(o, 'card', due, { ref: ref.trim().slice(0, 20) }));
  };
  ACT.cashQuick = function (el) {
    var input = document.getElementById('cash-in');
    input.value = E.paiseToDecimal(Number(el.dataset.arg)).replace(/\.00$/, '');
    INP.cashInput(input);
  };
  ACT.payCash = function () {
    var o = curOrder();
    var due = E.paymentState(billOf(o).total, o.payments).due;
    var raw = document.getElementById('cash-in').value;
    var t = raw.trim() === '' ? due : E.parseRupees(raw);
    if (t == null || t <= 0) { showErr('cash-in', 'Type the cash amount' + inCur() + '.'); return; }
    var amount = Math.min(t, due);
    payThen(o, recordPayment(o, 'cash', amount, { tenderedPaise: t, changePaise: t > due ? t - due : 0 }));
  };
  ACT.splitPay = function (el) {
    var o = curOrder();
    var due = E.paymentState(billOf(o).total, o.payments).due;
    var raw = document.getElementById('split-amt').value;
    var a = raw.trim() === '' ? due : E.parseRupees(raw);
    if (a == null || a <= 0) { showErr('split-amt', 'Type the amount for this part.'); return; }
    if (a > due) { showErr('split-amt', 'Only ' + money(due) + ' is due.'); return; }
    var sref = ((document.getElementById('split-ref') || {}).value || '').trim();
    if (el.dataset.arg === 'upi' && upiRefError(sref)) { showErr('split-ref', upiRefError(sref)); return; }
    UI.splitAmount = null;
    payThen(o, recordPayment(o, el.dataset.arg, a, el.dataset.arg === 'upi' ? { ref: sref.slice(0, 30) } : {}));
  };
  ACT.closeZero = function () {
    var o = curOrder();
    var ops = finalizeOps(o);
    o.status = 'paid'; o.paidAt = nowIso();
    persist(ops.concat([orderOp(o)]));
    go('paid');
  };
  ACT.printBill = function (el) {
    var o = getOrder(el.dataset.arg) || curOrder();
    try { printBill(o); } catch (e) { toast(e.message); }
  };
  ACT.printKot = function (el) {
    var parts = el.dataset.arg.split(':'), o = getOrder(parts[0]);
    printKot(o, o.kots[Number(parts[1])], parts[2] || '', true);
  };
  // arg = order id : KOT index : station id (empty = the whole KOT, as on a single-kitchen screen).
  ACT.kotNext = function (el) {
    if (!need('kitchen', 'Only the kitchen can change KOT status.')) return;
    var parts = el.dataset.arg.split(':'), o = getOrder(parts[0]), k = o && o.kots[Number(parts[1])], sid = parts[2] || '';
    if (!k) return;
    var next = { new: 'preparing', preparing: 'ready', ready: 'served' }, cur = kSt(k, sid);
    if (next[cur]) { setKotStatus(k, sid, next[cur]); saveOrder(o); render(); }
  };
  ACT.kotReady = function (el) {
    if (!need('kitchen', 'Only the kitchen can change KOT status.')) return;
    var parts = el.dataset.arg.split(':'), o = getOrder(parts[0]), k = o && o.kots[Number(parts[1])], sid = parts[2] || '';
    if (!k) return;
    var cur = kSt(k, sid);
    if (cur === 'new' || cur === 'preparing') { setKotStatus(k, sid, 'ready'); saveOrder(o); render(); }
  };
  ACT.kdStation = function (el) {
    UI.kdStation = el.dataset.arg || ''; UI.kdPrevNew = null; UI.kdFilter = 'all';
    try { localStorage.setItem('kiro.kdStation', UI.kdStation); } catch (e) {}
    render();
  };
  ACT.kdFilter = function (el) { UI.kdFilter = el.dataset.arg || 'all'; render(); };
  // Tap a dish to tick it off while cooking; tap again to undo. Saved on the KOT so every kitchen screen sees it.
  ACT.kxItem = function (el) {
    if (!need('kitchen', 'Only the kitchen can change KOT status.')) return;
    var p = el.dataset.arg.split(':'), o = getOrder(p[0]), k = o && o.kots[Number(p[1])], it = k && k.items[Number(p[2])];
    if (!it || k.status === 'served') return;
    it.done = !it.done; saveOrder(o); render();
  };
  ACT.kdSound = function () {
    S.settings.kitchenSound = !S.settings.kitchenSound;
    persist([kvOp('settings')]);
    if (S.settings.kitchenSound) kdChime();
    render();
    toast(S.settings.kitchenSound ? 'A bell rings for new orders, and a warning sound plays when an order is cancelled.' : 'Kitchen sounds are off.');
  };
  ACT.kdFull = function () {
    try {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen();
    } catch (e) { toast('Full screen is not available on this device.'); }
  };
  ACT.cxSysAsk = function () { cxSysAsk(); };
  ACT.cxNoteOk = function () { (UI.cxNotes || []).forEach(function (n) { UI.cxNoteSeen[n.id] = 1; }); cxNoteDraw(); };
  ACT.cxReprint = function (el) { var o = getOrder(el.dataset.arg); if (o) reprintCancel(o, null); };
  ACT.kdCxClear = function (el) {
    var p = el.dataset.arg.split(':'), o = getOrder(p[0]), k = o && o.kots[Number(p[1])];
    if (!k) return;
    k.cxCleared = nowIso(); saveOrder(o); render();
  };
  ACT.kdCxPrint = function (el) {
    var p = el.dataset.arg.split(':'), o = getOrder(p[0]), k = o && o.kots[Number(p[1])];
    if (!k) return;
    reprintCancel(o, k.no);
  };
  ACT.kdCxOk = function () { (UI.kdCxKnown ? Object.keys(UI.kdCxKnown) : []).forEach(function (k) { UI.kdCxSeen[k] = 1; }); render(); };
  ACT.kitchenAll = function () { UI.kitchenAll = !UI.kitchenAll; closeSheet(true); render(); };
  ACT.kitchenRefresh = function () { closeSheet(true); render(); toast('Orders refreshed.'); };
  ACT.kitchenMenu = function () { openSheet('kitchenMenu'); };
  SHEETS.kitchenMenu = function () {
    var signed = staffMode() && UI.user;
    return { title: 'Kitchen menu', body: '<div class="optlist" role="menu">' +
      '<button class="opt" role="menuitem" data-act="kitchenAll"><span style="display:flex;align-items:center;gap:10px">' + ic('clock', 20) + (UI.kitchenAll ? 'Hide served orders' : 'Show served orders') + '</span></button>' +
      (can('settings') ? '<button class="opt" role="menuitem" data-act="goto" data-arg="stations"><span style="display:flex;align-items:center;gap:10px">' + ic('pot', 20) + 'Kitchen stations' + (multiStation() ? ' (' + stations().length + ')' : '') + '</span></button>' : '') +
      '<button class="opt" role="menuitem" data-act="kitchenRefresh"><span style="display:flex;align-items:center;gap:10px">' + ic('refresh', 20) + 'Refresh orders</span></button>' +
      (signed ? '<button class="opt" role="menuitem" data-act="goto" data-arg="attendance"><span style="display:flex;align-items:center;gap:10px">' + ic('clock', 20) + 'Attendance (check in or out)</span></button>' : '') +
      (signed ? '<button class="opt" role="menuitem" data-act="signOut"><span style="display:flex;align-items:center;gap:10px">' + ic('lock', 20) + 'Sign out</span></button>' : '') +
      '</div>' };
  };
  ACT.tableTap = function (el) {
    var t = tableById(el.dataset.arg), o = tableOrder(t.id), jg = joinOf(t.id);
    UI.cat = 'all'; UI.q = '';
    if (tableOrdersAll(t.id).length >= 2) return openSheet('tableBills', { tableId: t.id });
    if (!o && jg) { o = newOrder('dine_in', jg.tables[0]); go('order', { orderId: o.id }); }
    else if (!o) { o = newOrder('dine_in', t.id); go('order', { orderId: o.id }); }
    else if (o.status === 'billed') { UI.payMethod = 'upi'; UI.splitAmount = null; go('collect', { orderId: o.id }); }
    else go('order', { orderId: o.id });
  };
  // Another group of customers on the same table gets its own bill (owner request 7 Dec 2026).
  ACT.tableNewBill = function (el) {
    var t = tableById(el.dataset.arg); if (!t) return;
    var jg = joinOf(t.id), all = tableOrdersAll(t.id);
    var part = all.reduce(function (m, x) { return Math.max(m, x.part || 1); }, 0) + 1;
    var o = newOrder('dine_in', jg ? jg.tables[0] : t.id); o.part = all.length ? part : 1;
    closeSheet(true); UI.cat = 'all'; UI.q = '';
    go('order', { orderId: o.id });
    if (all.length) toast('New bill ' + o.part + ' on ' + (jg ? 'tables ' + joinName(jg) : 'table ' + t.name) + '. It gets its own token when you save.');
  };
  ACT.tableBillOpen = function (el) {
    var o = getOrder(el.dataset.arg); if (!o) return;
    closeSheet(true); UI.cat = 'all'; UI.q = '';
    if (o.status === 'billed') { UI.payMethod = 'upi'; UI.splitAmount = null; go('collect', { orderId: o.id }); } else go('order', { orderId: o.id });
  };
  SHEETS.tableBills = function (a) {
    var t = tableById(a.tableId), list = tableOrdersAll(a.tableId);
    return { title: 'Table ' + esc(t ? t.name : ''), body: '<div class="form"><p class="t2" style="margin:0">This table has ' + list.length + ' separate bills. Pick one, or start another for new customers.</p><div class="panel">' +
      list.map(function (o) { var b = billOf(o);
        return '<button class="li" data-act="tableBillOpen" data-arg="' + o.id + '"><span class="aic ' + (o.status === 'billed' ? 'info' : 'warn') + '" aria-hidden="true">' + ic('receipt', 20) + '</span><span class="grow"><span class="t1">Bill ' + (o.part || 1) + (o.token ? ' · ' + esc(tokenOf(o)) : '') + '</span><span class="t2">' + plural(b.itemCount, 'item', 'items') + ' · ' + (o.status === 'billed' ? 'bill printed, not paid' : 'running') + '</span></span><b class="tnum">' + money(b.total) + '</b></button>';
      }).join('') + '</div><button class="btn btn-primary block" data-act="tableNewBill" data-arg="' + a.tableId + '">' + ic('plus', 20, 2.2) + 'New bill on this table</button></div>' };
  };
  ACT.area = function (el) { UI.area = el.dataset.arg; render(); };
  // A fitting picture for an area from its name; anything else gets the tables picture.
  function areaIcon(name) {
    var n = String(name || '').toLowerCase();
    if (/\bac\b|a\/c|air|cool/.test(n)) return 'snow';
    if (/out|garden|lawn|terrace|open|patio|park/.test(n)) return 'tree';
    if (/roof|upstair|first floor|1st|floor|level/.test(n)) return 'stairs';
    if (/family|party|group|banquet/.test(n)) return 'users';
    if (/vip|private|premium|royal/.test(n)) return 'crown';
    if (/hall|main|dining|inside|indoor|ground/.test(n)) return 'dinein';
    if (/bar|lounge/.test(n)) return 'cup';
    return 'grid';
  }
  // ----- Join tables -----
  function tidyJoins() {
    // A join ends by itself once its bill is paid or cancelled (it had a bill, and now no table in it has one).
    var j = tableJoins(), keep = j.filter(function (g) {
      if (g.tables.filter(function (id) { return tableById(id); }).length < 2) return false;
      var live = g.tables.some(function (id) { return tableOrderOwn(id); });
      if (live) { g.used = true; return true; }
      return !g.used;
    });
    if (keep.length !== j.length) { S.settings.tableJoins = keep; persist([kvOp('settings')]); }
  }
  function joinBar(pick) {
    var g = pick.length === 1 ? joinOf(pick[0]) : null;
    var seats = pick.reduce(function (s, id) { var t = tableById(id); return s + (t ? t.seats : 0); }, 0);
    var names = pick.map(function (id) { return tableById(id).name; }).join(' + ');
    return '<div class="jbar" role="region" aria-label="Join tables"><span class="grow"><span class="t1">' + (pick.length ? esc(names) + ' · ' + seats + ' seats' : 'Pick 2 or more tables') + '</span>' +
      '<span class="t2">' + (pick.length < 2 ? 'Tap each table the group sits at.' : 'They will share one bill.') + '</span></span>' +
      '<button class="btn btn-soft" data-act="joinCancel">Cancel</button>' +
      (g ? '<button class="btn btn-outline" data-act="joinSplit" data-arg="' + g.id + '">Separate</button>' : '') +
      '<button class="btn btn-primary" data-act="joinSave"' + (pick.length >= 2 ? '' : ' disabled') + '>' + ic('link', 18, 2.2) + 'Join tables</button></div>';
  }
  ACT.joinStart = function () { UI.joinPick = []; render(); };
  ACT.joinCancel = function () { UI.joinPick = null; render(); };
  ACT.joinToggle = function (el) {
    var id = el.dataset.arg, p = UI.joinPick || (UI.joinPick = []), o = tableOrder(id), g = joinOf(id), i = p.indexOf(id);
    if (i >= 0) { p.splice(i, 1); return render(); }
    if (o && o.status === 'billed') return toast('That table’s bill is printed. Collect it first.');
    if (g) { UI.joinPick = [id]; render(); return toast('Already joined: ' + joinName(g) + '. Tap Separate to split them.'); }
    if (p.length === 1 && joinOf(p[0])) p.length = 0;
    var withBill = p.concat([id]).filter(function (x) { return tableOrderOwn(x); });
    if (withBill.length > 1) return toast('Two of these tables already have bills. Move one group first.');
    p.push(id); render();
  };
  ACT.joinSave = function () {
    var p = (UI.joinPick || []).filter(function (id) { return tableById(id) && !joinOf(id); });
    if (p.length < 2) return toast('Pick 2 or more free tables.');
    // The table that already has the bill goes first, so the bill stays where it is.
    p.sort(function (a, b) { return (tableOrderOwn(b) ? 1 : 0) - (tableOrderOwn(a) ? 1 : 0); });
    var g = { id: uid(), tables: p, at: nowIso(), by: UI.user ? UI.user.name : '', used: !!tableOrderOwn(p[0]) };
    S.settings.tableJoins = tableJoins().concat([g]);
    UI.joinPick = null;
    persist([kvOp('settings'), auditOp('Tables joined', joinName(g) + ', ' + joinSeats(g) + ' seats')]);
    render(); toast('Joined ' + joinName(g) + ': ' + joinSeats(g) + ' seats, one bill.');
  };
  ACT.joinSplit = function (el) {
    var g = tableJoins().filter(function (x) { return x.id === el.dataset.arg; })[0]; if (!g) return;
    S.settings.tableJoins = tableJoins().filter(function (x) { return x !== g; });
    UI.joinPick = null;
    var o = g.tables.map(tableOrderOwn).filter(Boolean)[0];
    persist([kvOp('settings'), auditOp('Tables separated', joinName(g))]);
    render(); toast('Separated. ' + (o ? 'The bill stays on ' + whereOf(o) + '.' : 'Each table is free again.'));
  };
  ACT.menuCat = function (el) {
    UI.catOpen = false; UI.menuCat = el.dataset.arg || 'all'; render();
    try { window.scrollTo(0, 0); } catch (e) {}
  };
  ACT.billsFilter = function (el) { UI.billsFilter = el.dataset.arg; render(); };
  ACT.removeDamaged = function (el) {
    var i = Number(el.dataset.arg);
    var d = UI.damaged && UI.damaged[i];
    if (!d) return;
    var key = d && typeof d.id === 'string' ? d.id : null;
    UI.damaged.splice(i, 1);
    var ops = [auditOp('Damaged saved bill removed', (d && d.invoiceNo ? 'Bill ' + d.invoiceNo : 'Unreadable record') + ' removed from this device')];
    if (key) ops.push({ store: 'orders', del: true, key: key });
    persist(ops);
    render();
    toast('Damaged record removed. Your other bills are unchanged.');
  };
  ACT.billDetail = function (el) { openSheet('billDetail', { orderId: el.dataset.arg }); };
  ACT.shareBill = function (el) {
    var o = getOrder(el.dataset.arg);
    shareWhatsApp(o, o.customer.phone);
  };
  function shareWhatsApp(o, phone) {
    var text = E.billText(o, o.snapshot || billOf(o), { name: S.settings.shop.name, gstin: S.settings.shop.gstin, footer: S.settings.print.footer });
    var url = 'https://wa.me/' + waNum(phone) + '?text=' + encodeURIComponent(text);
    var w = window.open(url, '_blank', 'noopener');
    if (!w) toast('Couldn’t open WhatsApp from here.');
  }
  ACT.voidAsk = function (el, approved) {
    if (approved !== true && !need('void', 'Only a manager or owner can void a bill.')) return;
    var o = getOrder(el.dataset.arg);
    (approved === true ? Promise.resolve(true) : askPin('Voiding a bill')).then(function (ok) {
      if (!ok) return;
      openSheet('reason', { title: 'Void bill ' + o.invoiceNo + '?', text: 'The bill keeps its number and shows as voided in reports and GST.' + (o.payments.length ? ' Refund ' + money(E.paymentState(o.snapshot.total, o.payments).paid) + ' to the customer.' : ''), button: 'Void bill', danger: true, quick: ['Customer cancelled', 'Wrong bill made', 'Duplicate bill'], onDone: function (reason) {
        if (approved === true) reason += ' (asked by ' + (UI.user ? UI.user.name : 'staff') + ', approved with Manager PIN)';
        o.status = 'void'; o.voidedAt = nowIso(); o.voidReason = reason;
        saveOrder(o, returnLiquorStock(o).concat([auditOp('Bill cancelled', 'Bill ' + o.invoiceNo + ' for ' + money(o.snapshot.total) + ', ' + whereOf(o) + '. Reason: ' + reason, o)]));
        render();
        toast('Bill ' + o.invoiceNo + ' voided.');
      } });
    });
  };
  ACT.cancelOrderAsk = function (el, approved) {
    if (approved !== true && !need('void', 'Only a manager or owner can cancel an order.')) return;
    var o = curOrder();
    if (!o.kots.length) {
      openSheet('confirm', { title: 'Cancel this order?', text: 'Nothing was sent to the kitchen, so it will simply be removed.', button: 'Cancel order', danger: true, onYes: function () { discardDraft(o); go('home'); toast('Order cancelled.'); } });
      return;
    }
    (approved === true ? Promise.resolve(true) : askPin('Cancelling an order the kitchen already has')).then(function (ok) {
      if (!ok) return;
      openSheet('reason', { title: 'Why cancel this order?', text: 'The kitchen already has KOT ' + o.kots.map(function (k) { return k.no; }).join(', ') + '.', button: 'Cancel order', danger: true, quick: ['Customer left', 'Wrong order', 'Kitchen could not make it'], onDone: function (reason) {
        var cx = [];
        o.kots.forEach(function (k) {
          if (k.status === 'served') return;
          k.items.forEach(function (it) { var left = it.unit === 'kg' ? (it.cancelled ? 0 : it.qty) : it.qty - (it.cxQty || 0); if (left > 0) cx.push({ kno: k.no, name: it.name, variant: it.variant, unit: it.unit, qty: left, itemId: it.itemId }); });
        });
        if (approved === true) reason += ' (asked by ' + (UI.user ? UI.user.name : 'staff') + ', approved with Manager PIN)';
        o.status = 'cancelled'; o.voidedAt = nowIso(); o.voidReason = reason;
        saveOrder(o, [auditOp('Order cancelled after KOT', whereOf(o) + ', ' + money(billOf(o).total) + '. Reason: ' + reason, o)]);
        go('home');
        afterCancel(o, cx, reason, true, 'Order cancelled.');
      } });
    });
  };
  ACT.confirmYes = function () { var f = UI.sheet.args.onYes; closeSheet(true); f(); };
  ACT.reasonQuick = function (el) { var i = document.getElementById('reason-in'); i.value = el.dataset.arg; UI.sheet.state.value = i.value;
    document.querySelectorAll('.rs-chip').forEach(function (c) { var on = c === el; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }); };
  // Home card styles (owner request 29 Nov 2026, from two sample dashboards): Board (flip tiles), Balance (sales card
  // + money in/out) and Revenue (earned, change, how customers paid, money still to collect). Same numbers, three looks.
  var HERO_TPLS = [['simple', 'Simple'], ['board', 'Board'], ['balance', 'Balance'], ['revenue', 'Revenue']];
  function heroTpl() { var k = S.settings && S.settings.heroTpl; return HERO_TPLS.some(function (t) { return t[0] === k; }) ? 'simple' : 'simple'; } // one fixed look since 29 Nov 2026 // Simple is the default since 29 Nov 2026 (owner: "never complex, modern, no graph")
  // Rolls the Home sales figure from one amount to another in about 0.7 s (whole units only; the final text is the real one).
  function tnRoll(from, to) {
    var el = document.getElementById('tn-num'); if (!el) return;
    var finalTxt = el.textContent, reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    if (reduce || !window.requestAnimationFrame) return;
    var fmt = function (p) { return String(moneyC(Math.round(p / 100) * 100)).replace(/^[^0-9]+/, '').replace(/\.\d+$/, ''); };
    var t0 = 0, dur = 700;
    el.classList.add('tn-rolling');
    var step = function (ts) {
      if (!t0) t0 = ts; var k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      if (!document.body.contains(el)) return;
      el.textContent = k < 1 ? fmt(from + (to - from) * e) : finalTxt;
      if (k < 1) requestAnimationFrame(step); else el.classList.remove('tn-rolling');
    };
    requestAnimationFrame(step);
  }
  ACT.heroTpl = function (el) {
    if (!HERO_TPLS.some(function (t) { return t[0] === el.dataset.arg; })) return;
    S.settings.heroTpl = el.dataset.arg; persist([kvOp('settings'), auditOp('settings', 'Home card style: ' + el.dataset.arg)]); render();
  };
  // Home card colour (owner request 28 Nov 2026). One number (the hue) drives the wave and every matching colour on the card.
  var WAVES = [['crimson', 'KIRO Classic', 356], ['midnight', 'Midnight', 218], ['red', 'KIRO red mist', 352], ['purple', 'Purple', 268], ['gold', 'Gold', 38], ['green', 'Green', 152], ['blue', 'Blue', 214]];
// KIRO Classic (red and black glass) is the default since 29 Nov 2026
  ACT.palette = function (el) {
    var v = el.dataset.arg === 'kiro' ? 'kiro' : 'sage';
    S.settings.palette = v; persist([kvOp('settings'), auditOp('settings', 'App colours: ' + v)]);
    if (window.kiroPalette) window.kiroPalette(v);
    render();
  };
  ACT.flapSound = function (el) {
    S.settings.flapSound = el.dataset.arg === 'on'; persist([kvOp('settings'), auditOp('settings', 'Board sound: ' + el.dataset.arg)]);
    if (S.settings.flapSound) { try { flapAudio(); if (FS.ctx) FS.ctx.resume().then(function () { for (var k = 0; k < 5; k++) flapClick(k * 0.05, k === 4); }); } catch (e) {} }
    render();
  };
  ACT.theme = function (el) { S.settings.theme = el.dataset.arg; persist([kvOp('settings')]); applyTheme(); render(); };
  ACT.formRegime = function (el) { saveFormDraft(); UI.formRegime = el.dataset.arg; render(); restoreFormDraft(); };
  ACT.formPaper = function (el) { saveFormDraft(); UI.formPaper = Number(el.dataset.arg); render(); restoreFormDraft(); };
  ACT.backup = function () { if (!need('backup', 'Only an owner or manager can download a backup.')) return; downloadBackup(); };
  // Crops the chosen picture to a 512 px square, so the saved logo stays small but sharp.
  document.addEventListener('change', function (ev) {
    if (!ev.target || ev.target.id !== 'shop-logo-file') return;
    var f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) { toast('That picture is over 15 MB. Choose a smaller one.'); return; }
    var url = URL.createObjectURL(f);
    var im = new Image();
    im.onload = function () {
      var side = Math.min(im.width, im.height), c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      c.getContext('2d').drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, 512, 512);
      URL.revokeObjectURL(url);
      S.settings.shop.logo = c.toDataURL('image/png');
      persist([kvOp('settings'), auditOp('Shop logo changed', '')]);
      render();
      toast('Shop logo saved.');
    };
    im.onerror = function () { URL.revokeObjectURL(url); toast('That file is not a picture KIRO can read.'); };
    im.src = url;
  });
  // Channel pictures: the owner's own image for a channel circle on Home. Saved small (max 256 px) in this shop's settings,
  // so a backup carries them to another device. "fill" crops to the circle; "fit" shows the whole picture on its own background colour.
  var CH_LOOK = { qr: ['QR button on Home', 'Q', '#2F6FE4'], counter: ['Counter', 'K', '#B81104'], zomato: ['Zomato', 'z', '#E23744'], swiggy: ['Swiggy', 'S', '#FC8019'], website: ['Website', 'W', '#2563EB'] };
  function chanPicRec(k) {
    var m = S.settings && S.settings.chanPics, v = m && m[k];
    if (typeof v === 'string') v = { src: v, fit: false, bg: '#FFFFFF' };
    return (v && typeof v.src === 'string' && v.src.indexOf('data:image/') === 0) ? v : null;
  }
  function chanPic(k) { var r = chanPicRec(k); return r ? r.src : ''; }
  function chanAv(k, big) {
    var c = CH_LOOK[k] || appLook(k) || [partnerName(k), (partnerName(k) || '?').charAt(0).toUpperCase(), '#7C3AED'], r = chanPicRec(k);
    var bg = r ? (/^#[0-9A-Fa-f]{6}$/.test(r.bg || '') ? r.bg : '#FFFFFF') : c[2];
    return '<span class="wl-av' + (big ? ' wl-av-big' : '') + '" style="background:' + bg + '" aria-hidden="true">' +
      (r ? '<img class="wl-pic' + (r.fit ? ' fit' : '') + '" src="' + esc(r.src) + '" alt="">' : k === 'counter' ? kiroMark('wl-km') : '<span class="wl-nm" style="--nc:' + c[2] + '">' + esc(c[0]) + '</span>') + '</span>';
  }
  function chanPicList() {
    var ids = ['counter'].concat(deliveryAppIds(), ['website']);
    ((S.settings && S.settings.home && S.settings.home.customChannels) || []).forEach(function (c) { if (ids.indexOf(c.id) < 0) ids.push(c.id); });
    S.orders.forEach(function (o) { if (o.platform && ids.indexOf(o.platform) < 0) ids.push(o.platform); });
    return ids;
  }
  function chanName(k) { return (CH_LOOK[k] || [partnerName(k)])[0]; }
  SHEETS.chanPics = function () {
    var rows = chanPicList().map(function (k) {
      var r = chanPicRec(k);
      return '<div class="cp-row">' + chanAv(k, true) + '<span class="grow"><span class="t1">' + esc(chanName(k)) + '</span>' +
        '<span class="t2">' + (r ? 'Your picture' : k === 'counter' ? 'Shows the KIRO mark' : 'Shows a letter') + '</span></span>' +
        '<span class="cp-btns">' + (r && r.orig ? '<button type="button" class="btn btn-soft btn-sm" data-act="chanCropEdit" data-arg="' + esc(k) + '">' + ic('pencil', 16, 2) + 'Crop</button>' : '') +
        '<label class="btn btn-soft btn-sm" for="cp-in-' + esc(k) + '">' + (r ? 'Change' : 'Choose') + '</label>' +
        (r ? '<button type="button" class="btn btn-ghost btn-sm cp-x" data-act="chanPicRemove" data-arg="' + esc(k) + '" aria-label="Remove picture for ' + esc(chanName(k)) + '">' + ic('trash', 18, 2) + '</button>' : '') + '</span>' +
        '<input type="file" class="sr chan-pic-in" id="cp-in-' + esc(k) + '" data-ch="' + esc(k) + '" accept="image/*" aria-label="Choose picture for ' + esc(chanName(k)) + '"></div>';
    }).join('');
    return { title: 'Channel pictures', body: '<div class="form"><p class="t2" style="margin:0">Pictures for the channel circles on Home. Choose one from your phone, then move and zoom it to crop it to the circle.</p>' +
      '<div class="cp-list">' + rows + '</div>' +
      '<p class="hint" style="margin:0">Pictures are saved with your shop settings, so a backup takes them to your other devices. Use only pictures you are allowed to use.</p></div>' };
  };
  ACT.chanPicsOpen = function () { if (!need('settings', 'Only an owner or manager can change channel pictures.')) return; openSheet('chanPics'); };
  function chanPicSave(k, rec, what) {
    S.settings.chanPics = Object.assign({}, S.settings.chanPics || {});
    if (rec) S.settings.chanPics[k] = rec; else delete S.settings.chanPics[k];
    persist([kvOp('settings'), auditOp(what, chanName(k))]);
    if (UI.sheet && UI.sheet.name === 'chanPics') openSheet('chanPics'); else render();
  }
  // ----- Crop editor: drag to move, pinch / slider / mouse wheel to zoom, inside a round window. -----
  var CR_SIZE = 260; // the round window on screen, in CSS px
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.classList || !t.classList.contains('chan-pic-in')) return;
    var f = t.files && t.files[0], k = t.dataset.ch;
    t.value = '';
    if (!f || !k) return;
    if (!can('settings')) { toast('Only an owner or manager can change channel pictures.'); return; }
    if (f.size > 15 * 1024 * 1024) { toast('That picture is over 15 MB. Choose a smaller one.'); return; }
    var url = URL.createObjectURL(f), im = new Image();
    im.onload = function () {
      // Keep a copy up to 640 px for cropping again later.
      var sc = Math.min(1, 640 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * sc)); c.height = Math.max(1, Math.round(im.height * sc));
      var g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      var px = g.getImageData(1, 1, 1, 1).data, bg = '#' + [px[0], px[1], px[2]].map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('').toUpperCase();
      crOpen(k, c.toDataURL('image/jpeg', 0.88), c.width, c.height, bg, null);
    };
    im.onerror = function () { URL.revokeObjectURL(url); toast('That file is not a picture KIRO can read.'); };
    im.src = url;
  });
  function crOpen(k, src, w, h, bg, prev) {
    var zMin = Math.min(w, h) / Math.max(w, h); // zoomed all the way out, the whole picture fits in the circle
    UI.crop = { k: k, src: src, w: w, h: h, bg: bg, zMin: zMin, z: prev ? prev.z : 1, x: prev ? prev.x : 0, y: prev ? prev.y : 0, pts: {} };
    openSheet('chanCrop');
    setTimeout(crApply, 0);
  }
  function crBase() { var c = UI.crop; return CR_SIZE / Math.min(c.w, c.h); } // scale at zoom 1: the short side fills the circle
  function crClamp() {
    var c = UI.crop; c.z = Math.max(c.zMin, Math.min(5, c.z));
    var k = crBase() * c.z, lx = Math.abs(c.w * k - CR_SIZE) / 2, ly = Math.abs(c.h * k - CR_SIZE) / 2;
    c.x = Math.max(-lx, Math.min(lx, c.x)); c.y = Math.max(-ly, Math.min(ly, c.y));
  }
  function crApply() {
    var c = UI.crop, img = document.getElementById('cr-img'); if (!c || !img) return;
    crClamp();
    var k = crBase() * c.z, W = c.w * k, H = c.h * k;
    img.style.width = W + 'px'; img.style.height = H + 'px';
    img.style.left = (CR_SIZE / 2 - W / 2 + c.x) + 'px'; img.style.top = (CR_SIZE / 2 - H / 2 + c.y) + 'px';
    var zr = document.getElementById('cr-zoom'); if (zr && document.activeElement !== zr) zr.value = String(c.z);
  }
  SHEETS.chanCrop = function () {
    var c = UI.crop; if (!c) return { title: 'Crop', body: '' };
    crClamp();
    var kk = crBase() * c.z, W = c.w * kk, H = c.h * kk, pos = 'width:' + W + 'px;height:' + H + 'px;left:' + (CR_SIZE / 2 - W / 2 + c.x) + 'px;top:' + (CR_SIZE / 2 - H / 2 + c.y) + 'px';
    return { title: 'Crop ' + esc(chanName(c.k)), body: '<form class="form cr-form" data-submit="chanCrop" novalidate>' +
      '<div class="cr-stage" id="cr-stage" style="width:' + CR_SIZE + 'px;height:' + CR_SIZE + 'px;background:' + esc(c.bg) + '" aria-label="Drag to move the picture. Pinch to zoom.">' +
        '<img id="cr-img" src="' + esc(c.src) + '" alt="" draggable="false" style="' + pos + '"><span class="cr-ring" aria-hidden="true"></span></div>' +
      '<p class="t2 cr-tip">Drag to move · pinch or use the slider to zoom</p>' +
      '<div class="cr-zoom">' + ic('minus', 18, 2.4) + '<input type="range" id="cr-zoom" data-in="crZoom" min="' + c.zMin.toFixed(3) + '" max="5" step="0.01" value="' + c.z + '" aria-label="Zoom">' + ic('plus', 18, 2.4) + '</div>' +
      '<div class="btnrow"><button type="button" class="btn btn-soft flex1" data-act="crReset">' + ic('refresh', 18, 2) + 'Reset</button>' +
      '<button type="button" class="btn btn-soft flex1" data-act="crWhole">Whole picture</button></div>' +
      '<span class="err" id="sheet-err" role="alert"></span>' +
      '<div class="sheet-foot"><button class="btn btn-primary block" type="submit">' + ic('check', 20, 2.4) + 'Save picture</button></div></form>' };
  };
  function crZoomIn(el) {
    var c = UI.crop; if (!c) return;
    var nz = parseFloat(el.value) || 1, r = nz / c.z; c.z = nz; c.x *= r; c.y *= r; crApply();
  }
  ACT.crReset = function () { var c = UI.crop; if (!c) return; c.z = 1; c.x = 0; c.y = 0; crApply(); };
  ACT.crWhole = function () { var c = UI.crop; if (!c) return; c.z = c.zMin; c.x = 0; c.y = 0; crApply(); };
  ACT.chanCropEdit = function (el) {
    var k = el.dataset.arg, r = chanPicRec(k); if (!r || !r.orig || !can('settings')) return;
    var im = new Image();
    im.onload = function () { crOpen(k, r.orig, im.width, im.height, r.bg || '#FFFFFF', r.crop || null); };
    im.src = r.orig;
  };
  // Drag and pinch with pointer events (works for finger, pen and mouse).
  document.addEventListener('pointerdown', function (ev) {
    var st = ev.target && ev.target.closest && ev.target.closest('#cr-stage'); if (!st || !UI.crop) return;
    ev.preventDefault();
    try { st.setPointerCapture(ev.pointerId); } catch (e) { /* older browsers */ }
    UI.crop.pts[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
  });
  document.addEventListener('pointermove', function (ev) {
    var c = UI.crop; if (!c || !c.pts[ev.pointerId]) return;
    var ids = Object.keys(c.pts), p = c.pts[ev.pointerId];
    if (ids.length === 1) { c.x += ev.clientX - p.x; c.y += ev.clientY - p.y; }
    else if (ids.length >= 2) {
      var o = c.pts[ids[0] == ev.pointerId ? ids[1] : ids[0]];
      var before = Math.hypot(p.x - o.x, p.y - o.y), after = Math.hypot(ev.clientX - o.x, ev.clientY - o.y);
      if (before > 10) { var nz = Math.max(c.zMin, Math.min(5, c.z * after / before)), r = nz / c.z; c.z = nz; c.x *= r; c.y *= r; }
    }
    p.x = ev.clientX; p.y = ev.clientY;
    crApply();
  });
  var crUp = function (ev) { if (UI.crop) delete UI.crop.pts[ev.pointerId]; };
  document.addEventListener('pointerup', crUp); document.addEventListener('pointercancel', crUp);
  document.addEventListener('wheel', function (ev) {
    var st = ev.target && ev.target.closest && ev.target.closest('#cr-stage'); if (!st || !UI.crop) return;
    ev.preventDefault();
    var c = UI.crop, nz = Math.max(c.zMin, Math.min(5, c.z * (ev.deltaY < 0 ? 1.08 : 1 / 1.08))), r = nz / c.z; c.z = nz; c.x *= r; c.y *= r; crApply();
  }, { passive: false });
  function crSave() {
    var c = UI.crop; if (!c) return;
    if (!can('settings')) return sheetErr('Only an owner or manager can change channel pictures.');
    var im = new Image();
    im.onload = function () {
      crClamp();
      var k = crBase() * c.z, left = CR_SIZE / 2 - c.w * k / 2 + c.x, top = CR_SIZE / 2 - c.h * k / 2 + c.y, OUT = 256, f = OUT / CR_SIZE;
      var cv = document.createElement('canvas'); cv.width = OUT; cv.height = OUT;
      var g = cv.getContext('2d'); g.fillStyle = c.bg; g.fillRect(0, 0, OUT, OUT);
      g.drawImage(im, left * f, top * f, c.w * k * f, c.h * k * f);
      var k2 = c.k, rec = { src: cv.toDataURL('image/jpeg', 0.9), orig: c.src, bg: c.bg, crop: { z: c.z, x: c.x, y: c.y } };
      UI.crop = null;
      chanPicSave(k2, rec, 'Channel picture changed');
      openSheet('chanPics'); toast('Picture saved.');
    };
    im.onerror = function () { sheetErr('The picture could not be read. Choose it again.'); };
    im.src = c.src;
  }
  ACT.chanPicRemove = function (el) {
    var k = el.dataset.arg; if (!k || !can('settings')) return;
    chanPicSave(k, null, 'Channel picture removed'); toast('Picture removed. The letter is shown again.');
  };
  ACT.logoRemove = function () {
    delete S.settings.shop.logo;
    persist([kvOp('settings'), auditOp('Shop logo removed', '')]);
    render();
    toast('Logo removed. Your initials are shown instead.');
  };
  document.addEventListener('change', function (ev) {
    if (!ev.target || ev.target.id !== 'restore-file') return;
    var f = ev.target.files && ev.target.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () { UI.restoreText = reader.result; UI.restorePreview = readBackup(String(reader.result)); render(); };
    reader.onerror = function () { UI.restorePreview = { ok: false, error: 'That file could not be read.' }; render(); };
    reader.readAsText(f);
  });
  ACT.restoreConfirm = function () {
    var r = UI.restorePreview;
    if (!r || !r.ok) return;
    var d = r.data;
    var fresh = {
      settings: d.settings, taxRates: d.taxRates || [], categories: d.categories || [], items: d.items || [],
      areas: d.areas || [], tables: d.tables || [], counters: d.counters || { invoice: {}, kot: {} }, expenses: d.expenses || [], expensePays: d.expensePays || [], expenseCats: d.expenseCats || [], ledger: d.ledger || [], staff: d.staff || [], online: d.online || [], channels: d.channels || {}, attendance: Array.isArray(d.attendance) ? d.attendance : [], attMarks: Array.isArray(d.attMarks) ? d.attMarks : [], shifts: Array.isArray(d.shifts) ? d.shifts : [], salaries: Array.isArray(d.salaries) ? d.salaries : [], advances: Array.isArray(d.advances) ? d.advances : [], stock: Array.isArray(d.stock) ? d.stock : [], stockMoves: Array.isArray(d.stockMoves) ? d.stockMoves : [], ledgers: Array.isArray(d.ledgers) ? d.ledgers : [], journal: Array.isArray(d.journal) ? d.journal : [],
      orders: validOrders(d.orders).good, audit: Array.isArray(d.audit) ? d.audit : []
    };
    var ops = [{ store: 'kv', key: 'settings', value: fresh.settings }];
    KV_KEYS.forEach(function (k) { if (k !== 'settings') ops.push({ store: 'kv', key: k, value: fresh[k] }); });
    // Replace all saved orders and the log in the same transaction, so a failure changes nothing.
    var write = DB.clearAll().then(function () { return DB.write(ops.concat(fresh.orders.map(orderOp)).concat([auditOp('Restored from backup', r.shop + ', ' + r.bills + ' bills')])); });
    write.then(function () {
      S = fresh;
      window.__kiro.S = S;
      UI.restorePreview = null; UI.damaged = [];
      applyTheme();
      UI.history = [];
      go(staffMode() && !UI.user ? 'signin' : 'home', { noBack: true });
      toast('Restored: ' + r.bills + ' bills and your menu are back.');
    }, function () {
      toast('The backup could not be restored. Nothing was changed.');
    });
  };
  ACT.resetAsk = function () {
    if (!need('backup', 'Only an owner or manager can reset this device.')) return;
    var go2 = function () { openSheet('reset'); };
    if (S.settings.pin.hash) askPin('Resetting the device').then(function (ok) { if (ok) go2(); });
    else go2();
  };
  ACT.itemEdit = function (el) { openSheet('itemEdit', { itemId: el.dataset.arg || null }); };
  ACT.editSeg = function (el) {
    keepItemForm();
    var p = el.dataset.arg.split(':');
    UI.sheet.state[p[0]] = p[1];
    renderSheet();
    restoreItemForm();
  };
  ACT.editRowAdd = function (el) {
    keepItemForm();
    UI.sheet.state[el.dataset.arg].push(el.dataset.arg === 'pack' ? { id: uid(), name: '', qty: '1', price: '' } : { id: uid(), name: '', price: '' });
    renderSheet();
    restoreItemForm();
  };
  ACT.editRowRemove = function (el) {
    keepItemForm();
    var p = el.dataset.arg.split(':');
    UI.sheet.state[p[0]].splice(Number(p[1]), 1);
    renderSheet();
    restoreItemForm();
  };
  ACT.itemRemove = function () {
    var it = itemById(UI.sheet.args.itemId);
    it.active = false;
    persist([kvOp('items'), auditOp('Dish removed from menu', it.name)]);
    closeSheet(true);
    render();
    toast(it.name + ' removed from the menu. Old bills still show it.');
  };
  ACT.catEdit = function (el) {
    var c = el.dataset.arg ? S.categories.filter(function (x) { return x.id === el.dataset.arg; })[0] : null;
    openSheet('nameEdit', { title: c ? 'Rename section' : 'New menu section', label: 'Section name', value: c ? c.name : '', placeholder: 'Snacks', kind: 'cat', id: c ? c.id : null });
  };
  ACT.areaEdit = function (el) {
    var a = el.dataset.arg ? S.areas.filter(function (x) { return x.id === el.dataset.arg; })[0] : null;
    openSheet('nameEdit', { title: a ? 'Rename area' : 'New area', label: 'Area name', value: a ? a.name : '', placeholder: 'Rooftop', kind: 'area', id: a ? a.id : null });
  };
  // Deletes an area only when it holds no tables, so no table or bill is ever orphaned.
  ACT.areaDelete = function (el) {
    if (!need('menu', 'Only a manager or owner can change tables.')) return;
    var id = el.dataset.arg;
    var a = S.areas.filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    if (S.tables.some(function (t) { return t.areaId === id; })) return toast('Remove the tables in ' + a.name + ' first, then delete the area.');
    openSheet('confirm', { title: 'Delete ' + esc(a.name) + '?', text: 'The area has no tables, so only the area name is removed. Bills are not affected.', button: 'Delete area', danger: true, onYes: function () {
      S.areas = S.areas.filter(function (x) { return x.id !== id; });
      if (UI.area === id) UI.area = S.areas.length ? S.areas[0].id : null;
      persist([kvOp('areas'), auditOp('Table area deleted', a.name)]);
      render();
      toast(a.name + ' deleted.');
    } });
  };
  // A barcode for each table, printed and stuck on the table. The text is TBL- plus the table name.
  // Codabar holds numbers only, so each table gets its own number, kept with the table. Numbers start at 1001.
  function tableNumber(t) {
    if (typeof t.code === 'number') return t.code;
    var max = 1000;
    S.tables.forEach(function (x) { if (typeof x.code === 'number' && x.code > max) max = x.code; });
    t.code = max + 1;
    persist([kvOp('tables')]);
    return t.code;
  }
  ACT.tableBarcode = function (el) { openSheet('tableLabel', { id: el.dataset.arg }); };
  SHEETS.tableLabel = function (a) {
    var t = tableById(a.id);
    if (!t) return { title: 'Barcode', body: '<p style="margin:0">This table is gone.</p>' };
    var svgHtml;
    try { svgHtml = KiroCodabar.svg(String(tableNumber(t)), { height: 90 }); }
    catch (e) { return { title: 'Table ' + esc(t.name), body: '<p class="err" style="margin:0">This name can’t be printed as a barcode. Use letters, numbers and simple signs only.</p><button class="btn btn-soft block" data-act="closeSheet">OK</button>' }; }
    return { title: 'Barcode for ' + esc(t.name), body: '<div class="card" style="align-items:center;background:#FFFFFF;color:#000000">' +
      '<div style="width:100%;max-width:340px">' + svgHtml + '</div>' +
      '<span class="t1" style="color:#000000">Table ' + esc(t.name) + ' · ' + t.seats + ' seats</span></div>' +
      '<button class="btn btn-primary block" data-act="tableLabelPrint" data-arg="' + t.id + '">' + ic('printer', 20, 1.9) + 'Print this label</button>' +
      '<p class="hint" style="margin:0">Codabar code ' + tableNumber(t) + '. Print it on a sticker or card and stick it on the table.</p>' };
  };
  // ----- table QR cards: five styles, one card per table, each QR names its table -----
  var TABLE_CARD_STYLES = [['classic', 'Classic card'], ['sticker', 'Round sticker'], ['metal', 'Metal plate'], ['tent', 'Black tent card'], ['wood', 'Wood plaque']];
  function tableCardLink(t) {
    var sep = S.settings.menu.url.indexOf('?') >= 0 ? '&' : '?';
    return S.settings.menu.url + sep + 'table=' + encodeURIComponent(t.name);
  }
  function tableCardHtml(style, t, shop) {
    // The QR in the saved QR design (dots, corners, colours, logo), owner 2 Jan 2027.
    var qr = typeof qsStyledQr === 'function' ? qsStyledQr(tableCardLink(t), 150, 'QR code for table ' + t.name) : qrSvg(tableCardLink(t), 150);
    var nm = esc(t.name), sh = esc(shop);
    var wrap = 'width:60mm;box-sizing:border-box;text-align:center;font-family:Arial,Helvetica,sans-serif;margin:0 auto 6mm;page-break-inside:avoid;';
    if (style === 'sticker') return '<div style="' + wrap + 'height:60mm;border-radius:50%;background:#FFFFFF;border:2.5mm solid #F3E7D3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1mm;color:#000"><div style="font-size:8px;font-weight:700">Scan for menu</div><div style="width:30mm">' + qr + '</div><div style="font-size:12px;font-weight:800">Table ' + nm + '</div></div>';
    if (style === 'metal') return '<div style="' + wrap + 'background:linear-gradient(135deg,#E9EDEF,#AEB7BB);border:1mm solid #8C979B;border-radius:4mm;padding:4mm;color:#1D2A2F"><div style="font-size:11px;font-weight:800;letter-spacing:.06em">SCAN FOR MENU</div><div style="background:#FFFFFF;display:inline-block;padding:2mm;margin:2mm 0">' + qr + '</div><div style="background:linear-gradient(135deg,#F4D27A,#C9A24B);border-radius:2mm;padding:2mm;font-size:13px;font-weight:800;color:#2A2110">TABLE ' + nm + '</div></div>';
    if (style === 'tent') return '<div style="' + wrap + 'background:#15191B;border-radius:3mm;padding:5mm;color:#FFFFFF"><div style="font-size:11px;font-weight:800;letter-spacing:.08em">SCAN FOR MENU</div><div style="background:#FFFFFF;display:inline-block;padding:2mm;margin:3mm 0">' + qr + '</div><div style="font-size:14px;font-weight:800">Table ' + nm + '</div><div style="font-size:9px;opacity:.8;margin-top:1mm">' + sh + '</div></div>';
    if (style === 'wood') return '<div style="' + wrap + 'background:linear-gradient(135deg,#C89B63,#A8743F);border-radius:3mm;padding:5mm;color:#2B1A0C"><div style="background:#FFF7E6;border-radius:3mm;padding:4mm"><div style="font-size:10px;font-weight:700">' + sh + '</div><div style="font-size:20px;font-weight:900">Table ' + nm + '</div><div style="display:inline-block;margin:2mm 0">' + qr + '</div><div style="font-size:10px">Scan for menu</div></div></div>';
    return '<div style="' + wrap + 'border:0.5mm solid #F3E7D3;border-radius:4mm;overflow:hidden;color:#12262C"><div style="background:#F3E7D3;color:#1D1D1F;padding:3mm;font-size:11px;font-weight:800">' + sh + '</div><div style="padding:4mm"><div style="font-size:20px;font-weight:900">Table ' + nm + '</div><div style="display:inline-block;margin:2mm 0">' + qr + '</div><div style="font-size:11px;font-weight:700">Scan for menu</div></div></div>';
  }
  ACT.menuLinkChange = function () { S.settings.menu.url = ''; persist([kvOp('settings')]); openSheet('tableCards'); };
  ACT.menuLinkSave = function () {
    var v = (document.getElementById('menu-url').value || '').trim();
    var err = document.getElementById('menu-url-err');
    if (!/^https:\/\/[^\s]{4,}$/i.test(v)) { err.textContent = 'Type the full web address, starting with https://'; return; }
    S.settings.menu.url = v.slice(0, 300);
    persist([kvOp('settings'), auditOp('Menu address saved', S.settings.menu.url)]);
    openSheet('tableCards');
  };
  ACT.menuPageDownload = function () {
    var items = S.items.filter(function (i) { return i.active; });
    var cats = S.categories.slice().sort(function (a, b) { return a.sort - b.sort; });
    var price = function (i) { return (i.variants && i.variants.length ? 'from ' : '') + CURSYM() + (i.pricePaise / 100).toFixed(2).replace(/\.00$/, ''); };
    var sections = cats.map(function (c) {
      var list = items.filter(function (i) { return i.categoryId === c.id; });
      if (!list.length) return '';
      return '<h2>' + esc(c.name) + '</h2>' + list.map(function (i) {
        return '<div class="row"><span>' + esc(i.name) + '</span><span class="p">' + price(i) + '</span></div>';
      }).join('');
    }).join('');
    var shop = esc(S.settings.shop.name);
    var html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + shop + ' menu</title>' +
      '<style>body{margin:0;font-family:system-ui,Arial,sans-serif;background:#F6F8F7;color:#12262C}header{background:#F3E7D3;color:#fff;padding:18px 16px}h1{margin:0;font-size:22px}.tb{font-size:16px;margin-top:4px;min-height:1em}main{max-width:640px;margin:0 auto;padding:4px 16px 40px}h2{font-size:17px;margin:22px 0 8px;color:#F3E7D3}.row{display:flex;justify-content:space-between;gap:12px;background:#fff;border-radius:12px;padding:12px 14px;margin:6px 0;font-size:16px}.p{font-weight:700;white-space:nowrap}<\/style><\/head>' +
      '<body><header><h1>' + shop + '</h1><div class="tb" id="tb"></div></header><main>' + sections + '</main>' +
      '<script>var t=new URLSearchParams(location.search).get("table");if(t){document.getElementById("tb").textContent="Table "+t;}<\/script><\/body></html>';
    var blob = new Blob([html], { type: 'text/html' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'menu.html';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    persist([auditOp('Menu page downloaded', items.length + ' dishes')]);
    toast('Menu page saved. Put it on your website and paste its address.');
  };
  ACT.tableCards = function () { UI.cardTable = null; openSheet('tableCards'); };
  ACT.cardStyle = function (el) { UI.cardStyle = el.dataset.arg; openSheet('tableCards'); };
  ACT.cardTable = function (el) { UI.cardTable = el.dataset.arg; openSheet('tableCards'); };
  ACT.tableCardsPrint = function () {
    var style = UI.cardStyle || 'classic', shop = S.settings.shop.name;
    var cards = S.tables.map(function (t) { return tableCardHtml(style, t, shop); }).join('');
    printHtml('<div style="font-family:Arial,Helvetica,sans-serif">' + cards + '</div>');
  };
  SHEETS.tableCards = function () {
    if (!S.tables.length) return { title: 'Table QR cards', body: '<p class="t2" style="margin:0">Add a table first.</p>' };
    var url = S.settings.menu.url;
    if (!url) return { title: 'Table QR cards', body: '<p class="t2" style="margin:0">Each card’s QR code opens your menu at that table. Paste the web address of your menu first. It must start with https://</p>' +
      '<div class="field"><label for="menu-url">Menu web address</label><input class="input" id="menu-url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://yourshop.example/menu"></div>' +
      '<span class="err" id="menu-url-err" role="alert"></span>' +
      '<button class="btn btn-primary block" data-act="menuLinkSave">Save menu address</button>' +
      '<p class="hint" style="margin:0">Put the menu file (Download menu page) on your own website, Google Drive or any web host, then paste its address here.</p>' };
    var style = UI.cardStyle || 'classic';
    var t = tableById(UI.cardTable) || S.tables[0];
    var styles = TABLE_CARD_STYLES.map(function (x) {
      return '<button class="chip" data-act="cardStyle" data-arg="' + x[0] + '" aria-pressed="' + (style === x[0]) + '">' + esc(x[1]) + '</button>';
    }).join('');
    var tables = S.tables.map(function (x) {
      return '<button class="chip" data-act="cardTable" data-arg="' + x.id + '" aria-pressed="' + (t.id === x.id) + '">Table ' + esc(x.name) + '</button>';
    }).join('');
    return { title: 'Table QR cards', body: '<div class="chips wrapchips" role="group" aria-label="Card style">' + styles + '</div>' +
      '<div class="chips wrapchips" role="group" aria-label="Table">' + tables + '</div>' +
      '<div style="display:flex;justify-content:center;align-items:flex-start;padding:12px 0;min-height:320px">' + tableCardHtml(style, t, S.settings.shop.name) + '</div>' +
      '<button class="btn btn-primary block" data-act="tableCardsPrint">' + ic('printer', 20, 1.9) + 'Print all ' + S.tables.length + ' cards</button>' +
      '<button class="btn btn-soft block" data-act="menuPageDownload">' + ic('download', 20) + 'Download menu page</button>' +
      '<p class="hint" style="margin:0">Each QR code opens <b>' + esc(url) + '</b> with the table name, so the phone shows “Table ' + esc(t.name) + '”. Change the address with “Change menu address” below.</p>' +
      '<button class="link" data-act="menuLinkChange">Change menu address</button>' };
  };
  ACT.tableLabelPrint = function (el) {
    var t = tableById(el.dataset.arg);
    if (!t) return;
    var h = '<div style="width:60mm;text-align:center;font-family:Arial,sans-serif;color:#000">' +
      '<div style="font-size:14px;font-weight:700">' + esc(S.settings.shop.name) + '</div>' +
      '<div style="width:56mm;margin:2mm auto">' + KiroCodabar.svg(String(tableNumber(t)), { height: 60 }) + '</div>' +
      '<div style="font-size:13px">Table ' + esc(t.name) + '</div></div>';
    printHtml(h);
  };

  ACT.tableRemove = function (el) {
    var t = tableById(el.dataset.arg);
    if (tableOrder(t.id)) return toast('That table is in use.');
    S.tables = S.tables.filter(function (x) { return x !== t; });
    persist([kvOp('tables')]);
    render();
    toast('Table ' + t.name + ' removed.');
  };
  ACT.printDay = function () {
    var st = dayStats(todayKey());
    var h = '<div class="r-center r-big">' + esc(S.settings.shop.name) + '</div><div class="r-center">Day report, ' + fmtDate(nowIso()) + '</div><div class="r-center">' + esc(S.settings.device.name) + '</div><div class="r-hr"></div>' +
      rRow('Bills', String(st.count)) + rRow('Sales', money(st.sales)) + rRow('UPI', money(st.by.upi)) + rRow('Cash', money(st.by.cash)) + rRow('Card', money(st.by.card)) + rRow('Not paid', money(st.unpaid)) + (function () { var u = upiCheckStats(todayKey()); return '<div class="r-hr"></div>' + rRow('UPI not verified', money(u.paise)) + rRow('UPI payments', String(u.payments)) + rRow('UPI with no reference', String(u.noRef)); })() + rRow('Discounts', money(st.discounts)) + rRow('Voided', st.voidCount + ' / ' + money(st.voidTotal)) +
      '<div class="r-hr"></div>' + rRow('Taxable value', money(st.taxable)) + Object.keys(st.taxRows).map(function (k) { return rRow(esc(k), money(st.taxRows[k])); }).join('');
    printHtml(h);
  };
  ACT.saveDay = function () {
    var st = dayStats(todayKey());
    var expected = (UI.openCash || 0) + st.by.cash + st.repayCash - st.cashExp;
    var d = UI.countedCash == null ? 'not counted' : (UI.countedCash - expected === 0 ? 'matched' : (UI.countedCash - expected > 0 ? 'over by ' : 'short by ') + money(Math.abs(UI.countedCash - expected)));
    persist([auditOp('Day closed', st.count + ' bills, sales ' + money(st.sales) + ', cash ' + money(st.by.cash) + ', UPI ' + money(st.by.upi) + ' (not verified: ' + upiCheckStats(todayKey()).payments + ' payments, ' + upiCheckStats(todayKey()).noRef + ' with no reference), card ' + money(st.by.card) + '. Cash ' + d + '.')]);
    toast('Day close saved in the activity log.');
    if (can('reports')) openSheet('dayReport');
  };
