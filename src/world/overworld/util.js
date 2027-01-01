// Helpers for the overworld: noise, painted geometry, and a static batcher that merges everything that never moves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, clamp, lerp, smooth } from '../../core/ctx.js';
import { stylize } from '../../gfx/materials.js';

// ---- value noise
const hash = (x, y, s) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x),
    yi = Math.floor(y);
  let u = x - xi,
    v = y - yi;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  return (
    lerp(
      lerp(hash(xi, yi, seed), hash(xi + 1, yi, seed), u),
      lerp(hash(xi, yi + 1, seed), hash(xi + 1, yi + 1, seed), u),
      v,
    ) *
      2 -
    1
  );
}
export const fbm = (x, y, seed = 0, oct = 3) => {
  let a = 1,
    s = 0,
    n = 0;
  for (let i = 0; i < oct; i++) {
    s += noise2(x, y, seed + i * 17) * a;
    n += a;
    a *= 0.5;
    x *= 2.03;
    y *= 2.03;
  }
  return s / n;
};

/** distance from a point to a polyline [[x,z,y?],...]; returns {d, y} with y interpolated along it */
export function polyDist(pts, x, z) {
  let bd = 1e9,
    by = 0,
    bt = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az, ay = 0] = pts[i],
      [bx, bz, b_y = 0] = pts[i + 1],
      dx = bx - ax,
      dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < bd) {
      bd = d;
      by = lerp(ay, b_y, t);
      bt = i + t;
    }
  }
  return { d: bd, y: by, t: bt };
}

/** Catmull-Rom through 2.5D points, evenly subdivided, for smooth paths and streams */
export function curve(pts, per = 6) {
  const c = new THREE.CatmullRomCurve3(
    pts.map(p => new THREE.Vector3(p[0], p[2] ?? 0, p[1])),
    false,
    'centripetal',
  );
  return c.getPoints((pts.length - 1) * per).map(v => [v.x, v.z, v.y]);
}

// ---- painted geometry (vertex colours, one shared material for all custom architecture)
let paintMat,
  paintMatDS,
  glowMats = new Map();
export const paint = () =>
  (paintMat ??= stylize(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }), {
    kind: 'prop',
    kit: 'paint',
  }));
export const paintDS = () =>
  (paintMatDS ??= stylize(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }),
    { kind: 'prop', kit: 'paint' },
  ));
export function glow(color, k = 1.6) {
  const key = color + ':' + k;
  if (!glowMats.has(key)) {
    const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.3 });
    glowMats.set(key, m);
  }
  return glowMats.get(key);
}
const _c = new THREE.Color();
/** paint a geometry: vertical gradient lo -> hi, faces varied a little so flat areas feel hand-cut */
export function tint(g, lo, hi = lo, { vary = 0.06, seed = 1, flat = true } = /** @type {any} */ ({})) {
  if (flat && g.index) g = g.toNonIndexed();
  if (flat) g.computeVertexNormals();
  g.computeBoundingBox();
  const b = g.boundingBox,
    h = Math.max(1e-4, b.max.y - b.min.y),
    p = g.attributes.position,
    col = new Float32Array(p.count * 3);
  const A = new THREE.Color(lo),
    B = new THREE.Color(hi);
  for (let i = 0; i < p.count; i++) {
    const f = Math.floor(i / 6),
      v = 1 + (hash(f, 7, seed) * 2 - 1) * (flat ? vary : 0);
    _c.lerpColors(A, B, clamp((p.getY(i) - b.min.y) / h)).multiplyScalar(v);
    col[i * 3] = _c.r;
    col[i * 3 + 1] = _c.g;
    col[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
export const at = (g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) =>
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    ),
  );
/** box with softened, chamfered edges: reads as cut stone or timber instead of a default cube */
export function block(w, h, d, bev = 0.08) {
  bev = Math.min(bev, w / 3, h / 3, d / 3);
  const s = new THREE.Shape(),
    x = w / 2 - bev,
    y = h / 2 - bev;
  s.moveTo(-w / 2, -y)
    .lineTo(-w / 2, y)
    .lineTo(-x, h / 2)
    .lineTo(x, h / 2)
    .lineTo(w / 2, y)
    .lineTo(w / 2, -y)
    .lineTo(x, -h / 2)
    .lineTo(-x, -h / 2)
    .closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d - bev * 2,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: 0,
    bevelOffset: 0,
    bevelSegments: 1,
    steps: 1,
  });
  g.translate(0, 0, -d / 2 + bev);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getZ(i)) > d / 2 - bev * 0.5) {
      p.setX(i, p.getX(i) * (1 - (bev * 1.4) / w));
      p.setY(i, p.getY(i) * (1 - (bev * 1.4) / h));
    }
  }
  return g;
}
export const merge = gs =>
  mergeGeometries(
    gs.map(g => {
      if (g.index) g = g.toNonIndexed();
      return g;
    }),
    false,
  );
