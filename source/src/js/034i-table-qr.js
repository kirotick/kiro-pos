  // ---------- Table QR ordering (owner request 25 Dec 2026; server: kiro-database 0020 + Edge Function "table") ----------
  // Each table gets its own QR. A customer scans it, sees the menu this shop PUBLISHED, and orders on their phone.
  //   Staff mode : the order waits here; a captain or cashier taps Accept, the dishes join the table's bill and the KOT goes.
  //   Pay first  : the customer pays online on the shop's own gateway; only after the KIRO server has checked the payment
  //                with the gateway does the order reach this inbox as "paid". It becomes its own paid bill and the KOT
  //                goes straight to the kitchen (direct KOT). The phone never decides that an order is paid.
  // Prices: the server prices every line from the published menu with the same bill engine as this app, so the guest's
  // lines are used as they are. Weight items, liquor and packs need a cashier, so they are not published.
  var TQR_PAGE = 'https://www.kirobill.com/t/#t=';
  function tqr() { var t = S.settings.tableQr; return t && typeof t === 'object' ? t : { on: false, mode: 'staff', version: 0, tables: [], publishedAt: null }; }
  function tqrCompany() {
    var c = typeof olpCfg === 'function' ? olpCfg() : null; if (c && c.companyId) return c.companyId;
    var l = typeof kiroLink === 'function' ? kiroLink() : null; return (l && l.companyId) || null;
  }
  function tqrLive() { var t = tqr(); return !!(t.on && t.version > 0 && tqrCompany()); }
  function tqrErr(e) {
    var m = String((e && e.message) || e || '');
    if (e && e.name === 'TypeError') return 'No internet. Table QR needs the internet.';
    return m.replace(/^(not_allowed|invalid_input|plan_ended)\s*:?\s*/, '') || 'Something went wrong. Try again.';
  }
  function tqrRpc(name, args) {
    return payClient().then(function (c) { return c.rpc(name, args); }).then(function (r) {
      if (r.error) throw new Error(r.error.message === 'not_allowed' ? 'This login cannot do that here.' : r.error.message);
      return r.data;
    }).catch(function (e) { throw new Error(tqrErr(e)); });
  }
  window.__kiroTqrRpc = function (fn) { tqrRpc = fn; };  // tests: a stand-in server

  // What customers may order: active, sold per piece, not liquor, not a pack. Out of stock shows as sold out.
  function tqrPublishable(it) { return it.active !== false && it.soldBy !== 'weight' && !itemIsLiquor(it) && !(Array.isArray(it.pack) && it.pack.length); }
  function tqrMenu() {
    var t = S.settings.tax, used = {};
    var items = S.items.filter(tqrPublishable).map(function (it) {
      var rate = taxRate(it.taxRateId) || { id: '', name: '', components: [] };
      used[it.categoryId] = true;
      return { id: it.id, catId: it.categoryId || '', name: String(it.name).slice(0, 80), pricePaise: it.pricePaise, foodType: it.foodType || '',
        taxRateId: rate.id, taxRateName: rate.name, tax: (rate.components || []).map(function (c) { return { code: c.code, bp: c.bp }; }),
        variants: (it.variants || []).map(function (v) { return { name: String(v.name).slice(0, 40), pricePaise: v.pricePaise }; }), soldOut: it.inStock === false };
    });
    var cats = S.categories.filter(function (c) { return used[c.id]; }).sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); }).map(function (c) { return { id: c.id, name: c.name }; });
    return { cats: cats, items: items, ctx: { regime: t.regime, pricesIncludeTax: !!t.pricesIncludeTax, roundToRupee: !!t.roundToRupee, largeBillBp: t.largeBillBp || 0, largeBillAbovePaise: t.largeBillAbovePaise || 0 } };
  }
  function tqrTables() {
    return S.tables.map(function (t) { var a = S.areas.filter(function (x) { return x.id === t.areaId; })[0]; return { tableId: t.id, name: t.name, area: a ? a.name : '' }; });
  }
  function tqrSave(list, extra) {
    var t = tqr();
    S.settings.tableQr = { on: !!list.enabled, mode: list.mode === 'pay_first' ? 'pay_first' : 'staff', version: list.version || 0, publishedAt: extra && extra.published ? nowIso() : t.publishedAt,
      tables: (list.tables || []).map(function (x) { return { tableId: x.tableId, name: x.name, area: x.area || '', token: x.token }; }) };
    persist([kvOp('settings')].concat(extra && extra.audit ? [auditOp(extra.audit, extra.detail || '')] : []));
  }
  function tqrLink(token) { return TQR_PAGE + token; }

  // ----- Settings → Kitchen and menu → Table QR ordering -----
  SCREEN_PERM.tableQr = 'settings';
  SCREENS.tableQr = function () {
    setTop('surface');
    var t = tqr(), st = UI.tqrSt || {}, comp = tqrCompany();
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Table QR ordering</h1></div>';
    if (!comp) {
      return '<div class="screen">' + head + '<div class="card"><p class="t1" style="margin:0">Link this phone to KIRO first</p><p class="t2" style="margin:0">Table QR needs your shop online. Scan your KIRO QR on this phone, then come back here.</p></div></div>';
    }
    var payOk = typeof olpOn === 'function' && olpOn(), skipped = S.items.filter(function (it) { return it.active !== false && !tqrPublishable(it); }).length;
    var mode = st.mode || t.mode, on = st.on != null ? st.on : t.on;
    var radio = function (v, title, sub, dis) {
      return '<label class="switchrow' + (dis ? ' dim' : '') + '"><input type="radio" name="tqr-mode" value="' + v + '"' + (mode === v ? ' checked' : '') + (dis ? ' disabled' : '') + '><span class="grow"><span class="t1">' + title + '</span><span class="t2">' + sub + '</span></span></label>';
    };
    var form = '<form class="card form" data-submit="tqrPublish" novalidate>' +
      '<label class="switchrow"><span class="grow"><span class="t1">Take orders by table QR</span><span class="t2">Customers scan the QR on their table and order on their own phone.</span></span><input type="checkbox" class="switch" id="tqr-on"' + (on ? ' checked' : '') + '></label>' +
      radio('staff', 'Staff accepts each order', 'The order waits on this device. Tap Accept, and the KOT goes to the kitchen. The customer pays at the end as usual.', false) +
      radio('pay_first', 'Customer pays first, KOT goes straight to the kitchen', payOk ? 'The customer pays online to your own ' + esc(gwName()) + ' account. Once the payment is confirmed, the KOT goes with no staff step.' : 'Connect online payments first: Settings → Business → Online payments.', !payOk) +
      '<span class="err" id="tqr-err" role="alert">' + esc(st.err || '') + '</span>' +
      '<button class="btn btn-primary block" type="submit"' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? 'Publishing…' : 'Publish menu and tables') + '</button>' +
      '<p class="t2" style="margin:0">' + (t.version ? 'Published ' + (t.publishedAt ? fmtDate(t.publishedAt) + ' ' + fmtTime(t.publishedAt) : '') + ' (version ' + t.version + '). Publish again after you change prices, dishes or tables.' : 'Not published yet. Customers see only what you publish.') + '</p>' +
      (skipped ? '<p class="t2" style="margin:0">' + skipped + ' dish' + (skipped === 1 ? ' is' : 'es are') + ' not shown to customers: items sold by weight, liquor and packs need the cashier.</p>' : '') +
      '</form>';
    var rows = (t.tables || []).map(function (x) {
      // The saved QR design (QR designs), one card per table (owner 2 Jan 2027).
      return '<div class="card tqr-row"><div class="tqr-qr tqr-card">' + (typeof qsTableCard === 'function' ? qsTableCard(x) : qrSvg(tqrLink(x.token), 96).replace('aria-label="UPI QR code"', 'aria-label="QR code for table ' + esc(x.name) + '"')) + '</div>' +
        '<div class="grow"><span class="t1">Table ' + esc(x.name) + '</span><span class="t2">' + esc(x.area || '') + '</span>' +
        '<span class="t2">Your saved design · <button type="button" class="link" data-act="qrStudio">Change</button></span>' +
        '<div class="row" style="gap:8px;margin-top:8px"><button class="btn btn-soft btn-sm" data-act="tqrPrint" data-arg="' + esc(x.tableId) + '">' + ic('printer', 18) + 'Print</button>' +
        '<button class="btn btn-soft btn-sm" data-act="tqrRotate" data-arg="' + esc(x.tableId) + '">New QR</button></div></div></div>';
    }).join('');
    var list = t.tables && t.tables.length ? '<div class="row" style="justify-content:space-between;align-items:center;margin:16px 2px 8px"><h2 class="t1" style="margin:0">Table QR codes</h2><span class="row" style="gap:8px"><button class="btn btn-primary btn-sm" data-act="qrStudio">' + ic('grid', 18) + 'Design and print</button><button class="btn btn-soft btn-sm" data-act="tqrPrint" data-arg="">' + ic('printer', 18) + 'Print all</button></span></div>' + rows : '';
    return '<div class="screen">' + head + form + list + '</div>';
  };
  ACT.tqrOpen = function () { if (!need('settings', 'Ask the owner or a manager.')) return; UI.tqrSt = null; go('tableQr'); };
  SUB.tqrPublish = function (form) {
    if (!need('settings', 'Ask the owner or a manager.')) return;
    var on = form.querySelector('#tqr-on').checked, m = form.querySelector('input[name=tqr-mode]:checked');
    var mode = m ? m.value : 'staff', comp = tqrCompany();
    if (!S.tables.length) { UI.tqrSt = { on: on, mode: mode, err: 'Add your tables first: Settings → Tables and areas.' }; render(); return; }
    var menu = tqrMenu();
    if (on && !menu.items.length) { UI.tqrSt = { on: on, mode: mode, err: 'No dishes can be shown to customers yet. Add dishes sold per piece.' }; render(); return; }
    UI.tqrSt = { on: on, mode: mode, busy: true }; render();
    tqrRpc('qr_publish', { p_company: comp, p_enabled: on, p_mode: mode, p_menu: menu, p_tables: tqrTables() }).then(function (list) {
      tqrSave(list, { published: true, audit: 'Table QR menu published', detail: (on ? 'On, ' : 'Off, ') + (mode === 'pay_first' ? 'pay first' : 'staff accepts') + ', ' + menu.items.length + ' dishes, ' + (list.tables || []).length + ' tables, version ' + list.version });
      UI.tqrSt = null; render(); toast(on ? 'Published. Print the table QRs and put one on each table.' : 'Saved. Customers can’t order by QR now.');
      tqrPoll();
    }).catch(function (e) { UI.tqrSt = { on: on, mode: mode, err: e.message }; render(); });
  };
  ACT.tqrRotate = function (el) {
    var id = el.dataset.arg, x = (tqr().tables || []).filter(function (r) { return r.tableId === id; })[0];
    if (!x) return;
    askPin('New QR for table ' + x.name).then(function (ok) {
      if (!ok) return;
      tqrRpc('qr_rotate', { p_company: tqrCompany(), p_table_id: id }).then(function (list) {
        tqrSave(list, { audit: 'Table QR replaced', detail: 'Table ' + x.name + ': the old printed QR stopped working' });
        render(); toast('New QR made for table ' + x.name + '. The old one no longer works. Print the new one.');
      }).catch(function (e) { toast(e.message); });
    });
  };
  ACT.tqrPrint = function (el) {
    var id = el.dataset.arg, shop = esc((S.settings.shop && S.settings.shop.name) || '');
    var list = (tqr().tables || []).filter(function (r) { return !id || r.tableId === id; });
    if (!list.length) return;
    var html = list.map(function (x) {
      return '<div class="r-center" style="page-break-after:always;padding:8px 0"><div class="r-bold" style="font-size:20px">' + shop + '</div>' +
        '<div class="r-bold" style="font-size:28px;margin:6px 0">Table ' + esc(x.name) + '</div>' +
        '<div class="r-qrimg">' + qrSvg(tqrLink(x.token), 200).replace('aria-label="UPI QR code"', 'aria-label="Table QR code"') + '</div>' +
        '<div class="r-bold">Scan to see the menu and order</div><div class="r-small">Open your phone camera and point it at the code.</div></div>';
    }).join('');
    printHtml(html, 'report');
  };

  // ----- The inbox: orders from customers' phones -----
  UI.tqrInbox = UI.tqrInbox || [];
  var tqrSeen = {}, tqrBusy = {}, tqrPolling = false;
  function tqrAlarm(text) {
    try { var ctx = kdAudioCtx(); if (ctx) { var t0 = ctx.currentTime + 0.02; kdBellStrike(ctx, t0); kdBellStrike(ctx, t0 + 0.45); } } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
    toast(text, { label: 'Open', fn: function () { go('tqrInbox'); } });
  }
  function tqrLines(g) {
    return (g.lines || []).map(function (l) {
      return { id: uid(), itemId: l.itemId, name: l.name, variant: l.variant || '', foodType: l.foodType || '', unitPricePaise: l.unitPricePaise, unit: 'pc', addons: [],
        qty: l.qty, taxRateId: l.taxRateId || '', taxRateName: l.taxRateName || '', taxComponents: (l.taxComponents || []).map(function (c) { return { code: c.code, bp: c.bp }; }),
        note: l.note || '', kotNo: null, addedAt: nowIso(), qr: true };
    });
  }
  // Puts an order taken from the server onto this device and sends the KOT. Paid orders become their own paid bill.
  function tqrLand(g) {
    var tb = tableById(g.tableId);
    if (!tb) throw new Error('Table ' + g.tableName + ' is not on this device any more. Publish the tables again.');
    var paid = g.status === 'paid', o = paid ? null : tableOrder(tb.id);
    if (o && o.status !== 'open') o = null;   // a printed bill keeps its number: new dishes start a new bill on the table
    if (!o) { o = newOrder('dine_in', tb.id); o.caption = 'QR order'; }
    o.qrOrderId = o.qrOrderId || g.id;
    o.lines = o.lines.concat(tqrLines(g));
    if (g.note) o.note = (o.note ? o.note + ' | ' : '') + String(g.note).slice(0, 200);
    var k = kitchenOn() ? sendKot(o) : null;
    ensureToken(o);
    saveOrder(o, [kvOp('counters'), auditOp(paid ? 'Paid QR order sent to the kitchen' : 'QR order accepted', 'Table ' + tb.name + ', ' + money(g.totalPaise) + (k ? ', KOT ' + k.no : ''), o)]);
    if (!paid) return Promise.resolve({ o: o, k: k });
    var p = g.payment || {}, bill = billOf(o);
    if (bill.total !== g.totalPaise) {
      // Should not happen (same engine, same published prices). If tax settings changed after publishing, the paid amount
      // still goes on the bill, and the difference stays for the cashier to settle.
      persist([auditOp('QR order total differs from the bill', 'Paid ' + money(g.totalPaise) + ', bill ' + money(bill.total) + '. Publish the menu again.', o)]);
      toast('This QR order’s bill is ' + money(bill.total) + ' but the customer paid ' + money(g.totalPaise) + '. Publish the menu again.');
    }
    return recordPayment(o, 'upi', Math.min(g.totalPaise, bill.total), { system: true, gateway: p.provider || 'razorpay', gatewayId: p.gatewayId || ('qr-' + g.id), gwMethod: p.method || '', gwMode: p.mode || '' })
      .then(function () { return { o: o, k: k }; }, function (e) {
        // The dishes are on the table and the KOT has gone; only the payment could not be added. Never lose it silently.
        persist([auditOp('Paid QR order: add the payment by hand', 'Table ' + tb.name + ', ' + money(g.totalPaise) + ' paid online (' + (p.gatewayId || g.id) + '): ' + e.message, o)]);
        toast('Table ' + tb.name + ' paid ' + money(g.totalPaise) + ' online, but the payment could not be added: ' + e.message + ' Add it on the bill.');
        return { o: o, k: k, payError: e.message };
      });
  }
  window.__kiroTqrLand = tqrLand;  // tests
  function tqrTake(g) {
    if (tqrBusy[g.id]) return Promise.resolve(null);
    // Check first that the order can land here, so the server never hands over an order this device can't place.
    if (!tableById(g.tableId)) return Promise.reject(new Error('Table ' + g.tableName + ' is not on this device. Publish the tables again, then accept.'));
    tqrBusy[g.id] = true;
    return tqrRpc('qr_take', { p_id: g.id }).then(function (r) {
      if (!r || !r.ok) { UI.tqrInbox = UI.tqrInbox.filter(function (x) { return x.id !== g.id; }); return null; }   // another device took it
      return tqrLand(g).then(function (res) {
        UI.tqrInbox = UI.tqrInbox.filter(function (x) { return x.id !== g.id; });
        return res;
      });
    }).then(function (res) { delete tqrBusy[g.id]; return res; }, function (e) { delete tqrBusy[g.id]; throw e; });
  }
  function tqrPoll() {
    if (tqrPolling || !tqrLive() || !(can('kot') || can('collect'))) return Promise.resolve();
    tqrPolling = true;
    return tqrRpc('qr_inbox', { p_company: tqrCompany() }).then(function (list) {
      UI.tqrInbox = Array.isArray(list) ? list : [];
      UI.tqrErr = null;
      var fresh = UI.tqrInbox.filter(function (g) { return !tqrSeen[g.id]; });
      fresh.forEach(function (g) { tqrSeen[g.id] = true; });
      // Paid orders: the server confirmed the payment, so the KOT goes now, from whichever device takes it first.
      var chain = Promise.resolve();
      UI.tqrInbox.filter(function (g) { return g.status === 'paid'; }).forEach(function (g) {
        chain = chain.then(function () { return tqrTake(g); }).then(function (res) {
          if (res) toast('Table ' + g.tableName + ': paid ' + money(g.totalPaise) + ' by QR' + (res.k ? '. KOT ' + res.k.no + ' sent to the kitchen.' : '.'));
        }).catch(function (e) { UI.tqrErr = e.message; });
      });
      var waiting = fresh.filter(function (g) { return g.status === 'placed'; });
      if (waiting.length) tqrAlarm(waiting.length === 1 ? 'Table ' + waiting[0].tableName + ' ordered by QR: ' + money(waiting[0].totalPaise) : waiting.length + ' new QR orders');
      return chain;
    }).catch(function (e) { UI.tqrErr = e.message; }).then(function () {
      tqrPolling = false;
      if (UI.screen === 'tqrInbox' || UI.screen === 'more' || UI.screen === 'home') render();
    });
  }
  window.__kiroTqrPoll = tqrPoll;
  setInterval(function () { if (S.settings && !document.hidden && tqrLive()) tqrPoll(); }, 8000);

  SCREENS.tqrInbox = function () {
    setTop('surface');
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>QR orders</h1></div>';
    var list = (UI.tqrInbox || []).filter(function (g) { return g.status === 'placed'; });
    var err = UI.tqrErr ? '<p class="err" role="alert">' + esc(UI.tqrErr) + '</p>' : '';
    var cards = list.length ? list.map(function (g) {
      var lines = (g.lines || []).map(function (l) { return '<div class="zs-row"><span class="zs-tx"><span class="zs-t">' + l.qty + ' × ' + esc(l.name) + (l.variant ? ' (' + esc(l.variant) + ')' : '') + '</span>' + (l.note ? '<span class="t2">' + esc(l.note) + '</span>' : '') + '</span><span class="zs-r tnum">' + money(l.unitPricePaise * l.qty) + '</span></div>'; }).join('');
      return '<div class="card"><div class="row" style="justify-content:space-between"><span class="t1">Table ' + esc(g.tableName) + '</span><span class="t2">' + fmtTime(g.createdAt) + '</span></div>' +
        '<div class="zs">' + lines + '</div>' + (g.note ? '<p class="t2" style="margin:0">Note: ' + esc(g.note) + '</p>' : '') +
        '<div class="row" style="justify-content:space-between"><span class="t1">Total</span><span class="t1 tnum">' + money(g.totalPaise) + '</span></div>' +
        '<div class="row" style="gap:8px"><button class="btn btn-soft grow" data-act="tqrReject" data-arg="' + g.id + '">Reject</button>' +
        '<button class="btn btn-primary grow" data-act="tqrAccept" data-arg="' + g.id + '">' + (kitchenOn() ? 'Accept and send KOT' : 'Accept') + '</button></div></div>';
    }).join('') : '<p class="empty">No QR orders waiting. New ones ring a bell on this device.</p>';
    return '<div class="screen">' + head + err + cards + '<p class="t2" style="margin:8px 2px">Checks every 8 seconds while KIRO is open. Paid orders go to the kitchen by themselves.</p></div>';
  };
  function tqrFind(id) { return (UI.tqrInbox || []).filter(function (g) { return g.id === id; })[0]; }
  ACT.tqrAccept = function (el) {
    if (!can('kot') && !can('collect')) { toast('Ask a captain or cashier to accept QR orders.'); return; }
    var g = tqrFind(el.dataset.arg); if (!g) return;
    el.disabled = true;
    tqrTake(g).then(function (res) {
      render();
      toast(res ? 'Table ' + g.tableName + ' accepted' + (res.k ? ', KOT ' + res.k.no + ' sent to the kitchen.' : '.') : 'Another device already took this order.');
    }).catch(function (e) { el.disabled = false; toast(e.message); });
  };
  ACT.tqrReject = function (el) {
    var g = tqrFind(el.dataset.arg); if (!g) return;
    openSheet('reason', { title: 'Reject the order from table ' + g.tableName + '?', button: 'Reject order', danger: true, text: 'The customer sees this reason on their phone.',
      quick: ['A dish is finished for today', 'Kitchen is closed', 'Please order at the counter', 'Wrong table'],
      onDone: function (reason) {
        tqrRpc('qr_reject', { p_id: g.id, p_reason: reason }).then(function (r) {
          UI.tqrInbox = UI.tqrInbox.filter(function (x) { return x.id !== g.id; });
          persist([auditOp('QR order rejected', 'Table ' + g.tableName + ', ' + money(g.totalPaise) + ': ' + reason)]);
          render(); toast(r && r.ok === false ? 'This order was already handled.' : 'Order rejected. The customer has been told.');
        }).catch(function (e) { toast(e.message); });
      } });
  };

  // More → Kitchen and menu: "Table QR ordering"; and "QR orders" while it is on.
  var moreItemsTqr = moreItems;
  moreItems = function () {
    var items = moreItemsTqr.apply(this, arguments);
    var t = tqr();
    if (can('settings')) {
      var sub = t.on && t.version ? (t.mode === 'pay_first' ? 'On: customers pay first, KOT goes straight' : 'On: staff accepts each order') : 'Off';
      items.push({ group: 'shop', act: 'tqrOpen', arg: '', icon: 'qr', title: 'Table QR ordering', sub: sub,
        html: '<button class="li" data-act="tqrOpen" data-arg=""><span class="aic info" aria-hidden="true">' + ic('qr', 22) + '</span><span class="grow"><span class="t1">Table QR ordering</span><span class="t2">' + esc(sub) + '</span></span>' + ic('chevron', 20) + '</button>' });
    }
    if (tqrLive() && (can('kot') || can('collect'))) {
      var n = (UI.tqrInbox || []).filter(function (g) { return g.status === 'placed'; }).length;
      var s2 = n ? n + ' waiting' : 'None waiting';
      items.push({ group: 'shop', act: 'goto', arg: 'tqrInbox', icon: 'qr', title: 'QR orders', sub: s2,
        html: '<button class="li" data-act="goto" data-arg="tqrInbox"><span class="aic info" aria-hidden="true">' + ic('qr', 22) + '</span><span class="grow"><span class="t1">QR orders</span><span class="t2">' + esc(s2) + '</span></span>' + ic('chevron', 20) + '</button>' });
    }
    return items;
  };
