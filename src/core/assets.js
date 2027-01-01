// Loads the packed CC0 art. prop(id) clones one prop; instances(id, matrices) makes an InstancedMesh group; actor(id) builds an animated character.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { stylize } from '../gfx/materials.js';
const BASE = new URL('../../assets/', import.meta.url).href; // the packer points this at the version's own copy
export class Assets {
  constructor() {
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.kits = {};
    this.props = new Map();
    this.chars = {};
    this.clips = { hero: {}, skel: {} };
    this.manifest = null;
  }
  // models ship as base64 JSON: hosts serve .glb as a download that some visitors never receive
  async #glb(p) {
    const r = await fetch(BASE + p.replace('.glb', '.json'));
    if (!r.ok) throw new Error(`${p}: ${r.status}`);
    const s = atob((await r.json()).glb),
      b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return this.loader.parseAsync(b.buffer, BASE);
  }
  async loadAll(onProgress = (/** @type {number} */ _) => {}) {
    this.manifest = await (await fetch(BASE + 'manifest.json')).json();
    const jobs = [];
    let done = 0;
    const add = f => jobs.push(f().then(() => onProgress(++done / jobs.length)));
    for (const k of this.manifest.kits)
      add(async () => {
        const g = await this.#glb(`kits/${k}.glb`);
        this.kits[k] = g;
        g.scene.updateMatrixWorld(true);
        g.scene.traverse(o => {
          if (o.isMesh) {
            o.castShadow = o.receiveShadow = true;
            if (o.material.map) o.material.map.anisotropy = 4;
            stylize(o.material, { kind: 'prop', kit: k });
          }
        });
        for (const n of g.scene.children) this.props.set(n.name, n);
      });
    for (const c of Object.keys(this.manifest.chars))
      add(async () => {
        const g = await this.#glb(`chars/${c}.glb`);
        g.scene.traverse(o => {
          if (o.isMesh) {
            o.castShadow = o.receiveShadow = true;
            o.frustumCulled = false;
            stylize(o.material, { kind: 'char', id: c });
          }
        });
        this.chars[c] = g;
      });
    for (const rig of ['hero', 'skel'])
      if (this.manifest[`anims_${rig}`])
        add(async () => {
          for (const a of (await this.#glb(`chars/anims_${rig}.glb`)).animations) this.clips[rig][a.name] = a;
        });
    await Promise.all(jobs);
  }
  /** Clone of a prop, feet/base at origin. Prefixes: d_ dungeon, m_ medieval (tiny: scale ~x6-8), h_ halloween, w_ / ws_ weapons. */
  prop(id, { scale = 1, pos, yaw = 0, shadow = true } = /** @type {any} */ ({})) {
    const s = this.props.get(id);
    if (!s) {
      console.warn('no prop', id);
      return new THREE.Group();
    }
    const o = new THREE.Group();
    const c = s.clone(true);
    o.add(c);
    o.name = id;
    o.scale.setScalar(scale);
    if (pos) o.position.copy(pos);
    o.rotation.y = yaw;
    if (!shadow)
      o.traverse(m => {
        m.castShadow = false;
      });
    return o;
  }
  size(id) {
    return this.manifest.props[id]?.size;
  }
  /** One draw call per submesh for many copies. matrices: THREE.Matrix4[]. Returns a Group of InstancedMesh. */
  instances(id, matrices, { shadow = true, material } = /** @type {any} */ ({})) {
    const s = this.props.get(id),
      g = new THREE.Group();
    g.name = 'inst_' + id;
    if (!s || !matrices.length) return g;
    const root = new THREE.Matrix4().copy(s.matrixWorld).invert(),
      m = new THREE.Matrix4();
    s.traverse(o => {
      if (!o.isMesh) return;
      const local = new THREE.Matrix4().multiplyMatrices(root, o.matrixWorld);
      const im = new THREE.InstancedMesh(o.geometry, material ?? o.material, matrices.length);
      matrices.forEach((x, i) => im.setMatrixAt(i, m.multiplyMatrices(x, local)));
      im.castShadow = shadow;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      g.add(im);
    });
    return g;
  }
}
