// The Skystair: a jump course winding up a colossal broken pillar. COURSE is data: the layout, the glint line and the jump checker all read it.
import * as THREE from 'three';
import { G, rng } from '../../core/ctx.js';
import { flag } from '../../data/state.js';
import * as K from '../kinds.js';
import { beat } from '../../data/story.js';
import { createActor } from '../../actors/character.js';
import { Island } from './island.js';
import { noise2, clamp, lerp, M4, paint, mesh, at, tint, merge } from './util.js';
import * as S from './shapes.js';
import { BASE } from './meadow.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z),
  PI = Math.PI;
export const PILLAR = { x: 131, z: -60, r: 6.4, top: 56, cap: 12.6 };
// t: islet | slab | crumble | mover | lift. r = half width, gap = empty air from the previous edge, dy = rise, rad = distance from the pillar axis.
// jump: how the gap is meant to be crossed ('single','double','spring'); mv = travel for movers [tangent, up, radial].
const COURSE = [
  { r: 2.7, gap: 2.0, dy: 1.0, rad: 23, jump: 'single' },
  { r: 2.4, gap: 2.4, dy: 1.3, rad: 21, jump: 'single' },
  { r: 2.2, gap: 2.8, dy: 1.5, rad: 19.5, jump: 'single' },
  { r: 2.0, gap: 3.0, dy: 1.6, rad: 18.4, jump: 'single' },
  { r: 2.5, gap: 5.2, dy: 1.0, rad: 18, jump: 'double' },
  { r: 2.0, gap: 3.6, dy: 2.7, rad: 17.4, jump: 'double' },
  { r: 2.0, gap: 3.8, dy: 2.7, rad: 17.4, jump: 'double' },
  { r: 4.6, gap: 4.4, dy: 1.2, rad: 18.6, jump: 'double', cp: 1, spring: 0.72 },
  { r: 2.7, gap: 2.8, dy: 4.7, rad: 17.6, jump: 'spring', spring: 0 },
  { r: 2.5, gap: 3.4, dy: 4.7, rad: 17.4, jump: 'spring' },
  { t: 'slab', r: 1.7, gap: 4.6, dy: 1.1, rad: 17.4, jump: 'double' },
  { r: 2.6, gap: 4.4, dy: 1.5, rad: 17.6, jump: 'double', spring: 0.66 },
  { r: 4.8, gap: 3.6, dy: 4.6, rad: 19, jump: 'spring', cp: 2, save: true },
  { t: 'mover', r: 1.8, gap: 1.6, dy: 0.4, rad: 18, jump: 'single', mv: [8.5, 0, 0], period: 6 },
  { r: 2.2, gap: 1.8, dy: 0.6, rad: 17.6, jump: 'single' },
  { t: 'lift', r: 1.8, gap: 1.5, dy: 0.1, rad: 17.4, jump: 'single', mv: [0, 5.4, 0], period: 6.5 },
  { r: 2.2, gap: 1.8, dy: 0.5, rad: 17.4, jump: 'single' },
  { t: 'mover', r: 1.7, gap: 2.2, dy: 0.5, rad: 17.4, jump: 'single', mv: [0, 0, 5], period: 5 },
  { t: 'mover', r: 1.7, gap: 2.4, dy: 0.8, rad: 17.4, jump: 'single', mv: [0, 0, 5], period: 5, phase: 0.5 },
  { r: 4.4, gap: 2.4, dy: 0.8, rad: 18.8, jump: 'single', cp: 3 },
  { t: 'crumble', r: 1.4, gap: 2.4, dy: 0.7, rad: 18, jump: 'single' },
  { t: 'crumble', r: 1.4, gap: 2.6, dy: 0.9, rad: 17.8, jump: 'single' },
  { r: 1.9, gap: 2.8, dy: 1.0, rad: 17.8, jump: 'single' },
  { t: 'crumble', r: 1.3, gap: 4.4, dy: 0.8, rad: 18, jump: 'double' },
  { t: 'crumble', r: 1.3, gap: 4.4, dy: 0.9, rad: 18.2, jump: 'double' },
  { t: 'crumble', r: 1.3, gap: 4.4, dy: 0.9, rad: 18.6, jump: 'double' },
  { r: 4.2, gap: 3.4, dy: 1.0, rad: 20, jump: 'double', cp: 4 },
  { t: 'mover', r: 1.7, gap: 2.0, dy: 0.5, rad: 19.6, jump: 'single', mv: [7, 0, 0], period: 5.5 },
  { t: 'crumble', r: 1.4, gap: 2.2, dy: 0.7, rad: 19.6, jump: 'single' },
  { r: 2.3, gap: 4.6, dy: 1.6, rad: 19.8, jump: 'double', spring: 0.62 },
  { t: 'slab', r: 1.8, gap: 3.4, dy: 4.6, rad: 19.8, jump: 'spring' },
];
/** resolve the list into world positions, winding from the base islet */
export function layout() {
  const out = [{ t: 'ground', pos: V(BASE.x, BASE.y, BASE.z), r: 5, base: true }];
  let ang = Math.atan2(BASE.z - PILLAR.z, BASE.x - PILLAR.x),
    prev = out[0],
    exit = prev.pos.clone(),
    er = prev.r;
  for (const c of COURSE) {
    const want = er + c.gap + c.r;
    let lo = 0,
      hi = 1.6;
    const at2 = a => V(PILLAR.x + Math.cos(ang + a) * c.rad, 0, PILLAR.z + Math.sin(ang + a) * c.rad),
      f = a => {
        const p = at2(a);
        return Math.hypot(p.x - exit.x, p.z - exit.z);
      };
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      f(m) < want ? (lo = m) : (hi = m);
    }
    ang += lo;
    const pos = V(PILLAR.x + Math.cos(ang) * c.rad, exit.y + c.dy, PILLAR.z + Math.sin(ang) * c.rad);
    const n = { t: 'islet', ...c, pos, ang, exit: pos.clone(), from: prev };
    const tan = V(-Math.sin(ang), 0, Math.cos(ang)),
      out2 = V(Math.cos(ang), 0, Math.sin(ang));
    if (c.mv) {
      const d = tan.clone().multiplyScalar(c.mv[0]).addScaledVector(out2, c.mv[2]);
      d.y = c.mv[1];
      if (c.mv[2]) {
        n.path = [pos.clone().addScaledVector(out2, -c.mv[2] / 2), pos.clone().addScaledVector(out2, c.mv[2] / 2)];
      } else {
        n.path = [pos.clone(), pos.clone().add(d)];
        n.exit = pos.clone().add(d);
        if (c.mv[0]) {
          ang = Math.atan2(n.exit.z - PILLAR.z, n.exit.x - PILLAR.x);
        }
      }
    }
    out.push(n);
    exit = n.exit;
    er = c.r;
    prev = n;
  }
  return out;
}
const RUN = 7.5,
  GR = 32,
  v1 = Math.sqrt(2 * GR * 2.6),
  t1 = v1 / GR;
