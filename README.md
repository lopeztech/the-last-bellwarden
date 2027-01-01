# Leo and the Dragon’s Egg

## Checks

Every pull request runs these checks, and `Ready to merge` passes only if all of them do.

- **Code**: one layout for every file (`npm run format` sets it), unknown names, names nobody uses, missing files and missing exports. It also runs the code that picks the graphics level against pretend fast, slow and capped machines
- **Rules and balance**: plain Node tests in `tools/test`. A bot (`bot.mjs`) fights every battle many times over with good and bad timing, and fails a fight that has become too easy, too long or unfair
- **Assets**: damaged models, props the code asks for that do not exist, and total size
- **Playthrough**: a real browser starts a new game, walks, jumps, saves and continues, visits every entry point in both zones, and fights every battle with every enemy move
- **Story**: plays the main story in order from the first morning to the credits, solving each dungeon puzzle on the way, and travels back and forth to see that memory does not pile up
- **Look**: photographs 15 views at high quality, fails any that are blank, black, washed out or over the drawing budget, and keeps the pictures with the run. Four of the places are also taken on the Light graphics level, which has a much smaller budget
- **Packed game**: packs the game for release and plays it with the network cut off

To run them yourself: `npm ci`, `npx playwright install chromium`, then `npm run check`. To run one part, add a word from its name: `npm run check:play -- story`. The game runs from source with no build step.

### The Sky Run

A one-thumb running level for a phone held upright (`src/world/dash.js`): Leo runs with Toast, a baby dragon, on his helmet and the mother behind them (`src/world/dash/dragons.js`). Its rules are plain code with no drawing (`src/world/dash/rules.js`), so `tools/test/dashbot.mjs` can play 60 different layouts of each road in the plain tests and fail any that cannot be finished without a knock. The roads are data (`ROADS` in `src/world/dash/course.js`), each with a hurdle of its own; what a road looks like is in `src/world/dash/places.js`. Reaching the end of a road three times opens the next, and every road gets faster and fuller over its first fifteen runs. It keeps its own record under `bellfall.dash.v1` and never touches the adventure's save.

## Releases

`npm run build` packs the game into `dist/`: 30 files with nothing fetched from anywhere else, which is what goes into the iPhone app and the desktop download. `node tools/build.mjs --page` packs it for the game's web page. Raise `src/version.js` with every release. Every merge to `main` keeps its packed game for 90 days under that run's artifacts on GitHub, so going back to an earlier version means taking an earlier package.

### The free part

An app can sell the game with one payment. The free part ends at the door of the Undercroft (`src/core/edition.js`). The app's wrapper puts a small shop on `window.bramShop`; the file says what it must offer. Where there is no shop, as on the web page and in the desktop download, the whole game is open. The payment is remembered on the device, so the game opens without a network.

## Frame rate

The game aims for 60 frames a second and lowers the resolution to get there. Built-in Intel graphics start at a steady 30, because an even 30 looks smoother than a rate that jumps about, and the game tests now and then whether 60 has become possible (`src/gfx/adapt.js`). Press 0 while playing to see the frame rate, the longest frame and the graphics level.
