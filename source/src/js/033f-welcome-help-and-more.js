  // ---------- Welcome screen: mosaic, Help and more (owner request 17 Dec 2026) ----------
  // Before anyone has a business, the first screen also offers: WhatsApp / call / email support, Plans and prices,
  // How KIRO works, and Your data. Support contacts are the ones on kiro's website and the owner's email.
  SUPPORT.email = SUPPORT.email || 'kirotick@gmail.com';
  function supPhone() { return String(SUPPORT.phone || '').replace(/\D/g, ''); }
  var WA_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 8.5c0 3.3 3.2 6.5 6.5 6.5l1.2-1.6-2.1-1-1 .9a5 5 0 0 1-2.9-2.9l.9-1-1-2.1z"/></svg>';
  var MAIL_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/></svg>';
  var CALL_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 7.1 7.1l1.4-2.3L21 15.5V19a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>';
  // Clear order (owner feedback 17 Dec 2026): one bold main action, a lighter second action, then a compact
  // "Talk to us" row and a short "Learn about KIRO" list, so help never competes with getting started.
  SCREENS.welcome = function () {
    setTop('brand');
    var ph = supPhone(), msg = encodeURIComponent('Hi KIRO, I need help setting up my business.');
    // Plain list, no icons (owner feedback 17 Dec 2026): name on the left, detail on the right, arrow.
    var row = function (cls, tagAttrs, name, detail) {
      var tag = tagAttrs.indexOf('href=') === 0 ? 'a' : 'button';
      return '<' + tag + ' class="wc-li ' + cls + '" ' + (tag === 'button' ? 'type="button" ' : '') + tagAttrs + '><span class="wc-ln">' + name + '</span><span class="wc-ld">' + detail + '</span>' + ic('chevron', 16, 2.4) + '</' + tag + '>';
    };
    return '<div class="screen auth-screen auth-mos wc-screen">' + banner() + kiroMosaic(144) + '<div class="auth"><section class="auth-form wc-form">' +
      '<div class="auth-head"><h1 tabindex="-1">Welcome to KIRO</h1><p class="t2">Billing, kitchen and accounts for your shop, in one place.</p></div>' +
      '<div class="wc-main">' +
        '<button type="button" class="wc-go" data-act="welcomeNew"><span class="wc-go-tx"><b>Create a new business</b><span>Set up your shop in under a minute</span></span><span class="wc-go-ar" aria-hidden="true">' + ic('chevron', 20, 2.6) + '</span></button>' +
        '<button type="button" class="wc-have" data-act="welcomeHave">I already have an account</button>' +
      '</div>' +   /* Install link and version line moved off the Welcome screen (owner 20 Dec 2026); Install is now in About, the version too */
      '</section></div>' +
      // Two round buttons at the bottom corners (owner request 17 Dec 2026): Help on the left, About on the right.
      // Each opens a small card above it; tap outside or press Esc to close.
      (UI.wcPop ? '<button type="button" class="wc-scrim" data-act="wcPop" data-arg="" aria-label="Close"></button>' : '') +
      '<div class="wc-corners">' +
        wcCorner('help', 'left', '?', 'Help', '<p class="wc-pt">Talk to us</p><div class="wc-list">' +
          (ph ? row('wc-wa', 'href="https://wa.me/' + ph + '?text=' + msg + '" target="_blank" rel="noopener"', 'WhatsApp', 'Chat with us') +
            row('wc-call', 'href="tel:+' + ph + '"', 'Call', esc(SUPPORT.phone)) : '') +
          row('wc-mail', 'href="mailto:' + esc(SUPPORT.email) + '?subject=' + encodeURIComponent('KIRO help') + '"', 'Email', esc(SUPPORT.email)) + '</div>') +
        wcCorner('about', 'right', 'i', 'About', '<p class="wc-pt">About KIRO</p><div class="wc-list">' +
          (STORE_APP ? '' : row('wc-plans', 'data-act="wcSheet" data-arg="wcPlans"', 'Plans and prices', 'From ' + planPriceShort())) +
          row('wc-how', 'data-act="wcSheet" data-arg="wcHow"', 'How KIRO works', '4 steps') +
          row('wc-data', 'data-act="wcSheet" data-arg="wcData"', 'Your data', 'On your device') +
          row('wc-privacy', 'href="https://www.kirobill.com/privacy.html" target="_blank" rel="noopener"', 'Privacy policy', 'What KIRO keeps') +
          (appInstalled() || STORE_APP ? '' : row('wc-inst', 'data-act="installApp"', 'Install KIRO', 'On this ' + esc(devWord()))) + '</div>' +
          '<p class="wc-ver">KIRO ' + esc(APP_VERSION) + ' · Tick. Paid. Done.</p>') +
      '</div></div>';
  };
  function wcCorner(key, side, glyph, label, card) {
    var open = UI.wcPop === key;
    return '<div class="wc-corner wc-' + side + (open ? ' open' : '') + '">' +
      (open ? '<div class="wc-pop" role="dialog" aria-label="' + label + '" id="wc-pop-' + key + '">' + card + '</div>' : '') +
      '<button type="button" class="wc-round" data-act="wcPop" data-arg="' + (open ? '' : key) + '" aria-expanded="' + open + '" aria-controls="wc-pop-' + key + '">' +
      '<span class="wc-glyph" aria-hidden="true">' + (open ? '×' : glyph) + '</span><span class="wc-rl">' + label + '</span></button></div>';
  }
  ACT.wcPop = function (el) {
    UI.wcPop = el.dataset.arg || null; render();
    if (UI.wcPop) setTimeout(function () { var f = document.querySelector('.wc-pop .wc-li'); if (f) f.focus(); }, 30);
  };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && UI.wcPop && UI.screen === 'welcome') { UI.wcPop = null; render(); } });
  function planPriceShort() { var p = PLANS[0]; return p.pricePaise != null && isIN() ? INR_FMT.format(p.pricePaise / 100) : 'one price'; }
  ACT.wcSheet = function (el) { UI.wcPop = null; render(); openSheet(el.dataset.arg, {}); };
  SHEETS.wcPlans = function () {
    var rows = PLANS.map(function (p) {
      return '<div class="wc-plan' + (p.code === 'pro' ? ' best' : '') + '">' + (p.code === 'pro' ? '<span class="pl-best">Recommended</span>' : '') +
        '<div class="wc-plan-top"><b>' + esc(p.name) + '</b><span>' + (p.pricePaise == null && !p.outletPaise ? 'Ask us' : esc(planPriceLine(p))) + '</span></div>' +
        '<p class="t2" style="margin:0">' + esc(p.line) + '</p><ul class="wc-feats">' + p.feats.map(function (f) { return '<li>' + ic('check', 16, 2.6) + '<span>' + esc(f) + '</span></li>'; }).join('') + '</ul></div>';
    }).join('');
    return { title: 'Plans and prices', body: '<div class="form">' + rows + '<p class="hint" style="margin:0">Billing, menu, tables and kitchen work on every plan. You choose a plan after you create your business.</p>' +
      '<button class="btn btn-primary block" data-act="wcStart">Create a new business</button></div>' };
  };
  SHEETS.wcHow = function () {
    var steps = [['store', 'Create your business', 'Shop name, your mobile number, a password and a quick PIN. Under a minute.'],
      ['list', 'Answer a few questions', 'Your team and their logins, menu (type it or snap a photo), printers, bills a day, payments and tax. Skip any.'],
      ['receipt', 'Start billing', 'Take orders, send them to the kitchen, get paid by UPI, cash or card. Print the bill or send it on WhatsApp.'],
      ['check', 'Close the day', 'See sales, payments and expenses for the day, and what is left in stock.']];
    return { title: 'How KIRO works', body: '<div class="form"><ol class="wc-steps">' + steps.map(function (s, i) {
      return '<li><span class="wc-sn" aria-hidden="true">' + (i + 1) + '</span><span><b>' + s[1] + '</b><span class="t2">' + s[2] + '</span></span></li>';
    }).join('') + '</ol><button class="btn btn-primary block" data-act="wcStart">Create a new business</button></div>' };
  };
  SHEETS.wcData = function () {
    var pts = ['Your business is saved on this phone, tablet or computer. Billing keeps working without internet.',
      'Passwords and PINs are kept only as scrambled codes. Nobody can read them back, not even KIRO.',
      'Make a backup file in Settings → Backup and data → Backup, and keep it safe. It brings your business back on a new device.',
      'Signing in from any phone comes when KIRO’s online account is switched on. We will tell you before anything moves online.'];
    return { title: 'Your data', body: '<div class="form"><ul class="wc-feats wc-data-l">' + pts.map(function (t) { return '<li>' + ic('lock', 16, 2.4) + '<span>' + t + '</span></li>'; }).join('') + '</ul>' +
      '<a class="btn btn-soft block" href="mailto:' + esc(SUPPORT.email) + '?subject=' + encodeURIComponent('KIRO data question') + '">Ask us about your data</a></div>' };
  };
  ACT.wcStart = function () { closeSheet(true); go('setup'); };
