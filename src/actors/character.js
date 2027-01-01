// Animated character built from a rigged GLB. Same interface is implemented by actors/creatures.js.
import * as THREE from 'three';
import { clone as skelClone } from 'three/addons/utils/SkeletonUtils.js';
import { G } from '../core/ctx.js';
import { stylize, setCharFx } from '../gfx/materials.js';
import { createCreature, CREATURES } from './creatures.js';
import { wearable } from './wear.js';
const LOADOUT = {
  // rig meshes hidden/shown per look; the rest of the props are hidden
  knight: ['Knight_', '1H_Sword', 'Badge_Shield'],
  mage: ['Mage_', '2H_Staff'],
  rogue: ['Rogue_', 'Knife', 'Knife_Offhand'],
  barbarian: ['Barbarian_'],
  villager: ['Rogue_'],
};
// Recolour one hue band of a character atlas. {from:120,width:50,to:28,sat:1,light:1} (degrees). Cached per character.
const recolored = new Map();
const RECOLOR = {
  rogue: { from: 135, width: 60, to: 24, sat: 0.95, light: 1.05 },
  villager: { from: 135, width: 60, to: 205, sat: 0.6, light: 1.05 },
};
/** Every character's atlas keeps skin in the first eighth and hair in the second, in the top quarter. Shading is kept, colour is replaced. */
function dye(a, w, h, column, color) {
  const c = new THREE.Color(color).convertLinearToSRGB(),
    at = (x, y) => (y * w + x) * 4,
    x0 = (column * w) >> 3,
    x1 = x0 + (w >> 3),
    lum = i => a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11;
  let mean = 0;
  for (let y = 0; y < h >> 2; y += 4) for (let x = x0; x < x1; x += 4) mean += lum(at(x, y));
  mean /= ((h >> 2) / 4) * ((x1 - x0) / 4);
  for (let y = 0; y < h >> 2; y++)
    for (let x = x0; x < x1; x++) {
      const i = at(x, y),
        k = 255 * Math.max(0.6, Math.min(1.25, lum(i) / mean));
      a[i] = c.r * k;
      a[i + 1] = c.g * k;
      a[i + 2] = c.b * k;
    }
}
function recolorMap(map, key, { from, width = 50, to, sat = 1, light = 1 } = {}, hair, skin) {
  if (recolored.has(key)) return recolored.get(key);
  const im = map.image,
    c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height),
    a = d.data,
    k = new THREE.Color(),
    h = {};
  for (let i = 0; i < a.length; i += 4) {
    k.setRGB(a[i] / 255, a[i + 1] / 255, a[i + 2] / 255);
    k.getHSL(h, THREE.LinearSRGBColorSpace);
    let dh = Math.abs(h.h * 360 - from);
    if (dh > 180) dh = 360 - dh;
    if (to !== undefined && h.s > 0.12 && dh < width) {
      k.setHSL(to / 360, Math.min(1, h.s * sat), Math.min(1, h.l * light), THREE.LinearSRGBColorSpace);
      a[i] = k.r * 255;
      a[i + 1] = k.g * 255;
      a[i + 2] = k.b * 255;
    }
  }
  if (skin) dye(a, c.width, c.height, 0, skin);
  if (hair) dye(a, c.width, c.height, 1, hair);
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = map.flipY;
  t.colorSpace = map.colorSpace;
  t.wrapS = map.wrapS;
  t.wrapT = map.wrapT;
  t.magFilter = map.magFilter;
  t.minFilter = map.minFilter;
  t.anisotropy = map.anisotropy;
  t.channel = map.channel;
  recolored.set(key, t);
  return t;
}
const HELD = /Sword|Shield|Knife|Crossbow|Throwable|Axe|Mug|Spellbook|Wand|Staff/;
export class Character {
  constructor(id, { scale = 1, show, tint, recolor = RECOLOR[id], hair, skin, hide, wear } = {}) {
    const src = G.assets.chars[id];
    this.id = id;
    this.isSkel = id.startsWith('skel');
    this.root = new THREE.Group();
    this.root.name = 'char_' + id;
    const m = skelClone(src.scene);
    this.model = m;
    this.root.add(m);
    m.scale.setScalar(scale);
    this.scale = scale;
    this.height = 2.2 * scale;
    this.radius = 0.5 * scale;
    this.bones = {};
    this.parts = {};
    this.materials = [];
    const mm = new Map();
    m.traverse(o => {
      if (o.isBone || /handslot|^head$|^chest$|^hips$/.test(o.name)) this.bones[o.name] = o;
      if (o.isMesh) {
        this.parts[o.name] = o;
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
        if (!mm.has(o.material)) {
          const c = o.material.clone();
          stylize(c, { kind: 'char', id, clone: true });
          if (tint && c.color) c.color.set(tint);
          if ((recolor || hair || skin) && c.map)
            c.map = recolorMap(c.map, id + JSON.stringify([recolor, hair, skin]), recolor, hair, skin);
          mm.set(o.material, c);
          this.materials.push(c);
        }
        o.material = mm.get(o.material);
      }
    });
    const vis = show ?? LOADOUT[id];
    if (vis)
      for (const [n, o] of Object.entries(this.parts))
        if (HELD.test(n) && !n.startsWith('Knight_') && !n.startsWith('Rogue_') && !n.startsWith('Mage_'))
          o.visible = vis.includes(n) || vis.includes(n.replace(/_/g, ' '));
    this.handR = this.bone('handslot.r');
    this.handL = this.bone('handslot.l');
    this.head = this.bone('head');
    this.chest = this.bone('chest');
    for (const n of hide ?? []) if (this.parts[n]) this.parts[n].visible = false;
    for (const n of wear ?? []) this.head.add(wearable(n));
    this.mixer = new THREE.AnimationMixer(m);
    this.actions = {};
    this.current = null;
    this.currentName = '';
    this.mixer.addEventListener('finished', e => {
      const f = e.action._onEnd;
      e.action._onEnd = null;
      f?.();
    });
  }
  bone(n) {
    return (
      this.bones[n] ??
      this.bones[n.replace('.', '')] ??
      this.model.getObjectByName(n) ??
      this.model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n))
    );
  }
  has(name) {
    return !!this.#clip(name);
  }
  #clip(n) {
    const c = G.assets.clips;
    return this.isSkel ? (c.skel[n] ?? c.hero[n]) : (c.hero[n] ?? c.skel[n]);
  }
  duration(name) {
    return this.#clip(name)?.duration ?? 0;
  }
  /** play('Running_A',{loop:true,fade:.15,speed:1,onEnd,restart}) ; one-shots hold their last frame. Returns the action. */
  play(name, { loop = true, fade = 0.18, speed = 1, onEnd = null, restart = !loop, at = 0 } = {}) {
    const clip = this.#clip(name);
    if (!clip) {
      console.warn('no clip', name);
      onEnd?.();
      return null;
    }
    let a = (this.actions[name] ??= this.mixer.clipAction(clip));
    if (this.current === a && !restart) {
      a.timeScale = speed;
      return a;
    }
    a.reset();
    a.time = at;
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = !loop;
    a.timeScale = speed;
    a._onEnd = onEnd;
    a.enabled = true;
    a.setEffectiveWeight(1);
    a.play();
    if (this.current && this.current !== a) {
      this.current._onEnd = null;
      this.current.crossFadeTo(a, fade, false);
    }
    this.current = a;
    this.currentName = name;
    return a;
  }
  /** Promise version for scripts: await actor.act('1H_Melee_Attack_Chop',{speed:1.3}) */
  act(name, o = {}) {
    return new Promise(r => this.play(name, { loop: false, ...o, onEnd: r }));
  }
  /** Dyes one part, as RECOLOR does a whole character, or gives it its own colour back if there is no dye */
  dress(part, dye, key) {
    const o = this.parts[part];
    if (!o) return;
    const plain = (o.userData.plain ??= o.material);
    if (o.material !== plain) {
      this.materials.splice(this.materials.indexOf(o.material), 1);
      o.material.dispose();
      o.material = plain;
    }
    if (!dye) return;
    const c = plain.clone();
    stylize(c, { kind: 'char', id: this.id, clone: true });
    c.map = recolorMap(c.map, `${this.id}:${part}:${key}`, dye);
    o.material = c;
    this.materials.push(c);
  }
  attach(slot, propId, { scale = 1 } = {}) {
    const p = G.assets.prop(propId, { scale });
    (slot === 'l' ? this.handL : this.handR)?.add(p);
    return p;
  }
  setVisible(re, v) {
    for (const [n, o] of Object.entries(this.parts)) if (re.test(n)) o.visible = v;
  }
  /** hit flash 0..1 with colour, dissolve 0..1 */
  flash(color = 0xffffff, amt = 1) {
    this._flash = amt;
    this._flashC = color;
  }
  set dissolve(v) {
    this._dis = v;
    setCharFx(this.materials, { dissolve: v });
  }
  get dissolve() {
    return this._dis ?? 0;
  }
  /** Turn a bone a little further than the clip does, for this frame only.
   *  The mixer leaves a bone alone while its clip holds still, so without putting it back the turns would add up and the head would spin. */
  nudge(bone, x = 0, y = 0) {
    this.still ??= new Map();
    if (!this.still.has(bone)) this.still.set(bone, { q: bone.quaternion.clone(), on: true });
    else {
      const was = this.still.get(bone);
      if (!was.on) was.q.copy(bone.quaternion);
      was.on = true;
    }
    if (y) bone.rotateY(y);
    if (x) bone.rotateX(x);
  }
  update(dt) {
    if (this.still)
      for (const [bone, was] of this.still)
        if (was.on) {
          bone.quaternion.copy(was.q);
          was.on = false;
        }
    this.mixer.update(dt);
    if (this._flash > 0) {
      this._flash = Math.max(0, this._flash - dt * 5);
      setCharFx(this.materials, { flash: this._flash, color: this._flashC });
    }
  }
  dispose() {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    this.materials.forEach(m => m.dispose());
  }
}
/** Any actor by id: rigged character or procedural creature. */
export const createActor = (id, o) => (CREATURES[id] ? createCreature(id, o) : new Character(id, o));
