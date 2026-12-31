// Custom architecture for the overworld, all vertex-painted: bell tower, great bell, stairs, bridge, plaza paving, bunting, colossus pillar, arch, doors.
import * as THREE from 'three';
import { rng } from '../../core/ctx.js';
import { tint, at, block, merge, noise2, clamp, lerp } from './util.js';
export const C = {
  stone: 0x8f93a8,
  stoneHi: 0xc3bfca,
  stoneLo: 0x62667f,
  dark: 0x3d4058,
  warm: 0xcbb79d,
  wood: 0x7c4526,
  woodHi: 0xb8763f,
  brass: 0xc98a2b,
  brassHi: 0xffd77a,
  blue: 0x1f5fb8,
  blueHi: 0x58b4ee,
  red: 0xd2433d,
  cream: 0xf6e7c4,
  bronze: 0x7d4f2a,
  bronzeHi: 0xd79a4a,
  verd: 0x3f9d8a,
  violet: 0x7b4bd6,
  cyan: 0x5fe3e0,
  green: 0x5fa53a,
};
const lathe = (pts, seg, phase = 0) =>
  new THREE.LatheGeometry(
    pts.map(p => new THREE.Vector2(p[0], p[1])),
    seg,
    phase,
  );
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** arch panel: width w, height h, opening ow with a round head springing at oh. Origin bottom centre, depth centred on z */
export function archPanel(w, h, ow, oh, d) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0)
    .lineTo(-ow / 2, 0)
    .lineTo(-ow / 2, oh);
  s.absarc(0, oh, ow / 2, Math.PI, 0, true);
  s.lineTo(ow / 2, 0)
    .lineTo(w / 2, 0)
    .lineTo(w / 2, h)
    .lineTo(-w / 2, h)
    .closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 9 });
  g.translate(0, 0, -d / 2);
  return g;
}
/** ring of voussoir blocks around an arch head */
export function voussoirs(r, d, n, size, lo, hi, seed = 1) {
  const gs = [];
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * (i + 0.5)) / n,
      l = ((Math.PI * r) / n) * 0.92,
      key = i === (n - 1) / 2;
    const g = block(size * (key ? 1.35 : R.range(0.9, 1.08)), l * 1.05, d * (key ? 1.25 : 1), 0.06);
    gs.push(
      tint(at(g, Math.cos(a) * (r + size * 0.4), Math.sin(a) * (r + size * 0.4), 0, 0, 0, a), lo, hi, {
        seed: seed + i,
        vary: 0.1,
      }),
    );
  }
  return gs;
}
export const stoneBlock = (w, h, d, x, y, z, ry = 0, lo = C.stone, hi = C.stoneHi, seed = 1, bev = 0.08) =>
  tint(at(block(w, h, d, bev), x, y, z, ry), lo, hi, { seed, vary: 0.1 });
export const timber = (w, h, d, x, y, z, ry = 0, rx = 0, rz = 0, seed = 1) =>
  tint(at(block(w, h, d, 0.05), x, y, z, ry, rx, rz), C.wood, C.woodHi, { seed, vary: 0.12 });

