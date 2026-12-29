# the-last-bellwarden

## Checks

Every pull request runs these checks, and `Ready to merge` passes only if all of them do.

- **Code**: unknown names, missing files and missing exports
- **Assets**: damaged models, props the code asks for that do not exist, and total size
- **Playthrough**: a real browser starts a new game, walks, jumps, saves and continues, visits every entry point in both zones, and fights every battle with every enemy move
- **Story**: plays the main story in order from the first morning to the credits, solving each dungeon puzzle on the way, and travels back and forth to see that memory does not pile up
- **Look**: photographs 15 views at high quality, fails any that are blank, black, washed out or over the drawing budget, and keeps the pictures with the run

To run them yourself: `npm ci`, `npx playwright install chromium`, then `npm run check`. To run one part, add a word from its name: `npm run check:play -- story`. The game itself still needs no build step.
