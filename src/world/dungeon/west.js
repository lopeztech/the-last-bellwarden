// OWNER: dungeon. West wing: the Mould Yard (push blocks) and the Chapel of the Round (lamps lit in the order of a mural).
import * as THREE from 'three';
import { G, rng, wait } from '../../core/ctx.js';
import { Room, V, CYAN, MOON, mat4 } from './builder.js';
import { PAL, mulc, mixc, lin, bellGeometry, bellColor } from './geo.js';
import { savedGate, bellPull, chain, opened, markOpen, sfx, fx } from './mech.js';
import { createWater } from '../../gfx/water.js';
import * as K from '../kinds.js';
const PI = Math.PI;
/** one push-block area: keeps blocks on the allowed cells and puts them back when you walk away */
function yardBlocks(dg, list, zoneBox, floorOk) {
  const blocks = list.map(([id, x, z]) =>
    K.pushBlock(dg, { id, pos: V(x, 0, z), size: 2, cell: 2, canMove: (a, b) => floorOk(b.x, b.z) }),
  );
  const reset = () => blocks.forEach(b => b.reset());
  let away = 0;
  dg.onUpdate(dt => {
    const p = G.player.position,
      inside = p.x > zoneBox[0] && p.x < zoneBox[1] && p.z > zoneBox[2] && p.z < zoneBox[3] && p.y > -4 && p.y < 12;
    away = inside ? 0 : away + dt;
    if (away > 1.2 && away - dt <= 1.2) blocks.forEach(b => b.reset({ silent: true }));
  });
  return { blocks, reset };
}
/** The test layout. '#' plinth, 'B' block, 'o' plate. 8 columns from x=-62.6, 9 rows from z=-13, 2 units a cell. Checked by /tools-style solver in the dungeon tests. */
export const YARD = [
  '........',
  '.o#..#o.',
  '........',
  '#.B..#..',
  '.....B..',
  '.#....#.',
  '........',
  '........',
  '........',
];
export const cellX = i => -62.6 + 2 * i,
  cellZ = j => -13 + 2 * j;