/** The great bell: cracked bronze with verdigris. Origin at the crown (top). size = lip diameter */
export function greatBell(size) {
  const k = size / 2;
  const prof = [
    [0.0, 0],
    [0.34, -0.01],
    [0.5, -0.1],
    [0.56, -0.26],
    [0.6, -0.62],
    [0.66, -1.0],
    [0.76, -1.32],
    [0.9, -1.56],
    [1.0, -1.68],
    [1.0, -1.78],
    [0.9, -1.78],
    [0.8, -1.62],
    [0.62, -1.2],
    [0.52, -0.6],
    [0.4, -0.25],
    [0, -0.2],
  ]
    .map(p => [p[0] * k, p[1] * k])
    .reverse(); // wound so faces point out
  const body = tint(lathe(prof, 28), C.verd, C.bronzeHi, { flat: false, vary: 0 });
  const p = body.attributes.position,
    c = body.attributes.color,
    a = new THREE.Color(C.bronze),
    b = new THREE.Color(C.bronzeHi),
    v = new THREE.Color(C.verd),
    t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = -p.getY(i) / k,
      an = Math.atan2(p.getZ(i), p.getX(i));
    const n = noise2(an * 2.2 + 7, y * 3, 5) * 0.5 + noise2(an * 6, y * 8, 8) * 0.3;
    t.copy(a).lerp(b, clamp(0.55 + Math.sin(y * 4) * 0.2 + n * 0.5));
    t.lerp(v, clamp((y > 0.9 ? 0.25 : 0) + n * 1.1 - 0.12));
    if (Math.hypot(p.getX(i), p.getZ(i)) < 0.57 * k && y > 0.3) t.multiplyScalar(0.35);
    c.setXYZ(i, t.r, t.g, t.b);
  }
  const gs = [body];
  for (const [r, y, w] of [
    [0.575, -0.36, 0.035],
    [0.64, -0.92, 0.03],
    [0.665, -1.02, 0.02],
    [0.95, -1.6, 0.035],
  ])
    gs.push(
      tint(at(new THREE.TorusGeometry(r * k, w * k, 5, 36), 0, y * k, 0, 0, Math.PI / 2), C.brass, C.brassHi, {
        flat: false,
      }),
    );
  for (let i = 0; i < 4; i++) {
    const an = (i * Math.PI) / 2 + Math.PI / 4;
    gs.push(
      tint(
        at(
          new THREE.TorusGeometry(0.13 * k, 0.045 * k, 5, 10),
          Math.cos(an) * 0.17 * k,
          0.08 * k,
          Math.sin(an) * 0.17 * k,
          -an,
        ),
        C.brass,
        C.brassHi,
        { flat: false },
      ),
    );
  }
  gs.push(
    tint(
      at(
        lathe(
          [
            [0, 0],
            [0.03, 0],
            [0.03, -1.35],
            [0.12, -1.5],
            [0.16, -1.66],
            [0.12, -1.82],
            [0, -1.9],
          ]
            .map(q => [q[0] * k, q[1] * k])
            .reverse(),
          10,
        ),
        0.1 * k,
        -0.2 * k,
        0,
        0,
        0,
        0.1,
      ),
      C.dark,
      C.stoneLo,
      { flat: false },
    ),
  );
  // the crack: a jagged wedge from the lip, drawn on two sides
  const cracks = [],
    inner = [];
  const rad = y => {
    for (let i = prof.length - 1; i > 0; i--) {
      const [r0, y0] = prof[i],
        [r1, y1] = prof[i - 1];
      if (y <= y0 + 1e-6 && y >= y1) return lerp(r0, r1, (y0 - y) / Math.max(1e-6, y0 - y1));
    }
    return k;
  };
  for (const [a0, len, w0] of [
    [Math.PI / 2 + 0.12, 1.42, 0.16],
    [-0.25, 1.0, 0.11],
    [-Math.PI / 2 - 0.3, 0.8, 0.09],
  ]) {
    const L = [],
      N = 11;
    let zig = 0;
    for (let i = 0; i <= N; i++) {
      const t2 = i / N,
        y = (-1.76 + t2 * len) * k;
      zig += (i % 2 ? 1 : -1) * 0.075 * (1 - t2 * 0.4);
      const w = w0 * (1 - t2) + 0.004,
        r = rad(Math.min(-0.02 * k, y)) + 0.03 * k;
      L.push([a0 + zig - w, a0 + zig + w, y, r]);
    }
    for (const [arr, grow, off] of [
      [cracks, 1, 0],
      [inner, 0.45, 0.012 * k],
    ])
      for (let i = 0; i < N; i++) {
        const [l0, r0, y0, q0] = L[i],
          [l1, r1, y1, q1] = L[i + 1];
        const m0 = (l0 + r0) / 2,
          m1 = (l1 + r1) / 2,
          P = (an, m, y, q) => {
            const a2 = m + (an - m) * grow;
            return [Math.cos(a2) * (q + off), y, Math.sin(a2) * (q + off)];
          };
        const A = P(l0, m0, y0, q0),
          B = P(r0, m0, y0, q0),
          D = P(l1, m1, y1, q1),
          E = P(r1, m1, y1, q1);
        arr.push(...A, ...D, ...B, ...B, ...D, ...E);
      }
  }
  const mk = arr => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    g.computeVertexNormals();
    return g;
  };
  gs.push(tint(mk(cracks), 0x1a1420, 0x2a1d22, { vary: 0 }));
  return { bell: merge(gs), crack: mk(inner), height: 1.9 * k };
}

