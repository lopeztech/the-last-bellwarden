// OWNER: dungeon. The high gallery (glide gauntlet), the antechamber where the watch is kept, and the Hollow Warden's rotunda.
import * as THREE from 'three';
import { G, rng, wait, tween, ease, smooth } from '../../core/ctx.js';
import { flag, setFlag } from '../../data/state.js';
import { beat } from '../../data/story.js';
import { createActor } from '../../actors/character.js';
import { Room, V, WARM, CYAN, MOON, VIOLET, ROSE, AMBER, mat4 } from './builder.js';
import { PAL, mulc, lin, bellGeometry, bellColor, Mesher } from './geo.js';
import { savedGate, Portcullis, chain, opened, markOpen, exitLight, sfx, fx } from './mech.js';
import * as K from '../kinds.js';
const PI = Math.PI;
export function buildNorth(dg) {
  gallery(dg);
  ante(dg);
  boss(dg);
}
function gallery(dg) {
  const y = 13,
    r = new Room(dg, 'gallery', {
      boxes: [
        { x0: -40, x1: -15.6, y0: 1, y1: 38, z0: -60, z1: -27 },
        { x0: -15.6, x1: 3.4, y0: 12, y1: 24, z0: -32.6, z1: -26 },
        { x0: -15.6, x1: -10, y0: 16, y1: 26, z0: -57.4, z1: -52.6 },
      ],
      y,
      amb: [
        [0.12, 0.2, 0.27],
        [0.05, 0.1, 0.15],
      ],
      fade: [24, 34],
      deep: 10,
      links: ['hall', 'ante'],
      see: [
        ['hall', p => p.x > -16],
        ['ante', p => p.y > 15],
      ],
    });
  // passage behind the balcony
  r.floor(-15.8, -32.6, 3.4, -26.6, { y, style: 'flag' });
  r.wall(-14, -27, 3.4, -27, { h: 10, inward: [0, -1], openings: [{ at: 14, w: 4.4, h: 5.8 }] })
    .wall(3.4, -32.6, 3.4, -27, { h: 10, inward: [-1, 0] })
    .wall(-14, -32.6, 3.4, -32.6, { h: 10, inward: [0, 1] });
  r.sconce(0, y + 3, -32.5, 0, { i: 1.7 }).sconce(-9, y + 3, -27.1, PI, { i: 1.5 });
  r.crystals(2.6, y, -31.8, 5, 1, { i: 0.9, r: 8 });
  r.tile('d_banner_blue', -5, y + 4, -32.45, 0, 1.3);
  K.breakable(dg, { pos: V(2.4, y, -28.2), kind: 'pot' });
  K.glintTrail(dg, { points: [V(-2, y + 0.9, -29.6), V(-12, y + 0.9, -29.6)], n: 5 });
  const W = { y: y - 9, h: 27, kit: false, blockW: 2.3, rowH: 1.25, col: PAL.slate };
  r.wall(-15.6, -60, -15.6, -27, { ...W, openings: [], y: y + 9.5, h: 9 }); // upper east wall
  r.wall(-15.6, -52.6, -15.6, -32.2, { ...W, h: 18.5 })
    .wall(-15.6, -60, -15.6, -57.4, { ...W, h: 18.5 })
    .wall(-15.6, -57.4, -15.6, -52.6, { ...W, h: 13 })
    .wall(-15.6, -57.4, -15.6, -52.6, { ...W, y: 17, h: 5.5, openings: [{ at: 2.4, w: 4, h: 5 }] })
    .wall(-15.6, -32.2, -15.6, -27, { ...W, h: 9 })
    .wall(-15.6, -32.2, -15.6, -27, { ...W, y, h: 9.5, openings: [{ at: 2.5, w: 4.4, h: 5.6 }] });
  r.wall(-40, -27, -15.6, -27, W).wall(-40, -60, -40, -27, W).wall(-40, -60, -15.6, -60, W);
  // ---- 1. the spiked gallery
  r.floor(-40, -32.6, -15.4, -27, { y, style: 'flag', edge: 'n', drop: 5 });
  for (const [x, ph] of [
    [-21.5, 0],
    [-27, 0.5],
    [-32.5, 1],
  ])
    K.spikes(dg, { pos: V(x, y, -29.8), size: 5.4, period: 3, phase: ph });
  K.glintTrail(dg, { points: [V(-24.2, y + 0.9, -29.8), V(-29.8, y + 0.9, -29.8)], n: 2 });
  // ---- 2. crumbling stones
  for (const z of [-36.6, -41.4]) K.crumble(dg, { pos: V(-36, y, z), size: [3, 0.8, 3] });
  r.floor(-40, -56.4, -31, -46, { y, style: 'cool', edge: 'nse', drop: 5 });
  r.m.boxAt(-35.5, y - 10, -51, 5, 6, 6, PAL.slateDk, { bev: 0.3 });
  // ---- 3. strike the bell-crystal, then ride the wind before the gate drops
  const L3 = 17;
  r.floor(-23, -60, -15.4, -42, { y: L3, style: 'flag', edge: 'ws', drop: 6 });
  r.wall(-23, -50, -15.6, -50, { y: L3, h: 14, inward: [0, 1], openings: [{ at: 3.7, w: 4.4, h: 5 }], kit: true }).wall(
    -23,
    -51.6,
    -15.6,
    -51.6,
    { y: L3, h: 14, inward: [0, -1], openings: [{ at: 3.7, w: 4.4, h: 5 }] },
  );
  r.wall(-23, -60, -23, -50, { y: L3, h: 14, inward: [1, 0] });
  r.m.masonry([-23.9, -60], [-23.9, -50], L3 - 4, L3 + 12, { out: [-1, 0], seed: 77, ragged: 3 });
  const gT = new Portcullis(dg, r, {
    x: -19.3,
    y: L3,
    z: -50.8,
    w: 4.4,
    h: 4.6,
    color: CYAN,
    open: opened('uc_key_boss'),
  });
  let left = 0,
    tick = 0;
  const cr = K.crystalSwitch(dg, {
    id: 'uc_k_gallery',
    pos: V(-37.6, y, -48.6),
    persist: false,
    onHit: on => {
      if (opened('uc_key_boss')) return;
      if (on) {
        left = 9;
        tick = 0;
        gT.set(true);
      } else if (left > 0) {
        cr.set(true, true);
        left = 9;
      }
    },
  });
  dg.galleryTimer = () => left;
  dg.onUpdate(dt => {
    if (left <= 0) return;
    if (G.mode !== 'field') return;
    left -= dt;
    tick -= dt;
    if (tick <= 0) {
      tick = left < 3 ? 0.3 : 0.75;
      sfx('tick', cr.pos, { pitch: left < 3 ? 1.4 : 1 });
    }
    if (left <= 0) {
      cr.set(false, true);
      if (!opened('uc_key_boss')) gT.set(false);
    }
  });
  K.updraft(dg, { pos: V(-26.6, 3, -48), radius: 2.3, height: 21 });
  K.updraft(dg, { pos: V(-29.4, 3, -38.6), radius: 2.2, height: 21 });
  K.glintTrail(dg, { points: [V(-26.6, 16, -48), V(-26.6, 21, -48)], n: 4 });
  // a way out from the inside if the gate has dropped
  K.crystalSwitch(dg, {
    id: 'uc_k_inside',
    pos: V(-22, L3, -52.8),
    persist: false,
    onHit: () => {
      if (!opened('uc_key_boss')) {
        left = 9;
        cr.set(true, true);
        gT.set(true);
      }
    },
  });
  // ---- the high nook
  r.floor(-40, -60, -34.4, -55.6, { y: 20, style: 'dirt', edge: 'se', drop: 2 });
  r.solid(-37.2, 16, -58, 5.6, 7, 4);
  r.m.masonry([-40, -56], [-34.4, -56], y, 18, { out: [0, 1], seed: 13 });
  r.m.masonry([-34.8, -60], [-34.8, -56], y - 4, 18, { out: [1, 0], seed: 14 });
  K.chest(dg, {
    id: 'uc_c_gallery',
    pos: V(-38.2, 20, -57.8),
    yaw: PI / 2,
    contents: [{ chime: 'quake' }, { glints: 60 }],
  });
  r.candles(-38.8, 20, -59.2, 5, 0.4, { i: 1.1, r: 9 });
  r.crystals(-35.2, 20, -59, 4, 0.8, { i: 0.8, r: 7 });
  // ---- the key
  r.m.slab(
    [
      [-22, -59.6],
      [-16.6, -59.6],
      [-16.6, -57],
      [-17.6, -56],
      [-21, -56],
      [-22, -57],
    ],
    L3 + 0.5,
    0.6,
    0.1,
    PAL.marble,
  );
  r.solid(-19.3, L3 + 0.1, -57.8, 5.2, 0.8, 3.5);
  K.chest(dg, {
    id: 'uc_key_boss',
    pos: V(-19.3, L3 + 0.5, -58.2),
    yaw: 0,
    big: true,
    contents: [{ item: 'boss_key' }],
  });
  K.enemy(dg, {
    id: 'uc_e_elite',
    pos: V(-19.3, L3, -54.2),
    encounter: 'crypt_elite',
    actor: 'skel_warrior',
    actorOpts: { scale: 1.2 },
    roam: 1.5,
    respawn: false,
    sight: 7,
  });
  r.candles(-21.8, L3 + 0.5, -59, 4, 0.4, { i: 1, r: 9 }).candles(-16.8, L3 + 0.5, -59, 4, 0.4, {
    i: 1,
    r: 9,
    live: true,
  });
  const gE = savedGate(dg, r, 'uc_gate_drop', { x: -14.8, y: L3, z: -55, w: 4, h: 4.4, yaw: PI / 2 });
  dg.keyTaken = () => {
    left = 0;
    gT.set(true);
    gE.unlock();
  };
  if (opened('uc_key_boss')) {
    gT.set(true, true);
    gE.unlock();
  }
  r.floor(-15.6, -57.4, -9.6, -52.6, { y: L3, style: 'flag' });
  r.wall(-14, -57.4, -11.6, -57.4, { y: L3, h: 7, inward: [0, 1], kit: false }).wall(-14, -52.6, -11.6, -52.6, {
    y: L3,
    h: 7,
    inward: [0, -1],
    kit: false,
  });
  // ---- dressing
  for (const [x, z, yy, a] of [
    [-39.9, -31, 16, PI / 2],
    [-24, -27.1, 16, PI],
    [-30, -27.1, 16, PI],
    [-35.6, -27.1, 16, PI],
    [-39.9, -47.4, 16, PI / 2],
    [-15.7, -45.5, 20, -PI / 2],
    [-15.7, -57.6 + 4.6, 20.4, -PI / 2],
  ])
    r.sconce(x, yy, z, a, { i: 1.7, r: 13 });
  dg.gear(r, -39.6, 21, -40.6, 5, 17, 0.8, PI / 2, 0.09);
  dg.gear(r, -39.5, 27.2, -35.2, 2.8, 11, 0.7, PI / 2, -0.16);
  dg.gear(r, -30, 23, -59.6, 4.2, 15, 0.7, 0, -0.1);
  chain(r, V(-28, 38, -44), V(-28, 24, -44), 1.4);
  r.big.geo(bellGeometry(36), mat4(-28, 19.4, -44, 0, V(4.6, 4.6, 4.6)), bellColor(rng(3), { k: 1.2 }));
  r.solid(-28, 21.4, -44, 2.8, 4, 2.8);
  for (const [x, yy, z, n, s, t] of [
    [-39.4, 7, -44, 7, 2.6, [1, 0.8, 0]],
    [-16.2, 8, -37, 7, 2.4, [-1, 0.8, 0]],
    [-27, 1, -54, 8, 3.4, [0, 1, 0.3]],
    [-39.4, 13, -55.4, 4, 0.9, [0.5, 1, 0]],
    [-22.4, 17, -43, 4, 0.9, [0, 1, 0]],
  ])
    r.crystals(x, yy, z, n, s, { tilt: t, i: 1.2, r: 8 + s * 2.2 });
  dg.mist(r, { x: -27.8, z: -43.5, y: 5, w: 24.4, d: 33, color: [0.05, 0.26, 0.36], k: 0.7, layers: 4, step: 1.4 });
  dg.shafts.push(
    { top: V(-26, 40, -47), bottom: V(-27, 6, -48), w0: 2, w1: 4.6, color: MOON, k: 0.3 },
    { top: V(-33, 38, -36), bottom: V(-30, 6, -38), w0: 1.6, w1: 3.8, color: MOON, k: 0.22 },
  );
  r.light(-27, 22, -44, MOON, 20, 1);
  r.m.roots([-39.9, 19, -51.5], [1, 0], { n: 6, len: 4, floor: y, spread: 1.6, r: 0.34, seed: 61 });
  r.m.roots([-20, 21, -27.1], [0, -1], { n: 5, len: 2.4, floor: y, spread: 1.3, r: 0.28, seed: 62 });
  K.breakable(dg, { pos: V(-38.8, y, -28.2), kind: 'pot' });
  K.breakable(dg, { pos: V(-16.8, L3, -43.2), kind: 'pot' });
}
function ante(dg) {
  const r = new Room(dg, 'ante', {
    boxes: [
      { x0: -10, x1: 10, y0: -1, y1: 30, z0: -58, z1: -36 },
      { x0: -2.6, x1: 2.6, y0: -1, y1: 9, z0: -36, z1: -25.4 },
      { x0: -3, x1: 3, y0: -1, y1: 10, z0: -68, z1: -58 },
    ],
    y: 0,
    amb: [
      [0.15, 0.11, 0.2],
      [0.05, 0.05, 0.1],
    ],
    fade: [15, 26],
    links: ['hall', 'gallery', 'boss'],
    see: [
      ['hall', p => p.z > -50],
      ['gallery', p => p.y > 3],
      ['boss', () => opened('uc_door_boss')],
    ],
  });
  r.floor(-2.7, -36.2, 2.7, -25.2, { style: 'flag' });
  r.wall(-2.6, -34.4, -2.6, -26.8, { h: 8, inward: [1, 0], variants: false }).wall(2.6, -34.4, 2.6, -26.8, {
    h: 8,
    inward: [-1, 0],
    variants: false,
  });
  r.solid(0, 9.6, -30.6, 7, 1.4, 11);
  for (const z of [-28.4, -31.6]) r.m.arch(0, 0, z, 0, { w: 4.3, spring: 3.2, depth: 1.1, size: 0.75, n: 11 });
  r.candles(-1.9, 0, -30, 3, 0.3, { i: 0.7 }).candles(1.9, 0, -33, 3, 0.3, { i: 0.7 });
  r.floor(-10, -58, 10, -36, { style: 'cool', size: 2 });
  const H = 24;
  r.wall(-10, -36, 10, -36, { h: H, openings: [{ at: 10, w: 4.6, h: 6 }] })
    .wall(10, -58, 10, -36, { h: H })
    .wall(-10, -58, 10, -58, { h: H, openings: [{ at: 10, w: 6, h: 6, arch: false }] })
    .wall(-10, -58, -10, -36, { h: 17 })
    .wall(-10, -58, -10, -36, { y: 17, h: 8, kit: false, openings: [{ at: 3, w: 4, h: 5 }] });
  // broken stair down from the gallery
  for (const [x0, z0, x1, z1, y] of [
    [-10, -57.4, -7.4, -52.6, 17],
    [-10, -50.4, -6.6, -46.6, 12.6],
    [-10, -44.2, -6.4, -40.4, 8.3],
    [-10, -39.4, -5.6, -36, 4.1],
  ]) {
    r.floor(x0, z0, x1, z1, { y, style: 'flag', edge: 'nse', drop: 1.5 });
    r.m.boxAt(-9.2, y - 3.1, (z0 + z1) / 2, 1.7, 1.7, 1.3, PAL.slate, { bev: 0.15 });
  }
  // the last door
  K.door(dg, { id: 'uc_door_boss', pos: V(0, 0, -58.75), yaw: 0, kind: 'boss', locked: 'boss_key', scale: 1.5 });
  r.m.arch(0, 0, -57.7, 0, {
    w: 7,
    spring: 4.4,
    depth: 1.7,
    size: 1.3,
    n: 15,
    key: PAL.gold,
    col: PAL.violet,
    col2: PAL.slateDk,
  });
  r.big.geo(bellGeometry(36), mat4(0, 11.6, -56.9, 0, V(3.2, 3.4, 3.2)), bellColor(rng(2), { k: 1.3 }));
  chain(r, V(0, 15.4, -56.9), V(0, 28, -56.9), 1);
  r.solid(0, 13, -57.2, 2, 3, 1.6);
  for (const s of [-1, 1]) {
    // stone wardens who never sit down
    const x = s * 7.4,
      z = -54.6,
      Y = 1.3,
      S2 = mulc(PAL.slate, 1.1),
      O = mat4(x, Y, z, -s * 0.28),
      at = (a, b, c, yaw = 0, sc = 1, p = 0, q = 0) => O.clone().multiply(mat4(a, b, c, yaw, sc, p, q));
    r.m.boxAt(x, 0, z, 3, 0.7, 2.8, PAL.slateDk, { bev: 0.15 });
    r.m.boxAt(x, 0.7, z, 2.4, 0.6, 2.2, PAL.slate, { bev: 0.1 });
    r.solid(x, 3, z, 2.6, 6.4, 2.4);
    const robe = new THREE.LatheGeometry(
      [
        [0.02, 3.5],
        [0.42, 3.42],
        [0.74, 3.1],
        [0.8, 2.7],
        [0.72, 2.1],
        [0.8, 1.2],
        [0.98, 0.4],
        [1.1, 0],
      ].map(q => new THREE.Vector2(...q)),
      20,
    );
    {
      const P = robe.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const a = Math.atan2(P.getX(i), P.getZ(i)),
          y = P.getY(i),
          k = 1 + Math.sin(a * 7) * 0.07 * Math.max(0, 1 - y / 2.6);
        P.setXYZ(i, P.getX(i) * k, y, P.getZ(i) * k * 0.84);
      }
      robe.computeVertexNormals();
    }
    r.m.geo(robe, O, (a, b) => mulc(S2, 0.62 + b * 0.12));
    const hood = new THREE.SphereGeometry(0.66, 14, 10);
    {
      const P = hood.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const y = P.getY(i),
          zz = P.getZ(i);
        if (y > 0.1) (P.setZ(i, zz - (y - 0.1) * 0.5), P.setY(i, y * 1.22));
        if (zz > 0.3) P.setZ(i, 0.3 + (zz - 0.3) * 0.15);
      }
      hood.computeVertexNormals();
    }
    r.m.geo(hood, at(0, 3.78, 0.02), (a, b, c, nx, ny, nz) =>
      nz > 0.72 && c > 0.2 ? lin(0x070b10) : mulc(S2, 1 + b * 0.25),
    );
    r.m.geo(new THREE.TorusGeometry(0.5, 0.13, 6, 14), at(0, 3.74, 0.34, 0, 1, 0.12), mulc(S2, 1.25));
    for (const e of [-1, 1])
      dg.glows.add(...new THREE.Vector3(e * 0.17, 3.76, 0.5).applyMatrix4(O).toArray(), 0.42, CYAN, 1.6, { pulse: 0 });
    for (const e of [-1, 1]) {
      r.m.geo(
        new THREE.CylinderGeometry(0.2, 0.36, 1.5, 9),
        at(e * 0.52, 2.55, 0.52, 0, 1, 1.05, e * 0.5),
        mulc(S2, 0.95),
      );
    }
    r.m.geo(new THREE.SphereGeometry(0.25, 8, 6), at(0.05, 2.18, 1.05), mulc(S2, 1.2));
    r.m.geo(new THREE.SphereGeometry(0.25, 8, 6), at(-0.05, 2.6, 1.05), mulc(S2, 1.2));
    r.big.box(at(0, 2.7, 1.1), 0.15, 5.4, 0.15, PAL.bronze, 0.03);
    r.big.geo(bellGeometry(18), at(0, 5.25, 1.1, 0, V(0.95, 1, 0.95)), bellColor(rng(s + 3), { k: 1.35 }));
    const fp = V(0, 5.05, 1.1).applyMatrix4(O);
    r.fire(fp.x, fp.y - 0.2, fp.z, { i: 1.7, r: 12, power: 36, size: 0.8 });
    r.candles(x - s * 0.5, 0, z + 2.2, 5, 0.7, { i: 0.7 });
  }
  for (const z of [-52, -46, -40])
    for (const s of [-1, 1]) if (s > 0) r.rib(10, z, PI / 2, 0, 0, 14, { reach: 8, col: PAL.violet });
  r.sconce(9.9, 3.2, -49, -PI / 2, { i: 1.7 })
    .sconce(9.9, 3.2, -43, -PI / 2, { i: 1.7 })
    .sconce(-9.9, 3.2, -53.4, PI / 2, { i: 1.5 })
    .sconce(-5, 7.2, -36.1, PI, { i: 1.2 })
    .sconce(5, 3.2, -36.1, PI, { i: 1.5 });
  for (const [x, z, a] of [
    [9.85, -52.4 + 3.4, 0],
    [9.85, -37.8, 0],
  ])
    (void x, void z, void a);
  for (const s of [-1, 1]) r.tile('d_banner_patternC_red', s * 5.9, 5.6, -57.85, 0, 1.5);
  r.m.pave(-2, -56.2, 2, -36.4, 0.05, { seed: 9, size: 1.3, col: lin(0x573a66), col2: lin(0x3a2a4c), bev: 0.05 });
  for (const s of [-1, 1]) r.big.boxAt(s * 2.1, 0.01, -46.3, 0.14, 0.08, 19.8, PAL.gold, { bev: 0.02 });
  r.light(0, 6, -54, [0.8, 0.45, 1], 13, 1).light(0, 3, -44, [1, 0.6, 0.35], 14, 0.8);
  dg.shafts.push({ top: V(3, 28, -45), bottom: V(3.6, 0, -47), w0: 1.6, w1: 4, color: [0.7, 0.6, 1], k: 0.3 });
  r.crystals(9.2, 0, -37, 4, 0.9, { color: VIOLET, i: 0.9, r: 8 });
  K.savePoint(dg, { id: 'uc_save_boss', pos: V(5.4, 0, -46.4), yaw: -PI / 2, spawn: 'boss_door' });
  dg.spawns.boss_door = { pos: V(0, 0.05, -47.6), yaw: PI };
  for (const [x, z, k] of [
    [8.8, -57, 'pot'],
    [8.6, -40.6, 'crate'],
    [8.9, -41.9, 'pot'],
    [-8.8, -51.6, 'pot'],
  ])
    K.breakable(dg, { pos: V(x, 0, z), kind: k, drop: k === 'crate' ? { item: 'hi_potion', n: 1 } : undefined });
  r.floor(-3, -69, 3, -57.8, { style: 'flag', col: lin(0x6a5f7c), col2: lin(0x443c56) });
  r.wall(-3, -68, -3, -59.6, { h: 9, inward: [1, 0], variants: false }).wall(3, -68, 3, -59.6, {
    h: 9,
    inward: [-1, 0],
    variants: false,
  });
  for (const z of [-61.4, -65])
    r.m.arch(0, 0, z, 0, { w: 5, spring: 3.4, depth: 1.1, size: 0.8, n: 11, col: PAL.violet });
  r.candles(-2.3, 0, -63.2, 4, 0.4, { i: 0.8 }).candles(2.3, 0, -63.2, 4, 0.4, { i: 0.8, live: true });
}
function boss(dg) {
  const cx = 0,
    cz = -90,
    R = 22.86,
    r = new Room(dg, 'boss', {
      boxes: [{ circle: [cx, cz, 23.3], x0: -24, x1: 24, z0: -114, z1: -66, y0: -6, y1: 36 }],
      y: 0,
      amb: [
        [0.2, 0.11, 0.3],
        [0.13, 0.05, 0.22],
      ],
      fade: [13, 26],
      deep: 6,
      links: ['ante'],
      see: ['ante'],
    });
  const VC = lin(0x6f6b84),
    VD = lin(0x3f3a52);
  r.rotunda(
    cx,
    cz,
    36,
    R,
    0,
    18,
    {
      18: [{ y: 0, h: 18, openings: [{ w: 5, h: 6.6 }] }],
      0: [{ y: 0, h: 18 }],
      6: [{ y: 0, h: 18 }],
      12: [{ y: 0, h: 18 }],
      24: [{ y: 0, h: 18 }],
      30: [{ y: 0, h: 18 }],
    },
    { ribH: 13, reach: 11, ribCol: VD, wall: { col: VC, col2: VD, ragged: 6 } },
  );
  // an island of worn stone ringed by a moat of storm-light
  r.sector(cx, cz, 0.01, 19.4, 0, PI * 2, 0, { pave: false, faces: 'o', drop: 4 });
  r.m.paveRing(cx, cz, 5.4, 19.4, 0, PI * 2, 0, { seed: 7, size: 1.9, col: lin(0x8d889c), col2: lin(0x5f5a72) });
  r.m.paveRing(cx, cz, 0.6, 5.2, 0, PI * 2, 0.02, { seed: 8, size: 1.5, col: lin(0x4a3f66), col2: lin(0x382f52) });
  r.floor(-2.6, -72.4, 2.6, -66.6, { style: 'flag', col: lin(0x8d889c), col2: lin(0x5f5a72), edge: 'ew', drop: 4 });
  const gl = new Mesher(),
    arcs = (q, w, n, gap = 0.12) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * PI * 2,
          b = a + ((PI * 2) / n) * (1 - gap),
          P = (s, k) => [cx + Math.sin(s) * k, 0.055, cz - Math.cos(s) * k],
          m = (a + b) / 2;
        gl.quad(P(a, q), P(m, q), P(m, q + w), P(a, q + w), [1, 1, 1], [0, 1, 0]);
        gl.quad(P(m, q), P(b, q), P(b, q + w), P(m, q + w), [1, 1, 1], [0, 1, 0]);
      }
    };
  arcs(5.2, 0.22, 24);
  arcs(12.4, 0.16, 48, 0.2);
  arcs(12.9, 0.08, 60, 0.3);
  arcs(18.6, 0.2, 36, 0.1);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2,
      S = Math.sin(a),
      C = -Math.cos(a);
    gl.quad(
      [cx + S * 5.8 - C * 0.06, 0.05, cz + C * 5.8 + S * 0.06],
      [cx + S * 5.8 + C * 0.06, 0.05, cz + C * 5.8 - S * 0.06],
      [cx + S * 12.1 + C * 0.06, 0.05, cz + C * 12.1 - S * 0.06],
      [cx + S * 12.1 - C * 0.06, 0.05, cz + C * 12.1 + S * 0.06],
      [0.5, 0.5, 0.5],
      [0, 1, 0],
    );
  }
  const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.35, 1.3) });
  gm.userData.noStylize = true;
  const runes = new THREE.Mesh(gl.geometry(), gm);
  r.group.add(runes);
  let heat = 1;
  dg.onUpdate(() => {
    const k = heat * (0.75 + 0.25 * Math.sin(G.time.now * 1.3));
    gm.color.setRGB(...(dg.wardenGone ? [0.5 * k, 1.5 * k, 1.45 * k] : [1.5 * k, 0.35 * k, 1.35 * k]));
  });
  dg.mist(r, {
    x: cx,
    z: cz,
    y: -2.2,
    w: 46.6,
    d: 46.6,
    color: [0.5, 0.1, 0.7],
    round: true,
    k: 0.85,
    layers: 3,
    step: 0.9,
  });
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * PI * 2;
    if (Math.abs(a - PI) < 0.3) continue;
    r.crystals(cx + Math.sin(a) * 21.4, -3, cz - Math.cos(a) * 21.4, 6, 2 + (i % 3) * 0.7, {
      color: i % 2 ? VIOLET : ROSE,
      tilt: [-Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5],
      i: 1.3,
      r: 12,
    });
    r.light(cx + Math.sin(a) * 20.6, -1, cz - Math.cos(a) * 20.6, [0.8, 0.2, 1], 10, 1.2);
  }
  // broken ring of columns
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * PI * 2;
    const x = cx + Math.sin(a) * 16.4,
      z = cz - Math.cos(a) * 16.4,
      h = [7.5, 3.4, 8, 5.2, 7.8, 7.8, 2.6, 8, 4.4, 7.4][i];
    if (Math.abs(a - PI) < 0.35) {
      /* gate pair stays tall */
    }
    r.m.boxAt(x, 0, z, 2.3, 0.8, 2.3, VD, { yaw: -a, bev: 0.15 });
    r.m.geo(
      new THREE.CylinderGeometry(0.78, 0.9, h, 10, 5),
      mat4(x, h / 2 + 0.7, z, a, 1, 0, h < 6 ? 0.02 : 0),
      (px, py) => mulc(VC, 0.8 + 0.1 * Math.sin(py * 5)),
    );
    if (h > 6) r.m.boxAt(x, h + 0.7, z, 2.2, 0.7, 2.2, VC, { yaw: -a, bev: 0.14 });
    else
      r.m.geo(
        new THREE.CylinderGeometry(0.76, 0.8, 2.4, 9),
        mat4(x + 1.9, 0.75, z + 1.1, a, 1, PI / 2, 0.3),
        mulc(VC, 0.9),
      );
    r.solid(x, h / 2, z, 1.7, h + 1, 1.7, -a);
    if (h > 6)
      (r.fire(x - Math.sin(a) * 1.05, 3.4, z + Math.cos(a) * 1.05, {
        color: [1, 0.3, 0.75],
        i: 1.2,
        r: 9,
        power: 30,
        size: 0.9,
      }),
        r.big.boxAt(x - Math.sin(a) * 0.95, 2.9, z + Math.cos(a) * 0.95, 0.7, 0.35, 0.7, PAL.iron, {
          yaw: -a,
          bev: 0.08,
        }));
  }
  // his chair, his bell, and the open book of the watch
  r.m.slab(
    [
      [-5, -110.6],
      [5, -110.6],
      [6, -106],
      [4, -103.6],
      [-4, -103.6],
      [-6, -106],
    ],
    0.7,
    0.8,
    0.12,
    VC,
  );
  r.solid(0, 0.1, -107.4, 9.6, 1.2, 6.4);
  r.m.boxAt(0, 0.7, -108.6, 3.4, 1.5, 2.4, VD, { bev: 0.15 });
  r.m.boxAt(0, 0.7, -109.8, 4, 7, 0.9, VC, { bev: 0.2 });
  for (const s of [-1, 1]) {
    r.m.boxAt(s * 1.9, 0.7, -108.4, 0.7, 2.6, 2.6, VC, { bev: 0.14 });
    r.m.boxAt(s * 2.2, 7.4, -109.8, 0.9, 1.6, 1, VD, { bev: 0.2 });
  }
  r.solid(0, 3.5, -109, 4.4, 7, 2.8);
  r.big.geo(
    bellGeometry(40),
    mat4(0, 9.4, -106.4, 0, V(5, 5.4, 5)),
    bellColor(rng(7), { k: 1.1, mid: lin(0x8a5a6a), dark: lin(0x3c2640), pat: lin(0x6a4a9c) }),
  );
  chain(r, V(0, 15.4, -106.4), V(0, 34, -106.4), 1.6);
  for (const s of [-1, 1]) chain(r, V(s * 1.6, 13.5, -106.4), V(s * 16, 24, -102), 1, 1.2);
  for (const [x, z, w] of [
    [0, -90, 4],
    [-9, -96, 2],
    [10, -84, 2.2],
  ])
    dg.shafts.push({
      top: V(x + 4, 34, z - 5),
      bottom: V(x, 0, z),
      w0: w * 0.6,
      w1: w * 1.5,
      color: [1, 0.45, 0.95],
      k: 0.26,
    });
  r.light(0, 9, -90, [0.9, 0.4, 1], 24, 1.3).light(0, 5, -106, [1, 0.35, 0.8], 13, 1.6);
  dg.pool.add(0, 6, -90, [1, 0.45, 0.9], 46, { dist: 24, flicker: 0.04 });
  r.sconce(-3.7, 3.4, -67.2, 0, { i: 0, live: false });
  dg.flames.list.pop();
  dg.glows.list.pop();
  // ---- the Warden
  let warden = null,
    holder = null;
  const over = () => flag('warden_defeated');
  dg.wardenGone = over();
  const clearWarden = () => {
    if (!warden) return;
    holder.removeFromParent();
    warden.dispose();
    warden = null;
  };
  if (!over()) {
    try {
      warden = createActor('hollow_warden', { scale: 1 });
    } catch (e) {
      warden = createActor('skel_warrior', { scale: 1.6 });
    }
    holder = new THREE.Group();
    holder.add(warden.root);
    holder.position.set(0, 0.02, -94);
    r.group.add(holder);
    warden.play?.(warden.has?.('Idle') ? 'Idle' : 'Idle_Combat');
    dg.onUpdate(dt => {
      if (warden && r.group.visible) {
        warden.update(dt);
        const p = G.player.position;
        holder.rotation.y = THREE.MathUtils.damp(holder.rotation.y, Math.atan2(p.x - 0, p.z + 94), 2, dt);
      }
    });
  }
  dg.warden = () => warden;
  const portal = () => {
    if (dg.exit) return;
    dg.exit = exitLight(dg, { x: 0, y: 0, z: -90, onEnter: () => G.flow.goto('overworld', 'bell_tower') });
  };
  const finish = quiet => {
    dg.wardenGone = true;
    clearWarden();
    if (!quiet) {
      sfx('puzzle_solved');
      fx('bellwave', V(0, 0.3, -90), { color: 0x8ff6ef, scale: 5 });
    }
    portal();
  };
  K.trigger(dg, {
    id: 'uc_warden_intro',
    pos: V(0, 2, -80.5),
    size: [30, 8, 8],
    when: () => !over() && !G.flow.busy,
    onEnter: async () => {
      await beat('warden_intro');
      if (over()) finish();
    },
  });
  if (over()) {
    finish(true);
    if (!flag('shard_deep'))
      K.trigger(dg, {
        id: 'uc_warden_after',
        pos: V(0, 2, -80.5),
        size: [30, 8, 8],
        when: () => !flag('shard_deep') && !G.flow.busy,
        onEnter: () => beat('warden_defeated'),
      });
  }
  // the storm takes the sky while you are in here
  (dg.offs ??= []).push(
    G.bus.on('room', ({ id, from }) => {
      if (G.zone !== dg) return;
      if (id === 'boss') G.gfx.setPreset(over() ? 'dungeon' : 'boss', from ? 1.6 : 0);
      else if (from === 'boss') G.gfx.setPreset('dungeon', 1.4);
    }),
  );
  void wait;
  void tween;
  void ease;
  void smooth;
  void setFlag;
  void AMBER;
  void CYAN;
  void WARM;
  void markOpen;
}
