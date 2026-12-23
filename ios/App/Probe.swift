#if DEBUG
import UIKit
import WebKit

/// For the automatic test only, and only in debug builds. Lets it ask the running page a few questions through a label nobody sees,
/// and stage one moment of a ride for a picture.
enum Probe {
    static let env = ProcessInfo.processInfo.environment
    static var moment: String? { env["SURF_MOMENT"] }

    static let listen = """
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
        guard env["SURF_PROBE"] != nil || moment != nil else { return }
        let label = UILabel(frame: CGRect(x: 0, y: 0, width: 2, height: 2))
        label.accessibilityIdentifier = "probe"; label.textColor = .clear; label.text = "-"
        game.view.addSubview(label)
        Task { @MainActor in
            if let js = moment {
                while true {
                    if let ready = try? await game.web.evaluateJavaScript("!!window.surfReady"), ready as? Bool == true { break }
                    try? await Task.sleep(nanoseconds: 200_000_000)
                }
                do { label.text = "staged " + String(describing: try await game.web.callAsyncJavaScript(js, contentWorld: .page) ?? "") } catch { label.text = "failed \((error as NSError).userInfo)" }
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
