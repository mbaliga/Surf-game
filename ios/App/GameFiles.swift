import Foundation
import WebKit

/// Hands the game its own files under surf://game/. Nothing else can be asked for, and the page is told it may load nothing else.
final class GameFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "surf"
    static let home = URL(string: "surf://game/index.html")!

    private static let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
        "woff2": "font/woff2", "txt": "text/plain; charset=utf-8", "wasm": "application/wasm", "json": "application/json", "png": "image/png", "svg": "image/svg+xml",
    ]
    private static let folders: Set<String> = ["index.html", "css", "src", "vendor", "fonts"]
    private static let policy = "default-src surf:; style-src surf: 'unsafe-inline'; img-src surf: data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let parts = url.pathComponents.filter { $0 != "/" }
        guard url.host == "game", let first = parts.first, Self.folders.contains(first), !parts.contains(".."),
              let type = Self.types[url.pathExtension.lowercased()],
              let data = try? Data(contentsOf: parts.reduce(Bundle.main.bundleURL) { $0.appendingPathComponent($1) }) else {
            return answer(task, url, 404, "text/plain", Data())
        }
        answer(task, url, 200, type, data)
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    private func answer(_ task: WKURLSchemeTask, _ url: URL, _ status: Int, _ type: String, _ data: Data) {
        let head = ["Content-Type": type, "Content-Length": String(data.count), "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": Self.policy]
        guard let r = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: head) else { return task.didFailWithError(URLError(.badServerResponse)) }
        task.didReceive(r)
        task.didReceive(data)
        task.didFinish()
    }
}
