// The meadow island: rolling grass, pond and waterfall alcove, blossom grove, ruins and the Undercroft door, hermit's camp, enemies, secrets.
import { ENEMIES } from '../../data/encounters.js';
import * as THREE from 'three';
import { G, rng } from '../../core/ctx.js';
import { flag } from '../../data/state.js';
import { buildRoadGate } from './roadgate.js';
import * as K from '../kinds.js';
import { beat } from '../../data/story.js';
import { CREATURES } from '../../actors/creatures.js';
import { createWater, createWaterfall } from '../../gfx/water.js';
import { rockGeometry } from '../../gfx/terrain.js';
import { Island } from './island.js';
import { HeightField } from './field.js';
import { fbm, noise2, curve, polyDist, clamp, M4, paint, glow, mesh, at, tint, merge } from './util.js';
import * as S from './shapes.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  PI = Math.PI;
export const MC = { x: 106, z: 6 },
  POND = { x: 96, z: 28, r: 8.6, y: 1.45 },
  MESA = { x: 80, z: 36, y: 10.5 },
  BASE = { x: 118, z: -36, y: 6 };
export const DOOR = { x: 128.5, z: 30.5, y: 3.2, nx: -Math.SQRT1_2, nz: -Math.SQRT1_2 };
const D = (f, s = 0) => [DOOR.x + DOOR.nx * f - DOOR.nz * s, DOOR.z + DOOR.nz * f + DOOR.nx * s]; // f in front of the facade, s to its side

export function meadowIsland() {
  const H = new HeightField((x, z) => {
    const e = Math.hypot(x - MC.x, z - MC.z);
    return (
      3.1 + fbm(x * 0.035, z * 0.035, 31, 2) * 2.3 + fbm(x * 0.11, z * 0.11, 32, 2) * 0.45 - Math.max(0, e - 42) * 0.1
    );
  });
  H.hill(138, -12, 21, 4.2).hill(84, -22, 17, 4.6).hill(118, 44, 14, 2.4).hill(146, 22, 13, 2);
  H.pad(99, -27, 5.4, 9.4, 2.4).pad(93.4, -30.5, 4.2, 7.2, 1.8).pad(127.6, -25.5, 4.6, 9, 2.2); // rock shoulders: the neck before the Skystair
  H.way(
    [
      [78, 37, MESA.y],
      [82, 35, MESA.y],
    ],
    8.2,
    2.1,
  );
  H.pad(71.5, 32.5, 4.4, 6.6, 1.6);

  H.way(
    [
      [...D(-9.6, -4.4), 10.4],
      [...D(-9.6, 4.4), 10.4],
    ],
    7.3,
    1.5,
  );
  H.pad(...D(-13, 9.5), 4, 7.2, 1.6);
  H.pad(...D(6.6), 7.4, DOOR.y, 3.2).way(
    [
      [...D(3), DOOR.y],
      [...D(-4.4), DOOR.y],
    ],
    2.35,
    0.5,
  );
  const paths = {
    main: curve([
      [56, 6, 2.3],
      [63, 5.6, 2.35],
      [72, 3.4, 2.9],
      [86, 2.6, 3.2],
      [100, 4, 3.2],
    ]),
    north: curve([
      [100, 4, 3.2],
      [106.4, -7, 3.5],
      [111, -18, 4.2],
      [115.4, -28, 5.3],
      [118, -36, 6],
    ]),
    east: curve([
      [100, 4, 3.2],
      [111, 11.4, 3.2],
      [117, 18, 3.2],
      [123, 25, 3.2],
    ]),
    camp: curve([
      [111, 11.4, 3.2],
      [125, 9.4, 3.7],
      [137, 11.4, 4.2],
      [143, 13.4, 4.3],
    ]),
    pond: curve([
      [95, 3, 3.2],
      [92.4, 11, 2.8],
      [94, 18.6, 2],
    ]),
    mesa: curve([
      [80, 2.8, 3.1],
      [72.4, 12, 3.6],
      [68.4, 22, 5],
      [71.5, 31, 6.6],
      [74.6, 37.6, 10.4],
    ]),
  };
  H.way(paths.main, 2, 4)
    .way(paths.north, 1.9, 4)
    .way(paths.east, 1.9, 4)
    .way(paths.camp, 1.5, 3.4)
    .way(paths.pond, 1.5, 3)
    .way(paths.mesa, 1.7, 2);
  H.pad(BASE.x, BASE.z, 6.4, BASE.y, 3).pad(143.4, 14, 4.6, 4.3, 3);
  H.add({ k: 'pad', x: POND.x, z: POND.z, r: POND.r - 3.4, y: -0.5, b: 4.6 });
  const out = curve([
      [98.6, 34, 1.35],
      [102, 41, 1.2],
      [104, 48, 1.0],
      [105, 57, 0.8],
    ]),
    top = curve([
      [76.6, 40.4, 10.4],
      [79.4, 37.4, 10.35],
      [84, 34, 10.3],
      [90, 31, 10.3],
    ]);
  H.cut(out, 0.9, 1.05, 1.7).cut(top, 0.8, 0.8, 0.9);
  H.way(
    [
      [91.4, 30.1, 1.7],
      [84.2, 33.8, 1.9],
    ],
    1.75,
    0.45,
  ); // alcove behind the falls
  const bump = (a, c, w, k) => Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) / w) * k;
  const R = a =>
    46 +
    noise2(Math.cos(a) * 1.6 + 8, Math.sin(a) * 1.6, 14) * 3 +
    noise2(Math.cos(a) * 5 + 2, Math.sin(a) * 5, 19) * 1.3 +
    bump(a, 0.82, 0.5, 11) +
    bump(a, 2.28, 0.4, 5) +
    bump(a, -1.29, 0.3, 5) +
    bump(a, 0.2, 0.3, 2);
  const shore = (x, z) => 1 - Math.max(0, Math.hypot(x - POND.x, z - POND.z) - POND.r - 0.1) / 1.9;
  const isl = new Island({
    id: 'meadow',
    cx: MC.x,
    cz: MC.z,
    R,
    height: H.at,
    segs: 260,
    rings: 72,
    depth: 34,
    seed: 9,
    spikes: 20,
    paths: [
      { pts: paths.main, w: 1.75 },
      { pts: paths.north, w: 1.6 },
      { pts: paths.east, w: 1.6 },
      { pts: paths.camp, w: 1.15 },
      { pts: paths.pond, w: 1.1 },
      { pts: paths.mesa, w: 1.15 },
    ],
    paved: [
      { x: 100, z: 4, r: 3.6, k: 0.9 },
      { x: D(6.6)[0], z: D(6.6)[1], r: 7.4, k: 0.85 },
      { x: BASE.x, z: BASE.z, r: 5.4, k: 0.8 },
      { x: 143, z: 14, r: 3.2, k: 0.7 },
    ],
    sand: (x, z) =>
      Math.max(
        shore(x, z),
        1 - Math.max(0, polyDist(out, x, z).d - 1.7) / 1.4,
        1 - Math.max(0, polyDist(top, x, z).d - 1.2) / 0.8,
      ),
  });
  Object.assign(isl, { pathsBy: paths, out, top, H });
  return isl;
}

