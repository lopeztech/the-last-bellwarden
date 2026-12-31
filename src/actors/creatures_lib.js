// Shared toolkit for procedural creatures: sculpting helpers, glow shading, eyes, and the Creature base class (same interface as Character).
import * as THREE from 'three';
import { G, clamp, smooth } from '../core/ctx.js';
import { stylize, setCharFx } from '../gfx/materials.js';
export const TAU = Math.PI * 2;
const hash = (x, y, z) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
/** smooth value noise -1..1 */
export function noise3(x, y, z) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    f = t => t * t * (3 - 2 * t),
    u = f(x - X),
    v = f(y - Y),
    w = f(z - Z),
    L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash(X + i, Y + j, Z + k);
  return (
    L(
      L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v),
      L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v),
      w,
    ) *
      2 -
    1
  );
}
/** Move every vertex: f(p:Vector3, n:Vector3) edits p. Recomputes normals (welds the seam of lathes and spheres). */
export function sculpt(geo, f) {
  const p = geo.attributes.position,
    n = geo.attributes.normal,
    v = new THREE.Vector3(),
    m = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (n) m.fromBufferAttribute(n, i);
    f(v, m, i);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const map = new Map(),
    N = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`;
    (map.get(k) ?? map.set(k, []).get(k)).push(i);
  }
  for (const L of map.values())
    if (L.length > 1) {
      v.set(0, 0, 0);
      for (const i of L) v.add(m.fromBufferAttribute(N, i));
      v.normalize();
      for (const i of L) N.setXYZ(i, v.x, v.y, v.z);
    }
  return geo;
}
/** Vertex colours: f(p, n, c:Color) */
export function paint(geo, f) {
  const p = geo.attributes.position,
    n = geo.attributes.normal,
    a = new Float32Array(p.count * 3),
    v = new THREE.Vector3(),
    m = new THREE.Vector3(),
    c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    m.fromBufferAttribute(n, i);
    c.set(0xffffff);
    f(v, m, c);
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
const _a = new THREE.Color(),
  _b = new THREE.Color();
export const mix3 = (out, stops, t) => {
  t = clamp(t);
  for (let i = 1; i < stops.length; i++)
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1],
        [t1, c1] = stops[i];
      return out.copy(_a.set(c0)).lerp(_b.set(c1), smooth(t0, t1, t));
    }
  return out.set(stops[stops.length - 1][1]);
};
/** Lit creature material with vertex colours, a coloured rim glow and optional jelly sway. */
export function bodyMat({
  color = 0xffffff,
  rough = 0.6,
  metal = 0,
  rim = 0x000000,
  rimPower = 2.6,
  rimAmt = 1,
  emissive = 0x000000,
  sway,
  side = THREE.FrontSide,
  vertexColors = true,
  id = 'creature',
} = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, vertexColors, side });
  stylize(m, { kind: 'char', id, clone: true });
  m.roughness = rough;
  m.metalness = metal;
  const u = (m.userData.creature = {
    uRimC: { value: new THREE.Color(rim).multiplyScalar(rimAmt) },
    uRimP: { value: rimPower },
    uGlow: { value: new THREE.Color(emissive) },
    uSway: sway ?? { value: new THREE.Vector4(0, 0, 0, 0) },
  });
  const prev = m.onBeforeCompile,
    key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uSway;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n{ float h = max(0., transformed.y); transformed.xz += uSway.xy * h * h; transformed.xz *= 1. + uSway.z * sin(h * 9. - uSway.w); }',
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimC, uGlow; uniform float uRimP;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n{ float rr = pow(1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.), uRimP); totalEmissiveRadiance += uRimC * rr + uGlow; }',
      );
  };
  m.customProgramCacheKey = () => (key ? key() : '') + '|creature';
  return m;
}
/** Unlit glow; intensity above 1 blooms. */
export function glowMat(
  color,
  intensity = 1.6,
  { opacity = 1, additive = false, vertexColors = false, side = THREE.FrontSide, sway } = {},
) {
  const m = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
    transparent: additive || opacity < 1,
    opacity,
    depthWrite: !additive,
    vertexColors,
    side,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    fog: !additive,
  });
  m.userData.base = m.color.clone();
  if (sway) {
    m.onBeforeCompile = s => {
      s.uniforms.uSway = sway;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uSway;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n{ float h = max(0., transformed.y); transformed.xz += uSway.xy * h * h; }',
        );
    };
    m.customProgramCacheKey = () => 'glowsway';
  }
  return m;
}
export function mesh(geo, mat, { pos, rot, scale, shadow = true, name } = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scale) typeof scale === 'number' ? m.scale.setScalar(scale) : m.scale.set(...scale);
  m.castShadow = m.receiveShadow = shadow;
  if (name) m.name = name;
  return m;
}
/** Tapered tube through points; radius(t) */
export function tube(points, radius, { seg = 24, rad = 8, closed = false } = {}) {
  const c = new THREE.CatmullRomCurve3(
      points.map(p => (p.isVector3 ? p : new THREE.Vector3(...p))),
      closed,
    ),
    g = new THREE.TubeGeometry(c, seg, 1, rad, closed),
    p = g.attributes.position,
    v = new THREE.Vector3(),
    o = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    c.getPointAt(closed ? t % 1 : t, o);
    const r = typeof radius === 'function' ? radius(t) : radius;
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(p, k).sub(o).multiplyScalar(r).add(o);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}
/** Eye with lid, pupil and glint. .set(open 0..1.2, angry -1..1, lookX, lookY) */
export class Eye {
  constructor({
    r = 0.16,
    white = 0xfff3d6,
    whiteI = 1.05,
    iris = 0x2a1048,
    lid,
    side = 1,
    tall = 1.15,
    slit = false,
    depth = 0.55,
    pupil = 0.56,
  }) {
    const g = (this.root = new THREE.Group());
    this.r = r;
    this.side = side;
    this.tall = tall;
    this.depth = depth;
    this.ball = mesh(new THREE.SphereGeometry(r, 24, 18), glowMat(white, whiteI), { shadow: false });
    this.ball.scale.set(1, tall, depth);
    g.add(this.ball);
    this.p = new THREE.Group();
    const pm = glowMat(iris, 1),
      gm = glowMat(0xffffff, 1.5);
    const pp = mesh(new THREE.SphereGeometry(r * pupil, 18, 14), pm, { shadow: false });
    pp.scale.set(slit ? 0.45 : 0.86, 1.1, 0.3);
    this.p.add(pp);
    const gl = mesh(new THREE.SphereGeometry(r * 0.17, 8, 6), gm, {
      pos: [-r * 0.2, r * 0.27, r * 0.15],
      shadow: false,
    });
    this.p.add(gl);
    g.add(this.p);
    this.glint = gl;
    this.lid = mesh(new THREE.SphereGeometry(r * 1.13, 22, 10, 0, TAU, 0, Math.PI * 0.52), lid, { shadow: false });
    this.lg = new THREE.Group();
    this.lg.scale.set(1, tall, depth + 0.1);
    this.lg.add(this.lid);
    g.add(this.lg);
    this.low = this.lid.clone();
    this.lw = new THREE.Group();
    this.lw.scale.copy(this.lg.scale);
    this.lw.add(this.low);
    g.add(this.lw);
    this.mats = [this.ball.material, pm, gm];
    this.set(1, 0, 0, 0);
  }
  set(open, angry = 0, lx = 0, ly = 0, dead = false) {
    const r = this.r;
    open *= 1 - 0.42 * Math.max(0, angry);
    this.lid.rotation.x = -clamp(open, 0, 1.25) * 1.5 + 0.25;
    this.lg.rotation.z = angry * 0.5 * this.side;
    const cl = clamp(1 - open * 1.7);
    this.low.rotation.x = Math.PI + 1.5 - cl * 1.4 - Math.max(0, angry) * 0.12;
    this.p.position.set(lx * r * 0.34, ly * r * 0.34, r * this.depth * (0.93 - 0.16 * (lx * lx + ly * ly)));
    this.p.scale.setScalar(dead ? 0.5 : 1);
    this.p.visible = open > 0.08;
  }
}
const ALIAS = [
  [/^(Idle_Combat|Unarmed_Idle|2H_Melee_Idle|Idle_B|Blocking|Sit_Floor_Idle)$/, 'Idle'],
  [/^Walking/, 'Walking_A'],
  [/^Running/, 'Running_A'],
  [/^2H_Melee_Attack|Jump_Chop/, 'Attack_Heavy'],
  [/Attack|^Throw$/, 'Attack'],
  [/^Spellcast/, 'Cast'],
  [/^(Hit_B|Block_Hit)$/, 'Hit_A'],
  [/^Death/, 'Death_A'],
  [/^(Cheer|Taunt_Longer|Spawn|Skeletons_Awaken)/, 'Taunt'],
];
/** Base class. Subclasses fill this.root and implement pose(dt, name, t, k) where t = seconds into the clip and k = 0..1 progress for one-shots. */
export class Creature {
  /** clip lengths in seconds and the moment an attack lands */
  static DUR = {
    Attack: 0.95,
    Attack_Heavy: 1.3,
    Cast: 1.15,
    Hit_A: 0.5,
    Death_A: 1.1,
    Taunt: 1.3,
    Squash: 0.85,
    Stagger: 1.2,
  };
  static HIT = { Attack: 0.46, Attack_Heavy: 0.72, Cast: 0.6 };
  constructor(id, { scale = 1, height = 1.5, radius = 0.7 } = {}) {
    this.id = id;
    this.isCreature = true;
    this.scale = scale;
    this.root = new THREE.Group();
    this.root.name = 'creature_' + id;
    this.model = new THREE.Group();
    this.model.scale.setScalar(scale);
    this.root.add(this.model);
    this.height = height * scale;
    this.radius = radius * scale;
    this.materials = [];
    this.glows = [];
    this.name = 'Idle';
    this.t = Math.random() * 3;
    this.time = Math.random() * 9;
    this.speed = 1;
    this.loop = true;
    this.blink = 1 + Math.random() * 3;
    this.look = new THREE.Vector2();
    this.mood = 0;
    this.parts = {};
    this.bones = {};
    this.actions = {};
    this._sq = 1;
    this._sqv = 0;
  }
  anchor(name, parent, pos) {
    const o = new THREE.Object3D();
    o.position.set(...pos);
    parent.add(o);
    this[name] = o;
    return o;
  }
  collect() {
    this.root.traverse(o => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (m.userData.creature) {
          if (!this.materials.includes(m)) this.materials.push(m);
        } else if (!this.glows.includes(m)) {
          this.glows.push(m);
          m.userData.op = m.opacity;
          m.userData.tr = m.transparent;
        }
      }
    });
  }
  bone(n) {
    return this[{ head: 'head', chest: 'chest', 'handslot.r': 'handR', 'handslot.l': 'handL' }[n]] ?? this.root;
  }
  clip(n) {
    const D = this.constructor.DUR;
    if (n === 'Idle' || n === 'Walking_A' || n === 'Running_A' || D[n] || this.LOOPS?.includes(n)) return n;
    for (const [r, k] of ALIAS) if (r.test(n)) return k;
    return null;
  }
  has(n) {
    return !!this.clip(n);
  }
  duration(n) {
    return this.constructor.DUR[this.clip(n)] ?? 1;
  }
  hitTime(n) {
    return this.constructor.HIT[this.clip(n)] ?? 0.4;
  }
  get currentName() {
    return this.name;
  }
  get current() {
    return this;
  }
  get timeScale() {
    return this.speed;
  }
  set timeScale(v) {
    this.speed = v;
  }
  play(name, { loop = true, speed = 1, onEnd = null, restart = !loop, at = 0 } = {}) {
    const n = this.clip(name) ?? 'Idle';
    const looping = loop && !['Attack', 'Attack_Heavy', 'Cast', 'Hit_A', 'Death_A', 'Squash', 'Taunt'].includes(n);
    if (this.name === n && !restart && this.loop === looping) {
      this.speed = speed;
      return this;
    }
    this.prev = this.name;
    this.name = n;
    this.t = looping ? 0 : at;
    this.speed = speed;
    this.loop = looping;
    this.onEnd = onEnd;
    this.ended = false;
    return this;
  }
  act(name, o = {}) {
    return new Promise(r => this.play(name, { loop: false, ...o, onEnd: r }));
  }
  attach(slot, propId, { scale = 1 } = {}) {
    const p = G.assets.prop(propId, { scale });
    (slot === 'l' ? this.handL : this.handR)?.add(p);
    return p;
  }
  setVisible() {}
  flash(color = 0xffffff, amt = 1) {
    this._flash = amt;
    this._flashC = color;
  }
  set dissolve(v) {
    this._dis = v;
    setCharFx(this.materials, { dissolve: v });
    for (const m of this.glows) {
      m.transparent = v > 0 || m.userData.tr;
      m.opacity = m.userData.op * (1 - smooth(0.1, 0.8, v));
    }
  }
  get dissolve() {
    return this._dis ?? 0;
  }
  /** damped spring used for squash and stretch; subclasses read this.sq (vertical scale) */
  spring(target, dt, k = 210, c = 13) {
    const n = Math.max(1, Math.ceil(dt / 0.012)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      this._sqv += ((target - this._sq) * k - this._sqv * c) * h;
      this._sq += this._sqv * h;
    }
    return (this.sq = clamp(this._sq, 0.12, 2));
  }
  eyes(dt, open, angry, dead) {
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.4 + Math.random() * 3.6;
    const b = this.blink < 0 ? 0 : 1;
    for (const e of this.eyeList ?? []) e.set(open * b, angry, this.look.x, this.look.y, dead);
  }
  update(dt) {
    dt *= 1;
    this.time += dt;
    this.t += dt * this.speed;
    const D = this.constructor.DUR[this.name] ?? 1;
    const k = this.loop ? 0 : clamp(this.t / D);
    this.pose(dt, this.name, this.t, k);
    if (!this.loop && !this.ended && this.t >= D) {
      this.ended = true;
      const f = this.onEnd;
      this.onEnd = null;
      f?.();
      if (this.ended && this.name !== 'Death_A' && !f) {
      }
    }
    if (this._flash > 0) {
      this._flash = Math.max(0, this._flash - dt * 5);
      setCharFx(this.materials, { flash: this._flash, color: this._flashC });
    }
  }
  pose() {}
  dispose() {
    this.root.removeFromParent();
    this.root.traverse(o => {
      if (o.isMesh && !o.userData.sharedGeo) o.geometry.dispose();
    });
    this.materials.forEach(m => m.dispose());
    this.glows.forEach(m => m.dispose());
  }
}
/** 0..1..0 bump between a and b peaking at m */
export const bump = (t, a, m, b) => (t <= a || t >= b ? 0 : t < m ? smooth(a, m, t) : 1 - smooth(m, b, t));
