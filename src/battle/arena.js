// The four battle stages. Heroes stand at -x facing +x, foes at +x, cameras live on the +z side (but every direction is dressed).
import * as THREE from 'three';
import { G, rng, smooth, lerp, clamp, tween } from '../core/ctx.js';
import { stylize } from '../gfx/materials.js';
import { createGrass, createTrees, createPlants } from '../gfx/foliage.js';
import { createTerrainMaterial, createRockMaterial, rockGeometry, crystalGeometry } from '../gfx/terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise3, paint, mix3, mesh, tube, TAU } from '../actors/creatures_lib.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  M4 = (x, y, z, yaw = 0, s = 1, pitch = 0, roll = 0) =>
    new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')),
      Array.isArray(s) ? V(...s) : V(s, s, s),
    );
export const FORMATION = {
  hero: [[V(-4.5, 0, 0.1)], [V(-4.3, 0, -1.5), V(-4.9, 0, 1.5)], [V(-3.9, 0, -0.1), V(-4.9, 0, -2.6), V(-5.1, 0, 2.5)]],
  foe: {
    1: [V(4.6, 0, 0)],
    2: [V(4.0, 0, -1.7), V(4.9, 0, 1.6)],
    3: [V(4.9, 0, -2.9), V(3.9, 0, 0.1), V(5.1, 0, 2.9)],
    4: [V(4.0, 0, -3.2), V(5.6, 0, -1.1), V(3.9, 0, 1.1), V(5.4, 0, 3.4)],
    5: [V(3.8, 0, -3.6), V(5.7, 0, -2), V(4, 0, 0), V(5.7, 0, 2), V(3.8, 0, 3.6)],
  },
};

class Arena {
  constructor(id, preset) {
    this.id = id;
    this.preset = preset;
    this.scene = new THREE.Scene();
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.updaters = [];
    this.groundR = 14;
    this.center = V(0, 1, 0);
    this.t = 0;
    this.lights = [];
  }
  add(o) {
    this.root.add(o);
    return o;
  }
  prop(id, x, y, z, yaw = 0, scale = 1, o = {}) {
    return this.add(G.assets.prop(id, { scale, yaw, pos: V(x, y, z), ...o }));
  }
  inst(id, L, o) {
    return this.add(G.assets.instances(id, L, o));
  }
  pointLight(color, intensity, dist, pos, flicker = 0) {
    const l = new THREE.PointLight(color, intensity, dist, 1.8);
    l.position.copy(pos);
    this.scene.add(l);
    this.lights.push({ l, base: intensity, flicker, ph: this.lights.length * 3.1 });
    return l;
  }
  onUpdate(f) {
    this.updaters.push(f);
  }
  update(dt) {
    this.t += dt;
    for (const f of this.updaters) f(dt, this.t);
    for (const { l, base, flicker, ph } of this.lights)
      if (flicker)
        l.intensity =
          base * (1 + flicker * (0.5 * Math.sin(this.t * 11 + ph) + 0.3 * Math.sin(this.t * 23.7 + ph * 2)));
  }
  reset() {}
  dispose() {
    G.gfx.releaseScene?.(this.scene);
    this.scene.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
    });
    this.root.traverse(o => {
      if (o.isMesh && o.userData.own) {
        o.geometry.dispose();
      }
    });
    this.lights.forEach(x => x.l.dispose());
    for (const e of this.emitters ?? []) e.stop();
  }
  /** torches and other scenery emitters, started once the scene is live */
  live() {
    if (this.emitters) return;
    this.emitters = (this.fires ?? []).map(([n, p, o]) => G.vfx.emitter(n, p, { scene: this.scene, ...o }));
  }
}
const own = o => {
  o.userData.own = true;
  return o;
};
/** polar ground sheet with a height function; splat = grass, path, rock, sand */
function ground({ R, rings = 46, seg = 96, h, splat, mat, inner = 0 }) {
  const P = [],
    N = [],
    S = [],
    I = [],
    q = V(0, 0, 0),
    a = V(0, 0, 0),
    b = V(0, 0, 0);
  for (let i = 0; i <= rings; i++) {
    const r = inner + (R - inner) * (i / rings) ** 1.35;
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * TAU,
        x = Math.sin(t) * r,
        z = Math.cos(t) * r;
      P.push(x, h(x, z), z);
      const e = 0.25;
      a.set(e * 2, h(x + e, z) - h(x - e, z), 0);
      b.set(0, h(x, z + e) - h(x, z - e), e * 2);
      q.crossVectors(b, a).normalize();
      N.push(q.x, q.y, q.z);
      S.push(...splat(x, z, q.y));
    }
  }
  const w = seg + 1;
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const k = i * w + j;
      I.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('splat', new THREE.Float32BufferAttribute(S, 4));
  g.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      P.filter((_, i) => i % 3 !== 1).map(v => v * 0.1),
      2,
    ),
  );
  g.setIndex(I);
  const m = own(new THREE.Mesh(g, mat));
  m.receiveShadow = true;
  m.castShadow = false;
  return m;
}
/** boulders in a few shapes, instanced */
function rocks(A, list, o = {}) {
  const mat = createRockMaterial(o);
  for (let s = 0; s < 3; s++) {
    const L = list.filter((_, i) => i % 3 === s);
    if (!L.length) continue;
    const im = own(new THREE.InstancedMesh(rockGeometry(11 + s * 7, { size: 1, squash: 0.8 }), mat, L.length));
    L.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    A.add(im);
  }
  return mat;
}

