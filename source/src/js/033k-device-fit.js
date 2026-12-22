  // ---------- Fit the app to the device, not only the window size (owner request 17 Dec 2026) ----------
  // The screen width alone cannot tell a phone turned sideways from a small laptop, or a touch tablet from a
  // computer with a mouse. So we also read what the device itself says:
  //   data-dv  = phone | tablet | desk     (from the device's own screen size and how it is used)
  //   data-in  = touch | mouse             (main way of tapping: finger or mouse/trackpad)
  //   data-mix = 1                         (a touch-screen laptop: mouse density, but finger-safe sizes)
  //   data-app = installed | browser       (installed app: no browser bounce, no text selection on buttons)
  //   data-os  = android | ios | windows | mac | linux | chromeos | other
  //   data-low = 1                         (a laptop with a short screen, 820 px high or less: tighter spacing)
  // CSS in 15-device.css reads these. Layout width rules (phone / iPad / computer) stay as they are.
  var DV = { key: '' };
  function dvQ(q) { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } }
  function devProfile() {
    var coarse = dvQ('(pointer: coarse)'), fine = dvQ('(pointer: fine)'), hover = dvQ('(hover: hover)');
    var input = fine && hover && !coarse ? 'mouse' : (coarse || !hover ? 'touch' : 'mouse');
    var sw = (window.screen && screen.width) || window.innerWidth, sh = (window.screen && screen.height) || window.innerHeight;
    var shortSide = Math.min(sw, sh);
    var k = devKind();
    // One answer for the whole app: the layout family from the head script (device type, or the person's choice).
    var dv = window.__kiroLayout ? window.__kiroLayout.family() : (input === 'mouse' ? 'desk' : (shortSide < 600 ? 'phone' : 'tablet'));
    var os = ({ iphone: 'ios', ipad: 'ios', android: 'android', chromebook: 'chromeos', windows: 'windows', mac: 'mac', linux: 'linux' })[k] || 'other';
    return { dv: dv, input: input, mix: input === 'mouse' && dvQ('(any-pointer: coarse)'), app: appInstalled() ? 'installed' : 'browser', os: os,
      low: input === 'mouse' && window.innerHeight <= 820 };
  }
  function devApply() {
    var p = devProfile(), r = document.documentElement;
    var key = [p.dv, p.input, p.mix, p.app, p.os, p.low].join('|');
    if (key === DV.key) return false;
    DV.key = key; DV.p = p;
    r.setAttribute('data-dv', p.dv); r.setAttribute('data-in', p.input); r.setAttribute('data-app', p.app); r.setAttribute('data-os', p.os);
    if (p.mix) r.setAttribute('data-mix', '1'); else r.removeAttribute('data-mix');
    if (p.low) r.setAttribute('data-low', '1'); else r.removeAttribute('data-low');
    return true;
  }
  function devInput() { return (DV.p || devProfile()).input; }
  devApply();
  (function () {
    var t = null, again = function () { clearTimeout(t); t = setTimeout(function () { if (devApply() && S.settings && UI.screen === 'more') render(); }, 150); };
    window.addEventListener('resize', again);
    window.addEventListener('orientationchange', again);
    ['(pointer: coarse)', '(hover: hover)', '(display-mode: standalone)'].forEach(function (q) {
      try { var m = window.matchMedia(q); if (m.addEventListener) m.addEventListener('change', again); } catch (e) { /* old browser */ }
    });
  })();

  // Keyboard shortcuts for computers. They press the same buttons that are on screen, so a person can only
  // reach what their role and plan allow, and the trial lock still applies. Never while typing.
  var KEYS = [['Alt + N', 'New bill'], ['Alt + 1 … 7', 'Top menu pages, left to right'], ['Ctrl + K', 'Search'], ['Esc', 'Close a pop-up'], ['?', 'This list']];
  document.addEventListener('keydown', function (ev) {
    if (!S.settings || NO_CHROME.indexOf(UI.screen) >= 0) return;
    var t = ev.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    var press = function (sel) { var b = document.querySelector(sel); if (b && !b.disabled) { ev.preventDefault(); b.click(); return true; } return false; };
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey && (ev.code === 'KeyN' || ev.key === 'n' || ev.key === 'N')) {
      if (UI.sheet) return;
      press('[data-act="newBill"]');
      return;
    }
    if (ev.altKey && !ev.ctrlKey && !ev.metaKey && /^Digit[1-7]$/.test(ev.code || '')) {
      if (UI.sheet) return;
      var links = document.querySelectorAll('.deskbar .dlinks .dlink, header.dside [data-act="nav"]');
      var n = +ev.code.slice(5) - 1;
      if (links[n]) { ev.preventDefault(); links[n].click(); }
      return;
    }
    if (ev.key === '?' && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !UI.sheet && devInput() === 'mouse') { ev.preventDefault(); openSheet('keysHelp', {}); }
  });
  ACT.keysHelp = function () { openSheet('keysHelp', {}); };
  SHEETS.keysHelp = function () {
    var mac = (DV.p || {}).os === 'mac';
    return { title: 'Keyboard shortcuts', body: '<div class="form"><dl class="kb-list">' + KEYS.map(function (k) {
      var keys = mac ? k[0].replace('Ctrl', '⌘').replace('Alt', '⌥ Option') : k[0];
      return '<div class="kb-row"><dt>' + esc(k[1]) + '</dt><dd>' + keys.split(' + ').map(function (x) { return '<kbd>' + esc(x) + '</kbd>'; }).join(' + ') + '</dd></div>';
    }).join('') + '</dl></div>' };
  };
  TL_OK_ACTS.push('keysHelp');
