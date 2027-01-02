  // ---------- Table management (owner 2 Jan 2027) ----------
  // "All table related stuff in one table management system. Sub branches: table entry, table QR, custom table
  // designs, and other table stuff. Anywhere else, delete it and put it here." One screen, reached from Settings,
  // the computer sidebar, the Tables screen (Manage) and the shortcuts. The separate Settings rows for Tables and
  // areas, Table QR ordering, QR orders and Reservations, and the sidebar rows for QR designs and Table waiters,
  // are gone; the switches for phone check and guest details moved here from QR orders.
  // Live work (the Tables floor, QR orders, Reservations) stays where staff serve from; this screen links to it.
  SCREEN_PERM.tableMgmt = 'tables';
  SCREEN_PERM.tableGuard = 'settings';
  if (typeof SCREEN_NAME !== 'undefined') { SCREEN_NAME.tableMgmt = 'Table management'; SCREEN_NAME.tableGuard = 'Phone check and guest details'; }
  if (typeof WS_OF !== 'undefined') { WS_OF.tableMgmt = 'setup'; WS_OF.tableGuard = 'setup'; }
  if (typeof GROUP_OF !== 'undefined') { GROUP_OF.tableMgmt = 'shop'; GROUP_OF.tableGuard = 'shop'; }
  if (typeof SEARCH_PAGES !== 'undefined' && SEARCH_PAGES.indexOf('tableMgmt') < 0) SEARCH_PAGES.push('tableMgmt');
  function tmOk(screen) { return screenAllowed(screen) && !(typeof FEAT_PLAN !== 'undefined' && FEAT_PLAN[screen] && !featOK(screen)); }
  function tmMgr() { return can('settings') || (UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager')) || !staffMode(); }
  SCREENS.tableMgmt = function () {
    setTop('surface');
    var t = typeof tqr === 'function' ? tqr() : {}, live = typeof tqrLive === 'function' && tqrLive();
    var areas = (S.areas || []).length, tables = (S.tables || []).length;
    var d = typeof qsCfg === 'function' ? qsCfg() : null;
    var ts = typeof TS !== 'undefined' && TS.data ? TS.data : null, gd = typeof GD !== 'undefined' && GD.cfg ? GD.cfg : null;
    var onOff = function (v) { return v ? 'On' : 'Off'; };
    var row = function (o) { return o ? sgRow(o) : ''; };
    var setup = [
      tmOk('tablesSetup') ? row({ icon: 'grid', tone: 'violet', title: 'Tables and areas', sub: (tablesOn() ? 'On' : 'Off') + ' · ' + plural(tables, 'table', 'tables') + ' in ' + plural(areas, 'area', 'areas') + ' · add, rename, seats, barcode labels', act: 'goto', arg: 'tablesSetup' }) : '',
      tmOk('tableWaiters') && live ? row({ icon: 'users', tone: 'blue', title: 'Table waiters', sub: 'Who answers each table\u2019s calls; the manager after 2 minutes', act: 'goto', arg: 'tableWaiters' }) : ''
    ].join('');
    var qr = can('settings') ? [
      row({ icon: 'qr', tone: 'green', title: 'Table QR ordering', sub: t.on && t.version ? (t.mode === 'pay_first' ? 'On · customers pay first' : 'On · staff accepts each order') + ' · publish menu and tables' : 'Off · customers order from their own phone', act: 'tqrOpen', arg: '' }),
      d ? row({ icon: 'grid', tone: 'violet', title: 'Table QR designs', sub: 'Your design: ' + esc((QS_TPL[qsTableTpl(d)] || {}).name || 'Tent card') + ' · colours, dots, logo, print on A4', act: 'qrStudio', arg: '' }) : '',
      tablesOn() && tables ? row({ icon: 'printer', tone: 'amber', title: 'Menu-link table cards', sub: 'Cards that open your own menu website, one per table', act: 'tableCards', arg: '' }) : '',
      live ? row({ icon: 'lock', tone: 'blue', title: 'Phone check and guest details', sub: 'Check phones ' + onOff(ts && ts.checkPhones) + ' · Guest details ' + onOff(gd && gd.askGuest) + (gd && gd.guestOtp ? ' · SMS code on' : ''), act: 'goto', arg: 'tableGuard' }) : ''
    ].join('') : '';
    var daily = [
      tmOk('tables') ? row({ icon: 'dinein', tone: 'grey', title: 'Tables (live)', sub: 'Who is sitting where, join and move tables', act: 'goto', arg: 'tables' }) : '',
      live && tmOk('tqrInbox') ? row({ icon: 'phone', tone: 'grey', title: 'QR orders', sub: 'Orders, calls and phones from the tables', act: 'goto', arg: 'tqrInbox' }) : '',
      tmOk('resv') ? row({ icon: 'calendar', tone: 'grey', title: 'Reservations', sub: 'Book tables ahead', act: 'goto', arg: 'resv' }) : '',
      live && tmMgr() && gd && !(typeof GD !== 'undefined' && GD.missing) ? row({ icon: 'users', tone: 'grey', title: 'Guests', sub: 'Names, mobiles and birthdays from the table QR', act: 'gdGuests', arg: '' }) : ''
    ].join('');
    var body = (setup ? sgHead('Tables') + sgGroup(setup) : '') + (qr ? sgHead('QR at the table') + sgGroup(qr) : '') + (daily ? sgHead('Every day') + sgGroup(daily) : '');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Table management</h1></div>' +
      '<div class="content zs-wrap tm-wrap"><p class="t2 tm-lead">Everything about your tables, in one place.</p>' + (body || '<p class="empty">Nothing here for your role. Ask the owner or a manager.</p>') + '</div></div>';
  };
  // Phone check and guest details: the switches that used to sit on the QR orders screen.
  SCREENS.tableGuard = function () {
    setTop('surface');
    if (typeof tsPoll === 'function' && !(TS && TS.data)) setTimeout(tsPoll, 0);
    if (typeof gdPoll === 'function' && !(GD && GD.cfg)) setTimeout(gdPoll, 0);
    var a = typeof tsSwitch === 'function' ? tsSwitch() : '', b = typeof gdSwitches === 'function' ? gdSwitches() : '';
    var guests = b && tmMgr() ? '<button class="btn btn-soft block tm-guests" data-act="gdGuests">' + ic('users', 18, 2) + 'Guests</button>' : '';
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Phone check and guest details</h1></div>' +
      '<div class="content tm-guard">' +
        (a ? '<section class="ts-wrap" aria-label="Phones at the table"><h2 class="tc-h">Phones at the table</h2>' + a + '</section>' : '') +
        (b ? '<section class="ts-wrap gd-wrap" aria-label="Guest details"><h2 class="tc-h">Guest details</h2>' + b + guests + '</section>' : '') +
        (!a && !b ? '<p class="t2">Loading… If this stays empty, switch on Table QR ordering first, and make sure the latest KIRO update is on the server.</p>' : '') +
      '</div></div>';
  };
  window.__kiroTm = { ok: true };
