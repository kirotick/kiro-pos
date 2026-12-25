  // ---------- Owner login: mobile or email OTP + licence number (owner decisions 25 Dec 2026) ----------
  // Only the shop OWNER logs in this way, before paying for a plan. Other devices and staff keep the QR and the PIN.
  // 1. Mobile number or email -> Supabase sends a 6-digit code (OTP).
  // 2. The code signs them in with a real login (not an anonymous QR device).
  // 3. A login already linked to a shop opens it at once (second phone). Otherwise the owner types the licence number
  //    KIRO gave them; claim_licence (kiro-database 0019) checks it belongs to the mobile or email KIRO typed for them,
  //    links the shop, and starts the 3-day trial from now.
  // Uses the same sign-in store as the QR ('kiro-device-auth') and the same finish as the QR (saveLink, joinStartSetup).
  var OWN = { step: 'contact', method: 'mobile', phone: '', email: '', msg: '', busy: false, open: false };
  (function () {
    if (location.hash === '#login') { OWN.open = true; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
  })();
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
      body = '<p class="t1" role="status">' + (OWN.step === 'licence' ? 'Opening your shop\u2026' : 'Please wait\u2026') + '</p>';
    } else if (OWN.step === 'contact') {
      body = '<div class="seg" role="group" aria-label="Log in with">' +
          '<button type="button" data-act="ownMethod" data-arg="mobile" aria-pressed="' + (!m) + '">Mobile number</button>' +
          '<button type="button" data-act="ownMethod" data-arg="email" aria-pressed="' + m + '">Email</button></div>' +
        '<form class="form" data-submit="ownContact" novalidate>' + err +
        (m ? field('own-email', 'Email', '<input class="input" id="own-email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" value="' + esc(OWN.email) + '">', 'Use the email you gave KIRO.')
           : field('own-phone', 'Mobile number', '<div class="prefix"><span class="pre">+91</span><input class="input" id="own-phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" value="' + esc(OWN.phone) + '"></div>', 'Use the number you gave KIRO.')) +
        '<button class="btn btn-primary block" type="submit">Send code</button></form>';
    } else if (OWN.step === 'code') {
      body = '<form class="form" data-submit="ownCode" novalidate>' + err +
        '<p class="t2" style="margin:0">We sent a 6-digit code to <b>' + esc(m ? OWN.email : '+91 ' + OWN.phone) + '</b>.</p>' +
        field('own-code', '6-digit code', '<input class="input" id="own-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code">') +
        '<button class="btn btn-primary block" type="submit">Log in</button></form>' +
        '<button type="button" class="link" data-act="ownChange">Use another ' + (m ? 'email' : 'number') + '</button>';
    } else {
      body = '<form class="form" data-submit="ownLicence" novalidate>' + err +
        '<p class="t2" style="margin:0">Logged in. Now type the licence number KIRO sent you. Your 3-day free trial starts now.</p>' +
        field('own-lic', 'Licence number', '<input class="input" id="own-lic" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" placeholder="K7QX-M2PA-9RTD-4WZB" style="font-family:ui-monospace,Menlo,monospace;letter-spacing:.06em">', '16 letters and numbers. Dashes are optional.') +
        '<button class="btn btn-primary block" type="submit">Open my shop</button></form>' +
        '<button type="button" class="link" data-act="ownSignOut">Log out</button>';
    }
    return '<div class="screen auth-screen"><div class="auth"><section class="auth-form">' +
      '<div class="auth-head"><h1 tabindex="-1">Owner login</h1><p class="t2">For shop owners. Staff and extra devices: use <b>Scan KIRO QR</b>.</p></div>' +
      body + (OWN.busy ? '' : '<button type="button" class="link" data-act="ownBack">Back</button>') + '</section></div></div>';
  };
  ACT.ownMethod = function (el) { OWN.method = el.dataset.arg === 'email' ? 'email' : 'mobile'; OWN.msg = ''; render(); };
  ACT.ownChange = function () { OWN.step = 'contact'; OWN.msg = ''; render(); };
  ACT.ownBack = function () { OWN.step = 'contact'; OWN.msg = ''; go('welcome', { noBack: true }); };
  ACT.ownSignOut = function () {
    ownClient().then(function (c) { return c.auth.signOut(); }).catch(function () {}).then(function () { OWN.step = 'contact'; OWN.msg = ''; render(); });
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
      OWN.busy = false; OWN.step = 'code'; render();
    }).catch(ownFail);
  };

  SUB.ownCode = function (form) {
    if (OWN.busy) return;
    var code = form.querySelector('#own-code').value.replace(/\D/g, '');
    showErr('own-code', '');
    if (!/^\d{6}$/.test(code)) return showErr('own-code', 'Type the 6-digit code.');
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
    var raw = form.querySelector('#own-lic').value, lic = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    showErr('own-lic', '');
    if (!/^[2-9A-HJ-NP-Z]{16}$/.test(lic)) return showErr('own-lic', 'A licence number has 16 letters and numbers, like K7QX-M2PA-9RTD-4WZB. It never has 0, 1, I or O.');
    OWN.busy = true; OWN.msg = ''; render();
    var client;
    ownClient().then(function (c) { client = c; return c.rpc('claim_licence', { p_licence: lic }); }).then(function (r) {
      if (r.error) throw r.error;
      var d = r.data || {};
      if (!d.ok) throw new Error(d.error || 'bad_licence: try again');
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
      OWN.busy = false; OWN.step = 'contact'; OWN.msg = '';
      if (d.role === 'owner' && !S.settings) { joinStartSetup(link); return; }
      JOIN.done = link; go('joinQr');
    });
  }
