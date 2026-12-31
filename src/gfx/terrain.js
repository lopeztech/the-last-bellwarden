// OWNER: graphics. Painterly terrain. Geometry comes from the world owner with vertex attribute 'splat' (vec4: grass, dirtPath, rock, sand/snow) and normals.
import * as THREE from 'three';
import { rng } from '../core/ctx.js';
import { stylize } from './materials.js';
import { terrainTones } from './paint.js';
const tones = {
  get value() {
    return terrainTones();
  },
};
/** colour drift shared by ground and grass so that blades always sit on matching ground */
export const MACRO_GLSL =
  'float houseMacro(vec2 p){ return smoothstep(.28, .72, textureLod(uNoise, p * .0065, 0.).r * .62 + textureLod(uNoise, p * .023 + .37, 0.).r * .38); }';
const COMMON = /* glsl */ `uniform sampler2D uTones; varying vec3 vTW; varying vec3 vTN; float tH = .5;
vec3 ramp3(vec3 a, vec3 b, vec3 c, float t){ t = clamp(t, 0., 1.); return t < .5 ? mix(a, b, t * 2.) : mix(b, c, t * 2. - 1.); }
float cliffTone(vec3 p, vec3 n, float s, float strata, out float wall){ vec3 w = pow(abs(n), vec3(5.)); w /= w.x + w.y + w.z; float x = texture2D(uTones, p.zy * vec2(1., -1.) * s).b, y = texture2D(uTones, p.xz * s).b, z = texture2D(uTones, p.xy * vec2(1., -1.) * s).b; float t = x * w.x + y * w.y + z * w.z; if (uLite > .5) t = .5 + (t - .5) * .85; else { float x2 = texture2D(uTones, p.zy * vec2(1., -1.) * s * .27 + .4).b, z2 = texture2D(uTones, p.xy * vec2(1., -1.) * s * .27 + .4).b, y2 = texture2D(uTones, p.xz * s * .27 + .4).b; t = t * .6 + (x2 * w.x + y2 * w.y + z2 * w.z) * .4; } wall = 1. - w.y; if (strata > 0.) { float q = p.y * .62 + (texture2D(uNoise, p.xz * .02).r + texture2D(uNoise, (p.xz + p.y) * .06).r * .4) * 3.2; float f = fract(q); float id = fract(sin(floor(q) * 12.99) * 43758.5); t += strata * wall * ((id - .5) * .34 + smoothstep(.0, .1, f) * .16 - .2 * smoothstep(.14, 0., f) + .1 * smoothstep(.8, 1., f)); } return t; }
vec3 bumpN(vec3 n, vec3 vp, float h, float k){ vec3 sx = dFdx(vp), sy = dFdy(vp), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1); vec2 dh = clamp(vec2(dFdx(h), dFdy(h)), -.09, .09) * k; vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); return normalize(max(abs(det), 1e-6) * n - g); }`;
const VERT = `varying vec3 vTW; varying vec3 vTN;\n`;
const VERT_END = `#include <fog_vertex>\n { mat4 tm = modelMatrix;\n #ifdef USE_INSTANCING\n tm = tm * instanceMatrix;\n #endif\n vTW = (tm * vec4(transformed, 1.)).xyz; vTN = normalize(mat3(tm) * objectNormal); }`;
const cols = a => ({ value: a.map(c => new THREE.Color(c)) });
const PAL = {
  grass: [0x2f6b2b, 0x5fa238, 0x9ccb4c],
  lush: [0x1f6a3c, 0x43994a, 0x86c95a],
  dirt: [0x7a4e34, 0xb98556, 0xe2bb83],
  rock: [0x4c4559, 0x857a80, 0xc9bba8],
  sand: [0xc79a62, 0xe8c98c, 0xfff0c4],
};
/** o: {grass, lush, dirt, rock, sand : [dark, mid, light] hex, scale, strata 0..1, bump, wet} . grass drifts between 'grass' and 'lush'. */
export function createTerrainMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    u = { uTones: tones };
  for (const k in PAL) u['p_' + k] = cols(o[k] ?? PAL[k]);
  u.tScale = { value: o.scale ?? 1 };
  u.tStrata = { value: o.strata ?? 1 };
  u.tBump = { value: o.bump ?? 1 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader =
      'attribute vec4 splat; varying vec4 vSplat;\n' +
      VERT +
      s.vertexShader.replace('#include <fog_vertex>', VERT_END + '\n vSplat = splat;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n varying vec4 vSplat; uniform vec3 p_grass[3], p_lush[3], p_dirt[3], p_rock[3], p_sand[3]; uniform float tScale, tStrata, tBump;\n${COMMON}\n${MACRO_GLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      { vec3 n = normalize(vTN); vec2 p = vTW.xz * tScale; float far = smoothstep(25., 90., length(vViewPosition)); vec4 a = texture2D(uTones, p * .17), b = texture2D(uTones, mat2(.8, .6, -.6, .8) * p * .052); vec4 t = mix(a, b, .34 + .3 * far); float mc = houseMacro(vTW.xz), wall; float rk = cliffTone(vTW, n, .13 * tScale, tStrata, wall);
        vec4 w = vSplat; if (dot(w, vec4(1.)) < .01) w = vec4(1., 0., 0., 0.); float steep = smoothstep(.78, .6, n.y + (rk - .5) * .22 + (a.r - .5) * .14); w.b = max(w.b, steep * 1.6); w.rga *= 1. - steep * .92;
        vec4 h = w + vec4(t.r, t.g, rk, t.a) * .55 * step(.02, w); float mx = max(max(h.x, h.y), max(h.z, h.w)) - .17; vec4 k = max(h - mx, 0.); k /= dot(k, vec4(1.));
        vec3 g = mix(ramp3(p_grass[0], p_grass[1], p_grass[2], t.r * 1.25 - .06), ramp3(p_lush[0], p_lush[1], p_lush[2], t.r * 1.25 - .06), mc); vec3 d = ramp3(p_dirt[0], p_dirt[1], p_dirt[2], t.g * 1.35 - .16 + (mc - .5) * .16); vec3 r = ramp3(p_rock[0], p_rock[1], p_rock[2], rk * 1.3 - .16); r *= mix(vec3(1.), vec3(1.08, 1., .92), smoothstep(.4, .7, texture2D(uNoise, vTW.xz * .013 + vTW.y * .03).r)); vec3 s = ramp3(p_sand[0], p_sand[1], p_sand[2], t.a);
        vec3 c = g * k.x + d * k.y + r * k.z + s * k.w; float seam = 1. - smoothstep(.0, .5, abs(k.x - (k.y + k.z + k.w))); c *= 1. - seam * .2 * step(.02, k.x); c *= mix(.82, 1.06, smoothstep(.3, .7, texture2D(uNoise, vTW.xz * .035).r)); diffuseColor.rgb = c; tH = dot(k, vec4(t.r * .5, t.g, rk * 1.7, t.a * .5)) * (1. - far); }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n normal = bumpN(normal, -vViewPosition, tH, .17 * tBump);',
      );
  };
  m.customProgramCacheKey = () => 'terrain';
  stylize(m, { kind: 'terrain', keepRoughness: true });
  m.userData.noStylize = m.userData.ground = true;
  return m;
}
/** Painterly cliff/rock material (triplanar), for island undersides, boulders, dungeon caves. o: {color, dark, light, moss: hex|null, mossAmt, strata, scale, bump, wet, emissive} */
export function createRockMaterial(o = {}) {
  const mid = new THREE.Color(o.color ?? 0x8b7f82),
    dk = o.dark !== undefined ? new THREE.Color(o.dark) : mid.clone().multiply(new THREE.Color(0.34, 0.3, 0.46)),
    lt = o.light !== undefined ? new THREE.Color(o.light) : mid.clone().lerp(new THREE.Color(1, 0.93, 0.8), 0.45);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: o.side ?? THREE.FrontSide }),
    moss = o.moss ?? null,
    mc = new THREE.Color(moss ?? 0x6fae45),
    u = {
      uTones: tones,
      p_rock: { value: [dk, mid, lt] },
      p_moss: { value: [mc.clone().multiplyScalar(0.45), mc, mc.clone().lerp(new THREE.Color(1, 1, 0.5), 0.3)] },
      tScale: { value: o.scale ?? 1 },
      tStrata: { value: o.strata ?? 0.35 },
      tBump: { value: o.bump ?? 1 },
      tMoss: { value: moss === null ? 0 : (o.mossAmt ?? 1) },
    };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = VERT + s.vertexShader.replace('#include <fog_vertex>', VERT_END);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n uniform vec3 p_rock[3], p_moss[3]; uniform float tScale, tStrata, tBump, tMoss;\n${COMMON}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      { vec3 n = normalize(vTN); float wall, rk = cliffTone(vTW, n, .15 * tScale, tStrata, wall); vec3 c = ramp3(p_rock[0], p_rock[1], p_rock[2], rk * 1.3 - .14 + n.y * .1); c *= mix(vec3(.94, .96, 1.06), vec3(1.08, 1.01, .92), smoothstep(.35, .7, texture2D(uNoise, vTW.xz * .04 + vTW.y * .03).r)); if (tMoss > 0.) { float g = texture2D(uTones, vTW.xz * .2).r; float k = smoothstep(.5, .68, n.y * .8 + (g - .5) * .5 + (rk - .5) * .35 + (tMoss - 1.) * .5); c = mix(c * (1. - .3 * smoothstep(.0, .5, k) * (1. - k)), ramp3(p_moss[0], p_moss[1], p_moss[2], g * 1.3 - .1), k); } diffuseColor.rgb = c * diffuseColor.rgb; tH = rk * 1.6; }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n normal = bumpN(normal, -vViewPosition, tH * (1. - smoothstep(20., 70., length(vViewPosition))), .16 * tBump);',
      );
  };
  m.customProgramCacheKey = () => 'rock';
  stylize(m, {
    kind: 'terrain',
    keepRoughness: true,
    rim: 0.16,
    wet: o.wet,
    emissive: o.emissive,
    emissiveIntensity: o.emissiveIntensity,
  });
  m.userData.ground = m.side === THREE.FrontSide;
  if (o.wet) m.roughness = 1 - 0.7 * o.wet;
  return m;
}
/** Chunky stylised boulder: a rounded polyhedron cut by random planes, with analytic normals so faces read flat and edges read bevelled. Unit radius ~size, sits centred on the origin. */
export function rockGeometry(seed = 1, { size = 1, squash = 0.8, detail = 2, bevel = 1, cuts = 11 } = {}) {
  const r = rng(seed * 7919 + 13),
    P = 15 / bevel,
    pl = [];
  for (let i = 0; i < cuts; i++) {
    const y = 1 - (2 * (i + 0.5)) / cuts,
      a = i * 2.39996 + r.range(-0.5, 0.5),
      q = Math.sqrt(1 - y * y),
      n = new THREE.Vector3(Math.cos(a) * q, y + r.range(-0.18, 0.18), Math.sin(a) * q).normalize();
    pl.push([n, r.range(0.66, 0.98)]);
  }
  pl.push(
    [new THREE.Vector3(r.range(-0.22, 0.22), 1, r.range(-0.22, 0.22)).normalize(), r.range(0.62, 0.8)],
    [new THREE.Vector3(0, -1, 0), 0.7],
  );
  const g = new THREE.IcosahedronGeometry(1, detail * 2 + 2),
    p = g.attributes.position,
    N = g.attributes.normal,
    d = new THREE.Vector3(),
    n = new THREE.Vector3(),
    sx = r.range(0.9, 1.2),
    sz = r.range(0.85, 1.1);
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    let s = 0;
    n.set(0, 0, 0);
    for (const [q, h] of pl) {
      const c = d.dot(q) / h;
      if (c > 0) {
        s += c ** P;
        n.addScaledVector(q, c ** (P - 1) / h);
      }
    }
    const R = s ** (-1 / P);
    p.setXYZ(i, d.x * R * size * sx, d.y * R * size * squash, d.z * R * size * sz);
    n.set(n.x / sx, n.y / squash, n.z / sz).normalize();
    N.setXYZ(i, n.x, n.y, n.z);
  }
  g.deleteAttribute('uv');
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}
/** Faceted hexagonal crystal, height 2*size, centred on the origin. cluster>0 adds leaning side shards. */
export function crystalGeometry(seed = 1, { size = 1, cluster = 0 } = {}) {
  const r = rng(seed * 104729 + 7),
    pos = [],
    one = (M, w, h) => {
      const k = 6,
        a0 = r() * 6,
        B = [],
        T = [],
        ap = new THREE.Vector3(r.range(-0.3, 0.3) * w, h, r.range(-0.3, 0.3) * w).applyMatrix4(M),
        bt = new THREE.Vector3(0, 0, 0).applyMatrix4(M);
      for (let i = 0; i < k; i++) {
        const a = a0 + (i / k) * 6.283,
          q = w * r.range(0.82, 1.12);
        B.push(new THREE.Vector3(Math.cos(a) * q * 0.72, 0, Math.sin(a) * q * 0.72).applyMatrix4(M));
        T.push(new THREE.Vector3(Math.cos(a) * q, h * r.range(0.58, 0.8), Math.sin(a) * q).applyMatrix4(M));
      }
      const f = (...v) => v.forEach(p => pos.push(p.x, p.y, p.z));
      for (let i = 0; i < k; i++) {
        const j = (i + 1) % k;
        f(B[i], T[i], T[j]);
        f(B[i], T[j], B[j]);
        f(T[i], ap, T[j]);
        f(bt, B[i], B[j]);
      }
    };
  const base = new THREE.Matrix4().makeTranslation(0, -size, 0);
  one(base, size * 0.36, size * 2);
  for (let i = 0; i < cluster; i++) {
    const a = (i / cluster) * 6.283 + r.range(-0.4, 0.4),
      s = r.range(0.35, 0.7);
    one(
      base
        .clone()
        .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r.range(0.35, 0.75), a, 0, 'YXZ'))),
      size * 0.26 * s * 1.4,
      size * 1.7 * s,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
