// OWNER: vfx. The sprite sheet, painted at start-up. 8x8 cells.
// R = painted value (indexes a 3-colour ramp), G = signed distance to the silhouette (.5 is the edge, 1 the deepest inside), B = erosion noise.
import * as THREE from 'three';
import { rng } from '../../core/ctx.js';
const CELL = 256, GRID = 8, SIZE = CELL * GRID, HALF = CELL / 2;
export const SHAPE = .72;                                    // shapes fill this much of the cell, the rest is room for glow
export const SPR = {};                                       // name -> cell index
const TAU = Math.PI * 2;

// ---- tileable value noise, also exported as a texture for the mesh shaders
const NS = 256, noiseA = new Float32Array(NS * NS), noiseB = new Float32Array(NS * NS);
(function bakeNoise() {
  const r = rng(77), oct = (out, freqs) => {
    let tot = 0; for (const [f, amp] of freqs) { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r(); tot += amp;
      for (let y = 0; y < NS; y++) { const fy = y / NS * f, y0 = fy | 0, y1 = (y0 + 1) % f; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty); for (let x = 0; x < NS; x++) { const fx = x / NS * f, x0 = fx | 0, x1 = (x0 + 1) % f; let tx = fx - x0; tx = tx * tx * (3 - 2 * tx); const a = g[y0 * f + x0], b = g[y0 * f + x1], c = g[y1 * f + x0], d = g[y1 * f + x1]; out[y * NS + x] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty); } } }
    let lo = 9, hi = -9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  };
  oct(noiseA, [[4, 1], [8, .6], [16, .35], [32, .18]]); oct(noiseB, [[8, 1], [16, .7], [48, .4]]);
})();
export function noiseTexture() {
  const d = new Uint8Array(NS * NS * 4); for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) { const i = y * NS + x; d[i * 4] = noiseA[i] * 255; d[i * 4 + 1] = noiseB[i] * 255; d[i * 4 + 2] = noiseA[((y * 2) % NS) * NS + (x >> 2)] * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, NS, NS); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// ---- exact euclidean distance transform
const f1 = new Float64Array(CELL), d1 = new Float64Array(CELL), v1 = new Int16Array(CELL), z1 = new Float64Array(CELL + 1);
function edt1(n) { let k = 0; v1[0] = 0; z1[0] = -1e20; z1[1] = 1e20; for (let q = 1; q < n; q++) { let s; do { const r = v1[k]; s = (f1[q] + q * q - f1[r] - r * r) / (2 * q - 2 * r); } while (s <= z1[k] && --k > -1); k++; v1[k] = q; z1[k] = s; z1[k + 1] = 1e20; } k = 0; for (let q = 0; q < n; q++) { while (z1[k + 1] < q) k++; const r = v1[k]; d1[q] = (q - r) * (q - r) + f1[r]; } }
function edt(g) { const n = CELL; for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) f1[y] = g[y * n + x]; edt1(n); for (let y = 0; y < n; y++) g[y * n + x] = d1[y]; } for (let y = 0; y < n; y++) { for (let x = 0; x < n; x++) f1[x] = g[y * n + x]; edt1(n); for (let x = 0; x < n; x++) g[y * n + x] = Math.sqrt(d1[x]); } }

