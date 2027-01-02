  // ---------- One log-in for everyone, device limits, passcode every time (owner decisions 29 Dec 2026) ----------
  // 1. Everyone logs in on the same screen: mobile, email or username, and password. No Owner / Staff buttons.
  // 2. After that, this device opens with the person's passcode only. No list of names: the passcode says who it is.
  // 3. An owner login works on 3 devices at a time. On a 4th, the owner picks one of the 3 to sign out.
  //    A staff login works on 1 device: logging in on a new one signs the old one out at once.
  // 4. Owners log in with their password again every 30 days on each device (the server counts, kiro-database 0029).
  // The server is the judge (session_claim / session_state). This file asks it, and shows the answer in plain words.
  var DS = { msg: '', tries: 0, wait: 0, busy: false, pick: null, last: 0, renew: null };
  var DS_WHY = {
    idle: 'This device was not used for 30 days, so it was logged out to free its place. Log in again.',
    signed_in_elsewhere: 'You logged in on another device, so this one was signed out. A staff login works on one device at a time.',
    removed_by_owner: 'The owner signed this device out to use KIRO on another device. Log in again to use it here.',
    signed_in_again: 'This device logged in again. Log in to go on.',
    signed_out: 'You logged out of this device. Log in to go on.',
    month: 'It has been 30 days. For safety, owners log in with their password once a month.',
    claim: 'Log in once more to keep using KIRO on this device.',
    pick_gone: 'That device was already signed out. Try again.'
  };
  function dsDeviceId() {
    try {
      var v = localStorage.getItem('kiro-device-id');
      if (!v || !/^[A-Za-z0-9_-]{8,64}$/.test(v)) { v = 'd-' + uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 24); localStorage.setItem('kiro-device-id', v); }
      return v;
    } catch (e) { return 'd-' + uid().replace(/[^A-Za-z0-9]/g, '').slice(0, 24); }
  }
  function dsDeviceName() {
    var n = S.settings && S.settings.device && S.settings.device.name;
    if (n) return n;
    var ua = navigator.userAgent || '';
    return /iPad|Macintosh/.test(ua) && 'ontouchend' in document ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android phone' : /Windows/.test(ua) ? 'Windows computer' : /Mac/.test(ua) ? 'Mac' : 'Computer';
  }
  function dsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function dsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  // A server without these functions yet (database 0029 not run): never block anyone.
  function dsMissing(err) { var m = String((err && (err.message || err.code)) || ''); return /PGRST202|Could not find the function|does not exist|404/.test(m); }
  function dsLinked() { var l = typeof kiroLink === 'function' ? kiroLink() : null; return l && l.companyId && l.via !== 'qr' ? l : null; }

  // ---------- claim this sign-in for the shop ----------
  function dsClaim(client, company, replace) {
    return client.rpc('session_claim', { p_company: company, p_device_id: dsDeviceId(), p_device_name: dsDeviceName(), p_replace: replace || null }).then(function (r) {
      if (r && r.error) { if (dsMissing(r.error)) return { ok: true, old: true }; throw new Error(r.error.message || 'Could not log in. Try again.'); }
      return r.data || { ok: true };
    });
  }
  function dsClaimed(r) {
    dsSet('kiro-relogin', null);
    if (r && r.renew_at) dsSet('kiro-renew-at', r.renew_at); else if (r && r.ok && !r.old) dsSet('kiro-renew-at', null);
    // Any device signed out by this log-in finds out at once.
    if (r && r.ended && r.ended.length && window.__kiroSync && window.__kiroSync.say) window.__kiroSync.say('session-ended', { n: r.ended.length });
    // The owner's local monthly check (033n) follows the server's: this log-in was the monthly password log-in.
    try { var me = UI.user && staffById(UI.user.id); if (me && me.role === 'owner' && S.settings && S.settings.device) { var d = S.settings.device; (d.ownerPw || (d.ownerPw = {}))[me.id] = nowIso(); persist([kvOp('settings')]); } } catch (e) { /* not set up yet */ }
  }
  var dsOpenBase = siOpenShop;
  siOpenShop = function (client, d) {
    var had = kiroLink();
    if (S.settings && (!had || !had.companyId || had.companyId !== d.company_id)) return dsOpenBase(client, d);   // refuses: another shop
    return dsClaim(client, d.company_id, d.replace).then(function (r) {
      if (r.ok) { return dsOpenBase(client, d).then(function (v) { dsClaimed(r); return v; }); }
      if (r.reason === 'pick') {
        SI.busy = false; DS.pick = { client: client, d: d, devices: r.devices || [] }; render();
        openSheet('dsPick');
        return;
      }
      client.auth.signOut({ scope: 'local' });
      if (r.reason === 'too_many') {
        // Owner decision 31 Dec 2026: owner, manager and cashier on at most 3 devices; a 4th is refused (server 0033).
        var names = (r.devices || []).map(function (x) { return (x.device_name || 'A device') + ' (' + dsAgo(x.last_seen_at) + ')'; }).join(', ');
        throw new Error('This login is already in use on ' + (r.limit || 3) + ' devices' + (names ? ': ' + names : '') + '. Log out on one of them (More > Log out of this device), then try again here.');
      }
      throw new Error(DS_WHY[r.reason] || 'Could not log in. Try again.');
    });
  };

  // ---------- owner: 3 devices already, pick one to sign out ----------
  function dsAgo(t) {
    var m = Math.max(0, Math.round((Date.now() - Date.parse(t)) / 60000));
    return m < 2 ? 'in use now' : m < 60 ? 'used ' + m + ' min ago' : m < 1440 ? 'used ' + Math.round(m / 60) + ' h ago' : 'used ' + Math.round(m / 1440) + ' days ago';
  }
  SHEETS.dsPick = function () {
    var p = DS.pick || { devices: [] };
    return { title: 'Sign out one device', body: '<div class="form ds-pick">' +
      '<p class="t2" style="margin:0">Your owner login is already on 3 devices. Choose one to sign out, and KIRO opens here.</p>' +
      '<ul class="ds-devs">' + p.devices.map(function (x) {
        return '<li><button type="button" class="ds-dev" data-act="dsPickOne" data-arg="' + esc(x.session_id) + '"><span class="ds-ic" aria-hidden="true">' + ic('lock', 20, 2) + '</span>' +
          '<span class="ds-t"><b>' + esc(x.device_name || 'A device') + '</b><em>' + esc(dsAgo(x.last_seen_at)) + '</em></span><span class="ds-go">Sign out</span></button></li>';
      }).join('') + '</ul>' +
      '<span class="err" id="sheet-err" role="alert">' + esc(DS.msg || '') + '</span>' +
      '<button type="button" class="btn btn-soft block" data-act="dsPickCancel">Cancel</button></div>' };
  };
  ACT.dsPickOne = function (el) {
    var p = DS.pick; if (!p || DS.busy) return;
    var sid = el.getAttribute('data-arg');
    DS.busy = true; el.disabled = true; sheetErr('Signing out that device…');
    var d = Object.assign({}, p.d, { replace: sid });
    siOpenShop(p.client, d).then(function () { DS.busy = false; DS.pick = null; if (UI.sheet && UI.sheet.name === 'dsPick') closeSheet(true); },
      function (e) { DS.busy = false; el.disabled = false; sheetErr(e.message); });
  };
  ACT.dsPickCancel = function () {
    var p = DS.pick; DS.pick = null; closeSheet(true);
    if (p && p.client) p.client.auth.signOut({ scope: 'local' });
    if (S.settings) { dsSet('kiro-relogin', 'claim'); UI.user = null; UI.siOnline = true; }
    SI.step = 'form'; SI.msg = ''; SI.busy = false; go('signin');
  };

  // ---------- is this device's log-in still good? ----------
  function dsEnd(reason) {
    // The shop's data stays on this device; only the log-in ends. The next person logs in again.
    dsSet('kiro-relogin', reason || 'signed_out'); dsSet('kiro-stay', null);
    ownClient().then(function (c) { return c.auth.signOut({ scope: 'local' }); }).catch(function () {});
    if (UI.sheet) closeSheet(true);
    UI.user = null; UI.siOnline = true; SI.step = 'form'; SI.msg = ''; SI.note = '';
    persist([auditOp('Signed out', DS_WHY[reason] || 'Log-in ended')]);
    go('signin');
  }
  function dsCheck(now) {
    if (!S.settings || !dsLinked() || dsGet('kiro-relogin')) return Promise.resolve();
    if (!now && Date.now() - DS.last < 55000) return Promise.resolve();
    DS.last = Date.now();
    return ownClient().then(function (c) {
      return c.auth.getSession().then(function (s) {
        if (!s || !s.data || !s.data.session) return;   // no online log-in on this device (older link): nothing to check
        return c.rpc('session_state').then(function (r) {
          if (!r || r.error) return;                      // offline or server not ready: try later, never lock anyone out for that
          var st = r.data;
          if (!st || typeof st !== 'object') return;      // no clear answer: never lock anyone out on a guess
          if (st.ok !== false) { if (st.renew_at) dsSet('kiro-renew-at', st.renew_at); return; }
          if (!DS_WHY[st.reason]) return;
          if (st.reason === 'claim') {
            // A log-in from before this version: claim it now (an owner with 3 devices already picks one).
            var l = dsLinked();
            return dsClaim(c, l.companyId, null).then(function (cr) {
              if (cr.ok) return dsClaimed(cr);
              if (cr.reason === 'pick') { DS.pick = { client: c, d: { company_id: l.companyId, shop_no: l.shopNo, role: l.role, name: l.name, staff_id: l.staffId }, devices: cr.devices || [] }; openSheet('dsPick'); return; }
              dsEnd(cr.reason);
            });
          }
          dsEnd(st.reason);
        });
      });
    }).catch(function () { /* offline: try again later */ });
  }
  window.__kiroDsCheck = function (now) { return dsCheck(now); };
  setInterval(function () { dsCheck(false); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) dsCheck(false); });
  setTimeout(function () { dsCheck(true); }, 2500);

  // ---------- the passcode screen ----------
  function dsPeople() { return loginStaff().filter(function (x) { return x.hash && x.salt; }); }
  // No monthly password any more (owner, 30 Dec 2026; kiro-database 0031). Kept as a function so older paths stay simple.
  function dsOwnerDue() { return false; }
  OWNER_PW_DAYS = 36500;
  function dsPassScreen() {
    setTop('brand');
    var wait = DS.wait > Date.now() ? Math.ceil((DS.wait - Date.now()) / 1000) : 0;
    var msg = wait ? 'Too many wrong passcodes. Wait ' + wait + ' seconds.' : DS.msg;
    var card = '<section class="auth-form wc-form si-card ds-card" id="si-card" data-step="form">' +
      '<form class="form si-ig si-ph" data-submit="dsUnlock" novalidate>' +
      '<div class="auth-head si-ph-head"><h1 tabindex="-1">Enter your passcode</h1><p class="t2">' + esc(S.settings.shop.name) + '</p></div>' +
      '<div class="si-ph-f"><label class="si-lab" for="ds-pin">Passcode</label>' +
      '<span class="si-ic' + (msg ? ' bad' : '') + '">' + ic('lock', 20, 2) +
      '<input class="input ds-pin" id="ds-pin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="6" placeholder="Enter passcode" aria-describedby="ds-err"' + (msg ? ' aria-invalid="true"' : '') + '></span>' +
      '<span class="err si-ferr" id="ds-err" role="alert">' + (msg ? ic('alert', 16, 2.2) + esc(msg) : '') + '</span></div>' +
      '<button type="submit" class="btn btn-primary block si-go"' + (wait || DS.busy ? ' disabled' : '') + '>Unlock</button>' +
      '<button type="button" class="link si-online" data-act="dsOther">' + ic('lock', 18, 2.2) + 'Log in with password</button>' +
      '</form></section>';
    return '<div class="screen auth-screen auth-mos wc-screen">' + banner() + kiroMosaic(144) + '<div class="auth">' + card + '</div></div>';
  }
  var dsSigninBase = SCREENS.signin;
  SCREENS.signin = function () {
    if (!S.settings) return dsSigninBase();
    var why = dsGet('kiro-relogin');
    if (why && dsLinked()) {
      // This device's log-in ended: only the log-in screen, with the reason.
      UI.siOnline = true;
      if (!SI.msg && !SI.busy && SI.step === 'form') SI.note = DS_WHY[why] || '';
      return dsSigninBase();
    }
    if (UI.siOnline || UI.dsClassic || !dsPeople().length) return dsSigninBase();
    // Stay logged in (owner, 30 Dec 2026): reopening the app goes straight back in as the last person.
    // "Sign out" (to switch person) and "Log out of this device" end it; then the passcode screen shows.
    var stay = dsStayWho();
    if (stay) {
      var blocked = '';
      if (enterOutlet(stay) && attGateCheck(stay, function (m) { blocked = m || 'blocked'; }) && !blocked) {
        UI.user = { id: stay.id, name: stay.name, role: stay.role };
        UI.screen = homeFor(); UI.scrollTop = true;
        setTimeout(render, 0);
        return '<div class="screen"></div>';
      }
      dsSet('kiro-stay', null);
      DS.msg = blocked && blocked !== 'blocked' ? blocked : '';
    }
    return dsPassScreen();
  };
  function dsStayWho() {
    var id = dsGet('kiro-stay'); if (!id || UI.dsSwitch) return null;
    return loginStaff().filter(function (x) { return x.id === id; })[0] || null;
  }
  // Remember who is using this device, whenever someone is in.
  var dsRenderBase = render;
  render = function () {
    if (UI.user && UI.user.id && dsGet('kiro-stay') !== UI.user.id && staffById(UI.user.id)) dsSet('kiro-stay', UI.user.id);
    return dsRenderBase.apply(this, arguments);
  };
  ACT.dsOther = function () {
    DS.msg = '';
    if (dsLinked()) { UI.siOnline = true; SI.step = 'form'; SI.msg = ''; SI.note = ''; render(); var e = document.getElementById('si-who'); if (e) e.focus(); return; }
    UI.dsClassic = true; UI.signinWho = 'owner'; UI.ownerPwForce = true; render();   // a shop that is only on this device
  };
  // Back from the log-in card to the passcode (when the device is still logged in).
  var siLocalBase = ACT.siLocal;
  ACT.siLocal = function (el) { UI.dsClassic = false; return siLocalBase(el); };
  // The inline staffPin check (attendance, outlet) reports through sheetErr: show it on the passcode screen.
  var dsSheetErrBase = sheetErr;
  sheetErr = function (m) {
    if (UI.sheet && UI.sheet.dsInline) { DS.msg = m || ''; DS.busy = false; UI.sheet = null; render(); return; }
    return dsSheetErrBase(m);
  };
  function dsMatch(pin) {
    var list = dsPeople();
    return Promise.all(list.map(function (x) { return hashStaff(x.salt, pin, x.hash).then(function (h) { return h === x.hash ? x : null; }, function () { return null; }); }))
      .then(function (r) { return r.filter(Boolean); });
  }
  SUB.dsUnlock = function (form) {
    var pin = (form.querySelector('#ds-pin').value || '').replace(/\D/g, '');
    if (DS.busy) return;
    if (DS.wait > Date.now()) return render();
    if (!/^\d{4,6}$/.test(pin)) { DS.msg = 'Type your passcode (4 to 6 numbers).'; return render(); }
    DS.busy = true; DS.msg = '';
    dsMatch(pin).then(function (m) {
      DS.busy = false;
      if (!m.length) {
        DS.tries++;
        persist([auditOp('Wrong PIN', 'Passcode screen')]);
        if (DS.tries >= 5) { DS.tries = 0; DS.wait = Date.now() + 30000; setTimeout(function () { if (UI.screen === 'signin') render(); }, 30500); }
        DS.msg = 'That passcode is wrong. Try again.'; render();
        var i = document.getElementById('ds-pin'); if (i) i.focus();
        return;
      }
      if (m.length > 1) { DS.msg = 'Two people on this device have this passcode. The owner must give one of them a new passcode in Staff.'; return render(); }
      var who = m[0];
      DS.tries = 0;
      if (who.role === 'owner' && dsOwnerDue()) {
        DS.msg = ''; dsSet('kiro-relogin', 'month'); SI.step = 'form'; SI.msg = ''; render(); return;
      }
      UI.sheet = { name: 'staffPin', args: { id: who.id }, state: {}, inline: true, dsInline: true };
      SUB.staffPin({ querySelector: function () { return { value: pin }; } });
      setTimeout(function () { if (UI.sheet && UI.sheet.dsInline) UI.sheet = null; }, 1500);
    }, function (e) { DS.busy = false; DS.msg = e.message; render(); });
  };
  // A new passcode must not be the same as someone else's on this device (it says who is unlocking).
  var dsQuickBase = SUB.quickPin;
  SUB.quickPin = function (form) {
    var a = UI.sheet && UI.sheet.args, pin = (form.querySelector('#qp-pin').value || '');
    if (!/^\d{4,6}$/.test(pin)) return dsQuickBase(form);
    return dsMatch(pin).then(function (m) {
      if (m.some(function (x) { return !a || x.id !== a.id; })) return sheetErr('Someone on this device already uses this PIN. Choose another.');
      return dsQuickBase(form);
    });
  };

  // ---------- log out of this device (More, under Sign out) ----------
  ACT.dsLogout = function () {
    openSheet('confirm', { title: 'Log out of this device?', text: 'The next person logs in with their username or email and password. Bills on this device stay safe.', button: 'Log out',
      onYes: function () {
        ownClient().then(function (c) { return c.rpc('session_sign_out').then(function () {}, function () {}).then(function () { return c.auth.signOut({ scope: 'local' }); }); })
          .catch(function () {}).then(function () { dsEnd('signed_out'); });
      } });
  };
  var dsMoreBase = SCREENS.more;
  if (dsMoreBase) SCREENS.more = function () {
    var h = dsMoreBase.apply(this, arguments);
    if (!dsLinked() || h.indexOf('data-act="dsLogout"') >= 0) return h;
    var b = '<button class="mg-item mg-trow mg-danger" data-act="dsLogout" aria-label="Log out of this device" data-q="log out logout device"><span class="mg-li" aria-hidden="true">' + ic('lock', 24, 1.7) + '</span><span class="mg-tx"><span class="mg-l">Log out of this device</span></span><span class="mg-go" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span></button>';
    var i = h.indexOf('data-act="signOut"');
    if (i < 0) return h;
    var end = h.indexOf('</button>', i) + 9;
    return h.slice(0, end) + b + h.slice(end);
  };
  window.__kiroDs = { ds: DS, deviceId: dsDeviceId, check: dsCheck, why: DS_WHY };
  // Every Sign out comes back to the passcode screen (not the shop-only password form opened last time).
  var dsSignOutBase = ACT.signOut;
  ACT.signOut = function (el) { UI.dsClassic = false; DS.msg = ''; dsSet('kiro-stay', null); return dsSignOutBase(el); };
