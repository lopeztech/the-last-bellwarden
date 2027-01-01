// Hearthmere: terraces, plaza and bell tower, houses, market, mills, stream, gate.
import { LOOKS } from '../../data/looks.js';
import * as THREE from 'three';
import { G, rng } from '../../core/ctx.js';
import { flag } from '../../data/state.js';
import * as K from '../kinds.js';
import { beat, knock } from '../../data/story.js';
import { DOORS } from '../../data/doors.js';
import { createWater, createWaterfall } from '../../gfx/water.js';
import { Island } from './island.js';
import { HeightField } from './field.js';
import { fbm, noise2, curve, polyDist, M4, paint, paintDS, glow, mesh, at, tint, merge } from './util.js';
import * as S from './shapes.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  PI = Math.PI;
export const TOWER = V(0, 6, -7),
  PLAZA = { x: 0, z: -4, r: 13.2, y: 6 };
const GATE = { x: 31.5, z: 6 };

export function villageIsland() {
  const H = new HeightField(
    (x, z) => 1.7 + fbm(x * 0.06, z * 0.06, 11) * 0.7 - Math.max(0, Math.hypot(x, z) - 31) * 0.12,
  );
  H.way(
    [
      [-20, -22, 11.6],
      [-10, -27, 12.6],
      [2, -27.5, 12.6],
      [12, -26, 12],
    ],
    7.6,
    2.4,
  ); // upper terrace
  H.way(
    [
      [-27, -15, 4.2],
      [-27.5, -4, 4],
      [-27, 7, 4],
    ],
    7,
    2.2,
  ); // west terrace
  H.way(
    [
      [22, -13, 4.4],
      [27, -9, 4.2],
    ],
    5.6,
    2.4,
  ); // mill terrace
  H.pad(PLAZA.x, PLAZA.z, PLAZA.r, 6, 1.7);
  const paths = {
    south: [
      [0, 8.4, 6],
      [0, 19, 1.65],
    ],
    ring: curve([
      [0, 19, 1.65],
      [-1, 25, 1.7],
      [1, 29.5, 1.7],
    ]),
    east: curve([
      [0, 20.5, 1.65],
      [9, 21.5, 1.7],
      [18, 17.5, 1.8],
      [24, 10, 2],
      [30, 6, 2.1],
      [38, 6, 2.1],
    ]),
    ramp: curve([
      [11.5, -1.5, 6],
      [17, 0, 4.6],
      [22, 3.2, 2.9],
      [26.5, 5.6, 2.1],
    ]),
    west: curve([
      [-11.5, -4, 6],
      [-17, -3.4, 5.2],
      [-23, -1.5, 4.05],
    ]),
    south_w: curve([
      [-1, 20.8, 1.65],
      [-6, 22.5, 1.7],
      [-12, 22.9, 1.8],
      [-16.8, 20.4, 2.0],
      [-18.6, 15.6, 2.5],
      [-21.4, 11, 3.4],
      [-24, 7.4, 4],
      [-24.5, 0, 4],
      [-23, -9, 4.1],
    ]),
    up: curve([
      [-9.4, -12.4, 6],
      [-14.2, -14.6, 7.8],
      [-19.6, -17.2, 10.4],
      [-18, -21.6, 11.7],
      [-10, -25, 12.6],
      [0, -25.6, 12.6],
      [8, -25.4, 12.4],
    ]),
    mill: curve([
      [11.6, -9.5, 6],
      [15.5, -11, 5.3],
      [19.5, -12.5, 4.4],
    ]),
  };
  for (const [k, w, b] of [
    ['ring', 2.2, 2.5],
    ['east', 2.4, 3],
    ['south_w', 1.9, 3],
    ['south', 3.7, 1.3],
    ['ramp', 2.3, 2.6],
    ['west', 2.2, 2.4],
    ['up', 1.8, 1.8],
    ['mill', 1.7, 2],
  ])
    H.way(paths[k], w, b);
  H.pad(-10.8, 27.4, 3.8, 1.9, 2)
    .pad(-12.6, 15.4, 5, 1.9, 1.6)
    .pad(13.4, 13.4, 4.8, 1.8, 1.6)
    .pad(-23.4, 20.6, 3.6, 2.3, 2)
    .pad(19, 25.4, 3.6, 1.7, 2)
    .pad(GATE.x, GATE.z, 5, 2.1, 3);
  const stream = curve([
      [9, -30.5, 12.1],
      [13.2, -27.2, 12.05],
      [16.2, -22.6, 11.9],
      [18, -19.6, 11.6],
    ]),
    lower = curve([
      [18.6, -17.9, 4.2],
      [22.6, -17.8, 4.0],
      [27, -19.6, 3.8],
      [31.2, -22, 3.6],
      [35, -24.4, 3.4],
    ]);
  H.cut(stream, 0.8, 0.95, 1.1)
    .cut(
      [
        [19.2, -17.6, 4.1],
        [20.4, -17.6, 4.1],
      ],
      2.2,
      1.3,
      1.2,
    )
    .cut(lower, 0.9, 1.0, 1.3);
  const R = a => {
    const g = Math.abs(Math.atan2(Math.sin(a - 0.17), Math.cos(a - 0.17)));
    return (
      35.6 +
      noise2(Math.cos(a) * 1.7 + 3, Math.sin(a) * 1.7, 4) * 2.6 +
      noise2(Math.cos(a) * 6, Math.sin(a) * 6 + 2, 9) * 0.9 +
      Math.max(0, 1 - g / 0.28) * 2.2
    );
  };
  const isl = new Island({
    id: 'village',
    cx: 0,
    cz: 0,
    R,
    height: H.at,
    segs: 200,
    rings: 58,
    depth: 27,
    seed: 4,
    paths: [
      { pts: paths.ring, w: 1.7 },
      { pts: paths.east, w: 1.9 },
      { pts: paths.south_w, w: 1.4 },
      { pts: paths.ramp, w: 1.8 },
      { pts: paths.west, w: 1.7 },
      { pts: paths.up, w: 1.35 },
      { pts: paths.mill, w: 1.3 },
      { pts: paths.south, w: 4.4 },
    ],
    paved: [
      { x: 0, z: -4, r: 13.6, k: 1 },
      { x: 13.4, z: 16.6, r: 5, k: 0.9 },
      { x: -9, z: 18.6, r: 3.4, k: 0.8 },
      { x: GATE.x, z: GATE.z, r: 4, k: 0.9 },
    ],
    sand: (x, z) =>
      Math.max(
        1 - Math.max(0, polyDist(stream, x, z).d - 1.3) / 1.1,
        1 - Math.max(0, polyDist(lower, x, z).d - 1.6) / 1.2,
      ),
  });
  // what the guide lights follow; the plaza is open ground, so its exits are joined round the tower
  const plaza = [
    [-9.4, -12.4, 6],
    [-11.5, -4, 6],
    [-7, 4.5, 6],
    [0, 8.4, 6],
    [7, 4.5, 6],
    [11.5, -1.5, 6],
    [11.6, -9.5, 6],
  ];
  Object.assign(isl, { stream, lower, pathsBy: paths, ways: [...Object.values(paths), plaza], H });
  return isl;
}

