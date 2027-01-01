// OWNER: field team. Bram on foot: movement, jumping, glide, pound, sword, lock-on, hurt and recovery. Camera in field/camera.js, party in field/followers.js.
// Jump numbers are tuned to the contract and checked by /tmp-style tests: 2.6 / 4.6 apex, 6 / 10 / 14 gaps. Change them only together with the level teams.
import * as THREE from 'three';
import { G, clamp, damp, dampAngle, lerp, wait } from '../core/ctx.js';
import { slip } from '../core/trouble.js';
import { Physics } from '../core/physics.js';
import { createActor } from './character.js';
import { CameraRig } from './field/camera.js';
import { Followers } from './field/followers.js';
import { Canopy } from './field/canopy.js';
import { Toast } from './field/toast.js';
import { calmMotion } from '../core/device.js';
import { sys, snd, fx, shake } from './field/common.js';
import { memberStats } from '../data/party.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
  UP = V(0, 1, 0),
  DOWN = V(0, -1, 0),
  PI = Math.PI;
export const MOVE = {
  walk: 3,
  run: 7.5,
  dash: 10.5,
  accel: 62,
  brake: 52,
  air: 27,
  airBrake: 9,
  turnAir: 20,
  jump: 12.82,
  jump2: 11.25,
  up: 32,
  upLaunch: 29.5,
  down: 41,
  hangV: 1.8,
  hang: 0.6,
  cut: 3.6,
  terminal: 26,
  coyote: 0.12,
  kindly: 1.5, // on a touch screen, where a thumb cannot feel the button, both of these are this much longer
  buffer: 0.13,
  glideSink: 2.2,
  glideSpeed: 9,
  pound: 34,
  poundJump: 16.4,
  stomp: 11.5,
  stompHigh: 15,
};
const COMBO = [
  // clip, playback speed, hit window (s), when the next swing may start, end, lunge
  {
    clip: '1H_Melee_Attack_Slice_Diagonal',
    speed: 2.3,
    from: 0.13,
    to: 0.25,
    next: 0.3,
    end: 0.44,
    lunge: 6.5,
    at: 0.06,
    snd: 'swing1',
  },
  {
    clip: '1H_Melee_Attack_Slice_Horizontal',
    speed: 2.3,
    from: 0.13,
    to: 0.27,
    next: 0.31,
    end: 0.46,
    lunge: 7,
    at: 0.06,
    snd: 'swing2',
  },
  {
    clip: '1H_Melee_Attack_Chop',
    speed: 1.9,
    from: 0.2,
    to: 0.33,
    next: 0.5,
    end: 0.62,
    lunge: 10.5,
    at: 0.12,
    snd: 'swing3',
    heavy: true,
  },
];
const _f = V(),
  _r = V(),
  _a = V(),
  _b = V(),
  _h = V(),
  _o = V();
