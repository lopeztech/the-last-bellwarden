// OWNER: field team. Tiny modelling kit: chunky vertex-painted shapes merged to at most three meshes (matte, brass, glow) so every hand-made object costs 1 to 3 draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stylize } from '../../gfx/materials.js';
export const C = {
  ink: 0x16263f,
  brass: 0xe9b44c,
  brassDark: 0x9a6424,
  cream: 0xfff0cf,
  cyan: 0x5fe3e0,
  coral: 0xff6b57,
  murk: 0x7b4bd6,
  stone: 0x9aa3ad,
  stoneDark: 0x5b6472,
  pale: 0xd9d2c2,
  wood: 0xa5643a,
  woodDark: 0x5f3a26,
  leaf: 0x6fae4a,
  rope: 0xcaa36a,
};
let mats;
export function materials() {
  if (mats) return mats;
  const matte = stylize(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }), {
    kind: 'prop',
  });
  const brass = stylize(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.45 }), {
    kind: 'prop',
    metal: true,
  });
  brass.roughness = 0.36;
  brass.metalness = 0.42;
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  glow.color.setScalar(1.7);
  matte.name = 'field_matte';
  brass.name = 'field_brass';
  glow.name = 'field_glow';
  return (mats = { matte, brass, glow });
}
/** Box with a real bevel: reads as carved, catches a highlight on every edge. Origin at its centre. */
export function chamferBox(w, h, d, b = 0.08, seg = 1) {
  b = Math.min(b, w / 2.01, h / 2.01, d / 2.01);
  const x = w / 2 - b,
    z = d / 2 - b,
    s = new THREE.Shape();
  s.moveTo(-x, -z);
  s.lineTo(x, -z);
  s.lineTo(x, z);
  s.lineTo(-x, z);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: h - b * 2,
    bevelEnabled: true,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: seg,
    steps: 1,
    curveSegments: 1,
  });
  g.rotateX(Math.PI / 2);
  g.translate(0, h / 2 - b, 0);
  return g;
}
/** Extruded outline (array of [x,y]) with bevel, centred in z */
export function plate(points, depth = 0.2, bevel = 0.04, holes = []) {
  const s = new THREE.Shape(points.map(p => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.01, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
    steps: 1,
    curveSegments: 6,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}
export const lathe = (pts, seg = 16) =>
  new THREE.LatheGeometry(
    pts.map(p => new THREE.Vector2(Math.max(p[0], 0.0001), p[1])),
    seg,
  );
export const cyl = (r1, r2, h, seg = 12) => new THREE.CylinderGeometry(r1, r2, h, seg);
export const ball = (r, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);
export const torus = (r, t, rs = 8, ts = 24, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc);
export const gem = (r, h, seg = 6) => {
  const g = mergeGeometries([
    new THREE.ConeGeometry(r, h * 0.62, seg).translate(0, h * 0.31, 0),
    new THREE.ConeGeometry(r, h * 0.38, seg).rotateX(Math.PI).translate(0, -h * 0.19, 0),
  ]);
  return g;
};
/** silhouette of a bell, foot at y=0, for lathes. r = lip radius, h = height */
export const bellProfile = (r, h) => [
  [r * 0.98, 0],
  [r, h * 0.05],
  [r * 0.93, h * 0.12],
  [r * 0.76, h * 0.28],
  [r * 0.66, h * 0.5],
  [r * 0.6, h * 0.7],
  [r * 0.48, h * 0.86],
  [r * 0.26, h * 0.96],
  [0, h],
];
const _c = new THREE.Color(),
  _c2 = new THREE.Color(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _s = new THREE.Vector3(),
  _p = new THREE.Vector3();
export class Parts {
  constructor() {
    this.b = { matte: [], brass: [], glow: [] };
  }
  /** add(geometry,{mat,color,low,pos,rot,scale,flat}) : low = colour at the bottom of the piece (painted gradient) */
  add(g, { mat = 'matte', color = 0xffffff, low, pos = [0, 0, 0], rot = [0, 0, 0], scale = 1, flat = false } = {}) {
    if (g.index) g = g.toNonIndexed();
    else g = g.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (flat) g.computeVertexNormals();
    g.computeBoundingBox();
    const { min, max } = g.boundingBox,
      n = g.attributes.position.count,
      a = new Float32Array(n * 3);
    _c.set(color);
    _c2.set(low ?? color);
    if (low === undefined && mat !== 'glow') _c2.multiplyScalar(0.7);
    for (let i = 0; i < n; i++) {
      const t = (g.attributes.position.getY(i) - min.y) / Math.max(1e-4, max.y - min.y),
        k = t * t * (3 - 2 * t);
      a[i * 3] = _c2.r + (_c.r - _c2.r) * k;
      a[i * 3 + 1] = _c2.g + (_c.g - _c2.g) * k;
      a[i * 3 + 2] = _c2.b + (_c.b - _c2.b) * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    _s.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
    g.applyMatrix4(_m.compose(_p.set(...pos), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], rot[3] ?? 'XYZ')), _s));
    this.b[mat].push(g);
    return this;
  }
  geometry(mat = 'matte') {
    return mergeGeometries(this.b[mat], false);
  }
  /** own: give this object its own glow material so its brightness can change alone (returned as group.glow) */
  build({ shadow = true, own = false } = {}) {
    const M = materials(),
      out = new THREE.Group();
    for (const k of ['matte', 'brass', 'glow']) {
      if (!this.b[k].length) continue;
      const m = new THREE.Mesh(mergeGeometries(this.b[k], false), k === 'glow' && own ? M.glow.clone() : M[k]);
      m.castShadow = shadow && k !== 'glow';
      m.receiveShadow = k !== 'glow';
      if (k === 'glow') m.userData.noCollide = true;
      out.add(m);
      out[k] = m;
    }
    return out;
  }
}
/** cache a built object by key and hand out cheap clones that share geometry and materials */
const cache = new Map();
export function stamp(key, f, { own = false } = {}) {
  if (!cache.has(key)) cache.set(key, f(new Parts()).build());
  const s = cache.get(key),
    g = new THREE.Group();
  for (const m of s.children) {
    const c = m.clone();
    if (own && m.material === materials().glow) {
      c.material = m.material.clone();
      g.glow = c;
    } else if (m.material === materials().glow) g.glow = c;
    else if (m.material === materials().brass) g.brass = c;
    else g.matte = c;
    g.add(c);
  }
  return g;
}

// ---- soft light: halo texture, light shafts, flames
let haloT;
export function haloTexture() {
  if (haloT) return haloT;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'),
    g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,.62)');
  g.addColorStop(0.45, 'rgba(255,255,255,.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return (haloT = new THREE.CanvasTexture(c));
}
export function halo(color, size = 1.6, opacity = 0.7) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  s.scale.setScalar(size);
  s.userData.noCollide = true;
  return s;
}
const SHAFT_V = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
const SHAFT_F = `uniform vec3 uColor; uniform float uAmt,uTime,uRays; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(abs(dot(vN,vV)),1.6); float r=.65+.35*sin(vUv.x*uRays*6.2832+uTime*.7)*sin(vUv.x*uRays*2.*6.2832-uTime*1.1); float h=pow(1.-vUv.y,1.5)*smoothstep(0.,.04,vUv.y); gl_FragColor=vec4(uColor*f*r*h*uAmt,1.); }`;

