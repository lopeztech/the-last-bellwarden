// OWNER: UI/story team. The cliff, the nest and the far islands: live backdrop of the title and stage of the ending.
import * as THREE from 'three';
import { G, lerp, clamp, smooth } from '../core/ctx.js';
import { createMurk, createDistantIslands, createClouds } from '../gfx/index.js';
import { createTerrainMaterial, createRockMaterial, rockGeometry } from '../gfx/terrain.js';
import { createGrass, createTrees } from '../gfx/foliage.js';
import { createActor } from '../actors/character.js';
import { TOP, RIDE } from '../actors/field/toast.js';
import { Nest } from '../actors/nest.js';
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
export class Diorama {
  /** @type {any} */
  held;
  constructor({ preset = 'title', ending = false } = /** @type {any} */ ({})) {
    this.scene = new THREE.Scene();
    this.actors = [];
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
    this.nest = new Nest({ r: 4.1, inner: 2.5, h: 2 });
    this.nest.root.position.set(6.5, topY(6.5, -3.5) - 0.1, -3.5);
    S.add(this.nest.root);
    this.warm = 0; // how much fire is in it
    const M = (this.mother = this.add('mother_dragon', 0, 0, 0, { clip: 'Glide' }));
    M.root.position.y = 30;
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
    if (!ending) {
      const h = (this.hero = createActor('knight'));
      h.root.position.set(0.7, topY(0.7, -1.6), -1.6);
      h.root.rotation.y = Math.PI - 0.5;
      h.play('Idle');
      S.add(h.root);
      this.actors.push(h);
      const t = (this.toast = this.add('baby_dragon', 0.7, -1.6, h.root.rotation.y, { clip: 'Ride' }));
      t.speed = 0.3;
      t.root.scale.setScalar(RIDE);
    }
    this.round(0);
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
  /** on the title she circles far off, behind the islands, still looking */
  round(dt) {
    const a = (this.ra = (this.ra ?? 0.9) + dt * 0.11),
      r = this.mother.root;
    const x = 16 + Math.cos(a) * 34,
      z = -62 + Math.sin(a) * 20,
      y = 17 + Math.sin(a * 2) * 5;
    r.rotation.set(0, Math.atan2(-Math.sin(a) * 34, Math.cos(a) * 20), -0.3, 'YXZ');
    r.position.set(x, y, z);
  }
  /** title camera: slow drift. Upright ones come close to Leo and Toast, who look round, and wide ones leave the left for the logotype */
  frame(dt) {
    const a = innerWidth / innerHeight,
      wide = clamp((a - 0.8) / 0.95),
      t = this.t;
    const px = lerp(2.3, -2.4, wide) + Math.sin(t * 0.055) * lerp(0.5, 0.9, wide),
      py = lerp(2.5, 2.5, wide) + Math.sin(t * 0.083) * 0.28,
      pz = lerp(7.4, 11.6, wide) + Math.sin(t * 0.04) * 0.7;
    this.cam.position.set(px, py, pz);
    this.cam.lookAt(lerp(0.9, 1.2, wide) + Math.sin(t * 0.047) * 0.25, lerp(2.9, 4.7, wide), -8);
    this.cam.fov = lerp(52, 41, wide);
    if (this.hero) this.hero.root.rotation.y = this.toast.root.rotation.y = lerp(0.1, Math.PI - 0.5, wide);
    this.cam.aspect = a;
    this.cam.updateProjectionMatrix();
  }
  update(dt) {
    this.t += dt;
    for (const a of this.actors) a.update(dt);
    if (!this.held) {
      this.frame(dt);
      this.round(dt);
      const head = this.hero?.head;
      if (head) {
        head.updateWorldMatrix(true, false);
        head.localToWorld(this.toast.root.position.set(0, TOP, -0.08));
      }
    }
    this.nest.update(dt, this.warm);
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
