// OWNER: field team. Per-zone shared systems (light pool, debris, halos, blob shadows) and the sound/vfx vocabulary for field play.
import * as THREE from 'three';
import { G, damp } from '../../core/ctx.js';
import { addGlints, addItem, save, setFlag } from '../../data/state.js';
import { calmMotion } from '../../core/device.js';
import { chamferBox, haloTexture, fieldTime } from './parts.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// The field's own vocabulary -> the ids that audio/ and gfx/vfx actually ship. null = deliberately silent. [id, {defaults}] tweaks a shared one.
export const SOUNDS = {
  jump2: 'double_jump',
  jump_high: ['double_jump', { pitch: 0.8 }],
  land_hard: 'land_heavy',
  pound_spin: ['dash', { pitch: 1.25, volume: 0.6 }],
  pound_fall: ['attack_swing', { pitch: 0.7 }],
  swing1: 'sword_1',
  swing2: 'sword_2',
  swing3: 'sword_3',
  swing_air: ['sword_2', { pitch: 1.12 }],
  roll: ['dash', { pitch: 1.2, volume: 0.6 }],
  glide_close: null,
  respawn: null,
  clank: ['block', { volume: 0.5 }],
  clank_wood: ['step_wood', { volume: 1.2 }],
  enemy_hit: 'sword_hit',
  stomp: 'enemy_stomp',
  enemy_lose: null,
  enemy_wind: null,
  enemy_lunge: ['dash', { pitch: 0.8 }],
  enemy_touch: 'hit',
  lock_on: ['ui_open', { volume: 0.6 }],
  lock_off: ['ui_close', { volume: 0.6 }],
  lock_none: null,
  talk: null,
  sign: ['step_wood', { volume: 0.7 }],
  item: 'ui_confirm',
  item_get: null,
  feather_hum: null,
  shard: 'resonance_ready',
  chest_open_big: 'chest_open',
  secret: 'quest',
  door_close: ['door_open', { pitch: 1.2, volume: 0.7 }],
  gate_open: 'gate',
  gate_close: ['gate', { pitch: 1.2 }],
  door_boss: 'boss_door',
  door_thud: ['land_heavy', { volume: 0.9 }],
  unlock: 'key',
  locked: ['block', { pitch: 1.4, volume: 0.4 }],
  block_stuck: ['land', { pitch: 0.8 }],
  block_land: 'land_heavy',
  block_reset: ['portal', { volume: 0.4 }],
  crystal_on: 'crystal',
  crystal_off: ['crystal', { pitch: 0.75 }],
  crumble_fall: ['break_pot', { pitch: 0.6 }],
  crumble_back: null,
  spikes_warn: ['plate_up', { pitch: 1.4 }],
  break_wood: 'break_crate',
  pod: ['bounce', { pitch: 1.1 }],
  pod_empty: ['bounce', { volume: 0.4, pitch: 0.8 }],
  bell_save: 'save_bell',
  bell_small: ['crystal', { pitch: 0.6 }],
  heal: 'mend',
  cast: ['attack_swing', { pitch: 1.3, volume: 0.6 }],
  fireball: ['ember', { volume: 0.7 }],
  step_dirt: ['step_grass', { pitch: 0.88 }],
  step_sand: ['step_grass', { pitch: 0.8 }],
};
export const EFFECTS = {
  jump: 'jump_puff',
  jump2: 'double_jump',
  jump_high: ['double_jump', { scale: 1.5, color: 0xffe08a }],
  glide: ['double_jump', { scale: 0.8 }],
  dash: 'dust_skid',
  step: ['dust_run', { scale: 0.55 }],
  step_dash: 'dust_run',
  skid: 'dust_skid',
  land: 'dust_land',
  dust: ['dust_land', { scale: 0.6 }],
  door_dust: ['dust_land', { scale: 2 }],
  glint: 'coin_get',
  feather: 'feather_get',
  chest: 'chest_open',
  bell_ring: 'save_bell',
  break_wood: 'break_crate',
  poof: 'smoke',
  stomp: ['hit', { color: 0xffe08a, scale: 1.2 }],
  hurt: 'hit',
  ring: 'sparkle',
  crystal: ['guard', { scale: 0.8 }],
  pod: 'leaves',
  heal: 'mend',
  ignite: ['ember', { scale: 0.5 }],
  spark: ['guard', { scale: 0.4 }],
  clank: ['guard', { scale: 0.4 }],
  shard: 'levelup',
  cast: 'sparkle',
};
const pickName = (map, id) => {
  const m = id in map ? map[id] : id;
  return m === null ? null : Array.isArray(m) ? m : [m];
};
export const snd = (id, pos, o) => {
  const m = pickName(SOUNDS, id);
  if (!m || !G.audio) return;
  const d = m[1];
  G.audio.play(m[0], {
    ...d,
    ...o,
    ...(d?.volume && o?.volume ? { volume: d.volume * o.volume } : null),
    ...(d?.pitch && o?.pitch ? { pitch: d.pitch * o.pitch } : null),
    ...(pos ? { pos } : null),
  });
};
export const fx = (name, pos, o) => {
  const m = pickName(EFFECTS, name);
  if (!m || !G.vfx) return;
  const d = m[1];
  G.vfx.burst(m[0], pos, d ? { ...d, ...o, scale: (d.scale ?? 1) * (o?.scale ?? 1) } : o);
};
export const shake = (a, d) => {
  if (!calmMotion()) G.gfx.shake(a, d);
};
export const opened = id => !!(id && G.state.opened[id]);
export const markOpen = (id, v = true) => {
  if (!id) return;
  if (v) G.state.opened[id] = v;
  else delete G.state.opened[id];
};
export const inParty = id => G.state.party.some(m => (m.id ?? m) === id);
export const seedOf = s => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- collision that works both during zone.build() (baked) and later (kinematic)
export function solidBox(zone, center, size, yaw = 0) {
  if (!zone.physics.bvh) {
    zone.physics.addBox(center, size, yaw);
    return null;
  }
  const o = new THREE.Object3D();
  o.position.copy(center);
  o.rotation.y = yaw;
  return zone.physics.addDynamic(o, { geometry: new THREE.BoxGeometry(size.x, size.y, size.z) });
}
export function solidCyl(zone, base, r, h) {
  const c = V(base.x, base.y + h / 2, base.z);
  if (!zone.physics.bvh) {
    zone.physics.addCylinder(c, r, h);
    return null;
  }
  const o = new THREE.Object3D();
  o.position.copy(c);
  return zone.physics.addDynamic(o, { geometry: new THREE.CylinderGeometry(r, r, h, 10) });
}

