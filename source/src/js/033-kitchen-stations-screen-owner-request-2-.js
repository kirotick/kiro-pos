  // ---------- Kitchen stations screen (owner request 2 Dec 2026) ----------
  function stationsAllowed() { return can('settings') && !(staffMode() && !(UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager'))); }
  SCREENS.stations = function () {
    setTop('surface');
    var list = stations(), cats = S.categories.slice().sort(function (a, b) { return a.sort - b.sort; });
    var rows = list.map(function (x, i) {
      var cs = cats.filter(function (c) { return stationOfCat(c.id) === x.id; });
      return '<div class="li st-row"><span class="st-ic" aria-hidden="true">' + ic(x.icon || 'pot', 22, 2.2) + '</span>' +
        '<span class="grow"><span class="t1">' + esc(x.name) + (i === 0 && list.length > 1 ? ' <span class="br-cur">Gets anything not ticked</span>' : '') + '</span>' +
        '<span class="t2">' + (cs.length ? esc(cs.map(function (c) { return c.name; }).join(', ')) : 'No menu categories yet') + '</span></span>' +
        '<span class="br-acts"><button class="btn btn-soft btn-sm" data-act="stationEdit" data-arg="' + esc(x.id) + '">Edit</button></span></div>';
    }).join('');
    var quick = list.length ? '' : '<div class="st-quick"><p class="t1" style="margin:0">Quick start</p><div class="chips">' + [['tiffin', 'Tiffin + Main kitchen'], ['juice', 'Kitchen + Juice bar'], ['bar', 'Kitchen + Bar'], ['three', 'Tiffin + Main + Juice bar']].map(function (q) {
      return '<button class="chip" data-act="stationQuick" data-arg="' + q[0] + '">' + esc(q[1]) + '</button>'; }).join('') + '</div></div>';
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Kitchen stations</h1></div>' +
      '<div class="content">' +
      '<div class="st-hero"><span class="st-hic" aria-hidden="true">' + ic('pot', 26, 2.2) + '</span><span><span class="t1">More than one kitchen?</span><span class="t2">Add each one, like Tiffin, Main kitchen or Juice bar, and tick the menu categories it makes. Each kitchen screen then shows only its own dishes, rings only for its own orders, and prints its own KOT slip.</span></span></div>' +
      (stationsAllowed() ? '<button class="btn btn-primary block" data-act="stationAdd">' + ic('plus', 20, 2.4) + 'Add a kitchen</button>' : '') + quick +
      (list.length ? '<div class="panel">' + rows + '</div>' : '<p class="t2" style="margin:0">Right now you have one kitchen: every dish goes to the same Kitchen screen.</p>') +
      (list.length === 1 ? '<p class="hint" style="margin:0">Add one more kitchen to split orders. With one, everything goes to it.</p>' : '') +
      '<p class="hint">How to use it: on each kitchen’s tablet or TV, open Kitchen and tap its name once. The device remembers it. ' +
      'At the counter, Print after sending a KOT gives one slip for each kitchen, with the kitchen’s name on top. ' +
      'A bill shows “Cooking” until every kitchen has marked its part ready.</p></div></div>';
  };
  function stationAdd(name, icon) { var x = { id: 'st-' + uid(), name: name, icon: icon || 'pot', cats: [] }; S.settings.stations = stations().concat([x]); return x; }
  ACT.stationQuick = function (el) {
    if (!stationsAllowed()) return toast('Only the owner or a manager can change kitchens.');
    var q = { tiffin: [['Main kitchen', 'pot'], ['Tiffin', 'plate']], juice: [['Kitchen', 'pot'], ['Juice bar', 'snow']], bar: [['Kitchen', 'pot'], ['Bar', 'snow']], three: [['Main kitchen', 'pot'], ['Tiffin', 'plate'], ['Juice bar', 'snow']] }[el.dataset.arg];
    if (!q || stations().length) return;
    q.forEach(function (x) { stationAdd(x[0], x[1]); });
    persist([kvOp('settings'), auditOp('Kitchen stations added', q.map(function (x) { return x[0]; }).join(', '))]);
    render(); toast('Kitchens added. Tap Edit on each one to tick the dishes it makes.');
  };
  ACT.stationAdd = function () { if (!stationsAllowed()) return toast('Only the owner or a manager can change kitchens.'); openSheet('stationEdit', {}); };
  ACT.stationEdit = function (el) { if (!stationsAllowed()) return toast('Only the owner or a manager can change kitchens.'); openSheet('stationEdit', { id: el.dataset.arg }); };
  SHEETS.stationEdit = function (a) {
    var x = a.id ? stationById(a.id) : null, cats = S.categories.slice().sort(function (p, q) { return p.sort - q.sort; });
    var icons = STATION_ICONS.map(function (ii, n) {
      var on = x ? (x.icon || 'pot') === ii[0] : n === 0;
      return '<label class="chip st-icon"><input class="sr" type="radio" name="st-icon" value="' + ii[0] + '"' + (on ? ' checked' : '') + '>' + ic(ii[0], 18, 2.2) + '<span>' + ii[1] + '</span></label>';
    }).join('');
    var rows = cats.map(function (c) {
      var mine = x && (x.cats || []).indexOf(c.id) >= 0, now = stations().length ? stationOfCat(c.id) : '';
      var note = mine ? '' : (now && (!x || now !== x.id) ? 'Now in ' + stationName(now) : '');
      return '<label class="li st-cat"><input type="checkbox" name="st-cat" value="' + esc(c.id) + '"' + (mine ? ' checked' : '') + '><span class="grow"><span class="t1">' + esc(c.name) + '</span>' + (note ? '<span class="t2">' + esc(note) + '</span>' : '') + '</span></label>';
    }).join('');
    return { autofocus: !x, title: x ? 'Edit ' + x.name : 'Add a kitchen', body: '<form class="form" data-submit="stationSave" novalidate>' +
      (x ? '<input type="hidden" id="st-id" value="' + esc(x.id) + '">' : '') +
      field('st-name', 'Kitchen name', '<input class="input" id="st-name" maxlength="30" autocomplete="off" value="' + esc(x ? x.name : '') + '" placeholder="Like Tiffin or Juice bar">') +
      '<div class="field"><span class="flabel">Icon</span><div class="chips st-icons">' + icons + '</div></div>' +
      '<div class="field"><span class="flabel">Menu categories this kitchen makes</span>' + (cats.length ? '<div class="panel st-cats">' + rows + '</div>' : '<p class="t2" style="margin:0">Add menu categories first (Menu screen).</p>') +
      '<span class="hint">Ticking a category here moves it from any other kitchen.</span></div>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">' + (x ? 'Save' : 'Add kitchen') + '</button>' +
      (x ? '<button class="btn btn-soft block st-del" type="button" data-act="stationDelAsk" data-arg="' + esc(x.id) + '">' + ic('trash', 18, 2.2) + 'Remove this kitchen</button>' : '') + '</form>' };
  };
  SUB.stationSave = function (form) {
    if (!stationsAllowed()) return sheetErr('Only the owner or a manager can change kitchens.');
    var idEl = form.querySelector('#st-id'), id = idEl ? idEl.value : '';
    var name = form.querySelector('#st-name').value.trim().slice(0, 30);
    var ico = form.querySelector('input[name="st-icon"]:checked'), icon = ico && STATION_ICONS.some(function (ii) { return ii[0] === ico.value; }) ? ico.value : 'pot';
    var picked = [].map.call(form.querySelectorAll('input[name="st-cat"]:checked'), function (c) { return c.value; }).filter(function (c) { return S.categories.some(function (q) { return q.id === c; }); });
    if (!name) return sheetErr('Type the kitchen name.');
    if (stations().some(function (q) { return q.id !== id && q.name.toLowerCase() === name.toLowerCase(); })) return sheetErr('You already have a kitchen with this name.');
    var x = id ? stationById(id) : null;
    if (id && !x) return closeSheet(true);
    if (!x) x = stationAdd(name, icon);
    x.name = name; x.icon = icon; x.cats = picked;
    stations().forEach(function (q) { if (q !== x) q.cats = (q.cats || []).filter(function (c) { return picked.indexOf(c) < 0; }); });
    persist([kvOp('settings'), auditOp(id ? 'Kitchen station changed' : 'Kitchen station added', name + (picked.length ? ': ' + picked.length + ' categories' : ''))]);
    closeSheet(true); render(); toast(id ? name + ' saved.' : name + ' added.');
  };
  ACT.stationDelAsk = function (el) { openSheet('stationDel', { id: el.dataset.arg }); };
  SHEETS.stationDel = function (a) {
    var x = stationById(a.id); if (!x) return { title: 'Kitchen', body: '' };
    var first = stations()[0], to = first && first.id !== x.id ? first.name : (stations()[1] ? stations()[1].name : 'the kitchen');
    return { title: 'Remove ' + x.name + '?', body: '<p style="margin:0">Its dishes will go to <b>' + esc(to) + '</b>. Orders already sent stay as they are.</p>' +
      '<button class="btn btn-danger block" data-act="stationDel" data-arg="' + esc(x.id) + '">Remove ' + esc(x.name) + '</button>' };
  };
  ACT.stationDel = function (el) {
    if (!stationsAllowed()) return toast('Only the owner or a manager can change kitchens.');
    var x = stationById(el.dataset.arg); if (!x) return closeSheet(true);
    S.settings.stations = stations().filter(function (q) { return q !== x; });
    if (UI.kdStation === x.id) { UI.kdStation = ''; try { localStorage.setItem('kiro.kdStation', ''); } catch (e) {} }
    persist([kvOp('settings'), auditOp('Kitchen station removed', x.name)]);
    closeSheet(true); render(); toast(x.name + ' removed.');
  };

  ACT.branchAdd = function () {
    if (branches().length >= branchLimit()) return openSheet('branchFull', {});
    openSheet('branchEdit', {});
  };
  ACT.branchEdit = function (el) { openSheet('branchEdit', { id: el.dataset.arg }); };
  SHEETS.branchEdit = function (a) {
    var b = a.id ? branches().filter(function (x) { return x.id === a.id; })[0] : null;
    return { autofocus: true, title: b ? 'Edit branch' : 'Add a branch', body: '<form class="form" data-submit="branchSave" novalidate>' +
      (b ? '<input type="hidden" id="br-id" value="' + esc(b.id) + '">' : '') +
      field('br-name', 'Branch name', '<input class="input" id="br-name" maxlength="40" autocomplete="off" value="' + esc(b ? b.name : '') + '" placeholder="Like MG Road or Kukatpally">') +
      field('br-addr', 'Address (optional)', '<input class="input" id="br-addr" maxlength="120" autocomplete="off" value="' + esc(b ? b.address : '') + '">', 'Printed on this branch’s bills.') +
      field('br-gstin', 'GSTIN (optional)', '<input class="input" id="br-gstin" maxlength="15" autocapitalize="characters" spellcheck="false" value="' + esc(b ? b.gstin : '') + '">', 'Only if this branch has its own GST number. Otherwise the main one is used.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">' + (b ? 'Save' : 'Add branch') + '</button></form>' };
  };
  SUB.branchSave = function (form) {
    if (!isOwner()) return sheetErr('Only the owner can change branches.');
    var idEl = form.querySelector('#br-id'), id = idEl ? idEl.value : '';
    var name = form.querySelector('#br-name').value.trim().slice(0, 40), addr = form.querySelector('#br-addr').value.trim().slice(0, 120);
    var gstin = form.querySelector('#br-gstin').value.trim().toUpperCase();
    if (!name) return sheetErr('Type the branch name.');
    if (branches().some(function (x) { return x.id !== id && x.name.toLowerCase() === name.toLowerCase(); })) return sheetErr('You already have a branch with this name.');
    if (gstin && !E.valid.gstin(gstin)) return sheetErr('A GSTIN has 15 characters, like 29ABCDE1234F1Z5.');
    var list = branches(), b;
    if (id) {
      b = list.filter(function (x) { return x.id === id; })[0]; if (!b) return closeSheet(true);
      b.name = name; b.address = addr; b.gstin = gstin;
      persist([kvOp('settings'), auditOp('Branch changed', name)]);
    } else {
      if (list.length >= branchLimit()) return sheetErr('Your ' + effPlan().name + ' plan allows ' + branchLimit() + ' branch' + (branchLimit() === 1 ? '' : 'es') + '.');
      var used = list.map(function (x) { return x.prefix; }), prefix = BRANCH_LETTERS.split('').filter(function (c) { return used.indexOf(c) < 0; })[0];
      b = { id: 'br-' + uid(), name: name, address: addr, gstin: gstin, prefix: prefix, createdAt: nowIso() };
      list.push(b);
      persist([kvOp('settings'), auditOp('Branch added', name + ', bills ' + prefix + '1')]);
    }
    closeSheet(true); render(); toast(id ? 'Branch saved.' : name + ' added. Tap “Use here” to bill for it on this device.');
  };
  SHEETS.branchFull = function () {
    var lim = branchLimit();
    return { title: 'Your plan is full', body: '<p style="margin:0">The ' + esc(effPlan().name) + ' plan allows ' + plural(lim, 'branch', 'branches') + '.</p>' +
      (effPlan().code === 'custom' ? '<p class="t2" style="margin:0">To add one more outlet, it is ' + INR_FMT.format(planByCode('custom').outletPaise / 100) + ' a year. Talk to us and we will add it.</p><button class="btn btn-primary block" data-act="planContact">Contact us</button>' : '') + (effPlan().code === 'custom' ? '' : '<p class="t2" style="margin:0">Basic and Pro are for one location. For more outlets, the Custom plan adds ' + INR_FMT.format(planByCode('custom').outletPaise / 100) + ' a year for each extra outlet.</p><button class="btn btn-primary block" data-act="planContact">Contact us</button>') };
  };
  ACT.branchUse = function (el) {
    var b = branches().filter(function (x) { return x.id === el.dataset.arg; })[0]; if (!b) return;
    var open = S.orders.filter(function (o) { return o.status === 'open' && o.lines.length && inBranch(o); }).length;
    S.settings.branchId = b.id; UI.brAll = false;
    persist([kvOp('settings'), auditOp('Device moved to branch', b.name)]);
    closeSheet(true); render();
    toast('This device now bills for ' + b.name + '.' + (open ? ' Open orders stay with the other branch.' : ''));
  };
  ACT.branchPick = function () { openSheet('branchPick', {}); };
  SHEETS.branchPick = function () {
    var cur = curBranch();
    return { title: 'Which branch?', body: '<div class="optlist">' + branches().map(function (b) {
      return '<button class="opt" data-act="branchUse" data-arg="' + b.id + '" aria-pressed="' + (b.id === cur.id) + '"><span>' + esc(b.name) + '</span>' + (b.id === cur.id ? ic('check', 18, 2.6) : '') + '</button>';
    }).join('') + '</div>' + (isOwner() ? '<button class="btn btn-soft block" data-act="goto" data-arg="branches">Manage branches</button>' : '') };
  };
  ACT.brScope = function (el) { UI.brAll = el.dataset.arg === 'all'; render(); };

  // ----- Screen lock and biometrics (v329) -----
  // The app covers itself with a lock screen after it sits idle, or when it is opened again after being left.
  // Unlock with the manager PIN (or the signed-in staff member's own PIN), or with Face ID / fingerprint.
  // Biometrics use the phone's own passkey check (WebAuthn): KIRO never sees the face or fingerprint, only
  // "the phone's owner confirmed". This is a device lock for the counter, not a login to the cloud.
  var LOCK_AFTER = [[1, '1 minute'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [0, 'Only when I leave the app']];
  function lockCfg() { var l = (S.settings && S.settings.lock) || {}; return { on: !!l.on, after: typeof l.after === 'number' ? l.after : 5, bio: l.bio || null }; }
  function lockSave(patch, what) {
    S.settings.lock = Object.assign({}, lockCfg(), patch);
    persist([kvOp('settings'), auditOp(what, '')]);
  }
  var LK = { el: null, on: false, pin: '', tries: 0, waitUntil: 0, msg: '', last: Date.now(), hiddenAt: 0 };
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function rnd(n) { var u = new Uint8Array(n); crypto.getRandomValues(u); return u; }
  function bioWord() { return /iPhone|iPad|Mac/.test(navigator.userAgent) ? 'Face ID' : 'fingerprint'; }
  function bioSupported() {
    if (!(window.PublicKeyCredential && navigator.credentials && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable)) return Promise.resolve(false);
    return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
  }
  function bioCheck() {
    var c = lockCfg();
    if (!c.bio) return Promise.reject(new Error('none'));
    return navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(c.bio) }], userVerification: 'required', timeout: 60000 } })
      .then(function (cred) { if (!cred || b64(cred.rawId) !== c.bio) throw new Error('mismatch'); return true; });
  }
  function bioError(e) {
    var n = e && e.name;
    if (n === 'NotAllowedError') return bioWord() + ' was cancelled or is not allowed here. Use your PIN.';
    if (n === 'SecurityError') return bioWord() + ' only works when KIRO runs on its own website. Use your PIN.';
    return bioWord() + ' did not work. Use your PIN.';
  }
  function lockNow(why) {
    if (!S.settings || !S.settings.pin.hash || LK.on) return;
    LK.on = true; LK.pin = ''; LK.msg = ''; lockPaint();
    if (why !== 'start' && lockCfg().bio) setTimeout(lockBio, 350); // offer Face ID right away
  }
  function lockOpen() {
    LK.on = false; LK.pin = ''; LK.tries = 0; LK.last = Date.now();
    if (LK.el) { LK.el.classList.add('lk-out'); var el = LK.el; setTimeout(function () { el.remove(); }, 260); LK.el = null; }
  }
  function lockBio() {
    if (!LK.on) return;
    bioCheck().then(function () { lockOpen(); }).catch(function (e) { if (e && e.message === 'none') return; LK.msg = bioError(e); lockPaint(); });
  }
  function lockTry() {
    var pin = LK.pin; LK.pin = '';
    if (Date.now() < LK.waitUntil) { lockPaint(); return; }
    var who = UI.user && staffMode() ? staffById(UI.user.id) : null;
    Promise.all([hashPin(pin, S.settings.pin.hash), who && who.hash ? hashStaff(who.salt, pin, who.hash) : Promise.resolve(null)]).then(function (h) {
      if (h[0] === S.settings.pin.hash || (h[1] && h[1] === who.hash)) return lockOpen();
      LK.tries++;
      if (LK.tries >= 5) { LK.waitUntil = Date.now() + 30000; LK.tries = 0; LK.msg = 'Too many wrong PINs. Wait 30 seconds.'; persist([auditOp('Screen lock: 5 wrong PINs', '')]); setTimeout(lockPaint, 30500); }
      else LK.msg = 'Wrong PIN. Try again.';
      lockPaint(true);
    }).catch(function (e) { LK.msg = e.message; lockPaint(); });
  }
  function lockPaint(shake) {
    if (!LK.on) return;
    if (!LK.el) {
      LK.el = document.createElement('div'); LK.el.id = 'kiro-lock'; LK.el.setAttribute('role', 'dialog'); LK.el.setAttribute('aria-modal', 'true'); LK.el.setAttribute('aria-label', 'KIRO is locked');
      document.body.appendChild(LK.el);
      LK.el.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-lk]'); if (!b) return;
        var k = b.getAttribute('data-lk');
        if (k === 'bio') return lockBio();
        if (k === 'del') LK.pin = LK.pin.slice(0, -1);
        else if (/^\d$/.test(k) && LK.pin.length < 6 && Date.now() >= LK.waitUntil) { LK.pin += k; LK.msg = ''; }
        lockPaint();
        if (LK.pin.length >= 4 && k !== 'del') { clearTimeout(LK.t); LK.t = setTimeout(function () { if (LK.pin.length >= 4) lockTry(); }, LK.pin.length === 6 ? 0 : 900); }
      });
      document.addEventListener('keydown', function (e) {
        if (!LK.on) return;
        if (/^\d$/.test(e.key) && LK.pin.length < 6) { LK.pin += e.key; LK.msg = ''; lockPaint(); }
        else if (e.key === 'Backspace') { LK.pin = LK.pin.slice(0, -1); lockPaint(); }
        else if (e.key === 'Enter' && LK.pin.length >= 4) lockTry();
        e.stopPropagation(); e.preventDefault();
      }, true);
    }
    var c = lockCfg(), wait = Math.max(0, Math.ceil((LK.waitUntil - Date.now()) / 1000));
    var dots = ''; for (var i = 0; i < 6; i++) dots += '<i class="' + (i < LK.pin.length ? 'on' : '') + (i >= 4 ? ' lk-opt' : '') + '"></i>';
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', c.bio ? 'bio' : '', '0', 'del'].map(function (k) {
      if (!k) return '<span></span>';
      if (k === 'bio') return '<button type="button" class="lk-k lk-bio" data-lk="bio" aria-label="Unlock with ' + bioWord() + '">' + ic('finger', 30, 1.8) + '</button>';
      if (k === 'del') return '<button type="button" class="lk-k lk-del" data-lk="del" aria-label="Delete">' + ic('back', 26, 2.2) + '</button>';
      return '<button type="button" class="lk-k" data-lk="' + k + '">' + k + '</button>';
    }).join('');
    var who = UI.user && staffMode() ? UI.user.name : (S.settings.shop.name || 'KIRO');
    LK.el.innerHTML = '<div class="lk-box"><img class="lk-logo" src="' + KIRO_MARK_SRC + '" alt="">' +
      '<p class="lk-who">' + esc(who) + '</p><h2 class="lk-h">Enter your PIN</h2>' +
      '<div class="lk-dots' + (shake ? ' lk-shake' : '') + '" aria-label="' + LK.pin.length + ' digits typed">' + dots + '</div>' +
      '<p class="lk-msg" role="alert">' + esc(wait ? 'Too many wrong PINs. Wait ' + wait + ' seconds.' : LK.msg) + '</p>' +
      '<div class="lk-pad">' + keys + '</div>' +
      (c.bio ? '<button type="button" class="lk-bio-l" data-lk="bio">Use ' + bioWord() + '</button>' : '') + '</div>';
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) { document.addEventListener(t, function () { if (!LK.on) LK.last = Date.now(); }, { passive: true, capture: true }); });
  setInterval(function () { var c = lockCfg(); if (c.on && c.after > 0 && !LK.on && Date.now() - LK.last > c.after * 60000) lockNow('idle'); }, 10000);
  document.addEventListener('visibilitychange', function () {
    var c = lockCfg(); if (!c.on) return;
    if (document.hidden) { LK.hiddenAt = Date.now(); if (c.after === 0) lockNow('leave'); }
    else if (LK.hiddenAt && c.after > 0 && Date.now() - LK.hiddenAt > c.after * 60000) lockNow('return');
  });
  ACT.lockNow = function () { if (!S.settings.pin.hash) return toast('Set a manager PIN first.'); lockNow('button'); };
  ACT.lockToggle = function () {
    if (!isOwner()) return toast('Only the owner can change the screen lock.');
    if (!S.settings.pin.hash) { toast('Set a manager PIN first. It unlocks the screen.'); return go('pinSetup'); }
    var on = !lockCfg().on; lockSave({ on: on }, on ? 'Screen lock turned on' : 'Screen lock turned off'); render();
  };
  ACT.lockAfter = function (el) { if (!isOwner()) return; lockSave({ after: +el.dataset.arg }, 'Screen lock time changed'); render(); };
  ACT.bioOn = function () {
    if (!isOwner()) return toast('Only the owner can set up ' + bioWord() + '.');
    if (!S.settings.pin.hash) { toast('Set a manager PIN first.'); return go('pinSetup'); }
    var name = (S.settings.shop.name || 'KIRO').slice(0, 60);
    bioSupported().then(function (ok) {
      if (!ok) throw { name: 'NoSupport' };
      return navigator.credentials.create({ publicKey: {
        challenge: rnd(32), rp: { name: 'KIRO' }, user: { id: rnd(16), name: name, displayName: name },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } });
    }).then(function (cred) {
      lockSave({ bio: b64(cred.rawId), on: true }, bioWord() + ' unlock turned on'); render(); toast(bioWord() + ' is on. The screen lock is on too.');
    }).catch(function (e) {
      UI.bioMsg = e && e.name === 'NoSupport' ? 'This phone or browser has no ' + bioWord() + ' for websites here. It works when KIRO runs on its own website. The PIN still locks the screen.' : bioError(e).replace(' Use your PIN.', '');
      render();
    });
  };
  ACT.bioOff = function () { if (!isOwner()) return; lockSave({ bio: null }, bioWord() + ' unlock turned off'); render(); toast(bioWord() + ' is off. The PIN still unlocks.'); };
  SCREENS.lockSetup = function () {
    setTop('surface');
    var c = lockCfg(), pin = !!S.settings.pin.hash;
    var row = function (k) { return '<button class="li" data-act="lockAfter" data-arg="' + k[0] + '" role="radio" aria-checked="' + (c.after === k[0]) + '"><span class="grow"><span class="t1">' + k[1] + '</span></span>' + (c.after === k[0] ? '<span class="lk-tick">' + ic('check', 20, 2.6) + '</span>' : '') + '</button>'; };
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Screen lock</h1></div>' +
      '<div class="content form">' +
      (pin ? '' : '<div class="card"><p class="t1" style="margin:0">Set a manager PIN first</p><p class="t2" style="margin:4px 0 12px">The PIN unlocks the screen.</p><button class="btn btn-primary block" data-act="goto" data-arg="pinSetup">Set PIN</button></div>') +
      '<div class="panel"><button class="li" data-act="lockToggle" role="switch" aria-checked="' + c.on + '"><span class="aic" aria-hidden="true">' + ic('lock', 22) + '</span><span class="grow"><span class="t1">Lock the screen</span><span class="t2">Ask for the PIN after KIRO is left alone</span></span><span class="sw' + (c.on ? ' on' : '') + '" aria-hidden="true"><i></i></span></button></div>' +
      (c.on ? '<h2 class="se-h">Lock after</h2><div class="panel" role="radiogroup">' + LOCK_AFTER.map(row).join('') + '</div>' : '') +
      '<h2 class="se-h">' + bioWord() + '</h2><div class="panel">' +
      (c.bio ? '<div class="li"><span class="aic good" aria-hidden="true">' + ic('finger', 22, 2) + '</span><span class="grow"><span class="t1">' + bioWord() + ' is on</span><span class="t2">Unlock with your face or finger instead of typing the PIN</span></span><button class="btn btn-soft btn-sm" data-act="bioOff">Turn off</button></div>'
        : '<button class="li" data-act="bioOn"><span class="aic" aria-hidden="true">' + ic('finger', 22, 2) + '</span><span class="grow"><span class="t1">Use ' + bioWord() + '</span><span class="t2">Unlock with your face or finger. The PIN still works.</span></span>' + ic('back', 18, 2.4).replace('<svg', '<svg style="transform:rotate(180deg)"') + '</button>') + '</div>' +
      (UI.bioMsg ? '<p class="hint lk-note" role="alert">' + esc(UI.bioMsg) + '</p>' : '') +
      (pin ? '<button class="btn btn-soft block" data-act="lockNow">' + ic('lock', 20, 2) + 'Lock now</button>' : '') +
      '<p class="hint" style="margin:0">' + bioWord() + ' is checked by the phone itself. KIRO never sees or stores your face or fingerprint.</p></div></div>' + navHtml('more');
  };
  ACT.histKind = function (el) { UI.histKind = el.dataset.arg; render(); };
  INP.histFind = function (el) { UI.histFind = el.value; var p = el.selectionStart; render(); var n = document.getElementById('hist-find'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (e) { /* ok */ } } };
  ACT.histFilters = function () { UI.histShowKinds = !UI.histShowKinds; render(); };
  // Plan locks on actions (screens are locked in go()). Wrapped here, after every action is defined.
  [['partnerNew', 'partner'], ['stockOutPick', 'stockMove'], ['stockMove', 'stockMove'], ['dayReport', 'dayReport'], ['dayShare', 'dayReport'], ['daySave', 'dayReport']].forEach(function (w) {
    var orig = ACT[w[0]]; if (!orig) return;
    ACT[w[0]] = function () { if (!featOK(w[1])) return planLock(w[1]); return orig.apply(this, arguments); };
  });
  document.addEventListener('input', function (ev) {
    if (ev.target && ev.target.id === 'gs-q') {
      var box = document.getElementById('gs-res');
      if (box) { box.innerHTML = searchResults(ev.target.value); if (window.KiroI18N) KiroI18N.apply(box); }
    }
  });
  document.addEventListener('keydown', function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'k' || ev.key === 'K') && S.settings && NO_CHROME.indexOf(UI.screen) < 0) {
      ev.preventDefault();
      ACT.searchOpen();
      return;
    }
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'gs-q') {
      var first = document.querySelector('#gs-res .li');
      if (first) { ev.preventDefault(); first.click(); }
    }
  });
  document.addEventListener('click', function (ev) {
    if (!UI.profileOpen) return;
    var t = ev.target;
    if (t && t.closest && (t.closest('.dprofile'))) return;
    UI.profileOpen = false;
    render();
  }, true);

  // A small help mark beside complex labels. Shows on hover and on keyboard focus.
  function tip(text) {
    return ' <span class="tip" tabindex="0" role="note" aria-label="Help: ' + esc(text) + '" data-tip="' + esc(text) + '">i</span>';
  }
