// OWNER: graphics. Sky dome, painted cumulus, aurora, the Murk, distant islands, drifting cloud puffs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, rng, lerp } from '../core/ctx.js';
import { U } from './materials.js';
import { FOG, FOG_PARS } from './chunks.js';

// ---------------------------------------------------------------- cloud painting: hundreds of shaded puffs stamped once into a texture
const PUFF_VS = `attribute vec4 aP; attribute vec4 aQ; varying vec2 vC; varying vec4 vQ; varying vec2 vS; uniform vec2 uAspect; void main(){ vC = position.xy; vQ = aQ; vec2 p = aP.xy + position.xy * aP.zw; vS = p * vec2(uAspect.x / uAspect.y, 1.); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const PUFF_FS = `precision highp float; varying vec2 vC; varying vec4 vQ; varying vec2 vS; uniform sampler2D uNoise;
void main(){ vec4 n = texture2D(uNoise, vS * 1.7 + vQ.x), m = texture2D(uNoise, vS * 5.3 + vQ.x * 3.); vec2 c = vC + (vec2(n.r, n.g) - .5) * .5 + (vec2(m.g, m.r) - .5) * .22; float r = length(c); float a = 1. - smoothstep(.72, .92, r); a *= smoothstep(vQ.z - .01, vQ.z + .045, vS.y + (n.r - .5) * .05); if (a < .004) discard;
 vec3 N = vec3(c / .92, sqrt(max(0., 1. - r * r))); N = normalize(N + vec3(m.r - .5, m.g - .5, 0.) * .5); float lo = clamp(vQ.y, 0., 1.);
 float l1 = dot(N, normalize(vec3(.62, .62, .42))) * .5 + .5, l2 = dot(N, normalize(vec3(-.62, .62, .42))) * .5 + .5; float ao = mix(.45, 1., lo) * mix(.78, 1., smoothstep(-.9, .5, N.y));
 l1 = smoothstep(.3, .92, l1) * ao; l2 = smoothstep(.3, .92, l2) * ao; float rim = smoothstep(.5, .9, r) * smoothstep(0., .6, N.y); gl_FragColor = vec4(vec3(l1, l2, rim) * a, a); }`;
function cumulus(out, r, cx, base, w, h, asp) {
  // cx, base, w, h in texture units (v); asp converts v -> u
  const n = Math.round(26 + 46 * w * 2),
    L = [];
  const lobes = Array.from({ length: 3 }, () => [r.range(-0.7, 0.7), r.range(0.55, 1), r.range(0.25, 0.55)]);
  for (let i = 0; i < n; i++) {
    const x = r.range(-1, 1);
    let env = 0.22 * (1 - x * x);
    for (const [lx, lh, lw] of lobes) env = Math.max(env, lh * Math.exp(-(((x - lx) / lw) ** 2)));
    env *= Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 3));
    const k = Math.pow(r(), 0.75),
      y = env * k,
      R = lerp(0.3, 0.15, y) * r.range(0.75, 1.25) * Math.min(w, h * 1.4);
    L.push([cx + x * w * asp, base + R * 0.35 + y * h, R, y]);
  }
  L.sort((a, b) => b[3] - a[3]);
  const s = r() * 7;
  for (const [x, y, R, k] of L)
    for (const o of [-1, 0, 1]) {
      if (x + o + R * asp < 0 || x + o - R * asp > 1) continue;
      out.push(x + o, y, R * asp * 1.12, R, s, 0.25 + k * 1.1, base, 0);
    }
}
function stamp(list, w, h) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const b = new THREE.InstancedInterleavedBuffer(new Float32Array(list), 8);
  g.setAttribute('aP', new THREE.InterleavedBufferAttribute(b, 4, 0));
  g.setAttribute('aQ', new THREE.InterleavedBufferAttribute(b, 4, 4));
  g.instanceCount = list.length / 8;
  const m = new THREE.ShaderMaterial({
    vertexShader: PUFF_VS,
    fragmentShader: PUFF_FS,
    uniforms: { uNoise: U.uNoise, uAspect: { value: new THREE.Vector2(w, h) } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide,
  });
  const me = new THREE.Mesh(g, m);
  me.frustumCulled = false;
  const sc = new THREE.Scene();
  sc.add(me);
  const rt = new THREE.WebGLRenderTarget(w, h, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping,
  });
  const r = G.renderer,
    old = r.getRenderTarget(),
    cc = r.getClearColor(new THREE.Color()),
    ca = r.getClearAlpha(),
    au = r.autoClear;
  r.autoClear = true;
  r.setClearColor(0, 0);
  r.setRenderTarget(rt);
  r.render(sc, new THREE.Camera());
  r.setRenderTarget(old);
  r.setClearColor(cc, ca);
  r.autoClear = au;
  g.dispose();
  m.dispose();
  return rt.texture;
}
let pano = null,
  sprites = null;
/** 4096x1024: lower half = far bank low on the horizon, upper half = big near towers. Channels: light from one side, from the other, rim, coverage (premultiplied) */
function cloudPanorama() {
  if (pano) return pano;
  const r = rng(77),
    out = [],
    asp = 1024 / 4096;
  for (let i = 0; i < 26; i++)
    cumulus(
      out,
      r,
      (i + r.range(-0.3, 0.3)) / 26,
      0.015 + r.range(0, 0.05),
      r.range(0.1, 0.24),
      r.range(0.05, 0.15),
      asp,
    ); // far bank, v 0...5
  for (let i = 0; i < 8; i++)
    cumulus(
      out,
      r,
      (i + r.range(-0.3, 0.3)) / 8,
      0.53 + r.range(0, 0.06),
      r.range(0.13, 0.27),
      r.range(0.1, 0.24),
      asp,
    ); // near towers, v .5..1
  for (let i = 0; i < 10; i++)
    cumulus(out, r, r(), 0.7 + r.range(0, 0.18), r.range(0.05, 0.11), r.range(0.022, 0.045), asp);
  return (pano = stamp(out, 4096, 1024));
}
function cloudSprites() {
  if (sprites) return sprites;
  const r = rng(78),
    out = [];
  for (let i = 0; i < 4; i++) cumulus(out, r, (i + 0.5) / 4, 0.16, 0.36, r.range(0.4, 0.62), 0.25);
  return (sprites = stamp(out, 2048, 512));
}

// ---------------------------------------------------------------- dome
export const SKY = {
  top: new THREE.Color(),
  mid: new THREE.Color(),
  low: new THREE.Color(),
  below: new THREE.Color(),
  sun: new THREE.Color(),
  cloudLit: new THREE.Color(),
  cloudShade: new THREE.Color(),
  aurora: new THREE.Color(),
  amt: new THREE.Vector4() /* clouds, stars, aurora, storm */,
};
export function createSky() {
  const u = {};
  for (const k in SKY) u['s_' + k] = { value: SKY[k] };
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { ...u, uTime: U.uTime, uSunDir: U.uSunDir, uNoise: U.uNoise, uPano: { value: cloudPanorama() } },
    vertexShader:
      'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; gl_Position.z *= .99999; }',
    fragmentShader: /* glsl */ `varying vec3 vD; uniform vec3 s_top, s_mid, s_low, s_below, s_sun, s_cloudLit, s_cloudShade, s_aurora, uSunDir; uniform vec4 s_amt; uniform float uTime; uniform sampler2D uNoise, uPano;
    float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    void main(){ vec3 d = normalize(vD); float e = d.y, sd = max(dot(d, uSunDir), 0.); vec3 c = mix(s_low, s_mid, smoothstep(0., .3, e)); c = mix(c, s_top, smoothstep(.12, .82, e));
      float az = atan(d.z, d.x) / 6.28318, wob = textureLod(uNoise, vec2(az * 9., e * 7.), 0.).g - .5;
      if (s_amt.y > 0.) { vec3 q = d * 150., f = floor(q); float s = h31(f); vec3 o = vec3(h31(f + 3.), h31(f + 7.), h31(f + 11.)) * .6 + .2; float tw = .6 + .4 * sin(uTime * (1. + 3. * s) + s * 90.); c += step(.985, s) * smoothstep(.22, 0., length(q - f - o)) * tw * s_amt.y * smoothstep(-.02, .3, e) * mix(vec3(.7, .85, 1.6), vec3(1.6, 1.2, .9), h31(f + 19.)) * 1.6;
        float mw = smoothstep(.35, .8, textureLod(uNoise, d.xz * .5 + d.y * .3, 0.).r) * smoothstep(.55, .1, abs(dot(d, normalize(vec3(.5, .35, -.8))))); c += mw * s_amt.y * s_aurora * .16; }
      if (s_amt.z > 0.) { float t = uTime * .012; vec3 au = vec3(0.); for (int i = 0; i < 3; i++) { float fi = float(i), x = az * (3. + fi) + fi * .37; float w = textureLod(uNoise, vec2(x * .5 + t * (1. + fi * .4), .13 + fi * .21), 0.).r; float base = .16 + fi * .1 + (w - .5) * .34; float ray = textureLod(uNoise, vec2(x * 3.2 + w * .6 + t * 2., .5 + fi * .3), 0.).r; float k = smoothstep(base, base + .035, e) * exp(-(e - base) * (4.5 + 3. * ray)) * (.35 + ray * 1.1); au += k * mix(s_aurora, s_aurora.brg, clamp((e - base) * 2.4, 0., 1.)); } c += au * s_amt.z; }
      c += s_sun * (smoothstep(.9992, .99965, sd) * 9. + pow(sd, 380.) * 1.4 + pow(sd, 28.) * .3 + pow(sd, 5.) * .13);
      if (s_amt.x > 0.) {
        float side = clamp(.5 + sin((atan(d.z, d.x) - atan(uSunDir.z, uSunDir.x))) * -.9, 0., 1.);
        float cir = textureLod(uNoise, d.xz / (e + .22) * .11 + uTime * .0006, 0.).r * .6 + textureLod(uNoise, d.zx / (e + .22) * vec2(.52, .2) + uTime * .001, 0.).b * .4; c = mix(c, mix(s_cloudShade, s_cloudLit, .7), smoothstep(.56, .9, cir) * smoothstep(.1, .5, e) * .3 * s_amt.x);
        for (int i = 0; i < 2; i++) { float fi = float(i), el = i == 0 ? (e + .015) / .5 : (e + .02) / .82; vec2 uv = vec2(az + uTime * (i == 0 ? .00012 : .0003) + fi * .13, clamp(el, .0, .985) * .5 + fi * .5); uv += (vec2(wob, textureLod(uNoise, vec2(az * 23., e * 17.), 0.).r - .5) * vec2(.0016, .007)); if (el < 0. || el > .985) continue; vec4 k = textureLod(uPano, uv, 0.); if (k.a < .004) continue; vec3 v = k.rgb / k.a; float l = mix(v.g, v.r, side); float hz = i == 0 ? .5 : .16;
          vec3 cc = mix(s_cloudShade, s_cloudLit, l); cc += s_sun * (v.b * (.1 + pow(sd, 4.) * 1.1) + pow(sd, 10.) * .2); cc = mix(cc, mix(s_low, s_mid, .25), hz * (1. - smoothstep(.0, i == 0 ? .3 : .22, e))); c = mix(c, cc, k.a * s_amt.x); }
      }
      if (s_amt.w > 0.) { vec2 q = d.xz / (abs(e) + .28); float a = uTime * .015; q += (texture2D(uNoise, q * .06 + a).rg - .5) * 2.4; float n = texture2D(uNoise, q * .1 - a).g * .6 + texture2D(uNoise, q * .27 + a * 1.4).r * .4; float fl = pow(max(0., sin(uTime * .9 + n * 8.) * sin(uTime * 2.3)), 12.); c = mix(c, mix(s_cloudShade, s_cloudLit, smoothstep(.35, .85, n)), smoothstep(.25, .7, n) * s_amt.w * smoothstep(-.1, .25, e)); c += s_aurora * smoothstep(.62, .9, n) * (.5 + 3. * fl) * s_amt.w * smoothstep(0., .3, e); }
      c = mix(c, s_below, smoothstep(.015, -.09, e)); gl_FragColor = vec4(c, 1.); }`,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 900;
  mesh.name = 'sky';
  mesh.userData.noCollide = true;
  mesh.raycast = () => {};
  return mesh;
}

// ---------------------------------------------------------------- the Murk
/** Endless violet cloud-sea at height level. Follows the camera. Colours come from the lighting preset but can be overridden. */
export function createMurk({
  level = -24,
  radius = 700,
  deep = 0x2c2562,
  body = 0x4a3f94,
  lit = 0x9c93d6,
  glow = 0xa65fd0,
  height = 7,
} = {}) {
  const rings = 56,
    seg = 72,
    pos = [],
    idx = [];
  for (let i = 0; i <= rings; i++) {
    const r = radius * Math.pow(i / rings, 2.1);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      if (i < rings) {
        const p = i * seg + j,
          q = i * seg + ((j + 1) % seg);
        idx.push(p, q, p + seg, q, q + seg, p + seg);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const col = c => ({ value: new THREE.Color(c) });
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTime: U.uTime,
      uNoise: U.uNoise,
      uSunDir: U.uSunDir,
      uSunColor: U.uSunColor,
      uH: { value: height },
      uR: { value: radius },
      uDeep: col(deep),
      uBody: col(body),
      uLit: col(lit),
      uGlow: col(glow),
      s_low: { value: SKY.low },
      s_below: { value: SKY.below },
    },
    vertexShader: `uniform float uTime, uH, uR; uniform sampler2D uNoise; varying vec3 vW; varying float vFar; float hm(vec2 p){ vec2 q = p + (textureLod(uNoise, p * .0024 + uTime * .001, 0.).rg - .5) * 26.; return textureLod(uNoise, q * .0034 - uTime * vec2(.0016, .0008), 0.).g; }
      void main(){ vec3 p = position; p.xz += cameraPosition.xz; vec4 w = modelMatrix * vec4(p.x, 0., p.z, 1.); vFar = length(position.xz) / uR; w.y += (hm(w.xz) - .55) * uH * 1.6 * (1. - smoothstep(.3, .8, vFar)); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uTime, uH, uR; uniform sampler2D uNoise; uniform vec3 uSunDir, uSunColor, uDeep, uBody, uLit, uGlow, s_low, s_below; varying vec3 vW; varying float vFar;
      float hm(vec2 p, out vec2 q){ q = p + (texture2D(uNoise, p * .0024 + uTime * .001).rg - .5) * 26.; float a = texture2D(uNoise, q * .0034 - uTime * vec2(.0016, .0008)).g, b = texture2D(uNoise, q * .0105 + uTime * vec2(.002, -.0014)).g; return a * .74 + b * .2 + texture2D(uNoise, q * .031 - uTime * .003).r * .06; }
      void main(){ vec3 V = normalize(vW - cameraPosition); float dist = length(vW - cameraPosition); vec2 p = vW.xz, q, qq; float h = hm(p, q); p += V.xz / max(-V.y, .35) * uH * .5 * (.7 - h); h = hm(p, q); float e = 5.; vec2 dh = vec2(hm(p + vec2(e, 0.), qq) - h, hm(p + vec2(0., e), qq) - h); vec3 N = normalize(vec3(-dh.x * uH * 3.4, e, -dh.y * uH * 3.4));
        float l = smoothstep(0., 1., clamp(dot(N, uSunDir) * .6 + .4, 0., 1.)), hs = smoothstep(.2, .85, h); vec3 c = mix(uDeep, uBody, hs); c = mix(c, uLit * mix(vec3(1.), uSunColor, .35), hs * l * .42); c *= .86 + .22 * l;
        float cell = texture2D(uNoise, q * .0011 + uTime * .0004).r, pulse = .5 + .5 * sin(uTime * .22 + cell * 24.); c += uGlow * smoothstep(.68, .86, cell) * smoothstep(.75, .3, h) * pulse * .3;
        float hz = 1. - exp(-dist * dist / (uR * uR * .075)); vec3 haze = mix(s_below, s_low, .45); haze = mix(vec3(dot(haze, vec3(.3, .59, .11))), haze, .72); c = mix(c, haze, max(hz * .94, smoothstep(.55, .95, vFar))); gl_FragColor = vec4(c, 1.); }`,
  });
  const me = new THREE.Mesh(g, m);
  me.position.y = level;
  me.frustumCulled = false;
  me.renderOrder = 800;
  me.userData.noCollide = true;
  me.name = 'murk';
  me.update = () => {};
  return me;
}

// ---------------------------------------------------------------- distant islands
/** Silhouettes of other sky islands, in one draw call, bobbing slowly. */
export function createDistantIslands({ seed = 3, count = 14, radius = 260, level = 0, spread = 1.9 } = {}) {
  const r = rng(seed),
    parts = [],
    C = new THREE.Color(),
    v = new THREE.Vector3();
  const paint = (g, f, id) => {
    const p = g.attributes.position,
      c = new Float32Array(p.count * 3),
      b = new Float32Array(p.count).fill(id);
    for (let i = 0; i < p.count; i++) {
      f(C, v.fromBufferAttribute(p, i));
      c.set([C.r, C.g, C.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aId', new THREE.BufferAttribute(b, 1));
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'color', 'aId'].includes(k)) g.deleteAttribute(k);
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  const grass = new THREE.Color(0x6db53c),
    grass2 = new THREE.Color(0xa8dc52),
    rock = new THREE.Color(0xd0a583),
    rock2 = new THREE.Color(0x7a5a78);
  for (let n = 0; n < count; n++) {
    const a = ((n + r.range(-0.3, 0.3)) / count) * Math.PI * 2,
      R = radius * (1 + r() ** 1.3 * (spread - 1)),
      s = r.range(12, 34) * (R / radius) ** 0.7,
      x = Math.cos(a) * R,
      z = Math.sin(a) * R,
      y = level + r.range(-0.02, 0.24) * R,
      id = r() * 50,
      seg = 14,
      sx = r.range(1, 1.7),
      rot = r() * 3;
    const rad = Array.from({ length: seg }, (_, i) => 1 + 0.22 * Math.sin(i * 2.1 + n) + r.range(-0.14, 0.14)),
      prof = [
        [0, 0.1],
        [0.55, 0.16],
        [0.92, 0.04],
        [1, -0.06],
        [0.9, -0.24],
        [0.94, -0.34],
        [0.66, -0.62],
        [0.6, -0.8],
        [0.34, -1.12],
        [0.16, -1.5],
        [0, -1.9],
      ],
      P = [],
      I = [];
    prof.forEach(([k, h], j) => {
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * 6.283,
          q = k * rad[i] * s * (j > 4 ? 1 + 0.16 * Math.sin(i * 1.7 + j * 2) : 1);
        P.push(Math.cos(t) * q * sx, h * s + (j < 3 ? Math.sin(t * 2 + n) * 0.03 * s : 0), Math.sin(t) * q);
      }
    });
    for (let j = 0; j < prof.length - 1; j++)
      for (let i = 0; i < seg; i++) {
        const p = j * seg + i,
          q = j * seg + ((i + 1) % seg);
        I.push(p, q, p + seg, q, q + seg, p + seg);
      }
    const M = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z);
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g = g.toNonIndexed();
    g.computeVertexNormals();
    g.applyMatrix4(M);
    paint(
      g,
      (c, q) => {
        const h = (q.y - y) / s;
        if (h > -0.03) c.lerpColors(grass, grass2, Math.min(1, Math.max(0, h * 6)));
        else c.lerpColors(rock, rock2, Math.min(1, -h * 0.9));
      },
      id,
    );
    const top = (px, pz) => new THREE.Vector3(px * s * sx, s * 0.1, pz * s).applyMatrix4(M);
    const trees = r.int(3, 8);
    for (let i = 0; i < trees; i++) {
      const t = r() * 6.283,
        d = r.range(0.1, 0.72),
        p = top(Math.cos(t) * d, Math.sin(t) * d),
        k = s * r.range(0.1, 0.2),
        pink = r() < 0.2;
      const b = new THREE.IcosahedronGeometry(k, 1);
      b.scale(1, r.range(0.8, 1.3), 1);
      b.translate(p.x, p.y + k * 0.8, p.z);
      paint(b, c => c.set(pink ? 0xf0a0b8 : 0x4f9440), id);
    }
    for (let i = 0; i < 4; i++) {
      const t = r() * 6.283,
        d = r.range(0.35, 0.7),
        k = s * r.range(0.16, 0.3),
        h = s * r.range(0.5, 0.95),
        p = new THREE.Vector3(Math.cos(t) * d * s * sx, -s * 0.5, Math.sin(t) * d * s).applyMatrix4(M),
        c = new THREE.ConeGeometry(k, h, 5);
      c.rotateX(Math.PI);
      c.translate(p.x, p.y - h * 0.3, p.z);
      paint(c.toNonIndexed(), (C, q) => C.lerpColors(rock, rock2, Math.min(1, ((y - q.y) / s) * 0.9)), id);
    }
    if (r() < 0.45) {
      const h = s * r.range(0.25, 0.5),
        p = top(r.range(-0.2, 0.2), r.range(-0.2, 0.2));
      const t = new THREE.CylinderGeometry(s * 0.045, s * 0.06, h, 6);
      t.translate(p.x, p.y + h / 2, p.z);
      paint(t, c => c.set(0xb9a99a), id);
      const t2 = new THREE.ConeGeometry(s * 0.08, h * 0.5, 6);
      t2.translate(p.x, p.y + h * 1.25, p.z);
      paint(t2, c => c.set(0x3e78c8), id);
    }
    if (r() < 0.5) {
      const t = r() * 6.283,
        h = s * 2.2,
        p = new THREE.Vector3(Math.cos(t) * s * sx * 0.98, 0, Math.sin(t) * s * 0.98).applyMatrix4(M),
        w = new THREE.CylinderGeometry(s * 0.05, s * 0.09, h, 5, 1, true);
      w.translate(p.x, p.y - h / 2, p.z);
      paint(w, c => c.set(0xf4fbff).multiplyScalar(1.4), id);
    }
  }
  for (const p of parts) p.computeVertexNormals();
  const g = mergeGeometries(parts);
  g.computeBoundingSphere();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader =
      'attribute float aId; uniform float uTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.y += sin(uTime * .16 + aId) * 1.6;',
      );
  };
  m.customProgramCacheKey = () => 'islands';
  const me = new THREE.Mesh(g, m);
  me.userData.noCollide = true;
  me.name = 'distantIslands';
  me.update = () => {};
  return me;
}

// ---------------------------------------------------------------- drifting cloud puffs
/** Billboard cumulus drifting on the wind inside a ring. y: [min,max], size: [min,max], inner: keep-clear radius. One draw call. */
export function createClouds({
  seed = 5,
  count = 26,
  radius = 190,
  inner = 60,
  y = [-14, 34],
  size = [14, 34],
  opacity = 0.92,
  center = [0, 0],
  speed = 1,
} = {}) {
  const r = rng(seed),
    g = new THREE.InstancedBufferGeometry();
  g.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, -1, 0.5, 0]), 3),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const it = [];
  for (let i = 0; i < count; i++) {
    const a = r() * 6.283,
      d = Math.sqrt(r.range((inner / radius) ** 2, 1)) * radius;
    it.push({
      x: Math.cos(a) * d,
      z: Math.sin(a) * d,
      y: r.range(...y),
      s: r.range(...size),
      k: r.int(0, 3),
      v: r.range(0.5, 1.3) * 1.1,
      f: r() < 0.5 ? -1 : 1,
      d: 0,
    });
  }
  const A = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4),
    B = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
  A.setUsage(THREE.DynamicDrawUsage);
  B.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aP', A);
  g.setAttribute('aK', B);
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    uniforms: {
      uTex: { value: cloudSprites() },
      uNoise: U.uNoise,
      uTime: U.uTime,
      uSunDir: U.uSunDir,
      uOp: { value: opacity },
      s_cloudLit: { value: SKY.cloudLit },
      s_cloudShade: { value: SKY.cloudShade },
      s_low: { value: SKY.low },
      s_sun: { value: SKY.sun },
      houseFog: { value: FOG },
      uFogD: { value: 0 },
    },
    vertexShader: `attribute vec4 aP; attribute vec2 aK; varying vec2 vU; varying float vK, vSide, vN; varying vec3 vR; uniform vec3 uSunDir; void main(){ vec3 c = (modelMatrix * vec4(aP.xyz, 1.)).xyz; vec3 f = c - cameraPosition; float d = length(f); vec3 rt = normalize(vec3(-f.z, 0., f.x)); vec3 up = normalize(mix(vec3(0., 1., 0.), cross(rt, f / d), .6)); vec3 w = c + rt * position.x * aP.w * aK.y + up * position.y * aP.w; vU = position.xy * vec2(.5, 1.) + .5; vK = aK.x; vSide = clamp(.5 + dot(rt, uSunDir) * aK.y * 1.2, 0., 1.); vN = smoothstep(6., 26., d - aP.w * .4); vR = w - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `uniform sampler2D uTex, uNoise; uniform float uOp, uFogD, uTime; uniform vec3 s_cloudLit, s_cloudShade, s_low, s_sun, uSunDir; varying vec2 vU; varying float vK, vSide, vN; varying vec3 vR; ${FOG_PARS}
      void main(){ vec2 u = vU + (texture2D(uNoise, vU * .7 + vK * .3 + uTime * .006).rg - .5) * .035; u = clamp(u, .004, .996); vec4 k = texture2D(uTex, vec2((u.x + vK) * .25, u.y)); if (k.a < .01) discard; vec3 v = k.rgb / k.a; vec3 c = mix(s_cloudShade, s_cloudLit, mix(v.g, v.r, vSide)); c += s_sun * v.b * (.12 + .9 * pow(max(dot(normalize(vR), uSunDir), 0.), 5.)); c = houseFogMix(c, vR * .8, s_low, uFogD); float a = k.a * uOp * vN; gl_FragColor = vec4(c * a, a); }`,
  });
  const me = new THREE.Mesh(g, m);
  me.frustumCulled = false;
  me.userData.noCollide = true;
  me.position.set(center[0], 0, center[1]);
  me.name = 'clouds';
  const c = new THREE.Vector3();
  const put = () => {
    it.forEach((q, i) => {
      A.setXYZW(i, q.x, q.y, q.z, q.s);
      B.setXY(i, q.k, q.f);
    });
    A.needsUpdate = B.needsUpdate = true;
  };
  put();
  let last = -1;
  me.onBeforeRender = (_, scene, cam) => {
    if (G.time.now === last) return;
    const dt = last < 0 ? 0 : Math.min(0.1, G.time.now - last);
    last = G.time.now;
    m.uniforms.uFogD.value = scene.fog?.density ?? 0;
    c.setFromMatrixPosition(cam.matrixWorld).sub(me.position);
    const wx = U.uWind.value.x,
      wz = U.uWind.value.z;
    for (const q of it) {
      q.x += wx * q.v * dt * speed;
      q.z += wz * q.v * dt * speed;
      if (q.x * q.x + q.z * q.z > radius * radius * 1.05) {
        q.x *= -0.97;
        q.z *= -0.97;
      }
      q.d = (q.x - c.x) ** 2 + (q.y - c.y) ** 2 + (q.z - c.z) ** 2;
    }
    it.sort((a, b) => b.d - a.d);
    put();
  };
  me.update = () => {};
  return me;
}
