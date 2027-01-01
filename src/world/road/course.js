// The Tolling Road as data: where it goes, what stands on it, and the sums that turn "distance along the road" into places.
// No three.js here, so the course can be tested in plain Node. Distances are in world units along the middle of the road.

/** Corners of the road: [x, height, z]. A smooth curve runs through them. */
const CORNERS = [
  [0, 0, 0],
  [0, 0, -40],
  [9, 2, -80],
  [4, 3, -122],
  [-11, 3, -162],
  [-6, 0, -204],
  [15, -4, -246],
  [18, -8, -290],
  [3, -11, -332],
  [0, -11, -372],
];
export const HALF = 3.5; // half the width of the road
export const LANE = 2.1; // how far a side lane is from the middle
const STEP = 0.5;

/** Places every half unit along the curve: {x, y, z, tx, tz} with t the level direction of travel */
export const LINE = (() => {
  const raw = [],
    n = CORNERS.length,
    P = i => CORNERS[Math.min(n - 1, Math.max(0, i))];
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < 60; k++) {
      const t = k / 60,
        [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
      raw.push(
        [0, 1, 2].map(
          j =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3),
        ),
      );
    }
  raw.push(P(n - 1));
  const out = [];
  let left = 0;
  for (let i = 0; i < raw.length - 1; i++) {
    const a = raw[i],
      b = raw[i + 1],
      l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    while (left <= l) {
      const t = left / l;
      out.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t });
      left += STEP;
    }
    left -= l;
  }
  out.forEach((p, i) => {
    const a = out[Math.max(0, i - 2)],
      b = out[Math.min(out.length - 1, i + 2)],
      l = Math.hypot(b.x - a.x, b.z - a.z);
    p.tx = (b.x - a.x) / l;
    p.tz = (b.z - a.z) / l;
  });
  return out;
})();
export const LENGTH = (LINE.length - 1) * STEP;

/** The place at distance d, `off` units to the right of the middle */
export function at(d, off = 0, up = 0) {
  const f = Math.min(LINE.length - 1.001, Math.max(0, d / STEP)),
    i = Math.floor(f),
    k = f - i,
    a = LINE[i],
    b = LINE[i + 1],
    mix = q => a[q] + (b[q] - a[q]) * k;
  const tx = mix('tx'),
    tz = mix('tz');
  return { x: mix('x') - tz * off, y: mix('y') + up, z: mix('z') + tx * off, tx, tz };
}
/** Which way the road runs at d, as a yaw */
export const heading = d => {
  const p = at(d);
  return Math.atan2(p.tx, p.tz);
};

/** Distance along the road and sideways offset of a place. `near` keeps the search local. */
export function locate(x, z, near = -1) {
  const lo = near < 0 ? 0 : Math.max(0, Math.floor((near - 14) / STEP)),
    hi = near < 0 ? LINE.length : Math.min(LINE.length, Math.ceil((near + 14) / STEP));
  let best = lo,
    bd = Infinity;
  for (let i = lo; i < hi; i++) {
    const p = LINE[i],
      q = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (q < bd) {
      bd = q;
      best = i;
    }
  }
  const p = LINE[best],
    dx = x - p.x,
    dz = z - p.z;
  return { d: best * STEP + dx * p.tx + dz * p.tz, off: -dx * p.tz + dz * p.tx };
}

export const START = 12,
  WAKE = 150,
  BELL_REST = 137,
  FINISH = 338;
/** Where Bram comes back after a fall. The first is the start. */
export const CHECKPOINTS = [6, 74, 118, 156, 222, 276];

