  // ---------- online bill payments with Razorpay, PhonePe or Paytm (owner requests 15 and 24 Dec 2026) ----------
  // The money goes from the customer straight to the shop's OWN Razorpay, PhonePe or Paytm business account. KIRO never holds it.
  // The phone never sees the gateway's secret and never decides a bill is paid: the KIRO server asks the gateway,
  // and only its answer ("paid, exactly this amount") adds the payment to the bill.
  // Only the public Supabase address and publishable key are here; they are safe in a browser.
  var PAYCLOUD = { url: 'https://smpqzjflsmtwkprrrbdw.supabase.co', anonKey: 'sb_publishable_5F9muO5Sx_1090cdYTC5bQ_LtVHwJzc' };
  var payClientP = null;
  function payBase() { return CLOUD_OK ? CLOUD : PAYCLOUD; }
  function payClient() {
    if (CLOUD_OK) return cloudClient();
    // A device linked by the KIRO QR (033z) already has its own sign-in: use it, no email needed.
    if (typeof kiroLink === 'function' && kiroLink()) {
      return loadSupabase().then(function (lib) {
        joinClient = joinClient || lib.createClient(KIRO_LIVE.url, KIRO_LIVE.anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kiro-device-auth' } });
        return joinClient;
      });
    }
    if (!payClientP) {
      payClientP = loadSupabase().then(function (lib) {
        return lib.createClient(PAYCLOUD.url, PAYCLOUD.anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kiro-pay-auth' } });
      });
      payClientP.catch(function () { payClientP = null; });
    }
    return payClientP;
  }
  function olpCfg() { return (S.settings && S.settings.onlinePay) || null; }
  function olpOn() { var c = olpCfg(); return !!(c && c.connected && c.companyId); }
  var GW_NAME = { razorpay: 'Razorpay', phonepe: 'PhonePe', paytm: 'Paytm' };
  function gwOf(x) { return x === 'phonepe' || x === 'paytm' ? x : 'razorpay'; }
  function olpGw(c) { c = c || olpCfg(); return gwOf(c && c.provider); }
  function gwName(c) { return GW_NAME[olpGw(c)]; }
  function olpSaveCfg(c) {
    S.settings.onlinePay = c;
    persist([kvOp('settings')]);
  }
  function netWords(e) {
    return e && e.name === 'TypeError' ? 'No internet. Online payments need the internet.' : (e && e.message) || 'Something went wrong. Try again.';
  }
  // One call to the KIRO payment server (Supabase Edge Function "razorpay" or "phonepe").
  function olpCall(body, gw) {
    return payClient().then(function (c) { return c.auth.getSession(); }).then(function (r) {
      var s = r && r.data && r.data.session;
      if (!s) throw new Error('Sign in again for online payments: Settings → Business → Online payments.');
      return fetch(payBase().url + '/functions/v1/' + (gw || olpGw()), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token, apikey: payBase().anonKey },
        body: JSON.stringify(body)
      });
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (!res.ok) throw new Error(j.error || 'Online payment failed. Try again.');
        return j;
      });
    }).catch(function (e) { throw new Error(netWords(e)); });
  }

  // ---------- Settings → Business → Online payments ----------
  ACT.onlinePay = function () {
    openSheet('onlinePay');
    olpLoad();
  };
  function olpState() { return UI.sheet && UI.sheet.name === 'onlinePay' ? UI.sheet.state : null; }
  function olpLoad() {
    var st = olpState(); if (!st) return;
    st.view = 'loading'; st.msg = ''; renderSheet();
    var client;
    payClient().then(function (c) { client = c; return c.auth.getSession(); }).then(function (r) {
      var s = r.data && r.data.session;
      if (!s) { st.view = 'signin'; return; }
      st.email = (s.user && s.user.email) || '';
      // my_shop (kiro-database 0015); older servers only have my_account.
      return client.rpc('my_shop').then(function (a) { return a.error ? client.rpc('my_account') : a; }).then(function (a) {
        if (a.error) throw a.error;
        if (!a.data) { st.view = 'shop'; return; }
        st.acc = a.data;
        return client.from('shop_payment_accounts').select('provider, key_id, mode, connected_at, client_version').eq('company_id', a.data.company.id).maybeSingle().then(function (p) {
          if (p.error) throw p.error;
          st.conn = p.data;
          st.view = p.data ? 'connected' : 'connect';
          olpSaveCfg(p.data ? { connected: true, provider: gwOf(p.data.provider), companyId: a.data.company.id, mode: p.data.mode, keyId: p.data.key_id, role: a.data.role, email: st.email }
            : { connected: false, companyId: a.data.company.id, role: a.data.role, email: st.email });
        });
      });
    }).catch(function (e) { st.view = 'error'; st.msg = netWords(e); }).then(function () { if (olpState() === st) renderSheet(); });
  }
  SHEETS.onlinePay = function (a, st) {
    var v = st.view || 'loading', b = '<div class="form">', shop = esc((S.settings.shop && S.settings.shop.name) || 'your shop');
    var why = '<p class="t2" style="margin:0">Customers scan a QR and pay by UPI, card or net banking. The money goes straight to your own Razorpay, PhonePe or Paytm business account. KIRO checks every payment with them before it marks the bill paid.</p>';
    var who = st.email ? ' (' + esc(st.email) + ')' : '';
    // A phone linked by the KIRO QR keeps its sign-in: signing out here would unlink the phone, so no button.
    var linked = typeof kiroLink === 'function' && !!kiroLink();
    var outBtn = linked ? '' : outBtn;
    if (v === 'loading') b += '<p class="t1" style="margin:0">Checking…</p>';
    else if (v === 'error') b += '<p class="t1" style="margin:0">' + esc(st.msg) + '</p><button class="btn btn-primary block" data-act="olpRetry">Try again</button>';
    else if (v === 'signin' || v === 'signup') {
      b += why + '<form class="form" data-submit="olpSignIn" novalidate><p class="t1" style="margin:0">' + (v === 'signup' ? 'Create your KIRO account' : 'Sign in to your KIRO account') + '</p>' +
        field('olp-email', 'Email', '<input class="input" id="olp-email" type="email" maxlength="120" autocomplete="username" autocapitalize="off" spellcheck="false">') +
        field('olp-pass', 'Password', '<input class="input" id="olp-pass" type="password" maxlength="72" autocomplete="' + (v === 'signup' ? 'new-password' : 'current-password') + '">', v === 'signup' ? 'At least 10 letters and numbers.' : '') +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span>' +
        '<button class="btn btn-primary block" type="submit">' + (v === 'signup' ? 'Create account' : 'Sign in') + '</button></form>' +
        '<button class="btn btn-soft block" data-act="olpMode">' + (v === 'signup' ? 'I already have an account' : 'New to KIRO online? Create an account') + '</button>';
    } else if (v === 'checkEmail') {
      b += '<p class="t1" style="margin:0">Check your email</p><p class="t2" style="margin:0">We sent a link to ' + esc(st.email || '') + '. Open it, then come back and sign in.</p><button class="btn btn-primary block" data-act="olpMode" data-arg="signin">Sign in</button>';
    } else if (v === 'shop') {
      // Owner decision 24 Dec 2026: only the KIRO team creates shops; the owner links this phone by scanning the KIRO QR.
      b += why + '<p class="t1" style="margin:0">' + shop + ' is not linked to KIRO yet</p><p class="t2" style="margin:0">The KIRO team sets up your shop online and gives you a KIRO QR. Scan it to link this phone. Your bills stay on this device as now.</p>' +
        '<button class="btn btn-primary block" data-act="olpJoin">' + ic('qr', 20, 2.2) + 'Scan KIRO QR</button>' +
        outBtn;
    } else if (v === 'connect') {
      var owner = st.acc && st.acc.role === 'owner', gw = gwOf(st.gw);
      var pv = st.pp || {}, val = function (k, d) { return ' value="' + esc(pv[k] != null ? pv[k] : d || '') + '"'; };   // typed values stay after a wrong key (secrets do not)
      var pick = '<p class="t1" style="margin:0">Which company is your payment account with?</p><div class="chips" role="group" aria-label="Payment company">' +
        '<button type="button" class="chip" aria-pressed="' + (gw === 'razorpay') + '" data-act="olpPick" data-arg="razorpay">Razorpay</button>' +
        '<button type="button" class="chip" aria-pressed="' + (gw === 'phonepe') + '" data-act="olpPick" data-arg="phonepe">PhonePe</button>' +
        '<button type="button" class="chip" aria-pressed="' + (gw === 'paytm') + '" data-act="olpPick" data-arg="paytm">Paytm</button></div>';
      // Paytm (owner request 24 Dec 2026): the shop's own Paytm for Business account, MID and Merchant Key from API Keys.
      var ptForm = '<form class="form" data-submit="olpConnectPT" novalidate><p class="t1" style="margin:0">Connect your Paytm for Business account</p>' +
        '<p class="t2" style="margin:0">In the Paytm for Business dashboard: Developer Settings → API Keys. Copy the MID and the Merchant Key. Start with the Test keys; use the Production keys once Paytm has activated your account.</p>' +
        field('olp-pt-mid', 'MID (Merchant ID)', '<input class="input" id="olp-pt-mid" maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false"' + val('mid') + '>') +
        field('olp-pt-key', 'Merchant Key', '<input class="input" id="olp-pt-key" type="password" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false">', '16 characters. Stored locked on the KIRO server. This phone does not keep it.') +
        field('olp-pt-mode', 'Keys are for', '<select class="input" id="olp-pt-mode"><option value="test">Test: no real money</option><option value="live"' + (pv.mode === 'live' ? ' selected' : '') + '>Production: real money</option></select>') +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span><button class="btn btn-primary block" type="submit">Connect Paytm</button></form>';
      var ppForm = '<form class="form" data-submit="olpConnectPP" novalidate><p class="t1" style="margin:0">Connect your PhonePe Business account</p>' +
        '<p class="t2" style="margin:0">In the PhonePe Business Dashboard: Developer Settings. Copy the Client ID, Client Version and Client Secret. Start with Test (UAT); PhonePe gives Live keys after it checks your test payments.</p>' +
        field('olp-pp-id', 'Client ID', '<input class="input" id="olp-pp-id" maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false"' + val('id') + '>') +
        field('olp-pp-ver', 'Client Version', '<input class="input" id="olp-pp-ver" inputmode="numeric" maxlength="3" autocomplete="off"' + val('ver', '1') + '>') +
        field('olp-pp-secret', 'Client Secret', '<input class="input" id="olp-pp-secret" type="password" maxlength="200" autocomplete="off" autocapitalize="off" spellcheck="false">', 'Stored locked on the KIRO server. This phone does not keep it.') +
        field('olp-pp-mode', 'Keys are for', '<select class="input" id="olp-pp-mode"><option value="test">Test (UAT): no real money</option><option value="live"' + (pv.mode === 'live' ? ' selected' : '') + '>Live: real money</option></select>') +
        '<p class="t2" style="margin:0">Make a webhook username and password now. You will type the same two in PhonePe, so PhonePe can tell KIRO the moment a customer pays.</p>' +
        field('olp-pp-wu', 'Webhook username', '<input class="input" id="olp-pp-wu" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false"' + val('wu') + '>', '4 to 64 letters or numbers.') +
        field('olp-pp-wp', 'Webhook password', '<input class="input" id="olp-pp-wp" type="password" maxlength="64" autocomplete="new-password">', 'At least 10 characters, no spaces. KIRO keeps only a fingerprint of it.') +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span><button class="btn btn-primary block" type="submit">Connect PhonePe</button></form>';
      b += why + (owner ? pick + (gw === 'paytm' ? ptForm : gw === 'phonepe' ? ppForm : '<form class="form" data-submit="olpConnect" novalidate><p class="t1" style="margin:0">Connect your Razorpay account</p>' +
        '<p class="t2" style="margin:0">In Razorpay: Account &amp; Settings → API Keys → Generate Key. Start with Test Mode keys; switch to Live keys after Razorpay approves your account.</p>' +
        field('olp-key', 'Key ID', '<input class="input" id="olp-key" maxlength="50" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="rzp_test_…">') +
        field('olp-secret', 'Key Secret', '<input class="input" id="olp-secret" type="password" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false">', 'Stored locked on the KIRO server. This phone does not keep it.') +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span><button class="btn btn-primary block" type="submit">Connect Razorpay</button></form>')
        : '<p class="t1" style="margin:0">Online payments are not connected</p><p class="t2" style="margin:0">Ask the owner to connect Razorpay, PhonePe or Paytm on their phone: Settings → Business → Online payments.</p>') +
        outBtn;
    } else if (v === 'connected') {
      var c = st.conn, live = c.mode === 'live', own = st.acc && st.acc.role === 'owner', cg = gwOf(c.provider), pp = cg === 'phonepe', pt = cg === 'paytm', nm = GW_NAME[cg];
      var hookUrl = payBase().url + '/functions/v1/' + cg + '?webhook=' + st.acc.company.id;
      b += '<div class="statusrow"><span class="aic ' + (live ? 'ok' : 'info') + '" aria-hidden="true">' + ic('check', 20, 2.4) + '</span><span class="grow"><span class="t1">' + nm + ' connected · ' + (live ? 'Live' : 'Test mode') + '</span><span class="t2">' + esc(c.key_id) + '</span></span></div>' +
        (pt ? (live ? '<p class="t2" style="margin:0">Real payments. Money settles to your bank as per your Paytm settlement plan. Refunds: Paytm for Business dashboard.</p>'
            : '<p class="t2" style="margin:0">Test mode: no real money moves. For real money, connect your Production keys after Paytm activates your account.</p>') +
          (own ? '<div class="card"><p class="t1" style="margin:0">Last step in Paytm: add the webhook</p><p class="t2" style="margin:0">Paytm for Business dashboard → Developer Settings → Webhooks → <b>Payment Status</b>. Paste this URL, so Paytm tells KIRO the moment a customer pays.</p>' +
            '<input class="input" id="olp-hook" readonly value="' + esc(hookUrl) + '" aria-label="Webhook URL"><button class="btn btn-soft block" data-act="olpCopyHook">' + ic('link', 18, 2) + 'Copy webhook URL</button></div>' : '')
        : pp ? (live ? '<p class="t2" style="margin:0">Real payments. Money settles to your bank as per your PhonePe settlement plan. Refunds: PhonePe Business Dashboard.</p>'
            : '<p class="t2" style="margin:0">Test (UAT) mode: no real money moves. Use the test payment options PhonePe shows on its page. For real money, connect your Live keys after PhonePe approves your test payments.</p>') +
          (own ? '<div class="card"><p class="t1" style="margin:0">Last step in PhonePe: add the webhook</p><p class="t2" style="margin:0">PhonePe Business Dashboard → Developer Settings → Webhook → Create Webhook. Paste this URL, type the same webhook username and password you typed here, and tick the events <b>checkout.order.completed</b> and <b>checkout.order.failed</b>.</p>' +
            '<input class="input" id="olp-hook" readonly value="' + esc(hookUrl) + '" aria-label="Webhook URL"><button class="btn btn-soft block" data-act="olpCopyHook">' + ic('copy', 18, 2) + 'Copy webhook URL</button></div>' : '')
          : (live ? '<p class="t2" style="margin:0">Real payments. Money settles to your bank as per your Razorpay settlement plan.</p>'
            : '<p class="t2" style="margin:0">Test mode: no real money moves. On the Razorpay page use a test card or the UPI ID success@razorpay. For real money, connect your Live keys after Razorpay activates your account.</p>')) +
        '<p class="t2" style="margin:0">On Collect payment, tap <b>Online</b> to show the customer a payment QR.</p>' +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span>' +
        (own ? (st.confirmOff ? '<button class="btn btn-danger block" data-act="olpDisconnect" data-arg="yes">Yes, disconnect ' + nm + '</button>'
          : '<button class="btn btn-outline block" data-act="olpDisconnect">Disconnect or change keys</button>') : '') +
        outBtn;
    }
    return { title: 'Online payments', body: b + '</div>', noOk: true, autofocus: v === 'signin' };
  };
  ACT.olpRetry = function () { olpLoad(); };
  ACT.olpMode = function (el) { var st = olpState(); if (!st) return; st.view = el.dataset.arg || (st.view === 'signup' ? 'signin' : 'signup'); st.msg = ''; renderSheet(); };
  SUB.olpSignIn = function (form) {
    var st = olpState(); if (!st || st.busy) return;
    var email = form.querySelector('#olp-email').value.trim().toLowerCase(), pass = form.querySelector('#olp-pass').value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return showErr('olp-email', 'Type your email, like name@gmail.com.');
    if (st.view === 'signup' && !(pass.length >= 10 && /[A-Za-z]/.test(pass) && /[0-9]/.test(pass))) return showErr('olp-pass', 'Use at least 10 characters with letters and numbers.');
    if (!pass) return showErr('olp-pass', 'Type your password.');
    st.busy = true; sheetErr('');
    var signup = st.view === 'signup';
    payClient().then(function (c) {
      return signup ? c.auth.signUp({ email: email, password: pass, options: { emailRedirectTo: location.origin + location.pathname } }) : c.auth.signInWithPassword({ email: email, password: pass });
    }).then(function (r) {
      st.busy = false;
      if (r.error) { st.msg = /invalid login/i.test(r.error.message) ? 'Email or password is wrong.' : /not confirmed/i.test(r.error.message) ? 'Open the link in your email first, then sign in.' : r.error.message; renderSheet(); return; }
      if (signup && !(r.data && r.data.session)) { st.email = email; st.view = 'checkEmail'; renderSheet(); return; }
      olpLoad();
    }, function (e) { st.busy = false; st.msg = netWords(e); renderSheet(); });
  };
  ACT.olpJoin = function () { closeSheet(); go('joinQr'); };
  ACT.olpPick = function (el) { var st = olpState(); if (!st) return; st.gw = gwOf(el.dataset.arg); st.msg = ''; renderSheet(); };
  SUB.olpConnectPT = function (form) {
    var st = olpState(); if (!st || st.busy) return;
    var mid = form.querySelector('#olp-pt-mid').value.trim(), key = form.querySelector('#olp-pt-key').value, mode = form.querySelector('#olp-pt-mode').value;
    st.pp = { mid: mid, mode: mode };
    if (!/^[A-Za-z0-9]{5,40}$/.test(mid)) return showErr('olp-pt-mid', 'Copy the MID again from Paytm → Developer Settings → API Keys. Letters and numbers only.');
    if (key.length !== 16 || /\s/.test(key)) return showErr('olp-pt-key', 'The Merchant Key has exactly 16 characters. Copy it again from Paytm.');
    st.busy = true; sheetErr('Checking the keys with Paytm…');
    olpCall({ action: 'connect', company_id: st.acc.company.id, mid: mid, merchant_key: key, mode: mode === 'live' ? 'live' : 'test' }, 'paytm').then(function (r) {
      st.busy = false;
      persist([auditOp('Paytm connected', r.mode === 'live' ? 'Production keys' : 'Test keys')]);
      toast('Paytm connected' + (r.mode === 'live' ? '.' : ' in test mode.') + ' Now add the webhook in Paytm.');
      olpLoad();
    }, function (e) { st.busy = false; st.msg = e.message; renderSheet(); });
  };
  ACT.olpCopyHook = function () {
    var el = document.getElementById('olp-hook'); if (!el) return;
    var done = function () { toast('Webhook URL copied.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(el.value).then(done, function () { el.select(); });
    else { el.select(); try { document.execCommand('copy'); done(); } catch (e) { /* the URL stays selected to copy by hand */ } }
  };
  SUB.olpConnectPP = function (form) {
    var st = olpState(); if (!st || st.busy) return;
    var v = function (id) { return form.querySelector('#' + id).value; };
    var id = v('olp-pp-id').trim(), ver = v('olp-pp-ver').trim(), secret = v('olp-pp-secret').trim(), mode = v('olp-pp-mode'), wu = v('olp-pp-wu').trim(), wp = v('olp-pp-wp');
    st.pp = { id: id, ver: ver, mode: mode, wu: wu };
    if (!/^[A-Za-z0-9_-]{4,80}$/.test(id)) return showErr('olp-pp-id', 'Copy the Client ID again from PhonePe → Developer Settings.');
    if (!/^[0-9]{1,3}$/.test(ver) || +ver < 1) return showErr('olp-pp-ver', 'Client Version is a number, like 1.');
    if (secret.length < 8 || /\s/.test(secret)) return showErr('olp-pp-secret', 'Copy the Client Secret again from PhonePe.');
    if (!/^[A-Za-z0-9._-]{4,64}$/.test(wu)) return showErr('olp-pp-wu', 'Use 4 to 64 letters or numbers.');
    if (wp.length < 10 || /[\s:]/.test(wp)) return showErr('olp-pp-wp', 'Use at least 10 characters, no spaces.');
    st.busy = true; sheetErr('Checking the keys with PhonePe…');
    olpCall({ action: 'connect', company_id: st.acc.company.id, client_id: id, client_version: +ver, client_secret: secret, mode: mode === 'live' ? 'live' : 'test',
      webhook_username: wu, webhook_password: wp }, 'phonepe').then(function (r) {
      st.busy = false;
      persist([auditOp('PhonePe connected', r.mode === 'live' ? 'Live keys' : 'Test keys')]);
      toast('PhonePe connected' + (r.mode === 'live' ? '.' : ' in test mode.') + ' Now add the webhook in PhonePe.');
      olpLoad();
    }, function (e) { st.busy = false; st.msg = e.message; renderSheet(); });
  };
  SUB.olpConnect = function (form) {
    var st = olpState(); if (!st || st.busy) return;
    var keyId = form.querySelector('#olp-key').value.trim(), secret = form.querySelector('#olp-secret').value.trim();
    if (!/^rzp_(test|live)_[A-Za-z0-9]{8,32}$/.test(keyId)) return showErr('olp-key', 'The Key ID starts with rzp_test_ or rzp_live_.');
    if (!/^[A-Za-z0-9]{16,64}$/.test(secret)) return showErr('olp-secret', 'Copy the Key Secret again from Razorpay. Letters and numbers only.');
    st.busy = true; sheetErr('Checking the keys with Razorpay…');
    olpCall({ action: 'connect', company_id: st.acc.company.id, key_id: keyId, key_secret: secret }, 'razorpay').then(function (r) {
      st.busy = false;
      persist([auditOp('Razorpay connected', r.mode === 'live' ? 'Live keys' : 'Test keys')]);
      toast('Razorpay connected' + (r.mode === 'live' ? '.' : ' in test mode.'));
      olpLoad();
    }, function (e) { st.busy = false; st.msg = e.message; renderSheet(); });
  };
  ACT.olpDisconnect = function (el) {
    var st = olpState(); if (!st || st.busy) return;
    if (el.dataset.arg !== 'yes') { st.confirmOff = true; renderSheet(); return; }
    st.busy = true;
    var gw = gwOf(st.conn && st.conn.provider);
    olpCall({ action: 'disconnect', company_id: st.acc.company.id }, gw).then(function () {
      st.busy = false; st.confirmOff = false;
      persist([auditOp(GW_NAME[gw] + ' disconnected', '')]);
      olpLoad();
    }, function (e) { st.busy = false; st.msg = e.message; renderSheet(); });
  };
  ACT.olpSignOut = function () {
    if (typeof kiroLink === 'function' && kiroLink()) return;   // never sign a QR-linked phone out from here
    payClient().then(function (c) { return c.auth.signOut({ scope: 'local' }); }).catch(function () { /* signed out on this phone anyway */ }).then(function () {
      olpSaveCfg(null);
      var st = olpState(); if (st) { st.msg = ''; st.acc = null; st.conn = null; olpLoad(); }
    });
  };

  // ---------- Collect payment → Online ----------
  function olpPanel(o, due) {
    var c = olpCfg(), test = c && c.mode !== 'live', gw = gwName(c), pt = olpGw(c) === 'paytm', pp = olpGw(c) === 'phonepe' || pt;
    var testNote = !test ? '' : pt ? '<p class="hint" style="margin:0">Test mode: no real money. Pay with Paytm\'s staging test app or test UPI details.</p>' : pp ? '<p class="hint" style="margin:0">Test (UAT) mode: no real money. Use the test options on the PhonePe page.</p>'
      : '<p class="hint" style="margin:0">Test mode: no real money. Pay with a Razorpay test card or UPI ID success@razorpay.</p>';
    if (!o.olp) {
      return '<div class="card"><p class="t1" style="margin:0">Customer pays ' + money(due) + ' on their phone</p>' +
        '<p class="t2" style="margin:0">' + (pt ? 'Any UPI app (PhonePe, Google Pay, Paytm, BHIM…).' : 'UPI, card or net banking.') + ' The money goes to your ' + gw + ' account, and KIRO adds it to the bill only after ' + gw + ' confirms it.</p>' + testNote +
        (due < 100 ? '<p class="t2" style="margin:0">Online payments need at least ' + money(100) + '.</p>' :
          '<button class="btn btn-primary block" data-act="olpCreate"' + (UI.olpBusy ? ' disabled' : '') + '>' + ic('qr', 20, 2.2) + (UI.olpBusy ? 'Making the QR…' : 'Show payment QR') + '</button>') + '</div>';
    }
    var p = o.olp, pgw = gwOf(p.gw || olpGw(c)), wa = 'https://wa.me/?text=' + encodeURIComponent('Pay ' + money(p.amountPaise) + ' to ' + ((S.settings.shop && S.settings.shop.name) || 'us') + ': ' + p.url);
    return '<div class="card" style="align-items:center;text-align:center">' +
      '<div class="qrbox" id="olp-qr">' + qrSvg(p.url, 212) + '</div>' +
      '<span class="t1" style="font-size:17px">' + (pgw === 'paytm' ? 'Scan with any UPI app to pay ' : 'Scan to pay ') + money(p.amountPaise) + '</span>' +
      (p.amountPaise !== due ? '<span class="t2" style="color:var(--danger,#B91C1C)">The bill changed after this QR was made. Cancel it and make a new one.</span>' : '') +
      '<div class="statusrow" style="align-self:stretch"><span class="aic info" aria-hidden="true">' + ic('refresh', 20, 2) + '</span><span class="grow" style="text-align:left"><span class="t1" id="olp-status" aria-live="polite">' + esc(UI.olpMsg || 'Waiting for the customer to pay…') + '</span>' +
      '<span class="t2">' + (pgw === 'paytm' ? 'KIRO checks with Paytm, and Paytm tells KIRO when the money arrives. The bill closes by itself.'
        : pp ? 'KIRO checks with PhonePe on PhonePe\'s schedule, and PhonePe tells KIRO when the money arrives. The bill closes by itself.'
        : 'KIRO checks with Razorpay every few seconds. The bill closes by itself when the money arrives.') + '</span></span></div>' + testNote +
      '<button class="btn btn-primary block" data-act="olpCheck"' + (UI.olpBusy ? ' disabled' : '') + '>' + ic('refresh', 20, 2.2) + 'Check now</button>' +
      // A Paytm QR holds a upi:// link, which WhatsApp does not open: no "Send link" for Paytm.
      (pgw === 'paytm' ? '' : '<a class="btn btn-soft block" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ic('send', 20, 2) + 'Send link on WhatsApp</a>') +
      (pgw !== 'razorpay' ? '<p class="t2" style="margin:0">A ' + GW_NAME[pgw] + ' payment cannot be cancelled. It closes by itself ' + (p.expiresAt ? 'at ' + esc(new Date(p.expiresAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })) : pgw === 'paytm' ? 'in 10 minutes' : 'in 15 minutes') + ' if the customer does not pay. Do not take cash for this bill until then.</p>'
        : '<button class="btn btn-outline block" data-act="olpCancel"' + (UI.olpBusy ? ' disabled' : '') + '>' + ic('x', 18, 2.4) + 'Cancel this QR</button>') + '</div>';
  }
  ACT.olpCreate = function () {
    var o = curOrder(); if (!o || UI.olpBusy || o.olp) return;
    var c = olpCfg(); if (!olpOn()) return toast('Connect Razorpay, PhonePe or Paytm first: Settings → Business → Online payments.');
    var due = E.paymentState(billOf(o).total, o.payments).due;
    if (due < 100) return toast('Online payments need at least ' + money(100) + '.');
    UI.olpBusy = true; UI.olpMsg = ''; render();
    olpCall({ action: 'create', company_id: c.companyId, bill_ref: o.id, invoice_no: o.invoiceNo || null, amount_paise: due }).then(function (r) {
      // Saved on the bill, so if the phone restarts the cashier comes back to the same QR and the customer never pays twice.
      o.olp = { id: r.id, url: r.short_url, amountPaise: r.amount_paise, mode: r.mode, gw: gwOf(r.provider), expiresAt: r.expires_at || null, at: nowIso() };
      o.updatedAt = nowIso();
      return saveAll([orderOp(o)]);
    }).then(function () { UI.olpBusy = false; olpLast = Date.now(); render(); }, function (e) { UI.olpBusy = false; render(); toast(e.message); });
  };
  // The gateway said: paid. Add it to the bill exactly once, then show the Paid screen.
  function olpFinish(o, r) {
    var keep = o.olp, gw = gwOf(r.provider || (keep && keep.gw));
    delete o.olp;
    var method = r.method === 'upi' ? 'upi' : 'card';
    return payThen(o, recordPayment(o, method, r.amount_paise, { ref: r.payment_id, gateway: gw, gatewayId: r.id, gwMethod: r.method, gwMode: r.mode }).catch(function (e) {
      o.olp = keep; // keep the QR so nothing is lost; the cashier sees why
      UI.olpMsg = 'Paid on ' + GW_NAME[gw] + ' (' + r.payment_id + '), but KIRO could not add it: ' + e.message;
      throw e;
    }));
  }
  function olpApply(o, r, manual) {
    if (r.status === 'paid') return olpFinish(o, r);
    if (r.status === 'created') { UI.olpMsg = 'Waiting for the customer to pay…'; if (manual) toast('Not paid yet.'); return render(); }
    delete o.olp; o.updatedAt = nowIso(); UI.olpMsg = '';
    return saveAll([orderOp(o)]).then(function () { render(); toast(r.status === 'cancelled' ? 'QR cancelled. Nothing was charged.' : r.status === 'expired' ? 'The QR expired. Make a new one.' : 'This payment did not go through. Make a new QR.'); });
  }
  var olpLast = 0;
  function olpCheck(manual) {
    var o = curOrder(); if (!o || !o.olp || UI.olpBusy) return;
    UI.olpBusy = true; olpLast = Date.now(); if (manual) render();
    var id = o.olp.id;
    olpCall({ action: 'status', id: id }, o.olp.gw || 'razorpay').then(function (r) {
      UI.olpBusy = false;
      if (!o.olp || o.olp.id !== id) return;
      return olpApply(o, r, manual);
    }, function (e) {
      UI.olpBusy = false;
      UI.olpMsg = e.message;
      var el = document.getElementById('olp-status'); if (el) el.textContent = e.message;
      if (manual) { render(); toast(e.message); }
    });
  }
  ACT.olpCheck = function () { olpCheck(true); };
  ACT.olpCancel = function () {
    var o = curOrder(); if (!o || !o.olp || UI.olpBusy) return;
    UI.olpBusy = true; render();
    var id = o.olp.id;
    olpCall({ action: 'cancel', id: id }, o.olp.gw || 'razorpay').then(function (r) { UI.olpBusy = false; if (o.olp && o.olp.id === id) return olpApply(o, r, true); },
      function (e) { UI.olpBusy = false; render(); toast(e.message); });
  };
  // Every 4 seconds while a QR is on the Collect screen and the app is in front.
  setInterval(function () {
    if (document.hidden || UI.screen !== 'collect' || UI.olpBusy) return;
    var o = curOrder(); if (!o || !o.olp) return;
    if (Date.now() - olpLast < 4000) return;
    olpCheck(false);
  }, 1000);
