  // ---------- Chains: outlets by country and state, who works where, outlet finder on sign-in (owner request 17 Dec 2026) ----------
  // Every outlet has a country, a state (or province / emirate), a short code and the name the company uses for it.
  // The company chooses its own word for an outlet (Outlet, Branch, Store, Restaurant …); sign-in and menus use it.
  // Each person works at: all outlets, whole countries, whole states, or chosen outlets. The owner works everywhere.
  // A device can be pinned to one outlet so its sign-in opens straight to that outlet.
  // Today this all lives on one device; with the online database the same rules move to the server (stage: multi-outlet).
  var OUTLET_WORDS = [['Outlet', 'Outlets'], ['Branch', 'Branches'], ['Store', 'Stores'], ['Restaurant', 'Restaurants'], ['Shop', 'Shops'],
    ['Café', 'Cafés'], ['Kitchen', 'Kitchens'], ['Salon', 'Salons'], ['Clinic', 'Clinics'], ['Pharmacy', 'Pharmacies'], ['Showroom', 'Showrooms']];
  function oWord(many) { var w = (S.settings && S.settings.outletWord) || 'Outlet'; var m = OUTLET_WORDS.filter(function (x) { return x[0] === w; })[0] || OUTLET_WORDS[0]; return many ? m[1] : m[0]; }
  function oword(many) { return oWord(many).toLowerCase(); }
  var IN_STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
    'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
    'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
    'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'];
  var AE_STATES = ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'];
  function stateWord(cc) { return cc === 'AE' ? 'Emirate' : cc === 'CA' ? 'Province' : cc === 'GB' ? 'Region' : 'State'; }
  function brCountry(b) { return (b && b.country) || ccode(); }
  function brState(b) { return (b && b.state) || ''; }
  function brCode(b) { return (b && b.code) || ''; }
  function countryName(cc) { return (COUNTRY[cc] || {}).name || cc; }
  function brById(id) { return branches().filter(function (b) { return b.id === id; })[0] || null; }
  function brLine(b) { return [brCode(b), brState(b), branches().some(function (x) { return brCountry(x) !== brCountry(b); }) ? countryName(brCountry(b)) : ''].filter(Boolean).join(' · '); }
  function brMatch(b, q) { q = String(q || '').trim().toLowerCase(); if (!q) return true; return [b.name, brCode(b), brState(b), countryName(brCountry(b)), b.address].join(' ').toLowerCase().indexOf(q) >= 0; }
  // countries → states → outlets, sorted, for lists
  function brTree(list) {
    var t = {};
    list.forEach(function (b) { var c = brCountry(b), s = brState(b) || 'Not set'; t[c] = t[c] || {}; (t[c][s] = t[c][s] || []).push(b); });
    return Object.keys(t).sort(function (a, b) { return countryName(a).localeCompare(countryName(b)); }).map(function (c) {
      return { cc: c, states: Object.keys(t[c]).sort(function (a, b) { return a === 'Not set' ? 1 : b === 'Not set' ? -1 : a.localeCompare(b); }).map(function (s) {
        return { name: s, list: t[c][s].sort(function (x, y) { return x.name.localeCompare(y.name); }) };
      }) };
    });
  }

  // ----- who works where -----
  // st.access: missing = everywhere (shops from before, one-outlet shops). { all, areas: ['IN', 'IN|Karnataka'], branches: [ids] }
  function canWorkAt(st, b) {
    if (!st || !b) return false;
    if (st.role === 'owner' || !st.access || st.access.all) return true;
    var a = st.access, c = brCountry(b);
    return (a.branches || []).indexOf(b.id) >= 0 || (a.areas || []).indexOf(c) >= 0 || (a.areas || []).indexOf(c + '|' + brState(b)) >= 0;
  }
  function workOutlets(st) { return branches().filter(function (b) { return canWorkAt(st, b); }); }
  function workSummary(st) {
    if (!st) return '';
    if (st.role === 'owner' || !st.access || st.access.all) return 'All ' + oword(true);
    var a = st.access, parts = (a.areas || []).map(function (k) { var p = k.split('|'); return p[1] ? 'All of ' + p[1] : 'All of ' + countryName(p[0]); })
      .concat((a.branches || []).map(function (id) { var b = brById(id); return b ? b.name : ''; }).filter(Boolean));
    var n = workOutlets(st).length;
    if (!parts.length) return 'No ' + oword() + ' yet';
    return (parts.length > 3 ? parts.slice(0, 3).join(', ') + ' and ' + (parts.length - 3) + ' more' : parts.join(', ')) + ' (' + plural(n, oword(), oword(true)) + ')';
  }
  function curStaff() { return UI.user ? staffById(UI.user.id) : null; }
  // Who may set where someone works: the owner for anyone; a manager for cashiers, captains and kitchen staff, and
  // only inside the outlets the manager works at.
  function canSetWork(st) {
    if (!st || st.role === 'owner') return false;
    if (isOwner()) return true;
    return can('staff') && ['cashier', 'waiter', 'kitchen', 'member'].indexOf(st.role) >= 0;
  }

  // ----- the outlet this sign-in is for -----
  function pinnedOutlet() { var id = S.settings && S.settings.pinBranch; return id ? brById(id) : null; }
  function siOutlet() { return (UI.siBranch && brById(UI.siBranch)) || pinnedOutlet() || null; }
  // The name + PIN list (old shops) shows only people who have a PIN and work at the chosen outlet.
  function pinListStaff() {
    var b = multiBranch() ? siOutlet() : null;
    return loginStaff().filter(function (x) { return x.hash && (!b || canWorkAt(x, b)); });
  }

  // Outlet finder shown above the sign-in form when the shop has more than one outlet and nothing is chosen yet.
  function outletFinder() {
    var list = branches(), tree = brTree(list), q = UI.siFind || '', cc = UI.siCountry || (tree.length === 1 ? tree[0].cc : ''), stn = UI.siState || '';
    var head = '<div class="auth-head"><h1 tabindex="-1">Find your ' + oword() + '</h1><p class="t2">' + esc(S.settings.shop.name) + ' · ' + plural(list.length, oword(), oword(true)) + '</p></div>';
    var search = '<label class="of-search"><span class="sr-only">Search by name, code or ' + stateWord(cc || ccode()).toLowerCase() + '</span>' + ic('search', 20, 2.2) +
      '<input class="input" id="of-find" data-in="ofFind" autocomplete="off" value="' + esc(q) + '" placeholder="Search name, code or ' + stateWord(cc || ccode()).toLowerCase() + '"></label>';
    var body = '';
    if (q.trim()) {
      var hits = list.filter(function (b) { return brMatch(b, q); }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      body = hits.length ? '<div class="of-list">' + hits.slice(0, 40).map(ofCard).join('') + '</div>' + (hits.length > 40 ? '<p class="hint">Showing 40 of ' + hits.length + '. Type more to narrow it.</p>' : '')
        : '<p class="of-none">No ' + oword() + ' matches “' + esc(q) + '”. Check the spelling or ask your manager for the ' + oword() + ' code.</p>';
    } else if (!cc) {
      body = '<p class="of-step">Country</p><div class="of-grid">' + tree.map(function (c) {
        var n = c.states.reduce(function (s, x) { return s + x.list.length; }, 0);
        return '<button type="button" class="of-tile" data-act="ofCountry" data-arg="' + c.cc + '"><span class="of-t">' + esc(countryName(c.cc)) + '</span><span class="of-n">' + plural(n, oword(), oword(true)) + ' · ' + plural(c.states.length, stateWord(c.cc).toLowerCase(), stateWord(c.cc).toLowerCase() + 's') + '</span></button>';
      }).join('') + '</div>';
    } else {
      var C = tree.filter(function (x) { return x.cc === cc; })[0] || tree[0];
      var crumbs = '<div class="of-crumbs">' + (tree.length > 1 ? '<button type="button" class="of-crumb" data-act="ofCountry" data-arg="">' + ic('back', 16, 2.4) + 'All countries</button>' : '') +
        (stn ? '<button type="button" class="of-crumb" data-act="ofState" data-arg="">' + (tree.length > 1 ? '' : ic('back', 16, 2.4)) + esc(countryName(C.cc)) + '</button>' : '') + '</div>';
      var S1 = stn ? C.states.filter(function (x) { return x.name === stn; })[0] : null;
      if (!S1 && C.states.length === 1) S1 = C.states[0];
      if (S1) body = crumbs + '<p class="of-step">' + esc(S1.name === 'Not set' ? stateWord(C.cc) + ' not set' : S1.name) + '</p><div class="of-list">' + S1.list.map(ofCard).join('') + '</div>';
      else body = crumbs + '<p class="of-step">' + esc(stateWord(C.cc)) + ' in ' + esc(countryName(C.cc)) + '</p><div class="of-grid">' + C.states.map(function (s) {
        return '<button type="button" class="of-tile" data-act="ofState" data-arg="' + esc(s.name) + '"><span class="of-t">' + esc(s.name === 'Not set' ? stateWord(C.cc) + ' not set' : s.name) + '</span><span class="of-n">' + plural(s.list.length, oword(), oword(true)) + '</span></button>';
      }).join('') + '</div>';
    }
    return head + search + '<div id="of-body">' + body + '</div>';
  }
  function ofCard(b) {
    return '<button type="button" class="of-card" data-act="ofPick" data-arg="' + b.id + '"><span class="of-ic" aria-hidden="true">' + ic('store', 22, 2) + '</span>' +
      '<span class="grow"><span class="of-t">' + esc(b.name) + '</span><span class="of-n">' + esc(brLine(b) || 'Bills ' + b.prefix + '1/…') + '</span></span>' + ic('chevron', 18, 2.4) + '</button>';
  }
  // The chosen outlet, shown above the mobile + password fields, with Pin and Change.
  function outletChip() {
    var b = siOutlet(); if (!b) return '';
    var pinned = S.settings.pinBranch === b.id;
    return '<div class="of-chosen"><span class="of-ic" aria-hidden="true">' + ic('store', 22, 2) + '</span><span class="grow"><span class="of-k">' + esc(oWord()) + '</span>' +
      '<span class="of-t">' + esc(b.name) + '</span><span class="of-n">' + esc(brLine(b) || '') + '</span></span>' +
      '<span class="of-btns"><button type="button" class="of-pin' + (pinned ? ' on' : '') + '" data-act="ofPin" aria-pressed="' + pinned + '">' + ic('pin', 16, 2.4) + (pinned ? 'Pinned' : 'Pin') + '</button>' +
      '<button type="button" class="of-change" data-act="ofChange">Change</button></span></div>' +
      (pinned ? '' : '<p class="of-tip">Tap <b>Pin</b> so this device always opens ' + esc(b.name) + ' sign-in.</p>');
  }
  INP.ofFind = function (el) {
    UI.siFind = el.value;
    var box = document.getElementById('of-body'); if (!box) return;
    var tmp = document.createElement('div'); tmp.innerHTML = outletFinder(); var nb = tmp.querySelector('#of-body'); if (nb) box.innerHTML = nb.innerHTML;
  };
  ACT.ofCountry = function (el) { UI.siCountry = el.dataset.arg; UI.siState = ''; UI.siFind = ''; render(); };
  ACT.ofState = function (el) { UI.siState = el.dataset.arg; UI.siFind = ''; render(); };
  ACT.ofPick = function (el) { UI.siBranch = el.dataset.arg; UI.siFind = ''; UI.pwMsg = ''; render(); setTimeout(function () { var m = document.getElementById('pw-mobile'); if (m) m.focus(); }, 60); };
  ACT.ofChange = function () { UI.siBranch = null; UI.siChanging = true; UI.pwMsg = ''; render(); };
  ACT.ofPin = function () {
    var b = siOutlet(); if (!b) return;
    var on = S.settings.pinBranch === b.id;
    S.settings.pinBranch = on ? null : b.id;
    persist([kvOp('settings'), auditOp(on ? 'Device unpinned' : 'Device pinned to ' + oword(), b.name + (brCode(b) ? ' (' + brCode(b) + ')' : ''))]);
    render(); toast(on ? 'Unpinned. This device will ask which ' + oword() + ' each time.' : 'Pinned. This device opens ' + b.name + ' sign-in from now on.');
  };
  // Does the sign-in screen need the finder first?
  function needFinder() { return multiBranch() && (!siOutlet() || UI.siChanging && !UI.siBranch); }

  // After the password is right: is this person allowed at the chosen outlet? Moves the device there if so.
  function enterOutlet(who) {
    if (!multiBranch()) return true;
    var b = siOutlet(); if (!b) return false;
    if (!canWorkAt(who, b)) return false;
    if (S.settings.branchId !== b.id) { S.settings.branchId = b.id; persist([kvOp('settings')]); }
    UI.siBranch = null; UI.siChanging = false; UI.brAll = false;
    return true;
  }

  // ----- choosing outlets after sign-in: only the ones you work at -----
  var branchUseBase = ACT.branchUse;
  ACT.branchUse = function (el) {
    var b = brById(el.dataset.arg), me = curStaff();
    if (b && me && !canWorkAt(me, b)) return toast('You are not set up for ' + b.name + '. Ask the owner.');
    return branchUseBase(el);
  };
  SHEETS.branchPick = function () {
    var cur = curBranch(), me = curStaff(), mine = branches().filter(function (b) { return !me || canWorkAt(me, b); });
    var q = UI.bpFind || '';
    var rows = mine.filter(function (b) { return brMatch(b, q); }).slice(0, 60).map(function (b) {
      return '<button class="opt" data-act="branchUse" data-arg="' + b.id + '" aria-pressed="' + (b.id === cur.id) + '"><span><b>' + esc(b.name) + '</b><span class="t2" style="display:block">' + esc(brLine(b)) + '</span></span>' + (b.id === cur.id ? ic('check', 18, 2.6) : '') + '</button>';
    }).join('');
    return { title: 'Which ' + oword() + '?', body: (mine.length > 8 ? '<label class="of-search">' + ic('search', 20, 2.2) + '<input class="input" id="bp-find" data-in="bpFind" autocomplete="off" value="' + esc(q) + '" placeholder="Search name, code or ' + stateWord(ccode()).toLowerCase() + '"></label>' : '') +
      '<div class="optlist" id="bp-list">' + rows + '</div>' + (isOwner() ? '<button class="btn btn-soft block" data-act="goto" data-arg="branches">Manage ' + oword(true) + '</button>' : '') };
  };
  INP.bpFind = function (el) { UI.bpFind = el.value; var l = document.getElementById('bp-list'); if (!l) return; var t = document.createElement('div'); t.innerHTML = SHEETS.branchPick().body; var n = t.querySelector('#bp-list'); if (n) l.innerHTML = n.innerHTML; };

  // ----- add / edit an outlet: country, state, code -----
  var branchEditBase = SHEETS.branchEdit;
  SHEETS.branchEdit = function (a) {
    var r = branchEditBase(a), b = a.id ? brById(a.id) : null, cc = b ? brCountry(b) : (UI.brLastCountry || ccode());
    var opts = Object.keys(COUNTRY).filter(function (c) { return c !== 'ZZ'; }).map(function (c) { return '<option value="' + c + '"' + (c === cc ? ' selected' : '') + '>' + esc(countryName(c)) + '</option>'; }).join('');
    var lst = cc === 'IN' ? IN_STATES : cc === 'AE' ? AE_STATES : [];
    var extra = '<div class="row2">' + field('br-country', 'Country', '<select class="input" id="br-country" data-ch="brCountry">' + opts + '</select>') +
      field('br-state', stateWord(cc), '<input class="input" id="br-state" list="br-states" maxlength="40" autocomplete="off" value="' + esc(b ? brState(b) : (UI.brLastState || '')) + '"><datalist id="br-states">' + lst.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist>') + '</div>' +
      field('br-code', esc(oWord()) + ' code', '<input class="input" id="br-code" maxlength="12" autocapitalize="characters" spellcheck="false" autocomplete="off" value="' + esc(b ? brCode(b) : '') + '" placeholder="Like BLR-014">', 'Short and unique. Staff search by it at sign-in.');
    r.title = b ? 'Edit ' + oword() : 'Add ' + (/^[aeiou]/i.test(oWord()) ? 'an ' : 'a ') + oword();
    r.body = r.body.replace("'Branch name'", '').replace('>Branch name<', '>' + esc(oWord()) + ' name<').replace('<span class="err" id="sheet-err"', extra + '<span class="err" id="sheet-err"').replace('>Add branch<', '>Add ' + esc(oword()) + '<');
    return r;
  };
  CH.brCountry = function (el) {
    var cc = el.value, lst = cc === 'IN' ? IN_STATES : cc === 'AE' ? AE_STATES : [];
    var dl = document.getElementById('br-states'); if (dl) dl.innerHTML = lst.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('');
    var lab = document.querySelector('label[for="br-state"]'); if (lab) lab.textContent = stateWord(cc);
  };
  var branchSaveBase = SUB.branchSave;
  SUB.branchSave = function (form) {
    var idEl = form.querySelector('#br-id'), id = idEl ? idEl.value : '';
    var cc = (form.querySelector('#br-country') || {}).value || ccode();
    var st = ((form.querySelector('#br-state') || {}).value || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    var code = ((form.querySelector('#br-code') || {}).value || '').trim().toUpperCase().replace(/\s+/g, '-');
    var name = form.querySelector('#br-name').value.trim();
    if (!COUNTRY[cc]) return sheetErr('Choose the country.');
    if (code && !/^[A-Z0-9][A-Z0-9-]{0,11}$/.test(code)) return sheetErr('Use letters, numbers and - in the code, like BLR-014.');
    if (code && branches().some(function (x) { return x.id !== id && brCode(x) === code; })) return sheetErr('Another ' + oword() + ' already uses the code ' + code + '.');
    if (cc === 'IN' && st) { var m = IN_STATES.filter(function (s) { return s.toLowerCase() === st.toLowerCase(); })[0]; if (!m) return sheetErr('Choose the state from the list, like Karnataka.'); st = m; }
    var before = branches().length;
    branchSaveBase(form);
    if (UI.sheet) return;   // the base form refused (its message is showing)
    var b = id ? brById(id) : (branches().length > before ? branches()[branches().length - 1] : null);
    if (!b || b.name !== name.slice(0, 40)) b = branches().filter(function (x) { return x.name === name.slice(0, 40); })[0];
    if (!b) return;
    b.country = cc; b.state = st; b.code = code;
    UI.brLastCountry = cc; UI.brLastState = st;
    persist([kvOp('settings')]); render();
  };

  // ----- the Outlets screen, grouped by country and state, with search and the company's own word -----
  SCREENS.branches = function () {
    setTop('surface');
    var cur = curBranch(), list = branches(), lim = branchLimit(), q = UI.brFind || '';
    var tree = brTree(list.filter(function (b) { return brMatch(b, q); }));
    var row = function (b) {
      var on = b.id === cur.id, pin = S.settings.pinBranch === b.id;
      return '<div class="li br-row' + (on ? ' on' : '') + '"><span class="aic" aria-hidden="true">' + ic('store', 22) + '</span>' +
        '<span class="grow"><span class="t1">' + esc(b.name) + (on ? ' <span class="br-cur">In use on this device</span>' : '') + (pin ? ' <span class="br-cur br-pin">' + ic('pin', 12, 2.6) + 'Pinned</span>' : '') + '</span>' +
        '<span class="t2">' + esc([brCode(b), b.address, b.gstin ? 'GSTIN ' + b.gstin : ''].filter(Boolean).join(' · ') || 'No address yet') + ' · Bills ' + esc(b.prefix) + '1/…</span></span>' +
        '<span class="br-acts">' + (on ? '' : '<button class="btn btn-soft btn-sm" data-act="branchUse" data-arg="' + b.id + '">Use here</button>') +
        '<button class="btn btn-soft btn-sm" data-act="branchEdit" data-arg="' + b.id + '">Edit</button></span></div>';
    };
    var groups = tree.map(function (c) {
      return (tree.length > 1 || list.some(function (b) { return brCountry(b) !== ccode(); }) ? '<h2 class="br-cty">' + esc(countryName(c.cc)) + '</h2>' : '') + c.states.map(function (s) {
        return '<div class="br-grp"><p class="br-st">' + esc(s.name === 'Not set' ? stateWord(c.cc) + ' not set' : s.name) + ' <span>' + s.list.length + '</span></p><div class="panel">' + s.list.map(row).join('') + '</div></div>';
      }).join('');
    }).join('');
    var word = isOwner() ? '<div class="field"><label class="flabel" for="br-word">What do you call each place?</label><select class="input" id="br-word" data-ch="brWord">' +
      OUTLET_WORDS.map(function (w) { return '<option' + (w[0] === oWord() ? ' selected' : '') + '>' + w[0] + '</option>'; }).join('') + '</select><span class="hint">Used on sign-in and menus: “Find your ' + oword() + '”.</span></div>' : '';
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>' + esc(oWord(true)) + '</h1></div>' +
      '<div class="content"><button class="btn btn-primary block" data-act="branchAdd">' + ic('plus', 20, 2.4) + 'Add ' + (/^[aeiou]/i.test(oWord()) ? 'an ' : 'a ') + esc(oword()) + '</button>' +
      '<p class="t2" style="margin:0">' + list.length + ' of ' + (lim >= 999 ? 'as many as you need' : lim) + ' on your ' + esc(effPlan().name) + ' plan.</p>' + word +
      (list.length > 6 ? '<label class="of-search">' + ic('search', 20, 2.2) + '<input class="input" id="br-find" data-in="brFind" autocomplete="off" value="' + esc(q) + '" placeholder="Search name, code or ' + stateWord(ccode()).toLowerCase() + '"></label>' : '') +
      '<div id="br-groups">' + (groups || '<p class="of-none">No ' + oword() + ' matches “' + esc(q) + '”.</p>') + '</div>' +
      '<p class="hint">Each ' + oword() + ' gets its own bill numbers, sales, expenses and day close. Staff sign in only at the ' + oword(true) + ' they work at (Staff → Details → Works at). ' +
      'Seeing many ' + oword(true) + ' from many devices needs the online database, which comes next.</p></div></div>';
  };
  INP.brFind = function (el) { UI.brFind = el.value; var g = document.getElementById('br-groups'); if (!g) return; var t = document.createElement('div'); t.innerHTML = SCREENS.branches(); var n = t.querySelector('#br-groups'); if (n) g.innerHTML = n.innerHTML; };
  CH.brWord = function (el) {
    if (!isOwner()) return;
    if (!OUTLET_WORDS.some(function (w) { return w[0] === el.value; })) return;
    S.settings.outletWord = el.value; persist([kvOp('settings'), auditOp('Name for outlets changed', el.value)]); render();
  };

  // ----- where a person works (Staff → Details → Works at) -----
  SHEETS.workAt = function (a) {
    var st = staffById(a.id); if (!st) return { title: 'Works at', body: '<p style="margin:0">This person was removed.</p>' };
    var acc = st.access || { all: true }, me = curStaff(), allowed = function (b) { return isOwner() || !me || canWorkAt(me, b); };
    var tree = brTree(branches().filter(allowed)), q = UI.waFind || '';
    var areas = acc.areas || [], picks = acc.branches || [];
    var box = function (name, val, on, cls, label, sub) { return '<label class="wa-row ' + cls + '"><input type="checkbox" name="' + name + '" value="' + esc(val) + '"' + (on ? ' checked' : '') + '><span class="grow"><span class="t1">' + label + '</span>' + (sub ? '<span class="t2">' + sub + '</span>' : '') + '</span></label>'; };
    var rows = tree.map(function (c) {
      var nC = c.states.reduce(function (s, x) { return s + x.list.length; }, 0);
      return '<div class="wa-grp" data-wa="' + esc(countryName(c.cc)) + '">' + (isOwner() && tree.length > 1 ? box('wa-area', c.cc, areas.indexOf(c.cc) >= 0, 'wa-cty', 'All of ' + esc(countryName(c.cc)), plural(nC, oword(), oword(true))) : '') +
        c.states.map(function (s) {
          var k = c.cc + '|' + s.name;
          return '<div class="wa-st" data-wa="' + esc(s.name) + '">' + (s.name !== 'Not set' && isOwner() ? box('wa-area', k, areas.indexOf(k) >= 0, 'wa-state', 'All of ' + esc(s.name), plural(s.list.length, oword(), oword(true)) + ', and new ones added later') : '<p class="br-st">' + esc(s.name === 'Not set' ? stateWord(c.cc) + ' not set' : s.name) + '</p>') +
            s.list.map(function (b) { return '<div data-wa="' + esc([b.name, brCode(b), s.name].join(' ')) + '">' + box('wa-br', b.id, picks.indexOf(b.id) >= 0, 'wa-out', esc(b.name), esc(brCode(b))) + '</div>'; }).join('') + '</div>';
        }).join('') + '</div>';
    }).join('');
    return { title: 'Where ' + esc(st.name) + ' works', body: '<form class="form" data-submit="workAt" novalidate>' +
      (isOwner() ? '<div class="seg wa-mode" role="radiogroup"><label><input type="radio" name="wa-mode" value="all"' + (acc.all ? ' checked' : '') + ' data-ch="waMode"><span>All ' + esc(oword(true)) + '</span></label>' +
        '<label><input type="radio" name="wa-mode" value="some"' + (acc.all ? '' : ' checked') + ' data-ch="waMode"><span>Chosen ' + esc(oword(true)) + '</span></label></div>' : '<input type="hidden" name="wa-mode" value="some">') +
      '<div id="wa-pick"' + (acc.all && isOwner() ? ' hidden' : '') + '>' +
      (branches().length > 8 ? '<label class="of-search">' + ic('search', 20, 2.2) + '<input class="input" id="wa-find" data-in="waFind" autocomplete="off" value="' + esc(q) + '" placeholder="Search name, code or ' + stateWord(ccode()).toLowerCase() + '"></label>' : '') +
      '<div class="wa-list">' + rows + '</div></div>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>' };
  };
  CH.waMode = function (el) { var p = document.getElementById('wa-pick'); if (p) p.hidden = el.value === 'all'; };
  INP.waFind = function (el) {
    var q = el.value.trim().toLowerCase();
    document.querySelectorAll('.wa-list [data-wa]').forEach(function (r) { if (!r.classList.contains('wa-grp') && !r.classList.contains('wa-st')) r.hidden = !!q && r.getAttribute('data-wa').toLowerCase().indexOf(q) < 0; });
    document.querySelectorAll('.wa-list .wa-st').forEach(function (s) { s.hidden = !!q && !s.querySelector('[data-wa]:not([hidden])') && s.getAttribute('data-wa').toLowerCase().indexOf(q) < 0; });
  };
  SUB.workAt = function (form) {
    var a = UI.sheet && UI.sheet.args, st = a && staffById(a.id);
    if (!st) return closeSheet(true);
    if (!canSetWork(st)) return sheetErr('Only the owner, or a manager for their own team, can change this.');
    var mode = (form.querySelector('input[name="wa-mode"]:checked') || form.querySelector('input[name="wa-mode"]') || {}).value;
    var me = curStaff();
    var areas = [].map.call(form.querySelectorAll('input[name="wa-area"]:checked'), function (x) { return x.value; });
    var picks = [].map.call(form.querySelectorAll('input[name="wa-br"]:checked'), function (x) { return x.value; }).filter(function (id) { return brById(id); });
    if (!isOwner()) {
      if (mode === 'all' || areas.length) return sheetErr('Only the owner can give whole countries or states.');
      if (picks.some(function (id) { return !canWorkAt(me, brById(id)); })) return sheetErr('You can only choose ' + oword(true) + ' you work at.');
    }
    if (mode !== 'all' && !areas.length && !picks.length) return sheetErr('Tick at least one ' + oword() + '.');
    st.access = mode === 'all' ? { all: true, areas: [], branches: [] } : { all: false, areas: areas, branches: picks };
    persist([kvOp('staff'), auditOp('Works at changed', st.name + ': ' + workSummary(st))]);
    closeSheet(true); render(); toast(st.name + ' works at ' + workSummary(st) + '.');
  };
  ACT.workAt = function (el) { UI.waFind = ''; openSheet('workAt', { id: el.dataset.arg }); };
