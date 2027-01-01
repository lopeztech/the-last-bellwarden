// Leo and the Dragon’s Egg sound synthesis: a small DSP toolkit and every musical instrument, rendered sample by sample at start-up.
// RULE: this file has no imports and only `export const/function` at line starts, so bank.js can run it inside a blob Worker.
// Every instrument is rendered to a few notes (a multisample); the engine then only has to play buffers, which keeps steady CPU cost tiny.

export const TAU = Math.PI * 2;
export const mtof = m => 440 * 2 ** ((m - 69) / 12);
export function prng(seed = 1) {
  let s = seed >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.r = (a, b) => a + f() * (b - a);
  f.n = () => f() * 2 - 1;
  return f;
}
export const secs = (s, sr) => new Float32Array(Math.ceil(s * sr));
const clampF = (f, sr) => Math.min(sr * 0.46, Math.max(12, f));

// ---- filters ---------------------------------------------------------------------------------------------------------
/** In-place state-variable filter. type lp|hp|bp|notch, f is Hz or t => Hz (t in seconds) */
export function svf(b, sr, type, f, q = 0.707, from = 0, to = b.length) {
  let a = 0,
    c = 0,
    g = 0,
    k = 1 / q,
    a1 = 0,
    a2 = 0,
    a3 = 0;
  const dyn = typeof f === 'function';
  const set = hz => {
    g = Math.tan((Math.PI * clampF(hz, sr)) / sr);
    a1 = 1 / (1 + g * (g + k));
    a2 = g * a1;
    a3 = g * a2;
  };
  if (!dyn) set(f);
  for (let i = from; i < to; i++) {
    if (dyn && ((i - from) & 15) === 0) set(f((i - from) / sr));
    const v0 = b[i],
      v3 = v0 - c,
      v1 = a1 * a + a2 * v3,
      v2 = c + a2 * a + a3 * v3;
    a = 2 * v1 - a;
    c = 2 * v2 - c;
    b[i] = type === 'lp' ? v2 : type === 'bp' ? k * v1 : type === 'hp' ? v0 - k * v1 - v2 : v0 - k * v1;
  }
  return b;
}
/** RBJ peaking EQ, in place */
export function peak(b, sr, f, q, db) {
  const A = 10 ** (db / 40),
    w = (TAU * clampF(f, sr)) / sr,
    al = Math.sin(w) / (2 * q),
    c = Math.cos(w),
    a0 = 1 + al / A,
    b0 = (1 + al * A) / a0,
    b1 = (-2 * c) / a0,
    b2 = (1 - al * A) / a0,
    a2 = (1 - al / A) / a0;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < b.length; i++) {
    const x = b[i],
      y = b0 * x + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    b[i] = y;
  }
  return b;
}
export function gain(b, g) {
  for (let i = 0; i < b.length; i++) b[i] *= g;
  return b;
}
export function mix(dst, src, g = 1, at = 0) {
  const n = Math.min(src.length, dst.length - at);
  for (let i = 0; i < n; i++) dst[i + at] += src[i] * g;
  return dst;
}
export function drive(b, amt) {
  const k = 1 / Math.tanh(amt);
  for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * amt) * k;
  return b;
}
export function fades(b, sr, a = 0.001, r = 0.01) {
  const n = Math.min(b.length, Math.ceil(a * sr)),
    m = Math.min(b.length, Math.ceil(r * sr));
  for (let i = 0; i < n; i++) b[i] *= i / n;
  for (let i = 0; i < m; i++) b[b.length - 1 - i] *= i / m;
  return b;
}
/** Perceived level: high-pass + presence shelf, then the loudest 300 ms window. Returns a linear rms. */
export function loudness(chs, sr) {
  let best = 0;
  const W = Math.floor(sr * 0.3),
    H = Math.floor(sr * 0.05),
    n = chs[0].length,
    sq = new Float32Array(n),
    kh = Math.exp((-TAU * 90) / sr),
    ks = 1 - Math.exp((-TAU * 1500) / sr);
  for (const b of chs) {
    let x1 = 0,
      h = 0,
      l = 0;
    for (let i = 0; i < n; i++) {
      h = kh * (h + b[i] - x1);
      x1 = b[i];
      l += ks * (h - l);
      const y = l + (h - l) * 1.58;
      sq[i] += y * y;
    }
  }
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += sq[i];
    if (i >= W) sum -= sq[i - W];
    if (i % H === 0 || i === n - 1) best = Math.max(best, sum);
  }
  return Math.sqrt(best / W / chs.length);
}
/** Scale channels to a target loudness in dB (rms of the loudest 300 ms), never letting peaks pass `cap` */
export function level(chs, sr, db, cap = 0.89) {
  let pk = 0;
  for (const b of chs) for (let i = 0; i < b.length; i++) pk = Math.max(pk, Math.abs(b[i]));
  const g = Math.min(10 ** (db / 20) / Math.max(1e-6, loudness(chs, sr)), cap / Math.max(1e-6, pk));
  for (const b of chs) gain(b, g);
  return chs;
}

/** Like level, but rounds off transients softly instead of turning the whole sound down */
export function levelSoft(chs, sr, db, cap = 0.84, knee = 0.5) {
  const g = 10 ** (db / 20) / Math.max(1e-6, loudness(chs, sr)),
    w = cap - knee;
  for (const b of chs)
    for (let i = 0; i < b.length; i++) {
      const x = b[i] * g,
        a = Math.abs(x);
      b[i] = a <= knee ? x : Math.sign(x) * (knee + w * Math.tanh((a - knee) / w));
    }
  return chs;
}

// ---- FFT and spectral synthesis --------------------------------------------------------------------------------------
const TW = {};
export function fft(re, im, inv = false) {
  const n = re.length,
    tw = (TW[n] ??= (() => {
      const c = new Float32Array(n / 2),
        s = new Float32Array(n / 2);
      for (let i = 0; i < n / 2; i++) {
        c[i] = Math.cos((TAU * i) / n);
        s[i] = Math.sin((TAU * i) / n);
      }
      return { c, s };
    })());
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  const sg = inv ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1,
      st = n / len;
    for (let i = 0; i < n; i += len)
      for (let j = 0, k = 0; j < h; j++, k += st) {
        const wr = tw.c[k],
          wi = sg * tw.s[k],
          a = i + j,
          b = a + h,
          xr = re[b] * wr - im[b] * wi,
          xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
  }
}
/** Seamlessly looping stereo ensemble tone: every harmonic is a narrow band of noise, so it shimmers like many players.
 *  amp(freq, k) gives harmonic strength, bw is the detune spread in cents */
