// How each kind of field monster comes at Bram. Pure data and rules, so tests can read them.
// reach: how near it gets before it gathers itself. wind: how long it warns, in seconds. rush, rushT: speed and length of its dash.
// rest: how long it is open afterwards. turn: how well it can steer in the dash. leap: it jumps. ring: it circles first, this far out.
// crash: how long it is dazed if it runs into something.
const LUNGE = { reach: 2.9, wind: 0.36, rush: 11.5, rushT: 0.34, rest: 0.85, turn: 2 };
export const WAYS = {
  lunge: LUNGE,
  /** blobs bounce along and pounce: run underneath */
  pounce: { ...LUNGE, reach: 4.8, wind: 0.5, rush: 8, rushT: 0.6, rest: 0.9, turn: 0.4, leap: 8, bounce: 4.6 },
  /** quilled ones charge from far off in a straight line: step aside and they tire, or hit a wall and see stars */
  charge: { ...LUNGE, reach: 9, wind: 0.8, rush: 13.5, rushT: 1.05, rest: 1.7, turn: 0.15, crash: 2.8 },
  /** lanterns and rogues go round to find a gap, then dart in */
  circle: { ...LUNGE, reach: 6.4, wind: 0.45, rush: 12.5, rushT: 0.5, rest: 1, turn: 0.8, ring: 5, ringT: 1.5 },
};
const WHO = [
  [/murkling/, WAYS.pounce],
  [/thornback/, WAYS.charge],
  [/wisp|rogue|mage/, WAYS.circle],
];
export const wayOf = actor => WHO.find(([who]) => who.test(actor))?.[1] ?? WAYS.lunge;

/** Which way to walk to go round someone in direction `to`, `d` away: along the ring, leaning in when too far and out when too near */
export const ringYaw = (to, d, ring, side) =>
  to + side * (Math.PI / 2 - Math.max(-0.9, Math.min(0.9, (d - ring) * 0.45)));
