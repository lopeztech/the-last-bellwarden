// The Tolling Road: an old viaduct the founders rolled new bells down. First you run it. Then something runs after you.
// The course is data in road/course.js, the rules are in road/run.js, the bell in road/bell.js. This file builds the place and joins them up.
import * as THREE from 'three';
import { G, rng, wait } from '../core/ctx.js';
import { save } from '../data/state.js';
import { Zone } from './zone.js';
import * as K from './kinds.js';
import { snd, fx, shake, solidBox, give } from '../actors/field/common.js';
import { createTerrainMaterial, createRockMaterial } from '../gfx/terrain.js';
import { createTrees, createPlants } from '../gfx/foliage.js';
import { createMurk, createDistantIslands, createClouds } from '../gfx/sky.js';
import { Batch, M4, at as move, glow, merge, paint, tint } from './overworld/util.js';
import { archPanel, stoneBlock, voussoirs, bunting, C } from './overworld/shapes.js';
import { isletGeometry } from './overworld/skystair.js';
import { glows } from './overworld/ambient.js';
import {
  at,
  heading,
  locate,
  solid,
  HALF,
  LENGTH,
  PIECES,
  GAPS,
  CRUMBLES,
  MOVER,
  SPIKES,
  CRATES,
  GLINTS,
  CHECKPOINTS,
  WAKE,
  BELL_REST,
  FINISH,
} from './road/course.js';
import { Run, record } from './road/run.js';
import { RunawayBell } from './road/bell.js';
import { RunHud, runCard } from '../ui/runhud.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z),
  MURK = -40,
  PI = Math.PI;
const spot = (d, off, up) => {
  const p = at(d, off, up);
  return V(p.x, p.y, p.z);
};
const START_ARCH = 12;

export class TollingRoad extends Zone {
  id = 'road';
  preset = 'title';
  music = 'skystair';
  title = 'The Tolling Road';
  arena = 'sky';
  killY = -26;
  run = new Run();
  place = { d: 6, off: 0, height: 0 };
  #busy = false;

