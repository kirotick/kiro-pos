  // ---------- online bill payments with Razorpay (owner request 15 Dec 2026: "no demo, implement them") ----------
  // The money goes from the customer straight to the shop's OWN Razorpay account. KIRO never holds it.
  // The phone never sees the Razorpay Key Secret and never decides a bill is paid: the KIRO server asks Razorpay,
  // and only Razorpay's answer ("paid, exactly this amount") adds the payment to the bill.
  // Only the public Supabase address and publishable key are here; they are safe in a browser.
  var PAYCLOUD = { url: 'https://smpqzjflsmtwkprrrbdw.supabase.co', anonKey: 'sb_publishable_5F9muO5Sx_1090cdYTC5bQ_LtVHwJzc' };
  var payClientP = null;
  function payBase() { return CLOUD_OK ? CLOUD : PAYCLOUD; }
  function payClient() {
    if (CLOUD_OK) return cloudClient();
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
  function olpSaveCfg(c) {
    S.settings.onlinePay = c;
    persist([kvOp('settings')]);
  }
  function netWords(e) {
    return e && e.name === 'TypeError' ? 'No internet. Online payments need the internet.' : (e && e.message) || 'Something went wrong. Try again.';
  }
  // One call to the KIRO payment server (Supabase Edge Function "razorpay").
  function olpCall(body) {
    return payClient().then(function (c) { return c.auth.getSession(); }).then(function (r) {
      var s = r && r.data && r.data.session;
      if (!s) throw new Error('Sign in again for online payments: Settings → Business → Online payments.');
      return fetch(payBase().url + '/functions/v1/razorpay', {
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
      st.email = s.user && s.user.email;
      return client.rpc('claim_staff').then(function () { return client.rpc('my_account'); }).then(function (a) {
        if (a.error) throw a.error;
        if (!a.data) { st.view = 'shop'; return; }
        st.acc = a.data;
        return client.from('shop_payment_accounts').select('key_id, mode, connected_at').eq('company_id', a.data.company.id).maybeSingle().then(function (p) {
          if (p.error) throw p.error;
          st.conn = p.data;
          st.view = p.data ? 'connected' : 'connect';
          olpSaveCfg(p.data ? { connected: true, companyId: a.data.company.id, mode: p.data.mode, keyId: p.data.key_id, role: a.data.role, email: st.email }
            : { connected: false, companyId: a.data.company.id, role: a.data.role, email: st.email });
        });
      });
    }).catch(function (e) { st.view = 'error'; st.msg = netWords(e); }).then(function () { if (olpState() === st) renderSheet(); });
  }
  SHEETS.onlinePay = function (a, st) {
    var v = st.view || 'loading', b = '<div class="form">', shop = esc((S.settings.shop && S.settings.shop.name) || 'your shop');
    var why = '<p class="t2" style="margin:0">Customers scan a QR and pay by UPI, card or net banking. The money goes straight to your own Razorpay account. KIRO checks every payment with Razorpay before it marks the bill paid.</p>';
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
      b += why + '<p class="t1" style="margin:0">Put ' + shop + ' online</p><p class="t2" style="margin:0">Signed in as ' + esc(st.email || '') + '. This account has no shop online yet. Your bills stay on this device as now.</p>' +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span><button class="btn btn-primary block" data-act="olpMakeShop">Put ' + shop + ' online</button>' +
        '<button class="btn btn-soft block" data-act="olpSignOut">Sign out</button>';
    } else if (v === 'connect') {
      var owner = st.acc && st.acc.role === 'owner';
      b += why + (owner ? '<form class="form" data-submit="olpConnect" novalidate><p class="t1" style="margin:0">Connect your Razorpay account</p>' +
        '<p class="t2" style="margin:0">In Razorpay: Account &amp; Settings → API Keys → Generate Key. Start with Test Mode keys; switch to Live keys after Razorpay approves your account.</p>' +
        field('olp-key', 'Key ID', '<input class="input" id="olp-key" maxlength="50" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="rzp_test_…">') +
        field('olp-secret', 'Key Secret', '<input class="input" id="olp-secret" type="password" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false">', 'Stored locked on the KIRO server. This phone does not keep it.') +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span><button class="btn btn-primary block" type="submit">Connect Razorpay</button></form>'
        : '<p class="t1" style="margin:0">Razorpay is not connected</p><p class="t2" style="margin:0">Ask the owner to connect it on their phone: Settings → Business → Online payments.</p>') +
        '<button class="btn btn-soft block" data-act="olpSignOut">Sign out (' + esc(st.email || '') + ')</button>';
    } else if (v === 'connected') {
      var c = st.conn, live = c.mode === 'live', own = st.acc && st.acc.role === 'owner';
      b += '<div class="statusrow"><span class="aic ' + (live ? 'ok' : 'info') + '" aria-hidden="true">' + ic('check', 20, 2.4) + '</span><span class="grow"><span class="t1">Razorpay connected · ' + (live ? 'Live' : 'Test mode') + '</span><span class="t2">' + esc(c.key_id) + '</span></span></div>' +
        (live ? '<p class="t2" style="margin:0">Real payments. Money settles to your bank as per your Razorpay settlement plan.</p>'
          : '<p class="t2" style="margin:0">Test mode: no real money moves. On the Razorpay page use a test card or the UPI ID success@razorpay. For real money, connect your Live keys after Razorpay activates your account.</p>') +
        '<p class="t2" style="margin:0">On Collect payment, tap <b>Online</b> to show the customer a payment QR.</p>' +
        '<span class="err" id="sheet-err" role="alert">' + esc(st.msg || '') + '</span>' +
        (own ? (st.confirmOff ? '<button class="btn btn-danger block" data-act="olpDisconnect" data-arg="yes">Yes, disconnect Razorpay</button>'
          : '<button class="btn btn-outline block" data-act="olpDisconnect">Disconnect or change keys</button>') : '') +
        '<button class="btn btn-soft block" data-act="olpSignOut">Sign out (' + esc(st.email || '') + ')</button>';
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
  ACT.olpMakeShop = function () {
    var st = olpState(); if (!st || st.busy) return;
    st.busy = true;
    payClient().then(function (c) {
      return c.rpc('create_company_v2', { p: { name: String(S.settings.shop.name || 'My shop').slice(0, 80), country_code: 'IN', outlet_type: 'restaurant' } });
    }).then(function (r) {
      st.busy = false;
      if (r.error) { st.msg = r.error.message.replace(/^[a-z_]+:\s*/, ''); renderSheet(); return; }
      persist([auditOp('Shop put online', 'For online payments')]);
      olpLoad();
    }, function (e) { st.busy = false; st.msg = netWords(e); renderSheet(); });
  };
  SUB.olpConnect = function (form) {
    var st = olpState(); if (!st || st.busy) return;
    var keyId = form.querySelector('#olp-key').value.trim(), secret = form.querySelector('#olp-secret').value.trim();
    if (!/^rzp_(test|live)_[A-Za-z0-9]{8,32}$/.test(keyId)) return showErr('olp-key', 'The Key ID starts with rzp_test_ or rzp_live_.');
    if (!/^[A-Za-z0-9]{16,64}$/.test(secret)) return showErr('olp-secret', 'Copy the Key Secret again from Razorpay. Letters and numbers only.');
    st.busy = true; sheetErr('Checking the keys with Razorpay…');
    olpCall({ action: 'connect', company_id: st.acc.company.id, key_id: keyId, key_secret: secret }).then(function (r) {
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
    olpCall({ action: 'disconnect', company_id: st.acc.company.id }).then(function () {
      st.busy = false; st.confirmOff = false;
      persist([auditOp('Razorpay disconnected', '')]);
      olpLoad();
    }, function (e) { st.busy = false; st.msg = e.message; renderSheet(); });
  };
  ACT.olpSignOut = function () {
    payClient().then(function (c) { return c.auth.signOut(); }).catch(function () { /* signed out on this phone anyway */ }).then(function () {
      olpSaveCfg(null);
      var st = olpState(); if (st) { st.view = 'signin'; st.msg = ''; st.acc = null; st.conn = null; renderSheet(); }
    });
  };

  // ---------- Collect payment → Online ----------
  function olpPanel(o, due) {
    var c = olpCfg(), test = c && c.mode !== 'live';
    var testNote = test ? '<p class="hint" style="margin:0">Test mode: no real money. Pay with a Razorpay test card or UPI ID success@razorpay.</p>' : '';
    if (!o.olp) {
      return '<div class="card"><p class="t1" style="margin:0">Customer pays ' + money(due) + ' on their phone</p>' +
        '<p class="t2" style="margin:0">UPI, card or net banking. The money goes to your Razorpay account, and KIRO adds it to the bill only after Razorpay confirms it.</p>' + testNote +
        (due < 100 ? '<p class="t2" style="margin:0">Online payments need at least ' + money(100) + '.</p>' :
          '<button class="btn btn-primary block" data-act="olpCreate"' + (UI.olpBusy ? ' disabled' : '') + '>' + ic('qr', 20, 2.2) + (UI.olpBusy ? 'Making the QR…' : 'Show payment QR') + '</button>') + '</div>';
    }
    var p = o.olp, wa = 'https://wa.me/?text=' + encodeURIComponent('Pay ' + money(p.amountPaise) + ' to ' + ((S.settings.shop && S.settings.shop.name) || 'us') + ': ' + p.url);
    return '<div class="card" style="align-items:center;text-align:center">' +
      '<div class="qrbox" id="olp-qr">' + qrSvg(p.url, 212) + '</div>' +
      '<span class="t1" style="font-size:17px">Scan to pay ' + money(p.amountPaise) + '</span>' +
      (p.amountPaise !== due ? '<span class="t2" style="color:var(--danger,#B91C1C)">The bill changed after this QR was made. Cancel it and make a new one.</span>' : '') +
      '<div class="statusrow" style="align-self:stretch"><span class="aic info" aria-hidden="true">' + ic('refresh', 20, 2) + '</span><span class="grow" style="text-align:left"><span class="t1" id="olp-status" aria-live="polite">' + esc(UI.olpMsg || 'Waiting for the customer to pay…') + '</span>' +
      '<span class="t2">KIRO checks with Razorpay every few seconds. The bill closes by itself when the money arrives.</span></span></div>' + testNote +
      '<button class="btn btn-primary block" data-act="olpCheck"' + (UI.olpBusy ? ' disabled' : '') + '>' + ic('refresh', 20, 2.2) + 'Check now</button>' +
      '<a class="btn btn-soft block" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ic('send', 20, 2) + 'Send link on WhatsApp</a>' +
      '<button class="btn btn-outline block" data-act="olpCancel"' + (UI.olpBusy ? ' disabled' : '') + '>' + ic('x', 18, 2.4) + 'Cancel this QR</button></div>';
  }
  ACT.olpCreate = function () {
    var o = curOrder(); if (!o || UI.olpBusy || o.olp) return;
    var c = olpCfg(); if (!olpOn()) return toast('Connect Razorpay first: Settings → Business → Online payments.');
    var due = E.paymentState(billOf(o).total, o.payments).due;
    if (due < 100) return toast('Online payments need at least ' + money(100) + '.');
    UI.olpBusy = true; UI.olpMsg = ''; render();
    olpCall({ action: 'create', company_id: c.companyId, bill_ref: o.id, invoice_no: o.invoiceNo || null, amount_paise: due }).then(function (r) {
      // Saved on the bill, so if the phone restarts the cashier comes back to the same QR and the customer never pays twice.
      o.olp = { id: r.id, url: r.short_url, amountPaise: r.amount_paise, mode: r.mode, at: nowIso() };
      o.updatedAt = nowIso();
      return saveAll([orderOp(o)]);
    }).then(function () { UI.olpBusy = false; olpLast = Date.now(); render(); }, function (e) { UI.olpBusy = false; render(); toast(e.message); });
  };
  // Razorpay said: paid. Add it to the bill exactly once, then show the Paid screen.
  function olpFinish(o, r) {
    var keep = o.olp;
    delete o.olp;
    var method = r.method === 'upi' ? 'upi' : 'card';
    return payThen(o, recordPayment(o, method, r.amount_paise, { ref: r.payment_id, gateway: 'razorpay', gatewayId: r.id, gwMethod: r.method, gwMode: r.mode }).catch(function (e) {
      o.olp = keep; // keep the QR so nothing is lost; the cashier sees why
      UI.olpMsg = 'Paid on Razorpay (' + r.payment_id + '), but KIRO could not add it: ' + e.message;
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
    olpCall({ action: 'status', id: id }).then(function (r) {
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
    olpCall({ action: 'cancel', id: id }).then(function (r) { UI.olpBusy = false; if (o.olp && o.olp.id === id) return olpApply(o, r, true); },
      function (e) { UI.olpBusy = false; render(); toast(e.message); });
  };
  // Every 4 seconds while a QR is on the Collect screen and the app is in front.
  setInterval(function () {
    if (document.hidden || UI.screen !== 'collect' || UI.olpBusy) return;
    var o = curOrder(); if (!o || !o.olp) return;
    if (Date.now() - olpLast < 4000) return;
    olpCheck(false);
  }, 1000);
