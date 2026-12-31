// OWNER: graphics. The house shader: brushy albedo, rim light, grounded base shading, hit flash and burn-away dissolve on MeshStandardMaterial.
import * as THREE from 'three';
import './chunks.js';
import { noiseTexture } from './paint.js';
export const U = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(0.8, 0.35, 1) },
  uPlayer: { value: new THREE.Vector3(0, -999, 0) },
  uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() },
  uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
  uRim: { value: new THREE.Color(0.6, 0.75, 1) },
  uSkyTop: { value: new THREE.Color(0.2, 0.5, 0.9) },
  uSkyLow: { value: new THREE.Color(0.7, 0.85, 0.95) },
  uLite: { value: 0 },
  uNoise: {
    get value() {
      return noiseTexture();
    },
  },
};
/** wind shared by grass, leaves, vines, cloth: xz = push, y = gust 0..1. Broad gust fronts roll along the wind direction. */
export const WIND_GLSL = /* glsl */ `
uniform float uTime; uniform vec3 uWind; uniform sampler2D uNoise;
vec3 houseWind(vec2 p) { vec2 d = normalize(uWind.xz + 1e-4); float g = textureLod(uNoise, p * .0085 - d * uTime * .052, 0.).r; g = smoothstep(.36, .74, g); float f = textureLod(uNoise, p * .045 - d * uTime * .16, 0.).r - .5; float s = uWind.y * (.45 + 1.7 * g); return vec3(d * s * (.55 + f * 1.3) + vec2(-d.y, d.x) * f * s * .7, g).xzy; }`;
const done = new WeakSet(),
  fxOf = new WeakMap();
const RIM = { char: 0.95, prop: 0.34, terrain: 0.08, foliage: 0.16 },
  BRUSH = { char: 0.17, prop: 0.34, terrain: 0, foliage: 0.2 };
