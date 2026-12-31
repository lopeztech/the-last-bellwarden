// OWNER: dungeon. A baked 3D light volume (one texture fetch per pixel) carries every sconce, crystal and glow in the dungeon,
// so the live point-light budget (4) is spent only on what is near the hero. Also: pooled live lights, flames, glow cards, shafts, motes, chasm mist.
import * as THREE from 'three';
import { clamp, rng } from '../../core/ctx.js';
import { stylize, U } from '../../gfx/materials.js';
import { sys } from '../../actors/field/common.js';
const CELL = 1.75;
export class LightVolume {
  constructor(min, max) {
    this.min = min;
    this.max = max;
    this.n = [0, 1, 2].map(i => Math.ceil((max.getComponent(i) - min.getComponent(i)) / CELL) + 1);
    this.lights = [];
    this.rooms = [];
    this.size = new THREE.Vector3(...this.n).multiplyScalar(CELL);
    this.data = new Float32Array(this.n[0] * this.n[1] * this.n[2] * 4);
    this.tex = null;
    this.uniforms = {
      uLV: { value: null },
      uLVmin: { value: min.clone() },
      uLVinv: { value: new THREE.Vector3(1 / this.size.x, 1 / this.size.y, 1 / this.size.z) },
      uVoid: { value: new THREE.Color(0x04090d) },
      uLVk: { value: 1 },
    };
    this.cache = new Map();
  }
  /** {id, boxes:[{x0,x1,y0,y1,z0,z1,circle?}], amb:[low,high], fade:[y0,y1], links:[ids]} */
  addRoom(r) {
    this.rooms.push(r);
  }
  add(l) {
    this.lights.push(l);
    return l;
  } // {x,y,z,color:[r,g,b],r,i,room}
  static dist(b, x, y, z) {
    const dy = Math.max(b.y0 - y, 0, y - b.y1);
    let d;
    if (b.circle) d = Math.max(0, Math.hypot(x - b.circle[0], z - b.circle[1]) - b.circle[2]);
    else d = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
    return Math.hypot(d, dy);
  }
  static inset(b, x, z) {
    return b.circle
      ? b.circle[2] - Math.hypot(x - b.circle[0], z - b.circle[1])
      : Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z);
  }
  bake() {
    const [nx, ny, nz] = this.n,
      D = this.data,
      by = new Map(this.rooms.map(r => [r.id, []]));
    for (const l of this.lights) {
      by.get(l.room)?.push([l, 1]);
      const rm = this.rooms.find(r => r.id === l.room);
      for (const k of rm?.links ?? []) by.get(k)?.push([l, 0.3]);
    }
    let i = 0;
    for (let kz = 0; kz < nz; kz++)
      for (let ky = 0; ky < ny; ky++)
        for (let kx = 0; kx < nx; kx++, i += 4) {
          const x = this.min.x + (kx + 0.5) * CELL,
            y = this.min.y + (ky + 0.5) * CELL,
            z = this.min.z + (kz + 0.5) * CELL;
          let rm = null,
            bb = null,
            bd = 1e9;
          for (const r of this.rooms)
            for (const b of r.boxes) {
              const d = LightVolume.dist(b, x, y, z);
              if (d < bd) {
                bd = d;
                rm = r;
                bb = b;
              }
            }
          if (!rm) continue;
          const [f0, f1] = rm.fade,
            h = clamp((y - (rm.y ?? 0)) / (f1 - (rm.y ?? 0))),
            am = rm.amb;
          let r = am[0][0] + (am[1][0] - am[0][0]) * h,
            g = am[0][1] + (am[1][1] - am[0][1]) * h,
            b = am[0][2] + (am[1][2] - am[0][2]) * h;
          for (const [l, k] of by.get(rm.id)) {
            const dx = x - l.x,
              dy = y - l.y,
              dz = z - l.z,
              d2 = dx * dx + dy * dy + dz * dz,
              R2 = l.r * l.r;
            if (d2 > R2) continue;
            const e = 1 - d2 / R2,
              a = (l.i * k * e * e) / (1 + d2 / 9);
            r += l.color[0] * a;
            g += l.color[1] * a;
            b += l.color[2] * a;
          }
          const ins = LightVolume.inset(bb, x, z),
            ao = 0.72 + 0.28 * clamp((ins + 1) / 3.2);
          let a = 1 - clamp((y - f0) / (f1 - f0));
          a = a * a * (3 - 2 * a);
          if (rm.deep !== undefined && y < (rm.y ?? 0) - 1) {
            const q = clamp(((rm.y ?? 0) - 1 - y) / rm.deep);
            a *= 1 - q * 0.85;
          }
          D[i] = r * ao;
          D[i + 1] = g * ao;
          D[i + 2] = b * ao;
          D[i + 3] = a;
        }
    const t = (this.tex = new THREE.Data3DTexture(D, nx, ny, nz));
    t.format = THREE.RGBAFormat;
    const H = new Uint16Array(D.length);
    for (let q = 0; q < D.length; q++) H[q] = THREE.DataUtils.toHalfFloat(Math.min(60, D[q]));
    t.image.data = H;
    t.type = THREE.HalfFloatType;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.uniforms.uLV.value = t;
  }
  /** nearest-cell sample [r,g,b,a] on the CPU */
  sample(p) {
    const q = [0, 1, 2].map(i =>
        clamp(Math.floor((p.getComponent(i) - this.min.getComponent(i)) / CELL), 0, this.n[i] - 1),
      ),
      k = ((q[2] * this.n[1] + q[1]) * this.n[0] + q[0]) * 4;
    return this.data.subarray(k, k + 4);
  }
  /** A copy of a standard material that is lit by the volume. */
  lit(src, opts = {}) {
    const key = src.uuid + (opts.key ?? '');
    if (this.cache.has(key)) return this.cache.get(key);
    const m = src.clone(),
      u = this.uniforms;
    if (opts.tweak) opts.tweak(m);
    const extra = opts.glsl ?? '';
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u, { uTime: U.uTime }, opts.uniforms ?? {});
      s.vertexShader =
        'varying vec3 vLVp;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
        { vec4 lp = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
        #endif
        vLVp = (modelMatrix * lp).xyz; }`,
        );
      s.fragmentShader =
        `precision highp sampler3D; uniform sampler3D uLV; uniform vec3 uLVmin, uLVinv, uVoid; uniform float uLVk; varying vec3 vLVp; float lvA = 1.; ${opts.pars ?? ''}\n` +
        s.fragmentShader
          .replace(
            '#include <lights_fragment_maps>',
            `#include <lights_fragment_maps>
        { vec3 wn = inverseTransformDirection(normal, viewMatrix); vec3 q = vLVp + wn * 1.35; vec4 lv = texture(uLV, (q - uLVmin) * uLVinv); vec4 lb = texture(uLV, (vLVp + wn * 3.4 - uLVmin) * uLVinv); lvA = lv.a; irradiance += (lv.rgb * .62 + lb.rgb * .5) * uLVk * (.82 + .3 * wn.y) * PI; }`,
          )
          .replace(
            '#include <tonemapping_fragment>',
            `gl_FragColor.rgb = mix(uVoid, gl_FragColor.rgb, lvA); ${extra}\n#include <tonemapping_fragment>`,
          );
    };
    m.customProgramCacheKey = () => 'lv2|' + (opts.key ?? '');
    stylize(m, opts.style ?? { kind: 'prop' });
    this.cache.set(key, m);
    return m;
  }
  dispose() {
    this.tex?.dispose();
    for (const m of this.cache.values()) m.dispose();
  }
}
/** Live lights come from the field team's shared pool (always four, handed to the nearest lamps). */
export class LightPool {
  constructor(zone) {
    this.s = sys(zone).lights;
  }
  add(x, y, z, color, power = 30, { dist = 15, flicker = 0.12, on = true } = {}) {
    return this.s.add({
      pos: new THREE.Vector3(x, y, z),
      color: new THREE.Color(...color),
      intensity: power,
      range: dist,
      flicker,
      on,
    });
  }
}
const TM = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const inst = (geo, mat, n) => {
  const g = new THREE.InstancedBufferGeometry();
  g.index = geo.index;
  g.attributes.position = geo.attributes.position;
  g.attributes.uv = geo.attributes.uv;
  g.instanceCount = n;
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.userData.noCollide = true;
  return m;
};
/** All flames of the dungeon in one draw: {pos, size, color?, on?}. Entry .on can change; call dirty() after. */
export class Flames {
  constructor() {
    this.list = [];
    this.mesh = null;
  }
  add(x, y, z, size = 1, color = [1, 0.5, 0.16], on = true) {
    const f = { x, y, z, size, color, on };
    this.list.push(f);
    if (this.mesh) this.dirty();
    return f;
  }
  build() {
    const cap = this.list.length + 24;
    this.a = new Float32Array(cap * 4);
    this.b = new Float32Array(cap * 3);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, uNoise: U.uNoise },
      vertexShader: `attribute vec4 iP; attribute vec3 iC; varying vec2 vU; varying vec3 vC; varying float vS; void main(){ vU = uv; vC = iC; vS = fract(iP.x*3.7+iP.z*1.9)*17.; vec3 c = iP.xyz; vec3 r = normalize(cross(vec3(0.,1.,0.), cameraPosition - c)); vec3 w = c + r * position.x * iP.w * 1.1 + vec3(0., (position.y + .42) * iP.w * 1.7, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vU; varying vec3 vC; varying float vS; void main(){ vec2 p = vec2(vU.x - .5, vU.y); float t = uTime * 1.5 + vS; float n = texture2D(uNoise, vec2(p.x * .5 + vS, p.y * .38 - t * .55)).r - .5; float n2 = texture2D(uNoise, vec2(p.x * .9 - vS, p.y * .7 - t * .95)).g - .5; p.x += (n * .5 + n2 * .22) * p.y * p.y * 1.3; float y = p.y; float w = .27 * sqrt(max(0., y * 1.6)) * pow(max(0., 1. - y), .8) * 1.75; float d = abs(p.x) / max(w, 1e-3); float body = smoothstep(1., .55, d) * smoothstep(0., .06, y); float core = smoothstep(.75, .1, d) * smoothstep(.72, .1, y); vec3 col = mix(vC * vec3(1.,.62,.6) * 1.25, vC * vec3(1.5, 2., 2.1) * 1.9 , core); float halo = exp(-dot(vec2(vU.x-.5, vU.y-.35), vec2(vU.x-.5, vU.y-.35)) * 16.) * .16; gl_FragColor = vec4(col * body + vC * halo, 1.); ${TM} }`,
    });
    this.mesh = inst(new THREE.PlaneGeometry(1, 1), m, 0);
    this.mesh.geometry.setAttribute('iP', (this.A = new THREE.InstancedBufferAttribute(this.a, 4)));
    this.mesh.geometry.setAttribute('iC', (this.B = new THREE.InstancedBufferAttribute(this.b, 3)));
    this.cap = cap;
    this.dirty();
    this.mesh.renderOrder = 6;
    return this.mesh;
  }
  dirty() {
    if (!this.mesh) return;
    let n = 0;
    for (const f of this.list) {
      if (!f.on || n >= this.cap) continue;
      this.a.set([f.x, f.y, f.z, f.size], n * 4);
      this.b.set(f.color, n * 3);
      n++;
    }
    this.mesh.geometry.instanceCount = n;
    this.A.needsUpdate = this.B.needsUpdate = true;
  }
}
/** Soft additive discs that face the camera (light halos) or lie flat (pools of light) */
export class Glows {
  constructor() {
    this.list = [];
  }
  add(x, y, z, size, color, k = 0.4, { flat = false, pulse = 0.08 } = {}) {
    const g = { x, y, z, size, color, k, flat, pulse };
    this.list.push(g);
    if (this.mesh) this.dirty();
    return g;
  }
  build() {
    const cap = (this.cap = this.list.length + 24);
    this.a = new Float32Array(cap * 4);
    this.b = new Float32Array(cap * 4);
    this.d = new Float32Array(cap * 2);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime },
      vertexShader: `attribute vec4 iP; attribute vec4 iC; attribute vec2 iF; varying vec2 vU; varying vec4 vC; uniform float uTime; void main(){ vU = uv * 2. - 1.; vC = iC; vC.a *= 1. + iF.y * (sin(uTime * 7. + iP.x * 3.) * .6 + sin(uTime * 17. + iP.z * 5.) * .4); vec3 w; if (iF.x > .5) w = iP.xyz + vec3(position.x, 0., -position.y) * iP.w; else { vec4 v = viewMatrix * vec4(iP.xyz, 1.); v.xy += position.xy * iP.w; v.xyz *= 1. - .6 / max(1.2, -v.z); gl_Position = projectionMatrix * v; vC.a *= exp(v.z * .012); return; } vec4 v = viewMatrix * vec4(w, 1.); vC.a *= exp(v.z * .012); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; void main(){ float d = dot(vU, vU); if (d > 1.) discard; float a = (1. - d); a *= a * a; gl_FragColor = vec4(vC.rgb * a * vC.a, 1.); ${TM} }`,
    });
    this.mesh = inst(new THREE.PlaneGeometry(1, 1), m, 0);
    const g = this.mesh.geometry;
    g.setAttribute('iP', (this.A = new THREE.InstancedBufferAttribute(this.a, 4)));
    g.setAttribute('iC', (this.B = new THREE.InstancedBufferAttribute(this.b, 4)));
    g.setAttribute('iF', (this.F = new THREE.InstancedBufferAttribute(this.d, 2)));
    this.mesh.renderOrder = 5;
    this.dirty();
    return this.mesh;
  }
  dirty() {
    if (!this.mesh) return;
    let n = 0;
    for (const g of this.list) {
      if (g.k <= 0 || n >= this.cap) continue;
      this.a.set([g.x, g.y, g.z, g.size], n * 4);
      this.b.set([...g.color, g.k], n * 4);
      this.d.set([g.flat ? 1 : 0, g.pulse], n * 2);
      n++;
    }
    this.mesh.geometry.instanceCount = n;
    this.A.needsUpdate = this.B.needsUpdate = this.F.needsUpdate = true;
  }
}
/** Slanted light shaft: crossed soft quads. Returns Mesh; many shafts merge. list: [{top:V3,bottom:V3,w0,w1,color,k}] */
export function createShafts(list) {
  const p = [],
    u = [],
    c = [];
  for (const s of list) {
    const dir = s.bottom.clone().sub(s.top),
      n = 4;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * i) / n,
        x = Math.cos(a),
        z = Math.sin(a);
      const q = (e, w, t) => [e.x + x * w * t, e.y, e.z + z * w * t];
      const A = q(s.top, s.w0, -0.5),
        B = q(s.top, s.w0, 0.5),
        C = q(s.bottom, s.w1, 0.5),
        D = q(s.bottom, s.w1, -0.5);
      p.push(...A, ...D, ...C, ...A, ...C, ...B);
      u.push(0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1);
      for (let k = 0; k < 6; k++) c.push(s.color[0] * s.k, s.color[1] * s.k, s.color[2] * s.k);
    }
    void dir;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: { uTime: U.uTime, uNoise: U.uNoise },
      vertexShader:
        'varying vec2 vU; varying vec3 vC, vW; void main(){ vU = uv; vC = color; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime; uniform sampler2D uNoise; varying vec2 vU; varying vec3 vC, vW; void main(){ float x = abs(vU.x - .5) * 2.; float a = pow(1. - x, 1.6) * smoothstep(0., .22, vU.y) * (.35 + .65 * vU.y); float n = texture2D(uNoise, vec2(vU.x * .7 + vW.x * .03 + uTime * .012, vU.y * .22 + uTime * .02)).r; a *= .55 + n * .9; float near = smoothstep(1., 7., distance(cameraPosition, vW)); gl_FragColor = vec4(vC * a * near, 1.); ${TM} }`,
    }),
  );
  m.userData.noCollide = true;
  m.renderOrder = 7;
  m.frustumCulled = false;
  return m;
}
/** Dust motes that live in a box around the camera and wrap, tinted by the light volume */
export function createMotes(vol, n = 420, span = 26) {
  const R = rng(77),
    p = new Float32Array(n * 3),
    s = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    p.set([R(), R(), R()], i * 3);
    s.set([R(), R()], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...vol.uniforms, uTime: U.uTime, uSpan: { value: span }, uH: { value: 1 } },
      vertexShader: `precision highp sampler3D; uniform sampler3D uLV; uniform vec3 uLVmin, uLVinv; uniform float uTime, uSpan, uH; attribute vec2 aS; varying vec3 vC; void main(){ vec3 o = position * uSpan + vec3(sin(uTime * .21 + aS.x * 40.), uTime * (.08 + aS.y * .22), cos(uTime * .17 + aS.y * 40.)) * vec3(1.4, 1., 1.4); vec3 c = cameraPosition; vec3 w = mod(o - c + uSpan * .5, uSpan) - uSpan * .5 + c; vec4 v = viewMatrix * vec4(w, 1.); float d = -v.z; vec3 l = texture(uLV, (w - uLVmin) * uLVinv).rgb; float tw = .55 + .45 * sin(uTime * (1. + aS.x * 2.) + aS.y * 50.); vC = (l * .32 + vec3(.02, .05, .06)) * tw * smoothstep(1.5, 4., d) * smoothstep(uSpan * .5, uSpan * .3, d); gl_Position = projectionMatrix * v; gl_PointSize = clamp((.028 + aS.x * .05) * uH * projectionMatrix[1][1] / max(d, .5), 1., 9.); }`,
      fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * smoothstep(1., .1, d), 1.); ${TM} }`,
    }),
  );
  m.frustumCulled = false;
  m.userData.noCollide = true;
  m.renderOrder = 8;
  m.onBeforeRender = r => {
    m.material.uniforms.uH.value = r.getDrawingBufferSize(_v2).y * 0.5;
  };
  return m;
}
const _v2 = new THREE.Vector2();
/** Rolling luminous mist filling a chasm: stacked noise sheets. */
export function createMist({ x, z, y, w, d, color, layers = 5, step = 1.6, round = false, k = 0.5, scale = 0.045 }) {
  const p = [],
    u = [],
    l = [];
  for (let i = 0; i < layers; i++) {
    const Y = y - i * step;
    p.push(
      x - w / 2,
      Y,
      z - d / 2,
      x - w / 2,
      Y,
      z + d / 2,
      x + w / 2,
      Y,
      z + d / 2,
      x - w / 2,
      Y,
      z - d / 2,
      x + w / 2,
      Y,
      z + d / 2,
      x + w / 2,
      Y,
      z - d / 2,
    );
    u.push(-1, -1, -1, 1, 1, 1, -1, -1, 1, 1, 1, -1);
    for (let q = 0; q < 6; q++) l.push(i / Math.max(1, layers - 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('aL', new THREE.Float32BufferAttribute(l, 1));
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: U.uTime,
        uNoise: U.uNoise,
        uC: { value: new THREE.Color(...color) },
        uK: { value: k },
        uS: { value: scale },
        uR: { value: round ? 1 : 0 },
      },
      vertexShader:
        'attribute float aL; varying float vL; varying vec2 vU; varying vec3 vW; void main(){ vL = aL; vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime, uK, uS, uR; uniform vec3 uC; uniform sampler2D uNoise; varying float vL; varying vec2 vU; varying vec3 vW; void main(){ vec2 q = vW.xz * uS; float t = uTime * .02; float a = texture2D(uNoise, q + vec2(t, t * .6) + vL * .37).r, b = texture2D(uNoise, q * 2.1 - vec2(t * 1.4, -t) + vL * .71).r; float n = smoothstep(.32, .8, a * .65 + b * .45); float e = uR > .5 ? smoothstep(1., .72, length(vU)) : smoothstep(1., .85, abs(vU.x)) * smoothstep(1., .85, abs(vU.y)); vec3 c = uC * (.35 + 1.1 * n * (1. - .3 * vL)); gl_FragColor = vec4(c, e * uK * (.25 + .75 * n + vL * .5)); ${TM} }`,
    }),
  );
  m.userData.noCollide = true;
  m.renderOrder = 3;
  return m;
}
