// What a player keeps between Sky Runs. It has a key of its own, so the adventure's save is never touched.
import { UPGRADES } from './rules.js';
import { FINISH, ROADS, STRAY_KINDS, roadOf } from './course.js';
import { steps, hasAll } from './wardrobe.js';
import { ERRANDS, THANKS, tally } from './errands.js';
import { comes } from './company.js';
/** Reaching the end of a road this often opens the next */
export const TO_OPEN = 1;
const KEY = 'bellfall.dash.v1',
  BACKUP = 'bellfall.dash.v1.back',
  DAMAGED = 'bellfall.dash.v1.damaged'; // one this version could not read, kept as it was
const fresh = () => ({
  v: 1,
  runs: 0,
  finished: 0,
  best: 0,
  glints: 0,
  growth: 0,
  strays: {},
  ranks: {},
  learned: {},
  road: ROADS[0].id,
  tries: {},
  ends: {},
  spent: 0, // of the glints
  owned: {},
  worn: {},
  long: {}, // the Long Run: {tries, best}
  day: {}, // the last of Today's Roads that was run: {date, tries, done}
  medals: {}, // for each road which of MEDALS are won, as a sum of their bits
  stamps: 0, // how many of Today's Roads were finished
  jobs: {}, // how far each errand has come
  with: '', // the friend who runs along
  all: 0, // every road opened for someone trying the game out
});
const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o);

/** How many more times the road before must be finished for this one to open */
export const wanting = (s, id) => {
  const i = ROADS.indexOf(roadOf(id));
  return i ? Math.max(0, TO_OPEN - (s.ends[ROADS[i - 1].id] ?? 0)) : 0;
};
/** A payment opens every road at once. s.paid is set by whoever asks the shop, and never believed from a stored record. */
export const isOpen = (s, id) => !!s.all || !!s.paid || !wanting(s, id);
/** Caught this often, a stray is a friend, and then a close one. Each step brings glints. */
export const FRIENDS = [
  { at: 1, name: 'Met', glints: 10 },
  { at: 5, name: 'Friend', glints: 50 },
  { at: 15, name: 'Best friend', glints: 150 },
];
/** How many of those steps a stray has come, 0 to 3 */
export const friendship = (s, id) => FRIENDS.filter(f => (s.strays[id] ?? 0) >= f.at).length;
/** What the next step of Toast's growth takes. A good run is worth about one and a half. */
export const cost = s => [1, 1.5, 2.2][steps(s.ranks) < 6 ? 0 : steps(s.ranks) < 12 ? 1 : 2];

/** Keeps only what the game knows, as whole numbers that make sense, so that one bad value cannot stop it from starting */
function clean(s) {
  const whole = (o, known, most = 1e6) => {
    const out = {};
    for (const k of known) {
      const n = Number.isFinite(o[k]) ? Math.min(most, Math.floor(o[k])) : 0;
      if (n > 0) out[k] = n;
    }
    return out;
  };
  const roads = ROADS.map(r => r.id),
    ranks = {};
  for (const k in UPGRADES) Object.assign(ranks, whole(s.ranks, [k], UPGRADES[k].most));
  s.ranks = ranks;
  s.tries = whole(s.tries, roads);
  s.ends = whole(s.ends, roads);
  s.strays = whole(s.strays, STRAY_KINDS);
  s.long = whole(s.long, ['tries', 'best'], 1e9);
  s.day = whole(s.day, ['date', 'road', 'tries', 'done'], 1e9);
  s.medals = whole(s.medals, roads, 7);
  s.jobs = Object.assign({}, ...ERRANDS.map(e => whole(s.jobs, [e.id], e.need)));
  s.with = comes(s);
  for (const k of ['runs', 'finished', 'glints', 'spent', 'stamps']) s[k] = Math.min(1e9, Math.floor(s[k]));
  s.best = Math.min(1, s.best);
  s.growth = Math.min(5, s.growth);
  s.learned = Object.fromEntries(Object.entries(s.learned).filter(([, v]) => v === true));
}
/** Text of a record to a record. Anything unreadable in it is as good as new. */
export function parse(text, paid = false) {
  const out = { ...fresh(), ...(paid && { paid: Boolean(paid) }) };
  let s;
  try {
    s = JSON.parse(text);
  } catch {
    return out;
  }
  if (!plain(s) || s.v !== 1) return out;
  for (const k in fresh())
    if (typeof out[k] === 'string') continue;
    else if (typeof out[k] === 'number' ? Number.isFinite(s[k]) && s[k] >= 0 : plain(s[k])) out[k] = s[k];
  if (ROADS.some(r => r.id === s.road)) out.road = s.road;
  if (typeof s.with === 'string') out.with = s.with;
  // records from before there was a second road
  if (!plain(s.ends)) {
    out.tries = { [ROADS[0].id]: out.runs };
    out.ends = { [ROADS[0].id]: out.finished };
  }
  clean(out);
  if (!isOpen(out, out.road)) out.road = ROADS[0].id;
  return out;
}
const read = k => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k, text) => {
  try {
    localStorage.setItem(k, text);
    return true;
  } catch {
    return false;
  }
};
/** 'fine', 'broken', or 'newer': kept by a later version of the game, so not this one's to write over */
const judge = text => {
  try {
    const v = JSON.parse(text)?.v;
    return v === 1 ? 'fine' : v > 1 ? 'newer' : 'broken';
  } catch {
    return 'broken';
  }
};
/** The record, or the one before it if that cannot be read */
export function load(paid) {
  const text = read(KEY);
  if (text && judge(text) === 'fine') return parse(text, paid);
  if (text && !read(DAMAGED)) write(DAMAGED, text);
  const back = read(BACKUP);
  return parse(back && judge(back) === 'fine' ? back : null, paid);
}
/** Roads, creatures, upgrades and whole fields that only a later version knows. They are put back at every save, so that going back a version loses nothing. */
function unknown(text, s) {
  const was = JSON.parse(text),
    known = { ...fresh(), paid: 0 },
    roads = ROADS.map(r => r.id),
    parts = {
      tries: roads,
      ends: roads,
      medals: roads,
      strays: STRAY_KINDS,
      ranks: Object.keys(UPGRADES),
      jobs: ERRANDS.map(e => e.id),
    },
    rest = (o, has) => Object.fromEntries(Object.entries(o).filter(([k]) => !has(k))),
    out = rest(was, k => Object.hasOwn(known, k));
  for (const k in parts) if (plain(was[k])) out[k] = { ...rest(was[k], id => parts[k].includes(id)), ...s[k] };
  return out;
}
/** Returns whether it was really stored. The record before becomes the backup. */
export function keep(s) {
  const old = read(KEY),
    is = old && judge(old);
  if (is === 'newer') return false;
  const from = is === 'fine' ? old : read(BACKUP),
    later = from && judge(from) === 'fine' ? unknown(from, s) : {},
    text = JSON.stringify({ ...s, ...later, paid: undefined });
  if (is === 'fine' && old !== text) write(BACKUP, old);
  return write(KEY, text);
}
/** Three for each road, and glints for each. bit: how it is kept. */
export const MEDALS = [
  { bit: 1, name: 'No knocks', won: run => !run.knocks && !run.saves },
  { bit: 2, name: 'All three creatures', won: run => run.caught.length >= 3 },
  { bit: 4, name: '8 glints in 10', won: run => run.share >= 0.8 },
];
/** How well a road was run: a star for reaching the end, one for the glints, and one for no knocks */
const STARS = [{ bit: 0, name: 'Reach the end', won: () => true }, MEDALS[2], MEDALS[0]];
export const starsOf = run => STARS.map(t => ({ name: t.name, won: run.state === 'done' && t.won(run) }));
/** The most stars he has had on a road, each kept once it is won */
export const bestStars = (s, id) => (s.ends[id] ? STARS.filter(t => !t.bit || (s.medals[id] ?? 0) & t.bit).length : 0);
export const MEDAL = 50;
export const medalsOf = (s, id) => MEDALS.filter(m => (s.medals[id] ?? 0) & m.bit);
/** So many of Today's Roads fill a page of stamps, on any days at all, and a full page brings a larger present */
export const PAGE = { stamps: 7, glints: 300 };
/** Folds a finished or lost run into the record. Returns who came closer, whether it was the furthest yet, the road it opened, glints given as a present, and whether everything on the road has now been collected.
 * present: what the first finish of a day brings. has(road): whether that road is theirs to run */