export function buildVillage(zone, isl, B) {
  const y = (x, z) => isl.y(x, z) ?? 0,
    P = (x, z, dy = 0) => V(x, y(x, z) + dy, z),
    R = rng(77),
    geo = (g, x = 0, yy = 0, z = 0, yaw = 0, o) => B.geo(g, M4(x, yy, z, yaw), paint(), o);
  const keep = zone.keepOut;
  const keepR = (x, z, r) => keep.push([x, z, r]);
  // ---- the bell tower
  const T = S.bellTower(),
    tw = TOWER;
  geo(T.stone, tw.x, tw.y, tw.z, 0, { collide: false });
  B.geo(T.glass, M4(tw.x, tw.y, tw.z), glow(0xffc766, 1.4), { collide: false, shadow: false });
  keepR(tw.x, tw.z, 7.6);
  const ph = zone.physics;
  ph.addCylinder(V(tw.x, tw.y - 0.3, tw.z), 7.15, 1.5, 8);
  ph.addCylinder(V(tw.x, tw.y + 0.2, tw.z), 6.3, 1.4, 8);
  ph.addCylinder(V(tw.x, tw.y + 0.6, tw.z), 5.4, 1.5, 8);
  ph.addCylinder(V(tw.x, tw.y + 3, tw.z), 4.75, 3.6, 8);
  ph.addCylinder(V(tw.x, tw.y + 9.4, tw.z), 3.9, 12, 8);
  const fy = tw.y + T.floorY;
  zone.belfryY = fy;
  ph.addBox(V(tw.x, fy - 0.85, tw.z), V(9.8, 1.8, 9.8));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) ph.addBox(V(tw.x + sx * 3.55, fy + 4.6, tw.z + sz * 3.55), V(1.2, 9.4, 1.2));
  ph.addBox(V(tw.x, fy + 11.8, tw.z), V(10.6, 5, 10.6));
  for (const [x, z, w, d] of [
    [0, 4, 5.8, 0.5],
    [4, 0, 0.5, 5.8],
    [-4, 0, 0.5, 5.8],
  ])
    ph.addBox(V(tw.x + x, fy + 0.5, tw.z + z), V(w, 1.1, d));
  const bell = S.greatBell(5.5),
    bp = T.bellPos.clone().add(tw),
    bg = new THREE.Group();
  bg.position.copy(bp);
  bg.add(mesh(bell.bell));
  const crackMat = new THREE.MeshStandardMaterial({ color: 0x103a44, emissive: 0x5fe3e0, emissiveIntensity: 2.2 });
  const crack = mesh(bell.crack, crackMat, false);
  bg.add(crack);
  zone.root.add(bg);
  zone.bell = { group: bg, crack, crackMat, pos: bp, swing: 0, call: 0 };
  zone.onUpdate(() => {
    const t = G.time.now,
      b = zone.bell;
    b.swing *= 1 - Math.min(1, G.time.dt * 0.25);
    bg.rotation.x = Math.sin(t * 0.5) * 0.012 + Math.sin(t * 2.6) * b.swing;
    crackMat.emissiveIntensity = flag('shard_deep') ? 3.2 + Math.sin(t * 2) * 0.8 : 1.3 + Math.sin(t * 0.9) * 0.5;
  });
  for (let s = 0; s < 3; s++) {
    const a = [PI / 2, 0, PI][s];
    for (const o of s === 0 ? [-1.75, 1.75] : [0])
      B.prop(
        'd_banner_shield_blue',
        tw.x + Math.cos(a) * 3.2 + (s === 0 ? o : 0),
        tw.y + 4.9,
        tw.z + Math.sin(a) * 3.05,
        { yaw: PI / 2 - a, scale: 1.15, col: 'none', sy: 1.25 },
      );
  }
  for (const [x, z, id, sc] of [
    [-7.2, -13.6, 'm_building_tower_A_blue', 4.3],
    [7.4, -13.4, 'm_building_tower_base_blue', 5.2],
  ]) {
    B.prop(id, x, y(x, z) - 0.3, z, { yaw: x < 0 ? 0.35 : -0.3, scale: sc });
    keepR(x, z, 3);
  }
  // ---- plaza paving, kerb wall and pennants
  geo(S.paving(7.2, 13.1, 3), PLAZA.x, 6.0, PLAZA.z, 0, { collide: false, shadow: false });
  const gaps = [
    [PI / 2, 0.33],
    [0.17, 0.24],
    [PI, 0.22],
    [-2.44, 0.2],
    [-0.44, 0.2],
  ];
  {
    const gs = [],
      posts = [];
    const n = 46;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2;
      if (gaps.some(([g, w]) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < w)) continue;
      const x = PLAZA.x + Math.cos(a) * 13.5,
        z = PLAZA.z + Math.sin(a) * 13.5;
      const post = i % 6 === 0;
      gs.push(
        S.stoneBlock(
          post ? 0.95 : 0.62,
          post ? 1.9 : 1.15,
          post ? 0.95 : 1.82,
          x,
          6 + (post ? 0.65 : 0.3),
          z,
          -a,
          S.C.stone,
          S.C.stoneHi,
          i,
          0.1,
        ),
      );
      gs.push(
        S.stoneBlock(
          post ? 1.2 : 0.82,
          0.22,
          post ? 1.2 : 1.9,
          x,
          6 + (post ? 1.65 : 0.92),
          z,
          -a,
          S.C.warm,
          S.C.cream,
          i + 50,
          0.07,
        ),
      );
      if (post) posts.push([a, x, z]);
    }
    geo(merge(gs));
  }
  const pole = (x, z, h, lantern) => {
    const yy = y(x, z);
    geo(S.timber(0.24, h, 0.24, 0, h / 2, 0), x, yy, z);
    geo(tint(new THREE.SphereGeometry(0.22, 7, 5), S.C.brass, S.C.brassHi), x, yy + h + 0.1, z, 0, { collide: false });
    return V(x, yy + h - 0.15, z);
  };
  {
    const ps = [0.52, 1.12, 2.02, 2.62, 3.5, -0.02 - 0.3].map(a =>
      pole(PLAZA.x + Math.cos(a) * 12.6, PLAZA.z + Math.sin(a) * 12.6, 5.6),
    );
    const anch = a => V(tw.x + Math.cos(a) * 3.7, tw.y + 8.2, tw.z + Math.sin(a) * 3.7);
    const g = [
      [ps[0], anch(0.5)],
      [ps[1], anch(1.05)],
      [ps[2], anch(2.09)],
      [ps[3], anch(2.64)],
      [ps[0], ps[1]],
      [ps[2], ps[3]],
      [ps[4], anch(3.4)],
      [ps[5], anch(-0.2)],
    ].map(([a, b], i) => S.bunting(a, b, 1.3, i));
    B.geo(merge(g), M4(0, 0, 0), paintDS(), { collide: false });
  }
  // ---- grand stair (walked on a hidden ramp that is the terrain itself)
  {
    const s = S.steps(6.6, 10.4, 4.35, 8);
    geo(s, 0, 1.62, 19.0, PI, { collide: false });
    ph.addBox(V(-3.65, 4.2, 13.8), V(0.7, 1.6, 11.6), 0, Math.atan2(4.35, 10.4));
    ph.addBox(V(3.65, 4.2, 13.8), V(0.7, 1.6, 11.6), 0, Math.atan2(4.35, 10.4));
    ph.addBox(V(0, 3.72, 13.8), V(6.6, 0.3, 11.2), 0, Math.atan2(4.35, 10.4));
  }
  // ---- houses
  zone.doors = [['tower', V(TOWER.x, 7.4, TOWER.z + 5.2)]];
  const house = (id, x, z, yaw, s = 7, door = null, dy = -0.08) => {
    B.prop('m_building_' + id, x, y(x, z) + dy, z, { yaw, scale: s });
    const sz = G.assets.size('m_building_' + id);
    keepR(x, z, Math.max(sz[0], sz[2]) * s * 0.52);
    const out = (sz[2] * s) / 2 + 0.3; // the front step
    if (door) zone.doors.push([door, V(x + Math.sin(yaw) * out, y(x, z) + 0.3, z + Math.cos(yaw) * out)]);
    return V(x, y(x, z), z);
  };
  zone.chimneys = [];
  const chim = (x, z, yaw, s, lx, ly, lz) =>
    zone.chimneys.push(
      V(lx * s, ly * s, lz * s)
        .applyAxisAngle(V(0, 1, 0), yaw)
        .add(V(x, y(x, z), z)),
    );
  house('home_A_blue', -10.8, 27.4, 0.95, 7.2, 'home');
  chim(-10.8, 27.4, 0.95, 7.2, -0.02, 0.95, -0.4);
  house('tavern_red', -12.6, 15.2, 0.35, 7.2, 'inn');
  house('market_red', 13.4, 13.2, -0.25, 6.2);
  house('home_B_blue', -23.4, 20.6, 0.9, 7, 'weaver');
  chim(-23.4, 20.6, 0.9, 7, 0.16, 1.3, -0.43);
  house('home_B_red', 19, 25.2, -2.5, 6.2, 'baker');
  chim(19, 25.2, -2.5, 6.2, 0.16, 1.3, -0.43);
  house('home_A_red', -29.3, 6, PI / 2, 7.2, 'fisher');
  chim(-29.3, 6, PI / 2, 7.2, -0.02, 0.95, -0.4);
  house('home_B_blue', -30, -4.6, PI / 2, 6.8, 'granny');
  chim(-30, -4.6, PI / 2, 6.8, 0.16, 1.3, -0.43);
  house('blacksmith_blue', -26.6, -14.6, 0.8, 6.6, 'smith');
  chim(-26.6, -14.6, 0.8, 6.6, 0.14, 1.0, -0.1);
  house('home_B_blue', 8.4, -29.6, 0.1, 6.6, 'miller');
  chim(8.4, -29.6, 0.1, 6.6, 0.16, 1.3, -0.43);
  // windmill (sails turn)
  {
    const x = -14.6,
      z = -28.6,
      s = 8.4,
      yaw = 0.55;
    B.prop('m_building_windmill_blue', x, y(x, z) - 0.1, z, { yaw, scale: s, skip: n => /fan/.test(n) });
    keepR(x, z, 4.6);
    const src = G.assets.props.get('m_building_windmill_blue');
    let fan;
    src.traverse(o => {
      if (/fan/.test(o.name) && !fan) fan = o;
    });
    const inv = src.matrixWorld.clone().invert(),
      L = inv.multiply(fan.matrixWorld),
      g = new THREE.Group();
    g.position.set(x, y(x, z) - 0.1, z);
    g.rotation.y = yaw;
    g.scale.setScalar(s);
    const piv = new THREE.Group();
    const f = fan.clone(true);
    const bb = new THREE.Box3();
    f.matrixAutoUpdate = false;
    f.matrix.copy(L);
    f.matrixWorldNeedsUpdate = true;
    const holder = new THREE.Group();
    holder.add(f);
    holder.updateMatrixWorld(true);
    bb.setFromObject(holder);
    const c = bb.getCenter(V(0, 0, 0));
    holder.position.copy(c).negate();
    piv.position.copy(c);
    piv.add(holder);
    g.add(piv);
    zone.root.add(g);
    zone.onUpdate(dt => {
      piv.rotation.z -= dt * 0.55;
    });
  }
  // watermill (wheel turns in the stream)
  {
    const x = 21.8,
      z = -13.6,
      s = 6.6,
      yaw = -PI / 2 - 0.1;
    B.prop('m_building_watermill_blue', x, y(x, z), z, { yaw, scale: s, sx: -1, skip: n => /wheel/.test(n) });
    keepR(x, z, 4.4);
    const src = G.assets.props.get('m_building_watermill_blue');
    let w;
    src.traverse(o => {
      if (/wheel/.test(o.name) && !w) w = o;
    });
    const L = src.matrixWorld.clone().invert().multiply(w.matrixWorld),
      g = new THREE.Group();
    g.position.set(x, y(x, z), z);
    g.rotation.y = yaw;
    g.scale.set(-s, s, s);
    const f = w.clone(true);
    f.matrixAutoUpdate = false;
    f.matrix.copy(L);
    const h = new THREE.Group();
    h.add(f);
    h.updateMatrixWorld(true);
    const c = new THREE.Box3().setFromObject(h).getCenter(V(0, 0, 0));
    h.position.copy(c).negate();
    const piv = new THREE.Group();
    piv.position.copy(c);
    piv.add(h);
    g.add(piv);
    zone.root.add(g);
    zone.wheelAxis = new THREE.Box3().setFromObject(h).getSize(V(0, 0, 0));
    const ax = zone.wheelAxis.x < zone.wheelAxis.z ? 'x' : 'z';
    zone.onUpdate(dt => {
      piv.rotation[ax] += dt * 0.8;
    });
  }
  return finishVillage(zone, isl, B, { y, P, R, geo, keepR, pole, house });
}