const reach = (kind, dy) => {
  if (kind === 'single') return dy > 2.6 ? -1 : RUN * (t1 + Math.sqrt((2 * (2.6 - dy)) / GR));
  if (kind === 'double') return dy > 4.6 ? -1 : RUN * (t1 + Math.sqrt((2 * 2) / GR) + Math.sqrt((2 * (4.6 - dy)) / GR));
  const v = 20,
    h = (v * v) / 64;
  return dy > h ? -1 : RUN * (v / GR + Math.sqrt((2 * (h - dy)) / GR));
};
/** every required jump against 75% of the contract metrics. returns a table */
export function checkCourse(nodes = layout()) {
  const rows = [];
  const maxDy = { single: 2.6 * 0.75, double: 4.6 * 0.75, spring: 6.25 * 0.78 };
  for (let i = 1; i < nodes.length; i++) {
    const b = nodes[i],
      a = nodes[i - 1],
      e = a.exit ?? a.pos;
    const gap = Math.hypot(b.pos.x - e.x, b.pos.z - e.z) - a.r - b.r,
      dy = b.pos.y - e.y;
    const cap = reach(b.jump, dy) * 0.75;
    rows.push({
      i,
      t: b.t,
      jump: b.jump,
      gap: +gap.toFixed(2),
      dy: +dy.toFixed(2),
      cap: +cap.toFixed(2),
      ok: gap <= cap && dy <= maxDy[b.jump] + 1e-6,
      y: +b.pos.y.toFixed(1),
    });
  }
  return rows;
}

