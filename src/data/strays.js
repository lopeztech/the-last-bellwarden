// Strays: wild creatures that can be befriended. What they are, where they live, and the ones the player keeps.
// Befriending is a test of timing and never of luck, and strays are never sold.
import { G } from '../core/ctx.js';
import { ENEMIES } from './encounters.js';
import { xpFor, MAX_LEVEL } from './party.js';

/** level at which a stray grows up: bigger, and its gift is stronger */
export const GROWN = 8;
/** and this is when it has seen everything: its gift is stronger again */
export const ELDER = 14;
const stage = level => (level >= ELDER ? 2 : level >= GROWN ? 1 : 0);
export const stageName = level => ['young', 'grown', 'elder'][stage(level)];
/** What to look forward to, or '' */
export const nextStage = level => ['grows up at ' + GROWN, 'an elder at ' + ELDER, ''][stage(level)];
/** hero turns before a companion can answer a call */
export const CALL_TURNS = 3;

const strike = (name, element, fx, magic, o = {}) => ({
  name,
  kind: 'strike',
  element,
  fx,
  magic,
  target: 'foe',
  ...o,
});
/** gift: what the stray does when called in a fight. home: where to look, shown before it has been met. */
export const STRAYS = {
  murkling: {
    gift: strike('Murk Splash', 'murk', 'leech', 15),
    home: 'Bounces about the near side of Larkfall Meadow.',
    note: 'Hums when happy. Hums when unhappy. It is the same hum.',
  },
  cinderkin: {
    gift: strike('Spark Shower', 'fire', 'ember', 12, { target: 'foes', status: { burn: 0.5 } }),
    home: 'Keeps warm on the meadow path east of the crossing.',
    note: 'Do not store near hay, scarves or Odile.',
  },
  rimeling: {
    gift: strike('Cold Shoulder', 'ice', 'frost', 15, { status: { chill: 0.8 } }),
    home: 'Cools off by the pond in Larkfall Meadow.',
    note: 'Leaves a small puddle and looks proud of it.',
  },
  gildling: {
    gift: strike('Golden Bounce', 'light', 'volt', 22, { color: 'gold' }),
    home: 'Shy. Comes out beyond the pond once the Grave Marshal is beaten.',
    note: 'Not real gold. It has been told, and did not take it well.',
  },
  gloomwisp: {
    gift: strike('Cold Light', 'murk', 'leech', 13, { drain: 0.5 }),
    home: 'Drifts over the east of the meadow.',
    note: 'Still looking for its owner. You will do.',
  },
  frostwick: {
    gift: { name: 'Hoarfrost Veil', kind: 'ward', fx: 'ward', target: 'allies' },
    home: 'Hangs about where the crystals grow, near the ruins.',
    note: 'Its flame is cold enough to keep milk.',
  },
  stormwick: {
    gift: strike('Fork of Light', 'bolt', 'volt', 14, { target: 'foes' }),
    home: 'Circles the way to the Skystair, once the Grave Marshal is beaten.',
    note: 'Crackles at thunder as if answering a letter.',
  },
  dawnwick: {
    gift: { name: 'First Light', kind: 'heal', fx: 'mend', target: 'allies', magic: 20 },
    home: "Waits near the founders' arch, once the Grave Marshal is beaten.",
    note: 'Burns brightest just before you give up.',
  },
  thornback: {
    gift: strike('Bramble Ram', 'earth', 'quake', 18, { stagger: 1.6 }),
    home: 'Guards the southern meadow from everybody.',
    note: 'All bramble, some manners now.',
  },
  emberback: {
    gift: strike('Bonfire Roll', 'fire', 'ember', 20, { status: { burn: 0.7 } }),
    home: 'Sleeps below the mesa, once the Grave Marshal is beaten.',
    note: 'Snores sparks. Best kept outdoors.',
  },
  mossback: {
    gift: { name: 'Green Hour', kind: 'heal', fx: 'mend', target: 'allies', magic: 13, haste: 8 },
    home: 'Very still, in the grove to the east, once the Grave Marshal is beaten.',
    note: 'Three birds live on it. It has named them.',
  },
  thunderquill: {
    gift: strike('Quill Storm', 'bolt', 'volt', 12, { target: 'foes', stagger: 1.7 }),
    home: 'Paces before the old ruins, once the Grave Marshal is beaten.',
    note: 'Never pat it before rain.',
  },
};
export const STRAY_IDS = Object.keys(STRAYS);
export const strayName = id => ENEMIES[id].name;

