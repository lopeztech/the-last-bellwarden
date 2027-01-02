// OWNER: graphics. HDR pipeline, lighting presets, camera feel (shake, flash, hit-stop) and scene wipes.
import * as THREE from 'three';
import { G, tween, wait, clamp, damp, rng } from '../core/ctx.js';
import { U, stylizeScene, bakeBase } from './materials.js';
import { FOG } from './chunks.js';
import { Sun } from './sun.js';
import { PRESETS } from './presets.js';
import { SKY, createSky } from './sky.js';
import { Post, loadAO } from './post.js';
import { WATER } from './water.js';
import { tickFoliage, releaseFoliage } from './foliage.js';
import { calmMotion, isPhone } from '../core/device.js';
import { Pacer, guessTier, holdFirst } from './adapt.js';
export { createSky, createMurk, createDistantIslands, createClouds } from './sky.js';

/** What each tier really buys. mp = megapixel cap for the 3D view. dofDiv = how much smaller the background blur is drawn. lite = cheaper rock and brush shading.
 *  light is for graphics built into the processor (2018 MacBook Air and the like): one sharp pixel per point, and the costly passes left out or shrunk. */
const TIERS = {
  high: {
    mp: 2.3,
    dpr: 1.5,
    split: 26,
    casterMin: 0.42,
    detail: 0.008,
    charD: 60,
    shadowEvery: 1,
    shadow: 1536,
    ao: true,
    aoSamples: 16,
    bloomLevels: 6,
    shafts: true,
    dof: true,
    smaa: 2,
    edges: true,
  },
  medium: {
    mp: 1.45,
    dpr: 1.25,
    split: 20,
    casterMin: 0.6,
    detail: 0.014,
    charD: 42,
    shadowEvery: 2,
    shadow: 1024,
    ao: true,
    aoSamples: 8,
    bloomLevels: 5,
    shafts: true,
    dof: true,
    smaa: 1,
    edges: true,
  },
  light: {
    mp: 1.15,
    dpr: 1,
    split: 18,
    casterMin: 0.8,
    detail: 0.017,
    charD: 38,
    shadowEvery: 2,
    shadow: 1024,
    farMin: 3.4,
    farStep: 14,
    ao: false,
    bloomLevels: 5,
    shafts: true,
    dof: true,
    dofDiv: 4,
    smaa: 1,
    edges: true,
    lite: true,
  },
  low: {
    mp: 0.72,
    dpr: 1,
    split: 15,
    casterMin: 1.1,
    detail: 0.024,
    charD: 30,
    shadowEvery: 3,
    shadow: 640,
    farMin: 3.4,
    farStep: 14,
    ao: false,
    bloomLevels: 4,
    shafts: false,
    dof: false,
    smaa: 0,
    edges: false,
    lite: true,
  },
};
const isCol = k =>
  /^(sun|hemiSky|hemiGround|rim|fog|fogSun|low|skyTop|skyMid|skyLow|skyBelow|skySun|cloudLit|cloudShade|auroraC|shadowTint|highTint)$/.test(
    k,
  );
const parse = name => {
  const s = PRESETS[name] ?? (console.warn('no lighting preset', name), PRESETS.meadow),
    o = { name };
  for (const k in s)
    o[k] = isCol(k) ? new THREE.Color(s[k]) : Array.isArray(s[k]) ? new THREE.Vector3(...s[k]).normalize() : s[k];
  return o;
};
const mixP = (o, a, b, t) => {
  for (const k in b) {
    const v = b[k];
    if (v?.isColor) (o[k] ??= new THREE.Color()).lerpColors(a[k], v, t);
    else if (v?.isVector3) (o[k] ??= new THREE.Vector3()).lerpVectors(a[k], v, t).normalize();
    else o[k] = typeof v === 'number' ? a[k] + (v - a[k]) * t : v;
  }
  return o;
};
const holdsLight = o => {
  let any = false;
  o.traverse(c => (any ||= !!c.isLight));
  return any;
};
const seen = new WeakSet(),
  _bs = new THREE.Sphere(),
  _c3 = new THREE.Vector3(),
  _im = new THREE.Matrix4(),
  _p = new THREE.Vector3(),
  _still = new THREE.Vector3(), // where the camera really is while it shakes, and nothing else
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _qs = new THREE.Quaternion(),
  _s2 = new THREE.Vector2();

