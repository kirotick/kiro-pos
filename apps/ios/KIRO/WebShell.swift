import SwiftUI
import UIKit
import WebKit
import UniformTypeIdentifiers

/// Where the app's own files are served from. A custom scheme keeps one fixed origin, so the app's saved data
/// (bills in IndexedDB, settings in localStorage) is kept between launches.
enum KIROWeb {
    static let scheme = "kiro"
    static let start = URL(string: "kiro://app/index.html?src=ios-store")!
    static let userAgentSuffix = "KIROiOS/1"
}

/// Serves files from the Web folder in the app bundle for kiro://app/...
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root: URL
    init(root: URL) { self.root = root }

    static func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html"
        case "js": return "text/javascript"
        case "css": return "text/css"
        case "json", "webmanifest": return "application/json"
        case "png": return "image/png"
        case "svg": return "image/svg+xml"
        case "woff2": return "font/woff2"
        default: return UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
        }
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { task.didFailWithError(URLError(.badURL)); return }
        var path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        if path.contains("..") { path = "/index.html" }                      // never leave the Web folder
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path), let data = try? Data(contentsOf: file) else {
            let resp = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/plain"])!
            task.didReceive(resp); task.didReceive(Data("Not found".utf8)); task.didFinish(); return
        }
        let headers = ["Content-Type": Self.mimeType(for: file.pathExtension), "Content-Length": String(data.count), "Cache-Control": "no-cache"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Builds the web view the same way for the app and for the tests.
enum KIROWebFactory {
    static func make(coordinator: (WKScriptMessageHandler & WKNavigationDelegate & WKUIDelegate)?) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        let root = Bundle.main.url(forResource: "Web", withExtension: nil) ?? Bundle.main.bundleURL
        cfg.setURLSchemeHandler(BundleSchemeHandler(root: root), forURLScheme: KIROWeb.scheme)
        cfg.websiteDataStore = .default()                                      // kept between launches
        cfg.allowsInlineMediaPlayback = true
        cfg.applicationNameForUserAgent = KIROWeb.userAgentSuffix             // the app knows it is the store app
        let ucc = cfg.userContentController
        // window.print() does nothing in a web view: send it to AirPrint instead.
        ucc.addUserScript(WKUserScript(source: "window.print = function () { try { window.webkit.messageHandlers.kiroPrint.postMessage('print'); } catch (e) {} };",
                                       injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if let c = coordinator {
            ucc.add(c, name: "kiroPrint")
            ucc.add(c, name: "kiroScan")
        }
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.navigationDelegate = coordinator
        wv.uiDelegate = coordinator
        wv.allowsBackForwardNavigationGestures = false
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        if #available(iOS 16.4, *) { wv.isInspectable = true }
        #endif
        return wv
    }

    /// iOS can stop the page's web process (low memory, long time in the background). Without this the cashier
    /// sees a blank white screen. Bills and settings are saved on the phone, so loading the app again loses nothing.
    static func recover(_ webView: WKWebView) {
        if webView.url == nil { webView.load(URLRequest(url: KIROWeb.start)) } else { webView.reload() }
    }
}

struct KIROWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let wv = KIROWebFactory.make(coordinator: context.coordinator)
        context.coordinator.webView = wv
        wv.load(URLRequest(url: KIROWeb.start))
        return wv
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
        weak var webView: WKWebView?
        private var downloads: [ObjectIdentifier: URL] = [:]

        private func topController() -> UIViewController? {
            var c = webView?.window?.rootViewController
            while let p = c?.presentedViewController { c = p }
            return c
        }

        // ---- messages from the app ----
        func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
            switch message.name {
            case "kiroPrint": printPage()
            case "kiroScan": scanQR()
            default: break
            }
        }
        private func printPage() {
            guard let wv = webView else { return }
            let pc = UIPrintInteractionController.shared
            let info = UIPrintInfo(dictionary: nil)
            info.outputType = .general
            info.jobName = "KIRO bill"
            pc.printInfo = info
            pc.printFormatter = wv.viewPrintFormatter()
            pc.present(animated: true, completionHandler: nil)
        }
        private func scanQR() {
            guard let top = topController() else { return }
            let vc = ScannerViewController { [weak self] text in
                let js = "window.__kiroNativeScan && window.__kiroNativeScan(" + Coordinator.jsString(text ?? "") + ")"
                self?.webView?.evaluateJavaScript(js, completionHandler: nil)
            }
            vc.modalPresentationStyle = .fullScreen
            top.present(vc, animated: true)
        }
        static func jsString(_ s: String) -> String {
            let data = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
            let arr = String(decoding: data, as: UTF8.self)
            return String(arr.dropFirst().dropLast())   // the JSON string literal, safely escaped
        }

        // ---- links: the app's own pages stay here; everything else opens in its own app ----
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences,
                     decisionHandler: @escaping (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
            if action.shouldPerformDownload { decisionHandler(.download, preferences); return }
            guard let url = action.request.url else { decisionHandler(.cancel, preferences); return }
            if url.scheme == KIROWeb.scheme || url.scheme == "about" || url.scheme == "blob" || url.scheme == "data" {
                decisionHandler(.allow, preferences); return
            }
            if action.targetFrame?.isMainFrame == false { decisionHandler(.allow, preferences); return }   // frames the app makes itself
            UIApplication.shared.open(url)                                       // WhatsApp, tel:, mailto:, https pages
            decisionHandler(.cancel, preferences)
        }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { KIROWebFactory.recover(webView) }
        func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
            decisionHandler(response.canShowMIMEType ? .allow : .download)
        }
        // window.open(...) for outside links
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url, url.scheme != KIROWeb.scheme { UIApplication.shared.open(url) }
            else if let url = action.request.url { webView.load(URLRequest(url: url)) }
            return nil
        }
        // alert / confirm from the app, in native boxes
        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
            if let top = topController() { top.present(a, animated: true) } else { completionHandler() }
        }
        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
            if let top = topController() { top.present(a, animated: true) } else { completionHandler(false) }
        }
        func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
            let a = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
            a.addTextField { $0.text = defaultText }
            a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(a.textFields?.first?.text) })
            if let top = topController() { top.present(a, animated: true) } else { completionHandler(nil) }
        }
        // camera for the web page itself is never used (the native scanner is); refuse quietly
        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo,
                     type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(.deny)
        }

        // ---- downloads (backup file, report PDF): saved, then the share sheet opens ----
        func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
        func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
        func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
            let safe = suggestedFilename.replacingOccurrences(of: "/", with: "-")
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(safe.isEmpty ? "kiro-file" : safe)
            try? FileManager.default.removeItem(at: url)
            downloads[ObjectIdentifier(download)] = url
            completionHandler(url)
        }
        func downloadDidFinish(_ download: WKDownload) {
            guard let url = downloads.removeValue(forKey: ObjectIdentifier(download)), let top = topController() else { return }
            let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            if let pop = share.popoverPresentationController, let v = webView {
                pop.sourceView = v; pop.sourceRect = CGRect(x: v.bounds.midX, y: v.bounds.midY, width: 1, height: 1)
            }
            top.present(share, animated: true)
        }
        func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
            downloads.removeValue(forKey: ObjectIdentifier(download))
        }
    }
}
