/*
 * KIRO end-to-end encryption core (stage 1, 15 Dec 2026). WhatsApp-style, for a shop's own data.
 *
 * Plain words:
 *  - Every phone or browser that joins a shop gets its own lock (a key pair). The private half never leaves it.
 *  - The shop has one data key. It is sent to each approved phone locked to that phone's own lock ("envelope"),
 *    so the server only ever stores locked envelopes and scrambled records.
 *  - A new phone joins by showing a QR; an existing phone scans it, both show the same 60-digit safety number,
 *    and the owner's phone signs the list of approved phones, so the server cannot sneak in its own phone.
 *  - A 64-digit recovery code (like WhatsApp's encrypted backup key) can unlock the data if every phone is lost.
 *  - Removing a phone makes a new data key ("epoch"). Old keys travel inside a keyring locked by the new key.
 *
 * Only the browser's built-in Web Crypto is used (no outside code). It is in every Android Chrome since 2017,
 * which is why the curve is P-256: X25519 (WhatsApp's curve) is not in Web Crypto on many cheap Android phones yet.
 * Algorithms: ECDH P-256 + HKDF-SHA-256 + AES-256-GCM (envelopes), AES-256-GCM (records),
 * ECDSA P-256 SHA-256 (device list), HMAC-SHA-256 (blind index), PBKDF2-SHA-256 600,000 rounds (recovery code).
 *
 * Works in browsers and in Node 20+ (globalThis.crypto). No dependencies.
 */
