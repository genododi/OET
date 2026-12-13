import AVFoundation
import SwiftUI
import UIKit
import WebKit

/// Native iPhone/iPad shell for OET Study.
///
/// It opens the published OET Study website (GitHub Pages, built from GitHub main)
/// in an app-bound WebKit view. It needs neither the Mac app nor the GENODODI drive:
/// content updates arrive from the website, and the study app's service worker keeps the
/// core app and saved tests available offline. A fresh launch applies a waiting
/// release before the learner touches anything; a release found mid-session waits
/// behind a native "Update ready" bar so an open letter or recording is never reloaded.
@main
struct OETStudyApp: App {
    @StateObject private var study = StudyBrowser()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            VStack(spacing: 0) {
                StudyWebView(browser: study)
                if let banner = study.banner { BannerBar(banner: banner, browser: study) }
            }
            .background(Color(uiColor: .systemBackground))
            .onChange(of: phase) { _, next in
                if next == .active { study.becameActive() }
            }
        }
    }
}

struct Banner: Equatable {
    enum Kind { case update, offline }
    let kind: Kind
    let text: String
}

struct BannerBar: View {
    let banner: Banner
    @ObservedObject var browser: StudyBrowser
    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: banner.kind == .update ? "arrow.down.circle.fill" : "wifi.slash")
            Text(banner.text).font(.footnote).frame(maxWidth: .infinity, alignment: .leading)
            if banner.kind == .update {
                Button("Later") { browser.banner = nil }.font(.footnote)
                Button("Update") { browser.applyUpdate() }.font(.footnote.bold())
            } else {
                Button("Retry") { browser.load() }.font(.footnote.bold())
            }
        }
        .padding(.horizontal, 14).padding(.vertical, 10)
        .background(.regularMaterial)
        .tint(Color(red: 0.08, green: 0.48, blue: 0.51))
    }
}

@MainActor
final class StudyBrowser: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    static let origin = URL(string: "https://genododi.github.io/OET/")!
    @Published var banner: Banner?
    let webView: WKWebView
    private var launchCheckDone = false
    private var lastCheck = Date.distantPast
    private var downloadedURL: URL?

    // Records whether the learner has interacted since the page loaded, so a
    // waiting release is applied automatically only on an untouched fresh launch.
    private static let interactionScript = """
    window.oetNativeIOS = true;
    window.__oetTouched = false;
    ['pointerdown','keydown','input'].forEach(function (type) {
      addEventListener(type, function () { window.__oetTouched = true; }, { capture: true, passive: true });
    });
    """

    // Body of an async JS function. Returns current | waiting | applied | none | offline | unsupported.
    private static let updateScript = """
    if (!('serviceWorker' in navigator)) return 'unsupported';
    const r = await navigator.serviceWorker.getRegistration();
    if (!r) return 'none';
    try { await r.update(); } catch (e) { return 'offline'; }
    const deadline = Date.now() + 15000;
    while (r.installing && Date.now() < deadline) await new Promise(function (ok) { setTimeout(ok, 300); });
    if (!r.waiting) return 'current';
    if (force || (applyIfUntouched && !window.__oetTouched)) {
      navigator.serviceWorker.addEventListener('controllerchange', function () { location.reload(); }, { once: true });
      r.waiting.postMessage({ type: 'OET_APPLY_UPDATE' });
      return 'applied';
    }
    return 'waiting';
    """

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.limitsNavigationsToAppBoundDomains = true
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let scripts = WKUserContentController()
        scripts.addUserScript(WKUserScript(source: Self.interactionScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController = scripts
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .automatic
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif
        // Listening recordings keep playing with the ring/silent switch on.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        load()
    }

    func load() {
        banner = nil
        webView.load(URLRequest(url: Self.origin, cachePolicy: .useProtocolCachePolicy))
    }

    func becameActive() {
        guard launchCheckDone, Date().timeIntervalSince(lastCheck) > 60 else { return }
        checkForUpdate(applyIfUntouched: false)
    }

    func applyUpdate() {
        banner = nil
        runUpdateScript(applyIfUntouched: false, force: true)
    }

    private func checkForUpdate(applyIfUntouched: Bool) {
        lastCheck = Date()
        runUpdateScript(applyIfUntouched: applyIfUntouched, force: false)
    }

    private func runUpdateScript(applyIfUntouched: Bool, force: Bool) {
        Task { @MainActor [weak self] in
            guard let self else { return }
            let result = try? await self.webView.callAsyncJavaScript(
                Self.updateScript,
                arguments: ["applyIfUntouched": applyIfUntouched, "force": force],
                in: nil, contentWorld: .page)
            if (result as? String) == "waiting" {
                self.banner = Banner(kind: .update, text: "A new OET Study release (the same as your Mac app) is ready. Save your work, then update.")
            }
        }
    }

    // MARK: Navigation

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if banner?.kind == .offline { banner = nil }
        if !launchCheckDone {
            launchCheckDone = true
            checkForUpdate(applyIfUntouched: true)
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        banner = Banner(kind: .offline, text: "OET Study needs the internet once to install, and to download new tests. Saved tests open offline.")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        banner = Banner(kind: .offline, text: "The connection was interrupted. Your answers stay saved on this iPhone.")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    private func isStudyURL(_ url: URL) -> Bool {
        url.scheme == "https" && url.host == Self.origin.host && url.path.hasPrefix(Self.origin.path)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        if navigationAction.shouldPerformDownload { decisionHandler(.download); return }
        if ["blob", "about", "data"].contains(url.scheme ?? "") || isStudyURL(url) { decisionHandler(.allow); return }
        // Sources, publisher players and other sites open in Safari.
        if navigationAction.targetFrame?.isMainFrame != false, ["https", "http", "mailto", "tel"].contains(url.scheme ?? "") {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(navigationResponse.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if isStudyURL(url) || url.scheme == "blob" { webView.load(navigationAction.request) } else { UIApplication.shared.open(url) }
        }
        return nil
    }

    // MARK: Microphone for speaking practice

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == Self.origin.host && type == .microphone ? .grant : .deny)
    }

    // MARK: Dialogs

    private var presenter: UIViewController? {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
        var top = scene?.windows.first { $0.isKeyWindow }?.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: "OET Study", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        guard let presenter else { completionHandler(); return }
        presenter.present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "OET Study", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        guard let presenter else { completionHandler(false); return }
        presenter.present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = UIAlertController(title: "OET Study", message: prompt, preferredStyle: .alert)
        alert.addTextField { $0.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(alert.textFields?.first?.text) })
        guard let presenter else { completionHandler(nil); return }
        presenter.present(alert, animated: true)
    }

    // MARK: Downloads (profile backups, recordings, original files)

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let url = directory.appendingPathComponent(URL(fileURLWithPath: suggestedFilename).lastPathComponent)
        downloadedURL = url
        completionHandler(url)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = downloadedURL, let presenter else { return }
        let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        if let popover = share.popoverPresentationController {
            popover.sourceView = presenter.view
            popover.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.maxY, width: 1, height: 1)
        }
        presenter.present(share, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        banner = Banner(kind: .offline, text: "The download did not finish. Check the connection and try again.")
    }
}

struct StudyWebView: UIViewRepresentable {
    @ObservedObject var browser: StudyBrowser
    func makeUIView(context: Context) -> WKWebView { browser.webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