const kindly = () => (G.input.device === 'touch' ? MOVE.kindly : 1);
export class Player {
  constructor() {
    this.char = createActor('knight');
    this.root = new THREE.Group();
    this.root.name = 'bram';
    this.squashG = new THREE.Group();
    this.spinG = new THREE.Group();
    this.spinG.position.y = 1.05;
    this.char.root.position.y = -1.05;
    this.spinG.add(this.char.root);
    this.squashG.add(this.spinG);
    this.root.add(this.squashG);
    this.body = Physics.body({ stepDown: 0 });
    this.position = this.body.position;
    this.height = 2.2;
    this.radius = 0.45;
    this.yaw = 0;
    this.wish = V();
    this.speed = 0;
    this.control = true;
    this.invuln = 0;
    this.hidden = false;
    this.state = 'free';
    this.lock = null;
    this.gliding = false;
    this.dashing = false;
    this.updraft = null;
    this.pushing = 0;
    this.rig = new CameraRig(this);
    this.camera = this.rig.camera;
    this.party = new Followers(this);
    this.canopy = new Canopy();
    this.root.add(this.canopy.root);
    this.toast = new Toast(this);
    this.tipA = new THREE.Object3D();
    this.tipB = new THREE.Object3D();
    this.tipA.position.y = 0.3;
    this.tipB.position.y = 1.42;
    this.char.handR?.add(this.tipA, this.tipB);
    this.canopyLight = null;
    this.coyote = this.buf = this.t = this.atk = 0;
    this.combo = -1;
    this.queue = false;
    this.air2 = true;
    this.airAtk = true;
    this.sq = this.sqv = 0;
    this.lean = this.pitchLean = 0;
    this.stepY = 0;
    this.spin = 0;
    this.spinAxis = 'x';
    this.spinTo = 0;
    this.spinT = 0;
    this.carry = V();
    this.launchT = 0;
    this.launched = false;
    this.skid = 0;
    this.land = 0;
    this.idleT = 0;
    this.stepPhase = 0;
    this.safe = V();
    this.safeT = 0;
    this.stuck = 0;
    this.hitSet = new Set();
    this.poundJ = 0;
    this.fallT = 0;
    this.prevVy = 0;
    this.airY = 0;
    this.headSt = {};
    this.ringM = null;
    this.prompted = null;
    this.actT = 0;
    this.ringM = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.62, 28).rotateX(-PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xfff4dc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    this.ringM.renderOrder = 2;
    this.ringM.userData.noCollide = true;
  }
  // ---- kept for others: camera angles as plain properties
  get camYaw() {
    return this.rig.yaw;
  }
  set camYaw(v) {
    this.rig.yaw = v;
  }
  get camPitch() {
    return this.rig.pitch;
  }
  set camPitch(v) {
    this.rig.pitch = v;
  }
  get camDist() {
    return this.rig.dist;
  }
  set camDist(v) {
    this.rig.dist = v;
  }
  shot(o) {
    return this.rig.shot(o);
  }
  shotBetween(a, b, o) {
    return this.rig.between(a, b, o);
  }
  releaseShot(d) {
    return this.rig.release(d);
  }
  enter(zone, spawn) {
    this.zone = zone;
    const s = sys(zone);
    zone.scene.add(this.root, this.ringM);
    this.blobZone?.field?.blobs.remove(this.blob);
    this.blob = s.blobs.add({ pos: V(), normal: V(0, 1, 0), r: 0.8 });
    this.blobZone = zone;
    this.party.enter(zone);
    this.lock = null;
    this.state = 'free';
    this.recovering = false;
    this.pose = null; // a clip a story scene holds Bram in
    this.body.ground = null;
    this.teleport(spawn.pos, spawn.yaw ?? 0);
  }
  /** Put Bram somewhere at once. The camera snaps behind him. */
  teleport(pos, yaw = this.yaw, { camera = true } = {}) {
    const b = this.body;
    b.position.copy(pos);
    b.velocity.set(0, 0, 0);
    b.grounded = false;
    b.ground = null;
    this.carry.set(0, 0, 0);
    this.yaw = yaw;
    this.safe.copy(pos);
    this.safeYaw = yaw;
    this.speed = 0;
    this.endAttack();
    this.state = 'free';
    this.stepY = 0;
    this.spinT = 0;
    this.launched = false;
    this.gliding = false;
    const g = this.zone?.physics.raycast(_o.copy(pos).setY(pos.y + 1), DOWN, 4);
    if (g && Math.abs(g.point.y - pos.y) < 1.2) {
      b.position.y = g.point.y;
      b.grounded = true;
      b.groundNormal.copy(g.normal);
    }
    if (camera) this.rig.snap(yaw + PI);
    this.party.gather(true);
    this.airY = b.position.y;
  }
  setControl(v) {
    this.control = v;
    if (!v) {
      this.wish.set(0, 0, 0);
      this.dashing = false;
    }
  }
  faceTo(p) {
    this.face = Math.atan2(p.x - this.position.x, p.z - this.position.z);
  }
  /** play a one-off clip on Bram and return to normal after */
  act(clip, { speed = 1, hold = 0 } = {}) {
    const d = this.char.duration(clip) / speed;
    this.actT = d + hold;
    return this.char.act(clip, { speed, fade: 0.12 });
  }
  celebrate(hold = 0.6) {
    if (hold <= 0) return;
    this.act('Cheer', { speed: 1.3, hold: hold - 1 });
  }
  squash(v = 1) {
    this.sqv -= v * 5;
  }
  collectPulse() {
    if (this.sqv < 1.2) this.sqv += 0.5;
  }
  /** thrown upward or along a vector (springs). Control is loosened for `lock` seconds. */
  launch(vel, lock = 0) {
    const b = this.body;
    b.velocity.copy(vel);
    if (!lock) {
      b.velocity.x += this.wish.x;
      b.velocity.z += this.wish.z;
    }
    b.grounded = false;
    b.ground = null;
    this.carry.set(0, 0, 0);
    this.endAttack();
    this.state = 'free';
    this.gliding = false;
    this.air2 = this.airAtk = true;
    this.launched = true;
    this.launchT = lock;
    this.coyote = 0;
    this.buf = 0;
    this.jumping = false;
    this.sq = -0.25;
    this.sqv = 7;
    this.rig.groundY = Math.min(this.rig.groundY, this.position.y);
    this.char.play('Jump_Start', { loop: false, fade: 0.06, speed: 1.6 });
    this.flip(0.5, 1);
  }
  bounce(v) {
    const b = this.body;
    b.velocity.y = v;
    b.grounded = false;
    b.ground = null;
    this.air2 = this.airAtk = true;
    this.launched = true;
    this.launchT = 0;
    this.state = 'free';
    this.jumping = false;
    this.sq = -0.3;
    this.sqv = 6;
    this.coyote = 0;
    this.char.play('Jump_Start', { loop: false, fade: 0.05, speed: 1.6 });
  }
  knock(from, power = 6) {
    _a.copy(this.position).sub(from).setY(0).normalize();
    this.body.velocity.set(_a.x * power, 4, _a.z * power);
    this.body.grounded = false;
    this.body.ground = null;
    this.launchT = 0.35;
    this.launched = true;
  }
  /** {from, amount (share of max HP), up} . Never knocks Bram out: field damage stops at 1 HP. */
  hurt({ from, amount = 0.08, up = 7, power = 6.5 } = {}) {
    if (this.invuln > 0 || this.recovering || G.mode !== 'field') return false;
    this.drain(amount);
    this.endAttack();
    this.gliding = false;
    this.state = 'hurt';
    this.t = 0.42;
    this.invuln = 1.7;
    _a.copy(this.position)
      .sub(from ?? this.position)
      .setY(0);
    if (_a.lengthSq() < 0.01) _a.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _a.normalize();
    const b = this.body;
    b.velocity.set(_a.x * power, up, _a.z * power);
    b.grounded = false;
    b.ground = null;
    this.launched = true;
    this.yaw = Math.atan2(-_a.x, -_a.z);
    this.char.play('Hit_A', { loop: false, fade: 0.05, speed: 1.2 });
    this.char.flash(0xff6b57, 1);
    this.sq = -0.25;
    snd('hurt', this.position);
    fx('hurt', _b.copy(this.position).setY(this.position.y + 1.2), { color: 0xff6b57 });
    G.gfx.hitStop(0.07);
    shake(0.28, 0.25);
    G.bus.emit('hurt', { amount });
    return true;
  }
  drain(k) {
    const m = G.state.party.find(q => q.id === 'bram') ?? G.state.party[0];
    if (!m) return;
    let max = 60;
    try {
      max = memberStats(m).hpMax;
    } catch {}
    if (m.hp > 1) m.hp = Math.max(1, Math.round(m.hp - max * k));
    G.bus.emit('party', { id: m.id, hurt: true });
  }
  partyCast(id, target, o) {
    return this.party.cast(id, target, o);
  }
  followerSpots() {
    return this.party.spots();
  }

