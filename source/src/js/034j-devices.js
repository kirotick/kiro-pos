  // ---------- Devices (Phase 1, 26 Dec 2026; server: kiro-database 0022) ----------
  // Settings → Security → Devices: every phone, tablet and computer linked to this shop, when each was last seen,
  // and the last 30 days of devices linked and unlinked. The owner can unlink a lost phone (Manager PIN and a reason);
  // it loses access at once, because the server checks the link on every request.
  function devPlatform() {
    var ua = navigator.userAgent || '';
    return /KIROiOS/.test(ua) ? 'iphone' : /KIRODesktop|Electron/.test(ua) ? 'desktop' : /Android/.test(ua) && /wv\)|KIROAndroid/.test(ua) ? 'android' : 'web';
  }
  // A linked device says it is here: soon after opening, then every 30 minutes while open (the server keeps one per 5 min).
  function devSeen() {
    if (!tqrCompany() || document.hidden) return;
    tqrRpc('device_seen', { p_app: devPlatform(), p_name: (S.settings && S.settings.device && S.settings.device.name) || '' })
      .catch(function () { /* offline: next time */ });
  }
  setTimeout(function () { if (S.settings) devSeen(); }, 8000);
  window.__kiroDevSeen = devSeen;  // tests
  setInterval(function () { if (S.settings) devSeen(); }, 30 * 60000);

  function devAgo(iso) {
    if (!iso) return 'Not seen yet';
    var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 10) return 'Active now';
    if (m < 60) return m + ' minutes ago';
    if (m < 48 * 60) return Math.round(m / 60) + ' hours ago';
    return fmtDate(iso);
  }
  var DEV_PLATFORM = { iphone: 'iPhone or iPad app', android: 'Android app', desktop: 'Computer app', web: 'Browser' };
  function devLoad() {
    UI.devSt = { busy: true };
    var comp = tqrCompany();
    if (!comp) { UI.devSt = { err: 'Link this phone to KIRO first: scan your KIRO QR.' }; render(); return; }
    tqrRpc('shop_devices', { p_company: comp }).then(function (d) { UI.devSt = { data: d }; render(); })
      .catch(function (e) { UI.devSt = { err: e.message }; render(); });
  }
  SCREEN_PERM.devices = 'staff';
  SCREENS.devices = function () {
    setTop('surface');
    if (!UI.devSt) setTimeout(devLoad, 0);
    var st = UI.devSt || { busy: true }, d = st.data || {};
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Devices</h1>' +
      '<button class="chipbtn sm" data-act="devRefresh" aria-label="Check again">' + ic('refresh', 18) + '</button></div>';
    if (st.busy) return '<div class="screen">' + head + '<p class="empty">Checking…</p></div>';
    if (st.err) return '<div class="screen">' + head + '<p class="err" role="alert">' + esc(st.err) + '</p><button class="btn btn-soft block" data-act="devRefresh">Try again</button></div>';
    var owner = UI.user ? UI.user.role === 'owner' : true;
    var rows = (d.devices || []).map(function (x) {
      return '<div class="card"><div class="row" style="justify-content:space-between;align-items:center;gap:8px"><span class="grow"><span class="t1">' + esc(x.name) + (x.this_device ? ' · This device' : '') + '</span>' +
        '<span class="t2">' + esc(ROLE_LABEL[x.role] || x.role) + ' · ' + esc(DEV_PLATFORM[x.app_version] || 'App') + (x.device_name ? ' · ' + esc(x.device_name) : '') + '</span>' +
        '<span class="t2">' + esc(devAgo(x.last_seen_at)) + '</span></span>' +
        (owner && !x.this_device ? '<button class="btn btn-soft btn-sm" data-act="devUnlink" data-arg="' + esc(x.staff_id) + '">Unlink</button>' : '') + '</div></div>';
    }).join('') || '<p class="empty">No linked devices yet. The KIRO team links each device with a one-time QR.</p>';
    var hist = (d.history || []).map(function (h) {
      return '<div class="zs-row"><span class="zs-tx"><span class="zs-t">' + esc(h.detail) + '</span><span class="t2">' + esc(fmtDate(h.at) + ' ' + fmtTime(h.at)) + '</span></span></div>';
    }).join('') || '<p class="t2" style="margin:0">No devices linked or unlinked in the last 30 days.</p>';
    return '<div class="screen">' + head +
      '<p class="t2" style="margin:0 2px 8px">A lost or old phone? Unlink it here. It loses access to your shop at once. Bills already saved on it stay on that phone.</p>' +
      rows + '<h2 class="t1" style="margin:16px 2px 8px">Linked and unlinked (last 30 days)</h2><div class="card"><div class="zs">' + hist + '</div></div></div>';
  };
  ACT.devRefresh = function () { UI.devSt = null; render(); };
  ACT.devUnlink = function (el) {
    var id = el.dataset.arg, x = ((UI.devSt && UI.devSt.data && UI.devSt.data.devices) || []).filter(function (r) { return r.staff_id === id; })[0];
    if (!x) return;
    askPin('Unlink ' + x.name + '’s device').then(function (ok) {
      if (!ok) return;
      openSheet('reason', { title: 'Unlink ' + x.name + '’s device?', button: 'Unlink device', danger: true, text: 'That device loses access to your shop at once. To use it again, the KIRO team links it with a new QR.',
        quick: ['Phone lost', 'Phone stolen', 'Person left the job', 'Old device replaced'],
        onDone: function (reason) {
          tqrRpc('owner_unlink_device', { p_staff: id, p_reason: reason }).then(function (r) {
            if (r && r.ok === false) { toast(r.error || 'This person has no linked device.'); return; }
            persist([auditOp('Device unlinked', x.name + ' (' + (ROLE_LABEL[x.role] || x.role) + '): ' + reason)]);
            toast(x.name + '’s device is unlinked.'); UI.devSt = null; render();
          }).catch(function (e) { toast(e.message); });
        } });
    });
  };
  var moreItemsDev = moreItems;
  moreItems = function () {
    var items = moreItemsDev.apply(this, arguments);
    if (can('staff') && tqrCompany()) {
      items.push({ group: 'safety', act: 'goto', arg: 'devices', icon: 'lock', title: 'Devices', sub: 'Phones and tablets linked to your shop',
        html: '<button class="li" data-act="goto" data-arg="devices"><span class="aic info" aria-hidden="true">' + ic('lock', 22) + '</span><span class="grow"><span class="t1">Devices</span><span class="t2">Phones and tablets linked to your shop</span></span>' + ic('chevron', 20) + '</button>' });
    }
    return items;
  };
  // tests: the save path, to prove a view-only sign-in cannot save
  window.__kiroStore = { persist: function (ops) { return persist(ops); }, kvOp: function (k) { return kvOp(k); }, auditOp: function (a, d) { return auditOp(a, d); } };
