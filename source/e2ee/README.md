# KIRO end-to-end encryption (E2EE): design and stage 1

**Owner decision, 15 Dec 2026:** all shop data is end-to-end encrypted, WhatsApp-style, in the apps and on the websites. The owner chose this after being told the trade-offs (listed at the end).

## In plain words
- **Each device has its own lock.** Every phone, tablet or browser that joins a shop makes its own key pair. The private half stays inside that device and can't be copied out, even by code running in the app.
- **One data key per shop.** The shop's data key is sent to each approved device *locked to that device*. KIRO's server stores only these locked envelopes and scrambled records. It can't read bills, menus, customers or staff.
- **Joining works like WhatsApp linked devices.**
  1. The new device shows a QR.
  2. The owner's phone scans it.
  3. Both screens show the same 60-digit safety number, and the owner checks they match.
  4. The owner's phone signs the list of approved devices. Every device checks that signature, so the server can't secretly add a device of its own.
- **A recovery code works like WhatsApp's 64-digit backup key.** If every device is lost, this code unlocks the data. **Lose the code and every device, and the data is gone for good.** Nobody can recover it: not KIRO, not Supabase, not Claude.
- **Removing a device creates a new data key** (a new "epoch"). The removed device can't read anything new. Old keys travel inside a keyring locked by the new key, so the remaining devices still read old bills.

## How it differs from WhatsApp (honest)
| | WhatsApp | KIRO |
|---|---|---|
| What is protected | Messages between people | A shop's stored records, shared by its devices |
| Key agreement | X3DH + Double Ratchet, so every message has a new key (forward secrecy) | One data key per epoch, sent to devices by ECDH-P256 envelopes. Stored records must stay readable for years (GST), so a per-message ratchet doesn't fit. A new key on every device removal plays the same role |
| Curve | X25519 | P-256, because Web Crypto in many cheap Android phones doesn't have X25519 yet. It can be upgraded later through the version field `v` |
| Backups | 64-digit key or password | 64-digit recovery code, PBKDF2-SHA-256 with 600,000 rounds |
| Linked devices | QR + safety number | QR + 60-digit safety number + an owner-signed device list |

## What the server can still see (metadata)
- Which shop a record belongs to, its kind (bill, item, settings…), its id, its version and when it changed.
- Its size, and which device and user sent it.
- A **blind tag** of each bill number: a keyed fingerprint that lets the server refuse two bills with the same number without learning the number.
- **For online payments only:** the amount and the bill reference of that one payment. Razorpay needs them, so they can't be hidden from the payment server. The bill's contents stay encrypted.

## Algorithms (all built into Web Crypto; no outside code)
- **Device envelopes:** ECDH P-256 with a fresh one-time key, HKDF-SHA-256, then AES-256-GCM. The shop, device and epoch are sealed in.
- **Records:** AES-256-GCM with a random 96-bit nonce. The shop, kind, id, version and epoch are sealed in, so the server can't swap, move or replay records.
- **Device list:** ECDSA P-256 with SHA-256, signed by the owner's device. A version number stops old lists being replayed.
- **Blind index:** HMAC-SHA-256 with a key derived from the shop key.
- **Recovery:** PBKDF2-SHA-256, 600,000 rounds, 16-byte salt, 64 random digits (about 212 bits).
- **Private keys** are created non-extractable and stored as CryptoKey objects in IndexedDB.

## Stages
| Stage | What | Status |
|---|---|---|
| **1** | Crypto core `kiro-e2ee.js`, tests, this design | **This pull request** |
| 2 | Database: devices, envelopes, recovery box, signed device lists, blind bill-number tag; `pos_push` stores only encrypted records; tests including must-refuse checks | Next |
| 3 | POS app: create the shop key at setup, show the recovery code and make the owner type part of it back, encrypt before sync, "Link a device" QR screen, remove device with automatic key change | After 2 |
| 4 | Website as a linked device (like WhatsApp Web): the owner dashboard opens only after scanning a QR with the owner's phone. The admin page keeps seeing only plans and counts, never bills | After 3 |
| 5 | Moving existing shops: each phone encrypts its data the first time it syncs, and the server copy is replaced | With 3 |

## Trade-offs the owner accepted
1. **Lost code plus lost devices means lost data**, including GST records that must be kept for years. To reduce this, setup will force the owner to save the recovery code and type part of it back. It will also offer a printable recovery sheet.
2. **No server-side reports, GST e-invoice, Tally, Swiggy or Zomato processing** on encrypted data. Those must run on a device that holds the key.
3. **KIRO support can't see a shop's bills** to help. Only plan, counts and error codes are visible.
4. **The server can't check bill contents.** Duplicate bill numbers are still refused through the blind tag.
5. **A little slower:** about 1 ms per bill on a laptop, more on cheap phones. This is still far under the 10-second bill budget.

## Tests (stage 1)
- `node test/e2ee.test.js`: 45 checks, 21 of them must-refuse:
  - swapped QR keys;
  - another device opening an envelope;
  - an envelope moved to another shop;
  - one changed byte;
  - bill swap, replay, shop move or type change;
  - another shop's key;
  - a record over 256 KB;
  - a wrong or short recovery code, or a weakened recovery box;
  - a removed device reading new bills;
  - the server adding its own device;
  - a list signed by someone else;
  - an old list replayed;
  - a list for another shop.
- **Browser (Chromium):** a device saved to and read back from IndexedDB works, its private key can't be exported, and records, recovery, signing and safety numbers all work.
- **Speed on a laptop:** 1,000 bills encrypt and decrypt in well under a second.
- **Not tested yet:** cheap Android phones (stage 3), and an independent security review. Before real shops rely on this, a professional cryptography audit is strongly advised.
