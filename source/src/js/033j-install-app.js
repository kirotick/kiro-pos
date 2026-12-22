  // ---------- Install KIRO as an app (owner request 17 Dec 2026) ----------
  // One app for every device. Chrome and Edge (Windows, Mac, Linux, Android, ChromeOS) can install it straight
  // from the browser: we keep the browser's install offer and show it from our own "Install KIRO" button.
  // Safari (iPhone, iPad, Mac) has no install offer, so we show the 3 taps instead. The downloadable files
  // (Android APK, Windows, Mac, Linux) open this same app, so they are listed on the website's Downloads page.
  var INST = { evt: null, done: false };
  var DOWNLOADS_URL = 'https://kiro-pos.netlify.app/downloads.html';
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); // no surprise banner over a busy cashier; the owner installs from our button
    INST.evt = e;
    if (UI.screen === 'welcome' || UI.screen === 'more' || UI.screen === 'msettings') render();
  });
  window.addEventListener('appinstalled', function () {
    INST.evt = null; INST.done = true;
    if (typeof toast === 'function') toast('KIRO is installed. Open it from its own icon.');
    if (UI.sheet && UI.sheet.name === 'installHow') closeSheet(); else render();
  });
  // True when KIRO is already running as an installed app: browser install (standalone window), the Android
  // APK (opens from android-app://) or the computer app (opens with ?source=desktop).
  // The installed apps open KIRO with ?source=app (browser install), android (APK) or desktop (Windows, Mac,
  // Linux download). Remembered for this window, because the address loses it after the first screen change.
  try { var srcM = /[?&]source=(app|android|desktop)\b/.exec(location.search); if (srcM) sessionStorage.setItem('kiro-installed', srcM[1]); } catch (e) { /* private mode */ }
  function appInstalled() {
    if (INST.done) return true;
    try { if (sessionStorage.getItem('kiro-installed')) return true; } catch (e) { /* private mode */ }
    try {
      var mm = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
      if (mm('(display-mode: standalone)') || mm('(display-mode: window-controls-overlay)') || mm('(display-mode: fullscreen)') || mm('(display-mode: minimal-ui)')) return true;
    } catch (e) { /* old browser: treat as not installed */ }
    if (window.navigator.standalone === true) return true;
    if (/^android-app:\/\//.test(document.referrer || '')) return true;
    return /KIRODesktop/.test(navigator.userAgent || '');
  }
  // Which device this is, from the browser's own name for itself. Only used to pick the right words and steps.
  function devKind() {
    var ua = navigator.userAgent || '', p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    if (/iPhone|iPod/.test(ua)) return 'iphone';
    if (/iPad/.test(ua) || (/Mac/.test(p) && navigator.maxTouchPoints > 1)) return 'ipad';
    if (/Android/.test(ua)) return 'android';
    if (/CrOS/.test(ua)) return 'chromebook';
    if (/Win/.test(p) || /Windows/.test(ua)) return 'windows';
    if (/Mac/.test(p) || /Macintosh|Mac OS X/.test(ua)) return 'mac';
    if (/Linux/.test(p) || /Linux|X11/.test(ua)) return 'linux';
    return 'other';
  }
  function devWord() {
    var shortSide = Math.min((window.screen && screen.width) || 9999, (window.screen && screen.height) || 9999);
    if (devKind() === 'android' && shortSide >= 600) return 'tablet';
    return ({ iphone: 'iPhone', ipad: 'iPad', android: 'phone', chromebook: 'Chromebook', windows: 'computer', mac: 'Mac', linux: 'computer' })[devKind()] || 'device';
  }
  function isSafari() { var ua = navigator.userAgent || ''; return /Safari/.test(ua) && !/Chrome|CriOS|Chromium|Edg|FxiOS|OPR|SamsungBrowser/.test(ua); }
  ACT.installApp = function () {
    if (INST.evt) {
      var ev = INST.evt;
      ev.prompt();
      (ev.userChoice || Promise.resolve({})).then(function (r) {
        if (r && r.outcome === 'accepted') { INST.evt = null; } // appinstalled will follow
        render();
      }).catch(function () { /* the browser closed its own window: nothing to do */ });
      return;
    }
    openSheet('installHow', {});
  };
  // Steps when the browser gives no install offer (Safari, Firefox, or it was dismissed earlier).
  SHEETS.installHow = function () {
    var k = devKind(), steps, note = '';
    if (k === 'iphone' || k === 'ipad') {
      steps = isSafari()
        ? [['Tap the Share button', 'The square with an arrow, at the ' + (k === 'iphone' ? 'bottom' : 'top') + ' of Safari.'], ['Tap Add to Home Screen', 'Scroll down the list if you do not see it.'], ['Tap Add', 'KIRO gets its own icon and opens full screen.']]
        : [['Open this page in Safari', 'iPhone and iPad install apps from Safari.'], ['Tap the Share button', 'The square with an arrow.'], ['Tap Add to Home Screen, then Add', 'KIRO gets its own icon.']];
    } else if (k === 'android') {
      steps = [['Tap the menu (three dots)', 'At the top right of Chrome.'], ['Tap Install app', 'Some phones say Add to Home screen.'], ['Tap Install', 'KIRO gets its own icon and opens full screen.']];
      note = 'Or download the Android app file (APK) from our website.';
    } else if (k === 'mac' && isSafari()) {
      steps = [['Click File in the menu bar', 'In Safari, at the top of the screen.'], ['Click Add to Dock', 'Needs macOS Sonoma or newer.'], ['Click Add', 'KIRO opens in its own window from the Dock.']];
      note = 'Or download the Mac app from our website.';
    } else {
      steps = [['Open KIRO in Chrome or Edge', 'Other browsers cannot install apps on a computer.'], ['Click the install icon in the address bar', 'A small screen with a down arrow, at the right end of the address bar.'], ['Click Install', 'KIRO gets its own window and its own icon.']];
      note = k === 'windows' ? 'Or download the Windows app from our website.' : k === 'linux' ? 'Or download the Linux app from our website.' : '';
      if (k === 'chromebook') note = 'Or download the Android app file (APK) from our website.';
      if (k === 'mac') note = 'Or download the Mac app from our website.';
    }
    return { title: 'Install KIRO on this ' + devWord(), body: '<div class="form"><ol class="wc-steps in-steps">' + steps.map(function (s, i) {
      return '<li><span class="wc-sn" aria-hidden="true">' + (i + 1) + '</span><span><b>' + esc(s[0]) + '</b><span class="t2">' + esc(s[1]) + '</span></span></li>';
    }).join('') + '</ol>' +
      '<p class="t2 in-why">The app is the same KIRO: your bills stay on this device and billing keeps working without internet.</p>' +
      (note ? '<a class="btn btn-soft block" href="' + DOWNLOADS_URL + '" target="_blank" rel="noopener" data-tl-ok="1">' + ic('download', 20) + esc(note.replace(/^Or /, '').replace(/^d/, 'D')) + '</a>' : '') +
      '</div>' };
  };
  TL_OK_ACTS.push('installApp');
