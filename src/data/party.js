// OWNER: battle team. Party members, growth, items, chimes, equipment and helpers used by menus, shops and story.
//
// SAVED SHAPES (all plain data)
//   G.state.party[i]     = { id, name, level, xp(total), hp, mp, res(0..100 Resonance), gear:{weapon,armor,charm}, chimes:[uid|null, ...] }
//   G.state.chimes[i]    = { uid, id, ap }          every Chime owned; a member's `chimes` array points at uids
//   G.state.equipment[i] = gearId                   gear in the bag (not worn); duplicates allowed
//   G.state.items        = { itemId: count }
// Icons: every entry has an `icon` key; battle/icons.js exports icon(key) -> inline SVG string for all of them (menus may use it or draw their own).
import { taken } from './vows.js';
import { G, clamp } from '../core/ctx.js';
export { ENCOUNTERS, ENEMIES } from './encounters.js';

export const ELEMENTS = {
  fire: { name: 'Fire', color: '#ff8a3c', icon: 'ember' },
  ice: { name: 'Ice', color: '#8fe3ff', icon: 'frost' },
  bolt: { name: 'Bolt', color: '#ffe45c', icon: 'volt' },
  earth: { name: 'Earth', color: '#d9a066', icon: 'quake' },
  light: { name: 'Light', color: '#fff1b8', icon: 'light' },
  murk: { name: 'Murk', color: '#a36bff', icon: 'murk' },
  blade: { name: 'Blade', color: '#e8eef8', icon: 'blade' },
};

export const HEROES = {
  bram: {
    name: 'Bram',
    actor: 'knight',
    title: 'Bell-warden',
    color: '#5aa9ff',
    icon: 'bram',
    desc: 'Sturdy, kind and usually late. Hits hard and takes blows meant for others.',
    signature: 'bellbreaker',
    base: { hp: 64, mp: 12, str: 12, mag: 6, def: 9, spr: 6, spd: 10 },
    grow: { hp: 13.5, mp: 2.2, str: 2.3, mag: 1.1, def: 1.7, spr: 1.2, spd: 0.35 },
    crit: 0.06,
    start: { gear: { weapon: 'warden_blade', armor: 'quilted_coat', charm: null }, chimes: ['ward'] },
  },
  odile: {
    name: 'Odile',
    actor: 'mage',
    title: 'Court mage',
    color: '#ff7f8e',
    icon: 'odile',
    desc: 'Sharp tongue, sharper spells. Quite sure she is in charge.',
    signature: 'royal_decree',
    base: { hp: 46, mp: 26, str: 6, mag: 13, def: 6, spr: 10, spd: 9.6 },
    grow: { hp: 9.5, mp: 4, str: 1.1, mag: 2.5, def: 1.2, spr: 1.8, spd: 0.35 },
    crit: 0.04,
    start: { gear: { weapon: 'ashwood_staff', armor: 'court_robe', charm: null }, chimes: ['ember', 'mend'] },
  },
  sable: {
    name: 'Sable',
    actor: 'rogue',
    title: 'Grave-robber',
    color: '#f2a65a',
    icon: 'sable',
    desc: 'Quick hands and a guilty conscience. Strikes first, twice, and from behind.',
    signature: 'last_rites',
    base: { hp: 52, mp: 16, str: 10, mag: 9, def: 7, spr: 7, spd: 13 },
    grow: { hp: 11, mp: 2.8, str: 2.0, mag: 1.7, def: 1.35, spr: 1.4, spd: 0.5 },
    crit: 0.16,
    start: { gear: { weapon: 'twin_shivs', armor: 'grave_leathers', charm: null }, chimes: ['leech'] },
  },
};
export const SIGNATURES = {
  bellbreaker: {
    name: 'Bellbreaker',
    hero: 'bram',
    element: 'light',
    desc: 'Leap skyward and bring down a hammer of pure sound. Huge damage and stagger to one foe.',
    icon: 'bellbreaker',
  },
  royal_decree: {
    name: 'Royal Decree',
    hero: 'odile',
    element: 'all',
    desc: 'Three great seals fall by order of the crown: fire, ice and lightning on every foe.',
    icon: 'royal_decree',
  },
  last_rites: {
    name: 'Last Rites',
    hero: 'sable',
    element: 'blade',
    desc: 'Vanish. Cut seven times. Apologise. Returns some of the damage dealt to the party as HP.',
    icon: 'last_rites',
  },
};

