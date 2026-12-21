  // ---------- statistics ----------
  // Sales count only when the bill is fully paid, on the day it was paid (owner 8 Dec 2026: "no income until collected").
  // Printed but unpaid bills show only as "To collect".
  function dayStats(key) {
    var bills = S.orders.filter(function (o) { var at = o.paidAt || o.billedAt; return o.status === 'paid' && at && dayKeyOf(at) === key && inBranch(o); });
    var pending = S.orders.filter(function (o) { return o.status === 'billed' && o.billedAt && dayKeyOf(o.billedAt) === key && inBranch(o); });
    var sales = 0, disc = 0, by = { upi: 0, cash: 0, card: 0, credit: 0, platform: 0 }, taxRows = {}, taxable = 0;
    bills.forEach(function (o) {
      sales += o.snapshot.total;
      disc += o.snapshot.discount;
      taxable += o.snapshot.taxable;
      o.payments.forEach(function (p) { by[p.method] = (by[p.method] || 0) + p.amountPaise; });
      o.snapshot.taxRows.forEach(function (t) {
        var k = t.code + ' ' + E.percentLabel(t.bp);
        taxRows[k] = (taxRows[k] || 0) + t.paise;
      });
    });
    var exps = (S.expenses || []).filter(function (e) { return dayKeyOf(e.at) === key && inBranch(e); });
    var reps = (S.ledger || []).filter(function (e) { return e.type === 'repayment' && dayKeyOf(e.at) === key; });
    var cashExp = expCashOut(function (at) { return dayKeyOf(at) === key; });
    var repayCash = reps.filter(function (e) { return e.method === 'cash'; }).reduce(function (s, e) { return s + e.amountPaise; }, 0);
    var expTotal = exps.reduce(function (s, e) { return s + e.amountPaise; }, 0);
    var voids = S.orders.filter(function (o) { return o.status === 'void' && o.voidedAt && dayKeyOf(o.voidedAt) === key && inBranch(o); });
    return {
      bills: bills, count: bills.length, sales: sales, discounts: disc, by: by, taxable: taxable, taxRows: taxRows,
      unpaid: pending.reduce(function (t, o) { return t + E.paymentState(o.snapshot.total, o.payments).due; }, 0), pendingCount: pending.length, cashExp: cashExp, repayCash: repayCash, expTotal: expTotal, exps: exps,
      voidCount: voids.length, voidTotal: voids.reduce(function (s, o) { return s + o.snapshot.total; }, 0)
    };
  }
  function alertsList() {
    var list = [];
    if (S.settings && !S.settings.pay.upiId) list.push({ tone: 'info', icon: 'qr', title: 'Add your UPI ID', sub: 'Then customers can scan a QR code to pay you', act: 'goto', arg: 'upi', btn: 'Add' });
    S.orders.forEach(function (o) {
      if (o.status === 'billed') {
        var m = minsSince(o.billedAt);
        if (m >= 15) list.push({ tone: 'warn', icon: 'receipt', title: whereOf(o) + ' has not paid', sub: 'Bill printed ' + m + ' min ago', act: 'openCollect', arg: o.id, btn: 'Collect' });
      } else if (o.status === 'open' && o.lines.length) {
        var m2 = minsSince(o.createdAt);
        if (m2 >= LATE_MIN) list.push({ tone: 'bad', icon: 'clock', title: whereOf(o) + ' open for ' + m2 + ' min', sub: 'Check if they need anything', act: 'openOrder', arg: o.id, btn: 'Open' });
      }
    });
    var tkc = todayKey(), cxs = [];
    S.orders.forEach(function (o) { (o.cxLog || []).forEach(function (c) { if (dayKeyOf(c.at) === tkc) cxs.push([o, c]); }); });
    cxs.sort(function (a, b) { return a[1].at < b[1].at ? 1 : -1; }).slice(0, 5).forEach(function (x) {
      var o = x[0], c = x[1];
      list.push({ tone: 'bad', icon: 'alert', title: cxWhere(o) + ': ' + (c.whole ? 'order cancelled' : c.entries.map(function (e) { return e.qty + ' × ' + e.name; }).join(', ') + ' cancelled'), sub: fmtTime(c.at) + (c.by ? ' · by ' + c.by : '') + (c.reason ? ' · ' + c.reason : ''), act: 'billDetail', arg: o.id, btn: 'View' });
    });
    var sold = S.items.filter(function (i) { return i.active && !i.inStock; }).length;
    if (staffMode() && can('staff')) {
      var tk0 = todayKey();
      (S.shifts || []).forEach(function (sh) {
        if (sh.closedAt && dayKeyOf(sh.closedAt) === tk0 && Math.abs(sh.diffPaise) > SHIFT_ALERT_PAISE)
          list.push({ tone: 'bad', icon: 'clock', title: 'Cash ' + diffWord(sh.diffPaise), sub: sh.name + '’s shift closed at ' + tFmt.format(new Date(sh.closedAt)), act: 'goto', arg: 'attendance', btn: 'View' });
      });
      (S.attendance || []).forEach(function (a) {
        if (false && !a.out && dayKeyOf(a.in) !== tk0) list.push({ tone: 'warn', icon: 'clock', title: a.name + ' did not check out', sub: 'Checked in ' + fmtDate(a.in), act: 'goto', arg: 'attendance', btn: 'Fix' });
      });
    }
    if (can('menu') && featOK('stock') && stockLowList().length) { var lowS = stockLowList(); list.push({ tone: 'warn', icon: 'box', title: lowS.length + ' stock item' + (lowS.length === 1 ? '' : 's') + ' running low', sub: lowS.slice(0, 3).map(function (x) { return x.name; }).join(', ') + (lowS.length > 3 ? '…' : ''), act: 'goto', arg: 'stock', btn: 'Stock' }); }
    if (can('menu') && featOK('stock')) {
      var ex = expiringList(), gone = ex.filter(function (x) { return expiryInfo(x).state === 'expired'; }), soon = ex.length - gone.length;
      if (gone.length) list.push({ tone: 'bad', icon: 'box', title: plural(gone.length, 'stock item has', 'stock items have') + ' expired', sub: gone.slice(0, 3).map(function (x) { return x.name; }).join(', ') + '. Take ' + (gone.length === 1 ? 'it' : 'them') + ' out of stock.', act: 'stockExpView', arg: '', btn: 'View' });
      if (soon) list.push({ tone: 'warn', icon: 'box', title: plural(soon, 'item expires', 'items expire') + ' within ' + EXP_SOON_DAYS + ' days', sub: ex.filter(function (x) { return expiryInfo(x).state === 'soon'; }).slice(0, 3).map(function (x) { return x.name + ' (' + expiryInfo(x).label.toLowerCase() + ')'; }).join(', '), act: 'stockExpView', arg: '', btn: 'View' });
    }
    if (sold) list.push({ tone: 'bad', icon: 'box', title: plural(sold, 'dish is', 'dishes are') + ' sold out', sub: 'Customers can’t order them until you turn them back on', act: 'goto', arg: 'menu', btn: 'View' });
    return list;
  }
  function alertRow(a) {
    return '<div class="li"><span class="aic ' + a.tone + '" aria-hidden="true">' + ic(a.icon, 22) + '</span><span class="grow"><span class="t1">' + esc(a.title) + '</span><span class="t2">' + esc(a.sub) + '</span></span>' +
      '<button class="btn btn-outline btn-sm" data-act="' + a.act + '" data-arg="' + esc(a.arg) + '">' + a.btn + '</button></div>';
  }
  // How many times this bill and its KOTs went to the printer (first print included).
  function printCounts(o) {
    return { bill: o.printCount || 0, kot: (o.kots || []).reduce(function (a, k) { return a + (k.printCount || 0); }, 0), cancel: o.cxPrintCount || 0 };
  }
  // Modern print-count chips (owner, 6 Dec 2026): icon + word + a round count, one colour per kind of slip.
  function printChips(o) {
    var c = printCounts(o), out = [];
    var chip = function (cls, icon, word, n) {
      return '<span class="pc-chip pc-' + cls + (n ? '' : ' pc-zero') + '" title="' + word + ' printed ' + n + (n === 1 ? ' time' : ' times') + '" aria-label="' + word + ' printed ' + n + (n === 1 ? ' time' : ' times') + '">' +
        ic(icon, 13, 2.3) + '<span class="pc-w">' + word + '</span><b class="pc-n">' + n + '</b></span>';
    };
    if (o.invoiceNo) out.push(chip('bill', 'receipt', 'Bill', c.bill));
    if ((o.kots || []).length) out.push(chip('kot', 'pot', 'KOT', c.kot));
    if (c.cancel) out.push(chip('cx', 'alert', 'Cancel', c.cancel));
    return out.length ? '<span class="pc-chips">' + out.join('') + '</span>' : '';
  }
  // Where a bill came from, as a coloured badge (owner 8 Dec 2026: "identify the bill colour").
  // Zomato red, Swiggy orange, own website/QR teal, dine-in green, takeaway blue, delivery purple.
  // Only Zomato (red) and Swiggy (orange) are coloured (owner 8 Dec 2026); other bills stay plain.
  function srcKind(o) { var a = deliveryAppIds(); return o.platform && o.platform === a[0] ? 'zom' : o.platform && o.platform === a[1] ? 'swg' : 'own'; }
  function srcBadge(o) { var k = srcKind(o); return k === 'own' ? esc(whereOf(o)) : '<span class="srcb srcb-' + k + '">' + esc(whereOf(o)) + '</span>'; }
  function billRow(o) {
    var b = o.snapshot || billOf(o);
    var time = o.billedAt || o.createdAt;
    // Reprint lives inside the bill only, not on the list (owner request 7 Dec 2026).
    var rp = '';
    var isVoid = o.status === 'void' || o.status === 'cancelled';
    var unpaid = o.status === 'open' || o.status === 'billed'; // shown on Bills under All and Not paid (owner 18 Dec 2026)
    // Some dishes cancelled but the bill stands (owner request 7 Dec 2026): amber note, bill itself stays normal.
    var cxQty = isVoid ? 0 : (o.cxLog || []).filter(function (c) { return !c.whole; }).reduce(function (t, c) { return t + (c.entries || []).reduce(function (u, e) { return u + (+e.qty || 0); }, 0); }, 0);
    return (rp ? '<div class="rp-row">' : '') + '<button class="li src-' + srcKind(o) + (isVoid ? ' li-void' : cxQty ? ' li-pcx' : '') + (unpaid ? ' li-unpaid' : '') + '" data-act="' + (o.status === 'open' ? 'openOrder' : o.status === 'billed' ? 'openCollect' : 'billDetail') + '" data-arg="' + o.id + '"><span class="grow"><span class="t1 ellipsis">' + (o.token ? tokenOf(o) : o.invoiceNo ? 'Bill ' + esc(o.invoiceNo) : 'Order, not billed yet') + '</span>' +
      '<span class="t2">' + srcBadge(o) + (srcKind(o) === 'own' ? ', ' : ' ') + fmtTime(time) + (o.token && o.invoiceNo ? ' · ' + esc(o.invoiceNo) : '') + (dayKeyOf(time) !== todayKey() ? ', ' + fmtDate(time) : '') + '</span>' +
      (unpaid ? '<span class="np-tag">' + (o.status === 'billed' ? 'Bill printed, not paid' : 'Running, not paid') + '</span>' : '') + printChips(o) + '</span>' +
      '<span style="display:flex;flex-direction:column;align-items:flex-end;gap:4px"><span class="amt' + (isVoid ? ' amt-void' : '') + '"' + (isVoid ? ' aria-label="' + moneyC(b.total) + ', cancelled, not counted"' : '') + '>' + moneyC(b.total) + '</span>' + statusTag(o) + (cxQty ? '<span class="tag pcxtag">' + plural(cxQty, 'item', 'items') + ' cancelled</span>' : '') + '</span></button>' + (rp ? rp + '</div>' : '');
  }

  // ----- computer layout: real tables for Bills, Menu and Credit book, and today's insights on Home -----
  var PAY_LABEL = { cash: 'Cash', upi: 'UPI', card: 'Card', credit: 'Credit', platform: 'Platform' };
  var FOOD_LABEL = { veg: 'Veg', nonveg: 'Non-veg', egg: 'Egg' };
  function dtable(head, rows, cls) {
    return '<div class="dtable' + (cls ? ' ' + cls : '') + '"><table><thead><tr>' + head.map(function (h) { return '<th scope="col"' + (h[1] ? ' class="' + h[1] + '"' : '') + '>' + h[0] + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function deskBills(list, damagedHtml) {
    var f = function (k, label) { return '<button class="chip" data-act="billsFilter" data-arg="' + k + '" aria-pressed="' + (UI.billsFilter === k) + '">' + label + '</button>'; };
    var rows = list.map(function (o) {
      var b = o.snapshot || billOf(o);
      var time = o.billedAt || o.createdAt;
      var pays = (o.payments || []).map(function (p) { return PAY_LABEL[p.method] || p.method; }).join(' + ') || '—';
      var who = o.customer && (o.customer.name || o.customer.phone) ? esc(o.customer.name || o.customer.phone) : '—';
      var dAct = o.status === 'open' ? 'openOrder' : o.status === 'billed' ? 'openCollect' : 'billDetail';
      return '<tr data-act="' + dAct + '" data-arg="' + o.id + '" class="drow src-' + srcKind(o) + (dAct !== 'billDetail' ? ' li-unpaid' : '') + '"><td><button class="link" data-act="' + dAct + '" data-arg="' + o.id + '">' + (o.token ? '<b>' + tokenOf(o) + '</b>' : o.invoiceNo ? esc(o.invoiceNo) : 'Not billed yet') + '</button>' + (o.token && o.invoiceNo ? '<br><span class="t2">' + esc(o.invoiceNo) + '</span>' : '') + '</td>' +
        '<td>' + fmtDate(time) + ', ' + fmtTime(time) + '</td><td>' + srcBadge(o) + '</td><td>' + who + '</td>' +
        '<td class="tnum">' + moneyC(b.total) + '</td><td>' + esc(pays) + '</td><td>' + statusTag(o) + (function () { var q = (o.status === 'void' || o.status === 'cancelled') ? 0 : (o.cxLog || []).filter(function (c) { return !c.whole; }).reduce(function (t, c) { return t + (c.entries || []).reduce(function (u, e) { return u + (+e.qty || 0); }, 0); }, 0); return q ? ' <span class="tag pcxtag">' + plural(q, 'item', 'items') + ' cancelled</span>' : ''; })() + '</td>' +
        '<td class="pc-cell">' + (printChips(o) || '—') + '</td></tr>';
    });
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Bills</h1></div>' +
      billsBar() +
      '<div class="content desk-content">' + (damagedHtml ? '<div class="panel" style="margin-bottom:12px">' + damagedHtml + '</div>' : '') +
      (rows.length ? dtable([['Bill'], ['Date and time'], ['Where'], ['Customer'], ['Total', 'tnum'], ['Paid by'], ['Status'], ['Printed']], rows) : '<p class="empty">No bills here.</p>') +
      '</div></div>' + navHtml('');
  }
  function deskMenu() {
    var q = (UI.deskMenuQ || '').trim().toLowerCase();
    var cat = UI.deskMenuCat || 'all';
    var cats = S.categories.slice().sort(function (a, b) { return a.sort - b.sort; });
    var items = S.items.filter(function (it) {
      if (cat !== 'all' && it.categoryId !== cat) return false;
      return !q || (it.name + ' ' + (it.code || '')).toLowerCase().indexOf(q) >= 0;
    });
    var catName = function (id) { var c = S.categories.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ''; };
    var rows = items.map(function (it) {
      var price = (it.variants && it.variants.length ? 'from ' : '') + moneyC(it.pricePaise);
      return '<tr><td><button class="link" data-act="itemEdit" data-arg="' + it.id + '">' + esc(it.name) + '</button>' + (it.active ? '' : ' <span class="tag-off">Hidden</span>') + '</td>' +
        '<td>' + esc(catName(it.categoryId)) + '</td><td>' + esc(FOOD_LABEL[it.foodType] || '') + '</td><td class="tnum">' + price + '</td>' +
        '<td><label class="inline-switch"><input type="checkbox" class="switch" data-ch="stock" data-arg="' + it.id + '"' + (it.inStock ? ' checked' : '') + ' aria-label="In stock: ' + esc(it.name) + '"><span>' + (it.inStock ? 'In stock' : 'Sold out') + '</span></label></td></tr>';
    });
    var chip = function (k, label) { return '<button class="chip" data-act="deskMenuCat" data-arg="' + k + '" aria-pressed="' + (cat === k) + '">' + esc(label) + '</button>'; };
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Menu and stock</h1>' +
      '<span class="topbar-actions"><button class="btn btn-soft btn-sm" data-act="catEdit" data-arg="">' + ic('plus', 16, 2) + 'Section</button><button class="btn btn-primary btn-sm" data-act="itemEdit" data-arg="">' + ic('plus', 16, 2.2) + 'Add a dish</button></span></div>' +
      '<div class="subbar deskbar-sub"><label class="search">' + ic('search', 20, 1.9) + '<span class="sr">Search dishes</span><input type="search" id="desk-menu-search" data-in="deskMenuQ" value="' + esc(UI.deskMenuQ || '') + '" placeholder="Search dish name or code"></label>' +
      '<div class="chips" role="group" aria-label="Sections">' + chip('all', 'All') + cats.map(function (c) { return chip(c.id, c.name); }).join('') + '</div>' +
      (cat !== 'all' && catName(cat) ? '<span class="li-acts desk-sec-acts"><button class="link" data-act="catEdit" data-arg="' + esc(cat) + '">Rename ' + esc(catName(cat)) + '</button>' + delLink('category', cat) + '</span>' : '') + '</div>' +
      '<div class="content desk-content">' + (rows.length ? dtable([['Dish'], ['Section'], ['Type'], ['Price', 'tnum'], ['In stock']], rows) : '<p class="empty">' + (S.items.length ? 'No dishes match.' : 'Add a dish to start your menu.') + '</p>') +
      (cat === 'all' && !q ? '<div class="desk-cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-top:20px;align-items:start">' + quickNotesCard() + '</div>' : '') +
      '</div></div>' + navHtml('');
  }
  function deskCredit() {
    var rows = creditBook().filter(function (r) { return r.owed > 0; });
    var total = rows.reduce(function (s, r) { return s + r.owed; }, 0);
    var trs = rows.map(function (r) {
      return '<tr><td><button class="link" data-act="creditOpen" data-arg="' + esc(r.key) + '">' + esc(r.name || 'No name') + '</button></td>' +
        '<td>' + (r.phone ? esc(fmtPhone(r.phone)) : '<span class="t2">No mobile number</span>') + '</td>' +
        '<td class="tnum">' + moneyC(r.owed) + '</td><td class="tnum">' + r.sales.length + '</td></tr>';
    });
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Credit book</h1></div>' +
      '<div class="content desk-content"><div class="stat-row"><div class="card"><span class="t2">Customers owe you</span><span class="stat-big">' + moneyC(total) + '</span></div>' +
      '<div class="card"><span class="t2">Customers with a balance</span><span class="stat-big">' + rows.length + '</span></div></div>' +
      (rows.length ? dtable([['Customer'], ['Mobile'], ['Owes', 'tnum'], ['Credit bills', 'tnum']], trs) : '<p class="empty">Nobody owes you money. When you record a sale on credit, the customer appears here.</p>') +
      '<p class="hint">Balances come from the bills and repayments, never typed in. Cancelled bills are left out.</p></div></div>' + navHtml('');
  }
  function deskInsights(st) {
    var tk = todayKey();
    var sold = {};
    S.orders.forEach(function (o) {
      if ((o.status !== 'billed' && o.status !== 'paid') || !o.billedAt || dayKeyOf(o.billedAt) !== tk) return;
      o.lines.forEach(function (l) { var k = lineTitle(l); sold[k] = (sold[k] || 0) + l.qty; });
    });
    var top = Object.keys(sold).map(function (k) { return [k, sold[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
    var avg = st.count ? Math.round(st.sales / st.count) : 0;
    var rows = top.map(function (t) { return '<tr><td>' + esc(t[0]) + '</td><td class="tnum">' + t[1] + '</td></tr>'; });
    return '<section class="homesec desk-only"><div class="stat-row"><div class="card"><span class="t2">Average bill today</span><span class="stat-big">' + (st.count ? moneyC(avg) : '—') + '</span></div>' +
      '<div class="card"><span class="t2">Bills today</span><span class="stat-big">' + st.count + '</span></div></div>' +
      '<h2 class="h2">Best sellers today</h2>' + (rows.length ? dtable([['Dish'], ['Sold', 'tnum']], rows, 'compact') : '<p class="empty">No sales yet today.</p>') + '</section>';
  }