const SHAFT = 0.7;
/** Hearthmere bell tower. Origin at plaza level. Returns painted geometry list + anchors */
export function bellTower() {
  const gs = [],
    glass = [],
    add = g => gs.push(g),
    R = rng(7);
  const oct = Math.PI / 8;
  add(
    tint(
      lathe(
        [
          [0, 1.35],
          [5.3, 1.35],
          [5.45, 1.2],
          [5.45, 0.9],
          [6.2, 0.9],
          [6.35, 0.75],
          [6.35, 0.45],
          [7.1, 0.45],
          [7.25, 0.3],
          [7.25, -1],
        ].reverse(),
        8,
        oct,
      ),
      C.stoneLo,
      C.stoneHi,
      { vary: 0.05 },
    ),
  );
  add(
    tint(
      lathe(
        [
          [3.05, 15.2],
          [3.3, 9],
          [3.75, 4.2],
          [4.6, 2.2],
          [4.75, 1.2],
        ].reverse(),
        8,
        oct,
      ),
      C.stone,
      C.stoneHi,
      { vary: 0.05, seed: 3 },
    ),
  );
  for (const [y, r, h] of [
    [4.3, 4.05, 0.5],
    [9.2, 3.6, 0.55],
    [14.3, 3.45, 0.5],
  ])
    add(
      tint(
        lathe(
          [
            [r - 0.5, y + h],
            [r - 0.06, y + h],
            [r + 0.06, y + h - 0.12],
            [r + 0.06, y + 0.12],
            [r - 0.06, y],
            [r - 0.5, y],
          ].reverse(),
          8,
          oct,
        ),
        C.warm,
        C.cream,
        { seed: y },
      ),
    );
  for (let e = 0; e < 8; e++) {
    const a = (e * Math.PI) / 4 + oct + (Math.PI / 8) * 0;
    for (let i = 0, y = 1.5; y < 14; i++) {
      const h = R.range(0.62, 0.95),
        r = y < 2.2 ? 4.7 : y < 4.2 ? lerp(4.6, 3.75, (y - 2.2) / 2) : lerp(3.75, 3.08, (y - 4.2) / 11);
      if ((y + h < 4.2 || y > 4.9) && (y + h < 9.1 || y > 9.8))
        add(
          tint(
            at(
              block(i % 2 ? 0.95 : 0.7, h * 0.93, i % 2 ? 0.7 : 0.95, 0.09),
              Math.cos(a) * (r - 0.16),
              y + h / 2,
              Math.sin(a) * (r - 0.16),
              -a,
            ),
            C.stone,
            C.stoneHi,
            { seed: e * 31 + i, vary: 0.16 },
          ),
        );
      y += h;
    }
  }
  // loose courses of brick on the faces
  for (let e = 0; e < 8; e++)
    for (let i = 0; i < 9; i++) {
      const a = (e * Math.PI) / 4,
        y = R.range(2.6, 13.4),
        r = (y < 4.2 ? lerp(4.6, 3.75, (y - 2.2) / 2) : lerp(3.75, 3.08, (y - 4.2) / 11)) * Math.cos(Math.PI / 8),
        off = R.range(-0.8, 0.8);
      if (Math.abs(off) < 0.55 && e % 2 === 0) continue;
      add(
        tint(
          at(
            block(0.16, R.range(0.24, 0.36), R.range(0.5, 0.95), 0.05),
            Math.cos(a) * (r + 0.02) - Math.sin(a) * off,
            y,
            Math.sin(a) * (r + 0.02) + Math.cos(a) * off,
            -a,
          ),
          C.stone,
          C.stoneHi,
          { seed: i + e * 9, vary: 0.22 },
        ),
      );
    }
  // door on +z with a brass bell emblem, slit windows glowing
  add(tint(at(archPanel(3.3, 4.1, 2, 2, 0.8), 0, 1.3, 4.3), C.warm, C.cream));
  gs.push(...voussoirs(1.05, 1, 9, 0.42, C.warm, C.cream, 4).map(g => at(g, 0, 3.3, 4.35)));
  add(timber(1.0, 3, 0.25, -0.5, 2.8, 4.25));
  add(timber(1.0, 3, 0.25, 0.5, 2.8, 4.25, 0, 0, 0, 5));
  for (const y of [2.1, 3.3]) add(tint(at(block(2, 0.16, 0.34, 0.04), 0, y, 4.27), C.dark, C.stoneLo));
  add(tint(at(new THREE.TorusGeometry(0.2, 0.05, 6, 12), 0.35, 2.7, 4.45), C.brass, C.brassHi, { flat: false }));
  for (const [a, y] of [
    [Math.PI / 2, 7.2],
    [0, 6.2],
    [Math.PI, 6.2],
    [Math.PI / 2, 11.9],
    [0, 11.2],
    [Math.PI, 11.2],
    [-Math.PI / 2, 11.9],
    [-Math.PI / 2, 6.4],
  ]) {
    const r = lerp(3.75, 3.08, (y - 4.2) / 11) * Math.cos(Math.PI / 8);
    const M = new THREE.Matrix4().makeRotationY(Math.PI / 2 - a).setPosition(Math.cos(a) * r, y - 0.9, Math.sin(a) * r);
    add(tint(archPanel(1.3, 2.2, 0.66, 1.2, 0.5), C.warm, C.cream).applyMatrix4(M));
    add(tint(at(block(1.6, 0.24, 0.7, 0.05), 0, 0, 0.05), C.stoneHi, C.cream).applyMatrix4(M));
    const w = new THREE.Shape();
    w.moveTo(-0.34, 0.05).lineTo(0.34, 0.05).lineTo(0.34, 1.2).absarc(0, 1.2, 0.34, 0, Math.PI, false);
    glass.push(at(new THREE.ShapeGeometry(w, 6), 0, 0, 0.06).applyMatrix4(M));
  }
  // corbelled belfry floor, square on octagon
  for (let i = 0; i < 4; i++) {
    const w = [3.6, 4.05, 4.5, 4.9][i];
    add(
      tint(
        at(block(w * 2, 0.5, w * 2, 0.12), 0, 14.95 + i * 0.46, 0),
        i === 3 ? C.warm : C.stone,
        i === 3 ? C.cream : C.stoneHi,
        { seed: i },
      ),
    );
  }
  for (let s = 0; s < 4; s++)
    for (let i = -3; i <= 3; i++) {
      const M = new THREE.Matrix4().makeRotationY((s * Math.PI) / 2);
      add(
        tint(at(block(0.5, 0.95, 0.9, 0.1), i * 1.3, 15.3, 4.35), C.stoneLo, C.stoneHi, {
          seed: s * 7 + i,
        }).applyMatrix4(M),
      );
    }
  const Y = 16.55,
    W = 8.2,
    H = 9.2; // belfry box: four open arches
  for (let s = 0; s < 4; s++) {
    const M = new THREE.Matrix4().makeRotationY((s * Math.PI) / 2);
    add(tint(at(archPanel(W, H, 5.9, 4.7, 0.95), 0, Y, W / 2 - 0.48), C.stone, C.stoneHi, { seed: s }).applyMatrix4(M));
    for (const g of voussoirs(2.95, 1.15, 13, 0.62, C.warm, C.cream, s + 11))
      add(at(g, 0, Y + 4.7, W / 2 - 0.48).applyMatrix4(M));
    for (const x of [-2.95, 2.95])
      add(
        tint(
          at(block(0.95, 0.4, 1.3, 0.08), x + Math.sign(x) * 0.2, Y + 4.6, W / 2 - 0.48),
          C.warm,
          C.cream,
        ).applyMatrix4(M),
      );
    for (const x of [-1, 1])
      for (let i = 0, y = Y; i < 9; i++) {
        const h = 0.98;
        add(
          tint(
            at(
              block(i % 2 ? 1.15 : 0.85, h * 0.95, i % 2 ? 0.85 : 1.15, 0.1),
              x * (W / 2 - 0.35),
              y + h / 2,
              W / 2 - 0.35,
            ),
            C.stone,
            C.stoneHi,
            { seed: s * 13 + i * 5 + x, vary: 0.15 },
          ).applyMatrix4(M),
        );
        y += h;
      }
    // low balustrade in each arch
    for (let i = -2; i <= 2; i++)
      add(
        tint(
          at(
            lathe(
              [
                [0.1, 0],
                [0.17, 0.1],
                [0.1, 0.3],
                [0.19, 0.6],
                [0.1, 0.85],
              ],
              6,
            ),
            i * 1.05,
            Y,
            W / 2 - 0.1,
          ),
          C.warm,
          C.cream,
        ).applyMatrix4(M),
      );
    add(tint(at(block(5.8, 0.22, 0.5, 0.05), 0, Y + 0.95, W / 2 - 0.1), C.warm, C.cream).applyMatrix4(M));
  }
  for (const [w, y, h, lo, hi] of [
    [4.55, Y + H + 0.2, 0.45, C.warm, C.cream],
    [4.95, Y + H + 0.55, 0.3, C.wood, C.woodHi],
  ])
    add(tint(at(block(w * 2, h, w * 2, 0.1), 0, y, 0), lo, hi));
  // flared tiled roof: overlapping courses
  const y0 = Y + H + 0.6,
    courses = 11,
    rh = 11.2,
    rr = t => (6.0 * Math.pow(1 - t, 1.55) + 0.35 * (1 - t)) * 1.35 + 0.22;
  for (let i = 0; i < courses; i++) {
    const t0 = i / courses,
      t1 = (i + 1) / courses,
      a = rr(t0),
      b = rr(t1) * 0.98,
      y = y0 + t0 * rh,
      yy = y0 + t1 * rh;
    const g = lathe(
      [
        [a * 0.8, y - 0.22],
        [a + 0.1, y - 0.2],
        [a + 0.1, y - 0.02],
        [b, yy],
      ],
      4,
      Math.PI / 4,
    );
    const c = tint(g, C.blue, C.blueHi, { vary: 0.02, seed: i });
    const p = c.attributes.position,
      q = c.attributes.color;
    for (let j = 0; j < p.count; j++) {
      const m = i % 2 ? 0.93 : 1.05;
      q.setXYZ(j, q.getX(j) * m, q.getY(j) * m, q.getZ(j) * m);
    }
    add(c);
  }
  for (let s = 0; s < 4; s++) {
    const a = Math.PI / 4 + (s * Math.PI) / 2;
    for (let i = 0; i < courses; i++) {
      const t0 = i / courses,
        t1 = (i + 1) / courses,
        A = V(Math.cos(a) * rr(t0), y0 + t0 * rh, Math.sin(a) * rr(t0)),
        B = V(Math.cos(a) * rr(t1), y0 + t1 * rh, Math.sin(a) * rr(t1)),
        d = B.clone().sub(A),
        L = d.length();
      const g = block(0.3, L * 1.05, 0.3, 0.06);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
      add(tint(at(g, (A.x + B.x) / 2, (A.y + B.y) / 2 + 0.06, (A.z + B.z) / 2), C.brass, C.brassHi, { seed: i }));
    }
  }
  for (let s = 0; s < 4; s++) {
    const M = new THREE.Matrix4().makeRotationY((s * Math.PI) / 2);
    const d = [
      tint(at(archPanel(1.7, 1.9, 0.9, 0.9, 0.5), 0, y0 + 1.6, 4.35), C.warm, C.cream),
      at(tint(at(block(0.24, 1.55, 1.5, 0.06), 0, 0, 0), C.blue, C.blueHi), -0.55, y0 + 3.75, 4.0, 0, 0, -0.85),
      at(tint(at(block(0.24, 1.55, 1.5, 0.06), 0, 0, 0), C.blue, C.blueHi), 0.55, y0 + 3.75, 4.0, 0, 0, 0.85),
    ];
    d.forEach(g => add(g.applyMatrix4(M)));
    glass.push(at(new THREE.CircleGeometry(0.44, 10), 0, y0 + 2.5, 4.42).applyMatrix4(M));
  }
  const yt = y0 + rh;
  add(
    tint(
      at(
        lathe(
          [
            [0.0, -0.3],
            [0.42, -0.3],
            [0.3, 0.1],
            [0.55, 0.35],
            [0.62, 0.7],
            [0.45, 1.05],
            [0.16, 1.25],
            [0.12, 2.6],
            [0.02, 3.4],
          ],
          8,
        ),
        0,
        yt,
        0,
      ),
      C.brass,
      C.brassHi,
      { flat: false },
    ),
  );
  for (const g of voussoirs(0.75, 0.14, 9, 0.16, C.brass, C.brassHi)) add(at(g, 0, yt + 1.6, 0));
  // headstock
  add(timber(7.6, 0.85, 0.85, 0, Y + 8.1, 0));
  add(timber(0.5, 1.5, 0.5, 0, Y + 8.4, 0));
  for (const x of [-1.2, 1.2]) add(tint(at(block(0.24, 1.05, 1.05, 0.05), x, Y + 8.1, 0), C.dark, C.stoneLo));
  // settle the proportions: a stockier shaft puts the bell where a hero at the foot of the stair can see it
  const sq = y => (y < 4.4 ? y : y < 14.6 ? 4.4 + (y - 4.4) * SHAFT : y - 10.2 * (1 - SHAFT));
  const st = merge(gs),
    gl = merge(glass);
  for (const g of [st, gl]) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, sq(p.getY(i)));
  }
  return { stone: st, glass: gl, bellPos: V(0, sq(Y + 7.6), 0), floorY: sq(Y - 0.1), top: sq(yt + 3.4), sq };
}