// ---- shape vocabulary. Every painter draws in a -1..1 box, y up. s = silhouette context, v = value context.
const g = x => { const c = Math.round(Math.min(1, Math.max(0, x)) * 255); return `rgb(${c},${c},${c})`; };
const poly = (c, pts) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
const circ = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const line = (c, w, ...pts) => { c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); };
const taper = (c, x0, y0, x1, y1, w0, w1) => { const a = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a); poly(c, [[x0 + cx * w0, y0 + cy * w0], [x1 + cx * w1, y1 + cy * w1], [x1 - cx * w1, y1 - cy * w1], [x0 - cx * w0, y0 - cy * w0]]); circ(c, x0, y0, w0); };
const starPath = (c, n, R, r, rot = 0, jitter = 0, rnd = null, curve = 0) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i / (n * 2) * TAU, k = i % 2 ? r : R * (1 - (rnd ? rnd() * jitter : 0)), x = Math.cos(a) * k, y = Math.sin(a) * k; if (!i) c.moveTo(x, y); else if (curve) { const am = rot + (i - .5) / (n * 2) * TAU, km = r * curve; c.quadraticCurveTo(Math.cos(am) * km * 1.05, Math.sin(am) * km * 1.05, x, y); } else c.lineTo(x, y); } if (curve) { const am = rot - .5 / (n * 2) * TAU; c.quadraticCurveTo(Math.cos(am) * r * curve, Math.sin(am) * r * curve, Math.cos(rot) * R, Math.sin(rot) * R); } c.closePath(); c.fill(); };
// painted smoke: a few big overlapping lobes under one light from the upper left, dark only in the folds
function puff(seed, flat = 1, n = 6) { return (s, v) => {
  const r = rng(seed), L = []; for (let i = 0; i < n; i++) { const a = i / n * TAU + r.range(-.3, .3), q = r.range(.36, .54), d = Math.min(.98 - q, r.range(.4, .56)); L.push([Math.cos(a) * d, Math.sin(a) * d * flat, q]); } L.push([.02, -.05, .6 * Math.max(.8, flat)]); L.sort((a, b) => b[1] - a[1]);
  v.fillStyle = g(.2); v.fillRect(-2, -2, 4, 4);
  for (const [x, y, q] of L) { const t = .5 + (y - x * .45) * .24; circ(s, x, y, q); v.filter = 'blur(5px)'; v.fillStyle = g(t - .17); circ(v, x, y, q * 1.03); v.filter = 'blur(4px)'; v.save(); v.beginPath(); v.arc(x, y, q * 1.05, 0, TAU); v.clip(); v.fillStyle = g(t); circ(v, x - q * .1, y + q * .16, q * .92); v.filter = 'blur(3px)'; v.fillStyle = g(t + .15); circ(v, x - q * .2, y + q * .34, q * .62); if (y - x * .5 > -.05) { v.filter = 'blur(7px)'; v.fillStyle = g(t + .36); circ(v, x - q * .24, y + q * .5, q * .34); } v.restore(); v.filter = 'none'; }
}; }
function flame(seed, fork = 0) { return s => {
  const r = rng(seed), b = r.range(-.14, .14), tip = r.range(-.22, .22);
  s.beginPath(); s.moveTo(0, -.95); s.bezierCurveTo(-.62, -.95, -.66, -.35, -.42 + b, .02); s.bezierCurveTo(-.26 + b, .3, -.34, .5, tip, 1); s.bezierCurveTo(tip + .02, .55, .3 + b, .42, .42 + b, .04); s.bezierCurveTo(.68, -.38, .6, -.95, 0, -.95); s.fill();
  if (fork > 0) { s.beginPath(); s.moveTo(.1, -.5); s.bezierCurveTo(.65, -.45, .72, -.05, .5, .55); s.bezierCurveTo(.42, .15, .2, .1, .05, -.1); s.fill(); }
  if (fork > 1) { s.beginPath(); s.moveTo(-.1, -.5); s.bezierCurveTo(-.7, -.45, -.76, -.1, -.6, .38); s.bezierCurveTo(-.46, .05, -.2, .05, 0, -.1); s.fill(); }
}; }
const GLYPHS = [ // original bell-script marks
  [[[-.5, -.8], [-.5, .5], [0, .85], [.5, .5], [.5, -.8]], [[0, .3], [0, -.35]]], [[[0, .9], [0, -.9]], [[-.55, .35], [0, .75], [.55, .35]], [[-.55, -.35], [.55, -.35]]], [[[-.6, .7], [.6, .7], [-.6, -.7], [.6, -.7]], [[0, .25], [0, -.25]]],
  [[[0, .9], [.6, 0], [0, -.9], [-.6, 0], [0, .9]], [[-.2, 0], [.2, 0]]], [[[-.5, .85], [-.5, -.85]], [[-.5, .3], [.5, .75]], [[-.5, -.2], [.5, .25]]], [[[-.6, -.7], [0, .8], [.6, -.7]], [[-.3, -.05], [.3, -.05]], [[0, -.4], [0, -.9]]]];
