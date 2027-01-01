// The place the Bell Run goes through, and the things on it. Built from the same stones as the rest of the islands.
import * as THREE from 'three';
import { G, rng } from '../../core/ctx.js';
import { createTerrainMaterial, createRockMaterial } from '../../gfx/terrain.js';
import { createTrees, createPlants } from '../../gfx/foliage.js';
import { createMurk, createDistantIslands, createClouds } from '../../gfx/sky.js';
import { glintLook } from '../../actors/field/pickups.js';
import { Batch, M4, at as move, glow, merge, mesh, paint, tint } from '../overworld/util.js';
import { archPanel, stoneBlock, voussoirs, bunting, greatBell, C } from '../overworld/shapes.js';
import { isletGeometry } from '../overworld/skystair.js';
import { glows } from '../overworld/ambient.js';
import { at, heading, solid, HALF, LANE, LENGTH, FINISH, PIECES, GAPS } from './course.js';

const PI = Math.PI,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  FROM = -38,
  MURK = -62;
const spot = (d, off = 0, up = 0) => {
  const p = at(d, off, up);
  return V(p.x, p.y, p.z);
};
/** Something built at the origin facing +Z, stood on the road at d */
const stand = (d, off = 0, up = 0) => {
  const p = at(d, off, up);
  return M4(p.x, p.y, p.z, heading(d));
};

