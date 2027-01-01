  // ---------- Count stock: who may count, and the count report (owner, 1 Jan 2027) ----------
  // "For the stock, they will give rights to the employees. It will be noted manually; the automatic one will come, and
  // the manual one; we will give that report in Count stock and get that analysis."
  //   * A new permission "Count stock" (Staff > role permissions). On for owner, manager and inventory by default; the
  //     owner can give it to a cashier, captain or kitchen login. (The server accepts counts from those roles, 0022/0038.)
  //   * Count stock has two tabs: Count (as before: KIRO's expected amount next to the box you type the counted amount in)
  //     and Report: the automatic (expected) amount against the manual (counted) one, from every saved count.
  //   * With central stock on, the expected amounts are refreshed from the server when the Count page opens, so the
  //     "automatic" figure already includes every bill's recipe and every other device's changes.
  // Report figures come from the saved counts (stock moves of kind 'count': expected = after - difference), which every
  // device of the shop has. Money is at average cost, in paise.
  var CR_DAYS = [7, 30, 90];
  function crMoves(days) {
    var from = new Date(Date.now() - days * 86400000).toISOString();
    return (S.stockMoves || []).filter(function (m) { return m && m.kind === 'count' && (m.at || '') >= from; });
  }
  function crValue(m) {
    if (m.valuePaise != null) return Math.abs(m.valuePaise);
    var x = stockById(m.itemId); return x ? Math.round(Math.abs(m.delta || 0) * stockAvg(x) / 1000) : 0;
  }
  function crData(days) {
    var ms = crMoves(days), by = {}, sess = {}, miss = 0, extra = 0;
    ms.forEach(function (m) {
      var v = crValue(m), d = m.delta || 0;
      if (d < 0) miss += v; else if (d > 0) extra += v;
      var it = by[m.itemId] || (by[m.itemId] = { id: m.itemId, n: 0, missQ: 0, extraQ: 0, missV: 0, extraV: 0, last: null });
      it.n++; if (d < 0) { it.missQ += -d; it.missV += v; } else if (d > 0) { it.extraQ += d; it.extraV += v; }
      if (!it.last || m.at > it.last.at) it.last = m;
      var key = (m.at || '').slice(0, 16) + '|' + (m.by || '');
      var s = sess[key] || (sess[key] = { at: m.at, by: m.by || '', reason: String(m.reason || '').replace(/^Counted: /, ''), n: 0, missV: 0, extraV: 0 });
      s.n++; if (d < 0) s.missV += v; else if (d > 0) s.extraV += v;
    });
    return { items: Object.keys(by).map(function (k) { return by[k]; }), sessions: Object.keys(sess).map(function (k) { return sess[k]; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; }), miss: miss, extra: extra, count: ms.length };
  }
  function crReport() {
    var days = UI.crDays || 30, d = crData(days);
    var pick = '<div class="chips" role="group" aria-label="Period">' + CR_DAYS.map(function (n) { return '<button type="button" class="chip" data-act="crDays" data-arg="' + n + '" aria-pressed="' + (n === days) + '">Last ' + n + ' days</button>'; }).join('') + '</div>';
    if (!d.count) return pick + '<p class="empty">No counts saved in the last ' + days + ' days. Count the shelf on the Count tab; the report fills in by itself.</p>';
    var net = d.extra - d.miss;
    var tiles = '<div class="cr-tiles">' +
      '<div class="cr-t bad"><span>Missing</span><b class="tnum">' + money(d.miss) + '</b><small>Counted less than KIRO expected</small></div>' +
      '<div class="cr-t up"><span>Extra</span><b class="tnum">' + money(d.extra) + '</b><small>Counted more than expected</small></div>' +
      '<div class="cr-t"><span>Difference</span><b class="tnum">' + (net < 0 ? '− ' : '') + money(Math.abs(net)) + '</b><small>' + d.sessions.length + ' count' + (d.sessions.length === 1 ? '' : 's') + ', ' + d.count + ' item' + (d.count === 1 ? '' : 's') + ' differed</small></div></div>';
    var top = d.items.filter(function (i) { return i.missV > 0 || i.missQ > 0; }).sort(function (a, b) { return b.missV - a.missV || b.missQ - a.missQ; }).slice(0, 15);
    var rowsTop = top.map(function (i) {
      var x = stockById(i.id), u = x ? x.unit : '', L = i.last, exp = L ? (L.after - (L.delta || 0)) : null;
      return '<div class="cr-row"><span class="cr-name"><b>' + esc(x ? x.name : 'A removed item') + '</b><span>Missing ' + qtyText(i.missQ) + ' ' + esc(u) + ' over ' + i.n + ' count' + (i.n === 1 ? '' : 's') +
        (L && exp != null ? ' · last: expected ' + qtyText(exp) + ', counted ' + qtyText(L.after) + ' ' + esc(u) : '') + '</span></span><b class="tnum cr-bad">' + money(i.missV) + '</b></div>';
    }).join('');
    var rowsSess = d.sessions.slice(0, 20).map(function (s) {
      var dt = new Date(s.at);
      return '<div class="cr-row"><span class="cr-name"><b>' + esc(dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + ', ' + dt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })) + '</b><span>' +
        esc(s.by || 'Someone') + ' · ' + s.n + ' item' + (s.n === 1 ? '' : 's') + ' differed' + (s.reason ? ' · ' + esc(s.reason) : '') + '</span></span><span class="cr-pair">' +
        (s.missV ? '<b class="tnum cr-bad">−' + money(s.missV) + '</b>' : '') + (s.extraV ? '<b class="tnum cr-up">+' + money(s.extraV) + '</b>' : '') + '</span></div>';
    }).join('');
    return pick + tiles +
      '<h3 class="inv-h">Where stock goes missing</h3><div class="panel cr-list">' + (rowsTop || '<p class="t2">Nothing went missing in these counts.</p>') + '</div>' +
      '<h3 class="inv-h">Counts</h3><div class="panel cr-list">' + rowsSess + '</div>' +
      '<p class="hint">Expected is KIRO’s automatic amount (stock in, minus bills' + (typeof invOn === 'function' && invOn() ? ' by recipe' : '') + ' and take-outs). Counted is what your staff typed. Money is at average cost.</p>';
  }
  ACT.crDays = function (el) { UI.crDays = +el.dataset.arg; render(); };
  ACT.crTab = function (el) { UI.crTab = el.dataset.arg; render(); };
  var crCountBase = SCREENS.stockCount;
  SCREENS.stockCount = function () {
    // Fresh expected amounts from the server when the page opens (central stock on).
    if (typeof invOn === 'function' && invOn() && Date.now() - (UI.crFreshAt || 0) > 60000) { UI.crFreshAt = Date.now(); setTimeout(function () { window.__kiroInv.sync(); }, 0); }
    var tab = UI.crTab === 'report' ? 'report' : 'count';
    var tabs = '<div class="cr-tabs" role="tablist" aria-label="Count stock">' +
      '<button type="button" role="tab" class="cr-tab" data-act="crTab" data-arg="count" aria-selected="' + (tab === 'count') + '">Count</button>' +
      '<button type="button" role="tab" class="cr-tab" data-act="crTab" data-arg="report" aria-selected="' + (tab === 'report') + '">Report</button></div>';
    var h = crCountBase.apply(this, arguments);
    var t = h.indexOf('<div class="topbar"'), k = t >= 0 ? h.indexOf('</div>', t) : -1;
    if (k < 0) return h;
    if (tab === 'count') return h.slice(0, k + 6) + tabs + h.slice(k + 6);
    var end = h.indexOf('</form>', k);
    return h.slice(0, k + 6) + tabs + '<div class="content st-content">' + crReport() + '</div>' + (end > 0 ? h.slice(end + 7) : '');
  };
  // Staff who may count but not change the menu reach Count stock from Settings (phones) and the kitchen ... menu.
  var crMoreBase = moreItems;
  moreItems = function () {
    var items = crMoreBase.apply(this, arguments);
    if (can('count') && !can('menu')) items.push({ group: 'shop', act: 'goto', arg: 'stockCount', icon: 'check', title: 'Count stock', sub: 'Count the shelf, and the count report',
      html: '<button class="li" data-act="goto" data-arg="stockCount"><span class="aic info" aria-hidden="true">' + ic('check', 20) + '</span><span class="li-main"><span class="li-title">Count stock</span><span class="li-sub">Count the shelf, and the count report</span></span><span class="chev" aria-hidden="true">' + ic('chev', 18) + '</span></button>' });
    return items;
  };
  var crKitchenMenuBase = SHEETS.kitchenMenu;
  SHEETS.kitchenMenu = function (a) {
    var r = crKitchenMenuBase(a);
    if (!can('count') || !r || !r.body) return r;
    var opt = '<button class="opt" role="menuitem" data-act="goto" data-arg="stockCount"><span style="display:flex;align-items:center;gap:10px">' + ic('check', 20) + 'Count stock</span></button>';
    var k = r.body.indexOf('<button class="opt"');
    r.body = k >= 0 ? r.body.slice(0, k) + opt + r.body.slice(k) : r.body + opt;
    return r;
  };
  window.__kiroCr = { data: crData };