// ---- pooled point lights: always the same two (vfx owns another two), handed to whichever lamps are nearest the player
class LightPool {
  constructor(zone, n = 2) {
    this.req = [];
    this.slots = Array.from({ length: n }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 12, 1.6);
      l.castShadow = false;
      l.position.set(0, -500, 0);
      zone.scene.add(l);
      return { l, r: null, i: 0 };
    });
    this.t = 0;
  }
  /** r = {pos, color, intensity, range, on, flicker}. Mutate it freely. */
  add(r) {
    r = { color: 0xffb066, intensity: 30, range: 14, on: true, flicker: 0, seed: this.req.length * 7.3, ...r };
    this.req.push(r);
    return r;
  }
  remove(r) {
    const i = this.req.indexOf(r);
    if (i >= 0) this.req.splice(i, 1);
    r.on = false;
  }
  update(dt) {
    const p = G.player?.position;
    if (!p) return;
    if ((this.t -= dt) <= 0) {
      this.t = 0.25;
      for (const r of this.req) r._d = r.on ? r.pos.distanceTo(p) - (this.slots.some(s => s.r === r) ? 2 : 0) : 1e9;
      this.want = this.req
        .filter(r => r._d < 60)
        .sort((a, b) => a._d - b._d)
        .slice(0, this.slots.length);
    }
    for (const s of this.slots) {
      const keep = s.r && s.r.on && this.want.includes(s.r);
      if (!keep) {
        s.i = damp(s.i, 0, 9, dt);
        if (s.i < 0.02 || !s.r) {
          s.r = this.want.find(r => r.on && !this.slots.some(q => q.r === r)) ?? null;
          s.i = 0;
          if (s.r) {
            s.l.color.set(s.r.color);
            s.l.distance = s.r.range;
          }
        }
      } else s.i = damp(s.i, 1, 6, dt);
      if (s.r) {
        const f = s.r.flicker
          ? 1 +
            s.r.flicker *
              (Math.sin(fieldTime.value * 9 + s.r.seed) * 0.5 + Math.sin(fieldTime.value * 23 + s.r.seed * 2) * 0.3)
          : 1;
        s.l.position.copy(s.r.pos);
        s.l.intensity = s.r.intensity * s.i * f;
      } else s.l.intensity = 0;
    }
  }
}
// ---- chunky tumbling debris, one draw call
class Debris {
  constructor(zone, n = 72) {
    this.n = n;
    this.m = new THREE.InstancedMesh(chamferBox(1, 1, 1, 0.14), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    this.m.setColorAt(0, new THREE.Color(1, 1, 1));
    this.m.castShadow = true;
    this.m.frustumCulled = false;
    this.m.count = 0;
    this.m.userData.noCollide = true;
    zone.scene.add(this.m);
    this.p = Array.from({ length: n }, () => ({
      life: 0,
      pos: V(),
      vel: V(),
      rot: new THREE.Euler(),
      spin: V(),
      size: V(),
      floor: 0,
    }));
    this.i = 0;
  }
  spawn(pos, { count = 10, colors = [0xa5643a, 0x7c4527], size = 0.28, power = 5, floor = pos.y, dir } = {}) {
    for (let k = 0; k < count; k++) {
      const p = this.p[this.i],
        R = Math.random,
        a = R() * 6.283;
      p.i = this.i;
      this.i = (this.i + 1) % this.n;
      p.life = p.max = 0.8 + R() * 0.6;
      p.floor = floor;
      p.pos.set(pos.x + (R() - 0.5) * 0.7, pos.y + 0.2 + R() * 0.8, pos.z + (R() - 0.5) * 0.7);
      p.vel.set(
        Math.cos(a) * power * (0.3 + R() * 0.5),
        power * (0.6 + R() * 0.7),
        Math.sin(a) * power * (0.3 + R() * 0.5),
      );
      if (dir) p.vel.addScaledVector(dir, power * 0.5);
      p.rot.set(R() * 6, R() * 6, R() * 6);
      p.spin.set(R() * 16 - 8, R() * 16 - 8, R() * 16 - 8);
      p.size.set(size * (0.5 + R()), size * (0.3 + R() * 0.5), size * (0.5 + R() * 0.9));
      this.m.setColorAt(p.i, _c.set(colors[k % colors.length]).multiplyScalar(0.8 + R() * 0.35));
    }
    this.m.instanceColor.needsUpdate = true;
    this.live = true;
  }
  update(dt) {
    if (!this.live) return;
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      if (p.life > 0) {
        p.life -= dt;
        live++;
        p.vel.y -= 24 * dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.y < p.floor + p.size.y * 0.5 && p.vel.y < 0) {
          p.pos.y = p.floor + p.size.y * 0.5;
          p.vel.y *= -0.38;
          p.vel.x *= 0.6;
          p.vel.z *= 0.6;
          p.spin.multiplyScalar(0.5);
        }
        p.rot.x += p.spin.x * dt;
        p.rot.y += p.spin.y * dt;
        p.rot.z += p.spin.z * dt;
        const k = Math.min(1, p.life / 0.3);
        _m.compose(p.pos, _q.setFromEuler(p.rot), _s.copy(p.size).multiplyScalar(k));
      } else _m.makeScale(0, 0, 0);
      this.m.setMatrixAt(i, _m);
    }
    this.m.count = live ? this.n : 0;
    this.m.instanceMatrix.needsUpdate = true;
    this.live = live > 0;
  }
}
// ---- camera-facing glows for pickups, one draw call
class Halos {
  constructor(zone, n = 420) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3).fill(-999);
    this.col = new Float32Array(n * 3);
    this.siz = new Float32Array(n);
    this.free = Array.from({ length: n }, (_, i) => n - 1 - i);
    g.setAttribute('position', (this.aP = new THREE.BufferAttribute(this.pos, 3)));
    g.setAttribute('color', (this.aC = new THREE.BufferAttribute(this.col, 3)));
    g.setAttribute('size', (this.aS = new THREE.BufferAttribute(this.siz, 1)));
    for (const a of [this.aP, this.aC, this.aS]) a.setUsage(THREE.DynamicDrawUsage);
    this.m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { map: { value: haloTexture() }, uH: { value: 540 } },
        vertexShader:
          'attribute float size; attribute vec3 color; uniform float uH; varying vec3 vC; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; vC=color*smoothstep(75.,45.,-mv.z); gl_PointSize=size*uH*projectionMatrix[1][1]/max(.1,-mv.z); }',
        fragmentShader:
          'uniform sampler2D map; varying vec3 vC; void main(){ float a=texture2D(map,gl_PointCoord).a; gl_FragColor=vec4(vC*a,1.); }',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.m.frustumCulled = false;
    this.m.renderOrder = 6;
    this.m.userData.noCollide = true;
    zone.scene.add(this.m);
  }
  add(pos, color, size) {
    const i = this.free.pop();
    if (i === undefined) return -1;
    this.set(i, pos, color, size);
    return i;
  }
  set(i, pos, color, size) {
    if (i < 0) return;
    if (pos) {
      this.pos[i * 3] = pos.x;
      this.pos[i * 3 + 1] = pos.y;
      this.pos[i * 3 + 2] = pos.z;
      this.aP.needsUpdate = true;
    }
    if (color !== undefined && color !== null) {
      _c.set(color);
      this.col[i * 3] = _c.r;
      this.col[i * 3 + 1] = _c.g;
      this.col[i * 3 + 2] = _c.b;
      this.aC.needsUpdate = true;
    }
    if (size !== undefined) {
      this.siz[i] = size;
      this.aS.needsUpdate = true;
    }
  }
  remove(i) {
    if (i < 0) return;
    this.set(i, _s.set(0, -999, 0), 0, 0);
    this.free.push(i);
  }
  update() {
    this.m.material.uniforms.uH.value = (G.renderer?.domElement.height ?? 540) * 0.5;
  }
}
// ---- soft contact shadows under everything that walks
class Blobs {
  constructor(zone, n = 64) {
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    this.m = new THREE.InstancedMesh(g, blobMaterial(), n);
    this.m.frustumCulled = false;
    this.m.renderOrder = 1;
    this.m.userData.noCollide = true;
    this.n = n;
    this.list = [];
    this.m.count = 0;
    zone.scene.add(this.m);
  }
  /** b = {pos (ground point), normal?, r, a?} mutate freely */
  add(b) {
    b = { r: 0.6, visible: true, ...b };
    this.list.push(b);
    return b;
  }
  remove(b) {
    const i = this.list.indexOf(b);
    if (i >= 0) this.list.splice(i, 1);
  }
  update() {
    let k = 0;
    for (const b of this.list) {
      if (!b.visible || b.r <= 0.02 || k >= this.n) continue;
      _q.setFromUnitVectors(UP, b.normal ?? UP);
      _m.compose(_p.copy(b.pos).addScaledVector(b.normal ?? UP, 0.035), _q, _s.set(b.r, 1, b.r));
      this.m.setMatrixAt(k++, _m);
    }
    this.m.count = k;
    this.m.instanceMatrix.needsUpdate = true;
  }
}
let blobM;
export function blobMaterial() {
  if (blobM) return blobM;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(32, 32, 4, 32, 32, 31);
  g.addColorStop(0, 'rgba(12,16,44,.62)');
  g.addColorStop(0.55, 'rgba(12,16,44,.42)');
  g.addColorStop(1, 'rgba(12,16,44,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return (blobM = new THREE.MeshBasicMaterial({
    map: t,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  }));
}
const _c = new THREE.Color(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _p = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);

