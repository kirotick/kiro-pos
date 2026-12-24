  // ---------- 3-day trial timer, then pay to keep using KIRO (owner request 17 Dec 2026) ----------
  // From the moment the business is created, a countdown runs for 3 days (72 hours) and shows at the top of every
  // screen. When it reaches zero and no plan is paid for, every button opens the payment card and no new bill can be
  // made. Nothing is deleted: the owner can still sign out, open Plans, and download a backup of all their data.
  // Paid means: the KIRO online account says the plan is active (UI.cloud), or a verified payment set
  // S.settings.plan.paidUntil. The phone never marks itself paid. Choosing a plan is not paying.
  var TRIAL_MS = TRIAL_DAYS * 24 * 3600 * 1000;
  function trialStartMs() {
    var st = S.settings; if (!st) return null;
    if (!st.trial) st.trial = { from: todayKey() };
    if (!st.trial.at) {   // shops made before this change: the start of the day the trial began
      st.trial.at = st.trial.from === todayKey() ? nowIso() : new Date(st.trial.from + 'T00:00:00').toISOString();
      persist([kvOp('settings')]);
    }
    return new Date(st.trial.at).getTime();
  }
  function paidActive() {
    var c = UI.cloud;
    if (c) return c.status === 'active' && (!c.end || new Date(c.end).getTime() > Date.now());
    var u = S.settings && S.settings.plan && S.settings.plan.paidUntil;
    return !!(u && new Date(u).getTime() > Date.now());
  }
  function trialEndMs() {
    var c = UI.cloud;
    if (c && c.status === 'trial' && c.end) return new Date(c.end).getTime();
    var s = trialStartMs(); return s == null ? null : s + TRIAL_MS;
  }
  function trialLeftMs() { var e = trialEndMs(); return e == null ? null : e - Date.now(); }
  // true when the trial is over and nothing is paid: billing and every button stop.
  function trialLocked() { if (!S.settings || paidActive()) return false; var l = trialLeftMs(); return l != null && l <= 0; }
  function leftText(ms) {
    if (ms <= 0) return '0s';
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d ? d + 'd ' : '') + two(h) + 'h ' + two(m) + 'm ' + two(x) + 's';
  }

  // ----- the bar at the top of every app screen -----
  var AUTH_SCREENS = ['welcome', 'joinQr', 'setup', 'haveAccount', 'signin', 'cloudSignin', 'onboard'];
  function trialBar() {
    if (!S.settings || paidActive() || AUTH_SCREENS.indexOf(UI.screen) >= 0) return '';
    var l = trialLeftMs(); if (l == null) return '';
    if (l <= 0) return '<button type="button" class="tl-bar tl-over" data-act="payWall" data-tl-ok>' +
      '<span class="tl-dot" aria-hidden="true"></span><span class="tl-t"><b>Free trial ended.</b> Pay to keep billing.</span><span class="tl-go">Pay now</span></button>';
    // The running free-trial countdown bar is removed (owner 19 Dec 2026). Only the 'trial ended, pay to keep billing' bar stays.
    return '';
    return '<button type="button" class="tl-bar' + (l < 24 * 3600 * 1000 ? ' tl-soon' : '') + '" data-act="payWall" data-tl-ok aria-label="Free trial: ' + leftText(l) + ' left. Choose a plan">' +
      '<span class="tl-dot" aria-hidden="true"></span><span class="tl-t">Free trial · <b class="tl-left" data-tl-left>' + leftText(l) + '</b> left</span><span class="tl-go">Choose a plan</span></button>';
  }
  var bannerBase = banner;
  banner = function () { return trialBar() + bannerBase(); };
  var tlWasLocked = null;
  setInterval(function () {
    if (!S.settings) return;
    var locked = trialLocked();
    if (tlWasLocked === false && locked) {   // the moment it ends: redraw and show the payment card
      persist([auditOp('Free trial ended', 'Billing stopped until a plan is paid')]);
      render(); openSheet('payWall', {});
    }
    tlWasLocked = locked;
    var l = trialLeftMs(); if (l == null) return;
    document.querySelectorAll('[data-tl-left]').forEach(function (e) { e.textContent = leftText(l); });
  }, 1000);

  // ----- the payment card -----
  SHEETS.payWall = function () {
    var locked = trialLocked(), owner = !staffMode() || isOwner();
    var priced = PLANS.filter(function (p) { return !p.contact; }), pick = UI.payPlan || (curPlan().contact ? 'pro' : curPlan().code);
    var ph = SUPPORT.phone.replace(/\D/g, ''), pl = planByCode(pick) || priced[0];
    var msg = encodeURIComponent('Hi KIRO, I want to pay for the ' + pl.name + ' plan (' + planAmount(pl) + ' a ' + planPer() + ') for ' + S.settings.shop.name +
      (UI.user ? ', owner ' + UI.user.name : '') + '.');
    // Simple plan card (owner 18 Dec 2026, "it was confusing"): one line about the trial, two plans that look the same
    // with a clear tick on the chosen one, three short points each, one main button, and how paying works in 3 steps.
    var SHORT = { standard: ['Billing, menu and tables', 'Kitchen tickets (KOT)', '3 logins'], pro: ['Everything in Basic', 'Stock, reports and GST', 'Staff, attendance, salaries', '8 logins'] };
    var cards = priced.map(function (p) {
      var on = p.code === pick, pts = SHORT[p.code] || (p.feats || []).slice(0, 3);
      return '<label class="pv-plan' + (on ? ' on' : '') + '"><input type="radio" name="pw-plan" value="' + p.code + '" data-ch="payPlan"' + (on ? ' checked' : '') + ' data-tl-ok>' +
        '<span class="pv-top"><span class="pv-name">' + esc(p.name) + (p.code === 'pro' ? '<span class="pv-tag">Popular</span>' : '') + '</span>' +
        '<span class="pv-tick" aria-hidden="true">' + (on ? ic('check', 16, 3) : '') + '</span></span>' +
        '<span class="pv-price">' + planAmount(p) + '<small> / ' + planPer() + '</small></span>' +
        '<span class="pv-pts">' + pts.map(function (t) { return '<span>' + ic('check', 14, 2.6) + esc(t) + '</span>'; }).join('') + '</span></label>';
    }).join('');
    var left = trialLeftMs() || 0;
    return { title: locked ? 'Free trial ended' : 'Choose a plan', body: '<div class="form pv-card">' +
      '<p class="pv-trial' + (locked ? ' over' : '') + '">' + (locked ? 'Your data is safe. Pay to keep billing.' : 'Free trial ends in <b data-tl-left>' + leftText(left) + '</b>') + '</p>' +
      (owner ? '<div class="pv-plans" role="radiogroup" aria-label="Plan">' + cards + '</div>' +
        (isIN() ? '<p class="pv-gst">Prices include GST.</p>' : '') +
        (ph ? '<a class="btn btn-primary block pv-go" data-tl-ok href="https://wa.me/' + ph + '?text=' + msg + '" target="_blank" rel="noopener">Continue with ' + esc(pl.name) + ' · ' + planAmount(pl) + '</a>' : '') +
        '<ol class="pv-steps"><li>WhatsApp opens with your plan.</li><li>We send you a payment link.</li><li>Your plan turns on once paid.</li></ol>' +
        '<p class="pv-help">Questions? ' + (ph ? '<a data-tl-ok href="tel:+' + ph + '">Call us</a>' : '') + (ph && SUPPORT.email ? ' or ' : '') +
        (SUPPORT.email ? '<a data-tl-ok href="mailto:' + esc(SUPPORT.email) + '?subject=' + encodeURIComponent('KIRO payment: ' + pl.name + ' plan') + '">email us</a>' : '') + '</p>'
        : '<p style="margin:0">Ask the owner to pay for a plan. Billing starts again once it is paid.</p>') +
      (can('backup') ? '<button type="button" class="btn btn-soft block" data-act="backup" data-tl-ok>' + ic('download', 20) + 'Download a backup of my data</button>' : '') +
      (staffMode() && UI.user ? '<button type="button" class="link pw-out" data-act="signOut" data-tl-ok>Sign out</button>' : '') +
      '</div>' };
  };
  ACT.payWall = function () { openSheet('payWall', {}); };
  CH.payPlan = function (el) { UI.payPlan = el.value; closeSheet(true); openSheet('payWall', {}); };

  // ----- the lock: every button opens the payment card -----
  var TL_OK_ACTS = ['payWall', 'closeSheet', 'scrim', 'signOut', 'backup', 'planContact', 'back'];
  function tlBlocked(target) {
    if (!trialLocked() || AUTH_SCREENS.indexOf(UI.screen) >= 0) return false;
    if (target.closest('[data-tl-ok]')) return false;
    if (UI.sheet && UI.sheet.name === 'payWall' && target.closest('.sheet')) return false;
    var act = target.closest('[data-act]');
    if (act) {
      var a = act.getAttribute('data-act');
      if (TL_OK_ACTS.indexOf(a) >= 0) return false;
      if (a === 'goto' && (act.dataset.arg === 'plan')) return false;
      return true;
    }
    return !!target.closest('[data-ch], [data-submit] button, [data-submit] [type=submit], .screen button, .screen a[href], nav button, .sheet button');
  }
  document.addEventListener('click', function (ev) {
    if (!ev.target || !ev.target.closest || !tlBlocked(ev.target)) return;
    ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
    if (!(UI.sheet && UI.sheet.name === 'payWall')) openSheet('payWall', {});
  }, true);
  document.addEventListener('submit', function (ev) {
    var f = ev.target && ev.target.closest && ev.target.closest('[data-submit]');
    if (!f || !trialLocked() || AUTH_SCREENS.indexOf(UI.screen) >= 0) return;
    if (['pwSignIn', 'staffPin', 'attApprove', 'quickPin'].indexOf(f.getAttribute('data-submit')) >= 0) return;
    ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
    openSheet('payWall', {});
  }, true);
