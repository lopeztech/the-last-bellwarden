// A fighter's body on the battlefield: movement, reactions, status looks. One Unit per Combat fighter.
import * as THREE from 'three';
import { G, damp, dampAngle, lerp, tween, wait } from '../core/ctx.js';
import { createActor } from '../actors/character.js';
import { mesh, tube, paint, mix3, bodyMat, glowMat, noise3, TAU } from '../actors/creatures_lib.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** seconds into each clip when the blow lands (at speed 1) */
export const HIT_AT = {
  '1H_Melee_Attack_Chop': 0.55,
  '1H_Melee_Attack_Slice_Diagonal': 0.35,
  '1H_Melee_Attack_Slice_Horizontal': 0.24,
  '1H_Melee_Attack_Stab': 0.4,
  '2H_Melee_Attack_Chop': 0.72,
  '2H_Melee_Attack_Slice': 0.38,
  '2H_Melee_Attack_Spin': 1.1,
  '1H_Melee_Attack_Jump_Chop': 0.74,
  Block_Attack: 0.42,
  Throw: 0.72,
  Spellcast_Shoot: 0.27,
  Unarmed_Melee_Attack_Kick: 0.36,
};
export class Unit {
  constructor(B, f, home) {
    this.B = B;
    this.f = f;
    const hero = f.side === 'hero',
      d = f.def_ ?? {};
    const id = hero ? B.heroActor(f.id) : d.actor;
    const a = (this.actor = createActor(id, { scale: d.scale ?? 1, look: d.look }));
    this.root = a.root;
    this.height = a.height;
    this.radius = a.radius;
    this.home = home.clone();
    this.face0 = hero ? Math.PI / 2 : -Math.PI / 2;
    this.yaw = this.yawT = this.face0;
    this.pos = home.clone();
    this.k = V();
    this.kv = V();
    this.root.position.copy(home);
    this.root.rotation.y = this.yaw;
    this.lean = 0;
    this.emit = {};
    this.busy = false;
    this.gone = false;
    this.fly = !!d.fly;
    this.hero = hero;
    this.boss = !!d.boss;
    if (!hero && a.isSkel) this.arm(d);
    if (a.mood !== undefined && !hero) a.mood = 0.45;
    if (hero) this.weaponAnchors();
    this.B.arena.scene.add(this.root);
    this.idle(0);
  }
  arm(d) {
    const a = this.actor;
    if (d.weapon) {
      this.weapon = a.attach('r', d.weapon);
    }
    if (d.shield) a.attach('l', d.shield);
    this.weaponAnchors();
    if (d.ornate === 'marshal') dressMarshal(this);
  }
  weaponAnchors() {
    const h = this.actor.handR;
    if (!h) return;
    const L = this.f.id === 'sable' ? 0.95 : this.f.id === 'odile' ? 1.4 : 1.45;
    this.tb = new THREE.Object3D();
    this.tb.position.set(0, 0.3, 0);
    this.tt = new THREE.Object3D();
    this.tt.position.set(0, L, 0);
    h.add(this.tb, this.tt);
    if (this.f.id === 'sable' && this.actor.handL) {
      this.tb2 = this.tb.clone();
      this.tt2 = this.tt.clone();
      this.actor.handL.add(this.tb2, this.tt2);
    }
  }
  trail(color, o) {
    if (!this.tb) return { stop() {} };
    const a = G.vfx.trail(this.tb, this.tt, { color, ...o }),
      b = this.tb2 ? G.vfx.trail(this.tb2, this.tt2, { color, ...o }) : null;
    return {
      stop() {
        a?.stop?.();
        b?.stop?.();
      },
    };
  }
  get chest() {
    return this.root.position.clone().add(V(0, this.height * (this.boss && this.f.def_.final ? 0.5 : 0.52), 0));
  }
  get front() {
    return V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  handPos() {
    return this.actor.handR?.getWorldPosition(V()) ?? this.chest;
  }
  /** the resting loop that matches what is happening to this fighter */
  idle(fade = 0.2) {
    if (this.gone || !this.f.alive) return;
    const f = this.f,
      a = this.actor;
    let n = 'Idle';
    if (a.isCreature) n = f.broken > 0 ? 'Stagger' : 'Idle';
    else if (f.guard) n = f.id === 'odile' || f.id === 'sable' ? 'Blocking' : 'Blocking';
    else if (f.broken > 0) n = 'Unarmed_Idle';
    else n = this.hero ? (f.id === 'odile' ? 'Idle' : 'Idle_Combat') : 'Idle_Combat';
    if (!a.has(n)) n = 'Idle';
    a.play(n, { fade, speed: f.broken > 0 && !a.isCreature ? 0.55 : f.status.haste ? 1.35 : f.status.chill ? 0.6 : 1 });
    this.clip = n;
  }
  play(n, o = {}) {
    return this.actor.play(n, { loop: false, ...o });
  }
  hitAt(n, speed = 1) {
    return (this.actor.hitTime ? this.actor.hitTime(n) : (HIT_AT[n] ?? 0.4)) / speed;
  }
  faceTo(p, snap) {
    this.yawT = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    if (snap) this.yaw = this.yawT;
  }
  faceHome(snap) {
    this.yawT = this.face0;
    if (snap) this.yaw = this.yawT;
  }
  /** point beside a target where this unit should stand to strike it */
  reach(t, gap = 0) {
    const d = this.home.clone().sub(t.pos).setY(0);
    if (d.lengthSq() < 0.01) d.set(this.hero ? -1 : 1, 0, 0);
    d.normalize();
    return t.pos
      .clone()
      .setY(0)
      .addScaledVector(d, t.radius + this.radius + 0.75 + gap);
  }
  async run(to, dur, { clip = 'Running_A', e = t => t, dust = true, speed = 1.35 } = {}) {
    const a = this.pos.clone(),
      b = to.clone();
    if (a.distanceTo(b) < 0.05) return;
    this.faceTo(b);
    this.actor.play(clip, { speed, fade: 0.08 });
    let em = dust && !this.fly ? G.vfx.emitter('dust_run', this.root) : null;
    await tween(dur, t => this.pos.lerpVectors(a, b, t), e);
    em?.stop();
  }
  async hop(to, dur, h = 1.2, { clip = 'Jump_Idle', e = t => t } = {}) {
    const a = this.pos.clone(),
      b = to.clone();
    if (clip) this.actor.play(clip, { fade: 0.06, restart: false });
    await tween(dur, t => {
      this.pos.lerpVectors(a, b, e(t));
      this.pos.y = lerp(a.y, b.y, t) + Math.sin(t * Math.PI) * h;
    });
  }
  async back(dur = 0.42) {
    const far = this.pos.distanceTo(this.home) > 0.4;
    if (far) {
      this.faceHome();
      await this.hop(this.home, dur, 0.9, {
        clip: this.actor.has('Dodge_Backward') && !this.actor.isCreature ? 'Dodge_Backward' : 'Running_A',
      });
      if (!this.fly) G.vfx.burst('dust_land', this.root.position, { scale: 0.6 });
    }
    this.pos.copy(this.home);
    this.faceHome();
    this.idle(0.16);
  }
  knock(dir, amt) {
    this.kv.addScaledVector(dir, amt * 9);
    this.kv.y = 0;
  }
  hurt(dir, { heavy, guard, color = 0xffffff } = {}) {
    this.actor.flash(color, 1);
    this.knock(dir, ((heavy ? 0.95 : 0.5) * (guard ? 0.35 : 1)) / Math.max(1, this.height / 3));
    if (this.busy || !this.f.alive) return;
    const n = guard && !this.actor.isCreature ? 'Block_Hit' : 'Hit_A';
    if (this.actor.isCreature && this.f.broken > 0) return;
    this.play(n, {
      fade: 0.04,
      speed: heavy ? 0.85 : 1.15,
      onEnd: () => {
        if (!this.busy) this.idle(0.2);
      },
    });
  }
  async die() {
    if (this.dying) return;
    this.dying = true;
    this.clearEmit();
    if (this.hero) {
      this.play('Death_A', { fade: 0.08, speed: 0.9 });
      G.audio.play('hero_down');
      await wait(0.5);
      G.vfx.burst('dust_land', this.root.position, {});
      return;
    }
    const a = this.actor;
    G.audio.play('enemy_die', { pitch: this.boss ? 0.7 : 1 });
    this.play(!a.isCreature && a.has('Death_C_Skeletons') ? 'Death_C_Skeletons' : 'Death_A', {
      fade: 0.06,
      speed: this.boss ? 0.7 : 1.1,
    });
    await wait(a.isCreature ? 0.55 : this.boss ? 1.5 : 0.65);
    G.vfx.burst('death_murk', this.root.position, { scale: Math.max(0.8, this.height / 2.2) });
    await tween(this.boss ? 1.5 : 0.75, t => {
      a.dissolve = t;
    });
    this.root.visible = false;
    this.gone = true;
  }
  revive() {
    this.dying = false;
    this.play('Lie_StandUp', { speed: 1.6, onEnd: () => this.idle() });
  }
  clearEmit() {
    for (const k in this.emit) this.emit[k].stop();
    this.emit = {};
  }
  update(dt) {
    if (this.gone) return;
    const n = Math.max(1, Math.ceil(dt / 0.016)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      this.kv.addScaledVector(this.k, -150 * h);
      this.kv.multiplyScalar(Math.exp(-15 * h));
      this.k.addScaledVector(this.kv, h);
    }
    this.root.position.copy(this.pos).add(this.k);
    this.yaw = dampAngle(this.yaw, this.yawT, 16, dt);
    this.root.rotation.y = this.yaw + (this.spin ?? 0);
    const sl = this.f.broken > 0 && !this.actor.isCreature && this.f.alive ? 0.32 : 0;
    this.lean = damp(this.lean, sl, 8, dt);
    this.actor.model.rotation.x = this.lean;
    this.actor.update(dt);
    if (this.f.alive)
      for (const k of ['burn', 'chill', 'ward', 'haste']) {
        if (this.f.status[k] && !this.emit[k])
          this.emit[k] = G.vfx.emitter(k, this.root, { scale: this.height / 2.2, radius: this.radius });
        else if (!this.f.status[k] && this.emit[k]) {
          this.emit[k].stop();
          delete this.emit[k];
        }
      }
  }
  dispose() {
    this.clearEmit();
    this.actor.dispose();
    for (const o of this.extra ?? []) {
      o.geometry?.dispose();
      o.material?.dispose?.();
    }
  }
}
/** The Grave Marshal's parade dress: antler crest, plate pauldrons, war banners and a cloak of chains */
function dressMarshal(u) {
  const a = u.actor,
    gold = bodyMat({ rough: 0.35, metal: 0.65, rim: 0xffd58a, rimAmt: 0.5 }),
    iron = bodyMat({ rough: 0.45, metal: 0.5, rim: 0x9fb8ff, rimAmt: 0.4 }),
    ember = glowMat(0xff7a2a, 1.7);
  const ex = (u.extra = []);
  const add = (p, g, m, o) => {
    const x = mesh(g, m, o);
    p.add(x);
    ex.push(x);
    return x;
  };
  const head = a.head,
    chest = a.chest;
  const pg = (g, A = '#6e4216', C = '#ffd27a') =>
    paint(g, (p, n, c) =>
      mix3(
        c,
        [
          [0, A],
          [0.55, '#c8892f'],
          [1, C],
        ],
        n.y * 0.4 + 0.5 + noise3(p.x * 9, p.y * 9, p.z * 9) * 0.15,
      ),
    );
  for (const s of [-1, 1]) {
    add(
      head,
      pg(
        tube(
          [
            [s * 0.42, 0.78, 0],
            [s * 0.8, 0.98, -0.05],
            [s * 1.02, 1.42, 0],
            [s * 0.86, 1.86, 0.16],
          ],
          t => 0.1 * (1 - t) + 0.014,
          { seg: 22, rad: 8 },
        ),
      ),
      gold,
    );
    add(
      head,
      pg(
        tube(
          [
            [s * 0.86, 1.06, -0.03],
            [s * 1.18, 1.16, 0.1],
            [s * 1.3, 1.42, 0.16],
          ],
          t => 0.06 * (1 - t) + 0.012,
          { seg: 12, rad: 7 },
        ),
      ),
      gold,
    );
    add(
      head,
      pg(
        tube(
          [
            [s * 0.6, 0.88, 0],
            [s * 0.58, 1.2, 0.14],
            [s * 0.66, 1.42, 0.2],
          ],
          t => 0.055 * (1 - t) + 0.012,
          { seg: 12, rad: 7 },
        ),
      ),
      gold,
    );
  }
  add(head, pg(new THREE.TorusGeometry(0.5, 0.055, 8, 28).rotateX(Math.PI / 2 - 0.1)), gold, { pos: [0, 0.76, 0] });
  const gem = add(head, new THREE.OctahedronGeometry(0.1), ember, { pos: [0, 0.84, 0.5], shadow: false });
  gem.scale.y = 1.5;
  for (const s of [-1, 1]) {
    const g = new THREE.SphereGeometry(0.34, 22, 12, 0, TAU, 0, Math.PI * 0.55);
    paint(g, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#1f2536'],
          [1, '#7f8fb8'],
        ],
        p.y * 2 + noise3(p.x * 8, p.y * 8, p.z * 8) * 0.2,
      ),
    );
    add(chest, g, iron, { pos: [s * 0.5, 0.28, 0], rot: [0, 0, s * -0.5], scale: [1.15, 0.85, 1.1] });
    add(chest, pg(new THREE.TorusGeometry(0.35, 0.035, 7, 24).rotateX(Math.PI / 2)), gold, {
      pos: [s * 0.5, 0.26, 0],
      rot: [0, 0, s * -0.5],
      scale: [1.15, 1, 1.1],
    });
    const sp = new THREE.ConeGeometry(0.07, 0.32, 7);
    add(chest, pg(sp), gold, { pos: [s * 0.68, 0.58, 0], rot: [0, 0, s * -0.55] });
  }
  for (const s of [-1, 1]) {
    add(
      chest,
      paint(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 7), (p, n, c) => c.set('#4a2f20')),
      iron,
      { pos: [s * 0.42, 1.05, -0.42], rot: [-0.12, 0, s * -0.13] },
    );
    const b = G.assets.prop('d_banner_patternA_red', { scale: 0.5 });
    b.position.set(s * 0.62, 0.72, -0.5);
    b.rotation.set(-0.12, s * 0.16, s * -0.13);
    chest.add(b);
    add(chest, pg(new THREE.ConeGeometry(0.08, 0.28, 6)), gold, {
      pos: [s * 0.58, 2.36, -0.56],
      rot: [-0.12, 0, s * -0.13],
    });
  }
  u.actor.materials.push(gold, iron);
}