export const fieldTime = { value: 0 };
/** A soft column of light standing on its origin. .amount sets brightness */
export function shaft(color, { r0 = 0.5, r1 = 1.1, height = 6, amount = 1, rays = 5 } = {}) {
  const g = new THREE.CylinderGeometry(r1, r0, height, 24, 1, true);
  g.translate(0, height / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uAmt: { value: amount },
      uTime: fieldTime,
      uRays: { value: rays },
    },
    vertexShader: SHAFT_V,
    fragmentShader: SHAFT_F,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const o = new THREE.Mesh(g, m);
  o.userData.noCollide = true;
  o.renderOrder = 5;
  Object.defineProperty(o, 'amount', {
    get: () => m.uniforms.uAmt.value,
    set: v => {
      m.uniforms.uAmt.value = v;
      o.visible = v > 0.004;
    },
  });
  o.amount = amount;
  return o;
}
// flame: three crossed cards bent by noise in the vertex shader, painted in two hard-ish steps so it matches the chunky art
const FLAME_V = `uniform float uTime; varying vec2 vUv; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); float s=w.x*3.1+w.z*2.3; float k=uv.y*uv.y; w.x+=k*(sin(uTime*7.+s)*.12+sin(uTime*13.+s*2.)*.05); w.z+=k*(cos(uTime*6.3+s)*.12); w.y+=k*sin(uTime*11.+s)*.07; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FLAME_F = `uniform float uTime; uniform vec3 uA,uB,uC; varying vec2 vUv; float n(vec2 p){ return sin(p.x*7.+sin(p.y*5.-uTime*9.))*.5+sin(p.x*13.-p.y*9.+uTime*12.)*.25; } void main(){ vec2 p=vec2(vUv.x*2.-1.,vUv.y); float w=mix(.62,.05,pow(p.y,1.25))*smoothstep(-.12,.2,p.y); float d=abs(p.x)-w+n(p)*.13*p.y; float a=smoothstep(.06,-.03,d); if(a<.02) discard; float core=smoothstep(-.12,-.3,d+p.y*.3); float mid=smoothstep(0.,-.16,d+p.y*.12); vec3 c=mix(uA,uB,mid); c=mix(c,uC,core); gl_FragColor=vec4(c*1.7,a); }`;
const flameMats = new Map();
let flameG;
/** size = height. Colours: outer, mid, core */
export function flame(size = 1, colors = [0xff5a10, 0xffa826, 0xfff0a8]) {
  if (!flameG) {
    const q = r => {
      const g = new THREE.PlaneGeometry(0.8, 1, 1, 6);
      g.translate(0, 0.5, 0);
      g.rotateY(r);
      return g;
    };
    flameG = mergeGeometries([q(0), q(Math.PI / 3), q(-Math.PI / 3)]);
  }
  const k = colors.join();
  if (!flameMats.has(k))
    flameMats.set(
      k,
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: fieldTime,
          uA: { value: new THREE.Color(colors[0]) },
          uB: { value: new THREE.Color(colors[1]) },
          uC: { value: new THREE.Color(colors[2]) },
        },
        vertexShader: FLAME_V,
        fragmentShader: FLAME_F,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
  const m = new THREE.Mesh(flameG, flameMats.get(k));
  m.scale.setScalar(size);
  m.userData.noCollide = true;
  m.renderOrder = 4;
  return m;
}
