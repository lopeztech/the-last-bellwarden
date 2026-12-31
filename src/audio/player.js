// Plays a compiled score: lookahead scheduling, one mixer strip per part, bounded voices. Works on live and offline contexts alike.
import { INSTRUMENTS, mtof, prng } from './dsp.js';
import { compile, needs, nearest } from './theory.js';
import { SONGS } from './songs.js';

const cache = new Map();
export function song(id) {
  let c = cache.get(id);
  if (!c) {
    c = compile(SONGS[id]);
    c.id = id;
    c.need = needs(c);
    c.live = SONGS[id].live ?? [];
    c.trim = SONGS[id].trim ?? 0;
    c.warnings.forEach(w => console.warn('score', id, w));
    cache.set(id, c);
  }
  return c;
}
export const songKeys = id => [...song(id).need].flatMap(([i, s]) => [...s].map(k => [i, k]));
const db = x => 10 ** (x / 20),
  MAX = (globalThis.navigator?.hardwareConcurrency ?? 8) <= 4 ? 40 : 72;

export class Track {
  /** out: dry bus, wet: reverb bus */
  constructor(ctx, bank, id, out, wet) {
    this.ctx = ctx;
    this.bank = bank;
    this.c = song(id);
    this.id = id;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.dry.connect(out);
    this.wet.connect(wet);
    this.strips = {};
    this.R = prng(99);
    this.voices = [];
    this.lastTake = {};
    this.i = 0;
    this.k = 0;
    this.t0 = 0;
    this.dead = false;
    const t = db(this.c.trim);
    for (const n in this.c.chans) {
      const C = this.c.chans[n],
        g = ctx.createGain(),
        p = ctx.createStereoPanner(),
        s = ctx.createGain();
      g.gain.value = db(C.g ?? 0) * t;
      p.pan.value = C.pan ?? 0;
      s.gain.value = C.rev ?? 0.3;
      g.connect(p);
      p.connect(this.dry);
      p.connect(s);
      s.connect(this.wet);
      this.strips[n] = { in: g, base: g.gain.value, I: INSTRUMENTS[C.i], i: C.i };
    }
  }
  /** Begin at context time `at`, `from` seconds into the score */
  start(at, from = 0, fadeIn = 0) {
    this.t0 = at - from;
    this.i = 0;
    this.k = 0;
    while (this.i < this.c.events.length && this.c.events[this.i].t < from - 0.02) {
      const e = this.c.events[this.i++];
      if (e.t + e.d > from + 0.3 && !this.strips[e.ch].I.vars && this.strips[e.ch].I.a > 0.1)
        this.#note(e, at, from - e.t);
    }
    for (const g of [this.dry.gain, this.wet.gain]) {
      g.setValueAtTime(fadeIn ? 0.0001 : 1, at);
      if (fadeIn) g.linearRampToValueAtTime(1, at + fadeIn);
    }
  }
  get position() {
    const L = this.c.loop[1] - this.c.loop[0];
    let p = this.ctx.currentTime - this.t0;
    while (p >= this.c.loop[1]) p -= L;
    return Math.max(0, p);
  }
  /** Queue every note that starts before `until` (context time) */
  schedule(until) {
    if (this.dead) return;
    const E = this.c.events,
      [ls, le] = this.c.loop,
      L = le - ls,
      now = this.ctx.currentTime;
    for (let guard = 0; guard < 4000; guard++) {
      if (this.i >= E.length) {
        this.k++;
        this.i = E.findIndex(x => x.t >= ls - 1e-6);
        if (this.i < 0) return;
      }
      const e = E[this.i],
        at = this.t0 + e.t + this.k * L;
      if (at >= until) break;
      this.i++;
      const late = now - at;
      if (late > 0.06) {
        if (this.strips[e.ch].I.a > 0.1 && e.d > late + 0.4) this.#note(e, now + 0.01, late);
        continue;
      }
      this.#note(e, Math.max(at, now), at < 0 ? -at : 0);
    }
    if (this.voices.length > 200) this.voices = this.voices.filter(v => v > now);
  }
  #note(e, at, skip = 0) {
    const S = this.strips[e.ch],
      I = S.I,
      ctx = this.ctx;
    let key;
    if (I.vars) {
      key = Math.floor(this.R() * I.vars);
      if (I.vars > 1 && key === this.lastTake[S.i]) key = (key + 1) % I.vars;
      this.lastTake[S.i] = key;
    } else key = nearest(I.notes, e.m);
    const s = this.bank.get('note', S.i, key);
    if (!s) return;
    let n = 0;
    for (const v of this.voices) if (v > at) n++;
    if (n > MAX) return;
    const src = ctx.createBufferSource(),
      g = ctx.createGain(),
      cents = I.vars ? (this.R() - 0.5) * 40 : (this.R() - 0.5) * 5;
    src.buffer = s.b;
    src.playbackRate.value = I.vars ? 2 ** (cents / 1200) : 2 ** ((e.m - key) / 12 + cents / 1200);
    const d = Math.max(0.03, e.d - skip),
      sus = !!s.loop,
      long = sus && d > 1.1,
      v = Math.min(1.3, e.v) ** 1.45,
      a = sus ? Math.min(e.leg ? Math.min(I.a, 0.07) : I.a, d * 0.6) : I.a,
      end = at + d;
    let r = I.r,
      off = skip * src.playbackRate.value;
    if (sus) {
      src.loop = true;
      [src.loopStart, src.loopEnd] = s.loop;
      if (s.loop[0] === 0) off = this.R() * s.loop[1];
      else if (e.leg) off += 0.07;
    } // ensembles start anywhere in their loop; slurred notes skip the tongue
    let head = src;
    if (I.tone && !I.vars) {
      const f = ctx.createBiquadFilter(),
        hz = Math.min(15000, Math.max(I.floor, mtof(e.m) * I.tone) * (0.35 + 0.75 * Math.min(1.2, e.v)));
      f.type = 'lowpass';
      f.Q.value = 0.4;
      for (const q of [f.frequency, f.Q, f.gain, f.detune]) q.automationRate = 'k-rate';
      if (sus && !e.leg) {
        f.frequency.setValueAtTime(hz * 0.55, at);
        f.frequency.linearRampToValueAtTime(hz, at + Math.min(d, a + 0.25));
      } else f.frequency.value = hz;
      src.connect(f);
      head = f;
    }
    g.gain.setValueAtTime(e.leg || a < 0.004 ? (e.leg ? v * 0.25 : v) : 0, at);
    if (a >= 0.004 || e.leg) g.gain.linearRampToValueAtTime(long ? v * 0.86 : v, at + Math.max(0.012, a));
    if (long) {
      g.gain.linearRampToValueAtTime(v * 1.06, at + d * 0.62);
      g.gain.linearRampToValueAtTime(v * 0.88, end);
    }
    let stop;
    if (I.vars) stop = at + s.b.duration / src.playbackRate.value;
    else {
      if (!sus && d < 0.4) r = Math.min(r, 0.12 + d);
      g.gain.setTargetAtTime(0, Math.max(end, at + a + 0.005), r / 4);
      stop = end + r * 1.6;
      if (!sus) stop = Math.min(stop, at + s.b.duration / src.playbackRate.value + 0.02);
    }
    head.connect(g);
    g.connect(S.in);
    src.start(at, Math.max(0, Math.min(off, s.b.duration - 0.01)));
    src.stop(stop);
    this.voices.push(stop);
    src.onended = () => {
      g.disconnect();
      if (head !== src) head.disconnect();
    };
  }
  /** 0..1: how busy the score should feel. Only the parts listed in song.live respond */
  intensity(x) {
    const t = this.ctx.currentTime;
    for (const n of this.c.live) this.strips[n]?.in.gain.setTargetAtTime(this.strips[n].base * (0.3 + 0.7 * x), t, 1.1);
  }
  stop(fade = 1) {
    if (this.dead) return;
    this.dead = true;
    const t = this.ctx.currentTime;
    for (const g of [this.dry.gain, this.wet.gain]) {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.setTargetAtTime(0, t, Math.max(0.02, fade / 3.5));
    }
    setTimeout(
      () => {
        this.dry.disconnect();
        this.wet.disconnect();
        for (const n in this.strips) this.strips[n].in.disconnect();
      },
      fade * 1400 + 200,
    );
  }
}
