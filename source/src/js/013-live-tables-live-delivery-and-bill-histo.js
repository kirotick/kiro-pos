  // ---------- Live tables, live delivery and bill history ----------
  // The shop's own logo if one is set, otherwise its initials.
  function shopLogoHtml() {
    var sh = S.settings && S.settings.shop;
    // The shop's own picture when one is saved; otherwise the KIRO wordmark. The header keeps the KIRO wordmark.
    if (sh && sh.logo) return '<img class="shop-logo-img" alt="' + esc(sh.name || 'Shop') + ' logo" src="' + sh.logo + '">';
    return kiroMark();
  }
  function initials(name) {
    var w = String(name || 'K').trim().split(/\s+/);
    return ((w[0] || 'K')[0] + (w[1] ? w[1][0] : '')).toUpperCase();
  }

  // Menu sections, Swiggy style (owner request and recording, 5 Dec 2026): the dishes are grouped under section
  // headings, and a round "Menu" button floats at the bottom right. Tapping it dims the page and opens a dark list
  // of every section with its dish count; tapping a section jumps to it. Same for every role.
  function menuSections() {
    var cats = S.categories.slice().sort(function (a, b) { return a.sort - b.sort; });
    var live = S.items.filter(function (i) { return i.active; });
    var out = cats.map(function (c) { return { id: c.id, name: c.name, n: live.filter(function (i) { return i.categoryId === c.id; }).length }; });
    var known = {}; cats.forEach(function (c) { known[c.id] = 1; });
    var other = live.filter(function (i) { return !known[i.categoryId]; }).length;
    if (other) out.push({ id: '_other', name: 'Other', n: other });
    return out.filter(function (x) { return x.n > 0; });
  }
  function catMenuHtml(act, cur) {
    act = act || 'cat'; cur = cur || UI.cat;
    if (act === 'cat' && UI.q) return '';
    var secs = menuSections();
    if (secs.length < 2) return '';
    var row = function (x) { return '<button type="button" class="catopt" data-act="' + act + '" data-arg="' + x.id + '"' + (cur === x.id ? ' aria-current="true"' : '') + '><span class="co-n">' + esc(x.name) + '</span><span class="co-c">' + x.n + '</span></button>'; };
    // "All dishes" first (owner request 6 Dec 2026): picking a section shows only that section; All brings everything back.
    secs = [{ id: 'all', name: 'All dishes', n: S.items.filter(function (i) { return i.active; }).length }].concat(secs);
    // Always drawn; opening and closing only flips a class, so it is instant and animates lightly (6 Dec 2026).
    return '<div class="catdock' + (UI.catOpen ? ' open' : '') + '">' +
      '<div class="catshade" data-act="catMenu" aria-hidden="true"></div><div class="catpanel" id="catpanel" role="dialog" aria-label="Menu sections"><div class="cp-list">' + secs.map(row).join('') + '</div></div>' +
      '<button type="button" class="catfab" data-act="catMenu" aria-expanded="' + (!!UI.catOpen) + '" aria-controls="catpanel" aria-label="Items: menu sections">' +
      '<span class="cf-i cf-open" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.2 11 3.6c.6-.3 1.3.1 1.3.8v15.4c0 .5-.4.9-.9.9H7.6c-.6 0-1.1-.5-1.1-1.1V6.2Z"/><path d="M12.3 5h4.2c.6 0 1 .4 1 1v13.3c0 .9-.7 1.6-1.6 1.6h-4.5"/></svg></span><span class="cf-i cf-close" aria-hidden="true">' + ic('x', 24, 2.4) + '</span><span class="cf-l">Items</span></button></div>';
  }
  SCREENS.order = function () {
    var o = curOrder();
    if (!o && staffMode() && homeFor() === 'order') { freshWaiterBill(); o = curOrder(); }
    if (!o) { UI.screen = 'home'; return SCREENS.home(); }
    if (o.status !== 'open') { UI.screen = 'collect'; return SCREENS.collect(); }
    setTop('surface');
    if (UI.cat !== 'all' && UI.cat !== '_other' && !S.categories.some(function (c) { return c.id === UI.cat; })) UI.cat = 'all';
    var bill = billOf(o);
    var table = o.tableId ? tableById(o.tableId) : null;
    var hasCust = !!(o.customer.name || o.customer.phone);
    var chip = function (id, name) { return '<button class="chip" data-act="cat" data-arg="' + id + '" aria-pressed="' + (UI.cat === id) + '">' + esc(name) + '</button>'; };
    // Waiters (owner request 1 Dec 2026): no Delivery; with tables off no switch at all (always Takeaway);
    // their own name and the customer-details button sit at the end of the menu sections row.
    var isWaiter = staffMode() && UI.user && UI.user.role === 'waiter';
    var otChoices = [['dine_in', 'dinein'], ['takeaway', 'takeaway'], ['delivery', 'scooter']].filter(function (t) { return (tablesOn() || t[0] !== 'dine_in') && !(t[0] === 'delivery' && o.type !== 'delivery') /* Delivery button removed from the bill screen (owner 20 Dec 2026); only shown on an order that is already a delivery */ && (t[0] === 'dine_in' || canTakeaway()); });
    if (isWaiter && o.type === 'delivery') o.type = 'takeaway';
    return '<div class="screen with-bar">' + banner() +
      '<div class="topbar"><button class="back" data-act="leaveOrder" aria-label="Back to home">' + ic('back', 24, 2) + '</button>' +
      '<h1>' + (liveLines(o).length ? 'Bill' : 'New bill') + '</h1>' +
      // Order type as compact icon buttons in the header (owner request 28 Nov 2026), instead of a wide bar.
      (featOK('tables') && otChoices.length > 1 ? '<div class="otype" role="group" aria-label="Order type">' + otChoices.map(function (t) {
        var on = o.type === t[0];
        return '<button type="button" class="ot' + (on ? ' on' : '') + '" data-act="orderType" data-arg="' + t[0] + '" aria-pressed="' + on + '" aria-label="' + TYPE_LABEL[t[0]] + '" title="' + TYPE_LABEL[t[0]] + '">' + ic(t[1], 21, 2) + '<span class="ot-l' + (on ? '' : ' ot-off') + '">' + TYPE_LABEL[t[0]] + '</span>' + '</button>';
      }).join('') + '</div>' : '') +
      (o.type === 'dine_in' ? '<button class="chipbtn" data-act="pickTable" aria-label="' + (table ? 'Table ' + esc(table.name) + '. Change table' : 'Choose a table') + '">' + ic('grid', 18, 1.9) + '<span>' + (table ? esc(joinOf(table.id) ? joinName(joinOf(table.id)) : table.name) + (billPartText(o) ? ' · ' + esc(billPartText(o).replace(' · ', '')) : '') : 'Table') + '</span></button>' : '') +
      (o.type === 'dine_in' && table && liveLines(o).length && orderSaved(o) ? '<button class="chipbtn nb-split" data-act="tableNewBill" data-arg="' + table.id + '" aria-label="New separate bill on this table for other customers" title="New bill on this table">' + ic('plus', 16, 2.4) + '<span>Bill</span></button>' : '') +
      (!featOK('partner') || !o.platform ? '' /* channel button hidden on normal bills (owner request 1 Dec 2026); shown only on Zomato/Swiggy orders */ : '<button class="iconbtn' + (o.platform ? ' on' : '') + '" data-act="billChannelPick" aria-label="Sales channel: ' + esc(o.platform ? channelName(o.platform) : 'At the counter') + '">' + ic('bag', 22, 2) + '</button>') + (isWaiter ? '' : '<button class="iconbtn cap-btn' + (hasCust ? ' on' : '') + '" data-act="customer" aria-label="' + (hasCust ? 'Customer ' + esc(o.customer.name || o.customer.phone) + '. Change' : 'Add customer name and phone') + '">' + ic('userplus', 20) + '<span class="cap" aria-hidden="true">Customer</span></button>') + '</div>' +
      // Starter is a simple counter: no Dine-in / Takeaway / Delivery switch (tables and delivery are Growth).
      (isWaiter ? '<div class="ow-row">' : '') +
      (isWaiter ? '<div class="ow-side">' + /* waiter's own name removed (owner 7 Dec 2026) */
        '<button class="iconbtn ow-cust cap-btn' + (hasCust ? ' on' : '') + '" data-act="customer" aria-label="' + (hasCust ? 'Customer ' + esc(o.customer.name || o.customer.phone) + '. Change' : 'Add customer name and phone') + '">' + ic('userplus', 20) + (hasCust ? '<span class="ow-cn">' + esc(o.customer.name || o.customer.phone) + '</span>' : '<span class="cap" aria-hidden="true">Customer</span>') + '</button></div></div>' : '') +
      '<div class="items" id="items">' + itemsHtml(o) + '</div>' + catMenuHtml() + '</div>' + orderBar(o, bill);
  };
  function visibleItems() {
    var q = UI.q.trim().toLowerCase();
    var order = {};
    S.categories.forEach(function (c) { order[c.id] = c.sort; });
    return S.items.filter(function (it) {
      if (!it.active) return false;
      // Veg / Non-veg switches (owner request 6 Dec 2026). Non-veg includes egg dishes.
      if (UI.vegF === 'veg' && it.foodType !== 'veg') return false;
      if (UI.vegF === 'nonveg' && it.foodType === 'veg') return false;
      if (q) return it.name.toLowerCase().indexOf(q) >= 0 || (it.code && it.code.toLowerCase() === q);
      return UI.cat === 'all' || it.categoryId === UI.cat || (UI.cat === '_other' && !(it.categoryId in order));
    }).sort(function (a, b) { return (order[a.categoryId] || 99) - (order[b.categoryId] || 99); });
  }
  function itemPriceLabel(it) {
    if (it.variants.length) return 'From ' + moneyC(Math.min.apply(null, it.variants.map(function (v) { return v.pricePaise; })));
    return moneyC(it.pricePaise) + (it.soldBy === 'weight' ? ' per kg' : '');
  }
  function itemsHtml(o) {
    if (!S.items.filter(function (i) { return i.active; }).length) {
      return '<div class="panel" style="grid-column:1/-1"><p class="empty">Your menu is empty.</p><button class="btn btn-primary" style="margin:0 0 14px" data-act="goto" data-arg="menu">Add dishes</button></div>';
    }
    UI.vegF = null; // veg / non-veg switches removed (owner 7 Dec 2026)
    var list = visibleItems();
    if (!list.length) return '<p class="empty" style="grid-column:1/-1">No dish matches “' + esc(UI.q) + '”.</p>';
    var tileOf = function (it) {
      var price = itemPriceLabel(it);
      if (!it.inStock) return '<button class="tile" disabled aria-label="' + esc(it.name) + ', sold out">' + mark(it.foodType) + '<span class="nm">' + esc(it.name) + '</span><span class="pr">Sold out today</span></button>';
      var q = qtyInOrder(o, it.id);
      return '<button class="tile' + (q ? ' in' : '') + '" data-act="addItem" data-arg="' + it.id + '" aria-label="' + esc(it.name) + ', ' + esc(price) + (q ? '. ' + q + ' in this bill. Tap to add more' : '. Tap to add') + '">' +
        mark(it.foodType) + '<span class="nm">' + esc(it.name) + '</span><span class="pr">' + esc(price) + '</span>' +
        (q ? '<span class="tstep"><span class="tminus" data-act="tileMinus" data-arg="' + it.id + '" role="button" aria-label="Take one ' + esc(it.name) + ' off">−</span><b aria-hidden="true">' + esc(q) + '</b><span class="tplus" aria-hidden="true">+</span></span>' : '') + '</button>';
    };
    var hasV = S.items.some(function (i) { return i.active && i.foodType === 'veg'; }), hasN = S.items.some(function (i) { return i.active && i.foodType !== 'veg'; });
    var sw = function (k, label) {
      var on = UI.vegF === k;
      return '<button type="button" class="vsw vsw-' + k + (on ? ' on' : '') + '" data-act="vegF" data-arg="' + k + '" role="switch" aria-checked="' + on + '" aria-label="' + label + ' only"><span class="vsw-t" aria-hidden="true"><span class="vsw-m"><i></i></span></span></button>';
    };
    // Phone (owner 7 Dec 2026): voice and Open item sit at the right end of this row, not stacked under the header.
    var tools = '<span class="vsw-tools"><button type="button" class="vt-btn vt-mic" data-act="voiceStart" aria-label="Voice billing: say the dishes" title="Voice billing">' + ic('mic', 20, 2) + '<span>Voice</span></button>' +
      '<button type="button" class="vt-btn vt-sec" data-act="catMenu" aria-expanded="' + (!!UI.catOpen) + '" aria-controls="catpanel" aria-label="Menu sections">' + ic('list', 18, 2.2) + '<span>Menu sections</span></button></span>';
    // Veg / non-veg switches removed (owner 7 Dec 2026); any old filter is cleared.
    var filt = '<div class="vsw-row" role="group" aria-label="Tools">' + tools + '</div>';
    if (!list.length && UI.vegF) return filt + '<p class="empty isec-empty">No ' + (UI.vegF === 'veg' ? 'veg' : 'non-veg') + ' dishes here.</p>';
    if (UI.q) return filt + list.map(tileOf).join('');
    if (UI.cat !== 'all') {
      var cn = (S.categories.filter(function (c) { return c.id === UI.cat; })[0] || { name: 'Other' }).name;
      return filt + '<div class="isec isec-on" id="sec-' + UI.cat + '"><span class="is-t">' + esc(cn) + ' <span>(' + list.length + ')</span></span><button type="button" class="is-all" data-act="cat" data-arg="all">Show all dishes</button></div>' + list.map(tileOf).join('');
    }
    var secs = menuSections();
    if (secs.length < 2) return list.map(tileOf).join('');
    var known = {}; S.categories.forEach(function (c) { known[c.id] = 1; });
    // Swiggy-style sections (owner request 6 Dec 2026): a full-width row with the name, the count and an arrow;
    // tapping it folds the section's dishes away or opens them again.
    var shut = UI.secShut || {};
    return filt + secs.map(function (x) {
      var its = list.filter(function (it) { return x.id === '_other' ? !known[it.categoryId] : it.categoryId === x.id; });
      if (!its.length) return '';
      var open = !shut[x.id];
      return '<h2 class="isec isec-row" id="sec-' + x.id + '"><button type="button" class="isec-b" data-act="secToggle" data-arg="' + x.id + '" aria-expanded="' + open + '"><span class="isec-t">' + esc(x.name) + ' <span>(' + its.length + ')</span></span>' + ic('chevron', 22, 2.2) + '</button></h2>' + (open ? its.map(tileOf).join('') : '');
    }).join('');
  }
  function taxNote(bill) {
    if (bill.docType === 'bill_of_supply') return 'No GST (composition scheme)';
    if (!bill.tax) return 'No GST on these items';
    return 'GST ' + money(bill.tax) + (bill.discount ? ', discount ' + money(bill.discount) : '');
  }
  // Check the order before KOT / save / payment (owner request 7 Dec 2026). The owner can switch this off in Settings.
  function reviewOn() { return true; }   // always (owner 20 Dec 2026): phones show only View bill; the old bar is gone
  // Bill buttons by order type (owner 8 Dec 2026): KOT & Save on top; then Dine-in → Save & Print (the table pays
  // later), Takeaway / Delivery → Collect (they pay now). Without a kitchen, only the second button shows.
  function billActions(o, bill, lines, sheet) {
    var dis = lines ? '' : ' disabled', pending = liveLines(o).some(function (l) { return !l.kotNo; });
    var kot = kitchenOn() && can('kot') ? '<button class="btn ba-kot ob-kot" data-act="kotSave"' + (lines && pending ? '' : ' disabled') + '>' + ic('pot', 20) + 'KOT &amp; Save</button>' : '';
    var reprint = o.kots.length && kitchenOn() ? '<button type="button" class="link ba-re" data-act="printKot" data-arg="' + o.id + ':' + (o.kots.length - 1) + ':">' + ic('printer', 16, 2) + 'Reprint KOT ' + o.kots[o.kots.length - 1].no + '</button>' : '';
    // Captain (waiter role, owner request 9 Dec 2026): one button only, KOT & Save. No Save & Print, no Reprint KOT.
    if (staffMode() && UI.user && UI.user.role === 'waiter') {
      return '<div class="ba-stack' + (sheet ? ' ba-sheet' : '') + '">' + (kot || '<button class="btn btn-primary ob-save" data-act="saveOrder"' + dis + '>' + ic('check', 20) + 'Save</button>') + '</div>';
    }
    if (o.type !== 'dine_in') {
      // Takeaway / Delivery (owner 8 Dec 2026): one button. Kitchen on → "KOT & Collect" (sends new dishes, then payment);
      // kitchen off → "Collect". Plus Reprint KOT once a KOT exists.
      var withKot = kitchenOn() && can('kot') && pending;
      var one = can('collect') ? '<button class="btn btn-primary ba-pay ob-collect" data-act="' + (withKot ? 'kotCollect' : 'toCollect') + '"' + dis + '>' + (withKot ? ic('pot', 20) + 'KOT &amp; ' : '') + (lines ? 'Collect ' + moneyC(bill.total) : 'Collect') + '</button>'
        : (kot || '<button class="btn ba-print ob-print" data-act="savePrint"' + dis + '>' + ic('printer', 20) + 'Save &amp; Print</button>');
      return '<div class="ba-stack' + (sheet ? ' ba-sheet' : '') + '">' + one + reprint + '</div>';
    }
    var second = '<button class="btn ba-print ob-print" data-act="savePrint"' + dis + '>' + ic('printer', 20) + 'Save &amp; Print</button>';
    return '<div class="ba-stack' + (sheet ? ' ba-sheet' : '') + '">' + kot + second + reprint + '</div>';
  }
  function orderBar(o, bill) {
    var lines = liveLines(o).length;
    // iPad / computer: the bill is already shown in the side panel, so no "View bill" button there;
    // the save and pay buttons sit right under it (owner 7 Dec 2026).
    var deskP = typeof isDesk === 'function' && isDesk();
    if (reviewOn() && !deskP) {
      // Phone (owner 7 Dec 2026): just one "View bill" button; the amounts are inside the bill.
      return '<div class="actionbar ob-only"><div class="inner">' +
        '<span class="sr" aria-live="polite">' + (lines ? plural(bill.itemCount, 'item', 'items') + ', total ' + money(bill.total) : 'Tap a dish to add it') + '</span>' +
        '<div class="btnrow ob-btns ob-1"><button class="btn btn-primary ob-review" data-act="billSheet"' + (lines || o.kots.length ? '' : ' disabled') + '>' + ic('receipt', 20, 2.2) + 'View bill</button></div>' + liveBillHtml(o, bill) + '</div></div>';
    }
    var pending = liveLines(o).some(function (l) { return !l.kotNo; });
    return '<div class="actionbar"><div class="inner"><div class="barinfo">' +
      (deskP ? '' : '<button class="btn btn-soft btn-sm" data-act="billSheet"' + (lines || o.kots.length ? '' : ' disabled') + '>' + ic('receipt', 18) + 'View bill</button>') +
      '<span class="totals" aria-live="polite">' + (lines ? '<span>' + plural(bill.itemCount, 'item', 'items') + ', ' + money(bill.subtotal) + '</span><span>' + taxNote(bill) + '</span>' : '<span>Tap a dish to add it</span>') + '</span></div>' +
      // With the kitchen on: one KOT & Save button, and Collect beside it. Billing-only shops: Collect only.
      // Save & Print (owner request 6 Dec 2026) sits beside KOT & Save; Collect gets the full row below them.
      '<div class="btnrow ob-btns ob-ba">' + billActions(o, bill, lines) + '</div>' +
      (deskP && (lines || o.kots.length) ? '<button type="button" class="btn ob-view" data-act="billSheet">' + ic('receipt', 20, 2) + 'View bill</button>' : '') + liveBillHtml(o, bill) + '</div></div>';
  }

  function sheetReview() {
    var o = curOrder(); if (!o) return { title: 'Check the order', body: '' };
    var bill = billOf(o), live = liveLines(o), pending = live.some(function (l) { return !l.kotNo; });
    var rows = live.map(function (l, i) {
      var q = l.unit === 'kg' ? E.qtyLabel(l) : String(l.qty), sub = lineSub(l);
      return '<div class="rv-row"><span class="ci-q">' + esc(q) + ' ×</span><span class="rv-n"><span>' + esc(lineTitle(l)) + '</span>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</span>' +
        '<span class="rv-tag ' + (l.kotNo ? 'sent' : 'new') + '">' + (l.kotNo ? 'KOT ' + l.kotNo : 'New') + '</span><span class="ci-a tnum">' + money(bill.lines[i] ? bill.lines[i].gross : 0) + '</span></div>';
    }).join('');
    var sum = function (k, v) { return '<div class="ci-sum"><span>' + k + '</span><span class="tnum">' + v + '</span></div>'; };
    var kot = kitchenOn() && can('kot');
    return { title: 'Check the order', body: '<div class="form rv">' +
      '<p class="t1" style="margin:0">' + esc(whereOf(o)) + (o.token ? ' · ' + esc(tokenOf(o)) : '') + ' · ' + plural(bill.itemCount, 'item', 'items') + '</p>' +
      '<div class="rv-list">' + rows + '</div>' +
      '<div class="ci-sums">' + sum('Items', money(bill.subtotal)) + (bill.discount ? sum('Discount', '− ' + money(bill.discount)) : '') + (bill.tax ? sum('GST', money(bill.tax)) : '') + (bill.roundOff ? sum('Round off', (bill.roundOff < 0 ? '− ' : '') + money(Math.abs(bill.roundOff))) : '') +
      '<div class="ci-sum ci-total"><span>Total</span><span class="tnum">' + money(bill.total) + '</span></div></div>' +
      /* "All correct?" line removed (owner 20 Dec 2026) */
      '<div class="rv-btns">' + (kot ? '<button class="btn btn-outline" data-act="reviewGo" data-arg="kotSave"' + (pending ? '' : ' disabled') + '>' + ic('pot', 20) + 'KOT &amp; Save</button>' : '') +
      '<button class="btn btn-outline" data-act="reviewGo" data-arg="savePrint">' + ic('printer', 20) + 'Save &amp; Print</button>' +
      (can('collect') ? '<button class="btn btn-primary rv-collect" data-act="reviewGo" data-arg="toCollect">Collect ' + moneyC(bill.total) + '</button>' : '') + '</div>' +
      '<button class="btn btn-soft block" data-act="closeSheet">' + ic('plus', 18, 2.2) + 'Add or change items</button></div>' };
  };
  // ----- Voice billing (owner request 7 Dec 2026) -----
  // Say "two chicken biryani and one tea". The phone's own speech service turns it into words; KIRO matches the
  // words to dishes and shows them to check before adding. Nothing is added without a tap. Where the speech service
  // is not available (some iPhone apps block the microphone), the same box takes typed words.
  var NUMW = { a: 1, an: 1, one: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10,
    okati: 1, rendu: 2, moodu: 3, mudu: 3, naalugu: 4, nalugu: 4, aidu: 5, aaru: 6, edu: 7, enimidi: 8, tommidi: 9, padi: 10 };
  function voiceNorm(t) { return String(t || '').toLowerCase().replace(/[^a-z0-9ऀ-౿ ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function voiceMatch(phrase) {
    var words = voiceNorm(phrase).split(' ').filter(Boolean); if (!words.length) return null;
    var best = null, bestS = 0;
    S.items.forEach(function (it) {
      if (!it.active) return;
      var nw = voiceNorm(it.name).split(' ').filter(function (w) { return w.length > 1 && w !== 's'; });
      if (!nw.length) return;
      if (it.code && words.indexOf(String(it.code).toLowerCase()) >= 0) { if (2 > bestS) { best = it; bestS = 2; } return; }
      // Whole word = 1, same start (biriyani / biryani) = 0.7; every said word that matches nothing costs 0.2.
      var hit = 0, used = {};
      nw.forEach(function (w) {
        var best1 = 0, bi = -1;
        words.forEach(function (x, i) { var v = x === w ? 1 : (x.length > 3 && w.length > 3 && x.slice(0, 4) === w.slice(0, 4) && Math.abs(x.length - w.length) <= 3) ? 0.7 : 0; if (v > best1) { best1 = v; bi = i; } });
        if (bi >= 0) { hit += best1; used[bi] = 1; }
      });
      var extra = words.filter(function (x, i) { return !used[i]; }).length;
      var sc = hit / nw.length - extra * 0.2;
      if (sc > bestS) { best = it; bestS = sc; }
    });
    return bestS >= 0.55 ? best : null;
  }
  function voiceParse(text) {
    var t = ' ' + voiceNorm(text) + ' ';
    t = t.replace(/ (and|aur|plus|then|inka|mariyu) /g, ' , ');
    // a new dish starts at every number
    t = t.replace(/ (\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|ek|do|teen|chaar|char|paanch|panch|chhe|saat|aath|nau|das|okati|rendu|moodu|mudu|naalugu|nalugu|aidu|aaru|edu|padi) /g, ' , $1 ');
    var out = [], miss = [];
    t.split(',').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (part) {
      var w = part.split(' '), q = 1;
      if (/^\d+$/.test(w[0])) { q = Math.min(99, +w[0]) || 1; w.shift(); } else if (NUMW[w[0]] && w.length > 1) { q = NUMW[w[0]]; w.shift(); }
      var rest = w.join(' '); if (!rest) return;
      var it = voiceMatch(rest);
      if (!it) { miss.push(rest); return; }
      var ex = out.filter(function (x) { return x.itemId === it.id; })[0];
      if (ex) ex.qty += q; else out.push({ itemId: it.id, qty: q });
    });
    return { found: out, miss: miss };
  }
  function voiceRec() { return window.SpeechRecognition || window.webkitSpeechRecognition || null; }
  function sheetVoice() {
    var st = UI.sheet.state, r = st.res || { found: [], miss: [] };
    var rows = r.found.map(function (x, i) { var it = itemById(x.itemId); if (!it) return '';
      var note = it.soldBy === 'weight' ? 'Sold by weight: add it from the menu' : it.variants.length ? 'Size: ' + esc(it.variants[0].name) + ' (change on the bill)' : '';
      return '<div class="vc-row"><span class="grow"><span class="t1">' + esc(it.name) + '</span>' + (note ? '<span class="t2">' + note + '</span>' : '') + '</span>' +
        '<span class="vc-q"><button type="button" class="vc-b" data-act="voiceQty" data-arg="' + i + '|-1" aria-label="One less">' + ic('minus', 16, 2.6) + '</button><b class="tnum">' + x.qty + '</b><button type="button" class="vc-b" data-act="voiceQty" data-arg="' + i + '|1" aria-label="One more">' + ic('plus', 16, 2.6) + '</button></span></div>';
    }).join('');
    var can2 = r.found.filter(function (x) { var it = itemById(x.itemId); return it && it.soldBy !== 'weight' && it.inStock; }).length;
    return { title: 'Voice billing', body: '<div class="form">' +
      '<div class="vc-mic' + (st.listening ? ' on' : '') + '">' + (voiceRec() ? '<button type="button" class="btn ' + (st.listening ? 'btn-primary' : 'btn-outline') + ' block" data-act="voiceListen">' + ic('mic', 20, 2.2) + (st.listening ? 'Listening… say the dishes' : 'Tap and speak') + '</button>' :
        '<p class="hint" style="margin:0">Speaking isn’t available on this screen (some phone apps block the microphone). Type the order below instead.</p>') + '</div>' +
      field('vc-text', 'What was said', '<input class="input" id="vc-text" data-in="voiceText" autocomplete="off" value="' + esc(st.text || '') + '" placeholder="For example: 2 chicken biryani and 1 tea">') +
      '<button type="button" class="btn btn-soft block" data-act="voiceRead">Find the dishes</button>' +
      (rows ? '<div class="panel">' + rows + '</div>' : (st.text ? '<p class="empty">No dishes found in that.</p>' : '')) +
      (r.miss.length ? '<p class="t2" style="margin:0">Not found: ' + r.miss.map(esc).join(', ') + '</p>' : '') +
      '<span class="err" id="sheet-err" role="alert"></span>' +
      '<button type="button" class="btn btn-primary block" data-act="voiceAdd"' + (can2 ? '' : ' disabled') + '>' + ic('check', 20, 2.2) + (can2 ? 'Add ' + plural(can2, 'dish', 'dishes') + ' to the bill' : 'Add to the bill') + '</button></div>' };
  };
  // ----- Open items (owner request 7 Dec 2026) -----
  // The owner or manager keeps a short list (Egg, Extra raita, Water bottle…). Staff can add only those, typing the price.
  function openItems() { return (S.settings && S.settings.openItems) || []; }
  function sheetOpenItem() {
    var st = UI.sheet.state, list = openItems(), pick = st.pick != null ? list.filter(function (x) { return x.id === st.pick; })[0] : null;
    if (!list.length) return { title: 'Open item', body: '<div class="form"><p class="t1" style="margin:0">No open items yet.</p><p class="t2" style="margin:0">' + (can('menu') ? 'Add the things you allow (like Egg or Extra raita) in Menu, under Open items.' : 'Ask the owner or manager to add the open items you are allowed to sell.') + '</p>' +
      (can('menu') ? '<button class="btn btn-primary block" data-act="goto" data-arg="menu">Go to Menu</button>' : '') + '</div>' };
    if (!pick) return { title: 'Open item', body: '<div class="form"><p class="t2" style="margin:0">Only these can be added:</p><div class="oi-grid">' + list.map(function (x) {
      return '<button type="button" class="oi-b" data-act="openItemPick" data-arg="' + x.id + '"><b>' + esc(x.name) + '</b><span>' + (x.pricePaise ? money(x.pricePaise) : 'Type price') + '</span></button>'; }).join('') + '</div></div>' };
    return { title: esc(pick.name), body: '<form class="form" data-submit="openItem" novalidate>' +
      field('oi-price', 'Price for one', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="oi-price" inputmode="decimal" autocomplete="off" value="' + (pick.pricePaise ? E.paiseToDecimal(pick.pricePaise) : '') + '"></div>') +
      field('oi-qty', 'How many', '<input class="input" id="oi-qty" inputmode="numeric" autocomplete="off" value="1">') +
      field('oi-note', 'Note (optional)', '<input class="input" id="oi-note" maxlength="60" autocomplete="off" placeholder="For example: for 1 person">') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">' + ic('plus', 20, 2.2) + 'Add to the bill</button>' +
      '<button type="button" class="btn btn-soft block" data-act="openItemBack">Choose another</button></form>' };
  };
  // Alcohol and liquor tax card on the Menu page (owner 8 Dec 2026): state and VAT %, the alcohol sections, bar stock.
  function liquorCard() {
    if (!can('menu')) return '';
    var l = S.settings.liquor || {}, secs = S.categories.filter(function (c) { return c.alcohol; });
    var region = l.region || (S.settings.shop && S.settings.shop.state) || '';
    var regionField = isIN() ? '<select class="input" id="lq-region">' + INDIAN_STATES.map(function (x) { return '<option' + (x === region ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>'
      : '<input class="input" id="lq-region" maxlength="40" value="' + esc(region) + '" placeholder="State or region">';
    return '<section class="card lq-card"><div class="att-hd"><h2 class="h2" style="margin:0">Alcohol and liquor tax</h2></div>' +
      (secs.length ? '<p class="t2" style="margin:0">Alcohol sections: <b>' + secs.map(function (c) { return esc(c.name); }).join(', ') + '</b>. ' +
        (isIN() ? 'Liquor has no GST in India; your state charges VAT on it. The bill shows food GST and liquor VAT as separate parts.' : 'Drinks in these sections use the liquor tax below.') + '</p>'
        : '<p class="t2" style="margin:0">Selling beer, wine or spirits? Tap a section name in the menu (or add a section, like “Bar”) and switch on <b>Alcohol (liquor) section</b>.</p>') +
      '<form class="form" data-submit="liquorSave" novalidate><div class="row2">' + field('lq-region', isIN() ? 'State' : 'State or region', regionField) +
      field('lq-rate', 'Liquor VAT %', '<input class="input" id="lq-rate" inputmode="decimal" maxlength="6" value="' + (l.bp != null ? l.bp / 100 : '') + '" placeholder="Ask your accountant">') + '</div>' +
      '<span class="hint">' + (isIN() ? 'Each state sets its own rate, and it changes. Check the current rate for ' + esc(region || 'your state') + ' with your accountant or excise office before you start.' : 'Check the current rate with your accountant.') + '</span>' +
      '<span class="err" id="lq-err" role="alert"></span><button class="btn btn-outline">' + (l.bp != null ? 'Save liquor tax' : 'Set liquor tax') + '</button></form>' +
      (secs.length && featOK('stock') ? '<p class="hint" style="margin:0">Bar stock: in Edit dish, link each drink to its bottle (stock in litre or ml). Each sale then takes the ml off; a cancelled bill puts it back. Reports → Stock shows consumption and missing stock.</p>' : '') + '</section>';
  }
  function quickNotesCard() {
    if (!can('menu')) return '';
    var list = quickNotes();
    return '<section class="qn-sec">' + sgHead('Ready-made notes') + '<div class="zs zs-pad">' +
      (list.length ? '<div class="qchips">' + list.map(function (n) { return '<span class="chip qn-chip">' + esc(n) + '<button type="button" class="qn-x" data-act="quickNoteRemove" data-arg="' + esc(n) + '" aria-label="Remove ' + esc(n) + '">×</button></span>'; }).join('') + '</div>' : '<p class="zs-empty" style="padding:0">None yet. Add one below.</p>') +
      '<form class="qn-add" data-submit="quickNoteAdd" novalidate><label class="sr" for="qn-new">New note</label><input class="input" id="qn-new" maxlength="24" autocomplete="off" placeholder="For example: No coriander"><button class="btn btn-outline">Add</button></form>' +
      '<span class="err" id="qn-err" role="alert"></span></div><p class="zs-f">One-tap notes for dishes and bills.</p></section>';
  }
  function openItemsCard() {
    if (!can('menu')) return '';
    var list = openItems();
    return '<section class="card oi-card"><div class="att-hd"><h2 class="h2" style="margin:0">Open items</h2><button type="button" class="link" data-act="openItemEdit" data-arg="">+ Add</button></div>' +
      '<p class="t2" style="margin:0">Extras not on the menu. Price typed when billing.</p>' +
      (list.length ? '<div class="panel">' + list.map(function (x) { return '<div class="li"><span class="grow"><span class="t1">' + esc(x.name) + '</span><span class="t2">' + (x.pricePaise ? 'Usually ' + money(x.pricePaise) : 'Price typed each time') + '</span></span><span class="li-acts"><button class="link" data-act="openItemEdit" data-arg="' + x.id + '">Edit</button><button class="link danger" data-act="openItemRemove" data-arg="' + x.id + '">Remove</button></span></div>'; }).join('') + '</div>' :
        '<p class="empty" style="margin:0">None yet.</p>') + '</section>';
  }
  function sheetOpenItemEdit(a) {
    var x = a.id ? openItems().filter(function (y) { return y.id === a.id; })[0] : null;
    return { title: x ? 'Edit open item' : 'Add an open item', body: '<form class="form" data-submit="openItemEdit" novalidate>' +
      field('oe-name', 'Name', '<input class="input" id="oe-name" maxlength="30" autocomplete="off" value="' + esc(x ? x.name : '') + '" placeholder="For example: Egg">') +
      field('oe-price', 'Usual price (optional)', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="oe-price" inputmode="decimal" autocomplete="off" value="' + (x && x.pricePaise ? E.paiseToDecimal(x.pricePaise) : '') + '"></div>', 'Staff can still change it on each bill.') +
      '<span class="err" id="sheet-err" role="alert"></span><button class="btn btn-primary block" type="submit">Save</button></form>' };
  };
  SCREENS.collect = function () {
    var o = curOrder();
    if (!o) { UI.screen = 'home'; return SCREENS.home(); }
    if (o.status === 'paid') { UI.screen = 'paid'; return SCREENS.paid(); }
    if (o.status === 'void' || o.status === 'cancelled') { UI.screen = 'bills'; return SCREENS.bills(); }
    setTop('surface');
    var bill = billOf(o);
    var st = E.paymentState(bill.total, o.payments);
    // While a payment QR is out, only Online shows, so the customer can't be charged twice (cancel the QR first).
    if (o.olp) UI.payMethod = 'online';
    var m = UI.payMethod;
    var mb = function (key, icon, label, soon) {
      return '<button class="method" data-act="payMethod" data-arg="' + key + '" aria-pressed="' + (m === key) + '"' + (soon ? ' aria-label="' + label + ', coming soon"' : '') + '>' + ic(icon, 22, 1.9) + label + (soon ? '<span class="soon" aria-hidden="true">Soon</span>' : '') + '</button>';
    };
    var body;
    if (bill.total === 0) {
      body = '<div class="card"><p class="t1" style="margin:0">Nothing to collect on this bill.</p><button class="btn btn-primary block" data-act="closeZero">Close bill</button></div>';
    } else if (m === 'upi') body = upiPanel(o, st.due);
    else if (m === 'cash') body = cashPanel(st.due);
    else if (m === 'card') body = '<div class="card"><p style="margin:0" class="t1">Take ' + money(st.due) + ' on your card machine.</p><p style="margin:0" class="t2">When the machine shows it’s approved, tap the button below.</p>' +
      field('card-ref', 'Approval code or last 4 digits (optional)', '<input class="input" id="card-ref" maxlength="20" autocomplete="off">') +
      '<button class="btn btn-primary block" data-act="payCard">' + ic('check', 20, 2.2) + 'Card payment received</button></div>';
    else if (m === 'split') body = splitPanel(o, st.due);
    else if (m === 'online') body = olpPanel(o, st.due);
    else body = creditPanel(o, st.due);
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="collectBack" aria-label="' + (o.status === 'open' ? 'Back to the bill' : 'Back to home') + '">' + ic('back', 24, 2) + '</button><h1>Collect payment</h1>' +
      '<button class="iconbtn" data-act="printBill" data-arg="' + o.id + '" aria-label="Print bill">' + ic('printer', 20) + '</button></div>' +
      '<div class="amount-hero"><span class="t2">' + esc(whereOf(o)) + ', ' + plural(bill.itemCount, 'item', 'items') + (o.token ? ', ' + tokenOf(o).toLowerCase() : o.invoiceNo ? ', bill ' + esc(o.invoiceNo) : '') + '</span>' +
      '<span class="big" id="due-amount">' + moneyC(st.due) + '</span>' +
      '<span class="t2">' + (st.paid ? money(st.paid) + ' already paid. ' : '') + (bill.tax ? 'Includes ' + money(bill.tax) + (bill.taxRows.some(function (t) { return t.code === 'VAT'; }) ? ' tax (GST and liquor VAT)' : ' GST') : taxNote(bill)) + '</span></div>' +
      '<div style="padding:12px 16px 0;display:flex;flex-direction:column;gap:14px">' +
      (bill.total ? '<div class="methods" role="group" aria-label="Payment method">' + (S.settings.pay.methods.upi ? mb('upi', 'qr', 'UPI') : '') + mb('cash', 'cash', 'Cash') + (S.settings.pay.methods.card ? mb('card', 'card', 'Card') : '') + (olpOn() ? mb('online', 'link', 'Online') : '') + mb('split', 'split', 'Split') + (featOK('credit') ? mb('credit', 'book', 'Credit', false) : '') + '</div>' : '') +
      body +
      (o.status === 'billed' && !o.payments.length && !o.olp && can('sell') ? '<div class="card cb-card"><span class="t1">Change this bill</span><span class="t2">Before payment only. ' + (can('void') ? 'Save & Print again after.' : 'Needs the Manager PIN.') + '</span><div class="cb-row">' +
        '<button type="button" class="btn btn-outline cb-btn" data-act="editBill" data-arg="' + o.id + '">' + ic('pencil', 18, 2) + 'Items</button>' +
        '<button type="button" class="btn btn-outline cb-btn" data-act="editBillDisc" data-arg="' + o.id + '">' + ic('percent', 18, 2) + 'Discount</button>' +
        '<button type="button" class="btn btn-outline cb-btn" data-act="editBillTax" data-arg="' + o.id + '">' + ic('receipt', 18, 2) + 'GST</button></div></div>' : '') +
      collectItems(o, bill) +
      (o.payments.length ? '<div class="card"><span class="t1">Paid so far</span>' + o.payments.map(function (p) { return '<div class="sumrow"><span>' + (p.gateway ? payLabel(p) + ' · ' + esc(p.ref) : p.method === 'upi' ? UPI_UNVERIFIED + (p.ref ? ' · ' + esc(p.ref) : '') : METHOD_LABEL[p.method]) + ', ' + fmtTime(p.at) + '</span><span>' + money(p.amountPaise) + '</span></div>'; }).join('') + '</div>' : '') +
      '</div></div>';
  };
  // The bill's items on Collect payment, token-wise (owner request 7 Dec 2026), plus Cancel bill for the cashier
  // (with a manager's PIN) or a manager / owner.
  function collectItems(o, bill) {
    // Each dish can be cancelled one at a time while the bill is not yet printed (owner request 7 Dec 2026).
    // Food already sent to the kitchen needs the Manager PIN and a reason, as on the order screen.
    var editable = o.status === 'open';
    var rows = liveLines(o).map(function (l, i) {
      var g = bill.lines[i] ? bill.lines[i].gross : 0, q = l.unit === 'kg' ? E.qtyLabel(l) : String(l.qty);
      return '<div class="ci-row' + (editable ? ' ci-ed' : '') + '"><span class="ci-q">' + esc(q) + ' ×</span><span class="ci-n">' + esc(lineTitle(l)) + (l.kotNo ? '<em class="ci-k">KOT ' + l.kotNo + '</em>' : '') + '</span><span class="ci-a tnum">' + money(g) + '</span>' +
        (editable ? '<button type="button" class="ci-x" data-act="ciMinus" data-arg="' + l.id + '" aria-label="Cancel ' + (l.unit === 'kg' || l.qty <= 1 ? '' : 'one ') + esc(lineTitle(l)) + '">' + ic(l.unit === 'kg' || l.qty <= 1 ? 'x' : 'minus', 16, 2.6) + '<span>' + (l.unit === 'kg' || l.qty <= 1 ? 'Cancel' : 'Cancel 1') + '</span></button>' : '') + '</div>';
    }).join('');
    var sub = function (k, v) { return '<div class="ci-sum"><span>' + k + '</span><span class="tnum">' + v + '</span></div>'; };
    var head = (o.token ? tokenOf(o) : o.invoiceNo ? 'Bill ' + esc(o.invoiceNo) : 'This bill') + ' · ' + esc(whereOf(o)) + ' · ' + plural(bill.itemCount, 'item', 'items');
    var wide = layoutW() >= 700;
    return '<details class="card ci-card"' + (wide || UI.ciOpen ? ' open' : '') + '><summary class="ci-head"><span class="grow"><span class="t1">' + head + '</span><span class="t2">Tap to ' + (wide ? 'hide or show' : 'see') + ' the items</span></span><b class="tnum">' + money(bill.total) + '</b></summary>' +
      '<div class="ci-list">' + rows + '</div>' +
      '<div class="ci-sums">' + sub('Items', money(bill.subtotal)) + (bill.discount ? sub('Discount', '− ' + money(bill.discount)) : '') +
      (bill.serviceCharge && bill.serviceCharge.taxable ? sub('Service charge', money(bill.serviceCharge.taxable)) : '') + (bill.tax ? sub('GST', money(bill.tax)) : '') +
      (bill.roundOff ? sub('Round off', (bill.roundOff < 0 ? '− ' : '') + money(Math.abs(bill.roundOff))) : '') + '<div class="ci-sum ci-total"><span>Total</span><span class="tnum">' + money(bill.total) + '</span></div></div>' +
      (editable ? '' : '<p class="hint" style="margin:0">This bill is printed. To add or remove dishes, tap Items under Change this bill.</p>') +
      '<button type="button" class="btn btn-outline block ci-cancel" data-act="collectCancel">' + ic('x', 18, 2.4) + 'Cancel this bill</button>' +
      (can('void') ? '' : '<p class="hint" style="margin:0;text-align:center">A manager or the owner approves it with the Manager PIN.</p>') + '</details>';
  }
  // Whole pixels per square, so phones and printers never see thin gaps between rows.
  function qrSvg(text, target) {
    var q = QR.encode(text, 'M');
    var p = QR.toSvgPath(q, 4);
    var n = q.size + 8;
    var px = n * Math.max(2, Math.floor(target / n));
    return '<svg width="' + px + '" height="' + px + '" viewBox="' + p.viewBox + '" shape-rendering="crispEdges" role="img" aria-label="UPI QR code" data-qr="' + esc(text) + '"><rect width="100%" height="100%" fill="#FFFFFF"/><path fill="#12262C" d="' + p.d + '"/></svg>';
  }
  function upiPanel(o, due) {
    var pay = S.settings.pay;
    if (!pay.upiId) {
      return '<form class="card" data-submit="upiInline" novalidate><p class="t1" style="margin:0">Add your UPI ID to show a QR code</p>' +
        field('inline-upi', 'UPI ID', '<input class="input" id="inline-upi" maxlength="80" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yourshop@okaxis">') +
        '<button class="btn btn-primary block" type="submit">Save and show QR</button></form>';
    }
    var link = E.upiLink({ vpa: pay.upiId, name: pay.payeeName || S.settings.shop.name, amountPaise: due, note: S.settings.shop.name.slice(0, 20) + ' ' + whereOf(o) });
    return '<div class="card" style="align-items:center;text-align:center">' +
      '<div class="qrbox" id="upi-qr">' + qrSvg(link, 212) + '</div>' +
      '<span class="t1" style="font-size:17px">Scan with any UPI app to pay ' + money(due) + '</span>' +
      '<span class="t2" style="max-width:300px">The money goes straight to ' + esc(pay.payeeName || S.settings.shop.name) + '’s bank account (' + esc(pay.upiId) + ').</span>' +
      '<div class="statusrow"><span class="aic info" aria-hidden="true">' + ic('refresh', 20, 2) + '</span><span class="grow" style="text-align:left"><span class="t1">Check your UPI app or sound box</span>' +
      '<span class="t2">When the money shows, type its UPI reference and tap Payment received. KIRO cannot check UPI payments itself.</span></span></div>' +
      '<div style="align-self:stretch;text-align:left">' + field('upi-ref', 'UPI reference (UTR), needed', '<input class="input" id="upi-ref" maxlength="30" inputmode="numeric" autocomplete="off" required aria-required="true">') + '</div>' +
      '<button class="btn btn-primary block" data-act="payUpi">' + ic('check', 20, 2.2) + 'Payment received</button></div>';
  }
  function cashPanel(due) {
    var opts = [due];
    [5000, 10000, 20000, 50000, 200000].forEach(function (step) { var v = Math.ceil(due / step) * step; if (v > due && opts.indexOf(v) < 0) opts.push(v); });
    opts = opts.slice(0, 5);
    return '<div class="card">' +
      field('cash-in', 'Cash from the customer', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="cash-in" data-in="cashInput" inputmode="decimal" autocomplete="off" placeholder="' + E.paiseToDecimal(due).replace(/\.00$/, '') + '"></div>') +
      '<div class="qchips" role="group" aria-label="Quick amounts">' + opts.map(function (v, i) { return '<button class="chip" data-act="cashQuick" data-arg="' + v + '">' + (i === 0 ? 'Exact ' : '') + moneyC(v) + '</button>'; }).join('') + '</div>' +
      '<p class="t1" id="cash-change" style="margin:0;font-size:18px" aria-live="polite">' + changeText(null, due) + '</p>' +
      '<div class="cash-go"><button class="btn btn-primary block" data-act="payCash">' + ic('check', 20, 2.2) + 'Cash received</button></div></div>';
  }
  function changeText(tendered, due) {
    if (tendered == null) return 'Type the cash given, or tap an amount.';
    if (tendered >= due) return 'Give back ' + money(tendered - due);
    return money(due - tendered) + ' will still be due';
  }
  function splitPanel(o, due) {
    var pay = S.settings.pay;
    var amt = UI.splitAmount != null && UI.splitAmount <= due ? UI.splitAmount : null;
    return '<div class="card">' +
      '<p class="t2" style="margin:0">Take part of the bill one way, the rest another way. ' + money(due) + ' is still due.</p>' +
      field('split-amt', 'Amount for this part', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="split-amt" data-in="splitInput" inputmode="decimal" autocomplete="off" value="' + (amt != null ? E.paiseToDecimal(amt) : '') + '" placeholder="' + E.paiseToDecimal(due) + '"></div>') +
      (pay.upiId && amt ? '<div style="display:flex;justify-content:center"><div class="qrbox">' + qrSvg(E.upiLink({ vpa: pay.upiId, name: pay.payeeName || S.settings.shop.name, amountPaise: amt, note: whereOf(o) }), 180) + '</div></div>' : '') +
      field('split-ref', 'UPI reference (UTR), needed for UPI', '<input class="input" id="split-ref" maxlength="30" inputmode="numeric" autocomplete="off">') +
      '<div class="btnrow"><button class="btn btn-outline flex1" data-act="splitPay" data-arg="upi">UPI</button><button class="btn btn-outline flex1" data-act="splitPay" data-arg="cash">Cash</button><button class="btn btn-outline flex1" data-act="splitPay" data-arg="card">Card</button></div>' +
      '</div>'; // how-to tip removed (owner request 1 Dec 2026)
  }

  SCREENS.paid = function () {
    var o = curOrder();
    if (!o) { UI.screen = 'home'; return SCREENS.home(); }
    setTop('brand');
    var b = o.snapshot;
    var last = o.payments[o.payments.length - 1];
    var methods = o.payments.map(function (p) { return payLabel(p); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(' and ');
    var change = o.payments.reduce(function (s, p) { return s + (p.changePaise || 0); }, 0);
    var lines = liveLines(o);
    return '<div class="screen">' + banner() +
      '<section class="success"><button type="button" class="paid-x" data-act="nav" data-arg="home" aria-label="Close">' + ic('x', 22, 2.4) + '</button><span class="ok-wrap" aria-hidden="true"><i class="ok-wave"></i><i class="ok-wave w2"></i><i class="ok-wave w3"></i><span class="check">' + ic('check', 40, 2.8) + '</span></span>' +
      '<h1 tabindex="-1">' + moneyC(b.total) + ' collected</h1>' +
      '<span class="on-brand-2" style="font-size:16px">' + (b.total ? 'Paid by ' + methods + (last ? ' at ' + fmtTime(last.at) : '') : 'Closed at ' + fmtTime(o.paidAt)) + '</span>' +
      (change ? '<span style="font-size:17px;font-weight:700">Give back ' + money(change) + '</span>' : '') +
      (last && last.ref ? '<span class="on-brand-2" style="font-size:14px">Reference ' + esc(last.ref) + '</span>' : '') + '</section>' +
      '<div class="receipt"><div style="display:flex;flex-direction:column;gap:2px"><span class="t1" style="font-size:17px">' + (o.token ? tokenOf(o) : 'Bill ' + esc(o.invoiceNo)) + '</span>' + (o.token ? '<span class="t2">Bill ' + esc(o.invoiceNo) + '</span>' : '') + '<span class="t2">' + esc(whereOf(o)) + ', ' + fmtDate(o.billedAt) + ', ' + fmtTime(o.billedAt) + '</span></div>' +
      '<div class="dash" aria-hidden="true"></div><div class="sums">' +
      lines.map(function (l, i) { return '<div class="sumrow"><span>' + esc(lineTitle(l)) + (l.unit === 'kg' ? ', ' + E.qtyLabel(l) : l.qty > 1 ? ' × ' + l.qty : '') + '</span><span>' + money(b.lines[i].gross) + '</span></div>'; }).join('') +
      '</div><div class="dash" aria-hidden="true"></div>' + sumsHtml(b) + '</div>' +
      '<form style="padding:16px 16px 0;display:flex;flex-direction:column;gap:8px" data-submit="whatsapp" novalidate>' +
      '<label for="wa-phone" class="flabel" style="margin-left:4px">Send the bill to the customer</label>' +
      '<div class="prefix">' + dialPre() + '<input class="input" id="wa-phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="Mobile number" value="' + esc(o.customer.phone) + '"></div><span class="err" id="wa-phone-err" role="alert"></span>' +
      '<div class="btnrow" style="padding-top:4px"><button class="btn btn-outline flex1" type="submit">' + ic('send', 20) + 'WhatsApp</button><button class="btn btn-primary flex1" type="button" data-act="printBill" data-arg="' + o.id + '">' + ic('printer', 20, 1.9) + 'Print bill</button></div></form>' +
      '<div style="padding:8px 12px 24px;display:flex;justify-content:space-between"><button class="link" data-act="nav" data-arg="home">Back to home</button><button class="link" data-act="newBill">' + ic('plus', 18, 2.2) + 'New bill</button></div></div>';
  };

  SCREENS.tables = function () {
    setTop('surface');
    if (!UI.area || !S.areas.some(function (a) { return a.id === UI.area; })) UI.area = S.areas.length ? S.areas[0].id : null;
    var list = S.tables.filter(function (t) { return t.areaId === UI.area; });
    tidyJoins();
    var counts = { free: 0, run: 0, billed: 0, joined: 0 }, pick = UI.joinPick;
    var seen = {};
    var tiles = list.map(function (t) {
      var o = tableOrder(t.id), g = joinOf(t.id);
      if (g && !seen[g.id]) { seen[g.id] = 1; counts.joined++; }
      if (pick) {
        var sel = pick.indexOf(t.id) >= 0, busy = o && o.status === 'billed';
        counts[o ? (o.status === 'billed' ? 'billed' : 'run') : 'free']++;
        return '<button class="ttile ' + (o ? (o.status === 'billed' ? 'billed' : 'run') : 'free') + (sel ? ' jsel' : '') + (busy ? ' jdis' : '') + (g ? ' joined' : '') + '" data-act="joinToggle" data-arg="' + t.id + '" aria-pressed="' + sel + '">' +
          '<span class="top"><span class="tn">' + esc(t.name) + '</span><span class="jcheck" aria-hidden="true">' + (sel ? ic('check', 16, 3) : '') + '</span></span>' +
          '<span style="display:flex;flex-direction:column"><span class="small muted">' + t.seats + ' seats</span><span class="small">' + (g ? 'Joined ' + esc(joinName(g)) : busy ? 'Bill printed' : o ? 'Running' : 'Free') + '</span></span></button>';
      }
      var jtag = g ? '<span class="jtag">' + ic('link', 13, 2.4) + esc(joinName(g)) + '</span>' : '';
      if (g && !o) {
        counts.free++;
        return '<button class="ttile free joined" data-act="tableTap" data-arg="' + t.id + '" aria-label="Table ' + esc(t.name) + ', joined with ' + esc(joinName(g)) + ', ' + joinSeats(g) + ' seats, free"><span class="tn">' + esc(t.name) + '</span>' + jtag + '<span style="display:flex;flex-direction:column"><span class="small muted">' + joinSeats(g) + ' seats together</span><span class="freetext">Ready for the group</span></span></button>';
      }
      if (!o) {
        counts.free++;
        return '<button class="ttile free" data-act="tableTap" data-arg="' + t.id + '" aria-label="Table ' + esc(t.name) + ', free, ' + t.seats + ' seats"><span class="tn">' + esc(t.name) + '</span><span style="display:flex;flex-direction:column"><span class="small muted">' + t.seats + ' seats</span><span class="freetext">Free</span></span></button>';
      }
      var b = billOf(o);
      if (o.status === 'billed') {
        counts.billed++;
        var mb = minsSince(o.billedAt);
        return '<button class="ttile billed' + (g ? ' joined' : '') + '" data-act="tableTap" data-arg="' + t.id + '" aria-label="Table ' + esc(t.name) + ', bill printed ' + mb + ' minutes ago, ' + money(b.total) + ' not paid"><span class="top"><span class="tn">' + esc(t.name) + '</span><span class="small muted">' + ic('clock', 14, 2.2) + minsLabel(mb) + '</span></span><span style="display:flex;flex-direction:column"><span style="font-size:18px;font-weight:700">' + moneyC(b.total) + '</span><span class="small muted">Bill printed</span></span></button>';
      }
      counts.run++;
      var m = minsSince(o.createdAt), late = m >= LATE_MIN;
      return '<button class="ttile run' + (g ? ' joined' : '') + '" data-act="tableTap" data-arg="' + t.id + '" aria-label="Table ' + esc(t.name) + ', running ' + m + ' minutes, ' + money(b.total) + (late ? '. Check on this table' : '') + '"><span class="top"><span class="tn">' + esc(t.name) + '</span><span class="small ' + (late ? 'latetext' : 'muted') + '">' + ic(late ? 'alert' : 'clock', 14, 2.2) + minsLabel(m) + '</span></span><span style="display:flex;flex-direction:column"><span style="font-size:18px;font-weight:700">' + moneyC(b.total) + '</span><span class="small ' + (late ? 'latetext' : 'muted') + '">' + (late ? 'Check on table' : 'Running') + '</span></span></button>';
    }).join('');
    // Tables with two or more separate bills show "2 bills" (owner request 7 Dec 2026).
    tiles = tiles.replace(/(<button class="ttile (?:run|billed)[^"]*" data-act="tableTap" data-arg=")([^"]+)("[^>]*>)/g, function (m, a1, id, a3) { var all = tableOrdersAll(id), n = all.length, cap = n === 1 && all[0].caption; return a1 + id + a3 + (n >= 2 ? '<span class="nb-tag">' + n + ' bills</span>' : cap ? '<span class="nb-tag cap-tag">' + esc(cap) + '</span>' : ''); });
    // Table calls (034v): a note on the tile of any table that is calling.
    if (typeof tcTileTags === 'function') tiles = tcTileTags(tiles);
    // Joined tables that are running or billed: add the "T4 + T5 · 12 seats" tag under the table name.
    tiles = tiles.replace(/(<button class="ttile (?:run|billed) joined" data-act="tableTap" data-arg=")([^"]+)("[^>]*>)/g, function (m, a1, id, a3) { var g = joinOf(id); return a1 + id + a3 + (g ? '<span class="jtag">' + ic('link', 13, 2.4) + esc(joinName(g)) + '</span>' : ''); });
    if (sideOn()) {
      // PC / laptop (owner request 5 Dec 2026): a page title with today's picture, plain area tabs, and a calm grid
      // of table cards in the dashboard's colours (white free, amber eating, blue bill printed).
      var area = S.areas.filter(function (x) { return x.id === UI.area; })[0];
      var allRun = 0, allBilled = 0;
      S.tables.forEach(function (t) { var o = tableOrder(t.id); if (o) { if (o.status === 'billed') allBilled++; else allRun++; } });
      var tabs = S.areas.length > 1 ? '<div class="tp-tabs" role="tablist" aria-label="Area">' + S.areas.map(function (x) {
        var on = UI.area === x.id, n = S.tables.filter(function (t) { return t.areaId === x.id && tableOrder(t.id); }).length;
        return '<button type="button" role="tab" class="tp-tab' + (on ? ' on' : '') + '" data-act="area" data-arg="' + x.id + '" aria-selected="' + on + '">' + esc(x.name) + (n ? '<span class="tp-badge">' + n + '</span>' : '') + '</button>';
      }).join('') + '</div>' : '';
      var leg = '<div class="tp-leg" aria-label="In ' + esc(area ? area.name : 'this area') + '"><span class="tp-k free"><i></i>Free <b>' + counts.free + '</b></span><span class="tp-k run"><i></i>Eating <b>' + counts.run + '</b></span><span class="tp-k billed"><i></i>Bill printed <b>' + counts.billed + '</b></span>' + (counts.joined ? '<span class="tp-k joined"><i></i>Joined <b>' + counts.joined + '</b></span>' : '') + '</div>';
      return '<div class="screen tp-screen">' + banner() +
        '<header class="tp-head"><div><h1 class="tp-title" tabindex="-1">Tables</h1><p class="tp-sub">' + plural(S.tables.length, 'table', 'tables') + ' · ' + allRun + ' eating · ' + allBilled + ' bill printed · ' + (S.tables.length - allRun - allBilled) + ' free</p></div>' +
        '<div class="tp-acts">' + (pick ? '' : '<button type="button" class="tp-btn" data-act="joinStart">Join tables</button>') + (can('menu') ? '<button type="button" class="tp-btn" data-act="goto" data-arg="tablesSetup">Edit tables</button>' : '') + '</div></header>' +
        '<div class="tp-bar">' + tabs + leg + '</div>' +
        (pick ? joinBar(pick) : '') +
        (list.length ? '<div class="ttiles tp-grid">' + tiles + '</div>' : '<p class="empty">' + (can('menu') ? 'No tables here yet. Click Edit tables to add some.' : 'No tables here yet. Ask the owner or manager to add them.') + '</p>') +
        (pick ? '<p class="hint">Click the tables pushed together for one group. They share one bill.</p>' : '') + '</div>' + navHtml('tables');
    }
    return '<div class="screen">' + banner() +
      '<h1 class="vh">Tables</h1>' +
      // Areas as a dark rounded pill with an icon for each (owner request 28 Nov 2026), like the app's own top toolbar.
      (S.areas.length ? '<div class="subbar" style="padding-top:12px"><div class="seg apill" role="group" aria-label="Area">' + S.areas.map(function (a) { var on = UI.area === a.id; return '<button class="ap' + (on ? ' on' : '') + '" data-act="area" data-arg="' + a.id + '" aria-pressed="' + on + '">' + ic(areaIcon(a.name), 20, 2) + '<span>' + esc(a.name) + '</span></button>'; }).join('') + '</div></div>' : '') +
      '<div class="legend2 lg-row"><span class="lg-items"><span><i style="border:1.5px dashed var(--free-line);background:var(--surface)"></i>Free ' + counts.free + '</span><span><i style="border:2px solid #B81104;background:#B81104"></i>Running ' + counts.run + '</span><span><i style="border:2px solid #7A0B03;background:#7A0B03"></i>Bill printed ' + counts.billed + '</span>' + (counts.joined ? '<span><i class="jlegend"></i>Joined ' + counts.joined + '</span>' : '') + '</span>' +
        (pick ? '' : '<button class="chipbtn sm" data-act="joinStart">' + ic('link', 16, 2.2) + '<span>Join</span></button>') +
        (can('menu') ? '<button class="chipbtn sm" data-act="goto" data-arg="tableMgmt">' + ic('pencil', 16) + '<span>Manage</span></button>' : '') + '</div>' +
      (pick ? joinBar(pick) : '') +
      (list.length ? '<div class="ttiles">' + tiles + '</div>' : '<p class="empty">' + (can('menu') ? 'No tables here yet. Tap Edit to add some.' : 'No tables here yet. Ask the owner or manager to add them.') + '</p>') +
      (pick ? '<p class="hint" style="padding:0 20px">Tap the tables pushed together for one group. They share one bill.</p>' : '') + '</div>' + navHtml('tables');
  };

  // ===== Orders: every running order on one board (owner request 8 Dec 2026, top bar between Tables and Kitchen).
  // Shows saved orders not yet paid: dine-in, takeaway, delivery, Zomato and Swiggy, with kitchen status.
  function liveOrders() {
    return S.orders.filter(function (o) { return inBranch(o) && ((o.status === 'open' && orderSaved(o) && liveLines(o).length) || o.status === 'billed'); })
      .sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; });
  }
  function orderStage(o) {
    if (o.status === 'billed') return ['bill', 'Bill printed, not paid'];
    var ks = o.kots || [];
    if (ks.some(function (k) { return k.status === 'new' || k.status === 'preparing'; })) return ['cook', 'Cooking'];
    if (ks.length && ks.every(function (k) { return k.status === 'served'; })) return ['served', 'Served'];
    if (ks.length && ks.every(function (k) { return k.status === 'ready' || k.status === 'served'; })) return ['ready', 'Ready'];
    return ['saved', 'Saved'];
  }
  // The two app tabs show the shop's own delivery apps (Zomato and Swiggy in India, Talabat and Careem in the UAE, ...).
  var ORD_TABS = [['all', 'All'], ['din', 'Dine-in'], ['tak', 'Takeaway'], ['del', 'Delivery'], ['zom', 'Zomato'], ['swg', 'Swiggy']];
  function ordTabs() { var a = deliveryApps(); return ORD_TABS.slice(0, 4).concat(a[0] ? [['zom', a[0].name]] : [], a[1] ? [['swg', a[1].name]] : []); }
  function ordTabOf(o) { var a = deliveryAppIds(); return o.platform && o.platform === a[0] ? 'zom' : o.platform && o.platform === a[1] ? 'swg' : o.platform ? 'del' : o.type === 'dine_in' ? 'din' : o.type === 'takeaway' ? 'tak' : 'del'; }
  SCREENS.orders = function () {
    setTop('surface');
    var all = liveOrders(), f = UI.ordTab || 'all';
    var cnt = {}; all.forEach(function (o) { var t = ordTabOf(o); cnt[t] = (cnt[t] || 0) + 1; });
    var list = f === 'all' ? all : all.filter(function (o) { return ordTabOf(o) === f; });
    var tabs = '<div class="ord-tabs" role="group" aria-label="Show">' + ordTabs().map(function (t) {
      var n = t[0] === 'all' ? all.length : (cnt[t[0]] || 0);
      return '<button type="button" class="chip ord-t ord-t-' + t[0] + '" data-act="ordTab" data-arg="' + t[0] + '" aria-pressed="' + (f === t[0]) + '">' + t[1] + ' <span class="ord-c">' + n + '</span></button>';
    }).join('') + '</div>';
    var total = list.reduce(function (s, o) { return s + billOf(o).total; }, 0);
    var cards = list.map(function (o) {
      var b = billOf(o), st = orderStage(o), m = minsSince(o.createdAt), ls = liveLines(o);
      var items = ls.slice(0, 4).map(function (l) { return '<li><span class="ord-q">' + esc(E.qtyLabel(l)) + '×</span> ' + esc(lineTitle(l)) + '</li>'; }).join('') + (ls.length > 4 ? '<li class="t2">+ ' + (ls.length - 4) + ' more</li>' : '');
      return '<article class="ord-card ord-' + st[0] + (o.platform === 'zomato' ? ' src-zom' : o.platform === 'swiggy' ? ' src-swg' : '') + '">' +
        '<div class="ord-top"><b class="ord-tok">' + esc(o.token ? tokenOf(o) : o.invoiceNo || 'Order') + '</b><span class="ord-min' + (m >= LATE_MIN ? ' late' : '') + '">' + ic('clock', 14, 2.2) + m + ' min</span></div>' +
        '<div class="ord-where">' + srcBadge(o) + (o.customer && (o.customer.name || o.customer.phone) ? ' <span class="t2">· ' + esc(o.customer.name || o.customer.phone) + '</span>' : '') + '</div>' +
        '<ul class="ord-items">' + items + '</ul>' +
        '<div class="ord-foot"><span class="ord-st ord-st-' + st[0] + '">' + st[1] + '</span><b class="tnum">' + moneyC(b.total) + '</b></div>' +
        // Owner 8 Dec 2026: the card opens the Collect form with the full bill, not the menu screen.
        '<div class="ord-btns">' + (can('collect') ? '<button type="button" class="btn btn-primary ord-pay" data-act="openCollect" data-arg="' + o.id + '">Collect ' + moneyC(b.total) + '</button>' : '<button type="button" class="btn btn-outline ord-pay" data-act="billDetail" data-arg="' + o.id + '">View bill</button>') +
        (o.status === 'open' && can('sell') ? '<button type="button" class="link ord-add" data-act="openOrder" data-arg="' + o.id + '">+ Add dishes</button>' : '') +
        (o.status === 'billed' && !o.payments.length && !o.olp && can('sell') ? '<button type="button" class="link ord-add" data-act="editBill" data-arg="' + o.id + '">✎ Edit bill</button>' : '') + '</div></article>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Orders</h1></div>' +
      '<div class="content ord-screen">' + tabs +
      '<p class="ord-sum"><b>' + plural(list.length, 'order', 'orders') + ' running</b> · ' + moneyC(total) + '</p>' +
      (list.length ? '<div class="ord-grid">' + cards + '</div>' : '<p class="empty">No running orders' + (f === 'all' ? '' : ' here') + '. New orders show here once saved.</p>') +
      '</div></div>' + navHtml('');
  };
  SCREENS.kitchen = function () {
    setTop('surface');
    var tk = todayKey();
    var sec = UI.kdSection || 'all';
    if (sec !== 'all' && !S.categories.some(function (c) { return c.id === sec; })) sec = UI.kdSection = 'all';
    var filt = UI.kdFilter || 'all';
    var catOf = kItemCat;
    var sid = curStation(), multi = multiStation(), stCount = {};
    if (multi) sec = 'all';
    var tickets = [];
    S.orders.forEach(function (o) {
      if (o.status === 'void') return;
      var oCx = o.status === 'cancelled';
      o.kots.forEach(function (k, idx) {
        if (k.day !== tk) return;
        // A ticket whose food was all cancelled shows as a red CANCELLED ticket until the cook clears it.
        if (oCx || (k.items.length && k.items.every(function (it) { return it.cancelled; }))) {
          if (k.status === 'served') return;
          var cItems = sid ? k.items.filter(function (it) { return stationOfItem(it) === sid; }) : sec === 'all' ? k.items : k.items.filter(function (it) { return catOf(it) === sec; });
          // Cleared tickets leave All but stay in the Cancelled tab for the rest of the day.
          if (cItems.length) tickets.push({ o: o, k: k, idx: idx, items: cItems, other: 0, st: 'cancelled', others: [], whole: oCx, cleared: !!k.cxCleared });
          return;
        }
        if (multi) kotStations(k).forEach(function (x) { var v = kSt(k, x); if (v === 'new' || v === 'preparing') { stCount[x] = (stCount[x] || 0) + 1; } });
        if (multi && (k.status === 'new' || k.status === 'preparing')) stCount[''] = (stCount[''] || 0) + 1;
        var stt = sid ? kSt(k, sid) : k.status;
        // Served tickets live in their own Served tab (owner request 6 Dec 2026); All shows them only with "Show served".
        var items = sid ? k.items.filter(function (it) { return stationOfItem(it) === sid; }) : sec === 'all' ? k.items : k.items.filter(function (it) { return catOf(it) === sec; });
        if (!items.length) return;
        var others = sid ? kotStations(k).filter(function (x) { return x !== sid; }).map(stationName) : [];
        tickets.push({ o: o, k: k, idx: idx, items: items, other: k.items.length - items.length, st: stt, others: others });
        // Some dishes cancelled on a ticket that is still going (or already served): list just those dishes
        // in the Cancelled tab too, so every cancellation of the day is in one place (owner, 6 Dec 2026).
        var cxIt = items.filter(function (it) { return it.cxQty || it.cancelled; });
        if (cxIt.length) tickets.push({ o: o, k: k, idx: idx, items: cxIt, other: 0, st: 'cancelled', others: [], partial: true, was: stt, cleared: true });
      });
    });
    var counts = { new: 0, preparing: 0, ready: 0, cancelled: 0 };
    tickets.forEach(function (t) { if (counts[t.st] != null) counts[t.st]++; });
    var inAll = function (t) { return !t.cleared && (t.st !== 'served' || UI.kitchenAll); };
    var shown = tickets.filter(function (t) { return filt === 'all' ? inAll(t) : t.st === filt; });
    var allN = tickets.filter(inAll).length;
    counts.served = tickets.filter(function (t) { return t.st === 'served'; }).length;
    shown.sort(function (a, b) { return (a.st === 'served') - (b.st === 'served') || (a.k.at < b.k.at ? -1 : a.k.at > b.k.at ? 1 : 0); });
    // A new-ticket chime when more tickets arrive while this screen is open (only if switched on).
    var newCame = UI.kdPrevNew != null && counts.new > UI.kdPrevNew && S.settings.kitchenSound;
    UI.kdPrevNew = counts.new;
    var cx = kdCancels(tk, sid), cxNew = false;
    if (UI.kdCxKnown) cx.forEach(function (c) { if (!UI.kdCxKnown[c.id]) cxNew = true; });
    UI.kdCxKnown = {}; cx.forEach(function (c) { UI.kdCxKnown[c.id] = 1; });
    // Never play both at once (owner, 6 Dec 2026): the cancel warning goes first, then the new-order bell after it ends.
    if (cxNew && cxSoundOn()) kdQueue('cancel');
    if (newCame) kdQueue('new');
    UI.kdCxSeen = UI.kdCxSeen || {};
    var cxShow = cx.filter(function (c) { return !UI.kdCxSeen[c.id]; });
    var cxBar = cxShow.length ? '<div class="kx-cx" role="alert"><span class="kx-cx-ic" aria-hidden="true">' + ic('alert', 20, 2.4) + '</span><div class="kx-cx-list">' +
      cxShow.slice(0, 4).map(function (c) { return '<p><b>' + esc(c.where) + ' · KOT ' + c.kots.join(', ') + '</b><span>' + esc(c.text) + '</span></p>'; }).join('') +
      (cxShow.length > 4 ? '<p><span>and ' + (cxShow.length - 4) + ' more</span></p>' : '') +
      '</div><button type="button" class="kx-cx-ok" data-act="kdCxOk">Got it</button></div>' : '';
    // Kitchen screen v2 (owner request 2 Dec 2026): big readable tickets, one clear next step on each,
    // tap a dish to tick it off, tabs to filter, and a calm "all caught up" screen when there is nothing to cook.
    var TYPE = { dine_in: ['Dine-in', 'dinein'], takeaway: ['Takeaway', 'takeaway'], delivery: ['Delivery', 'scooter'] };
    var ST = { new: 'New', preparing: 'Cooking', ready: 'Ready', served: 'Served', cancelled: 'Cancelled' };
    var cards = shown.map(function (t) {
      var o = t.o, k = t.k, key = o.id + ':' + t.idx, kn = 'KOT ' + k.no, stt = t.st, skey = key + ':' + sid;
      var until = stt === 'served' || stt === 'ready' ? ((sid && k.st_at && k.st_at[sid + ':' + stt]) || k['at_' + stt] || '') : '';
      var age = kdAge(k.at, until);
      var ty = o.platform ? [whereOf(o).split(' #')[0], 'bag'] : (TYPE[o.type] || ['Order', 'bag']);
      // Big name on the ticket: the table (T2), the token (#12) or the partner order number; the small line says what kind.
      var wh = whereOf(o) || '', big, bigLbl;
      if (o.token) { big = '#' + o.token; bigLbl = 'Token'; }
      else if (o.platform) { big = o.platformOrderId ? '#' + o.platformOrderId : ty[0]; bigLbl = ty[0]; }
      else if (o.type === 'dine_in' && /^Tables? /.test(wh)) { big = wh.replace(/^Tables? /, ''); bigLbl = /^Tables /.test(wh) ? 'Tables' : 'Table'; }
      else { big = ty[0]; bigLbl = ty[0]; }
      var done = 0;
      var items = t.items.map(function (it) {
        var q = it.unit === 'kg' ? E.qtyLabel(it) : String(it.qty - (it.cancelled ? 0 : (it.cxQty || 0))), ii = k.items.indexOf(it);
        if (it.cancelled || stt === 'cancelled') return '<li><div class="kx-it kx-cxit"><span class="kx-q">' + esc(it.unit === 'kg' ? E.qtyLabel(it) : String(t.partial && it.cxQty ? it.cxQty : it.qty)) + '</span><span class="kx-n"><span class="kx-nm">' + esc(it.name + (it.variant ? ' (' + it.variant + ')' : '')) + '</span></span><span class="kx-cxtag">Cancelled</span></div></li>';
        if (it.done) done++;
        return '<li><button type="button" class="kx-it' + (it.done ? ' done' : '') + '" data-act="kxItem" data-arg="' + key + ':' + ii + '" aria-pressed="' + (it.done ? 'true' : 'false') + '" aria-label="' + esc(q + ' ' + it.name) + (it.done ? ', done' : ', tap when done') + '">' +
          '<span class="kx-q' + (q.length > 3 ? ' sm' : '') + '">' + esc(q) + '</span><span class="kx-n"><span class="kx-nm">' + esc(it.name + (it.variant ? ' (' + it.variant + ')' : '')) + '</span>' +
          (it.addons && it.addons.length ? '<span class="kx-mod">+ ' + esc(it.addons.join(', ')) + '</span>' : '') +
          (it.cxQty ? '<span class="kx-cxtag">' + it.cxQty + ' cancelled</span>' : '') +
          (it.note ? '<span class="kx-inote">' + ic('alert', 14, 2.4) + esc(it.note) + '</span>' : '') + '</span>' +
          '<span class="kx-chk" aria-hidden="true">' + ic('check', 16, 3) + '</span></button></li>';
      }).join('');
      var liveN = stt === 'cancelled' ? 0 : t.items.filter(function (it) { return !it.cancelled; }).length;
      var btns = '';
      if (stt === 'new') {
        btns = '<button type="button" class="kx-btn kx-go kx-start" data-act="kotNext" data-arg="' + skey + '" aria-label="Start cooking, ' + kn + '">' + ic('pot', 20, 2.2) + '<span>Start cooking</span></button>' +
          '<button type="button" class="kx-btn kx-alt" data-act="kotReady" data-arg="' + skey + '" aria-label="Mark ready, ' + kn + '">' + ic('check', 18, 2.6) + '<span>Ready</span></button>';
      } else if (stt === 'preparing') {
        btns = '<button type="button" class="kx-btn kx-go kx-ready" data-act="kotNext" data-arg="' + skey + '" aria-label="Mark ready, ' + kn + '">' + ic('check', 20, 2.6) + '<span>Mark ready</span></button>';
      } else if (stt === 'cancelled' && t.cleared) {
        btns = '<button type="button" class="kx-btn kx-alt kx-cxre" data-act="kdCxPrint" data-arg="' + key + '" aria-label="Reprint cancel slip, ' + kn + '">' + ic('printer', 18, 2.2) + '<span>Reprint cancel slip</span></button>';
      } else if (stt === 'cancelled') {
        btns = '<button type="button" class="kx-btn kx-go kx-cxclear" data-act="kdCxClear" data-arg="' + key + '" aria-label="Clear cancelled ' + kn + '">' + ic('check', 20, 2.6) + '<span>Clear</span></button>' +
          '<button type="button" class="kx-btn kx-alt kx-cxre" data-act="kdCxPrint" data-arg="' + key + '" aria-label="Reprint cancel slip, ' + kn + '">' + ic('printer', 18, 2.2) + '<span>Reprint slip</span></button>';
      } else if (stt === 'ready') {
        btns = '<button type="button" class="kx-btn kx-go kx-served" data-act="kotNext" data-arg="' + skey + '" aria-label="Served, ' + kn + '">' + ic('check', 20, 2.6) + '<span>Served</span></button>';
      }
      var fresh = stt === 'new' && age.mins < 1;
      return '<article class="kot kx-t st-' + stt + ' ' + age.cls + (fresh ? ' fresh' : '') + (stt === 'ready' ? ' is-ready' : '') + (stt === 'served' ? ' is-served' : '') + '" data-since="' + esc(k.at) + '" data-until="' + esc(until) + '" aria-label="' + esc(bigLbl + ' ' + big + ', ' + ST[stt]) + '">' +
        '<header class="kx-th"><span class="kx-id"><span class="kx-lbl">' + ic(ty[1], 15, 2.2) + esc(bigLbl === ty[0] ? ty[0] : bigLbl + ' · ' + ty[0]) + '</span><span class="kx-big">' + esc(big) + '</span></span>' +
        (stt === 'cancelled' ? '<span class="kx-time"><span class="kx-cxbig">' + ic('alert', 16, 2.6) + 'CANCELLED</span>' : '<span class="kx-time">' + (stt === 'ready' ? '<span class="kx-rdy">' + ic('check', 14, 3) + 'Ready</span>' : '') + '<span class="kot-timer" role="timer" aria-label="Waiting ' + age.mins + ' minutes">' + age.text + '</span>') + '</span></header>' +
        '<div class="kx-meta"><span class="kx-st"><i aria-hidden="true"></i>' + ST[stt] + '</span><span class="kx-kot">KOT ' + k.no + '</span>' + (t.partial ? '<span class="kx-kot kx-was">Rest: ' + ST[t.was] + '</span>' : '') + (k.by ? '<span class="kx-by">' + ic('user', 13, 2.2) + esc(k.by) + '</span>' : '') +
        (liveN > 1 ? '<span class="kx-prog' + (done === liveN ? ' all' : '') + '">' + done + '/' + liveN + '</span>' : '') +
        (stt === 'cancelled' ? '' : '<button type="button" class="kx-print kx-reprint" data-act="printKot" data-arg="' + skey + '" aria-label="Reprint ' + kn + '">' + ic('printer', 16, 2.1) + '<span>Reprint</span></button>') + '</div>' +
        '<ul class="kx-items">' + items + '</ul>' +
        (k.note ? '<p class="kx-onote">' + ic('note', 16, 2.2) + '<span>' + esc(k.note) + '</span></p>' : '') +
        (t.other ? '<p class="kx-other">' + ic('pot', 14, 2.2) + '+ ' + plural(t.other, 'item', 'items') + ' for ' + esc(t.others.length ? t.others.join(', ') : 'other sections') + '</p>' : '') +
        (btns ? '<div class="kx-act">' + btns + '</div>' : '') + '</article>';
    }).join('');
    var who = UI.user ? UI.user.name : '';
    var back = staffMode() && UI.user && UI.user.role === 'kitchen' ? '' : '<button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button>';
    var full = document.fullscreenEnabled ? '<button type="button" class="kx-ib" data-act="kdFull" aria-label="Full screen">' + ic('expand', 19, 2.2) + '</button>' : '';
    var opts = '<option value="all">All sections</option>' + S.categories.slice().sort(function (a, b) { return a.sort - b.sort; }).map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (sec === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var tabs = [['all', 'All', allN], ['new', 'New', counts.new], ['preparing', 'Cooking', counts.preparing], ['ready', 'Ready', counts.ready], ['served', 'Served', counts.served], ['cancelled', 'Cancelled', counts.cancelled]].map(function (x) {
      return '<button type="button" class="kx-tab kx-tab-' + x[0] + (filt === x[0] ? ' on' : '') + '" data-act="kdFilter" data-arg="' + x[0] + '" aria-pressed="' + (filt === x[0]) + '"><span>' + x[1] + '</span><b class="tnum">' + x[2] + '</b></button>';
    }).join('');
    var snd = S.settings.kitchenSound;
    var sound = '<button type="button" class="kx-snd' + (snd ? ' on' : '') + '" data-act="kdSound" aria-pressed="' + (snd ? 'true' : 'false') + '" aria-label="' + (snd ? 'Bell for new orders is on' : 'Bell for new orders is off') + '">' + ic(snd ? 'bell' : 'belloff', 18, 2.2) + '<span>' + (snd ? 'Bell on' : 'Bell off') + '</span></button>';
    var empty = (filt === 'all' ? allN : tickets.length)
      ? '<div class="kx-empty"><span class="kx-eic">' + ic('check', 34, 2.6) + '</span><h2>Nothing in ' + esc({ new: 'New', preparing: 'Cooking', ready: 'Ready', served: 'Served', cancelled: 'Cancelled' }[filt] || 'this list') + '</h2><p>Tap All to see every order.</p><button type="button" class="kx-btn kx-alt" data-act="kdFilter" data-arg="all">Show all orders</button></div>'
      : '<div class="kx-empty"><span class="kx-eic">' + ic('pot', 38, 2.2) + '</span><h2>All caught up</h2><p>New orders show here the moment a KOT is sent' + (snd ? ', and the bell rings.' : '.') + '</p>' +
        (snd ? '<span class="kx-epill">' + ic('bell', 16, 2.2) + 'Bell is on</span>' : '<button type="button" class="kx-btn kx-alt" data-act="kdSound">' + ic('bell', 18, 2.2) + '<span>Turn on the bell</span></button>') + '</div>';
    setTimeout(kdStart, 0);
    // Keep the chosen tab in view when the tab row scrolls sideways on a phone.
    setTimeout(function () { try { var on = document.querySelector('.kx-tabs .kx-tab.on'), row = on && on.parentNode; if (row && row.scrollWidth > row.clientWidth) { var l = on.offsetLeft - row.offsetLeft, r = l + on.offsetWidth; if (l < row.scrollLeft) row.scrollLeft = l - 8; else if (r > row.scrollLeft + row.clientWidth) row.scrollLeft = r - row.clientWidth + 8; } } catch (e) {} }, 0);
    return '<div class="screen kds kx">' + banner() +
      // Soft blurred KIRO logo behind the tickets, like the Home dashboard (owner request 2 Dec 2026).
      '<div class="kx-bgwrap" aria-hidden="true"><img class="kx-bglogo" alt="" src="' + KIRO_MARK_SRC + '"></div>' +
      '<div class="kitchen-top kx-top">' + back +
      '<div class="kitchen-profile kx-brand" aria-label="Signed in as ' + esc(who || 'kitchen') + '"><span class="kx-logo" aria-hidden="true">' + ic('pot', 22, 2.2) + '</span><span class="kitchen-who"><h1 class="kitchen-title">' + esc(sid ? stationName(sid) : multi ? 'All kitchens' : 'Kitchen') + '</h1>' +
      '<span class="kx-by"><span>by</span>' + kiroMark('kx-by-img') + '<span class="sr">KIRO</span></span></span></div>' +
      '<span class="kd-right kx-right"><span class="kx-clock"><span class="kd-live" aria-hidden="true"></span><span class="kd-clock" id="kd-clock">' + kdClock() + '</span></span>' + sound + full +
      (who ? '<span class="kx-chef">' + ic('user', 14, 2.2) + esc(who) + '</span>' : '') +
      '<button class="kx-ib kitchen-menu-btn" data-act="kitchenMenu" aria-label="Kitchen menu, show served orders, refresh and sign out">' + ic('dots', 22, 2.2) + '</button></span>' +
      '</div>' +
      '<div class="kx-bar"><div class="kx-tabs" role="group" aria-label="Show orders">' + tabs + '</div>' + (multi ? '<div class="kx-stns" role="group" aria-label="Which kitchen this screen shows">' + [['', 'All kitchens', 'grid']].concat(stations().map(function (x) { return [x.id, x.name, x.icon || 'pot']; })).map(function (x) {
        var on = sid === x[0], n = stCount[x[0]] || 0;
        return '<button type="button" class="kx-stn' + (on ? ' on' : '') + '" data-act="kdStation" data-arg="' + esc(x[0]) + '" aria-pressed="' + on + '">' + ic(x[2], 17, 2.2) + '<span>' + esc(x[1]) + '</span>' + (n ? '<b class="tnum">' + n + '</b>' : '') + '</button>';
      }).join('') + '</div>' : '<div class="kx-sec">' + ic('grid', 16, 2.2) + '<span class="sr">Section</span><select id="kd-section" data-ch="kdSection" aria-label="Section">' + opts + '</select></div>') +
      '<span class="kx-legend" aria-label="Ticket colour shows waiting time"><span><i class="g"></i>Under 10 min</span><span><i class="o"></i>10–20 min</span><span><i class="r"></i>Over 20 min</span></span></div>' +
      cxBar +
      (cards ? '<div class="kots kx-grid">' + cards + '</div>' : empty) +
      '</div>' + navHtml('');
  };
  // Minutes and seconds since the KOT was sent; colour by age: green under 10, orange under 20, red 20 and over.
  function kdAge(since, until) {
    var end = until ? new Date(until).getTime() : Date.now();
    var s = Math.max(0, Math.floor((end - new Date(since).getTime()) / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60, mins = Math.floor(s / 60);
    var text = (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(sec).padStart(2, '0');
    return { text: text, mins: mins, cls: mins < 10 ? 'kd-g' : mins < 20 ? 'kd-o' : 'kd-r' };
  }
  function kdClock() { return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: TZ }); }
  // Updates the timers, colours and clock every second without redrawing the screen.
  var kdTimer = null;
  function kdTick() {
    if (UI.screen !== 'kitchen') { clearInterval(kdTimer); kdTimer = null; return; }
    var c = document.getElementById('kd-clock'); if (c) c.textContent = kdClock();
    Array.prototype.forEach.call(document.querySelectorAll('.kds .kx-t[data-since]'), function (el) {
      var a = kdAge(el.getAttribute('data-since'), el.getAttribute('data-until'));
      var t = el.querySelector('.kot-timer');
      if (t && t.textContent !== a.text) {
        var lbl = 'Waiting ' + a.mins + ' minutes', tr = window.KiroI18N && KiroI18N.translate(lbl);
        t.textContent = a.text; t.setAttribute('aria-label', tr || lbl);
      }
      ['kd-g', 'kd-o', 'kd-r'].forEach(function (k) { el.classList.toggle(k, k === a.cls); });
    });
  }
  function kdStart() { if (!kdTimer) kdTimer = setInterval(kdTick, 1000); }
  // New-order sound (owner request 2 Dec 2026): a loud service bell, rung three times, made in code (no recording).
  // Each strike is a few bell tones that fade out; a compressor lifts the level so it is heard over a busy kitchen.
  function kdAudioCtx() {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    var ctx = UI.kdAudio || (UI.kdAudio = new AC());
    if (ctx.state === 'suspended' && ctx.resume && !ctx.startRendering) { try { var pr = ctx.resume(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {} }
    if (!UI.kdOut) {
      var comp = ctx.createDynamicsCompressor(), master = ctx.createGain();
      comp.threshold.value = -20; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.25;
      master.gain.value = 1.4;
      comp.connect(master); master.connect(ctx.destination);
      UI.kdOut = comp;
    }
    return ctx;
  }
  function kdBellStrike(ctx, t) {
    var f0 = 1320, parts = [[1, 1, 1.9], [2.76, 0.55, 0.9], [5.4, 0.32, 0.55], [8.93, 0.18, 0.35], [0.5, 0.25, 1.2]];
    parts.forEach(function (p) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f0 * p[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5 * p[1], t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
      o.connect(g); g.connect(UI.kdOut);
      o.start(t); o.stop(t + p[2] + 0.05);
    });
  }
  function kdChime() {
    try {
      var ctx = kdAudioCtx(); if (!ctx) return;
      var t = ctx.currentTime + 0.03;
      [0, 0.42, 0.84].forEach(function (d) { kdBellStrike(ctx, t + d); });
      if (navigator.vibrate) try { navigator.vibrate([120, 300, 120, 300, 120]); } catch (e) {}
    } catch (e) { /* no sound on this device */ }
  }
  window.kiroKitchenBell = kdChime;
  // Cancel warning (owner, 6 Dec 2026): a classic, pleasant three-note falling chime (E - C - A), played twice,
  // like a shop or airport announcement chime. Warm and mid-pitched, so it is easy to tell apart from the
  // high, bright new-order bell, without the harsh buzz of the first version.
  // Clear version (owner, 6 Dec 2026): each note has a crisp start (a short bright "tick", like a mallet on a bar)
  // and dies away before the next one, so the three notes never blur together.
  function kdChimeNote(ctx, f, at, len, vol) {
    [[1, 1], [2, 0.35], [3, 0.12], [4.2, 0.06]].forEach(function (h, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(), end = at + len / (1 + i * 0.8);
      o.type = 'sine'; o.frequency.value = f * h[0];
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol * h[1], at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g); g.connect(UI.kdOut);
      o.start(at); o.stop(end + 0.03);
    });
    // mallet tick: a very short high click that makes the start of each note sharp
    var c = ctx.createOscillator(), cg = ctx.createGain();
    c.type = 'triangle'; c.frequency.value = f * 6;
    cg.gain.setValueAtTime(vol * 0.25, at); cg.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
    c.connect(cg); cg.connect(UI.kdOut); c.start(at); c.stop(at + 0.05);
  }
  function kdCancelSound() {
    UI.kdCxRang = (UI.kdCxRang || 0) + 1;
    try {
      var ctx = kdAudioCtx(); if (!ctx) return;
      var t = ctx.currentTime + 0.03;
      [0, 1.3].forEach(function (d) {
        kdChimeNote(ctx, 659.25, t + d, 0.42, 0.62);
        kdChimeNote(ctx, 523.25, t + d + 0.36, 0.42, 0.62);
        kdChimeNote(ctx, 440.0, t + d + 0.72, 0.7, 0.66);
      });
      if (navigator.vibrate) try { navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {}
    } catch (e) { /* no sound on this device */ }
  }
  // One sound at a time: each waits for the one before to finish.
  var KD_LEN = { cancel: 3300, new: 2600 };
  function kdQueue(kind) {
    if (kind === 'cancel' && UI.kdLastCx && Date.now() - UI.kdLastCx < 3000) return;
    if (kind === 'cancel') UI.kdLastCx = Date.now();
    var now = Date.now(), start = Math.max(now + 50, UI.kdSndFree || 0);
    UI.kdSndFree = start + KD_LEN[kind];
    UI.kdSndLog = (UI.kdSndLog || []).concat([[kind, start]]);
    setTimeout(kind === 'cancel' ? kdCancelSound : kdChime, start - now);
  }
  window.kiroCancelSound = kdCancelSound;
  // Phones only allow sound after a tap: wake the kitchen sound on the first tap anywhere.
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, function () { try { if (S.settings && S.settings.kitchenSound) kdAudioCtx(); } catch (e) {} }, { capture: true, passive: true });
  });

  // ----- History (v321): one list of everything, newest first, like a payments app.
  // Bills, expenses, supplier payments, credit paid back and stock in/out, each with who, how much and when.
  var HIST_KINDS = [['all', 'All'], ['bills', 'Bills'], ['exp', 'Expenses'], ['money', 'Credit paid'], ['stock', 'Stock']];
  function histKinds() { return HIST_KINDS.filter(function (k) { return k[0] === 'all' || k[0] === 'bills' || (k[0] === 'exp' && can('expenses')) || (k[0] === 'money' && can('credit')) || (k[0] === 'stock' && can('menu')); }); }
  // "26 h 47 min" instead of "1607 min" (owner report 5 Dec 2026).
  function minsLabel(m) { m = Math.max(0, Math.round(m)); if (m < 60) return m + ' min'; var h = Math.floor(m / 60), r = m % 60; return h + ' h' + (r ? ' ' + r + ' min' : ''); }
  function agoText(at) {
    var m = Math.round((Date.now() - new Date(at)) / 60000);
    if (m < 1) return 'Just now';
    if (m < 60) return plural(m, 'minute', 'minutes') + ' ago';
    var h = Math.round(m / 60);
    if (h < 24 && dayKeyOf(at) === todayKey()) return plural(h, 'hour', 'hours') + ' ago';
    if (dayKeyOf(at) === shiftDay(todayKey(), -1)) return 'Yesterday, ' + fmtTime(at);
    return fmtDate(at) + ', ' + fmtTime(at);
  }
  function histEntries(kind) {
    var out = [], M = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank', credit: 'Credit', platform: 'Online app', other: 'Other' };
    var names = {};
    if (can('credit')) creditBook().forEach(function (r) { names[r.key] = r.name || r.phone || 'Customer'; });
    if (kind === 'all' || kind === 'bills') S.orders.forEach(function (o) {
      if (!inBranch(o) || (o.status === 'open' && !o.lines.length)) return;
      var b = o.snapshot || billOf(o), at = o.billedAt || o.createdAt, st = o.status;
      var paidBy = (o.payments || []).map(function (q) { return M[q.method] || 'Other'; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(' + ');
      var state = st === 'void' || st === 'cancelled' ? ['Cancelled', 'bad'] : st === 'paid' ? [paidBy ? 'Paid by ' + paidBy : 'Paid', 'good'] : st === 'open' ? ['Order open', 'warn'] : ['Not paid', 'warn'];
      out.push({ at: at, money: st === 'void' || st === 'cancelled' ? 0 : (b.total || 0), dir: 'in', act: 'billDetail', arg: o.id, icon: 'receipt',
        top: 'Bill · ' + whereOf(o), title: o.token ? tokenOf(o) : o.invoiceNo ? 'Bill ' + o.invoiceNo : 'Order, not billed yet',
        amt: '+' + moneyC(b.total || 0), state: state, find: [o.invoiceNo, o.token, whereOf(o), o.customer && o.customer.name].join(' ') });
    });
    if ((kind === 'all' || kind === 'exp') && can('expenses')) {
      (S.expenses || []).forEach(function (e) {
        if (!inBranch(e)) return;
        var ow = expOwed(e), later = expIsUnpaid(e);
        // Bought on credit (owner 18 Dec 2026): no money left the shop when the bill came, so it is not counted in "Out".
        // The money goes out only when it is paid ("Old bill paid" rows). Tap a not-paid bill to record the payment.
        if (later) {
          var paidSoFar = e.amountPaise - ow;
          out.push({ at: e.at, money: 0, dir: 'owe', act: ow && can('expenses') ? 'expPayOpen' : 'goto', arg: ow && can('expenses') ? e.id : 'expenses', icon: 'up',
            top: ow ? 'Bill to pay · ' + (e.category || 'Expense') : 'Bill from', title: e.supplier || e.category || 'Expense', amt: moneyC(e.amountPaise),
            state: ow ? [(paidSoFar ? 'Part paid · ' : 'Not paid · ') + moneyC(ow) + ' left · Tap to pay', 'warn'] : ['Paid in full later', 'good'], find: [e.supplier, e.category, e.note, ow ? 'not paid to pay' : ''].join(' ') });
          return;
        }
        out.push({ at: e.at, money: e.amountPaise, dir: 'out', act: 'goto', arg: 'expenses', icon: 'up',
          top: 'Paid to', title: e.supplier || e.category || 'Expense', amt: '−' + moneyC(e.amountPaise),
          state: [(e.supplier ? e.category + ' · ' : '') + (M[e.method] || 'Paid'), ''], find: [e.supplier, e.category, e.note].join(' ') });
      });
      (S.expensePays || []).forEach(function (q) {
        if (!inBranch(q)) return;
        var e = (S.expenses || []).filter(function (x) { return x.id === q.expId; })[0];
        out.push({ at: q.at, money: q.amountPaise, dir: 'out', act: 'goto', arg: 'expenses', icon: 'up',
          top: 'Paid to', title: (e && (e.supplier || e.category)) || 'Supplier', amt: '−' + moneyC(q.amountPaise), state: ['Old bill paid · ' + (M[q.method] || 'Paid'), ''], find: e ? [e.supplier, e.category].join(' ') : '' });
      });
    }
    if ((kind === 'all' || kind === 'money') && can('credit')) (S.ledger || []).forEach(function (l) {
      if (l.type !== 'repayment') return;
      out.push({ at: l.at, money: l.amountPaise, dir: 'in', act: 'goto', arg: 'credit', icon: 'down',
        top: 'Received from', title: names[l.key] || 'Customer', amt: '+' + moneyC(l.amountPaise), state: ['Credit paid back · ' + (M[l.method] || 'Paid'), 'good'], find: names[l.key] || '' });
    });
    if ((kind === 'all' || kind === 'stock') && can('menu')) (S.stockMoves || []).forEach(function (m) {
      var it = stockById(m.itemId), inn = m.delta > 0;
      out.push({ at: m.at, money: 0, dir: 'stock', act: 'goto', arg: 'stock', icon: 'box',
        top: m.kind === 'count' ? 'Stock counted' : inn ? 'Stock in' : 'Stock out', title: it ? it.name : 'Stock item',
        amt: (inn ? '+' : '−') + qtyText(Math.abs(m.delta)) + ' ' + ((it && it.unit) || ''), state: [m.reason || '', ''], find: (it ? it.name : '') + ' ' + (m.reason || '') });
    });
    if (billsTodayOnly()) { var tk0 = todayKey(); out = out.filter(function (x) { return dayKeyOf(x.at) === tk0; }); }
    return out.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }
  // Bills still to pay to suppliers, on top of History (owner request 18 Dec 2026): total, and a Pay button per bill.
  function histOweCard(hk) {
    if (!(hk === 'all' || hk === 'exp') || !can('expenses')) return '';
    var due = (S.expenses || []).filter(function (e) { return inBranch(e) && expOwed(e) > 0; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; });
    if (!due.length) return '';
    var tot = due.reduce(function (t, e) { return t + expOwed(e); }, 0), open = !!UI.histOweOpen;
    var rows = (open ? due : due.slice(0, 3)).map(function (e) {
      return '<li><span><b>' + esc(e.supplier || e.category || 'Expense') + '</b><em>' + esc(e.category || '') + ' · ' + esc(agoText(e.at)) + '</em></span><b class="ow-amt">' + moneyC(expOwed(e)) + '</b>' +
        '<button type="button" class="btn btn-sm ow-pay" data-act="expPayOpen" data-arg="' + esc(e.id) + '">Pay</button></li>';
    }).join('');
    return '<section class="ow-card" aria-label="Bills to pay"><header><span><b>To pay suppliers</b><em>' + plural(due.length, 'bill', 'bills') + ' not paid yet</em></span><b class="ow-tot">' + moneyC(tot) + '</b></header>' +
      '<ul>' + rows + '</ul>' + (due.length > 3 ? '<button type="button" class="link ow-more" data-act="histOweMore">' + (open ? 'Show less' : 'Show all ' + due.length) + '</button>' : '') + '</section>';
  }
  SCREENS.history = function () {
    setTop('surface');
    var kinds = histKinds(), hk = UI.histKind || 'all';
    if (!kinds.some(function (k) { return k[0] === hk; })) hk = 'all';
    var q = (UI.histFind || '').trim().toLowerCase();
    var list = histEntries(hk).filter(function (x) { return !q || (x.title + ' ' + x.top + ' ' + x.find + ' ' + x.amt).toLowerCase().indexOf(q) >= 0; }).slice(0, 400);
    var months = [], byMonth = {};
    list.forEach(function (x) {
      var mk = dayKeyOf(x.at).slice(0, 7);
      if (!byMonth[mk]) { byMonth[mk] = { key: mk, rows: [], inP: 0, outP: 0 }; months.push(byMonth[mk]); }
      var g = byMonth[mk]; g.rows.push(x); if (x.dir === 'in') g.inP += x.money; else if (x.dir === 'out') g.outP += x.money;
    });
    var monthName = function (mk) { return new Date(mk + '-15T12:00:00Z').toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };
    var row = function (x) {
      return '<button class="hx-row" data-act="' + x.act + '" data-arg="' + esc(x.arg) + '"><span class="hx-ic hx-' + x.dir + '" aria-hidden="true">' + ic(x.icon, 22, 2.2) + '</span>' +
        '<span class="hx-mid"><span class="hx-top">' + esc(x.top) + '</span><span class="hx-title">' + esc(x.title) + '</span><span class="hx-when">' + esc(agoText(x.at)) + '</span></span>' +
        '<span class="hx-right"><span class="hx-amt hx-a-' + x.dir + '">' + esc(x.amt) + '</span>' + (x.state[0] ? '<span class="hx-state ' + x.state[1] + '">' + esc(x.state[0]) + '</span>' : '') + '</span></button>';
    };
    var body = months.map(function (g) {
      // Balance for the month = money in (bills, credit paid back) − money out (expenses, supplier payments).
      var bal = g.inP - g.outP;
      return '<div class="hx-month"><span class="hx-mname">' + monthName(g.key) + '<small>In <b class="hx-a-in">' + moneyC(g.inP) + '</b> · Out <b class="hx-a-outm">' + moneyC(g.outP) + '</b></small></span>' +
        '<span class="hx-mbal"><small>Balance</small><b class="' + (bal < 0 ? 'hx-neg' : 'hx-a-in') + '">' + (bal < 0 ? '−' : '') + moneyC(Math.abs(bal)) + '</b></span></div>' +
        '<div class="hx-list">' + g.rows.map(row).join('') + '</div>';
    }).join('');
    return '<div class="screen hx-screen">' + banner() +
      '<h1 class="sr-only">History</h1>' +
      '<div class="hx-searchbar"><span class="hx-s-ic" aria-hidden="true">' + ic('search', 22, 2) + '</span><input class="hx-find" id="hist-find" data-in="histFind" type="search" placeholder="Search history" autocomplete="off" value="' + esc(UI.histFind || '') + '" aria-label="Search history">' +
        (can('reports') ? '<button class="hx-filt hx-dl" data-act="reportPdf" aria-label="Statements" title="Statements">' + ic('download', 21, 2.2) + '</button>' : '') + // Statements sits beside the filter (owner request 29 Nov 2026)
        '<button class="hx-filt' + (hk !== 'all' ? ' on' : '') + '" data-act="histFilters" aria-label="Filter">' + ic('sliders', 22, 2) + '</button></div>' +
      // Statements sits under the search bar (owner request 29 Nov 2026)
      // One tidy row under the search bar: the filter chips (when open) scroll on the left, Statements stays on the right.
      '<div class="hx-tools">' +
        (UI.histShowKinds || hk !== 'all' ? '<div class="hist-kinds" role="group" aria-label="Show">' + kinds.map(function (k) { return '<button class="chip" data-act="histKind" data-arg="' + k[0] + '" aria-pressed="' + (hk === k[0]) + '">' + k[1] + '</button>'; }).join('') + '</div>' : '<span class="hx-tools-sp"></span>') +
      '</div>' +   // To pay card lives on the Home dashboard only (owner 18 Dec 2026, 11:30 pm)
      (body || '<p class="empty" style="padding:24px 16px">' + (q ? 'Nothing matches “' + esc(UI.histFind) + '”.' : 'Nothing yet. Bills and expenses show here as they happen.') + '</p>') +
      '</div>' + navHtml('history');
  };
  SCREENS.bills = function () {
    setTop('surface');
    var damagedHtml = (UI.damaged || []).map(function (d) {
      var label = d && d.invoiceNo ? 'Bill ' + String(d.invoiceNo).slice(0, 24) : 'A saved bill';
      return '<div class="li" style="align-items:flex-start"><span class="aic bad" aria-hidden="true">' + ic('alert', 22) + '</span>' +
        '<span class="grow"><span class="t1">' + esc(label) + '</span><span class="t2">This bill could not be read. Its other bills are fine.</span></span>' +
        '<button class="btn btn-soft btn-sm" data-act="removeDamaged" data-arg="' + UI.damaged.indexOf(d) + '">Remove</button></div>';
    }).join('');
    var list = billsList(billsF()).sort(function (a, b) {
      var ao = a.status === 'open' ? 0 : 1, bo = b.status === 'open' ? 0 : 1;
      if (ao !== bo) return ao - bo;
      return (a.billedAt || a.createdAt) < (b.billedAt || b.createdAt) ? 1 : -1;
    });
    if (isDesk()) return deskBills(list, damagedHtml);
    var f = function (k, label) { return '<button class="chip" data-act="billsFilter" data-arg="' + k + '" aria-pressed="' + (UI.billsFilter === k) + '">' + label + '</button>'; };
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Bills</h1></div>' +
      billsBar() +
      '<div style="padding:12px 16px">' + (damagedHtml ? '<div class="panel" style="margin-bottom:12px">' + damagedHtml + '</div>' : '') +
      (list.length ? '<div class="panel">' + list.map(billRow).join('') + '</div>' : '<p class="empty">No bills here.</p>') + '</div></div>' + navHtml('bills');
  };

  // Range chart (like a seasonal range graph): sales as a line with dots, soft pink columns behind it that get
  // darker where there were more bills, and a highlighted window (the busiest stretch by default, or wherever
  // the owner taps) with its highest, average and lowest. Drawn with an SVG line plus HTML dots and labels,
  // so text stays readable at any screen width.
  // Background made for the Home banner (wide, not the square opening art): deep crimson with a warm glow on
  // the left where the numbers sit, fine banknote-style rings on the right that fade towards the middle,
  // two soft light ribbons and a light grain. Drawn once on a canvas and kept as an image.
  window.kiroHeroArt = function () {
    if (window.__kiroHeroArt !== undefined) return window.__kiroHeroArt;
    try {
      var W = 1600, H = 720, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var x = cv.getContext('2d');
      var g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#C9170B'); g.addColorStop(0.45, '#9E1006'); g.addColorStop(1, '#4E0602');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      var glow = function (cx, cy, r, c0) { var rg = x.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, c0); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.fillRect(0, 0, W, H); };
      glow(320, 200, 620, 'rgba(255,150,110,0.30)');
      glow(1350, 760, 700, 'rgba(30,0,0,0.45)');
      glow(1180, 120, 420, 'rgba(255,205,160,0.16)');
      // Rings: wavy concentric loops around a point on the right, drawn on their own layer, then faded leftwards.
      var L = document.createElement('canvas'); L.width = W; L.height = H; var y = L.getContext('2d');
      var cx = 1330, cy = 250;
      for (var i = 0; i < 70; i++) {
        var r = 50 + i * 10, waves = 14, amp = 7 + i * 0.24, a = 0.09 + 0.15 * (1 - i / 70);
        y.beginPath();
        for (var k = 0; k <= 360; k++) {
          var t = k * Math.PI / 180, rr = r + amp * Math.sin(waves * t + i * 0.18);
          var px = cx + rr * Math.cos(t) * 1.15, py = cy + rr * Math.sin(t) * 0.82;
          if (k) y.lineTo(px, py); else y.moveTo(px, py);
        }
        y.strokeStyle = 'rgba(255,236,224,' + a.toFixed(3) + ')'; y.lineWidth = 1; y.stroke();
      }
      // Fine guilloche band across the bottom right.
      for (var j = 0; j < 26; j++) {
        y.beginPath();
        for (var px2 = 500; px2 <= W; px2 += 4) {
          var py2 = H - 120 + j * 5 + 26 * Math.sin(px2 / 90 + j * 0.35) * Math.sin(px2 / 410);
          if (px2 === 500) y.moveTo(px2, py2); else y.lineTo(px2, py2);
        }
        y.strokeStyle = 'rgba(255,230,215,0.07)'; y.lineWidth = 1; y.stroke();
      }
      var fade = y.createLinearGradient(0, 0, W, 0);
      fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.36, 'rgba(0,0,0,1)'); fade.addColorStop(0.58, 'rgba(0,0,0,0.2)'); fade.addColorStop(0.72, 'rgba(0,0,0,0)');
      y.globalCompositeOperation = 'destination-out'; y.fillStyle = fade; y.fillRect(0, 0, W, H); y.globalCompositeOperation = 'source-over';
      x.drawImage(L, 0, 0);
      // A few soft light sparkles in the ring area.
      [[1080, 110, 3], [1460, 520, 2.4], [1190, 600, 2], [1530, 180, 2.6], [980, 420, 1.8]].forEach(function (b) {
        var sg = x.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2] * 9); sg.addColorStop(0, 'rgba(255,240,225,0.55)'); sg.addColorStop(1, 'rgba(255,240,225,0)');
        x.fillStyle = sg; x.fillRect(b[0] - b[2] * 9, b[1] - b[2] * 9, b[2] * 18, b[2] * 18);
      });
      // Two soft light ribbons.
      var ribbon = function (y0, y1, y2, w, a) {
        x.save(); x.globalAlpha = a; x.beginPath(); x.moveTo(-50, y0); x.bezierCurveTo(W * 0.3, y1, W * 0.6, y2, W + 50, y0 + 60);
        x.lineTo(W + 50, y0 + 60 + w); x.bezierCurveTo(W * 0.6, y2 + w, W * 0.3, y1 + w, -50, y0 + w); x.closePath();
        var lg = x.createLinearGradient(0, y0, 0, y0 + w); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,225,205,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = lg; x.fill(); x.restore();
      };
      ribbon(470, 300, 640, 70, 0.10); ribbon(560, 420, 700, 34, 0.08);
      // Light grain so the red looks printed, not flat.
      var img = x.getImageData(0, 0, W, H), d = img.data, seed = 7;
      for (var p = 0; p < d.length; p += 4) { seed = (seed * 16807) % 2147483647; var nz = ((seed / 2147483647) - 0.5) * 10; d[p] += nz; d[p + 1] += nz; d[p + 2] += nz; }
      x.putImageData(img, 0, 0);
      // Edge shading for depth.
      var v = x.createRadialGradient(W * 0.45, H * 0.45, H * 0.3, W * 0.5, H * 0.5, W * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(25,0,0,0.38)');
      x.fillStyle = v; x.fillRect(0, 0, W, H);
      window.__kiroHeroArt = cv.toDataURL('image/jpeg', 0.86);
    } catch (e) { window.__kiroHeroArt = ''; }
    return window.__kiroHeroArt;
  };

  // Wave chart: a smooth line with a soft gradient under it, and a scrubber (thin line + ring + value on top)
  // that follows the finger. Starts at "now". Used in the Home banner.
  // Tap-bar chart: soft pale bars; the tapped bar lights up green with a glow, a dashed line shows the
  // average, and small chips on top show that bar's sales, bills and how it compares with the average.
  function tapBars(o) {
    // Bar graph: tap a bar to light it up; the chips on top show that bar's money, bills and how it compares with the average.
    var v = o.values, n = v.length; if (!n) return '';
    var maxV = Math.max.apply(null, v.concat([0])), sum = v.reduce(function (s, x) { return s + x; }, 0);
    var used = v.filter(function (x) { return x > 0; }).length, avg = used ? Math.round(sum / used) : 0;
    var best = 0; v.forEach(function (x, i) { if (x > v[best]) best = i; });
    if (o.def === 'last' || !sum) best = n - 1;
    var sel = (UI.rcSel && UI.rcSel[o.id] != null && UI.rcSel[o.id] < n) ? UI.rcSel[o.id] : best;
    // A round top for the scale, in four even steps (₹1k, ₹2k, ₹5k ... ₹1L).
    var rup = maxV / 100, step = 250;
    if (rup > 0) { var raw = rup * 1.05 / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))); step = [1, 2, 2.5, 5, 10].map(function (k) { return k * mag; }).filter(function (x) { return x >= raw; })[0]; }
    var top = step * 4 * 100, pct = function (x) { return Math.min(100, x / top * 100).toFixed(2); };
    var short = function (p) {
      var r = p / 100, f = function (x) { return (Math.round(x * 10) / 10).toString(); };
      var cs = CURSYM();
      if (!isIN()) return r === 0 ? '0' : r >= 1e6 ? cs + f(r / 1e6) + 'M' : r >= 1e3 ? cs + f(r / 1e3) + 'k' : cs + Math.round(r);
      return r === 0 ? '0' : r >= 1e7 ? cs + f(r / 1e7) + 'Cr' : r >= 1e5 ? cs + f(r / 1e5) + 'L' : r >= 1e3 ? cs + f(r / 1e3) + 'k' : cs + Math.round(r);
    };
    var diff = avg ? Math.round((v[sel] - avg) * 100 / avg) : 0;
    var chip = function (k, val, cls) { return '<span class="tb-chip"><span>' + k + '</span><i></i><b class="' + (cls || '') + '">' + val + '</b></span>'; };
    var chips = '<div class="tb-chips">' + chip(esc(o.full[sel]), moneyC(v[sel])) + chip('Bills', String(o.counts[sel] || 0)) +
      (avg ? chip('vs average', (diff > 0 ? '+' : '') + diff + '%', diff >= 0 ? 'up' : 'down') : '') + '</div>';
    var yl = [4, 3, 2, 1, 0].map(function (k) { return '<span style="bottom:' + (k * 25) + '%">' + short(step * k * 100) + '</span>'; }).join('');
    var every = Math.max(1, Math.ceil(n / (o.maxLabels || 8)));
    var bars = v.map(function (x, i) {
      return '<button type="button" class="tb-col' + (i === sel ? ' on' : '') + (x ? '' : ' zero') + '" data-act="rcSel" data-arg="' + o.id + '|' + i + '" aria-label="' + esc(o.full[i]) + ': ' + moneyC(x) + '"' + (i === sel ? ' aria-pressed="true"' : '') + '>' +
        '<span class="tb-up"><span class="tb-bar" style="height:' + (x ? Math.max(2, pct(x)) : 0) + '%"></span></span>' +
        '<span class="tb-dn"><span class="tb-refl"></span></span>' +
        '<span class="tb-x">' + ((i % every === 0 || i === sel || i === n - 1) ? esc(o.labels[i]) : '') + '</span></button>';
    }).join('');
    return '<div class="tb' + (o.cls ? ' ' + o.cls : '') + '">' + chips + '<div class="tb-panel" style="--tb-h:' + (o.height || 200) + 'px"><div class="tb-y" aria-hidden="true">' + yl + '</div><div class="tb-plot">' + bars + '</div></div></div>';
  }

  (function () {
    function place(wv, frac) {
      var info = JSON.parse(wv.getAttribute('data-wv')), path = wv.querySelector('.wv-line'), n = info.v.length;
      frac = Math.max(0, Math.min(1, frac));
      var L = path.getTotalLength(), x = frac * 300, lo = 0, hi = L, pt = path.getPointAtLength(0);
      for (var k = 0; k < 22; k++) { var mid = (lo + hi) / 2; pt = path.getPointAtLength(mid); if (pt.x < x) lo = mid; else hi = mid; }
      var i = Math.round(frac * (n - 1));
      wv.querySelector('.wv-bar').style.left = (frac * 100) + '%';
      var dot = wv.querySelector('.wv-dot'); dot.style.left = (frac * 100) + '%'; dot.style.top = (pt.y) + '%';
      var lab = wv.querySelector('.wv-val'); lab.style.left = (frac * 100) + '%'; lab.style.transform = 'translateX(' + (-frac * 100) + '%)';
      lab.innerHTML = '<b>' + moneyC(info.v[i]) + '</b> <span>' + esc(info.l[i]) + '</span>';
    }
    window.__wvPlaceAll = function () { [].forEach.call(document.querySelectorAll('.wv'), function (wv) { if (!wv.__placed) { wv.__placed = 1; place(wv, 1); } }); };
    var active = null;
    function at(ev) { var r = active.querySelector('.wv-plot').getBoundingClientRect(); place(active, (ev.clientX - r.left) / r.width); }
    document.addEventListener('pointerdown', function (ev) { var w = ev.target.closest && ev.target.closest('.wv'); if (!w) return; active = w; w.classList.add('wv-on'); at(ev); });
    document.addEventListener('pointermove', function (ev) { if (active) { ev.preventDefault(); at(ev); } else { var w = ev.target.closest && ev.target.closest('.wv'); if (w && ev.pointerType === 'mouse') { active = w; at(ev); active = null; } } }, { passive: false });
    var end = function () { if (active) { active.classList.remove('wv-on'); active = null; } };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
    new MutationObserver(function () { window.__wvPlaceAll(); }).observe(document.documentElement, { childList: true, subtree: true });
  })();


  SCREENS.reports = function () {
    // Reports, told as one simple story for the owner. One switch at the top (Today, Yesterday, Last 7 days,
    // This month) drives everything below it, and every figure is compared with the period just before it.
    setTop('surface');
    var tk = todayKey(), P = UI.rpP || 'today';
    if (P === 'range' && !(UI.rpFrom && UI.rpTo)) P = UI.rpP = 'today';
    var keysFor = function (p) {
      var out = [], i;
      if (p === 'range') { for (var kk = UI.rpFrom; kk <= UI.rpTo; kk = shiftDay(kk, 1)) out.push(kk); return out; }
      if (p === 'today') return [tk];
      if (p === 'yesterday') return [shiftDay(tk, -1)];
      if (p === 'week') { for (i = 6; i >= 0; i--) out.push(shiftDay(tk, -i)); return out; }
      var dom = parseInt(tk.slice(8, 10), 10);
      for (i = dom - 1; i >= 0; i--) out.push(shiftDay(tk, -i));
      return out;
    };
    var keys = keysFor(P), prevKeys = keys.map(function (k) { return shiftDay(k, -keys.length); });
    var sumStats = function (ks) {
      var a = { keys: ks, days: [], bills: [], sales: 0, count: 0, discounts: 0, taxable: 0, taxRows: {}, by: { upi: 0, cash: 0, card: 0, credit: 0, platform: 0 }, unpaid: 0, expTotal: 0, voidCount: 0, voidTotal: 0 };
      ks.forEach(function (k) {
        var d = dayStats(k); a.days.push(d);
        a.bills = a.bills.concat(d.bills); a.sales += d.sales; a.count += d.count; a.discounts += d.discounts; a.taxable += d.taxable;
        Object.keys(d.by).forEach(function (m) { a.by[m] = (a.by[m] || 0) + d.by[m]; });
        Object.keys(d.taxRows).forEach(function (t) { a.taxRows[t] = (a.taxRows[t] || 0) + d.taxRows[t]; });
        a.unpaid += d.unpaid; a.expTotal += d.expTotal; a.voidCount += d.voidCount; a.voidTotal += d.voidTotal;
      });
      return a;
    };
    var cur = sumStats(keys), prv = sumStats(prevKeys);
    var rl = P === 'range' ? rangeLabel(UI.rpFrom, UI.rpTo) : '';
    var name = P === 'range' ? (keys.length === 1 ? 'on ' + rl : 'from ' + rl) : { today: 'today', yesterday: 'yesterday', week: 'in the last 7 days', month: 'this month' }[P];
    var prevName = P === 'range' ? (keys.length === 1 ? 'the day before' : 'the ' + keys.length + ' days before') : { today: 'yesterday', yesterday: 'the day before', week: 'the 7 days before', month: 'the same days last month' }[P];
    var hourLabel = function (h) { return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); };
    var hourOf = function (iso) { return parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hour12: false }).format(new Date(iso)), 10); };
    var dayLabel = function (k, long) { return new Date(k + 'T12:00:00Z').toLocaleDateString('en-IN', long ? { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' } : (P === 'week' ? { weekday: 'short', timeZone: 'UTC' } : P === 'range' ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { day: 'numeric', timeZone: 'UTC' })); };
    // 1. The answer, in one sentence, with the change from the period before.
    var diff = cur.sales - prv.sales;
    var cmp = !prv.sales && !cur.sales ? '' : diff === 0 ? '<span class="r2-cmp">Same as ' + prevName + '</span>'
      : '<span class="r2-cmp ' + (diff > 0 ? 'up' : 'down') + '">' + (diff > 0 ? '↑ ' : '↓ ') + moneyC(Math.abs(diff)) + (diff > 0 ? ' more' : ' less') + ' than ' + prevName + '</span>';
    // Same rich pill as Bills (owner request 28 Nov 2026): colour icon tiles, plus a Date button for any day or range.
    var pillBtns = '<div class="bf-when" role="group" aria-label="Period">' + [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'Last 7 days', '7 days'], ['month', 'This month', 'Month']].map(function (x) {
      return '<button type="button" class="ap' + (P === x[0] ? ' on' : '') + '" data-act="rpP" data-arg="' + x[0] + '" aria-pressed="' + (P === x[0]) + '">' + tileIc(x[0] === 'month' ? 'month' : x[0]) + '<span class="lg">' + x[1] + '</span>' + (x[2] ? '<span class="sh" aria-hidden="true">' + x[2] + '</span>' : '') + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="ap bf-date' + (P === 'range' ? ' on' : '') + '" data-act="rpDate" aria-pressed="' + (P === 'range') + '" aria-label="' + (P === 'range' ? 'Dates ' + rl + ', change' : 'Pick dates') + '">' + tileIc('date') + '<span>' + (P === 'range' ? rl : 'Date') + '</span></button>';
    // One filter on computers and laptops (owner request 18 Dec 2026; phones keep the pill): a single button shows the period in use; tapping it opens every choice.
    var perName = P === 'range' ? rl : { today: 'Today', yesterday: 'Yesterday', week: 'Last 7 days', month: 'This month' }[P] || 'Today';
    var oneFilter = !!DASH_MQ.matches;
    var periodBtns = !oneFilter ? pillBtns : '<button type="button" class="r2-filter" data-act="rpDate" aria-haspopup="dialog" aria-label="Showing ' + esc(perName) + '. Change period">' +
      ic('calendar', 20, 2) + '<span class="r2-fl">' + esc(perName) + '</span>' + ic('chevron', 18, 2.4) + '</button>';
    var hero = '<section class="r2-hero"><span class="r2-krow"><span class="r2-k">You sold ' + name + '</span><span class="r2-kbtns"><button class="chipbtn sm" data-act="goto" data-arg="closeday">' + ic('moon', 16) + '<span>Close day</span></button>' + (oneFilter ? '' : '<button type="button" class="bf-mini rp-mini' + ((P || 'today') !== 'today' ? ' on' : '') + '" data-act="rpDate" aria-label="' + (P === 'range' ? 'Dates ' + rl + ', change' : 'Pick dates') + '">' + tileIc('date', 20) + '</button>') + '</span></span><span class="r2-big tnum">' + moneyC(cur.sales) + '</span>' +
      '<span class="r2-sub">' + (cur.count ? 'from ' + plural(cur.count, 'bill', 'bills') + ' · average bill ' + moneyC(E.divRound(cur.sales, cur.count)) : 'No bills yet') + '</span>' + cmp + '</section>';
    // 2. Where the money is: four boxes, each with one line that says what it means.
    var received = cur.by.cash + cur.by.upi + cur.by.card + cur.by.platform, toCollect = cur.by.credit + Math.max(0, cur.unpaid), left = cur.sales - cur.expTotal;
    var box = function (cls, label, v, note, act, arg) { return '<button class="r2-box ' + cls + '"' + (act ? ' data-act="' + act + '" data-arg="' + arg + '"' : ' disabled') + '><span class="r2-bl">' + label + '</span><span class="r2-bv tnum">' + v + '</span><span class="r2-bn">' + note + '</span></button>'; };
    var boxes = '<div class="r2-boxes">' +
      box('good', 'Money received', moneyC(received), 'Cash, UPI, card and online apps', null) +
      box(toCollect ? 'warn' : '', 'Still to collect', moneyC(toCollect), toCollect ? 'Credit and bills not paid yet' : 'Everyone has paid', toCollect ? 'goto' : null, 'credit') +
      box('', 'Spent', moneyC(cur.expTotal), 'Expenses you entered ' + name, 'goto', 'expenses') +
      box(left >= 0 ? 'good' : 'bad', left >= 0 ? 'Left after spending' : 'Spent more than sold', moneyC(Math.abs(left)), 'Sales minus expenses', null) + '</div>';
    // Branches: the owner can see one branch or all of them, with sales per branch.
    if (multiBranch() && isOwner()) {
      var brSeg = '<div class="seg r2-brseg" role="group" aria-label="Branch"><button type="button" data-act="brScope" data-arg="cur" aria-pressed="' + !UI.brAll + '">' + esc(curBranch().name) + '</button><button type="button" data-act="brScope" data-arg="all" aria-pressed="' + !!UI.brAll + '">All branches</button></div>';
      var brRows = '';
      if (UI.brAll) {
        brRows = '<section class="card r2-brs"><h2 class="sect" style="margin:0">Sales by branch</h2>' + branches().map(function (bb) {
          var tot = 0, n = 0;
          S.orders.forEach(function (o) { if (o.billedAt && (o.status === 'billed' || o.status === 'paid') && keys.indexOf(dayKeyOf(o.billedAt)) >= 0 && branchOf(o).id === bb.id) { tot += o.snapshot.total; n++; } });
          return '<div class="li"><span class="grow"><span class="t1">' + esc(bb.name) + '</span><span class="t2">' + plural(n, 'bill', 'bills') + '</span></span><b class="tnum">' + moneyC(tot) + '</b></div>';
        }).join('') + '</section>';
      }
      hero = brSeg + hero; boxes = boxes + brRows;
    }
    // 3. Range chart: by hour for one day, by day for a longer period, with the busiest stretch highlighted.
    var labels = [], vs = [], cs = [], best = -1;
    if (keys.length === 1) {
      var hr = [], hc = []; for (var h = 0; h < 24; h++) { hr.push(0); hc.push(0); }
      cur.bills.forEach(function (o) { var x = hourOf(o.billedAt); hr[x] += o.snapshot.total; hc[x]++; });
      var lo = 24, hi = -1; hr.forEach(function (v, i) { if (v) { lo = Math.min(lo, i); hi = Math.max(hi, i); } });
      if (hi < 0) { lo = 8; hi = 22; } else { lo = Math.max(0, Math.min(lo, 8)); hi = Math.min(23, Math.max(hi, 22)); }
      for (var j = lo; j <= hi; j++) { labels.push(hourLabel(j).replace(' ', '')); vs.push(hr[j]); cs.push(hc[j]); }
    } else {
      cur.days.forEach(function (d, i) { labels.push(dayLabel(keys[i])); vs.push(d.sales); cs.push(d.count); });
    }
    vs.forEach(function (v, i) { if (v > 0 && (best < 0 || v > vs[best])) best = i; });
    var fullLabel = function (i) { return keys.length === 1 ? labels[i].replace(/(AM|PM)$/, ' $1') : dayLabel(keys[i], true); };
    var chart = tapBars({ id: 'rp-' + P, labels: labels, full: labels.map(function (l, i) { return fullLabel(i); }), values: vs, counts: cs, height: 190, maxLabels: keys.length === 1 ? 8 : 10 });
    var chartCard = '<section class="r2-card"><h2 class="r2-h">' + (keys.length === 1 ? 'When you sold' : 'Sales each day') + '</h2>' +
      (best >= 0 ? '<p class="r2-p">' + (keys.length === 1 ? 'Busiest time: <b>' + fullLabel(best) + '</b> (' + moneyC(vs[best]) + ')' : 'Best day: <b>' + fullLabel(best) + '</b> (' + moneyC(vs[best]) + ')') + '.</p>' : '<p class="r2-p">No sales ' + name + ' yet.</p>') + chart + '</section>';
    // 4. What sold: the top dishes by money, with a bar to compare them at a glance.
    var items = {};
    cur.bills.forEach(function (o) {
      liveLines(o).forEach(function (l, i) {
        var kk = lineTitle(l), r = items[kk] = items[kk] || { name: kk, qty: 0, amount: 0 };
        r.qty = round3(r.qty + Number(l.qty)); r.amount += (o.snapshot.lines[i] || { gross: 0 }).gross;
      });
    });
    var all = Object.keys(items).map(function (k) { return items[k]; }).sort(function (a, b) { return b.amount - a.amount; });
    var top = all.slice(0, 5), topMax = top.length ? top[0].amount : 0;
    var soldCard = '<section class="r2-card"><h2 class="r2-h">What sold most</h2>' + (top.length ? top.map(function (r, i) {
      return '<div class="r2-row"><span class="r2-n">' + (i + 1) + '</span><span class="grow"><span class="r2-rt"><span class="t1">' + esc(r.name) + '</span><span class="tnum">' + moneyC(r.amount) + '</span></span>' +
        '<span class="r2-meter"><i style="width:' + (topMax ? Math.max(3, Math.round(r.amount * 100 / topMax)) : 0) + '%"></i></span><span class="t2">' + r.qty + ' sold</span></span></div>'; }).join('') +
      (all.length > 5 ? '<p class="t2" style="margin:8px 0 0">And ' + plural(all.length - 5, 'more dish', 'more dishes') + '.</p>' : '') : '<p class="r2-p">Nothing sold ' + name + ' yet.</p>') + '</section>';
    // 5. How people paid: one split bar and the amounts.
    var payList = [['cash', 'Cash', '#2E7D5B'], ['upi', 'UPI', '#6B4FD8'], ['card', 'Card', '#2F80ED'], ['platform', 'Online apps', '#E0531F'], ['credit', 'Credit', '#E9B949'], ['unpaid', 'Not paid yet', '#B7B7B7']];
    var payVals = payList.map(function (x) { return x[0] === 'unpaid' ? Math.max(0, cur.unpaid) : (cur.by[x[0]] || 0); });
    var payTot = payVals.reduce(function (s, v) { return s + v; }, 0);
    var payCard = '<section class="r2-card"><h2 class="r2-h">How people paid</h2>' + (payTot ? '<div class="r2-split">' + payList.map(function (x, i) {
      return payVals[i] ? '<i style="width:' + (payVals[i] * 100 / payTot).toFixed(2) + '%;background:' + x[2] + '" title="' + x[1] + '"></i>' : ''; }).join('') + '</div>' +
      payList.map(function (x, i) { return payVals[i] ? '<div class="r2-pay"><span><i class="r2-dot" style="background:' + x[2] + '"></i>' + x[1] + '</span><span class="tnum">' + moneyC(payVals[i]) + ' <span class="t2">' + Math.round(payVals[i] * 100 / payTot) + '%</span></span></div>' : ''; }).join('')
      : '<p class="r2-p">No payments ' + name + ' yet.</p>') + '</section>';
    // 6. Things to notice: short plain sentences, only the ones that matter right now.
    var notes = [];
    var tone = function (t, icon, text, act, arg, btn) { notes.push('<div class="r2-note ' + t + '"><span class="r2-ni" aria-hidden="true">' + ic(icon, 20, 2) + '</span><span class="grow">' + text + '</span>' + (act ? '<button class="link" data-act="' + act + '" data-arg="' + arg + '">' + btn + '</button>' : '') + '</div>'); };
    if (cur.count && prv.count) {
      var aNow = E.divRound(cur.sales, cur.count), aPrev = E.divRound(prv.sales, prv.count);
      if (aNow !== aPrev) tone(aNow > aPrev ? 'good' : 'warn', 'chart', 'Customers spent <b>' + moneyC(aNow) + '</b> per bill, ' + (aNow > aPrev ? 'up' : 'down') + ' from ' + moneyC(aPrev) + ' ' + prevName + '.');
    }
    var bestQty = all.slice().sort(function (a, b) { return b.qty - a.qty; })[0];
    if (bestQty) tone('', 'pot', '<b>' + esc(bestQty.name) + '</b> was ordered most (' + bestQty.qty + ' sold).');
    if (toCollect) tone('warn', 'clock', '<b>' + moneyC(toCollect) + '</b> is still to be collected.', 'goto', 'credit', 'Credit book');
    if (cur.voidCount) tone('bad', 'alert', plural(cur.voidCount, 'bill was', 'bills were') + ' cancelled, worth <b>' + moneyC(cur.voidTotal) + '</b>. Check they were real mistakes.', 'goto', 'bills', 'See bills');
    if (cur.discounts) tone('', 'receipt', 'You gave <b>' + moneyC(cur.discounts) + '</b> in discounts.');
    if (cur.count && !cur.expTotal && (P === 'week' || P === 'month' || (P === 'range' && keys.length > 1))) tone('warn', 'wallet', 'No expenses entered ' + name + '. Add them so “Left after spending” is true.', 'goto', 'expenses', 'Add');
    var noteCard = notes.length ? '<section class="r2-card"><h2 class="r2-h">Things to notice</h2>' + notes.join('') + '</section>' : '';
    // 7. GST: folded away, for the accountant.
    var taxKeys = Object.keys(cur.taxRows), gstTotal = taxKeys.reduce(function (s, k) { return s + cur.taxRows[k]; }, 0);
    var gstCard = '<details class="r2-card r2-gst"><summary><span class="r2-h">GST ' + name + '</span><span class="tnum">' + moneyC(gstTotal) + '</span></summary>' +
      '<p class="t2" style="margin:4px 0 8px">For your accountant. This money is not yours: it is paid to the government when you file GST.</p>' +
      (taxKeys.length ? '<div class="sumrow"><span>Taxable value</span><span>' + money(cur.taxable) + '</span></div>' + taxKeys.map(function (k) { return '<div class="sumrow"><span>' + esc(k) + '</span><span>' + money(cur.taxRows[k]) + '</span></div>'; }).join('') : '<p class="t2" style="margin:0">No GST collected.</p>') +
      '<div class="sumrow"><span>Discounts given</span><span>' + money(cur.discounts) + '</span></div></details>';
    return '<div class="screen">' + banner() +
      '<h1 class="vh">Reports</h1>' +
      '<div class="content r2">' + (oneFilter ? '<div class="r2-period1">' + periodBtns + '</div>' : '') +   // phones: no period pills; the red calendar picks the period (owner 18 Dec 2026)
       hero + boxes +
      '<div class="r2-grid">' + chartCard + soldCard + payCard + noteCard + '</div>' + gstCard + rptLibraryCard() + '</div></div>' + navHtml('reports');
  };

  // ===== Report library (owner request 8 Dec 2026): the reports a big POS such as Toast lists, built from
  // KIRO's own data. Every report uses the same period switch as Reports and can be downloaded as a CSV file.
  // Money is in paise throughout; figures come from saved bill snapshots, so they match the printed bills.
  function rptKeys(P) {
    var tk = todayKey(), out = [], i;
    if (P === 'range' && UI.rpFrom && UI.rpTo) { for (var kk = UI.rpFrom; kk <= UI.rpTo; kk = shiftDay(kk, 1)) out.push(kk); return out; }
    if (P === 'yesterday') return [shiftDay(tk, -1)];
    if (P === 'week') { for (i = 6; i >= 0; i--) out.push(shiftDay(tk, -i)); return out; }
    if (P === 'month') { var dom = parseInt(tk.slice(8, 10), 10); for (i = dom - 1; i >= 0; i--) out.push(shiftDay(tk, -i)); return out; }
    return [tk];
  }
  function rptPeriodName(P, keys) {
    if (P === 'range') return keys.length === 1 ? fmtDayKey(keys[0]) : fmtDayKey(keys[0]) + ' to ' + fmtDayKey(keys[keys.length - 1]);
    return { today: 'Today', yesterday: 'Yesterday', week: 'Last 7 days', month: 'This month' }[P] || 'Today';
  }
  function fmtDayKey(k) { return new Date(k + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }
  function rptHour(iso) { return parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hour12: false }).format(new Date(iso)), 10) % 24; }
  function rptHourLabel(h) { return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM') + ' to ' + ((h + 1) % 12 || 12) + ((h + 1) % 24 < 12 ? ' AM' : ' PM'); }
  function rptCtx(keys) {
    var set = {}; keys.forEach(function (k) { set[k] = 1; });
    var inK = function (iso) { return !!iso && !!set[dayKeyOf(iso)]; };
    var bills = S.orders.filter(function (o) { var at = o.paidAt || o.billedAt; return o.status === 'paid' && at && inK(at) && inBranch(o); });
    var invoiced = S.orders.filter(function (o) { return o.billedAt && (o.status === 'billed' || o.status === 'paid') && inK(o.billedAt) && inBranch(o); });
    return { keys: keys, inK: inK, bills: bills, invoiced: invoiced,
      voids: S.orders.filter(function (o) { return (o.status === 'void' || o.status === 'cancelled') && inK(o.voidedAt || o.updatedAt) && inBranch(o); }),
      exps: (S.expenses || []).filter(function (e) { return inK(e.at) && inBranch(e); }),
      sales: bills.reduce(function (s, o) { return s + o.snapshot.total; }, 0) };
  }
  function rptSourceOf(o) {
    if (o.platform) return o.platform === 'zomato' ? 'Zomato' : o.platform === 'swiggy' ? 'Swiggy' : String(o.platform);
    if (o.qr) return 'QR order';
    return TYPE_LABEL[o.type] || o.type;
  }
  function rptSectionOf(itemId) {
    var it = S.items.find(function (i) { return i.id === itemId; });
    var c = it && S.categories.find(function (x) { return x.id === it.categoryId; });
    return c ? c.name : (String(itemId || '').indexOf('open:') === 0 ? 'Open items' : 'Other');
  }
  // Each sold line with its share of the bill after discount (from the saved snapshot).
  function rptLines(ctx) {
    var out = [];
    ctx.bills.forEach(function (o) {
      var snap = {}; (o.snapshot.lines || []).forEach(function (x) { snap[x.id] = x; });
      o.lines.forEach(function (l) {
        if (l.cancelled) return;
        var s = snap[l.id]; if (!s) return;
        out.push({ o: o, l: l, gross: s.gross, disc: s.discount || 0, taxable: s.taxable, tax: s.tax, taxes: s.taxes || [], qty: Number(l.qty) || 0 });
      });
    });
    return out;
  }
  function pct(a, b) { return b ? Math.round(a * 1000 / b) / 10 + '%' : '0%'; }
  function grp(list, keyFn, init, add) {
    var m = {}, order = [];
    list.forEach(function (x) { var k = keyFn(x); if (k == null) return; if (!(k in m)) { m[k] = init(k); order.push(k); } add(m[k], x); });
    return order.map(function (k) { return m[k]; });
  }
  function staffName(id) { var s = id && staffById(id); return s ? s.name : (id ? 'Former staff' : 'Not recorded'); }
  // Column kinds: 'm' money, 'n' number, 'p' percent text, '' text.
  var RPT = [
    // ---- Sales ----
    { id: 'salesSummary', cat: 'Sales', name: 'Sales summary', desc: 'Gross sales, discounts, GST, round off and net sales in one place.', build: function (c) {
      var g = 0, d = 0, tx = 0, ro = 0, sc = 0, fee = 0, tr = {};
      c.bills.forEach(function (o) { var b = o.snapshot; g += b.subtotal || 0; d += b.discount || 0; tx += b.tax || 0; ro += b.roundOff || 0; sc += (b.serviceCharge && b.serviceCharge.taxable) || 0; fee += (b.largeBill && b.largeBill.taxable) || 0;
        (b.taxRows || []).forEach(function (t) { var k = t.code + ' ' + E.percentLabel(t.bp); tr[k] = (tr[k] || 0) + t.paise; }); });
      var rows = [['Gross item sales', g], ['Discounts', -d]];
      if (sc) rows.push(['Service charge', sc]);
      if (fee) rows.push(['Convenience fee', fee]);
      rows.push(['Taxable value', g - d + sc + fee]);
      Object.keys(tr).forEach(function (k) { rows.push([k, tr[k]]); });
      rows.push(['Round off', ro], ['Net sales (bill totals)', c.sales]);
      return { tiles: [['Net sales', c.sales, 'm'], ['Bills', c.bills.length, 'n'], ['Average bill', c.bills.length ? E.divRound(c.sales, c.bills.length) : 0, 'm']],
        cols: [['Line', ''], ['Amount', 'm']], rows: rows, foot: 'Paid bills only, on the day they were paid. Printed but unpaid bills are in Orders. Cancelled bills are not counted.' };
    } },
    { id: 'salesDay', cat: 'Sales', name: 'Sales by day', desc: 'Bills and sales for each day.', build: function (c) {
      var rows = c.keys.map(function (k) { var b = c.bills.filter(function (o) { return dayKeyOf(o.billedAt) === k; }), s = b.reduce(function (t, o) { return t + o.snapshot.total; }, 0); return [fmtDayKey(k), b.length, s, b.length ? E.divRound(s, b.length) : 0]; });
      return { cols: [['Day', ''], ['Bills', 'n'], ['Sales', 'm'], ['Average bill', 'm']], rows: rows, total: ['Total', c.bills.length, c.sales, c.bills.length ? E.divRound(c.sales, c.bills.length) : 0] };
    } },
    { id: 'salesWeekday', cat: 'Sales', name: 'Sales by day of the week', desc: 'Which days of the week sell most.', build: function (c) {
      var names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], s = [0, 0, 0, 0, 0, 0, 0], n = [0, 0, 0, 0, 0, 0, 0], days = [0, 0, 0, 0, 0, 0, 0];
      c.keys.forEach(function (k) { days[new Date(k + 'T12:00:00Z').getUTCDay()]++; });
      c.bills.forEach(function (o) { var w = new Date(dayKeyOf(o.billedAt) + 'T12:00:00Z').getUTCDay(); s[w] += o.snapshot.total; n[w]++; });
      var order = [1, 2, 3, 4, 5, 6, 0];
      var wd = [1, 2, 3, 4, 5], we = [0, 6], avgOf = function (ws) { var ss = 0, dd = 0; ws.forEach(function (w) { ss += s[w]; dd += days[w]; }); return dd ? E.divRound(ss, dd) : 0; };
      return { tiles: [['Weekday average (Mon–Fri)', avgOf(wd), 'm'], ['Weekend average (Sat–Sun)', avgOf(we), 'm']], cols: [['Day', ''], ['Bills', 'n'], ['Sales', 'm'], ['Average per day', 'm'], ['Share', 'p']], rows: order.filter(function (w) { return days[w]; }).map(function (w) { return [names[w], n[w], s[w], days[w] ? E.divRound(s[w], days[w]) : 0, pct(s[w], c.sales)]; }) };
    } },
    { id: 'salesHour', cat: 'Sales', name: 'Sales by hour', desc: 'The busy and quiet hours of the day.', build: function (c) {
      var s = {}, n = {};
      c.bills.forEach(function (o) { var h = rptHour(o.billedAt); s[h] = (s[h] || 0) + o.snapshot.total; n[h] = (n[h] || 0) + 1; });
      var hs = Object.keys(s).map(Number).sort(function (a, b) { return a - b; });
      return { cols: [['Hour', ''], ['Bills', 'n'], ['Sales', 'm'], ['Share', 'p']], rows: hs.map(function (h) { return [rptHourLabel(h), n[h], s[h], pct(s[h], c.sales)]; }) };
    } },
    { id: 'salesSection', cat: 'Sales', name: 'Sales by menu section', desc: 'Biryani, starters, drinks and so on: what each section earns.', build: function (c) {
      var L = rptLines(c), tot = L.reduce(function (s, x) { return s + x.taxable; }, 0);
      var rows = grp(L, function (x) { return rptSectionOf(x.l.itemId); }, function (k) { return [k, 0, 0, 0]; }, function (r, x) { r[1] += x.qty; r[2] += x.taxable; })
        .sort(function (a, b) { return b[2] - a[2]; }).map(function (r) { r[3] = pct(r[2], tot); return r; });
      return { cols: [['Section', ''], ['Quantity', 'n'], ['Sales before GST', 'm'], ['Share', 'p']], rows: rows, foot: 'Sales are after discounts and before GST.' };
    } },
    { id: 'salesSource', cat: 'Sales', name: 'Order types and sources', desc: 'Dine-in, takeaway, delivery, Zomato, Swiggy and QR orders.', build: function (c) {
      var rows = grp(c.bills, rptSourceOf, function (k) { return [k, 0, 0, 0, '']; }, function (r, o) { r[1]++; r[2] += o.snapshot.total; })
        .sort(function (a, b) { return b[2] - a[2]; }).map(function (r) { r[3] = r[1] ? E.divRound(r[2], r[1]) : 0; r[4] = pct(r[2], c.sales); return r; });
      return { cols: [['Type', ''], ['Bills', 'n'], ['Sales', 'm'], ['Average bill', 'm'], ['Share', 'p']], rows: rows };
    } },
    { id: 'billsList', cat: 'Sales', name: 'All bills', desc: 'Every bill with its number, time, table, total and how it was paid.', build: function (c) {
      var rows = c.bills.slice().sort(function (a, b) { return a.billedAt < b.billedAt ? -1 : 1; }).map(function (o) {
        var due = o.snapshot.total - o.payments.reduce(function (s, p) { return s + p.amountPaise; }, 0);
        return [fmtDate(o.billedAt) + ' ' + fmtTime(o.billedAt), o.invoiceNo || tokenOf(o), whereOf(o), o.snapshot.itemCount, o.snapshot.total, o.payments.map(function (p) { return PAY_LABEL[p.method] || p.method; }).join(' + ') || 'Not paid', due];
      });
      return { cols: [['Time', ''], ['Bill no.', ''], ['Where', ''], ['Items', 'n'], ['Total', 'm'], ['Paid by', ''], ['Still due', 'm']], rows: rows, total: ['Total', '', '', '', c.sales, '', rows.reduce(function (s, r) { return s + r[6]; }, 0)] };
    } },
    { id: 'branches', cat: 'Sales', name: 'Sales by branch', desc: 'Each branch side by side.', when: function () { return multiBranch() && isOwner(); }, build: function (c) {
      var set = {}; c.keys.forEach(function (k) { set[k] = 1; });
      var rows = branches().map(function (bb) { var n = 0, t = 0; S.orders.forEach(function (o) { if (o.billedAt && (o.status === 'billed' || o.status === 'paid') && set[dayKeyOf(o.billedAt)] && branchOf(o).id === bb.id) { n++; t += o.snapshot.total; } }); return [bb.name, n, t, n ? E.divRound(t, n) : 0]; });
      return { cols: [['Branch', ''], ['Bills', 'n'], ['Sales', 'm'], ['Average bill', 'm']], rows: rows, foot: 'All branches, whichever branch is open on this device.' };
    } },
    { id: 'compare', cat: 'Sales', name: 'Compare with the period before', desc: 'This period against the same length of time just before it.', build: function (c) {
      var pk = c.keys.map(function (k) { return shiftDay(k, -c.keys.length); }), p = rptCtx(pk);
      var m = function (x) { var d = 0; x.bills.forEach(function (o) { d += o.snapshot.discount || 0; }); var e = x.exps.reduce(function (s, y) { return s + y.amountPaise; }, 0); return [x.sales, x.bills.length, x.bills.length ? E.divRound(x.sales, x.bills.length) : 0, d, x.voids.length, e]; };
      var a = m(c), b = m(p), names = [['Sales', 'm'], ['Bills', 'n'], ['Average bill', 'm'], ['Discounts', 'm'], ['Cancelled bills', 'n'], ['Expenses', 'm']];
      return { cols: [['Measure', ''], ['This period', '*'], ['Period before', '*'], ['Change', '*']], kinds: names.map(function (x) { return x[1]; }),
        rows: names.map(function (x, i) { return [x[0], a[i], b[i], a[i] - b[i]]; }), foot: 'Period before: ' + fmtDayKey(pk[0]) + (pk.length > 1 ? ' to ' + fmtDayKey(pk[pk.length - 1]) : '') + '.' };
    } },
    // ---- Menu ----
    { id: 'pmix', cat: 'Menu', name: 'Product mix (dishes sold)', desc: 'Every dish: how many sold, money earned and its share.', build: function (c) {
      var L = rptLines(c), tot = L.reduce(function (s, x) { return s + x.taxable; }, 0);
      var rows, m = {};
      L.forEach(function (x) { var k = x.l.itemId + '|' + (x.l.variant || ''); var r = m[k] || (m[k] = [lineTitle(x.l), rptSectionOf(x.l.itemId), 0, 0, 0]); r[2] += x.qty; r[3] += x.taxable; });
      rows = Object.keys(m).map(function (k) { var r = m[k]; r[2] = Math.round(r[2] * 1000) / 1000; r[4] = pct(r[3], tot); return r; }).sort(function (a, b) { return b[3] - a[3]; });
      return { tiles: [['Dishes sold', L.reduce(function (s, x) { return s + (x.l.unit === 'kg' ? 1 : x.qty); }, 0), 'n'], ['Different dishes', rows.length, 'n']],
        cols: [['Dish', ''], ['Section', ''], ['Quantity', 'n'], ['Sales before GST', 'm'], ['Share', 'p']], rows: rows, foot: 'Sales are after each bill’s discount and before GST.' };
    } },
    { id: 'slow', cat: 'Menu', name: 'Dishes not sold', desc: 'Dishes on the menu that nobody ordered in this period.', build: function (c) {
      var sold = {}; rptLines(c).forEach(function (x) { sold[x.l.itemId] = 1; });
      var rows = S.items.filter(function (i) { return i.active && !sold[i.id]; }).map(function (i) { return [i.name, rptSectionOf(i.id), i.pricePaise, i.inStock === false ? 'Out of stock' : 'On sale']; });
      return { cols: [['Dish', ''], ['Section', ''], ['Price', 'm'], ['Now', '']], rows: rows, foot: 'Think about a special offer, or taking slow dishes off the menu.' };
    } },
    { id: 'addons', cat: 'Menu', name: 'Sizes and add-ons', desc: 'Which sizes and add-ons customers choose (modifiers).', build: function (c) {
      var m = {};
      rptLines(c).forEach(function (x) {
        if (x.l.variant) { var k = 'Size|' + x.l.variant; var r = m[k] || (m[k] = ['Size', x.l.variant, 0, 0]); r[2] += x.qty; }
        (x.l.addons || []).forEach(function (a) { var k2 = 'Add-on|' + a.name; var r2 = m[k2] || (m[k2] = ['Add-on', a.name, 0, 0]); r2[2] += x.qty; r2[3] += a.pricePaise * x.qty; });
      });
      return { cols: [['Kind', ''], ['Name', ''], ['Times chosen', 'n'], ['Add-on money', 'm']], rows: Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b[2] - a[2]; }), foot: 'Add-on money is before discount and GST.' };
    } },
    { id: 'openItems', cat: 'Menu', name: 'Open items sold', desc: 'Things added that are not on the menu, like an extra egg.', build: function (c) {
      var rows = rptLines(c).filter(function (x) { return x.l.open || String(x.l.itemId).indexOf('open:') === 0; }).map(function (x) { return [fmtTime(x.o.billedAt), x.o.invoiceNo || tokenOf(x.o), x.l.name, x.qty, x.gross]; });
      return { cols: [['Time', ''], ['Bill no.', ''], ['Item', ''], ['Quantity', 'n'], ['Amount', 'm']], rows: rows, total: ['Total', '', '', rows.reduce(function (s, r) { return s + r[3]; }, 0), rows.reduce(function (s, r) { return s + r[4]; }, 0)] };
    } },
    { id: 'outOfStock', cat: 'Menu', name: 'Out of stock now', desc: 'Dishes switched off as sold out (the “86” list).', noPeriod: true, build: function () {
      return { cols: [['Dish', ''], ['Section', ''], ['Price', 'm']], rows: S.items.filter(function (i) { return i.active && i.inStock === false; }).map(function (i) { return [i.name, rptSectionOf(i.id), i.pricePaise]; }), foot: 'Shows the menu as it is right now.' };
    } },
    { id: 'cancelledItems', cat: 'Menu', name: 'Cancelled dishes', desc: 'Dishes taken off bills after ordering, with the reason (waste check).', build: function (c) {
      var rows = [];
      S.orders.forEach(function (o) { if (!inBranch(o)) return; (o.cxLog || []).forEach(function (x) { if (!c.inK(x.at)) return; (x.entries || []).forEach(function (e) { rows.push([fmtDate(x.at) + ' ' + fmtTime(x.at), o.invoiceNo || tokenOf(o) || whereOf(o), e.name || '', Number(e.qty) || 0, e.kno ? 'Yes' : 'No', x.reason || '', x.by || '']); }); }); });
      return { cols: [['Time', ''], ['Bill', ''], ['Dish', ''], ['Quantity', 'n'], ['Already cooked', ''], ['Reason', ''], ['By', '']], rows: rows };
    } },
    // ---- Menu profit (Petpooja / Lightspeed menu-engineering method) ----
    { id: 'profit', cat: 'Menu profit', name: 'Profit by dish (food cost)', desc: 'For each dish: sales, cost to make, profit and food cost %.', build: function (c) {
      var m = {}, noCost = {};
      rptLines(c).forEach(function (x) { var it = itemById(x.l.itemId); var k = x.l.itemId; var r = m[k] || (m[k] = [x.l.name, 0, 0, null, null, null, null]); r[1] += x.qty; r[2] += x.taxable;
        if (it && it.costPaise != null) r[3] = (r[3] || 0) + Math.round(it.costPaise * x.qty); else noCost[k] = 1; });
      var rows = Object.keys(m).map(function (k) { var r = m[k]; if (r[3] != null && !noCost[k]) { r[4] = r[2] - r[3]; r[5] = pct(r[4], r[2]); r[6] = pct(r[3], r[2]); } else { r[3] = '—'; r[4] = '—'; r[5] = '—'; r[6] = '—'; } r[1] = Math.round(r[1] * 1000) / 1000; return r; })
        .sort(function (a, b) { return (typeof b[4] === 'number' ? b[4] : -1e15) - (typeof a[4] === 'number' ? a[4] : -1e15); });
      var withC = rows.filter(function (r) { return typeof r[4] === 'number'; }), ts = withC.reduce(function (s, r) { return s + r[2]; }, 0), tc = withC.reduce(function (s, r) { return s + r[3]; }, 0);
      return { tiles: [['Profit (dishes with a cost)', ts - tc, 'm'], ['Food cost', pct(tc, ts), 'p'], ['Dishes without a cost', rows.length - withC.length, 'n']],
        cols: [['Dish', ''], ['Sold', 'n'], ['Sales before GST', 'm'], ['Cost to make', 'm'], ['Profit', 'm'], ['Profit %', 'p'], ['Food cost %', 'p']], rows: rows,
        foot: 'Add “Cost to make” to each dish in Menu (Edit dish) to see its profit. A food cost of 28–35% is common for Indian restaurants; check what is right for you.' };
    } },
    { id: 'menuEng', cat: 'Menu profit', name: 'Menu engineering', desc: 'Sorts each dish by how popular and how profitable it is, with what to do.', build: function (c) {
      var m = {};
      rptLines(c).forEach(function (x) { var it = itemById(x.l.itemId); if (!it || it.costPaise == null || x.l.unit === 'kg') return; var r = m[x.l.itemId] || (m[x.l.itemId] = { name: x.l.name, q: 0, sales: 0, cost: 0 }); r.q += x.qty; r.sales += x.taxable; r.cost += Math.round(it.costPaise * x.qty); });
      var list = Object.keys(m).map(function (k) { return m[k]; }), n = list.length;
      if (n < 2) return { cols: [['Note', '']], rows: [['Needs at least 2 dishes with a “Cost to make” that sold in this period. Add costs in Menu → Edit dish.']] };
      var totQ = list.reduce(function (s, r) { return s + r.q; }, 0), totM = list.reduce(function (s, r) { return s + r.sales - r.cost; }, 0);
      var popLine = 0.7 / n, avgM = totQ ? totM / totQ : 0;
      var CL = { star: ['Star', 'Keep it. Show it first on the menu.'], plow: ['Plough-horse', 'Popular but low profit: raise price a little or reduce cost.'], puzzle: ['Puzzle', 'Good profit but few orders: promote it, better name or photo.'], dog: ['Dog', 'Few orders and low profit: change it or remove it.'] };
      var rows = list.map(function (r) { var mix = r.q / totQ, um = r.q ? (r.sales - r.cost) / r.q : 0, hp = mix >= popLine, hm = um >= avgM, k = hp && hm ? 'star' : hp ? 'plow' : hm ? 'puzzle' : 'dog';
        return [r.name, Math.round(r.q * 1000) / 1000, Math.round(mix * 1000) / 10 + '%', Math.round(um), CL[k][0], CL[k][1], k]; })
        .sort(function (a, b) { return ['star', 'plow', 'puzzle', 'dog'].indexOf(a[6]) - ['star', 'plow', 'puzzle', 'dog'].indexOf(b[6]) || b[1] - a[1]; });
      var cnt = function (k) { return rows.filter(function (r) { return r[6] === k; }).length; };
      var tiles = [['Stars', cnt('star'), 'n'], ['Plough-horses', cnt('plow'), 'n'], ['Puzzles', cnt('puzzle'), 'n'], ['Dogs', cnt('dog'), 'n']];
      rows = rows.map(function (r) { return [r[0], r[4], r[1], r[2], r[3], r[5]]; });
      return { tiles: tiles,
        cols: [['Dish', ''], ['Group', ''], ['Sold', 'n'], ['Menu mix', 'p'], ['Profit per plate', 'm'], ['What to do', '']], rows: rows,
        foot: 'Popular = menu mix at least 70% of an equal share (' + Math.round(popLine * 1000) / 10 + '% here). Profitable = profit per plate at least the average (' + money(Math.round(avgM)) + '). Only dishes with a cost to make are included.' };
    } },
    { id: 'trend', cat: 'Menu profit', name: 'Rising and falling dishes', desc: 'Each dish against the period before: biggest drops first, with sales lost.', build: function (c) {
      var pk = c.keys.map(function (k) { return shiftDay(k, -c.keys.length); }), p = rptCtx(pk), m = {};
      var add = function (L, i) { L.forEach(function (x) { var r = m[x.l.itemId] || (m[x.l.itemId] = [x.l.name, 0, 0, 0, 0]); r[1 + i] += x.qty; r[3 + i] += x.taxable; }); };
      add(rptLines(c), 0); add(rptLines(p), 1);
      var rows = Object.keys(m).map(function (k) { var r = m[k]; return [r[0], Math.round(r[1] * 1000) / 1000, Math.round(r[2] * 1000) / 1000, Math.round((r[1] - r[2]) * 1000) / 1000, r[3] - r[4]]; }).sort(function (a, b) { return a[4] - b[4]; });
      var lost = rows.reduce(function (s, r) { return s + Math.min(0, r[4]); }, 0);
      return { tiles: [['Sales lost on falling dishes', -lost, 'm'], ['Dishes falling', rows.filter(function (r) { return r[4] < 0; }).length, 'n'], ['Dishes rising', rows.filter(function (r) { return r[4] > 0; }).length, 'n']],
        cols: [['Dish', ''], ['Sold now', 'n'], ['Sold before', 'n'], ['Change', 'n'], ['Sales change', 'm']], rows: rows, foot: 'Period before: ' + fmtDayKey(pk[0]) + (pk.length > 1 ? ' to ' + fmtDayKey(pk[pk.length - 1]) : '') + '. Choose This month to compare month over month.' };
    } },
    { id: 'slowSellers', cat: 'Menu profit', name: 'Slowest sellers', desc: 'The 10 dishes that sold least (dishes that sold at least once).', build: function (c) {
      var m = {}; rptLines(c).forEach(function (x) { var r = m[x.l.itemId] || (m[x.l.itemId] = [x.l.name, rptSectionOf(x.l.itemId), 0, 0]); r[2] += x.qty; r[3] += x.taxable; });
      return { cols: [['Dish', ''], ['Section', ''], ['Sold', 'n'], ['Sales before GST', 'm']], rows: Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return a[2] - b[2] || a[3] - b[3]; }).slice(0, 10), foot: 'See also “Dishes not sold” for dishes nobody ordered.' };
    } },
    { id: 'channelDish', cat: 'Menu profit', name: 'Dine-in vs delivery apps', desc: 'Sales by channel after Zomato and Swiggy commission, and the top dishes on each.', build: function (c) {
      var com = (S.settings.appCommission || {}), m = {};
      c.bills.forEach(function (o) { var ch = rptSourceOf(o), r = m[ch] || (m[ch] = [ch, 0, 0, 0, 0, '']); r[1]++; r[2] += o.snapshot.taxable; var bp = o.platform ? (com[o.platform] || 0) : 0; r[3] += Math.round(o.snapshot.taxable * bp / 10000); });
      var top = {}; rptLines(c).forEach(function (x) { var ch = rptSourceOf(x.o); top[ch] = top[ch] || {}; top[ch][x.l.name] = (top[ch][x.l.name] || 0) + x.qty; });
      var rows = Object.keys(m).map(function (k) { var r = m[k]; r[4] = r[2] - r[3]; var t = top[k] || {}; r[5] = Object.keys(t).sort(function (a, b) { return t[b] - t[a]; }).slice(0, 3).join(', '); return r; }).sort(function (a, b) { return b[4] - a[4]; });
      return { cols: [['Channel', ''], ['Bills', 'n'], ['Sales before GST', 'm'], ['App commission', 'm'], ['You keep', 'm'], ['Top dishes', '']], rows: rows, form: 'commission',
        foot: 'Commission uses the % you type below; it is an estimate. Check your Zomato and Swiggy payout statements for the exact figure.' };
    } },
    { id: 'dishHour', cat: 'Menu', name: 'Dishes by hour', desc: 'The best-selling dish in each hour, to plan cooking.', build: function (c) {
      var m = {}; rptLines(c).forEach(function (x) { var h = rptHour(x.o.billedAt); var r = m[h] || (m[h] = {}); r[x.l.name] = (r[x.l.name] || 0) + x.qty; });
      return { cols: [['Hour', ''], ['Best seller', ''], ['Sold', 'n'], ['Next', ''], ['All dishes', 'n']], rows: Object.keys(m).map(Number).sort(function (a, b) { return a - b; }).map(function (h) { var t = m[h], ks = Object.keys(t).sort(function (a, b) { return t[b] - t[a]; }); return [rptHourLabel(h), ks[0], t[ks[0]], ks.slice(1, 3).join(', '), ks.reduce(function (s, k) { return s + t[k]; }, 0)]; }) };
    } },
    { id: 'tableSpend', cat: 'Sales', name: 'Spend per table per hour', desc: 'How much each table earns for each hour it is used.', build: function (c) {
      var m = {};
      c.bills.forEach(function (o) { if (o.type !== 'dine_in' || !o.tableId) return; var tb = (S.tables || []).find(function (x) { return x.id === o.tableId; }); var nm = tb ? tb.name : 'Table'; var end = o.paidAt || o.billedAt, mins = Math.max(5, Math.round((Date.parse(end) - Date.parse(o.createdAt)) / 60000));
        var r = m[nm] || (m[nm] = [nm, 0, 0, 0, 0]); r[1]++; r[2] += o.snapshot.total; r[3] += mins; });
      var rows = Object.keys(m).map(function (k) { var r = m[k]; r[4] = Math.round(r[2] * 60 / r[3]); r[3] = Math.round(r[3] / r[1]); return r; }).sort(function (a, b) { return b[4] - a[4]; });
      return { cols: [['Table', ''], ['Bills', 'n'], ['Sales', 'm'], ['Average minutes', 'n'], ['Spend per hour', 'm']], rows: rows, foot: 'Time runs from the first dish ordered to payment (at least 5 minutes per bill). Faster table turns raise spend per hour.' };
    } },
    // ---- Stock (bar / liquor and kitchen stock), Petpooja-style consumption and stock summaries (owner 8 Dec 2026) ----
    { id: 'stockConsumption', cat: 'Stock', name: 'Consumption summary', desc: 'Each stock item: how much was used, average purchase price and total cost. Works for liquor in litres or ml.', when: function () { return can('menu') && featOK('stock'); }, build: function (c) {
      var m = {};
      (S.stockMoves || []).forEach(function (mv) { if (mv.kind !== 'out' || !c.inK(mv.at)) return; var x = (S.stock || []).find(function (y) { return y.id === mv.itemId; }); if (!x) return;
        var r = m[x.id] || (m[x.id] = [x.name, x.cat || 'Other', 0, x.unit, 0, 0]); r[2] += -mv.delta; r[5] += mv.valuePaise || 0; });
      var rows = Object.keys(m).map(function (k) { var r = m[k]; r[4] = r[2] ? Math.round(r[5] * 1000 / r[2]) : 0; return [r[0], r[1], qtyText(r[2]) + ' ' + r[3], r[4], r[5]]; }).sort(function (a, b) { return b[4] - a[4]; });
      var tot = rows.reduce(function (s, r) { return s + r[4]; }, 0);
      return { tiles: [['Total cost of stock used', tot, 'm'], ['Items used', rows.length, 'n']],
        cols: [['Material', ''], ['Category', ''], ['Consumption', ''], ['Avg. purchase price (per unit)', 'm'], ['Total cost', 'm']], rows: rows, total: ['Total', '', '', '', tot],
        foot: 'Counts every “Stock out” (used, given to staff, wasted). Average price comes from your stock purchases.' };
    } },
    { id: 'stockSummary', cat: 'Stock', name: 'Stock summary (pilferage)', desc: 'Opening stock, bought, consumed, wasted, missing (pilferage) and closing stock for each item.', when: function () { return can('menu') && featOK('stock'); }, build: function (c) {
      var start = c.keys[0], end = c.keys[c.keys.length - 1], rows = [], miss = 0, missV = 0;
      (S.stock || []).forEach(function (x) {
        var mv = (S.stockMoves || []).filter(function (y) { return y.itemId === x.id; }), after = 0, open = 0, inn = 0, used = 0, waste = 0, lost = 0, gain = 0;
        mv.forEach(function (y) { var d = dayKeyOf(y.at); if (d > end) after += y.delta; });
        mv.forEach(function (y) { var d = dayKeyOf(y.at); if (d < start || d > end) return;
          var start0 = y.kind === 'count' && /^Starting stock/.test(y.reason || '');
          if (y.kind === 'in' || start0) inn += y.delta;
          else if (y.kind === 'out') { if (y.why === 'expired' || y.why === 'wasted' || y.why === 'broken') waste += -y.delta; else used += -y.delta; }
          else if (y.delta < 0) lost += -y.delta; else gain += y.delta; });
        var close = x.qty - after; open = close - inn + used + waste + lost - gain;
        if (!open && !inn && !used && !waste && !lost && !close) return;
        miss += lost; missV += Math.round(lost * stockAvg(x) / 1000);
        var u = ' ' + x.unit;
        rows.push([x.name, x.cat || 'Other', qtyText(open) + u, qtyText(inn) + u, qtyText(used) + u, qtyText(waste) + u, lost ? qtyText(lost) + u : '—', qtyText(close) + u, Math.round(Math.max(0, close) * stockAvg(x) / 1000)]);
      });
      rows.sort(function (a, b) { return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] < b[0] ? -1 : 1; });
      return { tiles: [['Missing stock (pilferage) value', missV, 'm'], ['Stock value at close', rows.reduce(function (s, r) { return s + r[8]; }, 0), 'm']],
        cols: [['Item', ''], ['Category', ''], ['Opening stock', ''], ['Bought', ''], ['Consumed', ''], ['Wasted', ''], ['Missing (pilferage)', ''], ['Closing stock', ''], ['Closing value', 'm']], rows: rows,
        foot: 'Missing = stock that was less than expected when you counted (Stock → Count). Count your bar bottles at closing time to catch pilferage. Opening + bought − consumed − wasted − missing = closing.' };
    } },
    // ---- Payments ----
    { id: 'payMethods', cat: 'Payments', name: 'Payments by method', desc: 'Cash, UPI, card, credit and online apps.', build: function (c) {
      var pays = []; S.orders.forEach(function (o) { if (inBranch(o) && o.status !== 'void') o.payments.forEach(function (p) { if (c.inK(p.at)) pays.push(p); }); });
      var tot = pays.reduce(function (s, p) { return s + p.amountPaise; }, 0);
      var rows = grp(pays, function (p) { return PAY_LABEL[p.method] || p.method; }, function (k) { return [k, 0, 0, '']; }, function (r, p) { r[1]++; r[2] += p.amountPaise; }).sort(function (a, b) { return b[2] - a[2]; }).map(function (r) { r[3] = pct(r[2], tot); return r; });
      return { cols: [['Method', ''], ['Payments', 'n'], ['Amount', 'm'], ['Share', 'p']], rows: rows, total: ['Total', pays.length, tot, ''], foot: 'Payments taken in this period, whichever day the bill was made.' };
    } },
    { id: 'payDaily', cat: 'Payments', name: 'Payments each day', desc: 'Each day split into cash, UPI, card, credit and online.', build: function (c) {
      var ms = ['cash', 'upi', 'card', 'credit', 'platform'], rows = c.keys.map(function (k) { var r = [fmtDayKey(k), 0, 0, 0, 0, 0, 0]; S.orders.forEach(function (o) { if (inBranch(o) && o.status !== 'void') o.payments.forEach(function (p) { if (p.at && dayKeyOf(p.at) === k) { var i = ms.indexOf(p.method); if (i >= 0) r[i + 1] += p.amountPaise; r[6] += p.amountPaise; } }); }); return r; });
      var t = ['Total', 0, 0, 0, 0, 0, 0]; rows.forEach(function (r) { for (var i = 1; i < 7; i++) t[i] += r[i]; });
      return { cols: [['Day', ''], ['Cash', 'm'], ['UPI', 'm'], ['Card', 'm'], ['Credit', 'm'], ['Online apps', 'm'], ['Total', 'm']], rows: rows, total: t };
    } },
    { id: 'credit', cat: 'Payments', name: 'Credit (udhar) given and repaid', desc: 'Who took credit and who paid it back.', build: function (c) {
      var rows = [];
      S.orders.forEach(function (o) { if (!inBranch(o) || o.status === 'void') return; o.payments.forEach(function (p) { if (p.method === 'credit' && c.inK(p.at)) rows.push([fmtDate(p.at) + ' ' + fmtTime(p.at), o.customer.name || o.customer.phone || 'Customer', 'Credit given', o.invoiceNo || tokenOf(o), p.amountPaise, 0]); }); });
      (S.ledger || []).forEach(function (e) { if (e.type === 'repayment' && c.inK(e.at)) rows.push([fmtDate(e.at) + ' ' + fmtTime(e.at), String(e.key || '').split('|').pop() || 'Customer', 'Paid back (' + (PAY_LABEL[e.method] || e.method) + ')', '', 0, e.amountPaise]); });
      rows.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
      return { cols: [['Time', ''], ['Customer', ''], ['What', ''], ['Bill no.', ''], ['Given', 'm'], ['Repaid', 'm']], rows: rows, total: ['Total', '', '', '', rows.reduce(function (s, r) { return s + r[4]; }, 0), rows.reduce(function (s, r) { return s + r[5]; }, 0)] };
    } },
    // ---- Cash and loss ----
    { id: 'cash', cat: 'Cash and loss', name: 'Cash in and out', desc: 'Cash taken, cash paid out, and the cash that should be in the drawer.', build: function (c) {
      var cashIn = 0, rep = 0, out = 0;
      S.orders.forEach(function (o) { if (inBranch(o) && o.status !== 'void') o.payments.forEach(function (p) { if (p.method === 'cash' && c.inK(p.at)) cashIn += p.amountPaise; }); });
      (S.ledger || []).forEach(function (e) { if (e.type === 'repayment' && e.method === 'cash' && c.inK(e.at)) rep += e.amountPaise; });
      c.keys.forEach(function (k) { out += expCashOut(function (at) { return dayKeyOf(at) === k; }); });
      return { cols: [['Line', ''], ['Amount', 'm']], rows: [['Cash from bills', cashIn], ['Credit paid back in cash', rep], ['Cash paid out (expenses, wages)', -out], ['Cash that should be in hand', cashIn + rep - out]], foot: 'Opening cash is not included. Use Close day to count the drawer.' };
    } },
    { id: 'voids', cat: 'Cash and loss', name: 'Cancelled bills', desc: 'Bills cancelled, with the amount, reason and who did it.', build: function (c) {
      var rows = c.voids.map(function (o) { var at = o.voidedAt || o.updatedAt, b = o.snapshot || billOf(o); return [fmtDate(at) + ' ' + fmtTime(at), o.invoiceNo || tokenOf(o) || '', whereOf(o), o.status === 'void' ? 'Bill voided' : 'Order cancelled', b.total, o.voidReason || '']; });
      return { cols: [['Time', ''], ['Bill no.', ''], ['Where', ''], ['What', ''], ['Amount', 'm'], ['Reason', '']], rows: rows, total: ['Total', '', '', '', rows.reduce(function (s, r) { return s + r[4]; }, 0), ''], foot: 'Who cancelled each one is in Settings → Activity log.' };
    } },
    { id: 'discounts', cat: 'Cash and loss', name: 'Discounts given', desc: 'Every bill with a discount, how much and why.', build: function (c) {
      var rows = c.bills.filter(function (o) { return o.snapshot.discount > 0; }).map(function (o) { var d = o.discount || {}; return [fmtDate(o.billedAt) + ' ' + fmtTime(o.billedAt), o.invoiceNo || tokenOf(o), d.type === 'percent' ? (d.bp / 100) + '%' : 'Amount', o.snapshot.subtotal, o.snapshot.discount, d.reason || '']; });
      return { tiles: [['Discounts', rows.reduce(function (s, r) { return s + r[4]; }, 0), 'm'], ['Bills with a discount', rows.length, 'n']], cols: [['Time', ''], ['Bill no.', ''], ['Kind', ''], ['Bill before discount', 'm'], ['Discount', 'm'], ['Reason', '']], rows: rows };
    } },
    { id: 'unpaid', cat: 'Cash and loss', name: 'Unpaid bills', desc: 'Bills printed but not fully paid yet.', noPeriod: true, build: function () {
      var rows = S.orders.filter(function (o) { return o.status === 'billed' && inBranch(o); }).map(function (o) { var paid = o.payments.reduce(function (s, p) { return s + p.amountPaise; }, 0); return [fmtDate(o.billedAt) + ' ' + fmtTime(o.billedAt), o.invoiceNo || tokenOf(o), whereOf(o), o.customer.name || o.customer.phone || '', o.snapshot.total, paid, o.snapshot.total - paid]; });
      return { cols: [['Billed', ''], ['Bill no.', ''], ['Where', ''], ['Customer', ''], ['Total', 'm'], ['Paid', 'm'], ['Due', 'm']], rows: rows, total: ['Total', '', '', '', rows.reduce(function (s, r) { return s + r[4]; }, 0), rows.reduce(function (s, r) { return s + r[5]; }, 0), rows.reduce(function (s, r) { return s + r[6]; }, 0)], foot: 'All unpaid bills right now, any date.' };
    } },
    { id: 'sequence', cat: 'Cash and loss', name: 'Bill number check', desc: 'Checks that no bill numbers are missing (sequence log).', build: function (c) {
      var by = {}; S.orders.forEach(function (o) { if (o.invoiceNo && o.seq && inBranch(o) && c.inK(o.billedAt)) { var k = o.series + ' ' + (o.fy || ''); (by[k] = by[k] || []).push(o); } });
      var rows = [];
      Object.keys(by).forEach(function (k) { var l = by[k].sort(function (a, b) { return a.seq - b.seq; }), gaps = []; for (var i = 1; i < l.length; i++) if (l[i].seq !== l[i - 1].seq + 1) gaps.push((l[i - 1].seq + 1) + (l[i].seq - 1 > l[i - 1].seq + 1 ? '–' + (l[i].seq - 1) : '')); rows.push([k, l[0].invoiceNo, l[l.length - 1].invoiceNo, l.length, gaps.length ? 'Missing ' + gaps.join(', ') : 'No gaps']); });
      return { cols: [['Series', ''], ['First', ''], ['Last', ''], ['Bills', 'n'], ['Result', '']], rows: rows, foot: 'Cancelled bills keep their number, so they do not count as missing.' };
    } },
    // ---- Accounting ----
    { id: 'accDay', cat: 'Accounting', name: 'Accounts by day', desc: 'Sales, GST, expenses and what is left, day by day.', build: function (c) {
      var rows = c.keys.map(function (k) { var d = dayStats(k), g = Object.keys(d.taxRows).reduce(function (s, t) { return s + d.taxRows[t]; }, 0); return [fmtDayKey(k), d.sales, g, d.sales - g, d.expTotal, d.sales - g - d.expTotal]; });
      var t = ['Total', 0, 0, 0, 0, 0]; rows.forEach(function (r) { for (var i = 1; i < 6; i++) t[i] += r[i]; });
      return { cols: [['Day', ''], ['Sales', 'm'], ['GST collected', 'm'], ['Sales without GST', 'm'], ['Expenses', 'm'], ['Left', 'm']], rows: rows, total: t, foot: 'A simple view. Your accountant’s books may differ (for example, stock bought for later).' };
    } },
    { id: 'gstHsn', cat: 'Accounting', name: 'GST by tax rate', desc: 'Taxable value and tax for each GST rate, for GSTR-1.', build: function (c) {
      var m = {};
      rptLines({ bills: c.invoiced }).forEach(function (x) { if (x.l.liquor || x.taxes.some(function (t) { return t.code === 'VAT'; })) return; var k = x.l.taxRateName || ''; var r = m[k] || (m[k] = [x.l.taxRateName || 'No rate', 0, 0, 0, 0, 0]); r[1] += x.qty; r[2] += x.taxable;
        x.taxes.forEach(function (t) { if (t.code === 'CGST') r[3] += t.paise; else if (t.code === 'SGST' || t.code === 'UTGST') r[4] += t.paise; else r[5] += t.paise; }); });
      // HSN / SAC codes removed from KIRO (owner 21 Dec 2026): totals by GST rate only.
      var rows = Object.keys(m).map(function (k) { return m[k]; }), t = ['Total', 0, 0, 0, 0, 0]; rows.forEach(function (r) { for (var i = 1; i < 6; i++) t[i] += r[i]; });
      return { cols: [['Rate', ''], ['Quantity', 'n'], ['Taxable value', 'm'], ['CGST', 'm'], ['SGST', 'm'], ['IGST / cess', 'm']], rows: rows, total: t, foot: 'Service charge and convenience fee are not in this table; see Sales summary. Liquor is not here (it is outside GST); see Liquor sales and VAT. Counts every bill issued (paid or not), as GST needs. Check with your accountant before filing.' };
    } },
    { id: 'liquorVat', cat: 'Accounting', name: 'Liquor sales and VAT', desc: 'Drinks from Alcohol sections: quantity, ml poured, value and the state VAT on them.', when: function () { return anyAlcohol(); }, build: function (c) {
      var m = {};
      rptLines(c).forEach(function (x) { if (!(x.l.liquor || x.taxes.some(function (t) { return t.code === 'VAT'; }))) return; var k = lineTitle(x.l); var r = m[k] || (m[k] = [k, 0, 0, 0, 0]); r[1] += x.qty; r[2] += lineMl(x.l) * x.qty; r[3] += x.taxable; r[4] += x.taxes.reduce(function (s2, t) { return s2 + (t.code === 'VAT' ? t.paise : 0); }, 0); });
      var rows = Object.keys(m).map(function (k) { var r = m[k]; return [r[0], r[1], r[2] ? (r[2] >= 1000 ? Math.round(r[2] / 10) / 100 + ' litre' : r[2] + ' ml') : '—', r[3], r[4]]; }).sort(function (a, b) { return b[3] - a[3]; });
      var t = ['Total', rows.reduce(function (s2, r) { return s2 + r[1]; }, 0), '', rows.reduce(function (s2, r) { return s2 + r[3]; }, 0), rows.reduce(function (s2, r) { return s2 + r[4]; }, 0)];
      var l = S.settings.liquor;
      return { tiles: [['Liquor VAT collected', t[4], 'm'], ['Liquor sales before VAT', t[3], 'm']], cols: [['Drink', ''], ['Sold', 'n'], ['Poured', ''], ['Value before VAT', 'm'], ['VAT', 'm']], rows: rows, total: t,
        foot: 'VAT ' + (l && l.bp != null ? l.bp / 100 + '%' : 'not set') + (l && l.region ? ' · ' + l.region : '') + '. File this with your state VAT return, not GSTR-1. Check with your accountant.' };
    } },
    { id: 'expCats', cat: 'Accounting', name: 'Expenses by category', desc: 'Where the money went: rent, wages, purchases and so on.', build: function (c) {
      var tot = c.exps.reduce(function (s, e) { return s + e.amountPaise; }, 0);
      var rows = grp(c.exps, function (e) { return e.category || 'Other'; }, function (k) { return [k, 0, 0, '']; }, function (r, e) { r[1]++; r[2] += e.amountPaise; }).sort(function (a, b) { return b[2] - a[2]; }).map(function (r) { r[3] = pct(r[2], tot); return r; });
      return { cols: [['Category', ''], ['Entries', 'n'], ['Amount', 'm'], ['Share', 'p']], rows: rows, total: ['Total', c.exps.length, tot, ''] };
    } },
    // ---- Staff ----
    { id: 'staffSales', cat: 'Staff', name: 'Staff productivity', desc: 'Orders each person sent to the kitchen and money each person collected.', build: function (c) {
      var m = {}, bl = {}, row = function (n) { return m[n] || (m[n] = [n, 0, 0, 0, 0, 0]); };
      S.orders.forEach(function (o) { if (!inBranch(o) || o.status === 'void') return; o.kots.forEach(function (k) { if (c.inK(k.at)) { var r = row(k.by || 'Not recorded'); r[1]++; r[2] += (k.items || []).reduce(function (s, i) { return s + (i.unit === 'kg' ? 1 : Number(i.qty) || 0); }, 0); } });
        o.payments.forEach(function (p) { if (c.inK(p.at)) { var nm = staffName(p.by), r = row(nm); r[4] += p.amountPaise; bl[nm] = bl[nm] || {}; if (!bl[nm][o.id]) { bl[nm][o.id] = 1; r[3]++; } } }); });
      var rows = Object.keys(m).map(function (k) { var r = m[k]; r[5] = r[3] ? E.divRound(r[4], r[3]) : 0; return r; }).sort(function (a, b) { return b[4] - a[4] || b[1] - a[1]; });
      return { cols: [['Person', ''], ['KOTs sent', 'n'], ['Dishes ordered', 'n'], ['Bills collected', 'n'], ['Money collected', 'm'], ['Average bill (ATV)', 'm']], rows: rows, foot: 'Average bill = money collected ÷ bills that person took payment for. Compare to coach upselling.' };
    } },
    { id: 'attendance', cat: 'Staff', name: 'Attendance summary', desc: 'Days present, absent, on leave, late marks and overtime.', build: function (c) {
      var rows = (S.staff || []).filter(function (s) { return !s.removed && !s.archived; }).map(function (s) {
        var r = [s.name, s.job || ROLE_NAME_SAFE(s.role), 0, 0, 0, 0, 0, 0];
        c.keys.forEach(function (d) { if (d > todayKey()) return; var off = offDay(s, d); ATT_SES.forEach(function (x) { var mk = attMark(s.id, d, x[0]); if (!mk) { if (!off) r[7] += 0.5; return; } if (mk.st === 'p') { r[2] += 0.5; if (mk.late) r[5]++; } else if (mk.st === 'a') r[3] += 0.5; else r[4] += 0.5; }); var ot = attMark(s.id, d, 'ot'); if (ot) r[6] += (ot.min || 0) / 60; });
        r[6] = Math.round(r[6] * 10) / 10; return r;
      });
      return { cols: [['Person', ''], ['Job', ''], ['Present days', 'n'], ['Absent days', 'n'], ['Leave days', 'n'], ['Late marks', 'n'], ['Overtime hours', 'n'], ['Not marked', 'n']], rows: rows, foot: 'Half a day = one morning or one afternoon mark. Weekly offs and holidays are not counted as absent.' };
    } },
    { id: 'labour', cat: 'Staff', name: 'Staff cost against sales', desc: 'Wages and advances paid, as a share of sales.', build: function (c) {
      var w = c.exps.filter(function (e) { return e.category === 'Staff wages'; }), tot = w.reduce(function (s, e) { return s + e.amountPaise; }, 0);
      var rows = grp(w, function (e) { return e.supplier || 'Staff'; }, function (k) { return [k, 0, 0]; }, function (r, e) { r[1]++; r[2] += e.amountPaise; }).sort(function (a, b) { return b[2] - a[2]; });
      return { tiles: [['Staff pay', tot, 'm'], ['Sales', c.sales, 'm'], ['Staff pay as share of sales', pct(tot, c.sales), 'p']], cols: [['Person', ''], ['Payments', 'n'], ['Paid', 'm']], rows: rows, foot: 'Counts salary and advance payments recorded in this period.' };
    } },
    // ---- Kitchen ----
    { id: 'kotHour', cat: 'Kitchen', name: 'KOTs by hour', desc: 'How many kitchen tickets and dishes came in each hour.', build: function (c) {
      var m = {};
      S.orders.forEach(function (o) { if (inBranch(o)) o.kots.forEach(function (k) { if (c.inK(k.at)) { var h = rptHour(k.at), r = m[h] || (m[h] = [h, 0, 0]); r[1]++; r[2] += (k.items || []).reduce(function (s, i) { return s + (i.unit === 'kg' ? 1 : Number(i.qty) || 0); }, 0); } }); });
      return { cols: [['Hour', ''], ['KOTs', 'n'], ['Dishes', 'n']], rows: Object.keys(m).map(Number).sort(function (a, b) { return a - b; }).map(function (h) { return [rptHourLabel(h), m[h][1], m[h][2]]; }) };
    } },
    { id: 'kotTimes', cat: 'Kitchen', name: 'Kitchen speed', desc: 'Minutes from KOT to ready and to served, slowest first.', build: function (c) {
      var mins = function (a, b) { return a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 60000) : null; }, rows = [], rs = [], ss = [];
      S.orders.forEach(function (o) { if (inBranch(o)) o.kots.forEach(function (k) { if (!c.inK(k.at)) return; var r = mins(k.at, k.at_ready), s = mins(k.at, k.at_served); if (r != null) rs.push(r); if (s != null) ss.push(s); rows.push([fmtTime(k.at), 'KOT ' + k.no, whereOf(o), (k.items || []).length, r == null ? '—' : r, s == null ? '—' : s]); }); });
      var avg = function (a) { return a.length ? Math.round(a.reduce(function (x, y) { return x + y; }, 0) / a.length) : 0; };
      rows.sort(function (a, b) { return (typeof b[4] === 'number' ? b[4] : -1) - (typeof a[4] === 'number' ? a[4] : -1); });
      return { tiles: [['KOTs', rows.length, 'n'], ['Average minutes to ready', rs.length ? avg(rs) : '—', 'n'], ['Average minutes to served', ss.length ? avg(ss) : '—', 'n']],
        cols: [['Time', ''], ['KOT', ''], ['Where', ''], ['Lines', 'n'], ['Minutes to ready', 'n'], ['Minutes to served', 'n']], rows: rows, foot: 'Times come from the Kitchen screen. A KOT never marked Ready shows “—”.' };
    } },
    // ---- Customers ----
    { id: 'customers', cat: 'Customers', name: 'Customer summary', desc: 'New and returning customers, and who spends most.', build: function (c) {
      var first = {}; S.orders.forEach(function (o) { var k = o.billedAt && (o.status === 'billed' || o.status === 'paid') && custKey(o.customer); if (k && (!first[k] || o.billedAt < first[k])) first[k] = o.billedAt; });
      var m = {}, named = 0;
      var fav = {}, last = {};
      c.bills.forEach(function (o) { var k = custKey(o.customer); if (!k) return; named++; var r = m[k] || (m[k] = [o.customer.name || '', o.customer.phone || '', 0, 0, '', 0, '', '']); r[2]++; r[3] += o.snapshot.total; r[4] = c.inK(first[k]) ? 'New' : 'Returning';
        if (!last[k] || o.billedAt > last[k]) last[k] = o.billedAt; fav[k] = fav[k] || {}; liveLines(o).forEach(function (l) { fav[k][l.name] = (fav[k][l.name] || 0) + (Number(l.qty) || 0); }); });
      var rows = Object.keys(m).map(function (k) { var r = m[k]; r[5] = E.divRound(r[3], r[2]); r[6] = fmtDate(last[k]); var f = fav[k]; r[7] = Object.keys(f).sort(function (a, b) { return f[b] - f[a]; })[0] || ''; var t = r[4]; r.splice(4, 1); r.push(t); return r; }).sort(function (a, b) { return b[3] - a[3]; });
      var nw = rows.filter(function (r) { return r[7] === 'New'; }).length;
      return { tiles: [['Customers', rows.length, 'n'], ['New', nw, 'n'], ['Returning', rows.length - nw, 'n'], ['Bills without a customer', c.bills.length - named, 'n']],
        cols: [['Name', ''], ['Mobile', ''], ['Visits', 'n'], ['Spent', 'm'], ['Average spend', 'm'], ['Last visit', ''], ['Favourite dish', ''], ['New or returning', '']], rows: rows, foot: 'Only bills where a name or mobile number was added.' };
    } },
    // ---- Projections ----
    { id: 'projection', cat: 'Forecast', name: 'Next 7 days estimate', desc: 'Expected sales for the coming week, from the same weekday in past weeks.', noPeriod: true, build: function () {
      var tk = todayKey(), firstBill = null;
      S.orders.forEach(function (o) { if (o.billedAt && (o.status === 'billed' || o.status === 'paid') && inBranch(o) && (!firstBill || o.billedAt < firstBill)) firstBill = o.billedAt; });
      var age = firstBill ? Math.round((Date.parse(tk + 'T12:00:00Z') - Date.parse(dayKeyOf(firstBill) + 'T12:00:00Z')) / 864e5) : 0;
      if (age < 14) return { cols: [['Note', '']], rows: [['Needs at least 2 weeks of bills. You have ' + age + (age === 1 ? ' day' : ' days') + ' so far.']] };
      var rows = [];
      for (var i = 1; i <= 7; i++) {
        var d = shiftDay(tk, i), vals = [], cnt = [];
        for (var w = 1; w <= 4; w++) { var pk = shiftDay(d, -7 * w); if (pk < dayKeyOf(firstBill) || pk >= tk) continue; var st = dayStats(pk); vals.push(st.sales); cnt.push(st.count); }
        var a = vals.length ? Math.round(vals.reduce(function (x, y) { return x + y; }, 0) / vals.length) : 0, b = cnt.length ? Math.round(cnt.reduce(function (x, y) { return x + y; }, 0) / cnt.length) : 0;
        rows.push([fmtDayKey(d), b, a, vals.length + (vals.length === 1 ? ' week' : ' weeks')]);
      }
      return { cols: [['Day', ''], ['Bills (about)', 'n'], ['Sales (about)', 'm'], ['Based on', '']], rows: rows, total: ['Week', rows.reduce(function (s, r) { return s + r[1]; }, 0), rows.reduce(function (s, r) { return s + r[2]; }, 0), ''],
        foot: 'A simple average of the same weekday over the last 4 weeks. Festivals, weather and offers are not included, so treat it as a rough guide.' };
    } }
  ];
  // Reports a big POS has that KIRO cannot give yet, and why (shown honestly at the end of the list).
  var RPT_LATER = [
    ['Gift cards', 'KIRO has no gift cards yet.'],
    ['Loyalty, rewards and guest feedback', 'Comes with the Customers stage (loyalty).'],
    ['Payouts, settlements, chargebacks and processing fees', 'Needs an approved Razorpay or Cashfree account connected to KIRO.'],
    ['Reservations and waitlist', 'KIRO has no table booking yet.'],
    ['Comparison with other restaurants (benchmarking)', 'Needs data from many restaurants; not available.'],
    ['Breaks and time-clock audits', 'KIRO records attendance by morning and afternoon, not clock-in times.']
  ];
  // Colour and icon for each report group (owner 8 Dec 2026: "make it colourful, the best UI").
  var RPT_CAT = {  // charcoal (owner 8 Dec 2026); each group keeps its own icon. var(--ink) flips for dark mode.
    'Sales': ['var(--ink)', 'chart'], 'Menu': ['var(--ink)', 'utensils'], 'Menu profit': ['var(--ink)', 'crown'], 'Payments': ['var(--ink)', 'card'],
    'Cash and loss': ['var(--ink)', 'alert'], 'Accounting': ['var(--ink)', 'book'], 'Staff': ['var(--ink)', 'users'], 'Kitchen': ['var(--ink)', 'pot'],
    'Customers': ['var(--ink)', 'user'], 'Stock': ['var(--ink)', 'box'], 'Forecast': ['var(--ink)', 'sun'], 'Not in KIRO yet': ['var(--ink-2)', 'lock']
  };
  // Simple view: six everyday reports as big cards, each with today's key answer.
  var RPT_SIMPLE = [
    ['salesSummary', 'Sales', function (o) { return moneyC(o.tiles[0][1]); }],
    ['pmix', 'Top dish', function (o) { return o.rows[0] ? o.rows[0][0] : '—'; }],
    ['payMethods', 'Money collected', function (o) { return moneyC(o.total[2]); }],
    ['profit', 'Profit', function (o) { return o.rows.length && o.tiles[2][1] === o.rows.length ? 'Add dish costs' : moneyC(o.tiles[0][1]); }],
    ['staffSales', 'Top staff', function (o) { return o.rows[0] ? o.rows[0][0] : '—'; }],
    ['voids', 'Cancelled', function (o) { return o.rows.length + (o.rows.length === 1 ? ' bill' : ' bills'); }]
  ];
  function rptCatIc(cat, size) { var c = RPT_CAT[cat] || ['#6B7280', 'chart']; return '<span class="rl-ic" style="--rc:' + c[0] + '" aria-hidden="true">' + ic(c[1], size || 20, 2) + '</span>'; }
  var ME_TONE = { 'Star': 'good', 'Plough-horse': 'warn', 'Puzzle': 'info', 'Dog': 'bad' };
  function ROLE_NAME_SAFE(r) { return ({ owner: 'Owner', manager: 'Manager', cashier: 'Cashier', waiter: 'Captain', kitchen: 'Kitchen', member: 'Staff' })[r] || ''; }
  function rptList() { return RPT.filter(function (r) { return !r.when || r.when(); }); }
  function rptCell(v, kind) {
    if (v === '' || v == null) return '';
    if (kind === 'm' && typeof v === 'number') return (v < 0 ? '−' : '') + money(Math.abs(v));
    if (kind === 'n' && typeof v === 'number') return v.toLocaleString('en-IN');
    return String(v);
  }
  function rptLibraryCard() {
    var cats = [];
    rptList().forEach(function (r) { var c = cats.find(function (x) { return x[0] === r.cat; }); if (!c) cats.push(c = [r.cat, []]); c[1].push(r); });
    var simple = (UI.rlMode || (S.settings.rlMode) || 'simple') === 'simple';
    var sw = '<div class="seg rl-mode" role="group" aria-label="Report view"><button type="button" data-act="rlMode" data-arg="simple" aria-pressed="' + simple + '">Simple</button><button type="button" data-act="rlMode" data-arg="detailed" aria-pressed="' + !simple + '">Detailed</button></div>';
    var headH = '<div class="rl-head"><span class="rl-hic" aria-hidden="true">' + ic('chart', 24, 2.2) + '</span><span class="grow"><h2 class="r2-h" style="margin:0">' + (simple ? 'Key reports' : 'All reports') + '</h2><p class="r2-p" style="margin:0">' + (simple ? 'The six you need every day' : rptList().length + ' reports · each downloads for Excel') + '</p></span></div>' + sw;
    if (simple) {
      return '<section class="r2-card rl-card">' + headH + '<div class="rl-simple">' + RPT_SIMPLE.map(function (x) {
        var r = RPT.find(function (y) { return y.id === x[0]; }), v = '—';
        try { v = x[2](rptRun(r)); } catch (e) { v = '—'; }
        return '<button type="button" class="rl-sc" data-act="rptOpen" data-arg="' + r.id + '">' + rptCatIc(r.cat, 20) + '<span class="rl-sl">' + esc(x[1]) + '</span><b class="rl-sv tnum">' + esc(v) + '</b><span class="rl-sn">' + esc(r.name) + ' ›</span></button>';
      }).join('') + '</div><button type="button" class="btn block rl-more" data-act="rlMode" data-arg="detailed">See all ' + rptList().length + ' reports</button></section>';
    }
    return '<section class="r2-card rl-card">' + headH +
      cats.map(function (c) {
        var col = (RPT_CAT[c[0]] || ['#6B7280'])[0];
        return '<details class="rl-cat" style="--rc:' + col + '"' + (UI.rlOpen === c[0] ? ' open' : '') + '><summary>' + rptCatIc(c[0], 22) + '<span class="rl-cn">' + esc(c[0]) + '</span><span class="rl-n">' + c[1].length + '</span>' + ic('chevron', 18, 2.2) + '</summary>' +
          '<div class="rl-rows">' + c[1].map(function (r) { return '<button type="button" class="rl-row" data-act="rptOpen" data-arg="' + r.id + '"><span class="rl-dot" aria-hidden="true"></span><span class="grow"><span class="t1">' + esc(r.name) + '</span><span class="t2">' + esc(r.desc) + '</span></span>' + ic('chevron', 18, 2) + '</button>'; }).join('') + '</div></details>';
      }).join('') +
      '<details class="rl-cat" style="--rc:#6B7280"><summary>' + rptCatIc('Not in KIRO yet', 22) + '<span class="rl-cn">Not in KIRO yet</span><span class="rl-n">' + RPT_LATER.length + '</span>' + ic('chevron', 18, 2.2) + '</summary><div class="rl-rows">' +
      RPT_LATER.map(function (x) { return '<div class="rl-row rl-off"><span class="rl-dot" aria-hidden="true"></span><span class="grow"><span class="t1">' + esc(x[0]) + '</span><span class="t2">' + esc(x[1]) + '</span></span></div>'; }).join('') + '</div></details></section>';
  }
  function rptRun(r) {
    var P = UI.rpP || 'today';
    if (P === 'range' && !(UI.rpFrom && UI.rpTo)) P = 'today';
    var keys = rptKeys(P), ctx = rptCtx(keys);
    var out = r.build(ctx) || { cols: [], rows: [] };
    out.periodName = r.noPeriod ? 'Right now' : rptPeriodName(P, keys);
    return out;
  }
  SCREENS.rpt = function () {
    setTop('surface');
    var r = rptList().find(function (x) { return x.id === UI.rptId; }) || rptList()[0];
    UI.rptId = r.id;
    var P = UI.rpP || 'today', out = rptRun(r);
    var kindOf = function (ci, ri) { var k = out.cols[ci][1]; return k === '*' ? (out.kinds ? out.kinds[ri] : '') : k; };
    var period = r.noPeriod ? '' : '<div class="rl-per" role="group" aria-label="Period">' + [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', '7 days'], ['month', 'Month']].map(function (x) {
      return '<button type="button" class="chip" data-act="rpP" data-arg="' + x[0] + '" aria-pressed="' + (P === x[0]) + '">' + x[1] + '</button>'; }).join('') +
      '<button type="button" class="chip" data-act="rpDate" aria-pressed="' + (P === 'range') + '">' + ic('calendar', 16, 2) + (P === 'range' ? esc(out.periodName) : 'Dates') + '</button></div>';
    var col = (RPT_CAT[r.cat] || ['#6B7280'])[0];
    var tiles = (out.tiles || []).map(function (t, i) { return '<div class="rl-tile' + (i ? '' : ' rl-tile1') + '"><span class="rl-tl">' + esc(t[0]) + '</span><b class="tnum">' + esc(rptCell(t[1], t[2])) + '</b></div>'; }).join('');
    var cellHtml = function (v, k, colName) {
      var txt = esc(rptCell(v, k));
      if (k === 'p' && /^-?[\d.]+%$/.test(String(v))) { var w = Math.max(0, Math.min(100, parseFloat(v))); return '<span class="rl-bar" style="--w:' + w + '%">' + txt + '</span>'; }
      if (ME_TONE[v]) return '<span class="rl-pill ' + ME_TONE[v] + '">' + txt + '</span>';
      if (/change/i.test(colName) && typeof v === 'number' && v) return '<span class="' + (v > 0 ? 'rl-up' : 'rl-dn') + '">' + (v > 0 ? '▲ ' : '▼ ') + esc(rptCell(Math.abs(v), k)) + '</span>';
      if (k === 'm' && typeof v === 'number' && v < 0) return '<span class="rl-dn">' + txt + '</span>';
      return txt;
    };
    var head = '<tr>' + out.cols.map(function (c, i) { return '<th scope="col"' + (i && c[1] !== '' ? ' class="rl-r"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr>';
    var body = out.rows.map(function (row, ri) { return '<tr>' + row.map(function (v, ci) { var k = kindOf(ci, ri); return (ci ? '<td' + (k ? ' class="rl-r tnum"' : '') + '>' : '<th scope="row">') + (ci ? cellHtml(v, k, out.cols[ci][0]) : esc(rptCell(v, k))) + (ci ? '</td>' : '</th>'); }).join('') + '</tr>'; }).join('');
    var foot = out.total ? '<tfoot><tr>' + out.total.map(function (v, ci) { var k = out.cols[ci][1]; return (ci ? '<td' + (k ? ' class="rl-r tnum"' : '') + '>' : '<th scope="row">') + esc(rptCell(v, k)) + (ci ? '</td>' : '</th>'); }).join('') + '</tr></tfoot>' : '';
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>' + esc(r.name) + '</h1></div>' +
      '<div class="content rl-screen" style="--rc:' + col + '"><div class="rl-hero">' + rptCatIc(r.cat, 24) + '<span><span class="rl-hcat">' + esc(r.cat) + '</span><span class="rl-hdesc">' + esc(r.desc) + '</span></span></div>' + period +
      '<p class="rl-when">' + esc(out.periodName) + '</p>' +
      (tiles ? '<div class="rl-tiles">' + tiles + '</div>' : '') +
      (out.rows.length ? '<div class="rl-tw" tabindex="0" role="region" aria-label="' + esc(r.name) + ' table"><table class="rl-t"><thead>' + head + '</thead><tbody>' + body + '</tbody>' + foot + '</table></div>'
        : '<p class="empty">Nothing to show for ' + esc(out.periodName.toLowerCase()) + '.</p>') +
      (out.form === 'commission' ? '<form class="rl-form" data-submit="rptCommission" novalidate><span class="flabel">App commission (% of food value)</span><div class="row2">' +
        deliveryAppIds().map(function (k) { var v = (S.settings.appCommission || {})[k]; return field('com-' + k, appName(k) + ' %', '<input class="input" id="com-' + k + '" inputmode="decimal" maxlength="5" value="' + (v != null ? v / 100 : '') + '" placeholder="For example: 25"' + (can('settings') ? '' : ' disabled') + '>'); }).join('') +
        '</div>' + (can('settings') ? '<button class="btn btn-outline">Save commission</button><span class="err" id="com-err" role="alert"></span>' : '') + '</form>' : '') +
      (out.foot ? '<p class="hint">' + esc(out.foot) + '</p>' : '') +
      (out.rows.length ? '<button class="btn block" data-act="rptCsv">' + ic('download', 20, 2) + 'Download for Excel (CSV)</button>' : '') +
      '</div></div>' + navHtml('reports');
  };

  SCREENS.closeday = function () {
    setTop('surface');
    var tk = todayKey();
    var st = dayStats(tk);
    var openCash = UI.openCash || 0;
    var expected = openCash + st.by.cash + st.repayCash - st.cashExp;
    var counted = UI.countedCash;
    var diff = counted == null ? null : counted - expected;
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Close day</h1></div>' +
      '<div class="content"><div class="card"><span class="t2">' + fmtDate(nowIso()) + ', ' + esc(S.settings.device.name) + '</span>' +
      [['Bills', String(st.count)], ['Sales', money(st.sales)], ['UPI', money(st.by.upi)], ['Cash', money(st.by.cash)], ['Card', money(st.by.card)], ['Not paid yet', money(st.unpaid)], ['Discounts given', money(st.discounts)], ['Cash expenses', money(st.cashExp)], ['Cash from credit repayments', money(st.repayCash)], ['Voided bills', st.voidCount + ' (' + money(st.voidTotal) + ')']].map(function (r) { return '<div class="sumrow"><span>' + r[0] + '</span><span>' + r[1] + '</span></div>'; }).join('') + '</div>' +
      upiCheckCard(tk) +
      '<div class="card"><h2 class="h2" style="margin:0">Count your cash</h2>' +
      field('open-cash', 'Cash in the drawer when you opened', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="open-cash" data-in="openCash" inputmode="decimal" autocomplete="off" value="' + (UI.openCash ? E.paiseToDecimal(UI.openCash) : '') + '" placeholder="0"></div>') +
      field('counted-cash', 'Cash you counted now', '<div class="prefix"><span class="pre" aria-hidden="true">' + esc(CURSYM()) + '</span><input class="input" id="counted-cash" data-in="countedCash" inputmode="decimal" autocomplete="off" value="' + (counted != null ? E.paiseToDecimal(counted) : '') + '"></div>') +
      '<div class="sumrow"><span>Expected in the drawer</span><span id="cash-expected">' + money(expected) + '</span></div>' +
      '<p class="t1" id="cash-diff" style="margin:0;font-size:17px" aria-live="polite">' + diffText(diff) + '</p></div>' +
      '<div class="btnrow"><button class="btn btn-outline flex1" data-act="printDay">' + ic('printer', 20) + 'Print</button><button class="btn btn-primary flex1" data-act="saveDay">Save day close</button></div>' +
      (can('reports') ? '<button class="btn btn-soft block" data-act="dayReport">' + ic('send', 20) + 'Send day report on WhatsApp' + (dayReportTo().length ? ' (' + dayReportTo().length + ')' : '') + '</button>' : '') +
      '<p class="hint" style="margin:0">Saving puts these numbers in the activity log and opens the WhatsApp report: bills, expenses, stock expiry and attendance in one PDF. You can keep billing after closing.</p></div></div>';
  };
  // UPI to check with the bank (G-01): every UPI payment today was confirmed by the cashier only.
  function upiCheckStats(tk) {
    var r = { paise: 0, bills: 0, payments: 0, noRef: 0 };
    S.orders.forEach(function (o) {
      var hit = false;
      (o.payments || []).forEach(function (p) { if (p.method === 'upi' && !p.gateway && dayKeyOf(p.at) === tk && o.status !== 'void' && o.status !== 'cancelled') { r.paise += p.amountPaise; r.payments++; if (!p.ref) r.noRef++; hit = true; } });
      if (hit) r.bills++;
    });
    return r;
  }
  function upiCheckCard(tk) {
    var u = upiCheckStats(tk);
    return '<div class="card" id="upi-check"><h2 class="h2" style="margin:0">UPI to check with your bank</h2><p class="t2" style="margin:0">KIRO cannot see your bank account. These UPI payments were confirmed by the cashier only. Match each reference with your bank or UPI app statement.</p>' +
      [['UPI, not verified', money(u.paise)], ['Bills with UPI', String(u.bills)], ['UPI payments', String(u.payments)], ['UPI payments with no reference', String(u.noRef)]].map(function (r) { return '<div class="sumrow"><span>' + r[0] + '</span><span>' + r[1] + '</span></div>'; }).join('') + '</div>';
  }
  function diffText(diff) {
    if (diff == null) return 'Type the cash you counted to see if it matches.';
    if (diff === 0) return 'Cash matches exactly.';
    return diff > 0 ? 'You have ' + money(diff) + ' more than expected.' : 'Short by ' + money(-diff) + '.';
  }

  // Settings: one big button per group. Each group opens its own page with its items.
  var MORE_GROUPS = [
    ['shop', 'Shop', 'store', 'Menu, tables, shop details, UPI and counter'],
    ['team', 'Team', 'userplus', 'Staff, PINs and sign out'],
    ['accounting', 'Accounting', 'receipt', 'Trial balance, ledgers, day book and money'],
    ['look', 'Look', 'pencil', 'Language, colours, size and light or dark'],
    ['data', 'Data', 'download', 'Logs, backup, restore and reset'],
    ['app', 'App', 'note', 'Home shortcuts, setup guide and about'],
    ['plan', 'Plan', 'lock', 'Plan and account']
  ];
  function moreItems() {
    var items = [];
    var item = function (group, act, arg, icon, title, sub) {
      // Settings for features outside the plan are not shown (they appear after an upgrade).
      if ((act === 'goto' && FEAT_PLAN[arg] && !featOK(arg)) || (act === 'kitchenToggle' && !featOK('kitchen'))) return;
      if (act === 'goto' && !screenAllowed(arg)) return;
      if ((act === 'backup' || act === 'resetAsk') && !can('backup')) return;
      if (act === 'reportPdf' && !can('reports')) return;
      if (act === 'shortcutsEdit' && !can('home')) return;
      if (act === 'setupReopen' && !can('settings')) return;
      if (act === 'kitchenToggle' && !(!staffMode() || (UI.user && (UI.user.role === 'owner' || UI.user.role === 'manager')))) return;
      items.push({ group: group, act: act, arg: arg, icon: icon, title: title, sub: sub, html: '<button class="li" data-act="' + act + '" data-arg="' + arg + '"><span class="aic info" aria-hidden="true">' + ic(icon, 22) + '</span><span class="grow"><span class="t1">' + title + '</span><span class="t2">' + sub + '</span></span>' + ic('chevron', 20) + '</button>' });
    };
    var lang = ({ en: 'English', hi: 'हिन्दी', te: 'తెలుగు' })[(S.settings.lang || 'en')];
    item('shop', 'goto', 'menu', 'list', 'Menu and prices', S.items.filter(function (i) { return i.active; }).length + ' dishes');
    item('shop', 'goto', 'stock', 'box', 'Stock', (S.stock || []).length + ' items' + (stockLowList().length ? ', ' + stockLowList().length + ' low' : ''));
    if (featOK('scale')) item('shop', 'scaleSetup', '', 'scale', 'Weighing scale', scaleOn() ? 'Connected: ' + esc(SCALE.name) : (S.settings.scale && S.settings.scale.kind) ? 'Set up, tap Connect when weighing' : 'Weigh items straight into bills and stock');
    // One place for everything about tables (owner 2 Jan 2027): Table management.
    item('shop', 'goto', 'tableMgmt', 'grid', 'Table management', S.tables.length + ' tables · QR, designs, waiters, guests');
    item('shop', 'goto', 'shop', 'store', 'Business profile', S.settings.shop.gstin ? 'GSTIN ' + esc(S.settings.shop.gstin) : 'Add GSTIN and FSSAI number');
    if (can('settings') || can('menu')) item('shop', 'goto', 'taxes', 'receipt', 'Taxes', (S.settings.tax && S.settings.tax.pricesIncludeTax ? 'Prices include ' : 'Added on top: ') + esc(ctry().tax) + (anyAlcohol() ? ' · liquor tax by state' : ''));
    item('shop', 'goto', 'upi', 'qr', 'Payment methods', S.settings.pay.upiId ? esc(S.settings.pay.upiId) : 'Not set up');
    if (can('settings')) item('shop', 'obOpen', '', 'list', 'Shop setup questions', obState().finished ? 'All answered · change any answer' : 'Step ' + (obState().step + 1) + ' of ' + OB_STEPS.length + ' · finish setting up');
    if (can('settings')) item('shop', 'goto', 'billDesign', 'receipt', 'Bill design', 'Paper size, what prints, your own layout');
    if (can('settings')) item('shop', 'goto', 'printers', 'printer', 'Printers', printers().length ? plural(printers().length, 'printer', 'printers') + ' · ' + printers().map(function (p) { return p.area || p.name; }).join(', ') : 'Kitchen, counter and cashier printers');
    item('shop', 'goto', 'counter', 'device', 'Counters and bill numbers', 'This device: ' + esc(S.settings.device.name) + ', series ' + esc(S.settings.device.series) + ' · ' + shopCounters().length + ' of ' + curPlan().users + ' counters');
    if (can('credit')) item('shop', 'goto', 'reminders', 'bell', 'Payment reminders', 'Polite WhatsApp messages for customers who owe you');
    if (can('staff')) item('team', 'goto', 'staff', 'userplus', 'Staff', staffMode() ? plural(S.staff.length, 'person', 'people') : 'Add cashiers, captains, cooks and helpers');
    item('team', 'goto', 'pinSetup', 'lock', 'Manager PIN', S.settings.pin.hash ? 'Set' : 'Not set yet');
    if (isOwner()) item('shop', 'goto', 'branches', 'store', oWord(true), plural(branches().length, oword(), oword(true)) + ' · using ' + esc(curBranch().name));
    if (isOwner()) item('safety', 'goto', 'lockSetup', 'finger', 'Screen lock', lockCfg().on ? 'On · ' + (lockCfg().after ? 'after ' + lockCfg().after + ' min' : 'when you leave') + (lockCfg().bio ? ' · ' + bioWord() : '') : 'Off');
    if (can('staff') && staffMode()) item('team', 'goto', 'attendance', 'clock', 'Attendance and shifts', 'Mark morning and afternoon attendance, shifts and cash counts');
    if (attMarkerOrOwner()) item('team', 'goto', 'roster', 'calendar', 'Shifts, holidays and pay rules', 'Shift timings, weekly offs, holidays, leave, late and overtime rules');
    if (isOwner() && staffMode()) item('team', 'goto', 'payroll', 'receipt', 'Salaries', 'Pay salaries, bonuses and advances');
    item('look', 'goto', 'language', 'globe', 'Language', lang);
    item('look', 'layoutAsk', '', 'device', 'Screen layout', layoutWord(window.__kiroLayout ? window.__kiroLayout.family() : '') + (window.__kiroLayout && window.__kiroLayout.chosen() ? ' (chosen on this device)' : ' (automatic)'));
    item('look', 'goto', 'colours', 'pencil', 'Colours and size', (S.settings.look && (S.settings.look.cash || S.settings.look.upi || S.settings.look.card || S.settings.look.size)) ? 'Changed' : 'Colours, and button and text size');
    item('data', 'goto', 'activity', 'note', 'Activity log', 'Voids, discounts, price changes and reprints');
    item('data', 'goto', 'errors', 'alert', 'Error log', (UI.errors && UI.errors.length) ? UI.errors.length + ' recorded' : 'Nothing recorded');
    item('data', 'backup', '', 'download', 'Download a backup', 'A file with all your bills and settings');
    item('data', 'reportPdf', '', 'receipt', 'Business report (PDF)', 'Sales, purchases, expenses and money, with charts');
    item('data', 'goto', 'restore', 'refresh', 'Restore from a backup', 'Replace this device’s data with a backup file');
    item('data', 'resetAsk', '', 'trash', 'Reset this device', 'Deletes everything saved on this device');
    item('shop', 'kitchenToggle', '', 'pot', 'Kitchen and KOT', kitchenOn() ? 'On: orders go to the kitchen' : 'Off: billing and accounts only');
    if (kitchenOn() && can('settings')) item('shop', 'goto', 'stations', 'utensils', 'Kitchen stations', multiStation() ? stations().map(function (x) { return x.name; }).join(', ') : 'One kitchen. Add Tiffin, Juice bar and more');
    item('accounting', 'goto', 'accounts', 'receipt', 'Accounts', 'Trial balance, ledgers and day book');
    item('accounting', 'goto', 'expenses', 'wallet', 'Expenses', 'Costs and bills to pay');
    item('accounting', 'goto', 'credit', 'note', 'Credit book', 'Customers who owe you');
    item('accounting', 'goto', 'closeday', 'moon', 'Close day', 'Count the cash and close the day');
    item('app', 'shortcutsEdit', '', 'list', 'Edit home shortcuts', 'Choose the buttons on Home');
    item('app', 'setupReopen', '', 'check', 'Show the setup guide', 'The first-steps card on Home');
    item('app', 'aboutKiro', '', 'note', 'About KIRO', 'Version ' + APP_VERSION);
    if (devInput() === 'mouse') item('app', 'keysHelp', '', 'note', 'Keyboard shortcuts', 'Alt + N for a new bill, and more');
    item('app', 'privacyOpen', '', 'lock', 'Privacy policy', 'What KIRO keeps and why');
    item('app', 'deleteAccount', '', 'trash', 'Delete account', 'Delete your KIRO account and data');
    if (!appInstalled() && !STORE_APP) item('app', 'installApp', '', 'download', 'Install KIRO app', 'Own icon, full screen, works offline');
    if (can('collect') || isOwner()) item('shop', 'onlinePay', '', 'link', 'Online payments', 'Razorpay, PhonePe or Paytm: customers pay by UPI or card, KIRO checks it');
    if (UI.cloud) item('plan', 'goto', 'plan', 'lock', 'Plan and account', planName(UI.cloud.plan) + ', ' + (UI.cloud.status === 'trial' ? 'trial' : UI.cloud.status));
    else if (can('settings')) { var pl = curPlan(), trl = trialInfo(); item('plan', 'goto', 'plan', 'userplus', 'Plan', trl.on ? 'Free trial · ' + plural(trl.left, 'day', 'days') + ' left' : pl.name + ' · ' + moneyC(pl.pricePaise) + ' a year' + (planExpiry() ? ' · ' + planExpiryText(true) : '')); }
    return items;
  }
  // Every setting on one page, in colour-coded groups, so nothing hides behind a menu.
  // Bright colours written as rgb(r g b) so the soft Sage filter does not dull them (owner request 1 Dec 2026: "bright like last time").
  var MORE_COLOURS = { branches: 'rgb(13 184 166)', chanPicsOpen: 'rgb(244 40 94)', menu: 'rgb(255 122 20)', tablesSetup: 'rgb(139 92 246)', tableMgmt: 'rgb(139 92 246)', shop: 'rgb(14 165 233)', upi: 'rgb(16 196 129)', counter: 'rgb(217 70 239)', scaleSetup: 'rgb(234 88 12)', reminders: 'rgb(250 168 12)',
    staff: 'rgb(37 99 235)', attendance: 'rgb(20 194 172)', payroll: 'rgb(22 178 74)', nfc: 'rgb(124 58 237)', pinSetup: 'rgb(239 38 38)', lockSetup: 'rgb(56 102 255)', language: 'rgb(6 170 212)', colours: 'rgb(236 40 140)',
    activity: 'rgb(99 102 241)', errors: 'rgb(249 115 22)', backup: 'rgb(5 170 110)', reportPdf: 'rgb(220 30 20)', restore: 'rgb(2 140 220)', resetAsk: 'rgb(239 38 38)', plan: 'rgb(168 85 247)',
    shortcutsEdit: 'rgb(250 168 12)', setupReopen: 'rgb(34 197 94)', installApp: 'rgb(200 16 46)', keysHelp: 'rgb(71 85 105)', aboutKiro: 'rgb(99 102 241)', ledger: 'rgb(13 148 136)', stock: 'rgb(217 119 6)', kitchenToggle: 'rgb(255 106 20)', accounts: 'rgb(13 148 136)', expenses: 'rgb(255 106 20)', credit: 'rgb(22 178 74)', money: 'rgb(124 58 237)', closeday: 'rgb(79 70 229)' };
  // Distinct colours inside "Menu and kitchen" so no two neighbours look alike (3 Dec 2026).
  MORE_COLOURS.onlinePay = 'rgb(2 132 199)';
  MORE_COLOURS.kitchenToggle = 'rgb(244 63 94)'; MORE_COLOURS.stations = 'rgb(99 102 241)'; MORE_COLOURS.scaleSetup = 'rgb(6 182 212)'; MORE_COLOURS.reportPdf = 'rgb(139 92 246)';
  SCREENS.more = function () {
    // Wide screens (iPad, computer) have no More tab: More opens Settings, which then shows the Shop and Team icons on top.
    if (isDesk() && UI.screen === 'more') UI.screen = 'msettings';
    // Simple More page: the things an owner uses every day as big tiles (Shop, Money, Team), and everything
    // else (business details, language, look, PINs, backups, logs) folded into one Settings list.
    setTop('surface');
    var items = moreItems();
    var key = function (i) { return i.act === 'goto' ? i.arg : i.act; };
    // Order (owner request 3 Dec 2026): everyday things first, then business set-up, look, security, data and app.
    var DAILY = [['shop', 'Menu and kitchen', ['menu', 'stock', 'stockCount', 'tableMgmt', 'kitchenToggle', 'stations', 'scaleSetup']], ['team', 'Team', ['staff', 'attendance', 'roster', 'payroll']]]; // Money items live on Home (Accounting) and the Accounts tab
    var SET = [['details', 'Your business', ['shop', 'branches', 'counter', 'upi', 'reminders']], ['look', 'Look', ['language', 'colours']],
      ['safety', 'Security', ['pinSetup', 'lockSetup', 'activity', 'errors']], ['data', 'Backup and data', ['backup', 'restore', 'reportPdf', 'resetAsk']], ['app', 'App', ['shortcutsEdit', 'setupReopen', 'reviewToggle', 'plan', 'installApp', 'keysHelp', 'aboutKiro', 'privacyOpen', 'deleteAccount']]];
    // Settings in seven plain groups that fold open and shut (owner request 9 Dec 2026). Each group: id, name,
    // icon, the settings inside it in a fixed sensible order, and one line saying what is inside.
    var SGROUPS = [
      ['kitchen', 'Kitchen and menu', 'pot', ['menu', 'stock', 'stockCount', 'tableMgmt', 'kitchenToggle', 'stations', 'reviewToggle', 'scaleSetup'], 'Dishes, stock, table management and kitchen'],
      ['team', 'Staff', 'userplus', ['staff', 'attendance', 'roster', 'payroll'], 'People, attendance and salaries'],
      ['business', 'Business', 'store', ['shop', 'billDesign', 'branches', 'counter', 'upi', 'onlinePay', 'bqSetup', 'billPays', 'reminders', 'plan'], 'Shop details, bill design, UPI and plan'],
      ['safety', 'Security', 'lock', ['pinSetup', 'lockSetup', 'devices', 'activity', 'errors'], 'PIN, screen lock, devices and logs'],
      ['look', 'Look and language', 'globe', ['language', 'layoutAsk', 'colours', 'shortcutsEdit'], 'Language, screen layout, dark mode, colours'],
      ['data', 'Backup and reports', 'download', ['reportPdf', 'backup', 'restore', 'resetAsk'], 'Report, backup and reset'],
      ['help', 'Help and account', 'note', ['setupReopen', 'installApp', 'keysHelp', 'aboutKiro', 'privacyOpen', 'deleteAccount'], 'Setup guide, about KIRO, privacy, delete account']
    ];
    var RENAME = { upi: 'UPI and payments', staff: 'Staff', shop: 'Business details', counter: 'Counters and bill numbers', pinSetup: 'Manager PIN', resetAsk: 'Reset this device' };
    var byKey = {}; items.forEach(function (i) { byKey[key(i)] = i; });
    var title = function (i) { return RENAME[key(i)] || i.title; };
    var gear = '<button class="m-gear" data-act="goto" data-arg="msettings">' + ic('gear', 20, 2) + '<span>Settings</span></button>';
    var prof = (function () {
      var nm = UI.user ? UI.user.name : (S.settings.shop.owner || 'Owner'), role = UI.user ? ROLE_LABEL[UI.user.role] : 'Owner';
      var ini = nm.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || 'K';
      var sub = role + ' · ' + (S.settings.shop.name || 'Your shop');
      return '<button type="button" class="card mwho prof-card" data-act="profOpen" aria-label="' + esc(nm) + ', ' + esc(role) + '. Open your details"><span class="prof-av" aria-hidden="true">' + esc(ini) + '</span>' +
        '<span class="grow"><span class="prof-n">' + esc(nm) + '</span><span class="prof-s">' + sub + '</span></span><span class="prof-go" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span></button>' +
        // Staff keep Attendance near the top; the owner does not check in (owner request 6 Dec 2026).
        (UI.user && UI.user.role !== 'owner' ? '<section class="mg-card mg-tcard" aria-label="You"><h2 class="mg-h">You</h2><div class="mg-grid mg-tlist">' +
          '<button class="mg-item mg-trow" data-act="goto" data-arg="attendance" aria-label="Attendance: your marks this month" data-q="attendance present absent"><span class="mg-li" aria-hidden="true">' + ic('clock', 24, 1.7) + '</span><span class="mg-tx"><span class="mg-l">Attendance</span></span><span class="mg-val">' + esc(attLine(UI.user.id)) + '</span><span class="mg-go" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span></button></div></section>' : '');
    })();
    // Sign out sits at the very end of the page, like most apps (owner request 6 Dec 2026).
    var signOutCard = UI.user ? '<section class="mg-card mg-tcard mg-signout" aria-label="Sign out"><h2 class="mg-h">Sign out</h2><div class="mg-grid mg-tlist">' +
      '<button class="mg-item mg-trow mg-danger" data-act="signOut" aria-label="Sign out" data-q="sign out log out logout"><span class="mg-li" aria-hidden="true">' + ic('lock', 24, 1.7) + '</span><span class="mg-tx"><span class="mg-l">Sign out</span></span><span class="mg-go" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span></button></div></section>' : '';
    var who = staffMode() && UI.user
      ? '<div class="card mwho"><span class="mic" style="--k:#2563EB" aria-hidden="true">' + ic('userplus', 24, 2) + '</span><span class="grow"><span class="t1">' + esc(UI.user.name) + ' · ' + ROLE_LABEL[UI.user.role] + '</span>' +
        '<span class="t2">' + attLine(UI.user.id) + '</span></span>' +
        '<div class="mwho-btns"><button class="btn btn-primary" data-act="goto" data-arg="attendance">' + ic('clock', 20) + 'Attendance</button>' +
        '<button class="btn btn-soft" data-act="signOut">' + ic('lock', 20) + 'Sign out</button></div></div>'
      : '';
    // PhonePe-style: one white card per group, 4 icons per row, one short name under each icon.
    var SHORT = { branches: 'Branches', menu: 'Menu', stock: 'Stock', tablesSetup: 'Tables', tableMgmt: 'Tables', upi: 'UPI', accounts: 'Accounts', expenses: 'Expenses', credit: 'Credit book', closeday: 'Close day', staff: 'Staff', attendance: 'Attendance', payroll: 'Salaries',
      kitchenToggle: 'Kitchen', stations: 'Kitchens', scaleSetup: 'Scale', nfc: 'NFC card' };
    // Phones and tablets (owner request 6 Dec 2026): every setting as words, not icons. Each row has the full
    // name, one line saying what it is, and an arrow. Same look as a phone's own Settings app.
    // Text only, for the search index: drop every tag without a regular expression (CodeQL-safe), then esc() it.
    var plainText = function (h) { return String(h).split('<').map(function (part, k) { return k ? part.slice(part.indexOf('>') + 1) : part; }).join(''); };
    var txItem = function (i) {
      // WhatsApp-style row (owner sample, 6 Dec 2026): a plain line icon, the name, and an arrow. The one-line
      // help text is kept for search and screen readers only.
      return '<button class="mg-item mg-trow' + (key(i) === 'resetAsk' ? ' mg-danger' : '') + '" data-act="' + i.act + '" data-arg="' + i.arg + '" aria-label="' + esc(title(i)) + ': ' + esc(i.sub) + '" data-q="' + esc((title(i) + ' ' + plainText(i.sub)).toLowerCase()) + '">' +
        '<span class="mg-li" aria-hidden="true">' + ic(i.icon, 24, 1.7) + '</span><span class="mg-tx"><span class="mg-l">' + title(i) + '</span></span>' + (rowVal(i) ? '<span class="mg-val">' + esc(rowVal(i)) + '</span>' : '') + '<span class="mg-go" aria-hidden="true">' + ic('chevron', 18, 2.2) + '</span></button>';
    };
    // A short value on the right of some rows, like "English" next to Language in the owner's sample.
    var rowVal = function (i) {
      var k = key(i);
      if (k === 'language') return ({ en: 'English', hi: 'हिन्दी', te: 'తెలుగు' })[S.settings.lang || 'en'];
      if (k === 'lockSetup') return lockCfg().on ? 'On' : 'Off';
      if (k === 'pinSetup') return S.settings.pin.hash ? 'Set' : 'Not set';
      if (k === 'upi') return S.settings.pay.upiId ? 'On' : 'Not set';
      if (k === 'onlinePay') return olpOn() ? (olpCfg().mode === 'live' ? 'Live' : 'Test') : 'Off';
      if (k === 'kitchenToggle') return kitchenOn() ? 'On' : 'Off';
      if (k === 'plan' && !UI.cloud) return curPlan().name;
      if (k === 'menu') return String(S.items.filter(function (x) { return x.active; }).length);
      if (k === 'staff' && staffMode()) return String(S.staff.length);
      return '';
    };
    // Sorted inside each group: A to Z, with "Reset this device" always last (owner request 6 Dec 2026).
    var sortIts = function (its) { return its.slice().sort(function (a, b) { var ra = key(a) === 'resetAsk', rb = key(b) === 'resetAsk'; return ra !== rb ? (ra ? 1 : -1) : title(a).localeCompare(title(b)); }); };
    var daily = '';
    var row = function (i) {
      var k = MORE_COLOURS[key(i)] || '#64748B';
      return '<button class="mrow" data-act="' + i.act + '" data-arg="' + i.arg + '"><span class="mrow-ic" style="--k:' + k + '" aria-hidden="true">' + ic(i.icon, 20, 2) + '</span>' +
        '<span class="grow"><span class="mrow-t">' + title(i) + '</span><span class="mrow-s">' + i.sub + '</span></span><span class="mrow-go">' + ic('chevron', 18, 2) + '</span></button>';
    };
    var asPage = UI.screen === 'msettings', open = true, th = S.settings.theme;
    var lookExtra = '<div class="mrow mrow-ctl"><span class="mrow-t">Light or dark</span><div class="seg" role="group" aria-label="Light or dark">' +
      [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(function (x) { return '<button data-act="theme" data-arg="' + x[0] + '" aria-pressed="' + (th === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
      ''; // Background pattern, app colours, card style, card colour and sound options removed (owner request 29 Nov 2026)
    // Settings groups as icon cards (same style as Shop on More): 4 icons per row, a short name under each.
    var SSHORT = { branches: 'Branches', shop: 'Business', counter: 'Counters', scaleSetup: 'Scale', kitchenToggle: 'Kitchen', reminders: 'Reminders', language: 'Language', colours: 'Colours', chanPicsOpen: 'Pictures',
      pinSetup: 'PIN', lockSetup: 'Lock', nfc: 'NFC card', backup: 'Backup', reportPdf: 'PDF report', restore: 'Restore', activity: 'Activity', errors: 'Error log', resetAsk: 'Reset',
      shortcutsEdit: 'Shortcuts', setupReopen: 'Setup guide', plan: 'Plan', aboutKiro: 'About', upi: 'UPI', onlinePay: 'Online pay' };
    // Light or dark as a normal row with its own icon, inside the same list (owner request 7 Dec 2026).
    var lookRow = '<div class="mg-item mg-trow mg-ctlrow" role="group" aria-label="Light or dark: Auto, Light or Dark" data-q="light or dark theme look"><span class="mg-li" aria-hidden="true">' + ic(th === 'dark' ? 'moon' : 'sun', 24, 1.7) + '</span><span class="mg-tx"><span class="mg-l">Light or dark</span></span><div class="seg" role="group" aria-label="Light or dark">' +
      [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(function (x) { return '<button data-act="theme" data-arg="' + x[0] + '" aria-pressed="' + (th === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    // One folding card per group. Closed by default so the page is short; the groups you open stay open.
    UI.setOpen = UI.setOpen || {};
    var settings = '<section class="msec mset mset-icons sg-list" aria-label="Settings">' + SGROUPS.map(function (g) {
      var its = g[3].map(function (k) { return byKey[k]; }).filter(Boolean);
      var rows = its.map(txItem); if (g[0] === 'look') rows.splice(1, 0, lookRow);
      if (!rows.length) return '';
      var op = !!UI.setOpen[g[0]];
      return '<details class="mg-card mg-tcard sg" data-sg="' + g[0] + '"' + (op ? ' open' : '') + '><summary class="sg-h" aria-label="' + esc(g[1]) + ', ' + rows.length + ' settings">' +
        '<span class="sg-ic" aria-hidden="true">' + ic(g[2], 22, 1.9) + '</span><span class="sg-tx"><span class="sg-t">' + esc(g[1]) + '</span><span class="sg-s">' + esc(g[4]) + '</span></span>' +
        '<span class="sg-chev" aria-hidden="true">' + ic('chevron', 18, 2.4) + '</span></summary>' +
        '<h2 class="mg-h">' + esc(g[1]) + '</h2><div class="mg-grid mg-tlist">' + rows.join('') + '</div></details>';
    }).join('') + '</section>';
    if (!window.__kiroSgToggle) {
      window.__kiroSgToggle = true;
      document.addEventListener('toggle', function (e) {
        var d = e.target; if (!d || !d.classList || !d.classList.contains('sg') || (UI.setQ || '').trim()) return;
        UI.setOpen = UI.setOpen || {}; UI.setOpen[d.getAttribute('data-sg')] = d.open;
      }, true);
    }
    // PC / laptop (owner request 4 Dec 2026): Settings laid out like a website settings page. A text list of
    // sections on the left; on the right each section is a plain list of rows (name, one line of help, "Open").
    // No icons anywhere on this page.
    if (asPage && sideOn()) {
      var secs = [], sid = function (t) { return 'st-' + t.toLowerCase().replace(/[^a-z]+/g, '-'); };
      var trow = function (i) {
        return '<button type="button" class="st-row' + (key(i) === 'resetAsk' ? ' st-danger' : '') + '" data-act="' + i.act + '" data-arg="' + i.arg + '"><span class="st-tx"><span class="st-t">' + esc(title(i)) + '</span><span class="st-s">' + esc(i.sub) + '</span></span><span class="st-go">Open</span></button>';
      };
      if (UI.user || !staffMode()) {
        var wn = UI.user ? UI.user.name : (S.settings.shop.owner || S.settings.shop.name), wr = UI.user ? ROLE_LABEL[UI.user.role] : 'Owner';
        secs.push(['Account', '<div class="st-row st-static"><span class="st-tx"><span class="st-t">' + esc(wn) + '</span><span class="st-s">' + esc(wr) + (UI.user ? ' · ' + attLine(UI.user.id) : '') + '</span></span></div>' +
          (UI.user ? '<button type="button" class="st-row" data-act="goto" data-arg="attendance"><span class="st-tx"><span class="st-t">Attendance</span><span class="st-s">Your morning and afternoon marks this month</span></span><span class="st-go">Open</span></button>' +
            '<button type="button" class="st-row" data-act="signOut"><span class="st-tx"><span class="st-t">Sign out</span><span class="st-s">Lock KIRO so the next person signs in with their own PIN</span></span><span class="st-go">Sign out</span></button>' : '')]);
      }
      if (can('settings') && !UI.cloud) {
        var pl = curPlan(), un = usersUsed();
        secs.push(['Plan', '<button type="button" class="st-row" data-act="goto" data-arg="plan"><span class="st-tx"><span class="st-t">' + esc(pl.name) + ' plan</span><span class="st-s">' + (pl.pricePaise == null ? 'Price set for your business' : esc(planAmount(pl)) + ' a ' + planPer()) + ' · ' + (pl.users === 1 ? 'owner only' : pl.users >= 999 ? 'unlimited users' : un + ' of ' + pl.users + ' users') + '</span></span><span class="st-go">See plans</span></button>']);
      }
      SGROUPS.map(function (g) { return [g[0], g[1], g[3]]; }).forEach(function (g) {
        var its = g[2].map(function (k) { return byKey[k]; }).filter(Boolean);
        var extra = g[0] === 'look' ? '<div class="st-row st-static"><span class="st-tx"><span class="st-t">Light or dark</span><span class="st-s">Auto follows your computer</span></span><div class="st-seg" role="group" aria-label="Light or dark">' +
          [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(function (x) { return '<button type="button" data-act="theme" data-arg="' + x[0] + '" aria-pressed="' + (th === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>' : '';
        if (!its.length && !extra) return;
        secs.push([g[1], its.map(trow).join('') + extra]);
      });
      var nav = '<nav class="st-nav" aria-label="Settings sections"><p class="st-navh">Settings</p>' + secs.map(function (x, n) { return '<a href="#' + sid(x[0]) + '" class="st-nl' + (n === 0 ? ' on' : '') + '" data-act="stJump" data-arg="' + sid(x[0]) + '">' + esc(x[0]) + '</a>'; }).join('') + '</nav>';
      var body = secs.map(function (x) { return '<section class="st-sec" id="' + sid(x[0]) + '" aria-labelledby="' + sid(x[0]) + '-h"><h2 class="st-h" id="' + sid(x[0]) + '-h">' + esc(x[0]) + '</h2><div class="st-list">' + x[1] + '</div></section>'; }).join('');
      if (!ACT.stJump) ACT.stJump = function (el) {
        var t = document.getElementById(el.dataset.arg); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
        [].forEach.call(document.querySelectorAll('.st-nl'), function (a) { a.classList.toggle('on', a === el); });
      };
      return '<div class="screen st-screen">' + banner() + '<header class="st-head"><h1 class="st-title" tabindex="-1">Settings</h1><p class="st-sub">Your business, team, look, security and data. KIRO ' + APP_VERSION + '.</p></header>' +
        '<div class="st-wrap">' + nav + '<div class="st-body">' + body + '</div></div></div>' + navHtml('more');
    }
    // Settings is its own page, opened from the gear at the top right of More.
    if (asPage && isDesk()) return '<div class="screen">' + banner() + '<h1 class="vh">Settings</h1>' +
      '<div class="content more-content">' + setSearchHtml() + prof + planTopCard() + moreLive() + daily + settings + signOutCard + '</div></div>' + navHtml('more');
    // Phones: Settings is no longer a separate page; everything sits on this one page (Shop, Team and all settings).
    return '<div class="screen">' + banner() + '<h1 class="vh">More</h1>' +
      '<div class="content more-content">' + '<div class="m-gear-row"><img class="m-logo" src="' + KIRO_MARK_SRC + '" alt="KIRO"></div>' + setSearchHtml() + prof + planTopCard() + moreLive() + daily + settings + signOutCard +
      '<p class="hint" style="text-align:center">KIRO ' + APP_VERSION + '. Data is saved on this device only.</p></div></div>' + navHtml('more');
  };
  function setSearchHtml() {
    setTimeout(setSearchApply, 0);
    return '<label class="set-search"><span class="ss-ic" aria-hidden="true">' + ic('search', 20, 2.2) + '</span><input type="search" id="set-q" data-in="setSearch" placeholder="Search settings" autocomplete="off" value="' + esc(UI.setQ || '') + '" aria-label="Search settings"></label>';
  }
  function setSearchApply() {
    var q = (UI.setQ || '').trim().toLowerCase(), any = false;
    [].forEach.call(document.querySelectorAll('.more-content .mg-tcard'), function (card) {
      var shown = 0;
      [].forEach.call(card.querySelectorAll('.mg-trow'), function (r) { var ok = !q || (r.getAttribute('data-q') || '').indexOf(q) >= 0; r.hidden = !ok; if (ok) shown++; });
      var ctl = card.querySelector('.mg-ctl'); if (ctl) { var okc = !q || 'light or dark theme night mode'.indexOf(q) >= 0; ctl.hidden = !okc; if (okc) shown++; }
      card.hidden = !shown; if (shown) any = true;
      if (card.tagName === 'DETAILS') card.open = q ? !!shown : !!(UI.setOpen || {})[card.getAttribute('data-sg')];
    });
    [].forEach.call(document.querySelectorAll('.more-content > .card, .more-content > .mwho'), function (x) { x.hidden = !!q; });
    var none = document.getElementById('set-none');
    if (q && !any) { if (!none) { none = document.createElement('p'); none.id = 'set-none'; none.className = 'empty'; var c = document.querySelector('.more-content'), ss = document.querySelector('.set-search'); if (c && ss) c.insertBefore(none, ss.nextSibling); } if (none) none.textContent = 'Nothing found for \u201c' + UI.setQ.trim() + '\u201d.'; }
    else if (none) none.remove();
  }
  SCREENS.moreGroup = function () {
    setTop('surface');
    var g = MORE_GROUPS.filter(function (x) { return x[0] === UI.moreGroup; })[0];
    if (!g) { UI.screen = 'more'; return SCREENS.more(); }
    var items = moreItems().filter(function (i) { return i.group === g[0]; });
    var theme = '';
    if (g[0] === 'look') {
      var t = S.settings.theme;
      theme = '<div class="card"><span class="t1">Light or dark</span><div class="seg" role="group" aria-label="Look">' +
        [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(function (x) { return '<button data-act="theme" data-arg="' + x[0] + '" aria-pressed="' + (t === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div></div>';
    }
    var bottom = '';
    if (g[0] === 'team' && staffMode() && UI.user) {
      bottom = '<div class="card" style="gap:10px"><button class="btn btn-soft block" data-act="signOut">' + ic('lock', 20) + 'Sign out</button>' +
        '<button class="btn btn-outline block" data-act="signOut">' + ic('userplus', 20) + 'Sign in as someone else</button></div>';
    }
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>' + g[1] + '</h1></div>' +
      '<div class="content">' + (items.length ? '<div class="panel">' + items.map(function (i) { return i.html; }).join('') + '</div>' : '<p class="empty">Nothing here yet.</p>') + theme + bottom + '</div></div>' + navHtml('more');
  };
  SCREENS.menu = function () {
    setTop('surface');
    if (isDesk()) return deskMenu();
    var cats = S.categories.slice().sort(function (a, b) { return a.sort - b.sort; });
    if (UI.menuCat && UI.menuCat !== 'all' && !cats.some(function (c) { return c.id === UI.menuCat; })) UI.menuCat = 'all';
    var groups = cats.map(function (c) {
      var its = S.items.filter(function (i) { return i.active && i.categoryId === c.id; });
      // Section picker like billing (owner request 7 Dec 2026): the round Menu button at the bottom lists sections; picking one shows only it.
      if (UI.menuCat && UI.menuCat !== 'all' && UI.menuCat !== c.id) return '';
      return '<section class="mn-sec" id="mn-' + c.id + '">' + sgHead(esc(c.name) + ' <span class="zs-n">' + its.length + (its.length === 1 ? ' dish' : ' dishes') + '</span>', '<button class="zs-tl" data-act="catEdit" data-arg="' + c.id + '">Rename</button>' + delLink('category', c.id).replace('class="link link-del"', 'class="zs-tl danger link-del"')) + '<div class="panel zs">' +
        (its.length ? its.map(function (it) {
          return '<div class="li"><button class="grow" data-act="itemEdit" data-arg="' + it.id + '" style="border:0;background:none;padding:0;text-align:left;color:inherit;min-height:44px;justify-content:center"><span class="t1" style="display:flex;align-items:center;gap:6px">' + mark(it.foodType) + esc(it.name) + '</span><span class="t2">' + esc(itemPriceLabel(it)) + ', ' + esc(taxRate(it.taxRateId).name) + (it.code ? ', code ' + esc(it.code) : '') + '</span></button>' +
            '<label style="display:flex;align-items:center;gap:8px;flex:none"><span class="t2">' + (it.inStock ? 'In stock' : 'Sold out') + '</span><input type="checkbox" class="switch" data-ch="stock" data-arg="' + it.id + '"' + (it.inStock ? ' checked' : '') + ' aria-label="' + esc(it.name) + ' in stock"></label></div>';
        }).join('') : '<p class="empty">No dishes in this section.</p>') + '</div></section>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Menu and stock</h1>' +
      '<button class="chipbtn" data-act="catEdit" data-arg="">' + ic('plus', 18, 2) + '<span>Section</span></button></div>' +
      '<div class="content"><button class="btn btn-primary block" data-act="itemEdit" data-arg="">' + ic('plus', 20, 2.2) + 'Add a dish</button>' + quickNotesCard() +
      (UI.menuCat && UI.menuCat !== 'all' ? '<div class="mn-only"><span>Showing one section</span><button type="button" class="link" data-act="menuCat" data-arg="all">Show all sections</button></div>' : '') +
      (cats.length ? groups : '<p class="empty">Add a section first, like “Tiffins” or “Drinks”.</p>') + '<div style="height:84px" aria-hidden="true"></div></div>' + catMenuHtml('menuCat', UI.menuCat || 'all') + '</div>';
  };

  SCREENS.tablesSetup = function () {
    setTop('surface');
    // One settings layout (owner 20 Dec 2026): heading, then a group of equal rows.
    var html = S.areas.map(function (a) {
      var ts = S.tables.filter(function (t) { return t.areaId === a.id; });
      return sgHead(esc(a.name) + ' <span class="zs-n">' + ts.length + (ts.length === 1 ? ' table' : ' tables') + '</span>',
          '<button class="zs-tl" data-act="areaEdit" data-arg="' + a.id + '">Rename</button><button class="zs-tl danger" data-act="areaDelete" data-arg="' + a.id + '" aria-label="Delete area ' + esc(a.name) + '">Delete</button>') +
        (ts.length ? sgGroup(ts.map(function (t) {
          var busy = !!tableOrder(t.id);
          return sgRow({ icon: 'grid', tone: busy ? 'amber' : 'grey', title: esc(t.name), sub: t.seats + ' seats' + (busy ? ' · in use now' : ''),
            right: '<button class="zs-ib" data-act="tableBarcode" data-arg="' + t.id + '" aria-label="Barcode for table ' + esc(t.name) + '" title="Barcode">' + ic('qr', 18, 2) + '</button>' +
              (busy ? '' : '<button class="zs-ib danger" data-act="tableRemove" data-arg="' + t.id + '" aria-label="Remove table ' + esc(t.name) + '" title="Remove">' + ic('trash', 18, 2) + '</button>') });
        }).join('')) : sgGroup('<p class="zs-empty">No tables here yet.</p>'));
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Tables and areas</h1>' +
      (tablesOn() ? '<button class="chipbtn" data-act="areaEdit" data-arg="">' + ic('plus', 18, 2) + '<span>Area</span></button>' : '') + '</div>' +
      '<div class="content zs-wrap">' +
        sgGroup(sgRow({ icon: 'dinein', tone: tablesOn() ? 'green' : 'grey', title: 'Use tables', sub: tablesOn() ? 'On. Tables tab and dine-in bills are shown.' : 'Off. Takeaway and counter bills only. Your tables are kept.', right: sgSwitch('tablesSet', tablesOn(), 'Use tables', tablesOn() ? 'off' : 'on') }) +
          '') +  // Table QR cards moved to Table management (owner 2 Jan 2027)
        (!tablesOn() ? '' : (S.areas.length ? sgHead('Add a table') + '<form class="zs zs-form form" data-submit="tableAdd" novalidate>' +
        '<div class="field"><label for="tb-area">Area</label><select class="input" id="tb-area">' + S.areas.map(function (a) { return '<option value="' + a.id + '"' + (UI.area === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="row2">' + field('tb-name', 'Table name', '<input class="input" id="tb-name" maxlength="8" autocomplete="off" placeholder="T9">') + field('tb-seats', 'Seats', '<input class="input" id="tb-seats" inputmode="numeric" maxlength="2" value="4">') + '</div>' +
        '<button class="btn btn-primary block" type="submit">Add table</button></form>' : '<p class="empty">Add an area first, like “Hall”.</p>') + html) + '</div></div>';
  };

  // Tax rates outside India: one row per rate (name and %). Dishes pick a rate. A rate in use can be set to 0 but not removed.
  function taxRatesEditor() {
    var rates = (S.taxRates || []).filter(function (r) { return r.id !== 'none'; });
    var row = function (r, i) {
      var pct = r ? (r.components.length ? r.components[0].bp / 100 : 0) : '';
      return '<div class="row2">' + field('tr-name-' + i, i === 0 ? 'Tax name' : 'Tax name ' + (i + 1), '<input class="input" id="tr-name-' + i + '" maxlength="20" value="' + esc(r ? (r.components[0] ? r.components[0].code : r.name) : '') + '" placeholder="' + esc(ctry().tax) + '">') +
        field('tr-pct-' + i, 'Rate %', '<input class="input" id="tr-pct-' + i + '" inputmode="decimal" maxlength="6" value="' + pct + '" placeholder="' + (r ? '0' : 'Add a rate') + '">') + '</div>' +
        '<input type="hidden" id="tr-id-' + i + '" value="' + esc(r ? r.id : '') + '">';
    };
    return sectionHead('Tax rates') + '<p class="hint" style="margin:0">' + esc(ctry().tax) + ' rates your dishes can use. Rates can have up to 2 decimals, like 8.25.</p>' +
      rates.map(row).join('') + row(null, rates.length) + '<input type="hidden" id="tr-count" value="' + (rates.length + 1) + '">';
  }
  SCREENS.shop = function () {
    setTop('surface');
    var s = S.settings, t = s.tax, sh = s.shop;
    var regime = UI.formRegime || t.regime;
    var hours = sh.hours.map(function (h, i) {
      return '<div class="hrsrow"><label class="hrsday"><input type="checkbox" class="switch" id="hrs-on-' + i + '"' + (h.open ? ' checked' : '') + '><span>' + h.day + '</span></label>' +
        '<label class="t2">From<input class="input" type="time" id="hrs-from-' + i + '" value="' + h.from + '"></label>' +
        '<label class="t2">To<input class="input" type="time" id="hrs-to-' + i + '" value="' + h.to + '"></label></div>';
    }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Business profile</h1></div>' +
      // One tidy column on every screen size (owner request 6 Dec 2026): the two-column layout on iPad split
      // headings from their fields. "Show the setup guide" lives in Settings, so it is not repeated here.
      '<form class="content form shop-form" data-submit="shop" novalidate>' +
      '<div class="card logo-card"><span class="logo logo-big' + (S.settings.shop.logo ? '' : ' logo-empty-box') + '" aria-hidden="true">' + (S.settings.shop.logo ? shopLogoHtml() : ic('store', 28)) + '</span>' +
      '<span class="grow"><span class="t1">Business logo</span><span class="t2">Shown at sign-in. Up to 15 MB.</span>' +
      '<span class="logo-actions"><label class="btn btn-soft btn-sm" for="shop-logo-file">Choose image</label>' +
      '<button type="button" class="link danger" data-act="logoRemove"' + (sh.logo ? '' : ' disabled') + '>Remove</button></span>' +
      '<input type="file" id="shop-logo-file" accept="image/*" class="sr" aria-label="Choose business logo"></span></div>' +
      '<div class="card gbp-card"><span class="aic info" aria-hidden="true">' + ic('globe', 22) + '</span><span class="grow"><span class="t1">Google Business Profile</span>' +
      '<span class="t2">' + (S.settings.google && S.settings.google.title ? 'Connected to ' + esc(S.settings.google.title) : 'Hours, order button and reviews.') + '</span></span>' +
      '<button type="button" class="btn btn-soft btn-sm" data-act="gbpOpen">Open</button></div>' +
      sectionHead('Business details') +
      field('sh-name', 'Business name (on the bill)', '<input class="input" id="sh-name" maxlength="60" value="' + esc(sh.name) + '">') +
      field('sh-legal', 'Registered business name (optional)', '<input class="input" id="sh-legal" maxlength="80" value="' + esc(sh.legalName) + '">') +
      selectField('sh-category', 'Business type', BUSINESS_TYPES, sh.category, 'Helps us suggest the right setup. You can change it any time.', 'Choose one') +
      field('sh-owner', 'Owner’s name (optional)', '<input class="input" id="sh-owner" maxlength="60" value="' + esc(sh.ownerName) + '">') +
      field('sh-phone', isIN() ? 'Business mobile number (optional)' : 'Business phone, with country code (optional)', '<input class="input" id="sh-phone" type="tel" ' + phoneAttrs() + ' value="' + esc(sh.phone) + '">') +
      field('sh-email', 'Email address (optional)', '<input class="input" id="sh-email" type="email" maxlength="80" autocapitalize="off" value="' + esc(sh.email) + '">') +
      field('sh-google', 'Google Maps or Business link (optional)' + tip('Open your shop on Google Maps, tap Share, copy the link and paste it here. Paid bills print a QR that opens it.'), '<input class="input" id="sh-google" type="url" inputmode="url" maxlength="300" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(sh.googleUrl || '') + '" placeholder="https://maps.app.goo.gl/…">', 'Customers who scan a paid bill can find you on Google.') +
      sectionHead('Address') +
      field('sh-address', 'Full address', '<textarea class="input" id="sh-address" maxlength="200" rows="2">' + esc(sh.address) + '</textarea>') +
      '<div class="row2">' + field('sh-city', 'City', '<input class="input" id="sh-city" maxlength="40" value="' + esc(sh.city) + '">') +
      (isIN() ? selectField('sh-state', 'State', INDIAN_STATES, sh.state, '', 'Choose state') : field('sh-state', ctry().region + ' (optional)', '<input class="input" id="sh-state" maxlength="40" value="' + esc(sh.state) + '">')) + '</div>' +
      (isIN() ? field('sh-pin', 'PIN code (optional)', '<input class="input" id="sh-pin" inputmode="numeric" maxlength="6" value="' + esc(sh.pin) + '">', '6 digits.')
        : field('sh-pin', ctry().post + ' (optional)', '<input class="input" id="sh-pin" maxlength="12" value="' + esc(sh.pin) + '">')) +
      sectionHead('Tax and registration') +
      (isIN() ? (
      field('sh-gstin', 'GSTIN' + tip('Your 15-character GST number. It prints on every bill and goes in the GST report.'), '<input class="input" id="sh-gstin" maxlength="15" autocapitalize="characters" spellcheck="false" value="' + esc(sh.gstin) + '">', 'Only if you are registered for GST. Like 29ABCDE1234F1Z5.') +
      field('sh-pan', 'PAN (optional)', '<input class="input" id="sh-pan" maxlength="10" autocapitalize="characters" spellcheck="false" value="' + esc(sh.pan) + '">', 'Needed only for some registrations. Like ABCDE1234F.') +
      field('sh-fssai', 'FSSAI licence number' + tip('Food safety licence number. The law asks food businesses to print it on bills.'), '<input class="input" id="sh-fssai" inputmode="numeric" maxlength="14" value="' + esc(sh.fssai) + '">', 'Food businesses must print it on bills. 14 digits.')
      ) : field('sh-gstin', ctry().taxId + ' (optional)', '<input class="input" id="sh-gstin" maxlength="20" autocapitalize="characters" spellcheck="false" value="' + esc(sh.gstin) + '">', 'Printed on every receipt.')) +
      field('sh-regnum', 'Other registration number (optional)', '<input class="input" id="sh-regnum" maxlength="40" value="' + esc(sh.regNumber) + '">', 'For example a Shop and Establishment or MSME number.') +
      sectionHead('Opening hours') +
      '<div class="hrs">' + hours + '</div><span class="err" id="hrs-err" role="alert"></span>' +
      sectionHead('Bill and tax settings') +
      (isIN() ? '<div class="field"><span class="flabel" id="regime-label">GST type</span><div class="seg" role="group" aria-labelledby="regime-label">' +
      '<button type="button" data-act="formRegime" data-arg="regular" aria-pressed="' + (regime === 'regular') + '">Regular GST</button><button type="button" data-act="formRegime" data-arg="composition" aria-pressed="' + (regime === 'composition') + '">Composition</button></div>' +
      '<span class="hint">' + (regime === 'regular' ? 'Most restaurants: 5% (CGST + SGST).' : 'No GST is added. Bills say “Bill of supply”, as the law requires.') + '</span></div>' : taxRatesEditor()) +
      '<label class="switchrow"><span class="grow"><span class="t1">Menu prices already include ' + taxWord() + '</span><span class="t2">Off: ' + taxWord() + ' is added on top of the menu price.</span></span><input type="checkbox" class="switch" id="sh-incl"' + (t.pricesIncludeTax ? ' checked' : '') + '></label>' +
      '<label class="switchrow"><span class="grow"><span class="t1">Round the total to the nearest ' + CURSYM() + '1</span><span class="t2">Adds a round-off line.</span></span><input type="checkbox" class="switch" id="sh-round"' + (t.roundToRupee ? ' checked' : '') + '></label>' +
      '<div class="row2">' + field('sh-sc', 'Service charge %', '<input class="input" id="sh-sc" inputmode="decimal" maxlength="5" value="' + (t.serviceChargeBp ? t.serviceChargeBp / 100 : '') + '" placeholder="Off">', 'Must be optional by law.') +
      field('sh-limit', 'Cashier discount limit %', '<input class="input" id="sh-limit" inputmode="decimal" maxlength="5" value="' + t.cashierDiscountLimitBp / 100 + '">', 'More than this needs the manager PIN.') + '</div>' +
      '<div class="row2">' + field('sh-lg', 'Convenience fee %', '<input class="input" id="sh-lg" inputmode="decimal" maxlength="4" value="' + (t.largeBillBp ? t.largeBillBp / 100 : '') + '" placeholder="Off">', 'Of the total with GST. Empty = off.') +
      field('sh-lgabove', 'When the bill total (with ' + taxWord() + ') is more than ' + CURSYM(), '<input class="input" id="sh-lgabove" inputmode="decimal" maxlength="9" value="' + E.paiseToDecimal(t.largeBillAbovePaise || 200000).replace(/\.00$/, '') + '">', 'Mention it on your menu.') + '</div>' +
      field('sh-footer', 'Last line on the bill', '<input class="input" id="sh-footer" maxlength="80" value="' + esc(s.print.footer) + '">') +
      // Paper size moved to Settings → Bill design (owner 21 Dec 2026), with everything else about how the bill looks.
      '<button type="button" class="btn btn-outline block" data-act="billDesign">Bill design: paper size, what prints, your own layout</button>' +
      '<p class="hint" style="margin:0">' + (isIN() ? 'Currency: Indian rupee (₹). This is fixed for now.' : 'Country: ' + esc(ctry().name) + '. Currency: ' + esc(E.currency().code) + ' (' + esc(CURSYM()) + '). Time zone: ' + esc(TZ.replace(/_/g, ' ')) + '. These are set when the business is created.') + '</p>' +
      '<button class="btn btn-primary block" type="submit">Save changes</button></form></div>';
  };

  SCREENS.upi = function () {
    setTop('surface');
    var p = S.settings.pay, pm = p.methods, name = p.payeeName || S.settings.shop.name;
    var sw = function (id, label, sub, on, extra) {
      return '<label class="switchrow"><span class="grow"><span class="t1">' + label + '</span><span class="t2">' + sub + '</span></span><input type="checkbox" class="switch" id="' + id + '"' + (on ? ' checked' : '') + '></label>' + (extra || '');
    };
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Payment methods</h1></div>' +
      '<form class="content form" data-submit="upi" novalidate>' +
      sectionHead('UPI') +
      field('upi-id', 'UPI ID' + tip('The address customers pay to, like yourshop@okaxis. Your UPI app shows it under your profile.'), '<input class="input" id="upi-id" maxlength="80" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(p.upiId) + '" placeholder="yourshop@okaxis">', 'Find it in your UPI app, under your profile.') +
      field('upi-name', 'Name customers see', '<input class="input" id="upi-name" maxlength="40" value="' + esc(name) + '">') +
      (p.upiId
        ? '<div class="card" style="align-items:center;text-align:center"><span class="t1">Your UPI QR code</span><div class="qrbox">' + qrSvg(E.upiLink({ vpa: p.upiId, name: name }), 200) + '</div><span class="t2">Scan it with your own phone once to check the name is right.</span></div>'
        : '<div class="card"><span class="t1">No UPI ID yet</span><span class="t2">Add your UPI ID above to show a QR code. Until then, customers can’t pay you by UPI.</span></div>') +
      // On the printed bill (owner 18 Dec 2026): each QR has its own on/off switch.
      sectionHead('QR codes on the printed bill') +
      '<div class="card">' +
      (isIN() ? sw('upi-payqr', 'UPI pay QR on unpaid bills', 'For the exact amount still owed. Needs your UPI ID above.', payQrOn()) : '') +
      sw('upi-shopqr', 'Shop QR on paid bills', 'Opens your shop name, call, WhatsApp and Google link. Set these in Business profile.', shopQrOn()) +
      (isIN() ? sw('upi-tips', 'Tip QR for staff', 'A UPI QR with no amount. Customers tip only if they want, straight to the staff.', tipsOn()) : '') +
      '</div>' +
      (isIN() ? field('upi-tipid', 'Team tip UPI ID (optional)', '<input class="input" id="upi-tipid" maxlength="80" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(p.tipUpi || '') + '" placeholder="teamtips@okaxis">',
        'Used when no person is chosen on the bill. Each person’s own tip UPI ID is set in Staff, on their page.') : '') +
      sectionHead('Methods you accept') +
      '<div class="card">' +
      '<div class="switchrow"><span class="grow"><span class="t1">Cash</span><span class="t2">Always accepted</span></span><input type="checkbox" class="switch" checked disabled aria-label="Cash, always on"></div>' +
      sw('pm-upi', 'UPI', 'Shows the QR code on the bill. Needs a UPI ID.', pm.upi) +
      sw('pm-card', 'Card', 'Card machine or card reader payments.', pm.card) +
      sw('pm-bank', 'Bank transfer', 'Customers pay straight to your bank account.', pm.bank,
        field('pm-bank-note', 'Bank details to show customers (optional)', '<textarea class="input" id="pm-bank-note" maxlength="200" rows="2">' + esc(p.bankNote) + '</textarea>', 'Account name, bank and IFSC only. Never enter passwords, PINs or full card numbers.')) +
      sw('pm-other', 'Other method', 'For example a wallet or a cheque.', pm.other,
        field('pm-other-name', 'Name of the other method', '<input class="input" id="pm-other-name" maxlength="40" value="' + esc(p.otherName) + '">', '')) +
      '</div>' +
      sectionHead('Online payments') +
      '<div class="card"><span class="t1">Not connected</span><span class="t2">Customers can’t pay you online yet. A payment is recorded only when you collect it. A scanned QR code is not a payment until you record it.</span></div>' +
      sectionHead('Scan and tap payments') +
      '<p class="hint" style="margin:0">' + esc(((SCAN_PAY[ccode()] || SCAN_PAY.ZZ).map(function (x) { return x[1]; })).join(', ')) + '. Tick the ones you want; we help you set them up.' + (((S.settings.requests || {}).pay || {}).at ? ' Last asked ' + esc(fmtDate(S.settings.requests.pay.at)) + '.' : '') + '</p>' +
      '<button class="btn btn-outline block" type="button" data-act="kiroAsk" data-arg="pay">' + ic('send', 20, 2) + '<span>Ask KIRO to set up scan and tap payments</span></button>' +
      '<button class="btn btn-primary block" type="submit">Save changes</button></form></div>';
  };

  // ----- Counters: one per billing device, as many as the plan has users (Solo 1, Team 3, Business 5) -----
  // Each counter has its own bill series (A1, A2 ...), so two devices never make the same bill number, even offline.
  // The list is kept with the shop; each phone or iPad picks which counter it is.
  function shopCounters() {
    var st = S.settings, d = st.device;
    if (!Array.isArray(st.counterList) || !st.counterList.length) st.counterList = [{ id: uid(), name: d.name, series: d.series }];
    if (!st.counterList.some(function (c) { return c.series === d.series; })) st.counterList.push({ id: uid(), name: d.name, series: d.series });
    return st.counterList;
  }
  function nextSeries(list) {
    for (var i = 1; i < 100; i++) { var sx = 'A' + i; if (!list.some(function (c) { return c.series === sx; })) return sx; }
    return 'Z9';
  }
  SCREENS.counter = function () {
    setTop('surface');
    var d = S.settings.device, list = shopCounters(), pl = effPlan(), max = pl.users;
    var fy = E.financialYear(new Date(), TZ);
    var next = (S.counters.invoice[d.series + '|' + fy.short] || 0) + 1;
    var rows = list.map(function (c, i) {
      var mine = c.series === d.series, n = (S.counters.invoice[c.series + '|' + fy.short] || 0);
      return '<div class="li ctr-row' + (mine ? ' on' : '') + '"><span class="ctr-ic' + (mine ? ' on' : '') + '" aria-hidden="true">' + (i + 1) + '</span>' +
        '<span class="grow"><span class="t1">' + esc(c.name) + (mine ? ' <span class="plan-cur">This device</span>' : '') + '</span><span class="t2">Series ' + esc(c.series) + (mine ? ' · next bill ' + esc(E.invoiceNumber(c.series, fy.short, next)) : '') + '</span></span>' +
        '<button class="link" data-act="counterEdit" data-arg="' + c.id + '" aria-label="Edit ' + esc(c.name) + '">Edit</button>' +
        (mine ? '' : '<button class="btn btn-soft ctr-use" data-act="counterUse" data-arg="' + c.id + '">Use here</button>') + '</div>';
    }).join('');
    var full = list.length >= max;
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Counters</h1></div>' +
      '<div class="content ctr-content">' +
      '<div class="card ctr-wide"><span class="t2">This device bills as</span><span class="t1" style="font-size:22px">' + esc(d.name) + ' · series ' + esc(d.series) + '</span>' +
        '<span class="t2">Next bill number</span><span class="t1" style="font-size:22px" id="next-bill">' + esc(E.invoiceNumber(d.series, fy.short, next)) + '</span>' +
        '<span class="t2">Numbers restart every 1 April, as GST requires.</span></div>' +
      '<div class="ctr-wide" style="display:flex;flex-direction:column;gap:10px"><div class="ctr-head"><h2 class="h2" style="margin:0">Your counters</h2><span class="t2">' + (max >= 999 ? plural(list.length, 'counter', 'counters') + ' on ' + pl.name + (trialInfo().on ? ' (trial)' : '') : list.length + ' of ' + max + ' on ' + pl.name) + '</span></div>' +
        '<div class="panel">' + rows + '</div>' +
        (full
          ? '<p class="hint" style="margin:0">Your ' + pl.name + ' plan has ' + max + ' counter' + (max === 1 ? '' : 's') + ', one per user.' + (max < 5 && can('settings') ? ' <button class="link" data-act="goto" data-arg="plan">See plans</button>' : '') + '</p>'
          : '<button class="btn btn-primary block" data-act="counterAdd">' + ic('plus', 20, 2.2) + 'Add a counter</button>') + '</div>' +
      '<p class="hint ctr-wide" style="margin:0">One counter per device. Tap “Use here” on each.</p>' +
      '</div></div>';
  };
  SCREENS.pinSetup = function () {
    setTop('surface');
    var has = !!S.settings.pin.hash;
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Manager PIN</h1></div>' +
      '<form class="content form" data-submit="pinSetup" novalidate>' +
      '<p class="t2" style="margin:0">The PIN is asked before voiding a bill, giving a big discount, or cancelling food already sent to the kitchen.</p>' +
      (has ? field('pin-old', 'Current PIN', '<input class="input" id="pin-old" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') : '') +
      field('pin-new', has ? 'New PIN' : 'PIN (4 to 6 digits)', '<input class="input" id="pin-new" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
      field('pin-new2', 'Type it again', '<input class="input" id="pin-new2" type="password" inputmode="numeric" maxlength="6" autocomplete="off">') +
      '<button class="btn btn-primary block" type="submit">Save PIN</button>' +
      '<p class="hint" style="margin:0">Separate logins for each staff member come in the staff and security stage.</p></form></div>';
  };

  SCREENS.restore = function () {
    setTop('surface');
    var r = UI.restorePreview;
    var preview = '';
    if (r && r.ok) {
      preview = '<div class="card"><span class="t1">This backup contains</span>' +
        '<div class="sumrow"><span>Shop</span><span>' + esc(r.shop) + '</span></div>' +
        '<div class="sumrow"><span>Bills</span><span>' + r.bills + '</span></div>' +
        '<div class="sumrow"><span>Dishes</span><span>' + r.items + '</span></div>' +
        '<div class="sumrow"><span>Backup made</span><span>' + esc(r.when) + '</span></div>' +
        '<p class="err" style="margin:0">Restoring replaces everything on this device with this backup.</p>' +
        '<button class="btn btn-danger block" data-act="restoreConfirm">Replace with this backup</button></div>';
    } else if (r && !r.ok) {
      preview = '<p class="err" role="alert">' + esc(r.error) + '</p>';
    }
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Restore from a backup</h1></div>' +
      '<div class="content form">' +
      '<p class="t2" style="margin:0">Pick a kiro-backup file. It replaces everything here, so back up first.</p>' +
      '<label class="btn btn-outline block" for="restore-file" style="cursor:pointer">' + ic('download', 20) + 'Choose backup file</label>' +
      '<input type="file" id="restore-file" accept="application/json,.json" style="position:absolute;width:1px;height:1px;opacity:0" aria-label="Backup file">' +
      preview + '</div></div>';
  };

  // Checks a backup file before anything is changed. Anything unexpected is refused.
  function readBackup(text) {
    var doc;
    try { doc = JSON.parse(text); } catch (e) { return { ok: false, error: 'This file is not a valid backup. Choose a KIRO backup file.' }; }
    if (!doc || doc.app !== 'kiro-pos' || !doc.data || typeof doc.data !== 'object') return { ok: false, error: 'This is not a KIRO backup file.' };
    var d = doc.data;
    if (!d.settings || typeof d.settings !== 'object' || !d.settings.shop || typeof d.settings.shop.name !== 'string') return { ok: false, error: 'The backup has no shop details, so it cannot be restored.' };
    if (!Array.isArray(d.orders) || !Array.isArray(d.items || [])) return { ok: false, error: 'The backup’s bills or menu are damaged, so nothing was changed.' };
    var split = validOrders(d.orders);
    if (split.bad.length) return { ok: false, error: split.bad.length + ' bill(s) in this backup are damaged. Nothing was changed.' };
    return { ok: true, data: d, shop: d.settings.shop.name, bills: split.good.length, items: (d.items || []).length, when: doc.exportedAt ? fmtDate(doc.exportedAt) + ', ' + fmtTime(doc.exportedAt) : 'unknown' };
  }

  // Activity log (owner request 7 Dec 2026): filter by kind, search, grouped by day, colour icon per kind, time on the right.
  var ACT_KINDS = [
    ['all', 'All', 'list'],
    ['cancel', 'Cancels', 'x'],
    ['money', 'Bills & money', 'receipt'],
    ['login', 'Sign-ins', 'lock'],
    ['menu', 'Menu & stock', 'menu'],
    ['settings', 'Settings', 'gear']
  ];
  function actKind(a) {
    var t = String(a.action || '');
    if (/cancel|void|reject|delet|remov|disconnect/i.test(t)) return 'cancel';
    if (/sign|pin|lock|owner account/i.test(t)) return 'login';
    if (/dish|menu|stock|price/i.test(t)) return 'menu';
    if (/attend|bill|discount|payment|credit|expense|salary|advance|ledger|cash|day |day$|shift|reprint|order|report/i.test(t)) return 'money';
    return 'settings';
  }
  function actDayLabel(k) {
    var t = todayKey();
    if (k === t) return 'Today';
    if (k === shiftDay(t, -1)) return 'Yesterday';
    return keyLabel(k, k.slice(0, 4) !== t.slice(0, 4));
  }
  SCREENS.activity = function () {
    setTop('surface');
    var kind = UI.actKind || 'all', q = (UI.actQ || '').trim().toLowerCase();
    var all = S.audit.slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    var counts = {}; all.forEach(function (a) { var k = actKind(a); counts[k] = (counts[k] || 0) + 1; });
    var list = all.filter(function (a) {
      if (kind !== 'all' && actKind(a) !== kind) return false;
      if (q && (String(a.action) + ' ' + String(a.detail) + ' ' + String(a.by || '') + ' ' + String(a.billNo || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var more = list.length > 300; list = list.slice(0, 300);
    var chips = '<div class="acl-chips" role="group" aria-label="Show">' + ACT_KINDS.map(function (k) {
      var n = k[0] === 'all' ? all.length : (counts[k[0]] || 0);
      return '<button type="button" class="acl-chip acl-' + k[0] + (kind === k[0] ? ' on' : '') + '" data-act="actKind" data-arg="' + k[0] + '" aria-pressed="' + (kind === k[0]) + '">' + k[1] + '<span class="acl-n">' + n + '</span></button>';
    }).join('') + '</div>';
    var search = '<label class="search acl-search">' + ic('search', 20, 1.9) + '<span class="sr">Search activity</span><input type="search" id="act-q" data-in="actQ" autocomplete="off" placeholder="Search: dish, bill number, person" value="' + esc(UI.actQ || '') + '"></label>';
    var body = '', day = null, open = false;
    list.forEach(function (a) {
      var k = dayKeyOf(a.at), kd = actKind(a), ki = ACT_KINDS.filter(function (x) { return x[0] === kd; })[0];
      if (k !== day) {
        if (open) body += '</div></section>';
        day = k; open = true;
        body += '<section class="acl-day"><h2 class="acl-dh">' + actDayLabel(k) + '</h2><div class="panel acl-list">';
      }
      var who = [a.by, a.device].filter(Boolean).map(esc).join(' · ');
      body += '<div class="acl-row"><span class="acl-ic acl-' + kd + '" aria-hidden="true">' + ic(ki[2], 18, 2.2) + '</span>' +
        '<span class="acl-main"><span class="acl-top"><span class="acl-t">' + esc(String(a.action).replace(/^Bill voided/, 'Bill cancelled')) + '</span><span class="acl-time">' + fmtTime(a.at) + '</span></span>' +
        (a.detail ? '<span class="acl-d">' + esc(a.detail) + '</span>' : '') +
        (who ? '<span class="acl-who">' + ic('user', 13, 2) + who + '</span>' : '') + '</span></div>';
    });
    if (open) body += '</div></section>';
    var empty = !all.length ? '<p class="empty">Nothing yet. Cancels, discounts, price changes, reprints and sign-ins show up here.</p>' :
      '<div class="acl-empty"><p class="empty">Nothing matches.</p><button type="button" class="btn btn-soft" data-act="actClear">Show everything</button></div>';
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Activity log</h1></div>' +
      '<div class="content acl-wrap">' + (all.length ? search + chips + '<p class="acl-sum"><b>' + plural(list.length + (more ? 0 : 0), 'entry', 'entries') + '</b>' + (more ? ' · newest 300 shown' : '') + '</p>' : '') +
      (list.length ? body : empty) + '</div></div>';
  };
