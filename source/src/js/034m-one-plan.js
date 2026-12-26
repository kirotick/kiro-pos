  // ---------- One plan (owner decision 26 Dec 2026) ----------
  // "Keep one plan like 14,999 + 18% GST, no others, all included." KIRO has ONE plan: every feature, no login limit,
  // Rs 14,999 a year plus 18% GST for each outlet (Rs 17,698.82 with GST), about Rs 1,250 a month paid yearly.
  // The old plan codes (standard/Basic, pro, custom) all mean this plan, so nothing that names them breaks, and the
  // server agrees (kiro-database 0022: no login limit, every feature). Abroad (owner 26 Dec 2026, set from what the
  // leading POS charges there, then lowered): one yearly price per outlet before local taxes. Any other country: talk to us.
  var KIRO_PLAN = { code: 'pro', name: 'KIRO', rank: 2, users: 999, outlets: 999, pricePaise: 1499900, gstBp: 1800,
    line: 'Everything KIRO does, for one outlet. No limit on logins.',
    feats: ['Billing with UPI, cash and card', 'Menu, tables, kitchen tickets and kitchen screen', 'Stock with low-stock and expiry alerts',
      'Expenses, credit book (udhar) and day close', 'Reports, accounts and GST reports', 'Zomato and Swiggy orders, table QR ordering',
      'Bill QR with tips', 'Attendance, rosters and staff pay', 'Branches: each extra outlet is one more plan', 'Unlimited logins'] };
  PLANS.length = 0; PLANS.push(KIRO_PLAN);
  // Yearly price per outlet in the smallest unit of the money (fils, pence, cents), before local taxes.
  var KIRO_ABROAD = { AE: { cur: 'AED', minor: 139900 }, GB: { cur: 'GBP', minor: 26900 }, US: { cur: 'USD', minor: 36900 },
    CA: { cur: 'CAD', minor: 46900 }, AU: { cur: 'AUD', minor: 56900 } };
  function abroadPrice() { return isIN() ? null : (KIRO_ABROAD[ccode()] || null); }
  function money0(cur, minor) { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(minor / 100); }
  function abroadYear() { var a = abroadPrice(); return a ? money0(a.cur, a.minor) : null; }
  function abroadMonth() { var a = abroadPrice(); return a ? money0(a.cur, Math.round(a.minor / 12)) : null; }
  planByCode = function () { return KIRO_PLAN; };                 // every old code is this plan
  planName = function () { return 'KIRO'; };
  Object.keys(FEAT_PLAN).forEach(function (k) { FEAT_PLAN[k] = 'pro'; });
  PLAN_TABLE.length = 0;
  var INR2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function kiroGstPaise() { return Math.round(KIRO_PLAN.pricePaise * KIRO_PLAN.gstBp / 10000); }          // 2,69,982 paise
  function kiroTotalPaise() { return KIRO_PLAN.pricePaise + kiroGstPaise(); }                              // 17,69,882 paise
  function kiroMonthPaise() { return Math.round(KIRO_PLAN.pricePaise / 12); }                               // 1,24,992 paise
  planAmount = function () { return isIN() ? INR_FMT.format(KIRO_PLAN.pricePaise / 100) : abroadYear(); };
  planPer = function () { return 'year'; };
  planPriceLine = function () {
    return isIN() ? INR_FMT.format(KIRO_PLAN.pricePaise / 100) + ' a year + 18% GST (' + INR2.format(kiroTotalPaise() / 100) + '), about ' + INR_FMT.format(Math.round(kiroMonthPaise() / 100)) + ' a month'
      : abroadPrice() ? abroadYear() + ' a year before local taxes, about ' + abroadMonth() + ' a month' : 'price for your country: talk to us';
  };
  planPrice = function () { return isIN() ? INR_FMT.format(KIRO_PLAN.pricePaise / 100) + '<small> / year + 18% GST</small>' : abroadPrice() ? abroadYear() + '<small> / year + local taxes</small>' : 'Talk to us'; };
  planPriceShort = function () { return isIN() ? INR_FMT.format(KIRO_PLAN.pricePaise / 100) + ' + GST a year' : abroadPrice() ? abroadYear() + ' a year' : 'one price'; };
  planTableHtml = function () { return ''; };
  window.__kiroPlanMoney = function () { return { price: KIRO_PLAN.pricePaise, gst: kiroGstPaise(), total: kiroTotalPaise(), month: kiroMonthPaise(), abroad: KIRO_ABROAD }; };  // tests

  function kiroPlanCard(withButtons) {
    var e = planExpiry();
    return '<div class="plan-card pl2 on best"><div class="plan-top"><span class="plan-n">KIRO</span>' + (e ? '<span class="plan-cur">Your plan</span>' : '') + '</div>' +
      '<p class="t2" style="margin:0">' + esc(KIRO_PLAN.line) + '</p>' +
      '<div class="plan-price">' + planPrice() + '</div>' +
      (isIN() ? '<span class="pl-gst">' + INR_FMT.format(kiroGstPaise() / 100) + ' GST, ' + INR2.format(kiroTotalPaise() / 100) + ' in all · about ' + INR_FMT.format(Math.round(kiroMonthPaise() / 100)) + ' a month, paid yearly</span>' : abroadPrice() ? '<span class="pl-gst">About ' + abroadMonth() + ' a month, paid yearly</span>' : '') +
      '<ul class="pl-feats">' + KIRO_PLAN.feats.map(function (f) { return '<li>' + ic('check', 16, 2.6) + '<span>' + esc(isIN() ? f : f.replace('UPI, ', '').replace('GST reports', 'tax reports')) + '</span></li>'; }).join('') + '</ul>' +
      (withButtons ? '<button class="btn btn-primary block" data-act="planContact">' + (e && e.state !== 'ok' ? 'Renew with KIRO' : 'Talk to KIRO') + '</button>' : '') + '</div>';
  }
  planLocalScreen = function () {
    var e = planExpiry();
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Plan</h1></div>' +
      '<div class="content">' + (e ? '<div class="card"><span class="t2">Your plan</span><span class="t1" style="font-size:22px">KIRO</span><span class="t1 pl-valid pl-' + e.state + '">' + esc(planExpiryText()) + '</span></div>' : '') +
      '<div class="plan-grid">' + kiroPlanCard(true) + '</div>' +
      '<p class="hint plan-note" style="margin:0">' + (isIN() ? 'One plan for each outlet, for one year. GST is added at 18%.' : abroadPrice() ? 'One plan for each outlet, for one year. Local taxes are added.' : 'The price in your country is set by the KIRO team. Tap Talk to KIRO.') + '</p></div></div>' + navHtml('more');
  };
  SHEETS.wcPlans = function () {
    return { title: 'KIRO plan', body: '<div class="form">' + kiroPlanCard(false) + '<p class="hint" style="margin:0">One plan with everything. Try it free for 3 days, then the KIRO team sets up your plan.</p></div>' };
  };
  SHEETS.planContact = function () {
    var ph = SUPPORT.phone.replace(/\D/g, ''), shop = (S.settings && S.settings.shop && S.settings.shop.name) || 'my business';
    var msg = encodeURIComponent('Hi KIRO, I want the KIRO plan for ' + shop + '.');
    var btns = ph ? '<a class="btn btn-primary block" href="https://wa.me/' + ph + '?text=' + msg + '" target="_blank" rel="noopener">WhatsApp KIRO</a><a class="btn btn-soft block" href="tel:+' + ph + '">Call KIRO</a>' : '';
    var mail = SUPPORT.email ? '<a class="btn btn-soft block" href="mailto:' + esc(SUPPORT.email) + '?subject=' + encodeURIComponent('KIRO plan for ' + shop) + '">Email KIRO</a>' : '';
    return { title: 'KIRO plan', body: '<div class="form"><p style="margin:0">' + (isIN() || abroadPrice() ? esc(planPriceLine()) + ' for each outlet.' : 'Ask us for the price in your country.') + '</p>' +
      (btns || mail ? btns + mail : '<p class="t2" style="margin:0">Our support number is being set up. Until then, ask the person who set up KIRO for you.</p>') + '</div>' };
  };
  // The Settings card: the plan, its price and its validity; no "Upgrade" (there is nothing above it).
  planTopCard = function () {
    if (!S.settings || !can('settings') || UI.cloud) return '';
    var e = planExpiry();
    return '<button type="button" class="pl-top pl-top2' + (e ? ' pl-' + e.state : '') + '" data-act="goto" data-arg="plan" aria-label="Your plan: KIRO. ' + esc(planExpiryText()) + '. Open plan">' +
      '<span class="pl-top-l"><span class="pl-top-n">KIRO plan</span><span class="pl-top-s">' + (isIN() ? INR_FMT.format(KIRO_PLAN.pricePaise / 100) + ' a year + GST' : abroadPrice() ? abroadYear() + ' a year + tax' : 'Price for your country: ask KIRO') + ' · unlimited logins</span>' +
      (e ? '<span class="pl2-exp">' + esc(planExpiryText()) + '</span>' : '') + '</span>' +
      '<span class="pl-top-r pl2-pill">' + (e && e.state !== 'ok' ? 'Renew' : 'All features') + ic('chevron', 14, 2.6) + '</span></button>';
  };
  // A feature the KIRO team has taken out of this shop's plan (server plans.features): say so, no bigger plan to sell.
  SHEETS.planLock = function () {
    var key = (UI.sheet.args || {}).key;
    return { title: 'Not in your plan', body: '<div class="form"><div class="pl-lock"><span class="pl-lic" aria-hidden="true">' + ic('lock', 26, 2) + '</span>' +
      '<b>' + esc(FEAT_NAME[key] || 'This') + '</b><span class="t2">is not turned on for your shop. Please ask KIRO to turn it on.</span></div>' +
      '<button class="btn btn-primary block" data-act="planContact">Talk to KIRO</button></div>' };
  };
