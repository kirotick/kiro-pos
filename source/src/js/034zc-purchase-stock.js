  // ---------- Office stage 1: purchases add stock (owner 2 Jan 2027, plan "KIRO Office: money, stock and recipes") ----------
  // Add an expense gets "Add items bought": stock item, how much, and what it cost. Saving the expense adds each line to
  // Stock as a purchase (stock in), at that price, and updates the item's average price, exactly as Stock > + In does.
  // Rules:
  //   * Only when the owner taps "Add items bought" (a quick expense stays quick). Owner or manager only (can('menu')).
  //   * The lines must add up to the amount. If the amount is empty, it is filled with their total.
  //   * Money in paise, quantities in thousandths of the unit, as the rest of Stock.
  //   * Each line is one stock move tied to the expense (expId), so the cloud stock ledger takes it once (its id).
  //   * Deleting the purchase in Expenses does not erase the stock moves: it adds a matching "out" for each line
  //     ("Purchase deleted"), because the cloud stock ledger is append-only. It is refused when part of an item is already
  //     used up (Count in Stock corrects that). A line of such a purchase cannot be deleted on its own in Stock.
  function pbStock() { return (S.stock || []).filter(function (x) { return x && !x.gone; }).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }); }
  function pbRow(i) {
    var opts = pbStock().map(function (x) { return '<option value="' + esc(x.id) + '" data-unit="' + esc(x.unit) + '">' + esc(x.name) + ' (' + esc(x.unit) + ')</option>'; }).join('');
    return '<div class="pb-row" data-i="' + i + '"><label class="sr-only" for="pb-item-' + i + '">Item ' + (i + 1) + '</label>' +
      '<select class="input pb-item" id="pb-item-' + i + '"><option value="">Pick an item</option>' + opts + '</select>' +
      '<label class="sr-only" for="pb-qty-' + i + '">How much</label><input class="input pb-qty" id="pb-qty-' + i + '" inputmode="decimal" autocomplete="off" placeholder="How much">' +
      '<label class="sr-only" for="pb-amt-' + i + '">Cost in ' + esc(CURSYM()) + '</label><input class="input pb-amt" id="pb-amt-' + i + '" inputmode="decimal" autocomplete="off" placeholder="Cost ' + esc(CURSYM()) + '">' +
      '<button type="button" class="pb-x" data-act="pbDel" data-arg="' + i + '" aria-label="Remove item ' + (i + 1) + '">' + ic('x', 18, 2.2) + '</button></div>';
  }
  function pbSection() {
    if (!can('menu')) return '';
    if (!pbStock().length) return '<p class="t2 pb-none">To add items bought, first add stock items in Stock (Menu and kitchen, Stock).</p>';
    return '<div class="field pb-wrap"><button type="button" class="btn btn-soft block pb-open" data-act="pbOpen" aria-expanded="false">' + ic('box', 18, 2) + 'Add items bought (adds to Stock)</button>' +
      '<div class="pb-lines" hidden><span class="flabel">Items bought</span><div class="pb-list">' + pbRow(0) + '</div>' +
      '<button type="button" class="link pb-more" data-act="pbAdd">+ Add another item</button><p class="t2 pb-sum" aria-live="polite"></p></div></div>';
  }
  var pbExpSheet = SHEETS.expense;
  SHEETS.expense = function (a) {
    var d = pbExpSheet.apply(this, arguments), sec = pbSection();
    if (sec) { var k = d.body.indexOf('<div class="field"><span class="flabel">Is it paid?'); d.body = k > 0 ? d.body.slice(0, k) + sec + d.body.slice(k) : d.body; }
    return d;
  };
  ACT.pbOpen = function (el) {
    var w = el.closest('.pb-wrap'), l = w && w.querySelector('.pb-lines'); if (!l) return;
    l.hidden = !l.hidden; el.setAttribute('aria-expanded', String(!l.hidden));
    if (!l.hidden) { var f = l.querySelector('.pb-item'); if (f) try { f.focus(); } catch (e) {} }
  };
  ACT.pbAdd = function (el) {
    var list = el.closest('.pb-lines').querySelector('.pb-list'), n = list.querySelectorAll('.pb-row').length;
    if (n >= 20) return toast('Up to 20 items in one purchase.');
    var last = list.querySelectorAll('.pb-row'), i = last.length ? Number(last[last.length - 1].getAttribute('data-i')) + 1 : 0;
    list.insertAdjacentHTML('beforeend', pbRow(i));
    var f = document.getElementById('pb-item-' + i); if (f) try { f.focus(); } catch (e) {}
  };
  ACT.pbDel = function (el) { var r = el.closest('.pb-row'), list = r && r.parentNode; if (!r) return; r.remove(); if (list && !list.querySelector('.pb-row')) list.insertAdjacentHTML('beforeend', pbRow(0)); pbSum(); };
  function pbLines(form) {
    var wrap = form.querySelector('.pb-lines');
    if (!wrap || wrap.hidden) return { lines: [] };
    var out = [], seen = {}, err = null;
    Array.prototype.forEach.call(wrap.querySelectorAll('.pb-row'), function (r, n) {
      if (err) return;
      var id = r.querySelector('.pb-item').value, qt = r.querySelector('.pb-qty').value.trim(), at = r.querySelector('.pb-amt').value.trim();
      if (!id && !qt && !at) return;
      var x = stockById(id), q = parseQty(qt), amt = E.parseRupees(at);
      if (!x) { err = ['pb-item-' + r.getAttribute('data-i'), 'Item ' + (n + 1) + ': pick what you bought.']; return; }
      if (seen[id]) { err = ['pb-item-' + r.getAttribute('data-i'), x.name + ' is there twice. Put the total on one line.']; return; }
      if (q == null || q <= 0) { err = ['pb-qty-' + r.getAttribute('data-i'), x.name + ': type how much, like 5 or 0.5 (' + x.unit + ').']; return; }
      if (amt == null || amt <= 0) { err = ['pb-amt-' + r.getAttribute('data-i'), x.name + ': type what it cost, like 450.']; return; }
      seen[id] = 1; out.push({ x: x, q: q, amt: amt });
    });
    return err ? { err: err } : { lines: out };
  }
  function pbSum() {
    var f = document.querySelector('form.exp-modern'), p = f && f.querySelector('.pb-sum'); if (!p) return;
    var r = pbLines(f); if (r.err || !r.lines.length) { p.textContent = ''; return; }
    var t = r.lines.reduce(function (s, l) { return s + l.amt; }, 0);
    p.textContent = r.lines.length + ' item' + (r.lines.length === 1 ? '' : 's') + ', ' + money(t) + ' in all.';
  }
  document.addEventListener('input', function (ev) { if (ev.target && ev.target.closest && ev.target.closest('.pb-lines')) pbSum(); });
  document.addEventListener('change', function (ev) { if (ev.target && ev.target.closest && ev.target.closest('.pb-lines')) pbSum(); });
  var pbExpSub = SUB.expense;
  SUB.expense = function (form) {
    var r = pbLines(form);
    if (r.err) { var el = document.getElementById(r.err[0]); if (el) try { el.focus(); } catch (e) {} return sheetErr(r.err[1]); }
    if (!r.lines.length) return pbExpSub.apply(this, arguments);
    if (!can('menu')) return sheetErr('Only an owner or manager can add items to Stock.');
    var total = r.lines.reduce(function (s, l) { return s + l.amt; }, 0), amtEl = form.querySelector('#exp-amt');
    var typed = amtEl.value.trim() === '' ? null : E.parseRupees(amtEl.value);
    if (typed == null) amtEl.value = E.paiseToDecimal(total);
    else if (typed !== total) return sheetErr('The items add up to ' + money(total) + ' but the amount is ' + money(typed) + '. Make them the same.');
    var before = (S.expenses || []).length;
    pbExpSub.apply(this, arguments);
    if ((S.expenses || []).length !== before + 1) return;           // the expense form refused it: nothing to add
    var e = S.expenses[S.expenses.length - 1], by = UI.user ? UI.user.name : '', from = e.supplier || '';
    e.items = [];
    var words = [];
    r.lines.forEach(function (l) {
      var x = l.x, prevAvg = x.avgCost, prevLast = x.lastCost, had = stockValue(x), newQty = x.qty + l.q;
      x.lastCost = Math.round(l.amt * 1000 / l.q);
      x.avgCost = newQty > 0 ? Math.round((had + l.amt) * 1000 / newQty) : x.lastCost;
      if (from && !x.supplier) x.supplier = from;
      x.qty = newQty;
      var mv = { id: uid(), itemId: x.id, kind: 'in', delta: l.q, after: x.qty, reason: 'Bought' + (from ? ' from ' + from : '') + ' (expense)', at: e.at, by: by,
        valuePaise: l.amt, prevAvg: prevAvg == null ? null : prevAvg, prevLast: prevLast == null ? null : prevLast, expId: e.id };
      S.stockMoves = S.stockMoves || []; S.stockMoves.push(mv);
      e.items.push({ itemId: x.id, name: x.name, unit: x.unit, qty: l.q, amountPaise: l.amt, moveId: mv.id });
      words.push(x.name + ' ' + qtyText(l.q) + ' ' + x.unit);
    });
    if (!e.note) e.note = words.join(', ').slice(0, 80);
    persist([kvOp('stock'), kvOp('stockMoves'), kvOp('expenses'), auditOp('Purchase added to stock', money(total) + ': ' + words.join(', '))]);
    render();
    toast('Expense saved. Stock up: ' + words.join(', ') + '.');
  };
  // ----- Deleting such a purchase: matching "out" moves, never erased -----
  function pbMoves(e) { return (e.items || []).map(function (it) { return (S.stockMoves || []).filter(function (m) { return m.id === it.moveId; })[0]; }); }
  var pbDelExpBlock = DEL.expense.block, pbDelExpFx = DEL.expense.effects, pbDelExpApply = DEL.expense.apply;
  DEL.expense.block = function (e) {
    if (!(e.items && e.items.length)) return pbDelExpBlock.apply(this, arguments);
    if (e.reversed) return 'This purchase was already taken back out of Stock.';
    if (!can('menu')) return 'Only an owner or manager can take a purchase back out of Stock.';
    for (var i = 0; i < e.items.length; i++) {
      var it = e.items[i], x = stockById(it.itemId);
      if (!x) return it.name + ' is no longer in Stock, so this purchase cannot be taken back. Ask for help if it is wrong.';
      if (x.qty < it.qty) return 'Some of the ' + it.name + ' is already used (' + qtyText(x.qty) + ' ' + x.unit + ' left of ' + qtyText(it.qty) + '). Use Count in Stock to correct it.';
    }
    return null;
  };
  DEL.expense.effects = function (e) {
    var fx = pbDelExpFx.apply(this, arguments);
    if (!(e.items && e.items.length)) return fx;
    return fx.concat(['Stock goes down: ' + e.items.map(function (it) { return it.name + ' ' + qtyText(it.qty) + ' ' + it.unit; }).join(', ') + '. Stock keeps a "Purchase deleted" line for each.']);
  };
  DEL.expense.apply = function (e) {
    var ops = pbDelExpApply.apply(this, arguments);
    if (!(e.items && e.items.length)) return ops;
    var at = nowIso(), by = UI.user ? UI.user.name : '';
    e.items.forEach(function (it) {
      var x = stockById(it.itemId); if (!x) return;
      var value = stockValue(x), newQty = x.qty - it.qty, mvs = (S.stockMoves || []).filter(function (m) { return m.itemId === x.id; });
      var m0 = mvs.filter(function (m) { return m.id === it.moveId; })[0], last = m0 && mvs[mvs.length - 1] === m0;
      // Nothing else touched this item since the purchase: put back the exact earlier prices (no rounding drift).
      // Otherwise take the purchase's value out of the weighted average.
      if (last && 'prevAvg' in m0) { if (m0.prevAvg == null) delete x.avgCost; else x.avgCost = m0.prevAvg; if (m0.prevLast == null) delete x.lastCost; else x.lastCost = m0.prevLast; }
      else x.avgCost = newQty > 0 ? Math.max(0, Math.round((value - it.amountPaise) * 1000 / newQty)) : x.avgCost;
      x.qty = newQty;
      S.stockMoves.push({ id: uid(), itemId: x.id, kind: 'out', why: 'reversed', delta: -it.qty, after: x.qty, reason: 'Purchase deleted' + (e.supplier ? ' (' + e.supplier + ')' : ''),
        at: at, by: by, valuePaise: it.amountPaise, revOf: it.moveId });
    });
    return ops.concat([kvOp('stock'), kvOp('stockMoves')]);
  };
  var pbDelMvBlock = DEL.stockMove.block;
  DEL.stockMove.block = function (m) {
    if (m.why === 'reversed' && m.revOf) return 'This line undoes a deleted purchase, so it stays.';
    var e = m.expId && DEL.expense.find(m.expId);
    if (e && e.items && e.items.length) return 'This came from a purchase in Expenses. Delete that purchase there, so the money and the stock stay right.';
    return pbDelMvBlock.apply(this, arguments);
  };
  window.__kiroPb = { lines: function () { var f = document.querySelector('form.exp-modern'); return f ? pbLines(f) : null; } };