// ---------------------------------------------------------------- meadow: a trampled clearing round an old waystone, blossom on the wind
function meadow() {
  const A = new Arena('meadow', 'battle_meadow'),
    R = rng(5);
  const h = (x, z) => {
    const r = Math.hypot(x, z),
      f = smooth(11, 30, r);
    const hill =
      (noise3(x * 0.06 + 3, 0, z * 0.06) * 0.5 + 0.55) *
      6.5 *
      smooth(13, 34, r) *
      (z < 6 ? 1 : 1 - 0.75 * smooth(6, 22, z));
    return 0.05 * noise3(x * 0.35, 1, z * 0.35) * (1 - f) + hill - 26 * smooth(37, 47, r);
  };
  const path = (x, z) => {
    const c = Math.sin(x * 0.16) * 1.6 + 1.2;
    return clamp(1 - smooth(1.2, 3.1, Math.abs(z - c) + noise3(x * 0.5, 2, z * 0.5) * 0.9));
  };
  A.add(
    ground({
      R: 47,
      h,
      mat: createTerrainMaterial({}),
      splat: (x, z, ny) => {
        const p = path(x, z) * 0.85,
          rock = smooth(0.86, 0.7, ny) + smooth(36, 40, Math.hypot(x, z));
        return [clamp(1 - p - rock), p * (1 - clamp(rock)), clamp(rock), 0];
      },
    }),
  );
  const grass = (A.grass = createGrass({
    count: 42000,
    height: 0.62,
    flowers: 0.06,
    sample: rand => {
      const a = rand() * TAU,
        r = 1 + Math.sqrt(rand()) * 34,
        x = Math.sin(a) * r,
        z = Math.cos(a) * r,
        p = path(x, z);
      if (p > 0.35 && rand() < p) return null;
      const stand = Math.hypot(x, z) < 8 ? 0.45 : 1;
      if (rand() > stand + 0.25) return null;
      if (z > 19) return null;
      return { x, y: h(x, z), z, density: 1, scale: Math.hypot(x, z) < 8.5 ? 0.62 : 1 };
    },
  }));
  A.add(grass);
  A.onUpdate(dt => grass.update?.(dt));
  const T = (kind, L) => {
    const t = createTrees(
      kind,
      L.map(([x, z, s, y]) => ({ pos: V(x, h(x, z) - 0.1, z), scale: s, yaw: y ?? R() * TAU })),
    );
    A.add(t);
    A.onUpdate(dt => t.update?.(dt));
  };
  T('blossom', [
    [-10.5, -11, 1.25],
    [4, -15.5, 1.45],
    [16, -10, 1.15],
    [-20, -3, 1.3],
    [21, 5, 1.2],
    [-15, 14, 1.1],
  ]);
  T('oak', [
    [-3, -20, 1.5],
    [11.5, -20, 1.6],
    [-17, -15, 1.5],
    [23, -14, 1.5],
    [-26, 8, 1.4],
    [27, -2, 1.5],
    [17, 16, 1.2],
    [-9, -26, 1.6],
  ]);
  T('birch', [
    [-13, -18, 1.2],
    [8.5, -13, 1.05],
    [19.5, -17, 1.2],
  ]);
  const P = (k, L) => {
    const t = createPlants(k, L);
    A.add(t);
    A.onUpdate(dt => t.update?.(dt));
  };
  const scatter = (n, r0, r1) =>
    Array.from({ length: n }, () => {
      const a = R() * TAU,
        r = R.range(r0, r1),
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      return { pos: V(x, h(x, z), z), scale: R.range(0.8, 1.4), yaw: R() * TAU };
    }).filter(p => p.pos.z < 14 && path(p.pos.x, p.pos.z) < 0.3);
  P('bush', scatter(16, 10, 22));
  P('flower', scatter(34, 6, 18));
  P('fern', scatter(14, 9, 20));
  P('mushroom', scatter(8, 8, 14));
  rocks(
    A,
    [
      [-8.6, -6.5, 1.1],
      [-7.3, -7.5, 0.6],
      [9.5, -6.8, 1.35],
      [10.9, -5.6, 0.7],
      [13, 3, 0.8],
      [-12.5, 4, 1],
      [-11.4, 5, 0.5],
      [2, -10.5, 0.9],
      [-2, 11, 0.6],
      [22, -9, 2.4],
      [-21, -10, 2.8],
      [8, 12, 0.7],
    ].map(([x, z, s]) => M4(x, h(x, z) + s * 0.1, z, R() * 6, [s * 1.2, s, s])),
  );
  // the waystone: a ruined arch with a small bell that no longer rings
  const y = h(-1, -9.2);
  A.prop('h_arch', -1.2, y - 0.1, -9.4, 0.12, 1.15);
  A.prop('h_pillar', -5.2, y - 0.3, -9.6, 0.2, 0.8);
  const br = A.prop('h_pillar', 3.4, y + 0.2, -8.6, 0.5, 0.8);
  br.rotation.set(0, 0.6, 1.38);
  A.inst(
    'h_path_A',
    [
      [-1.2, -7.4],
      [-0.6, -5.6],
      [-1.6, -3.9],
    ].map(([x, z], i) => M4(x, h(x, z) + 0.015, z, i * 1.3, 0.95)),
  );
  A.prop('h_post_lantern', 7.4, h(7.4, -5.6), -5.6, -2.4, 0.9);
  A.inst('h_fence_seperate', [M4(-13.5, h(-13.5, -4), -4, 1.2), M4(-14.6, h(-14.6, -0.2), -0.2, 1.4)]);
  A.prop('h_fence_seperate_broken', -14.6, h(-14.6, 3.6), 3.6, 1.7);
  const bell = own(mesh(bellGeo(0.62), brassMat()));
  const bg = new THREE.Group();
  bg.position.set(-1.2, y + 3.55, -9.4);
  bell.position.y = -0.95;
  bg.add(bell);
  A.add(bg);
  A.onUpdate((dt, t) => {
    bg.rotation.z = 0.07 * Math.sin(t * 1.3);
  });
  A.fires = [['petals', V(0, 3, -2), { radius: 14 }]];
  return A;
}
/** profile of a bell, mouth at y=0, crown at y=1.5*s */
export function bellGeo(s = 1, seg = 40, thick = 0.09) {
  const P = [
      [0.98, 0],
      [1.04, 0.04],
      [1.0, 0.12],
      [0.86, 0.3],
      [0.74, 0.56],
      [0.68, 0.86],
      [0.6, 1.12],
      [0.4, 1.34],
      [0.14, 1.42],
      [0.12, 1.5],
      [0, 1.5],
    ],
    In = [
      [0, 1.32],
      [0.34, 1.24],
      [0.52, 1.04],
      [0.6, 0.8],
      [0.66, 0.5],
      [0.78, 0.24],
      [0.98 - thick, 0],
      [0.98, 0],
    ];
  const g = new THREE.LatheGeometry(
    [...In, ...P.slice(1)].map(p => new THREE.Vector2(p[0] * s, p[1] * s)),
    seg,
  );
  paint(g, (p, n, c) => {
    mix3(
      c,
      [
        [0, '#8a5a22'],
        [0.5, '#c98f36'],
        [1, '#ffd986'],
      ],
      0.35 + (0.5 * p.y) / (1.5 * s) + 0.2 * noise3(p.x * 3, p.y * 3, p.z * 3),
    );
    const b = p.y / s;
    if (Math.abs(b - 0.32) < 0.03 || Math.abs(b - 0.95) < 0.025) c.multiplyScalar(0.55);
  });
  return g;
}
let _brass;
export const brassMat = () =>
  (_brass ??= stylize(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.38 }), {
    kind: 'prop',
    keepRoughness: true,
  }));

