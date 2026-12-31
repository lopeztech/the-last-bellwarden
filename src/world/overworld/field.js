// Layered height function: base noise, then stamps (pads, ramps, channels) applied in order. One function feeds mesh, grass, props and physics.
import { smooth, lerp, polyDist } from './util.js';
export class HeightField {
  constructor(base) {
    this.base = base;
    this.stamps = [];
  }
  add(s) {
    let x0 = 1e9,
      x1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    const m = (s.r ?? s.w) + (s.b ?? 1.5) + 0.1;
    for (const p of s.pts ?? [[s.x, s.z]]) {
      x0 = Math.min(x0, p[0] - m);
      x1 = Math.max(x1, p[0] + m);
      z0 = Math.min(z0, p[1] - m);
      z1 = Math.max(z1, p[1] + m);
    }
    this.stamps.push({ ...s, x0, x1, z0, z1 });
    return this;
  }
  /** flat round pad */ pad(x, z, r, y, b = 2) {
    return this.add({ k: 'pad', x, z, r, y, b });
  }
  /** terrace or graded path along a polyline [[x,z,y],...]; y is absolute */ way(pts, w, b = 2) {
    return this.add({ k: 'way', pts, w, b });
  }
  /** channel cut below a polyline's y; d = depth */ cut(pts, w, d, b = 1.4) {
    return this.add({ k: 'cut', pts, w, d, b });
  }
  /** additive smooth hill */ hill(x, z, r, h, p = 1) {
    return this.add({ k: 'hill', x, z, r, h, b: 0, p });
  }
  at = (x, z) => {
    let h = this.base(x, z);
    for (const s of this.stamps) {
      if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      if (s.k === 'pad') {
        const d = Math.hypot(x - s.x, z - s.z);
        if (d < s.r + s.b) h = lerp(h, s.y, 1 - smooth(s.r, s.r + s.b, d));
      } else if (s.k === 'hill') {
        const d = Math.hypot(x - s.x, z - s.z) / s.r;
        if (d < 1) h += s.h * (1 - d * d) ** 2 * s.p;
      } else {
        const q = polyDist(s.pts, x, z);
        if (q.d < s.w + s.b) {
          const k = 1 - smooth(s.w, s.w + s.b, q.d);
          h = s.k === 'way' ? lerp(h, q.y, k) : Math.min(h, lerp(h, q.y - s.d, k));
        }
      }
    }
    return h;
  };
}
