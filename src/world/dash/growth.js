// What a player keeps between Sky Runs. It has a key of its own, so the adventure's save is never touched.
import { UPGRADES } from './rules.js';
import { FINISH, ROADS, STRAY_KINDS, roadOf } from './course.js';
import { steps } from './wardrobe.js';
/** Reaching the end of a road this often opens the next */
export const TO_OPEN = 3;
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
  all: 0, // every road opened for someone trying the game out
});
const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o);

/** How many more times the road before must be finished for this one to open */
export const wanting = (s, id) => {
  const i = ROADS.indexOf(roadOf(id));
  return i ? Math.max(0, TO_OPEN - (s.ends[ROADS[i - 1].id] ?? 0)) : 0;
};
export const isOpen = (s, id) => !!s.all || !wanting(s, id);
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
  s.day = whole(s.day, ['date', 'tries', 'done'], 1e9);
  for (const k of ['runs', 'finished', 'glints', 'spent']) s[k] = Math.min(1e9, Math.floor(s[k]));
  s.best = Math.min(1, s.best);
  s.growth = Math.min(5, s.growth);
  s.learned = Object.fromEntries(Object.entries(s.learned).filter(([, v]) => v === true));
}
/** Text of a record to a record. Anything unreadable in it is as good as new. */
export function parse(text) {
  const out = fresh();
  let s;
  try {
    s = JSON.parse(text);
  } catch {
    return out;
  }
  if (!plain(s) || s.v !== 1) return out;
  for (const k in out)
    if (typeof out[k] === 'string') continue;
    else if (typeof out[k] === 'number' ? Number.isFinite(s[k]) && s[k] >= 0 : plain(s[k])) out[k] = s[k];
  if (ROADS.some(r => r.id === s.road)) out.road = s.road;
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
export function load() {
  const text = read(KEY);
  if (text && judge(text) === 'fine') return parse(text);
  if (text && !read(DAMAGED)) write(DAMAGED, text);
  const back = read(BACKUP);
  return parse(back && judge(back) === 'fine' ? back : null);
}
/** Returns whether it was really stored. The record before becomes the backup. */
export function keep(s) {
  const old = read(KEY),
    text = JSON.stringify(s);
  if (old && judge(old) === 'newer') return false;
  if (old && old !== text && judge(old) === 'fine') write(BACKUP, old);
  return write(KEY, text);
}
/** Folds a finished or lost run into the record. Returns who came closer, whether it was the furthest yet, the road it opened, and glints given as a present.
 * present: what the first finish of a day brings */
export function settle(s, run, present = 0) {
  const closer = {},
    far = Math.min(1, run.d / FINISH),
    { road, kind, date } = run.course,
    further = kind === 'long' ? Math.floor(run.total) > (s.long.best ?? 0) : !kind && far > s.best,
    next = kind ? null : ROADS[ROADS.indexOf(road) + 1],
    shut = next && !isOpen(s, next.id);
  s.runs++;
  let given = 0;
  if (kind === 'long') {
    s.long = { tries: (s.long.tries ?? 0) + 1, best: Math.max(s.long.best ?? 0, Math.floor(run.total)) };
  } else if (kind === 'day') {
    const was = s.day.date === date ? s.day : {};
    if (run.state === 'done' && !was.done) given = present;
    s.day = { date, tries: (was.tries ?? 0) + 1, done: run.state === 'done' || was.done ? 1 : 0 };
  } else {
    s.tries[road.id] = (s.tries[road.id] ?? 0) + 1;
    if (run.state === 'done') {
      s.finished++;
      s.ends[road.id] = (s.ends[road.id] ?? 0) + 1;
    }
    s.best = Math.max(s.best, far);
  }
  s.glints += given;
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
  return { closer, further, opened: shut && isOpen(s, next.id) ? next : null, given };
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
