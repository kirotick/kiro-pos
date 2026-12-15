# Changelog for kiro-pos

All notable changes are recorded here. Versions follow semantic versioning.

## v2.0.0 (2026-12-15)
Brings the repository up to the app the owner has been testing (claude.ai artifact, app versions up to 566).
Major version: the screens and many workflows changed, so browser tests written for v1.1.0 need updating.
- Billing: dine-in KOT & Save, Save & Print, takeaway/delivery KOT & Collect; printed bills can be changed before
  payment (items, discount, GST fix) with the Manager PIN for cashiers; cancelled items listed with every detail in Bills.
- Tables: change table, several bills on one table each with its own token. Captain role (was Waiter) gets only KOT & Save.
- Menu: sizes, add-ons and "comes with" items (packs) that the captain can take out or add, with a change KOT after the KOT.
- Alcohol: liquor VAT per state, pegs taken from bar bottles. Reports library (39+ reports), stock and pilferage reports.
- Staff: personal details (blood group, emergency contact), attendance, salaries. Settings in seven folding groups.
- Plans: Basic ₹9,999, Pro ₹24,999 (one location), Custom ₹24,999 + ₹7,999 per extra outlet (device-side only).
- Code: app now built from `source/src/` parts; about 720 lines of unreachable code removed (old PC dashboard and others).
- Service worker cache renamed `kiro-pos-v2` so phones load the new app.
- UPI (G-01 interim, owner decision 15 Dec 2026, carried over from v1.1.0): a UPI reference (UTR, 6 to 30 letters or
  numbers) is required before "Payment received", in the UPI tab and for UPI in split payments, and is also checked where
  the payment is saved. Every UPI payment is saved with `verified: false`, `confirmedBy: "cashier"` and shown as
  "UPI (confirmed by cashier, not verified)" on the collect screen, paid screen, bill details and printed bill (with the
  reference). Close day: "UPI to check with your bank" card, also on the printed day report and in the activity log.
- Accessibility: pinch zoom is allowed again. The page no longer sets maximum-scale=1 / user-scalable=no (in the head
  and in the v278 script that rewrote every viewport tag) and no longer blocks pinch gestures; axe rates a zoom lock as a
  critical WCAG failure. Double-tap zoom on buttons is still prevented with touch-action: manipulation.
- Fix: adding a UPI ID on the collect screen now also switches the UPI button on, so it stays after choosing cash.
- Two HTML strings escaped (CodeQL).
- Not in v2.0.0: links to the website and the KIRO LUX shop from the app (owner to decide).

## v1.1.0 (2026-11-05)
- UPI payments (G-01, interim): a UPI reference (UTR) is now required before "Payment received", in the UPI tab and in split payments. 6 to 30 letters or numbers.
- Every UPI payment is saved with `verified: false` and `confirmedBy: "cashier"`, and is shown as "UPI (confirmed by cashier, not verified)" on the collect screen, paid screen, bill details and printed receipt (with its reference).
- Close day: new card "UPI to check with your bank" (UPI total, bills with UPI, UPI payments, payments with no reference), also on the printed day report and in the activity log.
- No change to amounts, GST, round-off or invoice numbering. KIRO still cannot verify UPI payments itself; that needs a payment provider (kiro-payments, disabled).

## v1.0.0 (2026-11-05)
- Created from `kirotick/KIRO_POS` (commit `252de09`) with the full history of the files it owns.
- Added README, CONTRIBUTING, SECURITY, CODEOWNERS, pull request template, Dependabot and CI with pinned actions.
