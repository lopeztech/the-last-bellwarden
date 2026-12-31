// Vegetation: placed by hand where composition matters, scattered by rule elsewhere. Everything samples the same islands as physics.
import * as THREE from 'three';
import { rng } from '../../core/ctx.js';
import { noise2 } from './util.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function plantAll(zone, { createGrass, createTrees, createPlants }) {
  const { village: vil, meadow: mea } = zone,
    R = rng(2024),
    look = { g: 0, p: 0, n: new THREE.Vector3() },
    out = [];
  // keep-out discs in a hash grid
  const cell = 6,
    grid = new Map();
  for (const k of zone.keepOut)
    for (let i = Math.floor((k[0] - k[2]) / cell); i <= Math.floor((k[0] + k[2]) / cell); i++)
      for (let j = Math.floor((k[1] - k[2]) / cell); j <= Math.floor((k[1] + k[2]) / cell); j++) {
        const q = i + ',' + j;
        if (!grid.has(q)) grid.set(q, []);
        grid.get(q).push(k);
      }
  const blocked = (x, z, m = 0) => {
    const l = grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell));
    if (l) for (const k of l) if ((x - k[0]) ** 2 + (z - k[1]) ** 2 < (k[2] + m) ** 2) return true;
    return false;
  };
  zone.blocked = blocked;
  const free = (isl, x, z, m = 0.6, g = 0.75) =>
    isl.edge(x, z) < 0.94 && !blocked(x, z, m) && isl.look(x, z, look).g > g && look.n.y > 0.86;
  const T = { oak: [], blossom: [], birch: [], pine: [], dead: [] },
    tree = (kind, isl, x, z, s = 1, tint) => {
      const y = isl.y(x, z);
      if (y === null) return;
      T[kind].push({ pos: V(x, y - 0.12, z), scale: s, yaw: R() * 6.28, tint });
      zone.keepOut.push([x, z, 0.7 * s]);
    };
  // village: a few big anchors, blossom by Bram's door, pines on the high terrace
  for (const [k, x, z, s] of [
    ['blossom', 6.6, 27.6, 1.05],
    ['blossom', -5.4, 14.2 + 9.6, 0.85],
    ['oak', 25.4, 16.6, 1.15],
    ['oak', -27.6, 14.6, 1.1],
    ['blossom', -14.6, 5.4, 0.95],
    ['birch', -19.4, -9.6, 1],
    ['birch', -18.3, 6.4, 0.9],
    ['pine', -23.4, -23.6, 1.15],
    ['pine', -6, -31.8, 1],
    ['pine', 14, -31.2, 1.05],
    ['pine', 3.8, -32.6, 0.85],
    ['pine', -9.6, -31.7, 0.8],
    ['oak', 25.6, -4.2, 1],
    ['blossom', 12.9, -24.6 + 1, 0.8],
    ['birch', 12.6, 28.6, 0.95],
    ['birch', -28.4, 18.4, 0.85],
  ])
    tree(k, vil, x, z, s);
  // meadow: the grove
  for (const [x, z, s] of [
    [130, -7, 1.25],
    [136.4, -4, 1.05],
    [143, -4.4, 1.2],
    [148, -12.6, 1.1],
    [143.6, -18, 1.3],
    [136, -20.4, 1.15],
    [129.4, -15.4, 1],
    [139, -12, 1.55],
    [133.4, -26, 1.05],
    [146.6, -23.6, 0.95],
    [126.4, -10.4, 0.85],
    [149.6, -4, 0.9],
  ])
    tree('blossom', mea, x, z, s);
  for (const [k, x, z, s] of [
    ['oak', 68.6, -12.6, 1.35],
    ['oak', 74.6, 11.8, 1.1],
    ['birch', 90.4, -8.8, 1.1],
    ['birch', 92.2, -10.8, 0.9],
    ['birch', 88.2, -11.2, 1],
    ['oak', 83.4, 13.6, 1.25],
    ['birch', 107, 17.8, 1],
    ['oak', 111, 28.6, 1.2],
    ['birch', 108.8, 26.4, 0.85],
    ['oak', 134, 18, 1.1],
    ['birch', 150.6, 10, 1],
    ['pine', 75.4, -20.6, 1.2],
    ['pine', 78.6, -24.4, 1.4],
    ['pine', 82.4, -19.6, 1],
    ['pine', 86.6, -25.6, 1.15],
    ['pine', 91.2, -23.8, 0.9],
    ['pine', 73, -16.8, 0.9],
    ['pine', 125.6, -37, 0.9],
    ['pine', 109.8, -40.6, 1],
    ['oak', 122.4, 1.4, 0.9],
    ['birch', 76.8, 30.6, 0.85],
    ['oak', 84, 42.4, 1],
    ['pine', 116.4, 45.6, 1.1],
    ['pine', 119, 42.4, 0.9],
    ['dead', 118.6, 36.6, 1.1],
    ['dead', 135.6, 25, 1.15],
    ['dead', 141.4, 28.6, 1],
  ])
    tree(k, mea, x, z, s);
  for (const t of zone.decor.trees) T[t.kind].push(t);
  for (const [k, l] of Object.entries(T))
    if (l.length) {
      const t = createTrees(k, l);
      out.push(t);
      zone.root.add(t);
      for (const c of t.trunks ?? [])
        zone.physics.addCylinder(V(c.pos.x, c.pos.y + (c.height ?? 4) / 2, c.pos.z), c.radius ?? 0.4, c.height ?? 4, 7);
    }
  // undergrowth
  const Pk = { bush: [], fern: [], flower: [], mushroom: [], reed: [], vine: [] };
  const put = (k, isl, x, z, s) => {
    const y = isl.y(x, z);
    if (y !== null) Pk[k].push({ pos: V(x, y - 0.04, z), scale: s, yaw: R() * 6.28 });
  };
  for (const t of [...T.oak, ...T.birch, ...T.pine, ...T.blossom]) {
    const isl = t.pos.x < 48 ? vil : t.pos.x > 56 ? mea : null;
    if (!isl || isl.y(t.pos.x, t.pos.z) === null) continue;
    const n = R.int(2, 4);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28,
        d = R.range(1.1, 2.6) * t.scale,
        x = t.pos.x + Math.cos(a) * d,
        z = t.pos.z + Math.sin(a) * d;
      if (free(isl, x, z, 0.3, 0.6)) put(R.pick(['fern', 'bush', 'mushroom', 'fern']), isl, x, z, R.range(0.7, 1.15));
    }
  }
  const scatter = (isl, k, n, rmin, rmax, clump = 1) => {
    let made = 0,
      guard = 0;
    while (made < n && guard++ < n * 14) {
      const a = R() * 6.283,
        r = Math.sqrt(R()) * isl.R(a) * 0.93,
        x = isl.cx + Math.cos(a) * r,
        z = isl.cz + Math.sin(a) * r;
      if (k === 'flower' && noise2(x * 0.1, z * 0.1, 61) < 0.05) continue;
      for (let c = 0; c < clump; c++) {
        const x2 = x + R.range(-1.3, 1.3),
          z2 = z + R.range(-1.3, 1.3);
        if (free(isl, x2, z2, 0.35, 0.8)) {
          put(k, isl, x2, z2, R.range(rmin, rmax));
          made++;
        }
      }
    }
  };
  scatter(vil, 'bush', 36, 0.7, 1.2);
  scatter(vil, 'flower', 130, 0.8, 1.25, 5);
  scatter(mea, 'bush', 64, 0.7, 1.35, 2);
  scatter(mea, 'flower', 420, 0.8, 1.3, 7);
  scatter(mea, 'fern', 60, 0.8, 1.2, 2);
  {
    const p = { x: 96, z: 28, r: 8.9 };
    for (let i = 0; i < 54; i++) {
      const a = R() * 6.283;
      if (
        Math.abs(Math.atan2(Math.sin(a - 2.68), Math.cos(a - 2.68))) < 0.5 ||
        Math.abs(Math.atan2(Math.sin(a + 1.75), Math.cos(a + 1.75))) < 0.45
      )
        continue;
      const r = p.r + R.range(-0.7, 0.9);
      put('reed', mea, p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, R.range(0.8, 1.3));
    }
  }
  for (const q of zone.decor.plants) Pk[q.kind].push(q);
  // creepers over the island rims, thickest where paths come near the edge
  for (const isl of [vil, mea])
    for (let i = 0; i < 70; i++) {
      const u = Math.floor(R() * isl.segs),
        r = isl.rim[u],
        a = (u / isl.segs) * 6.283;
      Pk.vine.push({
        pos: V(r[0] + Math.cos(a) * 0.12, r[1] + 1.1, r[2] + Math.sin(a) * 0.12),
        yaw: Math.PI / 2 - a,
        scale: R.range(1.1, 2.3),
      });
    }
  for (const [k, l] of Object.entries(Pk))
    if (l.length) {
      const p = createPlants(k, l, { shadow: k === 'bush' });
      out.push(p);
      zone.root.add(p);
    }
  // grass over everything green, islets included
  const isles = [
      { isl: vil, w: 4000 * 0.8 },
      { isl: mea, w: 7600 },
      ...(zone.extraIslands ?? []).map(isl => ({ isl, w: isl.rad[0] ** 2 * 3.1 })),
    ],
    small = zone.islets,
    sw = small.map(s => s.r * s.r * 3.1);
  const tot = isles.reduce((a, b) => a + b.w, 0),
    st = sw.reduce((a, b) => a + b, 0);
  const sample = r => {
    let q = r() * (tot + st);
    for (const { isl, w } of isles) {
      if (q > w) {
        q -= w;
        continue;
      }
      const a = r() * 6.283,
        d = Math.sqrt(r()) * isl.polar(isl.cx + Math.cos(a), isl.cz + Math.sin(a)).R * 0.985,
        x = isl.cx + Math.cos(a) * d,
        z = isl.cz + Math.sin(a) * d;
      if (blocked(x, z, -0.15)) return null;
      isl.look(x, z, look);
      if (look.g < 0.42 || look.n.y < 0.72) return null;
      const y = isl.y(x, z);
      return y === null ? null : { x, y: y - 0.03, z, normal: look.n, density: Math.min(1, (look.g - 0.3) * 1.5) };
    }
    for (let i = 0; i < small.length; i++) {
      if (q > sw[i]) {
        q -= sw[i];
        continue;
      }
      const s = small[i],
        a = r() * 6.283,
        d = Math.sqrt(r()) * s.r * 0.92;
      look.n.set(0, 1, 0);
      return {
        x: s.pos.x + Math.cos(a) * d,
        y: s.pos.y - 0.03,
        z: s.pos.z + Math.sin(a) * d,
        normal: look.n,
        density: 0.9,
      };
    }
    return null;
  };
  const grass = createGrass({ sample, count: 90000, height: 0.62, flowers: 0.02 });
  zone.grass = grass;
  zone.root.add(grass);
  out.push(grass);
  zone.onUpdate(dt => {
    for (const o of out) o.update?.(dt);
  });
  return out;
}