export const mesh = (g, m = paint(), shadow = true) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = shadow;
  o.receiveShadow = true;
  return o;
};

// ---- static batcher
const srcCache = new Map(),
  _v = new THREE.Vector3(),
  _nm = new THREE.Matrix3();
function decode(geo) {
  if (srcCache.has(geo)) return srcCache.get(geo);
  const g = geo,
    out = { n: g.attributes.position.count, attrs: {} };
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k],
      f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
    out.attrs[k] = { a: f, s: a.itemSize };
  }
  out.index = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: out.n }, (_, i) => i);
  srcCache.set(geo, out);
  return out;
}
export class Batch {
  constructor(zone, chunk = 84) {
    this.zone = zone;
    this.chunk = chunk;
    this.bins = new Map();
    this.solid = [];
    this.tris = 0;
  }
  /** geometry with a matrix. collide true adds the triangles to physics */
  geo(g, matrix, material = paint(), { collide = true, shadow = true, chunk } = /** @type {any} */ ({})) {
    _v.setFromMatrixPosition(matrix);
    if (!chunk) {
      const b = g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere);
      const c = b.center.clone().applyMatrix4(matrix);
      chunk = Math.floor((c.x + 40) / this.chunk) + ',' + Math.floor((c.z + 38) / this.chunk);
    }
    const names = Object.keys(g.attributes).sort().join();
    const key = material.uuid + '|' + chunk + '|' + shadow + '|' + names;
    let bin = this.bins.get(key);
    if (!bin) this.bins.set(key, (bin = { material, shadow, list: [], n: 0, i: 0 }));
    const s = decode(g);
    bin.list.push({ s, m: matrix.clone(), flip: matrix.determinant() < 0 });
    bin.n += s.n;
    bin.i += s.index.length;
    if (collide) this.solid.push({ s, m: matrix.clone() });
    return this;
  }
  /** kit prop. col: 'mesh' | 'box' | 'none' */
  prop(
    id,
    x,
    y,
    z,
    {
      yaw = 0,
      scale = 1,
      col = 'mesh',
      tilt = 0,
      roll = 0,
      shadow = true,
      skip,
      chunk,
      sx = 1,
      sy = 1,
      sz = 1,
    } = /** @type {any} */ ({}),
  ) {
    if (id === 'h_post_lantern') (this.zone.lanterns ??= []).push(new THREE.Vector3(x, y, z)); // its lamp hangs clear of its post, where physics has nothing (camera.js)
    const src = G.assets.props.get(id);
    if (!src) {
      console.warn('no prop', id);
      return null;
    }
    const M = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, roll, 'YXZ')),
      new THREE.Vector3(scale * sx, scale * sy, scale * sz),
    );
    const inv = new THREE.Matrix4().copy(src.matrixWorld).invert(),
      L = new THREE.Matrix4();
    src.traverse(o => {
      if (!o.isMesh || skip?.(o.name)) return;
      L.multiplyMatrices(inv, o.matrixWorld).premultiply(M);
      this.geo(o.geometry, L, o.material, { collide: col === 'mesh', shadow, chunk });
    });
    if (col === 'box') {
      const i = G.assets.manifest.props[id],
        c = new THREE.Vector3(
          i.min[0] + i.size[0] / 2,
          i.min[1] + i.size[1] / 2,
          i.min[2] + i.size[2] / 2,
        ).applyMatrix4(M);
      this.zone.physics.addBox(
        c,
        new THREE.Vector3(i.size[0] * scale * sx, i.size[1] * scale * sy, i.size[2] * scale * sz),
        yaw,
        0,
      );
    }
    return M;
  }
  finish(parent) {
    for (const b of this.bins.values()) {
      const A = {};
      for (const [k, a] of Object.entries(b.list[0].s.attrs)) A[k] = { s: a.s, a: new Float32Array(b.n * a.s) };
      const idx = new Uint32Array(b.i);
      let vo = 0,
        io = 0;
      for (const { s, m, flip } of b.list) {
        _nm.getNormalMatrix(m);
        const P = s.attrs.position.a,
          N = s.attrs.normal?.a,
          e = m.elements,
          ne = _nm.elements,
          op = A.position.a,
          on = A.normal?.a;
        for (let i = 0; i < s.n; i++) {
          const x = P[i * 3],
            y = P[i * 3 + 1],
            z = P[i * 3 + 2],
            o = (vo + i) * 3;
          op[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
          op[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          op[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          if (N) {
            const a = N[i * 3],
              b2 = N[i * 3 + 1],
              c = N[i * 3 + 2];
            let nx = ne[0] * a + ne[3] * b2 + ne[6] * c,
              ny = ne[1] * a + ne[4] * b2 + ne[7] * c,
              nz = ne[2] * a + ne[5] * b2 + ne[8] * c;
            const l = 1 / (Math.hypot(nx, ny, nz) || 1);
            on[o] = nx * l;
            on[o + 1] = ny * l;
            on[o + 2] = nz * l;
          }
        }
        for (const k in A) if (k !== 'position' && k !== 'normal') A[k].a.set(s.attrs[k].a, vo * A[k].s);
        const ix = s.index;
        for (let i = 0; i < ix.length; i += 3) {
          idx[io + i] = ix[i] + vo;
          idx[io + i + 1] = ix[i + (flip ? 2 : 1)] + vo;
          idx[io + i + 2] = ix[i + (flip ? 1 : 2)] + vo;
        }
        vo += s.n;
        io += ix.length;
      }
      const g = new THREE.BufferGeometry();
      for (const k in A) g.setAttribute(k, new THREE.BufferAttribute(A[k].a, A[k].s));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      g.computeBoundingBox();
      const o = new THREE.Mesh(g, b.material);
      o.castShadow = b.shadow;
      o.receiveShadow = true;
      o.matrixAutoUpdate = false;
      o.name = 'batch';
      parent.add(o);
      this.tris += b.i / 3;
    }
    if (this.solid.length) {
      let n = 0,
        ni = 0;
      for (const { s } of this.solid) {
        n += s.n;
        ni += s.index.length;
      }
      const p = new Float32Array(n * 3),
        ix = new Uint32Array(ni);
      let vo = 0,
        io = 0;
      for (const { s, m } of this.solid) {
        const P = s.attrs.position.a,
          e = m.elements;
        for (let i = 0; i < s.n; i++) {
          const x = P[i * 3],
            y = P[i * 3 + 1],
            z = P[i * 3 + 2],
            o = (vo + i) * 3;
          p[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
          p[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          p[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        for (let i = 0; i < s.index.length; i++) ix[io + i] = s.index[i] + vo;
        vo += s.n;
        io += s.index.length;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setIndex(new THREE.BufferAttribute(ix, 1));
      this.zone.physics.addStatic(new THREE.Mesh(g));
      this.solidTris = ni / 3;
    }
    this.bins.clear();
    this.solid.length = 0;
  }
}
export const M4 = (x, y, z, yaw = 0, s = 1) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : s,
  );
export { clamp, lerp, smooth };