/** wedge-stone paving in rings. inner..outer radius. Top at y=0.06 */
export function paving(r0, r1, seed = 1, ringW = 1.25) {
  const R = rng(seed),
    gs = [];
  const n = Math.round((r1 - r0) / ringW),
    w = (r1 - r0) / n;
  const pal = [
    [0x8e8a98, 0xb6afb5],
    [0x9c948f, 0xcbbca8],
    [0x7f8296, 0xa4a5b8],
    [0xa79a8b, 0xd8c8ad],
  ];
  for (let i = 0; i < n; i++) {
    const a = r0 + i * w,
      b = a + w,
      cnt = Math.round(((a + b) * Math.PI) / 1.75),
      off = R() * 6;
    const accent = i === n - 1 || i === 1;
    for (let k = 0; k < cnt; k++) {
      if (i === n - 1 && R() < 0.06) continue;
      const g0 = 0.045,
        t0 = off + (k / cnt) * Math.PI * 2 + g0 / a,
        t1 = off + ((k + 1) / cnt) * Math.PI * 2 - g0 / a,
        ra = a + 0.05,
        rb = b - 0.05,
        y = 0.07 + R() * 0.05,
        m = 0.05;
      const P = (t, r, yy) => [Math.cos(t) * r, yy, Math.sin(t) * r];
      const A = P(t0, ra, 0),
        B = P(t1, ra, 0),
        D = P(t0, rb, 0),
        E = P(t1, rb, 0),
        dt = m / a,
        a2 = P(t0 + dt, ra + m, y),
        b2 = P(t1 - dt, ra + m, y),
        d2 = P(t0 + dt, rb - m, y),
        e2 = P(t1 - dt, rb - m, y);
      const v = [];
      const q = (p, r, s, u) => v.push(...p, ...r, ...s, ...p, ...s, ...u);
      q(a2, b2, e2, d2);
      q(A, B, b2, a2);
      q(B, E, e2, b2);
      q(E, D, d2, e2);
      q(D, A, a2, d2);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      const c = accent ? [0xb98f4f, 0xe7c27a] : R.pick(pal);
      gs.push(tint(g, c[0], c[1], { seed: k + i * 77, vary: 0.05 }));
    }
  }
  return merge(gs);
}
/** straight flight of chunky steps from (0,0,0) going +z and up by rise over run */
export function steps(width, run, rise, seed = 1, { cheeks = true } = {}) {
  const n = Math.max(2, Math.round(Math.abs(rise) / 0.34)),
    gs = [],
    R = rng(seed);
  for (let i = 0; i < n; i++) {
    const d = run / n,
      h = rise / n;
    let x = -width / 2;
    while (x < width / 2 - 0.2) {
      const w = Math.min(width / 2 - x, R.range(1.1, 2.1));
      gs.push(
        tint(
          at(block(w - 0.05, h + 0.8, d + 0.3, 0.07), x + w / 2, h * (i + 1) - (h + 0.8) / 2 + 0.02, d * (i + 0.5)),
          0x8c8a9c,
          i % 3 ? 0xc6bcb4 : 0xb9b3b8,
          { seed: seed + i * 9 + x * 3, vary: 0.12 },
        ),
      );
      x += w;
    }
  }
  if (cheeks)
    for (const s of [-1, 1]) {
      const m = Math.max(3, Math.round(run / 1.7));
      for (let i = 0; i < m; i++) {
        const t = (i + 0.5) / m;
        gs.push(
          tint(
            at(block(0.62, 1.5, (run / m) * 0.97, 0.1), s * (width / 2 + 0.32), rise * t + 0.02, run * t),
            C.stone,
            C.stoneHi,
            { seed: i * 3 + s, vary: 0.15 },
          ),
        );
      }
      for (const t of [0, 1]) {
        gs.push(
          tint(at(block(0.95, 2.2, 0.95, 0.12), s * (width / 2 + 0.34), rise * t + 0.35, run * t), C.stone, C.stoneHi, {
            seed: 9 + t,
          }),
        );
        gs.push(
          tint(at(block(1.2, 0.28, 1.2, 0.08), s * (width / 2 + 0.34), rise * t + 1.55, run * t), C.warm, C.cream),
        );
      }
    }
  return merge(gs);
}

