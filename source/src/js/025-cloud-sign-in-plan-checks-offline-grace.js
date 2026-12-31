  // ---------- cloud sign-in, plan checks, offline grace ----------
  var CLOUD = window.KIRO_CLOUD || { url: '', anonKey: '' };
  var CLOUD_OK = !!(CLOUD.url && CLOUD.anonKey);
  // Sign-in and reset codes sent by email or SMS. The online database sends 8 digits (Supabase: Authentication >
  // Email > OTP length). Codes of 6 to 10 digits are still accepted, so a change there never locks anyone out.
  var KIRO_CODE_LEN = 6;   // owner choice 28 Dec 2026 (Supabase: Email OTP length 6); 6 to 10 digits still accepted
  function kiroCodeOk(c) { return /^\d{6,10}$/.test(String(c || '')); }
  var SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
  var CLOUD_SCREENS = ['cloudSignin', 'cloudShop', 'locked', 'plan'];
  var sb = null;
  var CU = { step: 'phone', method: 'mobile', phone: '', email: '', msg: '', busy: false };
  UI.cloudUser = false;
  UI.cloud = null;

  function planActive(c) {
    return !!c && (c.status === 'trial' || c.status === 'active') && new Date(c.end).getTime() > Date.now();
  }
  function planName(code) {
    return { free: 'Free', starter: 'Basic', standard: 'Basic', growth: 'Pro', pro: 'Pro', custom: 'Custom' }[code] || code;
  }
  function loadSupabase() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve(window.supabase);
    return new Promise(function (res, rej) {
      var sc = document.createElement('script');
      sc.src = SUPABASE_JS;
      sc.onload = function () { res(window.supabase); };
      sc.onerror = function () { rej(new Error('Could not load the sign-in library. Check the internet connection.')); };
      document.head.appendChild(sc);
    });
  }
  function cloudClient() {
    if (sb) return Promise.resolve(sb);
    return loadSupabase().then(function (lib) {
      sb = lib.createClient(CLOUD.url, CLOUD.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
      return sb;
    });
  }
  function saveBilling(acc) {
    S.billing = acc;
    persist([{ store: 'kv', key: 'billing', value: acc }]);
  }
  // Loads the signed-in person's shop and plan from the server and remembers it for offline use.
  function cloudSignedIn(client) {
    return client.rpc('claim_staff').then(function () { return client.rpc('my_account'); }).then(function (r) {
      if (r.error) throw r.error;
      var acc = r.data;
      if (!acc) { UI.cloud = null; UI.screen = 'cloudShop'; render(); return; }
      UI.cloud = { plan: acc.plan, status: acc.status, end: acc.end, role: acc.role, company: acc.company };
      saveBilling(UI.cloud);
      if (!S.settings) ensureLocalShop(acc.company.name);
      UI.cloudUser = true;
      UI.screen = planActive(UI.cloud) ? homeFor() : 'locked';
      render();
    });
  }
  function ensureLocalShop(name) {
    S.settings = defaultSettings(name, '');
    S.taxRates = JSON.parse(JSON.stringify(DEFAULT_TAX));
    S.categories = []; S.items = []; S.areas = [{ id: 'ar-hall', name: 'Hall' }]; S.tables = [];
    persist(KV_KEYS.map(kvOp).concat([auditOp('Shop set up', name)]));
    applyTheme();
  }
  // Runs once at start. Signed in and online: fresh plan. Offline: the saved plan, until it ends.
  function startCloud() {
    return cloudClient().then(function (client) {
      return client.auth.getSession().then(function (r) {
        var session = r.data && r.data.session;
        if (!session) { UI.cloudUser = false; UI.screen = 'cloudSignin'; return; }
        UI.cloudUser = true;
        return cloudSignedIn(client).catch(function () {
          if (S.billing && S.billing.company) {
            UI.cloud = S.billing;
            UI.screen = planActive(UI.cloud) ? (S.settings ? homeFor() : 'setup') : 'locked';
          } else {
            UI.cloud = null;
            UI.screen = 'locked';
            UI.cloudMsg = 'Connect to the internet once to start this shop.';
          }
        });
      });
    }).catch(function (e) {
      UI.cloudUser = false; UI.screen = 'cloudSignin'; CU.msg = e.message;
    });
  }

  SCREENS.cloudSignin = function () {
    setTop('brand');
    var m = CU.method === 'email';
    var step;
    if (CU.step === 'phone') {
      step = (m
        ? field('cl-email', 'Email address', '<input class="input" id="cl-email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" value="' + esc(CU.email) + '">', 'We send a code to this email.')
        : field('cl-phone', 'Mobile number', '<div class="prefix"><span class="pre">+91</span><input class="input" id="cl-phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" value="' + esc(CU.phone) + '"></div>', 'We send a code by SMS.')) +
        '<button class="btn btn-primary block" type="submit"' + (CU.busy ? ' disabled' : '') + '>Send code</button>';
    } else {
      step = '<p class="t2" style="margin:0">Code sent to ' + esc(m ? CU.email : '+91 ' + CU.phone) + '.</p>' +
        field('cl-otp', KIRO_CODE_LEN + '-digit code', '<input class="input" id="cl-otp" inputmode="numeric" maxlength="10" autocomplete="one-time-code">') +
        '<button class="btn btn-primary block" type="submit"' + (CU.busy ? ' disabled' : '') + '>Sign in</button>' +
        '<button type="button" class="link" data-act="cloudChange">Use another ' + (m ? 'email' : 'number') + '</button>';
    }
    var toggle = '<div class="seg" role="group" aria-label="Sign in with" style="margin:0 16px">' +
      '<button type="button" data-act="cloudMethod" data-arg="mobile" aria-pressed="' + (!m) + '">Mobile number</button>' +
      '<button type="button" data-act="cloudMethod" data-arg="email" aria-pressed="' + m + '">Email</button></div>';
    return '<div class="screen">' + banner() +
      '<section class="setup-hero"><div class="logo logo-round" aria-hidden="true">' + kiroMark() + '</div><h1 tabindex="-1">Sign in to KIRO</h1><p>Sign in with your mobile number or email. Billing needs an active plan.</p></section>' +
      '<div style="padding-top:14px">' + toggle + '</div>' +
      '<form class="content form" data-submit="cloudSignin" novalidate>' + (CU.msg ? '<p class="err" role="alert">' + esc(CU.msg) + '</p>' : '') + step + '</form></div>';
  };
  ACT.cloudMethod = function (el) { CU.method = el.dataset.arg; CU.step = 'phone'; CU.msg = ''; render(); };
  ACT.cloudChange = function () { CU.step = 'phone'; CU.msg = ''; render(); };
  SUB.cloudSignin = function (form) {
    if (CU.busy) return;
    CU.msg = '';
    var m = CU.method === 'email';
    if (CU.step === 'phone') {
      var target;
      if (m) {
        var em = form.querySelector('#cl-email').value.trim().toLowerCase();
        showErr('cl-email', '');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return showErr('cl-email', 'Type a valid email address, like name@example.com.');
        CU.email = em; target = { email: em };
      } else {
        var phone = form.querySelector('#cl-phone').value.trim();
        showErr('cl-phone', '');
        if (!validPhone(phone)) return showErr('cl-phone', phoneErr('Type a 10 digit mobile number that starts with 6 to 9.'));
        CU.phone = phone; target = { phone: '+91' + phone };
      }
      CU.busy = true; render();
      cloudClient().then(function (client) {
        return client.auth.signInWithOtp(target);
      }).then(function (r) {
        CU.busy = false;
        if (r && r.error) { CU.msg = 'The code could not be sent. Check the ' + (m ? 'email' : 'number') + ' and try again.'; }
        else CU.step = 'otp';
        render();
      }).catch(function (e) { CU.busy = false; CU.msg = e.message || 'Could not send the code.'; render(); });
      return;
    }
    var code = form.querySelector('#cl-otp').value.trim();
    showErr('cl-otp', '');
    if (!kiroCodeOk(code)) return showErr('cl-otp', 'Type the ' + KIRO_CODE_LEN + '-digit code from the message.');
    var check = m ? { email: CU.email, token: code, type: 'email' } : { phone: '+91' + CU.phone, token: code, type: 'sms' };
    CU.busy = true; render();
    cloudClient().then(function (client) {
      return client.auth.verifyOtp(check).then(function (r) {
        if (r.error) throw new Error('Code is wrong or expired. Ask for a new code.');
        if (window.kiroSplash) window.kiroSplash('Opening your shop…');
        return cloudSignedIn(client);
      });
    }).then(function () { CU.busy = false; CU.step = 'phone'; CU.msg = ''; }, function (e) {
      CU.busy = false; CU.msg = e.message || 'Could not sign in.'; render();
    });
  };

  SCREENS.cloudShop = function () {
    setTop('surface');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><h1>Set up your shop</h1></div>' +
      '<form class="content form" data-submit="cloudShop" novalidate>' +
      '<p class="t2" style="margin:0">You get a 3-day free trial. You can add GST details now or later.</p>' +
      field('shop-name', 'Shop name', '<input class="input" id="shop-name" maxlength="80" autocomplete="organization">') +
      field('shop-gstin', 'GSTIN (optional)', '<input class="input" id="shop-gstin" maxlength="15" autocapitalize="characters" spellcheck="false">') +
      field('shop-fssai', 'FSSAI number (optional)', '<input class="input" id="shop-fssai" inputmode="numeric" maxlength="14">') +
      '<button class="btn btn-primary block" type="submit">Create shop</button>' +
      '<button type="button" class="link" data-act="cloudSignOut">Sign out</button></form></div>';
  };
  SUB.cloudShop = function (form) {
    var name = form.querySelector('#shop-name').value.trim();
    var gstin = form.querySelector('#shop-gstin').value.trim().toUpperCase();
    var fssai = form.querySelector('#shop-fssai').value.trim();
    showErr('shop-name', ''); showErr('shop-gstin', ''); showErr('shop-fssai', '');
    if (!name) return showErr('shop-name', 'Type the shop name.');
    if (gstin && !E.valid.gstin(gstin)) return showErr('shop-gstin', 'A GSTIN has 15 characters, like 29ABCDE1234F1Z5.');
    if (fssai && !E.valid.fssai(fssai)) return showErr('shop-fssai', 'The FSSAI number has 14 digits.');
    cloudClient().then(function (client) {
      // create_company_v2 (Dec 2026): one free trial per person, checked on the server. The old create_company is closed.
      return client.rpc('create_company_v2', { p: { name: name.slice(0, 80), country_code: 'IN', outlet_type: 'restaurant' } }).then(function (r) {
        if (r.error) throw r.error;
        if (gstin) S.settings.shop.gstin = gstin;
        if (fssai) S.settings.shop.fssai = fssai;
        if (gstin || fssai) persist([kvOp('settings')]);
        return cloudSignedIn(client);
      });
    }).catch(function (e) { toast(e.message || 'The shop could not be created.'); });
  };

  SCREENS.locked = function () {
    setTop('surface');
    var c = UI.cloud;
    var when = c && c.end ? fmtDate(c.end) : '';
    return '<div class="screen">' + banner() +
      '<section class="setup-hero"><div class="logo logo-round" aria-hidden="true">' + kiroMark() + '</div><h1 tabindex="-1">Your plan has ended</h1>' +
      '<p>' + (c ? esc(c.company.name) + ' · ' + esc(planName(c.plan)) + (when ? ', ended ' + esc(when) : '') : '') + '</p></section>' +
      '<div class="content"><div class="card"><p class="t1" style="margin:0">' + (UI.cloudMsg ? esc(UI.cloudMsg) : 'Renew your plan to keep billing.') + '</p>' +
      '<p class="t2" style="margin:0">Your saved bills and settings stay on this device. Nothing is deleted.</p>' +
      '<p class="t2" style="margin:0">Online renewal (UPI and cards) comes once the payment gateway is connected. Until then, contact KIRO support to renew.</p></div>' +
      '<button class="btn btn-soft block" data-act="cloudSignOut">Sign out</button></div></div>';
  };

  // ----- Plans (owner decision, 22 Nov 2026): yearly price per shop, 18% GST included in the price.
  // Starter 1 user, Growth owner + 5 staff, Pro unlimited. New shops get a 3-day free trial (owner decision 15 Dec 2026).
  // NOTE: these locks run on this device only. Real enforcement and payment come from the server at go-live.
  var TRIAL_DAYS = 3;
  // Owner decision 27 Nov 2026: two priced plans plus Custom (no price; the team quotes each business).
  var PLANS = [
    // Owner decision 27 Nov 2026: Standard 3 logins and 1 location; Pro 8 logins and 2 locations (branches); Custom no limit.
    // Owner decision 7 Dec 2026: Standard (₹6,999) is operations only: billing, menu, tables and kitchen, 3 logins.
    // Stock, expenses, credit book, reports, day close and accounts move to Pro.
    // Owner decision 9 Dec 2026: Basic ₹9,999, Pro ₹24,999 for one location, Custom = Pro + ₹7,999 a year for each extra outlet.
    { code: 'standard', name: 'Basic', rank: 1, users: 3, outlets: 1, pricePaise: 999900, line: 'For running the counter: billing, menu, tables and kitchen.',
      feats: ['Owner + 2 staff (3 logins), 1 location', 'Billing with UPI, cash and card', 'Menu and dishes', 'Tables', 'Kitchen tickets (KOT) and kitchen screen', 'Bill printing and WhatsApp bill'] },
    { code: 'pro', name: 'Pro', rank: 2, users: 8, outlets: 1, pricePaise: 2499900, line: 'For a busy business that wants everything, at one location.',
      feats: ['Everything in Basic', '8 logins, 1 location', 'Stock with low-stock and expiry alerts', 'Expenses, credit book (udhar) and day close', 'Reports, accounts and GST reports', 'Zomato and Swiggy orders, table QR ordering', 'Attendance, NFC check-in, salaries and weighing scale'] },
    { code: 'custom', name: 'Custom', rank: 3, users: 999, outlets: 999, pricePaise: null, outletPaise: 799900, contact: true, line: 'For more than one outlet: Pro plus each extra outlet.',
      feats: ['Everything in Pro', 'Add outlets: ₹7,999 a year for each extra outlet', 'More logins as you need', 'Features made for your business', 'Help moving your old data', 'A support person for your business'] }
  ];
  // Which plan each screen or action needs. Anything not listed is in every plan, so billing never stops.
  var FEAT_PLAN = {
    attendance: 'pro', payroll: 'pro', nfc: 'pro', scale: 'pro', partnerOrder: 'pro', partner: 'pro',
    accounts: 'pro', money: 'pro', online: 'pro', branches: 'custom', // more than one outlet is Custom (owner 9 Dec 2026)
   
    // Owner decision 7 Dec 2026: these leave Standard and need Pro.
    rpt: 'pro', stock: 'pro', stockCount: 'pro', stockMove: 'pro', expenses: 'pro', credit: 'pro', ledger: 'pro', reports: 'pro', closeday: 'pro', dayReport: 'pro'
  };
  // The plan comparison table under the plan cards: [feature, Standard, Pro, Custom].
  var PLAN_TABLE = [
    ['Price per year, GST included', '₹9,999', '₹24,999', '₹24,999 + ₹7,999 per extra outlet'],
    ['Logins (people)', 'Owner + 2', '8', 'As you need'],
    ['Locations (outlets)', '1', '1', '1 + as many as you add'],
    ['Billing, UPI, cash, card', 1, 1, 1],
    ['Menu and dishes', 1, 1, 1],
    ['Tables', 1, 1, 1],
    ['Kitchen tickets and kitchen screen', 1, 1, 1],
    ['WhatsApp bill and printing', 1, 1, 1],
    ['Screen lock and backup', 1, 1, 1],
    ['Stock and expiry alerts', 0, 1, 1],
    ['Expenses', 0, 1, 1],
    ['Credit book (udhar)', 0, 1, 1],
    ['Reports, PDF, day close', 0, 1, 1],
    ['Delivery app orders', 0, 1, 1],
    ['Attendance and NFC check-in', 0, 1, 1],
    ['Salaries', 0, 1, 1],
    ['Weighing scale', 0, 1, 1],
    ['Accounts and GST reports', 0, 1, 1],
    ['Table QR ordering', 0, 1, 1],
    ['Custom features and data moving', 0, 0, 1],
    ['Support', 'In app', 'Priority', 'Own person']
  ];
  var FEAT_NAME = { tables: 'Tables', tablesSetup: 'Tables', kitchen: 'Kitchen screen', stock: 'Stock', stockCount: 'Stock count', credit: 'Credit book', ledger: 'Credit book',
    reports: 'Reports', expenses: 'Expenses', closeday: 'Close day', attendance: 'Attendance', payroll: 'Staff pay', partnerOrder: 'Zomato and Swiggy orders', partner: 'Zomato and Swiggy orders', dayReport: 'Day report on WhatsApp',
    stockMove: 'Stock in and out', accounts: 'Accounts and GST reports', online: 'Online and table QR orders', nfc: 'NFC check-in', scale: 'Weighing scale', branches: 'Branches' };
  function trialInfo() {
    var st = S.settings; if (!st) return { on: false, left: 0 };
    if (!st.trial) { st.trial = { from: todayKey() }; persist([kvOp('settings')]); }
    var used = Math.round((new Date(todayKey() + 'T00:00:00Z') - new Date(st.trial.from + 'T00:00:00Z')) / 86400000);
    var left = Math.max(0, TRIAL_DAYS - used);
    return { on: false, left: left, from: st.trial.from }; // owner decision 23 Nov: no Pro trial; each plan shows only its own features
  }
  // The plan whose features apply right now: Pro during the trial, then the chosen plan.
  function effPlan() { return trialInfo().on ? planByCode('pro') : curPlan(); }
  function featOK(key) { var need = FEAT_PLAN[key]; return !need || UI.cloud || effPlan().rank >= planByCode(need).rank; }
  function planLock(key) { openSheet('planLock', { key: key }); return false; }
  SHEETS.planLock = function () {
    var key = (UI.sheet.args || {}).key, need = planByCode(FEAT_PLAN[key] || 'pro');
    return { title: 'Part of ' + need.name, body: '<div class="form"><div class="pl-lock"><span class="pl-lic" aria-hidden="true">' + ic('lock', 26, 2) + '</span>' +
      '<b>' + esc(FEAT_NAME[key] || 'This') + '</b><span class="t2">is in the ' + need.name + ' plan, ' + planPriceLine(need) + '.</span></div>' +
      '<p class="t2" style="margin:0">You are on ' + esc(curPlan().name) + '. Billing, dishes and expenses keep working on every plan.</p>' +
      (can('settings') ? '<button class="btn btn-primary block" data-act="planFromSheet">See plans</button>' : '<p class="t2" style="margin:0">Ask the owner to move to ' + need.name + '.</p>') + '</div>' };
  };
  function planByCode(c) { for (var i = 0; i < PLANS.length; i++) if (PLANS[i].code === c) return PLANS[i]; return null; }
  function usersUsed() { return (S.staff || []).length || 1; }
  // Older plan codes move to the new plans without losing any feature (27 Nov 2026).
  var OLD_PLAN = { solo: 'standard', team3: 'pro', team5: 'pro', starter: 'standard', growth: 'pro' };
  function curPlan() {
    var st = S.settings, code = st && st.plan && (OLD_PLAN[st.plan.code] || st.plan.code), p = code && planByCode(code);
    if (p) { if (code !== st.plan.code) { st.plan.code = code; persist([kvOp('settings')]); } return p; }
    // First time: the smallest plan that fits the people already added (a shop with 5 people starts on Business).
    var n = usersUsed(), priced = PLANS.filter(function (x) { return !x.contact; }), pick = priced.filter(function (x) { return x.users >= n; })[0] || priced[priced.length - 1];
    if (st) { st.plan = { code: pick.code, since: nowIso(), auto: true }; persist([kvOp('settings')]); }
    return pick;
  }
  // Plan prices (owner decisions): India ₹9,999 / ₹24,999 a year incl. GST, Custom ₹24,999 + ₹7,999 per extra outlet (9 Dec 2026);
  // every other country Basic $75 / Pro $165 a month in US dollars (30 Nov 2026). Shown in their own currency, whatever the shop's currency.
  var USD_FMT = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 });
  var INR_FMT = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
  var PLAN_USD = { standard: 7500, pro: 16500 };
  function planAmount(p) { return p.pricePaise == null ? null : isIN() ? INR_FMT.format(p.pricePaise / 100) : USD_FMT.format(PLAN_USD[p.code] / 100); }
  function planPer() { return isIN() ? 'year' : 'month'; }
  function planPriceLine(p) { if (p.outletPaise && isIN()) return INR_FMT.format(planByCode('pro').pricePaise / 100) + ' a year plus ' + INR_FMT.format(p.outletPaise / 100) + ' for each extra outlet, GST included'; if (p.pricePaise == null) return 'price set for your business'; return planAmount(p) + ' a ' + planPer() + (isIN() ? ', GST included' : ', in US dollars'); }
  function planPrice(p) { if (p.outletPaise && isIN()) return INR_FMT.format(planByCode('pro').pricePaise / 100) + '<small> + ' + INR_FMT.format(p.outletPaise / 100) + ' per extra outlet</small>'; return p.pricePaise == null ? 'Talk to us' : planAmount(p) + '<small> / ' + planPer() + '</small>'; }
  // Plan card at the top of Settings: plan name, price, people, and one tap to the Plan page.
  // Plan validity (owner request 6 Dec 2026): a plan runs one year in India (one month elsewhere) from the day it
  // was chosen. Shown on the Settings card and the Plans page. It does not lock anything yet: real renewal needs the
  // payment gateway (Razorpay) to be approved and connected first.
  function planExpiry() {
    var st = S.settings && S.settings.plan; if (!st) return null;
    var from = st.since ? new Date(st.since) : null; if (!from || isNaN(from)) return null;
    var until = st.until ? new Date(st.until) : new Date(from.getTime());
    if (!st.until) { if (planPer() === 'year') until.setFullYear(until.getFullYear() + 1); else until.setMonth(until.getMonth() + 1); }
    var left = Math.ceil((until - Date.now()) / 86400000);
    return { until: until, left: left, state: left < 0 ? 'expired' : left <= 15 ? 'soon' : 'ok' };
  }
  function planExpiryText(short) {
    var e = planExpiry(); if (!e) return '';
    var d = fmtDate(e.until.toISOString());
    if (e.state === 'expired') return 'Expired on ' + d;
    return (short ? 'Till ' : 'Valid till ') + d + ' · ' + plural(e.left, 'day', 'days') + ' left';
  }
  function planTopCard() {
    if (!S.settings || !can('settings') || UI.cloud) return '';
    var pl = curPlan(), n = usersUsed(), next = PLANS.filter(function (x) { return x.rank === pl.rank + 1 && !x.contact; })[0], e = planExpiry();
    var star = '<svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><defs><linearGradient id="plstar" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5B8CFF"/><stop offset="1" stop-color="#1D4ED8"/></linearGradient></defs>' +
      '<path d="M26 8c1.6 8.6 5.4 12.4 14 14-8.6 1.6-12.4 5.4-14 14-1.6-8.6-5.4-12.4-14-14 8.6-1.6 12.4-5.4 14-14z" fill="url(#plstar)"/><path d="M11 6c.7 3.3 2 4.6 5.3 5.3C13 12 11.7 13.3 11 16.6 10.3 13.3 9 12 5.7 11.3 9 10.6 10.3 9.3 11 6z" fill="#5B8CFF"/></svg>';
    return '<button type="button" class="pl-top pl-top2' + (e ? ' pl-' + e.state : '') + '" data-act="goto" data-arg="plan" aria-label="Your plan: ' + esc(pl.name) + '. ' + esc(planExpiryText()) + '. Open plans">' +
      '<span class="pl2-star">' + star + '</span>' +
      '<span class="pl-top-l"><span class="pl-top-n">' + esc(pl.name) + ' plan</span>' +
      '<span class="pl-top-s">' + (pl.pricePaise == null ? 'Price set for your business' : planAmount(pl) + ' a ' + planPer()) + ' · ' + (pl.users === 1 ? 'owner only' : pl.users >= 999 ? 'unlimited' : n + ' of ' + pl.users + ' users') + '</span>' +
      (e ? '<span class="pl2-exp">' + esc(planExpiryText()) + '</span>' : '') + '</span>' +
      '<span class="pl-top-r pl2-pill">' + (e && e.state !== 'ok' ? 'Renew' : next ? 'Upgrade to ' + esc(next.name) : 'All features') + ic('chevron', 14, 2.6) + '</span></button>';
  }
  function planLocalScreen() {
    var cur = curPlan(), eff = effPlan(), used = usersUsed(), tr = trialInfo();
    var head = tr.on
      ? '' // trial card removed at the owner's request (v298); the trial itself still runs
      : '<div class="card plan-full"><span class="t2">Your plan</span><span class="t1" style="font-size:22px">' + esc(cur.name) + ' · ' + (cur.users >= 999 ? plural(used, 'user', 'users') : used + ' of ' + cur.users + (cur.users === 1 ? ' user' : ' users')) + '</span>' +
        (cur.users < 999 ? '<div class="plan-bar" aria-hidden="true"><i style="width:' + Math.min(100, Math.round(used * 100 / cur.users)) + '%"></i></div>' : '') +
        '<span class="t2">' + (cur.pricePaise == null ? 'Price set for your business' : planPriceLine(cur)) + '. Billing, menu, tables and kitchen work on every plan.</span>' +
        (planExpiry() ? '<span class="t1 pl-valid pl-' + planExpiry().state + '">' + esc(planExpiryText()) + '</span>' : '') + '</div>';
    var cards = PLANS.map(function (p) {
      var on = p.code === cur.code, tooSmall = used > p.users, best = p.code === 'pro';
      return '<div class="plan-card pl2' + (on ? ' on' : '') + (best ? ' best' : '') + '">' + (best ? '<span class="pl-best">Recommended</span>' : '') +
        '<div class="plan-top"><span class="plan-n">' + p.name + '</span>' + (on ? '<span class="plan-cur">' + (tr.on ? 'After trial' : 'Your plan') + '</span>' : '') + '</div>' +
        '<p class="t2" style="margin:0">' + p.line + '</p>' +
        '<div class="plan-price">' + planPrice(p) + '</div><span class="pl-gst">' + (p.contact ? (p.outletPaise && isIN() ? 'A year, GST included. 2 outlets: ' + INR_FMT.format((planByCode('pro').pricePaise + p.outletPaise) / 100) : 'Price set for your business') : isIN() ? 'GST included · about ' + moneyC(Math.round(p.pricePaise / 1200) * 100) + ' a month' : 'Billed monthly in US dollars') + '</span>' +
        '<ul class="pl-feats">' + p.feats.map(function (f) { return isIN() ? f : f.replace('UPI, ', '').replace('Accounts and GST reports', 'Accounts and tax reports').replace('Everything in Standard', 'Everything in Basic').replace('₹7,999 a year for each extra outlet', 'priced for each extra outlet'); }).map(function (f, k) { return '<li' + (k === 0 && p.rank > 1 ? ' class="pl-all"' : '') + '>' + ic('check', 16, 2.6) + '<span>' + esc(f) + '</span></li>'; }).join('') + '</ul>' +
        (p.contact && !on ? '<button class="btn btn-primary block" data-act="planContact">Contact us</button>' :
        on ? '<button class="btn btn-soft block" disabled>' + (tr.on ? 'Chosen for after the trial' : 'Current plan') + '</button>'
          : '<button class="btn ' + (tooSmall ? 'btn-soft' : 'btn-primary') + ' block" data-act="planPick" data-arg="' + p.code + '">Choose ' + p.name + '</button>') +
        (tooSmall && !on && !p.contact ? '<p class="hint" style="margin:0">You have ' + used + ' people. ' + p.name + ' allows ' + p.users + '. Remove ' + (used - p.users) + ' in Staff first.</p>' : '') + '</div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Plan</h1></div>' +
      '<div class="content">' + head + '<div class="plan-grid">' + cards + '</div>' + planTableHtml(cur) +
      '<p class="hint plan-note" style="margin:0">' + (isIN() ? 'Prices are for one shop for one year and include 18% GST.' : 'Prices are for one shop, per month, in US dollars. Your bank may add a foreign-exchange fee.') + ' Online payment is not switched on yet, so choosing a plan here does not charge anything. It only changes what this app unlocks.</p></div></div>' + navHtml('more');
  }
  // Plan index: every feature in one table, so an owner sees at a glance what each plan has.
  function planTableHtml(cur) {
    var cell = function (v) { return v === 1 ? '<span class="pt-yes" aria-label="Yes">' + ic('check', 16, 2.8) + '</span>' : v === 0 ? '<span class="pt-no" aria-label="No">–</span>' : '<span class="pt-txt">' + esc(v) + '</span>'; };
    var head = PLANS.map(function (p) { return '<th scope="col"' + (p.code === cur.code ? ' class="pt-cur"' : '') + '>' + esc(p.name) + '</th>'; }).join('');
    var rows = PLAN_TABLE.map(function (r, ri) {
      if (ri === 0 && !isIN()) r = ['Price per month, in US dollars', planAmount(PLANS[0]), planAmount(PLANS[1]), 'Ask us'];
      if (!isIN()) r = [r[0].replace('Billing, UPI, cash, card, credit', 'Billing, cash, card, credit').replace('Accounts and GST reports', 'Accounts and tax reports')].concat(r.slice(1)); return '<tr><th scope="row">' + esc(r[0]) + '</th>' + r.slice(1).map(function (v, k) { return '<td' + (PLANS[k] && PLANS[k].code === cur.code ? ' class="pt-cur"' : '') + '>' + cell(v) + '</td>'; }).join('') + '</tr>'; }).join('');
    return '<div class="plan-tbl"><h2 class="pt-h">Compare plans</h2><div class="pt-wrap"><table class="pt"><thead><tr><th scope="col"><span class="sr">Feature</span></th>' + head + '</tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }
  // Custom plan: no price; the KIRO team talks to the business. Number and email are filled in once support is set up.
  var SUPPORT = { phone: '+91 99489 66018', email: '' }; // the number on kiro's website (owner, Contact page)
  ACT.planContact = function () { openSheet('planContact'); };
  SHEETS.planContact = function () {
    var ph = SUPPORT.phone.replace(/\D/g, ''), msg = encodeURIComponent('Hi KIRO, I want the Custom plan for ' + ((S.settings && S.settings.shop && S.settings.shop.name) || 'my business') + '.');
    var btns = ph ? '<a class="btn btn-primary block" href="https://wa.me/' + ph + '?text=' + msg + '" target="_blank" rel="noopener">WhatsApp us</a><a class="btn btn-soft block" href="tel:+' + ph + '">Call us</a>' : '';
    var mail = SUPPORT.email ? '<a class="btn btn-soft block" href="mailto:' + esc(SUPPORT.email) + '?subject=' + encodeURIComponent('KIRO Custom plan') + '">Email us</a>' : '';
    return { title: 'Custom plan', body: '<div class="form"><p style="margin:0">For more than one outlet. Price: the Pro plan (' + INR_FMT.format(planByCode('pro').pricePaise / 100) + ' a year) plus ' + INR_FMT.format(planByCode('custom').outletPaise / 100) + ' a year for each extra outlet, GST included. Tell us how many outlets you have and we will set it up.</p>' +
      (btns || mail ? btns + mail : '<p class="t2" style="margin:0">Our support number is being set up. Until then, ask the person who set up KIRO for you.</p>') + '</div>' };
  };
  ACT.planPick = function (el) {
    if (!need('settings', 'Only the owner can change the plan.')) return;
    var p = planByCode(el.dataset.arg), cur = curPlan(); if (!p || p.code === cur.code) return;
    if (p.contact) return openSheet('planContact');
    if (usersUsed() > p.users) return toast('You have ' + usersUsed() + ' people. ' + p.name + ' allows ' + p.users + '. Remove ' + (usersUsed() - p.users) + ' in Staff first.');
    S.settings.plan = { code: p.code, since: nowIso() };
    persist([kvOp('settings'), auditOp('Plan changed', cur.name + ' to ' + p.name)]);
    render(); toast(trialInfo().on ? p.name + ' is chosen for after the trial.' : 'You are now on ' + p.name + '.');
  };
  SCREENS.plan = function () {
    setTop('surface');
    var c = UI.cloud;
    if (!c) return planLocalScreen();
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Plan and account</h1></div>' +
      '<div class="content"><div class="card"><span class="t2">Shop</span><span class="t1">' + esc(c.company.name) + '</span>' +
      '<div class="sumrow"><span>Plan</span><span>' + esc(planName(c.plan)) + '</span></div>' +
      '<div class="sumrow"><span>Status</span><span>' + (c.status === 'trial' ? 'Trial' : c.status === 'active' ? 'Active' : esc(c.status)) + '</span></div>' +
      '<div class="sumrow"><span>' + (c.status === 'trial' ? 'Trial ends' : 'Renews by') + '</span><span>' + fmtDate(c.end) + '</span></div>' +
      '<div class="sumrow"><span>Your role</span><span>' + esc(ROLE_LABEL[c.role] || c.role) + '</span></div></div>' +
      '<p class="hint">Plan prices are placeholders until you set them. They are the same for every shop.</p>' +
      '<button class="btn btn-soft block" data-act="cloudSignOut">Sign out</button></div></div>' + navHtml('more');
  };

  ACT.cloudSignOut = function () {
    cloudClient().then(function (client) { return client.auth.signOut({ scope: 'local' }); }).catch(function () { /* offline: still sign out here */ });
    UI.cloudUser = false; UI.cloud = null; UI.user = null; UI.cloudMsg = null;
    CU.step = 'phone'; CU.msg = ''; CU.busy = false;
    S.billing = null;
    persist([{ store: 'kv', key: 'billing', value: null }]);
    UI.screen = 'cloudSignin';
    render();
  };