export function ensemble(R, sr, f, { N = 1 << 16, amp, bw = 32, bwScale = 1, top = 11000, harm = 90 }) {
  const re = new Float32Array(N),
    im = new Float32Array(N),
    bin = sr / N;
  for (let k = 1; k <= harm; k++) {
    const fk = f * k;
    if (fk > Math.min(top, sr * 0.45)) break;
    const a = amp(fk, k);
    if (a < 1e-5) continue;
    const sd = Math.max(bin * 0.8, (2 ** (bw / 1200) - 1) * f * k ** bwScale * 0.5),
      lo = Math.max(1, Math.floor((fk - 3.2 * sd) / bin)),
      hi = Math.ceil((fk + 3.2 * sd) / bin),
      nrm = a / Math.sqrt((sd / bin) * 1.77);
    for (let i = lo; i <= hi; i++) {
      const x = (i * bin - fk) / sd,
        g = nrm * Math.exp(-0.5 * x * x);
      let p = R() * TAU;
      re[i] += g * Math.cos(p);
      im[i] += g * Math.sin(p);
      p = R() * TAU;
      re[N - i] += g * Math.cos(p);
      im[N - i] += g * Math.sin(p);
    }
  }
  fft(re, im, true);
  for (let i = 0; i < N; i++) {
    const a = re[i],
      b = im[i];
    re[i] = a * 0.86 + b * 0.3;
    im[i] = b * 0.86 + a * 0.3;
  }
  return [re, im]; // part-shared sides: wide, still solid in mono
}
/** Seamlessly looping stereo noise with an arbitrary spectrum mag(f) */
export function specNoise(R, sr, N, mag) {
  const re = new Float32Array(N),
    im = new Float32Array(N),
    bin = sr / N;
  for (let i = 1; i < N / 2; i++) {
    const g = mag(i * bin);
    if (g < 1e-6) continue;
    let p = R() * TAU;
    re[i] = g * Math.cos(p);
    im[i] = g * Math.sin(p);
    p = R() * TAU;
    re[N - i] = g * Math.cos(p);
    im[N - i] = g * Math.sin(p);
  }
  fft(re, im, true);
  return [re, im];
}
const formant = (f, list) => {
  let s = 0;
  for (const [c, w, a] of list) s += a / (1 + ((f - c) / w) ** 2);
  return s;
};

// ---- time-domain generators (all ADD into b) ------------------------------------------------------------------------
/** Decaying partials. list: [ratio, amp, t60, detuneHz?]; each may beat against a twin for life */
export function partials(
  b,
  sr,
  f,
  list,
  { at = 0, amp = 1, R = null, beat = 0, a = 0.0008 } = /** @type {any} */ ({}),
) {
  const s0 = Math.floor(at * sr),
    na = Math.max(1, a * sr);
  for (const [r, am, t60, det = 0] of list) {
    const hz = f * r + det;
    if (hz > sr * 0.46) continue;
    const twins = beat ? [-0.5, 0.5] : [0];
    for (const tw of twins) {
      const w = (TAU * (hz + tw * beat * (1 + r * 0.15))) / sr,
        d = 10 ** (-3 / (t60 * sr)),
        cr = Math.cos(w) * d,
        ci = Math.sin(w) * d;
      let p = R ? R() * TAU : 0,
        x = Math.cos(p),
        y = Math.sin(p);
      const n = Math.min(b.length, s0 + Math.floor(t60 * 1.15 * sr)),
        g = (amp * am) / twins.length;
      for (let i = s0, j = 0; i < n; i++, j++) {
        b[i] += y * g * (j < na ? j / na : 1);
        const nx = x * cr - y * ci;
        y = x * ci + y * cr;
        x = nx;
      }
    }
  }
  return b;
}
/** A single oscillator with pitch and level curves. f: Hz | t=>Hz ; env: t=>gain ; wave sine|tri|saw|sq (band-limited edges) */
export function osc(b, sr, { at = 0, dur, f, env, wave = 'sine', amp = 1, ph = 0 }) {
  const s0 = Math.floor(at * sr),
    n = Math.min(b.length - s0, Math.floor(dur * sr));
  let p = ph,
    fr = 0,
    e = 0,
    e2 = 0;
  const dyn = typeof f === 'function';
  const blep = (t, d) =>
    t < d ? ((t /= d), t + t - t * t - 1) : t > 1 - d ? ((t = (t - 1) / d), t * t + t + t + 1) : 0;
  for (let i = 0; i < n; i++) {
    if ((i & 15) === 0) {
      const t = i / sr;
      fr = (dyn ? f(t) : f) / sr;
      e = env ? env(t) : 1;
      e2 = env ? (env(t + 16 / sr) - e) / 16 : 0;
    }
    const g = (e + e2 * (i & 15)) * amp;
    let v;
    if (wave === 'sine') v = Math.sin(TAU * p);
    else if (wave === 'saw') v = 2 * p - 1 - blep(p, fr);
    else if (wave === 'sq') {
      v = p < 0.5 ? 1 : -1;
      v += blep(p, fr) - blep((p + 0.5) % 1, fr);
    } else v = 4 * Math.abs(p - 0.5) - 1;
    b[i + s0] += v * g;
    p += fr;
    if (p >= 1) p -= Math.floor(p);
  }
  return b;
}
/** Filtered noise burst. f: Hz | t=>Hz */
export function noise(
  b,
  sr,
  R,
  /** @type {{at?: number, dur: number, f?: number | ((t: number) => number), q?: number, type?: string, env?: (t: number) => number, amp?: number}} */ {
    at = 0,
    dur,
    f = 1000,
    q = 0.8,
    type = 'bp',
    env,
    amp = 1,
  },
) {
  const n = Math.floor(dur * sr),
    t = new Float32Array(n);
  for (let i = 0; i < n; i++) t[i] = R.n();
  svf(t, sr, type, f, q);
  const s0 = Math.floor(at * sr);
  for (let i = 0; i < n && i + s0 < b.length; i++) b[i + s0] += t[i] * amp * (env ? env(i / sr) : 1);
  return b;
}
export const perc =
  (a, d, p = 1) =>
  t =>
    t < a ? t / a : Math.exp(-(t - a) / d) * p; // fast attack, exponential fall
