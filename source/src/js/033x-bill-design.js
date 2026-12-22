  // ---------- Bill design (owner 21 Dec 2026) ----------
  // "A proper billing option: fix the bill size, choose what is on my bill, or use my own bill design exactly as it is."
  // Settings → Bill design. Everything is stored in S.settings.print.design:
  //   paper: '58' | '80' | 'a5' | 'a4' | 'custom', customMm, font: 's' | 'm' | 'l', show: { part: true/false },
  //   logo (small black-and-white PNG as a data: link), header / footer (extra lines), tpl: { on, html } (own design).
  // What a GST tax invoice must carry stays on for a shop with a GSTIN, and an own design must include those details.
  var BD_PARTS = [
    ['top', 'Top of the bill', [['logo', 'Logo'], ['legal', 'Registered business name'], ['address', 'Address'], ['phone', 'Phone number'], ['gstin', 'GSTIN'], ['fssai', 'FSSAI licence number']]],
    ['details', 'Bill details', [['where', 'Table or order type'], ['customer', 'Customer name and phone']]],
    ['items', 'Items', [['rate', 'Rate column (price of one)'], ['addons', 'Add-ons under each dish'], ['qtyTotal', 'Total quantity']]],
    ['totals', 'Totals', [['taxBreak', 'Tax lines (taxable value, CGST, SGST)'], ['words', 'Amount in words'], ['saved', '“You saved” line']]],
    ['paid', 'Payment', [['payments', 'How it was paid'], ['upiRef', 'UPI reference number']]],
    ['end', 'Bottom of the bill', [['computerLine', '“This is a computer-generated bill.”']]]
  ];
  var BD_PAPERS = [['58', '58 mm', 'Small thermal roll'], ['80', '80 mm', 'Standard thermal roll'], ['a5', 'A5', 'Half page'], ['a4', 'A4', 'Full page'], ['custom', 'Other width', 'Type the width in mm']];
  var BD_FONTS = [['s', 'Small'], ['m', 'Normal'], ['l', 'Large']];
  function bdCfg() {
    var p = S.settings.print || (S.settings.print = { width: 80, footer: '' });
    if (!p.design || typeof p.design !== 'object') p.design = {};
    if (!p.design.show || typeof p.design.show !== 'object') p.design.show = {};
    return p.design;
  }
  function bdGst() { var sh = S.settings.shop || {}; return isIN() && !!String(sh.gstin || '').trim(); }
  function bdRegular() { return ((S.settings.tax || {}).regime || 'regular') !== 'composition'; }
  // A GST tax invoice must show the seller's name, address and GSTIN, the bill number and date, and the tax charged.
  function bdLocked(k) { return bdGst() && (k === 'address' || k === 'gstin' || (k === 'taxBreak' && bdRegular())); }
  function bdOn(k) {
    if (bdLocked(k)) return true;
    var v = bdCfg().show[k];
    return v == null ? true : !!v;
  }
  function billPaperMm() {
    var d = bdCfg(), p = d.paper;
    if (p === '58') return 58;
    if (p === '80') return 80;
    if (p === 'a5') return 148;
    if (p === 'a4') return 210;
    if (p === 'custom') { var n = Math.round(Number(d.customMm)); return n >= 40 && n <= 216 ? n : 80; }
    var prn = typeof printerFor === 'function' ? printerFor('bill') : null;
    return (prn && prn.width) || (S.settings.print && S.settings.print.width) || 80;
  }
  function bdPage() { var d = bdCfg(); return d.paper === 'a4' || d.paper === 'a5' ? d.paper : ''; }
  function bdLogoOk(u) { return typeof u === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(u) && u.length <= 90000; }
  // The logo has a fixed size on the bill (so the WhatsApp picture can lay it out at once) and one decoded copy kept ready.
  var BD_LOGO = { src: '', img: null };
  function bdLogoImg() {
    var d = bdCfg();
    if (!d.logo || !bdLogoOk(d.logo)) return null;
    if (BD_LOGO.src !== d.logo) { BD_LOGO.src = d.logo; BD_LOGO.img = new Image(); BD_LOGO.img.src = d.logo; }
    return BD_LOGO.img;
  }
  function bdLogoSize() { var d = bdCfg(), w = d.logoW || 360, h = d.logoH || 120, H = Math.min(64, h), W = Math.round(w * H / h); if (W > 220) { H = Math.round(H * 220 / W); W = 220; } return [W, H]; }
  function bdTop() {
    var d = bdCfg();
    if (!(d.logo && bdLogoOk(d.logo) && bdOn('logo'))) return '';
    bdLogoImg(); var z = bdLogoSize();
    return '<div class="r-center r-logo"><img src="' + d.logo + '" alt="" width="' + z[0] + '" height="' + z[1] + '" style="width:' + z[0] + 'px;height:' + z[1] + 'px"></div>';
  }
  function bdLines(where) {
    var t = String(bdCfg()[where] || '').trim();
    if (!t) return '';
    return t.split(/\r?\n/).slice(0, 6).map(function (x) { return '<div class="r-center' + (where === 'footer' ? ' r-small' : '') + '">' + esc(x.slice(0, 80)) + '</div>'; }).join('');
  }

  // The printer page: thermal rolls are as wide as the paper; A4 and A5 print as a page with margins.
  var bdBasePrint = printHtml;
  printHtml = function (html, kind, sid, prn) {
    var st = document.getElementById('bd-page-style');
    if (!st) { st = document.createElement('style'); st.id = 'bd-page-style'; document.head.appendChild(st); }
    var pg = kind === 'bill' ? bdPage() : '';
    st.textContent = pg ? '@media print { @page { size: ' + pg.toUpperCase() + '; margin: 10mm; } #print-area { width: auto !important; max-width: 100% !important; } }' : '';
    if (kind === 'bill' && !pg) {
      // Same as before, but the bill's own paper width (Bill design) wins over the printer's.
      var mm = billPaperMm();
      st.textContent = '@media print { #print-area { width: ' + mm + 'mm !important; } }';
    }
    return bdBasePrint(html, kind, sid, prn);
  };

  // Every bill (printed, PDF, picture for WhatsApp) goes through here: KIRO's layout with the chosen parts and size,
  // or the shop's own design.
  var bdBaseReceipt = receiptHtml;
  receiptHtml = function (o, copy) {
    var d = bdCfg(), cls = 'bd bd-fs-' + (d.font === 's' || d.font === 'l' ? d.font : 'm') + (bdPage() ? ' bd-page' : '');
    if (d.tpl && d.tpl.on && d.tpl.html) {
      try { return '<div class="' + cls + ' bd-tpl">' + bdFill(d.tpl.html, o, copy) + (copy ? REPRINT_MARK : '') + '</div>'; } catch (e) { /* a broken design falls back to KIRO's bill, never no bill */ }
    }
    return '<div class="' + cls + '">' + bdBaseReceipt(o, copy) + '</div>';
  };

  // ----- Own design: the shop's HTML with {{placeholders}} filled from the same bill numbers -----
  var BD_KEYS = [
    ['shop_name', 'Shop name'], ['legal_name', 'Registered business name'], ['address', 'Address'], ['phone', 'Phone'], ['gstin', 'GSTIN'], ['fssai', 'FSSAI number'], ['logo', 'Logo picture'],
    ['bill_title', 'TAX INVOICE / BILL OF SUPPLY / BILL'], ['bill_no', 'Bill number'], ['date', 'Date'], ['time', 'Time'], ['table', 'Table or order type'], ['token', 'Token number'],
    ['customer_name', 'Customer name'], ['customer_phone', 'Customer phone'], ['items', 'Item rows (a table)'], ['item_count', 'Number of items'],
    ['subtotal', 'Sub total'], ['discount', 'Discount'], ['taxable', 'Taxable value'], ['taxes', 'Tax lines (a table)'], ['round_off', 'Round off'],
    ['total', 'Grand total'], ['total_words', 'Total in words'], ['payments', 'Payment lines (a table)'], ['balance_due', 'Balance still to pay'],
    ['upi_qr', 'UPI QR to pay'], ['footer', 'Last line (thank-you)']
  ];
  var BD_NEED_GST = ['shop_name', 'address', 'gstin', 'bill_no', 'date', 'items', 'total'];
  function bdNeeded() { return !bdGst() ? ['shop_name', 'bill_no', 'date', 'items', 'total'] : BD_NEED_GST.concat(bdRegular() ? ['taxes'] : ['bill_title']); }
  function bdMissing(html) { return bdNeeded().filter(function (k) { return html.indexOf('{{' + k + '}}') < 0; }); }
  function bdFill(html, o, copy) {
    var b = o.snapshot || billOf(o), sh = S.settings.shop || {}, br = branchOf(o), when = o.billedAt || nowIso();
    if (multiBranch()) sh = Object.assign({}, sh, { address: br.address || sh.address, gstin: br.gstin || sh.gstin });
    var lines = liveLines(o), d = bdCfg();
    var items = '<table class="bd-items"><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>' + lines.map(function (l, i) {
      var rate = l.unitPricePaise + l.addons.reduce(function (s, x) { return s + x.pricePaise; }, 0), kg = l.unit === 'kg';
      return '<tr><td>' + esc(lineTitle(l)) + (l.addons.length ? '<br><small>+ ' + esc(l.addons.map(function (x) { return x.name; }).join(', ')) + '</small>' : '') + '</td><td>' + (kg ? esc(E.qtyLabel(l)) : l.qty) + '</td><td>' + money(rate) + (kg ? '/kg' : '') + '</td><td>' + money(b.lines[i].gross) + '</td></tr>';
    }).join('') + '</tbody></table>';
    var taxes = b.taxRows.length ? '<table class="bd-taxes"><tbody>' + b.taxRows.map(function (t) { return '<tr><td>' + esc(t.code) + ' @ ' + E.percentLabel(t.bp) + '</td><td>' + money(t.paise) + '</td></tr>'; }).join('') + '</tbody></table>' : '';
    var st = E.paymentState(b.total, o.payments);
    var pays = o.payments.length ? '<table class="bd-pays"><tbody>' + o.payments.map(function (p) { return '<tr><td>Paid by ' + payLabel(p) + (p.method === 'upi' && p.ref ? ' (Ref. ' + esc(p.ref) + ')' : '') + '</td><td>' + money(p.amountPaise) + '</td></tr>'; }).join('') + '</tbody></table>' : '';
    var v = {
      shop_name: esc(sh.name || ''), legal_name: esc(sh.legalName || ''), address: esc(sh.address || ''), phone: esc(sh.phone || ''), gstin: esc(sh.gstin || ''), fssai: esc(sh.fssai || ''),
      logo: d.logo && bdLogoOk(d.logo) ? '<img class="bd-logo" src="' + d.logo + '" alt="">' : '',
      bill_title: (b.docType === 'bill_of_supply' ? 'BILL OF SUPPLY' : !isIN() ? esc(ctry().receipt) : sh.gstin ? 'TAX INVOICE' : 'BILL') + (copy ? ' (DUPLICATE)' : ''),
      bill_no: esc(o.invoiceNo || '(not final)'), date: fmtDate(when), time: fmtTime(when), table: esc(whereOf(o)), token: o.token ? String(o.token) : '',
      customer_name: esc((o.customer && o.customer.name) || ''), customer_phone: esc((o.customer && o.customer.phone) || ''),
      items: items, item_count: String(lines.length), subtotal: money(b.subtotal), discount: b.discount ? '-' + money(b.discount) : '', taxable: money(b.taxable), taxes: taxes,
      round_off: b.roundOff ? (b.roundOff > 0 ? '+' : '-') + money(Math.abs(b.roundOff)) : '', total: money(b.total), total_words: isIN() && b.total > 0 ? esc(amountInWords(b.total)) : '',
      payments: pays, balance_due: st.due > 0 ? money(st.due) : '', upi_qr: receiptUpiQr(o, b), footer: esc((S.settings.print || {}).footer || '')
    };
    return bdClean(html).replace(/\{\{\s*([a-z_]+)\s*\}\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(v, k) ? v[k] : ''; });
  }
  // The shop's design is treated as untrusted text: no scripts, no event handlers, no outside files or links
  // (a bill must print the same with no internet), and its styles only reach the bill, never the app around it.
  function bdClean(html) {
    var doc = new DOMParser().parseFromString('<div id="bd-root">' + String(html || '') + '</div>', 'text/html'), root = doc.getElementById('bd-root');
    if (!root) return '';
    root.querySelectorAll('script,iframe,frame,frameset,object,embed,applet,link,meta,base,form,input,button,textarea,select,option,audio,video,source,track,canvas,template,portal,noscript').forEach(function (e) { e.remove(); });
    root.querySelectorAll('style').forEach(function (e) { var css = bdScopeCss(e.textContent || ''); if (css) e.textContent = css; else e.remove(); });
    root.querySelectorAll('*').forEach(function (e) {
      Array.prototype.slice.call(e.attributes).forEach(function (a) {
        var n = a.name.toLowerCase(), val = a.value || '';
        if (n.indexOf('on') === 0 || n === 'srcdoc' || n === 'formaction' || n === 'action' || n === 'srcset' || n === 'ping') return e.removeAttribute(a.name);
        if (n === 'src' || n === 'href' || n === 'xlink:href' || n === 'background' || n === 'poster') { if (!/^data:image\/(png|jpeg|gif|webp);base64,/i.test(val.trim())) e.removeAttribute(a.name); return; }
        if (n === 'style' && /url\s*\(|expression\s*\(|@import|behavior\s*:|-moz-binding/i.test(val)) e.removeAttribute(a.name);
      });
    });
    return root.innerHTML;
  }
  function bdScopeCss(css) {
    if (/@import|url\s*\(|expression\s*\(|behavior\s*:|-moz-binding/i.test(css)) css = css.replace(/@import[^;]*;?/gi, '').replace(/url\s*\([^)]*\)/gi, 'none').replace(/expression\s*\(/gi, '(').replace(/behavior\s*:|-moz-binding/gi, 'x-');
    var out = [];
    var walk = function (rules, wrapMedia) {
      Array.prototype.forEach.call(rules, function (r) {
        if (r.type === 1) {
          var sel = r.selectorText.split(',').map(function (x) { x = x.trim(); return x === 'body' || x === 'html' || x === ':root' ? '#print-area .bd-tpl' : '#print-area .bd-tpl ' + x.replace(/^(html|body)\s+/, ''); }).join(', ');
          out.push((wrapMedia ? wrapMedia + '{' : '') + sel + '{' + r.style.cssText + '}' + (wrapMedia ? '}' : ''));
        } else if (r.type === 4 && !wrapMedia) walk(r.cssRules, '@media ' + r.media.mediaText);
      });
    };
    try { var sh = new CSSStyleSheet(); sh.replaceSync(css); walk(sh.cssRules, ''); } catch (e) { return ''; }
    return out.join('\n');
  }
  var BD_SAMPLE = '<style>\n  .head { text-align: center; }\n  .name { font-size: 20px; font-weight: 800; }\n  .bd-items { width: 100%; border-collapse: collapse; }\n  .bd-items th, .bd-items td { text-align: right; padding: 2px 0; }\n  .bd-items th:first-child, .bd-items td:first-child { text-align: left; }\n  .bd-items thead { border-bottom: 1px dashed #000; }\n  .total { font-size: 18px; font-weight: 900; display: flex; justify-content: space-between; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 4px 0; }\n  .bd-taxes, .bd-pays { width: 100%; } .bd-taxes td:last-child, .bd-pays td:last-child { text-align: right; }\n</style>\n<div class="head">\n  {{logo}}\n  <div class="name">{{shop_name}}</div>\n  <div>{{address}}</div>\n  <div>Phone: {{phone}}</div>\n  <div>GSTIN: {{gstin}}</div>\n  <b>{{bill_title}}</b>\n</div>\n<p>Bill No: <b>{{bill_no}}</b> &nbsp; {{date}} {{time}}<br>{{table}} {{customer_name}}</p>\n{{items}}\n<p>Sub total: {{subtotal}}</p>\n{{taxes}}\n<div class="total"><span>TOTAL</span><span>{{total}}</span></div>\n<p><i>{{total_words}}</i></p>\n{{payments}}\n{{upi_qr}}\n<p class="head">{{footer}}</p>\n';

  // ----- A sample bill for the preview: the shop's own dishes, never saved -----
  function bdSampleOrder() {
    var its = (S.items || []).filter(function (i) { return i.active !== false && !i.liquor; }).slice(0, 3);
    if (!its.length) its = [{ id: 'x1', name: 'Masala Dosa', pricePaise: 12000, taxRateId: (S.taxRates[0] || {}).id, foodType: 'veg', soldBy: 'unit', variants: [], addons: [] }, { id: 'x2', name: 'Filter Coffee', pricePaise: 4000, taxRateId: (S.taxRates[0] || {}).id, foodType: 'veg', soldBy: 'unit', variants: [], addons: [] }];
    var o = { id: 'bd-sample', type: 'dine_in', tableId: (S.tables[0] || {}).id || null, status: 'paid', lines: [], payments: [], invoiceNo: 'A-0042', billedAt: nowIso(), customer: { name: 'Ravi', phone: '98xxxxxx10' }, branchId: (typeof curBranch === 'function' ? curBranch().id : undefined) };
    its.forEach(function (it, i) {
      var rate = (S.taxRates || []).filter(function (r) { return r.id === it.taxRateId; })[0] || (S.taxRates || [])[0] || { id: '', name: '', components: [] };
      o.lines.push({ id: 'bdl' + i, itemId: it.id, name: it.name, variant: '', foodType: it.foodType, unitPricePaise: it.pricePaise, unit: it.soldBy === 'weight' ? 'kg' : 'pc', addons: [], qty: i === 0 ? 2 : 1,
        taxRateId: rate.id, taxRateName: rate.name, taxComponents: (rate.components || []).map(function (c) { return { code: c.code, bp: c.bp }; }), note: '', kotNo: 1, addedAt: nowIso() });
    });
    try { var b = billOf(o); o.payments = [{ id: 'bdp', method: 'upi', amountPaise: b.total, ref: '512345678901', at: nowIso() }]; } catch (e) {}
    return o;
  }
  function bdPreview() {
    var html;
    try { html = receiptHtml(bdSampleOrder(), false); } catch (e) { html = '<p>Preview not available: ' + esc(String(e.message || e)) + '</p>'; }
    var mm = billPaperMm(), pg = bdPage();
    return '<div class="bd-pv-wrap"><div class="bd-pv-paper' + (pg ? ' bd-pv-page' : '') + '" style="--bdw:' + (pg ? (pg === 'a4' ? 210 : 148) : mm) + 'mm">' + html + '</div></div>';
  }

  // ----- The screen -----
  SCREENS.billDesign = function () {
    setTop('surface');
    var d = bdCfg(), tplOn = !!(d.tpl && d.tpl.on), mine = can('settings');
    var paper = d.paper || String(billPaperMm() === 58 ? 58 : 80);
    var chip = function (act, arg, on, label, sub) { return '<button type="button" class="bd-chip' + (on ? ' on' : '') + '" data-act="' + act + '" data-arg="' + arg + '" aria-pressed="' + on + '"><b>' + label + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</button>'; };
    var left = sgHead('Paper size') + '<div class="bd-chips">' + BD_PAPERS.map(function (p) { return chip('bdPaper', p[0], paper === p[0], p[1], p[2]); }).join('') + '</div>' +
      (paper === 'custom' ? '<div class="field bd-mm"><label for="bd-mm">Paper width in mm (40 to 216)</label><input class="input" id="bd-mm" inputmode="numeric" maxlength="3" value="' + esc(String(d.customMm || '')) + '" placeholder="For example 76"></div>' : '') +
      sgHead('Text size') + '<div class="bd-chips bd-chips-3">' + BD_FONTS.map(function (f) { return chip('bdFont', f[0], (d.font || 'm') === f[0], f[1]); }).join('') + '</div>' +
      sgHead('Your own bill design', sgSwitch('bdTplToggle', tplOn, 'Use my own bill design')) +
      (tplOn ? bdTplEditor(d) : '<p class="zs-f bd-note">Have a bill layout you like? Switch this on and paste it, or send a photo of your bill to the KIRO team and we will set it up for you exactly as it is.</p>') +
      (tplOn ? '' : BD_PARTS.map(function (g) {
        return sgHead(g[1]) + sgGroup(g[2].map(function (x) {
          var locked = bdLocked(x[0]);
          var right = locked ? '<span class="bd-lock">Always on</span>' : sgSwitch('bdShow', bdOn(x[0]), x[1], x[0]);
          var sub = locked ? 'GST tax invoices must show this' : x[0] === 'logo' ? (d.logo ? 'Added' : 'No logo yet') : x[0] === 'rate' && billPaperMm() <= 58 ? 'No room on 58 mm paper' : '';
          return sgRow({ title: x[1], sub: sub, right: right });
        }).join('')) + (g[0] === 'top' ? bdLogoRow(d) + bdTextField('header', 'Extra lines at the top', 'For example: Pure veg · Home delivery 98xxxxxx') : '') +
          (g[0] === 'end' ? bdTextField('footer', 'Extra lines at the bottom', 'For example: Open 7am to 11pm · Follow us on Instagram') : '');
      }).join('')) +
      '<p class="zs-f">The thank-you line is in Business details. QR codes on the bill are in Payment methods.</p>';
    if (!mine) left = '<p class="zs-f">Only the owner or a manager can change the bill design.</p>';
    var pv = '<section class="bd-pv" aria-label="Preview"><div class="bd-pv-h"><h2>Preview</h2><span>A sample bill with your dishes · ' + esc(BD_PAPERS.filter(function (p) { return p[0] === paper; }).map(function (p) { return p[0] === 'custom' ? billPaperMm() + ' mm' : p[1]; })[0] || '') + '</span></div>' + bdPreview() +
      '<button type="button" class="btn btn-outline block" data-act="bdTestPrint">Print a test bill</button></section>';
    return '<div class="screen">' + banner() + '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>Bill design</h1></div>' +
      '<div class="content bd-wrap"><div class="bd-set">' + left + '</div>' + pv + '</div></div>';
  };
  function bdTextField(k, label, ph) {
    return '<div class="field bd-tf"><label for="bd-' + k + '">' + label + '</label><textarea class="input" id="bd-' + k + '" rows="2" maxlength="300" placeholder="' + esc(ph) + '" data-bdtext="' + k + '">' + esc(bdCfg()[k] || '') + '</textarea><span class="hint">Up to 6 lines.</span></div>';
  }
  function bdLogoRow(d) {
    return '<div class="bd-logo-row">' + (d.logo && bdLogoOk(d.logo) ? '<img src="' + d.logo + '" alt="Your logo">' : '') +
      '<label class="btn btn-outline bd-file">' + (d.logo ? 'Change logo' : 'Add a logo') + '<input type="file" accept="image/png,image/jpeg,image/webp" id="bd-logo-file" hidden></label>' +
      (d.logo ? '<button type="button" class="btn btn-outline bd-del" data-act="bdLogoDel">Remove logo</button>' : '') + '</div>';
  }
  function bdTplEditor(d) {
    var html = (d.tpl && d.tpl.html) || '', miss = html ? bdMissing(html) : [];
    return '<div class="bd-tpl-ed">' +
      '<p class="zs-f bd-note">Paste your bill design (HTML) below, or open a .html file. Put these words in it where each detail should go; KIRO fills them in on every bill.</p>' +
      '<div class="bd-tplbtns"><label class="btn btn-outline bd-file">Open a .html file<input type="file" accept=".html,.htm,text/html" id="bd-tpl-file" hidden></label><button type="button" class="btn btn-outline" data-act="bdTplSample">Start from KIRO’s bill</button></div>' +
      '<textarea class="input bd-tpl-ta" id="bd-tpl" rows="12" spellcheck="false" autocapitalize="off" autocorrect="off" maxlength="30000" placeholder="&lt;div&gt;{{shop_name}}&lt;/div&gt; …">' + esc(html) + '</textarea>' +
      (miss.length ? '<p class="err bd-miss" role="alert">Your design is missing: ' + miss.map(function (k) { return '{{' + k + '}}'; }).join(', ') + '. ' + (bdGst() ? 'A GST bill must show these.' : 'Every bill needs these.') + ' Bills use KIRO’s layout until you add them.</p>' : '') +
      '<span class="err" id="bd-tpl-err" role="alert"></span><button type="button" class="btn btn-primary block" data-act="bdTplSave">Save my design</button>' +
      '<details class="bd-keys"><summary>Words you can use</summary><ul>' + BD_KEYS.map(function (k) { return '<li><code>{{' + k[0] + '}}</code> ' + esc(k[1]) + (bdNeeded().indexOf(k[0]) >= 0 ? ' <b>(needed)</b>' : '') + '</li>'; }).join('') + '</ul>' +
      '<p>For safety, scripts, buttons, outside pictures and links are removed. Pictures must be inside the file (data: links). Your styles only change the bill.</p></details></div>';
  }
  function bdSave(what) { persist([kvOp('settings'), auditOp('Bill design changed', what)]); }
  function bdSyncWidth() { var d = bdCfg(); if (d.paper === '58' || d.paper === '80') S.settings.print.width = Number(d.paper); }
  ACT.bdPaper = function (el) { if (!can('settings')) return; var d = bdCfg(); d.paper = el.dataset.arg; bdSyncWidth(); bdSave('Paper: ' + el.textContent.trim()); render(); };
  ACT.bdFont = function (el) { if (!can('settings')) return; bdCfg().font = el.dataset.arg; bdSave('Text size: ' + el.textContent.trim()); render(); };
  ACT.bdShow = function (el) {
    if (!can('settings')) return;
    var k = el.dataset.arg; if (bdLocked(k)) return;
    var d = bdCfg(); d.show[k] = !bdOn(k);
    var lab = ''; BD_PARTS.forEach(function (g) { g[2].forEach(function (x) { if (x[0] === k) lab = x[1]; }); });
    bdSave(lab + (d.show[k] ? ' on' : ' off')); render();
  };
  ACT.bdTplToggle = function () {
    if (!can('settings')) return;
    var d = bdCfg(); d.tpl = d.tpl || { on: false, html: '' };
    if (!d.tpl.on && !d.tpl.html) d.tpl.html = '';
    d.tpl.on = !d.tpl.on; bdSave('Own bill design ' + (d.tpl.on ? 'on' : 'off')); render();
  };
  ACT.bdTplSample = function () { var ta = document.getElementById('bd-tpl'); if (ta) { ta.value = BD_SAMPLE; } };
  ACT.bdTplSave = function () {
    if (!can('settings')) return;
    var ta = document.getElementById('bd-tpl'), err = document.getElementById('bd-tpl-err'), html = ta ? ta.value : '';
    var bad = function (t) { if (err) err.textContent = t; };
    if (!html.trim()) return bad('Paste your design first, or tap “Start from KIRO’s bill”.');
    if (html.length > 30000) return bad('This design is too long. Keep it under 30,000 characters (pictures make it big).');
    var miss = bdMissing(html);
    if (miss.length) return bad('Add ' + miss.map(function (k) { return '{{' + k + '}}'; }).join(', ') + ' to your design. ' + (bdGst() ? 'A GST bill must show these.' : 'Every bill needs these.'));
    var d = bdCfg(); d.tpl = { on: true, html: html };
    bdSave('Own bill design saved'); toast('Your bill design is saved. Every bill now uses it.'); render();
  };
  ACT.bdLogoDel = function () { if (!can('settings')) return; delete bdCfg().logo; delete bdCfg().logoW; delete bdCfg().logoH; bdSave('Logo removed'); render(); };
  ACT.bdTestPrint = function () { printHtml(receiptHtml(bdSampleOrder(), false), 'bill'); };
  // An own design is used only when it carries everything a bill must show.
  var bdReceipt2 = receiptHtml;
  receiptHtml = function (o, copy) {
    var d = bdCfg();
    if (d.tpl && d.tpl.on && d.tpl.html && bdMissing(d.tpl.html).length) { var keep = d.tpl.on; d.tpl.on = false; try { return bdReceipt2(o, copy); } finally { d.tpl.on = keep; } }
    return bdReceipt2(o, copy);
  };

  // Typing in the extra-line boxes saves when the box is left; picture and file inputs.
  // Saving re-draws the screen; that waits a moment, because "change" can fire while the box is being removed
  // (leaving a box by tapping elsewhere), and re-drawing in the middle of that breaks the page.
  var bdLater = function () { setTimeout(function () { if (UI.screen === 'billDesign') render(); }, 0); };
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || UI.screen !== 'billDesign' || !can('settings')) return;
    if (t.dataset && t.dataset.bdtext) { bdCfg()[t.dataset.bdtext] = t.value.slice(0, 300); bdSave('Extra lines (' + (t.dataset.bdtext === 'header' ? 'top' : 'bottom') + ')'); bdLater(); return; }
    if (t.id === 'bd-mm') { var n = Math.round(Number(t.value)); if (!(n >= 40 && n <= 216)) { toast('Type a width from 40 to 216 mm.'); return; } bdCfg().customMm = n; bdSave('Paper width ' + n + ' mm'); bdLater(); return; }
    if (t.id === 'bd-logo-file' && t.files && t.files[0]) { bdLogoRead(t.files[0]); return; }
    if (t.id === 'bd-tpl-file' && t.files && t.files[0]) {
      var f = t.files[0];
      if (f.size > 30000) { toast('This file is too big for a bill design (over 30 KB).'); return; }
      var r = new FileReader(); r.onload = function () { var ta = document.getElementById('bd-tpl'); if (ta) ta.value = String(r.result || ''); }; r.readAsText(f);
    }
  });
  // The logo is made small and black-and-white, the way thermal printers print it, before it is kept.
  function bdLogoRead(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) { toast('Choose a PNG or JPG picture under 5 MB.'); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var w = Math.min(360, img.naturalWidth || 360), h = Math.max(1, Math.round((img.naturalHeight || 1) * w / (img.naturalWidth || 1)));
      if (h > 200) { w = Math.round(w * 200 / h); h = 200; }
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
      var px = x.getImageData(0, 0, w, h), a = px.data;
      for (var i = 0; i < a.length; i += 4) { var g = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]; a[i] = a[i + 1] = a[i + 2] = g; }
      x.putImageData(px, 0, 0);
      URL.revokeObjectURL(url);
      var data = c.toDataURL('image/png');
      if (!bdLogoOk(data)) data = c.toDataURL('image/jpeg', 0.8);
      if (!bdLogoOk(data)) { toast('This picture is too detailed for a bill. Try a simpler logo.'); return; }
      bdCfg().logo = data; bdCfg().logoW = w; bdCfg().logoH = h; bdCfg().show.logo = true; bdSave('Logo added'); render();
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('This picture could not be opened.'); };
    img.src = url;
  }
  ACT.billDesign = function () { go('billDesign'); };
