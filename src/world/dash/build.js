// The place the Sky Run goes through, and the things on it. Built from the same stones as the rest of the islands.
import * as THREE from 'three';
import { G, rng, clamp } from '../../core/ctx.js';
import { createTerrainMaterial, createRockMaterial } from '../../gfx/terrain.js';
import { createTrees, createPlants } from '../../gfx/foliage.js';
import { createMurk, createDistantIslands, createClouds } from '../../gfx/sky.js';
import { glintLook } from '../../actors/field/pickups.js';
import { Batch, M4, at as move, merge, paint, tint } from '../overworld/util.js';
import { archPanel, stoneBlock, voussoirs, bunting, C } from '../overworld/shapes.js';
import { isletGeometry } from '../overworld/skystair.js';
import { glows } from '../overworld/ambient.js';
import { HALF, LANE, LENGTH, FINISH, WARN, RUSH, offOf } from './course.js';

const HUNG = 11.5; // the strings of flags: above the camera also when it is at its highest, or they would hide the road
export const HANG = 11.6; // how high above the road a blade swings from
export const BALL = 0.98; // how big a snowball is
export const LOG = 0.45; // how thick a rolling log is, from the middle out
const PI = Math.PI,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  FROM = -38,
  MURK = -62;
/** Ways to put things on a road. spot: a point. stand: for something built at the origin facing +Z. */
export const placing = road => ({
  spot(d, off = 0, up = 0) {
    const p = road.at(d, off, up);
    return V(p.x, p.y, p.z);
  },
  stand(d, off = 0, up = 0) {
    const p = road.at(d, off, up);
    return M4(p.x, p.y, p.z, road.heading(d));
  },
});