export function isletGeometry(r, seed, { depth = r * 1.5, h } = {}) {
  const i = new Island({
    id: 'islet',
    cx: 0,
    cz: 0,
    R: a => r * (1.06 + noise2(Math.cos(a) * 2 + seed, Math.sin(a) * 2, seed) * 0.09),
    height:
      h ??
      ((x, z) => {
        const d = Math.hypot(x, z) / r;
        return 0.1 * (1 - d) * noise2(x + seed, z, seed) - Math.max(0, d - 0.86) * 0.5;
      }),
    segs: Math.round(18 + r * 3),
    rings: Math.max(3, Math.round(r * 1.2)),
    depth,
    seed,
    taper: 1.05,
    lip: Math.min(0.42, 0.12 + r * 0.07),
  });
  return i;
}

export function buildSkystair(zone, B) {
  const nodes = (zone.course = layout()),
    R = rng(99),
    ph = zone.physics,
    px = PILLAR.x,
    pz = PILLAR.z,
    rock = zone.rockMat;
  // the pillar, its fallen arch and the drifting blocks
  B.geo(S.colossus({ y0: -36, y1: PILLAR.top - 0.4, r: PILLAR.r, capR: PILLAR.cap }), M4(px, 0, pz), paint(), {
    collide: false,
    chunk: 'pillar',
  });
  ph.addCylinder(V(px, 5, pz), PILLAR.r * 1.02, 84, 18);
  ph.addCylinder(V(px, PILLAR.top - 1.6, pz), PILLAR.cap * 0.97, 3.2, 28);
  ph.addCylinder(V(px, PILLAR.top - 4.6, pz), PILLAR.cap * 0.82, 3, 24);
  const aa = -0.62,
    ax = px + Math.cos(aa) * 34,
    az = pz + Math.sin(aa) * 34,
    ay = 9,
    AR = 28;
  B.geo(S.brokenArch({ R0: AR, a0: 1.62, a1: PI, size: 5.2, depth: 6, seed: 8 }), M4(ax, ay, az, -aa), paint(), {
    chunk: 'arch',
  });
  B.geo(
    S.brokenArch({
      R0: AR + 0.6,
      a0: 0.55,
      a1: 1.6,
      size: 4.6,
      depth: 5.4,
      seed: 5,
      drift: 2.6,
      skip: (t, r) => r() < 0.34,
    }),
    M4(ax, ay + 1, az, -aa),
    paint(),
    { collide: false, chunk: 'arch' },
  );
  B.geo(
    S.colossus({ y0: -36, y1: 15, r: 5, capR: 7, seed: 12 }),
    M4(px + Math.cos(aa) * 62, 0, pz + Math.sin(aa) * 62),
    paint(),
    { collide: false, chunk: 'arch' },
  );
  zone.archTop = V(
    ax + Math.cos(1.95) * AR * Math.cos(-aa),
    ay + Math.sin(1.95) * AR + 2.7,
    az - Math.cos(1.95) * AR * Math.sin(-aa),
  );
  // islets
  const islet = (pos, r, seed, o) => {
    const i = isletGeometry(r, seed, o),
      top = i.buildTop(zone.terrainMat),
      un = i.buildUnder(rock);
    const M = M4(pos.x, pos.y, pos.z);
    B.geo(top.geometry, M, zone.terrainMat);
    B.geo(un.geometry, M, rock, { collide: false, shadow: false });
    if (r > 1.6)
      for (let k = 0, m = r > 3.5 ? 4 : 2; k < m; k++) {
        const a = seed * 2.4 + (k * 6.283) / m + R() * 0.8,
          q = r * 1.05;
        zone.vine(pos.x + Math.cos(a) * q, pos.y - 0.25, pos.z + Math.sin(a) * q, Math.PI / 2 - a, R.range(0.6, 1));
      }
    ph.addCylinder(V(pos.x, pos.y - r * 0.35, pos.z), r * 0.86, r * 0.5, 12);
    zone.islets.push({ pos, r, seed });
    return i;
  };
  zone.makeIslet = islet;
  nodes.forEach((n, i) => {
    if (n.t === 'islet') islet(n.pos, n.r, i + 3);
    else if (n.t === 'slab') {
      const g = [
        S.stoneBlock(n.r * 2, 0.8, n.r * 2, 0, -0.4, 0, 0, S.C.stone, S.C.stoneHi, i, 0.14),
        S.stoneBlock(n.r * 1.5, 0.7, n.r * 1.5, 0, -1.05, 0, 0.2, S.C.stoneLo, S.C.stone, i, 0.14),
        S.stoneBlock(n.r * 0.8, 0.7, n.r * 0.8, 0.1, -1.6, 0, 0.5, S.C.dark, S.C.stoneLo, i, 0.14),
      ];
      B.geo(merge(g), M4(n.pos.x, n.pos.y, n.pos.z, -n.ang), paint());
    }
  });
  // checkpoint dressing: a lantern, a ruined post, a banner that shows from below
  for (const n of nodes.filter(q => q.cp)) {
    const o = V(Math.cos(n.ang), 0, Math.sin(n.ang)),
      q = n.pos.clone().addScaledVector(o, n.r * 0.62);
    B.prop('h_post_lantern', q.x, q.y - 0.05, q.z, { yaw: Math.atan2(-o.x, -o.z), col: 'none' });
    ph.addCylinder(V(q.x, q.y + 1.5, q.z), 0.22, 3.2, 6);
    const t = V(-Math.sin(n.ang), 0, Math.cos(n.ang)),
      w = n.pos
        .clone()
        .addScaledVector(o, n.r * 0.5)
        .addScaledVector(t, -n.r * 0.52);
    B.prop('h_fence_pillar_broken', w.x, w.y - 0.05, w.z, { yaw: n.ang, scale: 1.2, col: 'box' });
    B.prop('m_flag_yellow', w.x, w.y + 1.6, w.z, { yaw: n.ang, scale: 7, col: 'none' });
  }
  // summit: paved arena on the capital, broken crown of columns, the shard shrine
  const Y = PILLAR.top;
  B.geo(S.paving(0.8, PILLAR.cap * 0.93, 31, 1.35), M4(px, Y - 0.02, pz), paint(), {
    collide: false,
    shadow: false,
    chunk: 'summit',
  });
  B.geo(
    tint(new THREE.CylinderGeometry(PILLAR.cap * 0.95, PILLAR.cap * 0.95, 0.5, 40), 0x55586f, 0x8b879a),
    M4(px, Y - 0.26, pz),
    paint(),
    { collide: false, chunk: 'summit' },
  );
  const last = nodes.at(-1),
    ent = Math.atan2(last.pos.z - pz, last.pos.x - px);
  zone.summit = { ent, Y };
  const shr = ent + PI,
    P2 = (a, r, dy = 0) => V(px + Math.cos(a) * r, Y + dy, pz + Math.sin(a) * r);
  const zipA = (zone.zipAng = Math.atan2(10 - pz, 104 - px));
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2,
      d = q => Math.abs(Math.atan2(Math.sin(a - q), Math.cos(a - q)));
    if (d(ent) < 0.4 || d(shr) < 0.36 || d(zipA) < 0.32) continue;
    const h = 1.4 + R() * 4.6,
      gs = [S.stoneBlock(1.7, 0.5, 1.7, 0, 0.2, 0, 0, S.C.stoneLo, S.C.stoneHi, i, 0.1)];
    for (let y = 0.45, k = 0; y < h; y += 1.15, k++)
      gs.push(
        tint(at(new THREE.CylinderGeometry(0.55, 0.58, 1.12, 9), 0, y + 0.56, 0, R()), 0x807f96, 0xe0d2c0, {
          seed: k,
          vary: 0.12,
        }),
      );
    B.geo(merge(gs), M4(P2(a, 11.2).x, Y, P2(a, 11.2).z, a), paint(), { chunk: 'summit' });
  }
  {
    const c = P2(shr, 8.6),
      yaw = Math.atan2(px - c.x, pz - c.z);
    const gs = [
      S.stoneBlock(6, 0.45, 4.2, 0, 0.1, 0, 0, S.C.stoneLo, S.C.stoneHi, 3, 0.1),
      S.stoneBlock(4.6, 0.45, 3, 0, 0.5, -0.2, 0, S.C.stone, S.C.stoneHi, 4, 0.1),
      S.stoneBlock(1.7, 1.1, 1.5, 0, 1.2, -0.2, 0, S.C.warm, S.C.cream, 5, 0.14),
    ];
    for (const v of S.voussoirs(2.5, 1.1, 13, 0.85, 0x9a90a0, 0xf0dfc0, 9)) gs.push(at(v, 0, 3.4, -0.9));
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        gs.push(S.stoneBlock(1.05, 1.1, 1.2, s * 2.95, 0.7 + i * 1.12, -0.9, 0, S.C.stone, S.C.stoneHi, i + s, 0.12));
    B.geo(merge(gs), M4(c.x, Y, c.z, yaw), paint(), { chunk: 'summit' });
    zone.shardPos = V(c.x, Y + 2.5, c.z);
    for (const s of [-1, 1]) {
      const q = c.clone().add(V(Math.cos(yaw) * s * 3.9, 0, -Math.sin(yaw) * s * 3.9));
      zone.crystal(q.x, Y - 0.1, q.z, 0.9, 0x5fe3e0);
      zone.crystal(q.x + 0.7, Y - 0.1, q.z + 0.3, 0.5, 0x5fe3e0);
    }
  }
  zone.spawns.skystair_top = {
    pos: P2(ent, 9.6, 0.1),
    yaw: Math.atan2(px - P2(ent, 9.6).x, pz - P2(ent, 9.6).z),
    pitch: 0.05,
  };
  const by = Math.atan2(px - 114.6, pz + 28.4);
  zone.spawns.skystair_base = {
    pos: V(114.6, (zone.meadow.y(114.6, -28.4) ?? 5) + 0.08, -28.4),
    yaw: by - 0.12,
    pitch: -0.18,
  };
  // ---- secrets: under the first islet, a niche in the pillar's far side, the top of the arch
  const s1 = nodes[4],
    q1 = V(s1.pos.x, s1.pos.y - 9, s1.pos.z).add(V(Math.cos(s1.ang) * 5, 0, Math.sin(s1.ang) * 5));
  islet(q1, 2.8, 61);
  zone.secretA = q1;
  const cp2 = nodes.find(n => n.cp === 2),
    q2 = V(px + Math.cos(cp2.ang + 0.1) * 8.6, cp2.pos.y - 3.4, pz + Math.sin(cp2.ang + 0.1) * 8.6);
  zone.secretB = q2;
  B.geo(
    merge([
      S.stoneBlock(4.6, 0.7, 3.8, 0, -0.35, 0, 0, S.C.stone, S.C.stoneHi, 5, 0.14),
      S.stoneBlock(3, 0.8, 2.6, 0, -1, 0, 0, S.C.stoneLo, S.C.stone, 6, 0.14),
    ]),
    M4(q2.x, q2.y, q2.z, -(cp2.ang + 0.1) + PI / 2),
    paint(),
  );
  buildZip(zone, B, P2(zipA, 11.4, 0), zipA);
  zone.skyEntities = () => skyEntities(zone, nodes, P2, shr);
}

