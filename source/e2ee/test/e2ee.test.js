// Tests for the KIRO end-to-end encryption core. Run: node test/e2ee.test.js
// Lines starting "MUST REFUSE" check that an attack or mistake is stopped.
'use strict';
const K = require('../kiro-e2ee.js');
const SHOP = 'aaaaaaaa-0000-0000-0000-000000000001', SHOP2 = 'bbbbbbbb-0000-0000-0000-000000000002';
let pass = 0, fail = 0;
function check(name, ok, info) { if (ok) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (info ? '  ' + info : '')); } }
async function refuses(name, fn, words) {
  try { await fn(); check(name, false, 'was allowed'); }
  catch (e) { check(name, !words || String(e.message).includes(words), e.message); }
}

(async () => {
  // ---------- devices and linking ----------
  const owner = await K.newDevice(), cashier = await K.newDevice(), web = await K.newDevice(), thief = await K.newDevice();
  check('each device gets its own id', new Set([owner, cashier, web, thief].map((d) => d.deviceId)).size === 4);
  check('private keys cannot be read out of the device', owner.encPriv.extractable === false && owner.sigPriv.extractable === false);
  const qr = K.linkQrText(cashier, 'Counter 1');
  check('link QR is short enough for a phone camera', qr.length < 400, qr.length);
  const card = await K.readLinkQr(qr);
  check('owner reads the cashier phone from its QR', card.deviceId === cashier.deviceId && card.name === 'Counter 1');
  const tampered = 'KIROLINK:' + K._b64u(new TextEncoder().encode(JSON.stringify({ v: 1, d: cashier.deviceId, e: thief.encPub, s: thief.sigPub })));
  await refuses('MUST REFUSE: a QR whose keys were swapped (id no longer matches)', () => K.readLinkQr(tampered), 'damaged');
  await refuses('MUST REFUSE: a random QR', () => K.readLinkQr('upi://pay?pa=x@y'), 'not a KIRO link');
  const sA = await K.safetyNumber(owner, card), sB = await K.safetyNumber(cashier, owner);
  check('both phones show the same 60-digit safety number', sA === sB && /^(\d{5} ){11}\d{5}$/.test(sA), sA);
  check('a different phone gives a different safety number', (await K.safetyNumber(owner, thief)) !== sA);

  // ---------- shop key and envelopes ----------
  const sk1 = await K.newShopKey(1);
  const envCashier = await K.wrapForDevice(sk1, SHOP, card);
  check('envelope does not contain the key in readable form', !JSON.stringify(envCashier).includes(K._b64u(sk1.raw)));
  const got = await K.unwrapOnDevice(envCashier, SHOP, cashier);
  check('cashier phone opens its envelope and gets the same shop key', K._eq(got.raw, sk1.raw) && got.epoch === 1);
  await refuses('MUST REFUSE: another phone opens the cashier\'s envelope', () => K.unwrapOnDevice({ ...envCashier, to: thief.deviceId }, SHOP, thief), 'could not be opened');
  await refuses('MUST REFUSE: envelope moved to another shop', () => K.unwrapOnDevice(envCashier, SHOP2, cashier), 'could not be opened');
  await refuses('MUST REFUSE: envelope with a changed key epoch', () => K.unwrapOnDevice({ ...envCashier, epoch: 2 }, SHOP, cashier), 'could not be opened');
  const bad = { ...card, encPub: thief.encPub };
  await refuses('MUST REFUSE: wrapping for a card whose key does not match its id', () => K.wrapForDevice(sk1, SHOP, bad), 'does not match');

  // ---------- records ----------
  const keys1 = await K.openShopKey(sk1);
  const bill = { invoiceNo: 'A/101', lines: [{ name: 'Veg Biryani', qty: 2, pricePaise: 28000 }], totalPaise: 58800, customer: { name: 'राम', phone: '9876543210' } };
  const meta = { companyId: SHOP, kind: 'order', id: 'ord-1', version: 3 };
  const box = await K.encryptRecord(keys1, meta, bill);
  const boxText = JSON.stringify(box);
  check('server copy shows no bill number, name, phone or amount', !/A\/101|Biryani|9876543210|58800|राम/.test(boxText));
  check('record opens to exactly the same bill (Hindi text, paise as whole numbers)', JSON.stringify(await K.decryptRecord({ 1: keys1 }, meta, box)) === JSON.stringify(bill));
  const box2 = await K.encryptRecord(keys1, meta, bill);
  check('same bill encrypted twice looks different (fresh nonce)', box2.iv !== box.iv && box2.ct !== box.ct);
  await refuses('MUST REFUSE: one changed byte in the scrambled record', () => { const c = K._unb64u(box.ct); c[5] ^= 1; return K.decryptRecord({ 1: keys1 }, meta, { ...box, ct: K._b64u(c) }); }, 'was changed');
  await refuses('MUST REFUSE: server swaps this bill into another bill\'s place', () => K.decryptRecord({ 1: keys1 }, { ...meta, id: 'ord-2' }, box), 'was changed');
  await refuses('MUST REFUSE: server replays an old version as the new one', () => K.decryptRecord({ 1: keys1 }, { ...meta, version: 4 }, box), 'was changed');
  await refuses('MUST REFUSE: server moves the bill to another shop', () => K.decryptRecord({ 1: keys1 }, { ...meta, companyId: SHOP2 }, box), 'was changed');
  await refuses('MUST REFUSE: a record type changed (bill shown as expense)', () => K.decryptRecord({ 1: keys1 }, { ...meta, kind: 'expense' }, box), 'was changed');
  const otherShop = await K.openShopKey(await K.newShopKey(1));
  await refuses('MUST REFUSE: another shop\'s key opens this bill', () => K.decryptRecord({ 1: otherShop }, meta, box), 'was changed');
  await refuses('MUST REFUSE: record over 256 KB', () => K.encryptRecord(keys1, meta, { big: 'x'.repeat(300000) }), 'too big');

  // ---------- blind index ----------
  const t1 = await K.blindIndex(keys1, 'invoiceNo', 'A/101'), t2 = await K.blindIndex(keys1, 'invoiceNo', 'A/101');
  check('same bill number gives the same tag (server can refuse duplicates)', t1 === t2);
  check('tag does not show the bill number', !t1.includes('A/101') && t1.length === 27);
  check('different bill number gives a different tag', t1 !== (await K.blindIndex(keys1, 'invoiceNo', 'A/102')));
  check('another shop with the same bill number gets a different tag', t1 !== (await K.blindIndex(otherShop, 'invoiceNo', 'A/101')));

  // ---------- recovery code ----------
  const code = K.newRecoveryCode();
  check('recovery code is 64 digits in groups of 4', /^(\d{4} ){15}\d{4}$/.test(code), code);
  const recEnv = await K.wrapWithRecovery(sk1, SHOP, code, 100000);   // fewer rounds only to keep the test quick
  const rec = await K.unwrapWithRecovery(recEnv, SHOP, code.replace(/ /g, ''));
  check('all phones lost: recovery code brings back the shop key', K._eq(rec.raw, sk1.raw));
  await refuses('MUST REFUSE: wrong recovery code', () => { const d = code.replace(/ /g, ''); return K.unwrapWithRecovery(recEnv, SHOP, (d[0] === '1' ? '2' : '1') + d.slice(1)); }, 'wrong');
  await refuses('MUST REFUSE: recovery code with a missing digit', () => K.unwrapWithRecovery(recEnv, SHOP, code.slice(0, -1)), '64 digits');
  await refuses('MUST REFUSE: weakened recovery box (too few rounds)', () => K.unwrapWithRecovery({ ...recEnv, rounds: 10 }, SHOP, code), 'not a KIRO recovery');
  const defEnv = await K.wrapWithRecovery(sk1, SHOP, code);
  check('real recovery boxes use 600,000 rounds', defEnv.rounds === 600000);
  const codes = new Set(Array.from({ length: 200 }, () => K.newRecoveryCode()));
  check('200 recovery codes are all different', codes.size === 200);

  // ---------- removing a phone: new key, old bills still readable ----------
  const sk2 = await K.newShopKey(2), keys2 = await K.openShopKey(sk2);
  const ring = await K.sealKeyring(keys2, SHOP, [sk1]);
  const newBox = await K.encryptRecord(keys2, { ...meta, id: 'ord-9', version: 0 }, { invoiceNo: 'A/200' });
  const envWeb = await K.wrapForDevice(sk2, SHOP, web);
  const webKey2 = await K.openShopKey(await K.unwrapOnDevice(envWeb, SHOP, web));
  const old = await K.openKeyring(webKey2, SHOP, ring);
  const webKeys = { 2: webKey2, 1: await K.openShopKey(old[0]) };
  check('new phone reads new bills', (await K.decryptRecord(webKeys, { ...meta, id: 'ord-9', version: 0 }, newBox)).invoiceNo === 'A/200');
  check('new phone reads old bills through the keyring', (await K.decryptRecord(webKeys, meta, box)).invoiceNo === 'A/101');
  await refuses('MUST REFUSE: removed phone (only has the old key) reads new bills', () => K.decryptRecord({ 1: keys1 }, { ...meta, id: 'ord-9', version: 0 }, newBox), 'missing');

  // ---------- signed phone list ----------
  const list = await K.signDeviceList(owner, SHOP, 2, [{ ...owner, name: 'Owner', role: 'owner' }, { ...card, role: 'cashier' }, { ...web, name: 'Office PC' }]);
  const v = await K.verifyDeviceList(list, owner.sigPub, SHOP, 2);
  check('phones trust the owner-signed list (3 devices)', v.devices.length === 3 && v.version === 2);
  const forged = JSON.parse(list.body); forged.list.push({ d: thief.deviceId, e: thief.encPub, s: thief.sigPub, n: 'Server phone', r: 'owner' });
  await refuses('MUST REFUSE: server adds its own phone to the list', () => K.verifyDeviceList({ body: JSON.stringify(forged), sig: list.sig }, owner.sigPub, SHOP, 2), 'not signed by the owner');
  const thiefSigned = await K.signDeviceList(thief, SHOP, 3, [thief]);
  await refuses('MUST REFUSE: a list signed by someone who is not the owner', () => K.verifyDeviceList(thiefSigned, owner.sigPub, SHOP, 2), 'not signed by the owner');
  const oldList = await K.signDeviceList(owner, SHOP, 1, [owner, card, thief]);
  await refuses('MUST REFUSE: server replays an older list (with a removed phone)', () => K.verifyDeviceList(oldList, owner.sigPub, SHOP, 2), 'old phone list');
  await refuses('MUST REFUSE: list for another shop', () => K.verifyDeviceList(list, owner.sigPub, SHOP2, 2), 'another shop');

  // ---------- speed (cheap phones are slower; this is a desktop baseline) ----------
  let t0 = Date.now();
  const boxes = [];
  for (let i = 0; i < 1000; i++) boxes.push(await K.encryptRecord(keys1, { ...meta, id: 'o' + i, version: 1 }, bill));
  const encMs = Date.now() - t0; t0 = Date.now();
  for (let i = 0; i < 1000; i++) await K.decryptRecord({ 1: keys1 }, { ...meta, id: 'o' + i, version: 1 }, boxes[i]);
  const decMs = Date.now() - t0;
  check(`1,000 bills: encrypt ${encMs} ms, decrypt ${decMs} ms (well under the 10-second bill budget)`, encMs < 5000 && decMs < 5000);
  t0 = Date.now(); await K.wrapWithRecovery(sk1, SHOP, code); const recMs = Date.now() - t0;
  check(`recovery lock takes ${recMs} ms (slow on purpose, so guessing is slow)`, recMs > 50);

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL crashed: ' + e.stack); process.exit(1); });