export function buildBridge(zone, B) {
  const x0 = 36.6,
    L = 25.4,
    z = 6,
    b = S.bridge(L, 5.2, 2.06, 2.32, 1.3);
  B.geo(b.geo, M4(x0, 0, z), paint(), { collide: false });
  const n = 14;
  for (let i = 0; i < n; i++) {
    const t0 = i / n,
      t1 = (i + 1) / n,
      ya = b.Y(t0),
      yb = b.Y(t1),
      l = Math.hypot(L / n, yb - ya);
    const p = Math.atan2(yb - ya, L / n);
    zone.physics.addBox(V(x0 + (L * (t0 + t1)) / 2, (ya + yb) / 2 - 0.3, z), V(5.3, 0.62, l + 0.12), PI / 2, -p);
    for (const s of [-1, 1])
      zone.physics.addBox(
        V(x0 + (L * (t0 + t1)) / 2, (ya + yb) / 2 + 0.5, z + s * 2.82),
        V(0.75, 1.1, l + 0.1),
        PI / 2,
        -p,
      );
  }
  zone.bridgeY = x => b.Y(clamp((x - x0) / L));
  zone.bridge = { x0, L, z };
  for (const [t, s] of [
    [0.02, -1],
    [0.02, 1],
    [0.98, -1],
    [0.98, 1],
    [0.5, -1],
    [0.5, 1],
  ]) {
    const x = x0 + L * t,
      y = b.Y(t);
    B.geo(S.stoneBlock(1.1, 2.6, 1.1, 0, 0.5, 0, 0, S.C.stone, S.C.stoneHi, 3), M4(x, y, z + s * 2.95), paint());
    B.geo(S.stoneBlock(1.36, 0.3, 1.36, 0, 1.9, 0, 0, S.C.warm, S.C.cream, 3), M4(x, y, z + s * 2.95), paint(), {
      collide: false,
    });
    B.prop('h_lantern_standing', x, y + 2.05, z + s * 2.95, { col: 'none' });
    zone.lanterns.push(V(x, y + 2.5, z + s * 2.95));
  }
  K.glintTrail(zone, {
    points: [V(41, b.Y(0.18) + 0.9, 6), V(49.3, b.Y(0.5) + 0.9, 6), V(58, b.Y(0.84) + 0.9, 6)],
    n: 5,
  });
}