// ---------------------------------------------------------------- sky: the broken landing at the top of the Skystair
function sky() {
  const A = new Arena('sky', 'battle_sky'),
    R = rng(9);
  const tiles = [],
    small = [],
    broken = [];
  const RR = 12.6;
  for (let x = -4; x <= 4; x++)
    for (let z = -4; z <= 4; z++) {
      const X = x * 4,
        Z = z * 4,
        r = Math.hypot(X, Z);
      if (r < RR - 1.2) (R() < 0.16 ? broken : tiles).push(M4(X, 0, Z, (Math.floor(R() * 4) * Math.PI) / 2));
      else if (r < RR + 2.6)
        for (const [i, j] of [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ])
          if (Math.hypot(X + i, Z + j) < RR + 0.6 && R() < 0.88)
            small.push(M4(X + i, -0.02 - R() * 0.06, Z + j, (Math.floor(R() * 4) * Math.PI) / 2));
    }
  A.inst('d_floor_tile_large', tiles);
  A.inst('d_floor_tile_large', broken);
  A.inst(
    'd_floor_tile_small_weeds_A',
    small.filter((_, i) => i % 5 === 0),
  );
  A.inst(
    'd_floor_tile_small',
    small.filter((_, i) => i % 5 && i % 3),
  );
  A.inst(
    'd_floor_tile_small_broken_A',
    small.filter((_, i) => i % 5 && !(i % 3)),
  );
  // island underside
  const rm = createRockMaterial({ color: 0x8c7f93 });
  const under = own(mesh(new THREE.ConeGeometry(13.6, 17, 40, 14, false).rotateX(Math.PI).translate(0, -8.62, 0), rm));
  {
    const p = under.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y0 = p.getY(i),
        z = p.getZ(i);
      if (y0 > -0.2) {
        p.setY(i, -0.16);
        continue;
      }
      const n = 1 + 0.24 * noise3(x * 0.28, y0 * 0.22, z * 0.28) + 0.1 * noise3(x * 0.9, y0 * 0.7, z * 0.9);
      p.setXYZ(i, x * n, y0 * (1 + 0.1 * noise3(x * 0.4, 3, z * 0.4)), z * n);
    }
    under.geometry.computeVertexNormals();
  }
  A.add(under);
  const rim = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    rim.push(
      M4(Math.sin(a) * 13.1, -0.75 + R() * 0.3, Math.cos(a) * 13.1, R() * 6, [1.5 + R(), 0.9 + R() * 0.5, 1.3 + R()]),
    );
  }
  rocks(A, rim, { color: 0x8c7f93 });
  for (const [a, k] of [
    [2.45, 0],
    [2.9, 1],
    [-2.5, 0],
    [-2.95, 1],
    [-1.9, 0],
    [1.95, 1],
  ]) {
    const r = 11.2,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    k ? A.prop('d_pillar_decorated', x, 0, z, a + Math.PI, 1.25) : A.prop('d_pillar', x, 0, z, a, 1.25);
  }
  A.inst(
    'd_barrier',
    [2.08, 2.28, -2.12, -2.32, -1.5, 1.55].map(a => M4(Math.sin(a) * 12, 0, Math.cos(a) * 12, a)),
  );
  A.prop('d_barrier_half', Math.sin(-1.1) * 12, 0, Math.cos(-1.1) * 12, -1.1);
  // the bell gantry where the shard waits
  const g = new THREE.Group();
  g.position.set(0, 0, -11.6);
  A.add(g);
  const s1 = G.assets.prop('d_floor_foundation_allsides', { scale: 1.2, pos: V(-3.6, 0, 0) }),
    s2 = G.assets.prop('d_floor_foundation_allsides', { scale: 1.2, pos: V(3.6, 0, 0) });
  g.add(s1, s2);
  const beamM = stylize(new THREE.MeshStandardMaterial({ color: 0x6b4630 }), {}),
    beam = (pts, r) => g.add(own(mesh(tube(pts, r, { seg: 16, rad: 7 }), beamM)));
  beam(
    [
      [-3.6, 2.2, 0],
      [-3.3, 5, 0],
      [-2.6, 7.4, 0],
    ],
    0.34,
  );
  beam(
    [
      [3.6, 2.2, 0],
      [3.3, 5, 0],
      [2.6, 7.4, 0],
    ],
    0.34,
  );
  beam(
    [
      [-3.6, 7.1, 0],
      [0, 7.7, 0],
      [3.6, 7.1, 0],
    ],
    0.38,
  );
  beam(
    [
      [-3.4, 5, 0],
      [-2, 7.2, 0],
    ],
    0.2,
  );
  beam(
    [
      [3.4, 5, 0],
      [2, 7.2, 0],
    ],
    0.2,
  );
  const bp = new THREE.Group();
  bp.position.y = 7.3;
  const b = own(mesh(bellGeo(2.0), brassMat()));
  b.position.y = -3.6;
  bp.add(b);
  g.add(bp);
  A.bell = bp;
  A.onUpdate((dt, t) => {
    bp.rotation.x = 0.05 * Math.sin(t * 0.9);
    bp.rotation.z = 0.03 * Math.sin(t * 0.7 + 1);
  });
  A.inst('d_banner_red', [M4(-5.4, 1.2, -11.6, 0.15), M4(5.4, 1.2, -11.6, -0.15)]);
  A.inst(
    'd_candle_lit',
    [
      [-2.2, -10.4],
      [-1.7, -10.7],
      [2.3, -10.3],
      [1.9, -10.9],
      [-9.5, 5],
    ].map(([x, z]) => M4(x, 0.05, z, 0, 1.1)),
  );
  A.prop('h_grave_A_destroyed', -8.7, 0.03, -6.6, 0.7);
  A.prop('h_grave_B', 8.8, 0.03, -6.4, -0.6, 1.05);
  A.prop('ws_Skeleton_Shield_Large_A', 7.3, 0.15, -7.6, 0.5, 1.3).rotation.x = -1.2;
  // drifting stepping stones
  const F = Array.from({ length: 9 }, (_, i) => {
    const a = 1.7 + i * 0.55 + R() * 0.3,
      r = 18 + R() * 16,
      o = new THREE.Group();
    const m = own(mesh(rockGeometry(30 + i, { size: 1, squash: 0.9 }), rm));
    const s = 1.1 + R() * 2.4;
    m.scale.set(s, s * 0.8, s);
    o.add(m);
    if (i % 2 === 0) {
      const c = G.assets.prop('d_floor_tile_small_broken_B', { scale: s * 0.62 });
      c.position.y = s * 0.72;
      o.add(c);
    }
    o.position.set(Math.sin(a) * r, -3 + R() * 8, Math.cos(a) * r);
    o.userData = { y: o.position.y, p: R() * 6 };
    return A.add(o);
  });
  A.onUpdate((dt, t) => {
    for (const o of F) {
      o.position.y = o.userData.y + Math.sin(t * 0.5 + o.userData.p) * 0.5;
      o.rotation.y = t * 0.04 + o.userData.p;
    }
  });
  const gr = (A.grass = createGrass({
    count: 5000,
    height: 0.4,
    flowers: 0.1,
    sample: r => {
      const a = r() * TAU,
        d = 10.6 + r() * 2.6;
      if (noise3(Math.sin(a) * 3, 0, Math.cos(a) * 3) < 0.05) return null;
      return { x: Math.sin(a) * d, y: 0.02, z: Math.cos(a) * d };
    },
  }));
  A.add(gr);
  A.onUpdate(dt => gr.update?.(dt));
  return A;
}