export function settle(s, run, present = 0, has = id => isOpen(s, id)) {
  const closer = {},
    far = Math.min(1, run.d / FINISH),
    { road, kind, date } = run.course,
    further = kind === 'long' ? Math.floor(run.total) > (s.long.best ?? 0) : !kind && far > s.best,
    next = kind ? null : ROADS[ROADS.indexOf(road) + 1],
    shut = next && !isOpen(s, next.id);
  s.runs++;
  let given = 0,
    medals = [],
    page = false,
    full = false;
  if (kind === 'long') {
    s.long = { tries: (s.long.tries ?? 0) + 1, best: Math.max(s.long.best ?? 0, Math.floor(run.total)) };
  } else if (kind === 'day') {
    const was = s.day.date === date ? s.day : {};
    if (run.state === 'done' && !was.done) {
      given = present;
      page = ++s.stamps % PAGE.stamps === 0;
      if (page) given += PAGE.glints;
    }
    s.day = { ...was, date, tries: (was.tries ?? 0) + 1, done: run.state === 'done' || was.done ? 1 : 0 };
  } else {
    s.tries[road.id] = (s.tries[road.id] ?? 0) + 1;
    if (run.state === 'done') {
      s.finished++;
      s.ends[road.id] = (s.ends[road.id] ?? 0) + 1;
      medals = MEDALS.filter(m => !((s.medals[road.id] ?? 0) & m.bit) && m.won(run));
      const had = hasAll(s, road.id);
      for (const m of medals) s.medals[road.id] = (s.medals[road.id] ?? 0) | m.bit;
      given = medals.length * MEDAL;
      full = !had && hasAll(s, road.id);
    }
    s.best = Math.max(s.best, far);
  }
  const errands = tally(s, run, has);
  s.glints += given + THANKS * errands.length;
  s.glints += run.worth;
  for (const id of run.caught) {
    const was = friendship(s, id);
    s.strays[id] = (s.strays[id] ?? 0) + 1;
    const step = FRIENDS[friendship(s, id) - 1];
    if (friendship(s, id) === was) continue;
    closer[id] = step;
    s.glints += step.glints;
  }
  s.growth += run.growth;
  return { closer, further, opened: shut && isOpen(s, next.id) ? next : null, given, medals, full, page, errands };
}
/** The upgrades on offer now, or none if he has not grown enough */
export function offers(s) {
  if (s.growth < cost(s)) return [];
  const open = Object.keys(UPGRADES).filter(k => (s.ranks[k] ?? 0) < UPGRADES[k].most);
  return open.map((_, i) => open[(i + s.runs) % open.length]).slice(0, 3);
}
export function choose(s, k) {
  if (!offers(s).includes(k)) return false;
  const left = s.growth - cost(s);
  s.ranks[k] = (s.ranks[k] ?? 0) + 1;
  s.growth = Math.min(0.9 * cost(s), left); // one step a run, and the next one never far
  return true;
}