export function flask(r, x, y, z, rad, h, seed = 1) {
  // iron-banded casting flask with a flat, walkable crown
  const R = rng(seed),
    M = r.m,
    n = 14;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * PI * 2,
      w = (2 * PI * rad) / n;
    M.boxAt(
      x + Math.sin(a) * rad * 0.93,
      y,
      z + Math.cos(a) * rad * 0.93,
      w * 1.02,
      h - 0.12,
      0.4,
      mulc(mixc(PAL.clay, PAL.clayDk, R()), R.range(0.85, 1.1)),
      { yaw: a, bev: 0.07 },
    );
  }
  for (const q of [0.14, 0.5, 0.86])
    for (let k = 0; k < n; k++) {
      const a = (k / n) * PI * 2,
        w = (2 * PI * (rad + 0.24)) / n;
      r.big.boxAt(
        x + Math.sin(a) * (rad * 0.93 + 0.2),
        y + h * q - 0.14,
        z + Math.cos(a) * (rad * 0.93 + 0.2),
        w * 1.03,
        0.28,
        0.1,
        PAL.iron,
        { yaw: a, bev: 0.03 },
      );
    }
  const pts = Array.from({ length: n }, (_, k) => [
    x + Math.sin((k / n) * PI * 2) * rad * 1.04,
    z + Math.cos((k / n) * PI * 2) * rad * 1.04,
  ]);
  M.slab(pts, y + h, 0.16, 0.07, PAL.slateWarm);
  M.slab(
    pts.map(([a, b]) => [x + (a - x) * 0.55, z + (b - z) * 0.55]),
    y + h + 0.06,
    0.1,
    0.05,
    PAL.bronzeDk,
  );
  r.phys.addCylinder(V(x, y + h / 2, z), rad * 1.04, h, 14);
  return r;
}
export function buildWest(dg) {
  yard(dg);
  chapel(dg);
}
function yard(dg) {
  const r = new Room(dg, 'yard', {
    boxes: [
      { x0: -46, x1: -32, y0: -1, y1: 18, z0: -8, z1: 8 },
      { x0: -32, x1: -25.4, y0: -1, y1: 9, z0: -2.8, z1: 2.8 },
      { x0: -63.6, x1: -47.6, y0: -1, y1: 18, z0: -14, z1: 18 },
      { x0: -44, x1: -34, y0: -1, y1: 14, z0: 8, z1: 19 },
    ],
    y: 0,
    amb: [
      [0.12, 0.15, 0.2],
      [0.05, 0.07, 0.11],
    ],
    fade: [6.5, 13],
    links: ['hall', 'chapel'],
    see: [
      ['hall', p => p.x > -50],
      ['chapel', p => p.x < -46.5 || opened('uc_short_west')],
    ],
  });
  const H = 13,
    W = { h: H };
  // throat to the hall
  r.floor(-32, -2.8, -25.2, 2.8, { y: 0, style: 'flag' });
  r.wall(-32, -2.8, -26.8, -2.8, { h: 8, inward: [0, 1], variants: false }).wall(-32, 2.8, -26.8, 2.8, {
    h: 8,
    inward: [0, -1],
    variants: false,
  });
  r.m.arch(-29.4, 0, 0, PI / 2, { w: 4.7, spring: 3.4, depth: 1.1, size: 0.7, n: 11 });
  // ---- first yard
  r.floor(-47.8, -8, -32, 8, { style: 'tile' });
  r.wall(-32, -8, -32, 8, { ...W, openings: [{ at: 8, w: 5, h: 6 }] })
    .wall(-46, -8, -46, 8, { ...W, openings: [{ at: 8, w: 4.4, h: 5.4 }] })
    .wall(-46, -8, -32, -8, { ...W, openings: [{ at: 7, w: 3.6, h: 5 }] })
    .wall(-46, 8, -32, 8, { ...W, openings: [{ at: 7, w: 4.4, h: 5 }] });
  for (const [x, z] of [
    [-45.3, -7.3],
    [-32.7, -7.3],
    [-45.3, 7.3],
    [-32.7, 7.3],
  ])
    r.rib(x, z, 0, 0, 0, 7.5, { reach: 0, w: 1.5, d: 1.5 });
  const g1 = savedGate(dg, r, 'uc_gate_yard1', { x: -46.8, z: 0, y: 0, w: 4.4, h: 4.6, yaw: PI / 2 }),
    gC = savedGate(dg, r, 'uc_gate_yardC', { x: -39, z: 8.8, y: 0, w: 4.4, h: 4.4 });
  // floor groove from block to plate, then on to the second plate: one stone, two uses
  const groove = (x0, z0, x1, z1) => {
    r.m.boxAt(
      (x0 + x1) / 2,
      0.005,
      (z0 + z1) / 2,
      Math.abs(x1 - x0) + 0.16,
      0.02,
      Math.abs(z1 - z0) + 0.16,
      PAL.bronzeDk,
      { bev: 0.005 },
    );
  };
  groove(-39, 3, -39, -3);
  groove(-39, -3, -35, -3);
  for (const [a, b, c, d] of [
    [-39, -4.25, 13.4, 0.3],
    [-33.75, -0.6, 0.3, 7],
  ])
    r.m.boxAt(a, 0, b, c, 0.14, d, PAL.slate, { bev: 0.05 });
  const A = yardBlocks(
    dg,
    [['uc_b0', -39, 3]],
    [-46, -32, -8, 8],
    (x, z) => x > -45.5 && x < -34.5 && z > -3.5 && z < 7.5,
  );
  K.plate(dg, { id: 'uc_p1', pos: V(-39, 0, -3), needs: 'block', onChange: d => d && g1.unlock() });
  K.plate(dg, {
    id: 'uc_pC',
    pos: V(-35, 0, -3),
    needs: 'block',
    onChange: d => {
      if (d && !gC.open) {
        gC.unlock();
        wait(0.5).then(() => sfx('secret'));
      }
    },
  });
  bellPull(dg, r, {
    id: 'uc_reset_a',
    x: -33.4,
    z: 5.4,
    y: 0,
    yaw: -PI / 2,
    prompt: 'Reset the stone',
    onPull: () => A.reset(),
  });
  // ---- alcove with the barred chest
  r.floor(-44, 7.8, -34, 19, { style: 'dirt' });
  r.wall(-44, 9.6, -44, 19, { h: 10 })
    .wall(-34, 9.6, -34, 19, { h: 10 })
    .wall(-44, 19, -34, 19, { h: 10 })
    .wall(-44, 9.6, -34, 9.6, { h: 10, kit: false, inward: [0, 1], openings: [{ at: 5, w: 4.4, h: 5 }] });
  K.chest(dg, { id: 'uc_c_yard', pos: V(-39, 0, 16.4), yaw: PI, contents: [{ gear: 'heart_locket' }, { glints: 40 }] });
  r.candles(-41.6, 0, 16.6, 5, 0.6, { i: 1.2, r: 9, live: true }).candles(-36.3, 0, 17, 4, 0.5, { i: 0.7 });
  r.prop('d_coin_stack_large', -36.4, 0, 14.4, 0.6)
    .prop('d_trunk_large_B', -42.4, 0, 13.4, 1.4, 1, { solid: 1 })
    .prop('d_shelves', -37, 0, 18.7, PI);
  r.m.roots([-43.9, 6, 12], [1, 0], { n: 5, len: 4, floor: 0, spread: 1.4, r: 0.28, seed: 7 });
  // ---- second yard: two stones, two plates
  r.floor(-63.6, -15.7, -47.6, 18, { style: 'tile' });
  r.wall(-47.6, -14, -47.6, 18, { ...W, openings: [{ at: 14, w: 4.4, h: 5.4 }] })
    .wall(-63.6, -14, -63.6, 18, { ...W, openings: [{ at: 25, w: 5, h: 5 }] })
    .wall(-63.6, -14, -47.6, -14, { ...W, openings: [{ at: 8, w: 4.4, h: 5.6 }] })
    .wall(-63.6, 18, -47.6, 18, W);
  const g2 = savedGate(dg, r, 'uc_gate_yard2', { x: -55.6, z: -14.8, y: 0, w: 4.4, h: 4.8 });
  const solid = new Set(),
    blk = [],
    plates = [];
  YARD.forEach((row, j) =>
    [...row].forEach((c, i) => {
      const x = cellX(i),
        z = cellZ(j);
      if (c === '#') {
        solid.add(i + ',' + j);
        r.m.boxAt(x, 0, z, 1.94, 0.4, 1.94, PAL.slateDk, { bev: 0.1 });
        r.m.boxAt(x, 0.4, z, 1.62, 1.5, 1.62, PAL.slate, { bev: 0.12 });
        r.m.boxAt(x, 1.9, z, 1.9, 0.35, 1.9, mulc(PAL.slate, 1.25), { bev: 0.1 });
        r.solid(x, 2.6, z, 1.96, 5.4, 1.96);
        r.big.geo(bellGeometry(28), mat4(x, 2.25, z, i, V(1.7, 1.9, 1.7)), bellColor(rng(i * 9 + j), { k: 1.15 }));
        r.big.boxAt(x, 4.1, z, 0.5, 0.3, 0.5, PAL.iron);
      }
      if (c === 'B') blk.push(['uc_b' + (blk.length + 1), x, z]);
      if (c === 'o') plates.push([x, z]);
    }),
  );
  const cell = (x, z) => {
    const i = Math.round((x + 62.6) / 2),
      j = Math.round((z + 13) / 2);
    return i >= 0 && i < 8 && j >= 1 && j < 9 && !solid.has(i + ',' + j);
  };
  const B = yardBlocks(dg, blk, [-64, -47.2, -15, 18.5], cell);
  const down = [false, false];
  plates.forEach(([x, z], k) => {
    K.plate(dg, {
      id: 'uc_p' + (k + 2),
      pos: V(x, 0, z),
      needs: 'block',
      onChange: d => {
        down[k] = d;
        if (down[0] && down[1]) g2.unlock();
      },
    });
  });
  bellPull(dg, r, {
    id: 'uc_reset_b',
    x: -48.6,
    z: 4.2,
    y: 0,
    yaw: -PI / 2,
    prompt: 'Reset the stones',
    onPull: () => B.reset(),
  });
  dg.yard = { A, B };
  // border strip that shows where stones may travel
  for (const [x0, z0, x1, z1] of [[-63.4, 4.1, -47.8, 4.1]]) groove(x0, z0, x1, z1);
  r.m.boxAt(-55.6, 0, -12.15, 15.6, 0.14, 0.3, PAL.slate, { bev: 0.05 });
  // ---- the cold furnace, still breathing embers
  const fx0 = -65.8,
    fz = 11;
  r.floor(-69, 8.4, -63.4, 13.6, { y: 0.0, style: 'dirt', solid: true });
  r.solid(-68.6, 3, fz, 1.4, 7, 6).solid(-66, 3, 8, 5, 7, 1.2).solid(-66, 3, 14, 5, 7, 1.2);
  r.m.masonry([-67.8, 8.5], [-67.8, 13.5], 0, 6, {
    out: [1, 0],
    seed: 4,
    col: PAL.clayDk,
    col2: lin(0x3a2520),
    rowH: 0.6,
    blockW: 1,
    depth: 0.1,
  });
  r.m.masonry([-68, 8.5], [-63.6, 8.5], 0, 6, {
    out: [0, 1],
    seed: 5,
    col: PAL.clayDk,
    col2: lin(0x3a2520),
    rowH: 0.6,
    blockW: 1,
    depth: 0.1,
  });
  r.m.masonry([-68, 13.5], [-63.6, 13.5], 0, 6, {
    out: [0, -1],
    seed: 6,
    col: PAL.clayDk,
    col2: lin(0x3a2520),
    rowH: 0.6,
    blockW: 1,
    depth: 0.1,
  });
  const RR = rng(3);
  for (let k = 0; k < 26; k++)
    r.m.boxAt(
      fx0 + RR.range(-1.6, 1.4),
      RR() * 0.3,
      fz + RR.range(-1.9, 1.9),
      RR.range(0.4, 0.8),
      RR.range(0.3, 0.6),
      RR.range(0.4, 0.8),
      mulc(lin(0x3a2a28), RR.range(0.7, 1.2)),
      { yaw: RR() * 3, bev: 0.1, roll: RR() * 0.5 },
    );
  for (let k = 0; k < 9; k++)
    dg.flames.add(fx0 + RR.range(-1.4, 1), 0.45, fz + RR.range(-1.6, 1.6), RR.range(0.5, 1.2), [1, 0.42, 0.12]);
  dg.glows.add(fx0, 0.8, fz, 7, [1, 0.35, 0.08], 0.7);
  r.light(fx0 + 0.8, 1.4, fz, [1, 0.42, 0.12], 17, 3.4);
  r.light(-62, 1.2, fz, [1, 0.42, 0.12], 14, 1.6);
  dg.pool.add(-63, 2, fz, [1, 0.45, 0.15], 60, { dist: 19, flicker: 0.2 });
  r.solid(fx0, 0.4, fz, 4, 1, 4.6);
  r.big.geo(bellGeometry(32), mat4(-61.2, 5.2, 11, 0.3, V(3, 3.1, 3)), bellColor(rng(4), { k: 1.2 }));
  chain(r, V(-61.2, 8.4, 11), V(-61.2, 17, 11), 1);
  chain(r, V(-55, 6.5, 14.5), V(-50, 14, 17), 0.9, 0.6);
  // ---- casting flasks to climb
  flask(r, -52.2, 0, 14.6, 1.7, 2.4, 3);
  flask(r, -56.6, 0, 15.4, 1.8, 4.9, 4);
  flask(r, -61, 0, 15.8, 1.7, 7.7, 5);
  K.feather(dg, { id: 'uc_f_yard', pos: V(-61, 9.2, 15.8) });
  K.glintTrail(dg, { points: [V(-52.2, 3.4, 14.6), V(-56.6, 5.9, 15.4)], n: 4, arc: 1.4 });
  for (const [x, z, y, s, yaw] of [
    [-49.2, 9.6, 0, 1.9, 0.4],
    [-58.6, 7.4, 0, 1.6, 2],
  ]) {
    const h = new THREE.LatheGeometry(
      [
        [0.42, 0.2],
        [0.5, 0.02],
        [0.95, 0.02],
        [0.98, 0.5],
        [0.9, 1.5],
        [0.7, 1.9],
        [0.5, 1.9],
        [0.62, 1.5],
        [0.64, 1],
        [0.6, 0.5],
        [0.42, 0.2],
      ].map(q => new THREE.Vector2(...q)),
      18,
      0,
      PI,
    );
    r.m.geo(h, mat4(x, y + 0.1, z, yaw, s, 0, 0), (a, b) => mulc(PAL.clay, 0.7 + b * 0.25));
    r.solid(x, 1.6, z, s * 1.7, 3.2, s * 1.1, yaw);
  }
  dg.gear(r, -47.95, 8, 7.4, 2.6, 12, 0.5, -PI / 2, 0.13);
  dg.gear(r, -47.95, 10.6, 10.9, 1.8, 9, 0.5, -PI / 2, -0.18);
  dg.gear(r, -32.4, 8.6, -5, 2, 11, 0.45, -PI / 2, 0.1);
  r.sconce(-32.1, 3, -4.6, -PI / 2, { i: 1.8 })
    .sconce(-32.1, 3, 4.6, -PI / 2, { i: 1.8 })
    .sconce(-45.9, 3, -3.6, PI / 2, { i: 1.7 })
    .sconce(-45.9, 3, 3.6, PI / 2, { i: 1.7 })
    .sconce(-59, 3.2, -13.9, 0, { i: 1.7 })
    .sconce(-52.2, 3.2, -13.9, 0, { i: 1.7 })
    .sconce(-47.7, 3.2, -8, -PI / 2, { i: 1.4 })
    .sconce(-63.5, 3.2, -4, PI / 2, { i: 1.4 });
  r.crystals(-62.9, 0, -12.9, 5, 1.1, { tilt: [0.4, 1, 0.3], i: 1, r: 9 }).crystals(-33, 0, -6.6, 4, 0.8, {
    i: 0.8,
    r: 7,
  });
  r.tile('d_banner_shield_brown', -42.5, 4.4, 7.85, PI, 1.2)
    .tile('d_banner_shield_brown', -35.4, 4.4, 7.85, PI, 1.2)
    .tile('d_banner_patternA_blue', -55.6, 6.3, -13.8, 0, 1.3);
  r.m.roots([-47.7, 8, -11], [-1, 0], { n: 6, len: 3, floor: 0, spread: 1.5, r: 0.3, seed: 12 });
  r.prop('d_shelves', -44, 0, -7.8, 0)
    .prop('d_keg', -33.3, 0, -6.2, -PI / 2, 0.9, { solid: 1 })
    .prop('d_table_long_broken', -61.6, 0, 6.8, 0.5, 1, { solid: null });
  dg.shafts.push(
    { top: V(-53, 18, -6), bottom: V(-56, 0, -4), w0: 1.6, w1: 4, color: MOON, k: 0.2 },
    { top: V(-37, 17, 1), bottom: V(-39, 0, 0), w0: 1.2, w1: 3.4, color: MOON, k: 0.22 },
  );
  r.light(-39, 4, 0, MOON, 12, 0.7).light(-56, 4, -5, MOON, 14, 0.7);
  for (const [x, z, k] of [
    [-44.8, 5.6, 'barrel'],
    [-44.6, 4.2, 'pot'],
    [-50, 16.8, 'crate'],
    [-49, 15.4, 'pot'],
    [-62.6, 5.4, 'pot'],
    [-42.8, 17.8, 'pot'],
    [-48.6, 6.4, 'pot'],
  ])
    K.breakable(dg, { pos: V(x, 0, z), kind: k });
  K.enemy(dg, { id: 'uc_e_yard', pos: V(-54, 0, 9.4), encounter: 'crypt_guard', actor: 'skel_minion', roam: 3 });
}
// ---------------------------------------------------------------- mural and glyphs (drawn here, no image files)
const GOLD = '#f3c25c';
function glyph(x, k, s, col) {
  x.save();
  x.strokeStyle = x.fillStyle = col;
  x.lineWidth = s * 0.11;
  x.lineCap = x.lineJoin = 'round';
  if (k === 'sun') {
    x.beginPath();
    x.arc(0, 0, s * 0.42, 0, 7);
    x.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4;
      x.beginPath();
      x.moveTo(Math.cos(a) * s * 0.6, Math.sin(a) * s * 0.6);
      x.lineTo(Math.cos(a) * s * 0.92, Math.sin(a) * s * 0.92);
      x.stroke();
    }
  }
  if (k === 'wave') {
    for (let j = -1; j < 2; j++) {
      x.beginPath();
      for (let i = 0; i <= 24; i++) {
        const u = -s * 0.85 + (i / 24) * s * 1.7;
        const v = j * s * 0.48 + Math.sin((i / 24) * PI * 4) * s * 0.16;
        i ? x.lineTo(u, v) : x.moveTo(u, v);
      }
      x.stroke();
    }
  }
  if (k === 'moon') {
    x.beginPath();
    x.arc(0, 0, s * 0.8, 0.6, 5.1);
    x.arc(s * 0.3, -s * 0.16, s * 0.62, 4.75, 0.85, true);
    x.closePath();
    x.fill();
  }
  if (k === 'star') {
    x.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4 - PI / 2,
        q = i % 2 ? s * 0.28 : s * 0.95;
      x.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    x.closePath();
    x.fill();
  }
  x.restore();
}
export const ORDER = ['sun', 'wave', 'moon', 'star'];
function canvasTex(w, h, f) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function mural() {
  return canvasTex(1536, 640, (x, w, h) => {
    const R = rng(21),
      g = x.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#a8643a');
    g.addColorStop(0.3, '#8a4a52');
    g.addColorStop(0.62, '#2d4a72');
    g.addColorStop(1, '#15233f');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      x.fillStyle = `rgba(${R() < 0.5 ? '255,220,170' : '10,20,40'},${R() * 0.07})`;
      const s = R() * 60 + 8;
      x.beginPath();
      x.ellipse(R() * w, R() * h, s, s * 0.5, R() * 3, 0, 7);
      x.fill();
    }
    // layered hills
    [
      ['#6b3f3a', 420, 30, 0.008],
      ['#3f3a50', 470, 26, 0.011],
      ['#1d2c44', 525, 20, 0.016],
    ].forEach(([c, y, a, f], k) => {
      x.fillStyle = c;
      x.beginPath();
      x.moveTo(0, h);
      for (let i = 0; i <= w; i += 16)
        x.lineTo(i, y + Math.sin(i * f + k * 2) * a + Math.sin(i * f * 2.7 + k) * a * 0.4);
      x.lineTo(w, h);
      x.fill();
    });
    const P = [
      [205, 250],
      [560, 330],
      [930, 215],
      [1310, 285],
    ];
    x.strokeStyle = GOLD;
    x.lineWidth = 9;
    x.setLineDash([2, 22]);
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(40, 540);
    x.bezierCurveTo(60, 380, 90, 260, ...P[0]);
    x.bezierCurveTo(330, 230, 420, 380, ...P[1]);
    x.bezierCurveTo(700, 290, 790, 180, ...P[2]);
    x.bezierCurveTo(1070, 250, 1180, 340, ...P[3]);
    x.stroke();
    x.setLineDash([]);
    P.forEach(([a, b], i) => {
      x.save();
      x.translate(a, b);
      x.fillStyle = '#122138';
      x.beginPath();
      x.arc(0, 0, 100, 0, 7);
      x.fill();
      x.lineWidth = 10;
      x.strokeStyle = GOLD;
      x.stroke();
      x.lineWidth = 3;
      x.beginPath();
      x.arc(0, 0, 84, 0, 7);
      x.stroke();
      glyph(x, ORDER[i], 60, '#ffe7a6');
      x.translate(0, 152);
      for (let n = 0; n <= i; n++) {
        const u = (n - i / 2) * 40;
        x.fillStyle = GOLD;
        x.beginPath();
        x.moveTo(u - 15, 16);
        x.quadraticCurveTo(u - 9, 8, u - 9, -6);
        x.quadraticCurveTo(u, -24, u + 9, -6);
        x.quadraticCurveTo(u + 9, 8, u + 15, 16);
        x.closePath();
        x.fill();
        x.beginPath();
        x.arc(u, 20, 4.5, 0, 7);
        x.fill();
      }
      x.restore();
    });
    // the lamplighter at the start of the path
    x.save();
    x.translate(70, 520);
    x.fillStyle = '#1a1420';
    x.beginPath();
    x.moveTo(-26, 56);
    x.quadraticCurveTo(-20, -18, 0, -26);
    x.quadraticCurveTo(22, -18, 28, 56);
    x.fill();
    x.beginPath();
    x.arc(2, -40, 19, 0, 7);
    x.fill();
    x.lineWidth = 7;
    x.strokeStyle = '#1a1420';
    x.beginPath();
    x.moveTo(8, -4);
    x.lineTo(50, -40);
    x.lineTo(50, -96);
    x.stroke();
    const f = x.createRadialGradient(50, -108, 2, 50, -108, 46);
    f.addColorStop(0, '#fff3c0');
    f.addColorStop(0.3, 'rgba(255,170,60,.8)');
    f.addColorStop(1, 'rgba(255,120,30,0)');
    x.fillStyle = f;
    x.beginPath();
    x.arc(50, -108, 46, 0, 7);
    x.fill();
    x.restore();
    // age: cracks, flaked plaster, border
    x.strokeStyle = 'rgba(8,14,22,.55)';
    for (let i = 0; i < 16; i++) {
      let a = R() * w,
        b = R() * h,
        d = R() * 7;
      x.lineWidth = 1 + R() * 2.5;
      x.beginPath();
      x.moveTo(a, b);
      for (let k = 0; k < 8; k++) {
        d += R.range(-0.7, 0.7);
        a += Math.cos(d) * 30;
        b += Math.sin(d) * 30;
        x.lineTo(a, b);
      }
      x.stroke();
    }
    x.strokeStyle = '#7b4e22';
    x.lineWidth = 26;
    x.strokeRect(13, 13, w - 26, h - 26);
    x.strokeStyle = GOLD;
    x.lineWidth = 5;
    x.strokeRect(30, 30, w - 60, h - 60);
  });
}
function chapel(dg) {
  const r = new Room(dg, 'chapel', {
    boxes: [
      { x0: -66, x1: -45, y0: -1, y1: 18, z0: -44, z1: -24.2 },
      { x0: -61, x1: -50.2, y0: -1, y1: 14, z0: -24.2, z1: -15.6 },
      { x0: -50.2, x1: -37, y0: -1, y1: 10, z0: -21, z1: -17 },
      { x0: -41, x1: -37, y0: -1, y1: 10, z0: -21, z1: -8 },
      { x0: -71.5, x1: -66, y0: -1, y1: 9, z0: -36.4, z1: -31.6 },
    ],
    y: 0,
    amb: [
      [0.12, 0.13, 0.22],
      [0.05, 0.06, 0.12],
    ],
    fade: [7, 14],
    links: ['yard'],
    see: [['yard', p => p.z > -34]],
  });
  const H = 14;
  // ---- vestibule: one cold lamp, one shut gate
  r.floor(-61, -24.2, -50.2, -15.6, { style: 'cool' });
  r.wall(-61, -22.6, -61, -15.6, { h: 11 })
    .wall(-50.2, -22.6, -50.2, -15.6, { h: 11, openings: [{ at: 3.6, w: 3.6, h: 4.8 }] })
    .wall(-61, -15.6, -50.2, -15.6, { h: 11, openings: [{ at: 5.4, w: 4.4, h: 5.6 }] })
    .wall(-61, -22.6, -50.2, -22.6, { h: 11, inward: [0, 1], openings: [{ at: 5.4, w: 4.4, h: 5.4 }] });
  const g0 = savedGate(dg, r, 'uc_gate_chapel', { x: -55.6, y: 0, z: -23.4, w: 4.4, h: 4.6 });
  K.torch(dg, { id: 'uc_t0', pos: V(-59.4, 0, -20.6), onLight: () => g0.unlock() });
  r.sconce(-52.4, 3, -22.5, 0, { i: 1.6 });
  K.sign(dg, {
    pos: V(-52.6, 0, -17),
    yaw: -PI / 2 - 0.5,
    text: ['HERE THE FIRST WARDEN MADE HIS ROUND.', 'Every night he lit four lamps. He lit them as the sky goes out.'],
  });
  // ---- way back to the first yard
  r.floor(-50.4, -21, -37, -17, { style: 'cool' }).floor(-41, -17, -37, -7.8, { style: 'cool' });
  r.wall(-48.6, -21, -37, -21, { h: 7, inward: [0, 1] })
    .wall(-48.6, -17, -41, -17, { h: 7, inward: [0, -1] })
    .wall(-37, -21, -37, -9.6, { h: 7, inward: [-1, 0] })
    .wall(-41, -17, -41, -9.6, { h: 7, inward: [1, 0] });
  const gS = savedGate(dg, r, 'uc_short_west', { x: -39, z: -8.8, y: 0, w: 3.6, h: 4.2 });
  bellPull(dg, r, {
    id: 'uc_short_west_pull',
    x: -37.5,
    z: -11.8,
    y: 0,
    yaw: -PI / 2,
    once: true,
    height: 3.6,
    prompt: 'Open the way back',
    onPull: () => gS.unlock(),
  });
  r.sconce(-39, 2.8, -20.9, 0, { i: 1.5, r: 11 });
  r.crystals(-37.8, 0, -16, 4, 0.7, { i: 0.8, r: 7 });
  K.glintTrail(dg, { points: [V(-48, 0.9, -19), V(-40, 0.9, -19), V(-39, 0.9, -12)], n: 6 });
  K.breakable(dg, { pos: V(-38, 0, -19.9), kind: 'pot' });
  // ---- the chapel
  r.floor(-66, -44, -45, -31.8, { style: 'cool', size: 1.9 })
    .floor(-66, -28.2, -45, -24, { style: 'cool', size: 1.9 })
    .floor(-66, -31.8, -45, -28.2, { y: -0.9, style: 'cool' });
  r.m.masonry([-66, -31.8], [-45, -31.8], -0.9, 0, { out: [0, 1], seed: 3, rowH: 0.5, depth: 0.02 });
  r.m.masonry([-66, -28.2], [-45, -28.2], -0.9, 0, { out: [0, -1], seed: 4, rowH: 0.5, depth: 0.02 });
  const w = createWater(new THREE.PlaneGeometry(21, 3.6, 20, 4).rotateX(-PI / 2), {
    level: -0.35,
    color: 0x3fb4c4,
    deep: 0x0c4a5c,
  });
  w.position.set(-55.5, -0.35, -30);
  r.group.add(w);
  dg.onUpdate(dt => w.update?.(dt));
  for (const x of [-60.5, -50.5]) {
    r.m.boxAt(x, -0.5, -30, 3, 0.62, 4.3, PAL.slateWarm, { bev: 0.12 });
    r.solid(x, -0.2, -30, 3, 0.64, 4.3);
    for (const s of [-1, 1]) r.m.boxAt(x + s * 1.35, 0.1, -30, 0.3, 0.25, 4.4, PAL.slate, { bev: 0.08 });
  }
  r.wall(-66, -44, -45, -44, { h: H, tiers: 1 })
    .wall(-45, -44, -45, -24.2, { h: H })
    .wall(-66, -44, -66, -24.2, { h: H, openings: [{ at: 10, w: 4.4, h: 5 }] })
    .wall(-66, -24.2, -45, -24.2, { h: H, openings: [{ at: 10.4, w: 4.4, h: 5.4 }] });
  for (const z of [-40.5, -34, -26])
    for (const s of [-1, 1])
      if (!(s < 0 && z === -34))
        r.rib(s < 0 ? -66 : -45, z, s < 0 ? -PI / 2 : PI / 2, 0, 0, 8.5, { reach: 6, col: PAL.slateDk });
  // mural
  const mt = new THREE.MeshStandardMaterial({ map: mural(), roughness: 0.9 }),
    mm = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 4.5), dg.vol.lit(mt, { key: 'mural' }));
  mm.position.set(-55.5, 5.05, -43.7);
  mm.receiveShadow = true;
  r.group.add(mm);
  r.m.boxAt(-55.5, 2.35, -43.75, 11.8, 0.5, 0.7, PAL.slateWarm, { bev: 0.12 });
  r.m.boxAt(-55.5, 7.3, -43.75, 11.8, 0.5, 0.7, PAL.slateWarm, { bev: 0.12 });
  for (const s of [-1, 1]) {
    r.m.boxAt(-55.5 + s * 5.75, 0, -43.6, 0.9, 8, 0.9, PAL.slateWarm, { bev: 0.14 });
    r.solid(-55.5 + s * 5.75, 4, -43.6, 0.9, 8, 0.9);
  }
  r.candles(-58.5, 2.85, -43.6, 4, 0.4, { i: 0.8 }).candles(-52.4, 2.85, -43.6, 4, 0.4, { i: 0.8 });
  r.light(-55.5, 5, -40.6, [1, 0.8, 0.55], 8, 1.5);
  // key alcove, barred until the round is walked
  r.floor(-71.5, -36.4, -65.8, -31.6, { style: 'flag' });
  r.wall(-71.5, -36.4, -71.5, -31.6, { h: 7 })
    .wall(-71.5, -36.4, -67.6, -36.4, { h: 7, inward: [0, 1] })
    .wall(-71.5, -31.6, -67.6, -31.6, { h: 7, inward: [0, -1] });
  const gK = savedGate(dg, r, 'uc_gate_key', { x: -66.8, z: -34, y: 0, w: 4.4, h: 4.4, yaw: PI / 2 });
  K.chest(dg, { id: 'uc_key_small', pos: V(-69.6, 0, -34), yaw: PI / 2, contents: [{ item: 'small_key' }] });
  r.candles(-70.6, 0, -35.6, 5, 0.5, { i: 1.3, r: 9 }).candles(-70.7, 0, -32.4, 4, 0.4, { i: 0.9 });
  r.tile('d_banner_shield_yellow', -71.4, 2.2, -34, PI / 2, 1);
  // four lamps
  const at = {
      sun: [-48, -26.4, PI * 0.8],
      wave: [-63, -41.2, 0.7],
      moon: [-63.2, -26.4, 2.3],
      star: [-47.8, -40.6, -0.8],
    },
    T = {},
    tint = {};
  let seq = [],
    busy = false;
  const done = () => opened('uc_gate_key');
  if (!done()) for (const k of ORDER) markOpen('uc_t_' + k, false);
  for (const k of ORDER) {
    const [x, z, yaw] = at[k],
      raised = k === 'star' ? 2.4 : 0;
    if (raised) {
      r.floor(-50.2, -44, -45, -38.4, { y: raised, style: 'cool', edge: 'ws', drop: 2.4 });
      r.m.boxAt(-51.4, 0, -41, 2.2, 1.2, 3, PAL.slateWarm, { bev: 0.15 });
      r.solid(-51.4, 0.6, -41, 2.2, 1.2, 3);
    }
    const bx = x - Math.sin(yaw) * 1.25,
      bz = z - Math.cos(yaw) * 1.25;
    r.m.boxAt(bx, raised, bz, 2.3, 3.1, 0.55, PAL.slate, { yaw, bev: 0.15 });
    r.m.boxAt(bx, raised + 3.1, bz, 2.6, 0.4, 0.8, mulc(PAL.slate, 1.2), { yaw, bev: 0.1 });
    r.solid(bx, raised + 1.6, bz, 2.3, 3.3, 0.6, yaw);
    const tex = canvasTex(256, 256, c => {
        c.translate(128, 128);
        glyph(c, k, 92, '#fff');
      }),
      m = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        color: new THREE.Color(0.35, 1.3, 1.4),
      });
    m.userData.noStylize = true;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), m);
    pl.position.set(bx + Math.sin(yaw) * 0.3, raised + 2.05, bz + Math.cos(yaw) * 0.3);
    pl.rotation.y = yaw;
    r.group.add(pl);
    tint[k] = on => m.color.setRGB(...(on ? [2.2, 1.3, 0.45] : [0.35, 1.3, 1.4]));
    r.light(x + Math.sin(yaw), raised + 1.8, z + Math.cos(yaw), CYAN, 6, 0.5);
    T[k] = K.torch(dg, {
      id: 'uc_t_' + k,
      pos: V(x, raised, z),
      lit: done(),
      onLight: (on, q) => {
        tint[k](true);
        if (q?.restored || done()) return;
        onLamp(k);
      },
    });
    if (done()) tint[k](true);
  }
  function onLamp(k) {
    seq.push(k);
    const n = seq.length;
    if (ORDER[n - 1] !== k) {
      const bad = [...seq];
      seq = [];
      busy = true;
      wait(0.7).then(() => {
        sfx('wrong');
        for (const q of bad) {
          fx('smoke', T[q].pos.clone().add(V(0, 1.6, 0)), {});
          T[q].douse();
          tint[q](false);
        }
        for (const q of ORDER)
          if (T[q].lit) {
            T[q].douse();
            tint[q](false);
          }
        busy = false;
      });
      return;
    }
    sfx('puzzle_step', T[k].pos, { pitch: 1 + n * 0.12 });
    fx('bellwave', T[k].pos.clone().add(V(0, 0.2, 0)), { color: 0xffc060, scale: 1.4 });
    if (n === 4)
      wait(0.6).then(() => {
        sfx('puzzle_solved');
        gK.unlock();
      });
  }
  void busy;
  dg.lamps = { T, order: ORDER };
  r.sconce(-59.8, 3.2, -24.4, PI, { i: 1.4 }).sconce(-51.2, 3.2, -24.4, PI, { i: 1.4 });
  r.crystals(-65.2, -0.9, -29.4, 6, 1.2, { tilt: [0.7, 1, 0], i: 1.2, r: 10 }).crystals(-45.7, -0.9, -30.8, 5, 1, {
    tilt: [-0.7, 1, 0],
    i: 1,
    r: 9,
  });
  dg.shafts.push({ top: V(-52, 18, -38), bottom: V(-55.5, 0, -36), w0: 2, w1: 5, color: [0.6, 0.75, 1], k: 0.22 });
  r.light(-55.5, 4, -36, MOON, 13, 0.8);
  r.m.roots([-45.1, 8, -34], [-1, 0], { n: 6, len: 4, floor: 0, spread: 1.7, r: 0.34, seed: 21 });
  for (const [x, z, yaw] of [
    [-58.4, -37.4, 0],
    [-52.8, -37.4, 0],
    [-58.4, -34.6, 0],
    [-52.8, -34.6, 0],
  ])
    r.prop('h_bench', x, 0, z, yaw, 1.3, { solid: 1 });
  r.prop('h_shrine_candles', -55.5, 0, -41.6, 0, 1.3, { solid: 1 });
  for (const [x, z] of [
    [-65, -38.4],
    [-46, -36.6],
    [-46.2, -25.2],
  ])
    K.breakable(dg, { pos: V(x, 0, z), kind: 'pot' });
  K.breakable(dg, { pos: V(-60, 0, -16.8), kind: 'barrel' });
}
