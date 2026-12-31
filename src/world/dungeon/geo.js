// OWNER: dungeon. Hand-built geometry: bevelled masonry, paving, arches, bells, gears, chains, roots. Everything is merged per room.
import * as THREE from 'three';
import { rng } from '../../core/ctx.js';
const _c = new THREE.Color();
/** hex -> linear [r,g,b], optionally brightened/jittered */
export const lin = (hex, k = 1) => {
  _c.set(hex);
  return [_c.r * k, _c.g * k, _c.b * k];
};
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const PAL = {
  slate: lin(0x6f8190),
  slateDk: lin(0x46545f),
  slateWarm: lin(0x8d857c),
  flag: lin(0x8f8a86),
  flagDk: lin(0x6c6a6c),
  flagCool: lin(0x73828c),
  grout: lin(0x23292e),
  bronze: lin(0xb07a35),
  bronzeDk: lin(0x6a4522),
  patina: lin(0x4f9c86),
  iron: lin(0x3f474f),
  ironLt: lin(0x6d7780),
  root: lin(0x5b4632),
  rootLt: lin(0x8a6c4c),
  clay: lin(0xa8674a),
  clayDk: lin(0x6e3f30),
  wood: lin(0x7b4a30),
  woodDk: lin(0x4d3024),
  gold: lin(0xf0b84a),
  marble: lin(0xb9c4c6),
  bone: lin(0xd9cdb4),
  violet: lin(0x5a4a72),
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export class Mesher {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
  }
  /** flat triangle; hint = outward direction used to fix the winding */
  tri(a, b, c, col, hint) {
    let n = cross(sub(b, a), sub(c, a));
    const l = Math.hypot(n[0], n[1], n[2]);
    if (l < 1e-9) return;
    n = [n[0] / l, n[1] / l, n[2] / l];
    if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) {
      const t = b;
      b = c;
      c = t;
      n = [-n[0], -n[1], -n[2]];
    }
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) {
      this.n.push(n[0], n[1], n[2]);
      this.c.push(col[0], col[1], col[2]);
    }
  }
  quad(a, b, c, d, col, hint) {
    this.tri(a, b, c, col, hint);
    this.tri(a, c, d, col, hint);
  }
  /** convex slab seen from above: pts [[x,z]..], bevelled top, sides down to depth */
  slab(pts, y, depth, bev, col, { sides = true, side = null } = {}) {
    let cx = 0,
      cz = 0;
    for (const p of pts) {
      cx += p[0];
      cz += p[1];
    }
    cx /= pts.length;
    cz /= pts.length;
    const up = [0, 1, 0],
      N = pts.length;
    const ins = pts.map(([x, z]) => {
      const dx = cx - x,
        dz = cz - z,
        l = Math.hypot(dx, dz) || 1,
        k = Math.min(0.45, (bev * 1.4) / l);
      return [x + dx * k, y, z + dz * k];
    });
    const lt = mulc(col, 1.12),
      sd = side ?? mulc(col, 0.62);
    for (let i = 1; i < N - 1; i++) this.tri(ins[0], ins[i], ins[i + 1], col, up);
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N,
        a = pts[i],
        b = pts[j],
        o = [(a[0] + b[0]) / 2 - cx, 0.6, (a[1] + b[1]) / 2 - cz],
        a1 = [a[0], y - bev, a[1]],
        b1 = [b[0], y - bev, b[1]];
      this.quad(ins[i], ins[j], b1, a1, lt, o);
      if (sides && depth > bev) {
        o[1] = 0;
        this.quad(a1, b1, [b[0], y - depth, b[1]], [a[0], y - depth, a[1]], sd, o);
      }
    }
  }
  /** bevelled box under a matrix (all faces). skip: string of faces to omit among 'xXyYzZ' (lower = negative side) */
  box(M, sx, sy, sz, col, bev = 0.06, skip = '') {
    const e = M.elements,
      T = (x, y, z) => [
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14],
      ],
      D = (x, y, z) => [
        e[0] * x + e[4] * y + e[8] * z,
        e[1] * x + e[5] * y + e[9] * z,
        e[2] * x + e[6] * y + e[10] * z,
      ];
    const h = [sx / 2, sy / 2, sz / 2],
      b = Math.min(bev, sx * 0.4, sy * 0.4, sz * 0.4),
      lt = mulc(col, 1.14);
    const v = (ax, s, u, w, inset) => {
      const q = [0, 0, 0],
        a1 = (ax + 1) % 3,
        a2 = (ax + 2) % 3;
      q[ax] = s * (inset ? h[ax] : h[ax]);
      q[a1] = u * (h[a1] - b);
      q[a2] = w * (h[a2] - b);
      return T(...q);
    };
    const F = 'xyz';
    for (let ax = 0; ax < 3; ax++)
      for (const s of [-1, 1]) {
        if (skip.includes(s < 0 ? F[ax] : F[ax].toUpperCase())) continue;
        const o = [0, 0, 0];
        o[ax] = s;
        this.quad(v(ax, s, -1, -1), v(ax, s, 1, -1), v(ax, s, 1, 1), v(ax, s, -1, 1), col, D(...o));
      }
    if (b > 0.001)
      for (let ax = 0; ax < 3; ax++) {
        const a1 = (ax + 1) % 3,
          a2 = (ax + 2) % 3;
        for (const s1 of [-1, 1])
          for (const s2 of [-1, 1]) {
            if (
              skip.includes(s1 < 0 ? F[a1] : F[a1].toUpperCase()) &&
              skip.includes(s2 < 0 ? F[a2] : F[a2].toUpperCase())
            )
              continue;
            const P = (end, on1) => {
              const q = [0, 0, 0];
              q[ax] = end * (h[ax] - b);
              q[a1] = s1 * (h[a1] - (on1 ? 0 : b));
              q[a2] = s2 * (h[a2] - (on1 ? b : 0));
              return T(...q);
            };
            const o = [0, 0, 0];
            o[a1] = s1;
            o[a2] = s2;
            this.quad(P(-1, 1), P(1, 1), P(1, 0), P(-1, 0), lt, D(...o));
          }
      }
  }
  /** axis-aligned (yaw only) bevelled box by base centre */
  boxAt(x, y, z, sx, sy, sz, col, { yaw = 0, bev = 0.06, pitch = 0, roll = 0, skip = '' } = {}) {
    this.box(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y + sy / 2, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')),
        new THREE.Vector3(1, 1, 1),
      ),
      sx,
      sy,
      sz,
      col,
      bev,
      skip,
    );
  }
  /** add a three geometry; col = [r,g,b] or (x,y,z,nx,ny,nz)->[r,g,b] in local space */
  geo(g, M, col) {
    const G = g.index ? g.toNonIndexed() : g,
      P = G.attributes.position,
      N = G.attributes.normal,
      v = new THREE.Vector3(),
      n = new THREE.Vector3(),
      nm = new THREE.Matrix3().getNormalMatrix(M);
    const fn = typeof col === 'function';
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      n.fromBufferAttribute(N, i);
      const c = fn ? col(v.x, v.y, v.z, n.x, n.y, n.z) : col;
      v.applyMatrix4(M);
      n.applyMatrix3(nm).normalize();
      this.p.push(v.x, v.y, v.z);
      this.n.push(n.x, n.y, n.z);
      this.c.push(c[0], c[1], c[2]);
    }
  }
  /** Bevelled block wall on the plane a->b (xz), inward side = side(+1/-1 left). ragged: skip blocks near the top by noise */
  masonry(
    a,
    b,
    y0,
    y1,
    {
      rowH = 0.95,
      blockW = 1.7,
      seed = 1,
      col = PAL.slate,
      col2 = PAL.slateDk,
      out = [0, 0],
      depth = 0.16,
      ragged = 0,
      jitter = 0.07,
      holes = null,
    } = {},
  ) {
    const R = rng(seed),
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      dx = (b[0] - a[0]) / L,
      dz = (b[1] - a[1]) / L;
    let y = y0,
      row = 0;
    const o = [out[0], 0, out[1]];
    const pt = (s, yy, d) => [a[0] + dx * s + out[0] * d, yy, a[1] + dz * s + out[1] * d];
    while (y < y1 - 0.05) {
      const h = Math.min(rowH * R.range(0.85, 1.15), y1 - y);
      let s = row % 2 ? -blockW * R.range(0.3, 0.6) : 0;
      while (s < L) {
        const w = blockW * R.range(0.7, 1.35),
          s0 = Math.max(0, s),
          s1 = Math.min(L, s + w);
        s += w;
        if (s1 - s0 < 0.12) continue;
        if (ragged && y > y1 - ragged && R() < (y - (y1 - ragged)) / ragged) continue;
        if (holes && holes((s0 + s1) / 2, y + h / 2)) continue;
        const g = 0.035,
          k = R.range(0.8, 1.15),
          c = mulc(mixc(col, col2, R() * R()), k),
          d = depth + R.range(-jitter, jitter),
          bv = 0.09,
          x0 = s0 + g,
          x1 = s1 - g,
          q0 = y + g,
          q1 = y + h - g;
        if (x1 - x0 < 0.1 || q1 - q0 < 0.1) continue;
        const f = [pt(x0 + bv, q0 + bv, d), pt(x1 - bv, q0 + bv, d), pt(x1 - bv, q1 - bv, d), pt(x0 + bv, q1 - bv, d)],
          e = [
            pt(x0, q0, d - bv - 0.05),
            pt(x1, q0, d - bv - 0.05),
            pt(x1, q1, d - bv - 0.05),
            pt(x0, q1, d - bv - 0.05),
          ];
        this.quad(...f, c, o);
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4,
            up = i === 2 ? 1.3 : i === 0 ? 0.6 : 0.9;
          this.quad(f[i], f[j], e[j], e[i], mulc(c, up), [
            o[0] + (i === 1 ? dx : i === 3 ? -dx : 0),
            i === 2 ? 1 : i === 0 ? -1 : 0,
            o[2] + (i === 1 ? dz : i === 3 ? -dz : 0),
          ]);
        }
      }
      y += h;
      row++;
    }
    const bk = depth - 0.3,
      top = y1 - ragged * 0.9;
    this.quad(pt(0, y0, bk), pt(L, y0, bk), pt(L, top, bk), pt(0, top, bk), mulc(PAL.grout, 0.8), o);
    if (holes) {
      /* re-open the backing where an arch passes */ const n = this.p.length / 9;
      for (let k = n - 2; k < n; k++) for (let q = 0; q < 9; q++) this.p[k * 9 + q] = 0;
      const st = 0.5;
      for (let u = 0; u < L; u += st)
        for (let v = y0; v < top; v += st)
          if (!holes(u + st / 2, v + st / 2))
            this.quad(
              pt(u, v, bk),
              pt(Math.min(L, u + st), v, bk),
              pt(Math.min(L, u + st), Math.min(top, v + st), bk),
              pt(u, Math.min(top, v + st), bk),
              mulc(PAL.grout, 0.8),
              o,
            );
    }
  }
  /** running-bond paving over a rect */
  pave(
    x0,
    z0,
    x1,
    z1,
    y,
    {
      seed = 1,
      size = 1.5,
      col = PAL.flag,
      col2 = PAL.flagDk,
      gap = 0.035,
      bev = 0.06,
      missing = 0,
      jy = 0.025,
      keep = null,
      dir = 0,
      depth = 0.25,
    } = {},
  ) {
    const R = rng(seed),
      U = dir ? z0 : x0,
      U1 = dir ? z1 : x1,
      V = dir ? x0 : z0,
      V1 = dir ? x1 : z1;
    let v = V,
      row = 0;
    const rows = Math.max(1, Math.round((V1 - V) / size)),
      rh = (V1 - V) / rows;
    for (let r = 0; r < rows; r++, v += rh) {
      let u = U - (row++ % 2 ? size * 0.6 : 0);
      while (u < U1 - 0.02) {
        const w = size * R.range(0.75, 1.5);
        let a = Math.max(U, u),
          b = Math.min(U1, u + w);
        if (U1 - b < size * 0.35) {
          b = U1;
          u = U1;
        } else u += w;
        if (b - a < 0.15) continue;
        const cu = (a + b) / 2,
          cv = v + rh / 2,
          X = dir ? cv : cu,
          Z = dir ? cu : cv;
        if (keep && !keep(X, Z)) continue;
        if (R() < missing) continue;
        const c = mulc(mixc(col, col2, R()), R.range(0.86, 1.12)),
          A = a + gap,
          B = b - gap,
          C = v + gap,
          D = v + rh - gap,
          yy = y - R() * jy;
        this.slab(
          dir
            ? [
                [C, A],
                [D, A],
                [D, B],
                [C, B],
              ]
            : [
                [A, C],
                [B, C],
                [B, D],
                [A, D],
              ],
          yy,
          depth,
          bev,
          c,
          { sides: false },
        );
      }
    }
    if (!keep)
      this.quad(
        [x0, y - bev - 0.02, z0],
        [x1, y - bev - 0.02, z0],
        [x1, y - bev - 0.02, z1],
        [x0, y - bev - 0.02, z1],
        PAL.grout,
        [0, 1, 0],
      );
  }
  /** ring sector paving. angles in radians measured from -Z (north) clockwise: x=sin a*r, z=-cos a*r */
  paveRing(
    cx,
    cz,
    r0,
    r1,
    a0,
    a1,
    y,
    {
      seed = 1,
      size = 1.6,
      col = PAL.flag,
      col2 = PAL.flagDk,
      gap = 0.035,
      bev = 0.07,
      jy = 0.03,
      missing = 0,
      keep = null,
      yFn = null,
    } = {},
  ) {
    const R = rng(seed),
      rows = Math.max(1, Math.round((r1 - r0) / size)),
      rh = (r1 - r0) / rows,
      P = (r, a) => [cx + Math.sin(a) * r, cz - Math.cos(a) * r];
    for (let k = 0; k < rows; k++) {
      const ra = r0 + k * rh,
        rb = ra + rh,
        rm = (ra + rb) / 2,
        full = a1 - a0 > 6.28,
        n = Math.max(1, Math.round(((a1 - a0) * rm) / (size * R.range(0.95, 1.25)))),
        da = (a1 - a0) / n,
        off = full ? R() * da : 0;
      for (let i = 0; i < n; i++) {
        const s = a0 + off + i * da + (i ? 0 : 0),
          t = s + da,
          m = (s + t) / 2;
        if (keep && !keep(rm, m)) continue;
        if (R() < missing) continue;
        const ga = gap / rm,
          c = mulc(mixc(col, col2, R()), R.range(0.85, 1.12));
        const pts =
          da > 0.12
            ? [P(ra + gap, s + ga), P(ra + gap, t - ga), P(rb - gap, t - ga), P(rb - gap, m), P(rb - gap, s + ga)]
            : [P(ra + gap, s + ga), P(ra + gap, t - ga), P(rb - gap, t - ga), P(rb - gap, s + ga)];
        this.slab(pts, (yFn ? yFn(m) : y) - R() * jy, 0.3, bev, c, { sides: !!yFn });
      }
    }
    if (!yFn) {
      const n = Math.ceil((a1 - a0) / 0.08);
      for (let i = 0; i < n; i++) {
        const s = a0 + ((a1 - a0) * i) / n,
          t = a0 + ((a1 - a0) * (i + 1)) / n;
        if (keep && !keep((r0 + r1) / 2, (s + t) / 2)) continue;
        const A = P(r0, s),
          B = P(r1, s),
          C = P(r1, t),
          D = P(r0, t),
          yy = y - bev - 0.02;
        this.quad([A[0], yy, A[1]], [B[0], yy, B[1]], [C[0], yy, C[1]], [D[0], yy, D[1]], PAL.grout, [0, 1, 0]);
      }
    }
  }
  /** voussoir arch. w = clear width, spring = height where the curve starts, centred at x,z facing yaw. rise<1 flattens, >1 points it */
  arch(
    x,
    y,
    z,
    yaw,
    {
      w = 4,
      spring = 2.6,
      depth = 1,
      size = 0.75,
      n = 11,
      rise = 1,
      col = PAL.slate,
      col2 = PAL.slateDk,
      key = null,
      seed = 3,
      posts = true,
      postW = size,
    } = {},
  ) {
    const R = rng(seed),
      B = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
        new THREE.Vector3(1, 1, 1),
      ),
      M = new THREE.Matrix4(),
      r = w / 2;
    const e = B.elements,
      T = (a, b, c) => [
        e[0] * a + e[4] * b + e[8] * c + e[12],
        e[1] * a + e[5] * b + e[9] * c + e[13],
        e[2] * a + e[6] * b + e[10] * c + e[14],
      ],
      D = (a, b, c) => [
        e[0] * a + e[4] * b + e[8] * c,
        e[1] * a + e[5] * b + e[9] * c,
        e[2] * a + e[6] * b + e[10] * c,
      ];
    for (let i = 0; i < n; i++) {
      const t0 = (Math.PI * i) / n + 0.008,
        t1 = (Math.PI * (i + 1)) / n - 0.008,
        mid = (n - 1) / 2,
        isKey = i === mid,
        ro = r + size * (isKey ? 1.35 : R.range(0.94, 1.06)),
        ri = r - (isKey ? 0.06 : 0),
        d = (depth / 2) * (isKey ? 1.18 : R.range(0.96, 1.04)),
        c = isKey && key ? mulc(col, 1.3) : mulc(mixc(col, col2, R()), R.range(0.85, 1.12));
      const q = (a, rr, s) => T(Math.cos(a) * rr, spring + Math.sin(a) * rr * rise, s * d),
        tm = (t0 + t1) / 2,
        od = D(Math.cos(tm), Math.sin(tm), 0),
        b = 0.06;
      for (const s of [-1, 1])
        this.quad(
          q(t0 + b / ro, ri + b, s),
          q(t1 - b / ro, ri + b, s),
          q(t1 - b / ro, ro - b, s),
          q(t0 + b / ro, ro - b, s),
          c,
          D(0, 0, s),
        );
      const qi = (a, rr, s) => T(Math.cos(a) * rr, spring + Math.sin(a) * rr * rise, s * (d - b));
      for (const s of [-1, 1]) {
        this.quad(q(t0 + b / ro, ri + b, s), q(t1 - b / ro, ri + b, s), qi(t1, ri, s), qi(t0, ri, s), mulc(c, 0.75), [
          -od[0] + D(0, 0, s)[0],
          -od[1],
          -od[2] + D(0, 0, s)[2],
        ]);
        this.quad(q(t0 + b / ro, ro - b, s), q(t1 - b / ro, ro - b, s), qi(t1, ro, s), qi(t0, ro, s), mulc(c, 1.2), [
          od[0] + D(0, 0, s)[0],
          od[1],
          od[2] + D(0, 0, s)[2],
        ]);
      }
      this.quad(qi(t0, ri, -1), qi(t1, ri, -1), qi(t1, ri, 1), qi(t0, ri, 1), mulc(c, 0.7), [-od[0], -od[1], -od[2]]);
      this.quad(qi(t0, ro, -1), qi(t1, ro, -1), qi(t1, ro, 1), qi(t0, ro, 1), mulc(c, 1.05), od);
    }
    if (key) {
      const g = bellGeometry(14);
      for (const s of [-1, 1])
        this.geo(
          g,
          B.clone().multiply(
            new THREE.Matrix4().compose(
              new THREE.Vector3(0, spring + r * rise + size * 0.3, s * depth * 0.57),
              new THREE.Quaternion(),
              new THREE.Vector3(size * 0.78, size * 0.8, size * 0.4),
            ),
          ),
          (px, py) => mulc(PAL.bronze, py < 0.14 || py > 0.82 ? 1.5 : 0.95),
        );
    }
    if (posts)
      for (const s of [-1, 1]) {
        let h = 0,
          k = 0;
        while (h < spring - 0.05) {
          const bh = Math.min(k === 0 ? 0.5 : R.range(0.6, 0.95), spring - h),
            wide = k === 0 ? 0.22 : k === 99 ? 0.2 : R.range(-0.03, 0.05);
          M.copy(B).multiply(new THREE.Matrix4().makeTranslation(s * (r + postW / 2), h + bh / 2, 0));
          this.box(
            M,
            postW + wide * 2,
            bh - 0.03,
            depth + wide * 2,
            mulc(mixc(col, col2, R()), R.range(0.85, 1.1)),
            0.07,
          );
          h += bh;
          k++;
        }
        M.copy(B).multiply(new THREE.Matrix4().makeTranslation(s * (r + postW / 2), spring - 0.06, 0));
        this.box(M, postW + 0.34, 0.34, depth + 0.34, mulc(col, 1.15), 0.08);
      }
  }
  /** tapered tube through points */
  tube(pts, r0, r1, col, { radial = 6, seg = 14, seed = 1, knob = 0.15, col2 = null } = {}) {
    const R = rng(seed),
      cv = new THREE.CatmullRomCurve3(pts.map(p => (p.isVector3 ? p : new THREE.Vector3(...p)))),
      fr = cv.computeFrenetFrames(seg),
      rings = [];
    const v = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      cv.getPoint(t, v);
      const r = (r0 + (r1 - r0) * t) * (1 + (R() - 0.5) * knob * 2),
        ring = [];
      for (let k = 0; k < radial; k++) {
        const a = (k / radial) * Math.PI * 2 + i * 0.15,
          c = Math.cos(a) * r,
          s = Math.sin(a) * r,
          N = fr.normals[i],
          B = fr.binormals[i];
        ring.push([v.x + N.x * c + B.x * s, v.y + N.y * c + B.y * s, v.z + N.z * c + B.z * s]);
      }
      rings.push({ ring, c: [v.x, v.y, v.z] });
    }
    for (let i = 0; i < seg; i++)
      for (let k = 0; k < radial; k++) {
        const j = (k + 1) % radial,
          A = rings[i],
          B = rings[i + 1],
          m = A.ring[k],
          hint = [m[0] - A.c[0], m[1] - A.c[1], m[2] - A.c[2]],
          c = mulc(col2 && hint[1] > 0 ? col2 : col, 0.85 + R() * 0.3);
        this.quad(A.ring[k], A.ring[j], B.ring[j], B.ring[k], c, hint);
      }
  }
  /** a bundle of roots that crawls down a wall and over the floor. o = origin on wall, dir = [x,z] into the room */
  roots(o, dir, { n = 5, len = 7, drop = null, spread = 1.4, r = 0.32, seed = 1, floor = o[1] - 6 } = {}) {
    const R = rng(seed),
      sx = -dir[1],
      sz = dir[0];
    for (let i = 0; i < n; i++) {
      const s = (i / (n - 1 || 1) - 0.5) * 2 * spread,
        rr = r * R.range(0.55, 1.1),
        L = len * R.range(0.6, 1.1),
        wob = () => R.range(-0.5, 0.5);
      const P = [];
      const at = (side, y, out) => P.push([o[0] + sx * side + dir[0] * out, y, o[2] + sz * side + dir[1] * out]);
      at(s * 0.4, o[1] + 0.6, -0.6);
      at(s * 0.7 + wob() * 0.4, o[1] - 0.2, 0.35);
      const H = o[1] - floor;
      for (let k = 1; k <= 3; k++)
        at(
          s * (0.8 + k * 0.35) + wob(),
          o[1] - (H * k) / 3 + (k === 3 ? rr * 0.5 : 0),
          0.25 + (k === 3 ? 0.5 : R() * 0.3),
        );
      at(s * 2.4 + wob() * 2, floor + rr * 0.35, 0.5 + L * 0.35);
      at(s * 3 + wob() * 3, floor + 0.05, 0.5 + L * 0.75);
      at(s * 3.4 + wob() * 4, floor - 0.15, 0.5 + L);
      this.tube(P, rr, rr * 0.22, PAL.root, { seed: seed * 7 + i, col2: PAL.rootLt, seg: 18 });
    }
  }
  get count() {
    return this.p.length / 9;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.computeBoundingSphere();
    return g;
  }
  build(mat, { cast = false, receive = true } = {}) {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  }
}
/** Bell profile, unit height 1, lip radius ~.62. Returns LatheGeometry (double walled) */
export function bellGeometry(seg = 48, phi = Math.PI * 2) {
  const o = [
    [0, 1],
    [0.12, 1],
    [0.2, 0.985],
    [0.27, 0.95],
    [0.31, 0.9],
    [0.325, 0.84],
    [0.335, 0.835],
    [0.335, 0.81],
    [0.33, 0.8],
    [0.345, 0.66],
    [0.365, 0.5],
    [0.395, 0.36],
    [0.405, 0.355],
    [0.41, 0.33],
    [0.405, 0.32],
    [0.44, 0.22],
    [0.49, 0.13],
    [0.51, 0.125],
    [0.53, 0.1],
    [0.575, 0.045],
    [0.62, 0.005],
    [0.615, -0.012],
    [0.585, -0.012],
    [0.53, 0.05],
    [0.45, 0.15],
    [0.38, 0.3],
    [0.33, 0.5],
    [0.3, 0.72],
    [0.27, 0.88],
    [0.15, 0.94],
    [0, 0.95],
  ];
  return new THREE.LatheGeometry(
    o.map(p => new THREE.Vector2(p[0], p[1])),
    seg,
    0,
    phi,
  );
}
export function bellColor(R, { dark = PAL.bronzeDk, mid = PAL.bronze, pat = PAL.patina, k = 1 } = {}) {
  return (x, y, z, nx, ny) => {
    const a = Math.atan2(x, z),
      n = Math.sin(a * 5 + y * 9) * 0.5 + Math.sin(a * 11 - y * 23) * 0.3 + Math.sin(a * 23 + y * 5) * 0.2,
      band = (y > 0.8 && y < 0.85) || (y > 0.32 && y < 0.37) || (y > 0.09 && y < 0.13);
    let c = mixc(mid, dark, Math.max(0, Math.min(1, 0.35 - n * 0.35 + (0.5 - y) * 0.3)));
    c = mixc(c, pat, Math.max(0, Math.min(0.75, (n - 0.15) * 1.1 + (y > 0.5 ? 0.12 : 0))));
    if (band) c = mixc(c, PAL.gold, 0.55);
    return mulc(c, k);
  };
}
/** gear in the XY plane, thickness along Z, centred */
export function gearGeometry(r = 2, teeth = 14, t = 0.6, { hub = 0.28, spokes = 5, tooth = 0.16, bevel = 0.06 } = {}) {
  const s = new THREE.Shape(),
    w = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * w,
      R1 = r,
      R0 = r * (1 - tooth),
      p = (f, q) => [Math.cos(a + w * f) * q, Math.sin(a + w * f) * q];
    const pts = [p(0, R0), p(0.18, R0), p(0.28, R1), p(0.62, R1), p(0.72, R0)];
    pts.forEach((q, k) => (i === 0 && k === 0 ? s.moveTo(...q) : s.lineTo(...q)));
  }
  s.closePath();
  const inner = r * (1 - tooth) * 0.8,
    hb = r * hub;
  if (spokes)
    for (let i = 0; i < spokes; i++) {
      const a0 = (i / spokes) * Math.PI * 2 + 0.16,
        a1 = ((i + 1) / spokes) * Math.PI * 2 - 0.16,
        h = new THREE.Path();
      for (let k = 0; k <= 6; k++) {
        const a = a0 + ((a1 - a0) * k) / 6;
        k ? h.lineTo(Math.cos(a) * inner, Math.sin(a) * inner) : h.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      }
      for (let k = 4; k >= 0; k--) {
        const g = ((0.1 * r) / hb) * 0.5,
          a = a0 + g + ((a1 - a0 - 2 * g) * k) / 4;
        h.lineTo(Math.cos(a) * hb, Math.sin(a) * hb);
      }
      h.closePath();
      s.holes.push(h);
    }
  const g = new THREE.ExtrudeGeometry(s, {
    depth: t,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 4,
  });
  g.translate(0, 0, -t / 2);
  g.computeVertexNormals();
  return g;
}
/** elongated chain link, lies in the XY plane */
export function linkGeometry(w = 0.5, h = 0.85, r = 0.11) {
  const p = [];
  const R = w / 2,
    L = h / 2 - R;
  for (let i = 0; i <= 5; i++) {
    const a = (Math.PI * i) / 5;
    p.push(new THREE.Vector3(Math.cos(a) * R, L + Math.sin(a) * R, 0));
  }
  for (let i = 0; i <= 5; i++) {
    const a = Math.PI + (Math.PI * i) / 5;
    p.push(new THREE.Vector3(Math.cos(a) * R, -L + Math.sin(a) * R, 0));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true, 'catmullrom', 0.3), 16, r, 5, true);
}
/** displaced cave wall along a closed or open xz polyline; faces the side given by inward(x,z)->[dx,dz] */
export function caveWall(pts, y0, y1, { seed = 1, amp = 1.6, step = 2.2, lean = 0, inward }) {
  const R = rng(seed),
    ph = Array.from({ length: 12 }, () => R() * 6.28),
    pos = [],
    idx = [];
  const path = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i],
      [bx, bz] = pts[i + 1],
      L = Math.hypot(bx - ax, bz - az),
      n = Math.max(1, Math.round(L / step));
    for (let k = 0; k < n; k++) path.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  path.push(pts[pts.length - 1]);
  const rows = Math.max(2, Math.round((y1 - y0) / step));
  const nz = (s, y) =>
    Math.sin(s * 0.31 + ph[0] + y * 0.2) * 0.5 +
    Math.sin(s * 0.73 + ph[1] - y * 0.5) * 0.3 +
    Math.sin(y * 0.9 + ph[2] + s * 0.15) * 0.35 +
    Math.sin(s * 1.7 + y * 1.3 + ph[3]) * 0.2;
  let s = 0;
  path.forEach(([x, z], i) => {
    if (i) s += Math.hypot(x - path[i - 1][0], z - path[i - 1][1]);
    const [ix, iz] = inward(x, z);
    for (let j = 0; j <= rows; j++) {
      const y = y0 + ((y1 - y0) * j) / rows,
        d = (nz(s, y) + (R() - 0.5) * 0.5) * amp + lean * (j / rows);
      pos.push(x + ix * d + (R() - 0.5) * 0.5, y + (R() - 0.5) * 0.6, z + iz * d + (R() - 0.5) * 0.5);
    }
  });
  for (let i = 0; i < path.length - 1; i++)
    for (let j = 0; j < rows; j++) {
      const a = i * (rows + 1) + j,
        b = a + rows + 1;
      const m = [(pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2],
        [ix, iz] = inward(m[0], m[1]),
        ex = pos[b * 3] - pos[a * 3],
        ez = pos[b * 3 + 2] - pos[a * 3 + 2];
      /* normal of (a,b,a+1) = e x up = (-ez,0,ex) */ -ez * ix + ex * iz > 0
        ? idx.push(a, b, a + 1, b, b + 1, a + 1)
        : idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  const f = g.toNonIndexed();
  f.computeVertexNormals();
  return f;
}
