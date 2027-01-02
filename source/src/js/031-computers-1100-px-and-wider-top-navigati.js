  // ---------- computers (1100 px and wider): top navigation, search, notifications, profile, breadcrumbs ----------
  // Computer layout = a computer (owner 21 Dec 2026): decided by the device, not the window width (see the head script).
  function layoutFamily() { return window.__kiroLayout ? window.__kiroLayout.family() : 'phone'; }
  function layoutW() { return window.__kiroLayout ? window.__kiroLayout.width() : (window.innerWidth || 390); }
  function isDesk() { return layoutFamily() === 'desk'; }
  var DESK = { get matches() { return isDesk(); } };
  (function () {
    var t = null, again = function () { clearTimeout(t); t = setTimeout(function () { if (window.__kiroLayout && window.__kiroLayout.apply() && S.settings) { UI.profileOpen = false; render(); } }, 120); };
    window.addEventListener('resize', again); window.addEventListener('orientationchange', again);
  })();
  var NO_CHROME = ['loading', 'welcome', 'joinQr', 'haveAccount', 'setup', 'onboard', 'signin', 'cloudSignin', 'cloudShop', 'locked'];
  var GROUP_OF = { printers: 'shop', branches: 'shop', menu: 'shop', tablesSetup: 'shop', shop: 'shop', upi: 'shop', counter: 'shop', staff: 'team', pinSetup: 'team', language: 'look', colours: 'look', activity: 'data', errors: 'data', restore: 'data', plan: 'plan' };
  var GROUP_NAME = { shop: 'Shop', team: 'Team', look: 'Look', data: 'Data', plan: 'Plan' };
  var SCREEN_NAME = { orders: 'Orders', rpt: 'Report', msettings: 'Settings', home: 'Home', reminders: 'Payment reminders', order: 'New bill', collect: 'Collect payment', paid: 'Payment received', tables: 'Tables', kitchen: 'Kitchen', bills: 'Bills', reports: 'Reports', closeday: 'Close day', money: 'Money summary', more: 'More', expenses: 'Expenses', credit: 'Credit book', online: 'Online orders', menu: 'Menu and stock', tablesSetup: 'Tables and areas', shop: 'Business profile', upi: 'Payment methods', counter: 'Counters and bill numbers', staff: 'Staff and PINs', attendance: 'Attendance and shifts', ledger: 'Company ledger', stock: 'Stock', stockCount: 'Count all stock', accounts: 'Accounts', person: 'Staff details', payroll: 'Salaries', nfc: 'NFC check-in', pinSetup: 'Manager PIN', language: 'Language', colours: 'Colours and size', activity: 'Activity log', errors: 'Error log', restore: 'Restore from a backup', plan: 'Plan' };
  function crumbTrail() {
    var s = UI.screen;
    // The trail starts at the person's own start screen: Home, or Tables for a waiter.
    var root = can('home') ? 'home' : homeFor();
    if (s === 'home' || s === root || !SCREEN_NAME[s] && s !== 'moreGroup') return [];
    var t = [[root === 'home' ? 'Home' : (SCREEN_NAME[root] || 'Tables'), 'nav', root]];
    if (s === 'collect' || s === 'paid') t.push(['New bill', '', '']);
    if (s === 'closeday') t.push(['Reports', 'nav', 'reports']);
    if (GROUP_OF[s] && isDesk()) t.push(['Settings', 'nav', 'msettings']);
    else if (s === 'moreGroup' || GROUP_OF[s]) {
      t.push(['More', 'moreGroup', '']);
      var g = s === 'moreGroup' ? UI.moreGroup : GROUP_OF[s];
      if (s === 'moreGroup') t.push([GROUP_NAME[g] || 'Settings', '', '']);
      else t.push([GROUP_NAME[g], 'moreGroup', g]);
    }
    if (s !== 'moreGroup') t.push([SCREEN_NAME[s], '', '']);
    return t;
  }
  // The left workspace list carries the main pages on a computer when it is shown (owner 26 Dec 2026: "add that
  // shortcuts left side, remove that top buttons"). Same rules as the old top links: role and plan.
  function deskLinksInSide() { return isDesk() && typeof dashOn === 'function' && dashOn(); }
  function deskLinkOk(key) {
    if (key === 'taxes') return can('settings') || can('menu') || can('reports');   // Office > Taxes (2 Jan 2027)
    if (key !== 'msettings' && !can(SCREEN_PERM[key] || key)) return false;
    return !(FEAT_PLAN[key] && !featOK(key));
  }
  function deskbarHtml() {
    if (!isDesk() || !S.settings || NO_CHROME.indexOf(UI.screen) >= 0) return '';
    if (staffMode() && (!UI.user || UI.user.role === 'kitchen')) return '';
    var cur = UI.screen === 'more' ? 'msettings' : UI.screen;
    var link = function (key, label) {
      if (key !== 'more' && key !== 'msettings' && !can(SCREEN_PERM[key] || key)) return '';
      // Pages outside the plan are not shown in the top bar (owner, 7 Dec 2026: Standard has no Reports or Accounts).
      if (FEAT_PLAN[key] && !featOK(key)) return '';
      return '<button class="dlink' + (key === 'msettings' ? ' dset' : '') + '" data-act="nav" data-arg="' + key + '"' + (cur === key ? ' aria-current="page"' : '') + '>' + (key === 'msettings' ? ic('gear', 18, 2) : '') + label + '</button>';
    };
    var alerts = notifCount();
    var who = UI.user ? UI.user.name : S.settings.shop.name;
    var role = UI.user ? ROLE_LABEL[UI.user.role] : 'Owner';
    var trail = crumbTrail();
    var crumbs = trail.length ? '<nav class="crumbs" aria-label="Breadcrumb"><ol>' + trail.map(function (c, i) {
      var last = i === trail.length - 1;
      return '<li>' + (last || !c[1] ? '<span' + (last ? ' aria-current="page"' : '') + '>' + esc(c[0]) + '</span>' : '<button class="crumb" data-act="' + c[1] + '" data-arg="' + c[2] + '">' + esc(c[0]) + '</button>') + '</li>';
    }).join('') + '</ol></nav>' : '';
    var menu = UI.profileOpen ? '<div class="pmenu" role="menu" aria-label="Profile menu"><div class="phead"><span class="t1">' + esc(who) + '</span><span class="t2">' + esc(role) + ' · ' + esc(S.settings.shop.name) + '</span></div>' + profileRows() + '</div>' : '';
    if (sideOn()) return deskSideHtml(cur, alerts);
    return '<header class="deskbar"><div class="dinner">' +
      // KIRO logo back in its regular place, at the left (owner request 1 Dec 2026, 11:44 pm).
      '<button class="dlogo" style="background:transparent!important;box-shadow:none!important;border:0!important" data-act="nav" data-arg="home" aria-label="KIRO home">' + kiroMark() + '</button>' +
      // Computers with the workspace list (owner 26 Dec 2026): these links moved to the left list, so the top row is empty.
      (deskLinksInSide() ? '' : '<div class="dlinks" role="navigation" aria-label="Main">' + link('home', 'Home') + link('tables', 'Tables') + link('orders', 'Orders' + (liveOrders().length ? ' <span class="dl-n">' + liveOrders().length + '</span>' : '')) + link('kitchen', 'Kitchen') + link('bills', 'Bills') + link('reports', 'Reports') + link('accounts', 'Accounts') + link('msettings', 'Settings') + '</div>') +
      '<div class="dright">' +
      '<button class="dicon drefresh' + (UI.refreshing ? ' spin' : '') + '" data-act="appRefresh" aria-label="Refresh: get the latest bills, orders and attendance' + (UI.lastRefresh ? '. Last updated ' + tFmt.format(new Date(UI.lastRefresh)) : '') + '">' + ic('refresh', 20, 2.2) + '</button>' +
      '<button class="dsearch" data-act="searchOpen" aria-keyshortcuts="Control+K" aria-label="Search dishes, bills and settings">' + ic('search', 18) + '<span>Search</span><kbd>Ctrl K</kbd></button>' +
      (can('sell') ? '<button class="btn btn-primary dnew" data-act="newBill">' + ic('plus', 18, 2.4) + 'New bill</button>' : '') +
      '<button class="dicon" data-act="alertsSheet" aria-label="Notifications' + (alerts ? ', ' + alerts + ' need attention' : '') + '">' + ic('bell', 22) + (alerts ? '<span class="dot" aria-hidden="true">' + alerts + '</span>' : '') + '</button>' +
      '</div>' +
      // The profile menu was removed: everything in it is on the More page.
      // Breadcrumb row removed (owner request 28 Nov 2026): the top links and the back arrow already show where you are.
      '</div></header>';
  }
  // PC and laptop: the top menu becomes a left sidebar with the KIRO logo in the top-left corner, and every
  // Home shortcut ("app") is a row in it instead of an icon tile (owner request 4 Dec 2026).
  // Only with a mouse and a wide screen; phones and tablets keep their own layout.
  var SIDE_MQ = { matches: false }; // owner 8 Dec 2026: laptops and desktops use the same top-bar view as iPad (no side rail)
  function sideOn() { return isDesk() && !!SIDE_MQ.matches; }
  // Rail labels sit level with their own icon (owner report 5 Dec 2026: the "Stock" label showed at the bottom corner).
  // The label is a fixed-position pseudo-element, so its height is set from the icon's place in the rail.
  function railTip(ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('header.dside [data-tip]') : null;
    if (!el) return;
    var rail = el.closest('.dinner'), y = el.offsetTop + el.offsetHeight / 2 - (rail ? rail.scrollTop : 0);
    el.style.setProperty('--tip-y', y + 'px');
  }
  document.addEventListener('mouseover', railTip, true);
  document.addEventListener('focusin', railTip, true);
  var SIDE_MAIN = [['home', 'Home', 'home'], ['tables', 'Tables', 'grid'], ['orders', 'Orders', 'bag'], ['kitchen', 'Kitchen', 'pot'], ['bills', 'Bills', 'receipt'], ['reports', 'Reports', 'chart'], ['accounts', 'Accounts', 'briefcase']];
  var SIDE_APP_IC = { online: 'bag', credit: 'book', expenses: 'wallet', menu: 'list', stock: 'box', closeday: 'moon', upi: 'qr' };
  function sideCounts() {
    var tk = todayKey(), kot = 0;
    S.orders.forEach(function (o) { if (o.status !== 'void' && o.status !== 'cancelled') o.kots.forEach(function (k) { if (k.day === tk && (k.status === 'new' || k.status === 'preparing')) kot++; }); });
    return { kitchen: kot, online: (S.online || []).filter(function (x) { return x.status === 'new'; }).length, menu: S.items.filter(function (i) { return i.active && !i.inStock; }).length };
  }
  function deskSideHtml(cur, alerts) {
    // Slim icon rail like the owner's reference (4 Dec 2026): logo on top, round icon buttons, Settings at the
    // bottom; the name of each button shows beside it on hover. Search, New bill, alerts and the owner sit in a top row.
    var counts = sideCounts();
    var tip = function (label) { return ' aria-label="' + esc(label) + '" data-tip="' + esc(label) + '"'; };
    var row = function (key, label, icon) {
      if (!can(SCREEN_PERM[key] || key)) return '';
      return '<button class="dlink" data-act="nav" data-arg="' + key + '"' + (cur === key ? ' aria-current="page"' : '') + tip(label) + '>' + ic(icon, 22, 2) + '</button>';
    };
    var inMain = SIDE_MAIN.map(function (m) { return m[0]; });
    var apps = currentShortcuts().filter(function (id) { var d = SHORTCUTS[id]; return id !== 'newBill' && !(d.act === 'goto' && inMain.indexOf(d.arg) >= 0); });
    var appRow = function (id) {
      var d = SHORTCUTS[id], n = counts[id] || 0, locked = d.act === 'goto' && FEAT_PLAN[d.arg] && !featOK(d.arg);
      var on = d.act === 'goto' && cur === d.arg;
      var label = d.label + (locked ? ' (not in your plan)' : n ? (id === 'menu' ? ', ' + n + ' sold out' : ', ' + n + ' waiting') : '');
      return '<button class="dapp" data-app="' + id + '" data-act="' + d.act + '"' + (d.arg ? ' data-arg="' + d.arg + '"' : '') + (on ? ' aria-current="page"' : '') + tip(label) + '>' + ic(SIDE_APP_IC[id] || d.icon, 22, 2) +
        (locked ? '<span class="ds-lock" aria-hidden="true">' + ic('lock', 11, 2.6) + '</span>' : n ? '<span class="ds-n' + (id === 'menu' ? ' warn' : '') + '" aria-hidden="true">' + n + '</span>' : '') + '</button>';
    };
    var who = UI.user ? UI.user.name : (S.settings.shop.owner || S.settings.shop.name);
    var role = UI.user ? ROLE_LABEL[UI.user.role] : 'Owner';
    return '<header class="deskbar dside"><div class="dinner">' +
      '<button class="dlogo" style="background:transparent!important;box-shadow:none!important;border:0!important" data-act="nav" data-arg="home" aria-label="KIRO home">' + kiroMark() + '</button>' +
      '<nav class="dlinks" aria-label="Main">' + SIDE_MAIN.map(function (m) { return row(m[0], m[1], m[2]); }).join('') + '</nav>' +
      (apps.length ? '<nav class="dapps" aria-label="Apps">' + apps.map(appRow).join('') + '</nav>' : '') +
      '<div class="dfoot">' + '<button class="dlink dset" data-act="nav" data-arg="msettings"' + (cur === 'msettings' ? ' aria-current="page"' : '') + tip('Settings') + '>' + ic('gear', 22, 2) + '</button></div>' +
      '</div></header>' +
      '<div class="dtop">' +
      '<button class="dicon drefresh' + (UI.refreshing ? ' spin' : '') + '" data-act="appRefresh" aria-label="Refresh: get the latest bills, orders and attendance' + (UI.lastRefresh ? '. Last updated ' + tFmt.format(new Date(UI.lastRefresh)) : '') + '">' + ic('refresh', 20, 2.2) + '</button>' +
      '<button class="dsearch" data-act="searchOpen" aria-keyshortcuts="Control+K" aria-label="Search dishes, bills and settings">' + ic('search', 18) + '<span>Search dishes, bills and settings</span><kbd>Ctrl K</kbd></button>' +
      '<span class="dt-gap"></span>' +
      (can('sell') ? '<button class="btn btn-primary dnew" data-act="newBill">' + ic('plus', 18, 2.4) + 'New bill</button>' : '') +
      '<button class="dicon dalerts" data-act="alertsSheet" aria-label="Notifications' + (alerts ? ', ' + alerts + ' need attention' : '') + '">' + ic('bell', 20, 2) + '<span class="dt-l">Alerts</span>' + (alerts ? '<span class="dt-n" aria-hidden="true">' + alerts + '</span>' : '') + '</button>' +
      '<button class="ds-who" data-act="nav" data-arg="msettings" aria-label="' + esc(who + ', ' + role + '. Open settings') + '"><span class="ds-av" aria-hidden="true">' + esc(String(who || 'K').trim().charAt(0).toUpperCase()) + '</span><span class="ds-wt"><span class="ds-wn">' + esc(who) + '</span><span class="ds-wr">' + esc(role) + '</span></span></button>' +
      '</div>';
  }

  // Live bill beside the menu on computers, so the cashier sees every line while adding dishes.
  function liveBillHtml(o, bill) {
    if (!isDesk()) return '';
    var lines = liveLines(o);
    if (!lines.length) return '<div class="bill-live"><p class="t2" style="margin:0"></p></div>';
    return '<div class="bill-live" aria-label="Bill so far"><div class="bl-head">' + (o.type === 'dine_in' && o.tableId ? '<button type="button" class="bl-tbl" data-act="pickTable" aria-label="' + esc(whereOf(o)) + '. Change table or start a new bill on this table"><span class="t1">' + esc(whereOf(o)) + (o.token ? ' · ' + esc(tokenOf(o)) : '') + '</span><span class="bl-tbl-go">Table options' + ic('chevron', 16, 2.4) + '</span></button>' : '<span class="t1">Bill · ' + esc(whereOf(o)) + '</span>') + '</div><div class="bl-lines">' + lines.map(function (l, i) {
      return '<div class="bl-line"><span class="grow"><span class="t1" style="display:flex;align-items:center;gap:6px">' + mark(l.foodType) + esc(lineTitle(l)) + '</span><span class="t2">' + money(bill.lines[i].gross) + (l.kotNo ? ' · KOT ' + l.kotNo : '') + '</span>' + (l.pack ? '<span class="t2">' + esc(lineSub(l) || 'Full pack') + '</span><button type="button" class="link bl-pk" data-act="packChange" data-arg="' + l.id + '">Change items</button>' : '') + '</span>' +
        (l.unit === 'kg' ? '<span class="t2">' + E.qtyLabel(l) + '</span>' : '<span class="stepper sm"><button data-act="lineMinus" data-arg="' + l.id + '" aria-label="One less ' + esc(lineTitle(l)) + '">' + ic('minus', 16, 2.2) + '</button><span aria-label="Quantity">' + l.qty + '</span><button data-act="linePlus" data-arg="' + l.id + '" aria-label="One more ' + esc(lineTitle(l)) + '">' + ic('plus', 16, 2.2) + '</button></span>') + '</div>';
    }).join('') + '</div></div>'; // totals and tax live in View bill (owner 9 Dec 2026)
  }

  // Search everything: dishes, bills and settings pages. Opens with Ctrl+K (Cmd+K on Mac).
  var SEARCH_PAGES = ['home', 'tables', 'kitchen', 'bills', 'reports', 'closeday', 'expenses', 'credit', 'online', 'menu', 'tablesSetup', 'shop', 'upi', 'counter', 'staff', 'attendance', 'payroll', 'nfc', 'ledger', 'stock', 'accounts', 'pinSetup', 'language', 'colours', 'activity', 'errors', 'restore'];
  function searchResults(q) {
    q = (q || '').trim().toLowerCase();
    if (!q) return '<p class="t2" style="margin:0">Type a dish, a bill number, a customer or a setting.</p>';
    var out = [];
    S.items.filter(function (i) { return i.active && i.name.toLowerCase().indexOf(q) >= 0; }).slice(0, 5).forEach(function (i) {
      if (can('sell')) out.push('<button class="li" data-act="gsDish" data-arg="' + esc(i.name) + '"><span class="aic info" aria-hidden="true">' + ic('list', 20) + '</span><span class="grow"><span class="t1">' + esc(i.name) + '</span><span class="t2">Dish · start a bill with it</span></span></button>');
    });
    S.orders.filter(function (o) {
      return o.invoiceNo && ((o.invoiceNo || '').toLowerCase().indexOf(q) >= 0 || (o.customer.name || '').toLowerCase().indexOf(q) >= 0 || (o.customer.phone || '').indexOf(q) >= 0);
    }).slice(0, 5).forEach(function (o) {
      if (can('bills')) out.push('<button class="li" data-act="gsBill" data-arg="' + o.id + '"><span class="aic info" aria-hidden="true">' + ic('receipt', 20) + '</span><span class="grow"><span class="t1">' + esc(o.invoiceNo) + (o.customer.name ? ' · ' + esc(o.customer.name) : '') + '</span><span class="t2">Bill · ' + money(o.snapshot ? o.snapshot.total : 0) + '</span></span></button>');
    });
    SEARCH_PAGES.filter(function (k) { return SCREEN_NAME[k].toLowerCase().indexOf(q) >= 0 && screenAllowed(k); }).slice(0, 6).forEach(function (k) {
      out.push('<button class="li" data-act="gsPage" data-arg="' + k + '"><span class="aic info" aria-hidden="true">' + ic('chevron', 20) + '</span><span class="grow"><span class="t1">' + esc(SCREEN_NAME[k]) + '</span><span class="t2">Page</span></span></button>');
    });
    return out.length ? '<div class="panel">' + out.join('') + '</div>' : '<p class="t2" style="margin:0">Nothing matches “' + esc(q) + '”.</p>';
  }
  SHEETS.search = function () {
    return { autofocus: true, title: 'Search', body: '<div class="field"><label for="gs-q">Dishes, bills, customers or settings</label><input class="input" id="gs-q" type="search" autocomplete="off" placeholder="For example: dosa, A1/2627, Ravi, GST"></div><div id="gs-res" aria-live="polite">' + searchResults('') + '</div>' };
  };
  ACT.searchOpen = function () { UI.profileOpen = false; openSheet('search'); };
  ACT.gsDish = function (el) { closeSheet(true); ACT.newBill(); UI.q = el.dataset.arg; render(); };
  ACT.gsBill = function (el) { closeSheet(true); openSheet('billDetail', { orderId: el.dataset.arg }); };
  ACT.gsPage = function (el) { closeSheet(true); go(el.dataset.arg); };
  ACT.welcomeNew = function () { go('setup'); };
  ACT.welcomeHave = function () { if (CLOUD_OK) go('cloudSignin'); else go('haveAccount'); };
  ACT.welcomeBack = function () { UI.history = []; go('welcome', { noBack: true }); };