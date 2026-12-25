  // ---------- printing ----------
  // kind: 'bill' | 'kot' | 'report'; sid: kitchen station for a KOT; prn: a printer chosen directly (test print).
  // The chosen printer sets the paper width and names the print job, so the print window shows which printer it is for.
  function printHtml(html, kind, sid, prn) {
    var pa = document.getElementById('print-area');
    pa.innerHTML = html;
    var p = prn || (typeof printerFor === 'function' ? printerFor(kind || 'report', sid) : null);
    document.documentElement.style.setProperty('--paper', ((p && p.width) || S.settings.print.width || 80) + 'mm');
    var title = document.title;
    if (p) document.title = 'KIRO – ' + p.name + (p.area ? ' (' + p.area + ')' : '');
    var ok = true;
    try { window.print(); } catch (e) { ok = false; toast('This screen can’t open printing. Open KIRO in its own browser tab to print.'); }
    document.title = title;
    if (ok && p && printers().length > 1) toast('Sent to ' + p.name + (p.area ? ' (' + p.area + ')' : '') + '.');
    return ok;
  }
  function rRow(a, b, cls) { return '<div class="r-row' + (cls ? ' ' + cls : '') + '"><span>' + a + '</span><span>' + b + '</span></div>'; }
  // Every reprinted slip ends with a big REPRINT mark at the bottom (owner request 6 Dec 2026).
  var REPRINT_MARK = '<div class="r-hr"></div><div class="r-reprint" style="text-align:center;font-size:30px;font-weight:900;letter-spacing:4px;line-height:1.1;border:3px solid #000;padding:6px 0;margin-top:6px">REPRINT</div>';
  // Amount in words on the bill (owner request 18 Dec 2026), the Indian way: lakh and crore.
  // Works on whole paise (integers); used only for the printed text, never for maths.
  var W1 = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  var W10 = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function words99(n) { return n < 20 ? W1[n] : W10[Math.floor(n / 10)] + (n % 10 ? ' ' + W1[n % 10] : ''); }
  function words999(n) { var h = Math.floor(n / 100), r = n % 100; return (h ? W1[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? words99(r) : ''); }
  function wordsIN(n) {
    if (!n) return 'Zero';
    var cr = Math.floor(n / 10000000), lk = Math.floor(n / 100000) % 100, th = Math.floor(n / 1000) % 100, rest = n % 1000, out = [];
    if (cr) out.push(wordsIN(cr) + ' Crore');
    if (lk) out.push(words99(lk) + ' Lakh');
    if (th) out.push(words99(th) + ' Thousand');
    if (rest) out.push(words999(rest));
    return out.join(' ');
  }
  function amountInWords(paise) {
    var r = Math.floor(Math.abs(paise) / 100), ps = Math.abs(paise) % 100;
    return 'Rupees ' + wordsIN(r) + (ps ? ' and ' + words99(ps) + ' Paise' : '') + ' Only';
  }
  // The printed bill (layout and words rewritten 18 Dec 2026 at the owner's request: "the best text").
  // Same numbers as before; every figure still comes from the one bill calculation (b).
  function receiptHtml(o, copy) {
    var b = o.snapshot || billOf(o), sh = S.settings.shop, br = branchOf(o);
    // A branch can have its own address and GSTIN; they replace the main ones on that branch's bills.
    if (multiBranch()) sh = Object.assign({}, sh, { address: br.address || sh.address, gstin: br.gstin || sh.gstin });
    var when = o.billedAt || nowIso();
    // Bill design (owner 21 Dec 2026): each part below can be switched off in Settings → Bill design, except what a
    // GST tax invoice must show (bdOn keeps those on for a shop with a GSTIN).
    var h = bdTop() + '<div class="r-center r-shop">' + esc(sh.name) + '</div>' + (multiBranch() ? '<div class="r-center r-bold">' + esc(br.name) + '</div>' : '');
    if (sh.legalName && bdOn('legal')) h += '<div class="r-center">' + esc(sh.legalName) + '</div>';
    if (sh.address && bdOn('address')) h += '<div class="r-center">' + esc(sh.address) + '</div>';
    if (sh.phone && bdOn('phone')) h += '<div class="r-center">Phone: ' + esc(sh.phone) + '</div>';
    if (sh.gstin && bdOn('gstin')) h += '<div class="r-center">' + (isIN() ? 'GSTIN' : esc(ctry().taxId)) + ': ' + esc(sh.gstin) + '</div>';
    if (sh.fssai && bdOn('fssai')) h += '<div class="r-center">FSSAI Lic. No.: ' + esc(sh.fssai) + '</div>';
    h += '<div class="r-hr"></div><div class="r-center r-title">' + (b.docType === 'bill_of_supply' ? 'BILL OF SUPPLY' : !isIN() ? ctry().receipt : sh.gstin ? 'TAX INVOICE' : 'BILL') + (copy ? ' (DUPLICATE)' : '') + '</div>';
    if (b.docType === 'bill_of_supply') h += '<div class="r-center r-small">Composition taxable person, not eligible to collect tax on supplies</div>';
    if (o.token) h += '<div class="r-center r-token">TOKEN ' + o.token + '</div>';
    h += bdLines('header') + '<div class="r-hr"></div>';
    h += rRow('Bill No: <b>' + esc(o.invoiceNo || '(not final)') + '</b>', 'Date: ' + fmtDate(when));
    h += rRow(bdOn('where') ? esc(whereOf(o)) : '', 'Time: ' + fmtTime(when));
    if (o.customer && (o.customer.name || o.customer.phone) && bdOn('customer')) h += rRow('Customer: ' + esc(o.customer.name || ''), o.customer.phone ? esc(o.customer.phone) : '');
    // Items as a table: Item | Qty | Rate | Amount
    // 58 mm paper has no room for a Rate column: Item | Qty | Amount there.
    var pw = billPaperMm(), narrow = pw <= 58 || !bdOn('rate');
    h += '<div class="r-hr"></div><div class="r-it r-ith' + (narrow ? ' r-n' : '') + '"><span>Item</span><span>Qty</span>' + (narrow ? '' : '<span>Rate</span>') + '<span>Amount</span></div><div class="r-hr r-hr-s"></div>';
    var qtyTotal = 0, lines = liveLines(o);
    lines.forEach(function (l, i) {
      var rate = l.unitPricePaise + l.addons.reduce(function (s, x) { return s + x.pricePaise; }, 0);
      var kg = l.unit === 'kg';
      if (!kg) qtyTotal += l.qty;
      h += '<div class="r-it' + (narrow ? ' r-n' : '') + '"><span>' + esc(lineTitle(l)) + (l.addons.length && bdOn('addons') ? '<span class="r-add">+ ' + esc(l.addons.map(function (x) { return x.name; }).join(', ')) + '</span>' : '') + '</span>' +
        '<span>' + (kg ? esc(E.qtyLabel(l)) : l.qty) + '</span>' + (narrow ? '' : '<span>' + money(rate) + (kg ? '/kg' : '') + '</span>') + '<span>' + money(b.lines[i].gross) + '</span></div>';
    });
    h += '<div class="r-hr"></div>' + rRow('Sub Total <span class="r-small">(' + plural(lines.length, 'item', 'items') + (qtyTotal && bdOn('qtyTotal') ? ', qty ' + qtyTotal : '') + ')</span>', money(b.subtotal));
    if (b.discount) h += rRow('Discount', '-' + money(b.discount));
    if (b.largeBill && b.largeBill.paise) h += rRow('Convenience fee ' + E.percentLabel(b.largeBill.bp) + ' (bill above ' + moneyC(b.largeBill.above) + ')', money(b.largeBill.taxable != null ? b.largeBill.taxable : b.largeBill.paise));
    if (b.serviceCharge.taxable) h += rRow('Service charge ' + E.percentLabel(b.serviceCharge.bp) + ' (optional)', money(b.serviceCharge.taxable));
    if (b.taxRows.length && bdOn('taxBreak')) {
      h += rRow('Taxable value', money(b.taxable));
      var hasLiqR = isIN() && b.taxRows.some(function (t) { return t.code === 'VAT'; });
      b.taxRows.forEach(function (t) { h += rRow(esc(t.code) + ' @ ' + E.percentLabel(t.bp) + (hasLiqR ? (t.code === 'VAT' ? ' on liquor' : ' on food') : ''), money(t.paise)); });
      if (hasLiqR) h += '<div class="r-center r-small">Liquor is outside GST; state VAT is charged on it.</div>';
    }
    if (b.roundOff) h += rRow('Round off', (b.roundOff > 0 ? '+' : '-') + money(Math.abs(b.roundOff)));
    h += '<div class="r-total">' + rRow('GRAND TOTAL', money(b.total)) + '</div>';
    if (isIN() && b.total > 0 && bdOn('words')) h += '<div class="r-words">' + esc(amountInWords(b.total)) + '</div>';
    if (b.discount && bdOn('saved')) h += '<div class="r-center r-bold">You saved ' + money(b.discount) + ' on this bill</div>';
    if (o.payments.length && bdOn('payments')) {
      h += '<div class="r-hr"></div>';
      o.payments.forEach(function (p) { h += rRow('Paid by ' + payLabel(p), money(p.amountPaise)); if (p.method === 'upi' && bdOn('upiRef')) h += rRow('UPI Ref. No.', p.ref ? esc(p.ref) : 'none'); if (p.changePaise) h += rRow('Change returned', money(p.changePaise)); });
      var stR = E.paymentState(b.total, o.payments);
      if (stR.due > 0) h += rRow('<b>Balance due</b>', '<b>' + money(stR.due) + '</b>');
    }
    h += receiptUpiQr(o, b);
    h += receiptTipQr(o);
    h += '<div class="r-hr"></div>';
    if (S.settings.print.footer) h += '<div class="r-center r-thanks">' + esc(S.settings.print.footer) + '</div>';
    h += bdLines('footer');
    if (bdOn('computerLine')) h += '<div class="r-center r-small">This is a computer-generated bill.</div>';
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
  function qrPrintMode() { var m = (S.settings.pay || {}).qrPrint; return m === 'owed' || m === 'never' ? m : 'every'; }  // old single setting, read only for shops that saved it
  // Three switches (owner 18 Dec 2026). A shop that saved the old setting keeps what it chose.
  function payQrOn() { var p = S.settings.pay || {}; return p.payQr != null ? !!p.payQr : qrPrintMode() !== 'never'; }
  function shopQrOn() { var p = S.settings.pay || {}; return p.shopQr != null ? !!p.shopQr : qrPrintMode() === 'every'; }
  function tipsOn() { return !!(S.settings.pay || {}).tips; }
  // Who a bill's tip goes to: the person picked on the bill (if they have a tip UPI ID), else the team tip UPI ID.
  function tipTarget(o) {
    var p = S.settings.pay || {};
    var st = o && o.tipTo ? (S.staff || []).filter(function (x) { return x.id === o.tipTo; })[0] : null;
    if (o && o.tipTo === 'none') return null;
    if (st && st.tipUpi && E.valid.vpa(st.tipUpi)) return { vpa: st.tipUpi, name: st.name, who: st.name };
    if (p.tipUpi && E.valid.vpa(p.tipUpi)) return { vpa: p.tipUpi, name: (S.settings.shop.name || '') + ' team', who: 'our team' };
    return null;
  }
  function receiptTipQr(o) {
    if (!tipsOn() || !isIN() || o.status === 'void' || o.status === 'cancelled') return '';
    var t = tipTarget(o);
    if (!t) return '';
    return '<div class="r-hr"></div><div class="r-qr r-tipqr"><div class="r-center r-bold">Happy with the service?</div>' +
      '<div class="r-center r-small">Tip ' + esc(t.who) + ' by UPI. Optional, any amount you like.</div>' +
      '<div class="r-qrimg r-qrsm">' + qrSvg(E.upiLink({ vpa: t.vpa, name: t.name.slice(0, 40), note: 'Tip' }), 110).replace('aria-label="UPI QR code"', 'aria-label="Tip QR code"') + '</div>' +
      '<div class="r-center r-small">Tip to: ' + esc(t.name) + ' · ' + esc(t.vpa) + '</div>' +
      '<div class="r-center r-small">This is separate from the bill amount.</div></div>';
  }
  // Paid bills (owner request 18 Dec 2026): the QR opens KIRO's shop card page with the shop's name, phone and Google link,
  // not a UPI code, so a customer who already paid is never asked for money again.
  // The details ride after "#" in the link, so they never reach any server; the page shows them with plain text only.
  var KIRO_SHOP_PAGE = 'https://kiro-pos.netlify.app/shop/';
  function googleLinkOk(u) {
    var m = /^https:\/\/([a-z0-9.-]+)(\/[^\s<>"']*)?$/i.exec(String(u || ''));
    if (!m || u.length > 300) return false;
    var h = m[1].toLowerCase();
    return /^(maps\.app\.goo\.gl|goo\.gl|g\.page|g\.co|(maps\.|www\.|business\.|search\.)?google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2}))$/.test(h);
  }
  function shopCardLink() {
    var sh = S.settings.shop || {}, q = [];
    q.push('n=' + encodeURIComponent(String(sh.name || '').slice(0, 60)));
    var ph = String(sh.phone || '').replace(/[^0-9+]/g, '');
    if (ph) q.push('p=' + encodeURIComponent((ph.charAt(0) === '+' ? ph : (isIN() && ph.length === 10 ? '+91' + ph : ph)).slice(0, 16)));
    if (sh.googleUrl && googleLinkOk(sh.googleUrl)) q.push('g=' + encodeURIComponent(sh.googleUrl));
    var city = String(sh.city || '').slice(0, 40);
    if (city) q.push('c=' + encodeURIComponent(city));
    return KIRO_SHOP_PAGE + '#' + q.join('&');
  }
  function receiptUpiQr(o, b) {
    var pay = S.settings.pay || {}, mode = qrPrintMode(), sh = S.settings.shop || {};
    if (o.status === 'void' || o.status === 'cancelled') return '';
    var st = E.paymentState(b.total, o.payments);
    var credit = (o.payments || []).reduce(function (s, p) { return s + (p.method === 'credit' ? p.amountPaise : 0); }, 0);
    var owed = st.due + credit;
    var name = pay.payeeName || sh.name;
    if (owed <= 0) {
      if (!shopQrOn()) return '';
      var hasG = !!(sh.googleUrl && googleLinkOk(sh.googleUrl));
      return '<div class="r-hr"></div><div class="r-qr r-shopqr"><div class="r-center r-bold">Thank you! Bill paid in full.</div>' +
        '<div class="r-qrimg">' + qrSvg(shopCardLink(), 120).replace('aria-label="UPI QR code"', 'aria-label="Shop QR code"') + '</div>' +
        '<div class="r-center r-small">Scan to save our contact' + (hasG ? ' and find us on Google' : '') + '.</div>' +
        '<div class="r-center r-small">' + esc(sh.name) + (sh.phone ? ' · ' + esc(sh.phone) : '') + '</div></div>';
    }
    if (!payQrOn() || !pay.upiId || !isIN()) return '';
    var link = E.upiLink({ vpa: pay.upiId, name: name, amountPaise: owed, note: (o.invoiceNo ? 'Bill ' + o.invoiceNo : sh.name.slice(0, 20) + ' ' + whereOf(o)) });
    return '<div class="r-hr"></div><div class="r-qr"><div class="r-center r-qrh">SCAN &amp; PAY</div><div class="r-center r-bold">Scan to pay ' + money(owed) + '</div>' +
      '<div class="r-qrimg">' + qrSvg(link, 150) + '</div>' +
      '<div class="r-center r-small">Open any UPI app (PhonePe, Google Pay, Paytm, BHIM), scan, and the amount fills in.</div>' +
      '<div class="r-center r-small">Pay to: ' + esc(name) + ' · ' + esc(pay.upiId) + '</div></div>';
  }
  function printBill(o) {
    var ops = finalizeOps(o);
    var copy = o.printCount > 0;
    o.printCount = (o.printCount || 0) + 1;
    ops.push(orderOp(o));
    if (copy) ops.push(auditOp('Bill reprinted', 'Bill ' + o.invoiceNo + ', copy ' + o.printCount, o));
    persist(ops);
    printHtml(receiptHtml(o, copy), 'bill');
    render();
  }