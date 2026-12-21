  // ---------- Cash drawer count every day (owner 20 Dec 2026, 10:39 pm) ----------
  // At closing time the app asks for the cash in the drawer. If it was not done that night, it asks the next morning.
  // When the count does not match, the owner (and managers) get an alert until they tap Seen.
  // Money is in paise. Expected = opening cash + cash from bills + credit paid back in cash − cash expenses.
  function dcList() { return (S.dayCloses || []).filter(function (x) { return inBranch(x); }); }
  function dcFor(day) { return dcList().filter(function (x) { return x.day === day; })[0] || null; }
  function dcCan() { return !!UI.user && (can('reports') || can('collect')); }
  function dcBoss() { return isOwner() || can('staff'); }
  function dcAt() { return (S.settings && S.settings.dayCloseAt) || '21:00'; }
  function dcPrevCounted(day) {
    var prev = dcList().filter(function (x) { return x.day < day; }).sort(function (a, b) { return a.day < b.day ? 1 : -1; })[0];
    return prev ? prev.counted : 0;
  }
  function dcCalc(day, open) {
    var st = dayStats(day);
    return { st: st, open: open, cashSales: st.by.cash, repayCash: st.repayCash, cashExp: st.cashExp, expected: open + st.by.cash + st.repayCash - st.cashExp };
  }
  function dcDayKey(offset) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - offset); return dayKeyOf(d.toISOString()); }
  // A past day (up to 3 days back) that had bills but no drawer count.
  function dcMissedDay() {
    for (var i = 1; i <= 3; i++) { var k = dcDayKey(i); if (!dcFor(k) && dayStats(k).count > 0) return k; }
    return null;
  }
  function dcEveningDue() {
    var now = new Date(), hm = ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2), tk = todayKey();
    return hm >= dcAt() && !dcFor(tk) && dayStats(tk).count > 0 ? tk : null;
  }
  function dcDiffWord(d) { return d === 0 ? 'matches' : d > 0 ? 'has ' + money(d) + ' extra' : 'is short by ' + money(-d); }
  function dcOpenAlerts() { return dcBoss() ? dcList().filter(function (x) { return x.diff !== 0 && !x.seen; }).sort(function (a, b) { return a.day < b.day ? 1 : -1; }) : []; }

  // The count pop-up (used at night, in the morning, and from Close day).
  ACT.dcCount = function (el) { if (!dcCan()) return toast('Ask the owner, manager or cashier to count the drawer.'); UI.dcVal = null; openSheet('dcCount', { day: (el && el.dataset && el.dataset.arg) || todayKey() }); };
  SHEETS.dcCount = function (a) {
    var day = a.day, late = day !== todayKey(), had = dcFor(day), open = had ? had.open : dcPrevCounted(day), c = dcCalc(day, open);
    var when = late ? fmtDate(day + 'T12:00:00') : 'today';
    return { title: late ? 'Count the drawer for ' + fmtDate(day + 'T12:00:00') : 'Count the cash drawer', body: '<form class="form dc-form" data-submit="dcSave" data-day="' + day + '" novalidate>' +
      (late ? '<p class="dc-late">' + ic('alert', 18, 2.4) + '<span>The drawer was not counted on the night of ' + esc(when) + '. Count it now before you start.</span></p>' : '') +
      '<div class="zs">' +
        '<div class="zs-row"><span class="zs-tx"><span class="zs-t">Opening cash</span><span class="zs-s">From the last count</span></span><span class="zs-r tnum">' + money(open) + '</span></div>' +
        '<div class="zs-row"><span class="zs-tx"><span class="zs-t">+ Cash from bills</span></span><span class="zs-r tnum">' + money(c.cashSales) + '</span></div>' +
        (c.repayCash ? '<div class="zs-row"><span class="zs-tx"><span class="zs-t">+ Credit paid back in cash</span></span><span class="zs-r tnum">' + money(c.repayCash) + '</span></div>' : '') +
        (c.cashExp ? '<div class="zs-row"><span class="zs-tx"><span class="zs-t">− Cash expenses</span></span><span class="zs-r tnum">' + money(c.cashExp) + '</span></div>' : '') +
        '<div class="zs-row dc-exp"><span class="zs-tx"><span class="zs-t">Should be in the drawer</span></span><span class="zs-r tnum"><b>' + money(c.expected) + '</b></span></div>' +
      '</div>' +
      field('dc-counted', 'Cash you counted in the drawer', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="dc-counted" data-in="dcVal" inputmode="decimal" autocomplete="off" placeholder="0"></div>') +
      '<p class="dc-live" id="dc-live" aria-live="polite"></p>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save count</button></form>' };
  };
  INP.dcVal = function (el) {
    var f = el.closest('form'), day = f && f.dataset.day, out = document.getElementById('dc-live'); if (!out || !day) return;
    if (el.value.trim() === '') { out.textContent = ''; out.className = 'dc-live'; return; }
    var had = dcFor(day), c = dcCalc(day, had ? had.open : dcPrevCounted(day)), v = E.parseRupees(el.value);
    if (v == null || isNaN(v)) { out.textContent = ''; return; }
    var d = v - c.expected; out.textContent = d === 0 ? 'Matches exactly.' : d > 0 ? money(d) + ' more than it should be.' : 'Short by ' + money(-d) + '.';
    out.className = 'dc-live ' + (d === 0 ? 'ok' : 'bad');
  };
  SUB.dcSave = function (form) {
    if (!dcCan()) return sheetErr('Only the owner, a manager or a cashier can count the drawer.');
    var day = form.dataset.day, raw = (form.querySelector('#dc-counted').value || '').trim();
    if (!raw) return sheetErr('Type the cash you counted. Type 0 if the drawer is empty.');
    var v = E.parseRupees(raw); if (v == null || isNaN(v) || v < 0) return sheetErr('Type the amount in rupees, like 2500.');
    var old = dcFor(day), c = dcCalc(day, old ? old.open : dcPrevCounted(day));
    var rec = { id: old ? old.id : uid(), day: day, branchId: curBranch().id, open: c.open, cashSales: c.cashSales, repayCash: c.repayCash, cashExp: c.cashExp,
      expected: c.expected, counted: v, diff: v - c.expected, by: UI.user ? UI.user.name : '', byRole: UI.user ? UI.user.role : '', at: nowIso(), late: day !== todayKey(), seen: false };
    S.dayCloses = (S.dayCloses || []).filter(function (x) { return x.id !== rec.id; }).concat([rec]);
    persist([kvOp('dayCloses'), auditOp('Cash drawer counted', fmtDate(day + 'T12:00:00') + (rec.late ? ' (next morning)' : '') + ': counted ' + money(v) + ', should be ' + money(c.expected) + ', ' + dcDiffWord(rec.diff))]);
    closeSheet(true); render();
    if (rec.diff === 0) return toast('Saved. The drawer matches.');
    toast('Saved. The drawer ' + dcDiffWord(rec.diff) + '. The owner is alerted.');
    if (!isOwner()) openSheet('dcTell', { id: rec.id });
  };
  // Not the owner: offer to tell the owner on WhatsApp too (KIRO cannot send it by itself).
  SHEETS.dcTell = function (a) {
    var r = (S.dayCloses || []).filter(function (x) { return x.id === a.id; })[0], own = (S.staff || []).filter(function (s) { return s.role === 'owner' && s.mobile; })[0];
    if (!r) return { title: 'Drawer', body: '' };
    var msg = (S.settings.shop.name || 'KIRO') + ': cash drawer for ' + fmtDate(r.day + 'T12:00:00') + ' ' + dcDiffWord(r.diff) + '. Counted ' + money(r.counted) + ', should be ' + money(r.expected) + '. Counted by ' + r.by + '.';
    return { title: 'Tell the owner', body: '<div class="form"><p style="margin:0">The owner sees this alert in KIRO. You can also send it on WhatsApp now.</p>' +
      (own ? '<a class="btn btn-primary block" href="https://wa.me/' + waNum(own.mobile) + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener">' + ic('send', 20, 2.2) + 'Send to ' + esc(own.name) + ' on WhatsApp</a>' : '<p class="t2" style="margin:0">The owner has no mobile number saved, so only the in-app alert is shown.</p>') +
      '<button type="button" class="btn btn-outline block" data-act="closeSheet">Done</button></div>' };
  };
  ACT.dcSeen = function (el) {
    if (!dcBoss()) return;
    var r = (S.dayCloses || []).filter(function (x) { return x.id === el.dataset.arg; })[0]; if (!r) return;
    r.seen = true; r.seenBy = UI.user ? UI.user.name : 'Owner'; r.seenAt = nowIso();
    persist([kvOp('dayCloses'), auditOp('Drawer difference seen', fmtDate(r.day + 'T12:00:00') + ': ' + dcDiffWord(r.diff))]);
    render(); if (UI.sheet && UI.sheet.name === 'notif') renderSheet();
  };

  // Bell alerts for the owner and managers.
  var dcAlertsBase = alertsList;
  alertsList = function () {
    var list = dcAlertsBase.apply(this, arguments);
    dcOpenAlerts().slice(0, 5).forEach(function (r) {
      list.unshift({ tone: 'bad', icon: 'cash', title: 'Cash drawer ' + dcDiffWord(r.diff), sub: fmtDate(r.day + 'T12:00:00') + ' · counted by ' + (r.by || 'staff') + ' · should be ' + money(r.expected), act: 'dcSeen', arg: r.id, btn: 'Seen' });
    });
    return list;
  };

  // Banners: the owner's alert, the morning ask, the closing-time ask.
  var dcBannerBase = banner;
  banner = function () {
    var b = dcBannerBase();
    if (!UI.user || UI.screen === 'signin' || !S.settings) return b;
    var al = dcOpenAlerts()[0];
    if (al) b = '<div class="dc-due dc-bad" role="alert"><span class="dc-ic" aria-hidden="true">' + ic('alert', 18, 2.4) + '</span><span class="grow"><b>Cash drawer ' + esc(dcDiffWord(al.diff)) + '</b><em>' + esc(fmtDate(al.day + 'T12:00:00')) + ' · counted by ' + esc(al.by || 'staff') + '. Should be ' + money(al.expected) + ', counted ' + money(al.counted) + '.</em></span><button type="button" class="dc-go" data-act="dcSeen" data-arg="' + al.id + '">Seen</button></div>' + b;
    if (!dcCan()) return b;
    var miss = dcMissedDay();
    if (miss) return '<div class="dc-due dc-miss" role="status"><span class="dc-ic" aria-hidden="true">' + ic('cash', 18, 2.4) + '</span><span class="grow"><b>Drawer not counted for ' + esc(fmtDate(miss + 'T12:00:00')) + '</b><em>Count it before you start today.</em></span><button type="button" class="dc-go" data-act="dcCount" data-arg="' + miss + '">Count now</button></div>' + b;
    var eve = dcEveningDue();
    if (eve) return '<div class="dc-due" role="status"><span class="dc-ic" aria-hidden="true">' + ic('cash', 18, 2.4) + '</span><span class="grow"><b>Closing time: count the cash drawer</b><em>Type the cash in the drawer before you leave.</em></span><button type="button" class="dc-go" data-act="dcCount" data-arg="' + eve + '">Count now</button></div>' + b;
    return b;
  };

  // Morning: open the count pop-up once by itself when yesterday's count is missing.
  var dcRenderBase = render;
  render = function () {
    var r = dcRenderBase.apply(this, arguments);
    try {
      if (!UI.dcAsked && UI.user && !UI.sheet && UI.screen !== 'signin' && UI.screen !== 'loading' && dcCan()) {
        var miss = dcMissedDay();
        if (miss) { UI.dcAsked = true; setTimeout(function () { if (!UI.sheet) { UI.dcVal = null; openSheet('dcCount', { day: miss }); } }, 400); }
      }
    } catch (e) { /* never block the app */ }
    return r;
  };

  // Close day screen: the count is saved with the day, and the reminder time can be changed.
  var dcSaveDayBase = ACT.saveDay;
  ACT.saveDay = function (el) {
    if (UI.countedCash == null) { toast('Type the cash you counted first.'); var i = document.getElementById('counted-cash'); if (i) try { i.focus(); } catch (e) {} return; }
    var tk = todayKey(), st = dayStats(tk), open = UI.openCash || 0, exp = open + st.by.cash + st.repayCash - st.cashExp, old = dcFor(tk);
    var rec = { id: old ? old.id : uid(), day: tk, branchId: curBranch().id, open: open, cashSales: st.by.cash, repayCash: st.repayCash, cashExp: st.cashExp, expected: exp, counted: UI.countedCash, diff: UI.countedCash - exp,
      by: UI.user ? UI.user.name : '', byRole: UI.user ? UI.user.role : '', at: nowIso(), late: false, seen: false };
    S.dayCloses = (S.dayCloses || []).filter(function (x) { return x.id !== rec.id; }).concat([rec]);
    persist([kvOp('dayCloses')]);
    dcSaveDayBase(el);
    if (rec.diff !== 0 && !isOwner()) setTimeout(function () { if (!UI.sheet) openSheet('dcTell', { id: rec.id }); }, 300);
  };
  var dcCloseBase = SCREENS.closeday;
  SCREENS.closeday = function () {
    if (UI.openCash == null) UI.openCash = dcPrevCounted(todayKey());
    var h = dcCloseBase.apply(this, arguments), had = dcFor(todayKey());
    var at = dcAt(), opts = ['18:00', '19:00', '20:00', '21:00', '22:00', '23:00', '23:30'].map(function (t) { return '<option value="' + t + '"' + (t === at ? ' selected' : '') + '>' + t + '</option>'; }).join('');
    var extra = (had ? '<p class="dc-done">' + ic('check', 16, 2.6) + 'Counted at ' + esc(fmtTime(had.at)) + ' by ' + esc(had.by || 'staff') + ': drawer ' + esc(dcDiffWord(had.diff)) + '.</p>' : '') +
      (isOwner() ? '<label class="dc-at"><span>Ask to count the drawer at</span><select class="input" data-ch="dcAtSet">' + opts + '</select></label>' : '');
    return h.replace('<div class="btnrow"><button class="btn btn-outline flex1" data-act="printDay">', extra + '<div class="btnrow"><button class="btn btn-outline flex1" data-act="printDay">');
  };
  CH.dcAtSet = function (el) {
    if (!isOwner()) return;
    S.settings.dayCloseAt = el.value; persist([kvOp('settings'), auditOp('Setting changed', 'Drawer count reminder at ' + el.value)]);
    toast('The app asks to count the drawer at ' + el.value + ' every day.');
  };
