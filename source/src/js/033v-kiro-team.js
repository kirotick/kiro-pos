  // ---------- KIRO team sign-in inside the app (owner 20 Dec 2026, 11:15 pm) ----------
  // A small "KIRO team" button on the welcome and sign-in screens. Only KIRO's own team can use it:
  // email + password, then the authenticator-app code. The database (is_platform_admin_mfa) decides who gets in;
  // a shop owner or anyone else who signs in here is refused by the server, not just hidden by the app.
  // Passwords are never stored by KIRO; the team session is kept apart from the shop's own session.
  var KT = { sb: null, step: 'login', email: '', shops: null, q: '', err: '', busy: false, me: null, tab: 'shops', team: null };
  // Company logins (owner 21 Dec 2026): founders, the CEO, the CMO and other KIRO staff. The database (0011 + 0012)
  // decides what each role may do; the app only hides buttons a role can't use.
  var KT_ROLES = [['founder', 'Founder'], ['ceo', 'CEO'], ['cmo', 'CMO'], ['team', 'Other team member']];
  function ktRoleName(r) { var x = KT_ROLES.filter(function (k) { return k[0] === r; })[0]; return x ? x[1] : (r || '—'); }
  function ktCan(what) {
    var r = KT.me && KT.me.role;
    if (what === 'plan' || what === 'emails') return r === 'founder' || r === 'ceo';
    if (what === 'team') return r === 'founder' && !(KT.me && KT.me.legacy);
    return false;
  }
  function ktMissingFn(e) { return /Could not find the function|PGRST202|does not exist/i.test(String((e && (e.message || e.code)) || e || '')); }
  function ktClient() {
    if (KT.sb) return Promise.resolve(KT.sb);
    var cfg = (typeof PAYCLOUD !== 'undefined' && PAYCLOUD && PAYCLOUD.url) ? PAYCLOUD : CLOUD;
    if (!cfg || !cfg.url || !cfg.anonKey) return Promise.reject(new Error('The KIRO cloud is not set up in this copy of the app.'));
    return loadSupabase().then(function (lib) {
      KT.sb = lib.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kiro-team-auth' } });
      return KT.sb;
    });
  }
  function ktErr(e) {
    var m = String((e && (e.message || e.error_description)) || e || '');
    if (/not_allowed|42501|permission/i.test(m)) return 'This account is not on the KIRO team. Shop owners sign in on the normal sign-in screen.';
    if (/Invalid login credentials/i.test(m)) return 'Email or password is wrong.';
    if (/Invalid TOTP|invalid.*code|expired/i.test(m)) return 'That code is wrong or expired. Type the newest code from the app.';
    if (/fetch|network|load/i.test(m)) {
      // Inside a preview window (for example in the Claude app) the KIRO cloud is blocked; on the real website it works.
      var framed = false; try { framed = window.top !== window.self; } catch (x) { framed = true; }
      if (framed || /claude|usercontent/i.test(location.hostname)) return 'This preview window cannot reach the KIRO cloud. Sign in from the KIRO app on your website or the installed app.';
      return navigator.onLine === false ? 'No internet. Connect and try again.' : 'Could not reach the KIRO cloud. Check the internet and try again.';
    }
    return m || 'Something went wrong. Try again.';
  }
  function ktPlanName(c) { return { basic: 'Basic', standard: 'Basic', pro: 'Pro', growth: 'Pro', custom: 'Custom', starter: 'Basic' }[c] || (c ? String(c) : '—'); }
  function ktSet(p) { for (var k in p) KT[k] = p[k]; render(); }
  ACT.ktOpen = function () { KT.err = ''; go('kteam'); if (KT.step === 'shops') ktLoad(); };
  ACT.ktBack = function () { go(UI.user ? 'home' : (S.settings ? 'signin' : 'welcome')); };
  SCREENS.kteam = function () {
    setTop('surface');
    var body;
    if (KT.step === 'login') body =
      '<form class="form kt-card" data-submit="ktLogin" novalidate><p class="t2" style="margin:0">For KIRO staff only. Your account must be on the KIRO team and have two-step sign-in.</p>' +
      field('kt-email', 'Work email', '<input class="input" id="kt-email" type="email" autocomplete="username" value="' + esc(KT.email) + '">') +
      field('kt-pass', 'Password', '<input class="input" id="kt-pass" type="password" autocomplete="current-password">') +
      '<span class="err" id="kt-err" role="alert">' + esc(KT.err) + '</span><button class="btn btn-primary block" type="submit"' + (KT.busy ? ' disabled' : '') + '>' + (KT.busy ? 'Signing in…' : 'Next') + '</button></form>';
    else if (KT.step === 'mfa') body =
      '<form class="form kt-card" data-submit="ktCode" novalidate><p style="margin:0">Open your authenticator app and type the 6-digit code for KIRO.</p>' +
      field('kt-code', 'Code', '<input class="input" id="kt-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" pattern="[0-9]*">') +
      '<span class="err" id="kt-err" role="alert">' + esc(KT.err) + '</span><button class="btn btn-primary block" type="submit"' + (KT.busy ? ' disabled' : '') + '>' + (KT.busy ? 'Checking…' : 'Sign in') + '</button>' +
      '<button type="button" class="btn btn-outline block" data-act="ktSignOut">Use another account</button></form>';
    else if (KT.step === 'nomfa') body =
      '<div class="kt-card"><p style="margin:0"><b>Set up two-step sign-in once.</b> Install an authenticator app (Google Authenticator or Microsoft Authenticator) on your phone, then tap below.</p>' +
      '<span class="err" id="kt-err" role="alert">' + esc(KT.err) + '</span>' +
      '<button type="button" class="btn btn-primary block" data-act="ktEnroll"' + (KT.busy ? ' disabled' : '') + '>' + (KT.busy ? 'Please wait…' : 'Set up the authenticator app') + '</button>' +
      '<button type="button" class="btn btn-outline block" data-act="ktSignOut">Sign out</button></div>';
    else if (KT.step === 'enroll') body =
      '<form class="form kt-card" data-submit="ktCode" novalidate><p style="margin:0">In the authenticator app, tap <b>+</b> and scan this code. Or type the key under it.</p>' +
      (KT.qr ? '<img class="kt-qr" src="' + esc(KT.qr) + '" alt="QR code for the authenticator app">' : '') +
      (KT.secret ? '<p class="kt-secret">' + esc(KT.secret) + '</p>' : '') +
      field('kt-code', 'Type the 6-digit code it shows', '<input class="input" id="kt-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" pattern="[0-9]*">') +
      '<span class="err" id="kt-err" role="alert">' + esc(KT.err) + '</span><button class="btn btn-primary block" type="submit"' + (KT.busy ? ' disabled' : '') + '>' + (KT.busy ? 'Checking…' : 'Finish and sign in') + '</button>' +
      '<button type="button" class="btn btn-outline block" data-act="ktSignOut">Cancel</button></form>';
    else {
      var q = KT.q.toLowerCase(), list = (KT.shops || []).filter(function (s) { return !q || ((s.name || '') + ' ' + (s.owner_email || '') + ' ' + (s.plan_code || '')).toLowerCase().indexOf(q) >= 0; });
      var live = function (s) { return (s.status === 'active' || s.status === 'trial') && s.current_period_end && new Date(s.current_period_end) > new Date(); };
      var who = '<div class="kt-who"><span class="kt-av">' + esc(((KT.me && (KT.me.name || KT.me.email)) || KT.email || 'K').trim().charAt(0).toUpperCase()) + '</span><span class="kt-who-t"><b>' + esc((KT.me && (KT.me.name || KT.me.email)) || KT.email) + '</b><span>' + esc(ktRoleName(KT.me && KT.me.role)) + '</span></span><button type="button" class="kt-out" data-act="ktSignOut">Sign out</button></div>' +
        ktTabsHtml();
      if (KT.tab === 'team' && ktCan('team')) body = who + ktTeamHtml();
      else if (KT.tab === 'demos') body = who + ktDemosHtml();
      else body = who + '<div class="kt-sum"><span><b>' + (KT.shops ? KT.shops.length : '…') + '</b> shops</span><span><b>' + (KT.shops ? KT.shops.filter(live).length : '…') + '</b> active</span></div>' +
        '<label class="search kt-search">' + ic('search', 20, 1.9) + '<span class="sr">Search shops</span><input type="search" id="kt-q" data-in="ktQ" value="' + esc(KT.q) + '" placeholder="' + (ktCan('emails') ? 'Shop name, owner email or plan' : 'Shop name or plan') + '"></label>' +
        (KT.err ? '<p class="err" role="alert">' + esc(KT.err) + '</p>' : '') +
        (KT.shops == null ? '<p class="t2">Loading shops…</p>' : list.length ? '<div class="zs">' + list.map(function (s) {
          return '<button type="button" class="zs-row zs-btn" data-act="ktShop" data-arg="' + esc(s.company_id) + '"><span class="zs-tx"><span class="zs-t">' + esc(s.name || 'Shop') + '</span><span class="zs-s">' + esc(ktPlanName(s.plan_code)) + ' · ' + (live(s) ? 'active' : 'ended') + (s.current_period_end ? ' · till ' + esc(fmtDate(s.current_period_end)) : '') + ' · ' + (s.bills_count || 0) + ' bills</span></span><span class="kt-tag ' + (live(s) ? 'on' : 'off') + '">' + (live(s) ? 'Active' : 'Ended') + '</span><span class="zs-go" aria-hidden="true">' + ic('chevron', 18, 2) + '</span></button>';
        }).join('') + '</div>' : '<p class="t2">No shops match.</p>');
    }
    return '<div class="screen">' +
      '<div class="topbar"><button class="back" data-act="ktBack" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>KIRO team</h1></div>' +
      '<div class="content kt-wrap">' + body + '</div></div>';
  };
  INP.ktQ = function (el) { KT.q = el.value; var p = el.selectionStart; render(); var n = document.getElementById('kt-q'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (e) {} } };
  SUB.ktLogin = function (form) {
    var em = form.querySelector('#kt-email').value.trim().toLowerCase(), pw = form.querySelector('#kt-pass').value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { KT.err = 'Type your work email.'; return render(); }
    if (!pw) { KT.err = 'Type your password.'; return render(); }
    KT.email = em; ktSet({ busy: true, err: '' });
    ktClient().then(function (sb) { return sb.auth.signInWithPassword({ email: em, password: pw }); }).then(function (r) {
      if (r.error) throw r.error;
      return KT.sb.auth.mfa.listFactors();
    }).then(function (f) {
      var tot = ((f && f.data && (f.data.totp || f.data.all)) || []).filter(function (x) { return x.status === 'verified'; });
      KT.factor = tot[0] ? tot[0].id : null;
      ktSet({ busy: false, step: KT.factor ? 'mfa' : 'nomfa' });
    }).catch(function (e) { ktSet({ busy: false, err: ktErr(e) }); });
  };
  SUB.ktCode = function (form) {
    var code = form.querySelector('#kt-code').value.trim();
    if (!/^\d{6}$/.test(code)) { KT.err = 'Type the 6-digit code.'; return render(); }
    ktSet({ busy: true, err: '' });
    KT.sb.auth.mfa.challengeAndVerify({ factorId: KT.factor, code: code }).then(function (r) {
      if (r.error) throw r.error;
      return ktWho();
    }).then(function () {
      KT.step = 'shops'; KT.tab = 'shops'; KT.busy = false; KT.shops = null; KT.team = null; KT.qr = null; KT.secret = null; render(); ktLoad();
    }).catch(function (e) {
      var m = ktErr(e), out = /not on the KIRO team/.test(m);
      if (out && KT.sb) KT.sb.auth.signOut({ scope: 'local' }).catch(function () {});
      ktSet({ busy: false, step: out ? 'login' : KT.step, err: m });
    });
  };
  // Who is signed in, and their role. Before update 0011 is on the live database there are no roles: the only
  // KIRO admins are full admins, so the app treats them as the founder without the Team tab.
  function ktWho() {
    return KT.sb.rpc('admin_me').then(function (r) {
      if (r.error) { if (ktMissingFn(r.error)) { KT.me = { role: 'founder', name: '', email: KT.email, legacy: true }; return; } throw r.error; }
      KT.me = r.data || { role: 'team' };
    });
  }
  function ktLoad() {
    ktClient().then(function (sb) { return sb.rpc('admin_list_shops'); }).then(function (r) {
      if (r.error) throw r.error;
      ktSet({ shops: r.data || [], err: '' });
    }).catch(function (e) {
      var m = ktErr(e);
      if (/not on the KIRO team/.test(m)) { KT.sb.auth.signOut({ scope: 'local' }).catch(function () {}); return ktSet({ step: 'login', shops: null, err: m }); }
      ktSet({ shops: [], err: m });
    });
  }
  ACT.ktSignOut = function () {
    var done = function () { KT.step = 'login'; KT.shops = null; KT.me = null; KT.team = null; KT.tab = 'shops'; KT.factor = null; KT.qr = null; KT.secret = null; KT.err = ''; KT.q = ''; render(); };
    if (KT.sb) KT.sb.auth.signOut({ scope: 'local' }).then(done, done); else done();
  };
  // One shop: details and "change plan" (the database checks the role and writes the reason to the shop's log).
  ACT.ktShop = function (el) { openSheet('ktShop', { id: el.dataset.arg }); };
  SHEETS.ktShop = function (a) {
    var s = (KT.shops || []).filter(function (x) { return x.company_id === a.id; })[0];
    if (!s) return { title: 'Shop', body: '<p style="margin:0">This shop is not in the list any more.</p>' };
    var row = function (k, v) { return '<div class="zs-row"><span class="zs-tx"><span class="zs-s">' + k + '</span><span class="zs-t">' + v + '</span></span></div>'; };
    var end = s.current_period_end ? String(s.current_period_end).slice(0, 10) : '';
    var sel = function (id, opts, cur) { return '<select class="input" id="' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
    return { title: esc(s.name || 'Shop'), body: '<div class="form">' +
      '<div class="zs">' + row('Plan', esc(ktPlanName(s.plan_code)) + ' · ' + esc(s.status || '—')) + row('Ends', s.current_period_end ? esc(fmtDate(s.current_period_end)) : '—') +
        (ktCan('emails') ? row('Owner email', esc(s.owner_email || '—')) : '') + row('Staff', String(s.staff_count || 0)) + row('Bills saved', String(s.bills_count || 0)) +
        row('Last sync', s.last_sync ? esc(fmtDate(s.last_sync) + ' ' + fmtTime(s.last_sync)) : 'Never') + row('Country', esc(s.country_code || '—')) + '</div>' +
      (ktCan('plan') ? '<form class="form" data-submit="ktPlan" data-id="' + esc(s.company_id) + '" novalidate><h3 class="km-h" style="margin:6px 0 0">Change plan</h3>' +
        '<div class="row2">' + field('kt-plan', 'Plan', sel('kt-plan', [['basic', 'Basic'], ['pro', 'Pro'], ['custom', 'Custom']], s.plan_code === 'standard' ? 'basic' : (s.plan_code || 'basic'))) +
        field('kt-status', 'Status', sel('kt-status', [['trial', 'Trial'], ['active', 'Active'], ['paused', 'Paused'], ['cancelled', 'Cancelled'], ['expired', 'Expired']], s.status || 'active')) + '</div>' +
        '<div class="row2">' + field('kt-end', 'Ends on', '<input class="input" id="kt-end" type="date" value="' + esc(end) + '">') + field('kt-outlets', 'Outlets', '<input class="input" id="kt-outlets" inputmode="numeric" maxlength="3" value="' + (s.outlets || 1) + '">') + '</div>' +
        field('kt-reason', 'Reason (goes in the shop’s log)', '<input class="input" id="kt-reason" maxlength="200" autocomplete="off" placeholder="For example: paid by UPI, ref 4321">') +
        '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save plan</button></form>' : '<p class="t2" style="margin:0">Only the founder or the CEO can change a plan.</p>') + '</div>' };
  };
  SUB.ktPlan = function (form) {
    var g = function (id) { return form.querySelector('#' + id).value.trim(); };
    var plan = g('kt-plan'), st = g('kt-status'), end = g('kt-end'), out = parseInt(g('kt-outlets'), 10), why = g('kt-reason');
    if (!end) return sheetErr('Pick the end date.');
    if (!(out >= 1 && out <= 500)) return sheetErr('Outlets must be 1 to 500.');
    if (plan !== 'custom' && out !== 1) return sheetErr('Basic and Pro have one outlet. Use Custom for more.');
    if (why.length < 3) return sheetErr('Give a reason. It goes in the shop’s log.');
    var args; ktClient().then(function (sb) { return sb.rpc('admin_set_plan_logged', args = { p_company: form.dataset.id, p_plan_code: plan, p_status: st, p_period_end: new Date(end + 'T23:59:59+05:30').toISOString(), p_outlets: out, p_reason: why }).then(function (r) { return r.error && ktMissingFn(r.error) ? sb.rpc('admin_set_plan', args) : r; }); })
      .then(function (r) { if (r.error) throw r.error; closeSheet(true); toast('Plan saved.'); KT.shops = null; render(); ktLoad(); })
      .catch(function (e) { sheetErr(ktErr(e)); });
  };
  // The entry button: top right of the welcome and sign-in screens only (not inside a shop's working screens).
  ['welcome', 'signin'].forEach(function (k) {
    var base = SCREENS[k]; if (!base) return;
    SCREENS[k] = function () { return '<button type="button" class="kt-entry" data-act="ktOpen" aria-label="KIRO team sign-in">' + ic('lock', 15, 2.4) + '<span>KIRO team</span></button>' + base.apply(this, arguments); };
  });
  // First-time setup of the authenticator app (Supabase TOTP). The key is shown only on this screen and is not saved by KIRO.
  ACT.ktEnroll = function () {
    if (!KT.sb) return;
    ktSet({ busy: true, err: '' });
    KT.sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'KIRO team ' + new Date().toISOString().slice(0, 10) }).then(function (r) {
      if (r.error) throw r.error;
      KT.factor = r.data.id; KT.qr = r.data.totp && r.data.totp.qr_code; KT.secret = r.data.totp && r.data.totp.secret;
      ktSet({ busy: false, step: 'enroll' });
    }).catch(function (e) { ktSet({ busy: false, err: ktErr(e) }); });
  };

  // ---------- Team tab (founder only): company logins for the founders, the CEO, the CMO and other staff ----------
  function ktTeamHtml() {
    var list = KT.team;
    var sel = '<select class="input" id="kt-trole"><option value="">Choose a role</option>' + KT_ROLES.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join('') + '</select>';
    return (KT.err ? '<p class="err" role="alert">' + esc(KT.err) + '</p>' : '') +
      (list == null ? '<p class="t2">Loading the team…</p>' : '<div class="zs">' + list.map(function (m) {
        var me = KT.me && m.email && KT.me.email && m.email.toLowerCase() === String(KT.me.email).toLowerCase();
        return '<button type="button" class="zs-row zs-btn" data-act="ktMember" data-arg="' + esc(m.user_id) + '"><span class="zs-tx"><span class="zs-t">' + esc(m.name || m.username || m.email) + (me ? ' (you)' : '') + '</span><span class="zs-s">' +
          esc(ktRoleName(m.role)) + ' · ' + esc(m.username ? 'username ' + m.username : (m.email || '')) + ' · ' + (m.last_sign_in_at ? 'last sign-in ' + esc(fmtDate(m.last_sign_in_at)) : 'never signed in') + '</span></span><span class="zs-go">' + ic('chevron', 18, 2.2) + '</span></button>';
      }).join('') + '</div>') +
      '<form class="form kt-card kt-add" data-submit="ktMakeLogin" novalidate><h3 class="km-h" style="margin:0">Make a team login</h3>' +
      '<p class="t2" style="margin:0">KIRO makes a password and shows it once. They sign in at www.kirobill.com/admin/, choose their own password, then set up the authenticator app.</p>' +
      field('kt-tuser', 'Username', '<input class="input" id="kt-tuser" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="like ravi.sales">') +
      field('kt-tname', 'Name', '<input class="input" id="kt-tname" maxlength="60" autocomplete="off">') +
      field('kt-trole', 'Role', sel) +
      '<p class="t2 kt-rolehelp" style="margin:0">Founder: everything, including this Team list. CEO: everything except Team. CMO and Other team member: shops and growth numbers only, no money, no owners\u2019 emails, no plan changes.</p>' +
      '<span class="err" id="kt-terr" role="alert"></span><button class="btn btn-primary block" type="submit"' + (KT.busy ? ' disabled' : '') + '>' + (KT.busy ? 'Making…' : 'Make login') + '</button></form>';
  }
  function ktTabsHtml() {
    var tab = function (k, t) { return '<button type="button" role="tab" aria-selected="' + (KT.tab === k) + '" class="' + (KT.tab === k ? 'on' : '') + '" data-act="ktTab" data-arg="' + k + '">' + t + '</button>'; };
    return '<div class="kt-tabs" role="tablist">' + tab('shops', 'Shops') + tab('demos', 'Demos') + (ktCan('team') ? tab('team', 'Team') : '') + '</div>';
  }
  // ---------- hand-out logins from the app (owner 28 Dec 2026): the same server function as the portal ("team") ----------
  function ktFn(body) {
    return ktClient().then(function (sb) { return sb.functions.invoke('team', { body: body }); }).then(function (r) {
      if (!r.error) return r.data;
      var ctx = r.error.context;
      return (ctx && ctx.json ? ctx.json().catch(function () { return {}; }) : Promise.resolve({})).then(function (j) { throw new Error((j && j.error) || 'Could not reach the server. Try again.'); });
    });
  }
  var KT_DEMO_HOW = 'Open www.kirobill.com/app on a phone, tablet or computer that does not have a KIRO shop (or in a private browser window), tap Sign in, then type this username and password. It is a practice shop: no real money.';
  var KT_TEAM_HOW = 'Sign in at www.kirobill.com/admin/ with this username and password. You will choose your own password, then set up the authenticator app.';
  function ktShowPw(title, user, pass, how) { openSheet('ktPw', { title: title, user: user, pass: pass, how: how }); }
  SHEETS.ktPw = function (a) {
    var msg = a.title + '\nUsername: ' + a.user + '\nPassword: ' + a.pass + '\n' + a.how;
    return { title: esc(a.title), body: '<div class="form"><p style="margin:0">Shown only now. Send it to them privately.</p>' +
      '<dl class="sl-show"><dt>Username</dt><dd>' + esc(a.user) + '</dd><dt>Password</dt><dd class="sl-code" style="font-size:22px">' + esc(a.pass) + '</dd></dl>' +
      '<p class="t2" style="margin:0">' + esc(a.how) + '</p>' +
      '<a class="btn block" href="https://wa.me/?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener">' + ic('send', 18, 2.2) + ' Send on WhatsApp</a>' +
      '<button type="button" class="btn block" data-act="ktPwCopy">Copy</button><button type="button" class="btn btn-primary block" data-act="closeSheet">Done</button></div>' };
  };
  ACT.ktPwCopy = function () {
    var a = UI.sheet && UI.sheet.args; if (!a || !navigator.clipboard) return toast('Copy is not available here. Write them down.');
    navigator.clipboard.writeText(a.title + '\nUsername: ' + a.user + '\nPassword: ' + a.pass + '\n' + a.how).then(function () { toast('Copied.'); }, function () { toast('Could not copy. Write them down.'); });
  };
  SUB.ktMakeLogin = function (form) {
    var u = form.querySelector('#kt-tuser').value.trim().toLowerCase(), name = form.querySelector('#kt-tname').value.trim(), role = form.querySelector('#kt-trole').value;
    var bad = function (t) { var x = form.querySelector('#kt-terr'); if (x) x.textContent = t; };
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(u)) return bad('Username: 3 to 30 small letters or numbers (dot, dash and underscore allowed).');
    if (!name) return bad('Type their name.');
    if (!role) return bad('Choose a role.');
    bad(''); if (KT.busy) return; KT.busy = true; render();
    ktFn({ action: 'team_login', username: u, name: name, role: role }).then(function (d) {
      KT.busy = false; KT.team = null; render(); ktTeamLoad();
      ktShowPw(name + ' (' + ktRoleName(role) + ')', d.username, d.password, KT_TEAM_HOW);
    }).catch(function (e) { KT.busy = false; render(); var x = document.getElementById('kt-terr'); if (x) x.textContent = e.message; });
  };
  ACT.ktTeamReset = function (el) {
    var id = el.dataset.arg, m = (KT.team || []).filter(function (x) { return x.user_id === id; })[0]; if (!m) return;
    openSheet('confirm', { title: 'New password for ' + (m.name || m.username) + '?', text: 'Their old password stops working at once.', button: 'Make new password', onYes: function () {
      ktFn({ action: 'team_reset', user_id: id }).then(function (d) { ktShowPw('New password for ' + (m.name || d.username), d.username, d.password, KT_TEAM_HOW); })
        .catch(function (e) { toast(e.message); });
    } });
  };
  // ---------- Demos tab ----------
  var KT_TYPES = [['restaurant', 'Restaurant'], ['cafe', 'Caf\u00e9'], ['qsr', 'Quick service'], ['bakery', 'Bakery'], ['bar', 'Bar'], ['cloud_kitchen', 'Cloud kitchen'], ['food_truck', 'Food truck'], ['other', 'Other']];
  function ktDemosHtml() {
    if (KT.demos == null && !KT.demoLoading) setTimeout(ktDemosLoad, 0);
    var list = KT.demos;
    var sel = function (id, opts, on) { return '<select class="input" id="' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(o[0]) === String(on) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
    return (KT.err ? '<p class="err" role="alert">' + esc(KT.err) + '</p>' : '') +
      '<form class="form kt-card kt-add" data-submit="ktMakeDemo" novalidate><h3 class="km-h" style="margin:0">Make a demo login</h3>' +
      '<p class="t2" style="margin:0">A practice shop with a sample menu. No real money. It ends by itself.</p>' +
      field('kt-dshop', 'Shop name (optional)', '<input class="input" id="kt-dshop" maxlength="80" autocomplete="off">') +
      field('kt-dtype', 'Type of business', sel('kt-dtype', KT_TYPES, 'restaurant')) +
      field('kt-ddays', 'How long', sel('kt-ddays', [[1, '1 day'], [3, '3 days'], [7, '7 days'], [14, '14 days']], 7)) +
      field('kt-dnote', 'For whom (optional)', '<input class="input" id="kt-dnote" maxlength="200" autocomplete="off">') +
      '<span class="err" id="kt-derr" role="alert"></span><button class="btn btn-primary block" type="submit"' + (KT.busy ? ' disabled' : '') + '>' + (KT.busy ? 'Making…' : 'Make demo login') + '</button></form>' +
      '<h3 class="km-h">Demos</h3>' +
      (list == null ? '<p class="t2">Loading demos…</p>' : list.length ? '<div class="zs">' + list.map(function (x) {
        return '<button type="button" class="zs-row zs-btn" data-act="ktDemo" data-arg="' + esc(x.company_id) + '"><span class="zs-tx"><span class="zs-t">' + esc(x.username) + '</span><span class="zs-s">' +
          esc([x.shop_name, x.note].filter(Boolean).join(' \u00b7 ')) + (x.ended ? ' \u00b7 ended' : ' \u00b7 till ' + esc(fmtDate(x.expires_at))) + ' \u00b7 ' + (x.last_seen_at ? 'used ' + esc(fmtDate(x.last_seen_at)) : 'not used yet') + '</span></span>' +
          '<span class="kt-pill ' + (x.ended ? 'off' : 'on') + '">' + (x.ended ? 'Ended' : 'Live') + '</span><span class="zs-go">' + ic('chevron', 18, 2) + '</span></button>';
      }).join('') + '</div>' : '<p class="t2">No demos yet.</p>');
  }
  function ktDemosLoad() {
    KT.demoLoading = true;
    ktClient().then(function (sb) { return sb.rpc('admin_demos'); }).then(function (r) {
      if (r.error) throw r.error; KT.demoLoading = false; ktSet({ demos: r.data || [] });
    }).catch(function (e) { KT.demoLoading = false; ktSet({ demos: [], err: ktErr(e) }); });
  }
  SUB.ktMakeDemo = function (form) {
    if (KT.busy) return;
    var body = { action: 'demo_create', shop: form.querySelector('#kt-dshop').value.trim(), country: 'IN', type: form.querySelector('#kt-dtype').value,
      days: +form.querySelector('#kt-ddays').value, note: form.querySelector('#kt-dnote').value.trim() };
    KT.busy = true; render();
    ktFn(body).then(function (d) {
      KT.busy = false; KT.demos = null; render(); ktDemosLoad();
      ktShowPw('KIRO demo, until ' + fmtDate(d.expires_at), d.username, d.password, KT_DEMO_HOW);
    }).catch(function (e) { KT.busy = false; render(); var x = document.getElementById('kt-derr'); if (x) x.textContent = e.message; });
  };
  ACT.ktDemo = function (el) { openSheet('ktDemo', { id: el.dataset.arg }); };
  SHEETS.ktDemo = function (a) {
    var x = (KT.demos || []).filter(function (d) { return d.company_id === a.id; })[0];
    if (!x) return { title: 'Demo', body: '<p style="margin:0">This demo is gone.</p>' };
    return { title: esc(x.username), body: '<div class="form"><p style="margin:0">' + esc(x.shop_name || '') + (x.shop_no ? ' \u00b7 ' + esc(x.shop_no) : '') + '</p>' +
      (x.note ? '<p class="t2" style="margin:0">' + esc(x.note) + '</p>' : '') +
      '<p class="t2" style="margin:0">' + (x.ended ? 'Ended.' : 'Works till ' + esc(fmtDate(x.expires_at)) + '.') + ' ' + (x.last_seen_at ? 'Last used ' + esc(fmtDate(x.last_seen_at)) + '.' : 'Not used yet.') + '</p>' +
      (x.ended ? '' : '<button type="button" class="btn btn-primary block" data-act="ktDemoReset" data-arg="' + esc(x.company_id) + '">New password</button>' +
        '<button type="button" class="btn btn-danger-outline block" data-act="ktDemoEnd" data-arg="' + esc(x.company_id) + '">End now</button>') + '</div>' };
  };
  ACT.ktDemoReset = function (el) {
    var id = el.dataset.arg; closeSheet(true);
    ktFn({ action: 'demo_reset', company_id: id }).then(function (d) { ktShowPw('KIRO demo, new password', d.username, d.password, KT_DEMO_HOW); }).catch(function (e) { toast(e.message); });
  };
  ACT.ktDemoEnd = function (el) {
    var id = el.dataset.arg, x = (KT.demos || []).filter(function (d) { return d.company_id === id; })[0] || {};
    openSheet('confirm', { title: 'End the demo ' + (x.username || '') + ' now?', text: 'It stops working at once.', button: 'End now', danger: true, onYes: function () {
      ktClient().then(function (sb) { return sb.rpc('admin_end_demo', { p_company: id }); }).then(function (r) {
        if (r.error) throw r.error; toast('Demo ' + (x.username || '') + ' ended.'); KT.demos = null; render(); ktDemosLoad();
      }).catch(function (e) { toast(ktErr(e)); });
    } });
  };
  function ktTeamLoad() {
    ktClient().then(function (sb) { return sb.rpc('admin_team'); }).then(function (r) {
      if (r.error) throw r.error; ktSet({ team: r.data || [], err: '' });
    }).catch(function (e) { ktSet({ team: [], err: ktErr(e) }); });
  }
  ACT.ktTab = function (el) { KT.tab = el.dataset.arg; KT.err = ''; render(); if (KT.tab === 'team' && KT.team == null) ktTeamLoad(); if (KT.tab === 'demos' && KT.demos == null && !KT.demoLoading) ktDemosLoad(); };
  function ktTeamErr(e) {
    var m = String((e && e.message) || e || '');
    if (/not_found/.test(m)) return 'No KIRO login with this email yet. Ask them to create their login first.';
    if (/runs a shop/.test(m)) return 'This email runs a shop. Use a separate email for the KIRO team.';
    if (/at least one founder/.test(m)) return 'KIRO must keep at least one founder.';
    if (/remove yourself/.test(m)) return 'You can’t remove yourself.';
    if (/role must be/.test(m)) return 'This role needs database update 0012. Until then: Founder, CEO or CMO.';
    return ktErr(e);
  }
  SUB.ktAddMember = function (form) {
    var name = form.querySelector('#kt-tname').value.trim(), em = form.querySelector('#kt-temail').value.trim().toLowerCase(), role = form.querySelector('#kt-trole').value;
    var bad = function (t) { var x = form.querySelector('#kt-terr'); if (x) x.textContent = t; };
    if (!name) return bad('Type their name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return bad('Type their work email.');
    if (!role) return bad('Choose a role.');
    bad('');
    ktClient().then(function (sb) { return sb.rpc('admin_set_team', { p_email: em, p_role: role, p_name: name }); }).then(function (r) {
      if (r.error) throw r.error; toast(name + ' added as ' + ktRoleName(role) + '.'); KT.team = null; render(); ktTeamLoad();
    }).catch(function (e) { bad(ktTeamErr(e)); });
  };
  ACT.ktMember = function (el) { openSheet('ktMember', { id: el.dataset.arg }); };
  SHEETS.ktMember = function (a) {
    var m = (KT.team || []).filter(function (x) { return x.user_id === a.id; })[0];
    if (!m) return { title: 'Team', body: '<p style="margin:0">This person is not in the team any more.</p>' };
    return { title: esc(m.name || m.username || m.email), body: '<form class="form" data-submit="ktRole" data-email="' + esc(m.email) + '" data-name="' + esc(m.name || '') + '" novalidate>' +
      (m.username ? '' : '<p class="t2" style="margin:0">' + esc(m.email) + '</p>') +
      field('kt-mrole', 'Role', '<select class="input" id="kt-mrole">' + KT_ROLES.map(function (r) { return '<option value="' + r[0] + '"' + (r[0] === m.role ? ' selected' : '') + '>' + r[1] + '</option>'; }).join('') + '</select>') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save role</button>' +
      (m.username ? '<p class="t2" style="margin:0">Username: <b>' + esc(m.username) + '</b></p><button type="button" class="btn btn-outline block" data-act="ktTeamReset" data-arg="' + esc(m.user_id) + '">New password</button>' : '') +
      '<button type="button" class="btn btn-danger-outline block kt-remove" data-act="ktRemove" data-arg="' + esc(m.user_id) + '">Remove from the team</button></form>' };
  };
  SUB.ktRole = function (form) {
    var role = form.querySelector('#kt-mrole').value;
    ktClient().then(function (sb) { return sb.rpc('admin_set_team', { p_email: form.dataset.email, p_role: role, p_name: form.dataset.name || form.dataset.email.split('@')[0] }); }).then(function (r) {
      if (r.error) throw r.error; closeSheet(true); toast('Role saved.'); KT.team = null; render(); ktTeamLoad();
    }).catch(function (e) { sheetErr(ktTeamErr(e)); });
  };
  ACT.ktRemove = function (el) {
    var id = el.dataset.arg, m = (KT.team || []).filter(function (x) { return x.user_id === id; })[0] || {};
    openSheet('confirm', { title: 'Remove ' + (m.name || m.email || 'this person') + '?', text: 'They are signed out at once and can no longer open KIRO team. Their login stays, so you can add them again later.', button: 'Remove', danger: true, onYes: function () {
      ktClient().then(function (sb) { return sb.rpc('admin_remove_team', { p_user: id }); }).then(function (r) {
        if (r.error) throw r.error; toast('Removed from the team.'); KT.team = null; render(); ktTeamLoad();
      }).catch(function (e) { KT.err = ktTeamErr(e); render(); });
    } });
  };

  // ---------- New team member: create your own login (email + password). Being on the team is still the founder's choice. ----------
  var ktBaseScreen = SCREENS.kteam;
  SCREENS.kteam = function () {
    var html = ktBaseScreen.apply(this, arguments);
    if (KT.step === 'login') html = html.replace('</form>', '<button type="button" class="kt-join-link" data-act="ktJoin">New to the KIRO team? Create your login</button></form>');
    if (KT.step === 'join' || KT.step === 'joined') {
      var body = KT.step === 'joined'
        ? '<div class="kt-card"><p style="margin:0"><b>Your login is made.</b> If an email arrives, open it and confirm. Then ask the founder to add you in KIRO team → Team. After that, sign in here.</p><button type="button" class="btn btn-primary block" data-act="ktToLogin">Go to sign in</button></div>'
        : '<form class="form kt-card" data-submit="ktJoinSave" novalidate><p class="t2" style="margin:0">For KIRO staff. Use your work email, not an email that runs a shop.</p>' +
          field('kt-jemail', 'Work email', '<input class="input" id="kt-jemail" type="email" autocomplete="username" value="' + esc(KT.email) + '">') +
          field('kt-jpass', 'New password (10 or more letters and numbers)', '<input class="input" id="kt-jpass" type="password" autocomplete="new-password">') +
          field('kt-jpass2', 'Type it again', '<input class="input" id="kt-jpass2" type="password" autocomplete="new-password">') +
          '<span class="err" id="kt-err" role="alert">' + esc(KT.err) + '</span><button class="btn btn-primary block" type="submit"' + (KT.busy ? ' disabled' : '') + '>' + (KT.busy ? 'Please wait…' : 'Create my login') + '</button>' +
          '<button type="button" class="btn btn-outline block" data-act="ktToLogin">I already have a login</button></form>';
      html = html.replace(/<div class="content kt-wrap">[\s\S]*<\/div><\/div>$/, '<div class="content kt-wrap">' + body + '</div></div>');
    }
    return html;
  };
  ACT.ktJoin = function () { ktSet({ step: 'join', err: '' }); };
  ACT.ktToLogin = function () { ktSet({ step: 'login', err: '' }); };
  SUB.ktJoinSave = function (form) {
    var em = form.querySelector('#kt-jemail').value.trim().toLowerCase(), p1 = form.querySelector('#kt-jpass').value, p2 = form.querySelector('#kt-jpass2').value;
    // Show mistakes in place, so what they typed stays in the boxes.
    var bad = function (t) { var x = form.querySelector('#kt-err'); if (x) x.textContent = t; };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return bad('Type your work email.');
    if (p1.length < 10 || !/[a-z]/i.test(p1) || !/\d/.test(p1)) return bad('Password: 10 or more characters, with letters and numbers.');
    if (p1 !== p2) return bad('The two passwords are not the same.');
    KT.email = em; ktSet({ busy: true, err: '' });
    ktClient().then(function (sb) { return sb.auth.signUp({ email: em, password: p1 }); }).then(function (r) {
      if (r.error) throw r.error;
      if (KT.sb) KT.sb.auth.signOut({ scope: 'local' }).catch(function () {});   // a new login is not on the team yet: don't keep it signed in
      ktSet({ busy: false, step: 'joined' });
    }).catch(function (e) {
      var m = String((e && e.message) || e || '');
      ktSet({ busy: false, err: /registered|already/i.test(m) ? 'This email already has a login. Go to sign in.' : /signups? not allowed|disabled/i.test(m) ? 'New logins are switched off in KIRO’s settings. Ask the founder to create your login.' : ktErr(e) });
    });
  };
