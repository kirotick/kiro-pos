  // ---------- Computer dashboard as workspaces, in the ERPNext style (owner request 17 Dec 2026, "PC and laptop mode") ----------
  // Same idea as ERPNext's desk: a list of workspaces on the left (Home, Selling, Stock, Accounting, People, Setup),
  // and each workspace shows number cards, a chart, shortcut tiles with live counts, and cards of links to every screen.
  // Only on computers (wide screen with a mouse, see dashOn); phones and iPads keep the classic Home.
  // Every number comes from dayStats(), the saved bills, menu, staff and attendance — the same figures as Reports and
  // Day close. A link or shortcut shows only when this person's role allows it (can()).
  var WS = [
    ['home', 'Home', 'home'],
    ['selling', 'Selling', 'receipt'],
    ['stock', 'Stock', 'box'],
    ['accounting', 'Accounting', 'chart'],
    ['people', 'People', 'users'],
    ['setup', 'Setup', 'gear']
  ];
  ACT.wsGo = function (el) {
    UI.ws = el.getAttribute('data-arg') || 'home';
    if (UI.sheet) closeSheet(true);
    if (UI.screen !== 'home') go('home'); else render();
    var h = document.querySelector('.erp-h1'); if (h) h.focus();
  };

  function wsTrend(now, before) {
    if (!before) return '<span class="erp-tr">' + (now ? 'Today' : 'No sales yesterday') + '</span>';
    var pct = Math.round((now - before) * 100 / before);
    if (!pct) return '<span class="erp-tr">Same as yesterday</span>';
    return '<span class="erp-tr ' + (pct > 0 ? 'up' : 'down') + '">' + ic(pct > 0 ? 'up' : 'down', 12, 2.6) + Math.abs(pct) + '% than yesterday</span>';
  }
  function wsNum(label, value, foot, act, arg, tone) {
    var tag = act ? 'button' : 'div', at = act ? ' data-act="' + act + '"' + (arg ? ' data-arg="' + arg + '"' : '') : '';
    return '<' + tag + ' class="erp-num' + (tone ? ' ' + tone : '') + '"' + at + '><span class="erp-nl">' + esc(label) + '</span><b class="erp-nv tnum">' + value + '</b>' + (foot || '') + '</' + tag + '>';
  }
  // Shortcut tile: picture, name, and a live count when something is waiting.
  function wsTile(label, icon, act, arg, count, countWord) {
    return '<button class="erp-sc" data-act="' + act + '"' + (arg ? ' data-arg="' + arg + '"' : '') + ' aria-label="' + esc(label + (count ? ', ' + count + ' ' + countWord : '')) + '">' +
      '<span class="erp-scic" aria-hidden="true">' + ic(icon, 20, 2) + '</span><span class="erp-scn">' + esc(label) + '</span>' +
      (count ? '<span class="erp-cnt" aria-hidden="true">' + count + '</span>' : '') + '</button>';
  }
  // A card of links, like ERPNext's "Reports & Masters": a heading and the screens under it.
  function wsLinks(title, links) {
    var li = links.filter(function (l) { return !l[3] || can(l[3]); }).map(function (l) {
      return '<li><button class="erp-ln" data-act="' + (l[2] === 'newBill' ? 'newBill' : 'goto') + '" data-arg="' + l[2] + '">' + esc(l[0]) + (l[1] ? '<span class="erp-lt">' + esc(l[1]) + '</span>' : '') + ic('chevron', 14, 2.4) + '</button></li>';
    }).join('');
    return li ? '<section class="erp-card erp-lc"><h3 class="erp-ct">' + esc(title) + '</h3><ul class="erp-ll">' + li + '</ul></section>' : '';
  }
  // "All screens" on Home as picture cards (owner 31 Dec 2026, after two reference designs): a coloured picture area
  // with a big line icon, the title and one plain line over it, a number chip, the pages as tappable chips, and a
  // white pill button that opens the first page. No photos: nothing to download, works offline, never a stock image.
  function wsHero(title, theme, icon, line, chip, links) {
    var ok = links.filter(function (l) { return !l[3] || can(l[3]); });
    if (!ok.length) return '';
    var act = function (l) { return 'data-act="' + (l[2] === 'newBill' ? 'newBill' : 'goto') + '" data-arg="' + l[2] + '"'; };
    var main = ok[0];
    return '<section class="erp-hero erp-hero-' + theme + '" aria-label="' + esc(title) + '">' +
      '<div class="erp-hpic" aria-hidden="true"><span class="erp-hglow"></span><span class="erp-hic">' + ic(icon, 48, 1.8) + '</span></div>' +
      '<div class="erp-hbody">' +
        '<div class="erp-hrow"><h3 class="erp-ht">' + esc(title) + '</h3>' + (chip ? '<span class="erp-hchip tnum">' + esc(chip) + '</span>' : '') + '</div>' +
        '<p class="erp-hline">' + esc(line) + '</p>' +
        '<ul class="erp-hpills">' + ok.slice(1).map(function (l) { return '<li><button class="erp-hpill" ' + act(l) + '>' + esc(l[0]) + '</button></li>'; }).join('') + '</ul>' +
        '<button class="erp-hgo" ' + act(main) + '>' + esc(main[1] || main[0]) + '</button>' +
      '</div></section>';
  }
  // Last 14 days of sales as bars (paid bills only, like Reports), today in KIRO red.
  function wsChart() {
    var tk = todayKey(), days = [], max = 0;
    for (var i = 13; i >= 0; i--) { var k = shiftDay(tk, -i), s = dayStats(k).sales; days.push([k, s]); if (s > max) max = s; }
    var total = days.reduce(function (a, d) { return a + d[1]; }, 0);
    var top = max ? Math.pow(10, Math.floor(Math.log10(max))) : 100000, scale = Math.ceil(max / top) * top || 100000;
    var grid = [1, .5, 0].map(function (f) { return '<span class="erp-gl"><i>' + (f ? moneyC(Math.round(scale * f)) : '0') + '</i></span>'; }).join('');
    var bars = days.map(function (d, i) {
      var dt = new Date(d[0] + 'T12:00:00'), lab = dt.getDate() + ' ' + dt.toLocaleString('en-IN', { month: 'short' });
      return '<li class="erp-b' + (i === 13 ? ' today' : '') + '"><span class="erp-bc" style="height:' + (d[1] ? Math.max(2, d[1] * 100 / scale) : 0) + '%"></span>' +
        '<span class="erp-bx">' + (i % 2 === 1 || i === 13 ? esc(i === 13 ? 'Today' : lab) : '') + '</span><span class="sr">' + esc(lab) + ': ' + money(d[1]) + '</span></li>';
    }).join('');
    return '<section class="erp-card erp-chart" aria-labelledby="erp-ch-t"><div class="erp-chh"><h3 class="erp-ct" id="erp-ch-t">Sales, last 14 days</h3><span class="erp-chv tnum">' + esc(moneyC(total)) + '</span></div>' +
      '<div class="erp-plot"><div class="erp-grid" aria-hidden="true">' + grid + '</div><ol class="erp-bars">' + bars + '</ol></div>' +
      (max ? '' : '<p class="erp-empty">No paid bills in the last 14 days yet. The bars fill in as bills are paid.</p>') + '</section>';
  }
  // Home on a computer (owner 26 Dec 2026): "remove that graph and add the tables; if they don't have tables, keep the
  // graph as a bar graph in days". Every table at a glance: free, eating (amount and minutes) or bill printed.
  // Tapping one opens it, the same as on the Tables screen. Shops without tables keep the 14-day bar chart.
  function wsTables() {
    var list = S.tables.slice(), multi = S.areas.length > 1, run = 0, billed = 0;
    var areaName = function (id) { var a = S.areas.filter(function (x) { return x.id === id; })[0]; return a ? a.name : ''; };
    if (multi) list.sort(function (x, y) { return S.areas.findIndex(function (a) { return a.id === x.areaId; }) - S.areas.findIndex(function (a) { return a.id === y.areaId; }); });
    var tiles = list.map(function (t) {
      var o = tableOrder(t.id), b = o ? billOf(o) : null, st = !o ? 'free' : o.status === 'billed' ? 'billed' : 'run';
      if (st === 'run') run++; else if (st === 'billed') billed++;
      var mins = o ? minsSince(st === 'billed' ? o.billedAt : o.createdAt) : 0;
      var word = st === 'free' ? 'Free' : st === 'billed' ? 'Bill printed' : 'Eating';
      return '<li><button class="erp-tb ' + st + '" data-act="tableTap" data-arg="' + t.id + '" aria-label="Table ' + esc(t.name) + (multi ? ', ' + esc(areaName(t.areaId)) : '') + ', ' + word +
        (o ? ', ' + money(b.total) + ', ' + mins + ' minutes' : '') + '"><span class="erp-tbn">' + esc(t.name) + '</span>' +
        (o ? '<span class="erp-tba tnum">' + esc(moneyC(b.total)) + '</span><span class="erp-tbm">' + esc(word) + ' · ' + esc(minsLabel(mins)) + '</span>'
           : '<span class="erp-tbm">Free' + (t.seats ? ' · ' + t.seats + ' seats' : '') + '</span>') + '</button></li>';
    }).join('');
    var free = list.length - run - billed;
    return '<section class="erp-card erp-tables" aria-labelledby="erp-tb-t"><div class="erp-chh"><h3 class="erp-ct" id="erp-tb-t">Tables</h3>' +
      '<span class="erp-tbk"><span class="free"><i></i>Free ' + free + '</span><span class="run"><i></i>Eating ' + run + '</span><span class="billed"><i></i>Bill printed ' + billed + '</span></span>' +
      (can('sell') ? '<button class="erp-small erp-tbgo" data-act="goto" data-arg="tables">Open Tables</button>' : '') + '</div>' +
      '<ul class="erp-tbs">' + tiles + '</ul></section>';
  }
  // How people paid today: one bar split by method, with the amounts.
  function wsPayCard(st) {
    var M = [['cash', 'Cash', 'c1'], ['upi', 'UPI', 'c2'], ['card', 'Card', 'c3'], ['credit', 'Credit (udhar)', 'c4'], ['platform', 'Delivery apps', 'c5']];
    var tot = M.reduce(function (s, m) { return s + (st.by[m[0]] || 0); }, 0);
    var rows = M.filter(function (m) { return st.by[m[0]]; });
    return '<section class="erp-card erp-pay" aria-labelledby="erp-pay-t"><div class="erp-chh"><h3 class="erp-ct" id="erp-pay-t">How people paid</h3><span class="erp-chip">Today</span></div>' +
      (tot ? '<div class="erp-paybar" aria-hidden="true">' + rows.map(function (m) { return '<i class="' + m[2] + '" style="flex:' + st.by[m[0]] + '"></i>'; }).join('') + '</div>' +
        '<ul class="erp-payl">' + rows.map(function (m) { return '<li><i class="' + m[2] + '"></i>' + m[1] + '<b class="tnum">' + esc(moneyC(st.by[m[0]])) + '</b></li>'; }).join('') + '</ul>'
        : '<p class="erp-empty">No payments yet today.</p>') + '</section>';
  }
  // Dark card: the next bookings today (and a way to make one).
  function wsSoonCard() {
    if (!can('tables') || typeof rvActive !== 'function') return '';
    var k = todayKey(), now = (function () { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); })();
    var list = rvActive().filter(function (r) { return r.date === k && rvMin(r.time) >= now - 30; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; }).slice(0, 4);
    return '<section class="erp-card erp-soon" aria-labelledby="erp-soon-t"><div class="erp-chh"><h3 class="erp-ct" id="erp-soon-t">Coming up</h3>' +
      '<button class="erp-round" data-act="goto" data-arg="resv" aria-label="Open reservations"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg></button></div>' +
      '<p class="erp-soons">Table bookings for today</p>' +
      (list.length ? '<ol class="erp-soonl">' + list.map(function (r) {
        return '<li><span class="erp-st2 tnum">' + esc(rvTime12(r.time)) + '</span><span class="erp-sn"><b>' + esc(r.name) + '</b><small>' + r.people + ' people · ' + esc(rvTablesWord(r.tableIds)) + '</small></span></li>';
      }).join('') + '</ol>' : '<p class="erp-soone">No bookings coming up today.</p>') +
      '<button class="erp-soonb" data-act="resvNew">' + ic('calendar', 16, 2) + 'Make a reservation</button></section>';
  }
  function wsHomeExtra() { return (S.tables && S.tables.length && can('sell')) ? wsTables() : wsChart(); }
  function wsPresent() {
    var tk = todayKey(), n = 0;
    (S.staff || []).forEach(function (s) {
      if (attSesFor(tk).some(function (x) { var a = attMark(s.id, tk, x); return a && a.st === 'p'; })) n++;
    });
    return n;
  }
  // The four picture cards of Home (Selling, Stock, Accounting, People); also one card on the movable Home board (033z).
  function wsHeroesHtml(st, soldOut) {
    var present = wsPresent(), team = (S.staff || []).length;
    return wsHero('Selling', 'sell', 'receipt', 'Bills, tables, bookings and online orders.', moneyC(st.sales) + ' today',
          [['New bill', 'Start a new bill', 'newBill', 'sell'], ['Tables', '', 'tables', 'sell'], ['Reservations', '', 'resv', 'tables'], ['Bills', '', 'bills', 'bills'], ['Online orders', '', 'online', 'online']]) +
        wsHero('Stock', 'stock', 'box', 'Your menu, prices and what is on the shelf.', soldOut ? soldOut + ' sold out' : 'All in stock',
          [['Menu', 'Open the menu', 'menu', 'menu'], ['Stock', '', 'stock', 'menu'], ['Count stock', '', 'stockCount', 'menu']]) +
        wsHero('Accounting', 'acct', 'chart', 'Expenses, the day’s close, reports and accounts.', st.unpaid ? moneyC(st.unpaid) + ' to collect' : 'All collected',
          [['Reports', 'Open reports', 'reports', 'reports'], ['Expenses', '', 'expenses', 'expenses'], ['Close day', '', 'closeday', 'reports'], ['Accounts', '', 'accounts', 'reports']]) +
        wsHero('People', 'team', 'users', 'Your team, who is in today, and salaries.', present + ' of ' + team + ' in today',
          [['Staff', 'Open staff', 'staff', 'staff'], ['Attendance', '', 'attendance', 'staff'], ['Shifts', '', 'roster', 'staff'], ['Salaries', '', 'payroll', 'staff']]);
  }
  function wsBody(ws, st, prev, counts) {
    var avg = st.count ? Math.round(st.sales / st.count) : 0;
    var soldOut = S.items.filter(function (i) { return i.active && !i.inStock; }).length;
    var tablesInUse = S.tables.filter(function (t) { return tableOrder(t.id); }).length;
    var cards = '', tiles = '', links = '', extra = '';
    if (ws === 'home') {
      cards = wsNum('Today’s sales', esc(moneyC(st.sales)), wsTrend(st.sales, prev.sales), can('reports') ? 'goto' : '', 'reports', 'hot') +
        wsNum('Bills paid', String(st.count), billsGoal() ? '<span class="erp-tr">' + Math.min(999, Math.round(st.count * 100 / billsGoal())) + '% of ' + billsGoal() + ' a day target</span>' : wsTrend(st.count, prev.count), can('bills') ? 'goto' : '', 'bills') +
        wsNum('To collect', esc(moneyC(st.unpaid)), '<span class="erp-tr">' + plural(st.pendingCount, 'bill', 'bills') + ' not paid</span>', can('bills') ? 'goto' : '', 'bills', st.pendingCount ? 'warn' : '') +
        wsNum('Average bill', esc(st.count ? moneyC(avg) : '—'), '<span class="erp-tr">Per paid bill</span>') +
        (featOK('expenses') ? wsNum('Spent today', esc(moneyC(st.expTotal)), '<span class="erp-tr">' + plural(st.exps.length, 'expense', 'expenses') + '</span>', can('expenses') ? 'goto' : '', 'expenses') : '');
      // Owner 26 Dec 2026: "remove that shortcuts on the screen, already left side there": the left list has the pages.
      tiles = '';
      if (false) currentShortcuts().map(function (id) {
        var d = SHORTCUTS[id]; if (!d) return '';
        var n = counts[id] || 0;
        return wsTile(d.label, d.icon, d.act === 'goto' && id === 'kitchen' && !kitchenOn() ? 'kitchenToggle' : d.act, d.arg, n, id === 'menu' ? 'sold out' : 'waiting');
      }).join('');
      extra = '<div class="erp-two"><div class="erp-twom">' + wsHomeExtra() + '</div><aside class="erp-twos" aria-label="More about today">' + wsPayCard(st) + wsSoonCard() + '</aside></div>';
      links = wsHeroesHtml(st, soldOut);
    } else if (ws === 'selling') {
      cards = wsNum('Today’s sales', esc(moneyC(st.sales)), wsTrend(st.sales, prev.sales), '', '', 'hot') +
        wsNum('Not paid yet', String(st.pendingCount), '<span class="erp-tr">' + esc(moneyC(st.unpaid)) + ' to collect</span>', can('bills') ? 'goto' : '', 'bills', st.pendingCount ? 'warn' : '') +
        wsNum('Tables in use', S.tables.length ? tablesInUse + ' / ' + S.tables.length : '—', '<span class="erp-tr">Right now</span>', can('sell') ? 'goto' : '', 'tables') +
        wsNum('New online orders', String(counts.online || 0), '<span class="erp-tr">Waiting to be accepted</span>', can('online') ? 'goto' : '', 'online');
      tiles = (can('sell') ? wsTile('New bill', 'plus', 'newBill', '', 0) + wsTile('Tables', 'table', 'goto', 'tables', tablesInUse, 'in use') : '') +
        (can('bills') ? wsTile('Bills', 'receipt', 'goto', 'bills', st.pendingCount, 'not paid') : '') +
        (can('online') ? wsTile('Online orders', 'bag', 'goto', 'online', counts.online || 0, 'new') : '') +
        (can('kitchen') || can('kot') ? wsTile('Kitchen', 'pot', 'goto', 'kitchen', counts.kitchen || 0, 'cooking') : '');
      extra = dashStack(st);
      links = wsLinks('Bills', [['Bills', 'Today and earlier', 'bills', 'bills'], ['History', 'Every change, by time', 'history', 'bills'], ['Collect payment', '', 'collect', 'collect']]) +
        wsLinks('Customers', [['Credit book (udhar)', 'Who owes you', 'credit', 'credit'], ['Reminders', '', 'reminders', 'credit']]) +
        wsLinks('Where orders come from', [['Channels', 'Counter, apps, website', 'channels', 'settings'], ['Online orders', '', 'online', 'online']]);
    } else if (ws === 'stock') {
      var active = S.items.filter(function (i) { return i.active; }).length;
      cards = wsNum('Dishes on the menu', String(active), '<span class="erp-tr">' + plural(S.categories.length, 'category', 'categories') + '</span>', can('menu') ? 'goto' : '', 'menu') +
        wsNum('Sold out', String(soldOut), '<span class="erp-tr">Hidden from new bills</span>', can('menu') ? 'goto' : '', 'menu', soldOut ? 'warn' : '') +
        wsNum('Stock items', String((S.stock || []).length), '<span class="erp-tr">Raw materials and goods</span>', can('menu') ? 'goto' : '', 'stock');
      tiles = (can('menu') ? wsTile('Menu', 'list', 'goto', 'menu', soldOut, 'sold out') + wsTile('Stock', 'box', 'goto', 'stock', 0) + wsTile('Count stock', 'check', 'goto', 'stockCount', 0) : '');
      links = wsLinks('Menu', [['Dishes and prices', '', 'menu', 'menu'], ['Kitchen stations', '', 'stations', 'settings']]) +
        wsLinks('Stock', [['Stock on hand', '', 'stock', 'menu'], ['Count stock', 'Match the shelf', 'stockCount', 'menu']]);
    } else if (ws === 'accounting') {
      cards = wsNum('Money in today', esc(moneyC(st.sales)), wsTrend(st.sales, prev.sales), '', '', 'hot') +
        (featOK('expenses') ? wsNum('Spent today', esc(moneyC(st.expTotal)), '<span class="erp-tr">' + plural(st.exps.length, 'expense', 'expenses') + '</span>', can('expenses') ? 'goto' : '', 'expenses') : '') +
        wsNum('To collect', esc(moneyC(st.unpaid)), '<span class="erp-tr">' + plural(st.pendingCount, 'bill', 'bills') + ' not paid</span>', can('bills') ? 'goto' : '', 'bills', st.pendingCount ? 'warn' : '') +
        wsNum('Cash', esc(moneyC(st.by.cash || 0)), '<span class="erp-tr">' + (isIN() ? 'UPI ' : 'Online ') + esc(moneyC(st.by.upi || 0)) + ' · Card ' + esc(moneyC(st.by.card || 0)) + '</span>');
      tiles = (can('reports') ? wsTile('Close day', 'moon', 'goto', 'closeday', 0) + wsTile('Reports', 'chart', 'goto', 'reports', 0) + wsTile('Accounts', 'book', 'goto', 'accounts', 0) : '') +
        (can('expenses') ? wsTile('Expenses', 'wallet', 'goto', 'expenses', 0) : '') + (can('credit') ? wsTile('Credit book', 'book', 'goto', 'credit', 0) : '');
      extra = wsChart();
      links = wsLinks('Every day', [['Close day', 'Count the cash, end the day', 'closeday', 'reports'], ['Expenses', '', 'expenses', 'expenses'], ['Credit book (udhar)', '', 'credit', 'credit']]) +
        wsLinks('Books and tax', [['Accounts', 'Profit and loss, balance', 'accounts', 'reports'], ['Ledger', '', 'ledger', 'reports'], ['Reports', 'Sales, tax, dishes', 'reports', 'reports']]);
    } else if (ws === 'people') {
      var staff = S.staff || [];
      cards = wsNum('Team', String(staff.length), '<span class="erp-tr">People with a login</span>', can('staff') ? 'goto' : '', 'staff') +
        wsNum('Present today', String(wsPresent()), '<span class="erp-tr">Marked in Attendance</span>', can('staff') ? 'goto' : '', 'attendance');
      tiles = can('staff') ? wsTile('Staff', 'users', 'goto', 'staff', 0) + wsTile('Attendance', 'check', 'goto', 'attendance', 0) + wsTile('Shifts', 'clock', 'goto', 'roster', 0) + wsTile('Salaries', 'wallet', 'goto', 'payroll', 0) : '';
      links = wsLinks('Team', [['Staff and logins', 'Roles, PINs, passwords', 'staff', 'staff'], ['Attendance', 'Present, half day, leave', 'attendance', 'staff']]) +
        wsLinks('Pay', [['Shifts', '', 'roster', 'staff'], ['Salaries', 'From days present', 'payroll', 'staff']]);
    } else {
      tiles = can('settings') ? wsTile('Shop', 'gear', 'goto', 'shop', 0) + wsTile('Printers', 'printer', 'goto', 'printers', 0) + wsTile('Tables', 'table', 'goto', 'tablesSetup', 0) + wsTile('Outlets', 'pin', 'goto', 'branches', 0) : '';
      links = wsLinks('Shop', [['Shop details', 'Name, address, tax number', 'shop', 'settings'], ['Tables and areas', '', 'tablesSetup', 'settings'], ['Outlets', '', 'branches', 'settings'], ['Channels', '', 'channels', 'settings']]) +
        wsLinks('Devices and payments', [['Bill design', 'Paper size, what prints', 'billDesign', 'settings'], ['Printers', '', 'printers', 'settings'], ['UPI', 'Your payment QR', 'upi', 'settings'], ['Kitchen stations', '', 'stations', 'settings']]) +
        wsLinks('App', [['Plan', '', 'plan', 'settings'], ['Language', '', 'language', ''], ['Colours', '', 'colours', ''], ['All settings', '', 'msettings', '']]);
    }
    return (cards ? '<section class="erp-nums" aria-label="Numbers">' + cards + '</section>' : '') +
      (tiles ? '<section class="erp-sec" aria-labelledby="erp-sc-t"><h2 class="erp-st" id="erp-sc-t">Shortcuts</h2><div class="erp-scs">' + tiles + '</div></section>' : '') +
      extra +
      (links ? '<section class="erp-sec" aria-labelledby="erp-ln-t"><h2 class="erp-st" id="erp-ln-t">All screens</h2><div class="erp-lcs' + (ws === 'home' ? ' erp-heroes' : '') + '">' + links + '</div></section>' : '') +
      (ws === 'home' || ws === 'selling' ? dashBills() : '');
  }
  // Which workspace a screen belongs to, so the left list marks the right one on every computer screen.
  var WS_OF = {
    order: 'selling', bills: 'selling', history: 'selling', collect: 'selling', paid: 'selling', kitchen: 'selling', online: 'selling', orders: 'selling',
    credit: 'selling', reminders: 'selling', channels: 'selling', chanbills: 'selling', tables: 'selling', counter: 'selling', partnerOrder: 'selling',
    menu: 'stock', stock: 'stock', stockCount: 'stock', stations: 'stock',
    closeday: 'accounting', expenses: 'accounting', reports: 'accounting', rpt: 'accounting', accounts: 'accounting', ledger: 'accounting', money: 'accounting',
    staff: 'people', attendance: 'people', roster: 'people', payroll: 'people', person: 'people'
  };
  function wsOf(screen) { return screen === 'home' ? (UI.ws || 'home') : (WS_OF[screen] || 'setup'); }
  // Billing screens keep every pixel for dishes and the bill: the list shows icons only there.
  var WS_MINI_SCREENS = ['order', 'collect', 'paid', 'counter', 'partnerOrder'];
  // ---------- Left list: open and close (owner 26 Dec 2026) ----------
  // Folded to icons by default. With a mouse it opens while the pointer is over it (drawn over the page, so the page
  // never jumps) and folds when the pointer leaves or a page is chosen. The button at the top keeps it open ("pinned":
  // the page then makes room) or folds it again. On touch screens, and on the billing screens, the button opens it
  // over the page and a tap outside (or choosing a page, or Esc) closes it. Kept on this device only.
  function sidePinned() { try { return localStorage.getItem('kiro-side') === 'open'; } catch (e) { return false; } }
  function sideTouch() { return !(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches); }
  function sideForced() { return WS_MINI_SCREENS.indexOf(UI.screen) >= 0; }
  function erpMini() { return sideForced() || !sidePinned(); }
  // The workspace list, on every computer screen (owner 18 Dec 2026: "pc and laptop view must change to that").
  function erpSideHtml() {
    var cur = wsOf(UI.screen), mini = erpMini(), forced = WS_MINI_SCREENS.indexOf(UI.screen) >= 0;
    var th = (S.settings && S.settings.theme) || '';
    var dark = th === 'dark' || ((!th || th === 'auto') && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    // Home, then five groups that fold out ("push down"), owner 31 Dec 2026. A group opens on a tap; the group of the
    // page you are on opens by itself. Which groups are open is kept on this device.
    // Rows: [key, name, icon, kind] kind: 'ws' = an overview page on Home, 'bar' = the kitchen screen for the bar station.
    var GROUPS = [
      ['serving', 'Serving Station', 'grid', [['order', 'New bill', 'plus'], ['tables', 'Tables', 'grid'], ['orders', 'Orders', 'bag'], ['resv', 'Reservations', 'calendar'],
        ['tqrInbox', 'QR orders', 'phone'], ['online', 'Online orders', 'bag'], ['bills', 'Bills', 'receipt'], ['history', 'History', 'clock']]],
      ['kitchen', 'Kitchen Station', 'pot', [['kitchen', 'Kitchen screen', 'pot'], ['menu', 'Menu', 'list'], ['stock', 'Stock', 'box'], ['stockCount', 'Count stock', 'check'],
        ['stations', 'Kitchen stations', 'utensils']]],
      ['liquor', 'Liquor Station', 'cup', [['kitchen', 'Bar orders', 'cup', 'bar'], ['menu', 'Bar menu', 'list', 'barmenu'], ['stock', 'Bar stock', 'box', 'barstock'], ['stations', 'Bar station setup', 'utensils', 'barsetup']]],
      ['office', 'Office', 'book', [['accounting', 'Money overview', 'chart', 'ws'], ['reports', 'Reports', 'chart'], ['accounts', 'Accounts', 'book'], ['closeday', 'Close day', 'moon'],
        ['expenses', 'Expenses', 'wallet'], ['credit', 'Credit book', 'book'], ['staff', 'Staff', 'users'], ['attendance', 'Attendance', 'check'], ['roster', 'Shifts', 'clock'], ['payroll', 'Salaries', 'wallet']]],
      ['settings', 'Settings', 'gear', [['shop', 'Shop details', 'gear'], ['tablesSetup', 'Tables and areas', 'table'], ['printers', 'Printers', 'printer'], ['billDesign', 'Bill design', 'receipt'],
        ['upi', 'UPI', 'phone'], ['qrStudio', 'QR designs', 'grid'], ['tableWaiters', 'Table waiters', 'users'], ['channels', 'Channels', 'bag'], ['branches', 'Outlets', 'pin'], ['plan', 'Plan', 'star'], ['msettings', 'All settings', 'gear']]]
    ];
    var here = UI.screen === 'more' ? 'msettings' : UI.screen;
    var barSid = sideBarStation(), onBar = here === 'kitchen' && barSid && curStation() === barSid;
    var nLive = liveOrders().length, nResv = typeof rvActive === 'function' ? rvActive().filter(function (r) { return r.date === todayKey(); }).length : 0;
    var ICN = function (n) { return ICONS[n] ? n : 'grid'; };
    var row = function (r) {
      var kind = r[3], ws = kind === 'ws';
      if (ws ? !WS.some(function (w) { return w[0] === r[0]; }) : !deskLinkOk(r[0])) return '';
      var on = ws ? r[0] === cur && WS_OF[here] === undefined && here === 'home' : kind === 'bar' ? onBar : (kind ? false : (r[0] === here && !(here === 'kitchen' && onBar)));
      var n = r[0] === 'orders' ? nLive : r[0] === 'resv' ? nResv : 0;
      var act = ws ? 'wsGo' : kind ? 'sideStation' : 'nav';
      return '<li><button class="erp-nav erp-sub' + (on ? ' on' : '') + '" data-act="' + act + '" data-arg="' + (kind && !ws ? kind : r[0]) + '"' + (on ? ' aria-current="page"' : '') +
        (mini ? ' data-tip="' + esc(r[1]) + '"' : '') + ' aria-label="' + esc(r[1] + (n ? ', ' + n + (r[0] === 'resv' ? ' today' : ' live') : '')) + '">' + ic(ICN(r[2]), 17, 2) + '<span class="erp-nl">' + esc(r[1]) + '</span>' +
        (n ? '<span class="erp-gn" aria-hidden="true">' + n + '</span>' : '') + '</button></li>';
    };
    var open = sideGroupsOpen();
    var homeOn = here === 'home' && (UI.ws || 'home') === 'home';
    var list = '<ul><li><button class="erp-nav' + (homeOn ? ' on' : '') + '" data-act="wsGo" data-arg="home"' + (homeOn ? ' aria-current="page"' : '') + (mini ? ' data-tip="Home"' : '') + ' aria-label="Home">' + ic('home', 18, 2) + '<span class="erp-nl">Home</span></button></li></ul>' +
      GROUPS.map(function (g) {
        var rows = g[3].map(row).join(''); if (!rows) return '';
        var hasHere = rows.indexOf(' on"') >= 0 || rows.indexOf('erp-sub on') >= 0;
        var isOpen = open[g[0]] != null ? open[g[0]] : hasHere;
        var badge = g[0] === 'serving' && nLive ? '<span class="erp-gn" aria-hidden="true">' + nLive + '</span>' : '';
        return '<div class="erp-grp' + (isOpen ? ' open' : '') + (hasHere ? ' here' : '') + '"><button type="button" class="erp-nav erp-gbtn' + (hasHere && !isOpen ? ' on' : '') + '" data-act="sideGroup" data-arg="' + g[0] + '" aria-expanded="' + isOpen + '" aria-controls="erp-g-' + g[0] + '"' +
          (mini ? ' data-tip="' + esc(g[1]) + '"' : '') + ' aria-label="' + esc(g[1]) + '">' + ic(ICN(g[2]), 18, 2) + '<span class="erp-nl">' + esc(g[1]) + '</span>' + badge +
          '<svg class="erp-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' +
          '<ul class="erp-gl2" id="erp-g-' + g[0] + '"' + (isOpen ? '' : ' hidden') + '>' + rows + '</ul></div>';
      }).join('');
    // The sidebar button says what it does, in words: Show sidebar (folded), Keep sidebar open (opened by the pointer),
    // Hide sidebar (kept open), Close sidebar (opened over the page on touch screens and billing screens).
    var pinned = !mini, tog = sideTogState(pinned);
    return '<nav class="erp-side' + (mini ? ' mini' : '') + '" id="erp-side" aria-label="Sidebar">' +
      // Top row (owner 1 Jan 2027, like the reference): KIRO logo on the left, a small panel button on the right that
      // opens, keeps or closes the sidebar (its name is read out and shown on hover). Under it, who is signed in and where.
      '<div class="erp-top"><span class="erp-logo" aria-hidden="true">' + kiroMark('erp-logo-img') + '</span>' +
      '<button type="button" class="erp-tog" data-act="sideToggle" aria-controls="erp-side" aria-expanded="' + pinned + '" aria-label="' + tog.label + '" data-tip="' + tog.label + '">' +
      '<span class="erp-ic-fold">' + SIDE_ICON.burger + '</span><span class="erp-ic-panel">' + SIDE_ICON.panel + '</span><span class="erp-tl sr">' + tog.label + '</span></button></div>' +
      sideMe() +
      list +
      '<div class="erp-bot">' + sideToday() +
      '<div class="erp-theme"><button class="erp-small' + (dark ? '' : ' on') + '" data-act="theme" data-arg="light" aria-pressed="' + !dark + '" aria-label="Light colours" data-tip="Light">' + ic('sun', 16, 2) + '<span class="erp-nl">Light</span></button>' +
      '<button class="erp-small' + (dark ? ' on' : '') + '" data-act="theme" data-arg="dark" aria-pressed="' + dark + '" aria-label="Dark colours" data-tip="Dark">' + ic('moon', 16, 2) + '<span class="erp-nl">Dark</span></button></div>' +
      '</div></nav>';
  }
  // ---------- Sidebar groups (owner 31 Dec 2026) ----------
  function sideGroupsOpen() { try { return JSON.parse(localStorage.getItem('kiro-side-groups') || '{}') || {}; } catch (e) { return {}; } }
  ACT.sideGroup = function (el) {
    var k = el.dataset.arg, o = sideGroupsOpen(), grp = el.closest('.erp-grp');
    var now = grp ? !grp.classList.contains('open') : !o[k];
    o[k] = now; try { localStorage.setItem('kiro-side-groups', JSON.stringify(o)); } catch (e) { /* private mode */ }
    if (erpMini()) { SIDE.open = true; }                 // a folded list opens so the group can show its pages
    render();
  };
  // The bar: a kitchen station named like Bar, Liquor or Drinks.
  function sideBarStation() {
    var st = typeof stations === 'function' ? stations() : [];
    for (var i = 0; i < st.length; i++) if (/bar|liquor|drink|beverage|wine|beer|peg/i.test(st[i].name)) return st[i].id;
    return '';
  }
  ACT.sideStation = function (el) {
    var k = el.dataset.arg, sid = sideBarStation();
    if (k === 'bar') {
      if (!sid) { toast('Add a station named Bar in Kitchen stations first, and choose which menu groups it makes.'); return go('stations'); }
      UI.kdStation = sid; UI.kdPrevNew = null; UI.kdFilter = 'all';
      try { localStorage.setItem('kiro.kdStation', sid); } catch (e) { /* private mode */ }
      return go('kitchen');
    }
    if (k === 'barsetup') return go('stations');
    if (k === 'barmenu') return go('menu');
    if (k === 'barstock') { UI.stockQ = ''; return go('stock'); }
  };
  // Cream look (owner 26 Dec 2026): a welcome at the top of the list, today's money near the bottom, the person last.
  function sideWho() { return UI.user ? UI.user.name : (S.settings.shop.owner || 'Owner'); }
  function sideRole() { var r = UI.user ? UI.user.role : 'owner'; return (typeof ROLE_LABEL !== 'undefined' && ROLE_LABEL[r]) || 'Owner'; }
  // The welcome at the top of the list was removed (owner 27 Dec 2026); the person card at the bottom shows who is signed in.
  function sideTogState(pinned) {
    if (pinned) return { label: 'Hide sidebar', icon: SIDE_ICON.fold };
    if (SIDE.open) return { label: 'Close sidebar', icon: SIDE_ICON.close };
    if (SIDE.peek) return { label: 'Keep sidebar open', icon: SIDE_ICON.pin };
    return { label: 'Show sidebar', icon: SIDE_ICON.burger };
  }
  function sideToday() {
    if (!can('reports') && !can('home')) return '';
    var st = dayStats(todayKey()), paid = st.sales, due = st.unpaid, out = st.expTotal || 0, all = Math.max(1, paid + due + out);
    var seg = function (v, cls) { return v ? '<i class="' + cls + '" style="flex:' + v + '"></i>' : ''; };
    return '<div class="erp-today"><div class="erp-tdh"><b>Today</b><span>' + plural(st.count, 'bill', 'bills') + '</span></div>' +
      '<p class="erp-tdv tnum">' + esc(moneyC(paid)) + ' <small>sold</small></p>' +
      '<div class="erp-tdbar" aria-hidden="true">' + (paid + due + out ? seg(paid, 'p') + seg(due, 'd') + seg(out, 'o') : '<i class="z" style="flex:1"></i>') + '</div>' +
      '<ul class="erp-tdl"><li><i class="p"></i>Paid<b class="tnum">' + esc(moneyC(paid)) + '</b></li><li><i class="d"></i>To collect<b class="tnum">' + esc(moneyC(due)) + '</b></li>' +
      (featOK('expenses') ? '<li><i class="o"></i>Spent<b class="tnum">' + esc(moneyC(out)) + '</b></li>' : '') + '</ul></div>';
  }
  function sideMe() {
    var n = sideWho(), ini = n.split(/\s+/).map(function (x) { return x.charAt(0); }).join('').slice(0, 2).toUpperCase() || 'K';
    return '<button type="button" class="erp-me" data-act="goto" data-arg="msettings" aria-label="' + esc(n + ', ' + sideRole() + '. Open settings') + '" data-tip="' + esc(n) + '">' +
      '<span class="erp-av" aria-hidden="true">' + esc(ini) + '</span><span class="erp-nl"><b>' + esc(n) + '</b><small>' + esc(sideRole()) + ' · ' + esc(S.settings.shop.name) + '</small></span>' +
      '<svg class="erp-ud" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 9l4-4 4 4M8 15l4 4 4-4"/></svg></button>';
  }
  var SIDE_ICON = {
    pin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 3h6l-1 6 3 3v2H7v-2l3-3z"/></svg>',
    close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    burger: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    panel: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3.5"/><path d="M9.5 4v16"/><path d="M5.6 8h1.4M5.6 11h1.4"/></svg>',
    fold: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M16 9l-3 3 3 3"/></svg>'
  };
  // Hover and touch state lives here, not in the page, so redrawing a screen keeps it.
  var SIDE = { peek: false, open: false, hush: false, tOpen: 0, tShut: 0 };
  function sideEl() { return document.getElementById('erp-side'); }
  function sideFrame() { return document.querySelector('.kd-shell.erp-frame'); }
  // Opened over the page, the list reaches the bottom of the screen (owner 31 Dec 2026: no gap under it). Where it
  // starts depends on the header and the device, so the height is measured, and measured again on scroll and turn.
  function sideFill() {
    var el = sideEl(); if (!el) return;
    if (getComputedStyle(el).display === 'none') { el.style.height = ''; return; }
    el.style.height = Math.max(240, Math.round(window.innerHeight - Math.max(0, el.getBoundingClientRect().top))) + 'px';
  }
  // Owner 31 Dec 2026: the list always reaches the bottom of the screen, and Today, Light/Dark and the owner card sit
  // at the bottom of it (CSS: .erp-bot margin-top auto).
  window.addEventListener('scroll', function () { sideFill(); }, { passive: true });
  window.addEventListener('resize', function () { sideFill(); });
  function sideSync() {
    var el = sideEl(), fr = sideFrame(); if (!el || !fr) return;
    var over = (SIDE.peek || SIDE.open) && erpMini();
    el.classList.toggle('peek', over);
    fr.classList.toggle('side-over', over);
    sideFill();
    var tog = el.querySelector('.erp-tog');
    if (tog && erpMini()) {
      var t = sideTogState(false);
      tog.setAttribute('aria-expanded', String(over));
      tog.innerHTML = '<span class="erp-ic-fold">' + SIDE_ICON.burger + '</span><span class="erp-ic-panel">' + SIDE_ICON.panel + '</span><span class="erp-tl sr">' + t.label + '</span>'; tog.setAttribute('aria-label', t.label); tog.setAttribute('data-tip', t.label);
    }
    var scrim = document.getElementById('erp-scrim');
    if (SIDE.open && erpMini() && !scrim) {
      scrim = document.createElement('div'); scrim.id = 'erp-scrim'; scrim.className = 'erp-scrim';
      scrim.addEventListener('click', function () { sideClose(); });
      document.body.appendChild(scrim);
    } else if (!(SIDE.open && erpMini()) && scrim) scrim.remove();
  }
  function sideClose() { SIDE.open = false; SIDE.peek = false; sideSync(); }
  ACT.sideToggle = function () {
    clearTimeout(SIDE.tOpen); clearTimeout(SIDE.tShut);
    if (sideForced() || sideTouch()) {                       // over the page: open or close
      SIDE.open = !SIDE.open; SIDE.peek = false; if (!SIDE.open) SIDE.hush = true;
      render(); return;
    }
    try { if (sidePinned()) localStorage.removeItem('kiro-side'); else localStorage.setItem('kiro-side', 'open'); } catch (e) {}
    SIDE.peek = false; SIDE.open = false; SIDE.hush = !sidePinned();   // folding with the pointer on it: stay folded until it leaves
    // Slide first (the page makes room or takes it back smoothly), then redraw with the new labels.
    var fr = sideFrame(), el = sideEl(), pin = sidePinned();
    if (fr && el && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      el.classList.remove('peek'); fr.classList.toggle('erp-mini', !pin); el.classList.toggle('mini', !pin);
      setTimeout(render, 230);
    } else render();
  };
  ACT.erpFold = ACT.sideToggle;                                // older name
  if (!window.__kiroSideWired) {
    window.__kiroSideWired = true;
    var inSide = function (n) { return !!(n && n.closest && n.closest('#erp-side')); };
    document.addEventListener('pointerover', function (e) {
      if (e.pointerType !== 'mouse') return;
      // Now outside the list (also when the list was redrawn under the pointer and its old buttons are gone).
      if (!inSide(e.target)) {
        SIDE.hush = false; clearTimeout(SIDE.tOpen);
        if (SIDE.peek) { clearTimeout(SIDE.tShut); SIDE.tShut = setTimeout(function () { SIDE.peek = false; sideSync(); }, 180); }
        return;
      }
      if (inSide(e.relatedTarget)) return;
      clearTimeout(SIDE.tShut);
      if (SIDE.hush || SIDE.peek || !erpMini()) return;
      clearTimeout(SIDE.tOpen);
      SIDE.tOpen = setTimeout(function () { SIDE.peek = true; sideSync(); }, 120);   // a short wait: passing over it does not open it
    });
    document.addEventListener('pointerout', function (e) {
      if (e.pointerType !== 'mouse' || !inSide(e.target) || inSide(e.relatedTarget)) return;
      clearTimeout(SIDE.tOpen);
      SIDE.hush = false;
      if (!SIDE.peek) return;
      clearTimeout(SIDE.tShut);
      SIDE.tShut = setTimeout(function () { SIDE.peek = false; sideSync(); }, 180);
    });
    // Choosing a page folds the list (it opens again when the pointer comes back).
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('#erp-side [data-act="nav"], #erp-side [data-act="wsGo"]');
      if (!b) return;
      clearTimeout(SIDE.tOpen); clearTimeout(SIDE.tShut);
      if (SIDE.peek || SIDE.open) { SIDE.hush = SIDE.peek; SIDE.peek = false; SIDE.open = false; }
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && (SIDE.open || SIDE.peek)) { SIDE.hush = SIDE.peek; sideClose(); } });
  }
  function homeWs() {
    setTop('brand');
    var ws = UI.ws || 'home';
    if (!WS.some(function (w) { return w[0] === ws; })) ws = 'home';
    var tk = todayKey(), st = dayStats(tk), prev = dayStats(shiftDay(tk, -1)), counts = dashCounts();
    var name = WS.filter(function (w) { return w[0] === ws; })[0][1];
    var hello = (function () { var h = shopHour(new Date()); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; })();
    var who = UI.user ? UI.user.name : (S.settings.shop.owner || '');
    var damaged = (UI.damaged && UI.damaged.length) ? '<div class="banner" role="status">' + UI.damaged.length + ' saved ' + (UI.damaged.length === 1 ? 'bill' : 'bills') + ' could not be read. Open Bills to remove them.</div>' : '';
    return '<div class="screen kd kd3 erp">' + banner() + damaged +
      '<main class="erp-main"><header class="erp-head"><p class="erp-date">' + esc(S.settings.shop.name) + ' · ' + esc(fmtDate(new Date().toISOString())) + '</p>' +
      '<h1 class="erp-h1" tabindex="-1">' + esc(ws === 'home' ? 'Today' : name) + (st.pendingCount ? ' <span class="erp-pill">' + plural(st.pendingCount, 'bill', 'bills') + ' not paid</span>' : '') + '</h1></header>' +
      wsBody(ws, st, prev, counts) + '</main></div>' + navHtml('home');
  }
  SCREENS.home = function () { return dashOn() ? homeWs() : homeClassic(); };
