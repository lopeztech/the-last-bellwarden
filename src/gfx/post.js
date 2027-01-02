// OWNER: graphics. Screen passes: bloom, sun shafts, depth of field, final grade, and the scene wipes (shatter, iris, fade).
import * as THREE from 'three';
import { MipmapBlurPass, EffectPass, SMAAEffect, SMAAPreset, EdgeDetectionMode } from 'postprocessing';
import { G, rng, clamp } from '../core/ctx.js';
import { U } from './materials.js';
/** Soft shadows in corners. Only the two upper tiers draw them, so phones, which never use those, are spared the download. */
let AOPass = null,
  asked = null;
export const loadAO = () =>
  (asked ??= import('n8ao').then(
    m => {
      AOPass = m.N8AOPostPass;
    },
    e => console.warn('no soft shadows', e), // the game looks a little flatter without them, and plays the same
  ));
const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
  sc = new THREE.Scene(),
  quad = new THREE.Mesh(tri);
quad.frustumCulled = false;
sc.add(quad);
sc.matrixWorldAutoUpdate = false;
const pass = (fs, uniforms, o = {}) =>
  new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: fs,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    ...o,
  });
export function draw(r, mat, target) {
  quad.material = mat;
  r.setRenderTarget(target);
  r.render(sc, cam);
}
const rt = (type = THREE.HalfFloatType, o = {}) =>
  new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, ...o });
const V = v => ({ value: v }),
  HASH = 'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }';