/** Patch a MeshStandardMaterial in place to the house look. Idempotent. kind: 'prop'|'char'|'terrain'|'foliage'. opts: rim, brush (0..1 strengths), wet (0..1), emissive (hex) + emissiveIntensity */
export function stylize(mat, opts = {}) {
  if (Array.isArray(mat)) {
    mat.forEach(m => stylize(m, opts));
    return mat;
  }
  if (!mat || !mat.isMeshStandardMaterial || done.has(mat)) return mat;
  done.add(mat);
  mat.userData.stylized = true;
  const kind = opts.kind ?? 'prop',
    char = kind === 'char';
  if (!opts.keepRoughness && !(mat.metalness > 0.1)) {
    mat.roughness = opts.wet ? 0.82 - 0.55 * opts.wet : char ? 0.72 : 0.86;
    mat.metalness = 0;
  }
  if (opts.emissive !== undefined) {
    mat.emissive.set(opts.emissive);
    mat.emissiveIntensity = opts.emissiveIntensity ?? 1;
  }
  if (char || mat.side === THREE.DoubleSide) mat.shadowSide = THREE.BackSide;
  const own = {
    uRimAmt: { value: opts.rim ?? RIM[kind] ?? 0.3 },
    uBrush: { value: opts.brush ?? BRUSH[kind] ?? 0.3 },
    uWet: { value: opts.wet ?? 0 },
    uSpec: { value: opts.spec ?? (kind === 'terrain' && !opts.wet ? 0 : 1) },
  };
  if (char) {
    own.uFlash = { value: new THREE.Vector4(1, 1, 1, 0) };
    own.uDissolve = { value: 0 };
    own.uBurn = { value: new THREE.Color(opts.burn ?? 0xb06bff) };
    fxOf.set(mat, own);
  }
  const had = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null,
    hadKey = had ? mat.customProgramCacheKey.call(mat) : '';
  mat.onBeforeCompile = (s, r) => {
    had?.call(mat, s, r);
    patch(s, own, char);
  };
  mat.customProgramCacheKey = () => 'house3|' + (char ? 'c' : 'p') + '|' + hadKey;
  mat.needsUpdate = true;
  return mat;
}
function patch(s, own, char) {
  Object.assign(s.uniforms, own, {
    uNoise: U.uNoise,
    uSunDir: U.uSunDir,
    uSunColor: U.uSunColor,
    uRim: U.uRim,
    uLite: U.uLite,
  });
  s.vertexShader =
    'varying vec3 vBP; varying vec3 vBN; varying float vBase; attribute float aBase;\n' +
    s.vertexShader.replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>
    vec3 hs = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)), hOff = vec3(0.);
    #ifdef USE_INSTANCING
      hs *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); hOff = instanceMatrix[3].xyz * .37;
    #endif
    vBP = position * hs + hOff; vBase = aBase;
    #ifdef HAS_NORMAL
      vBN = normal;
    #else
      vBN = vec3(0., 1., 0.);
    #endif`,
    );
  s.fragmentShader =
    `uniform sampler2D uNoise; uniform vec3 uSunDir, uSunColor, uRim; uniform float uRimAmt, uBrush, uWet, uSpec, uLite; varying vec3 vBP; varying vec3 vBN; varying float vBase; ${char ? 'uniform vec4 uFlash; uniform float uDissolve; uniform vec3 uBurn; float hBurn = 0.;' : ''}\n` +
    s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
    { vec3 an = abs(vBN); vec3 px = dFdx(vBP), py = dFdy(vBP); vec2 q, qx, qy; if (an.y > an.x && an.y > an.z) { q = vBP.xz; qx = px.xz; qy = py.xz; } else if (an.x > an.z) { q = vBP.zy; qx = px.zy; qy = py.zy; } else { q = vBP.xy; qx = px.xy; qy = py.xy; }
      ${char ? 'const float hk = .34;' : 'const float hk = .115;'} vec4 n1 = textureGrad(uNoise, q * hk, qx * hk, qy * hk); float n2 = uLite > .5 ? n1.r : textureGrad(uNoise, q.yx * hk * .27 + .31, qx.yx * hk * .27, qy.yx * hk * .27).r;
      float tone = (n1.b - .5) * 1.1 + (n2 - .5) * .9; diffuseColor.rgb *= 1. + tone * uBrush; diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.9, .95, 1.1), vec3(1.07, 1.01, .92), clamp(tone + .5, 0., 1.)), uBrush * 1.6);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.5, .5, .66), vBase * vBase * .8); diffuseColor.rgb *= 1. - .35 * uWet;
      ${char ? 'if (uDissolve > 0.) { float dn = n1.g * .55 + n1.r * .45 - uDissolve * 1.12 + .06; if (dn < 0.) discard; hBurn = 1. - smoothstep(0., .09, dn); diffuseColor.rgb *= 1. - .8 * (1. - smoothstep(.05, .2, dn)); }' : ''} }`,
      )
      .replace(
        '#include <aomap_fragment>',
        '#include <aomap_fragment>\n reflectedLight.directSpecular *= uSpec; reflectedLight.indirectSpecular *= uSpec;',
      )
      .replace(
        '#include <opaque_fragment>',
        `{ vec3 V = normalize(vViewPosition), sv = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz); float nv = saturate(dot(normal, V)), up = dot(normal, viewMatrix[1].xyz); float fr = 1. - nv; fr = fr * fr * (.35 + .65 * fr); float lit = saturate(dot(reflectedLight.directDiffuse, vec3(1.2)));
      vec3 rc = uRim * (.45 + .55 * saturate(up * .7 + .5)) + uSunColor * smoothstep(-.1, .7, dot(normal, sv)) * lit * 1.3; outgoingLight += rc * fr * uRimAmt * (.22 + diffuseColor.rgb);
      ${char ? 'outgoingLight += diffuseColor.rgb * nv * nv * (.05 + .07 * uSunColor + .05 * uRim) * (1. - .5 * lit);' : ''}
      ${char ? 'outgoingLight = mix(outgoingLight, uFlash.rgb * (1.1 + .9 * fr), uFlash.a); outgoingLight += uBurn * hBurn * 5.;' : ''} }
      #include <opaque_fragment>`,
      );
}
/** Per-character effects: {flash:0..1, color:hex, dissolve:0..1, burn:hex} */
export function setCharFx(mats, { flash, color, dissolve, burn } = {}) {
  for (const m of mats) {
    const f = fxOf.get(m);
    if (f) {
      if (flash !== undefined) {
        if (color !== undefined || flash > 0) {
          _c.set(color ?? 0xffffff);
          f.uFlash.value.set(_c.r, _c.g, _c.b, Math.min(1, flash) * 0.85);
        } else f.uFlash.value.w = 0;
      }
      if (dissolve !== undefined) f.uDissolve.value = dissolve;
      if (burn !== undefined) f.uBurn.value.set(burn);
      continue;
    }
    if (flash !== undefined && m.emissive) {
      m.emissive.set(color ?? 0xffffff);
      m.emissiveIntensity = flash;
    }
    if (dissolve !== undefined) {
      m.transparent = dissolve > 0;
      m.opacity = 1 - dissolve;
    }
  }
}
const _c = new THREE.Color();
/** Give a kit prop's geometry a painted dark-to-light lift from its foot. aBase: 1 at the floor, 0 above. Called once per prop after the kits load. */
export function bakeBase(root) {
  const b = new THREE.Box3().setFromObject(root),
    h = b.max.y - b.min.y;
  if (!(h > 0)) return;
  const v = new THREE.Vector3(),
    fall = Math.min(h * 0.55, h > 2.5 ? 1.3 : 0.5 * h);
  root.traverse(o => {
    if (!o.isMesh || o.geometry.attributes.aBase) return;
    const p = o.geometry.attributes.position,
      a = new Uint8Array(p.count);
    if (h > 0.12)
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        a[i] = 255 * Math.max(0, 1 - (v.y - b.min.y) / fall);
      }
    o.geometry.setAttribute('aBase', new THREE.BufferAttribute(a, 1, true));
  });
}
/** Ground and rock are the dearest to shade, so they are drawn after everything that hides them.
 *  Turn plain standard materials that nobody styled into the house look (called when a scene goes live). */
export function stylizeScene(scene) {
  scene.traverse(o => {
    const m = o.material;
    if (!m || !o.isMesh) return;
    if (m.userData?.ground && !o.renderOrder) o.renderOrder = 6;
    for (const x of Array.isArray(m) ? m : [m])
      if (x.isMeshStandardMaterial && !done.has(x) && !x.userData.noStylize)
        stylize(x, { kind: o.isSkinnedMesh ? 'char' : 'prop', keepRoughness: true });
  });
}
export const markStyled = m => (done.add(m), m);
