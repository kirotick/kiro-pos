# Changelog for kiro-pos

All notable changes are recorded here. Versions follow semantic versioning.

## v3.9.4 (2026-12-27)
- **Android app: one button sends the bill picture to the customer's chat.** With a number typed, Send on WhatsApp is
  one button, Send bill picture: WhatsApp opens that customer's chat with the bill picture in it; the cashier taps
  Send. Uses WhatsApp's chat hint, which is not an official WhatsApp feature: if WhatsApp ignores it, WhatsApp shows
  its chat picker instead. "Chat did not open? Use the 2-step way" is right under the button.
  Needs the new Android app (this release). iPhone and computers keep the 2 steps (Apple and browsers do not allow it).

## v3.9.3 (2026-12-27)
- **WhatsApp bill: the bill picture to the customer's number, with the outlet's message.** Send on WhatsApp is two
  big steps: 1. Open chat (WhatsApp opens the customer's number with the outlet's message; tap Send), 2. Send bill
  picture (pick WhatsApp; the customer's chat is at the top). Image only: no PDF or text choices. WhatsApp itself
  does not let any app open a chat with a picture already in it, so these two taps are the shortest way.
- **Each outlet's WhatsApp message** is in Bill design. {shop}, {outlet}, {bill}, {amount} and {name} fill in by
  themselves.
- The bill picture is drawn at 3x so it stays sharp in WhatsApp.

## v3.9.2 (2026-12-27)
- **Bill on WhatsApp as a PDF, done properly.** Send on WhatsApp now offers the PDF first. The PDF is the same bill as
  the printed one (shop, items, GST, total, amount in words, QR codes), drawn at 4x (about 390 dots per inch) at
  top quality, so it stays sharp when zoomed or printed. Very long bills step down so every phone can make them.
- **Clearer paper bills (thermal printers):** every mark pure black, small lines 11.5 px and upright (no faint
  italics), prices and amounts bold, colours printed exactly.
  - KIRO iPhone app: the iPhone share sheet opens with the PDF; pick WhatsApp and the chat.
  - Android app, phone browsers and computers that can share files: the share sheet opens with the PDF.
  - Other computers: the PDF is saved, and Open chat goes to the customer's WhatsApp, with the 3 steps to attach it.
  - Fixed: after sending, the send window now closes; closing the share sheet no longer causes an error.

## v3.9.1 (2026-12-27)
- **One device, one shop.** A phone or computer that already has a shop can no longer be signed in to another shop
  (for example a demo), so two shops' data never mix. It says to use another phone or a private browser window.
- **Owner monthly check:** typing a demo username there now explains where to open the demo, instead of "wrong".

## v3.9.0 (2026-12-27)
- **One Sign in screen.** The first screen is only Sign in: staff type their username and 6-digit passcode, owners
  their email and password, demos their demo username and password. Forgot password (owners) emails an 8-digit code
  and sets a new password in the app. New shop? See plans opens the plans page. Scan KIRO QR and the owner code
  login are no longer on the first screen (a QR opened with the phone camera still works).
- **Staff logins.** On a person's page, the owner (or a manager, for cashiers, captains and kitchen) taps Make login:
  KIRO makes a username (ravi12) and a 6-digit passcode, shown once, with Send on WhatsApp and Copy. New passcode,
  Unlock (after 5 wrong passcodes the login locks for 15 minutes) and End login are on the same card.
- **A new phone or computer gets the shop.** Signing in on a new device brings the shop from the online copy (menu,
  tables, bills, counters) and gives the device its own bill series, so bill numbers never repeat.
- **Billing on an upright iPad (768-899 px wide):** the bill panel is 300 px instead of 380 px, so the dishes, the
  Customer button and Dine-in/Takeaway have room and nothing overlaps.
- **Sync fix.** v3.8.0's sync waited for a sign-in that live devices do not use, so it never ran. It now uses the
  device's own sign-in and shop link.

## v3.8.2 (2026-12-27)
- **Sign-in codes are 8 digits.** The email and SMS codes are 8 digits, but the owner login and the cloud sign-in
  boxes took only 6 and sent the code after the 6th digit, so the right code always failed. The boxes now take the
  whole code, send it after the 8th digit, and still accept 6 to 10 digits.

## v3.8.1 (2026-12-27)
- **Sidebar on computers and tablets, easier to understand.** One list in plain sections: Home; Operations (Tables,
  Reservations, Orders, Kitchen, Bills, Stock); Accounts (Money overview, Accounts, Reports); Team & shop
  (Staff & attendance, Settings). Each page is in the list once. The Selling and Setup overviews stay on Home under
  All screens.
- The welcome ("Good morning, name") is no longer at the top of the sidebar.
- The sidebar button says what it does, in words: Show sidebar, Keep sidebar open, Hide sidebar, Close sidebar.

## v3.8.0 (2026-12-27)
- **Cloud sync between the shop's devices.** Every save still goes to the device first, so billing never waits for
  the internet. When the device is signed in to the shop and online, changes go to the shop's online database and
  changes from the shop's other devices come in, about every 20 seconds and right after each save.
  - Bills, menu, tables, bookings, expenses, stock and the activity log sync. Bill and KOT counters merge (highest
    number wins); each device keeps its own bill series. If two devices share a series, the repeated bill is not
    saved online and the screen says how to fix it.
  - Two edits to one bill: the newer one wins. Two edits to one dish or table: the last device to send wins.
  - Nothing is pulled in while a bill is open or someone is typing; it comes in right after.
  - Kept on each device only: its name, bill series, printer, theme, PINs, the staff list and delivery-platform links.
  - What is waiting to be sent survives closing the app or a power cut.
  - Computers and tablets: a status in the top bar (Synced, Sending, Offline, Not synced). Click it to sync now.

## v3.7.0 (2026-12-26)
- **Tables as a floor plan on computers and iPads**: each table seen from above with one chair per seat, tables for six
  or more drawn long, free tables white, eating tables light orange with the amount and minutes, bill printed in strong
  orange, and "Booked 8:30 pm" on a free table booked in the next few hours. Floor tabs sit at the bottom. Only the
  drawing changes: opening, joining and editing tables work as before. Phones keep the simple tiles.
- **New look on computers and iPads** (owner's choice B): a warm cream panel with rounded corners, white cards, a
  near-black chosen item and main buttons, and orange for counts and highlights. Dark mode is a deep brown.
  - Left list: a welcome ("Good evening, name"), Workspaces and Go to sections with count badges (orders now,
    bookings today), a Today card (sold, to collect, spent) and the person's card at the bottom.
  - Home: page title "Today" with a "bills not paid" tag, number cards, live tables, "How people paid" and a dark
    "Coming up" card with today's bookings and "Make a reservation". Phones keep their look.
- **Table reservations.** Settings → Kitchen and menu → Reservations (and "Reservations" in the computer's left list).
  - Make a reservation: guest name, phone, date on a calendar, time, number of people, notes, and a table picked from a
    drawing of each floor (tables with their chairs). Several tables can be joined for a big group.
  - Rules: a table cannot be booked twice for overlapping times; the tables must seat everyone; no past dates, no days
    off, only times inside business hours (every 15 minutes, last one 30 minutes before closing).
  - Reservation list: Today, Tomorrow, All upcoming, Past and closed. Arrived (opens the table for the order), Did not
    come, Cancel (needs a reason). Bookings, changes and cancellations go to the activity log.
  - Business hours: opening and closing time, how long each booking holds the table, days off.

## v3.6.2 (2026-12-26)
- **Left list opens and folds by itself** on computers: folded to icons (with tooltips); it opens over the page while the
  mouse is on it and folds when the mouse leaves or a page is chosen. The button at the top (three lines) keeps it open,
  and the page makes room; the same button folds it again. Kept on this device. On iPads and touch screens, tap the
  button to open it and tap outside (or choose a page) to close it. On billing screens it opens over the dishes.

## v3.6.1 (2026-12-26)
- **iPads and Android tablets get the computer layout** (left list, top bar, wide pages), held either way, sized for
  touch. Upright, the left list folds to icons. Phones keep the phone layout. Settings → Look and language → Screen
  layout can still pick another layout for one device.
- **No phone patterns on computers and tablets:** buttons are sized to their words instead of stretching across the
  page; Staff's "Add a person" sits at the top instead of stuck to the bottom; number boxes sit side by side; lists use
  the page width; page titles are computer-sized.
- Outlets page: "1 outlet. Each outlet is one KIRO plan." (it said "Basic plan").

## v3.6.0 (2026-12-26)
Owner requests 18–26 Dec 2026. One release with everything since v3.5.0.
- **One plan:** KIRO is ₹14,999 a year for each outlet + 18% GST (₹17,698.82), about ₹1,250 a month, with every
  feature and no limit on logins. Basic, Pro and Custom are gone; shops on the old codes get everything. Abroad, per
  outlet a year before local taxes: AED 1,399, £269, $369, CA$469, A$569. Other countries: talk to KIRO.
- **Computers:** Home shows every table live (free, eating with the amount, bill printed) instead of the sales chart; shops without tables keep the 14-day bar chart. The Shortcuts tiles are gone from the computer Home. The page buttons (Tables, Orders, Kitchen, Bills, Reports, Accounts, Settings) moved from the top row
  to the left list under "Go to".
- **Table QR ordering:** publish the menu, a QR for each table, a QR orders inbox; paid orders go straight to the
  kitchen as a KOT. Needs kiro-database 0020 and the `table` Edge Function.
- **New roles:** Accountant, Auditor (view only, cannot change anything) and Inventory manager. The server checks each
  role too (kiro-database 0022).
- **Devices:** Settings → Devices lists every phone and computer signed in to the shop; the owner can unlink one with
  the PIN and a reason (written to the activity log).
- **Try a demo:** the welcome screen opens a demo shop with a demo username and password from the KIRO team.
- Captains can no longer print a bill by any route; iPhone and iPad reload by themselves if iOS stops the page.
- Needs kiro-database 0020 to 0023 and the `table` and `team` Edge Functions.

## v3.5.0 (2026-12-24)
Owner request 24 Dec 2026 (paytmpayments.com/docs): Paytm as the third online payment choice.
- Settings → Business → Online payments: Razorpay, PhonePe or **Paytm**. Paytm asks for the MID and the 16-character
  Merchant Key (Paytm for Business → Developer Settings → API Keys) and Test or Production. The key never stays on the
  phone. Then the app shows the webhook URL to paste in Paytm (Webhooks → Payment Status).
- Collect → Online with Paytm: a UPI QR for exactly the bill (Paytm Dynamic QR), paid from any UPI app. The bill closes
  only when the KIRO server has Paytm's signed "TXN_SUCCESS, exactly this amount". No WhatsApp link (a UPI link does not
  open from WhatsApp) and no Cancel (the QR closes by itself after 10 minutes).
- Needs kiro-database 0017 and the `paytm` Edge Function.

## v3.4.0 (2026-12-24)
Owner request 24 Dec 2026: get KIRO ready for the Apple App Store and Google Play.
- Settings → Help and account: **Privacy policy** and **Delete account**. The owner types the Manager PIN, then DELETE.
  KIRO's server is asked first (an owner's shop is deleted there within 30 days); only then is this device emptied, so a
  failed request deletes nothing. A team member on a linked device deletes their own sign-in at once.
- Store apps (opened with ?src=ios-store or ?src=android-store): no plan prices, no "Plans and prices", no buttons or
  WhatsApp links to buy or renew a plan, no "Install KIRO". The plan page, trial-ended card and feature locks only say
  the plan is managed by the KIRO team. The website app and browsers are unchanged.
- Welcome → About has a Privacy policy link.
- A device linked with a KIRO review code (kiro-database 0016) goes straight to Home after the sign-up steps, so app
  reviewers can reach every screen.

## v3.3.0 (2026-12-24)
Owner request 24 Dec 2026: customers pay shop bills with PhonePe, built to PhonePe's developer rules.
- Settings → Business → Online payments: the owner picks **Razorpay or PhonePe**. PhonePe asks for the Client ID,
  Client Version and Client Secret (PhonePe Business Dashboard → Developer Settings), Test (UAT) or Live, and a webhook
  username and password. The secret and the password never stay on the phone. After connecting, the app shows the
  webhook URL to paste in PhonePe and the two events to tick.
- Collect → Online with PhonePe: the QR is PhonePe's own payment page. The bill closes only when the KIRO server has
  PhonePe's answer "COMPLETED, exactly this amount". PENDING keeps waiting; FAILED clears the QR. A PhonePe payment
  cannot be cancelled, so there is no Cancel button; the app says when it closes by itself.
- A phone linked by the KIRO QR uses that sign-in for online payments (no email). The app no longer offers to
  "put the shop online" itself (only the KIRO team creates shops), and there is no Sign out on a linked phone.
- If a key is wrong, what the owner typed stays (except the secrets).
- Needs kiro-database 0015 and the `phonepe` Edge Function on the server.

## v3.2.0 (2026-12-24)
Owner decisions 24 Dec 2026: only the KIRO team creates shops; devices join by a one-time QR from the founder portal.
- Welcome: "Create a new business" is now **Scan KIRO QR**. Setup on a device opens only after that device was
  linked as an owner by a KIRO QR.
- The QR is a web address (www.kirobill.com/app/#join=...), so the phone's own Camera app opens KIRO and signs in.
  Inside the app, the camera scans where the browser can read QR codes; the code can also be typed or pasted.
  The secret is wiped from the address at once and never reaches a server log.
- Owner: the shop's name, owner name, country and type come from KIRO and the owner finishes setup.
  Other devices: linked to the shop and role, with a plain note that the shop's data appears once sync is on.
- About shows the shop number (KR-IN-00001).
- Needs kiro-database 0014 live and Supabase "Allow anonymous sign-ins" on.

## v3.1.2 (2026-12-24)
- Bills list on phones: the "1 item cancelled" note no longer slides over the Bill, KOT and Cancel chips (the chips
  now wrap onto a second line when space is short), and every bill with a coloured left bar (red not paid, amber
  item cancelled) has the same gap before its text. Before, red-bar bills had their text touching the bar.

## v3.1.1 (2026-12-22)
- Narrow windows (iPad split screen, a small computer window): when the layout is drawn smaller to fit, full-height
  screens still fill the window (viewport lengths are divided by the zoom). Before, an empty band showed below.

## v3.1.0 (2026-12-22)
Brings the repository up to the app the owner has tested in the preview (17–21 Dec 2026).
- KIRO team sign-in inside the app (button on the welcome and sign-in screens): email + password + authenticator code.
  Roles Founder, CEO, CMO, Other team member; the founder adds, changes and removes team logins (Team tab).
  New team members create their own login; they get in only after the founder adds them. The database decides every
  right (kiro-database 0011 + 0012); before those run on live, it works as one full admin with no Team tab.
- Shop setup questions open right after sign-up and every step must be answered (no Skip / Finish later);
  "What do you run?" removed from step 1.
- Daily cash drawer count at closing time (asked again the next morning if missed); a mismatch alerts the owner.
- Bills: share the bill as a picture/PDF on WhatsApp; Options button (table, customer, voice); phones always "View bill".
- Menu ⋮ button (add dish, upload menu photo, sections, ready-made notes); plain settings layout for Kitchen/KOT,
  Tables, Menu and Stations; no keyboard pops up by itself except PIN and password boxes.
- Staff: Add a person at the bottom, Name → Mobile → Role (no role chosen for you); dark mode fixes.
- Home shortcuts redrawn, Channels removed, "To pay suppliers" under the shortcuts.
- Bill design (Settings → Bill design): paper size (58 mm, 80 mm, A5, A4 or any width), text size, logo, extra lines,
  switch each part of the bill on or off (what a GST tax invoice must show stays on), live preview, test print,
  or the shop's own bill design with {{placeholders}} (cleaned of scripts and outside links; its styles reach only the bill).
- HSN / SAC codes removed from the app: dish form, bills and the GST report (now "GST by tax rate").
- Layout by device, not window size: phones always get the phone layout (also sideways), tablets the tablet layout
  (upright, sideways, split screen), computers the computer layout (also in a small window, drawn smaller to fit).
  The build (source/mq_device.py) turns every screen-width rule into a class rule; a head script sets the classes from
  the device type. Settings → Look and language → Screen layout lets a device fix its layout (kept on that device).
- Install files (manifest, icons, service worker): the same files as pull request #14, so both merge cleanly.

## v3.0.0 (2026-12-16)
Owner chose version 3.0.0 for this release (16 Dec 2026). Brings in pull requests #10 and #11.
- Security: PINs hashed with PBKDF2-SHA-256 (100,000 rounds), old PINs upgraded safely on next sign-in; 3-day free trial; sign-up through `create_company_v2`.
- Computers (wide screen with a mouse): new Home dashboard (today's sales with New bill and Close day, money in by cash/UPI/card,
  four figures, paid and not-paid sales by hour, tables in use, best sellers, searchable and filterable recent bills).
- Computers: icon rail on every screen (shortcuts in the owner's order; light, dark, edit and settings at the bottom), measured
  to the real window and zoom; every screen fills the window. Phones and iPads unchanged.
- Delivery apps follow the shop's country (India: Zomato, Swiggy; UAE: Talabat, Careem, Deliveroo, Noon Food; UK: Deliveroo,
  Just Eat, Uber Eats; US and Canada: DoorDash, Uber Eats; Australia: to confirm), connected through UrbanPiper on request.
  Nothing is live until UrbanPiper and each app approve the shop.
- Scan-and-tap payment options by country; the shop ticks what it wants and the request goes to KIRO on WhatsApp.
- UPI QR on printed bills is the shop's choice: only when owed (default), on every bill (paid bills get a QR with no amount), or never.
- Service worker cache renamed `kiro-pos-v3` so phones load the new app.
- Tests: core 22, UPI 16, online pay 54, PIN 9, computer dashboard 34, country apps 24, QR on bills 9.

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
