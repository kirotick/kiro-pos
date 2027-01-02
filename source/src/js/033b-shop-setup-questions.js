  // ---------- Shop setup questions (owner request 16 Dec 2026, redesigned 16 Dec 2026, 10 pm) ----------
  // After the owner's PIN, 7 simple questions as tap-cards, in the KIRO folk-art look (website stamps, reel palette):
  //  1 your shop   2 team logins (the important one)   3 menu (snap the card)   4 printers
  //  5 bills a day   6 payments   7 tax
  // Each step can be skipped. Answers are saved when a step is saved. Reopen from More → Business → Shop setup questions.
  // Drawings come from the website illustration set (html/21-art-sprite.html, ids art-*).
  var FOLK = { red: '#B81104', cream: '#FEF7E5', ink: '#2A1A12', indigo: '#2D2A78', magenta: '#C2236F', turmeric: '#E9A21A', teal: '#0E8F8A', vermilion: '#D8401E', leaf: '#2F8F45' };
  var OB_STEPS = [
    ['shop', 'Your shop', 'How customers order, and your tables.', 'biryani', FOLK.vermilion],
    ['team', 'Team logins', 'Everyone who bills or takes orders signs in with their own mobile number and password.', 'lock', FOLK.indigo],
    ['menu', 'Your menu', 'Snap your menu card. KIRO turns it into dishes and prices.', 'book', FOLK.teal],
    ['printers', 'Printers', 'Which printers do you have?', 'receipt', FOLK.magenta],
    ['goal', 'Bills a day', 'How busy is a normal day?', 'ticket', FOLK.turmeric],
    ['pay', 'Payments', 'How do customers pay you?', 'phone', FOLK.leaf],
    ['tax', 'Tax', 'So every bill shows the right tax.', 'chat', FOLK.red]
  ];
  var PRN_ROLE = {
    kitchen: ['Kitchen printer', 'KOT slips for the cooks', 'pot'],
    counter: ['Counter printer', 'Tokens, parcel slips and day reports', 'store'],
    cashier: ['Cashier printer', 'The customer’s bill', 'receipt']
  };
  var PRN_CONN = { device: 'This device’s printer', usb: 'USB cable', bluetooth: 'Bluetooth', wifi: 'Wi-Fi or LAN' };
  var SHOP_CARDS = [['Restaurant', 'biryani'], ['Café', 'coffee'], ['Bakery or sweet shop', 'cake'], ['Juice or tea shop', 'chai'], ['Quick service or food court', 'dosa'], ['Cloud kitchen', 'delivery'], ['Bar or pub', 'bar'], ['Other', 'basket']];
  var ROLE_CARDS = [['manager', 'Manager', 'briefcase'], ['cashier', 'Cashier', 'cash'], ['waiter', 'Captain', 'utensils'], ['kitchen', 'Kitchen', 'pot']];
  var PRN_SETS = [
    ['none', 'No printer', 'Share bills on WhatsApp', []],
    ['one', 'One printer', 'It prints everything', [['cashier', 'Counter']]],
    ['two', 'Kitchen + bill', 'KOTs in the kitchen, bills at the counter', [['kitchen', 'Kitchen'], ['cashier', 'Cashier desk']]],
    ['three', 'Kitchen + counter + bill', 'Busy places with a token counter', [['kitchen', 'Kitchen'], ['counter', 'Counter'], ['cashier', 'Cashier desk']]]
  ];
  var GOAL_CARDS = [[50, 'Quiet', 'Up to 50 bills', 'chai'], [100, 'Steady', '50 to 150 bills', 'dosa'], [250, 'Busy', '150 to 400 bills', 'biryani'], [500, 'Rush', '400 and more', 'fries']];

  function obState() {
    var s = S.settings;
    if (!s.onboard) s.onboard = { step: 0, done: {}, finished: false };
    return s.onboard;
  }
  function printers() { return (S.settings && Array.isArray(S.settings.printers)) ? S.settings.printers : []; }
  function printerById(id) { return printers().filter(function (p) { return p.id === id; })[0] || null; }
  // Which printer a print job goes to. kind: 'bill' | 'kot' | 'report'. sid: kitchen station for KOTs.
  // With no printers listed, everything prints as before (the paper width from Shop details).
  function printerFor(kind, sid) {
    var l = printers().filter(function (p) { return p.on !== false; });
    if (!l.length) return null;
    var of = function (r) { return l.filter(function (p) { return p.role === r; }); };
    if (kind === 'kot') {
      var k = of('kitchen');
      var m = sid ? k.filter(function (p) { return p.stationId === sid; })[0] : null;
      return m || k.filter(function (p) { return !p.stationId; })[0] || k[0] || of('counter')[0] || l[0];
    }
    if (kind === 'bill') return of('cashier')[0] || of('counter')[0] || l[0];
    return of('counter')[0] || of('cashier')[0] || l[0];
  }
  function printerLabel(p) { return p ? p.name + (p.area ? ' (' + p.area + ')' : '') : ''; }
  function billsGoal() { var g = S.settings && S.settings.goals; return g && g.billsPerDay > 0 ? g.billsPerDay : 0; }
  function art(id, cls) { return '<svg class="' + (cls || 'ob-art') + '" viewBox="0 0 200 200" aria-hidden="true" focusable="false"><use href="#art-' + id + '"/></svg>'; }

  // ----- menu text reader -----
  // Turns lines like "Masala Dosa ....... ₹120", "Chicken Biryani - 350/-", "Tea 20" into dishes.
  // A line with no price is a section name. "Half 150 Full 280" and "150/280" become two sizes.
  // "Chicken 65 180" stays one dish at 180. Pure function, tested on its own.
  var SIZE_WORDS = /^(half|full|small|medium|large|regular|single|double|quarter|plate|family)$/i;
  var NONVEG = /chicken|mutton|fish|prawn|egg|beef|pork|lamb|keema|meat|tuna|salmon|bacon|\bham\b|crab|squid|kebab/i;
  function titleCase(t) { return t.toLowerCase().replace(/(^|[\s(\-\/])([a-zà-ÿ])/g, function (m, a, c) { return a + c.toUpperCase(); }); }
  function parseMenuText(text) {
    var out = [], cat = '';
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/\t/g, ' ').replace(/[.…_·•]{2,}/g, ' ').replace(/₹\s*/g, ' ').replace(/(^|\s)(rs|inr)\.?(?=\s|\d|$)/ig, '$1').replace(/\/-/g, ' ').replace(/\s+/g, ' ').trim();
      if (!line) return;
      line = line.replace(/(\d)\s*[\/|]\s*(?=\d)/g, '$1 / ');
      var tok = line.split(' '), prices = [], sizes = [], i = tok.length - 1, sizeMode = false, joined = false;
      var isNum = function (t) { return /^\d{1,6}([.,]\d{1,2})?$/.test(t); };
      while (i >= 0) {
        var t = tok[i];
        if (t === '/' && prices.length) { joined = true; i--; continue; }
        t = t.replace(/^[\-–—:|]+|[\-–—:|]+$/g, '');
        if (!t) { i--; continue; }
        if (isNum(t)) {
          if (prices.length && !sizeMode && !joined) break;
          if (sizeMode && !(i > 0 && SIZE_WORDS.test(tok[i - 1]))) break;
          prices.unshift(t); joined = false; i--; continue;
        }
        if (SIZE_WORDS.test(t) && prices.length > sizes.length) { sizes.unshift(titleCase(t)); sizeMode = true; i--; continue; }
        break;
      }
      var name = tok.slice(0, i + 1).join(' ').replace(/[\s\-–—:|*]+$/, '').replace(/^(\d{1,3}[.)]\s+|[\s\-–—:|*•]+)/, '').trim();
      if (!prices.length) {
        var head = line.replace(/[:\-–—*•]+$/, '').trim();
        if (head && head.length <= 40 && /[A-Za-zऀ-ൿ]/.test(head)) cat = titleCase(head);
        return;
      }
      if (!name || !/[A-Za-zऀ-ൿ]/.test(name)) return;
      var paise = prices.map(function (x) { return E.parseRupees(x.replace(',', '.')); }).filter(function (x) { return x != null && x > 0; });
      if (!paise.length) return;
      var szs = [];
      if (paise.length > 1) {
        var labels = sizes.length === paise.length ? sizes : (paise.length === 2 ? ['Half', 'Full'] : ['Small', 'Medium', 'Large']);
        szs = paise.map(function (x, k) { return { name: labels[k] || ('Size ' + (k + 1)), pricePaise: x }; });
      }
      var nm = titleCase(name).slice(0, 60);
      out.push({ name: nm, pricePaise: paise[0], section: cat || 'Menu', sizes: szs, veg: !NONVEG.test(nm) });
    });
    return out;
  }

  // ----- the draft: what the person picked on this step, before Next saves it -----
  function obDraft() {
    if (!UI.obDraft) UI.obDraft = {};
    var d = UI.obDraft, s = S.settings, key = OB_STEPS[obState().step][0];
    if (d._for === key) return d;
    d._for = key;
    if (key === 'shop') { var sv = s.service || { dineIn: true, takeaway: true, delivery: false }; d.type = s.shop.category || 'Restaurant'; d.dine = sv.dineIn !== false; d.take = sv.takeaway !== false; d.deliv = !!sv.delivery; d.tables = S.tables.length || 8; }
    if (key === 'team') { d.people = []; d.role = 'cashier'; d.shift = ''; }
    if (key === 'printers') { var l = printers(); d.set = !l.length ? (s.printersAsked ? 'none' : 'two') : l.length === 1 ? 'one' : l.some(function (p) { return p.role === 'counter'; }) ? 'three' : 'two'; d.conn = (l[0] && l[0].conn) || 'device'; d.width = (l[0] && l[0].width) || 80; }
    if (key === 'goal') { var g = billsGoal(); d.goal = g || 0; }
    if (key === 'pay') { var m = s.pay.methods || {}; d.cash = true; d.upi = m.upi !== false && (!!s.pay.upiId || !!m.upi); d.card = !!m.card; }
    if (key === 'tax') { d.regime = s.tax.regime || 'regular'; d.incl = !!s.tax.pricesIncludeTax; }
    return d;
  }

  // ----- screen -----
  SCREENS.onboard = function () {
    setTop('surface');
    var ob = obState(), i = Math.max(0, Math.min(OB_STEPS.length - 1, ob.step || 0)), st = OB_STEPS[i];
    var dots = OB_STEPS.map(function (x, k) {
      return '<span class="ob-pip' + (k < i ? ' done' : k === i ? ' now' : '') + '" style="--pc:' + x[4] + '" title="' + esc(x[1]) + '">' + (k < i ? ic('check', 12, 3.4) : String(k + 1)) + '</span>';
    }).join('');
    obDraft();
    return '<div class="screen ob-screen" style="--sc:' + st[4] + '">' +
      '<header class="ob-head"><span class="ob-brand">' + kiroMark('ob-logo') + '</span><div class="ob-pips" aria-label="Step ' + (i + 1) + ' of ' + OB_STEPS.length + '">' + dots + '</div>' +
      '<button type="button" class="ob-later" data-act="obFinish">Finish later</button></header>' +
      '<section class="ob-hero"><div class="ob-stamp" aria-hidden="true">' + art(st[3], 'ob-stamp-art') + '</div>' +
      '<div class="ob-hero-t"><span class="ob-kicker">Step ' + (i + 1) + ' of ' + OB_STEPS.length + '</span><h1 class="ob-title" tabindex="-1">' + esc(st[1]) + '</h1><p class="ob-why">' + esc(st[2]) + '</p></div></section>' +
      '<form class="ob-form" data-submit="obSave" novalidate><div class="ob-body">' + OB_BODY[st[0]]() + '</div>' +
      '<p class="ob-err" id="ob-err" role="alert"></p>' +
      '<div class="ob-bar">' + (i > 0 ? '<button type="button" class="ob-round" data-act="obBack" aria-label="Back">' + ic('back', 22, 2.4) + '</button>' : '') +
      '<button type="button" class="ob-skip" data-act="obSkip">Skip</button>' +
      '<button type="submit" class="ob-next">' + (i === OB_STEPS.length - 1 ? 'Finish' : 'Next') + '<span class="ob-next-ic">' + ic('chevron', 20, 2.6) + '</span></button></div>' +
      '</form></div>';
  };
  // A tap-card. kind: radio or checkbox; name groups radios.
  function tcard(kind, name, val, on, title, sub, pic, extra) {
    return '<label class="ob-card' + (on ? ' on' : '') + (extra || '') + '"><input type="' + kind + '" name="' + name + '" value="' + esc(String(val)) + '"' + (on ? ' checked' : '') + ' data-ch="obPick">' +
      '<span class="ob-card-pic">' + pic + '</span><span class="ob-card-t"><b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</span>' +
      '<span class="ob-tick" aria-hidden="true">' + ic('check', 14, 3.4) + '</span></label>';
  }
  function icPic(name) { return '<span class="ob-icpic">' + ic(name, 26, 2) + '</span>'; }
  var OB_BODY = {
    shop: function () {
      var d = obDraft();
      // 21 Dec 2026, owner: "What do you run?" removed from setup. The shop type chosen at sign-up is kept as it is.
      return '<h2 class="ob-q">How do customers order?</h2><div class="ob-grid ob-grid-3">' +
        tcard('checkbox', 'ob-dine', '1', d.dine, 'They eat here', 'Tables and KOT', icPic('dinein')) +
        tcard('checkbox', 'ob-take', '1', d.take, 'Takeaway', 'Tokens and parcels', icPic('takeaway')) +
        tcard('checkbox', 'ob-deliv', '1', d.deliv, 'Delivery', 'Own or delivery apps', icPic('scooter')) + '</div>' +
        (d.dine ? '<div class="ob-step"><span class="ob-step-l"><b>How many tables?</b><span>T1, T2… in a Hall. Rename later.</span></span>' +
          '<span class="ob-stepper"><button type="button" data-act="obTables" data-arg="-1" aria-label="One table less">' + ic('minus', 20, 2.6) + '</button><output id="ob-tables" aria-live="polite">' + d.tables + '</output><button type="button" data-act="obTables" data-arg="1" aria-label="One table more">' + ic('plus', 20, 2.6) + '</button></span></div>' : '');
    },
    team: function () {
      var d = obDraft(), team = (S.staff || []).filter(function (x) { return x.role !== 'member'; });
      var col = [FOLK.indigo, FOLK.teal, FOLK.magenta, FOLK.vermilion, FOLK.leaf, FOLK.turmeric];
      var chip = function (name, role, k, mine) {
        return '<li class="ob-person"><span class="ob-av" style="background:' + col[k % col.length] + '">' + esc(name.trim().charAt(0).toUpperCase()) + '</span><span class="ob-person-t"><b>' + esc(name) + '</b><span>' + esc(ROLE_LABEL[role] || role) + (mine ? ' · signs in with mobile and password' : ' · already added') + '</span></span>' +
          (mine ? '<button type="button" class="ob-x" data-act="obDelPerson" data-arg="' + mine + '" aria-label="Remove ' + esc(name) + '">' + ic('x', 18, 2.4) + '</button>' : '') + '</li>';
      };
      var list = team.map(function (x, k) { return chip(x.name, x.role, k); }).concat(d.people.map(function (p, k) { return chip(p.name, p.role, team.length + k, String(k + 1)); }));
      var sl = shiftList();
      return '<ul class="ob-people">' + list.join('') + '</ul>' +
        '<div class="ob-add"><h2 class="ob-q">Add a login</h2>' +
        '<div class="ob-grid ob-grid-4 ob-roles">' + ROLE_CARDS.map(function (r) { return tcard('radio', 'ob-role', r[0], d.role === r[0], r[1], '', icPic(r[2]), ' ob-mini'); }).join('') + '</div>' +
        '<div class="ob-pair">' + field('ob-pname', 'Name', '<input class="input" id="ob-pname" maxlength="40" autocomplete="off" placeholder="For example Anita">') +
        field('ob-pmobile', 'Mobile number', mobileInput('ob-pmobile', '')) + '</div>' +
        '<div class="ob-pair">' + field('ob-ppw', 'Password', pwInput('ob-ppw', 'new-password'), '8 or more letters and numbers') +
        field('ob-ppin', 'Quick PIN (optional)', '<input class="input ob-pin" id="ob-ppin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="••••">', 'Unlocks the screen fast') + '</div>' +
        '<div class="ob-chips" role="group" aria-label="Shift">' + [['', 'Any time']].concat(sl.map(function (x) { return [x.id, x.name]; })).map(function (x) { return '<button type="button" class="ob-chip" data-act="obShift" data-arg="' + x[0] + '" aria-pressed="' + (d.shift === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>' +
        '<button type="button" class="ob-addbtn" data-act="obAddPerson">' + ic('userplus', 20, 2.2) + 'Add this login</button></div>' +
        '<p class="ob-hint">Helpers who don’t bill can be added later in More → Staff.</p>';
    },
    menu: function () {
      var d = obDraft(), photos = UI.obPhotos || [], n = S.items.filter(function (i) { return i.active; }).length;
      var parsed = d.menuText ? parseMenuText(d.menuText) : [];
      return (n ? '<p class="ob-note">' + ic('check', 16, 3) + 'Your menu has ' + plural(n, 'dish', 'dishes') + '. New dishes are added to it.</p>' : '') +
        '<label class="ob-snap"><input type="file" accept="image/*" capture="environment" multiple id="ob-photo" data-ch="obPhoto" hidden>' +
        '<span class="ob-snap-art">' + art('book') + '</span><span class="ob-snap-t"><b>Snap your menu card</b><span>Camera or photos. Several pages are fine.</span></span><span class="ob-snap-go">' + ic('image', 22, 2.2) + '</span></label>' +
        (photos.length ? '<div class="ob-photos">' + photos.map(function (u, k) { return '<a class="ob-ph" href="' + u + '" target="_blank" rel="noopener"><img src="' + u + '" alt="Menu photo ' + (k + 1) + '"></a>'; }).join('') + '</div>' : '') +
        '<details class="ob-paste"' + (d.menuText || photos.length ? ' open' : '') + '><summary><span><b>Paste the words from the photo</b><span>iPhone: hold the text in the photo, Select all, Copy. Android: Google Lens, Text, Copy.</span></span>' + ic('down', 18, 2.4) + '</summary>' +
        '<textarea class="input ob-ta" id="ob-menutext" rows="7" data-in="obMenuText" aria-label="Menu text" placeholder="BIRYANI&#10;Chicken Dum Biryani 350&#10;Veg Biryani 250&#10;DRINKS&#10;Masala Chai 30">' + esc(d.menuText || '') + '</textarea></details>' +
        '<div id="ob-preview">' + menuPreview(parsed) + '</div>';
    },
    printers: function () {
      var d = obDraft();
      var pics = { none: 'chat', one: 'receipt', two: 'ticket', three: 'basket' };
      return '<div class="ob-grid ob-grid-2">' + PRN_SETS.map(function (p) { return tcard('radio', 'ob-pset', p[0], d.set === p[0], p[1], p[2], art(pics[p[0]])); }).join('') + '</div>' +
        (d.set !== 'none' ? '<h2 class="ob-q">How are they connected?</h2><div class="ob-chips" role="group" aria-label="Connection">' +
          Object.keys(PRN_CONN).map(function (c) { return '<button type="button" class="ob-chip" data-act="obConn" data-arg="' + c + '" aria-pressed="' + (d.conn === c) + '">' + esc(PRN_CONN[c]) + '</button>'; }).join('') + '</div>' +
          '<h2 class="ob-q">Paper width</h2><div class="ob-chips" role="group" aria-label="Paper width">' + [80, 58].map(function (w) { return '<button type="button" class="ob-chip" data-act="obWidth" data-arg="' + w + '" aria-pressed="' + (d.width === w) + '">' + w + ' mm' + (w === 80 ? ' (most common)' : '') + '</button>'; }).join('') + '</div>' +
          '<p class="ob-hint">Names, places and which kitchen each printer serves: More → Printers.</p>' : '');
    },
    goal: function () {
      var d = obDraft();
      return '<div class="ob-grid ob-grid-2">' + GOAL_CARDS.map(function (g) { return tcard('radio', 'ob-goalc', g[0], d.goal === g[0], g[1], g[2], art(g[3])); }).join('') + '</div>' +
        '<details class="ob-paste"' + (d.goal && !GOAL_CARDS.some(function (g) { return g[0] === d.goal; }) ? ' open' : '') + '><summary><span><b>Type an exact number</b><span>Home shows how close you are each day.</span></span>' + ic('down', 18, 2.4) + '</summary>' +
        '<input class="input" id="ob-goal" inputmode="numeric" maxlength="5" aria-label="Bills a day" value="' + (d.goal && !GOAL_CARDS.some(function (g) { return g[0] === d.goal; }) ? d.goal : '') + '" placeholder="For example 120"></details>';
    },
    pay: function () {
      var d = obDraft(), p = S.settings.pay;
      var upiPic = '<span class="ob-icpic ob-upi">' + ic('qr', 26, 2) + '</span>';
      return '<div class="ob-grid ob-grid-3">' +
        tcard('checkbox', 'ob-pcash', '1', true, 'Cash', 'Always on', icPic('cash'), ' locked') +
        tcard('checkbox', 'ob-pupi', '1', d.upi, isIN() ? 'UPI QR' : 'QR / online', isIN() ? 'Exact amount on the bill' : 'Customers scan and pay', upiPic) +
        tcard('checkbox', 'ob-pcard', '1', d.card, 'Card machine', 'Any bank’s machine', icPic('card')) + '</div>' +
        (isIN() ? '<div class="ob-apps" aria-label="Works with"><span>Works with every UPI app</span><b>PhonePe</b><b>Google Pay</b><b>Paytm</b><b>BHIM</b><b>Any bank app</b></div>' : '') +
        (isIN() && d.upi ? field('ob-upiid', 'Your UPI ID', '<input class="input" id="ob-upiid" maxlength="80" inputmode="email" autocapitalize="off" autocorrect="off" spellcheck="false" value="' + esc(p.upiId || '') + '" placeholder="yourshop@okaxis">', 'In your UPI app, under your profile. Money goes straight to your bank.') : '') +
        '<p class="ob-hint">Online payment links (Razorpay) are set up later in More → Online payments.</p>';
    },
    tax: function () {
      var d = obDraft(), sh = S.settings.shop;
      if (isIN()) return '<h2 class="ob-q">Your GST type</h2><div class="ob-grid ob-grid-2">' +
        tcard('radio', 'ob-regime', 'regular', d.regime === 'regular', 'Regular GST', 'CGST + SGST on bills. Most restaurants.', icPic('percent')) +
        tcard('radio', 'ob-regime', 'composition', d.regime === 'composition', 'Composition', 'No GST added. “Bill of supply”.', icPic('receipt')) + '</div>' +
        field('ob-gstin', 'GSTIN (optional)', '<input class="input ob-gstin" id="ob-gstin" maxlength="15" autocapitalize="characters" value="' + esc(sh.gstin || '') + '" placeholder="29ABCDE1234F1Z5">', '15 characters. Add it later if you don’t have it handy.') +
        '<h2 class="ob-q">Do menu prices include GST?</h2><div class="ob-grid ob-grid-2">' +
        tcard('radio', 'ob-incl', '0', !d.incl, 'No, add GST on top', 'Menu ₹100 → bill ₹105', icPic('plus')) +
        tcard('radio', 'ob-incl', '1', d.incl, 'Yes, already inside', 'Menu ₹105 → bill ₹105', icPic('check')) + '</div>';
      return field('ob-taxid', (ctry().taxId || 'Tax number') + ' (optional)', '<input class="input" id="ob-taxid" maxlength="20" value="' + esc(sh.gstin || '') + '">') +
        '<h2 class="ob-q">Do menu prices include tax?</h2><div class="ob-grid ob-grid-2">' +
        tcard('radio', 'ob-incl', '0', !d.incl, 'No, add tax on top', '', icPic('plus')) +
        tcard('radio', 'ob-incl', '1', d.incl, 'Yes, already inside', '', icPic('check')) + '</div>';
    }
  };
  function menuPreview(list) {
    if (!list.length) return '';
    var secs = {}; list.forEach(function (x) { (secs[x.section] = secs[x.section] || []).push(x); });
    return '<div class="ob-prev"><p class="ob-prev-h">' + art('receipt', 'ob-prev-art') + '<span>KIRO found <b>' + plural(list.length, 'dish', 'dishes') + '</b> in ' + plural(Object.keys(secs).length, 'section', 'sections') + '. Check them, then tap Next.</span></p>' +
      Object.keys(secs).map(function (s) {
        return '<div class="ob-psec"><b>' + esc(s) + '</b>' + secs[s].map(function (x) {
          return '<div class="ob-prow"><span class="ob-vg ' + (x.veg ? 'veg' : 'nv') + '" aria-label="' + (x.veg ? 'Veg' : 'Non-veg') + '"></span><span class="grow">' + esc(x.name) + (x.sizes.length ? ' <span class="t2">(' + esc(x.sizes.map(function (z) { return z.name + ' ' + moneyC(z.pricePaise); }).join(', ')) + ')</span>' : '') + '</span><b class="tnum">' + esc(moneyC(x.pricePaise)) + '</b></div>';
        }).join('') + '</div>';
      }).join('') + '</div>';
  }

  // ----- interactions -----
  function v(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  // Tapping a card updates the draft and redraws, so cards that depend on it (tables, UPI ID) appear or hide.
  CH.obPick = function (el) {
    var d = obDraft(), n = el.name, val = el.value, c = el.checked;
    if (n === 'ob-pcash') { el.checked = true; return; }
    var keep = { gstin: v('ob-gstin'), upiid: v('ob-upiid'), pname: v('ob-pname'), ppin: v('ob-ppin'), pmobile: v('ob-pmobile'), ppw: v('ob-ppw'), taxid: v('ob-taxid'), goal: v('ob-goal') };
    if (n === 'ob-type') d.type = val; else if (n === 'ob-dine') d.dine = c; else if (n === 'ob-take') d.take = c; else if (n === 'ob-deliv') d.deliv = c;
    else if (n === 'ob-role') d.role = val; else if (n === 'ob-pset') d.set = val; else if (n === 'ob-goalc') d.goal = +val;
    else if (n === 'ob-pupi') d.upi = c; else if (n === 'ob-pcard') d.card = c; else if (n === 'ob-regime') d.regime = val; else if (n === 'ob-incl') d.incl = val === '1';
    render();
    Object.keys(keep).forEach(function (k) { var e = document.getElementById('ob-' + k); if (e && keep[k] && !e.value) e.value = keep[k]; });
    if (n === 'ob-goalc') { var g = document.getElementById('ob-goal'); if (g) g.value = ''; }
  };
  ACT.obTables = function (el) { var d = obDraft(); d.tables = Math.max(1, Math.min(200, (d.tables || 0) + (+el.dataset.arg))); var o = document.getElementById('ob-tables'); if (o) o.textContent = d.tables; };
  ACT.obShift = function (el) { obDraft().shift = el.dataset.arg; Array.prototype.forEach.call(el.parentNode.children, function (b) { b.setAttribute('aria-pressed', String(b === el)); }); };
  ACT.obConn = function (el) { obDraft().conn = el.dataset.arg; Array.prototype.forEach.call(el.parentNode.children, function (b) { b.setAttribute('aria-pressed', String(b === el)); }); };
  ACT.obWidth = function (el) { obDraft().width = +el.dataset.arg; Array.prototype.forEach.call(el.parentNode.children, function (b) { b.setAttribute('aria-pressed', String(b === el)); }); };
  function weakPin(p) { return /^(\d)\1+$/.test(p) || '01234567890'.indexOf(p) >= 0 || '9876543210'.indexOf(p) >= 0; }
  ACT.obAddPerson = function () {
    var d = obDraft(), name = v('ob-pname').trim().slice(0, 40), pin = v('ob-ppin'), pw = v('ob-ppw'), mob = normMobile(v('ob-pmobile'));
    obErr('');
    if (!name) return obErr('Type the person’s name.', 'ob-pname');
    var all = (S.staff || []).map(function (x) { return x.name.toLowerCase(); }).concat(d.people.map(function (p) { return p.name.toLowerCase(); }));
    if (all.indexOf(name.toLowerCase()) >= 0) return obErr(name + ' is already added. Use a different name, like ' + name + ' K.', 'ob-pname');
    if (!mob) return obErr(isIN() ? 'Type ' + name + '’s 10 digit mobile number.' : 'Type ' + name + '’s mobile number.', 'ob-pmobile');
    if (mobileTaken(mob) || d.people.some(function (p) { return p.mobile === mob; })) return obErr('Someone else already signs in with this mobile number.', 'ob-pmobile');
    var bad = pwProblem(pw, mob); if (bad) return obErr('Password: ' + bad, 'ob-ppw');
    if (pin && !/^\d{4,6}$/.test(pin)) return obErr('A quick PIN has 4 to 6 digits, or leave it empty.', 'ob-ppin');
    if (pin && weakPin(pin)) return obErr('That quick PIN is too easy to guess. Avoid 1111 or 1234.', 'ob-ppin');
    if (loginStaff().length + d.people.length + 1 > effPlan().users) return obErr('Your ' + effPlan().name + ' plan allows ' + effPlan().users + ' logins. More logins come with a bigger plan.');
    d.people.push({ name: name, role: d.role, pin: pin, pw: pw, mobile: mob, shiftId: d.shift });
    d.shift = '';
    render();
    toast(name + ' added. Tap Next to save.');
    ['ob-pname', 'ob-pmobile', 'ob-ppw', 'ob-ppin'].forEach(function (id) { var e = document.getElementById(id); if (e) e.value = ''; });
  };
  ACT.obDelPerson = function (el) { obDraft().people.splice(+el.dataset.arg - 1, 1); render(); };
  INP.obMenuText = function (el) { obDraft().menuText = el.value; var pv = document.getElementById('ob-preview'); if (pv) pv.innerHTML = menuPreview(parseMenuText(el.value)); };
  CH.obPhoto = function (el) {
    var files = Array.prototype.slice.call(el.files || []).filter(function (f) { return /^image\//.test(f.type); }).slice(0, 6);
    if (!files.length) return;
    UI.obPhotos = (UI.obPhotos || []).concat(files.map(function (f) { return URL.createObjectURL(f); })).slice(-6);
    var t = document.getElementById('ob-menutext'); if (t) obDraft().menuText = t.value;
    render();
    toast('Photo added. Copy its words, then paste them below.');
  };
  ACT.obBack = function () { var ob = obState(); if (ob.step > 0) { ob.step--; UI.obDraft = null; persist([kvOp('settings')]); UI.scrollTop = true; render(); } };
  ACT.obSkip = function () { obNext(false); };
  ACT.obFinish = function () { obState().later = true; persist([kvOp('settings'), auditOp('Shop setup questions', 'Paused at step ' + (obState().step + 1))]); UI.obDraft = null; go('home'); };
  ACT.obOpen = function () { var ob = obState(); ob.step = 0; ob.later = false; UI.obDraft = null; UI.obReturn = null; go('onboard'); };
  function obNext(saved) {
    var ob = obState(), key = OB_STEPS[ob.step][0];
    if (saved) ob.done[key] = true;
    UI.obDraft = null;
    if (UI.obReturn) { var back = UI.obReturn; UI.obReturn = null; persist([kvOp('settings')]); go(back); if (saved) toast('Saved.'); return; }
    if (ob.step >= OB_STEPS.length - 1) {
      ob.finished = true; ob.later = false;
      persist([kvOp('settings'), auditOp('Shop setup questions', 'Finished: ' + Object.keys(ob.done).length + ' of ' + OB_STEPS.length + ' answered')]);
      UI.obPhotos = null;
      go('home');
      if (window.kiroSplash) window.kiroSplash('Your shop is ready');
      toast('All set. Change any answer in More → Shop setup questions.');
      return;
    }
    ob.step++; persist([kvOp('settings')]); UI.scrollTop = true; render();
  }
  function obErr(msg, id) { var e = document.getElementById('ob-err'); if (e) e.textContent = msg || ''; if (msg && id) { var el = document.getElementById(id); if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); } } return false; }

  // ----- saving each step -----
  SUB.obSave = function () {
    var key = OB_STEPS[obState().step][0];
    obErr('');
    var r = OB_SAVE[key]();
    if (r && typeof r.then === 'function') r.then(function (ok) { if (ok !== false) obNext(true); }).catch(function (e) { obErr(e.message || String(e)); });
    else if (r !== false) obNext(true);
  };
  var OB_SAVE = {
    shop: function () {
      var d = obDraft(), sv = { dineIn: d.dine, takeaway: d.take, delivery: d.deliv };
      if (!sv.dineIn && !sv.takeaway && !sv.delivery) return obErr('Choose at least one way customers order.');
      var ops = [];
      S.settings.shop.category = d.type;
      if (d.dine && d.tables !== S.tables.length) {
        if (S.orders.length) return obErr('You already have bills, so tables can’t be replaced here. Change them in More → Tables.');
        var hall = S.areas.filter(function (a) { return /hall/i.test(a.name); })[0] || { id: 'ar-hall', name: 'Hall' };
        S.areas = [hall]; S.tables = [];
        for (var i = 1; i <= d.tables; i++) S.tables.push({ id: 'tb-' + i, areaId: hall.id, name: 'T' + i, seats: 4 });
        ops.push(kvOp('tables'), kvOp('areas'), auditOp('Tables set', d.tables + ' tables in ' + hall.name));
      }
      S.settings.service = sv;
      persist([kvOp('settings')].concat(ops, [auditOp('Service set', d.type + ': ' + [sv.dineIn && 'dine-in', sv.takeaway && 'takeaway', sv.delivery && 'delivery'].filter(Boolean).join(', '))]));
    },
    team: function () {
      var d = obDraft();
      // A name and PIN typed but not added yet: add it for them rather than lose it.
      if (v('ob-pname').trim() || v('ob-pmobile').trim() || v('ob-ppw')) { var before = d.people.length; ACT.obAddPerson(); if (obDraft().people.length === before) return false; }
      var people = obDraft().people;
      if (!people.length) return;
      return Promise.all(people.map(function (p) {
        var salt = uid();
        return Promise.all([p.pin ? hashStaff(salt, p.pin) : Promise.resolve(''), makePassword(p.pw)]).then(function (h) {
          var rec = { id: uid(), name: p.name, role: p.role, attGate: !!S.settings.attGateAll, mobile: p.mobile, pwSalt: h[1].pwSalt, pwHash: h[1].pwHash, pwAt: h[1].pwAt, shiftId: p.shiftId || '', joinedOn: todayKey(), createdAt: nowIso() };
          if (h[0]) { rec.salt = salt; rec.hash = h[0]; }
          return rec;
        });
      })).then(function (recs) {
        recs.forEach(function (r) { S.staff.push(r); });
        persist([kvOp('staff')].concat(recs.map(function (r) { return auditOp('Person added', r.name + ', ' + ROLE_LABEL[r.role] + (r.shiftId && shiftById(r.shiftId) ? ', ' + shiftById(r.shiftId).name + ' shift' : '')); })));
        return true;
      });
    },
    menu: function () {
      var t = v('ob-menutext'), list = parseMenuText(t);
      if (!list.length) { if (t.trim()) return obErr('KIRO couldn’t find a dish with a price. Write one dish per line, like “Masala Dosa 120”.', 'ob-menutext'); return; }
      var rate = defaultRateId(S.settings.country || 'IN'), added = 0;
      if (isIN()) rate = (S.taxRates.filter(function (r) { return r.id === 'gst5'; })[0] || S.taxRates[1] || S.taxRates[0] || { id: rate }).id;
      list.forEach(function (x) {
        var c = S.categories.filter(function (q) { return q.name.toLowerCase() === x.section.toLowerCase(); })[0];
        if (!c) { c = { id: uid(), name: x.section.slice(0, 30), sort: S.categories.reduce(function (m, q) { return Math.max(m, q.sort); }, 0) + 1 }; S.categories.push(c); }
        if (S.items.some(function (i) { return i.active && i.categoryId === c.id && i.name.toLowerCase() === x.name.toLowerCase(); })) return;
        S.items.push({ id: uid(), categoryId: c.id, name: x.name, code: '', foodType: x.veg ? 'veg' : 'nonveg', pricePaise: x.pricePaise, taxRateId: rate, soldBy: 'unit',
          variants: x.sizes.map(function (z) { return { id: uid(), name: z.name, pricePaise: z.pricePaise }; }), addons: [], inStock: true, active: true });
        added++;
      });
      persist([kvOp('categories'), kvOp('items'), auditOp('Menu added from setup', plural(added, 'dish', 'dishes'))]);
      toast(plural(added, 'dish', 'dishes') + ' added. Check veg marks and tax in Menu.');
    },
    printers: function () {
      var d = obDraft(), set = PRN_SETS.filter(function (p) { return p[0] === d.set; })[0] || PRN_SETS[0];
      var old = printers();
      S.settings.printersAsked = true;
      S.settings.printers = set[3].map(function (r) {
        var same = old.filter(function (p) { return p.role === r[0]; })[0];
        return { id: same ? same.id : 'pr-' + uid(), name: same ? same.name : PRN_ROLE[r[0]][0], role: r[0], area: same ? same.area : r[1], conn: PRN_CONN[d.conn] ? d.conn : 'device', width: d.width === 58 ? 58 : 80, stationId: same ? same.stationId || '' : '', ip: same ? same.ip || '' : '', on: true };
      });
      var bill = printerFor('bill'); if (bill) S.settings.print.width = bill.width;
      persist([kvOp('settings'), auditOp('Printers set', S.settings.printers.length ? S.settings.printers.map(function (p) { return printerLabel(p) + ' → ' + PRN_ROLE[p.role][0]; }).join('; ') : 'No printer')]);
    },
    goal: function () {
      var d = obDraft(), g = v('ob-goal').trim(), n = d.goal || 0;
      if (g) { n = parseInt(g, 10); if (!(n >= 1 && n <= 99999) || String(n) !== g) return obErr('Type the number of bills, like 120.', 'ob-goal'); }
      if (!n) return;
      S.settings.goals = { billsPerDay: n };
      persist([kvOp('settings'), auditOp('Daily bills target set', n + ' bills a day')]);
    },
    pay: function () {
      var d = obDraft(), p = S.settings.pay, id = isIN() ? v('ob-upiid').trim() : p.upiId;
      if (isIN() && d.upi && !id) return obErr('Add your UPI ID, or turn off UPI QR.', 'ob-upiid');
      if (isIN() && d.upi && !E.valid.vpa(id)) return obErr('This doesn’t look like a UPI ID. It looks like name@bank.', 'ob-upiid');
      if (d.upi) p.upiId = id;
      p.methods = Object.assign({}, p.methods || {}, { cash: true, upi: !!d.upi, card: !!d.card });
      persist([kvOp('settings'), auditOp('Payment methods changed', 'From setup: UPI ' + (d.upi ? 'on' : 'off') + ', card ' + (d.card ? 'on' : 'off'))]);
    },
    tax: function () {
      var d = obDraft(), sh = S.settings.shop, t = S.settings.tax;
      if (isIN()) {
        var g = v('ob-gstin').trim().toUpperCase().replace(/\s/g, '');
        if (g && !E.valid.gstin(g)) return obErr('A GSTIN has 15 characters, like 29ABCDE1234F1Z5.', 'ob-gstin');
        sh.gstin = g; t.regime = d.regime === 'composition' ? 'composition' : 'regular';
      } else {
        var id = v('ob-taxid').trim().replace(/\s/g, '');
        if (id && ctry().re && !ctry().re.test(id)) return obErr('This ' + (ctry().taxId || 'tax number') + ' does not look right.', 'ob-taxid');
        sh.gstin = id;
      }
      t.pricesIncludeTax = !!d.incl;
      persist([kvOp('settings'), auditOp('Tax settings changed', 'From setup: ' + (isIN() ? 'GST type ' + t.regime + ', ' : '') + (t.pricesIncludeTax ? 'prices include tax' : 'tax added on top') + (sh.gstin ? ', ' + (isIN() ? 'GSTIN ' : 'tax ID ') + sh.gstin : ''))]);
    }
  };


  // ----- KIRO mosaic (owner request 17 Dec 2026): the reel/poster look on the Welcome back screen -----
  // Tiles use the website drawings (art-*) and a few words; a cream badge in the middle carries the logo.
  var MOS_BG = ['#2D2A78', '#E52F86', '#F7B21E', '#10A39D', '#EF4A22', '#3FA54F', '#F7A6C4', '#46B7E8', '#4B1642'];
  var MOS_FG = { '#2D2A78': '#F7B21E', '#E52F86': '#FCEFDB', '#F7B21E': '#2D2A78', '#10A39D': '#FCEFDB', '#EF4A22': '#FCEFDB', '#3FA54F': '#F7B21E', '#F7A6C4': '#4B1642', '#46B7E8': '#2D2A78', '#4B1642': '#F7A6C4' };
  var MOS_ART = ['chai', 'biryani', 'dosa', 'coffee', 'receipt', 'phone', 'cake', 'laddu', 'delivery', 'fries', 'ticket', 'jalebi', 'croissant', 'bar', 'kaju', 'basket'];
  var MOS_WORDS = ['PAID', 'UPI', 'THANK U', 'CHAI ₹30', 'KOT', 'TAP', 'NEXT!', 'BILL IT'];
  // cells: how many tiles to draw; the CSS decides how many columns show (more on wider screens) and clips the rest.
  function kiroMosaic(cells, cols) {
    // Owner request 28 Dec 2026: on every log-in screen, only the KIRO logo and "TICK. PAID. DONE." (no picture tiles).
    // The letters come in one by one (K, i, R, O), then the line, the words and Tick · Paid · Done (owner videos
    // 28 Dec 2026). Each letter is the real logo cut to that letter. It plays once per visit.
    // Every log-in screen follows the app's light or dark look: white side with a black KIRO, or black side with a white KIRO (owner 2 Jan 2027).
    if (typeof siLook === 'function') document.documentElement.setAttribute('data-login-look', siLook());
    if (!UI.mosLogoT) UI.mosLogoT = setTimeout(function () { document.documentElement.classList.add('login-played'); }, 3200);
    var cuts = [[0, 71], [29, 58.7], [41.3, 29.6], [70.4, 0]];
    var word = '<span class="mos-word">' + kiroMark('mos-logo mos-size') + cuts.map(function (c, k) {
      return '<span class="mos-l mos-l' + (k + 1) + '" style="clip-path:inset(0 ' + c[1] + '% 0 ' + c[0] + '%)">' + kiroMark('mos-logo') + '</span>';
    }).join('') + '</span>';
    return '<div class="mos mos-plain" role="img" aria-label="KIRO. Kitchen Intelligence and Restaurant Operations. Tick, paid, done.">' + word +
      '<span class="mos-line" aria-hidden="true"></span><span class="mos-sub">Kitchen Intelligence &amp; Restaurant Operations</span>' +
      '<span class="mos-ticks" aria-hidden="true"><span>' + ic('check', 18, 2.4) + 'Tick</span><i>\u00b7</i><span>Paid</span><i>\u00b7</i><span>' + ic('check', 18, 2.4) + 'Done</span></span></div>';
  }
  function kiroMosaicTiles(cells, cols) {   // the old picture tiles, kept for reference; not shown anywhere now
    // The tiles and badge play once; later redraws (finder steps, wrong password) stay still.
    if (!UI.mosT) UI.mosT = setTimeout(function () { document.documentElement.classList.add('mos-played'); }, 1800);
    var out = [], w = 0, lastArt = '', mid = cols ? (cols - 1) / 2 : 3;
    for (var i = 0; i < cells; i++) {
      var r = cols ? Math.floor(i / cols) : Math.floor(i / 12), q = cols ? i % cols : i % 12;
      var bg = MOS_BG[(i * 5 + r * 3) % MOS_BG.length];
      var word = (i * 7 + r * 3) % 4 === 0;
      var artId = MOS_ART[(i * 5 + r * 7 + (i >> 3)) % MOS_ART.length];
      if (artId === lastArt) artId = MOS_ART[(MOS_ART.indexOf(artId) + 5) % MOS_ART.length];
      if (!word) lastArt = artId;
      var d = Math.hypot(q - mid, r - 2);
      out.push('<span class="mos-t" style="background:' + bg + ';color:' + MOS_FG[bg] + ';animation-delay:' + (d * 55).toFixed(0) + 'ms">' +
        (word ? '<b>' + esc(MOS_WORDS[(w++) % MOS_WORDS.length]) + '</b>' : '<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><use href="#art-' + artId + '"/></svg>') + '</span>');
    }
    // Six country flags, each filling one whole tile (owner 18 Dec 2026), placed where the sign-in card does not cover them.
    // The shop's own country is highlighted; a shop in another country gets a highlighted globe tile.
    // Phones keep the plain tiles as before (owner 18 Dec 2026): flags only on computers, laptops, iPads and tablets.
    var isPhoneDv = document.documentElement.getAttribute('data-dv') === 'phone' || (!document.documentElement.getAttribute('data-dv') && (window.innerWidth || 390) < 600);
    if (typeof SU_FLAGS !== 'undefined' && !isPhoneDv && UI.screen !== 'signin') {
      var FL = ['IN', 'AE', 'GB', 'US', 'CA', 'AU'], W = window.innerWidth || 390, H = window.innerHeight || 800, spots;
      var mc = cols || (W < 600 ? 6 : W < 900 ? 8 : W < 1200 ? 10 : 12), rowsAll = Math.ceil(cells / mc);
      if (cols) spots = [[0, 0], [0, mc - 1], [1, 1], [2, mc - 2], [3, 0], [3, mc - 1], [1, mc - 1]];
      else if (UI.screen === 'signin') {   // whole-page tiles behind the card
        var R = Math.min(rowsAll, Math.max(4, Math.floor(H / (W / mc))));
        spots = mc <= 6 ? [[0, 0], [1, mc - 1], [R - 1, 0], [R - 2, mc - 1], [R - 1, 2], [R - 2, 3], [0, 1]]
          : [[0, 0], [0, mc - 1], [Math.floor(R / 2), 0], [Math.floor(R / 2) - 1, mc - 1], [R - 1, 1], [R - 1, mc - 2], [1, 1]];
      } else {   // a band across the top (welcome screen): the middle rows show
        var m = Math.floor(rowsAll / 2);
        spots = [[m - 1, 0], [m - 1, mc - 1], [m, 1], [m, mc - 2], [m + 1, 0], [m + 1, mc - 1], [m, 0]];
      }
      var mine = S.settings ? ccode() : null, list = FL.slice();
      if (mine && FL.indexOf(mine) < 0) list.push('ZZ');
      list.forEach(function (c, k) {
        var sp = spots[k]; if (!sp) return;
        var ix = sp[0] * mc + sp[1]; if (ix < 0 || ix >= out.length) return;
        var on = mine && (c === mine || (c === 'ZZ' && FL.indexOf(mine) < 0));
        out[ix] = '<span class="mos-t mos-flag' + (on ? ' on' : '') + '">' + String(SU_FLAGS[c] || '').replace('xMidYMid slice', 'xMidYMid meet') + '</span>';
      });
    }
    return '<div class="mos" aria-hidden="true"' + (cols ? ' style="--mc:' + cols + '"' : '') + '><div class="mos-grid">' + out.join('') + '</div>' +
      '<div class="mos-badge"><span class="mos-ring"></span>' + kiroMark('mos-logo') + '<span class="mos-tag">TICK. PAID. DONE.</span></div></div>';
  }

  // ----- Printers screen (More → Printers): each printer's name, place, kitchen and connection -----
  SCREENS.printers = function () {
    setTop('surface');
    var l = printers(), sts = stations();
    var row = function (p) {
      return '<div class="prn-card' + (p.on === false ? ' off' : '') + '"><div class="prn-top"><span class="ob-icpic">' + ic(PRN_ROLE[p.role][2], 24, 2) + '</span><span class="grow"><b>' + esc(p.name) + '</b><span class="t2">' + esc(PRN_ROLE[p.role][1]) + '</span></span>' +
        '<button type="button" class="btn btn-sm" data-act="prnTest" data-arg="' + p.id + '">Test</button><button type="button" class="btn btn-sm" data-act="prnToggle" data-arg="' + p.id + '">' + (p.on === false ? 'Turn on' : 'Turn off') + '</button></div>' +
        '<div class="row2">' + field('prn-n-' + p.id, 'Name', '<input class="input" id="prn-n-' + p.id + '" maxlength="30" value="' + esc(p.name) + '">') + field('prn-a-' + p.id, 'Where is it?', '<input class="input" id="prn-a-' + p.id + '" maxlength="24" value="' + esc(p.area || '') + '" placeholder="Kitchen, Bar, Counter…">') + '</div>' +
        '<div class="row2">' + field('prn-c-' + p.id, 'Connection', '<select class="input" id="prn-c-' + p.id + '">' + Object.keys(PRN_CONN).map(function (c) { return '<option value="' + c + '"' + (p.conn === c ? ' selected' : '') + '>' + esc(PRN_CONN[c]) + '</option>'; }).join('') + '</select>') +
        (p.role === 'kitchen' && sts.length ? field('prn-s-' + p.id, 'Which kitchen?', '<select class="input" id="prn-s-' + p.id + '"><option value="">All kitchens</option>' + sts.map(function (s) { return '<option value="' + s.id + '"' + (p.stationId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>') :
          field('prn-w-' + p.id, 'Paper', '<select class="input" id="prn-w-' + p.id + '">' + [80, 58].map(function (w) { return '<option value="' + w + '"' + (p.width === w ? ' selected' : '') + '>' + w + ' mm</option>'; }).join('') + '</select>')) + '</div></div>';
    };
    var route = [['bill', 'Customer bills'], ['kot', 'Kitchen tickets (KOT)'], ['report', 'Tokens and day reports']].map(function (r) { var p = printerFor(r[0]); return '<div class="sumrow"><span>' + r[1] + '</span><span>' + esc(p ? printerLabel(p) : 'Browser printing') + '</span></div>'; }).join('');
    return '<div class="screen">' + banner() +
      '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Printers</h1></div>' +
      '<form class="content form" data-submit="prnSave" novalidate>' +
      (l.length ? l.map(row).join('') : '<p class="t2">No printers yet. KIRO prints with your browser’s print window.</p>') +
      (l.length ? '<button class="btn btn-primary block" type="submit">Save printers</button>' : '') +
      '<button type="button" class="btn btn-soft block" data-act="prnEdit">' + ic('pencil', 18, 2.2) + (l.length ? 'Change how many printers' : 'Add printers') + '</button>' +
      sectionHead('What prints where') + '<div class="panel">' + route + '</div>' +
      '<p class="hint">The browser’s print window opens with the printer’s name as the job name and the right paper size. Choose that printer the first time; most browsers remember it. Printing straight to each printer without the window needs the KIRO print helper app, which is not ready yet.</p>' +
      '</form></div>';
  };
  SUB.prnSave = function () {
    if (!need('settings', 'Only the owner or a manager can change printers.')) return;
    var l = printers(), names = {};
    for (var k = 0; k < l.length; k++) {
      var p = l[k], n = v('prn-n-' + p.id).trim().slice(0, 30) || PRN_ROLE[p.role][0];
      if (names[n.toLowerCase()]) return toast('Two printers are called ' + n + '. Give each a different name.');
      names[n.toLowerCase()] = 1;
      p.name = n; p.area = v('prn-a-' + p.id).trim().slice(0, 24);
      var c = v('prn-c-' + p.id); if (PRN_CONN[c]) p.conn = c;
      if (document.getElementById('prn-s-' + p.id)) p.stationId = v('prn-s-' + p.id);
      if (document.getElementById('prn-w-' + p.id)) p.width = +v('prn-w-' + p.id) === 58 ? 58 : 80;
    }
    persist([kvOp('settings'), auditOp('Printers changed', l.map(printerLabel).join('; '))]);
    render(); toast('Printers saved.');
  };
  ACT.prnEdit = function () { var ob = obState(); ob.step = 3; UI.obDraft = null; UI.obReturn = 'printers'; go('onboard'); };
  ACT.prnToggle = function (el) {
    if (!need('settings', 'Only the owner or a manager can change printers.')) return;
    var p = printerById(el.dataset.arg); if (!p) return;
    p.on = p.on === false; persist([kvOp('settings'), auditOp('Printer ' + (p.on ? 'turned on' : 'turned off'), printerLabel(p))]); render();
  };
  ACT.prnTest = function (el) {
    var p = printerById(el.dataset.arg); if (!p) return;
    printHtml('<div class="r-center r-big">TEST PRINT</div><div class="r-center">' + esc(p.name) + '</div><div class="r-center">' + esc(PRN_ROLE[p.role][0]) + (p.area ? ' · ' + esc(p.area) : '') + '</div><div class="r-hr"></div><div>Paper: ' + p.width + ' mm</div><div>' + esc(fmtTime(nowIso())) + '</div>', null, null, p);
  };
