  // ---------- Packaging charge (audit batch 2, 25 Dec 2026) ----------
  // A fixed packaging charge per takeaway or delivery bill, as its own line with its own GST rate (the shop chooses;
  // by default the same rate as its food, because packing for a takeaway meal is usually part of the same supply.
  // Confirm the rate with your accountant). It is added when the bill gets its number, never goes to the kitchen,
  // and is not added to dine-in or online-app orders (the apps charge it themselves). Money is whole paise.
  function pkgCfg() { return (S.settings && S.settings.packaging) || null; }
  function pkgOn() { var c = pkgCfg(); return !!(c && c.on && c.pricePaise > 0); }
  function pkgEligible(o) {
    var c = pkgCfg();
    return pkgOn() && !o.platform && (c.types || ['takeaway', 'delivery']).indexOf(o.type) >= 0 &&
      !o.lines.some(function (l) { return l.charge === 'packaging' && !l.cancelled; }) &&
      liveLines(o).some(function (l) { return !l.charge; });
  }
  function pkgLine() {
    var c = pkgCfg(), rate = taxRate(c.taxRateId);
    return { id: uid(), itemId: '__packaging', name: 'Packaging charge', variant: '', foodType: '', unitPricePaise: c.pricePaise, unit: 'pc', addons: [], qty: 1,
      taxRateId: rate.id, taxRateName: rate.name, taxComponents: rate.components.map(function (x) { return { code: x.code, bp: x.bp }; }),
      note: '', kotNo: null, addedAt: nowIso(), charge: 'packaging' };
  }
  var finalizeOpsPkg = finalizeOps;
  finalizeOps = function (o) {
    var added = null;
    if (o && o.status === 'open' && !o.reopened && pkgEligible(o)) { added = pkgLine(); o.lines.push(added); }
    try { return finalizeOpsPkg.apply(this, arguments); }
    catch (e) { if (added) o.lines = o.lines.filter(function (l) { return l !== added; }); throw e; }
  };
  window.__kiroPkgEligible = function (o) { return pkgEligible(o); };

  // Shown on the bill before it is printed, so the cashier can tell the customer.
  var billSheetPkg = SHEETS.bill;
  SHEETS.bill = function () {
    var r = billSheetPkg.apply(this, arguments), o = curOrder();
    if (o && o.status === 'open' && pkgEligible(o) && r && typeof r.body === 'string') {
      r.body = '<p class="t2 pkg-note" style="margin:0">+ Packaging charge ' + money(pkgCfg().pricePaise) + ' plus GST is added when the bill is printed.</p>' + r.body;
    }
    return r;
  };

  // Settings: More → Shop → Packaging charge.
  var moreItemsPkg = moreItems;
  moreItems = function () {
    var items = moreItemsPkg.apply(this, arguments);
    if (!can('settings')) return items;
    var c = pkgCfg(), sub = pkgOn() ? money(c.pricePaise) + ' on ' + (c.types || ['takeaway', 'delivery']).map(function (x) { return x === 'takeaway' ? 'takeaway' : 'delivery'; }).join(' and ') + ' bills' : 'Off';
    items.push({ group: 'shop', act: 'pkgSetup', arg: '', icon: 'box', title: 'Packaging charge', sub: sub,
      html: '<button class="li" data-act="pkgSetup" data-arg=""><span class="aic info" aria-hidden="true">' + ic('box', 22) + '</span><span class="grow"><span class="t1">Packaging charge</span><span class="t2">' + esc(sub) + '</span></span>' + ic('chevron', 20) + '</button>' });
    return items;
  };
  ACT.pkgSetup = function () { if (!need('settings', 'Ask the owner or a manager.')) return; openSheet('pkgSetup'); };
  SHEETS.pkgSetup = function () {
    var c = pkgCfg() || {}, types = c.types || ['takeaway', 'delivery'], foodRate = (S.items.filter(function (i) { return i.active; })[0] || {}).taxRateId || (S.taxRates[0] || {}).id;
    var rateId = c.taxRateId || foodRate;
    return { title: 'Packaging charge', body: '<form class="form" data-submit="pkgSave" novalidate>' +
      '<label class="switchrow"><span class="grow"><span class="t1">Add a packaging charge</span><span class="t2">On takeaway and delivery bills. Not on dine-in or Zomato and Swiggy orders.</span></span><input type="checkbox" class="switch" id="pkg-on"' + (c.on ? ' checked' : '') + '></label>' +
      field('pkg-amt', 'Charge per bill', '<div class="prefix"><span class="pre">' + CURSYM() + '</span><input class="input" id="pkg-amt" inputmode="decimal" autocomplete="off" value="' + esc(c.pricePaise ? E.paiseToDecimal(c.pricePaise) : '10') + '"></div>', 'Before GST.') +
      field('pkg-rate', 'GST on the packaging charge', '<select class="input" id="pkg-rate">' + S.taxRates.map(function (r) { return '<option value="' + esc(r.id) + '"' + (r.id === rateId ? ' selected' : '') + '>' + esc(r.name) + '</option>'; }).join('') + '</select>', 'Usually the same rate as your food. Confirm with your accountant.') +
      '<label class="switchrow"><span class="grow"><span class="t1">Takeaway bills</span></span><input type="checkbox" class="switch" id="pkg-ta"' + (types.indexOf('takeaway') >= 0 ? ' checked' : '') + '></label>' +
      '<label class="switchrow"><span class="grow"><span class="t1">Delivery bills</span></span><input type="checkbox" class="switch" id="pkg-de"' + (types.indexOf('delivery') >= 0 ? ' checked' : '') + '></label>' +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>' };
  };
  SUB.pkgSave = function (form) {
    var on = form.querySelector('#pkg-on').checked, v = E.parseRupees(form.querySelector('#pkg-amt').value), rate = form.querySelector('#pkg-rate').value;
    var types = []; if (form.querySelector('#pkg-ta').checked) types.push('takeaway'); if (form.querySelector('#pkg-de').checked) types.push('delivery');
    if (on && (v == null || isNaN(v) || v <= 0 || v > 1000000)) return sheetErr('Type the charge in rupees, like 10.');
    if (on && !types.length) return sheetErr('Choose takeaway, delivery or both.');
    if (!S.taxRates.some(function (r) { return r.id === rate; })) return sheetErr('Choose a GST rate.');
    var was = pkgCfg();
    S.settings.packaging = { on: on, pricePaise: v || 0, taxRateId: rate, types: types };
    persist([kvOp('settings'), auditOp('Packaging charge changed', on ? money(v) + ' (' + taxRate(rate).name + ') on ' + types.join(' and ') + ' bills' : 'Turned off' + (was && was.on ? ' (was ' + money(was.pricePaise) + ')' : ''))]);
    closeSheet(true); render(); toast(on ? 'Packaging charge saved.' : 'Packaging charge turned off.');
  };
