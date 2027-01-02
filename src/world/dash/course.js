// The Sky Run as data: where the roads go, and what stands on it in each run. No three.js here, so it can be tested in plain Node.
// A road never changes. Hurdles, glints, strays, and which of its gaps are bridged, are laid out afresh for every run, from the number of the run.
import { rng } from '../../core/ctx.js';

export const LANE = 2.3; // from the middle of one lane to the middle of the next
export const HALF = 3.7; // half the width of the road
export const START = 8,
  FINISH = 740,
  LENGTH = 776;
const STEP = 0.5,
  BACK = 40; // the road also runs this far behind the start

/** One road through the sky. turn(d): which way it heads, rise(d): how high it lies. gaps: every place where it may be broken right across; see openings. flights: where there is no road for a long way and Toast carries Leo over. roam: how far its open stretches may move. meetings: where the three open stretches, each with one stray, are in the first run. */
class Road {
  id = '';
  name = '';
  seed = 0;
  quick = 0;
  roam = 40;
  /** @type {string | null} */
  extra = null;
  /** @type {{ a: number, b: number }[]} */
  gaps = [];
  /** @type {{ a: number, b: number }[]} */
  flights = [];
  /** @type {{ a: number, b: number }[]} */
  meetings = [];
  /** Is this where the story ends? */
  home = false;
  constructor(o) {
    Object.assign(this, o);
    this.heading = o.turn;
    const broken = [...this.gaps, ...this.flights].sort((a, b) => a.a - b.a);
    this.pieces = [...broken, { a: LENGTH }].map((g, i) => [i ? broken[i - 1].b : -BACK, g.a]);
    this.line = [];
    let x = 0,
      z = 0;
    for (let d = -BACK; d <= LENGTH + STEP; d += STEP) {
      const a = o.turn(d);
      this.line.push({ x, y: o.rise(d), z, tx: Math.sin(a), tz: Math.cos(a) });
      x += Math.sin(a) * STEP;
      z += Math.cos(a) * STEP;
    }
  }
  /** The place at distance d, `off` units to the runner's right, `up` above the road */
  at(d, off = 0, up = 0) {
    const f = Math.min(this.line.length - 1.001, Math.max(0, (d + BACK) / STEP)),
      i = Math.floor(f),
      k = f - i,
      a = this.line[i],
      b = this.line[i + 1],
      mix = q => a[q] + (b[q] - a[q]) * k,
      tx = mix('tx'),
      tz = mix('tz');
    return { x: mix('x') - tz * off, y: mix('y') + up, z: mix('z') + tx * off };
  }
  gap(d) {
    return this.gaps.find(g => d > g.a && d < g.b);
  }
  solid(d) {
    return d >= -BACK && d <= LENGTH && !this.gap(d) && !this.flights.some(f => d > f.a && d < f.b);
  }
}
/** The roads in the order they open. `extra` is the kind of hurdle that only this road has. */
export const ROADS = [
  new Road({
    id: 'sunset',
    name: 'Sunset Bridge',
    turn: d => 0.34 * Math.sin(d / 62) + 0.16 * Math.sin(d / 23 + 1),
    rise: d => -0.035 * d + 1.6 * Math.sin(d / 41),
    gaps: [
      { a: 110, b: 113.6 },
      { a: 156, b: 159.8 },
      { a: 246, b: 250 },
      { a: 306, b: 310 },
      { a: 394, b: 398 },
      { a: 446, b: 450.2 },
      { a: 516, b: 520.2 },
      { a: 568, b: 572.2 },
      { a: 656, b: 660.4 },
      { a: 726, b: 730.4 },
    ],
    meetings: [
      { a: 146, b: 206 },
      { a: 344, b: 406 },
      { a: 556, b: 620 },
    ],
  }),
  new Road({
    id: 'meadow',
    name: 'Morning Meadow',
    seed: 50000,
    quick: 0.5,
    extra: 'log',
    turn: d => 0.3 * Math.sin(d / 74 + 2.4) + 0.2 * Math.sin(d / 31),
    rise: d => 0.012 * d + 2.3 * Math.sin(d / 33),
    gaps: [
      { a: 134, b: 138 },
      { a: 210, b: 214 },
      { a: 276, b: 280.2 },
      { a: 368, b: 372.2 },
      { a: 436, b: 440.2 },
      { a: 486, b: 490.2 },
      { a: 572, b: 576.2 },
      { a: 640, b: 644.4 },
      { a: 724, b: 728.4 },
    ],
    meetings: [
      { a: 160, b: 222 },
      { a: 356, b: 418 },
      { a: 560, b: 624 },
    ],
  }),
  new Road({
    id: 'vault',
    name: 'The Old Vault',
    seed: 100000,
    quick: 1,
    extra: 'blade',
    turn: d => 0.26 * Math.sin(d / 88 + 0.8) + 0.12 * Math.sin(d / 37),
    rise: d => 1.5 * Math.sin(d / 47 + 1) + 0.9 * Math.sin(d / 21),
    gaps: [
      { a: 122, b: 126 },
      { a: 166, b: 170 },
      { a: 232, b: 236.2 },
      { a: 318, b: 322.2 },
      { a: 400, b: 404.2 },
      { a: 430, b: 434.4 },
      { a: 538, b: 542.4 },
      { a: 574, b: 578.4 },
      { a: 634, b: 638.4 },
      { a: 722, b: 726.4 },
    ],
    meetings: [
      { a: 154, b: 216 },
      { a: 350, b: 412 },
      { a: 562, b: 624 },
    ],
  }),
  new Road({
    id: 'storm',
    name: 'Night Storm',
    seed: 150000,
    quick: 1.5,
    extra: 'strike',
    turn: d => 0.36 * Math.sin(d / 58 + 1.7) + 0.18 * Math.sin(d / 26),
    rise: d => 0.03 * d + 2 * Math.sin(d / 38 + 2),
    gaps: [
      { a: 116, b: 120 },
      { a: 200, b: 204.2 },
      { a: 228, b: 232.4 },
      { a: 304, b: 308.4 },
      { a: 352, b: 356.4 },
      { a: 424, b: 428.6 },
      { a: 492, b: 496.6 },
      { a: 566, b: 570.6 },
      { a: 630, b: 634.6 },
      { a: 720, b: 724.6 },
    ],
    meetings: [
      { a: 150, b: 212 },
      { a: 340, b: 402 },
      { a: 556, b: 618 },
    ],
  }),
  new Road({
    id: 'nest',
    home: true,
    name: 'The Nest',
    seed: 200000,
    quick: 2,
    extra: 'wave',
    turn: d => 0.3 * Math.sin(d / 66 + 3) + 0.2 * Math.sin(d / 29 + 1),
    rise: d => 0.045 * d + 1.8 * Math.sin(d / 36 + 1),
    gaps: [
      { a: 128, b: 132.4 },
      { a: 170, b: 174.4 },
      { a: 240, b: 244.6 },
      { a: 312, b: 316.6 },
      { a: 398, b: 402.6 },
      { a: 432, b: 436.8 },
      { a: 498, b: 502.8 },
      { a: 574, b: 578.8 },
      { a: 640, b: 644.8 },
      { a: 718, b: 722.8 },
    ],
    meetings: [
      { a: 158, b: 220 },
      { a: 348, b: 410 },
      { a: 562, b: 624 },
    ],
  }),
  new Road({
    id: 'pass',
    name: 'The High Pass',
    seed: 250000,
    quick: 2.3,
    extra: 'ball',
    turn: d => 0.32 * Math.sin(d / 70 + 5) + 0.16 * Math.sin(d / 27 + 2),
    rise: d => 0.02 * d + 2.1 * Math.sin(d / 42 + 0.5),
    gaps: [
      { a: 134, b: 138.4 },
      { a: 230, b: 234.6 },
      { a: 326, b: 330.6 },
      { a: 424, b: 428.8 },
      { a: 446, b: 450.8 },
      { a: 539, b: 543.8 },
      { a: 634, b: 638.8 },
      { a: 658, b: 662.8 },
      { a: 722, b: 726.8 },
    ],
    flights: [
      { a: 262, b: 308 },
      { a: 470, b: 516 },
    ],
    roam: 16,
    meetings: [
      { a: 150, b: 212 },
      { a: 346, b: 408 },
      { a: 560, b: 622 },
    ],
  }),
];
/** The road that ends the story: there is nowhere to run to past it */
export const HOME = ROADS.find(r => r.home);
export const roadOf = id => ROADS.find(r => r.id === id) ?? ROADS[0];

