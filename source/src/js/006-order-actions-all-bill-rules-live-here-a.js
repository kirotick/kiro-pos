  // ---------- order actions (all bill rules live here and in the engine) ----------
  function newOrder(type, tableId) {
    var o = {
      id: uid(), createdAt: nowIso(), updatedAt: nowIso(), status: 'open', type: type, tableId: tableId || null,
      customer: { name: '', phone: '' }, lines: [], discount: null, serviceChargeOn: false, note: '', kots: [],
      invoiceNo: null, series: null, fy: null, seq: null, billedAt: null, snapshot: null,
      payments: [], paidAt: null, voidedAt: null, voidReason: '', printCount: 0,
      branchId: S.settings ? curBranch().id : null
    };
    S.orders.push(o);
    return o;
  }
  function saveOrder(o, extra) {
    o.updatedAt = nowIso();
    persist([orderOp(o)].concat(extra || []));
  }
  // ----- Packs (owner request 11 Dec 2026): a dish like "Chicken Mandi Jumbo" holds a few items (Juicy, Fry...).
  // Each item has a value. The captain can take items out or add more; the price moves by each item's value,
  // the KOT shows the change, and a change after the KOT prints a change KOT.
  function packOf(it) { return it && Array.isArray(it.pack) ? it.pack : []; }
  // qtys: {packItemId: qty}. Returns the line's pack snapshot, its unit price and the change labels.
  function packBuild(it, qtys, base) {
    var pk = packOf(it).map(function (p) { var q = qtys && qtys[p.id] != null ? qtys[p.id] : p.qty; return { id: p.id, name: p.name, inc: p.qty, qty: q, pricePaise: p.pricePaise }; });
    return packCalc(base != null ? base : it.pricePaise, pk);
  }
  function packCalc(base, pk) {
    var unit = base, labels = [];
    pk.forEach(function (p) {
      var d = p.qty - p.inc; unit += d * p.pricePaise;
      if (d < 0) labels.push(p.qty === 0 ? 'without ' + p.name : Math.abs(d) + ' less ' + p.name);
      if (d > 0) labels.push(d + ' extra ' + p.name);
    });
    return { pack: pk, unit: unit, labels: labels };
  }
  function packLabelAddons(labels) { return labels.map(function (n) { return { name: n, pricePaise: 0, pk: true }; }); }
  function addLine(o, it, opt) {
    var variant = opt.variant || null;
    var addons = (opt.addons || []).map(function (a) { return { name: a.name, pricePaise: a.pricePaise }; });
    var pb = opt.pack ? packBuild(it, opt.pack, variant ? variant.pricePaise : it.pricePaise) : null;
    if (pb && pb.unit < 0) { toast('The pack price can’t go below zero.'); return false; }
    if (pb) addons = addons.concat(packLabelAddons(pb.labels));
    var note = (opt.note || '').trim();
    var liq = itemIsLiquor(it);
    if (liq && !liquorTax()) { toast('Set the liquor tax for this state first: Settings → Taxes.'); return false; }
    var rate = liq ? liquorRate() : taxRate(it.taxRateId);
    var unit = it.soldBy === 'weight' ? 'kg' : 'pc';
    var same = null;
    if (unit === 'pc') {
      same = o.lines.filter(function (l) {
        return !l.cancelled && !l.kotNo && l.itemId === it.id && l.variant === (variant ? variant.name : '') &&
          JSON.stringify(l.addons) === JSON.stringify(addons) && l.note === note;
      })[0] || null;
    }
    if (same) {
      same.qty = same.qty + (opt.qty || 1);
    } else {
      o.lines.push({
        id: uid(), itemId: it.id, name: it.name, variant: variant ? variant.name : '', foodType: it.foodType,
        unitPricePaise: pb ? pb.unit : variant ? variant.pricePaise : it.pricePaise, unit: unit, addons: addons, qty: opt.qty || 1,
        taxRateId: rate.id, taxRateName: rate.name, taxComponents: rate.components.map(function (c) { return { code: c.code, bp: c.bp }; }),
        note: note, kotNo: null, addedAt: nowIso()
      });
      if (liq) o.lines[o.lines.length - 1].liquor = true;
      if (pb) o.lines[o.lines.length - 1].pack = pb.pack;
    }
    saveOrder(o);
  }

  function finalizeOps(o) {
    if (o.status !== 'open') return [];
    // 3-day trial over and no plan paid (owner request 17 Dec 2026): no new bill numbers.
    if (!o.reopened && trialLocked()) throw new Error('Your free trial has ended. Pay for a plan to keep billing.');
    if (!liveLines(o).length) throw new Error('Add at least one item first.');
    var bill = billOf(o);
    if (o.reopened) {
      // A printed bill opened again for changes before payment keeps its bill number (owner 8 Dec 2026).
      var ro = o.reopened; delete o.reopened;
      o.status = 'billed'; o.invoiceNo = ro.invoiceNo; o.series = ro.series; o.fy = ro.fy; o.seq = ro.seq; o.billedAt = ro.billedAt;
      o.snapshot = bill; o.editedAt = nowIso(); o.editCount = (o.editCount || 0) + 1;
      if (o.discount && o.discount.type === 'amount') o.discount.paise = bill.discount;
      o.updatedAt = nowIso();
      return [orderOp(o)].concat(bill.total !== ro.total ? [auditOp('Printed bill changed', 'Bill ' + o.invoiceNo + ': ' + money(ro.total) + ' to ' + money(bill.total) + ' (before payment)', o)] : []).concat(liquorStockOps(o));
    }
    var now = new Date();
    var fy = E.financialYear(now, TZ);
    var series = branchSeries();
    var key = series + '|' + fy.short;
    var seq = (S.counters.invoice[key] || 0) + 1;
    var no = E.invoiceNumber(series, fy.short, seq);
    S.counters.invoice[key] = seq;
    ensureToken(o);
    o.status = 'billed';
    o.invoiceNo = no; o.series = series; o.fy = fy.label; o.seq = seq;
    o.billedAt = now.toISOString();
    o.snapshot = bill;
    if (o.discount && o.discount.type === 'amount') o.discount.paise = bill.discount;
    o.updatedAt = nowIso();
    return [kvOp('counters'), orderOp(o)].concat(liquorStockOps(o));
  }

  // Records a payment only after the device confirms the save. Returns a promise.
  // A failed save changes nothing: the bill stays open, unpaid, and without a number.
  function recordPayment(o, method, amountPaise, extra) {
    extra = extra || {};
    if (failing) return Promise.reject(new Error('This device cannot save right now, so payments are paused. Try again in a moment.'));
    // extra.system: a payment the server already checked with the gateway (bill QR), recorded on any staff member's device.
    if (!(extra.system && extra.gateway) && !can('collect')) return Promise.reject(new Error('Only a cashier or manager can take payment.'));
    if (method === 'credit' && !custKey(o.customer)) return Promise.reject(new Error('Add the customer’s name or mobile number before recording credit.'));
    if (!(amountPaise > 0)) return Promise.reject(new Error('Enter an amount more than ' + CURSYM() + '0.'));
    // Razorpay payments were checked by the server with Razorpay itself, so they carry Razorpay's id instead of a UTR.
    if (extra.gateway && (o.payments || []).some(function (p) { return p.gatewayId === extra.gatewayId; })) return Promise.reject(new Error('This online payment is already on the bill.'));
    if (method === 'upi' && !extra.gateway && upiRefError(extra.ref)) return Promise.reject(new Error(upiRefError(extra.ref)));
    var before = { status: o.status, invoiceNo: o.invoiceNo, paidAt: o.paidAt, n: o.payments.length };
    var counterBefore = JSON.stringify(S.counters);
    var preview;
    try {
      var bill = billOf(o);
      preview = E.paymentState(bill.total, o.payments);
      if (amountPaise > preview.due) return Promise.reject(new Error('That is more than the ' + money(preview.due) + ' still due.'));
    } catch (e) { return Promise.reject(e); }
    var ops = finalizeOps(o);
    var pay = { id: uid(), by: UI.user ? UI.user.id : null, method: method, amountPaise: amountPaise, at: nowIso(), ref: String(extra.ref || '').trim(), tenderedPaise: extra.tenderedPaise || null, changePaise: extra.changePaise || 0 };
    if (extra.gateway) { pay.gateway = extra.gateway; pay.gatewayId = extra.gatewayId; pay.gwMethod = extra.gwMethod || ''; pay.gwMode = extra.gwMode || ''; pay.verified = true; pay.confirmedBy = extra.gateway; }
    else if (method === 'upi') { pay.verified = false; pay.confirmedBy = 'cashier'; }
    o.payments.push(pay);
    var after = E.paymentState(o.snapshot.total, o.payments);
    if (after.due === 0) { o.status = 'paid'; o.paidAt = nowIso(); }
    o.updatedAt = nowIso();
    return saveAll(ops.concat([orderOp(o)])).then(function () { return after; }, function (err) {
      // Undo everything this payment changed, so the bill is exactly as it was.
      o.payments.splice(before.n);
      o.status = before.status; o.invoiceNo = before.invoiceNo; o.paidAt = before.paidAt;
      S.counters = JSON.parse(counterBefore);
      if (before.status === 'open') undoLiquorStock(o);
      throw err;
    });
  }

  // Token number: a short number for each order that starts again at 1 every day. Customers and the kitchen use it.
  // The full bill number (GST invoice number) is still kept and printed, because GST rules need a running series.
  function ensureToken(o) {
    if (o.token) return o.token;
    var d = todayKey(), c = S.counters.token;
    if (!c || c.day !== d) c = { day: d, n: 0 };
    c = { day: d, n: c.n + 1 };
    S.counters.token = c; o.token = c.n; o.tokenDay = d;
    return o.token;
  }
  function tokenOf(o) { return o && o.token ? 'Token ' + o.token : ''; }
  // Cancel sound (owner request 6 Dec 2026): when food already sent to the kitchen is cancelled,
  // mark it on the kitchen ticket so the cook sees it, and the kitchen screen plays a warning sound.
  function kotMarkCancel(o, l, qty, whole) {
    var k = (o.kots || []).filter(function (x) { return x.no === l.kotNo; })[0];
    if (!k) return;
    var it = k.items.filter(function (x) { return x.lineId === l.id && !x.cancelled; })[0] ||
      k.items.filter(function (x) { return !x.lineId && !x.cancelled && x.itemId === l.itemId && x.name === l.name && (x.variant || '') === (l.variant || ''); })[0];
    if (!it) return;
    if (whole || it.unit === 'kg') { it.cancelled = true; it.cxQty = it.qty; }
    else { it.cxQty = Math.min(it.qty, (it.cxQty || 0) + qty); if (it.cxQty >= it.qty) it.cancelled = true; }
    it.cxAt = nowIso();
  }
  // Every cancellation the kitchen should hear about today: whole orders and single dishes.
  function kdCancels(tk, sid) {
    var out = [];
    var whereK = function (o) { var w = whereOf(o) || 'Order'; return o.type === 'dine_in' || !o.token ? w : 'Token #' + o.token + ' · ' + w.split(' #')[0]; };
    S.orders.forEach(function (o) {
      var ks = (o.kots || []).filter(function (k) { return k.day === tk && (!sid || k.items.some(function (it) { return stationOfItem(it) === sid; })); });
      if (!ks.length) return;
      if (o.status === 'cancelled') {
        out.push({ id: 'o:' + o.id, at: o.voidedAt || '', where: whereK(o), text: 'Whole order cancelled', kots: ks.map(function (k) { return k.no; }) });
        return;
      }
      if (o.status === 'void') return;
      ks.forEach(function (k) {
        k.items.forEach(function (it, ii) {
          if (!it.cxQty || (sid && stationOfItem(it) !== sid)) return;
          var q = it.unit === 'kg' ? E.qtyLabel(it) : String(it.cxQty);
          out.push({ id: 'i:' + o.id + ':' + k.no + ':' + ii + ':' + it.cxQty, at: it.cxAt || '', where: whereK(o), text: q + ' × ' + it.name + (it.variant ? ' (' + it.variant + ')' : '') + ' cancelled', kots: [k.no] });
        });
      });
    });
    return out.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; });
  }
  function sendKot(o) {
    // Course hold (audit 25 Dec 2026): a held line waits for "Send held items" (fire).
    var pending = liveLines(o).filter(function (l) { return !l.kotNo && !l.charge && (!l.hold || o.firing); });
    if (!pending.length) return null;
    var dk = todayKey();
    var no = (S.counters.kot[dk] || 0) + 1;
    S.counters.kot[dk] = no;
    pending.forEach(function (l) { l.kotNo = no; });
    var kot = {
      no: no, day: dk, at: nowIso(), status: 'new', note: o.note || '', by: UI.user ? UI.user.name : '',
      items: pending.map(function (l) { return { lineId: l.id, itemId: l.itemId, name: l.name, variant: l.variant, addons: l.addons.map(function (a) { return a.name; }), qty: l.qty, unit: l.unit, note: l.note }; })
    };
    ensureToken(o);
    o.kots.push(kot);
    if (UI.editBase && UI.editBase.id === o.id) UI.editBase = null;
    o.updatedAt = nowIso();
    persist([kvOp('counters'), orderOp(o)]);
    // Print the KOT for the kitchen straight away (owner request 6 Dec 2026); a switch in Kitchen and KOT turns it off.
    if (kotAutoOn()) setTimeout(function () { printKot(o, kot); }, 250);
    else kot.printOk = null;
    return kot;
  }
  window.__kiroPurgeDrafts = function () {
    S.orders.filter(function (o) { return o.status === 'open' && !orderSaved(o) && Date.now() - Date.parse(o.updatedAt || o.createdAt) > 15 * 60000; }).forEach(discardDraft);
  };
  function discardDraft(o) {
    S.orders = S.orders.filter(function (x) { return x !== o; });
    persist([{ store: 'orders', del: true, key: o.id }]);
  }
