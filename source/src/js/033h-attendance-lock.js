  // ---------- Attendance lock: no attendance, no sign-in (owner request 17 Dec 2026) ----------
  // For each person the owner can switch on "Attendance required to sign in". Then that person's login works only
  // on a day the owner or a manager has marked them Present (morning or afternoon). Marked Absent or On leave, or not
  // marked yet: sign-in and billing are refused. If a mark changes to Absent while they are signed in, they are
  // signed out within a minute. The owner never needs attendance. Needs a plan with Attendance.
  // A manager standing at the counter can mark the person present right there with their own quick PIN.
  // Rounds (owner 18 Dec 2026): Morning before 12 noon, Afternoon 12 to 5 pm, Evening after 5 pm.
  function attSesNow() { var h = new Date().getHours(); return h < 12 ? 'am' : h < 17 ? 'pm' : 'ev'; }
  function attGateOn() { return !!S.settings && featOK('attendance'); }
  // Everyone with a login except the owner needs attendance, unless the owner switched it off for that person.
  // Managers start with it off (someone has to be able to open the shop and take attendance); the owner can switch it on.
  function attGateFor(st) { return st.attGate != null ? !!st.attGate : st.role !== 'manager'; }
  function attGated(st) { return !!(st && attGateOn() && attGateFor(st) && st.role !== 'owner' && st.role !== 'member'); }
  // '' = may work now; otherwise the reason in plain words. The current round decides; before it is taken, an earlier
  // round today marked Present is enough.
  function attGateWhy(st) {
    if (!attGated(st)) return '';
    var tk = todayKey(), now = attSesNow(), ses = attSesFor(tk), cur = attMark(st.id, tk, now);
    if (cur) return cur.st === 'p' ? '' : 'You are marked ' + ATT_ST[cur.st].toLowerCase() + ' for this ' + attSesWord(now).toLowerCase() + '.';
    if (ses.slice(0, ses.indexOf(now)).some(function (x) { var m = attMark(st.id, tk, x); return m && m.st === 'p'; })) return '';
    return 'Your attendance for today is not marked yet.';
  }
  function attApprovers(exceptId) {
    return loginStaff().filter(function (x) { return x.id !== exceptId && x.hash && (x.role === 'owner' || x.role === 'manager') && !attGateWhy(x); });
  }

  // ----- at sign-in -----
  // Called after the password or PIN is right. Returns true when the person may go in.
  function attGateCheck(who, say) {
    var why = attGateWhy(who); if (!why) return true;
    persist([auditOp('Sign-in refused', who.name + ': attendance. ' + why)]);
    UI.gateWho = { id: who.id, at: Date.now() };   // the password was right; a manager's approval can finish sign-in
    say(why + ' Ask the owner or a manager to mark you present.');
    setTimeout(function () { if (attApprovers(who.id).length) openSheet('attApprove', { id: who.id }); }, 250);
    return false;
  }
  SHEETS.attApprove = function (a) {
    var st = staffById(a.id), list = attApprovers(a.id);
    if (!st) return { title: 'Mark present', body: '<p style="margin:0">This person was removed.</p>' };
    return { autofocus: true, title: 'Mark ' + esc(st.name) + ' present', body: '<form class="form" data-submit="attApprove" novalidate>' +
      '<p class="t2" style="margin:0">' + esc(st.name) + ' needs attendance to sign in. The owner or a manager can mark them present for this ' + attSesWord(attSesNow()).toLowerCase() + ' now.</p>' +
      (list.length ? '<div class="optlist" role="radiogroup" aria-label="Who is approving">' + list.map(function (x, i) {
        return '<label class="opt aa-opt"><input type="radio" name="aa-by" value="' + x.id + '"' + (i === 0 ? ' checked' : '') + '><span><b>' + esc(x.name) + '</b> · ' + esc(ROLE_LABEL[x.role]) + '</span></label>';
      }).join('') + '</div>' + field('aa-pin', 'Their quick PIN', '<input class="input" id="aa-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
        '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Mark present and sign in</button>'
        : '<p style="margin:0">No owner or manager with a quick PIN is set up on this device. Ask the owner to mark attendance in More → Attendance.</p>') + '</form>' };
  };
  SUB.attApprove = function (form) {
    var a = UI.sheet && UI.sheet.args, st = a && staffById(a.id);
    if (!st) return closeSheet(true);
    var byEl = form.querySelector('input[name="aa-by"]:checked'), by = byEl && staffById(byEl.value), pin = form.querySelector('#aa-pin').value;
    if (!by || attApprovers(st.id).indexOf(by) < 0) return sheetErr('Choose the owner or a manager.');
    if (UI.aaWait && Date.now() < UI.aaWait) return sheetErr('Too many wrong PINs. Wait ' + Math.ceil((UI.aaWait - Date.now()) / 1000) + ' seconds.');
    if (!/^\d{4,6}$/.test(pin)) return sheetErr('Type ' + by.name + '’s quick PIN.');
    hashStaff(by.salt, pin, by.hash).then(function (h) {
      if (h !== by.hash) {
        UI.aaTries = (UI.aaTries || 0) + 1;
        persist([auditOp('Wrong PIN', by.name + ' approving attendance for ' + st.name)]);
        if (UI.aaTries >= 5) { UI.aaTries = 0; UI.aaWait = Date.now() + 30000; return sheetErr('Too many wrong PINs. Wait 30 seconds.'); }
        return sheetErr('That PIN is wrong.');
      }
      UI.aaTries = 0;
      var keep = UI.user; UI.user = { id: by.id, name: by.name, role: by.role };
      attSet(st, todayKey(), attSesNow(), 'st', 'p', '');
      UI.user = keep;
      persist([kvOp('attMarks'), auditOp('Marked present at sign-in', st.name + ', ' + attSesWord(attSesNow()).toLowerCase() + ', by ' + by.name)]);
      closeSheet(true);
      var g = UI.gateWho;
      if (g && g.id === st.id && Date.now() - g.at < 180000 && !attGateWhy(st)) {   // finish the sign-in that was waiting
        UI.gateWho = null; UI.pwMsg = ''; UI.signinMode = null;
        UI.user = { id: st.id, name: st.name, role: st.role }; UI.screen = homeFor(); UI.scrollTop = true;
        persist([auditOp('Signed in', ROLE_LABEL[st.role] + ', after attendance')]);
      }
      render(); toast(st.name + ' is marked present.');
    }).catch(function (e) { sheetErr(e.message); });
  };

  // ----- while signed in: if the mark goes away (marked absent, new session, next day), sign out -----
  function attGateWatch() {
    if (!UI.user || UI.screen === 'signin') return;
    var me = staffById(UI.user.id); if (!me) return;
    var why = attGateWhy(me); if (!why) return;
    persist([auditOp('Signed out by attendance lock', me.name + '. ' + why)]);
    UI.user = null; UI.screen = 'signin'; UI.pwMsg = why + ' Ask the owner or a manager to mark you present.';
    if (UI.sheet) closeSheet(true);
    render();
  }
  setInterval(attGateWatch, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) attGateWatch(); });

  // ----- the switch for each person, and for everyone at once -----
  function attLockSwitch(st) {
    var on = attGateFor(st);
    return '<label class="switchrow al-row"><span class="grow"><span class="t1">Attendance required to sign in</span><span class="t2">' +
      (on ? 'Can sign in and bill only when marked present today.' : 'Off: signs in any time.') + '</span></span>' +
      '<input type="checkbox" class="switch" data-ch="attLock" data-arg="' + st.id + '"' + (on ? ' checked' : '') + '></label>';
  }
  function canSetLock(st) { return st && st.role !== 'owner' && st.role !== 'member' && (isOwner() || (can('staff') && ['cashier', 'waiter', 'kitchen'].indexOf(st.role) >= 0)); }
  CH.attLock = function (el) {
    var st = staffById(el.dataset.arg);
    if (!st || !canSetLock(st)) { el.checked = !el.checked; return toast('Only the owner can change this.'); }
    if (!featOK('attendance')) { el.checked = false; return planLock('attendance'); }
    st.attGate = !!el.checked;
    persist([kvOp('staff'), auditOp(st.attGate ? 'Attendance lock on' : 'Attendance lock off', st.name)]);
    render(); toast(st.attGate ? st.name + ' now needs attendance to sign in.' : st.name + ' can sign in without attendance.');
  };
  ACT.attLockAll = function (el) {
    if (!isOwner()) return toast('Only the owner can change this for everyone.');
    if (!featOK('attendance')) return planLock('attendance');
    var on = el.dataset.arg === 'on';
    var list = loginStaff().filter(function (x) { return x.role !== 'owner'; });
    list.forEach(function (x) { x.attGate = on; });
    S.settings.attGateAll = on;   // people added later start the same way
    persist([kvOp('staff'), kvOp('settings'), auditOp(on ? 'Attendance lock on for everyone' : 'Attendance lock off for everyone', plural(list.length, 'person', 'people'))]);
    render(); toast(on ? 'Everyone now needs attendance to sign in.' : 'Attendance lock is off for everyone.');
  };
  // Staff screen: one card at the top.
  var staffScreenBase = SCREENS.staff;
  SCREENS.staff = function () {
    var html = staffScreenBase();
    if (!isOwner() || !staffMode()) return html;
    var ppl = loginStaff().filter(function (x) { return x.role !== 'owner'; }), n = ppl.filter(function (x) { return attGateFor(x); }).length;
    if (!ppl.length) return html;
    var card = '<div class="card al-card"><div class="al-top"><span class="al-ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" style="stroke:#2D2A78 !important" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2" style="stroke:#2D2A78 !important"/><path d="M8 11V8a4 4 0 0 1 8 0v3" style="stroke:#2D2A78 !important"/></svg></span><span class="grow"><span class="t1">Attendance lock</span>' +
      '<span class="t2">' + (featOK('attendance') ? n + ' of ' + ppl.length + ' can sign in only when marked present today.' : 'Comes with the Pro plan, with Attendance.') + '</span></span></div>' +
      '<div class="al-btns"><button class="btn btn-soft btn-sm" data-act="attLockAll" data-arg="on"' + (n === ppl.length ? ' disabled' : '') + '>Turn on for everyone</button>' +
      '<button class="btn btn-soft btn-sm" data-act="attLockAll" data-arg="off"' + (!n ? ' disabled' : '') + '>Turn off for everyone</button></div>' +
      '<p class="hint" style="margin:0">Or switch it for one person in their Details. The owner or a manager marks attendance in More → Attendance, or at sign-in with their quick PIN.</p></div>';
    var at = html.indexOf('<div class="content">');
    return at < 0 ? html : html.slice(0, at + 21) + card + html.slice(at + 21);
  };
