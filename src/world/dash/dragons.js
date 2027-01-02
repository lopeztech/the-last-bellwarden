// The two dragons of the Sky Run: the Ashmother, who chases, and Toast, who rides on Leo's helmet and thinks Leo is his mum.
// Her fire always just misses: it only ever lands beside the road, and nothing in the rules knows about it.
import * as THREE from 'three';
import { G, clamp, damp, lerp, smooth } from '../../core/ctx.js';
import { createActor } from '../../actors/character.js';
import { snd, fx, shake } from '../../actors/field/common.js';
import { hat } from '../../actors/hats.js';
import { START, FINISH, LANE } from './course.js';
import { sizeOf } from './wardrobe.js';

const V = () => new THREE.Vector3(),
  spot = (road, d, off, up, out) => {
    const p = road.at(d, off, up);
    return out.set(p.x, p.y, p.z);
  };
/** She is drawn larger where she has the sky to herself, and smaller over the road, so that the lanes stay in sight */
const SIZE = { sky: 0.62, road: 0.4 },
  NOSE = 9.6, // from her middle to her nose, at full size
  REST = -6; // where she waits before a run, measured from her nose to Leo

export class Chaser {
  constructor(zone) {
    this.road = zone.way;
    this.actor = createActor('mother_dragon');
    this.root = new THREE.Group();
    this.root.add(this.actor.root);
    zone.root.add(this.root);
    this.fire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.5, 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.26, 0.02) }),
    );
    this.fire.visible = false;
    zone.root.add(this.fire);
    this.shade = new THREE.Mesh(
      outline(),
      new THREE.MeshBasicMaterial({
        color: 0x1a0c30,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.shade.renderOrder = 2;
    zone.root.add(this.shade);
    this.from = V();
    this.to = V();
    this.gust = V();
    this.fresh();
  }
  /** back to the start, waiting */
  fresh() {
    this.nose = START + REST;
    this.up = 2.6;
    this.size = SIZE.sky;
    this.off = 0;
    this.t = 0;
    this.beat = 0;
    this.next = 2.4; // seconds to her next fireball
    this.ball = -1;
    this.side = 1;
    this.fire.visible = false;
    this.dive = null;
    this.act('Fly');
  }
  act(clip) {
    this.actor.play(clip, { loop: clip === 'Fly' });
    this.busy = clip === 'Fly' ? 0 : this.actor.constructor.DUR[clip];
  }
  /** She flies on over their heads and reaches down for her baby, in the lane that is marked */
  reach(row) {
    this.dive = { off: (row.kinds.indexOf('reach') - 1) * LANE, t: 0 };
    snd('dragon_wing', this.root.position, { volume: 1, pitch: 0.8 });
    snd('dragon_roar', this.root.position, { volume: 0.45, pitch: 1.3 });
  }
  /** She dives from high behind, skims the road over his head, and climbs away to one side */
  swoop(row) {
    this.dive = { row, from: Math.max(1, row.d - this.at), t: 0, past: 0, way: (this.side = -this.side) };
    snd('dragon_roar', this.root.position, { volume: 1, pitch: 1.1 });
    snd('dragon_wing', this.root.position, { volume: 1, pitch: 0.7 });
    shake(0.2, 0.5);
  }
  /** Where she is in a swoop: her middle from Leo, how high, how far aside. It follows him and not the clock, so that she hangs in the air while a lesson waits. */
  #swooping(D, dt, d) {
    const ahead = D.row.d - d;
    if (ahead < 0.6 || D.past) {
      if (!D.past) {
        // well ahead of the camera, which she is just passing
        for (const s of [-1, 1]) fx('land', spot(this.road, d + 6, s * 2.6, 0.1, this.gust), { scale: 1.1 });
        snd('dragon_wing', null, { volume: 1, pitch: 1.2 });
        shake(0.45, 0.5);
      }
      D.past += dt;
    }
    const t = D.past,
      m = t ? -6 + 27 * t + 12 * t * t : -6 - 30 * clamp((ahead - 0.6) / D.from),
      up = lerp(0.7, 17, smooth(1, -24, m) ** 1.25) + 30 * smooth(11, 52, m) ** 1.5;
    return { m, up, side: (D.off ?? 0) * smooth(26, 10, m) + D.way * 16 * smooth(13, 52, m) ** 1.4 };
  }
  roar(volume = 1) {
    this.act('Roar');
    snd('dragon_roar', this.root.position, { volume });
    shake(0.35, 0.9);
  }
  /** One frame. R: the rules. d: how far Leo has got, also after the finish. after: seconds since the run ended */
  update(dt, R, d, after) {
    this.t += dt;
    this.at = d;
    let to = d - R.behind,
      up = lerp(0.7, 3.4, clamp((R.behind - 5) / 12)),
      size = SIZE.road;
    if (R.state === 'ready') [to, up, size] = [START + REST, 2.6, SIZE.sky];
    if (R.state === 'caught') {
      // over him, and up into the sky
      this.nose += 21 * dt;
      up = 0.7 + after * after * 5;
    } else if (R.state === 'done') {
      // she breaks off above the finish and watches them go
      to = FINISH - 1;
      up = 5.5;
      size = SIZE.sky;
      this.nose = damp(this.nose, to, 1.6, dt);
      if (after > 1.1 && !this.said) {
        this.said = true;
        this.roar(0.8);
      }
    } else if (R.state === 'ready') this.nose = to;
    else this.nose = Math.max(Math.min(this.nose + 30 * dt, to), d - 24);
    if (R.state !== 'done') this.said = false;
    this.up = dt ? damp(this.up, up, 4, dt) : up;
    this.size = dt ? damp(this.size, size, 2.2, dt) : size;
    this.off = damp(this.off, R.state === 'running' ? R.off * 0.5 : 0, 3, dt);
    const D = this.dive;
    let side = this.off,
      over = this.up,
      nose = this.nose;
    let tilt = 0,
      bank = clamp((R.off - this.off) * -0.06, -0.3, 0.3);
    if (D?.row && !D.past) D.off = damp(D.off ?? R.off * 0.5, R.off, 6, dt); // right over him, whichever lane he is in
    if (D && (R.state !== 'running' || (R.near > 0 && !D.row) || D.t > 3 || D.past > 1.6)) this.dive = null;
    else if (D?.row) {
      const q = this.#swooping(D, dt, d),
        soon = this.#swooping({ ...D, past: D.past + 0.03 }, 0, D.past ? d : d + 0.5);
      this.size = damp(this.size, SIZE.sky, 5, dt);
      nose = d + q.m + NOSE * this.size;
      over = q.up;
      side = q.side;
      tilt = D.past ? clamp((q.up - soon.up) / Math.max(0.1, soon.m - q.m), -0.9, 0.6) : 0.55 * smooth(0, 6, q.up);
      bank = D.way * 0.7 * smooth(14, 30, q.m);
    } else if (D) {
      // high over the camera, down in front of them, and up and away
      D.t += dt;
      const t = D.t;
      nose = d + lerp(-14, 21, smooth(0, 1.15, t)) + 26 * smooth(1.9, 3, t);
      over = lerp(13, 5.2, smooth(0.35, 1.2, t)) + 34 * smooth(1.8, 3, t) ** 2;
      side = D.off;
      this.size = damp(this.size, SIZE.sky, 5, dt);
    }
    const mid = nose - NOSE * this.size;
    spot(this.road, mid, side, over, this.root.position);
    this.root.rotation.set(tilt, this.road.heading(mid), bank, 'YXZ');
    this.root.scale.setScalar(this.size);
    // close behind him she holds her wings level, because raised they would hide the lanes at the sides
    if (this.busy > 0) this.busy -= dt;
    const low = R.behind < 11 || (D?.row && D.past < 0.7);
    if (this.busy <= 0) this.actor.play(R.state === 'running' && low ? 'Glide' : 'Fly');
    this.actor.gaze(clamp((R.off - this.off) * 0.3, -1, 1), -0.5);
    this.actor.update(dt);
    this.#wings(dt, R);
    this.#shade(R, d);
    this.#fire(dt, R, d);
  }
  #wings(dt, R) {
    if (R.state !== 'running' || (this.beat -= dt) > 0) return;
    const close = R.near > 0;
    this.beat = close ? 0.7 : 1.43;
    snd('dragon_wing', this.root.position, { volume: close ? 1 : 0.55 });
  }
  /** While she is out of the picture behind, her shadow is over them */
  #shade(R, d) {
    // in a swoop it falls on them, grows darker as she comes down, and runs on ahead with her
    const D = this.dive?.row && this.dive,
      q = D && this.#swooping(D, 0, d),
      k = q
        ? 0.5 + smooth(17, 5, q.up)
        : R.state === 'running' && !this.dive
          ? smooth(7, 13, R.behind) * smooth(0.4, 2, R.time)
          : 0,
      s = this.shade,
      here = d + (q ? Math.max(1.5, q.m) : 1.5 + Math.sin(this.t * 0.5) * 2.5);
    s.visible = k > 0.01 && this.road.solid(here - 2) && this.road.solid(here + 2);
    if (!s.visible) return;
    spot(this.road, here, q ? q.side : Math.sin(this.t * 0.37) * 0.9, 0.07, s.position);
    const ahead = this.road.at(here + 2, 0, 0),
      back = this.road.at(here - 2, 0, 0);
    s.rotation.set(-Math.atan2(ahead.y - back.y, 4), this.road.heading(here), 0, 'YXZ');
    if (q) s.scale.setScalar(1 + 0.05 * q.up);
    else s.scale.set(0.78 + 0.22 * Math.cos(this.t * 4.4), 1, 1);
    s.material.opacity = 0.5 * k;
  }
  #fire(dt, R, d) {
    if (R.state === 'running' && R.time > 2 && !R.lesson && !this.dive) this.next -= dt;
    if (this.next <= 0) {
      this.next = R.near > 0 ? 2.6 : 5.2;
      this.side = -this.side;
      this.ball = 0;
      this.from.copy(this.root.position).y += R.near > 0 ? 1 : 7;
      spot(this.road, Math.min(d + 17, FINISH + 6), this.side * 4.7, 0.2, this.to);
      if (R.near > 0) this.act('Fire');
      snd('dragon_fire', this.root.position);
    }
    const f = this.fire;
    f.visible = this.ball >= 0;
    if (this.ball < 0) return;
    this.ball += dt / 0.75;
    const k = Math.min(1, this.ball);
    f.position.lerpVectors(this.from, this.to, k).y += Math.sin(k * Math.PI) * 3.2;
    f.scale.setScalar(0.8 + 0.25 * Math.sin(this.t * 50));
    if (G.time.frame % 3 === 0) fx('ember', f.position, { scale: 0.35 });
    if (k < 1) return;
    this.ball = -1;
    f.visible = false;
    fx('ember', this.to, { scale: 1.7 });
    fx('smoke', this.to, { scale: 1.2 });
    snd('dragon_burst', this.to);
    shake(0.1, 0.2);
  }
  dispose() {
    this.actor.dispose?.();
    for (const m of [this.fire, this.shade]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
/** Her shape from above, lying flat: wings, head and tail */
function outline() {
  const half = [
    [0, 3.9],
    [0.3, 3.5],
    [0.28, 2.2],
    [0.55, 1.5],
    [1.9, 2],
    [3.5, 1],
    [3.2, -0.4],
    [2.5, 0.05],
    [2.1, -0.9],
    [1.4, -0.3],
    [0.85, -1],
    [0.4, -0.9],
    [0.2, -2.6],
    [0.5, -3.3],
    [0, -3.9],
  ];
  const s = new THREE.Shape(
    [
      ...half,
      ...half
        .slice(1, -1)
        .reverse()
        .map(([x, y]) => [-x, y]),
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const g = new THREE.ShapeGeometry(s);
  return g.rotateX(Math.PI / 2);
}

export class Toast {
  constructor(zone) {
    this.actor = createActor('baby_dragon');
    this.root = this.actor.root;
    this.root.scale.setScalar(0.7);
    zone.root.add(this.root);
    this.busy = 0;
  }
  grow(ranks) {
    this.actor.growth = sizeOf(ranks);
  }
  wear(id) {
    this.actor.hat = id ? hat(id) : null;
  }
  do(clip, seconds = 1) {
    this.actor.play(clip, { loop: false });
    this.busy = seconds;
  }
  /** goes: 0 on the helmet, 1 at `to`, for when he flies off by himself */
  update(dt, P, R, goes = 0, to = null) {
    const head = P.char.head;
    head.updateWorldMatrix(true, false);
    head.localToWorld(this.root.position.set(0, 0.86, -0.08));
    this.root.rotation.y = P.yaw;
    if (goes > 0) {
      this.root.position.lerp(to, goes).y += Math.sin(goes * Math.PI) * 2.4;
      this.root.visible = true;
      this.actor.play(goes < 1 ? 'Fly' : 'Cheer', { loop: true });
      return this.actor.update(dt);
    }
    // in a flight he is above Leo and holds on to the helmet
    this.up = damp(this.up ?? 0, R.flying ? 0.3 : 0, 6, dt);
    this.root.position.y += this.up;
    this.root.visible = P.char.root.visible;
    this.busy = Math.max(0, this.busy - dt);
    if (!this.busy)
      this.actor.play(R.h > 0.4 || R.h < -0.2 ? 'Fly' : 'Ride', { speed: R.state === 'running' ? R.speed / 11 : 0.35 });
    // he looks back at her when she is close
    this.actor.gaze(R.near > 0 ? Math.sin(G.time.now * 1.5) * 1.3 : 0, 0.1);
    this.actor.update(dt);
  }
  dispose() {
    this.actor.dispose?.();
  }
}