function finishVillage(zone, isl, B, { y, P, R, geo, keepR, pole }) {
  const ph = zone.physics;
  // ---- water
  const ribbon = (zone.ribbon = (pts, w, dy, on) => {
    if (on) pts = pts.filter(p => on.edge(p[0], p[1]) < 1.004);
    const pos = [],
      uv = [],
      idx = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        dx = b[0] - a[0],
        dz = b[1] - a[1],
        l = Math.hypot(dx, dz) || 1;
      for (const s of [-1, 1]) {
        pos.push(p[0] - (dz / l) * w * s, p[2] + dy, p[1] + (dx / l) * w * s);
        uv.push(s * 0.5 + 0.5, i / 3);
      }
      if (i) {
        const k = i * 2;
        idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
  zone.addWater(createWater(ribbon(isl.stream, 1.5, -0.5, isl), { flow: { x: 0.4, z: 1 } }));
  zone.addWater(createWater(ribbon(isl.lower, 1.7, -0.5, isl), { flow: { x: 1, z: -0.2 } }));
  {
    const pool = new THREE.CircleGeometry(3, 20);
    pool.rotateX(-PI / 2);
    pool.translate(19.6, 3.72, -17.5);
    zone.addWater(createWater(pool, {}));
  }
  {
    zone.addWater(createWaterfall({ top: V(18.25, 11.3, -19.0), width: 2.5, height: 7.5, yaw: Math.atan2(0.55, 1.3) }));
    const e = isl.lower.at(-1),
      d = V(e[0], 0, e[1]).normalize();
    const rr = isl.polar(e[0], e[1]).R;
    zone.addWater(
      createWaterfall({
        top: V(d.x * (rr + 0.7), 3.05, d.z * (rr + 0.7)),
        width: 3.6,
        height: 27,
        yaw: Math.atan2(d.x, d.z),
      }),
    );
  }
  // little plank bridge over the lower stream and one on the upper terrace
  const p0 = (id, x, z, yaw) => {
    B.prop(id, x, y(x, z), z, { yaw, col: 'box' });
    keepR(x, z, 1.3);
  };
  for (const [a, h, s2] of [
    [-2.2, 11, 1.7],
    [-1.1, 10, 1.5],
    [2.5, 6.6, 1.3],
    [0.62, 6.3, 1.2],
  ])
    zone.vine(TOWER.x + Math.cos(a) * 3.95, TOWER.y + h, TOWER.z + Math.sin(a) * 3.95, PI / 2 - a, s2);
  // ---- gate and wall
  const gx = GATE.x,
    gz = GATE.z,
    gy = 2.05,
    ws = 6.2;
  B.prop('m_wall_straight_gate', gx, gy, gz, { yaw: PI / 2, scale: ws, skip: n => /door/.test(n) });
  for (const [z, sx] of [
    [gz + 6.2 + 4.2, 0.68],
    [gz - 6.2 - 6.2, 1],
  ])
    B.prop('m_wall_straight', gx, 1.4, z, { yaw: PI / 2, scale: ws, sx });
  for (const [x, z, s] of [
    [gx - 0.4, gz + 14.6, 4.6],
    [gx - 0.8, gz - 19.6, 4.6],
  ]) {
    B.prop('m_building_tower_B_blue', x, 1, z, { yaw: -PI / 2, scale: s });
    keepR(x, z, 3);
  }
  for (let z = gz - 18; z <= gz + 14; z += 3) keepR(gx, z, 2.9);
  buildGate(zone, gx, gy, gz, ws);
  for (const [z, id] of [
    [gz - 4.3, 'd_banner_shield_yellow'],
    [gz + 4.3, 'd_banner_shield_yellow'],
  ])
    B.prop(id, gx - 3.6 + 1.3, gy + 1.4, z, { yaw: -PI / 2, scale: 1.05, col: 'none' });
  for (let i = 0; i < 9; i++) {
    const z = gz - 15.5 + i * 3.6 + R.range(-0.6, 0.6);
    if (Math.abs(z - gz) < 3.8 || z > gz + 11) continue;
    zone.vine(gx - 2.02, 1.4 + 1.02 * ws * 0.98, z, -PI / 2, R.range(1, 1.7));
    zone.vine(gx + 1.95, 1.4 + ws * 0.9, z + 1.2, PI / 2, R.range(1, 1.8));
  }
  for (const z of [-7.6, 15.4])
    B.prop('d_banner_shield_blue', gx - 2.45, 2.2, z, { yaw: -PI / 2, scale: 1, col: 'none' });
  p0('d_box_stacked', gx - 3.6, gz - 12.6, 0.4);
  p0('d_barrel_small_stack', gx - 3.2, gz + 9.2, 1.4);
  p0('d_crates_stacked', gx - 3.4, gz + 11.6, 0.2);
  // ---- lantern posts lead the eye along every road
  zone.lanterns = [];
  const lamp = (x, z, yaw, s = 1) => {
    B.prop('h_post_lantern', x, y(x, z) - 0.05, z, { yaw, scale: s, col: 'none' });
    ph.addCylinder(V(x, y(x, z) + 1.5, z), 0.22 * s, 3.4, 6);
    zone.lanterns.push(V(x + Math.sin(yaw) * 0.95 * s, y(x, z) + 2.35 * s, z + Math.cos(yaw) * 0.95 * s));
  };
  for (const l of [
    [-4.7, 20.6, PI / 2 + 0.3],
    [4.8, 20.4, -PI / 2 - 0.3],
    [9, 18.2, 0.3],
    [17.4, 20.3, PI + 0.4],
    [22.3, 14.4, PI + 0.8],
    [26.6, 10, -2],
    [26, 2.4, -0.8],
    [16.4, 3.2, PI],
    [-5.1, 9.1, 2.2],
    [5.1, 9.1, -2.2],
    [-16, -6.2, 0],
    [-20.7, 13.6, 1.9],
    [-26.3, 1.2, PI / 2],
    [-12.4, -17.2, 0.6],
    [-6, -23.2, PI],
    [4, -23.4, PI],
    [14.6, -8.4, 0.4],
  ])
    lamp(...l);
  // ---- fences
  const fence = (pts, id = 'm_fence_stone_straight', s = 3.2, close) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i],
        [bx, bz] = pts[i + 1],
        L = Math.hypot(bx - ax, bz - az),
        n = Math.max(1, Math.round(L / (1.15 * s))),
        yaw = Math.atan2(bx - ax, bz - az),
        k = L / n / (1.15 * s);
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n,
          x = ax + (bx - ax) * t,
          z = az + (bz - az) * t,
          off = 1.0 * s;
        const y0 = y(ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n),
          y1 = y(ax + ((bx - ax) * (j + 1)) / n, az + ((bz - az) * (j + 1)) / n);
        const pitch = -Math.atan2(y1 - y0, L / n);
        B.prop(id, x + Math.cos(yaw) * off, (y0 + y1) / 2, z - Math.sin(yaw) * off, {
          yaw,
          scale: s,
          tilt: pitch,
          col: 'none',
          sz: k,
        });
        ph.addBox(V(x, (y0 + y1) / 2 + 0.4, z), V(0.45, 1.3, L / n), yaw, pitch);
      }
    }
  };
  const rim = (a0, a1, r, n) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / n,
        q = isl.R(a) - r;
      return [Math.cos(a) * q, Math.sin(a) * q];
    });
  fence(rim(1.02, 1.42, 1.5, 4));
  fence(rim(1.86, 2.35, 1.6, 5));
  fence(rim(2.62, 3.05, 1.5, 4));
  fence(rim(-2.35, -1.9, 1.6, 5));
  fence(rim(-1.55, -1.28, 1.6, 3));
  // ---- vignettes
  const p = (id, x, z, o = {}) => B.prop(id, x, y(x, z) + (o.dy ?? 0), z, { scale: 1, col: 'box', ...o });
  // Bram's yard: washing, a chair nobody put away, a target dummy for practice
  B.geo(S.laundry(V(0, 2.5, 0), V(4.6, 2.5, 0.3), 5), M4(-17.4, y(-15, 28.8) - 0.1, 28.3, 0.1), paintDS(), {
    collide: false,
  });
  p('m_target', -5.6, 30.4, { scale: 5.4, yaw: -2.5 });
  p('m_weaponrack', -7, 31.6, { scale: 5.4, yaw: -2.7 });
  p('m_bucket_arrows', -4.7, 31.6, { scale: 5 });
  p('d_stool', -6.1, 27.2, { yaw: 0.4 });
  p('d_barrel_small', -8.2, 23.6);
  p('d_box_small', -7.2, 23.3, { yaw: 0.4 });
  // market
  p('d_table_long_decorated_A', 9.4, 17.6, { yaw: 1.35, scale: 0.9 });
  p('m_crate_long_A', 17.8, 17.0, { scale: 5, yaw: -0.4 });
  p('m_crate_long_B', 18.9, 14.6, { scale: 5, yaw: 1.2 });
  p('m_crate_long_C', 7.6, 14.6, { scale: 5, yaw: 0.4 });
  p('m_wheelbarrow', 6.6, 17.2, { scale: 5.2, yaw: 2.2 });
  p('m_sack', 7.6, 12.6, { scale: 6 });
  p('m_sack', 8.1, 11.9, { scale: 6, yaw: 1 });
  p('d_barrel_small_stack', 19.6, 12.2, { yaw: -0.9 });
  p('d_crates_stacked', 20.6, 9.4, { yaw: 0.5 });
  p('m_pallet', 16.2, 19, { scale: 5, yaw: 0.2, col: 'none' });
  B.geo(marketAwning(0xd2433d), M4(17.2, y(17.2, 19.4) - 0.05, 19.2, 0.35), paintDS(), { collide: false });
  ph.addBox(V(17.2, y(17.2, 19.4) + 0.5, 19.2), V(2.6, 1.1, 1.2), 0.35);
  // tavern garden: last night's party, never cleared away
  p('d_table_medium_decorated_A', -7.4, 19.4, { yaw: 0.3, scale: 0.95 });
  p('d_chair', -5.7, 19.9, { yaw: -1.2 });
  p('d_chair', -9, 18.6, { yaw: 1.7 });
  p('d_chair', -8.6, 21.3, { yaw: 2.9, col: 'none', tilt: PI / 2, dy: 0.35 });
  p('d_table_medium_tablecloth_decorated_B', -4.6, 16.4, { yaw: -0.2, scale: 0.95 });
  p('d_stool', -5.4, 14.9);
  p('d_stool', -3.6, 17.9);
  p('d_keg_decorated', -7.4, 14.2, { yaw: 0.5 });
  p('d_barrel_small_stack', -17.2, 11.4, { yaw: 0.3 });
  p('d_plate_food_A', -5.2, 18.3, { col: 'none', dy: -0.1 });
  // failed repair of the bell: scaffolding, cut stone and tools beside the tower, clear of the way to the gate
  p('m_building_scaffolding', 8.3, -4.8, { scale: 3.6, yaw: -PI / 2, col: 'mesh' });
  p('m_resource_stone', 7.2, 0.5, { scale: 4.6, yaw: 0.5 });
  p('m_resource_lumber', 5.4, 2.7, { scale: 4, yaw: 0.15 });
  p('m_ladder', 4.45, -4.6, { scale: 6, yaw: PI / 2 - 0.3, tilt: -0.2, col: 'none' });
  p('m_wheelbarrow', 3.9, 1.3, { scale: 5, yaw: -2.2 });
  keepR(8.3, -4.8, 4);
  {
    const list = (zone.scaffold = []),
      tw = TOWER,
      base = 6 + 1.27 * 3.6;
    list.push(V(8.3, base, -4.2));
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = -0.12 - i * 0.74,
        r = i > 2 ? 6.5 : 6,
        h = tw.y + 6.35 + i * 1.72,
        x = tw.x + Math.cos(a) * r,
        z = tw.z + Math.sin(a) * r,
        yw = -a,
        gs = [];
      for (let k = -2; k <= 2; k++) gs.push(S.timber(2.7, 0.16, 0.5, 0, -0.08, k * 0.54, 0, 0, 0, k + i * 7));
      gs.push(S.timber(0.22, 0.24, 2.9, 1.1, -0.26, 0), S.timber(0.22, 0.24, 2.9, -1.1, -0.26, 0));
      for (const k of [-0.9, 0.9]) gs.push(S.timber(0.2, 3.5, 0.2, -0.7, -1.35, k, 0, 0, 0.85, k));
      if (i % 2)
        gs.push(
          S.timber(0.14, 1.1, 0.14, 1.2, 0.5, -1.2),
          S.timber(0.14, 1.1, 0.14, 1.2, 0.5, 1.2),
          S.timber(0.12, 0.12, 2.6, 1.2, 1, 0),
        );
      geo(merge(gs), x, h, z, yw, { collide: false });
      ph.addBox(V(x, h - 0.12, z), V(2.7, 0.24, 2.8), yw);
      list.push(V(x, h, z));
    }
    list.push(V(tw.x - 3.4, zone.belfryY + 1, tw.z - 3.2));
  }
  // west terrace: smithy and gardens
  p('w_sword_2handed', -22.6, -12.2, { col: 'none', dy: 1.5, roll: PI });
  p('d_barrel_small', -21.9, -13.6);
  p('m_resource_lumber', -22.2, -17, { scale: 4.4, yaw: 0.8 });
  p('d_box_large', -29.4, -9.8, { yaw: 0.3 });
  garden(zone, B, y, -31, 12.5, 4.4, 3, 1.4, geo);
  garden(zone, B, y, -26.2, 25.6 - 13, 3.2, 3, 1.1, geo);
  garden(zone, B, y, 25, 20.6, 3.6, 2.6, -0.8, geo);
  p('m_wheelbarrow', -24, 13.4, { scale: 5, yaw: 0.8 });
  // wardens' memorial on the upper terrace
  p('h_shrine_candles', 0, -30.6, { scale: 1.15 });
  for (const [x, z, id, yw] of [
    [-3, -30.4, 'h_gravestone', 0.15],
    [-5.4, -29.6, 'h_gravestone', 0.3],
    [2.8, -30.6, 'h_gravestone', -0.1],
  ])
    p(id, x, z, { yaw: yw, scale: 0.85 });
  p('h_bench', 0, -27.9, { yaw: 0 });
  p('h_plaque_candles', 0, -29.1, { col: 'none', scale: 0.8 });
  // wells, benches
  B.prop('m_building_well_blue', -17.2, y(-17.2, 0.4) - 0.05, 0.8, { yaw: 0.5, scale: 4.6 });
  keepR(-17.2, 0.8, 2.4);
  for (const [x, z, a] of [
    [-9.6, 3.6, 2.4],
    [9.9, 4.4 - 0.6, -2.4],
    [-11.2, -7.6, 1.4],
  ])
    p('h_bench', x, z, { yaw: a });
  // jetty where the sky-fishers sit
  {
    const a = PI * 0.86,
      r = isl.R(a) - 1.6,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      yw = Math.atan2(Math.cos(a), Math.sin(a));
    const g = S.jetty(9, 2.4, 3),
      gy = y(x, z) + 0.1;
    geo(g, x, gy, z, yw, { collide: false });
    ph.addBox(V(x + Math.cos(a) * 4.2, gy - 0.02, z + Math.sin(a) * 4.2), V(2.6, 0.2, 9.4), yw);
    zone.jetty = { x, z, a, y: gy, tip: V(x + Math.cos(a) * 7.8, gy + 0.08, z + Math.sin(a) * 7.8) };
    keepR(x, z, 2.4);
  }
  // rooftop aids: planks and crates that make the good route readable
  return (zone.villageEntities = () => villageEntities(zone, isl, B, { y, P, R }));
}
function marketAwning(col) {
  const gs = [];
  for (const [x, z] of [
    [-1.3, -0.7],
    [1.3, -0.7],
    [-1.3, 0.8],
    [1.3, 0.8],
  ])
    gs.push(S.timber(0.13, z < 0 ? 2.9 : 2.3, 0.13, x, (z < 0 ? 2.9 : 2.3) / 2, z));
  for (let i = 0; i < 7; i++) {
    const w = 3 / 7,
      g = new THREE.PlaneGeometry(w, 2.1, 1, 1);
    gs.push(
      tint(
        at(g, -1.5 + w * (i + 0.5), 2.62, 0.1, 0, -PI / 2 + 0.37),
        i % 2 ? S.C.cream : col,
        i % 2 ? 0xfff6de : new THREE.Color(col).multiplyScalar(1.25),
        { vary: 0 },
      ),
    );
    const t = new THREE.CircleGeometry(w / 2, 6, PI, PI);
    gs.push(
      tint(at(t, -1.5 + w * (i + 0.5), 2.24, 1.08), i % 2 ? S.C.cream : col, i % 2 ? 0xfff6de : col, { vary: 0 }),
    );
  }
  gs.push(S.timber(2.8, 0.12, 1.3, 0, 1, 0.1), S.timber(2.6, 0.9, 0.1, 0, 0.5, 0.6));
  return merge(gs);
}
function garden(zone, B, y, x, z, w, d, yaw, geo) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    W = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  for (const [lx, lz, bw, bd] of [
    [0, -d / 2, w, 0.22],
    [0, d / 2, w, 0.22],
    [-w / 2, 0, 0.22, d],
    [w / 2, 0, 0.22, d],
  ]) {
    const [px, pz] = W(lx, lz);
    geo(S.timber(bw + 0.2, 0.5, bd + 0.1, 0, 0.15, 0), px, y(px, pz), pz, yaw);
  }
  zone.keepOut.push([x, z, Math.max(w, d) * 0.56]);
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const lz = ((r + 0.5) / rows) * d - d / 2;
    const [px, pz] = W(0, lz);
    geo(
      tint(at(new THREE.CylinderGeometry(0.34, 0.5, w - 0.5, 6, 1), 0, 0, 0, 0, 0, PI / 2), 0x4a2c1c, 0x7a4c2e),
      px,
      y(px, pz) + 0.02,
      pz,
      yaw,
      { collide: false },
    );
    for (let k = 0; k < Math.floor(w / 0.75); k++) {
      const [qx, qz] = W(-w / 2 + 0.6 + k * 0.75, lz);
      const col = [
        [0x2f7d3a, 0x9fd457],
        [0xd2552a, 0xffa04a],
        [0x6a3a9a, 0xb67be8],
      ][r % 3];
      const g = new THREE.IcosahedronGeometry(0.28, 0);
      g.scale(1, 0.8, 1);
      geo(tint(g, col[0], col[1], { seed: k }), qx, y(qx, qz) + 0.42, qz, k * 1.7, { collide: false });
      const l = new THREE.ConeGeometry(0.42, 0.3, 5, 1, true);
      l.rotateX(PI);
      geo(tint(l, 0x2f7d3a, 0x7fc24a, { seed: k + 3 }), qx, y(qx, qz) + 0.36, qz, k, { collide: false });
    }
  }
}