export function buildMeadow(zone, isl, B) {
  const y = (x, z) => isl.y(x, z) ?? 0,
    P = (x, z, dy = 0) => V(x, y(x, z) + dy, z),
    R = rng(515),
    ph = zone.physics,
    geo = (g, x = 0, yy = 0, z = 0, yaw = 0, o) => B.geo(g, M4(x, yy, z, yaw), paint(), o),
    keepR = (x, z, r) => zone.keepOut.push([x, z, r]);
  const p = (id, x, z, o = {}) => B.prop(id, x, y(x, z) + (o.dy ?? 0), z, { scale: 1, col: 'box', ...o });
  // ---- water
  {
    const g = new THREE.CircleGeometry(POND.r + 1.3, 36);
    g.rotateX(-PI / 2);
    g.translate(POND.x, POND.y, POND.z);
    zone.addWater(createWater(g, {}));
    zone.addWater(createWater(zone.ribbon(isl.out, 2.0, -0.45, isl), { flow: { x: 0.1, z: 1 } }));
    zone.addWater(createWater(zone.ribbon(isl.top, 1.35, -0.4, isl), { flow: { x: 1, z: -0.4 } }));
    const yw = Math.atan2(0.894, -0.447);
    zone.addWater(createWaterfall({ top: V(90.35, 10.05, 30.75), width: 3.9, height: 8.7, yaw: yw }));
    const e = isl.out.at(-2),
      d = V(e[0] - MC.x, 0, e[1] - MC.z).normalize(),
      rr = isl.polar(e[0], e[1]).R;
    zone.addWater(
      createWaterfall({
        top: V(MC.x + d.x * (rr + 0.7), 0.55, MC.z + d.z * (rr + 0.7)),
        width: 4,
        height: 26,
        yaw: Math.atan2(d.x, d.z),
      }),
    );
    zone.fallPos = V(90.3, POND.y, 30.7);
    zone.emit('mist', V(90.8, POND.y + 0.3, 30.4));
  }
  // ---- boulders: clusters that frame, never single dots
  const rocks = [0, 1, 2, 3].map(i => rockGeometry(i + 3, { size: 1, squash: 0.8 }));
  const rock = (x, z, s, dy = -0.25, col = true, o = {}) => {
    const m = new THREE.Matrix4().compose(
      V(x, (o.y ?? y(x, z)) + s * dy, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(R.range(-0.2, 0.2), R() * 6, R.range(-0.2, 0.2))),
      V(s * R.range(0.85, 1.2), s * R.range(0.8, 1.15) * (o.sy ?? 1), s * R.range(0.85, 1.2)),
    );
    B.geo(R.pick(rocks), m, zone.rockMat, { collide: col });
    if (s > 0.7) keepR(x, z, s * 0.95);
  };
  zone.rock = rock;
  for (const [x, z, s] of [
    [66, -6, 1.7],
    [68, -8.4, 1.1],
    [64.6, -9, 0.7],
    [74, 9.4, 0.9],
    [89, 6.8, 1.1],
    [90.4, 7.4, 0.6],
    [104, -14, 1.4],
    [102.4, -15.8, 0.9],
    [118, -12, 1.3],
    [119.6, -13, 0.8],
    [121, 4, 1.2],
    [104.6, 21, 1.5],
    [105.8, 23, 1],
    [88, 21.6, 1.3],
    [86.4, 20.2, 0.8],
    [87.4, 38, 1.6],
    [102.8, 35.4, 1.2],
    [130, 16.6, 1],
    [150, 2, 1.8],
    [148.4, 0.4, 1.1],
    [111, 47, 1.7],
    [113, 46, 0.9],
    [94, -34.6, 1.6],
    [124.4, -30.4, 1.4],
    [131, -28.6, 1.7],
    [104, -31, 1.3],
    [84, -30, 1.8],
    [81.6, -30.6, 1.1],
    [66, 20, 1.2],
    [148, 26, 1.6],
  ])
    rock(x, z, s);
  for (const [x, z, s] of [
    [105.4, -24.8, 1.8],
    [121.2, -22.4, 1.9],
    [122.8, -20.6, 1.2],
    [104.2, -22.6, 1.1],
  ])
    rock(x, z, s, -0.1);
  // alcove lintel behind the falls
  {
    const q = t => [91.2 - 0.894 * t, 30.2 + 0.447 * t];
    for (const [t, s, sy] of [
      [2.2, 2.5, 0.62],
      [4.2, 2.7, 0.6],
      [6.4, 2.8, 0.65],
    ]) {
      const [x, z] = q(t);
      rock(x, z, s, 0, true, { y: 7.7 + t * 0.02, sy });
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const [x, z] = q(1.5 + i * 1.8);
        rock(x + 0.447 * s * 2.75, z + 0.894 * s * 2.75, 1.25, 0, true, { y: 2.2 + R() * 0.8, sy: 1.9 });
      }
    for (const s2 of [-1.7, 1.8]) zone.vine(90.6 + 0.447 * s2, 9.4, 30.9 + 0.894 * s2, Math.atan2(0.894, -0.447), 1.5);
    const [cx, cz] = q(6.4);
    for (const [ox, oz, s] of [
      [0.5, 0.9, 0.9],
      [1.4, -0.8, 0.6],
    ])
      zone.crystal(cx - ox, 1.8, cz + oz, s, 0x5fe3e0);
    zone.alcove = V(cx, y(cx, cz), cz);
  }
  // ---- ruined arches along the road north, a giant's colonnade you walk through
  const col = (x, z, h, r = 0.9, yaw = 0, broken = true) => {
    const gs = [];
    let yy = 0;
    gs.push(S.stoneBlock(r * 3, 0.6, r * 3, 0, 0.1, 0, 0, S.C.stoneLo, S.C.stoneHi, 1, 0.12));
    yy = 0.4;
    const dr = 1.35;
    let i = 0;
    while (yy < h) {
      const g = new THREE.CylinderGeometry(r * (1 - yy * 0.012), r * (1.02 - yy * 0.012), dr * 0.97, 10);
      gs.push(
        tint(at(g, R.range(-0.05, 0.05), yy + dr / 2, R.range(-0.05, 0.05), R()), 0x807f96, 0xd2c9c4, {
          seed: i++,
          vary: 0.12,
        }),
      );
      yy += dr;
    }
    if (!broken) gs.push(S.stoneBlock(r * 2.9, 0.7, r * 2.9, 0, yy + 0.3, 0, 0, S.C.warm, S.C.cream, 2, 0.12));
    else
      gs.push(
        tint(
          at(new THREE.CylinderGeometry(r * 0.5, r * 0.95, 0.7, 7), 0.12, yy + 0.2, 0.05, 0, 0.12),
          0x807f96,
          0xd2c9c4,
        ),
      );
    geo(merge(gs), x, y(x, z) - 0.15, z, yaw);
    keepR(x, z, r * 1.8);
    return y(x, z) + yy + 0.5;
  };
  const arch = (x, z, yaw, w, h, skip) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      r = w / 2;
    for (const q of [-1, 1]) col(x + c * q * r, z - s * q * r, h, 0.95, yaw, false);
    const top = y(x, z) + h + 1.1;
    const g = S.voussoirs(r - 0.3, 1.7, 13, 1.25, 0x8a879a, 0xdccfc0, 4).filter((_, i) => !skip?.includes(i));
    geo(merge(g), x, top, z, yaw);
  };
  arch(110.2, -14.6, 0.42, 7.4, 5.4);
  arch(113.6, -23.4, 0.38, 7.4, 5.4, [7, 8, 9, 10]);
  for (const [x, z, h] of [
    [104.6, -9, 3.2],
    [116.4, -12.4, 1.8],
    [107.8, -19.8, 2],
    [119.8, -27.2, 4.4],
  ])
    col(x, z, h, 0.8);
  // a toppled column and mossy blocks near the crossroads
  {
    const gs = [];
    for (let i = 0; i < 5; i++)
      gs.push(
        tint(
          at(
            new THREE.CylinderGeometry(0.92, 0.95, 1.6, 10),
            i * 1.85 + (i > 2 ? 0.5 : 0),
            0.62,
            (i > 2 ? 0.7 : 0) + R() * 0.15,
            0,
            0,
            PI / 2,
          ),
          0x807f96,
          0xd2c9c4,
          { seed: i, vary: 0.12 },
        ),
      );
    geo(merge(gs), 86, y(88, -4.6) - 0.1, -5.6, -0.35);
    keepR(89.4, -4.4, 3.6);
  }
  geo(S.paving(1.2, 3.5, 12, 1.1), 100, y(100, 4) - 0.01, 4, 0, { collide: false, shadow: false }); // crossroads waystone
  {
    const gs = [
      S.stoneBlock(1.5, 0.5, 1.5, 0, 0.2, 0),
      S.stoneBlock(0.9, 3.2, 0.9, 0, 1.9, 0, 0, S.C.stone, S.C.stoneHi, 4, 0.16),
      S.stoneBlock(1.25, 0.35, 1.25, 0, 3.6, 0, 0, S.C.warm, S.C.cream),
    ];
    geo(merge(gs), 100, y(100, 4), 4);
    B.geo(new THREE.OctahedronGeometry(0.42, 0), M4(100, y(100, 4) + 4.5, 4), glow(0x5fe3e0, 1.6), { collide: false });
  }
  // ---- the Undercroft facade
  buildDoor(zone, B, y, p, geo, col, rock);
  // ---- hermit's camp
  {
    const x = 144.4,
      z = 15.4;
    B.prop('m_tent', x, y(x, z) - 0.05, z, { yaw: 0.5, scale: 6.6, col: 'none' });
    for (const [a, b2] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      ph.addBox(V(x + a * 1.45, y(x, z) + 1.4, z + b2 * 1.45), V(0.35, 2.8, 0.35), 0.5);
    ph.addBox(V(x, y(x, z) + 3.05, z), V(3.4, 0.5, 3.4), 0.5);
    keepR(x, z, 3);
    p('d_bed_floor', x + 0.3, z + 0.4, { yaw: 0.5, col: 'none' });
    p('d_barrel_small', x + 2.4, z - 1.4);
    p('d_table_small_decorated_A', x - 2.4, z + 1.3);
    p('d_crates_stacked', x + 2.2, z + 2.6, { yaw: 0.8 });
    p('h_bench', 139.9, 12.6, { yaw: 0.7 });
    p('d_shelf_small_candles', x + 1.2, z + 1.4, { col: 'none', dy: 0.4 });
    const cx = 141.6,
      cz = 14.8,
      cy = y(cx, cz);
    const gs = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      gs.push(
        S.stoneBlock(0.42, 0.34, 0.3, Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75, -a, S.C.stoneLo, S.C.stoneHi, i),
      );
    }
    for (let i = 0; i < 4; i++)
      gs.push(
        S.timber(0.18, 1.1, 0.18, Math.cos(i * 1.57) * 0.22, 0.4, Math.sin(i * 1.57) * 0.22, -i * 1.57, 0, 0.5, i),
      );
    geo(merge(gs), cx, cy, cz, 0, { collide: false });
    ph.addCylinder(V(cx, cy + 0.3, cz), 0.8, 0.9, 8);
    zone.fires.push(V(cx, cy + 0.35, cz));
    // his telescope, trained on the drowned bell
    geo(
      merge([
        S.timber(0.1, 1.8, 0.1, -0.3, 0.8, 0.2, 0, 0.25, 0.2),
        S.timber(0.1, 1.8, 0.1, 0.3, 0.8, 0.2, 0, 0.25, -0.2),
        S.timber(0.1, 1.8, 0.1, 0, 0.8, -0.3, 0, -0.35),
        tint(at(new THREE.CylinderGeometry(0.14, 0.22, 1.9, 8), 0, 1.8, 0, 0, 1.25), S.C.brass, S.C.brassHi, {
          flat: false,
        }),
      ]),
      147.4,
      y(147.4, 10.4),
      10.4,
      -1.2,
      { collide: false },
    );
  }
  // wayside details
  for (const [x, z, yw] of [
    [66, 3.2, -0.2],
    [78, 0.6, 0],
    [90, 0.6, 0],
    [104.6, -1.8, 1.9],
    [109, -12, 1.9],
    [111.6, 14.6, -2.6],
    [118.2, 14.8, 0.8],
    [130, 7.6, 0],
  ]) {
    B.prop('h_post_lantern', x, y(x, z) - 0.05, z, { yaw: yw, col: 'none' });
    ph.addCylinder(V(x, y(x, z) + 1.5, z), 0.22, 3.4, 6);
    zone.lanterns.push(V(x + Math.sin(yw) * 0.95, y(x, z) + 2.35, z + Math.cos(yw) * 0.95));
  }
  p('m_wheelbarrow', 70.4, 6.4, { scale: 5.2, yaw: 1.9 });
  p('m_sack', 71.6, 7.4, { scale: 6 });
  p('m_sack', 71.2, 8.1, { scale: 6, yaw: 1.2 });
  zone.meadowEntities = () => meadowEntities(zone, isl, { y, P });
}

