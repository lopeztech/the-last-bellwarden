# the-last-bellwarden

## Checks

Every pull request runs three kinds of check, and `Ready to merge` passes only if all of them do.

- **Code**: unknown names, missing files and missing exports
- **Assets**: damaged models, props the code asks for that do not exist, and total size
- **Playthrough**: a real browser starts a new game, walks, jumps, saves and continues, visits every entry point in both zones, and fights every battle with every enemy move

To run them yourself: `npm ci`, `npx playwright install chromium`, then `npm run check`. The game itself still needs no build step.