  update(dt) {
    if (!this.zone) return;
    if (this.zone.drive) return this.zone.drive(this, dt); // the Sky Run moves him by its own rules
    const i = G.input,
      b = this.body,
      ph = this.zone.physics;
    if (dt <= 0) {
      this.present(0);
      this.rig.update(0, ZERO);
      return;
    }
    const on = G.mode === 'field' && this.control && !this.recovering;
    this.#timers(dt);
    // ---- intent, relative to the camera
    this.wish.set(0, 0, 0);
    let mag = 0;
    if (on) {
      mag = Math.min(1, Math.hypot(i.move.x, i.move.y));
      if (mag > 0.06) {
        this.rig.forward(_f);
        _r.set(-_f.z, 0, _f.x);
        this.wish.copy(_f).multiplyScalar(i.move.y).addScaledVector(_r, i.move.x).normalize();
      } else mag = 0;
    }
    const wasDash = this.dashing;
    this.dashing = on && mag > 0.5 && i.held('dash') && (b.grounded || wasDash) && this.state !== 'pound';
    if (this.dashing && !wasDash && b.grounded) {
      snd('dash', this.position);
      fx('dash', this.position, { dir: this.wish });
      this.sqv += 2;
      const h = Math.hypot(b.velocity.x, b.velocity.z);
      if (h < 9) {
        b.velocity.x = this.wish.x * 9;
        b.velocity.z = this.wish.z * 9;
      }
    }
    if (on) {
      if (i.pressed('jump')) this.buf = MOVE.buffer * kindly();
      if (i.pressed('attack')) this.#attack();
      if (i.pressed('pound')) this.#pound();
      if (i.pressed('lock')) this.#toggleLock();
    }
    this.#lockUpdate(on);
    const target =
      mag === 0
        ? 0
        : this.dashing
          ? MOVE.dash
          : this.lock && b.grounded
            ? 6.2 * mag
            : mag < 0.42
              ? (MOVE.walk * mag) / 0.42
              : lerp(MOVE.walk, MOVE.run, (Math.min(mag, 0.92) - 0.42) / 0.5);
    this.wish.multiplyScalar(target);
    if (on && this.buf > 0) this.#tryJump();
    this.#horizontal(dt, target);
    this.#vertical(dt, on);
    // ---- move
    const was = b.grounded,
      px = b.position.x,
      py = b.position.y,
      pz = b.position.z,
      vx = b.velocity.x,
      vy0 = b.velocity.y,
      vz = b.velocity.z;
    this.prevVy = vy0;
    const g0 = b.ground;
    let cx = 0,
      cy = 0,
      cz = 0;
    if (g0?.enabled) {
      _a.copy(b.position).applyMatrix4(_m.copy(g0.prev).invert()).applyMatrix4(g0.cur).sub(b.position);
      cx = _a.x;
      cy = _a.y;
      cz = _a.z;
      if (g0.cur) this.#turnWith(g0);
    }
    let sv = 0;
    if (was) {
      const n = b.groundNormal;
      if (n.y > 0.62 && n.y < 0.9995) {
        sv = clamp(-(vx * n.x + vz * n.z) / n.y, -13, 13);
      }
      b.velocity.y = sv - 0.35;
    }
    b.velocity.x += this.carry.x;
    b.velocity.z += this.carry.z;
    const want = Math.hypot(b.velocity.x, b.velocity.z) * dt;
    ph.move(b, dt);
    b.velocity.x -= this.carry.x;
    b.velocity.z -= this.carry.z;
    if (was && !b.grounded && vy0 <= 0.01) {
      const h = ph.raycast(_o.set(b.position.x, b.position.y + 0.6, b.position.z), DOWN, 1.05);
      if (h && h.normal.y > 0.62) {
        b.position.y = h.point.y + b.radius * (1 / h.normal.y - 1);
        b.grounded = true;
        b.groundNormal.copy(h.normal);
        b.ground = h.collider;
        h.collider?.onStand?.(b);
      }
    }
    if (b.grounded) {
      b.velocity.y = 0;
      if (was && !b.wall) {
        b.velocity.x = vx;
        b.velocity.z = vz;
      }
    } else if (was) b.velocity.y = Math.min(0, vy0);
    if (!was && !b.grounded && vy0 > 0.5 && b.velocity.y < vy0 * 0.7) this.#nudgeHead(vy0, vx, vz);
    if (b.wall && target > 0.5) this.#ledge(was);
    if (was && b.grounded && target === 0 && this.speed < 0.3 && this.state === 'free') {
      b.position.x = px + cx;
      b.position.z = pz + cz;
    }
    for (const e of this.zone.entities.list)
      if (e.solidR && !e.removed && e.root?.visible !== false) {
        const dx = b.position.x - e.pos.x,
          dz = b.position.z - e.pos.z,
          R = e.solidR + b.radius,
          d2 = dx * dx + dz * dz;
        if (d2 < R * R && Math.abs(b.position.y - e.pos.y) < 1.9) {
          const d = Math.sqrt(d2) || 0.01,
            k = (R - d) * Math.min(1, dt * 18);
          b.position.x += (dx / d) * k;
          b.position.z += (dz / d) * k;
        }
      }
    // wedged between steep faces: let him jump out
    const moved = Math.hypot(b.position.x - px, b.position.y - py, b.position.z - pz);
    if (!b.grounded && !this.gliding && this.state === 'free' && moved < 0.012) {
      this.stuck += dt;
      if (this.stuck > 0.25) {
        this.coyote = 0.1;
        this.air2 = true;
      }
    } else this.stuck = 0;
    if (b.grounded) {
      this.coyote = MOVE.coyote * kindly();
      if (g0 && !b.ground) this.carry.set(0, 0, 0);
      if (b.ground) {
        this.carryNow ??= V();
      }
      if (!was) this.#touchDown(vy0);
      this.air2 = this.airAtk = true;
      this.launched = this.jumping = false;
      this.airY = b.position.y;
    } else {
      this.coyote -= dt;
      if (was && !this.jumping) {
        this.airY = py;
        if (g0) this.carry.set(cx / dt, 0, cz / dt);
      }
      this.airY = Math.max(this.airY, b.position.y);
      this.carry.multiplyScalar(Math.exp(-0.35 * dt));
      this.#stompCheck(vy0, dt);
    }
    this.lastCarry = g0?.enabled ? _h.set(cx / dt, cy / dt, cz / dt) : null;
    const vis = b.position.y - py - cy;
    if (was && b.grounded && Math.abs(vis) > 0.1 && Math.abs(vis) < 0.9 && Math.abs(vis) > want * 1.3 + 0.06)
      this.stepY -= vis;
    this.stepY = damp(this.stepY, 0, 16, dt);
    this.speed = Math.hypot(b.velocity.x, b.velocity.z);
    this.#safety(dt, on);
    this.#interact(on);
    this.#animate(dt, on, target);
    this.party.update(dt);
    this.present(dt);
    this.rig.update(dt, i.look);
  }
  #timers(dt) {
    for (const k of ['buf', 'invuln', 'launchT', 'skid', 'land', 'poundJ', 'actT', 'pushing'])
      if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
  }
  #turnWith(g) {
    const a = Math.atan2(g.cur.elements[8], g.cur.elements[10]),
      p = Math.atan2(g.prev.elements[8], g.prev.elements[10]),
      d = wrap(a - p);
    if (Math.abs(d) > 1e-6) {
      this.yaw += d;
      this.rig.yaw += d * 0.6;
    }
  }
  #horizontal(dt, target) {
    const b = this.body,
      v = b.velocity,
      w = this.wish;
    if (this.state === 'hurt') {
      this.t -= dt;
      const k = Math.exp(-2.2 * dt);
      v.x *= k;
      v.z *= k;
      if ((this.t <= 0 && b.grounded) || this.t < -0.8) this.state = 'free';
      return;
    }
    if (this.state === 'pound') {
      v.x = damp(v.x, 0, 14, dt);
      v.z = damp(v.z, 0, 14, dt);
      return;
    }
    if (this.state === 'roll') {
      this.t -= dt;
      const k = this.t > 0.12 ? 12.5 : 8;
      v.x = Math.sin(this.yaw) * k;
      v.z = Math.cos(this.yaw) * k;
      if (this.t <= 0) this.state = 'free';
      return;
    }
    if (this.state === 'attack') {
      const A = this.swing;
      let s = 0;
      if (this.atk > A.at) s = A.lunge * Math.max(0, 1 - (this.atk - A.at) / 0.2);
      if (target > 1 && this.atk > A.next) s = Math.max(s, 2.5);
      if (this.stopShort) s = Math.min(s, 0.5);
      v.x = damp(v.x, Math.sin(this.yaw) * s, 26, dt);
      v.z = damp(v.z, Math.cos(this.yaw) * s, 26, dt);
      return;
    }
    const sp = Math.hypot(v.x, v.z);
    let tx = w.x,
      tz = w.z;
    if (this.pushing > 0) {
      const l = Math.hypot(tx, tz);
      if (l > 2.6) {
        tx *= 2.6 / l;
        tz *= 2.6 / l;
      }
    }
    if (this.actT > 0) {
      tx = tz = 0;
    }
    if (this.gliding) {
      const l = Math.hypot(tx, tz) || 1,
        s = target > 0 ? MOVE.glideSpeed * Math.min(1, target / MOVE.run) : 0;
      tx = (tx / l) * s;
      tz = (tz / l) * s;
    }
    if (b.grounded) {
      if (this.skid > 0) {
        tx = tz = 0;
      } else if (target > 3 && sp > 5.2 && (v.x * tx + v.z * tz) / (sp * target) < -0.35 && !this.lock) {
        this.skid = 0.13;
        this.char.play('Dodge_Backward', { loop: false, fade: 0.06, speed: 1.5 });
        this.skidTo = Math.atan2(tx, tz);
        snd('skid', this.position);
        fx('skid', this.position, { dir: _a.set(v.x, 0, v.z) });
        this.sqv -= 2;
        tx = tz = 0;
      }
      const a = target > 0.1 && this.skid <= 0 ? MOVE.accel : this.skid > 0 ? 70 : MOVE.brake;
      this.#toward(tx, tz, a * dt);
      if (this.skid > 0 && this.skid <= dt * 1.01) {
        const s = Math.min(6.5, target);
        v.x = Math.sin(this.skidTo) * s;
        v.z = Math.cos(this.skidTo) * s;
        this.yaw = this.skidTo;
        this.sqv += 2;
      }
    } else if (this.launchT > 0) this.#toward(v.x + tx * 0.02, v.z + tz * 0.02, 6 * dt);
    else {
      const over = sp > Math.max(target, 0.1) && v.x * tx + v.z * tz > 0;
      this.#toward(
        tx,
        tz,
        (target > 0.1
          ? this.gliding
            ? 15
            : over
              ? 7 + 20 * (1 - (v.x * tx + v.z * tz) / (sp * Math.hypot(tx, tz) || 1))
              : MOVE.air
          : this.launched
            ? 5
            : MOVE.airBrake) * dt,
      );
    }
  }
  #toward(x, z, m) {
    const v = this.body.velocity,
      dx = x - v.x,
      dz = z - v.z,
      d = Math.hypot(dx, dz);
    if (d <= m || d < 1e-6) {
      v.x = x;
      v.z = z;
    } else {
      v.x += (dx / d) * m;
      v.z += (dz / d) * m;
    }
  }
  #vertical(dt, on) {
    const b = this.body,
      v = b.velocity,
      i = G.input;
    if (b.grounded) return;
    const held = on && i.held('jump');
    this.vEnd = 0;
    if (this.state === 'pound') {
      this.t += dt;
      if (this.t < 0.25) {
        v.y = 1.6 * (1 - this.t / 0.25);
      } else {
        if (!this.slam) {
          this.slam = true;
          snd('pound_fall', this.position);
          this.canSlam = true;
        }
        v.y = -MOVE.pound;
      }
      return;
    }
    const draft = this.updraft && G.time.frame - this.updraft.frame <= 1 ? this.updraft : null;
    const canGlide = G.state.abilities.glide && this.state === 'free' && held;
    if (!this.gliding && canGlide && (v.y < -0.8 || (draft && v.y < 3)) && b.airTime > 0.12) {
      this.gliding = true;
      this.launched = false;
      snd('glide_open', this.position);
      fx('glide', _b.copy(this.position).setY(this.position.y + 2.4), { color: 0x7ffcf0 });
      this.sqv += 2;
      this.char.play('Jump_Idle', { fade: 0.2 });
    }
    if (this.gliding && !canGlide) {
      this.gliding = false;
      snd('glide_close', this.position);
    }
    if (this.gliding) {
      if (draft) {
        const room = draft.top - b.position.y;
        v.y = damp(v.y, room > 1.2 ? draft.power : room * 4 + Math.sin(G.time.now * 2.4) * 0.8, 3.6, dt);
      } else v.y = damp(v.y, -MOVE.glideSink, v.y < -MOVE.glideSink ? 11 : 5, dt);
      return;
    }
    if (this.state === 'attack' && this.swing.air && this.atk < 0.24) {
      v.y = Math.max(v.y - 9 * dt, -1.5);
      return;
    }
    let g = v.y > 0 ? (this.launched ? MOVE.upLaunch : MOVE.up) : MOVE.down;
    if (Math.abs(v.y) < MOVE.hangV) g *= MOVE.hang;
    if (this.jumping && v.y > 3 && !held) g *= MOVE.cut;
    const v1 = Math.max(-MOVE.terminal, v.y - g * dt);
    v.y = (v.y + v1) / 2;
    this.vEnd = v1 - v.y; // half step now, half after the move: same arc at any frame rate
    this.halfStep = v1;
    this.useHalf = true;
  }
  #tryJump() {
    const b = this.body;
    if (this.state === 'hurt' || (this.state === 'pound' && !b.grounded) || this.actT > 0.05) return;
    if (this.state === 'attack' && this.atk < this.swing.to) return;
    if (this.poundJ > 0 && b.grounded) {
      this.#leap(MOVE.poundJump, 'jump_high');
      this.flip(0.62, 2);
      fx('jump_high', this.position);
      this.air2 = true;
      return;
    }
    if (b.grounded || this.coyote > 0) {
      this.#leap(MOVE.jump, 'jump');
      fx('jump', this.position, { dir: this.wish });
    } else if (this.air2 && G.state.abilities.doubleJump) {
      this.air2 = false;
      this.#leap(MOVE.jump2, 'jump2');
      fx('jump2', this.position, { color: 0xbffcff });
      this.flip(0.44, 1);
      const w = this.wish;
      if (w.lengthSq() > 1) {
        const v = b.velocity,
          s = Math.max(Math.hypot(v.x, v.z), Math.min(6, w.length())),
          l = w.length();
        const d = (v.x * w.x + v.z * w.z) / (Math.hypot(v.x, v.z) * l || 1);
        if (d < 0.75) {
          v.x = lerp(v.x, (w.x / l) * s, 0.75);
          v.z = lerp(v.z, (w.z / l) * s, 0.75);
        }
      }
    }
  }
  #leap(v, s) {
    const b = this.body;
    this.endAttack();
    this.state = 'free';
    this.gliding = false;
    if (b.ground && this.lastCarry) {
      this.carry.set(this.lastCarry.x, 0, this.lastCarry.z);
      v += clamp(this.lastCarry.y, 0, 5) * 0.6;
    }
    b.velocity.y = v;
    b.grounded = false;
    b.ground = null;
    b.airTime = 0;
    this.coyote = 0;
    this.buf = 0;
    this.poundJ = 0;
    this.skid = 0;
    this.jumping = true;
    this.launched = false;
    this.launchT = 0;
    this.airY = this.position.y;
    this.sq = -0.2;
    this.sqv = 6.5;
    snd(s, this.position);
    this.char.play('Jump_Start', { loop: false, fade: 0.05, speed: 1.9 });
  }
  /** tumble: turns about the sideways axis (or a barrel roll when standing still) */
  flip(dur, turns = 1, axis) {
    if (calmMotion() && turns > 1) turns = 1;
    this.spinDur = dur;
    this.spinT = dur;
    this.spinTurns = turns;
    this.spinAxis = axis ?? (Math.hypot(this.body.velocity.x, this.body.velocity.z) > 2 || turns > 1 ? 'x' : 'y');
  }
  #pound() {
    const b = this.body;
    if (b.grounded) {
      if (this.state === 'free' && this.skid <= 0) {
        this.state = 'roll';
        this.t = 0.36;
        if (this.wish.lengthSq() > 0.1) this.yaw = Math.atan2(this.wish.x, this.wish.z);
        this.invuln = Math.max(this.invuln, 0.3);
        this.rollInv = true;
        this.char.play('Dodge_Forward', { loop: false, fade: 0.04, speed: 1.05 });
        snd('roll', this.position);
        fx('dash', this.position, { dir: _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)) });
      }
      return;
    }
    if (!G.state.abilities.pound || this.state === 'pound' || this.state === 'hurt') return;
    const h = this.zone.physics.raycast(_o.copy(this.position).setY(this.position.y + 0.2), DOWN, 1.1);
    if (h) return;
    this.endAttack();
    this.state = 'pound';
    this.t = 0;
    this.slam = false;
    this.gliding = false;
    this.launched = false;
    this.jumping = false;
    this.poundTop = this.position.y;
    snd('pound_spin', this.position);
    this.char.play('Jump_Idle', { fade: 0.08 });
    this.flip(0.25, 1, 'x');
  }
  #touchDown(vy) {
    const b = this.body,
      p = this.position;
    this.carry.set(0, 0, 0);
    this.gliding && snd('glide_close', p);
    this.gliding = false;
    this.spinT = 0;
    if (this.state === 'attack' && this.swing.air) this.endAttack();
    if (this.state === 'pound') {
      this.state = 'free';
      this.land = 0.26;
      this.poundJ = 0.2;
      this.sq = -0.42;
      this.sqv = 0;
      const drop = clamp((this.poundTop - p.y) / 8, 0, 1);
      snd('pound', p, { volume: 0.85 + drop * 0.15 });
      fx('pound', p, { scale: 1 + drop * 0.5 });
      shake(0.32 + drop * 0.25, 0.32);
      G.gfx.hitStop(0.05);
      this.char.play('Jump_Land', { loop: false, fade: 0.03, speed: 1.4 });
      let bounced = false;
      for (const e of [...this.zone.entities.list]) {
        if (e.removed) continue;
        const dx = e.pos.x - p.x,
          dz = e.pos.z - p.z,
          d = Math.hypot(dx, dz);
        if (
          (e.onPound && d < (e.radius ?? 0.5) + 0.5 && Math.abs(p.y - e.pos.y) < (e.height ?? 1) + 0.8) ||
          (e.collider && e.collider === b.ground && e.onPound)
        ) {
          if (e.onPound(this) === true && !b.grounded) bounced = true;
        } else if (e.onHit && d < 2.9 + (e.radius ?? 0.5) * 0.5 && Math.abs(p.y - e.pos.y) < 2.4)
          e.onHit({ dir: V(dx, 0, dz).normalize(), kind: 'pound' });
      }
      this.zone.grass?.cut?.(p, 1.6);
      G.bus.emit('pound', p);
      if (this.buf > 0 && !bounced) this.#tryJump();
      return;
    }
    const hard = clamp((-vy - 8) / 18);
    this.sq = Math.min(this.sq, -0.06);
    this.sqv -= 2.2 + hard * 5;
    snd(hard > 0.6 ? 'land_hard' : 'land', p, { volume: 0.5 + hard * 0.5, surface: this.surface() });
    if (hard > 0.1) fx('land', p, { scale: 0.7 + hard * 0.7 });
    this.land = hard > 0.75 && this.wish.lengthSq() < 1 ? 0.3 : 0.1;
    if (hard > 0.75) {
      shake(0.12, 0.15);
      if (this.wish.lengthSq() < 1) this.char.play('Jump_Land', { loop: false, fade: 0.04, speed: 1.6 });
    }
    if (this.state === 'hurt') this.t = Math.min(this.t, 0.1);
    if (this.buf > 0) this.#tryJump();
  }
  #stompCheck(vy, dt) {
    if (vy > -1 && this.state !== 'pound') return;
    const p = this.position;
    for (const e of this.zone.entities.list) {
      if (!e.onStomp || e.removed || e.engaged) continue;
      const h = e.height ?? 1,
        dy = p.y - e.pos.y;
      if (dy < h * 0.35 || dy > h + 0.25 - vy * dt) continue;
      if (Math.hypot(p.x - e.pos.x, p.z - e.pos.z) > (e.radius ?? 0.5) + 0.55) continue;
      const slam = this.state === 'pound';
      if (e.onStomp(this) !== false) {
        p.y = Math.max(p.y, e.pos.y + h * 0.7);
        this.bounce(slam || G.input.held('jump') ? MOVE.stompHigh : MOVE.stomp);
        this.flip(0.45, 1);
        G.gfx.hitStop(0.07);
        shake(0.18, 0.16);
        return;
      }
    }
  }
  /** clipped a ceiling corner: slide out from under it and keep rising */
  #nudgeHead(vy, vx, vz) {
    const b = this.body,
      ph = this.zone.physics;
    for (const [x, z] of NUDGE) {
      _o.set(b.position.x + x, b.position.y + b.height - 0.3, b.position.z + z);
      if (ph.raycast(_o, UP, 0.9)) continue;
      _a.set(x, 0, z);
      const l = _a.length();
      _a.divideScalar(l);
      if (ph.raycast(_b.set(b.position.x, b.position.y + 1, b.position.z), _a, l + b.radius)) continue;
      b.position.x += x;
      b.position.z += z;
      b.velocity.set(vx, vy * 0.97, vz);
      return;
    }
  }
  /** feet just short of an edge, or a small step on the ground: lift him over it */
  #ledge(ground) {
    const b = this.body,
      n = b.wall,
      l = this.wish.length() || 1;
    if (-(this.wish.x * n.x + this.wish.z * n.z) / l < 0.35 || this.state === 'pound') return;
    if (!ground && b.velocity.y > 5) return;
    const reach = b.radius + 0.22,
      top = ground ? 0.5 : 0.62;
    _o.set(b.position.x - n.x * reach, b.position.y + top + 0.12, b.position.z - n.z * reach);
    const h = this.zone.physics.raycast(_o, DOWN, top + 0.1);
    if (!h || h.normal.y < 0.75 || (h.collider?.soft && !ground)) return;
    const up = h.point.y - b.position.y;
    if (up < 0.05 || up > top) return;
    if (this.zone.physics.raycast(_b.set(_o.x, h.point.y + 0.15, _o.z), UP, 1.9)) return;
    if (this.zone.physics.raycast(_b.set(b.position.x, b.position.y + b.height - 0.2, b.position.z), UP, up + 0.25))
      return;
    b.position.y += up + 0.02;
    b.position.x -= n.x * 0.16;
    b.position.z -= n.z * 0.16;
    b.velocity.x = this.wish.x * 0.9;
    b.velocity.z = this.wish.z * 0.9;
    b.velocity.y = 0;
    this.stepY -= up;
    if (!ground) {
      b.grounded = true;
      b.groundNormal.copy(h.normal);
      b.ground = h.collider;
    }
  }

  // ---------------------------------------------------------------- sword
  get attacking() {
    return this.state === 'attack';
  }
  #attack() {
    const b = this.body;
    if (this.state === 'hurt' || this.state === 'pound' || this.actT > 0.05) return;
    if (this.state === 'attack') {
      this.queue = true;
      return;
    }
    if (!b.grounded) {
      if (!this.airAtk) return;
      this.airAtk = false;
      this.gliding = false;
      this.#swing({
        clip: '1H_Melee_Attack_Slice_Horizontal',
        speed: 2.4,
        from: 0.06,
        to: 0.3,
        next: 0.34,
        end: 0.38,
        lunge: 7.5,
        at: 0,
        snd: 'swing_air',
        air: true,
        wide: true,
      });
      this.flip(0.34, 1, 'y');
      return;
    }
    this.combo = this.t0 !== undefined && G.time.now - this.t0 < 0.32 ? (this.combo + 1) % 3 : 0;
    this.#swing(COMBO[this.combo]);
  }
  #swing(A) {
    this.swing = A;
    this.state = 'attack';
    this.atk = 0;
    this.queue = false;
    this.hitSet.clear();
    this.struck = false;
    this.stopShort = false;
    let best = null,
      bd = 4.4;
    const w = this.wish,
      want = w.lengthSq() > 0.2 ? Math.atan2(w.x, w.z) : this.yaw;
    if (this.lock) best = this.lock;
    else
      for (const e of this.zone.entities.list) {
        if (!e.onHit || e.removed || e.broken) continue;
        const dx = e.pos.x - this.position.x,
          dz = e.pos.z - this.position.z,
          d = Math.hypot(dx, dz) - (e.radius ?? 0.5);
        if (d < bd && Math.abs(e.pos.y - this.position.y) < 2.2 && Math.abs(wrap(Math.atan2(dx, dz) - want)) < 1.05) {
          bd = d;
          best = e;
        }
      }
    this.yaw = best ? Math.atan2(best.pos.x - this.position.x, best.pos.z - this.position.z) : want;
    if (best && Math.hypot(best.pos.x - this.position.x, best.pos.z - this.position.z) - (best.radius ?? 0.5) < 1.1)
      this.stopShort = true;
    this.char.play(A.clip, { loop: false, fade: 0.05, speed: A.speed, at: A.skip ?? 0.1 });
    this.trail?.stop();
    this.trail = null;
    snd(A.snd, this.position);
    this.skid = 0;
  }
  endAttack() {
    if (this.state === 'attack') this.state = 'free';
    this.trail?.stop();
    this.trail = null;
    this.queue = false;
    this.t0 = G.time.now;
  }
  #attackTick(dt) {
    const A = this.swing,
      p = this.position;
    this.atk += dt;
    if (this.atk >= A.from - 0.05 && !this.trail && this.atk < A.to) {
      this.trail = G.vfx.trail(this.tipA, this.tipB, {
        color: A.heavy ? 0xffd98a : 0xdff8ff,
        life: A.heavy ? 0.2 : 0.15,
      });
      fx(
        A.heavy ? 'slash_heavy' : 'slash',
        _b.set(p.x + Math.sin(this.yaw) * 0.9, p.y + 1.15, p.z + Math.cos(this.yaw) * 0.9),
        {
          dir: _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)),
          scale: A.heavy ? 1.15 : 0.9,
          side: this.combo % 2 ? -1 : 1,
        },
      );
    }
    if (this.atk >= A.from && this.atk <= A.to + dt) {
      const R = A.wide ? 2.2 : A.heavy ? 2.5 : 2.25,
        fx_ = Math.sin(this.yaw),
        fz = Math.cos(this.yaw);
      for (const e of [...this.zone.entities.list]) {
        if (!e.onHit || e.removed || this.hitSet.has(e)) continue;
        const dx = e.pos.x - p.x,
          dz = e.pos.z - p.z,
          d = Math.hypot(dx, dz),
          er = e.radius ?? 0.5,
          ey = e.pos.y + (e.height ?? 1) / 2;
        if (d > R + er || Math.abs(ey - (p.y + 1.1)) > 1.35 + (e.height ?? 1) / 2) continue;
        if (!A.wide && d > er + 0.5 && (dx * fx_ + dz * fz) / d < 0.15) continue;
        this.hitSet.add(e);
        if (e.onHit({ dir: V(fx_, 0, fz), kind: 'sword', heavy: !!A.heavy }) !== false && !this.struck) {
          this.struck = true;
          this.stopShort = true;
          G.gfx.hitStop(A.heavy ? 0.085 : 0.055);
          shake(A.heavy ? 0.22 : 0.12, 0.14);
        }
      }
      if (!this.struck && !this.clanged && this.body.grounded) {
        const h = this.zone.physics.raycast(_o.set(p.x, p.y + 1.1, p.z), _a.set(fx_, 0, fz), 1.45);
        if (h && Math.abs(h.normal.y) < 0.4) {
          this.clanged = true;
          snd('clank', h.point, { volume: 0.6 });
          fx('spark', h.point, { dir: h.normal });
        }
      }
      this.zone.grass?.cut?.(_b.set(p.x + fx_ * 1.3, p.y, p.z + fz * 1.3), 1.5);
    } else this.clanged = false;
    if (this.atk > A.to + 0.03 && this.trail) {
      this.trail.stop();
      this.trail = null;
    }
    if (this.queue && this.atk >= A.next && !A.air && this.body.grounded) {
      this.combo = (this.combo + 1) % 3;
      this.#swing(COMBO[this.combo]);
      return;
    }
    if (this.atk >= A.end || (this.wish.lengthSq() > 4 && this.atk > A.next + 0.02 && !this.queue)) this.endAttack();
  }

  // ---------------------------------------------------------------- lock-on
  #toggleLock() {
    if (this.lock) {
      this.lock = null;
      snd('lock_off');
      return;
    }
    let best = null,
      bs = 1e9;
    this.rig.forward(_f);
    for (const e of this.zone.entities.list) {
      if (!e.lockable || e.removed || e.engaged) continue;
      const dx = e.pos.x - this.position.x,
        dz = e.pos.z - this.position.z,
        d = Math.hypot(dx, dz);
      if (d > 17 || Math.abs(e.pos.y - this.position.y) > 7) continue;
      const c = (dx * _f.x + dz * _f.z) / (d || 1);
      if (c < -0.1 && d > 5) continue;
      const s = d - c * 7;
      if (s < bs) {
        bs = s;
        best = e;
      }
    }
    if (best) {
      this.lock = best;
      snd('lock_on');
    } else {
      snd('lock_none');
      this.rig.idle = 9;
      this.rigTurn = 0.3;
      this.rigYaw = this.yaw + PI;
    }
  }
  #lockUpdate(on) {
    const L = this.lock;
    if (this.rigTurn > 0) {
      this.rigTurn -= G.time.dt;
      this.rig.yaw = dampAngle(this.rig.yaw, this.rigYaw, 14, G.time.dt);
    }
    if (L && (L.removed || L.engaged || L.pos.distanceTo(this.position) > 21 || (!on && G.mode === 'battle')))
      this.lock = null;
  }

  // ---------------------------------------------------------------- safety net
  #safety(dt, on) {
    const b = this.body,
      z = this.zone;
    if (this.recovering) return;
    if (b.grounded && !b.ground && b.groundNormal.y > 0.8 && this.state === 'free' && (this.safeT -= dt) <= 0) {
      this.safeT = 0.2;
      const p = this.position;
      let ok = !z.entities.list.some(
        e => e.hazard && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < e.radius + 1.2 && Math.abs(e.pos.y - p.y) < 2,
      );
      if (ok)
        for (const [x, z2] of RING) {
          const h = z.physics.raycast(_o.set(p.x + x, p.y + 0.8, p.z + z2), DOWN, 1.7, { skipDynamic: true });
          if (!h) {
            ok = false;
            break;
          }
        }
      if (ok) {
        this.safe.copy(p);
        this.safeYaw = this.yaw;
      }
    }
    let lost = b.position.y < z.killY;
    if (!b.grounded && !this.gliding && b.velocity.y < -20) {
      this.fallT += dt;
      if (this.fallT > 0.3 && b.position.y < this.safe.y - 9 && !z.physics.raycast(_o.copy(b.position), DOWN, 200))
        lost = true;
    } else this.fallT = 0;
    if (lost) this.recover();
  }
  /** iris out, back to the last safe ground, a small bite out of Bram's HP */
  async recover() {
    if (this.recovering) return;
    this.recovering = true;
    this.lock = null;
    snd('fall', this.position);
    await G.gfx.cover('iris', 0.32);
    this.drain(0.06);
    const back = this.zone.respawn?.() ?? { pos: this.safe.clone(), yaw: this.safeYaw ?? this.yaw };
    const kept = this.rig.stick;
    this.teleport(back.pos, back.yaw);
    this.rig.stick = kept;
    this.recovering = true;
    for (const c of this.zone.field.platforms) c.kind === 'crumble' && 0;
    this.invuln = 1.6;
    this.position.y += 0.02;
    await wait(0.06);
    G.gfx.uncover('iris', 0.38);
    snd('respawn', this.position);
    this.recovering = false;
    G.bus.emit('fell');
  }

  #interact(on) {
    const busy = !on || !this.body.grounded || this.state !== 'free' || G.flow.busy;
    const f = busy ? null : this.zone.entities.focus(this.position);
    const label = f ? (typeof f.prompt === 'function' ? f.prompt() : (f.prompt ?? 'Use')) : null;
    if (label !== this.prompted) {
      this.prompted = label;
      G.ui.prompt(label);
    }
    this.focusE = f;
    if (f && G.input.pressed('interact')) {
      G.input.consume('interact');
      G.input.consume('confirm');
      this.wish.set(0, 0, 0);
      this.body.velocity.set(0, 0, 0);
      this.prompted = null;
      G.ui.prompt(null);
      Promise.resolve(f.interact()).catch(e => slip(e, `use ${f.id ?? f.kind}`));
    }
  }
  /** 'grass'|'dirt'|'stone'|'wood'|'sand'. Zones may supply surfaceAt(pos) */
  surface() {
    const g = this.body.ground;
    if (g) return g.surface ?? 'stone';
    return this.zone.surfaceAt?.(this.position) ?? (this.zone.id === 'undercroft' ? 'stone' : 'grass');
  }

  // ---------------------------------------------------------------- looks
  #animate(dt, on, target) {
    const b = this.body,
      c = this.char,
      sp = this.speed,
      v = b.velocity;
    if (this.state === 'attack') this.#attackTick(dt);
    let to = null;
    if (this.state === 'free' && this.actT <= 0) {
      if (this.lock && b.grounded)
        to = Math.atan2(this.lock.pos.x - this.position.x, this.lock.pos.z - this.position.z);
      else if (target > 0.1 && this.skid <= 0) to = Math.atan2(this.wish.x, this.wish.z);
      else if (sp > 0.8 && b.grounded && this.skid <= 0) to = Math.atan2(v.x, v.z);
    }
    if (this.face !== undefined && to === null) {
      to = this.face;
      if (Math.abs(wrap(to - this.yaw)) < 0.04 || target > 0.1) this.face = undefined;
    } else if (target > 0.1) this.face = undefined;
    const y0 = this.yaw;
    if (to !== null) this.yaw = dampAngle(this.yaw, to, b.grounded ? 17 : this.gliding ? 5 : 10, dt);
    const turn = wrap(this.yaw - y0) / dt;
    this.lean = damp(
      this.lean,
      clamp(-turn * sp * 0.0062, -0.34, 0.34) * (b.grounded || this.gliding ? 1 : 0.4),
      9,
      dt,
    );
    const acc = ((v.x - (this.pvx ?? 0)) * Math.sin(this.yaw) + (v.z - (this.pvz ?? 0)) * Math.cos(this.yaw)) / dt;
    this.pvx = v.x;
    this.pvz = v.z;
    const pl = b.grounded
      ? clamp(acc * 0.004, -0.16, 0.2) + (this.dashing ? 0.13 : 0) + (this.pushing > 0 ? 0.3 : 0)
      : this.gliding
        ? 0.16 * Math.min(1, sp / 8)
        : clamp(sp * 0.012, 0, 0.12);
    this.pitchLean = damp(this.pitchLean, this.skid > 0 ? -0.28 : pl, 11, dt);
    if (this.actT > 0 || this.state === 'attack' || this.state === 'hurt' || this.state === 'roll' || this.skid > 0) {
      this.idleT = 0;
    } else if (!b.grounded) {
      this.idleT = 0;
      if (this.state === 'pound') {
      } else if (this.gliding || v.y < -2 || c.currentName !== 'Jump_Start') c.play('Jump_Idle', { fade: 0.22 });
    } else if (this.pose) {
      this.idleT = 0;
      if (c.currentName !== this.pose) c.play(this.pose, { fade: 0.25, loop: /Idle$|^Running/.test(this.pose) });
    } else if (sp < 0.35 && target < 0.1) {
      if (this.land <= 0 || c.currentName !== 'Jump_Land') {
        if (on) this.idleT += dt;
        const sit = this.idleT > 26 && !this.lock;
        if (sit) {
          if (!/^Sit/.test(c.currentName))
            c.play('Sit_Floor_Down', { loop: false, fade: 0.3, onEnd: () => c.play('Sit_Floor_Idle', { fade: 0.2 }) });
        } else c.play('Idle', { fade: /^Sit/.test(c.currentName) ? 0.12 : 0.16 });
      }
    } else {
      this.idleT = 0;
      let clip,
        k = 1;
      if (this.pushing > 0) {
        clip = 'Walking_A';
        k = 1.1;
      } else if (this.lock) {
        const f = v.x * Math.sin(this.yaw) + v.z * Math.cos(this.yaw),
          s = v.x * Math.cos(this.yaw) - v.z * Math.sin(this.yaw);
        if (Math.abs(s) > Math.abs(f)) {
          clip = s > 0 ? 'Running_Strafe_Left' : 'Running_Strafe_Right';
          k = sp / 5.6;
        } else if (f < 0) {
          clip = 'Walking_Backwards';
          k = sp / 2.6;
        } else {
          clip = 'Running_A';
          k = sp / RUN_REF;
        }
      } else if (sp < 3.6) {
        clip = 'Walking_A';
        k = sp / WALK_REF;
      } else {
        clip = 'Running_A';
        k = sp / RUN_REF;
      }
      c.play(clip, { fade: 0.13, speed: clamp(k, 0.55, 2.1) });
      this.#footsteps(clip, dt, sp);
    }
    // springs and spins
    this.sqv += (-this.sq * 430 - this.sqv * 19) * dt;
    this.sq = clamp(this.sq + this.sqv * dt, -0.5, 0.32);
    const stretch = b.grounded
      ? 0
      : clamp(Math.abs(v.y) * 0.0055, 0, 0.13) * (this.state === 'pound' && this.slam ? 1.5 : 1);
    const q = this.sq + stretch;
    this.squashG.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5);
    let rx = 0,
      ry = 0;
    if (this.spinT > 0) {
      this.spinT = Math.max(0, this.spinT - dt);
      const k = 1 - this.spinT / this.spinDur,
        e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2,
        a = lerp(k, e, 0.5) * PI * 2 * this.spinTurns;
      if (this.spinAxis === 'x') rx = a;
      else ry = a;
    }
    this.spinG.rotation.set(rx + this.pitchLean, ry, this.lean, 'YXZ');
    c.update(dt);
    this.#pose(dt);
    const see = this.focusE && this.focusE.kind !== 'chest' ? this.focusE.pos : this.lock?.pos;
    this.lookT = damp(this.lookT ?? 0, see && b.grounded && this.state === 'free' ? 1 : 0, 6, dt);
    if (see) (this.lookP ??= V()).copy(see);
    if (this.lookT > 0.02 && this.lookP && c.head) {
      const a = clamp(
        wrap(Math.atan2(this.lookP.x - this.position.x, this.lookP.z - this.position.z) - this.yaw),
        -1,
        1,
      );
      c.nudge(c.head, 0, a * 0.75 * this.lookT);
    } else if (this.idleT > 3 && c.head)
      c.nudge(
        c.head,
        0,
        Math.sin(G.time.now * 0.55) * 0.4 * clamp((this.idleT - 3) / 2) * (Math.sin(G.time.now * 0.23) > 0 ? 1 : 0.2),
      );
    c.root.visible = !(this.invuln > 0 && !this.rollInv && G.mode === 'field' && Math.sin(G.time.now * 44) > 0.25);
    if (this.invuln <= 0) this.rollInv = false;
    this.canopy.update(dt, this.gliding, sp, this.updraft && G.time.frame - this.updraft.frame <= 1);
    this.toast.update(dt);
  }
  /** arms up to the canopy while gliding */
  #pose(dt) {
    this.gw = damp(this.gw ?? 0, this.gliding ? 1 : 0, this.gliding ? 14 : 10, dt);
    if (this.gw < 0.01) return;
    const c = this.char;
    for (const n of ['upperarm.l', 'upperarm.r', 'lowerarm.l', 'lowerarm.r']) if (c.bone(n)) c.nudge(c.bone(n));
    for (const s of ['l', 'r']) {
      const u = c.bone('upperarm.' + s),
        l = c.bone('lowerarm.' + s);
      if (!u) continue;
      u.quaternion.slerp(ARM[s], this.gw);
      l?.quaternion.slerp(FORE[s], this.gw);
    }
    const t = G.time.now * 3;
    for (const [n, a] of [
      ['upperleg.l', Math.sin(t) * 0.18 + 0.12],
      ['upperleg.r', Math.sin(t + 2) * 0.18 + 0.12],
    ])
      if (c.bone(n)) c.nudge(c.bone(n), a * this.gw);
  }
  #footsteps(clip, dt, sp) {
    const a = this.char.current;
    if (!a) return;
    const ph = ((a.time / a.getClip().duration) * 2 + STEP_AT) % 2,
      k = Math.floor(ph);
    if (k !== this.stepK) {
      this.stepK = k;
      const s = this.surface();
      snd('step_' + s, this.position, {
        volume: clamp(0.25 + sp * 0.05),
        pitch: 0.94 + (k ? 0.1 : 0) + ((G.time.frame * 7) % 5) * 0.012,
      });
      if (sp > 5)
        fx(this.dashing ? 'step_dash' : 'step', this.position, {
          dir: _a.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)),
          surface: s,
        });
      G.bus.emit('step', s);
    }
  }
  present(dt) {
    const b = this.body,
      p = b.position;
    if (this.useHalf) {
      this.useHalf = false;
      if (!b.grounded && b.velocity.y <= this.prevVy + 1e-4 && b.velocity.y > this.prevVy - 0.01)
        b.velocity.y = this.halfStep;
    }
    this.root.position.set(p.x, p.y + this.stepY, p.z);
    this.root.rotation.y = this.yaw;
    if (G.gfx.focusTarget !== undefined) G.gfx.focusTarget = this.position;
    const h = this.zone.physics.raycast(_o.set(p.x, p.y + 0.5, p.z), DOWN, 40),
      B = this.blob;
    if (!B) return;
    if (h) {
      const d = Math.max(0, p.y - h.point.y);
      B.visible = !this.hidden;
      B.pos.copy(h.point);
      B.normal.copy(h.normal);
      B.r = lerp(0.82, 0.5, clamp(d / 9));
      const R = this.ringM,
        o = clamp((d - 0.7) / 1.4) * 0.75;
      R.visible = o > 0.02;
      if (R.visible) {
        R.position.copy(h.point).addScaledVector(h.normal, 0.05);
        R.quaternion.setFromUnitVectors(UP, h.normal);
        R.material.opacity = o;
        R.scale.setScalar(1 + clamp(d / 12) * 0.5);
      }
    } else {
      B.visible = false;
      this.ringM.visible = false;
    }
  }
}
const ZERO = { x: 0, y: 0 },
  _m = new THREE.Matrix4(),
  RUN_REF = 6.2,
  WALK_REF = 2.3,
  STEP_AT = 0.2;
const NUDGE = [
    [0.3, 0],
    [-0.3, 0],
    [0, 0.3],
    [0, -0.3],
    [0.5, 0],
    [-0.5, 0],
    [0, 0.5],
    [0, -0.5],
  ],
  RING = [
    [0.75, 0],
    [-0.75, 0],
    [0, 0.75],
    [0, -0.75],
  ];
const qe = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const ARM = { l: qe(0, 0, -0.35), r: qe(0, 0, 0.35) },
  FORE = { l: qe(0, 0, 0.25), r: qe(0, 0, -0.25) };
