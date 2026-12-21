  // ---------- forms ----------
  var SUB = {};
  SUB.chanCrop = crSave;
  SUB.setup = function (form) {
    var name = form.querySelector('#setup-name').value.trim();
    var ccEl = form.querySelector('#setup-country'), cc = ccEl && COUNTRY[ccEl.value] ? ccEl.value : 'IN';
    var upi = cc === 'IN' ? form.querySelector('#setup-upi').value.trim() : '';
    var curEl = form.querySelector('#setup-cur'), cur = cc === 'ZZ' && curEl ? curEl.value : null;
    var typeEl = form.querySelector('#setup-type');
    var owner = form.querySelector('#setup-owner').value.trim().slice(0, 40);
    var pin = form.querySelector('#setup-pin').value, pw = form.querySelector('#setup-pw').value, mobRaw = form.querySelector('#setup-mobile').value;
    ['setup-name', 'setup-upi', 'setup-owner', 'setup-mobile', 'setup-pw', 'setup-pin'].forEach(function (id) { showErr(id, ''); });
    if (!name) return showErr('setup-name', 'Type your shop name.');
    if (!owner) return showErr('setup-owner', 'Type your name.');
    // Mobile is checked against the chosen country (the form's country may differ from the default).
    var cc0 = S.settings; S.settings = S.settings || { country: cc }; var mob = normMobile(mobRaw); S.settings = cc0;
    if (!mob) return showErr('setup-mobile', cc === 'IN' ? 'Type your 10 digit mobile number.' : 'Type your mobile number.');
    var pwBad = pwProblem(pw, mob); if (pwBad) return showErr('setup-pw', pwBad);
    if (!/^\d{4,6}$/.test(pin)) return showErr('setup-pin', 'Use 4 to 6 digits.');
    if (/^(\d)\1+$/.test(pin) || '0123456789'.indexOf(pin) >= 0 || '9876543210'.indexOf(pin) >= 0) return showErr('setup-pin', 'Too easy to guess. Avoid 1111 or 1234.');
    if (upi && !E.valid.vpa(upi)) return showErr('setup-upi', 'This doesn’t look like a UPI ID. It looks like name@bank.');
    if (!(window.crypto && crypto.subtle)) return showErr('setup-pin', 'This browser can’t keep a PIN safely. Open KIRO over https.');
    var btn = form.querySelector('[type=submit]'); if (btn) btn.disabled = true;
    var settings = defaultSettings(name, upi, cc, cur), ownerSalt = uid();
    if (typeEl && typeEl.value) settings.shop.category = typeEl.value;
    if (cc !== 'IN') { var btz = ''; try { btz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* old browser */ }
      // Use this device's time zone when it belongs to the chosen country (a laptop abroad keeps the country's zone).
      var fits = { US: /^(America|Pacific\/Honolulu)/, CA: /^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Montreal|Moncton|Whitehorse)/, GB: /^Europe\/London$/, AU: /^Australia\//, AE: /^Asia\/Dubai$/, ZZ: /./ }[cc];
      if (btz && fits && fits.test(btz)) settings.tz = btz; }
    // Hash the PIN twice: once for signing in as the owner, once as the manager PIN. The PIN itself is never stored.
    S.settings = settings;
    // The password too: a separate salted fingerprint. Neither the PIN nor the password is stored as typed.
    Promise.all([hashStaff(ownerSalt, pin), hashPin(pin), makePassword(pw)]).then(function (h) {
      settings.pin.hash = h[1];
      var rec = { id: uid(), name: owner, role: 'owner', salt: ownerSalt, hash: h[0], mobile: mob, pwSalt: h[2].pwSalt, pwHash: h[2].pwHash, pwAt: h[2].pwAt, createdAt: nowIso() };
      S.staff = [rec];
      UI.user = { id: rec.id, name: rec.name, role: 'owner' };
      // The owner just typed the password on this device: the 30-day sign-in window starts now (owner 18 Dec 2026).
      settings.device = settings.device || {}; (settings.device.ownerPw = settings.device.ownerPw || {})[rec.id] = nowIso();
      setupFinish(form, name, owner);
    }).catch(function (e) { S.settings = null; if (btn) btn.disabled = false; showErr('setup-pin', e.message); });
  };
  function setupFinish(form, name, owner) {
    var kSw = form.querySelector('#setup-kitchen');
    if (kSw && !kSw.checked) S.settings.kitchenOn = false;
    var cc = S.settings.country || 'IN';
    S.taxRates = countryTaxRates(cc);
    S.counters = { invoice: {}, kot: {} };
    applyCountry();
    if (form.querySelector('#setup-sample').checked) {
      var d = cc === 'IN' ? sampleData() : sampleDataGlobal(defaultRateId(cc));
      S.categories = d.categories; S.items = d.items; S.areas = d.areas; S.tables = d.tables;
    } else {
      S.categories = []; S.items = []; S.areas = [{ id: 'ar-hall', name: 'Hall' }]; S.tables = [];
    }
    persist(KV_KEYS.map(kvOp).concat([auditOp('Shop set up', name), auditOp('Owner account made', owner)]));
    applyTheme();
    // Owner, 17 Dec 2026: no 7-step setup screen after sign-up (the sign-up cards already asked what the shop is).
    // The shop opens straight on Home; the same questions stay available any time from Settings → Help → Setup guide.
    // Owner, 21 Dec 2026: the setup questions come back, right after sign-up, and every step must be answered.
    S.settings.onboard = { step: 0, done: {}, finished: false, required: true };
    persist([kvOp('settings')]);
    go('onboard');
    if (window.kiroSplash) window.kiroSplash('Welcome to KIRO, ' + name);
  }
  SUB.upiInline = function (form) {
    var v = form.querySelector('#inline-upi').value.trim();
    if (!E.valid.vpa(v)) return showErr('inline-upi', 'This doesn’t look like a UPI ID. It looks like name@bank.');
    S.settings.pay.upiId = v;
    S.settings.pay.methods = Object.assign({}, S.settings.pay.methods, { upi: true }); // the UPI button stays after switching to cash
    persist([kvOp('settings'), auditOp('Payment methods changed', 'UPI on (added on the collect screen)')]);
    render();
  };
  SUB.upi = function (form) {
    var v = form.querySelector('#upi-id').value.trim();
    var n = form.querySelector('#upi-name').value.trim();
    ['upi-id', 'pm-other-name'].forEach(function (id) { showErr(id, ''); });
    if (v && !E.valid.vpa(v)) return showErr('upi-id', 'This doesn’t look like a UPI ID. It looks like name@bank.');
    var on = function (id) { return !!form.querySelector('#' + id).checked; };
    var pm = { cash: true, upi: on('pm-upi'), card: on('pm-card'), bank: on('pm-bank'), other: on('pm-other') };
    if (pm.upi && !v) return showErr('upi-id', 'Add your UPI ID to accept UPI, or switch UPI off.');
    var otherName = form.querySelector('#pm-other-name').value.trim().slice(0, 40);
    if (pm.other && !otherName) return showErr('pm-other-name', 'Name the other method, like “Wallet”.');
    var p = S.settings.pay;
    p.upiId = v;
    p.payeeName = n || S.settings.shop.name;
    p.methods = pm;
    p.bankNote = form.querySelector('#pm-bank-note').value.trim().slice(0, 200);
    p.otherName = otherName;
    var cb = function (id, dflt) { var el = form.querySelector('#' + id); return el ? !!el.checked : dflt; };
    var tipId = ((form.querySelector('#upi-tipid') || {}).value || '').trim().toLowerCase();
    if (tipId && !E.valid.vpa(tipId)) return showErr('upi-tipid', 'This doesn’t look like a UPI ID. It looks like name@bank.');
    p.payQr = cb('upi-payqr', payQrOn()); p.shopQr = cb('upi-shopqr', shopQrOn()); p.tips = cb('upi-tips', tipsOn()); p.tipUpi = tipId;
    delete p.qrPrint;
    persist([kvOp('settings'), auditOp('Payment methods changed', 'UPI ' + (v ? 'on' : 'off') + ', pay QR ' + (p.payQr ? 'on' : 'off') + ', shop QR ' + (p.shopQr ? 'on' : 'off') + ', tip QR ' + (p.tips ? 'on' : 'off') + ', card ' + (pm.card ? 'on' : 'off') + ', bank transfer ' + (pm.bank ? 'on' : 'off') + ', other ' + (pm.other ? 'on' : 'off'))]);
    render();
    toast('Payment methods saved.');
  };
  SUB.shop = function (form) {
    var val = function (id) { var el = form.querySelector('#' + id); return el ? el.value.trim() : ''; };
    var chk = function (id) { var el = form.querySelector('#' + id); return !!(el && el.checked); };
    ['sh-name', 'sh-phone', 'sh-email', 'sh-google', 'sh-pin', 'sh-pan', 'sh-gstin', 'sh-fssai', 'sh-sc', 'sh-limit'].forEach(function (id) { showErr(id, ''); });
    showErr('hrs', '');
    var name = val('sh-name');
    var gstin = val('sh-gstin').toUpperCase(), pan = val('sh-pan').toUpperCase(), fssai = val('sh-fssai');
    var phone = val('sh-phone'), email = val('sh-email'), pin = val('sh-pin');
    if (!name) return showErr('sh-name', 'Type the business name. It appears on every bill.');
    if (phone && !validPhone(phone)) return showErr('sh-phone', phoneErr('Type a 10 digit mobile number that starts with 6 to 9.'));
    if (email && !EMAIL_RE.test(email)) return showErr('sh-email', 'This email address doesn’t look right. It should look like name@example.com.');
    var gUrl = val('sh-google');
    if (gUrl && !/^https?:\/\//i.test(gUrl)) gUrl = 'https://' + gUrl;
    if (gUrl && !googleLinkOk(gUrl)) return showErr('sh-google', 'Paste a Google Maps or Google Business link, like https://maps.app.goo.gl/… (from Share on Google Maps).');
    if (pin && isIN() && !/^[1-9][0-9]{5}$/.test(pin)) return showErr('sh-pin', 'A PIN code has 6 digits.');
    if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) return showErr('sh-pan', 'A PAN has 10 characters, like ABCDE1234F.');
    if (!isIN()) gstin = gstin.replace(/\s/g, '');
    if (gstin && isIN() && !E.valid.gstin(gstin)) return showErr('sh-gstin', 'A GSTIN has 15 characters, like 29ABCDE1234F1Z5.');
    if (gstin && !isIN() && ctry().re && !ctry().re.test(gstin)) return showErr('sh-gstin', 'This ' + ctry().taxId + ' does not look right. Check it and try again.');
    var newRates = null;
    if (!isIN()) {
      newRates = S.taxRates.filter(function (r) { return r.id === 'none'; });
      var n = +(val('tr-count') || 0);
      for (var ti = 0; ti < n; ti++) {
        var tn = val('tr-name-' + ti), tp = val('tr-pct-' + ti), tid = val('tr-id-' + ti);
        if (!tid && !tn && tp === '') continue;
        var bp = tp === '' ? 0 : E.parsePercentBp(tp);
        if (!tn) return showErr('sh-gstin', 'Give each tax rate a name, like ' + ctry().tax + '.');
        if (bp == null || bp > 5000) return showErr('sh-gstin', tn + ': type a rate from 0 to 50%, like 8.25.');
        var rid = tid || ('tx' + uid().slice(0, 8));
        newRates.push({ id: rid, name: tn + ' ' + E.percentLabel(bp), components: bp ? [{ code: tn, bp: bp }] : [] });
      }
    }
    if (fssai && !E.valid.fssai(fssai)) return showErr('sh-fssai', 'The FSSAI number has 14 digits.');
    var hours = [];
    for (var i = 0; i < 7; i++) {
      var open = chk('hrs-on-' + i), from = val('hrs-from-' + i), to = val('hrs-to-' + i);
      if (open && (!TIME_RE.test(from) || !TIME_RE.test(to) || to <= from)) return showErr('hrs', WEEK_DAYS[i] + ': set the opening and closing time. Closing must be after opening.');
      hours.push({ day: WEEK_DAYS[i], open: open, from: TIME_RE.test(from) ? from : '09:00', to: TIME_RE.test(to) ? to : '22:00' });
    }
    var sc = val('sh-sc') === '' ? 0 : E.parsePercentBp(val('sh-sc'));
    if (sc == null || sc > 2500) return showErr('sh-sc', 'Type a percent from 0 to 25, or leave it empty.');
    var lg = val('sh-lg') === '' ? 0 : E.parsePercentBp(val('sh-lg'));
    if (lg == null || lg > 1000) return showErr('sh-lg', 'Type a percent from 0 to 10, like 0.4, or leave it empty.');
    var lgAbove = E.parseRupees(val('sh-lgabove') || '0');
    if (lgAbove == null || lgAbove < 0) return showErr('sh-lgabove', 'Type the amount' + inCur() + ', like 2000.');
    var lim = E.parsePercentBp(val('sh-limit'));
    if (lim == null) return showErr('sh-limit', 'Type a percent from 0 to 100.');
    var s = S.settings, sh = s.shop;
    sh.name = name; sh.legalName = val('sh-legal'); sh.category = val('sh-category'); sh.ownerName = val('sh-owner');
    sh.phone = phone; sh.email = email; sh.googleUrl = gUrl; sh.address = val('sh-address'); sh.city = val('sh-city'); sh.state = val('sh-state'); sh.pin = pin;
    sh.gstin = gstin; sh.pan = pan; sh.fssai = fssai; sh.regNumber = val('sh-regnum'); sh.hours = hours;
    if (newRates) S.taxRates = newRates;
    s.tax.regime = UI.formRegime || s.tax.regime;
    s.tax.pricesIncludeTax = chk('sh-incl');
    s.tax.roundToRupee = chk('sh-round');
    s.tax.serviceChargeBp = sc;
    s.tax.largeBillBp = lg; s.tax.largeBillAbovePaise = lgAbove;
    s.tax.cashierDiscountLimitBp = lim;
    s.print.footer = val('sh-footer');
    s.print.width = UI.formPaper || s.print.width;
    UI.formRegime = null; UI.formPaper = null;
    persist([kvOp('settings')].concat(newRates ? [kvOp('taxRates')] : []).concat([auditOp('Business profile changed', name + ', ' + (isIN() ? 'GST type ' : 'tax ') + s.tax.regime + ', prices ' + (s.tax.pricesIncludeTax ? 'include' : 'exclude') + ' ' + taxWord() + ', service charge ' + E.percentLabel(sc) + ', convenience fee ' + (lg ? E.percentLabel(lg) + ' above ' + money(lgAbove) : 'off') + ', cashier discount limit ' + E.percentLabel(lim))]));
    render();
    toast('Saved. New bills use these details.');
  };
  SUB.counter = function (form) {
    var name = form.querySelector('#dev-name').value.trim();
    var series = form.querySelector('#dev-series').value.trim().toUpperCase();
    showErr('dev-name', ''); showErr('dev-series', '');
    if (!name) return showErr('dev-name', 'Give this counter a name.');
    if (!E.valid.series(series)) return showErr('dev-series', 'Use 1 to 4 capital letters or digits, like A1.');
    var old = S.settings.device.series;
    S.settings.device.name = name;
    S.settings.device.series = series;
    persist([kvOp('settings')].concat(old !== series ? [auditOp('Bill series changed', old + ' to ' + series)] : []));
    render();
    toast('Saved.');
  };
  SUB.pinSetup = function (form) {
    var has = !!S.settings.pin.hash;
    var oldV = has ? form.querySelector('#pin-old').value : '';
    var a = form.querySelector('#pin-new').value, b = form.querySelector('#pin-new2').value;
    ['pin-old', 'pin-new', 'pin-new2'].forEach(function (id) { showErr(id, ''); });
    if (!/^\d{4,6}$/.test(a)) return showErr('pin-new', 'Use 4 to 6 digits.');
    if (a !== b) return showErr('pin-new2', 'The two PINs don’t match.');
    var save = function () {
      return hashPin(a).then(function (h) {
        S.settings.pin.hash = h;
        persist([kvOp('settings'), auditOp(has ? 'Manager PIN changed' : 'Manager PIN set', '')]);
        render();
        toast('PIN saved.');
      });
    };
    (has ? hashPin(oldV, S.settings.pin.hash).then(function (h) { if (h !== S.settings.pin.hash) { showErr('pin-old', 'That isn’t the current PIN.'); return; } return save(); }) : save())
      .catch(function (e) { toast(e.message); });
  };
  SUB.pinCreate = function (form) {
    var a = form.querySelector('#pc-1').value, b = form.querySelector('#pc-2').value;
    if (!/^\d{4,6}$/.test(a)) return sheetErr('Use 4 to 6 digits.');
    if (a !== b) return sheetErr('The two PINs don’t match.');
    hashPin(a).then(function (h) {
      S.settings.pin.hash = h;
      persist([kvOp('settings'), auditOp('Manager PIN set', '')]);
      var res = UI.sheet.args.resolve;
      UI.sheet.done = true;
      closeSheet(true);
      res(true);
    }).catch(function (e) { sheetErr(e.message); });
  };
  SUB.pinCheck = function (form) {
    var v = form.querySelector('#pin-in').value;
    var sheet = UI.sheet;
    var stored = S.settings.pin.hash;
    hashPin(v, stored).then(function (h) {
      if (UI.sheet !== sheet) return;
      if (h === stored) {
        if (pinIsOld(stored)) hashPin(v).then(function (nh) { S.settings.pin.hash = nh; persist([kvOp('settings')]); });
        var res = sheet.args.resolve;
        sheet.done = true;
        closeSheet(true);
        res(true);
        return;
      }
      sheet.args.tries = (sheet.args.tries || 0) + 1;
      persist([auditOp('Wrong manager PIN', sheet.args.why)]);
      if (sheet.args.tries >= 5) { closeSheet(); toast('Too many wrong PINs. Ask the manager.'); return; }
      sheet.state.msg = 'That PIN is wrong. Try again.';
      renderSheet();
      var i = document.getElementById('pin-in');
      if (i) { i.value = ''; i.focus(); }
    }).catch(function (e) { sheetErr(e.message); });
  };
  SUB.customer = function (form) {
    var o = curOrder();
    var name = form.querySelector('#cu-name').value.trim().slice(0, 50);
    var phone = form.querySelector('#cu-phone').value.trim();
    if (phone && !validPhone(phone)) return showErr('cu-phone', phoneErr('Type a 10 digit mobile number.'));
    o.customer = { name: name, phone: phone };
    saveOrder(o);
    closeSheet();
    render();
  };
  SUB.whatsapp = function (form) {
    var o = curOrder();
    var phone = form.querySelector('#wa-phone').value.trim();
    showErr('wa-phone', '');
    if (phone && !validPhone(phone)) return showErr('wa-phone', phoneErr('Type a 10 digit mobile number, or leave it empty to choose the chat in WhatsApp.'));
    if (phone && phone !== o.customer.phone) { o.customer.phone = phone; saveOrder(o); }
    shareWhatsApp(o, phone);
  };
  SUB.reason = function (form) {
    var r = form.querySelector('#reason-in').value.trim();
    if (!r) return sheetErr('Type a reason. It goes in the activity log.');
    var f = UI.sheet.args.onDone;
    UI.sheet.done = true;
    closeSheet(true);
    f(r.slice(0, 80));
  };
  SUB.itemSave = function (form) {
    var st = UI.sheet.state, a = UI.sheet.args;
    var it = a.itemId ? itemById(a.itemId) : null;
    var val = function (id) { return form.querySelector('#' + id).value.trim(); };
    var name = val('it-name');
    if (!name) return sheetErr('Type the dish name.');
    var price = E.parseRupees(val('it-price'));
    var rows = function (list, what) {
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (!r.name.trim() && !String(r.price).trim()) continue;
        var p = E.parseRupees(r.price);
        if (!r.name.trim() || p == null) throw new Error('Each ' + what + ' needs a name and a price.');
        out.push({ id: r.id || uid(), name: r.name.trim().slice(0, 30), pricePaise: p });
      }
      return out;
    };
    var variants, addons, pack = [];
    try {
      variants = st.soldBy === 'unit' ? rows(st.variants, 'size') : [];
      addons = st.soldBy === 'unit' ? rows(st.addons, 'add-on') : [];
      if (st.soldBy === 'unit') (st.pack || []).forEach(function (r) {
        if (!r.name.trim() && !String(r.price).trim()) return;
        var p = E.parseRupees(r.price), q = Number(String(r.qty).trim());
        if (!q) q = 1;
        if (!r.name.trim() || p == null) throw new Error('Each item needs a name and a price, like Juicy 50.');
        if (!(q >= 1 && q <= 20 && Math.round(q) === q)) throw new Error('How many ' + r.name.trim() + ' come with the dish? 1 to 20.');
        pack.push({ id: r.id || uid(), name: r.name.trim().slice(0, 30), qty: q, pricePaise: p });
      });
    } catch (e) { return sheetErr(e.message); }
    if (variants.length) price = variants[0].pricePaise;
    if (price == null) return sheetErr('Type the price' + inCur() + ', like 70 or 70.50.');
    var costTxt = form.querySelector('#it-cost') ? val('it-cost') : '', cost = costTxt ? E.parseRupees(costTxt) : null;
    var mlTxt = form.querySelector('#it-ml') ? val('it-ml') : '', ml = mlTxt ? Number(mlTxt) : null;
    if (mlTxt && !(ml > 0 && ml <= 5000 && Math.round(ml) === ml)) return sheetErr('Type the serving size in whole ml, like 30 or 60, or leave it empty.');
    var bottle = form.querySelector('#it-bottle') ? val('it-bottle') : null;
    if (costTxt && cost == null) return sheetErr('Type the cost to make' + inCur() + ', like 90 or 90.50, or leave it empty.');
    var hsn = val('it-hsn');
    if (hsn && !E.valid.hsn(hsn)) return sheetErr('The HSN or SAC code has 4 to 8 digits.');
    if (!S.categories.length) return sheetErr('Add a menu section first.');
    var ops = [];
    var data = { name: name.slice(0, 60), categoryId: val('it-cat'), pricePaise: price, taxRateId: val('it-tax'), foodType: st.foodType, soldBy: st.soldBy, code: val('it-code'), hsn: hsn || '996331', variants: variants, addons: addons, pack: pack, costPaise: cost };
    if (bottle !== null) { data.stockId = bottle || null; data.ml = ml || null; }
    if (it) {
      var before = itemPriceLabel(it) + (it.variants.length ? ' (' + it.variants.map(function (v) { return v.name + ' ' + moneyC(v.pricePaise); }).join(', ') + ')' : '');
      Object.assign(it, data);
      var after = itemPriceLabel(it) + (it.variants.length ? ' (' + it.variants.map(function (v) { return v.name + ' ' + moneyC(v.pricePaise); }).join(', ') + ')' : '');
      if (before !== after) ops.push(auditOp('Price changed', it.name + ': ' + before + ' to ' + after));
    } else {
      it = Object.assign({ id: uid(), inStock: true, active: true }, data);
      S.items.push(it);
      ops.push(auditOp('Dish added', it.name + ', ' + itemPriceLabel(it)));
    }
    persist([kvOp('items')].concat(ops));
    closeSheet(true);
    render();
    toast(name + ' saved.');
  };
  SUB.nameEdit = function (form) {
    var a = UI.sheet.args;
    var v = form.querySelector('#name-in').value.trim().slice(0, 30);
    if (!v) return sheetErr('Type a name.');
    if (a.kind === 'cat') {
      var alcEl = form.querySelector('#name-alc'), alc = !!(alcEl && alcEl.checked), cobj;
      if (a.id) { cobj = S.categories.filter(function (c) { return c.id === a.id; })[0]; cobj.name = v; }
      else { cobj = { id: uid(), name: v, sort: S.categories.reduce(function (m, c) { return Math.max(m, c.sort); }, 0) + 1 }; S.categories.push(cobj); }
      var aops = [];
      if (alcEl && !!cobj.alcohol !== alc) { if (alc) cobj.alcohol = true; else delete cobj.alcohol; aops.push(auditOp(alc ? 'Section set as alcohol' : 'Section no longer alcohol', v)); }
      persist([kvOp('categories')].concat(aops));
      if (alc && !liquorTax()) setTimeout(function () { toast('Now set the liquor tax %: Settings → Taxes.'); }, 50);
    } else {
      if (a.id) S.areas.filter(function (x) { return x.id === a.id; })[0].name = v;
      else { var na = { id: uid(), name: v }; S.areas.push(na); UI.area = na.id; }
      persist([kvOp('areas')]);
    }
    closeSheet(true);
    render();
  };
  SUB.tableAdd = function (form) {
    var area = form.querySelector('#tb-area').value;
    var name = form.querySelector('#tb-name').value.trim().toUpperCase().slice(0, 8);
    var seats = parseInt(form.querySelector('#tb-seats').value, 10);
    showErr('tb-name', ''); showErr('tb-seats', '');
    if (!name) return showErr('tb-name', 'Give the table a name, like T9.');
    if (S.tables.some(function (t) { return t.name === name; })) return showErr('tb-name', 'There is already a table called ' + name + '.');
    if (!(seats >= 1 && seats <= 30)) return showErr('tb-seats', 'Seats must be 1 to 30.');
    S.tables.push({ id: uid(), areaId: area, name: name, seats: seats });
    UI.area = area;
    persist([kvOp('tables')]);
    render();
    toast('Table ' + name + ' added.');
  };
  SUB.reset = function (form) {
    if (form.querySelector('#reset-word').value.trim().toUpperCase() !== 'RESET') return sheetErr('Type RESET to confirm.');
    DB.clearAll().then(function () {
      S = { settings: null, taxRates: [], categories: [], items: [], areas: [], tables: [], counters: { invoice: {}, kot: {} }, orders: [], audit: [], expenses: [], expensePays: [], expenseCats: [], ledger: [], staff: [], online: [], channels: {}, attendance: [], attMarks: [], shifts: [], salaries: [], advances: [], stock: [], stockMoves: [], ledgers: [], journal: [] };
      UI.user = null;
      window.__kiro.S = S;
      closeSheet(true);
      applyTheme();
      go('setup');
    }).catch(function () { sheetErr('Couldn’t reset. Try again.'); });
  };

  function downloadBackup() {
    var data = JSON.stringify({ app: 'kiro-pos', version: APP_VERSION, exportedAt: nowIso(), data: S }, null, 1);
    var filename = 'kiro-backup-' + todayKey() + '.json';
    var fallback = function () {
      try {
        var blob = new Blob([data], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      } catch (e) { toast('This screen can’t save files.'); }
    };
    if (window.claude && typeof window.claude.use === 'function') {
      window.claude.use('downloads').then(function (dl) {
        if (!dl) return fallback();
        return dl.save({ filename: filename, data: data }).then(function () {
          persist([auditOp('Backup downloaded', filename)]);
          toast('Backup saved.');
        }, function (err) {
          if (err && err.code === 'declined') return;
          toast('The backup could not be saved here.');
        });
      }).catch(fallback);
    } else fallback();
  }
