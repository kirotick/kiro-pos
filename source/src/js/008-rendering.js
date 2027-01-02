  // ---------- rendering ----------
  var appEl = document.getElementById('app');
  var sheetRoot = document.getElementById('sheet-root');
  var toastEl = document.getElementById('toast');

  function setTop(kind) {
    document.documentElement.style.setProperty('--top-fill', kind === 'brand' ? 'var(--brand)' : 'var(--surface)');
  }
  function applyTheme() {
    if (window.kiroPalette) window.kiroPalette('sage'); // fixed: Sage colours for everyone (29 Nov 2026)
    var lang = (S.settings && S.settings.lang) || (function () { try { return localStorage.getItem('kiro-lang'); } catch (e) { return null; } })() || 'en';
    if (window.KiroI18N) KiroI18N.setLang(lang);
    document.documentElement.setAttribute('lang', lang === 'hi' ? 'hi' : lang === 'te' ? 'te' : 'en');
    var t = S.settings && S.settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-kiro-theme', t);
    else document.documentElement.removeAttribute('data-kiro-theme');
    // Colours chosen in More → Colours. Without a choice, the built-in colours stay.
    var look = (S.settings && S.settings.look) || {};
    var root = document.documentElement.style;
    if (look.cash) root.setProperty('--cash', look.cash); else root.removeProperty('--cash');
    if (look.upi) root.setProperty('--upi', look.upi); else root.removeProperty('--upi');
    if (look.card) root.setProperty('--cardpay', look.card); else root.removeProperty('--cardpay');
    var size = ['small', 'large'].indexOf(look.size) >= 0 ? look.size : 'standard';
    if (size === 'standard') document.documentElement.removeAttribute('data-size');
    else document.documentElement.setAttribute('data-size', size);
  }
  function focusKey(el) {
    if (!el || el === document.body || !el.getAttribute) return null;
    if (el.id) return '#' + el.id;
    var act = el.getAttribute('data-act');
    if (act) {
      var arg = el.getAttribute('data-arg');
      return '[data-act="' + act + '"]' + (arg ? '[data-arg="' + arg + '"]' : '');
    }
    return null;
  }
  // iPad / computer bill screen: the bill panel floats on the right; keep dishes and buttons from going under it (7 Dec 2026).
  function deskCartFit() {
    try {
      var itb = appEl.querySelector('.screen.with-bar > #items, .screen.with-bar #items'), ab = appEl.querySelector('.actionbar');
      if (!itb) return;
      itb.style.removeProperty('padding-right');
      if (!document.body.classList.contains('desk') || !ab) return;
      var p0 = parseFloat(getComputedStyle(itb).paddingRight) || 0;
      var zz = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
      var need = (itb.getBoundingClientRect().right - (ab.getBoundingClientRect().left - 20 * zz)) / zz;
      if (need > p0) itb.style.setProperty('padding-right', Math.ceil(need) + 'px', 'important');
    } catch (e) { /* layout only */ }
  }
  window.__kiroCartFit = deskCartFit;
  function render() {
    if (S.settings) normalizeSettings();
    if (S.settings && !UI.lockBooted) { UI.lockBooted = true; if (lockCfg().on && S.settings.pin.hash) lockNow('start'); }
    // A screen outside the plan (for example after the trial ends) falls back to Home; billing is never locked.
    if (S.settings && UI.screen && FEAT_PLAN[UI.screen] && !featOK(UI.screen)) UI.screen = 'home';
    var active = document.activeElement;
    var key = focusKey(active);
    var sel = null;
    try { if (active && typeof active.selectionStart === 'number') sel = [active.selectionStart, active.selectionEnd]; } catch (e) { sel = null; }
    if (CLOUD_OK && UI.screen !== 'loading') {
      if (!UI.cloudUser && CLOUD_SCREENS.indexOf(UI.screen) < 0) UI.screen = 'cloudSignin';
      else if (UI.cloudUser && !UI.cloud && UI.screen !== 'cloudShop' && UI.screen !== 'cloudSignin') UI.screen = 'cloudShop';
      else if (UI.cloudUser && UI.cloud && !planActive(UI.cloud) && CLOUD_SCREENS.indexOf(UI.screen) < 0) UI.screen = 'locked';
    }
    if (!screenAllowed(UI.screen)) { UI.screen = homeFor(); if (UI.screen === 'order') freshWaiterBill(); }
    document.body.setAttribute('data-role', UI.user ? UI.user.role : '');
    document.body.setAttribute('data-noperm', ALL_PERMS.filter(function (p) { return !can(p); }).join(' '));
    var fn = SCREENS[UI.screen] || SCREENS.home;
    // Keep the scroll position when the same screen is redrawn (a tap on a switch, chip or button),
    // so the page doesn't jump back to the top. A move to another screen still starts at the top.
    var keepScroll = (!UI.scrollTop && UI.lastScreen === UI.screen) ? saveScroll() : null;
    // Hold the page height while it is redrawn, so the phone never sees a short page and jumps up.
    if (keepScroll) appEl.style.minHeight = appEl.offsetHeight + 'px';
    try {
      var deskOn = typeof isDesk === 'function' && isDesk();
      document.body.classList.toggle('desk', deskOn);
      // Top-menu pages on iPad / computer: the highlighted top link already names the page, so the page's own big title and back arrow are hidden (owner request 29 Nov 2026).
      document.body.classList.toggle('navpage', deskOn && ['home', 'tables', 'kitchen', 'bills', 'reports', 'accounts', 'msettings', 'more'].indexOf(UI.screen) >= 0);
      // Computers (owner 16 Dec 2026, 10:08 am): the icon rail is on every screen and every screen fills the window.
      var dbar = deskOn ? deskbarHtml() : '', shell = deskOn && !!dbar && typeof dashOn === 'function' && dashOn();
      document.body.classList.toggle('kdshell', shell);
      // Computers (owner 18 Dec 2026): the ERPNext-style workspace list replaces the icon rail on every screen.
      var wsHome = shell && UI.screen === 'home';
      document.body.classList.toggle('wshome', wsHome);
      appEl.innerHTML = dbar + (shell ? '<div class="kd-shell erp-frame' + (erpMini() ? ' erp-mini' : '') + (wsHome ? ' erp-home' : '') + '">' + erpSideHtml() + '<div class="kd-page">' + fn() + '</div></div>' : fn());
      cxNoteDraw();
      if (shell) kdFitRail();
      if (shell && typeof sideSync === 'function') sideSync(); else if (!shell) { var sc0 = document.getElementById('erp-scrim'); if (sc0) sc0.remove(); }
      document.body.classList.toggle('sidenav', !!appEl.querySelector('header.dside'));
      // Floating Menu button sits just above the bottom action bar on phones, near the bottom of the dishes elsewhere.
      var cdock = appEl.querySelector('.catdock');
      if (cdock) {
        var abar = appEl.querySelector('.actionbar'), off = 16;
        var vbill = abar && abar.classList.contains('ob-only') ? abar.querySelector('.ob-review') : null;
        if (vbill) {
          // Phones (owner 20 Dec 2026): ITEMS sits on the same line as View bill, bottom right, and never jumps.
          var vr = vbill.getBoundingClientRect(); if (vr.height) off = Math.max(8, Math.round(window.innerHeight - vr.bottom));   // bottoms line up
        } else if (abar) { var ar = abar.getBoundingClientRect(); if (ar.width > window.innerWidth * 0.6 && ar.top > window.innerHeight * 0.45) off = Math.max(16, window.innerHeight - ar.top + 16); }
        var zz = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
        cdock.style.setProperty('--catdock-b', Math.round(off / zz) + 'px');
        var itb = appEl.querySelector('#items'); if (itb) { var ir = itb.getBoundingClientRect(); cdock.style.setProperty('--catdock-r', Math.max(8, Math.round((window.innerWidth - ir.right) / zz)) + 'px'); }
      }
      // Phones and tablets: the bottom-bar pages show their name as a big bold title at the top, like PhonePe (owner request 3 Dec 2026).
      if (!deskOn && ['tables', 'reports', 'history'].indexOf(UI.screen) >= 0) {
        var pgH = appEl.querySelector('.screen > h1.vh, .screen > h1.sr-only');
        if (pgH) {
          var pgW = document.createElement('div'); pgW.className = 'pgt';
          pgH.className = 'pgt-h'; pgH.parentNode.insertBefore(pgW, pgH); pgW.appendChild(pgH);
          var pgDl = UI.screen === 'history' && appEl.querySelector('.hx-dl[data-act]');
          if (pgDl) {
            pgW.insertAdjacentHTML('beforeend', '<button type="button" class="pgt-btn" data-act="' + esc(pgDl.getAttribute('data-act')) + '">' + ic('download', 19, 2.2) + '<span>Statements</span></button>');
            pgDl.parentNode.removeChild(pgDl);
          }
          pgH.parentNode.parentNode.classList.add('has-pgt');
        }
      }
      if (window.KiroI18N) KiroI18N.apply(appEl);
    } catch (e) {
      console.error(e);
      appEl.innerHTML = '<div class="content"><div class="card"><p class="t1" style="margin:0">Something went wrong on this screen.</p><p class="t2" style="margin:0">' + esc(e.message) + '</p><button class="btn btn-primary block" data-act="nav" data-arg="home">Go to home</button></div></div>';
    }
    document.body.setAttribute('data-chrome', ['home', 'tables', 'kitchen', 'bills', 'reports', 'more'].indexOf(UI.screen) >= 0 ? 'nav' : UI.screen === 'order' ? 'bar' : 'none');
    deskCartFit();
    if (UI.sheet && !sheetKeep()) renderSheet();  // a form being filled in is left as it is
    if (UI.scrollTop) { window.scrollTo(0, 0); UI.scrollTop = false; }
    else if (UI.backScroll) {
      // Back: put the page where it was when the person left it. Again after the next paint and a moment later,
      // because pictures and the Home chart can change the page height just after drawing.
      var bs = UI.backScroll, bscr = UI.screen; UI.backScroll = null;
      restoreScroll(bs);
      var raf2 = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
      raf2(function () { if (UI.screen === bscr) restoreScroll(bs); });
      setTimeout(function () { if (UI.screen === bscr) restoreScroll(bs); }, 150);
    }
    else if (keepScroll) {
      restoreScroll(keepScroll);
      // Phones (iPhone especially) can move the page a moment later; put it back once more, then let the height go.
      var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
      raf(function () { restoreScroll(keepScroll); appEl.style.minHeight = ''; restoreScroll(keepScroll); });
    } else appEl.style.minHeight = '';
    UI.lastScreen = UI.screen;
    if (key) {
      var t = (UI.sheet ? sheetRoot.querySelector(key) : null) || appEl.querySelector(key);
      if (t && t !== document.activeElement) {
        try { t.focus({ preventScroll: true }); if (sel && t.setSelectionRange) t.setSelectionRange(sel[0], sel[1]); } catch (e) { /* ignore */ }
      }
    }
  }
  function scrollKey(el) {
    var c = (el.className && typeof el.className === 'string') ? el.className.trim().split(/\s+/).sort().join('.') : '';
    if (!c) return null;
    var same = appEl.querySelectorAll('.' + c.split('.').join('.')), i = 0;
    for (; i < same.length; i++) if (same[i] === el) break;
    return c + '#' + i;
  }
  function saveScroll() {
    var out = { x: window.scrollX, y: window.scrollY, els: [] };
    try {
      appEl.querySelectorAll('div, section, main, nav, ul, form').forEach(function (el) {
        if (el.scrollTop > 0 || el.scrollLeft > 0) { var k = scrollKey(el); if (k) out.els.push([k, el.scrollTop, el.scrollLeft]); }
      });
    } catch (e) { /* ignore */ }
    return out;
  }
  function restoreScroll(s) {
    try {
      s.els.forEach(function (r) {
        var p = r[0].split('#'), list = appEl.querySelectorAll('.' + p[0]), el = list[+p[1]];
        if (el) { el.scrollTop = r[1]; el.scrollLeft = r[2]; }
      });
      if (window.scrollY !== s.y || window.scrollX !== s.x) window.scrollTo(s.x, s.y);
    } catch (e) { /* ignore */ }
  }
  function go(screen, opts) {
    opts = opts || {};
    if (FEAT_PLAN[screen] && !featOK(screen)) return planLock(screen);
    if (!opts.noBack && UI.screen && UI.screen !== screen) {
      UI.history = (UI.history || []).concat([{ screen: UI.screen, moreGroup: UI.moreGroup, scroll: saveScroll() }]).slice(-30);
    }
    // A bill is kept only when it is saved: KOT & Save, Save & Print, a KOT, or payment (owner 7 Dec 2026).
    // Leaving with unsaved dishes asks first; "Don't save" removes them.
    var onBill = UI.screen === 'order' || UI.screen === 'collect';
    var leaving = onBill && ((screen !== 'order' && screen !== 'collect' && screen !== 'paid') || (opts.orderId !== undefined && opts.orderId !== UI.orderId));
    if (leaving && !opts.discardOk && unsavedDishes(curOrder())) { UI.pendingGo = [screen, opts]; openSheet('leaveDraft'); return; }
    if (leaving) leaveOrderCleanup();
    UI.screen = screen;
    if (screen === 'order') markEditBase();
    if (opts.orderId !== undefined) UI.orderId = opts.orderId;
    // Back returns to the spot the person left (opts.scroll); any other move starts at the top.
    UI.scrollTop = !opts.scroll;
    UI.backScroll = opts.scroll || null;
    closeSheet(true);
    hideToast();
    render();
    var h = appEl.querySelector('h1');
    if (opts.focusTitle !== false && h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function leaveOrderCleanup() {
    var o = curOrder();
    if (!o || o.status !== 'open') { UI.editBase = null; return; }
    if (!orderSaved(o)) discardDraft(o);
    else revertUnsaved(o);
    UI.editBase = null;
    if (o.reopened && liveLines(o).length) { try { persist(finalizeOps(o)); } catch (e) {} }
  }
  // Saved = it has a token or bill number, went to the kitchen, has a payment, or came from Zomato/Swiggy.
  function orderSaved(o) { return !!(o && (o.token || o.invoiceNo || (o.kots && o.kots.length) || (o.payments && o.payments.length) || o.platform || o.status !== 'open')); }
  // What the bill looked like when it was opened, so dishes added but not saved can be taken off again.
  function markEditBase() {
    var o = curOrder();
    if (!o) { UI.editBase = null; return; }
    if (UI.editBase && UI.editBase.id === o.id) return;
    var q = {}; o.lines.forEach(function (l) { q[l.id] = l.qty; });
    UI.editBase = { id: o.id, qty: q };
  }
  function unsavedChanges(o) {
    if (!o || o.status !== 'open') return [];
    var b = UI.editBase && UI.editBase.id === o.id ? UI.editBase.qty : null;
    if (!b) return [];
    return o.lines.filter(function (l) { return !l.cancelled && !l.kotNo && (!b || !(l.id in b) || b[l.id] !== l.qty); });
  }
  function unsavedDishes(o) {
    if (!o || o.status !== 'open') return 0;
    if (!orderSaved(o)) return liveLines(o).length;
    return unsavedChanges(o).length;
  }
  function revertUnsaved(o) {
    var b = UI.editBase && UI.editBase.id === o.id ? UI.editBase.qty : null;
    if (!b) return;
    var changed = false;
    o.lines = o.lines.filter(function (l) {
      if (l.kotNo || l.cancelled) return true;
      if (!(l.id in b)) { changed = true; return false; }
      if (b[l.id] !== l.qty) { l.qty = b[l.id]; changed = true; }
      return true;
    });
    if (changed) saveOrder(o);
  }
  function banner() {
    var msg = UI.storageError || ''; // the other-tab notice was removed (owner request 28 Nov 2026); tabs now share bill numbers quietly, see kiroSyncCounters
    return msg ? '<div class="banner" role="alert">' + esc(msg) + '</div>' : '';
  }
  // Phone tab bar, PhonePe style: full-width white bar, names under icons, the open tab in bold black,
  // a big round red New bill button in the middle. A red dot means something needs a look.
  function navHtml(active) {
    if (staffMode() && UI.user && UI.user.role === 'kitchen') return '';
    var b = function (key, icon, label, dot) {
      var on = active === key;
      return '<button data-act="nav" data-arg="' + key + '"' + (on ? ' aria-current="page"' : '') + '><span class="pi">' + icon + (dot ? '<span class="gdot" aria-hidden="true"></span>' : '') + '</span>' +
        '<span class="pl">' + esc(label) + '</span>' + (dot ? '<span class="sr">, needs a look</span>' : '') + '</button>';
    };
    var who = (UI.user && UI.user.name) || (S.settings.shop && S.settings.shop.name) || 'K';
    var initials = who.trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase() || 'K';
    var low = can('menu') && featOK('stock') && typeof stockLowList === 'function' && stockLowList().length > 0;
    var w = function (k) { return active === k ? 2.3 : 1.9; };
    // Only the tabs this person may use, spread evenly with New bill in the middle (no empty gaps for a waiter).
    // People without Home (waiters) get a "Me" tab, so they can still reach More, sign out and switch user.
    var tabs = [];
    if (can('home')) tabs.push(b('home', ic('home', 27, w('home')), 'Home'));
    if (can('tables')) tabs.push(b('tables', ic('grid', 27, w('tables')), 'Tables'));
    if (can('reports') && featOK('reports')) tabs.push(b('reports', ic('chart', 27, active === 'reports' ? 2.5 : 2.1), 'Reports'));
    if (can('billsAll')) tabs.push(b('history', ic('clock', 27, w('history')), 'History'));
    else if (can('bills')) tabs.push(b('bills', ic('receipt', 27, w('bills')), 'Bills')); // today's bills only (1 Dec 2026)
    // Waiters (no Home) keep the "Me" badge; for everyone else the filler tab is a plain Settings gear, same style as the others (owner request 1 Dec 2026).
    if (!can('home')) tabs.push(b('more', '<span class="gav" aria-hidden="true">' + esc(initials) + '</span>', 'Me', low));
    else if (tabs.length % 2) tabs.push(b('more', ic('gear', 27, active === 'more' ? 2.3 : 1.9), 'Settings', low));
    var fab = can('sell') ? '<button data-act="newBill" class="pfab" aria-label="New bill" title="New bill"><span class="pfab-c">' + ic('plus', 26, 2.6) + '</span><span class="pl pfab-l">New bill</span></button>' : '';
    var half = Math.ceil(tabs.length / 2), cols = tabs.length + (fab ? 1 : 0);
    return '<nav class="nav pnav" aria-label="Main"><div class="inner" style="grid-template-columns:repeat(' + cols + ',minmax(0,1fr))' + (cols < 5 ? ';max-width:' + (cols * 110) + 'px' : '') + '">' +
      tabs.slice(0, half).join('') + fab + tabs.slice(half).join('') + '</div></nav>';
  }
  function field(id, label, control, hint, extraErrId) {
    return '<div class="field"><label for="' + id + '">' + label + '</label>' + control +
      (hint ? '<span class="hint" id="' + id + '-hint">' + hint + '</span>' : '') +
      '<span class="err" id="' + (extraErrId || id + '-err') + '" role="alert"></span></div>';
  }
  function showErr(id, msg) {
    var el = document.getElementById(id + '-err');
    if (el) el.textContent = msg || '';
    var input = document.getElementById(id);
    if (input) { if (msg) { input.setAttribute('aria-invalid', 'true'); input.focus(); } else input.removeAttribute('aria-invalid'); }
  }
  function sumsHtml(bill) {
    var rows = '<div class="sumrow"><span>Items</span><span>' + money(bill.subtotal) + '</span></div>';
    if (bill.discount) rows += '<div class="sumrow"><span>Discount</span><span>−' + money(bill.discount) + '</span></div>';
    if (bill.largeBill && bill.largeBill.paise) rows += '<div class="sumrow"><span>Convenience fee ' + E.percentLabel(bill.largeBill.bp) + '</span><span>' + money(bill.largeBill.taxable != null ? bill.largeBill.taxable : bill.largeBill.paise) + '</span></div>';
    if (bill.serviceCharge.taxable) rows += '<div class="sumrow"><span>Service charge ' + E.percentLabel(bill.serviceCharge.bp) + ' (optional)</span><span>' + money(bill.serviceCharge.taxable) + '</span></div>';
    if (bill.taxRows.length) {
      rows += '<div class="sumrow muted"><span>Taxable value</span><span>' + money(bill.taxable) + '</span></div>';
      var hasLiq = isIN() && bill.taxRows.some(function (t) { return t.code === 'VAT'; });
      bill.taxRows.forEach(function (t) { rows += '<div class="sumrow muted"><span>' + esc(t.code) + ' ' + E.percentLabel(t.bp) + (hasLiq ? (t.code === 'VAT' ? ' on liquor ' : ' on food ') + money(t.taxable) : '') + '</span><span>' + money(t.paise) + '</span></div>'; });
    } else if (bill.docType === 'bill_of_supply') {
      rows += '<div class="sumrow muted"><span>No GST: composition scheme</span><span></span></div>';
    }
    if (bill.roundOff) rows += '<div class="sumrow muted"><span>Round off</span><span>' + (bill.roundOff > 0 ? '+' : '−') + money(Math.abs(bill.roundOff)) + '</span></div>';
    rows += '<div class="sumrow total"><span>Total</span><span>' + money(bill.total) + '</span></div>';
    return '<div class="sums">' + rows + '</div>';
  }