/** Can this fighter be befriended in this fight? */
export const canBefriend = (f, enc) =>
  f.side === 'foe' && f.alive && !f.boss && !!STRAYS[f.id] && !enc.tutorial && !enc.boss;
/** How many beats of its song have to be matched. A weary or broken creature has a shorter one. */
export function beats(f) {
  const k = f.hp / f.hpMax;
  return Math.max(1, (k > 0.5 ? 4 : k > 0.25 ? 3 : 2) - (f.broken > 0 ? 1 : 0));
}

// ---- the ones the player keeps. A kept stray is {uid, id, xp, level}; uid names this one, id its kind.
export const kept = id => G.state.strays.find(s => s.id === id) ?? null;
export const companion = () => G.state.strays.find(s => s.uid === G.state.companion) ?? null;
export function walkWith(uid) {
  G.state.companion = uid;
  G.bus.emit('companion', { uid });
}
export const meet = id => {
  const e = (G.state.bestiary[id] ??= { seen: 0, weak: [] });
  e.seen++;
};
export const met = id => (G.state.bestiary[id]?.seen ?? 0) > 0;

/** After a fight the one that walks with the party learns from all of it, and the rest hear about it. Returns what strayXp does for the first. */
export function shareXp(n) {
  const pal = companion();
  for (const s of G.state.strays) if (s !== pal) strayXp(s, Math.round(n / 2));
  return pal ? strayXp(pal, n) : null;
}
/** Experience for a stray. Returns {level, grew} when it went up; grew is the stage it reached, or null. */
export function strayXp(s, n) {
  const before = s.level;
  s.xp += n;
  while (s.level < MAX_LEVEL && s.xp >= xpFor(s.level + 1)) s.level++;
  return s.level > before ? { level: s.level, grew: stage(s.level) > stage(before) ? stageName(s.level) : null } : null;
}
/** A befriended creature comes home. A second of the same kind teaches the first what it knows. */
export function keepStray(id, level) {
  const old = kept(id);
  if (old) return { stray: old, fresh: false, up: strayXp(old, 20 + level * 12) };
  const S = G.state;
  S.straySeq = (S.straySeq ?? 0) + 1;
  const s = { uid: S.straySeq, id, level, xp: xpFor(level) };
  S.strays.push(s);
  if (!S.companion) walkWith(s.uid);
  G.bus.emit('stray', { id, uid: s.uid, total: S.strays.length });
  return { stray: s, fresh: true, up: null };
}
/** A kept stray as a fighter that can lend one blow */
export function strayFighter(s) {
  const d = ENEMIES[s.id],
    g = [1, 1.25, 1.5][stage(s.level)],
    up = v => v * (1 + 0.135 * (s.level - 1)) * g;
  return {
    uid: 'stray' + s.uid,
    side: 'hero',
    id: s.id,
    name: d.name,
    def_: d,
    level: s.level,
    str: up(d.str),
    mag: up(d.mag + 3),
    crit: 0.06,
    res: 0,
    resGain: 0,
    hp: 1,
    hpMax: 1,
    mp: 0,
    mpMax: 0,
    alive: true,
    status: {},
    gauge: 0,
  };
}
const WITH = { fire: 'fire', ice: 'ice', bolt: 'lightning', light: 'light', murk: 'murk', earth: 'earth' };
export const giftText = id => {
  const g = STRAYS[id].gift;
  if (g.kind === 'heal') return `Heals the party${g.haste ? ' and quickens it' : ''}.`;
  if (g.kind === 'ward') return 'Shields the whole party.';
  return `${g.target === 'foes' ? 'Strikes every foe' : 'Strikes one foe'} with ${WITH[g.element]}${g.drain ? ' and heals the caller' : g.status?.burn ? ' and may burn' : g.status?.chill ? ' and may chill' : g.stagger ? ' and shakes its footing' : ''}.`;
};
