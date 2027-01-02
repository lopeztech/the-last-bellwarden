# Council scores

Six judges score the game out of 10 with the rubric in [council.md](council.md). Newest first.

| Commit | Play | Role-playing | Look and sound | Software engineering | Speed and cost | Release and business |
|---|---|---|---|---|---|---|
| `d8847e4` | 6.5 | 8 | 7 | 8 | 8 | |
| `bc345ec` | 6.5 | 7 | 6 | 7 | 6 | 6.5 |
| `469ff2a` | 7 | 7 | 7 | 7.5 | 8 | 5 |
| `f88523f` | 6.5 | 6.5 | 6.5 | 7.5 | 7 | 5 |
| `4cf7367` | 5.5 | 5 | 6.5 | 6.5 | 6.5 | 4.5 |
| `9ff1fd7` | 7 | 7 | 7 | 7.5 | 7.5 | 6 |
| `2baa329` | 6 | 6.5 | 7 | 6 | 6.5 | 5 |
| `0c22d83` | 5 | 5 | 6 | 5 | 6 | 3 |

## `e42f59e`, version 0.37.1, sixth look: PASS

One judge, from film. The arm is gone before the camera reaches it. For the next version: on the dragon's roads, the last part of a marked lane still hurts after her claws have gone.

## `5c2e851`, version 0.37.1, fifth look: STOP

One judge. Both faults from the fourth look are fixed. One more on the Nest: when Leo dodged the fist and stepped straight back, the camera ran through the arm, which covered the whole screen for 3 frames.

## `5878bc7`, version 0.37.1, fourth look: STOP

One judge. Both faults from the third look are fixed. Two more turned up when Leo was made to fail, and both are on the Nest:

1. When the fist hits him he runs through it, and the arm hides him for about 0.4 seconds while the camera passes through it.
2. After a knock the Warden's body and flame can cover Leo.

## `5887435`, version 0.37.1, third look: STOP

Two judges. All four faults from the second look are fixed: the Warden's fist comes down on the Nest, its finish is smooth, her head stays off Leo while he slides, and the embers are round. Play 8, Look and sound 8, Software engineering 7, Speed and cost 8. Blocking:

1. The Warden's arm hides Leo when he dodges to the other free lane. The bot never dodges that way, so no film showed it.
2. "She is right behind you!" shows while she flies away ahead of him.

## `d8847e4`, version 0.37.1, second look: STOP

Three judges looked at the fixes and the basics, so the release was not scored again. Fire no longer hides Leo, her claws hold him, every swipe counts, and the camera turns gently at the start. Blocking:

1. On the Nest nobody is seen chasing him for the first 29 seconds.
2. The camera jolts by 2.9 degrees in one frame at the Nest's finish.
3. Her head can hide Leo while he slides, when she snaps at his heels.
4. The Nest's floating embers are hard squares.

## `bc345ec`, version 0.37.1, judged before its merge: STOP

The first round judged from filmed runs and the numbers of every frame, and the first that can stop a build. Five of the six judges said STOP. The lower marks come partly from looking harder, so they do not show that the game got worse since 0.30.0. Fixed since 0.37.0: Leo's shadow no longer jumps back and forth, slides no longer jolt the camera, and the dragon snatches Leo where she used to fly at the edge of the screen.

Blocking:

1. Fire effects cover Leo and the road: a black and orange slab across the whole screen during the snatch, soot during the volley and Toast's hot breath.
2. Her claws do not hold him. They hang open above Toast and he floats below.
3. "Swipe to wriggle free" ignores swipes up and down.
4. The camera whips round at the start and at the finish, where Leo is off the screen for about 8 frames.
5. She is gone for up to 17 seconds at a time in the filmed runs, and for the end of both.

What else holds each score down most:

