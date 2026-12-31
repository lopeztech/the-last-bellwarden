// A floating island: polar heightfield top (with 'splat'), a grass lip, and a craggy tapering underside.
import * as THREE from 'three';
import { clamp, lerp, smooth, noise2, fbm, polyDist } from './util.js';
const TAU = Math.PI * 2;
export class Island {
  /** R(theta)->radius, height(x,z)->y, paths:[{pts:[[x,z,y]],w}] used for the dirt splat, sand(x,z)->0..1, rockAt?(x,z) */
  constructor({
    id,
    cx,
    cz,
    R,
    height,
    segs = 160,
    rings = 48,
    depth = 26,
    seed = 1,
    paths = [],
    paved = [],
    sand,
    taper = 1.25,
    lip = 0.5,
    spikes = 14,
    rootScale = 1,
  }) {
    Object.assign(this, {
      id,
      cx,
      cz,
      R,
      height,
      segs,
      rings,
      depth,
      seed,
      paths,
      paved,
      sand,
      taper,
      lip,
      spikes,
      rootScale,
    });
    const S = segs,
      N = rings,
      P = (this.P = new Float32Array((N + 1) * S * 3));
    this.rad = new Float32Array(S + 1);
    for (let j = 0; j <= S; j++) this.rad[j] = R(((j % S) / S) * TAU);
    for (let i = 0; i <= N; i++)
      for (let j = 0; j < S; j++) {
        const r = this.rad[j] * Math.pow(i / N, 0.92),
          a = (j / S) * TAU,
          x = cx + Math.cos(a) * r,
          z = cz + Math.sin(a) * r,
          k = (i * S + j) * 3;
        P[k] = x;
        P[k + 2] = z;
        P[k + 1] = height(x, z);
      }
  }
  polar(x, z) {
    const dx = x - this.cx,
      dz = z - this.cz;
    let a = Math.atan2(dz, dx);
    if (a < 0) a += TAU;
    const f = (a / TAU) * this.segs,
      j = Math.min(this.segs - 1, Math.floor(f));
    return { r: Math.hypot(dx, dz), j, f: f - j, R: lerp(this.rad[j], this.rad[j + 1], f - j) };
  }
  /** 0 centre .. 1 rim, >1 outside */
  edge(x, z) {
    const p = this.polar(x, z);
    return p.r / p.R;
  }
  inside(x, z, margin = 0) {
    const p = this.polar(x, z);
    return p.r < p.R - margin;
  }
  /** exact height of the rendered triangle under x,z (null outside) */
  y(x, z) {
    const p = this.polar(x, z),
      u = p.r / p.R;
    if (u >= 0.9995) return u < 1.01 ? this.height(x, z) : null;
    const S = this.segs,
      N = this.rings,
      P = this.P;
    let i = Math.min(N - 1, Math.floor(Math.pow(u, 1 / 0.92) * N));
    for (const di of [0, 1, -1]) {
      const ii = i + di;
      if (ii < 0 || ii >= N) continue;
      const a = (ii * S + p.j) * 3,
        b = (ii * S + ((p.j + 1) % S)) * 3,
        c = a + S * 3,
        d = b + S * 3;
      for (const [q, r, s] of ii === 0
        ? [[a, c, d]]
        : [
            [a, c, d],
            [a, d, b],
          ]) {
        const x0 = P[q],
          z0 = P[q + 2],
          v0x = P[r] - x0,
          v0z = P[r + 2] - z0,
          v1x = P[s] - x0,
          v1z = P[s + 2] - z0,
          den = v0x * v1z - v1x * v0z;
        if (Math.abs(den) < 1e-9) continue;
        const px = x - x0,
          pz = z - z0,
          l1 = (px * v1z - v1x * pz) / den,
          l2 = (v0x * pz - px * v0z) / den;
        if (l1 >= -1e-3 && l2 >= -1e-3 && l1 + l2 <= 1.002)
          return P[q + 1] + (P[r + 1] - P[q + 1]) * l1 + (P[s + 1] - P[q + 1]) * l2;
      }
    }
    return this.height(x, z);
  }
  slope(x, z, e = 0.5) {
    const h = this.height;
    return Math.hypot(h(x + e, z) - h(x - e, z), h(x, z + e) - h(x, z - e)) / (2 * e);
  }
  /** [grass, path, rock, sand] */
  splat(x, z, slope) {
    const w = noise2(x * 0.45, z * 0.45, this.seed + 5) * 0.55 + noise2(x * 1.3, z * 1.3, this.seed + 9) * 0.25;
    let path = 0;
    for (const p of this.paths) {
      const d = polyDist(p.pts, x, z).d + w * 0.9;
      path = Math.max(path, 1 - smooth(p.w * 0.72, p.w * 1.18, d));
    }
    for (const p of this.paved)
      path = Math.max(path, (1 - smooth(p.r - 0.6, p.r + 0.5, Math.hypot(x - p.x, z - p.z) + w * 0.5)) * (p.k ?? 1));
    const s = slope ?? this.slope(x, z);
    let rock = smooth(0.78, 1.35, s + w * 0.25);
    path *= 1 - smooth(0.9, 1.4, s);
    let sand = clamp(this.sand?.(x, z) ?? 0) * (1 - rock);
    path *= 1 - sand;
    const e = this.edge(x, z);
    rock = Math.max(rock, smooth(0.975, 1.0, e + w * 0.02) * 0.35);
    const g = Math.max(0, 1 - path - rock - sand),
      t = g + path + rock + sand;
    return [g / t, path / t, rock / t, sand / t];
  }
  buildTop(material) {
    const { segs: S, rings: N, P } = this,
      extra = 3,
      n = (N + 1 + extra) * S,
      pos = new Float32Array(n * 3),
      spl = new Float32Array(n * 4);
    pos.set(P);
    this.rim = [];
    for (let e = 0; e < extra; e++)
      for (let j = 0; j < S; j++) {
        const a = (j / S) * TAU,
          k0 = (N * S + j) * 3,
          k = (N + 1 + e) * S + j,
          L = this.lip,
          hang = 0.75 + 0.55 * noise2(j * 0.9, 3, this.seed);
        const out = [L * 0.55, L * 0.7, L * -0.1][e],
          dn = [L * 0.35, L * (1.2 + hang * 0.5), L * (1.7 + hang * 1.1)][e];
        pos[k * 3] = P[k0] + Math.cos(a) * out;
        pos[k * 3 + 1] = P[k0 + 1] - dn;
        pos[k * 3 + 2] = P[k0 + 2] + Math.sin(a) * out;
        spl.set(e < 2 ? [0.95, 0, 0.05, 0] : [0.45, 0.55, 0, 0], k * 4);
        if (e === extra - 1) this.rim.push([pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]]);
      }
    const idx = [];
    for (let i = 0; i < N + extra; i++)
      for (let j = 0; j < S; j++) {
        const a = i * S + j,
          b = i * S + ((j + 1) % S),
          c = a + S,
          d = b + S;
        if (i > 0) idx.push(a, b, d);
        idx.push(a, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('splat', new THREE.BufferAttribute(spl, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nn = g.attributes.normal;
    for (let i = 0; i <= N; i++)
      for (let j = 0; j < S; j++) {
        const k = i * S + j;
        if (i === 0 && j) {
          spl.copyWithin(k * 4, 0, 4);
          continue;
        }
        const ny = Math.max(0.12, i === N ? nn.getY(k - S) : nn.getY(k));
        spl.set(this.splat(P[k * 3], P[k * 3 + 2], Math.sqrt(1 - ny * ny) / ny), k * 4);
      }
    // weld the centre fan
    const na = g.attributes.normal;
    let x = 0,
      y = 0,
      z = 0;
    for (let j = 0; j < S; j++) {
      x += na.getX(j);
      y += na.getY(j);
      z += na.getZ(j);
    }
    const l = Math.hypot(x, y, z);
    for (let j = 0; j < S; j++) na.setXYZ(j, x / l, y / l, z / l);
    this.spl = spl;
    this.nrm = na.array;
    const m = new THREE.Mesh(g, material);
    m.receiveShadow = true;
    m.castShadow = true;
    m.name = this.id + '_top';
    return m;
  }
  /** cheap bilinear lookup of the built mesh: {g: grass 0..1, p: path, n: Vector3} */
  look(x, z, out = { g: 0, p: 0, n: new THREE.Vector3() }) {
    const q = this.polar(x, z),
      u = Math.min(0.9999, q.r / q.R),
      fi = Math.pow(u, 1 / 0.92) * this.rings,
      i = Math.min(this.rings - 1, Math.floor(fi)),
      t = fi - i,
      S = this.segs,
      a = i * S + q.j,
      b = i * S + ((q.j + 1) % S),
      c = a + S,
      d = b + S,
      f = q.f,
      w = [(1 - t) * (1 - f), (1 - t) * f, t * (1 - f), t * f],
      k = [a, b, c, d];
    out.g = out.p = 0;
    out.n.set(0, 0, 0);
    for (let m = 0; m < 4; m++) {
      out.g += this.spl[k[m] * 4] * w[m];
      out.p += this.spl[k[m] * 4 + 1] * w[m];
      out.n.x += this.nrm[k[m] * 3] * w[m];
      out.n.y += this.nrm[k[m] * 3 + 1] * w[m];
      out.n.z += this.nrm[k[m] * 3 + 2] * w[m];
    }
    out.n.normalize();
    return out;
  }
  buildUnder(material, extraRock) {
    const S = this.segs,
      K = Math.max(6, Math.round(this.depth / 1.9)),
      pos = [],
      idx = [],
      sd = this.seed;
    for (const p of this.rim) pos.push(p[0] - (p[0] - this.cx) * 0.004, p[1] + 0.25, p[2] - (p[2] - this.cz) * 0.004);
    const bot = this.rim.reduce((a, p) => a + p[1], 0) / S;
    for (let k = 1; k <= K; k++) {
      const t = k / K;
      for (let j = 0; j < S; j++) {
        const a = (j / S) * TAU,
          p = this.rim[j],
          R = Math.hypot(p[0] - this.cx, p[2] - this.cz),
          cu = Math.cos(a),
          su = Math.sin(a);
        const strata = 0.5 + 0.5 * Math.sin((t * 5.2 + noise2(cu * 2 + 9, su * 2, sd) * 0.8) * Math.PI);
        const ridge = 1 - Math.abs(noise2(cu * 4.5 + 4, su * 4.5 + t * 1.6, sd + 3));
        let f = Math.pow(1 - Math.pow(t, this.taper), 0.78);
        f *=
          1 +
          (strata - 0.5) * 0.1 +
          (ridge - 0.5) * 0.3 * (1 - t * 0.4) +
          noise2(cu * 9, su * 9 + t * 7, sd + 8) * 0.07;
        f = Math.max(k === K ? 0 : 0.02, f * (k === 1 ? 1.0 : 1));
        const y =
          lerp(p[1], bot, smooth(0, 0.4, t)) -
          this.depth * Math.pow(t, 0.92) -
          noise2(cu * 3, su * 3, sd + 21) * this.depth * 0.13 * t;
        pos.push(this.cx + cu * R * f, y, this.cz + su * R * f);
      }
    }
    for (let k = 0; k < K; k++)
      for (let j = 0; j < S; j++) {
        const a = k * S + j,
          b = k * S + ((j + 1) % S),
          c = a + S,
          d = b + S;
        idx.push(a, b, d, a, d, c);
      }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g = g.toNonIndexed();
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    m.name = this.id + '_under';
    this.under = pos;
    this.K = K;
    return m;
  }
  /** a point on the underside: j 0..1 around, t 0..1 down */
  underPoint(u, t) {
    const j = Math.floor(u * this.segs) % this.segs,
      k = Math.round(t * this.K);
    const i = (k * this.segs + j) * 3;
    return new THREE.Vector3(this.under[i], this.under[i + 1], this.under[i + 2]);
  }
}
export { fbm };
