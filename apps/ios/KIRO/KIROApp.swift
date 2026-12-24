// KIRO for iPhone and iPad (owner request 24 Dec 2026: App Store).
// A full-screen web view that runs the KIRO app carried inside this app (KIRO/Web), served from kiro://app/ so it
// starts with no internet. Native parts the web view cannot do by itself:
//   - scanning the KIRO QR with the camera (Scanner.swift), handed to the app's sign-in screen;
//   - printing bills with AirPrint (window.print does nothing in a web view);
//   - saving backup files (downloads go to the share sheet);
//   - opening WhatsApp, phone, email and web links in their own apps.
import SwiftUI

@main
struct KIROApp: App {
    var body: some Scene {
        WindowGroup {
            KIROWebView()
                .background(Color(red: 0.98, green: 0.97, blue: 0.95))
        }
    }
}
