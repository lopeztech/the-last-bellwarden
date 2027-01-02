// Turns the readable score in songs.js into a flat, timed event list. Pure functions, no WebAudio.
import { INSTRUMENTS, prng } from './dsp.js';

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = n => {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(n);
  if (!m) throw new Error('bad note ' + n);
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1);
};
const Q = {
  '': [0, 4, 7],
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 7, 11, 2],
  add9: [0, 4, 7, 2],
  6: [0, 4, 7, 9],
  '6/9': [0, 4, 7, 9, 2],
  5: [0, 7],
  m: [0, 3, 7],
  m7: [0, 3, 7, 10],
  m9: [0, 3, 7, 10, 2],
  madd9: [0, 3, 7, 2],
  m6: [0, 3, 7, 9],
  7: [0, 4, 7, 10],
  9: [0, 4, 7, 10, 2],
  '7b9': [0, 4, 7, 10, 1],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '7sus4': [0, 5, 7, 10],
  '9sus4': [0, 5, 7, 10, 2],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  maj7s11: [0, 4, 7, 11, 6],
};
/** 'Em7b5/G' -> { root, pcs (chord tones, root first), bass } */
export function chord(s, tr = 0) {
  const m = /^([A-G][#b]?)([^/]*?(?:6\/9)?)(?:\/([A-G][#b]?))?$/.exec(s);
  const p = x => (PC[x[0]] + (x[1] === '#' ? 1 : x[1] === 'b' ? 11 : 0) + tr + 120) % 12;
  if (!m || !Q[m[2]]) throw new Error('bad chord ' + s);
  const root = p(m[1]);
  return { name: s, root, pcs: Q[m[2]].map(i => (root + i) % 12), bass: m[3] ? p(m[3]) : root };
}

// ---- pattern makers used by songs.js (each returns a tagged object the compiler expands against the chord track)
/** Voice-led sustained chords. n voices between lo and hi; retrig: strike every chord even if a voice stays */
export const pad = (o = {}) => ({ kind: 'pad', n: 4, lo: 'B3', hi: 'A5', ...o });
/** Broken chords. p: indexes into the ladder of chord tones that starts at lo ('.' rests), step in beats */
export const arp = (p, o = {}) => ({ kind: 'arp', p: p.trim().split(/\s+/), step: 0.5, lo: 'D3', ...o });
/** Bass figure of degrees R 5 8 3 a(approach the next root) with :beats, repeated each bar */
export const bass = (p, o = {}) => ({ kind: 'bass', p, lo: 'E1', ...o });
/** Rhythmic chords. p: X accent, x normal, o soft, . rest; len in steps */
export const comp = (p, o = {}) => ({ kind: 'comp', p, n: 3, lo: 'D4', hi: 'D5', len: 0.9, ...o });
/** Written notes with options { v, tr, slur } */
export const line = (n, o = {}) => ({ kind: 'line', n, ...o });

/** Best-connected voicing of a chord given the previous one */
function voice(ch, n, lo, hi, prev, sung = [], b0 = 0, b1 = 0) {
  const near = sung
    .filter(x => Math.min(x.e, b1) - Math.max(x.b, b0) > 0.4)
    .map(x => [x.m, Math.min(1.5, Math.min(x.e, b1) - Math.max(x.b, b0))]); // written parts we must not rub against
  const c = [];
  for (let m = lo; m <= hi; m++) if (ch.pcs.includes(m % 12)) c.push(m);
  const want = ch.pcs.slice(1).filter((p, i) => i !== 1 || ch.pcs.length < 4),
    mid = (lo + hi) / 2;
  let best = null,
    bc = 1e9;
  const cur = [];
  const cost = v => {
    let s = Math.abs(v.reduce((a, b) => a + b) / n - mid) * (prev ? 0.25 : 1);
    for (const p of want) if (!v.some(m => m % 12 === p)) s += 5;
    for (let i = 0; i < n; i++) {
      if (prev) {
        const d = Math.abs(v[i] - prev[i]);
        s += d + (d > 4 ? d - 4 : 0) * 1.5;
      }
      for (let j = i + 1; j < n; j++) {
        const d = v[j] - v[i];
        if (d === 1) s += 6;
        else if (d === 13) s += 7;
        else if (j === i + 1) {
          if (d > 9) s += (d - 9) * 1.2;
          if (v[i] < 52 && d < 5) s += 4;
        }
      }
    }
    for (const [m, w] of near)
      for (const x of v) {
        const d = Math.abs(x - m);
        if (d === 1) s += 9 * w;
        else if (d === 13) s += 7 * w;
        else if (d === 2) s += 0.8 * w;
      }
    const seen = new Set(v.map(m => m % 12));
    s += (n - seen.size) * (n <= ch.pcs.length ? 2.5 : 0.6);
    if (prev && prev[0] - v[0] === prev[n - 1] - v[n - 1] && prev[0] !== v[0] && n > 2) s += 1.5;
    return s;
  };
  const go = i => {
    if (cur.length === n) {
      const s = cost(cur);
      if (s < bc) {
        bc = s;
        best = [...cur];
      }
      return;
    }
    for (let j = i; j < c.length; j++) {
      cur.push(c[j]);
      go(j + 1);
      cur.pop();
    }
  };
  go(0);
  return best ?? c.slice(0, n);
}
/** Ladder of chord tones from lo upward for broken chords, without semitone neighbours */
function ladder(c, lo) {
  const has = p => c.pcs.includes((c.root + p) % 12),
    drop = new Set();
  if (has(2) && has(3)) drop.add(2);
  if (has(6) && has(7) && has(4)) drop.add(7);
  if (has(1)) drop.add(0);
  const o = [];
  for (let m = lo; o.length < 16; m++) {
    const p = (m - c.root + 120) % 12;
    if (!c.pcs.includes(m % 12) || drop.has(p) || (p === 0 && has(11) && o.length && o[o.length - 1] === m - 1))
      continue;
    o.push(m);
  }
  return o;
}
const barsOf = s => {
  const b = s
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map(x => x.trim());
  for (let i = 1; i < b.length; i++) if (b[i] === '%') b[i] = b[i - 1];
  return b;
};

/** Compile a song. Returns { events:[{t,d,m,v,ch,leg,grace}], loop:[s,e], length, chans, chords, warnings } with times in seconds */
export function compile(song) {
  const R = prng(song.seed ?? 7),
    ev = [],
    warn = [],
    chordsOut = [],
    marks = [];
  let T = 0,
    loopS = null;
  const seq = song.form.map(x => (typeof x === 'string' ? { s: x } : x)),
    prevV = {};
  seq.forEach((ent, si) => {
    const sec = song.sections[ent.s],
      next = song.sections[(seq[si + 1] ?? seq.find(e => e.s === song.loop) ?? seq[0]).s],
      meter = sec.meter ?? song.meter ?? 4,
      spb = 60 / (sec.bpm ?? song.bpm),
      beats = sec.bars * meter,
      tr = sec.tr ?? 0,
      dyn = sec.dyn ?? 1,
      swing = sec.swing ?? song.swing ?? 0;
    const dynAt = b => (Array.isArray(dyn) ? dyn[0] + ((dyn[1] - dyn[0]) * b) / beats : dyn),
      sw = b => {
        if (!swing) return b;
        const e = b % 1;
        return Math.abs(e - 0.5) < 0.01 ? b + swing : b;
      },
      time = b => T + sw(b) * spb;
    if (ent.s === song.loop && loopS === null) loopS = T;
    marks.push({ s: ent.s, t: T });
    // chord track
    const cs = [];
    const cb = barsOf(sec.chords);
    if (sec.bars % cb.length) warn.push(`${ent.s}: ${cb.length} chord bars for ${sec.bars}`);
    for (let i = 0; i < sec.bars; i++) {
      const toks = cb[i % cb.length].split(/\s+/),
        eq = meter / toks.length;
      let b = i * meter;
      for (const k of toks) {
        const [nm, d] = k.split(':');
        const c = chord(nm, tr);
        c.b = b;
        c.d = d ? +d : eq;
        b += c.d;
        cs.push(c);
      }
      if (Math.abs(b - (i + 1) * meter) > 0.001) warn.push(`${ent.s} chord bar ${i + 1} is ${b - i * meter} beats`);
    }
    const at = b => {
      let r = cs[0];
      for (const c of cs)
        if (c.b <= b + 1e-4) r = c;
        else break;
      return r;
    };
    const nc = barsOf(next.chords)[0].split(/\s+/)[0].split(':')[0];
    for (const c of cs) chordsOut.push({ t: T + c.b * spb, d: c.d * spb, ...c });
    const sung = [],
      ORD = { line: 0, pad: 1, comp: 2, bass: 2, arp: 3 },
      kindOf = r => {
        const x = Array.isArray(r) ? r[0] : r;
        return x == null ? 9 : (ORD[x.kind ?? 'line'] ?? 0);
      };
    for (const name of Object.keys(song.channels).sort((a, b) => kindOf(sec[a]) - kindOf(sec[b]))) {
      const raws = sec[name];
      if (raws == null) continue;
      const C = song.channels[name],
        I = INSTRUMENTS[C.i];
      if (!I) {
        warn.push('no instrument ' + C.i);
        continue;
      }
      for (const raw of Array.isArray(raws) ? raws : [raws]) {
        const P =
            typeof raw === 'string'
              ? { kind: I.vars ? 'steps' : 'line', n: raw }
              : raw.kind === 'line' && I.vars
                ? { ...raw, kind: 'steps' }
                : raw,
          v0 = P.v ?? 1,
          hv = b => (Array.isArray(v0) ? v0[0] + ((v0[1] - v0[0]) * b) / beats : v0) * dynAt(b);
        const put = (b, d, written, v, x) => {
          const m = written < 0 ? written : written + (C.tr ?? 0); // a channel can sound lower than it is written
          const tight = I.vars || C.tight;
          ev.push({
            t: Math.max(T, time(b) + (b % meter < 0.001 && T === 0 ? 0 : (R() - 0.5) * (tight ? 0.006 : 0.016))),
            d: d * spb,
            m,
            v: Math.min(1.25, v * hv(b) * (0.94 + R() * 0.12)),
            ch: name,
            b,
            bar: Math.floor(b / meter + 1e-6),
            sec: ent.s,
            ...x,
          });
          if (!I.vars && d > 0.45 && P.kind !== 'arp' && P.kind !== 'comp') sung.push({ b, e: b + d, m });
        };
        if (P.kind === 'steps') {
          const bs = barsOf(P.n);
          if (sec.bars % bs.length) warn.push(`${ent.s}.${name}: ${bs.length} step bars for ${sec.bars}`);
          for (let i = 0; i < sec.bars; i++) {
            const s = bs[i % bs.length].replace(/\s/g, ''),
              st = meter / s.length;
            for (let j = 0; j < s.length; j++) {
              const v = { X: 1, x: 0.72, o: 0.48, g: 0.28 }[s[j]];
              if (v && C.i === 'swell') {
                const te = time((i + 1) * meter);
                ev.push({
                  t: te - 2.2,
                  d: 2.9,
                  m: -1,
                  v: v * hv(i * meter),
                  ch: name,
                  b: i * meter,
                  bar: i,
                  sec: ent.s,
                });
              } else if (v) put(i * meter + j * st, 0.5, -1, v * (j % (s.length / Math.min(4, s.length)) ? 0.95 : 1));
              else if (s[j] !== '.') warn.push(`${ent.s}.${name}: char ${s[j]}`);
            }
          }
        } else if (P.kind === 'line') {
          const bs = barsOf(P.n);
          if (sec.bars % bs.length) warn.push(`${ent.s}.${name}: ${bs.length} bars for ${sec.bars}`);
          let last = null,
            ld = 1;
          for (let i = 0; i < sec.bars; i++) {
            let b = i * meter;
            for (const tk of bs[i % bs.length].split(/\s+(?![^[]*\])/)) {
              if (!tk) continue;
              const m = /^(?:\{([^}]+)\})?(\[[^\]]+\]|[A-G][#b]?-?\d|r|-)(?::([\d.]+))?([>',]*)$/.exec(tk);
              if (!m) {
                warn.push(`${ent.s}.${name} bar ${i + 1}: token ${tk}`);
                continue;
              }
              const d = m[3] ? +m[3] : tk === 'r' && bs[i % bs.length].trim() === 'r' ? meter : ld;
              ld = d;
              const art = m[4] ?? '';
              if (m[2] === '-') {
                if (last) for (const e of last) e.d += d * spb;
              } else if (m[2] !== 'r') {
                const ns = (m[2][0] === '[' ? m[2].slice(1, -1).trim().split(/\s+/) : [m[2]]).map(
                  x => midi(x) + tr + (P.tr ?? 0),
                );
                if (m[1]) for (const g of m[1].split(',')) put(b, 0.12, midi(g) + tr + (P.tr ?? 0), 0.55, { grace: 1 });
                const v =
                    (art.includes('>') ? 1.14 : art.includes(',') ? 0.7 : 1) *
                    (b % 1 > 0.01 ? 0.88 : b % meter < 0.01 ? 1 : 0.94) *
                    0.9,
                  k0 = ev.length;
                ns.forEach((n, j) =>
                  put(b + (m[1] ? 0.13 : 0) + j * 0.012, d * (art.includes("'") ? 0.5 : 1) - (m[1] ? 0.13 : 0), n, v, {
                    leg: P.slur && last && !m[1] && Math.abs(last[0].end - b) < 0.01 ? 1 : 0,
                  }),
                );
                last = ev.slice(k0);
                last[0].end = b + d;
              }
              b += d;
            }
            if (Math.abs(b - (i + 1) * meter) > 0.001)
              warn.push(`${ent.s}.${name} bar ${i + 1} is ${b - i * meter} beats`);
          }
          if (!P.free) for (const e of ev) if (e.ch === name && e.sec === ent.s) delete e.end;
        } else if (P.kind === 'pad') {
          const lo = midi(P.lo) + (P.tr ?? 0),
            hi = midi(P.hi) + (P.tr ?? 0),
            held = {};
          for (const c of cs) {
            const v = voice(c, P.n, lo, hi, prevV[name + P.n], sung, c.b, c.b + c.d);
            prevV[name + P.n] = v;
            v.forEach((m, j) => {
              const h = held[j];
              if (
                !P.retrig &&
                h &&
                h.m === m &&
                c.b - h.b0 < meter * 2 - 0.01 &&
                Math.abs(h.b0 + h.beats - c.b) < 0.01
              ) {
                h.e.d += c.d * spb;
                h.beats += c.d;
                return;
              }
              put(c.b, c.d, m, 0.8 * (j === P.n - 1 ? 1 : 0.88), { pad: 1 });
              held[j] = { m, b0: c.b, beats: c.d, e: ev[ev.length - 1] };
            });
          }
        } else if (P.kind === 'comp') {
          const lo = midi(P.lo),
            hi = midi(P.hi),
            bs = barsOf(P.p);
          let vk = null,
            v = null;
          for (let i = 0; i < sec.bars; i++) {
            const s = bs[i % bs.length].replace(/\s/g, ''),
              st = meter / s.length;
            for (let j = 0; j < s.length; j++) {
              const a = { X: 1, x: 0.75, o: 0.5 }[s[j]];
              if (!a) continue;
              const b = i * meter + j * st,
                c = at(b);
              if (c !== vk) {
                vk = c;
                v = voice(c, P.n, lo, hi, prevV[name + 'c' + P.n], sung, b, b + 1);
                prevV[name + 'c' + P.n] = v;
              }
              v.forEach((m, k) => put(b + k * (P.strum ?? 0), P.len * st, m, a * 0.85));
            }
          }
        } else if (P.kind === 'arp') {
          const lo = midi(P.lo) + (P.tr ?? 0);
          let j = 0;
          for (let b = 0; b < beats - 0.001; b += P.step, j++) {
            if (P.bar && b % meter < 0.001) j = 0;
            const k = P.p[j % P.p.length];
            if (k === '.') continue;
            const lad = ladder(at(b), lo);
            let q = +k;
            const L = P.len ?? P.step * 1.6;
            if (P.step > 0.3)
              for (const w of [0, 1, -1, 2, 99]) {
                q = +k + w;
                if (
                  w === 99 ||
                  (q >= 0 &&
                    !sung.some(
                      x =>
                        x.b < b + L * 0.8 &&
                        x.e > b + 0.1 &&
                        (Math.abs(x.m - lad[q]) === 1 || Math.abs(x.m - lad[q]) === 13),
                    ))
                )
                  break;
              }
            if (q > 20) continue;
            put(b, L, lad[q], 0.8 * (b % 1 < 0.01 ? 1 : 0.84) * (b % meter < 0.01 ? 1.08 : 1));
          }
        } else if (P.kind === 'bass') {
          const lo = midi(P.lo),
            bs = barsOf(P.p);
          for (let i = 0; i < sec.bars; i++) {
            let b = i * meter;
            for (const tk of bs[i % bs.length].split(/\s+/)) {
              const [g, dd] = tk.split(':'),
                d = +dd,
                c = at(b),
                up = p => {
                  let m = lo;
                  while (m % 12 !== p) m++;
                  return m;
                };
              if (g !== 'r') {
                const r = up(c.bass);
                let m = r;
                if (g === '5')
                  m =
                    r +
                    (c.pcs.includes((c.bass + 7) % 12)
                      ? 7
                      : c.pcs.includes((c.bass + 8) % 12)
                        ? 8
                        : c.pcs.includes((c.bass + 6) % 12)
                          ? 6
                          : c.pcs.includes((c.bass + 5) % 12)
                            ? 5
                            : 12);
                else if (g === '8') m = r + 12;
                else if (g === '3')
                  m = r + (c.pcs.map(p => (p - c.bass + 12) % 12).find(x => x === 3 || x === 4) ?? 12);
                else if (g === 'a') {
                  const nx = cs.find(x => x.b > b + 0.001)?.bass ?? chord(nc, next.tr ?? 0).bass;
                  let t = up(nx);
                  if (Math.abs(t + 12 - r) < Math.abs(t - r)) t += 12;
                  const sc = song.scale;
                  m = t > r ? t - 1 : t + 1;
                  if (sc && !sc.includes((m - tr + 120) % 12)) m += t > r ? -1 : 1;
                }
                put(b, d * (P.gate ?? 0.96), m, g === 'a' ? 0.75 : b % meter < 0.01 ? 1 : 0.85);
              }
              b += d;
            }
            if (Math.abs(b - (i + 1) * meter) > 0.001)
              warn.push(`${ent.s}.${name} bass bar ${i + 1} is ${b - i * meter}`);
          }
        }
      }
    }
    T += beats * spb;
  });
  for (const e of ev) delete e.end;
  ev.sort((a, b) => a.t - b.t);
  return {
    events: ev,
    loop: [loopS ?? 0, T],
    length: T,
    chans: song.channels,
    chords: chordsOut,
    marks,
    warnings: warn,
  };
}
/** Sample keys a compiled song needs: Map id -> Set(key) */
export function needs(comp) {
  const o = new Map();
  for (const e of comp.events) {
    const id = comp.chans[e.ch].i,
      I = INSTRUMENTS[id];
    if (!o.has(id)) o.set(id, new Set());
    if (I.vars) for (let k = 0; k < I.vars; k++) o.get(id).add(k);
    else o.get(id).add(nearest(I.notes, e.m));
  }
  return o;
}
export function nearest(ns, m) {
  let b = ns[0];
  for (const n of ns) if (Math.abs(n - m) < Math.abs(b - m)) b = n;
  return b;
}