// ---------------------------------------------------------------- undercroft: a vaulted crypt, torch pools and bell-crystal
function undercroft() {
  const A = new Arena('undercroft', 'battle_undercroft'),
    R = rng(21);
  const L = { a: [], b: [], c: [], d: [] };
  for (let x = -5; x <= 5; x++)
    for (let z = -4; z <= 5; z++) {
      const k = R();
      L[k < 0.62 ? 'a' : k < 0.74 ? 'b' : 'c'].push(M4(x * 4, 0, z * 4, (Math.floor(R() * 4) * Math.PI) / 2));
    }
  A.inst('d_floor_tile_large', L.a);
  A.inst('d_floor_dirt_large', L.b);
  for (const m of L.c) {
    const p = V(0, 0, 0).setFromMatrixPosition(m);
    for (const [i, j] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ])
      L.d.push(M4(p.x + i, 0, p.z + j, (Math.floor(R() * 4) * Math.PI) / 2));
  }
  A.inst(
    'd_floor_tile_small',
    L.d.filter((_, i) => i % 3 === 0),
  );
  A.inst(
    'd_floor_tile_small_broken_A',
    L.d.filter((_, i) => i % 3 === 1),
  );
  A.inst(
    'd_floor_tile_small_weeds_B',
    L.d.filter((_, i) => i % 3 === 2),
  );
  A.prop('d_floor_tile_big_grate', 0, 0.03, 0);
  const W = {
    d_wall: [],
    d_wall_arched: [],
    d_wall_cracked: [],
    d_wall_pillar: [],
    d_wall_archedwindow_gated: [],
    d_wall_broken: [],
  };
  const kinds = Object.keys(W);
  const wall = (x, z, yaw, i) => {
    for (let f = 0; f < 2; f++)
      W[
        f
          ? i % 3
            ? 'd_wall'
            : 'd_wall_archedwindow_gated'
          : kinds[(i * 5 + (i >> 1)) % 6 === 5 ? 0 : (i * 5 + (i >> 1)) % 5]
      ].push(M4(x, f * 4, z, yaw));
  };
  for (let x = -5; x <= 5; x++) {
    if (Math.abs(x) > 0) wall(x * 4, -18, 0, x + 5);
    wall(x * 4, 22, Math.PI, x + 7);
  }
  for (let z = -4; z <= 5; z++) {
    wall(-22, z * 4, Math.PI / 2, z + 6);
    wall(22, z * 4, -Math.PI / 2, z + 9);
  }
  for (const k in W) A.inst(k, W[k]);
  A.prop('d_wall_doorway', 0, 0, -18);
  A.inst('d_wall', [M4(0, 4, -18)]);
  A.prop('d_stairs_wide', 0, -1.2, -15.6, 0, 0.9);
  const cols = [
    [-9, -9],
    [9, -9],
    [-14, -2],
    [14, -2],
    [-9, 12],
    [9, 12],
    [-15, 8],
    [15, 8],
  ];
  A.inst(
    'd_pillar',
    cols.flatMap(([x, z]) => [M4(x, 0, z, 0, 1.35), M4(x, 5.4, z, 0, 1.35)]),
  ); // ribs vaulting into the dark
  const ribM = stylize(new THREE.MeshStandardMaterial({ color: 0x4a4f5e }), {});
  for (const [x0, z0, x1, z1] of [
    [-9, -9, 9, -9],
    [-14, -2, -9, -9],
    [14, -2, 9, -9],
    [-9, 12, 9, 12],
    [-14, -2, -15, 8],
    [14, -2, 15, 8],
  ])
    A.add(
      own(
        mesh(
          tube(
            [
              [x0, 8.2, z0],
              [lerp(x0, x1, 0.2), 10.6, lerp(z0, z1, 0.2)],
              [(x0 + x1) / 2, 11.8, (z0 + z1) / 2],
              [lerp(x0, x1, 0.8), 10.6, lerp(z0, z1, 0.8)],
              [x1, 8.2, z1],
            ],
            0.5,
            { seg: 24, rad: 6 },
          ),
          ribM,
        ),
      ),
    );
  A.inst('h_coffin', [M4(-11.5, 0, -12.5, 0.3), M4(12, 0, -13, -0.4)]);
  A.prop('h_coffin_decorated', -6.2, 0, -12.4, 1.45);
  A.prop('h_shrine_candles', 5.4, 0, -12.6, 0, 1.2);
  A.prop('h_grave_A', 8.2, 0, -14.2, -0.15);
  A.prop('d_rubble_large', -17, 0, -13, 0.7);
  A.prop('d_rubble_half', 18, 0, -11, -0.8);
  A.prop('d_sword_shield_broken', 9, 2.4, -8, 0);
  A.inst('h_skull', [M4(-7.6, 0.1, -7.4, 0.6, 0.5), M4(7.7, 0.1, -7.9, -0.4, 0.45), M4(11.6, 0.1, 3.4, -1.4, 0.5)]);
  A.inst(
    'h_bone_A',
    [
      [-6.9, -7.1],
      [7, -7.3],
      [-11, 3],
      [11.4, 4.6],
    ].map(([x, z], i) => M4(x, 0.08, z, i * 1.4, 0.8)),
  );
  A.inst(
    'd_candle_lit',
    [
      [-7.4, -10.4],
      [-7, -10.9],
      [-8, -10.8],
      [6.6, -11.6],
      [4.2, -11.5],
      [10.4, -10.2],
    ].map(([x, z]) => M4(x, 0, z, 0, 0.9 + R() * 0.5)),
  );
  A.inst('d_banner_patternB_blue', [M4(-4, 4.2, -17.4), M4(4, 4.2, -17.4), M4(-12, 4.2, -17.4), M4(12, 4.2, -17.4)]);
  const torches = [
    [-6, 2.2, -17.3, 0],
    [6, 2.2, -17.3, 0],
    [-9, 2.4, -8.1, 0],
    [9, 2.4, -8.1, 0],
    [-21.3, 2.4, -2, Math.PI / 2],
    [21.3, 2.4, -2, -Math.PI / 2],
    [-9, 2.4, 12.9, 0],
    [9, 2.4, 12.9, 0],
  ];
  A.inst(
    'd_torch_mounted',
    torches.map(t => M4(...t)),
  );
  A.fires = torches.map(t => [
    'torch_fire',
    V(t[0] + (t[3] > 0 ? 0.3 : t[3] < 0 ? -0.3 : 0), t[1] + 1.0, t[2] + (t[3] ? 0 : 0.3)),
    {},
  ]);
  A.pointLight(0xff9a4a, 70, 26, V(-7.5, 4, -7.5), 0.16);
  A.pointLight(0xff9a4a, 70, 26, V(7.5, 4, -7.5), 0.16);
  const cm = new THREE.MeshStandardMaterial({
    color: 0x2fb9c4,
    emissive: 0x1fb6c8,
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });
  stylize(cm, { kind: 'prop', keepRoughness: true, rim: 1.2 });
  for (const [x, z, s] of [
    [-15.5, -13.5, 1.2],
    [15.6, -14.6, 1.5],
    [-17, 13, 1.3],
    [17, 14, 1.1],
    [-12.6, -15.6, 0.8],
  ])
    for (let i = 0; i < 5; i++) {
      const c = own(mesh(crystalGeometry(i + 2, { size: s * (1 - i * 0.13) }), cm));
      c.position.set(x + (R() - 0.5) * 1.6 * s, 0.1, z + (R() - 0.5) * 1.4 * s);
      c.rotation.set((R() - 0.5) * 0.8, R() * 6, (R() - 0.5) * 0.8);
      A.add(c);
    }
  A.onUpdate((dt, t) => {
    cm.emissiveIntensity = 1 + 0.25 * Math.sin(t * 1.4);
  });
  return A;
}

