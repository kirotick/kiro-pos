<script>
/*
 * KIRO POS app. Runs fully on the device (IndexedDB), works without internet once open.
 * All money maths goes through KiroEngine. Bills are never deleted; voids keep their number.
 */
(function () {
  'use strict';
  var E = window.KiroEngine, QR = window.KiroQR;
  var TZ = 'Asia/Kolkata';   // changes to the shop's time zone once settings load (applyCountry)
  // Countries (owner decision 30 Nov 2026: one KIRO for every country; US, UK, Canada, Australia, UAE first).
  // Tax rates checked 30 Nov 2026. US and Canada have no default rate: it depends on the address, so the owner types it.
  var COUNTRY = {
    IN: { name: 'India', cur: 'INR', locale: 'en-IN', tz: 'Asia/Kolkata', tax: 'GST', taxId: 'GSTIN', incl: false, receipt: 'TAX INVOICE', post: 'PIN code', region: 'State' },
    US: { name: 'United States', cur: 'USD', locale: 'en-US', tz: 'America/New_York', tax: 'Sales tax', taxId: 'Sales tax permit / EIN', incl: false, receipt: 'RECEIPT', post: 'ZIP code', region: 'State', rates: [] },
    GB: { name: 'United Kingdom', cur: 'GBP', locale: 'en-GB', tz: 'Europe/London', tax: 'VAT', taxId: 'VAT registration no.', re: /^(GB)?([0-9]{9}|[0-9]{12})$/, incl: true, receipt: 'VAT RECEIPT', post: 'Postcode', region: 'County', rates: [['vat20', 'VAT 20%', 'VAT', 2000], ['vat5', 'VAT 5%', 'VAT', 500]] },
    CA: { name: 'Canada', cur: 'CAD', locale: 'en-CA', tz: 'America/Toronto', tax: 'Sales tax', taxId: 'GST/HST number', re: /^[0-9]{9}RT[0-9]{4}$/, incl: false, receipt: 'RECEIPT', post: 'Postal code', region: 'Province', rates: [] },
    AU: { name: 'Australia', cur: 'AUD', locale: 'en-AU', tz: 'Australia/Sydney', tax: 'GST', taxId: 'ABN', re: /^[0-9]{11}$/, incl: true, receipt: 'TAX INVOICE', post: 'Postcode', region: 'State', rates: [['gst10', 'GST 10%', 'GST', 1000]] },
    AE: { name: 'United Arab Emirates', cur: 'AED', locale: 'en-AE', tz: 'Asia/Dubai', tax: 'VAT', taxId: 'TRN', re: /^[0-9]{15}$/, incl: true, receipt: 'TAX INVOICE', post: 'PO Box', region: 'Emirate', rates: [['vat5', 'VAT 5%', 'VAT', 500]] },
    ZZ: { name: 'Other country', cur: 'USD', locale: 'en-US', tz: 'UTC', tax: 'Tax', taxId: 'Tax ID', incl: false, receipt: 'RECEIPT', post: 'Postcode', region: 'Region', rates: [] }
  };
  var COUNTRY_ORDER = ['US', 'GB', 'CA', 'AU', 'AE', 'IN', 'ZZ'];
  var COUNTRY_FLAG = { US: '🇺🇸', GB: '🇬🇧', CA: '🇨🇦', AU: '🇦🇺', AE: '🇦🇪', IN: '🇮🇳', ZZ: '🌐' };
  // Delivery apps by country (owner decision 16 Dec 2026): orders come in through UrbanPiper, which KIRO will set up for
  // each shop on request. Lists checked on 16 Dec 2026 against UrbanPiper's own pages and docs. Australia is not listed by
  // UrbanPiper, so it shows "ask us". No app is live until UrbanPiper and the app itself approve the shop.
  // Letters and colours only: no app logos (each app's brand rules come with its approval).
  var DELIVERY_APPS = {
    IN: [['zomato', 'Zomato', 'z', '#CB202D'], ['swiggy', 'Swiggy', 'S', '#C2410C']],
    AE: [['talabat', 'Talabat', 't', '#E55B13'], ['careem', 'Careem', 'C', '#0F8A4F'], ['deliveroo', 'Deliveroo', 'D', '#00857B'], ['noonfood', 'Noon Food', 'N', '#7A6A00']],
    GB: [['deliveroo', 'Deliveroo', 'D', '#00857B'], ['justeat', 'Just Eat', 'J', '#C2410C'], ['ubereats', 'Uber Eats', 'U', '#047857']],
    US: [['doordash', 'DoorDash', 'D', '#C8170A'], ['ubereats', 'Uber Eats', 'U', '#047857']],
    CA: [['ubereats', 'Uber Eats', 'U', '#047857'], ['doordash', 'DoorDash', 'D', '#C8170A']],
    AU: [['ubereats', 'Uber Eats', 'U', '#047857'], ['doordash', 'DoorDash', 'D', '#C8170A']],
    ZZ: []
  };
  var APPS_CONFIRMED = { IN: 1, AE: 1, GB: 1, US: 1, CA: 1 };
  // Ways to take money by scanning or tapping, by country. The shop ticks the ones it wants and KIRO sets them up.
  var SCAN_PAY = {
    IN: [['upiqr', 'UPI QR on the bill', 'Any UPI app: PhonePe, Google Pay, Paytm, BHIM'], ['razorpay', 'Razorpay', 'UPI, cards and payment links'], ['cashfree', 'Cashfree', 'UPI, cards and payment links'], ['phonepebiz', 'PhonePe for Business', 'PhonePe QR and card machine'], ['paytmbiz', 'Paytm for Business', 'Paytm QR and card machine']],
    AE: [['cardtap', 'Card machine (tap or chip)', 'Visa, Mastercard, Apple Pay, Google Pay'], ['stripe', 'Stripe', 'QR code that opens a card payment page'], ['network', 'Network International', 'Card machine from your bank']],
    GB: [['cardtap', 'Card machine (tap or chip)', 'Visa, Mastercard, Apple Pay, Google Pay'], ['stripe', 'Stripe', 'QR code that opens a card payment page'], ['square', 'Square', 'Card reader and QR payment links']],
    US: [['cardtap', 'Card machine (tap or chip)', 'Visa, Mastercard, Amex, Apple Pay, Google Pay'], ['stripe', 'Stripe', 'QR code that opens a card payment page'], ['square', 'Square', 'Card reader and QR payment links']],
    CA: [['cardtap', 'Card machine (tap or chip)', 'Interac, Visa, Mastercard, Apple Pay'], ['stripe', 'Stripe', 'QR code that opens a card payment page'], ['square', 'Square', 'Card reader and QR payment links']],
    AU: [['cardtap', 'Card machine (tap or chip)', 'EFTPOS, Visa, Mastercard, Apple Pay'], ['stripe', 'Stripe', 'QR code that opens a card payment page'], ['square', 'Square', 'Card reader and QR payment links']],
    ZZ: [['cardtap', 'Card machine (tap or chip)', 'Cards from your bank'], ['stripe', 'Stripe', 'QR code that opens a card payment page, where Stripe works']]
  };
  function deliveryApps() { return (DELIVERY_APPS[ccode()] || []).map(function (a) { return { id: a[0], name: a[1], letter: a[2], color: a[3] }; }); }
  function deliveryAppIds() { return deliveryApps().map(function (a) { return a.id; }); }
  function deliveryAppsText() { var n = deliveryApps().map(function (a) { return a.name; }); return n.length ? n.join(', ') : 'delivery apps'; }
  function appName(id) { var all = [].concat.apply([], Object.keys(DELIVERY_APPS).map(function (k) { return DELIVERY_APPS[k]; })); var a = all.filter(function (x) { return x[0] === id; })[0]; return a ? a[1] : ''; }
  function appLook(id) { var all = [].concat.apply([], Object.keys(DELIVERY_APPS).map(function (k) { return DELIVERY_APPS[k]; })); var a = all.filter(function (x) { return x[0] === id; })[0]; return a ? [a[1], a[2], a[3]] : null; }
  function ccode() { return (S.settings && S.settings.country) || 'IN'; }
  function ctry() { return COUNTRY[ccode()] || COUNTRY.IN; }
  function isIN() { return ccode() === 'IN'; }
  function CURSYM() { return E.currency().symbol; }
  function inCur() { return isIN() ? ' in ' + 'rupees' : ''; }
  function taxWord() { return isIN() ? 'GST' : ctry().tax; }
  function countryTaxRates(cc) {
    if (cc === 'IN') return JSON.parse(JSON.stringify(DEFAULT_TAX));
    var c = COUNTRY[cc] || COUNTRY.ZZ;
    return [{ id: 'none', name: c.tax === 'VAT' ? 'No VAT' : 'No tax', components: [] }].concat((c.rates || []).map(function (r) {
      return { id: r[0], name: r[1], components: [{ code: r[2], bp: r[3] }] };
    }));
  }
  function defaultRateId(cc) { var r = countryTaxRates(cc); return r.length > 1 ? r[1].id : 'none'; }
  function applyCountry() {
    var st = S.settings, c = ctry();
    E.setCurrency((st && st.shop && st.shop.currency) || c.cur, (st && st.locale) || c.locale);
    TZ = (st && st.tz) || c.tz;
    // Clock and date formats follow the shop's time zone (and its country's date style outside India).
    var dl = isIN() ? 'en-IN' : c.locale;
    try {
      tFmt = new Intl.DateTimeFormat(dl, { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
      dFmt = new Intl.DateTimeFormat(dl, { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
      wFmt = new Intl.DateTimeFormat(dl, { timeZone: TZ, weekday: 'long' });
      sdFmt = new Intl.DateTimeFormat(dl, { timeZone: TZ, weekday: 'short', day: 'numeric' });
    } catch (e) { /* keep the previous formats */ }
    if (typeof PLANS !== 'undefined') PLANS[0].name = 'Basic';
  }
  // Phones: India keeps 10-digit mobiles (WhatsApp adds 91). Elsewhere the number is typed with its country code.
  // A wall-clock date and time in the shop's time zone, as a real moment (India: same as +05:30).
  function zonedTime(d, tm) {
    var g = new Date(d + 'T' + tm + ':00Z');
    if (isNaN(g.getTime())) return g;
    var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(g).forEach(function (x) { p[x.type] = x.value; });
    var asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    return new Date(g.getTime() - (asUtc - g.getTime()));
  }
  function validPhone(v) { return isIN() ? E.valid.phone(v) : /^\+?[0-9]{7,15}$/.test(String(v).replace(/[\s()-]/g, '')); }
  function phoneErr(indiaText) { return isIN() ? indiaText : 'Type the phone number with the country code, like +44 7700 900123.'; }
  function waNum(phone) { return !phone ? '' : isIN() ? '91' + phone : String(phone).replace(/[^0-9]/g, ''); }
  function phoneAttrs() { return isIN() ? 'inputmode="numeric" maxlength="10"' : 'inputmode="tel" maxlength="18"'; }
  // Currencies with 2 decimals, for "Other country".
  function twoDecimalCurrencies() {
    var all = [];
    try { all = Intl.supportedValuesOf('currency'); } catch (e) { all = ['USD', 'EUR', 'GBP', 'SGD', 'MYR', 'NZD', 'ZAR', 'CHF', 'SAR', 'QAR', 'NPR', 'LKR', 'BDT']; }
    return all.filter(function (c) { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits === 2; } catch (e) { return false; } });
  }
  var LATE_MIN = 45;
  var APP_VERSION = '0.1';
