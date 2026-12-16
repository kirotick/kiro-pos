  // ---------- printing ----------
  function printHtml(html) {
    var pa = document.getElementById('print-area');
    pa.innerHTML = html;
    document.documentElement.style.setProperty('--paper', (S.settings.print.width || 80) + 'mm');
    try { window.print(); } catch (e) { toast('This screen can’t open printing. Open KIRO in its own browser tab to print.'); }
  }
  function rRow(a, b, cls) { return '<div class="r-row' + (cls ? ' ' + cls : '') + '"><span>' + a + '</span><span>' + b + '</span></div>'; }
  // Every reprinted slip ends with a big REPRINT mark at the bottom (owner request 6 Dec 2026).
  var REPRINT_MARK = '<div class="r-hr"></div><div class="r-reprint" style="text-align:center;font-size:30px;font-weight:900;letter-spacing:4px;line-height:1.1;border:3px solid #000;padding:6px 0;margin-top:6px">REPRINT</div>';
  function receiptHtml(o, copy) {
    var b = o.snapshot || billOf(o), sh = S.settings.shop, br = branchOf(o);
    // A branch can have its own address and GSTIN; they replace the main ones on that branch's bills.
    if (multiBranch()) sh = Object.assign({}, sh, { address: br.address || sh.address, gstin: br.gstin || sh.gstin });
    var h = '<div class="r-center r-big">' + esc(sh.name) + '</div>' + (multiBranch() ? '<div class="r-center r-bold">' + esc(br.name) + '</div>' : '');
    if (sh.legalName) h += '<div class="r-center">' + esc(sh.legalName) + '</div>';
    if (sh.address) h += '<div class="r-center">' + esc(sh.address) + '</div>';
    if (sh.phone) h += '<div class="r-center">Phone ' + esc(sh.phone) + '</div>';
    if (sh.gstin) h += '<div class="r-center">' + (isIN() ? 'GSTIN' : esc(ctry().taxId)) + ' ' + esc(sh.gstin) + '</div>';
    if (sh.fssai) h += '<div class="r-center">FSSAI Lic. No. ' + esc(sh.fssai) + '</div>';
    h += '<div class="r-hr"></div><div class="r-center r-bold">' + (b.docType === 'bill_of_supply' ? 'BILL OF SUPPLY' : !isIN() ? ctry().receipt : sh.gstin ? 'TAX INVOICE' : 'BILL') + (copy ? ' (DUPLICATE)' : '') + '</div>';
    if (b.docType === 'bill_of_supply') h += '<div class="r-center r-small">Composition taxable person, not eligible to collect tax on supplies</div>';
    if (o.token) h += '<div class="r-center r-big" style="font-size:22px;margin:4px 0">TOKEN ' + o.token + '</div>';
    h += rRow('Bill ' + esc(o.invoiceNo || '(not final)'), fmtDate(o.billedAt || nowIso()) + ' ' + fmtTime(o.billedAt || nowIso()));
    h += rRow(esc(whereOf(o)), o.customer.name ? esc(o.customer.name) : '');
    h += '<div class="r-hr"></div>';
    liveLines(o).forEach(function (l, i) {
      h += '<div>' + esc(lineTitle(l)) + (l.addons.length ? ' + ' + esc(l.addons.map(function (x) { return x.name; }).join(', ')) : '') + '</div>';
      h += rRow((l.unit === 'kg' ? E.qtyLabel(l) + ' @ ' + money(l.unitPricePaise) + '/kg' : l.qty + ' x ' + money(l.unitPricePaise + l.addons.reduce(function (s, x) { return s + x.pricePaise; }, 0))) + (l.hsn ? ' HSN ' + esc(l.hsn) : ''), money(b.lines[i].gross));
    });
    h += '<div class="r-hr"></div>' + rRow('Items', money(b.subtotal));
    if (b.discount) h += rRow('Discount', '-' + money(b.discount));
    if (b.largeBill && b.largeBill.paise) h += rRow('Convenience fee ' + E.percentLabel(b.largeBill.bp) + ' (bill above ' + moneyC(b.largeBill.above) + ')', money(b.largeBill.taxable != null ? b.largeBill.taxable : b.largeBill.paise));
    if (b.serviceCharge.taxable) h += rRow('Service charge ' + E.percentLabel(b.serviceCharge.bp) + ' (optional)', money(b.serviceCharge.taxable));
    if (b.taxRows.length) {
      h += rRow('Taxable value', money(b.taxable));
      var hasLiqR = isIN() && b.taxRows.some(function (t) { return t.code === 'VAT'; });
      b.taxRows.forEach(function (t) { h += rRow(esc(t.code) + ' ' + E.percentLabel(t.bp) + ' on ' + (hasLiqR ? (t.code === 'VAT' ? 'liquor ' : 'food ') : '') + money(t.taxable), money(t.paise)); });
      if (isIN() && b.taxRows.some(function (t) { return t.code === 'VAT'; })) h += '<div class="r-center r-small">Liquor is outside GST; state VAT is charged on it.</div>';
    }
    if (b.roundOff) h += rRow('Round off', (b.roundOff > 0 ? '+' : '-') + money(Math.abs(b.roundOff)));
    h += rRow('TOTAL', money(b.total), 'r-big');
    if (o.payments.length) {
      h += '<div class="r-hr"></div>';
      o.payments.forEach(function (p) { h += rRow('Paid by ' + payLabel(p), money(p.amountPaise)); if (p.method === 'upi') h += rRow('UPI reference', p.ref ? esc(p.ref) : 'none'); if (p.changePaise) h += rRow('Change given', money(p.changePaise)); });
    }
    h += receiptUpiQr(o, b);
    if (S.settings.print.footer) h += '<div class="r-hr"></div><div class="r-center">' + esc(S.settings.print.footer) + '</div>';
    if (copy) h += REPRINT_MARK;
    return h;
  }
  // UPI QR on the printed bill (owner request 3 Dec 2026). Printed whenever money is still owed on the bill
  // (not paid yet, part paid, or put on credit), for exactly that amount, so the customer scans the paper and pays.
  // A bill already fully paid gets no QR, so nobody pays twice. Needs the shop's UPI ID (More, UPI).
  // Owner 16 Dec 2026: the shop chooses (Payments → "UPI QR on printed bills"):
  //   owed  (default) – only when money is still owed, for that amount;
  //   every – every printed bill: owed bills get a QR for the amount owed; paid bills get the shop's plain UPI QR
  //           with no amount and the words "Already paid. Scan for your next visit", so nobody pays twice by mistake;
  //   never – no QR on paper.
  function qrPrintMode() { var m = (S.settings.pay || {}).qrPrint; return m === 'every' || m === 'never' ? m : 'owed'; }
  function receiptUpiQr(o, b) {
    var pay = S.settings.pay || {}, mode = qrPrintMode();
    if (mode === 'never' || !pay.upiId || !isIN() || o.status === 'void' || o.status === 'cancelled') return '';
    var st = E.paymentState(b.total, o.payments);
    var credit = (o.payments || []).reduce(function (s, p) { return s + (p.method === 'credit' ? p.amountPaise : 0); }, 0);
    var owed = st.due + credit;
    var name = pay.payeeName || S.settings.shop.name;
    if (owed <= 0) {
      if (mode !== 'every') return '';
      return '<div class="r-hr"></div><div class="r-qr"><div class="r-center r-bold">Already paid. Thank you</div>' +
        '<div class="r-qrimg">' + qrSvg(E.upiLink({ vpa: pay.upiId, name: name }), 120) + '</div>' +
        '<div class="r-center r-small">Scan to pay us by UPI on your next visit · ' + esc(name) + '</div><div class="r-center r-small">' + esc(pay.upiId) + '</div></div>';
    }
    var link = E.upiLink({ vpa: pay.upiId, name: name, amountPaise: owed, note: (o.invoiceNo ? 'Bill ' + o.invoiceNo : S.settings.shop.name.slice(0, 20) + ' ' + whereOf(o)) });
    return '<div class="r-hr"></div><div class="r-qr"><div class="r-center r-bold">Scan to pay ' + money(owed) + '</div>' +
      '<div class="r-qrimg">' + qrSvg(link, 150) + '</div>' +
      '<div class="r-center r-small">Any UPI app · ' + esc(name) + '</div><div class="r-center r-small">' + esc(pay.upiId) + '</div></div>';
  }
  function printBill(o) {
    var ops = finalizeOps(o);
    var copy = o.printCount > 0;
    o.printCount = (o.printCount || 0) + 1;
    ops.push(orderOp(o));
    if (copy) ops.push(auditOp('Bill reprinted', 'Bill ' + o.invoiceNo + ', copy ' + o.printCount, o));
    persist(ops);
    printHtml(receiptHtml(o, copy));
    render();
  }