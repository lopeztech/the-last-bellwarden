// OWNER: field team. The third-person camera: orbit, gentle auto-follow, look-ahead, collision, lock-on framing and scripted shots.
// yaw is the direction from Bram to the camera: at yaw = facing + PI the camera is behind him.
import * as THREE from 'three';
import { G, clamp, damp, dampAngle, lerp, smooth, ease } from '../../core/ctx.js';
import { calmMotion } from '../../core/device.js';
import { passes, talkView } from './talkshot.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _o = V(),
  _d = V(),
  _r = V(),
  _u = V(),
  _t = V(),
  _l = V(),
  _q = V();
/** how much room things take up in front of a camera */
const SIZE = {
  npc: { r: 0.6, h: 2.2 },
  sign: { r: 0.95, h: 2 },
  savePoint: { r: 1, h: 3.2 },
  breakable: { r: 0.5, h: 1 },
  chest: { r: 0.9, h: 1.3 },
  lantern: { r: 1.2, h: 4 },
};
const BASE = 8.4,
  FOV = 55,
  PITCH = 0.35;
const at = (x, out = V()) => {
  if (!x) return out;
  if (x.isVector3) return out.copy(x);
  if (x.isObject3D) return x.getWorldPosition(out).setY(out.y + 1.55);
  const e = x.root ?? x.position ?? x.pos;
  if (e?.isObject3D) return e.getWorldPosition(out).setY(out.y + (x.height ?? 2.2) * 0.72);
  return out.copy(e ?? out);
};
export class CameraRig {
  constructor(player) {
    this.p = player;
    this.camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.12, 900);
    this.yaw = Math.PI;
    this.pitch = PITCH;
    this.dist = BASE;
    this.want = BASE;
    this.zoom = 1;
    this.idle = 9;
    this.focus = V();
    this.ahead = V();
    this.groundY = 0;
    this.fy = 0;
    this.wide = 0;
    this.kick = 0;
    this.fov = FOV;
    this.occ = 1;
    this.game = { pos: V(), look: V(), fov: FOV };
    this.shotA = null;
    this.w = 0;
    this.cur = { pos: V(), look: V(), fov: FOV };
    this.lockW = 0;
    this.sinceCut = 0;
  }
  snap(yaw) {
    const p = this.p.position;
    this.yaw = yaw;
    this.pitch = PITCH;
    this.focus.set(p.x, p.y + 1.7, p.z);
    this.fy = this.groundY = p.y;
    this.ahead.set(0, 0, 0);
    this.wide = this.kick = 0;
    this.dist = BASE;
    this.occ = 1;
    this.idle = 9;
    this.shotA = null;
    this.w = 0;
    this.cut = true;
    this.stick = null;
  }
  /** camera-relative ground axes for input */
  forward(out) {
    const y = this.stick?.yaw ?? this.yaw;
    return out.set(-Math.sin(y), 0, -Math.cos(y));
  }
  /** The view is about to swing: directions keep their present meaning until the stick is let go or clearly turned */
  keepStick() {
    const m = G.input.move;
    this.stick = Math.hypot(m.x, m.y) > 0.2 ? { yaw: this.yaw, x: m.x, y: m.y } : null;
  }
  #stick() {
    const s = this.stick,
      m = G.input.move;
    if (
      s &&
      G.mode === 'field' &&
      this.p.control &&
      s.x * m.x + s.y * m.y < 0.7 * Math.hypot(s.x, s.y) * Math.hypot(m.x, m.y) + 0.01
    )
      this.stick = null;
  }
  /** Zones like the Tolling Road steer the view themselves: rail() gives {yaw, pitch, dist, lead, along} */
  #rail(r, dt) {
    this.#stick();
    const cut = this.cut;
    this.cut = false;
    this.yaw = cut ? r.yaw : dampAngle(this.yaw, r.yaw, 4.5, dt);
    this.pitch = cut ? r.pitch : damp(this.pitch, r.pitch, 4, dt);
    this.leadD = cut ? r.lead : damp(this.leadD ?? 0, r.lead, 3, dt);
    this.railD = cut ? r.dist : damp(this.railD ?? r.dist, r.dist, 3, dt);
  }
  update(dt, look) {
    const P = this.p,
      b = P.body,
      p = P.position,
      z = P.zone?.cam ?? {};
    if (!P.zone) return;
    const rm = calmMotion(),
      T = P.lock,
      free = G.mode === 'field' && P.control;
    // steering
    const rail = z.rail?.();
    if (rail) this.#rail(rail, dt);
    const steer = free && !rail && (Math.abs(look.x) > 1e-5 || Math.abs(look.y) > 1e-5);
    if (steer) {
      this.yaw += look.x;
      this.pitch = clamp(this.pitch - look.y, -0.45, 1.32);
      this.idle = 0;
    } else this.idle += dt;
    if (free && G.input.wheel) this.zoom = clamp(this.zoom + G.input.wheel * 0.08, 0.7, 1.35);
    const hs = Math.hypot(b.velocity.x, b.velocity.z);
    this.lockW = damp(this.lockW, T ? 1 : 0, 5, dt);
    if (T) {
      const a = Math.atan2(p.x - T.pos.x, p.z - T.pos.z);
      this.yaw = dampAngle(this.yaw, a, this.idle > 0.5 ? 4.5 : 0, dt);
      if (this.idle > 1) this.pitch = damp(this.pitch, 0.36, 2.5, dt);
    } else if (hs > 1.5 && free && !rail) {
      const wait = G.input.device === 'keyboard' ? 1.1 : 0.55,
        k = smooth(wait, wait + 0.9, this.idle);
      if (k > 0) {
        const s = (b.velocity.x * Math.cos(this.yaw) - b.velocity.z * Math.sin(this.yaw)) / hs,
          back = (b.velocity.x * Math.sin(this.yaw) + b.velocity.z * Math.cos(this.yaw)) / hs;
        this.yaw -= s * (1.15 - 0.35 * Math.max(0, back)) * Math.min(1.25, hs / 7.5) * k * dt;
        const g =
          b.grounded && b.groundNormal.y < 0.985
            ? clamp((b.velocity.x * b.groundNormal.x + b.velocity.z * b.groundNormal.z) / hs, -0.5, 0.5) * 0.4
            : 0;
        this.pitch = damp(this.pitch, (z.pitch ?? PITCH) + g, 0.9 * k, dt);
      }
    }
    // vertical: ride the ground, ignore small hops, follow big climbs and every fall
    const airborne = !b.grounded;
    if (!airborne) this.groundY = p.y;
    else if (p.y < this.groundY) this.groundY = p.y;
    const lift = Math.max(0, p.y - this.groundY - 2.75),
      aimY = this.groundY + lift;
    const down = aimY < this.fy;
    this.fy = damp(this.fy, aimY, airborne ? (down ? 13 : 7) : 7.5, dt);
    if (this.fy - p.y > 1.2) this.fy = p.y + 1.2;
    if (p.y - this.fy > 4.6) this.fy = p.y - 4.6;
    const big = airborne ? clamp((p.y - this.groundY - 2.4) / 5) : 0;
    this.wide = damp(
      this.wide,
      Math.max(big, P.gliding ? 0.75 : 0, P.speed > 9 ? 0.22 : 0),
      big > this.wide ? 1.8 : 1.3,
      dt,
    );
    this.ahead.x = damp(this.ahead.x, b.velocity.x * 0.17, 2.2, dt);
    this.ahead.z = damp(this.ahead.z, b.velocity.z * 0.17, 2.2, dt);
    const lk = this.lockW,
      H = 1.72;
    this.focus.set(p.x + this.ahead.x * (1 - lk), this.fy + H + this.wide * 0.5, p.z + this.ahead.z * (1 - lk));
    if (T || lk > 0.01) {
      if (T) (this.lockAt ??= V()).copy(T.pos).setY(T.pos.y + (T.lockY ?? 1));
      if (this.lockAt) {
        _t.copy(this.lockAt);
        const k = 0.4 * lk;
        const dl = Math.min(1, 9 / Math.max(1, _t.distanceTo(this.focus)));
        this.focus.lerp(_t, k * dl);
      }
    }
    if (rail) {
      this.focus.x += Math.sin(rail.along) * this.leadD;
      this.focus.z += Math.cos(rail.along) * this.leadD;
    }
    const base = (rail ? this.railD : (z.dist ?? BASE)) * this.zoom;
    this.want = base * (1 + this.wide * 0.42 + lk * 0.12);
    // collision: one hard ray down the middle, soft whiskers around it. Quick in, slow out.
    const cp = Math.cos(this.pitch),
      dir = _d.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp),
      ph = P.zone.physics;
    _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _u.crossVectors(dir, _r);
    const off = [];
    for (const h of ph.dynamic)
      if (h.noCam && h.enabled) {
        h.enabled = false;
        off.push(h);
      }
    _o.copy(this.focus);
    const up = ph.raycast(_q.set(p.x, p.y + 1, p.z), UP, this.focus.y - p.y - 0.6 + 0.3);
    if (up) _o.y = Math.min(_o.y, up.point.y - 0.3);
    let hard = this.want;
    const c = ph.raycast(_o, dir, this.want + 0.35);
    if (c) hard = Math.max(0.6, c.distance - 0.35);
    let soft = hard;
    for (const [x, y] of WHISK) {
      _t.copy(dir).multiplyScalar(this.want).addScaledVector(_r, x).addScaledVector(_u, y);
      const l = _t.length();
      _t.divideScalar(l);
      const h = ph.raycast(_o, _t, l);
      if (h) soft = Math.min(soft, Math.max(1.3, h.distance * 0.96));
    }
    for (const h of off) h.enabled = true;
    const goal = Math.min(hard, soft);
    this.dist =
      goal < this.dist
        ? Math.min(damp(this.dist, goal, 16, dt), hard)
        : damp(this.dist, goal, goal > this.want - 0.01 ? 3 : 2, dt);
    const g = this.game;
    g.look.copy(_o);
    g.pos.copy(_o).addScaledVector(dir, this.dist);
    const kick = rm ? 0 : Math.max(P.dashing ? 1 : 0, P.gliding ? 0.6 : 0);
    this.kick = damp(this.kick, kick, kick > this.kick ? 7 : 3.2, dt);
    g.fov = FOV + this.kick * 7 + this.wide * 3;
    // shots
    const s = this.shotA;
    let w = 0;
    if (s) {
      s.t += dt;
      const k = s.dur > 0 ? s.ease(clamp(s.t / s.dur)) : 1;
      if (s.out) w = 1 - k;
      else {
        w = 1;
        this.cur.pos.lerpVectors(s.from.pos, s.pos, k);
        this.cur.look.lerpVectors(s.from.look, s.look, k);
        this.cur.fov = lerp(s.from.fov, s.fov, k);
        if (!rm && s.drift && k >= 1) {
          const t = s.t - s.dur;
          _r.set(s.look.z - s.pos.z, 0, s.pos.x - s.look.x).normalize();
          this.cur.pos.addScaledVector(_r, Math.sin(t * 0.22) * 0.3);
          this.cur.pos.y += Math.sin(t * 0.31) * 0.06;
        }
      }
      if (s.t >= s.dur && s.res) {
        const r = s.res;
        s.res = null;
        r();
      }
      if (s.out && s.t >= s.dur) {
        this.shotA = null;
        w = 0;
      }
      if (this.shotA && !s.out) {
        if (G.mode === 'field' && !G.flow.busy) {
          if ((s.stale = (s.stale ?? 0) + dt) > 0.25) this.release(0.5);
        } else s.stale = 0;
      }
    }
    const C = this.camera;
    if (w <= 0) {
      C.position.copy(g.pos);
      _l.copy(g.look);
      this.fov = g.fov;
    } else {
      C.position.lerpVectors(g.pos, this.cur.pos, w);
      _l.lerpVectors(g.look, this.cur.look, w);
      this.fov = lerp(g.fov, this.cur.fov, w);
    }
    if (!s || s.out) {
      this.last ??= { pos: V(), look: V(), fov: FOV };
    }
    (this.last ??= { pos: V(), look: V(), fov: FOV }).pos.copy(C.position);
    this.last.look.copy(_l);
    this.last.fov = this.fov;
    C.up.set(0, 1, 0);
    C.lookAt(_l);
    if (Math.abs(C.fov - this.fov) > 0.004) {
      C.fov = this.fov;
      C.updateProjectionMatrix();
    }
    this.#aside();
    P.root.visible = !(P.hidden || (this.dist < 1.25 && w < 0.5));
  }
  /** Move to a framed view and hold it. Resolves on arrival. dur 0 cuts. */
  shot({ pos, look, fov = 45, dur = 1, ease: e = ease.inOut, drift = true } = {}) {
    const from = this.last
      ? { pos: this.last.pos.clone(), look: this.last.look.clone(), fov: this.last.fov }
      : { pos: this.camera.position.clone(), look: this.focus.clone(), fov: this.camera.fov };
    this.shotA?.res?.();
    const to = at(pos),
      lk = at(look ?? this.p);
    return new Promise(res => {
      this.shotA = {
        from,
        pos: to,
        look: lk,
        fov,
        dur,
        ease: typeof e === 'function' ? e : (ease[e] ?? ease.inOut),
        drift,
        t: 0,
        res,
      };
      if (dur <= 0) {
        this.shotA.t = 0;
      }
    });
  }
  /** Two-shot of a and b (Vector3, Object3D or entity), from where nothing hides b's face. */
  between(a, b, { dur = 0.7, fov = 36 } = {}) {
    const A = at(a),
      B = at(b),
      mid = V().lerpVectors(A, B, 0.5),
      ph = this.p.zone.physics,
      want = Math.max(1.6, Math.hypot(A.x - B.x, A.z - B.z)) * 0.8 + 4.6;
    const clear = (from, to) => {
      const o = V().copy(from),
        d = V().copy(to).sub(o),
        l = d.length();
      return !ph.raycast(o, d.divideScalar(l || 1), l);
    };
    const view = talkView({ a: A, b: B, things: this.#standing(A, B), clear, want, last: this.last?.pos });
    let pos = view && V().copy(view.pos);
    if (!pos) {
      const back = V().subVectors(this.camera.position, mid).normalize(),
        h = ph.raycast(mid, back, want);
      pos = mid.clone().addScaledVector(back, Math.max(1.8, h ? h.distance - 0.3 : want));
    } // a tight corner: look from where the camera is
    const r = this.shot({
      pos,
      look: mid.setY(mid.y - 0.85),
      fov: fov + clamp(want - pos.distanceTo(mid), 0, 4) * 6,
      dur,
    });
    this.shotA.two = true;
    this.shotA.faces = [A, B];
    return r;
  }
  /** Friends who would stand between the camera and two people talking are not drawn until the talk is over */
  #aside() {
    const s = this.shotA,
      faces = s?.two && !s.out ? s.faces : null;
    for (const f of this.p.party.list)
      f.actor.root.visible = !faces?.some(q => passes(s.pos, q, { pos: f.pos, r: 1.1, h: 2.8 }));
  }
  /** People and things near a talk that could hide a face. The two who talk are left out, and friends step aside (#aside). */
  #standing(A, B) {
    const near = p => Math.hypot(p.x - A.x, p.z - A.z) < 9,
      talker = p => [A, B].some(q => Math.hypot(p.x - q.x, p.z - q.z) < 0.3);
    const props = this.p.zone.entities.list
      .filter(e => SIZE[e.kind] && e.root?.visible !== false && near(e.pos))
      .map(e => ({ pos: e.pos, ...SIZE[e.kind] }));
    for (const pos of this.p.zone.lanterns ?? []) if (near(pos)) props.push({ pos, ...SIZE.lantern });
    return props.filter(t => !talker(t.pos));
  }
  release(dur = 0.8) {
    const s = this.shotA;
    if (!s || s.out) return Promise.resolve();
    s.res?.();
    this.cur.pos.copy(this.last.pos);
    this.cur.look.copy(this.last.look);
    this.cur.fov = this.last.fov;
    return new Promise(res => {
      this.shotA = { out: true, t: 0, dur, ease: ease.inOut, res };
      if (dur <= 0) {
        this.shotA = null;
        res();
      }
    });
  }
}
const UP = V(0, 1, 0),
  WHISK = [
    [0.42, 0],
    [-0.42, 0],
    [0, 0.35],
    [0, -0.35],
  ];
