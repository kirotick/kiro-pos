  // ---------- Send the bill as a photo (PNG) or PDF, with its QR codes (owner request 19 Dec 2026) ----------
  // The printed bill (receiptHtml) is laid out off-screen, then copied onto a canvas word by word, with the dashed lines
  // and the QR codes drawn as real squares. Same bill as paper: shop, items, GST, total, words, pay QR or shop QR, tip QR.
  // Sending: the phone's share sheet (WhatsApp, Gmail…) with the file attached. Where a browser cannot share files,
  // the file is saved and WhatsApp opens on the customer's chat so it can be attached.
  function billCanvas(o, scale) {
    var host = document.createElement('div');
    host.className = 'bill-img-host';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;width:380px;padding:18px 16px;background:#FFFFFF;color:#000000;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.35;box-sizing:border-box;';
    host.innerHTML = receiptHtml(o, false);
    document.body.appendChild(host);
    try {
      // PDF: 4x (about 390 dots per inch at bill size: crisp on screen and on paper); photo: 2x. A very long bill
      // steps down so the picture stays within what every phone can draw (16 million pixels, 32,000 pixels tall).
      var box = host.getBoundingClientRect(), sc = scale || 2;
      while (sc > 2 && (box.width * sc * box.height * sc > 16e6 || box.height * sc > 32000)) sc--;
      billCanvas.lastScale = sc;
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
  function billPdfBlob(cv, scale) {
    var jpg = atob(cv.toDataURL('image/jpeg', 1).split(',')[1]), sc = scale || 2;   // top quality: no blur around letters
    var w = cv.width / sc * 0.75, h = cv.height / sc * 0.75;  // CSS px → PDF points (page = bill size, about 10 cm wide)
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
  // Where the file goes (owner 27 Dec 2026: "for WhatsApp we need the bill as a PDF, make that properly"):
  //   - KIRO iPhone app: the file is handed to the app, which opens the iPhone share sheet with it (pick WhatsApp);
  //   - phones and computers that can share files (Android app, Chrome, Safari, Windows): the share sheet with the file;
  //   - computers that cannot: the PDF is saved and WhatsApp opens on the customer's chat, with how to attach it;
  //   - anything else: the bill picture with Save and Open chat (as before).
  function iosApp() { return !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.kiroScan); }
  function bigScreen() { return !(window.matchMedia && matchMedia('(pointer: coarse)').matches); }
  function sendBillFile(o, kind, phone) {
    var sc = kind === 'pdf' ? 4 : 3, cv;   // picture 3x: sharp in WhatsApp (it shrinks bigger pictures)
    try { cv = billCanvas(o, sc); sc = billCanvas.lastScale || sc; } catch (e) { toast('Could not make the bill on this device.'); return; }
    var blob = kind === 'pdf' ? billPdfBlob(cv, sc) : dataUrlBlob(cv.toDataURL('image/png'));
    var name = billFileName(o, kind === 'pdf' ? 'pdf' : 'png');
    var file = null; try { file = new File([blob], name, { type: blob.type }); } catch (e) {}
    persist([auditOp('Bill sent', 'Bill ' + (o.invoiceNo || '') + ' as ' + (kind === 'pdf' ? 'PDF' : 'photo') + (phone ? ' to ' + phone : ''))]);
    if (iosApp()) {
      closeSheet(true); saveBlob(blob, name);
      toast('Pick WhatsApp, then the customer\u2019s chat.');
      return;
    }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      // File only: WhatsApp on iPhone drops the file when text is sent with it.
      navigator.share({ files: [file] }).then(function () { closeSheet(true); }, function (e) {
        if (e && e.name === 'AbortError') return;            // they closed the share sheet: nothing to do
        billFallback(o, kind, phone, cv, blob, name);
      });
      return;
    }
    billFallback(o, kind, phone, cv, blob, name);
  }
  function billFallback(o, kind, phone, cv, blob, name) {
    if (bigScreen()) {
      // Computer: save the file, then open the chat (WhatsApp app or WhatsApp Web) to attach it.
      saveBlob(blob, name);
      UI.billPic = { url: '', blob: blob, name: name, phone: phone || '', kind: kind, id: o.id, desk: true };
      openSheet('billPic', {});
      return;
    }
    // Phone browser that cannot share files: show the bill picture. Press and hold → Share → WhatsApp. (owner 19 Dec 2026)
    UI.billPic = { url: kind === 'pdf' ? cv.toDataURL('image/png') : URL.createObjectURL(blob), blob: blob, name: name, phone: phone || '', kind: kind, id: o.id };
    openSheet('billPic', {});
  }
  SHEETS.billPic = function () {
    var b = UI.billPic || {};
    if (b.desk) return { title: 'Bill saved as ' + (b.kind === 'pdf' ? 'PDF' : 'a picture'), body:
      '<p class="t1" style="margin:0">Saved as <b>' + esc(b.name) + '</b> in your Downloads.</p>' +
      '<ol class="bp-steps"><li>Click <b>Open chat</b>' + (b.phone ? ' (' + esc(fmtPhone(b.phone)) + ')' : '') + '.</li><li>In WhatsApp, click <b>+</b> (Attach), then <b>Document</b>.</li><li>Pick <b>' + esc(b.name) + '</b> and send.</li></ol>' +
      '<div class="btnrow"><button type="button" class="btn btn-outline flex1" data-act="billPicSave">' + ic('download', 18, 2.2) + 'Save again</button>' +
      '<button type="button" class="btn btn-primary flex1" data-act="billPicChat">' + ic('send', 18, 2.2) + 'Open chat</button></div>' };
    return { title: 'Bill ready to send', body: '<div class="bp-wrap"><img class="bp-img" src="' + esc(b.url || '') + '" alt="Bill picture"></div>' +
      '<p class="t1" style="margin:0">Press and hold the picture, then tap <b>Share</b> and pick <b>WhatsApp</b>.</p>' +
      '<p class="t2" style="margin:0">This window cannot attach files by itself. In the installed KIRO app the bill attaches straight away.</p>' +
      '<div class="btnrow"><button type="button" class="btn btn-outline flex1" data-act="billPicSave">' + ic('download', 18, 2.2) + (b.kind === 'pdf' ? 'Save PDF' : 'Save picture') + '</button>' +
      (b.phone ? '<button type="button" class="btn btn-primary flex1" data-act="billPicChat">' + ic('send', 18, 2.2) + 'Open chat</button>' : '') + '</div>' };
  };
  ACT.billPicSave = function () { var b = UI.billPic; if (b) { saveBlob(b.blob, b.name); toast('Saved as ' + b.name + '.'); } };
  ACT.billPicChat = function () { var b = UI.billPic; if (!b) return; var o = getOrder(b.id); window.open('https://wa.me/' + waNum(b.phone) + '?text=' + encodeURIComponent(o ? billMsg(o) : ''), '_blank', 'noopener'); };
  // "Send on WhatsApp" now asks how: photo, PDF or text.
  shareWhatsApp = function (o, phone) { UI.billWaTwo = false; UI.billWaDirectDone = null; openSheet('billSend', { id: o.id, phone: phone || (o.customer && o.customer.phone) || '' }); };
  // ---------- WhatsApp: the bill picture to the customer's number (owner 27 Dec 2026) ----------
  // "Just one image, direct to the customer's number, with the outlet's fixed message." WhatsApp lets a link open a
  // chat on a number with text only, and a picture can only go through the share sheet (where the chat is picked).
  // So: 1. Open chat (the outlet's message, on the customer's number; a new number gets a chat this way),
  //     2. Send bill picture (the share sheet; the customer's chat is now at the top).
  var WA_DEFAULT = 'Thank you for visiting {shop}! Your bill {bill} for {amount} is below.';
  function waOutletKey(o) { var b = typeof branchOf === 'function' ? branchOf(o) : null; return (b && b.id) || 'main'; }
  function waTemplate(key) { var m = S.settings.waMsg || {}; return (m[key] && m[key].trim()) || WA_DEFAULT; }
  function billWaMsg(o) {
    var b = o.snapshot || billOf(o), br = typeof branchOf === 'function' ? branchOf(o) : null;
    var shop = (S.settings.shop || {}).name || '';
    var vars = { shop: shop, outlet: (br && br.name) || shop, bill: o.invoiceNo || '', amount: money(b.total), name: (o.customer && o.customer.name) || '' };
    return waTemplate(waOutletKey(o)).replace(/\{(shop|outlet|bill|amount|name)\}/g, function (m, k) { return vars[k]; }).replace(/[ \t]+/g, ' ').trim();
  }
  // KIRO Android app (owner 27 Dec 2026): one button. The app's own WaSendActivity (apps/android) gets the picture and
  // the number and opens WhatsApp on that chat with the picture in it. Unofficial on WhatsApp's side: if WhatsApp
  // ignores the chat, it shows its own chat picker. The two-step way stays one tap away.
  function androidApp() { try { return sessionStorage.getItem('kiro-store') === 'android-store'; } catch (e) { return false; } }
  function billWaDirectUrl(o, phone) {
    var cv = billCanvas(o, 3), q = 0.86, b64 = '';
    for (var i = 0; i < 4; i++) { b64 = cv.toDataURL('image/jpeg', q).split(',')[1]; if (b64.length < 900000) break; q -= 0.12; }   // stays under Android's limit
    return 'intent://bill#Intent;scheme=kirowa;package=com.kirotick.pos;S.phone=' + waNum(phone) + ';S.img=' + encodeURIComponent(b64) + ';end';
  }
  ACT.billWaDirect = function (el) {
    var o = getOrder(el.dataset.arg), a = UI.sheet && UI.sheet.args; if (!o || !a || !a.phone) return;
    var url; try { url = billWaDirectUrl(o, a.phone); } catch (e) { toast('Could not make the bill picture on this phone.'); return; }
    persist([auditOp('Bill sent', 'Bill ' + (o.invoiceNo || '') + ' as photo to ' + a.phone + ' (WhatsApp, direct)')]);
    window.__kiroLastIntent = url;
    location.href = url;
    UI.billWaDirectDone = o.id; render();
  };
  ACT.billWaTwoStep = function () { UI.billWaTwo = true; render(); };
  SHEETS.billSend = function (a) {
    var o = getOrder(a.id); if (!o) return { title: 'Send bill', body: '<p class="empty">This bill is gone.</p>' };
    if (a.phone && androidApp() && !UI.billWaTwo) {
      var done = UI.billWaDirectDone === o.id;
      return { title: 'Send bill ' + esc(o.invoiceNo || '') + ' on WhatsApp', body: '<div class="bw"><p class="t1 bw-to">To <b>' + esc(fmtPhone(a.phone)) + '</b></p>' +
        '<button type="button" class="bw-step on' + (done ? ' done' : '') + '" data-act="billWaDirect" data-arg="' + o.id + '"><span class="bw-n" aria-hidden="true">' + ic(done ? 'check' : 'send', 18, 2.6) + '</span>' +
        '<span><b>' + (done ? 'Sent to WhatsApp' : 'Send bill picture') + '</b><em>WhatsApp opens this customer\u2019s chat with the bill picture. Tap Send there.</em></span></button>' +
        '<button type="button" class="link" data-act="billWaTwoStep">Chat did not open? Use the 2-step way</button></div>' };
    }
    var ph = a.phone, opened = UI.billWaOpened === o.id;
    var step = function (n, act, title, sub, primary, done) {
      return '<button type="button" class="bw-step' + (primary ? ' on' : '') + (done ? ' done' : '') + '" data-act="' + act + '" data-arg="' + o.id + '">' +
        '<span class="bw-n" aria-hidden="true">' + (done ? ic('check', 18, 3) : n) + '</span><span><b>' + title + '</b><em>' + sub + '</em></span></button>';
    };
    var body = '<div class="bw">';
    if (ph) body += '<p class="t1 bw-to">To <b>' + esc(fmtPhone(ph)) + '</b></p><div class="bw-msg" aria-label="Message">' + esc(billWaMsg(o)) + '</div>' +
      step(1, 'billWaOpen', 'Open chat', 'WhatsApp opens this number with the message. Tap Send there.', !opened, opened) +
      step(2, 'billSendPng', 'Send bill picture', 'Pick WhatsApp, then this customer\u2019s chat. It is at the top.', opened, false);
    else body += '<p class="t2" style="margin:0">No mobile number, so you pick the chat in WhatsApp. To go straight to a number, type it on the bill screen.</p>' +
      step(1, 'billSendPng', 'Send bill picture', 'Pick WhatsApp, then the chat.', true, false);
    return { title: 'Send bill ' + esc(o.invoiceNo || '') + ' on WhatsApp', body: body + '</div>' };
  };
  ACT.billWaOpen = function (el) {
    var o = getOrder(el.dataset.arg), a = UI.sheet && UI.sheet.args; if (!o || !a || !a.phone) return;
    var w = window.open('https://wa.me/' + waNum(a.phone) + '?text=' + encodeURIComponent(billWaMsg(o)), '_blank', 'noopener');
    UI.billWaOpened = o.id;
    persist([auditOp('Bill chat opened', 'Bill ' + (o.invoiceNo || '') + ' to ' + a.phone)]);
    render();
    if (!w && !iosApp()) toast('Allow pop-ups for KIRO, then tap Open chat again.');
  };
  var shareTextBase = function (o, phone) {
    var text = E.billText(o, o.snapshot || billOf(o), { name: S.settings.shop.name, gstin: S.settings.shop.gstin, footer: S.settings.print.footer });
    var w = window.open('https://wa.me/' + waNum(phone) + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
    if (!w) toast('Couldn’t open WhatsApp from here.');
  };
  ACT.billSendPng = function (el) { var a = UI.sheet && UI.sheet.args; var o = getOrder(el.dataset.arg); if (o) sendBillFile(o, 'png', a && a.phone); };
  ACT.billSendPdf = function (el) { var a = UI.sheet && UI.sheet.args; var o = getOrder(el.dataset.arg); if (o) sendBillFile(o, 'pdf', a && a.phone); };
  ACT.billSendText = function (el) { var a = UI.sheet && UI.sheet.args; var o = getOrder(el.dataset.arg); if (!o) return; closeSheet(true); shareTextBase(o, a && a.phone); };
