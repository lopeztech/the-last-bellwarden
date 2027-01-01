// The night watch: six fights that open once the nest is lit again. Gruff keeps the list at the gate.
// Each one is an echo of something her fire burned off, a good deal stronger than what cast it.
import { flag } from './state.js';

/** level: what a party should be for a fair fight, and what the check in tools/test/battle.test.mjs holds the fight to */
export const WATCHES = [
  {
    id: 'watch_1',
    name: 'The Cellar Hour',
    level: 8,
    prize: { item: 'hi_potion', n: 3, glints: 150 },
    before: ['gruff: Something\u2019s rattling. | Could be the gate. Gate says it isn\u2019t.'],
    after: ['gruff: That\u2019s your first. | Sign here. | That\u2019s a sandwich. Sign *here.*'],
  },
  {
    id: 'watch_2',
    name: 'The Lantern Hour',
    level: 9,
    prize: { gear: 'watch_lantern' },
    before: ['gruff: Lights in the mist. Pretty. | I don\u2019t trust *pretty.*'],
    after: ['gruff: Lantern\u2019s yours. It\u2019s the watch\u2019s good one. | Don\u2019t tell the other one.'],
  },
  {
    id: 'watch_3',
    name: 'The Parade Hour',
    level: 11,
    prize: { gear: 'marshal_spurs' },
    before: ['gruff: Boots. In step. | He\u2019s come down to inspect us.'],
    after: ['gruff: He saluted, at the end. Did you see? | I had my hands full. I *nodded.*'],
  },
  {
    id: 'watch_4',
    name: 'The Thorn Hour',
    level: 13,
    prize: { item: 'ether', n: 4, glints: 400 },
    before: ['gruff: There\u2019s a hedge at the gate. | We\u2019ve not got a hedge.'],
    after: ['gruff: I kept a cutting. It bit me. | I\u2019ve called it Pell.'],
  },
  {
    id: 'watch_5',
    name: 'The Choir Hour',
    level: 15,
    prize: { gear: 'choir_cope' },
    before: ['gruff: Singing. All the wrong words. | It\u2019s got a *tune,* though. I\u2019ll say that.'],
    after: ['gruff: Quiet, now. | \u2026I\u2019ve had it in my head all night.'],
  },
  {
    id: 'watch_6',
    name: 'The Hour He Never Slept',
    level: 17,
    prize: { gear: 'first_bell', glints: 1000 },
    before: [
      'gruff: This one\u2019s not him. He\u2019s asleep. You saw to that. | It\u2019s only the *habit* of him, still walking.',
      'gruff: I\u2019d leave it be. But it looks so tired.',
    ],
    after: [
      'gruff: That\u2019s all six. | Nobody\u2019s stood all six.',
      'gruff: This was on the hook when I got the job. Nobody told me what it was for. | I think it\u2019s for you.',
    ],
  },
];
export const stood = w => flag(w.id);
export const nextWatch = () => WATCHES.find(w => !stood(w)) ?? null;
export const watchesStood = () => WATCHES.filter(stood).length;