export const hump = (a, h, r) => t =>
  t < a
    ? 0.5 - 0.5 * Math.cos((Math.PI * t) / a)
    : t < a + h
      ? 1
      : t < a + h + r
        ? 0.5 + 0.5 * Math.cos((Math.PI * (t - a - h)) / r)
        : 0; // smooth rise, hold, smooth fall
export const glide = (a, b, d) => t => a * (b / a) ** Math.min(1, t / d);
/** Plucked string (Karplus-Strong). t60 seconds, bright 0..1, pos pluck point 0..1 */
export function pluck(R, sr, f, dur, { t60 = 3, bright = 0.5, pos = 0.18, soft = 3000 } = /** @type {any} */ ({})) {
  const n = Math.floor(dur * sr),
    b = new Float32Array(n),
    s = 0.5 - 0.46 * bright,
    P = sr / f - s,
    L = Math.max(2, Math.floor(P - 0.3)),
    fr = P - L,
    ap = (1 - fr) / (1 + fr),
    g = 10 ** (-3 / (f * t60)),
    d = new Float32Array(L),
    ex = new Float32Array(L);
  for (let i = 0; i < L; i++) ex[i] = R.n();
  svf(ex, sr, 'lp', soft, 0.6);
  const c = Math.max(1, Math.floor(L * pos));
  let m = 0;
  for (let i = 0; i < L; i++) {
    d[i] = ex[i] - ex[(i - c + L) % L];
    m += d[i];
  }
  m /= L;
  let pk = 1e-6;
  for (let i = 0; i < L; i++) {
    d[i] -= m;
    pk = Math.max(pk, Math.abs(d[i]));
  }
  for (let i = 0; i < L; i++) d[i] /= pk;
  let z = 0,
    ax = 0,
    ay = 0,
    j = 0;
  for (let i = 0; i < n; i++) {
    const x = d[j];
    b[i] = x;
    const lp = g * ((1 - s) * x + s * z);
    z = x;
    const y = ap * (lp - ay) + ax;
    ax = lp;
    ay = y;
    d[j] = y;
    if (++j === L) j = 0;
  }
  return b;
}
/** Sustaining solo instrument with a perfectly periodic loop: harmonics + delayed vibrato + breath. Returns {ch, loop:[s,e]} */
export function blown(
  R,
  sr,
  f,
  {
    harm,
    L = 2,
    head = 1.3,
    vib = 5.2,
    cents = 9,
    trem = 0.1,
    delay = 0.45,
    voices = [0],
    bright = (/** @type {number} */ _) => 1,
    amp = t => Math.min(1, t / 0.05),
    breath = 0,
    breathF = 2,
    breathQ = 1.2,
    chiff = 0,
    scoop = 0,
  },
) {
  const n = Math.floor((head + L) * sr),
    ch = [new Float32Array(n), new Float32Array(n)],
    K = Math.min(harm.length, Math.floor(Math.min(12000, sr * 0.44) / f)),
    rv = Math.round(vib * L) / L;
  voices.forEach((ct, vi) => {
    const f0 = Math.round(f * 2 ** (ct / 1200) * L) / L,
      dep = (f0 * (2 ** (cents / 1200) - 1)) / rv,
      vp = vi * 2.1 + 0.4,
      pan = voices.length > 1 ? vi / (voices.length - 1) : 0.5,
      gl = Math.cos(pan * 1.1 + 0.235),
      gr = Math.sin(pan * 1.1 + 0.235),
      lag = voices.length > 1 ? vi * 0.011 : 0;
    let br = 1,
      am = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr,
        tt = Math.max(0, t - lag);
      if ((i & 31) === 0) {
        br = bright(tt);
        am = amp(tt);
      }
      const vd = t < delay ? 0 : Math.min(1, (t - delay) / 0.5),
        vph = TAU * rv * t + vp,
        sc = scoop ? -scoop * f0 * 0.1 * Math.exp(-t / 0.035) : 0,
        ph = TAU * f0 * t - dep * vd * Math.cos(vph) + sc,
        c = Math.cos(ph),
        s = Math.sin(ph);
      let x = c,
        y = s,
        a = 1,
        o = 0;
      for (let k = 0; k < K; k++) {
        o += y * harm[k] * a;
        a *= br;
        const nx = x * c - y * s;
        y = x * s + y * c;
        x = nx;
      }
      o *= am * (1 + trem * vd * Math.sin(vph + 0.6));
      ch[0][i] += o * gl;
      ch[1][i] += o * gr;
    }
  });
  if (breath || chiff) {
    const nz = new Float32Array(n);
    for (let i = 0; i < n; i++) nz[i] = R.n();
    svf(nz, sr, 'bp', Math.min(9000, f * breathF), breathQ);
    const xf = Math.floor(0.25 * sr),
      lp = Math.floor(L * sr);
    for (let i = 0; i < xf; i++) {
      const j = n - xf + i,
        w = i / xf;
      nz[j] = nz[j] * Math.cos((w * Math.PI) / 2) + nz[j - lp] * Math.sin((w * Math.PI) / 2);
    }
    for (let i = 0; i < n; i++) {
      const t = i / sr,
        g = breath * amp(t) + chiff * Math.exp(-t / 0.03) * Math.min(1, t / 0.004);
      ch[0][i] += nz[i] * g;
      ch[1][i] += nz[i] * g;
    }
  }
  return { ch, loop: [head, head + L] };
}

