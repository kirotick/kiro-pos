  // ---------- Plan features decided on the server (kiro-database 0022, 26 Dec 2026) ----------
  // Which plan includes Table QR ordering and Bill QR with tips is set in ONE place on the server (plans.features), so the
  // KIRO team can change it without an app release. This device asks the server (plan_limits) and keeps the answer in
  // memory only. Offline, or before the first answer, it uses the plan it knows (Pro and up). The server refuses the
  // feature anyway when the plan does not include it, so the app can never give more than the plan allows.
  var SRV_FEAT = { tableQr: 'table_qr', billQr: 'bill_qr' };
  // Not in FEAT_PLAN on purpose: that list also locks screens of the same name, and here the server decides.
  FEAT_NAME.tableQr = 'Table QR ordering'; FEAT_NAME.billQr = 'Bill QR with tips';
  UI.srvPlan = UI.srvPlan || null;
  function srvFeat(key) {
    var sp = UI.srvPlan;
    if (sp && Array.isArray(sp.features)) return sp.features.indexOf(SRV_FEAT[key]) >= 0;
    return effPlan().rank >= planByCode('pro').rank;
  }
  function srvPlanLoad() {
    var comp = tqrCompany(); if (!comp) return Promise.resolve();
    return tqrRpc('plan_limits', { p_company: comp }).then(function (r) {
      UI.srvPlan = { plan: r.plan, features: Array.isArray(r.features) ? r.features : [], maxLogins: r.max_logins, loginsUsed: r.logins_used, at: Date.now() };
      if (UI.screen === 'more' || UI.screen === 'msettings' || UI.screen === 'tableQr') render();
    }).catch(function () { /* offline: keep what we had */ });
  }
  window.__kiroPlanLoad = srvPlanLoad;  // tests
  setTimeout(function () { if (S.settings) srvPlanLoad(); }, 9000);
  setInterval(function () { if (S.settings && !document.hidden) srvPlanLoad(); }, 60 * 60000);

  // The two features follow the server's answer everywhere they appear.
  var tqrLiveBase = tqrLive;
  tqrLive = function () { return srvFeat('tableQr') && tqrLiveBase(); };
  var bqOnBase = bqOn;
  bqOn = function () { return srvFeat('billQr') && bqOnBase(); };
  var tqrOpenBase = ACT.tqrOpen;
  ACT.tqrOpen = function (el) { if (!srvFeat('tableQr')) return planLock('tableQr'); return tqrOpenBase(el); };
  var bqSetupBase = ACT.bqSetup;
  ACT.bqSetup = function (el) { if (!srvFeat('billQr')) return planLock('billQr'); return bqSetupBase(el); };
  // In Settings the two show "Pro plan" when this shop's plan does not include them.
  var moreItemsPf = moreItems;
  moreItems = function () {
    return moreItemsPf.apply(this, arguments).map(function (i) {
      var key = i.act === 'tqrOpen' ? 'tableQr' : i.act === 'bqSetup' ? 'billQr' : null;
      if (!key || srvFeat(key)) return i;
      var sub = 'Not in your plan: ask KIRO';
      return Object.assign({}, i, { sub: sub, html: i.html.replace(/<span class="t2">[^<]*<\/span>/, '<span class="t2">' + sub + '</span>') });
    });
  };