/** A log rolls across the road, slowly enough to be seen coming, and is in its own lane just as the runner gets there */
const ROLL = 0.21,
  VERGE = 6.2; // where it waits, and where it comes to rest
/** A blade swings over all three lanes, once in so many units of the run, and is over its own lane just as the runner gets there */
const SWING = 26;
/** A wave of fire runs to meet the runner: for every unit still to go, it has this much more to come */
export const RUSH = 0.9;
/** Lightning marks its lanes when the runner is this near, and not before: it aims at the lane they are in, so nobody can know it ahead */
export const WARN = 19;
/** From the first run but one she reaches down for Toast: over the lane they are in, seen coming for this long in seconds, and all along it for so many units */
export const REACH = { warn: 1.15, len: 13 };
/** Claws and fist strike one spot and are gone at once, so the marked part of the lane is this long. The course keeps REACH.len clear all the same. */
export const STRUCK = 6.5;
/** She dives from behind and skims the road from side to side, low over his head. warn: seconds from her roar to her nose. len: units of the road on which she is over it. rest: seconds until anything else stands there, fewer as runs get harder. away: seconds until she can be back for anything else. */
export const SWOOP = { warn: 1.25, len: 4, rest: 1.05, away: 2.6 };
/** She overtakes, turns round and spits fire at him, one ball after another, each at the lane he is in. comes: seconds from her roar to the first. balls: how many, and how many on the hardest runs. */
export const VOLLEY = { comes: 1.5, balls: [3, 5] };
/** Once in a run she snatches him off the road and carries him over whatever is there. warn: seconds from her cry until she has him. len: units of the road she carries him. rest: seconds after she drops him until anything else stands there. wriggles: how many swipes, whichever way, get him free before she is done. */
export const GRAB = { warn: 1.4, len: 44, rest: 1.15, wriggles: 3 };
/** Between her other moves she catches up and snaps at his heels for so many seconds, which needs no room on the road. quiet: how many seconds she may leave him alone at most, and before the finish */
export const LUNGE = { time: 1.7, quiet: 8, end: 5 };
/** How high Toast lifts Leo at distance d of a flight */
export const lift = (f, d) => 3.4 * Math.sin(Math.PI * Math.min(1, Math.max(0, (d - f.a) / (f.b - f.a)))) ** 0.7;
/** How far right of the middle whatever fills lane i of a row is, with the runner `ahead` units short of it */
export function offOf(r, i, ahead) {
  const own = (i - 1) * LANE;
  if (r.kinds[i] === 'log') return Math.min(VERGE, Math.max(-VERGE, own - r.way * ahead * ROLL));
  if (r.kinds[i] !== 'blade') return own;
  const a = (ahead / SWING) * 2 * Math.PI;
  return i === 1 ? LANE * r.way * Math.sin(a) : own * Math.cos(a);
}

