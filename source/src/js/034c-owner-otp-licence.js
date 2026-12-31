  // ---------- Owner login: mobile or email OTP + licence number (owner decisions 25 Dec 2026) ----------
  // Only the shop OWNER logs in this way, before paying for a plan. Other devices and staff keep the QR and the PIN.
  // 1. Mobile number or email -> Supabase sends an 8-digit code (OTP, see KIRO_CODE_LEN).
  // 2. The code signs them in with a real login (not an anonymous QR device).
  // 3. A login already linked to a shop opens it at once (second phone). Otherwise the owner types the licence number
  //    KIRO gave them; claim_licence (kiro-database 0019) checks it belongs to the mobile or email KIRO typed for them,
  //    links the shop, and starts the 3-day trial from now.
  // Uses the same sign-in store as the QR ('kiro-device-auth') and the same finish as the QR (saveLink, joinStartSetup).
  var OWN = { step: 'contact', method: 'mobile', phone: '', email: '', msg: '', busy: false, open: false, lic: '', sentAt: 0 };
  // Link from KIRO's WhatsApp message: www.kirobill.com/app/#login=K7QX-M2PA-9RTD-4WZB fills the licence in for later.
  // The licence alone cannot open a shop (the OTP login must match the owner's mobile or email), so it may be in a link.
  (function () {
    var h = location.hash, m = /^#login(?:=([A-Za-z0-9 -]{0,40}))?$/.exec(decodeURIComponent(h || ''));
    if (m) { OWN.open = true; OWN.lic = licFormat(m[1] || ''); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
  })();
  // Licence as the owner types or pastes it: capitals, only allowed signs, dashes after every 4.
  function licFormat(v) {
    var x = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[01IO]/g, '').slice(0, 16);
    return x.replace(/(.{4})(?=.)/g, '$1-');
  }
  window.__kiroLicFormat = licFormat;  // for tests
  var RESEND_AFTER = 30;
  function resendLeft() { return Math.max(0, RESEND_AFTER - Math.floor((Date.now() - OWN.sentAt) / 1000)); }
  var resendTimer = null;
  function resendTick() {
    clearInterval(resendTimer);
    resendTimer = setInterval(function () {
      var el = document.getElementById('own-resend'); if (!el) { clearInterval(resendTimer); return; }
      var left = resendLeft();
      if (left > 0) { el.textContent = 'Resend code in ' + left + 's'; el.disabled = true; }
      else { el.textContent = 'Resend code'; el.disabled = false; clearInterval(resendTimer); }
    }, 1000);
  }
  function stepHead(n, title) {
    return '<p class="t2 own-step" aria-label="Step ' + n + ' of 3">Step ' + n + ' of 3</p><h2 class="own-h">' + esc(title) + '</h2>';
  }
  function ownClient() {
    return loadSupabase().then(function (lib) {
      joinClient = joinClient || lib.createClient(KIRO_LIVE.url, KIRO_LIVE.anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kiro-device-auth' } });
      return joinClient;
    });
  }
  var OWN_ERR = {
    need_otp: 'Log in with your mobile number or email first.',
    not_allowed: 'A KIRO team login cannot own a shop. Use another mobile number or email.',
    too_many_tries: 'Too many wrong tries. Wait one hour, then try again or call KIRO.',
    bad_licence: null, wrong_login: null, already_claimed: null, already_linked: null
  };
  function ownPlain(e) {
    var m = String((e && (e.message || e.error)) || e || ''), k = (m.match(/^([a-z_]+):/) || [])[1];
    if (k && OWN_ERR[k]) return OWN_ERR[k];
    if (k && k in OWN_ERR) { var w = m.replace(/^[a-z_]+:\s*/, ''); return w.charAt(0).toUpperCase() + w.slice(1) + '.'; }
    if (/phone|sms/i.test(m) && /provider|unsupported|disabled|not enabled/i.test(m)) return 'Mobile OTP is not switched on yet. Use your email for now.';
    if (/signups? not allowed|signup is disabled/i.test(m)) return 'New logins are switched off. Please tell KIRO.';
    if (/rate limit|security purposes|seconds/i.test(m)) return 'Please wait a minute before asking for another code.';
    if (/network|fetch|load/i.test(m)) return 'No internet. Connect and try again.';
    return m ? m.replace(/^[a-z_]+:\s*/, '') : 'Something went wrong. Try again.';
  }
  window.__kiroOwnPlain = ownPlain;  // for tests

  // Every "I already have an account" button now opens the owner login.
  ACT.welcomeHave = function () { OWN.step = 'contact'; OWN.msg = ''; go('ownerLogin'); };
  var welcomeOwn = SCREENS.welcome;
  SCREENS.welcome = function () {
    if (OWN.open && !S.settings && !JOIN.code) { OWN.open = false; UI.screen = 'ownerLogin'; return SCREENS.ownerLogin(); }
    return welcomeOwn();
  };

  SCREENS.ownerLogin = function () {
    setTop('brand');
    var m = OWN.method === 'email', body;
    var err = OWN.msg ? '<p class="err" role="alert">' + esc(OWN.msg) + '</p>' : '';
    if (OWN.busy) {
      body = '<p class="t1" role="status">' + (OWN.step === 'licence' ? 'Opening your shop\u2026' : OWN.step === 'code' ? 'Checking the code\u2026' : 'Sending the code\u2026') + '</p>';
    } else if (OWN.step === 'contact') {
      body = stepHead(1, 'Your mobile number or email') +
        '<div class="seg" role="group" aria-label="Log in with">' +
          '<button type="button" data-act="ownMethod" data-arg="mobile" aria-pressed="' + (!m) + '">Mobile number</button>' +
          '<button type="button" data-act="ownMethod" data-arg="email" aria-pressed="' + m + '">Email</button></div>' +
        '<form class="form" data-submit="ownContact" novalidate>' + err +
        (m ? field('own-email', 'Email', '<input class="input own-big" id="own-email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" enterkeyhint="send" value="' + esc(OWN.email) + '">', 'The email you gave KIRO.')
           : field('own-phone', 'Mobile number', '<div class="prefix"><span class="pre">+91</span><input class="input own-big" id="own-phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" enterkeyhint="send" value="' + esc(OWN.phone) + '"></div>', 'The number you gave KIRO.')) +
        '<button class="btn btn-primary block" type="submit">Send code</button></form>';
    } else if (OWN.step === 'code') {
      var left = resendLeft();
      body = stepHead(2, 'Type the code') +
        '<form class="form" data-submit="ownCode" novalidate>' + err +
        '<p class="t2" style="margin:0">' + (m ? 'We emailed' : 'We sent an SMS with') + ' an ' + KIRO_CODE_LEN + '-digit code to <b>' + esc(m ? OWN.email : '+91 ' + OWN.phone) + '</b>.</p>' +
        field('own-code', KIRO_CODE_LEN + '-digit code', '<input class="input own-big own-code" id="own-code" inputmode="numeric" pattern="[0-9]*" maxlength="10" autocomplete="one-time-code" enterkeyhint="go">') +
        '<button class="btn btn-primary block" type="submit">Log in</button></form>' +
        '<div class="own-row"><button type="button" class="link" id="own-resend" data-act="ownResend"' + (left > 0 ? ' disabled' : '') + '>' + (left > 0 ? 'Resend code in ' + left + 's' : 'Resend code') + '</button>' +
        '<button type="button" class="link" data-act="ownChange">Change ' + (m ? 'email' : 'number') + '</button></div>';
      setTimeout(function () { var el = document.getElementById('own-code'); if (el) el.focus(); resendTick(); }, 30);
    } else {
      body = stepHead(3, 'Your licence number') +
        '<form class="form" data-submit="ownLicence" novalidate>' + err +
        '<p class="t2" style="margin:0">Type the licence number KIRO sent you on WhatsApp. Your 3-day free trial starts when you open the shop.</p>' +
        field('own-lic', 'Licence number', '<input class="input own-big own-lic" id="own-lic" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="19" enterkeyhint="go" placeholder="XXXX-XXXX-XXXX-XXXX" value="' + esc(OWN.lic) + '">', '16 letters and numbers. It never has 0, 1, I or O.') +
        (navigator.clipboard && navigator.clipboard.readText ? '<button type="button" class="btn block" data-act="ownPaste">Paste from WhatsApp</button>' : '') +
        '<button class="btn btn-primary block" type="submit">Open my shop</button></form>' +
        '<button type="button" class="link" data-act="ownSignOut">Log out</button>';
      setTimeout(function () { var el = document.getElementById('own-lic'); if (el && !el.value) el.focus(); }, 30);
    }
    return '<div class="screen auth-screen"><div class="auth"><section class="auth-form">' +
      '<div class="auth-head"><h1 tabindex="-1">Owner login</h1><p class="t2">For shop owners. Staff and extra devices: use <b>Scan KIRO QR</b>.</p></div>' +
      body + (OWN.busy ? '' : '<button type="button" class="link" data-act="ownBack">Back</button>') + '</section></div></div>';
  };
  // As they type: the code submits itself when it is complete (8 digits, KIRO_CODE_LEN); the licence formats itself.
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'own-code') {
      var d = t.value.replace(/\D/g, '').slice(0, 10); if (d !== t.value) t.value = d;
      if (d.length === KIRO_CODE_LEN && !OWN.busy && t.form && t.form.requestSubmit) t.form.requestSubmit();
    } else if (t.id === 'own-lic') {
      var f = licFormat(t.value); if (f !== t.value) t.value = f; OWN.lic = f;
    }
  });
  ACT.ownPaste = function () {
    navigator.clipboard.readText().then(function (txt) {
      var m = /([2-9A-HJ-NP-Z]{4}-?[2-9A-HJ-NP-Z]{4}-?[2-9A-HJ-NP-Z]{4}-?[2-9A-HJ-NP-Z]{4})/i.exec(String(txt || '').toUpperCase());
      var el = document.getElementById('own-lic');
      if (!m) { showErr('own-lic', 'No licence number found in what you copied. Copy the licence from KIRO\u2019s message and try again.'); return; }
      OWN.lic = licFormat(m[1]); if (el) el.value = OWN.lic; showErr('own-lic', '');
    }).catch(function () { showErr('own-lic', 'Paste was not allowed. Long-press the box and choose Paste.'); });
  };
  ACT.ownResend = function () {
    if (resendLeft() > 0 || OWN.busy) return;
    var m = OWN.method === 'email', target = m ? { email: OWN.email, options: { shouldCreateUser: true } } : { phone: '+91' + OWN.phone, options: { shouldCreateUser: true } };
    OWN.busy = true; OWN.msg = ''; render();
    ownClient().then(function (c) { return c.auth.signInWithOtp(target); }).then(function (r) {
      if (r && r.error) throw r.error;
      OWN.busy = false; OWN.sentAt = Date.now(); OWN.msg = ''; render(); toast('A new code is on its way.');
    }).catch(ownFail);
  };
  ACT.ownMethod = function (el) { OWN.method = el.dataset.arg === 'email' ? 'email' : 'mobile'; OWN.msg = ''; render(); };
  ACT.ownChange = function () { OWN.step = 'contact'; OWN.msg = ''; render(); };
  ACT.ownBack = function () { OWN.step = 'contact'; OWN.msg = ''; go('welcome', { noBack: true }); };
  ACT.ownSignOut = function () {
    ownClient().then(function (c) { return c.auth.signOut({ scope: 'local' }); }).catch(function () {}).then(function () { OWN.step = 'contact'; OWN.msg = ''; render(); });
  };
  function ownFail(e) { OWN.busy = false; OWN.msg = ownPlain(e); render(); }

  SUB.ownContact = function (form) {
    if (OWN.busy) return;
    var m = OWN.method === 'email', target;
    OWN.msg = '';
    if (m) {
      var em = form.querySelector('#own-email').value.trim().toLowerCase();
      showErr('own-email', '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return showErr('own-email', 'Type a valid email, like name@example.com.');
      OWN.email = em; target = { email: em, options: { shouldCreateUser: true } };
    } else {
      var ph = form.querySelector('#own-phone').value.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
      showErr('own-phone', '');
      if (!/^[6-9][0-9]{9}$/.test(ph)) return showErr('own-phone', 'Type a 10-digit mobile number that starts with 6 to 9.');
      OWN.phone = ph; target = { phone: '+91' + ph, options: { shouldCreateUser: true } };
    }
    OWN.busy = true; render();
    ownClient().then(function (c) { return c.auth.signInWithOtp(target); }).then(function (r) {
      if (r && r.error) throw r.error;
      OWN.busy = false; OWN.step = 'code'; OWN.sentAt = Date.now(); render();
    }).catch(ownFail);
  };

  SUB.ownCode = function (form) {
    if (OWN.busy) return;
    var code = form.querySelector('#own-code').value.replace(/\D/g, '');
    showErr('own-code', '');
    if (!kiroCodeOk(code)) return showErr('own-code', 'Type the ' + KIRO_CODE_LEN + '-digit code from the message.');
    var m = OWN.method === 'email';
    var check = m ? { email: OWN.email, token: code, type: 'email' } : { phone: '+91' + OWN.phone, token: code, type: 'sms' };
    OWN.busy = true; OWN.msg = ''; render();
    var client;
    ownClient().then(function (c) { client = c; return c.auth.verifyOtp(check); }).then(function (r) {
      if (r.error) throw new Error('The code is wrong or has expired. Tap "Use another" to get a new code.');
      return client.rpc('my_shop');
    }).then(function (r) {
      var d = r && r.data;
      if (d && d.company && d.company.id) {  // already their shop (second phone): open it
        return ownFinish(client, { company_id: d.company.id, shop_no: d.company.shop_no, role: d.role, name: '', staff_id: null });
      }
      OWN.busy = false; OWN.step = 'licence'; render();
    }).catch(ownFail);
  };

  SUB.ownLicence = function (form) {
    if (OWN.busy) return;
    var raw = form.querySelector('#own-lic').value, lic = raw.toUpperCase().replace(/[^A-Z0-9]/g, ''); OWN.lic = licFormat(raw);
    showErr('own-lic', '');
    if (!/^[2-9A-HJ-NP-Z]{16}$/.test(lic)) return showErr('own-lic', 'A licence number has 16 letters and numbers, like K7QX-M2PA-9RTD-4WZB. It never has 0, 1, I or O.');
    OWN.busy = true; OWN.msg = ''; render();
    var client;
    ownClient().then(function (c) { client = c; return c.rpc('claim_licence', { p_licence: lic }); }).then(function (r) {
      if (r.error) throw r.error;
      var d = r.data || {};
      if (!d.ok) throw new Error(d.error || 'bad_licence: try again');
      d.trialStarted = !d.again && !d.moved_from_qr;
      return ownFinish(client, d);
    }).catch(ownFail);
  };

  // Same finish as the QR: remember the link, then the owner sets up the shop on this device (or opens it).
  function ownFinish(client, d) {
    return client.from('companies').select('name,country_code,outlet_type,shop_no').eq('id', d.company_id).single().then(function (c) {
      var shop = (c && c.data) || {};
      var link = { shopNo: d.shop_no || shop.shop_no, companyId: d.company_id, role: d.role, name: d.name || '', staffId: d.staff_id,
        shopName: shop.name || '', country: shop.country_code || 'IN', type: shop.outlet_type || '', via: 'otp', at: new Date().toISOString() };
      saveLink(link);
      OWN.busy = false; OWN.step = 'contact'; OWN.msg = ''; OWN.lic = '';
      if (d.trialStarted) setTimeout(function () { toast('Your 3-day free trial has started. Finish setting up your shop.'); }, 900);
      if (d.role === 'owner' && !S.settings) { joinStartSetup(link); return; }
      JOIN.done = link; go('joinQr');
    });
  }
