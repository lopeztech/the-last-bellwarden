import StoreKit
import WebKit

/// The one thing for sale: every road, for good. The game talks to it as window.bramShop; src/core/edition.js says what each answer means.
@MainActor
final class Shop: NSObject, WKScriptMessageHandlerWithReply {
    static let roads = "com.lopeztech.leo.roads"
    static let script = """
    window.bramShop = Object.fromEntries(
      ['price', 'owned', 'buy', 'restore'].map(ask => [ask, () => webkit.messageHandlers.shop.postMessage(ask)]),
    );
    """
    private var updates: Task<Void, Never>?

    override init() {
        super.init()
        // payments that end outside the game: a parent said yes, or another device bought it
        updates = Task {
            for await change in Transaction.updates {
                if case .verified(let sale) = change { await sale.finish() }
            }
        }
    }

    deinit { updates?.cancel() }

    func userContentController(
        _ page: WKUserContentController, didReceive message: WKScriptMessage
    ) async -> (Any?, String?) {
        do {
            switch message.body as? String {
            case "price": return (try await product().displayPrice, nil)
            case "owned": return (await owned(), nil)
            case "buy": return (try await buy(), nil)
            case "restore":
                try await AppStore.sync()
                return (await owned(), nil)
            default: return (nil, "the shop does not know that question")
            }
        } catch {
            return (nil, error.localizedDescription)
        }
    }

    private func product() async throws -> Product {
        guard let found = try await Product.products(for: [Self.roads]).first else {
            throw StoreKitError.notAvailableInStorefront
        }
        return found
    }

    private func owned() async -> Bool {
        // one that was refunded is not among these
        for await sale in Transaction.currentEntitlements {
            if case .verified(let paid) = sale, paid.productID == Self.roads { return true }
        }
        return false
    }

    private func buy() async throws -> String {
        switch try await product().purchase() {
        case .success(.verified(let sale)):
            await sale.finish()
            return "bought"
        case .success(.unverified(_, let error)): throw error
        case .pending: return "waiting"
        case .userCancelled: return "cancelled"
        @unknown default: return "cancelled"
        }
    }
}
