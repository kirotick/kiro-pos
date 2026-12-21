  // ---------- home ----------
  // Computers used the same Home as iPad from 8 Dec 2026. On 15 Dec 2026 (11:40 pm) the owner asked for a card dashboard
  // on laptops and desktops (references: card dashboards with big money figures, a bar chart, a donut and a status grid).
  // Only on a wide screen with a mouse or trackpad; phones and iPads keep the classic Home.
  // Every figure comes from dayStats() and the saved bills, so it matches Reports and Day close to the paisa.
  var DASH_MQ = window.matchMedia ? window.matchMedia('(min-width: 1100px) and (hover: hover) and (pointer: fine)') : { matches: false };
  if (DASH_MQ.addEventListener) DASH_MQ.addEventListener('change', function () { if (S.settings && UI.screen === 'home') render(); });
  function dashOn() { return !!DASH_MQ.matches && can('home'); }
  SCREENS.home = function () { return dashOn() ? homeDash() : homeClassic(); };
  // Live Tables, Delivery and History cards were taken off More at the owner's request.
  function moreLive() { return ''; }

  // Whole rupees big, paise small and faded: "₹5,567.00" -> ["₹5,567", ".00"].
  function dashMoney(p) {
    var s = money(p), i = s.lastIndexOf('.');
    return i > 0 ? '<span class="kd-big">' + esc(s.slice(0, i)) + '<span class="kd-ps">' + esc(s.slice(i)) + '</span></span>' : '<span class="kd-big">' + esc(s) + '</span>';
  }
  function dashCmp(now, before, label) {
    if (!before) return '<span class="kd-sub">' + esc(label) + ': <b>' + (before === 0 ? '—' : moneyC(before)) + '</b></span>';
    var pct = Math.round((now - before) * 100 / before);
    var cls = pct > 0 ? 'up' : pct < 0 ? 'down' : '';
    return '<span class="kd-sub">' + esc(label) + ': <b>' + moneyC(before) + '</b>' + (pct ? ' <span class="kd-pct ' + cls + '">' + ic(pct > 0 ? 'up' : 'down', 13, 2.4) + Math.abs(pct) + '%</span>' : '') + '</span>';
  }
  function dashKpi(tone, icon, label, valueHtml, subHtml, act, arg) {
    var open = act ? '<button class="kd-card kd-kpi" data-act="' + act + '"' + (arg ? ' data-arg="' + arg + '"' : '') + '>' : '<div class="kd-card kd-kpi">';
    return open + '<span class="kd-kh"><span class="kd-label">' + esc(label) + '</span><span class="kd-ico kd-' + tone + '" aria-hidden="true">' + ic(icon, 22, 2) + '</span></span>' +
      valueHtml + '<span class="kd-foot">' + subHtml + '</span>' + (act ? '</button>' : '</div>');
  }
  // Sales by hour for today: paid bills by the hour they were paid (same rule as dayStats).
  // The shop's time zone can change with its country, so the formatter is made again when it does.
  var HOUR_FMT = null, HOUR_TZ = '';
  function shopHour(d) {
    if (!HOUR_FMT || HOUR_TZ !== TZ) { HOUR_TZ = TZ; HOUR_FMT = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }); }
    return (+HOUR_FMT.format(d)) % 24;
  }
  function dashHours(st) {
    var by = {}, max = 0, nowH = shopHour(new Date()), first = 8, last = 23;
    st.bills.forEach(function (o) {
      var h = shopHour(new Date(o.paidAt || o.billedAt));
      by[h] = (by[h] || 0) + o.snapshot.total;
      if (h < first) first = h;
    });
    var hours = [];
    for (var h = first; h <= last; h++) { hours.push(h); if ((by[h] || 0) > max) max = by[h]; }
    var top = max ? Math.pow(10, Math.floor(Math.log10(max))) : 100000;
    var scale = Math.ceil(max / top) * top || 100000;
    var peak = -1; hours.forEach(function (x) { if (max && by[x] === max && peak < 0) peak = x; });
    var lab = function (x) { return (x % 12 || 12) + (x < 12 ? 'am' : 'pm'); };
    var grid = [1, .75, .5, .25, 0].map(function (f) { return '<span class="kd-gl"><i>' + (f ? moneyC(Math.round(scale * f)) : '0') + '</i></span>'; }).join('');
    var bars = hours.map(function (x) {
      var v = by[x] || 0, pct = Math.max(v ? 3 : 0, Math.round(v * 100 / scale));
      var cls = x === nowH ? ' now' : '', tip = x === peak ? '<span class="kd-tip">' + moneyC(v) + '</span>' : '';
      return '<li class="kd-bar' + cls + '"><span class="kd-col" style="height:' + pct + '%">' + tip + '</span><span class="kd-x">' + (x % 2 === 0 || x === nowH ? lab(x) : '') + '</span>' +
        '<span class="sr">' + lab(x) + ': ' + money(v) + '</span></li>';
    }).join('');
    return '<section class="kd-card kd-hours" aria-labelledby="kd-h-t"><div class="kd-ch"><h2 id="kd-h-t" class="kd-title">Sales by hour</h2><span class="kd-legend"><i class="now"></i>This hour<i class="past"></i>Other hours</span></div>' +
      dashMoney(st.sales) + '<div class="kd-chart"><div class="kd-grid" aria-hidden="true">' + grid + '</div><ol class="kd-bars">' + bars + '</ol></div>' +
      (max ? '' : '<p class="kd-empty">No paid bills yet today. The bars fill in as bills are paid.</p>') + '</section>';
  }
  // How customers paid today: a ring with one arc per payment kind.
  function dashPay(st) {
    var parts = [['upi', 'UPI', 'var(--kd-violet)'], ['cash', 'Cash', 'var(--kd-green)'], ['card', 'Card', 'var(--kd-blue)'], ['credit', 'Credit (udhar)', 'var(--kd-amber)'], ['platform', 'Online platform', 'var(--kd-pink)']];
    var total = parts.reduce(function (s, p) { return s + (st.by[p[0]] || 0); }, 0);
    var r = 54, c = 2 * Math.PI * r, off = 0, arcs = '';
    parts.forEach(function (p) {
      var v = st.by[p[0]] || 0; if (!v || !total) return;
      var len = c * v / total, gap = Math.min(4, len / 3);
      arcs += '<circle r="' + r + '" cx="70" cy="70" fill="none" stroke="' + p[2] + '" stroke-width="18" stroke-linecap="round" stroke-dasharray="' + (len - gap).toFixed(2) + ' ' + (c - len + gap).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '"/>';
      off += len;
    });
    var top = parts.slice().sort(function (a, b) { return (st.by[b[0]] || 0) - (st.by[a[0]] || 0); })[0];
    var share = total ? Math.round((st.by[top[0]] || 0) * 100 / total) : 0;
    var legend = parts.filter(function (p) { return st.by[p[0]] || p[0] === 'upi' || p[0] === 'cash' || p[0] === 'card'; }).map(function (p) {
      return '<li><i style="background:' + p[2] + '"></i><span>' + esc(p[1]) + '</span><b>' + moneyC(st.by[p[0]] || 0) + '</b></li>';
    }).join('');
    return '<section class="kd-card kd-pay" aria-labelledby="kd-p-t"><h2 id="kd-p-t" class="kd-title">How customers paid</h2>' +
      '<div class="kd-ring"><svg viewBox="0 0 140 140" role="img" aria-label="' + (total ? esc(top[1]) + ' ' + share + '% of today’s payments' : 'No payments yet today') + '"><circle r="' + r + '" cx="70" cy="70" fill="none" stroke="var(--kd-track)" stroke-width="18"/><g transform="rotate(-90 70 70)">' + arcs + '</g></svg>' +
      '<span class="kd-rc"><b>' + (total ? share + '%' : '—') + '</b><span>' + (total ? esc(top[1]) : 'No payments yet') + '</span></span></div>' +
      '<ul class="kd-leg">' + legend + '</ul></section>';
  }
  // Tables right now: free, eating, bill printed and waiting to be paid.
  function dashTables() {
    if (!S.tables.length) return '<section class="kd-card kd-tables"><div class="kd-ch"><h2 class="kd-title">Tables</h2></div><p class="kd-empty">No tables yet. Add them in Settings, Shop, Tables and areas.</p></section>';
    var eat = 0, bill = 0;
    var tiles = S.tables.slice(0, 60).map(function (t) {
      var o = tableOrder(t.id), st = !o ? 'free' : o.status === 'billed' ? 'bill' : 'eat';
      if (st === 'eat') eat++; if (st === 'bill') bill++;
      var what = st === 'free' ? 'free' : st === 'bill' ? 'bill printed, not paid, ' + moneyC((o.snapshot || billOf(o)).total) : 'eating, ' + moneyC(billOf(o).total) + ' so far';
      return '<li><button class="kd-tb ' + st + '" data-act="tableTap" data-arg="' + t.id + '" aria-label="Table ' + esc(t.name) + ', ' + what + '">' + esc(t.name) + '</button></li>';
    }).join('');
    var free = S.tables.length - eat - bill;
    return '<section class="kd-card kd-tables" aria-labelledby="kd-t-t"><div class="kd-ch"><h2 id="kd-t-t" class="kd-title">Tables right now</h2><button class="kd-link" data-act="nav" data-arg="tables">Open Tables</button></div>' +
      '<ul class="kd-tgrid">' + tiles + '</ul>' +
      '<ul class="kd-tkey"><li><i class="eat"></i>Eating <b>' + eat + '</b></li><li><i class="bill"></i>Bill printed <b>' + bill + '</b></li><li><i class="free"></i>Free <b>' + free + '</b></li></ul></section>';
  }
  function dashRecent() {
    var list = S.orders.filter(function (o) { return o.invoiceNo && inBranch(o); }).sort(function (a, b) { return (a.billedAt || '') < (b.billedAt || '') ? 1 : -1; }).slice(0, 8);
    var rows = list.map(function (o) {
      var b = o.snapshot || billOf(o), pays = (o.payments || []).map(function (p) { return PAY_LABEL[p.method] || p.method; }).join(' + ') || '—';
      return '<tr data-act="billDetail" data-arg="' + o.id + '"><td><button class="kd-link" data-act="billDetail" data-arg="' + o.id + '">' + esc(o.invoiceNo) + '</button></td><td>' + esc(whereOf(o)) + '</td><td>' + fmtTime(o.billedAt || o.createdAt) + '</td><td class="kd-items">' + esc(o.lines.filter(function (l) { return !l.cancelled; }).map(function (l) { return l.qty + ' × ' + lineTitle(l); }).join(', ')) + '</td><td class="tnum">' + moneyC(b.total) + '</td><td>' + esc(pays) + '</td><td>' + statusTag(o) + '</td></tr>';
    }).join('');
    return '<section class="kd-card kd-recent" aria-labelledby="kd-r-t"><div class="kd-ch"><h2 id="kd-r-t" class="kd-title">Recent bills</h2>' + (can('bills') ? '<button class="kd-link" data-act="nav" data-arg="bills">See all bills</button>' : '') + '</div>' +
      (rows ? '<div class="kd-tw"><table class="kd-table"><thead><tr><th scope="col">Bill</th><th scope="col">Where</th><th scope="col">Time</th><th scope="col">Items</th><th scope="col" class="tnum">Total</th><th scope="col">Paid by</th><th scope="col">Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<p class="kd-empty">No bills yet. Tap New bill to make the first one.</p>') + '</section>';
  }
  function dashBest() {
    var tk = todayKey(), sold = {};
    S.orders.forEach(function (o) {
      if ((o.status !== 'billed' && o.status !== 'paid') || !o.billedAt || dayKeyOf(o.billedAt) !== tk || !inBranch(o)) return;
      o.lines.forEach(function (l) { var k = lineTitle(l); sold[k] = (sold[k] || 0) + l.qty; });
    });
    var top = Object.keys(sold).map(function (k) { return [k, sold[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5);
    var max = top.length ? top[0][1] : 1;
    var tones = ['violet', 'green', 'blue', 'amber', 'pink'];
    var rows = top.map(function (t, i) {
      return '<li><span class="kd-bn">' + esc(t[0]) + '</span><span class="kd-bt"><span class="kd-bf kd-' + tones[i] + '" style="width:' + Math.max(6, Math.round(t[1] * 100 / max)) + '%"></span></span><b class="tnum">' + (Math.round(t[1] * 100) / 100) + '</b></li>';
    }).join('');
    return '<section class="kd-card kd-best" aria-labelledby="kd-b-t"><h2 id="kd-b-t" class="kd-title">Best sellers today</h2>' + (rows ? '<ol class="kd-blist">' + rows + '</ol>' : '<p class="kd-empty">No dishes sold yet today.</p>') + '</section>';
  }
  function dashWeek() {
    var tk = todayKey(), days = [], max = 0;
    for (var i = 6; i >= 0; i--) { var k = shiftDay(tk, -i), s = dayStats(k).sales; days.push([k, s]); if (s > max) max = s; }
    var total = days.reduce(function (s, d) { return s + d[1]; }, 0);
    var w = 300, h = 90, step = w / 6;
    var pts = days.map(function (d, i) { return [Math.round(i * step), Math.round(h - (max ? d[1] * (h - 10) / max : 0) - 4)]; });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
    var area = line + ' L' + w + ' ' + h + ' L0 ' + h + ' Z';
    var dots = pts.map(function (p, i) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i === 6 ? 6 : 4) + '" class="' + (i === 6 ? 'today' : '') + '"/>'; }).join('');
    var lab = days.map(function (d) { return '<span>' + esc(wFmt.format(new Date(d[0] + 'T12:00:00')).slice(0, 3)) + '</span>'; }).join('');
    return '<section class="kd-card kd-week kd-grad" aria-labelledby="kd-w-t"><h2 id="kd-w-t" class="kd-title">Last 7 days</h2>' + dashMoney(total) +
      '<svg class="kd-spark" viewBox="-8 -8 316 106" preserveAspectRatio="none" role="img" aria-label="Sales on each of the last 7 days: ' + esc(days.map(function (d) { return money(d[1]); }).join(', ')) + '"><path class="a" d="' + area + '"/><path class="l" d="' + line + '"/>' + dots + '</svg>' +
      '<div class="kd-days" aria-hidden="true">' + lab + '</div></section>';
  }
  // ===== Dashboard v3 (owner 16 Dec 2026, 9:06 am, reference picture of a finance dashboard): an icon rail on the left,
  // a balance card with two big buttons and money-in mini cards, a 2 × 2 grid of figures (one in KIRO red),
  // a stacked bar chart (paid and not-yet-paid by hour), table use as a progress bar, and a searchable bill table.
  // Our own layout, words and colours (KIRO red); every figure from dayStats() and the saved bills.
  function dashChip(now, before) {
    if (!before) return '';
    var pct = Math.round((now - before) * 100 / before);
    return '<span class="kd-chip ' + (pct >= 0 ? 'up' : 'down') + '">' + ic(pct >= 0 ? 'up' : 'down', 12, 2.6) + Math.abs(pct) + '%</span>';
  }
  function dashBalance(st, prev) {
    var parts = [['cash', 'Cash', 'cash'], ['upi', isIN() ? 'UPI' : 'Online', 'qr'], ['card', 'Card', 'card']];
    var total = parts.reduce(function (s, p) { return s + (st.by[p[0]] || 0); }, 0);
    var minis = parts.map(function (p) {
      var v = st.by[p[0]] || 0, share = total ? Math.round(v * 100 / total) : 0;
      return '<li class="kd-mini"><span class="kd-mh"><span class="kd-mic" aria-hidden="true">' + ic(p[2], 15, 2) + '</span>' + esc(p[1]) + '</span><b class="tnum">' + moneyC(v) + '</b><span class="kd-ms">' + share + '% of today</span></li>';
    }).join('');
    var week = 0; for (var i = 0; i < 7; i++) week += dayStats(shiftDay(todayKey(), -i)).sales;
    return '<section class="kd-card kd-bal" aria-labelledby="kd-bal-t"><div class="kd-ch"><h2 id="kd-bal-t" class="kd-label">Today’s sales</h2><span class="kd-pill">' + esc(E.currency().code || 'INR') + '</span></div>' +
      '<span class="kd-big kd-xl tnum">' + esc(money(st.sales)) + '</span>' +
      '<span class="kd-vs">' + (prev.sales ? dashChip(st.sales, prev.sales) + 'than yesterday · ' : '') + 'Last 7 days: <b>' + moneyC(week) + '</b></span>' +
      '<div class="kd-acts">' + (can('sell') ? '<button class="kd-act dark" data-act="newBill">' + ic('plus', 18, 2.4) + 'New bill</button>' : '') +
      (can('reports') ? '<button class="kd-act" data-act="goto" data-arg="closeday">' + ic('moon', 18, 2) + 'Close day</button>' : '') + '</div>' +
      '<div class="kd-wallets"><p class="kd-wh">Money in <span>· ' + plural(st.count, 'paid bill', 'paid bills') + '</span></p><ul class="kd-minis">' + minis + '</ul></div></section>';
  }
  function dashStats(st, prev) {
    var avg = st.count ? Math.round(st.sales / st.count) : 0, pavg = prev.count ? Math.round(prev.sales / prev.count) : 0;
    var tile = function (cls, icon, label, value, chip, act, arg) {
      var tag = act ? 'button' : 'div';
      return '<' + tag + ' class="kd-stat' + cls + '"' + (act ? ' data-act="' + act + '" data-arg="' + arg + '"' : '') + '><span class="kd-sh2"><span>' + esc(label) + '</span><span class="kd-sic" aria-hidden="true">' + ic(icon, 17, 2) + '</span></span>' +
        '<b class="kd-sv tnum">' + value + '</b><span class="kd-sf">' + chip + '</span></' + tag + '>';
    };
    return '<section class="kd-stats" aria-label="Today in numbers">' +
      tile(' hot', 'receipt', 'Bills paid', String(st.count), billsGoal() ? '<span class="kd-chip">' + Math.min(999, Math.round(st.count * 100 / billsGoal())) + '%</span>of ' + billsGoal() + ' a day target' : dashChip(st.count, prev.count) + (prev.count ? 'than yesterday' : 'Today'), can('bills') ? 'nav' : '', 'bills') +
      tile('', 'clock', 'To collect', esc(moneyC(st.unpaid)), '<span class="kd-chip warn">' + st.pendingCount + '</span>' + (st.pendingCount === 1 ? 'bill not paid' : 'bills not paid'), can('bills') ? 'nav' : '', 'bills') +
      tile('', 'wallet', 'Average bill', esc(st.count ? moneyC(avg) : '—'), dashChip(avg, pavg) + (pavg ? 'than yesterday' : 'Per paid bill'), '', '') +
      tile('', 'down', 'Spent today', esc(moneyC(st.expTotal)), '<span class="kd-chip">' + st.exps.length + '</span>' + (st.exps.length === 1 ? 'expense' : 'expenses'), can('expenses') ? 'nav' : '', 'expenses') +
      '</section>';
  }
  // Paid (dark) and printed-but-not-paid (red stripes) per hour, stacked.
  function dashStack(st) {
    var paid = {}, open = {}, max = 0, nowH = shopHour(new Date()), first = 8, last = 23, tk = todayKey();
    st.bills.forEach(function (o) { var h = shopHour(new Date(o.paidAt || o.billedAt)); paid[h] = (paid[h] || 0) + o.snapshot.total; if (h < first) first = h; });
    S.orders.forEach(function (o) {
      if (o.status !== 'billed' || !o.billedAt || dayKeyOf(o.billedAt) !== tk || !inBranch(o)) return;
      var h = shopHour(new Date(o.billedAt)); open[h] = (open[h] || 0) + (o.snapshot || billOf(o)).total; if (h < first) first = h;
    });
    var hours = []; for (var h = first; h <= last; h++) { hours.push(h); max = Math.max(max, (paid[h] || 0) + (open[h] || 0)); }
    var top = max ? Math.pow(10, Math.floor(Math.log10(max))) : 100000, scale = Math.ceil(max / top) * top || 100000;
    var lab = function (x) { return (x % 12 || 12) + (x < 12 ? 'a' : 'p'); };
    var grid = [1, .75, .5, .25, 0].map(function (f) { return '<span class="kd-gl"><i>' + (f ? moneyC(Math.round(scale * f)) : '0') + '</i></span>'; }).join('');
    var bars = hours.map(function (x) {
      var p = paid[x] || 0, u = open[x] || 0;
      return '<li class="kd-sb' + (x === nowH ? ' now' : '') + '"><span class="kd-stk"><span class="kd-u" style="height:' + (u ? Math.max(3, u * 100 / scale) : 0) + '%"></span><span class="kd-p" style="height:' + (p ? Math.max(3, p * 100 / scale) : 0) + '%"></span></span>' +
        '<span class="kd-x">' + (x % 2 === 0 ? lab(x) : '') + '</span><span class="sr">' + lab(x) + ': paid ' + money(p) + ', not paid ' + money(u) + '</span></li>';
    }).join('');
    return '<section class="kd-card kd-hours2" aria-labelledby="kd-h2-t"><h2 id="kd-h2-t" class="kd-title kd-t2">Sales by hour</h2><p class="kd-cap">Bills of today, paid and not paid yet</p>' +
      '<div class="kd-inner"><div class="kd-ch"><span class="kd-it">Today</span><span class="kd-legend"><i class="p"></i>Paid<i class="u"></i>Not paid</span></div>' +
      '<div class="kd-chart2"><div class="kd-grid" aria-hidden="true">' + grid + '</div><ol class="kd-sbars">' + bars + '</ol></div></div></section>';
  }
  function dashBusy() {
    var n = S.tables.length, eat = 0, bill = 0;
    var tiles = S.tables.slice(0, 40).map(function (t) {
      var o = tableOrder(t.id), stt = !o ? 'free' : o.status === 'billed' ? 'bill' : 'eat';
      if (stt === 'eat') eat++; if (stt === 'bill') bill++;
      var what = stt === 'free' ? 'free' : stt === 'bill' ? 'bill printed, not paid' : 'eating';
      return '<li><button class="kd-tb ' + stt + '" data-act="tableTap" data-arg="' + t.id + '" aria-label="Table ' + esc(t.name) + ', ' + what + '">' + esc(t.name) + '</button></li>';
    }).join('');
    var busy = eat + bill, pct = n ? Math.round(busy * 100 / n) : 0;
    return '<section class="kd-card kd-busy" aria-labelledby="kd-busy-t"><div class="kd-ch"><h2 id="kd-busy-t" class="kd-title">Tables in use</h2><button class="kd-link" data-act="nav" data-arg="tables">Open Tables</button></div>' +
      (n ? '<div class="kd-prog" role="img" aria-label="' + busy + ' of ' + n + ' tables in use"><span style="width:' + pct + '%"></span></div>' +
        '<div class="kd-pl"><span><b>' + busy + '</b> in use</span><span>out of <b>' + n + '</b></span></div>' +
        '<ul class="kd-tgrid">' + tiles + '</ul><ul class="kd-tkey"><li><i class="eat"></i>Eating <b>' + eat + '</b></li><li><i class="bill"></i>Bill printed <b>' + bill + '</b></li><li><i class="free"></i>Free <b>' + (n - busy) + '</b></li></ul>'
        : '<p class="kd-empty">No tables yet. Add them in Settings, Shop, Tables and areas.</p>') + '</section>';
  }
  var KD_FILTERS = [['all', 'All bills'], ['paid', 'Paid'], ['billed', 'Not paid'], ['void', 'Cancelled']];
  function dashBills() {
    var q = (UI.kdQ || '').trim().toLowerCase(), f = UI.kdF || 'all';
    var list = S.orders.filter(function (o) { return o.invoiceNo && inBranch(o); }).sort(function (a, b) { return (a.billedAt || '') < (b.billedAt || '') ? 1 : -1; });
    if (f !== 'all') list = list.filter(function (o) { return f === 'void' ? (o.status === 'void' || o.status === 'cancelled') : o.status === f; });
    if (q) list = list.filter(function (o) { return (o.invoiceNo + ' ' + whereOf(o) + ' ' + o.lines.map(lineTitle).join(' ')).toLowerCase().indexOf(q) >= 0; });
    list = list.slice(0, 8);
    var rows = list.map(function (o) {
      var b = o.snapshot || billOf(o), pays = (o.payments || []).map(function (p) { return PAY_LABEL[p.method] || p.method; }).join(' + ') || '—';
      var stCls = o.status === 'paid' ? 'ok' : o.status === 'billed' ? 'wait' : 'void', stTxt = o.status === 'paid' ? 'Paid' : o.status === 'billed' ? 'Not paid' : 'Cancelled';
      return '<tr><td><b>' + esc(o.invoiceNo) + '</b></td><td>' + esc(whereOf(o)) + '</td><td class="kd-items">' + esc(o.lines.filter(function (l) { return !l.cancelled; }).map(function (l) { return l.qty + ' × ' + lineTitle(l); }).join(', ')) + '</td>' +
        '<td class="tnum">' + moneyC(b.total) + '</td><td>' + esc(pays) + '</td><td><span class="kd-st ' + stCls + '"><i></i>' + stTxt + '</span></td><td>' + fmtTime(o.billedAt || o.createdAt) + '</td>' +
        '<td><button class="kd-more" data-act="billDetail" data-arg="' + o.id + '" aria-label="Open bill ' + esc(o.invoiceNo) + '">' + ic('dots', 18, 2) + '</button></td></tr>';
    }).join('');
    var opts = KD_FILTERS.map(function (x) { return '<option value="' + x[0] + '"' + (f === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('');
    return '<section class="kd-card kd-bills" aria-labelledby="kd-bl-t"><div class="kd-ch"><h2 id="kd-bl-t" class="kd-title kd-t2">Recent bills</h2>' +
      '<div class="kd-tools"><label class="kd-search">' + ic('search', 17, 2) + '<span class="sr">Search bills</span><input id="kd-q" type="search" data-in="kdQ" placeholder="Search bill, table or dish" value="' + esc(UI.kdQ || '') + '" autocomplete="off"></label>' +
      '<label class="kd-filter"><span class="sr">Show</span><select id="kd-f" data-in="kdF">' + opts + '</select>' + ic('funnel', 16, 2) + '</label></div></div>' +
      (rows ? '<div class="kd-tw"><table class="kd-table"><thead><tr><th scope="col">Bill</th><th scope="col">Where</th><th scope="col">Items</th><th scope="col" class="tnum">Total</th><th scope="col">Paid by</th><th scope="col">Status</th><th scope="col">Time</th><th scope="col"><span class="sr">Open</span></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<p class="kd-empty">' + (q || f !== 'all' ? 'No bills match. Clear the search or pick All bills.' : 'No bills yet. Click New bill to make the first one.') + '</p>') + '</section>';
  }
  // Icon rail: light and dark, the owner's shortcuts in the owner's order (name on hover and for screen readers), Settings.
  function dashRail(counts) {
    var th = (S.settings && S.settings.theme) || '';
    var dark = th === 'dark' || ((!th || th === 'auto') && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    var items = currentShortcuts().map(function (id) {
      var d = SHORTCUTS[id]; if (!d) return '';
      if (id === 'kitchen' && !kitchenOn()) d = { label: d.label, icon: d.icon, act: 'kitchenToggle', arg: '' };
      var n = counts[id] || 0;
      return '<li><button class="kd-nav" data-act="' + d.act + '"' + (d.arg ? ' data-arg="' + d.arg + '"' : '') + ' data-tip="' + esc(d.label) + '" aria-label="' + esc(d.label + (n ? (id === 'menu' ? ', ' + n + ' sold out' : ', ' + n + ' waiting') : '')) + '">' +
        ic(d.icon, 20, 2) + '<span class="kd-nl sr">' + esc(d.label) + '</span>' + (n ? '<span class="kd-rdot" aria-hidden="true"></span>' : '') + '</button></li>';
    }).join('');
    // Owner 16 Dec 2026, 10:15 am: light and dark move to the bottom, beside Edit and Settings; the bottom group always fits the window.
    return '<aside class="kd-rail" aria-label="Shortcuts">' +
      '<ul class="kd-rg kd-navs">' + items + '</ul>' +
      '<div class="kd-rg kd-rbot">' +
      '<button class="kd-nav' + (dark ? '' : ' on') + '" data-act="theme" data-arg="light" data-tip="Light" aria-label="Light colours" aria-pressed="' + !dark + '">' + ic('sun', 20, 2) + '</button>' +
      '<button class="kd-nav' + (dark ? ' on' : '') + '" data-act="theme" data-arg="dark" data-tip="Dark" aria-label="Dark colours" aria-pressed="' + dark + '">' + ic('moon', 20, 2) + '</button>' +
      '<span class="kd-rsep" aria-hidden="true"></span>' +
      (can('home') ? '<button class="kd-nav" data-act="shortcutsEdit" data-tip="Edit shortcuts" aria-label="Edit shortcuts">' + ic('pencil', 19, 2) + '</button>' : '') +
      '<button class="kd-nav" data-act="nav" data-arg="msettings" data-tip="Settings" aria-label="Settings">' + ic('gear', 20, 2) + '</button></div></aside>';
  }
  // Fit the icon rail to the real window (owner screenshot 16 Dec 2026, 10:18 am: on a bigger text size the bottom buttons
  // ran under the window edge). Measured, not guessed: the top bar's real height and the page zoom are read each time.
  function kdFitRail() {
    var rail = document.querySelector('.kd-shell > .kd-rail'); if (!rail) return;
    var bar = document.querySelector('#app > .deskbar');
    var zz = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
    var top = (bar ? bar.offsetHeight : 72) + 16, h = Math.floor(window.innerHeight / zz) - top - 16;
    rail.classList.remove('tight');
    var need = function () { return [].reduce.call(rail.children, function (s, el) { return s + el.scrollHeight; }, 0) + 12 * (rail.children.length - 1); };
    if (need() > h) rail.classList.add('tight');
    document.body.style.setProperty('--kd-rtop', top + 'px');
    document.body.style.setProperty('--kd-rh', Math.max(h, need()) + 'px');
  }
  window.addEventListener('resize', function () { if (document.body.classList.contains('kdshell')) kdFitRail(); });
  function dashCounts() {
    var tk = todayKey(), kotCount = 0;
    S.orders.forEach(function (o) { if (o.status !== 'void' && o.status !== 'cancelled') (o.kots || []).forEach(function (k) { if (k.day === tk && (k.status === 'new' || k.status === 'preparing')) kotCount++; }); });
    return { kitchen: kotCount, online: (S.online || []).filter(function (x) { return x.status === 'new'; }).length, menu: S.items.filter(function (i) { return i.active && !i.inStock; }).length };
  }
  function homeDash() {
    setTop('brand');
    var tk = todayKey(), st = dayStats(tk), prev = dayStats(shiftDay(tk, -1));
    var kotCount = 0;
    S.orders.forEach(function (o) { if (o.status !== 'void' && o.status !== 'cancelled') o.kots.forEach(function (k) { if (k.day === tk && (k.status === 'new' || k.status === 'preparing')) kotCount++; }); });
    var counts = { kitchen: kotCount, online: (S.online || []).filter(function (x) { return x.status === 'new'; }).length, menu: S.items.filter(function (i) { return i.active && !i.inStock; }).length };
    var hello = (function () { var h = shopHour(new Date()); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; })();
    var who = UI.user ? UI.user.name : (S.settings.shop.owner || '');
    var damagedNote = (UI.damaged && UI.damaged.length) ? '<div class="banner" role="status">' + UI.damaged.length + ' saved ' + (UI.damaged.length === 1 ? 'bill' : 'bills') + ' could not be read. Open Bills to remove them.</div>' : '';
    return '<div class="screen kd kd3">' + banner() + damagedNote +
      '<div class="content kd-wrap"><div class="kd-layout kd-norail"><div class="kd-main">' +
      '<header class="kd-head"><h1 class="kd-h1" tabindex="-1">' + esc(hello + (who ? ', ' + who.split(' ')[0] : '')) + '</h1>' +
      '<p class="kd-date">Here is how today is going at ' + esc(S.settings.shop.name) + ', ' + esc(fmtDate(new Date().toISOString())) + '.</p></header>' +
      '<div class="kd-g">' +
      '<div class="kd-c4">' + dashBalance(st, prev) + '</div>' +
      '<div class="kd-c4">' + dashStats(st, prev) + '</div>' +
      '<div class="kd-c4">' + dashStack(st) + '</div>' +
      '<div class="kd-c4 kd-stackc">' + dashBusy() + dashBest() + '</div>' +
      '<div class="kd-c8">' + dashBills() + '</div>' +
      '</div></div></div></div></div>' + navHtml('home');
  }
