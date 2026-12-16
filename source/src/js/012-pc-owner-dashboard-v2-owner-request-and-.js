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
  function homeDash() {
    setTop('brand');
    var tk = todayKey(), st = dayStats(tk), prev = dayStats(shiftDay(tk, -1));
    var avg = st.count ? Math.round(st.sales / st.count) : 0, prevAvg = prev.count ? Math.round(prev.sales / prev.count) : 0;
    var kotCount = 0;
    S.orders.forEach(function (o) { if (o.status !== 'void' && o.status !== 'cancelled') o.kots.forEach(function (k) { if (k.day === tk && (k.status === 'new' || k.status === 'preparing')) kotCount++; }); });
    var counts = { kitchen: kotCount, online: (S.online || []).filter(function (x) { return x.status === 'new'; }).length, menu: S.items.filter(function (i) { return i.active && !i.inStock; }).length };
    // Desktop feel (owner 15 Dec 2026, 11:45 pm: "keep them order… laptop and desktop feeling"): a left side panel with the
    // owner's own shortcuts in the owner's own order, and the cards on the right. Shortcuts are compact rows, not big phone tiles.
    var side = currentShortcuts().map(function (id) {
      var d = SHORTCUTS[id]; if (!d) return '';
      if (id === 'kitchen' && !kitchenOn()) d = { label: d.label, icon: d.icon, act: 'kitchenToggle', arg: '' };
      var n = counts[id] || 0, badge = id === 'menu' ? (n ? '<span class="kd-sdot" aria-hidden="true"></span>' : '') : (n ? '<span class="kd-scount" aria-hidden="true">' + n + '</span>' : '');
      var aria = d.label + (n ? (id === 'menu' ? ', ' + plural(n, 'dish', 'dishes') + ' sold out' : ', ' + n + ' waiting') : '');
      return '<li><button class="kd-nav" data-act="' + d.act + '"' + (d.arg ? ' data-arg="' + d.arg + '"' : '') + ' aria-label="' + esc(aria) + '"><span class="kd-nic" style="--pk:' + (HSC_COLOURS[id] || '100 116 139') + '" aria-hidden="true">' + ic(d.icon, 19, 2) + '</span><span class="kd-nl">' + esc(d.label) + '</span>' + badge + '</button></li>';
    }).join('');
    var hello = (function () { var h = shopHour(new Date()); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; })();
    var who = UI.user ? UI.user.name : (S.settings.shop.owner || '');
    var damagedNote = (UI.damaged && UI.damaged.length) ? '<div class="banner" role="status">' + UI.damaged.length + ' saved ' + (UI.damaged.length === 1 ? 'bill' : 'bills') + ' could not be read. Open Bills to remove them.</div>' : '';
    return '<div class="screen kd">' + banner() + damagedNote +
      '<div class="content kd-wrap"><div class="kd-layout">' +
      '<aside class="kd-side" aria-label="Shortcuts">' +
      (can('sell') ? '<button class="kd-new" data-act="newBill">' + ic('plus', 20, 2.4) + 'New bill</button>' : '') +
      '<p class="kd-sh">Shortcuts</p><ul class="kd-navs">' + side + '</ul>' +
      (can('home') ? '<button class="kd-link kd-edit" data-act="shortcutsEdit">' + ic('pencil', 15, 2) + 'Edit shortcuts</button>' : '') +
      '</aside><div class="kd-main">' +
      '<header class="kd-head"><div><h1 class="kd-h1" tabindex="-1">' + esc(hello + (who ? ', ' + who.split(' ')[0] : '')) + '</h1><p class="kd-date">' + esc(S.settings.shop.name) + ' · ' + esc(fmtDate(new Date().toISOString())) + '</p></div>' +
      (can('reports') ? '<button class="kd-btn" data-act="nav" data-arg="reports">' + ic('chart', 18, 2) + 'Reports</button>' : '') + '</header>' +
      '<div class="kd-kpis">' +
      dashKpi('violet', 'wallet', 'Today’s sales', dashMoney(st.sales), dashCmp(st.sales, prev.sales, 'Yesterday'), can('reports') ? 'nav' : '', 'reports') +
      dashKpi('green', 'receipt', 'Bills paid today', '<span class="kd-big">' + st.count + '</span>', '<span class="kd-sub">Average bill: <b>' + (st.count ? moneyC(avg) : '—') + '</b>' + (prevAvg ? ' · yesterday ' + moneyC(prevAvg) : '') + '</span>', can('bills') ? 'nav' : '', 'bills') +
      dashKpi('amber', 'clock', 'To collect', dashMoney(st.unpaid), '<span class="kd-sub">' + plural(st.pendingCount, 'bill printed, not paid', 'bills printed, not paid') + '</span>', can('bills') ? 'nav' : '', 'bills') +
      dashKpi('pink', 'down', 'Spent today', dashMoney(st.expTotal), '<span class="kd-sub">' + plural(st.exps.length, 'expense', 'expenses') + (st.voidCount ? ' · ' + plural(st.voidCount, 'bill cancelled', 'bills cancelled') : '') + '</span>', can('expenses') ? 'nav' : '', 'expenses') +
      '</div>' +
      '<div class="kd-row kd-r2">' + dashHours(st) + dashPay(st) + '</div>' +
      '<div class="kd-row kd-r3">' + dashTables() + dashWeek() + dashBest() + '</div>' +
      '<div class="kd-row kd-r4">' + dashRecent() + '</div>' +
      '</div></div></div></div>' + navHtml('home');
  }
