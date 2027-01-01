// The runaway bell: the last one the founders cast, still trying to reach the tower.
import * as THREE from 'three';
import { damp } from '../../core/ctx.js';
import { snd, fx, shake } from '../../actors/field/common.js';
import { mesh, glow } from '../overworld/util.js';
import { greatBell } from '../overworld/shapes.js';
import { at, solid, surging, BELL_REST } from './course.js';
import { bellSpeed } from './run.js';

const SIZE = 6.2,
  R = (SIZE / 2) * 0.94,
  REACH = 2.7;
export class RunawayBell {
  constructor(zone) {
    const g = greatBell(SIZE),
      body = new THREE.Group(),
      lying = new THREE.Group();
    body.add(mesh(g.bell), mesh(g.crack, glow(0x5fe3e0, 2.2), false));
    body.position.y = SIZE * 0.42;
    lying.add(body);
    lying.rotation.z = Math.PI / 2; // on its side, mouth to one edge of the road
    this.spin = new THREE.Group();
    this.spin.add(lying);
    this.root = new THREE.Group();
    this.root.add(this.spin);
    this.root.userData.noCollide = true;
    zone.root.add(this.root);
    this.zone = zone;
    this.rest();
  }
  /** Asleep at the top of the slope, or waiting behind a checkpoint */
  rest(d = BELL_REST, wait = Infinity) {
    this.d = d;
    this.wait = wait;
    this.v = 0;
    this.vy = 0;
    this.lift = 0;
    this.angle = 0;
    this.rolling = false;
    this.gone = false;
    this.surge = false;
    this.toll = 0;
    this.root.visible = true;
    this.#place();
  }
  start(wait = 0) {
    this.wait = wait;
  }
  #place() {
    const p = at(this.d);
    this.root.position.set(p.x, p.y + R + this.lift, p.z);
    this.root.rotation.y = Math.atan2(p.tx, p.tz);
    this.spin.rotation.x = this.angle;
  }
  /** Returns true when it runs the runner over */
  update(dt, runner, end) {
    if (this.gone) return false;
    if (!this.rolling) {
      if ((this.wait -= dt) > 0) return false;
      this.rolling = true;
      snd('bell_toll', this.root.position);
    }
    const surge = surging(runner.d);
    if (surge && !this.surge) this.onSurge?.();
    this.surge = surge;
    this.v = damp(this.v, bellSpeed(runner.d - this.d, surge), 2.6, dt);
    this.d += this.v * dt;
    this.angle += (this.v / R) * dt;
    if (this.d > end) {
      // the last gap is too wide for it
      this.vy -= 20 * dt;
      this.lift += this.vy * dt;
      this.#place();
      if (this.lift < -34) {
        this.gone = true;
        this.root.visible = false;
        snd('great_bell', this.root.position);
        shake(0.6, 1.2);
      }
      return false;
    }
    if (this.lift <= 0 && solid(this.d) && !solid(this.d + 1.2)) this.vy = 7; // it bounds over the small ones
    this.vy -= 30 * dt;
    this.lift += this.vy * dt;
    if (this.lift < 0) {
      if (this.vy < -4) {
        shake(0.3, 0.25);
        snd('land_heavy', this.root.position);
      }
      this.lift = 0;
      this.vy = 0;
    }
    this.#place();
    this.toll -= this.v * dt;
    if (this.toll <= 0) {
      this.toll = 7.5;
      const p = this.root.position;
      snd('bell_toll', p, { volume: 0.55, pitch: 0.9 + (this.v - 6) * 0.04 });
      shake(0.1, 0.3);
      fx('dust', p.clone().setY(p.y - R), { count: 8, scale: 1.8 });
    }
    for (const e of [...this.zone.entities.list])
      if (e.kind === 'breakable' && Math.abs(e.roadD - this.d) < 1.6) e.onHit({ kind: 'bell' });
    return runner.d - this.d < REACH && runner.d > this.d - 2 && runner.height < 4.5;
  }
}
