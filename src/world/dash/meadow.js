// Morning Meadow, the second road: three cart tracks along a grassy ridge in the sky, with windmills beside it and logs that get loose.
import * as THREE from 'three';
import { G, rng, clamp } from '../../core/ctx.js';
import { createPlants } from '../../gfx/foliage.js';
import { Batch, M4, at as move, merge, noise2, paint, tint } from '../overworld/util.js';
import { stoneBlock, timber, C } from '../overworld/shapes.js';
import { butterflies } from '../overworld/ambient.js';
import { placing, gates, islets, sky, SHAPES, LOG } from './build.js';
import { LANE, LENGTH, FINISH } from './course.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z),
  TRACK = 0.86, // half the width of a cart track
  EDGE = 7; // half the width of the ridge

export function buildMeadow(zone, road) {
  const B = new Batch(zone, 70),
    lamps = [];
  for (const [i, [a, b]] of road.pieces.entries())
    B.geo(ridge(road, a, b, i), M4(0, 0, 0), paint(), { collide: false });
  gates(B, road, lamps);
  fences(B, road);
  islets(zone, B, road, { trees: () => ['oak', 'birch', 'oak', 'blossom'], clear: 3.8 });
  mills(zone, B, road);
  scarecrows(B, road);
  B.finish(zone.root);
  verge(zone, road);
  flock(zone, road);
  sky(zone, road, lamps);
}

