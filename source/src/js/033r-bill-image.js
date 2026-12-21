  // ---------- Send the bill as a photo (PNG) or PDF, with its QR codes (owner request 19 Dec 2026) ----------
  // The printed bill (receiptHtml) is laid out off-screen, then copied onto a canvas word by word, with the dashed lines
  // and the QR codes drawn as real squares. Same bill as paper: shop, items, GST, total, words, pay QR or shop QR, tip QR.
  // Sending: the phone's share sheet (WhatsApp, Gmail…) with the file attached. Where a browser cannot share files,
  // the file is saved and WhatsApp opens on the customer's chat so it can be attached.
  function billCanvas(o) {
    var host = document.createElement('div');
    host.className = 'bill-img-host';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;width:380px;padding:18px 16px;background:#FFFFFF;color:#000000;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.35;box-sizing:border-box;';
    host.innerHTML = receiptHtml(o, false);
    document.body.appendChild(host);
    try {
      var box = host.getBoundingClientRect(), sc = 2;
      var cv = document.createElement('canvas');
      cv.width = Math.ceil(box.width * sc); cv.height = Math.ceil(box.height * sc);
      var ctx = cv.getContext('2d');
      ctx.scale(sc, sc);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, box.width, box.height);
      var X = function (r) { return r.left - box.left; }, Y = function (r) { return r.top - box.top; };
      // lines
      Array.prototype.forEach.call(host.querySelectorAll('.r-hr, .r-total'), function (el) {
        var r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        ctx.strokeStyle = '#000000'; ctx.lineWidth = 1;
        var line = function (y, dashed) { ctx.setLineDash(dashed ? [4, 3] : []); ctx.beginPath(); ctx.moveTo(X(r), y); ctx.lineTo(X(r) + r.width, y); ctx.stroke(); };
        if (parseFloat(cs.borderTopWidth)) line(Y(r) + 0.5, cs.borderTopStyle === 'dashed');
        if (parseFloat(cs.borderBottomWidth)) line(Y(r) + r.height - 0.5, cs.borderBottomStyle === 'dashed');
      });
      ctx.setLineDash([]);
      // QR codes
      Array.prototype.forEach.call(host.querySelectorAll('svg[data-qr]'), function (svg) {
        var r = svg.getBoundingClientRect(), q = QR.encode(svg.getAttribute('data-qr'), 'M'), n = q.size + 8, m = Math.max(1, Math.floor(r.width * sc / n)) / sc;   // whole device pixels: no thin gaps
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(X(r), Y(r), r.width, r.height);
        ctx.fillStyle = '#000000';
        for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.modules[y][x]) ctx.fillRect(X(r) + (r.width - n * m) / 2 + (x + 4) * m, Y(r) + (r.width - n * m) / 2 + (y + 4) * m, m, m);
      });
      // the shop's logo (Bill design), drawn from the copy decoded in advance
      Array.prototype.forEach.call(host.querySelectorAll('.r-logo img, .bd-logo'), function (im) {
        var src = typeof bdLogoImg === 'function' ? bdLogoImg() : null, r = im.getBoundingClientRect();
        if (src && src.complete && src.naturalWidth && r.width) { try { ctx.drawImage(src, X(r), Y(r), r.width, r.height); } catch (e) {} }
      });
      // words
      var tw = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, null), node, rg = document.createRange();
      ctx.textBaseline = 'middle'; ctx.fillStyle = '#000000';
      while ((node = tw.nextNode())) {
        var t = node.nodeValue; if (!t || !t.trim()) continue;
        var pcs = getComputedStyle(node.parentNode);
        if (pcs.display === 'none' || pcs.visibility === 'hidden') continue;
        ctx.font = (pcs.fontStyle === 'italic' ? 'italic ' : '') + pcs.fontWeight + ' ' + pcs.fontSize + ' Arial, Helvetica, sans-serif';
        try { ctx.letterSpacing = pcs.letterSpacing === 'normal' ? '0px' : pcs.letterSpacing; } catch (e) {}
        var re = /\S+/g, m2;
        while ((m2 = re.exec(t))) {
          rg.setStart(node, m2.index); rg.setEnd(node, m2.index + m2[0].length);
          var rs = rg.getClientRects(); if (!rs.length) continue;
          var r0 = rs[0];
          ctx.fillText(m2[0], X(r0), Y(r0) + r0.height / 2);
        }
      }
      return cv;
    } finally { host.remove(); }
  }
  function dataUrlBlob(u) {
    var p = u.split(','), mime = /:(.*?);/.exec(p[0])[1], bin = atob(p[1]), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: mime });
  }
  // A one-page PDF holding the bill picture (JPEG inside the PDF), page size = bill size.
  function billPdfBlob(cv) {
    var jpg = atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]);
    var w = cv.width / 2 * 0.75, h = cv.height / 2 * 0.75;  // CSS px → PDF points
    var objs = [], out = '%PDF-1.4\n', offs = [];
    objs.push('<< /Type /Catalog /Pages 2 0 R >>');
    objs.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w.toFixed(2) + ' ' + h.toFixed(2) + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    objs.push('<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n' + jpg + '\nendstream');
    var draw = 'q ' + w.toFixed(2) + ' 0 0 ' + h.toFixed(2) + ' 0 0 cm /Im0 Do Q';
    objs.push('<< /Length ' + draw.length + ' >>\nstream\n' + draw + '\nendstream');
    objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(function (x) { return ('0000000000' + x).slice(-10) + ' 00000 n \n'; }).join('') +
      'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    var a = new Uint8Array(out.length); for (var i = 0; i < out.length; i++) a[i] = out.charCodeAt(i) & 255;
    return new Blob([a], { type: 'application/pdf' });
  }
  function billFileName(o, ext) { return (String((S.settings.shop || {}).name || 'Bill').replace(/[^\w-]+/g, '-').slice(0, 30) + '-Bill-' + String(o.invoiceNo || 'draft').replace(/[^\w-]+/g, '-')) + '.' + ext; }
  function saveBlob(blob, name) {
    var u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
  }
  // Text of the message that goes with the file.
  function billMsg(o) { var b = o.snapshot || billOf(o); return 'Bill ' + (o.invoiceNo || '') + ' from ' + ((S.settings.shop || {}).name || '') + ' · ' + money(b.total) + '. Thank you!'; }
  function sendBillFile(o, kind, phone) {
    var cv;
    try { cv = billCanvas(o); } catch (e) { toast('Could not make the bill picture on this device.'); return; }
    var blob = kind === 'pdf' ? billPdfBlob(cv) : dataUrlBlob(cv.toDataURL('image/png'));
    var name = billFileName(o, kind === 'pdf' ? 'pdf' : 'png');
    var file = null; try { file = new File([blob], name, { type: blob.type }); } catch (e) {}
    persist([auditOp('Bill sent', 'Bill ' + (o.invoiceNo || '') + ' as ' + (kind === 'pdf' ? 'PDF' : 'photo') + (phone ? ' to ' + phone : ''))]);
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] })   // file only: WhatsApp on iPhone drops the file when text is sent with it.then(function () { closeSheet(true); }).catch(function () {});
      return;
    }
    // No file sharing here (for example inside a preview window): show the bill picture itself.
    // On iPhone and Android: press and hold the picture → Share → WhatsApp. (owner 19 Dec 2026)
    UI.billPic = { url: kind === 'pdf' ? cv.toDataURL('image/png') : URL.createObjectURL(blob), blob: blob, name: name, phone: phone || '', kind: kind, id: o.id };
    openSheet('billPic', {});
  }
  SHEETS.billPic = function () {
    var b = UI.billPic || {};
    return { title: 'Bill ready to send', body: '<div class="bp-wrap"><img class="bp-img" src="' + esc(b.url || '') + '" alt="Bill picture"></div>' +
      '<p class="t1" style="margin:0">Press and hold the picture, then tap <b>Share</b> and pick <b>WhatsApp</b>.</p>' +
      '<p class="t2" style="margin:0">This window cannot attach files by itself. In the installed KIRO app the bill attaches straight away.</p>' +
      '<div class="btnrow"><button type="button" class="btn btn-outline flex1" data-act="billPicSave">' + ic('download', 18, 2.2) + (b.kind === 'pdf' ? 'Save PDF' : 'Save picture') + '</button>' +
      (b.phone ? '<button type="button" class="btn btn-primary flex1" data-act="billPicChat">' + ic('send', 18, 2.2) + 'Open chat</button>' : '') + '</div>' };
  };
  ACT.billPicSave = function () { var b = UI.billPic; if (b) { saveBlob(b.blob, b.name); toast('Saved as ' + b.name + '.'); } };
  ACT.billPicChat = function () { var b = UI.billPic; if (!b) return; var o = getOrder(b.id); window.open('https://wa.me/' + waNum(b.phone) + '?text=' + encodeURIComponent(o ? billMsg(o) : ''), '_blank', 'noopener'); };
  // "Send on WhatsApp" now asks how: photo, PDF or text.
  shareWhatsApp = function (o, phone) { openSheet('billSend', { id: o.id, phone: phone || (o.customer && o.customer.phone) || '' }); };
  SHEETS.billSend = function (a) {
    var o = getOrder(a.id); if (!o) return { title: 'Send bill', body: '<p class="empty">This bill is gone.</p>' };
    var opt = function (act, icon, t, s) { return '<button type="button" class="bs-opt" data-act="' + act + '" data-arg="' + o.id + '"><span class="bs-ic" aria-hidden="true">' + ic(icon, 22, 2.2) + '</span><span><b>' + t + '</b><em>' + s + '</em></span></button>'; };
    return { title: 'Send bill ' + esc(o.invoiceNo || ''), body: '<div class="bs-list">' +
      opt('billSendPng', 'qr', 'As a photo', 'Picture of the bill with its QR codes. Best for WhatsApp.') +
      opt('billSendPdf', 'download', 'As a PDF', 'Same bill as a PDF file, for email or records.') +
      opt('billSendText', 'send', 'As a message', 'Plain text in WhatsApp, no QR.') + '</div>' +
      (a.phone ? '<p class="t2" style="margin:0">To ' + esc(fmtPhone(a.phone)) + '. Your phone asks which app to use.</p>' : '<p class="t2" style="margin:0">Your phone asks which app and which chat to use.</p>') };
  };
  var shareTextBase = function (o, phone) {
    var text = E.billText(o, o.snapshot || billOf(o), { name: S.settings.shop.name, gstin: S.settings.shop.gstin, footer: S.settings.print.footer });
    var w = window.open('https://wa.me/' + waNum(phone) + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
    if (!w) toast('Couldn’t open WhatsApp from here.');
  };
  ACT.billSendPng = function (el) { var a = UI.sheet && UI.sheet.args; var o = getOrder(el.dataset.arg); if (o) sendBillFile(o, 'png', a && a.phone); };
  ACT.billSendPdf = function (el) { var a = UI.sheet && UI.sheet.args; var o = getOrder(el.dataset.arg); if (o) sendBillFile(o, 'pdf', a && a.phone); };
  ACT.billSendText = function (el) { var a = UI.sheet && UI.sheet.args; var o = getOrder(el.dataset.arg); if (!o) return; closeSheet(true); shareTextBase(o, a && a.phone); };