function buildZip(zone, B, a, ang) {
  const land = V(103.2, 0, 10.6);
  land.y = zone.meadow.y(land.x, land.z);
  const A = a.clone().setY(a.y + 4.1),
    E = land.clone().setY(land.y + 3.9),
    sag = 5;
  const at2 = t =>
    A.clone()
      .lerp(E, t)
      .add(V(0, -Math.sin(t * PI) * sag * (1 - t * 0.3), 0));
  const pts = Array.from({ length: 41 }, (_, i) => at2(i / 40));
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.055, 5);
  const yw = Math.atan2(E.x - A.x, E.z - A.z);
  const line = mesh(tint(tube, S.C.brass, S.C.brassHi, { flat: false }), paint(), false);
  zone.root.add(line);
  const post = (p, yaw) =>
    B.geo(
      merge([
        S.timber(0.45, 4.6, 0.45, -1.1, 2.2, 0),
        S.timber(0.45, 4.6, 0.45, 1.1, 2.2, 0, 0, 0, 0, 3),
        S.timber(3.2, 0.45, 0.5, 0, 4.35, 0),
        S.stoneBlock(1, 0.7, 1, -1.1, 0.2, 0),
        S.stoneBlock(1, 0.7, 1, 1.1, 0.2, 0),
        tint(at(new THREE.TorusGeometry(0.42, 0.1, 6, 14), 0, 4.0, 0), S.C.brass, S.C.brassHi, { flat: false }),
      ]),
      M4(p.x, p.y, p.z, yaw),
      paint(),
    );
  post(a.clone(), yw);
  post(land.clone().addScaledVector(V(Math.sin(yw), 0, Math.cos(yw)), 1.2), yw);
  zone.zip = { at: at2, a, land, yaw: yw, posts: [a, land] };
  const handle = new THREE.Group();
  handle.add(
    mesh(
      merge([
        S.timber(1.3, 0.14, 0.14, 0, -0.75, 0),
        S.timber(0.08, 0.75, 0.08, -0.5, -0.38, 0, 0, 0, 0.5),
        S.timber(0.08, 0.75, 0.08, 0.5, -0.38, 0, 0, 0, -0.5),
        tint(at(new THREE.TorusGeometry(0.2, 0.06, 6, 12), 0, 0, 0, PI / 2), S.C.brass, S.C.brassHi, { flat: false }),
      ]),
    ),
  );
  handle.position.copy(at2(0.012));
  handle.rotation.y = yw;
  zone.root.add(handle);
  let t = -1;
  const ride = (zone.rideZip = async () => {
    if (t >= 0) return;
    const p = G.player;
    p.setControl(false);
    t = 0.012;
    G.audio.play('zip', { pos: handle.position });
  });
  zone.entities.add({
    id: 'zip',
    pos: a.clone(),
    radius: 1.6,
    prompt: 'Ride the bell-line down',
    canInteract: () => t < 0 && flag('marshal_defeated'),
    interact: ride,
  });
  zone.lateUpdate(dt => {
    if (t < 0) return;
    const p = G.player;
    const sp = lerp(0.05, 0.2, clamp(t * 5)) * (t > 0.9 ? 0.75 : 1);
    t = Math.min(1, t + dt * sp);
    const q = at2(t);
    handle.position.copy(q);
    const b = p.body;
    if (b) {
      b.position.set(q.x, q.y - 3.05, q.z);
      b.velocity.set(0, 0, 0);
      b.grounded = false;
      b.airTime = 0;
    } else p.position.set(q.x, q.y - 3.05, q.z);
    p.yaw = yw;
    if (p.camYaw !== undefined) p.camYaw = yw + PI;
    if (t >= 0.985) {
      t = -1;
      p.teleport?.(land.clone().add(V(-Math.sin(yw) * 0.6, 0.15, -Math.cos(yw) * 0.6)), yw);
      p.setControl(true);
      handle.position.copy(at2(0.012));
    }
  });
}

