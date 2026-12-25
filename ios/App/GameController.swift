import CoreHaptics
import UIKit
import WebKit

/// One full-screen web view that plays the game from the app's own files. It opens nothing else.
final class GameController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private(set) var web: WKWebView!
    private let buzz = Buzz()
    private var isAway = false

    /// True while someone is on the water, false in menus.
    private(set) var playing = false {
        didSet {
            guard playing != oldValue else { return }
            UIApplication.shared.isIdleTimerDisabled = playing
            setNeedsUpdateOfHomeIndicatorAutoHidden()
            setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
        }
    }

    // Swiping up is how you stand, so on the water the first swipe from an edge goes to the game and a second one leaves.
    // iOS does not hold edge swipes back while the home bar hides itself, so the bar only hides itself in menus.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { playing ? .all : [] }
    override var prefersHomeIndicatorAutoHidden: Bool { !playing }
    override var prefersStatusBarHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { traitCollection.userInterfaceIdiom == .pad ? .all : .allButUpsideDown }

    override func viewDidLoad() {
        super.viewDidLoad()
        let sea = UIColor(named: "Sea") ?? .systemTeal
        view.backgroundColor = sea

        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(GameFiles(), forURLScheme: GameFiles.scheme)
        c.websiteDataStore = .default()                          // where the game's save lives
        c.mediaTypesRequiringUserActionForPlayback = []
        c.dataDetectorTypes = []
        c.preferences.isTextInteractionEnabled = false
        c.preferences.javaScriptCanOpenWindowsAutomatically = false
        c.userContentController.add(self, name: "surf")
        c.userContentController.addUserScript(WKUserScript(source: "window.surfShell={buzz:\(buzz.works)};", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #if DEBUG
        c.userContentController.addUserScript(WKUserScript(source: Probe.listen, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif

        web = WKWebView(frame: view.bounds, configuration: c)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false                                     // the sea colour shows until the first frame, never white
        web.backgroundColor = sea
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = false
        web.scrollView.backgroundColor = sea
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.bouncesZoom = false
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        view.addSubview(web)
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        Probe.start(on: self)
        #endif
        open()
    }

    private func open() {
        var url = GameFiles.home
        #if DEBUG
        if Probe.moments != nil { url = URL(string: url.absoluteString + "?shots&aa")! }
        #endif
        web.load(URLRequest(url: url))
    }

    /// Tells the game that something else has the screen, or that it is back.
    func away(_ on: Bool) {
        isAway = on
        web?.evaluateJavaScript("window.surfAway&&surfAway(\(on))")
        if !on { web?.becomeFirstResponder() }                   // so a keyboard steers without a tap first
    }

    // In a resizable iPad window the close and resize buttons sit over the top corner. Ask how far down they reach and let the page keep clear.
    override func viewDidLayoutSubviews() { super.viewDidLayoutSubviews(); clearCorners() }
    private func clearCorners() {
        var extra: CGFloat = 0
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { extra = max(0, view.edgeInsets(for: .safeArea(cornerAdaptation: .vertical)).top - view.safeAreaInsets.top) }
        #endif
        web?.evaluateJavaScript("document.documentElement.style.setProperty('--wt','\(extra)px')")
    }

    // MARK: the page

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let m = message.body as? [String: Any] else { return }
        if let on = m["play"] as? Bool { playing = on }
        if let p = m["buzz"] as? [NSNumber] { buzz.play(p.map(\.doubleValue)) }
    }

    func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.scheme == GameFiles.scheme && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }
    func webView(_ web: WKWebView, createWebViewWith c: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { nil }
    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) { clearCorners(); if isAway { away(true) } }
    func webViewWebContentProcessDidTerminate(_ web: WKWebView) { playing = false; open() }
}

/// Plays the game's vibration patterns (milliseconds on, off, on) as taps. iPads have no motor and stay still.
final class Buzz {
    let works = CHHapticEngine.capabilitiesForHardware().supportsHaptics
    private let light = UIImpactFeedbackGenerator(style: .light), medium = UIImpactFeedbackGenerator(style: .medium), heavy = UIImpactFeedbackGenerator(style: .heavy)

    func play(_ pattern: [Double]) {
        guard works else { return }
        var at = 0.0
        for (i, ms) in pattern.prefix(9).enumerated() {
            let ms = min(max(ms, 0), 400)
            if i % 2 == 0, ms > 0 {
                let g = ms < 12 ? light : ms < 28 ? medium : heavy, force = min(1, 0.45 + ms / 60)
                if at == 0 { g.impactOccurred(intensity: force) } else { DispatchQueue.main.asyncAfter(deadline: .now() + at / 1000) { g.impactOccurred(intensity: force) } }
                g.prepare()
            }
            at += ms
        }
    }
}