/** use: 'both' (menu + battle) | 'battle' | 'key'. target: 'ally' | 'fallen' | 'foes' */
export const ITEMS = {
  potion: {
    name: 'Honeydew Draught',
    desc: 'Restores 60 HP to one ally.',
    price: 25,
    icon: 'potion',
    color: '#ff6b6b',
    use: 'both',
    target: 'ally',
    hp: 60,
  },
  hi_potion: {
    name: 'Royal Draught',
    desc: 'Restores 160 HP to one ally.',
    price: 80,
    icon: 'hi_potion',
    color: '#ff9d3c',
    use: 'both',
    target: 'ally',
    hp: 160,
  },
  ether: {
    name: 'Quiet Water',
    desc: 'Restores 25 MP to one ally.',
    price: 90,
    icon: 'ether',
    color: '#5bb8ff',
    use: 'both',
    target: 'ally',
    mp: 25,
  },
  tonic: {
    name: 'Wakebell Tonic',
    desc: 'Rouses a fallen ally with half their HP.',
    price: 70,
    icon: 'tonic',
    color: '#ffe27a',
    use: 'both',
    target: 'fallen',
    revive: 0.5,
  },
  bomb: {
    name: 'Clapper Bomb',
    desc: 'A loud 45 damage to every foe, and it rattles their stagger.',
    price: 45,
    icon: 'bomb',
    color: '#c98bff',
    use: 'battle',
    target: 'foes',
    damage: 45,
    stagger: 22,
  },
  small_key: {
    name: 'Undercroft Key',
    desc: 'Opens one locked door below.',
    price: 0,
    icon: 'small_key',
    color: '#d7dde8',
    use: 'key',
  },
  boss_key: {
    name: "Warden's Key",
    desc: 'Heavy, cold, and humming one low note.',
    price: 0,
    icon: 'boss_key',
    color: '#ffc857',
    use: 'key',
  },
};