/** How hard the `run`th time on a road is, from 0 to 1. It climbs over some fifteen runs, and each road starts further up than the one before, because whoever gets there has practised. */
export const climb = (run, road = ROADS[0]) => {
  const from = run ? ROADS.indexOf(road) * 0.14 : 0;
  return Math.min(1, from + (1 - from) * Math.max(0, (run - 1) / 14));
};
/** Units a second at distance d. The very first run is gentler. more: see layOut */
export const pace = (
  d,
  run,
  road = ROADS[0],
  { kind, n, push = 0 } = /** @type {{ kind?: string, n?: number, push?: number }} */ ({}),
) => {
  const by = kind === 'long' ? ROADS[0] : road, // the stretches of a Long Run follow on from one another, whatever road they are on
    far = n ? 1 : Math.min(1, Math.max(0, d / FINISH));
  return by.quick + 1.9 * climb(run, by) + push + (run ? 10.6 : 9.6) + (run ? 4.2 : 3) * far;
};

/** What a stray does for the runner once caught */
export const GIFTS = {
  magnet: { name: 'Glint call', text: 'Calls every glint', time: 8 },
  ward: { name: 'Smoke puff', text: 'Stops the next knock' },
  ram: { name: 'Hot breath', text: 'Burns a way through', time: 6 },
};
/** @type {[string, string[]][]} */
const FAMILY = [
  ['magnet', ['murkling', 'cinderkin', 'rimeling', 'gildling', 'skyling']],
  ['ward', ['gloomwisp', 'frostwick', 'stormwick', 'dawnwick', 'snowwick']],
  ['ram', ['thornback', 'emberback', 'mossback', 'thunderquill', 'hoarback']],
];
export const STRAY_KINDS = FAMILY.flatMap(([, ids]) => ids);
/** Who lives by each road, in the order of FAMILY: the one usually met, and the one met every third run */
const WILD = {
  sunset: [['murkling', 'rimeling'], ['gloomwisp', 'dawnwick'], ['thornback', 'mossback']],
  meadow: [['murkling', 'cinderkin'], ['gloomwisp', 'frostwick'], ['mossback', 'thornback']],
  vault: [['rimeling', 'murkling'], ['frostwick', 'gloomwisp'], ['thornback', 'emberback']],
  storm: [['rimeling', 'cinderkin'], ['stormwick', 'dawnwick'], ['thunderquill', 'mossback']],
  nest: [['cinderkin', 'gildling'], ['dawnwick', 'stormwick'], ['emberback', 'thunderquill']],
  pass: [['skyling', 'gildling'], ['snowwick', 'frostwick'], ['hoarback', 'mossback']],
}; // prettier-ignore
/** The roads a stray can be met on */
export const homesOf = id => ROADS.filter(r => WILD[r.id].flat().includes(id));
export const giftOf = id => FAMILY.find(([, ids]) => ids.includes(id))[0];

