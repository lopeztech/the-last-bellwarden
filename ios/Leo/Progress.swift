import Foundation
import WebKit

/// Keeps a copy of what the game stores, in a file that iOS backs up. The page's own storage can be cleared when a phone runs short of space.
/// What the page still has is always believed first; the copy only fills in what is missing.
@MainActor
final class SavedProgress: NSObject, WKScriptMessageHandler {
    private let file: URL
    private(set) var kept: [String: String]

    init(file: URL = .applicationSupportDirectory.appending(path: "progress.json")) {
        self.file = file
        kept = (try? JSONDecoder().decode([String: String].self, from: Data(contentsOf: file))) ?? [:]
    }

    var script: String {
        let copy = (try? JSONEncoder().encode(kept)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        return """
        {
          const mine = k => k.startsWith('bellfall.'), tell = (k, v) => webkit.messageHandlers.progress.postMessage({ k, v });
          if (!Object.keys(localStorage).some(mine))
            for (const [k, v] of Object.entries(\(copy))) localStorage.setItem(k, v);
          const { setItem, removeItem } = Storage.prototype;
          Storage.prototype.setItem = function (k, v) {
            setItem.call(this, k, v);
            if (this === localStorage && mine(String(k))) tell(String(k), String(v));
          };
          Storage.prototype.removeItem = function (k) {
            removeItem.call(this, k);
            if (this === localStorage && mine(String(k))) tell(String(k), null);
          };
          for (const k of Object.keys(localStorage)) if (mine(k)) tell(k, localStorage.getItem(k));
        }
        """
    }

    func userContentController(_ page: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let key = body["k"] as? String else { return }
        let value = body["v"] as? String
        guard kept[key] != value else { return }
        kept[key] = value
        try? FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? JSONEncoder().encode(kept).write(to: file, options: .atomic)
    }
}
