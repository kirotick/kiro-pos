  // ---------- manager PIN ----------
  function hashPin(pin) {
    if (!(window.crypto && crypto.subtle)) return Promise.reject(new Error('This browser can’t check PINs here. Open the app over https.'));
    var data = new TextEncoder().encode('kiro-pin:' + S.settings.pin.salt + ':' + pin);
    return crypto.subtle.digest('SHA-256', data).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }
  // Resolves true when a manager confirmed. If no PIN exists yet, asks to create one.
  function askPin(why) {
    return new Promise(function (resolve) {
      openSheet('pin', { why: why, resolve: resolve, setting: !S.settings.pin.hash, tries: 0 });
    });
  }
