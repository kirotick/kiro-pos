  // ---------- Bill QR with tips (owner decision 25 Dec 2026, Razorpay; server: kiro-database 0021) ----------
  // After a bill prints, a "Scan to pay" slip prints under it with that bill's own Razorpay UPI QR. The customer may pay
  // any amount, in one or more payments. Paid = bill: paid. More than the bill: the extra is a tip for the captain who
  // printed the bill (kept out of sales). Less: "partly paid", the same QR takes the rest, and the Bill payments screen
  // turns red with a bell: "Paid ₹450 | ₹50 STILL DUE". Payments are put on the bill here as Razorpay UPI payments.
  // The server checks each payment with Razorpay; a payment is counted once. A table stays busy until its bill is paid.
  function bqOn() { return typeof olpOn === 'function' && olpOn() && olpGw() === 'razorpay' && !!(S.settings.billQr && S.settings.billQr.on); }
  UI.bqCache = UI.bqCache || {};
  function bqDue(o) { return E.paymentState(billOf(o).total, o.payments).due; }

  // Settings: More → Shop → Bill QR with tips (only when Razorpay is connected).
  var moreItemsBq = moreItems;
  moreItems = function () {
    var items = moreItemsBq.apply(this, arguments);
    if (can('settings') && typeof olpOn === 'function' && olpOn() && olpGw() === 'razorpay') {
      var sub = bqOn() ? 'On: every printed bill gets its own UPI QR' : 'Off';
      items.push({ group: 'shop', act: 'bqSetup', arg: '', icon: 'qr', title: 'Bill QR with tips', sub: sub,
        html: '<button class="li" data-act="bqSetup" data-arg=""><span class="aic info" aria-hidden="true">' + ic('qr', 22) + '</span><span class="grow"><span class="t1">Bill QR with tips</span><span class="t2">' + esc(sub) + '</span></span>' + ic('chevron', 20) + '</button>' });
    }
    if (bqOn() && (can('collect') || can('kot'))) {
      items.push({ group: 'accounting', act: 'goto', arg: 'billPays', icon: 'qr', title: 'Bill payments (live)', sub: 'Who paid, who is short, tips',
        html: '<button class="li" data-act="goto" data-arg="billPays"><span class="aic info" aria-hidden="true">' + ic('qr', 22) + '</span><span class="grow"><span class="t1">Bill payments (live)</span><span class="t2">Who paid, who is short, tips</span></span>' + ic('chevron', 20) + '</button>' });
    }
    return items;
  };
  ACT.bqSetup = function () { if (!need('settings', 'Ask the owner or a manager.')) return; openSheet('bqSetup'); };
  SHEETS.bqSetup = function () {
    var on = !!(S.settings.billQr && S.settings.billQr.on);
    return { title: 'Bill QR with tips', body: '<form class="form" data-submit="bqSave" novalidate>' +
      '<p class="t2" style="margin:0">After each bill prints, a slip with that bill\u2019s own UPI QR prints under it. Customers pay any amount in any UPI app. Extra money is a tip for the captain; a short payment shows in red on <b>Bill payments (live)</b>.</p>' +
      '<p class="t2" style="margin:0">Razorpay must switch on <b>QR Codes</b> for your account first: ask Razorpay Support. Tips are kept apart from sales; confirm their treatment with your accountant.</p>' +
      '<label class="switchrow"><span class="grow"><span class="t1">Print a UPI QR with every bill</span></span><input type="checkbox" class="switch" id="bq-on"' + (on ? ' checked' : '') + '></label>' +
      '<button class="btn btn-primary block" type="submit">Save</button></form>' };
  };
  SUB.bqSave = function (form) {
    var on = form.querySelector('#bq-on').checked;
    S.settings.billQr = { on: on };
    persist([kvOp('settings'), auditOp('Bill QR with tips ' + (on ? 'turned on' : 'turned off'), '')]);
    closeSheet(true); render(); toast(on ? 'Every printed bill will get its own UPI QR.' : 'Bill QR turned off.');
  };

  // Print: the bill as before, then the "Scan to pay" slip.
  var printBillBq = printBill;
  printBill = function (o) {
    var r = printBillBq.apply(this, arguments);
    if (bqOn() && o && o.status === 'billed' && bqDue(o) >= 100) bqMake(o, true);
    return r;
  };
  function bqSlip(o, q) {
    var cap = q.captain ? esc(q.captain) : 'your captain';
    return '<div class="r-slip"><div class="r-center r-title">Scan to pay</div><div class="r-center">Bill ' + esc(o.invoiceNo || '') + ' \u00b7 ' + esc(whereOf(o)) + '</div>' +
      '<div class="r-center" style="margin:6px 0"><img alt="UPI QR" src="' + q.imageData + '" style="width:58mm;max-width:100%;image-rendering:pixelated"></div>' +
      '<div class="r-center" style="font-size:18px;font-weight:800">Bill total ' + money(q.billPaise) + '</div>' +
      '<div class="r-center">Pay in any UPI app. You can type a higher amount: the extra is a tip for ' + cap + '.</div></div>';
  }
  function bqMake(o, print) {
    UI.bqBusy = o.id;
    return olpCall({ action: 'bill_qr', company_id: olpCfg().companyId, bill_ref: o.id, invoice_no: o.invoiceNo || null, table: whereOf(o).slice(0, 40),
      captain_id: UI.user ? UI.user.id : null, captain_name: UI.user ? UI.user.name : '', amount_paise: bqDue(o) }, 'razorpay').then(function (q) {
      UI.bqBusy = null;
      UI.bqCache[o.id] = q; o.billQrId = q.id; o.billQrSeen = o.billQrSeen || {};
      saveOrder(o);
      if (print && q.imageData) printHtml(bqSlip(o, q), 'bill');
      else if (print) { openSheet('billQr', { orderId: o.id }); toast('The QR picture could not be printed. Show this screen to the customer.'); }
      return q;
    }).catch(function (e) { UI.bqBusy = null; toast('Bill printed without a UPI QR: ' + e.message); });
  }
  ACT.bqShow = function (el) { var id = el && el.dataset.arg; var o = id ? S.orders.filter(function (x) { return x.id === id; })[0] : curOrder(); if (o) openSheet('billQr', { orderId: o.id }); };
  SHEETS.billQr = function (a) {
    var o = S.orders.filter(function (x) { return x.id === a.orderId; })[0], q = o && UI.bqCache[o.id];
    if (!o) return { title: 'Bill QR', body: '' };
    if (!q) return { title: 'Bill QR', body: '<p class="t2">No QR for this bill yet.</p>' + (bqOn() && o.status === 'billed' ? '<button class="btn btn-primary block" data-act="bqRemake" data-arg="' + o.id + '">Make the QR</button>' : '') };
    return { title: 'Scan to pay \u00b7 ' + esc(whereOf(o)), body: '<div style="text-align:center">' + (q.imageData || q.imageUrl ? '<img alt="UPI QR" src="' + esc(q.imageData || q.imageUrl) + '" style="width:min(72vw,280px);background:#fff;padding:8px;border-radius:12px">' : '') +
      '<p class="t1" style="margin:8px 0 0">Bill total ' + money(q.billPaise) + '</p>' + bqStatusLine(q) + '</div>' +
      '<button class="btn btn-soft block" data-act="bqReprint" data-arg="' + o.id + '">Print the QR slip again</button>' };
  };
  ACT.bqRemake = function (el) { var o = S.orders.filter(function (x) { return x.id === el.dataset.arg; })[0]; if (o) bqMake(o, true).then(function () { renderSheet && renderSheet(); }); };
  ACT.bqReprint = function (el) { var o = S.orders.filter(function (x) { return x.id === el.dataset.arg; })[0], q = o && UI.bqCache[o.id]; if (o && q && q.imageData) printHtml(bqSlip(o, q), 'bill'); else if (o) bqMake(o, true); };

  function bqStatusLine(q) {
    if (q.status === 'paid') return '<p class="bq-line bq-paid">Paid ' + money(q.paidPaise) + (q.tipPaise > 0 ? ' \u00b7 <b>+' + money(q.tipPaise) + ' tip</b>' : '') + '</p>';
    if (q.status === 'partly_paid') return '<p class="bq-line bq-short">Paid ' + money(q.paidPaise) + ' | <b>' + money(q.duePaise) + ' STILL DUE</b></p>';
    if (q.status === 'closed') return '<p class="bq-line">Closed' + (q.closeReason ? ': ' + esc(q.closeReason) : '') + '</p>';
    return '<p class="bq-line bq-wait">Waiting for the customer to pay</p>';
  }

  // Payments from Razorpay go on the bill here (each once). The part above the bill is the tip (not on the bill).
  function bqApply(q) {
    var o = S.orders.filter(function (x) { return x.id === q.billRef; })[0];
    var prev = UI.bqCache[q.billRef]; UI.bqCache[q.billRef] = Object.assign({}, prev || {}, q, { imageData: (prev && prev.imageData) || q.imageData || null });
    var turned = prev && prev.status !== q.status ? q.status : (!prev && q.status === 'partly_paid' ? 'partly_paid' : null);
    if (turned === 'partly_paid' || (prev && prev.status === 'partly_paid' && q.status === 'partly_paid' && q.paidPaise !== prev.paidPaise)) bqAlarm(q);
    if (turned === 'paid') toast(q.table + ' paid ' + money(q.paidPaise) + (q.tipPaise ? ' (+' + money(q.tipPaise) + ' tip for ' + q.captain + ')' : '') + '.');
    if (!o || o.status === 'paid' || o.status === 'void' || o.status === 'cancelled') return Promise.resolve();
    var chain = Promise.resolve();
    (q.payments || []).forEach(function (p) {
      chain = chain.then(function () {
        if ((o.payments || []).some(function (x) { return x.gatewayId === p.id; })) return;
        var amt = Math.min(p.amountPaise, bqDue(o));
        if (amt <= 0) return;
        return recordPayment(o, 'upi', amt, { ref: p.id, gateway: 'razorpay', gatewayId: p.id, gwMethod: p.method || 'upi', gwMode: q.mode, system: true }).catch(function () {});
      });
    });
    return chain.then(function () {
      if (q.tipPaise > 0 && o.tipPaise !== q.tipPaise) { o.tipPaise = q.tipPaise; o.tipFor = q.captain; saveOrder(o, [auditOp('Tip received', money(q.tipPaise) + ' for ' + q.captain + ' on bill ' + (o.invoiceNo || '') + ' (' + whereOf(o) + ')', o)]); }
    });
  }
  window.__kiroBqApply = bqApply;  // tests
  function bqAlarm(q) {
    try { var ctx = kdAudioCtx(); if (ctx) { var t = ctx.currentTime + 0.02; kdBellStrike(ctx, t); kdBellStrike(ctx, t + 0.45); } } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate([300, 120, 300, 120, 600]); } catch (e) {}
    toast(q.table + ': paid ' + money(q.paidPaise) + ' | ' + money(q.duePaise) + ' STILL DUE');
  }

  // Live screen for captains and the counter.
  UI.bqMon = UI.bqMon || null;
  function bqPoll() {
    if (!bqOn()) return Promise.resolve();
    return olpCall({ action: 'bill_qr_monitor', company_id: olpCfg().companyId }, 'razorpay').then(function (m) {
      UI.bqMon = m; UI.bqMonAt = Date.now();
      var chain = Promise.resolve();
      (m.qrs || []).forEach(function (q) { chain = chain.then(function () { return bqApply(q); }); });
      return chain.then(function () { if (UI.screen === 'billPays') render(); });
    }).catch(function (e) { UI.bqErr = e.message; if (UI.screen === 'billPays') render(); });
  }
  window.__kiroBqPoll = bqPoll;
  // Every 5 s on the live screen; every 20 s elsewhere while any bill QR on this device is still waiting.
  setInterval(function () {
    if (!S.settings || !bqOn() || document.hidden) return;
    var waiting = S.orders.some(function (o) { return o.billQrId && o.status === 'billed'; });
    var t = Date.now(), last = UI.bqMonAt || 0;
    if (UI.screen === 'billPays' ? t - last >= 5000 : waiting && t - last >= 20000) bqPoll();
  }, 2500);

  SCREENS.billPays = function () {
    setTop('surface');
    var head = '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Bill payments</h1></div>';
    if (!bqOn()) return '<div class="screen">' + head + '<p class="t2">Turn on More \u2192 Shop \u2192 Bill QR with tips first.</p></div>';
    if (!UI.bqMon) { if (!UI.bqLoading) { UI.bqLoading = true; bqPoll().then(function () { UI.bqLoading = false; }); } return '<div class="screen">' + head + '<p class="t2" role="status">Loading\u2026</p></div>'; }
    var qrs = (UI.bqMon.qrs || []).filter(function (q) { return q.status !== 'closed' || Date.now() - Date.parse(q.updatedAt) < 3600000; });
    var rank = { partly_paid: 0, open: 1, paid: 2, closed: 3 };
    qrs.sort(function (a, b) { return (rank[a.status] - rank[b.status]) || (a.createdAt < b.createdAt ? 1 : -1); });
    var cards = qrs.length ? qrs.map(function (q) {
      var cls = q.status === 'partly_paid' ? 'bq-card bq-c-short' : q.status === 'paid' ? 'bq-card bq-c-paid' : q.status === 'open' ? 'bq-card bq-c-wait' : 'bq-card';
      // Status colours stay amber / red / green in every colour theme (owner spec 25 Dec 2026), so they are set here.
      var dark = document.documentElement.getAttribute('data-theme') === 'dark' || (!document.documentElement.getAttribute('data-theme') && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
      var C = q.status === 'partly_paid' ? (dark ? ['#4A110C', '#FF8A7D', '#FFE1DC'] : ['#FBDAD5', '#B42318', '#3B0905'])
        : q.status === 'paid' ? (dark ? ['#0C2A17', '#4CC677', '#D7F5E1'] : ['#DDF2E4', '#17803D', '#0B3D1D'])
        : q.status === 'open' ? (dark ? ['#2B1E06', '#E7A54A', '#F5D9A6'] : ['#FFF1D6', '#9A5A06', '#3D2600']) : null;
      var st = C ? ' style="background:' + C[0] + ' !important;border-color:' + C[1] + ' !important;color:' + C[2] + ' !important"' : '';
      var big = q.status === 'partly_paid' ? 'Paid ' + money(q.paidPaise) + ' | <span class="bq-due" style="color:' + (dark ? '#FF8A7D' : '#B42318') + '">' + money(q.duePaise) + ' STILL DUE</span>' : q.status === 'paid' ? 'Paid ' + money(q.paidPaise) : q.status === 'open' ? 'Waiting \u00b7 ' + money(q.billPaise) : 'Closed';
      return '<div class="' + cls + '"' + st + ' role="group" aria-label="' + esc(q.table) + ', ' + esc(q.status === 'partly_paid' ? 'partly paid' : q.status) + '"><div class="bq-top"><span class="bq-tbl">' + esc(q.table || 'Bill') + '</span>' +
        (q.tipPaise > 0 ? '<span class="bq-tip" style="background:#17803D !important;color:#fff !important">+' + money(q.tipPaise) + ' tip</span>' : '') + '</div>' +
        '<div class="bq-big">' + big + '</div><div class="bq-sub">Bill ' + esc(q.invoiceNo || '') + ' \u00b7 ' + money(q.billPaise) + (q.captain ? ' \u00b7 ' + esc(q.captain) : '') + '</div>' +
        (q.status === 'open' || q.status === 'partly_paid' ? '<div class="row" style="gap:8px;margin-top:8px"><button class="btn btn-soft btn-sm grow" data-act="bqShow" data-arg="' + esc(q.billRef) + '">Show QR</button><button class="btn btn-soft btn-sm grow" data-act="bqCloseAsk" data-arg="' + q.id + '">Paid another way</button></div>' : '') + '</div>';
    }).join('') : '<p class="empty">No bill QRs yet. They appear here when a bill is printed.</p>';
    var tips = {}; (UI.bqMon.tips || []).forEach(function (t) { var k = t.captain || 'No name'; tips[k] = (tips[k] || 0) + t.tipPaise; });
    var tipRows = Object.keys(tips).length ? Object.keys(tips).sort().map(function (k) { return '<div class="zs-row"><span class="zs-tx"><span class="zs-t">' + esc(k) + '</span></span><span class="zs-r tnum">' + money(tips[k]) + '</span></div>'; }).join('') : '<p class="t2" style="margin:0">No tips in the last 24 hours.</p>';
    var err = UI.bqErr ? '<p class="err" role="alert">' + esc(UI.bqErr) + '</p>' : '';
    UI.bqErr = null;
    return '<div class="screen">' + head + err + '<div class="bq-grid">' + cards + '</div>' +
      '<details class="card bq-tips"><summary class="t1">Tips today (last 24 hours)</summary><div class="zs">' + tipRows + '</div></details>' +
      '<p class="t2" style="margin:8px 2px">Checks every 5 seconds. A table stays busy until its bill is paid.</p></div>';
  };
  ACT.bqCloseAsk = function (el) {
    var id = el.dataset.arg;
    askPin('Closing a bill QR').then(function (ok) {
      if (!ok) return;
      openSheet('reason', { title: 'How did they pay?', button: 'Close the QR', quick: ['Paid the rest in cash', 'Paid by card', 'Paid on another UPI'],
        onDone: function (reason) {
          olpCall({ action: 'bill_qr_close', id: id, reason: reason }, 'razorpay').then(function () { toast('QR closed. Take the rest on the bill as usual.'); return bqPoll(); })
            .catch(function (e) { toast(e.message); });
        } });
    });
  };
