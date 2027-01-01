// OWNER: graphics. Instanced vegetation with wind and player bending.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, rng } from '../core/ctx.js';
import { U, WIND_GLSL, stylize } from './materials.js';
import { MACRO_GLSL } from './terrain.js';
import { leafAtlas } from './paint.js';
const DENS = { high: 1, medium: 0.5, light: 0.4, low: 0.24 },
  FADE = { high: 72, medium: 52, light: 46, low: 36 },
  CAP = { high: 24000, medium: 11000, light: 8000, low: 4500 };
const shared = {
  uTime: U.uTime,
  uWind: U.uWind,
  uNoise: U.uNoise,
  uPlayer: U.uPlayer,
  uSunDir: U.uSunDir,
  uSunColor: U.uSunColor,
};
const NOFLIP = 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;';
const buf = (a, n) => new THREE.Float32BufferAttribute(a, n);

// ---------------------------------------------------------------- grass
let over = 1;
const LIVE = new Set(),
  rootOf = o => {
    while (o.parent) o = o.parent;
    return o;
  };
const FR = {
  f: new THREE.Frustum(),
  m: new THREE.Matrix4(),
  s: new THREE.Sphere(),
  test(c) {
    this.s.set(c.c, c.r);
    return this.f.intersectsSphere(this.s);
  },
};
/** called by the renderer every drawn frame: density, distance and quality for the grass of the live scene */
export function tickFoliage(scene) {
  const cm = G.camera;
  tickPlants(scene, cm);
  if (!LIVE.size) return;
  FR.f.setFromProjectionMatrix(FR.m.multiplyMatrices(cm.projectionMatrix, cm.matrixWorldInverse));
  let n = 0;
  for (const g of LIVE) if (rootOf(g) === scene) n += g.lod(over);
  const want = n > 0 ? Math.min(1, (CAP[G.quality] ?? 24000) / (n / over)) : 1;
  over += (want - over) * 0.2;
  if (want < over) over = want;
}
export function releaseFoliage(scene) {
  for (const g of [...LIVE]) if (rootOf(g) === scene) g.dispose();
  for (const im of [...PLANTS]) if (rootOf(im) === scene) PLANTS.delete(im);
}
/** far clump: the same fan drawn as five single wide triangles */
function clumpFar() {
  const r = rng(4),
    P = [],
    B = [],
    I = [];
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * 6.283 + r.range(-0.5, 0.5),
      d = r.range(0.05, 0.3),
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      f = r() * 6.283,
      h = r.range(0.6, 1.08),
      l = r.range(0.1, 0.36),
      w = 0.062,
      s = P.length / 3;
    for (const e of [-1, 1]) {
      P.push(x, 0, z);
      B.push(Math.cos(f) * w * e, Math.sin(f) * w * e, 0, 0);
    }
    P.push(x + Math.cos(a) * l * h, h * 0.9, z + Math.sin(a) * l * h);
    B.push(0, 0, 1, 0);
    I.push(s, s + 1, s + 2);
  }
  return { P, B, I };
}
function clumpGeometry() {
  // five tapering blades fanned from one root. position = blade local xz + height, aB = (side x, side z, height 0..1, kind 0)
  const r = rng(4),
    P = [],
    B = [],
    I = [];
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * 6.283 + r.range(-0.5, 0.5),
      d = r.range(0.03, 0.3),
      x = Math.cos(a) * d,
      z = Math.sin(a) * d,
      f = r() * 6.283,
      h = r.range(0.55, 1.08),
      lean = r.range(0.1, 0.4),
      w = r.range(0.03, 0.046),
      s = P.length / 3;
    for (const [t, k] of [
      [0, 0.8],
      [0.5, 1],
      [1, 0],
    ])
      for (const e of t === 1 ? [0] : [-1, 1]) {
        P.push(x + Math.cos(a) * lean * t * t * h, t * h * (1 - lean * 0.3 * t), z + Math.sin(a) * lean * t * t * h);
        B.push(Math.cos(f) * w * k * e, Math.sin(f) * w * k * e, t, 0);
      }
    I.push(s, s + 1, s + 2, s + 1, s + 3, s + 2, s + 2, s + 3, s + 4);
  }
  return { P, B, I };
}
function flowerGeometry() {
  const P = [],
    B = [],
    I = [];
  const v = (x, y, z, sx, sz, t, k) => {
    P.push(x, y, z);
    B.push(sx, sz, t, k);
    return P.length / 3 - 1;
  };
  const a = v(0, 0, 0, -0.018, 0, 0, 0),
    b = v(0, 0, 0, 0.018, 0, 0, 0),
    c = v(0, 1, 0, 0, 0, 0.8, 0);
  I.push(a, b, c);
  const R = 0.15;
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * 6.283,
      q = (a, k, y) => v(Math.cos(t + a) * R * k, y, Math.sin(t + a) * R * k, 0, 0, 1, 1),
      o = v(0, 1, 0, 0, 0, 1, 1),
      a1 = q(-0.4, 0.62, 1.05),
      a2 = q(-0.24, 1.06, 1.03),
      a3 = q(0.24, 1.06, 1.03),
      a4 = q(0.4, 0.62, 1.05);
    I.push(o, a1, a2, o, a2, a3, o, a3, a4);
  }
  const e = v(0, 1.07, 0, 0, 0, 1, 2);
  for (let i = 0; i < 5; i++) {
    const t = (i / 5) * 6.283,
      u = ((i + 1) / 5) * 6.283;
    I.push(
      e,
      v(Math.cos(t) * 0.05, 1.04, Math.sin(t) * 0.05, 0, 0, 1, 2),
      v(Math.cos(u) * 0.05, 1.04, Math.sin(u) * 0.05, 0, 0, 1, 2),
    );
  }
  for (let i = 3; i < P.length / 3; i++) {
    const y = P[i * 3 + 1] - 1,
      z = P[i * 3 + 2];
    P[i * 3 + 1] = 1 + y - z * 0.62;
    P[i * 3 + 2] = z * 0.8 + y;
  }
  return { P, B, I };
}
function grassMaterial(root, tip, fade, petals) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }),
    u = {
      gRoot: { value: new THREE.Color(root) },
      gTip: { value: new THREE.Color(tip) },
      gFade: fade,
      gPet: { value: petals.map(c => new THREE.Color(c)) },
    };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, u);
    s.vertexShader =
      `attribute vec4 aB, aI, aS; attribute vec3 aN; varying vec4 vG; varying vec3 vGC; uniform vec3 uPlayer; uniform float gFade; uniform vec3 gRoot, gTip, gPet[4];\n${WIND_GLSL}\n${MACRO_GLSL}\n` +
      s.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(aN + vec3(aB.y, 0., -aB.x) * 2.2);')
        .replace(
          '#include <begin_vertex>',
          `
      float gd = distance(aI.xyz, cameraPosition), gk = 1. - smoothstep(gFade * .68, gFade, gd + aS.w * 9.); float cr = cos(aI.w), sr = sin(aI.w); mat2 gr = mat2(cr, sr, -sr, cr); float hh = aS.y * gk; float t = aB.z; vec3 q = vec3(gr * position.xz * aS.x, position.y * hh).xzy; vec2 sd = gr * aB.xy * aS.x * (1. + gd * .034) * step(.01, gk);
      vec3 W = houseWind(aI.xz); float bend = position.y * position.y * aS.y; vec2 push = aI.xz + q.xz - uPlayer.xz; float pl = length(push), pk = (1. - smoothstep(.25, 1.25, pl)) * (1. - smoothstep(.6, 1.6, abs(aI.y - uPlayer.y))) * position.y; q.xz += W.xz * bend * .72 + push / max(pl, .05) * pk * .75 * aS.y; q.y -= (dot(W.xz, W.xz) * .24 * bend + pk * .5 * aS.y); q.xz += sd; q += -aN * .04;
      float mc = houseMacro(aI.xz); vec3 r2 = mix(gRoot, gRoot * vec3(.62, 1.02, 1.25), mc), t2 = mix(gTip, gTip * vec3(.62, .95, .9), mc); t2 = mix(t2, t2 * vec3(1.35, 1.06, .55), smoothstep(.72, 1., aS.z)); vGC = mix(r2 * .82, t2, smoothstep(.0, 1., t * (.6 + .4 * aS.w))); if (aB.w > .5) vGC = aB.w > 1.5 ? vec3(1., .72, .18) : gPet[int(aS.z * 3.99)]; vG = vec4(t, W.y * step(aB.w, .5), aB.w, gk); vec3 transformed = aI.xyz + q;`,
        );
    s.fragmentShader =
      `varying vec4 vG; varying vec3 vGC; uniform vec3 uSunDir, uSunColor;\n` +
      s.fragmentShader
        .replace('#include <color_fragment>', `diffuseColor.rgb = vGC * (.9 + .34 * vG.y * vG.x);`)
        .replace('#include <normal_fragment_begin>', NOFLIP)
        .replace(
          '#include <opaque_fragment>',
          `{ vec3 V = normalize(vViewPosition), sv = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz); float back = pow(max(dot(-V, sv), 0.), 3.); float lit = min(dot(reflectedLight.directDiffuse, vec3(1.)) * 1.6, 1.); outgoingLight += vGC * uSunColor * lit * vG.x * (back * .9 + vG.y * .13); outgoingLight *= mix(.62, 1.04, smoothstep(0., .55, vG.x)); }\n#include <opaque_fragment>`,
        );
  };
  m.customProgramCacheKey = () => 'grass2';
  return m;
}
/** sample(rand) -> {x,y,z,normal?:Vector3,density?:0..1,tint?:Color}|null. count is the high-quality count. Chunked and distance-faded. Returns Object3D with .update(dt), .cut(pos,radius)->number of blades cut.
 *  flowers: 0..1 share of a natural sprinkle, or an absolute number above 1. petals: four hex colours. */