const NEUTRAL = /* glsl */ `vec3 tone(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o * .6; float p = max(c.r, max(c.g, c.b)); const float s = .7; if (p < s) return c; float d = 1. - s, n = 1. - d * d / (p + d - s); c *= n / p; float g = 1. - 1. / (.11 * (p - n) + 1.); return mix(c, vec3(n), g); }`;

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.half = rt();
    this.shaftA = rt();
    this.shaftB = rt();
    this.dofA = rt();
    this.dofB = rt();
    this.ldr = rt(THREE.UnsignedByteType);
    this.histC = rt();
    this.histD = rt(THREE.HalfFloatType, { format: THREE.RedFormat });
    this.black = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    this.black.needsUpdate = true;
    this.bright = pass(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float th; vec3 s(vec2 o){ return min(texture2D(t, vUv + o * px).rgb, vec3(24.)); } void main(){ vec3 a = s(vec2(-1., -1.)), b = s(vec2(1., -1.)), c = s(vec2(-1., 1.)), d = s(vec2(1., 1.)); vec4 w = 1. / (1. + vec4(dot(a, vec3(.33)), dot(b, vec3(.33)), dot(c, vec3(.33)), dot(d, vec3(.33)))); vec3 q = (a * w.x + b * w.y + c * w.z + d * w.w) / dot(w, vec4(1.)); float m = max(q.r, max(q.g, q.b)); gl_FragColor = vec4(q * smoothstep(th * .82, th * 1.55, m), 1.); }`,
      { t: V(null), px: V(new THREE.Vector2()), th: V(1) },
    );
    this.blur = new MipmapBlurPass();
    this.blur.levels = 7;
    this.blur.radius = 0.78;
    this.blur.initialize(renderer, false, THREE.HalfFloatType);
    this.shaft = pass(
      `varying vec2 vUv; uniform sampler2D t, d; uniform vec2 sun; uniform float k, first, asp; ${HASH} void main(){ vec2 st = (sun - vUv) * k / 12.; vec2 p = vUv + st * ign(gl_FragCoord.xy); vec3 a = vec3(0.); for (int i = 0; i < 12; i++) { vec2 q = clamp(p, .001, .999); vec3 c = texture2D(t, q).rgb; if (first > .5) { vec2 g = (q - sun) * vec2(asp, 1.); c = min(c, vec3(3.)) * step(.99999, texture2D(d, q).r) * exp(-dot(g, g) * 5.); } a += c; p += st; } gl_FragColor = vec4(a / 12., 1.); }`,
      { t: V(null), d: V(null), sun: V(new THREE.Vector2()), k: V(0.5), first: V(1), asp: V(1) },
    );
    this.lin = 'uniform vec2 nf; float lz(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }';
    this.dofPre = pass(
      `varying vec2 vUv; uniform sampler2D t, d; uniform vec3 f; ${this.lin} void main(){ float z = lz(texture2D(d, vUv).r); float c = z > f.x ? (z - f.x - f.x * .12) / (f.x * 1.1 + 1.) : (f.x * .55 - z) / f.x * .8; gl_FragColor = vec4(min(texture2D(t, vUv).rgb, vec3(8.)), clamp(c, 0., 1.) * f.y); }`,
      { t: V(null), d: V(null), f: V(new THREE.Vector3(10, 0, 0)), nf: V(new THREE.Vector2()) },
    );
    this.dofBlur = pass(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; ${HASH} void main(){ vec4 c = texture2D(t, vUv); vec3 a = c.rgb; float w = 1.; float ph = ign(gl_FragCoord.xy) * 6.283; for (int i = 0; i < 26; i++) { float r = sqrt((float(i) + .5) / 26.), th = float(i) * 2.39996 + ph; vec4 s = texture2D(t, vUv + vec2(cos(th), sin(th)) * r * px); float k = smoothstep(r - .25, r + .05, max(s.a, c.a * .6)); float b = 1. + dot(s.rgb, vec3(.33)); a += s.rgb * k * b; w += k * b; } gl_FragColor = vec4(a / w, c.a); }`,
      { t: V(null), px: V(new THREE.Vector2()) },
    );
    this.histCopy = pass('varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, vUv); }', {
      t: V(null),
    });
    this.histDepth = pass(
      `varying vec2 vUv; uniform sampler2D d; ${this.lin} void main(){ gl_FragColor = vec4(lz(texture2D(d, vUv).r)); }`,
      { d: V(null), nf: V(new THREE.Vector2()) },
    );
    this.grade = pass(
      /* glsl */ `varying vec2 vUv; uniform sampler2D tScene, tBloom, tShaft, tDof, tDepth; uniform vec2 px, nf; uniform float uBloom, uShaft, uDof, uEdges, uExposure, uSat, uContrast, uShadowAmt, uHighAmt, uLift, uVig, uPunch; uniform vec3 uShadowTint, uHighTint, uSunC; uniform vec4 uFlash; ${HASH} ${NEUTRAL}
      void main(){ vec2 uv = vUv; if (uPunch > 0.) uv = mix(uv, vec2(.5), uPunch * .05); vec3 c = texture2D(tScene, uv).rgb;
        if (uEdges > 0.) { float d = texture2D(tDepth, uv).r; if (d < .9999) { float z = nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); float l = texture2D(tDepth, uv + vec2(px.x, 0.)).r + texture2D(tDepth, uv - vec2(px.x, 0.)).r + texture2D(tDepth, uv + vec2(0., px.y)).r + texture2D(tDepth, uv - vec2(0., px.y)).r - 4. * d; float k = l * z / (nf.x * px.y * 1.1); float f = 1. - smoothstep(14., 34., z); c *= 1. + uEdges * f * (smoothstep(.35, 1.5, k) * (1. - smoothstep(3., 7., k)) * .55 - smoothstep(.35, 1.6, -k) * (1. - smoothstep(4., 9., -k)) * .32); } }
        if (uDof > 0.) { vec4 b = texture2D(tDof, uv); c = mix(c, b.rgb, smoothstep(.04, .35, b.a)); }
        c += texture2D(tBloom, uv).rgb * uBloom; if (uShaft > 0.) c += texture2D(tShaft, uv).rgb * uSunC * uShaft; c *= uExposure;
        float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, uSat), 0.); float sh = 1. - smoothstep(0., .42, l), hi = smoothstep(.35, 1.2, l); c += (uShadowTint - dot(uShadowTint, vec3(.333))) * sh * uShadowAmt * (l + .03) * 5. + uShadowTint * sh * uShadowAmt * .05; c *= mix(vec3(1.), uHighTint * 1.18, hi * uHighAmt); c = max(c + uLift, 0.);
        c = tone(c); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), (uContrast - 1.) * 2.4); vec2 q = (vUv - .5) * vec2(1.05, 1.); float v = smoothstep(.28, .92, dot(q, q) * 2.); c = mix(c, c * vec3(.32, .36, .55), v * uVig); c = mix(c, uFlash.rgb, uFlash.a); c += (ign(gl_FragCoord.xy) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`,
      {
        tScene: V(null),
        tBloom: V(null),
        tShaft: V(null),
        tDof: V(null),
        tDepth: V(null),
        px: V(new THREE.Vector2()),
        nf: V(new THREE.Vector2()),
        uBloom: V(0.5),
        uShaft: V(0),
        uDof: V(0),
        uEdges: V(0),
        uExposure: V(1),
        uSat: V(1),
        uContrast: V(1),
        uShadowAmt: V(0),
        uHighAmt: V(0),
        uLift: V(0),
        uVig: V(0.3),
        uPunch: V(0),
        uShadowTint: V(new THREE.Color()),
        uHighTint: V(new THREE.Color()),
        uSunC: V(new THREE.Color()),
        uFlash: V(new THREE.Vector4(1, 1, 1, 0)),
      },
    );
    this.copy = pass(
      'varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.); }',
      { t: V(null) },
    );
    this.smaa = new SMAAEffect({ preset: SMAAPreset.HIGH, edgeDetectionMode: EdgeDetectionMode.COLOR });
    this.smaaPass = new EffectPass(new THREE.PerspectiveCamera(), this.smaa);
    this.smaaPass.initialize(renderer, false, THREE.UnsignedByteType);
    this.smaaPass.encodeOutput = false;
    this.smaaPass.renderToScreen = true;
    this.ao = null;
    this.wipe = new Wipe();
    this.q = {};
    this.histValid = false;
  }
  setAO(scene, camera, on) {
    if (!on) return;
    if (!AOPass) return void loadAO();
    if (!this.ao) {
      const a = (this.ao = new AOPass(scene, camera, this.w, this.h));
      a.autoDetectTransparency = false;
      const c = a.configuration;
      c.halfRes = true;
      c.aoRadius = 1.6;
      c.distanceFalloff = 0.6;
      c.intensity = 2.6;
      c.color = new THREE.Color(0x101a3c);
      c.gammaCorrection = false;
      a.setQualityMode('Low');
      c.denoiseSamples = 8;
      a.copyQuad.material.dispose();
      a.copyQuad = { render() {}, material: { uniforms: { tDiffuse: {} } } };
      a.setSize(this.w, this.h);
    }
    this.ao.scene = scene;
    this.ao.camera = camera;
  }
  configure(q, w, h) {
    this.q = q;
    this.w = w;
    this.h = h;
    const hw = Math.max(2, w >> 1),
      hh = Math.max(2, h >> 1);
    this.scene.setSize(w, h);
    this.ldr.setSize(w, h);
    this.half.setSize(hw, hh);
    this.histC.setSize(hw, hh);
    this.histD.setSize(hw, hh);
    this.shaftA.setSize(w >> 2, h >> 2);
    this.shaftB.setSize(w >> 2, h >> 2);
    const dd = q.dofDiv ?? 2,
      dw = Math.max(2, Math.floor(w / dd)),
      dh = Math.max(2, Math.floor(h / dd));
    this.dofA.setSize(dw, dh);
    this.dofB.setSize(dw, dh);
    if (this.blur.levels !== q.bloomLevels) this.blur.levels = q.bloomLevels;
    this.blur.setSize(hw, hh);
    if (this.ao) {
      this.ao.configuration.aoSamples = q.aoSamples || 8;
      this.ao.setSize(w, h);
    }
    if (this._smaa !== q.smaa) {
      this._smaa = q.smaa;
      this.smaa.applyPreset(q.smaa === 2 ? SMAAPreset.HIGH : SMAAPreset.LOW);
    } // a preset rebuilds shaders, so not on every resize
    this.smaaPass.setSize(w, h);
    this.histValid = false;
  }
  /** history buffers used by water for shore foam and refraction */
  keepHistory(camera) {
    this.histCopy.uniforms.t.value = this.scene.texture;
    draw(this.r, this.histCopy, this.histC);
    const u = this.histDepth.uniforms;
    u.d.value = this.scene.depthTexture;
    u.nf.value.set(camera.near, camera.far);
    draw(this.r, this.histDepth, this.histD);
    this.histValid = true;
  }
  /** Runs the passes that come and go once, unseen, so that the sun coming into the picture does not hold a frame up */
  ready(r) {
    if (!this.q.shafts) return;
    const s = this.shaft.uniforms;
    s.t.value = this.half.texture;
    s.d.value = this.scene.depthTexture;
    draw(r, this.shaft, this.shaftA);
    s.t.value = this.shaftA.texture;
    draw(r, this.shaft, this.shaftB);
  }
  finish(p, camera, dof, flash, punch) {
    const r = this.r,
      q = this.q,
      d = this.scene.depthTexture;
    let src = this.scene;
    if (q.ao && this.ao) {
      this.ao.configuration.intensity = p.ao;
      this.ao.setDepthTexture(d);
      this.ao.render(r, this.scene, this.scene);
      src = this.ao.outputTargetInternal;
    }
    const b = this.bright.uniforms;
    b.t.value = src.texture;
    b.px.value.set(1 / this.w, 1 / this.h);
    b.th.value = p.bloomTh;
    draw(r, this.bright, this.half);
    this.blur.render(r, this.half, null);
    const g = this.grade.uniforms;
    let shaft = 0;
    if (q.shafts && p.shafts > 0) {
      _v.copy(U.uSunDir.value).transformDirection(camera.matrixWorldInverse);
      if (_v.z < -0.05) {
        _v.applyMatrix4(camera.projectionMatrix);
        const x = _v.x * 0.5 + 0.5,
          y = _v.y * 0.5 + 0.5,
          out = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5));
        shaft = p.shafts * (1 - clamp((out - 0.5) / 0.55));
        if (shaft > 0.01) {
          const s = this.shaft.uniforms;
          s.sun.value.set(x, y);
          s.asp.value = this.w / this.h;
          s.d.value = d;
          s.t.value = src.texture;
          s.first.value = 1;
          s.k.value = 0.75;
          draw(r, this.shaft, this.shaftA);
          s.t.value = this.shaftA.texture;
          s.first.value = 0;
          s.k.value = 0.12;
          draw(r, this.shaft, this.shaftB);
        } else shaft = 0;
      }
    }
    const useDof = q.dof && dof.k > 0.01;
    if (useDof) {
      const u = this.dofPre.uniforms;
      u.t.value = src.texture;
      u.d.value = d;
      u.nf.value.set(camera.near, camera.far);
      u.f.value.set(dof.d, Math.min(1, dof.k), 0);
      draw(r, this.dofPre, this.dofA);
      this.dofBlur.uniforms.t.value = this.dofA.texture;
      const R = 0.011 * Math.min(1.6, dof.k);
      this.dofBlur.uniforms.px.value.set((R * this.h) / this.w, R);
      draw(r, this.dofBlur, this.dofB);
    }
    g.tScene.value = src.texture;
    g.tBloom.value = this.blur.texture;
    g.tShaft.value = shaft ? this.shaftB.texture : this.black;
    g.uShaft.value = shaft;
    g.tDof.value = useDof ? this.dofB.texture : this.black;
    g.uDof.value = useDof ? 1 : 0;
    g.tDepth.value = d;
    g.nf.value.set(camera.near, camera.far);
    g.px.value.set(1 / this.w, 1 / this.h);
    g.uBloom.value = p.bloom;
    g.uEdges.value = q.edges ? p.edges : 0;
    g.uExposure.value = p.exposure;
    g.uSat.value = p.sat;
    g.uContrast.value = p.contrast;
    g.uShadowAmt.value = p.shadowAmt;
    g.uHighAmt.value = p.highAmt;
    g.uLift.value = p.lift;
    g.uVig.value = p.vignette;
    g.uShadowTint.value.copy(p.shadowTint);
    g.uHighTint.value.copy(p.highTint);
    g.uSunC.value.copy(p.sun);
    g.uFlash.value.copy(flash);
    g.uPunch.value = punch;
    draw(r, this.grade, this.ldr);
    if (q.smaa && this.smaa.weightsMaterial.areaTexture !== null) this.smaaPass.render(r, this.ldr, null, 0);
    else {
      this.copy.uniforms.t.value = this.ldr.texture;
      draw(r, this.copy, null);
    }
  }
}
const _v = new THREE.Vector3();

