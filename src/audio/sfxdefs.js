// Every sound effect in Leo and the Dragon’s Egg, as code. Recipes ADD layers into buffers; bank.js renders them once and index.js plays them.
// Tonal effects sit on D pentatonic (D E F# A B) so they agree with the score. Same worker rules as dsp.js: one import line, `export const`.
import {
  TAU,
  mtof,
  prng,
  secs,
  svf,
  peak,
  mix,
  drive,
  fades,
  levelSoft,
  specNoise,
  ensemble,
  partials,
  osc,
  noise,
  perc,
  hump,
  glide,
  pluck,
  BELL,
  TOLL,
} from './dsp.js';

const SR = 44100;
const mk = (s, f, o = {}) => {
  const b = secs(s, SR);
  f(b);
  if (o.lp) svf(b, SR, 'lp', o.lp, 0.6);
  svf(b, SR, 'hp', o.hp ?? 45, 0.6);
  return fades(b, SR, o.a ?? 0.0006, o.r ?? Math.min(0.12, s * 0.3));
};
const two = (R, s, f, o) => [mk(s, b => f(b, 0), o), mk(s, b => f(b, 1), o)]; // same gesture, different noise each side: wide
const whoosh = (b, R, { at = 0, dur = 0.3, f0 = 400, f1 = 1800, f2 = 500, q = 1.1, amp = 1, mid = 0.4 }) =>
  noise(b, SR, R, {
    at,
    dur,
    q,
    amp,
    f: t => {
      const x = t / dur;
      return x < mid ? f0 * (f1 / f0) ** (x / mid) : f1 * (f2 / f1) ** ((x - mid) / (1 - mid));
    },
    env: t => {
      const x = t / dur;
      return x < mid
        ? Math.sin(((x / mid) * Math.PI) / 2) ** 2
        : Math.cos((((x - mid) / (1 - mid)) * Math.PI) / 2) ** 2;
    },
  });
const thud = (b, R, { at = 0, f0 = 150, f1 = 55, bend = 0.035, d = 0.12, amp = 1, click = 0.4, cf = 700 }) => {
  osc(b, SR, { at, dur: d * 7, f: t => f1 + (f0 - f1) * Math.exp(-t / bend), env: perc(0.002, d), amp });
  if (click) noise(b, SR, R, { at, dur: 0.12, f: cf, q: 0.6, env: perc(0.0008, 0.016), amp: amp * click * 2.1 });
  return b;
};
const chime = (b, R, { at = 0, n = 86, amp = 0.5, t = 1.2, soft = 1 }) =>
  partials(
    b,
    SR,
    mtof(n),
    [
      [1, 1, t],
      [2.003, 0.16 * soft, t * 0.6],
      [4.02, 0.14 * soft, t * 0.3],
      [6.7, 0.035 * soft, t * 0.12],
    ],
    { at, amp, R, beat: 0.5, a: 0.0015 },
  );
const bell = (b, R, { at = 0, n = 74, amp = 0.5, t = 2.5, list = BELL }) =>
  partials(
    b,
    SR,
    mtof(n),
    list.map(([r, a, x]) => [r, a, (x * t) / 6]),
    { at, amp, R, beat: 0.6, a: 0.002 },
  );
const metal = (b, R, { at = 0, f = 1800, amp = 0.4, t = 0.35 }) =>
  partials(
    b,
    SR,
    f,
    [
      [1, 0.8, t],
      [1.47, 0.6, t * 0.8],
      [2.09, 0.5, t * 0.6],
      [2.73, 0.3, t * 0.5],
      [3.61, 0.2, t * 0.3],
    ],
    { at, amp, R, beat: 4 },
  );
const grains = (
  b,
  R,
  { at = 0, dur = 0.4, n = 24, lo = 600, hi = 3000, amp = 0.5, d = 0.012, q = 3, pow = 1.8, fall = 1 },
) => {
  for (let i = 0; i < n; i++) {
    const x = R() ** pow;
    noise(b, SR, R, {
      at: at + x * dur,
      dur: d * 7,
      f: lo * (hi / lo) ** R(),
      q,
      env: perc(0.0006, d * R.r(0.5, 1.5)),
      amp: amp * R.r(0.35, 1) * (1 - x * 0.7 * fall),
    });
  }
  return b;
};
const shards = (b, R, { at = 0, dur = 0.5, n = 16, lo = 1400, hi = 5200, amp = 0.14, t = 0.16, pow = 1.7 }) => {
  for (let i = 0; i < n; i++) {
    const x = R() ** pow;
    partials(
      b,
      SR,
      lo * (hi / lo) ** R(),
      [
        [1, 1, t * R.r(0.5, 1.6)],
        [1.63, 0.5, t * 0.6],
        [2.41, 0.25, t * 0.4],
      ],
      { at: at + x * dur, amp: amp * R.r(0.3, 1) * (1 - x * 0.6), R },
    );
  }
  return b;
};
const tone = (
  b,
  /** @type {{at?: number, dur?: number, f: any, env?: (t: number) => number, wave?: string, amp?: number}} */ {
    at = 0,
    dur = 0.2,
    f,
    env,
    wave = 'tri',
    amp = 0.4,
  },
) => osc(b, SR, { at, dur, f, env: env ?? hump(0.01, dur * 0.3, dur * 0.6), wave, amp });
const creak = (b, R, { at = 0, dur = 0.5, f0 = 180, f1 = 260, amp = 0.4 }) => {
  const t = secs(dur, SR);
  let p = 0;
  for (let i = 0; i < t.length; i++) {
    const x = i / t.length,
      f = (f0 + (f1 - f0) * x) * (1 + 0.18 * Math.sin(x * 23) + 0.08 * Math.sin(x * 61)) * 0.28;
    p += f / SR;
    if (p >= 1) {
      p -= 1 + R.n() * 0.12;
      t[i] = R.r(0.5, 1);
    }
  }
  peak(svf(svf(t, SR, 'bp', 760, 1.8), SR, 'lp', 2600, 0.7), SR, 420, 2, 9);
  for (let i = 0; i < t.length; i++) t[i] *= Math.sin((Math.PI * i) / t.length) ** 0.6;
  let m = 1e-6;
  for (const v of t) m = Math.max(m, Math.abs(v));
  return mix(b, t, amp / m, Math.floor(at * SR));
};
const scrape = (b, R, { at = 0, dur = 0.5, f = 420, amp = 0.6, rough = 34 }) => {
  const t = secs(dur, SR);
  noise(t, SR, R, { dur, f, q: 0.7, env: hump(0.05, dur - 0.2, 0.15), amp: 1 });
  noise(t, SR, R, { dur, f: f * 3.2, q: 0.9, env: hump(0.05, dur - 0.2, 0.15), amp: 0.35 });
  let g = 1,
    ph = 0;
  for (let i = 0; i < t.length; i++) {
    ph += rough / SR;
    if (ph > 1) {
      ph -= 1 + R.n() * 0.3;
      g = R.r(0.45, 1.2);
    }
    t[i] *= g;
  }
  return mix(b, svf(t, SR, 'lp', 3200, 0.6), amp, Math.floor(at * SR));
};
const fire = (b, R, { at = 0, dur = 0.8, amp = 0.8, f = 700 }) => {
  noise(b, SR, R, {
    at,
    dur,
    f: t => 260 + f * Math.exp(-((t - 0.1) ** 2) / 0.02) + f * 0.5 * Math.exp(-t / 0.3),
    q: 0.5,
    env: t => Math.min(1, t / 0.05) * Math.exp(-t / (dur * 0.32)),
    amp,
  });
  osc(b, SR, {
    at,
    dur,
    f: glide(95, 48, 0.3),
    env: t => Math.min(1, t / 0.03) * Math.exp(-t / (dur * 0.25)),
    amp: amp * 0.5,
  });
  return grains(b, R, { at: at + 0.04, dur, n: 26, lo: 1500, hi: 4200, amp: amp * 0.35, d: 0.004, pow: 1.2 });
};
const swellPad = (b, R, { at = 0, notes, dur = 1.6, amp = 0.25, a = 0.4, lp = 2600 }) => {
  const t = secs(dur, SR);
  for (const n of notes)
    for (const c of [-6, 5])
      osc(t, SR, {
        dur,
        f: mtof(n) * 2 ** (c / 1200),
        wave: 'saw',
        env: hump(a, dur * 0.15, dur * 0.85 - a),
        amp: 0.5 / notes.length,
        ph: R(),
      });
  svf(t, SR, 'lp', x => 300 + lp * Math.sin(Math.PI * Math.min(1, x / dur)), 0.7);
  return mix(b, t, amp * 2, Math.floor(at * SR));
};
const strum = (b, R, { at = 0, notes, gap = 0.05, amp = 0.35, t = 2 }) => {
  notes.forEach((n, i) =>
    mix(
      b,
      pluck(R, SR, mtof(n), t, { t60: t, bright: 0.72, pos: 0.3, soft: 900 + mtof(n) * 4 }),
      amp,
      Math.floor((at + i * gap) * SR),
    ),
  );
  return b;
};
const rumble = (b, R, { at = 0, dur = 1, f = 90, amp = 1 }) => {
  noise(b, SR, R, { at, dur, f, q: 0.8, type: 'lp', env: hump(dur * 0.12, dur * 0.2, dur * 0.66), amp: amp * 2.2 });
  return noise(b, SR, R, {
    at,
    dur,
    f: f * 4,
    q: 0.7,
    env: t => hump(dur * 0.12, dur * 0.2, dur * 0.66)(t) * (0.6 + 0.4 * Math.sin(t * 47 + 3 * Math.sin(t * 13))),
    amp: amp * 0.5,
  });
};
const zap = (b, R, { at = 0, dur = 0.4, amp = 0.5 }) => {
  const t = secs(dur, SR);
  let tgt = 0,
    v = 0,
    hold = 0;
  for (let i = 0; i < t.length; i++) {
    if (--hold <= 0) {
      hold = 18 + R() * 150;
      tgt = R.n();
    }
    v += (tgt - v) * 0.32;
    t[i] = v;
  }
  const g = secs(dur, SR);
  noise(g, SR, R, { dur, f: 3000, q: 0.5, env: () => 1, amp: 0.4 });
  let e = 1;
  for (let i = 0; i < t.length; i++) {
    if (i % 700 === 0) e = R() < 0.3 ? 0.1 : R.r(0.5, 1);
    const x = i / SR;
    t[i] = (t[i] + g[i]) * e * Math.min(1, x / 0.002) * Math.exp(-x / (dur * 0.4));
  }
  svf(t, SR, 'lp', 5200, 0.7);
  return mix(b, svf(t, SR, 'hp', 240, 0.7), amp, Math.floor(at * SR));
};
const growl = (
  b,
  R,
  {
    at = 0,
    dur = 1.6,
    f0 = 70,
    f1 = 48,
    amp = 0.8,
    form = [
      [420, 520, 300],
      [900, 1150, 700],
    ],
  },
) => {
  const t = secs(dur, SR);
  let p = 0,
    j = 0;
  for (let i = 0; i < t.length; i++) {
    const x = i / t.length;
    if (i % 90 === 0) j = j * 0.8 + R.n() * 0.12;
    const f = f0 * (f1 / f0) ** x * (1 + j) * (1 + 0.16 * Math.sin((TAU * 27 * i) / SR));
    p = (p + f / SR) % 1;
    t[i] = (2 * p - 1) * (0.75 + 0.25 * Math.sin((TAU * 31 * i) / SR)) + R.n() * 0.28;
  }
  const out = secs(dur, SR);
  for (const [a, m, z] of form)
    mix(
      out,
      svf(
        t.slice(),
        SR,
        'bp',
        s => {
          const x = s / dur;
          return x < 0.35 ? a + ((m - a) * x) / 0.35 : m + ((z - m) * (x - 0.35)) / 0.65;
        },
        2.2,
      ),
      2.4,
    );
  mix(out, svf(t.slice(), SR, 'lp', 190, 0.8), 0.55);
  const e = hump(0.12, dur * 0.4, dur * 0.5);
  for (let i = 0; i < out.length; i++) out[i] *= e(i / SR);
  drive(out, 2.2);
  return mix(b, svf(out, SR, 'lp', 2600, 0.6), amp, Math.floor(at * SR));
};
const steps4 = f => ({ vars: 4, gap: 60, max: 3, jit: 0.07, rev: 0.06, make: f });

