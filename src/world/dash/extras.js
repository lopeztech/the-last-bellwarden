// The two ways to run that are not a step of the story: the Long Run, which goes from road to road until they are caught, and Today's Road, the same all day and another tomorrow.
import { rng } from '../../core/ctx.js';
import { layOut, ROADS } from './course.js';
import { isOpen } from './growth.js';

/** What may be different about a day. Each is good to have or only livelier: a day is a present, not a chore, and a missed one costs nothing. */
export const TWISTS = {
  rush: { text: 'Everything is faster.', push: 2 },
  feast: { text: 'Every glint counts twice.', glints: 2 },
  rare: { text: 'Only the shy creatures are out.', rare: true },
};
/** Glints for the first time the end of a day's road is reached */
export const PRESENT = 100;

/** The roads this player may run. shut(id): whether it still has to be paid for */
const theirs = (s, shut) => ROADS.filter(r => isOpen(s, r.id) && !shut(r.id));
/** Both are on the map from the second road on */
export const extrasOpen = s => isOpen(s, ROADS[1].id);

/** A day as a whole number, such as 20270131, by the clock of the device */
export const dayOf = (t = new Date()) => t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate();
/** What day `date` brings: {date, road, twist} */
export function today(s, shut, date = dayOf()) {
  const R = rng(date),
    mine = theirs(s, shut),
    road = R.pick(ROADS);
  return { date, road: mine.includes(road) ? road : R.pick(mine), twist: R.pick(Object.keys(TWISTS)) };
}
export const dayCourse = ({ date, road, twist }) =>
  layOut(9, road, { ...TWISTS[twist], seed: date, kind: 'day', date, twist });

/** The road of the `n`th stretch of the `turn`th Long Run. The nest is left out: there is nowhere to run to past it. */
export function stretchRoad(s, shut, turn, n) {
  const mine = theirs(s, shut).filter(r => r !== ROADS.at(-1));
  return mine[(turn + n) % mine.length];
}
/** Each stretch is harder and faster than the one before, up to what a thumb can still follow */
export const stretch = (road, turn, n) =>
  layOut(4 + 3 * n, road, { seed: 7000 + turn * 40 + n, kind: 'long', n, push: Math.min(5, 0.7 * n) });
