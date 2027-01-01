// Toast in the field: on top of Bram's helmet while he is small, flying beside him once he has eaten an ember.
import * as THREE from 'three';
import { G, damp, clamp } from '../../core/ctx.js';
import { flag } from '../../data/state.js';
import { createActor } from '../character.js';
import { fx, snd } from './common.js';

const _p = new THREE.Vector3(),
  _w = new THREE.Vector3();
/** how far he has grown: nothing, half, all of it. Each ember does half */
export const grown = () => (flag('shard_deep') ? 1 : flag('shard_sky') ? 0.5 : 0);
/** He is Bram's from the first scene on. Games from before he was written have that flag too. */
export const hatched = () => flag('opened_eyes');
/** up there he has to be small enough to look like a passenger, not a hat */
export const RIDE = 0.7;
/** the top of the helmet, measured from the neck */
export const TOP = 0.86;

export class Toast {
  constructor(player) {
    this.P = player;
    this.actor = null;
    this.hidden = false; // a story scene puts its own dragon in the picture
    this.size = -1;
    this.t = 0;
    this.busy = 0;
    this.vel = 0;
  }
  get root() {
    return this.actor?.root;
  }
  #make(growth) {
    const was = this.actor;
    this.actor = createActor('baby_dragon', { growth });
    this.actor.root.traverse(o => (o.userData.noCollide = true));
    this.size = growth;
    const r = this.actor.root;
    if (was) r.position.copy(was.root.position);
    else this.place(r.position);
    this.P.root.parent?.add(r);
    was?.root.removeFromParent();
    was?.dispose?.();
    if (was) {
      fx('ember', r.position, { scale: 1.1 });
      snd('levelup', r.position);
      this.play('Cheer', 1.6);
    }
  }
  /** a clip for a little while, then back to riding or flying */
  play(clip, seconds = 1) {
    this.clip = clip;
    this.busy = seconds;
    this.fresh = true;
  }
  /** where he belongs right now */
  place(out) {
    const P = this.P;
    if (this.size > 0) {
      // behind the right shoulder, clear of Bram and of the view ahead
      _w.set(-1.15, 0, -0.85).applyAxisAngle(THREE.Object3D.DEFAULT_UP, P.yaw);
      return out
        .copy(P.position)
        .add(_w)
        .add(_p.set(0, 0.75 + Math.sin(this.t * 1.7) * 0.12, 0));
    }
    const s = P.char.head ?? P.char.root;
    s.updateWorldMatrix(true, false);
    return s.localToWorld(out.set(0, TOP, -0.08));
  }
  update(dt) {
    const P = this.P,
      on = hatched() && !this.hidden && !G.zone?.noToast;
    if (this.actor) this.actor.root.visible = on && P.char.root.visible && !P.hidden;
    if (!on) return;
    if (this.size !== grown()) this.#make(grown());
    const A = this.actor,
      r = A.root;
    if (!r.parent) P.root.parent?.add(r);
    this.t += dt;
    this.place(_p);
    const small = this.size === 0,
      gap = r.position.distanceTo(_p);
    if (small || gap > 14) r.position.copy(_p);
    else for (const k of ['x', 'y', 'z']) r.position[k] = damp(r.position[k], _p[k], k === 'y' ? 7 : 9, dt);
    r.scale.setScalar(small ? RIDE : 0.8);
    const turn = Math.atan2(Math.sin(P.yaw - r.rotation.y), Math.cos(P.yaw - r.rotation.y));
    r.rotation.y += small ? turn : turn * (1 - Math.exp(-8 * dt));
    this.vel = damp(this.vel, clamp(P.speed / 9), 5, dt);
    if (this.busy > 0) {
      this.busy -= dt;
      if (this.fresh) A.play(this.clip, { loop: false });
      this.fresh = false;
    } else A.play(small ? 'Ride' : 'Fly', { speed: small ? 0.35 + this.vel * 0.75 : 0.8 + this.vel * 0.4 });
    A.update(dt);
  }
  dispose() {
    this.actor?.root.removeFromParent();
    this.actor?.dispose?.();
    this.actor = null;
  }
}
