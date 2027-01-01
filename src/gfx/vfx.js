// OWNER: vfx. GPU particles, slashes, beams, rings, projectiles, floating pickups glow. Works in whichever scene is live.
// Conventions: 1 unit ~ .75 m. `pos` may be the feet or the chest of the thing hit: ground height is looked up, body effects lift themselves.
// opts: {color (hex or palette name), scale, dir (Vector3), count (multiplier), target (Vector3|Object3D), radius, height, ground (floor y), fast (skip the gathering beat), follow (Object3D the emitter sticks to)}
// Emitters belong to the scene they were made for: a zone's torches sleep during a battle and wake when its scene is live again.
import * as THREE from 'three';
import { G, clamp, smooth } from '../core/ctx.js';
import { U } from './materials.js';
import { SH, Sprites, Arcs, Solids, Flames, Ribbons, RIB, initTextures } from './vfx/pools.js';
import { PAL, palOf } from './vfx/palettes.js';
import { BURSTS, EMITTERS, SHOTS } from './vfx/effects.js';
const _v = new THREE.Vector3(),
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0),
  _e = new THREE.Euler();
const TRAIL_N = 20,
  SUB = 4,
  CR = new Float32Array(6),
  MX = new THREE.Matrix4();
export class Vfx {
  constructor() {
    initTextures();
    this.t = 0;
    this.warned = new Set();
    this.byScene = new WeakMap();
    this.pending = [];
    this.active = [];
    this.trails = [];
    this.bolts = [];
    this.streams = [];
    this.shots = [];
    this.later = [];
    this.amb = [];
    const root = (this.root = new THREE.Group());
    root.name = 'vfx';
    root.userData.noCollide = true;
    this.decals = new Sprites('decals', 192, 4, 0.1);
    this.solids = new Solids(224, 0);
    this.arcs = new Arcs(96, 11);
    this.ribbons = new Ribbons(5000, 12);
    this.flames = new Flames(160, 10);
    this.sprites = new Sprites('sprites', 4096, 13);
    this.sprites.reserve(48);
    this.arcs.reserve(40);
    this.decals.reserve(24);
    this.pools = [this.solids, this.decals, this.arcs, this.sprites];
    root.add(
      this.solids.mesh,
      this.decals.mesh,
      this.flames.mesh,
      this.arcs.mesh,
      this.ribbons.mesh,
      this.sprites.mesh,
    );
    this.lights = [0, 1].map(i => {
      const l = new THREE.PointLight(0xffffff, 0, 14, 2);
      l.name = 'vfx_light' + i;
      l.castShadow = false;
      root.add(l);
      return { l, t: 0, dur: 1, peak: 0 };
    });
    this.F = new Fx(this);
    this.scene = null;
    // become part of a scene the moment it goes live, before its first render, so the light count never changes under a compiled material
    let cur = G.scene;
    const self = this;
    Object.defineProperty(G, 'scene', {
      configurable: true,
      enumerable: true,
      get: () => cur,
      set(s) {
        cur = s;
        if (s && s !== self.scene) self.attach(s);
      },
    });
    if (cur) this.attach(cur);
  }
  /** one-shot effect at a world position. opts {color, scale, dir, count, target}. Unknown names must no-op with a console.warn */
  burst(name, pos, opts = {}) {
    const f = BURSTS[name];
    if (!f) return this.#unknown(name);
    if (!pos || !this.scene) return;
    const F = this.F;
    F.set(pos.isObject3D ? pos.getWorldPosition(_v) : pos, opts);
    try {
      f(F, opts);
    } catch (e) {
      console.error('vfx', name, e);
    }
  }
  /** continuous emitter; returns {pos, rate, stop()} . name as in burst. pos may be moved by the caller at any time */
  emitter(name, pos, opts = {}) {
    const def = EMITTERS[name];
    const p = pos?.isObject3D ? pos.getWorldPosition(new THREE.Vector3()) : (pos?.clone?.() ?? new THREE.Vector3());
    const h = {
      pos: p,
      rate: 1,
      name,
      opts,
      stop() {
        this.stopped = true;
      },
    };
    if (!def) {
      this.#unknown(name);
      return h;
    }
    if (pos?.isObject3D && !opts.follow) h.follow = pos;
    else h.follow = opts.follow ?? null;
    h.def = def;
    h.acc = [0, 0, 0, 0, 0, 0];
    h.age = 0;
    h.seed = Math.random();
    h.hold = [];
    h.fresh = true;
    h.gy = opts.ground;
    const s = opts.scene ?? this.#homeScene();
    if (s) this.#home(s, h);
    else this.pending.push(h);
    return h;
  }
  /** sword trail between two Object3D points, active until stop() */
  trail(base, tip, opts = {}) {
    let T = this.trails.find(t => t.free);
    if (!T) {
      T = { h: new Float32Array(TRAIL_N * 7) };
      this.trails.push(T);
    }
    T.free = false;
    T.base = base;
    T.tip = tip;
    T.n = 0;
    T.i = 0;
    T.stopped = false;
    T.pal = palOf(opts.color) ?? PAL.steel;
    T.len = opts.life ?? 0.17;
    T.glow = opts.glow ?? 1.25;
    T.id = (T.id ?? 0) + 1;
    const id = T.id;
    T.wide = opts.scale ?? 1;
    return {
      stop() {
        if (T.id === id) T.stopped = true;
      },
    };
  }
  /** projectile from a to b; resolves on arrival. opts {color, scale, speed, dur, arc (height), burst:false} */
  projectile(name, from, to, opts = {}) {
    const def = SHOTS[name];
    if (!def) this.#unknown(name);
    if (!def || !this.scene || !from || !to) return Promise.resolve();
    const a = from.isObject3D ? from.getWorldPosition(new THREE.Vector3()) : from.clone(),
      b = to.isObject3D ? to.getWorldPosition(new THREE.Vector3()) : to.clone(),
      dist = a.distanceTo(b);
    const S = {
      def,
      name,
      a,
      b,
      target: to.isObject3D ? to : null,
      p: a.clone(),
      prev: a.clone(),
      t: 0,
      dur: opts.dur ?? clamp(dist / (opts.speed ?? def.speed), 0.12, 1.4),
      arc: opts.arc ?? def.arc * Math.min(1.4, dist / 8),
      k: opts.scale ?? 1,
      pal: palOf(opts.color) ?? def.pal,
      opts,
      acc: [0, 0, 0],
      h: new Float32Array(14 * 3),
      n: 0,
      hold: [],
      wind: def.wind ?? 0,
      dir: b.clone().sub(a).normalize(),
    };
    const F = this.F;
    F.set(a, { scale: S.k });
    def.start?.(F, S);
    this.shots.push(S);
    return new Promise(r => {
      S.done = r;
    });
  }
  /** brief light from the shared pool of two */
  light(x, y, z, color, peak = 40, dur = 0.3, dist = 14, delay = 0) {
    if (delay) {
      this.at(delay, () => this.light(x, y, z, color, peak, dur, dist));
      return;
    }
    const [p, q] = this.lights,
      s = (p.dur - p.t) * p.peak <= (q.dur - q.t) * q.peak ? p : q;
    s.t = 0;
    s.dur = dur;
    s.peak = peak;
    s.l.position.set(x, y, z);
    s.l.color.set(color);
    s.l.distance = dist;
    s.l.intensity = peak;
  }
  /** run f after a game-time delay; dropped by clear() */
  at(delay, f) {
    this.later.push({ t: this.t + delay, f });
  }
  bolt(
    ax,
    ay,
    az,
    bx,
    by,
    bz,
    {
      width = 0.16,
      life = 0.28,
      pal = PAL.volt,
      jag = 0.5,
      branches = 3,
      delay = 0,
      glow = 1.8,
      hz = 15,
      points = 9,
    } = /** @type {any} */ ({}),
  ) {
    let B = this.bolts.find(b => b.free);
    if (!B) {
      if (this.bolts.length > 23) return;
      B = { pt: new Float32Array(16 * 4) };
      this.bolts.push(B);
    }
    Object.assign(B, {
      free: false,
      ax,
      ay,
      az,
      bx,
      by,
      bz,
      width,
      t: -delay,
      life,
      pal,
      jag,
      branches,
      glow,
      hz,
      points: Math.min(16, points),
      step: -1,
    });
  }
  /** energy ribbon that flows from a to b along a bowed path */
  stream(
    ax,
    ay,
    az,
    bx,
    by,
    bz,
    { width = 0.3, life = 0.8, pal = PAL.res, bow = 1, side = 0, delay = 0, glow = 1.4 } = /** @type {any} */ ({}),
  ) {
    if (this.streams.length > 15) return;
    this.streams.push({ ax, ay, az, bx, by, bz, width, life, pal, bow, side, t: -delay, glow });
  }
  /** on scene change: every one-shot goes; status auras go; scenery emitters stay with their scene */
  clear() {
    this.#sweep();
    for (const e of this.active) if (e.def.status) e.stopped = true;
    this.pending = this.pending.filter(e => !e.def.status && !e.stopped);
  }
  #sweep() {
    for (const e of this.active) {
      this.#release(e, true);
      e.fresh = true;
    }
    for (const p of this.pools) p.reset();
    for (const T of this.trails) {
      T.free = true;
      T.stopped = true;
    }
    for (const b of this.bolts) b.free = true;
    this.streams.length = 0;
    this.later.length = 0;
    const shots = this.shots;
    this.shots = [];
    for (const s of shots) {
      this.#release(s, true);
      s.done();
    }
    for (const L of this.lights) {
      L.t = L.dur;
      L.peak = 0;
      L.l.intensity = 0;
    }
  }
  update(dt) {
    if (G.scene && G.scene !== this.scene) this.attach(G.scene);
    const scene = this.scene,
      cam = G.camera;
    if (!scene || !cam) return;
    this.t += dt;
    SH.uT.value = this.t;
    for (const p of this.pools) p.now = this.t;
    const F = this.F;
    F.q = G.quality === 'low' ? 0.5 : G.quality === 'medium' || G.quality === 'light' ? 0.75 : 1;
    cam.updateWorldMatrix?.(true, false);
    F.cam.setFromMatrixPosition(cam.matrixWorld);
    this.#ambient(dt);
    for (let i = this.later.length - 1; i >= 0; i--)
      if (this.later[i].t <= this.t) {
        const l = this.later[i];
        this.later.splice(i, 1);
        l.f();
      }
    this.flames.begin();
    const A = this.active;
    for (let i = A.length - 1; i >= 0; i--) {
      const e = A[i];
      if (e.stopped && !e.def.linger) {
        this.#release(e);
        A[i] = A[A.length - 1];
        A.pop();
        continue;
      }
      if (e.stopped) {
        e.dying = (e.dying ?? 0) + dt;
        if (e.dying > e.def.linger) {
          this.#release(e);
          A[i] = A[A.length - 1];
          A.pop();
          continue;
        }
      }
      if (e.follow) e.follow.getWorldPosition(e.pos);
      const d = e.pos.distanceTo(F.cam);
      if (d > (e.def.range ?? 70) + (e.opts.radius ?? 0)) {
        if (e.hold.length) this.#release(e, true);
        e.fresh = true;
        continue;
      }
      e.age += dt;
      F.em(e);
      if (e.fresh) {
        e.fresh = false;
        e.def.warm?.(F, e);
      }
      e.def.tick(F, e, dt);
    }
    this.flames.commit();
    for (let i = this.shots.length - 1; i >= 0; i--) this.#shot(this.shots[i], dt, i);
    const R = this.ribbons;
    R.begin();
    this.#trails(dt);
    this.#bolts(dt);
    this.#streams(dt);
    for (const s of this.shots) if (s.def.tail) this.#tail(s);
    R.commit();
    for (const L of this.lights)
      if (L.t < L.dur) {
        L.t += dt;
        const q = clamp(L.t / L.dur);
        L.l.intensity = q >= 1 ? 0 : L.peak * (1 - q) * (1 - q);
      }
    for (const p of this.pools) p.flush(this.t);
  }
  /** angle on screen of a world direction at p, for sprites that point where they fly */
  screenAngle(p, dir) {
    const c = G.camera;
    _a.copy(p).applyMatrix4(c.matrixWorldInverse);
    _b.copy(p).add(dir).applyMatrix4(c.matrixWorldInverse);
    const k = _a.z / _b.z;
    return Math.atan2(_b.y * k - _a.y, _b.x * k - _a.x);
  }
  // ---------------------------------------------------------------- internals
  attach(scene) {
    if (this.scene) this.#sweep();
    this.scene = scene;
    scene.add(this.root);
    let l = this.byScene.get(scene);
    if (!l) this.byScene.set(scene, (l = []));
    this.active = l;
    this.ambT = 0;
    if (this.pending.length && !(G.mode === 'battle' && scene === G.zone?.scene)) {
      for (const e of this.pending) if (!e.stopped) l.push(e);
      this.pending.length = 0;
    }
    this.#ambient(1);
  }
  #homeScene() {
    const z = G.zone?.scene ?? null,
      s = this.scene;
    if (G.mode === 'battle') return s && s !== z ? s : null;
    if (G.mode === 'transition') return z ?? s;
    return s && z && s !== z ? s : (z ?? s);
  }
  #home(s, h) {
    let l = this.byScene.get(s);
    if (!l) this.byScene.set(s, (l = []));
    l.push(h);
  }
  #unknown(n) {
    if (!this.warned.has(n)) {
      this.warned.add(n);
      console.warn('vfx: unknown effect', n);
    }
  }
  /** persistent instance owned by an emitter or projectile. First call returns the pool (write it with .s()), later calls return null; either way the pool is aimed at that slot */
  hold(pool, owner, key) {
    for (const h of owner.hold)
      if (h.pool === pool && h.key === key) {
        pool.o = h.i * pool.stride;
        pool.heldDirty = true;
        return null;
      }
    const k = pool.held.indexOf(null);
    if (k < 0) {
      pool.o = pool.a.length;
      return null;
    }
    pool.held[k] = owner;
    owner.hold.push({ pool, key, i: k });
    pool.force = k;
    return pool;
  }
  #release(e, now) {
    for (const { pool, i } of e.hold) {
      const o = i * pool.stride,
        a = pool.a,
        ar = pool === this.arcs;
      if (now) a[o + pool.lifeAt] = 0;
      else {
        const age = this.t - a[o + 3],
          life = age + 0.45;
        a[o + pool.lifeAt] = life;
        a[o + (ar ? 25 : 22)] = age / life;
        if (ar) a[o + 21] = a[o + 20];
        else a[o + 11] = a[o + 10];
      }
      pool.held[i] = null;
      pool.heldDirty = true;
    }
    e.hold.length = 0;
  }
  #ambient(dt) {
    this.ambT -= dt;
    if (this.ambT > 0) return;
    this.ambT = 0.2;
    const A = this.amb;
    A.length = 0;
    for (const o of this.scene.children) if (o.isLight && !o.isPointLight && !o.isSpotLight && o.visible) A.push(o);
    const c = SH.uAmb.value.setRGB(0, 0, 0);
    if (!A.length) c.setRGB(0.9, 0.9, 0.9);
    for (const l of A) {
      const k = l.isAmbientLight ? 0.32 : l.isHemisphereLight ? 0.3 : 0.2;
      c.r += l.color.r * l.intensity * k;
      c.g += l.color.g * l.intensity * k;
      c.b += l.color.b * l.intensity * k;
    }
    SH.uSun.value.copy(U.uSunDir.value);
    const m = Math.max(c.r, c.g, c.b, 0.001),
      lo = 0.3,
      hi = 1.05;
    SH.uAddK.value = 1 - 0.5 * smooth(0.6, 1.1, m);
    if (m < lo) {
      c.multiplyScalar(lo / m);
    } else if (m > hi) c.multiplyScalar(hi / m);
    const f = this.scene.fog;
    if (f) {
      SH.uFogC.value.copy(f.color);
      if (f.isFogExp2) SH.uFogP.value.set(f.density, 0, 0);
      else SH.uFogP.value.set(0, f.near, f.far);
    } else SH.uFogP.value.set(0, 1e6, 2e6);
  }
  #shot(S, dt, i) {
    const F = this.F;
    S.t += dt;
    if (S.target) S.target.getWorldPosition(S.b);
    const q = clamp((S.t - S.wind) / S.dur),
      e = S.def.ease ? S.def.ease(q) : q;
    S.prev.copy(S.p);
    S.p.lerpVectors(S.a, S.b, e);
    S.p.y += Math.sin(Math.PI * e) * S.arc;
    if (S.def.weave) {
      const w = Math.sin(e * Math.PI) * S.def.weave;
      S.p.x += -S.dir.z * Math.sin(e * 11) * w;
      S.p.z += S.dir.x * Math.sin(e * 11) * w;
      S.p.y += Math.cos(e * 9) * w * 0.6;
    }
    _d.copy(S.p).sub(S.prev);
    if (_d.lengthSq() > 1e-6) S.dir.copy(_d).normalize();
    S.travelling = S.t >= S.wind;
    if (S.travelling) {
      const h = S.h,
        N = h.length / 3;
      if (S.n === N) {
        h.copyWithin(0, 3);
        S.n--;
      }
      h[S.n * 3] = S.p.x;
      h[S.n * 3 + 1] = S.p.y;
      h[S.n * 3 + 2] = S.p.z;
      S.n++;
    }
    F.set(S.p, (S.fo ??= { scale: S.k, ground: S.b.y - 9 }));
    F.pal = S.pal;
    S.def.tick(F, S, dt);
    if (q >= 1) {
      this.#release(S, true);
      this.shots.splice(i, 1);
      if (S.opts.burst !== false)
        this.burst(
          S.def.hit ?? S.name,
          S.b,
          S.opts.color !== undefined
            ? { scale: S.k, color: S.opts.color, dir: S.dir, fast: true }
            : { scale: S.k, dir: S.dir, fast: true },
        );
      S.done();
    }
  }
  #tail(S) {
    const h = S.h,
      n = S.n;
    if (n < 3) return;
    const R = this.ribbons,
      c = this.F.cam,
      w = S.def.tail * S.k;
    for (let i = 0; i < n; i++) {
      const j = Math.min(n - 1, i + 1),
        k = Math.max(0, i - 1);
      _d.set(h[j * 3] - h[k * 3], h[j * 3 + 1] - h[k * 3 + 1], h[j * 3 + 2] - h[k * 3 + 2]);
      _a.set(h[i * 3], h[i * 3 + 1], h[i * 3 + 2]);
      _v.copy(c).sub(_a).cross(_d).normalize().multiplyScalar(w);
      R.pair(
        _a.x + _v.x,
        _a.y + _v.y,
        _a.z + _v.z,
        _a.x - _v.x,
        _a.y - _v.y,
        _a.z - _v.z,
        i / (n - 1),
        1,
        RIB.comet,
        S.pal,
        1.5,
      );
    }
    R.cut();
  }
  #trails(dt) {
    const R = this.ribbons;
    for (const T of this.trails) {
      if (T.free) continue;
      const h = T.h;
      if (!T.stopped) {
        if (T.n === TRAIL_N) {
          h.copyWithin(0, 7);
          T.n--;
        }
        T.base.getWorldPosition(_a);
        T.tip.getWorldPosition(_b);
        if (T.wide !== 1) _b.sub(_a).multiplyScalar(T.wide).add(_a);
        const o = T.n * 7;
        h[o] = _a.x;
        h[o + 1] = _a.y;
        h[o + 2] = _a.z;
        h[o + 3] = _b.x;
        h[o + 4] = _b.y;
        h[o + 5] = _b.z;
        h[o + 6] = this.t;
        if (dt > 0 || !T.n) T.n++;
      }
      let s = 0;
      while (s < T.n && this.t - h[s * 7 + 6] > T.len) s++;
      if (s > 1) {
        h.copyWithin(0, (s - 1) * 7);
        T.n -= s - 1;
      }
      if (T.stopped && (T.n < 2 || this.t - h[(T.n - 1) * 7 + 6] > T.len)) {
        T.free = true;
        T.base = T.tip = null;
        continue;
      }
      if (T.n < 2) continue;
      const n = T.n;
      let sp0 = -1;
      for (let i = 0; i < n - 1; i++) {
        const p0 = Math.max(0, i - 1) * 7,
          p1 = i * 7,
          p2 = (i + 1) * 7,
          p3 = Math.min(n - 1, i + 2) * 7,
          sp1 =
            Math.hypot(h[p2 + 3] - h[p1 + 3], h[p2 + 4] - h[p1 + 4], h[p2 + 5] - h[p1 + 5]) /
            Math.max(1e-3, h[p2 + 6] - h[p1 + 6]);
        if (sp0 < 0) sp0 = sp1;
        for (let k = 0; k < SUB + (i === n - 2 ? 1 : 0); k++) {
          const f = k / SUB,
            f2 = f * f,
            f3 = f2 * f;
          const w0 = -0.5 * f3 + f2 - 0.5 * f,
            w1 = 1.5 * f3 - 2.5 * f2 + 1,
            w2 = -1.5 * f3 + 2 * f2 + 0.5 * f,
            w3 = 0.5 * f3 - 0.5 * f2;
          for (let j = 0; j < 6; j++) CR[j] = h[p0 + j] * w0 + h[p1 + j] * w1 + h[p2 + j] * w2 + h[p3 + j] * w3;
          const age = this.t - (h[p1 + 6] + (h[p2 + 6] - h[p1 + 6]) * f),
            u = clamp(1 - age / T.len);
          const mv = smooth(3, 11, sp0 + (sp1 - sp0) * f);
          R.pair(
            CR[0] + (CR[3] - CR[0]) * 0.25,
            CR[1] + (CR[4] - CR[1]) * 0.25,
            CR[2] + (CR[5] - CR[2]) * 0.25,
            CR[3],
            CR[4],
            CR[5],
            u,
            Math.min(1, u * 4) * mv,
            RIB.trail,
            T.pal,
            T.glow,
          );
        }
        sp0 = sp1;
      }
      R.cut();
    }
  }
  #bolts(dt) {
    for (const B of this.bolts) {
      if (B.free) continue;
      B.t += dt;
      if (B.t < 0) continue;
      if (B.t >= B.life) {
        B.free = true;
        continue;
      }
      const st = Math.floor(B.t * B.hz),
        n = B.points,
        P = B.pt;
      const q = B.t / B.life; // redrawn like animation frames, not wriggled
      if (st !== B.step) {
        B.step = st;
        const len = Math.hypot(B.bx - B.ax, B.by - B.ay, B.bz - B.az),
          j = (B.jag * len) / n;
        for (let i = 0; i < n; i++) {
          const f = i / (n - 1),
            m = i && i < n - 1 ? 1 : 0,
            z = (i % 2 ? 1 : -1) * j * (0.55 + Math.random() * 0.75);
          P[i * 4] = B.ax + (B.bx - B.ax) * f;
          P[i * 4 + 1] = B.ay + (B.by - B.ay) * f + (Math.random() - 0.5) * j * m;
          P[i * 4 + 2] = B.az + (B.bz - B.az) * f;
          P[i * 4 + 3] = z * m;
        }
        B.br = Math.random();
      }
      const on = q < 0.7 || st % 2 === 0 ? 1 : 0.25,
        w = B.width * (q < 0.12 ? 1.5 : 1 - q * 0.6);
      this.#zig(P, n, w, on, B);
      for (let b = 0; b < B.branches; b++) {
        const s = 1 + Math.floor(((B.br * 7.3 + b * 0.37) % 1) * (n - 3)),
          side = (b % 2 ? 1 : -1) * (0.6 + ((B.br * 13 + b * 0.61) % 1) * 0.7);
        this.#branch(P, s, n, side, w * 0.55, on, B);
      }
    }
  }
  #zigSide(P, n) {
    _d.set(P[(n - 1) * 4] - P[0], P[(n - 1) * 4 + 1] - P[1], P[(n - 1) * 4 + 2] - P[2]);
    _v.copy(this.F.cam);
    _v.x -= P[0];
    _v.y -= P[1];
    _v.z -= P[2];
    _v.cross(_d).normalize();
  }
  #zig(P, n, w, alpha, B) {
    const R = this.ribbons;
    this.#zigSide(P, n);
    const sx = _v.x,
      sy = _v.y,
      sz = _v.z;
    for (let i = 0; i < n; i++) {
      const o = P[i * 4 + 3],
        x = P[i * 4] + sx * o,
        y = P[i * 4 + 1] + sy * o,
        z = P[i * 4 + 2] + sz * o,
        k = w * 2.1 * (i === n - 1 ? 0.25 : i === 0 ? 0.6 : 0.75 + 0.5 * Math.abs(Math.sin(i * 2.7 + B.br * 9)));
      R.pair(
        x + sx * k,
        y + sy * k,
        z + sz * k,
        x - sx * k,
        y - sy * k,
        z - sz * k,
        i / (n - 1),
        alpha,
        RIB.bolt,
        B.pal,
        B.glow,
      );
    }
    R.cut();
  }
  #branch(P, s, n, side, w, alpha, B) {
    const R = this.ribbons;
    this.#zigSide(P, n);
    const sx = _v.x,
      sy = _v.y,
      sz = _v.z,
      dl = _d.length() / n;
    _d.normalize();
    const o = P[s * 4 + 3];
    let x = P[s * 4] + sx * o,
      y = P[s * 4 + 1] + sy * o,
      z = P[s * 4 + 2] + sz * o;
    for (let i = 0; i < 4; i++) {
      const k = w * 2 * (1 - i / 3.4);
      R.pair(
        x + sx * k,
        y + sy * k,
        z + sz * k,
        x - sx * k,
        y - sy * k,
        z - sz * k,
        1 - i / 3,
        alpha,
        RIB.bolt,
        B.pal,
        B.glow,
      );
      const a = dl * (0.35 + (i % 2) * 0.6),
        b = dl * side * (i % 2 ? 0.25 : 0.95);
      x += _d.x * a + sx * b;
      y += _d.y * a + sy * b;
      z += _d.z * a + sz * b;
    }
    R.cut();
  }
  #streams(dt) {
    const R = this.ribbons,
      L = this.streams;
    for (let i = L.length - 1; i >= 0; i--) {
      const s = L[i];
      s.t += dt;
      if (s.t < 0) continue;
      if (s.t >= s.life) {
        L[i] = L[L.length - 1];
        L.pop();
        continue;
      }
      const q = s.t / s.life,
        h = clamp(q * 2.4),
        tl = clamp((q - 0.45) * 1.85),
        N = 18;
      _d.set(s.bx - s.ax, s.by - s.ay, s.bz - s.az);
      const sx = -_d.z,
        sz = _d.x,
        sl = Math.hypot(sx, sz) || 1;
      for (let j = 0; j < N; j++) {
        const f = tl + ((h - tl) * j) / (N - 1),
          b = Math.sin(f * Math.PI),
          wv = Math.sin(f * 9 + s.t * 7) * 0.12;
        const x = s.ax + _d.x * f + (sx / sl) * (s.side * b + wv),
          y = s.ay + _d.y * f + s.bow * b,
          z = s.az + _d.z * f + (sz / sl) * (s.side * b + wv);
        _a.set(x, y, z);
        _v.copy(this.F.cam).sub(_a);
        _b.set(_d.x, _d.y + s.bow * Math.cos(f * Math.PI) * 3, _d.z);
        _v.cross(_b).normalize().multiplyScalar(s.width);
        R.pair(x + _v.x, y + _v.y, z + _v.z, x - _v.x, y - _v.y, z - _v.z, j / (N - 1), 1, RIB.stream, s.pal, s.glow);
      }
      R.cut();
    }
  }
}
/** what the recipes in effects.js draw with. One instance, re-aimed for every call, so nothing is allocated per frame. */
class Fx {
  constructor(v) {
    this.v = v;
    this.sp = v.sprites;
    this.dc = v.decals;
    this.ar = v.arcs;
    this.so = v.solids;
    this.fl = v.flames;
    this.cam = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.yq = new THREE.Quaternion();
    this.fq = new THREE.Quaternion();
    this.q = 1;
    this.x = this.y = this.z = this.gy = this.cy = 0;
    this.k = 1;
    this.dx = 0;
    this.dz = 1;
    this.dy = 0;
    this.pal = null;
    this.cnt = 1;
    this.flip = 1;
    this.tp = new THREE.Vector3();
  }
  set(p, o) {
    this.x = p.x;
    this.y = p.y;
    this.z = p.z;
    const k = (this.k = o.scale ?? 1);
    this.fast = !!o.fast;
    this.cnt = o.count > 0 ? (o.count > 4 ? Math.min(3, o.count / 12) : o.count) : 1;
    this.pal = palOf(o.color);
    this.gy = o.ground ?? this.ground(p.x, p.y, p.z);
    this.cy = p.y - this.gy > 0.45 ? p.y : this.gy + 1.15 * Math.min(2.2, k);
    const d = o.dir;
    if (d && d.x * d.x + d.z * d.z > 1e-5) {
      const l = Math.hypot(d.x, d.z);
      this.dx = d.x / l;
      this.dz = d.z / l;
      this.dy = d.y / Math.hypot(d.x, d.y, d.z);
      this.hasDir = true;
    } else {
      let x = p.x - this.cam.x,
        z = p.z - this.cam.z;
      const l = Math.hypot(x, z) || 1;
      this.dx = x / l;
      this.dz = z / l;
      this.dy = d ? Math.sign(d.y) : 0;
      this.hasDir = false;
    }
    this.yq.setFromAxisAngle(UP, Math.atan2(this.dx, this.dz));
    const t = o.target;
    if (t) {
      if (t.isObject3D) t.getWorldPosition(this.tp);
      else this.tp.copy(t);
    } else this.tp.set(p.x, p.y + 2, p.z);
  }
  recoil(d) {
    if (G.mode === 'battle' && this.hasDir) {
      this.x -= this.dx * d * this.k;
      this.z -= this.dz * d * this.k;
    }
  }
  em(e) {
    const o = e.opts;
    this.x = e.pos.x;
    this.y = e.pos.y;
    this.z = e.pos.z;
    this.k = o.scale ?? 1;
    this.cnt = 1;
    this.pal = e.pal ??= palOf(o.color);
    if (e.def.ground && e.gy === undefined) e.gy = this.ground(e.pos.x, e.pos.y, e.pos.z);
    this.gy = e.def.ground ? e.gy : e.pos.y;
    this.cy = e.pos.y;
    const d = o.dir;
    if (d) {
      const l = Math.hypot(d.x, d.z) || 1;
      this.dx = d.x / l;
      this.dz = d.z / l;
    } else {
      this.dx = 0;
      this.dz = 1;
    }
    this.yq.setFromAxisAngle(UP, Math.atan2(this.dx, this.dz));
  }
  /** height of the floor under a point: zone collision in the field, the arena plane in battle */
  ground(x, y, z) {
    if (G.mode !== 'battle' && G.zone?.physics && this.v.scene === G.zone.scene) {
      let g = null;
      try {
        g = G.zone.physics.groundY(x, z, y + 0.4);
      } catch {}
      if (g !== null && y - g < 6) return g;
      return y - 0.02;
    }
    return y > 0.45 && y < 5 ? 0 : y;
  }
  /** quality-scaled count, at least 1 */
  n(c) {
    return Math.max(1, Math.round(c * this.q * this.cnt));
  }
  /** how many to emit this frame on stream i of an emitter at r per second */
  every(e, i, r, dt) {
    if (e.stopped) return 0;
    e.acc[i] += r * dt * e.rate * this.q * this.cnt;
    const n = Math.floor(e.acc[i]);
    e.acc[i] -= n;
    return Math.min(n, 12);
  }
  r(a, b) {
    return a + Math.random() * (b - a);
  }
  pick(a) {
    return a[(Math.random() * a.length) | 0];
  }
  /** random unit vector into rx ry rz; up biases it into the upper half */
  dirn(up = 0) {
    const z = Math.random() * 2 - 1,
      a = Math.random() * 6.2832,
      s = Math.sqrt(1 - z * z);
    this.rx = Math.cos(a) * s;
    this.ry = up ? Math.abs(z) * up + (1 - up) * z : z;
    this.rz = Math.sin(a) * s;
  }
  /** quaternion: face dir, then pitch, then roll about the facing axis */
  face(pitch = 0, roll = 0) {
    _e.set(pitch, 0, roll, 'YXZ');
    return this.quat.setFromEuler(_e).premultiply(this.yq);
  }
  /** blade plane: contains the facing direction, rolled, and leaned towards the viewer so a flat cut never vanishes edge-on */
  blade(roll, lean = 0.55) {
    const n = _a.set(-this.dz * -Math.sin(roll), Math.cos(roll), this.dx * -Math.sin(roll));
    _v.set(this.cam.x - this.x, this.cam.y - this.cy, this.cam.z - this.z).normalize();
    if (n.dot(_v) < 0) lean = -lean;
    n.addScaledVector(_v, lean);
    _b.set(this.dx, 0, this.dz);
    _b.addScaledVector(n, -_b.dot(n) / n.lengthSq()).normalize();
    n.normalize();
    _d.crossVectors(n, _b);
    return this.quat.setFromRotationMatrix(MX.makeBasis(_d, n, _b));
  }
  /** quaternion whose +Y points at the camera (rings seen face on) */
  toCam(x = this.x, y = this.cy, z = this.z) {
    return this.fq.setFromUnitVectors(
      UP,
      _v
        .copy(this.cam)
        .set(this.cam.x - x, this.cam.y - y, this.cam.z - z)
        .normalize(),
    );
  }
  tilt(ax, az) {
    _e.set(ax, Math.random() * 6.28, az, 'XYZ');
    return this.quat.setFromEuler(_e);
  }
  light(c, i, d, dist, delay) {
    this.v.light(this.x, this.cy + 0.3, this.z, c, i * Math.min(2, this.k), d, dist, delay);
  }
}