/** low: jump it. bar: roll under it. wall: go round it. log: jump it, or be elsewhere when it arrives. blade: be elsewhere. strike: see WARN. wave: jump it, and sooner than it looks. */
const row = (d, kinds, lane) => ({ d, kinds, lane });
const all = k => [k, k, k];

/** Rows that belong together, met one after another at the usual beat. Each step is three lanes from left to right, and the lane that is the way past.
 * w: wall, l: low, b: bar, x: what only this road has, -: nothing. rich: a lane that is harder than the way past, and pays for it. */
const FIGURES = [
  { steps: ['-ww 0', 'w-w 1', 'ww- 2', 'w-w 1'] },
  { steps: ['lll 1', 'bbb 1', 'lll 1'] },
  { steps: ['w-w 1', 'wlw 1', 'wbw 1', 'wlw 1'] },
  { steps: ['lw- 2', 'bw- 2', 'lw- 2'], rich: 0 },
];
/** What each road saves for its last third, and what is called out as it begins */
const BIG = {
  sunset: { say: 'The long parade!', steps: ['bbb 1', 'lll 1', 'wbw 1', 'wlw 1', 'bbb 1', 'lll 1'] },
  meadow: { say: 'Stampede of logs!', steps: ['x-- 1', '-x- 2', '--x 1', '-x- 0', 'x-- 1', 'lll 1'] },
  vault: { say: 'The hall of blades!', steps: ['x-- 1', '-x- 0', 'x-- 1', '--x 1', '-x- 2', '--x 1'] },
  storm: { say: 'The storm has found you!', steps: ['!', '!', '!', 'lll 1', '!', '!'] },
  pass: { say: 'Avalanche!', steps: ['xx- 2', '-xx 0', 'x-x 1', 'lll 1', 'xx- 2'] },
  nest: { say: 'The sea is rising!', steps: ['xxx 1', 'w-w 1', 'xxx 1', 'xxx 1', 'bbb 1', 'xxx 1'] },
};
const LAST = 0.62; // how far along a road its big moment may begin
const CLOSE = 10;
/** Where a run has its open stretches, and which gaps are open: none next to a stretch, and up to two more are bridged as well */
function openings(road, seed) {
  const R = rng(611 + road.seed + seed * 131),
    meetings = road.meetings.map(({ a, b }) => {
      const by = seed ? Math.round(R.range(-road.roam, road.roam)) : 0;
      return { a: a + by, b: b + by };
    }),
    free = road.gaps.filter(g => !meetings.some(m => g.b > m.a - CLOSE && g.a < m.b + CLOSE)),
    spare = seed ? [R.pick(free), R.pick(free)].slice(0, Math.max(0, free.length - 4)) : [];
  return { meetings, gaps: free.filter(g => !spare.includes(g)) };
}
const KINDS = { w: 'wall', l: 'low', b: 'bar', '-': null };
/** One step of a figure as a row at distance d */
function step(d, { text, turned, rich }, extra, k, R) {
  if (text.startsWith('@'))
    return {
      ...row(d, [null, null, null], 1),
      mark: 'flame',
      way: R.pick([-1, 1]),
      first: text.includes('a'),
      last: text.includes('z'),
    };
  if (text === '!') return { ...row(d, [null, null, null], 1), mark: k > 0.7 ? 'two' : 'one', way: R.pick([-1, 1]) };
  const [lanes, way] = text.split(' '),
    kinds = [...lanes].map(c => (c === 'x' ? extra : KINDS[c])),
    at = l => (turned ? 2 - l : l),
    lane = at(+way),
    hit = at(lanes.indexOf('x'));
  if (turned) kinds.reverse();
  // a log comes from the far side, as in layOut
  return {
    ...row(d, kinds, lane),
    way: extra === 'blade' || hit === 1 ? (lane === 2 ? -1 : 1) : hit - 1,
    rich: rich === undefined ? undefined : at(rich),
  };
}
/** Her moves in a run, in order: from where she sets out to where she is done with him. v(d): his speed there */
export function movesOf({ rows, grab, lunges }, v) {
  const list = rows.flatMap(r => {
    if (r.first) return { a: r.d - WARN - VOLLEY.comes * v(r.d), b: rows.find(z => z.last && z.d >= r.d).d };
    if (r.mark !== 'swoop' && r.mark !== 'reach') return [];
    return { a: r.d - (r.mark === 'swoop' ? SWOOP : REACH).warn * v(r.d), b: r.d + r.len };
  });
  if (grab) list.push({ a: grab.a - GRAB.warn * v(grab.a), b: grab.b });
  for (const d of lunges) list.push({ a: d, b: d + LUNGE.time * v(d) });
  return list.sort((a, b) => a.a - b.a);
}
/** Gives her something to do wherever she would leave him alone for too long. What stood there makes way: for one ball of fire, or on the road where somebody else is behind him for an arm that reaches down. Where nothing can, she snaps at his heels.
 * taken: the open stretches and flights. clear: see layOut */
