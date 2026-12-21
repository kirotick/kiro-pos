  // ---------- partner orders entered by hand (until Zomato, Swiggy and others connect to KIRO) ----------
  function partnerList() {
    return allChannels().filter(function (c) { return c[0] !== 'counter'; })
      .map(function (c) { return { id: c[0], name: c[0] === 'partner' ? 'Other partner' : c[1] }; });
  }
  function partnerName(id) { var p = partnerList().filter(function (x) { return x.id === id; })[0]; return p ? p.name : String(id || ''); }
  // Food delivery apps pay the GST on restaurant orders they take (GST section 9(5)); your own website does not.
  function partnerPaysGst(id) {
    var saved = S.settings.partners && S.settings.partners[id];
    if (saved && typeof saved.paysGst === 'boolean') return saved.paysGst;
    return id !== 'website';
  }
  function partnerMarkup(id) { var saved = S.settings.partners && S.settings.partners[id]; return saved && saved.markupPct ? saved.markupPct : 0; }
  function poLineTotal(l) { return l.qty * l.pricePaise; }
  function poTotal(po) { return po.lines.reduce(function (s, l) { return s + poLineTotal(l); }, 0); }
  function poPrice(menuPaise, markupPct) { return Math.round(menuPaise * (100 + (markupPct || 0)) / 100 / 100) * 100; }

  ACT.partnerNew = function (el) {
    if (!need('online', 'You cannot enter partner orders.')) return;
    var list = partnerList();
    var src = el && el.dataset.arg && list.some(function (p) { return p.id === el.dataset.arg; }) ? el.dataset.arg : (UI.poLast || list[0].id);
    UI.po = { source: src, orderId: '', customer: '', markup: String(partnerMarkup(src)), paysGst: partnerPaysGst(src), lines: [], q: '', partnerTotal: '', errs: {} };
    go('partnerOrder');
  };
  SCREENS.partnerOrder = function () {
    setTop('surface');
    var po = UI.po;
    if (!po) { UI.screen = 'online'; return SCREENS.online(); }
    var name = partnerName(po.source), e = po.errs || {};
    var chips = partnerList().map(function (p) {
      return '<button type="button" class="chip" data-act="poSource" data-arg="' + esc(p.id) + '" aria-pressed="' + (po.source === p.id) + '">' + esc(p.name) + '</button>';
    }).join('');
    var markup = Math.max(0, Math.min(100, Number(po.markup) || 0));
    var q = (po.q || '').trim().toLowerCase();
    var results = [];
    if (q) {
      S.items.forEach(function (it) {
        if (it.inStock === false) return;
        if (it.name.toLowerCase().indexOf(q) < 0 && String(it.code || '') !== q) return;
        var opts = it.variants && it.variants.length ? it.variants.map(function (v) { return { key: it.id + '|' + v.id, label: it.name + ' (' + v.name + ')', menu: v.pricePaise }; })
          : [{ key: it.id + '|', label: it.name + (it.soldBy === 'weight' ? ' (per kg)' : ''), menu: it.pricePaise }];
        results = results.concat(opts);
      });
    }
    var resultHtml = results.slice(0, 8).map(function (r) {
      return '<button type="button" class="li" data-act="poAdd" data-arg="' + esc(r.key) + '"><span class="grow"><span class="t1">' + esc(r.label) + '</span>' +
        '<span class="t2">Menu ' + money(r.menu) + (markup ? ' · on ' + esc(name) + ' ' + money(poPrice(r.menu, markup)) : '') + '</span></span>' + ic('plus', 20, 2) + '</button>';
    }).join('');
    var lines = po.lines.map(function (l, i) {
      return '<div class="li po-line"><span class="grow"><span class="t1">' + esc(l.label) + '</span><span class="t2">' + money(poLineTotal(l)) + '</span></span>' +
        '<span class="po-qty"><button type="button" class="iconbtn" data-act="poQty" data-arg="' + i + ':-1" aria-label="One less ' + esc(l.label) + '">' + ic('minus', 18, 2) + '</button>' +
        '<span class="tnum" aria-label="Quantity">' + l.qty + '</span>' +
        '<button type="button" class="iconbtn" data-act="poQty" data-arg="' + i + ':1" aria-label="One more ' + esc(l.label) + '">' + ic('plus', 18, 2) + '</button></span>' +
        '<label class="po-price"><span class="sr">Price of one ' + esc(l.label) + ' on ' + esc(name) + ',' + inCur() + '</span><span aria-hidden="true">' + esc(CURSYM()) + '</span>' +
        '<input id="po-price-' + i + '" inputmode="decimal" data-in="poPrice" data-idx="' + i + '" value="' + esc(l.priceText) + '"></label></div>';
    }).join('');
    var total = poTotal(po);
    var given = po.partnerTotal.trim() === '' ? null : E.parseRupees(po.partnerTotal);
    var diff = given != null && !isNaN(given) && given !== total
      ? '<p class="po-warn" role="alert">The total on ' + esc(name) + ' is ' + money(given) + ', but these items add up to ' + money(total) + '. Check the prices before sending.</p>' : '';
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>New partner order</h1></div>' +
      '<div class="content po form">' +
      '<p class="hint" style="margin:0">Enter an order from Zomato, Swiggy or another partner by hand, until the partner connects to KIRO. It goes to the kitchen like any other order.</p>' +
      '<div class="field"><span class="lbl" id="po-src-l">Partner</span><div class="chips" role="group" aria-labelledby="po-src-l">' + chips + '</div></div>' +
      field('po-id', 'Order number on ' + esc(name), '<input class="input" id="po-id" data-in="poId" autocomplete="off" maxlength="30" value="' + esc(po.orderId) + '"' + (e.id ? ' aria-invalid="true"' : '') + '>', 'Copy it from the ' + esc(name) + ' tablet or app.') +
      field('po-cust', 'Customer name (optional)', '<input class="input" id="po-cust" data-in="poCust" autocomplete="off" maxlength="60" value="' + esc(po.customer) + '">') +
      field('po-markup', 'Prices on ' + esc(name) + ' are higher by (%)', '<input class="input" id="po-markup" inputmode="decimal" data-in="poMarkup" maxlength="5" value="' + esc(po.markup) + '">', 'Used to fill in prices. You can change any price below.') +
      '<label class="switchrow"><span class="grow"><span class="t1">' + esc(name) + ' pays the GST on this order</span><span class="t2">Food delivery apps pay it under GST rules. Your own website does not.</span></span>' +
      '<input type="checkbox" class="switch" data-act="poGst"' + (po.paysGst ? ' checked' : '') + '></label>' +
      '<div class="field"><label for="po-q">Add dishes</label><input class="input" type="search" id="po-q" data-in="poQ" autocomplete="off" placeholder="Search a dish or type its code" value="' + esc(po.q) + '"></div>' +
      (q ? '<div class="panel">' + (resultHtml || '<div class="li"><span class="t2">No dish matches. Add it to the menu first.</span></div>') + '</div>' : '') +
      '<span class="err" id="po-lines-err" role="alert">' + esc(e.lines || '') + '</span>' +
      (lines ? '<div class="panel">' + lines + '</div>' : '<p class="empty">No dishes yet. Search above and tap a dish to add it.</p>') +
      '<div class="sumrow po-total"><span>Items total</span><span>' + money(total) + '</span></div>' +
      (po.paysGst ? '' : '<p class="t2" style="margin:0">GST is added on the bill as usual.</p>') +
      field('po-ptotal', 'Total shown on ' + esc(name) + ' (optional)', '<input class="input" id="po-ptotal" inputmode="decimal" data-in="poPartnerTotal" value="' + esc(po.partnerTotal) + '">', 'Helps you catch a price typed wrong.') + diff +
      '<button type="button" class="btn btn-primary block" data-act="poSave">Send to kitchen</button>' +
      '</div></div>';
  };
  ACT.poSource = function (el) {
    var po = UI.po; po.source = el.dataset.arg; po.markup = String(partnerMarkup(po.source)); po.paysGst = partnerPaysGst(po.source);
    var m = Number(po.markup) || 0;
    po.lines.forEach(function (l) { l.pricePaise = poPrice(l.menuPaise, m); l.priceText = String(l.pricePaise / 100); });
    render();
  };
  ACT.poGst = function (el) { UI.po.paysGst = !!el.checked; render(); };
  ACT.poAdd = function (el) {
    var po = UI.po, parts = el.dataset.arg.split('|'), it = itemById(parts[0]);
    if (!it) return;
    var v = parts[1] ? (it.variants || []).filter(function (x) { return x.id === parts[1]; })[0] : null;
    var key = el.dataset.arg, menu = v ? v.pricePaise : it.pricePaise;
    var same = po.lines.filter(function (l) { return l.key === key; })[0];
    if (same) same.qty = Math.min(99, same.qty + 1);
    else {
      var price = poPrice(menu, Number(po.markup) || 0);
      po.lines.push({ key: key, itemId: it.id, variantId: v ? v.id : '', label: it.name + (v ? ' (' + v.name + ')' : ''), qty: 1, menuPaise: menu, pricePaise: price, priceText: String(price / 100) });
    }
    po.q = ''; po.errs.lines = '';
    render();
    var s = document.getElementById('po-q'); if (s && kbAuto(s)) s.focus();
  };
  ACT.poQty = function (el) {
    var po = UI.po, p = el.dataset.arg.split(':'), l = po.lines[Number(p[0])];
    if (!l) return;
    l.qty += Number(p[1]);
    if (l.qty <= 0) po.lines.splice(Number(p[0]), 1); else if (l.qty > 99) l.qty = 99;
    render();
  };
  ACT.poSave = function () {
    if (!need('online', 'You cannot enter partner orders.')) return;
    var po = UI.po, name = partnerName(po.source), errs = {};
    var id = po.orderId.trim().replace(/^#/, '');
    if (!/^[A-Za-z0-9][A-Za-z0-9\-\/ ]{2,29}$/.test(id)) errs.id = 'Type the ' + name + ' order number (3 to 30 letters or digits).';
    else if ((S.online || []).some(function (x) { return x.source === po.source && String(x.sourceOrderId).toLowerCase() === id.toLowerCase() && x.status !== 'rejected'; }))
      errs.id = name + ' order ' + id + ' is already entered.';
    var markup = Number(po.markup);
    if (po.markup.trim() !== '' && (isNaN(markup) || markup < 0 || markup > 100)) errs.markup = 'Type a number from 0 to 100.';
    if (!po.lines.length) errs.lines = 'Add at least one dish.';
    var badPrice = po.lines.filter(function (l) { return typeof l.pricePaise !== 'number' || l.pricePaise < 0 || l.pricePaise > 10000000; })[0];
    if (badPrice) errs.lines = 'Check the price of ' + badPrice.label + '.';
    else if (po.lines.length && poTotal(po) <= 0) errs.lines = 'The order total must be more than ' + CURSYM() + '0.';
    po.errs = errs;
    if (Object.keys(errs).length) {
      render();
      if (errs.id) showErr('po-id', errs.id); else if (errs.markup) showErr('po-markup', errs.markup);
      return;
    }
    S.settings.partners = S.settings.partners || {};
    S.settings.partners[po.source] = { markupPct: isNaN(markup) ? 0 : markup, paysGst: !!po.paysGst };
    var o = newOrder('delivery', null);
    o.platform = po.source; o.platformOrderId = id; o.platformPaysGst = !!po.paysGst;
    o.customer = { name: po.customer.trim() || name + ' customer', phone: '' };
    po.lines.forEach(function (l) {
      var it = itemById(l.itemId);
      var v = l.variantId ? (it.variants || []).filter(function (x) { return x.id === l.variantId; })[0] : null;
      addLine(o, it, { variant: v, qty: l.qty });
      var line = o.lines[o.lines.length - 1];
      line.unit = 'pc'; line.qty = l.qty; line.unitPricePaise = l.pricePaise;
    });
    var kot = sendKot(o);
    var given = po.partnerTotal.trim() === '' ? null : E.parseRupees(po.partnerTotal);
    S.online = S.online || [];
    S.online.push({ id: uid(), source: po.source, sourceOrderId: id, at: nowIso(), status: 'accepted', manual: true, orderId: o.id, reason: '',
      partnerTotalPaise: given != null && !isNaN(given) ? given : null,
      items: po.lines.map(function (l) { return { itemId: l.itemId, name: l.label, qty: l.qty, unitPricePaise: l.pricePaise }; }) });
    saveOrder(o, [kvOp('online'), kvOp('settings'), auditOp('Partner order entered by hand', name + ' #' + id + ', ' + money(poTotal(po)))]);
    UI.poLast = po.source; UI.po = null;
    go('online');
    toast(name + ' order ' + id + ' sent to the kitchen' + (kot ? ' (KOT ' + kot.no + ').' : '.'));
  };