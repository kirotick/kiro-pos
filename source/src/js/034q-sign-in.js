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
  function siFail(m) { SI.busy = false; SI.msg = m; render(); }
  function siNet(e) { return /fetch|network|load/i.test(String(e && e.message || e)) ? 'No internet. Connect and try again.' : null; }

  var welcomeSi = SCREENS.welcome;
  SCREENS.welcome = function () {
    var h = welcomeSi();
    if (UI.screen !== 'welcome') return h;
    var a = h.indexOf('<section class="auth-form wc-form">'); if (a < 0) return h;
    var b = h.indexOf('</section>', a); if (b < 0) return h;
    return h.slice(0, a) + siCard() + h.slice(b + 10);
  };
  function siEye(id) {
    return '<span class="pw-wrap"><input class="input" id="' + id + '" type="password" autocomplete="current-password" maxlength="64" autocapitalize="off" spellcheck="false">' +
      '<button type="button" class="pw-eye" data-act="pwEye" data-arg="' + id + '" aria-label="Show password" aria-pressed="false">' + ic('eye', 20, 2) + '</button></span>';
  }
  function siCard() {
    var err = '<span class="err" id="si-err" role="alert">' + esc(SI.msg) + '</span>', note = SI.note ? '<p class="t2 si-note" role="status">' + esc(SI.note) + '</p>' : '';
    var body;
    if (SI.step === 'forgot') {
      body = '<div class="auth-head"><h1 tabindex="-1">Forgot password</h1><p class="t2">Owners: type your email. We send an 8-digit code to it.</p></div>' +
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
    } else {
      body = '<div class="auth-head"><h1 tabindex="-1">Sign in</h1><p class="t2">Staff: your username and passcode. Owners: your email and password.</p></div>' +
        '<form class="form" data-submit="siLogin" novalidate>' +
        field('si-who', 'Username or email', '<input class="input" id="si-who" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="120" placeholder="ravi12 or you@shop.com" value="' + esc(SI.who) + '">') +
        field('si-pass', 'Password or passcode', siEye('si-pass')) +
        err + note + '<button class="btn btn-primary block" type="submit"' + (SI.busy ? ' disabled' : '') + '>' + (SI.busy ? 'Signing in…' : 'Sign in') + '</button>' +
        '<button type="button" class="link si-forgot" data-act="siForgotOpen">Forgot password?</button></form>' +
        '<p class="si-new">New shop? <a href="' + SI_PLANS + '" target="_blank" rel="noopener">See plans</a></p>';
    }
    return '<section class="auth-form wc-form si-card">' + body + '</section>';
  }
  ACT.siForgotOpen = function () {
    var w = document.getElementById('si-who'); if (w) SI.who = w.value.trim();   // what is typed now, not only what was sent
    SI.step = 'forgot'; SI.msg = ''; SI.note = ''; if (/@/.test(SI.who)) SI.email = SI.who.toLowerCase(); render(); var e = document.getElementById('si-email'); if (e) e.focus(); };
  ACT.siBack = function () { SI.step = 'form'; SI.msg = ''; SI.note = ''; render(); };

  // ---------- sign in ----------
  SUB.siLogin = function (form) {
    if (SI.busy) return;
    SI.who = form.querySelector('#si-who').value.trim();
    var who = SI.who.toLowerCase(), pw = form.querySelector('#si-pass').value;
    SI.note = '';
    if (!who) return siFail('Type your username or email.');
    if (!pw) return siFail('Type your password or passcode.');
    if (/@/.test(who)) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(who)) return siFail('Type a valid email, like you@shop.com.');
      return siOwner(who, pw);
    }
    if (typeof demoUser === 'function' && demoUser(who)) return siDemo(demoUser(who), pw.trim().toUpperCase());
    if (!SI_USER.test(who.replace(/\s+/g, ''))) return siFail('A username looks like ravi12. Owners: type your email.');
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
      if (!d || !d.company || !d.company.id) { client.auth.signOut(); throw new Error('This login has no shop yet. Tap See plans to start one, or ask the KIRO team.'); }
      return siOpenShop(client, { company_id: d.company.id, shop_no: d.company.shop_no, role: d.role || 'owner', name: '', staff_id: null });
    });
  }
  function siDemo(user, pw) {
    SI.busy = true; SI.msg = ''; render();
    var client, st;
    ownClient().then(function (c) { client = c; return c.auth.signInWithPassword({ email: user + '@demo.kirobill.com', password: pw }); }).then(function (r) {
      if (r.error) throw new Error(siNet(r.error) || 'The demo username or password is wrong.');
      return client.rpc('my_login_status');
    }).then(function (r) {
      st = (r && r.data) || {};
      if (st.kind !== 'demo') { client.auth.signOut(); throw new Error('This is not a demo login.'); }
      if (st.ended) { client.auth.signOut(); throw new Error('This demo has ended. Ask the KIRO team for a new one.'); }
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
      client.auth.signOut();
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
        client.auth.signOut();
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
        .replace('<p class="t2">Staff: your username and passcode. Owners: your email and password.</p>',
          '<p class="t2">' + esc(S.settings.shop.name) + '. Staff: your username and passcode. Owners: your email and password.</p>');
      return '<div class="screen auth-screen auth-mos">' + banner() + kiroMosaic(144) + '<div class="auth">' + card + '</div></div>';
    }
    var h = signinLocal();
    var link = '<button type="button" class="link si-online" data-act="siOnline">' + ic('lock', 18, 2.2) + 'Sign in with username or email</button>';
    var i = h.lastIndexOf('</section>');
    return i < 0 ? h : h.slice(0, i) + link + h.slice(i);
  };
  ACT.siOnline = function () { UI.siOnline = true; SI.step = 'form'; SI.msg = ''; SI.note = ''; render(); var e = document.getElementById('si-who'); if (e) e.focus(); };
  ACT.siLocal = function () { UI.siOnline = false; SI.msg = ''; render(); };
  window.__kiroSignIn = { si: SI, sl: SL, freeSeries: siFreeSeries, openShop: siOpenShop };
