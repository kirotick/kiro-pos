  // ---------- branches (locations) ----------
  // Demo on one device (owner request 27 Nov 2026). Each bill and expense carries the branch it was made in.
  // Menu, prices, tables, stock and staff logins are shared by all branches for now.
  function branches() {
    var st = S.settings;
    if (!st.branches || !st.branches.length) st.branches = [{ id: 'br-main', name: (st.shop && st.shop.name) || 'Main branch', address: '', gstin: '', prefix: 'A', createdAt: nowIso() }];
    return st.branches;
  }
  function curBranch() { var l = branches(), id = S.settings.branchId; return l.filter(function (b) { return b.id === id; })[0] || l[0]; }
  function multiBranch() { return !!(S.settings && branches().length > 1); }
  function branchOf(x) { var l = branches(), id = (x && x.branchId) || l[0].id; return l.filter(function (b) { return b.id === id; })[0] || l[0]; }
  // "All branches" is a view for the owner on report-type pages only; billing and day close always use one branch.
  function brAllScope() { return !!UI.brAll && multiBranch() && ['reports', 'history', 'bills', 'expenses'].indexOf(UI.screen) >= 0 && isOwner(); }
  function inBranch(x) { if (!S.settings || !multiBranch() || brAllScope()) return true; return branchOf(x).id === curBranch().id; }
  // Bill series: branch letter + counter number, so A1/2627/000001 and B1/2627/000001 never clash.
  function branchSeries() { var dev = S.settings.device.series, b = curBranch(); return b.prefix && b.prefix !== 'A' ? b.prefix + String(dev).replace(/^[A-Z]+/, '') : dev; }
  function setupSteps() {
    var sh = S.settings.shop, p = S.settings.pay, m = p.methods;
    var menu = S.items.filter(function (i) { return i.active; }).length;
    var billed = S.orders.some(function (o) { return o.billedAt && (o.status === 'billed' || o.status === 'paid'); });
    return [
      { required: true, done: !!(sh.name && sh.address), title: 'Set up your business', sub: 'Name and address, shown on every bill', act: 'goto', arg: 'shop', btn: 'Open' },
      { required: true, done: menu > 0, title: 'Add products or services', sub: 'Your menu or price list', act: 'goto', arg: 'menu', btn: 'Add' },
      { required: false, done: !!p.upiId || !!m.bank || !!m.other, title: 'Configure payment methods', sub: 'UPI ID, bank transfer or other', act: 'goto', arg: 'upi', btn: 'Set up' },
      { required: false, done: billed, title: 'Create your first bill', sub: 'Try it with a dish from your menu', act: 'newBill', arg: '', btn: 'Start' }
    ];
  }
  // Setup is not finished: shown in the bell (notifications), not on Home (owner request 27 Nov 2026).
  function setupPending() {
    if (!S.settings || S.settings.onboarding.dismissed) return false;
    return !setupSteps().every(function (x) { return x.done; });
  }
  // While setup is open, its "Configure payment methods" step already covers the UPI alert, so it is shown once.
  function notifAlerts() { var al = alertsList(); return setupPending() ? al.filter(function (x) { return x.arg !== 'upi'; }) : al; }
  function notifCount() { return notifAlerts().length + (setupPending() ? 1 : 0); }
  function setupCardHtml() {
    if (!S.settings || S.settings.onboarding.dismissed) return '';
    var steps = setupSteps();
    if (steps.every(function (x) { return x.done; })) return '';
    var basicsDone = steps.filter(function (x) { return x.required; }).every(function (x) { return x.done; });
    var doneN = steps.filter(function (x) { return x.done; }).length;
    var rows = steps.map(function (x, i) {
      var mark = x.done ? '<span class="check" aria-label="Done">✓</span>' : '<span class="num" aria-hidden="true">' + (i + 1) + '</span>';
      var btn = x.done ? '' : '<button class="btn btn-sm" data-act="' + x.act + '"' + (x.arg ? ' data-arg="' + x.arg + '"' : '') + '>' + x.btn + '</button>';
      return '<div class="li setup-row"><span class="grow"><span class="t1">' + esc(x.title) + (x.required ? '' : ' <span class="t2">(optional)</span>') + '</span><span class="t2">' + esc(x.sub) + '</span></span>' + mark + btn + '</div>';
    }).join('');
    return '<section class="card setupcard" aria-labelledby="setup-title"><span class="t2">' + doneN + ' of ' + steps.length + ' steps done</span>' +
      '<h2 id="setup-title" class="setup-title">' + (basicsDone ? 'Setup complete' : 'Finish setting up KIRO') + '</h2>' +
      '<span class="t2">' + (basicsDone ? 'The basics are ready. The optional steps can wait.' : 'Set up your business and add your products to start billing.') + '</span>' +
      '<div class="panel">' + rows + '</div>' +
      '</section>';
  }
  function sectionHead(t) { return '<h2 class="sect">' + t + '</h2>'; }
  function selectField(id, label, options, value, hint, placeholder) {
    return field(id, label, '<select class="input" id="' + id + '"><option value="">' + esc(placeholder || 'Choose one') + '</option>' +
      options.map(function (o) { return '<option' + (o === value ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>', hint);
  }

  // First opening (owner request 29 Nov 2026): choose between a new business and an existing one.
  SCREENS.welcome = function () {
    setTop('brand');
    return '<div class="screen auth-screen"><div class="auth"><section class="auth-form wc-form">' +
      '<div class="auth-brand">' + kiroMark('auth-logo') + '</div>' +
      '<div class="auth-head"><h1 tabindex="-1">Welcome to KIRO</h1><p class="t2">Billing, kitchen and accounts for your shop, in one place.</p></div>' +
      '<div class="wc-opts">' +
        '<button type="button" class="wc-opt wc-new" data-act="welcomeNew"><span class="wc-ic">' + ic('plus', 24, 2.4) + '</span><span class="wc-tx"><b>Create a new business</b><span>Set up your shop in under a minute</span></span>' + ic('chevron', 20, 2.2) + '</button>' +
        '<button type="button" class="wc-opt" data-act="welcomeHave"><span class="wc-ic">' + ic('user', 24, 2.2) + '</span><span class="wc-tx"><b>I already have an account</b><span>Sign in to your business</span></span>' + ic('chevron', 20, 2.2) + '</button>' +
      '</div></section></div></div>';
  };
  // Until the online account is switched on, a business lives on the device it was made on. Moving it to this
  // device works with a backup file. We say so plainly instead of showing a sign-in that cannot work yet.
  SCREENS.haveAccount = function () {
    setTop('brand');
    return '<div class="screen auth-screen"><div class="auth"><section class="auth-form wc-form">' +
      '<div class="auth-brand">' + kiroMark('auth-logo') + '</div>' +
      '<div class="auth-head"><h1 tabindex="-1">Sign in to your business</h1><p class="t2">Your shop is saved on the phone or tablet where you made it.</p></div>' +
      '<div class="wc-opts">' +
        '<button type="button" class="wc-opt wc-new" data-act="goto" data-arg="restore"><span class="wc-ic">' + ic('refresh', 24, 2.2) + '</span><span class="wc-tx"><b>Bring it from a backup file</b><span>On the old device: Settings → Backup. Then choose that file here.</span></span>' + ic('chevron', 20, 2.2) + '</button>' +
      '</div>' +
      '<p class="hint wc-note">' + ic('clock', 16, 2) + '<span>Signing in with your mobile number on any phone starts when KIRO’s online account is switched on.</span></p>' +
      '<button type="button" class="link wc-back" data-act="welcomeBack">' + ic('back', 18, 2.2) + 'Back</button>' +
      '</section></div></div>';
  };
  function setupSummary(cc) {
    var c = COUNTRY[cc] || COUNTRY.IN, rates = countryTaxRates(cc).filter(function (r) { return r.components.length; });
    if (cc === 'IN') return 'Rupees (₹), GST 5% and 18%, India time.';
    return (cc === 'ZZ' ? 'Choose your currency below. ' : c.cur + '. ') +
      (rates.length ? rates.map(function (r) { return r.name; }).join(' and ') + (c.incl ? ', included in prices. ' : ', added on top. ') : c.tax + ': you add your rate in Settings. ') +
      'Time zone ' + c.tz.replace(/_/g, ' ') + '.';
  }
  SCREENS.setup = function () {
    setTop('brand');
    // Same split layout as sign-in: the form on the left, the KIRO-red line-art panel on the right (on top on phones).
    return '<div class="screen auth-screen">' + '<div class="auth">' +
      '<section class="auth-form"><div class="auth-brand">' + kiroMark('auth-logo') + '</div>' +
      '<div class="auth-head"><h1 tabindex="-1">Create your business</h1><p class="t2">Set up takes under a minute. <button type="button" class="link setup-have" data-act="welcomeHave">I already have an account</button></p></div>' +
      '<form class="form auth-fields" data-submit="setup" novalidate>' +
      // Country first (owner request 30 Nov 2026): it sets the currency, tax, receipt words and time zone.
      field('setup-country', 'Country', '<select class="input" id="setup-country" data-in="setupCountry">' + COUNTRY_ORDER.slice().sort(function (a, b) { return a === 'ZZ' ? 1 : b === 'ZZ' ? -1 : COUNTRY[a].name.localeCompare(COUNTRY[b].name); }).map(function (k) {
        // One equal list, no divider (owner request 1 Dec 2026): A to Z, Other country last.
        return '<option value="' + k + '"' + (k === (UI.setupCountry || 'IN') ? ' selected' : '') + '>' + COUNTRY_FLAG[k] + '  ' + esc(COUNTRY[k].name) + '</option>';
      }).join('') + '</select>' + '<div id="setup-cur-wrap"' + ((UI.setupCountry || 'IN') === 'ZZ' ? '' : ' hidden') + '>' + field('setup-cur', 'Currency', '<select class="input" id="setup-cur">' +
        twoDecimalCurrencies().map(function (c) { return '<option' + (c === 'USD' ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select>') + '</div>', '<span id="setup-csum">' + esc(setupSummary(UI.setupCountry || 'IN')) + '</span>') +
      selectField('setup-type', 'Type of business', BUSINESS_TYPES, 'Restaurant', '', 'Choose one') +
      field('setup-name', 'Business name', '<input class="input" id="setup-name" name="name" maxlength="60" autocomplete="organization" required>', 'This appears on your bills.') +
      // The owner account is made here, on the first page, and nowhere else (owner request 27 Nov 2026).
      '<fieldset class="setup-owner so-hi"><legend class="t1"><span class="so-ic so-clean" aria-hidden="true">' + ic('user', 22, 2.2) + '<span class="so-crown">' + ic('crown', 11, 2.6) + '</span></span><span class="so-tt"><span class="so-t">Owner account</span><span class="so-sub">Full control of your business</span></span></legend>' +
      field('setup-owner', 'Your name', '<input class="input" id="setup-owner" maxlength="40" autocomplete="name" required>', 'You are the owner. You can add staff later.') +
      field('setup-mobile', isIN() ? 'Mobile number' : 'Mobile number (with area code)', mobileInput('setup-mobile', ''), 'You sign in with this number and your password.') +
      field('setup-pw', 'Password', pwInput('setup-pw', 'new-password'), 'At least 8 characters. Mix letters and numbers.') +
      field('setup-pin', 'Quick PIN', '<input class="input" id="setup-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" required>', '4 to 6 digits. Unlocks the screen during your shift, and approves voids as the manager PIN.') +
      '<p class="hint" style="margin:0">Staff get their own mobile number and password later, in More → Staff.</p></fieldset>' +
      '<div id="setup-upi-wrap"' + ((UI.setupCountry || 'IN') === 'IN' ? '' : ' hidden') + '>' + field('setup-upi', 'UPI ID (optional)', '<input class="input" id="setup-upi" name="upi" maxlength="80" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yourshop@okaxis">', 'Lets customers pay by QR code. You can add it later.') + '</div>' +
      '<label class="switchrow"><span class="grow"><span class="t1">Add a sample menu and tables</span><span class="t2">Try billing straight away. You can change everything later.</span></span><input type="checkbox" class="switch" name="sample" id="setup-sample" checked></label>' +
      '<label class="switchrow"><span class="grow"><span class="t1">We send orders to a kitchen (KOT)</span><span class="t2">Turn off if you only need billing and accounts. You can change it later in More.</span></span><input type="checkbox" class="switch" name="kitchen" id="setup-kitchen" checked></label>' +
      '<button class="btn btn-primary block" type="submit">Start billing</button>' +
      '<p class="hint" style="margin:0">Your details are saved on this device for now. Sharing bills between phones comes with the online database.</p>' +
      '</form></section>' +
      // red KIRO card removed (owner request 29 Nov 2026)
      '</div></div>';
  };


  // ----- sales by channel: today's bills split by where the order came from -----
  // Delivery apps follow the shop's country (owner 16 Dec 2026): Zomato and Swiggy in India, Talabat and others in the UAE, and so on.
  function chanCards() {
    return [['counter', 'Counter', 'Sold at your counter']].concat(deliveryApps().map(function (a) { return [a.id, a.name, a.name + ' orders']; }))
      .concat([['website', 'Website', 'Your own ordering page'], ['partner', 'Other partners', 'Other platforms']]);
  }
  function allChannels() {
    var custom = (S.settings && S.settings.home && S.settings.home.customChannels) || [];
    return chanCards().concat(custom.map(function (c) { return [c.id, c.name, 'Your own channel']; }));
  }

  function currentChannels() {
    var ids = (S.settings && S.settings.home && S.settings.home.channels) || allChannels().map(function (c) { return c[0]; });
    var out = allChannels().filter(function (c) { return ids.indexOf(c[0]) >= 0; });
    return out.length ? out : allChannels();
  }
  SCREENS.home = function () {
    setTop('brand');
    var sh = S.settings.shop;
    var tk = todayKey();
    var st = dayStats(tk);
    var last = dayStats(shiftDay(tk, -7));
    var weekday = wFmt.format(new Date());
    var cmp = '';
    if (last.sales > 0) {
      var pct = Math.round((st.sales - last.sales) * 100 / last.sales);
      cmp = pct === 0 ? 'Same as last ' + weekday : '<span>' + ic(pct > 0 ? 'up' : 'down', 16, 2.2) + Math.abs(pct) + '% ' + (pct > 0 ? 'more' : 'less') + ' than last ' + weekday + '</span>';
    }
    var parts = [['upi', 'UPI', 'var(--upi, var(--action))'], ['cash', 'Cash', 'var(--cash)'], ['card', 'Card', 'var(--cardpay, #3A7BD5)']];
    var bar = '', legend = '';
    parts.forEach(function (p) {
      if (st.by[p[0]] > 0) bar += '<span style="flex:' + st.by[p[0]] + ' 1 0;background:' + p[2] + '"></span>';
      legend += '<span><i style="background:' + p[2] + '"></i>' + p[1] + ' ' + moneyC(st.by[p[0]]) + '</span>';
    });
    if (st.unpaid > 0) {
      bar += '<span style="flex:' + st.unpaid + ' 1 0;background:transparent;border:1.5px dashed rgba(255,255,255,.6)"></span>';
      legend += '<span><i style="border:1.5px dashed rgba(255,255,255,.7)"></i>Not paid ' + moneyC(st.unpaid) + '</span>';
    }
    if (!bar) bar = '<span style="flex:1 1 0;background:rgba(255,255,255,.18)"></span>';
    var kotCount = 0;
    S.orders.forEach(function (o) { if (o.status !== 'void' && o.status !== 'cancelled') o.kots.forEach(function (k) { if (k.day === tk && (k.status === 'new' || k.status === 'preparing')) kotCount++; }); });
    var newOnline = (S.online || []).filter(function (x) { return x.status === 'new'; }).length;
    var soldOut = S.items.filter(function (i) { return i.active && !i.inStock; }).length;
    var reps = (S.ledger || []).filter(function (e) { return e.type === 'repayment' && dayKeyOf(e.at) === tk; }).reduce(function (s, e) { return s + e.amountPaise; }, 0);
    var collected = st.by.upi + st.by.cash + st.by.card + reps;
    var al = alertsList();
    var counts = { kitchen: kotCount, online: newOnline, menu: soldOut };
    var opsTiles = currentShortcuts().filter(function (id) { return ACCT_SC.indexOf(id) < 0; }).map(function (id) { return homeTile(id, counts); }).join('');
    var accTiles = currentShortcuts().filter(function (id) { return ACCT_SC.indexOf(id) >= 0; }).map(function (id) { return homeTile(id, counts); }).join('');
    var tiles = opsTiles + accTiles;
    var stat = function (label, value, id) { return '<span class="tstat"' + (id ? ' id="' + id + '"' : '') + '><span class="on-brand-2">' + label + '</span><span class="tv">' + value + '</span></span>'; };
    var recent = S.orders.filter(function (o) { return o.invoiceNo; }).sort(function (a, b) { return a.billedAt < b.billedAt ? 1 : -1; }).slice(0, 4);
    var damagedNote = (UI.damaged && UI.damaged.length) ? '<div class="banner" role="status">' + UI.damaged.length + ' saved ' + (UI.damaged.length === 1 ? 'bill' : 'bills') + ' could not be read. Open Bills to remove ' + (UI.damaged.length === 1 ? 'it' : 'them') + '.</div>' : '';
    return '<div class="screen">' + banner() + damagedNote +
      '<header class="band home-top"><div class="phone-logo" aria-label="KIRO">' + kiroMark() + '</div><div class="row1">' +
      '' + /* name button removed: its options are all on the More page */
      '</div>' +
      '</header>' +
      '<main class="content home-main">' +
      // Big KIRO-red banner at the top of Home (like the PhonePe home banner): greeting, today's sales,
      // a live "today so far" card with an hourly chart, and the two main actions.
      // Shortcut cards sit inside the top section, above Channels (owner request 1 Dec 2026).
      (function (h, sc) { return h.replace('<!--kiro-sc-->', function () { return sc; }); })((function () {
        try { if (!document.documentElement.style.getPropertyValue('--kiro-hero')) { var a = window.kiroHeroArt(); if (a) document.documentElement.style.setProperty('--kiro-hero', 'url(' + a + ')'); } } catch (e) {}
        var hNow = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hour12: false }).format(new Date()), 10);
        var hello = hNow < 12 ? 'Good morning' : hNow < 17 ? 'Good afternoon' : 'Good evening';
        var dateTxt = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ });
        // Sales in each hour from 8 AM (or the first sale) to now, as a range chart in white and yellow.
        var hrs = [], hcs = []; for (var h = 0; h < 24; h++) { hrs.push(0); hcs.push(0); }
        st.bills.forEach(function (o) { var x = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hour12: false }).format(new Date(o.billedAt)), 10); hrs[x] += o.snapshot.total; hcs[x]++; });
        var from = 8; hrs.forEach(function (v, i) { if (v && i < from) from = i; });
        var to = Math.max(hNow, from + 2), hlab = [], hv = [], hc2 = [];
        for (var k = from; k <= to; k++) { hlab.push((k % 12 || 12) + (k < 12 ? 'AM' : 'PM')); hv.push(hrs[k]); hc2.push(hcs[k]); }
        var hfull = []; for (var k2 = from; k2 <= to; k2++) hfull.push((k2 % 12 || 12) + (k2 < 12 ? ' AM' : ' PM'));
        var spark = tapBars({ id: 'home', cls: 'tb-red', labels: hlab, full: hfull, values: hv, counts: hc2, height: 120, maxLabels: 6, def: 'last' });
        var hl = function (x) { return (x % 12 || 12) + (x < 12 ? ' AM' : ' PM'); };
        var avg = st.count ? moneyC(E.divRound(st.sales, st.count)) : '—';
        var chips = '<span class="hh-chip">' + ic('receipt', 15, 2.2) + plural(st.count, 'bill', 'bills') + '</span><span class="hh-chip">Avg ' + avg + '</span>' + (cmp ? '<span class="hh-chip hh-cmp">' + cmp + '</span>' : '');
        // PhonePe-style banner: profile circle (with UPI QR badge) and alerts bell on top, today's sales in big
        // white numbers with a pill "New bill" button, and KIRO's own picture on the right. The live chart card sits under it.
        var who = (UI.user && UI.user.name) || sh.name || 'K';
        var ini = who.trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase() || 'K';
        var arrow = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>';
        // Today's sales by hour, drawn small inside the banner (where the picture was). The current hour glows green.
        var art = (function () {
          var n = hv.length, W = 168, H = 118, gap = n > 10 ? 3 : 5, bw = Math.max(4, (W - gap * (n - 1)) / n), mx = Math.max.apply(null, hv.concat([1]));
          var bars = hv.map(function (v, i) {
            var h = v > 0 ? Math.max(6, Math.round(v / mx * (H - 18))) : 3, x = i * (bw + gap), y = H - h, now = i === n - 1;
            return '<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + bw.toFixed(1) + '" height="' + h + '" rx="' + Math.min(4, bw / 2).toFixed(1) + '" fill="' + (now ? 'url(#ppNow)' : (v > 0 ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.28)')) + '"/>';
          }).join('');
          var peak = hv.indexOf(Math.max.apply(null, hv));
          return '<button type="button" class="pp-chart" data-act="goto" data-arg="reports" aria-label="Sales by hour today. Busiest hour ' + hfull[peak] + ', ' + moneyC(hv[peak]) + '. Open Reports">' +
            '<span class="pp-ch-top"><span>' + (mx > 1 ? 'Peak ' + moneyC(mx) : 'No sales yet') + '</span><span class="pp-live"><i></i>Live</span></span>' +
            '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="ppNow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#86EFAC"/><stop offset="1" stop-color="#22C55E"/></linearGradient></defs>' +
            '<line x1="0" y1="' + (H - .5) + '" x2="' + W + '" y2="' + (H - .5) + '" stroke="rgba(255,255,255,.35)" stroke-width="1"/>' + bars + '</svg>' +
            '<span class="pp-ch-x"><span>' + hlab[0] + '</span><span>Now</span></span></button>';
        })();
        // Wallet-style Home: a soft top panel with today's sales, a black strip of three main actions,
        // and a light sheet with channels, a smooth sales curve and recent activity.
        var first = (UI.user && UI.user.name) || sh.name || '';
        first = first.trim().split(/\s+/)[0] || '';
        var rs = money(st.sales), m = rs.match(/^(.*?)(\.\d\d)$/), whole = m ? m[1] : rs, paise = m && m[2] !== '.00' ? m[2] : '';
        var chip = '';
        if (last.sales > 0) {
          var pc = Math.round((st.sales - last.sales) * 1000 / last.sales) / 10;
          chip = '<span class="wl-chip ' + (pc >= 0 ? 'up' : 'down') + '">' + ic(pc >= 0 ? 'up' : 'down', 14, 2.6) + (pc >= 0 ? '+' : '') + pc + '% vs last ' + weekday + '</span>';
        } else chip = '<span class="wl-chip">' + ic('receipt', 14, 2.4) + plural(st.count, 'bill', 'bills') + ' today</span>';
        // Smooth curve of sales by hour (running total), like an income chart.
        // Starts at ₹0 before the first hour, so a day whose sales all came in the first hour still shows a rise, not a flat block.
        var cum = [0], run = 0; hv.forEach(function (v) { run += v; cum.push(run); });
        var curve = (function () {
          var W = 220, H = 92, n = cum.length, mx = Math.max.apply(null, cum.concat([1]));
          var pts = cum.map(function (v, i) { return [n > 1 ? i * W / (n - 1) : W / 2, H - 6 - (v / mx) * (H - 16)]; });
          var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
          for (var i = 1; i < pts.length; i++) {
            var p0 = pts[i - 2] || pts[i - 1], p1 = pts[i - 1], p2 = pts[i], p3 = pts[i + 1] || p2;
            var cy = function (y) { return Math.max(Math.min(p1[1], p2[1]), Math.min(Math.max(p1[1], p2[1]), y)); }; // no dip above the top or below the start
            d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + cy(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + cy(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
          }
          return '<svg class="wl-curve" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="wlFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5C9E3A" stop-opacity=".35"/><stop offset="1" stop-color="#5C9E3A" stop-opacity="0"/></linearGradient></defs>' +
            '<path d="' + d + ' L' + W + ' ' + H + ' L0 ' + H + 'Z" fill="url(#wlFill)"/><path d="' + d + '" fill="none" stroke="#5C9E3A" stroke-width="2.6" stroke-linecap="round"/></svg>';
        })();
        // Weekly glow bars (owner request 29 Nov 2026, from a sample analytics card): last 7 days, today lit in KIRO
        // red-orange, a dotted line at the daily average, and the week's total with the change against the week before.
        var weekCard = (function () {
          var tk = todayKey(), days = [], tot = 0, prev = 0;
          for (var i = 6; i >= 0; i--) { var k = shiftDay(tk, -i), v = dayStats(k).sales; days.push({ k: k, v: v }); tot += v; }
          for (var j = 13; j >= 7; j--) prev += dayStats(shiftDay(tk, -j)).sales;
          var mx = Math.max.apply(null, days.map(function (d) { return d.v; }).concat([1])), avg = Math.round(tot / 7);
          var pc = prev > 0 ? Math.round((tot - prev) * 1000 / prev) / 10 : null;
          var trend = pc == null ? '<span class="wk-sub">Last 7 days</span>' : '<span class="wk-pc ' + (pc >= 0 ? 'up' : 'down') + '">' + (pc >= 0 ? '↑ +' : '↓ ') + Math.abs(pc) + '%</span><span class="wk-sub">vs the week before</span>';
          var avgPct = tot > 0 ? Math.round(avg / mx * 100) : 0;
          var bars = days.map(function (d) {
            var dt = new Date(d.k + 'T12:00:00Z'), lab = dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }), now = d.k === tk;
            var h = d.v ? Math.max(14, Math.round(d.v / mx * 100)) : 6;
            return '<span class="wk-col' + (now ? ' now' : '') + '" title="' + esc(dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: TZ })) + ': ' + moneyC(d.v) + '"><span class="wk-well"><i style="height:' + h + '%"></i></span><em>' + esc(lab) + '</em></span>';
          }).join('');
          return '<button type="button" class="wl-card wk-card" data-act="goto" data-arg="reports" aria-label="Sales in the last 7 days, ' + moneyC(tot) + '. Open Reports">' +
            '<span class="wk-top"><span class="wk-t">This week</span>' + ic('chart', 18, 2.2) + '</span>' +
            '<span class="wk-sum"><b class="tnum">' + moneyC(tot) + '</b><span class="wk-tr">' + trend + '</span></span>' +
            '<span class="wk-bars" aria-hidden="true">' + bars +
              (tot > 0 ? '<span class="wk-avg" style="bottom:calc(' + avgPct + '% * (100% - 26px) / 100% + 26px)"><span>Avg ' + moneyC(avg) + '</span></span>' : '') +
            '</span></button>';
        })();
        // Channels as a 2 x 2 grid: the three busiest channels plus "add a partner order".
        var ctot = {}, ccnt = {};
        S.orders.forEach(function (o) {
          if ((o.status !== 'billed' && o.status !== 'paid') || !o.billedAt || dayKeyOf(o.billedAt) !== tk) return;
          var k = o.platform || 'counter', b2 = o.snapshot || billOf(o); ctot[k] = (ctot[k] || 0) + b2.total; ccnt[k] = (ccnt[k] || 0) + 1;
        });
        var CH = { counter: ['Counter', 'K', '#2E2E35'], website: ['Website', 'W', '#2563EB'] };
        deliveryApps().forEach(function (a) { CH[a.id] = [a.name, a.letter, a.color]; });
        Object.keys(ctot).forEach(function (k) { if (!CH[k] && appLook(k)) CH[k] = appLook(k); });
        // Only channels the shop actually uses (owner, 17 Dec 2026: "if I add, only then it comes there"): the counter,
        // any channel that has ever had an order (Add → Partner order), and any channel turned on in Settings → Channels.
        var usedCh = {}; S.orders.forEach(function (o) { if (o.platform) usedCh[o.platform] = 1; });
        var onCh = (S.settings.home && S.settings.home.channels) || [];
        var chIds = ['counter'].concat(deliveryAppIds(), ['website']).concat(Object.keys(ctot).filter(function (k) { return !CH[k]; }))
          .filter(function (k) { return k === 'counter' || usedCh[k] || ctot[k] || onCh.indexOf(k) >= 0; });
        // Zomato, Swiggy and other partner channels are part of Growth; Starter shows only its own counter.
        if (!featOK('partner')) chIds = chIds.filter(function (k) { return k === 'counter' || ctot[k]; });
        chIds.sort(function (a2, b2) { return (a2 === 'counter' ? -1 : 0) - (b2 === 'counter' ? -1 : 0) || (ctot[b2] || 0) - (ctot[a2] || 0); });
        var chSum = Object.keys(ctot).reduce(function (a2, k2) { return a2 + (ctot[k2] || 0); }, 0);
        var chTiles = chIds.slice(0, 3).map(function (k) {
          var c = CH[k] || [partnerName(k), partnerName(k).charAt(0).toUpperCase(), '#7C3AED'];
          // Each channel box is filled with its own brand colour, like the Money in / Spent boxes (owner, 6 Dec 2026).
          var hx = c[2].replace('#', ''), rgb = parseInt(hx.slice(0, 2), 16) + ' ' + parseInt(hx.slice(2, 4), 16) + ' ' + parseInt(hx.slice(4, 6), 16);
          return '<button type="button" class="wl-ch wl-chc" style="--chc:' + rgb + '" data-act="chanBills" data-arg="' + k + '" aria-label="' + esc(c[0]) + ': ' + money(ctot[k] || 0) + ' today, ' + plural(ccnt[k] || 0, 'bill', 'bills') + '">' +
            // Rich card (owner, 6 Dec 2026): logo and name on top, big amount, bills and share of today, a share bar.
            (function () {
              var pct = chSum ? Math.round((ctot[k] || 0) * 100 / chSum) : 0;
              return '<span class="chx-top">' + chanAv(k) + '<em>' + esc(c[0]) + '</em><span class="chx-go" aria-hidden="true">' + ic('chevron', 18, 2.6) + '</span></span>' +
                '<b class="tnum">' + moneyC(ctot[k] || 0) + '</b>' +
                '<span class="chx-sub">' + plural(ccnt[k] || 0, 'bill', 'bills') + ' · ' + pct + '% of today</span>' +
                '<span class="chx-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' +
                '<span class="chx-wm" aria-hidden="true">' + esc(c[1]) + '</span>';
            })() + '</button>';
        }).join('') + (can('online') ? '<button type="button" class="wl-ch wl-chadd" data-act="partnerNew" aria-label="Add a partner order"><span class="wl-av wl-add">' + ic('plus', 20, 2.6) + '</span><b>Add</b><em>Partner order</em></button>' : '');
        // Recent activity: bills coming in and expenses going out, newest first.
        var acts = [];
        S.orders.forEach(function (o) { if (o.invoiceNo && o.billedAt && (o.status === 'billed' || o.status === 'paid')) acts.push({ at: o.billedAt, o: o }); });
        (S.expenses || []).forEach(function (e) { acts.push({ at: e.at, e: e }); });
        acts.sort(function (a2, b2) { return a2.at < b2.at ? 1 : -1; });
        var ago = function (iso) { var mm = minsSince(iso); return mm < 1 ? 'Just now' : mm < 60 ? mm + ' min ago' : mm < 1440 ? Math.floor(mm / 60) + ' h ago' : fmtDate(iso); };
        var actRows = acts.slice(0, 4).map(function (x) {
          if (x.o) {
            var b3 = x.o.snapshot || billOf(x.o), unpaid = x.o.status !== 'paid';
            return '<button type="button" class="wl-act" data-act="billDetail" data-arg="' + x.o.id + '"><span class="wl-ai in">' + ic('down', 18, 2.6) + '</span><span class="wl-at"><b>' + esc(x.o.token ? tokenOf(x.o) : 'Bill ' + x.o.invoiceNo) + '</b><em>' + esc(whereOf(x.o)) + ' · ' + ago(x.at) + (unpaid ? ' · <i class="wl-np">Not paid</i>' : '') + '</em></span><span class="wl-amt tnum">+' + moneyC(b3.total) + '</span></button>';
          }
          return '<button type="button" class="wl-act" data-act="goto" data-arg="expenses"><span class="wl-ai out">' + ic('up', 18, 2.6) + '</span><span class="wl-at"><b>' + esc(x.e.supplier || x.e.category || 'Expense') + '</b><em>' + esc(x.e.category || 'Expense') + ' · ' + ago(x.at) + '</em></span><span class="wl-amt tnum out">−' + moneyC(x.e.amountPaise) + '</span></button>';
        }).join('');
        // Tunnel card (owner request 1 Dec 2026, from a sample wallet app): greeting on the page, then one card with a
        // KIRO-red grid tunnel, today's sales big in the middle, a glass pill, a black action bar across the edge,
        // and today's three figures underneath. Same numbers and actions as before.
        var dueT = st.unpaid + st.by.credit;
        var pillT = chip.replace('<span class="wl-chip', '<span class="tn-pill-in wl-chip');
        // Modern bill count (owner request 1 Dec 2026): a live dot with a soft ripple, the count, and the average bill.
        var avgT = st.count ? Math.round(st.sales / st.count) : 0;
        pillT = '<span class="tn-live" aria-hidden="true"><i></i></span><b class="tn-cnt tnum" id="tn-cnt">' + st.count + '</b><span class="tn-pw">' + (st.count === 1 ? 'bill' : 'bills') + ' today</span>' +
          (st.count ? '<span class="tn-sep" aria-hidden="true"></span><span class="tn-pw">Avg <b class="tnum">' + moneyC(avgT) + '</b></span>' : '');
        // The amount rolls up from the last figure shown to the new one (once per change, not on every redraw).
        var tnTo = st.sales, tnFrom = typeof UI.tnShown === 'number' ? UI.tnShown : tnTo; UI.tnShown = tnTo;
        if (tnFrom !== tnTo) setTimeout(function () { tnRoll(tnFrom, tnTo); }, 30);
        // Light bar with a small coloured icon on each button (owner request 2 Dec 2026).
        var tnBtn = function (act, arg, label, icon) { return '<button type="button" class="tn-b" data-act="' + act + '"' + (arg ? ' data-arg="' + arg + '"' : '') + ' style="--c:' + ({ wallet: '#B91C1C', receipt: '#1D4ED8', qr: '#047857', box: '#78350F', grid: '#334155', users: '#0F766E', table: '#0F766E', pot: '#BE185D' }[icon] || '#475569') + '">' + (icon ? '<em class="tn-bi" aria-hidden="true">' + ic(icon, 16, 2.4) + '</em>' : '') + '<span>' + label + '</span></button>'; };
        var barT = [
          can('expenses') && featOK('expenses') ? tnBtn('expenseAdd', '', 'Expense', 'wallet') : '',
          can('bills') ? tnBtn('goto', 'bills', 'Bills', 'receipt') : tnBtn('showQr', '', 'UPI QR', 'qr'),
          can('menu') && featOK('stockMove') ? tnBtn('stockOutPick', '', 'Stock out', 'box') : '',
          // Attendance in place of More for the owner and managers, for the daily entry (owner request 7 Dec 2026).
          // Settings stays one tap away on the gear button above.
          attMarker() && featOK('attendance') ? tnBtn('goto', 'attendance', 'Attendance' + (attTodayOpen() ? '<i class="tn-bn">' + attTodayOpen() + '</i>' : ''), 'users') : tnBtn('nav', 'more', 'More', 'grid')
        ].filter(Boolean);
        // Standard (basic plan) has no button bar here (owner, 7 Dec 2026): its Operations card already has Kitchen,
        // Menu, Tables and Bills, so the bar only repeated them.
        var noBar = !featOK('expenses');
        barT = barT.join('');
        var cellT = function (cls, label, val, id) { var icn = { in: 'down', out: 'up', due: 'down', topay: 'clock' }[cls]; return '<div class="tn-cell ' + cls + '"><span class="tn-tx"><span class="tn-cl"><span class="tn-ico" aria-hidden="true">' + ic(icn, 12, 3) + '</span>' + label + '</span><b class="tnum">' + val + '</b></span></div>'; };
        var heroHtml = '<section class="home-hero wl tn' + (noBar ? ' tn-nobar' : '') + '" aria-label="Today’s sales">' +
          '<div class="wl-panel tpl-simple tn-wrap' + (window.__kiroIntro ? ' wl-intro' : '') + '">' +
            // Round profile picture (owner request 1 Dec 2026): the shop's logo, or the KIRO mark until one is added. Opens the shop profile.
            (multiBranch() ? '<button type="button" class="wl-br" data-act="branchPick" aria-label="Branch: ' + esc(curBranch().name) + '. Change branch">' + ic('store', 14, 2.4) + '<span>' + esc(curBranch().name) + '</span>' + ic('chevron', 14, 2.6) + '</button>' : '') +
            // Hidden copies kept for screen readers, the number animation and older checks.
            '<b class="wl-amt-big tnum dmx-sr" id="today-sales">' + whole + (paise ? '<small>' + paise + '</small>' : '') + '</b>' +
            '<div class="dmx-num flaps tn-hide' + numPlayAttr() + '">' + flapNumber(whole, paise) + '</div>' +
            '<span class="wl-sub tn-hide"><span>Collected <b class="tnum" id="today-collected">' + moneyC(collected) + '</b></span><span>Not paid <b class="tnum" id="today-unpaid">' + moneyC(dueT) + '</b></span><span>Spent <b class="tnum" id="today-exp">' + moneyC(st.expTotal) + '</b></span></span>' +
            '<div class="tn-card">' +
              '<div class="tn-art">' +
                // Big red KIRO logo, softly blurred, behind the card (owner request 1 Dec 2026).
                '<img class="tn-bglogo" alt="" aria-hidden="true" src="' + KIRO_MARK_SRC + '">' +
              '<div class="wl-top tn-in">' + /* round logo removed at the owner's request (1 Dec 2026); the shop profile is under More */ '<span class="tn-sp"></span>' +
              '<span class="wl-btns"><button type="button" class="wl-rb wl-rich wl-refresh' + (UI.refreshing ? ' spin' : '') + '" data-act="appRefresh" aria-label="Refresh">' + ic('refresh', 20, 2.2) + '</button><button type="button" class="wl-rb wl-rich" data-act="nav" data-arg="more" aria-label="Settings, staff, menu and stock">' + tileIc('gear', 20) + '</button>' +
              '<button type="button" class="wl-rb wl-rich" data-act="alertsSheet" aria-label="Notifications' + (notifCount() ? ', ' + notifCount() + ' new' : '') + '">' + tileIc('bell', 20) + (notifCount() ? '<i class="wl-cnt">' + (notifCount() > 9 ? '9+' : notifCount()) + '</i>' : '') + '</button></span></div>' +
                '<p class="tn-l">Today’s sales <i>·</i> <span class="wl-cur">' + esc(dateTxt) + '</span></p>' +
                '<div class="tn-amt tnum' + ((String(whole).replace(/^[^0-9]+/, '') + paise).length > 9 ? ' tn-xl' : (String(whole).replace(/^[^0-9]+/, '') + paise).length > 6 ? ' tn-lg' : '') + '"><span class="tn-r">' + esc(CURSYM()) + '</span><span id="tn-num">' + esc(String(whole).replace(/^[^0-9]+/, '')) + '</span>' + (paise ? '<small>' + esc(paise) + '</small>' : '') + '</div>' +
                (can('bills') ? '<button type="button" class="tn-pill" data-act="goto" data-arg="bills" aria-label="Open bills">' + pillT + '</button>' : '<span class="tn-pill">' + pillT + '</span>') +
              '</div>' +
              (noBar ? '' : '<nav class="tn-bar" aria-label="Main actions">' + barT + '</nav>') +
              // Three tiles (owner 18 Dec 2026): To pay (you owe suppliers), To collect (customers owe you), Spent (paid out today).
              '<div class="tn-stats">' + (featOK('expenses') ? cellT('topay', 'To pay', moneyC((S.expenses || []).reduce(function (t, e) { return inBranch(e) ? t + expOwed(e) : t; }, 0))) : '') + cellT('due', 'To collect', moneyC(dueT)) + (featOK('expenses') ? cellT('out', 'Spent', moneyC((function () { var tk = todayKey(), t = 0; (S.expenses || []).forEach(function (e) { if (inBranch(e) && !expIsUnpaid(e) && dayKeyOf(e.at) === tk) t += e.amountPaise; }); (S.expensePays || []).forEach(function (q) { if (inBranch(q) && dayKeyOf(q.at) === tk) t += q.amountPaise; }); return t; })())) : '') + '</div>' +
            '</div>' +
          '</div>' +
          '<!--kiro-sc-->' +
          // Channels and the sales chart are part of Growth and above; Starter keeps Home to the sales panel and buttons.
          (true /* Channels removed from Home (owner 20 Dec 2026, 10:30 pm) */ ? '<!--kiro-owe-->' : '<div class="wl-sheet"><span class="wl-grab" aria-hidden="true"></span>' +
            // "Your sales" weekly card removed from Home at the owner's request (1 Dec 2026); sales are in Reports.
            '<div class="wl-two wl-solo"><div><h2 class="wl-h">Channels</h2><div class="wl-grid">' + chTiles + '</div></div></div>' +
            /* Recent activity removed from Home at the owner's request; bills are under History. */
          '</div>') +
          '</section>';
        return heroHtml;
      })(),
      
      // Shortcuts in the same style as the More page: one white card per group, 4 solid-colour icons per row.
      (function () {
        var edit = can('home') ? '<button class="link mg-edit" data-act="shortcutsEdit">Edit</button>' : '';
        var strip = function (t) {
          // One useful line per group, with a picture and a More button (a banner row under the icons).
          var low = can('menu') ? stockLowList().length : 0, exp = can('menu') ? expiringList().length : 0, line = '', act = '', arg = '', art = '';
          if (t === 'Operations') {
            if (exp) { line = '<b>' + plural(exp, 'item', 'items') + '</b> expiring soon'; act = 'stockExpView'; art = 'stock'; }
            else if (low) { line = '<b>' + plural(low, 'item', 'items') + '</b> low in stock'; act = 'goto'; arg = 'stock'; art = 'stock'; }
            else if (can('settings')) { line = 'Show your <b>UPI QR</b>'; act = 'showQr'; art = 'upi'; }
          } else {
            var owed = can('credit') ? creditBook().reduce(function (sm, r) { return sm + (r.owed > 0 ? r.owed : 0); }, 0) : 0;
            if (owed) { line = 'Credit due <b class="good">' + moneyC(owed) + '</b>'; act = 'goto'; arg = 'credit'; art = 'credit'; }
            else if (can('reports')) { line = '<b>Close today</b> &amp; send report'; act = 'goto'; arg = 'closeday'; art = 'closeday'; }
          }
          if (!line) return '';
          var a = ' data-act="' + act + '"' + (arg ? ' data-arg="' + arg + '"' : '');
          return '<div class="pp-strip"><button type="button" class="pp-line"' + a + '><span class="pp-t">' + line + '</span><span class="pp-art" aria-hidden="true">' + scArt(art) + '</span></button>' +
            '<button type="button" class="pp-more"' + a + '>More<span class="pp-arr" aria-hidden="true">' + ic('back', 16, 2.6) + '</span></button></div>';
        };
        var card = function (t, ids, first) { ids = ids.filter(function (id) { var d = SHORTCUTS[id]; return !(d && d.act === 'goto' && FEAT_PLAN[d.arg] && !featOK(d.arg)); }); return ids.length ? '<section class="mg-card hsc hsc-head" aria-label="' + t + '">' + /* Headings back on Home at the owner's request (6 Dec 2026): "Operations" and "Accounting". Shortcuts are still edited from More > Edit home shortcuts. */ '<h2 class="hsc-h">' + t + '</h2><div class="mg-grid">' + ids.map(function (id) { return homeMgTile(id, counts); }).join('') + '</div></section>' : ''; }; /* info line + More removed at the owner's request (v287) */
        // New bill already has the red + button, so it is not repeated as a shortcut.
        var scs = currentShortcuts().filter(function (id) { return id !== 'newBill'; });
        // Bills has its own big button above, so its shortcut spot shows the Credit book instead.
        var bi = scs.indexOf('bills');
        if (bi >= 0) { if (scs.indexOf('credit') < 0 && can('credit')) scs[bi] = 'credit'; else scs.splice(bi, 1); }
        var ops = scs.filter(function (id) { return ACCT_SC.indexOf(id) < 0; }), acc = scs.filter(function (id) { return ACCT_SC.indexOf(id) >= 0; });
        // Starter has few shortcuts, so they sit together in one card, in the owner's order.
        if (!featOK('reports')) {
          ops = scs.filter(function (id) { var x = SHORTCUTS[id]; return !(x && x.act === 'goto' && FEAT_PLAN[x.arg] && !featOK(x.arg)); }); acc = [];
          // Standard (operations only, 7 Dec 2026): fill the card with the four things the plan has.
          ['tablesSc', 'bills'].forEach(function (id) { if (ops.indexOf(id) < 0 && SHORTCUTS[id] && can(SHORTCUTS[id].perm)) ops.push(id); });
        }
        // Wide screens (iPad, computer): Operations and Accounting side by side, tiles spread evenly (owner request 7 Dec 2026).
        // Few shortcuts (for example a cashier: Kitchen, Online orders, Credit book, Expenses): one card, no half-empty rows (owner request 7 Dec 2026).
        if (ops.length && acc.length && ops.length + acc.length <= 4) { ops = ops.concat(acc); acc = []; }
        return (ops.length || acc.length) ? card(acc.length ? 'Operations' : (ops.some(function (id) { return ACCT_SC.indexOf(id) >= 0; }) ? 'Shortcuts' : 'Operations'), ops, true).replace('class="mg-card hsc', 'class="mg-card hsc' + (ops.length && acc.length ? ' hsc-half' : '')) + card('Accounting', acc, !ops.length).replace('class="mg-card hsc', 'class="mg-card hsc' + (ops.length && acc.length ? ' hsc-half' : '')) : '<section class="mg-card hsc"><div class="mg-hrow"><h2 class="mg-h">Shortcuts</h2>' + edit + '</div><p class="empty">No shortcuts yet. Tap Edit to add some.</p></section>';
      })()) +
      (isDesk() ? deskInsights(st) : '') +
      /* Needs attention list removed from Home: the bell at the top right shows it. */
      
      '</main></div>' + navHtml('home');
  };

  // ===================== PC dashboard (owner request 3 Dec 2026) =====================
  // Computers only (mouse, wide screen): a warm KIRO-red hero with a greeting, two actions and a glass card with
  // today's sales; under it a sales overview chart (week, month or year), four small cards (cash, UPI, card,
  // to collect), recent bills and expenses, and today's top items. Phones and iPads keep their Home as it is.
  var homeClassic = SCREENS.home;
  var PCD_MQ = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1100px)');
  try { PCD_MQ.addEventListener('change', function () { if (UI.screen === 'home') render(); }); } catch (e) {}
  var PCD_UP = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M9 7h8v8"/></svg>';
  var PCD_DN = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7l10 10"/><path d="M17 9v8H9"/></svg>';