  // ---------- Mobile number + password sign-in (owner request 17 Dec 2026, option 1) ----------
  // Sign in with a mobile number and password (like big consumer apps); the 4–6 digit PIN stays as a quick unlock
  // for the screen lock during a shift. Works on this device without internet. Passwords are kept only as a slow,
  // salted fingerprint (the same PBKDF2-SHA-256, 100,000 rounds as PINs), never as typed.
  // Old shops: people who have only a PIN keep signing in by name + PIN until the owner gives them a password.
  // Cloud sign-in (any phone, OTP by SMS) needs KIRO's online account and an SMS provider: later stage.
  function passHash(salt, pw, stored) { return pinDigest('kiro-pass', salt, pw, stored); }
  // A mobile number as typed → digits only, country code removed for India. '' when it is not a valid number.
  function normMobile(s) {
    var d = String(s || '').replace(/[^\d]/g, '');
    if (isIN()) { if (d.length === 12 && d.indexOf('91') === 0) d = d.slice(2); if (d.length === 11 && d[0] === '0') d = d.slice(1); return /^[6-9]\d{9}$/.test(d) ? d : ''; }
    return /^\d{7,15}$/.test(d) ? d : '';
  }
  var WEAK_PW = ['password', 'password1', '12345678', '123456789', '1234567890', 'qwerty12', 'qwertyui', 'kiro1234', 'abcd1234', '11111111', '00000000', 'iloveyou'];
  // '' when fine, otherwise the plain-words reason.
  function pwProblem(pw, mobile) {
    if (String(pw).length < 8) return 'Use at least 8 characters.';
    if (String(pw).length > 64) return 'Use 64 characters or fewer.';
    if (WEAK_PW.indexOf(String(pw).toLowerCase()) >= 0 || /^(.)\1+$/.test(pw)) return 'Too easy to guess. Mix letters and numbers.';
    if (mobile && String(pw).indexOf(mobile) >= 0) return 'Don’t use your mobile number in the password.';
    return '';
  }
  function pwStaff() { return loginStaff().filter(function (x) { return x.pwHash && x.mobile; }); }
  function mobileTaken(m, exceptId) { return loginStaff().some(function (x) { return x.id !== exceptId && x.mobile === m && x.pwHash; }); }
  // Make a person's password fingerprint. Resolves the fields to store on the staff record.
  function makePassword(pw) { var salt = uid(); return passHash(salt, pw).then(function (h) { return { pwSalt: salt, pwHash: h, pwAt: nowIso() }; }); }
  function mobileLabel() { return isIN() ? 'Mobile number' : 'Mobile number (with area code)'; }
  function mobileInput(id, val) {
    return '<span class="pw-mob">' + (isIN() ? '<span class="pw-cc" aria-hidden="true">+91</span>' : '') +
      '<input class="input" id="' + id + '" type="tel" inputmode="tel" autocomplete="username tel-national" maxlength="16" value="' + esc(val || '') + '" placeholder="' + (isIN() ? '98765 43210' : 'Mobile number') + '"></span>';
  }
  function pwInput(id, auto) {
    return '<span class="pw-wrap"><input class="input" id="' + id + '" type="password" autocomplete="' + (auto || 'current-password') + '" maxlength="64">' +
      '<button type="button" class="pw-eye" data-act="pwEye" data-arg="' + id + '" aria-label="Show password" aria-pressed="false">' + ic('eye', 20, 2) + '</button></span>';
  }
  ACT.pwEye = function (el) {
    var i = document.getElementById(el.dataset.arg); if (!i) return;
    var show = i.type === 'password'; i.type = show ? 'text' : 'password';
    el.setAttribute('aria-pressed', String(show)); el.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  };

  // ----- the sign-in screen -----
  var signinByName = SCREENS.signin;   // the name + PIN list (kept for people without a password)
  SCREENS.signin = function () {
    var withPw = pwStaff(), noPw = loginStaff().filter(function (x) { return !x.pwHash; });
    // Chains: first find the outlet (country → state → outlet, or search), unless this device is pinned to one.
    if (needFinder()) {
      setTop('brand');
      return '<div class="screen auth-screen auth-mos">' + banner() + kiroMosaic(144) + '<div class="auth"><section class="auth-form of-form">' + outletFinder() + '</section></div></div>';
    }
    if (!withPw.length || UI.signinMode === 'pin') {
      var html = signinByName();
      if (multiBranch()) html = html.replace('<div class="auth-list">', outletChip() + '<div class="auth-list">');
      var note = withPw.length ? '<button type="button" class="link pw-switch" data-act="signinMode" data-arg="pw">' + ic('lock', 18, 2.2) + 'Sign in with mobile and password</button>'
        : '<p class="hint pw-tip">Owner: after signing in, add your mobile number and password in More → Staff → Details, so everyone can sign in that way.</p>';
      return html.replace('</section></div></div>', note + '</section></div></div>').replace('<div class="aw-grid">', note.replace('pw-switch', 'pw-switch pw-switch-pc') + '<div class="aw-grid">');
    }
    setTop('brand');
    var lock = UI.pwWait && Date.now() < UI.pwWait ? Math.ceil((UI.pwWait - Date.now()) / 1000) : 0;
    var form = '<form class="pw-form" data-submit="pwSignIn" novalidate>' + (multiBranch() ? outletChip() : '') +
      field('pw-mobile', mobileLabel(), mobileInput('pw-mobile', UI.pwLastMobile)) +
      field('pw-pass', 'Password', pwInput('pw-pass')) +
      '<p class="pw-err" id="pw-err" role="alert">' + esc(lock ? 'Too many wrong tries. Wait ' + lock + ' seconds.' : (UI.pwMsg || '')) + '</p>' +
      '<button type="submit" class="pw-go"' + (lock ? ' disabled' : '') + '>Sign in' + '<span class="pw-go-ic">' + ic('chevron', 20, 2.6) + '</span></button>' +
      '<button type="button" class="link pw-forgot" data-act="pwForgot">Forgot password?</button>' +
      (noPw.length ? '<button type="button" class="link pw-switch" data-act="signinMode" data-arg="pin">' + ic('users', 18, 2.2) + 'Sign in with your name and PIN</button>' : '') +
      '</form>';
    var head = '<div class="auth-head"><h1 tabindex="-1">Welcome back</h1><p class="t2">' + esc(S.settings.shop.name) + ' · Sign in to start billing</p></div>';
    if (sideOn()) {
      var day = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      return '<div class="screen auth-screen">' + banner() + '<div class="aw-pc"><aside class="aw-side aw-side-mos">' + kiroMosaic(16, 4) +
        '<div class="aw-mid"><p class="aw-kick">' + esc(day) + '</p><p class="aw-big">Welcome back</p><p class="aw-shop">' + esc(S.settings.shop.name) + '</p></div>' +
        '<p class="aw-foot">Everyone signs in with their own mobile number and password, and sees only what their role allows.</p></aside>' +
        '<section class="aw-main pw-main"><div class="aw-head"><h1 class="aw-h" tabindex="-1">Sign in</h1><p class="aw-sub">Use your mobile number and password.</p></div>' + form + '</section></div></div>';
    }
    return '<div class="screen auth-screen auth-mos">' + banner() + kiroMosaic(144) + '<div class="auth"><section class="auth-form">' + head + form + '</section></div></div>';
  };
  ACT.signinMode = function (el) { UI.signinMode = el.dataset.arg; UI.pwMsg = ''; render(); };
  ACT.pwForgot = function () {
    openSheet('pwForgot', {});
  };
  SHEETS.pwForgot = function () {
    return { title: 'Forgot password', body: '<div class="form"><p style="margin:0">Ask the owner or a manager. They can set a new password in More → Staff → Details → Mobile and password.</p>' +
      '<p style="margin:0">Owner: sign in with your name and PIN, then set a new password the same way. If you forgot both, bring the shop back from a backup file on a new device.</p>' +
      (loginStaff().some(function (x) { return x.hash; }) ? '<button class="btn btn-primary block" data-act="pwToPin">Sign in with name and PIN</button>' : '') + '</div>' };
  };
  ACT.pwToPin = function () { closeSheet(true); UI.signinMode = 'pin'; render(); };
  SUB.pwSignIn = function (form) {
    var m = normMobile(form.querySelector('#pw-mobile').value), pw = form.querySelector('#pw-pass').value;
    UI.pwLastMobile = form.querySelector('#pw-mobile').value.trim();
    var say = function (t) { UI.pwMsg = t; var e = document.getElementById('pw-err'); if (e) e.textContent = t; };
    if (UI.pwWait && Date.now() < UI.pwWait) return say('Too many wrong tries. Wait ' + Math.ceil((UI.pwWait - Date.now()) / 1000) + ' seconds.');
    if (!m) return say(isIN() ? 'Type your 10 digit mobile number.' : 'Type your mobile number.');
    if (!pw) return say('Type your password.');
    var who = pwStaff().filter(function (x) { return x.mobile === m; })[0];
    var btn = form.querySelector('[type=submit]'); if (btn) btn.disabled = true;
    // Always run the slow check (with a throwaway salt when no one has this number) so a wrong number and a wrong
    // password take the same time and give the same message.
    passHash(who ? who.pwSalt : 'none', pw, who ? who.pwHash : undefined).then(function (h) {
      if (btn) btn.disabled = false;
      if (who && h === who.pwHash) {
        UI.pwTries = 0;
        if (!enterOutlet(who)) {
          var bo = siOutlet() || {};
          persist([auditOp('Sign-in refused', who.name + ' is not set up for ' + bo.name)]);
          return say('You are not set up for ' + bo.name + '. Ask your manager, or tap Change.');
        }
        if (!attGateCheck(who, say)) return;   // attendance lock
        UI.pwMsg = ''; UI.signinMode = null;
        UI.user = { id: who.id, name: who.name, role: who.role };
        UI.screen = homeFor(); UI.scrollTop = true;
        persist([auditOp('Signed in', ROLE_LABEL[who.role] + ', mobile and password')]);
        render();
        if (!who.hash) setTimeout(function () { openSheet('quickPin', { id: who.id }); }, 300);
        return;
      }
      UI.pwTries = (UI.pwTries || 0) + 1;
      var wrong = auditOp('Wrong password', 'Mobile ending ' + m.slice(-4)); if (who) wrong.value.by = who.name;
      persist([wrong]);
      if (UI.pwTries >= 5) { UI.pwTries = 0; UI.pwWait = Date.now() + 30000; setTimeout(function () { if (UI.screen === 'signin') { UI.pwMsg = ''; render(); } }, 30500); say('Too many wrong tries. Wait 30 seconds.'); render(); return; }
      say('That mobile number or password is wrong.');
      var p = document.getElementById('pw-pass'); if (p) { p.value = ''; p.focus(); }
    }).catch(function (e) { if (btn) btn.disabled = false; say(e.message); });
  };

  // ----- quick PIN for the screen lock (asked once after a password sign-in when the person has none) -----
  SHEETS.quickPin = function (a) {
    return { autofocus: true, title: 'Set a quick PIN', body: '<form class="form" data-submit="quickPin" novalidate>' +
      '<p class="t2" style="margin:0">4 to 6 digits to unlock the screen during your shift. Faster than your password.</p>' +
      field('qp-pin', 'Quick PIN', '<input class="input" id="qp-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save PIN</button>' +
      '<button type="button" class="btn btn-soft block" data-act="closeSheet">Later</button></form>' };
  };
  function weakQuickPin(p) { return /^(\d)\1+$/.test(p) || '01234567890'.indexOf(p) >= 0 || '9876543210'.indexOf(p) >= 0; }
  SUB.quickPin = function (form) {
    var a = UI.sheet && UI.sheet.args, who = a && staffById(a.id), pin = form.querySelector('#qp-pin').value;
    if (!who) return closeSheet(true);
    if (!/^\d{4,6}$/.test(pin)) return sheetErr('Use 4 to 6 digits.');
    if (weakQuickPin(pin)) return sheetErr('Too easy to guess. Avoid 1111 or 1234.');
    var salt = uid();
    hashStaff(salt, pin).then(function (h) { who.salt = salt; who.hash = h; persist([kvOp('staff'), auditOp('Quick PIN set', who.name)]); closeSheet(true); toast('Quick PIN saved.'); }).catch(function (e) { sheetErr(e.message); });
  };

  // ----- set or change a person's mobile and password (Staff → Details) -----
  function canSetLogin(st) {
    if (!st || st.role === 'member') return false;
    if (UI.user && UI.user.id === st.id) return true;               // your own
    if (isOwner()) return true;                                      // the owner sets anyone's
    return can('staff') && (st.role === 'cashier' || st.role === 'waiter' || st.role === 'kitchen'); // managers: their team only
  }
  SHEETS.loginSet = function (a) {
    var st = staffById(a.id); if (!st) return { title: 'Mobile and password', body: '<p style="margin:0">This person was removed.</p>' };
    return { autofocus: true, title: a.first ? 'Sign in faster next time' : 'Mobile and password', body: '<form class="form" data-submit="loginSet" novalidate>' +
      '<p class="t2" style="margin:0">' + (a.first ? 'KIRO now signs people in with a mobile number and password. Add yours; your PIN stays for unlocking the screen.' : esc(st.name) + ' signs in with these on this device.') + '</p>' +
      field('ls-mobile', mobileLabel(), mobileInput('ls-mobile', st.mobile)) +
      (st.role === 'owner' ? field('ls-email', 'Email (owners sign in with it once a month)', '<input class="input" id="ls-email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="80" value="' + esc(st.email || '') + '" placeholder="you@example.com">') : '') +
      field('ls-pass', st.pwHash ? 'New password' : 'Password', pwInput('ls-pass', 'new-password'), 'At least 8 characters. Mix letters and numbers.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button>' +
      (a.first ? '<button type="button" class="btn btn-soft block" data-act="closeSheet">Later</button>' : '') + '</form>' };
  };
  SUB.loginSet = function (form) {
    var a = UI.sheet && UI.sheet.args, st = a && staffById(a.id);
    if (!st) return closeSheet(true);
    if (!canSetLogin(st)) return sheetErr('Only the owner, a manager, or the person themselves can change this.');
    var m = normMobile(form.querySelector('#ls-mobile').value), pw = form.querySelector('#ls-pass').value;
    if (!m) return sheetErr(isIN() ? 'Type a 10 digit mobile number.' : 'Type the mobile number.');
    if (mobileTaken(m, st.id)) return sheetErr('Someone else already signs in with this mobile number.');
    var emEl = form.querySelector('#ls-email'), em = emEl ? emEl.value.trim().toLowerCase() : (st.email || '');
    if (emEl && st.role === 'owner' && !em) return sheetErr('Type the email address you will sign in with.');
    if (em && !EMAIL_RE.test(em)) return sheetErr('This email address doesn’t look right. It should look like name@example.com.');
    if (em && loginStaff().some(function (x) { return x.id !== st.id && x.email === em; })) return sheetErr('Someone else already uses this email.');
    var bad = pwProblem(pw, m); if (bad) return sheetErr(bad);
    makePassword(pw).then(function (f) {
      st.email = em; st.mobile = m; st.pwSalt = f.pwSalt; st.pwHash = f.pwHash; st.pwAt = f.pwAt;
      persist([kvOp('staff'), auditOp('Password set', st.name + ', mobile ending ' + m.slice(-4))]);
      closeSheet(true); render(); toast('Saved. ' + st.name + ' can sign in with mobile and password.');
    }).catch(function (e) { sheetErr(e.message); });
  };
  ACT.loginSet = function (el) { openSheet('loginSet', { id: el.dataset.arg }); };
  // Staff → Details gets a "Sign-in" card for people with a login.
  var personScreen = SCREENS.person;
  SCREENS.person = function () {
    var html = personScreen(), st = staffById(UI.personId);
    if (!st || st.role === 'member') return html;
    var card = '<div class="card pw-card"><h2 class="h2" style="margin:0">Sign-in</h2>' +
      sumRow('Mobile number', st.mobile ? esc(fmtPhone(st.mobile)) : 'Not added') +
      sumRow('Password', st.pwHash ? 'Set' + (st.pwAt ? ' on ' + fmtDate(st.pwAt) : '') : 'Not set') +
      sumRow('Quick PIN', st.hash ? 'Set' : 'Not set') +
      (multiBranch() ? sumRow('Works at', esc(workSummary(st))) : '') +
      (canSetLock(st) ? attLockSwitch(st) : (st.attGate ? sumRow('Attendance lock', 'On') : '')) +
      (canSetLogin(st) ? '<button class="btn btn-outline block" data-act="loginSet" data-arg="' + st.id + '">' + ic('lock', 20) + (st.pwHash ? 'Change mobile or password' : 'Add mobile and password') + '</button>' : '') +
      (multiBranch() && canSetWork(st) ? '<button class="btn btn-outline block" data-act="workAt" data-arg="' + st.id + '">' + ic('store', 20) + 'Change where they work</button>' : '') + '</div>';
    var at = html.indexOf('<div class="card"><h2 class="h2" style="margin:0">Work in ');
    return at > 0 ? html.slice(0, at) + card + html.slice(at) : html;
  };
  // Every sign-out starts again at mobile + password (the name + PIN list is only a one-time fallback).
  var signOutBase = ACT.signOut;
  ACT.signOut = function (el) { UI.signinMode = null; UI.pwMsg = ''; UI.siBranch = null; UI.siChanging = false; UI.siFind = ''; UI.siState = ''; UI.siCountry = ''; return signOutBase(el); };
