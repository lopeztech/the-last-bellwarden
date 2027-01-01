// Who comes along. A creature caught often enough is a friend, and one friend may be asked to run beside Leo from the start.
// Each does something else, and some have a price, so it is a choice and not a next step. Only what a friend does is here; the rules in rules.js do it.
import { STRAY_KINDS } from './course.js';

/** reach: units further for glints. push: units a second. close: seconds she stays near after a knock. ward: knocks stopped. angry: seconds of hot breath after a knock.
 * glints: what each counts for. rescue: times he gets away when caught. breaks: a kind of hurdle that does no harm. tricks: seconds on top of each trick. shell: one more, half way. catch: glints for each creature. leap: and for each gap. claws: seconds of glint call after hers. ram: seconds of hot breath at the start */
export const COMPANY = {
  murkling: { text: 'Its hum pulls in glints from a little further away.', reach: 0.7 },
  rimeling: { text: 'Keeps cool: everything goes a little slower.', push: -1.1 },
  cinderkin: { text: 'Loses its temper when you are knocked: four seconds of hot breath.', angry: 4 },
  gildling: { text: 'Every four glints count as five, but after a knock she stays close for longer.', glints: 1.25, close: 3 },
  gloomwisp: { text: 'Brings a smoke puff, so the first knock is stopped.', ward: 1 },
  frostwick: { text: 'Cools her down: after a knock she falls back sooner.', close: -3 },
  stormwick: { text: 'Everything is much faster, and every two glints count as three.', push: 1.8, glints: 1.5 },
  dawnwick: { text: 'Once in a run, when you are caught, gets you away.', rescue: 1 },
  thornback: { text: 'Runs through low hurdles so you need not jump. The glints above them are lost.', breaks: 'low' },
  emberback: { text: 'Every trick lasts three seconds longer.', tricks: 3 },
  mossback: { text: 'Half way, it finds Toast another shell.', shell: 1 },
  thunderquill: { text: 'Rounds them up: every creature you catch brings fifteen glints.', catch: 15 },
  skyling: { text: 'Loves a jump: four glints for every gap you clear.', leap: 4 },
  snowwick: { text: 'When you get out from under her claws, calls every glint for five seconds.', claws: 5 },
  hoarback: { text: 'Begins at a charge: ten seconds of hot breath.', ram: 10 },
}; // prettier-ignore
export const mayCome = (s, id) => STRAY_KINDS.includes(id) && (s.strays[id] ?? 0) >= 5;
/** Who runs along now, or '' */
export const comes = s => (mayCome(s, s.with) ? s.with : '');
/** Asks one along, or sends home the one who is */
export const ask = (s, id) => {
  if (mayCome(s, id)) s.with = s.with === id ? '' : id;
  return comes(s);
};
