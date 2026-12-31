// OWNER: field team. Odile and Sable trailing Bram: they walk his breadcrumb trail, hop the gaps he hopped, and slip away while he is platforming.
import * as THREE from 'three';
import { G, clamp, damp, dampAngle, lerp, wait, rng } from '../../core/ctx.js';
import { createActor } from '../character.js';
import { sys, snd, fx, seedOf } from './common.js';
import { lookAt } from './people.js';
import { ENEMIES } from '../../data/encounters.js';
import { GROWN, companion } from '../../data/strays.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
  DOWN = V(0, -1, 0),
  _o = V(),
  _a = V();
const WHO = {
  odile: { actor: 'mage', gap: 1.5, side: 1.75, fidget: ['Use_Item', 'Interact', 'Spellcast_Raise'], trail: 0xff7f8e },
  sable: { actor: 'rogue', gap: 2.3, side: -1.85, fidget: ['Interact', 'Throw', 'PickUp'], trail: 0xf2a65a },
};
const strayDef = id => {
  const s = companion(),
    d = ENEMIES[s.id];
  return {
    actor: d.actor,
    opts: { look: d.look, scale: (d.scale ?? 1) * (s.level >= GROWN ? 0.7 : 0.5) },
    gap: 3,
    side: 0.9,
    fidget: ['Taunt'],
    trail: 0xffe9a8,
    uid: s.uid,
  };
};
/** changes whenever the companion has to be made again */
const strayKey = () => {
  const s = companion();
  return s ? `stray${s.uid}${s.level >= GROWN ? 'g' : ''}` : null;
};
class Follower {
  constructor(id, party) {
    this.id = id;
    this.party = party;
    this.def = WHO[id] ?? strayDef(id);
    this.actor = createActor(this.def.actor, this.def.opts);
    this.root = new THREE.Group();
    this.root.name = id;
    this.root.add(this.actor.root);
    this.pos = V();
    this.yaw = 0;
    this.s = 0;
    this.hop = null;
    this.k = 0;
    this.speed = 0;
    this.st = {};
    this.R = rng(seedOf(id));
    this.fid = 5 + this.R() * 6;
    this.off = 0;
    this.lookT = 0;
    this.busy = 0;
  }
}
export class Followers {
  constructor(player) {
    this.p = player;
    this.list = [];
    this.crumbs = [];
    this.S = 0;
    this.heat = 0;
    this.wasAir = false;
    this.away = true;
    this.calm = 0;
  }
  get zone() {
    return this.p.zone;
  }
  enter(zone) {
    for (const f of this.list) {
      this.#strip(f);
      this.#dress(f, zone);
    }
    this.heat = 0;
    this.away = false;
    this.calm = 0;
  }
  #dress(f, zone) {
    zone.scene.add(f.root);
    f.blob = sys(zone).blobs.add({ pos: V(), r: 0 });
    f.zone = zone;
    f.ent = zone.entities.add({ id: f.id, kind: 'follower', pos: f.pos, radius: 0.5, height: 2.2, actor: f.actor });
    f.ent.root = f.root;
  }
  #strip(f) {
    if (!f.zone) return;
    f.root.removeFromParent();
    f.zone.field?.blobs.remove(f.blob);
    const i = f.zone.entities.list.indexOf(f.ent);
    if (i >= 0) f.zone.entities.list.splice(i, 1);
    f.zone = null;
  }
  get(id) {
    return this.list.find(f => f.id === id);
  }
  spots() {
    return this.list.filter(f => f.k > 0.5).map(f => f.pos.clone().setY(f.pos.y + 0.8));
  }
  /** put everyone beside Bram at once */
  gather(quiet) {
    const p = this.p;
    this.crumbs = [{ s: 0, x: p.position.x, y: p.position.y, z: p.position.z, g: true }];
    this.S = 0;
    this.heat = 0;
    if (!p.zone) return;
    for (const f of this.list) this.#land(f, quiet);
  }
  #spot(f) {
    const p = this.p,
      z = p.zone,
      y = p.position.y,
      back = p.yaw + Math.PI;
    for (const [a, r] of [
      [f.def.side * 0.85, 1.9],
      [f.def.side * 0.62, 2.2],
      [f.def.side * 1.2, 1.6],
      [-f.def.side * 0.85, 2.6],
      [f.def.side * 1.6, 1.5],
      [0, 2.3],
    ]) {
      const x = p.position.x + Math.sin(back + a) * r,
        q = p.position.z + Math.cos(back + a) * r,
        h = z.physics.raycast(_o.set(x, y + 1.2, q), DOWN, 2.4, { skipDynamic: true });
      if (!h || h.normal.y < 0.7) continue;
      _a.set(x - p.position.x, 0, q - p.position.z).normalize();
      if (z.physics.raycast(_o.set(p.position.x, y + 1, p.position.z), _a, r + 0.3)) continue;
      return V(x, h.point.y, q);
    }
    return null;
  }
  #land(f, quiet) {
    const s = this.#spot(f);
    f.hop = null;
    f.off = 0;
    f.speed = 0;
    if (!s) {
      f.k = 0;
      f.gone = true;
      return;
    }
    f.gone = false;
    f.pos.copy(s);
    f.s = this.S;
    f.free = true;
    f.yaw = this.p.yaw;
    if (quiet) f.k = 1;
    else {
      f.k = 0.01;
      fx('poof', V(s.x, s.y + 0.8, s.z), { scale: 0.7, color: 0xf6efe2 });
    }
  }
  /** follower plays a cast toward a point and a bolt flies there. Falls back to Bram's side when nobody is out. */
  async cast(id, target, { color, name = 'ember' } = {}) {
    const f = this.get(id);
    let from;
    if (f) {
      if (f.k < 0.5 || this.away) {
        this.away = false;
        this.#land(f, false);
      }
      f.busy = 2.2;
      f.want = Math.atan2(target.x - f.pos.x, target.z - f.pos.z);
      await wait(0.22);
      f.actor.play('Spellcast_Shoot', { loop: false, speed: 1.15, fade: 0.12 });
      snd('cast', f.pos);
      fx('cast', V(f.pos.x, f.pos.y + 1.2, f.pos.z), { color });
      await wait(0.4);
      from = V(f.pos.x + Math.sin(f.want) * 0.8, f.pos.y + 1.5, f.pos.z + Math.cos(f.want) * 0.8);
    } else from = this.p.position.clone().setY(this.p.position.y + 2.4);
    const t = target.clone();
    snd('fireball', from);
    await G.vfx.projectile(name, from, t, { color, speed: 13 });
    if (f) f.busy = 0.5;
  }
  /** true while this follower stands in the lens: right by the camera, or between it and the people a shot is about */
  #inShot(f) {
    const c = this.p.camera.position,
      r = this.p.rig,
      s = r.shotA;
    const near = Math.hypot(c.x - f.pos.x, c.y - f.pos.y - 1.4, c.z - f.pos.z);
    if (near < (f.tooNear ? 2.9 : 2.3)) return (f.tooNear = true);
    f.tooNear = false;
    if (!s || s.out || f.busy > 0) return (f.cut = false);
    const dx = s.look.x - s.pos.x,
      dz = s.look.z - s.pos.z,
      L = dx * dx + dz * dz || 1,
      k = ((f.pos.x - s.pos.x) * dx + (f.pos.z - s.pos.z) * dz) / L;
    return (f.cut =
      k > -0.1 && k < (s.two ? 1.1 : 0.92) && Math.hypot(s.pos.x + dx * k - f.pos.x, s.pos.z + dz * k - f.pos.z) < 1.3);
  }
  /** is there floor (and no wall) beside the trail at this offset? */
  #clear(f, c, i, off) {
    const b = this.crumbs[i - 1];
    if (!b) return false;
    const l = Math.hypot(c.x - b.x, c.z - b.z) || 1,
      ax = (c.z - b.z) / l,
      az = -(c.x - b.x) / l,
      ph = this.zone.physics;
    const h = ph.raycast(_o.set(c.x + ax * off, c.y + 1.2, c.z + az * off), DOWN, 2, { skipDynamic: true });
    if (!h || Math.abs(h.point.y - c.y) > 0.6) return false;
    return !ph.raycast(
      _o.set(c.x, c.y + 0.9, c.z),
      _a.set(ax * Math.sign(off), 0, az * Math.sign(off)),
      Math.abs(off) + 0.5,
    );
  }
  #sync() {
    const want = G.state.party.map(m => m.id ?? m).filter(id => WHO[id]);
    const pal = strayKey();
    if (pal) want.push(pal);
    for (const id of want)
      if (!this.get(id)) {
        const f = new Follower(id, this);
        this.list.push(f);
        this.#dress(f, this.p.zone);
        this.#land(f, G.mode === 'transition');
      }
    for (const f of [...this.list])
      if (!want.includes(f.id)) {
        this.#strip(f);
        this.list.splice(this.list.indexOf(f), 1);
      }
  }
  update(dt) {
    const P = this.p,
      b = P.body,
      p = P.position;
    if (this.party !== G.state.party || this.n !== G.state.party.length || this.pal !== strayKey()) {
      this.pal = strayKey();
      this.party = G.state.party;
      this.n = this.party.length;
      this.#sync();
    }
    if (!this.list.length) return;
    // how busy is the footwork? jumps heat it up; standing on solid ground cools it
    const air = !b.grounded;
    if (air && !this.wasAir && b.velocity.y > 5) this.heat += 0.3;
    if (b.ground && b.ground.tag !== 'block') this.heat = Math.max(this.heat, 1.2);
    if (P.gliding) this.heat = 1.3;
    this.wasAir = air;
    this.heat = Math.max(0, Math.min(1.6, this.heat - dt * (air ? 0.02 : 0.16)));
    this.calm = !air && !b.ground && P.state === 'free' ? this.calm + dt : 0;
    if (!this.away && this.heat > 1) {
      this.away = true;
      for (const f of this.list)
        if (f.k > 0.5 && !f.gone) fx('poof', V(f.pos.x, f.pos.y + 0.8, f.pos.z), { scale: 0.6, color: 0xf6efe2 });
    }
    if (this.away && this.heat < 0.75 && this.calm > 0.7) {
      this.away = false;
      this.gather(false);
    }
    const last = this.crumbs.at(-1),
      d = last ? Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) : 9;
    if (d > 0.28 || (last && last.g !== b.grounded && d > 0.05)) {
      this.S += Math.hypot(p.x - last.x, p.z - last.z) + (d > 0.28 ? 0 : 0);
      this.crumbs.push({ s: this.S, x: p.x, y: p.y, z: p.z, g: b.grounded && !b.ground });
      if (this.crumbs.length > 220) this.crumbs.shift();
    }
    for (const f of this.list) this.#one(f, dt);
  }
  #one(f, dt) {
    const P = this.p,
      p = P.position,
      A = f.actor,
      show = !this.away && !f.gone && !this.#inShot(f);
    f.k = damp(f.k, show ? 1 : 0, show ? 13 : 16, dt);
    const vis = f.k > 0.04 && !P.hidden;
    f.root.visible = vis;
    f.blob.r = vis ? 0.8 * f.k : 0;
    if (f.gone && !this.away && this.calm > 0.5 && G.time.frame % 15 === 0) this.#land(f, false);
    if (!vis) return;
    f.busy -= dt;
    const px = f.pos.x,
      pz = f.pos.z,
      far = f.pos.distanceTo(p);
    if (far > 15 && !f.hop && G.mode === 'field') {
      if (this.calm > 0.15) this.#land(f, false);
      else {
        f.gone = true;
      }
      return;
    }
    let face = null,
      moving = false;
    if (f.hop) {
      const h = f.hop;
      h.t += dt / h.dur;
      const k = Math.min(1, h.t);
      f.pos.lerpVectors(h.a, h.b, k);
      f.pos.y = lerp(h.a.y, h.b.y, k) + Math.sin(k * Math.PI) * h.up;
      face = Math.atan2(h.b.x - h.a.x, h.b.z - h.a.z);
      if (k >= 1) {
        f.pos.copy(h.b);
        f.hop = null;
        f.land = 0.16;
        fx('step', f.pos);
        snd('land', f.pos, { volume: 0.25 });
      }
    } else if (f.busy > 0) {
      face = f.want;
      f.speed = 0;
    } else {
      const goal = this.S - f.def.gap;
      let i = this.crumbs.length - 1;
      while (i > 0 && this.crumbs[i - 1].s > f.s) i--;
      const c = this.crumbs[i],
        near = Math.hypot(p.x - f.pos.x, p.z - f.pos.z);
      let want = 0;
      if (f.free) {
        if ((this.S - f.s > f.def.gap * 0.8 && near > f.def.gap * 0.8) || near > f.def.gap + 1.6) f.free = false;
      }
      if (!f.free && goal > f.s && c) {
        const lag = goal - f.s;
        want = clamp(
          Math.max(P.speed, 2.2) + (Math.max(near - Math.hypot(f.def.gap, f.off), lag - 1.5) - 0.25) * 2.6,
          1.6,
          14,
        );
        if (lag < 0.25 && P.speed < 0.5) want = 0;
      }
      f.speed = damp(f.speed, want, 10, dt);
      if (f.speed > 0.25 && c) {
        if (!c.g) {
          let j = i;
          while (j < this.crumbs.length && !this.crumbs[j].g) j++;
          if (j < this.crumbs.length) {
            const e = this.crumbs[j],
              a = f.pos.clone(),
              z = V(e.x, e.y, e.z),
              D = Math.hypot(z.x - a.x, z.z - a.z),
              dy = z.y - a.y;
            if (D > 15 || Math.abs(dy) > 9) {
              this.#land(f, false);
              return;
            }
            if (D < 1.1 && Math.abs(dy) < 0.3) f.s = e.s;
            else {
              f.hop = {
                a,
                b: z,
                t: 0,
                dur: clamp(0.34 + D * 0.045 + Math.max(0, dy) * 0.04, 0.34, 1),
                up: 1 + Math.max(0, dy) * 0.55 + D * 0.09,
              };
              f.s = e.s;
              A.play('Jump_Start', { loop: false, speed: 2, fade: 0.06 });
            }
          } else f.speed = 0;
        } else {
          const wob = f.def.side * clamp(P.speed / 5);
          if ((f.offT = (f.offT ?? 0) - dt) < 0) {
            f.offT = 0.18;
            f.offOk = this.#clear(f, c, i, wob);
          }
          f.off = damp(f.off, f.offOk ? wob : 0, f.offOk ? 1.6 : 5, dt);
          const l0 = Math.hypot(c.x - (this.crumbs[i - 1]?.x ?? c.x), c.z - (this.crumbs[i - 1]?.z ?? c.z)) || 1,
            ox = ((c.z - (this.crumbs[i - 1]?.z ?? c.z)) / l0) * f.off,
            oz = (-(c.x - (this.crumbs[i - 1]?.x ?? c.x)) / l0) * f.off;
          const dx = c.x + ox - f.pos.x,
            dz = c.z + oz - f.pos.z,
            D = Math.hypot(dx, dz),
            m = f.speed * dt;
          if (D > 0.02) {
            const k = Math.min(1, m / D);
            f.pos.x += dx * k;
            f.pos.z += dz * k;
            if (D > 0.12) face = Math.atan2(dx, dz);
          }
          f.s = Math.min(goal, f.s + m);
          if (D < 0.3 && c.s > f.s) f.s = Math.min(c.s + 0.01, goal);
          moving = true;
        }
      }
      // give way, and keep off each other
      for (const q of [P, ...this.list]) {
        if (q === f) continue;
        const o = q === P ? p : q.pos,
          dx = f.pos.x - o.x,
          dz = f.pos.z - o.z,
          D = Math.hypot(dx, dz),
          R = q === P ? 1.15 : 1.05;
        if (D < R && Math.abs(o.y - f.pos.y) < 2 && (q === P || q.k > 0.5)) {
          const k = (R - D) * Math.min(1, dt * 7),
            sx = D > 0.05 ? dx / D : Math.cos(P.yaw),
            sz = D > 0.05 ? dz / D : -Math.sin(P.yaw);
          f.pos.x += (sx + Math.cos(P.yaw) * f.def.side * 0.8) * k;
          f.pos.z += (sz - Math.sin(P.yaw) * f.def.side * 0.8) * k;
        }
      }
      const h = this.zone.physics.raycast(_o.set(f.pos.x, f.pos.y + 1.1, f.pos.z), DOWN, 3.2, { skipDynamic: false });
      if (h && h.normal.y > 0.55) f.pos.y = damp(f.pos.y, h.point.y, 24, dt);
      else {
        f.pos.x = px;
        f.pos.z = pz;
        if (!h) {
          f.void = (f.void ?? 0) + dt;
          if (f.void > 0.4) {
            f.void = 0;
            f.gone = true;
          }
        }
      }
      if (h) f.void = 0;
    }
    const sp = Math.hypot(f.pos.x - px, f.pos.z - pz) / Math.max(dt, 1e-4);
    f.vs = damp(f.vs ?? 0, sp, 14, dt);
    f.idle = moving || f.hop ? 0 : (f.idle ?? 0) + dt;
    if (face === null && f.idle > 0.7 && G.mode !== 'cutscene') {
      const t = Math.atan2(p.x - f.pos.x, p.z - f.pos.z);
      if (Math.abs(wrap(t - f.yaw)) > 1.1) face = t;
    }
    if (face !== null) f.yaw = dampAngle(f.yaw, face, f.hop ? 14 : 10, dt);
    if (f.busy > 0) {
    } else if (f.hop) {
      if (f.hop.t > 0.22) A.play('Jump_Idle', { fade: 0.14 });
    } else if (f.vs > 3.3) A.play('Running_A', { speed: clamp(f.vs / 6.2, 0.7, 2), fade: 0.14 });
    else if (f.vs > 0.45) A.play('Walking_A', { speed: clamp(f.vs / 2.3, 0.6, 1.7), fade: 0.16 });
    else if (!f.def.fidget.includes(A.currentName) && !UIactor(f)) {
      A.play('Idle', { fade: 0.2 });
      if (G.mode === 'field' && f.idle > 2 && (f.fid -= dt) < 0) {
        f.fid = 9 + f.R() * 11;
        A.play(f.R.pick(f.def.fidget), {
          loop: false,
          fade: 0.25,
          speed: 0.95,
          onEnd: () => A.play('Idle', { fade: 0.3 }),
        });
      }
    }
    f.land = Math.max(0, (f.land ?? 0) - dt);
    const q = Math.sin(clamp(f.land / 0.16) * Math.PI) * 0.16;
    f.root.scale.set(f.k * (1 + q * 0.5), f.k * (1 - q), f.k * (1 + q * 0.5));
    f.root.position.copy(f.pos);
    f.root.rotation.y = f.yaw;
    const g = f.hop ? this.zone.physics.raycast(_o.set(f.pos.x, f.pos.y + 0.3, f.pos.z), DOWN, 14) : null;
    f.blob.pos.set(f.pos.x, g ? g.point.y : f.pos.y, f.pos.z);
    if (f.hop && !g) f.blob.r = 0;
    A.update(dt);
    f.lookC = (f.lookC ?? 0) - dt;
    if (f.lookC < 0) {
      f.lookC = 2 + f.R() * 3.5;
      const r = f.R();
      f.lookAt = r < 0.45 ? 'bram' : r < 0.7 ? 'side' : null;
      f.sideY = f.yaw + f.R.range(-1, 1);
    }
    const tgt =
      f.idle > 0.8 && !f.def.fidget.includes(A.currentName)
        ? G.mode !== 'field' || f.lookAt === 'bram'
          ? p
          : f.lookAt === 'side'
            ? _a.set(f.pos.x + Math.sin(f.sideY) * 6, f.pos.y + 0.4, f.pos.z + Math.cos(f.sideY) * 6)
            : null
        : null;
    lookAt(A, f.yaw, tgt, f.st, dt);
  }
}
/** a script is playing something on this actor: do not talk over it */
const UIactor = f =>
  G.mode !== 'field' && f.actor.current && !/^(Idle|Running_A|Walking_A|Jump_)/.test(f.actor.currentName);
