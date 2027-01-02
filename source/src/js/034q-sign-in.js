  // ---------- One sign-in screen (owner decisions 27 Dec 2026) ----------
  // The first screen is only "Sign in": username or email, and password or passcode.
  //   - staff: username + 6-digit passcode, made by the owner on the Staff page (server: kiro-database 0025, Edge
  //     Function "staff"; 5 wrong passcodes lock the login for 15 minutes);
  //   - owners: email + password; "Forgot password" emails an 8-digit code;
  //   - demos: the demo username + password the KIRO team gave (demo1234).
  // New shops start on the website (See plans). Scan KIRO QR and the owner code login are no longer on this screen
  // (a QR link opened from the phone camera still works).
  // A new phone or computer gets the shop from the online copy (bills, menu, tables...) and its own bill series.
  var SI = { step: 'form', busy: false, msg: '', who: '', email: '', note: '' };
  var SI_PLANS = 'https://www.kirobill.com/pricing.html';
  var SI_USER = /^[a-z][a-z0-9]{2,23}$/;
  function siFail(m, field) {
    // A wrong mobile/username/email or password from the server: both fields red, the words under the password, and the
    // "Login failed" box (it never says which of the two was wrong).
    if (!field && SI.step === 'form' && SI.mode !== 'otp' && /wrong|incorrect/i.test(m)) field = 'both';
    SI.busy = false; SI.msg = m; SI.field = field || ''; render();
  }
  function siNet(e) { return /fetch|network|load/i.test(String(e && e.message || e)) ? 'No internet. Connect and try again.' : null; }

  var welcomeSi = SCREENS.welcome;
  SCREENS.welcome = function () {
    var h = welcomeSi();
    if (UI.screen !== 'welcome') return h;
    var a = h.indexOf('<section class="auth-form wc-form">'); if (a < 0) return h;
    var b = h.indexOf('</section>', a); if (b < 0) return h;
    return h.slice(0, a) + siCard() + h.slice(b + 10);
  };
  function siEye(id, ac, ph) {
    return '<span class="pw-wrap"><input class="input" id="' + id + '" type="password" autocomplete="' + (ac || 'current-password') + '" maxlength="64" autocapitalize="off" spellcheck="false"' + (ph ? ' placeholder="' + ph + '"' : '') + '>' +
      '<button type="button" class="pw-eye" data-act="pwEye" data-arg="' + id + '" aria-label="Show password" aria-pressed="false">' + ic('eye', 20, 2) + '</button></span>';
  }
  // ---------- log-in helpers (owner design 28 Dec 2026) ----------
  function siRemember() { try { return localStorage.getItem('kiro-remember') !== '0'; } catch (e) { return true; } }
  function siOtpLeft() { return SI.otpAt ? Math.max(0, 60 - Math.floor((Date.now() - SI.otpAt) / 1000)) : 0; }
  function siMmss(n) { return Math.floor(n / 60) + ':' + (n % 60 < 10 ? '0' : '') + (n % 60); }
  var SI_LANGS = [['en', 'EN', 'English'], ['hi', '\u0939\u093f', '\u0939\u093f\u0928\u094d\u0926\u0940'], ['te', '\u0c24\u0c46', '\u0c24\u0c46\u0c32\u0c41\u0c17\u0c41']];
  function siLang() { try { return (S.settings && S.settings.lang) || localStorage.getItem('kiro-lang') || 'en'; } catch (e) { return 'en'; } }
  // The log-in screen follows the device theme (owner 28 Dec 2026): light mode = white side, black logo;
  // dark mode = black side, white logo. The app's own Light/Dark setting wins over the device.
  function siLook() {
    var r = document.documentElement, t = r.getAttribute('data-kiro-theme') || r.getAttribute('data-theme');
    if (t === 'dark' || t === 'light') return t;
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { if (document.getElementById('si-card')) render(); }); } catch (e) { /* old browsers: next render */ }
  function siLangBtn() {
    var cur = siLang();
    document.documentElement.setAttribute('data-login-look', siLook());
    return '<div class="si-top">' + '<div class="si-lang"><label class="sr-only" for="si-lang">Language</label>' + ic('globe', 18, 2) +
      '<select id="si-lang" class="si-lang-sel">' + SI_LANGS.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === cur ? ' selected' : '') + '>' + l[1] + ' \u00b7 ' + l[2] + '</option>'; }).join('') + '</select></div></div>';
  }
  ACT.siShowPw = function (el) {
    var i = document.getElementById('si-pass'); if (!i) return;
    var show = i.type === 'password'; i.type = show ? 'text' : 'password';
    el.textContent = show ? 'Hide' : 'Show'; el.setAttribute('aria-pressed', String(show)); el.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  };
  ACT.siMode = function (el) { var w = document.getElementById('si-who'); if (w) SI.who = w.value.trim(); SI.mode = el.dataset.arg; SI.msg = ''; SI.field = ''; SI.note = ''; render(); };
  function siKeepWho() {
    var r = document.getElementById('si-rem'), on = !r || r.checked;
    try { localStorage.setItem('kiro-remember', on ? '1' : '0'); if (on) localStorage.setItem('kiro-who', SI.who); else localStorage.removeItem('kiro-who'); } catch (e) { /* private mode: nothing kept */ }
  }
  try { if (siRemember() && !SI.who) SI.who = localStorage.getItem('kiro-who') || ''; } catch (e) { /* nothing saved */ }
  // The language works before a shop exists too (kept on this device); inside a shop it is the shop's setting.
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t || t.id !== 'si-lang') return;
    try { localStorage.setItem('kiro-lang', t.value); } catch (x) { /* ignore */ }
    if (S.settings) { S.settings.lang = t.value; save(); }
    if (window.KiroI18N) KiroI18N.setLang(t.value);
    render();
  });
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t) return;
    if (t.id === 'si-who') { var w = t.closest('.si-ic'); if (w) w.classList.toggle('is-num', /^[0-9+\s-]+$/.test(t.value)); }
    if (t.id === 'si-otp') {
      var v = t.value.replace(/[^0-9]/g, '').slice(0, KIRO_CODE_LEN); if (v !== t.value) t.value = v; SI.otp = v;
      var bx = t.parentNode.querySelectorAll('.si-box');
      for (var k = 0; k < bx.length; k++) { bx[k].textContent = v.charAt(k); bx[k].classList.toggle('cur', k === v.length); }
    }
  });
  setInterval(function () {
    var t = document.getElementById('si-otp-t'); if (!t) return;
    var left = siOtpLeft(); if (left > 0) t.textContent = siMmss(left); else render();
  }, 1000);
  // ---------- OTP by email (mobile SMS needs an SMS company: not switched on) ----------
  ACT.siOtpSend = function () {
    if (SI.busy) return;
    var w = document.getElementById('si-who'); if (w) SI.who = w.value.trim();
    var who = SI.who.toLowerCase(); SI.note = '';
    if (!who) return siFail('Type your email to get an OTP.', 'who');
    if (!/@/.test(who)) {
      if (/^[0-9+\s-]+$/.test(who)) return siFail('OTP by SMS is coming soon. Type your email here, or use the Password tab with your mobile number.', 'who');
      return siFail('Staff: use the Password tab with your username and passcode.', 'who');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(who)) return siFail('Enter a valid mobile number or email.', 'who');
    if (siOtpLeft() > 0) return;
    SI.busy = true; SI.busyWhat = 'send'; SI.msg = ''; SI.field = ''; render();
    ownClient().then(function (c) { return c.auth.signInWithOtp({ email: who, options: { shouldCreateUser: false } }); }).then(function (r) {
      SI.busy = false; SI.busyWhat = '';
      if (r && r.error) {
        if (siNet(r.error)) return siFail(siNet(r.error));
        if (/rate|seconds|too many/i.test(r.error.message || '')) { SI.otpAt = Date.now(); return siFail('Please wait a minute, then tap Resend OTP.'); }
        // Same words for an unknown email as for a sent one would hide who has an account; Supabase refuses unknown ones,
        // so say it plainly but without naming the account.
        return siFail('Could not send an OTP to this email. Check it, or use the Password tab.', 'who');
      }
      SI.otpTo = who; SI.otpAt = Date.now(); SI.otp = ''; render();
      var o = document.getElementById('si-otp'); if (o) o.focus();
    }).catch(function (e) { SI.busyWhat = ''; siFail(siNet(e) || 'Could not send the OTP. Try again.'); });
  };
  SUB.siOtpVerify = function () {
    if (SI.busy || !SI.otpTo) return;
    var code = (SI.otp || '').replace(/[^0-9]/g, '');
    if (!kiroCodeOk(code)) return siFail('Type the ' + KIRO_CODE_LEN + '-digit OTP from the email.', 'otp');
    siKeepWho();
    SI.busy = true; SI.busyWhat = 'verify'; SI.msg = ''; SI.field = ''; render();
    var client;
    ownClient().then(function (c) { client = c; return c.auth.verifyOtp({ email: SI.otpTo, token: code, type: 'email' }); }).then(function (r) {
      if (r && r.error) { SI.busyWhat = ''; return siFail(siNet(r.error) || 'That OTP is wrong or has expired. Tap Resend OTP.', 'otp'); }
      SI.busyWhat = ''; SI.otpTo = ''; SI.otp = ''; SI.otpAt = 0;
      return siAfterOwner(client);
    }).catch(function (e) { SI.busyWhat = ''; siFail(siNet(e) || e.message); });
  };
  function siIn(id, label, input) { return '<div class="si-ph-f"><label class="si-lab" for="' + id + '">' + label + '</label>' + input + '</div>'; }
  var SI_QUOTE = { base_paise: 1499900, gst_paise: 269982, total_paise: 1769882 };   // same as kiro_plan_quote() on the server
  function siRs(p) { return '\u20b9' + (Number(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function siCard() {
    var err = '<span class="err" id="si-err" role="alert">' + esc(SI.msg) + '</span>', note = SI.note ? '<p class="t2 si-note" role="status">' + esc(SI.note) + '</p>' : '';
    var body;
    if (SI.step === 'forgot') {
      body = '<div class="auth-head"><h1 tabindex="-1">Forgot password</h1><p class="t2">Owners: type your email. We send a ' + KIRO_CODE_LEN + '-digit code to it.</p></div>' +
        '<form class="form" data-submit="siForgot" novalidate>' +
        field('si-email', 'Email', '<input class="input" id="si-email" type="email" inputmode="email" autocomplete="username email" autocapitalize="off" spellcheck="false" maxlength="120" value="' + esc(SI.email) + '">') +
        err + '<button class="btn btn-primary block" type="submit"' + (SI.busy ? ' disabled' : '') + '>' + (SI.busy ? 'Sending…' : 'Send code') + '</button>' +
        '<p class="t2 si-staff">Staff: ask the owner for a new passcode. They can make one on the Staff page.</p>' +
        '<button type="button" class="link" data-act="siBack">Back to sign in</button></form>';
    } else if (SI.step === 'reset') {
      body = '<div class="auth-head"><h1 tabindex="-1">Set a new password</h1><p class="t2">We emailed an ' + KIRO_CODE_LEN + '-digit code to <b>' + esc(SI.email) + '</b>. It works once.</p></div>' +
        '<form class="form" data-submit="siReset" novalidate>' +
        field('si-code', 'Code from the email', '<input class="input" id="si-code" inputmode="numeric" pattern="[0-9]*" maxlength="10" autocomplete="one-time-code" value="' + esc(SI.code || '') + '">') +
        field('si-new', 'New password', '<span class="pw-wrap"><input class="input" id="si-new" type="password" autocomplete="new-password" maxlength="64"><button type="button" class="pw-eye" data-act="pwEye" data-arg="si-new" aria-label="Show password" aria-pressed="false">' + ic('eye', 20, 2) + '</button></span>', 'At least 8 characters. Mix letters and numbers.') +
        field('si-new2', 'Type it again', '<input class="input" id="si-new2" type="password" autocomplete="new-password" maxlength="64">') +
        err + note + '<button class="btn btn-primary block" type="submit"' + (SI.busy ? ' disabled' : '') + '>' + (SI.busy ? 'Saving…' : 'Save and sign in') + '</button>' +
        '<button type="button" class="link" data-act="siResend"' + (SI.busy ? ' disabled' : '') + '>Send a new code</button>' +
        '<button type="button" class="link" data-act="siBack">Back to sign in</button></form>';
    } else if (!S.settings && ownerLinked()) {
      // This device is already linked as the owner (KIRO QR or owner code) but the shop was not set up yet: carry on.
      var l = kiroLink() || {};
      body = '<div class="auth-head"><h1 tabindex="-1">Finish setting up</h1><p class="t2">This device is linked to <b>' + esc(l.shopName || 'your shop') + '</b>' + (l.shopNo ? ' (' + esc(l.shopNo) + ')' : '') + '.</p></div>' +
        '<div class="wc-main"><button type="button" class="wc-go" data-act="welcomeNew"><span class="wc-go-tx"><b>Set up my shop</b><span>Name, menu and tables. Takes 2 minutes.</span></span><span class="wc-go-ar" aria-hidden="true">' + ic('chevron', 20, 2.4) + '</span></button></div>';
    } else if (SI.step === 'create' || SI.step === 'shop') {
      var nw = SI.nw || {}, full = SI.step === 'create';
      var types = [['restaurant', 'Restaurant'], ['cafe', 'Caf\u00e9'], ['qsr', 'Quick service'], ['bakery', 'Bakery'], ['bar', 'Bar'], ['cloud_kitchen', 'Cloud kitchen'], ['food_truck', 'Food truck'], ['other', 'Other']];
      body = '<div class="auth-head"><h1 tabindex="-1">' + (full ? 'Create new account' : 'Your shop') + '</h1><p class="t2">' + (full ? 'For shop owners. Next you see the plan and pay; your shop opens after payment.' : 'Tell us about your shop. Next you see the plan and pay.') + '</p></div>' +
        '<form class="form si-ig" data-submit="' + (full ? 'siCreate' : 'siShop') + '" novalidate>' +
        siIn('nw-name', 'Your name', '<input class="input" id="nw-name" maxlength="40" autocomplete="name" placeholder="Your name" value="' + esc(nw.owner_name || '') + '">') +
        siIn('nw-shop', 'Shop name', '<input class="input" id="nw-shop" maxlength="80" autocomplete="organization" placeholder="Shop name" value="' + esc(nw.shop_name || '') + '">') +
        siIn('nw-type', 'Type of business', '<select class="input" id="nw-type">' + types.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === (nw.outlet_type || 'restaurant') ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>') +
        siIn('nw-mobile', 'Mobile number', '<input class="input" id="nw-mobile" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="Mobile number" value="' + esc(nw.mobile || '') + '">') +
        (full ? siIn('nw-email', 'Email', '<input class="input" id="nw-email" type="email" inputmode="email" maxlength="120" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="Email" value="' + esc(nw.email || '') + '">') +
          siIn('nw-pass', 'Password (8 or more letters and numbers)', siEye('nw-pass', 'new-password', 'Password')) : '') +
        err + '<button class="btn btn-primary block si-go" type="submit"' + (SI.busy ? ' disabled' : '') + '>' + (SI.busy ? 'Please wait…' : 'Next') + '</button>' +
        '<button type="button" class="link" data-act="siBack">' + (full ? 'I already have an account. Log in' : 'Log out') + '</button></form>';
    } else if (SI.step === 'confirm') {
      body = '<div class="auth-head"><h1 tabindex="-1">Confirm your email</h1><p class="t2">We emailed an ' + KIRO_CODE_LEN + '-digit code to <b>' + esc((SI.nw || {}).email || '') + '</b>.</p></div>' +
        '<form class="form si-ig" data-submit="siConfirm" novalidate>' +
        siIn('si-code', 'Code from the email', '<input class="input" id="si-code" inputmode="numeric" pattern="[0-9]*" maxlength="10" autocomplete="one-time-code" placeholder="' + KIRO_CODE_LEN + '-digit code" value="' + esc(SI.code || '') + '">') +
        err + note + '<button class="btn btn-primary block si-go" type="submit"' + (SI.busy ? ' disabled' : '') + '>' + (SI.busy ? 'Checking…' : 'Confirm') + '</button>' +
        '<button type="button" class="link" data-act="siResendSignup"' + (SI.busy ? ' disabled' : '') + '>Send a new code</button>' +
        '<button type="button" class="link" data-act="siBack">Back to log in</button></form>';
    } else if (SI.step === 'plan') {
      // One price, three short lines, one button (owner 29 Dec 2026: "make it perfect and very simple").
      var q = SI.quote || SI_QUOTE;
      body = '<div class="auth-head si-ph-head"><h1 tabindex="-1">Your KIRO plan</h1><p class="t2">' + esc(SI.shopName || 'Your shop') + (SI.shopNo ? ' \u00b7 ' + esc(SI.shopNo) : '') + '</p></div>' +
        '<div class="si-plan2">' + (q.discount_paise > 0 && q.list_total_paise ? '<p class="si-plan2-off"><span class="si-was">' + siRs(q.list_total_paise) + '</span> <b>You save ' + siRs(q.list_total_paise - q.total_paise) + '</b>' +
          (q.offer && q.offer.ends_at ? ' \u00b7 offer till ' + esc(fmtDate(q.offer.ends_at)) : '') + '</p>' : '') +
        '<p class="si-plan2-p">' + siRs(q.total_paise) + '<small> / year</small></p>' +
        '<p class="si-plan2-s">' + siRs(q.base_paise) + ' + 18% GST (' + siRs(q.gst_paise) + '). 1 outlet.</p>' +
        '<ul class="si-plan2-f"><li>' + ic('check', 18, 2.6) + 'Billing, KOT, tables and QR orders</li><li>' + ic('check', 18, 2.6) + 'Stock, staff, reports and GST</li><li>' + ic('check', 18, 2.6) + 'Every feature, unlimited logins</li></ul></div>' +
        '<div class="form si-ig si-ph">' + err + note +
        '<button type="button" class="btn btn-primary block si-go" data-act="siPay"' + (SI.busy ? ' disabled' : '') + '>' + (SI.busy && SI.busyWhat === 'pay' ? 'Opening Razorpay…' : 'Pay ' + siRs(q.total_paise) + ' securely') + '</button>' +
        (SI.payStarted ? '<button type="button" class="btn block si-paid" data-act="siPaid"' + (SI.busy ? ' disabled' : '') + '>' + (SI.busy && SI.busyWhat === 'check' ? 'Checking…' : 'I have paid') + '</button>' : '') +
        '<p class="t2 si-plan2-x">' + ic('lock', 15, 2.2) + 'Secure payment by Razorpay: UPI, cards, net banking. Your shop opens as soon as it is paid.</p>' +
        '<button type="button" class="link si-out" data-act="siLogout">Log out</button></div>';
    } else {
      // Log in (owner design 28 Dec 2026): Welcome back, Password | OTP, labels above fields with icons, the message
      // under the field that is wrong, Forgot password on the right, a dark Log in button, New to KIRO? Create account.
      var otp = SI.mode === 'otp', fe = SI.field || '';
      var fErr = function (f) { return fe === f ? '<span class="err si-ferr" id="si-err" role="alert">' + ic('alert', 16, 2.2) + esc(SI.msg) + '</span>' : ''; };
      var bad = function (f) { return fe === f || (fe === 'both' && f !== 'otp') ? ' bad' : ''; };
      var inv = function (f) { return fe === f || (fe === 'both' && f !== 'otp') ? ' aria-invalid="true" aria-describedby="si-err"' : ''; };
      var who = '<div class="si-ph-f"><label class="si-lab" for="si-who">Mobile, email or username</label>' +
        '<span class="si-ic' + bad('who') + (/^[0-9+\s-]{1,}$/.test(SI.who || '') ? ' is-num' : '') + '"><span class="si-cc" aria-hidden="true">+91</span>' + ic('mail', 20, 2) +
        '<input class="input" id="si-who" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="120" placeholder="Enter mobile, email or username" value="' + esc(SI.who) + '"' + inv('who') + '></span>' + fErr('who') + '</div>';
      var banner = SI.msg && !fe ? '<div class="si-banner" id="si-err" role="alert">' + ic('alert', 18, 2.2) + esc(SI.msg) + '</div>'
        : (SI.msg && fe === 'both' ? '<div class="si-banner" aria-hidden="true">' + ic('alert', 18, 2.2) + 'Login failed. Please check your details.</div>' : '');
      var tabs = '<div class="si-tabs" role="tablist" aria-label="How to log in">' +
        '<button type="button" role="tab" aria-selected="' + !otp + '" class="' + (otp ? '' : 'on') + '" data-act="siMode" data-arg="pw">Password</button>' +
        '<button type="button" role="tab" aria-selected="' + otp + '" class="' + (otp ? 'on' : '') + '" data-act="siMode" data-arg="otp">OTP</button></div>';
      var remember = '<label class="si-rem"><input type="checkbox" id="si-rem"' + (siRemember() ? ' checked' : '') + '><span>Remember me</span></label>';
      if (!otp) {
        body = '<div class="auth-head si-ph-head"><h1 tabindex="-1">Welcome back</h1><p class="t2">Log in to your restaurant</p></div>' + tabs +
          '<form class="form si-ig si-ph" data-submit="siLogin" novalidate>' + who +
          '<div class="si-ph-f"><label class="si-lab" for="si-pass">Password</label><span class="si-ic' + bad('pass') + '">' + ic('lock', 20, 2) +
          '<input class="input" id="si-pass" type="password" autocomplete="current-password" maxlength="64" autocapitalize="off" spellcheck="false" placeholder="Enter password"' + inv('pass') + '>' +
          '<button type="button" class="si-show" data-act="siShowPw" aria-pressed="false" aria-label="Show password">Show</button></span>' + (fe === 'both' ? '<span class="err si-ferr" id="si-err" role="alert">' + ic('alert', 16, 2.2) + esc(SI.msg) + '</span>' : fErr('pass')) + '</div>' +
          '<div class="si-row">' + remember + '<button type="button" class="link si-forgot si-forgot-r" data-act="siForgotOpen">Forgot password?</button></div>' +
          banner + note + '<button class="btn btn-primary block si-go" type="submit"' + (SI.busy ? ' disabled' : '') + '>' + (SI.busy ? 'Logging in…' : 'Log in') + '</button></form>';
      } else {
        var sent = !!SI.otpTo, left = siOtpLeft();
        var boxes = ''; for (var k = 0; k < KIRO_CODE_LEN; k++) boxes += '<span class="si-box' + (k === (SI.otp || '').length ? ' cur' : '') + '">' + esc((SI.otp || '').charAt(k)) + '</span>';
        body = '<div class="auth-head si-ph-head"><h1 tabindex="-1">Welcome back</h1><p class="t2">Log in to your restaurant</p></div>' + tabs +
          '<form class="form si-ig si-ph" data-submit="siOtpVerify" novalidate>' +
          '<div class="si-otp-row">' + who.replace('<div class="si-ph-f">', '<div class="si-ph-f grow">') +
          '<button type="button" class="btn si-send" data-act="siOtpSend"' + (SI.busy || left > 0 ? ' disabled' : '') + '>' + (SI.busy && SI.busyWhat === 'send' ? 'Sending…' : sent ? 'Send again' : 'Send OTP') + '</button></div>' +
          (sent ? '<div class="si-ph-f"><label class="si-lab" for="si-otp">Enter OTP</label><span class="si-boxes' + bad('otp') + '" style="--n:' + KIRO_CODE_LEN + '"><input class="si-otp-in" id="si-otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="' + KIRO_CODE_LEN + '" value="' + esc(SI.otp || '') + '"' + inv('otp') + '>' + boxes + '</span>' + fErr('otp') +
            '<p class="t2 si-otp-st" id="si-otp-st">OTP sent to ' + esc(SI.otpTo) + '. ' + (left > 0 ? 'Resend OTP in <b id="si-otp-t">' + siMmss(left) + '</b>' : '<button type="button" class="link si-resend" data-act="siOtpSend">Resend OTP</button>') + '</p></div>' : '') +
          '<div class="si-row">' + remember + '</div>' + banner + note +
          '<button class="btn btn-primary block si-go" type="submit"' + (SI.busy || !sent ? ' disabled' : '') + '>' + (SI.busy && SI.busyWhat === 'verify' ? 'Checking…' : 'Verify & Log in') + '</button></form>';
      }
      body += (S.settings ? '' : '<p class="si-new-ph">New to KIRO? <button type="button" class="link" data-act="siCreateOpen">Create account</button></p>') +
        '<p class="si-legal">By continuing, you agree to our <a href="https://www.kirobill.com/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>';
      body = siLangBtn() + body;
    }
    // Every step uses the same simple form look; data-step lets the phone band shrink after the log-in step.
    body = body.replace(/class="form si-ig"/g, 'class="form si-ig si-ph"');
    return '<section class="auth-form wc-form si-card" id="si-card" data-step="' + esc(SI.step || 'form') + '">' + body + '</section>';
  }
  ACT.siForgotOpen = function () {
    var w = document.getElementById('si-who'); if (w) SI.who = w.value.trim();   // what is typed now, not only what was sent
    SI.step = 'forgot'; SI.msg = ''; SI.note = ''; if (/@/.test(SI.who)) SI.email = SI.who.toLowerCase(); render(); var e = document.getElementById('si-email'); if (e) e.focus(); };
  ACT.siBack = function () { if (SI.step === 'shop') return ACT.siLogout(); SI.step = 'form'; SI.msg = ''; SI.note = ''; render(); };

  // ---------- sign in ----------
  SUB.siLogin = function (form) {
    if (SI.busy) return;
    SI.who = form.querySelector('#si-who').value.trim();
    var who = SI.who.toLowerCase(), pw = form.querySelector('#si-pass').value;
    SI.note = '';
    if (!who) return siFail('Type your mobile number, email or username.', 'who');
    if (!pw) return siFail('Type your password or passcode.', 'pass');
    siKeepWho();
    if (/@/.test(who)) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(who)) return siFail('Enter a valid mobile number or email.', 'who');
      return siOwner(who, pw);
    }
    var mob = who.replace(/[\s\-()]/g, '').replace(/^(\+91|0091|91(?=[6-9]\d{9}$)|0(?=[6-9]\d{9}$))/, '');
    if (/^[0-9+]+$/.test(who.replace(/[\s\-()]/g, ''))) {
      if (!/^[6-9][0-9]{9}$/.test(mob)) return siFail('Type your 10-digit mobile number.', 'who');
      return siMobile(mob, pw);
    }
    if (typeof demoUser === 'function' && demoUser(who)) return siDemo(demoUser(who), pw.trim().toUpperCase());
    if (!SI_USER.test(who.replace(/\s+/g, ''))) return siFail('A username looks like ravi12. Owners: type your mobile number or email.', 'who');
    var pc = pw.replace(/\s/g, '');
    if (!/^[0-9]{6}$/.test(pc)) return siFail('The staff passcode is 6 numbers.');
    return siStaff(who.replace(/\s+/g, ''), pc);
  };
  function siStaff(user, passcode) {
    SI.busy = true; SI.msg = ''; render();
    var fn = (window.__kiroStaffFn || function (body) {
      return fetch(KIRO_LIVE.url + '/functions/v1/staff', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KIRO_LIVE.anonKey }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (j) { return { status: r.status, json: j }; }); });
    });
    var client, d;
    fn({ username: user, passcode: passcode }).then(function (r) {
      if (!r.json || !r.json.ok) throw new Error((r.json && r.json.error) || 'Could not sign in. Try again.');
      d = r.json;
      return ownClient().then(function (c) { client = c; return c.auth.verifyOtp({ token_hash: d.token_hash, type: 'magiclink' }); });
    }).then(function (v) {
      if (v && v.error) throw new Error('Could not sign in. Try again.');
      return siOpenShop(client, { company_id: d.company_id, shop_no: d.shop_no, role: d.role, name: d.name, staff_id: d.app_id, username: user, passcode: passcode });
    }).catch(function (e) { siFail(siNet(e) || e.message); });
  }
  function siOwner(email, pw) {
    SI.busy = true; SI.msg = ''; render();
    var client;
    ownClient().then(function (c) { client = c; return c.auth.signInWithPassword({ email: email, password: pw }); }).then(function (r) {
      if (r.error) throw new Error(siNet(r.error) || 'The email or password is wrong. First time, or forgot it? Tap Forgot password.');
      return siAfterOwner(client);
    }).catch(function (e) { siFail(siNet(e) || e.message); });
  }
  function siAfterOwner(client) {
    return client.rpc('my_shop').then(function (r) {
      var d = r && r.data;
      if (!d || !d.company || !d.company.id) {
        // A confirmed account with no shop yet (the sign-up stopped before the shop was made): finish it here.
        return siStatus(client).then(function (st) {
          if (st) { SI.busy = false; SI.step = 'shop'; SI.msg = ''; SI.nw = SI.nw || {}; render(); return; }
          client.auth.signOut({ scope: 'local' }); throw new Error('This login has no shop yet. Tap Create new account, or ask the KIRO team.');
        });
      }
      return siStatus(client).then(function (st) {
        // Made by Create new account and not paid yet: the plan, never the shop (owner decision 28 Dec 2026).
        if (st && st.company_id && st.status === 'incomplete' && !st.active) return siShowPlan(st);
        return siOpenShop(client, { company_id: d.company.id, shop_no: d.company.shop_no, role: d.role || 'owner', name: '', staff_id: null });
      });
    });
  }
  // signup_status (database 0026); null when the server does not have it yet, so older shops are never blocked.
  function siStatus(client) { return client.rpc('signup_status').then(function (r) { return r && !r.error && r.data ? r.data : null; }, function () { return null; }); }
  function siShowPlan(st) {
    SI.busy = false; SI.step = 'plan'; SI.msg = ''; SI.note = '';
    SI.quote = st.quote || SI_QUOTE; SI.shopName = st.shop_name || ''; SI.shopNo = st.shop_no || '';
    render();
    if (SI.autoCheck) { SI.autoCheck = false; setTimeout(function () { ACT.siPaid(); }, 50); }
  }
  // ---------- mobile number + password (server "account": the number finds the account, never shown) ----------
  function siAccountFn(body, token) {
    if (window.__kiroAccountFn) return window.__kiroAccountFn(body, token);
    var h = { 'Content-Type': 'application/json', apikey: KIRO_LIVE.anonKey };
    if (token) h.Authorization = 'Bearer ' + token;
    return fetch(KIRO_LIVE.url + '/functions/v1/account', { method: 'POST', headers: h, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, json: j }; }, function () { return { status: r.status, json: {} }; }); });
  }
  function siMobile(mobile, pw) {
    SI.busy = true; SI.msg = ''; render();
    var client;
    siAccountFn({ action: 'mobile_login', mobile: mobile, password: pw }).then(function (r) {
      if (!r.json || !r.json.ok) throw new Error((r.json && r.json.error) || 'Could not log in. Try again.');
      var t = r.json;
      return ownClient().then(function (c) { client = c; return c.auth.setSession({ access_token: t.access_token, refresh_token: t.refresh_token }); });
    }).then(function (v) {
      if (v && v.error) throw new Error('Could not log in. Try again.');
      return siAfterOwner(client);
    }).catch(function (e) { siFail(siNet(e) || e.message); });
  }
  // ---------- Create new account -> confirm email -> shop -> plan -> pay (owner decisions 28 Dec 2026) ----------
  ACT.siCreateOpen = function () { if (S.settings) return; SI.step = 'create'; SI.msg = ''; SI.note = ''; SI.nw = SI.nw || {}; render(); var e = document.getElementById('nw-name'); if (e) e.focus(); };
  function siReadNew(form, full) {
    var g = function (id) { var e = form.querySelector('#' + id); return e ? e.value.trim() : ''; };
    var nw = { owner_name: g('nw-name'), shop_name: g('nw-shop'), outlet_type: g('nw-type') || 'restaurant', mobile: g('nw-mobile').replace(/[\s\-()]/g, '').replace(/^(\+91|0091|91(?=[6-9]\d{9}$)|0(?=[6-9]\d{9}$))/, ''),
      email: full ? g('nw-email').toLowerCase() : (SI.nw && SI.nw.email) || '' };
    SI.nw = nw;
    if (!nw.owner_name) return 'Type your name.';
    if (!nw.shop_name) return 'Type your shop name.';
    if (!/^[6-9][0-9]{9}$/.test(nw.mobile)) return 'Type a 10-digit mobile number.';
    if (full && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nw.email)) return 'Type a valid email, like you@shop.com.';
    if (full) { var pw = form.querySelector('#nw-pass').value; if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use at least 8 characters, with letters and numbers.'; }
    return '';
  }
  SUB.siCreate = function (form) {
    if (SI.busy) return;
    var bad = siReadNew(form, true); if (bad) return siFail(bad);
    var pw = form.querySelector('#nw-pass').value;
    SI.busy = true; SI.msg = ''; render();
    ownClient().then(function (c) { return c.auth.signUp({ email: SI.nw.email, password: pw, options: { data: { name: SI.nw.owner_name } } }); }).then(function (r) {
      if (r && r.error) {
        if (siNet(r.error)) throw r.error;
        if (/registered|exists/i.test(r.error.message || '')) throw new Error('This email already has a KIRO account. Log in instead, or tap Forgot password.');
        throw new Error(/password/i.test(r.error.message || '') ? 'Choose a stronger password.' : 'Could not create the account. Try again.');
      }
      // Supabase answers a sign-up for an email that already exists without an error but with no identities.
      if (r && r.data && r.data.user && Array.isArray(r.data.user.identities) && !r.data.user.identities.length) throw new Error('This email already has a KIRO account. Log in instead, or tap Forgot password.');
      SI.busy = false; SI.step = 'confirm'; SI.code = ''; SI.note = ''; render();
      var e = document.getElementById('si-code'); if (e) e.focus();
    }).catch(function (e) { siFail(siNet(e) || e.message); });
  };
  ACT.siResendSignup = function () {
    if (SI.busy || !SI.nw || !SI.nw.email) return;
    ownClient().then(function (c) { return c.auth.resend({ type: 'signup', email: SI.nw.email }); }).then(function () { SI.note = 'A new code is on its way.'; render(); }, function () { siFail('Could not send a new code. Try again.'); });
  };
  SUB.siConfirm = function (form) {
    if (SI.busy) return;
    var code = form.querySelector('#si-code').value.replace(/\s/g, ''); SI.code = code;
    if (!kiroCodeOk(code)) return siFail('Type the ' + KIRO_CODE_LEN + '-digit code from the email.');
    SI.busy = true; SI.msg = ''; render();
    var client;
    ownClient().then(function (c) { client = c; return c.auth.verifyOtp({ email: SI.nw.email, token: code, type: 'signup' }); }).then(function (r) {
      if (r && r.error) throw new Error(siNet(r.error) || 'That code is wrong or has expired. Tap Send a new code.');
      return siMakeShop(client);
    }).catch(function (e) { siFail(siNet(e) || e.message); });
  };
  SUB.siShop = function (form) {
    if (SI.busy) return;
    var bad = siReadNew(form, false); if (bad) return siFail(bad);
    SI.busy = true; SI.msg = ''; render();
    ownClient().then(siMakeShop).catch(function (e) { siFail(siNet(e) || e.message); });
  };
  function siMakeShop(client) {
    var nw = SI.nw || {};
    return client.rpc('signup_create_shop', { p: { owner_name: nw.owner_name, shop_name: nw.shop_name, mobile: nw.mobile, outlet_type: nw.outlet_type } }).then(function (r) {
      if (r && r.error) throw new Error(String(r.error.message || '').replace(/^invalid_input:\s*/, '').replace(/^./, function (c) { return c.toUpperCase(); }) || 'Could not save your shop. Try again.');
      return siStatus(client);
    }).then(function (st) { siShowPlan(st || { quote: SI_QUOTE, shop_name: nw.shop_name }); });
  }
  function siToken() { return ownClient().then(function (c) { return c.auth.getSession(); }).then(function (r) { var s = r && r.data && r.data.session; return s ? s.access_token : null; }); }
  ACT.siPay = function () {
    if (SI.busy) return;
    SI.busy = true; SI.busyWhat = 'pay'; SI.msg = ''; SI.note = ''; render();
    siToken().then(function (tok) {
      if (!tok) throw new Error('Log in again, then pay.');
      return siAccountFn({ action: 'pay_start' }, tok);
    }).then(function (r) {
      if (!r.json || !r.json.short_url) throw new Error((r.json && r.json.error) || 'Could not open Razorpay. Try again.');
      SI.busy = false; SI.payStarted = true; SI.note = 'Razorpay opened. After paying, come back here and tap I have paid.'; render();
      (window.__kiroOpen || function (u) { window.location.assign(u); })(r.json.short_url);
    }).catch(function (e) { SI.busyWhat = ''; siFail(siNet(e) || e.message); });
  };
  ACT.siPaid = function () {
    if (SI.busy) return;
    SI.busy = true; SI.busyWhat = 'check'; SI.msg = ''; SI.note = ''; SI.payStarted = true; render();
    var client;
    ownClient().then(function (c) { client = c; return siToken(); }).then(function (tok) {
      if (!tok) throw new Error('Log in again to check the payment.');
      return siAccountFn({ action: 'pay_check' }, tok);
    }).then(function (r) {
      var st = r.json && r.json.status;
      SI.busy = false; SI.busyWhat = '';
      if (st === 'paid') { toast('Payment received. Welcome to KIRO!'); SI.payStarted = false; SI.step = 'form'; return siAfterOwner(client); }
      if (r.status >= 400) throw new Error((r.json && r.json.error) || 'Could not check the payment. Try again.');
      SI.msg = st === 'expired' ? 'That payment link expired. Tap Pay to get a new one.'
        : st === 'amount_wrong' ? 'Razorpay shows a different amount, so the shop did not open. Contact the KIRO team.'
        : st === 'none' ? 'No payment yet. Tap Pay to open Razorpay.'
        : 'Razorpay has not confirmed the payment yet. If you paid, wait a minute and tap I have paid again.';
      render();
    }).catch(function (e) { SI.busyWhat = ''; siFail(siNet(e) || e.message); });
  };
  ACT.siLogout = function () {
    ownClient().then(function (c) { return c.auth.signOut({ scope: 'local' }); }).catch(function () {}).then(function () { SI.step = 'form'; SI.msg = ''; SI.note = ''; SI.payStarted = false; render(); });
  };
  // Back from Razorpay (www.kirobill.com/app/?kiropay=done): check the payment as soon as the sign-in is back.
  try {
    if (/[?&]kiropay=done/.test(location.search)) {
      SI.autoCheck = true; SI.payStarted = true;
      history.replaceState(null, '', location.pathname + location.hash);
      setTimeout(function () { if (!S.settings) ownClient().then(function (c) { return siAfterOwner(c); }).catch(function () {}); }, 600);
    }
  } catch (e) { /* no history API: the owner taps I have paid */ }
  function siDemo(user, pw) {
    SI.busy = true; SI.msg = ''; render();
    var client, st;
    ownClient().then(function (c) { client = c; return c.auth.signInWithPassword({ email: user + '@demo.kirobill.com', password: pw }); }).then(function (r) {
      if (r.error) throw new Error(siNet(r.error) || 'The demo username or password is wrong.');
      return client.rpc('my_login_status');
    }).then(function (r) {
      st = (r && r.data) || {};
      if (st.kind !== 'demo') { client.auth.signOut({ scope: 'local' }); throw new Error('This is not a demo login.'); }
      if (st.ended) { client.auth.signOut({ scope: 'local' }); throw new Error('This demo has ended. Ask the KIRO team for a new one.'); }
      return client.rpc('my_shop');
    }).then(function (r) {
      var d = r && r.data;
      if (!d || !d.company || !d.company.id) throw new Error('The demo shop was not found. Ask the KIRO team.');
      setTimeout(function () { toast('This is a demo until ' + fmtDate(st.expires_at) + '.'); }, 1200);
      return siOpenShop(client, { company_id: d.company.id, shop_no: d.company.shop_no, role: d.role || 'owner', name: 'Demo owner', staff_id: null });
    }).catch(function (e) { siFail(siNet(e) || e.message); });
  }

  // ---------- open the shop on this device ----------
  // Already set up here: link and go on. New device: bring the shop from the online copy. Nothing online yet:
  // owners set the shop up here (as before); staff are told to open KIRO on the owner's device first.
  function siOpenShop(client, d) {
    // Never mix two shops on one device: a device that holds one shop's data cannot be linked to another shop.
    var had = kiroLink();
    if (S.settings && (!had || !had.companyId || had.companyId !== d.company_id)) {
      client.auth.signOut({ scope: 'local' });
      return Promise.reject(new Error('This device already has ' + (S.settings.shop.name || 'another shop') + '. Use another phone, or a private browser window, for this login.'));
    }
    if (S.settings) {
      SI.busy = false; SI.who = ''; SI.msg = '';
      return siSaveLink(client, d).then(function () { return siSignInHere(d); });
    }
    return siPullAll(client, d.company_id).then(function (rows) {
      var set = rows.filter(function (r) { return r.kind === 'settings' && r.id === '_' && !r.deleted && r.data && r.data.v; })[0];
      if (!set) {
        if (d.role === 'owner') { SI.busy = false; SI.who = ''; return ownFinish(client, d); }
        client.auth.signOut({ scope: 'local' });
        throw new Error('Your shop is not online yet. The owner should open KIRO once with internet, then try again.');
      }
      return siBuildShop(rows, set, d).then(function () { return siSaveLink(client, d); }).then(function () {
        SI.busy = false; SI.who = ''; SI.msg = '';
        return siSignInHere(d);
      });
    });
  }
  function siSaveLink(client, d) {
    return client.from('companies').select('name,country_code,outlet_type,shop_no').eq('id', d.company_id).single().then(function (c) {
      var shop = (c && c.data) || {};
      saveLink({ shopNo: d.shop_no || shop.shop_no, companyId: d.company_id, role: d.role, name: d.name || '', staffId: d.staff_id, shopName: shop.name || '',
        country: shop.country_code || 'IN', type: shop.outlet_type || '', via: d.username ? 'staff' : 'password', at: new Date().toISOString() });
    });
  }
  function siSignInHere(d) {
    var me = d.staff_id ? staffById(d.staff_id) : null;
    if (!me && d.role === 'owner') me = (S.staff || []).filter(function (x) { return x.role === 'owner'; })[0] || null;
    UI.user = me ? { id: me.id, name: me.name, role: me.role } : { id: d.staff_id || 'owner', name: d.name || (S.settings.shop.owner || 'Owner'), role: d.role };
    UI.siOnline = false; SI.step = 'form';
    toast('Signed in to ' + S.settings.shop.name + '.');
    go(homeFor());
    // No PIN on this device yet (the shop came from online): ask for one, so next time a PIN is enough (owner report 28 Dec 2026).
    if (me && !me.hash && SHEETS.quickPin) setTimeout(function () { openSheet('quickPin', { id: me.id }); }, 400);
    if (window.__kiroSync) setTimeout(function () { window.__kiroSync.run(); }, 1500);
  }
  function siPullAll(client, company) {
    var rows = [], since = null, pages = 0;
    function page() {
      return client.rpc('pos_pull', { p_company: company, p_since: since, p_limit: 1000 }).then(function (r) {
        if (r.error) throw new Error(siNet(r.error) || 'Could not get your shop. Try again.');
        var d = r.data || {}; rows = rows.concat(d.rows || []); pages++;
        if (d.more && d.next && pages < 200) { since = d.next; return page(); }
        return rows;
      });
    }
    return page();
  }
  // A bill series no other device of the shop uses: A2, A3 ... (from the bill counters and the bills).
  function siFreeSeries(rows) {
    var used = {};
    rows.forEach(function (r) {
      if (r.kind === 'counters' && r.data && r.data.invoice) Object.keys(r.data.invoice).forEach(function (k) { used[k.split('|')[0]] = 1; });
      if (r.kind === 'order' && r.data && r.data.series) used[r.data.series] = 1;
    });
    for (var c = 0; c < 26; c++) for (var n = 1; n < 100; n++) { var s = String.fromCharCode(65 + c) + n; if (!used[s]) return s; }
    return 'Z' + Math.floor(Math.random() * 900 + 100);
  }
  function siBuildShop(rows, set, d) {
    var srv = set.data.v, cc = srv.country || 'IN';
    var base = defaultSettings((srv.shop && srv.shop.name) || 'My shop', '', cc, srv.shop && srv.shop.currency);
    var st = Object.assign({}, base, JSON.parse(JSON.stringify(srv)));
    st.device = { name: (d.name ? d.name.split(' ')[0] + '\u2019s ' : '') + (window.innerWidth >= 900 ? 'computer' : 'phone'), series: siFreeSeries(rows) };
    st.pin = { hash: null, salt: uid() }; st.theme = base.theme; st.print = srv.print || base.print;
    var live = rows.filter(function (r) { return !r.deleted; });
    var kinds = KV_KEYS.filter(function (k) { return k !== 'settings' && k !== 'staff' && k !== 'channels'; });
    var next = {};
    kinds.forEach(function (k) {
      var mine = live.filter(function (r) { return r.kind === k; });
      if (!mine.length) return;
      var one = mine.filter(function (r) { return r.id === '_'; })[0];
      if (k === 'counters') next[k] = one ? one.data : S[k];
      else if (one && mine.length === 1 && !Array.isArray(S[k])) next[k] = one.data.v;
      else next[k] = mine.filter(function (r) { return r.id !== '_'; }).map(function (r) { return r.data; });
    });
    var orders = live.filter(function (r) { return r.kind === 'order' && isUsableOrder(r.data); }).map(function (r) { return r.data; });
    var audit = live.filter(function (r) { return r.kind === 'audit' && r.data && r.data.id; }).map(function (r) { return r.data; });
    var mkMe = d.staff_id && d.passcode ? (function () {
      var salt = uid();
      return hashStaff(salt, d.passcode).then(function (h) {
        return { id: d.staff_id, name: d.name || 'Staff', role: d.role, salt: salt, hash: h, loginUser: d.username, joinedOn: todayKey(), createdAt: nowIso() };
      });
    })() : Promise.resolve(d.role === 'owner' ? { id: 'own-' + uid(), name: d.name || (srv.shop && srv.shop.owner) || 'Owner', role: 'owner', joinedOn: todayKey(), createdAt: nowIso() } : null);
    return mkMe.then(function (me) {
      S.settings = st;
      Object.keys(next).forEach(function (k) { S[k] = next[k]; });
      S.staff = me ? [me] : [];
      if (me) d.staff_id = me.id;
      S.orders = orders; S.audit = audit;
      var ops = KV_KEYS.filter(function (k) { return S[k] !== undefined; }).map(kvOp);
      orders.forEach(function (o) { ops.push({ store: 'orders', value: o }); });
      audit.forEach(function (e) { ops.push({ store: 'audit', value: e }); });
      return persist(ops).then(function () { window.__kiro.S = S; applyTheme(); });
    });
  }

  // ---------- forgot password (owners): 8-digit code by email ----------
  SUB.siForgot = function (form) {
    if (SI.busy) return;
    var em = form.querySelector('#si-email').value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return siFail('Type a valid email, like you@shop.com.');
    SI.email = em; SI.busy = true; SI.msg = ''; render();
    ownClient().then(function (c) { return c.auth.resetPasswordForEmail(em); }).then(function (r) {
      if (r && r.error && siNet(r.error)) throw r.error;
      SI.busy = false; SI.step = 'reset'; SI.note = ''; SI.code = ''; render();
      var e = document.getElementById('si-code'); if (e) e.focus();
    }).catch(function (e) { siFail(siNet(e) || 'Could not send the code. Try again.'); });
  };
  ACT.siResend = function () {
    if (SI.busy) return;
    SI.busy = true; SI.msg = ''; render();
    ownClient().then(function (c) { return c.auth.resetPasswordForEmail(SI.email); }).then(function () {
      SI.busy = false; SI.note = 'A new code is on its way. Use the newest email.'; render();
    }).catch(function (e) { siFail(siNet(e) || 'Could not send the code. Try again.'); });
  };
  SUB.siReset = function (form) {
    if (SI.busy) return;
    var code = form.querySelector('#si-code').value.replace(/\D/g, ''), pw = form.querySelector('#si-new').value, pw2 = form.querySelector('#si-new2').value;
    SI.code = code;   // kept if something else was wrong (passwords are typed again)
    SI.note = '';
    if (!kiroCodeOk(code)) return siFail('Type the ' + KIRO_CODE_LEN + '-digit code from the email.');
    var bad = pwProblem(pw); if (bad) return siFail(bad);
    if (pw !== pw2) return siFail('The two passwords are not the same.');
    SI.busy = true; SI.msg = ''; render();
    var client;
    ownClient().then(function (c) { client = c; return c.auth.verifyOtp({ email: SI.email, token: code, type: 'recovery' }); }).then(function (r) {
      if (r.error) throw new Error(siNet(r.error) || 'That code is wrong, used or expired. Tap Send a new code.');
      return client.auth.updateUser({ password: pw });
    }).then(function (u) {
      if (u && u.error) throw new Error(siNet(u.error) || 'Could not save the password. Try again.');
      SI.step = 'form'; SI.code = '';
      return siAfterOwner(client);
    }).catch(function (e) { siFail(siNet(e) || e.message); });
  };

  // ---------- Staff page: the person's login (owner, or a manager for cashiers, captains and kitchen) ----------
  var SL = { list: null, at: 0, busy: false, shown: null };
  var SL_ROLES = ['manager', 'cashier', 'waiter', 'kitchen', 'accountant', 'auditor', 'inventory'];
  function slCan(st) {
    if (!st || SL_ROLES.indexOf(st.role) < 0 || !UI.user) return false;
    return UI.user.role === 'owner' || (UI.user.role === 'manager' && ['cashier', 'waiter', 'kitchen'].indexOf(st.role) >= 0);
  }
  function slCompany() { var l = typeof kiroLink === 'function' ? kiroLink() : null; return l && l.companyId || null; }
  function slLoad() {
    var co = slCompany(); if (!co || SL.busy) return;
    if (SL.list && Date.now() - SL.at < 30000) return;
    SL.at = Date.now();
    ownClient().then(function (c) { return c.rpc('staff_logins', { p_company: co }); }).then(function (r) {
      if (r && !r.error && Array.isArray(r.data)) { SL.list = r.data; if (UI.screen === 'person') render(); }
    }).catch(function () { /* offline: the card shows what this device knows */ });
  }
  function slOf(st) { return (SL.list || []).filter(function (x) { return x.app_id === st.id; })[0] || null; }
  function slCard(st) {
    var co = slCompany(), row = slOf(st), user = (row && row.username) || st.loginUser || '';
    var on = row ? row.active : !!user, locked = row && row.locked_until;
    var first = esc(String(st.name || '').split(' ')[0]);
    var body;
    if (!co) body = '<p class="t2">Staff logins work once this shop is online. Sign in to KIRO with internet first.</p>';
    else if (!user || !on) body = '<p class="t2">Give ' + first + ' a username and a 6-digit passcode to sign in on any phone or computer.</p>' +
      '<button type="button" class="btn btn-primary" data-act="slMake" data-arg="' + st.id + '"' + (SL.busy ? ' disabled' : '') + '>Make login</button>';
    else body = '<dl class="sl-dl"><dt>Username</dt><dd class="sl-user">' + esc(user) + '</dd><dt>Login</dt><dd>' +
      (locked ? '<b class="sl-locked">Locked until ' + esc(tFmt.format(new Date(locked))) + '</b> (5 wrong passcodes)' : 'Working') + '</dd></dl>' +
      '<div class="btnrow">' + (locked ? '<button type="button" class="btn btn-primary" data-act="slUnlock" data-arg="' + st.id + '">Unlock</button>' : '') +
      '<button type="button" class="btn" data-act="slMake" data-arg="' + st.id + '"' + (SL.busy ? ' disabled' : '') + '>New passcode</button>' +
      '<button type="button" class="btn btn-danger" data-act="slEnd" data-arg="' + st.id + '">End login</button></div>';
    return '<section class="card pc-card pc-amber sl-card"><h2><span class="pc-ic" aria-hidden="true">' + ic('lock', 18, 2.2) + '</span>Staff login</h2>' + body + '</section>';
  }
  var personSl = SCREENS.person;
  SCREENS.person = function () {
    var html = personSl(), st = staffById(UI.personId);
    if (!st || !slCan(st) || (UI.personTab && UI.personTab !== 'profile')) return html;
    slLoad();
    return html.replace('<div class="pi-page">', '<div class="pi-page">' + slCard(st));
  };
  function slErr(e) { SL.busy = false; render(); toast(siNet(e) || (e && e.message && /not_allowed/.test(e.message) ? 'You cannot change this login.' : /plan_ended/.test(String(e && e.message)) ? 'The shop\u2019s plan has ended.' : 'Could not do that. Try again.')); }
  ACT.slMake = function (el) {
    var st = staffById(el.getAttribute('data-arg')), co = slCompany(); if (!st || !co || SL.busy || !slCan(st)) return;
    var again = !!(slOf(st) && slOf(st).active);
    var go1 = function () {
      SL.busy = true; render();
      ownClient().then(function (c) { return c.rpc('staff_make_login', { p_company: co, p_app_id: st.id, p_name: st.name, p_role: st.role }); }).then(function (r) {
        if (r.error) throw new Error(r.error.message);
        SL.busy = false; SL.list = null; SL.at = 0;
        st.loginUser = r.data.username;
        persist([kvOp('staff'), auditOp(again ? 'Staff passcode changed' : 'Staff login made', st.name + ' (' + r.data.username + ')')]);
        openSheet('slShow', { name: st.name, user: r.data.username, code: r.data.passcode, again: again });
      }).catch(slErr);
    };
    if (again) return openSheet('confirm', { title: 'New passcode for ' + st.name + '?', text: 'The old passcode stops working at once. ' + st.name.split(' ')[0] + ' signs in again with the new one.', button: 'Make new passcode', onYes: function () { go1(); } });
    go1();
  };
  SHEETS.slShow = function (d) {
    var msg = 'KIRO login for ' + d.name + '\nUsername: ' + d.user + '\nPasscode: ' + d.code + '\nOpen KIRO, tap Sign in, and type these. Keep the passcode secret.';
    return { title: d.again ? 'New passcode' : 'Login made', body: '<div class="form"><p style="margin:0">Give these to <b>' + esc(d.name) + '</b>. The passcode is shown only now.</p>' +
      '<dl class="sl-show"><dt>Username</dt><dd>' + esc(d.user) + '</dd><dt>Passcode</dt><dd class="sl-code">' + esc(d.code.slice(0, 3) + ' ' + d.code.slice(3)) + '</dd></dl>' +
      '<a class="btn block" href="https://wa.me/?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener">' + ic('send', 18, 2.2) + ' Send on WhatsApp</a>' +
      '<button type="button" class="btn block" data-act="slCopy">Copy</button>' +
      '<button type="button" class="btn btn-primary block" data-act="closeSheet">Done</button></div>', msg: msg };
  };
  ACT.slCopy = function () {
    var d = UI.sheet && UI.sheet.args; if (!d || !navigator.clipboard) return toast('Copy is not available here. Write them down.');
    navigator.clipboard.writeText('KIRO login for ' + d.name + '\nUsername: ' + d.user + '\nPasscode: ' + d.code).then(function () { toast('Copied.'); }, function () { toast('Could not copy. Write them down.'); });
  };
  function slAction(st, action, done) {
    var co = slCompany(); if (!st || !co) return;
    SL.busy = true; render();
    ownClient().then(function (c) { return c.rpc('staff_login_action', { p_company: co, p_app_id: st.id, p_action: action }); }).then(function (r) {
      if (r.error) throw new Error(r.error.message);
      SL.busy = false; SL.list = null; SL.at = 0;
      if (action === 'end') { delete st.loginUser; persist([kvOp('staff'), auditOp('Staff login ended', st.name)]); } else persist([auditOp('Staff login unlocked', st.name)]);
      toast(done); render();
    }).catch(slErr);
  }
  ACT.slUnlock = function (el) { slAction(staffById(el.getAttribute('data-arg')), 'unlock', 'Unlocked. They can sign in now.'); };
  ACT.slEnd = function (el) {
    var st = staffById(el.getAttribute('data-arg')); if (!st) return;
    openSheet('confirm', { title: 'End ' + st.name + '\u2019s login?', text: 'They can no longer sign in on any phone or computer. Their bills and attendance stay.', button: 'End login', danger: true,
      onYes: function () { slAction(st, 'end', 'Login ended.'); } });
  };

  // ---------- the sign-in screen on a device that already has the shop (owner report 28 Dec 2026) ----------
  // A shop that came to this device by signing in online has nobody with a PIN or password on the device yet, and staff
  // logins (username + passcode) are not on the device at all. So: when nobody here can sign in with a PIN or a password,
  // the online Sign in box is shown; otherwise the usual screen gets a link to it.
  function siLocalPeople() { return (S.staff || []).filter(function (x) { return x.role !== 'member' && (x.hash || x.pwHash); }).length; }
  var signinLocal = SCREENS.signin;
  SCREENS.signin = function () {
    var none = !siLocalPeople();
    if (none || UI.siOnline) {
      setTop('brand');
      var back = none ? '' : '<button type="button" class="link si-local" data-act="siLocal">' + ic('back', 18, 2.2) + 'Back to names and PIN</button>';
      var card = siCard().replace('</section>', back + '</section>')
        .replace('<p class="t2">Log in to your restaurant</p></div>',
          '<p class="t2">' + esc(S.settings.shop.name) + '. Staff: your username and passcode. Owners: your mobile number or email, and password.</p></div>');
      return '<div class="screen auth-screen auth-mos wc-screen">' + banner() + kiroMosaic(144) + '<div class="auth">' + card + '</div></div>';
    }
    var h = signinLocal();
    var link = '<button type="button" class="link si-online" data-act="siOnline">' + ic('lock', 18, 2.2) + 'Sign in with username or email</button>';
    var i = h.lastIndexOf('</section>');
    return i < 0 ? h : h.slice(0, i) + link + h.slice(i);
  };
  ACT.siOnline = function () { UI.siOnline = true; SI.step = 'form'; SI.msg = ''; SI.note = ''; render(); var e = document.getElementById('si-who'); if (e) e.focus(); };
  ACT.siLocal = function () { UI.siOnline = false; SI.msg = ''; render(); };
  window.__kiroSignIn = { si: SI, sl: SL, freeSeries: siFreeSeries, openShop: siOpenShop };
