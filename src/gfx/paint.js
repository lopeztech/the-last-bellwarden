// OWNER: graphics. Procedural "hand-painted" source textures, all generated once at start-up from seeded noise.
import * as THREE from 'three';
import { rng } from '../core/ctx.js';

const cache = new Map();
const once = (k, f) => {
  if (!cache.has(k)) cache.set(k, f());
  return cache.get(k);
};

/** Tileable value-noise fbm lattice sampler */
function lattice(size, seed) {
  const r = rng(seed),
    a = new Float32Array(size * size);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return (x, y) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      fx = x - xi,
      fy = y - yi,
      sx = fx * fx * (3 - 2 * fx),
      sy = fy * fy * (3 - 2 * fy),
      w = (i, j) => a[(((j % size) + size) % size) * size + (((i % size) + size) % size)];
    return (
      (w(xi, yi) * (1 - sx) + w(xi + 1, yi) * sx) * (1 - sy) + (w(xi, yi + 1) * (1 - sx) + w(xi + 1, yi + 1) * sx) * sy
    );
  };
}
function normalise(f) {
  let a = Infinity,
    b = -Infinity;
  for (const v of f) {
    if (v < a) a = v;
    if (v > b) b = v;
  }
  for (let i = 0; i < f.length; i++) f[i] = (f[i] - a) / (b - a || 1);
  return f;
}

/** RGBA 256 tile. R soft fbm, G billowy worley, B brush strokes, A white noise */
export const noiseTexture = () =>
  once('noise', () => {
    const N = 256,
      R = new Float32Array(N * N),
      W = new Float32Array(N * N);
    const L = [4, 8, 16, 32, 64].map((s, i) => [s, lattice(s, 11 + i), 0.5 ** i]);
    const pts = [
      [6, 71],
      [12, 72],
      [24, 73],
    ].map(([s, seed]) => {
      const r = rng(seed);
      return { s, p: Array.from({ length: s * s }, () => [r(), r()]) };
    });
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let v = 0;
        for (const [s, f, a] of L) v += f((x / N) * s, (y / N) * s) * a;
        R[y * N + x] = v;
        let w = 0,
          amp = 1;
        for (const { s, p } of pts) {
          const X = (x / N) * s,
            Y = (y / N) * s,
            xi = Math.floor(X),
            yi = Math.floor(Y);
          let d = 9;
          for (let j = -1; j < 2; j++)
            for (let i = -1; i < 2; i++) {
              const q = p[((yi + j + s) % s) * s + ((xi + i + s) % s)],
                dx = xi + i + q[0] - X,
                dy = yi + j + q[1] - Y;
              d = Math.min(d, dx * dx + dy * dy);
            }
          w += (1 - Math.sqrt(d)) * amp;
          amp *= 0.5;
        }
        W[y * N + x] = w;
      }
    normalise(R);
    normalise(W);
    const S = strokes(N, 5, { n: 1500, len: [14, 46], wid: [2.5, 8], ang: 0.5, spread: 0.5, alpha: 0.3 });
    const wn = rng(99),
      d = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      d[i * 4] = R[i] * 255;
      d[i * 4 + 1] = W[i] * 255;
      d[i * 4 + 2] = S[i] * 255;
      d[i * 4 + 3] = wn() * 255;
    }
    const t = new THREE.DataTexture(d, N, N);
    return tile(t);
  });
