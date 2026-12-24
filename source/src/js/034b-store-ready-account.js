  // ---------- App Store and Google Play readiness (owner request 24 Dec 2026) ----------
  // 1. Privacy policy inside the app (Apple 5.1.1(i)).
  // 2. Delete account inside the app (Apple 5.1.1(v), Google Play account deletion). Uses request_account_deletion
  //    (kiro-database 0016): an owner's shop is deleted on the server within 30 days; a team member's sign-in at once.
  // 3. Store apps (STORE_APP, 001): no plan prices, no buttons or links to buy or renew outside the store.
  // 4. Review shop (review codes, 0016): reviewers skip the shop setup questions so every screen is reachable.
  var PRIVACY_URL = 'https://www.kirobill.com/privacy.html';
  var DELETE_URL = 'https://www.kirobill.com/delete-account.html';

  ACT.privacyOpen = function () { window.open(PRIVACY_URL, '_blank', 'noopener'); };

  // ----- Delete account -----
  function ownerHere() { return !S.settings || isOwner(); }
  function linkNow() { return typeof kiroLink === 'function' ? kiroLink() : null; }
  ACT.deleteAccount = function () {
    var open = function () { openSheet('deleteAccount', {}); };
    if (ownerHere() && S.settings && S.settings.pin && S.settings.pin.hash) askPin('Deleting the account').then(function (ok) { if (ok) open(); });
    else open();
  };
  function daState() { return UI.sheet && UI.sheet.name === 'deleteAccount' ? UI.sheet.state : null; }
  SHEETS.deleteAccount = function (a, st) {
    var l = linkNow(), b = '<div class="form">';
    if (ownerHere()) {
      b += '<form class="form" data-submit="deleteAccount" novalidate>' +
        '<p class="t1" style="margin:0">This deletes your KIRO account</p>' +
        '<ul class="da-list"><li><b>On this device, now:</b> every bill, the menu, staff, settings and your sign-in.</li>' +
        (l ? '<li><b>On KIRO’s server, within 30 days:</b> your shop ' + esc(l.shopNo || '') + ', its team and sign-ins, plan and online payment records.</li>' : '') +
        '<li>Records the law makes us keep (such as tax and payment records) are kept only as long as required.</li></ul>' +
        '<p class="t2" style="margin:0">It can’t be undone. Download a backup first if you need your bills.</p>' +
        '<button type="button" class="btn btn-soft block" data-act="backup">' + ic('download', 20) + 'Download a backup first</button>' +
        field('da-word', 'Type DELETE to confirm', '<input class="input" id="da-word" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false">') +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span>' +
        '<button class="btn btn-danger block" type="submit"' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? 'Deleting…' : 'Delete my account') + '</button></form>';
    } else if (l && l.role !== 'owner') {
      b += '<p class="t1" style="margin:0">Delete your KIRO sign-in on this device</p>' +
        '<p class="t2" style="margin:0">Your sign-in is deleted at once and this device leaves the shop’s KIRO account. The shop’s bills stay with the shop.</p>' +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span>' +
        '<button class="btn btn-danger block" data-act="daStaff"' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? 'Deleting…' : 'Delete my sign-in') + '</button>';
    } else {
      b += '<p class="t1" style="margin:0">Your account belongs to the shop</p>' +
        '<p class="t2" style="margin:0">Ask the owner to remove you in Settings → Staff. Or ask KIRO to delete your data:</p>' +
        '<a class="btn btn-soft block" href="' + DELETE_URL + '" target="_blank" rel="noopener">' + ic('link', 18, 2) + 'Delete account page</a>';
    }
    return { title: 'Delete account', body: b + '</div>', noOk: true, autofocus: ownerHere() };
  };
  // Ask KIRO's server first (if this shop is linked); only then delete on the device, so a failed request loses nothing.
  function serverDelete() {
    var l = linkNow(), c0 = olpCfg && olpCfg();
    if (!l && !(c0 && c0.companyId) && !UI.cloud) return Promise.resolve(null);
    return payClient().then(function (c) {
      return c.auth.getSession().then(function (r) {
        if (!(r && r.data && r.data.session)) return null;   // nothing signed in on this device: nothing on the server to ask for
        return c.rpc('request_account_deletion', { p_reason: 'Deleted in the KIRO app' }).then(function (x) { if (x.error) throw x.error; return x.data; });
      });
    });
  }
  function forgetSignIns() {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k === 'kiro-link' || k.indexOf('kiro-device-auth') === 0 || k.indexOf('kiro-pay-auth') === 0 || /^sb-.*-auth-token/.test(k)) localStorage.removeItem(k);
      });
    } catch (e) { /* storage blocked: nothing kept there */ }
    joinClient = null; payClientP = null;
  }
  SUB.deleteAccount = function (form) {
    var st = daState(); if (!st || st.busy) return;
    if (form.querySelector('#da-word').value.trim().toUpperCase() !== 'DELETE') return showErr('da-word', 'Type DELETE to confirm.');
    st.busy = true; st.msg = ''; renderSheet();
    serverDelete().then(function (res) {
      return DB.clearAll().then(function () {
        S = { settings: null, taxRates: [], categories: [], items: [], areas: [], tables: [], counters: { invoice: {}, kot: {} }, orders: [], audit: [], expenses: [], expensePays: [], expenseCats: [], ledger: [], staff: [], online: [], channels: {}, attendance: [], attMarks: [], shifts: [], salaries: [], advances: [], stock: [], stockMoves: [], ledgers: [], journal: [] };
        window.__kiro.S = S;
        UI.user = null; UI.cloud = null;
        forgetSignIns();
        closeSheet(true); applyTheme(); go('welcome');
        var due = res && res.due_by ? new Date(res.due_by).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
        toast(res && res.scope === 'shop' ? 'Deleted on this device. KIRO deletes your shop on the server by ' + due + '.' : 'Your KIRO account is deleted on this device.');
      });
    }).catch(function (e) {
      st.busy = false;
      st.msg = 'Could not reach KIRO to delete your account on the server, so nothing was deleted. Check the internet and try again' +
        (e && e.message && !/fetch|network/i.test(e.message) ? ' (' + String(e.message).replace(/^[a-z_]+:\s*/, '') + ')' : '') + '.';
      if (daState() === st) renderSheet();
    });
  };
  ACT.daStaff = function () {
    var st = daState(); if (!st || st.busy) return;
    st.busy = true; st.msg = ''; renderSheet();
    serverDelete().then(function () {
      forgetSignIns(); closeSheet(true); render();
      toast('Your KIRO sign-in is deleted. This device is no longer linked to the shop.');
    }).catch(function () { st.busy = false; st.msg = 'Could not reach KIRO. Check the internet and try again.'; if (daState() === st) renderSheet(); });
  };

  // ----- Store apps: plans are arranged with the KIRO team; nothing is sold or priced here -----
  if (STORE_APP) {
    var storePlanNote = '<p class="t2" style="margin:0">Your shop’s KIRO plan is managed by the KIRO team.</p>';
    var planRows = function () {
      var c = UI.cloud, p = c ? { name: planName(c.plan) } : curPlan(), left = typeof trialLeftMs === 'function' ? trialLeftMs() : null;
      var paid = typeof paidActive === 'function' && paidActive();
      return '<div class="card"><span class="t2">Shop</span><span class="t1">' + esc((c && c.company.name) || (S.settings && S.settings.shop.name) || '') + '</span>' +
        '<div class="sumrow"><span>Plan</span><span>' + esc(p.name) + '</span></div>' +
        '<div class="sumrow"><span>Status</span><span>' + (paid ? 'Active' : left != null && left > 0 ? 'Free trial, ' + esc(leftText(left)) + ' left' : left != null ? 'Trial ended' : 'Active') + '</span></div></div>';
    };
    SCREENS.plan = function () {
      setTop('surface');
      return '<div class="screen">' + banner() +
        '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Plan</h1></div>' +
        '<div class="content">' + planRows() + storePlanNote + '</div></div>' + navHtml('more');
    };
    SHEETS.payWall = function () {
      var locked = trialLocked(), left = trialLeftMs() || 0;
      return { title: locked ? 'Free trial ended' : 'Free trial', body: '<div class="form pv-card">' +
        '<p class="pv-trial' + (locked ? ' over' : '') + '">' + (locked ? 'This shop’s free trial has ended. Your data is safe on this device.' : 'Free trial ends in <b data-tl-left>' + leftText(left) + '</b>') + '</p>' +
        storePlanNote +
        (can('backup') ? '<button type="button" class="btn btn-soft block" data-act="backup" data-tl-ok>' + ic('download', 20) + 'Download a backup of my data</button>' : '') +
        (staffMode() && UI.user ? '<button type="button" class="link pw-out" data-act="signOut" data-tl-ok>Sign out</button>' : '') + '</div>' };
    };
    SHEETS.planLock = function () {
      var key = (UI.sheet.args || {}).key;
      return { title: 'Not in your plan', body: '<div class="form"><div class="pl-lock"><span class="pl-lic" aria-hidden="true">' + ic('lock', 26, 2) + '</span>' +
        '<b>' + esc(FEAT_NAME[key] || 'This') + '</b><span class="t2">is not part of your shop’s plan.</span></div>' +
        '<p class="t2" style="margin:0">Billing, dishes and expenses keep working on every plan.</p>' + storePlanNote + '</div>' };
    };
    SHEETS.planContact = SHEETS.wcPlans = function () { return { title: 'Plan', body: '<div class="form">' + storePlanNote + '</div>' }; };
    SHEETS.branchFull = function () {
      return { title: 'Your plan is full', body: '<p style="margin:0">The ' + esc(effPlan().name) + ' plan allows ' + plural(branchLimit(), 'branch', 'branches') + '.</p>' + storePlanNote };
    };
    SCREENS.locked = function () {
      setTop('surface');
      var c = UI.cloud;
      return '<div class="screen">' + banner() +
        '<section class="setup-hero"><div class="logo logo-round" aria-hidden="true">' + kiroMark() + '</div><h1 tabindex="-1">Your plan has ended</h1>' +
        '<p>' + (c ? esc(c.company.name) + ' · ' + esc(planName(c.plan)) : '') + '</p></section>' +
        '<div class="content"><div class="card"><p class="t2" style="margin:0">Your saved bills and settings stay on this device. Nothing is deleted.</p>' + storePlanNote + '</div>' +
        '<button class="btn btn-soft block" data-act="cloudSignOut">Sign out</button></div></div>';
    };
  }

  // ----- Review shop: reviewers go straight to Home after the sign-up steps -----
  var onboardBase = SCREENS.onboard;
  SCREENS.onboard = function () {
    var l = linkNow();
    if (l && l.review && S.settings) {
      var ob = obState();
      if (!ob.finished) { ob.finished = true; persist([kvOp('settings')]); }
      UI.screen = 'home';
      return SCREENS.home();
    }
    return onboardBase.apply(this, arguments);
  };