export function buildRoad(zone) {
  const B = new Batch(zone, 70),
    lamps = [];
  paving(B);
  viaduct(B);
  gates(B, lamps);
  islets(zone, B);
  B.finish(zone.root);
  sky(zone, lamps);
}
const loose = { collide: false };
function paving(B) {
  const R = rng(41);
  for (const [a, b] of PIECES) {
    const from = Math.max(a, FROM),
      rows = Math.max(1, Math.round((b - from) / 2.9)),
      len = (b - from) / rows;
    for (let i = 0; i < rows; i++) {
      const d = from + (i + 0.5) * len,
        slope = Math.atan2(at(d - 0.5).y - at(d + 0.5).y, 1),
        q = new THREE.Quaternion().setFromEuler(new THREE.Euler(slope, heading(d), 0, 'YXZ'));
      for (const l of [-1, 0, 1]) {
        const p = at(d, l * LANE);
        // the middle lane is paler, so the three can be told apart at a glance
        const g = stoneBlock(
          LANE - R.range(0.03, 0.09),
          0.7,
          len - R.range(0.03, 0.1),
          0,
          -0.36 + R.range(-0.02, 0.01),
          0,
          0,
          0x8a8090,
          l ? (i % 4 ? 0xcfb5a4 : 0xdcc6b0) : 0xecdcc4,
          i * 7 + l,
          0.07,
        );
        B.geo(g, new THREE.Matrix4().compose(V(p.x, p.y, p.z), q, V(1, 1, 1)), paint(), loose);
      }
      for (const s of [-1, 1])
        if (R() > 0.1)
          B.geo(
            stoneBlock(0.55, 0.46, len * 0.9, 0, 0.1, 0, R.range(-0.04, 0.04), 0x77708a, 0xd8c6b4, i + s, 0.08),
            stand(d, s * (HALF + 0.1)),
            paint(),
            loose,
          );
    }
  }
  // a brass lip on both sides of every gap, to be seen from far away
  for (const g of GAPS)
    for (const d of [g.a - 0.2, g.b + 0.2])
      B.geo(stoneBlock(HALF * 2, 0.16, 0.34, 0, 0.02, 0, 0, C.brass, C.brassHi, d, 0.04), stand(d), paint(), loose);
}
function viaduct(B) {
  const span = 17;
  for (let d = FROM, i = 0; d < LENGTH - span; d += span, i++) {
    const m = d + span / 2,
      whole = !GAPS.some(g => g.b > d - 1 && g.a < d + span + 1);
    if (whole) {
      const p = at(m);
      B.geo(
        merge([
          move(
            tint(archPanel(span + 0.6, 13, 11.6, 7.2, 5.8), 0x4c4468, 0xc4ab9c, { vary: 0.05, seed: i }),
            0,
            -13.75,
            0,
          ),
          ...[-3.05, 3.05].flatMap(z =>
            voussoirs(5.8, 0.5, 9, 0.95, 0x77708a, 0xe0cdb6, i).map(g => move(g, 0, -7.4, z)),
          ),
        ]),
        M4(p.x, p.y, p.z, heading(m) + PI / 2),
        paint(),
        { ...loose, shadow: false },
      );
    }
    if (solid(d))
      B.geo(stoneBlock(5.2, 50, 4.8, 0, -38, 0, 0, 0x2f2a4c, 0xa8949c, i, 0.3), stand(d), paint(), {
        ...loose,
        shadow: false,
      });
  }
}
function gates(B, lamps) {
  // arches at the start and the finish
  for (const [d, h] of [
    [-16, 9],
    [FINISH, 7.6],
  ]) {
    const gs = [];
    for (const s of [-1, 1]) {
      gs.push(
        stoneBlock(1.5, h, 1.7, s * (HALF + 1.1), h / 2 - 0.5, 0, 0, 0x6a6480, 0xdcc8b4, s + d, 0.14),
        stoneBlock(1.9, 0.5, 2.1, s * (HALF + 1.1), h - 0.5, 0, 0, C.brass, C.brassHi, d, 0.1),
      );
      lamps.push(spot(d, s * (HALF + 1.1), h + 0.5));
    }
    gs.push(...voussoirs(HALF + 0.45, 1.7, 13, 1.2, 0x77708a, 0xe8d6bc, 5).map(g => move(g, 0, h - 0.4, 0)));
    B.geo(merge(gs), stand(d), paint(), loose);
  }
  for (let d = 26, i = 0; d < FINISH - 20; d += 34, i++) {
    if (!solid(d) || !solid(d + 3)) continue;
    const a = spot(d, -HALF - 0.7, 8.4),
      b = spot(d + 3, HALF + 0.7, 8.4),
      gs = [bunting(a, b, 1, i)].flat().map(g => g.geo ?? g);
    for (const [q, dd] of [
      [a, d],
      [b, d + 3],
    ]) {
      const y = at(dd).y;
      gs.push(stoneBlock(0.3, q.y - y + 0.5, 0.3, q.x, (q.y + y) / 2, q.z, heading(dd), C.wood, C.woodHi, i, 0.05));
      lamps.push(q.clone().add(V(0, 0.35, 0)));
    }
    B.geo(merge(gs), M4(0, 0, 0), paint(), loose);
  }
}
/** Islands close on both sides, with trees: what rushes past is what makes it feel fast */
function islets(zone, B) {
  const R = rng(523),
    top = createTerrainMaterial(),
    rock = createRockMaterial(),
    shapes = [0, 1, 2, 3].map(i => {
      const r = 3.4 + i * 0.9,
        isl = isletGeometry(r, i * 5 + 3);
      return { r, top: isl.buildTop(top).geometry, under: isl.buildUnder(rock).geometry };
    }),
    trees = { blossom: [], birch: [], pine: [] },
    plants = [];
  for (let d = -6; d < LENGTH; d += 15)
    for (const s of [-1, 1]) {
      const S = R.pick(shapes),
        p = spot(d + R.range(-4, 4), s * (HALF + S.r + R.range(1.6, 7)), R.range(-3.4, 0.6)),
        M = M4(p.x, p.y, p.z, R() * 6);
      B.geo(S.top, M, top, { ...loose, shadow: false });
      B.geo(S.under, M, rock, { ...loose, shadow: false });
      const kind = R.pick(d < 260 ? ['blossom', 'birch'] : d < 520 ? ['birch', 'pine'] : ['pine', 'blossom']);
      trees[kind].push({ pos: p.clone().setY(p.y - 0.15), scale: R.range(0.8, 1.2), yaw: R() * 6 });
      for (let k = 0; k < 3; k++) {
        const a = R() * 6.28,
          q = S.r * R.range(0.35, 0.75);
        plants.push({
          pos: V(p.x + Math.cos(a) * q, p.y - 0.06, p.z + Math.sin(a) * q),
          scale: R.range(0.8, 1.4),
          yaw: a,
        });
      }
    }
  const grown = Object.entries(trees).map(([k, l]) => createTrees(k, l));
  grown.push(createPlants('bush', plants));
  zone.root.add(...grown);
  zone.onUpdate(dt => {
    for (const g of grown) g.update?.(dt);
  });
}
function sky(zone, lamps) {
  const c = spot(LENGTH / 2),
    parts = [
      createMurk({ level: MURK, radius: 1100 }),
      createDistantIslands({ seed: 29, count: 18, radius: 520, level: -24 }),
      createClouds({ seed: 12, count: 40, radius: 460, inner: 80, center: [c.x, c.z], y: [-50, 24] }),
    ];
  parts[1].position.set(c.x, 0, c.z);
  for (const o of parts) {
    zone.root.add(o);
    if (o.update) zone.onUpdate(dt => o.update(dt));
  }
  G.gfx.setMurkLevel?.(MURK);
  zone.root.add(glows(lamps.map(pos => ({ pos, color: 0xffb04d, size: 2.6 }))));
}

// ---------------------------------------------------------------- what has to be dodged. Each kind has its own shape and its own colour.
const RED = [0x8c2f2a, 0xe8604c],
  TEAL = [0x1f6f78, 0x5fd6d0];
