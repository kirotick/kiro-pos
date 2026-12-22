  // Bill screen on phones and iPads (owner 20 Dec 2026): Table, Customer and Voice move into one "Options" button,
  // so the header keeps only Back, Dine-in / Takeaway and Options. Computers keep everything in view.
  var billOptsBase = SCREENS.order;
  SCREENS.order = function () {
    var h = billOptsBase.apply(this, arguments);
    if (document.documentElement.dataset.dv === 'desk') return h;
    var o = curOrder(); if (!o) return h;
    var cut = function (re, mark) { var hit = false; h = h.replace(re, function () { hit = true; return mark || ''; }); return hit; };
    var hasTable = cut(/<button class="chipbtn" data-act="pickTable"[\s\S]*?<\/button>/);
    cut(/<button class="chipbtn nb-split"[\s\S]*?<\/button>/);
    var hasCust = cut(/<button class="iconbtn cap-btn[^"]*" data-act="customer"[\s\S]*?<\/button>/, '<!--bo-->');
    var hasVoice = cut(/<div class="vsw-row"[\s\S]*?<\/span><\/div>/);
    if (!hasTable && !hasCust && !hasVoice) return h;
    UI.billOptsHas = { table: hasTable, cust: hasCust, voice: hasVoice };
    var dot = (o.customer && (o.customer.name || o.customer.phone)) ? '<i class="bo-dot" aria-hidden="true"></i>' : '';
    var btn = '<button type="button" class="iconbtn cap-btn bo-btn" data-act="billOpts" aria-label="Options: table, customer, voice">' + ic('sliders', 20, 2) + '<span class="cap" aria-hidden="true">Options</span>' + dot + '</button>';
    // At the right end of the header, where Customer was; for waiters (no Customer) right after Dine-in / Takeaway.
    if (h.indexOf('<!--bo-->') >= 0) return h.replace('<!--bo-->', btn);
    var g = h.indexOf('<div class="otype"'), i = g >= 0 ? h.indexOf('</div>', g) + 6 : h.indexOf('</div>', h.indexOf('<div class="topbar"'));
    return i > 5 ? h.slice(0, i) + btn + h.slice(i) : h;
  };
  ACT.billOpts = function () { openSheet('billOpts', {}); };
  SHEETS.billOpts = function () {
    var o = curOrder() || {}, has = UI.billOptsHas || {}, rows = '';
    var row = function (act, arg, icon, title, sub) {
      return '<button type="button" class="bo-row" data-act="billOptGo" data-arg="' + act + (arg ? '|' + esc(arg) : '') + '"><span class="bo-ic">' + ic(icon, 22, 2) + '</span><span class="bo-tx"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' + '<span class="bo-go">' + ic('chevron', 18, 2) + '</span></button>';
    };
    var t = o.tableId && (S.tables || []).filter(function (x) { return x.id === o.tableId; })[0];
    if (has.table) rows += row('pickTable', '', 'grid', 'Table', t ? 'Now ' + (joinOf(t.id) ? joinName(joinOf(t.id)) : t.name) + ' · tap to change' : 'Choose a table');
    if (has.table && t && liveLines(o).length && orderSaved(o)) rows += row('tableNewBill', t.id, 'plus', 'New bill on this table', 'A separate bill for other customers');
    if (has.cust) rows += row('customer', '', 'userplus', 'Customer', o.customer && (o.customer.name || o.customer.phone) ? (o.customer.name || '') + (o.customer.name && o.customer.phone ? ' · ' : '') + (o.customer.phone ? fmtPhone(o.customer.phone) : '') : 'Add name and phone');
    if (has.voice) rows += row('voiceStart', '', 'mic', 'Voice billing', 'Say the dishes and they are added');
    return { title: 'Options', body: '<div class="bo-list">' + rows + '</div>' };
  };
  ACT.billOptGo = function (el) {
    var p = (el.dataset.arg || '').split('|'), fn = ACT[p[0]];
    closeSheet(true);
    if (fn) fn({ dataset: { arg: p[1] || '' }, getAttribute: function () { return null; }, closest: function () { return null; } });
  };
