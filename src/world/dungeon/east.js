// OWNER: dungeon. East wing: the Singing Cavern (crystal bridges), the Founders' Crypt, its hidden ossuary, and the Sanctum of the Windbell.
import * as THREE from 'three';
import { G, rng, wait } from '../../core/ctx.js';
import { Room, V, WARM, CYAN, MOON, VIOLET, mat4 } from './builder.js';
import { PAL, mulc, mixc, lin, caveWall, bellGeometry, bellColor } from './geo.js';
import { Bridge, savedGate, Portcullis, bellPull, crackedWall, chain, opened, markOpen, sfx } from './mech.js';
import * as K from '../kinds.js';
const PI = Math.PI,
  D = PI / 180;
export function buildEast(dg) {
  cavern(dg);
  crypt(dg);
  sanctum(dg);
}
const CROCK = lin(0x4d6070),
  CROCK2 = lin(0x2c3c4c),
  CROCK3 = lin(0x6b7d86);
/** rock pillar island: paved top, tapering faceted body */
function island(r, x0, z0, x1, z1, y, { seed = 1, depth = 11 + y, style = 'flag' } = {}) {
  r.floor(x0, z0, x1, z1, { y, style, edge: 'nsew', drop: 1.2, seed });
  const R = rng(seed),
    w = x1 - x0,
    d = z1 - z0,
    cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    n = 18,
    rows = 6,
    ring = k =>
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * PI * 2,
          ca = Math.cos(a),
          sa = Math.sin(a),
          sq =
            (1 / Math.max(Math.abs(ca), Math.abs(sa))) * 0.5 +
            0.5 * Math.pow(Math.pow(Math.abs(ca), 6) + Math.pow(Math.abs(sa), 6), -1 / 6),
          t = k / rows,
          s = (1.02 - 0.42 * Math.pow(t, 0.7)) * sq * (k ? R.range(0.9, 1.1) : 1);
        return [cx + ((ca * w) / 2) * s, y - 0.9 - t * depth, cz + ((sa * d) / 2) * s];
      });
  let A = ring(0);
  for (let k = 1; k <= rows; k++) {
    const B = ring(k);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        c = mulc(mixc(CROCK, CROCK2, Math.min(1, k / rows + R() * 0.3)), R.range(0.85, 1.2)),
        h = [A[i][0] - cx, 0.1, A[i][2] - cz];
      r.m.tri(A[i], A[j], B[j], c, h);
      r.m.tri(A[i], B[j], B[i], mulc(c, R.range(0.9, 1.1)), h);
    }
    A = B;
  }
}
function cavern(dg) {
  const r = new Room(dg, 'cave', {
    boxes: [
      { x0: 32, x1: 78, y0: -11, y1: 28, z0: -16, z1: 26 },
      { x0: 25.4, x1: 32, y0: -1, y1: 9, z0: -2.8, z1: 2.8 },
    ],
    y: 0,
    amb: [
      [0.11, 0.24, 0.3],
      [0.07, 0.16, 0.23],
    ],
    fade: [10, 22],
    deep: 14,
    links: ['hall', 'crypt'],
    see: [['hall', p => p.x < 42], 'crypt'],
  });
  // key door and throat
  r.floor(25, -2.8, 33, 2.8, { y: 0, style: 'flag' });
  r.wall(26.9, -2.8, 32, -2.8, { h: 8, inward: [0, 1], variants: false }).wall(26.9, 2.8, 32, 2.8, {
    h: 8,
    inward: [0, -1],
    variants: false,
  });
  K.door(dg, { id: 'uc_door_east', pos: V(26.3, 0, 0), yaw: -PI / 2, kind: 'door', locked: 'small_key' });
  r.solid(26.3, 5.2, 0, 1.4, 2.4, 6);
  r.m.masonry([25.75, -2.2], [25.75, 2.2], 3.9, 5.2, { out: [-1, 0], seed: 3, rowH: 0.5, blockW: 0.9, depth: 0 });
  r.m.masonry([26.9, -2.8], [26.9, 2.8], 3.9, 8, { out: [1, 0], seed: 3, rowH: 0.8, depth: 0 });
  // rock shell
  const pts = [
      [32, -2.9],
      [31.6, -9],
      [35, -16.2],
      [46, -16.8],
      [58, -16],
      [65, -16.6],
      [65, -16.6],
    ],
    pts2 = [
      [75, -16.6],
      [78.6, -14],
      [79, -4],
      [78.4, 8],
      [79.2, 18],
      [76, 26.4],
      [64, 27],
      [52, 26.2],
      [41, 27],
      [33, 25],
      [31.4, 14],
      [32, 2.9],
    ];
  const inw = (x, z) => {
    const dx = 55 - x,
      dz = 5 - z,
      l = Math.hypot(dx, dz);
    return [dx / l, dz / l];
  };
  const paint = (x, y, z, nx, ny) => {
    const s = Math.sin(y * 1.1 + Math.sin(x * 0.3) * 1.5 + Math.sin(z * 0.25)) * 0.5 + 0.5;
    return mulc(
      mixc(mixc(CROCK2, CROCK, s), CROCK3, Math.max(0, ny) * 0.8),
      0.9 + Math.sin(x * 1.7 + z * 2.3 + y) * 0.1,
    );
  };
  for (const [p, s] of [
    [pts, 5],
    [pts2, 9],
  ])
    r.m.geo(caveWall(p, -11, 24, { seed: s, amp: 1.5, lean: 5, inward: inw }), new THREE.Matrix4(), paint);
  r.solid(31, 6, -9.8, 1.6, 40, 13.6)
    .solid(31, 6, 14.5, 1.6, 40, 23.4)
    .solid(49, 6, -17, 34, 40, 1.8)
    .solid(77, 6, -17, 5, 40, 1.8)
    .solid(79.2, 6, 5, 1.8, 40, 46)
    .solid(55, 6, 27, 48, 40, 1.8)
    .solid(70.5, 20, -17, 12, 20, 1.8)
    .solid(31, 16, 0, 1.6, 20, 8);
  r.m.arch(32.2, 0, 0, PI / 2, { w: 5, spring: 3.2, depth: 1.6, size: 0.9, n: 11, key: PAL.gold });
  // hanging stalactites and giant floor spires
  const R = rng(44);
  for (let i = 0; i < 34; i++) {
    const x = R.range(35, 76),
      z = R.range(-13, 23),
      h = R.range(2.5, 8),
      w = R.range(0.5, 1.5);
    r.m.geo(
      new THREE.ConeGeometry(w, h, 6),
      mat4(x, 19 - h / 2 + R() * 3, z, R() * 3, 1, PI),
      mulc(CROCK2, R.range(0.8, 1.3)),
    );
  }
  // ---- islands
  island(r, 32.4, -5, 40, 5, 0, { seed: 1 });
  island(r, 51, -5, 59, 5, 0, { seed: 2 });
  island(r, 50, 16, 60, 25, 0, { seed: 3 });
  island(r, 71, 14, 78.6, 25, 0, { seed: 4 });
  island(r, 65, -16.8, 78.6, -8, 5, { seed: 5 });
  island(r, 37, 17, 43, 23, 0, { seed: 6, style: 'cool' });
  island(r, 38, -14.6, 43.4, -10, 3, { seed: 7, style: 'cool' });
  // ---- crystal bridges. cyan crystals raise cyan spans, violet crystals raise violet ones
  const S = { on: false, all: [], sw: [] };
  dg.song = S;
  const span = o => {
    const b = new Bridge(dg, r, { ...o, on: o.need === S.on, color: o.need ? CYAN : VIOLET });
    b.need = o.need;
    S.all.push(b);
    return b;
  };
  span({ need: true, x: 45.5, y: 0, z: 0, len: 11.2, yaw: PI / 2, w: 3.4 });
  span({ need: false, x: 55, y: 0, z: 10.5, len: 11.2, w: 3.4 });
  span({ need: true, x: 65.5, y: 0, z: 20.5, len: 11.2, yaw: PI / 2, w: 3.4 });
  const gate = new Portcullis(dg, r, {
    x: 70,
    y: 5,
    z: -17,
    w: 4.4,
    h: 4.6,
    color: VIOLET,
    open: opened('uc_gate_song') || !S.on,
  });
  const gSet = () => {
    const o = !S.on || opened('uc_gate_song');
    gate.set(o);
  };
  S.set = (v, src) => {
    S.on = v;
    for (const b of S.all) b.set(b.need === v);
    for (const c of S.sw) if (c !== src) c.set(v, true);
    gSet();
  };
  const sw = (id, x, y, z) => {
    const e = K.crystalSwitch(dg, { id, pos: V(x, y, z), on: S.on, persist: false, onHit: on => S.set(on, e) });
    S.sw.push(e);
    return e;
  };
  sw('uc_k0', 37.6, 0, -3.2);
  sw('uc_k1', 57.4, 0, -3.4);
  sw('uc_k2', 58.2, 0, 23.2);
  sw('uc_k3', 71.7, 2.1, 3.6);
  // the last switch stands on a needle of rock beside the lift: strike it as you ride past
  r.m.geo(new THREE.CylinderGeometry(0.95, 2.1, 13, 8, 4), mat4(71.7, -4.45, 3.6), (x, y) => mulc(CROCK, 1 + y * 0.05));
  r.m.boxAt(71.7, 1.85, 3.6, 1.7, 0.25, 1.7, PAL.slateWarm, { bev: 0.08 });
  r.solid(71.7, -4.4, 3.6, 1.8, 13, 1.8);
  dg.lift = K.platform(dg, {
    size: [3.6, 0.7, 3.6],
    path: [V(74.8, 0, 11.9), V(74.8, 2.5, 3.6), V(74.8, 5, -5.9)],
    period: 13,
    pause: 0.12,
  });
  K.spikes(dg, { pos: V(55, 0, 20), period: 3, phase: 0 });
  K.spikes(dg, { pos: V(74.8, 0, 18.4), period: 2.6, phase: 0.4 });
  // crystal-fenced gate at the exit and a ramp let down for good
  const ramp = new Bridge(dg, r, {
    x: 62,
    y: 2.55,
    z: -6.6,
    len: 9.8,
    w: 3.2,
    yaw: Math.atan2(6.4, -5),
    pitch: -Math.atan2(5, 8.3),
    on: opened('uc_ramp_cave'),
    color: WARM,
    drop: 7,
  });
  bellPull(dg, r, {
    id: 'uc_ramp_cave',
    x: 66.4,
    y: 5,
    z: -14.6,
    yaw: 0.5,
    once: true,
    prompt: 'Let down the ramp',
    onPull: () => ramp.set(true),
  });
  dg.ramp = ramp;
  K.trigger(dg, { id: 'uc_gate_song', pos: V(70, 6, -20), size: [5, 4, 4], once: true, onEnter: () => gSet() });
  // ---- optional pillars
  K.crumble(dg, { pos: V(46.6, 0.2, 20.2), size: [2.8, 0.7, 2.8] });
  K.chest(dg, {
    id: 'uc_c_cave',
    pos: V(38.8, 0, 20),
    yaw: PI / 2,
    contents: [{ gear: 'velvet_mantle' }, { item: 'hi_potion', n: 1 }],
  });
  K.feather(dg, { id: 'uc_f_cave', pos: V(40.6, 4.3, -12.4) });
  r.crystals(39.2, 3, -10.6, 5, 1.5, { i: 1.1, r: 9 });
  // ---- crystals sing everywhere
  for (const [x, y, z, n, s, t] of [
    [33, 0, 4.2, 5, 1, [0.4, 1, -0.4]],
    [33.4, -3, -9, 7, 2.6, [0.8, 1, 0.3]],
    [45, -7, -14.6, 8, 3.4, [0.1, 1, 0.7]],
    [58, -4, -14.6, 7, 2.6, [0, 1, 0.8]],
    [77.4, 1, -1, 7, 2.2, [-1, 0.8, 0]],
    [77.6, 0, 24, 5, 1.6, [-0.6, 1, -0.6]],
    [66, -6, 25, 8, 3.2, [0, 1, -0.7]],
    [46, -5, 25.4, 7, 2.6, [0, 1, -0.8]],
    [32.6, -4, 14, 7, 2.8, [0.9, 1, 0]],
    [51.6, 0, 24.4, 4, 1.1, [0.2, 1, -0.4]],
    [77.6, 5, -9.2, 5, 1.3, [-0.5, 1, 0.2]],
    [42.6, 0, 22.4, 4, 0.9, [0, 1, 0]],
    [52, 0, -4.2, 4, 0.9, [0, 1, 0]],
  ])
    r.crystals(x, y, z, n, s, { tilt: t, i: 1.15, r: 8 + s * 2.4 });
  for (const [x, y, z, n, s, t, c] of [
    [36, 6, -14.5, 5, 1.6, [0.6, 0.7, 0.8], 0],
    [49, 8, -15, 6, 2, [0, 0.4, 1], 0],
    [60, 11, -14.6, 5, 1.6, [0, 0.3, 1], 1],
    [77.2, 9, 6, 6, 2.2, [-1, 0.5, 0], 0],
    [76.6, 12, 19, 5, 1.8, [-1, 0.3, -0.2], 1],
    [70, 7, 25.2, 6, 2, [0, 0.5, -1], 0],
    [54, 9, 25, 6, 2.2, [0, 0.4, -1], 1],
    [40, 6, 25.4, 5, 1.8, [0.2, 0.6, -1], 0],
    [33, 8, 9, 6, 2, [1, 0.5, 0], 0],
  ])
    r.crystals(x, y, z, n, s, { tilt: t, i: 1.3, r: 11, color: c ? VIOLET : CYAN });
  r.crystals(48, -12, 8, 9, 5, { i: 1.4, r: 18 });
  r.crystals(66, -12, 2, 9, 4.4, { i: 1.4, r: 17, color: VIOLET });
  r.crystals(65.8, 5, -9, 4, 1, { color: VIOLET, i: 1, r: 8 });
  dg.mist(r, { x: 55, z: 5, y: -7.5, w: 50, d: 46, color: [0.07, 0.22, 0.42], k: 0.7, layers: 4, step: 1.3 });
  for (const [x, z] of [
    [54, 1],
    [68, 12],
    [46, 17],
  ])
    dg.shafts.push({ top: V(x + 3, 25, z - 2), bottom: V(x, -4, z), w0: 1.4, w1: 4.4, color: MOON, k: 0.24 });
  r.light(55, 8, 4, MOON, 26, 0.8);
  r.fire(33.6, 1.7, -3.8, { i: 1.6, r: 12 }).fire(33.6, 1.7, 2.6 + 1.2, { i: 0, bake: false, live: false, on: false });
  r.m.boxAt(33.6, 0, -3.8, 0.8, 1.5, 0.8, PAL.slate, { bev: 0.12 });
  r.m.boxAt(33.6, 1.5, -3.8, 1, 0.25, 1, PAL.bronze, { bev: 0.08 });
  r.solid(33.6, 0.8, -3.8, 0.8, 1.8, 0.8);
  for (const x of [66.9, 73.1]) {
    r.m.boxAt(x, 5, -15.6, 0.9, 1.6, 0.9, PAL.slate, { bev: 0.12 });
    r.m.boxAt(x, 6.6, -15.6, 1.1, 0.25, 1.1, PAL.bronze, { bev: 0.08 });
    r.solid(x, 5.9, -15.6, 0.9, 2, 0.9);
    r.fire(x, 6.95, -15.6, { i: 1.4, r: 10 });
  }
  r.m.arch(70, 5, -16.4, 0, { w: 4.6, spring: 2.7, depth: 1.8, size: 0.9, n: 11, key: PAL.violet });
  K.enemy(dg, { id: 'uc_e_cave', pos: V(75.4, 5, -11.6), encounter: 'field_wisps', actor: 'gloomwisp', roam: 2 });
  K.glintTrail(dg, { points: [V(42, 0.9, 0), V(49, 0.9, 0)], n: 4 });
  K.glintTrail(dg, { points: [V(48.6, 1.4, 20.2), V(44.2, 1.4, 20.2)], n: 3, arc: 1 });
  K.breakable(dg, { pos: V(39, 0, 4), kind: 'pot' });
  K.breakable(dg, { pos: V(51.9, 0, 4), kind: 'pot' });
  K.breakable(dg, { pos: V(77.4, 0, 15.2), kind: 'pot' });
  K.sign(dg, {
    pos: V(35.4, 0, 3.8),
    yaw: 2.4,
    text: 'Strike the crystal and it changes its song. Every bridge down here sings along with one note or the other.',
  });
}
function crypt(dg) {
  const X0 = 50,
    X1 = 76,
    Z0 = -45.6,
    Z1 = -18.4,
    y = 5,
    r = new Room(dg, 'crypt', {
      boxes: [
        { x0: X0, x1: X1, y0: 4, y1: 22, z0: Z0, z1: Z1 + 1 },
        { x0: 57, x1: 69, y0: 4, y1: 12, z0: -57, z1: -46 },
        { x0: 41.4, x1: 50, y0: 4, y1: 13, z0: -32.4, z1: -27.6 },
      ],
      y,
      amb: [
        [0.17, 0.12, 0.2],
        [0.06, 0.05, 0.1],
      ],
      fade: [12, 19],
      links: ['cave', 'sanctum'],
      see: [
        ['cave', p => p.z > -34],
        ['sanctum', p => p.x < 62],
      ],
    });
  const H = 14;
  r.floor(X0, Z0, X1, Z1 + 1.8, { y, style: 'tile' });
  r.wall(X0, Z1, X1, Z1, { h: H, openings: [{ at: 20, w: 4.6, h: 5.4 }] })
    .wall(X1, Z1, X1, Z0, { h: H })
    .wall(X0, Z0, X1, Z0, { h: H, openings: [{ at: 13, w: 4, h: 4, arch: false }] })
    .wall(X0, Z0, X0, Z1, { h: H, openings: [{ at: 15.6, w: 4.4, h: 5.6 }] });
  // carpet of dark stone up the middle and a dais with the founder's bell
  r.m.pave(60.8, -40, 65.2, -20.6, y + 0.06, {
    seed: 4,
    size: 1.45,
    col: lin(0x7a3440),
    col2: lin(0x4d2430),
    bev: 0.05,
  });
  for (const x of [60.7, 65.3]) r.big.boxAt(x, y + 0.02, -30.3, 0.16, 0.08, 19.6, PAL.gold, { bev: 0.02 });
  r.m.slab(
    [
      [59, -44.6],
      [67, -44.6],
      [67, -40],
      [65, -38.6],
      [61, -38.6],
      [59, -40],
    ],
    y + 0.5,
    0.6,
    0.1,
    PAL.slateWarm,
  );
  r.solid(63, y + 0.1, -41.6, 8, 0.8, 6);
  for (const z of [-25, -32.5, -40])
    for (const x of [56.4, 69.6]) {
      r.m.boxAt(x, y, z, 2.2, 0.7, 2.2, mulc(PAL.slateDk, 1.2), { bev: 0.14 });
      r.m.geo(new THREE.CylinderGeometry(0.72, 0.82, 6, 10), mat4(x, y + 3.6, z), (a, b) =>
        mulc(PAL.slate, 0.85 + Math.sin(b * 6) * 0.06),
      );
      r.m.boxAt(x, y + 6.5, z, 2.1, 0.7, 2.1, mulc(PAL.slate, 1.1), { bev: 0.14 });
      r.solid(x, y + 3.5, z, 1.7, 7, 1.7);
      r.big.boxAt(x, y + 2.2, z, 1.75, 0.22, 1.75, PAL.bronze, { bev: 0.05 });
      r.big.boxAt(x, y + 5.4, z, 1.7, 0.22, 1.7, PAL.bronze, { bev: 0.05 });
    }
  for (const z of [-25, -32.5, -40])
    r.m.arch(63, y + 1.2, z, 0, {
      w: 11.4,
      spring: 6,
      depth: 1.2,
      size: 0.85,
      n: 17,
      rise: 0.55,
      posts: false,
      key: PAL.gold,
    });
  // founders in their rows
  for (const [x, s] of [
    [53.2, 1],
    [72.8, -1],
  ])
    for (const z of [-22.6, -36.4, -42]) {
      if (x < 60 && z === -28.7) continue;
      r.m.boxAt(x, y, z, 4.4, 0.55, 2.9, PAL.slateDk, { bev: 0.12 });
      r.solid(x, y + 0.7, z, 4.2, 1.6, 2.7);
      r.prop(z === -36.4 ? 'h_coffin_decorated' : 'h_coffin', x, y + 0.55, z, (PI / 2) * s, 1.25);
      r.candles(x + s * 1.7, y + 0.55, z + 1.1, 3, 0.35, { i: 0.5, r: 5.5 });
    }
  r.prop('h_coffin', 72.6, y, -29.4, 0.9, 1.25, { solid: 1 });
  r.prop('h_bone_A', 69.8, y + 0.15, -27, 1)
    .prop('h_skull', 70.6, y, -26.2, 2, 0.9)
    .prop('h_ribcage', 54, y + 0.4, -27, 0.5);
  r.big.geo(bellGeometry(36), mat4(63, y + 2.1, -40.6, 0, V(3.6, 3.8, 3.6)), bellColor(rng(8), { k: 1.25 }));
  r.big.boxAt(63, y + 6.1, -40.6, 7, 0.55, 0.7, PAL.woodDk, { bev: 0.1 });
  for (const s of [-1, 1]) r.big.boxAt(63 + s * 3.2, y + 0.5, -40.6, 0.6, 6, 0.8, PAL.woodDk, { bev: 0.1 });
  r.solid(63, y + 4, -40.6, 3.2, 4, 3.2);
  r.candles(60, y + 0.5, -39.7, 6, 0.6, { i: 1.1, r: 9, live: true }).candles(66, y + 0.5, -39.6, 6, 0.6, {
    i: 1.1,
    r: 9,
    live: true,
  });
  dg.shafts.push({ top: V(65, 24, -39), bottom: V(63, 5, -42), w0: 1.6, w1: 4.6, color: [1, 0.85, 0.6], k: 0.3 });
  r.light(63, y + 6, -40, [1, 0.75, 0.45], 14, 1.4);
  r.sconce(X0 + 0.1, y + 3, -26.4, PI / 2, { i: 1.7 })
    .sconce(X0 + 0.1, y + 3, -33.6, PI / 2, { i: 1.7 })
    .sconce(X1 - 0.1, y + 3, -25.6, -PI / 2, { i: 1.7 })
    .sconce(X1 - 0.1, y + 3, -33, -PI / 2, { i: 1.5 })
    .sconce(66.6, y + 3, Z1 - 0.1, PI, { i: 1.6 })
    .sconce(73.4, y + 3, Z1 - 0.1, PI, { i: 1.6 });
  for (const [x, z, a] of [
    [X0 + 0.15, -38.8, PI / 2],
    [X1 - 0.15, -38.8, -PI / 2],
    [X1 - 0.15, -29.2, -PI / 2],
    [X0 + 0.15, -22, PI / 2],
  ])
    r.tile('d_banner_patternA_red', x, y + 3.7, z, a, 1.35);
  for (const x of [58, 68]) r.tile('d_banner_shield_red', x, y + 3.6, Z0 + 0.15, 0, 1.25);
  r.m.roots([X1 - 0.1, y + 9, -21], [-1, 0], { n: 6, len: 4, floor: y, spread: 1.6, r: 0.32, seed: 31 });
  // ---- the dead rise; the way west opens when they rest
  const ids = [
      ['uc_e_crypt1', 57.6, -29, 'crypt_guard', 'skel_warrior'],
      ['uc_e_crypt2', 68, -35.6, 'crypt_mages', 'skel_mage'],
    ],
    g = savedGate(dg, r, 'uc_gate_crypt', { x: 49.2, y, z: -30, w: 4.4, h: 4.7, yaw: PI / 2 });
  const check = quiet => {
    if (ids.every(([id]) => opened(id)) && !g.open) {
      if (!quiet) wait(0.4).then(() => sfx('puzzle_solved'));
      g.unlock();
    }
  };
  for (const [id, x, z, encounter, actor] of ids)
    K.enemy(dg, { id, pos: V(x, y, z), encounter, actor, roam: 4, respawn: false });
  (dg.offs ??= []).push(G.bus.on('enemy_defeated', () => check()));
  check(true);
  dg.cryptCheck = check;
  for (const [x, z, k] of [
    [51.4, -44.4, 'pot'],
    [52.6, -44.7, 'pot'],
    [74.8, -44.4, 'crate'],
    [74.6, -19.8, 'pot'],
    [51.2, -19.8, 'barrel'],
  ])
    K.breakable(dg, { pos: V(x, y, z), kind: k });
  // corridor to the sanctum
  r.floor(40.4, -32.4, 50.2, -27.6, { y, style: 'cool' });
  r.wall(42.1, -32.4, 48.4, -32.4, { h: 8, inward: [0, 1], variants: false }).wall(42.1, -27.6, 48.4, -27.6, {
    h: 8,
    inward: [0, -1],
    variants: false,
  });
  r.m.arch(45.2, y, -30, PI / 2, { w: 3.9, spring: 3.4, depth: 1, size: 0.6, n: 9 });
  r.candles(47.6, y, -32, 4, 0.4, { i: 0.8 }).candles(43, y, -28.2, 4, 0.4, { i: 0.8 });
  K.glintTrail(dg, { points: [V(47.6, y + 0.9, -30), V(42, y + 0.9, -30)], n: 4 });
  // ---- ossuary behind the founder's bell
  r.floor(57, -57, 69, -45.4, { y, style: 'dirt' });
  r.wall(57, -57, 57, -47.2, { h: 8, inward: [1, 0] })
    .wall(69, -57, 69, -47.2, { h: 8, inward: [-1, 0] })
    .wall(57, -57, 69, -57, { h: 8, inward: [0, 1] })
    .wall(57, -47.2, 69, -47.2, { h: 8, inward: [0, -1], openings: [{ at: 6, w: 4, h: 4, arch: false }] });
  crackedWall(dg, r, { id: 'uc_wall_crypt', x: 63, y, z: -46.4, w: 4, h: 4, yaw: 0 });
  const RR = rng(51);
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1,
      row = (i / 16) | 0;
    r.prop(
      'h_skull',
      63 + side * (5.2 - row * 0.1) + RR.range(-0.2, 0.2),
      y + row * 0.78,
      -49.4 - ((i % 16) / 2) * 0.92 + RR.range(-0.1, 0.1),
      side > 0 ? -PI / 2 + RR.range(-0.4, 0.4) : PI / 2 + RR.range(-0.4, 0.4),
      RR.range(0.85, 1.05),
    );
  }
  r.solid(57.8, y + 1, -53, 1.4, 3, 8).solid(68.2, y + 1, -53, 1.4, 3, 8);
  K.chest(dg, {
    id: 'uc_c_ossuary',
    pos: V(60.8, y, -54.8),
    yaw: 0.4,
    contents: [{ gear: 'tuning_fork' }, { item: 'tonic', n: 1 }],
  });
  K.feather(dg, { id: 'uc_f_ossuary', pos: V(65.4, y + 1.4, -54.4) });
  r.candles(63, y, -55.8, 8, 1, { i: 1.5, r: 11, live: true });
  r.prop('h_skull_candle', 59.4, y, -48.6, 0.6, 1).crystals(68, y, -56, 5, 0.9, { color: VIOLET, i: 1, r: 8 });
}
function sanctum(dg) {
  const cx = 30,
    cz = -30,
    R = 10.4,
    y = 5,
    r = new Room(dg, 'sanctum', {
      boxes: [{ circle: [cx, cz, 10.8], x0: 19, x1: 41, z0: -41, z1: -19, y0: 4, y1: 30 }],
      y,
      amb: [
        [0.15, 0.2, 0.25],
        [0.07, 0.13, 0.17],
      ],
      fade: [14, 24],
      links: ['crypt', 'hall'],
      see: [
        ['crypt', p => p.y < 9],
        ['hall', p => p.y > 7],
      ],
    });
  r.sector(cx, cz, 0.01, 10.9, 0, PI * 2, y, { pave: false, seed: 2 });
  r.m.paveRing(cx, cz, 3.6, 10.9, 0, PI * 2, y, { seed: 2, size: 1.5, col: PAL.marble, col2: PAL.flagCool });
  r.solid(40.7, y - 0.8, -30, 2, 1.6, 4.6);
  r.solid(cx, y - 0.9, cz, 8, 1.8, 8);
  const wl = { col: PAL.flagCool, col2: PAL.slate };
  r.rotunda(
    cx,
    cz,
    16,
    R,
    y,
    18,
    {
      4: [{ y, h: 18, openings: [{ w: 3.2, h: 5 }] }],
      10: [
        { y, h: 5 },
        { y: 10, h: 13, openings: [{ w: 3.4, h: 5.2 }] },
      ],
    },
    { span: 0, ribs: false, wall: wl },
  );
  for (let i = 0; i < 16; i++)
    r.rib(cx, cz, (i + 0.5) * 22.5 * D, R / Math.cos(11.25 * D) - 0.1, y, 10, {
      reach: 6,
      w: 0.7,
      d: 0.8,
      col: PAL.slate,
    });
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * PI * 2;
    r.big.box(mat4(cx + Math.sin(a) * 6.8, y + 0.01, cz - Math.cos(a) * 6.8, -a), 0.9, 0.05, 0.16, PAL.gold, 0.02, 'y');
  }
  for (const [q, h] of [
    [3.9, 0.28],
    [3.2, 0.56],
  ]) {
    const p = Array.from({ length: 20 }, (_, i) => [
      cx + Math.sin((i / 20) * PI * 2) * q,
      cz + Math.cos((i / 20) * PI * 2) * q,
    ]);
    r.m.slab(p, y + h, 0.4, 0.1, q > 3.5 ? PAL.marble : mulc(PAL.marble, 1.1));
    r.phys.addCylinder(V(cx, y + h - 0.3, cz), q * 0.98, 0.6, 20);
  }
  K.chest(dg, {
    id: 'uc_windbell',
    pos: V(cx, y + 0.56, cz),
    yaw: PI / 2,
    big: true,
    contents: [{ ability: 'glide' }],
  });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * PI * 2;
    if (Math.abs((((a * 180) / PI - 90 + 540) % 360) - 180) < 24) continue;
    r.crystals(cx + Math.sin(a) * 9, y, cz - Math.cos(a) * 9, 5, i % 2 ? 1.5 : 2.1, {
      tilt: [-Math.sin(a) * 0.35, 1, Math.cos(a) * 0.35],
      i: 0.62,
      r: 8,
    });
  }
  for (const a of [35, 145, 200, 335])
    r.candles(cx + Math.sin(a * D) * 4.9, y, cz - Math.cos(a * D) * 4.9, 5, 0.55, {
      i: 1,
      r: 7,
      live: a === 145 || a === 335,
    });
  // small wind bells hang in the vault and stir
  const bells = new THREE.Group(),
    RR = rng(6);
  r.group.add(bells);
  const hang = [];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      q = 2 + (i % 4) * 1.7,
      yy = y + 8 + RR() * 5,
      x = cx + Math.sin(a) * q,
      z = cz + Math.cos(a) * q;
    chain(r, V(x, yy + 0.8, z), V(x, y + 20, z), 0.32);
    r.big.geo(bellGeometry(18), mat4(x, yy, z, a, V(0.9, 1, 0.9)), bellColor(rng(i), { k: 1.3 }));
    hang.push([x, yy, z]);
  }
  dg.windBells = hang;
  dg.shafts.push({
    top: V(cx + 2, y + 24, cz - 3),
    bottom: V(cx, y, cz),
    w0: 2.2,
    w1: 6.4,
    color: [0.8, 0.95, 1],
    k: 0.24,
  });
  r.light(cx, y + 5, cz, [0.85, 0.92, 1], 15, 1.15);
  dg.pool.add(cx, y + 6, cz, [0.9, 0.95, 1], 30, { flicker: 0, dist: 17 });
  // ledge to the hall
  const a0 = 225 * D;
  r.sector(cx, cz, 7.2, 12.1, a0 - 14 * D, a0 + 14 * D, 10, {
    faces: 'iab',
    drop: 1.2,
    col: PAL.marble,
    col2: PAL.flagCool,
    seed: 9,
  });
  for (const s of [-1, 1]) {
    const b = a0 + s * 10 * D,
      x = cx + Math.sin(b) * 8.4,
      z = cz - Math.cos(b) * 8.4;
    r.m.boxAt(x, y, z, 0.8, 3.9, 0.8, PAL.slate, { yaw: -b, bev: 0.1 });
    r.m.boxAt(x, y + 3.7, z, 1.3, 0.6, 1.8, PAL.slate, { yaw: -b, bev: 0.1 });
    r.solid(x, y + 2, z, 0.8, 4, 0.8, -b);
    r.crystals(cx + Math.sin(a0 + s * 12 * D) * 9.7, 10, cz - Math.cos(a0 + s * 12 * D) * 9.7, 3, 0.6, {
      i: 0.7,
      r: 6,
    });
  }
  const ux = cx + Math.sin(a0) * 4.9,
    uz = cz - Math.cos(a0) * 4.9;
  dg.sanctumAir = () => {
    if (dg.sAir) return;
    dg.sAir = K.updraft(dg, { pos: V(ux, y, uz), radius: 1.9, height: 10.5 });
  };
  if (opened('uc_windbell') || G.state.abilities.glide) dg.sanctumAir();
  void MOON;
  void markOpen;
}