/** The shared systems of a zone, made on first use (always during build, before the first frame is drawn) */
export function sys(zone) {
  if (zone.field) return zone.field;
  const s = (zone.field = {
    lights: new LightPool(zone),
    debris: new Debris(zone),
    halos: new Halos(zone),
    blobs: new Blobs(zone),
    platforms: [],
    blocks: [],
    platformUpdate: null,
  });
  const prev = zone.entities.updatePlatforms?.bind(zone.entities);
  zone.entities.updatePlatforms = dt => {
    fieldTime.value += dt;
    prev?.(dt);
    for (const p of s.platforms) p.move(dt);
  };
  zone.onUpdate(dt => {
    s.lights.update(dt);
    s.debris.update(dt);
    s.halos.update();
    s.blobs.update();
  });
  return s;
}
/** Hand out contents: small things pop out and toast, important ones get the hold-it-up moment. */
export async function give(list, pos, zone) {
  const P = await import('../../data/party.js');
  const big = [];
  for (const c of list ?? []) {
    const n = c.n ?? 1;
    if (c.glints) {
      const total = c.glints === true ? n : c.glints * (c.n ? n : 1);
      if (zone) dropGlints(zone, pos, total);
      else addGlints(total, pos);
    } else if (c.item) {
      const it = P.ITEMS[c.item] ?? { name: c.item };
      addItem(c.item, n);
      if (/key/.test(c.item))
        big.push({
          title: it.name,
          text: it.desc ?? '',
          prop: c.prop ?? 'd_key',
          color: it.color ?? C_GOLD,
          icon: it.icon ?? c.item,
          kind: 'item',
          id: c.item,
        });
      else {
        G.ui.toast(`${it.name}${n > 1 ? ' x' + n : ''}`, { icon: it.icon ?? c.item, kind: 'item' });
        snd('item', pos);
      }
    } else if (c.gear) {
      P.giveGear(c.gear);
      const it = P.GEAR[c.gear] ?? { name: c.gear };
      big.push({
        title: it.name,
        text: it.desc ?? '',
        prop: c.prop ?? it.prop,
        color: it.color ?? '#e9b44c',
        icon: it.icon,
        kind: 'gear',
        id: c.gear,
      });
    } else if (c.chime) {
      P.giveChime(c.chime);
      const it = P.CHIMES[c.chime] ?? { name: c.chime };
      big.push({
        title: it.name,
        text: it.desc ?? '',
        prop: c.prop,
        color: it.color ?? '#5fe3e0',
        icon: it.icon ?? c.chime,
        kind: 'chime',
        id: c.chime,
      });
    } else if (c.ability) {
      G.state.abilities[c.ability] = true;
      if (c.ability === 'glide') setFlag('windbell');
      big.push(
        c.ability === 'glide'
          ? {
              title: 'The Windbell',
              text: 'Hold jump in the air to open it and drift. Columns of rising wind will carry you up.',
              color: '#5fe3e0',
              icon: 'windbell',
              kind: 'ability',
              id: 'glide',
            }
          : { title: c.title ?? c.ability, text: c.text ?? '', color: '#5fe3e0', kind: 'ability', id: c.ability },
      );
    }
  }
  for (const b of big) {
    await G.ui.itemGet(b);
  }
  if (list?.length) save(true);
  return big.length;
}
const C_GOLD = '#ffc857';
let dropGlints = (z, p, n) => addGlints(n, p);
export const setDropper = f => {
  dropGlints = f;
};
export { dropGlints };
