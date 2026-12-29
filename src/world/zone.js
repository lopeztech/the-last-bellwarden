// Base class for explorable zones. Subclass build(). OWNER: core.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { Physics } from '../core/physics.js';
import { Entities } from './entities.js';
export class Zone {
  id = 'zone'; preset = 'meadow'; music = 'field'; title = ''; killY = -30;
  constructor() { this.scene = new THREE.Scene(); this.root = new THREE.Group(); this.scene.add(this.root); this.physics = new Physics(); this.entities = new Entities(this); this.spawns = {}; this.updaters = []; }
  /** Subclass: fill this.root, call this.physics.addStatic(...) for solid things, set this.spawns = {name:{pos,yaw}}, place entities */
  async build() { }
  async init() { await this.build(); this.physics.build(); }
  onUpdate(f) { this.updaters.push(f); }
  update(dt) { for (const f of this.updaters) f(dt); this.entities.updatePlatforms?.(dt); this.physics.sync(); this.entities.update(dt); }
  /** called when the player falls below killY etc. */
  dispose() { for (const e of [...this.entities.list]) e.dispose?.(); this.scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); G.gfx.releaseScene?.(this.scene); }
}