function buildGate(zone, gx, gy, gz, s) {
  const src = G.assets.props.get('m_wall_straight_gate'),
    open0 = flag('met_maren') || flag('gate_cleared');
  const root = new THREE.Group();
  root.position.set(gx, gy, gz);
  root.rotation.y = PI / 2;
  root.scale.setScalar(s);
  const inv = src.matrixWorld.clone().invert(),
    leaves = [];
  src.traverse(o => {
    if (!o.isMesh || !/door_(left|right)/.test(o.name)) return;
    const L = inv.clone().multiply(o.matrixWorld),
      h = new THREE.Group(),
      f = new THREE.Mesh(o.geometry, o.material);
    f.castShadow = f.receiveShadow = true;
    f.matrixAutoUpdate = false;
    f.matrix.copy(L);
    h.add(f);
    h.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(h);
    const hx = (b.min.x + b.max.x) / 2 < 0 ? b.min.x : b.max.x,
      cz = (b.min.z + b.max.z) / 2;
    const piv = new THREE.Group();
    piv.position.set(hx, 0, cz);
    f.matrix.premultiply(new THREE.Matrix4().makeTranslation(-hx, 0, -cz));
    piv.add(f);
    root.add(piv);
    leaves.push({ piv, sign: hx < 0 ? -1 : 1 });
  });
  zone.root.add(root);
  const block = new THREE.Mesh(new THREE.BoxGeometry(1.2, 6, 6));
  block.position.set(gx, gy + 2.5, gz);
  block.updateMatrixWorld();
  const col = zone.physics.addDynamic(block);
  let t = open0 ? 1 : 0,
    target = t;
  const pose = () => {
    const e = t * t * (3 - 2 * t);
    for (const l of leaves) l.piv.rotation.y = l.sign * e * 1.75;
  };
  pose();
  col.enabled = !open0;
  zone.gate = {
    open() {
      if (target) return;
      target = 1;
      col.enabled = false;
      G.audio.play('gate_open', { pos: root.position });
      G.gfx.shake?.(0.12, 0.5);
      G.vfx.burst('dust', V(gx - 1, gy, gz), { count: 14 });
    },
    get isOpen() {
      return target === 1;
    },
  };
  zone.onUpdate(dt => {
    if (t < target) {
      t = Math.min(1, t + dt / 1.6);
      pose();
    }
  });
  zone.onFlag(k => {
    if (k === 'met_maren') zone.gate.open();
  });
}

