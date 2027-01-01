import AVFoundation
import SwiftUI
import WebKit

struct GameView: UIViewRepresentable {
    let game: Game

    func makeUIView(context: Context) -> WKWebView { game.web }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

@MainActor
final class Game: NSObject, ObservableObject {
    let web: WKWebView
    let shop = Shop()
    let progress: SavedProgress

    init(progress saved: SavedProgress? = nil) {
        let progress = saved ?? SavedProgress()
        self.progress = progress
        let setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(Pack(), forURLScheme: Pack.scheme)
        setup.allowsInlineMediaPlayback = true
        setup.mediaTypesRequiringUserActionForPlayback = []
        let page = setup.userContentController
        web = WKWebView(frame: .zero, configuration: setup)
        super.init()

        for script in [Shop.script, progress.script, Buzz.script] {
            page.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        page.addScriptMessageHandler(shop, contentWorld: .page, name: "shop")
        page.add(progress, name: "progress")
        page.add(Buzz(), name: "buzz")

        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = UIColor(named: "Sky")
        web.scrollView.isScrollEnabled = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.allowsLinkPreview = false
        #if DEBUG
        web.isInspectable = true
        #endif
        // plays beside the player's own music, and is silent when the phone is
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        web.load(URLRequest(url: Pack.start))
    }
}

extension Game: WKNavigationDelegate {
    /// The game never leaves its own pages. A web address, as in About, opens in Safari.
    func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.scheme == Pack.scheme { return .allow }
        if url.scheme == "https" || url.scheme == "mailto" { await UIApplication.shared.open(url) }
        return .cancel
    }

    /// iOS may stop the page while the app is in the background. Start it again instead of showing nothing.
    func webViewWebContentProcessDidTerminate(_ web: WKWebView) {
        web.load(URLRequest(url: Pack.start))
    }
}

/// Serves the packed game from inside the app. Pages opened as files may not load scripts of their own, so it has an address of its own.
final class Pack: NSObject, WKURLSchemeHandler {
    static let scheme = "leo"
    static let start = URL(string: "leo://game/index.html")!
    private static let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
        "json": "application/json", "woff2": "font/woff2", "txt": "text/plain; charset=utf-8",
    ]

    func webView(_ web: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url, let home = Bundle.main.url(forResource: "game", withExtension: nil) else {
            return task.didFailWithError(URLError(.badURL))
        }
        let file = home.appending(path: url.path()).standardizedFileURL
        guard file.path().hasPrefix(home.standardizedFileURL.path()), let data = try? Data(contentsOf: file) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: nil, headerFields: nil)!)
            return task.didFinish()
        }
        let head = [
            "Content-Type": Self.types[file.pathExtension] ?? "application/octet-stream",
            "Content-Length": String(data.count),
            "Cache-Control": "no-cache",
        ]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: head)!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ web: WKWebView, stop task: any WKURLSchemeTask) {}
}

/// The game asks for a short buzz as browsers on other phones do. Safari has no such call, so this adds it.
final class Buzz: NSObject, WKScriptMessageHandler {
    static let script = "navigator.vibrate = ms => (webkit.messageHandlers.buzz.postMessage([ms].flat()[0]), true);"
    private let light = UIImpactFeedbackGenerator(style: .light)
    private let heavy = UIImpactFeedbackGenerator(style: .heavy)

    func userContentController(_ page: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let length = message.body as? Double, length > 0 else { return }
        (length < 25 ? light : heavy).impactOccurred()
    }
}
