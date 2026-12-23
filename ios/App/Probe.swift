#if DEBUG
import UIKit
import WebKit

/// For the automatic test only, and only in debug builds. Lets it ask the running page a few questions through a label nobody sees,
/// and stage moments of a ride for pictures.
enum Probe {
    static let env = ProcessInfo.processInfo.environment
    static let moments = env["SURF_MOMENTS"].flatMap { $0.data(using: .utf8) }.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [[String]] }

    // The simulator on an Intel Mac runner has no graphics chip, and a sea drawn flat out leaves no time for the test to press anything.
    // There the played test draws ten coarser frames a second. Staged pictures and real devices are untouched.
    #if arch(x86_64)
    private static let ease = env["SURF_PROBE"] == nil ? "" : "Object.defineProperty(window, 'devicePixelRatio', { get: () => 1 }); { const next = window.requestAnimationFrame.bind(window); let at = 0; window.requestAnimationFrame = f => setTimeout(() => { at = performance.now(); next(f); }, Math.max(0, 100 - (performance.now() - at))); }"
    #else
    private static let ease = ""
    #endif

    static let listen = ease + """

    window.surfErrors = []; window.surfBlocked = [];
    addEventListener('error', e => surfErrors.push(String(e.message || (e.target && (e.target.src || e.target.href)) || e)), true);
    addEventListener('unhandledrejection', e => surfErrors.push(String(e.reason && e.reason.stack || e.reason)));
    addEventListener('securitypolicyviolation', e => surfBlocked.push(e.blockedURI));
    { const old = console.error; console.error = (...a) => { surfErrors.push(a.map(String).join(' ').slice(0, 600)); old.apply(console, a); }; }
    """
    private static let ask = """
    const s = getComputedStyle(document.documentElement), box = document.createElement('i'); box.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.append(box);
    const p = getComputedStyle(box), inset = [p.paddingTop, p.paddingRight, p.paddingBottom, p.paddingLeft].map(parseFloat); box.remove();
    if (!window.surfTried) { window.surfTried = true; await fetch('https://example.com/').then(() => { window.surfOnline = true; }, () => {}); const i = new Image(); i.src = 'https://example.com/a.png'; }
    const c = document.getElementById('sea'), save = JSON.parse(localStorage.getItem('surf-game-1') || 'null');
    return JSON.stringify({ errors: surfErrors, blocked: surfBlocked, online: !!window.surfOnline, w: innerWidth, h: innerHeight, canvas: [c.width, c.height], dpr: devicePixelRatio, inset, top: s.getPropertyValue('--wt'), font: document.fonts.check('20px Fredoka'), audio: navigator.audioSession ? navigator.audioSession.type : null, suit: save && save.look.suit, plays: save && save.spots && Object.keys(save.spots).length, scroll: [scrollX, scrollY], zoom: visualViewport.scale });
    """

    static func start(on game: GameController) {
        guard env["SURF_PROBE"] != nil || moments != nil else { return }
        let label = UILabel(frame: CGRect(x: 0, y: 0, width: 2, height: 2))
        label.accessibilityIdentifier = "probe"; label.textColor = .clear; label.text = "-"
        game.view.addSubview(label)
        Task { @MainActor in
            if let list = moments {
                while true {
                    if let ready = try? await game.web.evaluateJavaScript("!!window.surfReady"), ready as? Bool == true { break }
                    try? await Task.sleep(nanoseconds: 200_000_000)
                }
                // each moment upright, then on its side: the test turns the device when it has its picture
                for m in list { for wide in [false, true] {
                    while (game.view.bounds.width > game.view.bounds.height) != wide { try? await Task.sleep(nanoseconds: 200_000_000) }
                    try? await Task.sleep(nanoseconds: 1_000_000_000)
                    do { _ = try await game.web.callAsyncJavaScript(m[1], contentWorld: .page); label.text = "staged \(m[0]) \(wide ? "wide" : "tall")" } catch { label.text = "failed \((error as NSError).userInfo)" }
                } }
                return
            }
            while true {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                if let t = try? await game.web.callAsyncJavaScript(ask, contentWorld: .page) as? String { game.view.bringSubviewToFront(label); label.text = "\(game.playing ? "water" : "menu") " + t }
            }
        }
    }
}
#endif
