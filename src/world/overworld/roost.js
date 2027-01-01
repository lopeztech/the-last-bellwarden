// The nest on top of the tower, and the Ashmother: out looking for her egg, sweeping low over Leo now and then, and home at last.
import * as THREE from 'three';
import { G, clamp, damp, lerp, smooth } from '../../core/ctx.js';
import { calmMotion } from '../../core/device.js';
import { flag } from '../../data/state.js';
import { createActor } from '../../actors/character.js';
import { Nest } from '../../actors/nest.js';
import { snd, fx } from '../../actors/field/common.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  _p = V(),
  _n = V();
/** how wide and how high she circles (low enough to be in the picture when Leo looks ahead), and how long between two dives at him */
const ROUND = { r: 78, up: 15, speed: 0.13 },
  DIVE = { every: [55, 95], time: 5.2, from: 75, over: 6.5 };
/** the steps of the story in which she still takes Leo for the thief */
const ANGRY = new Set(['gate', 'skystair', 'undercroft']);

/** How much of the fire is back: each ember that Toast has eaten is half of it */
export const warmth = () => (flag('finished') ? 1 : 0);

export class Roost {
  constructor(zone, pos) {
    this.zone = zone;
    this.pos = pos;
    this.nest = new Nest();
    this.nest.root.position.copy(pos);
    zone.root.add(this.nest.root);
    this.mother = createActor('mother_dragon');
    this.mother.root.traverse(o => (o.userData.noCollide = true));
    zone.root.add(this.mother.root);
    this.centre = V(0, 0, 10);
    this.a = 1.2;
    this.next = 22;
    this.dive = null;
    /** a story scene sets this to fly her itself: (dt, mother, t) => void */
    this.act = null;
    this.t = 0;
    this.mother.root.position.set(40, 36, 40);
    this.sit();
    zone.onUpdate(dt => this.update(dt));
  }
  get home() {
    return flag('finished');
  }
  sit() {
    if (!this.home) return;
    const M = this.mother;
    M.root.position.copy(this.pos).add(V(0, 0.5, -1.4));
    M.root.rotation.set(0, 0, 0);
    M.play('Idle');
  }
  /** fly her with a function of her own, or give her back with null */
  direct(act) {
    this.act = act;
    this.t = 0;
    this.dive = null;
  }
  update(dt) {
    this.t += dt;
    this.nest.update(dt, warmth());
    const M = this.mother,
      P = G.player;
    if (this.act) this.act(dt, M, this.t);
    else if (this.home) {
      if (M.name !== 'Idle') this.sit();
    } else if (P) this.dive ? this.#dive(dt, M, P) : this.#round(dt, M, P);
    M.update(dt);
  }
  /** head for a place: she turns to where she is going and leans into it */
  steer(M, to, dt, ease = 2.4) {
    _n.copy(to).sub(M.root.position);
    if (_n.lengthSq() > 1e-5) {
      const yaw = Math.atan2(_n.x, _n.z),
        turn = Math.atan2(Math.sin(yaw - M.root.rotation.y), Math.cos(yaw - M.root.rotation.y));
      M.root.rotation.order = 'YXZ';
      M.root.rotation.y += turn * (1 - Math.exp(-ease * dt));
      M.root.rotation.z = damp(M.root.rotation.z, clamp(-turn * 1.4, -0.6, 0.6), 2, dt);
      M.root.rotation.x = damp(M.root.rotation.x, -Math.atan2(_n.y, Math.hypot(_n.x, _n.z)) * 0.8, 4, dt);
    }
    M.root.position.copy(to);
  }
  #round(dt, M, P) {
    this.centre.lerp(P.position, 1 - Math.exp(-0.25 * dt));
    this.a += ROUND.speed * dt;
    const c = this.centre,
      a = this.a;
    _p.set(
      c.x + Math.cos(a) * ROUND.r,
      Math.max(c.y, 4) + ROUND.up + Math.sin(a * 2.3) * 3,
      c.z + Math.sin(a) * ROUND.r * 0.9,
    );
    // after a dive she is somewhere else: she flies back onto the circle rather than jumping to it
    const gap = _p.distanceTo(M.root.position);
    if (gap > 150) M.root.position.copy(_p);
    else if (gap > 1)
      _p.sub(M.root.position)
        .multiplyScalar(Math.min(1, (16 * dt) / gap))
        .add(M.root.position);
    this.steer(M, _p, dt);
    M.play(Math.sin(this.a * 3.1) > 0.1 ? 'Glide' : 'Fly');
    if (G.mode !== 'field' || G.flow?.busy || !ANGRY.has(G.state.quest)) return;
    if ((this.next -= dt) > 0) return;
    this.next = lerp(...DIVE.every, Math.random());
    const d = V(Math.sin(P.yaw), 0, Math.cos(P.yaw)),
      side = V(d.z, 0, -d.x);
    this.dive = { t: 0, d, side, at: P.position.clone(), fired: 0 };
  }
  /** straight at him, a wall of fire, and it always lands a little to one side */
  #dive(dt, M, P) {
    const D = this.dive;
    D.t += dt;
    const k = D.t / DIVE.time;
    if (k < 0.42) D.at.lerp(P.position, 1 - Math.exp(-2 * dt));
    const along = lerp(DIVE.from, -DIVE.from, k);
    _p.copy(D.at).addScaledVector(D.d, along);
    _p.y = D.at.y + DIVE.over + 22 * smooth(0.22, 0.5, Math.abs(k - 0.5)) ** 2;
    if (!D.t || D.t <= dt) D.from = M.root.position.clone();
    _p.lerp(D.from, 1 - smooth(0, 0.3, k));
    this.steer(M, _p, dt, 5);
    if (k > 0.26 && !D.roared) {
      D.roared = true;
      M.play('Fire', { loop: false });
      snd('warden_roar', M.root.position, { volume: 0.8, pitch: 1.35 });
    }
    if (k > 0.72 && M.name !== 'Fly') M.play('Fly');
    const shots = Math.floor((k - 0.4) / 0.022);
    if (shots > D.fired && D.fired < 5 && k > 0.4) {
      D.fired = shots;
      const q = V()
        .copy(D.at)
        .addScaledVector(D.d, 15 - shots * 2.7)
        .addScaledVector(D.side, 5);
      const y = this.zone.physics.groundY(q.x, q.z, q.y + 6);
      if (Number.isFinite(y)) q.y = y;
      fx('ember', q, { scale: 1.3 });
      if (shots === 2) {
        snd('ember', q);
        if (!calmMotion()) G.gfx.shake(0.22, 0.7);
      }
    }
    if (k >= 1) this.dive = null;
  }
}
