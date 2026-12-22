  // ---------- Business report (PDF) ----------
  // One tap makes a real PDF of a period: sales, purchases, expenses, salaries, money in and out,
  // credit, GST, stock, with charts. Made on this device, so it works offline. Each A4 page is drawn
  // on a canvas (so ₹ and Hindi or Telugu item names print correctly) and packed into a PDF file.
  // Figures use the same rules as Reports, and the report checks itself: sales = received + to collect.
  var RP_PERIODS = [['month', 'This month'], ['lastmonth', 'Last month'], ['3m', 'Last 3 months'], ['fy', 'This financial year'], ['all', 'Everything on this device']];
  function rpKeyDate(k, opt) { return new Date(k + 'T12:00:00Z').toLocaleDateString('en-IN', Object.assign({ timeZone: 'UTC' }, opt || { day: 'numeric', month: 'short', year: 'numeric' })); }
  function rpRange(p) {
    var tk = todayKey(), y = parseInt(tk.slice(0, 4), 10), m = parseInt(tk.slice(5, 7), 10);
    var first = function (yy, mm) { while (mm < 1) { mm += 12; yy--; } return yy + '-' + (mm < 10 ? '0' : '') + mm + '-01'; };
    if (p === 'month') return { from: first(y, m), to: tk };
    if (p === 'lastmonth') return { from: first(y, m - 1), to: shiftDay(first(y, m), -1) };
    if (p === '3m') return { from: first(y, m - 2), to: tk };
    if (p === 'fy') return { from: (m >= 4 ? y : y - 1) + '-04-01', to: tk };
    var min = tk, see = function (iso) { if (iso) { var k = dayKeyOf(iso); if (k < min) min = k; } };
    S.orders.forEach(function (o) { see(o.billedAt); see(o.voidedAt); });
    (S.expenses || []).forEach(function (e) { see(e.at); });
    (S.expensePays || []).forEach(function (e) { see(e.at); });
    (S.ledger || []).forEach(function (e) { see(e.at); });
    (S.advances || []).forEach(function (e) { see(e.at); });
    (S.salaries || []).forEach(function (e) { see(e.paidAt); });
    return { from: min, to: tk };
  }
  function rpRangeText(r) { return r.from === r.to ? rpKeyDate(r.from) : rpKeyDate(r.from) + ' to ' + rpKeyDate(r.to); }

  // All figures for the period, in paise. Bills use the same rules as dayStats (billed or paid bills by billing day).
  function rpData(r) {
    var inR = function (iso) { if (!iso) return false; var k = dayKeyOf(iso); return k >= r.from && k <= r.to; };
    var keys = [], k;
    for (k = r.from; k <= r.to && keys.length < 4000; k = shiftDay(k, 1)) keys.push(k);
    var byDay = {};
    keys.forEach(function (x) { byDay[x] = { sales: 0, count: 0, got: 0, spent: 0 }; });
    var d = { range: r, keys: keys, byDay: byDay, sales: 0, count: 0, discounts: 0, taxable: 0, taxRows: {}, by: { upi: 0, cash: 0, card: 0, credit: 0, platform: 0 },
      voidCount: 0, voidTotal: 0, items: {}, spent: 0, purchases: [], otherExp: [], expByCat: {}, expOwed: 0, payOut: {}, laterPays: 0, repaid: 0, repaidBy: {},
      salaries: [], advGiven: 0, advList: [] };
    S.orders.forEach(function (o) {
      if (o.status === 'void' && o.snapshot && inR(o.voidedAt)) { d.voidCount++; d.voidTotal += o.snapshot.total; }
      var soldAt = o.paidAt || o.billedAt;
      if (!soldAt || !o.snapshot || o.status !== 'paid' || !inR(soldAt)) return; // paid bills only (8 Dec 2026)
      var b = o.snapshot, day = byDay[dayKeyOf(soldAt)] || { sales: 0, count: 0, got: 0, spent: 0 };
      d.sales += b.total; d.count++; d.discounts += b.discount; d.taxable += b.taxable;
      day.sales += b.total; day.count++;
      o.payments.forEach(function (p) { d.by[p.method] = (d.by[p.method] || 0) + p.amountPaise; if (p.method !== 'credit') day.got += p.amountPaise; });
      b.taxRows.forEach(function (t) { var tk2 = t.code + ' ' + E.percentLabel(t.bp); d.taxRows[tk2] = (d.taxRows[tk2] || 0) + t.paise; });
      liveLines(o).forEach(function (l, i) {
        var kk = lineTitle(l), it = d.items[kk] = d.items[kk] || { name: kk, qty: 0, amount: 0 };
        it.qty = round3(it.qty + Number(l.qty)); it.amount += (b.lines[i] || { gross: 0 }).gross;
      });
    });
    d.received = d.by.cash + d.by.upi + d.by.card + d.by.platform;
    d.unpaid = d.sales - d.received - d.by.credit;
    d.toCollect = d.by.credit + Math.max(0, d.unpaid);
    (S.expenses || []).forEach(function (e) {
      if (!inR(e.at)) return;
      d.spent += e.amountPaise;
      var day = byDay[dayKeyOf(e.at)]; if (day) day.spent += e.amountPaise;
      var cat = e.category || 'Other';
      d.expByCat[cat] = (d.expByCat[cat] || 0) + e.amountPaise;
      (cat === 'Purchases' ? d.purchases : d.otherExp).push(e);
      d.expOwed += expOwed(e);
      if (!expIsUnpaid(e)) d.payOut[e.method || 'other'] = (d.payOut[e.method || 'other'] || 0) + e.amountPaise;
    });
    (S.expensePays || []).forEach(function (p) {
      if (!inR(p.at)) return;
      d.laterPays += p.amountPaise;
      d.payOut[p.method || 'other'] = (d.payOut[p.method || 'other'] || 0) + p.amountPaise;
    });
    (S.ledger || []).forEach(function (e) {
      if (e.type !== 'repayment' || !inR(e.at)) return;
      d.repaid += e.amountPaise; d.repaidBy[e.method || 'cash'] = (d.repaidBy[e.method || 'cash'] || 0) + e.amountPaise;
    });
    (S.salaries || []).forEach(function (s) { if (inR(s.paidAt)) d.salaries.push(s); });
    (S.advances || []).forEach(function (a) { if (a.kind === 'given' && inR(a.at)) { d.advGiven += a.amountPaise; d.advList.push(a); d.payOut[a.method || 'cash'] = (d.payOut[a.method || 'cash'] || 0) + a.amountPaise; } });
    d.purchaseTotal = d.purchases.reduce(function (s, e) { return s + e.amountPaise; }, 0);
    d.wages = d.expByCat['Staff wages'] || 0;
    d.left = d.sales - d.spent;
    d.moneyIn = d.received + d.repaid;
    d.moneyOut = Object.keys(d.payOut).reduce(function (s, m) { return s + d.payOut[m]; }, 0);
    d.owedNow = creditBook().filter(function (x) { return x.owed > 0; });
    d.stock = (S.stock || []).filter(function (x) { return x && x.name; }).map(function (x) { return { name: x.name, qty: x.qty || 0, unit: x.unit || '', value: stockValue(x), low: x.low > 0 && x.qty <= x.low }; });
    d.stockValue = d.stock.reduce(function (s, x) { return s + x.value; }, 0);
    return d;
  }

  // Draws the report onto A4 canvases (1240 × 1754, 150 dpi).
  function rpDraw(d) {
    var W = 1240, H = 1754, M = 84, CW = W - 2 * M, BOTTOM = H - 120, pages = [], c = null, y = 0;
    var fam = '-apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Telugu", sans-serif';
    var K = { ink: '#1F1A17', mute: '#6B625B', faint: '#9A8F86', line: '#E8DFD4', soft: '#F7F2EC', brand: '#B81104', good: '#0F7B4B', warn: '#B45309', bad: '#B91C1C',
      upi: '#7C3AED', cash: '#0F7B4B', card: '#2563EB', credit: '#D97706', platform: '#DB2777', spend: '#EA580C' };
    var shop = S.settings.shop || {}, shopName = shop.name || 'My business', period = rpRangeText(d.range);
    var font = function (sz, w) { c.font = (w || 400) + ' ' + sz + 'px ' + fam; };
    var txt = function (t, x, yy, col, al) { c.fillStyle = col || K.ink; c.textAlign = al || 'left'; c.fillText(t, x, yy); c.textAlign = 'left'; };
    var clip = function (t, w) { t = String(t == null ? '' : t); if (c.measureText(t).width <= w) return t; while (t.length > 1 && c.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
    var rr = function (x, yy, w, h, r, fill) { c.beginPath(); c.moveTo(x + r, yy); c.arcTo(x + w, yy, x + w, yy + h, r); c.arcTo(x + w, yy + h, x, yy + h, r); c.arcTo(x, yy + h, x, yy, r); c.arcTo(x, yy, x + w, yy, r); c.closePath(); c.fillStyle = fill; c.fill(); };
    function page() {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H; c = cv.getContext('2d'); c.textBaseline = 'alphabetic';
      c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, H); pages.push(cv);
      c.fillStyle = K.brand; c.fillRect(0, 0, W, 12);
      if (pages.length > 1) { font(20, 600); txt(clip(shopName, CW / 2), M, 62, K.mute); font(20); txt(period, W - M, 62, K.mute, 'right'); c.fillStyle = K.line; c.fillRect(M, 80, CW, 2); y = 130; }
    }
    function room(h) { if (y + h > BOTTOM) page(); }
    function h2(title, sub) {
      room(sub ? 150 : 120); y += 40;
      c.fillStyle = K.brand; c.fillRect(M, y - 30, 8, 36);
      font(34, 700); txt(title, M + 22, y);
      y += 14;
      if (sub) { font(20); y += 22; txt(sub, M + 22, y, K.mute); }
      y += 26;
    }
    function para(t, col, sz) {
      font(sz || 21); var words = String(t).split(' '), line = '';
      words.forEach(function (w) { var nx = line ? line + ' ' + w : w; if (c.measureText(nx).width > CW) { room(32); txt(line, M, y, col || K.mute); y += 32; line = w; } else line = nx; });
      if (line) { room(32); txt(line, M, y, col || K.mute); y += 32; }
      y += 6;
    }
    function tiles(list, per) {
      per = per || 4; var gap = 18, w = (CW - gap * (per - 1)) / per, h = 140;
      for (var i = 0; i < list.length; i += per) {
        room(h + gap);
        list.slice(i, i + per).forEach(function (t, j) {
          var x = M + j * (w + gap);
          rr(x, y, w, h, 18, t.bg || K.soft);
          c.fillStyle = t.col || K.ink; c.fillRect(x, y + 22, 6, 30);
          font(19, 600); txt(clip(t.label, w - 40), x + 22, y + 44, K.mute);
          font(t.big ? 38 : 34, 700); txt(clip(t.value, w - 40), x + 22, y + 92, t.col || K.ink);
          font(16); txt(clip(t.note || '', w - 40), x + 22, y + 122, K.faint);
        });
        y += h + gap;
      }
      y += 8;
    }
    // Grouped bar chart: series = [{name, col, values}]
    function bars(labels, series, h) {
      h = h || 360; room(h + 110);
      var top = y + 40, left = M + 110, right = M + CW, bot = top + h, plotW = right - left;
      var max = 0; series.forEach(function (s) { s.values.forEach(function (v) { if (v > max) max = v; }); });
      var step = 1; if (max > 0) { var raw = max / 4, p10 = Math.pow(10, Math.floor(Math.log10(raw))); step = [1, 2, 2.5, 5, 10].map(function (m) { return m * p10; }).filter(function (s) { return s >= raw; })[0]; }
      var vmax = max > 0 ? step * 4 : 4;
      var lx = M;
      series.forEach(function (s) { c.fillStyle = s.col; c.fillRect(lx, y, 18, 18); font(19, 600); txt(s.name, lx + 26, y + 16); lx += 46 + c.measureText(s.name).width; });
      for (var g = 0; g <= 4; g++) {
        var gy = bot - (g / 4) * h;
        c.fillStyle = g ? K.line : '#CFC5BA'; c.fillRect(left, gy, plotW, g ? 1 : 2);
        font(16); txt(max > 0 ? E.formatINR(Math.round(step * g), { compact: true }) : (g ? '' : E.formatINR(0, { compact: true })), left - 12, gy + 6, K.faint, 'right');
      }
      var n = labels.length, slot = plotW / Math.max(1, n), bw = Math.max(2, Math.min(44, (slot * 0.72) / series.length));
      var every = Math.max(1, Math.ceil(n / 12));
      labels.forEach(function (lab, i) {
        var x0 = left + i * slot + (slot - bw * series.length) / 2;
        series.forEach(function (s, j) {
          var v = s.values[i] || 0, bh = vmax ? (v / vmax) * h : 0;
          if (bh > 0) rr(x0 + j * bw, bot - bh, bw - (series.length > 1 ? 2 : 0), bh, Math.min(6, bw / 3, bh / 2), s.col);
        });
        if (i % every === 0) { font(16); txt(lab, left + i * slot + slot / 2, bot + 26, K.mute, 'center'); }
      });
      y = bot + 60;
    }
    // Horizontal bars with share of total: rows = [{label, value, col}]
    function hbars(rows, total) {
      var lw = 330, vw = 260, bx = M + lw, bwMax = CW - lw - vw - 20, max = rows.reduce(function (m, r) { return Math.max(m, r.value); }, 0);
      rows.forEach(function (r) {
        room(52);
        font(20, 600); txt(clip(r.label, lw - 20), M, y + 26);
        rr(bx, y + 8, bwMax, 24, 12, K.soft);
        if (max > 0 && r.value > 0) rr(bx, y + 8, Math.max(24, bwMax * r.value / max), 24, 12, r.col || K.brand);
        font(20, 700); txt(money(r.value), M + CW - 70, y + 28, K.ink, 'right');
        font(17); txt(total ? Math.round(r.value * 100 / total) + '%' : '', M + CW, y + 28, K.mute, 'right');
        y += 50;
      });
      y += 10;
    }
    // Table: cols = [{t, w (share), al}], rows = [[...]], totals = [...]
    function table(cols, rows, totals) {
      var sum = cols.reduce(function (s, x) { return s + x.w; }, 0), xs = [], acc = M;
      cols.forEach(function (x) { xs.push(acc); acc += CW * x.w / sum; });
      var cellX = function (i) { var x = cols[i], w = CW * x.w / sum; return x.al === 'r' ? xs[i] + w - 14 : xs[i] + 14; };
      var head = function () {
        rr(M, y, CW, 46, 10, '#EFE6DB');
        font(18, 700); cols.forEach(function (x, i) { txt(x.t, cellX(i), y + 30, K.mute, x.al === 'r' ? 'right' : 'left'); });
        y += 50;
      };
      room(50 + 44); head();
      rows.forEach(function (r, ri) {
        if (y + 44 > BOTTOM) { page(); head(); }
        if (ri % 2) { c.fillStyle = '#FBF8F4'; c.fillRect(M, y, CW, 44); }
        font(19); r.forEach(function (v, i) { var w = CW * cols[i].w / sum - 28; txt(clip(v, w), cellX(i), y + 29, K.ink, cols[i].al === 'r' ? 'right' : 'left'); });
        y += 44;
      });
      if (totals) {
        room(52); c.fillStyle = K.ink; c.fillRect(M, y, CW, 2);
        font(20, 700); totals.forEach(function (v, i) { if (v !== '') txt(v, cellX(i), y + 34, K.ink, cols[i].al === 'r' ? 'right' : 'left'); });
        y += 52;
      }
      y += 18;
    }
    var dt = function (iso) { return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit', timeZone: TZ }); };
    var METHOD = { cash: 'Cash', upi: 'UPI', card: 'Card', credit: 'Credit', platform: 'Online apps', bank: 'Bank', other: 'Other' };

    // Day close: only what the owner checks at night. Bills, cash, expenses, stock expiry, attendance.
    function dayParts() {
      var x = d.dayClose, sign = function (v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + money(Math.abs(v)); };
      h2('Cash in the drawer', x.counted == null ? 'Cash was not counted when the day was closed' : (x.diff === 0 ? 'Cash matches exactly' : x.diff > 0 ? money(x.diff) + ' more than expected' : 'Short by ' + money(-x.diff)));
      table([{ t: 'Item', w: 5 }, { t: 'Amount', w: 2, al: 'r' }],
        [['Cash when you opened', money(x.openCash)], ['+ Cash from bills', money(x.cashSales)], ['+ Credit paid back in cash', money(x.repayCash)], ['− Cash expenses', money(x.cashExp)], ['Expected in the drawer', money(x.expected)], ['Cash counted', x.counted == null ? 'Not counted' : money(x.counted)]],
        ['Difference', x.counted == null ? '—' : sign(x.diff)]);
      h2('Bills', d.count ? plural(d.count, 'bill', 'bills') + ', ' + money(d.sales) + (d.voidCount ? ' · ' + d.voidCount + ' voided (' + money(d.voidTotal) + ')' : '') : '');
      if (x.bills.length) table([{ t: 'Bill no', w: 1.6 }, { t: 'Time', w: 1.4 }, { t: 'Where', w: 2.6 }, { t: 'Paid by', w: 2.2 }, { t: 'Amount', w: 1.8, al: 'r' }],
        x.bills.map(function (b) { return [b.no, b.time, b.where, b.paid, money(b.total)]; }), ['', 'Total', '', '', money(d.sales)]);
      else para('No bills today.');
      var payRows = ['upi', 'cash', 'card', 'platform', 'credit'].filter(function (m) { return d.by[m]; }).map(function (m) { return { label: METHOD[m], value: d.by[m], col: K[m] }; });
      if (d.unpaid > 0) payRows.push({ label: 'Not paid yet', value: d.unpaid, col: K.bad });
      if (payRows.length) { h2('How customers paid', 'Share of ' + money(d.sales)); hbars(payRows, d.sales); }
      var ex = d.purchases.concat(d.otherExp).sort(function (a, b) { return a.at < b.at ? -1 : 1; });
      h2('Expenses', d.spent ? money(d.spent) + ' in total' + (d.expOwed ? ', of which ' + money(d.expOwed) + ' is still to pay' : '') : '');
      if (ex.length) table([{ t: 'Time', w: 1.3 }, { t: 'Type', w: 2.2 }, { t: 'To / note', w: 3.2 }, { t: 'Status', w: 1.6 }, { t: 'Amount', w: 1.7, al: 'r' }],
        ex.map(function (e) { var ow = expOwed(e); return [tFmt.format(new Date(e.at)), e.category || 'Other', [e.supplier, e.note].filter(Boolean).join(', ') || '—', ow ? 'Owe ' + moneyC(ow) : 'Paid ' + (METHOD[e.method] || 'Other'), money(e.amountPaise)]; }),
        ['', 'Total', '', '', money(d.spent)]);
      else para('No expenses today.');
      h2('Stock expiry', 'Expired items, and items that expire in the next ' + EXP_SOON_DAYS + ' days');
      if (x.expiry.length) table([{ t: 'Item', w: 3.4 }, { t: 'Quantity', w: 1.8, al: 'r' }, { t: 'Expiry date', w: 2 }, { t: 'Status', w: 2.4 }],
        x.expiry.map(function (e) { return [e.name, e.qty, e.date, e.status]; }));
      else para('Nothing has expired, and nothing expires in the next ' + EXP_SOON_DAYS + ' days.');
      if (x.staff) {
        h2('Attendance', x.att.filter(function (a) { return a.came; }).length + ' of ' + x.att.length + ' came today');
        table([{ t: 'Name', w: 2.6 }, { t: 'Role', w: 1.4 }, { t: 'Morning', w: 1.6 }, { t: 'Afternoon', w: 1.6 }, { t: 'Day', w: 1.8, al: 'r' }],
          x.att.map(function (a) { return [a.name, a.role, a.in, a.out, a.hours]; }));
      }
      para('Made from the records on this device when the day was closed.', K.faint, 18);
    }

    // ----- Page 1: cover and the answer -----
    page();
    c.fillStyle = K.soft; c.fillRect(0, 12, W, 300);
    font(22, 700); txt(d.dayClose ? 'DAY CLOSE REPORT' : 'BUSINESS REPORT', M, 92, K.brand);
    font(54, 800); txt(clip(shopName, CW), M, 162);
    font(24); var info = [shop.address, shop.city, shop.phone ? 'Ph ' + shop.phone : '', shop.gstin ? 'GSTIN ' + shop.gstin : ''].filter(Boolean).join(' · ');
    txt(clip(info || ' ', CW), M, 206, K.mute);
    font(26, 700); txt(period, M, 262, K.ink);
    font(19); txt('Made ' + new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: TZ }) + (UI.user ? ' by ' + UI.user.name : ''), W - M, 262, K.mute, 'right');
    y = 372;
    tiles([
      { label: 'Sales', value: moneyC(d.sales), note: plural(d.count, 'bill', 'bills') + ', with GST', col: K.ink, big: true },
      { label: 'Money received', value: moneyC(d.received), note: 'Cash, UPI, card, apps', col: K.good },
      { label: 'Still to collect', value: moneyC(d.toCollect), note: 'Credit and unpaid bills', col: d.toCollect ? K.warn : K.ink },
      { label: d.left >= 0 ? 'Left after spending' : 'Spent more than sold', value: moneyC(Math.abs(d.left)), note: 'Sales minus all spending', col: d.left >= 0 ? K.good : K.bad },
      { label: 'Stock bought', value: moneyC(d.purchaseTotal), note: plural(d.purchases.length, 'purchase', 'purchases'), col: K.spend },
      { label: 'Other expenses', value: moneyC(d.spent - d.purchaseTotal - d.wages), note: 'Rent, gas, power and more', col: K.spend },
      { label: 'Salaries paid', value: moneyC(d.wages), note: plural(d.salaries.length, 'salary slip', 'salary slips'), col: K.spend },
      { label: 'Average bill', value: d.count ? moneyC(E.divRound(d.sales, d.count)) : '—', note: d.voidCount ? d.voidCount + ' voided (' + moneyC(d.voidTotal) + ')' : 'No voided bills', col: K.ink }
    ]);
    var ok = d.sales === d.received + d.by.credit + d.unpaid;
    rr(M, y, CW, 64, 14, ok ? '#E7F5EE' : '#FDECEC');
    font(20, 700); txt((ok ? '✓ Checked: ' : '✗ Does not add up: ') + 'sales ' + money(d.sales) + ' = received ' + money(d.received) + ' + credit ' + money(d.by.credit) + ' + not paid ' + money(d.unpaid), M + 22, y + 40, ok ? K.good : K.bad);
    y += 96;

    if (d.dayClose) dayParts(); else {
    // Sales and spending over time
    var monthly = d.keys.length > 62, labels = [], sv = [], ev = [];
    if (monthly) {
      var mm = {};
      d.keys.forEach(function (k2) { var m2 = k2.slice(0, 7); if (!mm[m2]) { mm[m2] = { s: 0, e: 0 }; labels.push(m2); } mm[m2].s += d.byDay[k2].sales; mm[m2].e += d.byDay[k2].spent; });
      labels.forEach(function (m2) { sv.push(mm[m2].s); ev.push(mm[m2].e); });
      labels = labels.map(function (m2) { return rpKeyDate(m2 + '-15', { month: 'short', year: '2-digit' }); });
    } else {
      d.keys.forEach(function (k2) { labels.push(rpKeyDate(k2, { day: 'numeric', month: 'short' })); sv.push(d.byDay[k2].sales); ev.push(d.byDay[k2].spent); });
    }
    h2(monthly ? 'Sales and spending each month' : 'Sales and spending each day', 'Red bars: sales. Orange bars: everything you spent (stock, expenses, salaries).');
    bars(labels, [{ name: 'Sales', col: K.brand, values: sv }, { name: 'Spent', col: K.spend, values: ev }], 340);

    // How customers paid
    h2('How customers paid', 'Share of ' + money(d.sales) + ' in sales');
    var payRows = ['upi', 'cash', 'card', 'platform', 'credit'].filter(function (m) { return d.by[m]; }).map(function (m) { return { label: METHOD[m], value: d.by[m], col: K[m] }; });
    if (d.unpaid > 0) payRows.push({ label: 'Not paid yet', value: d.unpaid, col: K.bad });
    if (payRows.length) hbars(payRows, d.sales); else para('No sales in this period.');

    // What sold
    var items = Object.keys(d.items).map(function (k2) { return d.items[k2]; }).sort(function (a, b) { return b.amount - a.amount; });
    h2('What sold', items.length ? plural(items.length, 'item', 'items') + ' sold. Amounts are before discount and GST.' : '');
    if (items.length) {
      hbars(items.slice(0, 8).map(function (it, i) { return { label: it.name, value: it.amount, col: i ? '#D9A28F' : K.brand }; }), items.reduce(function (s, it) { return s + it.amount; }, 0));
      table([{ t: '#', w: 0.6 }, { t: 'Item', w: 5 }, { t: 'Qty sold', w: 1.6, al: 'r' }, { t: 'Amount', w: 2.2, al: 'r' }],
        items.map(function (it, i) { return [String(i + 1), it.name, String(it.qty), money(it.amount)]; }),
        ['', 'Total', '', money(items.reduce(function (s, it) { return s + it.amount; }, 0))]);
    } else para('Nothing sold in this period.');

    // Purchases
    h2('Stock bought (purchases)', d.purchases.length ? money(d.purchaseTotal) + ' in ' + plural(d.purchases.length, 'purchase', 'purchases') : '');
    if (d.purchases.length) {
      var bySup = {};
      d.purchases.forEach(function (e) { var s2 = e.supplier || 'No supplier name'; bySup[s2] = (bySup[s2] || 0) + e.amountPaise; });
      var sups = Object.keys(bySup).map(function (s2) { return { label: s2, value: bySup[s2], col: K.spend }; }).sort(function (a, b) { return b.value - a.value; });
      if (sups.length > 1) hbars(sups.slice(0, 6), d.purchaseTotal);
      table([{ t: 'Date', w: 1.3 }, { t: 'Supplier', w: 2.2 }, { t: 'What', w: 3.2 }, { t: 'Paid by', w: 1.4 }, { t: 'Amount', w: 1.7, al: 'r' }],
        d.purchases.slice().sort(function (a, b) { return a.at < b.at ? -1 : 1; }).map(function (e) { return [dt(e.at), e.supplier || '—', e.note || '—', expIsUnpaid(e) ? 'To pay' : METHOD[e.method] || 'Other', money(e.amountPaise)]; }),
        ['', 'Total', '', '', money(d.purchaseTotal)]);
    } else para('No stock purchases recorded in this period.');

    // Expenses
    var cats = Object.keys(d.expByCat).map(function (k2) { return { label: k2, value: d.expByCat[k2], col: k2 === 'Purchases' ? K.spend : k2 === 'Staff wages' ? K.card : '#F59E0B' }; }).sort(function (a, b) { return b.value - a.value; });
    h2('All spending by type', d.spent ? money(d.spent) + ' in total' + (d.expOwed ? ', of which ' + money(d.expOwed) + ' is still to pay' : '') : '');
    if (cats.length) {
      hbars(cats, d.spent);
      if (d.otherExp.length) {
        h2('Expenses', 'Everything except stock bought');
        table([{ t: 'Date', w: 1.3 }, { t: 'Type', w: 2.4 }, { t: 'To / note', w: 3 }, { t: 'Status', w: 1.4 }, { t: 'Amount', w: 1.7, al: 'r' }],
          d.otherExp.slice().sort(function (a, b) { return a.at < b.at ? -1 : 1; }).map(function (e) { var ow = expOwed(e); return [dt(e.at), e.category || 'Other', [e.supplier, e.note].filter(Boolean).join(', ') || '—', ow ? 'Owe ' + moneyC(ow) : 'Paid ' + (METHOD[e.method] || ''), money(e.amountPaise)]; }),
          ['', 'Total', '', '', money(d.otherExp.reduce(function (s, e) { return s + e.amountPaise; }, 0))]);
      }
    } else para('No expenses recorded in this period.');

    // Salaries and advances
    if (d.salaries.length || d.advList.length) {
      h2('Salaries and advances', 'Money paid to staff');
      if (d.salaries.length) table([{ t: 'Paid on', w: 1.4 }, { t: 'Staff', w: 2.4 }, { t: 'For month', w: 1.8 }, { t: 'Paid by', w: 1.4 }, { t: 'Net paid', w: 1.8, al: 'r' }],
        d.salaries.map(function (s) { return [dt(s.paidAt), s.name, monthName(s.month), METHOD[s.method] || 'Other', money(s.netPaise)]; }),
        ['', 'Total', '', '', money(d.salaries.reduce(function (s, x) { return s + x.netPaise; }, 0))]);
      if (d.advList.length) table([{ t: 'Date', w: 1.4 }, { t: 'Advance to', w: 3 }, { t: 'Note', w: 3 }, { t: 'Amount', w: 1.8, al: 'r' }],
        d.advList.map(function (a) { return [dt(a.at), a.name, a.note || '—', money(a.amountPaise)]; }), ['', 'Total', '', money(d.advGiven)]);
    }

    // Money in and out
    h2('Money in and money out', 'What actually came in and went out, by how it was paid');
    var inRows = ['cash', 'upi', 'card', 'platform'].filter(function (m) { return d.by[m]; }).map(function (m) { return ['Sales paid by ' + METHOD[m], money(d.by[m])]; });
    Object.keys(d.repaidBy).forEach(function (m) { inRows.push(['Credit paid back (' + (METHOD[m] || m) + ')', money(d.repaidBy[m])]); });
    if (!inRows.length) inRows.push(['Nothing received', money(0)]);
    table([{ t: 'Money in', w: 5 }, { t: 'Amount', w: 2, al: 'r' }], inRows, ['Total in', money(d.moneyIn)]);
    var outRows = Object.keys(d.payOut).filter(function (m) { return d.payOut[m]; }).map(function (m) { return ['Paid out by ' + (METHOD[m] || m), money(d.payOut[m])]; });
    if (!outRows.length) outRows.push(['Nothing paid out', money(0)]);
    table([{ t: 'Money out (expenses, stock, salaries, advances)', w: 5 }, { t: 'Amount', w: 2, al: 'r' }], outRows, ['Total out', money(d.moneyOut)]);
    rr(M, y, CW, 70, 14, d.moneyIn - d.moneyOut >= 0 ? '#E7F5EE' : '#FDECEC'); room(90);
    font(24, 700); txt(d.moneyIn - d.moneyOut >= 0 ? 'More came in than went out' : 'More went out than came in', M + 22, y + 44, d.moneyIn - d.moneyOut >= 0 ? K.good : K.bad);
    txt(money(Math.abs(d.moneyIn - d.moneyOut)), M + CW - 22, y + 44, d.moneyIn - d.moneyOut >= 0 ? K.good : K.bad, 'right');
    y += 100;

    // GST
    h2('GST on sales', 'Collected on bills in this period. Check with your accountant before filing.');
    var gRows = [['Sales before GST (taxable value)', money(d.taxable)]];
    Object.keys(d.taxRows).sort().forEach(function (t) { gRows.push([t, money(d.taxRows[t])]); });
    var gTot = Object.keys(d.taxRows).reduce(function (s, t) { return s + d.taxRows[t]; }, 0);
    gRows.push(['Discounts given', money(d.discounts)]);
    table([{ t: 'Item', w: 5 }, { t: 'Amount', w: 2, al: 'r' }], gRows, ['Total GST collected', money(gTot)]);

    // Credit
    h2('Credit: customers who owe you now', d.owedNow.length ? money(d.owedNow.reduce(function (s, x) { return s + x.owed; }, 0)) + ' from ' + plural(d.owedNow.length, 'customer', 'customers') + ' (today, not just this period)' : '');
    if (d.owedNow.length) table([{ t: 'Customer', w: 3.4 }, { t: 'Mobile', w: 2.2 }, { t: 'Credit bills', w: 1.4, al: 'r' }, { t: 'Owes', w: 2, al: 'r' }],
      d.owedNow.map(function (x) { return [x.name || 'No name', x.phone ? fmtPhone(x.phone) : '—', String(x.sales.length), money(x.owed)]; }),
      ['Total', '', '', money(d.owedNow.reduce(function (s, x) { return s + x.owed; }, 0))]);
    else para('Nobody owes you money.');

    // Stock
    if (d.stock.length) {
      h2('Stock on hand today', 'Value at average buying price: ' + money(d.stockValue) + (d.stock.filter(function (x) { return x.low; }).length ? ' · ' + d.stock.filter(function (x) { return x.low; }).length + ' running low' : ''));
      table([{ t: 'Item', w: 4 }, { t: 'Quantity', w: 2, al: 'r' }, { t: 'Status', w: 1.6 }, { t: 'Value', w: 2, al: 'r' }],
        d.stock.slice().sort(function (a, b) { return b.value - a.value; }).map(function (x) { return [x.name, qtyText(x.qty) + ' ' + x.unit, x.low ? 'Low' : 'OK', money(x.value)]; }),
        ['Total', '', '', money(d.stockValue)]);
    }

    // Day by day
    var active = d.keys.filter(function (k2) { var b = d.byDay[k2]; return b.count || b.spent || b.got; });
    h2('Day by day', active.length ? 'Only days with sales or spending are listed' : '');
    if (active.length) table([{ t: 'Date', w: 2 }, { t: 'Bills', w: 1, al: 'r' }, { t: 'Sales', w: 2, al: 'r' }, { t: 'Received', w: 2, al: 'r' }, { t: 'Spent', w: 2, al: 'r' }, { t: 'Left', w: 2, al: 'r' }],
      active.map(function (k2) { var b = d.byDay[k2]; return [rpKeyDate(k2, { day: 'numeric', month: 'short', year: '2-digit', weekday: 'short' }), String(b.count), money(b.sales), money(b.got), money(b.spent), (b.sales - b.spent < 0 ? '−' : '') + money(Math.abs(b.sales - b.spent))]; }),
      ['Total', String(d.count), money(d.sales), money(active.reduce(function (s, k2) { return s + d.byDay[k2].got; }, 0)), money(d.spent), (d.left < 0 ? '−' : '') + money(Math.abs(d.left))]);
    else para('No activity in this period.');
    para('“Received” in the day table counts payments on that day’s bills. Credit paid back later is shown under Money in. This report is made from the records on this device.', K.faint, 18);
    }

    // Footers
    pages.forEach(function (cv, i) {
      c = cv.getContext('2d');
      c.fillStyle = K.line; c.fillRect(M, H - 86, CW, 2);
      font(18); txt('KIRO · ' + shopName + ' · ' + period, M, H - 50, K.faint);
      txt('Page ' + (i + 1) + ' of ' + pages.length, W - M, H - 50, K.faint, 'right');
    });
    return pages;
  }

  // Packs canvases into a PDF: one full-page JPEG per A4 page.
  function rpPdfBlob(pages) {
    var enc = new TextEncoder(), parts = [], len = 0, offs = [];
    var put = function (x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    var obj = function (id, chunks) { offs[id] = len; put(id + ' 0 obj\n'); chunks.forEach(put); put('\nendobj\n'); };
    var n = pages.length, last = 2 + 3 * n + 1;
    put('%PDF-1.4\n');
    obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    var kids = []; for (var i = 0; i < n; i++) kids.push((3 + 3 * i) + ' 0 R');
    obj(2, ['<< /Type /Pages /Count ' + n + ' /Kids [' + kids.join(' ') + '] >>']);
    pages.forEach(function (cv, i2) {
      var pid = 3 + 3 * i2, sid = pid + 1, iid = pid + 2;
      var b64 = cv.toDataURL('image/jpeg', 0.86).split(',')[1], bin = atob(b64), jpg = new Uint8Array(bin.length);
      for (var j = 0; j < bin.length; j++) jpg[j] = bin.charCodeAt(j);
      obj(pid, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ' + iid + ' 0 R >> >> /Contents ' + sid + ' 0 R >>']);
      var s = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
      obj(sid, ['<< /Length ' + s.length + ' >>\nstream\n' + s + '\nendstream']);
      obj(iid, ['<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n', jpg, '\nendstream']);
    });
    var title = 'KIRO business report';
    obj(last, ['<< /Title (' + title + ') /Producer (KIRO POS) >>']);
    var xref = len, x = 'xref\n0 ' + (last + 1) + '\n0000000000 65535 f \n';
    for (var k = 1; k <= last; k++) x += ('0000000000' + offs[k]).slice(-10) + ' 00000 n \n';
    put(x + 'trailer\n<< /Size ' + (last + 1) + ' /Root 1 0 R /Info ' + last + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }

  function rpSave(blob, filename, after) {
    var fallback = function () {
      try {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = filename;
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        after();
      } catch (e) { toast('This screen can’t save files.'); }
    };
    if (window.claude && typeof window.claude.use === 'function') {
      window.claude.use('downloads').then(function (dl) {
        if (!dl) return fallback();
        return dl.save({ filename: filename, data: blob }).then(after, function (err) {
          if (err && err.code === 'declined') return;
          toast('The report could not be saved here.');
        });
      }).catch(fallback);
    } else fallback();
  }