function tile(t, aniso = 4) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}
const cv = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  return [c, x];
};
/** draw f at every wrapped position that can touch the tile */
const wrap = (x, N, px, py, rad, f) => {
  for (let j = -1; j < 2; j++)
    for (let i = -1; i < 2; i++) {
      const X = px + i * N,
        Y = py + j * N;
      if (X < -rad || X > N + rad || Y < -rad || Y > N + rad) continue;
      x.save();
      x.translate(X, Y);
      f(x);
      x.restore();
    }
};
const grey = v => {
  const g = Math.max(0, Math.min(255, (v * 255) | 0));
  return `rgb(${g},${g},${g})`;
};
const lum = (x, N) => {
  const d = x.getImageData(0, 0, N, N).data,
    f = new Float32Array(N * N);
  for (let i = 0; i < f.length; i++) f[i] = d[i * 4] / 255;
  return f;
};
function strokes(N, seed, { n, len, wid, ang, spread, alpha, base = 0.5 }) {
  const [, x] = cv(N),
    r = rng(seed);
  x.fillStyle = grey(base);
  x.fillRect(0, 0, N, N);
  for (let i = 0; i < n; i++) {
    const l = r.range(...len),
      w = r.range(...wid),
      a = ang + r.range(-spread, spread),
      b = r.range(-0.3, 0.3) * l;
    const v = r();
    wrap(x, N, r() * N, r() * N, l, c => {
      c.rotate(a);
      c.globalAlpha = alpha;
      c.fillStyle = grey(v);
      c.beginPath();
      c.moveTo(-l / 2, 0);
      c.quadraticCurveTo(0, b - w, l / 2, 0);
      c.quadraticCurveTo(0, b + w, -l / 2, 0);
      c.fill();
    });
  }
  return normalise(lum(x, N));
}

