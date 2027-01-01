  // ---------- staff, permissions, expenses, credit book ----------
  var ALL_PERMS = ['sell', 'kot', 'collect', 'void', 'discount', 'bills', 'billsToday', 'tables', 'kitchen', 'expenses', 'credit', 'reports', 'menu', 'settings', 'staff', 'backup', 'home', 'online', 'count'];
  var PERMS = {
    owner: ALL_PERMS, manager: ALL_PERMS,
    cashier: ['sell', 'kot', 'collect', 'discount', 'bills', 'tables', 'kitchen', 'expenses', 'credit', 'home', 'online'],
    waiter: ['sell', 'kot', 'tables'],  // no Home page: waiters work from Tables
    kitchen: ['kitchen'],
    // Phase 1 (26 Dec 2026): three roles with the least they need. The server checks the same (kiro-database 0022).
    accountant: ['home', 'bills', 'billsAll', 'reports', 'expenses', 'credit'],  // the books: no billing, no taking payment
    auditor: ['home', 'bills', 'billsAll', 'reports'],                          // looks at everything, changes nothing (viewOnly)
    inventory: ['menu', 'count'],                                                // dishes, prices and stock
    member: []  // team member with no app login: attendance and pay only (owner request 7 Dec 2026)
  };
  // What each role can see and do. The owner can switch these on and off per role (owner request 27 Nov 2026).
  // The owner always has everything, so the shop can never be locked out.
  function rolePerms(role) {
    if (role === 'owner') return ALL_PERMS;
    var c = S.settings && S.settings.rolePerms && S.settings.rolePerms[role];
    return c ? c : (PERMS[role] || []);
  }
  var PERM_INFO = [
    ['home', 'home', 'Home and today’s sales'], ['sell', 'plus', 'Take orders'], ['kot', 'pot', 'Send orders to the kitchen (KOT)'],
    ['takeaway', 'bag', 'Takeaway and delivery orders'], ['collect', 'cash', 'Take payment'], ['discount', 'receipt', 'Give discounts'], ['void', 'alert', 'Void (cancel) bills'],
    ['bills', 'clock', 'Bills and History'], ['billsToday', 'clock', 'Today’s bills only (no History)'], ['tables', 'grid', 'Tables'], ['kitchen', 'pot', 'Kitchen screen'],
    ['expenses', 'wallet', 'Expenses'], ['credit', 'book', 'Credit book'], ['online', 'bag', 'Online orders (delivery apps)'],
    ['reports', 'chart', 'Reports, accounts and day close'], ['menu', 'pencil', 'Change menu, prices and stock'], ['count', 'check', 'Count stock (with the count report)'],
    ['staff', 'userplus', 'Add and remove staff'], ['settings', 'gear', 'Settings'], ['backup', 'refresh', 'Backups']
  ];
  var ROLE_LABEL = { owner: 'Owner', manager: 'Manager', cashier: 'Cashier', waiter: 'Captain', kitchen: 'Kitchen', accountant: 'Accountant', auditor: 'Auditor', inventory: 'Inventory manager', member: 'Team member' };
  var SCREEN_PERM = { onboard: 'settings', printers: 'settings', billDesign: 'settings', orders: 'bills', rpt: 'reports', stations: 'settings', branches: 'settings', home: 'home', shortcuts: 'home', reminders: 'credit', tables: 'tables', order: 'sell', collect: 'collect', paid: 'collect', kitchen: 'kitchen', bills: 'bills', history: 'billsAll', reports: 'reports', money: 'reports', closeday: 'reports', activity: 'reports', expenses: 'expenses', credit: 'credit', online: 'online', partnerOrder: 'online', google: 'settings', colours: 'settings', language: 'settings', moreGroup: 'settings', menu: 'menu', tablesSetup: 'menu', shop: 'settings', upi: 'settings', counter: 'settings', pinSetup: 'settings', restore: 'backup', staff: 'staff', person: 'staff', payroll: 'staff', nfc: 'staff', ledger: 'reports', stock: 'menu', stockCount: 'count', accounts: 'reports' };
  var EXPENSE_CATS = ['Raw materials (milk, flour, vegetables)', 'Gas and fuel', 'Electricity and water', 'Staff wages', 'Rent', 'Packaging', 'Cleaning', 'Repairs', 'Other'];
  var EXP_METHODS = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank', other: 'Other' };

  function staffMode() { return !!(S.staff && S.staff.length); }
  // An auditor looks and changes nothing: every save from that sign-in is refused (persist and saveAll check this).
  function viewOnly() { return staffMode() && !!UI.user && UI.user.role === 'auditor'; }
  // People who sign in to the app. Team members (no login) are not counted in the plan's user limit.
  function loginStaff() { return (S.staff || []).filter(function (x) { return x.role !== 'member'; }); }
  function jobText(st) { return st.role === 'member' ? (st.job ? esc(st.job) : 'Team member') + ' · no login' : (ROLE_LABEL[st.role] || ''); }
  function kitchenOn() { return !(S.settings && S.settings.kitchenOn === false); }
  // Would this person see Kitchen if it were switched on? (role and plan only)
  function roleAllowsKitchen() { var k = S.settings.kitchenOn; S.settings.kitchenOn = true; try { return can('kitchen'); } finally { S.settings.kitchenOn = k; } }
  // Tables on/off (owner request 1 Dec 2026): off = takeaway / counter shop, no Tables tab, no dine-in.
  function tablesOn() { return !(S.settings && S.settings.tablesOn === false); }
  // Which plan each permission needs. Starter shows only billing, dishes and expenses; the rest appears after an upgrade.
  var PERM_PLAN = { online: 'pro' }; // Standard has billing, tables, kitchen, stock, reports and staff; Pro adds the rest (27 Nov 2026)
  // Takeaway and delivery for staff (owner request 7 Dec 2026): on unless the owner switches it off for a role.
  // Kept apart from the role lists so roles saved before this setting keep takeaway.
  function canTakeaway() {
    if (!staffMode() || !UI.user || UI.user.role === 'owner' || !tablesOn()) return true;
    return !((S.settings.takeawayOff || {})[UI.user.role]);
  }
  function can(p) {
    if (PERM_PLAN[p] && S.settings && typeof featOK === 'function' && !UI.cloud && effPlan().rank < planByCode(PERM_PLAN[p]).rank) return false;
    // With Kitchen and KOT switched off, nothing kitchen-related shows for anyone (Send KOT, Kitchen screen, shortcut).
    if ((p === 'kot' || p === 'kitchen') && !kitchenOn()) return false;
    if (p === 'tables' && !tablesOn()) return false;
    if (!staffMode()) return true;
    if (!UI.user) return false;
    var rp = rolePerms(UI.user.role);
    // "Today's bills only" opens Bills and History, limited to today (owner request 1 Dec 2026).
    if (p === 'bills' && rp.indexOf('billsToday') >= 0) return true;
    // History (all days) needs the full "Bills and History" permission (owner, 1 Dec 2026: the today option is not for History).
    if (p === 'billsAll') return rp.indexOf('bills') >= 0;
    return rp.indexOf(p) >= 0;
  }
  function billsTodayOnly() {
    if (!staffMode() || !UI.user || UI.user.role === 'owner') return false;
    var rp = rolePerms(UI.user.role); return rp.indexOf('billsToday') >= 0 && rp.indexOf('bills') < 0;
  }
  function need(p, msg) {
    if (can(p)) return true;
    toast(msg);
    return false;
  }
  // Gives the waiter an empty bill to work on (reuses one that is still empty).
  function freshWaiterBill() {
    var cur = curOrder();
    if (cur && cur.status === 'open' && !cur.lines.length && !cur.kots.length) return;
    var nb = newOrder(canTakeaway() ? 'takeaway' : 'dine_in', null); UI.orderId = nb.id; UI.cat = 'all'; UI.q = '';
  }
  function homeFor() {
    if (!staffMode()) return 'home';
    if (!UI.user) return 'signin';
    var pref = { waiter: 'tables', kitchen: 'kitchen' }[UI.user.role] || 'home';
    // Waiter with tables switched off: open a new bill straight away, with all dishes and prices (owner request 1 Dec 2026).
    if (pref === 'tables' && !tablesOn() && can('sell')) return 'order';
    var order = [pref, 'home', 'tables', 'kitchen', 'bills', 'expenses', 'credit', 'reports'];
    for (var i = 0; i < order.length; i++) if (screenAllowed(order[i])) return order[i];
    return 'more';
  }
  function screenAllowed(s) {
    if (s === 'kitchen' && !kitchenOn()) return false;
    if (!S.settings && ['welcome', 'joinQr', 'haveAccount', 'restore', 'setup'].indexOf(s) >= 0) return true;
    if (!staffMode() || ['signin', 'welcome', 'haveAccount', 'setup', 'loading', 'cloudSignin', 'cloudShop', 'locked', 'plan'].indexOf(s) >= 0) return true;
    if (!UI.user) return false;
    if (s === 'person' && UI.personId === UI.user.id) return true; // everyone may see their own details
    if (!(s in SCREEN_PERM)) return true;
    return can(SCREEN_PERM[s]);
  }
  function allowedRoles() {
    if (!staffMode()) return ['owner'];
    if (UI.user && UI.user.role === 'owner') return ['owner', 'manager', 'cashier', 'waiter', 'kitchen', 'accountant', 'auditor', 'inventory', 'member'];
    return ['manager', 'cashier', 'waiter', 'kitchen', 'member'];
  }
  function hashStaff(salt, pin, stored) { return pinDigest('kiro-staff', salt, pin, stored); }
  function staffById(id) { for (var i = 0; i < S.staff.length; i++) if (S.staff[i].id === id) return S.staff[i]; return null; }
  // Who a credit sale belongs to: mobile number first, otherwise the name.
  function custKey(c) {
    var phone = String((c && c.phone) || '').trim();
    if (phone) return 'p:' + phone;
    var name = String((c && c.name) || '').trim().toLowerCase();
    return name ? 'n:' + name : '';
  }
  // Balances are worked out from the bills and repayments. Nothing is typed in by hand.
  function creditBook() {
    var map = {};
    S.orders.forEach(function (o) {
      if (!o.snapshot || o.status === 'void' || o.status === 'cancelled') return;
      o.payments.forEach(function (p) {
        if (p.method !== 'credit') return;
        var k = custKey(o.customer);
        if (!k) return;
        var r = map[k] = map[k] || { key: k, name: '', phone: '', owed: 0, sales: [], repays: [] };
        if (o.customer.name) r.name = o.customer.name;
        if (o.customer.phone) r.phone = o.customer.phone;
        r.owed += p.amountPaise;
        r.sales.push({ at: p.at, bill: o.invoiceNo, amountPaise: p.amountPaise });
      });
    });
    (S.ledger || []).forEach(function (e) {
      var r = map[e.key];
      if (!r) return;
      r.owed -= e.amountPaise;
      r.repays.push(e);
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.owed - a.owed; });
  }
  function creditPanel(o, due) {
    var key = custKey(o.customer);
    if (!key) {
      return '<div class="card"><p class="t1" style="margin:0">Credit needs the customer’s name or mobile number.</p><button class="btn btn-primary block" data-act="customer">Add customer</button><button class="btn btn-soft block" data-act="payMethod" data-arg="cash">Collect now instead</button></div>';
    }
    var r = creditBook().filter(function (x) { return x.key === key; })[0];
    var before = r ? r.owed : 0;
    return '<div class="card"><p class="t1" style="margin:0">Record ' + money(due) + ' as credit for ' + esc(o.customer.name || fmtPhone(o.customer.phone)) + '?</p>' +
      '<p class="t2" style="margin:0">They owe ' + money(before) + ' now, and will owe ' + money(before + due) + ' after this bill.</p>' +
      '<button class="btn btn-primary block" data-act="payCredit">Record as credit</button>' +
      '<button class="btn btn-soft block" data-act="payMethod" data-arg="cash">Collect now instead</button></div>';
  }
  ACT.payCredit = function () {
    var o = curOrder();
    var due = E.paymentState(billOf(o).total, o.payments).due;
    payThen(o, recordPayment(o, 'credit', due, {}));
  };

  // ----- expenses -----
  // ----- expenses and money summary -----
  function expCats() {
    return EXPENSE_CATS.concat((S.expenseCats || []).filter(function (c) { return EXPENSE_CATS.indexOf(c) < 0; }));
  }
  function expPaidTo(e) {
    return (S.expensePays || []).filter(function (p) { return p.expId === e.id; }).reduce(function (s, p) { return s + p.amountPaise; }, 0);
  }
  function expIsUnpaid(e) { return e.paid === false; }
  // Cash that really left the drawer for expenses: paid-in-cash expenses, plus cash paid later on "to pay" expenses.
  // An expense saved as "not paid yet" takes no cash until it is paid.
  function expCashOut(inWin) {
    var t = 0;
    (S.expenses || []).forEach(function (e) { if (e.method === 'cash' && !expIsUnpaid(e) && inWin(e.at) && inBranch(e)) t += e.amountPaise; });
    (S.expensePays || []).forEach(function (p) { if (p.method === 'cash' && inWin(p.at) && inBranch(p)) t += p.amountPaise; });
    return t;
  }
  function expOwed(e) { return expIsUnpaid(e) ? Math.max(0, e.amountPaise - expPaidTo(e)) : 0; }
  function earliestKey() {
    var keys = [todayKey()];
    S.orders.forEach(function (o) { if (o.billedAt) keys.push(dayKeyOf(o.billedAt)); });
    (S.expenses || []).forEach(function (e) { keys.push(dayKeyOf(e.at)); });
    return keys.sort()[0];
  }
  function rangeOf(f) {
    var tk = todayKey();
    if (f === 'custom') {
      var c = UI.custom || { from: tk, to: tk };
      return c.to < c.from ? { from: c.to, to: c.from } : { from: c.from, to: c.to };
    }
    var from = { today: tk, week: shiftDay(tk, -6), month: tk.slice(0, 8) + '01', all: earliestKey() }[f] || tk;
    return { from: from, to: tk };
  }
  function inRange(iso, r) { var d = dayKeyOf(iso); return d >= r.from && d <= r.to; }
  function rangeChips(f, action) {
    var chip = function (k, label) { return '<button class="chip" data-act="' + action + '" data-arg="' + k + '" aria-pressed="' + (f === k) + '">' + label + '</button>'; };
    var c = UI.custom || { from: todayKey(), to: todayKey() };
    return '<div class="chips" role="group" aria-label="Period">' + chip('today', 'Today') + chip('week', 'Last 7 days') + chip('month', 'This month') + chip('all', 'All') + chip('custom', 'Dates') + '</div>' +
      (f === 'custom' ? '<div class="rangebox"><label class="t2">From<input class="input" type="date" id="rng-from" value="' + c.from + '"></label><label class="t2">To<input class="input" type="date" id="rng-to" value="' + c.to + '"></label></div>' : '');
  }
  function methodOptions(sel) {
    return ['cash', 'upi', 'card', 'bank', 'other'].map(function (m) {
      return '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + EXP_METHODS[m] + '</option>';
    }).join('');
  }
  ACT.expFilter = function (el) { UI.expFilter = el.dataset.arg; render(); };
  ACT.expenseAdd = function () { if (!featOK('expenses')) return planLock('expenses'); openSheet('expense'); };
  ACT.expMethod = function (el) {
    var sel = document.getElementById('exp-method'); if (!sel) return;
    sel.value = el.dataset.arg;
    [].forEach.call(document.querySelectorAll('.exp-mc'), function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
  };
  ACT.setupReopen = function () { S.settings.onboarding.dismissed = false; persist([kvOp('settings')]); go('home'); };
  ACT.deskMenuCat = function (el) { UI.deskMenuCat = el.dataset.arg; render(); };
  // ----- profile options: one list for the computer menu and the phone sheet -----
  function profileRows() {
    var row = function (act, arg, icon, label) { return '<button class="pitem" role="menuitem" data-act="' + act + '" data-arg="' + arg + '">' + ic(icon, 18) + '<span>' + label + '</span></button>'; };
    var out = '';
    if (can('settings')) out += row('goto', 'shop', 'store', 'Business profile');
    if (can('settings')) out += row('goto', 'upi', 'qr', 'Payment methods');
    if (can('settings')) out += row('goto', 'counter', 'device', 'This counter and bill numbers');
    if (can('credit')) out += row('goto', 'reminders', 'bell', 'Payment reminders');
    if (can('home')) out += row('shortcutsEdit', '', 'list', 'Edit home shortcuts');
    out += row('goto', 'language', 'globe', 'Language');
    out += row('goto', 'colours', 'pencil', 'Colours and size');
    if (can('reports')) out += row('goto', 'activity', 'note', 'Activity log');
    if (can('reports')) out += row('backup', '', 'download', 'Download a backup');
    out += row('setupReopen', '', 'check', 'Show the setup guide');
    if (UI.cloud) out += row('goto', 'plan', 'lock', 'Plan and account');
    out += row('aboutKiro', '', 'note', 'About KIRO');
    if (staffMode() && UI.user) out += '<div class="psep"></div>' + row('goto', 'attendance', 'clock', 'Attendance and shifts') + row('signOut', '', 'lock', 'Sign out') + row('signOut', '', 'userplus', 'Sign in as someone else');
    return out;
  }
  ACT.aboutKiro = function () { toast('KIRO ' + APP_VERSION + '. Your data is saved on this device.'); };
  SHEETS.profileMenu = function () {
    return { title: S.settings.shop.name, body: '<div class="panel" role="menu" aria-label="Profile options">' + profileRows() + '</div>' };
  };

  // ----- payment reminders: messages are prepared here and sent by the owner, never automatically -----
  var REMINDER_TEXT = {
    en: {
      friendly: 'Hello {name}, a friendly reminder that ₹{amount} is pending at {shop}. Please pay when convenient.{upi} Thank you!',
      gentle: 'Hello {name}, your balance of ₹{amount} at {shop} is still pending. Could you please settle it when you can?{upi} Thank you for your support.'
    },
    hi: {
      friendly: 'नमस्ते {name}, {shop} पर ₹{amount} बकाया है। सुविधा अनुसार भुगतान कर दें।{upi} धन्यवाद!',
      gentle: 'नमस्ते {name}, {shop} पर आपका ₹{amount} का बकाया अभी बाकी है। जब संभव हो तो कृपया भुगतान कर दें।{upi} आपके सहयोग के लिए धन्यवाद।'
    },
    te: {
      friendly: 'నమస్కారం {name}, {shop} వద్ద ₹{amount} బకాయి ఉంది. అనుకూలంగా ఉన్నప్పుడు చెల్లించండి.{upi} ధన్యవాదాలు!',
      gentle: 'నమస్కారం {name}, {shop} వద్ద మీ ₹{amount} బకాయి ఇంకా ఉంది. వీలైనప్పుడు చెల్లించగలరా?{upi} మీ సహకారానికి ధన్యవాదాలు.'
    }
  };
  function reminderMessage(name, amountPaise, tone) {
    var lang = UI.remLang || S.settings.lang || 'en';
    var t = (REMINDER_TEXT[lang] || REMINDER_TEXT.en)[tone || 'friendly'];
    var upi = S.settings.pay.upiId ? ' UPI: ' + S.settings.pay.upiId + '.' : '';
    var out = t.replace('{name}', name || '').replace('{shop}', S.settings.shop.name).replace('{amount}', (amountPaise / 100).toFixed(2).replace(/\.00$/, '')).replace('{upi}', upi);
    return isIN() ? out : out.split('₹').join(CURSYM());
  }
  function whatsappLink(phone, text) {
    var digits = String(phone || '').replace(/\D/g, '').slice(-10);
    if (!/^[6-9][0-9]{9}$/.test(digits)) return '';
    return 'https://wa.me/' + waNum(digits) + '?text=' + encodeURIComponent(text);
  }
  ACT.remLang = function (el) { UI.remLang = el.dataset.arg; render(); };
  ACT.remTone = function (el) { UI.remTone = el.dataset.arg; render(); };
  ACT.remSend = function (el) {
    var n = el.dataset.arg;
    persist([auditOp('Reminder opened', 'For ' + n + ', sent by the owner in WhatsApp')]);
  };
  SCREENS.reminders = function () {
    setTop('surface');
    var lang = UI.remLang || S.settings.lang || 'en', tone = UI.remTone || 'friendly';
    var seg = function (act, cur, opts) {
      return '<div class="seg" role="group">' + opts.map(function (o) {
        return '<button data-act="' + act + '" data-arg="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + '</button>';
      }).join('') + '</div>';
    };
    var owed = creditBook().filter(function (x) { return x.owed > 0; }).sort(function (a, b) { return b.owed - a.owed; });
    var rows = owed.map(function (x) {
      var text = reminderMessage(x.name, x.owed, tone);
      var link = whatsappLink(x.phone, text);
      var action = link
        ? '<a class="btn btn-primary btn-sm" href="' + esc(link) + '" target="_blank" rel="noopener" data-act="remSend" data-arg="' + esc(x.name || x.phone) + '">Open in WhatsApp</a>'
        : '<span class="t2">No mobile number. Add it in the Credit book to send a reminder.</span>';
      return '<div class="li" style="align-items:flex-start"><span class="grow"><span class="t1">' + esc(x.name || 'Customer') + '</span>' +
        '<span class="t2">Owes ' + money(x.owed) + (x.phone ? ' · ' + esc(x.phone) : '') + '</span>' +
        '<span class="t2 rem-preview">“' + esc(text) + '”</span></span>' +
        '<span class="rem-action">' + action + '</span></div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Payment reminders</h1></div>' +
      '<div class="content">' +
      '<p class="hint" style="margin:0">You send each one from WhatsApp. Only to customers who agreed.</p>' +
      '<div class="field"><span class="flabel">Language of the message</span>' + seg('remLang', lang, [['en', 'English'], ['hi', 'हिन्दी'], ['te', 'తెలుగు']]) + '</div>' +
      '<div class="field"><span class="flabel">Kind of reminder</span>' + seg('remTone', tone, [['friendly', 'Friendly reminder'], ['gentle', 'Follow-up']]) + '</div>' +
      (rows ? '<div class="panel">' + rows + '</div>' : '<p class="empty">No customer owes you money right now.</p>') +
      '</div></div>' + navHtml('more');
  };
  function chanOf(o) { return o.platform ? (allChannels().some(function (c) { return c[0] === o.platform; }) ? o.platform : 'partner') : 'counter'; }
  ACT.chanBills = function (el) { UI.chanBills = el.dataset.arg; go('chanbills'); };
  SCREENS.chanbills = function () {
    setTop('surface');
    var id = UI.chanBills || 'counter', tk = todayKey();
    var card = allChannels().filter(function (c) { return c[0] === id; })[0] || allChannels()[0];
    var mine = S.orders.filter(function (o) { return (o.status === 'billed' || o.status === 'paid') && o.billedAt && dayKeyOf(o.billedAt) === tk && chanOf(o) === id; })
      .sort(function (a, b) { return a.billedAt < b.billedAt ? 1 : -1; });
    var sum = 0;
    var rows = mine.map(function (o) {
      var b = o.snapshot || billOf(o); sum += b.total;
      var time = new Date(o.billedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
      return '<div class="li"><span class="grow"><span class="t1">' + esc(o.invoiceNo || 'Bill') + ' · ' + moneyC(b.total) + '</span>' +
        '<span class="t2">' + esc(time) + (o.customer && o.customer.name ? ' · ' + esc(o.customer.name) : '') + ' · ' + (o.status === 'paid' ? 'Paid' : 'Billed') + '</span></span>' +
        '<button class="btn btn-soft btn-sm" data-act="printBill" data-arg="' + o.id + '">Receipt</button></div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>' + esc(card[1]) + ' bills today</h1></div>' +
      '<div class="content">' + (can('settings') ? '<button class="li ch-pic-row" data-act="chanPicsOpen">' + chanAv(id) + '<span class="grow"><span class="t1">Picture</span><span class="t2">' + (chanPic(id) ? 'Change or remove' : 'Add a picture for this channel') + '</span></span>' + ic('chevron', 18, 2) + '</button>' : '') + (id !== 'counter' && can('online') ? '<button class="btn btn-primary block" data-act="partnerNew" data-arg="' + esc(id) + '">' + ic('plus', 20, 2) + '<span>Add ' + esc(partnerName(id)) + ' order</span></button>' : '') + '<p class="t2" style="margin:0">' + mine.length + (mine.length === 1 ? ' bill' : ' bills') + ' · ' + moneyC(sum) + '</p>' +
      '<div class="panel">' + (rows || '<div class="li"><span class="grow"><span class="t2">No bills for this channel yet today.</span></span></div>') + '</div></div></div>' + navHtml('home');
  };
  ACT.chAdd = function () {
    var el = document.getElementById('ch-new'), name = ((el && el.value) || '').trim().slice(0, 30);
    if (!name) { toast('Type a channel name first.'); return; }
    var home = Object.assign({}, S.settings.home || {});
    var id = 'c' + Date.now().toString(36);
    home.customChannels = (home.customChannels || []).concat([{ id: id, name: name }]);
    home.channels = (home.channels || chanCards().map(function (c) { return c[0]; })).concat([id]);
    S.settings.home = home;
    UI.chDraft = (UI.chDraft || []).concat([id]);
    persist([kvOp('settings'), auditOp('Sales channel added', name)]);
    render(); toast('Channel added.');
  };
  ACT.billChannelPick = function () { openSheet('billChannel'); };
  ACT.billChannelSet = function (el) {
    var o = curOrder(); if (!o) return;
    if (el.dataset.arg) o.platform = el.dataset.arg; else delete o.platform;
    saveOrder(o); closeSheet(); render();
  };
  SHEETS.billChannel = function () {
    var o = curOrder(), cur = (o && o.platform) || '';
    var rows = [['', 'At the counter']].concat(allChannels().map(function (c) { return [c[0], c[1]]; })).map(function (r) {
      return '<button class="opt" role="radio" data-act="billChannelSet" data-arg="' + r[0] + '" aria-checked="' + (cur === r[0]) + '"><span>' + esc(r[1]) + '</span>' + (cur === r[0] ? ic('check', 18, 2.4) : '') + '</button>';
    }).join('');
    return { title: 'Sales channel', body: '<div class="optlist" role="radiogroup">' + rows + '</div>' };
  };
  ACT.rpP = function (el) { UI.rpP = el.dataset.arg; if (UI.sheet) closeSheet(true); render(); };
  // Reports: search any day or range (owner request 28 Nov 2026). Up to one year at a time, compared with the same number of days before.
  ACT.rpDate = function () { openSheet('rpDate'); };
  function rpQuick() {
    var t = todayKey(), ms = monthStart(t), lmEnd = shiftDay(ms, -1);
    return [['lastmonth', 'Last month', monthStart(lmEnd), lmEnd], ['d30', 'Last 30 days', shiftDay(t, -29), t], ['d90', 'Last 90 days', shiftDay(t, -89), t]];
  }
  SHEETS.rpDate = function () {
    var t = todayKey(), P = UI.rpP || 'today';
    var from = P === 'range' ? UI.rpFrom : P === 'yesterday' ? shiftDay(t, -1) : P === 'week' ? shiftDay(t, -6) : P === 'month' ? monthStart(t) : t;
    var to = P === 'range' ? UI.rpTo : P === 'yesterday' ? shiftDay(t, -1) : t;
    var mainPick = '<div class="optlist rp-opts" role="radiogroup" aria-label="Period">' + [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'Last 7 days'], ['month', 'This month']].map(function (x) {
      return '<button type="button" class="opt" role="radio" data-act="rpP" data-arg="' + x[0] + '" aria-checked="' + (P === x[0]) + '"><span>' + x[1] + '</span>' + (P === x[0] ? ic('check', 18, 2.4) : '') + '</button>'; }).join('') + '</div>';
    return { title: 'Show sales for', body: mainPick +   // phones too, now that the pill row is gone (owner 18 Dec 2026)
      '<form class="form bfs bfd" data-submit="rpDate" novalidate>' +
      '<div class="bfs-g"><h3 class="bfs-h">' + 'More' + '</h3><div class="bfs-chips" role="group" aria-label="Quick pick">' + rpQuick().map(function (q) {
        return '<button type="button" class="chip" data-act="rpQuick" data-arg="' + q[0] + '" aria-pressed="' + (P === 'range' && UI.rpFrom === q[2] && UI.rpTo === q[3]) + '">' + q[1] + '</button>'; }).join('') + '</div></div>' +
      '<div class="bfd-row">' + field('rd-from', 'From', '<input class="input" type="date" id="rd-from" max="' + t + '" value="' + from + '">') +
      field('rd-to', 'To', '<input class="input" type="date" id="rd-to" max="' + t + '" value="' + to + '">') + '</div>' +
      '<p class="t2 bfd-tip">For one day, pick the same date in both. Up to one year at a time.</p>' +
      '<div class="bfs-foot">' + (P === 'range' ? '<button type="button" class="btn btn-soft" data-act="rpDateClear">Back to today</button>' : '') +
      '<button class="btn btn-primary grow" type="submit">' + (DASH_MQ.matches ? 'Show these dates' : 'Show report') + '</button></div></form>' };
  };
  SUB.rpDate = function (form) {
    var a = form.querySelector('#rd-from').value, b = form.querySelector('#rd-to').value, t = todayKey();
    showErr('rd-from', ''); showErr('rd-to', '');
    if (!/^\d{4}-\d\d-\d\d$/.test(a)) return showErr('rd-from', 'Pick the first date.');
    if (!/^\d{4}-\d\d-\d\d$/.test(b)) return showErr('rd-to', 'Pick the last date.');
    if (a > t) return showErr('rd-from', 'This date has not come yet.');
    if (b > t) b = t;
    if (a > b) { var x = a; a = b; b = x; }
    if (shiftDay(a, 366) <= b) return showErr('rd-to', 'Pick up to one year at a time.');
    UI.rpFrom = a; UI.rpTo = b; UI.rpP = 'range'; closeSheet(true); render();
  };
  ACT.rpQuick = function (el) {
    var q = rpQuick().filter(function (x) { return x[0] === el.dataset.arg; })[0];
    if (!q) return; UI.rpFrom = q[2]; UI.rpTo = q[3]; UI.rpP = 'range'; closeSheet(true); render();
  };
  ACT.rpDateClear = function () { UI.rpP = 'today'; UI.rpFrom = UI.rpTo = ''; closeSheet(true); render(); };
  SCREENS.msettings = function () { return SCREENS.more(); };
  ACT.rcSel = function (el) { var p = el.dataset.arg.split('|'); UI.rcSel = UI.rcSel || {}; UI.rcSel[p[0]] = +p[1]; render(); };
  ACT.chToggle = function (el) {
    var id = el.dataset.arg, d = (UI.chDraft || currentChannels().map(function (c) { return c[0]; })).slice(), i = d.indexOf(id);
    if (i >= 0) { if (d.length > 1) d.splice(i, 1); } else { d.push(id); }
    UI.chDraft = d; render();
  };
  ACT.chReset = function () { UI.chDraft = allChannels().map(function (c) { return c[0]; }); ACT.chSave(); };
  ACT.chSave = function () {
    var d = (UI.chDraft || []).filter(function (id) { return allChannels().some(function (c) { return c[0] === id; }); });
    S.settings.home = Object.assign({}, S.settings.home || {}, { channels: d });
    UI.chDraft = null;
    persist([kvOp('settings'), auditOp('Sales channels changed', d.join(', '))]);
    go('home');
    toast('Channels saved.');
  };
  SCREENS.channels = function () {
    setTop('surface');
    var d = UI.chDraft || currentChannels().map(function (c) { return c[0]; });
    var rows = allChannels().map(function (c) {
      var on = d.indexOf(c[0]) >= 0;
      return '<div class="li"><span class="grow"><span class="t1">' + esc(c[1]) + '</span><span class="t2">' + esc(c[2]) + '</span></span>' +
        '<span class="tgl-l" aria-hidden="true">' + (on ? 'Shown' : 'Hidden') + '</span><button class="tgl" data-act="chToggle" data-arg="' + c[0] + '" role="switch" aria-checked="' + on + '" aria-label="Show ' + esc(c[1]) + ' on the home screen"><span class="tgl-k"></span></button></div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Sales channels</h1></div>' +
      '<div class="content"><p class="t2" style="margin:0">Choose which channels show on the home screen. At least one must stay on.</p>' +
      '<div class="panel">' + rows + '</div>' +
      '<div class="field"><input id="ch-new" class="input" maxlength="30" placeholder="New channel name, e.g. Uber Eats" autocomplete="off"></div><button class="btn btn-soft block" data-act="chAdd">Add channel</button><button class="btn btn-primary block" data-act="chSave">Save changes</button>' +
      '<button class="btn block" data-act="chReset">Show all channels</button></div></div>' + navHtml('home');
  };
  ACT.shortcutsEdit = function () { UI.scDraft = currentShortcuts().slice(); go('shortcuts'); };
  ACT.scAdd = function (el) { var d = (UI.scDraft || currentShortcuts()).slice(); if (d.indexOf(el.dataset.arg) < 0) d.push(el.dataset.arg); UI.scDraft = d; render(); };
  ACT.scRemove = function (el) { UI.scDraft = (UI.scDraft || currentShortcuts()).filter(function (x) { return x !== el.dataset.arg; }); render(); };
  ACT.scReset = function () { UI.scDraft = DEFAULT_SHORTCUTS.slice(); render(); };
  ACT.scSave = function () {
    S.settings.home = { shortcuts: (UI.scDraft || []).filter(function (id) { return !!SHORTCUTS[id]; }) };
    UI.scDraft = null;
    persist([kvOp('settings'), auditOp('Home shortcuts changed', S.settings.home.shortcuts.join(', '))]);
    go('home');
    toast('Shortcuts saved.');
  };
  SCREENS.shortcuts = function () {
    // iPhone-style editing: red minus to remove, drag the three-line handle to move, green plus to add.
    setTop('surface');
    var inPlan = function (id) { var x = SHORTCUTS[id]; return id !== 'newBill' && id !== 'bills' && !(x && x.act === 'goto' && FEAT_PLAN[x.arg] && !featOK(x.arg)); };
    var d = (UI.scDraft || currentShortcuts()).filter(inPlan);
    var pic = function (id) { return '<span class="se-pic" style="--k:' + (HSC_COLOURS[id] || '#64748B') + '">' + ic(SHORTCUTS[id].icon, 20, 2) + '</span>'; };
    var row = function (id) {
      var lab = esc(SHORTCUTS[id].label);
      return '<div class="se-row" data-id="' + id + '"><button class="se-del" data-act="scRemove" data-arg="' + id + '" aria-label="Remove ' + lab + '"><i></i></button>' + pic(id) +
        '<span class="se-l">' + lab + '</span><span class="se-grip" aria-label="Drag to move ' + lab + '" role="button" tabindex="0"><i></i><i></i><i></i></span></div>';
    };
    // Two lists, like Home: Operations and Accounting. Each shortcut is dragged within its own list.
    var opsIds = d.filter(function (id) { return ACCT_SC.indexOf(id) < 0; }), accIds = d.filter(function (id) { return ACCT_SC.indexOf(id) >= 0; });
    var rows = (opsIds.length ? '<h2 class="se-h">Operations</h2><div class="se-list se-drop">' + opsIds.map(row).join('') + '</div>' : '') +
      (accIds.length ? '<h2 class="se-h">Accounting</h2><div class="se-list se-drop">' + accIds.map(row).join('') + '</div>' : '');
    var add = Object.keys(SHORTCUTS).filter(function (id) { return id !== 'upi' && d.indexOf(id) < 0 && can(SHORTCUTS[id].perm) && inPlan(id); }).map(function (id) {
      var lab = esc(SHORTCUTS[id].label);
      return '<button class="se-row se-addrow" data-act="scAdd" data-arg="' + id + '"><span class="se-add" aria-hidden="true"><i></i></span>' + pic(id) + '<span class="se-l">' + lab + '</span></button>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Edit shortcuts</h1><button class="se-done" data-act="scSave">Done</button></div>' +
      '<div class="content se-content" id="se-list">' +
      (rows || '<p class="empty">No shortcuts yet. Add some below.</p>') +
      '<p class="se-hint">Tap <b class="se-red">−</b> to remove. Hold <b>≡</b> and drag to move.</p>' +
      (add ? '<h2 class="se-h">More shortcuts</h2><div class="se-list">' + add + '</div>' : '') +
      '<button class="se-reset" data-act="scReset">Reset to the standard shortcuts</button></div></div>' + navHtml('home');
  };
  // Drag to reorder: hold the handle, move the row, let go to drop it.
  (function () {
    var drag = null;
    document.addEventListener('pointerdown', function (ev) {
      var g = ev.target.closest && ev.target.closest('.se-grip'); if (!g) return;
      var row = g.closest('.se-row'), list = row.parentNode;
      ev.preventDefault();
      drag = { row: row, list: list, y0: ev.clientY, id: ev.pointerId };
      try { g.setPointerCapture(ev.pointerId); } catch (e) {}
      row.classList.add('se-dragging');
    });
    document.addEventListener('pointermove', function (ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      ev.preventDefault();
      var row = drag.row, list = drag.list, dy = ev.clientY - drag.y0;
      row.style.transform = 'translateY(' + dy + 'px)';
      var mid = row.getBoundingClientRect().top + row.offsetHeight / 2;
      var sibs = [].slice.call(list.children).filter(function (r) { return r !== row; });
      var idx = sibs.filter(function (r) { var q = r.getBoundingClientRect(); return q.top + q.height / 2 < mid; }).length;
      var cur = [].slice.call(list.children).indexOf(row);
      if (idx !== cur) {
        var t0 = row.getBoundingClientRect().top;
        list.insertBefore(row, sibs[idx] || null);
        drag.y0 += row.getBoundingClientRect().top - t0 + (ev.clientY - drag.y0 - (ev.clientY - drag.y0));
        row.style.transform = 'translateY(' + (ev.clientY - drag.y0) + 'px)';
      }
    }, { passive: false });
    var end = function (ev) {
      if (!drag || (ev && ev.pointerId !== drag.id)) return;
      var list = drag.list; drag.row.style.transform = ''; drag.row.classList.remove('se-dragging'); drag = null;
      var prev = UI.scDraft || currentShortcuts(), shown = [].slice.call(document.querySelectorAll('.se-drop .se-row[data-id]')).map(function (r) { return r.getAttribute('data-id'); });
      // Shortcuts hidden by the plan are kept at the end, so they come back after an upgrade.
      UI.scDraft = shown.concat(prev.filter(function (id) { return shown.indexOf(id) < 0 && id !== 'newBill'; }));
      render();
    };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  })();
  ACT.expPayOpen = function (el) { openSheet('expPay', { expId: el.dataset.arg }); };
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || (t.id !== 'rng-from' && t.id !== 'rng-to')) return;
    var c = UI.custom || { from: todayKey(), to: todayKey() };
    if (t.id === 'rng-from') c.from = t.value || c.from; else c.to = t.value || c.to;
    UI.custom = c; render();
  });

  SCREENS.expenses = function () {
    setTop('surface');
    var f = UI.expFilter || 'today';
    var r = rangeOf(f);
    var all = (S.expenses || []).filter(inBranch);
    var rows = all.filter(function (e) { return inRange(e.at, r); }).sort(function (x, y) { return x.at < y.at ? -1 : 1; });
    var incurred = 0, cats = {}, run = 0;
    var running = rows.map(function (e) { run += e.amountPaise; incurred += e.amountPaise; cats[e.category] = (cats[e.category] || 0) + e.amountPaise; return { e: e, run: run }; });
    var paidOut = rows.reduce(function (s, e) { return s + (expIsUnpaid(e) ? 0 : e.amountPaise); }, 0) +
      (S.expensePays || []).filter(function (p) { return inRange(p.at, r); }).reduce(function (s, p) { return s + p.amountPaise; }, 0);
    var toPay = all.reduce(function (s, e) { return s + expOwed(e); }, 0);
    var catRows = Object.keys(cats).sort(function (x, y) { return cats[y] - cats[x]; }).map(function (k) {
      return '<div class="sumrow"><span>' + esc(k) + '</span><span>' + money(cats[k]) + '</span></div>';
    }).join('');
    var lines = running.map(function (x) {
      var e = x.e, owed = expOwed(e);
      var status = !expIsUnpaid(e) ? 'Paid · ' + esc(EXP_METHODS[e.method] || '') : (owed ? 'Still to pay ' + money(owed) : 'Paid later, now settled');
      return '<div class="li" style="align-items:flex-start"><span class="grow"><span class="t1">' + esc(e.category) + '</span>' +
        '<span class="t2">' + fmtDate(e.at) + ', ' + fmtTime(e.at) + (e.supplier ? ' · ' + esc(e.supplier) : '') + (e.note ? ' · ' + esc(e.note) : '') + '</span>' +
        '<span class="t2">' + status + '</span></span>' +
        '<span style="display:flex;flex-direction:column;align-items:flex-end;gap:6px"><span class="amt">' + money(e.amountPaise) + '</span><span class="t2">Balance ' + money(x.run) + '</span>' +
        (owed && can('expenses') ? '<button class="btn btn-sm" data-act="expPayOpen" data-arg="' + esc(e.id) + '">Record payment</button>' : '') + delLink('expense', e.id) + '</span></div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Expenses</h1></div>' +
      rangeChips(f, 'expFilter') +
      '<div class="content">' +
      '<div class="card"><span class="t2">Expenses for this period</span><span style="font-size:30px;font-weight:700">' + money(incurred) + '</span>' +
      '<span class="t2">' + rows.length + (rows.length === 1 ? ' entry' : ' entries') + ' · Paid out ' + money(paidOut) + ' · Still to pay, all time ' + money(toPay) + '</span>' +
      (catRows ? '<div class="dash"></div>' + catRows : '') + '</div>' +
      (can('expenses') ? '<button class="btn btn-primary block" data-act="expenseAdd">' + ic('plus', 20, 2.2) + 'Add an expense</button>' : '') +
      // Empty line, "See Accounts summary" and the long note removed (owner 20 Dec 2026).
      (lines ? '<div class="panel">' + lines + '</div>' : '') +
      '</div></div>' + navHtml('');
  };

  // Staff wages paid to a named employee (owner request 6 Dec 2026): when the ledger is about wages or salary,
  // the form shows the team as big name buttons ("Paid to") in place of "Supplier or shop".
  var EXP_WAGE_RE = /wage|salar|staff pay|advance/i;
  function expStaffHtml() {
    var team = (S.staff || []).filter(function (st) { return st.role !== 'owner'; });
    var body = team.length ? '<div class="exp-staff-l" role="radiogroup" aria-label="Paid to">' + team.map(function (st) {
      return '<button type="button" class="exp-st" role="radio" aria-checked="false" data-act="expStaff" data-arg="' + esc(st.id) + '"><span class="es-av" aria-hidden="true">' + esc(initials(st.name)) + '</span><span class="es-t"><span class="es-n">' + esc(st.name) + '</span><span class="es-r">' + esc(ROLE_LABEL[st.role] || st.role) + '</span></span></button>';
    }).join('') + '</div>' : '<p class="hint exp-staff-none">Add your team in More, Staff, and their names show here.</p>';
    return '<div class="field exp-staff"><span class="flabel">Paid to</span>' + body + '<input type="hidden" id="exp-staff" value=""></div>';
  }
  ACT.expStaff = function (el) {
    var h = document.getElementById('exp-staff'); if (!h) return;
    var again = h.value === el.dataset.arg;
    h.value = again ? '' : el.dataset.arg;
    [].forEach.call(document.querySelectorAll('.exp-st'), function (b) { var on = !again && b === el; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
  };
