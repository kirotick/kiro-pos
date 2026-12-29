  // ---------- Fingerprint and face machines (owner decisions 29 Dec 2026) ----------
  // A punch on the machine marks the person present and gives their in and out times.
  // How punches reach KIRO:
  //   ZKTeco family (ZKTeco, eSSL, Realtime, Identix): the machine's own "cloud server" push to www.kirobill.com.
  //   Hikvision: the machine's "HTTP listening" push to a KIRO address with a secret key.
  //   Others (Suprema, Mantra, a middleware): the open punch API, with a secret key.
  //   Any machine: upload the punch file it exports (USB or its software). This stays on this device and syncs as usual.
  // The server keeps punches (kiro-database 0030); an owner, manager or cashier device turns them into attendance.
  // Each person gets a "machine number": the number they were given on the machine (ZK "User ID", Hikvision "Employee No.").
  var BIO = { list: null, err: '', busy: false, last: 0, made: null, msg: '', file: null };
  var BIO_BRANDS = {
    zk: { name: 'ZKTeco, eSSL, Realtime or Identix', short: 'ZKTeco family' },
    hik: { name: 'Hikvision', short: 'Hikvision' },
    api: { name: 'Other (Suprema, Mantra, any software)', short: 'Other' }
  };
  var BIO_HOST = 'www.kirobill.com';
  SCREEN_PERM.bio = 'staff';

  function bioCompany() { var l = typeof kiroLink === 'function' ? kiroLink() : null; return l && l.companyId ? l.companyId : null; }
  function bioCan() { return !!(UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager')); }
  function bioRpc(name, args) {
    return ownClient().then(function (c) { return c.rpc(name, args); }).then(function (r) {
      if (r && r.error) throw new Error(/not_allowed/.test(r.error.message) ? 'Only the owner or a manager can do this.' : /serial_taken/.test(r.error.message) ? 'This machine is already added to a KIRO shop. Remove it there first.' : /serial number/.test(r.error.message) ? 'Type the serial number exactly as the machine shows it (letters and numbers).' : /limit/.test(r.error.message) ? 'A shop can have up to 20 machines.' : /Could not find the function|PGRST202/.test(r.error.message) ? 'Machines are not switched on yet on the KIRO server.' : r.error.message);
      return r ? r.data : null;
    });
  }
  function bioSession(t) { var h = new Date(t).getHours(); return h < 12 ? 'am' : h < 17 ? 'pm' : 'ev'; }
  var BIO_SES_END = { am: 12, pm: 17, ev: 24 }, BIO_SES_START = { am: 0, pm: 12, ev: 17 };

  // ---------- punches -> attendance ----------
  // rows: [{ person: '12', at: ms or ISO, machine: 'Front door' }]. Returns { applied, unknown: [numbers] }.
  function bioApply(rows) {
    var byNo = {}, unknown = {}, groups = {}, applied = 0;
    (S.staff || []).forEach(function (st) { if (st.bioId) byNo[String(st.bioId)] = st; });
    rows.forEach(function (r) {
      var st = byNo[String(r.person)], t = typeof r.at === 'number' ? r.at : Date.parse(r.at);
      if (!isFinite(t)) return;
      if (!st) { unknown[r.person] = 1; return; }
      var day = dayKeyOf(new Date(t).toISOString()), k = st.id + '|' + day;
      (groups[k] = groups[k] || { st: st, day: day, times: [], machine: r.machine || '' }).times.push(t);
    });
    S.attendance = S.attendance || []; S.attMarks = S.attMarks || [];
    Object.keys(groups).forEach(function (k) {
      var g = groups[k], id = 'bio-' + g.st.id + '-' + g.day;
      var rec = S.attendance.filter(function (a) { return a.id === id; })[0];
      var times = g.times.concat(rec ? [Date.parse(rec.in)].concat(rec.out ? [Date.parse(rec.out)] : []) : []).sort(function (a, b) { return a - b; });
      var first = times[0], lastT = times[times.length - 1];
      var inIso = new Date(first).toISOString(), outIso = lastT - first >= 60000 ? new Date(lastT).toISOString() : null;
      if (!rec) { rec = { id: id, staffId: g.st.id, name: g.st.name, in: inIso, out: outIso, device: g.machine || 'Machine', via: 'bio' }; S.attendance.push(rec); applied++; }
      else if (rec.in !== inIso || rec.out !== outIso) { rec.in = inIso; rec.out = outIso; applied++; }
      // Present for every part of the day the person was in (from the first punch to the last).
      var ses = attSesFor(g.day), endT = outIso ? lastT : first;
      ses.forEach(function (s) {
        var d0 = new Date(first); d0.setHours(BIO_SES_START[s], 0, 0, 0);
        var d1 = new Date(first); d1.setHours(s === ses[ses.length - 1] ? 24 : BIO_SES_END[s], 0, 0, 0);
        if (!(first < d1.getTime() && endT >= d0.getTime())) return;
        if (attMark(g.st.id, g.day, s)) return;            // a person's own mark (or the manager's) always wins
        S.attMarks.push({ id: uid(), staffId: g.st.id, name: g.st.name, day: g.day, s: s, st: 'p', by: 'Machine', at: nowIso(), log: [], via: 'bio' });
        applied++;
      });
    });
    if (applied) persist([kvOp('attendance'), kvOp('attMarks')]);
    return { applied: applied, unknown: Object.keys(unknown) };
  }

  // Fetch new punches from the server (owner, manager or cashier on a shop with the online database).
  function bioPull(force) {
    var co = bioCompany();
    if (!co || !S.settings || !UI.user || !(bioCan() || UI.user.role === 'cashier') || !featOK('attendance')) return Promise.resolve(null);
    if (!force && Date.now() - BIO.last < 110000) return Promise.resolve(null);
    BIO.last = Date.now();
    var after = Number((S.settings.device && S.settings.device.bioAfter) || 0);
    return ownClient().then(function (c) { return c.rpc('bio_punches_since', { p_company: co, p_after: after, p_limit: 1000 }); }).then(function (r) {
      if (!r || r.error || !Array.isArray(r.data) || !r.data.length) return null;
      var res = bioApply(r.data.map(function (p) { return { person: p.person, at: p.at, machine: p.machine }; }));
      S.settings.device.bioAfter = r.data[r.data.length - 1].id;       // per device, so each device catches up on its own
      persist([kvOp('settings')]);
      BIO.unknown = res.unknown;
      if (res.applied && (UI.screen === 'attendance' || UI.screen === 'bio')) render();
      if (r.data.length >= 1000) setTimeout(function () { bioPull(true); }, 500);
      return res;
    }).catch(function () { return null; });
  }
  setInterval(function () { bioPull(false); }, 120000);
  setTimeout(function () { bioPull(false); }, 6000);

  // ---------- punch file from any machine ----------
  // Accepts ZK attlog.dat (tab separated), CSV or text exports: a person number and a date and time on each line.
  // Dates are read day first (29/12/2026) unless the year comes first (2026-12-29). Times are this shop's local time.
  function bioParseFile(txt) {
    var out = [], bad = 0;
    String(txt || '').split(/\r?\n/).forEach(function (line, i) {
      if (!line.trim()) return;
      var f = line.split(/\t|,|;/).map(function (x) { return x.replace(/^"|"$/g, '').trim(); });
      var person = null, when = null, date = null, time = null;
      f.forEach(function (x) {
        var m;
        if (!when && (m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(x))) when = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
        else if (!when && (m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(x))) when = new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0));
        else if (!date && (m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(x))) date = [+m[1], +m[2], +m[3]];
        else if (!date && (m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec(x))) date = [+m[3], +m[2], +m[1]];
        else if (!time && (m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(x))) time = [+m[1], +m[2], +(m[3] || 0)];
        else if (person === null && /^[A-Za-z0-9_-]{1,24}$/.test(x)) person = x.replace(/^0+(?=\d)/, '');
      });
      if (!when && date && time) when = new Date(date[0], date[1] - 1, date[2], time[0], time[1], time[2]);
      if (person === null || !when || isNaN(when.getTime()) || when.getTime() > Date.now() + 86400000) { if (i > 0 || person !== null) bad++; return; }
      out.push({ person: person, at: when.getTime(), machine: 'File' });
    });
    return { rows: out, bad: bad };
  }
  ACT.bioFile = function () { var i = document.getElementById('bio-file'); if (i) i.click(); };
  CH.bioFilePick = function (el) {
    var f = el.files && el.files[0]; if (!f) return;
    if (f.size > 5 * 1024 * 1024) { BIO.msg = 'That file is too big (over 5 MB). Export a shorter date range.'; return render(); }
    if (/\.xlsx?$/i.test(f.name)) { BIO.msg = 'Save the Excel file as CSV first (File → Save as → CSV), then upload the CSV.'; return render(); }
    var rd = new FileReader();
    rd.onload = function () {
      var p = bioParseFile(rd.result);
      if (!p.rows.length) { BIO.msg = 'No punches found in ' + f.name + '. Each line needs a person number and a date and time.'; return render(); }
      var res = bioApply(p.rows);
      persist([auditOp('Attendance file uploaded', f.name + ': ' + p.rows.length + ' punches')]);
      BIO.unknown = res.unknown;
      BIO.msg = p.rows.length + ' punches read' + (p.bad ? ', ' + p.bad + ' lines skipped' : '') + '. ' + (res.applied ? 'Attendance updated.' : 'Nothing new.') +
        (res.unknown.length ? ' Not linked to anyone: machine number ' + res.unknown.slice(0, 8).join(', ') + (res.unknown.length > 8 ? '…' : '') + '.' : '');
      render();
    };
    rd.readAsText(f);
    el.value = '';
  };

  // ---------- machine numbers ----------
  CH.bioNo = function (el) {
    var st = staffById(el.dataset.arg); if (!st || !bioCan()) return;
    var v = String(el.value || '').trim().replace(/^0+(?=\d)/, '');
    if (v && !/^[A-Za-z0-9_-]{1,24}$/.test(v)) { BIO.msg = 'A machine number has only letters and numbers.'; el.value = st.bioId || ''; return render(); }
    var other = v && (S.staff || []).filter(function (x) { return x.id !== st.id && String(x.bioId || '') === v; })[0];
    if (other) { BIO.msg = 'Machine number ' + v + ' already belongs to ' + other.name + '.'; el.value = st.bioId || ''; return render(); }
    if ((st.bioId || '') === v) return;
    st.bioId = v || null; BIO.msg = '';
    persist([kvOp('staff'), auditOp('Machine number', st.name + ': ' + (v || 'removed'))]);
    if (v && BIO.unknown && BIO.unknown.indexOf(v) >= 0) { S.settings.device.bioAfter = 0; persist([kvOp('settings')]); bioPull(true); }   // fetch again for the new link
    render();
  };

  // ---------- machines on the server ----------
  function bioLoad() {
    var co = bioCompany(); if (!co || !bioCan()) return;
    BIO.busy = true;
    bioRpc('bio_device_list', { p_company: co }).then(function (d) { BIO.list = d || []; BIO.err = ''; BIO.busy = false; if (UI.screen === 'bio') render(); },
      function (e) { BIO.list = []; BIO.err = e.message; BIO.busy = false; if (UI.screen === 'bio') render(); });
  }
  function bioAgo(t) {
    if (!t) return 'Not connected yet';
    var m = Math.round((Date.now() - Date.parse(t)) / 60000);
    return m < 2 ? 'Connected now' : m < 60 ? 'Last heard ' + m + ' min ago' : m < 1440 ? 'Last heard ' + Math.round(m / 60) + ' h ago' : 'Last heard ' + Math.round(m / 1440) + ' days ago';
  }
  function bioSteps(brand, serial, key) {
    var hikUrl = '/bio/hik/' + serial + '/' + (key || '<key>');
    var li = function (t) { return '<li>' + t + '</li>'; };
    if (brand === 'zk') return '<ol class="bio-steps">' +
      li('On the machine: <b>Menu → COMM. → Cloud Server Setting</b> (on some eSSL models: <b>Comm → ADMS</b>).') +
      li('<b>Server address</b>: <code>' + BIO_HOST + '</code>  ·  <b>Server port</b>: <code>443</code>  ·  <b>HTTPS</b>: On  ·  <b>Proxy</b>: Off.') +
      li('Check the machine\'s <b>date, time and time zone</b> are right.') +
      li('Within a minute this page shows <b>Connected now</b>. Then each punch reaches KIRO in a few seconds.') + '</ol>' +
      '<p class="hint">If the machine has no HTTPS option, it cannot reach KIRO directly yet: use <b>Upload punch file</b> for now, and tell KIRO support the model.</p>';
    if (brand === 'hik') return '<ol class="bio-steps">' +
      li('Open the machine\'s web page (its IP address) and sign in as admin.') +
      li('<b>Configuration → Network → Advanced → HTTP Listening</b> (or <b>Event → Alarm Server</b>).') +
      li('<b>Destination IP or domain</b>: <code>' + BIO_HOST + '</code>  ·  <b>URL</b>: <code>' + esc(hikUrl) + '</code>  ·  <b>Port</b>: <code>443</code>  ·  <b>Protocol</b>: HTTPS.') +
      li('Save, and punch once. This page shows <b>Connected now</b>.') + '</ol>';
    return '<ol class="bio-steps">' +
      li('In the machine\'s software or middleware (for example Suprema BioStar, Mantra), set it to send each punch to:') +
      li('<code>POST https://' + BIO_HOST + '/bio/api</code> with headers <code>x-kiro-machine: ' + esc(serial) + '</code> and <code>x-kiro-key: ' + esc(key || '<key>') + '</code>.') +
      li('Body: <code>{"punches":[{"person":"12","at":"2026-12-29T09:02:11+05:30"}]}</code> (up to 1,000 at a time).') +
      li('If your software cannot send, export its punch file and use <b>Upload punch file</b>.') + '</ol>';
  }

  SHEETS.bioAdd = function () {
    var s = UI.sheet.state, made = BIO.made;
    if (made) {
      return { title: 'Machine added', body: '<div class="form">' +
        (made.key ? '<div class="card bio-key"><p class="t2" style="margin:0">Secret key for this machine. Copy it now: KIRO shows it only once.</p><code class="bio-k">' + esc(made.key) + '</code>' +
          '<button type="button" class="btn btn-outline block" data-act="bioCopy" data-arg="' + esc(made.key) + '">' + ic('copy' in ICONS ? 'copy' : 'check', 18, 2) + 'Copy key</button></div>' : '') +
        '<h3 class="h3" style="margin:0">Now set up the machine</h3>' + bioSteps(made.brand, made.serial, made.key) +
        '<button type="button" class="btn btn-primary block" data-act="bioDone">Done</button></div>' };
    }
    var b = s.brand || 'zk';
    return { title: 'Add a machine', body: '<form class="form" data-submit="bioAdd" novalidate>' +
      '<fieldset class="bio-brands"><legend class="lab">Which machine?</legend>' + Object.keys(BIO_BRANDS).map(function (k) {
        return '<label class="bio-b"><input type="radio" name="bio-brand" value="' + k + '"' + (k === b ? ' checked' : '') + ' data-ch="bioBrand"><span>' + esc(BIO_BRANDS[k].name) + '</span></label>';
      }).join('') + '</fieldset>' +
      '<label class="lab" for="bio-name">Name</label><input class="input" id="bio-name" maxlength="60" placeholder="Front door" value="' + esc(s.name || '') + '">' +
      '<label class="lab" for="bio-sn">Serial number</label><input class="input" id="bio-sn" maxlength="40" autocapitalize="characters" autocomplete="off" placeholder="' + (b === 'hik' ? 'On the label, or System → Device information' : b === 'zk' ? 'Menu → System info → Device info → Serial No.' : 'Any name for this source, like BIOSTAR-1') + '" value="' + esc(s.sn || '') + '">' +
      '<span class="err" id="sheet-err" role="alert"></span>' +
      '<button type="submit" class="btn btn-primary block">Add machine</button></form>' };
  };
  CH.bioBrand = function (el) { if (UI.sheet && UI.sheet.state) { UI.sheet.state.brand = el.value; UI.sheet.state.name = (document.getElementById('bio-name') || {}).value; UI.sheet.state.sn = (document.getElementById('bio-sn') || {}).value; renderSheet(); } };
  SUB.bioAdd = function (form) {
    var co = bioCompany(); if (!co) return sheetErr('This shop is not on the online database yet.');
    var brand = (form.querySelector('input[name=bio-brand]:checked') || {}).value || 'zk';
    var name = form.querySelector('#bio-name').value.trim(), sn = form.querySelector('#bio-sn').value.trim().toUpperCase().replace(/\s+/g, '');
    if (!name) return sheetErr('Give the machine a name, like Front door.');
    if (!/^[A-Z0-9._-]{3,40}$/.test(sn)) return sheetErr('Type the serial number exactly as the machine shows it (letters and numbers).');
    sheetErr('Adding…');
    bioRpc('bio_device_add', { p_company: co, p_brand: brand, p_serial: sn, p_name: name, p_tz: -new Date().getTimezoneOffset() }).then(function (d) {
      BIO.made = { brand: brand, serial: d.serial_no || sn, key: d.key || null };
      persist([auditOp('Attendance machine added', name + ' (' + sn + ')')]);
      bioLoad(); renderSheet();
    }, function (e) { sheetErr(e.message); });
  };
  ACT.bioCopy = function (el) { var v = el.getAttribute('data-arg'); try { navigator.clipboard.writeText(v); toast('Copied.'); } catch (e) { toast(v); } };
  ACT.bioDone = function () { BIO.made = null; closeSheet(true); render(); };
  ACT.bioAddOpen = function () { if (!bioCan()) return; BIO.made = null; openSheet('bioAdd'); };
  ACT.bioRemove = function (el) {
    var id = el.dataset.arg, m = (BIO.list || []).filter(function (x) { return x.id === id; })[0]; if (!m) return;
    openSheet('confirm', { title: 'Remove ' + m.name + '?', text: 'It stops sending punches to KIRO. Attendance already recorded stays.', button: 'Remove', danger: true,
      onYes: function () { bioRpc('bio_device_remove', { p_company: bioCompany(), p_id: id }).then(function () { bioLoad(); }, function (e) { BIO.msg = e.message; render(); }); } });
  };
  ACT.bioHelp = function (el) { var m = (BIO.list || []).filter(function (x) { return x.id === el.dataset.arg; })[0]; if (m) openSheet('bioHelp', { m: m }); };
  SHEETS.bioHelp = function (a) { return { title: 'Set up ' + a.m.name, body: '<div class="form">' + bioSteps(a.m.brand, a.m.serial_no, null) + (a.m.brand !== 'zk' ? '<p class="hint">The secret key was shown once when the machine was added. Lost it? Remove the machine and add it again.</p>' : '') + '<button type="button" class="btn btn-primary block" data-act="closeSheet">Done</button></div>' }; };
  ACT.bioSync = function () { if (S.settings.device) S.settings.device.bioAfter = S.settings.device.bioAfter || 0; bioPull(true).then(function (r) { BIO.msg = r ? (r.applied ? 'Attendance updated from the machines.' : 'Up to date.') : 'Up to date.'; render(); }); };

  SCREENS.bio = function () {
    setTop('surface');
    if (BIO.list === null && !BIO.busy && bioCompany() && bioCan()) setTimeout(bioLoad, 0);
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Attendance machines</h1></div>';
    var people = (S.staff || []).filter(function (x) { return x.role !== 'member'; });
    var machines;
    if (!bioCompany()) machines = '<div class="card"><p class="t2" style="margin:0">Machines that send punches need this shop on the online database. You can still <b>upload a punch file</b> below.</p></div>';
    else if (!bioCan()) machines = '<div class="card"><p class="t2" style="margin:0">Only the owner or a manager can add machines.</p></div>';
    else if (BIO.list === null) machines = '<div class="card"><p class="t2" style="margin:0">Loading machines…</p></div>';
    else machines = '<div class="card bio-list">' + (BIO.err ? '<p class="err" style="margin:0">' + esc(BIO.err) + '</p>' : '') +
      (BIO.list.length ? BIO.list.map(function (m) {
        var on = m.last_seen_at && Date.now() - Date.parse(m.last_seen_at) < 15 * 60000;
        return '<div class="bio-m"><span class="bio-dot ' + (on ? 'on' : '') + '" aria-hidden="true"></span><span class="grow"><b>' + esc(m.name) + '</b><small>' + esc(BIO_BRANDS[m.brand].short) + ' · ' + esc(m.serial_no) + '</small><small>' + esc(bioAgo(m.last_seen_at)) + ' · ' + (m.punches || 0) + ' punches</small></span>' +
          '<button type="button" class="btn btn-soft" data-act="bioHelp" data-arg="' + esc(m.id) + '">Set up</button><button type="button" class="btn btn-soft" data-act="bioRemove" data-arg="' + esc(m.id) + '" aria-label="Remove ' + esc(m.name) + '">' + ic('trash', 18, 2) + '</button></div>';
      }).join('') : '<p class="t2" style="margin:0">No machines yet.</p>') +
      '<button type="button" class="btn btn-primary block" data-act="bioAddOpen">' + ic('plus', 20, 2.2) + 'Add a machine</button>' +
      '<button type="button" class="btn btn-outline block" data-act="bioSync">Get punches now</button></div>';
    var nums = '<div class="card"><h2 class="h2" style="margin:0">Machine numbers</h2><p class="t2" style="margin:0">Type the number each person has on the machine (ZKTeco: User ID; Hikvision: Employee No.).</p>' +
      people.map(function (st) {
        return '<label class="bio-p"><span class="grow"><b>' + esc(st.name) + '</b><small>' + esc(ROLE_LABEL[st.role] || st.role) + '</small></span><input class="input bio-no" inputmode="numeric" maxlength="24" placeholder="No." value="' + esc(st.bioId || '') + '" data-ch="bioNo" data-arg="' + esc(st.id) + '"' + (bioCan() ? '' : ' disabled') + ' aria-label="Machine number for ' + esc(st.name) + '"></label>';
      }).join('') +
      (BIO.unknown && BIO.unknown.length ? '<p class="err" style="margin:0">Punches for machine number ' + esc(BIO.unknown.slice(0, 8).join(', ')) + ' are not linked to anyone yet.</p>' : '') + '</div>';
    var file = '<div class="card"><h2 class="h2" style="margin:0">Upload punch file</h2><p class="t2" style="margin:0">Works with any machine. Export the punches (USB stick or the machine\'s software: .dat, .txt or .csv) and upload the file here.</p>' +
      '<input type="file" id="bio-file" accept=".dat,.txt,.csv,text/plain,text/csv" data-ch="bioFilePick" hidden>' +
      '<button type="button" class="btn btn-outline block" data-act="bioFile"' + (bioCan() ? '' : ' disabled') + '>' + ic('upload' in ICONS ? 'upload' : 'plus', 20, 2) + 'Upload punch file</button></div>';
    var msg = BIO.msg ? '<p class="bio-msg' + (/read|updated|Up to date/.test(BIO.msg) ? '' : ' bad') + '" role="status">' + esc(BIO.msg) + '</p>' : '';
    return '<div class="screen">' + banner() + head + '<div class="content">' + msg + machines + nums + file +
      '<p class="hint" style="margin:0">A punch marks the person present and records the first punch as in and the last as out. A mark made by a person on the Attendance page is never changed by the machine.</p></div></div>';
  };

  // A link to the machines from the Attendance page (owner and manager).
  var bioAttBase = SCREENS.attendance;
  SCREENS.attendance = function () {
    var html = bioAttBase.apply(this, arguments);
    bioPull(false);
    if (!bioCan() || !featOK('attendance')) return html;
    var link = '<button type="button" class="li bio-link" data-act="nav" data-arg="bio"><span class="ic-c" aria-hidden="true">' + ic('fingerprint' in ICONS ? 'fingerprint' : 'device', 22, 2) + '</span><span class="grow"><span class="t1">Attendance machines</span><span class="t2">Fingerprint and face machines, punch files</span></span>' + ic('chevron', 18, 2.2) + '</button>';
    var a = html.indexOf('<div class="content');
    if (a < 0) return html;
    var b = html.indexOf('>', a) + 1;
    return html.slice(0, b) + link + html.slice(b);
  };
  window.__kiroBio = { apply: bioApply, parse: bioParseFile, pull: bioPull, st: BIO };
