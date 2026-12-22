  // ---------- Attendance rounds: save once, reminders everywhere (owner request 18 Dec 2026) ----------
  // Three rounds a day (Morning, Afternoon, Evening). A manager or cashier marks a round and taps Save; after that the
  // round is locked and only the owner can change it (every change still goes in the activity log).
  // Until the round that is due now is saved, everyone who takes attendance sees a reminder on every screen, on every device.
  function attSavedMap() { var m = S.settings.attSaved; if (!m || typeof m !== 'object') m = S.settings.attSaved = {}; return m; }
  function attSaved(day, s) { return attSavedMap()[day + '|' + s] || null; }
  // A cashier marks the team, not managers; managers are marked by the owner.
  function attCanMark(st) { return !!UI.user && !!st && st.role !== 'owner' && (UI.user.role !== 'cashier' || st.role !== 'manager'); }
  ACT.attSave = function (el) {
    if (!attMarker()) return toast('Only the owner, a manager or a cashier can save attendance.');
    var p = el.dataset.arg.split('|'), day = p[0], s = p[1];
    if (attSesFor(day).indexOf(s) < 0) return;
    if (attSaved(day, s) && !isOwner()) return toast(attSesWord(s) + ' is already saved.');
    // Everyone this person may mark (not themselves; a cashier does not mark managers).
    var due = attPeople().filter(function (st) { return !offDay(st, day) && (!st.joinedOn || st.joinedOn <= day) && attCanMark(st) && st.id !== UI.user.id; });
    var left = due.filter(function (st) { return !attMark(st.id, day, s); });
    if (left.length) return toast('Mark everyone first: ' + left.slice(0, 3).map(function (x) { return x.name; }).join(', ') + (left.length > 3 ? ' and ' + (left.length - 3) + ' more' : '') + '.');
    var m = attSavedMap(), cut = shiftDay(todayKey(), -60);
    Object.keys(m).forEach(function (k) { if (k.slice(0, 10) < cut) delete m[k]; });   // keep two months
    m[day + '|' + s] = { by: UI.user.name, at: nowIso() };
    var pres = due.filter(function (st) { var x = attMark(st.id, day, s); return x && x.st === 'p'; }).length;
    persist([kvOp('settings'), auditOp('Attendance saved', attSesWord(s) + ', ' + keyLabel(day) + ': ' + pres + ' of ' + due.length + ' present')]);
    render(); toast(attSesWord(s) + ' attendance saved. ' + (isOwner() ? '' : 'Only the owner can change it now.'));
  };
  // ----- reminder on every screen -----
  function attDueNow() {
    if (!S.settings || !featOK('attendance') || !attMarker() || !staffMode()) return null;
    var tk = todayKey(), s = attSesNow();
    if (attSesFor(tk).indexOf(s) < 0 || attSaved(tk, s)) return null;
    var due = attPeople().filter(function (st) { return !offDay(st, tk) && attCanMark(st) && st.id !== UI.user.id && (!st.joinedOn || st.joinedOn <= tk); });
    return due.length ? { s: s, n: due.filter(function (st) { return !attMark(st.id, tk, s); }).length } : null;
  }
  var bannerAtt = banner;
  banner = function () {
    var b = bannerAtt();
    if (UI.screen === 'attendance' || UI.screen === 'signin' || !UI.user) return b;
    var d = attDueNow(); if (!d) return b;
    return b + '<div class="att-due" role="status"><span class="att-due-ic" aria-hidden="true">' + ic('clock', 18, 2.4) + '</span><span class="grow"><b>' + attSesWord(d.s) + ' attendance is due</b>' +
      '<em>' + (d.n ? d.n + ' not marked yet. ' : 'All marked. ') + 'Tap Save when done.</em></span><button type="button" class="att-due-go" data-act="goto" data-arg="attendance">Take now</button></div>';
  };
  // A one-time pop-up when a new round starts on this device, and the phone's own notification if allowed.
  function attNudge() {
    if (!UI.user) return;
    var d = attDueNow(); if (!d) return;
    var key = todayKey() + '|' + d.s + '|' + UI.user.id;
    if (UI.attNudged === key) return;
    UI.attNudged = key;
    if (UI.screen !== 'attendance') toast(attSesWord(d.s) + ' attendance is due. Open Attendance and save it.');
    try { if (window.Notification && Notification.permission === 'granted' && document.hidden) new Notification('KIRO: ' + attSesWord(d.s) + ' attendance', { body: 'Mark your team and tap Save.' }); } catch (e) {}
    if (UI.screen !== 'attendance') render();
  }
  setInterval(attNudge, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) attNudge(); });
  setTimeout(attNudge, 4000);

  // ---------- Simple attendance (owner request 18 Dec 2026, evening) ----------
  // One round at a time: the round that is open now. Each person: Present / Absent / Leave. One Save button.
  // Time-bound for everyone, the owner too: a round can be marked only in its own hours (Morning before 12 noon,
  // Afternoon 12 to 5 pm, Evening after 5 pm). Later rounds wait for their time.
  // The owner can Edit: earlier rounds today, and the last 3 working days (shop holidays are skipped). Changes to a mark
  // that already exists need a reason and go in the activity log. Older days are closed.
  var ATT_HOURS = { am: 'Until 12 noon', pm: '12 noon to 5 pm', ev: 'From 5 pm' };
  var ATT_EDIT_DAYS = 3;
  function attEditDays() {
    var out = [], d = shiftDay(todayKey(), -1), guard = 0;
    while (out.length < ATT_EDIT_DAYS && guard++ < 30) { if (!holidayOn(d)) out.push(d); d = shiftDay(d, -1); }
    return out;
  }
  // May this person mark round s of day now? '' = yes, otherwise why not.
  function attWhyNot(day, s) {
    var tk = todayKey(), ses = attSesFor(day);
    if (ses.indexOf(s) < 0) return 'That round does not exist.';
    if (day > tk) return 'That day has not come yet.';
    if (day === tk) {
      var now = attSesNow(), i = ses.indexOf(s), n = ses.indexOf(now);
      if (i > n) return attSesWord(s) + ' opens ' + ATT_HOURS[s].toLowerCase().replace('until', 'before') + '.';
      if (i < n && !isOwner()) return attSesWord(s) + ' time is over. Ask the owner to edit it.';
      if (i === n && attSaved(day, s) && !isOwner()) return attSesWord(s) + ' is saved. Only the owner can change it.';
      return '';
    }
    if (!isOwner()) return 'Only the owner can edit earlier days.';
    if (attEditDays().indexOf(day) < 0) return 'Only the last ' + ATT_EDIT_DAYS + ' working days can be edited.';
    return '';
  }
  // Guard the existing actions with the time rules.
  ['attTap', 'attSet'].forEach(function (k) {
    var base = ACT[k];
    ACT[k] = function (el) { var p = el.dataset.arg.split('|'), why = attWhyNot(p[1], p[2]); if (why) return toast(why); return base(el); };
  });
  var attAllBase = ACT.attAll;
  ACT.attAll = function (el) { var day = UI.attDay || todayKey(), why = attWhyNot(day, el.dataset.arg); if (why) return toast(why); return attAllBase(el); };
  var attSaveBase = ACT.attSave;
  ACT.attSave = function (el) { var p = el.dataset.arg.split('|'), why = attWhyNot(p[0], p[1]); if (why && !(isOwner() && p[0] === todayKey())) return toast(why); return attSaveBase(el); };
  ACT.attFill = function () { toast('Use Edit earlier days. The last ' + ATT_EDIT_DAYS + ' working days can be changed.'); };
  // One tap: set the mark directly (Present / Absent / Leave). Changing an existing mark on an earlier round or day asks why.
  ACT.attPut = function (el) {
    if (!attMarker()) return toast('Only the owner, a manager or a cashier can mark attendance.');
    var p = el.dataset.arg.split('|'), st = staffById(p[0]), day = p[1], s = p[2], v = p[3];
    if (!st || !ATT_ST[v]) return;
    var why = attWhyNot(day, s); if (why) return toast(why);
    if (!attCanMark(st) || st.id === UI.user.id) return toast(st.id === UI.user.id ? 'Your own attendance is marked by the owner.' : 'A manager’s attendance is marked by the owner.');
    if (attLocked(st.id, day)) return toast(monthName(day.slice(0, 7)) + ' salary is paid, so this month is locked.');
    var m = attMark(st.id, day, s);
    if (m && m.st === v) return;
    var past = day < todayKey() || attSesFor(day).indexOf(s) < attSesFor(day).indexOf(attSesNow());
    if (m && (past || attSaved(day, s))) return openSheet('attPick', { id: st.id, day: day, s: s, pre: v });
    attSet(st, day, s, 'st', v, '');
    render();
  };
  ACT.attEditDay = function (el) { UI.attEdit = el.dataset.arg || null; UI.attEditS = null; render(); try { window.scrollTo(0, 0); } catch (e) {} };
  ACT.attEditRound = function (el) { UI.attEditS = el.dataset.arg || null; render(); };
  function attPeopleFor(day) { return attPeople().filter(function (st) { return !offDay(st, day) && (!st.joinedOn || st.joinedOn <= day); }); }
  function attSimple() {
    var tk = todayKey(), ppl = attPeople();
    if (!ppl.length) return '<div class="card"><h2 class="h2" style="margin:0">Add your team first</h2><p class="t2" style="margin:0">Then take attendance here, three times a day.</p>' +
      (can('staff') ? '<button class="btn btn-primary block" data-act="goto" data-arg="staff">' + ic('userplus', 20) + 'Add staff</button>' : '') + '</div>';
    var editing = isOwner() && UI.attEdit && (UI.attEdit === tk || attEditDays().indexOf(UI.attEdit) >= 0) ? UI.attEdit : null;
    var day = editing || tk, ses = attSesFor(day), now = attSesNow();
    var s = editing ? (UI.attEditS && ses.indexOf(UI.attEditS) >= 0 ? UI.attEditS : (day === tk ? ses[Math.max(0, ses.indexOf(now) - 1)] : ses[0])) : now;
    if (day === tk && ses.indexOf(s) > ses.indexOf(now)) s = now;
    UI.attDay = day;
    var hol = holidayOn(day), sv = attSaved(day, s), lockRound = !!sv && !isOwner();
    // round pills
    var pills = '<div class="as-pills" role="' + (editing ? 'tablist' : 'list') + '">' + ses.map(function (x) {
      var st = x === s ? 'now' : attSaved(day, x) ? 'done' : (day === tk && ses.indexOf(x) > ses.indexOf(now)) ? 'later' : 'missed';
      var lab = st === 'done' ? 'Saved' : st === 'later' ? ATT_HOURS[x] : st === 'now' ? (editing ? 'Editing' : 'Now') : 'Not saved';
      var canPick = editing && st !== 'later';
      return '<' + (canPick ? 'button type="button" data-act="attEditRound" data-arg="' + x + '"' : 'span') + ' class="as-pill as-' + st + '"><b>' + attSesWord(x) + '</b><em>' + lab + '</em></' + (canPick ? 'button' : 'span') + '>';
    }).join('') + '</div>';
    var due = attPeopleFor(day);
    var rows = ppl.map(function (st) {
      var m = attMark(st.id, day, s), v = m ? m.st : '', off = offDay(st, day);
      var self = st.id === UI.user.id, no = self || !attCanMark(st) || lockRound || attLocked(st.id, day);
      var b = function (k, word) { return '<button type="button" class="as-b as-' + k + (v === k ? ' on' : '') + '" data-act="attPut" data-arg="' + st.id + '|' + day + '|' + s + '|' + k + '" aria-pressed="' + (v === k) + '"' + (no ? ' disabled' : '') + '>' + word + '</button>'; };
      return '<div class="as-row' + (v ? ' as-' + v + 'row' : '') + (off ? ' as-off' : '') + '"><span class="as-av" aria-hidden="true">' + esc(initials(st.name)) + '</span>' +
        '<span class="as-nm"><b>' + esc(st.name) + '</b><em>' + esc(off || (self ? 'Marked by the owner' : !attCanMark(st) ? 'Marked by the owner' : jobText(st))) + '</em></span>' +
        '<span class="as-seg">' + b('p', 'Present') + b('a', 'Absent') + b('l', 'Leave') + '</span></div>';
    }).join('');
    var mine = due.filter(function (st) { return st.id !== UI.user.id && attCanMark(st); });
    var marked = mine.filter(function (st) { return attMark(st.id, day, s); }).length;
    var pres = due.filter(function (st) { var x = attMark(st.id, day, s); return x && x.st === 'p'; }).length;
    var foot = sv && !editing ? '<div class="as-saved">' + ic('check', 18, 2.6) + '<span><b>' + attSesWord(s) + ' saved</b> by ' + esc(sv.by) + ' at ' + fmtTime(sv.at) + ' · ' + pres + ' of ' + due.length + ' present</span></div>'
      : '<div class="as-foot"><span class="as-cnt"><b>' + marked + ' of ' + mine.length + '</b> marked</span>' +
        (marked < mine.length ? '<button type="button" class="link as-rest" data-act="attAll" data-arg="' + s + '">Mark the rest present</button>' : '') +
        '<button type="button" class="btn btn-primary as-save" data-act="attSave" data-arg="' + day + '|' + s + '"' + (marked < mine.length ? ' disabled' : '') + '>' + (sv ? 'Save again' : 'Save ' + attSesWord(s).toLowerCase()) + '</button></div>';
    var head = editing
      ? '<div class="as-edit"><span><b>Editing ' + (day === tk ? 'today' : rpKeyDate(day, { weekday: 'long', day: 'numeric', month: 'short' })) + '</b><em>Changing a mark asks for a reason. It goes in the activity log.</em></span><button type="button" class="btn btn-soft btn-sm" data-act="attEditDay" data-arg="">Done</button></div>'
      : '<div class="as-hd"><span><b>' + attSesWord(s) + ' attendance</b><em>' + ATT_HOURS[s] + ' · ' + rpKeyDate(day, { weekday: 'short', day: 'numeric', month: 'short' }) + '</em></span></div>';
    var editCard = isOwner() && !editing ? '<div class="card as-past"><h2 class="h2" style="margin:0">Edit</h2><p class="t2" style="margin:0">Earlier rounds today and the last ' + ATT_EDIT_DAYS + ' working days.</p><div class="as-days">' +
      [tk].concat(attEditDays()).map(function (d) { return '<button type="button" class="as-day" data-act="attEditDay" data-arg="' + d + '"><b>' + (d === tk ? 'Today' : rpKeyDate(d, { weekday: 'short' })) + '</b><em>' + rpKeyDate(d, { day: 'numeric', month: 'short' }) + '</em></button>'; }).join('') + '</div></div>' : '';
    return '<div class="card as-card">' + head + pills + (hol ? '<p class="att-hol">' + ic('calendar', 18, 2.2) + '<span><b>' + esc(hol.name) + '</b> is a shop holiday. Mark only people who came.</span></p>' : '') +
      '<div class="as-list">' + rows + '</div>' + foot + '</div>' + editCard;
  }
  attRegister = attSimple;
  // The reason sheet can start with the tapped choice.
  var attPickSheet = SHEETS.attPick;
  SHEETS.attPick = function (a) { var r = attPickSheet(a); if (a.pre && r && r.body) r.body = r.body.replace('name="ap-st" value="' + a.pre + '"', 'name="ap-st" value="' + a.pre + '" checked'); return r; };
  var attPickSub = SUB.attPick;
  SUB.attPick = function (form) {
    var a = UI.sheet && UI.sheet.args, why = a && attWhyNot(a.day, a.s);
    if (why) return sheetErr(why);
    if (a && a.day === todayKey() && !isOwner()) return sheetErr('Only the owner can change a saved or earlier round.');
    // Owner today: same reason rule as earlier days.
    if (a && a.day === todayKey()) {
      var st = staffById(a.id), v = (form.querySelector('input[name="ap-st"]:checked') || {}).value, w = form.querySelector('#ap-why').value.trim().slice(0, 80);
      if (!ATT_ST[v]) return sheetErr('Choose Present, Absent or Leave.');
      if (!w) return sheetErr('Type a reason. It goes in the activity log.');
      attSet(st, a.day, a.s, 'st', v, w); closeSheet(true); render(); toast('Attendance changed.'); return;
    }
    return attPickSub(form);
  };

  // ---------- Team today as dots (owner request 18 Dec 2026, 6:25 pm) ----------
  // Everyone signed in, on every device and every role, can see who is in today: one row per person, one dot per round.
  // Green = present, red = absent, blue = leave, empty ring = not marked yet, faint = round not open yet. Read only.
  function attDots(compact) {
    var tk = todayKey(), ses = attSesFor(tk), now = attSesNow(), ppl = attPeople();
    if (!ppl.length || !UI.user) return '';
    var word = { p: 'Present', a: 'Absent', l: 'Leave' };
    var inN = 0;
    var rows = ppl.map(function (st) {
      var off = offDay(st, tk), isIn = false;
      var dots = ses.map(function (x) {
        var m = attMark(st.id, tk, x), later = ses.indexOf(x) > ses.indexOf(now);
        var k = m && word[m.st] ? m.st : later ? 'later' : 'none';
        if (k === 'p') isIn = true;
        var lab = attSesWord(x) + ': ' + (word[k] || (later ? 'not open yet' : 'not marked'));
        return '<i class="ad-dot ad-' + k + '" title="' + lab + '" aria-label="' + lab + '"></i>';
      }).join('');
      if (isIn) inN++;
      return '<li class="ad-row' + (st.id === UI.user.id ? ' ad-me' : '') + '"><span class="ad-nm">' + esc(st.name) + (st.id === UI.user.id ? ' <em>(you)</em>' : '') + (off ? ' <em>· ' + esc(off) + '</em>' : '') + '</span><span class="ad-dots" role="img" aria-label="' + esc(st.name) + '">' + dots + '</span></li>';
    }).join('');
    var head = '<span class="ad-cols" aria-hidden="true">' + ses.map(function (x) { return '<b>' + attSesWord(x).slice(0, 3) + '</b>'; }).join('') + '</span>';
    return '<div class="card ad-card' + (compact ? ' ad-compact' : '') + '"><div class="ad-hd"><span><b>Team today</b><em>' + inN + ' of ' + ppl.length + ' in</em></span>' + head + '</div>' +
      '<ul class="ad-list">' + rows + '</ul>' +
      '<p class="ad-key"><span><i class="ad-dot ad-p"></i>Present</span><span><i class="ad-dot ad-a"></i>Absent</span><span><i class="ad-dot ad-l"></i>Leave</span><span><i class="ad-dot ad-none"></i>Not marked</span></p></div>';
  }
  // On the Attendance screen: under the marking card for markers, and under "My attendance" for everyone else.
  var attSimpleDots = attRegister;
  attRegister = function () { return attSimpleDots() + attDots(false); };
  var attMineDots = attMine;
  attMine = function () { return attMineDots() + (attMarker() ? '' : attDots(false)); };
  // On Home for every role, so it is seen without opening Attendance.
  var homeDots = SCREENS.home;
  SCREENS.home = function () {
    // Team today, then bills to pay suppliers (owner 18 Dec 2026, 11:21 pm).
    var h = homeDots(), owe = typeof histOweCard === 'function' ? histOweCard('all') : '', d = attDots(true);
    // "To pay suppliers" sits between the shortcut icons (Accounts …) and Channels (owner 19 Dec 2026, 1:07 am).
    var ch = owe ? h.indexOf('<!--kiro-owe-->') : -1;   // right under the shortcut sections (Channels removed 20 Dec 2026)
    if (owe && ch < 0) ch = h.indexOf('<div class="wl-two wl-solo"><div><h2 class="wl-h">Channels');
    if (owe && ch < 0) ch = h.indexOf('<section class="erp-card erp-chart"');   // computers: right under Shortcuts
    if (ch > 0) h = h.slice(0, ch) + '<div class="ow-home">' + owe + '</div>' + h.slice(ch); else d += owe;
    if (!d) return h;
    // Put it inside the page, before the bottom bar (it was landing inside the bar on phones, 18 Dec 2026).
    var nav = h.indexOf('<nav class="nav'), i = h.lastIndexOf('</main>', nav > 0 ? nav : h.length);
    if (i < 0) i = h.lastIndexOf('</div>', nav > 0 ? nav : h.length);
    return i > 0 ? h.slice(0, i) + '<div class="ad-home">' + d + '</div>' + h.slice(i) : h + d;
  };