export function createGrass({
  sample,
  count = 60000,
  height = 0.7,
  colors = [0x3f7d2c, 0x9fd457],
  flowers = 0,
  petals = [0xfff4e0, 0xffc93d, 0xff8fb0, 0x8f9dff],
  seed = 9,
  chunk = 20,
}) {
  const g = new THREE.Group();
  g.userData.noCollide = true;
  g.name = 'grass';
  const r = rng(seed),
    cells = new Map(),
    clumps = Math.round(count * 0.6),
    nf = flowers <= 1 ? Math.round(clumps * flowers * 0.05) : flowers;
  const add = (list, n, fl) => {
    let tries = 0,
      made = 0;
    while (made < n && tries < n * 4) {
      tries++;
      const s = sample(r);
      if (!s || r() > (s.density ?? 1)) {
        if (!s) continue;
        continue;
      }
      made++;
      const k = Math.floor(s.x / chunk) + ',' + Math.floor(s.z / chunk);
      let c = cells.get(k);
      if (!c) cells.set(k, (c = { g: [], f: [] }));
      c[list].push(s);
    }
  };
  add('g', clumps);
  add('f', nf);
  const fade = { value: FADE.high },
    mat = grassMaterial(colors[0], colors[1], fade, petals),
    clump = clumpGeometry(),
    clumpLo = clumpFar(),
    flower = flowerGeometry(),
    chunks = [];
  const build = (list, src, isF) => {
    const n = list.length,
      geo = new THREE.InstancedBufferGeometry(),
      I = new Float32Array(n * 4),
      S = new Float32Array(n * 4),
      N = new Float32Array(n * 3),
      box = new THREE.Box3(),
      p = new THREE.Vector3();
    geo.setAttribute('position', buf(src.P, 3));
    geo.setAttribute('aB', buf(src.B, 4));
    geo.setAttribute(
      'normal',
      buf(
        new Array(src.P.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    );
    geo.setIndex(src.I);
    list.forEach((s, i) => {
      I.set([s.x, s.y, s.z, r() * 6.283], i * 4);
      const hv = r.range(0.7, 1.25) * (s.scale ?? 1);
      S.set(
        [isF ? r.range(1, 1.7) : r.range(1.05, 1.5), isF ? height * r.range(1.1, 1.55) : height * hv, r(), r()],
        i * 4,
      );
      N.set(s.normal ? [s.normal.x, s.normal.y, s.normal.z] : [0, 1, 0], i * 3);
      box.expandByPoint(p.set(s.x, s.y, s.z));
    });
    const aS = new THREE.InstancedBufferAttribute(S, 4);
    aS.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aI', new THREE.InstancedBufferAttribute(I, 4));
    geo.setAttribute('aS', aS);
    geo.setAttribute('aN', new THREE.InstancedBufferAttribute(N, 3));
    box.expandByScalar(height * 1.6);
    geo.boundingBox = box;
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    geo.instanceCount = n;
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    m.raycast = () => {};
    m.renderOrder = 5;
    let lo = null;
    if (!isF) {
      lo = new THREE.InstancedBufferGeometry();
      lo.setAttribute('position', buf(clumpLo.P, 3));
      lo.setAttribute('aB', buf(clumpLo.B, 4));
      lo.setAttribute(
        'normal',
        buf(
          clumpLo.P.map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3,
        ),
      );
      lo.setIndex(clumpLo.I);
      for (const k of ['aI', 'aS', 'aN']) lo.setAttribute(k, geo.attributes[k]);
      lo.boundingBox = geo.boundingBox;
      lo.boundingSphere = geo.boundingSphere;
    }
    g.add(m);
    chunks.push({ m, lo, geo, I, S, aS, n, c: geo.boundingSphere.center, r: geo.boundingSphere.radius, isF });
  };
  for (const c of cells.values()) {
    if (c.g.length) build(c.g, clump, false);
    if (c.f.length) build(c.f, flower, true);
  }
  const cam = new THREE.Vector3();
  const lod = (over = 1) => {
    let sum = 0;
    const q = DENS[G.quality] ?? 1,
      F = (fade.value = FADE[G.quality] ?? 78);
    if (G.camera) cam.setFromMatrixPosition(G.camera.matrixWorld);
    for (const c of chunks) {
      const d = Math.max(0, cam.distanceTo(c.c) - c.r);
      c.m.visible = d < F;
      const k = d > F * 0.5 ? 0.4 : d > F * 0.25 ? 0.65 : 1;
      const on = c.m.visible && FR.test(c);
      c.m.visible &&= on;
      const cnt = Math.max(1, Math.ceil(c.n * q * over * (c.isF ? 1 : k)));
      c.geo.instanceCount = cnt;
      if (c.lo) {
        c.lo.instanceCount = cnt;
        c.m.geometry = d > (G.quality === 'high' ? 15 : 8) ? c.lo : c.geo;
      }
      if (on) sum += c.geo.instanceCount;
    }
    return sum;
  };
  g.update = () => {};
  g.lod = lod;
  LIVE.add(g);
  g.cut = (pos, radius) => {
    let n = 0;
    for (const c of chunks) {
      if (Math.hypot(c.c.x - pos.x, c.c.z - pos.z) > c.r + radius || Math.abs(c.c.y - pos.y) > c.r + 3) continue;
      let hit = false;
      for (let i = 0; i < c.n; i++) {
        const o = i * 4,
          dx = c.I[o] - pos.x,
          dz = c.I[o + 2] - pos.z;
        if (dx * dx + dz * dz < radius * radius && Math.abs(c.I[o + 1] - pos.y) < 2 && c.S[o + 1] > height * 0.3) {
          c.S[o + 1] = c.isF ? 0 : height * 0.2;
          hit = true;
          n += c.isF ? 1 : 5;
        }
      }
      if (hit) c.aS.needsUpdate = true;
    }
    return n;
  };
  g.dispose = () => {
    LIVE.delete(g);
    chunks.forEach(c => {
      c.geo.dispose();
      c.lo?.dispose();
    });
    mat.dispose();
  };
  return g;
}

// ---------------------------------------------------------------- leaf-card canopies
const ATLAS = { oak: [0, 0], blossom: [1, 0], pine: [0, 1], birch: [1, 1], bush: [0, 0], vine: [1, 1] };
const LEAF = {
  oak: [0x1b5631, 0x47933a, 0xa6d056],
  blossom: [0xb4487c, 0xf58fb2, 0xffdbe0],
  pine: [0x0f3f3c, 0x1f7350, 0x6fb85c],
  birch: [0x3f7a2c, 0x86b53c, 0xdfe07a],
  bush: [0x1c5c38, 0x4fa03c, 0xa8d650],
  vine: [0x1d5a34, 0x4b9a3e, 0xa4d45a],
};
function leafMaterial(kind, cols) {
  const at = ATLAS[kind],
    u = {
      uLeaf: { value: leafAtlas() },
      lC: { value: (cols ?? LEAF[kind]).map(c => new THREE.Color(c)) },
      lCell: { value: new THREE.Vector2(at[0] * 0.5, at[1] * 0.5) },
    };
  const vs = (s, depth) => {
    s.vertexShader =
      `attribute vec4 aL; varying vec2 vLU; varying vec4 vL; varying float vLz; uniform vec2 lCell;\n${WIND_GLSL}\n` +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
      mat4 hM = modelMatrix;\n#ifdef USE_INSTANCING\n hM = hM * instanceMatrix;\n#endif
      float lsc = length(hM[1].xyz); vec4 cw = hM * vec4(position, 1.); vec3 org = hM[3].xyz; vec3 lw = houseWind(org.xz + position.xz * .6); float lh = clamp(position.y * .16, 0., 1.4); cw.xz += lw.xz * lh * .62 * lsc; float fl = sin(uTime * (3.2 + aL.w * 2.) + aL.w * 40. + cw.x) * (.035 + .07 * lw.y); vec4 mvPosition = viewMatrix * cw; float la = aL.w * 6.283 ${kind === 'pine' || kind === 'vine' ? '* 0. + (aL.w - .5) * .7' : ''} + fl; mat2 lr = mat2(cos(la), sin(la), -sin(la), cos(la)); mvPosition.xy += lr * (aL.xy * lsc); vLU = lCell + (sign(aL.xy) * .5 + .5) * .5 * vec2(1., 1.); ${kind === 'pine' || kind === 'vine' ? 'vLU.y = lCell.y + (.5 - sign(aL.y) * .5) * .5;' : ''} vL = vec4(aL.z, lw.y, fract(org.x * .37 + org.z * .73), lh); vLz = -mvPosition.z; gl_Position = projectionMatrix * mvPosition; vec4 lWorld = vec4((vec4(mvPosition.xyz - viewMatrix[3].xyz, 0.) * viewMatrix).xyz, 1.);`,
      );
  };
  const mask =
    'uniform sampler2D uLeaf; varying vec2 vLU; varying vec4 vL; varying float vLz; vec4 leafTex(){ vec4 t = texture2D(uLeaf, vLU); vec2 dx = dFdx(vLU * 512.), dy = dFdy(vLU * 512.); float lod = .5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-6); t.a *= 1. + max(lod, 0.) * .28; return t; }\n';
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, u);
    vs(s);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <worldpos_vertex>',
        '#if defined( USE_SHADOWMAP )\n vec4 worldPosition = vec4(lWorld.xyz + uSunDir * (1.1 * lsc), 1.);\n#endif',
      )
      .replace('uniform vec2 lCell;', 'uniform vec2 lCell; uniform vec3 uSunDir;');
    s.fragmentShader =
      `uniform vec3 lC[3], uSunDir, uSunColor;\n${mask}` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `vec4 lt = leafTex(); if (lt.a < .45 || fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > (vLz - .9) * .5) discard; { float t = clamp(lt.r * .95 - .1 + (vL.x - .5) * .55 + vL.y * .1, 0., 1.); vec3 c = t < .5 ? mix(lC[0], lC[1], t * 2.) : mix(lC[1], lC[2], t * 2. - 1.); c = mix(c, c * vec3(1.16, 1.03, .78), lt.g * .55 * step(.0, 1.)); c *= mix(vec3(.9, 1.02, 1.06), vec3(1.12, 1., .86), vL.z); diffuseColor.rgb = c;\n#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )\n diffuseColor.rgb *= vColor.rgb;\n#endif\n }`,
        )
        .replace('#include <normal_fragment_begin>', NOFLIP)
        .replace(
          '#include <opaque_fragment>',
          `{ vec3 V = normalize(vViewPosition), sv = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz); float back = pow(max(dot(-V, sv), 0.), 3.), fr = pow(1. - max(dot(normal, V), 0.), 2.); outgoingLight += diffuseColor.rgb * uSunColor * (back * .55 * (.3 + fr) + fr * .1 * max(dot(normal, sv) + .4, 0.)) * (.4 + .6 * vL.x); outgoingLight *= mix(.6, 1.06, vL.x); }\n#include <opaque_fragment>`,
        );
  };
  m.customProgramCacheKey = () => 'leaf2' + (kind === 'pine' || kind === 'vine' ? 'h' : '');
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  d.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, u);
    vs(s);
    s.fragmentShader = mask + s.fragmentShader.replace('#include <map_fragment>', 'if (leafTex().a < .5) discard;');
  };
  d.customProgramCacheKey = () => 'leafd2' + (kind === 'pine' || kind === 'vine' ? 'h' : '');
  return { m, d };
}
/** cards: [x,y,z, nx,ny,nz, half width, half height, shade 0..1] */
function cardGeometry(cards, r) {
  const P = [],
    N = [],
    L = [],
    I = [];
  for (const [x, y, z, a, b, c, w, h, s] of cards) {
    const k = P.length / 3,
      q = r();
    for (const [i, j] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      P.push(x, y, z);
      N.push(a, b, c);
      L.push(i * w, j * h, s, q);
    }
    I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', buf(P, 3));
  g.setAttribute('normal', buf(N, 3));
  g.setAttribute('aL', buf(L, 4));
  g.setIndex(I);
  g.computeBoundingSphere();
  g.boundingSphere.radius += 1.2;
  g.computeBoundingBox();
  return g;
}
function blobCards(blobs, r, { per = 26, size = 1, core = null } = /** @type {any} */ ({})) {
  const out = [],
    c = new THREE.Vector3();
  let cy0 = Infinity,
    cy1 = -Infinity;
  for (const [x, y, z, R] of blobs) {
    c.x += x / blobs.length;
    c.y += y / blobs.length;
    c.z += z / blobs.length;
    cy0 = Math.min(cy0, y - R);
    cy1 = Math.max(cy1, y + R);
  }
  for (const [x, y, z, R] of blobs) {
    const n = Math.round(per * R * R + 6);
    for (let i = 0; i < n; i++) {
      const v = 1 - (2 * (i + 0.5)) / n,
        a = i * 2.39996 + r(),
        q = Math.sqrt(1 - v * v),
        nx = Math.cos(a) * q,
        nz = Math.sin(a) * q;
      if (v < -0.75) continue;
      const d = R * r.range(0.62, 0.96),
        X = x + nx * d,
        Y = y + v * d * 0.88,
        Z = z + nz * d;
      let hid = false;
      for (const b of blobs)
        if ((X - b[0]) ** 2 + (Y - b[1]) ** 2 + (Z - b[2]) ** 2 < (b[3] * 0.55) ** 2) {
          hid = true;
          break;
        }
      if (hid) continue;
      const N = new THREE.Vector3(nx, v, nz)
          .multiplyScalar(0.72)
          .add(new THREE.Vector3(X - c.x, (Y - c.y) * 1.1, Z - c.z).normalize().multiplyScalar(0.45))
          .normalize(),
        k = size * r.range(0.8, 1.2) * (0.5 + R * 0.32);
      const up = (Y - cy0) / (cy1 - cy0);
      out.push([X, Y, Z, N.x, N.y, N.z, k, k, Math.min(1, 0.16 + up * 0.62 + (v * 0.5 + 0.5) * 0.3)]);
    }
  }
  return out;
}
/** tapering tube through points [[x,y,z,r]...] */
function tube(pts, seg = 7, flare = 0, tw = 0) {
  const cr = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))),
    n = Math.max(3, (pts.length - 1) * 3),
    P = [],
    I = [],
    x = new THREE.Vector3(),
    z = new THREE.Vector3(),
    t = new THREE.Vector3(),
    o = new THREE.Vector3();
  for (let j = 0; j <= n; j++) {
    const k = j / n,
      q = k * (pts.length - 1),
      i = Math.min(pts.length - 2, Math.floor(q)),
      R = pts[i][3] + (pts[i + 1][3] - pts[i][3]) * (q - i);
    cr.getPoint(k, o);
    cr.getTangent(k, t);
    x.set(1, 0, 0.01).addScaledVector(t, -t.x).normalize();
    z.crossVectors(x, t).normalize();
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * 6.283 + tw * k,
        f = 1 + flare * Math.max(0, 1 - k * 5) ** 2 * (0.7 + 0.6 * Math.cos(a * 3 + 1)),
        rr = R * f * (1 + 0.08 * Math.sin(a * 2 + k * 7));
      P.push(
        o.x + (x.x * Math.cos(a) + z.x * Math.sin(a)) * rr,
        o.y + (x.y * Math.cos(a) + z.y * Math.sin(a)) * rr,
        o.z + (x.z * Math.cos(a) + z.z * Math.sin(a)) * rr,
      );
      if (j < n) {
        const p = j * seg + s,
          p2 = j * seg + ((s + 1) % seg);
        I.push(p, p + seg, p2, p2, p + seg, p2 + seg);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', buf(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
function finishWood(parts, h) {
  const g = mergeGeometries(parts),
    p = g.attributes.position,
    a = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) a[i] = 255 * Math.max(0, 1 - p.getY(i) / h);
  g.setAttribute('aBase', new THREE.BufferAttribute(a, 1, true));
  g.computeBoundingSphere();
  return g;
}
const BUILD = {
  oak(r) {
    const lx = r.range(-0.35, 0.35),
      lz = r.range(-0.35, 0.35),
      H = r.range(2.7, 3.2),
      T = [lx * 1.2, H, lz * 1.2];
    const blobs = [[T[0], H + 1.75, T[2], 1.75]],
      n = 6,
      wood = [
        tube(
          [
            [0, -0.3, 0, 0.46],
            [lx * 0.3, 1, lz * 0.3, 0.33],
            [lx, H * 0.7, lz, 0.27],
            [T[0], H + 0.7, T[2], 0.17],
          ],
          8,
          1,
        ),
      ];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r.range(-0.3, 0.3),
        d = r.range(1.35, 1.75),
        y = H + r.range(0.25, 1.35),
        R = r.range(1.05, 1.4);
      blobs.push([T[0] + Math.cos(a) * d, y, T[2] + Math.sin(a) * d, R]);
      if (i % 2 === 0)
        wood.push(
          tube(
            [
              [lx * 0.8, H * 0.68, lz * 0.8, 0.15],
              [T[0] + Math.cos(a) * d * 0.5, H * 0.9, T[2] + Math.sin(a) * d * 0.5, 0.11],
              [T[0] + Math.cos(a) * d * 0.85, y - 0.1, T[2] + Math.sin(a) * d * 0.85, 0.05],
            ],
            5,
          ),
        );
    }
    blobs.push([T[0] + r.range(-0.6, 0.6), H + 2.9, T[2] + r.range(-0.6, 0.6), 1.15]);
    return { wood: finishWood(wood, 1.5), cards: blobCards(blobs, r, { per: 15, size: 0.92 }) };
  },
  blossom(r) {
    const a0 = r() * 6.283,
      w = [],
      blobs = [];
    const c = [Math.cos(a0) * 0.45, Math.sin(a0) * 0.45];
    w.push(
      tube(
        [
          [0, -0.3, 0, 0.4],
          [c[0] * 0.9, 0.8, c[1] * 0.9, 0.29],
          [c[0] * 0.4, 1.7, c[1] * 0.4, 0.24],
          [c[0] * 0.9, 2.5, c[1] * 0.9, 0.17],
        ],
        8,
        1.1,
      ),
    );
    for (let i = 0; i < 5; i++) {
      const a = a0 + (i / 5) * 6.283 + r.range(-0.25, 0.25),
        d = r.range(1.5, 2.2),
        y = r.range(3.1, 4),
        k = r.range(0.9, 1.25);
      w.push(
        tube(
          [
            [c[0] * 0.45, 1.7 + i * 0.12, c[1] * 0.45, 0.15],
            [Math.cos(a) * d * 0.55, y - 1.05, Math.sin(a) * d * 0.55, 0.1],
            [Math.cos(a) * d, y - 0.1, Math.sin(a) * d, 0.05],
          ],
          5,
        ),
      );
      blobs.push(
        [Math.cos(a) * d, y, Math.sin(a) * d, k],
        [Math.cos(a) * d * 0.5, y + 0.55, Math.sin(a) * d * 0.5, k * 0.95],
      );
    }
    blobs.push([c[0], 4.75, c[1], 1.15]);
    return { wood: finishWood(w, 1.4), cards: blobCards(blobs, r, { per: 15, size: 0.86 }) };
  },
  birch(r) {
    const l = r.range(-0.4, 0.4),
      w = [
        tube(
          [
            [0, -0.3, 0, 0.24],
            [l * 0.3, 1.6, 0, 0.17],
            [l * 0.5, 3.4, l * 0.2, 0.13],
            [l, 5.6, l * 0.4, 0.05],
          ],
          7,
          0.6,
        ),
      ],
      blobs = [];
    for (let i = 0; i < 6; i++) {
      const y = 2.7 + i * 0.62,
        a = i * 2.4 + r(),
        d = (1 - i / 7) * r.range(0.7, 1.1);
      blobs.push([(l * y) / 6 + Math.cos(a) * d, y, Math.sin(a) * d, r.range(0.78, 1.05) * (1 - i * 0.055)]);
    }
    blobs.push([l, 6.5, l * 0.4, 0.62]);
    return { wood: finishWood(w, 0.9), cards: blobCards(blobs, r, { per: 17, size: 0.74 }) };
  },
  pine(r) {
    const H = r.range(6.6, 7.8),
      w = [
        tube(
          [
            [0, -0.3, 0, 0.36],
            [0, 1.5, 0, 0.26],
            [0, H * 0.85, 0, 0.05],
          ],
          7,
          0.8,
        ),
      ],
      cards = [],
      T = 7;
    for (let t = 0; t < T; t++) {
      const k = t / (T - 1),
        y = 1.35 + (H - 2) * Math.pow(k, 0.92),
        R = 2.05 * (1 - k * 0.9) * r.range(0.94, 1.06),
        n = Math.round(13 - k * 7);
      for (const [q, dy] of [
        [1, 0],
        [0.55, 0.42],
      ])
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283 + t * 0.7 + q,
            rr = R * q * r.range(0.9, 1.06),
            nx = Math.cos(a),
            nz = Math.sin(a),
            s = (0.52 + 0.5 * (1 - k)) * r.range(0.88, 1.12);
          cards.push([
            nx * rr * 0.8,
            y + dy * (1.2 - k) - 0.1,
            nz * rr * 0.8,
            nx * 0.8,
            0.6,
            nz * 0.8,
            s * 0.95,
            s * 0.9,
            0.18 + k * 0.4 + (q === 1 ? 0.34 : 0.05),
          ]);
        }
    }
    cards.push([0, H - 0.15, 0, 0, 1, 0, 0.34, 0.6, 0.95]);
    return { wood: finishWood(w, 1.2), cards };
  },
  dead(r) {
    const a0 = r() * 6.28,
      w = [
        tube(
          [
            [0, -0.3, 0, 0.42],
            [0.3, 1.1, 0.1, 0.28],
            [-0.15, 2.2, 0.3, 0.2],
            [0.35, 3.5, 0, 0.1],
            [0.15, 4.4, -0.3, 0.02],
          ],
          7,
          1.1,
          1.5,
        ),
      ];
    for (let i = 0; i < 6; i++) {
      const a = a0 + i * 1.9,
        y = 1.5 + i * 0.42,
        d = r.range(1, 1.7);
      const p = [Math.cos(a) * d, y + r.range(0.4, 1), Math.sin(a) * d];
      w.push(
        tube(
          [
            [0, y, 0.15, 0.11],
            [p[0] * 0.5, y + 0.12, p[2] * 0.5, 0.08],
            [...p, 0.045],
            [p[0] * 1.15 + r.range(-0.3, 0.3), p[1] + r.range(0.2, 0.6), p[2] * 1.15, 0.01],
          ],
          5,
        ),
      );
      w.push(
        tube(
          [
            [p[0] * 0.6, y + 0.2, p[2] * 0.6, 0.05],
            [p[0] * 0.9, y - 0.05 + r.range(-0.2, 0.4), p[2] * 0.6 + 0.3, 0.01],
          ],
          4,
        ),
      );
    }
    return { wood: finishWood(w, 1.6), cards: [] };
  },
};
const BARK = { oak: 0x8a5a3c, blossom: 0x6d4540, birch: 0xe9e0d2, pine: 0x7a4c36, dead: 0x6a5a66 };
const PLANTS = new Set(),
  PD = { high: 62, medium: 42, light: 36, low: 28 };
