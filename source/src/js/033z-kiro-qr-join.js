  // ---------- Join a shop with a KIRO QR (owner decisions 24 Dec 2026) ----------
  // Only the KIRO team creates shops. The founder portal shows a one-time QR (works once, for 15 minutes).
  // The QR is a web address: https://www.kirobill.com/app/#join=KIRO1:<shop number>:<secret>, so any phone's own camera
  // app can scan it and open KIRO. Inside the app, "Scan KIRO QR" also scans it with the camera where the browser
  // can read QR codes, and the code can be typed or pasted as a last resort.
  // The secret is after "#", so it never reaches any web server's logs, and it is wiped from the address at once.
  // The app signs in anonymously and asks the database (claim_device_invite, kiro-database 0014) to link this device.
  // Owner: the shop's name, country and type come from KIRO and the owner finishes setup on this device.
  // Other devices: linked to the shop and role; the shop's data appears there once KIRO switches on sync.
  var KIRO_LIVE = { url: 'https://smpqzjflsmtwkprrrbdw.supabase.co', anonKey: 'sb_publishable_5F9muO5Sx_1090cdYTC5bQ_LtVHwJzc' };
  var JOIN_RE = /^KIRO1:(KR-[A-Z]{2}-[0-9]{5,}):([A-Za-z0-9_-]{32})$/;
  var JOIN = { code: '', msg: '', busy: false, cam: false, done: null };
  var joinStream = null, joinTimer = null, joinClient = null;
  function joinCodeOf(text) {
    var t = String(text || '').trim(), i = t.indexOf('#join=');
    if (i >= 0) t = t.slice(i + 6);
    try { t = decodeURIComponent(t); } catch (e) { /* keep as typed */ }
    t = t.replace(/\s+/g, '');
    return JOIN_RE.test(t) ? t : '';
  }
  // Read #join=... once at start, then remove it from the address bar and history.
  (function () {
    var c = joinCodeOf(location.hash);
    if (location.hash.indexOf('join=') >= 0) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    if (c) JOIN.code = c;
  })();
  function kiroLink() { try { return JSON.parse(localStorage.getItem('kiro-link') || 'null'); } catch (e) { return null; } }
  function saveLink(l) { try { localStorage.setItem('kiro-link', JSON.stringify(l)); } catch (e) {} }
  window.kiroLink = kiroLink;

  // Welcome: the main button becomes "Scan KIRO QR". It keeps data-act="welcomeNew" so every path into setup goes
  // through the check below. A pending QR from the address opens the join screen straight away.
  var welcomeBase = SCREENS.welcome;
  SCREENS.welcome = function () {
    if (JOIN.code && !S.settings) { UI.screen = 'joinQr'; return SCREENS.joinQr(); }
    return welcomeBase().replace(/<b>Create a new business<\/b><span>[^<]*<\/span>/,
      '<b>Scan KIRO QR</b><span>KIRO gives you this QR when your shop is ready</span>');
  };
  // Setup (making the shop on this device) only after this device was linked as an owner by a KIRO QR.
  function ownerLinked() { var l = kiroLink(); return !!(l && l.role === 'owner'); }
  var welcomeNewQr = ACT.welcomeNew;
  ACT.welcomeNew = function () { if (ownerLinked()) return welcomeNewQr(); JOIN.msg = ''; go('joinQr'); };
  var setupScreenBase = SCREENS.setup;
  SCREENS.setup = function () {
    if (!S.settings && !ownerLinked()) { UI.screen = 'joinQr'; return SCREENS.joinQr(); }
    return setupScreenBase();
  };

  function joinSupport() {
    var ph = String(SUPPORT.phone || '').replace(/\D/g, '');
    return ph ? '<a class="link" href="https://wa.me/' + ph + '?text=' + encodeURIComponent('Hi KIRO, I need a QR to sign in to my shop.') + '" target="_blank" rel="noopener">Need a QR? Message KIRO on WhatsApp</a>'
      : '<a class="link" href="mailto:' + esc(SUPPORT.email || 'kirotick@gmail.com') + '?subject=' + encodeURIComponent('KIRO sign-in QR') + '">Need a QR? Email KIRO</a>';
  }
  // The iPhone/iPad app (apps/ios) scans with the phone's own camera code and hands the text back (24 Dec 2026).
  function nativeScan() { return !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.kiroScan); }
  function canScan() { return nativeScan() || ('BarcodeDetector' in window && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)); }
  window.__kiroNativeScan = function (text) {
    var c = joinCodeOf(String(text || ''));
    if (c) { joinClaim(c); return; }
    JOIN.msg = text ? 'That is not a KIRO sign-in QR.' : ''; render();
  };
  SCREENS.joinQr = function () {
    setTop('brand');
    // Opened from the QR link: sign in straight away (once), no extra tap.
    if (JOIN.code && !JOIN.busy) { var c0 = JOIN.code; JOIN.code = ''; JOIN.busy = true; setTimeout(function () { JOIN.busy = false; joinClaim(c0); }, 0); }
    var d = JOIN.done, body;
    if (d) {
      body = '<div class="card jq-done"><p class="t1" style="margin:0">' + ic('check', 22, 3) + ' This ' + esc(devWord()) + ' is linked</p>' +
        '<p class="t2" style="margin:6px 0 0"><b>' + esc(d.shopName) + '</b> · <span class="jq-no">' + esc(d.shopNo) + '</span><br>' + esc(d.name) + ' · ' + esc(JOIN_ROLE[d.role] || d.role) + '</p></div>' +
        '<p class="t2">The shop\u2019s bills and menu will appear on this ' + esc(devWord()) + ' when KIRO switches on sync for your shop. Until then, bill on the owner\u2019s device.</p>' +
        '<button type="button" class="btn btn-primary block" data-act="welcomeBack">OK</button>';
    } else if (JOIN.busy) {
      body = '<p class="t1" role="status">Signing in to your shop\u2026</p>';
    } else {
      body = (JOIN.msg ? '<p class="err" role="alert">' + esc(JOIN.msg) + '</p>' : '') +
        (JOIN.cam ? '<div class="jq-cam"><video id="jq-video" playsinline muted aria-label="Camera"></video><span class="jq-frame" aria-hidden="true"></span></div>' +
          '<button type="button" class="btn block" data-act="joinCamStop">Stop camera</button>'
        : (canScan() ? '<button type="button" class="btn btn-primary block" data-act="joinCam">' + ic('qr', 20, 2.4) + ' Scan with the camera</button>' : '') +
          '<div class="card"><p class="t1" style="margin:0">Using a phone?</p><p class="t2" style="margin:6px 0 0">Open your phone\u2019s <b>Camera</b> app and point it at the QR on KIRO\u2019s screen. Tap the link that appears: KIRO opens and signs you in.</p></div>') +
        '<form class="form" data-submit="joinCode" novalidate>' +
          field('jq-code', 'Or type or paste the code', '<input class="input" id="jq-code" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="KIRO1:KR-IN-00001:\u2026">', 'KIRO can send it to you as text if scanning does not work.') +
          '<button class="btn block" type="submit">Sign in with this code</button></form>' +
        '<p style="text-align:center">' + joinSupport() + '</p>';
    }
    return '<div class="screen auth-screen"><div class="auth"><section class="auth-form">' +
      '<div class="auth-head"><h1 tabindex="-1">Scan KIRO QR</h1><p class="t2">KIRO creates your shop and shows you a QR. It works once, for 15 minutes.</p></div>' +
      body + (d || JOIN.busy ? '' : '<button type="button" class="link" data-act="joinBack">Back</button>') + '</section></div></div>';
  };
  var JOIN_ROLE = { owner: 'Owner', manager: 'Manager', cashier: 'Cashier', waiter: 'Captain / waiter', kitchen: 'Kitchen' };
  function joinCamStop() {
    clearInterval(joinTimer); joinTimer = null;
    if (joinStream) { joinStream.getTracks().forEach(function (t) { t.stop(); }); joinStream = null; }
    JOIN.cam = false;
  }
  ACT.joinBack = function () { joinCamStop(); JOIN.msg = ''; JOIN.code = ''; go('welcome', { noBack: true }); };
  ACT.joinCamStop = function () { joinCamStop(); render(); };
  ACT.joinCam = function () {
    if (nativeScan()) { JOIN.msg = ''; window.webkit.messageHandlers.kiroScan.postMessage('scan'); return; }
    JOIN.msg = '';
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (stream) {
      joinStream = stream; JOIN.cam = true; render();
      var v = document.getElementById('jq-video'); if (!v) { joinCamStop(); return; }
      v.srcObject = stream; v.play().catch(function () {});
      var det = new window.BarcodeDetector({ formats: ['qr_code'] });
      joinTimer = setInterval(function () {
        if (!v.videoWidth) return;
        det.detect(v).then(function (codes) {
          var hit = (codes || []).map(function (c) { return joinCodeOf(c.rawValue); }).filter(Boolean)[0];
          if (hit) { joinCamStop(); joinClaim(hit); }
          else if ((codes || []).length) { JOIN.msg = 'That is not a KIRO sign-in QR.'; }
        }).catch(function () {});
      }, 300);
    }).catch(function () { JOIN.msg = 'The camera is not available. Use your phone\u2019s Camera app, or type the code.'; render(); });
  };
  SUB.joinCode = function (form) {
    var c = joinCodeOf(form.querySelector('#jq-code').value);
    showErr('jq-code', '');
    if (!c) return showErr('jq-code', 'That code is not complete. It starts with KIRO1: and has the shop number and 32 more letters.');
    joinClaim(c);
  };
  var JOIN_ERR = {
    invalid_qr: 'This QR has expired or was already used. Ask KIRO for a new one.',
    too_many_tries: 'Too many tries for this shop. Wait 15 minutes, then ask KIRO for a new QR.',
    already_linked: 'This device is already linked to a shop.'
  };
  function joinPlain(e) {
    var m = String((e && (e.message || e.error)) || e || ''), k = (m.match(/^([a-z_]+):/) || [])[1];
    if (JOIN_ERR[k]) return JOIN_ERR[k];
    if (/anonymous/i.test(m) && /disabled|not allowed|not enabled/i.test(m)) return 'KIRO sign-in by QR is not switched on yet. Please tell KIRO.';
    if (/network|fetch|load/i.test(m)) return 'No internet. Connect and try again.';
    return 'Could not sign in: ' + m.replace(/^[a-z_]+: /, '');
  }
  function joinClaim(code) {
    if (JOIN.busy) return;
    JOIN.busy = true; JOIN.msg = ''; JOIN.code = ''; render();
    var fail = function (e) { JOIN.busy = false; JOIN.msg = joinPlain(e); if (UI.screen !== 'joinQr') go('joinQr'); else render(); };
    loadSupabase().then(function (lib) {
      joinClient = joinClient || lib.createClient(KIRO_LIVE.url, KIRO_LIVE.anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kiro-device-auth' } });
      return joinClient.auth.getSession();
    }).then(function (r) {
      if (r.data && r.data.session) return r;
      return joinClient.auth.signInAnonymously().then(function (a) { if (a.error) throw a.error; return a; });
    }).then(function () {
      return joinClient.rpc('claim_device_invite', { p_qr: code });
    }).then(function (r) {
      if (r.error) throw r.error;
      var d = r.data || {};
      if (!d.ok) throw new Error(d.error || 'invalid_qr: ');
      return joinClient.from('companies').select('name,country_code,outlet_type,shop_no').eq('id', d.company_id).single().then(function (c) {
        var shop = (c && c.data) || {};
        var link = { shopNo: d.shop_no, companyId: d.company_id, role: d.role, name: d.name, staffId: d.staff_id,
          shopName: shop.name || '', country: shop.country_code || 'IN', type: shop.outlet_type || '', review: !!d.review, at: new Date().toISOString() };
        saveLink(link);
        JOIN.busy = false;
        if (d.role === 'owner' && !S.settings) { joinStartSetup(link); return; }
        JOIN.done = link; go('joinQr');
      });
    }).catch(fail);
  }
  var OUTLET_TYPE_LABEL = { restaurant: 'Restaurant', cafe: 'Café', bakery: 'Bakery or sweet shop', cloud_kitchen: 'Cloud kitchen', qsr: 'Quick service or food court', bar: 'Bar or pub', food_truck: 'Other', other: 'Other' };
  // The owner finishes setup on this device: name, country and type are filled in from KIRO (they can still change them).
  function joinStartSetup(link) {
    UI.setupCountry = COUNTRY[link.country] ? link.country : 'IN';
    UI.suStep = 0;
    go('setup');
    setTimeout(function () {
      var put = function (id, v) { var el = document.getElementById(id); if (el && v && !el.value) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };
      put('setup-name', link.shopName); put('setup-owner', link.name);
      var t = document.getElementById('setup-type'); if (t && OUTLET_TYPE_LABEL[link.type]) t.value = OUTLET_TYPE_LABEL[link.type];
      toast('Signed in to ' + (link.shopName || 'your shop') + ' (' + link.shopNo + '). Finish setting up your shop.');
    }, 60);
  }
  // About: show this shop's KIRO number (owner request 24 Dec 2026).
  var aboutBase = ACT.aboutKiro;
  ACT.aboutKiro = function () {
    var l = kiroLink();
    if (!l) return aboutBase();
    toast('KIRO ' + APP_VERSION + ' · Shop number ' + l.shopNo + (l.shopName ? ' (' + l.shopName + ')' : '') + '. Your data is saved on this device.');
  };