function buildDoor(zone, B, y, p, geo, col, rock) {
  const yaw = Math.atan2(DOOR.nx, DOOR.nz),
    Y = DOOR.y,
    W = (f, s, dy = 0) => {
      const q = D(f, s);
      return V(q[0], Y + dy, q[1]);
    };
  const r = 2.75;
  const gs = [tint(at(S.archPanel(12.5, 9.4, r * 2 - 0.2, r, 1.6), 0, 0, 0), 0x6b6d88, 0xc4bcc0, { vary: 0.03 })];
  for (const g of S.voussoirs(r + 0.05, 2.1, 13, 0.95, 0x9a90a0, 0xe6d6ba, 6)) gs.push(at(g, 0, r, 0.1));
  for (const x of [-6.1, -3.95, 3.95, 6.1]) {
    let yy = -0.3;
    for (let i = 0; i < 7; i++) {
      gs.push(
        S.stoneBlock(i % 2 ? 1.25 : 1.05, 1.42, 1.1, x, yy + 0.7, 0.95, 0, 0x7d7c96, 0xcfc6c4, i + x * 3 + 40, 0.12),
      );
      yy += 1.45;
    }
    gs.push(S.stoneBlock(1.6, 0.45, 1.5, x, 9.9, 0.95, 0, S.C.warm, S.C.cream, 4));
  }
  gs.push(S.stoneBlock(14.4, 0.9, 2.6, 0, 9.55, 0.1, 0, 0x8a879a, 0xdccfc0, 7, 0.16));
  gs.push(S.stoneBlock(9.4, 1.2, 1.9, 0, 10.5, 0, 0, 0x7d7c96, 0xcfc6c4, 8, 0.16));
  gs.push(S.stoneBlock(5, 1.1, 1.5, 0.6, 11.5, 0, 0, 0x8a879a, 0xdccfc0, 9, 0.16));
  gs.push(S.stoneBlock(6.2, 0.3, 6, 0, 6.5, -3.2, 0, S.C.dark, S.C.stoneLo)); // tunnel roof
  const f = D(0);
  geo(merge(gs), f[0], Y, f[1], yaw); // tunnel: black throat with a cyan breath
  {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(6, 7), new THREE.MeshBasicMaterial({ color: 0x050914 }));
    const q = D(-3.6);
    t.position.set(q[0], Y + 3, q[1]);
    t.rotation.y = yaw;
    zone.root.add(t);
    const g2 = merge([
      S.stoneBlock(1, 6.8, 5, -r - 0.45, 3, -2.6, 0, S.C.dark, S.C.stoneLo, 2),
      S.stoneBlock(1, 6.8, 5, r + 0.45, 3, -2.6, 0, S.C.dark, S.C.stoneLo, 3),
    ]);
    geo(g2, f[0], Y, f[1], yaw);
  }
  const sd = S.sealDoor(r + 0.12),
    door = new THREE.Group(),
    sig = new THREE.MeshStandardMaterial({ color: 0x123c46, emissive: 0x5fe3e0, emissiveIntensity: 0.7 });
  door.add(mesh(sd.geo), mesh(sd.sigil, sig, false));
  const inner = new THREE.Group();
  inner.position.set(f[0], Y + r, f[1]);
  inner.rotation.y = yaw;
  inner.add(door);
  door.position.z = -0.35;
  zone.root.add(inner);
  const blocker = new THREE.Mesh(new THREE.BoxGeometry(r * 2 + 0.4, r * 2 + 1, 1));
  blocker.position.copy(inner.position);
  blocker.rotation.y = yaw;
  blocker.updateMatrixWorld();
  const colr = zone.physics.addDynamic(blocker);
  let k = flag('shard_sky') ? 1 : 0,
    tgt = k;
  const pose = () => {
    const e = k * k * (3 - 2 * k);
    door.position.x = -e * (r * 2 + 0.3);
    door.rotation.z = e * 2.0;
    door.visible = k < 0.985;
  };
  pose();
  colr.enabled = !k;
  const roll = () => {
    tgt = 1;
    G.audio.play('door_open', { pos: inner.position });
    G.vfx.burst('dust', W(1, 0, 0.3), { count: 24, scale: 1.6 });
    if (G.player.position.distanceTo(inner.position) < 40) G.gfx.shake?.(0.25, 1.6);
  };
  zone.onFlag(q => {
    if (q === 'shard_sky') tgt = tgt || 0.001;
  }); // opens when Bram comes back within sight, so the moment is seen
  zone.onUpdate(dt => {
    sig.emissiveIntensity = 0.55 + Math.sin(G.time.now * 1.6) * 0.3 + (tgt ? 1.2 : 0);
    if (tgt === 0.001 && G.mode === 'field' && G.player.position.distanceTo(inner.position) < 24) roll();
    if (tgt === 1 && k < 1) {
      k = Math.min(1, k + dt / 2.4);
      pose();
      if (k > 0.6) colr.enabled = false;
    }
  });
  zone.undercroftDoor = {
    get open() {
      return k > 0.9;
    },
    pos: inner.position,
  };
  geo(S.paving(0.6, 6.6, 9, 1.2), ...[D(6.6)[0], Y, D(6.6)[1]], 0, { collide: false, shadow: false });
  col(...D(4.5, 8.2), 6.6, 1, yaw, false);
  col(...D(4.5, -8.2), 4.4, 1, yaw);
  col(...D(10.5, 8.2), 3, 1, yaw);
  col(...D(10.5, -8.2), 6.6, 1, yaw, false);
  const pr = (id, a, b, o = {}) => {
    const q = D(a, b);
    return p(id, q[0], q[1], o);
  };
  pr('d_rubble_large', 2.3, 9, { yaw: yaw + 0.5, scale: 0.8, col: 'mesh' });
  pr('d_rubble_half', 2.2, -10.4, { yaw: yaw - 0.3, scale: 0.8, col: 'mesh' });
  pr('h_grave_A_destroyed', 7.6, 7.6, { yaw: yaw - 1 });
  pr('h_bench', 9.5, -6.2, { yaw: yaw + 1.5 });
  for (const s of [-1, 1]) {
    const q = D(1.9, s * 3.7);
    zone.crystal(q[0], Y - 0.1, q[1], 0.85, 0x5fe3e0);
  }
  for (const [a, b, s] of [
    [-1.4, 8.6, 1.9],
    [-1.2, -8.8, 2.2],
    [0.2, 11.4, 1.5],
    [-0.2, -11.6, 1.4],
  ]) {
    const q = D(a, b);
    rock(q[0], q[1], s);
  }
  for (const [s2, h, k] of [
    [-5, 9.3, 1.9],
    [-2.6, 9.1, 1.2],
    [3.2, 9.2, 1.5],
    [5.4, 9.2, 2.1],
    [6.6, 8.8, 1.4],
  ]) {
    const q = D(1.62, s2);
    zone.vine(q[0], Y + h, q[1], yaw, k);
  }
  zone.spawns.undercroft_door = { pos: W(6.2, 0, 0.1), yaw: yaw, pitch: 0.1 };
  zone.doorTrigger = W(-1.9, 0, 0);
  zone.doorYaw = yaw;
}

