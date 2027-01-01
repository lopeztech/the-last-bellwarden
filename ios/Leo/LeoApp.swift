// The iPhone app: one full-screen web view that plays the game packed in dist-app/. The game itself stays in src/.
// This shell adds only what a web page cannot do: Apple's payment (Shop.swift), a safe copy of the progress (Progress.swift) and the buzz of a knock.
import SwiftUI

@main
struct LeoApp: App {
    @StateObject private var game = Game()

    var body: some Scene {
        WindowGroup {
            GameView(game: game)
                .ignoresSafeArea()
                .background(Color("Sky"))
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
        }
    }
}
