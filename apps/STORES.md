# KIRO on the App Store and Google Play

Prepared 24 Dec 2026 against Apple's and Google's official pages, as they stood that day. Re-check the "Rules" table before each submission, because both stores change their rules.

## 1. Rules and where KIRO meets them

| Rule (source) | KIRO | Proof |
|---|---|---|
| iOS: built with Xcode 26 and the iOS 26 SDK, since 28 Apr 2026 (Apple Upcoming Requirements) | The `ios` job uses Xcode 26 and stops if it is older. The device build's `DTSDKName` must be iphoneos26 | `.github/workflows/apps.yml` |
| iOS: arm64 only, no crashes, no placeholder text (App Review 2.1) | `lipo` check for arm64; placeholder-text scan; simulator tests start the real app | ios job |
| iOS: IPv6 | Network access goes only through Apple's web view and system networking, using host names (no IPv4 addresses in the code) | — |
| iOS: privacy manifest (since 1 May 2024) | `KIRO/PrivacyInfo.xcprivacy`: no tracking, no required-reason APIs, 6 data types | file |
| iOS: camera purpose text | `NSCameraUsageDescription` says the camera is used only for the KIRO QR | Info.plist, test |
| iOS: App Tracking Transparency | **Not needed.** KIRO does no tracking and has no ads or advertising ID | privacy manifest |
| Sign in with Apple, Apple 4.8 | **Not needed.** KIRO uses only its own sign-in (KIRO QR, PIN, email). 4.8 exempts "your company's own account setup and sign-in systems" | — |
| Android: target Android 16 (API 36) for new apps and updates from 31 Aug 2026 (Play target API page) | `targetSdk 36`, checked on every build | android job |
| Android: 64-bit and 16 KB page size | The app has no native code (`.so`), so both are met; the build fails if native code ever appears | android job |
| Android: signed `.aab` | Built by the workflow. Release builds use your upload key from GitHub secrets | android job |
| Android: only necessary permissions | Only `INTERNET`. Chrome asks for the camera itself, only when someone taps Scan | android job |
| Account deletion in the app (Apple 5.1.1(v), Google Play User Data policy) | Settings → Help and account → **Delete account** | kiro-pos #20 |
| Web page for account deletion (Google Play) | https://www.kirobill.com/delete-account.html | kiro-web #25 |
| Public privacy policy URL (both stores) | https://www.kirobill.com/privacy.html, also linked in the app | kiro-web #25, kiro-pos #20 |
| In-app purchase / Play Billing for digital goods (Apple 3.1.1, Google Payments) | **Nothing is sold in the app.** Plans are sold by the KIRO team directly to businesses (Apple 3.1.3(c)). The store apps show no prices and no buy or renew buttons or links (Apple 3.1.1(a)). Customers paying a shop's bill are paying for food and goods, which **must not** use IAP or Play Billing (Apple 3.1.3(e); Google exempts physical goods and services) | kiro-pos #20 (store mode), tests |
| Restore Purchases button | **Not needed**, because there is no in-app purchase to restore | — |
| Reviewer access without OTP or paywall blockers (Apple 2.1, Play "App access") | A **review code** for a separate "KIRO App Review" shop: up to 30 days and 25 devices, and setup questions skipped | kiro-database #10, portal (kiro-web #26) |
| Google: personal accounts made after 13 Nov 2023 need a closed test with 12 testers for 14 days | **Use an organization account**, which this rule does not cover (see the owner steps) | — |

## 2. Apple App Store Connect answers

**App information**
- Bundle ID: `com.kirotick.pos`
- Category: Business (secondary: Food & Drink)
- Price: Free
- Availability: India (add more countries when you sell there; selling in the EU also needs trader status)
- Privacy Policy URL: https://www.kirobill.com/privacy.html
- Support URL: https://www.kirobill.com/contact.html
- Marketing URL: https://www.kirobill.com/
- Export compliance: the app uses only standard HTTPS. `ITSAppUsesNonExemptEncryption = NO` is already in the app.

**App Privacy.** Tracking: **No**. Data collected (all of them: Linked to the user, *not* used for tracking, purpose **App Functionality**):

| Apple type | What it is in KIRO |
|---|---|
| Contact Info → Name | Owner's and team members' names |
| Contact Info → Email Address | Owner's email, if given |
| Contact Info → Phone Number | Owner's and team members' mobile numbers |
| Identifiers → User ID | The KIRO sign-in of each linked device |
| Purchases → Purchase History | Records of online payments the shop takes (amount, status, reference) |
| Usage Data → Product Interaction | The shop's activity log (a bill cancelled, a person added, and so on) |

Not collected, because it stays on the device: bills, menu, stock, the shop's customers. The camera image is read on the device and never sent.

**Age rating:** answer "None" to every content question, and "No" to unrestricted web access (links open in Safari, not inside KIRO). The result should be 4+.