function meadowEntities(zone, isl, { y, P }) {
  const has = id => (CREATURES[id] ? id : 'skel_minion');
  const en = (id, x, z, encounter, actor, o = {}) =>
    K.enemy(zone, { id, pos: P(x, z, 0.05), encounter, actor: has(actor), arena: 'meadow', roam: 6, ...o });
  if (flag('gate_cleared') || true) {
    en('m_murk1', 78, -10, 'field_murk', 'murkling');
    en('m_murk2', 120, 12, 'field_murk', 'murkling', { roam: 5 });
    en('m_bones1', 99, -17, 'field_bones', 'skel_minion', { roam: 5 });
    en('m_wisp1', 135, -14, 'field_wisps', 'gloomwisp', { roam: 7 });
    en('m_mixed1', 73, 18, 'field_mixed', 'thornback', { roam: 5 });
    en('m_mixed2', 113, 36, 'field_mixed', 'thornback', { roam: 6 });
    en('m_wisp2', 106, 40, 'field_wisps', 'gloomwisp', { roam: 4 });
  }
  // strays: some are about from the start, the rest come out once the Grave Marshal has gone
  const wild = (id, x, z, encounter, o) => {
    const d = ENEMIES[id];
    en('m_stray_' + id, x, z, encounter, d.actor, { actorOpts: { look: d.look, scale: d.scale }, minutes: 2, ...o });
  };
  wild('cinderkin', 112, 4, 'wild_cinder', { roam: 4 });
  wild('rimeling', 104, 17, 'wild_rime', { roam: 3 });
  wild('frostwick', 146, 4, 'wild_frostwick', { roam: 4 });
  const later = () => {
    wild('gildling', 128, 24, 'wild_gild', { roam: 5, speed: 7 });
    wild('stormwick', 112, -34, 'wild_stormwick', { roam: 5 });
    wild('dawnwick', 88, 12, 'wild_dawn', { roam: 3 });
    wild('emberback', 78, 21, 'wild_ember', { roam: 4 });
    wild('mossback', 144, -10, 'wild_moss', { roam: 3 });
    wild('thunderquill', 134, 4, 'wild_thunder', { roam: 4 });
  };
  if (flag('marshal_defeated')) later();
  else
    zone.onFlag(k => {
      if (k === 'marshal_defeated') later();
    });
  K.npc(zone, {
    id: 'wick',
    pos: P(140.2, 16.6),
    yaw: -1.9,
    actor: 'mage',
    actorOpts: { recolor: { from: 265, width: 70, to: 95, sat: 0.6, light: 0.95 } },
    name: 'Wick',
    idle: 'Sit_Floor_Idle',
  });
  K.savePoint(zone, { id: 'save_meadow', pos: P(96.6, -1), spawn: 'meadow_cross' });
  K.savePoint(zone, { id: 'save_ruin', pos: V(D(9.6, 4.6)[0], DOOR.y, D(9.6, 4.6)[1]), spawn: 'undercroft_door' });
  zone.spawns.meadow_cross = { pos: P(96, 2, 0.1), yaw: PI * 0.82 };
  K.sign(zone, {
    pos: P(102.6, 1.2),
    yaw: -2.2,
    text: 'North: the Skystair (closed for repairs since the sky fell down).\nEast: the old ruins. Please do not knock.\nSouth: the pond. The fish are fine. Ask them.',
  });
  K.sign(zone, { pos: P(66.4, 8.2), yaw: -1.2, text: 'Beware of the Murk. It is not fog. Fog does not hum.' });
  K.sign(zone, {
    pos: P(112.6, -30.6),
    yaw: 0.5,
    text: 'THE SKYSTAIR. Jump, then jump again in the air. Falling is free and has no age limit.',
  });
  // chests: one in sight, the rest earned
  K.chest(zone, {
    id: 'ow_mesa',
    pos: V(77, y(77, 34), 33.6),
    yaw: 1.2,
    contents: [{ item: 'hi_potion', n: 2 }, { glints: 30 }],
  });
  K.chest(zone, { id: 'ow_falls', pos: zone.alcove, yaw: Math.atan2(0.894, -0.447), contents: [{ chime: 'volt' }] });
  K.chest(zone, { id: 'ow_grove', pos: P(148.6, -8, 0), yaw: -1.9, contents: [{ item: 'ether', n: 2 }] });
  K.chest(zone, {
    id: 'ow_shoulder',
    pos: V(98.6, y(98.6, -27.6), -27.6),
    yaw: 0.6,
    contents: [{ item: 'tonic', n: 1 }, { glints: 25 }],
  });
  K.chest(zone, {
    id: 'ow_ruin_top',
    pos: V(D(-6.4, -4)[0], y(...D(-6.4, -4)), D(-6.4, -4)[1]),
    yaw: zone.doorYaw,
    contents: [{ item: 'bomb', n: 3 }, { glints: 40 }],
  });
  K.feather(zone, { id: 'ow_feather_mesa', pos: P(84.6, 40.4, 1.2) });
  K.feather(zone, { id: 'ow_feather_grove', pos: P(137.2, -30.4, 1.2) });
  buildRoadGate(zone, P);
  // breadcrumbs
  const tr = (pts, n, dy = 0.9) => K.glintTrail(zone, { points: pts.map(([x, z]) => P(x, z, dy)), n });
  tr(
    [
      [66, 5],
      [76, 3],
      [86, 2.7],
    ],
    6,
  );
  tr(
    [
      [104.6, -4],
      [109.4, -14],
      [113, -23],
    ],
    7,
  );
  tr(
    [
      [91.6, 12],
      [93, 18],
      [91.4, 21.6],
    ],
    4,
  );
  tr(
    [
      [70.8, 14],
      [68.4, 22],
      [71.4, 31],
      [74.8, 37],
    ],
    8,
  );
  tr(
    [
      [106, 8],
      [114, 14.6],
      [119.6, 21.4],
    ],
    6,
  );
  tr(
    [
      [128, -4],
      [134, -8],
      [141, -9],
      [146, -8.4],
    ],
    7,
  );
  tr(
    [
      [107, 31],
      [112, 38],
      [113, 44],
    ],
    5,
  );
  for (const [x, z, k] of [
    [139.4, 18.8, 'pot'],
    [140.4, 19.4, 'pot'],
    [68.6, 8.8, 'crate'],
    [87.6, -7.2, 'pot'],
    [105.6, -11.4, 'pot'],
    [117.6, -14.4, 'pot'],
    [122.4, -33.6, 'pot'],
    [113.4, -36.8, 'pot'],
    [147.6, 18, 'barrel'],
  ])
    K.breakable(zone, { pos: P(x, z), kind: k });
  for (const [a, b] of [
    [3, 5.4],
    [3.6, 6.2],
    [2.8, -6],
  ])
    K.breakable(zone, { pos: V(D(a, b)[0], DOOR.y, D(a, b)[1]), kind: 'pot' });
  K.blockHit(zone, { pos: P(88.6, 0.6, 3.6), contents: [{ glints: 5 }] });
  K.blockHit(zone, { pos: P(109.6, 7.4, 3.6), contents: [{ glints: 5 }] });
  K.blockHit(zone, { pos: V(73, 6.6 + 3.7, 32), contents: [{ item: 'potion', n: 1 }] });
  // story triggers
  K.trigger(zone, {
    id: 'gate_ambush',
    pos: V(48.5, zone.bridgeY(48.5), 6),
    size: [3, 5, 6],
    once: false,
    when: () => flag('met_maren') && !flag('gate_cleared'),
    onEnter: () => beat('gate_ambush'),
  });
  for (const [x, z, w, id] of [
    [112.8, -20.8, 19, 'a'],
    [116.6, -31, 17, 'b'],
  ])
    K.trigger(zone, {
      id: 'sable_rescue_' + id,
      pos: P(x, z),
      size: [w, 12, 3],
      once: false,
      when: () => flag('gate_cleared') && !flag('sable_joined'),
      onEnter: () => beat('sable_rescue'),
    });
  K.trigger(zone, {
    id: 'undercroft_enter',
    pos: zone.doorTrigger,
    size: [3.6, 5, 3.6],
    once: false,
    when: () => flag('shard_sky') && zone.undercroftDoor.open,
    onEnter: () => G.flow.goto('undercroft', 'entrance'),
  });
}