// ---------------------------------------------------------------- boss: the Bellwell. A cracked bronze-inlaid dais over the Murk that comes apart as the fight goes on
function boss() {
  const A = new Arena('boss', 'battle_boss'),
    R = rng(77);
  A.groundR = 17;
  const stone = stylize(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), {
    kind: 'prop',
    keepRoughness: true,
    wet: 0.25,
  });
  const gold = stylize(
    new THREE.MeshStandardMaterial({ color: 0xe0a84a, metalness: 0.45, roughness: 0.4, emissive: 0x3a2008 }),
    { kind: 'prop', keepRoughness: true },
  );
  // plates: rings of wedges with bevelled edges, each its own mesh so it can sink
  const plates = (A.plates = []);
  const wedge = (r0, r1, a0, a1, H) => {
    const s = new THREE.Shape(),
      gap = 0.045,
      n = Math.max(3, Math.round(((a1 - a0) * r1) / 1.1)),
      p = [];
    for (let i = 0; i <= n; i++) {
      const a = lerp(a0 + gap / r1, a1 - gap / r1, i / n);
      p.push([Math.sin(a) * (r1 - gap), Math.cos(a) * (r1 - gap)]);
    }
    if (r0 > 0.1)
      for (let i = n; i >= 0; i--) {
        const a = lerp(a0 + gap / r0, a1 - gap / r0, i / n);
        p.push([Math.sin(a) * (r0 + gap), Math.cos(a) * (r0 + gap)]);
      }
    else p.push([0, 0]);
    p.forEach((q, i) => (i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])));
    const g = new THREE.ExtrudeGeometry(s, {
      depth: H,
      bevelEnabled: true,
      bevelSize: 0.07,
      bevelThickness: 0.07,
      bevelSegments: 2,
      steps: 1,
    });
    g.rotateX(Math.PI / 2).scale(1, 1, 1);
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox.max.y, 0);
    return g;
  };
  const ring = (r0, r1, n, off, tone0, H, alt) => {
    let pg = null;
    for (let i = 0; i < n; i++) {
      const tone = alt && i % 2 ? 'pale'.replace('pa', 'pp') : tone0;
      const a0 = ((i + off) / n) * TAU,
        a1 = ((i + 1 + off) / n) * TAU,
        g = wedge(r0, r1, a0, a1, H);
      const v = 0.86 + R() * 0.26,
        pale = tone[1] === 'p' ? 1 : 0,
        T3 = pale ? ['#5d5560', '#b9ae9c', '#efe6cf'] : ['#17131f', tone, '#77728a'];
      paint(g, (p, nn, c) => {
        const e = noise3(p.x * 0.9, p.y * 2, p.z * 0.9) * 0.5 + 0.5;
        mix3(
          c,
          [
            [0, T3[0]],
            [0.55, T3[1]],
            [1, T3[2]],
          ],
          e * 0.8 + (nn.y > 0.5 ? 0.12 : -0.45),
        );
        c.multiplyScalar(v);
      });
      if (tone0 === 'ppale') {
        (pg ??= []).push(g);
        if (pg.length < n / 6 && i < n - 1) continue;
      }
      const am = tone0 === 'ppale' ? a1 - ((a1 - a0) * pg.length) / 2 : (a0 + a1) / 2,
        rm = (r0 + r1) / 2,
        m = own(mesh(pg ? mergeGeometries(pg) : g, stone));
      pg = null;
      m.castShadow = false;
      m.userData.c = V(Math.sin(am) * rm, 0, Math.cos(am) * rm);
      m.userData.o = R();
      m.userData.r = rm;
      plates.push(A.add(m));
    }
  };
  ring(0, 1.5, 1, 0, '#3a3648', 0.9);
  ring(1.5, 3.2, 8, 0.2, '#46414f', 1.0, true);
  ring(3.2, 6.6, 12, 0, '#4a4656', 1.2);
  ring(6.6, 7.5, 28, 0, 'ppale', 1.2);
  ring(7.5, 11.6, 16, 0.5, '#434050', 1.5);
  ring(11.6, 12.4, 36, 0, 'ppale', 1.5);
  ring(12.4, 16.4, 20, 0.1, '#37343f', 1.9);
  // inlaid bronze rings
  for (const [r, w] of [
    [3.2, 0.1],
    [7.5, 0.13],
    [11.6, 0.13],
  ]) {
    const t = own(mesh(new THREE.TorusGeometry(r, w, 6, 90).rotateX(Math.PI / 2).scale(1, 0.35, 1), gold));
    t.position.y = 0.0;
    t.castShadow = false;
    A.add(t);
    (A.inlay ??= []).push(t);
  }
  // the Murk below: slow violet fire
  const murk = own(
    new THREE.Mesh(
      new THREE.CircleGeometry(70, 48).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uGlow: { value: 1 } },
        vertexShader:
          'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uT, uGlow; varying vec2 p; float h(vec2 a){ return fract(sin(dot(a, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 a){ vec2 i = floor(a), f = fract(a); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.), f.x), f.y); }
    void main(){ float r = length(p); vec2 q = p * .16; float a = atan(p.x, p.y); q += vec2(cos(uT*.08), sin(uT*.06)) * 1.5; float f = n(q + n(q * 2.1 + uT * .12) * 1.8); f = f * .65 + .35 * n(q * 3.3 - uT * .22 + f * 2.); float v = smoothstep(.36, .8, f); vec3 c = mix(vec3(.035, .008, .09), vec3(.55, .09, .95), v); c = mix(c, vec3(1.9, .75, 2.3), smoothstep(.68, .92, f) * uGlow); c *= mix(1.25 * uGlow, .25, smoothstep(6., 60., r)); gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment> }`,
      }),
    ),
  );
  murk.position.y = -5.5;
  A.add(murk);
  A.murk = murk.material.uniforms;
  A.onUpdate(dt => {
    A.murk.uT.value += dt;
  });
  // broken ring of great pillars, arches behind the Warden
  const pil = [];
  for (let i = 0; i < 11; i++) {
    const a = -2.7 + i * 0.54,
      r = 21;
    if (Math.abs(a) < 0.55) continue;
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r,
      H = 2 + ((i * 7) % 3);
    for (let k = 0; k < H; k++) pil.push(M4(x, -4 + k * 6.4, z, a + k * 0.1, 1.6));
    if (H < 4) pil.push(M4(x + 0.7, -4 + H * 6.4 - 0.3, z, a + 0.5, 1.6, 0.22, 0.25));
  }
  A.inst('d_pillar', pil);
  A.inst('h_arch', [M4(-8.6, -0.4, -17.6, 0.45, 2.6), M4(8.6, -0.4, -17.6, -0.45, 2.6), M4(0, -0.4, -19.4, 0, 3.1)]);
  const rock = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU + R() * 0.2;
    rock.push(M4(Math.sin(a) * 17, -1.9 - R() * 1, Math.cos(a) * 17, R() * 6, [1.6 + R() * 1.6, 1.4 + R(), 1.5 + R()]));
  }
  rocks(A, rock, { color: 0x4a4166 });
  // chains strung from above
  const linkG = new THREE.TorusGeometry(0.42, 0.12, 7, 14).scale(0.72, 1.15, 1),
    links = [];
  const chain = (a, b, sag) => {
    const d = a.distanceTo(b),
      n = Math.round(d / 0.72),
      q = new THREE.Quaternion(),
      p0 = V(0, 0, 0),
      p1 = V(0, 0, 0),
      at = (t, o) => o.lerpVectors(a, b, t).setY(lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * sag);
    for (let i = 0; i < n; i++) {
      at(i / n, p0);
      at((i + 1) / n, p1);
      q.setFromUnitVectors(V(0, 1, 0), p1.clone().sub(p0).normalize()).multiply(
        new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i % 2 ? Math.PI / 2 : 0),
      );
      links.push(new THREE.Matrix4().compose(p0.clone(), q, V(1, 1, 1)));
    }
  };
  chain(V(-19, 16, -9), V(-2, 24, -16), 5);
  chain(V(19, 16, -9), V(2, 24, -16), 5);
  chain(V(-20, 13, 3), V(-15, 0.3, -7.4), 1.2);
  chain(V(20, 13, 3), V(15, 0.3, -7.4), 1.2);
  chain(V(-15, 26, -12), V(-15.5, 6, -14), 0.5);
  chain(V(14, 26, -13), V(13.5, 9, -14), 0.5);
  const cm = stylize(new THREE.MeshStandardMaterial({ color: 0x3b3a4c, metalness: 0.5, roughness: 0.45 }), {
    kind: 'prop',
    keepRoughness: true,
    rim: 0.8,
  });
  const ch = own(new THREE.InstancedMesh(linkG, cm, links.length));
  links.forEach((m, i) => ch.setMatrixAt(i, m));
  ch.castShadow = true;
  ch.computeBoundingSphere();
  A.add(ch);
  // the Windbell's twin, hanging silent overhead
  const great = new THREE.Group();
  great.position.set(0, 27, -17);
  const gb = own(
    mesh(
      bellGeo(6.5, 56),
      stylize(
        new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x6a5a86, metalness: 0.5, roughness: 0.45 }),
        { kind: 'prop', keepRoughness: true, rim: 0.9 },
      ),
    ),
  );
  gb.position.y = -9.7;
  great.add(gb);
  A.add(great);
  A.great = great;
  A.sway = 0.02;
  A.onUpdate((dt, t) => {
    great.rotation.z = A.sway * Math.sin(t * 1.1);
    great.rotation.x = A.sway * 0.6 * Math.sin(t * 0.8);
  });
  // floating rubble
  const deb = own(
      new THREE.InstancedMesh(rockGeometry(3, { size: 1, squash: 0.8 }), createRockMaterial({ color: 0x5a5078 }), 46),
    ),
    D = Array.from({ length: 46 }, () => ({
      a: R() * TAU,
      r: 14 + R() * 20,
      y: -2 + R() * 14,
      s: 0.16 + R() ** 3 * 1.5,
      w: 0.02 + R() * 0.05,
      p: R() * 6,
    }));
  const m = new THREE.Matrix4(),
    e = new THREE.Euler(),
    q = new THREE.Quaternion(),
    pp = V(0, 0, 0),
    ss = V(0, 0, 0);
  A.storm = 1;
  deb.frustumCulled = false;
  A.add(deb);
  let da = 0;
  A.onUpdate((dt, t) => {
    da += dt * A.storm;
    D.forEach((d, i) => {
      const a = d.a + da * d.w;
      pp.set(Math.sin(a) * d.r, d.y + Math.sin(t * 0.6 + d.p) * 0.4 + (A.storm - 1) * 0.6, Math.cos(a) * d.r);
      if (pp.z > 11 && Math.abs(pp.x) < 12) pp.y -= 12;
      e.set(da * d.w * 6 + d.p, da * d.w * 9, d.p);
      deb.setMatrixAt(i, m.compose(pp, q.setFromEuler(e), ss.setScalar(d.s)));
    });
    deb.instanceMatrix.needsUpdate = true;
  });
  A.pointLight(0xb04bff, 60, 30, V(8.5, 3.2, -4.5), 0.1);
  A.pointLight(0xffa050, 95, 24, V(-7.4, 3.4, -3.4), 0.14);
  const sunkLight = A.lights[0];
  // braziers behind the party: the last warm thing down here
  const bz = own(
    new THREE.LatheGeometry(
      [
        [0, 0.05],
        [0.62, 0.05],
        [0.5, 0.2],
        [0.2, 0.34],
        [0.16, 0.95],
        [0.3, 1.12],
        [0.72, 1.34],
        [0.82, 1.62],
        [0.74, 1.66],
        [0.6, 1.44],
        [0, 1.36],
      ].map(q => new THREE.Vector2(...q)),
      10,
    ),
  );
  paint(bz, (p, n, c) =>
    mix3(
      c,
      [
        [0, '#2a2430'],
        [0.6, '#7a5226'],
        [1, '#e9b44c'],
      ],
      p.y / 1.7 + noise3(p.x * 5, p.y * 5, p.z * 5) * 0.12,
    ),
  );
  const BZ = [
      [-9.4, -5.2],
      [-4.4, -10.2],
      [-14, -1.6],
      [-13.2, 7.8],
    ],
    bi = own(new THREE.InstancedMesh(bz, brassMat(), BZ.length));
  BZ.forEach(([x, z], i) => bi.setMatrixAt(i, M4(x, 0, z, i, 1.15)));
  bi.castShadow = true;
  bi.computeBoundingSphere();
  A.add(bi);
  A.fires = BZ.map(([x, z]) => ['torch_fire', V(x, 1.75, z), { scale: 2.1 }]);
  A.braziers = bi;
  const cx = stylize(
    new THREE.MeshStandardMaterial({ color: 0x2fb9c4, emissive: 0x1fb6c8, emissiveIntensity: 1.2, roughness: 0.25 }),
    { kind: 'prop', keepRoughness: true, rim: 1.2 },
  );
  for (const [x, z, k] of [
    [-15.6, -7.6, 1.5],
    [-10.4, -13.4, 1.25],
    [-16.4, 6.5, 1.3],
  ])
    for (let i = 0; i < 5; i++) {
      const c = own(mesh(crystalGeometry(i + 2, { size: k * (1 - i * 0.13) }), cx));
      c.position.set(x + (R() - 0.5) * 1.7 * k, -0.4, z + (R() - 0.5) * 1.5 * k);
      c.rotation.set((R() - 0.5) * 0.8, R() * 6, (R() - 0.5) * 0.8);
      A.add(c);
    }
  // a well of darkness behind the Warden, so his fire is the brightest thing there
  const dark = own(
    new THREE.Mesh(
      new THREE.PlaneGeometry(46, 40),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: { uT: { value: 0 } },
        vertexShader:
          'varying vec2 p; void main(){ p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'uniform float uT; varying vec2 p; void main(){ float a = atan(p.x, p.y), r = length(p) + .06 * sin(a * 5. + uT * .4) + .04 * sin(a * 9. - uT * .6); gl_FragColor = vec4(.012, .006, .03, .93 * smoothstep(1., .35, r)); }',
      }),
    ),
  );
  dark.position.set(15, 9, -15.5);
  dark.rotation.y = -0.45;
  dark.renderOrder = -5;
  A.add(dark);
  A.onUpdate((dt, t) => {
    dark.material.uniforms.uT.value = t;
  });
  // the Warden stands off the dais on its own broken shelf, waist deep in Murk. crack(0..2) moves the floor to its phase state
  A.level = 0;
  for (const p of plates) {
    p.userData.y = 0;
    p.userData.r0 = p.rotation.clone();
  }
  A.crack = async (lv, sec = 1.6) => {
    A.level = lv;
    const S = plates.map(p => {
      const c = p.userData.c,
        edge = p.userData.r,
        keep = Math.abs(c.x) < 8 && Math.abs(c.z) < 6;
      let y = 0,
        tx = 0,
        tz = 0;
      const o = p.userData.o;
      if (lv >= 1 && edge > 11.7) {
        y = o < 0.4 ? -9 : -0.25 - o * 0.8;
        tx = (o - 0.5) * 0.12;
        tz = (((p.userData.o * 7) % 1) - 0.5) * 0.12;
      }
      if (lv >= 2) {
        if (edge > 11.7) y = o < 0.78 ? -11 : -1.2;
        else if (edge > 7) {
          y = keep ? -0.02 - o * 0.05 : o < 0.45 ? -10 : -0.3 - o * 0.6;
          tx = keep ? 0 : (o - 0.5) * 0.16;
        }
      }
      return { p, y0: p.position.y, y, tx, tz, rx: p.rotation.x, rz: p.rotation.z, d: o * 0.4 };
    });
    A.inlay[2].visible = lv < 2;
    const g0 = A.murk.uGlow.value,
      g1 = [1, 1.6, 2.3][lv];
    await tween(sec, t => {
      A.murk.uGlow.value = lerp(g0, g1, t);
      sunkLight.base = [60, 85, 120][lv];
      for (const s of S) {
        const k = clamp((t - s.d) / 0.6),
          f = s.y < -2 ? k * k * k : 1 - (1 - k) ** 3;
        s.p.position.y = lerp(s.y0, s.y, f);
        s.p.rotation.x = lerp(s.rx, s.tx, f);
        s.p.rotation.z = lerp(s.rz, s.tz, f);
        s.p.visible = s.p.position.y > -8;
      }
    });
  };
  A.reset = () => {
    A.level = 0;
    A.storm = 1;
    A.sway = 0.02;
    A.murk.uGlow.value = 1;
    sunkLight.base = 60;
    A.inlay.forEach(i => (i.visible = true));
    for (const p of plates) {
      p.position.y = 0;
      p.rotation.set(0, 0, 0);
      p.visible = true;
    }
  };
  return A;
}
const BUILD = { meadow, sky, undercroft, boss },
  cache = new Map();
/** Arenas are built once and kept (three keeps their compiled shaders); actors never stay in them. */
export function getArena(id) {
  if (!BUILD[id]) id = 'meadow';
  let a = cache.get(id);
  if (!a) {
    a = BUILD[id]();
    cache.set(id, a);
    if (cache.size > 2) {
      const [k, o] = cache.entries().next().value;
      o.dispose();
      cache.delete(k);
    }
  } else {
    cache.delete(id);
    cache.set(id, a);
  }
  a.reset();
  return a;
}
/** forget arenas that this zone cannot use */
export function dropArenas(keep) {
  for (const [k, a] of cache)
    if (!keep.includes(k)) {
      a.dispose();
      cache.delete(k);
    }
}
