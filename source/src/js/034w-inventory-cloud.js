  // ---------- Central stock and recipes (roadmap phase 1, 1 Jan 2027; server: kiro-database 0038) ----------
  // The stock screens stay as they are. What changes:
  //   * The shop's stock lives on the server as a list of changes (stock in, take-out, count, sale). Stock on hand =
  //     all changes added up, so two devices never overwrite each other.
  //   * Stock changes made on this device are sent to the server (each with its own id, so a retry is not counted twice).
  //   * When a bill is settled (fully paid, including credit), the server takes each dish's recipe off stock, once.
  //     A voided bill puts it back, once. Bar bottles move to recipes too (ml per pour), so nothing is taken off twice.
  //   * Stock numbers on screen come from the server whenever this device is online.
  //   * Menu > Edit dish has a Recipe button: which stock items one serving uses.
  // The owner or a manager switches it on once (Stock > "Switch on"): the stock list is copied up (items, today's amounts
  // as opening stock, bar recipes). It cannot be switched off from the app, so it is a deliberate tap. Until then nothing runs.
  // Offline: changes and settled bills wait in a queue on this device ('__invq') and are sent when the internet is back.
  var INV = { on: false, busy: false, levels: null, recipes: null, missing: false, err: null, lastPull: 0, noRecipe: {} };
  var INV_ID = /^[A-Za-z0-9_-]{1,64}$/;
  var INV_MOVE_KINDS = { 'in': 1, out: 1, count: 1, given: 1, recovered: 1 };
  function invCompany() { return typeof tqrCompany === 'function' ? tqrCompany() : null; }
  function invCfg() { return (S.settings && S.settings.invCloud) || null; }
  function invOn() { var c = invCfg(); return !!(c && c.on && invCompany()); }
  function invQueue() { try { return JSON.parse(localStorage.getItem('__invq') || '{"moves":{},"bills":{},"done":{}}'); } catch (e) { return { moves: {}, bills: {}, done: {} }; } }
  function invQueueSave(q) { try { localStorage.setItem('__invq', JSON.stringify(q)); } catch (e) {} }
  function invRpc(name, args) {
    return payClient().then(function (c) { return c.rpc(name, args); }).then(function (r) {
      if (r.error) { var e = new Error(r.error.message || 'Something went wrong'); e.code = r.error.code; throw e; }
      return r.data;
    });
  }
  window.__kiroInvRpc = function (fn) { invRpc = fn; };   // tests: a stand-in server
  function invMissing(e) { return /inv_[a-z_]+|schema cache|does not exist/i.test(String(e && e.message)); }
  function invWord(e) {
    var m = String((e && e.message) || e || '');
    if (e && e.name === 'TypeError') return 'No internet. Stock changes are kept on this device and sent later.';
    if (/not_allowed/.test(m)) return 'This login cannot change stock here.';
    return m.replace(/^invalid_input:\s*/, '') || 'Something went wrong. Try again.';
  }
  // Stock item -> server shape.
  function invItemOut(x) {
    return { id: x.id, name: String(x.name || '').slice(0, 60), unit: x.unit, cat: x.cat || 'kitchen', lowMilli: Math.max(0, Math.round(x.low || 0)),
      parMilli: Math.max(0, Math.round(x.par || 0)), avgCost: Math.max(0, Math.round(stockAvg(x) || 0)), supplier: x.supplier || null, active: x.active !== false };
  }
  // A stock change made on this device -> server shape (null = not sent: sales and bar pours are the server's job).
  function invMoveOut(m) {
    if (!m || !INV_MOVE_KINDS[m.kind] || !INV_ID.test(m.id || '') || !INV_ID.test(m.itemId || '')) return null;
    if (m.why === 'sold' || m.orderId) return null;
    var o = { id: m.id, itemId: m.itemId, kind: m.kind, reason: m.reason || '', at: m.at, why: m.why || null };
    if (m.kind === 'count') o.countedMilli = Math.max(0, Math.round(m.after || 0));
    else o.deltaMilli = Math.round(m.delta || 0);
    if (m.kind === 'in' && m.valuePaise > 0) o.valuePaise = Math.round(m.valuePaise);
    if (o.deltaMilli === 0 && m.kind !== 'count') return null;
    return o;
  }
  // Bar dishes: size in ml -> amount of the linked bottle stock in thousandths of its unit (same maths as before).
  function invBarRecipes() {
    var out = [];
    (S.items || []).forEach(function (it) {
      if (!it || !it.stockId || !INV_ID.test(it.id || '') || !(typeof itemIsLiquor === 'function' && itemIsLiquor(it))) return;
      var x = (S.stock || []).filter(function (y) { return y.id === it.stockId; })[0]; if (!x) return;
      var sizes = (it.variants && it.variants.length) ? it.variants.map(function (v) { return v.name; }) : [''];
      sizes.forEach(function (v) {
        var ml = mlOfName(v) || it.ml || 0; if (!(ml > 0)) return;
        var milli = x.unit === 'litre' ? Math.round(ml) : x.unit === 'ml' ? Math.round(ml * 1000) : 0; if (!milli) return;
        out.push({ dishId: it.id, variant: v, dishName: it.name, lines: [{ itemId: x.id, qtyMilli: milli }] });
      });
    });
    return out;
  }
  // First time only: copy the stock list up, opening amounts, bar recipes. Owner or manager, signed in.
  function invStart() {
    if (invOn() || INV.busy || INV.missing || !invCompany() || !can('menu') || !S.settings) return Promise.resolve(false);
    INV.busy = true;
    var items = (S.stock || []).filter(function (x) { return INV_ID.test(x.id || ''); });
    var at = nowIso();
    var opening = items.filter(function (x) { return x.qty > 0; }).map(function (x) {
      return { id: 'open-' + x.id.slice(0, 58), itemId: x.id, kind: 'opening', deltaMilli: Math.round(x.qty), valuePaise: Math.round(stockValue(x)), reason: 'Opening stock (moved to the central stock)' };
    });
    var chunks = function (a, n) { var r = []; for (var i = 0; i < a.length; i += n) r.push(a.slice(i, i + n)); return r; };
    // First make sure the server has the update (an empty stock list would otherwise send nothing and switch on blind).
    var p = invRpc('inv_levels', { p_company: invCompany() });
    chunks(items.map(invItemOut), 200).forEach(function (c) { p = p.then(function () { return invRpc('inv_items_save', { p_company: invCompany(), p_items: c }); }); });
    chunks(opening, 200).forEach(function (c) { p = p.then(function () { return invRpc('inv_moves_push', { p_company: invCompany(), p_moves: c }); }); });
    invBarRecipes().forEach(function (r) { p = p.then(function () { return invRpc('inv_recipe_set', { p_company: invCompany(), p_dish: r.dishId, p_variant: r.variant, p_lines: r.lines, p_dish_name: r.dishName }); }); });
    return p.then(function () {
      S.settings.invCloud = { on: true, since: at, by: UI.user ? UI.user.name : '' };
      persist([kvOp('settings'), auditOp('Central stock switched on', items.length + ' stock item' + (items.length === 1 ? '' : 's') + ' copied to the server')]);
      INV.busy = false; INV.err = null;
      toast('Stock is now kept centrally. All devices see the same numbers.');
      return invSync();
    }).catch(function (e) {
      INV.busy = false;
      if (invMissing(e)) INV.missing = true; else INV.err = invWord(e);
      return false;
    });
  }
  // Find what to send: stock changes made here after the switch, settled bills, voided bills.
  function invCollect() {
    var q = invQueue(), since = (invCfg() || {}).since || '';
    (S.stockMoves || []).forEach(function (m) {
      if (!m || !m.at || m.at < since || q.done['m:' + m.id] || q.moves[m.id]) return;
      var o = invMoveOut(m); if (o) q.moves[m.id] = o;
    });
    (S.stock || []).forEach(function (x) { if (!INV_ID.test(x.id || '')) return; var h = JSON.stringify(invItemOut(x)); if (q.done['i:' + x.id] !== h) q.items = (q.items || {}), q.items[x.id] = invItemOut(x); });
    var cutoff = new Date(Date.now() - 3 * 86400000).toISOString();
    (S.orders || []).forEach(function (o) {
      if (!o || !INV_ID.test(o.id || '') || (o.billedAt || '') < since || (o.billedAt || '') < cutoff) return;
      if (o.status === 'paid' && !q.done['s:' + o.id] && !q.bills[o.id]) {
        var lines = liveLines(o).filter(function (l) { return INV_ID.test(l.itemId || '') && Number(l.qty) > 0; })
          .map(function (l) { return { dishId: l.itemId, variant: l.variant || '', qty: Math.round(Number(l.qty) * 1000) / 1000 }; });
        q.bills[o.id] = { act: 'sell', no: o.invoiceNo || '', lines: lines };
      }
      if (o.status === 'void' && q.done['s:' + o.id] && !q.done['u:' + o.id] && !(q.bills[o.id] && q.bills[o.id].act === 'unsell')) q.bills[o.id] = { act: 'unsell', reason: o.voidReason || 'Bill voided' };
    });
    invQueueSave(q);
    return q;
  }
  function invSync() {
    if (!invOn() || INV.syncing) return Promise.resolve(false);
    INV.syncing = true;
    var q = invCollect(), co = invCompany(), p = Promise.resolve();
    var itemIds = Object.keys(q.items || {});
    if (itemIds.length && can('menu')) p = p.then(function () {
      return invRpc('inv_items_save', { p_company: co, p_items: itemIds.map(function (k) { return q.items[k]; }) }).then(function () {
        itemIds.forEach(function (k) { q.done['i:' + k] = JSON.stringify(q.items[k]); delete q.items[k]; }); invQueueSave(q);
      });
    });
    var moveIds = Object.keys(q.moves).slice(0, 200);
    if (moveIds.length) p = p.then(function () {
      return invRpc('inv_moves_push', { p_company: co, p_moves: moveIds.map(function (k) { return q.moves[k]; }) }).then(function () {
        moveIds.forEach(function (k) { q.done['m:' + k] = 1; delete q.moves[k]; }); invQueueSave(q);
      });
    });
    Object.keys(q.bills).slice(0, 40).forEach(function (id) {
      var b = q.bills[id];
      p = p.then(function () {
        var call = b.act === 'sell' ? invRpc('inv_sell', { p_company: co, p_bill: id, p_bill_no: b.no, p_lines: b.lines })
          : invRpc('inv_unsell', { p_company: co, p_bill: id, p_reason: b.reason });
        return call.then(function (r) {
          if (b.act === 'sell') { q.done['s:' + id] = 1; (r && r.noRecipe || []).forEach(function (d) { INV.noRecipe[d] = 1; }); }
          else q.done['u:' + id] = 1;
          delete q.bills[id]; invQueueSave(q);
        });
      });
    });
    return p.then(function () { INV.err = null; return invPull(); })
      .catch(function (e) { if (invMissing(e)) INV.missing = true; INV.err = invWord(e); })
      .then(function () { INV.syncing = false; return true; });
  }
  // Server numbers onto the stock list (shown only; the server is the record). Changes still waiting here are added.
  function invPull() {
    return invRpc('inv_levels', { p_company: invCompany() }).then(function (d) {
      INV.levels = d; INV.lastPull = Date.now();
      var q = invQueue(), pend = {};
      Object.keys(q.moves).forEach(function (k) { var m = q.moves[k]; if (m.kind !== 'count') pend[m.itemId] = (pend[m.itemId] || 0) + (m.deltaMilli || 0); });
      ((d && d.items) || []).forEach(function (r) {
        var x = (S.stock || []).filter(function (y) { return y.id === r.id; })[0]; if (!x) return;
        x.qty = Number(r.qtyMilli) + (pend[r.id] || 0);
        if (r.avgCost > 0) x.avgCost = Number(r.avgCost);
      });
      if (UI.screen === 'stock' && !UI.sheet) render();
      return d;
    });
  }
  // Bar pours no longer come off on this device once the server takes recipes off (no double count).
  var invLiquorOpsBase = liquorStockOps;
  liquorStockOps = function (o) { return invOn() ? [] : invLiquorOpsBase(o); };

  // ---------- Recipe editor (Menu > Edit dish > Recipe) ----------
  function invRecipesLoad(force) {
    if (!invOn()) return Promise.resolve([]);
    if (INV.recipes && !force) return Promise.resolve(INV.recipes);
    return invRpc('inv_recipes_get', { p_company: invCompany() }).then(function (r) { INV.recipes = Array.isArray(r) ? r : []; return INV.recipes; });
  }
  function invRecipeOf(dishId, variant) { return (INV.recipes || []).filter(function (r) { return r.dishId === dishId && r.variant === (variant || ''); }); }
  function invHasRecipe(dishId) { return (INV.recipes || []).some(function (r) { return r.dishId === dishId; }); }
  var invItemEditBase = SHEETS.itemEdit;
  SHEETS.itemEdit = function (a, st) {
    var r = invItemEditBase(a, st);
    if (!r || !r.body || !a.itemId || !invOn() || !can('menu')) return r;
    var n = INV.recipes ? INV.recipes.filter(function (x) { return x.dishId === a.itemId; }).length : null;
    var row = '<div class="field inv-rfield"><span class="flabel">Recipe</span><button type="button" class="btn btn-soft inv-rbtn" data-act="invRecipe" data-arg="' + esc(a.itemId) + '">' +
      ic('box', 18, 2) + (n ? 'Recipe: ' + n + ' stock item' + (n === 1 ? '' : 's') : n === 0 ? 'Add a recipe' : 'Recipe') + '</button>' +
      '<span class="hint">Which stock items one serving uses. They come off stock when a bill is paid.</span></div>';
    var save = '<button class="btn btn-primary block" type="submit">Save dish</button>', k = r.body.indexOf(save);
    r.body = k > 0 ? r.body.slice(0, k) + row + r.body.slice(k) : r.body.replace('</form>', row + '</form>');
    return r;
  };
  ACT.invRecipe = function (el) {
    if (!need('menu', 'Only an owner or manager can change recipes.')) return;
    var it = itemById(el.dataset.arg); if (!it) return;
    invRecipesLoad(true).then(function () {
      var sizes = [''].concat((it.variants || []).map(function (v) { return v.name; }));
      var drafts = {};
      sizes.forEach(function (v) { drafts[v] = invRecipeOf(it.id, v).map(function (x) { return { itemId: x.itemId, qty: qtyText(x.qtyMilli) }; }); });
      openSheet('invRecipe', { dishId: it.id, size: '', sizes: sizes, drafts: drafts });
    }).catch(function (e) { toast(invWord(e)); });
  };
  SHEETS.invRecipe = function (a) {
    var it = itemById(a.dishId); if (!it) return { title: 'Recipe', body: '' };
    var stock = (S.stock || []).filter(function (x) { return x.active !== false; }).slice().sort(function (p, q) { return p.name.localeCompare(q.name); });
    var rows = a.drafts[a.size] || [];
    var tabs = a.sizes.length > 1 ? '<div class="chips" role="group" aria-label="Size">' + a.sizes.map(function (v) {
      return '<button type="button" class="chip" data-act="invRecipeSize" data-arg="' + esc(v) + '" aria-pressed="' + (v === a.size) + '">' + (v ? esc(v) : 'Every size') + '</button>'; }).join('') + '</div>' +
      '<p class="hint">' + (a.size ? 'Only for ' + esc(a.size) + '. Leave it empty to use the “Every size” recipe.' : 'Used for every size that has no recipe of its own.') + '</p>' : '';
    var body = tabs + (stock.length ? '' : '<p class="empty">Add stock items first (Stock → Add item).</p>') +
      '<div class="inv-rows">' + rows.map(function (r, i) {
        var x = (S.stock || []).filter(function (y) { return y.id === r.itemId; })[0];
        return '<div class="inv-row"><select class="input" data-ch="invRecipeItem" data-arg="' + i + '" aria-label="Stock item ' + (i + 1) + '">' +
          '<option value="">Pick a stock item</option>' + stock.map(function (s) { return '<option value="' + esc(s.id) + '"' + (s.id === r.itemId ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>' +
          '<span class="inv-amt"><input class="input" inputmode="decimal" data-ch="invRecipeQty" data-arg="' + i + '" value="' + esc(r.qty || '') + '" placeholder="0.2" aria-label="Amount for one serving"><span class="inv-unit">' + esc(x ? x.unit : '') + '</span></span>' +
          '<button type="button" class="zs-ib danger" data-act="invRecipeDel" data-arg="' + i + '" aria-label="Remove line ' + (i + 1) + '">' + ic('trash', 18, 2) + '</button></div>';
      }).join('') + '</div>' +
      (stock.length ? '<button type="button" class="btn btn-soft block" data-act="invRecipeAdd">' + ic('plus', 18, 2) + 'Add a stock item</button>' : '') +
      '<p class="hint">Amount for ONE serving, in the stock item’s unit. Example: rice in kg → 0.2 for 200 g.</p>';
    return { cls: 'lx', title: '<span class="lx-eyebrow">Recipe</span>' + esc(it.name), body: '<form class="form" data-submit="invRecipe" novalidate>' + body +
      '<div class="sheet-foot"><span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save recipe</button></div></form>' };
  };
  function invRecipeRows() { var a = UI.sheet.args; a.drafts[a.size] = a.drafts[a.size] || []; return a.drafts[a.size]; }
  ACT.invRecipeSize = function (el) { UI.sheet.args.size = el.dataset.arg; renderSheet(); };
  ACT.invRecipeAdd = function () { invRecipeRows().push({ itemId: '', qty: '' }); renderSheet(); };
  ACT.invRecipeDel = function (el) { invRecipeRows().splice(+el.dataset.arg, 1); renderSheet(); };
  CH.invRecipeItem = function (el) { var r = invRecipeRows()[+el.dataset.arg]; if (r) { r.itemId = el.value; renderSheet(); } };
  CH.invRecipeQty = function (el) { var r = invRecipeRows()[+el.dataset.arg]; if (r) r.qty = el.value; };
  SUB.invRecipe = function () {
    var a = UI.sheet.args, it = itemById(a.dishId);
    var lines = [], seen = {}, bad = null;
    (a.drafts[a.size] || []).forEach(function (r) {
      if (!r.itemId && !String(r.qty || '').trim()) return;
      if (!r.itemId) { bad = 'Pick a stock item on every line, or remove the empty line.'; return; }
      var q = parseQty(r.qty); if (q == null || q <= 0) { bad = 'Type the amount for one serving, like 0.2 or 1.'; return; }
      if (seen[r.itemId]) { bad = 'Each stock item only once. Add the amounts together.'; return; }
      seen[r.itemId] = 1; lines.push({ itemId: r.itemId, qtyMilli: q });
    });
    if (bad) return sheetErr(bad);
    var btn = document.querySelector('[data-submit=invRecipe] button[type=submit]'); if (btn) btn.disabled = true;
    invRpc('inv_recipe_set', { p_company: invCompany(), p_dish: a.dishId, p_variant: a.size, p_lines: lines, p_dish_name: it ? it.name : '' }).then(function () {
      return invRecipesLoad(true);
    }).then(function () {
      delete INV.noRecipe[a.dishId];
      closeSheet(true); render();
      toast(lines.length ? 'Recipe saved for ' + (it ? it.name : 'the dish') + (a.size ? ' (' + a.size + ')' : '') + '.' : 'Recipe cleared.');
    }).catch(function (e) { if (btn) btn.disabled = false; sheetErr(invWord(e)); });
  };

  // ---------- Stock screen: central stock strip, report with cost per dish and days left ----------
  var invStockBase = SCREENS.stock;
  SCREENS.stock = function () {
    var h = invStockBase.apply(this, arguments);
    var strip;
    if (invOn()) {
      var q = invQueue(), wait = Object.keys(q.moves).length + Object.keys(q.bills).length;
      strip = '<div class="inv-strip' + (INV.err ? ' warn' : '') + '" role="status">' + ic(INV.err ? 'alert' : 'check', 18, 2.2) +
        '<span>' + (INV.err ? esc(INV.err) : wait ? wait + ' change' + (wait === 1 ? '' : 's') + ' waiting to be sent' : 'Central stock: every device sees the same numbers') + '</span>' +
        '<button class="btn btn-soft" data-act="invReport">Recipes and costs</button></div>';
    } else if (INV.missing || !invCompany()) strip = '';
    else strip = can('menu') ? '<div class="inv-strip" role="status">' + ic('box', 18, 2) + '<span>' + (INV.err ? esc(INV.err) : 'Keep stock on the server so every device sees the same numbers and recipes come off stock by themselves.') +
      '</span><button class="btn btn-primary" data-act="invStart">Switch on</button></div>' : '';
    var t = h.indexOf('<div class="topbar"'), k = t >= 0 ? h.indexOf('</div>', t) : -1;   // right under the title bar
    return strip && k > 0 ? h.slice(0, k + 6) + strip + h.slice(k + 6) : h;
  };
  ACT.invStart = function (el) { el.disabled = true; invStart().then(function () { render(); }); };
  ACT.invReport = function () {
    openSheet('invReport', { days: 7, data: null, err: null });
    invRecipesLoad(true).catch(function () {});
    var to = todayKey(), from = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
    invRpc('inv_report', { p_company: invCompany(), p_from: from, p_to: to }).then(function (d) { if (UI.sheet && UI.sheet.name === 'invReport') { UI.sheet.args.data = d; renderSheet(); } })
      .catch(function (e) { if (UI.sheet && UI.sheet.name === 'invReport') { UI.sheet.args.err = invWord(e); renderSheet(); } });
  };
  SHEETS.invReport = function (a) {
    var d = a.data;
    if (a.err) return { title: 'Recipes and costs', body: '<p class="err" role="alert">' + esc(a.err) + '</p>' };
    if (!d) return { title: 'Recipes and costs', body: '<p class="empty">Loading…</p>' };
    var dishName = function (id, v) { var it = itemById(id); return (it ? it.name : 'A removed dish') + (v ? ' (' + v + ')' : ''); };
    var costs = (d.dishCost || []).map(function (c) { var it = itemById(c.dishId), price = it ? (c.variant ? ((it.variants || []).filter(function (v) { return v.name === c.variant; })[0] || {}).pricePaise : it.pricePaise) : 0;
      return '<div class="zs-row"><span class="zs-tx"><span class="zs-t">' + esc(dishName(c.dishId, c.variant)) + '</span>' + (price ? '<span class="zs-s">Sells for ' + money(price) + ' · food cost ' + Math.round(c.costPaise * 100 / price) + '%</span>' : '') + '</span><span class="tnum">' + money(c.costPaise) + '</span></div>'; }).join('');
    var short = (d.items || []).filter(function (x) { return x.daysLeft != null && x.daysLeft <= 3; }).sort(function (p, q) { return p.daysLeft - q.daysLeft; })
      .map(function (x) { return '<div class="zs-row"><span class="zs-tx"><span class="zs-t">' + esc(x.name) + '</span><span class="zs-s">' + qtyText(x.qtyMilli) + ' ' + esc(x.unit) + ' left</span></span><span class="tnum">' + (x.daysLeft < 1 ? 'Less than a day' : x.daysLeft + ' days') + '</span></div>'; }).join('');
    var waste = (d.items || []).filter(function (x) { return x.wasteMilli > 0; }).map(function (x) { return '<div class="zs-row"><span class="zs-tx"><span class="zs-t">' + esc(x.name) + '</span><span class="zs-s">' + qtyText(x.wasteMilli) + ' ' + esc(x.unit) + '</span></span><span class="tnum">' + money(x.wastePaise) + '</span></div>'; }).join('');
    var sold = {}; (S.orders || []).forEach(function (o) { if (o.status === 'paid' && (o.billedAt || '') >= ((invCfg() || {}).since || '')) liveLines(o).forEach(function (l) { if (INV_ID.test(l.itemId || '')) sold[l.itemId] = 1; }); });
    var need = Object.keys(sold).concat(Object.keys(INV.noRecipe)).filter(function (id, i, arr) { return arr.indexOf(id) === i && itemById(id) && !invHasRecipe(id); });
    var needRows = need.map(function (id) { var it = itemById(id); return '<div class="zs-row"><span class="zs-tx"><span class="zs-t">' + esc(it.name) + '</span></span><button class="btn btn-soft" data-act="invRecipe" data-arg="' + esc(id) + '">Add recipe</button></div>'; }).join('');
    var sec = function (t, rows, none) { return '<h3 class="inv-h">' + t + '</h3><div class="zs">' + (rows || '<p class="t2">' + none + '</p>') + '</div>'; };
    return { cls: 'lx', title: '<span class="lx-eyebrow">Stock · last 7 days</span>Recipes and costs', body:
      sec('Running out soon', short, 'Nothing is expected to run out in the next 3 days.') +
      sec('Sold without a recipe', needRows, 'Every dish sold has a recipe.') +
      sec('Cost of one serving', costs, 'Add recipes to see what each dish costs to make.') +
      sec('Waste', waste, 'No waste recorded in the last 7 days.') };
  };

  window.__kiroInv = { state: INV, start: invStart, sync: invSync, collect: invCollect, queue: invQueue, on: invOn };
  setInterval(function () { if (S.settings && !document.hidden && invOn()) invSync(); }, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && invOn()) invSync(); });
