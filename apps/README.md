# KIRO apps for every device

One KIRO app, the web app in `app/`, reaches every device in two ways.

| Device | Install from the browser (free) | Download file (built here) |
|---|---|---|
| Android phone / tablet | Chrome → ⋮ → Install app | `KIRO-Android.apk` (Play Store: `KIRO-Android.aab`) |
| iPhone / iPad | Safari → Share → Add to Home Screen | none (Apple allows only the App Store) |
| Windows | Chrome or Edge → install icon in the address bar | `KIRO-Windows-Setup.exe`, `KIRO-Windows.msi` |
| Mac | Chrome / Edge install, or Safari → File → Add to Dock | `KIRO-Mac.dmg` |
| Linux | Chrome → install icon | `KIRO-Linux.AppImage`, `KIRO-Linux.deb` |

- `android/`: a Trusted Web Activity (Google's android-browser-helper). It opens https://kiro-pos.netlify.app/app/
  full screen. Phones without Chrome use Android's WebView instead.
- `desktop/`: a Tauri 2 window (about 5 to 10 MB) that opens the same address. Links to WhatsApp, phone,
  email and the website open in the computer's own apps.
- `.github/workflows/apps.yml`: builds and checks every file on each pull request. When a GitHub release is
  published, it attaches the files to that release. The website's Download buttons point to
  `https://github.com/kirotick/kiro-pos/releases/latest/download/<file>`.

Every app opens the live web app, so a website update reaches all of them at once, with no new download.
After the first start the app's offline cache lets it open without internet.

## Owner set-up (once)

1. **Android signing key.** Phones accept updates only from the same key. Add two secrets in GitHub:
   kiro-pos → Settings → Secrets and variables → Actions → New repository secret:
   `KIRO_ANDROID_KEYSTORE_B64` and `KIRO_ANDROID_KEYSTORE_PASSWORD`. Keep a copy of the key file offline.
   Without them, releases are not built. Pull requests use a throw-away test key.
2. **Address bar in the Android app.** After the first release, put the release's `assetlinks.json` on the
   website at `/.well-known/assetlinks.json`. Android then shows KIRO without a browser address bar.
3. **Optional, paid:** Google Play account ($25 once). Windows code-signing certificate (yearly), which removes
   the "unknown publisher" warning. Apple Developer ($99 a year), which removes the Mac "unidentified
   developer" warning and is required for the App Store.
