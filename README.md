# Leo and the Dragon’s Egg

A running game for a phone held upright, played with one thumb. A baby dragon thinks Leo is its mum, and its real mum is right behind them.

The repo holds two games that share the same hero, art and engine:

- **The Sky Run** is what will be released first.
- **The adventure** (a village, a dungeon, a chase level and party battles) is set aside. It stays playable on the web page and in the checks, but the release leaves it out.

Everything that belongs only to the adventure is reached through `src/adventure.js`. Import those parts from nowhere else, or the release grows again.

| Where | What |
| --- | --- |
| `src/world/dash*`, `src/ui/dash*` | The Sky Run |
| `src/battle`, `src/world/overworld*`, `src/world/dungeon*`, `src/world/road*` | The adventure (the run borrows some of its stonework) |
| `src/actors` | Leo, Toast, the mother dragon, creatures and villagers |
| `src/gfx`, `src/audio`, `src/core`, `src/ui` | Drawing, sound, input and saving, interface |
| `assets`, `vendor` | Free art, and libraries with their licenses |
| `tools` | Packing and checks |
| `docs` | The council that scores the game |

To play from source, run `npx serve` here, or any other static server. There is no build step.

## Checks

Every pull request runs these checks, and `Ready to merge` passes only if all of them do.

- **Code**: one layout for every file (`npm run format` sets it), unknown names, names nobody uses, missing files and missing exports. It also runs the code that picks the graphics level against pretend fast, slow and capped machines
- **Types**: TypeScript reads the plain JavaScript and reports wrong names, missing arguments and text where a number belongs. Older files still have remarks, counted in `tools/lists/known.json`; no file may gain any. After fixing some, run `node tools/check/types.mjs --less`. The run's own files are not checked yet (`LATER` in `tools/check/types.mjs`)
- **Rules and balance**: plain Node tests in `tools/test`. A bot (`bot.mjs`) fights every battle many times over with good and bad timing, and fails a fight that has become too easy, too long or unfair
- **Assets**: damaged models, props the code asks for that do not exist, prop names that the packer could not find, and total size
- **Playthrough**: a real browser starts a new game, walks, jumps, saves and continues, visits every entry point in both zones, and fights every battle with every enemy move
- **Story**: plays the main story in order from the first morning to the credits, solving each dungeon puzzle on the way, and travels back and forth to see that memory does not pile up
- **Look**: photographs 15 views at high quality, fails any that are blank, black, washed out or over the drawing budget, and keeps the pictures with the run. Four of the places are also taken on the Light graphics level, which has a much smaller budget. Each road of the Sky Run is also driven from end to end on an upright phone, and its dearest moment must stay within that budget
- **Packed game**: packs the release and the web page, and plays both with the network cut off. The release is played by touch on an upright phone

To run them yourself: `npm ci`, `npx playwright install chromium`, then `npm run check`. To run one part, add a word from its name: `npm run check:play -- story`.

`npm run film -- sunset` films a whole run of the Sky Run and measures how smooth it is. The council judges every build from that before it goes public: see `docs/council.md`.

`npm run shots` takes the pictures for the App Store and itch.io from the newest version: see `docs/store.md`.

### The Sky Run

A one-thumb running level for a phone held upright (`src/world/dash.js`): Leo runs with Toast, a baby dragon, on his helmet and the mother behind them (`src/world/dash/dragons.js`). Its rules are plain code with no drawing (`src/world/dash/rules.js`), so `tools/test/dashbot.mjs` can play 60 different layouts of each road in the plain tests and fail any that cannot be finished without a knock. The roads are data (`ROADS` in `src/world/dash/course.js`), each with a hurdle of its own; what a road looks like is in `src/world/dash/places.js`. Reaching the end of a road opens the next, and one button leads there, and every road gets faster and fuller over its first fifteen runs. Each road has creatures of its own (`WILD` in `course.js`), and catching one again and again makes it a friend. Every upgrade makes Toast bigger, through five named stages, and the glints buy capes and hats (`src/world/dash/wardrobe.js`): looks only, at plain prices. The web page alone has a button on the map that opens every road, for trying things out. It keeps its own record under `bellfall.dash.v1` and never touches the adventure's save.