- **Play**: the snatch comes with almost no warning, wriggling does not free him sooner, he can be set down in front of a full-width board.
- **Story, growth and collecting**: it reads as an attack and not as a mother after her baby, a line on the results card contradicts a run in which she caught him, creatures not yet met look alike.
- **Look and sound**: messages cover her body, effects pile up late in a run, the music's treble is lifted and may be harsh on a phone.
- **Software engineering**: the smoothness check watched only the camera's tilt and stopped at the finish, no check asks for her over a whole run, long functions.
- **Speed and cost**: far shadows redrawn in one lump about once a second, late frames hidden by an average, resolution can still drop in the middle of a run, heat never measured.
- **Release and business**: a merge goes public with no step between, going back to an older version is slow and could drop newer progress, a stranger has nowhere to report a fault, the offer names three of the four paid roads.

Not checked, and waiting for a person: smoothness and heat on the iPhone, sound, feel, and whether being carried is fun.

## `469ff2a`, version 0.30.0

The same rules again. Since the round before: the Long Run and Today's Road, sounds and songs for the later roads, checked save values, gaps that move, a richer nest, and a release of half the size. What holds each score down most:

- **Play**: difficulty barely climbs and growth outruns it, each road has few ideas of its own, 5 to 6 quiet seconds at each creature stretch, the Long Run stops getting harder, no goals beyond the roads, the chase never asks for a move.
- **Story, growth and collecting**: upgrades and creatures run out after about 24 wins, Today's Road is hidden in the map and builds up to nothing, lines from skipped finishes turn up out of order, the ending changes nothing, upgrades are an order and not a choice.
- **Look and sound**: no footsteps, dust or haptics, close chase and finish muddled upright, the run's text ignores the text size setting and screen readers, nest and meadow plainer than the characters, results shown all at once.
- **Software engineering**: the run stands on the adventure's player, a new road touches many tables and a sixth would break the ending, no type checks, leaving a run loses what was earned, Today's Road can change during the day.
- **Speed and cost**: clips and code the run never uses, drawing measured sideways and not at the busiest moments, nothing measured on a real phone, creatures built during the run, more than a third of the checks' time spent on the shelved adventure.
- **Release and business**: no iPhone project or real shop, the offer says one payment opens every road but two of the three must still be earned, no way to buy early, no store material, support address or privacy page.

Not checked, and waiting for a person: how the swipes and jumps feel, sound, camera comfort, and frame rate and heat on the iPhone. Shares of runs finished come from a simulated player, not people.

## `f88523f`, version 0.28.0

The same rules as the round before, so the two compare. Since then: five roads and an ending, stages of growth, an album, a wardrobe, lessons that wait, one move per swipe, and a release that packs the run alone. What holds each score down most:

- **Play**: difficulty starts again on each road, upgrades remove the danger, nothing to master after the last road, gaps and creature stretches never move, a short sideways flick counts as a jump.
- **Story, growth and collecting**: no reason to come back tomorrow, key story lines sit in finishes the main path skips, about 15 clean runs to the ending, a best friend gives only glints, the cast have no faces.
- **Look and sound**: the vault, the storm and the nest play the meadow's birdsong because `audio/ambience.js` does not know their presets, one song for every road, the nest looks least finished, the title crops Leo, little for screen readers.
- **Software engineering**: values inside the run's record are not checked and the backup does not help there, the run still stands on the adventure's player and files with no check on imports, a new road touches many tables, no type checks.
- **Speed and cost**: about half the download is adventure art the run never shows, all of it loads before the title, no upright or size limits near today's numbers.
- **Release and business**: no iPhone project and no real shop behind the offer, a missing shop opens everything, paid roads not marked as paid until they are reached, thin content for US$4.99, no support address.

Not checked, and waiting for a person: how the swipes and jumps feel, sound, camera comfort, and frame rate and heat on the iPhone. Shares of runs finished come from a simulated player, not people.

## `4cf7367`, version 0.23.0, the first round on the Sky Run

The rules changed before this round: the Sky Run is the product, because Josh chose to release it first. The rounds below judged the adventure, so these scores do not compare with them. The second column is now story, growth and collecting. What holds each score down most:

