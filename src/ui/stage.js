// OWNER: UI/story team. A pocket 3D studio: photographs heads for portraits and shows live heroes and items inside menus.
// Draws to an off-screen target, grades it, reads it back into an ordinary 2D canvas. Only used while the world is paused or once per portrait.
import { ENEMIES } from '../data/encounters.js';
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { createActor } from '../actors/character.js';
import { CREATURES } from '../actors/creatures.js';
import { CAST } from '../data/story.js';

const quad = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    uniforms: {
      t: { value: null },
      px: { value: new THREE.Vector2() },
      rim: { value: new THREE.Color(0x0a1424) },
      outline: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    toneMapped: false,
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 px; uniform vec3 rim; uniform float outline; varying vec2 v;
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
  void main(){ vec4 c=texture2D(t,v); float a=c.a; if(outline>0.){ for(int i=0;i<12;i++){ float g=float(i)*.5236; a=max(a,texture2D(t,v+vec2(cos(g),sin(g))*px*2.6).a); } }
    vec3 k=pow(aces(c.rgb*.92),vec3(1./2.2)); float l=dot(k,vec3(.3,.59,.11)); k=mix(vec3(l),k,1.12); vec3 col=mix(rim,k,clamp(c.a,0.,1.)); gl_FragColor=vec4(col,a); }`,
  }),
);
quad.frustumCulled = false;
const qs = new THREE.Scene();
qs.add(quad);
const qc = new THREE.Camera();
const targets = new Map();
function target(w, h) {
  const k = w + 'x' + h;
  let t = targets.get(k);
  if (!t) {
    t = {
      a: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }),
      b: new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }),
      buf: new Uint8Array(w * h * 4),
    };
    targets.set(k, t);
  }
  return t;
}
const _c = new THREE.Color();
/** Render scene+camera into a 2D canvas (transparent where empty) */
export function snap(scene, camera, canvas, outline = 1) {
  const r = G.gfx.renderer,
    w = canvas.width,
    h = canvas.height,
    t = target(w, h);
  const old = {
    rt: r.getRenderTarget(),
    a: r.getClearAlpha(),
    auto: r.autoClear,
    sh: r.shadowMap.enabled,
    su: r.shadowMap.autoUpdate,
    tm: r.toneMapping,
    info: r.info.autoReset,
  };
  r.getClearColor(_c);
  r.shadowMap.autoUpdate = false;
  r.autoClear = true;
  r.setClearColor(0, 0);
  r.setRenderTarget(t.a);
  r.clear();
  r.render(scene, camera);
  quad.material.uniforms.t.value = t.a.texture;
  quad.material.uniforms.px.value.set(1 / w, 1 / h);
  quad.material.uniforms.outline.value = outline;
  r.setRenderTarget(t.b);
  r.render(qs, qc);
  r.readRenderTargetPixels(t.b, 0, 0, w, h, t.buf);
  r.setRenderTarget(old.rt);
  r.setClearColor(_c, old.a);
  r.autoClear = old.auto;
  r.shadowMap.autoUpdate = old.su;
  const x = canvas.getContext('2d'),
    im = x.createImageData(w, h),
    row = w * 4;
  for (let y = 0; y < h; y++) im.data.set(t.buf.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  x.putImageData(im, 0, 0);
}
function studio(key = 0xfff0d8, rim = 0x6fd0ff) {
  const s = new THREE.Scene();
  const k = new THREE.DirectionalLight(key, 3.1);
  k.position.set(-2.5, 3.4, 4);
  const r = new THREE.DirectionalLight(rim, 3.4);
  r.position.set(3, 2.2, -3.5);
  const f = new THREE.DirectionalLight(0xff9a6a, 0.7);
  f.position.set(3.5, -0.5, 3);
  s.add(k, r, f, new THREE.HemisphereLight(0xcfe4ff, 0x4a3a52, 1.5));
  return s;
}

export function castActor(id) {
  const look = CAST[id]?.look;
  if (!look) return null;
  const e = look.npc && G.zone?.entities.get(look.npc),
    o = e?.o ?? e?.opts ?? e?.def;
  const aid = o?.actor ?? look.actor;
  const actor = G.assets.chars[aid] || CREATURES[aid] ? aid : look.fallback;
  if (!actor) return null;
  const opts = { ...(o?.actorOpts ?? look.opts ?? {}) };
  delete opts.scale;
  return createActor(actor, opts);
}
const cache = new Map();
/** 2D canvas with the character's painted head; made once and shared (clone with drawImage). Null for voices without a face */
export function portrait(id, size = 256) {
  const npc = CAST[id]?.look?.npc,
    live = !!(npc && G.zone?.entities.get(npc));
  const key = id + (live ? '@' : '');
  if (cache.has(key)) return cache.get(key);
  let c = null;
  try {
    const a = castActor(id);
    if (a) {
      const s = studio();
      s.add(a.root);
      a.play('Idle', { fade: 0 });
      a.update(0.35);
      a.root.updateMatrixWorld(true);
      const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
      const box = new THREE.Box3(),
        p = new THREE.Vector3();
      const hd = a.head ?? a.chest;
      if (hd) hd.getWorldPosition(p);
      else {
        box.setFromObject(a.root);
        box.getCenter(p);
      }
      const big = a.height ?? 2.2,
        sc = big / 2.2,
        hat = /mage/.test(a.id ?? '') ? 0.16 : 0;
      p.y += (0.42 + hat) * sc;
      const d = (3.9 + hat * 4) * sc;
      cam.position.set(p.x + d * 0.34, p.y + 0.16 * sc, p.z + d * 0.94);
      cam.lookAt(p.x, p.y - 0.06 * sc, p.z);
      c = document.createElement('canvas');
      c.width = c.height = size;
      snap(s, cam, c);
      a.dispose?.();
    }
  } catch (e) {
    console.warn('portrait', id, e.message);
  }
  cache.set(key, c);
  return c;
}
/** <canvas> element showing a portrait, sized by css */
export function portraitEl(id, cls = '') {
  const src = portrait(id),
    c = document.createElement('canvas');
  c.width = c.height = src?.width ?? 2;
  c.className = 'pt ' + cls;
  if (src) c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

/** Portrait of a stray, whole body, made once */
export function strayEl(id) {
  const key = 'stray:' + id;
  if (!cache.has(key)) {
    let c = null;
    try {
      const d = ENEMIES[id],
        a = createActor(d.actor, { look: d.look }),
        s = studio();
      s.add(a.root);
      a.mood = 0;
      a.update(0.4);
      a.root.rotation.y = 0.35;
      a.root.updateMatrixWorld(true);
      const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50),
        H = a.height;
      cam.position.set(0, H * 0.75, H * 3.6);
      cam.lookAt(0, H * 0.56, 0);
      c = document.createElement('canvas');
      c.width = c.height = 220;
      snap(s, cam, c);
      a.dispose();
    } catch (e) {
      console.warn('portrait', id, e.message);
    }
    cache.set(key, c);
  }
  const src = cache.get(key),
    c = document.createElement('canvas');
  c.width = c.height = src?.width ?? 2;
  if (src) c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

/** Live turntable. make() returns {object, update?(dt), height, y} */
export class Turntable {
  constructor(w = 420, h = 520) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.scene = studio();
    this.cam = new THREE.PerspectiveCamera(26, w / h, 0.1, 60);
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.t = 0;
    this.acc = 1;
    this.spin = 0;
  }
  hero(id, clip = 'Idle') {
    if (this.key === id) return;
    this.clear();
    this.key = id;
    const a = castActor(id) ?? createActor(id);
    this.actor = a;
    this.pivot.add(a.root);
    a.play(clip, { fade: 0 });
    this.pivot.rotation.y = 0.35;
    this.spin = 0;
    this.frame(1.22, 6.1, 1.35);
    this.acc = 1;
  }
  frame(y, d, camY = y) {
    this.cam.position.set(0, camY, d);
    this.cam.lookAt(0, y, 0);
  }
  prop(id, { size = 1.5, spin = 1.1, tilt = 0 } = {}) {
    this.clear();
    this.key = id;
    const o = typeof id === 'string' ? G.assets.prop(id) : id;
    this.show(o, size, spin, tilt);
  }
  shard(color = '#5fe3e0') {
    this.clear();
    this.key = 'shard';
    const g = new THREE.Group(),
      m = new THREE.MeshStandardMaterial({
        color: 0xe9b44c,
        roughness: 0.32,
        metalness: 0.55,
        emissive: 0x3a2204,
        emissiveIntensity: 0.6,
        flatShading: true,
      }),
      e = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.7,
        roughness: 0.3,
        flatShading: true,
      });
    const sh = new THREE.Shape();
    [
      [-0.5, 1.1],
      [-0.12, 0.72],
      [0.18, 1.02],
      [0.52, 0.5],
      [0.62, -0.4],
      [0.3, -0.62],
      [0.12, -1.15],
      [-0.2, -0.7],
      [-0.6, -0.86],
      [-0.7, 0.1],
    ].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: 0.2,
      bevelEnabled: true,
      bevelSize: 0.06,
      bevelThickness: 0.06,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -0.1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) ** 2 * 0.45);
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, m));
    const vein = new THREE.Shape();
    [
      [-0.42, 0.7],
      [-0.05, 0.3],
      [-0.18, 0.02],
      [0.28, -0.3],
      [0.1, -0.86],
      [0.18, -0.3],
      [-0.32, 0.04],
      [-0.17, 0.3],
    ].forEach(([x, y], i) => (i ? vein.lineTo(x, y) : vein.moveTo(x, y)));
    const vg = new THREE.ExtrudeGeometry(vein, { depth: 0.4, bevelEnabled: false });
    vg.translate(0, 0, -0.22);
    g.add(new THREE.Mesh(vg, e));
    this.show(g, 1.9, 1, 0.12);
  }
  crystal(color) {
    this.clear();
    this.key = 'chime';
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.1,
      flatShading: true,
    });
    const a = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), m);
    a.scale.set(0.8, 1.45, 0.8);
    const b = new THREE.MeshStandardMaterial({ color: 0xe9b44c, roughness: 0.35, metalness: 0.6, emissive: 0x3a2204 });
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 40), b),
      r2 = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.045, 8, 20), b);
    r.rotation.x = Math.PI / 2;
    r2.position.y = 1.02;
    g.add(a, r, r2);
    this.show(g, 1.9, 1.3);
  }
  bell(color = 0xe9b44c) {
    this.clear();
    this.key = 'bell';
    this.show(bellModel(color), 1.8, 0.9, 0.08);
  }
  show(o, size, spin, tilt = 0) {
    const b = new THREE.Box3().setFromObject(o),
      c = b.getCenter(new THREE.Vector3()),
      s = b.getSize(new THREE.Vector3());
    const k = size / Math.max(s.x, s.y, s.z, 0.01);
    const w = new THREE.Group();
    o.position.sub(c);
    w.add(o);
    w.scale.setScalar(k);
    const t = new THREE.Group();
    t.rotation.z = tilt;
    t.add(w);
    this.pivot.add(t);
    this.pivot.rotation.y = 0;
    this.spin = spin;
    this.float = true;
    this.frame(0, 5.2, 0.5);
    this.acc = 1;
  }
  clear() {
    this.actor?.dispose?.();
    this.actor = null;
    this.float = false;
    this.pivot.position.y = 0;
    this.pivot.clear();
    this.key = null;
  }
  update(dt) {
    this.t += dt;
    this.acc += dt;
    this.pivot.rotation.y += this.spin * dt;
    if (this.float) this.pivot.position.y = Math.sin(this.t * 2) * 0.05;
    if (this.acc < 1 / 32) return;
    this.actor?.update(Math.min(this.acc, 0.1));
    this.acc = 0;
    try {
      snap(this.scene, this.cam, this.canvas);
    } catch (e) {
      if (!this.err) console.warn('turntable', e.message);
      this.err = 1;
    }
  }
}
/** The bell profile used on the title, in the ending and as an icon model. 1 unit tall, lip at y=0 */
export function bellModel(color = 0xe9b44c, seg = 40) {
  const pts = [
    [0, 1],
    [0.1, 0.995],
    [0.2, 0.97],
    [0.275, 0.91],
    [0.31, 0.82],
    [0.325, 0.7],
    [0.345, 0.5],
    [0.385, 0.32],
    [0.45, 0.17],
    [0.53, 0.07],
    [0.57, 0.02],
    [0.565, -0.01],
    [0.52, -0.005],
    [0.47, 0.05],
    [0.39, 0.15],
    [0.33, 0.32],
    [0.29, 0.5],
    [0.27, 0.7],
    [0.25, 0.85],
    [0, 0.93],
  ].map(p => new THREE.Vector2(...p));
  const g = new THREE.Group(),
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.38,
      metalness: 0.55,
      emissive: 0x2a1602,
      emissiveIntensity: 0.7,
      side: THREE.DoubleSide,
    });
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, seg), m);
  g.add(body);
  const band = (y, r, t) => {
    const b = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, seg), m);
    b.rotation.x = Math.PI / 2;
    b.position.y = y;
    g.add(b);
  };
  band(0.78, 0.32, 0.014);
  band(0.72, 0.327, 0.01);
  band(0.2, 0.438, 0.014);
  band(0.14, 0.468, 0.01);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.03, 8, 18), m);
  loop.position.y = 1.06;
  g.add(loop);
  const cl = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.6, metalness: 0.4 }),
  );
  cl.position.y = -0.02;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.8, 6), cl.material);
  rod.position.y = 0.4;
  const clapper = new THREE.Group();
  clapper.add(cl, rod);
  g.add(clapper);
  g.userData = { body, clapper, mat: m };
  g.traverse(o => {
    o.castShadow = o.receiveShadow = true;
  });
  return g;
}
