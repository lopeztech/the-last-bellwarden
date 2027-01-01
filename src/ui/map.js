// OWNER: UI/story team. Survey-style map drawn from the zone's own collision: probe the ground on a grid, shade it, add contour lines and markers.
import { G, clamp } from '../core/ctx.js';
import { goalPos } from '../data/quests.js';
const N = 96,
  cache = new WeakMap();
function survey(z) {
  if (cache.has(z)) return cache.get(z);
  const pts = [
    ...Object.values(z.spawns).map(s => s.pos),
    ...z.entities.list.filter(e => e.pos && !e.removed).map(e => e.pos),
  ];
  let x0 = 1e9,
    x1 = -1e9,
    z0 = 1e9,
    z1 = -1e9;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z);
    z1 = Math.max(z1, p.z);
  }
  const pad = Math.max(12, (x1 - x0 + z1 - z0) * 0.06);
  x0 -= pad;
  x1 += pad;
  z0 -= pad;
  z1 += pad;
  if (z.mapBounds) ({ x0, x1, z0, z1 } = z.mapBounds);
  const asp = 900 / 620;
  let w = x1 - x0,
    d = z1 - z0;
  if (w / d < asp) {
    const g = d * asp - w;
    x0 -= g / 2;
    w = d * asp;
  } else {
    const g = w / asp - d;
    z0 -= g / 2;
    d = w / asp;
  }
  const nx = Math.round(N * asp),
    nz = N,
    H = new Float32Array(nx * nz).fill(NaN);
  let lo = 1e9,
    hi = -1e9;
  const top = z.mapTop ?? 400;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const y = z.physics.groundY(x0 + ((i + 0.5) / nx) * w, z0 + ((j + 0.5) / nz) * d, top);
      if (y != null && y > (z.killY ?? -30)) {
        H[j * nx + i] = y;
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
    }
  const W = 900,
    Hh = 620,
    c = document.createElement('canvas');
  c.width = W;
  c.height = Hh;
  const x = c.getContext('2d'),
    im = x.createImageData(W, Hh),
    a = im.data;
  const f = new Float32Array(W * Hh),
    m = new Float32Array(W * Hh);
  for (let y = 0; y < Hh; y++)
    for (let q = 0; q < W; q++) {
      const u = (q / W) * nx - 0.5,
        v = (y / Hh) * nz - 0.5,
        i = Math.floor(u),
        j = Math.floor(v),
        fu = u - i,
        fv = v - j;
      let s = 0,
        ws = 0,
        tw = 0;
      for (let b = 0; b < 2; b++)
        for (let k = 0; k < 2; k++) {
          const ii = clamp(i + k, 0, nx - 1),
            jj = clamp(j + b, 0, nz - 1),
            g = (k ? fu : 1 - fu) * (b ? fv : 1 - fv),
            hh = H[jj * nx + ii];
          tw += g;
          if (hh === hh) {
            s += hh * g;
            ws += g;
          }
        }
      const o = y * W + q;
      m[o] = ws / tw;
      f[o] = ws ? s / ws : lo;
    }
  const step = Math.max(1.5, (hi - lo) / 12),
    R = hi - lo || 1;
  const dun = z.id === 'undercroft';
  const A = dun ? [22, 44, 62] : [26, 66, 70],
    B = dun ? [104, 148, 158] : [150, 186, 120];
  for (let y = 1; y < Hh - 1; y++)
    for (let q = 1; q < W - 1; q++) {
      const o = y * W + q,
        k = o * 4,
        land = m[o];
      let r, g, b;
      if (land < 0.5) {
        const n = Math.sin(q * 0.028 + Math.sin(y * 0.02) * 2) + Math.sin(y * 0.05 + q * 0.012);
        const l = ((q + y * 2) % 9 === 0 ? 8 : 0) + n * 4,
          e = clamp(land * 2);
        r = 24 + l + e * 40;
        g = 20 + l * 0.7 + e * 26;
        b = 52 + l + e * 70;
      } else {
        const t = (f[o] - lo) / R,
          sl = clamp((f[o] - f[o - 1] + f[o] - f[o - W]) * 0.55 + 0.5, 0, 1);
        const s = 0.72 + sl * 0.5;
        r = (A[0] + (B[0] - A[0]) * t) * s;
        g = (A[1] + (B[1] - A[1]) * t) * s;
        b = (A[2] + (B[2] - A[2]) * t) * s;
        const c1 = Math.floor(f[o] / step),
          c2 = Math.floor(f[o + 1] / step),
          c3 = Math.floor(f[o + W] / step);
        if (c1 !== c2 || c1 !== c3) {
          r += 26;
          g += 26;
          b += 18;
        }
      }
      const ed = land >= 0.5 && (m[o + 1] < 0.5 || m[o - 1] < 0.5 || m[o + W] < 0.5 || m[o - W] < 0.5);
      if (ed) {
        r = 233;
        g = 180;
        b = 76;
      }
      a[k] = r;
      a[k + 1] = g;
      a[k + 2] = b;
      a[k + 3] = 255;
    }
  x.putImageData(im, 0, 0);
  const vg = x.createRadialGradient(W / 2, Hh / 2, Hh * 0.3, W / 2, Hh / 2, W * 0.62);
  vg.addColorStop(0, '#0000');
  vg.addColorStop(1, '#070d1acc');
  x.fillStyle = vg;
  x.fillRect(0, 0, W, Hh);
  const s = { c, to: p => [((p.x - x0) / w) * W, ((p.z - z0) / d) * Hh] };
  cache.set(z, s);
  return s;
}
const NAMES = {
  overworld: {
    bell_tower: 'Nest tower',
    village_gate: 'Gate',
    skystair_base: 'Skystair',
    skystair_top: 'Summit',
    undercroft_door: 'Old ruins',
  },
  undercroft: { entrance: 'Stairs up', hall: 'The long hall', boss_door: 'Last door' },
};
const NPC = {
  maren: 'Maren',
  tobin: 'Tobin',
  pell: 'Pell',
  isolde: 'Isolde',
  gruff: 'Gruff',
  wick: 'Wick',
  ghost: 'Ambrose',
};
export function drawMap(cv, t = 0) {
  const z = G.zone,
    x = cv.getContext('2d');
  if (!z) return;
  let s;
  try {
    s = survey(z);
  } catch (e) {
    console.warn('map', e.message);
    return;
  }
  x.drawImage(s.c, 0, 0);
  x.textAlign = 'center';
  x.lineJoin = 'round';
  const used = [];
  // places for the marks are taken first, so no name is written over one
  const spots = [
    ...Object.keys(NAMES[z.id] ?? {}).flatMap(k => (z.spawns[k] ? [z.spawns[k].pos] : [])),
    ...z.entities.list.filter(e => NPC[e.id] || e.kind === 'savePoint').map(e => e.pos),
    ...[goalPos(), G.player?.position].filter(Boolean),
  ].map(p => {
    const [a, b] = s.to(p);
    return [a - 9, b - 9, a + 9, b + 9];
  });
  const free = b => ![...spots, ...used].some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]);
  const label = (txt, px, mark, py, col = '#fff4dc', size = 21) => {
    x.font = `700 ${size}px "Alegreya Sans","Gill Sans",Carlito,sans-serif`;
    const w = x.measureText(txt).width / 2;
    const at = (cx, y) => {
      const m = clamp(cx, w + 12, cv.width - w - 12);
      return { m, y, box: [m - w, y - size * 0.72, m + w, y + size * 0.2] }; // the text stands on y
    };
    const beside = w + 15,
      level = mark + size * 0.28;
    // its own side of the mark, then the other, then beside it, then a line further off
    const spot =
      [
        [px, py],
        [px, 2 * mark - py + size * 0.5],
        [px + beside, level],
        [px - beside, level],
        [px, py + size],
        [px, py - size],
      ]
        .map(q => at(...q))
        .find(q => free(q.box)) ?? at(px, py);
    used.push(spot.box);
    const y = spot.y;
    px = spot.m;
    x.strokeStyle = '#0a1524';
    x.lineWidth = 5;
    x.strokeText(txt, px, y);
    x.fillStyle = col;
    x.fillText(txt, px, y);
  };
  for (const [k, n] of Object.entries(NAMES[z.id] ?? {}))
    if (z.spawns[k]) {
      const [a, b] = s.to(z.spawns[k].pos);
      x.fillStyle = '#e9b44c';
      x.beginPath();
      x.moveTo(a, b - 7);
      x.lineTo(a + 6, b);
      x.lineTo(a, b + 7);
      x.lineTo(a - 6, b);
      x.fill();
      label(n, a, b, b - 14, '#ffe2a0', 23);
    }
  for (const e of z.entities.list) {
    if (NPC[e.id]) {
      const [a, b] = s.to(e.pos);
      x.fillStyle = '#0d1b2e';
      x.beginPath();
      x.arc(a, b, 8, 0, 7);
      x.fill();
      x.fillStyle = '#9fe0c0';
      x.beginPath();
      x.arc(a, b, 5.5, 0, 7);
      x.fill();
      label(NPC[e.id], a, b, b + 25, '#d8f5e8', 18);
    } else if (e.kind === 'savePoint') {
      const [a, b] = s.to(e.pos);
      x.strokeStyle = '#5fe3e0';
      x.lineWidth = 3;
      x.beginPath();
      x.arc(a, b, 7, 0, 7);
      x.stroke();
    }
  }
  const g = goalPos();
  if (g) {
    const [a, b] = s.to(g),
      r = 10 + ((t * 26) % 26);
    x.strokeStyle = `rgba(95,227,224,${1 - (r - 10) / 26})`;
    x.lineWidth = 3;
    x.beginPath();
    x.arc(a, b, r, 0, 7);
    x.stroke();
    x.fillStyle = '#5fe3e0';
    x.beginPath();
    x.moveTo(a, b - 11);
    x.lineTo(a + 8, b);
    x.lineTo(a, b + 11);
    x.lineTo(a - 8, b);
    x.fill();
  }
  if (G.player) {
    const [a, b] = s.to(G.player.position),
      y = G.player.yaw ?? 0;
    x.save();
    x.translate(a, b);
    x.rotate(Math.PI - y);
    x.fillStyle = '#0a1524';
    x.strokeStyle = '#0a1524';
    x.lineWidth = 6;
    const p = new Path2D('M0 -15L10 11L0 5L-10 11Z');
    x.stroke(p);
    x.fillStyle = '#fff';
    x.fill(p);
    x.restore();
  }
}