/** The first road: an old stone bridge at sunset */
export function buildBridge(zone, road) {
  const B = new Batch(zone, 70),
    lamps = [];
  paving(B, road);
  viaduct(B, road);
  gates(B, road, lamps);
  islets(zone, B, road);
  B.finish(zone.root);
  sky(zone, road, lamps);
}
const loose = { collide: false };
const BRIDGE_STONE = { low: 0x8a8090, sides: [0xcfb5a4, 0xdcc6b0], middle: 0xecdcc4, kerb: [0x77708a, 0xd8c6b4] };
/** Three lanes of slabs with a kerb on both sides */
export function paving(B, road, tone = BRIDGE_STONE) {
  const { stand } = placing(road);
  const R = rng(41);
  for (const [a, b] of road.pieces) {
    const from = Math.max(a, FROM),
      rows = Math.max(1, Math.round((b - from) / 2.9)),
      len = (b - from) / rows;
    for (let i = 0; i < rows; i++) {
      const d = from + (i + 0.5) * len,
        slope = Math.atan2(road.at(d - 0.5).y - road.at(d + 0.5).y, 1),
        q = new THREE.Quaternion().setFromEuler(new THREE.Euler(slope, road.heading(d), 0, 'YXZ'));
      for (const l of [-1, 0, 1]) {
        const p = road.at(d, l * LANE);
        // the middle lane is paler, so the three can be told apart at a glance
        const g = stoneBlock(
          LANE - R.range(0.03, 0.09),
          0.7,
          len - R.range(0.03, 0.1),
          0,
          -0.36 + R.range(-0.02, 0.01),
          0,
          0,
          tone.low,
          l ? tone.sides[i % 4 ? 0 : 1] : tone.middle,
          i * 7 + l,
          0.07,
        );
        B.geo(g, new THREE.Matrix4().compose(V(p.x, p.y, p.z), q, V(1, 1, 1)), paint(), loose);
      }
      for (const s of [-1, 1])
        if (R() > 0.1)
          B.geo(
            stoneBlock(0.55, 0.46, len * 0.9, 0, 0.1, 0, R.range(-0.04, 0.04), ...tone.kerb, i + s, 0.08),
            stand(d, s * (HALF + 0.1)),
            paint(),
            loose,
          );
    }
  }
  // a brass lip on both sides of every gap, to be seen from far away
  for (const g of road.gaps)
    for (const d of [g.a - 0.2, g.b + 0.2])
      B.geo(stoneBlock(HALF * 2, 0.16, 0.34, 0, 0.02, 0, 0, C.brass, C.brassHi, d, 0.04), stand(d), paint(), loose);
}
export function viaduct(B, road) {
  const { stand } = placing(road);
  const span = 17;
  for (let d = FROM, i = 0; d < LENGTH - span; d += span, i++) {
    const m = d + span / 2,
      whole = !road.gaps.some(g => g.b > d - 1 && g.a < d + span + 1);
    if (whole) {
      const p = road.at(m);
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
        M4(p.x, p.y, p.z, road.heading(m) + PI / 2),
        paint(),
        { ...loose, shadow: false },
      );
    }
    if (road.solid(d))
      B.geo(stoneBlock(5.2, 50, 4.8, 0, -38, 0, 0, 0x2f2a4c, 0xa8949c, i, 0.3), stand(d), paint(), {
        ...loose,
        shadow: false,
      });
  }
}
/** Plain piers under the road, where there is no viaduct */
export function piers(B, road, { low, high, deep }) {
  const { stand } = placing(road);
  for (let d = FROM, i = 0; d < LENGTH - 6; d += 9, i++)
    if (road.solid(d - 2) && road.solid(d + 2))
      B.geo(stoneBlock(5.6, deep, 5, 0, -0.7 - deep / 2, 0, 0, low, high, i, 0.25), stand(d), paint(), {
        ...loose,
        shadow: false,
      });
}
/** strings: with flags across the road, where there is no roof */
export function gates(B, road, lamps, { strings = true } = {}) {
  const { spot, stand } = placing(road);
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
  if (!strings) return;
  for (let d = 26, i = 0; d < FINISH - 20; d += 34, i++) {
    if (!road.solid(d) || !road.solid(d + 3)) continue;
    const a = spot(d, -HALF - 0.7, HUNG),
      b = spot(d + 3, HALF + 0.7, HUNG),
      gs = [bunting(a, b, 1, i)].flat().map(g => g.geo ?? g);
    for (const [q, dd] of [
      [a, d],
      [b, d + 3],
    ]) {
      const y = road.at(dd).y;
      gs.push(
        stoneBlock(0.3, q.y - y + 0.5, 0.3, q.x, (q.y + y) / 2, q.z, road.heading(dd), C.wood, C.woodHi, i, 0.05),
      );
      lamps.push(q.clone().add(V(0, 0.35, 0)));
    }
    B.geo(merge(gs), M4(0, 0, 0), paint(), loose);
  }
}
const BRIDGE_TREES = d => (d < 260 ? ['blossom', 'birch'] : d < 520 ? ['birch', 'pine'] : ['pine', 'blossom']);
/** Islands close on both sides, with trees: what rushes past is what makes it feel fast */
export function islets(zone, B, road, { trees: kinds = BRIDGE_TREES, clear = 0 } = {}) {
  const { spot } = placing(road);
  const R = rng(523),
    top = createTerrainMaterial(),
    rock = createRockMaterial(),
    shapes = [0, 1, 2, 3].map(i => {
      const r = 3.4 + i * 0.9,
        isl = isletGeometry(r, i * 5 + 3);
      return { r, top: isl.buildTop(top).geometry, under: isl.buildUnder(rock).geometry };
    }),
    trees = {},
    plants = [];
  for (let d = -6; d < LENGTH; d += 15)
    for (const s of [-1, 1]) {
      const S = R.pick(shapes),
        p = spot(d + R.range(-4, 4), s * (HALF + clear + S.r + R.range(1.6, 7)), R.range(-3.4, 0.6)),
        M = M4(p.x, p.y, p.z, R() * 6);
      B.geo(S.top, M, top, { ...loose, shadow: false });
      B.geo(S.under, M, rock, { ...loose, shadow: false });
      const kind = R.pick(kinds(d));
      (trees[kind] ??= []).push({ pos: p.clone().setY(p.y - 0.15), scale: R.range(0.8, 1.2), yaw: R() * 6 });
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
export function sky(zone, road, lamps) {
  const { spot } = placing(road);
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
export const SHAPES = {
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
  // a stack of fallen stones with a red one among them, darker than the road and taller than Leo: go round it
  wall: () =>
    merge([
      stoneBlock(2.1, 1.15, 1.1, 0, 0.55, 0, 0.03, 0x2c2648, 0x6a5f8e, 11, 0.14),
      stoneBlock(1.84, 0.95, 1.02, 0.06, 1.58, 0, -0.06, ...RED, 12, 0.14),
      stoneBlock(1.3, 0.8, 0.9, -0.1, 2.48, 0, 0.14, 0x372f58, 0x7a6ea0, 13, 0.14),
    ]),
};
/** Where her claws are about to come down: a strip along the lane, in pieces that follow the road */
const PIECE = 1.3;
SHAPES.reach = () => {
  const side = x => tint(move(new THREE.BoxGeometry(0.16, 0.06, PIECE), x, 0.09, 0), 0xffffff),
    slant = s => tint(move(new THREE.BoxGeometry(0.2, 0.05, 1.15).rotateY(s * 0.9), s * 0.4, 0.08, 0), 0xffffff);
  return merge([
    side(-1),
    side(1),
    slant(1),
    slant(-1),
    tint(move(new THREE.BoxGeometry(2, 0.03, PIECE), 0, 0.06, 0), 0x3a1020, 0x3a1020, { vary: 0 }),
  ]);
};
/** Where her fire is about to land: a ring, and in it what it will be like */
SHAPES.flame = () =>
  merge([
    tint(new THREE.RingGeometry(0.82, 1.02, 28).rotateX(-Math.PI / 2).translate(0, 0.09, 0), 0xffffff),
    tint(new THREE.CircleGeometry(0.8, 24).rotateX(-Math.PI / 2).translate(0, 0.07, 0), 0x5a1608, 0x5a1608, {
      vary: 0,
    }),
    tint(new THREE.RingGeometry(0.28, 0.4, 20).rotateX(-Math.PI / 2).translate(0, 0.1, 0), 0xffffff),
  ]);
const GLOWS = ['reach', 'flame'];
const reachPaint = () =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.2, 0.75, 0.4),
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
/** Planks over every gap. show(open): takes them away where a run has its gaps. */
export function planks(zone, road) {
  const all = road.gaps.map((g, i) => {
    const gs = [],
      n = Math.round((g.b - g.a) / 0.62),
      step = (g.b - g.a) / n;
    for (let k = 0; k < n; k++) {
      const d = g.a + (k + 0.5) * step;
      gs.push(
        stoneBlock(HALF * 2 + 0.3, 0.2, step - 0.07, 0, -0.1, 0, 0, C.wood, C.woodHi, i * 9 + k, 0.03).applyMatrix4(
          placing(road).stand(d),
        ),
      );
    }
    const m = new THREE.Mesh(merge(gs), paint());
    m.receiveShadow = true;
    zone.root.add(m);
    return m;
  });
  return { all, show: open => all.forEach((m, i) => (m.visible = !open.includes(road.gaps[i]))) };
}
/** shapes: {kind: a function that builds it}. The place may have its own look for each kind. */
/** paints: materials for the kinds that are not plainly painted */
export function hurdles(zone, road, shapes = SHAPES, paints = {}) {
  const parts = {},
    { spot, stand } = placing(road);
  for (const [k, f] of Object.entries(shapes)) {
    const m = (parts[k] = new THREE.InstancedMesh(
      f(),
      (GLOWS.includes(k) ? reachPaint : paints[k])?.() ?? paint(),
      160,
    ));
    m.castShadow = m.receiveShadow = !paints[k] && !GLOWS.includes(k);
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
      const n = Object.fromEntries(Object.keys(parts).map(k => [k, 0]));
      for (const r of rows)
        if (
          d === -99 ||
          (r.d > d - 12 && r.d < d + 130 && !((r.kinds[0] === 'wave' || r.kinds.includes('ball')) && r.d > d + 60))
        )
          r.kinds.forEach((k, i) => {
            if (!parts[k] || (r.broken[i] && k !== 'reach')) return;
            if (k === 'reach') {
              // it is drawn from her end, and the nearer they are the wider it is
              const w = 1 - 0.45 * clamp((r.d - d) / 16);
              for (let a = PIECE / 2; a < r.len; a += PIECE)
                parts[k].setMatrixAt(n[k]++, stand(r.d + a, (i - 1) * LANE).scale(_s.set(w, 1, 1)));
              return null;
            }
            if (k === 'ball') {
              const to = (r.d - d) * RUSH;
              _e.set(-(r.d + to) / BALL, road.heading(r.d + to), 0, 'YXZ');
              _q.setFromEuler(_e);
              return parts[k].setMatrixAt(
                n[k]++,
                _m.compose(spot(r.d + to, (i - 1) * LANE, BALL), _q, _s.setScalar(1)),
              );
            }
            if (k === 'wave')
              return parts[k].setMatrixAt(n[k]++, stand(r.d + Math.max(0, r.d - d) * RUSH, (i - 1) * LANE));
            if (!['log', 'blade', 'strike', 'flame'].includes(k))
              return parts[k].setMatrixAt(n[k]++, stand(r.d, (i - 1) * LANE));
            if (k === 'strike' || k === 'flame') {
              const s = 1 - 0.3 * clamp((r.d - d) / WARN);
              return parts[k].setMatrixAt(n[k]++, stand(r.d, (i - 1) * LANE).scale(_s.setScalar(s)));
            }
            const off = offOf(r, i, r.d - d);
            if (k === 'blade') {
              _e.set(0, road.heading(r.d), Math.asin(off / (HANG - 1)), 'YXZ');
              return parts[k].setMatrixAt(n[k]++, _m.compose(spot(r.d, 0, HANG), _q.setFromEuler(_e), _s.setScalar(1)));
            }
            _e.set(0, road.heading(r.d), off / LOG, 'YXZ');
            return parts[k].setMatrixAt(n[k]++, _m.compose(spot(r.d, off, LOG), _q.setFromEuler(_e), _s.setScalar(1)));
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
export function glintSwarm(zone, road) {
  const { spot } = placing(road);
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