- **Play**: one long swipe counts as several (`src/ui/swipes.js` fires again every 26 points), lessons that do not wait for the player, no climb in difficulty after run 1, one road, little to beat once a run is finished, no pause when the phone is interrupted.
- **Story, growth and collecting**: growth is complete after about 12 finished runs, all twelve strays are met in four runs and shown in no album, nine story beats with no ending, the cast never introduced, nothing that changes from day to day.
- **Look and sound**: borrowed music that ignores the chase, hazards the colour of the road, the mother and followers covering the view, faint words over the scene, text size and screen readers not served in the run, a title composed for a sideways phone.
- **Software engineering**: one road fixed in constants, the run built on the adventure's player and started by it, a run that could lock up if its ending fails, a record with no backup that an older version would overwrite, the packed check never opening the run, no type checks.
- **Speed and cost**: the title waits for both games (about 6 MB gzipped, of which the run needs about 2), sounds made for places the run never visits, leaving a run reloads the page, no upright drawing limit, every check run for every change.
- **Release and business**: nothing to sell in the run, no iPhone project, the release check never opens the run, two games in the package, no support address or privacy page, packages kept for only 90 days.

Not checked, and waiting for a person: how the jump and swipes feel, sound, camera comfort, and frame rate and heat on the iPhone.

## `9ff1fd7`, version 0.12.0

After the split into a free and a paid part, the night watch, rewards for strays, talk cameras, battle tests played by a robot and the code laid out by Prettier. What holds each score down most:

- **Play**: the bell was no threat, gold was too easy, hazards showed late, field foes all behave alike, sword, roll and pound never taught, no help with jumps.
- **Role-playing**: ordinary fights could not hurt anyone, twelve strays share three bodies and barely grow, heroes offer no choice of growth, thin side quests.
- **Look and sound**: some speakers seen from behind, a crowded battle view on phones, repeated faces, a place's name drawn over talks, one battle song.
- **Software engineering**: faults in scenes only reached the console, a fight that broke could cost items, saves barely checked, very long functions, no type checks.
- **Speed and cost**: frame counter only on a keyboard, arenas not measured on Light, everything loaded before the title, all checks run for changes to text.
- **Release and business**: no iPhone or desktop project, start-up waits for a store that may not answer, no tagged releases, no support or privacy page.

## `2baa329`, version 0.8.1

After the Tolling Road, the iPhone layout, the strays and the packed game. The target changed from a MacBook Air to an iPhone 17 Pro between the two rounds, so the speed scores do not compare exactly. What holds each score down most:

- **Play**: phone controls never taught, a held thumb losing its direction in the chase, gold too easy, no turning the view while gliding, one chase course, field foes that all behave alike.
- **Role-playing**: almost nothing to do after the ending, strays that bring no reward and share three bodies, growth that runs past the content, thin side quests.
- **Look and sound**: heroes and posts hiding whoever is speaking, small text, menus cut off without a sign, no larger text, calm settings that did not reach the camera.
- **Software engineering**: very long lines, a battle error that could lock the game or count as a win, one shared global, zones and heroes named in scattered places, few tests of battle rules.
- **Speed and cost**: never measured on a phone, no frame cap or battery setting, all sound kept in memory, menus drawn at full cost, everything loaded before the title.
- **Release and business**: no app or store project, no free part or payment, fault log nobody could read, no permanent tagged releases, no privacy text, developer links in the release.

## `0c22d83`, the first scores

What held each score down most:

- **Play**: no chase run, one jumping course, little danger outside battle, controls never taught, foes that stuck on corners.
- **Role-playing**: no creature catching, a feather quest that could not be finished, no fights worth having after the story, best weapons sold after the last boss.
- **Look and sound**: broken layout on upright phones, no way to calm shaking and flashes, "null" printed on the Chimes page.
- **Software engineering**: very dense code, damaged saves lost for good, errors swallowed by the game loop, few tests of rules alone.
- **Speed and cost**: everything loads before the title, 131 requests, unused art shipped, no bundle.
- **Release and business**: no releases, no version, no rollback, no way to know when the game breaks, no groundwork for paid content.