// ---- instruments ----------------------------------------------------------------------------------------------------
const range = (a, b, st) => {
  const o = [];
  for (let m = a; m <= b; m += st) o.push(m);
  return o;
};
const body = (b, sr, list) => {
  for (const [f, q, db] of list) peak(b, sr, f, q, db);
  return b;
};
const saws = (b, sr, R, f, n, cents, env) => {
  for (let i = 0; i < n; i++)
    osc(b, sr, {
      at: R() * 0.008,
      dur: b.length / sr,
      f: f * 2 ** ((R.n() * cents) / 1200),
      wave: 'saw',
      env,
      amp: 1 / Math.sqrt(n),
      ph: R(),
    });
  return b;
};
export const BELL = [
  [0.5, 0.22, 7],
  [1, 1, 6],
  [1.189, 0.1, 2.2],
  [1.498, 0.13, 2.6],
  [2.0, 0.5, 3.8],
  [2.51, 0.11, 1.6],
  [2.67, 0.09, 1.4],
  [3.011, 0.2, 2],
  [4.09, 0.13, 1.2],
  [5.43, 0.08, 0.8],
  [6.8, 0.05, 0.5],
  [8.2, 0.035, 0.35],
];
export const TOLL = [
  [0.5, 0.75, 13],
  [1, 1, 9],
  [1.197, 0.62, 7.5],
  [1.502, 0.32, 5],
  [2.0, 0.8, 6],
  [2.52, 0.26, 3],
  [2.66, 0.24, 2.8],
  [3.02, 0.3, 2.6],
  [3.6, 0.1, 1.6],
  [4.11, 0.22, 1.7],
  [5.44, 0.13, 1.1],
  [6.8, 0.08, 0.7],
  [8.3, 0.05, 0.45],
  [9.9, 0.03, 0.3],
];
const stringSpec = (f, k) =>
  (k ** -1.05 *
    (0.55 +
      formant(f, [
        [290, 90, 0.7],
        [520, 160, 0.8],
        [1050, 380, 0.7],
        [2500, 900, 0.6],
      ]))) /
  (1 + (f / 4800) ** 3);

/** Every instrument: notes to sample, sample rate, render(midi, sr, R) -> {ch, loop?}, and how the engine plays it.
 *  a/r attack and release seconds, tone: velocity-to-brightness low-pass as a multiple of the note, floor in Hz */
