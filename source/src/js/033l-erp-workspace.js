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
  function wsHomeExtra() { return (S.tables && S.tables.length && can('sell')) ? wsTables() : wsChart(); }
  function wsPresent() {
    var tk = todayKey(), n = 0;
    (S.staff || []).forEach(function (s) {
      if (attSesFor(tk).some(function (x) { var a = attMark(s.id, tk, x); return a && a.st === 'p'; })) n++;
    });
    return n;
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
      extra = wsHomeExtra();
      links = wsLinks('Selling', [['New bill', '', 'newBill', 'sell'], ['Tables', '', 'tables', 'sell'], ['Reservations', '', 'resv', 'tables'], ['Bills', '', 'bills', 'bills'], ['Online orders', '', 'online', 'online']]) +
        wsLinks('Stock', [['Menu', '', 'menu', 'menu'], ['Stock', '', 'stock', 'menu']]) +
        wsLinks('Accounting', [['Expenses', '', 'expenses', 'expenses'], ['Close day', '', 'closeday', 'reports'], ['Reports', '', 'reports', 'reports'], ['Accounts', '', 'accounts', 'reports']]) +
        wsLinks('People', [['Staff', '', 'staff', 'staff'], ['Attendance', '', 'attendance', 'staff'], ['Salaries', '', 'payroll', 'staff']]);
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
      (links ? '<section class="erp-sec" aria-labelledby="erp-ln-t"><h2 class="erp-st" id="erp-ln-t">All screens</h2><div class="erp-lcs">' + links + '</div></section>' : '') +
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
    var GO = [['tables', 'Tables', 'grid'], ['resv', 'Reservations', 'calendar'], ['orders', 'Orders', 'bag'], ['kitchen', 'Kitchen', 'pot'], ['bills', 'Bills', 'receipt'],
      ['reports', 'Reports', 'chart'], ['accounts', 'Accounts', 'book'], ['msettings', 'Settings', 'gear']];
    var here = UI.screen === 'more' ? 'msettings' : UI.screen, onGo = GO.some(function (g) { return g[0] === here; });
    var nLive = liveOrders().length;
    var go = GO.filter(function (g) { return deskLinkOk(g[0]); }).map(function (g) {
      var on = g[0] === here, n = g[0] === 'orders' ? nLive : 0;
      return '<li><button class="erp-nav' + (on ? ' on' : '') + '" data-act="nav" data-arg="' + g[0] + '"' + (on ? ' aria-current="page"' : '') +
        (mini ? ' data-tip="' + esc(g[1]) + '"' : '') + ' aria-label="' + esc(g[1] + (n ? ', ' + n + ' live' : '')) + '">' + ic(g[2], 18, 2) + '<span class="erp-nl">' + esc(g[1]) + '</span>' +
        (n ? '<span class="erp-gn" aria-hidden="true">' + n + '</span>' : '') + '</button></li>';
    }).join('');
    var items = WS.map(function (w) {
      var on = w[0] === cur && !onGo;
      return '<li><button class="erp-nav' + (on ? ' on' : '') + '" data-act="wsGo" data-arg="' + w[0] + '"' + (on ? ' aria-current="' + (UI.screen === 'home' ? 'page' : 'true') + '"' : '') +
        (mini ? ' data-tip="' + esc(w[1]) + '" aria-label="' + esc(w[1]) + '"' : '') + '>' + ic(w[2], 18, 2) + '<span class="erp-nl">' + esc(w[1]) + '</span></button></li>';
    }).join('');
    var pinned = !mini, togLabel = pinned ? 'Fold the list' : (sideForced() || sideTouch() ? 'Open the list' : 'Keep the list open');
    return '<nav class="erp-side' + (mini ? ' mini' : '') + '" id="erp-side" aria-label="Workspaces">' +
      '<div class="erp-top"><button type="button" class="erp-tog" data-act="sideToggle" aria-controls="erp-side" aria-expanded="' + pinned + '" aria-label="' + togLabel + '" data-tip="' + togLabel + '">' +
      (pinned ? SIDE_ICON.fold : SIDE_ICON.burger) + '</button><p class="erp-shop">' + esc(S.settings.shop.name) + '</p></div>' +
      '<ul>' + items + '</ul>' + (go ? '<hr class="erp-gl"><p class="erp-gh">Go to</p><ul>' + go + '</ul>' : '') +
      '<div class="erp-bot">' +
      '<button class="erp-small' + (dark ? '' : ' on') + '" data-act="theme" data-arg="light" aria-pressed="' + !dark + '" aria-label="Light colours" data-tip="Light">' + ic('sun', 16, 2) + '<span class="erp-nl">Light</span></button>' +
      '<button class="erp-small' + (dark ? ' on' : '') + '" data-act="theme" data-arg="dark" aria-pressed="' + dark + '" aria-label="Dark colours" data-tip="Dark">' + ic('moon', 16, 2) + '<span class="erp-nl">Dark</span></button>' +
      '</div></nav>';
  }
  var SIDE_ICON = {
    burger: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    fold: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M16 9l-3 3 3 3"/></svg>'
  };
  // Hover and touch state lives here, not in the page, so redrawing a screen keeps it.
  var SIDE = { peek: false, open: false, hush: false, tOpen: 0, tShut: 0 };
  function sideEl() { return document.getElementById('erp-side'); }
  function sideFrame() { return document.querySelector('.kd-shell.erp-frame'); }
  function sideSync() {
    var el = sideEl(), fr = sideFrame(); if (!el || !fr) return;
    var over = (SIDE.peek || SIDE.open) && erpMini();
    el.classList.toggle('peek', over);
    fr.classList.toggle('side-over', over);
    var tog = el.querySelector('.erp-tog');
    if (tog && erpMini()) {
      tog.setAttribute('aria-expanded', String(over));
      if (SIDE.open) { tog.innerHTML = SIDE_ICON.fold; tog.setAttribute('aria-label', 'Close the list'); tog.setAttribute('data-tip', 'Close the list'); }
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
      '<main class="erp-main"><header class="erp-head"><h1 class="erp-h1" tabindex="-1">' + esc(ws === 'home' ? hello + (who ? ', ' + who.split(' ')[0] : '') : name) + '</h1>' +
      '<p class="erp-date">' + esc(S.settings.shop.name) + ' · ' + esc(fmtDate(new Date().toISOString())) + '</p></header>' +
      wsBody(ws, st, prev, counts) + '</main></div>' + navHtml('home');
  }
  SCREENS.home = function () { return dashOn() ? homeWs() : homeClassic(); };