const GRASS = {
  dirt: [0xa06c48, 0xb47f58],
  mid: [0x6fae3c, 0x86c24a],
  grass: [0x5fa53a, 0x8ac74c],
  lip: [0x4b8f36, 0x5fa53a],
  rock: [0x6a5a78, 0xb89a86],
};
/** One unbroken stretch of the ridge. Every face has one colour, so the tracks have clean edges. */
export function ridge(road, a, b, seed, tones = GRASS) {
  /** @type {[number, number, string?][]} */
  const half = [
    [0, 0, 'dirt'],
    [TRACK, 0, 'mid'],
    [LANE - TRACK, 0, 'dirt'],
    [LANE + TRACK, 0, 'grass'],
    [LANE + TRACK + 0.25, 0.1, 'grass'],
    [5.2, 0.06, 'grass'],
    [EDGE - 0.6, -0.1, 'lip'],
    [EDGE, -0.6, 'rock'],
    [EDGE - 0.5, -2.2, 'rock'],
    [EDGE - 2.2, -5, 'rock'],
    [2.4, -8.4, 'rock'],
    [0, -9.6, 'rock'],
  ];
  const n = Math.max(2, Math.round((b - a) / 2.6)),
    pos = [],
    col = [],
    R = rng(900 + seed),
    c = new THREE.Color(),
    c2 = new THREE.Color();
  const point = (k, j, s) => {
    const end = k === 0 || k === n,
      d = a + ((b - a) * k) / n,
      [x, y] = half[j],
      deep = clamp(-y / 9),
      wild = j === 0 || j === half.length - 1 ? 0 : j < 4 ? 0.1 : j < 6 ? 0.2 : 0.7,
      off = s * (x + noise2(d * 0.21 + j * 7, s * 3 + j, 5) * wild) * (end ? 1 - deep * 0.25 : 1),
      p = road.at(d + (end ? (k ? -1 : 1) * deep * 3 : 0), off, y + (j > 6 ? noise2(d * 0.16, j + s, 8) * 1.1 : 0));
    return [p.x, p.y, p.z];
  };
  const face = (tone, ...ps) => {
    const [lo, hi] = tones[tone];
    c.set(lo).lerp(c2.set(hi), R());
    for (const p of ps) {
      pos.push(...p);
      col.push(c.r, c.g, c.b);
    }
  };
  for (const s of [-1, 1])
    for (let j = 1; j < half.length; j++) {
      const tone = half[j - 1][2];
      for (let k = 0; k < n; k++) {
        const [p, q, u, v] = [point(k, j - 1, s), point(k, j, s), point(k + 1, j - 1, s), point(k + 1, j, s)];
        if (s > 0) {
          face(tone, p, q, v);
          face(tone, p, v, u);
        } else {
          face(tone, p, v, q);
          face(tone, p, u, v);
        }
      }
      // both ends are closed
      for (const k of [0, n]) {
        const mid = road.at(a + ((b - a) * k) / n, 0, -2.5),
          m = [mid.x, mid.y, mid.z],
          [p, q] = [point(k, j - 1, s), point(k, j, s)];
        if (k === 0 ? s > 0 : s < 0) face('rock', m, q, p);
        else face('rock', m, p, q);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
/** A rail along both edges, with holes where the logs come through, and a brass lip at every gap as on the bridge */
function fences(B, road) {
  const { stand } = placing(road),
    R = rng(77),
    loose = { collide: false };
  for (let d = -30; d < LENGTH - 6; d += 5.2)
    for (const s of [-1, 1]) {
      if (!road.solid(d - 3) || !road.solid(d + 3) || R() < 0.35) continue;
      const g = [
        timber(0.26, 1.15, 0.26, 0, 0.45, -2.3, 0, 0, R.range(-0.08, 0.08), d),
        timber(0.26, 1.15, 0.26, 0, 0.45, 2.3, 0, 0, R.range(-0.08, 0.08), d + 1),
        timber(0.12, 0.2, 4.9, 0, 0.82, 0, 0, R.range(-0.03, 0.03), 0, d + 2),
        timber(0.12, 0.2, 4.9, 0, 0.42, 0, 0, R.range(-0.03, 0.03), 0, d + 3),
      ];
      B.geo(merge(g), stand(d, s * (EDGE - 0.75)), paint(), loose);
    }
  for (const g of road.gaps)
    for (const d of [g.a - 0.2, g.b + 0.2])
      B.geo(
        stoneBlock(LANE * 3 + 0.6, 0.18, 0.4, 0, 0.02, 0, 0, C.brass, C.brassHi, d, 0.04),
        stand(d),
        paint(),
        loose,
      );
}
/** Flowers and bushes on the grass at the sides, never on a track */
function verge(zone, road) {
  const { spot } = placing(road),
    R = rng(31),
    flowers = [],
    bushes = [];
  for (let d = -20; d < LENGTH - 4; d += 1.7)
    for (const s of [-1, 1]) {
      if (!road.solid(d - 1) || !road.solid(d + 1)) continue;
      const near = R() < 0.72;
      (near ? flowers : bushes).push({
        pos: spot(d, s * (near ? R.range(3.8, 5.8) : R.range(6.1, 6.6)), near ? 0.02 : -0.15),
        scale: near ? R.range(0.8, 1.3) : R.range(0.6, 0.9),
        yaw: R() * 6,
      });
    }
  const grown = [createPlants('flower', flowers), createPlants('bush', bushes)],
    wings = butterflies([60, 190, 330, 520, 690].map(d => spot(d, d % 20 ? 5 : -5, 1.4)));
  for (const g of [...grown, wings.root ?? wings]) {
    zone.root.add(g);
    if (g.update) zone.onUpdate(dt => g.update(dt));
  }
}
/** Scarecrows at the fence, each with something of its own. Toast has eaten one. */
function scarecrows(B, road) {
  const { stand } = placing(road),
    R = rng(58);
  for (let d = 24, i = 0; d < LENGTH - 20; d += 47, i++) {
    if (!road.solid(d - 1) || !road.solid(d + 1)) continue;
    const s = i % 2 ? 1 : -1,
      coat = [
        [0x2c4f8c, 0x5a86cc],
        [0x8c2f2a, 0xe8604c],
        [0x5a2b66, 0x9a5ab0],
      ][i % 3],
      g = [
        timber(0.16, 2.6, 0.16, 0, 1.2, 0, 0, 0, 0, i),
        timber(0.13, 0.13, 2, 0, 1.72, 0, 0, Math.PI / 2, 0, i + 1),
        stoneBlock(0.78, 0.95, 0.42, 0, 1.45, 0, 0, ...coat, i, 0.1),
        ...[-1, 1].map(k => stoneBlock(0.62, 0.32, 0.32, k * 0.62, 1.72, 0, 0, ...coat, i + k, 0.08)),
        ...[-1, 1].map(k =>
          tint(move(new THREE.ConeGeometry(0.17, 0.4, 6), k * 1.05, 1.72, 0, 0, 0, k * 1.57), ...HAY),
        ),
        tint(move(new THREE.IcosahedronGeometry(0.34, 1), 0, 2.28, 0), 0xc89a58, 0xf2d79a, { seed: i }),
        tint(move(new THREE.CylinderGeometry(0.56, 0.6, 0.07, 12), 0, 2.5, 0), ...HAY),
        tint(move(new THREE.ConeGeometry(0.32, 0.55, 10), 0.03, 2.78, 0, 0, 0, -0.16), ...HAY),
        stoneBlock(0.68, 0.1, 0.68, 0, 2.58, 0, 0, ...coat, i, 0.03),
      ];
    B.geo(merge(g), stand(d, s * 5.6).multiply(M4(0, 0, 0, Math.PI - s * 0.5 + R.range(-0.2, 0.2))), paint(), {
      collide: false,
    });
  }
}
/** Sheep on the grass at the sides. They hop out of the way long before he is there. */
function flock(zone, road) {
  const wool = (x, y, z, r, i) =>
      tint(move(new THREE.IcosahedronGeometry(r, 1), x, y, z), 0xcfc8dc, 0xfffaf0, { seed: i, vary: 0.05 }),
    dark = [0x3a3048, 0x5c4f6c],
    g = merge([
      wool(0, 0.62, 0, 0.42, 1),
      wool(0, 0.66, 0.3, 0.33, 2),
      wool(0, 0.66, -0.3, 0.35, 3),
      wool(0, 0.92, 0.02, 0.3, 4),
      tint(move(new THREE.IcosahedronGeometry(0.22, 1).scale(0.85, 1, 1.25), 0, 0.78, 0.66), ...dark),
      wool(0, 0.98, 0.56, 0.16, 5),
      ...[-1, 1].map(s => stoneBlock(0.22, 0.07, 0.11, s * 0.24, 0.86, 0.6, 0, ...dark, s, 0.02)),
      ...[-1, 1].flatMap(s =>
        [-0.26, 0.28].map(z => stoneBlock(0.11, 0.36, 0.11, s * 0.2, 0.18, z, 0, ...dark, z, 0.02)),
      ),
    ]),
    R = rng(404),
    { stand } = placing(road),
    all = [];
  for (let d = 12; d < LENGTH - 12; d += R.range(9, 26))
    for (let k = R.int(1, 3), s = R.pick([-1, 1]); k--;)
      if (road.solid(d - 2) && road.solid(d + 4))
        all.push({ d: d + k * 1.3, off: s * R.range(4.3, 5.4), s, yaw: R() * 6, size: R.range(0.75, 1.05) });
  const m = new THREE.InstancedMesh(g, paint(), all.length);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  zone.root.add(m);
  let t = 0;
  const put = () => {
    const at = zone.run?.d ?? -99;
    let n = 0;
    for (const a of all) {
      const ahead = a.d - at;
      if (ahead < -12 || ahead > 110) continue;
      const near = clamp(1 - ahead / 26) * clamp((ahead + 12) / 6), // how much he frightens it
        hop = near ? Math.abs(Math.sin(t * 7 + a.yaw)) * 0.5 * near : 0;
      m.setMatrixAt(
        n++,
        stand(a.d, a.off + a.s * near * 0.9, hop).multiply(M4(0, 0, 0, a.yaw + near * 0.6).scale(_s.setScalar(a.size))),
      );
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  };
  put();
  zone.onUpdate(dt => {
    t += dt;
    put();
  });
}
const _s = V(1, 1, 1);
/** Windmills on islands of their own, turning */
function mills(zone, B, road) {
  const src = G.assets.props.get('m_building_windmill_blue'),
    sails = [];
  src.traverse(o => {
    if (/fan/.test(o.name) && !sails.length) sails.push(o);
  });
  const local = src.matrixWorld.clone().invert().multiply(sails[0].matrixWorld),
    { spot } = placing(road);
  for (const [i, d] of [34, 118, 240, 320, 455, 540, 668, FINISH + 30].entries()) {
    const s = i % 2 ? 1 : -1,
      p = spot(d, s * 16.5, -1.2),
      yaw = road.heading(d) + Math.PI - s * 0.75, // towards whoever is coming
      size = 8.5;
    B.prop('m_building_windmill_blue', p.x, p.y, p.z, { yaw, scale: size, skip: n => /fan/.test(n) });
    B.geo(hill(i), M4(p.x, p.y, p.z), paint(), { collide: false, shadow: false });
    const root = new THREE.Group(),
      hub = new THREE.Group(),
      holder = new THREE.Group(),
      fan = sails[0].clone(true);
    fan.matrixAutoUpdate = false;
    fan.matrix.copy(local);
    holder.add(fan);
    holder.updateMatrixWorld(true);
    const mid = new THREE.Box3().setFromObject(holder).getCenter(V(0, 0, 0));
    holder.position.copy(mid).negate();
    hub.position.copy(mid);
    hub.add(holder);
    root.add(hub);
    root.position.copy(p);
    root.rotation.y = yaw;
    root.scale.setScalar(size);
    zone.root.add(root);
    zone.onUpdate(dt => (hub.rotation.z -= dt * 0.9));
  }
}
function hill(seed) {
  const top = new THREE.CylinderGeometry(7.4, 6.6, 1.4, 11),
    low = new THREE.CylinderGeometry(6.6, 1.2, 11, 11);
  return merge([
    tint(move(top, 0, -0.72, 0), 0x4b8f36, 0x86c24a, { seed }),
    tint(move(low, 0, -6.9, 0), 0x5c4d70, 0xb89a86, { seed: seed + 3, vary: 0.12 }),
  ]);
}

const HAY = [0xd89a38, 0xffe07a];
const bale = (w, h, d, x, y, seed) =>
  merge([
    stoneBlock(w, h, d, x, y, 0, seed % 2 ? 0.06 : -0.05, ...HAY, seed, 0.16),
    ...[-0.27, 0.27].map(k =>
      stoneBlock(0.12, h + 0.06, d + 0.06, x + w * k, y, 0, seed % 2 ? 0.06 : -0.05, 0x5a2b66, 0x8a4a9a, seed, 0.03),
    ),
  ]);
/** What jumps, rolls and blocks is the same shape and colour on every road. Here the walls are hay, and there are logs. */
export const MEADOW_SHAPES = {
  ...SHAPES,
  wall: () =>
    merge([bale(2.1, 1.05, 1.2, 0, 0.52, 1), bale(1.85, 0.95, 1.1, 0.08, 1.5, 2), bale(1.3, 0.8, 1, -0.1, 2.35, 3)]),
  log: () => {
    const turn = g => g.rotateX(Math.PI / 2);
    return merge([
      tint(turn(new THREE.CylinderGeometry(LOG, LOG, 2.3, 11)), 0x5a3018, 0x9a5a30, { vary: 0.16, seed: 4 }),
      ...[-1, 1].map(s =>
        tint(
          move(turn(new THREE.CylinderGeometry(LOG * 0.84, LOG * 0.84, 0.08, 11)), 0, 0, s * 1.16),
          0xe8c48a,
          0xffe6b0,
          { seed: 5 },
        ),
      ),
      // the same red as everything else that is to be jumped
      ...[-0.62, 0.62].map(z =>
        tint(move(turn(new THREE.CylinderGeometry(LOG + 0.05, LOG + 0.05, 0.34, 11)), 0, 0, z), 0xb03a30, 0xff7458, {
          seed: 6,
        }),
      ),
      stoneBlock(0.2, 0.2, 0.5, LOG, 0.1, 0.1, 0, 0x5a3018, 0x9a5a30, 7, 0.04),
    ]);
  },
};
