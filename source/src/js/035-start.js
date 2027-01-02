  // ---------- start ----------
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function (e) { console.warn('Offline cache not available', e); });
    });
  }
  // Two tabs on one device: instead of a warning, every saved bill number is shared with the other tabs at once,
  // and each tab keeps the highest number it has seen, so the next bill never reuses a number.
  try {
    var bc = new BroadcastChannel('kiro-pos');
    var mergeMax = function (into, from) { Object.keys(from || {}).forEach(function (k) { if ((+from[k] || 0) > (+into[k] || 0)) into[k] = +from[k]; }); };
    bc.onmessage = function (ev) {
      var d = ev.data;
      if (d === 'hello') { UI.otherTab = true; if (S.counters) bc.postMessage({ t: 'counters', c: S.counters }); }
      if (d === 'here') UI.otherTab = true;
      if (d && d.t === 'cx' && d.n && window.kiroCxNotify) window.kiroCxNotify(d.n, true);
      if (d && d.t === 'counters' && d.c && S.counters) { mergeMax(S.counters.invoice = S.counters.invoice || {}, d.c.invoice); mergeMax(S.counters.kot = S.counters.kot || {}, d.c.kot); }
    };
    var rawWrite = DB.write;
    DB.write = function (ops) {
      return rawWrite.apply(DB, arguments).then(function (r) {
        if ((ops || []).some(function (op) { return op && op.store === 'kv' && op.key === 'counters'; })) { try { bc.postMessage({ t: 'counters', c: S.counters }); } catch (e) {} }
        return r;
      });
    };
    window.kiroSyncCounters = true;
    window.kiroCxBc = function (n) { bc.postMessage({ t: 'cx', n: n }); };
    bc.postMessage('hello');
  } catch (e) { /* older browsers: one tab only */ }

  // Dot-matrix numbers for the Home card (owner sample, 28 Nov 2026): each character is a 5 x 7 grid of dots,
  // lit dots white, unlit dots faint. Drawn as one SVG that scales to fit any width, so long amounts never overflow.
  var DOTS = {
    '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
    '₹': ['11110', '00011', '11111', '00010', '11100', '00110', '00011'], ',': ['00', '00', '00', '00', '01', '01', '10'], '.': ['0', '0', '0', '0', '0', '0', '1'], '-': ['000', '000', '000', '111', '000', '000', '000']
  };
  // The amount lights up slowly, left to right, in about one second: once per app opening, after the opening logo
  // has moved behind the card. Re-renders during that second continue the same animation instead of restarting it.
  window.kiroPlayNumber = function () {
    if (window.__kiroNumT != null) return;
    window.__kiroNumT = performance.now();
    var n = document.querySelector('.home-hero .dmx-num');
    if (n) { n.style.setProperty('--t', '0ms'); n.classList.remove('dmx-play', 'dmx-wait'); void n.getBoundingClientRect(); n.classList.add('dmx-play'); }
  };
  function numPlayAttr() {
    var reduce = false; try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    if (reduce) return '';
    if (window.__kiroNumT == null) {
      if (document.getElementById('splash') || window.__kiroIntro) return ' dmx-wait';
      window.__kiroNumT = performance.now();
    }
    var el = performance.now() - window.__kiroNumT;
    return el < 1400 ? ' dmx-play" style="--t:' + Math.round(el) + 'ms' : '';
  }
  // Split-flap board for the total (owner's sample video, 29 Nov 2026): every character sits on its own dark tile and
  // spins through random characters before flipping into place, left to right, in about one second.
  function flapNumber(whole, paise) {
    var chars = String(whole).split(''), i = 0, out = [];
    chars.forEach(function (ch) {
      if (ch === ',') { out.push('<span class="flap-sep" aria-hidden="true">,</span>'); return; }
      out.push('<span class="flap" data-v="' + esc(ch) + '" data-i="' + (i++) + '"><b>' + esc(ch) + '</b></span>');
    });
    var tiles = i;
    if (paise) out.push('<span class="flap-p" aria-hidden="true">' + esc(paise) + '</span>');
    return '<div class="flap-row" style="--n:' + tiles + '" aria-hidden="true">' + out.join('') + '</div>';
  }
  // Board sound (owner request 29 Nov 2026): made in code, no recording. Soft ticks while the tiles spin, a firmer
  // clack as each tile lands. Browsers only allow sound after a tap, so the sound wakes on the first tap anywhere
  // (signing in with the PIN counts). Owners can switch it off in Settings.
  var FS = { ctx: null, noise: null };
  function flapAudio() {
    return null; // board sound removed (owner request 29 Nov 2026)
    try {
      if (!FS.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
        FS.ctx = new AC();
        var n = Math.floor(FS.ctx.sampleRate * 0.05), buf = FS.ctx.createBuffer(1, n, FS.ctx.sampleRate), d = buf.getChannelData(0);
        for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
        FS.noise = buf;
      }
      return FS.ctx.state === 'running' ? FS.ctx : null;
    } catch (e) { return null; }
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, function () {
      if (S.settings && S.settings.flapSound === false) return;
      try { flapAudio(); if (FS.ctx && FS.ctx.state !== 'running') FS.ctx.resume(); } catch (e) {}
    }, { capture: true, passive: true });
  });
  function flapClick(when, land) {
    var c = flapAudio(); if (!c) return;
    try {
      var src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + (when || 0);
      src.buffer = FS.noise; src.playbackRate.value = land ? 0.7 + Math.random() * 0.1 : 1 + Math.random() * 0.5;
      bp.type = 'bandpass'; bp.frequency.value = land ? 1700 : 3000 + Math.random() * 1500; bp.Q.value = land ? 1.2 : 2.2;
      g.gain.setValueAtTime(land ? 0.55 : 0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + (land ? 0.06 : 0.025));
      src.connect(bp); bp.connect(g); g.connect(c.destination);
      src.start(t); src.stop(t + 0.07);
    } catch (e) { /* no sound on this device */ }
  }
  window.kiroFlapClick = flapClick;
  (function flapTicker() {
    var DIG = '0123456789', SET = 900, last = 0;
    function tick(now) {
      requestAnimationFrame(tick);
      if (now - last < 55) return; last = now;
      var box = document.querySelector('.home-hero .flaps');
      if (!box) return;
      var tiles = box.querySelectorAll('.flap');
      // Safety net: never leave the tiles blank once the opening screen has gone.
      if (box.classList.contains('dmx-wait') && !document.getElementById('splash') && !window.__kiroIntro) { if (window.__kiroNumT != null) { box.classList.remove('dmx-wait'); box.classList.add('dmx-play'); } else window.kiroPlayNumber(); }
      if (box.classList.contains('dmx-wait')) { tiles.forEach(function (t) { var b = t.firstChild; if (b.textContent !== '') b.textContent = ''; }); return; }
      if (!box.classList.contains('dmx-play') || window.__kiroNumT == null) return;
      var el = now - window.__kiroNumT, n = tiles.length, doneAll = true;
      var spinning = 0;
      tiles.forEach(function (t) {
        var i = +t.dataset.i, settle = 250 + (n > 1 ? i / (n - 1) : 0) * (SET - 250), b = t.firstChild, v = t.dataset.v;
        if (el >= settle) { if (b.textContent !== v) { b.textContent = v; t.classList.remove('spin'); void t.offsetWidth; t.classList.add('spin'); flapClick(Math.random() * 0.02, true); } }
        else { doneAll = false; var r = v === '₹' ? '₹' : DIG[(Math.random() * 10) | 0]; if (v === '₹' && el < settle) r = 'ABCDEFGHKLMNPRSTXYZ'[(Math.random() * 19) | 0]; b.textContent = r; t.classList.remove('spin'); void t.offsetWidth; t.classList.add('spin'); if (spinning++ < 3) flapClick(spinning * 0.014 + Math.random() * 0.01, false); }
      });
      if (doneAll && el > SET + 400) box.classList.remove('dmx-play');
    }
    requestAnimationFrame(tick);
  })();
  // Home hero: live purple silk wave (owner request 28 Nov 2026, from a sample video). Drawn in code, not a video file:
  // ~3 KB instead of 41 MB, works offline, sharp on every screen. Kept light for cheap phones: 30 frames a second at most,
  // stops when the card is off screen or the app is in the background, and stays still for people who turn motion off.
  (function heroWave() {
    var RIBBONS = [
      { a: 0.07, k: 1.4, s: 0.45, p: 0.0, w: 0.13, hue: 266 },
      { a: 0.06, k: 1.9, s: -0.36, p: 1.7, w: 0.10, hue: 276 },
      { a: 0.08, k: 1.1, s: 0.30, p: 3.1, w: 0.08, hue: 258 },
      { a: 0.05, k: 2.4, s: 0.52, p: 4.4, w: 0.06, hue: 284 }
    ];
    var still = false, last = 0, t0 = performance.now();
    try { still = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    function isDark() {
      var r = document.documentElement, k = r.getAttribute('data-kiro-theme'), t = r.getAttribute('data-theme');
      if (k === 'dark') return true; if (k === 'light' || t === 'light') return false; if (t === 'dark') return true;
      try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; }
    }
    function yAt(r, x, t, H) {
      return H * (0.60 + r.a * Math.sin(r.k * x * Math.PI + t * r.s + r.p) + r.a * 0.45 * Math.sin(r.k * 1.9 * x * Math.PI - t * r.s * 1.3 + r.p * 2));
    }
    function draw(cv, t) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H) return;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      var c = cv.getContext('2d'); if (!c) return;
      var dark = isDark() || cv.parentNode.classList.contains('wl-mist'), base = parseFloat(getComputedStyle(cv.parentNode).getPropertyValue('--wh')) || 268, offs = [-2, 8, -10, 16];
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      c.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      var N = 48;
      RIBBONS.forEach(function (r0, ri) {
        var r = { a: r0.a, k: r0.k, s: r0.s, p: r0.p, w: r0.w, hue: base + offs[ri] }, th = H * r.w;
        // soft glowing body of the ribbon
        var g = c.createLinearGradient(0, 0, W, 0), L = dark ? 60 : 66, A = dark ? 0.42 : 0.24;
        g.addColorStop(0, 'hsla(' + r.hue + ',90%,' + L + '%,0)');
        g.addColorStop(0.18, 'hsla(' + r.hue + ',92%,' + L + '%,' + (A * 0.45) + ')');
        g.addColorStop(0.5, 'hsla(' + r.hue + ',95%,' + (L + 8) + '%,' + A + ')');
        g.addColorStop(0.82, 'hsla(' + r.hue + ',92%,' + L + '%,' + (A * 0.45) + ')');
        g.addColorStop(1, 'hsla(' + r.hue + ',90%,' + L + '%,0)');
        c.fillStyle = g;
        // soft halo first (blurred where the browser supports it), then the ribbon itself
        if ('filter' in c) { c.filter = 'blur(' + Math.round(th * 0.35) + 'px)'; }
        c.beginPath();
        for (var hI = 0; hI <= N; hI++) { var hx = hI / N, htw = th * 1.6 * (0.55 + 0.45 * Math.sin(hx * Math.PI * 2 + t * 0.3 + ri)); c[hI ? 'lineTo' : 'moveTo'](hx * W, yAt(r, hx, t, H) - htw); }
        for (var hJ = N; hJ >= 0; hJ--) { var hx2 = hJ / N, htw2 = th * 1.6 * (0.55 + 0.45 * Math.sin(hx2 * Math.PI * 2 + t * 0.3 + ri)); c.lineTo(hx2 * W, yAt(r, hx2, t, H) + htw2); }
        c.closePath(); c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1;
        if ('filter' in c) { c.filter = 'blur(1.5px)'; }
        c.beginPath();
        for (var i = 0; i <= N; i++) { var x = i / N, tw = th * (0.55 + 0.45 * Math.sin(x * Math.PI * 2 + t * 0.3 + ri)); c[i ? 'lineTo' : 'moveTo'](x * W, yAt(r, x, t, H) - tw); }
        for (var j = N; j >= 0; j--) { var x2 = j / N, tw2 = th * (0.55 + 0.45 * Math.sin(x2 * Math.PI * 2 + t * 0.3 + ri)); c.lineTo(x2 * W, yAt(r, x2, t, H) + tw2); }
        c.closePath(); c.fill();
        // fine silk threads across the ribbon
        if ('filter' in c) c.filter = 'none';
        c.lineWidth = 0.7;
        for (var q = -3; q <= 3; q++) {
          var lg = c.createLinearGradient(0, 0, W, 0), la = (dark ? 0.32 : 0.26) * (1 - Math.abs(q) / 4);
          lg.addColorStop(0, 'hsla(' + (r.hue + 8) + ',100%,' + (dark ? 80 : 58) + '%,0)');
          lg.addColorStop(0.5, 'hsla(' + (r.hue + 8) + ',100%,' + (dark ? 82 : 55) + '%,' + la + ')');
          lg.addColorStop(1, 'hsla(' + (r.hue + 8) + ',100%,' + (dark ? 80 : 58) + '%,0)');
          c.strokeStyle = lg; c.beginPath();
          for (var m = 0; m <= N; m++) { var x3 = m / N, tw3 = th * (0.55 + 0.45 * Math.sin(x3 * Math.PI * 2 + t * 0.3 + ri)); c[m ? 'lineTo' : 'moveTo'](x3 * W, yAt(r, x3, t, H) + tw3 * q / 3.2); }
          c.stroke();
        }
      });
      c.globalCompositeOperation = 'source-over';
    }
    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden || now - last < 33) return;
      var cv = document.querySelector('.wl-wave-cv');
      if (!cv) return;
      var b = cv.getBoundingClientRect();
      if (b.bottom < 0 || b.top > innerHeight) return;
      if (still) { if (cv.dataset.drawn === '1' && cv.width) return; cv.dataset.drawn = '1'; draw(cv, 2.0); last = now; return; }
      last = now; draw(cv, (now - t0) / 1000);
    }
    requestAnimationFrame(frame);
  })();
  window.__kiro = { S: S, UI: UI, E: E, version: APP_VERSION, render: function () { render(); }, addLine: function (o, it, opt) { return addLine(o, it, opt); }, ACT: ACT, receipt: function (o) { return receiptHtml(o, false); }, go: function (x, o) { go(x, o); }, openSheet: function (n, a) { openSheet(n, a); }, billOf: function (o) { return billOf(o); }, receipt: function (o) { return receiptHtml(o); }, report: { range: rpRange, data: function (p) { return rpData(rpRange(p)); } }, scale: { S: SCALE, parse: scaleParseText, wss: scaleParseWSS, put: scaleTestPut, connect: scaleConnect }, outlets: { nextPrefix: function (l) { return nextBranchPrefix(l); }, canWorkAt: function (st, b) { return canWorkAt(st, b); } }, setupQ: { parse: parseMenuText, printerFor: printerFor, goal: billsGoal }, moneyC: function (p) { return moneyC(p); }, SCREENS: SCREENS, can: function (x) { return can(x); }, currentShortcuts: function () { return currentShortcuts(); }, amountInWords: function (p) { return amountInWords(p); }, shopCardLink: function () { return shopCardLink(); }, googleLinkOk: function (u) { return googleLinkOk(u); }, liquorTaxNow: function () { return liquorTax(); } };
  DB.open().then(function (ok) {
    if (!ok) UI.storageError = 'This browser is blocking storage, so bills will be lost when you close it. Open KIRO in a normal browser window.';
    return DB.readAll();
  }).then(function (all) {
    KV_KEYS.forEach(function (k) { if (all.kv[k] !== undefined) S[k] = all.kv[k]; });
    var split = validOrders(all.orders);
    S.orders = split.good;
    UI.damaged = split.bad;
    // Bills left without saving (app closed mid-bill) are removed on start; 15 minutes' grace for another open tab.
    if (window.__kiroPurgeDrafts) window.__kiroPurgeDrafts();
    S.audit = all.audit || [];
    window.__kiro.S = S;
    applyTheme();
    S.billing = all.kv.billing || null;
    UI.errors = Array.isArray(all.kv.errors) ? all.kv.errors : [];
    UI.screen = S.settings ? (staffMode() ? 'signin' : 'home') : 'welcome';
    if (CLOUD_OK) { startCloud().then(function () { render(); }); } else render();
  }).catch(function (e) {
    console.error(e);
    UI.storageError = 'Saved data could not be read on this device.';
    UI.screen = 'setup';
    render();
  });
})();
