// Battle camera. Shots are {pos, look, fov, roll} where pos/look are Vector3 or functions evaluated every frame, so a shot can ride along with a runner.
import * as THREE from 'three';
import { G, clamp, damp, ease, lerp } from '../core/ctx.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  val = (v, o) => (typeof v === 'function' ? (v(o) ?? o) : v);
const _p = V(),
  _l = V(),
  _a = V();
/** held sideways on a phone, the menu covers the lower left, so the line-up stands further right */
const PHONE = matchMedia('(max-height: 500px) and (orientation: landscape)');
export class Director {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 900);
    this.shot = null;
    this.from = { p: V(), l: V(), f: 36, r: 0 };
    this.cur = { p: V(0, 5, 16), l: V(0, 1.4, 0), f: 36, r: 0 };
    this.t = 1;
    this.dur = 0;
    this.e = ease.inOut;
    this.time = 0;
    this.big = 1;
    this.n = 0;
    this.last = '';
    this.shift = 0;
    this.shiftT = 0;
  }
  /** instant change */
  cut(shot) {
    this.shot = shot;
    this.t = 1;
    this.dur = 0;
    this.age = 0;
    return this;
  }
  /** glide from wherever the camera is now */
  to(shot, dur = 0.8, e = ease.inOut) {
    this.from.p.copy(this.cur.p);
    this.from.l.copy(this.cur.l);
    this.from.f = this.cur.f;
    this.from.r = this.cur.r;
    this.shot = shot;
    this.t = 0;
    this.dur = dur;
    this.e = e;
    this.age = 0;
    return this;
  }
  update(dt) {
    const s = this.shot;
    if (!s) return;
    this.shiftT = s.shift ?? 0;
    this.time += dt;
    this.age = (this.age ?? 0) + dt;
    const c = this.camera;
    val(s.pos, _p) !== _p && _p.copy(val(s.pos, _p));
    val(s.look, _l) !== _l && _l.copy(val(s.look, _l));
    let f = s.fov ?? 36,
      r = s.roll ?? 0;
    if (s.push) {
      _a.copy(_l).sub(_p).normalize();
      _p.addScaledVector(_a, s.push * Math.min(this.age, 4));
    }
    if (s.dolly) _p.addScaledVector(s.dolly, this.age);
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur);
      const k = this.e(this.t);
      _p.lerpVectors(this.from.p, _p, k);
      _l.lerpVectors(this.from.l, _l, k);
      f = lerp(this.from.f, f, k);
      r = lerp(this.from.r, r, k);
    }
    const q = s.still ? 0 : (s.shaky ?? 1),
      T = this.time;
    _p.x += Math.sin(T * 0.53) * 0.05 * q;
    _p.y += Math.sin(T * 0.71 + 1) * 0.035 * q;
    if (_p.y < 0.35 && !s.low) _p.y = 0.35;
    this.cur.p.copy(_p);
    this.cur.l.copy(_l);
    this.cur.f = f;
    this.cur.r = r;
    c.position.copy(_p);
    c.up.set(0, 1, 0);
    c.lookAt(_l);
    if (r) c.rotateZ(r); // keep the whole line-up in frame on narrow panes
    const asp = c.aspect || 1.6,
      k = Math.max(1, 1.5 / asp),
      F = (2 * Math.atan(Math.tan((f * Math.PI) / 360) * Math.min(1.75, k)) * 180) / Math.PI;
    this.shift = damp(this.shift, this.shiftT, 5, dt);
    if (Math.abs(c.fov - F) > 0.001 || this._sh !== this.shift || this._as !== asp) {
      this._sh = this.shift;
      this._as = asp;
      c.fov = F;
      // three.js takes the camera's aspect from these numbers, so they must keep the screen's shape
      const w = 1000 * asp;
      if (Math.abs(this.shift) > 0.002) c.setViewOffset(w, 1000, this.shift * w, 0, w, 1000);
      else c.clearViewOffset();
      c.updateProjectionMatrix();
    }
    c.updateMatrixWorld();
    if (s.dof) G.gfx.setDof(_p.distanceTo(_l), s.dof);
    else if (this._dof) G.gfx.setDof(0);
    this._dof = !!s.dof;
  }
  // ---------------------------------------------------------------- shot library (heroes at -x, foes at +x, camera stays on the +z side)
  /** the resting view: slow drift around the line-up */
  wide(o = {}) {
    const b = this.big;
    return {
      pos: v => {
        const T = this.time,
          a = -0.16 + Math.sin(T * 0.17) * 0.17,
          r = b > 1 ? 18.5 : 15.4;
        return v.set(
          Math.sin(a) * r + (b > 1 ? -2.4 : 0),
          (b > 1 ? 3.4 : 4.25) + Math.sin(T * 0.23) * 0.3,
          Math.cos(a) * r,
        );
      },
      look: v => v.set(b > 1 ? 1.5 : 0.1, b > 1 ? 3.3 : 1.3, -0.6),
      fov: b > 1 ? 40 : 34,
      ...o,
    };
  }
  /** over the shoulder of the hero who is choosing */
  command(u) {
    const b = this.big,
      h = u.home,
      phone = PHONE.matches;
    return b > 1
      ? {
          pos: v => v.set(h.x - 4.6, 2.5, h.z + 2.7 + Math.sin(this.time * 0.3) * 0.25),
          look: v => v.set(3.4, 3.1, h.z * 0.2 - 0.9),
          fov: 48,
          shift: phone ? -0.12 : 0,
        }
      : {
          pos: v => v.set(h.x - (phone ? 5.2 : 4.3), phone ? 3.9 : 3.45, h.z + 1.9 + Math.sin(this.time * 0.3) * 0.22),
          look: v => v.set(1.6, phone ? 0.1 : 0.55, h.z * 0.3 - 0.35),
          fov: 40,
          shift: phone ? -0.12 : 0,
        };
  }
  /** looking at one or more foes while targeting */
  target(units) {
    const c = V();
    units.forEach(u => c.add(u.root.position));
    c.divideScalar(units.length);
    const h = Math.max(...units.map(u => u.height)),
      far = 5.5 + h * 1.6 + (units.length - 1) * 1.7;
    return {
      pos: V(c.x - far * 0.78, 1.5 + h * 0.62, c.z + far * 0.72),
      look: V(c.x - 0.4, h * 0.52, c.z),
      fov: 36,
      shift: 0.07,
    };
  }
  ally(units) {
    const c = V();
    units.forEach(u => c.add(u.root.position));
    c.divideScalar(units.length);
    const d = 4.6 + (units.length - 1) * 1.5;
    return { pos: V(c.x + d * 0.92, 2.0, c.z + d * 0.72), look: V(c.x, 1.15, c.z), fov: 36, push: 0.18 };
  }
  /** follow a runner towards a target; picks between three angles without repeating itself */
  chase(u, t) {
    let pick = ['side', 'behind', 'front'].filter(k => k !== this.last)[this.n++ % 2];
    for (let i = 0; i < 3; i++) {
      const S = this.#chase(pick, u, t);
      if (this.clear(S.pos(V()), S.look(V()), [u, t])) break;
      pick = { side: 'behind', behind: 'front', front: 'side' }[pick];
    }
    this.last = pick;
    return this.#chase(pick, u, t);
  }
  /** false when some other fighter would fill the foreground */
  clear(p, l, but) {
    const d = l.clone().sub(p),
      n = d.length();
    d.divideScalar(n);
    for (const u of this.units?.() ?? []) {
      if (but.includes(u) || u.gone || !u.root.visible) continue;
      _a.copy(u.root.position)
        .setY(u.height * 0.5)
        .sub(p);
      const a = _a.dot(d);
      if (a < 0.2 && _a.length() > u.radius + 1) continue;
      if (a < n * 0.8 && _a.addScaledVector(d, -a).length() < u.radius + 0.75 + a * 0.1) return false;
    }
    return true;
  }
  #chase(pick, u, t) {
    const p = u.root.position,
      q = t.root.position,
      s = Math.sign(q.x - p.x) || 1,
      big = Math.max(t.height, u.height),
      k = clamp(big / 2.3, 1, 3.4);
    if (big > 4.6) {
      const w = pick === 'side' ? 7.6 : 4.6;
      return {
        pos: v =>
          v.set(
            Math.min(p.x, q.x) - (pick === 'side' ? 4.6 : 6.2),
            pick === 'front' ? 1.3 : 3.1,
            Math.max(p.z, q.z) + w,
          ),
        look: v => v.set(lerp(p.x, q.x, 0.72), big * 0.4, lerp(p.z, q.z, 0.6)),
        fov: 50,
      };
    } // giants: always stand well outside their armour
    if (pick === 'side')
      return {
        pos: v => v.set(lerp(p.x, q.x, 0.55), 1.35 + 0.35 * k, Math.max(p.z, q.z) + 5.4 + 1.5 * k),
        look: v => v.set(lerp(p.x, q.x, 0.55), 0.95 * Math.sqrt(k), lerp(p.z, q.z, 0.5)),
        fov: 40,
      };
    if (pick === 'behind')
      return {
        pos: v => v.set(p.x - s * (3.1 + k * 0.4), 1.9 + 0.2 * k, p.z + 2.6),
        look: v => v.set(q.x, 0.9 * k, q.z),
        fov: 46,
      };
    return {
      pos: v => v.set(q.x + s * (1.9 + 0.9 * k), 1.3 + 0.5 * k, q.z + 3.1 + 0.8 * k),
      look: v => v.set(lerp(p.x, q.x, 0.45), 1.1 * Math.sqrt(k), lerp(p.z, q.z, 0.5)),
      fov: 44,
    };
  }
  /** hero face, low, for casting */
  caster(u) {
    const p = u.root.position,
      s = u.f.side === 'hero' ? 1 : -1,
      h = u.height;
    return {
      pos: V(p.x + s * (2.3 + h * 0.75), h * 0.62, p.z + 1.9 + h * 0.55),
      look: V(p.x, h * 0.62, p.z - 0.1),
      fov: 38,
      push: 0.55,
      roll: s * 0.05,
    };
  }
  /** the thing being hit, wide enough for a spell */
  impact(units, o = {}) {
    const c = V();
    units.forEach(u => c.add(u.root.position));
    c.divideScalar(units.length);
    const s = units[0].f.side === 'hero' ? -1 : 1,
      h = Math.max(...units.map(u => u.height)),
      d = 5.2 + h * 1.25 + (units.length - 1) * 1.6;
    return {
      pos: V(c.x - s * d * 0.66, 0.9 + h * 0.55, c.z + d * 0.82),
      look: V(c.x, h * 0.5, c.z),
      fov: 38,
      push: 0.25,
      ...o,
    };
  }
  /** heroes' backs in front, attacker beyond: used when a foe winds up */
  threat(u, targets) {
    const c = V();
    targets.forEach(x => c.add(x.root.position));
    c.divideScalar(Math.max(1, targets.length));
    const p = u.root.position;
    return {
      pos: V(c.x - 3.0 - (targets.length > 1 ? 1.4 : 0), 1.85, c.z + 2.7 + (targets.length > 1 ? 1.4 : 0)),
      look: v => v.set(lerp(c.x, p.x, 0.8), u.height * 0.42, lerp(c.z, p.z, 0.7)),
      fov: 44,
      push: 0.3,
    };
  }
}
