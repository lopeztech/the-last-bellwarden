// The Bell Run as data: where the road goes, and what stands on it in each run. No three.js here, so it can be tested in plain Node.
// The road and its gaps never change. Hurdles, glints and strays are laid out afresh for every run, from the number of the run.
import { rng } from '../../core/ctx.js';

export const LANE = 2.3; // from the middle of one lane to the middle of the next
export const HALF = 3.7; // half the width of the road
export const START = 8,
  FINISH = 740,
  LENGTH = 776;
const STEP = 0.5,
  BACK = 40; // the road also runs this far behind the start

/** Which way the road turns, and how high it lies, at distance d */
const turn = d => 0.34 * Math.sin(d / 62) + 0.16 * Math.sin(d / 23 + 1);
const rise = d => -0.035 * d + 1.6 * Math.sin(d / 41);
const LINE = (() => {
  const out = [];
  let x = 0,
    z = 0;
  for (let d = -BACK; d <= LENGTH + STEP; d += STEP) {
    const a = turn(d);
    out.push({ x, y: rise(d), z, tx: Math.sin(a), tz: Math.cos(a) });
    x += Math.sin(a) * STEP;
    z += Math.cos(a) * STEP;
  }
  return out;
})();
/** The place at distance d, `off` units to the runner's right, `up` above the road */
export function at(d, off = 0, up = 0) {
  const f = Math.min(LINE.length - 1.001, Math.max(0, (d + BACK) / STEP)),
    i = Math.floor(f),
    k = f - i,
    a = LINE[i],
    b = LINE[i + 1],
    mix = q => a[q] + (b[q] - a[q]) * k,
    tx = mix('tx'),
    tz = mix('tz');
  return { x: mix('x') - tz * off, y: mix('y') + up, z: mix('z') + tx * off };
}
export const heading = turn;

/** Empty air right across the road. The last one is where the bell falls. */
export const GAPS = [
  { a: 110, b: 113.6 },
  { a: 246, b: 250 },
  { a: 306, b: 310 },
  { a: 446, b: 450.2 },
  { a: 516, b: 520.2 },
  { a: 656, b: 660.4 },
  { a: 726, b: 730.4 },
];
export const solid = d => d >= -BACK && d <= LENGTH && !GAPS.some(g => d > g.a && d < g.b);
export const PIECES = [...GAPS, { a: LENGTH }].map((g, i) => [i ? GAPS[i - 1].b : -BACK, g.a]);
/** Open stretches, each with one stray to catch */
export const MEETINGS = [
  { a: 146, b: 206 },
  { a: 344, b: 406 },
  { a: 556, b: 620 },
];

/** Units a second at distance d. The very first run is gentler. */
export const pace = (d, run) => (run ? 10.6 : 9.6) + (run ? 4.2 : 3) * Math.min(1, Math.max(0, d / FINISH));

/** What a stray does for the runner once caught */
export const GIFTS = {
  magnet: { name: 'Glint call', text: 'Every glint comes to you', time: 8 },
  ward: { name: 'Soft light', text: 'Takes the next knock for you' },
  ram: { name: 'Bramble charge', text: 'Smash through anything', time: 6 },
};
const FAMILY = [
  ['magnet', ['murkling', 'cinderkin', 'rimeling', 'gildling']],
  ['ward', ['gloomwisp', 'frostwick', 'stormwick', 'dawnwick']],
  ['ram', ['thornback', 'emberback', 'mossback', 'thunderquill']],
];
export const giftOf = id => FAMILY.find(([, ids]) => ids.includes(id))[0];

/** low: jump it. bar: roll under it. wall: go round it. */
const row = (d, kinds, lane, teach) => ({ d, kinds, lane, teach });
const all = k => [k, k, k];

/** Everything that stands on the road in run number `run`. Each row's `lane` is a way past it, and the glints mark that way. */
export function layOut(run) {
  const R = rng(9001 + run * 77),
    rows = [],
    glints = [];
  let lane = 1;
  if (!run)
    rows.push(row(42, [null, 'wall', null], 2, 'side'), row(64, all('low'), 2, 'jump'), row(87, all('bar'), 2, 'roll'));
  let d = run ? 40 : 124,
    last = '';
  while (d < FINISH - 24) {
    const shut =
      GAPS.find(g => d > g.a - 9 && d < g.b + 9) ?? MEETINGS.find(m => d > m.a && d < m.b && (d = m.b) && false);
    if (shut) {
      d = shut.b + 9.5;
      continue;
    }
    if (MEETINGS.some(m => d > m.a - 1 && d < m.b)) {
      d = MEETINGS.find(m => d < m.b).b + 1;
      continue;
    }
    const k = d / FINISH;
    let what = R.pick(k < 0.3 ? ['split', 'split', 'low', 'bar'] : ['split', 'low', 'bar', 'door', 'door', 'mixed']);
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
    } else kinds.fill(what);
    rows.push(row(d, kinds, lane));
    d += pace(d, run) * ((run ? 1.3 : 1.55) - 0.3 * k) * R.range(0.95, 1.15);
  }
  rows.sort((a, b) => a.d - b.d);
  // glints: a short line along the way past each row, lifted where the way is a jump
  const line = (mid, l, lift, low) => {
    for (let i = -2; i <= 2; i++)
      glints.push({ d: mid + i * 1.5, off: (l - 1) * LANE, h: low ? 0.55 : 0.9 + lift * (1 - (i * i) / 5) });
  };
  for (const r of rows) line(r.d, r.lane, r.kinds[r.lane] === 'low' ? 1.25 : 0, r.kinds[r.lane] === 'bar');
  for (const g of GAPS) {
    const before = rows.filter(r => r.d < g.a).at(-1);
    line((g.a + g.b) / 2, before?.lane ?? 1, 1.25);
  }
  for (const m of MEETINGS) for (let i = 0; i < 3; i++) line(m.a + 13 + i * 15, i % 2 ? 0 : 2, 0);
  glints.sort((a, b) => a.d - b.d);
  const strays = MEETINGS.map((m, i) => {
    const ids = FAMILY[(i + run) % 3][1];
    return { id: ids[run % 4], d: m.a, lane: R.int(0, 2), turns: [R.pick([-1, 1]), R.pick([-1, 1])] };
  });
  return { run, rows, glints, strays };
}
