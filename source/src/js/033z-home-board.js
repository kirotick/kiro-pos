  // ---------- Home board: every person arranges their own Home (owner request 31 Dec 2026, from the "Bhojon" video) ----------
  // Computers, iPads and tablets (the computer layout). Tap Edit layout, then hold a card by its handle and drag it:
  // the other cards make room and it snaps into place. Each card can be made smaller or bigger, or hidden and added back.
  // Arrow buttons do the same without dragging (keyboard and screen readers). The layout is kept on this device for the
  // person who is logged in, so a manager and a cashier on one computer each keep their own Home. It never changes a
  // figure: every number still comes from dayStats() and the saved bills, the same as Reports.
  var BOARD = { edit: false, drag: null, waitRender: false };
  var BOARD_COLS = 4;
  // id: [name, default width (1–4 columns), smallest, biggest]
  var BOARD_CARDS = {
    sales: ['Today’s sales', 1, 1, 2], paid: ['Bills paid', 1, 1, 2], collect: ['To collect', 1, 1, 2], avg: ['Average bill', 1, 1, 2],
    spent: ['Spent today', 1, 1, 2],
    hour: ['Sales by hour', 2, 2, 4], mix: ['Order mix', 1, 1, 2], pay: ['How people paid', 1, 1, 2],
    tables: ['Tables', 3, 2, 4], soon: ['Coming up', 1, 1, 2],
    activity: ['Recent activity', 3, 2, 4], screens: ['All screens', 4, 4, 4], bills: ['Latest bills', 4, 4, 4]
  };
  var BOARD_ORDER = ['sales', 'paid', 'collect', 'avg', 'hour', 'mix', 'pay', 'tables', 'soon', 'activity', 'spent', 'screens', 'bills'];

  // Kept per person. With nobody logged in yet (a shop without passcodes, just after opening), the last person's layout.
  function boardKey() {
    var who = UI.user && UI.user.id;
    try { if (who) localStorage.setItem('kiro-board-who', who); else who = localStorage.getItem('kiro-board-who'); } catch (e) {}
    return 'kiro-board-' + (who || 'shop');
  }
  function boardLoad() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(boardKey()) || 'null'); } catch (e) { d = null; }
    d = d && typeof d === 'object' ? d : {};
    var order = Array.isArray(d.order) ? d.order.filter(function (id) { return BOARD_CARDS[id]; }) : [];
    BOARD_ORDER.forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });   // a card added in a later update shows at the end
    var size = {}, hide = Array.isArray(d.hide) ? d.hide.filter(function (id) { return BOARD_CARDS[id]; }) : [];
    Object.keys(BOARD_CARDS).forEach(function (id) {
      var c = BOARD_CARDS[id], n = d.size && +d.size[id];
      size[id] = n >= c[2] && n <= c[3] ? n : c[1];
    });
    return { order: order, size: size, hide: hide };
  }
  function boardSave(L) {
    try { localStorage.setItem(boardKey(), JSON.stringify(L)); return true; } catch (e) { toast('Could not keep the layout on this device.'); return false; }
  }

  // ---------- the cards ----------
  function boardHours(st) {
    var by = {}, now = shopHour(new Date());
    st.bills.forEach(function (o) { var h = shopHour(new Date(o.paidAt || o.billedAt)); by[h] = (by[h] || 0) + o.snapshot.total; });
    var hs = Object.keys(by).map(Number), from = Math.min.apply(null, hs.concat([10, now])), to = Math.max.apply(null, hs.concat([21, now]));
    from = Math.max(0, from); to = Math.min(23, to);
    var max = 0, peak = -1, list = [];
    for (var h = from; h <= to; h++) { var v = by[h] || 0; list.push([h, v]); if (v > max) { max = v; peak = h; } }
    return { list: list, max: max, peak: peak, now: now };
  }
  function boardHourLabel(h) { return (h % 12 || 12) + (h < 12 ? 'a' : 'p'); }
  function boardHourCard(st) {
    var d = boardHours(st);
    var bars = d.list.map(function (x) {
      var h = x[0], v = x[1], pct = d.max ? Math.max(6, Math.round(v * 100 / d.max)) : 6;
      var cls = h === d.peak && v ? 'pk' : h === d.now ? 'now' : h < d.now ? 'done' : 'later';
      var lab = boardHourLabel(h) + ': ' + (v ? moneyC(v) : 'no sales');
      return '<li class="bd-bar ' + cls + '" title="' + esc(lab) + '"><span class="bd-bv tnum">' + (v && d.max ? Math.round(v * 100 / d.max) + '%' : '') + '</span>' +
        '<span class="bd-bt"><i style="height:' + pct + '%"></i></span><span class="bd-bh">' + boardHourLabel(h) + '</span><span class="sr-only">' + esc(lab) + '</span></li>';
    }).join('');
    return '<section class="bd-card bd-hour"><div class="bd-ch"><h2 class="bd-ct">Sales by hour</h2>' +
      '<ul class="bd-leg" aria-label="Colours"><li><i class="done"></i>Done</li><li><i class="now"></i>This hour</li><li><i class="pk"></i>Busiest hour</li></ul></div>' +
      '<p class="bd-cs">' + (d.max ? 'Busiest so far: ' + boardHourLabel(d.peak) + 'm, ' + esc(moneyC(d.max)) : 'No paid bills yet today.') + '</p>' +
      '<ol class="bd-bars" aria-label="Paid sales for each hour today">' + bars + '</ol></section>';
  }
  function boardTodayOrders() {
    var tk = todayKey();
    return S.orders.filter(function (o) { var at = o.createdAt || o.billedAt || o.paidAt; return at && dayKeyOf(at) === tk && inBranch(o) && o.status !== 'void' && o.status !== 'cancelled'; });
  }
  function boardMixCard() {
    var list = boardTodayOrders(), n = list.length;
    var kinds = [['dine', 'Dine-in'], ['take', 'Takeaway'], ['deliv', 'Delivery'], ['online', 'Online']];
    var c = { dine: 0, take: 0, deliv: 0, online: 0 };
    list.forEach(function (o) { if (o.platform) c.online++; else if (o.type === 'dine_in') c.dine++; else if (o.type === 'delivery') c.deliv++; else c.take++; });
    var shown = kinds.filter(function (k) { return c[k[0]] || k[0] !== 'online'; });
    var pct = function (k) { return n ? Math.round(c[k] * 100 / n) : 0; };
    return '<section class="bd-card bd-mix"><div class="bd-ch"><h2 class="bd-ct">Order mix</h2><span class="bd-tag">Today</span></div>' +
      '<p class="bd-big tnum">' + n + ' <small>' + (n === 1 ? 'order' : 'orders') + '</small></p>' +
      '<div class="bd-seg" aria-hidden="true">' + shown.map(function (k) { return c[k[0]] ? '<i class="' + k[0] + '" style="flex:' + c[k[0]] + '"></i>' : ''; }).join('') + (n ? '' : '<i class="none" style="flex:1"></i>') + '</div>' +
      '<ul class="bd-mixl">' + shown.map(function (k) { return '<li><i class="' + k[0] + '"></i><span>' + k[1] + '</span><b class="tnum">' + pct(k[0]) + '%</b></li>'; }).join('') + '</ul></section>';
  }
  function boardAgo(at) {
    var m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000));
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : fmtTime(at);
  }
  function boardActivityCard() {
    var ev = [];
    boardTodayOrders().concat(S.orders.filter(function (o) { return (o.status === 'void' || o.status === 'cancelled') && o.voidedAt && dayKeyOf(o.voidedAt) === todayKey() && inBranch(o); })).forEach(function (o) {
      var where = whereOf(o), total = (o.snapshot || billOf(o)).total;
      if (o.status === 'void' || o.status === 'cancelled') ev.push([o.voidedAt, 'void', 'Cancelled', where + (o.invoiceNo ? ' · bill ' + o.invoiceNo : ''), o]);
      else if (o.status === 'paid') ev.push([o.paidAt || o.billedAt, 'ok', 'Paid', where + ' · ' + moneyC(total), o]);
      else if (o.status === 'billed') ev.push([o.billedAt, 'wait', 'Not paid', where + ' · bill ' + (o.invoiceNo || '') + ' · ' + moneyC(total), o]);
      else if (o.createdAt) ev.push([o.createdAt, 'cook', 'Running', where + ' · ' + plural(o.lines.filter(function (l) { return !l.cancelled; }).length, 'dish', 'dishes'), o]);
    });
    ev = ev.filter(function (e) { return e[0]; }).sort(function (a, b) { return a[0] < b[0] ? 1 : -1; }).slice(0, 6);
    var rows = ev.map(function (e) {
      var o = e[4], ini = (boardWho(o) || '?').slice(0, 2).toUpperCase();
      return '<li><span class="bd-av ' + e[1] + '" aria-hidden="true">' + esc(ini) + '</span><span class="bd-at"><b>' + esc(e[3]) + '</b><small>' + esc(boardAgo(e[0])) + '</small></span>' +
        '<span class="bd-st ' + e[1] + '">' + e[2] + '</span></li>';
    }).join('');
    return '<section class="bd-card bd-act"><div class="bd-ch"><h2 class="bd-ct">Recent activity</h2>' + (can('bills') ? '<button class="bd-link" data-act="goto" data-arg="bills">View all</button>' : '') + '</div>' +
      (rows ? '<ol class="bd-actl">' + rows + '</ol>' : '<p class="bd-cs">Nothing yet today. New bills show here as they happen.</p>') + '</section>';
  }
  function boardWho(o) {
    if (o.platform) return o.platform;
    if (o.type === 'dine_in') { var t = o.tableId && tableById(o.tableId); return t ? String(t.name || t.n || 'T').replace(/^table\s*/i, '') : 'DI'; }
    return o.type === 'delivery' ? 'DL' : 'TA';
  }
  function boardCardHtml(id, st, prev, counts) {
    var avg = st.count ? Math.round(st.sales / st.count) : 0;
    var soldOut = S.items.filter(function (i) { return i.active && !i.inStock; }).length;
    switch (id) {
      case 'sales': return wsNum('Today’s sales', esc(moneyC(st.sales)), wsTrend(st.sales, prev.sales), can('reports') ? 'goto' : '', 'reports', 'hot');
      case 'paid': return wsNum('Bills paid', String(st.count), billsGoal() ? '<span class="erp-tr">' + Math.min(999, Math.round(st.count * 100 / billsGoal())) + '% of ' + billsGoal() + ' a day target</span>' : wsTrend(st.count, prev.count), can('bills') ? 'goto' : '', 'bills');
      case 'collect': return wsNum('To collect', esc(moneyC(st.unpaid)), '<span class="erp-tr">' + plural(st.pendingCount, 'bill', 'bills') + ' not paid</span>', can('bills') ? 'goto' : '', 'bills', st.pendingCount ? 'warn' : '');
      case 'avg': return wsNum('Average bill', esc(st.count ? moneyC(avg) : '—'), '<span class="erp-tr">Per paid bill</span>');
      case 'spent': return featOK('expenses') ? wsNum('Spent today', esc(moneyC(st.expTotal)), '<span class="erp-tr">' + plural(st.exps.length, 'expense', 'expenses') + '</span>', can('expenses') ? 'goto' : '', 'expenses') : '';
      case 'hour': return can('reports') ? boardHourCard(st) : '';
      case 'mix': return boardMixCard();
      case 'pay': return wsPayCard(st);
      case 'tables': return wsHomeExtra();
      case 'soon': return wsSoonCard();
      case 'activity': return boardActivityCard();
      case 'screens': var h = wsHeroesHtml(st, soldOut); return h ? '<section class="erp-sec bd-screens" aria-labelledby="erp-ln-t"><h2 class="erp-st" id="erp-ln-t">All screens</h2><div class="erp-lcs erp-heroes">' + h + '</div></section>' : '';
      case 'bills': return dashBills();
    }
    return '';
  }

  // ---------- the board ----------
  function boardHtml(st, prev, counts) {
    var L = boardLoad(), ed = BOARD.edit;
    var cells = L.order.map(function (id) {
      if (!ed && L.hide.indexOf(id) >= 0) return '';
      var inner = boardCardHtml(id, st, prev, counts);
      if (!inner) return '';
      var c = BOARD_CARDS[id], w = L.size[id], hidden = L.hide.indexOf(id) >= 0;
      // Editing (owner 31 Dec 2026: "no toolbars, proper flex edit"): the whole card is the handle, a small corner
      // handle changes its width, a small cross hides it. Keyboard: arrow keys move it, + and - change its width.
      var tools = ed ? '<button type="button" class="bd-x" data-act="boardHide" data-arg="' + id + '" aria-pressed="' + hidden + '" aria-label="' + (hidden ? 'Show ' : 'Hide ') + esc(c[0]) + '">' + ic(hidden ? 'plus' : 'x', 14, 2.6) + '</button>' +
        (c[2] < c[3] ? '<span class="bd-rs" data-brs="' + id + '" aria-hidden="true" title="Drag to make wider or narrower"></span>' : '') : '';
      var attrs = ed ? ' data-bgrip="' + id + '" tabindex="0" role="group" aria-roledescription="Movable card" aria-label="' + esc(c[0]) + ', ' + w + ' of 4 wide. Drag to move, or use arrow keys. Plus and minus change the width."' : '';
      return '<div class="bd-cell w' + w + (hidden ? ' bd-off' : '') + '" data-bcard="' + id + '"' + attrs + '>' + tools + '<div class="bd-in">' + inner + '</div></div>';
    }).join('');
    var bar = '<div class="bd-bar0">' + (ed
      ? '<p class="bd-help" role="status">Drag a card to move it. Drag its corner to make it wider. Your layout is kept on this device.</p>' +
        '<button type="button" class="btn btn-soft bd-b" data-act="boardReset">Reset</button><button type="button" class="btn btn-primary bd-b" data-act="boardDone">Save layout</button>'
      : '<button type="button" class="bd-edit" data-act="boardEdit">' + ic('grid', 16, 2.2) + 'Edit layout</button>') + '</div>';
    return bar + '<div class="bd-grid' + (ed ? ' bd-editing' : '') + '" id="bd-grid">' + cells + '</div>';
  }
  var boardWsBody = wsBody;
  wsBody = function (ws, st, prev, counts) {
    if (ws !== 'home') return boardWsBody(ws, st, prev, counts);
    return boardHtml(st, prev, counts);
  };

  // ---------- edit actions (tap and keyboard) ----------
  function boardSet(fn) { var L = boardLoad(); fn(L); boardSave(L); render(); }
  ACT.boardEdit = function () { BOARD.edit = true; render(); var b = document.querySelector('[data-act=boardDone]'); if (b) b.focus(); };
  ACT.boardDone = function () { BOARD.edit = false; render(); toast('Layout saved'); };
  ACT.boardReset = function () { try { localStorage.removeItem(boardKey()); } catch (e) {} render(); };
  ACT.boardHide = function (el) {
    var id = el.getAttribute('data-arg');
    boardSet(function (L) { var i = L.hide.indexOf(id); if (i >= 0) L.hide.splice(i, 1); else L.hide.push(id); });
  };

  // ---------- drag: hold the handle, the card follows the finger or mouse, the others make room ----------
  // A placeholder of the same width moves through the grid; the other cards slide to their new places (FLIP), and on
  // release the card drops where the placeholder is. A screen refresh during a drag waits until the card is dropped.
  var boardRender = render;
  render = function () { if (BOARD.drag) { BOARD.waitRender = true; return; } return boardRender.apply(this, arguments); };
  function boardFlip(grid, move) {
    var cells = [].slice.call(grid.querySelectorAll('.bd-cell:not(.bd-held)')), first = cells.map(function (c) { return c.getBoundingClientRect(); });
    move();
    cells.forEach(function (c, i) {
      var r = c.getBoundingClientRect(), dx = first[i].left - r.left, dy = first[i].top - r.top;
      if (!dx && !dy) return;
      c.style.transition = 'none'; c.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      requestAnimationFrame(function () { c.style.transition = ''; c.style.transform = ''; });
    });
  }
  document.addEventListener('pointerdown', function (e) {
    if (!BOARD.edit || BOARD.drag || !e.target || !e.target.closest) return;
    var rs = e.target.closest('[data-brs]');
    if (rs) return boardResizeStart(e, rs);
    if (e.target.closest('.bd-x') || (e.button !== undefined && e.button !== 0)) return;
    var g = e.target.closest('[data-bgrip]');
    if (!g) return;
    var cell = g, grid = document.getElementById('bd-grid'); if (!cell || !grid) return;
    e.preventDefault();
    var r = cell.getBoundingClientRect();
    var ph = document.createElement('div'); ph.className = cell.className.replace('bd-cell', 'bd-cell bd-ph'); ph.style.height = r.height + 'px'; ph.setAttribute('aria-hidden', 'true');
    cell.parentNode.insertBefore(ph, cell);
    cell.classList.add('bd-held');
    cell.style.width = r.width + 'px'; cell.style.height = r.height + 'px'; cell.style.left = r.left + 'px'; cell.style.top = r.top + 'px';
    BOARD.drag = { id: cell.getAttribute('data-bcard'), cell: cell, ph: ph, grid: grid, dx: e.clientX - r.left, dy: e.clientY - r.top, pid: e.pointerId };
    try { g.setPointerCapture(e.pointerId); } catch (x) {}
  });
  document.addEventListener('pointermove', function (e) {
    var d = BOARD.drag; if (!d || e.pointerId !== d.pid) return;
    e.preventDefault();
    if (d.resize) return boardResizeMove(e, d);
    d.cell.style.left = (e.clientX - d.dx) + 'px'; d.cell.style.top = (e.clientY - d.dy) + 'px';
    var over = null;
    [].slice.call(d.grid.querySelectorAll('.bd-cell:not(.bd-held):not(.bd-ph)')).some(function (c) {
      var r = c.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { over = [c, r]; return true; }
    });
    if (!over) return;
    var c = over[0], r = over[1], after = (e.clientY - r.top) > r.height / 2 || ((e.clientX - r.left) > r.width / 2 && (e.clientY - r.top) > r.height / 4);
    var ref = after ? c.nextSibling : c;
    if (ref === d.ph || (ref && ref.previousSibling === d.ph && !after) ) return;
    if ((after && c.nextSibling === d.ph) || (!after && c.previousSibling === d.ph)) return;
    boardFlip(d.grid, function () { d.grid.insertBefore(d.ph, ref); });
    var y = e.clientY; if (y < 70) window.scrollBy(0, -18); else if (y > innerHeight - 70) window.scrollBy(0, 18);
  }, { passive: false });
  function boardDrop(e) {
    var d = BOARD.drag; if (!d || (e && e.pointerId !== d.pid)) return;
    var ids = [].slice.call(d.grid.children).map(function (c) { return c === d.ph ? d.id : c.classList.contains('bd-held') ? null : c.getAttribute('data-bcard'); }).filter(Boolean);
    BOARD.drag = null;
    boardSet(function (L) {
      var rest = L.order.filter(function (x) { return ids.indexOf(x) < 0; });   // cards not on screen keep their place at the end
      L.order = ids.concat(rest);
    });
    BOARD.waitRender = false;
  }
  // Corner handle: drag sideways; the width steps one column at a time between the card's smallest and biggest.
  function boardResizeStart(e, rs) {
    var cell = rs.closest('.bd-cell'), grid = document.getElementById('bd-grid'); if (!cell || !grid) return;
    e.preventDefault(); e.stopPropagation();
    var id = cell.getAttribute('data-bcard'), c = BOARD_CARDS[id], cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length || BOARD_COLS;
    var colW = (grid.getBoundingClientRect().width + 16) / cols, w0 = +((cell.className.match(/\bw(\d)\b/) || [0, c[1]])[1]);
    BOARD.drag = { resize: true, id: id, cell: cell, grid: grid, x0: e.clientX, w0: w0, colW: colW, w: w0, pid: e.pointerId };
    cell.classList.add('bd-sizing');
    try { rs.setPointerCapture(e.pointerId); } catch (x) {}
  }
  function boardResizeMove(e, d) {
    var c = BOARD_CARDS[d.id], n = Math.max(c[2], Math.min(c[3], d.w0 + Math.round((e.clientX - d.x0) / d.colW)));
    if (n === d.w) return;
    boardFlip(d.grid, function () { d.cell.className = d.cell.className.replace(/\bw\d\b/, 'w' + n); });
    d.w = n;
  }
  var boardDropMove = boardDrop;
  boardDrop = function (e) {
    var d = BOARD.drag; if (!d || (e && e.pointerId !== d.pid)) return;
    if (!d.resize) return boardDropMove(e);
    BOARD.drag = null; BOARD.waitRender = false;
    boardSet(function (L) { L.size[d.id] = d.w; });
  };
  document.addEventListener('pointerup', function (e) { boardDrop(e); });
  document.addEventListener('pointercancel', function (e) { boardDrop(e); });
  document.addEventListener('keydown', function (e) {
    if (!BOARD.edit || BOARD.drag) return;
    var cell = document.activeElement && document.activeElement.closest && document.activeElement.closest('.bd-cell[data-bgrip]');
    if (!cell || document.activeElement !== cell) return;
    var id = cell.getAttribute('data-bcard'), k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'ArrowRight' || k === 'ArrowDown') {
      e.preventDefault();
      var dir = k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 1;
      boardSet(function (L) {
        var vis = L.order.filter(function (x) { return document.querySelector('[data-bcard="' + x + '"]'); });
        var i = vis.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= vis.length) return;
        var oi = L.order.indexOf(id), oj = L.order.indexOf(vis[j]); L.order[oi] = vis[j]; L.order[oj] = id;
      });
    } else if (k === '+' || k === '=' || k === '-') {
      e.preventDefault();
      var c = BOARD_CARDS[id];
      boardSet(function (L) { L.size[id] = Math.max(c[2], Math.min(c[3], L.size[id] + (k === '-' ? -1 : 1))); });
    } else return;
    var again = document.querySelector('.bd-cell[data-bcard="' + id + '"]'); if (again) again.focus();
  });
  document.addEventListener('pointercancel', boardDrop);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && BOARD.edit && !UI.sheet) { BOARD.edit = false; render(); } });
  window.__kiroBoard = { load: boardLoad, key: boardKey };
