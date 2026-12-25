import XCTest
import WebKit
@testable import KIRO

/// Runs the real KIRO app inside the app's own web view on the simulator and checks what App Review will see.
/// The same recovery the app uses when iOS stops the page's web process.
final class RecoverOnCrash: NSObject, WKNavigationDelegate {
    private(set) var crashes = 0
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { crashes += 1; KIROWebFactory.recover(webView) }
}

final class KIROTests: XCTestCase {
    private var window: UIWindow?
    private var webView: WKWebView?
    private let recovery = RecoverOnCrash()

    // Each test closes its own web view, so earlier tests don't leave web processes running on the simulator.
    override func tearDown() {
        webView?.stopLoading(); webView?.navigationDelegate = nil; webView?.removeFromSuperview()
        window?.isHidden = true
        webView = nil; window = nil
        super.tearDown()
    }

    private func boot() throws -> WKWebView {
        let wv = KIROWebFactory.make(coordinator: nil)
        wv.navigationDelegate = recovery
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        window.addSubview(wv); wv.frame = window.bounds; window.makeKeyAndVisible()
        self.window = window; self.webView = wv
        wv.load(URLRequest(url: KIROWeb.start))
        let ready = expectation(description: "KIRO app started")
        func poll(_ n: Int) {
            wv.evaluateJavaScript("!!(window.__kiro && window.__kiro.UI && window.__kiro.UI.screen && window.__kiro.UI.screen !== 'loading')") { r, _ in
                if (r as? Bool) == true { ready.fulfill() } else if n > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { poll(n - 1) } }
            }
        }
        poll(120)
        wait(for: [ready], timeout: 40)
        return wv
    }
    private func js(_ wv: WKWebView, _ code: String) throws -> Any? {
        let e = expectation(description: code); var out: Any?; var err: Error?
        wv.callAsyncJavaScript(code, arguments: [:], in: nil, in: .page) { r in
            switch r { case .success(let v): out = v; case .failure(let x): err = x }
            e.fulfill()
        }
        wait(for: [e], timeout: 20)
        if let err = err { throw err }
        return out
    }

    func testAppFilesAreInTheBundle() {
        XCTAssertNotNil(Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web"), "KIRO/Web/index.html must be in the app")
    }
    func testAppReloadsIfIOSStopsThePage() {
        let c = KIROWebView.Coordinator()
        XCTAssertTrue(c.responds(to: #selector(WKNavigationDelegate.webViewWebContentProcessDidTerminate(_:))),
                      "without this the cashier sees a blank white screen")
    }
    func testCameraReasonIsWritten() {
        let s = Bundle.main.object(forInfoDictionaryKey: "NSCameraUsageDescription") as? String ?? ""
        XCTAssertTrue(s.contains("KIRO QR"), "the camera reason must say why")
    }
    func testAppStartsOfflineOnWelcome() throws {
        let wv = try boot()
        XCTAssertEqual(try js(wv, "return window.__kiro.UI.screen") as? String, "welcome")
    }
    func testKnowsItIsTheStoreApp() throws {
        let wv = try boot()
        XCTAssertEqual(try js(wv, "return document.documentElement.classList.contains('kiro-store')") as? Bool, true)
    }
    func testSavedDataWorks() throws {
        // Bills live in IndexedDB and settings in localStorage: both must work from kiro://app/.
        let wv = try boot()
        XCTAssertEqual(try js(wv, "localStorage.setItem('kiro-ios-test','1'); return localStorage.getItem('kiro-ios-test')") as? String, "1")
        let idb = try js(wv, """
            return await new Promise((ok) => { const r = indexedDB.open('kiro-ios-test', 1);
              r.onupgradeneeded = () => r.result.createObjectStore('t');
              r.onsuccess = () => { const tx = r.result.transaction('t', 'readwrite'); tx.objectStore('t').put('ok', 'k');
                tx.oncomplete = () => { const g = r.result.transaction('t').objectStore('t').get('k'); g.onsuccess = () => ok(g.result); }; };
              r.onerror = () => ok('error: ' + r.error); });
            """) as? String
        XCTAssertEqual(idb, "ok")
    }
    func testNativeScannerAndPrintAreOffered() throws {
        let wv = try boot()
        XCTAssertEqual(try js(wv, "return typeof window.__kiroNativeScan") as? String, "function")
        XCTAssertEqual(try js(wv, "return String(window.print).indexOf('kiroPrint') >= 0") as? Bool, true)
    }
    func testNoPlanPricesInStoreApp() throws {
        let wv = try boot()
        let txt = try js(wv, "window.__kiro.ACT.wcPop({dataset:{arg:'about'}}); await new Promise(r => setTimeout(r, 300)); return document.body.innerText") as? String ?? ""
        XCTAssertFalse(txt.contains("Plans and prices"))
        XCTAssertTrue(txt.contains("Privacy policy"))
    }
}