/** 512 tile of painted TONE maps (0 dark .. 1 light) : R grass, G dirt, B rock, A sand/snow. Colour ramps are applied in the shader. */
export const terrainTones = () =>
  once('tones', () => {
    const N = 512,
      ch = [];
    {
      // grass: overlapping tufts of leaf strokes, dark roots to light tips
      const [, x] = cv(N),
        r = rng(21);
      x.fillStyle = grey(0.34);
      x.fillRect(0, 0, N, N);
      for (let i = 0; i < 1500; i++) {
        const k = i / 1500,
          v = 0.22 + k * 0.5 + r.range(-0.1, 0.16),
          n = r.int(3, 5),
          L = r.range(16, 34);
        wrap(x, N, r() * N, r() * N, 40, c => {
          for (let j = 0; j < n; j++) {
            const a = -Math.PI / 2 + (j - (n - 1) / 2) * 0.38 + r.range(-0.12, 0.12),
              l = L * (1 - Math.abs(j - (n - 1) / 2) * 0.16),
              w = l * 0.15,
              ex = Math.cos(a) * l,
              ey = Math.sin(a) * l;
            const g = c.createLinearGradient(0, 0, ex, ey);
            g.addColorStop(0, grey(v * 0.62));
            g.addColorStop(1, grey(v + 0.1));
            c.fillStyle = g;
            c.globalAlpha = 0.8;
            c.beginPath();
            c.moveTo(0, 0);
            c.quadraticCurveTo(ex * 0.5 - (ey / l) * w, ey * 0.5 + (ex / l) * w, ex, ey);
            c.quadraticCurveTo(ex * 0.5 + (ey / l) * w, ey * 0.5 - (ex / l) * w, 0, 0);
            c.fill();
          }
        });
      }
      ch.push(lum(x, N));
    }
    {
      // dirt: soft trodden blotches, chunky pebbles with a lit top edge
      const [, x] = cv(N),
        r = rng(22);
      x.fillStyle = grey(0.5);
      x.fillRect(0, 0, N, N);
      for (let i = 0; i < 520; i++) {
        const R = r.range(14, 60),
          v = r.range(0.32, 0.68);
        wrap(x, N, r() * N, r() * N, R, c => {
          c.rotate(r.range(-0.4, 0.4));
          c.scale(1.7, 0.8);
          c.globalAlpha = 0.16;
          c.fillStyle = grey(v);
          c.beginPath();
          c.arc(0, 0, R * 0.58, 0, 7);
          c.fill();
        });
      }
      for (let i = 0; i < 120; i++) {
        const R = r.range(2.5, 10) * (r() < 0.2 ? 1.5 : 1),
          v = r.range(0.62, 0.86),
          a = r() * 3;
        const P = Array.from({ length: 7 }, (_, k) => {
          const t = (k / 7) * 6.283;
          const q = R * r.range(0.8, 1.08);
          return [Math.cos(t) * q * 1.2, Math.sin(t) * q * 0.85];
        });
        const blob = (c, s, ox, oy) => {
          c.beginPath();
          P.forEach(([X, Y], k) => {
            const [X2, Y2] = P[(k + 1) % 7];
            const mx = ((X + X2) / 2) * s + ox,
              my = ((Y + Y2) / 2) * s + oy;
            k ? c.quadraticCurveTo(X * s + ox, Y * s + oy, mx, my) : c.moveTo(mx, my);
          });
          c.closePath();
          c.fill();
        };
        wrap(x, N, r() * N, r() * N, R * 2, c => {
          c.rotate(Math.sin(a) * 0.4);
          c.globalAlpha = 0.32;
          c.fillStyle = grey(0.26);
          blob(c, 1.08, 0, R * 0.26);
          c.globalAlpha = 1;
          c.fillStyle = grey(v * 0.82);
          blob(c, 1, 0, 0);
          c.fillStyle = grey(v + 0.14);
          blob(c, 0.74, -R * 0.06, -R * 0.18);
        });
      }
      ch.push(lum(x, N));
    }
    {
      // rock: chiselled facets with bright chipped edges and dark cracks
      const [, x] = cv(N),
        r = rng(23),
        M = 7,
        P = [];
      for (let j = 0; j < M; j++)
        for (let i = 0; i < M; i++)
          P.push([
            ((i + r.range(0.12, 0.88)) / M) * N,
            ((j + r.range(0.12, 0.88)) / M) * N,
            r.range(0.36, 0.66),
            r.range(-1, 1),
            r.range(-1, 1),
          ]);
      const im = x.createImageData(N, N),
        nz = lattice(32, 5),
        nz2 = lattice(64, 6);
      for (let y = 0; y < N; y++)
        for (let X = 0; X < N; X++) {
          const wx = X + (nz(X / 16, y / 16) - 0.5) * 26,
            wy = y + (nz(X / 16 + 9, y / 16 + 3) - 0.5) * 26;
          let d1 = 1e9,
            d2 = 1e9,
            b = null,
            bx = 0,
            by = 0;
          for (const p of P) {
            let dx = wx - p[0],
              dy = wy - p[1];
            dx -= Math.round(dx / N) * N;
            dy -= Math.round(dy / N) * N;
            const d = Math.hypot(dx * 0.8, dy * 1.25);
            if (d < d1) {
              d2 = d1;
              d1 = d;
              b = p;
              bx = dx;
              by = dy;
            } else if (d < d2) d2 = d;
          }
          const e = d2 - d1;
          let v = b[2] + ((bx * b[3] + by * b[4]) / N) * 1.1 - (by / N) * 0.9 + (nz2(X / 8, y / 8) - 0.5) * 0.12;
          if (e < 5) v *= 0.66 + 0.068 * e;
          else if (e < 13 && by < 6) v += ((13 - e) / 8) * 0.17;
          const o = (y * N + X) * 4;
          im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.max(0, Math.min(255, v * 255));
          im.data[o + 3] = 255;
        }
      x.putImageData(im, 0, 0);
      for (let i = 0; i < 420; i++) {
        const l = r.range(10, 40),
          v = r() < 0.5 ? 0.85 : 0.2,
          a = r.range(-0.5, 0.5) + (r() < 0.3 ? 1.4 : 0);
        wrap(x, N, r() * N, r() * N, l, c => {
          c.rotate(a);
          c.globalAlpha = 0.1;
          c.fillStyle = grey(v);
          c.fillRect(-l / 2, -1.6, l, r.range(2, 5));
        });
      }
      ch.push(lum(x, N));
    }
    {
      // sand / snow: soft wind ripples
      const nz = lattice(8, 7),
        nz2 = lattice(32, 8),
        f = new Float32Array(N * N);
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const w = nz(x / 64, y / 64) * 5;
          f[y * N + x] =
            0.5 +
            0.2 * Math.pow(0.5 + 0.5 * Math.sin(((y / N) * 14 + w * 0.55) * 6.283), 1.6) -
            0.1 +
            (nz2(x / 16, y / 16) - 0.5) * 0.26;
        }
      ch.push(f);
    }
    const d = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++)
      for (let c = 0; c < 4; c++) d[i * 4 + c] = Math.max(0, Math.min(255, ch[c][i] * 255));
    return tile(new THREE.DataTexture(d, N, N), 8);
  });

