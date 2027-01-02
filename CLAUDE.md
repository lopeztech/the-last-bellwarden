# Leo and the Dragon’s Egg

A browser game with no build step. `README.md` explains the layout and the checks.

The first release is the Sky Run alone. The adventure is set aside, not deleted: keep it working, and reach it only through `src/adventure.js`. Write the names of props and animations in full, or the packer drops them.

## Merging

Josh does not review pull requests. The author, usually Claude, merges its own work when all of this is true:

1. `Ready to merge` passed on the exact commit being merged, and the branch has no conflict with `main`.
2. For a change to anything the player sees, someone has looked at the pictures from the `look` check (run `npm run check:play -- look`, then open `check-results/`) and compared them with the ones from `main`.
3. The change adds or extends a check for what it adds: a new zone, battle, puzzle or story step is not covered until a check plays it.
4. For a change to anything packed for players, the council gave **PASS** on that exact commit. Josh asked for this on 2 January 2027, because a merge uploads the game to the public by itself. `docs/council.md` says how to ask, and lists the basics every build must meet. Film your own build first with `npm run film`. A STOP is fixed, never argued away or merged around.

Never weaken a check, raise a limit or remove a step to make a change pass, unless changing it is the point of the pull request and its description says why.

Ask Josh first only for: deleting or renaming save data, spending money, publishing somewhere new, art or code whose license is unclear, or a change of direction for the game.

What the checks cannot judge, and only a person can: jump feel, camera comfort, sound, difficulty, whether it is fun, and frame rate on a real graphics card. List these in the pull request when they change. They do not hold up the merge.

## Save data

Save keys start with `bellfall.` on purpose. Renaming them would wipe players' progress.