export const INSTRUMENTS = {
  // ---- sustained
  strings: {
    notes: range(31, 88, 3),
    sr: 24000,
    a: 0.16,
    r: 0.5,
    tone: 9,
    floor: 1500,
    db: -20,
    render: (m, sr, R) => ({
      ch: ensemble(R, sr, mtof(m), { amp: stringSpec, bw: m < 50 ? 26 : 20, bwScale: 0.92 }),
      loop: 'all',
    }),
  },
  choir: {
    notes: range(40, 80, 4),
    sr: 24000,
    a: 0.28,
    r: 0.7,
    tone: 0,
    db: -20,
    render: (m, sr, R) => {
      const lo = m < 57,
        F = lo
          ? [
              [620, 110, 1],
              [1040, 130, 0.55],
              [2600, 260, 0.16],
              [3300, 300, 0.1],
            ]
          : [
              [760, 130, 1],
              [1180, 150, 0.6],
              [2850, 260, 0.17],
              [3700, 350, 0.08],
            ];
      return {
        ch: ensemble(R, sr, mtof(m), {
          amp: (f, k) => k ** -0.75 * (0.06 + formant(f, F)) * (k === 1 ? 1.2 : 1),
          bw: 30,
          bwScale: 0.95,
          top: 8000,
          N: 1 << 16,
        }),
        loop: 'all',
      };
    },
  },
  oo: {
    notes: range(43, 79, 4),
    sr: 24000,
    a: 0.4,
    r: 0.9,
    tone: 0,
    db: -20,
    render: (m, sr, R) => ({
      ch: ensemble(R, sr, mtof(m), {
        amp: (f, k) =>
          k ** -1.2 *
          (0.04 +
            formant(f, [
              [380, 110, 1],
              [820, 130, 0.28],
              [2700, 250, 0.03],
            ])) *
          (k === 1 ? 1.4 : 1),
        bw: 24,
        top: 5000,
      }),
      loop: 'all',
    }),
  },
  flute: {
    notes: range(60, 96, 3),
    sr: 32000,
    a: 0.012,
    r: 0.16,
    tone: 0,
    db: -20,
    render: (m, sr, R) =>
      blown(R, sr, mtof(m), {
        harm: m < 74 ? [1, 0.55, 0.3, 0.12, 0.06, 0.03, 0.015] : [1, 0.32, 0.12, 0.05, 0.02],
        cents: 11,
        trem: 0.13,
        vib: 5,
        delay: 0.3,
        breath: 0.22,
        breathF: 1.5,
        breathQ: 0.8,
        chiff: 0.5,
        amp: t => (1 - Math.exp(-t / 0.035)) * (0.86 + 0.14 * Math.min(1, t / 0.6)),
        bright: t => 0.72 + 0.28 * Math.min(1, t / 0.25),
        scoop: 0.12,
      }),
  },
  whistle: {
    notes: range(67, 100, 3),
    sr: 32000,
    a: 0.006,
    r: 0.1,
    tone: 0,
    db: -20,
    render: (m, sr, R) =>
      blown(R, sr, mtof(m), {
        harm: [1, 0.22, 0.16, 0.04, 0.03, 0.01],
        cents: 14,
        trem: 0.07,
        vib: 5.6,
        delay: 0.22,
        breath: 0.1,
        breathF: 2,
        chiff: 0.4,
        amp: t => 1 - Math.exp(-t / 0.016),
        scoop: 0.35,
      }),
  },
  reed: {
    notes: range(48, 86, 3),
    sr: 32000,
    a: 0.015,
    r: 0.14,
    tone: 0,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        harm = Array.from({ length: 18 }, (_, i) => {
          const k = i + 1,
            h = f * k;
          return (
            (((k % 2 ? 1 : 0.34) / k ** 0.9) *
              (0.35 +
                formant(h, [
                  [950, 420, 1],
                  [2600, 700, 0.3],
                ]))) /
            (1 + (h / 4200) ** 3)
          );
        });
      return blown(R, sr, f, {
        harm,
        cents: 8,
        trem: 0.08,
        vib: 4.8,
        delay: 0.4,
        breath: 0.035,
        breathF: 3,
        amp: t => 1 - Math.exp(-t / 0.03),
        bright: t => 0.82 + 0.18 * Math.min(1, t / 0.2),
      });
    },
  },
  horn: {
    notes: range(38, 77, 3),
    sr: 32000,
    a: 0.02,
    r: 0.28,
    tone: 5,
    floor: 700,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        harm = Array.from({ length: 16 }, (_, i) => {
          const k = i + 1,
            h = f * k;
          return (
            (k ** -0.55 *
              (0.5 +
                formant(h, [
                  [340, 170, 0.9],
                  [750, 300, 0.5],
                ]))) /
            (1 + (h / 1500) ** 2.2)
          );
        });
      return blown(R, sr, f, {
        harm,
        voices: [-5, 0, 6],
        cents: 5,
        trem: 0.04,
        vib: 4.5,
        delay: 0.7,
        breath: 0.02,
        amp: t => 1 - Math.exp(-t / 0.055),
        bright: t => 0.55 + 0.42 * (1 - Math.exp(-t / 0.13)),
        scoop: 0.06,
      });
    },
  },
  brass: {
    notes: range(38, 80, 3),
    sr: 32000,
    a: 0.006,
    r: 0.14,
    tone: 8,
    floor: 1400,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        harm = Array.from({ length: 26 }, (_, i) => {
          const k = i + 1,
            h = f * k;
          return (
            (k ** -0.35 *
              (0.4 +
                formant(h, [
                  [600, 350, 0.7],
                  [1400, 700, 0.8],
                ]))) /
            (1 + (h / 3300) ** 2.6)
          );
        });
      return blown(R, sr, f, {
        harm,
        voices: [-7, 1, 8],
        cents: 6,
        trem: 0.04,
        vib: 5,
        delay: 0.5,
        breath: 0.015,
        amp: t => (1 - Math.exp(-t / 0.018)) * (0.8 + 0.35 * Math.exp(-t / 0.12)),
        bright: t => 0.72 + 0.24 * (1 - Math.exp(-t / 0.045)) * (1 - 0.2 * Math.min(1, t / 0.5)),
        scoop: 0.15,
      });
    },
  },
  drone: {
    notes: [36, 43],
    sr: 16000,
    a: 2,
    r: 3,
    tone: 0,
    db: -20,
    render: (m, sr, R) => ({
      ch: ensemble(R, sr, mtof(m), { amp: (f, k) => k ** -1.5 / (1 + (f / 420) ** 2), bw: 14, top: 2000 }),
      loop: 'all',
    }),
  },
  // ---- struck and plucked
  bell: {
    notes: range(60, 93, 3),
    sr: 44100,
    a: 0.001,
    r: 1.1,
    tone: 0,
    db: -21,
    render: (m, sr, R) => {
      const b = secs(4.6, sr),
        f = mtof(m),
        sc = m > 84 ? 0.7 : 1;
      partials(
        b,
        sr,
        f,
        BELL.map(([r, a, t]) => [r, a, t * sc * 0.8]),
        { R, beat: 0.55, a: 0.002 },
      );
      noise(b, sr, R, { dur: 0.03, f: 5200, q: 1, env: perc(0.001, 0.006), amp: 0.25 });
      return { ch: [fades(b, sr, 0.0005, 1)] };
    },
  },
  toll: {
    notes: [38, 43, 48, 53],
    sr: 32000,
    a: 0.001,
    r: 2.5,
    tone: 0,
    db: -19,
    render: (m, sr, R) => {
      const f = mtof(m),
        mk = () => {
          const b = secs(7.5, sr);
          partials(
            b,
            sr,
            f,
            TOLL.map(([r, a, t]) => [r, a, t * 0.8]),
            { R, beat: 0.5, a: 0.004 },
          );
          noise(b, sr, R, { dur: 0.12, f: 1400, q: 0.7, env: perc(0.002, 0.02), amp: 0.5 });
          return fades(svf(b, sr, 'lp', 4200, 0.6), sr, 0.0005, 2.5);
        };
      return { ch: [mk(), mk()] };
    },
  },
  celesta: {
    notes: range(67, 100, 3),
    sr: 44100,
    a: 0.001,
    r: 0.5,
    tone: 0,
    db: -21,
    render: (m, sr, R) => {
      const b = secs(2.4, sr),
        f = mtof(m);
      partials(
        b,
        sr,
        f,
        [
          [1, 1, 2.2],
          [2.003, 0.16, 1.4],
          [3.01, 0.05, 0.8],
          [4.02, 0.2, 0.7],
          [6.7, 0.05, 0.2],
          [9.8, 0.04, 0.1],
        ],
        { R, beat: 0.3 },
      );
      noise(b, sr, R, { dur: 0.02, f: 3000, env: perc(0.0005, 0.003), amp: 0.2 });
      return { ch: [fades(b, sr, 0.0005, 0.5)] };
    },
  },
  harp: {
    notes: range(36, 92, 4),
    sr: 44100,
    a: 0.001,
    r: 0.7,
    tone: 14,
    floor: 1800,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        b = pluck(R, sr, f, 3.2, {
          t60: m < 55 ? 4.5 : m < 75 ? 3 : 1.8,
          bright: 0.74,
          pos: 0.31,
          soft: Math.min(7000, 900 + f * 5),
        });
      body(b, sr, [
        [210, 1.2, 3],
        [420, 1.5, 2],
        [3000, 0.7, -4],
      ]);
      svf(b, sr, 'hp', f * 0.5, 0.6);
      return { ch: [fades(b, sr, 0.0008, 0.9)] };
    },
  },
  lute: {
    notes: range(43, 84, 4),
    sr: 44100,
    a: 0.001,
    r: 0.3,
    tone: 16,
    floor: 2200,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        b = pluck(R, sr, f, 2.2, {
          t60: m < 55 ? 2.6 : 1.7,
          bright: 0.8,
          pos: 0.13,
          soft: Math.min(8000, 1800 + f * 6),
        }),
        c = pluck(R, sr, f * 1.0018, 2.2, { t60: 1.8, bright: 0.75, pos: 0.15, soft: 5000 });
      mix(b, c, 0.6, 60);
      noise(b, sr, R, { dur: 0.02, f: 2400, env: perc(0.0005, 0.003), amp: 0.12 });
      body(b, sr, [
        [118, 1.5, 3],
        [235, 1.6, 4],
        [480, 1.4, 2],
      ]);
      svf(b, sr, 'hp', 75, 0.7);
      return { ch: [fades(b, sr, 0.0008, 0.5)] };
    },
  },
  pizz: {
    notes: range(36, 84, 4),
    sr: 44100,
    a: 0.001,
    r: 0.2,
    tone: 12,
    floor: 1500,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        b = secs(1.1, sr);
      for (let i = 0; i < 4; i++)
        mix(
          b,
          pluck(R, sr, f * 2 ** ((R.n() * 7) / 1200), 1.05, {
            t60: m < 55 ? 0.95 : 0.6,
            bright: 0.45,
            pos: 0.22 + R() * 0.08,
            soft: 1500 + f * 3,
          }),
          0.5,
          Math.floor(R() * 0.012 * sr),
        );
      body(b, sr, [
        [280, 1.4, 4],
        [560, 1.2, 3],
        [2600, 1, -3],
      ]);
      return { ch: [fades(b, sr, 0.0008, 0.35)] };
    },
  },
  piano: {
    notes: range(33, 88, 5),
    sr: 44100,
    a: 0.001,
    r: 0.35,
    tone: 12,
    floor: 1100,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        b = secs(4, sr),
        B = 0.00018 * 2 ** ((m - 60) / 14),
        list = [],
        T = 5.5 * 2 ** ((60 - m) / 22);
      for (let k = 1; k <= 22; k++) {
        const r = k * Math.sqrt(1 + B * k * k),
          h = f * r;
        if (h > 7000) break;
        const a = (Math.abs(Math.sin((Math.PI * k) / 8.3)) / k ** 1.15) * Math.exp(-h / 1500);
        list.push([r, a, T / (1 + 0.32 * k), 0], [r, a * 0.5, (T * 2.1) / (1 + 0.3 * k), 0.35 + k * 0.06]);
      }
      partials(b, sr, f, list, { R, a: 0.004 });
      noise(b, sr, R, { dur: 0.09, f: 220, q: 1.2, env: perc(0.003, 0.018), amp: 0.7 });
      noise(b, sr, R, { dur: 0.03, f: 1300, q: 0.8, env: perc(0.002, 0.006), amp: 0.08 });
      return { ch: [fades(b, sr, 0.001, 1.2)] };
    },
  },
  marimba: {
    notes: range(48, 88, 4),
    sr: 44100,
    a: 0.001,
    r: 0.2,
    tone: 0,
    db: -20,
    render: (m, sr, R) => {
      const b = secs(1.2, sr),
        f = mtof(m),
        T = 1.3 * 2 ** ((60 - m) / 18);
      partials(
        b,
        sr,
        f,
        [
          [1, 1, T],
          [3.93, 0.22, T * 0.28],
          [9.2, 0.06, 0.09],
          [2, 0.04, T * 0.5],
        ],
        { a: 0.0015 },
      );
      noise(b, sr, R, { dur: 0.03, f: 900 + f, q: 0.9, env: perc(0.0008, 0.005), amp: 0.35 });
      return { ch: [fades(b, sr, 0.0005, 0.3)] };
    },
  },
  stab: {
    notes: range(36, 86, 4),
    sr: 44100,
    a: 0.003,
    r: 0.11,
    tone: 14,
    floor: 2400,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        ch = [0, 1].map(() => {
          const b = secs(0.95, sr);
          saws(
            b,
            sr,
            R,
            f,
            6,
            15,
            t => Math.min(1, t / 0.012) * (0.35 + 0.65 * Math.exp(-t / 0.13)) * Math.max(0, 1 - t / 0.95),
          );
          svf(b, sr, 'lp', t => 900 + f * 2 + (3800 + f * 2) * Math.exp(-t / 0.1), 0.7);
          noise(b, sr, R, { dur: 0.07, f: 2600, q: 0.6, env: perc(0.004, 0.018), amp: 0.3 });
          body(b, sr, [
            [290, 1.5, 4],
            [560, 1.3, 3],
            [1100, 1, 2],
            [3200, 1, -2],
          ]);
          svf(b, sr, 'hp', f * 0.7, 0.6);
          return fades(b, sr, 0.001, 0.1);
        });
      return { ch };
    },
  },
  bass: {
    notes: range(28, 55, 4),
    sr: 32000,
    a: 0.002,
    r: 0.16,
    tone: 10,
    floor: 700,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        b = pluck(R, sr, f, 2.2, { t60: 2.4, bright: 0.38, pos: 0.24, soft: 900 });
      osc(b, sr, { dur: 2.2, f, env: t => Math.min(1, t / 0.006) * Math.exp(-t / 0.55), amp: 0.4 });
      osc(b, sr, { dur: 1.5, f: f * 2, env: t => Math.min(1, t / 0.006) * Math.exp(-t / 0.3), amp: 0.3 });
      noise(b, sr, R, { dur: 0.04, f: 700, env: perc(0.001, 0.008), amp: 0.25 });
      body(b, sr, [
        [95, 1.2, 2],
        [800, 1, 2],
      ]);
      return { ch: [fades(svf(b, sr, 'lp', 3500, 0.7), sr, 0.001, 0.5)] };
    },
  },
  grit: {
    notes: range(26, 52, 4),
    sr: 44100,
    a: 0.002,
    r: 0.05,
    tone: 18,
    floor: 900,
    db: -20,
    render: (m, sr, R) => {
      const f = mtof(m),
        b = secs(1.3, sr);
      for (const c of [-7, 6])
        osc(b, sr, {
          dur: 1.3,
          f: f * 2 ** (c / 1200),
          wave: 'saw',
          env: t => Math.min(1, t / 0.004) * Math.exp(-t / 0.7),
          amp: 0.42,
          ph: R(),
        });
      svf(b, sr, 'lp', t => 260 + f * 3 + 2300 * Math.exp(-t / 0.075), 1.1);
      drive(b, 1.9);
      osc(b, sr, { dur: 1.3, f, env: t => Math.min(1, t / 0.006) * Math.exp(-t / 0.6), amp: 0.35 });
      return { ch: [fades(svf(b, sr, 'lp', 3600, 0.7), sr, 0.001, 0.2)] };
    },
  },
  timp: {
    notes: range(36, 52, 4),
    sr: 32000,
    a: 0.001,
    r: 0.6,
    tone: 0,
    db: -19,
    render: (m, sr, R) => {
      const b = secs(2.2, sr),
        f = mtof(m);
      partials(
        b,
        sr,
        f,
        [
          [1, 1, 2.2],
          [1.504, 0.55, 1.6],
          [1.98, 0.32, 1.2],
          [2.44, 0.2, 0.8],
          [0.55, 0.2, 0.5],
          [2.9, 0.1, 0.5],
        ],
        { R, a: 0.002 },
      );
      noise(b, sr, R, { dur: 0.1, f: 380, q: 0.7, env: perc(0.001, 0.02), amp: 1.1 });
      return { ch: [fades(b, sr, 0.0005, 0.5)] };
    },
  },
  // ---- unpitched: `vars` round-robin takes; note number just picks the take
  taiko: {
    vars: 3,
    sr: 32000,
    a: 0.001,
    r: 0.5,
    db: -17,
    render: (v, sr, R) => {
      const b = secs(1.5, sr),
        k = 1 + R.n() * 0.03;
      osc(b, sr, {
        dur: 1.5,
        f: t => k * (54 + 62 * Math.exp(-t / 0.035)),
        env: t => Math.min(1, t / 0.002) * Math.exp(-t / 0.32),
        amp: 1,
      });
      partials(
        b,
        sr,
        60 * k,
        [
          [1.59, 0.4, 0.7],
          [2.14, 0.3, 0.5],
          [2.65, 0.2, 0.35],
          [3.5, 0.14, 0.22],
        ],
        { R },
      );
      noise(b, sr, R, { dur: 0.09, f: 520, q: 0.6, env: perc(0.001, 0.016), amp: 1 });
      noise(b, sr, R, { dur: 0.02, f: 2300, q: 0.6, env: perc(0.0005, 0.004), amp: 0.35 });
      return { ch: [fades(drive(b, 1.25), sr, 0.0004, 0.3)] };
    },
  },
  tom: {
    vars: 3,
    sr: 32000,
    a: 0.001,
    r: 0.3,
    db: -18,
    render: (v, sr, R) => {
      const b = secs(0.8, sr),
        k = 1 + R.n() * 0.025;
      osc(b, sr, { dur: 0.8, f: t => k * (118 + 70 * Math.exp(-t / 0.025)), env: perc(0.002, 0.15), amp: 1 });
      partials(
        b,
        sr,
        125 * k,
        [
          [1.6, 0.35, 0.32],
          [2.2, 0.2, 0.2],
        ],
        { R },
      );
      noise(b, sr, R, { dur: 0.06, f: 1100, q: 0.6, env: perc(0.0008, 0.01), amp: 0.8 });
      return { ch: [fades(b, sr, 0.0004, 0.15)] };
    },
  },
  frame: {
    vars: 3,
    sr: 32000,
    a: 0.001,
    r: 0.4,
    db: -19,
    render: (v, sr, R) => {
      const b = secs(0.9, sr),
        k = 1 + R.n() * 0.02;
      osc(b, sr, { dur: 0.9, f: t => k * (86 + 26 * Math.exp(-t / 0.03)), env: perc(0.003, 0.2), amp: 1 });
      partials(
        b,
        sr,
        92 * k,
        [
          [1.6, 0.3, 0.4],
          [2.3, 0.2, 0.3],
        ],
        { R },
      );
      noise(b, sr, R, { dur: 0.07, f: 700, q: 0.5, env: perc(0.002, 0.014), amp: 0.5 });
      return { ch: [fades(b, sr, 0.0005, 0.2)] };
    },
  },
  rim: {
    vars: 3,
    sr: 44100,
    a: 0.001,
    r: 0.1,
    db: -22,
    render: (v, sr, R) => {
      const b = secs(0.18, sr);
      partials(
        b,
        sr,
        410 * (1 + R.n() * 0.03),
        [
          [1, 0.7, 0.1],
          [1.7, 0.6, 0.07],
          [2.9, 0.4, 0.04],
          [4.7, 0.3, 0.03],
        ],
        { R },
      );
      noise(b, sr, R, { dur: 0.05, f: 2400, q: 0.8, env: perc(0.0005, 0.007), amp: 0.6 });
      return { ch: [fades(b, sr, 0.0003, 0.04)] };
    },
  },
  snare: {
    vars: 3,
    sr: 44100,
    a: 0.001,
    r: 0.2,
    db: -20,
    render: (v, sr, R) => {
      const b = secs(0.45, sr);
      partials(
        b,
        sr,
        186 * (1 + R.n() * 0.01),
        [
          [1, 0.8, 0.16],
          [1.72, 0.5, 0.12],
          [2.6, 0.2, 0.07],
        ],
        { R },
      );
      noise(b, sr, R, { dur: 0.4, f: 3300, q: 0.45, env: perc(0.0008, 0.055), amp: 0.75 });
      noise(b, sr, R, { dur: 0.4, f: 1500, q: 0.5, env: perc(0.0008, 0.03), amp: 0.5 });
      return { ch: [fades(svf(b, sr, 'lp', 8500, 0.6), sr, 0.0003, 0.08)] };
    },
  },
  shaker: {
    vars: 4,
    sr: 44100,
    a: 0.001,
    r: 0.05,
    db: -25,
    render: (v, sr, R) => {
      const b = secs(0.16, sr);
      noise(b, sr, R, { dur: 0.15, f: 6200 + R.n() * 500, q: 0.9, env: hump(0.028, 0.006, 0.08), amp: 1 });
      return { ch: [fades(b, sr, 0.001, 0.02)] };
    },
  },
  hat: {
    vars: 4,
    sr: 44100,
    a: 0.001,
    r: 0.04,
    db: -25,
    render: (v, sr, R) => {
      const b = secs(0.13, sr);
      noise(b, sr, R, { dur: 0.12, f: 7600, q: 0.6, type: 'bp', env: perc(0.0006, 0.018), amp: 1 });
      partials(
        b,
        sr,
        3150,
        [
          [1, 0.1, 0.05],
          [1.41, 0.1, 0.05],
          [1.83, 0.08, 0.04],
        ],
        { R },
      );
      return { ch: [fades(b, sr, 0.0003, 0.03)] };
    },
  },
  tamb: {
    vars: 3,
    sr: 44100,
    a: 0.001,
    r: 0.1,
    db: -25,
    render: (v, sr, R) => {
      const b = secs(0.4, sr);
      for (let i = 0; i < 9; i++) partials(b, sr, R.r(4200, 8600), [[1, 0.3, R.r(0.09, 0.3)]], { R, at: R() * 0.02 });
      noise(b, sr, R, { dur: 0.15, f: 7000, q: 0.8, env: perc(0.002, 0.03), amp: 0.5 });
      return { ch: [fades(b, sr, 0.0005, 0.08)] };
    },
  },
  triangle: {
    vars: 2,
    sr: 44100,
    a: 0.001,
    r: 0.6,
    db: -28,
    render: (v, sr, R) => {
      const b = secs(1.8, sr);
      partials(
        b,
        sr,
        1320 * (1 + R.n() * 0.004),
        [
          [1, 0.25, 1.6],
          [2.42, 0.6, 1.8],
          [3.9, 0.5, 1.3],
          [5.1, 0.3, 0.9],
        ],
        { R, beat: 1.5 },
      );
      return { ch: [fades(b, sr, 0.0003, 0.5)] };
    },
  },
  crash: {
    vars: 2,
    sr: 44100,
    a: 0.001,
    r: 1,
    db: -22,
    render: (v, sr, R) => {
      const N = 1 << 17,
        ch = specNoise(R, sr, N, f => (f < 250 ? 0 : 1 / (1 + (900 / f) ** 2) / (1 + (f / 8500) ** 3)));
      for (const c of ch) {
        for (let i = 0; i < N; i++) {
          const t = i / sr;
          c[i] *= Math.min(1, t / 0.002) * (0.55 * Math.exp(-t / 0.13) + 0.45 * Math.exp(-t / 0.75));
        }
        svf(c, sr, 'lp', t => 3200 + 9500 * Math.exp(-t / 0.5), 0.6);
        fades(c, sr, 0.0003, 0.4);
      }
      return { ch };
    },
  },
  swell: {
    vars: 1,
    sr: 44100,
    a: 0.001,
    r: 0.4,
    db: -23,
    render: (v, sr, R) => {
      const N = 1 << 17,
        ch = specNoise(R, sr, N, f => (f < 300 ? 0 : 1 / (1 + (1200 / f) ** 2) / (1 + (f / 7500) ** 3))),
        T = 2.2;
      for (const c of ch) {
        for (let i = 0; i < N; i++) {
          const t = i / sr;
          c[i] *= t < T ? (t / T) ** 2.6 : Math.exp(-(t - T) / 0.22);
        }
        svf(c, sr, 'lp', t => 1200 + 7500 * Math.min(1, t / T) ** 2, 0.6);
        fades(c, sr, 0.01, 0.2);
      }
      return { ch };
    },
  },
  drip: {
    vars: 4,
    sr: 44100,
    a: 0.001,
    r: 0.3,
    db: -24,
    render: (v, sr, R) => {
      const b = secs(0.5, sr),
        f = R.r(900, 1900);
      osc(b, sr, { dur: 0.3, f: t => f * (1 + 0.55 * Math.min(1, t / 0.045) ** 2), env: perc(0.002, 0.035), amp: 1 });
      osc(b, sr, {
        at: 0.07,
        dur: 0.25,
        f: t => f * 1.35 * (1 + 0.4 * Math.min(1, t / 0.04)),
        env: perc(0.002, 0.028),
        amp: 0.4,
      });
      return { ch: [fades(b, sr, 0.0005, 0.1)] };
    },
  },
};
/** Render one take. key is a midi note, or a take index for unpitched instruments */
export function renderNote(id, key) {
  const I = INSTRUMENTS[id],
    R = prng(key * 7919 + id.length * 131 + id.charCodeAt(0) * 17 + id.charCodeAt(id.length - 1));
  const o = I.render(key, I.sr, R),
    n = o.ch[0].length,
    loop = o.loop === 'all' ? [0, n / I.sr] : (o.loop ?? null);
  level(o.ch, I.sr, I.db, 0.95);
  return { ch: o.ch, sr: I.sr, loop };
}
/** Stereo reverb impulse: diffuse noise tail with frequency-dependent decay and a few early reflections */
export function renderImpulse({ sr = 44100, dur = 2.6, t60 = 2.2, pre = 0.018, dark = 4200, early = 10, seed = 5 }) {
  const R = prng(seed),
    n = Math.floor(dur * sr),
    p = Math.floor(pre * sr),
    ch = [0, 1].map(() => {
      const b = new Float32Array(n),
        hi = new Float32Array(n);
      for (let i = p; i < n; i++) {
        const t = (i - p) / sr,
          on = Math.min(1, t / 0.03);
        b[i] = R.n() * on * 10 ** ((-3 * t) / t60);
        hi[i] = R.n() * on * 10 ** ((-3 * t) / (t60 * 0.42));
      }
      svf(b, sr, 'lp', dark * 0.5, 0.5);
      svf(hi, sr, 'bp', dark, 0.4);
      mix(b, hi, 0.7);
      for (let i = 0; i < early; i++) {
        const at = p + Math.floor(R() ** 1.4 * 0.07 * sr);
        b[at] += R.n() * 1.1 * (1 - (i / early) * 0.6);
      }
      svf(b, sr, 'hp', 170, 0.6);
      return fades(b, sr, 0, 0.2);
    });
  let e = 0;
  for (const b of ch) for (let i = 0; i < n; i++) e += b[i] * b[i];
  const g = 1 / Math.sqrt(e / 2);
  for (const b of ch) gain(b, g);
  return { ch, sr };
}
