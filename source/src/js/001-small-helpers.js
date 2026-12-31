  // ---------- small helpers ----------
  // Store app (App Store / Google Play, 24 Dec 2026). The iPhone/iPad app opens KIRO with ?src=ios-store (and adds
  // "KIROiOS/" to its user agent); the Android app opens it with ?src=android-store. In the store apps KIRO shows no
  // plan prices and no buttons or links to buy or renew a plan outside the store (Apple 3.1.1(a), Google Play Payments):
  // plans are arranged with the KIRO team directly. Customers' bill payments are not affected (goods and services).
  var STORE_APP = (function () {
    try {
      var q = new URLSearchParams(location.search).get('src');
      if (q === 'ios-store' || q === 'android-store') sessionStorage.setItem('kiro-store', q);
      var v = sessionStorage.getItem('kiro-store') || '';
      if (!v && /KIROiOS\//.test(navigator.userAgent)) v = 'ios-store';
      if (!v && String(document.referrer).indexOf('android-app://com.kirotick.pos') === 0) v = 'android-store';
      if (v) { sessionStorage.setItem('kiro-store', v); document.documentElement.classList.add('kiro-store'); }
      return v;
    } catch (e) { return ''; }
  })();
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // "|| 0" turns minus zero into zero, so the screen never shows "-₹0".
  function money(p) { return E.formatINR(p || 0); }
  function moneyC(p) { return E.formatINR(p || 0, { compact: true }); }
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function nowIso() { return new Date().toISOString(); }
  function dayKeyOf(iso) { return E.dateParts(new Date(iso), TZ).key; }
  function todayKey() { return E.dateParts(new Date(), TZ).key; }
  function shiftDay(key, delta) {
    var d = new Date(key + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + delta);
    return E.dateParts(d, TZ).key;
  }
  var tFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
  var dFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
  var wFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'long' });
  var sdFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, weekday: 'short', day: 'numeric' });
  function fmtTime(iso) { return tFmt.format(new Date(iso)).toLowerCase(); }
  function fmtDate(iso) { return dFmt.format(new Date(iso)); }
  function minsSince(iso) { return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000)); }
  function round3(n) { return Math.round(n * 1000) / 1000; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  var ICONS = {
    // Wine glass, for the Liquor Station (31 Dec 2026).
    cup: '<path d="M7 3h10l-1 6a4 4 0 0 1-8 0z"/><path d="M12 13v7"/><path d="M8 21h8"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    // Dining table with two chairs, seen from the front (7 Dec 2026).
    table: '<circle cx="12" cy="12" r="4.6"/><rect x="9.25" y="2.5" width="5.5" height="2.6" rx="1.3"/><rect x="9.25" y="18.9" width="5.5" height="2.6" rx="1.3"/><rect x="2.5" y="9.25" width="2.6" height="5.5" rx="1.3"/><rect x="18.9" y="9.25" width="2.6" height="5.5" rx="1.3"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    up: '<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14"/><path d="M6 13l6 6 6-6"/>',
    pot: '<path d="M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z"/><path d="M2.5 11h19"/><path d="M9 7.5c0-1.4 1-1.6 1-3"/><path d="M14 7.5c0-1.4 1-1.6 1-3"/>',
    snow: '<path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5"/><path d="M9.5 4l2.5 2 2.5-2M9.5 20l2.5-2 2.5 2M4 10l3 .5-1 3M20 14l-3-.5 1-3M4 14l3-.5-1-3M20 10l-3 .5 1 3"/>',
    tree: '<path d="M12 21v-5"/><path d="M12 3c3.3 0 6 2.7 6 6 0 1.2-.4 2.3-1 3.2A3.5 3.5 0 0 1 14.5 18h-5A3.5 3.5 0 0 1 7 12.2 5.9 5.9 0 0 1 6 9c0-3.3 2.7-6 6-6z"/>',
    stairs: '<path d="M3 20h5v-5h5v-5h5V5h3"/><path d="M3 20h18"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 13.9c1.8 1 3 3 3 5.6"/>',
    dinein: '<path d="M7 3v8"/><path d="M4.5 3v5a2.5 2.5 0 0 0 5 0V3"/><path d="M7 11v10"/><path d="M17 3c-1.7 1.2-2.5 3.3-2.5 6v3h2.5v9"/>',
    takeaway: '<path d="M4 9.5h16l-1.8 10a1.2 1.2 0 0 1-1.2 1H7a1.2 1.2 0 0 1-1.2-1z"/><path d="M4 9.5 6.5 5h11L20 9.5"/><path d="M9.5 5l-.8 4.5M14.5 5l.8 4.5"/><path d="M9 4.2c0-1 1.3-1.7 3-1.7s3 .7 3 1.7"/>',
    scooter: '<circle cx="6" cy="17" r="2.6"/><circle cx="18" cy="17" r="2.6"/><path d="M8.6 17h6.8"/><path d="M14 5h3l2.6 9.4"/><path d="M3.4 14.6 6 10.5h6.5l2.2 4.6"/>',
    bag: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V7a3 3 0 0 1 6 0v1"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2z"/><path d="M19 14v1"/><path d="M14 19h1"/><path d="M18 18h2v2h-2z"/>',
    book: '<path d="M19 3H8a3 3 0 0 0-3 3v13a2 2 0 0 0 2 2h12z"/><path d="M5 18a2 2 0 0 1 2-2h12"/><path d="M9 7h6"/><path d="M9 10.5h4"/>',
    receipt: '<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h3"/>',
    wallet: '<rect x="3" y="6.5" width="18" height="13.5" rx="2.5"/><path d="M3 10.5h18"/><path d="M15 15.5h3"/><path d="M6.5 6.5l8.5-3 1.2 3"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    spray: '<path d="M9 10h6v10a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z"/><path d="M10 10V7h4v3"/><path d="M14 7.5h3l1.5-2"/><path d="M19.5 3.5h.01M21 5.5h.01M21 2h.01"/>',
    plate: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9"/>',
    utensils: '<path d="M7 3v7"/><path d="M4.5 3v5a2.5 2.5 0 0 0 5 0V3"/><path d="M7 10.5V21"/><path d="M17 3c-1.9 0-3 2.2-3 5s1.1 4.5 3 4.5 3-1.7 3-4.5-1.1-5-3-5z"/><path d="M17 12.5V21"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    scale: '<path d="M5 20h14"/><path d="M12 20V7"/><path d="M6 7h12"/><path d="M12 4.5v2.5"/><path d="M6 7l-3 6.5a3 3 0 0 0 6 0z"/><path d="M18 7l-3 6.5a3 3 0 0 0 6 0z"/>',
    box: '<path d="M4 7.5l8-4 8 4v9l-8 4-8-4z"/><path d="M4 7.5l8 4 8-4"/><path d="M12 11.5v9"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
    home: '<path d="M4 10.5L12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.8"/><rect x="13" y="13" width="7" height="7" rx="1.8"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    chart: '<path d="M5 20v-9"/><path d="M12 20V5"/><path d="M19 20v-6"/>',
    menu: '<rect x="9" y="5" width="30" height="38" rx="5" fill="#FF7A45"/><rect x="13" y="9" width="22" height="30" rx="3" fill="#FFF7ED"/><circle cx="24" cy="17" r="4.5" fill="#FFB020"/><rect x="16" y="25" width="16" height="2.6" rx="1.3" fill="#94A3B8"/><rect x="16" y="30" width="11" height="2.6" rx="1.3" fill="#94A3B8"/>',
    stock: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    userplus: '<circle cx="10" cy="8" r="3.6"/><path d="M3.5 20a6.5 6.5 0 0 1 13 0"/><path d="M19 8v6"/><path d="M16 11h6"/>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01"/><path d="M18 14.5v.01"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19"/><path d="M6.5 15h4"/>',
    split: '<path d="M6 4v5a6 6 0 0 0 12 0V4"/><path d="M12 15v6"/>',
    send: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
    printer: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4h-4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    x: '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
    funnel: '<path d="M3.5 5h17l-6.5 8v5.5l-4 2V13z"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M8 14h2"/><path d="M14 14h2"/><path d="M8 17.5h2"/>',
    percent: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
    sliders: '<path d="M4 7h10"/><path d="M18 7h2"/><circle cx="16" cy="7" r="2"/><path d="M4 17h4"/><path d="M12 17h8"/><circle cx="10" cy="17" r="2"/>',
    finger: '<path d="M12 11v3a6 6 0 0 1-1 3.5"/><path d="M8 12a4 4 0 0 1 8 0v2a10 10 0 0 1-.8 4"/><path d="M5.3 9.5A7 7 0 0 1 19 12v1"/><path d="M4 14v-1.5"/><path d="M7.5 4.6A9 9 0 0 1 20.5 9"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    pin: '<path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    download: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>',
    list: '<path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="M4.5 6h.01"/><path d="M4.5 12h.01"/><path d="M4.5 18h.01"/>',
    store: '<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9h16v2a3 3 0 0 1-5.3 2 3 3 0 0 1-5.4 0A3 3 0 0 1 4 11z"/><path d="M5 13v7h14v-7"/>',
    device: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
    note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/><path d="M8 9h8"/><path d="M8 12.5h5"/>',
    crown: '<path d="M3.5 8l4.5 4 4-7 4 7 4.5-4-2 11h-13z"/><path d="M5.5 19h13"/>',
    briefcase: '<rect x="3" y="7.5" width="18" height="12.5" rx="2.5"/><path d="M8.5 7.5V5.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    belloff: '<path d="M6 16v-5a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H8"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path d="M3 3l18 18"/>',
    dots: '<circle cx="12" cy="5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="19" r="1.6" fill="currentColor"/>'
  };
  function ic(name, size, sw) {
    size = size || 24;
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
  }
  function mark(type) {
    if (type === 'veg') return '<svg class="mark" viewBox="0 0 14 14" role="img" aria-label="Veg"><rect x="1" y="1" width="12" height="12" rx="2" fill="none" stroke="#1E8E3E" stroke-width="1.6"/><circle cx="7" cy="7" r="3" fill="#1E8E3E"/></svg>';
    if (type === 'nonveg') return '<svg class="mark" viewBox="0 0 14 14" role="img" aria-label="Non-veg"><rect x="1" y="1" width="12" height="12" rx="2" fill="none" stroke="#C62828" stroke-width="1.6"/><path d="M7 3.6l3.4 6H3.6z" fill="#C62828"/></svg>';
    if (type === 'egg') return '<svg class="mark" viewBox="0 0 14 14" role="img" aria-label="Contains egg"><rect x="1" y="1" width="12" height="12" rx="2" fill="none" stroke="#B7791F" stroke-width="1.6"/><ellipse cx="7" cy="7.3" rx="2.6" ry="3.2" fill="#B7791F"/></svg>';
    return '';
  }

  var TYPE_LABEL = { dine_in: 'Dine-in', takeaway: 'Takeaway', delivery: 'Delivery' };
  var METHOD_LABEL = { upi: 'UPI', cash: 'Cash', card: 'Card', credit: 'Credit', platform: 'Paid on the platform' };
  // UPI (G-01 interim, owner decision 15 Dec 2026, carried over from kiro-pos v1.1.0): KIRO cannot see the bank, so every
  // UPI payment needs the reference (UTR) the customer's app shows, and is marked as confirmed by the cashier only.
  var UPI_UNVERIFIED = 'UPI (confirmed by cashier, not verified)';
  function payLabel(p) { return p.gateway ? 'Online (Razorpay checked)' : p.method === 'upi' ? UPI_UNVERIFIED : METHOD_LABEL[p.method]; }
  function upiRefError(ref) {
    ref = String(ref || '').trim();
    if (!ref) return 'Type the UPI reference (UTR) shown in your UPI app for this payment.';
    if (!/^[A-Za-z0-9]{6,30}$/.test(ref)) return 'The UPI reference is 6 to 30 letters or numbers, no spaces.';
    return '';
  }
  // ---------- one settings layout for every settings screen (owner 20 Dec 2026) ----------
  // A grey heading, then a white group of equal rows: coloured icon, name, one line of help, and one control on the right.
  function sgHead(title, right) { return '<div class="zs-h"><h2>' + title + '</h2>' + (right ? '<span class="zs-hr">' + right + '</span>' : '') + '</div>'; }
  function sgGroup(rows, foot) { return '<div class="zs">' + rows + '</div>' + (foot ? '<p class="zs-f">' + foot + '</p>' : ''); }
  function sgRow(o) {
    // o: { icon, tone, title, sub, right, act, arg, aria }
    var inner = '<span class="zs-ic zs-' + (o.tone || 'grey') + '" aria-hidden="true">' + ic(o.icon || 'gear', 20, 2.1) + '</span>' +
      '<span class="zs-tx"><span class="zs-t">' + o.title + '</span>' + (o.sub ? '<span class="zs-s">' + o.sub + '</span>' : '') + '</span>' +
      (o.right != null ? '<span class="zs-r">' + o.right + '</span>' : (o.act ? '<span class="zs-go" aria-hidden="true">' + ic('chevron', 18, 2) + '</span>' : ''));
    return o.act ? '<button type="button" class="zs-row zs-btn" data-act="' + o.act + '"' + (o.arg != null ? ' data-arg="' + o.arg + '"' : '') + (o.aria ? ' aria-label="' + o.aria + '"' : '') + '>' + inner + '</button>'
      : '<div class="zs-row">' + inner + '</div>';
  }
  function sgSwitch(act, on, label, arg) { return '<button class="tgl" data-act="' + act + '"' + (arg != null ? ' data-arg="' + arg + '"' : '') + ' role="switch" aria-checked="' + on + '" aria-label="' + label + '"><span class="tgl-k"></span></button>'; }
  // Keyboard rule (owner 20 Dec 2026): on phones and tablets the keyboard never pops up by itself,
  // except for PIN and password boxes. On computers (mouse and keyboard) focusing a box is fine.
  function kbAuto(el) {
    if (!el) return false;
    var touch = document.documentElement.dataset.in === 'touch' || ('ontouchstart' in window && !(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches));
    if (!touch) return true;
    var tag = (el.tagName || '').toLowerCase(), id = (el.id || '') + ' ' + (el.name || '') + ' ' + (el.getAttribute('autocomplete') || '');
    if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return true;   // buttons and headings: no keyboard
    return el.type === 'password' || /pin|pass|otp|one-time-code/i.test(id);
  }
