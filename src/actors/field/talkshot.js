// Where to put the camera when two people talk: both faces in view, nothing in front of them, and not inside a wall.
// Points are plain {x, y, z}, so that tools/test/talkshot.test.mjs can try it without a world.

/** how far round from square-on the camera may stand (towards a's back), and how far up it may look from */
const TURNS = [0.25, 0.5, 0, 0.85, -0.3],
  RISES = [0.1, 0.26, 0.45],
  REACH = [1, 0.78];
/** rays that make up one look at a face: the middle, then around it, as [sideways, up] */
const FACE = [
  [0, 0],
  [0.5, 0],
  [-0.5, 0],
  [0, 0.4],
  [0, -0.5],
];

const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
const step = (p, d, n) => ({ x: p.x + d.x * n, y: p.y + d.y * n, z: p.z + d.z * n });
const unit = d => {
  const l = Math.hypot(d.x, d.y, d.z) || 1;
  return { x: d.x / l, y: d.y / l, z: d.z / l };
};

/** Does the line from one point to another pass a standing thing {pos, r, h} (pos is where it stands)? */
export function passes(from, to, { pos, r, h }) {
  const dx = to.x - from.x,
    dz = to.z - from.z,
    len = dx * dx + dz * dz;
  if (len < 1e-6) return false;
  const t = ((pos.x - from.x) * dx + (pos.z - from.z) * dz) / len;
  if (t <= 0 || t >= 1) return false;
  const p = step(from, { x: dx, y: to.y - from.y, z: dz }, t);
  return flat(p, pos) < r && p.y > pos.y - 0.1 && p.y < pos.y + h;
}

/** The share of a face, 0 to 1, that can be seen from a place past the things and the walls */
function share(from, face, things, clear) {
  const right = unit({ x: face.z - from.z, y: 0, z: from.x - face.x });
  const seen = FACE.filter(([x, y]) => {
    const p = step(face, right, x);
    p.y += y;
    return !things.some(t => passes(from, p, t)) && clear(from, p);
  });
  return seen.length / FACE.length;
}
const body = face => ({ pos: { ...face, y: face.y - 0.8 }, r: 0.55, h: 1.2 });

/** a, b: the two faces; b is the one to see best. things: whatever stands about, as in passes(). clear(from, to): true when no wall is between.
 *  last: where the camera is now, which breaks ties. Returns {pos, score, seen} where seen is the share of b's face in view, or null. */
export function talkView({ a, b, things = [], clear = () => true, want = 6, last = null }) {
  const mid = step(a, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, 0.5);
  const along = flat(a, b) < 0.1 ? { x: 0, y: 0, z: 1 } : unit({ x: b.x - a.x, y: 0, z: b.z - a.z });
  const side = { x: along.z, y: 0, z: -along.x };
  const before = last ? Math.sign(side.x * (last.x - mid.x) + side.z * (last.z - mid.z)) : 0;
  let best = null;
  for (const s of [1, -1])
    for (const turn of TURNS)
      for (const rise of RISES)
        for (const reach of REACH) {
          const dir = unit({ ...unit(step({ x: side.x * s, y: 0, z: side.z * s }, along, -turn)), y: rise });
          const pos = step(mid, dir, want * reach);
          if (!clear(mid, step(pos, dir, 0.4))) continue;
          if (things.some(t => flat(pos, t.pos) < t.r + 0.7 && pos.y < t.pos.y + t.h + 0.6)) continue;
          const seen = share(pos, b, [...things, body(a)], clear);
          const front = turn < 0 ? 0.7 : 1; // from behind b there is only hair to see
          const score =
            seen * front * 2 +
            share(pos, a, [...things, body(b)], clear) +
            0.08 * s * before -
            Math.abs(turn - 0.25) * 0.15 -
            (rise - 0.1) * 1.8 -
            (1 - reach) * 0.6;
          if (!best || score > best.score) best = { pos, score, seen };
        }
  return best;
}
