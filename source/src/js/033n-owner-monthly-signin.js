  // ---------- Owner / Staff sign-in (owner request 18 Dec 2026) ----------
  // Sign-in starts with one choice: Owner or Staff.
  //   Owner: email (or mobile) + password once every 30 days on this device; in between, the owner's PIN is enough.
  //          When 30 days have passed, the PIN is refused until the owner signs in with email and password again.
  //   Staff: tap your name, enter your PIN, every time.
  // The 30 days are counted per device (kept with this device's settings), so a new or reset device always asks.
  var OWNER_PW_DAYS = 30;
  function devPwLog() { var d = S.settings.device || (S.settings.device = {}); return d.ownerPw || (d.ownerPw = {}); }
  function ownerPwFresh(st) {
    if (!st || st.role !== 'owner') return true;
    if (!st.pwHash) return true;   // older shop, owner has no password yet: PIN until one is set (asked after sign-in)
    var at = devPwLog()[st.id];
    return !!at && (Date.now() - Date.parse(at)) < OWNER_PW_DAYS * 86400000;
  }
  function ownerDaysLeft(st) { var at = devPwLog()[st.id]; return at ? Math.max(0, OWNER_PW_DAYS - Math.floor((Date.now() - Date.parse(at)) / 86400000)) : 0; }
  function markOwnerPw(st) { devPwLog()[st.id] = nowIso(); persist([kvOp('settings')]); }
  function owners() { return loginStaff().filter(function (x) { return x.role === 'owner'; }); }
  function staffOnly() { return loginStaff().filter(function (x) { return x.role !== 'owner'; }); }
  // The name + PIN list follows the choice: Staff sees staff; Owner sees owners whose monthly sign-in is still fresh.
  var pinListBase = pinListStaff;
  pinListStaff = function () {
    var l = pinListBase();
    if (UI.signinWho === 'staff') return l.filter(function (x) { return x.role !== 'owner'; });
    if (UI.signinWho === 'owner') return l.filter(function (x) { return x.role === 'owner' && ownerPwFresh(x); });
    return l;
  };
  ACT.signinWho = function (el) { UI.signinWho = el.dataset.arg || null; UI.signinMode = null; UI.pwMsg = ''; UI.ownerPwForce = false; render(); };
  ACT.ownerPwNow = function () { UI.ownerPwForce = true; UI.pwMsg = ''; render(); };
  function whoTile(kind, title, line, icon) {
    return '<button type="button" class="who-tile who-' + kind + '" data-act="signinWho" data-arg="' + kind + '"><span class="who-ic" aria-hidden="true">' + ic(icon, 30, 2) + '</span>' +
      '<span class="who-t"><b>' + title + '</b><em>' + line + '</em></span>' + ic('chevron', 20, 2.4) + '</button>';
  }
  function backToChoice() { return staffOnly().length ? '<button type="button" class="link who-back" data-act="signinWho" data-arg="">' + ic('back', 18, 2.2) + 'Owner or staff</button>' : ''; }
  function ownerPwForm() {
    var lock = UI.pwWait && Date.now() < UI.pwWait ? Math.ceil((UI.pwWait - Date.now()) / 1000) : 0;
    var stale = owners().filter(function (o) { return o.pwHash && !ownerPwFresh(o); }).length;
    return '<form class="pw-form" data-submit="ownerSignIn" novalidate>' +
      '<p class="who-note">' + (stale ? 'It has been 30 days. For safety, sign in with your email and password. After that your PIN works for the next 30 days.' : 'Owners sign in with email and password once a month. In between, your PIN is enough.') + '</p>' +
      field('ow-id', 'Email or mobile number', '<input class="input" id="ow-id" type="text" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="80" value="' + esc(UI.owLastId || '') + '">') +
      field('ow-pass', 'Password', pwInput('ow-pass')) +
      '<p class="pw-err" id="pw-err" role="alert">' + esc(lock ? 'Too many wrong tries. Wait ' + lock + ' seconds.' : (UI.pwMsg || '')) + '</p>' +
      '<button type="submit" class="pw-go"' + (lock ? ' disabled' : '') + '>Sign in<span class="pw-go-ic">' + ic('chevron', 20, 2.6) + '</span></button>' +
      '<button type="button" class="link pw-forgot" data-act="pwForgot">Forgot password?</button>' + backToChoice() + '</form>';
  }
  // ----- Computers, laptops, iPads and tablets (owner 18 Dec 2026): one card, side by side -----
  // Left: the big round KIRO logo, the shop, the six countries KIRO works in (the shop's own marked), and the team.
  // Right: the sign-in itself, with help from KIRO at the bottom. Phones keep their own layout.
  function ksPhone() { var dv = document.documentElement.getAttribute('data-dv'); return dv ? dv === 'phone' : (window.innerWidth || 390) < 600; }
  var KS_COUNTRIES = [['IN', 'India'], ['AE', 'UAE'], ['GB', 'United Kingdom'], ['US', 'United States'], ['CA', 'Canada'], ['AU', 'Australia']];
  function ksShell(title, sub, inner) {
    setTop('brand');
    var sh = S.settings.shop || {}, mine = ccode(), team = loginStaff();
    var day = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    var flag = function (c) { return String((typeof SU_FLAGS !== 'undefined' && SU_FLAGS[c]) || '').replace('xMidYMid slice', 'xMidYMid meet'); };
    var ctry = KS_COUNTRIES.map(function (c) {
      var on = c[0] === mine;
      return '<li class="ks-c' + (on ? ' on' : '') + '"><span class="ks-fl">' + flag(c[0]) + '</span><span class="ks-cn">' + c[1] + '</span>' + (on ? '<span class="ks-you">Your country</span>' : '') + '</li>';
    }).join('');
    if (KS_COUNTRIES.every(function (c) { return c[0] !== mine; })) ctry += '<li class="ks-c on"><span class="ks-fl">' + flag('ZZ') + '</span><span class="ks-cn">' + esc((typeof ctryName === 'function' ? ctryName() : '') || 'Your country') + '</span><span class="ks-you">Your country</span></li>';
    var av = team.slice(0, 5).map(function (x) { return '<span class="ks-av" title="' + esc(x.name) + '">' + esc(initials(x.name)) + '</span>'; }).join('') + (team.length > 5 ? '<span class="ks-av ks-more">+' + (team.length - 5) + '</span>' : '');
    var ph = String(SUPPORT.phone || '').replace(/\D/g, '');
    var help = '<div class="ks-help"><span>Need help?</span>' +
      (ph ? '<a href="https://wa.me/' + ph + '" target="_blank" rel="noopener">WhatsApp</a><a href="tel:+' + ph + '">Call KIRO</a>' : '') +
      (SUPPORT.email ? '<a href="mailto:' + esc(SUPPORT.email) + '">Email</a>' : '') + '</div>';
    var left = '<aside class="ks-brand"><div class="ks-badge"><span class="ks-ring"></span>' + kiroMark('ks-logo') + '<span class="ks-tag">TICK. PAID. DONE.</span></div>' +
      '<div class="ks-shop"><p class="ks-sn">' + esc(sh.name || 'Your shop') + '</p><p class="ks-sd">' + esc([multiBranch() && siOutlet() ? siOutlet().name : '', sh.city].filter(Boolean).join(' · ') || day) + '</p>' + (sh.city || multiBranch() ? '<p class="ks-sd">' + esc(day) + '</p>' : '') + '</div>' +
      '<div class="ks-sec"><p class="ks-h">KIRO works in</p><ul class="ks-cs">' + ctry + '</ul></div>' +
      '<div class="ks-sec"><p class="ks-h">Your team</p><div class="ks-team">' + av + '<span class="ks-tn">' + plural(team.length, 'person signs', 'people sign') + ' in here</span></div></div></aside>';
    // Back to Owner / Staff: a classic round arrow before the title, not a text link at the bottom (owner 18 Dec 2026).
    var hasBack = inner.indexOf('who-back') >= 0;
    if (hasBack) inner = inner.replace(backToChoice(), '');
    var right = '<section class="ks-main"><div class="ks-head">' + (hasBack ? '<button type="button" class="ks-back" data-act="signinWho" data-arg="" aria-label="Back to Owner or Staff" title="Back">' + ic('back', 22, 2.4) + '</button>' : '') + '<h1 tabindex="-1">' + title + '</h1><p>' + sub + '</p></div><div class="ks-body">' + (multiBranch() && inner.indexOf('of-chosen') < 0 ? outletChip() : '') + inner + '</div>' + help + '</section>';
    return '<div class="screen auth-screen auth-mos ks-screen">' + banner() + kiroMosaic(144) + '<div class="ks-wrap"><div class="ks-card">' + left + right + '</div></div></div>';
  }
  function ksStaffList() {
    var l = pinListStaff();
    if (!l.length) return '<p class="who-note">No staff PINs on this device yet. Ask the owner to add you in Staff.</p>';
    return '<div class="ks-people">' + l.map(function (x) {
      return '<button class="ks-p" data-act="staffPick" data-arg="' + x.id + '"><span class="ks-pav">' + esc(initials(x.name)) + '</span><span class="ks-pt"><b>' + esc(x.name) + '</b><em>' + esc(ROLE_LABEL[x.role] || '') + '</em></span></button>';
    }).join('') + '</div>';
  }
  function authShell(title, sub, inner) {
    if (!ksPhone()) return ksShell(title, sub, (UI.pwMsg && inner.indexOf('id="pw-err"') < 0 ? '<p class="pw-err" id="pw-err" role="alert">' + esc(UI.pwMsg) + '</p>' : '') + inner);
    setTop('brand');
    if (multiBranch()) inner = outletChip() + inner;   // chains: the chosen outlet with Pin and Change, as before
    if (sideOn()) {
      var day = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      return '<div class="screen auth-screen">' + banner() + '<div class="aw-pc"><aside class="aw-side aw-side-mos">' + kiroMosaic(16, 4) +
        '<div class="aw-mid"><p class="aw-kick">' + esc(day) + '</p><p class="aw-big">Welcome back</p><p class="aw-shop">' + esc(S.settings.shop.name) + '</p></div>' +
        '<p class="aw-foot">Owners sign in with email and password once a month. Staff sign in with their PIN.</p></aside>' +
        '<section class="aw-main pw-main"><div class="aw-head"><h1 class="aw-h" tabindex="-1">' + title + '</h1><p class="aw-sub">' + sub + '</p></div>' + inner + '</section></div></div>';
    }
    return '<div class="screen auth-screen auth-mos">' + banner() + kiroMosaic(144) + '<div class="auth"><section class="auth-form">' +
      '<div class="auth-head"><h1 tabindex="-1">' + title + '</h1><p class="t2">' + esc(S.settings.shop.name) + ' · ' + sub + '</p></div>' + inner + '</section></div></div>';
  }
  var signinPw = SCREENS.signin;   // mobile + password screen (033d), which itself falls back to the name + PIN list
  SCREENS.signin = function () {
    if (needFinder()) return signinPw();
    if (UI.signinMode === 'pw') {
      var pwh = signinPw().replace('</form>', backToChoice() + '</form>');
      var fm = !ksPhone() && pwh.match(/<form class="pw-form"[\s\S]*?<\/form>/);
      return fm ? ksShell('Sign in', 'Use your mobile number and password.', fm[0]) : pwh;   // staff with a password but no PIN
    }
    var hasStaff = staffOnly().length > 0;
    if (!UI.signinWho && !hasStaff) UI.signinWho = 'owner';
    if (!UI.signinWho) {
      return authShell('Welcome back', 'Who is signing in?', (UI.pwMsg ? '<p class="pw-err" id="pw-err" role="alert">' + esc(UI.pwMsg) + '</p>' : '') + '<div class="who-list">' +
        whoTile('owner', 'Owner', 'Email and password once a month, PIN on other days', 'lock') +
        whoTile('staff', 'Staff', 'Tap your name and enter your PIN', 'users') + '</div>');
    }
    if (UI.signinWho === 'staff' && !ksPhone()) {
      var ex = (UI.pwMsg ? '<p class="pw-err" id="pw-err" role="alert">' + esc(UI.pwMsg) + '</p>' : '') + ksStaffList() + '<div class="ks-links">' + backToChoice() +
        (staffOnly().some(function (x) { return x.pwHash; }) ? '<button type="button" class="link pw-switch" data-act="signinMode" data-arg="pw">' + ic('lock', 18, 2.2) + 'Use mobile and password instead</button>' : '') + '</div>';
      return ksShell('Staff sign-in', 'Tap your name, then enter your PIN.', ex);
    }
    if (UI.signinWho === 'staff') {
      // Staff: always the name + PIN list (never the password form first).
      var keepMode = UI.signinMode; UI.signinMode = 'pin'; var html = signinPw(); UI.signinMode = keepMode;
      var extra = backToChoice() + (staffOnly().some(function (x) { return x.pwHash; }) ? '<button type="button" class="link pw-switch" data-act="signinMode" data-arg="pw">' + ic('lock', 18, 2.2) + 'Sign in with mobile and password instead</button>' : '');
      html = html.replace(/<button type="button" class="link pw-switch[^"]*" data-act="signinMode" data-arg="pw">[\s\S]*?<\/button>/g, '').replace(/<p class="hint pw-tip">[\s\S]*?<\/p>/g, '');
      if (!pinListStaff().length) html = html.replace('<div class="auth-list">', '<p class="who-note">No staff PINs on this device yet. Ask the owner to add you in Staff.</p><div class="auth-list">');
      if (UI.pwMsg) { var al = '<p class="pw-err" id="pw-err" role="alert">' + esc(UI.pwMsg) + '</p>'; html = html.indexOf('<div class="auth-list">') >= 0 ? html.replace('<div class="auth-list">', al + '<div class="auth-list">') : html.replace('<div class="aw-grid">', al + '<div class="aw-grid">'); }
      return html.replace('</section></div></div>', extra + '</section></div></div>');
    }
    // Owner
    var fresh = pinListStaff();
    if (fresh.length && !UI.ownerPwForce) {
      var o = fresh[0];
      var left = o.pwHash ? ownerDaysLeft(o) : null;
      var cards = fresh.map(function (x) {
        return '<button class="li auth-who" data-act="staffPick" data-arg="' + x.id + '"><span class="auth-av" aria-hidden="true">' + esc(initials(x.name)) + '</span><span class="grow"><span class="t1">' + esc(x.name) + '</span><span class="t2">Owner · enter your PIN</span></span>' + ic('chevron', 20, 2.4) + '</button>';
      }).join('');
      return authShell('Owner sign-in', 'Enter your PIN', '<div class="auth-list">' + cards + '</div>' +
        (left != null ? '<p class="who-note">Email and password needed again in ' + plural(left, 'day', 'days') + '.</p>' : '<p class="who-note">Add an email and password in Staff → Details to keep the shop safe.</p>') +
        '<button type="button" class="link pw-switch" data-act="ownerPwNow">' + ic('lock', 18, 2.2) + 'Sign in with email and password</button>' + backToChoice());
    }
    if (!owners().some(function (x) { return x.pwHash; })) {
      // Older shop: no owner password exists yet, so the PIN list is the only way in.
      var keep = UI.signinWho; UI.signinWho = null; var h2 = signinPw(); UI.signinWho = keep; return h2;
    }
    return authShell('Owner sign-in', 'Email and password', ownerPwForm());
  };
  SUB.ownerSignIn = function (form) {
    var id = form.querySelector('#ow-id').value.trim(), pw = form.querySelector('#ow-pass').value;
    UI.owLastId = id;
    var say = function (t) { UI.pwMsg = t; var e = document.getElementById('pw-err'); if (e) e.textContent = t; };
    if (UI.pwWait && Date.now() < UI.pwWait) return say('Too many wrong tries. Wait ' + Math.ceil((UI.pwWait - Date.now()) / 1000) + ' seconds.');
    if (!id) return say('Type your email or mobile number.');
    if (!pw) return say('Type your password.');
    // A demo username here (owner report 27 Dec 2026): this device already holds a real shop, so a demo cannot open on it.
    if (/^demo\d{3,8}$/i.test(id.replace(/\s+/g, ''))) return say('That is a demo login. This phone has your shop, so open the demo on another phone, or in a private browser window at www.kirobill.com/app, and tap Sign in.');
    var em = id.toLowerCase(), mob = id.indexOf('@') < 0 ? normMobile(id) : '';
    var shopEmail = String(S.settings.shop.email || '').toLowerCase();
    var list = owners().filter(function (x) { return x.pwHash; });
    var who = list.filter(function (x) { return (x.email && x.email === em) || (mob && x.mobile === mob) || (!x.email && list.length === 1 && shopEmail && shopEmail === em); })[0];
    var btn = form.querySelector('[type=submit]'); if (btn) btn.disabled = true;
    passHash(who ? who.pwSalt : 'none', pw, who ? who.pwHash : undefined).then(function (h) {
      if (btn) btn.disabled = false;
      if (who && h === who.pwHash) {
        UI.pwTries = 0;
        if (!enterOutlet(who)) return say('You are not set up for ' + ((siOutlet() || {}).name || 'this outlet') + '.');
        markOwnerPw(who);
        UI.pwMsg = ''; UI.signinMode = null; UI.ownerPwForce = false;
        UI.user = { id: who.id, name: who.name, role: who.role };
        UI.screen = homeFor(); UI.scrollTop = true;
        persist([auditOp('Signed in', 'Owner, email and password (monthly check)')]);
        render();
        if (!who.hash) setTimeout(function () { openSheet('quickPin', { id: who.id }); }, 300);
        return;
      }
      UI.pwTries = (UI.pwTries || 0) + 1;
      var wrong = auditOp('Wrong password', 'Owner sign-in'); if (who) wrong.value.by = who.name;
      persist([wrong]);
      if (UI.pwTries >= 5) { UI.pwTries = 0; UI.pwWait = Date.now() + 30000; setTimeout(function () { if (UI.screen === 'signin') { UI.pwMsg = ''; render(); } }, 30500); say('Too many wrong tries. Wait 30 seconds.'); render(); return; }
      say('That email, mobile number or password is wrong.');
      var p = document.getElementById('ow-pass'); if (p) { p.value = ''; p.focus(); }
    }).catch(function (e) { if (btn) btn.disabled = false; say(e.message); });
  };
  // The PIN can never get an owner past the monthly check, whichever screen it is typed on.
  var staffPinBase = SUB.staffPin;
  SUB.staffPin = function (form) {
    var a = UI.sheet && UI.sheet.args, who = a && staffById(a.id);
    if (who && who.role === 'owner' && !ownerPwFresh(who)) {
      closeSheet(true); UI.signinWho = 'owner'; UI.ownerPwForce = true;
      UI.pwMsg = 'It has been 30 days. Sign in with your email and password.';
      persist([auditOp('PIN refused', who.name + ': monthly email and password sign-in due')]);
      render(); return;
    }
    return staffPinBase(form);
  };
  // A mobile + password sign-in by an owner also counts as the monthly check.
  var pwSignInBase = SUB.pwSignIn;
  SUB.pwSignIn = function (form) {
    var r = pwSignInBase(form);
    setTimeout(function () { var u = UI.user && staffById(UI.user.id); if (u && u.role === 'owner' && UI.screen !== 'signin') markOwnerPw(u); }, 900);
    return r;
  };
  // Sign-up: the first owner has just set a password, so the 30 days start now.
  var signOutTips = ACT.signOut;
  ACT.signOut = function (el) { UI.signinWho = null; UI.ownerPwForce = false; return signOutTips(el); };
