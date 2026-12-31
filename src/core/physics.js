// Capsule-vs-triangles collision on three-mesh-bvh. One static BVH plus moving kinematic colliders.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const _b = new THREE.Box3(),
  _s = new THREE.Line3(),
  _s2 = new THREE.Line3(),
  _t = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _r = new THREE.Ray(),
  _p = new THREE.Vector3(),
  _n3 = new THREE.Matrix3(),
  _dy = new THREE.Vector3();
function posOnly(mesh, matrix) {
  // position-only float copy in world space (handles quantized + instanced sources)
  const src = mesh.geometry,
    pa = src.attributes.position,
    out = [],
    idx = [],
    ix = src.index;
  const mats = mesh.isInstancedMesh
    ? Array.from({ length: mesh.count }, (_, i) => {
        const m = new THREE.Matrix4();
        mesh.getMatrixAt(i, m);
        return m.premultiply(matrix);
      })
    : [matrix];
  let base = 0;
  for (const m of mats) {
    const flip = m.determinant() < 0;
    for (let i = 0; i < pa.count; i++) {
      _t.fromBufferAttribute(pa, i).applyMatrix4(m);
      out.push(_t.x, _t.y, _t.z);
    }
    const n = ix ? ix.count : pa.count;
    for (let i = 0; i < n; i += 3) {
      const a = ix ? ix.getX(i) : i,
        b = ix ? ix.getX(i + 1) : i + 1,
        c = ix ? ix.getX(i + 2) : i + 2;
      flip ? idx.push(base + a, base + c, base + b) : idx.push(base + a, base + b, base + c);
    }
    base += pa.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out), 3));
  g.setIndex(idx);
  return g;
}
export class Physics {
  constructor() {
    this.parts = [];
    this.bvh = null;
    this.dynamic = new Set();
    this.gravity = -32;
  }
  /** Bake every mesh under obj (world space). Skips userData.noCollide subtrees. Call before build(). */
  addStatic(obj) {
    obj.updateWorldMatrix(true, true);
    const walk = o => {
      if (o.userData.noCollide) return;
      if (o.isMesh && !o.isSkinnedMesh && o.geometry.attributes.position) this.parts.push(posOnly(o, o.matrixWorld));
      o.children.forEach(walk);
    };
    walk(obj);
  }
  /** Invisible collision box: centre, full size, yaw, optional pitch (for ramps over stairs) */
  addBox(center, size, yaw = 0, pitch = 0) {
    const g = new THREE.BoxGeometry(size.x, size.y, size.z);
    this.parts.push(
      posOnly(
        { geometry: g },
        new THREE.Matrix4().compose(
          center.clone(),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')),
          new THREE.Vector3(1, 1, 1),
        ),
      ),
    );
  }
  addCylinder(center, radius, height, seg = 10) {
    const g = new THREE.CylinderGeometry(radius, radius, height, seg);
    this.parts.push(posOnly({ geometry: g }, new THREE.Matrix4().makeTranslation(center.x, center.y, center.z)));
  }
  build() {
    if (!this.parts.length) {
      this.bvh = null;
      return;
    }
    const g = mergeGeometries(this.parts, false);
    this.parts.length = 0;
    this.bvh = new MeshBVH(g);
    this.geometry = g;
  }
  /** Kinematic collider that follows obj. Move/rotate obj freely (scale must stay 1); riders are carried. Returns handle {enabled, remove(), onStand?, tag}. */
  addDynamic(obj, opts = {}) {
    obj.updateWorldMatrix(true, true);
    const inv = _m.copy(obj.matrixWorld).invert().clone();
    const gs = [];
    if (opts.geometry) gs.push(posOnly({ geometry: opts.geometry }, new THREE.Matrix4()));
    else
      obj.traverse(o => {
        if (o.isMesh && !o.isSkinnedMesh && !o.userData.noCollide)
          gs.push(posOnly(o, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)));
      });
    const h = {
      obj,
      bvh: new MeshBVH(mergeGeometries(gs, false)),
      prev: obj.matrixWorld.clone(),
      cur: obj.matrixWorld.clone(),
      enabled: true,
      onStand: null,
      tag: null,
      ...opts,
      remove: () => this.dynamic.delete(h),
    };
    this.dynamic.add(h);
    return h;
  }
  /** Call once per frame AFTER platforms moved and BEFORE bodies move. */
  sync() {
    for (const h of this.dynamic) {
      h.prev.copy(h.cur);
      h.obj.updateWorldMatrix(true, false);
      h.cur.copy(h.obj.matrixWorld);
    }
  }
  /** Body = {position (feet), velocity, radius, height, grounded, groundNormal, ground, airTime, wall} */
  static body(o = {}) {
    return {
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      radius: 0.45,
      height: 2.1,
      grounded: false,
      groundNormal: new THREE.Vector3(0, 1, 0),
      ground: null,
      airTime: 0,
      wall: null,
      stepDown: 0.35,
      maxSlope: 0.62,
      ...o,
    };
  }
  /** Integrates position by velocity (gravity is the caller's job), depenetrates, sets grounded/groundNormal/ground/wall. */
  move(b, dt) {
    if (b.ground && b.ground.enabled) {
      const h = b.ground;
      _m.copy(h.prev).invert().premultiply(h.cur);
      b.position.applyMatrix4(_m);
    }
    const was = b.grounded;
    b.grounded = false;
    b.wall = null;
    b.ground = null;
    let best = -1;
    const steps = Math.min(8, Math.max(1, Math.ceil((b.velocity.length() * dt) / (b.radius * 0.5))));
    for (let s = 0; s < steps; s++) {
      b.position.addScaledVector(b.velocity, dt / steps);
      best = Math.max(best, this.#resolve(b));
    }
    if (was && !b.grounded && b.velocity.y <= 0.01) {
      // hug slopes and small steps down
      const y = b.position.y,
        hit = this.raycast(_dy.copy(b.position).setY(y + 0.3), DOWN, 0.3 + b.stepDown);
      if (hit && hit.normal.y > b.maxSlope) {
        b.position.y = hit.point.y;
        b.grounded = true;
        b.groundNormal.copy(hit.normal);
        b.ground = hit.collider;
      }
    }
    if (b.grounded) {
      if (b.velocity.y < 0) b.velocity.y = 0;
      b.airTime = 0;
      if (b.ground?.onStand) b.ground.onStand(b);
    } else b.airTime += dt;
    return b;
  }
  #resolve(b) {
    let best = -1;
    const one = (bvh, h) => {
      const M = h?.cur,
        I = h ? _m.copy(M).invert() : null;
      _s.start.set(b.position.x, b.position.y + b.radius, b.position.z);
      _s.end.set(b.position.x, b.position.y + b.height - b.radius, b.position.z);
      const sx = _s.start.x,
        sy = _s.start.y,
        sz = _s.start.z;
      if (h) {
        _s.start.applyMatrix4(I);
        _s.end.applyMatrix4(I);
      }
      _s2.copy(_s);
      _b.makeEmpty().expandByPoint(_s.start).expandByPoint(_s.end).expandByScalar(b.radius);
      const contacts = [];
      bvh.shapecast({
        intersectsBounds: x => x.intersectsBox(_b),
        intersectsTriangle: tri => {
          const d = tri.closestPointToSegment(_s, _t, _c);
          if (d < b.radius) {
            const depth = b.radius - d;
            if (d < 1e-5) {
              tri.getNormal(_d);
            } else _d.copy(_c).sub(_t).divideScalar(d);
            _s.start.addScaledVector(_d, depth);
            _s.end.addScaledVector(_d, depth);
            contacts.push(_d.clone());
          }
        },
      });
      if (!contacts.length) return;
      if (h) _s.start.applyMatrix4(M);
      _d.set(_s.start.x - sx, _s.start.y - sy, _s.start.z - sz);
      b.position.add(_d);
      if (h) _n3.getNormalMatrix(M);
      for (const n of contacts) {
        if (h) n.applyMatrix3(_n3).normalize();
        if (n.y > b.maxSlope) {
          if (n.y > best) {
            best = n.y;
            b.groundNormal.copy(n);
            b.ground = h ?? null;
          }
          if (b.velocity.y <= 0.5) b.grounded = true;
        } else if (Math.abs(n.y) < 0.5) {
          b.wall = n;
        }
        const vn = b.velocity.dot(n);
        if (vn < 0 && !(n.y > b.maxSlope && b.velocity.y > 0)) b.velocity.addScaledVector(n, -vn);
      }
    };
    if (this.bvh) one(this.bvh, null);
    for (const h of this.dynamic) if (h.enabled) one(h.bvh, h);
    return best;
  }
  /** Nearest hit {point, normal, distance, collider|null} or null. opts.skipDynamic */
  raycast(origin, dir, far = 1e3, opts = {}) {
    let out = null;
    const test = (bvh, h) => {
      _r.origin.copy(origin);
      _r.direction.copy(dir);
      if (h) {
        _m.copy(h.cur).invert();
        _r.applyMatrix4(_m);
      }
      const x = bvh.raycastFirst(_r, THREE.DoubleSide, 0, out ? out.distance : far);
      if (x && x.distance < (out ? out.distance : far)) {
        const n = x.face.normal.clone();
        const p = x.point.clone();
        if (h) {
          p.applyMatrix4(h.cur);
          n.transformDirection(h.cur);
        }
        if (n.dot(dir) > 0) n.negate();
        out = { point: p, normal: n, distance: x.distance, collider: h ?? null };
      }
    };
    if (this.bvh) test(this.bvh, null);
    if (!opts.skipDynamic) for (const h of this.dynamic) if (h.enabled) test(h.bvh, h);
    return out;
  }
  /** Ground height under x,z looking down from y (default very high). null when there is nothing. */
  groundY(x, z, y = 400) {
    return this.raycast(_p.set(x, y, z), DOWN, 2000)?.point.y ?? null;
  }
}
const DOWN = new THREE.Vector3(0, -1, 0);
