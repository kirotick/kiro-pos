  // ---------- lookups ----------
  function getOrder(id) { for (var i = 0; i < S.orders.length; i++) if (S.orders[i].id === id) return S.orders[i]; return null; }
  function curOrder() { return getOrder(UI.orderId); }
  function itemById(id) { for (var i = 0; i < S.items.length; i++) if (S.items[i].id === id) return S.items[i]; return null; }
  function tableById(id) { for (var i = 0; i < S.tables.length; i++) if (S.tables[i].id === id) return S.tables[i]; return null; }
  function taxRate(id) { if (id === 'liquor') return liquorRate(); for (var i = 0; i < S.taxRates.length; i++) if (S.taxRates[i].id === id) return S.taxRates[i]; return S.taxRates[0]; }
  // ===== Alcohol (owner 8 Dec 2026). In India potable alcohol is outside GST; the state charges VAT on it instead.
  // A menu section marked "Alcohol" uses the liquor tax the owner sets (state + %), shown as its own part of the bill.
  function liquorTax() { var l = S.settings && S.settings.liquor; return l && l.bp != null ? l : null; }
  function liquorRate() { var l = liquorTax(); return { id: 'liquor', name: 'Liquor ' + (l ? 'VAT ' + E.percentLabel(l.bp) : 'VAT (not set)'), components: l && l.bp ? [{ code: 'VAT', bp: l.bp }] : [] }; }
  function catIsAlcohol(id) { var c = S.categories.filter(function (x) { return x.id === id; })[0]; return !!(c && c.alcohol); }
  function itemIsLiquor(it) { return !!(it && catIsAlcohol(it.categoryId)); }
  function anyAlcohol() { return S.categories.some(function (c) { return c.alcohol; }); }
  // Size of one serving in ml: from the size name ("30 ml", "60ml", "Bottle 750 ml") or the dish's own ml.
  function mlOfName(n) { var m = String(n || '').match(/(\d+(?:\.\d+)?)\s*ml\b/i); if (m) return Number(m[1]); m = String(n || '').match(/(\d+(?:\.\d+)?)\s*(l|litre|liter)\b/i); return m ? Number(m[1]) * 1000 : 0; }
  function lineMl(l) { var it = itemById(l.itemId); return mlOfName(l.variant) || (it && it.ml) || 0; }
  // When a bill gets its number, take the poured ml off the linked bar bottle (stock in litre or ml).
  function liquorStockOps(o) {
    var moves = [], byId = {};
    liveLines(o).forEach(function (l) {
      if (!l.liquor) return; var it = itemById(l.itemId); if (!it || !it.stockId) return;
      var x = (S.stock || []).filter(function (y) { return y.id === it.stockId; })[0]; if (!x) return;
      var ml = lineMl(l) * (Number(l.qty) || 0); if (!(ml > 0)) return;
      var milli = x.unit === 'litre' ? Math.round(ml) : x.unit === 'ml' ? Math.round(ml * 1000) : 0; if (!milli) return;
      x.qty -= milli;
      var mv = { id: uid(), itemId: x.id, kind: 'out', why: 'sold', delta: -milli, after: x.qty, reason: 'Sold: ' + lineTitle(l) + ' × ' + l.qty + ' (' + (o.invoiceNo || tokenOf(o)) + ')', at: nowIso(), by: UI.user ? UI.user.name : '', orderId: o.id, valuePaise: Math.round(milli * stockAvg(x) / 1000) };
      S.stockMoves.push(mv); moves.push(mv); byId[x.id] = 1;
    });
    o._stockUndo = moves;
    return moves.length ? [kvOp('stock'), kvOp('stockMoves')] : [];
  }
  function undoLiquorStock(o) {
    (o._stockUndo || []).forEach(function (mv) { var x = (S.stock || []).filter(function (y) { return y.id === mv.itemId; })[0]; if (x) x.qty -= mv.delta; S.stockMoves = S.stockMoves.filter(function (y) { return y !== mv; }); });
    o._stockUndo = null;
  }
  // A voided bill puts its poured liquor back on the bottle (as a negative "sold" move, so reports net it out).
  function returnLiquorStock(o) {
    var ops = [];
    (S.stockMoves || []).filter(function (m) { return m.orderId === o.id && m.why === 'sold' && m.delta < 0 && !m.returned; }).forEach(function (m) {
      var x = (S.stock || []).filter(function (y) { return y.id === m.itemId; })[0]; if (!x) return;
      m.returned = true; x.qty -= m.delta;
      S.stockMoves.push({ id: uid(), itemId: x.id, kind: 'out', why: 'sold', delta: -m.delta, after: x.qty, reason: 'Bill cancelled, back on the shelf (' + (o.invoiceNo || '') + ')', at: nowIso(), by: UI.user ? UI.user.name : '', orderId: o.id, valuePaise: -m.valuePaise });
      ops = [kvOp('stock'), kvOp('stockMoves')];
    });
    return ops;
  }
  // Every open or printed bill on a table (or its joined group), oldest first. A table can hold two or more
  // separate bills when two groups of customers share it (owner request 7 Dec 2026).
  function tableOrdersAll(tableId) {
    var g = joinOf(tableId), ids = g ? g.tables : [tableId];
    return S.orders.filter(function (o) { return o.type === 'dine_in' && ids.indexOf(o.tableId) >= 0 && (o.status === 'open' || o.status === 'billed') && (o.lines.length || o.kots.length); })
      .sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; });
  }
  function billPartText(o) {
    if (o.type !== 'dine_in' || !o.tableId) return '';
    var n = o.part || 1;
    if (n > 1) return ' · Bill ' + n;
    return tableOrdersAll(o.tableId).some(function (x) { return x !== o && (x.part || 1) > 1; }) ? ' · Bill 1' : '';
  }
  function whereOfBase(o) {
    if (o.platform) return (o.platform === 'zomato' ? 'Zomato' : o.platform === 'swiggy' ? 'Swiggy' : o.platform === 'website' ? 'Website' : partnerName(o.platform)) + ' #' + (o.platformOrderId || '');
    if (o.type === 'dine_in') { var t = o.tableId && tableById(o.tableId); if (!t) return 'Dine-in'; var g = joinOf(t.id); return (g ? 'Tables ' + joinName(g) : 'Table ' + t.name) + billPartText(o); }
    return TYPE_LABEL[o.type];
  }
  function whereOf(o) { var w = whereOfBase(o); return o && o.caption ? w + ' · ' + o.caption : w; }
  function liveLines(o) { return o.lines.filter(function (l) { return !l.cancelled; }); }
  function tableOrderOwn(tableId) {
    for (var i = 0; i < S.orders.length; i++) {
      var o = S.orders[i];
      if (o.tableId === tableId && o.type === 'dine_in' && (o.status === 'open' || o.status === 'billed') && (o.lines.length || o.kots.length)) return o;
    }
    return null;
  }
  // Joined tables: a big group sits at two or more tables pushed together. They share one bill,
  // kept on the first table of the group; every table in the group shows the same status.
  function tableJoins() { return (S.settings && S.settings.tableJoins) || []; }
  function joinOf(tableId) { var j = tableJoins(); for (var i = 0; i < j.length; i++) if (j[i].tables.indexOf(tableId) >= 0) return j[i]; return null; }
  function joinName(g) { return g.tables.map(function (id) { var t = tableById(id); return t ? t.name : '?'; }).join(' + '); }
  function joinSeats(g) { return g.tables.reduce(function (s, id) { var t = tableById(id); return s + (t ? t.seats : 0); }, 0); }
  function tableOrder(tableId) {
    var own = tableOrderOwn(tableId); if (own) return own;
    var g = joinOf(tableId); if (!g) return null;
    for (var i = 0; i < g.tables.length; i++) { var o = tableOrderOwn(g.tables[i]); if (o) return o; }
    return null;
  }
  function taxCtx(o) {
    var t = S.settings.tax;
    var sc = taxRate(t.serviceChargeTaxRateId);
    return {
      regime: t.regime, pricesIncludeTax: t.pricesIncludeTax, roundToRupee: t.roundToRupee, taxByPlatform: o.platformPaysGst != null ? !!o.platformPaysGst : (!!o.platform && o.platform !== 'website'),
      serviceChargeBp: o.serviceChargeOn ? t.serviceChargeBp : 0, serviceChargeComponents: sc ? sc.components : [],
      largeBillBp: t.largeBillBp || 0, largeBillAbovePaise: t.largeBillAbovePaise || 0
    };
  }
  function billOf(o) {
    if (o.snapshot) return o.snapshot;
    var disc = o.discount;
    if (disc && disc.type === 'amount') {
      var sub = liveLines(o).reduce(function (s, l) { return s + E.lineGrossPaise(l); }, 0);
      if (disc.paise > sub) disc = sub ? { type: 'amount', paise: sub, reason: disc.reason } : null;
    }
    return E.computeBill({ lines: liveLines(o), discount: disc, ctx: taxCtx(o) });
  }
  function qtyInOrder(o, itemId) {
    var n = 0, kg = 0;
    liveLines(o).forEach(function (l) { if (l.itemId === itemId) { if (l.unit === 'kg') kg += Number(l.qty); else n += Number(l.qty); } });
    if (kg) return E.qtyLabel({ unit: 'kg', qty: round3(kg) });
    return n ? String(n) : '';
  }
  function lineTitle(l) {
    return l.name + (l.variant ? ' (' + l.variant + ')' : '');
  }
  function lineSub(l) {
    var bits = [];
    var real = (l.addons || []).filter(function (a) { return !a.pk; }), pk = (l.addons || []).filter(function (a) { return a.pk; });
    if (real.length) bits.push('+ ' + real.map(function (a) { return a.name; }).join(', '));
    if (pk.length) bits.push(pk.map(function (a) { return a.name; }).join(', ').replace(/^./, function (c) { return c.toUpperCase(); }));
    if (l.note) bits.push('Note: ' + l.note);
    return bits.join('. ');
  }
  function statusTag(o) {
    if (o.status === 'paid') return '<span class="tag good">Paid</span>';
    if (o.status === 'void') return '<span class="tag bad vtag">' + ic('x', 13, 2.6) + 'Cancelled</span>';
    if (o.status === 'cancelled') return '<span class="tag bad vtag">' + ic('x', 13, 2.6) + 'Cancelled</span>';
    if (o.status === 'billed') return o.payments.length ? '<span class="tag warn">Part paid</span>' : '<span class="tag warn">Not paid</span>';
    return '<span class="tag">Open</span>';
  }
