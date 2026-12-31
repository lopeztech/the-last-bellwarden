// OWNER: dungeon. The Descent and the Hall of the Drowned Bell: the hub you see first, cross three times and finally fly across.
import * as THREE from 'three';
import { G, rng } from '../../core/ctx.js';
import { Room, V, WARM, CYAN, MOON, mat4 } from './builder.js';
import { PAL, mulc, mixc, Mesher, lin } from './geo.js';
import { Bridge, GreatBell, chain, crackedWall, bellPull, opened } from './mech.js';
import { createWaterfall } from '../../gfx/water.js';
import * as K from '../kinds.js';
const D = Math.PI / 180;
export function buildDescent(dg) {
  const r = new Room(dg, 'descent', {
    boxes: [
      { x0: -4.6, x1: 4.6, y0: 5, y1: 26, z0: 25.4, z1: 64 },
      { x0: -8, x1: -4.6, y0: 13, y1: 26, z0: 40.5, z1: 47.5 },
    ],
    y: 7,
    amb: [
      [0.1, 0.15, 0.18],
      [0.04, 0.07, 0.1],
    ],
    fade: [15, 25],
    links: ['hall'],
    see: ['hall'],
  });
  const W = 4.6,
    wall = { kit: false, h: 20, y: 6, ragged: 4 };
  r.floor(-W, 55.6, W, 64, { y: 14, style: 'flag' })
    .floor(-W, 25.2, W, 37.7, { y: 7, style: 'cool', size: 1.7 })
    .stairs(0, 37.6, [0, 1], W * 2, 7, 14, 18, { seed: 8 });
  r.wall(W, 25.8, W, 64, wall);
  r.wall(-W, 25.8, -W, 40.5, wall).wall(-W, 47.5, -W, 64, wall);
  r.wall(-W, 64, W, 64, { ...wall, y: 14, h: 12, openings: [{ at: W, w: 5, h: 6.6, key: PAL.gold }] });
  // hidden shelf in the west wall
  r.wall(-W, 40.5, -W, 47.5, { ...wall, h: 6.9 });
  r.floor(-8, 40.5, -W, 47.5, { y: 13, style: 'dirt', edge: '' });
  r.wall(-8, 40.5, -8, 47.5, { ...wall, y: 13, h: 10 })
    .wall(-8, 40.5, -W, 40.5, { ...wall, y: 13, h: 10, inward: [0, 1] })
    .wall(-8, 47.5, -W, 47.5, { ...wall, y: 13, h: 10, inward: [0, -1] });
  r.cliff([-W, 40.5], [-W, 47.5], [1, 0], 13, 0.9, 4);
  r.candles(-7.2, 13, 46.6, 3, 0.4, { i: 0.5 });
  K.chest(dg, {
    id: 'uc_c_stair',
    pos: V(-6.6, 13, 43.4),
    yaw: Math.PI / 2,
    contents: [{ item: 'potion', n: 2 }, { glints: 30 }],
  });
  // pilasters with lanterns and shallow arches march down the stair
  for (const [z, y] of [
    [33.5, 7],
    [42.5 - 3.2, 7.6],
    [48.8, 11.4],
    [55, 13.8],
  ])
    for (const s of [-1, 1]) {
      r.m.boxAt(s * (W - 0.35), y - 0.6, z, 0.9, 7.6, 1.3, PAL.slateDk, { bev: 0.1 });
      r.m.boxAt(s * (W - 0.5), y + 6.6, z, 1.3, 0.7, 1.7, PAL.slate, { bev: 0.12 });
      r.solid(s * (W - 0.35), y + 3.4, z, 0.9, 8, 1.3);
    }
  for (const [z, y] of [
    [39.3, 14.8],
    [48.8, 18.6],
  ])
    r.m.arch(0, y - 6, z, 0, {
      w: 7.2,
      spring: 5.6,
      depth: 1.3,
      size: 0.8,
      n: 13,
      rise: 0.62,
      key: PAL.gold,
      posts: false,
    });
  r.sconce(-W + 0.1, 10, 35.6, Math.PI / 2, { i: 1.7, power: 32 })
    .sconce(W - 0.1, 10, 35.6, -Math.PI / 2, { i: 1.7, power: 32 })
    .sconce(W - 0.1, 14.6, 46.4, -Math.PI / 2, { i: 1.2 })
    .sconce(-W + 0.1, 17.4, 58.6, Math.PI / 2, { i: 1, power: 24 });
  // the daylight behind you
  const day = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.3) }),
  );
  day.material.userData.noStylize = true;
  day.position.set(0, 17.5, 65.8);
  day.rotation.y = Math.PI;
  r.group.add(day);
  r.light(0, 18, 62, [1, 0.82, 0.5], 20, 2.4);
  dg.pool.add(0, 18.5, 61.5, [1, 0.85, 0.55], 40, { flicker: 0, dist: 18 });
  for (const x of [-1.5, 0.2, 1.7])
    dg.shafts.push({
      top: V(x, 20.5, 64.8),
      bottom: V(x * 0.6, 14, 55 - x),
      w0: 1.3,
      w1: 2.4,
      color: [1, 0.8, 0.45],
      k: 0.2,
    });
  r.solid(0, 17, 66.6, 8, 9, 1.4);
  r.m.roots([-1.5, 20.8, 63.6], [0, -1], { n: 5, len: 5, floor: 14, spread: 2.4, r: 0.22, seed: 4 });
  r.m.roots([W - 0.1, 16.5, 42.5], [-1, 0], { n: 5, len: 2.6, floor: 9.2, spread: 1.4, r: 0.24, seed: 6 });
  r.m.roots([-W + 0.1, 13.2, 30.5], [1, 0], { n: 4, len: 3.4, floor: 7, spread: 1.1, r: 0.22, seed: 9 });
  r.prop('d_rubble_half', 2.4, 7, 36.6, -0.5, 0.55, { solid: null });
  r.tile('d_banner_blue', -W + 0.2, 15.6, 53, Math.PI / 2, 1.25).tile(
    'd_banner_blue',
    W - 0.2,
    15.6,
    53,
    -Math.PI / 2,
    1.25,
  );
  r.crystals(W - 0.7, 7, 29.2, 5, 0.8, { i: 0.9, r: 8 });
  for (const [x, z, y] of [
    [-3.3, 61.6, 14],
    [3.5, 60.4, 14],
    [3.6, 31, 7],
  ])
    K.breakable(dg, { pos: V(x, y, z), kind: 'pot' });
  K.glintTrail(dg, { points: [V(0, 13.4, 52.5), V(0, 10.6, 45), V(0, 8.2, 39.4)], n: 7 });
  dg.spawns.entrance = { pos: V(0, 14.05, 59.5), yaw: Math.PI };
  K.trigger(dg, {
    id: 'uc_leave',
    pos: V(0, 16, 63.8),
    size: [5, 4, 1.6],
    when: () => dg.time > 1.5 && G.mode === 'field',
    onEnter: () => G.flow.goto('overworld', 'undercroft_door'),
  });
  return r;
}
export function buildHall(dg) {
  const R = 25.4,
    r = new Room(dg, 'hall', {
      boxes: [
        { circle: [0, 0, 26], y0: -11, y1: 34, x0: -26, x1: 26, z0: -26, z1: 26 },
        { x0: 18, x1: 24, y0: 9, y1: 20, z0: -24, z1: -18 },
      ],
      y: 0,
      amb: [
        [0.09, 0.19, 0.23],
        [0.045, 0.1, 0.14],
      ],
      fade: [10, 23],
      deep: 12,
      links: ['descent', 'yard', 'cave', 'ante', 'sanctum', 'gallery'],
      see: [
        'descent',
        ['yard', p => p.x < 12],
        ['cave', () => opened('uc_door_east')],
        'ante',
        ['sanctum', () => opened('uc_windbell')],
        ['gallery', p => p.y > 5],
      ],
    });
  // ---- shell: eight straight facades between vault ribs
  const full = [{ y: 0, h: 24 }];
  r.rotunda(
    0,
    0,
    40,
    R,
    0,
    24,
    {
      0: [
        { y: 0, h: 13, openings: [{ w: 5, h: 6.8 }] },
        { y: 13, h: 11, openings: [{ w: 4.4, h: 6 }] },
      ],
      5: [
        { y: 0, h: 10 },
        { y: 10, h: 14, openings: [{ w: 3.8, h: 5.6 }] },
      ],
      10: [{ y: 0, h: 24, openings: [{ w: 4, h: 4.8, spring: 2.8 }] }],
      15: full,
      20: [
        { y: 0, h: 7 },
        { y: 7, h: 17, openings: [{ w: 6, h: 7.4 }] },
      ],
      25: full,
      30: [{ y: 0, h: 24, openings: [{ w: 5, h: 6.8 }] }],
      35: full,
    },
    { ribH: 12, reach: 10 },
  );
  // ---- ring floor: broken away to the north
  const g0 = 74 * D,
    g1 = 2 * Math.PI - g0,
    cut = (rad, a) => {
      const e = Math.min(a - g0, g1 - a) / D;
      return rad > 12.6 + 4.6 * Math.max(0, 1 - e / 9);
    };
  r.sector(0, 0, 17.2, 25.6, g0, g1, 0, { faces: 'ab', drop: 7, pave: false });
  r.sector(0, 0, 12.5, 17.2, g0 + 6.5 * D, g1 - 6.5 * D, 0, { faces: 'i', drop: 7, pave: false });
  r.m.paveRing(0, 0, 12.5, 25.6, g0, g1, 0, { seed: 5, size: 1.75, keep: cut, col: PAL.flag, col2: PAL.flagCool });
  for (const s of [-1, 1]) {
    const a = s > 0 ? g0 + 6.5 * D : g1 - 6.5 * D;
    r.cliff(
      [Math.sin(a) * 12.5, -Math.cos(a) * 12.5],
      [Math.sin(a) * 17.2, -Math.cos(a) * 17.2],
      [-Math.cos(a) * s, -Math.sin(a) * s],
      0,
      7,
      31 + s,
    );
  }
  // brass inlay circle that pulls the eye round
  for (let i = 0; i < 88; i++) {
    const a = g0 + 7 * D + ((g1 - g0 - 14 * D) * i) / 87;
    r.big.box(mat4(Math.sin(a) * 14, 0.01, -Math.cos(a) * 14, -a), 0.72, 0.05, 0.16, PAL.gold, 0.02, 'y');
  }
  // chasm throat under the missing floor
  for (let i = -8; i <= 8; i++) {
    const a = i * 9 * D,
      b = a + 9 * D,
      P = q => [Math.sin(q - 4.5 * D) * 25.5, -Math.cos(q - 4.5 * D) * 25.5];
    r.m.masonry(P(a), P(b), -10, 0, {
      out: [-Math.sin(a), Math.cos(a)],
      seed: 60 + i,
      col: PAL.slateDk,
      col2: lin(0x2d3a42),
      rowH: 1.3,
      blockW: 2.3,
      jitter: 0.25,
    });
  }
  r.sector(0, 0, 16.8, 27.2, -11 * D, 11 * D, 0, { faces: 'iab', drop: 7 });
  r.solid(0, -0.8, -28, 8, 1.6, 5);
  // ---- north balcony, high and out of reach
  r.sector(0, 0, 17.4, 27.2, -9.5 * D, 9.5 * D, 13, { faces: 'iab', drop: 1.5, seed: 8 });
  r.m.quad([-4.6, 11.4, -25.4], [4.6, 11.4, -25.4], [2.9, 11.4, -17.4], [-2.9, 11.4, -17.4], PAL.slateDk, [0, -1, 0]);
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++)
      r.m.boxAt(
        s * 2.3,
        11.4 - (4 - k) * 1.1,
        -24.6 + k * 0.1 - (3 - k) * -0 + k * 1.35,
        0.9,
        1.15,
        2 + k * 1.2,
        mulc(PAL.slate, 0.9 + k * 0.05),
        { bev: 0.1 },
      );
  // ---- NE ledge from the sanctum
  r.sector(0, 0, 20.2, 30.5, 45 * D - 6.4 * D, 45 * D + 6.4 * D, 10, { faces: 'iab', drop: 1.7, seed: 12 });
  {
    const n = [Math.SQRT1_2, -Math.SQRT1_2],
      t = [n[1] * -1, n[0]];
    for (const s of [-1, 1]) {
      const a = [n[0] * 26.2 + t[0] * s * 1.95, n[1] * 26.2 + t[1] * s * 1.95],
        b = [n[0] * 32 + t[0] * s * 1.95, n[1] * 32 + t[1] * s * 1.95];
      r.wall(...a, ...b, { y: 10, h: 9, kit: false, inward: [-t[0] * s, -t[1] * s] });
    }
  }
  // ---- south balcony and the twin stairs hugging the wall
  const s0 = 163 * D,
    s1 = 197 * D,
    y7 = 7;
  r.sector(0, 0, 16.6, 25.8, s0, s1, y7, { faces: 'i', drop: 1.4, seed: 15, col2: PAL.flagCool });
  for (const s of [-1, 1]) {
    const aT = 180 * D + s * 17 * D,
      aB = 180 * D + s * 61 * D,
      n = 20,
      P = (rad, a) => [Math.sin(a) * rad, -Math.cos(a) * rad],
      C = new Mesher(),
      RR = rng(20 + s),
      ri = 20.3,
      ro = 25.7;
    for (let i = 0; i < n; i++) {
      const a = aB + ((aT - aB) * i) / n,
        b = aB + ((aT - aB) * (i + 1)) / n,
        y = (7 * (i + 1)) / n - 0.14;
      let q = ri;
      while (q < ro - 0.1) {
        let w = RR.range(1.2, 2);
        if (ro - q - w < 0.7) w = ro - q;
        const A = P(q + 0.03, a),
          B = P(q + w - 0.03, a),
          E = P(q + w - 0.03, b),
          F = P(q + 0.03, b);
        r.m.slab([A, B, E, F], y, 0.5, 0.06, mulc(mixc(PAL.slateWarm, PAL.flag, RR()), RR.range(0.85, 1.1)));
        q += w;
      }
    }
    const m = 14;
    for (let i = 0; i < m; i++) {
      const a = aB + ((aT - aB) * i) / m,
        b = aB + ((aT - aB) * (i + 1)) / m,
        y0 = (7 * i) / m,
        y1 = (7 * (i + 1)) / m,
        A = P(ri, a),
        B = P(ro, a),
        E = P(ro, b),
        F = P(ri, b),
        up = [0, 1, 0];
      C.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [E[0], y1, E[1]], [F[0], y1, F[1]], PAL.slate, up);
      const mid = (a + b) / 2,
        out = [-Math.sin(mid), 0, Math.cos(mid)];
      C.quad([A[0], -1, A[1]], [F[0], -1, F[1]], [F[0], y1, F[1]], [A[0], y0, A[1]], PAL.slate, out);
      if (y1 > 0.4)
        r.m.masonry(A, F, 0, Math.max(0.3, y0 + 0.1), {
          out: [out[0], out[2]],
          seed: 33 + i * 2 + s,
          rowH: 0.8,
          blockW: 1.3,
          depth: 0.02,
        });
      const yaw = Math.atan2(F[0] - A[0], F[1] - A[1]);
      r.m.box(
        mat4(
          (A[0] + F[0]) / 2,
          (y0 + y1) / 2 + 0.42,
          (A[1] + F[1]) / 2,
          yaw,
          1,
          -Math.atan2(y1 - y0, Math.hypot(F[0] - A[0], F[1] - A[1])),
        ),
        0.5,
        1,
        1.72,
        mulc(PAL.slate, RR.range(0.9, 1.15)),
        0.1,
      );
      r.solid((A[0] + F[0]) / 2, (y0 + y1) / 2 + 0.3, (A[1] + F[1]) / 2, 0.5, 1.3, 1.7, yaw);
      if (i % 4 === 0) {
        r.m.boxAt(A[0], y0 - 0.1, A[1], 0.85, 1.75, 0.85, mulc(PAL.slate, 1.1), { yaw, bev: 0.12 });
        r.m.boxAt(A[0], y0 + 1.65, A[1], 1.05, 0.25, 1.05, mulc(PAL.slate, 1.35), { yaw, bev: 0.08 });
        if (i % 8 === 0) r.candles(A[0], y0 + 1.9, A[1], 3, 0.3, { i: 0.45, r: 6 });
      }
    }
    dg.physics.addStatic(C.build(null));
    // closing walls of the space under the balcony
    const ax = s * -5.2,
      A = [ax, 16.9],
      B = [ax * 1.52, 25.4];
    r.m.masonry(A, B, 0, 5.8, { out: [-s * 0.97, -0.26], seed: 40 + s, rowH: 0.85, blockW: 1.4, depth: 0.1 });
    r.m.masonry(A, B, 0, 5.8, { out: [s * 0.97, 0.26], seed: 45 + s, rowH: 0.85, blockW: 1.4, depth: 0.1 });
    r.solid((A[0] + B[0]) / 2, 3, (A[1] + B[1]) / 2, 0.7, 6.4, 9.2, Math.atan2(B[0] - A[0], B[1] - A[1]));
    // parapet of the balcony, broken in the middle
    for (const q of [5.5, 11.5]) {
      const a = 180 * D + s * q * D,
        x = Math.sin(a) * 16.95,
        z = -Math.cos(a) * 16.95;
      if (q > 6) {
        r.tile('d_barrier_half', x - Math.cos(a) * 1.7 * -s * 0, y7, z, -a + (s > 0 ? Math.PI : Math.PI), 1.15);
        r.solid(x, y7 + 0.6, z, 2.6, 1.2, 0.5, -a);
      }
    }
    for (const q of [6, 16]) {
      const a = 180 * D + s * q * D;
      r.m.boxAt(Math.sin(a) * 16.95, y7 - 0.02, -Math.cos(a) * 16.95, 0.95, 1.6, 0.95, PAL.slate, {
        yaw: -a,
        bev: 0.12,
      });
      r.m.boxAt(Math.sin(a) * 16.95, y7 + 1.58, -Math.cos(a) * 16.95, 1.2, 0.25, 1.2, mulc(PAL.slate, 1.3), {
        yaw: -a,
        bev: 0.08,
      });
      r.solid(Math.sin(a) * 16.95, y7 + 0.8, -Math.cos(a) * 16.95, 0.95, 1.8, 0.95, -a);
      if (q === 6)
        (r.fire(Math.sin(a) * 16.95, y7 + 2.05, -Math.cos(a) * 16.95, { i: 1.2, power: 26, size: 1.1 }),
          r.m.boxAt(Math.sin(a) * 16.95, y7 + 1.8, -Math.cos(a) * 16.95, 0.7, 0.3, 0.7, PAL.bronze, { bev: 0.1 }));
    }
  }
  // sealed niche behind the balcony front
  r.m.masonry([-5.3, 17], [-2, 17], 0, 5.8, { out: [0, -1], seed: 50, rowH: 0.85, blockW: 1.3, depth: 0.1 });
  r.m.masonry([2, 17], [5.3, 17], 0, 5.8, { out: [0, -1], seed: 51, rowH: 0.85, blockW: 1.3, depth: 0.1 });
  r.m.masonry([-2, 17], [2, 17], 4, 5.8, { out: [0, -1], seed: 52, rowH: 0.85, blockW: 1.1, depth: 0.1 });
  r.solid(-3.65, 3, 17.4, 3.3, 6.4, 0.9).solid(3.65, 3, 17.4, 3.3, 6.4, 0.9).solid(0, 5, 17.4, 4.2, 2, 0.9);
  crackedWall(dg, r, { id: 'uc_wall_hall', x: 0, y: 0, z: 17.35, yaw: Math.PI, w: 4, h: 4 });
  r.candles(-2.6, 0, 23.6, 5, 0.6, { i: 0.8 }).candles(2.8, 0, 23.4, 4, 0.5, { i: 0.6 });
  r.prop('d_coin_stack_medium', -1.9, 0, 24.2, 0.4).prop('d_coin_stack_small', 1.9, 0, 23.9, 1);
  K.chest(dg, {
    id: 'uc_c_balcony',
    pos: V(0, 0, 23.2),
    yaw: Math.PI,
    contents: [{ item: 'ether', n: 2 }, { chime: 'ward' }],
  });
  // ---- the bell
  const bell = (dg.bell = new GreatBell(dg, r, { x: 0, y: 4.6, z: 0, size: 11 }));
  dg.physics.addCylinder(V(0, 5.6, 0), 6.5, 2, 20);
  dg.physics.addCylinder(V(0, 10.5, 0), 4.3, 8.5, 14);
  dg.physics.addBox(V(0, 16.8, 0), V(3.3, 3, 9.6));
  for (const s of [-1, 1]) {
    chain(r, V(0, 18, s * 3.6), V(0, 36, s * 2.6), 1.9);
    chain(r, V(s * 3.4, 15, 0), V(s * 21, 24, s * 9), 1.15, 1.2);
    chain(r, V(s * 3.4, 14, 1), V(s * 18, 23, -s * 15), 1.15, 1.8);
  }
  for (const [x, z, w] of [
    [-2.5, 1, 2.4],
    [2, -1.5, 3],
    [0.3, 2.6, 2],
    [4.4, 1.8, 1.4],
  ])
    dg.shafts.push({
      top: V(x * 1.3 + 2, 34, z * 1.3 - 2),
      bottom: V(x * 1.6 - 1, -3, z * 1.6 + 1),
      w0: w,
      w1: w * 1.7,
      color: MOON,
      k: 0.2,
    });
  r.light(0, 17, 0, MOON, 17, 1.5);
  r.light(0, -5, 0, CYAN, 22, 2.6);
  // chasm: crystal spires under the bell, mist, a waterfall into the dark
  r.crystals(0, -11.5, 0, 9, 5.2, { i: 0, r: 1 });
  for (const [a, q] of [
    [20, 23],
    [-32, 24],
    [52, 23.5],
    [-60, 23],
    [140, 11.6],
    [215, 11.6],
    [95, 11.4],
  ])
    r.crystals(Math.sin(a * D) * q, q > 15 ? -5.5 : -4.2, -Math.cos(a * D) * q, 5, 1.7, {
      i: 0.9,
      r: 9,
      tilt: [-Math.sin(a * D) * (q > 15 ? 0.8 : -0.8) * (q > 15 ? 1 : 1), 0.8, Math.cos(a * D) * 0.8],
    });
  dg.mist(r, { x: 0, z: 0, y: -7, w: 51, d: 51, color: [0.05, 0.3, 0.34], round: true, k: 0.62, layers: 4, step: 1.3 });
  const wf = createWaterfall({
    top: V(Math.sin(-45 * D) * 24.7, 8.2, -Math.cos(-45 * D) * 24.7),
    width: 2.6,
    height: 17,
    yaw: 45 * D,
  });
  r.group.add(wf);
  if (wf.update) dg.onUpdate(dt => wf.update(dt));
  {
    const a = -45 * D,
      x = Math.sin(a) * 25,
      z = -Math.cos(a) * 25;
    r.m.boxAt(x, 7.9, z, 4, 0.6, 2.4, PAL.slate, { yaw: -a, bev: 0.15 });
    r.m.arch(x + Math.sin(a) * 0.2, 8.4, z - Math.cos(a) * 0.2, -a, {
      w: 3,
      spring: 1.2,
      depth: 1.2,
      size: 0.6,
      n: 7,
      col: PAL.slate,
    });
    r.light(x * 0.9, 1, z * 0.9, CYAN, 11, 0.9);
  }
  // ---- foundry gears in the south-east and south-west facades
  for (const [a, y, q, sp, t] of [
    [135, 11.6, 3.7, 0.12, 13],
    [150.5, 14.6, 2.1, -0.21, 9],
    [225, 12.2, 4.1, -0.1, 15],
    [208, 16, 2.4, 0.17, 9],
  ])
    dg.gear(r, Math.sin(a * D) * 24.7, y, -Math.cos(a * D) * 24.7, q, t, 0.7, -a * D, sp);
  // ---- light and dressing
  const sc = (a, y, o) => r.sconce(Math.sin(a * D) * 25.1, y, -Math.cos(a * D) * 25.1, -a * D, o);
  for (const a of [262.5, 277.5, 82.5, 97.5]) sc(a, 3.1, { i: 1.7, r: 15, power: 40 });
  for (const a of [172, 188]) sc(a, 10.4, { i: 1.2, r: 11, power: 30 });
  for (const a of [-7.4, 7.4]) (sc(a, 3.2, { i: 1.6, r: 12, power: 34 }), sc(a, 16.2, { i: 1.5, r: 11, power: 30 }));
  for (const a of [111, 249]) sc(a, 3.4, { i: 1.4, r: 13 });
  for (const a of [255, 285, 75, 105])
    r.tile('d_banner_patternB_blue', Math.sin(a * D) * 24.95, 5.4, -Math.cos(a * D) * 24.95, -a * D, 1.35);
  for (const a of [166, 194])
    r.tile('d_banner_shield_yellow', Math.sin(a * D) * 24.9, 9.6, -Math.cos(a * D) * 24.9, -a * D, 1.2);
  r.m.roots([Math.sin(118 * D) * 25.2, 9, -Math.cos(118 * D) * 25.2], [-Math.sin(118 * D), Math.cos(118 * D)], {
    n: 7,
    len: 7.5,
    floor: 0,
    spread: 2,
    r: 0.42,
    seed: 14,
  });
  r.m.roots([Math.sin(-58 * D) * 25.2, 7, -Math.cos(-58 * D) * 25.2], [0.85, 0.5], {
    n: 6,
    len: 1.5,
    floor: -7,
    spread: 2,
    r: 0.36,
    seed: 15,
  });
  r.m.roots([Math.sin(25 * D) * 25.2, 6, -Math.cos(25 * D) * 25.2], [-0.42, 0.9], {
    n: 5,
    len: 1,
    floor: -8,
    spread: 1.6,
    r: 0.3,
    seed: 18,
  });
  r.prop('d_rubble_large', Math.sin(80 * D) * 22, 0, -Math.cos(80 * D) * 22, 1.2, 0.5, { solid: 1 })
    .prop('d_rubble_half', Math.sin(281 * D) * 23, 0, -Math.cos(281 * D) * 23, 2.6, 0.6, { solid: 1 })
    .prop('d_pillar', -18.2, 0.5, 13.2, 1.1, 1, { roll: 1.5 });
  r.prop('d_crates_stacked', -23, 0, 7.6, 1.9, 1, { solid: 1 })
    .prop('d_barrel_large', 22.8, 0, 7.8, 0.3, 1, { solid: 'cyl' })
    .prop('d_barrel_small_stack', 21.4, 0, 9.8, 0.9, 1, { solid: 1 });
  for (const [a, q] of [
    [126, 17.8],
    [234, 17.8],
  ])
    r.prop('h_shrine_candles', Math.sin(a * D) * q, 0, -Math.cos(a * D) * q, -a * D, 1.25, { solid: 1 }).candles(
      Math.sin(a * D) * q,
      1.3,
      -Math.cos(a * D) * q,
      3,
      0.3,
      { i: 0.9, r: 8, live: true },
    );
  // ---- life
  K.savePoint(dg, { id: 'uc_save_hall', pos: V(-9.6, 0, 13.6), spawn: 'hall' });
  dg.spawns.hall = { pos: V(-6.4, 0.05, 14.2), yaw: Math.PI };
  K.npc(dg, { id: 'ghost', pos: V(-19.4, 0, 4.9), yaw: 1.9, actor: 'skel_minion', name: 'Ambrose', idle: 'Idle_B' });
  K.enemy(dg, { id: 'uc_e_hall', pos: V(17.5, 0, 8), encounter: 'crypt_guard', actor: 'skel_warrior', roam: 4 });
  for (const [x, z, k] of [
    [-22.3, 9.3, 'pot'],
    [-21.2, 10.6, 'pot'],
    [22.8, 5.8, 'crate'],
    [23.2, -4.6, 'pot'],
    [-23.6, -4.4, 'pot'],
    [13.2, 15.2, 'pot'],
    [-14.5, 13.6, 'barrel'],
  ])
    K.breakable(dg, { pos: V(x, 0, z), kind: k });
  for (const s of [-1, 1])
    K.glintTrail(dg, {
      points: [170, 150, 130, 112].map(q => {
        const a = 180 * D + s * (180 - q) * D;
        const t = Math.max(0, Math.min(1, (61 - (180 - q)) / 44));
        return V(Math.sin(a) * 23, 7 * t + 0.6, -Math.cos(a) * 23);
      }),
      n: 8,
    });
  K.glintTrail(dg, {
    points: [100, 118, 140, 165, 180, 195, 220, 242, 260].map(a =>
      V(Math.sin(a * D) * 14.9, 0.6, -Math.cos(a * D) * 14.9),
    ),
    n: 12,
  });
  K.feather(dg, { id: 'uc_f_bell', pos: V(0, 18.7, 0) });
  // ---- way back from the north, let down from the far side
  const br = new Bridge(dg, r, {
    x: -11.4,
    y: 0,
    z: -12.4,
    len: 21.4,
    w: 3.2,
    yaw: Math.atan2(-15.6, 14.6),
    on: opened('uc_bridge_north'),
    color: WARM,
    drop: 5.5,
  });
  bellPull(dg, r, {
    id: 'uc_bridge_north',
    x: 3,
    y: 0,
    z: -23.2,
    yaw: -0.5,
    once: true,
    prompt: 'Lower the bridge',
    onPull: async () => {
      br.set(true);
    },
  });
  dg.north = br;
  // ---- the bell breathes once you hold the Windbell
  const up = [
    [9.8, 1.5],
    [-9.8, 1.5],
  ];
  dg.wakeAir = instant => {
    if (dg.air) return;
    dg.air = up.map(([x, z]) => K.updraft(dg, { pos: V(x, -8, z), radius: 2.7, height: 30 }));
    if (!instant) bell.toll();
  };
  if (opened('uc_windbell') || G.state.abilities.glide) dg.wakeAir(true);
  return r;
}
