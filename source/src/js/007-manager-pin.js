  // ---------- manager PIN ----------
  // PINs are stored only as a slow, salted fingerprint (PBKDF2-SHA-256, 100,000 rounds, Dec 2026), so a copied
  // phone database cannot be turned back into PINs quickly. Fingerprints made before Dec 2026 were one SHA-256;
  // they still work (pass the stored value as `stored`) and are upgraded the first time the right PIN is typed.
  var PIN_ROUNDS = 100000;
  function hexOf(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
  function pinIsOld(stored) { return !!stored && String(stored).indexOf('p2$') !== 0; }
  function pinDigest(label, salt, pin, stored) {
    if (!(window.crypto && crypto.subtle)) return Promise.reject(new Error('This browser can’t check PINs here. Open the app over https.'));
    var enc = new TextEncoder(), data = enc.encode(label + ':' + salt + ':' + pin);
    if (pinIsOld(stored)) return crypto.subtle.digest('SHA-256', data).then(hexOf);
    return crypto.subtle.importKey('raw', data, 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('kiro-pin-v2:' + salt), iterations: PIN_ROUNDS }, k, 256);
    }).then(function (b) { return 'p2$' + hexOf(b); });
  }
  function hashPin(pin, stored) { return pinDigest('kiro-pin', S.settings.pin.salt, pin, stored); }
  // Resolves true when a manager confirmed. If no PIN exists yet, asks to create one.
  function askPin(why) {
    return new Promise(function (resolve) {
      openSheet('pin', { why: why, resolve: resolve, setting: !S.settings.pin.hash, tries: 0 });
    });
  }