function fill(course, road, v, taken, clear) {
  const { rows } = course,
    plain = r => r && !r.mark && !r.soft && !r.keep && r.rich === undefined,
    tried = new Set();
  for (let n = 0; n < 20; n++) {
    const moves = [{ a: 0, b: START }, ...movesOf(course, v), { a: FINISH, b: FINISH }],
      i = moves.findIndex((m, i) => {
        const to = moves[i + 1];
        return to && !tried.has(m.b) && (to.a - m.b) / v(m.b) > (to.a === FINISH ? LUNGE.end : LUNGE.quiet);
      });
    if (i < 0) return;
    const from = moves[i].b,
      end = moves[i + 1].a === FINISH,
      to = end ? FINISH - 12 : moves[i + 1].a - SWOOP.away * v(from),
      // not so late that she is missed before it, and as near the finish as can be
      best = end && (FINISH - from) / v(from) < LUNGE.quiet + 4 ? FINISH : from + (LUNGE.quiet - 1) * v(from),
      fits = rows.filter((r, j) => {
        const s = v(r.d);
        if (!plain(r)) return false;
        if (!road.home)
          return (
            r.d - WARN - VOLLEY.comes * s > from + 0.5 * s &&
            r.d < to &&
            !taken.some(m => r.d > m.a - 4 && r.d < m.b + 0.5)
          );
        const z = r.d + REACH.len;
        return (
          r.d - REACH.warn * s > from + s &&
          z < to &&
          clear(r.d, z) &&
          !(rows[j - 1]?.d > r.d - 4) &&
          rows.every(q => q.d <= r.d || q.d > z + 0.6 * s || plain(q))
        );
      }),
      at = r => r.d - (road.home ? REACH.warn * v(r.d) : WARN + VOLLEY.comes * v(r.d)),
      r = fits.sort((a, b) => Math.abs(at(a) - best) - Math.abs(at(b) - best))[0];
    if (r && (at(r) - from) / v(from) < LUNGE.quiet + 1) {
      const way = rows.indexOf(r) % 2 ? 1 : -1;
      if (road.home) {
        const z = r.d + REACH.len + 0.6 * v(r.d);
        for (let j = rows.length; j--;) if (rows[j].d > r.d && rows[j].d <= z) rows.splice(j, 1);
        Object.assign(r, { kinds: [null, null, null], lane: 1, mark: 'reach', len: STRUCK, way });
      } else Object.assign(r, { kinds: [null, null, null], lane: 1, mark: 'flame', first: true, last: true, way });
      continue;
    }
    const d = end
      ? Math.max(from + v(from), FINISH - 4 * v(from))
      : from + Math.min(LUNGE.quiet - 2, (moves[i + 1].a - from) / v(from) / 2) * v(from);
    course.lunges.push(Math.min(d, from + (LUNGE.quiet - 1) * v(from)));
    tried.add(from);
  }
}
/** Everything that stands on `road` the `run`th time it is run, counted from 0. Each row's `lane` is a way past it, and the glints mark that way.
 * more: for the runs in extras.js. {seed: in place of the number of the run, push: units a second on top, rare: only the strays seldom met, kind, n} */