const glyph = (c, k, x, y, sc, rot, w) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(sc, sc); for (const st of GLYPHS[k]) line(c, w, ...st); c.restore(); };
const ringLine = (c, r, w, a0 = 0, a1 = TAU) => { c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, r, a0, a1); c.stroke(); };
function crack(seed, n) { return s => { const r = rng(seed); const go = (x, y, a, len, w, depth) => { const k = 3 + (r() * 2 | 0); for (let i = 0; i < k; i++) { const na = a + r.range(-.55, .55), l = len / k * r.range(.8, 1.25), x2 = x + Math.cos(na) * l, y2 = y + Math.sin(na) * l, w2 = w * (1 - (i + 1) / k * .85); if (Math.hypot(x2, y2) > 1) return; taper(s, x, y, x2, y2, w * (1 - i / k * .8), Math.max(.005, w2)); if (depth < 2 && r() < .75) go(x2, y2, na + r.pick([-1, 1]) * r.range(.5, 1), len * .42, w2 * .75, depth + 1); x = x2; y = y2; } }; for (let i = 0; i < n; i++) go(0, 0, i / n * TAU + r.range(-.3, .3), r.range(.75, 1.05), .1, 0); starPath(s, 7, .22, .12, 0, .3, r); }; }
const leafPath = (c, w, bend) => { c.beginPath(); c.moveTo(bend, 1); c.bezierCurveTo(w, .55, w * 1.05, -.35, 0, -.82); c.bezierCurveTo(-w * 1.05, -.35, -w, .55, bend, 1); c.fill(); };

