// OWNER: UI/story team. The cliff, the Great Bell and the far islands: live backdrop of the title and stage of the ending.
import * as THREE from 'three';
import { G, lerp, clamp, smooth } from '../core/ctx.js';
import { createMurk, createDistantIslands, createClouds } from '../gfx/index.js';
import { createTerrainMaterial, createRockMaterial, rockGeometry } from '../gfx/terrain.js';
import { createGrass, createTrees } from '../gfx/foliage.js';
import { createActor } from '../actors/character.js';
import { bellModel } from './stage.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const edge = a => 15.5 + Math.sin(a * 3 + 0.6) * 1.7 + Math.sin(a * 7 + 2) * 0.7 + Math.sin(a * 13) * 0.25;
const topY = (x, z) => {
  const d = Math.hypot(x, z);
  return (
    0.55 * Math.sin(x * 0.16 + 1) * Math.cos(z * 0.19) +
    0.35 * Math.sin(x * 0.33 - z * 0.21) +
    smooth(6, 0, Math.hypot(x - 6.5, z + 3.5)) * 0.7 -
    smooth(11, 17, d) * 0.9
  );
};
function cliff() {
  const g = new THREE.Group(),
    seg = 72,
    rings = 26;
  {
    const P = [],
      S = [],
      I = [];
    for (let j = 0; j <= rings; j++)
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2,
          r = (edge(a) * j) / rings,
          x = Math.cos(a) * r,
          z = Math.sin(a) * r;
        P.push(x, topY(x, z), z);
        const path = clamp(
            smooth(1.7, 0.5, Math.abs(x - 3.2 - Math.sin(z * 0.3) * 1.3 - z * 0.12) + Math.max(0, -z - 2.5) * 2) +
              smooth(5, 3.3, Math.hypot(x - 6.5, z + 3.5)) +
              smooth(2.6, 1.2, Math.hypot(x - 0.7, z + 1.8)),
            0,
            1,
          ),
          rk = smooth(0.9, 1, j / rings) * 0.8;
        S.push(Math.max(0, 1 - path - rk), path * (1 - rk), rk, 0);
      }
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < seg; i++) {
        const a = j * seg + i,
          b = j * seg + ((i + 1) % seg);
        I.push(a, b, a + seg, b, b + seg, a + seg);
      }
    const t = new THREE.BufferGeometry();
    t.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    t.setAttribute('splat', new THREE.Float32BufferAttribute(S, 4));
    t.setIndex(I);
    t.computeVertexNormals();
    if (t.attributes.normal.getY(0) < 0) {
      t.index.array.reverse();
      t.computeVertexNormals();
    }
    const m = new THREE.Mesh(t, createTerrainMaterial());
    m.receiveShadow = true;
    g.add(m);
  }
  {
    const prof = [
        [1, 0],
        [1.02, -0.8],
        [0.93, -2],
        [0.97, -3.4],
        [0.8, -6],
        [0.76, -9],
        [0.5, -14],
        [0.3, -20],
        [0.06, -27],
      ],
      P = [],
      I = [];
    prof.forEach(([k, y], j) => {
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2,
          r = edge(a) * k * (1 + (j > 1 ? 0.09 * Math.sin(i * 1.7 + j * 2.3) + 0.05 * Math.sin(i * 0.5 + j) : 0)),
          x = Math.cos(a) * r,
          z = Math.sin(a) * r;
        P.push(x, (j < 2 ? topY(x, z) : 0) + y, z);
      }
    });
    for (let j = 0; j < prof.length - 1; j++)
      for (let i = 0; i < seg; i++) {
        const a = j * seg + i,
          b = j * seg + ((i + 1) % seg);
        I.push(a, b, a + seg, b, b + seg, a + seg);
      }
    let t = new THREE.BufferGeometry();
    t.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    t.setIndex(I);
    t = t.toNonIndexed();
    t.computeVertexNormals();
    const mt = createRockMaterial({ color: 0xa88a78 });
    mt.side = THREE.DoubleSide;
    g.add(new THREE.Mesh(t, mt));
  }
  return g;
}
/** profile radius of the bell at height y (0..1) */
const R = [
  [0, 0.565],
  [0.07, 0.53],
  [0.17, 0.45],
  [0.32, 0.385],
  [0.5, 0.345],
  [0.7, 0.325],
  [0.82, 0.31],
  [0.91, 0.275],
  [0.97, 0.2],
];
const rad = y => {
  for (let i = 0; i < R.length - 1; i++)
    if (y <= R[i + 1][0]) return lerp(R[i][1], R[i + 1][1], (y - R[i][0]) / (R[i + 1][0] - R[i][0]));
  return 0.2;
};
export function greatBell() {
  const b = bellModel(0xf0b856, 56),
    pts = [
      [0.86, 0.02, 0.004],
      [0.74, -0.07, 0.016],
      [0.62, 0.06, 0.024],
      [0.5, -0.05, 0.03],
      [0.36, 0.07, 0.036],
      [0.22, -0.02, 0.042],
      [0.1, 0.1, 0.05],
      [0.005, 0.05, 0.06],
    ],
    P = [],
    I = [];
  const sub = [];
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < 6; k++) {
      const t = k / 6;
      sub.push([
        lerp(pts[i][0], pts[i + 1][0], t),
        lerp(pts[i][1], pts[i + 1][1], t) * 2.1,
        lerp(pts[i][2], pts[i + 1][2], t),
      ]);
    }
  sub.forEach(([y, a, w], i) => {
    const r = rad(y) + 0.017,
      q = (w * 0.72) / r;
    for (const s of [-1, 1]) P.push(Math.sin(a + s * q * 0.5) * r, y, Math.cos(a + s * q * 0.5) * r);
    if (i) {
      const k = i * 2;
      I.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  const m = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x5fe3e0).multiplyScalar(1.5),
    side: THREE.DoubleSide,
  });
  m.toneMapped = false;
  const c = new THREE.Mesh(g, m);
  c.name = 'crack';
  b.add(c);
  b.userData.crack = c;
  return b;
}
function gantry() {
  const g = new THREE.Group(),
    stone = new THREE.MeshStandardMaterial({ color: 0xb9a99c, roughness: 1, flatShading: true }),
    wood = new THREE.MeshStandardMaterial({ color: 0x7a4a30, roughness: 1, flatShading: true }),
    brass = new THREE.MeshStandardMaterial({ color: 0xe0a640, roughness: 0.5, flatShading: true });
  const box = (w, h, d, x, y, z, m, rz = 0) => {
    const q = new THREE.BoxGeometry(w, h, d, 1, 3, 1),
      p = q.attributes.position;
    for (let i = 0; i < p.count; i++)
      p.setXYZ(
        i,
        p.getX(i) * (1 + Math.sin(i * 3.1 + x) * 0.035),
        p.getY(i),
        p.getZ(i) * (1 + Math.cos(i * 2.3 + x) * 0.035),
      );
    q.computeVertexNormals();
    const o = new THREE.Mesh(q, m);
    o.position.set(x, y, z);
    o.rotation.z = rz;
    o.castShadow = o.receiveShadow = true;
    g.add(o);
    return o;
  };
  for (const s of [-1, 1]) {
    box(2.1, 0.9, 2.4, s * 4, 0.35, 0, stone);
    box(1.6, 1.5, 1.9, s * 4, 1.5, 0, stone);
    box(0.78, 7.4, 0.78, s * 3.9, 5.6, 0, wood, s * 0.045);
    box(0.95, 0.3, 0.95, s * 4.02, 2.4, 0, brass);
    box(0.95, 0.3, 0.95, s * 3.75, 8.6, 0, brass);
    box(0.45, 3.2, 0.45, s * 2.65, 8.1, 0, wood, s * 0.82);
  }
  box(10.4, 0.85, 1, 0, 9.5, 0, wood);
  box(8.6, 0.5, 0.8, 0, 10.2, 0, wood);
  for (const s of [-1, 1]) {
    const r = box(
      6.3,
      0.28,
      3,
      s * 2.75,
      11.35,
      0,
      new THREE.MeshStandardMaterial({ color: 0x3d7fa6, roughness: 1, flatShading: true }),
      -s * 0.42,
    );
    r.name = 'roof';
  }
  const f = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), brass);
  f.position.set(0, 13.1, 0);
  f.castShadow = true;
  g.add(f);
  return g;
}
export class Diorama {
  constructor({ preset = 'title', ending = false } = {}) {
    this.scene = new THREE.Scene();
    this.preset = preset;
    this.cam = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.3, 1400);
    this.t = 0;
    const S = this.scene;
    S.add(cliff());
    S.add((this.murk = createMurk({ level: -30 })));
    S.add(
      (this.islands = createDistantIslands({
        seed: 11,
        count: 20,
        radius: 330,
        level: ending ? -34 : -26,
        spread: 2.2,
      })),
    );
    S.add(createClouds({ seed: 8, count: 24, radius: 230, inner: 70, y: [-24, 20], size: [16, 40], opacity: 0.85 }));
    const G1 = gantry();
    G1.position.set(6.5, topY(6.5, -3.5) - 0.1, -3.5);
    G1.rotation.y = -0.28;
    S.add(G1);
    this.gantry = G1;
    const B = (this.bell = greatBell());
    B.scale.setScalar(5.3);
    const hang = (this.hang = new THREE.Group());
    hang.position.y = 9.1;
    B.position.y = -5.75;
    hang.add(B);
    G1.add(hang);
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6),
      new THREE.MeshStandardMaterial({ color: 0xd8c090, roughness: 1 }),
    );
    rope.position.y = -0.28;
    rope.scale.setScalar(1 / 5.3);
    rope.position.set(0, -0.3, 0);
    B.userData.clapper.add(rope);
    const fill = new THREE.DirectionalLight(0xffc9a0, 0.9);
    fill.position.set(-6, 5, 12);
    S.add(fill);
    const clear = (x, z) =>
      Math.hypot(x - 0.7, z + 1.8) < 1.7 ||
      Math.hypot(x - 6.5, z + 3.5) < 5.6 ||
      Math.abs(x - 3.2 - Math.sin(z * 0.3) * 1.3 - z * 0.12) < 1.5;
    try {
      S.add(
        createGrass({
          count: 15000,
          height: 0.5,
          flowers: 0.35,
          sample: q => {
            const a = q() * 6.283,
              d = Math.sqrt(q()) * (edge(a) - 0.7),
              x = Math.cos(a) * d,
              z = Math.sin(a) * d;
            return clear(x, z) ? null : { x, y: topY(x, z), z };
          },
        }),
      );
      S.add(
        createTrees('blossom', [
          { pos: V(-9.5, topY(-9.5, -5), -5), scale: 1.05, yaw: 0.6 },
          { pos: V(13.2, topY(13.2, 3) - 0.3, 2.4), scale: 0.8, yaw: 2 },
        ]),
      );
    } catch (e) {
      console.warn('diorama foliage', e.message);
    }
    for (const [x, z, s] of [
      [-3.4, -11.4, 1.1],
      [-5, -10.8, 0.7],
      [11.5, -8.6, 1.3],
      [-12, 1.5, 0.9],
      [2.2, -13.2, 0.6],
    ]) {
      const m = new THREE.Mesh(
        rockGeometry(Math.round(x * 7 + 90), { size: s }),
        createRockMaterial({ color: 0xa88a78 }),
      );
      m.position.set(x, topY(x, z) + s * 0.2, z);
      m.castShadow = true;
      S.add(m);
    }
    const put = (id, x, z, yaw, scale = 1) => {
      const p = G.assets.prop(id, { scale, pos: V(x, topY(x, z), z), yaw });
      S.add(p);
      return p;
    };
    put('h_lantern_standing', 2.2, -2.6, 0.4, 1);
    put('m_barrel', 11.2, -1.6, 0.3, 6);
    put('m_crate_A_big', 12.2, -2.6, 0.9, 5);
    this.actors = [];
    if (!ending) {
      const h = (this.hero = createActor('knight'));
      h.root.position.set(0.7, topY(0.7, -1.6), -1.6);
      h.root.rotation.y = Math.PI - 0.5;
      h.play('Idle');
      S.add(h.root);
      this.actors.push(h);
    }
    this.lamp = new THREE.PointLight(0xffb060, 18, 9, 2);
    this.lamp.position.set(2.2, topY(2.2, -2.6) + 1.3, -2.4);
    S.add(this.lamp);
    this.dust = [];
    this.frame(0);
  }
  ground(x, z) {
    return topY(x, z);
  }
  add(id, x, z, yaw, o = {}) {
    const a = createActor(id, o);
    a.root.position.set(x, topY(x, z), z);
    a.root.rotation.y = yaw;
    a.play(o.clip ?? 'Idle', { at: o.at ?? 0 });
    this.scene.add(a.root);
    this.actors.push(a);
    return a;
  }
  show() {
    G.gfx.setView(this.scene, this.cam, this.preset);
    G.gfx.setMurkLevel?.(-30);
    G.gfx.focusTarget = V(3, 1, -5);
  }
  /** title camera: slow drift. Portrait panes centre the bell, wide ones leave the left for the logotype */
  frame(dt) {
    const a = innerWidth / innerHeight,
      wide = clamp((a - 0.8) / 0.95),
      t = this.t;
    const px = lerp(4.6, -2.4, wide) + Math.sin(t * 0.055) * 0.9,
      py = lerp(3.8, 2.5, wide) + Math.sin(t * 0.083) * 0.28,
      pz = lerp(17.5, 11.6, wide) + Math.sin(t * 0.04) * 0.7;
    this.cam.position.set(px, py, pz);
    this.cam.lookAt(lerp(4.6, 1.2, wide) + Math.sin(t * 0.047) * 0.25, lerp(4.4, 4.7, wide), -8);
    this.cam.fov = lerp(52, 41, wide);
    this.cam.aspect = a;
    this.cam.updateProjectionMatrix();
  }
  update(dt) {
    this.t += dt;
    for (const a of this.actors) a.update(dt);
    if (!this.held) {
      this.frame(dt);
      this.hang.rotation.x = Math.sin(this.t * 0.9) * 0.018;
      this.bell.userData.clapper.rotation.x = Math.sin(this.t * 0.9 + 0.6) * 0.04;
    }
    const k = 0.8 + 0.2 * Math.sin(this.t * 1.4);
    this.bell.userData.crack.material.color.setRGB(0.25 * k, 1.35 * k, 1.35 * k);
    this.lamp.intensity = 16 + Math.sin(this.t * 11) * 1.2 + Math.sin(this.t * 7.3) * 1.5;
  }
  dispose() {
    G.gfx.focusTarget = null;
    for (const a of this.actors) a.dispose();
    this.scene.traverse(o => {
      if (o.isMesh && !o.name.startsWith('char') && o.geometry && !o.isSkinnedMesh) {
        if (o.isInstancedMesh) o.dispose();
      }
      o.dispose?.call?.(o);
    });
    G.gfx.releaseScene(this.scene);
    if (G.scene === this.scene) G.scene = null;
  }
}