/** Empty air. `over` is how a player is meant to cross it. */
export const GAPS = [
  { a: 32, b: 35, over: 'jump' },
  { a: 60, b: 71, over: 'crumble' },
  { a: 88, b: 96, over: 'mover' },
  { a: 170, b: 173, over: 'jump' },
  { a: 196, b: 199.2, over: 'jump' },
  { a: 212, b: 214.6, over: 'jump' },
  { a: 238, b: 241.2, over: 'jump' },
  { a: 246, b: 249, over: 'jump' },
  { a: 288, b: 291.4, over: 'jump' },
  { a: 306, b: 309, over: 'jump' },
  { a: 326, b: 331, over: 'leap' },
];
export const CRUMBLES = [62.2, 65.5, 68.8];
export const MOVER = { d: 92, travel: 2, period: 5 };
/** period 0 = always up */
export const SPIKES = [
  { d: 44, off: 0, period: 2.8 },
  { d: 50, off: 0, period: 2.8, phase: 0.5 },
  { d: 104, off: -LANE, period: 0 },
  { d: 109, off: LANE, period: 0 },
  { d: 182, off: LANE, period: 0 },
  { d: 190, off: -LANE, period: 0 },
  { d: 230, off: LANE, period: 0 },
  { d: 262, off: -LANE, period: 0 },
  { d: 269, off: LANE, period: 0 },
  { d: 298, off: -LANE, period: 0 },
  { d: 318, off: LANE, period: 0 },
];
const row = (d, offs) => offs.map(off => ({ d, off }));
export const CRATES = [
  ...row(20, [-2.4, -1.2]),
  ...row(26, [2.2]),
  ...row(40, [2.4, 1.2]),
  ...row(56, [-2.4, 2.4]),
  ...row(80, [-1.2, 0, 1.2]),
  ...row(104, [2.4]),
  ...row(113, [-2.4]),
  ...row(124, [-2.4, 2.4]),
  ...row(133, [2.6]),
  ...row(164, [-1.2]),
  ...row(179, [-2.2]),
  ...row(188, [2.2]),
  ...row(206, [0]),
  ...row(232, [-2.2]),
  ...row(255, [1.2, -1.2]),
  ...row(266, [2.2]),
  ...row(283, [0]),
  ...row(301, [2.2]),
  ...row(316, [-2.2]),
];
/** Lines of glints: from, to, side to side, and how high the middle lifts */
export const GLINTS = [
  { a: 14, b: 24, off: 0.8, n: 5 },
  { a: 31, b: 36, off: 0, n: 4, arc: 1.7 },
  { a: 61, b: 70, off: 0, n: 5, arc: 0.8 },
  { a: 88, b: 96, off: 0, n: 5, arc: 2.6 },
  { a: 102, b: 106, off: LANE, n: 3 },
  { a: 107, b: 111, off: -LANE, n: 3 },
  { a: 160, b: 168, off: 1.4, n: 4 },
  { a: 169, b: 174, off: 0, n: 4, arc: 1.7 },
  { a: 180, b: 184, off: -LANE, n: 3 },
  { a: 188, b: 192, off: LANE, n: 3 },
  { a: 195, b: 200, off: 0, n: 4, arc: 1.7 },
  { a: 237, b: 250, off: 0, n: 6, arc: 1.2 },
  { a: 260, b: 264, off: LANE, n: 3 },
  { a: 267, b: 271, off: -LANE, n: 3 },
  { a: 287, b: 292, off: 0, n: 4, arc: 1.7 },
  { a: 325, b: 332, off: 0, n: 5, arc: 2.6 },
];

/** Is there road under distance d? */
export const solid = d => d >= -8 && d <= LENGTH && !GAPS.some(g => d > g.a && d < g.b);
/** Unbroken pieces of road, as [from, to] */
export const PIECES = (() => {
  const out = [];
  let from = 0;
  for (const g of GAPS) {
    out.push([from, g.a]);
    from = g.b;
  }
  out.push([from, LENGTH]);
  return out;
})();

/** Stretches where the bell puts on speed. Running holds it off in the first; the later ones need a dash. */
export const SURGES = [
  { a: 201, b: 211 },
  { a: 250, b: 260 },
  { a: 271, b: 287 },
  { a: 310, b: 325 },
];
export const surging = d => SURGES.some(s => d >= s.a && d < s.b);

/** Best finishing time for each medal, in seconds */
export const MEDALS = [
  ['gold', 38],
  ['silver', 52],
  ['bronze', 75],
];
export const medalFor = seconds => MEDALS.find(([, t]) => seconds <= t)?.[0] ?? 'finished';