export const RANK_AP = [0, 30, 95]; // AP needed for rank 1, 2, 3
/** kind: attack|heal|buff|drain. Rank 2 unlocks `peal`: the same spell on everyone, for more MP. */
export const CHIMES = {
  ember: {
    name: 'Ember Chime',
    spell: 'Ember',
    peal: 'Emberpeal',
    element: 'fire',
    kind: 'attack',
    target: 'foe',
    color: '#ff7a33',
    icon: 'ember',
    price: 160,
    mp: [4, 7, 11],
    power: [18, 29, 44],
    status: { burn: 0.35 },
    bonus: { mag: 1 },
    desc: 'Fire. May leave a foe burning.',
  },
  frost: {
    name: 'Frost Chime',
    spell: 'Frost',
    peal: 'Frostpeal',
    element: 'ice',
    kind: 'attack',
    target: 'foe',
    color: '#7fdcff',
    icon: 'frost',
    price: 160,
    mp: [4, 7, 11],
    power: [17, 28, 42],
    status: { chill: 0.5 },
    bonus: { spr: 1 },
    desc: 'Ice. May chill a foe, slowing its gauge.',
  },
  volt: {
    name: 'Volt Chime',
    spell: 'Volt',
    peal: 'Voltpeal',
    element: 'bolt',
    kind: 'attack',
    target: 'foe',
    color: '#ffe14d',
    icon: 'volt',
    price: 180,
    mp: [5, 8, 12],
    power: [18, 29, 44],
    stagger: 1.5,
    status: { stun: 0.15 },
    bonus: { spd: 1 },
    desc: 'Lightning. Rattles stagger and may stun.',
  },
  quake: {
    name: 'Quake Chime',
    spell: 'Quake',
    peal: 'Quakepeal',
    element: 'earth',
    kind: 'attack',
    target: 'foe',
    color: '#d49a5a',
    icon: 'quake',
    price: 220,
    mp: [6, 9, 13],
    power: [21, 32, 48],
    stagger: 1.35,
    bonus: { str: 1 },
    desc: 'Earth. Slow and heavy, hard on stagger.',
  },
  mend: {
    name: 'Mend Chime',
    spell: 'Mend',
    peal: 'Mendpeal',
    element: 'light',
    kind: 'heal',
    target: 'ally',
    color: '#7ef0a0',
    icon: 'mend',
    price: 200,
    mp: [4, 7, 11],
    power: [30, 60, 100],
    bonus: { hp: 6 },
    desc: 'Restores HP to an ally.',
  },
  ward: {
    name: 'Ward Chime',
    spell: 'Ward',
    peal: 'Wardpeal',
    element: 'light',
    kind: 'buff',
    target: 'ally',
    color: '#7fb4ff',
    icon: 'ward',
    price: 140,
    mp: [4, 6, 8],
    power: [0, 0, 0],
    buff: { ward: [9, 12, 15] },
    bonus: { def: 1 },
    desc: 'A shell of sound that cuts damage taken by 40%.',
  },
  haste: {
    name: 'Haste Chime',
    spell: 'Haste',
    peal: 'Hastepeal',
    element: 'light',
    kind: 'buff',
    target: 'ally',
    color: '#ff9ecb',
    icon: 'haste',
    price: 260,
    mp: [6, 8, 10],
    power: [0, 0, 0],
    buff: { haste: [10, 13, 16] },
    bonus: { spd: 1 },
    desc: 'Quickens an ally: their gauge fills half again as fast.',
  },
  leech: {
    name: 'Leech Chime',
    spell: 'Leech',
    peal: 'Leechpeal',
    element: 'murk',
    kind: 'drain',
    target: 'foe',
    color: '#b06bff',
    icon: 'leech',
    price: 210,
    mp: [5, 8, 12],
    power: [15, 25, 38],
    drain: 0.6,
    bonus: { mp: 4 },
    desc: 'Murk. Steals HP from a foe for the caster.',
  },
};
/** Two Chimes slotted on the same hero that ring true together unlock an extra spell. */
export const HARMONIES = {
  hearthsong: {
    name: 'Hearthsong',
    of: ['mend', 'ward'],
    mp: 12,
    kind: 'heal',
    target: 'allies',
    element: 'light',
    power: 34,
    buff: { ward: 8 },
    color: '#ffd98a',
    icon: 'hearthsong',
    desc: 'Heals the whole party and wraps them in Ward.',
  },
  slagburst: {
    name: 'Slagburst',
    of: ['ember', 'quake'],
    mp: 13,
    kind: 'attack',
    target: 'foes',
    element: 'fire',
    element2: 'earth',
    power: 34,
    stagger: 1.4,
    status: { burn: 0.7 },
    color: '#ff5a2a',
    icon: 'slagburst',
    desc: 'Molten ground erupts under every foe. Fire and Earth.',
  },
  shatterglass: {
    name: 'Shatterglass',
    of: ['frost', 'volt'],
    mp: 12,
    kind: 'attack',
    target: 'foe',
    element: 'ice',
    element2: 'bolt',
    power: 50,
    stagger: 2.6,
    status: { stun: 0.4 },
    color: '#bff3ff',
    icon: 'shatterglass',
    desc: 'Freeze, then break. Devastates stagger. Ice and Bolt.',
  },
  scaldveil: {
    name: 'Scaldveil',
    of: ['ember', 'frost'],
    mp: 11,
    kind: 'attack',
    target: 'foes',
    element: 'fire',
    element2: 'ice',
    power: 28,
    status: { chill: 0.8 },
    color: '#ffd0c0',
    icon: 'scaldveil',
    desc: 'A wall of scalding steam rolls over every foe. Fire and Ice.',
  },
  quickarc: {
    name: 'Quickarc',
    of: ['volt', 'haste'],
    mp: 13,
    kind: 'attack',
    target: 'random',
    hits: 4,
    element: 'bolt',
    power: 19,
    stagger: 1.4,
    buff: { haste: 6 },
    color: '#fff07a',
    icon: 'quickarc',
    desc: 'Four bolts leap between foes, and the caster keeps the spark.',
  },
  second_wind: {
    name: 'Second Wind',
    of: ['mend', 'haste'],
    mp: 14,
    kind: 'heal',
    target: 'allies',
    element: 'light',
    power: 26,
    buff: { haste: 7 },
    color: '#c8ff9e',
    icon: 'second_wind',
    desc: 'Heals the party and quickens them.',
  },
  kindred_tithe: {
    name: 'Kindred Tithe',
    of: ['leech', 'mend'],
    mp: 12,
    kind: 'drain',
    target: 'foe',
    drainTo: 'party',
    drain: 0.8,
    element: 'murk',
    power: 40,
    color: '#d58bff',
    icon: 'kindred_tithe',
    desc: 'Steals life from one foe and shares it with everyone.',
  },
  gravequake: {
    name: 'Gravecall',
    of: ['leech', 'quake'],
    mp: 13,
    kind: 'attack',
    target: 'foes',
    element: 'earth',
    element2: 'murk',
    power: 32,
    stagger: 1.7,
    status: { chill: 0.5 },
    color: '#a07a5a',
    icon: 'gravequake',
    desc: 'Old hands reach up and pull. Earth and Murk.',
  },
  rimeguard: {
    name: 'Rimeguard',
    of: ['frost', 'ward'],
    mp: 10,
    kind: 'buff',
    target: 'allies',
    element: 'ice',
    buff: { ward: 11 },
    color: '#a8d8ff',
    icon: 'rimeguard',
    desc: 'Ice plates shield the whole party.',
  },
};

