// What a player keeps between Bell Runs. It has a key of its own, so the adventure's save is never touched.
import { UPGRADES } from './rules.js';
import { FINISH } from './course.js';
const KEY = 'bellfall.dash.v1';
const fresh = () => ({ v: 1, runs: 0, finished: 0, best: 0, glints: 0, growth: 0, strays: {}, ranks: {}, learned: {} });
const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o);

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
  for (const k in out) if (typeof out[k] === 'number' ? Number.isFinite(s[k]) && s[k] >= 0 : plain(s[k])) out[k] = s[k];
  for (const k in out.ranks) if (!UPGRADES[k]) delete out.ranks[k];
  return out;
}
export const load = () => {
  try {
    return parse(localStorage.getItem(KEY));
  } catch {
    return fresh();
  }
};
export const keep = s => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage may be blocked: the run still counts until the page closes */
  }
};
/** Folds a finished or lost run into the record. Returns which strays are new and whether it was the furthest yet. */
export function settle(s, run) {
  const firsts = run.caught.filter(id => !s.strays[id]),
    far = Math.min(1, run.d / FINISH),
    further = far > s.best;
  s.runs++;
  if (run.state === 'done') s.finished++;
  s.best = Math.max(s.best, far);
  s.glints += run.glints;
  for (const id of run.caught) s.strays[id] = (s.strays[id] ?? 0) + 1;
  s.growth += run.growth;
  return { firsts, further };
}
/** The upgrades on offer now, or none if he has not grown enough */
export function offers(s) {
  if (s.growth < 1) return [];
  const open = Object.keys(UPGRADES).filter(k => (s.ranks[k] ?? 0) < UPGRADES[k].most);
  return open.map((_, i) => open[(i + s.runs) % open.length]).slice(0, 3);
}
export function choose(s, k) {
  if (!offers(s).includes(k)) return false;
  s.ranks[k] = (s.ranks[k] ?? 0) + 1;
  s.growth = Math.min(0.9, s.growth - 1);
  return true;
}
