// The Ashmother's nest, and the two embers that were stolen out of it. Drawn from code; used on the tower, on the title and in the ending.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp, lerp } from '../core/ctx.js';
import { stylize } from '../gfx/materials.js';
import { halo } from './field/parts.js';

const TAU = Math.PI * 2;
/** The same scatter every time, so that the nest looks alike wherever it stands */
function dice(seed) {
  let s = seed;
  return (a = 0, b = 1) => {
    s = (s * 16807) % 2147483647;
    return a + ((s - 1) / 2147483646) * (b - a);
  };
}
function painted(g, low, high) {
  const p = g.attributes.position,
    c = new Float32Array(p.count * 3),
    a = new THREE.Color(low),
    b = new THREE.Color(high),
    k = new THREE.Color();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  for (let i = 0; i < p.count; i++) {
    k.copy(a).lerp(b, clamp((p.getY(i) - min.y) / Math.max(0.01, max.y - min.y)));
    c.set([k.r, k.g, k.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
const WOOD = [
  ['#3d2418', '#8a5a38'],
  ['#4a2d1d', '#a87446'],
  ['#35241f', '#75503c'],
  ['#5a3a22', '#c49660'],
];

/** r: how far out the branches reach. inner: the radius left clear in the middle, where Bram can walk */
export class Nest {
  constructor({ r = 5.4, inner = 3.5, h = 2.3 } = {}) {
    const R = dice(77),
      parts = [],
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0);
    this.root = new THREE.Group();
    const mid = (r + inner) / 2,
      half = (r - inner) / 2;
    for (let i = 0; i < 130; i++) {
      // each branch lies along the ring, a little in or out of it
      const a = R(0, TAU),
        t = R(),
        rr = mid + half * 0.8 * (t - 0.5) * 2,
        y = h * (1 - Math.abs(t - 0.42) * 1.5) * R(0.35, 1),
        long = R(1.1, 2.1) * (r / 5.4) * 1.5,
        thick = R(0.07, 0.17) * (r / 5.4) ** 0.5;
      const g = new THREE.CylinderGeometry(thick * 0.45, thick, long, 5, 1);
      const along = a + Math.PI / 2 + R(-0.42, 0.42);
      q.setFromUnitVectors(up, new THREE.Vector3(Math.cos(along), R(-0.16, 0.3), Math.sin(along)).normalize());
      m.compose(
        new THREE.Vector3(Math.cos(a) * rr, Math.max(0.12, y), Math.sin(a) * rr),
        q,
        new THREE.Vector3(1, 1, 1),
      );
      parts.push(painted(g.applyMatrix4(m), ...WOOD[i % 4]));
    }
    // the bulk under the branches, so that no light shows through
    const core = new THREE.TorusGeometry(mid, half * 0.72, 7, 40);
    core.rotateX(Math.PI / 2);
    core.scale(1, 0.62, 1);
    core.translate(0, h * 0.32, 0);
    parts.push(painted(core, '#2b1a14', '#6d4a30'));
    // straw in the middle, and the stone bowl the fire sits in
    const straw = new THREE.CylinderGeometry(inner + half * 0.6, inner + half * 0.6, 0.1, 30, 1);
    straw.translate(0, 0.06, 0);
    parts.push(painted(straw, '#9a6c34', '#d9a858'));
    for (let i = 0; i < 40; i++) {
      const a = R(0, TAU),
        d = Math.sqrt(R()) * inner,
        g = new THREE.BoxGeometry(R(0.5, 1.1), 0.05, 0.07);
      g.rotateY(R(0, 3.1));
      g.translate(Math.cos(a) * d, 0.13 + R(0, 0.04), Math.sin(a) * d);
      parts.push(painted(g, '#b98340', '#ffd98a'));
    }
    const k = (this.k = inner / 3.5);
    const bowl = new THREE.LatheGeometry(
      [
        [0.001, 0.3],
        [0.7, 0.34],
        [0.98, 0.62],
        [1.16, 0.64],
        [1.22, 0.46],
        [1.0, 0.1],
        [0.9, 0],
      ].map(p => new THREE.Vector2(p[0] * k, p[1] * k)),
      16,
    );
    parts.push(painted(bowl, '#4b3a44', '#b59a94'));
    const mat = stylize(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
      {
        kind: 'prop',
      },
    );
    const body = new THREE.Mesh(mergeGeometries(parts.map(g => (g.computeVertexNormals(), g))), mat);
    body.castShadow = body.receiveShadow = true;
    this.root.add(body);
    this.fire = new Blaze(k);
    this.fire.root.position.y = 0.5 * k;
    this.root.add(this.fire.root);
  }
  /** level: 0 cold, 1 alight */
  update(dt, level) {
    this.fire.update(dt, level);
  }
}

/** Flames from nothing at all to the height of a house */
export class Blaze {
  constructor(size = 1) {
    this.root = new THREE.Group();
    this.level = this.t = 0;
    this.size = size;
    this.tongues = [0, 1, 2, 3, 4, 5].map(i => {
      const g = new THREE.SphereGeometry(0.5, 12, 12),
        p = g.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const y = p.getY(j) + 0.5,
          w = Math.sin(Math.PI * Math.min(1, y * 0.86 + 0.14) ** 0.7) * 1.05;
        p.setXYZ(j, p.getX(j) * w, y * 1.7, p.getZ(j) * w);
      }
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color([0xff6a1e, 0xff8a24, 0xffb13a][i % 3]).multiplyScalar(1.5),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const o = new THREE.Mesh(g, mat);
      o.userData.noDetail = o.userData.noCollide = true;
      const a = (i / 5) * TAU,
        d = i ? 0.42 : 0;
      o.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      this.root.add(o);
      return o;
    });
    this.glow = halo(0xff8a2e, 7, 0);
    this.glow.position.y = 1;
    this.root.add(this.glow);
    this.root.scale.setScalar(size);
  }
  update(dt, level) {
    this.t += dt;
    this.level = damp(this.level, level, 2.2, dt);
    const l = this.level,
      t = this.t;
    this.root.visible = l > 0.02;
    if (!this.root.visible) return;
    this.tongues.forEach((o, i) => {
      const f = 0.8 + 0.2 * Math.sin(t * (7 + i * 1.3) + i * 2) + 0.12 * Math.sin(t * 17 + i);
      o.scale.set(lerp(0.35, i ? 0.8 : 1.3, l), lerp(0.25, i ? 1.5 : 2.6, l) * f, lerp(0.35, i ? 0.8 : 1.3, l));
      o.rotation.set(Math.sin(t * 2.4 + i) * 0.12, t * 0.8 + i, Math.cos(t * 2 + i) * 0.12);
    });
    this.glow.material.opacity = (0.35 + Math.sin(t * 9) * 0.04) * l;
  }
}

/** One of the two embers: a coal with a fire asleep inside it. About 1.3 tall */
export function emberModel(color = 0xff8a2e) {
  const g = new THREE.Group(),
    R = dice(Math.round(new THREE.Color(color).getHex() % 900) + 5),
    shell = new THREE.MeshStandardMaterial({ color: 0x46303a, roughness: 0.8, flatShading: true }),
    hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.5) });
  const core = new THREE.IcosahedronGeometry(0.5, 2);
  core.scale(1, 1.25, 1);
  g.add(new THREE.Mesh(core, hot));
  // plates of cooled crust, with the light showing between them
  for (let i = 0; i < 15; i++) {
    const y = 1 - (i / 14) * 2,
      a = i * 2.4,
      w = Math.sqrt(1 - y * y),
      n = new THREE.Vector3(Math.cos(a) * w, y, Math.sin(a) * w),
      o = new THREE.Mesh(new THREE.DodecahedronGeometry(R(0.19, 0.25), 0), shell);
    o.scale.z = 0.45;
    o.position.copy(n).multiplyScalar(0.5);
    o.position.y *= 1.25;
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    o.castShadow = true;
    g.add(o);
  }
  g.userData.hot = hot;
  return g;
}
