  // ---------- Settings → Taxes (owner request 18 Dec 2026) ----------
  // One place for tax: the shop's own tax (GST, VAT or sales tax by country) and the alcohol / liquor tax.
  // The liquor tax is kept per state: each country the business works in lists its own states, provinces or emirates.
  // A bill uses the rate for the state of the outlet it is made in. If the business has outlets in more than one state and this
  // outlet's state has no rate, a drink cannot be billed until the owner sets it (no guessing a tax rate).
  // Rates are never filled in by KIRO: states change them, so the owner types the rate their accountant or excise office gives.
  var TAX_STATES = {
    IN: IN_STATES,
    AE: AE_STATES,
    US: ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'District of Columbia', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois',
      'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada',
      'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina',
      'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming'],
    CA: ['Alberta', 'British Columbia', 'Manitoba', 'New Brunswick', 'Newfoundland and Labrador', 'Nova Scotia', 'Ontario', 'Prince Edward Island', 'Quebec', 'Saskatchewan',
      'Northwest Territories', 'Nunavut', 'Yukon'],
    AU: ['New South Wales', 'Victoria', 'Queensland', 'Western Australia', 'South Australia', 'Tasmania', 'Australian Capital Territory', 'Northern Territory'],
    GB: ['England', 'Scotland', 'Wales', 'Northern Ireland']
  };
  function taxCountries() {
    var out = [ccode()];
    branches().forEach(function (b) { var c = brCountry(b); if (out.indexOf(c) < 0) out.push(c); });
    return out;
  }
  function lqKey(cc, st) { return cc + '|' + st; }
  function lqRates() {
    var l = S.settings.liquor || {}, r = Object.assign({}, l.rates || {});
    // Older setting (one state, one rate) becomes the first entry.
    if (l.bp != null) { var k = lqKey(ccode(), l.region || (S.settings.shop && S.settings.shop.state) || ''); if (r[k] == null) r[k] = l.bp; }
    return r;
  }
  function lqHereKey() { var b = curBranch(); return lqKey(brCountry(b), brState(b) || ((S.settings.shop && S.settings.shop.state) || (S.settings.liquor && S.settings.liquor.region) || '')); }
  // The rate for the outlet this device is billing in.
  liquorTax = function () {
    var l = S.settings && S.settings.liquor; if (!l) return null;
    var r = lqRates(), k = lqHereKey();
    if (r[k] != null) return { bp: r[k], region: k.split('|')[1] };
    var states = {}; branches().forEach(function (b) { states[lqKey(brCountry(b), brState(b))] = 1; });
    if (Object.keys(states).length > 1) return null;     // outlets in several states: this state needs its own rate
    return l.bp != null ? l : null;
  };
  function lqWord(cc) { return cc === 'IN' ? 'Liquor VAT' : 'Alcohol tax'; }
  SCREENS.taxes = function () {
    setTop('surface');
    var c = ctry(), sh = S.settings.shop || {}, t = S.settings.tax || {}, edit = can('settings') || can('menu');
    // 1. The shop's own tax
    // All bill and tax settings live here (owner 2 Jan 2027, moved from Business profile): tax type, prices with or
    // without tax, round-off, service charge, cashier discount limit, convenience fee and the last line on the bill.
    // Tax type and "prices include tax": owner, manager (settings) or menu keepers, as before. The bill settings
    // (charges, fees, discount limit, last line): only people who can change settings.
    var bill = can('settings'), dis = function (ok) { return ok ? '' : ' disabled'; };
    var main = '<section class="card tx-card"><h2 class="h2" style="margin:0">' + esc(c.tax) + ' and bill settings · ' + esc(countryName(ccode())) + '</h2>' +
      '<div class="tx-kv"><span>' + esc(c.taxId) + '</span><b>' + (sh.gstin ? esc(sh.gstin) : 'Not added') + '</b></div>' +
      '<form class="form" data-submit="taxMain" novalidate>' +
      (isIN() ? '<fieldset class="tx-set"><legend class="t1">GST type</legend>' +
        '<label class="tx-opt"><input type="radio" name="tx-regime" value="regular"' + (t.regime !== 'composition' ? ' checked' : '') + dis(edit) + '><span><b>Regular GST</b><em>CGST + SGST on bills. Most restaurants: 5%.</em></span></label>' +
        '<label class="tx-opt"><input type="radio" name="tx-regime" value="composition"' + (t.regime === 'composition' ? ' checked' : '') + dis(edit) + '><span><b>Composition</b><em>No GST added. Bills say Bill of supply.</em></span></label></fieldset>'
        : (bill ? taxRatesEditor() : '')) +
      '<label class="switchrow"><span class="grow"><span class="t1">Menu prices include ' + esc(c.tax) + '</span><span class="t2">Off: ' + esc(c.tax) + ' is added on top of the price</span></span>' +
        '<input type="checkbox" class="switch" id="tx-incl"' + (t.pricesIncludeTax ? ' checked' : '') + dis(edit) + '></label>' +
      '<label class="switchrow"><span class="grow"><span class="t1">Round the total to the nearest ' + CURSYM() + '1</span><span class="t2">Adds a round-off line.</span></span><input type="checkbox" class="switch" id="tx-round"' + (t.roundToRupee ? ' checked' : '') + dis(bill) + '></label>' +
      '<div class="row2">' + field('tx-sc', 'Service charge %', '<input class="input" id="tx-sc" inputmode="decimal" maxlength="5" value="' + (t.serviceChargeBp ? t.serviceChargeBp / 100 : '') + '" placeholder="Off"' + dis(bill) + '>', 'Must be optional by law.') +
      field('tx-limit', 'Cashier discount limit %', '<input class="input" id="tx-limit" inputmode="decimal" maxlength="5" value="' + ((t.cashierDiscountLimitBp || 0) / 100) + '"' + dis(bill) + '>', 'More than this needs the manager PIN.') + '</div>' +
      '<div class="row2">' + field('tx-lg', 'Convenience fee %', '<input class="input" id="tx-lg" inputmode="decimal" maxlength="4" value="' + (t.largeBillBp ? t.largeBillBp / 100 : '') + '" placeholder="Off"' + dis(bill) + '>', 'Of the total with ' + esc(taxWord()) + '. Empty = off.') +
      field('tx-lgabove', 'When the bill total (with ' + esc(taxWord()) + ') is more than ' + CURSYM(), '<input class="input" id="tx-lgabove" inputmode="decimal" maxlength="9" value="' + E.paiseToDecimal(t.largeBillAbovePaise || 200000).replace(/\.00$/, '') + '"' + dis(bill) + '>', 'Mention it on your menu.') + '</div>' +
      field('tx-footer', 'Last line on the bill', '<input class="input" id="tx-footer" maxlength="80" value="' + esc((S.settings.print || {}).footer || '') + '"' + dis(bill) + '>') +
      (edit ? '<span class="err" id="tx-err" role="alert"></span><button class="btn btn-primary block">Save</button>' : '') + '</form>' +
      (bill ? '<button type="button" class="btn btn-outline block" data-act="billDesign">Bill design: paper size, what prints, your own layout</button>' : '') +
      '<button type="button" class="link" data-act="goto" data-arg="shop">Change ' + esc(c.taxId) + ' in Business profile</button></section>';
    // 2. Alcohol and liquor tax, per state
    var r = lqRates(), here = lqHereKey(), ccs = taxCountries(), secs = S.categories.filter(function (x) { return x.alcohol; });
    var pickCc = UI.txCc && ccs.indexOf(UI.txCc) >= 0 ? UI.txCc : ccs[0], lst = TAX_STATES[pickCc] || [];
    var saved = ccs.map(function (cc) {
      var rows = Object.keys(r).filter(function (k) { return k.split('|')[0] === cc; }).sort().map(function (k) {
        var st = k.split('|')[1] || 'Whole country';
        return '<li class="tx-row' + (k === here ? ' tx-here' : '') + '"><span><b>' + esc(st) + '</b>' + (k === here ? '<em>This ' + esc(oword()) + '</em>' : '') + '</span><b class="tx-pc">' + (r[k] / 100) + '%</b>' +
          (edit ? '<button type="button" class="link danger" data-act="taxLqDel" data-arg="' + esc(k) + '" aria-label="Remove ' + esc(st) + '">Remove</button>' : '') + '</li>';
      }).join('');
      return rows ? (ccs.length > 1 ? '<h3 class="tx-cc">' + esc(countryName(cc)) + '</h3>' : '') + '<ul class="tx-list">' + rows + '</ul>' : '';
    }).join('');
    var defSt = (here.split('|')[0] === pickCc ? here.split('|')[1] : '') || '';
    var form = edit ? '<form class="form" data-submit="taxLq" novalidate><div class="row2">' +
      (ccs.length > 1 ? field('tl-cc', 'Country', '<select class="input" id="tl-cc" data-ch="taxCc">' + ccs.map(function (cc) { return '<option value="' + cc + '"' + (cc === pickCc ? ' selected' : '') + '>' + esc(countryName(cc)) + '</option>'; }).join('') + '</select>') : '') +
      field('tl-st', stateWord(pickCc), lst.length ? '<select class="input" id="tl-st">' + lst.map(function (x) { return '<option' + (x === defSt ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>'
        : '<input class="input" id="tl-st" maxlength="40" value="' + esc(defSt) + '" placeholder="' + esc(stateWord(pickCc)) + '">') +
      field('tl-rate', lqWord(pickCc) + ' %', '<input class="input" id="tl-rate" inputmode="decimal" maxlength="6" placeholder="Ask your accountant">') + '</div>' +
      '<span class="err" id="tl-err" role="alert"></span><button class="btn btn-outline">Save rate</button></form>' : '';
    var lq = '<section class="card tx-card"><h2 class="h2" style="margin:0">Alcohol and liquor tax</h2>' +
      '<p class="t2" style="margin:0">' + (secs.length ? 'Alcohol sections: <b>' + secs.map(function (x) { return esc(x.name); }).join(', ') + '</b>. ' : 'Selling beer, wine or spirits? In Menu, tap a section name and switch on <b>Alcohol (liquor) section</b>. ') +
        (isIN() ? 'Liquor has no GST in India. Each state charges its own VAT.' : 'Each ' + esc(stateWord(ccode()).toLowerCase()) + ' can have its own rate.') + '</p>' +
      (saved || '<p class="empty" style="margin:0">No rate yet.</p>') + form +
      '<p class="hint" style="margin:0">Rates change. Check the current rate with your accountant or excise office. Each bill uses the rate for the ' + esc(stateWord(ccode()).toLowerCase()) + ' of its ' + esc(oword()) + '.</p></section>';
    return '<div class="screen">' + banner() + '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Taxes</h1></div>' +
      '<div class="content tx-wrap">' + main + lq + '</div></div>';
  };
  CH.taxCc = function (el) { UI.txCc = el.value; render(); };
  SUB.taxMain = function (form) {
    if (!(can('settings') || can('menu'))) return toast('Only the owner or a manager can change tax.');
    var val = function (id) { var el = form.querySelector('#' + id); return el ? el.value.trim() : ''; };
    var e = document.getElementById('tx-err'), bad = function (id, m) { if (e) e.textContent = m; var f = form.querySelector('#' + id); if (f) try { f.focus(); } catch (x) {} };
    if (e) e.textContent = '';
    var bill = can('settings'), t = S.settings.tax = S.settings.tax || {}, rg = form.querySelector('input[name="tx-regime"]:checked');
    var newRates = null, sc, lg, lgAbove, lim;
    if (bill) {
      if (!isIN() && form.querySelector('#tr-count')) {
        newRates = S.taxRates.filter(function (r) { return r.id === 'none'; });
        var n = +(val('tr-count') || 0);
        for (var ti = 0; ti < n; ti++) {
          var tn = val('tr-name-' + ti), tp = val('tr-pct-' + ti), tid = val('tr-id-' + ti);
          if (!tid && !tn && tp === '') continue;
          var bp = tp === '' ? 0 : E.parsePercentBp(tp);
          if (!tn) return bad('tr-name-' + ti, 'Give each tax rate a name, like ' + ctry().tax + '.');
          if (bp == null || bp > 5000) return bad('tr-pct-' + ti, tn + ': type a rate from 0 to 50%, like 8.25.');
          newRates.push({ id: tid || ('tx' + uid().slice(0, 8)), name: tn + ' ' + E.percentLabel(bp), components: bp ? [{ code: tn, bp: bp }] : [] });
        }
      }
      sc = val('tx-sc') === '' ? 0 : E.parsePercentBp(val('tx-sc'));
      if (sc == null || sc > 2500) return bad('tx-sc', 'Service charge: type a percent from 0 to 25, or leave it empty.');
      lim = E.parsePercentBp(val('tx-limit'));
      if (lim == null || lim > 10000) return bad('tx-limit', 'Cashier discount limit: type a percent from 0 to 100.');
      lg = val('tx-lg') === '' ? 0 : E.parsePercentBp(val('tx-lg'));
      if (lg == null || lg > 1000) return bad('tx-lg', 'Convenience fee: type a percent from 0 to 10, like 0.4, or leave it empty.');
      lgAbove = E.parseRupees(val('tx-lgabove') || '0');
      if (lgAbove == null || lgAbove < 0) return bad('tx-lgabove', 'Type the amount' + inCur() + ', like 2000.');
    }
    if (isIN() && rg) t.regime = rg.value === 'composition' ? 'composition' : 'regular';
    t.pricesIncludeTax = !!form.querySelector('#tx-incl').checked;
    if (bill) {
      if (newRates) S.taxRates = newRates;
      t.roundToRupee = !!form.querySelector('#tx-round').checked;
      t.serviceChargeBp = sc; t.cashierDiscountLimitBp = lim; t.largeBillBp = lg; t.largeBillAbovePaise = lgAbove;
      S.settings.print = S.settings.print || {}; S.settings.print.footer = val('tx-footer').slice(0, 80);
    }
    persist([kvOp('settings')].concat(newRates ? [kvOp('taxRates')] : []).concat([auditOp('Tax settings changed', (isIN() ? 'GST type ' + t.regime + ', ' : '') + (t.pricesIncludeTax ? 'prices include tax' : 'tax added on top') +
      (bill ? ', service charge ' + E.percentLabel(t.serviceChargeBp || 0) + ', convenience fee ' + E.percentLabel(t.largeBillBp || 0) + ', discount limit ' + E.percentLabel(t.cashierDiscountLimitBp || 0) : ''))]));
    render(); toast('Saved. New bills use it.');
  };
  SUB.taxLq = function (form) {
    if (!(can('settings') || can('menu'))) return toast('Only the owner or a manager can change the liquor tax.');
    var e = document.getElementById('tl-err'), ccEl = form.querySelector('#tl-cc'), cc = ccEl ? ccEl.value : taxCountries()[0];
    if (taxCountries().indexOf(cc) < 0) { if (e) e.textContent = 'Choose a country.'; return; }
    var st = form.querySelector('#tl-st').value.trim().slice(0, 40), tx = form.querySelector('#tl-rate').value.trim(), n = Number(tx);
    var lst = TAX_STATES[cc];
    if (lst && lst.indexOf(st) < 0) { if (e) e.textContent = 'Choose the ' + stateWord(cc).toLowerCase() + ' from the list.'; return; }
    if (!st) { if (e) e.textContent = 'Type the ' + stateWord(cc).toLowerCase() + '.'; return; }
    if (!tx || !(n >= 0 && n <= 100) || Math.round(n * 100) !== n * 100) { if (e) e.textContent = 'Type the % like 5 or 22.5 (0 to 100).'; return; }
    var l = S.settings.liquor = S.settings.liquor || {}, r = l.rates = lqRates(), k = lqKey(cc, st), old = r[k];
    r[k] = Math.round(n * 100);
    // The main state keeps the old single fields filled, so older parts and backups keep working.
    if (l.bp == null || k === lqKey(ccode(), l.region || (S.settings.shop && S.settings.shop.state) || '')) { l.bp = r[k]; l.region = st; }
    persist([kvOp('settings'), auditOp('Liquor tax changed', countryName(cc) + ', ' + st + ': ' + (old != null ? old / 100 + '% to ' : '') + n + '%')]);
    render(); toast(lqWord(cc) + ' for ' + st + ' saved: ' + n + '%.');
  };
  ACT.taxLqDel = function (el) {
    if (!(can('settings') || can('menu'))) return toast('Only the owner or a manager can change the liquor tax.');
    var k = el.dataset.arg, l = S.settings.liquor || {}, r = l.rates = lqRates();
    if (r[k] == null) return;
    var old = r[k]; delete r[k];
    if (k === lqKey(ccode(), l.region || (S.settings.shop && S.settings.shop.state) || '')) { var rest = Object.keys(r).filter(function (x) { return x.split('|')[0] === ccode(); })[0]; l.bp = rest ? r[rest] : null; l.region = rest ? rest.split('|')[1] : ''; }
    persist([kvOp('settings'), auditOp('Liquor tax removed', k.split('|').join(', ') + ': ' + old / 100 + '%')]);
    render(); toast('Rate removed.');
  };
  MORE_COLOURS.taxes = 'rgb(220 38 38)';

  // ---------- PIN typed right inside the sign-in card (owner request 18 Dec 2026, 10 pm) ----------
  // Computers, laptops and tablets: tapping a name no longer opens a pop-up. A PIN box with dots and a number pad opens
  // just below that name, in the same card. Phones keep the PIN sheet (with the same number pad).
  // The check itself is the same SUB.staffPin as before (hash, tries, outlet, attendance lock, owner monthly rule);
  // only where it is shown changes. UI.sheet is set to an "inline" marker during the check so that code runs unchanged.
  var renderSheetBase = renderSheet;
  renderSheet = function (first) { if (UI.sheet && UI.sheet.inline) { if (UI.sheet.state && UI.sheet.state.msg) sheetErr(UI.sheet.state.msg); return; } return renderSheetBase(first); };
  var sheetErrBase = sheetErr;
  sheetErr = function (msg) {
    if (UI.sheet && UI.sheet.inline) {
      UI.sheet = null;
      var el = document.querySelector('.ks-pinbox #sheet-err'); if (el) el.textContent = msg || '';
      var inp = document.getElementById('sp-pin'); if (inp) { inp.value = ''; UI.ksPinVal = ''; ksDotsNow(); try { inp.focus({ preventScroll: true }); } catch (e) {} }
      var box = document.querySelector('.ks-pinbox'); if (box) { box.classList.remove('ks-shake'); void box.offsetWidth; box.classList.add('ks-shake'); }
      return;
    }
    return sheetErrBase(msg);
  };
  function ksInline() { return UI.screen === 'signin' && !ksPhone(); }
  function ksDots(n) {
    var len = Math.max(4, Math.min(6, n));
    var d = ''; for (var i = 0; i < len; i++) d += '<i class="' + (i < n ? 'on' : '') + '"></i>';
    return d;
  }
  function ksDotsNow() {
    var inp = document.getElementById('sp-pin'), box = document.querySelector('.ks-dots');
    if (inp && box) box.innerHTML = ksDots(inp.value.length);
  }
  function ksPinBox(id) {
    var who = staffById(id); if (!who) return '';
    var v = String(UI.ksPinVal || '');
    return '<form class="ks-pinbox" data-submit="ksPin" data-id="' + esc(id) + '" novalidate>' +
      '<label class="ks-pinlab" for="sp-pin">PIN for ' + esc(who.name) + '</label>' +
      '<input class="input ks-pinin" id="sp-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" placeholder="••••" value="' + esc(v) + '">' +
      '<span class="err" id="sheet-err" role="alert"></span>' +
      '<button class="btn btn-primary block" type="submit">Sign in</button></form>';
  }
  // Put the box under the chosen name.
  var ksShellBase = ksShell;
  ksShell = function (title, sub, inner) {
    var ids = []; inner.replace(/data-act="staffPick" data-arg="([^"]+)"/g, function (m, id) { ids.push(id); return m; });
    if (UI.ksPin && ids.indexOf(UI.ksPin) < 0) { UI.ksPin = null; UI.ksPinVal = ''; }
    if (!UI.ksPin && ids.length === 1 && !UI.ksPinClosed) UI.ksPin = ids[0];   // one name: open straight away
    if (UI.ksPin) {
      var re = new RegExp('(<button[^>]*data-act="staffPick" data-arg="' + UI.ksPin.replace(/[^\w-]/g, '') + '"[\\s\\S]*?<\\/button>)');
      inner = inner.replace(re, function (b) { return b.replace('<button', '<button aria-expanded="true"').replace(/class="/, 'class="ks-picked ') + ksPinBox(UI.ksPin); });
    }
    return ksShellBase(title, sub, inner);
  };
  var staffPickBase = ACT.staffPick;
  ACT.staffPick = function (el) {
    if (!ksInline()) return staffPickBase(el);
    var id = el.dataset.arg;
    if (UI.ksPin !== id) { UI.ksPin = id; UI.ksPinClosed = false; UI.ksPinVal = ''; render(); }
    setTimeout(function () { var i = document.getElementById('sp-pin'); if (i) try { i.focus({ preventScroll: true }); } catch (e) {} }, 30);
  };
  var signinWhoBase = ACT.signinWho;
  ACT.signinWho = function (el) { UI.ksPin = null; UI.ksPinVal = ''; UI.ksPinClosed = false; return signinWhoBase(el); };
  document.addEventListener('input', function (ev) {
    var t = ev.target; if (!t || t.id !== 'sp-pin' || !t.closest('.ks-pinbox')) return;
    t.value = t.value.replace(/\D/g, '').slice(0, 6); UI.ksPinVal = t.value; ksDotsNow();
  });
  SUB.ksPin = function (form) {
    var id = form.dataset.id, inp = form.querySelector('#sp-pin');
    if (!staffById(id)) return;
    if (!inp.value) { var e = form.querySelector('#sheet-err'); if (e) e.textContent = 'Type your PIN.'; return; }
    UI.sheet = { name: 'staffPin', args: { id: id }, state: {}, inline: true };
    var r = SUB.staffPin(form);
    // Signed in: forget the typed PIN.
    setTimeout(function () { if (UI.user) { UI.ksPin = null; UI.ksPinVal = ''; } if (UI.sheet && UI.sheet.inline && UI.user) UI.sheet = null; }, 1500);
    return r;
  };

  // ---------- Staff screen, arranged (owner request 18 Dec 2026, 10:37 pm) ----------
  // Two pages with a switch at the top: Team (people as square cards, an "Add a person" card) and Roles
  // (square role tiles, then that role's switches). "Add a person" also sits in the title bar.
  var staffArrBase = SCREENS.staff;
  SCREENS.staff = function () {
    var html = staffArrBase();
    if (!staffMode() || !can('staff')) return html;
    var tab = UI.staffTab === 'roles' ? 'roles' : 'team';
    var al = '', a = html.indexOf('<div class="card al-card">'), b = html.indexOf('<div class="plan-strip');
    if (a >= 0 && b > a) al = html.slice(a, b);
    var pl = curPlan(), n = loginStaff().length, full = n >= pl.users;
    var strip = '<div class="sf-plan' + (full ? ' full' : '') + '"><span><b>' + n + ' of ' + pl.users + ' users</b> · ' + esc(pl.name) + ' plan · ' + (full ? 'Plan is full' : (pl.users - n) + ' more can be added') + '</span>' +
      (can('settings') ? '<button type="button" class="link" data-act="goto" data-arg="plan">See plans</button>' : '') + '</div>';
    var cards = S.staff.map(function (st) {
      var me = UI.user && UI.user.id === st.id, rl = ROLE_LOOK[st.role] || ['user', '#64748B'];
      return '<div class="sf-card" style="--rk:' + rl[1] + '">' +
        '<button type="button" class="sf-open" data-act="personOpen" data-arg="' + st.id + '" aria-label="Details for ' + esc(st.name) + '">' +
          '<span class="sf-av" aria-hidden="true">' + esc(initials(st.name)) + '<i>' + ic(rl[0], 14, 2.4) + '</i></span>' +
          '<b class="sf-nm">' + esc(st.name) + (me ? ' (you)' : '') + '</b><span class="sf-role">' + jobText(st) + '</span></button>' +
        '<div class="sf-acts"><button type="button" class="link" data-act="personOpen" data-arg="' + st.id + '">Details</button>' +
        (me ? '' : '<button type="button" class="link danger" data-act="staffRemove" data-arg="' + st.id + '" aria-label="Remove ' + esc(st.name) + '">Remove</button>') + '</div></div>';
    }).join('');
    var addCard = '<button type="button" class="sf-card sf-add" data-act="staffAdd"' + (full ? ' disabled' : '') + '><span class="sf-plus" aria-hidden="true">' + ic('plus', 28, 2.4) + '</span><b>Add a person</b><span class="sf-role">' + (full ? 'Plan is full' : 'Name, role and PIN') + '</span></button>';
    var tabs = '<div class="sf-tabs" role="tablist" aria-label="Staff pages">' +
      '<button type="button" role="tab" aria-selected="' + (tab === 'team') + '" data-act="staffTab" data-arg="team">' + ic('userplus', 18, 2.2) + 'Team <em>' + S.staff.length + '</em></button>' +
      '<button type="button" role="tab" aria-selected="' + (tab === 'roles') + '" data-act="staffTab" data-arg="roles">' + ic('lock', 18, 2.2) + 'What each role can see</button></div>';
    var body = tab === 'team'
      // Plan strip, the note and the top + button removed (owner 20 Dec 2026). "Plan is full" still shows on the Add card.
      // Attendance lock card removed; Add a person is one bar fixed at the bottom (owner 20 Dec 2026, 9:54 pm).
      ? '<div class="sf-grid">' + cards + '</div>' + (can('staff') ? '<div class="sf-addbar"><button type="button" class="sf-addbtm" data-act="staffAdd"' + (full ? ' disabled' : '') + '>' + ic('plus', 22, 2.6) + (full ? 'Plan is full' : 'Add a person') + '</button></div>' : '')
      : '<div class="sf-roles">' + roleAccessHtml() + '</div>';
    return '<div class="screen">' + banner() +
      '<div class="topbar sf-top"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Staff</h1>' +
      '</div>' +
      '<div class="content sf-wrap">' + tabs + body + '</div></div>';
  };
  ACT.staffTab = function (el) { UI.staffTab = el.dataset.arg === 'roles' ? 'roles' : 'team'; render(); };

  // ---------- Role switches in sections (owner request 18 Dec 2026, 10:44 pm) ----------
  // Same switches, grouped so the owner finds them fast; each section has "All on" / "All off".
  var PERM_GROUPS = [
    ['Selling', 'plus', ['home', 'sell', 'kot', 'takeaway', 'tables', 'kitchen']],
    ['Money', 'cash', ['collect', 'discount', 'void', 'credit', 'expenses']],
    ['Bills and reports', 'chart', ['bills', 'billsToday', 'reports', 'online']],
    ['Shop control', 'gear', ['menu', 'staff', 'settings', 'backup']]
  ];
  var roleAccessBase = roleAccessHtml;
  roleAccessHtml = function () {
    var html = roleAccessBase();
    var rows = {}, re = /<button type="button" class="li ra-row" data-act="permToggle" data-arg="([^"]+)"[\s\S]*?<\/button>/g, m;
    while ((m = re.exec(html))) rows[m[1]] = m[0];
    var p0 = html.indexOf('<div class="panel">'), p1 = html.indexOf('</div>', p0);
    if (p0 < 0 || !Object.keys(rows).length) return html;
    var mine = isOwner(), used = {};
    var secs = PERM_GROUPS.map(function (g) {
      var keys = g[2].filter(function (k) { return rows[k]; }); if (!keys.length) return '';
      keys.forEach(function (k) { used[k] = 1; });
      var onN = keys.filter(function (k) { return rows[k].indexOf('aria-checked="true"') >= 0; }).length;
      return '<section class="ra-sec"><header><span class="ra-sic" aria-hidden="true">' + ic(g[1], 18, 2.2) + '</span><b>' + g[0] + '</b><em>' + onN + ' of ' + keys.length + ' on</em>' +
        (mine ? '<span class="ra-all"><button type="button" data-act="permGroup" data-arg="' + g[0] + '|1"' + (onN === keys.length ? ' disabled' : '') + '>All on</button><button type="button" data-act="permGroup" data-arg="' + g[0] + '|0"' + (!onN ? ' disabled' : '') + '>All off</button></span>' : '') +
        '</header><div class="panel">' + keys.map(function (k) { return rows[k]; }).join('') + '</div></section>';
    }).join('');
    var rest = Object.keys(rows).filter(function (k) { return !used[k]; });
    if (rest.length) secs += '<section class="ra-sec"><header><b>Other</b></header><div class="panel">' + rest.map(function (k) { return rows[k]; }).join('') + '</div></section>';
    return html.slice(0, p0) + '<div class="ra-secs">' + secs + '</div>' + html.slice(p1 + 6);
  };
  ACT.permGroup = function (el) {
    if (!isOwner()) return toast('Only the owner can change what each role can see.');
    var p = el.dataset.arg.split('|'), g = PERM_GROUPS.filter(function (x) { return x[0] === p[0]; })[0], on = p[1] === '1';
    if (!g) return;
    var r = ['manager', 'cashier', 'waiter', 'kitchen'].indexOf(UI.permRole) >= 0 ? UI.permRole : 'cashier';
    var shown = PERM_INFO.map(function (x) { return x[0]; }).filter(function (k) { return !((k === 'kot' || k === 'kitchen') && !kitchenOn()) && !(k === 'takeaway' && !tablesOn()); });
    var cur = rolePerms(r).slice();
    g[2].forEach(function (k) {
      if (shown.indexOf(k) < 0) return;
      if (k === 'takeaway') { var off = S.settings.takeawayOff = S.settings.takeawayOff || {}; off[r] = !on; return; }
      var i = cur.indexOf(k); if (on && i < 0) cur.push(k); if (!on && i >= 0) cur.splice(i, 1);
    });
    S.settings.rolePerms = S.settings.rolePerms || {}; S.settings.rolePerms[r] = cur;
    persist([kvOp('settings'), auditOp('Role access changed', ROLE_LABEL[r] + ': ' + g[0] + ' all ' + (on ? 'on' : 'off'))]);
    render(); toast(ROLE_LABEL[r] + ': ' + g[0] + ' all ' + (on ? 'on' : 'off') + '.');
  };

  // ---------- Switches for one person (owner request 18 Dec 2026, 10:49 pm) ----------
  // Each person starts with their role's switches. The owner can turn any of them on or off just for that person
  // (st.permX = { key: true|false }). A switch set back to the role's value stops being personal.
  function rolePermOn(role, k) { return k === 'takeaway' ? !((S.settings.takeawayOff || {})[role]) : rolePerms(role).indexOf(k) >= 0; }
  function personPermOn(st, k) { var x = st && st.permX; return x && typeof x[k] === 'boolean' ? x[k] : rolePermOn(st.role, k); }
  function userPerms() {
    var st = UI.user && staffById(UI.user.id), base = rolePerms(UI.user.role).slice();
    if (!st || !st.permX || UI.user.role === 'owner') return base;
    Object.keys(st.permX).forEach(function (k) { if (k === 'takeaway') return; var i = base.indexOf(k); if (st.permX[k] && i < 0) base.push(k); if (!st.permX[k] && i >= 0) base.splice(i, 1); });
    return base;
  }
  can = function (p) {
    if (PERM_PLAN[p] && S.settings && typeof featOK === 'function' && !UI.cloud && effPlan().rank < planByCode(PERM_PLAN[p]).rank) return false;
    if ((p === 'kot' || p === 'kitchen') && !kitchenOn()) return false;
    if (p === 'tables' && !tablesOn()) return false;
    if (!staffMode()) return true;
    if (!UI.user) return false;
    var rp = userPerms();
    if (p === 'bills' && rp.indexOf('billsToday') >= 0) return true;
    if (p === 'billsAll') return rp.indexOf('bills') >= 0;
    return rp.indexOf(p) >= 0;
  };
  billsTodayOnly = function () {
    if (!staffMode() || !UI.user || UI.user.role === 'owner') return false;
    var rp = userPerms(); return rp.indexOf('billsToday') >= 0 && rp.indexOf('bills') < 0;
  };
  var canTakeawayBase = canTakeaway;
  canTakeaway = function () {
    var st = UI.user && staffById(UI.user.id);
    if (staffMode() && st && UI.user.role !== 'owner' && tablesOn() && st.permX && typeof st.permX.takeaway === 'boolean') return st.permX.takeaway;
    return canTakeawayBase();
  };
  function personPermsCard(st) {
    if (!st || st.role === 'owner' || st.role === 'member' || !isOwner()) return '';
    var shown = PERM_INFO.filter(function (pi) { return !((pi[0] === 'kot' || pi[0] === 'kitchen') && !kitchenOn()) && !(pi[0] === 'takeaway' && !tablesOn()); });
    var info = {}; shown.forEach(function (pi) { info[pi[0]] = pi; });
    var own = st.permX ? Object.keys(st.permX).filter(function (k) { return info[k]; }).length : 0;
    var secs = PERM_GROUPS.map(function (g) {
      var keys = g[2].filter(function (k) { return info[k]; }); if (!keys.length) return '';
      return '<section class="ra-sec"><header><span class="ra-sic" aria-hidden="true">' + ic(g[1], 18, 2.2) + '</span><b>' + g[0] + '</b></header><div class="panel">' + keys.map(function (k) {
        var on = personPermOn(st, k), mine = st.permX && typeof st.permX[k] === 'boolean';
        return '<button type="button" class="li ra-row" data-act="personPerm" data-arg="' + st.id + '|' + k + '" role="switch" aria-checked="' + on + '">' +
          '<span class="aic" aria-hidden="true">' + ic(info[k][1], 20) + '</span><span class="grow"><span class="t1">' + info[k][2] + '</span>' +
          (mine ? '<span class="pp-own">Only for ' + esc(st.name.split(' ')[0]) + ' · ' + ROLE_LABEL[st.role] + ' is ' + (rolePermOn(st.role, k) ? 'on' : 'off') + '</span>' : '') + '</span>' +
          '<span class="sw' + (on ? ' on' : '') + '" aria-hidden="true"><i></i></span></button>';
      }).join('') + '</div></section>';
    }).join('');
    return '<div class="card pp-card"><h2 class="h2" style="margin:0">What ' + esc(st.name) + ' can see</h2>' +
      '<p class="t2" style="margin:0">Starts the same as every ' + ROLE_LABEL[st.role] + '. Change a switch here for ' + esc(st.name.split(' ')[0]) + ' only.' + (own ? ' <b>' + own + ' own ' + (own === 1 ? 'setting' : 'settings') + '.</b>' : '') + '</p>' +
      '<div class="ra-secs">' + secs + '</div>' +
      (own ? '<button type="button" class="btn btn-soft block" data-act="personPermReset" data-arg="' + st.id + '">Back to the standard ' + ROLE_LABEL[st.role] + ' access</button>' : '') + '</div>';
  }
  var personPermBase = SCREENS.person;
  SCREENS.person = function () {
    var html = personPermBase(), card = personPermsCard(staffById(UI.personId));
    if (!card) return html;
    var i = html.lastIndexOf('</div></div>');
    return i > 0 ? html.slice(0, i) + card + html.slice(i) : html + card;
  };
  ACT.personPerm = function (el) {
    if (!isOwner()) return toast('Only the owner can change this.');
    var p = el.dataset.arg.split('|'), st = staffById(p[0]), k = p[1];
    if (!st || st.role === 'owner' || !PERM_INFO.some(function (x) { return x[0] === k; })) return;
    var on = !personPermOn(st, k), x = st.permX = st.permX || {};
    if (on === rolePermOn(st.role, k)) delete x[k]; else x[k] = on;
    if (!Object.keys(x).length) delete st.permX;
    var info = PERM_INFO.filter(function (q) { return q[0] === k; })[0];
    persist([kvOp('staff'), auditOp('Person access changed', st.name + ': ' + info[2] + (on ? ' on' : ' off'))]);
    render();
  };
  ACT.personPermReset = function (el) {
    if (!isOwner()) return;
    var st = staffById(el.dataset.arg); if (!st) return;
    delete st.permX;
    persist([kvOp('staff'), auditOp('Person access reset', st.name + ': back to ' + ROLE_LABEL[st.role])]);
    render(); toast(st.name + ' is back to the standard ' + ROLE_LABEL[st.role] + ' access.');
  };
  // Team cards show when someone has their own settings.
  var staffCardsBase = SCREENS.staff;
  SCREENS.staff = function () {
    var html = staffCardsBase();
    (S.staff || []).forEach(function (st) {
      if (!st.permX || !Object.keys(st.permX).length) return;
      html = html.replace('data-act="personOpen" data-arg="' + st.id + '" aria-label="Details for ' + esc(st.name) + '">', 'data-act="personOpen" data-arg="' + st.id + '" aria-label="Details for ' + esc(st.name) + '"><span class="pp-tag">Own access</span>');
    });
    return html;
  };

  ACT.histOweMore = function () { UI.histOweOpen = !UI.histOweOpen; render(); };

  // ---------- Staff details: intro on top, then three pages (owner request 18 Dec 2026, 11:49 pm) ----------
  // Intro: photo circle, name, role, today's attendance, sign-in and access at a glance, and Call / WhatsApp / Edit.
  // Pages: Profile (personal details, work and pay, sign-in, tips) · Attendance and pay (month, work done, salary) · Access (switches).
  var personOrderBase = SCREENS.person;
  SCREENS.person = function () {
    var html = personOrderBase(), st = staffById(UI.personId);
    if (!st || typeof document === 'undefined') return html;
    var tpl = document.createElement('template'); tpl.innerHTML = html;
    var content = tpl.content.querySelector('.screen > .content') || tpl.content.querySelector('.content');
    if (!content) return html;
    var kids = Array.prototype.slice.call(content.children), take = function (fn) { var i = kids.findIndex(fn); return i < 0 ? null : kids.splice(i, 1)[0]; };
    var h = function (el) { var x = el.querySelector('h2'); return x ? x.textContent.trim() : ''; };
    var pf = take(function (el) { return el.classList.contains('pf-card'); });
    var workPay = take(function (el) { return /^Work and pay/.test(h(el)); });
    var signin = take(function (el) { return el.classList.contains('pw-card') || /^Sign-in/.test(h(el)); });
    var tips = take(function (el) { return el.classList.contains('tip-card'); });
    var month = take(function (el) { return el.classList.contains('btnrow'); });
    var workM = take(function (el) { return /^Work in /.test(h(el)); });
    var salary = take(function (el) { return /^Salary/.test(h(el)); });
    var access = take(function (el) { return el.classList.contains('pp-card'); });
    var editBtn = pf && pf.querySelector('button[data-act]');
    if (pf) { var top = pf.querySelector('.pf-top'); if (top) top.remove(); }
    // Intro
    var rl = ROLE_LOOK[st.role] || ['user', '#64748B'], tk = todayKey();
    var sesNow = typeof attSesNow === 'function' ? attSesNow() : null, mk = sesNow && attMark(st.id, tk, sesNow);
    var attW = st.role === 'owner' || st.role === 'member' ? '' : mk ? ({ p: 'Present', a: 'Absent', l: 'On leave' })[mk.st] || '' : 'Not marked';
    var chips = [];
    if (attW) chips.push('<span class="pi-chip pi-' + (mk ? mk.st : 'n') + '">' + attW + ' · ' + attSesWord(sesNow) + '</span>');
    if (st.role !== 'member') chips.push('<span class="pi-chip">' + (st.pwHash ? 'Signs in with PIN and password' : 'Signs in with PIN') + '</span>');
    else chips.push('<span class="pi-chip">No login</span>');
    if (st.permX && Object.keys(st.permX).length) chips.push('<span class="pi-chip pi-own">Own access</span>');
    var ph = st.mobile ? telOf(st.mobile).replace(/\D/g, '') : '';   // with the right country code (19 Dec 2026)
    var acts = (ph ? '<a class="pi-act pi-call" href="tel:+' + ph + '">' + ic('device', 20, 2.2) + '<span>Call</span></a><a class="pi-act pi-wa" href="https://wa.me/' + ph + '" target="_blank" rel="noopener">' + ic('send', 20, 2.2) + '<span>WhatsApp</span></a>' : '') +
      // Third button: Change PIN (owner 19 Dec 2026). Edit stays on the Personal details card. Team members without a login keep Edit.
      (st.role !== 'member' && workPay && workPay.querySelector('[data-act="pinReset"]') ? '<button type="button" class="pi-act pi-edit" data-act="pinReset">' + ic('lock', 20, 2.2) + '<span>Change PIN</span></button>'
        : editBtn ? '<button type="button" class="pi-act pi-edit" data-act="' + editBtn.getAttribute('data-act') + '" data-arg="' + esc(editBtn.getAttribute('data-arg') || '') + '">' + ic('pencil', 20, 2.2) + '<span>Edit</span></button>' : '');
    var joined = st.joinedOn ? rpKeyDate(st.joinedOn, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    var intro = '<section class="pi-card" style="--rk:' + rl[1] + '"><div class="pi-top"><span class="pi-av" aria-hidden="true">' + esc(initials(st.name)) + '<i>' + ic(rl[0], 14, 2.4) + '</i></span>' +
      '<span class="pi-who"><b>' + esc(st.name) + (UI.user && UI.user.id === st.id ? ' (you)' : '') + '</b><em>' + jobText(st) + (joined ? ' · Joined ' + esc(joined) : '') + '</em></span></div>' +
      '<div class="pi-chips">' + chips.join('') + '</div>' + (acts ? '<div class="pi-acts">' + acts + '</div>' : '') + '</section>';
    // Pages
    var tabsList = [['profile', 'Profile', 'user'], ['work', 'Work and pay', 'calendar']];
    if (access) tabsList.push(['access', 'Access', 'lock']);
    var tab = tabsList.some(function (x) { return x[0] === UI.personTab; }) ? UI.personTab : 'profile';
    var tabs = '<div class="sf-tabs pi-tabs" role="tablist" aria-label="Details pages">' + tabsList.map(function (x) {
      return '<button type="button" role="tab" aria-selected="' + (tab === x[0]) + '" data-act="personTab" data-arg="' + x[0] + '">' + ic(x[2], 18, 2.2) + x[1] + '</button>'; }).join('') + '</div>';
    // Soft colour per section (owner 18 Dec 2026): a tinted icon badge before each heading and a coloured top edge.
    [[pf, 'blue', 'user'], [workPay, 'violet', 'briefcase'], [signin, 'amber', 'lock'], [tips, 'green', 'qr'], [workM, 'teal', 'calendar'], [salary, 'green', 'cash'], [access, 'rose', 'lock']].forEach(function (x) {
      if (!x[0]) return; x[0].classList.add('pc-card', 'pc-' + x[1]);
      var h2 = x[0].querySelector('h2'); if (h2 && !h2.querySelector('.pc-ic')) h2.insertAdjacentHTML('afterbegin', '<span class="pc-ic" aria-hidden="true">' + ic(x[2], 18, 2.2) + '</span>');
    });
    var pick = { profile: [pf, workPay, signin, tips].concat(kids), work: [month, workM, salary], access: [access] }[tab];
    var out = '<div class="pi-wrap">' + intro + tabs + '<div class="pi-page">' + pick.filter(Boolean).map(function (el) { return el.outerHTML; }).join('') + '</div></div>';
    while (content.firstChild) content.removeChild(content.firstChild);
    var holder = document.createElement('template'); holder.innerHTML = out; content.appendChild(holder.content);
    var wrap = document.createElement('div'); wrap.appendChild(tpl.content.cloneNode(true));
    return wrap.innerHTML;
  };
  ACT.personTab = function (el) { UI.personTab = el.dataset.arg; render(); try { window.scrollTo(0, 0); } catch (e) {} };
  var personOpenTab = ACT.personOpen;
  ACT.personOpen = function (el) { UI.personTab = 'profile'; return personOpenTab(el); };

  // Orders on computers and tablets: no "Orders" title row; the top bar already shows Orders (owner 19 Dec 2026).
  var ordersTitleBase = SCREENS.orders;
  SCREENS.orders = function () {
    var h = ordersTitleBase();
    var dv = document.documentElement.getAttribute('data-dv');   // iPads and tablets too, not only computers
    if (dv === 'phone' || (!dv && (window.innerWidth || 390) < 768)) return h;
    return h.replace(/<div class="topbar[^"]*">[\s\S]*?<\/h1>[\s\S]*?<\/div>/, '');
  };

  // ---------- Attendance as a simple register (owner request 19 Dec 2026, 12:35 am) ----------
  // One page like an office attendance sheet:
  //   numbers at the top (present, absent, leave, not marked) · one table: person × Morning / Afternoon / Evening ·
  //   a Save bar for the round that is open now. The owner picks another day from one "Day" box (last 3 working days).
  //   A cell can be changed only when the time rules allow it (attWhyNot); otherwise it shows a coloured badge.
  //   Phones: one round at a time (round buttons on top), other rounds as small dots beside each name.
  // Cash shift moves to its own tab on the same page.
  var AO_W = { p: 'Present', a: 'Absent', l: 'Leave' };
  function attOrg() {
    var tk = todayKey(), ppl = attPeople();
    if (!ppl.length) return '<div class="card"><h2 class="h2" style="margin:0">Add your team first</h2><p class="t2" style="margin:0">Then mark attendance here, three times a day.</p>' +
      (can('staff') ? '<button class="btn btn-primary block" data-act="goto" data-arg="staff">' + ic('userplus', 20) + 'Add staff</button>' : '') + '</div>';
    var days = [tk].concat(isOwner() ? attEditDays() : []);
    var day = UI.attEdit && days.indexOf(UI.attEdit) >= 0 ? UI.attEdit : tk;
    UI.attDay = day;
    var ses = attSesFor(day), now = attSesNow(), nowI = day === tk ? ses.indexOf(now) : ses.length - 1;
    var col = UI.attCol && ses.indexOf(UI.attCol) >= 0 && ses.indexOf(UI.attCol) <= nowI ? UI.attCol : ses[Math.max(0, nowI)];
    // Day summary
    var c = { p: 0, a: 0, l: 0, n: 0 };
    ppl.forEach(function (st) {
      var ms = ses.map(function (x) { var m = attMark(st.id, day, x); return m ? m.st : ''; });
      if (ms.indexOf('p') >= 0) c.p++; else if (ms.indexOf('l') >= 0) c.l++; else if (ms.indexOf('a') >= 0) c.a++; else c.n++;
    });
    // The four boxes are buttons (owner 19 Dec 2026): tap one to show only those people and mark them; tap again for everyone.
    var flt = UI.attFlt && UI.attFlt !== 'all' ? UI.attFlt : '';
    var kpi = function (k, n, w) { return '<button type="button" class="ao-k ao-k-' + k + (flt === k ? ' on' : '') + '" data-act="attFlt" data-arg="' + k + '" aria-pressed="' + (flt === k) + '"><b>' + n + '</b><span>' + w + '</span><em>' + (flt === k ? 'Showing · tap for all' : 'Tap to see') + '</em></button>'; };
    var dayState = function (st) { var ms = ses.map(function (x) { var m = attMark(st.id, day, x); return m ? m.st : ''; }); return ms.indexOf('p') >= 0 ? 'p' : ms.indexOf('l') >= 0 ? 'l' : ms.indexOf('a') >= 0 ? 'a' : 'n'; };
    var dayPick = days.length > 1 ? '<label class="ao-day"><span>Day</span><select data-ch="attDayPick" aria-label="Day">' + days.map(function (d) {
      return '<option value="' + d + '"' + (d === day ? ' selected' : '') + '>' + (d === tk ? 'Today, ' : '') + rpKeyDate(d, { weekday: 'short', day: 'numeric', month: 'short' }) + '</option>'; }).join('') + '</select></label>'
      : '<span class="ao-dayx">' + rpKeyDate(day, { weekday: 'long', day: 'numeric', month: 'long' }) + '</span>';
    var head = '<div class="ao-head"><div><h2 class="h2" style="margin:0">Attendance register</h2><p class="t2" style="margin:2px 0 0">' +
      (day === tk ? 'Mark the round that is open now. Each round is saved once.' : 'Editing an earlier day. Changing a mark asks for a reason.') + '</p></div>' + dayPick + '</div>' +
      '<div class="ao-kpis">' + kpi('p', c.p, 'Present') + kpi('a', c.a, 'Absent') + kpi('l', c.l, 'On leave') + kpi('n', c.n, 'Not marked') + '</div>';
    // Round header cells (also the round buttons on phones)
    var rstate = function (x, i) { var sv = attSaved(day, x); return sv ? 'Saved' : (day === tk && i > nowI) ? 'Later' : (day === tk && i === nowI) ? 'Open now' : 'Not saved'; };
    var colHead = ses.map(function (x, i) {
      var st = rstate(x, i), later = st === 'Later';
      return '<button type="button" class="ao-rh' + (x === col ? ' on' : '') + (later ? ' later' : '') + '" data-act="attColPick" data-arg="' + x + '"' + (later ? ' disabled' : '') + '>' +
        '<b>' + attSesWord(x) + '</b><em>' + ATT_HOURS[x] + '</em><i class="ao-rs ao-rs-' + st.replace(/\s/g, '').toLowerCase() + '">' + st + '</i></button>';
    }).join('');
    // Rows
    var shown = flt ? ppl.filter(function (st) { return dayState(st) === flt; }) : ppl;
    var rows = shown.map(function (st) {
      var self = st.id === UI.user.id, off = offDay(st, day);
      var cells = ses.map(function (x, i) {
        var m = attMark(st.id, day, x), v = m ? m.st : '';
        var okEdit = !self && attCanMark(st) && !attLocked(st.id, day) && !attWhyNot(day, x) && !(attSaved(day, x) && !isOwner());
        var inner;
        if (okEdit) inner = '<span class="ao-seg" role="group" aria-label="' + esc(st.name) + ', ' + attSesWord(x) + '">' + ['p', 'a', 'l'].map(function (k) {
          return '<button type="button" class="ao-b ao-b-' + k + (v === k ? ' on' : '') + '" data-act="attPut" data-arg="' + st.id + '|' + day + '|' + x + '|' + k + '" aria-pressed="' + (v === k) + '" title="' + AO_W[k] + '">' + AO_W[k] + '</button>'; }).join('') + '</span>';
        else inner = '<span class="ao-badge ao-bd-' + (v || ((day === tk && i > nowI) ? 'later' : 'none')) + '">' + (v ? AO_W[v] : (day === tk && i > nowI) ? 'Later' : '—') + '</span>';
        return '<td class="ao-cell' + (x === col ? ' ao-cur' : '') + '">' + inner + '</td>';
      }).join('');
      var dots = ses.map(function (x) { var m = attMark(st.id, day, x); return '<i class="ad-dot ad-' + (m ? m.st : 'none') + '" title="' + attSesWord(x) + '"></i>'; }).join('');
      return '<tr><th scope="row"><span class="ao-who"><span class="ao-av" aria-hidden="true">' + esc(initials(st.name)) + '</span><span><b>' + esc(st.name) + (self ? ' (you)' : '') + '</b><em>' + jobText(st) + (off ? ' · ' + esc(off) : '') + (self || !attCanMark(st) ? ' · marked by the owner' : '') + '</em></span></span><span class="ao-mini" aria-hidden="true">' + dots + '</span></th>' + cells + '</tr>';
    }).join('');
    var table = '<div class="ao-rounds">' + colHead + '</div><div class="ao-tw"><table class="ao-t"><thead><tr><th scope="col">Person</th>' + ses.map(function (x) { return '<th scope="col" class="' + (x === col ? 'ao-cur' : '') + '">' + attSesWord(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + (rows || '<tr><td colspan="' + (ses.length + 1) + '" class="ao-empty">Nobody here. Tap the box again to see everyone.</td></tr>') + '</tbody></table></div>';
    // Save bar: the round open now, today
    var foot = '';
    if (day === tk) {
      var sv = attSaved(tk, now), mine = ppl.filter(function (st) { return st.id !== UI.user.id && attCanMark(st) && !offDay(st, tk); });
      var marked = mine.filter(function (st) { return attMark(st.id, tk, now); }).length;
      foot = sv ? '<div class="ao-foot ao-saved">' + ic('check', 18, 2.6) + '<span><b>' + attSesWord(now) + ' saved</b> by ' + esc(sv.by) + ' at ' + fmtTime(sv.at) + '</span></div>'
        : '<div class="ao-foot"><span><b>' + attSesWord(now) + ':</b> ' + marked + ' of ' + mine.length + ' marked</span>' +
          (marked < mine.length ? '<button type="button" class="btn btn-soft" data-act="attAll" data-arg="' + now + '">Mark the rest present</button>' : '') +
          '<button type="button" class="btn btn-primary" data-act="attSave" data-arg="' + tk + '|' + now + '"' + (marked < mine.length ? ' disabled' : '') + '>Save ' + attSesWord(now).toLowerCase() + '</button></div>';
    }
    return '<section class="card ao-card">' + head + table + foot + '</section>';
  }
  attRegister = attOrg;
  ACT.attFlt = function (el) { UI.attFlt = UI.attFlt === el.dataset.arg ? 'all' : el.dataset.arg; render(); };
  CH.attDayPick = function (el) { UI.attEdit = el.value === todayKey() ? null : el.value; UI.attCol = null; render(); };
  ACT.attColPick = function (el) { UI.attCol = el.dataset.arg; render(); };
  // Page: Attendance tab and Cash shift tab
  var attScreenBase = SCREENS.attendance;
  SCREENS.attendance = function () {
    var html = attScreenBase();
    if (!staffMode() || !UI.user) return html;
    var reg = attMarker() ? attRegister() : '', mine = UI.user.role === 'owner' ? '' : attMine();
    var a = html.indexOf('<div class="content">'), b = html.lastIndexOf('</div></div>');
    if (a < 0 || b < a) return html;
    var inner = html.slice(a + 21, b), lead = reg + mine;
    var rest = inner.indexOf(lead) === 0 ? inner.slice(lead.length) : '';
    var hasShift = false;   // Cash shift removed from this page (owner 19 Dec 2026). Cash is counted in Close day.
    var tab = hasShift && UI.attTab === 'shift' ? 'shift' : 'reg';
    var tabs = hasShift ? '<div class="sf-tabs" role="tablist" aria-label="Pages"><button type="button" role="tab" aria-selected="' + (tab === 'reg') + '" data-act="attTabPick" data-arg="reg">' + ic('userplus', 18, 2.2) + 'Attendance</button>' +
      '<button type="button" role="tab" aria-selected="' + (tab === 'shift') + '" data-act="attTabPick" data-arg="shift">' + ic('cash', 18, 2.2) + 'Cash shift</button></div>' : '';
    var body = tab === 'shift' ? rest : (reg + mine);
    return (html.slice(0, a) + '<div class="content ao-wrap">' + tabs + body + '</div></div>' + html.slice(b + 12)).replace('<h1>Attendance and shifts</h1>', '<h1>Attendance</h1>');
  };
  ACT.attTabPick = function (el) { UI.attTab = el.dataset.arg; render(); };
