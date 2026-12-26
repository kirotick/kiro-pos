  // ---------- Table reservations (owner 26 Dec 2026, from a "Make a reservation" picture) ----------
  // Data (kept on this device with everything else, in S.reservations; backed up and restored with it):
  //   { id, at, by, branchId, name, phone, date 'YYYY-MM-DD', time 'HH:MM', people, tableIds[], notes,
  //     status 'booked' | 'arrived' | 'no_show' | 'cancelled', reason, changedAt }
  // Business hours: S.settings.resv = { open 'HH:MM', close 'HH:MM', sit minutes, off [0..6 weekdays, 0 = Sunday] }.
  // Rules: a table cannot be booked twice for overlapping times (time .. time + sitting); the chosen tables must seat
  // everyone; no date in the past, no day off, no time outside business hours. Cancelling needs a reason and is logged.
  if (KV_KEYS.indexOf('reservations') < 0) KV_KEYS.push('reservations');
  if (!S.reservations) S.reservations = [];
  SCREEN_PERM.resv = 'tables'; SCREEN_PERM.resvNew = 'tables';
  if (typeof SCREEN_NAME !== 'undefined') { SCREEN_NAME.resv = 'Reservations'; SCREEN_NAME.resvNew = 'Make a reservation'; }
  if (typeof WS_OF !== 'undefined') { WS_OF.resv = 'selling'; WS_OF.resvNew = 'selling'; }

  var RV_DEF = { open: '11:00', close: '23:00', sit: 90, off: [] };
  var RV_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var RV_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function rvHours() { var h = (S.settings && S.settings.resv) || {}; return { open: h.open || RV_DEF.open, close: h.close || RV_DEF.close, sit: +h.sit || RV_DEF.sit, off: Array.isArray(h.off) ? h.off : [] }; }
  function rvMin(t) { var m = /^(\d{2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : -1; }
  function rvHM(n) { return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); }
  function rvTime12(t) { var n = rvMin(t); if (n < 0) return ''; var h = Math.floor(n / 60), m = n % 60; return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); }
  function rvToday() { return todayKey(); }
  function rvDayAdd(k, d) { var p = k.split('-'), x = new Date(+p[0], +p[1] - 1, +p[2] + d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }
  function rvWeekday(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).getDay(); }
  function rvDateWords(k) { var p = k.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2]); return RV_DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + RV_MONTHS[d.getMonth()].slice(0, 3) + (p[0] !== rvToday().slice(0, 4) ? ' ' + p[0] : ''); }
  function rvNowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  // Booking times: every 15 minutes from opening until 30 minutes before closing (a close after midnight counts as next day).
  function rvSlots(date) {
    var h = rvHours(), a = rvMin(h.open), b = rvMin(h.close), out = [];
    if (a < 0 || b < 0) return out;
    if (b <= a) b += 24 * 60;
    for (var t = a; t <= b - 30; t += 15) {
      if (t >= 24 * 60) break;
      if (date === rvToday() && t < rvNowMin() + 15) continue;
      out.push(rvHM(t));
    }
    return out;
  }
  function rvActive() { return (S.reservations || []).filter(function (r) { return r.status === 'booked' && inBranch(r); }); }
  // Tables taken at that date and time (another booking overlaps the sitting).
  function rvTaken(date, time, skipId) {
    var t = rvMin(time), sit = rvHours().sit, out = {};
    if (t < 0) return out;
    rvActive().forEach(function (r) {
      if (r.id === skipId || r.date !== date) return;
      var s = rvMin(r.time);
      if (s < t + sit && t < s + sit) r.tableIds.forEach(function (id) { out[id] = r; });
    });
    return out;
  }
  // The next booking for a table today, from 30 minutes ago to the next 3 hours (shown on Home and Tables).
  function resvSoon(tableId) {
    var k = rvToday(), now = rvNowMin();
    return rvActive().filter(function (r) { return r.date === k && r.tableIds.indexOf(tableId) >= 0 && rvMin(r.time) >= now - 30 && rvMin(r.time) <= now + 180; })
      .sort(function (a, b) { return a.time < b.time ? -1 : 1; })[0] || null;
  }
  function rvTableName(id) { var t = S.tables.filter(function (x) { return x.id === id; })[0]; return t ? t.name : 'a removed table'; }
  function rvTablesWord(ids) { return ids.map(rvTableName).join(' + '); }

  // ---------- the draft (what is typed on Make a reservation) ----------
  function rvDraft() {
    if (!UI.rv) {
      var k = rvToday(), sl = rvSlots(k);
      UI.rv = { name: '', phone: '', date: k, time: '', people: 2, notes: '', tables: [], area: (S.areas[0] || {}).id || '', month: k.slice(0, 7), err: {} };
      if (!sl.length) UI.rv.date = rvNextOpen(k);
    }
    return UI.rv;
  }
  function rvNextOpen(k) { for (var i = 0; i < 60; i++) { var d = rvDayAdd(k, i); if (rvHours().off.indexOf(rvWeekday(d)) < 0 && rvSlots(d).length) return d; } return k; }
  function rvKeep() {           // copy what is typed into the draft before the screen is redrawn
    var d = UI.rv; if (!d) return;
    var v = function (id) { var e = document.getElementById(id); return e ? e.value : null; };
    if (v('rv-name') != null) d.name = v('rv-name');
    if (v('rv-phone') != null) d.phone = v('rv-phone');
    if (v('rv-notes') != null) d.notes = v('rv-notes');
    if (v('rv-time') != null) d.time = v('rv-time');
  }

  function rvCalendar(d) {
    var p = d.month.split('-'), y = +p[0], m = +p[1] - 1, first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
    var today = rvToday(), off = rvHours().off, cells = '';
    for (var i = 0; i < lead; i++) cells += '<span class="rv-cd blank" aria-hidden="true"></span>';
    for (var n = 1; n <= days; n++) {
      var k = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(n).padStart(2, '0');
      var past = k < today, closed = off.indexOf(new Date(y, m, n).getDay()) >= 0, on = k === d.date, isToday = k === today;
      var no = past || closed;
      cells += '<button type="button" class="rv-cd' + (on ? ' on' : '') + (isToday ? ' today' : '') + (closed && !past ? ' closed' : '') + '" data-act="rvDate" data-arg="' + k + '"' +
        (no ? ' disabled' : '') + ' aria-pressed="' + on + '" aria-label="' + esc(rvDateWords(k)) + (closed ? ', closed' : '') + '">' + n + '</button>';
    }
    var canPrev = d.month > today.slice(0, 7);
    return '<div class="rv-cal" role="group" aria-label="Date to come">' +
      '<div class="rv-calh"><button type="button" class="rv-arr" data-act="rvMonth" data-arg="-1"' + (canPrev ? '' : ' disabled') + ' aria-label="Previous month">' + ic('back', 16, 2.4) + '</button>' +
      '<b>' + RV_MONTHS[m] + ' ' + y + '</b><button type="button" class="rv-arr fwd" data-act="rvMonth" data-arg="1" aria-label="Next month">' + ic('back', 16, 2.4) + '</button></div>' +
      '<div class="rv-wk" aria-hidden="true"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div>' +
      '<div class="rv-days">' + cells + '</div></div>';
  }
  // A table drawn from above: the table with its chairs (half on each side), its name and seats.
  function rvTableTile(t, d, taken) {
    var seats = Math.max(1, Math.min(12, +t.seats || 2)), top = Math.ceil(seats / 2), bot = seats - top;
    var sel = d.tables.indexOf(t.id) >= 0, busy = taken[t.id];
    var chairs = function (n) { var s = ''; for (var i = 0; i < n; i++) s += '<i></i>'; return '<span class="rv-ch">' + s + '</span>'; };
    var label = 'Table ' + t.name + ', ' + seats + ' seats' + (busy ? ', booked at ' + rvTime12(busy.time) : sel ? ', chosen' : ', free');
    return '<button type="button" class="rv-tb' + (sel ? ' on' : '') + (busy ? ' busy' : '') + '" data-act="rvTable" data-arg="' + t.id + '"' + (busy ? ' disabled' : '') +
      ' aria-pressed="' + sel + '" aria-label="' + esc(label) + '">' + chairs(top) +
      '<span class="rv-top"><b>' + esc(t.name) + '</b>' + (sel ? ic('check', 18, 2.6) : '<small>' + (busy ? 'Booked ' + esc(rvTime12(busy.time)) : seats + ' seats') + '</small>') + '</span>' +
      chairs(bot) + '</button>';
  }
  function rvErr(d, k) { return d.err[k] ? '<p class="rv-err" id="rv-e-' + k + '" role="alert">' + esc(d.err[k]) + '</p>' : ''; }

  SCREENS.resvNew = function () {
    setTop('surface');
    var d = rvDraft(), slots = rvSlots(d.date), h = rvHours();
    if (d.time && slots.indexOf(d.time) < 0) d.time = '';
    var taken = rvTaken(d.date, d.time, null);
    d.tables = d.tables.filter(function (id) { return !taken[id] && S.tables.some(function (t) { return t.id === id; }); });
    var areas = S.areas.length ? S.areas : [{ id: '', name: 'Tables' }];
    if (!areas.some(function (a) { return a.id === d.area; })) d.area = areas[0].id;
    var inArea = S.tables.filter(function (t) { return !S.areas.length || t.areaId === d.area; });
    var seatsChosen = d.tables.reduce(function (s, id) { var t = S.tables.filter(function (x) { return x.id === id; })[0]; return s + (t ? +t.seats || 0 : 0); }, 0);
    var form =
      '<div class="rv-form">' +
      '<label class="rv-l" for="rv-name">Full name</label><input id="rv-name" class="input' + (d.err.name ? ' bad' : '') + '" maxlength="60" autocomplete="off" placeholder="Guest\'s name" value="' + esc(d.name) + '"' + (d.err.name ? ' aria-invalid="true" aria-describedby="rv-e-name"' : '') + '>' + rvErr(d, 'name') +
      '<label class="rv-l" for="rv-phone">Phone number</label><input id="rv-phone" class="input' + (d.err.phone ? ' bad' : '') + '" inputmode="tel" maxlength="16" autocomplete="off" placeholder="' + (isIN() ? '98765 43210' : 'Phone') + '" value="' + esc(d.phone) + '"' + (d.err.phone ? ' aria-invalid="true" aria-describedby="rv-e-phone"' : '') + '>' + rvErr(d, 'phone') +
      '<span class="rv-l">Date to come</span><div class="rv-datebox">' + ic('calendar', 16, 2) + '<b>' + esc(rvDateWords(d.date)) + '</b></div>' + rvCalendar(d) + rvErr(d, 'date') +
      '<label class="rv-l" for="rv-time">Time to come</label>' +
      (slots.length ? '<select id="rv-time" class="input' + (d.err.time ? ' bad' : '') + '"><option value="">Choose a time</option>' +
        slots.map(function (s) { return '<option value="' + s + '"' + (s === d.time ? ' selected' : '') + '>' + rvTime12(s) + '</option>'; }).join('') + '</select>'
        : '<p class="rv-none">No times left on this day. Choose another day.</p>') + rvErr(d, 'time') +
      '<span class="rv-l" id="rv-pl">Number of people</span><div class="rv-step" role="group" aria-labelledby="rv-pl">' +
      '<button type="button" class="rv-sb" data-act="rvPeople" data-arg="-1" aria-label="One person less"' + (d.people <= 1 ? ' disabled' : '') + '>−</button>' +
      '<output aria-live="polite">' + d.people + (d.people === 1 ? ' person' : ' people') + '</output>' +
      '<button type="button" class="rv-sb" data-act="rvPeople" data-arg="1" aria-label="One person more"' + (d.people >= 99 ? ' disabled' : '') + '>+</button></div>' +
      '<label class="rv-l" for="rv-notes">Notes</label><textarea id="rv-notes" class="input" rows="2" maxlength="200" placeholder="For example: birthday cake, window seat">' + esc(d.notes) + '</textarea>' +
      '</div>';
    var pick =
      '<section class="rv-pick" aria-labelledby="rv-pt"><h2 class="rv-l" id="rv-pt" tabindex="-1">Choose table' + (d.people > 4 ? 's' : '') + '</h2>' +
      (areas.length > 1 ? '<div class="rv-tabs" role="tablist">' + areas.map(function (a) {
        var on = a.id === d.area;
        return '<button type="button" role="tab" class="rv-tab' + (on ? ' on' : '') + '" aria-selected="' + on + '" data-act="rvArea" data-arg="' + esc(a.id) + '">' + esc(a.name) + '</button>';
      }).join('') + '</div>' : '') +
      (d.time ? '' : '<p class="rv-hint">Choose a time first: tables booked at that time are shown as taken.</p>') +
      '<div class="rv-floor">' + (inArea.length ? inArea.map(function (t) { return rvTableTile(t, d, taken); }).join('') : '<p class="rv-none">No tables here. Add them in Settings → Kitchen and menu → Tables.</p>') + '</div>' +
      '<p class="rv-sum' + (d.tables.length && seatsChosen < d.people ? ' warn' : '') + '" aria-live="polite">' +
      (d.tables.length ? 'Chosen: ' + esc(rvTablesWord(d.tables)) + ' · ' + seatsChosen + ' seats for ' + d.people + (seatsChosen < d.people ? '. Add another table so everyone has a seat.' : '') : 'Tap a table to choose it. Tap more than one for a big group.') +
      '</p>' + rvErr(d, 'tables') + '</section>';
    return '<div class="screen rv-screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Make a reservation</h1></div>' +
      '<div class="content rv-wrap">' + form + pick + '</div>' +
      '<div class="rv-bar"><button type="button" class="btn btn-soft" data-act="rvCancelDraft">Cancel</button>' +
      '<button type="button" class="btn btn-primary" data-act="rvSave">Book table</button></div>' +
      '<p class="rv-foot">Open ' + esc(rvTime12(h.open)) + ' to ' + esc(rvTime12(h.close)) + ' · each booking holds the table for ' + h.sit + ' minutes</p></div>' + navHtml('');
  };

  ACT.resvNew = function () { UI.rv = null; go('resvNew'); };
  ACT.rvDate = function (el) { rvKeep(); var d = rvDraft(); d.date = el.dataset.arg; d.err.date = ''; render(); };
  ACT.rvMonth = function (el) {
    rvKeep(); var d = rvDraft(), p = d.month.split('-'), x = new Date(+p[0], +p[1] - 1 + (+el.dataset.arg), 1);
    var mk = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0');
    if (mk >= rvToday().slice(0, 7)) d.month = mk;
    render();
  };
  ACT.rvTime = function () { rvKeep(); rvDraft().err.time = ''; render(); };
  ACT.rvPeople = function (el) { rvKeep(); var d = rvDraft(); d.people = Math.max(1, Math.min(99, d.people + (+el.dataset.arg))); render(); };
  ACT.rvArea = function (el) { rvKeep(); rvDraft().area = el.dataset.arg; render(); };
  ACT.rvTable = function (el) {
    rvKeep(); var d = rvDraft(), id = el.dataset.arg, i = d.tables.indexOf(id);
    if (i >= 0) d.tables.splice(i, 1); else d.tables.push(id);
    d.err.tables = ''; render();
  };
  ACT.rvCancelDraft = function () { UI.rv = null; go('resv'); };
  // Checks everything, saves, and says what was booked.
  function rvCheck(d) {
    var e = {}, slots = rvSlots(d.date), taken = rvTaken(d.date, d.time, null), h = rvHours();
    var seats = d.tables.reduce(function (s, id) { var t = S.tables.filter(function (x) { return x.id === id; })[0]; return s + (t ? +t.seats || 0 : 0); }, 0);
    if (!d.name.trim()) e.name = 'Type the guest\'s name.';
    var ph = d.phone.replace(/[\s()-]/g, '');
    if (!ph) e.phone = 'Type a phone number, so you can call if plans change.';
    else if (!validPhone(ph)) e.phone = isIN() ? 'Type a 10-digit mobile number, like 98765 43210.' : 'Type a valid phone number.';
    if (d.date < rvToday()) e.date = 'This day has passed. Choose today or later.';
    else if (h.off.indexOf(rvWeekday(d.date)) >= 0) e.date = 'The shop is closed on ' + RV_DAYS[rvWeekday(d.date)] + 'days. Choose another day.';
    if (!d.time) e.time = 'Choose a time.';
    else if (slots.indexOf(d.time) < 0) e.time = 'This time is outside business hours or has passed. Choose another.';
    if (!d.tables.length) e.tables = 'Choose a table.';
    else if (d.tables.some(function (id) { return taken[id]; })) e.tables = 'A chosen table was just booked for that time. Choose another.';
    else if (seats < d.people) e.tables = 'These tables seat ' + seats + '. Choose tables for ' + d.people + ' people.';
    return e;
  }
  ACT.rvSave = function () {
    rvKeep(); var d = rvDraft(); d.err = rvCheck(d);
    var bad = Object.keys(d.err).filter(function (k) { return d.err[k]; });
    if (bad.length) { render(); setTimeout(function () { var f = document.getElementById('rv-' + (bad[0] === 'tables' ? 'pt' : bad[0] === 'date' ? 'name' : bad[0])); if (f && f.focus) f.focus(); }, 30); return; }
    var r = { id: uid(), at: nowIso(), by: UI.user ? UI.user.name : 'Owner', branchId: curBranch().id, name: d.name.trim().slice(0, 60), phone: d.phone.replace(/[\s()-]/g, ''),
      date: d.date, time: d.time, people: d.people, tableIds: d.tables.slice(), notes: d.notes.trim().slice(0, 200), status: 'booked' };
    S.reservations.push(r);
    persist([kvOp('reservations'), auditOp('Reservation made', r.name + ', ' + r.people + ' people, ' + rvDateWords(r.date) + ' ' + rvTime12(r.time) + ', table ' + rvTablesWord(r.tableIds))]);
    UI.rv = null; UI.rvDay = r.date === rvToday() ? 'today' : 'upcoming';
    toast('Booked: ' + rvTablesWord(r.tableIds) + ' for ' + r.name + ', ' + rvDateWords(r.date) + ' at ' + rvTime12(r.time) + '.');
    go('resv');
  };

  // ---------- Reservation list ----------
  var RV_STATUS = { booked: 'Booked', arrived: 'Arrived', no_show: 'Did not come', cancelled: 'Cancelled' };
  SCREENS.resv = function () {
    setTop('surface');
    var f = UI.rvDay || 'today', k = rvToday(), mine = (S.reservations || []).filter(inBranch);
    var pick = {
      today: function (r) { return r.date === k; },
      tomorrow: function (r) { return r.date === rvDayAdd(k, 1); },
      upcoming: function (r) { return r.date >= k && r.status === 'booked'; },
      past: function (r) { return r.date < k || r.status !== 'booked'; }
    }[f] || function () { return true; };
    var list = mine.filter(pick).sort(function (a, b) { var x = a.date + a.time, y = b.date + b.time; return f === 'past' ? (x < y ? 1 : -1) : (x < y ? -1 : 1); });
    var chips = [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['upcoming', 'All upcoming'], ['past', 'Past and closed']].map(function (c) {
      var n = mine.filter({ today: function (r) { return r.date === k && r.status === 'booked'; }, tomorrow: function (r) { return r.date === rvDayAdd(k, 1) && r.status === 'booked'; } }[c[0]] || function () { return false; }).length;
      return '<button type="button" class="chip' + (f === c[0] ? ' on' : '') + '" data-act="rvDay" data-arg="' + c[0] + '" aria-pressed="' + (f === c[0]) + '">' + c[1] + (n ? ' <span class="rv-n">' + n + '</span>' : '') + '</button>';
    }).join('');
    var canEdit = can('tables'), canCancel = can('collect') || can('settings');
    var rows = list.map(function (r) {
      var live = r.status === 'booked';
      return '<li class="rv-row ' + r.status + '"><div class="rv-when"><b>' + esc(rvTime12(r.time)) + '</b><small>' + esc(rvDateWords(r.date)) + '</small></div>' +
        '<div class="rv-who"><b>' + esc(r.name) + '</b><span>' + r.people + (r.people === 1 ? ' person' : ' people') + ' · table ' + esc(rvTablesWord(r.tableIds)) + '</span>' +
        '<a class="rv-tel" href="tel:' + esc(r.phone) + '">' + esc(r.phone) + '</a>' + (r.notes ? '<span class="rv-note">' + esc(r.notes) + '</span>' : '') +
        (r.reason ? '<span class="rv-note">Reason: ' + esc(r.reason) + '</span>' : '') + '</div>' +
        '<div class="rv-act"><span class="rv-st ' + r.status + '">' + RV_STATUS[r.status] + '</span>' +
        (live && canEdit ? '<button type="button" class="btn btn-primary btn-sm" data-act="rvArrived" data-arg="' + r.id + '">Arrived</button>' +
          '<button type="button" class="btn btn-soft btn-sm" data-act="rvNoShow" data-arg="' + r.id + '">Did not come</button>' : '') +
        (live && canCancel ? '<button type="button" class="btn btn-soft btn-sm" data-act="rvCancelAsk" data-arg="' + r.id + '">Cancel</button>' : '') + '</div></li>';
    }).join('');
    var empty = { today: 'No bookings today.', tomorrow: 'No bookings tomorrow.', upcoming: 'No bookings coming up.', past: 'Nothing here yet.' }[f];
    var h = rvHours();
    return '<div class="screen rv-list">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Reservations</h1>' +
      '<span class="topbar-actions">' + (can('settings') ? '<button class="btn btn-soft btn-sm" data-act="rvHours">' + ic('clock', 16, 2) + 'Business hours</button>' : '') +
      (canEdit ? '<button class="btn btn-primary btn-sm" data-act="resvNew">' + ic('plus', 16, 2.4) + 'Make a reservation</button>' : '') + '</span></div>' +
      '<div class="content"><div class="rv-chips">' + chips + '</div>' +
      '<p class="t2 rv-open">Open ' + esc(rvTime12(h.open)) + ' to ' + esc(rvTime12(h.close)) + (h.off.length ? ' · closed on ' + h.off.map(function (n) { return RV_DAYS[n]; }).join(', ') : '') + '</p>' +
      (rows ? '<ul class="rv-rows">' + rows + '</ul>' : '<div class="rv-empty"><p>' + empty + '</p>' + (canEdit ? '<button class="btn btn-primary" data-act="resvNew">Make a reservation</button>' : '') + '</div>') +
      '</div></div>' + navHtml('');
  };
  ACT.rvDay = function (el) { UI.rvDay = el.dataset.arg; render(); };
  function rvFind(id) { return (S.reservations || []).filter(function (r) { return r.id === id; })[0]; }
  function rvSet(r, status, reason, logWord) {
    r.status = status; r.changedAt = nowIso(); if (reason) r.reason = reason;
    persist([kvOp('reservations'), auditOp(logWord, r.name + ', ' + rvDateWords(r.date) + ' ' + rvTime12(r.time) + ', table ' + rvTablesWord(r.tableIds) + (reason ? '. Reason: ' + reason : ''))]);
  }
  // Arrived: mark it, then open the first table so the waiter can start the order.
  ACT.rvArrived = function (el) {
    var r = rvFind(el.dataset.arg); if (!r || r.status !== 'booked') return;
    rvSet(r, 'arrived', '', 'Reservation arrived');
    toast(r.name + ' arrived. Opening table ' + rvTableName(r.tableIds[0]) + '.');
    if (r.date === rvToday() && S.tables.some(function (t) { return t.id === r.tableIds[0]; }) && typeof ACT.tableTap === 'function') {
      var b = document.createElement('button'); b.dataset.arg = r.tableIds[0]; ACT.tableTap(b);
    } else render();
  };
  ACT.rvNoShow = function (el) { var r = rvFind(el.dataset.arg); if (!r || r.status !== 'booked') return; rvSet(r, 'no_show', '', 'Reservation: did not come'); toast('Marked as did not come. The table is free.'); render(); };
  ACT.rvCancelAsk = function (el) { openSheet('rvCancel', { id: el.dataset.arg }); };
  SHEETS.rvCancel = function () {
    var r = rvFind((UI.sheet.args || {}).id); if (!r) return { title: 'Cancel booking', body: '<p>This booking was not found.</p>' };
    return { title: 'Cancel this booking?', body: '<div class="form"><p style="margin:0"><b>' + esc(r.name) + '</b>, ' + esc(rvDateWords(r.date)) + ' at ' + esc(rvTime12(r.time)) + ', table ' + esc(rvTablesWord(r.tableIds)) + '.</p>' +
      '<label for="rv-why">Reason (kept in the activity log)</label><input id="rv-why" class="input" maxlength="120" placeholder="For example: guest called to cancel">' +
      '<p class="err" id="rv-why-e" role="alert"></p>' +
      '<button class="btn btn-primary block" data-act="rvCancelDo" data-arg="' + r.id + '">Cancel booking</button><button class="btn btn-soft block" data-act="closeSheet">Keep booking</button></div>' };
  };
  ACT.rvCancelDo = function (el) {
    var r = rvFind(el.dataset.arg), w = (document.getElementById('rv-why') || {}).value || '';
    if (w.trim().length < 3) { var e = document.getElementById('rv-why-e'); if (e) e.textContent = 'Type a short reason.'; return; }
    if (!r || r.status !== 'booked') { closeSheet(true); return; }
    rvSet(r, 'cancelled', w.trim().slice(0, 120), 'Reservation cancelled');
    closeSheet(true); toast('Booking cancelled. The table is free.'); render();
  };

  // ---------- Business hours ----------
  ACT.rvHours = function () { openSheet('rvHours', {}); };
  SHEETS.rvHours = function () {
    var h = rvHours(), opts = function (sel) { var s = ''; for (var t = 0; t < 24 * 60; t += 30) s += '<option value="' + rvHM(t) + '"' + (rvHM(t) === sel ? ' selected' : '') + '>' + rvTime12(rvHM(t)) + '</option>'; return s; };
    return { title: 'Business hours for bookings', body: '<div class="form">' +
      '<div class="rv-hgrid"><label>Opens<select id="rvh-open" class="input">' + opts(h.open) + '</select></label><label>Closes<select id="rvh-close" class="input">' + opts(h.close) + '</select></label></div>' +
      '<label for="rvh-sit">Each booking holds the table for</label><select id="rvh-sit" class="input">' + [60, 90, 120, 150, 180].map(function (m) { return '<option value="' + m + '"' + (m === h.sit ? ' selected' : '') + '>' + (m % 60 ? Math.floor(m / 60) + ' h ' + m % 60 + ' min' : m / 60 + (m === 60 ? ' hour' : ' hours')) + '</option>'; }).join('') + '</select>' +
      '<span class="rv-l">Closed on</span><div class="rv-off">' + [1, 2, 3, 4, 5, 6, 0].map(function (n) { var on = h.off.indexOf(n) >= 0; return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-act="rvOffDay" data-arg="' + n + '" aria-pressed="' + on + '">' + RV_DAYS[n] + '</button>'; }).join('') + '</div>' +
      '<p class="err" id="rvh-e" role="alert"></p><button class="btn btn-primary block" data-act="rvHoursSave">Save hours</button></div>' };
  };
  ACT.rvOffDay = function (el) { el.classList.toggle('on'); el.setAttribute('aria-pressed', String(el.classList.contains('on'))); };
  ACT.rvHoursSave = function () {
    var o = document.getElementById('rvh-open').value, c = document.getElementById('rvh-close').value, sit = +document.getElementById('rvh-sit').value;
    if (o === c) { document.getElementById('rvh-e').textContent = 'Opening and closing times must be different.'; return; }
    var off = [].slice.call(document.querySelectorAll('.rv-off .chip.on')).map(function (b) { return +b.dataset.arg; });
    if (off.length === 7) { document.getElementById('rvh-e').textContent = 'Keep at least one day open.'; return; }
    S.settings.resv = { open: o, close: c, sit: sit, off: off };
    persist([kvOp('settings'), auditOp('Booking hours changed', rvTime12(o) + ' to ' + rvTime12(c) + ', ' + sit + ' min per booking' + (off.length ? ', closed ' + off.map(function (n) { return RV_DAYS[n]; }).join(', ') : ''))]);
    closeSheet(true); toast('Business hours saved.'); render();
  };

  document.addEventListener('change', function (ev) { if (ev.target && ev.target.id === 'rv-time') ACT.rvTime(); });

  // ---------- where it shows up ----------
  // More → Kitchen and menu (phones and tablets in the old layout).
  var moreItemsRv = moreItems;
  moreItems = function () {
    var items = moreItemsRv.apply(this, arguments);
    if (can('tables')) {
      var n = rvActive().filter(function (r) { return r.date === rvToday(); }).length, sub = n ? n + ' today' : 'Book tables for guests';
      items.push({ group: 'shop', act: 'goto', arg: 'resv', icon: 'calendar', title: 'Reservations', sub: sub,
        html: '<button class="li" data-act="goto" data-arg="resv"><span class="aic info" aria-hidden="true">' + ic('calendar', 22) + '</span><span class="grow"><span class="t1">Reservations</span><span class="t2">' + esc(sub) + '</span></span>' + ic('chevron', 20) + '</button>' });
    }
    return items;
  };
  window.__kiroResv = { taken: rvTaken, slots: rvSlots, check: rvCheck, soon: resvSoon };   // tests
