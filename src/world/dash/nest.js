// The Nest, the fifth road and the end of the journey: up a ridge of black rock over a sea of fire, with the Hollow Warden behind them for once,
// and the Ashmother waiting at the top.
import * as THREE from 'three';
import { G, clamp, damp, lerp, rng } from '../../core/ctx.js';
import { createActor } from '../../actors/character.js';
import { Nest } from '../../actors/nest.js';
import { snd, fx, shake } from '../../actors/field/common.js';
import { createMurk, createClouds } from '../../gfx/sky.js';
import { Batch, M4, at as move, merge, paint, tint } from '../overworld/util.js';
import { stoneBlock, C } from '../overworld/shapes.js';
import { glows } from '../overworld/ambient.js';
import { placing, gates, SHAPES } from './build.js';
import { ridge } from './meadow.js';
import { LANE, LENGTH, START, FINISH } from './course.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  loose = { collide: false },
  FIRE = -15,
  TOP = FINISH + 31, // where the nest is
  ROCK = {
    dirt: [0x8d7d80, 0xa29296],
    mid: [0x3a3038, 0x4a3d44],
    grass: [0x2e262e, 0x443840],
    lip: [0x241c24, 0x382c34],
    rock: [0x1c141c, 0x7a3a2c],
  };

export function buildNest(zone, road) {
  const B = new Batch(zone, 70),
    lamps = [];
  for (const [i, [a, b]] of road.pieces.entries()) B.geo(ridge(road, a, b, i + 20, ROCK), M4(0, 0, 0), paint(), loose);
  gates(B, road, lamps, { strings: false });
  edges(B, road, lamps);
  B.finish(zone.root);
  const sea = createMurk({
      level: FIRE,
      radius: 900,
      deep: 0x4a0f06,
      body: 0xc8380c,
      lit: 0xffb040,
      glow: 0xffd060,
      height: 3,
    }),
    c = placing(road).spot(LENGTH / 2),
    clouds = createClouds({ seed: 15, count: 26, radius: 420, inner: 110, center: [c.x, c.z], y: [0, 60] });
  zone.root.add(sea, clouds, glows(lamps.map(pos => ({ pos, color: 0xff7a2c, size: 3.4 }))), ash());
  for (const o of [sea, clouds]) if (o.update) zone.onUpdate(dt => o.update(dt));
  G.gfx.setMurkLevel?.(FIRE);
  zone.home = new Home(zone, road);
}
/** Teeth of rock on both sides, lit from below, and bowls of fire between them */
function edges(B, road, lamps) {
  const { spot, stand } = placing(road),
    R = rng(64);
  const tooth = (r, h, seed) =>
    tint(new THREE.ConeGeometry(r, h, 5, 2).translate(0, h / 2, 0), 0x8a3218, 0x2a2029, { seed, vary: 0.14 });
  for (let d = -24, i = 0; d < LENGTH; d += 7.5, i++)
    for (const s of [-1, 1]) {
      if (!road.solid(d - 2) || !road.solid(d + 2)) continue;
      const gs = [];
      for (let k = 0; k < 2; k++)
        gs.push(
          move(
            tooth(R.range(0.7, 1.5), R.range(2, 5.5), i * 3 + k),
            s * R.range(6.3, 7.6),
            -1,
            R.range(-2.4, 2.4),
            0,
            R.range(-0.2, 0.2),
            s * R.range(-0.3, 0.05),
          ),
        );
      // and great ones further out, rising from the fire
      if (i % 2 === (s > 0 ? 1 : 0))
        gs.push(
          move(tooth(R.range(4, 7), R.range(20, 34), i * 7), s * R.range(17, 30), FIRE - 4, 0, R() * 6, 0, s * -0.08),
        );
      if (i % 4 === (s > 0 ? 0 : 2)) {
        gs.push(
          stoneBlock(0.5, 1.7, 0.5, s * 5, 0.8, 0, 0, 0x2a2029, 0x5a4a50, i, 0.08),
          stoneBlock(1.2, 0.4, 1.2, s * 5, 1.8, 0, 0, C.brass, C.brassHi, i, 0.1),
          tint(move(new THREE.OctahedronGeometry(0.5), s * 5, 2.35, 0), 0xffb040, 0xfff0b0),
        );
        lamps.push(spot(d, s * 5, 2.6));
      }
      B.geo(merge(gs), stand(d), paint(), loose);
    }
  for (const g of road.gaps)
    for (const d of [g.a - 0.2, g.b + 0.2])
      B.geo(
        stoneBlock(LANE * 3 + 0.6, 0.18, 0.4, 0, 0.02, 0, 0, C.brass, C.brassHi, d, 0.04),
        stand(d),
        paint(),
        loose,
      );
}
/** Sparks that drift up round the camera wherever it goes */
function ash(n = 150) {
  const R = rng(9),
    g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      Array.from({ length: n * 3 }, () => R() * 30),
      3,
    ),
  );
  const m = new THREE.PointsMaterial({
      color: new THREE.Color(2.4, 0.9, 0.2),
      size: 0.11,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    o = new THREE.Points(g, m);
  m.onBeforeCompile = s => {
    s.uniforms.uTime = TIME;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed = mod(position + vec3(.8 * sin(uTime * .7 + position.y), 2.2 * uTime, .6 * uTime) - cameraPosition, 30.) - 15. + cameraPosition;',
      );
  };
  o.frustumCulled = false;
  o.userData.noCollide = true;
  o.renderOrder = 5;
  o.onBeforeRender = () => (TIME.value = G.time.now);
  return o;
}
const TIME = { value: 0 };