const PAINT = {
  dot: { s: s => circ(s, 0, 0, .55) },
  glow: { s: s => circ(s, 0, 0, .12), soft: 1 },                                          // pure falloff
  star4: { s: s => starPath(s, 4, 1, .27, Math.PI / 2, 0, null, .82) },
  star5: { s: s => starPath(s, 5, .95, .44, Math.PI / 2) },
  star6: { s: s => { starPath(s, 4, 1, .27, Math.PI / 2, 0, null, .82); starPath(s, 4, .66, .24, Math.PI / 4, 0, null, .85); } },
  spark: { s: s => { s.beginPath(); s.moveTo(0, 1); s.bezierCurveTo(.2, .7, .2, .35, .1, 0); s.lineTo(0, -1); s.lineTo(-.1, 0); s.bezierCurveTo(-.2, .35, -.2, .7, 0, 1); s.fill(); } },
  flame1: { s: flame(3) }, flame2: { s: flame(11, 1) }, flame3: { s: flame(23, 2) },
  puff1: { s: puff(5), v: 1 }, puff2: { s: puff(19, .9, 5), v: 1 }, puff3: { s: puff(41, .74, 6), v: 1 },
  shard: { s: s => poly(s, [[.1, 1], [.42, .1], [.1, -.95], [-.36, -.2]]), v: v => { v.fillStyle = g(.9); poly(v, [[.1, 1.1], [.1, -1.1], [-.6, -.2]]); v.fillStyle = g(.35); poly(v, [[.1, 1.1], [.7, .1], [.1, -1.1]]); } },
  leaf1: { s: s => { leafPath(s, .5, .1); line(s, .06, [0, -.8], [-.05, -1]); }, v: v => { v.fillStyle = g(.72); v.fillRect(-2, -2, 2.03, 4); v.fillStyle = g(.38); v.fillRect(.02, -2, 2, 4); v.strokeStyle = g(.98); line(v, .06, [.06, .9], [0, -.85]); for (let i = -2; i < 3; i++) { line(v, .035, [.02, i * .28 - .1], [.36, i * .28 + .16]); line(v, .035, [.02, i * .28 - .1], [-.36, i * .28 + .16]); } } },
  leaf2: { s: s => { s.save(); s.scale(.8, 1); leafPath(s, .75, -.1); s.restore(); }, v: v => { v.fillStyle = g(.45); v.fillRect(-2, -2, 4, 4); v.fillStyle = g(.85); v.save(); v.rotate(.2); v.fillRect(-1.5, -2, 1.45, 4); v.restore(); v.strokeStyle = g(.15); line(v, .05, [-.08, .85], [0, -.8]); } },
  blade: { s: s => { s.beginPath(); s.moveTo(-.12, -1); s.quadraticCurveTo(-.2, .2, .34, 1); s.quadraticCurveTo(.12, .1, .14, -1); s.fill(); }, v: v => { for (let i = 0; i < 40; i++) { v.fillStyle = g(.15 + i / 40 * .85); v.fillRect(-2, -1 + i / 20, 4, .06); } } },
  petal: { s: s => { s.beginPath(); s.moveTo(0, -.85); s.bezierCurveTo(-.85, -.3, -.75, .75, -.14, .86); s.quadraticCurveTo(0, .6, .16, .84); s.bezierCurveTo(.75, .7, .8, -.35, 0, -.85); s.fill(); }, v: v => { for (let i = 0; i < 40; i++) { v.fillStyle = g(.1 + i / 40 * .9); v.fillRect(-2, -1 + i / 20, 4, .06); } v.strokeStyle = g(.45); line(v, .04, [0, -.8], [-.05, .4]); line(v, .03, [-.02, -.5], [-.34, .3]); line(v, .03, [.02, -.5], [.3, .3]); } },
  runeRing: { s: s => { ringLine(s, .96, .06); ringLine(s, .72, .045); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; glyph(s, i % 6, Math.cos(a) * .845, Math.sin(a) * .845, .095, a - Math.PI / 2, .32); } for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; circ(s, Math.cos(a) * .97, Math.sin(a) * .97, .05); } }, glow: .5 },
  runeInner: { s: s => { ringLine(s, .92, .055); s.lineWidth = .06; for (let k = 0; k < 2; k++) { s.beginPath(); for (let i = 0; i <= 4; i++) { const a = i / 4 * TAU + k * Math.PI / 4; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * .9, Math.sin(a) * .9); } s.stroke(); } ringLine(s, .42, .055); glyph(s, 0, 0, 0, .24, 0, .2); }, glow: .5 },
  rune0: { s: s => glyph(s, 0, 0, 0, .9, 0, .2) }, rune1: { s: s => glyph(s, 1, 0, 0, .9, 0, .2) }, rune2: { s: s => glyph(s, 2, 0, 0, .9, 0, .2) }, rune3: { s: s => glyph(s, 3, 0, 0, .9, 0, .2) }, rune4: { s: s => glyph(s, 4, 0, 0, .9, 0, .2) }, rune5: { s: s => glyph(s, 5, 0, 0, .9, 0, .2) },
  ring: { s: s => ringLine(s, .92, .07) },
  ringFat: { s: s => { s.beginPath(); s.arc(0, 0, 1, 0, TAU); s.arc(.03, .05, .72, 0, TAU, true); s.fill(); } },
  crack1: { s: crack(8, 6) }, crack2: { s: crack(31, 5) },
  crescent: { s: s => { s.beginPath(); s.moveTo(-.95, -.35); s.quadraticCurveTo(0, 1.05, .95, -.35); s.quadraticCurveTo(0, .5, -.95, -.35); s.fill(); }, v: v => { v.fillStyle = g(.4); v.fillRect(-2, -2, 4, 4); v.fillStyle = g(1); v.beginPath(); v.moveTo(-1, -.4); v.quadraticCurveTo(0, 1.2, 1, -.4); v.quadraticCurveTo(0, .78, -1, -.4); v.fill(); } },
  impact: { s: s => { const r = rng(14); starPath(s, 11, 1, .36, .2, .45, r); } },
  impact2: { s: s => { const r = rng(90); starPath(s, 7, 1, .24, .5, .5, r); } },
  rays: { s: s => { const r = rng(4); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + r.range(-.12, .12), k = r.range(.6, 1), w = r.range(.055, .11), q = .3 + r() * .18; poly(s, [[Math.cos(a) * q, Math.sin(a) * q], [Math.cos(a + w) * k * .75, Math.sin(a + w) * k * .75], [Math.cos(a) * k, Math.sin(a) * k], [Math.cos(a - w) * k * .75, Math.sin(a - w) * k * .75]]); } } },
  fan: { soft: 2 },                                                                        // soft shafts of light around a prize
  snow: { s: s => { for (let i = 0; i < 6; i++) { s.save(); s.rotate(i / 6 * TAU); poly(s, [[-.05, 0], [-.07, .7], [0, 1], [.07, .7], [.05, 0]]); line(s, .07, [-.26, .78], [0, .5], [.26, .78]); line(s, .06, [-.17, .46], [0, .28], [.17, .46]); s.restore(); } starPath(s, 6, .3, .2, Math.PI / 2); } },
  drop: { s: s => { s.beginPath(); s.moveTo(0, 1); s.bezierCurveTo(.12, .35, .55, .05, .5, -.4); s.bezierCurveTo(.45, -.95, -.45, -.95, -.5, -.4); s.bezierCurveTo(-.55, .05, -.12, .35, 0, 1); s.fill(); }, v: v => { v.fillStyle = g(.4); v.fillRect(-2, -2, 4, 4); v.fillStyle = g(.7); circ(v, .1, -.25, .42); v.fillStyle = g(1); v.save(); v.translate(-.2, -.3); v.rotate(.3); v.scale(.5, 1); circ(v, 0, 0, .22); v.restore(); } },
  crown: { s: s => { const r = rng(6); s.beginPath(); s.moveTo(-.95, -.6); for (let i = 0; i < 7; i++) { const x = -.9 + i * .3; s.quadraticCurveTo(x + .02, -.1, x + (x > 0 ? .12 : -.12), r.range(.35, .95)); s.quadraticCurveTo(x + .14, -.05, x + .28, -.18); } s.lineTo(.95, -.6); s.quadraticCurveTo(0, -1, -.95, -.6); s.fill(); } },
  feather: { s: s => { s.beginPath(); s.moveTo(-.1, -1); s.lineTo(-.02, -.6); s.bezierCurveTo(-.62, -.35, -.5, .45, .26, 1); s.bezierCurveTo(.55, .5, .52, -.2, .06, -.58); s.lineTo(-.02, -1); s.closePath(); s.fill(); s.globalCompositeOperation = 'destination-out'; poly(s, [[-.6, .12], [-.16, .1], [-.6, -.04]]); poly(s, [[.7, .1], [.2, -.02], [.7, -.06]]); s.globalCompositeOperation = 'source-over'; }, v: v => { v.fillStyle = g(.55); v.fillRect(-2, -2, 4, 4); v.strokeStyle = g(.3); for (let i = 0; i < 9; i++) { line(v, .025, [0, -.6 + i * .15], [-.5, -.25 + i * .17]); line(v, .025, [.02, -.6 + i * .15], [.5, -.35 + i * .17]); } v.strokeStyle = g(1); v.lineWidth = .07; v.beginPath(); v.moveTo(-.05, -1); v.quadraticCurveTo(-.05, .2, .24, .95); v.stroke(); } },
  plus: { s: s => { for (let i = 0; i < 4; i++) { s.save(); s.rotate(i * Math.PI / 2); s.beginPath(); s.moveTo(0, .08); s.bezierCurveTo(.5, .3, .34, .8, 0, 1); s.bezierCurveTo(-.34, .8, -.5, .3, 0, .08); s.fill(); s.restore(); } circ(s, 0, 0, .2); } },   // four-leaf mending mark
  wisp: { s: s => { s.beginPath(); s.moveTo(-1, -.3); s.bezierCurveTo(-.4, .1, .1, .75, .55, .6); s.bezierCurveTo(1.05, .4, .9, -.35, .4, -.25); s.bezierCurveTo(.12, -.18, .16, .16, .4, .14); s.bezierCurveTo(.3, .02, .42, -.08, .52, .02); s.bezierCurveTo(.72, .25, .45, .42, .24, .32); s.bezierCurveTo(-.1, .16, -.3, -.25, -1, -.3); s.fill(); } },
  swirl: { s: s => { for (let k = 0; k < 3; k++) { s.save(); s.rotate(k / 3 * TAU); s.beginPath(); for (let i = 0; i <= 30; i++) { const t = i / 30, a = t * 3.6, r = .12 + t * .86; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } for (let i = 30; i >= 0; i--) { const t = i / 30, a = t * 3.6 + .75 * Math.sin(t * Math.PI) * .8 + .02, r = .12 + t * .86; s.lineTo(Math.cos(a) * r, Math.sin(a) * r); } s.fill(); s.restore(); } } },
  bell: { s: s => { s.beginPath(); s.moveTo(-.12, .8); s.quadraticCurveTo(0, .98, .12, .8); s.bezierCurveTo(.55, .7, .42, .05, .62, -.3); s.quadraticCurveTo(.7, -.5, .85, -.58); s.lineTo(-.85, -.58); s.quadraticCurveTo(-.7, -.5, -.62, -.3); s.bezierCurveTo(-.42, .05, -.55, .7, -.12, .8); s.fill(); circ(s, 0, -.72, .17); }, v: v => { v.fillStyle = g(.45); v.fillRect(-2, -2, 4, 4); v.fillStyle = g(.8); v.fillRect(-.36, -.55, .34, 2); v.fillStyle = g(1); v.fillRect(-.28, -.55, .14, 2); v.fillRect(-1, -.46, 2, .08); } },
  chevron: { s: s => { for (let k = 0; k < 2; k++) poly(s, [[0, .95 - k * .8], [.75, .25 - k * .8], [.75, -.1 - k * .8], [0, .55 - k * .8], [-.75, -.1 - k * .8], [-.75, .25 - k * .8]]); } },
  shield: { s: s => { s.beginPath(); s.moveTo(0, 1); s.quadraticCurveTo(.4, .75, .8, .75); s.bezierCurveTo(.85, 0, .55, -.65, 0, -1); s.bezierCurveTo(-.55, -.65, -.85, 0, -.8, .75); s.quadraticCurveTo(-.4, .75, 0, 1); s.fill(); }, v: v => { v.fillStyle = g(1); v.fillRect(-2, -2, 4, 4); v.fillStyle = g(.35); v.beginPath(); v.moveTo(0, .82); v.quadraticCurveTo(.35, .6, .64, .6); v.bezierCurveTo(.68, 0, .44, -.52, 0, -.8); v.bezierCurveTo(-.44, -.52, -.68, 0, -.64, .6); v.quadraticCurveTo(-.35, .6, 0, .82); v.fill(); v.strokeStyle = g(.95); glyph(v, 0, 0, 0, .34, 0, .22); } },
  diamond: { s: s => poly(s, [[0, 1], [.5, 0], [0, -1], [-.5, 0]]), v: v => { v.fillStyle = g(1); poly(v, [[0, 1.2], [0, 0], [-.7, 0]]); v.fillStyle = g(.75); poly(v, [[0, 1.2], [.7, 0], [0, 0]]); v.fillStyle = g(.55); poly(v, [[0, 0], [0, -1.2], [-.7, 0]]); v.fillStyle = g(.3); poly(v, [[0, 0], [.7, 0], [0, -1.2]]); } },
  bubble: { s: s => circ(s, 0, 0, .9), v: v => { v.fillStyle = g(.95); v.fillRect(-2, -2, 4, 4); v.fillStyle = g(.2); circ(v, .05, .05, .76); v.fillStyle = g(1); circ(v, -.35, .4, .16); } },
  arrow: { s: s => { poly(s, [[0, 1], [.2, .55], [.045, .62], [.045, -.6], [.2, -.8], [.2, -1], [0, -.85], [-.2, -1], [-.2, -.8], [-.045, -.6], [-.045, .62], [-.2, .55]]); } },
  dagger: { s: s => { poly(s, [[0, 1], [.15, .7], [.13, -.25], [-.13, -.25], [-.15, .7]]); poly(s, [[-.36, -.22], [.36, -.22], [.3, -.38], [-.3, -.38]]); poly(s, [[-.08, -.35], [.08, -.35], [.08, -.85], [-.08, -.85]]); circ(s, 0, -.88, .13); }, v: v => { v.fillStyle = g(1); v.fillRect(-2, -.22, 2, 3); v.fillStyle = g(.7); v.fillRect(0, -.22, 2, 3); v.fillStyle = g(.3); v.fillRect(-2, -2, 4, 1.78); } },
  bomb: { s: s => { circ(s, 0, -.2, .7); s.save(); s.rotate(-.35); s.fillRect(-.2, .3, .4, .38); s.restore(); line(s, .1, [.24, .5], [.35, .78], [.6, .9]); }, v: v => { v.fillStyle = g(.18); v.fillRect(-2, -2, 4, 4); v.fillStyle = g(.4); circ(v, -.12, -.06, .5); v.fillStyle = g(.95); circ(v, -.28, .1, .17); v.fillStyle = g(.7); v.save(); v.rotate(-.35); v.fillRect(-.3, .42, .6, .4); v.restore(); } },
  mask: { s: s => { s.beginPath(); s.moveTo(-.55, .75); s.quadraticCurveTo(0, 1.05, .55, .75); s.bezierCurveTo(.85, .3, .6, -.4, 0, -.95); s.bezierCurveTo(-.6, -.4, -.85, .3, -.55, .75); s.fill(); s.globalCompositeOperation = 'destination-out'; for (const k of [-1, 1]) { s.beginPath(); s.moveTo(k * .12, .1); s.quadraticCurveTo(k * .3, .45, k * .52, .4); s.quadraticCurveTo(k * .45, .05, k * .12, .1); s.fill(); } poly(s, [[-.2, -.3], [0, -.22], [.2, -.3], [0, -.55]]); s.globalCompositeOperation = 'source-over'; } },          // hollow murk face
  hex: { s: s => { s.lineWidth = .1; s.lineJoin = 'round'; s.beginPath(); for (let i = 0; i <= 6; i++) s[i ? 'lineTo' : 'moveTo'](Math.cos(i / 6 * TAU) * .92, Math.sin(i / 6 * TAU) * .92); s.stroke(); } },
  dustCurl: { s: s => { circ(s, -.42, -.2, .5); circ(s, .22, .02, .62); circ(s, .66, -.4, .3); circ(s, -.05, -.42, .46); }, v: v => { v.fillStyle = g(.3); v.fillRect(-2, -2, 4, 4); v.filter = 'blur(2px)'; v.fillStyle = g(.62); circ(v, -.48, -.1, .42); circ(v, .16, .14, .52); v.fillStyle = g(.95); circ(v, -.54, .02, .24); circ(v, .06, .3, .3); v.strokeStyle = g(.25); v.lineWidth = .07; v.beginPath(); v.arc(.24, 0, .34, -1.2, 2.6); v.stroke(); v.filter = 'none'; } },
};
export function paintAtlas() {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = CELL; const x = c.getContext('2d', { willReadFrequently: true }); return x; };
  const S = mk(), V = mk(), data = new Uint8Array(SIZE * SIZE * 4), inside = new Float64Array(CELL * CELL), outside = new Float64Array(CELL * CELL), SPREAD = CELL * .15;
  Object.entries(PAINT).forEach(([name, d], idx) => {
    SPR[name] = idx; if (idx >= GRID * GRID) throw new Error('vfx atlas is full');
    for (const c of [S, V]) { c.setTransform(1, 0, 0, 1, 0, 0); c.filter = 'none'; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, CELL, CELL); c.setTransform(HALF * SHAPE, 0, 0, -HALF * SHAPE, HALF, HALF); c.fillStyle = c.strokeStyle = '#fff'; }
    if (d.v === 1) d.s(S, V); else { d.s?.(S); d.v?.(V); }
    const sp = S.getImageData(0, 0, CELL, CELL).data, vp = d.v ? V.getImageData(0, 0, CELL, CELL).data : null;
    for (let i = 0; i < inside.length; i++) { const a = sp[i * 4 + 3] / 255; inside[i] = a > .5 ? 1e9 : (a > 0 ? (a - .5) ** 2 : 0); outside[i] = a > .5 ? 0 : (a > 0 ? (.5 - a) ** 2 : 1e9); }
    edt(inside); edt(outside); let mx = 1; for (const q of inside) if (q > mx) mx = q; const cx = (idx % GRID) * CELL, cy = (GRID - 1 - (idx / GRID | 0)) * CELL;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const i = y * CELL + x, o = ((cy + CELL - 1 - y) * SIZE + cx + x) * 4, dx = (x - HALF) / HALF, dy = (y - HALF) / HALF; let m;
      if (d.soft) { const r = Math.min(1, Math.hypot(dx, dy)); m = (1 - r) ** 1.15 * .485; if (d.soft === 2) { const a = Math.atan2(dy, dx) / TAU + .5, w = q => { const k = a * q; return Math.abs(k - Math.floor(k) - .5) * 2; }, f = Math.max(w(9) ** 2.2, w(5) ** 3 * .9, w(14) ** 3 * .6); m = (1 - r) ** .75 * (.12 + .88 * f) * .49 * Math.min(1, r * 5 + .4); } } else m = inside[i] > 0 ? .5 + .5 * inside[i] / mx : .5 - .5 * Math.min(1, outside[i] / SPREAD);
      const b = Math.max(Math.abs(dx), Math.abs(dy)); if (b > .9) m *= Math.max(0, (1 - b) * 10 - .15);
      const n = noiseA[((y + idx * 37) & 255) * NS + ((x + idx * 91) & 255)], br = noiseB[((y + idx * 13) & 255) * NS + ((x * 2) & 255)];
      let val = vp && vp[i * 4 + 3] ? vp[i * 4] / 255 : (d.v ? .4 : Math.min(1, Math.max(0, (m - .5) * 2) ** .75 * 1.12)); val = Math.min(1, Math.max(0, val + (br - .5) * (d.v ? .13 : .1)));
      data[o] = val * 255; data[o + 1] = Math.max(0, Math.min(1, m)) * 255; data[o + 2] = n * 255; data[o + 3] = 255;
    }
  });
  const t = new THREE.DataTexture(data, SIZE, SIZE); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
