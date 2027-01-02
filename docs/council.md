# The council

Six judges score the game out of 10. Josh asked for this on 1 January 2027. The work aims for a 10 from every judge.

## The judges

The product is the **Sky Run**, a one-thumb running game for an iPhone held upright, with growth between runs. On 1 January 2027 Josh chose to release it first. The older **adventure**, held sideways, is set aside and may follow as an update. Judges score the Sky Run and everything a player of it meets: the title, the opening, the cards, the menus. The adventure counts only where it touches that player, or costs the release something, such as download size or code to maintain.

1. **Play**: one-thumb control, fairness, the chase, pace, variety between runs, how the difficulty climbs, the wish for one more, and whether a new player knows what to do in the first minute.
2. **Story, growth and collecting**: the hook, the characters, the story told between runs, what grows and what the player chooses, catching strays, reasons to come back tomorrow.
3. **Look and sound**: characters, the road, light, effects, interface, readability on a phone held upright, accessibility, music and effects.
4. **Software engineering**: structure, clarity, coupling, error handling, tests, how safely the next feature can be added, and how cleanly the run stands apart from the adventure.
5. **Speed and cost**: frame time and heat on an iPhone 17 Pro, download size, time from tap to running, memory, cost to host and to run the checks.
6. **Release and business**: how close the run is to the App Store, deployment, rollback, security, privacy, licenses, measurement, what there is to sell, and how ready it is to earn its first dollar fairly.

These rules changed on 1 January 2027, after the third round. Scores from before then judged the adventure and do not compare directly.

## What the numbers mean

- 10: could sit beside the best commercial games of its kind, or the best-run small studio's code. No known fault that matters.
- 8 to 9: ready to sell. Faults are small and listed.
- 6 to 7: good, with gaps a player or a new engineer would notice.
- 4 to 5: works, with a serious gap.
- 1 to 3: broken or missing.

## Rules

- Score what is there now, not what is planned. Every fault names a file, a picture or a step that shows it.
- A judge who cannot check something says so and does not guess. No agent can feel a jump, hear music or time a real graphics card, so those wait for a person and are listed apart from the score.
- Judges do not see each other's scores, nor the builder's opinion of the work. Nobody asks a judge to raise a score.
- Each verdict gives: the score, what is good, the faults in order of weight with the fix for each, and what a 10 would take.
- Scores are recorded in `docs/council-scores.md`, the low ones too.

## Every build is judged before it goes public

Josh's rule since 2 January 2027. A merge to `main` uploads the game by itself, so the council judges before the merge. This covers every change to what a player gets (anything packed into `dist/` or `dist-app/`). Changes to only documents, checks or tools do not need it.

1. The author opens the pull request, waits for `Ready to merge`, and asks the council's thread ("Zelda, FFVII, Mario-inspired game") for a verdict. The request gives the pull request, the exact commit, what changed for the player, and where to see it.
2. The council films the build (below), looks at every sheet, and judges what changed and **all the basics**. A big change to play, looks or what is sold gets all six judges and a score. A smaller one gets as many judges as it needs to catch what a player would notice. Usage is not a reason to look at less.
3. The verdict is **PASS** or **STOP**, for that commit only. Any later commit that changes the game needs a new verdict.
4. STOP means it does not merge. Each blocking fault names the picture, second or file that shows it, and the fix. After the fixes the council films it again, and checks those faults, whatever else changed, and the basics.
5. The verdict and its commit go into the pull request's description, by the author.

**What stops a build:** any fault a player would notice without looking for it, old or new, and any complaint of Josh's that a build says it answers but does not. If the council cannot tell whether something is right, it says so and never passes it as fine.

### The basics, every time

| Basic | What must be true | Where to look |
|---|---|---|
| Smooth | The camera never jolts, from the tap to two seconds after the finish, and through a slide, a knock and a carry. Nothing trembles back and forth. Nothing is made ready in the middle of a run. | The numbers from `npm run film`, and a close look at 1 frame apart at Leo, his shadow and her |
| Leo in sight | Leo and the next obstacle are never hidden by smoke, flashes, text or the dragon | Every sheet |
| The dragon | She does things to Leo, in the middle of the picture, all through the run, never more than about 10 seconds apart. Her claws and his body meet where they should. | The sheets, and the list of her moves |
| Clear choices | Each choice can be told apart by its picture alone. What a message asks for is what works. | The cards, and the rules behind each message |
| First minute | Someone who has never played knows what to do, with the sound off | `npm run film -- sunset new`, and a first run |
| Sound | Music and effects are in the packed game, for every road, and not shrill by their notes | `dist/`, and the songs |
| Words and buttons | Readable on an upright phone, nothing cut off or under the clock or the home bar | The cards and `check-results/` |
| Progress | An old save still opens, and nothing earned is lost | The checks |
| Older faults | Every blocking fault from earlier verdicts stays fixed | `docs/council-scores.md` |

### Filming

- `npm run film -- <road>` plays a whole run at 60 steps a second and writes a sheet of pictures and a list: camera jolts, frames with Leo off the screen, things made ready too late, her moves and the longest time without one. Add `new` for a new player. `npm run film -- sunset 16 6 32` looks closely from second 16, every 6th frame, 32 pictures.
- Film at least two roads, one of them as a new player, and look closely at whatever changed.
- During a run on 0.37.1 the turn of the camera changed by less than 0.3 degrees from frame to frame, and the slide that Josh felt as a stutter in 0.37.0 measured 1.4. Anything above 0.5 needs a look.
- The bot plays well. Add `clumsy` to film someone who stops playing now and then and never breaks free, and look at a knock, a fall and a missed swipe.
- The bot always takes the same way out. Add `other` to take the safe lane it never takes, and `hit` to run into the attacks that mark a lane. On the Nest an arm hid Leo only in those two cases. Look at what happens right after a dodge too: stepping straight back into the lane put the camera inside that arm.
- The list counts a move when the rules make one. Look at the sheet to see that a player can see it: on the Nest the Warden once struck from behind the camera, where nobody saw him.
- These numbers cannot show how long an iPhone takes to draw a frame. Only playing it there can, so every verdict lists that as not checked.

Rounds four to six missed a stutter and a dragon who kept to the edge of the screen, because the judges read code and looked at still pictures. That is why the film comes first.