/** The Ashmother's nest at the top. She comes down to it when Leo gets there, and Toast goes to her. */
class Home {
  constructor(zone, road) {
    const { spot } = placing(road);
    this.nest = new Nest({ r: 6.4, inner: 4.3, h: 2.1 });
    this.at = spot(TOP, 0, -1.2);
    this.nest.root.position.copy(this.at);
    const hill = tint(new THREE.CylinderGeometry(9, 5, 16, 11).translate(0, -8, 0), 0x6a2a18, 0x4a3d44, { seed: 3 }),
      rock = new THREE.Mesh(hill, paint());
    rock.position.copy(this.at).y += 0.2;
    this.mother = createActor('mother_dragon');
    this.mother.root.scale.setScalar(0.9);
    this.yaw = road.heading(TOP) + Math.PI;
    this.mother.root.rotation.y = this.yaw;
    this.from = spot(TOP + 20, 26, 24);
    this.seat = this.at.clone().add(V(Math.sin(this.yaw) * -3, 1.2, Math.cos(this.yaw) * -3));
    /** where Toast lands, in front of her */
    this.lap = this.at.clone().add(V(Math.sin(this.yaw) * 4.6, 1.3, Math.cos(this.yaw) * 4.6));
    zone.root.add(rock, this.nest.root, this.mother.root);
    this.fresh();
  }
  fresh() {
    this.down = 0;
    this.warm = 0.25;
    this.landed = this.lit = false;
  }
  /** after: seconds since Leo passed the finish, or 0 before that */
  update(dt, after, d) {
    const M = this.mother;
    M.root.visible = this.nest.root.visible = d > FINISH - 170;
    if (!M.root.visible) return;
    if (after > 0) this.down = Math.min(1, this.down + dt / 2);
    const k = this.down * this.down * (3 - 2 * this.down);
    M.root.position.lerpVectors(this.from, this.seat, k);
    if (this.down >= 1 && !this.landed) {
      this.landed = true;
      fx('dust', this.seat, { scale: 3 });
      snd('dragon_roar', null, { volume: 0.5, pitch: 1.1 });
      shake(0.25, 0.4);
    }
    M.play(this.down < 1 ? 'Glide' : 'Idle');
    M.gaze(0, this.down < 1 ? 0 : -0.6); // down at the small one
    M.update(dt);
    if (after > 4 && !this.lit) {
      this.lit = true;
      this.warm = 1;
      snd('dragon_fire', null, { pitch: 1.5 });
      fx('ember', this.at, { scale: 2.4 });
    }
    this.nest.update(dt, this.warm);
  }
  dispose() {
    this.mother.dispose?.();
  }
}

