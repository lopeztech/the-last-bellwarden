// OWNER: dungeon team. The Undercroft: a drowned bell-foundry turned crypt. Rooms live in world/dungeon/*.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from '../core/ctx.js';
import { Zone } from './zone.js';
import { setQuest } from '../data/state.js';
import { stylize } from '../gfx/materials.js';
import { LightVolume, LightPool, Flames, Glows, createShafts, createMotes, createMist } from './dungeon/lightvol.js';
import { crystalMaterial, crystalGeometry, WARM, CYAN } from './dungeon/builder.js';
import { gearGeometry, Mesher, PAL, mulc, mixc } from './dungeon/geo.js';
import { linkGeo } from './dungeon/mech.js';
import { buildDescent, buildHall } from './dungeon/hall.js';
import { buildWest } from './dungeon/west.js';
import { buildEast } from './dungeon/east.js';
import { buildNorth } from './dungeon/north.js';
import { progress } from './dungeon/progress.js';
export class Undercroft extends Zone {
  id = 'undercroft';
  preset = 'dungeon';
  music = 'dungeon';
  title = 'The Undercroft';
  arena = 'undercroft';
  killY = -13;
  time = 0;
  async build() {
    this.vol = new LightVolume(new THREE.Vector3(-74, -12, -116), new THREE.Vector3(82, 36, 68));
    this.rooms = new Map();
    this.links = [];
    this.shafts = [];
    this.gems = new Map();
    this.gears = [];
    this.mists = [];
    const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, ...o });
    const L = (m, o) => this.vol.lit(m, o);
    this.stone = this.stoneDyn = L(std(), { key: 's', style: { kind: 'prop', brush: 0.42, rim: 0.2 } });
    this.metal = this.metalDyn = L(std({ roughness: 0.46, metalness: 0.34 }), {
      key: 'm',
      style: { kind: 'prop', brush: 0.5, rim: 0.9, keepRoughness: true },
    });
    this.pool = new LightPool(this);
    this.flames = new Flames();
    this.glows = new Glows();
    buildDescent(this);
    buildHall(this);
    buildWest(this);
    buildEast(this);
    buildNorth(this);
    progress(this);
    for (const r of this.rooms.values()) r.finish();
    this.#instanced();
    if (this.shafts.length) this.root.add(createShafts(this.shafts));
    this.root.add(this.flames.build(), this.glows.build(), createMotes(this.vol));
    this.vol.bake();
    this.#relight();
    this.#housing();
    this.killY = -13;
    this.lit = { t: 0 };
    this.onUpdate(dt => {
      this.time += dt;
      this.#cull(dt);
      for (const g of this.gears) g.o.rotateZ(g.w * dt);
    });
    if (G.state.quest === 'undercroft') setQuest('warden');
    this.cullNow = true;
  }
  /** queue a glowing crystal */
  crystal(color, m, room) {
    const k = color.join();
    if (!this.gems.has(k)) this.gems.set(k, { color, m: [] });
    this.gems.get(k).m.push(m);
    void room;
  }
  mist(room, o) {
    const m = createMist(o);
    room.group.add(m);
    this.mists.push(m);
    return m;
  }
  gear(room, x, y, z, r, teeth, t, yaw, w, { spokes = 5, col = PAL.bronzeDk } = {}) {
    const M = new Mesher();
    M.geo(gearGeometry(r, teeth, t, { spokes }), new THREE.Matrix4(), (a, b, c, nx, ny, nz) =>
      mulc(
        mixc(col, PAL.bronze, Math.abs(nz) > 0.5 ? 0.35 + 0.3 * Math.sin(a * 2 + b * 3) : 0.1),
        nz < -0.5 ? 0.5 : 1.1,
      ),
    );
    M.geo(
      new THREE.CylinderGeometry(r * 0.15, r * 0.18, t * 2, 10).rotateX(Math.PI / 2),
      new THREE.Matrix4(),
      PAL.iron,
    );
    const o = M.build(this.metalDyn, { cast: true }),
      g = new THREE.Group();
    o.rotation.z = r;
    g.add(o);
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    room.group.add(g);
    this.gears.push({ o, w });
    return g;
  }
  #instanced() {
    const cg = [1, 2, 3].map(s => {
      const g = crystalGeometry(s, { size: 1 });
      g.computeBoundingBox();
      const h = g.boundingBox.max.y - g.boundingBox.min.y;
      g.translate(0, -g.boundingBox.min.y - h * 0.08, 0);
      g.scale(1, (1.25 / h) * 1.5, 1);
      return g;
    });
    for (const { color, m } of this.gems.values()) {
      const mat = crystalMaterial(color);
      cg.forEach((g, i) => {
        const mine = m.filter((_, k) => k % 3 === i);
        if (!mine.length) return;
        const im = new THREE.InstancedMesh(g, mat, mine.length);
        mine.forEach((x, k) => im.setMatrixAt(k, x));
        im.computeBoundingSphere();
        im.userData.noCollide = true;
        this.root.add(im);
      });
    }
    const by = new Map();
    for (const l of this.links) {
      if (!by.has(l.room)) by.set(l.room, []);
      by.get(l.room).push(l.m);
    }
    const iron = this.vol.lit(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.5, metalness: 0.4 }), {
      key: 'i',
      style: { kind: 'prop', keepRoughness: true, rim: 0.7 },
    });
    for (const [id, m] of by) {
      const im = new THREE.InstancedMesh(linkGeo, iron, m.length);
      m.forEach((x, k) => im.setMatrixAt(k, x));
      im.computeBoundingSphere();
      this.rooms.get(id).group.add(im);
    }
  }
  /** hang every entity that stands in a room under that room, so it is only drawn (and shadowed) with it */
  #housing() {
    for (const e of this.entities.list) {
      if (!e.root || e.root.parent !== this.root) continue;
      const r = this.#find(e.pos);
      if (r) r.group.add(e.root);
    }
  }
  #find(p) {
    let best = null,
      bd = 1e9;
    for (const r of this.rooms.values())
      for (const b of r.boxes) {
        const d = LightVolume.dist(b, p.x, p.y + 1, p.z);
        if (d < bd - 1e-3) {
          bd = d;
          best = r;
        }
      }
    return best;
  }
  /** kit materials used by props that other systems placed get the baked light too; animated materials are left alone */
  #relight() {
    const kit = new Set();
    for (const k of Object.values(G.assets.kits)) k.scene.traverse(o => o.isMesh && kit.add(o.material));
    this.root.traverse(o => {
      if (o.isMesh && !o.isSkinnedMesh && kit.has(o.material)) o.material = this.vol.lit(o.material);
    });
  }
  /** draw only the room we are in and those it opens onto */
  #cull(dt) {
    const p = G.player.position;
    if ((this.lit.t -= dt) > 0 && !this.cullNow) return;
    this.lit.t = 0.2;
    this.cullNow = false;
    const best = this.#find(p);
    if (!best) return;
    for (const r of this.rooms.values()) r.group.visible = r === best;
    for (const s of best.see) {
      const [id, when] = Array.isArray(s) ? s : [s];
      if (!when || when(p)) this.rooms.get(id).group.visible = true;
    }
    if (best === this.here) return;
    const was = this.here;
    this.here = best;
    G.bus.emit('room', { id: best.id, from: was?.id });
  }
  roomAt() {
    return this.here?.id;
  }
  dispose() {
    for (const f of this.offs ?? []) f();
    super.dispose();
    this.vol.dispose();
    void mergeGeometries;
    void stylize;
    void WARM;
    void CYAN;
  }
}