/** id -> { make(R, variant) -> mono Float32Array or [L,R], L level dB, vars, max voices, gap ms, jit random pitch, rev send, near/far distances, duck seconds of music dip, loop } */
export const SFX = {
  // ---- moving about
  jump: {
    L: -25,
    vars: 3,
    jit: 0.04,
    make: R =>
      mk(0.26, b => {
        whoosh(b, R, { dur: 0.2, f0: 500, f1: 1500, f2: 900, amp: 0.5 });
        tone(b, { dur: 0.17, f: glide(250 + R.n() * 8, 430, 0.13), amp: 0.5, env: hump(0.012, 0.03, 0.12) });
        thud(b, R, { f0: 150, f1: 90, d: 0.02, amp: 0.35, click: 0.5, cf: 500 });
      }),
  },
  double_jump: {
    L: -24,
    vars: 3,
    jit: 0.04,
    make: R =>
      mk(0.5, b => {
        whoosh(b, R, { dur: 0.28, f0: 700, f1: 2400, f2: 1100, amp: 0.55 });
        tone(b, { dur: 0.18, f: glide(370, 640, 0.13), amp: 0.42, env: hump(0.01, 0.03, 0.13) });
        chime(b, R, { at: 0.02, n: 93, amp: 0.16, t: 0.5 });
        chime(b, R, { at: 0.07, n: 98, amp: 0.12, t: 0.5 });
      }),
  },
  land: {
    L: -26,
    vars: 3,
    jit: 0.06,
    make: R =>
      mk(0.24, b => {
        thud(b, R, { f0: 130, f1: 70, d: 0.035, amp: 0.8, click: 0.7, cf: 480 });
        noise(b, SR, R, { at: 0.008, dur: 0.16, f: 1500, q: 0.6, env: perc(0.006, 0.03), amp: 0.3 });
      }),
  },
  land_heavy: {
    L: -21,
    vars: 2,
    jit: 0.04,
    make: R =>
      mk(0.5, b => {
        thud(b, R, { f0: 150, f1: 52, d: 0.09, amp: 1, click: 0.8, cf: 420 });
        grains(b, R, { at: 0.02, dur: 0.25, n: 14, lo: 500, hi: 2200, amp: 0.3 });
      }),
  },
  pound: {
    L: -17,
    vars: 2,
    jit: 0.03,
    rev: 0.3,
    make: R =>
      two(R, 1, b => {
        thud(b, R, { f0: 210, f1: 42, d: 0.17, bend: 0.05, amp: 1.2, click: 1, cf: 500 });
        noise(b, SR, R, { dur: 0.45, f: glide(1600, 300, 0.25), q: 0.5, env: perc(0.002, 0.09), amp: 1.7 });
        grains(b, R, { at: 0.05, dur: 0.5, n: 24, lo: 350, hi: 2400, amp: 0.35, d: 0.014 });
      }),
  },
  step_grass: {
    ...steps4(R =>
      mk(
        0.17,
        b => {
          grains(b, R, { dur: 0.09, n: 11, lo: 1300, hi: 4200, amp: 0.5, d: 0.008, q: 1.2, pow: 1 });
          noise(b, SR, R, { dur: 0.12, f: 420, q: 0.7, env: perc(0.006, 0.02), amp: 0.6 });
        },
        { lp: 6000 },
      ),
    ),
    L: -33,
  },
  step_stone: {
    ...steps4(R =>
      mk(0.15, b => {
        thud(b, R, { f0: 210, f1: 120, d: 0.014, amp: 0.6, click: 1, cf: 1100 });
        noise(b, SR, R, { at: 0.004, dur: 0.06, f: 2600, q: 1, env: perc(0.0006, 0.006), amp: 0.4 });
        noise(b, SR, R, { at: 0.045, dur: 0.06, f: 1700, q: 1, env: perc(0.002, 0.008), amp: 0.25 });
      }),
    ),
    L: -32,
    rev: 0.14,
  },
  step_wood: {
    ...steps4(R =>
      mk(0.2, b => {
        const f = 170 * R.r(0.92, 1.08);
        partials(
          b,
          SR,
          f,
          [
            [1, 1, 0.12],
            [1.9, 0.6, 0.08],
            [3.3, 0.3, 0.05],
          ],
          { R },
        );
        noise(b, SR, R, { dur: 0.05, f: 900, q: 0.8, env: perc(0.0008, 0.008), amp: 0.8 });
      }),
    ),
    L: -31,
    rev: 0.1,
  },
  skid: {
    L: -28,
    vars: 2,
    gap: 200,
    make: R =>
      mk(0.4, b => {
        noise(b, SR, R, { dur: 0.38, f: glide(1500, 600, 0.35), q: 0.7, env: hump(0.02, 0.12, 0.22), amp: 0.7 });
        grains(b, R, { dur: 0.3, n: 20, lo: 700, hi: 2600, amp: 0.4, d: 0.006, pow: 1.1 });
      }),
  },
  dash: {
    L: -23,
    vars: 3,
    jit: 0.05,
    make: R =>
      two(R, 0.5, b => {
        whoosh(b, R, { dur: 0.42, f0: 350, f1: 1900, f2: 420, q: 0.8, mid: 0.22, amp: 0.9 });
        thud(b, R, { f0: 160, f1: 70, d: 0.04, amp: 0.5, click: 0.3 });
      }),
  },
  glide_open: {
    L: -23,
    vars: 2,
    make: R =>
      two(R, 0.9, b => {
        noise(b, SR, R, { dur: 0.12, f: 480, q: 0.8, env: perc(0.004, 0.02), amp: 1 });
        noise(b, SR, R, { at: 0.07, dur: 0.14, f: 380, q: 0.8, env: perc(0.004, 0.025), amp: 0.8 });
        whoosh(b, R, { at: 0.02, dur: 0.6, f0: 300, f1: 1300, f2: 700, q: 0.7, amp: 0.5 });
        chime(b, R, { at: 0.05, n: 86, amp: 0.13, t: 0.7 });
        chime(b, R, { at: 0.12, n: 93, amp: 0.1, t: 0.7 });
      }),
  },
  glide_loop: {
    L: -31,
    loop: true,
    max: 1,
    a: 0.25,
    r: 0.35,
    make: R =>
      specNoise(R, SR, 1 << 17, f =>
        f < 120 ? 0 : 1 / (1 + (f / 520) ** 1.5) + 0.9 * Math.exp(-(((f - 980) / 190) ** 2)),
      ),
  },
  updraft: {
    L: -25,
    vars: 2,
    gap: 400,
    near: 6,
    make: R =>
      two(R, 1.3, b => {
        whoosh(b, R, { dur: 1.2, f0: 220, f1: 1500, f2: 800, q: 0.7, mid: 0.55, amp: 0.9 });
        [74, 78, 81, 86].forEach((n, i) => chime(b, R, { at: 0.12 + i * 0.11, n, amp: 0.05, t: 0.9 }));
      }),
  },
  spring: {
    L: -21,
    vars: 2,
    jit: 0.03,
    make: R =>
      mk(0.75, b => {
        osc(b, SR, {
          dur: 0.7,
          f: t => 165 + 380 * Math.min(1, t / 0.16) ** 0.7 + 26 * Math.sin(TAU * 17 * t) * Math.exp(-t / 0.16),
          env: t => Math.min(1, t / 0.004) * Math.exp(-t / 0.17),
          wave: 'tri',
          amp: 0.6,
        });
        thud(b, R, { f0: 190, f1: 95, d: 0.05, amp: 0.7, click: 0.7, cf: 800 });
        chime(b, R, { at: 0.09, n: 86, amp: 0.13, t: 0.6 });
        whoosh(b, R, { at: 0.03, dur: 0.4, f0: 600, f1: 2100, f2: 1200, amp: 0.3 });
      }),
  },
  bounce: {
    L: -23,
    vars: 3,
    jit: 0.05,
    make: R =>
      mk(0.35, b => {
        osc(b, SR, {
          dur: 0.3,
          f: t => 150 + 210 * Math.min(1, t / 0.07),
          env: perc(0.004, 0.06),
          wave: 'tri',
          amp: 0.8,
        });
        noise(b, SR, R, { dur: 0.06, f: 650, q: 0.8, env: perc(0.001, 0.01), amp: 0.6 });
      }),
  },
  hurt: {
    L: -20,
    vars: 3,
    jit: 0.04,
    make: R =>
      mk(0.45, b => {
        thud(b, R, { f0: 240, f1: 90, d: 0.06, amp: 1, click: 1, cf: 900 });
        noise(b, SR, R, { dur: 0.12, f: 1500, q: 0.6, env: perc(0.001, 0.025), amp: 0.6 });
        tone(b, { at: 0.02, dur: 0.3, f: glide(330, 175, 0.22), amp: 0.34, env: hump(0.01, 0.05, 0.22) });
      }),
  },
  fall: {
    L: -22,
    vars: 1,
    make: R =>
      two(R, 1.3, b => {
        osc(b, SR, {
          dur: 1.2,
          f: t => 740 * 2 ** (-1.7 * t) * (1 + 0.012 * Math.sin(TAU * 6 * t)),
          env: hump(0.05, 0.4, 0.75),
          amp: 0.3,
        });
        whoosh(b, R, { dur: 1.2, f0: 1500, f1: 800, f2: 220, q: 0.7, mid: 0.3, amp: 0.6 });
      }),
  },
  flee: {
    L: -21,
    vars: 1,
    make: R =>
      two(R, 0.95, b => {
        for (let i = 0; i < 6; i++)
          thud(b, R, {
            at: i * 0.085 * (1 - i * 0.035),
            f0: 180,
            f1: 100,
            d: 0.02,
            amp: 0.55 - i * 0.06,
            click: 1,
            cf: 900,
          });
        whoosh(b, R, { at: 0.15, dur: 0.75, f0: 400, f1: 1700, f2: 600, q: 0.7, amp: 0.7 });
      }),
  },
  // ---- blades and field fighting
  sword_1: {
    L: -23,
    vars: 3,
    jit: 0.05,
    make: R =>
      mk(
        0.34,
        b => {
          whoosh(b, R, { dur: 0.22, f0: 700, f1: 2900, f2: 1000, q: 1, mid: 0.35, amp: 0.8 });
          metal(b, R, { at: 0.04, f: 2300, amp: 0.05, t: 0.22 });
        },
        { lp: 7500 },
      ),
  },
  sword_2: {
    L: -23,
    vars: 3,
    jit: 0.05,
    make: R =>
      mk(
        0.36,
        b => {
          whoosh(b, R, { dur: 0.24, f0: 900, f1: 2300, f2: 700, q: 1, mid: 0.3, amp: 0.85 });
          metal(b, R, { at: 0.05, f: 2000, amp: 0.05, t: 0.24 });
        },
        { lp: 7500 },
      ),
  },
  sword_3: {
    L: -20.5,
    vars: 3,
    jit: 0.04,
    make: R =>
      mk(
        0.55,
        b => {
          whoosh(b, R, { dur: 0.36, f0: 380, f1: 2500, f2: 420, q: 0.8, mid: 0.4, amp: 1 });
          whoosh(b, R, { dur: 0.32, f0: 160, f1: 500, f2: 160, q: 0.9, amp: 0.7 });
          metal(b, R, { at: 0.1, f: 1750, amp: 0.08, t: 0.4 });
        },
        { lp: 7500 },
      ),
  },
  sword_hit: {
    L: -18.5,
    vars: 4,
    jit: 0.05,
    gap: 25,
    make: R =>
      mk(
        0.42,
        b => {
          thud(b, R, { f0: 260, f1: 80, d: 0.05, amp: 1, click: 1.1, cf: 1100 });
          noise(b, SR, R, { dur: 0.2, f: glide(3000, 900, 0.08), q: 0.5, env: perc(0.0008, 0.03), amp: 1.9 });
          metal(b, R, { f: 1500 * R.r(0.94, 1.06), amp: 0.2, t: 0.3 });
        },
        { lp: 8000 },
      ),
  },
  enemy_alert: {
    L: -22,
    vars: 2,
    gap: 120,
    max: 3,
    make: R =>
      mk(
        0.5,
        b => {
          for (let i = 0; i < 5; i++)
            partials(
              b,
              SR,
              R.r(520, 900),
              [
                [1, 0.7, 0.05],
                [2.3, 0.5, 0.04],
              ],
              { at: i * 0.032, amp: 0.5, R },
            );
          osc(b, SR, {
            at: 0.12,
            dur: 0.3,
            f: t => (t < 0.09 ? 233 : 330),
            wave: 'saw',
            env: hump(0.012, 0.1, 0.15),
            amp: 0.22,
          });
        },
        { lp: 3000 },
      ),
  },
  enemy_stomp: {
    L: -18.5,
    vars: 3,
    jit: 0.05,
    make: R =>
      mk(0.45, b => {
        thud(b, R, { f0: 320, f1: 75, bend: 0.05, d: 0.07, amp: 1, click: 1, cf: 600 });
        osc(b, SR, {
          at: 0.03,
          dur: 0.22,
          f: t => 210 + 420 * Math.min(1, t / 0.1),
          wave: 'tri',
          env: perc(0.006, 0.05),
          amp: 0.5,
        });
        grains(b, R, { at: 0.02, dur: 0.2, n: 10, lo: 700, hi: 2600, amp: 0.35 });
      }),
  },
  // ---- things in the world
  glint: {
    L: -24,
    vars: 1,
    max: 6,
    gap: 25,
    rev: 0.25,
    make: R =>
      mk(0.75, b => {
        chime(b, R, { n: 74, amp: 0.6, t: 0.7 });
        chime(b, R, { at: 0.045, n: 81, amp: 0.42, t: 0.7 });
        noise(b, SR, R, { dur: 0.02, f: 5000, q: 1, env: perc(0.0006, 0.003), amp: 0.15 });
      }),
  },
  feather: {
    L: -19.5,
    vars: 1,
    rev: 0.5,
    duck: 1.8,
    make: R =>
      two(
        R,
        2.8,
        (b, s) => {
          [74, 81, 78, 85, 86, 93].forEach((n, i) =>
            bell(b, R, { at: 0.06 + i * 0.13 + s * 0.012, n, amp: 0.24, t: 2 }),
          );
          whoosh(b, R, { dur: 1.3, f0: 500, f1: 2600, f2: 1400, q: 0.8, mid: 0.6, amp: 0.16 });
          swellPad(b, R, { at: 0.3, notes: [62, 69, 74, 78], dur: 2.2, amp: 0.16, a: 0.5 });
        },
        { r: 0.5 },
      ),
  },
  chest_open: {
    L: -20,
    vars: 1,
    rev: 0.3,
    make: R =>
      two(
        R,
        1.6,
        b => {
          thud(b, R, { f0: 300, f1: 160, d: 0.02, amp: 0.7, click: 1.2, cf: 1500 });
          creak(b, R, { at: 0.08, dur: 0.5, f0: 160, f1: 300, amp: 0.45 });
          thud(b, R, { at: 0.58, f0: 170, f1: 80, d: 0.06, amp: 0.6, click: 0.6 });
          [69, 74, 76, 81, 86].forEach((n, i) => chime(b, R, { at: 0.45 + i * 0.08, n, amp: 0.13, t: 1 }));
          whoosh(b, R, { at: 0.3, dur: 0.9, f0: 500, f1: 2400, f2: 1500, amp: 0.16 });
        },
        { r: 0.4 },
      ),
  },
  item_get: {
    L: -17.5,
    vars: 1,
    rev: 0.4,
    duck: 2.6,
    make: R =>
      two(
        R,
        3.4,
        (b, s) => {
          [
            [81, 0],
            [76, 0.15],
            [78, 0.3],
            [85, 0.45],
            [86, 0.68],
            [90, 0.82],
            [93, 0.96],
          ].forEach(([n, t], i) =>
            bell(b, R, { at: t + s * 0.008, n, amp: i === 4 ? 0.36 : 0.27, t: i > 3 ? 3 : 1.8 }),
          );
          strum(b, R, { notes: [50, 57, 62, 66], gap: 0.04, amp: 0.22, t: 1.4 });
          strum(b, R, { at: 0.66, notes: [50, 57, 62, 64, 69, 74, 78], gap: 0.035, amp: 0.24, t: 2.4 });
          swellPad(b, R, { at: 0.55, notes: [50, 57, 62, 66, 69, 76], dur: 2.6, amp: 0.3, a: 0.16 });
        },
        { r: 0.8 },
      ),
  },
  key: {
    L: -21,
    vars: 1,
    rev: 0.25,
    duck: 0.8,
    make: R =>
      mk(
        1.2,
        b => {
          for (let i = 0; i < 5; i++)
            metal(b, R, { at: i * 0.05 + R() * 0.015, f: R.r(1900, 3100), amp: 0.13, t: 0.22 });
          chime(b, R, { at: 0.24, n: 81, amp: 0.3, t: 1 });
          chime(b, R, { at: 0.36, n: 88, amp: 0.3, t: 1 });
        },
        { lp: 8000 },
      ),
  },
  door_open: {
    L: -21,
    vars: 2,
    rev: 0.25,
    make: R =>
      mk(1.1, b => {
        thud(b, R, { f0: 280, f1: 140, d: 0.025, amp: 0.8, click: 1.2, cf: 1300 });
        creak(b, R, { at: 0.1, dur: 0.7, f0: 230, f1: 140, amp: 0.5 });
        thud(b, R, { at: 0.82, f0: 130, f1: 62, d: 0.07, amp: 0.8, click: 0.5 });
      }),
  },
  gate: {
    L: -19,
    vars: 1,
    rev: 0.35,
    make: R =>
      two(
        R,
        1.9,
        b => {
          for (let i = 0; i < 9; i++) {
            metal(b, R, { at: i * 0.14, f: 720 * R.r(0.93, 1.07), amp: 0.14, t: 0.12 });
            noise(b, SR, R, { at: i * 0.14, dur: 0.05, f: 1300, q: 1, env: perc(0.0008, 0.008), amp: 0.35 });
          }
          rumble(b, R, { dur: 1.35, f: 110, amp: 0.35 });
          scrape(b, R, { dur: 1.35, f: 360, amp: 0.22, rough: 26 });
          thud(b, R, { at: 1.34, f0: 170, f1: 50, d: 0.13, amp: 1.1, click: 1, cf: 600 });
          metal(b, R, { at: 1.34, f: 420, amp: 0.13, t: 0.5 });
        },
        { lp: 6000 },
      ),
  },
  boss_door: {
    L: -17,
    vars: 1,
    rev: 0.5,
    duck: 2,
    make: R =>
      two(
        R,
        3.6,
        (b, s) => {
          bell(b, R, { n: 38, amp: 0.55, t: 5, list: TOLL });
          scrape(b, R, { at: 0.35, dur: 2.2, f: 260, amp: 0.5, rough: 17 });
          rumble(b, R, { at: 0.3, dur: 2.4, f: 75, amp: 0.7 });
          thud(b, R, { at: 2.5, f0: 140, f1: 36, d: 0.24, amp: 1.3, click: 1, cf: 420 });
          grains(b, R, { at: 2.52, dur: 0.6, n: 18, lo: 400, hi: 1800, amp: 0.25 });
        },
        { lp: 4500, r: 0.8 },
      ),
  },
  plate_down: {
    L: -21,
    vars: 1,
    rev: 0.25,
    make: R =>
      mk(0.5, b => {
        scrape(b, R, { dur: 0.22, f: 420, amp: 0.35 });
        thud(b, R, { at: 0.12, f0: 190, f1: 72, d: 0.06, amp: 1, click: 1, cf: 750 });
        chime(b, R, { at: 0.15, n: 69, amp: 0.12, t: 0.5 });
      }),
  },
  plate_up: {
    L: -24,
    vars: 1,
    rev: 0.25,
    make: R =>
      mk(0.45, b => {
        scrape(b, R, { dur: 0.25, f: 560, amp: 0.35 });
        thud(b, R, { at: 0.16, f0: 230, f1: 120, d: 0.035, amp: 0.7, click: 1, cf: 1000 });
      }),
  },
  block_push: {
    L: -22,
    vars: 2,
    rev: 0.25,
    gap: 150,
    make: R =>
      mk(
        0.75,
        b => {
          scrape(b, R, { dur: 0.66, f: 300, amp: 0.9, rough: 23 });
          rumble(b, R, { dur: 0.66, f: 90, amp: 0.4 });
          thud(b, R, { at: 0.58, f0: 120, f1: 60, d: 0.05, amp: 0.5, click: 0.8, cf: 500 });
        },
        { lp: 3800 },
      ),
  },
  torch_light: { L: -21, vars: 2, rev: 0.3, make: R => mk(1.1, b => fire(b, R, { dur: 1, f: 900, amp: 0.8 })) },
  crystal: {
    L: -20,
    vars: 1,
    rev: 0.45,
    make: R =>
      two(
        R,
        1.8,
        (b, s) => {
          shards(b, R, { dur: 0.05, n: 4, lo: 2000, hi: 4200, amp: 0.08 });
          [
            [78, 0],
            [85, 0.07],
            [90, 0.14],
          ].forEach(([n, t]) => bell(b, R, { at: t + s * 0.01, n, amp: 0.3, t: 2 }));
          thud(b, R, { f0: 420, f1: 260, d: 0.02, amp: 0.35, click: 0.6, cf: 1800 });
        },
        { r: 0.5 },
      ),
  },
  crumble: {
    L: -21,
    vars: 2,
    rev: 0.25,
    near: 6,
    make: R =>
      mk(
        1.1,
        b => {
          rumble(b, R, { dur: 1, f: 120, amp: 0.4 });
          grains(b, R, { dur: 0.85, n: 44, lo: 300, hi: 2100, amp: 1.3, d: 0.014, q: 1.8, pow: 1.2 });
          for (let i = 0; i < 4; i++)
            thud(b, R, { at: R.r(0.05, 0.7), f0: 200, f1: 100, d: 0.025, amp: 0.4, click: 1 });
        },
        { lp: 4500 },
      ),
  },
  spikes: {
    L: -23,
    vars: 2,
    rev: 0.25,
    gap: 90,
    near: 5,
    make: R =>
      mk(
        0.5,
        b => {
          noise(b, SR, R, { dur: 0.16, f: glide(1500, 3600, 0.07), q: 1.4, env: hump(0.01, 0.03, 0.1), amp: 0.5 });
          metal(b, R, { at: 0.05, f: 1350, amp: 0.16, t: 0.3 });
          thud(b, R, { at: 0.05, f0: 210, f1: 110, d: 0.03, amp: 0.7, click: 1, cf: 900 });
        },
        { lp: 7000 },
      ),
  },
  break_pot: {
    L: -19,
    vars: 3,
    jit: 0.06,
    rev: 0.15,
    make: R =>
      mk(
        0.65,
        b => {
          thud(b, R, { f0: 420, f1: 190, d: 0.02, amp: 0.7, click: 1.3, cf: 1500 });
          shards(b, R, { dur: 0.34, n: 18, lo: 900, hi: 3400, amp: 0.17, t: 0.07 });
          grains(b, R, { dur: 0.35, n: 24, lo: 1000, hi: 4500, amp: 1, d: 0.006, q: 1.5 });
        },
        { lp: 8000 },
      ),
  },
  break_crate: {
    L: -18.5,
    vars: 3,
    jit: 0.06,
    rev: 0.15,
    make: R =>
      mk(
        0.65,
        b => {
          thud(b, R, { f0: 220, f1: 88, d: 0.05, amp: 0.9, click: 1.2, cf: 800 });
          for (let i = 0; i < 9; i++)
            partials(
              b,
              SR,
              R.r(240, 780),
              [
                [1, 1, 0.06],
                [2.2, 0.6, 0.04],
                [3.7, 0.3, 0.025],
              ],
              { at: R() ** 1.6 * 0.3, amp: R.r(0.2, 0.5), R },
            );
          grains(b, R, { dur: 0.3, n: 20, lo: 700, hi: 2800, amp: 1.1, d: 0.008, q: 1.4 });
        },
        { lp: 6500 },
      ),
  },
  save_bell: {
    L: -18.5,
    vars: 1,
    rev: 0.55,
    duck: 2.2,
    make: R =>
      two(
        R,
        4,
        (b, s) => {
          bell(b, R, { n: 62, amp: 0.5, t: 6 });
          [
            [78, 0.35],
            [81, 0.55],
            [86, 0.75],
            [90, 1],
          ].forEach(([n, t]) => bell(b, R, { at: t + s * 0.015, n, amp: 0.15, t: 2.6 }));
          swellPad(b, R, { at: 0.15, notes: [50, 57, 62, 66, 69], dur: 3.2, amp: 0.2, a: 0.8, lp: 1500 });
        },
        { r: 1.2 },
      ),
  },
  portal: {
    L: -19,
    vars: 1,
    rev: 0.5,
    make: R =>
      two(
        R,
        2.4,
        (b, s) => {
          whoosh(b, R, { dur: 1.8, f0: 200, f1: 1700, f2: 300, q: 1.2, mid: 0.6, amp: 0.6 });
          osc(b, SR, { dur: 2, f: t => 73 * 2 ** (t * 0.5), wave: 'tri', env: hump(0.8, 0.2, 0.9), amp: 0.45 });
          [62, 69, 76, 78, 85, 90].forEach((n, i) =>
            chime(b, R, { at: 0.25 + i * 0.15 + s * 0.03, n, amp: 0.13, t: 1.4 }),
          );
        },
        { r: 0.5 },
      ),
  },
  puzzle_step: {
    L: -21,
    vars: 1,
    rev: 0.4,
    make: R =>
      mk(1.2, b => {
        bell(b, R, { n: 69, amp: 0.4, t: 1.8 });
        thud(b, R, { f0: 240, f1: 130, d: 0.03, amp: 0.3, click: 0.5 });
      }),
  },
  puzzle_solved: {
    L: -18.5,
    vars: 1,
    rev: 0.45,
    duck: 1.6,
    make: R =>
      two(
        R,
        2.8,
        (b, s) => {
          [
            [69, 0],
            [76, 0.12],
            [74, 0.24],
            [81, 0.36],
            [85, 0.48],
            [83, 0.66],
            [90, 0.84],
          ].forEach(([n, t], i) =>
            bell(b, R, { at: t + s * 0.01, n, amp: i === 6 ? 0.34 : 0.24, t: i === 6 ? 3 : 1.6 }),
          );
          swellPad(b, R, { at: 0.3, notes: [57, 62, 64, 69], dur: 2.1, amp: 0.16, a: 0.5, lp: 1800 });
        },
        { r: 0.6 },
      ),
  },
  tick: {
    L: -26,
    vars: 2,
    gap: 60,
    rev: 0.2,
    make: R =>
      mk(0.15, b => {
        partials(
          b,
          SR,
          620,
          [
            [1, 1, 0.08],
            [2.7, 0.5, 0.04],
            [4.4, 0.2, 0.02],
          ],
          { R },
        );
        noise(b, SR, R, { dur: 0.02, f: 2200, q: 1, env: perc(0.0006, 0.003), amp: 0.7 });
      }),
  },
  zip: {
    L: -22,
    vars: 1,
    gap: 200,
    rev: 0.2,
    make: R =>
      two(
        R,
        1.5,
        b => {
          osc(b, SR, {
            dur: 1.4,
            f: t => 190 + 240 * Math.min(1, t / 0.7) + 6 * Math.sin(TAU * 21 * t),
            wave: 'tri',
            env: hump(0.08, 0.7, 0.6),
            amp: 0.25,
          });
          whoosh(b, R, { dur: 1.4, f0: 400, f1: 2200, f2: 700, q: 0.8, mid: 0.5, amp: 0.8 });
          metal(b, R, { f: 1300, amp: 0.15, t: 0.3 });
        },
        { lp: 6500 },
      ),
  },
  // ---- interface: quiet, wooden and small-bell
  ui_move: {
    L: -33,
    vars: 2,
    jit: 0.02,
    gap: 25,
    rev: 0,
    make: R =>
      mk(0.12, b => {
        partials(
          b,
          SR,
          mtof(81),
          [
            [1, 1, 0.09],
            [2.8, 0.25, 0.04],
          ],
          { R, a: 0.002 },
        );
        noise(b, SR, R, { dur: 0.02, f: 1800, q: 1, env: perc(0.0008, 0.004), amp: 0.4 });
      }),
  },
  ui_confirm: {
    L: -26,
    vars: 1,
    rev: 0.12,
    make: R =>
      mk(0.6, b => {
        chime(b, R, { n: 81, amp: 0.45, t: 0.4 });
        chime(b, R, { at: 0.07, n: 86, amp: 0.5, t: 0.6 });
      }),
  },
  ui_cancel: {
    L: -28,
    vars: 1,
    rev: 0.1,
    make: R =>
      mk(0.45, b => {
        chime(b, R, { n: 81, amp: 0.4, t: 0.3 });
        chime(b, R, { at: 0.07, n: 76, amp: 0.4, t: 0.4 });
      }),
  },
  ui_open: {
    L: -26,
    vars: 1,
    rev: 0.2,
    make: R =>
      two(R, 0.8, b => {
        whoosh(b, R, { dur: 0.3, f0: 400, f1: 1600, f2: 900, amp: 0.3 });
        [74, 78, 81].forEach((n, i) => chime(b, R, { at: 0.03 + i * 0.045, n, amp: 0.24, t: 0.7 }));
      }),
  },
  ui_close: {
    L: -28,
    vars: 1,
    rev: 0.15,
    make: R =>
      two(R, 0.6, b => {
        whoosh(b, R, { dur: 0.26, f0: 1300, f1: 900, f2: 350, amp: 0.3 });
        [78, 74].forEach((n, i) => chime(b, R, { at: 0.02 + i * 0.05, n, amp: 0.24, t: 0.45 }));
      }),
  },
  ui_error: {
    L: -26,
    vars: 1,
    rev: 0,
    make: R =>
      mk(0.32, b => {
        for (const t of [0, 0.11]) {
          osc(b, SR, { at: t, dur: 0.12, f: 156, wave: 'tri', env: perc(0.004, 0.035), amp: 0.6 });
          osc(b, SR, { at: t, dur: 0.12, f: 165, env: perc(0.004, 0.03), amp: 0.4 });
        }
      }),
  },
  blip: {
    L: -34,
    vars: 3,
    jit: 0.03,
    gap: 28,
    max: 2,
    rev: 0,
    make: R =>
      mk(0.07, b => {
        osc(b, SR, { dur: 0.065, f: 330 * R.r(0.97, 1.03), wave: 'tri', env: hump(0.006, 0.012, 0.045), amp: 0.6 });
        osc(b, SR, { dur: 0.06, f: 660, env: hump(0.006, 0.006, 0.04), amp: 0.14 });
      }),
  },
  text_done: {
    L: -32,
    vars: 1,
    rev: 0.1,
    make: R => mk(0.3, b => chime(b, R, { n: 86, amp: 0.4, t: 0.28, soft: 0.5 })),
  },
  quest: {
    L: -19.5,
    vars: 1,
    rev: 0.45,
    duck: 1.4,
    make: R =>
      two(
        R,
        2.6,
        (b, s) => {
          [
            [81, 0],
            [76, 0.2],
            [78, 0.34],
          ].forEach(([n, t]) => bell(b, R, { at: t + s * 0.01, n, amp: 0.34, t: 2.8 }));
          strum(b, R, { at: 0.32, notes: [50, 57, 64, 66], gap: 0.03, amp: 0.24, t: 1.8 });
          swellPad(b, R, { at: 0.15, notes: [50, 57, 62, 64], dur: 2.1, amp: 0.18, a: 0.35, lp: 1700 });
        },
        { r: 0.6 },
      ),
  },
  coin_spend: {
    L: -23,
    vars: 1,
    rev: 0.12,
    make: R =>
      mk(0.75, b => {
        [93, 90, 88, 86, 81].forEach((n, i) => {
          chime(b, R, { at: i * 0.055, n, amp: 0.3, t: 0.3 });
          metal(b, R, { at: i * 0.055, f: 2900 + R.n() * 300, amp: 0.05, t: 0.1 });
        });
      }),
  },
  // ---- battle
  battle_start: {
    L: -15.5,
    vars: 1,
    rev: 0.35,
    make: R =>
      two(
        R,
        2.2,
        (b, s) => {
          noise(b, SR, R, { dur: 0.16, f: glide(300, 2600, 0.15), q: 0.8, env: t => (t / 0.16) ** 2.5, amp: 0.6 });
          const t0 = 0.15;
          thud(b, R, { at: t0, f0: 230, f1: 38, bend: 0.06, d: 0.26, amp: 1.2, click: 1, cf: 700 });
          shards(b, R, { at: t0, dur: 1.1, n: 46, lo: 1100, hi: 4600, amp: 0.3, t: 0.22, pow: 2 });
          grains(b, R, { at: t0, dur: 0.8, n: 60, lo: 900, hi: 4600, amp: 1, d: 0.008, q: 1.5, pow: 2.2 });
          bell(b, R, { at: t0, n: 52, amp: 0.3, t: 3, list: TOLL });
          bell(b, R, { at: t0, n: 58, amp: 0.16, t: 2.4 });
        },
        { lp: 7500, r: 0.6 },
      ),
  },
  battle_ready: {
    L: -25,
    vars: 1,
    rev: 0.25,
    make: R =>
      mk(0.8, b => {
        chime(b, R, { n: 78, amp: 0.4, t: 0.5 });
        chime(b, R, { at: 0.06, n: 85, amp: 0.45, t: 0.8 });
      }),
  },
  attack_swing: {
    L: -21.5,
    vars: 4,
    jit: 0.06,
    make: R =>
      mk(
        0.42,
        b => {
          whoosh(b, R, { dur: 0.32, f0: 420, f1: 2300, f2: 520, q: 0.9, mid: 0.4, amp: 1 });
          whoosh(b, R, { dur: 0.3, f0: 150, f1: 420, f2: 150, q: 0.9, amp: 0.6 });
        },
        { lp: 7000 },
      ),
  },
  hit: {
    L: -17,
    vars: 4,
    jit: 0.05,
    gap: 25,
    make: R =>
      two(
        R,
        0.5,
        b => {
          thud(b, R, { f0: 280, f1: 64, d: 0.075, amp: 1.1, click: 1.2, cf: 900 });
          noise(b, SR, R, { dur: 0.25, f: glide(2600, 600, 0.1), q: 0.5, env: perc(0.0008, 0.04), amp: 2 });
        },
        { lp: 7000 },
      ),
  },
  crit: {
    L: -14.5,
    vars: 2,
    jit: 0.03,
    rev: 0.3,
    make: R =>
      two(
        R,
        1.1,
        b => {
          thud(b, R, { f0: 340, f1: 46, bend: 0.05, d: 0.15, amp: 1.3, click: 1.4, cf: 1000 });
          noise(b, SR, R, { dur: 0.5, f: glide(3400, 500, 0.16), q: 0.5, env: perc(0.0008, 0.07), amp: 2.2 });
          bell(b, R, { at: 0.012, n: 74, amp: 0.5, t: 2 });
          bell(b, R, { at: 0.02, n: 81, amp: 0.4, t: 1.8 });
          shards(b, R, { at: 0.02, dur: 0.3, n: 10, lo: 1800, hi: 4600, amp: 0.07 });
        },
        { lp: 8000 },
      ),
  },
  block: {
    L: -18.5,
    vars: 3,
    jit: 0.04,
    rev: 0.15,
    make: R =>
      mk(
        0.6,
        b => {
          metal(b, R, { f: 640 * R.r(0.96, 1.04), amp: 0.42, t: 0.4 });
          metal(b, R, { f: 1480, amp: 0.12, t: 0.2 });
          thud(b, R, { f0: 260, f1: 120, d: 0.04, amp: 0.8, click: 1, cf: 1100 });
        },
        { lp: 6500 },
      ),
  },
  perfect: {
    L: -17.5,
    vars: 1,
    rev: 0.4,
    make: R =>
      two(
        R,
        1.6,
        (b, s) => {
          metal(b, R, { f: 880, amp: 0.16, t: 0.3 });
          [
            [81, 0],
            [85, 0.05],
            [90, 0.1],
            [93, 0.15],
          ].forEach(([n, t]) => bell(b, R, { at: t + s * 0.008, n, amp: 0.28, t: 2 }));
          thud(b, R, { f0: 300, f1: 130, d: 0.04, amp: 0.5, click: 0.8, cf: 1400 });
        },
        { r: 0.5 },
      ),
  },
  miss: {
    L: -26,
    vars: 2,
    jit: 0.05,
    make: R =>
      mk(0.4, b => {
        whoosh(b, R, { dur: 0.34, f0: 900, f1: 2000, f2: 420, q: 0.9, mid: 0.25, amp: 0.8 });
        tone(b, { at: 0.05, dur: 0.22, f: glide(300, 190, 0.2), amp: 0.15 });
      }),
  },
  stagger: {
    L: -16.5,
    vars: 1,
    rev: 0.35,
    make: R =>
      two(
        R,
        1.7,
        b => {
          thud(b, R, { f0: 380, f1: 42, bend: 0.08, d: 0.2, amp: 1.2, click: 1.3, cf: 1100 });
          grains(b, R, { dur: 0.4, n: 26, lo: 700, hi: 3200, amp: 1.2, d: 0.009 });
          bell(b, R, { n: 50, amp: 0.4, t: 3.2, list: TOLL });
          osc(b, SR, {
            at: 0.05,
            dur: 0.9,
            f: glide(520, 130, 0.8),
            wave: 'tri',
            env: hump(0.02, 0.15, 0.7),
            amp: 0.25,
          });
        },
        { lp: 7000, r: 0.5 },
      ),
  },
  ember: {
    L: -17.5,
    vars: 2,
    rev: 0.25,
    make: R =>
      two(
        R,
        1.5,
        b => {
          whoosh(b, R, { dur: 0.32, f0: 250, f1: 1500, f2: 900, q: 0.7, mid: 0.8, amp: 0.6 });
          fire(b, R, { at: 0.24, dur: 1.2, f: 1300, amp: 1.1 });
          thud(b, R, { at: 0.25, f0: 170, f1: 48, d: 0.14, amp: 0.9, click: 0.5 });
        },
        { lp: 6500 },
      ),
  },
  frost: {
    L: -18,
    vars: 2,
    rev: 0.4,
    make: R =>
      two(
        R,
        1.7,
        b => {
          [98, 95, 93, 90, 88, 86, 83, 81].forEach((n, i) => chime(b, R, { at: i * 0.035, n, amp: 0.13, t: 0.5 }));
          noise(b, SR, R, { dur: 0.5, f: glide(5200, 2200, 0.4), q: 1.2, env: hump(0.12, 0.08, 0.28), amp: 0.3 });
          thud(b, R, { at: 0.36, f0: 330, f1: 120, d: 0.05, amp: 0.7, click: 1.2, cf: 1900 });
          shards(b, R, { at: 0.36, dur: 0.6, n: 22, lo: 1700, hi: 5000, amp: 0.13, t: 0.22 });
        },
        { lp: 8000, r: 0.4 },
      ),
  },
  volt: {
    L: -17.5,
    vars: 2,
    rev: 0.25,
    make: R =>
      two(
        R,
        1,
        b => {
          zap(b, R, { dur: 0.16, amp: 0.5 });
          zap(b, R, { at: 0.13, dur: 0.65, amp: 1 });
          thud(b, R, { at: 0.13, f0: 420, f1: 60, bend: 0.04, d: 0.1, amp: 1, click: 1.2, cf: 1500 });
        },
        { lp: 6500 },
      ),
  },
  mend: {
    L: -19,
    vars: 1,
    rev: 0.45,
    make: R =>
      two(
        R,
        2,
        (b, s) => {
          [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => {
            chime(b, R, { at: i * 0.07 + s * 0.01, n: n + 12, amp: 0.13, t: 1 });
          });
          strum(b, R, { notes: [50, 57, 62, 66, 69, 74], gap: 0.06, amp: 0.22, t: 1.4 });
          swellPad(b, R, { notes: [62, 66, 69, 76], dur: 1.8, amp: 0.16, a: 0.4, lp: 1800 });
        },
        { r: 0.5 },
      ),
  },
  ward: {
    L: -19,
    vars: 1,
    rev: 0.4,
    make: R =>
      two(
        R,
        1.7,
        (b, s) => {
          bell(b, R, { n: 57, amp: 0.35, t: 3 });
          bell(b, R, { at: 0.08, n: 69 + s * 0, amp: 0.28, t: 2.6 });
          osc(b, SR, {
            dur: 1.4,
            f: t => 220 + 4 * Math.sin(TAU * 7 * t),
            wave: 'tri',
            env: hump(0.15, 0.3, 0.9),
            amp: 0.2,
          });
          whoosh(b, R, { dur: 0.8, f0: 300, f1: 1400, f2: 900, q: 1.2, amp: 0.35 });
        },
        { r: 0.5 },
      ),
  },
  quake: {
    L: -15.5,
    vars: 1,
    rev: 0.3,
    make: R =>
      two(
        R,
        2,
        b => {
          rumble(b, R, { dur: 1.8, f: 105, amp: 0.8 });
          for (const [t, a] of [
            [0.02, 0.8],
            [0.26, 1],
            [0.52, 1.2],
          ])
            thud(b, R, { at: t, f0: 180, f1: 38, d: 0.15, amp: a, click: 1, cf: 450 });
          grains(b, R, { at: 0.1, dur: 1.2, n: 56, lo: 240, hi: 1900, amp: 1.3, d: 0.018, q: 1.6, pow: 1.1 });
        },
        { lp: 4500, r: 0.5 },
      ),
  },
  haste: {
    L: -20.5,
    vars: 1,
    rev: 0.3,
    make: R =>
      two(R, 1.1, (b, s) => {
        [74, 76, 78, 81, 83, 86, 88, 90, 93].forEach((n, i) =>
          chime(b, R, { at: 0.5 * (1 - (1 - i / 9) ** 1.6) + s * 0.006, n, amp: 0.2, t: 0.4 }),
        );
        whoosh(b, R, { dur: 0.6, f0: 500, f1: 2800, f2: 1600, q: 0.9, mid: 0.75, amp: 0.4 });
      }),
  },
  leech: {
    L: -19,
    vars: 1,
    rev: 0.35,
    make: R =>
      two(
        R,
        1.4,
        b => {
          osc(b, SR, {
            dur: 1.1,
            f: t => 310 * 2 ** (-1.3 * t) + 14 * Math.sin(TAU * 9 * t),
            wave: 'saw',
            env: hump(0.18, 0.2, 0.7),
            amp: 0.3,
          });
          whoosh(b, R, { dur: 1, f0: 1800, f1: 700, f2: 240, q: 1.4, amp: 0.8 });
          for (let i = 0; i < 6; i++) {
            const f = R.r(280, 620);
            osc(b, SR, { at: 0.1 + i * 0.12, dur: 0.1, f: t => f * (1 + 4 * t), env: perc(0.006, 0.02), amp: 0.3 });
          }
        },
        { lp: 2600 },
      ),
  },
  shadow: {
    L: -18,
    vars: 2,
    rev: 0.4,
    make: R =>
      two(
        R,
        1.5,
        b => {
          noise(b, SR, R, { dur: 0.5, f: glide(200, 1300, 0.5), q: 0.8, env: t => (t / 0.5) ** 2, amp: 0.8 });
          thud(b, R, { at: 0.48, f0: 150, f1: 40, d: 0.2, amp: 1.1, click: 0.7, cf: 500 });
          for (const f of [146.8, 155.6, 220])
            osc(b, SR, { dur: 1.3, f: t => f * 2 ** (-0.4 * t), wave: 'saw', env: hump(0.45, 0.1, 0.7), amp: 0.17 });
        },
        { lp: 2800, r: 0.4 },
      ),
  },
  summon: {
    L: -18,
    vars: 1,
    rev: 0.5,
    make: R =>
      two(
        R,
        2.2,
        (b, s) => {
          bell(b, R, { n: 45, amp: 0.5, t: 4, list: TOLL });
          whoosh(b, R, { dur: 1.4, f0: 160, f1: 1100, f2: 300, q: 1, mid: 0.7, amp: 0.8 });
          swellPad(b, R, { notes: [45, 52, 57, 60], dur: 1.9, amp: 0.4, a: 0.7, lp: 1500 });
          grains(b, R, { at: 0.8, dur: 0.7, n: 18, lo: 500, hi: 1900, amp: 0.3 });
        },
        { r: 0.6 },
      ),
  },
  enemy_die: {
    L: -20,
    vars: 3,
    jit: 0.04,
    rev: 0.3,
    make: R =>
      mk(
        1.2,
        b => {
          for (let i = 0; i < 9; i++)
            partials(
              b,
              SR,
              R.r(420, 1100),
              [
                [1, 0.8, 0.06],
                [2.4, 0.5, 0.04],
              ],
              { at: R() ** 1.3 * 0.45, amp: R.r(0.2, 0.45), R },
            );
          osc(b, SR, { dur: 0.7, f: glide(420, 95, 0.6), wave: 'tri', env: hump(0.015, 0.12, 0.5), amp: 0.4 });
          whoosh(b, R, { at: 0.15, dur: 0.95, f0: 500, f1: 1700, f2: 2600, q: 0.8, mid: 0.3, amp: 0.4 });
        },
        { lp: 6000 },
      ),
  },
  hero_down: {
    L: -18.5,
    vars: 1,
    rev: 0.4,
    duck: 1,
    make: R =>
      mk(
        1.7,
        b => {
          thud(b, R, { f0: 150, f1: 50, d: 0.13, amp: 1, click: 0.8, cf: 420 });
          [
            [69, 0.12],
            [65, 0.32],
            [62, 0.56],
          ].forEach(([n, t]) => bell(b, R, { at: t, n, amp: 0.32, t: 2 }));
        },
        { r: 0.5 },
      ),
  },
  levelup: {
    L: -18,
    vars: 1,
    rev: 0.4,
    duck: 2,
    make: R =>
      two(
        R,
        2.8,
        (b, s) => {
          [
            [74, 0],
            [76, 0.09],
            [81, 0.18],
            [78, 0.3],
            [85, 0.42],
            [88, 0.56],
            [90, 0.72],
          ].forEach(([n, t], i) =>
            bell(b, R, { at: t + s * 0.008, n, amp: i === 6 ? 0.34 : 0.24, t: i === 6 ? 3 : 1.6 }),
          );
          strum(b, R, { at: 0.7, notes: [50, 57, 64, 66, 73], gap: 0.03, amp: 0.24, t: 1.9 });
          swellPad(b, R, { at: 0.35, notes: [57, 62, 66, 69], dur: 2.2, amp: 0.24, a: 0.4 });
        },
        { r: 0.6 },
      ),
  },
  resonance_ready: {
    L: -18,
    vars: 1,
    rev: 0.5,
    make: R =>
      two(
        R,
        2.2,
        (b, s) => {
          noise(b, SR, R, { dur: 0.5, f: glide(500, 2600, 0.5), q: 1, env: t => (t / 0.5) ** 2.2, amp: 0.4 });
          [
            [62, 0.45],
            [69, 0.48],
            [81, 0.5],
            [88, 0.56],
          ].forEach(([n, t]) => bell(b, R, { at: t + s * 0.01, n, amp: 0.3, t: 3 }));
        },
        { r: 0.6 },
      ),
  },
  resonance_1: {
    L: -14.5,
    vars: 1,
    rev: 0.45,
    duck: 1.6,
    make: R =>
      two(
        R,
        3.2,
        (b, s) => {
          noise(b, SR, R, { dur: 0.6, f: glide(180, 1900, 0.6), q: 0.8, env: t => (t / 0.6) ** 2.4, amp: 0.8 });
          thud(b, R, { at: 0.6, f0: 260, f1: 36, bend: 0.07, d: 0.3, amp: 1.5, click: 1.2, cf: 700 });
          bell(b, R, { at: 0.6, n: 50, amp: 0.7, t: 6, list: TOLL });
          bell(b, R, { at: 0.62, n: 74, amp: 0.22, t: 3 });
          noise(b, SR, R, { at: 0.6, dur: 1, f: glide(2600, 300, 0.5), q: 0.5, env: perc(0.002, 0.18), amp: 1.8 });
        },
        { lp: 7000, r: 0.9 },
      ),
  },
  resonance_2: {
    L: -14.5,
    vars: 1,
    rev: 0.5,
    duck: 1.6,
    make: R =>
      two(
        R,
        3.2,
        (b, s) => {
          [62, 66, 69, 73, 74, 78, 81, 85, 86, 90, 93].forEach((n, i) =>
            chime(b, R, { at: 0.62 * (i / 11) ** 0.8 + s * 0.008, n, amp: 0.15, t: 0.8 }),
          );
          noise(b, SR, R, { dur: 0.7, f: glide(400, 3000, 0.7), q: 0.8, env: t => (t / 0.7) ** 2, amp: 0.6 });
          thud(b, R, { at: 0.7, f0: 320, f1: 44, bend: 0.06, d: 0.24, amp: 1.3, click: 1, cf: 1000 });
          shards(b, R, { at: 0.7, dur: 1, n: 30, lo: 1300, hi: 4400, amp: 0.24, t: 0.3 });
          swellPad(b, R, { at: 0.5, notes: [50, 57, 62, 66, 73], dur: 2.4, amp: 0.5, a: 0.2 });
          bell(b, R, { at: 0.7, n: 62, amp: 0.4, t: 4 });
        },
        { lp: 7500, r: 0.8 },
      ),
  },
  resonance_3: {
    L: -14.5,
    vars: 1,
    rev: 0.45,
    duck: 1.6,
    make: R =>
      two(
        R,
        3,
        (b, s) => {
          for (let i = 0; i < 6; i++) {
            whoosh(b, R, { at: i * 0.1, dur: 0.16, f0: 700, f1: 2600, f2: 900, amp: 0.6 });
            metal(b, R, { at: i * 0.1 + 0.06, f: 1400 + i * 120, amp: 0.08, t: 0.14 });
          }
          thud(b, R, { at: 0.72, f0: 300, f1: 40, bend: 0.06, d: 0.26, amp: 1.4, click: 1.3, cf: 900 });
          noise(b, SR, R, { at: 0.72, dur: 0.8, f: glide(3000, 350, 0.4), q: 0.5, env: perc(0.001, 0.14), amp: 1.9 });
          [
            [57, 0.72],
            [60, 0.74],
            [69, 0.76],
          ].forEach(([n, t]) => bell(b, R, { at: t, n, amp: 0.4, t: 4, list: TOLL }));
        },
        { lp: 7000, r: 0.8 },
      ),
  },
  // ---- bells and the Warden
  bell_toll: {
    L: -17,
    vars: 1,
    rev: 0.55,
    near: 14,
    far: 140,
    make: R =>
      two(
        R,
        7,
        b => {
          bell(b, R, { n: 50, amp: 0.7, t: 9, list: TOLL });
          noise(b, SR, R, { dur: 0.1, f: 1200, q: 0.7, env: perc(0.002, 0.015), amp: 0.4 });
        },
        { lp: 5500, r: 2 },
      ),
  },
  bell_crack: {
    L: -15.5,
    vars: 1,
    rev: 0.5,
    duck: 1.5,
    make: R =>
      two(
        R,
        3.6,
        b => {
          grains(b, R, { dur: 0.3, n: 26, lo: 900, hi: 3600, amp: 0.7, d: 0.006, q: 1.4 });
          thud(b, R, { f0: 420, f1: 70, d: 0.1, amp: 1, click: 1.4, cf: 1700 });
          partials(
            b,
            SR,
            146.8,
            [
              [1, 0.7, 2.2],
              [1.07, 0.6, 1.8],
              [1.55, 0.5, 1.5],
              [2.09, 0.5, 1.3],
              [2.71, 0.35, 0.9],
              [3.4, 0.25, 0.6],
              [4.6, 0.16, 0.4],
            ],
            { R, amp: 0.8, beat: 7 },
          );
          shards(b, R, { at: 0.05, dur: 0.9, n: 20, lo: 1200, hi: 3800, amp: 0.09, t: 0.2 });
        },
        { lp: 6500, r: 1 },
      ),
  },
  great_bell: {
    L: -13.5,
    vars: 1,
    max: 2,
    rev: 0.6,
    near: 60,
    far: 600,
    duck: 5,
    make: R =>
      two(
        R,
        13,
        (b, s) => {
          const f = 73.42;
          partials(
            b,
            SR,
            f,
            TOLL.map(([r, a, t]) => [r, r < 1 ? a * 0.5 : r < 1.9 ? a * 0.8 : a * 1.7, Math.min(13, t * 1.35)]),
            { R, amp: 0.8, beat: 0.35, a: 0.006 },
          );
          partials(
            b,
            SR,
            f * 2,
            [
              [1, 0.3, 10],
              [2, 0.22, 7],
              [3, 0.12, 4.5],
              [1.5, 0.1, 6],
            ],
            { R, amp: 0.8, beat: 0.5, a: 0.01 },
          );
          osc(b, SR, { dur: 1.2, f: t => 36.7 + 46 * Math.exp(-t / 0.03), env: perc(0.003, 0.3), amp: 0.7 });
          noise(b, SR, R, { dur: 0.3, f: 900, q: 0.6, env: perc(0.002, 0.045), amp: 1.8 });
          swellPad(b, R, { at: 0.4, notes: [50, 57, 62, 66, 69, 76], dur: 9, amp: 0.16, a: 2.4, lp: 1700 });
          [81, 78, 85, 86].forEach((n, i) => bell(b, R, { at: 1.6 + i * 0.5 + s * 0.02, n, amp: 0.045, t: 4 }));
        },
        { lp: 6500, r: 4, hp: 28 },
      ),
  },
  dragon_roar: {
    L: -15,
    vars: 2,
    rev: 0.5,
    near: 14,
    far: 120,
    make: R =>
      two(
        R,
        2.2,
        b => {
          growl(b, R, { dur: 1.8, f0: 118, f1: 58, amp: 1 });
          growl(b, R, { at: 0.04, dur: 1.6, f0: 176, f1: 74, amp: 0.5 });
          rumble(b, R, { dur: 1.8, f: 95, amp: 0.4 });
          whoosh(b, R, { at: 0.1, dur: 1.2, f0: 700, f1: 1500, f2: 400, q: 0.6, amp: 0.35 });
        },
        { lp: 4600, r: 0.5 },
      ),
  },
  dragon_wing: {
    L: -25,
    vars: 3,
    rev: 0.15,
    near: 10,
    far: 70,
    make: R => mk(0.6, b => whoosh(b, R, { dur: 0.5, f0: 120, f1: 420, f2: 110, q: 0.7, amp: 1, mid: 0.45 })),
  },
  dragon_fire: {
    L: -21,
    vars: 2,
    rev: 0.2,
    near: 12,
    far: 80,
    make: R =>
      mk(1.1, b => {
        fire(b, R, { dur: 0.9, f: 900, amp: 0.9 });
        whoosh(b, R, { dur: 0.7, f0: 300, f1: 1500, f2: 500, q: 0.7, amp: 0.5 });
      }),
  },
  dragon_burst: {
    L: -22,
    vars: 2,
    rev: 0.35,
    near: 12,
    far: 80,
    make: R =>
      mk(1.2, b => {
        rumble(b, R, { dur: 0.8, f: 90, amp: 0.8 });
        fire(b, R, { at: 0.03, dur: 0.8, f: 700, amp: 0.8 });
      }),
  },
  toast_cheep: {
    L: -22,
    vars: 3,
    rev: 0.15,
    make: R =>
      mk(0.45, b => {
        const up = 1 + R.n() * 0.06;
        osc(b, SR, { dur: 0.16, f: t => (620 + 2600 * t) * up, env: perc(0.01, 0.07), amp: 0.5 });
        osc(b, SR, {
          at: 0.15,
          dur: 0.24,
          f: t => (900 + 900 * Math.sin(t * 13)) * up,
          env: perc(0.01, 0.1),
          amp: 0.6,
        });
      }),
  },
  warden_roar: {
    L: -14.5,
    vars: 2,
    rev: 0.5,
    duck: 1.5,
    near: 14,
    far: 120,
    make: R =>
      two(
        R,
        2.6,
        b => {
          growl(b, R, { dur: 2.2, f0: 82, f1: 46, amp: 1 });
          growl(b, R, { at: 0.03, dur: 2, f0: 61, f1: 38, amp: 0.6 });
          rumble(b, R, { dur: 2.2, f: 85, amp: 0.5 });
          bell(b, R, { at: 0.05, n: 41, amp: 0.22, t: 4, list: TOLL });
        },
        { lp: 3800, r: 0.5 },
      ),
  },
};
/** Loopable ambience beds (stereo, seamless) */
export const BEDS = {
  wind: {
    sr: 22050,
    L: -27,
    make: (R, sr) =>
      bed(R, sr, f => (f < 60 ? 0 : 1 / (1 + (f / 330) ** 2) + 0.06 / (1 + (f / 2200) ** 2)), [
        [1, 0.28],
        [3, 0.2],
        [5, 0.12],
      ]),
  },
  highwind: {
    sr: 22050,
    L: -25,
    make: (R, sr) =>
      bed(
        R,
        sr,
        f =>
          f < 70
            ? 0
            : 1 / (1 + (f / 420) ** 1.8) +
              0.5 * Math.exp(-(((f - 640) / 90) ** 2)) +
              0.22 * Math.exp(-(((f - 1130) / 120) ** 2)),
        [
          [1, 0.38],
          [2, 0.2],
          [7, 0.14],
        ],
      ),
  },
  leaves: {
    sr: 32000,
    L: -33,
    make: (R, sr) =>
      bed(R, sr, f => (f < 900 ? 0 : Math.exp(-(((f - 3600) / 2300) ** 2))), [
        [2, 0.45],
        [5, 0.3],
        [11, 0.15],
      ]),
  },
  murmur: {
    sr: 16000,
    L: -33,
    make: (R, sr) => {
      const a = specNoise(R, sr, 1 << 17, () => 0),
        n = 1 << 17;
      for (let v = 0; v < 9; v++) {
        const ch = ensemble(R, sr, 105 * 2 ** (R() * 1.1), {
            N: n,
            bw: 130,
            bwScale: 0.8,
            top: 2400,
            amp: (f, k) =>
              k ** -0.9 * (Math.exp(-(((f - 480 - v * 30) / 220) ** 2)) + 0.35 * Math.exp(-(((f - 1250) / 300) ** 2))),
          }),
          cyc = Math.round(R.r(22, 34)),
          p = R() * TAU,
          q = R() * TAU;
        for (let i = 0; i < n; i++) {
          const x = (TAU * i) / n,
            e =
              Math.max(0, Math.sin(x * cyc + p + 1.5 * Math.sin(x * 5 + q))) *
              Math.max(0, 0.25 + Math.sin(x * (2 + (v % 3)) + q));
          const g = e * 0.7;
          a[0][i] += ch[0][i] * g * (v % 2 ? 1 : 0.4);
          a[1][i] += ch[1][i] * g * (v % 2 ? 0.4 : 1);
        }
      }
      return a;
    },
  },
  water: {
    sr: 32000,
    L: -28,
    make: (R, sr) =>
      bed(R, sr, f => (f < 150 ? 0 : (1 / (1 + (f / 900) ** 1.3)) * (1 + 0.4 * Math.exp(-(((f - 2600) / 900) ** 2)))), [
        [9, 0.06],
        [13, 0.05],
      ]),
  },
  cavern: {
    sr: 16000,
    L: -26,
    make: (R, sr) => {
      const a = bed(
        R,
        sr,
        f =>
          f < 30
            ? 0
            : Math.exp(-(((f - 95) / 45) ** 2)) +
              0.3 * Math.exp(-(((f - 230) / 60) ** 2)) +
              0.1 * Math.exp(-(((f - 520) / 70) ** 2)),
        [
          [1, 0.3],
          [3, 0.18],
        ],
      );
      return a;
    },
  },
  rain: {
    sr: 32000,
    L: -27,
    make: (R, sr) => {
      const ch = bed(
        R,
        sr,
        f => (f < 250 ? 0 : 1 / (1 + (f / 5200) ** 2) - 0.5 * Math.exp(-(((f - 900) / 500) ** 2))),
        [
          [1, 0.16],
          [3, 0.1],
        ],
      );
      patter(ch, R, sr, { a: 70, f: [1500, 5200], long: 0.008, amp: 2.2 });
      return ch;
    },
  },
  blaze: {
    sr: 22050,
    L: -26,
    make: (R, sr) => {
      const ch = bed(
        R,
        sr,
        f => (f < 30 ? 0 : 1 / (1 + (f / 170) ** 2) + 0.05 * Math.exp(-(((f - 1400) / 900) ** 2))),
        [
          [2, 0.35],
          [5, 0.25],
          [13, 0.15],
        ],
      );
      patter(ch, R, sr, { a: 9, f: [700, 3400], long: 0.014, amp: 5 });
      return ch;
    },
  },
  murk: {
    sr: 16000,
    L: -26,
    make: (R, sr) =>
      bed(
        R,
        sr,
        f =>
          f < 35
            ? 0
            : 1 / (1 + (f / 120) ** 2) +
              0.35 * Math.exp(-(((f - 310) / 35) ** 2)) +
              0.2 * Math.exp(-(((f - 466) / 30) ** 2)),
        [
          [1, 0.35],
          [2, 0.25],
          [5, 0.12],
        ],
      ),
  },
};
const bed = (R, sr, mag, lfo) => {
  const N = 1 << 18,
    ch = specNoise(R, sr, N, mag);
  for (const c of ch) {
    const ph = lfo.map(() => R() * TAU);
    for (let i = 0; i < N; i++) {
      let g = 1;
      for (let j = 0; j < lfo.length; j++) g += lfo[j][1] * Math.sin((TAU * lfo[j][0] * i) / N + ph[j]);
      c[i] *= Math.max(0.05, g);
    }
  }
  return ch;
};
/** Drops or crackles laid over a bed: `a` of them a second, each a short ring that dies in about `long` seconds. They wrap round, so the loop has no seam. */
const patter = (ch, R, sr, { a, f, long, amp }) => {
  const N = ch[0].length;
  let rms = 0;
  for (const v of ch[0]) rms += v * v;
  rms = Math.sqrt(rms / N);
  for (let k = 0; k < (a * N) / sr; k++) {
    const at = Math.floor(R() * N),
      w = (TAU * R.r(...f)) / sr,
      loud = amp * rms * R() ** 2,
      side = R(),
      n = Math.floor(long * sr * 5);
    for (let i = 0; i < n; i++) {
      const v = loud * Math.sin(w * i) * Math.exp(-i / (long * sr));
      ch[0][(at + i) % N] += v * (1 - side);
      if (ch[1]) ch[1][(at + i) % N] += v * side;
    }
  }
};
/** Small one-shots the ambience layer scatters around the listener */
export const SPOTS = {
  bird_a: {
    L: -31,
    vars: 4,
    make: R =>
      mk(0.9, b => {
        const f = R.r(2500, 3400),
          n = 2 + Math.floor(R() * 3);
        for (let i = 0; i < n; i++)
          osc(b, SR, {
            at: i * R.r(0.12, 0.17),
            dur: 0.11,
            f: t => f * (1 + 0.16 * Math.sin(t * 46) - 0.5 * t),
            env: hump(0.015, 0.02, 0.06),
            amp: 0.5,
          });
      }),
  },
  bird_b: {
    L: -32,
    vars: 4,
    make: R =>
      mk(1.2, b => {
        const f = R.r(1900, 2600);
        let t0 = 0;
        for (let i = 0; i < 6; i++) {
          const u = R() < 0.5 ? 1.12 : 0.88;
          osc(b, SR, {
            at: t0,
            dur: 0.08,
            f: t => f * u ** (t / 0.08) * (1 + i * 0.03),
            env: hump(0.012, 0.01, 0.05),
            amp: 0.45,
          });
          t0 += R.r(0.07, 0.19);
        }
      }),
  },
  bird_c: {
    L: -33,
    vars: 3,
    make: R =>
      mk(1.4, b => {
        const f = R.r(1500, 1900);
        osc(b, SR, {
          dur: 0.5,
          f: t => f * (1 + 0.012 * Math.sin(TAU * 26 * t)),
          env: hump(0.06, 0.2, 0.22),
          amp: 0.4,
        });
        osc(b, SR, {
          at: 0.55,
          dur: 0.6,
          f: t => f * 0.84 * (1 + 0.012 * Math.sin(TAU * 26 * t)),
          env: hump(0.06, 0.25, 0.28),
          amp: 0.4,
        });
      }),
  },
  hammer: {
    L: -36,
    vars: 3,
    make: R =>
      mk(
        1,
        b => {
          for (const t of [0, 0.42]) {
            metal(b, R, { at: t, f: 1240 * R.r(0.98, 1.02), amp: 0.3, t: 0.35 });
            thud(b, R, { at: t, f0: 300, f1: 200, d: 0.02, amp: 0.4, click: 1, cf: 1500 });
          }
        },
        { lp: 4000 },
      ),
  },
  hen: {
    L: -36,
    vars: 3,
    make: R =>
      mk(
        0.8,
        b => {
          let t0 = 0;
          for (let i = 0; i < 4; i++) {
            const f = R.r(420, 560) * (i === 3 ? 1.35 : 1);
            osc(b, SR, {
              at: t0,
              dur: i === 3 ? 0.22 : 0.08,
              f: t => f * (1 + 0.5 * t),
              wave: 'saw',
              env: hump(0.01, 0.02, i === 3 ? 0.18 : 0.045),
              amp: 0.4,
            });
            t0 += R.r(0.1, 0.17);
          }
        },
        { lp: 2400 },
      ),
  },
  chimes: {
    L: -33,
    vars: 3,
    make: R =>
      two(
        R,
        3,
        b => {
          const s = [74, 78, 81, 83, 86, 88];
          for (let i = 0; i < 5; i++)
            bell(b, R, { at: R() ** 1.5 * 1.4, n: s[Math.floor(R() * 6)] + 12, amp: R.r(0.1, 0.3), t: 1.6 });
        },
        { r: 0.6 },
      ),
  },
  drip: {
    L: -30,
    vars: 5,
    make: R =>
      mk(0.5, b => {
        const f = R.r(800, 1900);
        osc(b, SR, { dur: 0.3, f: t => f * (1 + 0.5 * Math.min(1, t / 0.045) ** 2), env: perc(0.002, 0.03), amp: 1 });
        osc(b, SR, {
          at: R.r(0.05, 0.1),
          dur: 0.25,
          f: t => f * 1.4 * (1 + 0.4 * Math.min(1, t / 0.04)),
          env: perc(0.002, 0.022),
          amp: 0.4,
        });
      }),
  },
  groan: {
    L: -31,
    vars: 3,
    make: R =>
      mk(
        3.2,
        b => {
          creak(b, R, { dur: 2.2, f0: 60, f1: 90, amp: 0.4 });
          rumble(b, R, { dur: 3, f: 70, amp: 0.5 });
        },
        { lp: 700, r: 0.8 },
      ),
  },
  pebbles: {
    L: -35,
    vars: 3,
    make: R => mk(1, b => grains(b, R, { dur: 0.7, n: 9, lo: 900, hi: 2600, amp: 0.6, d: 0.007, pow: 1.1 })),
  },
  thunder: {
    L: -26,
    vars: 2,
    make: R =>
      two(
        R,
        4.5,
        b => {
          rumble(b, R, { dur: 4.2, f: 95, amp: 1 });
          rumble(b, R, { at: 0.3, dur: 2, f: 150, amp: 0.5 });
        },
        { lp: 900, r: 1.4 },
      ),
  },
};
export const sfxDef = id => SFX[id] ?? SPOTS[id] ?? BEDS[id];
export function renderSfx(id, v = 0) {
  let h = 9;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const D = sfxDef(id),
    sr = D.sr ?? SR,
    o = D.make(prng(h + v * 977), sr),
    ch = Array.isArray(o) ? o : [o];
  levelSoft(ch, sr, D.L);
  return { ch, sr, loop: D.loop || BEDS[id] ? [0, ch[0].length / sr] : null };
}
