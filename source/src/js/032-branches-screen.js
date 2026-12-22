  // ---------- Branches screen ----------
  var BRANCH_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  // Bill-number letters: A…Z first (24, no I or O), then AA, AB … (576 more) so a 75- or 500-outlet chain never runs out.
  function nextBranchPrefix(list) {
    var used = list.map(function (x) { return x.prefix; }), L = BRANCH_LETTERS.split(''), all = L.slice();
    L.forEach(function (a) { L.forEach(function (b) { all.push(a + b); }); });
    return all.filter(function (c) { return used.indexOf(c) < 0; })[0];
  }
  // Custom: the number of outlets the business paid for (main + extra, ₹7,999 each extra). Until the KIRO team
  // sets it, Custom means 2 outlets. Basic and Pro are one location (owner 9 Dec 2026).
  function branchLimit() {
    var p = effPlan();
    if (p.code === 'custom') { var n = S.settings.plan && +S.settings.plan.outlets; return n >= 2 && n <= 500 ? Math.floor(n) : 2; }
    return p.outlets || 1;
  }
  SCREENS.branches = function () {
    setTop('surface');
    var cur = curBranch(), list = branches(), lim = branchLimit();
    var rows = list.map(function (b) {
      var on = b.id === cur.id;
      return '<div class="li br-row' + (on ? ' on' : '') + '"><span class="aic" aria-hidden="true">' + ic('store', 22) + '</span>' +
        '<span class="grow"><span class="t1">' + esc(b.name) + (on ? ' <span class="br-cur">In use on this device</span>' : '') + '</span>' +
        '<span class="t2">' + esc([b.address, b.gstin ? 'GSTIN ' + b.gstin : ''].filter(Boolean).join(' · ') || 'No address yet') + ' · Bills ' + esc(b.prefix) + '1/…</span></span>' +
        '<span class="br-acts">' + (on ? '' : '<button class="btn btn-soft btn-sm" data-act="branchUse" data-arg="' + b.id + '">Use here</button>') +
        '<button class="btn btn-soft btn-sm" data-act="branchEdit" data-arg="' + b.id + '">Edit</button></span></div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Branches</h1></div>' +
      '<div class="content"><button class="btn btn-primary block" data-act="branchAdd">' + ic('plus', 20, 2.4) + 'Add a branch</button>' +
      '<p class="t2" style="margin:0">' + list.length + ' of ' + (lim >= 999 ? 'as many as you need' : lim) + ' on your ' + esc(effPlan().name) + ' plan.</p>' +
      '<div class="panel">' + rows + '</div>' +
      '<p class="hint">Each branch gets its own bill numbers, sales, expenses and day close. The menu, prices, tables, stock and staff logins are shared for now. ' +
      'This device bills for the branch marked “In use”. Seeing two branches from two phones needs the online database, which comes next.</p></div></div>';
  };