const NEAR = 2.6, // from the middle of him to his front, at the size he is drawn here
  BIG = { far: 0.62, near: 0.44 };
/** The Hollow Warden, who takes the dragon's place behind them. It does what Chaser does, so that the run need not know which it is. */
export class WardenChaser {
  constructor(zone) {
    this.road = zone.way;
    this.actor = createActor('hollow_warden');
    this.root = new THREE.Group();
    this.root.add(this.actor.root);
    zone.root.add(this.root);
    this.fresh();
  }
  fresh() {
    this.d = START - 9;
    this.size = BIG.far;
    this.off = 0;
    this.next = 3;
    this.busy = 0;
    this.actor.dissolve = 0;
    this.actor.play('Idle');
  }
  act(clip, seconds) {
    this.actor.play(clip, { loop: false });
    this.busy = seconds;
  }
  roar(volume = 1) {
    this.act('Roar', 2);
    snd('dragon_roar', this.root.position, { volume, pitch: 0.55 });
    shake(0.35, 0.9);
  }
  update(dt, R, d, after) {
    let to = d - R.behind - NEAR,
      size = R.behind < 10 ? BIG.near : BIG.far;
    if (R.state === 'ready') [to, size] = [START - 9, BIG.far];
    if (R.state === 'caught') to = d - 2.2;
    if (R.state === 'done') {
      // he can come no further than the arch: the light of the nest takes him apart
      to = FINISH - 7;
      this.actor.dissolve = clamp((after - 0.8) / 2);
    }
    this.d = R.state === 'ready' ? to : Math.max(this.d + clamp(to - this.d, -30 * dt, 30 * dt), d - 30);
    this.size = dt ? damp(this.size, size, 2.2, dt) : size;
    this.off = damp(this.off, R.state === 'running' ? R.off * 0.6 : 0, 3, dt);
    const p = this.road.at(this.d, this.off, lerp(0.1, 0.5, clamp((R.behind - 5) / 12)));
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.y = this.road.heading(this.d);
    this.root.scale.setScalar(this.size);
    this.root.visible = this.actor.dissolve < 1;
    if (R.state === 'running' && !R.lesson && (this.next -= dt) <= 0) {
      this.next = 4.5;
      this.act('Smash', 1.6);
      snd('crumble_fall', this.root.position, { volume: 0.6 });
    }
    if (this.busy > 0 && (this.busy -= dt) <= 0) this.actor.play('Idle');
    this.actor.update(dt);
  }
  dispose() {
    this.actor.dispose?.();
  }
}

/** A wave of fire is as wide as the road and comes down it towards the runner */
export const NEST_SHAPES = {
  ...SHAPES,
  wall: () =>
    merge([
      stoneBlock(2.1, 1.15, 1.1, 0, 0.55, 0, 0.03, 0x120c14, 0x3c3038, 41, 0.14),
      stoneBlock(1.84, 0.95, 1.02, 0.06, 1.58, 0, -0.06, 0x8c2f2a, 0xff6a50, 42, 0.14),
      stoneBlock(1.3, 0.8, 0.9, -0.1, 2.48, 0, 0.14, 0x120c14, 0x4a3a44, 43, 0.14),
    ]),
  wave: () =>
    merge([
      ...[-0.9, -0.55, -0.2, 0.15, 0.5, 0.85].flatMap((x, i) => [
        tint(move(new THREE.ConeGeometry(0.34, 0.95 + (i % 3) * 0.16, 5), x, 0.42, (i % 2) * 0.16), 0xffe08a, 0xff5a10),
        tint(move(new THREE.ConeGeometry(0.24, 0.6, 5), x + 0.17, 0.26, -0.3), 0xffffff, 0xffa030),
      ]),
      tint(move(new THREE.BoxGeometry(2.3, 0.06, 1.5), 0, 0.08, 0.5), 0xa03808),
    ]),
};
export const NEST_PAINTS = {
  wave: () => new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.7, 1.35, 1.1) }),
};