export class Gfx {
  /** @type {any} */
  _cm;
  constructor(canvas) {
    const r =
      (this.renderer =
      G.renderer =
        new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    r.info.autoReset = false;
    r.autoClear = true;
    r.setClearColor(0x070c18, 1);
    this.env = new Map();
    this.post = new Post(r);
    this.focusTarget = null;
    this.auto = true;
    this.pacer = new Pacer(G.quality);
    this.stats = { calls: 0, triangles: 0, ms: 16 };
    this.q = TIERS[G.quality] ?? TIERS.high;
    this._shake = { a: 0, t: 0, d: 1, s: 0 };
    this._flash = { c: new THREE.Color(), t: 0, d: 1, k: 0, v: new THREE.Vector4() };
    this._dof = { d: 10, k: 0, td: 10, tk: 0 };
    this._punch = 0;
    this._n = rng(5);
    this.live = null;
    this.warming = null;
    this.covered = false;
    this._tok = 0;
    addEventListener('resize', () => this.resize());
    G.bus.on('zone', () => this.pacer.fresh());
  }
  /** the name of the graphics card, as far as the browser tells */
  get card() {
    if (this._card === undefined) {
      const gl = this.renderer.getContext(),
        x = gl.getExtension('WEBGL_debug_renderer_info');
      this._card = String((x && gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
    }
    return this._card;
  }
  get renderScale() {
    return this.pacer.scale;
  }
  /** what the player picked: 'auto' or a tier. Auto starts from a guess and moves between tiers; a picked tier stays, and only its resolution may ease down. */
  setQuality(q) {
    const auto = !TIERS[q];
    this.picked = auto ? 'auto' : q;
    this.pacer.set(
      auto ? guessTier(this.card, navigator.hardwareConcurrency, isPhone()) : q,
      auto,
      !isPhone() && holdFirst(this.card, navigator.hardwareConcurrency),
    );
    this.#useTier();
  }
  /** Save battery: a steady 30, and no trying for more */
  setSaver(on) {
    if (on === this.pacer.saver) return;
    this.pacer.saver = on;
    if (this.picked) this.setQuality(this.picked);
  }
  /** Resolves when everything the current tier draws with is here */
  whole() {
    return this.q.ao ? loadAO() : Promise.resolve();
  }
  #useTier() {
    const q = (G.quality = this.pacer.tier);
    this.q = TIERS[q];
    U.uLite.value = this.q.lite ? 1 : 0;
    document.body.dataset.gfx = q;
    if (!this._baked && G.assets?.props.size) {
      this._baked = true;
      for (const p of G.assets.props.values()) bakeBase(p);
    }
    for (const e of this.env.values()) this.#shadowSize(e);
    this.resize();
    G.bus.emit('quality', q);
  }
  #shadowSize(e) {
    e.sun.shadow.mapSize.set(this.q.shadow, this.q.shadow);
  }
  resize() {
    const w = Math.max(2, innerWidth),
      h = Math.max(2, innerHeight),
      r = this.renderer,
      q = this.q;
    let pr = Math.min(devicePixelRatio || 1, isPhone() ? 2 : q.dpr);
    /* a phone's points are tiny, so one pixel each looks soft */ pr =
      Math.min(pr, Math.sqrt((q.mp * 1e6) / (w * h))) * this.renderScale;
    r.setPixelRatio(pr);
    r.setSize(w, h, false);
    r.getDrawingBufferSize(_s2);
    this.post.configure(q, _s2.x, _s2.y);
    this.w = _s2.x;
    this.h = _s2.y;
    if (G.camera?.isPerspectiveCamera) {
      G.camera.aspect = w / h;
      G.camera.updateProjectionMatrix();
    }
  }
  /** Make scene+camera the live view and install a lighting preset (sky, sun, fog, grade) in that scene. */
  setView(scene, camera, preset = 'meadow') {
    G.scene = scene;
    G.camera = camera;
    let e = this.env.get(scene);
    if (!e) {
      const sun = new Sun(0xffffff, 3),
        hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
      scene.add(sun, hemi);
      e = { sun, hemi, sky: null, p: parse(preset), tok: 0 };
      e.preset = preset;
      this.env.set(scene, e);
      this.#shadowSize(e);
      scene.fog = new THREE.FogExp2(0xffffff, 0.003);
      scene.background = null;
    } else if (e.preset !== preset) {
      e.preset = preset;
      e.p = parse(preset);
      e.tok++;
    }
    this.live = e;
    this.post.histValid = false;
    this._dof.tk = this._dof.k = 0;
    this.#apply(e, scene);
    this.resize();
    camera.updateMatrixWorld(true);
    this.warming = this.warm(scene, camera);
    return e;
  }
  /** Compile every shader in a scene ahead of time. Resolves when ready. Safe to call for a scene that is not live yet. */
  async warm(scene = G.scene, camera = G.camera) {
    try {
      stylizeScene(scene);
      const r = this.renderer,
        old = r.getRenderTarget();
      r.setRenderTarget(this.post.scene);
      const pr = G.manual ? null : r.compileAsync(scene, camera);
      if (pr) this.post.ready(r);
      r.setRenderTarget(old);
      await pr;
      if (pr && this.env.has(scene)) this.#prime(scene, camera);
    } catch (e) {
      console.warn('warm', e);
    }
  }
  /** draw everything once, unculled and unseen, so shadow variants, buffers and textures are all on the GPU before the wipe opens */
  #prime(scene, camera) {
    if (!this.post.wipe.full) return;
    const off = [],
      hidden = [];
    scene.traverse(o => {
      // what is hidden now, such as a flame, would hold a frame up when it first shows. Lights stay as they are: every shader depends on how many there are.
      if (!o.visible && !holdsLight(o)) {
        o.visible = true;
        hidden.push(o);
      }
      if (o.frustumCulled && (o.isMesh || o.isPoints)) {
        o.frustumCulled = false;
        off.push(o);
      }
    });
    const r = this.renderer,
      t = r.getRenderTarget();
    const sh = this.env.get(scene)?.sun.shadow;
    if (sh) {
      sh.invalidate();
      sh._faces = 2;
      sh._redraw = true;
    }
    try {
      r.setRenderTarget(this.post.scene);
      r.render(scene, camera);
    } finally {
      r.setRenderTarget(t);
      for (const o of off) o.frustumCulled = true;
      for (const o of hidden) o.visible = false;
    }
  }
  /** Blend the live scene to another preset */
  setPreset(name, seconds = 0) {
    const e = this.live;
    if (!e) return;
    if (e.preset === name && !e.blending) return;
    e.preset = name;
    const tok = ++e.tok,
      to = parse(name);
    if (!(seconds > 0)) {
      e.p = to;
      e.blending = false;
      return;
    }
    const from = mixP({}, e.p, e.p, 1);
    e.p = mixP({}, from, to, 0);
    e.blending = true;
    tween(
      seconds,
      t => {
        if (e.tok === tok) mixP(e.p, from, to, t);
      },
      t => t * t * (3 - 2 * t),
    ).then(() => {
      if (e.tok === tok) e.blending = false;
    });
  }
  #apply(e, scene) {
    const p = e.p;
    U.uSunDir.value.copy(p.sunDir);
    U.uSunColor.value.copy(p.sun).multiplyScalar(Math.min(1.3, p.sunI / 3));
    U.uRim.value.copy(p.rim);
    U.uSkyTop.value.copy(p.skyTop);
    U.uSkyLow.value.copy(p.skyLow);
    U.uWind.value.y = p.wind;
    e.sun.position.copy(p.sunDir);
    e.sun.color.copy(p.sun);
    e.sun.intensity = p.sunI;
    e.hemi.color.copy(p.hemiSky);
    e.hemi.groundColor.copy(p.hemiGround);
    e.hemi.intensity = p.hemiI;
    if (scene.fog?.isFogExp2) {
      scene.fog.color.copy(p.fog);
      scene.fog.density = p.fogD;
    }
    FOG.set([
      p.fogSun.r,
      p.fogSun.g,
      p.fogSun.b,
      p.fogSunAmt,
      p.sunDir.x,
      p.sunDir.y,
      p.sunDir.z,
      p.lowK,
      p.low.r,
      p.low.g,
      p.low.b,
      e.murkLevel ?? p.lowLevel,
      p.lowD,
      p.fogMax,
      p.fogStart,
      0,
    ]);
    SKY.top.copy(p.skyTop);
    SKY.mid.copy(p.skyMid);
    SKY.low.copy(p.skyLow);
    SKY.below.copy(p.skyBelow);
    SKY.sun.copy(p.skySun);
    SKY.cloudLit.copy(p.cloudLit);
    SKY.cloudShade.copy(p.cloudShade);
    SKY.aurora.copy(p.auroraC);
    SKY.amt.set(p.clouds, p.stars, p.aurora, p.storm);
    if (p.outdoor > 0 && !e.sky) {
      e.sky = createSky();
      scene.add(e.sky);
    }
    if (e.sky) e.sky.visible = p.outdoor > 0;
    if (!(p.outdoor > 0)) {
      this.renderer.setClearColor(p.fog, 1);
    } else this.renderer.setClearColor(p.skyLow, 1);
  }
  /** Tell the fog where the Murk sits in the live scene (createMurk meshes are found automatically) */
  setMurkLevel(y) {
    if (this.live) this.live.murkLevel = y;
  }
  /** 1 as designed; less when the player asked for less, in the game or in the system */
  get motion() {
    return calmMotion() ? 0 : 1;
  }
  shake(amount = 0.3, dur = 0.3) {
    if (!this.motion) return;
    const s = this._shake;
    if (amount >= s.a * (1 - clamp((G.time.now - s.t) / s.d))) {
      s.a = amount;
      s.d = Math.max(0.05, dur);
      s.t = G.time.now;
      s.s = this._n() * 100;
    }
  }
  flash(color = 0xffffff, dur = 0.15, strength = 0.6) {
    const f = this._flash;
    f.c.set(color).convertLinearToSRGB();
    f.k = this.motion ? strength : strength * 0.25;
    f.d = Math.max(0.03, dur);
    f.t = G.time.now;
  }
  /** Freeze the action for sec of real time. Uses game timers scaled by the freeze itself, so it also resolves in G.sim */
  hitStop(sec = 0.06) {
    const T = G.time,
      S = 0.05;
    if (this._stop) {
      this._stop.until = Math.max(this._stop.until, T.now + sec * S);
      return;
    }
    if (!(T.scale > S)) return;
    const st = (this._stop = { prev: T.scale, until: T.now + sec * S });
    T.scale = S;
    (async () => {
      while (T.now < st.until - 1e-6) await wait(st.until - T.now);
      if (T.scale === S) T.scale = st.prev;
      this._stop = null;
    })();
  }
  /** async full-screen wipes. kind 'shatter' (into battle), 'fade', 'iris' */
  async cover(kind = 'fade', dur = 0.6) {
    const w = this.post.wipe,
      tok = ++this._tok;
    if (w.full) return;
    if (kind === 'shatter') dur = Math.max(dur, 0.9);
    this.#iris(w);
    w.begin(kind);
    this.covered = true;
    await tween(Math.max(0.02, dur), t => {
      if (this._tok === tok) w.t = t;
    });
    if (this._tok !== tok) return;
    w.t = 1;
    w.full = true;
    w.back = kind === 'shatter' ? 2 : 0;
  }
  async uncover(kind = 'fade', dur = 0.6) {
    const w = this.post.wipe,
      tok = ++this._tok;
    if (!w.active) return;
    if (!G.manual && this.warming) await Promise.race([this.warming, new Promise(r => setTimeout(r, 8000))]);
    this.warming = null;
    if (this._tok !== tok) return;
    if (kind === 'shatter') dur = Math.max(dur, 0.8);
    this.#iris(w);
    w.end(kind);
    await tween(Math.max(0.02, dur), t => {
      if (this._tok === tok) w.t = t;
    });
    if (this._tok !== tok) return;
    w.kind = null;
    w.full = false;
    w.back = 0;
    this.covered = false;
  }
  #iris(w) {
    w.u.uC.value.set(0.5, 0.5);
    const p = G.player?.position;
    if (p && G.camera && G.player.zone?.scene === G.scene) {
      _p.copy(p);
      _p.y += 1.2;
      _p.project(G.camera);
      if (Math.abs(_p.x) < 1 && Math.abs(_p.y) < 1 && _p.z < 1) w.u.uC.value.set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5);
    }
  }
  /** focusDistance in units from the camera; strength 0 turns it off. Eases by itself. */
  setDof(focusDistance, strength = 1) {
    this._dof.td = focusDistance || 10;
    this._dof.tk = focusDistance ? strength : 0;
  }
  releaseScene(scene) {
    const e = this.env.get(scene);
    if (!e) return;
    e.sun.dispose();
    releaseFoliage(scene);
    if (e.sky) {
      e.sky.geometry.dispose();
      e.sky.material.dispose();
    }
    this.env.delete(scene);
    if (this.live === e) this.live = null;
  }
  render(dt) {
    const r = this.renderer,
      e = this.env.get(G.scene),
      w = this.post.wipe;
    U.uTime.value = G.time.now;
    if (!G.manual) this.#watch();
    r.info.reset();
    if (w.full || !e) {
      if (w.active) w.render(r, this.w, this.h);
      else {
        r.setRenderTarget(null);
        r.clear();
      }
      return;
    }
    if (w.phase === 'in' && w.kind === 'shatter' && !w.need) {
      w.render(r, this.w, this.h);
      return;
    } // the world is frozen in the glass
    if (this.live !== e) this.live = e;
    const c = G.camera,
      p = e.p;
    this.#apply(e, G.scene);
    const P = G.player;
    if (P?.position && P.zone?.scene === G.scene) U.uPlayer.value.copy(P.position);
    else U.uPlayer.value.set(0, -999, 0);
    e.sun.shadow.focus = this.focusTarget ?? (U.uPlayer.value.y > -900 ? U.uPlayer.value : null);
    const D = this._dof,
      dd = G.manual ? 1 : dt;
    D.k = damp(D.k, D.tk, 5, dd);
    D.d = damp(D.d, D.td, 6, dd);
    const F = this._flash,
      ft = clamp((G.time.now - F.t) / F.d);
    F.v.set(F.c.r, F.c.g, F.c.b, F.k * (1 - ft) ** 2);
    const S = this._shake,
      sk = 1 - clamp((G.time.now - S.t) / S.d);
    let shook = false;
    if (S.a > 0 && sk > 0) {
      shook = true;
      _still.copy(c.position);
      _q.copy(c.quaternion);
      const a = S.a * sk * sk,
        t = G.time.now * 34 + S.s,
        n = (k, f) => Math.sin(t * f + k * 2.1) * 0.6 + Math.sin(t * f * 1.73 + k) * 0.4;
      _e.set(n(1, 1) * a * 0.035, n(2, 0.9) * a * 0.035, n(3, 1.1) * a * 0.05);
      c.quaternion.multiply(_qs.setFromEuler(_e));
      c.position.x += n(4, 1) * a * 0.22;
      c.position.y += n(5, 1.1) * a * 0.22;
      c.updateMatrixWorld(true);
    }
    if ((this._n30 = ((this._n30 ?? 0) + 1) % 30) === 1 || G.manual) this.#adopt(G.scene);
    tickFoliage(G.scene);
    this.#detail(G.scene, c);
    c.updateMatrixWorld();
    // lower tiers refresh the shadow map every 2nd or 3rd frame; a camera jump or a new view always refreshes it
    const cut = this._cut(c),
      sh = e.sun.shadow,
      due =
        cut ||
        this._shE !== e ||
        !sh.map ||
        sh.map.width !== sh.mapSize.x * 2 ||
        (this._shN = (this._shN ?? 0) + 1) >= (this.pacer.held || G.zone?.quick ? 1 : this.q.shadowEvery); // at a run, a shadow that is a frame old jerks about under its owner
    if (due) {
      this._shN = 0;
      this._shE = e;
      sh.plan(c, p.sunDir, this.q);
    }
    r.shadowMap.autoUpdate = due;
    this.post.setAO(G.scene, c, this.q.ao);
    this.#world(c);
    r.shadowMap.autoUpdate = true;
    if (WATER.seen) {
      if (cut) this.post.histValid = false;
      if (!this.post.histValid) {
        this.#history(c);
        r.shadowMap.autoUpdate = false;
        this.#world(c);
        r.shadowMap.autoUpdate = true;
      }
      this.#history(c);
      WATER.seen = false;
    } else this.post.histValid = false;
    this.post.finish(p, c, D, F.v, 0);
    if (shook) {
      c.position.copy(_still);
      c.quaternion.copy(_q);
      c.updateMatrixWorld(true);
    }
    this.stats.calls = r.info.render.calls;
    this.stats.triangles = r.info.render.triangles;
    if (w.active) {
      if (w.need) w.grab(r, this.w, this.h);
      w.render(r, this.w, this.h);
    }
  }
  /** did the camera jump since the water history was taken? */
  _cut(c) {
    const m = c.matrixWorld.elements,
      o = (this._cm ??= new Float32Array(16));
    const far =
      Math.hypot(m[12] - o[12], m[13] - o[13], m[14] - o[14]) > 2.5 || m[8] * o[8] + m[9] * o[9] + m[10] * o[10] < 0.94;
    o.set(m);
    return far;
  }
  /** characters arrive with culling off; give each a roomy sphere so off-screen ones cost nothing (view and shadow) */
  /** Drop things that would cover only a few pixels. Uses a spare layer bit, so it never fights gameplay over .visible */
  #detail(scene, cam) {
    if ((this._dn = ((this._dn ?? 0) + 1) % 8) !== 1 && this._ds === scene && !G.manual) return;
    if (this._ds !== scene || (this._dk = ((this._dk ?? 0) + 1) % 12) === 1) {
      this._ds = scene;
      this._small = [];
      scene.traverse(o => {
        if (!o.isMesh) return;
        const mt = o.material;
        if (
          mt?.transparent &&
          mt.side === THREE.DoubleSide &&
          (mt.blending === THREE.AdditiveBlending || mt.isShaderMaterial)
        )
          mt.forceSinglePass = true;
        if (!o.frustumCulled || o.isInstancedMesh || o.userData.noDetail) return;
        const g = o.geometry;
        if (!o.isSkinnedMesh) {
          if (!g.boundingSphere) g.computeBoundingSphere();
          if (!(g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() < 2)) return;
        }
        this._small.push(o);
      });
    }
    _c3.setFromMatrixPosition(cam.matrixWorld);
    const k = (this.q.detail * Math.tan((cam.fov * Math.PI) / 360)) / 0.52,
      D = (this.q.charD * 0.52) / Math.tan((cam.fov * Math.PI) / 360);
    for (const o of this._small) {
      const s = o.boundingSphere ?? o.geometry.boundingSphere;
      _bs.copy(s).applyMatrix4(o.matrixWorld);
      const d = _bs.center.distanceTo(_c3);
      const show = o.isSkinnedMesh ? d < D : _bs.radius > d * k;
      if (show) o.layers.enable(0);
      else o.layers.disable(0);
    }
  }
  #adopt(scene) {
    scene.traverse(o => {
      if (!o.isSkinnedMesh || o.frustumCulled || seen.has(o)) return;
      seen.add(o);
      const b = o.skeleton?.bones[0];
      if (!b) return;
      o.updateWorldMatrix(true, false);
      b.updateWorldMatrix(true, false);
      const k = b.matrixWorld.getMaxScaleOnAxis();
      _p.setFromMatrixPosition(b.matrixWorld);
      _p.y += k;
      o.boundingSphere = new THREE.Sphere(_p.clone(), 2.6 * k).applyMatrix4(_im.copy(o.matrixWorld).invert());
      o.frustumCulled = true;
    });
  }
  #world(c) {
    const r = this.renderer;
    r.setRenderTarget(this.post.scene);
    r.clear();
    r.render(G.scene, c);
  }
  #history(c) {
    this.post.keepHistory(c);
    WATER.uHistC.value = this.post.histC.texture;
    WATER.uHistD.value = this.post.histD.texture;
    WATER.uHistVP.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    WATER.uHistOn.value = 1;
  }
  /** how the game is running, to read out or photograph when it stutters. Settings or the 0 key turn it on. */
  setMeter(on) {
    if (on === !!this.meter) return;
    if (!on) {
      this.meter.remove();
      this.meter = null;
      return;
    }
    this.meter = document.createElement('div');
    this.meter.className = 'framemeter';
    document.body.append(this.meter);
    this._mt = this._mn = this._mw = 0;
  }
  #measure(sec) {
    this._mt += sec;
    this._mn++;
    this._mw = Math.max(this._mw, sec);
    if (this._mt < 1) return;
    this.meter.textContent = `${Math.round(this._mn / this._mt)} fps, longest frame ${Math.round(this._mw * 1000)} ms. ${G.quality}${this.pacer.held ? ', steady 30' : ''}, ${this.w} x ${this.h}, ${this.stats.calls} draws`;
    this._mt = this._mn = this._mw = 0;
  }
  /** hand the length of each ordinary frame to the pacer, and follow what it decides */
  #watch() {
    const now = performance.now(),
      sec = (now - (this._last ?? now)) / 1000;
    this._last = now;
    if (!(sec > 0)) return; // the loop's own dt is capped, so measure
    if (this.meter) this.#measure(sec);
    this.stats.ms = damp(this.stats.ms, Math.min(1.5, sec) * 1000, 2, Math.min(1.5, sec));
    if (!this.auto || document.hidden || this.covered || !(G.mode === 'field' || G.mode === 'battle')) {
      this.pacer.pause();
      return;
    }
    if (!this.pacer.frame(sec, !!G.zone?.still)) return;
    if (this.pacer.tier !== G.quality) this.#useTier();
    else this.resize();
  }
}
