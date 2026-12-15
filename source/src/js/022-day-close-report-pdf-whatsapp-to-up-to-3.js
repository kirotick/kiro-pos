  // ---------- Day close report: PDF + WhatsApp to up to 3 saved numbers ----------
  var DAY_TO_MAX = 3;
  function dayReportTo() { var a = S.settings && S.settings.dayReportTo; return Array.isArray(a) ? a.slice(0, DAY_TO_MAX) : []; }
  function dayCash() {
    var st = dayStats(todayKey()), openCash = UI.openCash || 0, expected = openCash + st.by.cash + st.repayCash - st.cashExp, counted = UI.countedCash;
    return { st: st, openCash: openCash, cashSales: st.by.cash, repayCash: st.repayCash, cashExp: st.cashExp, expected: expected, counted: counted == null ? null : counted, diff: counted == null ? null : counted - expected };
  }
  var ROLE_WORD = { owner: 'Owner', manager: 'Manager', cashier: 'Cashier', waiter: 'Captain', kitchen: 'Kitchen', member: 'Team member' };
  function dayReportData() {
    var tk = todayKey(), d = rpData({ from: tk, to: tk }), cash = dayCash();
    var M2 = { cash: 'Cash', upi: 'UPI', card: 'Card', credit: 'Credit', platform: 'Online app' };
    var bills = cash.st.bills.slice().sort(function (a, b) { return a.billedAt < b.billedAt ? -1 : 1; }).map(function (o) {
      var ms = []; o.payments.forEach(function (p) { var w = M2[p.method] || 'Other'; if (ms.indexOf(w) < 0) ms.push(w); });
      var got = o.payments.reduce(function (s, p) { return s + p.amountPaise; }, 0);
      if (got < o.snapshot.total) ms.push('Not paid');
      return { no: o.invoiceNo || '—', time: tFmt.format(new Date(o.billedAt)), where: whereOf(o), paid: ms.join(' + ') || 'Not paid', total: o.snapshot.total };
    });
    var expiry = expiringList().sort(function (a, b) { return a.expiry < b.expiry ? -1 : 1; }).map(function (x) {
      var e = expiryInfo(x); return { name: x.name, qty: qtyText(x.qty) + ' ' + (x.unit || ''), date: rpKeyDate(x.expiry), status: e.label, expired: e.state === 'expired' };
    });
    var att = [];
    if (staffMode()) {
      S.staff.forEach(function (st) {
        if (st.role === 'owner') return;
        // From the morning and afternoon marks (owner request 7 Dec 2026).
        var mA = attMark(st.id, tk, 'am'), mP = attMark(st.id, tk, 'pm'), W = function (m) { return m ? (m.st === 'p' ? 'Present' : 'Absent') : 'Not marked'; };
        att.push({ name: st.name, role: ROLE_WORD[st.role] || st.role || '', came: !!((mA && mA.st === 'p') || (mP && mP.st === 'p')), in: W(mA), out: W(mP), hours: attDayWord(st.id, tk) });
      });
    }
    cash.bills = bills; cash.expiry = expiry; cash.att = att; cash.staff = staffMode();
    d.dayClose = cash;
    return d;
  }
  function dayReportText(d) {
    var x = d.dayClose, shop = (S.settings.shop && S.settings.shop.name) || 'My shop';
    var pay = ['cash', 'upi', 'card', 'credit', 'platform'].filter(function (m) { return d.by[m]; }).map(function (m) { return { cash: 'Cash', upi: 'UPI', card: 'Card', credit: 'Credit', platform: 'Online' }[m] + ' ' + money(d.by[m]); });
    if (d.unpaid > 0) pay.push('Not paid ' + money(d.unpaid));
    var gone = x.expiry.filter(function (e) { return e.expired; }), soon = x.expiry.filter(function (e) { return !e.expired; });
    var L = ['*Day close: ' + shop + '*', rpKeyDate(todayKey(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), '',
      '*Sales:* ' + money(d.sales) + ' (' + plural(d.count, 'bill', 'bills') + ')'];
    if (pay.length) L.push(pay.join(' · '));
    if (d.voidCount) L.push('Cancelled bills: ' + d.voidCount + ' (' + money(d.voidTotal) + ')');
    L.push('*Expenses:* ' + money(d.spent) + (d.expOwed ? ' (' + money(d.expOwed) + ' still to pay)' : ''));
    L.push('*Cash in drawer:* ' + (x.counted == null ? 'not counted' : x.diff === 0 ? 'matches' : x.diff > 0 ? money(x.diff) + ' extra' : 'short by ' + money(-x.diff)));
    if (gone.length) L.push('*Expired:* ' + gone.map(function (e) { return e.name; }).join(', '));
    if (soon.length) L.push('*Expiring soon:* ' + soon.map(function (e) { return e.name + ' (' + e.status.toLowerCase() + ')'; }).join(', '));
    if (x.staff) { var came = x.att.filter(function (a) { return a.came; }); L.push('*Staff:* ' + came.length + ' of ' + x.att.length + ' came' + (came.length < x.att.length ? '. Absent: ' + x.att.filter(function (a) { return !a.came; }).map(function (a) { return a.name; }).join(', ') : '')); }
    L.push('', 'Full report in the PDF. Sent from KIRO.');
    return L.join('\n');
  }
  function dayPdfFile() {
    var d = dayReportData(), pages = rpDraw(d), blob = rpPdfBlob(pages);
    var safe = (S.settings.shop.name || 'shop').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'shop';
    return { d: d, pages: pages.length, blob: blob, name: 'kiro-day-close-' + safe + '-' + todayKey() + '.pdf' };
  }
  SHEETS.dayReport = function () {
    var to = dayReportTo(), d = dayReportData(), text = dayReportText(d);
    var people = to.length ? to.map(function (t, i) {
      var link = whatsappLink(t.phone, text);
      return '<div class="li dr-row"><span class="aic good" aria-hidden="true">' + ic('send', 20) + '</span><span class="grow"><span class="t1">' + esc(t.name || 'Number ' + (i + 1)) + '</span><span class="t2">+91 ' + esc(t.phone) + '</span></span>' +
        (link ? '<a class="btn btn-soft btn-sm" href="' + esc(link) + '" target="_blank" rel="noopener" data-act="dayWaSent" data-arg="' + i + '">Send summary</a>' : '') + '</div>';
    }).join('') : '<p class="t2" style="margin:0">No numbers saved yet. Add up to ' + DAY_TO_MAX + ' WhatsApp numbers, like the owner and the manager.</p>';
    return { title: 'Send day report', body: '<div class="form">' +
      '<div class="dr-sum"><span class="t2">Today</span><b class="tnum">' + money(d.sales) + '</b><span class="t2">' + plural(d.count, 'bill', 'bills') + ' · expenses ' + money(d.spent) +
        (d.dayClose.expiry.length ? ' · ' + d.dayClose.expiry.length + ' expiry alert' + (d.dayClose.expiry.length > 1 ? 's' : '') : '') + '</span></div>' +
      '<button type="button" class="btn btn-primary block" data-act="dayShare">' + ic('send', 20) + 'Share PDF on WhatsApp</button>' +
      '<p class="hint" style="margin:-4px 0 0">Opens the share menu. Choose WhatsApp, then tick the people below. If sharing is not possible here, the PDF is saved instead.</p>' +
      '<div class="dr-head"><h3 class="t1" style="margin:0;font-size:17px">Send to (max ' + DAY_TO_MAX + ')</h3><button type="button" class="btn btn-ghost btn-sm" data-act="dayNums">' + ic('pencil', 18) + (to.length ? 'Change' : 'Add numbers') + '</button></div>' +
      '<div class="dr-list">' + people + '</div>' +
      '<button type="button" class="btn btn-outline block" data-act="daySave">' + ic('download', 20) + 'Save PDF</button>' +
      '<p class="hint" style="margin:0">WhatsApp needs one tap from you for each send. Sending by itself, with no tap, needs WhatsApp Business approval and comes in a later stage.</p></div>' };
  };
  SHEETS.dayNums = function () {
    var to = dayReportTo(), rows = '';
    for (var i = 0; i < DAY_TO_MAX; i++) {
      var t = to[i] || {};
      rows += '<div class="dr-num"><span class="dr-i">' + (i + 1) + '</span><input class="input" id="dn-name' + i + '" maxlength="40" autocomplete="off" placeholder="Name" value="' + esc(t.name || '') + '">' +
        '<div class="prefix"><span class="pre" aria-hidden="true">+91</span><input class="input" id="dn-ph' + i + '" type="tel" inputmode="tel" maxlength="16" autocomplete="off" placeholder="WhatsApp number" value="' + esc(t.phone || '') + '"></div></div>';
    }
    return { title: 'Day report numbers', body: '<form class="form" data-submit="dayNums" novalidate><p class="t2" style="margin:0">The day close report goes to these WhatsApp numbers. Up to ' + DAY_TO_MAX + '. Leave a row empty to skip it.</p>' + rows +
      '<span class="err" id="sheet-err" role="alert"></span><div class="sheet-foot"><button class="btn btn-primary block" type="submit">Save numbers</button></div></form>' };
  };
  ACT.dayReport = function () { if (!need('reports', 'Only an owner or manager can send the day report.')) return; openSheet('dayReport'); };
  ACT.dayNums = function () { if (!need('reports', 'Only an owner or manager can change these numbers.')) return; openSheet('dayNums'); };
  SUB.dayNums = function (form) {
    if (!can('reports')) return sheetErr('Only an owner or manager can change these numbers.');
    var out = [], seen = {};
    for (var i = 0; i < DAY_TO_MAX; i++) {
      var n = (form.querySelector('#dn-name' + i).value || '').trim().slice(0, 40), ph = (form.querySelector('#dn-ph' + i).value || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
      if (!n && !ph) continue;
      if (!validPhone(ph)) return sheetErr(phoneErr('Row ' + (i + 1) + ': type a 10 digit mobile number that starts with 6, 7, 8 or 9.'));
      if (seen[ph]) return sheetErr('Row ' + (i + 1) + ': this number is already in the list.');
      seen[ph] = 1; out.push({ name: n, phone: ph });
    }
    S.settings.dayReportTo = out;
    persist([kvOp('settings'), auditOp('Day report numbers changed', out.length ? out.map(function (t) { return (t.name ? t.name + ' ' : '') + 'XXXXXX' + t.phone.slice(-4); }).join(', ') : 'none')]);
    toast(out.length ? plural(out.length, 'number', 'numbers') + ' saved.' : 'Numbers removed.');
    openSheet('dayReport');
  };
  ACT.dayWaSent = function (el) {
    var t = dayReportTo()[+el.dataset.arg]; if (!t) return;
    persist([auditOp('Day report sent', 'Summary opened in WhatsApp for ' + (t.name || 'XXXXXX' + t.phone.slice(-4)))]);
  };
  ACT.daySave = function () {
    if (!need('reports', 'Only an owner or manager can make the day report.')) return;
    try {
      var f = dayPdfFile();
      rpSave(f.blob, f.name, function () { persist([auditOp('Day report saved', plural(f.pages, 'page', 'pages'))]); toast('Day report saved.'); });
    } catch (e) { if (typeof logError === 'function') logError(e); toast('The day report could not be made. Nothing was changed.'); }
  };
  // Made in the same tap, so the phone allows the share menu.
  ACT.dayShare = function () {
    if (!need('reports', 'Only an owner or manager can send the day report.')) return;
    var f;
    try { f = dayPdfFile(); } catch (e) { if (typeof logError === 'function') logError(e); return toast('The day report could not be made. Nothing was changed.'); }
    var saveIt = function (why) {
      rpSave(f.blob, f.name, function () { persist([auditOp('Day report saved', plural(f.pages, 'page', 'pages'))]); toast(why || 'PDF saved. In WhatsApp, tap the pin and pick it from Files.'); });
    };
    var file = null;
    try { file = new File([f.blob], f.name, { type: 'application/pdf' }); } catch (e) { file = null; }
    if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Day close report', text: dayReportText(f.d) }).then(function () {
        persist([auditOp('Day report shared', plural(f.pages, 'page', 'pages'))]); toast('Day report shared.');
      }, function (err) {
        if (err && err.name === 'AbortError') return; // the person closed the share menu
        saveIt();
      });
    } else saveIt();
  };

  SHEETS.reportPdf = function () {
    return { title: 'Business report (PDF)', body: '<div class="form"><p class="t2" style="margin:0">A PDF with sales, stock bought, expenses, salaries, money in and out, credit, GST and stock, with charts. Choose the period.</p>' +
      '<div class="rp-list">' + RP_PERIODS.map(function (p) {
        var r = rpRange(p[0]);
        return '<button class="li" data-act="reportMake" data-arg="' + p[0] + '"><span class="aic info" aria-hidden="true">' + ic('receipt', 22) + '</span><span class="grow"><span class="t1">' + p[1] + '</span><span class="t2">' + esc(rpRangeText(r)) + '</span></span>' + ic('download', 20) + '</button>';
      }).join('') + '</div>' +
      '<p class="hint" style="margin:0">Keep the backup file too: the PDF is for reading and sharing, the backup file is for restoring.</p></div>' };
  };
  ACT.reportPdf = function () { if (!need('reports', 'Only an owner or manager can make the business report.')) return; openSheet('reportPdf'); };
  ACT.reportMake = function (el) {
    if (!need('reports', 'Only an owner or manager can make the business report.')) return;
    if (UI.rpBusy) return;
    var p = el.dataset.arg, r = rpRange(p);
    UI.rpBusy = true; toast('Making your report…');
    setTimeout(function () {
      try {
        var pages = rpDraw(rpData(r)), blob = rpPdfBlob(pages);
        var safe = (S.settings.shop.name || 'business').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'business';
        var filename = 'kiro-report-' + safe + '-' + r.from + '-to-' + r.to + '.pdf';
        rpSave(blob, filename, function () {
          persist([auditOp('Business report made', rpRangeText(r) + ', ' + plural(pages.length, 'page', 'pages'))]);
          closeSheet(true); toast('Report saved: ' + plural(pages.length, 'page', 'pages') + '.');
        });
      } catch (e) {
        if (typeof logError === 'function') logError(e);
        toast('The report could not be made. Nothing was changed.');
      } finally { UI.rpBusy = false; }
    }, 30);
  };