var KiroE2EE = (function () {
  'use strict';
  var C = globalThis.crypto, S = C && C.subtle;
  var TE = new TextEncoder(), TD = new TextDecoder();
  var V = 1;
  var MAX_RECORD_BYTES = 256 * 1024;
  var PBKDF2_ROUNDS = 600000;

  function need(cond, msg) { if (!cond) throw new Error(msg); }
  need(S, 'This browser cannot encrypt (Web Crypto missing). Update the browser.');

  // ---------- bytes ----------
  function b64u(bytes) {
    var u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), s = '';
    for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(s) {
    need(typeof s === 'string' && /^[A-Za-z0-9_-]*$/.test(s), 'Bad encoded data');
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var b = atob(s), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }
  function rand(n) { var u = new Uint8Array(n); C.getRandomValues(u); return u; }
  function cat() {
    var len = 0, i; for (i = 0; i < arguments.length; i++) len += arguments[i].length;
    var out = new Uint8Array(len), o = 0;
    for (i = 0; i < arguments.length; i++) { out.set(arguments[i], o); o += arguments[i].length; }
    return out;
  }
  function eq(a, b) { if (a.length !== b.length) return false; var d = 0; for (var i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
  // Context strings are joined with a separator that cannot appear inside ids, so "a|b"+"c" never equals "a"+"b|c".
  function ctx(parts) {
    parts.forEach(function (p) { need(typeof p === 'string' || typeof p === 'number', 'Bad context'); need(String(p).indexOf('\u0000') < 0, 'Bad context'); });
    return TE.encode(parts.join('\u0000'));
  }
  function uuidish(s) { return typeof s === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(s); }

  // ---------- device identity ----------
  // Private keys are made NON-EXTRACTABLE: even code running in the page cannot read them out, only use them.
  // Store the returned object in IndexedDB as-is (CryptoKey objects can be stored there).
  async function newDevice() {
    var enc = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    var sig = await S.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
    var encPub = new Uint8Array(await S.exportKey('raw', enc.publicKey));
    var sigPub = new Uint8Array(await S.exportKey('raw', sig.publicKey));
    var id = b64u((new Uint8Array(await S.digest('SHA-256', cat(encPub, sigPub)))).subarray(0, 16));
    return { deviceId: id, encPub: b64u(encPub), sigPub: b64u(sigPub), encPriv: enc.privateKey, sigPriv: sig.privateKey };
  }
  async function deviceIdOf(encPubB64, sigPubB64) {
    return b64u((new Uint8Array(await S.digest('SHA-256', cat(unb64u(encPubB64), unb64u(sigPubB64))))).subarray(0, 16));
  }
  function publicCard(dev) { return { v: V, d: dev.deviceId, e: dev.encPub, s: dev.sigPub }; }
  // What a new phone shows as a QR. Short enough for a normal QR code.
  function linkQrText(dev, name) {
    var card = publicCard(dev); card.n = String(name || '').slice(0, 30);
    return 'KIROLINK:' + b64u(TE.encode(JSON.stringify(card)));
  }
  async function readLinkQr(text) {
    need(typeof text === 'string' && text.indexOf('KIROLINK:') === 0 && text.length < 1200, 'This is not a KIRO link code.');
    var c; try { c = JSON.parse(TD.decode(unb64u(text.slice(9)))); } catch (e) { throw new Error('This is not a KIRO link code.'); }
    need(c && c.v === V && typeof c.e === 'string' && typeof c.s === 'string', 'This is not a KIRO link code.');
    await S.importKey('raw', unb64u(c.e), { name: 'ECDH', namedCurve: 'P-256' }, true, []);   // throws if not a real point
    await S.importKey('raw', unb64u(c.s), { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
    need(await deviceIdOf(c.e, c.s) === c.d, 'The link code is damaged. Show it again.');
    return { deviceId: c.d, encPub: c.e, sigPub: c.s, name: String(c.n || '').slice(0, 30) };
  }

  // ---------- safety number (both phones show the same 60 digits; the person compares them) ----------
  async function oneSide(card) {
    var h = cat(unb64u(card.encPub), unb64u(card.sigPub));
    for (var i = 0; i < 1024; i++) h = new Uint8Array(await S.digest('SHA-256', cat(h, unb64u(card.encPub))));
    var out = '';
    for (var j = 0; j < 6; j++) {   // 6 blocks of 5 digits from 5-byte chunks
      var n = 0; for (var k = 0; k < 5; k++) n = n * 256 + h[j * 5 + k];
      out += String(n % 100000).padStart(5, '0');
    }
    return out;
  }
  async function safetyNumber(cardA, cardB) {
    var a = await oneSide(cardA), b = await oneSide(cardB);
    var s = a < b ? a + b : b + a;               // same order on both phones
    return s.match(/.{5}/g).join(' ');
  }

  // ---------- shop data key ----------
  async function newShopKey(epoch) {
    return { epoch: epoch || 1, raw: rand(32) };
  }
  async function hkdf(raw, info, usage) {
    var base = await S.importKey('raw', raw, 'HKDF', false, ['deriveKey', 'deriveBits']);
    if (usage === 'hmac') return S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: TE.encode(info) }, base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
    return S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: TE.encode(info) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  // Turns a shop key into ready-to-use keys. Keep the result in memory while the app is open.
  async function openShopKey(sk) {
    need(sk && sk.raw instanceof Uint8Array && sk.raw.length === 32 && Number.isInteger(sk.epoch) && sk.epoch > 0, 'Bad shop key');
    return { epoch: sk.epoch, data: await hkdf(sk.raw, 'kiro/v1/records', 'aes'), index: await hkdf(sk.raw, 'kiro/v1/blind-index', 'hmac'),
      ring: await hkdf(sk.raw, 'kiro/v1/keyring', 'aes') };
  }

  // ---------- envelopes: the shop key locked to one device ----------
  async function wrapForDevice(sk, companyId, card) {
    need(uuidish(companyId) && uuidish(card.deviceId), 'Bad ids');
    need(await deviceIdOf(card.encPub, card.sigPub) === card.deviceId, 'Device card does not match its id');
    var peer = await S.importKey('raw', unb64u(card.encPub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    var eph = await S.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    var epk = new Uint8Array(await S.exportKey('raw', eph.publicKey));
    var shared = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: peer }, eph.privateKey, 256));
    var info = ctx(['kiro/v1/envelope', companyId, card.deviceId, sk.epoch]);
    var base = await S.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
    var k = await S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: epk, info: info }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    var iv = rand(12);
    var ct = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv: iv, additionalData: info }, k, sk.raw));
    return { v: V, kind: 'device', epoch: sk.epoch, to: card.deviceId, epk: b64u(epk), iv: b64u(iv), ct: b64u(ct) };
  }
  async function unwrapOnDevice(env, companyId, dev) {
    need(env && env.v === V && env.kind === 'device' && env.to === dev.deviceId, 'This key is not for this phone.');
    var epk = unb64u(env.epk);
    var peer = await S.importKey('raw', epk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    var shared = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: peer }, dev.encPriv, 256));
    var info = ctx(['kiro/v1/envelope', companyId, dev.deviceId, env.epoch]);
    var base = await S.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
    var k = await S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: epk, info: info }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    try {
      var raw = new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: unb64u(env.iv), additionalData: info }, k, unb64u(env.ct)));
      return { epoch: env.epoch, raw: raw };
    } catch (e) { throw new Error('This key could not be opened on this phone.'); }
  }

  // ---------- recovery code (64 digits, like WhatsApp's encrypted backup key) ----------
  function newRecoveryCode() {
    var d = '', u = rand(64);
    for (var i = 0; i < 64; i++) { while (u[i] >= 250) u[i] = rand(1)[0]; d += String(u[i] % 10); }  // no bias
    return d.match(/.{4}/g).join(' ');
  }
  function cleanCode(code) {
    var d = String(code || '').replace(/[\s-]/g, '');
    need(/^[0-9]{64}$/.test(d), 'The recovery code is 64 digits. Check it and try again.');
    return d;
  }
  async function codeKey(code, salt, rounds, usage) {
    var base = await S.importKey('raw', TE.encode(cleanCode(code)), 'PBKDF2', false, ['deriveKey']);
    return S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
  }
  async function wrapWithRecovery(sk, companyId, code, rounds) {
    rounds = rounds || PBKDF2_ROUNDS;
    var salt = rand(16), iv = rand(12), info = ctx(['kiro/v1/recovery', companyId, sk.epoch]);
    var k = await codeKey(code, salt, rounds, 'encrypt');
    var ct = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv: iv, additionalData: info }, k, sk.raw));
    return { v: V, kind: 'recovery', epoch: sk.epoch, kdf: 'PBKDF2-SHA256', rounds: rounds, salt: b64u(salt), iv: b64u(iv), ct: b64u(ct) };
  }
  async function unwrapWithRecovery(env, companyId, code) {
    need(env && env.v === V && env.kind === 'recovery' && env.rounds >= 100000, 'This is not a KIRO recovery key.');
    var info = ctx(['kiro/v1/recovery', companyId, env.epoch]);
    var k = await codeKey(code, unb64u(env.salt), env.rounds, 'decrypt');
    try {
      return { epoch: env.epoch, raw: new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: unb64u(env.iv), additionalData: info }, k, unb64u(env.ct))) };
    } catch (e) { throw new Error('The recovery code is wrong.'); }
  }

  // ---------- records ----------
  // The record's shop, kind, id and version are sealed into the encryption, so the server cannot move a
  // record to another shop, swap two bills, or replay an old version as a new one.
  async function encryptRecord(keys, meta, obj) {
    need(uuidish(meta.companyId) && uuidish(meta.kind) && uuidish(String(meta.id)) && Number.isInteger(meta.version) && meta.version >= 0, 'Bad record details');
    var pt = TE.encode(JSON.stringify(obj));
    need(pt.length <= MAX_RECORD_BYTES, 'This record is too big to save.');
    var iv = rand(12), aad = ctx(['kiro/v1/record', meta.companyId, meta.kind, String(meta.id), meta.version, keys.epoch]);
    var ct = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv: iv, additionalData: aad }, keys.data, pt));
    return { v: V, e: keys.epoch, iv: b64u(iv), ct: b64u(ct) };
  }
  // keysByEpoch: { [epoch]: openedKeys } so old records stay readable after a key change.
  async function decryptRecord(keysByEpoch, meta, box) {
    need(box && box.v === V && Number.isInteger(box.e), 'Not an encrypted KIRO record');
    var keys = keysByEpoch[box.e]; need(keys, 'The key for this record is missing on this phone.');
    var aad = ctx(['kiro/v1/record', meta.companyId, meta.kind, String(meta.id), meta.version, box.e]);
    var pt;
    try { pt = await S.decrypt({ name: 'AES-GCM', iv: unb64u(box.iv), additionalData: aad }, keys.data, unb64u(box.ct)); }
    catch (e) { throw new Error('This record was changed or does not belong here. It was not opened.'); }
    return JSON.parse(TD.decode(pt));
  }

  // ---------- blind index ----------
  // Lets the server refuse two bills with the same number without learning the number.
  // Same shop + same value = same tag; a different shop gets a different tag.
  async function blindIndex(keys, field, value) {
    need(uuidish(field), 'Bad field');
    var mac = new Uint8Array(await S.sign('HMAC', keys.index, ctx(['kiro/v1/bi', field, String(value)])));
    return b64u(mac.subarray(0, 20));
  }

  // ---------- keyring: old keys locked by the newest key ----------
  async function sealKeyring(newKeys, companyId, oldShopKeys) {
    var list = oldShopKeys.map(function (k) { return { e: k.epoch, k: b64u(k.raw) }; });
    var iv = rand(12), aad = ctx(['kiro/v1/keyring', companyId, newKeys.epoch]);
    var ct = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv: iv, additionalData: aad }, newKeys.ring, TE.encode(JSON.stringify(list))));
    return { v: V, kind: 'keyring', epoch: newKeys.epoch, iv: b64u(iv), ct: b64u(ct) };
  }
  async function openKeyring(newKeys, companyId, box) {
    need(box && box.v === V && box.kind === 'keyring' && box.epoch === newKeys.epoch, 'Bad keyring');
    var aad = ctx(['kiro/v1/keyring', companyId, box.epoch]), pt;
    try { pt = await S.decrypt({ name: 'AES-GCM', iv: unb64u(box.iv), additionalData: aad }, newKeys.ring, unb64u(box.ct)); }
    catch (e) { throw new Error('The old keys could not be opened.'); }
    return JSON.parse(TD.decode(pt)).map(function (x) { return { epoch: x.e, raw: unb64u(x.k) }; });
  }

  // ---------- signed device list (stops the server from adding its own phone) ----------
  async function signDeviceList(owner, companyId, version, devices) {
    need(Number.isInteger(version) && version > 0, 'Bad version');
    var list = devices.map(function (d) { return { d: d.deviceId, e: d.encPub, s: d.sigPub, n: String(d.name || '').slice(0, 30), r: d.role || 'staff' }; })
      .sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    var body = JSON.stringify({ v: V, c: companyId, ver: version, by: owner.deviceId, list: list });
    var sig = new Uint8Array(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, owner.sigPriv, TE.encode(body)));
    return { body: body, sig: b64u(sig) };
  }
  // ownerSigPub comes from the owner's card that this phone already trusts (checked by safety number), never from the server.
  async function verifyDeviceList(signed, ownerSigPub, companyId, minVersion) {
    var key = await S.importKey('raw', unb64u(ownerSigPub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    var ok = await S.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(signed.sig), TE.encode(signed.body));
    need(ok, 'The phone list is not signed by the owner. Do not trust it.');
    var b = JSON.parse(signed.body);
    need(b.v === V && b.c === companyId, 'The phone list is for another shop.');
    need(b.ver >= (minVersion || 1), 'This is an old phone list. Someone may be replaying it.');
    for (var i = 0; i < b.list.length; i++) need(await deviceIdOf(b.list[i].e, b.list[i].s) === b.list[i].d, 'The phone list is damaged.');
    return { version: b.ver, by: b.by, devices: b.list.map(function (x) { return { deviceId: x.d, encPub: x.e, sigPub: x.s, name: x.n, role: x.r }; }) };
  }

  return {
    version: V, newDevice: newDevice, publicCard: publicCard, linkQrText: linkQrText, readLinkQr: readLinkQr, safetyNumber: safetyNumber,
    newShopKey: newShopKey, openShopKey: openShopKey, wrapForDevice: wrapForDevice, unwrapOnDevice: unwrapOnDevice,
    newRecoveryCode: newRecoveryCode, wrapWithRecovery: wrapWithRecovery, unwrapWithRecovery: unwrapWithRecovery,
    encryptRecord: encryptRecord, decryptRecord: decryptRecord, blindIndex: blindIndex, sealKeyring: sealKeyring, openKeyring: openKeyring,
    signDeviceList: signDeviceList, verifyDeviceList: verifyDeviceList, _b64u: b64u, _unb64u: unb64u, _eq: eq
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = KiroE2EE;