/** keep only the copies near the camera at the front of the instance buffer */
function thin(im, full) {
  im.userData.thin = {
    m: im.instanceMatrix.array.slice(),
    c: im.instanceColor?.array.slice(),
    n: im.count,
    at: new THREE.Vector3(1e9, 0, 0),
    q: '',
    full,
  };
  PLANTS.add(im);
  return im;
}
function tickPlants(scene, cam) {
  const e = cam.matrixWorld.elements;
  for (const im of PLANTS) {
    const t = im.userData.thin;
    if (t.at.distanceToSquared(_cp.set(e[12], e[13], e[14])) < 9 && t.q === G.quality) continue;
    if (rootOf(im) !== scene) continue;
    t.at.copy(_cp);
    t.q = G.quality;
    const D = PD[G.quality] * t.full,
      M = im.instanceMatrix.array,
      C = im.instanceColor?.array;
    let k = 0;
    for (let i = 0; i < t.n; i++) {
      const o = i * 16,
        dx = t.m[o + 12] - _cp.x,
        dy = t.m[o + 13] - _cp.y,
        dz = t.m[o + 14] - _cp.z;
      if (dx * dx + dy * dy + dz * dz > D * D) continue;
      for (let j = 0; j < 16; j++) M[k * 16 + j] = t.m[o + j];
      if (C) for (let j = 0; j < 3; j++) C[k * 3 + j] = t.c[i * 3 + j];
      k++;
    }
    im.count = Math.max(1, k);
    im.visible = k > 0;
    im.instanceMatrix.needsUpdate = true;
    if (C) im.instanceColor.needsUpdate = true;
  }
}
const _cp = new THREE.Vector3();
function scatterMesh(geo, mat, list, opts = {}) {
  const im = new THREE.InstancedMesh(geo, mat, list.length),
    M = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    s = new THREE.Vector3(),
    c = new THREE.Color();
  list.forEach((t, i) => {
    const k = t.scale ?? 1;
    e.set(t.pitch ?? 0, t.yaw ?? 0, t.roll ?? 0);
    im.setMatrixAt(i, M.compose(t.pos, q.setFromEuler(e), s.set(k, k * (t.stretch ?? 1), k)));
    if (opts.tint && list.some(x => x.tint !== undefined)) {
      im.setColorAt(i, t.tint !== undefined ? c.set(t.tint) : c.setRGB(1, 1, 1));
    }
  });
  im.castShadow = opts.cast ?? true;
  im.receiveShadow = true;
  im.computeBoundingSphere();
  im.raycast = () => {};
  return im;
}
const variants = new Map();
const variant = (kind, v) => {
  const k = kind + v;
  if (!variants.has(k)) {
    const b = BUILD[kind](rng(v * 97 + kind.length * 13 + 5));
    b.leaf = b.cards.length ? cardGeometry(b.cards, rng(v + 1)) : null;
    b.persist = true;
    variants.set(k, b);
  }
  return variants.get(k);
};
/** Hand-made stylised trees: kind 'oak'|'pine'|'birch'|'blossom'|'dead'; list [{pos,scale,yaw,tint?}] ; leafy canopies with wind. About 6 to 8 units tall at scale 1. Returns Object3D with .update(dt) and .trunks [{pos,radius,height}] for collision. opts {colors:[dark,mid,light], bark} */
export function createTrees(kind, list, opts = {}) {
  if (!BUILD[kind]) {
    console.warn('no tree kind', kind);
    kind = 'oak';
  }
  const g = new THREE.Group();
  g.userData.noCollide = true;
  g.name = 'trees_' + kind;
  const tr = { oak: 0.36, pine: 0.3, birch: 0.2, blossom: 0.34, dead: 0.34 }[kind];
  g.trunks = list.map(t => ({ pos: t.pos.clone(), radius: tr * (t.scale ?? 1), height: 4 * (t.scale ?? 1) }));
  g.update = () => {};
  if (!list.length) return g;
  const NV = Math.min(2, list.length),
    leaf = kind !== 'dead' ? leafMaterial(kind, opts.colors) : null,
    bark = stylize(new THREE.MeshStandardMaterial({ color: opts.bark ?? BARK[kind], roughness: 1 }), {
      kind: 'prop',
      brush: 0.6,
      rim: 0.3,
    });
  for (let v = 0; v < NV; v++) {
    const L = list.filter((_, i) => i % NV === v),
      b = variant(kind, v);
    g.add(scatterMesh(b.wood, bark, L));
    if (b.leaf) {
      const c = scatterMesh(b.leaf, leaf.m, L, { tint: true });
      c.customDepthMaterial = leaf.d;
      c.renderOrder = 4;
      g.add(c);
    }
  }
  return g;
}

