import XCTest

/// Plays the start of the game the way a new player would, in both orientations, and leaves pictures behind.
final class GameTests: XCTestCase {
    private var app = XCUIApplication()
    private let env = ProcessInfo.processInfo.environment
    private var phone: Bool { UIDevice.current.userInterfaceIdiom == .phone }

    override func setUp() { continueAfterFailure = false; XCUIDevice.shared.orientation = .portrait }

    override func tearDown() { XCUIDevice.shared.press(.home) }        // a resting app closes at once, a drawing one may not

    private func open(_ extra: [String: String] = ["SURF_PROBE": "1"]) {
        app = XCUIApplication(); app.launchEnvironment = extra; app.launch()
    }
    private func snap(_ name: String) {
        let shot = XCUIScreen.main.screenshot(), a = XCTAttachment(screenshot: shot); a.name = name; a.lifetime = .keepAlways; add(a)
        guard let dir = env["SURF_SHOTS"] else { return }
        // drawn again so the file is the right way up when the device is on its side
        let i = shot.image, f = UIGraphicsImageRendererFormat(); f.scale = 1
        let flat = UIGraphicsImageRenderer(size: i.size, format: f).image { _ in i.draw(in: CGRect(origin: .zero, size: i.size)) }
        try? flat.jpegData(compressionQuality: 0.62)?.write(to: URL(fileURLWithPath: "\(dir)/\(phone ? "iphone" : "ipad")-\(name).jpg"))
    }
    private func button(_ name: String, _ wait: TimeInterval = 20, line: UInt = #line) -> XCUIElement {
        let b = app.webViews.buttons[name].firstMatch; XCTAssertTrue(b.waitForExistence(timeout: wait), "no button \(name)", line: line); return b
    }
    private func text(_ part: String, _ wait: TimeInterval = 20) -> Bool {
        app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", part)).firstMatch.waitForExistence(timeout: wait)
    }
    /// What the page says about itself, read again until it satisfies the question.
    @discardableResult private func page(_ what: String, line: UInt = #line, until ok: ([String: Any], Bool) -> Bool) -> [String: Any] {
        var last: [String: Any] = [:], water = false
        for _ in 0..<40 {
            let l = app.staticTexts["probe"].firstMatch
            if l.waitForExistence(timeout: 10), let i = l.label.firstIndex(of: "{"), let d = l.label[i...].data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
                last = o; water = l.label.hasPrefix("water"); if ok(o, water) { return o }
            }
            Thread.sleep(forTimeInterval: 0.5)
        }
        XCTFail("\(what): on the water \(water), page says \(last)", line: line); return last
    }
    private func fits(_ o: [String: Any]) -> Bool {
        let s = app.windows.firstMatch.frame.size
        return abs((o["w"] as? Double ?? 0) - s.width) < 2 && abs((o["h"] as? Double ?? 0) - s.height) < 2
    }

    func testFirstVisitPauseAndSave() {
        open()
        _ = button("Surf", 60)
        let first = page("start") { o, _ in (o["blocked"] as? [String] ?? []).count >= 2 && o["font"] as? Bool == true }
        XCTAssertEqual(first["errors"] as? [String], [], "the page reported errors")
        XCTAssertEqual(first["online"] as? Bool, false, "the page reached the internet")
        XCTAssertTrue(fits(first), "the game fills the screen: \(first)")
        print("PAGE", String(data: try! JSONSerialization.data(withJSONObject: first, options: .sortedKeys), encoding: .utf8)!)
        snap("1-title")
        XCUIDevice.shared.orientation = .landscapeLeft
        page("title turned") { o, _ in self.fits(o) && (o["w"] as! Double) > (o["h"] as! Double) }
        snap("2-title-wide")
        XCUIDevice.shared.orientation = .portrait
        page("title back") { o, _ in self.fits(o) && (o["w"] as! Double) < (o["h"] as! Double) }

        // choose a suit that is not the one a fresh save starts with
        button("Surf").tap()
        button("Next Suit").tap(); button("Next Suit").tap()
        let suit = page("suit") { o, _ in o["suit"] as? Int == 3 }["suit"] as? Int
        snap("3-surfer")
        button("Paddle out").tap()

        // first session: the shell knows we are on the water, strokes land, pause holds
        XCTAssertTrue(text("Here comes one", 30) || text("Tap left", 5))
        page("on the water, sound set to follow the silent switch") { o, water in water && o["audio"] as? String == "ambient" }
        XCUIDevice.shared.orientation = .landscapeLeft
        page("water turned") { o, _ in self.fits(o) && (o["w"] as! Double) > (o["h"] as! Double) }
        for i in 0..<6 { app.coordinate(withNormalizedOffset: CGVector(dx: i % 2 == 0 ? 0.2 : 0.8, dy: 0.7)).tap() }
        snap("4-first-session-wide")
        XCUIDevice.shared.orientation = .portrait
        page("water back") { o, _ in self.fits(o) && (o["w"] as! Double) < (o["h"] as! Double) }
        button("Pause").tap()
        XCTAssertTrue(button("Go on").exists)
        page("paused is a menu") { _, water in !water }
        snap("5-paused")
        button("Go on").tap()
        page("going on") { _, water in water }

        // leave and come back: it must be holding still
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 10) || app.state != .runningForeground)
        app.activate()
        XCTAssertTrue(button("Go on").exists, "leaving the app pauses")

        // close it completely and open it again
        app.terminate()
        open()
        _ = button("Surf", 60)
        let again = page("after opening again") { o, _ in o["suit"] as? Int != nil }
        XCTAssertEqual(again["suit"] as? Int, suit, "the save did not survive")
        XCTAssertEqual(again["errors"] as? [String], [])
        button("Surfer and board").tap()
        _ = button("Next Suit")
        XCUIDevice.shared.orientation = .landscapeRight
        page("surfer turned") { o, _ in self.fits(o) && (o["w"] as! Double) > (o["h"] as! Double) }
        Thread.sleep(forTimeInterval: 1)
        snap("6-surfer-after-relaunch-wide")
        // a drag must not scroll or zoom the page
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.8)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.2)))
        page("nothing moved") { o, _ in (o["scroll"] as? [Double]) == [0, 0] && (o["zoom"] as? Double) == 1 }
        button("Back").tap()
        button("Settings").tap()
        XCTAssertTrue(text("Menu ticks"))
        if !phone { XCTAssertFalse(text("Vibration", 2), "an iPad has nothing to vibrate with") }
        snap("7-settings-wide")
    }

    /// Staged rides, drawn once by this engine. Passed in by the workflow from tools/moments.mjs.
    func testMoments() throws {
        guard let given = env["SURF_MOMENTS"], let d = given.data(using: .utf8), let list = try JSONSerialization.jsonObject(with: d) as? [[String]] else { throw XCTSkip("no moments given") }
        open(["SURF_MOMENTS": given])
        let l = app.staticTexts["probe"].firstMatch
        XCTAssertTrue(l.waitForExistence(timeout: 120))
        for m in list {
            for wide in [false, true] {
                XCUIDevice.shared.orientation = wide ? .landscapeLeft : .portrait
                let want = "staged \(m[0]) \(wide ? "wide" : "tall")"
                let done = expectation(for: NSPredicate(format: "label == %@ OR label BEGINSWITH 'failed'", want), evaluatedWith: l)
                wait(for: [done], timeout: 180)
                XCTAssertEqual(l.label, want)
                Thread.sleep(forTimeInterval: 0.8)
                snap("ride-\(m[0])\(wide ? "-wide" : "")")
            }
        }
    }
}
