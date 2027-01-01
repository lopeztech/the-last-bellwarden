// OWNER: overworld team. The archipelago: Hearthmere, the meadow and the Skystair in one seamless zone.
import { atHour } from './hours.js';
import * as THREE from 'three';
import { G, rng } from '../core/ctx.js';
import { flag } from '../data/state.js';
import { Zone } from './zone.js';
import { beat } from '../data/story.js';
import { createTerrainMaterial, createRockMaterial, crystalGeometry } from '../gfx/terrain.js';
import { createGrass, createTrees, createPlants } from '../gfx/foliage.js';
import { Batch, glow, paint, noise2, M4, merge, tint } from './overworld/util.js';
import { villageIsland, buildVillage } from './overworld/village.js';
import { meadowIsland, buildMeadow, buildBridge } from './overworld/meadow.js';
import { buildSkystair, PILLAR } from './overworld/skystair.js';
import { buildSecrets } from './overworld/secrets.js';
import { plantAll } from './overworld/flora.js';
import * as A from './overworld/ambient.js';
import { Guide } from './guide.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const MURK = -26;
const FAR = {
  breakable: 44,
  sign: 44,
  savePoint: 58,
  chest: 52,
  npc: 52,
  spring: 60,
  feather: 60,
  torch: 60,
  enemy: 72,
  blockHit: 48,
};
const KEEP = new Set(['platform', 'crumble', 'trigger', 'door', 'shard', 'updraft']);
const AREAS = {
  village: { preset: 'village', music: 'village', title: 'Hearthmere', sub: 'The village that kept the bell' },
  meadow: { preset: 'meadow', music: 'field', title: 'Larkfall Meadow', sub: 'Still falling, very gently' },
  skystair: {
    preset: 'skystair',
    music: 'skystair',
    title: 'The Skystair',
    sub: 'Built by giants, broken by nobody knows',
  },
  isle: { preset: 'meadow', music: 'field', title: 'The Forgotten Isle', sub: 'Nobody has swept here in years' },
};

