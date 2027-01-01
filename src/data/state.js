// Save-game state. Owned by core. Everyone reads and writes G.state; use the helpers so events fire.
import { G } from '../core/ctx.js';

// The keys keep the game's first name so existing saves still load. Never rename them.
const KEY = 'bellfall.save.v1';
const BACKUP = 'bellfall.save.v1.back'; // the last good save before the current one
const EARLIER = 'bellfall.save.v1.earlier'; // the game that "New game" replaced
const DAMAGED = 'bellfall.save.v1.damaged'; // a save this version could not read, kept as it was
const VERSION = 1;

export const newState = () => ({
  v: VERSION,
  party: [],
  bench: [],
  items: { potion: 3, ether: 1 },
  equipment: [],
  chimes: [],
  glints: 0,
  flags: {},
  abilities: { doubleJump: true, pound: true, glide: false },
  quest: 'wake',
  zone: 'overworld',
  spawn: 'village_start',
  playtime: 0,
  opened: {},
  runs: {},
  strays: [],
  companion: null,
  bestiary: {},
  stats: { battles: 0, coins: 0, secrets: 0 },
  settings: { music: 0.7, sfx: 0.8, sens: 1, invertY: false, quality: 'high', battleSpeed: 1 },
});

export const flag = k => !!G.state.flags[k];
export function setFlag(k, v = true) {
  if (G.state.flags[k] === v) return;
  G.state.flags[k] = v;
  G.bus.emit('flag', { k, v });
}
export function addGlints(n, pos) {
  G.state.glints = Math.max(0, G.state.glints + n);
  if (n > 0) G.state.stats.coins += n;
  G.bus.emit('glints', { n, total: G.state.glints, pos });
}
export function addItem(id, n = 1) {
  G.state.items[id] = Math.max(0, (G.state.items[id] ?? 0) + n);
  G.bus.emit('item', { id, n });
}
export function setQuest(q) {
  if (G.state.quest === q) return;
  G.state.quest = q;
  G.bus.emit('quest', q);
}

const plain = o => o !== null && typeof o === 'object' && !Array.isArray(o);

/** Text of a save to a full state, or null. Fields an older save lacks come from a new game. */
export function parse(text) {
  let s;
  try {
    s = JSON.parse(text);
  } catch {
    return null;
  }
  if (!plain(s) || s.v !== VERSION) return null;
  const out = newState();
  for (const [k, v] of Object.entries(s)) {
    if (plain(out[k])) {
      if (plain(v)) out[k] = k === 'items' ? v : { ...out[k], ...v };
    } else if (Array.isArray(out[k])) {
      if (Array.isArray(v)) out[k] = v;
    } else out[k] = v;
  }
  return sound(out);
}
/** Puts right small damage. A party or strays that cannot be read make the whole save unusable, so the one before is used. */
function sound(s) {
  const fine = m => plain(m) && typeof m.id === 'string' && Number.isFinite(m.level);
  if (!s.party.every(fine) || !s.strays.every(fine)) return null;
  const count = v => (Number.isFinite(v) ? Math.max(0, v) : 0);
  s.glints = count(s.glints);
  s.playtime = count(s.playtime);
  for (const k in s.items) s.items[k] = count(s.items[k]);
  for (const m of s.party) for (const k of ['hp', 'mp', 'xp']) m[k] = count(m[k]);
  return s;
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

/** Returns whether the game was really stored. The previous save becomes the backup. */
export function save(silent) {
  if (G.params?.has('dev')) return true; // developer links must never touch a player's game
  if (G.zone?.apart) return true; // nor must places that keep their own record
  const old = read(KEY),
    text = JSON.stringify(G.state);
  if (old && old !== text) {
    if (parse(old)) write(BACKUP, old);
    else keepDamaged(old);
  }
  const ok = write(KEY, text);
  if (ok && !silent) G.bus.emit('saved');
  if (!ok) G.bus.emit('savefailed');
  return ok;
}
function keepDamaged(text) {
  if (!read(DAMAGED)) write(DAMAGED, text);
}

/** The saved game. If it is damaged or missing, the backup is used. Damaged text is kept. */
export function load() {
  const text = read(KEY);
  if (text) {
    const s = parse(text);
    if (s) return s;
    keepDamaged(text);
  }
  const back = read(BACKUP);
  return back ? parse(back) : null;
}
export const hasSave = () => !!load();

/** Called when "New game" is chosen, so the old game can be brought back */
export function keepEarlier() {
  const s = load();
  if (s) write(EARLIER, JSON.stringify(s));
}
export const earlier = () => parse(read(EARLIER));
/** Swaps the current game and the earlier one. Returns the one now current. */
export function bringBackEarlier() {
  const s = earlier(),
    now = load();
  if (!s || !write(KEY, JSON.stringify(s))) return null;
  if (now) write(EARLIER, JSON.stringify(now));
  return s;
}
