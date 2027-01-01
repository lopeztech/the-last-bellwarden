// The one shared context. Everything hangs off G; each file's first line says who owns it.
export const G = {
  renderer: null,
  canvas: null,
  scene: null,
  camera: null, // the view being rendered right now
  time: { now: 0, dt: 0, scale: 1, frame: 0 },
  quality: 'high', // 'high' | 'medium' | 'light' | 'low' : the tier in use, which Auto may change
  mode: 'boot', // 'boot'|'title'|'field'|'dialogue'|'menu'|'cutscene'|'battle'|'transition'|'ending'
  bus: null,
  input: null,
  assets: null,
  state: null,
  gfx: null,
  vfx: null,
  audio: null,
  ui: null,
  zone: null,
  player: null,
  battle: null,
  flow: null,
  params: new URLSearchParams(location.search),
};
class Bus {
  #m = new Map();
  on(t, f) {
    if (!this.#m.has(t)) this.#m.set(t, new Set());
    this.#m.get(t).add(f);
    return () => this.#m.get(t).delete(f);
  }
  once(t, f) {
    const off = this.on(t, (...a) => {
      off();
      f(...a);
    });
    return off;
  }
  emit(t, d) {
    const s = this.#m.get(t);
    if (s)
      for (const f of [...s]) {
        try {
          f(d);
        } catch (e) {
          console.error('bus', t, e);
          G.fault?.(e, `bus ${t}`);
        }
      }
  }
}
G.bus = new Bus();

// ---- small maths helpers used everywhere
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)); // frame-rate independent smoothing
export const dampAngle = (a, b, k, dt) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * (1 - Math.exp(-k * dt));
};
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const ease = {
  out: t => 1 - (1 - t) ** 3,
  in: t => t ** 3,
  inOut: t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  elastic: t => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * 2.094) + 1),
};
export function rng(seed = 1) {
  let s = seed >>> 0;
  const f = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + f() * (b - a);
  f.pick = a => a[Math.floor(f() * a.length)];
  f.int = (a, b) => Math.floor(f.range(a, b + 1));
  return f;
}

// ---- timers on GAME time (they obey pause, slow motion and G.sim)
const timers = new Set();
/** await wait(0.5) : game-time delay */
export const wait = s => new Promise(r => timers.add({ t: s, r }));
/** tween(0.4, t => ..., ease.out) : calls f with 0..1, resolves when done */
export const tween = (dur, f, e = t => t) =>
  new Promise(r => {
    f(e(0));
    timers.add({ t: dur, dur, f, e, r });
  });
export function tickTimers(dt) {
  for (const k of [...timers]) {
    k.t -= dt;
    if (k.f) {
      try {
        k.f(k.e(clamp(1 - k.t / k.dur)));
      } catch (e) {
        console.error(e);
        k.t = 0;
      }
    }
    if (k.t <= 0) {
      timers.delete(k);
      k.r();
    }
  }
}