const SHAPES = {
  // a striped trestle, knee high: jump it
  low: () =>
    merge([
      stoneBlock(2.06, 0.34, 0.3, 0, 0.56, 0, 0, ...RED, 1, 0.05),
      ...[-0.68, 0, 0.68].map(x => stoneBlock(0.3, 0.36, 0.33, x, 0.56, 0, 0, 0xd8cbb4, 0xfff4dc, 2, 0.04)),
      ...[-0.82, 0.82].flatMap(x => [
        stoneBlock(0.2, 0.62, 0.2, x, 0.3, 0.2, 0, C.wood, C.woodHi, 3, 0.04),
        stoneBlock(0.2, 0.62, 0.2, x, 0.3, -0.2, 0, C.wood, C.woodHi, 4, 0.04),
      ]),
    ]),
  // a banner hung at head height between posts: roll under it
  bar: () =>
    merge([
      ...[-1.02, 1.02].map(x => stoneBlock(0.2, 2.9, 0.2, x, 1.45, 0, 0, C.wood, C.woodHi, x + 5, 0.04)),
      stoneBlock(2.3, 0.22, 0.26, 0, 2.86, 0, 0, C.brass, C.brassHi, 6, 0.05),
      stoneBlock(1.84, 1.66, 0.12, 0, 1.94, 0, 0, ...TEAL, 7, 0.04),
      stoneBlock(1.84, 0.2, 0.2, 0, 1.06, 0, 0, C.brass, C.brassHi, 8, 0.05),
    ]),
  // a stack of fallen stones, taller than Bram: go round it
  wall: () =>
    merge([
      stoneBlock(2.1, 1.15, 1.1, 0, 0.55, 0, 0.03, 0x4a4264, 0x9c8ea6, 11, 0.14),
      stoneBlock(1.8, 1, 1, 0.08, 1.6, 0, -0.08, 0x554c70, 0xaa9cb0, 12, 0.14),
      stoneBlock(1.3, 0.8, 0.9, -0.1, 2.48, 0, 0.14, 0x5f567a, 0xbcaebc, 13, 0.14),
    ]),
};
export function hurdles(zone) {
  const parts = {};
  for (const [k, f] of Object.entries(SHAPES)) {
    const m = (parts[k] = new THREE.InstancedMesh(f(), paint(), 160));
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    zone.root.add(m);
  }
  let rows = [];
  return {
    parts,
    lay(r) {
      rows = r;
      this.show(-99);
    },
    /** Only what lies ahead is drawn */
    show(d) {
      const n = { low: 0, bar: 0, wall: 0 };
      for (const r of rows)
        if (d === -99 || (r.d > d - 12 && r.d < d + 130))
          r.kinds.forEach((k, i) => {
            if (k && !r.broken[i]) parts[k].setMatrixAt(n[k]++, stand(r.d, (i - 1) * LANE));
          });
      for (const k in parts) {
        parts[k].count = n[k];
        parts[k].instanceMatrix.needsUpdate = true;
      }
    },
  };
}
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _s = V();
export function glintSwarm(zone) {
  const { geometry, material } = glintLook(),
    N = 90,
    m = new THREE.InstancedMesh(geometry, material, N);
  m.castShadow = false;
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  zone.root.add(m);
  let t = 0;
  return {
    show(run, d, dt) {
      t += dt;
      let n = 0;
      for (const g of run.left) {
        if (g.taken || g.d < d - 8) continue;
        if (g.d > d + 90 || n >= N) break;
        _e.set(0.15, t * 3.2 + g.d, 0.1);
        _m.compose(spot(g.d, g.off, g.h + Math.sin(t * 2.4 + g.d) * 0.06), _q.setFromEuler(_e), _s.setScalar(1.35));
        m.setMatrixAt(n++, _m);
      }
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
    },
  };
}
export function rollingBell(zone) {
  const SIZE = 4.2,
    R = (SIZE / 2) * 0.94,
    g = greatBell(SIZE),
    body = new THREE.Group(),
    lying = new THREE.Group(),
    spin = new THREE.Group(),
    root = new THREE.Group();
  body.add(mesh(g.bell), mesh(g.crack, glow(0x5fe3e0, 2.2), false));
  body.position.y = SIZE * 0.42;
  lying.add(body);
  lying.rotation.z = PI / 2;
  spin.add(lying);
  root.add(spin);
  zone.root.add(root);
  return {
    root,
    place(d, off, lift, rolled) {
      root.position.copy(spot(d, off, R + lift));
      root.rotation.y = heading(d);
      spin.rotation.x += rolled / R;
    },
  };
}