/** stone bridge of floating arches along +x from 0 to len, deck top y=crown(x). returns {geo, deckY(t)} */
export function bridge(len, w, y0, y1, crest = 1.1) {
  const gs = [],
    R = rng(21),
    Y = t => lerp(y0, y1, t) + Math.sin(t * Math.PI) * crest;
  const n = Math.round(len / 1.1);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      sl = Math.atan2(Y((i + 1) / n) - Y(i / n), len / n);
    let z = -w / 2;
    let j = 0;
    while (z < w / 2 - 0.2) {
      const d = Math.min(w / 2 - z, R.range(1.1, 1.9));
      gs.push(
        tint(
          at(block((len / n) * 0.97, 0.5, d - 0.05, 0.07), len * t, Y(t) - 0.25 + R() * 0.03, z + d / 2, 0, 0, sl),
          0x8c8a9c,
          0xc9bfb4,
          { seed: i * 7 + j++, vary: 0.13 },
        ),
      );
      z += d;
    }
    for (const s of [-1, 1]) {
      gs.push(
        tint(
          at(block((len / n) * 0.96, 0.95, 0.55, 0.09), len * t, Y(t) + 0.32, s * (w / 2 + 0.22), 0, 0, sl),
          C.stone,
          C.stoneHi,
          { seed: i * 5 + s, vary: 0.16 },
        ),
      );
      gs.push(
        tint(
          at(block((len / n) * 0.99, 0.22, 0.78, 0.07), len * t, Y(t) + 0.88, s * (w / 2 + 0.22), 0, 0, sl),
          C.warm,
          C.cream,
          { seed: i + s },
        ),
      );
    }
  }
  const spans = 3,
    L = len / spans;
  for (let k = 0; k < spans; k++) {
    const xm = L * (k + 0.5),
      r = L * 0.36,
      top = Math.min(Y(k / spans), Y((k + 1) / spans)) - 0.4;
    const s = new THREE.Shape();
    const hb = [3.6, 2.6, 3.4][k];
    s.moveTo(-L / 2, -r - hb + (k ? 0 : 1))
      .lineTo(-L / 2 + 1.1, -r - hb - 1.4)
      .lineTo(-r, -r)
      .absarc(0, -r - 0.25, r, Math.PI, 0, true)
      .lineTo(L / 2 - 1.0, -r - hb - 0.6)
      .lineTo(L / 2, -r - hb + 0.8)
      .lineTo(L / 2, 0.3)
      .lineTo(-L / 2, 0.3)
      .closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.5, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, -(w - 0.5) / 2);
    gs.push(tint(at(g, xm, top, 0), C.dark, C.stone, { seed: k, vary: 0.05 }));
    for (const z of [-w / 2, w / 2])
      for (const v of voussoirs(r, 0.7, 11, 0.65, C.stone, C.stoneHi, 40 + k)) gs.push(at(v, xm, top - r - 0.25, z));
  }
  return { geo: merge(gs), Y };
}
/** strings of pennants between two points */
export function bunting(a, b, sag = 1.2, seed = 1) {
  const n = Math.max(5, Math.round(a.distanceTo(b) / 0.85)),
    gs = [],
    P = t =>
      a
        .clone()
        .lerp(b, t)
        .add(V(0, -Math.sin(t * Math.PI) * sag, 0)),
    cols = [
      [0xc8372f, 0xff7a55],
      [0xe9b44c, 0xffe08a],
      [0x2a77cf, 0x6cc6f5],
      [0xf6e7c4, 0xfff8e2],
      [0x3f9d58, 0x8fdc72],
    ];
  const d = b.clone().sub(a).setY(0).normalize();
  for (let i = 0; i < n; i++) {
    const p = P(i / n),
      q = P((i + 1) / n),
      m = p.clone().lerp(q, 0.5);
    const L = p.distanceTo(q),
      r = new THREE.BoxGeometry(L, 0.04, 0.04);
    r.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), q.clone().sub(p).normalize()));
    gs.push(tint(at(r, m.x, m.y, m.z), C.wood, C.woodHi));
    const s = L * 0.4,
      g = new THREE.BufferGeometry();
    const lean = Math.sin(i * 2.3 + seed) * 0.16,
      nx = -d.z * lean,
      nz = d.x * lean;
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          m.x - d.x * s,
          m.y,
          m.z - d.z * s,
          m.x + nx * 1.6,
          m.y - 0.78,
          m.z + nz * 1.6,
          m.x + d.x * s,
          m.y,
          m.z + d.z * s,
        ],
        3,
      ),
    );
    const c = cols[(i + seed) % cols.length];
    gs.push(tint(g, c[0], c[1], { vary: 0 }));
  }
  return merge(gs);
}
/** washing line with clothes */
export function laundry(a, b, seed = 1) {
  const gs = [],
    d = b.clone().sub(a),
    L = d.length(),
    u = d.clone().normalize(),
    R = rng(seed);
  for (const p of [a, b]) {
    gs.push(timber(0.16, p.y, 0.16, p.x, p.y / 2, p.z));
    gs.push(timber(0.12, 0.12, 0.8, p.x, p.y - 0.1, p.z));
  }
  const r = new THREE.BoxGeometry(L, 0.04, 0.04);
  r.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), u));
  const m = a.clone().lerp(b, 0.5);
  gs.push(tint(at(r, m.x, m.y, m.z), C.cream, C.cream));
  const cols = [0xf6e7c4, 0x3f86d8, 0xd2433d, 0xf0c04e, 0x8a6ad0];
  for (let t = 0.12; t < 0.88;) {
    const w = R.range(0.7, 1.15) / L,
      h = R.range(0.8, 1.5),
      p = a.clone().lerp(b, t + w / 2),
      g = new THREE.PlaneGeometry(w * L, h, 3, 4),
      q = g.attributes.position;
    for (let i = 0; i < q.count; i++)
      q.setZ(i, Math.sin(q.getX(i) * 4 + seed + q.getY(i) * 2) * 0.09 * (1 - (q.getY(i) / h + 0.5)));
    const c = R.pick(cols);
    gs.push(
      tint(
        at(g, p.x, p.y - h / 2, p.z, Math.atan2(-u.z, u.x)),
        c,
        new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.25),
        { vary: 0.03 },
      ),
    );
    t += w + 0.035;
  }
  return merge(gs);
}
/** wooden jetty: planks along +z */
export function jetty(len, w, seed = 1) {
  const gs = [],
    R = rng(seed);
  for (let z = 0; z < len; z += 0.62)
    gs.push(
      timber(w + R.range(-0.2, 0.35), 0.16, 0.56, R.range(-0.08, 0.08), 0, z, R.range(-0.03, 0.03), 0, 0, (z * 9) | 0),
    );
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) {
    gs.push(timber(0.26, 0.3, len, x, -0.22, len / 2 - 0.3));
    for (let z = 1; z < len; z += 3) gs.push(timber(0.3, 2.2, 0.3, x * 1.12, 0.2, z, 0.1, 0, 0, z));
  }
  return merge(gs);
}