// ---------------------------------------------------------------- wipes
const BACK = /* glsl */ `uniform float uTime, uAsp; uniform sampler2D uNoise; vec3 backdrop(vec2 uv){ vec2 p = (uv - .5) * vec2(uAsp, 1.); float r = length(p), a = atan(p.y, p.x) / 6.28318; float l = 1. / (r + .14); float s = texture2D(uNoise, vec2(l * .1 + uTime * .55, a * 3.)).r, s2 = texture2D(uNoise, vec2(l * .05 + uTime * .9, a * 9.)).a; vec3 c = mix(vec3(.018, .02, .06), vec3(.11, .04, .27), smoothstep(1.1, 0., r)); c += vec3(.35, .12, .7) * smoothstep(.55, .85, s) * smoothstep(.02, .7, r); c += vec3(.25, .8, .9) * smoothstep(.93, 1., s2) * smoothstep(.12, .8, r) * .8; c += vec3(.75, .4, 1.) * exp(-r * r * 26.) * .55; return c; }`;
class Wipe {
  constructor() {
    this.snap = null;
    const u = (this.u = {
      uTime: V(0),
      uAsp: V(1),
      uNoise: U.uNoise,
      uT: V(0),
      uSnap: V(null),
      uOut: V(0),
      uKind: V(0),
      uC: V(new THREE.Vector2(0.5, 0.5)),
      uBackA: V(1),
    });
    this.flat = new THREE.ShaderMaterial({
      vertexShader: VS,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: u,
      fragmentShader: `varying vec2 vUv; uniform float uT, uKind, uBackA; uniform vec2 uC; ${BACK} void main(){ vec3 ink = vec3(.028, .05, .1) * (1.1 - .5 * length(vUv - .5)); float n = texture2D(uNoise, vUv * vec2(uAsp, 1.) * .8).b;
      if (uKind < .5) { float v = length((vUv - .5) * 1.3); float a = smoothstep(0., 1., clamp(uT * 1.7 - (1. - v) * .55 - (n - .5) * .16, 0., 1.)); gl_FragColor = vec4(ink, uT >= .999 ? 1. : a); return; }
      if (uKind < 1.5) { vec2 p = (vUv - uC) * vec2(uAsp, 1.); float m = length(max(abs(uC - .5) + .5, vec2(.5)) * vec2(uAsp, 1.)) + .06, R = m * (1. - uT), r = length(p); float a = smoothstep(R - .003, R + .003, r); float ring = smoothstep(.012, .0, abs(r - R - .012)) + .5 * smoothstep(.004, 0., abs(r - R - .034)); vec3 c = mix(ink, vec3(.91, .7, .3), clamp(ring, 0., 1.) * step(.01, uT) * step(uT, .985)); gl_FragColor = vec4(c, uT >= .999 ? 1. : max(a, 0.)); return; }
      gl_FragColor = vec4(backdrop(vUv), uBackA); }`,
    });
    this.glass = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: u,
      vertexShader: /* glsl */ `attribute vec3 aC; attribute vec4 aR; attribute float aE; varying vec2 vS; varying float vE, vK, vSide, vD; varying vec3 vN; uniform float uT, uAsp, uOut;
      mat3 rot(vec3 a, float t){ float c = cos(t), s = sin(t), o = 1. - c; return mat3(o * a.x * a.x + c, o * a.x * a.y - a.z * s, o * a.z * a.x + a.y * s, o * a.x * a.y + a.z * s, o * a.y * a.y + c, o * a.y * a.z - a.x * s, o * a.z * a.x - a.y * s, o * a.y * a.z + a.x * s, o * a.z * a.z + c); }
      void main(){ vS = position.xy; vE = aE; vSide = step(position.z, -.001); vD = length(aC.xy * vec2(uAsp, 1.)); vec3 c = vec3(aC.xy * vec2(uAsp, 1.), 0.), p = vec3(position.xy * vec2(uAsp, 1.), position.z) - c; float crack = smoothstep(0., .2, uT); float t0 = (uOut > .5 ? .02 : .24) + vD * .13 + aR.w * .07; float t = clamp((uT - t0) / (1. - t0) * 1.25, 0., 1.4); vK = t;
        vec3 ax = normalize(aR.xyz + vec3(-c.y, c.x, 0.) * .8); float jolt = crack * (1. - smoothstep(0., .1, t)); mat3 R = rot(ax, jolt * (aR.w - .5) * .1 + pow(t, 1.25) * (3. + 5. * aR.w)); p = R * p; vN = R * vec3(0., 0., 1.); vec2 dir = c.xy / max(vD, .05);
        vec3 o = vec3(dir * (.35 * t + 1.1 * t * t) * (.6 + aR.w), 0.); o.y += .28 * t - 1.7 * t * t * (.6 + .6 * aR.w); o.z = mix(-1., .5, step(.72, aR.w)) * t * t * 2.6 * (.5 + abs(aR.z)) + jolt * (aR.w - .4) * .03; p += c + o; float w = 1. - p.z / 1.7; w = max(w, .06); gl_Position = vec4(p.x / uAsp * 1., p.y, -p.z * .12 * w, w); }`,
      fragmentShader: `varying vec2 vS; varying float vE, vK, vSide, vD; varying vec3 vN; uniform float uT, uOut; uniform sampler2D uSnap; ${BACK} void main(){ vec2 uv = vS * .5 + .5; float run = smoothstep(0., .1, uT * 7. - vD * 1.1); vec2 off = vN.xy * .05; vec3 c = uOut > .5 ? backdrop(uv + off) : texture2D(uSnap, clamp(uv + off, 0., 1.)).rgb; vec3 n = normalize(vN); float sp = pow(max(abs(dot(n, normalize(vec3(.35, .5, .8)))), 0.), 24.); float dim = smoothstep(1.35, .55, vK); c *= mix(1., .5 + .6 * abs(n.z), min(1., vK * 4.)); c += vec3(.75, .95, 1.) * sp * .5 * smoothstep(.02, .2, vK); float e = smoothstep(.93, .995, vE) * run; c = mix(c, vec3(.8, .97, 1.), e * (.75 - .4 * smoothstep(0., .5, vK))); if (vSide > .5) c = mix(vec3(.3, .85, .95), vec3(.5, .25, .9), clamp(vK, 0., 1.)) * (.6 + .5 * abs(n.x)); c = mix(backdrop(gl_FragCoord.xy / vec2(textureSize(uSnap, 0))), c, dim); if (uOut > .5 && dim < .05) discard; if (uOut < .5) c = mix(c, vec3(1.), smoothstep(.07, 0., abs(uT - .035)) * .75); gl_FragColor = vec4(c, 1.); }`,
    });
    this.mesh = new THREE.Mesh(shardGeometry(), this.glass);
    this.mesh.frustumCulled = false;
    this.sc = new THREE.Scene();
    this.sc.add(this.mesh);
    this.kind = null;
    this.t = 0;
    this.full = false;
    this.need = false;
    this.back = 0;
  }
  get active() {
    return this.kind !== null;
  }
  get hides() {
    return this.full;
  }
  /** centre of iris in uv */
  begin(kind) {
    this.kind = kind;
    this.phase = 'in';
    this.t = 0;
    this.full = false;
    this.need = kind === 'shatter';
  }
  end(kind) {
    this.kind = kind;
    this.phase = 'out';
    this.t = 0;
    this.full = false;
  }
  grab(r, w, h) {
    if (!this.snap || this.snap.image.width !== w || this.snap.image.height !== h) {
      this.snap?.dispose();
      this.snap = new THREE.FramebufferTexture(w, h);
      this.snap.minFilter = this.snap.magFilter = THREE.LinearFilter;
      this.snap.generateMipmaps = false;
    }
    r.setRenderTarget(null);
    r.copyFramebufferToTexture(this.snap);
    this.need = false;
  }
  render(r, w, h) {
    const u = this.u,
      au = r.autoClear;
    u.uTime.value = G.time.now;
    u.uAsp.value = w / h;
    u.uT.value = this.full ? 1 : this.t;
    u.uSnap.value = this.snap;
    r.autoClear = false;
    if (this.kind === 'shatter' || (this.phase === 'out' && this.back === 2) || (this.full && this.back === 2)) {
      if (this.phase === 'in' || this.full) {
        u.uKind.value = 2;
        u.uBackA.value = 1;
        draw(r, this.flat, null);
        if (!this.full) {
          u.uOut.value = 0;
          r.clearDepth();
          r.render(this.sc, cam);
        }
      } else if (this.kind === 'shatter') {
        u.uOut.value = 1;
        if (!this.snap) this.grab(r, w, h);
        r.setRenderTarget(null);
        r.clearDepth();
        r.render(this.sc, cam);
      } else {
        u.uKind.value = 2;
        u.uBackA.value = 1 - this.t;
        draw(r, this.flat, null);
      }
    } else {
      u.uKind.value = this.kind === 'iris' ? 1 : 0;
      if (this.phase === 'out') u.uT.value = 1 - this.t;
      draw(r, this.flat, null);
    }
    r.autoClear = au;
  }
}
/** Glass fracture: jittered rings and spokes round an impact point, each cell a thin slab. Positions are in NDC. */
function shardGeometry() {
  const r = rng(12),
    S = 15,
    R = [0, 0.11, 0.27, 0.5, 0.82, 1.25, 1.9],
    pos = [],
    cen = [],
    rnd = [],
    edge = [],
    ix = -0.04,
    iy = 0.06;
  const P = R.map((q, j) =>
    Array.from({ length: S }, (_, i) => {
      const a = ((i + (j ? r.range(-0.3, 0.3) : 0) + j * 0.24) / S) * 6.283,
        d = q * (j ? r.range(0.86, 1.14) : 1);
      return [ix + Math.cos(a) * d, iy + Math.sin(a) * d * 1.25];
    }),
  );
  const slab = poly => {
    let cx = 0,
      cy = 0;
    for (const p of poly) {
      cx += p[0];
      cy += p[1];
    }
    cx /= poly.length;
    cy /= poly.length;
    const q = [r.range(-1, 1), r.range(-1, 1), r.range(-1, 1), r()],
      put = (x, y, z, e) => {
        pos.push(x, y, z);
        cen.push(cx, cy, 0);
        rnd.push(...q);
        edge.push(e);
      };
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      put(cx, cy, 0, 0);
      put(a[0], a[1], 0, 1);
      put(b[0], b[1], 0, 1);
      const z = -0.022;
      put(a[0], a[1], 0, 1);
      put(a[0], a[1], z, 0);
      put(b[0], b[1], z, 0);
      put(a[0], a[1], 0, 1);
      put(b[0], b[1], z, 0);
      put(b[0], b[1], 0, 1);
    }
  };
  for (let j = 0; j < R.length - 1; j++)
    for (let i = 0; i < S; i++) {
      const k = (i + 1) % S,
        a = P[j][i],
        b = P[j][k],
        c = P[j + 1][k],
        d = P[j + 1][i];
      if (!j) {
        slab([a, c, d]);
        continue;
      }
      if (r() < 0.45) {
        slab([a, b, c]);
        slab([a, c, d]);
      } else if (r() < 0.5) {
        slab([b, c, d]);
        slab([a, b, d]);
      } else slab([a, b, c, d]);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(cen, 3));
  g.setAttribute('aR', new THREE.Float32BufferAttribute(rnd, 4));
  g.setAttribute('aE', new THREE.Float32BufferAttribute(edge, 1));
  return g;
}