function skyEntities(zone, nodes, P2, shr) {
  const up = (v, d) => v.clone().add(V(0, d, 0));
  let prev = nodes[0];
  nodes.forEach((n, i) => {
    if (n.t === 'mover' || n.t === 'lift')
      K.platform(zone, {
        id: 'sky_m' + i,
        size: [n.r * 2, 0.6, n.r * 2],
        path: n.path,
        period: n.period,
        phase: n.phase ?? 0,
      });
    if (n.t === 'crumble') K.crumble(zone, { id: 'sky_c' + i, pos: n.pos.clone(), size: [n.r * 2, 0.5, n.r * 2] });
    if (n.spring !== undefined) {
      const nx = nodes[i + 1],
        d = nx.pos.clone().sub(n.pos).setY(0).normalize();
      n.springPos = n.pos.clone().addScaledVector(d, n.r * n.spring);
      K.spring(zone, { pos: n.springPos.clone(), power: 20 });
      const m = n.pos.clone().addScaledVector(d, n.r * n.spring);
      K.glintTrail(zone, { points: [up(m, 2.4), up(m, 4.6)], n: 3 });
    }
    if (
      i > 0 &&
      n.jump !== 'spring' &&
      n.t !== 'mover' &&
      n.t !== 'lift' &&
      prev.t !== 'mover' &&
      prev.t !== 'lift' &&
      i % 2
    ) {
      const a = up(prev.pos, 1),
        b = up(n.pos, 1);
      const d = b.clone().sub(a).setY(0).normalize();
      K.glintTrail(zone, {
        points: [a.addScaledVector(d, prev.r * 0.8), b.addScaledVector(d, -n.r * 0.4)],
        n: 4,
        arc: n.jump === 'double' ? 2.6 : 1.5,
      });
    }
    prev = n;
  });
  const cps = nodes.filter(n => n.cp),
    o = n => V(Math.cos(n.ang), 0, Math.sin(n.ang)),
    tn = n => V(-Math.sin(n.ang), 0, Math.cos(n.ang));
  const say = [
    'Bounce-bells: stand on one and let it do the work. Jump again at the top if you are greedy.',
    'Drifting stones keep their own time. Watch one full swing, then go.',
    'Cracked slabs hold for one breath. Do not spend it reading.',
    'Everything at once, then the top. The wardens called this bit "the last verse".',
  ];
  cps.forEach((n, i) => {
    const p = n.pos
      .clone()
      .addScaledVector(o(n), -n.r * 0.5)
      .addScaledVector(tn(n), -n.r * 0.2);
    K.sign(zone, { pos: p, yaw: Math.atan2(o(n).x, o(n).z), text: say[i] });
    if (n.save) {
      K.savePoint(zone, {
        id: 'save_sky',
        pos: n.pos
          .clone()
          .addScaledVector(o(n), n.r * 0.35)
          .addScaledVector(tn(n), n.r * 0.1),
        spawn: 'skystair_mid',
      });
      zone.spawns.skystair_mid = { pos: up(n.pos, 0.1), yaw: Math.atan2(tn(n).x, tn(n).z) };
    }
    K.breakable(zone, {
      pos: n.pos
        .clone()
        .addScaledVector(o(n), n.r * 0.1)
        .addScaledVector(tn(n), -n.r * 0.66),
      kind: 'pot',
    });
  });
  K.feather(zone, { id: 'ow_feather_sky_low', pos: up(zone.secretA, 1.2) });
  K.spring(zone, { pos: zone.secretA.clone().add(V(-1.2, 0, 1)), power: 27 });
  K.chest(zone, {
    id: 'ow_sky_niche',
    pos: zone.secretB.clone(),
    yaw: Math.atan2(zone.secretB.x - PILLAR.x, zone.secretB.z - PILLAR.z),
    contents: [{ chime: 'haste' }, { glints: 30 }],
  });
  K.spring(zone, {
    pos: zone.secretB.clone().add(V(Math.sin(cps[1].ang) * -1.6, 0, Math.cos(cps[1].ang) * 1.6)),
    power: 20,
  });
  K.glintTrail(zone, {
    points: [up(cps[1].pos.clone().addScaledVector(o(cps[1]), -cps[1].r - 0.4), 0.6), up(zone.secretB, 1.2)],
    n: 4,
  });
  K.feather(zone, { id: 'ow_feather_arch', pos: up(zone.archTop, 1) });
  // marshal and shard
  const c = V(PILLAR.x, PILLAR.top, PILLAR.z);
  let boss = null;
  if (!flag('marshal_defeated')) {
    boss = createActor('skel_warrior', { scale: 1.55 });
    const p = P2(shr, 4.4);
    boss.root.position.copy(p);
    boss.root.rotation.y = Math.atan2(c.x - p.x, c.z - p.z);
    boss.play('Idle_Combat');
    zone.root.add(boss.root);
    zone.onUpdate(dt => {
      if (!boss) return;
      if (G.player.position.distanceToSquared(c) < 3600) boss.update(dt);
      if (flag('marshal_defeated')) {
        boss.dispose();
        boss = null;
      }
    });
  }
  let busy = false;
  K.trigger(zone, {
    id: 'marshal',
    pos: c.clone(),
    size: [11, 5, 11],
    once: false,
    when: () => !flag('marshal_defeated') && !busy,
    onEnter: async () => {
      busy = true;
      try {
        await zone.runMarshal();
      } finally {
        busy = false;
      }
    },
  });
  let sh = null;
  const spawnShard = () => {
    if (sh || flag('shard_sky') || !flag('marshal_defeated')) return;
    sh = K.shard(zone, {
      id: 'shard_sky_e',
      pos: zone.shardPos.clone(),
      onGet: () => {
        if (!flag('shard_sky')) beat('first_shard');
      },
    });
  };
  spawnShard();
  zone.onFlag(k => {
    if (k === 'marshal_defeated') spawnShard();
  });
}
