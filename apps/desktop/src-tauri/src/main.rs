// KIRO for Windows, Mac and Linux.
// One window that opens the KIRO web app (https://kiro-pos.netlify.app/app/), the same app as the website, the
// Android APK and the browser install. Bills are kept on this computer by the app itself (IndexedDB) and the
// app's offline cache lets it open without internet after the first start.
// Links that leave KIRO (WhatsApp, phone calls, email, maps, our website) open in the computer's own browser
// or app, never inside the KIRO window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::webview::NewWindowResponse;
use tauri::{Url, WebviewUrl, WebviewWindowBuilder};

const HOME: &str = "https://kiro-pos.netlify.app/app/?source=desktop";
const HOST: &str = "kiro-pos.netlify.app";

/// True for pages that belong inside the KIRO window: the app itself on our own address.
fn inside_kiro(url: &Url) -> bool {
    match url.scheme() {
        "https" => url.host_str() == Some(HOST) && url.path().starts_with("/app"),
        // In-page content the app makes itself (bill PDFs, backup files, printing).
        "about" | "blob" | "data" => true,
        _ => false,
    }
}

/// Anything else goes to the computer's own browser or app (WhatsApp, tel:, mailto:, the website).
fn open_outside(url: &Url) {
    match url.scheme() {
        "https" | "http" | "mailto" | "tel" | "whatsapp" | "upi" => {
            let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
        }
        // file:, javascript: and other schemes are never opened.
        _ => {}
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let home: Url = HOME.parse().expect("KIRO home address");
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(home))
                .title("KIRO")
                .inner_size(1280.0, 800.0)
                .min_inner_size(360.0, 560.0)
                .center()
                .on_navigation(|url| {
                    if inside_kiro(url) {
                        true
                    } else {
                        open_outside(url);
                        false
                    }
                })
                .on_new_window(|url, _features| {
                    open_outside(&url);
                    NewWindowResponse::Deny
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("KIRO could not start");
}
