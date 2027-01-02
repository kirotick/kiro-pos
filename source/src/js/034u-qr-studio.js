  // ---------- QR Design Studio (owner request 31 Dec 2026, from his reference boards) ----------
  // Print-ready table and counter pieces with each table's own working QR: tent cards, acrylic and wooden stands,
  // number discs, table-edge tags, review cards, stickers, "Scan to pay" stands, pick-up signs and art posters.
  // Everything is drawn as SVG in millimetres, so it prints sharp on any printer and exports a 300 dpi image for a
  // print shop. The owner edits words, colours, QR dot shape, corners, font and logo.
  // Scan safety: the QR is always dark dots on a light tile with a quiet zone; colours are checked for contrast
  // (4.5:1 or more) and swapped to safe ones if too weak; art dots and a logo use the strongest error correction (H).
  // Every design and dot shape is checked by tests/test_qr_studio.py with a real QR reader (OpenCV).
  var QS_PAL = {
    forest: ['Forest', '#2F5D46', '#F4EDDC', '#D9472B', '#3E7357'],
    kiro: ['KIRO red', '#B81104', '#FFF4EC', '#1E1A16', '#D2341F'],
    cobalt: ['Cobalt', '#1F3FB4', '#FFFFFF', '#F2C94C', '#3557D1'],
    mustard: ['Mustard', '#F2B705', '#1E1A16', '#C2410C', '#F7CB45'],
    night: ['Night', '#17171A', '#FFFFFF', '#E06A26', '#2A2A30'],
    terra: ['Terracotta', '#C4572A', '#FFF6EE', '#2B1A12', '#D06E45'],
    cream: ['Cream', '#F4EDE1', '#3B2418', '#B81104', '#E7DCCB'],
    lilac: ['Lilac', '#B9A7F0', '#1E1A33', '#F2C94C', '#CBBDF5'],
    sage: ['Sage', '#A7B79A', '#1F241B', '#7A3B2E', '#BCC9B1'],
    coffee: ['Coffee', '#F3F1EC', '#4A2C20', '#D7B88A', '#E8E2D6']
  };
  var QS_SHAPES = [['square', 'Square'], ['rounded', 'Rounded'], ['dot', 'Dots'], ['bean', 'Beans'], ['flower', 'Flowers'], ['leaf', 'Leaves']];
  var QS_FINDERS = [['square', 'Square'], ['rounded', 'Rounded'], ['circle', 'Round']];
  var QS_FONTS = { display: ['Bold', "'KIRO Display','Anek Latin',system-ui,sans-serif"], serif: ['Classic', "Georgia,'Noto Serif','Times New Roman',serif"], clean: ['Clean', "'Anek Latin',system-ui,'Segoe UI',Roboto,sans-serif"] };
  var QS_TARGETS = [['table', 'Table ordering', 'Each table gets its own QR'], ['upi', 'UPI payment', 'Your UPI ID'], ['url', 'Your link', 'Google review, Instagram, website']];

  // Custom colours (owner 31 Dec 2026: "all colours, RGB"): any background, text and accent colour. The fourth tone is
  // made from the background (a little lighter or darker), so decorations always match.
  var QS_HEX = /^#[0-9A-Fa-f]{6}$/;
  function qsMix(hex, k) {
    var n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255], t = k > 0 ? 255 : 0, a = Math.abs(k);
    return '#' + c.map(function (v) { return ('0' + Math.round(v + (t - v) * a).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function qsPalOf(d) {
    if (d.pal === 'custom') {
      var c = d.custom || {}, bg = QS_HEX.test(c.bg) ? c.bg : '#2F5D46', ink = QS_HEX.test(c.ink) ? c.ink : '#F4EDDC', acc = QS_HEX.test(c.acc) ? c.acc : '#D9472B';
      return ['Custom', bg, ink, acc, qsMix(bg, qsLum(bg) > 0.4 ? -0.1 : 0.12)];
    }
    return QS_PAL[d.pal] || QS_PAL.forest;
  }

  // ----- colour maths: contrast between the QR dots and the tile -----
  function qsLum(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 1;
    var n = parseInt(m[1], 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function qsContrast(a, b) { var x = qsLum(a), y = qsLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // The QR colours for a palette: the darker colour for the dots, the lighter for the tile. Too weak: black on white.
  function qsQrColours(p, want) {
    var c = [p[1], p[2], p[3]].concat(want ? [want] : []);
    var dark = c.slice().sort(function (a, b) { return qsLum(a) - qsLum(b); })[0], light = c.slice().sort(function (a, b) { return qsLum(b) - qsLum(a); })[0];
    if (want && qsLum(want) < 0.25 && qsContrast(want, light) >= 4.5) dark = want;
    var ok = qsContrast(dark, light) >= 4.5;
    return { dark: ok ? dark : '#111111', light: ok ? light : '#FFFFFF', swapped: !ok, ratio: qsContrast(dark, light) };
  }

  // ----- the QR itself, as SVG: dots in the chosen shape, three corner squares, an optional logo in the middle -----
  function qsQrSvg(text, o) {
    var art = o.shape === 'bean' || o.shape === 'flower' || o.shape === 'leaf';
    var q = QR.encode(text, (o.logo || art) ? 'H' : 'Q'), n = q.size, quiet = 3, N = n + quiet * 2, s = o.size / N;
    var inFinder = function (x, y) { return (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7); };
    var lk = 0, l0 = 0;
    if (o.logo) { lk = Math.floor(n * 0.21); if (lk % 2 === 0) lk++; l0 = (n - lk) / 2; }
    var inLogo = function (x, y) { return o.logo && x >= l0 - 1 && x < l0 + lk + 1 && y >= l0 - 1 && y < l0 + lk + 1; };
    var d = o.dark, out = [];
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      if (!q.modules[y][x] || inFinder(x, y) || inLogo(x, y)) continue;
      var cx = x + quiet + 0.5, cy = y + quiet + 0.5;
      switch (o.shape) {
        case 'rounded': out.push('<rect x="' + (x + quiet + 0.04) + '" y="' + (y + quiet + 0.04) + '" width=".92" height=".92" rx=".32"/>'); break;
        case 'dot': out.push('<circle cx="' + cx + '" cy="' + cy + '" r=".47"/>'); break;
        case 'bean': out.push('<g transform="translate(' + cx + ' ' + cy + ') rotate(' + ((x * 7 + y * 13) % 2 ? 28 : -28) + ')"><ellipse rx=".55" ry=".44"/><path d="M-.36 .2 Q0 .3 .36 .2" fill="none" stroke="' + o.light + '" stroke-width=".05" stroke-linecap="round" opacity=".55"/></g>'); break;
        case 'flower': out.push('<g transform="translate(' + cx + ' ' + cy + ')"><circle r=".3"/><circle cx=".24" r=".22"/><circle cx="-.24" r=".22"/><circle cy=".24" r=".22"/><circle cy="-.24" r=".22"/><circle r=".11" fill="' + o.light + '" opacity=".7"/></g>'); break;
        case 'leaf': out.push('<path d="M' + (x + quiet + 0.04) + ' ' + (y + quiet + 0.5) + 'Q' + (x + quiet + 0.04) + ' ' + (y + quiet + 0.04) + ' ' + (x + quiet + 0.5) + ' ' + (y + quiet + 0.04) + 'H' + (x + quiet + 0.96) + 'V' + (y + quiet + 0.5) + 'Q' + (x + quiet + 0.96) + ' ' + (y + quiet + 0.96) + ' ' + (x + quiet + 0.5) + ' ' + (y + quiet + 0.96) + 'H' + (x + quiet + 0.04) + 'Z"/>'); break;
        default: out.push('<rect x="' + (x + quiet) + '" y="' + (y + quiet) + '" width="1.02" height="1.02"/>');
      }
    }
    var finder = function (fx, fy) {
      fx += quiet; fy += quiet;
      if (o.finder === 'circle') return '<circle cx="' + (fx + 3.5) + '" cy="' + (fy + 3.5) + '" r="3" fill="none" stroke="' + d + '" stroke-width="1"/><circle cx="' + (fx + 3.5) + '" cy="' + (fy + 3.5) + '" r="1.55"/>';
      var r1 = o.finder === 'rounded' ? 2 : 0, r2 = o.finder === 'rounded' ? 0.9 : 0;
      return '<path fill-rule="evenodd" d="' + qsRoundRect(fx, fy, 7, 7, r1) + qsRoundRect(fx + 1, fy + 1, 5, 5, Math.max(0, r1 - 1)) + '"/><rect x="' + (fx + 2) + '" y="' + (fy + 2) + '" width="3" height="3" rx="' + r2 + '"/>';
    };
    var logo = '';
    if (o.logo) {
      var lx = l0 + quiet - 0.6, ly = l0 + quiet - 0.6, lw = lk + 1.2;
      logo = '<rect x="' + lx + '" y="' + ly + '" width="' + lw + '" height="' + lw + '" rx="' + (lw * 0.22) + '" fill="' + o.light + '"/>' +
        (o.logo.indexOf('data:') === 0 ? '<image href="' + esc(o.logo) + '" x="' + (lx + lw * 0.12) + '" y="' + (ly + lw * 0.12) + '" width="' + (lw * 0.76) + '" height="' + (lw * 0.76) + '" preserveAspectRatio="xMidYMid meet"/>'
          : '<text x="' + (lx + lw / 2) + '" y="' + (ly + lw / 2) + '" text-anchor="middle" dominant-baseline="central" font-family="' + QS_FONTS.display[1] + '" font-weight="800" font-size="' + (lw * 0.42) + '" fill="' + d + '">' + esc(o.logo) + '</text>');
    }
    return '<g transform="translate(' + o.x + ' ' + o.y + ') scale(' + s + ')" data-qr="' + esc(text) + '">' +
      '<rect width="' + N + '" height="' + N + '" rx="' + (o.tileR == null ? 2.2 : o.tileR) + '" fill="' + o.light + '"/>' +
      '<g fill="' + d + '">' + out.join('') + finder(0, 0) + finder(n - 7, 0) + finder(0, n - 7) + '</g>' + logo + '</g>';
  }
  function qsRoundRect(x, y, w, h, r) {
    if (!r) return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h-' + w + 'z';
    return 'M' + (x + r) + ' ' + y + 'h' + (w - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + (h - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 -' + r + ' ' + r + 'h-' + (w - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 -' + r + ' -' + r + 'v-' + (h - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' -' + r + 'z';
  }
  // Text helpers (SVG has no wrapping): a few words per line, centred or left.
  function qsWrap(text, max) {
    var words = String(text || '').split(/\s+/).filter(Boolean), lines = [], cur = '';
    words.forEach(function (w) { if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
    if (cur) lines.push(cur);
    return lines.slice(0, 4);
  }
  // fit: the widest the text may be (mm); the size shrinks for long words so nothing runs off the card.
  function qsFit(text, size, max, k) { var n = String(text || '').length || 1, w = n * size * (k || 0.56); return w > max ? Math.max(size * 0.38, size * max / w) : size; }
  function qsText(x, y, size, text, o) {
    o = o || {};
    if (o.fit) { var longest = (o.wrap ? qsWrap(text, o.wrap) : [String(text || '')]).reduce(function (a, l) { return l.length > a.length ? l : a; }, ''); size = qsFit(longest, size, o.fit, o.k); }
    var lines = o.wrap ? qsWrap(text, o.wrap) : [String(text || '')], lh = size * (o.lh || 1.18);
    return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" fill="' + (o.fill || '#000') + '" font-family="' + (o.font || QS_FONTS.clean[1]) + '"' +
      (o.weight ? ' font-weight="' + o.weight + '"' : '') + (o.anchor ? ' text-anchor="' + o.anchor + '"' : '') + (o.italic ? ' font-style="italic"' : '') +
      (o.ls ? ' letter-spacing="' + o.ls + '"' : '') + (o.rotate ? ' transform="rotate(' + o.rotate + ' ' + x + ' ' + y + ')"' : '') + '>' +
      lines.map(function (l, i) { return '<tspan x="' + x + '" dy="' + (i ? lh : 0) + '">' + esc(l) + '</tspan>'; }).join('') + '</text>';
  }
  function qsStars(cx, y, size, fill) {
    var one = function (x) {
      var p = [], R = size / 2, r = R * 0.45;
      for (var i = 0; i < 10; i++) { var a = Math.PI / 5 * i - Math.PI / 2, rr = i % 2 ? r : R; p.push((x + Math.cos(a) * rr).toFixed(2) + ' ' + (y + Math.sin(a) * rr).toFixed(2)); }
      return '<path d="M' + p.join('L') + 'Z" fill="' + fill + '"/>';
    };
    return [-2, -1, 0, 1, 2].map(function (k) { return one(cx + k * size * 1.25); }).join('');
  }

  // ----- the designs: each returns its size in mm and the SVG inside -----
  // c = { p: palette, f: font stack, t: texts, num: table name, shop, qr: function (size, x, y, extra) }
  var QS_TPL = {
    tent: { name: 'Tent card', note: 'Folds in two and stands on the table', w: 100, h: 140, num: true, draw: function (c) {
      var p = c.p;
      return '<rect width="100" height="140" fill="' + p[1] + '"/>' +
        '<circle cx="104" cy="98" r="22" fill="' + p[3] + '"/><path d="M78 6c10 2 18 10 20 22-10-2-18-10-20-22z M86 30c8 0 14 6 15 14-8 0-14-6-15-14z" fill="' + p[4] + '"/>' +
        qsText(10, 30, 15, c.t.title || c.shop, { fill: p[2], font: c.f, italic: c.font === 'serif', weight: 800, rotate: -5, fit: 76, k: .66 }) +
        qsText(10, 52, 5, (c.t.top || 'SCAN TO ORDER').toUpperCase(), { fill: p[2], weight: 800, ls: 1.6, font: c.f }) +
        c.qr(46, 10, 58) +
        qsText(10, 114, 3.6, c.t.line || 'Scan the code to see our menu and place your order', { fill: p[2], wrap: 34, weight: 600 }) +
        qsText(10, 132, 5, c.num ? 'Table ' + c.num : (c.t.foot || ''), { fill: p[2], weight: 800, font: c.f });
    } },
    stand: { name: 'Acrylic stand', note: 'For L-shaped or T-shaped acrylic holders', w: 100, h: 150, num: true, draw: function (c) {
      var p = c.p;
      return '<rect width="100" height="150" fill="#FFFFFF"/><path d="M0 0h100v62c-30 10-70 10-100 0z" fill="' + p[1] + '"/>' +
        qsText(50, 26, 14, c.t.title || 'Scan for menu', { fill: p[2], font: c.f, weight: 800, anchor: 'middle', wrap: 13, lh: 1.02, fit: 88, k: .64 }) +
        qsText(50, 54, 4, c.t.top || c.shop, { fill: p[2], anchor: 'middle', weight: 700 }) +
        c.qr(56, 22, 70) +
        (c.num ? '<rect x="32" y="131" width="36" height="11" rx="5.5" fill="' + p[3] + '"/>' + qsText(50, 139, 5, 'TABLE ' + c.num, { fill: qsLum(p[3]) > 0.4 ? '#111' : '#FFF', anchor: 'middle', weight: 800, ls: 0.6 }) : qsText(50, 140, 4, c.t.foot || '', { fill: '#333', anchor: 'middle' }));
    } },
    block: { name: 'Wooden block card', note: 'Arched card for a wooden slot stand', w: 90, h: 110, num: true, draw: function (c) {
      var p = c.p;
      return '<path d="M0 110V24a24 24 0 0 1 24-24h42a24 24 0 0 1 24 24v86z" fill="' + p[2] + '"/>' +
        '<circle cx="10" cy="100" r="16" fill="none" stroke="' + p[4] + '" stroke-width="1.2" opacity=".6"/><circle cx="84" cy="10" r="12" fill="none" stroke="' + p[4] + '" stroke-width="1.2" opacity=".6"/>' +
        qsText(45, 16, 4.2, c.t.top || c.shop, { fill: p[1], anchor: 'middle', weight: 800, ls: 0.8, fit: 70 }) +
        c.qr(54, 18, 20, { dark: p[1] }) +
        qsText(45, 84, 6, (c.t.title || 'Scan for').toUpperCase(), { fill: p[1], anchor: 'middle', weight: 800, font: c.f, fit: 76, k: .66 }) +
        qsText(45, 99.5, 12, (c.t.line || 'Menu').toUpperCase(), { fill: p[1], anchor: 'middle', weight: 800, font: c.f, fit: 76, k: .66 }) +
        (c.num ? qsText(45, 106, 3.4, 'Table ' + c.num, { fill: p[1], anchor: 'middle', weight: 700 }) : '');
    } },
    disc: { name: 'Number disc', note: 'Round table number for a card stand', w: 90, h: 90, num: true, draw: function (c) {
      var p = c.p;
      return '<circle cx="45" cy="45" r="45" fill="' + p[1] + '"/>' +
        qsText(45, 46, 26, c.num || '7', { fill: p[2], anchor: 'middle', weight: 900, font: c.f, fit: 56, k: .66 }) +
        c.qr(26, 32, 56, { tileR: 4 }) +
        qsText(45, 87, 2.8, c.t.top || 'Scan to order', { fill: p[2], anchor: 'middle', weight: 700 });
    } },
    edge: { name: 'Table edge tag', note: 'Small square that sits on the table edge', w: 60, h: 60, num: true, draw: function (c) {
      var p = c.p;
      return '<rect width="60" height="60" fill="' + p[4] + '"/>' +
        qsText(5, 26, 18, c.num || '62', { fill: p[2], weight: 900, font: c.f, fit: 50, k: .66 }) +
        qsText(5, 41, 4.4, c.t.title || 'menu', { fill: p[2], weight: 700, rotate: 0 }) + qsText(5, 47, 4.4, c.t.line || 'and order', { fill: p[2], weight: 700 }) +
        c.qr(24, 33, 32, { tileR: 3 });
    } },
    review: { name: 'Review card', note: 'Ask for a Google review (use your review link)', w: 90, h: 140, num: false, target: 'url', draw: function (c) {
      var p = c.p, bg = qsLum(p[1]) > 0.5 ? p[1] : '#EDEDEB', ink = qsLum(p[1]) > 0.5 ? p[2] : '#2B2B2B';
      return '<rect width="90" height="140" rx="6" fill="' + bg + '"/>' +
        qsText(45, 24, 15, c.t.title || 'PLEASE', { fill: ink, anchor: 'middle', font: QS_FONTS.serif[1], ls: 1.5 }) +
        qsText(45, 36, 7.2, c.t.top || 'leave us a review', { fill: ink, anchor: 'middle', font: QS_FONTS.serif[1], italic: true }) +
        c.qr(50, 20, 44) +
        qsText(45, 107, 3.8, c.t.line || 'Please scan the QR code to review us and help spread the word!', { fill: ink, anchor: 'middle', wrap: 34 }) +
        qsStars(45, 124, 6, '#E3B23C') +
        qsText(45, 135, 3.2, c.shop, { fill: ink, anchor: 'middle', weight: 700 });
    } },
    sticker: { name: 'Round sticker', note: 'For takeaway bags and boxes', w: 70, h: 70, num: false, draw: function (c) {
      var col = c.qrc;
      return '<circle cx="35" cy="35" r="35" fill="' + col.light + '"/>' + c.qr(50, 10, 10, { tileR: 0, logo: c.logoMark }) ;
    } },
    bagtag: { name: 'Bag sticker', note: 'Die-cut sticker with your name on top', w: 62, h: 74, num: false, draw: function (c) {
      var p = c.p, ink = c.qrc.dark;
      return '<rect width="62" height="74" rx="8" fill="#FFFFFF" stroke="#E5E5E5" stroke-width=".4"/>' +
        qsText(31, 13, 8, c.t.title || c.shop, { fill: ink, anchor: 'middle', weight: 900, font: c.f, fit: 54, k: .64 }) +
        c.qr(52, 5, 18, { light: '#FFFFFF', dark: ink, finder: 'circle', tileR: 0 });
    } },
    pay: { name: 'Scan to pay', note: 'UPI payment stand for the counter', w: 100, h: 150, num: false, target: 'upi', draw: function (c) {
      var p = c.p;
      return '<rect width="100" height="150" rx="4" fill="' + p[1] + '"/>' +
        qsText(50, 22, 12, c.t.title || 'Scan to pay', { fill: p[2], anchor: 'middle', weight: 900, font: c.f, fit: 88, k: .64 }) +
        qsText(50, 32, 4, c.t.top || 'Any UPI app · GPay · PhonePe · Paytm', { fill: p[2], anchor: 'middle', weight: 600 }) +
        '<rect x="16" y="38" width="68" height="68" rx="6" fill="#FFFFFF"/>' + c.qr(60, 20, 42, { light: '#FFFFFF', dark: '#111111' }) +
        qsText(50, 118, 5.4, c.shop, { fill: p[2], anchor: 'middle', weight: 800, fit: 88, k: .64 }) +
        qsText(50, 126, 3.6, c.upi || '', { fill: p[2], anchor: 'middle' }) +
        qsText(50, 142, 3.2, c.t.line || 'Show the payment screen to the cashier', { fill: p[2], anchor: 'middle', wrap: 44 });
    } },
    pickup: { name: 'Pick-up sign', note: 'Counter sign, landscape', w: 150, h: 100, num: false, draw: function (c) {
      var p = c.p;
      return '<rect width="150" height="100" rx="5" fill="' + p[1] + '"/>' +
        qsText(10, 34, 15, (c.t.title || 'Pick up here').toUpperCase(), { fill: p[2], weight: 900, font: c.f, wrap: 9, lh: 1.25, fit: 72, k: .66 }) +
        qsText(10, 86, 4.6, c.t.line || 'Scan to order ahead and skip the queue', { fill: p[2], weight: 600, wrap: 30 }) +
        c.qr(52, 90, 24, { tileR: 4 });
    } },
    poster: { name: 'Art poster', note: 'A5 poster with a pattern QR', w: 148, h: 210, num: false, draw: function (c) {
      var p = c.p, bg = qsLum(p[1]) > 0.6 ? p[1] : '#F5F4F0', ink = c.qrc.dark;
      return '<rect width="148" height="210" fill="' + bg + '"/>' +
        qsText(12, 34, 20, c.t.title || c.shop, { fill: ink, weight: 900, font: c.f, wrap: 12, lh: 1.02, fit: 124, k: .64 }) +
        qsText(12, 60, 5, c.t.top || 'Freshly made. Order from your table.', { fill: ink }) + '<rect x="12" y="64" width="124" height=".5" fill="' + ink + '"/>' +
        c.qr(100, 24, 74, { light: bg, tileR: 0 }) +
        '<rect x="12" y="180" width="66" height="13" rx="3" fill="' + p[3] + '"/>' + qsText(45, 189, 5, c.t.line || 'Scan to see the menu', { fill: qsLum(p[3]) > 0.4 ? '#111' : '#FFF', anchor: 'middle', weight: 700 }) +
        qsText(12, 202, 4, c.t.foot || '', { fill: ink, weight: 700 });
    } },
    numtent: { name: 'Table number tent', note: 'Wide tent: logo, table number and QR', w: 140, h: 60, num: true, draw: function (c) {
      var p = c.p;
      return '<rect width="140" height="60" rx="3" fill="' + p[1] + '"/>' +
        '<circle cx="22" cy="30" r="14" fill="none" stroke="' + p[2] + '" stroke-width=".8"/>' + qsText(22, 31.5, 4.4, (c.t.top || c.shop).slice(0, 14), { fill: p[2], anchor: 'middle', weight: 800, fit: 24 }) +
        qsText(62, 15, 4.4, 'TABLE', { fill: p[2], anchor: 'middle', weight: 800, ls: 1 }) +
        qsText(62, 47, 22, c.num || '15', { fill: p[2], anchor: 'middle', weight: 900, font: c.f, fit: 46, k: .66 }) +
        c.qr(38, 94, 5, { tileR: 3 }) + qsText(113, 56, 3, (c.t.line || 'Scan to order').toUpperCase(), { fill: p[2], anchor: 'middle', weight: 800, ls: .6 });
    } }
  };
  var QS_ORDER = ['tent', 'stand', 'block', 'disc', 'edge', 'numtent', 'review', 'sticker', 'bagtag', 'pay', 'pickup', 'poster'];

  // ----- saved design (synced with the shop's settings) -----
  function qsCfg() {
    var d = (S.settings && S.settings.qrStudio) || {};
    return { tpl: QS_TPL[d.tpl] ? d.tpl : 'tent', pal: QS_PAL[d.pal] || d.pal === 'custom' ? d.pal : 'forest', custom: d.custom || null, shape: d.shape || 'rounded', finder: d.finder || 'rounded', font: QS_FONTS[d.font] ? d.font : 'display',
      texts: d.texts || {}, url: d.url || '', logo: d.logo || '', useLogo: d.useLogo !== false, target: d.target || 'table', tables: d.tables || 'all', copies: d.copies || 1 };
  }
  function qsSave(fn) {
    var d = qsCfg(); fn(d);
    S.settings.qrStudio = d; persist([kvOp('settings')]);
  }
  function qsUpi() { var pay = S.settings.pay || {}; return pay.upiId ? 'upi://pay?pa=' + encodeURIComponent(pay.upiId) + '&pn=' + encodeURIComponent((S.settings.shop && S.settings.shop.name) || 'Shop') + '&cu=INR' : ''; }
  function qsTables() { return (typeof tqr === 'function' && tqr().tables) || []; }
  // What the QR opens, for one card. Returns '' when it cannot be made yet (and why, in qsWhy).
  function qsTarget(d, tpl, table) {
    var t = tpl.target || d.target;
    if (t === 'upi') return qsUpi();
    if (t === 'url') return /^https?:\/\/[^\s<>"]{4,}$/i.test(d.url) ? d.url : '';
    if (table) return tqrLink(table.token);
    var any = qsTables()[0]; return any ? tqrLink(any.token) : '';
  }
  function qsWhy(d, tpl) {
    var t = tpl.target || d.target;
    if (t === 'upi') return (S.settings.pay || {}).upiId ? '' : 'Add your UPI ID first (Settings > UPI).';
    if (t === 'url') return /^https?:\/\/[^\s<>"]{4,}$/i.test(d.url) ? '' : 'Paste the link the QR should open (it starts with https://).';
    return qsTables().length ? '' : 'Turn on Table QR ordering first (Settings > Table QR ordering), so each table has its QR.';
  }
  // The logo in the middle of the QR: the shop's own picture, else its initials.
  function qsLogoMark(d) {
    if (!d.useLogo) return '';
    if (d.logo) return d.logo;
    var nm = ((S.settings.shop && S.settings.shop.name) || 'K').replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/);
    return ((nm[0] || 'K')[0] + (nm[1] ? nm[1][0] : '')).toUpperCase();
  }
  // One card as a whole SVG (width/height in mm). sample: draw with a sample table when none exists (preview only).
  function qsCard(key, d, table, opts) {
    opts = opts || {};
    var tpl = QS_TPL[key], p = qsPalOf(d), qrc = qsQrColours(p, opts.dark);
    var text = qsTarget(d, tpl, table) || 'https://www.kirobill.com';
    var logoMark = qsLogoMark(d);
    var c = { p: p, f: QS_FONTS[d.font][1], font: d.font, t: d.texts[key] || {}, num: table ? table.name : (tpl.num ? '4' : ''), shop: (S.settings.shop && S.settings.shop.name) || 'Your shop', qrc: qrc, logoMark: logoMark,
      upi: (S.settings.pay || {}).upiId || '',
      qr: function (size, x, y, extra) {
        extra = extra || {};
        return qsQrSvg(text, { size: size, x: x, y: y, dark: extra.dark && qsContrast(extra.dark, extra.light || qrc.light) >= 4.5 ? extra.dark : qrc.dark, light: extra.light || qrc.light,
          shape: d.shape, finder: extra.finder || d.finder, logo: extra.logo !== undefined ? extra.logo : logoMark, tileR: extra.tileR });
      } };
    return '<svg xmlns="http://www.w3.org/2000/svg" class="qs-card" data-tpl="' + key + '" viewBox="0 0 ' + tpl.w + ' ' + tpl.h + '" width="' + tpl.w + 'mm" height="' + tpl.h + 'mm" role="img" aria-label="' + esc(tpl.name + (table ? ', table ' + table.name : '')) + '">' + tpl.draw(c) + '</svg>';
  }
  function qsSafe(d) {
    var q = qsQrColours(qsPalOf(d)), art = d.shape === 'bean' || d.shape === 'flower' || d.shape === 'leaf';
    return { ok: !q.swapped, ratio: q.ratio, swapped: q.swapped, art: art };
  }

  // ----- the screen -----
  SCREEN_PERM.qrStudio = 'settings';
  if (typeof SCREEN_NAME !== 'undefined') SCREEN_NAME.qrStudio = 'QR designs';
  if (typeof WS_OF !== 'undefined') WS_OF.qrStudio = 'setup';
  SCREENS.qrStudio = function () {
    setTop('surface');
    var d = qsCfg(), tpl = QS_TPL[d.tpl], why = qsWhy(d, tpl), safe = qsSafe(d), tables = qsTables();
    var chip = function (act, val, label, on, extra) { return '<button type="button" class="qs-chip' + (on ? ' on' : '') + '" data-act="' + act + '" data-arg="' + val + '" aria-pressed="' + !!on + '"' + (extra || '') + '>' + label + '</button>'; };
    var gallery = QS_ORDER.map(function (k) {
      return '<button type="button" class="qs-thumb' + (k === d.tpl ? ' on' : '') + '" data-act="qsTpl" data-arg="' + k + '" aria-pressed="' + (k === d.tpl) + '"><span class="qs-tview">' + qsCard(k, d, null) + '</span><span class="qs-tname">' + esc(QS_TPL[k].name) + '</span></button>';
    }).join('');
    var t = d.texts[d.tpl] || {};
    var field = function (k, label, ph) { return '<label class="qs-field"><span>' + label + '</span><input class="input" data-ch="qsText" data-arg="' + k + '" maxlength="60" value="' + esc(t[k] || '') + '" placeholder="' + esc(ph) + '"></label>'; };
    var targetRow = tpl.target ? '<p class="t2 qs-note">' + (tpl.target === 'upi' ? 'This design opens your UPI payment.' : 'This design opens your own link.') + '</p>'
      : '<div class="qs-chips" role="group" aria-label="What the QR opens">' + QS_TARGETS.map(function (x) { return chip('qsTarget', x[0], x[1], d.target === x[0]); }).join('') + '</div>';
    var urlRow = (tpl.target || d.target) === 'url' ? '<label class="qs-field"><span>Link the QR opens</span><input class="input" type="url" data-ch="qsUrl" value="' + esc(d.url) + '" placeholder="https://g.page/r/your-review-link"></label>' : '';
    var preview = qsCard(d.tpl, d, null);
    var count = (tpl.num && (tpl.target || d.target) === 'table') ? (d.tables === 'all' ? tables.length : (d.tables || []).length) : d.copies;
    return '<div class="screen qs">' + '<div class="topbar"><button class="back" data-act="back" aria-label="Back">' + ic('back', 24, 2) + '</button><h1>QR designs</h1></div>' +
      '<p class="t2 qs-lead">Pick a design, make it yours, and print one for every table. Each table gets its own working QR.</p>' +
      '<section class="qs-gallery" aria-label="Designs">' + gallery + '</section>' +
      '<div class="qs-work">' +
        '<section class="qs-stage" aria-label="Preview"><div class="qs-preview">' + preview + '</div>' +
          '<p class="qs-safe ' + (safe.ok ? 'ok' : 'warn') + '" role="status">' + ic(safe.ok ? 'check' : 'alert', 16, 2.4) +
            (safe.ok ? 'Phones can read this QR (contrast ' + safe.ratio.toFixed(1) + ' : 1).' : 'These colours are too close for a QR, so it prints in black on white.') +
            (safe.art ? ' Pattern dots: scan one printed copy before printing them all.' : '') + '</p>' +
          '<p class="t2 qs-size">' + esc(tpl.name) + ': ' + tpl.w + ' × ' + tpl.h + ' mm. ' + esc(tpl.note) + '.' + (function () { var x = qsSheets(Object.assign({}, d, { copies: 1, tables: [] })); return ' On A4: ' + x.per + ' per page' + (x.scale < 1 ? ' (at ' + Math.round(x.scale * 100) + '%)' : '') + '.'; })() + '</p></section>' +
        '<section class="qs-panel" aria-label="Edit the design">' +
          '<h2 class="qs-h">Colours</h2><div class="qs-swatches">' + Object.keys(QS_PAL).map(function (k) { var p = QS_PAL[k]; return '<button type="button" class="qs-sw' + (k === d.pal ? ' on' : '') + '" data-act="qsPal" data-arg="' + k + '" aria-pressed="' + (k === d.pal) + '" aria-label="' + p[0] + '" title="' + p[0] + '"><i style="background:' + p[1] + '"></i><i style="background:' + p[2] + '"></i><i style="background:' + p[3] + '"></i></button>'; }).join('') + '</div>' +
          '<button type="button" class="qs-chip qs-custom' + (d.pal === 'custom' ? ' on' : '') + '" data-act="qsPal" data-arg="custom" aria-pressed="' + (d.pal === 'custom') + '">Custom colours</button>' +
          (d.pal === 'custom' ? '<div class="qs-pickers">' + [['bg', 'Background'], ['ink', 'Text'], ['acc', 'Accent']].map(function (x) {
            var v = qsPalOf(d)[{ bg: 1, ink: 2, acc: 3 }[x[0]]];
            return '<label class="qs-pick"><span>' + x[1] + '</span><span class="qs-pickrow"><input type="color" data-ch="qsColor" data-arg="' + x[0] + '" value="' + v + '" aria-label="' + x[1] + ' colour"><input class="input qs-hex" data-ch="qsHex" data-arg="' + x[0] + '" value="' + v + '" maxlength="7" spellcheck="false" aria-label="' + x[1] + ' colour code"></span></label>';
          }).join('') + '</div>' : '') +
          '<h2 class="qs-h">QR dots</h2><div class="qs-chips">' + QS_SHAPES.map(function (x) { return chip('qsShape', x[0], x[1], d.shape === x[0]); }).join('') + '</div>' +
          '<h2 class="qs-h">QR corners</h2><div class="qs-chips">' + QS_FINDERS.map(function (x) { return chip('qsFinder', x[0], x[1], d.finder === x[0]); }).join('') + '</div>' +
          '<h2 class="qs-h">Font</h2><div class="qs-chips">' + Object.keys(QS_FONTS).map(function (k) { return chip('qsFont', k, '<span style="font-family:' + esc(QS_FONTS[k][1]).replace(/&#39;/g, "'") + '">' + QS_FONTS[k][0] + '</span>', d.font === k); }).join('') + '</div>' +
          '<h2 class="qs-h">Logo in the QR</h2><div class="qs-chips">' + chip('qsLogo', 'on', d.logo ? 'Your logo' : 'Shop initials', d.useLogo) + chip('qsLogo', 'off', 'No logo', !d.useLogo) +
            '<label class="qs-chip qs-up">' + (d.logo ? 'Change logo' : 'Upload logo') + '<input type="file" accept="image/*" class="sr-only" data-ch="qsLogoFile"></label>' + (d.logo ? chip('qsLogoDel', '1', 'Remove logo', false) : '') + '</div>' +
          '<h2 class="qs-h">Words</h2>' + field('title', 'Headline', d.tpl === 'review' ? 'PLEASE' : (S.settings.shop && S.settings.shop.name) || 'Scan for menu') + field('top', 'Small line', 'Scan to order') + field('line', 'Message', 'Scan the code to see our menu and place your order') + field('foot', 'Bottom line', 'www.yourshop.in') +
          '<h2 class="qs-h">The QR opens</h2>' + targetRow + urlRow +
          (tpl.num && (tpl.target || d.target) === 'table' ? '<p class="t2 qs-note">' + (tables.length ? 'One card for each of your ' + tables.length + ' tables, each with its own QR and number.' : '') + '</p>'
            : '<label class="qs-field qs-copies"><span>Copies</span><input class="input" type="number" min="1" max="200" inputmode="numeric" data-ch="qsCopies" value="' + esc(d.copies) + '"></label>') +
          (why ? '<p class="qs-why" role="alert">' + esc(why) + '</p>' : '') +
          '<div class="qs-actions"><button type="button" class="btn btn-primary" data-act="qsPrint"' + (why ? ' disabled' : '') + '>' + ic('printer', 18, 2.2) + 'Print ' + (count || 0) + ' on A4</button>' +
          '<button type="button" class="btn btn-soft" data-act="qsPng"' + (why ? ' disabled' : '') + '>' + ic('download', 18, 2.2) + 'Image for a print shop</button></div>' +
        '</section></div></div>';
  };
  ACT.qrStudio = function () { if (!need('settings', 'Ask the owner or a manager.')) return; go('qrStudio'); };
  ACT.qsTpl = function (el) { qsSave(function (d) { d.tpl = el.dataset.arg; }); render(); };
  ACT.qsPal = function (el) {
    var k = el.dataset.arg;
    qsSave(function (d) { if (k === 'custom' && !d.custom) { var p = qsPalOf(d); d.custom = { bg: p[1], ink: p[2], acc: p[3] }; } d.pal = k; });
    render();
  };
  function qsSetColor(which, v) {
    v = String(v || '').trim(); if (/^[0-9A-Fa-f]{6}$/.test(v)) v = '#' + v;
    if (!QS_HEX.test(v) || ['bg', 'ink', 'acc'].indexOf(which) < 0) return toast('Type a colour code like #B81104.');
    qsSave(function (d) { var p = qsPalOf(d); d.custom = Object.assign({ bg: p[1], ink: p[2], acc: p[3] }, d.custom); d.custom[which] = v.toUpperCase(); d.pal = 'custom'; });
    render();
  }
  CH.qsColor = function (el) { qsSetColor(el.dataset.arg, el.value); };
  CH.qsHex = function (el) { qsSetColor(el.dataset.arg, el.value); };
  ACT.qsShape = function (el) { qsSave(function (d) { d.shape = el.dataset.arg; }); render(); };
  ACT.qsFinder = function (el) { qsSave(function (d) { d.finder = el.dataset.arg; }); render(); };
  ACT.qsFont = function (el) { qsSave(function (d) { d.font = el.dataset.arg; }); render(); };
  ACT.qsTarget = function (el) { qsSave(function (d) { d.target = el.dataset.arg; }); render(); };
  ACT.qsLogo = function (el) { qsSave(function (d) { d.useLogo = el.dataset.arg === 'on'; }); render(); };
  ACT.qsLogoDel = function () { qsSave(function (d) { d.logo = ''; }); render(); };
  CH.qsText = function (el) {
    var k = el.dataset.arg, v = el.value.replace(/[\u0000-\u001f<>]/g, '').slice(0, 60);
    qsSave(function (d) { var t = d.texts[d.tpl] = Object.assign({}, d.texts[d.tpl]); if (v.trim()) t[k] = v; else delete t[k]; });
    render();
  };
  CH.qsUrl = function (el) {
    var v = el.value.trim();
    if (v && !/^https?:\/\/[^\s<>"]{4,}$/i.test(v)) { toast('Paste a full link that starts with https://'); return; }
    qsSave(function (d) { d.url = v; }); render();
  };
  CH.qsCopies = function (el) { var n = Math.max(1, Math.min(200, Math.round(+el.value || 1))); qsSave(function (d) { d.copies = n; }); render(); };
  // Logo: made small on this device (fits in 240 px, PNG keeps a see-through background), at most about 60 KB.
  CH.qsLogoFile = function (el) {
    var f = el.files && el.files[0]; el.value = ''; if (!f) return;
    if (!/^image\//.test(f.type || '')) return toast('Choose a picture (PNG or JPG).');
    var url = URL.createObjectURL(f), img = new Image();
    img.onload = function () {
      var k = Math.min(1, 240 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      var out = cv.toDataURL('image/png'); if (out.length > 80000) out = cv.toDataURL('image/webp', 0.85);
      if (out.length > 80000) return toast('That logo is too detailed. Try a simpler picture.');
      qsSave(function (d) { d.logo = out; d.useLogo = true; }); render();
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('Could not read that picture. Try a PNG or JPG.'); };
    img.src = url;
  };

  // ----- printing: A4 sheets, as many cards as fit, with thin cut marks -----
  function qsCards(d) {
    var tpl = QS_TPL[d.tpl], out = [];
    if (tpl.num && (tpl.target || d.target) === 'table') {
      var list = qsTables().filter(function (x) { return d.tables === 'all' || (d.tables || []).indexOf(x.tableId) >= 0; });
      list.forEach(function (x) { out.push(qsCard(d.tpl, d, x)); });
    } else for (var i = 0; i < d.copies; i++) out.push(qsCard(d.tpl, d, null));
    return out;
  }
  // A4 (194 x 281 mm inside the margins). A card may print at 95% or 90% when that fits more on a page
  // (two 100 mm tent cards do not fit across A4 at full size, but four fit at 95%).
  function qsSheets(d) {
    var tpl = QS_TPL[d.tpl], W = 194, H = 281, gap = 4, best = null;
    [1, 0.95, 0.9].forEach(function (k) {
      var w = tpl.w * k, h = tpl.h * k, per = Math.max(1, Math.floor((W + gap) / (w + gap))) * Math.max(1, Math.floor((H + gap) / (h + gap)));
      if (!best || per > best.per) best = { k: k, per: per, w: w, h: h, cols: Math.max(1, Math.floor((W + gap) / (w + gap))) };
    });
    var cards = qsCards(d), pages = [];
    for (var i = 0; i < cards.length; i += best.per) {
      pages.push('<div class="qs-page" style="display:grid;grid-template-columns:repeat(' + best.cols + ',' + best.w + 'mm);gap:' + gap + 'mm;justify-content:center;align-content:start;page-break-after:always;padding-top:1mm">' +
        cards.slice(i, i + best.per).map(function (c) { return '<div class="qs-cut" style="outline:.2mm dashed #bbb;outline-offset:1mm;width:' + best.w + 'mm;height:' + best.h + 'mm;line-height:0">' + c + '</div>'; }).join('') + '</div>');
    }
    return { html: pages.join(''), count: cards.length, pages: pages.length, scale: best.k, per: best.per };
  }
  ACT.qsPrint = function () {
    var d = qsCfg(), why = qsWhy(d, QS_TPL[d.tpl]); if (why) return toast(why);
    var s = qsSheets(d); if (!s.count) return toast('No tables chosen.');
    var st = document.getElementById('qs-page-css') || document.createElement('style');
    st.id = 'qs-page-css';
    st.textContent = '@media print { @page { size: A4; margin: 8mm; } #print-area { width: auto !important; max-width: 100% !important; padding: 0 !important; } #print-area .qs-cut svg { width: 100%; height: 100%; } }';
    document.head.appendChild(st);
    var done = function () { var x = document.getElementById('qs-page-css'); if (x) x.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); setTimeout(done, 120000);
    printHtml(s.html, 'report', null, { width: 194, name: 'A4' });
    persist([auditOp('QR designs printed', QS_TPL[d.tpl].name + ': ' + s.count + ' on ' + s.pages + ' A4 ' + (s.pages === 1 ? 'page' : 'pages') + (s.scale < 1 ? ' at ' + Math.round(s.scale * 100) + '%' : ''))]);
    if (s.scale < 1) toast('Printed at ' + Math.round(s.scale * 100) + '% so ' + s.per + ' fit on each A4 page.');
  };

  // ---------- The saved design everywhere a table QR shows (owner 2 Jan 2027) ----------
  // "All the QR styles must be in the tables too: the same saved, selected QR." The table list in QR orders,
  // Print / Print all there, and the Table QR cards in Tables now use the design saved in QR designs:
  // its card (when it is a table card; else the Tent card), colours, dot and corner style, and logo.
  function qsTableTpl(d) { var t = QS_TPL[d.tpl]; return t && t.num && !t.target ? d.tpl : 'tent'; }
  function qsTableCfg(ids) { var d = qsCfg(); d.tpl = qsTableTpl(d); d.target = 'table'; d.tables = ids || 'all'; return d; }
  // One table's card (saved design) for the QR orders list.
  function qsTableCard(x) { var d = qsTableCfg(); return qsCard(d.tpl, d, x); }
  // Just the QR, in the saved dot/corner style, colours and logo, for any link (Table QR cards in Tables).
  function qsStyledQr(text, px, label) {
    var d = qsCfg(), q = qsQrColours(qsPalOf(d));
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="' + px + '" height="' + px + '" role="img" aria-label="' + esc(label || 'QR code') + '">' +
      qsQrSvg(text, { size: 100, x: 0, y: 0, dark: q.dark, light: q.light, shape: d.shape, finder: d.finder, logo: qsLogoMark(d) }) + '</svg>';
  }
  // Print / Print all in QR orders: the saved design on A4, one card per table, with cut lines.
  ACT.tqrPrint = function (el) {
    var id = el && el.dataset ? el.dataset.arg : '';
    var d = qsTableCfg(id ? [id] : 'all');
    if (!qsTables().some(function (x) { return !id || x.tableId === id; })) return;
    var s = qsSheets(d); if (!s.count) return;
    var st = document.getElementById('qs-page-css') || document.createElement('style');
    st.id = 'qs-page-css';
    st.textContent = '@media print { @page { size: A4; margin: 8mm; } #print-area { width: auto !important; max-width: 100% !important; padding: 0 !important; } #print-area .qs-cut svg { width: 100%; height: 100%; } }';
    document.head.appendChild(st);
    var done = function () { var x = document.getElementById('qs-page-css'); if (x) x.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); setTimeout(done, 120000);
    printHtml(s.html, 'report', null, { width: 194, name: 'A4' });
    persist([auditOp('QR designs printed', QS_TPL[d.tpl].name + ': ' + s.count + ' table ' + (s.count === 1 ? 'card' : 'cards') + ' from QR orders')]);
  };
  // One card as a 300 dpi PNG (fonts inside the picture), for a print shop.
  function qsFontCss() {
    var css = '';
    try { [].forEach.call(document.styleSheets, function (sh) { var r; try { r = sh.cssRules; } catch (e) { return; } [].forEach.call(r || [], function (x) { if (x.type === 5 && /KIRO Display/.test(x.cssText)) css += x.cssText; }); }); } catch (e) {}
    return css;
  }
  function qsPngOf(svg) {
    return new Promise(function (ok, bad) {
      var m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg); if (!m) return bad(new Error('x'));
      var k = 300 / 25.4, w = Math.round(+m[1] * k), h = Math.round(+m[2] * k);
      // Pixel size instead of millimetres, and the font placed just inside the opening <svg ...> tag.
      var sized = svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="' + w + '" height="' + h + '"'), open = sized.indexOf('>') + 1;
      var full = sized.slice(0, open) + '<style>' + qsFontCss().replace(/</g, '') + '</style>' + sized.slice(open);
      var img = new Image();
      img.onload = function () { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h); cv.toBlob(function (b) { b ? ok(b) : bad(new Error('x')); }, 'image/png'); };
      img.onerror = function () { bad(new Error('x')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(full);
    });
  }
  ACT.qsPng = function () {
    var d = qsCfg(), why = qsWhy(d, QS_TPL[d.tpl]); if (why) return toast(why);
    var cards = qsCards(d); if (!cards.length) return;
    qsPngOf(cards[0]).then(function (b) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'kiro-' + d.tpl + '-' + new Date().toISOString().slice(0, 10) + '.png';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      toast('Image saved: ' + QS_TPL[d.tpl].name + ', 300 dpi' + (cards.length > 1 ? ' (the first card; print the rest on A4)' : ''));
    }, function () { toast('Could not make the image on this device. Use Print on A4 instead.'); });
  };
  window.__kiroQs = { palOf: qsPalOf, card: qsCard, cfg: qsCfg, tpl: QS_TPL, order: QS_ORDER, pal: QS_PAL, shapes: QS_SHAPES, finders: QS_FINDERS, contrast: qsContrast, png: qsPngOf, sheets: qsSheets };