/** slot: weapon | armor | charm. who: heroes that can wear it (absent = anyone) */
export const GEAR = {
  warden_blade: {
    name: "Warden's Blade",
    slot: 'weapon',
    who: ['bram'],
    stats: { str: 3 },
    price: 0,
    icon: 'sword',
    desc: 'Standard issue. Mostly used for toasting bread.',
  },
  oathkeeper: {
    name: 'Hearthsteel',
    slot: 'weapon',
    who: ['bram'],
    stats: { str: 7, def: 1 },
    price: 240,
    icon: 'sword',
    desc: 'Forged in the village oven. Still smells of loaves.',
  },
  tollblade: {
    name: 'Tollblade',
    slot: 'weapon',
    who: ['bram'],
    stats: { str: 12, spr: 2, crit: 0.05 },
    price: 620,
    icon: 'sword',
    desc: 'Hums on the backswing. Rings on the hit.',
  },
  ashwood_staff: {
    name: 'Ashwood Staff',
    slot: 'weapon',
    who: ['odile'],
    stats: { mag: 3 },
    price: 0,
    icon: 'staff',
    desc: 'Court-issued, court-boring.',
  },
  stormglass_staff: {
    name: 'Stormglass Staff',
    slot: 'weapon',
    who: ['odile'],
    stats: { mag: 7, mp: 6 },
    price: 260,
    icon: 'staff',
    desc: 'Weather, bottled. Do not shake.',
  },
  choir_staff: {
    name: 'Choir Staff',
    slot: 'weapon',
    who: ['odile'],
    stats: { mag: 12, spr: 3, mp: 10 },
    price: 640,
    icon: 'staff',
    desc: 'Forty voices in the grain, all of them agreeing with her.',
  },
  twin_shivs: {
    name: 'Twin Shivs',
    slot: 'weapon',
    who: ['sable'],
    stats: { str: 3 },
    price: 0,
    icon: 'dagger',
    desc: 'Found in a crypt. Finders keepers.',
  },
  moonpicks: {
    name: 'Moonpicks',
    slot: 'weapon',
    who: ['sable'],
    stats: { str: 7, spd: 1 },
    price: 250,
    icon: 'dagger',
    desc: 'Open locks, coffins, arguments.',
  },
  widowthorns: {
    name: 'Widowthorns',
    slot: 'weapon',
    who: ['sable'],
    stats: { str: 11, spd: 2, crit: 0.08 },
    price: 630,
    icon: 'dagger',
    desc: 'Taken from a tomb, with a written apology left behind.',
  },
  quilted_coat: {
    name: 'Quilted Coat',
    slot: 'armor',
    who: ['bram'],
    stats: { def: 2 },
    price: 0,
    icon: 'armor',
    desc: 'Warm. Maren stitched his name in it.',
  },
  court_robe: {
    name: 'Court Robe',
    slot: 'armor',
    who: ['odile'],
    stats: { def: 1, spr: 2 },
    price: 0,
    icon: 'robe',
    desc: 'Dry clean only.',
  },
  grave_leathers: {
    name: 'Grave Leathers',
    slot: 'armor',
    who: ['sable'],
    stats: { def: 2 },
    price: 0,
    icon: 'armor',
    desc: 'Quiet, supple, slightly haunted.',
  },
  brass_mail: {
    name: 'Brass Mail',
    slot: 'armor',
    who: ['bram', 'sable'],
    stats: { def: 5, hp: 14 },
    price: 220,
    icon: 'armor',
    desc: 'Bell-metal rings. Terrible for sneaking.',
  },
  velvet_mantle: {
    name: 'Velvet Mantle',
    slot: 'armor',
    who: ['odile', 'sable'],
    stats: { def: 3, spr: 5, mp: 6 },
    price: 230,
    icon: 'robe',
    desc: 'Regal. Resists spells and gossip.',
  },
  bellplate: {
    name: 'Bellplate',
    slot: 'armor',
    stats: { def: 9, spr: 5, hp: 30 },
    price: 700,
    icon: 'armor',
    desc: 'Every blow it takes comes out as a note.',
  },
  copper_ring: {
    name: 'Copper Ring',
    slot: 'charm',
    stats: { str: 2, mag: 2 },
    price: 120,
    icon: 'ring',
    desc: 'A little of everything. Turns the finger green.',
  },
  swift_bell: {
    name: 'Swift Bell',
    slot: 'charm',
    stats: { spd: 2 },
    price: 210,
    icon: 'bell',
    desc: 'An ankle bell that always rings a step early.',
  },
  heart_locket: {
    name: 'Heart Locket',
    slot: 'charm',
    stats: { hp: 30 },
    price: 180,
    icon: 'locket',
    desc: 'Empty, but it feels heavy.',
  },
  tuning_fork: {
    name: 'Tuning Fork',
    slot: 'charm',
    stats: { mag: 3, res: 0.25 },
    price: 280,
    icon: 'fork',
    desc: 'Resonance builds 25% faster.',
  },
  lucky_tooth: {
    name: 'Lucky Tooth',
    slot: 'charm',
    stats: { crit: 0.1 },
    price: 200,
    icon: 'tooth',
    desc: "Sable won't say whose. Critical hits come more often.",
  },
  watch_lantern: {
    name: 'Watch Lantern',
    slot: 'charm',
    stats: { hp: 24, spr: 5 },
    price: 0,
    icon: 'locket',
    desc: 'The good one. The other one knows.',
  },
  marshal_spurs: {
    name: 'Marshal\u2019s Spurs',
    slot: 'charm',
    stats: { spd: 3, str: 3 },
    price: 0,
    icon: 'ring',
    desc: 'He never had a horse. Nobody liked to ask.',
  },
  choir_cope: {
    name: 'Choir Cope',
    slot: 'armor',
    stats: { def: 7, spr: 11, mp: 16 },
    price: 0,
    icon: 'robe',
    desc: 'Warm, heavy, and very slightly in tune.',
  },
  first_bell: {
    name: 'First Bell',
    slot: 'charm',
    stats: { str: 6, mag: 6, spd: 2, res: 0.25 },
    price: 0,
    icon: 'bell',
    desc: 'Small enough for a pocket. It was the first one anybody rang.',
  },
  snail_shell: {
    name: 'Spare Shell',
    slot: 'charm',
    stats: { def: 5, hp: 40 },
    price: 0,
    icon: 'locket',
    desc: 'The General has outgrown it. He would like it back one day.',
  },
  wild_bell: {
    name: 'Wild Bell',
    slot: 'charm',
    stats: { res: 0.5, crit: 0.08 },
    price: 0,
    icon: 'bell',
    desc: 'Twelve voices hum along when it rings.',
  },
};
export const STAT_NAMES = {
  hp: 'HP',
  mp: 'MP',
  str: 'Might',
  mag: 'Magic',
  def: 'Guard',
  spr: 'Spirit',
  spd: 'Speed',
  crit: 'Critical',
  res: 'Resonance',
};