// ---------------------------------------------------------------- small plants (vertex coloured, wind weighted)
function sprout() {
  const P = [],
    N = [],
    C = [],
    W = [],
    I = [],
    c = new THREE.Color(),
    c2 = new THREE.Color();
  const A = {
    v(x, y, z, n, col, w, glow = 0) {
      P.push(x, y, z);
      N.push(n[0], n[1], n[2]);
      c.set(col);
      C.push(c.r, c.g, c.b);
      W.push(w, glow);
      return P.length / 3 - 1;
    },
    t(...i) {
      I.push(...i);
    },
    mix: (a, b, t) => c2.set(a).lerp(new THREE.Color(b), t).getHex(),
    strip(pts, w, col0, col1, wmax, n = [0, 1, 0]) {
      let pa, pb;
      pts.forEach((p, i) => {
        const k = i / (pts.length - 1),
          q = pts[Math.min(i + 1, pts.length - 1)],
          o = pts[Math.max(0, i - 1)],
          dx = q[0] - o[0],
          dz = q[2] - o[2],
          l = Math.hypot(dx, dz) || 1,
          W2 = typeof w === 'function' ? w(k) : w * (1 - k);
        const cc = A.mix(col0, col1, k),
          a = A.v(p[0] - (dz / l) * W2, p[1], p[2] + (dx / l) * W2, n, cc, k * wmax),
          b = A.v(p[0] + (dz / l) * W2, p[1], p[2] - (dx / l) * W2, n, cc, k * wmax);
        if (i) A.t(pa, pb, a, pb, b, a);
        pa = a;
        pb = b;
      });
    },
    /** @param {number | number[]} glow */
    lathe(prof, seg, cols, ox = 0, oy = 0, oz = 0, glow = 0, w = 0, tilt = 0) {
      const b = P.length / 3;
      prof.forEach(([r, y], j) => {
        const q = prof[Math.min(j + 1, prof.length - 1)],
          o = prof[Math.max(0, j - 1)],
          dr = q[0] - o[0],
          dy = q[1] - o[1],
          l = Math.hypot(dr, dy) || 1;
        for (let i = 0; i < seg; i++) {
          const a = (i / seg) * 6.283;
          A.v(
            ox + Math.cos(a) * r + y * tilt,
            oy + y,
            oz + Math.sin(a) * r,
            [(Math.cos(a) * dy) / l, -dr / l, (Math.sin(a) * dy) / l],
            cols[j],
            w,
            Array.isArray(glow) ? glow[j] : glow,
          );
          if (j) {
            const p = b + (j - 1) * seg + i,
              p2 = b + (j - 1) * seg + ((i + 1) % seg);
            A.t(p, p + seg, p2, p2, p + seg, p2 + seg);
          }
        }
      });
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', buf(P, 3));
      g.setAttribute('normal', buf(N, 3));
      g.setAttribute('color', buf(C, 3));
      g.setAttribute('aW', buf(W, 2));
      g.setIndex(I);
      g.computeBoundingSphere();
      g.computeBoundingBox();
      return g;
    },
  };
  return A;
}
const PLANT = {
  fern(r) {
    const s = sprout();
    for (let f = 0; f < 10; f++) {
      const a = (f / 10) * 6.283 + r.range(-0.2, 0.2),
        L = r.range(0.75, 1.05),
        up = r.range(0.55, 0.95),
        dx = Math.cos(a),
        dz = Math.sin(a),
        pt = k => [dx * L * k, up * (k * 1.7 - k * k * 1.35), dz * L * k];
      const n = 9;
      for (let i = 1; i <= n; i++) {
        const k = i / n,
          p = pt(k),
          q = pt(Math.min(1, k + 0.13)),
          w = 0.24 * Math.sin(Math.min(1, k * 1.15 + 0.12) * 3.0) + 0.02,
          c0 = s.mix(0x1f5e38, 0x5fae45, k),
          c1 = s.mix(0x3f8f3e, 0xb4dc5e, k);
        for (const e of [-1, 1]) {
          const nn = [dx * 0.3 - dz * e * 0.25, 0.9, dz * 0.3 + dx * e * 0.25];
          const o = s.v(p[0], p[1], p[2], nn, c0, k * 0.7),
            o2 = s.v(pt(k + 0.07)[0], pt(Math.min(1, k + 0.07))[1], pt(k + 0.07)[2], nn, c0, k * 0.7),
            t = s.v(q[0] - dz * e * w, q[1] - w * 0.32, q[2] + dx * e * w, nn, c1, k * 0.9);
          s.t(o, o2, t);
        }
      }
    }
    return s.done();
  },
  mushroom(r, glow) {
    const s = sprout(),
      cap = glow ? [0x0c6f86, 0x23c8d8, 0x9ffcf0, 0x18a5c0] : [0x7a1f28, 0xd8443a, 0xff8a5a, 0xc23a34],
      st = glow ? [0x2f5570, 0x9fe8ea] : [0xb59a80, 0xfff0d8];
    const list = glow
      ? [
          [0, 0, 1],
          [0.42, 0.12, 0.62],
          [-0.3, 0.3, 0.5],
          [0.05, -0.4, 0.38],
        ]
      : [
          [0, 0, 1],
          [0.42, 0.16, 0.55],
          [-0.26, 0.32, 0.4],
        ];
    for (const [x, z, k] of list) {
      const h = 0.62 * k * r.range(0.9, 1.2),
        R = 0.4 * k,
        t = r.range(-0.15, 0.15);
      s.lathe(
        [
          [0.1 * k, -0.05],
          [0.075 * k, h * 0.5],
          [0.09 * k, h],
        ],
        7,
        [st[0], st[1], st[1]],
        x,
        0,
        z,
        glow ? 0.25 : 0,
        0.12,
        t,
      );
      s.lathe(
        [
          [0.07 * k, h * 0.92],
          [R * 0.92, h * 0.86],
          [R, h * 0.97],
          [R * 0.82, h + R * 0.38],
          [R * 0.45, h + R * 0.66],
          [0.001, h + R * 0.74],
        ],
        11,
        [st[0], glow ? 0x7ff5ee : 0xf6d9b8, cap[1], cap[1], cap[2], cap[2]],
        x,
        0,
        z,
        glow ? [0.4, 1.5, 0.8, 0.55, 0.7, 0.8] : 0,
        0.14,
        t,
      );
      if (!glow)
        for (let i = 0; i < 6; i++) {
          const a = (i / 5) * 6.283 + x * 9,
            q = i ? 0.62 : 0,
            yy = h + R * (i ? 0.55 : 0.76),
            X = x + Math.cos(a) * R * q + yy * t,
            Z = z + Math.sin(a) * R * q,
            w = 0.07 * k * r.range(0.8, 1.3);
          const c = s.v(X, yy + 0.015, Z, [0, 1, 0], 0xfff6e0, 0.14);
          const rg = [];
          for (let j = 0; j < 6; j++) {
            const b = (j / 6) * 6.283;
            rg.push(
              s.v(
                X + Math.cos(b) * w,
                yy + 0.004 - Math.cos(b - a) * w * (i ? 0.55 : 0),
                Z + Math.sin(b) * w,
                [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4],
                0xfff0d2,
                0.14,
              ),
            );
          }
          rg.forEach((v, j) => s.t(c, rg[(j + 1) % 6], v));
        }
    }
    return s.done();
  },
  flower(r) {
    const s = sprout();
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + r(),
        d = k ? r.range(0.14, 0.32) : 0,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d,
        h = r.range(0.5, 0.85),
        tx = x + r.range(-0.1, 0.1),
        tz = z + r.range(-0.1, 0.1);
      s.strip(
        [
          [x, 0, z],
          [(x + tx) / 2, h * 0.5, (z + tz) / 2 + 0.02],
          [tx, h, tz],
        ],
        () => 0.016,
        0x3f8a40,
        0x74b84e,
        0.8,
      );
      for (const e of [k * 2.4])
        s.strip(
          [
            [x, 0.04, z],
            [x + Math.cos(a + e) * 0.16, 0.2, z + Math.sin(a + e) * 0.16],
            [x + Math.cos(a + e) * 0.3, 0.2, z + Math.sin(a + e) * 0.3],
          ],
          q => 0.055 * Math.sin((q * 0.85 + 0.12) * 3.14),
          0x2c6e38,
          0x7cba4c,
          0.2,
        );
      const c = [tx, h, tz],
        n = 6,
        R = r.range(0.13, 0.18);
      for (let i = 0; i < n; i++) {
        const b = (i / n) * 6.283,
          p = (t, q, y) => [c[0] + Math.cos(b + t) * q, c[1] + y, c[2] + Math.sin(b + t) * q],
          nn = [Math.cos(b) * 0.3, 0.95, Math.sin(b) * 0.3],
          o = s.v(...c, nn, 0xc8a8b4, 0.8),
          a1 = s.v(...p(-0.44, R * 0.66, 0.06), nn, 0xf4e8ec, 0.82),
          a2 = s.v(...p(-0.27, R * 1.12, 0.035), nn, 0xffffff, 0.84),
          a3 = s.v(...p(0.27, R * 1.12, 0.035), nn, 0xffffff, 0.84),
          a4 = s.v(...p(0.44, R * 0.66, 0.06), nn, 0xf4e8ec, 0.82);
        s.t(o, a2, a1, o, a3, a2, o, a4, a3);
      }
      s.lathe(
        [
          [0.052, 0.04],
          [0.001, 0.085],
        ],
        5,
        [0xe89a24, 0xffe07a],
        c[0],
        c[1],
        c[2],
        0.12,
        0.82,
      );
    }
    return s.done();
  },
  reed(r) {
    const s = sprout();
    for (let i = 0; i < 11; i++) {
      const a = r() * 6.283,
        d = r.range(0.02, 0.3),
        h = r.range(1.1, 2.1),
        l = r.range(0.15, 0.55),
        x = Math.cos(a) * d,
        z = Math.sin(a) * d;
      s.strip(
        [
          [x, -0.2, z],
          [x + Math.cos(a) * l * 0.2, h * 0.45, z + Math.sin(a) * l * 0.2],
          [x + Math.cos(a) * l * 0.6, h * 0.85, z + Math.sin(a) * l * 0.6],
          [x + Math.cos(a) * l * 1.15, h * 0.97, z + Math.sin(a) * l * 1.15],
        ],
        k => 0.05 * (1 - k * 0.95),
        0x2f6a46,
        0xb6cf66,
        1,
        [Math.cos(a) * 0.4, 0.8, Math.sin(a) * 0.4],
      );
    }
    for (let i = 0; i < 3; i++) {
      const a = i * 2.2,
        x = Math.cos(a) * 0.15,
        z = Math.sin(a) * 0.15,
        h = r.range(1.5, 2.1);
      s.strip(
        [
          [x, 0, z],
          [x, h * 0.5, z + 0.01],
          [x, h, z],
        ],
        () => 0.014,
        0x4f7a42,
        0x9fb060,
        0.9,
      );
      s.lathe(
        [
          [0.001, 0],
          [0.055, 0.04],
          [0.058, 0.32],
          [0.001, 0.37],
        ],
        7,
        [0x5a3420, 0x7a4526, 0x9a5c34, 0xc08a58],
        x,
        h - 0.1,
        z,
        0,
        0.92,
      );
    }
    return s.done();
  },
};
function plantMaterial(glow) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    u = { pGlow: { value: glow } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, u);
    s.vertexShader =
      `attribute vec2 aW; varying vec3 vPl; uniform vec3 uPlayer;\n${WIND_GLSL}\n` +
      s.vertexShader
        .replace(
          '#include <project_vertex>',
          `mat4 hM = modelMatrix;\n#ifdef USE_INSTANCING\n hM = hM * instanceMatrix;\n#endif\n vec4 cw = hM * vec4(transformed, 1.); vec3 org = hM[3].xyz; vec3 lw = houseWind(org.xz); float ls = length(hM[1].xyz); cw.xz += (lw.xz * .3 + vec2(sin(uTime * 2.1 + org.x), cos(uTime * 1.7 + org.z)) * .02) * aW.x * ls; vec2 ps = cw.xz - uPlayer.xz; float pd = length(ps); float pk = (1. - smoothstep(.3, 1.2, pd)) * (1. - smoothstep(.8, 2.2, abs(org.y - uPlayer.y))) * aW.x; cw.xz += ps / max(pd, .05) * pk * .4; cw.y -= pk * .2; vPl = vec3(aW.y, fract(org.x * .61 + org.z * .37), aW.x); vec4 mvPosition = viewMatrix * cw; gl_Position = projectionMatrix * mvPosition;`,
        )
        .replace('#include <worldpos_vertex>', '#if defined( USE_SHADOWMAP )\n vec4 worldPosition = cw;\n#endif');
    s.fragmentShader =
      `varying vec3 vPl; uniform float uTime, pGlow; uniform vec3 uSunColor;\n` +
      s.fragmentShader
        .replace('#include <normal_fragment_begin>', NOFLIP)
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n diffuseColor.rgb *= mix(vec3(.88, .97, 1.08), vec3(1.12, 1.02, .88), vPl.y);',
        )
        .replace(
          '#include <opaque_fragment>',
          'outgoingLight += diffuseColor.rgb * vPl.x * (.3 + pGlow * (.8 + .25 * sin(uTime * 1.4 + vPl.y * 30.)) * 2.2);\n#include <opaque_fragment>',
        );
  };
  m.customProgramCacheKey = () => 'plant2';
  return m;
}
const plantGeo = new Map();
const pGeo = (k, v, f) => {
  const q = k + v;
  if (!plantGeo.has(q)) plantGeo.set(q, f(rng(v * 31 + k.length * 7 + 3)));
  return plantGeo.get(q);
};
const PETALS = [0xffffff, 0xffc53d, 0xff7fa6, 0x8c93ff, 0xff8a4d];
/** kind 'bush'|'fern'|'mushroom'|'flower'|'reed'|'vine'|'glowshroom' ; list like createTrees (vine: pos is where it hangs FROM, about 3 units long at scale 1). opts {colors, shadow} */
export function createPlants(kind, list, opts = {}) {
  const g = new THREE.Group();
  g.userData.noCollide = true;
  g.name = 'plants_' + kind;
  g.update = () => {};
  if (!list.length) return g;
  const NV = Math.min(2, list.length);
  if (kind === 'bush' || kind === 'vine') {
    const { m, d } = leafMaterial(kind, opts.colors);
    for (let v = 0; v < NV; v++) {
      const geo = pGeo(kind, v, r => {
        if (kind === 'bush') {
          const b = [[0, 0.42, 0, 0.62]];
          for (let i = 0; i < 4; i++) {
            const a = i * 1.57 + r(),
              q = r.range(0.42, 0.66);
            b.push([Math.cos(a) * q, r.range(0.26, 0.42), Math.sin(a) * q, r.range(0.36, 0.5)]);
          }
          return cardGeometry(blobCards(b, r, { per: 38, size: 0.62 }), r);
        }
        const c = [];
        for (let k = 0; k < 4; k++) {
          const x = (k - 1.5) * 0.34 + r.range(-0.1, 0.1),
            L = r.range(1.6, 3.2);
          for (let y = 0; y < L; y += 0.26) {
            const q = 1 - y / L;
            c.push([
              x + Math.sin(y * 2 + k) * 0.06,
              -y,
              0.1 + r.range(-0.05, 0.08),
              r.range(-0.3, 0.3),
              0.35,
              0.9,
              0.2 * (0.55 + q * 0.6),
              0.24 * (0.55 + q * 0.6),
              0.35 + q * 0.55,
            ]);
          }
        }
        return cardGeometry(c, r);
      });
      const im = scatterMesh(
        geo,
        m,
        list.filter((_, i) => i % NV === v),
        { tint: true, cast: opts.shadow ?? kind === 'bush' },
      );
      im.customDepthMaterial = d;
      im.renderOrder = 4;
      thin(im, 1.6);
      g.add(im);
    }
    return g;
  }
  const key = kind === 'glowshroom' ? 'mushroom' : kind;
  if (!PLANT[key]) {
    console.warn('no plant kind', kind);
    return g;
  }
  const m = plantMaterial(kind === 'glowshroom' ? 1 : 0);
  const L2 =
    kind === 'flower'
      ? list.map((t, i) => ({ ...t, tint: t.tint ?? (opts.colors ?? PETALS)[i % (opts.colors ?? PETALS).length] }))
      : list;
  for (let v = 0; v < NV; v++)
    g.add(
      thin(
        scatterMesh(
          pGeo(kind, v, r => PLANT[key](r, kind === 'glowshroom')),
          m,
          L2.filter((_, i) => i % NV === v),
          { tint: true, cast: opts.shadow ?? false },
        ),
        1,
      ),
    );
  return g;
}