/** Leaf-card atlas (2x2 of 256): broadleaf, blossom, pine, small round. RGB = tone (R) + hue pick (G), A = mask. */
export const leafAtlas = () =>
  once('leaf', () => {
    const S = 256,
      [, x] = cv(S * 2),
      r = rng(31);
    x.clearRect(0, 0, S * 2, S * 2);
    const col = (tone, hue) => `rgb(${Math.max(0, Math.min(255, tone * 255)) | 0},${(hue * 255) | 0},0)`;
    const leaf = (px, py, a, l, w, tone, hue, notch = 0) => {
      x.save();
      x.translate(px, py);
      x.rotate(a);
      const g = x.createLinearGradient(0, 0, l, 0);
      g.addColorStop(0, col(tone * 0.6, hue));
      g.addColorStop(1, col(tone + 0.12, hue));
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(0, 0);
      x.bezierCurveTo(l * 0.25, -w, l * 0.7, -w * 0.9, l, notch ? -w * 0.3 : 0);
      if (notch) x.lineTo(l * 0.86, 0);
      if (notch) x.lineTo(l, w * 0.3);
      x.bezierCurveTo(l * 0.7, w * 0.9, l * 0.25, w, 0, 0);
      x.fill();
      x.globalAlpha = 0.28;
      x.strokeStyle = col(tone + 0.3, hue);
      x.lineWidth = 1.6;
      x.beginPath();
      x.moveTo(l * 0.1, 0);
      x.lineTo(l * 0.85, 0);
      x.stroke();
      x.restore();
    };
    const disc = (cx, cy, n, R, f) => {
      const it = [];
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283,
          d = Math.sqrt(r()) * R;
        it.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d, a, d / R]);
      }
      it.sort((p, q) => q[3] - p[3]);
      it.forEach((p, i) => f(p, i / n));
    };
    disc(128, 128, 78, 78, ([X, Y, a], k) =>
      leaf(X, Y, a + r.range(-0.7, 0.7), r.range(34, 50), r.range(10, 15), 0.42 + k * 0.32 + r.range(-0.1, 0.1), r()),
    ); // broadleaf
    disc(384, 128, 60, 86, ([X, Y, a], k) => {
      const R = r.range(13, 19),
        t = 0.5 + k * 0.3 + r.range(-0.1, 0.1),
        h = r(),
        rot = r() * 6;
      for (let i = 0; i < 5; i++) leaf(X, Y, rot + i * 1.2566, R * 1.25, R * 0.62, t, h, 1);
      x.fillStyle = col(0.95, 1);
      x.beginPath();
      x.arc(X, Y, R * 0.2, 0, 7);
      x.fill();
    }); // blossom
    {
      const cx = 128,
        cy = 384;
      for (let i = 0; i < 230; i++) {
        const k = i / 230,
          a = r.range(-0.95, 0.95) + Math.PI / 2,
          d = r.range(0, 62);
        const X = cx + Math.cos(a) * d * 1.15,
          Y = cy - 66 + Math.sin(a) * d * 1.3;
        leaf(
          X,
          Y,
          a + r.range(-0.32, 0.32),
          r.range(38, 62),
          r.range(3.5, 6),
          0.36 + k * 0.34 + r.range(-0.12, 0.1),
          r(),
        );
      }
    } // pine bough, hanging
    disc(384, 384, 120, 88, ([X, Y, a], k) =>
      leaf(X, Y, a + r.range(-1, 1), r.range(20, 30), r.range(8, 12), 0.46 + k * 0.32 + r.range(-0.12, 0.1), r()),
    ); // birch
    const im = x.getImageData(0, 0, S * 2, S * 2),
      d = im.data; // bleed colour under the mask so mip-mapped edges stay clean
    for (let i = 0; i < d.length; i += 4)
      if (d[i + 3] < 8) {
        d[i] = 120;
        d[i + 1] = 128;
      }
    const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), S * 2, S * 2);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    t.flipY = false;
    return t;
  });

/** soft round sprite with painterly edge, for mist */
export const puffTexture = () =>
  once('puff', () => {
    const [c, x] = cv(128),
      r = rng(41);
    x.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.283,
        d = r() * 30,
        R = r.range(14, 30),
        X = 64 + Math.cos(a) * d,
        Y = 64 + Math.sin(a) * d,
        g = x.createRadialGradient(X, Y, 0, X, Y, R);
      g.addColorStop(0, 'rgba(255,255,255,.3)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c);
    return t;
  });