// ---- experience
export const MAX_LEVEL = 20;
const XP = [0, 0];
for (let l = 2, step = 22; l <= MAX_LEVEL + 1; l++) {
  XP[l] = Math.round(XP[l - 1] + step);
  step = step * 1.32 + 16;
}
/** total xp needed to BE this level */
export const xpFor = level => XP[clamp(level, 1, MAX_LEVEL + 1)];
/** {into, need, frac} progress through the current level */
export function xpProgress(m) {
  if (m.level >= MAX_LEVEL) return { into: 0, need: 0, frac: 1 };
  const a = xpFor(m.level),
    b = xpFor(m.level + 1);
  return { into: m.xp - a, need: b - a, frac: clamp((m.xp - a) / (b - a)) };
}

// ---- stats
export const chimeRank = c => (c.ap >= RANK_AP[2] ? 3 : c.ap >= RANK_AP[1] ? 2 : 1);
export const chimeSlots = m => (m.level >= 5 ? 3 : 2);
export const chimeByUid = uid => (uid ? (G.state.chimes.find(c => c.uid === uid) ?? null) : null);
/** The Chimes a member has ready: [{uid,id,ap,rank,def}] */
export const memberChimes = m =>
  m.chimes
    .slice(0, chimeSlots(m))
    .map(chimeByUid)
    .filter(Boolean)
    .map(c => ({ ...c, rank: chimeRank(c), def: CHIMES[c.id] }));