/** The colossal broken pillar. y from -lower to top; capital flares to capR. Origin y=0 at reference */
export function colossus({ y0 = -34, y1 = 50, r = 6.4, capR = 12.4, seed = 5 } = {}) {
  const gs = [],
    R = rng(seed),
    H = y1 - y0;
  const flute = 18;
  const seg = flute * 4;
  const pr = [];
  const N = 44;
  for (let i = 0; i <= N; i++) {
    const t = i / N,
      y = y0 + H * t;
    let q = r * (1.18 - t * 0.2);
    if (t > 0.9) q = lerp(q, capR * 0.93, Math.pow((t - 0.9) / 0.1, 1.8));
    pr.push([q, y]);
  }
  const pos = [],
    idx = [];
  for (const [q, y] of pr)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2,
        f = Math.abs(Math.sin((a * flute) / 2));
      let q2 = q * (0.93 + 0.085 * Math.pow(f, 0.6));
      const n =
        noise2(Math.cos(a) * 3 + 5, y * 0.16 + Math.sin(a) * 3, seed) +
        0.5 * noise2(Math.cos(a) * 7, y * 0.5 + Math.sin(a) * 7, seed + 2);
      if (n < -0.42) q2 -= (-0.42 - n) * 2.6;
      q2 += noise2(a * 9, y, seed) * 0.08;
      pos.push(Math.cos(a) * q2, y, Math.sin(a) * q2);
    }
  for (let i = 0; i < pr.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j,
        b = i * seg + ((j + 1) % seg),
        c = a + seg,
        d = b + seg;
      idx.push(a, d, b, a, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const col = tint(g, 0x5c5f7e, 0xd3c9c4, { vary: 0.07, seed });
  gs.push(col);
  for (const [t, dr] of [
    [0.2, 0.7],
    [0.42, 0.6],
    [0.64, 0.6],
    [0.86, 0.8],
  ]) {
    const y = y0 + H * t,
      q = r * (1.18 - t * 0.2);
    const n = 26;
    for (let i = 0; i < n; i++) {
      if (R() < 0.13) continue;
      const a = (i / n) * Math.PI * 2;
      gs.push(
        tint(
          at(
            block(1.0, R.range(1.2, 1.5), ((Math.PI * 2 * q) / n) * 0.97, 0.14),
            Math.cos(a) * (q + dr * 0.3),
            y + R.range(-0.06, 0.06),
            Math.sin(a) * (q + dr * 0.3),
            -a,
          ),
          0x9a8f95,
          0xe6d6ba,
          { seed: i, vary: 0.14 },
        ),
      );
    }
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    if (R() < 0.12) continue;
    const q = capR * 0.8;
    gs.push(
      tint(at(block(3.1, 2.4, 0.8, 0.2), Math.cos(a) * q, y1 - 2.4, Math.sin(a) * q, -a, 0, 0.55), 0x8f8a9a, 0xe0d2be, {
        seed: i,
        vary: 0.12,
      }),
    );
  }
  return merge(gs);
}
/** curved arch remnant: voussoir blocks along a semicircle in the xy plane between angles; blocks drift apart past `solid` */
export function brokenArch({
  R0 = 26,
  a0 = 0,
  a1 = Math.PI,
  size = 5,
  depth = 5.5,
  seed = 3,
  drift = 0,
  skip = () => false,
}) {
  const gs = [],
    R = rng(seed),
    n = Math.round((R0 * (a1 - a0)) / (size * 0.62));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      a = lerp(a0, a1, t);
    if (skip(t, R)) continue;
    const k = drift * Math.max(0, 1 - Math.abs(t - 0.5) * 2),
      l = (R0 * (a1 - a0)) / n;
    gs.push(
      tint(
        at(
          block(size * R.range(0.92, 1.06), l * (k ? 0.8 : 0.97), depth * R.range(0.94, 1.04), 0.28),
          Math.cos(a) * R0 + R.range(-k, k),
          Math.sin(a) * R0 + R.range(-k, k) * 0.7,
          R.range(-k, k),
          R.range(-k, k) * 0.12,
          R.range(-k, k) * 0.12,
          a + R.range(-k, k) * 0.1,
        ),
        0x6d6f8d,
        0xd8ccc4,
        { seed: i + seed, vary: 0.1 },
      ),
    );
  }
  return merge(gs);
}
/** round sealed stone door, brass bell-sigil. Radius r, facing +z */
export function sealDoor(r) {
  const gs = [],
    lit = [];
  gs.push(
    tint(at(new THREE.CylinderGeometry(r, r, 0.9, 28), 0, 0, 0, 0, Math.PI / 2), 0x5c6080, 0xa7a6ba, { vary: 0.06 }),
  );
  for (const q of [0.94, 0.66, 0.3])
    gs.push(tint(at(new THREE.TorusGeometry(r * q, 0.11, 5, 36), 0, 0, 0.46), C.brass, C.brassHi, { flat: false }));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    gs.push(
      tint(
        at(block(r * 0.22, 0.2, 0.3, 0.05), Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, 0.45, 0, 0, a),
        C.brass,
        C.brassHi,
      ),
    );
  }
  for (let i = 0; i < 3; i++) {
    const g = new THREE.RingGeometry(
      r * (0.38 + i * 0.09),
      r * (0.38 + i * 0.09) + 0.09,
      24,
      1,
      Math.PI * 0.2,
      Math.PI * 0.6,
    );
    lit.push(at(g, 0, -r * 0.18, 0.5));
  }
  lit.push(at(new THREE.CircleGeometry(r * 0.13, 4), 0, 0, 0.52));
  return { geo: merge(gs), sigil: merge(lit) };
}