function villageEntities(zone, isl, B, { y, P }) {
  const f = (x, z, dy = 0) => P(x, z, dy);
  zone.spawns.village_start = { pos: f(1.2, 28.6, 0.05), yaw: PI, pitch: -0.06 };
  zone.spawns.village_gate = { pos: V(42.6, zone.bridgeY(42.6) + 0.08, 6), yaw: PI / 2 + 0.36, pitch: -0.04 };
  zone.spawns.bell_tower = { pos: V(0, 6.15, 7.2), yaw: PI, pitch: -0.12 };
  K.npc(zone, {
    id: 'maren',
    pos: V(3.6, 6.1, 2.2),
    yaw: 0.35,
    ...LOOKS.maren,
    name: 'Elder Maren',
    idle: 'Idle',
  });
  K.npc(zone, { id: 'tobin', pos: f(12.6, 18.4), yaw: -0.2, ...LOOKS.tobin, name: 'Tobin', idle: 'Idle' });
  K.npc(zone, {
    id: 'pell',
    pos: f(-3.4, 24),
    yaw: 1.4,
    ...LOOKS.pell,
    name: 'Pell',
    idle: 'Idle',
    wander: 4,
  });
  K.npc(zone, {
    id: 'isolde',
    pos: f(-8.7, 16.6 + 1.0),
    yaw: 0.5,
    ...LOOKS.isolde,
    name: 'Isolde',
    idle: 'Idle',
  });
  K.npc(zone, {
    id: 'gruff',
    pos: f(27.2, 10.2),
    yaw: -1.9,
    ...LOOKS.gruff,
    name: 'Gruff',
    idle: 'Idle',
  });
  K.savePoint(zone, { id: 'save_village', pos: V(-6.6, 6.05, 4.6), spawn: 'bell_tower' });
  K.sign(zone, {
    pos: f(4.4, 24.4),
    yaw: PI + 2.8,
    text: 'North: the Great Bell (do not ring, do not lean on, do not ask).\nEast: Market, Gate, and the Rest of the World.',
  });
  K.sign(zone, {
    pos: f(25.6, 12.4 - 0.6),
    yaw: -2.4,
    text: 'HEARTHMERE GATE. Shut at night, shut at noon if Gruff is eating.',
  });
  K.sign(zone, {
    pos: zone.jetty.tip
      .clone()
      .setY(y(zone.jetty.x - Math.cos(zone.jetty.a) * 3, zone.jetty.z - Math.sin(zone.jetty.a) * 3))
      .add(V(-Math.cos(zone.jetty.a) * 11.5, 0, -Math.sin(zone.jetty.a) * 11.5)),
    yaw: 1.2,
    text: "Sky-fishers' jetty. Mind the last plank. There used to be another one after it.",
  });
  for (const [id, pos] of zone.doors)
    zone.entities.add({
      id: 'door_' + id,
      kind: 'doorstep',
      pos,
      radius: 0.5,
      prompt: DOORS[id].prompt ?? 'Knock',
      canInteract: () => id !== 'tower' || !flag('shard_deep') || flag('finished'),
      interact: async () => {
        G.player.faceTo?.(pos);
        G.audio.play('step_wood', { volume: 1.2, pitch: 0.8, pos });
        await knock(id);
      },
    });
  // ring the bell at the very end
  zone.entities.add({
    id: 'ring_bell',
    pos: V(TOWER.x, 7.4, TOWER.z + 6.2),
    radius: 2.2,
    prompt: 'Ring the Great Bell',
    canInteract: () => flag('shard_deep') && !flag('finished'),
    interact: async () => {
      zone.bell.swing = 0.32;
      await beat('ring_bell');
    },
  });
  zone.emberPos = V(TOWER.x, 7.4, TOWER.z + 6.2);
  for (const [x, z, k] of [
    [-14.9, 24.4, 'pot'],
    [-15.8, 25.2, 'pot'],
    [8.9, 12.4, 'crate'],
    [20.9, 15.4, 'crate'],
    [21.6, 16.6, 'barrel'],
    [-19.6, 25.4, 'barrel'],
    [-20.6, 26, 'crate'],
    [-27.4, 1.4, 'pot'],
    [-28.2, 0.6, 'pot'],
    [11.4, -27.2, 'pot'],
    [12.2, -26.2, 'pot'],
    [-20.6, -21.6, 'crate'],
    [28, 1.6, 'crate'],
    [28.4, 0.2, 'barrel'],
    [16.6, -7.2, 'barrel'],
    [6, 30.8, 'pot'],
    [7, 30.2, 'pot'],
    [-9.2, -30.6, 'barrel'],
  ])
    K.breakable(zone, { pos: f(x, z), kind: k });
  // glints: road from the start to the plaza, then two loops
  K.glintTrail(zone, { points: [V(0, y(0, 18.4) + 0.9, 18.4), V(0, 6.9, 8.6)], n: 6 });
  K.glintTrail(zone, { points: [f(12, 20.9, 0.9), f(19, 17, 0.9), f(24.4, 10, 0.9)], n: 6 });
  K.glintTrail(zone, { points: [f(-11.4, -13.4, 0.9), f(-18.6, -16.6, 0.9), f(-17, -22.4, 0.9)], n: 6 });
  K.glintTrail(zone, {
    points: [
      zone.jetty.tip.clone().add(V(-Math.cos(zone.jetty.a) * 6, 0.9, -Math.sin(zone.jetty.a) * 6)),
      zone.jetty.tip.clone().add(V(0, 0.9, 0)),
    ],
    n: 5,
  });
  zone.villageRooftops?.();
}