/** Harmony ids unlocked by a list of chime ids */
export const harmoniesFor = ids => Object.keys(HARMONIES).filter(h => HARMONIES[h].of.every(x => ids.includes(x)));
export const memberHarmonies = m => harmoniesFor(memberChimes(m).map(c => c.id));
/** Final numbers for a member (gear and chimes included): {hpMax, mpMax, hp, mp, str, mag, def, spr, spd, crit, res, slots, level}. `over` previews gear: memberStats(m,{gear:{weapon:'tollblade'}}) */
export function memberStats(m, over = {}) {
  const h = HEROES[m.id],
    L = m.level - 1,
    s = { crit: h.crit, res: 1 };
  for (const k of ['hp', 'mp', 'str', 'mag', 'def', 'spr', 'spd']) s[k] = h.base[k] + h.grow[k] * L;
  const add = o => {
    for (const k in o) s[k] = (s[k] ?? 0) + o[k];
  };
  for (const g of Object.values({ ...m.gear, ...over.gear })) if (g && GEAR[g]) add(GEAR[g].stats);
  for (const c of m.chimes.slice(0, chimeSlots(m)).map(chimeByUid)) if (c) add(CHIMES[c.id].bonus);
  for (const v of taken(m)) add(v.stats);
  const r = { level: m.level, slots: chimeSlots(m), crit: s.crit, res: s.res };
  for (const k of ['str', 'mag', 'def', 'spr', 'spd']) r[k] = Math.round(s[k]);
  r.hpMax = Math.round(s.hp);
  r.mpMax = Math.round(s.mp);
  r.hp = Math.min(m.hp, r.hpMax);
  r.mp = Math.min(m.mp, r.mpMax);
  return r;
}
export const member = id => G.state.party.find(m => m.id === id) ?? null;

// ---- joining, healing, giving
export function joinParty(id) {
  if (member(id) || !HEROES[id]) return member(id);
  const h = HEROES[id],
    P = G.state.party;
  const level = P.length ? Math.max(1, Math.round(P.reduce((a, m) => a + m.level, 0) / P.length)) : 1;
  const m = {
    id,
    name: h.name,
    level,
    xp: Math.max(xpFor(level), P.length && P[0].level === level ? P[0].xp : 0),
    hp: 1,
    mp: 1,
    res: 0,
    gear: { ...h.start.gear },
    chimes: [null, null, null],
  };
  P.push(m);
  h.start.chimes.forEach((c, i) => {
    m.chimes[i] = giveChime(c, { silent: true }).uid;
  });
  const s = memberStats(m);
  m.hp = s.hpMax;
  m.mp = s.mpMax;
  G.bus.emit('party', { id, joined: true });
  return m;
}
export function healAll() {
  for (const m of G.state.party) {
    const s = memberStats(m);
    m.hp = s.hpMax;
    m.mp = s.mpMax;
  }
  G.bus.emit('party', { healed: true });
}
/** Adds a new Chime to the bag and returns it. Goes straight into an empty slot when autoSlot is true. */
export function giveChime(id, { silent = false, autoSlot = false } = {}) {
  const S = G.state;
  S.chimeSeq = (S.chimeSeq ?? S.chimes.reduce((a, c) => Math.max(a, c.uid), 0)) + 1;
  const c = { uid: S.chimeSeq, id, ap: 0 };
  S.chimes.push(c);
  if (autoSlot)
    for (const m of S.party) {
      const i = m.chimes.slice(0, chimeSlots(m)).indexOf(null);
      if (i >= 0) {
        equipChime(m, i, c.uid);
        break;
      }
    }
  if (!silent) G.bus.emit('chime', { id, uid: c.uid });
  return c;
}
export function giveGear(id, { silent = false } = {}) {
  if (!GEAR[id]) return;
  G.state.equipment.push(id);
  if (!silent) G.bus.emit('gear', { id });
}