export function layOut(run, road = ROADS[0], more = {}) {
  const seed = more.seed ?? run,
    R = rng(9001 + road.seed + seed * 77),
    { extra } = road,
    { gaps: GAPS, meetings: MEETINGS } = openings(road, seed),
    shuts = [...GAPS, ...road.flights],
    rows = [],
    glints = [];
  let lane = 1;
  const first = !run && road === ROADS[0];
  if (first) rows.push(row(42, [null, 'wall', null], 2), row(64, all('low'), 2), row(87, all('bar'), 2));
  for (const r of rows) r.keep = true; // what the first run teaches stays where it is
  if (!run && extra)
    rows.push({
      ...row(46, extra === 'wave' ? all(extra) : [null, extra === 'strike' ? null : extra, null], 2),
      way: 1,
      mark: extra === 'strike',
    });
  let d = first ? 124 : run || !extra ? 40 : 70,
    last = '',
    todo = [],
    big = null,
    bigDone = false,
    reaches = run || road !== ROADS[0] ? [R.range(0.06, 0.16), R.range(0.4, 0.54), R.range(0.86, 0.9)] : [];
  const twice = !road.home && !road.flights.length;

  // whoever comes to a new road has met her before, so only the very first run goes easy on them
  const met = run || road !== ROADS[0];
  if (run < 3) reaches.splice(0, reaches.length - Math.max(run, 1));
  /** Is there room for her from a to b? Nothing stands at the end of an open stretch, so she may come soon after one. */
  const clear = (a, b) =>
    !shuts.some(g => b > g.a - 9 && a < g.b + 9) && !MEETINGS.some(m => b > m.a - 9 && a < m.b + 2);
  // not where somebody else is behind them. In the first run there is one, to learn it on, and where there are flights one is enough, before the first of them
  const S = rng(4001 + road.seed + seed * 53),
    swoops = road.home ? [] : !met ? [0.5] : [twice ? S.range(0.3, 0.42) : S.range(0.14, 0.24)],
    // and once she has him, where nobody else carries him
    grabs = twice ? [S.range(0.2, 0.26)] : [];
  let grab = null;
  // soon after the start she gets ahead of him and spits fire, and again near the end if there is room
  const volleys = road.home ? [] : met ? [0.07] : [0.27];
  /** One of her turns is over at b: nothing else of hers begins before she can be back */
  const later = (b, v) => {
    for (const [list, more] of /** @type {[number[], number][]} */ ([
      [swoops, 0],
      [reaches, 0],
      [grabs, GRAB.warn],
      [volleys, VOLLEY.comes + 1],
    ]))
      if (list.length) list[0] = Math.max(list[0], (b + (SWOOP.away + more) * v) / FINISH);
  };
  const hard = climb(run, more.kind === 'long' ? ROADS[0] : road),
    flip = R() < 0.5;
  while (d < FINISH - 24) {
    const shut =
      shuts.find(g => d > g.a - 9 && d < g.b + 9) ?? MEETINGS.find(m => d > m.a && d < m.b && (d = m.b) && false);
    if (shut) {
      d = shut.b + 9.5 + 0.9 * Math.max(0, more.push ?? 0); // the faster he is, the further a jump carries him
      continue;
    }
    if (MEETINGS.some(m => d > m.a - 1 && d < m.b)) {
      d = MEETINGS.find(m => d < m.b).b + 1;
      continue;
    }
    const k = d / FINISH;
    const due = run && !big && k > LAST; // its big moment waits for nothing
    if (!todo.length && !due && k > volleys[0]) {
      const v = pace(d, run, road, more),
        n = Math.round(VOLLEY.balls[0] + (VOLLEY.balls[1] - VOLLEY.balls[0]) * hard),
        b = d + n * 1.25 * v;
      // she may spit across a gap, but not at a creature or at somebody who is being carried
      if (b < FINISH - 30 && ![...MEETINGS, ...road.flights].some(m => b > m.a - 4 && d < m.b + 2)) {
        volleys.shift();
        later(b, v);
        todo = Array.from({ length: n }, (_, i) => ({ text: `@${i ? '' : 'a'}${i === n - 1 ? 'z' : ''}` }));
      }
    }
    // she comes down whole, where the road is clear from her roar until she is out of the way
    // on most roads her claws come first, because they fit in fewer places
    const first = twice && k < 0.6 && reaches.length > 1;
    if (!todo.length && !due && !first && k > swoops[0]) {
      const v = pace(d, run, road, more),
        a = d + (0.35 - 0.2 * hard) * v,
        b = a + SWOOP.len;
      if (b < FINISH - 24 && clear(a, b)) {
        swoops.shift();
        later(b, v);
        rows.push({ ...row(a, [null, null, null], lane), mark: 'swoop', len: SWOOP.len });
        d = b + (SWOOP.rest - 0.3 * hard) * v;
        last = '';
        continue;
      }
    }
    // she can snatch him up before a gap and carry him over it, but he needs road under him before and after
    if (!todo.length && !due && k > grabs[0]) {
      const v = pace(d, run, road, more),
        a = d + 0.5 * v,
        b = a + GRAB.len,
        rest = GRAB.rest * v,
        bad = GAPS.some(g => (a > g.a - 9 && a < g.b + 3) || (b > g.a - rest && b < g.b + 1));
      if (b + rest < FINISH && !bad && !MEETINGS.some(m => b > m.a - rest && a < m.b + 2)) {
        grabs.shift();
        later(b, v);
        grab = { a, b };
        d = b + rest;
        last = '';
        continue;
      }
    }
    // and her claws where there is room for them: clear of a gap, and of an open stretch
    if (!todo.length && !due && k > reaches[0]) {
      const a = d + 0.2 * pace(d, run, road, more),
        b = a + REACH.len;
      if (b < FINISH - 24 && clear(a, b)) {
        reaches.shift();
        later(a, pace(d, run, road, more));
        rows.push({
          ...row(a, [null, null, null], 1),
          mark: 'reach',
          len: STRUCK,
          way: R.pick([-1, 1]),
        });
        d = b + pace(d, run, road, more);
        last = '';
        continue;
      }
    }
    if (!todo.length && due) {
      big = { d, say: BIG[road.id].say };
      todo = BIG[road.id].steps.map(text => ({ text, turned: flip }));
    } else if (!todo.length && run && k > 0.12 && !(road.flights.length && k > reaches[0]) && R() < 0.12 + 0.2 * hard) {
      const f = R.pick(FIGURES),
        turned = R() < 0.5;
      todo = f.steps.map(text => ({ text, turned, rich: f.rich }));
    }
    if (todo.length) {
      const r = { ...step(d, todo.shift(), extra, k, R), keep: !!big && !bigDone }; // its big moment stays whole
      if (big && !todo.length) bigDone = true;
      lane = r.lane;
      rows.push(r);
      last = '';
      d += pace(d, run, road, more) * (1.3 - 0.3 * k - 0.2 * hard) * R.range(0.97, 1.05);
      continue;
    }
    const choice =
      k < 0.3 - 0.2 * hard ? ['split', 'split', 'low', 'bar'] : ['split', 'low', 'bar', 'door', 'door', 'mixed'];
    if (extra) choice.push(extra, extra, extra, ...(road.flights.length ? [extra, extra, extra] : []));
    let what = R.pick(choice),
      way,
      mark = '';
    if (what === last) what = 'split';
    last = what;
    const kinds = [null, null, null],
      to = Math.min(2, Math.max(0, lane + R.pick([-1, 1]) * (lane === 1 || R() > 0.4 ? 1 : -1)));
    if (what === 'split') {
      lane = to;
      kinds.fill('wall');
      kinds[lane] = null;
      if (k < 0.2) kinds[(lane + 1) % 3] = null;
    } else if (what === 'door') {
      lane = to;
      kinds.fill('wall');
      kinds[lane] = R.pick(['low', 'bar']);
    } else if (what === 'mixed') {
      kinds[0] = R.pick(['low', 'bar', 'wall']);
      kinds[1] = R.pick(['low', 'bar']);
      kinds[2] = R.pick(['low', 'bar', 'wall']);
      if (kinds[lane] === 'wall') lane = 1;
    } else if (what === 'wave') kinds.fill(what);
    else if (what === 'strike') {
      mark = k > 0.35 ? 'two' : 'one';
      way = R.pick([-1, 1]);
    } else if (what === 'blade') {
      const hit = R.pick([0, 1, 2].filter(l => l !== to));
      lane = to;
      way = R.pick([-1, 1]);
      kinds[hit] = what;
      // later on the lane beside it is not free either
      if (hit !== 1 && k > 0.3) kinds[lane === 1 ? 2 - hit : 1] = 'low';
    } else if (what === 'ball') {
      // straight at him down one lane, and later down two
      lane = to;
      const rest = [0, 1, 2].filter(l => l !== to);
      kinds[R.pick(rest)] = what;
      if (k > 0.3) for (const l of rest) kinds[l] = what;
    } else if (what === extra) {
      // It crosses the road in plain sight and never through a wall: to an outer lane it comes from the far side,
      // and only when it stops in the middle may there be a wall beyond it.
      const hit = R.pick([0, 1, 2].filter(l => l !== to));
      lane = to;
      way = hit === 1 ? (lane === 2 ? -1 : 1) : hit - 1;
      kinds[hit] = extra;
      if (hit === 1 && k > 0.3) kinds[2 - lane] = 'wall';
    } else kinds.fill(what);
    rows.push({ ...row(d, kinds, lane), way, mark });
    d += pace(d, run, road, more) * ((run ? 1.3 : 1.55) - 0.3 * k - 0.2 * hard) * R.range(0.95, 1.15);
  }
  // a creature has something to hop over as well, low and never in every lane
  if (run)
    for (const [i, m] of MEETINGS.entries())
      for (const at of [20.5, 35.5]) {
        const kinds = all('low'),
          way = R.int(0, 2);
        kinds[way] = null;
        if (at < 30 || i === 0) kinds[(way + 1) % 3] = null;
        rows.push({ ...row(m.a + at, kinds, way), soft: true });
      }
  rows.sort((a, b) => a.d - b.d);
  const lunges = [];
  fill({ rows, grab, lunges }, road, d => pace(d, run, road, more), [...MEETINGS, ...road.flights], clear);
  // glints: a short line along the way past each row, lifted where the way is a jump
  const line = (mid, l, lift, low, bonus) => {
    for (let i = -2; i <= 2; i++)
      glints.push({ d: mid + i * 1.5, off: (l - 1) * LANE, h: low ? 0.55 : 0.9 + lift * (1 - (i * i) / 5), bonus });
  };
  for (const r of rows) {
    if (r.rich >= 0) line(r.d, r.rich, r.kinds[r.rich] === 'low' ? 1.25 : 0, r.kinds[r.rich] === 'bar', true);
    if (r.last) line(r.d + 7, rows.find(q => q.d > r.d && !q.mark)?.lane ?? 1, 0, false, true);
    // for whoever got out from under her claws, and already on the way past what comes next
    if (r.mark === 'reach') line(r.d + r.len + 5, rows.find(q => q.d > r.d && !q.mark)?.lane ?? 1, 0, false, true);
    if (r.mark === 'swoop') for (const at of [-5, 3]) line(r.d + at, r.lane, 0, true);
    if (!r.mark && !r.soft)
      line(r.d, r.lane, ['low', 'wave'].includes(r.kinds[r.lane]) ? 1.25 : 0, r.kinds[r.lane] === 'bar');
  }
  for (const g of GAPS) {
    if (g.a > grab?.a && g.a < grab?.b) continue;
    // over a gap they already lead to the way past whatever comes next
    const near = rows.find(r => r.d > g.a && !r.mark) ?? rows.filter(r => r.d < g.a).at(-1);
    line((g.a + g.b) / 2, near?.lane ?? 1, 1.25);
  }
  // in the air they wander from lane to lane
  for (const f of grab ? [grab] : road.flights)
    for (let i = 0, l = 1; i < 5; i++) {
      const mid = f.a + 7 + i * 8;
      line(mid, l, 0);
      for (const g of glints.slice(-5)) g.h = lift(f, g.d) + 0.9;
      l = l === 1 ? R.pick([0, 2]) : 1;
    }
  for (const m of MEETINGS) for (let i = 0; i < 3; i++) line(m.a + 13 + i * 15, i % 2 ? 0 : 2, 0);
  glints.sort((a, b) => a.d - b.d);
  const strays = MEETINGS.map((m, i) => {
    const ids = WILD[road.id][(i + run) % 3];
    return {
      id: ids[more.rare || run % 3 === 2 ? 1 : 0],
      d: m.a,
      lane: R.int(0, 2),
      turns: [R.pick([-1, 1]), R.pick([-1, 1])],
    };
  });
  return {
    ...more,
    more,
    run,
    road,
    gaps: GAPS,
    big,
    grab,
    lunges: lunges.sort((a, b) => a - b),
    rows,
    glints,
    strays,
  };
}
