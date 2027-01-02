// What glints buy: capes for Leo and hats for Toast. Looks only, so that nobody can buy their way down a road, and always at a plain price.
import { clamp } from '../../core/ctx.js';
import { HOME } from './course.js';
import { errandsDone } from './errands.js';

/** errands: not for sale, but a thank-you for so many. dye: what becomes of the red in the cape, as recolorMap in actors/character.js takes it. dot: its colour on the shelf */
export const CAPES = {
  '': { name: 'Leo\u2019s own', text: 'Patched twice. By Maren, both times.', price: 0, dot: '#d8342c' },
  sea: { name: 'Sea cape', text: 'The blue of a long way down.', price: 200, dot: '#2f7fe0', dye: { to: 212 } },
  fern: {
    name: 'Fern cape',
    text: 'Good for hiding. He never does.',
    price: 200,
    dot: '#3fa648',
    dye: { to: 125, sat: 0.8 },
  },
  plum: {
    name: 'Plum cape',
    text: 'Odile says it was on sale.',
    price: 400,
    dot: '#8a4fd0',
    dye: { to: 275, sat: 0.85 },
  },
  night: {
    name: 'Night cape',
    text: 'Woven from a storm that missed.',
    price: 800,
    dot: '#27304f',
    dye: { to: 228, sat: 0.4, light: 0.45 },
  },
  dawn: {
    name: 'Dawn cape',
    text: 'Given to whoever brings Toast home.',
    price: 1500,
    dot: '#f2b42e',
    dye: { to: 42, light: 1.35 },
  },
  rose: {
    name: 'Rose cape',
    text: 'Maren says thank you.',
    errands: 12,
    dot: '#e86aa0',
    dye: { to: 335, sat: 0.8, light: 1.3 },
  },
  moss: {
    name: 'Moss cape',
    text: 'Odile wrote you down as useful.',
    errands: 24,
    dot: '#6f7f3a',
    dye: { to: 72, sat: 0.6, light: 0.8 },
  },
  moon: {
    name: 'Moon cape',
    text: 'They all chipped in. Even Sable.',
    errands: 36,
    dot: '#cfd8ee',
    dye: { to: 220, sat: 0.22, light: 1.9 },
  },
};
/** The shapes are in actors/hats.js. all: not for sale, but for whoever collects everything on that road. */
export const HATS = {
  '': { name: 'Nothing', text: 'Just what he hatched with.', price: 0 },
  flowers: { name: 'Flower ring', text: 'Maren made it. He ate the first one.', price: 300 },
  party: { name: 'Party hat', text: 'Every day is his birthday, more or less.', price: 500 },
  helm: { name: 'Small helmet', text: 'So that he matches.', price: 750 },
  witch: { name: 'Sable\u2019s hat', text: 'Slightly burnt. Sable has stopped asking.', price: 1200 },
  crown: { name: 'Crown', text: 'Nobody had the heart to say no.', price: 2500 },
  sun: { name: 'Sunset hat', text: 'Warm until bedtime.', all: 'sunset' },
  straw: { name: 'Straw hat', text: 'The scarecrow says he can keep it.', all: 'meadow' },
  lamp: { name: 'Vault lamp', text: 'So that he can see what he is setting alight.', all: 'vault' },
  cloud: { name: 'Small storm', text: 'It follows him about. It only rains on Pell.', all: 'storm' },
  shell: { name: 'Eggshell', text: 'His own. He has kept it all this time.', all: 'nest' },
  bobble: { name: 'Bobble hat', text: 'Maren knitted it. Twice, because of the first one.', all: 'pass' },
};
/** The hat that is won on a road */
export const hatOf = road => Object.keys(HATS).find(id => HATS[id].all === road);
export const SHELVES = { cape: CAPES, hat: HATS };
const key = (shelf, id) => `${shelf}:${id}`;

/** Has Toast been brought to his mother? The dawn cape comes with that. */
export const gotHome = s => (s.ends[HOME.id] ?? 0) > 0;
/** Everything there is to collect on a road, in as many runs as it takes: its stars and its three creatures, which are the three medals in growth.js. It brings a hat. */
export const hasAll = (s, road) => ((s.medals[road] ?? 0) & 7) === 7;
/** Glints still to spend */
export const purse = s => Math.max(0, s.glints - s.spent);
export const owns = (s, shelf, id) =>
  (SHELVES[shelf][id].all
    ? hasAll(s, SHELVES[shelf][id].all)
    : SHELVES[shelf][id].errands
      ? errandsDone(s) >= SHELVES[shelf][id].errands
      : !SHELVES[shelf][id].price) ||
  !!s.owned[key(shelf, id)] ||
  (id === 'dawn' && gotHome(s));
/** What is being worn, or the plain one if the record names something unknown or never bought */
export const worn = (s, shelf) => {
  const id = s.worn[shelf];
  return typeof id === 'string' && Object.hasOwn(SHELVES[shelf], id) && owns(s, shelf, id) ? id : '';
};
/** Puts something on, and pays for it first if it is not theirs yet. Returns 'bought', 'worn', or null if there are too few glints. */
export function wear(s, shelf, id) {
  const thing = SHELVES[shelf][id],
    had = owns(s, shelf, id);
  if (!had) {
    if (!(purse(s) >= thing.price)) return null;
    s.spent += thing.price;
    s.owned[key(shelf, id)] = 1;
  }
  s.worn[shelf] = id;
  return had ? 'worn' : 'bought';
}
/** Is there anything they could buy now? */
export const canBuy = s =>
  Object.entries(SHELVES).some(([shelf, all]) =>
    Object.keys(all).some(id => !owns(s, shelf, id) && all[id].price <= purse(s)),
  );

/** Toast grows with every upgrade, and at each of these he is called something new. size is BabyDragon's growth. */
export const STAGES = [
  { at: 0, name: 'Hatchling', size: 0 },
  { at: 3, name: 'Nestling', size: 0.18 },
  { at: 7, name: 'Fledgling', size: 0.38 },
  { at: 12, name: 'Youngling', size: 0.6 },
  { at: 18, name: 'Young Dragon', size: 0.8 },
];
export const steps = ranks => Object.values(ranks).reduce((a, b) => a + b, 0);
/** The stronger Toast is, the faster they go: units a second on top, so that growing never makes the road dull */
export const zeal = ranks => 0.12 * steps(ranks);
export const stageOf = ranks => STAGES.findLast(t => t.at <= steps(ranks));
/** How big he is: a little more with every step, and all of it at the last stage */
export function sizeOf(ranks) {
  const n = steps(ranks),
    a = stageOf(ranks),
    b = STAGES[STAGES.indexOf(a) + 1];
  return b ? a.size + (b.size - a.size) * 0.5 * clamp((n - a.at) / (b.at - a.at)) : a.size;
}