// ---- equipping (menus)
export const canWear = (m, gearId) => !GEAR[gearId].who || GEAR[gearId].who.includes(m.id);
const refit = m => {
  const s = memberStats(m);
  m.hp = Math.min(m.hp, s.hpMax);
  m.mp = Math.min(m.mp, s.mpMax);
  G.bus.emit('party', { id: m.id });
};
/** Put on gear from the bag (or null to take the slot off). The old piece goes back to the bag. */
export function equipGear(m, slot, gearId) {
  const bag = G.state.equipment;
  if (gearId) {
    const i = bag.indexOf(gearId);
    if (i < 0 || !canWear(m, gearId) || GEAR[gearId].slot !== slot) return false;
    bag.splice(i, 1);
  }
  if (m.gear[slot]) bag.push(m.gear[slot]);
  m.gear[slot] = gearId ?? null;
  refit(m);
  return true;
}
/** Which member wears this Chime, or null */
export const chimeOwner = uid => G.state.party.find(m => m.chimes.includes(uid)) ?? null;
/** Slot a Chime (uid) or clear the slot (null). A Chime worn by someone else is swapped with this slot's. */
export function equipChime(m, slot, uid) {
  if (slot >= chimeSlots(m)) return false;
  const o = uid ? chimeOwner(uid) : null,
    old = m.chimes[slot] ?? null;
  if (o) o.chimes[o.chimes.indexOf(uid)] = o === m || old ? old : null;
  m.chimes[slot] = uid ?? null;
  refit(m);
  if (o && o !== m) refit(o);
  return true;
}
/** Use an item from the field menu. Returns true when it did something. */
export function useItem(id, m) {
  const it = ITEMS[id],
    s = memberStats(m);
  if (!it || it.use !== 'both' || !(G.state.items[id] > 0)) return false;
  if (it.revive) {
    if (m.hp > 0) return false;
    m.hp = Math.round(s.hpMax * it.revive);
  } else {
    if (m.hp <= 0) return false;
    if (it.hp) {
      if (m.hp >= s.hpMax) return false;
      m.hp = Math.min(s.hpMax, m.hp + it.hp);
    }
    if (it.mp) {
      if (m.mp >= s.mpMax) return false;
      m.mp = Math.min(s.mpMax, m.mp + it.mp);
    }
  }
  G.state.items[id]--;
  G.bus.emit('item', { id, n: -1 });
  G.bus.emit('party', { id: m.id });
  return true;
}
/** Adds xp to one member; returns [] or a list of {level, before, after} per level gained. Levelling restores the HP/MP gained. */
export function gainXp(m, n) {
  const ups = [];
  m.xp += n;
  while (m.level < MAX_LEVEL && m.xp >= xpFor(m.level + 1)) {
    const before = memberStats(m);
    m.level++;
    const after = memberStats(m);
    if (m.hp > 0) m.hp = Math.min(after.hpMax, m.hp + after.hpMax - before.hpMax);
    m.mp = Math.min(after.mpMax, m.mp + after.mpMax - before.mpMax);
    ups.push({ level: m.level, before, after });
  }
  return ups;
}
/** Adds AP to every slotted Chime of a member; returns [{id, rank}] that ranked up. */
export function gainAp(m, n) {
  const r = [];
  for (const c of m.chimes.slice(0, chimeSlots(m)).map(chimeByUid))
    if (c) {
      const a = chimeRank(c);
      c.ap = Math.min(RANK_AP[2], c.ap + n);
      if (chimeRank(c) > a) r.push({ id: c.id, rank: chimeRank(c) });
    }
  return r;
}
