// OWNER: graphics. Stylised water and waterfalls. createWater(geometryXZ, {level, color, deep, foam, flow, sky}) -> Mesh with .update(dt)
import * as THREE from 'three';
import { U } from './materials.js';
import { FOG, FOG_PARS } from './chunks.js';
/** last frame's colour and depth, supplied by the renderer: gives shoreline foam and refraction without a second scene pass */
export const WATER = {
  seen: false,
  uHistC: { value: null },
  uHistD: { value: null },
  uHistVP: { value: new THREE.Matrix4() },
  uHistOn: { value: 0 },
};
export function createWater(geometry, o = {}) {
  const c = v => ({ value: new THREE.Color(v) }),
    u = {
      uTime: U.uTime,
      uNoise: U.uNoise,
      uSunDir: U.uSunDir,
      uSunColor: U.uSunColor,
      uSkyTop: U.uSkyTop,
      uSkyLow: U.uSkyLow,
      uPlayer: U.uPlayer,
      uHistC: WATER.uHistC,
      uHistD: WATER.uHistD,
      uHistVP: WATER.uHistVP,
      uHistOn: WATER.uHistOn,
      houseFog: { value: FOG },
      fogColor: { value: new THREE.Color() },
      uFogD: { value: 0 },
      uShallow: c(o.color ?? 0x4fd6cf),
      uDeep: c(o.deep ?? 0x14669e),
      uFoam: c(o.foam ?? 0xf4fffb),
      uFlow: { value: new THREE.Vector2(o.flow?.x ?? 0.22, o.flow?.z ?? o.flow?.y ?? 0.12) },
      uSkyK: { value: o.sky ?? 0.75 },
      uClear: { value: o.clarity ?? 2.6 },
      uGlow: { value: o.glow ?? 0 },
    };
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    side: THREE.DoubleSide,
    uniforms: u,
    vertexShader: `uniform float uTime; varying vec3 vW; varying float vZ; void main(){ vec4 w = modelMatrix * vec4(position, 1.); w.y += (sin(w.x * .7 + uTime * 1.1) + sin(w.z * .9 - uTime * 1.3)) * .022; vW = w.xyz; vec4 v = viewMatrix * w; vZ = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */ `uniform float uTime, uHistOn, uFogD, uSkyK, uClear, uGlow; uniform sampler2D uNoise, uHistC, uHistD; uniform mat4 uHistVP; uniform vec3 uSunDir, uSunColor, uSkyTop, uSkyLow, uShallow, uDeep, uFoam, uPlayer, fogColor; uniform vec2 uFlow; varying vec3 vW; varying float vZ; ${FOG_PARS}
      float cell(vec2 p){ return texture2D(uNoise, p).g; }
      void main(){ vec3 ray = vW - cameraPosition, V = normalize(ray); vec2 p = vW.xz, f = uFlow * uTime; vec4 a = texture2D(uNoise, p * .055 + f * .09), b = texture2D(uNoise, p * .13 - f.yx * .11 + .4), d = texture2D(uNoise, p * .31 + f * .2); vec2 n = (a.rg - .5) * .9 + (b.gr - .5) * .7 + (d.rg - .5) * .35; vec3 N = normalize(vec3(n.x * .55, 1., n.y * .55));
        vec3 L = min(uSunColor * .78 + uSkyLow * .26, vec3(1.15)); vec4 h = uHistVP * vec4(vW, 1.); vec2 uv = h.xy / h.w * .5 + .5; float self = h.w; float bed = 6., raw = 6.; vec3 under = uDeep; if (uHistOn > .5 && all(greaterThan(uv, vec2(.002))) && all(lessThan(uv, vec2(.998)))) { vec2 hx = 1.5 / vec2(textureSize(uHistD, 0)); raw = max(max(texture2D(uHistD, uv + hx).r, texture2D(uHistD, uv - hx).r), max(texture2D(uHistD, uv + vec2(hx.x, -hx.y)).r, texture2D(uHistD, uv + vec2(-hx.x, hx.y)).r)) - self; if (raw < -.15) raw = 6.; vec2 ru = uv + n * .022 * clamp(raw, 0., 1.); float rd = texture2D(uHistD, ru).r - self; if (rd < .02) { rd = raw; ru = uv; } bed = max(rd, 0.); under = texture2D(uHistC, ru).rgb; }
        float dep = bed * max(-V.y, .12), sh = max(raw, 0.) * max(-V.y, .12); float k = 1. - exp(-dep * uClear * .42); vec3 body = mix(uShallow, uDeep, smoothstep(0., 1.6, dep)) * L; vec3 c = mix(under * mix(vec3(1.), uShallow * 1.25, .55), body, clamp(k + .22, 0., .96));
        float ca = 1. - cell(p * .16 + n * .05 + f * .05), cb = 1. - cell(p * .16 * 1.37 - n * .05 - f * .06 + .5); float caus = pow(smoothstep(.3, .75, min(ca, cb) + .12), 2.); c += uShallow * uSunColor * caus * .55 * (1. - smoothstep(.4, 2.4, dep)); float lace = smoothstep(.6, .66, 1. - cell(p * .085 + n * .035 + f * .04)); c = mix(c, uFoam * L, lace * .16 * smoothstep(.25, .9, dep));
        float fr = pow(1. - max(dot(N, -V), 0.), 4.); vec3 R = reflect(V, N); vec3 sky = mix(uSkyLow, uSkyTop, smoothstep(.05, .7, R.y)); c = mix(c, sky, (.05 + .8 * fr) * uSkyK); float sp = pow(max(dot(R, uSunDir), 0.), 90.); float tw = texture2D(uNoise, p * .9 + uTime * .11).a * texture2D(uNoise, p * .71 - uTime * .09).a; c += uSunColor * (sp * 1.1 + smoothstep(.55, .75, tw) * pow(max(dot(R, uSunDir), 0.), 7.) * 2.6);
        float wob = b.g * .55 + d.r * .45; float fo = 1. - smoothstep(.0, .12 + .22 * wob, sh); float ring = sin((sh * 11. - uTime * 1.7) + a.r * 5.); fo = max(fo, smoothstep(.55, .95, ring) * (1. - smoothstep(.1, .5, sh)) * smoothstep(.35, .6, wob + .12)); float pd = length(p - uPlayer.xz); if (abs(uPlayer.y - vW.y) < 1.6) { float r2 = sin(pd * 9. - uTime * 9.) * exp(-pd * 1.5); fo = max(fo, smoothstep(.22, .5, r2) * .7); } fo *= uHistOn;
        c = mix(c, uFoam * L, clamp(fo, 0., 1.) * .92); c += uShallow * uGlow * (.35 + caus); c = houseFogMix(c, ray, fogColor, uFogD); gl_FragColor = vec4(c, clamp(smoothstep(0., .05, sh + (1. - uHistOn)) + fo, 0., 1.)); }`,
  });
  const me = new THREE.Mesh(geometry, m);
  if (o.level !== undefined) me.position.y = o.level;
  me.userData.noCollide = true;
  me.renderOrder = 1;
  me.name = 'water';
  me.onBeforeRender = (_, s) => {
    WATER.seen = true;
    if (s.fog) {
      u.fogColor.value.copy(s.fog.color);
      u.uFogD.value = s.fog.density ?? 0;
    }
  };
  me.update = () => {};
  return me;
}
/** Vertical waterfall ribbon from top to bottom (falls off an island edge). base:true adds foam and mist where it lands. */
export function createWaterfall({ top, width = 3, height = 20, yaw = 0, base = true, color = 0x5fd4e4, out = 0.8 }) {
  const P = [],
    K = [],
    I = [];
  const quad = (p, uv) => {
    const b = P.length / 3;
    p.forEach((q, i) => {
      P.push(...q);
      K.push(...uv[i]);
    });
    return b;
  };
  const grid = (nx, ny, f) => {
    const b = P.length / 3;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const [p, k] = f(i / nx, j / ny);
        P.push(...p);
        K.push(...k);
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = b + j * (nx + 1) + i,
          c = a + nx + 1;
        I.push(a, c, a + 1, a + 1, c, c + 1);
      }
  };
  const arc = v => out * (1 - Math.exp(-v * height * 0.55));
  for (const [L, w, z] of [
    [0, 1, 0],
    [1, 0.66, 0.22],
  ])
    grid(6, 18, (x, y) => {
      const s = (x - 0.5) * width * w * (1 + y * 0.22),
        y2 = -Math.max(0, y - 0.035) * height;
      return [
        [
          s,
          y2 + (y < 0.035 ? 0.06 : 0),
          arc(y) * (1 + z) - (y < 0.035 ? 0.8 * (1 - y / 0.035) : 0) + Math.cos((x - 0.5) * 3) * 0.22 * (1 + z),
        ],
        [x, y, L, 0],
      ];
    });
  if (base) {
    grid(10, 3, (x, y) => {
      const a = x * 6.283,
        r = (0.15 + y * 0.95) * width;
      return [
        [Math.cos(a) * r, -height + 0.1, arc(1) + Math.sin(a) * r * 0.7],
        [x, y, 2, 0],
      ];
    });
    for (let i = 0; i < 7; i++) {
      const b = quad(
        [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ].map(() => [
          (((i * 0.618) % 1) - 0.5) * width * 1.1,
          -height + 0.3,
          arc(1) + (((i * 0.37) % 1) - 0.3) * width * 0.5,
        ]),
        [
          [0, 0, 3, i],
          [1, 0, 3, i],
          [1, 1, 3, i],
          [0, 1, 3, i],
        ],
      );
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4));
  g.setIndex(I);
  g.computeBoundingSphere();
  g.boundingSphere.radius += width;
  const u = {
    uTime: U.uTime,
    uNoise: U.uNoise,
    uSunColor: U.uSunColor,
    uSkyLow: U.uSkyLow,
    houseFog: { value: FOG },
    fogColor: { value: new THREE.Color() },
    uFogD: { value: 0 },
    uC: { value: new THREE.Color(color) },
    uS: { value: new THREE.Vector2(width, height) },
  };
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    side: THREE.DoubleSide,
    uniforms: u,
    vertexShader: `attribute vec4 aK; varying vec4 vK; varying vec3 vR; uniform float uTime; uniform vec2 uS; void main(){ vK = aK; vec4 w = modelMatrix * vec4(position, 1.); if (aK.z > 2.5) { float l = fract(uTime * .32 + aK.w * .143); vec2 q = (aK.xy - .5) * uS.x * (.7 + 1.5 * l); vec3 rt = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y); w.xyz += rt * (q.x + sin(aK.w * 7.) * l) + up * q.y; w.y += l * uS.x * .8; vK.w = l; } else if (aK.z < 1.5) w.xz += normalize(modelMatrix[0].xz) * sin(aK.y * 9. - uTime * 3.) * .05 * aK.y; vR = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec4 vK; varying vec3 vR; uniform float uTime, uFogD; uniform vec2 uS; uniform sampler2D uNoise; uniform vec3 uC, uSunColor, uSkyLow, fogColor; ${FOG_PARS} void main(){ vec3 c; float a; vec3 L = min(uSunColor * .78 + uSkyLow * .26, vec3(1.15)), wh = vec3(.95, 1., 1.) * L;
      if (vK.z < 1.5) { vec2 q = vec2(vK.x * uS.x, vK.y * uS.y); float s = texture2D(uNoise, vec2(q.x * .22 + vK.z * .3, q.y * .028 - uTime * (.42 + .16 * vK.z))).r, t = texture2D(uNoise, vec2(q.x * .5, q.y * .055 - uTime * .7)).g; float e = smoothstep(0., .16, vK.x + (t - .5) * .2) * smoothstep(0., .16, 1. - vK.x + (s - .5) * .2); float st = smoothstep(.42, .62, s * .6 + t * .4); c = mix(uC * L, wh, clamp(st + smoothstep(.8, 1., vK.y) * .7 + smoothstep(.06, .0, vK.y) * .5, 0., 1.)); a = e * mix(.72, .97, st) * (vK.z < .5 ? 1. : smoothstep(.45, .62, t) * .8) * smoothstep(1., .93, vK.y); }
      else if (vK.z < 2.5) { float n = texture2D(uNoise, vec2(vK.x * 3., vK.y * .5 - uTime * .25)).g; a = smoothstep(.35 + vK.y * .4, .5 + vK.y * .4, n) * (1. - vK.y); c = wh; }
      else { vec2 q = vK.xy - .5; float n = texture2D(uNoise, vK.xy * .35 + vec2(vK.w, uTime * .05)).r; a = smoothstep(.5, .08, length(q) + (n - .5) * .3) * .34 * sin(vK.w * 3.1416); c = wh; }
      if (a < .01) discard; c = houseFogMix(c, vR, fogColor, uFogD); gl_FragColor = vec4(c, a); }`,
  });
  const me = new THREE.Mesh(g, m);
  me.position.copy(top);
  me.rotation.y = yaw;
  me.userData.noCollide = true;
  me.renderOrder = 2;
  me.name = 'waterfall';
  me.onBeforeRender = (_, s) => {
    if (s.fog) {
      u.fogColor.value.copy(s.fog.color);
      u.uFogD.value = s.fog.density ?? 0;
    }
  };
  me.update = () => {};
  return me;
}