## Releases

`npm run build` packs the Sky Run alone into `dist/`, with nothing fetched from anywhere else. That is what goes on itch.io. `npm run build:app` packs the same into `dist-app/` for the iPhone app: there the paid roads stay shut until the store says they were paid for, even if the store cannot be reached. `npm run build:page` packs both games into `dist-page/` for the game's web page. `npm run build:itch` packs the Sky Run into `dist-itch.zip`, ready to upload to itch.io as a browser game. There the game runs inside itch.io's page, where an iPhone may forget progress, so there Play takes the game to its own address first (`src/core/door.js`).

The packer leaves out every prop and animation that the packed code does not name (`tools/art.mjs`), so write those names out in full. The repo keeps whole art kits, and a new prop needs no other step. The playthrough uses the trimmed art too, so a missing prop fails it. The release also leaves out every character but the knight (`CAST` in `tools/build.mjs`), every move the run never makes (`RUN_CLIPS` in `tools/art.mjs`) and the adventure's script. What the run does share with the adventure is listed in `tools/lists/shared.json`, and the packer stops if anything else comes in. The soft shadows that only fast computers draw are a script of their own, so phones never download them. The size is checked too: `npm run check:build` fails if a package grows past its size limit.

### Uploading to itch.io

After every merge to `main` whose checks all passed, `.github/workflows/itch.yml` uploads the very package they played. It needs two things in the repository's settings, under Secrets and variables, Actions: the variable `ITCH_GAME`, which is the account and game as in the page's address (`toastwing/leos-egg`, in lower case), and the secret `BUTLER_API_KEY`, a key from itch.io's settings. Without the variable it does nothing. After the first upload, edit the page on itch.io: set its kind to HTML and mark the file `web` as played in the browser. To upload without a merge, run `itch.io` by hand under Actions.

### Releases and going back

Raise `src/version.js` with every release. Every merge to `main` keeps all the packed games for 90 days under that run's artifacts on GitHub, so an earlier version can be put back without building it:

1. For itch.io, open Actions, itch.io, Run workflow, and write the version to go back to, such as `0.36.0`. It uploads the package that passed its checks then, in about a minute. This needs the version in brackets in the title of the merged pull request.
2. For the web page, open the last good commit's run under Actions, Checks, download `leo-and-the-dragons-egg` and publish what is inside `dist-page/`. After the 90 days, check out the commit and pack it again.
3. On `main`, revert the pull request that broke the game and raise `src/version.js`, so that the next release does not bring the fault back.

Progress is kept in the player's browser, not in the package. The Sky Run keeps roads, creatures, upgrades and fields it does not know, so an older version does not lose them. If the meaning of a field changed, check that the older version can read what the newer one saved.

### The iPhone app

`ios/` is a thin app around `dist-app/`: one web view, Apple's payment (`Shop.swift`), a copy of the progress that iOS backs up (`Progress.swift`) and the buzz. The `iPhone app` check builds it on GitHub's Macs, plays it in a simulator and buys the roads in Apple's test shop, with no Apple account. To open it on a Mac: `npm run build:app`, then `ios/Leo.xcodeproj` in Xcode 26. To ship it somebody must pick a team under Signing, and the product in `docs/store.md` must exist in App Store Connect.

### The free part

An app can sell the game with one payment. In the adventure, the free part ends at the door of the Undercroft (`src/core/edition.js`). The app's wrapper puts a small shop on `window.bramShop`; the file says what it must offer. Where there is no shop, as on the web page and in the desktop download, the whole game is open. The payment is remembered on the device, so the game opens without a network.

## Frame rate

The game aims for 60 frames a second and lowers the resolution to get there. Built-in Intel graphics start at a steady 30, because an even 30 looks smoother than a rate that jumps about, and the game tests now and then whether 60 has become possible (`src/gfx/adapt.js`). Press 0 while playing to see the frame rate, the longest frame and the graphics level.
