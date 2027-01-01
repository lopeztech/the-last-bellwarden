// Plays the app in a simulator: it must start, keep progress and sell the roads through Apple's own test shop.
import StoreKit
import StoreKitTest
import WebKit
import XCTest
@testable import Leo

@MainActor
final class LeoTests: XCTestCase {
    private var window: UIWindow!

    private func open(_ progress: SavedProgress) async throws -> Game {
        let game = Game(progress: progress)
        window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = UIViewController()
        window.rootViewController!.view.addSubview(game.web)
        game.web.frame = window.bounds
        window.makeKeyAndVisible()
        try await until(game, "window.G?.ready && document.querySelector('.titem.trun')", "the title")
        return game
    }

    @discardableResult
    private func ask(_ game: Game, _ script: String) async throws -> Any? {
        try await game.web.callAsyncJavaScript(script, contentWorld: .page)
    }

    private func until(_ game: Game, _ test: String, _ what: String, seconds: Int = 90) async throws {
        for _ in 0..<(seconds * 2) {
            if (try? await ask(game, "return !!(\(test))")) as? Bool == true { return }
            try await Task.sleep(for: .milliseconds(500))
        }
        let state = try? await ask(game, "return document.body.innerText.slice(0, 400) + ' | ' + window.G?.mode")
        XCTFail("waited \(seconds) s for \(what). The page says: \(String(describing: state ?? nil))")
        throw CancellationError()
    }

    private func clean(_ name: String) -> SavedProgress {
        let file = URL.temporaryDirectory.appending(path: "\(name).json")
        try? FileManager.default.removeItem(at: file)
        return SavedProgress(file: file)
    }

    override func setUp() async throws {
        await WKWebsiteDataStore.default().removeData(
            ofTypes: [WKWebsiteDataTypeLocalStorage], modifiedSince: .distantPast)
    }

    func testARunStartsAndProgressOutlivesThePage() async throws {
        let file = URL.temporaryDirectory.appending(path: "outlives.json")
        let game = try await open(clean("outlives"))
        try await ask(game, "document.querySelector('.titem.trun').click()")
        try await until(game, "G.zone?.id === 'dash' && G.mode === 'field' && !G.flow.busy", "the run")
        let sound = try await ask(game, "return !G.audio.dead") as? Bool
        XCTAssertEqual(sound, true, "the sound failed")
        try await ask(game, "localStorage.setItem('bellfall.test', 'kept')")
        try await Task.sleep(for: .seconds(1))
        XCTAssertEqual(SavedProgress(file: file).kept["bellfall.test"], "kept")

        await WKWebsiteDataStore.default().removeData(
            ofTypes: [WKWebsiteDataTypeLocalStorage], modifiedSince: .distantPast)
        let again = try await open(SavedProgress(file: file))
        let back = try await ask(again, "return localStorage.getItem('bellfall.test')") as? String
        XCTAssertEqual(back, "kept", "progress was lost with the page's storage")
    }

    /// On a fresh machine the test shop signs its first sales with a certificate the phone does not trust yet.
    /// The app is right to refuse those, so wait for a sale that is signed properly before the app is judged.
    private func warmUp(_ store: SKTestSession) async throws {
        var last = "the shop has no such product"
        for _ in 0..<15 {
            if let roads = try await Product.products(for: [Shop.roads]).first {
                switch try await roads.purchase() {
                case .success(.verified(let sale)):
                    await sale.finish()
                    return store.clearTransactions()
                case .success(.unverified(_, let error)): last = error.localizedDescription
                case let other: last = "\(other)"
                }
                store.clearTransactions()
            }
            try await Task.sleep(for: .seconds(2))
        }
        XCTFail("the test shop never made a sale that could be trusted: \(last)")
        throw CancellationError()
    }

    func testOnePaymentOpensTheRoads() async throws {
        let store = try SKTestSession(contentsOf: Bundle(for: Self.self).url(forResource: "Leo", withExtension: "storekit")!)
        store.resetToDefaultState()
        store.disableDialogs = true
        store.clearTransactions()
        try await warmUp(store)

        let game = try await open(clean("pays"))
        let edition = "return await window.bramShop"
        let price = try await ask(game, "\(edition).price()") as? String
        XCTAssertEqual(price?.contains("4.99"), true, "the price is \(price ?? "missing")")
        let before = try await ask(game, "\(edition).owned()") as? Bool
        XCTAssertEqual(before, false)
        let bought = try await ask(game, "\(edition).buy()") as? String
        XCTAssertEqual(bought, "bought")
        let after = try await ask(game, "\(edition).owned()") as? Bool
        XCTAssertEqual(after, true)

        // and after a refund they are shut again
        let sale = try XCTUnwrap(store.allTransactions().first)
        try store.refundTransaction(identifier: sale.identifier)
        try await Task.sleep(for: .seconds(2))
        let refunded = try await ask(game, "\(edition).owned()") as? Bool
        XCTAssertEqual(refunded, false)
    }
}
