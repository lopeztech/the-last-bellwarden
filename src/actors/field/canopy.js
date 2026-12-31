// OWNER: field team. The Windbell: a little bell that opens into a ribbed, glowing canopy.
import * as THREE from 'three';
import { G, clamp, damp, lerp } from '../../core/ctx.js';
import { stylize } from '../../gfx/materials.js';
import { Parts, C, lathe, torus, ball, cyl, bellProfile, halo } from './parts.js';
export class Canopy {
  constructor() {
    this.root = new THREE.Group();
    this.root.visible = false;
    this.root.userData.noCollide = true;
    this.top = new THREE.Group();
    this.root.add(this.top);
    this.k = 0;
    this.v = 0;
    const N = 8,
      seg = 6,
      rings = 7,
      pos = [],
      col = [],
      idx = [],
      a = new THREE.Color(0x49d8dc),
      b = new THREE.Color(0xfff0cf),
      dk = new THREE.Color(0x1d8fae),
      c = new THREE.Color();
    for (let j = 0; j <= rings; j++)
      for (let i = 0; i <= N * seg; i++) {
        const th = (i / (N * seg)) * Math.PI * 2,
          u = (i % seg) / seg,
          bulge = Math.sin(u * Math.PI),
          v = j / rings,
          r = 1.42 * Math.sin(v * 1.38) * (1 + 0.05 * bulge * v),
          y = 0.95 * Math.cos(v * 1.45) + bulge * 0.07 * v + (j === rings ? 0.1 * bulge - 0.02 : 0);
        pos.push(Math.cos(th) * r, y, Math.sin(th) * r);
        const g = Math.floor((i % (N * seg)) / seg) % 2;
        c.copy(g ? b : a).lerp(dk, (g ? 0.12 : 0.5) * (1 - v));
        if (v > 0.83) c.set(0xffd777);
        c.multiplyScalar(0.82 + 0.25 * bulge);
        col.push(c.r, c.g, c.b);
      }
    const W = N * seg + 1;
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < N * seg; i++) {
        const p = j * W + i;
        idx.push(p, p + 1, p + W, p + 1, p + W + 1, p + W);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.mat = stylize(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        emissive: 0x1f7f8a,
        emissiveIntensity: 0.55,
      }),
      { kind: 'prop', rim: 0.8 },
    );
    const m = new THREE.Mesh(g, this.mat);
    m.castShadow = true;
    this.top.add(m);
    const p = new Parts();
    p.add(lathe(bellProfile(0.2, 0.34), 14), { mat: 'brass', color: 0xffe08a, low: 0xb0702a, pos: [0, 0.92, 0] })
      .add(torus(0.06, 0.022, 5, 10), { mat: 'brass', color: C.brass, pos: [0, 1.3, 0] })
      .add(ball(0.11, 8, 6), { mat: 'glow', color: 0xd8fffb, low: 0x59e6ea, pos: [0, 0.9, 0] });
    for (let i = 0; i < N; i++) {
      const q = (i / N) * Math.PI * 2;
      p.add(ball(0.055, 6, 5), { mat: 'brass', color: 0xffe9a8, pos: [Math.cos(q) * 1.4, 0.1, Math.sin(q) * 1.4] });
    }
    this.top.add(p.build());
    const s = new Parts();
    for (const [x, z] of [
      [1.05, 0.85],
      [-1.05, 0.85],
      [1.05, -0.85],
      [-1.05, -0.85],
    ]) {
      const hx = Math.sign(x) * 0.42,
        hy = -1.02,
        L = Math.hypot(x - hx, 0.1 - hy, z),
        g2 = cyl(0.014, 0.014, L, 4),
        mid = [(x + hx) / 2, (0.1 + hy) / 2, z / 2],
        q = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(x - hx, 0.1 - hy, z).normalize(),
        ),
        e = new THREE.Euler().setFromQuaternion(q);
      s.add(g2, { color: 0xfff0cf, low: 0xe9c391, pos: mid, rot: [e.x, e.y, e.z] });
    }
    this.strings = s.build({ shadow: false });
    this.top.add(this.strings);
    this.halo = halo(0x3fd0dc, 4.4, 0);
    this.halo.position.y = 0.3;
    this.top.add(this.halo);
    this.top.position.y = 3.12;
    this.sw = 0;
  }
  update(dt, open, speed, lifted) {
    const t = G.time.now;
    this.v += ((open ? 1 : 0) - this.k) * (open ? 260 : 420) * dt - this.v * (open ? 15 : 34) * dt;
    this.k = Math.max(0, this.k + this.v * dt);
    const k = this.k;
    this.root.visible = k > 0.03;
    if (!this.root.visible) return;
    const puff = lifted ? Math.sin(t * 13) * 0.025 : Math.sin(t * 5) * 0.014;
    this.top.scale.set(
      Math.max(0.02, k * (1 + puff)),
      Math.max(0.05, lerp(1.5, 1, clamp(k)) * clamp(k * 1.6) * (1 - puff)),
      Math.max(0.02, k * (1 + puff)),
    );
    this.sw = damp(this.sw, clamp(speed / 9) * 0.2, 4, dt);
    this.top.rotation.x = -this.sw * 0.6 + Math.sin(t * 1.9) * 0.05;
    this.top.rotation.z = Math.sin(t * 1.4) * 0.07;
    this.top.position.y = 3.12 + Math.sin(t * 2.3) * 0.05;
    this.halo.material.opacity = clamp(k) * (0.26 + (lifted ? 0.16 : 0) + Math.sin(t * 3) * 0.04);
    this.mat.emissiveIntensity = 0.5 + (lifted ? 0.45 : 0) + Math.sin(t * 3) * 0.08;
  }
}