  async build() {
    this.islets = [];
    this.lamps = [];
    this.terrainMat = createTerrainMaterial();
    this.rockMat = createRockMaterial();
    const B = new Batch(this, 60);
    this.#road(B);
    this.#viaduct(B);
    this.#gates(B);
    this.#islets(B);
    B.finish(this.root);
    this.#things();
    this.#sky();
    this.bell = new RunawayBell(this);
    this.bell.onSurge = () => this.#surge();
    this.hud = new RunHud();
    this.spawns = {
      start: { pos: spot(6, 0, 0.1), yaw: heading(6) },
      chase: { pos: spot(CHECKPOINTS[3], 0, 0.1), yaw: heading(CHECKPOINTS[3]) },
    };
    this.cam = { rail: () => this.#rail() };
    this.onUpdate(dt => this.#tick(dt));
  }

  // ---------------------------------------------------------------- the place
  /** Three uneven rows of paving, kerbs, and one plain ribbon underneath that feet actually stand on */
  #road(B) {
    const R = rng(77);
    for (const [a, b] of PIECES) {
      const rows = Math.max(1, Math.round((b - a) / 2.3)),
        len = (b - a) / rows;
      for (let i = 0; i < rows; i++) {
        const d = a + (i + 0.5) * len,
          yaw = heading(d);
        const slope = Math.atan2(at(d - 0.5).y - at(d + 0.5).y, 1);
        for (const [off, w] of [
          [-2.35, 2.3],
          [0, 2.3],
          [2.35, 2.3],
        ]) {
          const p = at(d, off),
            g = stoneBlock(
              w - R.range(0.02, 0.1),
              0.7,
              len - R.range(0.03, 0.12),
              0,
              -0.36 + R.range(-0.03, 0.015),
              0,
              R.range(-0.012, 0.012),
              0x8a8090,
              i % 5 && off ? 0xe0cdb6 : 0xd0b9a6,
              i * 7 + off,
              0.07,
            );
          B.geo(
            g,
            new THREE.Matrix4().compose(
              V(p.x, p.y, p.z),
              new THREE.Quaternion().setFromEuler(new THREE.Euler(slope, yaw, 0, 'YXZ')),
              V(1, 1, 1),
            ),
            paint(),
            { collide: false },
          );
        }
        for (const s of [-1, 1])
          if (R() > 0.13) {
            const h = R() > 0.8 ? 0.95 : 0.5,
              p = at(d, s * (HALF + 0.15));
            B.geo(
              stoneBlock(
                0.62,
                h,
                len * R.range(0.7, 0.95),
                0,
                h / 2 - 0.15,
                0,
                R.range(-0.05, 0.05),
                0x77708a,
                0xd8c6b4,
                i + s,
                0.08,
              ),
              M4(p.x, p.y, p.z, yaw),
              paint(),
              { collide: false },
            );
          }
      }
      this.physics.addStatic(this.#ribbon(a, b));
    }
    for (const d of [0.4, LENGTH - 0.6]) solidBox(this, spot(d, 0, 2), V(12, 6, 0.5), heading(d));
  }
  #ribbon(a, b) {
    const pos = [],
      idx = [],
      n = Math.max(2, Math.ceil(b - a)),
      W = HALF + 0.35;
    for (let i = 0; i <= n; i++) {
      const d = a + ((b - a) * i) / n;
      for (const [off, up] of [
        [-W, 0],
        [W, 0],
        [W, -1.2],
        [-W, -1.2],
      ]) {
        const p = at(d, off, up);
        pos.push(p.x, p.y, p.z);
      }
    }
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 4; k++) {
        const q = i * 4 + k,
          r = i * 4 + ((k + 1) % 4);
        idx.push(q, r, r + 4, q, r + 4, q + 4);
      }
    const e = n * 4;
    idx.push(0, 3, 2, 0, 2, 1, e, e + 1, e + 2, e, e + 2, e + 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new THREE.Mesh(g);
  }
  /** Arches down into the Murk wherever the road is whole, bare piers where it is not */
  #viaduct(B) {
    const span = 15,
      opt = { collide: false, chunk: undefined };
    for (let d = 0, i = 0; d < LENGTH; d += span, i++) {
      const m = Math.min(LENGTH - 1, d + span / 2),
        whole = !GAPS.some(g => g.b > d - 1 && g.a < d + span + 1),
        p = at(m),
        yaw = heading(m) + PI / 2;
      if (whole) {
        const gs = [
          move(
            tint(archPanel(span + 0.6, 13, 10.4, 6.6, 5.6), 0x4c4468, 0xc4ab9c, { vary: 0.05, seed: i }),
            0,
            -13.75,
            0,
          ),
          ...[-2.95, 2.95].flatMap(z =>
            voussoirs(5.2, 0.5, 11, 0.95, 0x77708a, 0xe0cdb6, i).map(g => move(g, 0, -7.15, z)),
          ),
        ];
        B.geo(merge(gs), M4(p.x, p.y, p.z, yaw), paint(), opt);
      }
      if (solid(d + 0.5)) {
        const q = at(d + 0.5);
        B.geo(
          merge([
            stoneBlock(5.2, 46, 4.8, 0, -36, 0, 0, 0x2f2a4c, 0xa8949c, i, 0.3),
            stoneBlock(6.4, 1, 6, 0, -13.4, 0, 0, 0x77708a, 0xd8c6b4, i + 3, 0.16),
          ]),
          M4(q.x, q.y, q.z, heading(d + 0.5)),
          paint(),
          opt,
        );
      }
    }
  }
  /** An arch over the road at the start, at the bell's resting place and at the end, each hung with flags and lamps */
  #gates(B) {
    for (const [d, h] of [
      [START_ARCH, 7.4],
      [WAKE - 4, 9.6],
      [FINISH - 1, 7.4],
    ]) {
      const p = at(d),
        yaw = heading(d),
        gs = [];
      for (const s of [-1, 1]) {
        gs.push(
          stoneBlock(1.5, h, 1.7, s * (HALF + 1), h / 2 - 0.5, 0, 0, 0x6a6480, 0xdcc8b4, s + d, 0.14),
          stoneBlock(1.9, 0.5, 2.1, s * (HALF + 1), h - 0.5, 0, 0, C.brass, C.brassHi, d, 0.1),
        );
        this.lamps.push(spot(d, s * (HALF + 1), h + 0.5));
      }
      gs.push(...voussoirs(HALF + 0.35, 1.7, 13, 1.2, 0x77708a, 0xe8d6bc, d | 0).map(g => move(g, 0, h - 0.4, 0)));
      B.geo(merge(gs), M4(p.x, p.y, p.z, yaw), paint(), { collide: false });
    }
    for (let d = 24, i = 0; d < LENGTH - 20; d += 29, i++) {
      if (!solid(d)) continue;
      const a = spot(d, -HALF - 0.6, 8.2),
        b = spot(d + 3, HALF + 0.6, 8.2),
        gs = [bunting(a, b, 1.1, i)].flat();
      for (const [q, dd] of [
        [a, d],
        [b, d + 3],
      ]) {
        const y = at(dd).y;
        gs.push(stoneBlock(0.3, q.y - y + 0.5, 0.3, q.x, (q.y + y) / 2, q.z, heading(dd), C.wood, C.woodHi, i, 0.05));
        this.lamps.push(q.clone().add(V(0, 0.35, 0)));
      }
      B.geo(merge(gs.map(g => g.geo ?? g)), M4(0, 0, 0), paint(), { collide: false });
    }
  }
  /** Small islands beside the road, with trees. Only scenery: nobody can reach them. */
  #islets(B) {
    const R = rng(311),
      trees = { blossom: [], birch: [], pine: [] },
      plants = [];
    for (let d = 10, i = 0; d < LENGTH; d += 21, i++)
      for (const s of [-1, 1]) {
        const r = R.range(2.6, 5.4),
          p = spot(d + R.range(-6, 6), s * (HALF + r + R.range(4, 11)), R.range(-4.5, 1.6)),
          isl = isletGeometry(r, i * 2 + s + 9),
          M = M4(p.x, p.y, p.z);
        B.geo(isl.buildTop(this.terrainMat).geometry, M, this.terrainMat, { collide: false });
        B.geo(isl.buildUnder(this.rockMat).geometry, M, this.rockMat, { collide: false, shadow: false });
        const kind = R.pick(['blossom', 'blossom', 'birch', 'pine']);
        trees[kind].push({ pos: p.clone().setY(p.y - 0.15), scale: R.range(0.75, 1.15), yaw: R() * 6 });
        for (let k = 0; k < 5; k++) {
          const a = R() * 6.28,
            q = r * R.range(0.3, 0.8);
          plants.push({
            pos: V(p.x + Math.cos(a) * q, p.y - 0.06, p.z + Math.sin(a) * q),
            scale: R.range(0.8, 1.4),
            yaw: a,
          });
        }
      }
    const grown = Object.entries(trees)
      .filter(([, l]) => l.length)
      .map(([k, l]) => createTrees(k, l));
    grown.push(createPlants('bush', plants));
    this.root.add(...grown);
    this.onUpdate(dt => {
      for (const g of grown) g.update?.(dt);
    });
  }
  #sky() {
    const c = spot(LENGTH / 2, 0, 0),
      murk = createMurk({ level: MURK, radius: 900 }),
      far = createDistantIslands({ seed: 23, count: 16, radius: 320, level: -14 }),
      cl = createClouds({ seed: 9, count: 34, radius: 280, inner: 70, center: [c.x, c.z], y: [-34, 30] });
    far.position.set(c.x, 0, c.z);
    for (const o of [murk, far, cl]) {
      this.root.add(o);
      if (o.update) this.onUpdate(dt => o.update(dt));
    }
    G.gfx.setMurkLevel?.(MURK);
    this.root.add(glows(this.lamps.map(pos => ({ pos, color: 0xffb04d, size: 2.6 }))));
  }

  // ---------------------------------------------------------------- what stands on it
  #things() {
    CRUMBLES.forEach(d => K.crumble(this, { pos: spot(d), size: [3.6, 0.7, 2.6], hold: 0.7 }));
    K.platform(this, {
      size: [3.4, 0.8, 3],
      path: [spot(MOVER.d, -MOVER.travel), spot(MOVER.d, MOVER.travel)],
      period: MOVER.period,
    });
    for (const s of SPIKES)
      K.spikes(this, {
        pos: spot(s.d, s.off, 0.02),
        yaw: heading(s.d),
        period: s.period,
        phase: s.phase,
        size: s.off ? 2.8 : 4,
      });
    for (const g of GLINTS) {
      const n = g.n;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        K.glint(this, { pos: spot(g.a + (g.b - g.a) * t, g.off, 0.9 + Math.sin(t * PI) * (g.arc ?? 0)) });
      }
    }
    this.#crates();
    this.#checkpoints();
    K.sign(this, {
      pos: spot(9, 2.7),
      yaw: heading(9) + PI,
      text: 'THE TOLLING ROAD. New bells this way, one at a time.\nIf you hear one behind you, you are doing it wrong.',
    });
    this.entities.add({
      id: 'road_exit',
      kind: 'exit',
      pos: spot(2, 0, 0.5),
      radius: 1.4,
      prompt: 'Back to the meadow',
      interact: () => this.leave(),
    });
  }
  #crates() {
    for (const c of this.crates ?? []) if (!c.removed) this.entities.remove(c);
    this.crates = CRATES.map(({ d, off }) => {
      const e = K.breakable(this, { pos: spot(d, off), kind: 'crate', drop: { glints: 1 } }),
        hit = e.onHit;
      e.roadD = d;
      e.onHit = o => {
        if (e.broken) return false;
        if (o?.kind !== 'bell') this.run.crates++;
        return hit(o);
      };
      return e;
    });
  }
  #checkpoints() {
    this.posts = CHECKPOINTS.slice(1).map(d => {
      const root = new THREE.Group(),
        lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), glow(0x5fe3e0, 0.4).clone()),
        post = new THREE.Mesh(
          merge([
            stoneBlock(0.5, 2.2, 0.5, 0, 1.1, 0, 0, 0x6a6480, 0xdcc8b4, d, 0.08),
            stoneBlock(0.8, 0.25, 0.8, 0, 2.3, 0, 0, C.brass, C.brassHi, d, 0.06),
          ]),
          paint(),
        );
      post.castShadow = true;
      lamp.position.y = 2.85;
      root.add(post, lamp);
      root.position.copy(spot(d, HALF - 0.1));
      this.root.add(root);
      return { d, lamp };
    });
  }
  #light(n) {
    this.posts.forEach((p, i) => {
      p.lamp.material.emissiveIntensity = i < n ? 2.6 : 0.4;
    });
  }

  // ---------------------------------------------------------------- the run
  #rail() {
    const d = this.place.d,
      chase = this.facing,
      h = heading(d + (chase ? 2 : 4));
    return chase
      ? { yaw: h, pitch: 0.5, dist: 13.4, lead: 5, along: h }
      : { yaw: h + PI, pitch: 0.42, dist: 10.4, lead: 1, along: h };
  }
  /** Turns the view. The stick keeps its old meaning until the player lets go, so nobody runs back into the bell. */
  #turn(chase, cut) {
    if (this.facing === chase) return;
    this.facing = chase;
    if (!cut) G.player.rig.keepStick();
  }

  update(dt) {
    super.update(dt);
    const P = G.player;
    if (P.zone !== this) return;
    P.party.heat = 1.6; // nobody follows Bram here
    if (P.body.ground && P.prevVy < -5) {
      const c = this.crates.find(
        e => !e.broken && Math.abs(e.pos.x - P.position.x) < 1 && Math.abs(e.pos.z - P.position.z) < 1,
      );
      if (c) {
        c.onHit({ kind: 'stomp' });
        P.bounce(11.5);
      }
    }
    if (P.dashing || P.state === 'roll')
      for (const e of this.crates)
        if (
          !e.broken &&
          Math.hypot(e.pos.x - P.position.x, e.pos.z - P.position.z) < 1.35 &&
          Math.abs(e.pos.y - P.position.y) < 1
        )
          e.onHit({ kind: 'dash' });
  }
  #tick(dt) {
    const P = G.player;
    if (P.zone !== this) return;
    const p = P.position,
      w = locate(p.x, p.z, this.cold ? -1 : this.place.d);
    this.cold = false;
    if (Math.abs(w.off) > HALF - 0.4) {
      const q = at(w.d, Math.sign(w.off) * (HALF - 0.4));
      p.x = q.x;
      p.z = q.z;
    } // the kerb
    this.place = { d: w.d, off: w.off, height: p.y - at(w.d).y };
    this.hud.update(this.run);
    if (G.mode !== 'field' || P.recovering || this.#busy) return;
    for (const n of this.run.update(dt, w.d)) this.#on(n);
    if (this.run.awake && this.bell.update(dt, this.place, GAPS.at(-1).a + 0.5) && this.run.state === 'running')
      this.#caught();
  }
  #on(n) {
    if (n === 'start') {
      G.ui.toast('Go!', { icon: 'run', sub: 'Dash or roll through crates' });
      snd('tick');
    }
    if (n === 'checkpoint') {
      this.#light(this.run.checkpoint);
      snd('bell_save', G.player.position);
      fx('sparkle', spot(this.run.checkpoint ? CHECKPOINTS[this.run.checkpoint] : 0, HALF, 2.6), {
        color: 0x8ff2ff,
        count: 14,
      });
    }
    if (n === 'wake') this.#wake();
    if (n === 'finish') this.#finish();
  }
  /** The bell breaks loose: a short look back, then the view swings round to the front */
  async #wake() {
    this.#light(this.run.checkpoint);
    this.#busy = true;
    const P = G.player;
    await G.flow.cutscene(async () => {
      const b = this.bell.root.position;
      snd('groan', b);
      shake(0.35, 0.9);
      P.shot({ pos: spot(BELL_REST + 11, 1.6, 2.2), look: b.clone(), fov: 50, dur: 0.45 });
      await wait(0.7);
      snd('bell_crack', b);
      fx('dust', b.clone().setY(b.y - 2.6), { count: 20, scale: 2.4 });
      this.bell.start(0);
      await wait(0.75);
    });
    this.#turn(true);
    this.#busy = false;
    P.position.y += 0.001;
    G.ui.toast('It is behind you. Run!', { icon: 'bell', sub: 'Run towards the camera' });
  }
  /** The bell puts on speed: heard, felt, and said in words */
  #surge() {
    const p = this.bell.root.position;
    snd('groan', p);
    snd('bell_toll', p, { pitch: 1.25 });
    shake(0.3, 0.6);
    fx('dust', p.clone().setY(p.y - 2.6), { count: 16, scale: 2.2 });
    this.hud.warn('It is gaining. Dash!');
  }
  #caught() {
    const P = G.player;
    snd('hurt', P.position);
    shake(0.7, 0.4);
    G.gfx.hitStop(0.08);
    fx('hurt', P.position.clone().setY(P.position.y + 1), { scale: 1.6 });
    P.squash(1.6);
    P.recover();
  }
  /** Called by the player when Bram is lost to a fall or the bell. Returns where he comes back. */
  respawn() {
    const { at: d, bell } = this.run.fall();
    this.#turn(this.run.awake, true);
    this.cold = true;
    this.place = { d, off: 0, height: 0 };
    if (bell !== null) this.bell.rest(bell, 1.1);
    else this.bell.rest();
    return { pos: spot(d, 0, 0.1), yaw: heading(d) };
  }
  restart() {
    this.run.reset();
    this.#turn(false, true);
    this.#light(0);
    this.#crates();
    this.bell.rest();
    this.cold = true;
    this.place = { d: 6, off: 0, height: 0 };
    G.player.teleport(spot(6, 0, 0.1), heading(6));
  }
  async #finish() {
    this.#busy = true;
    const P = G.player;
    P.setControl(false);
    snd('puzzle_solved');
    fx('levelup', P.position);
    P.celebrate(1.2);
    const r = this.run.result(),
      k = record(G.state.runs.road, r);
    G.state.runs.road = k.best;
    await wait(1.5);
    if (k.firsts.includes('finish')) await give([{ glints: 80 }, { chime: 'haste' }], P.position, this);
    if (k.firsts.includes('crates')) await give([{ glints: 150 }], P.position, this);
    if (k.firsts.includes('gold')) await give([{ gear: 'swift_bell' }], P.position, this);
    save(true);
    const pick = await runCard(r, k);
    P.setControl(true);
    if (pick === 'leave') {
      await this.leave();
      return;
    }
    await G.gfx.cover('iris', 0.3);
    this.restart();
    await wait(0.05);
    await G.gfx.uncover('iris', 0.35);
    this.#busy = false;
  }
  leave() {
    return G.flow.goto('overworld', 'road_gate');
  }
  dispose() {
    this.hud?.dispose();
    super.dispose();
  }
}