export class Overworld extends Zone {
  id = 'overworld';
  preset = 'village';
  music = 'village';
  title = 'Hearthmere';
  arena = 'meadow';
  killY = MURK - 1;
  #flags = [];
  #off = null;
  area = null;
  onFlag(f) {
    this.#flags.push(f);
  }
  addWater(m) {
    this.root.add(m);
    return m;
  }
  async build() {
    const t0 = performance.now(),
      lap = [];
    const mark = n => {
      lap.push(n + ' ' + Math.round(performance.now() - t0));
    };
    const breathe = () => new Promise(r => setTimeout(r));
    Object.assign(this, {
      keepOut: [],
      lanterns: [],
      fires: [],
      islets: [],
      crystals: [],
      decor: { trees: [], plants: [] },
    });
    this.lateUpdate = this.onUpdate;
    this.#off = G.bus.on('flag', ({ k }) => {
      for (const f of this.#flags) f(k);
    });
    const terrain = (this.terrainMat = createTerrainMaterial()),
      rock = (this.rockMat = createRockMaterial());
    const B = (this.batch = new Batch(this));
    this.emit = () => {};
    this.vine = (x, y, z, yaw, s = 1) => this.decor.plants.push({ kind: 'vine', pos: V(x, y, z), yaw, scale: s });
    this.crystal = (x, y, z, s, color = 0x5fe3e0) => {
      const R = rng(Math.round(x * 31 + z * 7));
      for (let i = 0; i < 4; i++) {
        const k = i ? R.range(0.35, 0.7) : 1,
          a = i * 2.1 + R(),
          m = new THREE.Matrix4().compose(
            V(x + (i ? Math.cos(a) * s * 0.5 : 0), y, z + (i ? Math.sin(a) * s * 0.5 : 0)),
            new THREE.Quaternion().setFromEuler(
              new THREE.Euler(i ? Math.sin(a) * 0.5 : 0.1, a, i ? -Math.cos(a) * 0.5 : 0.06),
            ),
            V(s * k, s * k * 1.25, s * k),
          );
        B.geo((this._cg ??= crystalGeometry(3, { size: 1 })), m, glow(color, 1.1), { collide: false });
      }
      this.crystals.push({ pos: V(x, y + s * 0.9, z), color, size: s * 3.4 });
    };
    const vil = (this.village = villageIsland()),
      mea = (this.meadow = meadowIsland());
    mark('height');
    for (const isl of [vil, mea]) {
      const top = isl.buildTop(terrain),
        under = isl.buildUnder(rock);
      under.castShadow = false;
      this.root.add(top, under);
      this.physics.addStatic(top);
      this.#lipCollision(isl);
      this.#hang(isl, B);
    }
    mark('islands');
    await breathe();
    buildVillage(this, vil, B);
    mark('village');
    buildBridge(this, B);
    buildMeadow(this, mea, B);
    mark('meadow');
    await breathe();
    buildSkystair(this, B);
    buildSecrets(this, B);
    mark('skystair');
    await breathe();
    this.villageEntities();
    this.meadowEntities();
    this.skyEntities();
    this.secretEntities?.();
    const bridge = [38, 41, 44, 47, 50, 53, 56].map(x => [x, 6, this.bridgeY(x)]),
      guide = new Guide(this, [...vil.ways, bridge, ...mea.ways]);
    this.guide = guide;
    this.onUpdate(dt => guide.update(dt));
    mark('entities');
    await breathe();
    this.trees = plantAll(this, { createGrass, createTrees, createPlants });
    mark('flora');
    B.finish(this.root);
    mark('batch ' + Math.round(B.tris / 1000) + 'k tris');
    await breathe();
    this.#ambient();
    await this.#sky();
    mark('sky');
    if (G.params.has('dev')) this.lap = lap;
  }
  /** entities far from Bram leave the scene graph (they keep updating); platforms stay, they are the skyline */
  #cull(p) {
    this._cl ??= new Map();
    for (const e of this.entities.list) {
      const r = e.root;
      if (!r || KEEP.has(e.kind) || e.noCull) continue;
      const d = e.pos.distanceToSquared(p),
        out = this._cl.get(e),
        far = FAR[e.kind] ?? 60;
      if (!out && d > far * far && r.parent) {
        this._cl.set(e, r.parent);
        r.parent.remove(r);
      } else if (out && d < (far - 6) ** 2) {
        this._cl.delete(e);
        if (!e.removed) out.add(r);
      }
    }
    for (const e of this._cl.keys()) if (e.removed) this._cl.delete(e);
  }
  /** a soft collision skirt so the rim feels like a ledge, not a paper edge */
  #lipCollision(isl) {
    const S = isl.segs,
      pos = [],
      idx = [];
    for (let k = 0; k < 4; k++)
      for (let j = 0; j < S; j++) {
        const i = (k * S + j) * 3;
        pos.push(isl.under[i], isl.under[i + 1], isl.under[i + 2]);
      }
    for (let k = 0; k < 3; k++)
      for (let j = 0; j < S; j++) {
        const a = k * S + j,
          b = k * S + ((j + 1) % S);
        idx.push(a, b, b + S, a, b + S, a + S);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.physics.addStatic(new THREE.Mesh(g));
  }
  /** crystals and rock teeth under an island */
  #hang(isl, B) {
    const R = rng(isl.seed * 97);
    for (let i = 0; i < isl.spikes; i++) {
      const p = isl.underPoint(R(), R.range(0.25, 0.62)),
        s = R.range(1.6, 4.2);
      const g = new THREE.ConeGeometry(1, 3.6, 7, 3);
      const q = g.attributes.position;
      for (let j = 0; j < q.count; j++) {
        const n = noise2(q.getX(j) * 2 + i, q.getY(j) * 2 + q.getZ(j) * 2, i);
        q.setX(j, q.getX(j) * (1 + n * 0.35));
        q.setZ(j, q.getZ(j) * (1 + n * 0.35));
      }
      g.rotateX(Math.PI);
      g.translate(0, -1.1, 0);
      g.deleteAttribute('uv');
      const gg = g.toNonIndexed();
      gg.computeVertexNormals();
      B.geo(
        gg,
        M4(
          p.x + (isl.cx - p.x) * 0.06,
          p.y + 0.4,
          p.z + (isl.cz - p.z) * 0.06,
          R() * 6,
          V(s, s * R.range(0.8, 1.7), s),
        ),
        this.rockMat,
        { collide: false },
      );
      if (i % 3 === 0) {
        const c = isl.underPoint(R(), R.range(0.2, 0.5));
        this.crystal(c.x, c.y - 0.6, c.z, R.range(1.2, 2.2), i % 2 ? 0x5fe3e0 : 0xb07bff);
      }
    }
    // roots trailing from the rim
    const gs = [];
    for (let i = 0; i < 46; i++) {
      const r = isl.rim[Math.floor(R() * isl.rim.length)],
        out = V(r[0] - isl.cx, 0, r[2] - isl.cz).normalize(),
        L = R.range(2, 6.5),
        a = V(r[0], r[1] + 0.5, r[2]).addScaledVector(out, -0.2),
        side = V(-out.z, 0, out.x);
      const c = new THREE.CatmullRomCurve3([
        a,
        a
          .clone()
          .addScaledVector(out, 0.35)
          .add(V(0, -L * 0.3, 0))
          .addScaledVector(side, R.range(-0.5, 0.5)),
        a
          .clone()
          .addScaledVector(out, -0.2)
          .add(V(0, -L * 0.65, 0))
          .addScaledVector(side, R.range(-0.7, 0.7)),
        a
          .clone()
          .addScaledVector(out, -0.7)
          .add(V(0, -L, 0))
          .addScaledVector(side, R.range(-1, 1)),
      ]);
      const g = new THREE.TubeGeometry(c, 7, R.range(0.07, 0.17), 4);
      const p = g.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const t = Math.floor(j / 5) / 7,
          m = c.getPoint(Math.min(1, t)),
          k = 1 - t * 0.85;
        p.setXYZ(j, m.x + (p.getX(j) - m.x) * k, m.y + (p.getY(j) - m.y) * k, m.z + (p.getZ(j) - m.z) * k);
      }
      gs.push(tint(g, 0x4c3324, i % 3 ? 0x7d5a3a : 0x5c8a38, { flat: false }));
    }
    B.geo(merge(gs), M4(0, 0, 0), paint(), { collide: false });
  }
  #ambient() {
    const add = o => {
      this.root.add(o);
      return o;
    };
    const y = (x, z) => (x < 48 ? this.village : this.meadow).y(x, z) ?? 0,
      P = (x, z) => V(x, y(x, z), z);
    add(
      A.butterflies(
        [
          P(-3, 27),
          P(22, 20),
          P(-27, 12),
          P(4, -26),
          P(74, -2),
          P(90, 12),
          P(104, 24),
          P(136, -8),
          P(142, -14),
          P(126, 4),
          P(114, 30),
          P(84, -16),
        ],
        5,
      ),
    );
    add(
      A.birds([
        { x: 0, y: 40, z: -7, r: 13, n: 9 },
        { x: PILLAR.x, y: 50, z: PILLAR.z, r: 30, n: 9, v: -0.16, s: 1.3 },
        { x: 95, y: 26, z: 25, r: 22, n: 6 },
        { x: 50, y: 14, z: -24, r: 16, n: 5, v: -0.2 },
      ]),
    );
    const gv = P(138, -12);
    add(
      A.petals([
        { x: gv.x - 2, y: gv.y - 0.4, z: gv.z - 3, r: 17, h: 8, n: 230 },
        { x: 0, y: 6, z: -4, r: 16, h: 9, n: 60 },
        { x: 3, y: 1.6, z: 27, r: 12, h: 6, n: 40 },
      ]),
    );
    add(A.smoke(this.chimneys));
    add(A.motes());
    add(
      A.glows([
        ...this.lanterns.map(p => ({ pos: p, color: 0xffa63d, size: 2.1 })),
        ...this.crystals,
        ...this.fires.map(p => ({ pos: p.clone().add(V(0, 0.6, 0)), color: 0xff8a2e, size: 5 })),
      ]),
    );
    for (const f of this.fires) add(A.fire(f, 1.5));
  }
  async #sky() {
    try {
      const S = await import('../gfx/sky.js');
      const murk = S.createMurk({ level: MURK, radius: 900 }),
        far = S.createDistantIslands({ seed: 11, count: 16, radius: 300, level: -4 }),
        cl = S.createClouds({ seed: 5, count: 30, radius: 260, inner: 130, center: [80, 0], y: [-20, 46] });
      far.position.set(70, 0, 0);
      for (const o of [murk, far, cl]) {
        this.root.add(o);
        if (o.update) this.onUpdate(dt => o.update(dt));
      }
      G.gfx.setMurkLevel?.(MURK);
    } catch (e) {
      console.warn('sky dressing not ready', e.message);
    }
  }
  areaAt(p) {
    if (p.x < 44 && p.z < 46) return 'village';
    if (p.z > 58 && p.x < 72) return 'isle';
    const d = Math.hypot(p.x - PILLAR.x, p.z - PILLAR.z);
    if ((d < 27.5 && (p.z < -34 || p.y > 12)) || (p.y > 16 && d < 40)) return 'skystair';
    return 'meadow';
  }
  async runMarshal() {
    await beat('marshal');
  }
  #enter(a, first) {
    if (this.area === a) return;
    this.area = a;
    const s = AREAS[a];
    this.preset = atHour(s.preset);
    this.music = s.music;
    this.title = s.title;
    G.gfx.setPreset(this.preset, first ? 0 : 2.5);
    G.audio.music(s.music);
    if (!first) G.ui.zoneCard(s.title, s.sub);
  }
  /** The light turns slowly when the hour changes */
  #passTime() {
    const now = atHour(AREAS[this.area].preset, this.holdHour ?? undefined);
    if (now === this.preset) return;
    this.preset = now;
    G.gfx.setPreset(now, this.dawn ?? 12);
  }
  async init() {
    await super.init();
    this.lateBuild?.();
  }
  update(dt) {
    super.update(dt);
    const p = G.player?.position;
    if (!p || G.player.zone !== this) return;
    if (this.area) this.#passTime();
    const pl = G.player;
    if (!this.area) {
      this.#enter(this.areaAt(p), true);
      const sp = this.spawns[G.state.spawn];
      if (sp?.pitch !== undefined && pl.camPitch !== undefined && pl.position.distanceTo(sp.pos) < 3)
        pl.camPitch = sp.pitch;
    } else if (G.mode === 'field' || G.mode === 'cutscene') {
      const a = this.areaAt(p);
      if (a !== this.area) {
        this._hold = (this._hold ?? 0) + dt;
        if (this._hold > 0.35) {
          this._hold = 0;
          this.#enter(a);
        }
      } else this._hold = 0;
    }
    if (G.time.frame - (this._cf ?? -99) > 11) {
      this._cf = G.time.frame;
      if ((this._warm = (this._warm ?? 0) + 1) > 3) this.#cull(p);
    }
    // on the climb a fall is caught quickly instead of watching Bram drop for four seconds
    const b = pl.body;
    if (b?.grounded) {
      this._gy = p.y;
      this._ga = this.area;
    }
    this.killY =
      this._ga === 'skystair' && this._gy > 14 && !flag('marshal_defeated') && this.zip
        ? Math.max(MURK - 1, this._gy - 20)
        : MURK - 1;
  }
  dispose() {
    this.#off?.();
    super.dispose();
  }
}