**App Review Information → Notes** (put the review code from the portal where it says CODE):
```
KIRO is a billing (point of sale) app for restaurants and shops in India. Shops are set up by the KIRO team, who
sell plans directly to businesses; nothing is sold inside the app.
To review:
1. Open KIRO, tap "Scan KIRO QR", then type this code in the code box: CODE
2. Finish the 5 short sign-up steps. Any mobile number (for example 9876543210), any password, and PIN 2580.
3. You are on Home with a sample menu. Try: New bill → add dishes → Save & Print (AirPrint) → Collect → Cash.
Delete account: Settings → Help and account → Delete account (PIN 2580, type DELETE).
The camera is used only to scan KIRO sign-in QR codes. Online payments (Razorpay, PhonePe or Paytm) need the shop's
own payment account and are not connected in the review shop.
```
Contact: your name, +91 99489 66018, kirotick@gmail.com.

## 3. Google Play Console answers

- **App access:** "All or some functionality is restricted" → add instructions: the same 3 steps and CODE as above.
- **Ads:** No.
- **Content rating:** category "Utility, productivity, communication or other". Answer No to every content question.
- **Target audience:** 18 and over.
- **Data safety:**
  - Collects data: Yes. Shares data: **No** (Supabase is a service provider; payment companies are used only when the shop connects its own account).
  - Encrypted in transit: Yes. Users can ask for deletion: Yes (https://www.kirobill.com/delete-account.html).
  - Personal info: Name, Email address, Phone number, User IDs. Collected, required, for App functionality and Account management.
  - Financial info: Purchase history. Collected, for App functionality.
  - App activity: Other actions (activity log). Collected, for App functionality and Fraud prevention / security.
- **Account deletion URL:** https://www.kirobill.com/delete-account.html
- **Privacy policy:** https://www.kirobill.com/privacy.html
- **Financial features declaration:** shops take payments from their customers through their own Razorpay, PhonePe or Paytm account. KIRO is not a bank, lender or payment company.
- **Government app:** No.

## 4. Owner steps (in order)

**Apple**
1. Enrol in the Apple Developer Program **as an organization**: developer.apple.com/programs/enroll. You need a D-U-N-S number for the business; it costs US$99 a year. Apple 5.1.1(ix) expects apps that handle payments to come from the business, not a person.
2. Certificates, Identifiers & Profiles → Identifiers → + → App IDs → App → Bundle ID `com.kirotick.pos`.
3. App Store Connect → Apps → + → New App → iOS. Name (for example "KIRO POS: Billing & KOT"), language English (India), bundle ID `com.kirotick.pos`, SKU `kiro-pos`.
4. App Store Connect → Users and Access → Integrations → App Store Connect API → Team Keys → + (Access: App Manager). Download the .p8 file and note the Key ID and Issuer ID. Your Team ID is under Membership details.
5. GitHub → kiro-pos → Settings → Secrets and variables → Actions → New repository secret. Add four secrets: `APPLE_ASC_KEY_ID`, `APPLE_ASC_ISSUER_ID`, `APPLE_TEAM_ID`, and `APPLE_ASC_KEY_P8` (the whole text of the .p8 file). **Never paste these in chat.**
6. GitHub → kiro-pos → Releases → Draft a new release (for example `v3.4.0`) → Publish. The Apps workflow signs the iOS app and uploads it to TestFlight.
7. In App Store Connect, fill in section 2 and add screenshots (iPhone 6.9" and iPad 13"), then Submit for Review.

**Google**
1. Make a Google Play developer account **as an organization**: play.google.com/console/signup. It needs a D-U-N-S number and costs US$25 once. A personal account made now must first run a closed test with 12 testers for 14 days in a row.
2. If not done yet: add the Android upload key secrets `KIRO_ANDROID_KEYSTORE_B64` and `KIRO_ANDROID_KEYSTORE_PASSWORD` (see APPS-EVERY-DEVICE).
3. Publish the GitHub release (same as Apple step 6). Download `KIRO-Android.aab` from the release.
4. Play Console → Create app → "KIRO POS", App, Free. Then Test and release → Testing → Internal testing → Create new release → upload the .aab and keep **Play App Signing** on.
5. Play Console → Test and release → Setup → App signing → copy the **SHA-256 certificate fingerprint** of the app signing key and send it to Claude. It is public, not a secret. It goes into `www.kirobill.com/.well-known/assetlinks.json` so the Android app shows no address bar.
6. Fill in section 3 under Policy → App content, add the store listing (2+ phone screenshots and a 1024×500 feature graphic), then send the release to Production for review.

## 5. Risks, honestly
- **Apple 4.2 (minimum functionality).** KIRO's screens are web-based inside a native app. To lower this risk, the iOS app carries the whole KIRO app, works offline from the first launch, and adds a native camera QR scanner, AirPrint printing and file saving. Apple can still decide it is not enough. If so, the next step is more native features, such as Bluetooth printers.
- **Apple 3.1.3(c).** This holds only while plans are sold by the KIRO team directly to businesses. If shop owners ever buy plans in the app or on the website on their own, Apple In-App Purchase and Google Play Billing (or Google's alternative billing programme for India) will be needed.
- **When a trial ends in the store apps,** the app only says the plan is managed by the KIRO team, with no way to pay inside it. That is by design.
- **The Android app shows a small address bar** until step 5 of the Google steps is done.
- **Not tested on a real iPhone, iPad or Android phone yet.** The tests ran on the iOS 26 simulator and in Chromium.
