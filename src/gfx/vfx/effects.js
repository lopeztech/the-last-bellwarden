// OWNER: vfx. The recipes. Each is anticipation (a beat of gathering), impact (one readable shape at full size within two frames), dissipation (shapes that burn, tear or sink away).
// F is the drawing context (see Fx in ../vfx.js): x y z = position, gy floor, cy body centre, k scale, dx dz facing. Sizes are half extents.
import { SPR } from './atlas.js';
import { ARC, SOLID } from './pools.js';
import { PAL } from './palettes.js';
const TAU = Math.PI * 2,
  PI = Math.PI;
const FL = ['flame1', 'flame2', 'flame3'],
  PF = ['puff1', 'puff2', 'puff3'],
  RU = ['rune0', 'rune1', 'rune2', 'rune3', 'rune4', 'rune5'];
const S = n => SPR[n];

// ---------------------------------------------------------------- shared phrases
/** comic impact: flash core, spiked star, ray burst */
function pop(F, x, y, z, s, pal, d = 0) {
  F.sp
    .s(S('glow'))
    .p(x, y, z)
    .life(0.2, d)
    .size(s * 2.4, s * 1.4, 2)
    .pal(pal, 0.75)
    .add(1)
    .halo(0.9)
    .fade(0, 0.1)
    .floor(F.gy);
  F.sp
    .s(S('rays'))
    .p(x, y, z)
    .life(0.24, d)
    .size(s * 0.5, s * 1.75, 5)
    .pal(pal, 1.3)
    .add(0.4)
    .rot(F.r(0, 6))
    .fade(0, 0.3)
    .halo(0.2);
  F.sp
    .s(S('impact'))
    .p(x, y, z)
    .life(0.17, d)
    .size(s * 0.7, s * 1.3, 7)
    .pal(pal, 1.8)
    .add(0)
    .rot(F.r(0, 6), F.r(-2, 2))
    .fade(0, 0.28);
}
/** streak sparks thrown outward */
function sparks(
  F,
  x,
  y,
  z,
  n,
  sp,
  pal,
  { up = 0, life = 0.42, size = 0.11, g = -14, drag = 2.6, dir = 0, spread = 1, glow = 1.6, d = 0, floor } = {},
) {
  for (let i = F.n(n); i--;) {
    F.dirn(up);
    let vx = F.rx * spread,
      vy = F.ry * spread,
      vz = F.rz * spread;
    if (dir) {
      vx += F.dx * dir;
      vz += F.dz * dir;
      vy += 0.25 * dir;
    }
    const v = sp * F.r(0.45, 1.1);
    F.sp
      .s(S('spark'))
      .p(x, y, z)
      .v(vx * v, vy * v, vz * v)
      .life(life * F.r(0.6, 1.2), d)
      .g(g, drag)
      .size(size * F.r(0.7, 1.4), size * 0.4, 1, 0.4)
      .vel(5)
      .pal(pal, glow)
      .add(0.5)
      .fade(0, 0.75);
    if (floor !== undefined) F.sp.floor(floor);
  }
}
/** four-point twinkles that pop in, spin a little and close */
function twinkles(
  F,
  x,
  y,
  z,
  n,
  rad,
  pal,
  { life = 0.6, size = 0.22, up = 0.8, d = 0, spr = 'star4', glow = 1.6, spread = 0.12 } = {},
) {
  for (let i = F.n(n); i--;) {
    F.dirn();
    const q = rad * F.r(0.35, 1);
    F.sp
      .s(S(spr))
      .p(x + F.rx * q, y + F.ry * q, z + F.rz * q)
      .v(F.rx * 0.4, up * F.r(0.4, 1.2), F.rz * 0.4)
      .life(life * F.r(0.7, 1.3), d + F.r(0, spread * n * 0.3))
      .size(size * F.r(0.8, 1.7), 0, 3.5)
      .pal(pal, glow)
      .add(0.6)
      .rot(F.r(-0.3, 0.3), F.r(-1.5, 1.5))
      .popIn(0.08, 0.8)
      .halo(0.6);
  }
}
/** hand-shaded puffs rolling out over the floor */
function dustRing(
  F,
  x,
  y,
  z,
  n,
  sp,
  size,
  pal,
  { life = 0.6, d = 0, rise = 0.5, arc = TAU, from = 0, r0 = 0.25 } = {},
) {
  const m = F.n(n),
    a0 = F.r(0, 1);
  for (let i = 0; i < m; i++) {
    const a = from + ((i + a0 + F.r(-0.2, 0.2)) / m) * arc,
      c = Math.sin(a),
      s = Math.cos(a),
      v = sp * F.r(0.75, 1.15),
      q = size * F.r(0.7, 1.25);
    F.sp
      .s(S(i % 3 ? F.pick(PF) : 'dustCurl'))
      .p(x + c * r0, y + q * 0.55, z + s * r0)
      .v(c * v, rise * F.r(0.5, 1.4), s * v)
      .g(0, 4.2)
      .life(life * F.r(0.75, 1.2), d)
      .size(q * 0.35, q, 4)
      .asp(F.r(0, 1) < 0.5 ? 1 : -1)
      .rot(F.r(-0.35, 0.35), F.r(-0.6, 0.6))
      .pal(pal, 1)
      .fade(0.03, 0.3)
      .halo(0)
      .lit()
      .floor(y);
  }
}
/** soft ground glow */
function pool(F, x, y, z, s, pal, life, glow = 0.9, d = 0) {
  F.dc
    .s(S('glow'))
    .p(x, y + 0.05, z)
    .flat()
    .life(life, d)
    .size(s * 0.6, s, 4)
    .pal(pal, glow)
    .add(1)
    .halo(1)
    .fade(0.04, 0.25);
}
function runeCircle(F, x, y, z, s, pal, life, { d = 0, spin = 0.5, glow = 1.4 } = {}) {
  F.dc
    .s(S('runeRing'))
    .p(x, y + 0.06, z)
    .flat()
    .life(life, d)
    .size(s * 1.35, s, 6)
    .rot(0, spin)
    .pal(pal, glow)
    .add(0.8)
    .fade(0.1, 0.68)
    .halo(0.7);
  F.dc
    .s(S('runeInner'))
    .p(x, y + 0.07, z)
    .flat()
    .life(life, d + 0.06)
    .size(s * 0.2, s * 0.7, 6)
    .rot(0.4, -spin * 1.7)
    .pal(pal, glow)
    .add(0.8)
    .fade(0.1, 0.66)
    .halo(0.6);
}
const ringFlat = (F, x, y, z, r, pal, life, d = 0, w = 0.4, style = ARC.shock, s0 = 0.15) =>
  F.ar
    .s(style)
    .p(x, y, z)
    .life(life, d)
    .r(r * (1 - w), r, 0.02, 0.1)
    .scale(s0, 1, 3.2)
    .pal(pal, 1.2)
    .add(0.6)
    .fade(0, 0.3);
const ringFace = (F, x, y, z, r, pal, life, d = 0, w = 0.35, style = ARC.shock) =>
  F.ar
    .s(style)
    .p(x, y, z)
    .q(F.toCam(x, y, z))
    .life(life, d)
    .r(r * (1 - w), r)
    .scale(0.2, 1, 3.6)
    .pal(pal, 1.4)
    .add(0.6)
    .fade(0, 0.22)
    .k(0, 0, r * 1.6, 0);
/** motes gathered into the centre before a release */
function gather(F, x, y, z, n, rad, pal, life, spr = 'spark', size = 0.13) {
  for (let i = F.n(n); i--;) {
    F.dirn();
    const q = rad * F.r(0.7, 1.15);
    F.sp
      .s(S(spr))
      .p(x + F.rx * q, y + F.ry * q, z + F.rz * q)
      .to(x, y, z)
      .life(life * F.r(0.6, 1), F.r(0, life * 0.3))
      .size(size, size * 0.5)
      .vel(6)
      .pal(pal, 1.5)
      .add(0.6)
      .fade(0.04, 0.9);
  }
}
function debris(F, shape, x, y, z, n, sp, size, pal, { up = 1, life = 1.3, dir = 0 } = {}) {
  for (let i = F.n(n); i--;) {
    const a = F.r(0, TAU),
      v = sp * F.r(0.4, 1.1),
      q = size * F.r(0.55, 1.25);
    F.so
      .s(shape)
      .p(x + Math.sin(a) * 0.15, y + F.r(0, 0.3), z + Math.cos(a) * 0.15)
      .v(Math.sin(a) * v + F.dx * dir, sp * up * F.r(0.6, 1.2), Math.cos(a) * v + F.dz * dir)
      .life(life * F.r(0.8, 1.2))
      .size(q, q * F.r(0.8, 1.2), q)
      .pal(pal)
      .floor(F.gy + q * 0.2);
  }
}
function crystals(F, x, y, z, n, rad, h, pal, life, d = 0) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + F.r(-0.25, 0.25),
      q = rad * F.r(0.75, 1.15),
      hh = h * F.r(0.65, 1.2),
      w = hh * F.r(0.5, 0.68),
      lean = F.r(0.18, 0.5) * (rad > 0.2 ? 1 : 0.3);
    F.so
      .s(SOLID.crystal)
      .p(x + Math.sin(a) * q, y - 0.05, z + Math.cos(a) * q)
      .size(w, hh, w)
      .pal(pal)
      .life(life * F.r(0.88, 1.1), d + F.r(0, 0.09))
      .grow(F.r(0.1, 0.17), F.tilt(Math.cos(a) * lean, -Math.sin(a) * lean));
  }
}
function smokeUp(F, x, y, z, n, size, pal, { life = 1.1, rise = 1.6, rad = 0.4, d = 0 } = {}) {
  for (let i = F.n(n); i--;) {
    const a = F.r(0, TAU),
      q = rad * F.r(0.1, 1),
      s = size * F.r(0.7, 1.2);
    F.sp
      .s(S(F.pick(PF)))
      .p(x + Math.sin(a) * q, y + F.r(-0.1, 0.3), z + Math.cos(a) * q)
      .v(Math.sin(a) * q * 1.2, rise * F.r(0.6, 1.2), Math.cos(a) * q * 1.2)
      .g(0.3, 1.3)
      .life(life * F.r(0.75, 1.2), d + F.r(0, 0.12))
      .size(s * 0.4, s, 2.6)
      .rot(F.r(-0.4, 0.4), F.r(-0.5, 0.5))
      .pal(pal, 1)
      .fade(0.06, 0.25)
      .halo(0)
      .lit();
  }
}
function leavesOut(F, x, y, z, n, sp, pal, { size = 0.17, spr = null, life = 1.5, up = 1 } = {}) {
  for (let i = F.n(n); i--;) {
    F.dirn(0.6);
    const v = sp * F.r(0.4, 1.1);
    F.sp
      .s(S(spr ?? (i % 2 ? 'leaf1' : 'leaf2')))
      .p(x + F.rx * 0.2, y + F.ry * 0.2, z + F.rz * 0.2)
      .v(F.rx * v, F.ry * v * up, F.rz * v)
      .g(-5.5, 2.1)
      .life(life * F.r(0.7, 1.2))
      .size(size * F.r(0.7, 1.3), size * 0.8, 1, 0.25)
      .tumble()
      .rot(F.r(0, 6), F.r(3, 8))
      .wob(0.28, F.r(3, 5))
      .pal(pal, 1)
      .fade(0, 0.98)
      .halo(0)
      .lit()
      .floor(F.gy);
  }
}

// ---------------------------------------------------------------- one-shots
export const BURSTS = {
  // ---- blades
  slash(F) {
    // in the field pos is the swinger and the arc sweeps in front; in battle pos is the victim, so the arc is pulled back until its edge cuts through them
    F.recoil(1.5);
    const p = F.pal ?? PAL.steel,
      k = F.k,
      y = F.cy,
      s = (F.flip = -F.flip),
      q = F.blade(s * 0.5, 0.6);
    F.ar
      .s(ARC.slash)
      .p(F.x, y, F.z)
      .q(q)
      .life(0.34)
      .r(0.95 * k, 2.05 * k, 0, 0.12 * k)
      .arc(-1.5 * s, 3 * s)
      .pal(p, 1.35)
      .add(0.2)
      .fade(0, 0.4)
      .scale(0.92, 1.08, 2)
      .k(0.1, 0.95, 0.5);
    F.ar
      .s(ARC.slash)
      .p(F.x, y, F.z)
      .q(q)
      .life(0.26, 0.03)
      .r(0.55 * k, 1.35 * k, -0.05, 0.05)
      .arc(-1.2 * s, 2.5 * s)
      .pal(p, 0.9)
      .add(0.8)
      .fade(0, 0.3)
      .k(0.1, 0.7, 0.5);
    const a = 1.25 * s,
      cx = Math.sin(a),
      cz = Math.cos(a);
    const X = F.x + (F.dx * cz + F.dz * cx) * 1.9 * k,
      Z = F.z + (F.dz * cz - F.dx * cx) * 1.9 * k;
    F.sp
      .s(S('star4'))
      .p(X, y - s * 0.35, Z)
      .life(0.22, 0.08)
      .size(0.2 * k, 0.75 * k, 4, 0.7)
      .pal(p, 1.9)
      .add(0.4)
      .rot(0.3, 2)
      .fade(0, 0.97);
  },
  slash_heavy(F) {
    F.recoil(2.1);
    const p = F.pal ?? PAL.gold,
      k = F.k,
      y = F.cy + 0.15,
      s = (F.flip = -F.flip),
      q = F.blade(s * 1, 0.5);
    F.ar
      .s(ARC.slash)
      .p(F.x, y, F.z)
      .q(q)
      .life(0.46)
      .r(1.05 * k, 2.95 * k, 0, 0.2 * k)
      .arc(-1.75 * s, 3.5 * s)
      .pal(p, 1.7)
      .add(0.4)
      .fade(0, 0.42)
      .scale(0.9, 1.12, 2.4)
      .k(0.12, 1.05, 0.6);
    F.ar
      .s(ARC.slash)
      .p(F.x, y, F.z)
      .q(q)
      .life(0.34, 0.04)
      .r(0.5 * k, 1.9 * k, -0.1, 0.1)
      .arc(-1.4 * s, 3 * s)
      .pal(PAL.white, 1.1)
      .add(0.9)
      .fade(0, 0.25)
      .k(0.11, 0.8, 0.6);
    const X = F.x + F.dx * 1.9 * k,
      Z = F.z + F.dz * 1.9 * k;
    F.sp
      .s(S('impact2'))
      .p(X, y, Z)
      .life(0.2, 0.09)
      .size(0.4 * k, 1.3 * k, 6)
      .pal(p, 1.6)
      .add(0.4)
      .rot(F.r(0, 6))
      .fade(0, 0.25);
    sparks(F, X, y, Z, 12, 9 * k, p, { dir: 0.8, spread: 0.7, size: 0.13 * k, d: 0.08 });
    dustRing(F, F.x + F.dx * 1.4 * k, F.gy, F.z + F.dz * 1.4 * k, 7, 3.4 * k, 0.5 * k, PAL.dust, {
      d: 0.1,
      life: 0.55,
    });
    F.light(p[1], 28, 0.22);
  },
  hit(F) {
    const p = F.pal ?? PAL.white,
      k = F.k,
      y = F.cy;
    pop(F, F.x, y, F.z, 0.72 * k, p);
    sparks(F, F.x, y, F.z, 9, 9 * k, p, { dir: F.hasDir ? 0.7 : 0, size: 0.12 * k });
    ringFace(F, F.x, y, F.z, 1.25 * k, p, 0.24, 0.02, 0.22);
    for (let i = F.n(3); i--;) {
      F.dirn(0.4);
      F.sp
        .s(S('shard'))
        .p(F.x, y, F.z)
        .v(F.rx * 6, F.ry * 6, F.rz * 6)
        .g(-16, 1)
        .life(0.45)
        .size(0.13 * k, 0.05)
        .rot(F.r(0, 6), F.r(-14, 14))
        .pal(p, 1.3)
        .add(0.3)
        .fade(0, 0.8);
    }
    F.light(p[1], 18, 0.14);
  },
  crit(F) {
    const p = F.pal ?? PAL.gold,
      k = F.k,
      y = F.cy;
    F.sp
      .s(S('star4'))
      .p(F.x, y, F.z)
      .life(0.34)
      .size(3.6 * k, 2.2 * k, 3, 0.75)
      .asp(0.42)
      .pal(PAL.white, 1.7)
      .add(0.85)
      .fade(0, 0.8); // the long horizontal glint that says "critical"
    pop(F, F.x, y, F.z, 1.35 * k, p);
    F.sp
      .s(S('impact2'))
      .p(F.x, y, F.z)
      .life(0.26, 0.05)
      .size(0.8 * k, 2.1 * k, 5)
      .pal(PAL.fire, 1.5)
      .add(0.4)
      .rot(F.r(0, 6), 1.5)
      .fade(0, 0.25);
    ringFace(F, F.x, y, F.z, 2.5 * k, p, 0.36, 0.03, 0.3);
    ringFace(F, F.x, y, F.z, 3.4 * k, PAL.fire, 0.42, 0.1, 0.14);
    sparks(F, F.x, y, F.z, 18, 13 * k, p, { size: 0.15 * k, life: 0.55 });
    ringFlat(F, F.x, F.gy + 0.08, F.z, 2.9 * k, p, 0.4, 0.04);
    for (let i = F.n(6); i--;) {
      F.dirn(0.7);
      F.sp
        .s(S('star5'))
        .p(F.x, y, F.z)
        .v(F.rx * 6.5, F.ry * 6 + 2, F.rz * 6.5)
        .g(-17, 0.8)
        .life(F.r(0.6, 0.85))
        .size(0.24 * k, 0.14 * k, 1, 0.3)
        .rot(F.r(0, 6), F.r(-9, 9))
        .pal(PAL.gold, 1.4)
        .add(0.15)
        .fade(0, 0.97)
        .floor(F.gy);
    }
    F.light(p[1], 60, 0.3, 18);
  },
  guard(F) {
    const p = F.pal ?? PAL.ward,
      k = F.k,
      y = F.cy,
      X = F.x + (F.hasDir ? F.dx * 0.7 : 0),
      Z = F.z + (F.hasDir ? F.dz * 0.7 : 0);
    F.sp
      .s(S('shield'))
      .p(X, y, Z)
      .life(0.5)
      .size(0.7 * k, 1.12 * k, 6)
      .pal(p, 1.35)
      .add(0.35)
      .fade(0, 0.4)
      .halo(0.8);
    F.sp
      .s(S('hex'))
      .p(X, y, Z)
      .life(0.36, 0.02)
      .size(0.8 * k, 2 * k, 4)
      .pal(p, 1.3)
      .add(0.9)
      .rot(0.52)
      .fade(0, 0.3);
    F.sp
      .s(S('hex'))
      .p(X, y, Z)
      .life(0.36, 0.08)
      .size(0.7 * k, 1.5 * k, 4)
      .pal(p, 1)
      .add(0.9)
      .rot(0.52)
      .fade(0, 0.3);
    F.sp
      .s(S('star4'))
      .p(X, y + 0.3 * k, Z)
      .life(0.2)
      .size(1.6 * k, 0.6 * k, 3, 0.6)
      .pal(PAL.white, 1.6)
      .add(0.6)
      .rot(0.4)
      .fade(0, 0.97);
    sparks(F, X, y, Z, 9, 7.5 * k, PAL.steel, { dir: 0.3, size: 0.1 * k });
    F.light(p[1], 20, 0.25);
  },
  stagger(F) {
    const p = F.pal ?? PAL.gold,
      k = F.k,
      y = F.cy,
      h = F.gy + 2.55 * k;
    pop(F, F.x, y, F.z, 0.95 * k, p);
    ringFace(F, F.x, y, F.z, 2.2 * k, PAL.res, 0.4, 0.02, 0.2, ARC.bell);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      F.sp
        .s(S('star5'))
        .p(F.x + Math.sin(a) * 0.85 * k, h + (i % 2) * 0.12, F.z + Math.cos(a) * 0.85 * k)
        .orbit(F.x, h, F.z, 5.2)
        .life(1.5, 0.08)
        .size(0.25 * k, 0.25 * k, 1, 0.15)
        .rot(0.2, 2.5)
        .pal(p, 1.35)
        .add(0.1)
        .popIn(0.12, 0.95)
        .halo(0.5);
    }
    F.ar
      .s(ARC.wind)
      .p(F.x, h - 0.25, F.z)
      .life(1.4, 0.08)
      .r(0.85 * k, 0.85 * k, 0, 0.5 * k)
      .pal(p, 1)
      .add(0.8)
      .fade(0.1, 0.8)
      .k(1, 0.3);
    F.dc
      .s(S('crack1'))
      .p(F.x, F.gy + 0.05, F.z)
      .flat()
      .life(1.1)
      .size(0.6 * k, 1.5 * k, 6)
      .rot(F.r(0, 6))
      .pal(p, 1.3)
      .add(0.3)
      .fade(0, 0.5);
    debris(F, SOLID.rock, F.x, F.gy + 0.1, F.z, 6, 4, 0.22 * k, PAL.rock);
  },
  // ---- chimes
  ember(F) {
    const p = F.pal ?? PAL.fire,
      k = F.k,
      y = F.cy,
      d = F.fast ? 0 : 0.13;
    if (d) gather(F, F.x, y, F.z, 10, 2 * k, p, 0.16);
    F.sp
      .s(S('glow'))
      .p(F.x, y, F.z)
      .life(0.16)
      .size(1.2 * k, 0.3 * k)
      .pal(p, 1)
      .add(1)
      .halo(1);
    pop(F, F.x, y, F.z, 1.5 * k, p, d);
    ringFlat(F, F.x, F.gy + 0.08, F.z, 3 * k, p, 0.42, d, 0.5);
    pool(F, F.x, F.gy, F.z, 3.4 * k, p, 0.8, 1, d);
    F.dc
      .s(S('impact'))
      .p(F.x, F.gy + 0.04, F.z)
      .flat()
      .life(1.8, d)
      .size(0.8 * k, 1.7 * k, 6)
      .rot(F.r(0, 6))
      .pal([0xff7a1c, 0x3a1a1e, 0x1c1018], 0.9)
      .add(0)
      .fade(0, 0.45)
      .halo(0);
    for (let i = F.n(13); i--;) {
      F.dirn(0.55);
      const s = F.r(0.55, 1.05) * k;
      F.sp
        .s(S(F.pick(FL)))
        .p(F.x + F.rx * 0.35 * k, y - 0.35 * k + F.ry * 0.35 * k, F.z + F.rz * 0.35 * k)
        .v(F.rx * 4.2 * k, F.ry * 3.2 * k + 1.4, F.rz * 4.2 * k)
        .g(4, 3.4)
        .life(F.r(0.42, 0.72), d + F.r(0, 0.07))
        .size(s * 0.45, s * 1.15, 4)
        .asp(F.r(0, 1) < 0.5 ? 1.25 : -1.25)
        .rot(-F.rx * 0.3, F.r(-0.8, 0.8))
        .pal(p, 1.5)
        .add(0.18)
        .fade(0, 0.18);
    }
    smokeUp(F, F.x, y + 0.3 * k, F.z, 6, 0.85 * k, PAL.soot, { d: d + 0.2, life: 1, rise: 2.4, rad: 0.8 * k });
    for (let i = F.n(14); i--;) {
      F.dirn(0.7);
      F.sp
        .s(S('dot'))
        .p(F.x + F.rx * 0.5, y, F.z + F.rz * 0.5)
        .v(F.rx * 3, F.ry * 5, F.rz * 3)
        .g(2.5, 1.6)
        .life(F.r(0.7, 1.4), d)
        .size(0.075 * k, 0.02)
        .wob(0.35, F.r(4, 8))
        .pal(p, 2)
        .add(0.6)
        .fade(0, 0.8);
    }
    F.light(0xff8a2a, 85, 0.55, 20, d);
  },
  frost(F) {
    const p = F.pal ?? PAL.frost,
      k = F.k,
      y = F.cy,
      g = F.gy,
      d = F.fast ? 0 : 0.12;
    F.dc
      .s(S('snow'))
      .p(F.x, g + 0.06, F.z)
      .flat()
      .life(1.35)
      .size(0.4 * k, 2.3 * k, 6)
      .rot(F.r(0, 6), 0.15)
      .pal(p, 1.15)
      .add(0.5)
      .fade(0, 0.6);
    if (d) gather(F, F.x, y, F.z, 8, 1.8 * k, p, 0.15, 'diamond', 0.12);
    crystals(F, F.x, g, F.z, 7, 1.05 * k, 1.9 * k, PAL.ice, 1.05, d);
    crystals(F, F.x, g, F.z, 9, 1.75 * k, 0.95 * k, PAL.ice, 0.95, d + 0.05);
    ringFlat(F, F.x, g + 0.1, F.z, 3 * k, p, 0.5, d, 0.4);
    F.sp
      .s(S('snow'))
      .p(F.x, y + 0.2 * k, F.z)
      .life(0.34, d)
      .size(0.5 * k, 1.8 * k, 5)
      .pal(p, 1.5)
      .add(0.6)
      .rot(0, 0.8)
      .fade(0, 0.35);
    F.sp
      .s(S('glow'))
      .p(F.x, y, F.z)
      .life(0.35, d)
      .size(2.6 * k, 1.6 * k)
      .pal(p, 0.8)
      .add(1)
      .halo(1)
      .fade(0, 0.1);
    dustRing(F, F.x, g, F.z, 9, 4.2 * k, 0.62 * k, [0xffffff, 0xcdeeff, 0x7fb8e6], { d, life: 0.85, rise: 0.4 });
    for (let i = F.n(8); i--;) {
      F.dirn(0.8);
      F.sp
        .s(S('diamond'))
        .p(F.x, y, F.z)
        .v(F.rx * 7, F.ry * 7, F.rz * 7)
        .g(-15, 1.2)
        .life(0.6, d)
        .size(0.14 * k, 0.05)
        .rot(F.r(0, 6), F.r(-9, 9))
        .pal(p, 1.4)
        .add(0.3)
        .fade(0, 0.9);
    }
    for (let i = F.n(9); i--;) {
      F.dirn(0.4);
      F.sp
        .s(S('snow'))
        .p(F.x + F.rx * 1.5 * k, y + F.ry * k + 0.6, F.z + F.rz * 1.5 * k)
        .v(0, -0.5, 0)
        .life(F.r(0.8, 1.3), d + F.r(0.1, 0.5))
        .size(0.17 * k, 0.12 * k, 1, 0.4)
        .wob(0.25, 3)
        .rot(0, F.r(-2, 2))
        .pal(p, 1.3)
        .add(0.5)
        .fade(0.1, 0.8);
    }
    for (let i = F.n(9); i--;) {
      const a = F.r(0, TAU),
        q = 1.3 * k;
      F.sp
        .s(S('shard'))
        .p(F.x + Math.sin(a) * q, g + F.r(0.2, 1.3) * k, F.z + Math.cos(a) * q)
        .v(Math.sin(a) * 3, F.r(1, 3), Math.cos(a) * 3)
        .g(-13, 0.8)
        .life(0.5, d + 0.82 + F.r(0, 0.1))
        .size(0.16 * k, 0.06)
        .rot(F.r(0, 6), F.r(-9, 9))
        .pal(p, 1.2)
        .add(0.2)
        .fade(0, 0.9)
        .floor(g);
    }
    F.light(0x7fd8ff, 45, 0.5, 16, d);
  },
  volt(F) {
    const p = F.pal ?? PAL.volt,
      k = F.k,
      g = F.gy,
      y = F.cy,
      V = F.v,
      d = F.fast ? 0 : 0.12;
    F.sp
      .s(S('star4'))
      .p(F.x, g + 6.5 * k, F.z)
      .life(0.16)
      .size(0.2, 1.3 * k, 3)
      .pal(p, 1.6)
      .add(0.9)
      .rot(0, 5);
    pool(F, F.x, g, F.z, 1.6 * k, p, 0.2, 0.8);
    for (let i = 0; i < 3; i++) {
      const ox = F.r(-0.5, 0.5) * i * k,
        oz = F.r(-0.5, 0.5) * i * k;
      V.bolt(F.x + F.r(-1.6, 1.6) * k, g + 8.5 * k, F.z + F.r(-1.6, 1.6) * k, F.x + ox, g + 0.1, F.z + oz, {
        width: (i ? 0.13 : 0.24) * k,
        life: i ? 0.2 : 0.36,
        pal: p,
        delay: d + i * 0.07,
        branches: i ? 1 : 4,
        points: 12,
        jag: 1,
      });
    }
    pop(F, F.x, g + 0.7 * k, F.z, 1.4 * k, p, d);
    pop(F, F.x, y, F.z, 0.8 * k, PAL.gold, d + 0.12);
    ringFlat(F, F.x, g + 0.08, F.z, 2.8 * k, p, 0.32, d, 0.3);
    F.dc
      .s(S('crack2'))
      .p(F.x, g + 0.05, F.z)
      .flat()
      .life(1, d)
      .size(0.9 * k, 1.9 * k, 7)
      .rot(F.r(0, 6))
      .pal(p, 1.6)
      .add(0.55)
      .fade(0, 0.35);
    pool(F, F.x, g, F.z, 3.4 * k, p, 0.5, 1.1, d);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + F.r(0, 1),
        r1 = F.r(1.2, 2.1) * k,
        h = F.r(0.1, 1.8) * k;
      V.bolt(
        F.x + Math.sin(a) * 0.35 * k,
        y + F.r(-0.8, 0.6) * k,
        F.z + Math.cos(a) * 0.35 * k,
        F.x + Math.sin(a) * r1,
        g + h,
        F.z + Math.cos(a) * r1,
        {
          width: 0.06 * k,
          life: F.r(0.1, 0.2),
          pal: p,
          delay: d + 0.08 + i * 0.075,
          branches: 1,
          points: 6,
          jag: 1.3,
          glow: 1.6,
        },
      );
    }
    sparks(F, F.x, g + 0.5 * k, F.z, 16, 11 * k, p, { up: 0.8, size: 0.12 * k, d, floor: g, life: 0.6 });
    F.light(0xe8d8ff, 110, 0.32, 24, d);
  },
  mend(F) {
    const p = F.pal ?? PAL.mend,
      k = F.k,
      g = F.gy;
    runeCircle(F, F.x, g, F.z, 1.65 * k, p, 1.25, { spin: 0.7 });
    F.ar
      .s(ARC.wall)
      .p(F.x, g + 0.03, F.z)
      .life(1.15, 0.08)
      .r(1.35 * k, 1.25 * k, 0, 3.4 * k)
      .pal(p, 1.25)
      .add(0.7)
      .fade(0.15, 0.4)
      .spin(0.6);
    pool(F, F.x, g, F.z, 2.5 * k, p, 1.1, 0.7);
    F.sp
      .s(S('plus'))
      .p(F.x, g + 2.7 * k, F.z)
      .v(0, 1, 0)
      .g(0, 2)
      .life(0.9, 0.18)
      .size(0.15 * k, 0.72 * k, 6)
      .rot(-0.5, 0.9)
      .pal(p, 1.5)
      .add(0.25)
      .fade(0, 0.5)
      .halo(0.9);
    for (let i = F.n(12); i--;) {
      const a = F.r(0, TAU),
        r = F.r(0.5, 1.3) * k;
      F.sp
        .s(S(i % 3 ? 'leaf1' : 'plus'))
        .p(F.x + Math.sin(a) * r, g + F.r(0, 0.6), F.z + Math.cos(a) * r)
        .v(0, F.r(1.4, 3), 0)
        .orbit(F.x, g, F.z, F.r(1.4, 2.6))
        .life(F.r(0.8, 1.25), F.r(0, 0.35))
        .size(0.17 * k, 0.13 * k, 1, 0.4)
        .rot(F.r(-0.6, 0.6), F.r(-2, 2))
        .pal(p, 1.3)
        .add(0.25)
        .popIn(0.1, 0.85)
        .halo(0.5);
    }
    twinkles(F, F.x, F.cy, F.z, 10, 1.1 * k, p, { life: 0.7, size: 0.24 * k, up: 1.4, d: 0.15 });
    F.light(p[1], 20, 0.8);
  },
  ward(F) {
    const p = F.pal ?? PAL.ward,
      k = F.k,
      g = F.gy;
    F.ar
      .s(ARC.dome)
      .p(F.x, g, F.z)
      .life(1.25)
      .r(0, 1.7 * k, 0, 2.75 * k)
      .pal(p, 1.15)
      .add(0.75)
      .fade(0, 0.7)
      .scale(1.12, 1, 6);
    runeCircle(F, F.x, g, F.z, 1.95 * k, p, 1.2, { spin: -0.6 });
    pool(F, F.x, g, F.z, 2.6 * k, p, 0.9, 0.6);
    F.sp
      .s(S('shield'))
      .p(F.x, F.cy + 0.35 * k, F.z)
      .life(0.7, 0.1)
      .size(1.5 * k, 0.78 * k, 6)
      .pal(p, 1.5)
      .add(0.35)
      .fade(0.05, 0.55)
      .halo(0.9);
    ringFlat(F, F.x, g + 0.08, F.z, 2.7 * k, p, 0.45, 0.06, 0.25);
    twinkles(F, F.x, F.cy, F.z, 8, 1.5 * k, p, { d: 0.2 });
    F.light(p[1], 22, 0.6);
  },
  quake(F) {
    const p = F.pal ?? PAL.amber,
      k = F.k,
      g = F.gy;
    F.dc
      .s(S('crack1'))
      .p(F.x, g + 0.05, F.z)
      .flat()
      .life(1.7)
      .size(0.5 * k, 3.6 * k, 7)
      .rot(F.r(0, 6))
      .pal(p, 1.7)
      .add(0.25)
      .fade(0, 0.5)
      .halo(0.5);
    F.dc
      .s(S('crack2'))
      .p(F.x, g + 0.045, F.z)
      .flat()
      .life(1.6, 0.05)
      .size(0.4 * k, 2.7 * k, 7)
      .rot(F.r(0, 6))
      .pal([0x5a3a28, 0x3c2620, 0x2a1a1c], 1)
      .add(0)
      .fade(0, 0.55)
      .halo(0);
    for (let j = 0; j < 2; j++) {
      const n = j ? 9 : 6,
        rad = (j ? 2.3 : 1.05) * k,
        h = (j ? 1.05 : 1.9) * k;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + F.r(-0.3, 0.3),
          q = rad * F.r(0.85, 1.15),
          hh = h * F.r(0.7, 1.2),
          l = F.r(0.2, 0.55);
        F.so
          .s(SOLID.rock)
          .p(F.x + Math.sin(a) * q, g + 0.1, F.z + Math.cos(a) * q)
          .size(hh * 0.8, hh * 1.5, hh * 0.7)
          .pal(PAL.rock)
          .life(F.r(0.95, 1.2), 0.05 + j * 0.09 + F.r(0, 0.05))
          .grow(0.12, F.tilt(Math.cos(a) * l, -Math.sin(a) * l));
      }
    }
    ringFlat(F, F.x, g + 0.1, F.z, 4.6 * k, [0xfff0cf, 0xe0b070, 0x8a5a34], 0.6, 0.04, 0.5);
    dustRing(F, F.x, g, F.z, 13, 7.5 * k, 0.95 * k, PAL.dust, { life: 0.95, d: 0.05, rise: 1 });
    dustRing(F, F.x, g, F.z, 7, 3 * k, 0.8 * k, PAL.dust, { life: 1.1, d: 0.14, rise: 2.4 });
    debris(F, SOLID.rock, F.x, g + 0.2, F.z, 12, 5.5, 0.3 * k, PAL.rock, { up: 1.7, life: 1.5 });
    F.light(0xffa040, 40, 0.4);
  },
  haste(F) {
    const p = F.pal ?? PAL.haste,
      k = F.k,
      g = F.gy;
    F.ar
      .s(ARC.wind)
      .p(F.x, g, F.z)
      .life(0.95)
      .r(1.15 * k, 0.95 * k, 0, 2.9 * k)
      .pal(p, 1.4)
      .add(0.6)
      .fade(0.05, 0.6)
      .k(2, 1.6, 0.35, 0.8);
    ringFlat(F, F.x, g + 0.08, F.z, 2.1 * k, p, 0.4);
    ringFlat(F, F.x, g + 0.5 * k, F.z, 1.7 * k, p, 0.45, 0.12, 0.2);
    pool(F, F.x, g, F.z, 2.2 * k, p, 0.7, 0.7);
    for (let i = 0; i < 3; i++)
      F.sp
        .s(S('chevron'))
        .p(F.x, g + (0.7 + i * 0.15) * k, F.z)
        .v(0, 4.4, 0)
        .g(0, 2.2)
        .life(0.6, 0.05 + i * 0.13)
        .size(0.3 * k, 0.72 * k, 5)
        .pal(p, 1.4)
        .add(0.35)
        .fade(0.03, 0.4)
        .halo(0.7);
    for (let i = F.n(10); i--;) {
      const a = F.r(0, TAU),
        r = F.r(0.7, 1.4) * k;
      F.sp
        .s(S('spark'))
        .p(F.x + Math.sin(a) * r, g + F.r(0, 1), F.z + Math.cos(a) * r)
        .v(0, F.r(5, 10), 0)
        .g(0, 1.4)
        .life(F.r(0.3, 0.5), F.r(0, 0.4))
        .size(0.09 * k, 0.04)
        .vel(8)
        .pal(p, 1.6)
        .add(0.6)
        .fade(0.03, 0.7);
    }
    F.light(p[1], 16, 0.5);
  },
  leech(F, o) {
    const p = F.pal ?? PAL.leech,
      k = F.k,
      y = F.cy,
      T = F.tp;
    const tx = T.x,
      ty = o.target ? T.y + (T.y - F.gy < 0.45 ? 1.15 : 0) : F.gy + 3,
      tz = T.z;
    F.sp
      .s(S('swirl'))
      .p(F.x, y, F.z)
      .life(0.6)
      .size(1.6 * k, 0.3 * k, 1.6)
      .rot(0, -9)
      .pal(p, 1.1)
      .add(0.3)
      .fade(0.05, 0.6);
    F.sp
      .s(S('impact2'))
      .p(F.x, y, F.z)
      .life(0.2)
      .size(0.4 * k, 1.2 * k, 5)
      .pal(p, 1.5)
      .add(0.35)
      .rot(F.r(0, 6))
      .fade(0, 0.3);
    ringFace(F, F.x, y, F.z, 1.7 * k, p, 0.35);
    for (let i = 0; i < 3; i++)
      F.v.stream(F.x, y + (i - 1) * 0.3, F.z, tx, ty, tz, {
        width: (i ? 0.2 : 0.34) * k,
        life: 0.95,
        delay: 0.06 + i * 0.1,
        pal: p,
        bow: 1 + i * 0.35,
        side: (i - 1) * 1.3,
      });
    for (let i = F.n(16); i--;) {
      F.dirn();
      F.sp
        .s(S(i % 4 ? 'dot' : 'drop'))
        .p(F.x + F.rx * 0.8 * k, y + F.ry * 0.9 * k, F.z + F.rz * 0.8 * k)
        .v(F.rx * 3, F.ry * 2 + 1.5, F.rz * 3)
        .g(0, 2)
        .to(tx, ty, tz)
        .life(F.r(0.65, 0.95), F.r(0, 0.4))
        .size(0.13 * k, 0.09 * k)
        .pal(p, 1.6)
        .add(0.3)
        .fade(0.05, 0.92)
        .wob(0.3, 6);
    }
    if (o.target) {
      F.sp
        .s(S('star4'))
        .p(tx, ty, tz)
        .life(0.35, 0.8)
        .size(0.3, 1.2 * k, 4, 0.5)
        .pal(p, 1.5)
        .add(0.6)
        .rot(0, 2);
      F.ar
        .s(ARC.shock)
        .p(tx, ty, tz)
        .q(F.toCam(tx, ty, tz))
        .life(0.4, 0.8)
        .r(0.9 * k, 1.3 * k)
        .scale(1.2, 0.5, 1)
        .pal(PAL.mend, 1.2)
        .add(0.6)
        .fade(0.05, 0.4)
        .k(0, 0, 0.8);
      twinkles(F, tx, ty, tz, 7, 0.9, PAL.mend, { d: 0.8 });
    }
    F.light(p[1], 22, 0.5);
  },
  // ---- resonance, the bell
  resonance_charge(F) {
    const p = F.pal ?? PAL.res,
      k = F.k,
      g = F.gy,
      y = F.cy;
    runeCircle(F, F.x, g, F.z, 2.1 * k, p, 1.5, { spin: 1.2 });
    for (let i = 0; i < 4; i++)
      F.ar
        .s(ARC.bell)
        .p(F.x, g + 0.1, F.z)
        .life(0.5, i * 0.27)
        .r(0.8 * k, 3 * k)
        .scale(1.1, 0.25, 1.3)
        .pal(i % 2 ? p : PAL.gold, 1.2)
        .add(0.8)
        .fade(0.12, 0.75);
    F.ar
      .s(ARC.wall)
      .p(F.x, g, F.z)
      .life(1.45, 0.1)
      .r(0.95 * k, 0.55 * k, 0, 4.6 * k)
      .pal(p, 1.1)
      .add(0.9)
      .fade(0.5, 0.8)
      .spin(2);
    F.ar
      .s(ARC.wind)
      .p(F.x, g, F.z)
      .life(1.35, 0.1)
      .r(1.5 * k, 0.7 * k, 0, 3.4 * k)
      .pal(PAL.gold, 1.3)
      .add(0.7)
      .fade(0.2, 0.8)
      .k(2, 2.2, 0.35, 0.6);
    for (let i = F.n(30); i--;) {
      const a = F.r(0, TAU),
        r = F.r(1.6, 3.2) * k;
      F.sp
        .s(S(i % 3 ? 'spark' : 'diamond'))
        .p(F.x + Math.sin(a) * r, g + F.r(0, 3) * k, F.z + Math.cos(a) * r)
        .v(Math.cos(a) * 4, F.r(0, 1.5), -Math.sin(a) * 4)
        .g(0, 1.5)
        .to(F.x, y, F.z)
        .life(F.r(0.45, 0.7), F.r(0, 0.9))
        .size(0.13 * k, 0.06 * k)
        .vel(5)
        .pal(i % 4 ? p : PAL.gold, 1.7)
        .add(0.5)
        .fade(0.08, 0.95);
    }
    F.sp
      .s(S('glow'))
      .p(F.x, y, F.z)
      .life(1.45)
      .size(0.2, 2.6 * k, 0.7)
      .pal(p, 0.9)
      .add(1)
      .halo(1)
      .fade(0.2, 0.9);
    F.sp
      .s(S('bell'))
      .p(F.x, y + 1.9 * k, F.z)
      .life(0.55, 1.1)
      .size(0.2 * k, 0.75 * k, 6)
      .pal(PAL.gold, 1.6)
      .add(0.3)
      .fade(0, 0.5)
      .halo(1);
    F.sp
      .s(S('star6'))
      .p(F.x, y, F.z)
      .life(0.35, 1.32)
      .size(0.5 * k, 2.6 * k, 5, 0.4)
      .pal(p, 1.8)
      .add(0.7)
      .rot(0, 1);
    ringFace(F, F.x, y, F.z, 3 * k, p, 0.4, 1.34, 0.2);
    F.light(p[1], 60, 0.5, 18, 1.3);
    F.light(p[1], 14, 1.4);
  },
  bellwave(F) {
    const k = F.k,
      g = F.gy,
      y = F.cy + 0.3 * k,
      p = F.pal ?? PAL.gold; // the strike
    F.sp
      .s(S('star6'))
      .p(F.x, y, F.z)
      .life(0.4)
      .size(0.6 * k, 2.8 * k, 6, 0.5)
      .pal(PAL.white, 1.7)
      .add(0.8)
      .rot(0, 0.7);
    F.sp
      .s(S('bell'))
      .p(F.x, y + 1.7 * k, F.z)
      .life(0.8, 0.03)
      .size(0.5 * k, 1.1 * k, 7)
      .pal(p, 1.5)
      .add(0.3)
      .fade(0, 0.42)
      .halo(1);
    F.sp
      .s(S('glow'))
      .p(F.x, y, F.z)
      .life(0.7)
      .size(4 * k, 2 * k)
      .pal(p, 0.8)
      .add(1)
      .halo(1)
      .fade(0, 0.05);
    for (let i = 0; i < 4; i++) {
      const d = i * 0.15,
        R = (7.4 - i * 0.9) * k;
      F.ar
        .s(ARC.bell)
        .p(F.x, g + 0.14 + i * 0.03, F.z)
        .life(1.05 + i * 0.05, d)
        .r(0.6 * R, R, 0, 0.28 * k)
        .scale(0.08, 1, 2.6)
        .pal(p, 1.55 - i * 0.15)
        .add(0.55)
        .fade(0, 0.32)
        .k(0, 0, 0.5, i ? 0.6 : 1.2);
      F.ar
        .s(ARC.bell)
        .p(F.x, y, F.z)
        .q(F.toCam(F.x, y, F.z))
        .life(0.75, d + 0.02)
        .r(1.6 * k, (3.7 - i * 0.35) * k)
        .scale(0.12, 1, 2.8)
        .pal(i % 2 ? PAL.res : p, 1.1)
        .add(0.85)
        .fade(0, 0.2)
        .k(0, 0, 5 * k, 0.4);
    }
    F.ar
      .s(ARC.wall)
      .p(F.x, g, F.z)
      .life(0.7)
      .r(6.6 * k, 7 * k, 0, 1.15 * k)
      .scale(0.1, 1, 2.6)
      .pal(p, 1)
      .add(0.9)
      .fade(0, 0.15);
    dustRing(F, F.x, g, F.z, 14, 15 * k, 0.5 * k, PAL.dust, { life: 0.6, rise: 0.5, r0: 1 * k });
    for (let i = F.n(34); i--;) {
      const a = F.r(0, TAU),
        v = F.r(3, 10) * k;
      F.sp
        .s(S(F.pick(['diamond', 'star4', 'dot'])))
        .p(F.x + Math.sin(a) * 0.5, g + F.r(0.3, 2) * k, F.z + Math.cos(a) * 0.5)
        .v(Math.sin(a) * v, F.r(0.5, 3.4), Math.cos(a) * v)
        .g(0.7, 2.2)
        .life(F.r(0.8, 1.7), F.r(0, 0.25))
        .size(F.r(0.1, 0.24) * k, 0.04)
        .wob(0.35, F.r(2, 5))
        .rot(F.r(-0.3, 0.3), F.r(-3, 3))
        .pal(PAL.res, 1.7)
        .add(0.45)
        .fade(0.04, 0.8)
        .halo(0.6);
    }
    F.light(0xffd070, 95, 0.8, 26);
  },
  shadow_bolt(F) {
    const p = F.pal ?? PAL.murk,
      k = F.k,
      y = F.cy;
    F.sp
      .s(S('swirl'))
      .p(F.x, y, F.z)
      .life(0.2)
      .size(1.9 * k, 0.3 * k, 1)
      .rot(0, -14)
      .pal(PAL.murkDark, 1)
      .add(0.1);
    pop(F, F.x, y, F.z, 1.15 * k, p, 0.06);
    F.sp
      .s(S('mask'))
      .p(F.x, y + 0.1, F.z)
      .v(0, 0.8, 0)
      .life(0.6, 0.08)
      .size(0.6 * k, 1.35 * k, 5)
      .pal(p, 1.2)
      .add(0.2)
      .fade(0, 0.22)
      .halo(0.9);
    ringFace(F, F.x, y, F.z, 2 * k, p, 0.38, 0.07);
    for (let i = F.n(9); i--;) {
      F.dirn(0.2);
      F.sp
        .s(S(i % 2 ? 'wisp' : F.pick(PF)))
        .p(F.x + F.rx * 0.3, y + F.ry * 0.3, F.z + F.rz * 0.3)
        .v(F.rx * 4.5, F.ry * 4, F.rz * 4.5)
        .g(1.5, 3)
        .life(F.r(0.55, 0.95), 0.07)
        .size(0.25 * k, 0.7 * k, 4)
        .asp(F.rx > 0 ? 1 : -1)
        .rot(F.r(-0.5, 0.5), F.r(-2, 2))
        .pal(i % 2 ? p : PAL.murkDark, i % 2 ? 1.3 : 1)
        .add(i % 2 ? 0.3 : 0)
        .fade(0, 0.25)
        .halo(0.3);
    }
    sparks(F, F.x, y, F.z, 10, 8 * k, p, { d: 0.06, g: -4 });
    F.light(p[1], 40, 0.4, 14, 0.06);
  },
  summon(F) {
    const p = F.pal ?? PAL.murk,
      k = F.k,
      g = F.gy;
    runeCircle(F, F.x, g, F.z, 2 * k, p, 1.7, { spin: 1 });
    F.dc
      .s(S('swirl'))
      .p(F.x, g + 0.05, F.z)
      .flat()
      .life(1.5, 0.1)
      .size(0.2, 1.7 * k, 3)
      .rot(0, 4)
      .pal(PAL.murkDark, 1)
      .add(0)
      .fade(0.2, 0.6);
    F.ar
      .s(ARC.beam)
      .p(F.x, g, F.z)
      .life(0.75, 0.55)
      .r(0.55 * k, 0.8 * k, 0, 7 * k)
      .pal(p, 1.05)
      .add(0.75)
      .fade(0.05, 0.35)
      .scale(1.5, 0.7, 2);
    F.ar
      .s(ARC.wall)
      .p(F.x, g, F.z)
      .life(1.2, 0.4)
      .r(1.6 * k, 1.75 * k, 0, 2.6 * k)
      .pal(p, 1)
      .add(0.8)
      .fade(0.15, 0.4)
      .spin(-1.4);
    for (let i = F.n(12); i--;) {
      const a = F.r(0, TAU);
      F.sp
        .s(S(i % 3 ? 'wisp' : 'diamond'))
        .p(F.x + Math.sin(a) * 1.7 * k, g + 0.1, F.z + Math.cos(a) * 1.7 * k)
        .v(-Math.sin(a) * 0.8, F.r(1.6, 3.6), -Math.cos(a) * 0.8)
        .orbit(F.x, g, F.z, 3)
        .life(F.r(0.7, 1.1), F.r(0, 0.6))
        .size(0.3 * k, 0.16 * k)
        .asp(-1)
        .rot(1)
        .pal(p, 1.3)
        .add(0.4)
        .fade(0.06, 0.5);
    }
    pop(F, F.x, g + 1 * k, F.z, 1.1 * k, p, 0.6);
    smokeUp(F, F.x, g + 0.3, F.z, 8, 0.8 * k, PAL.murkDark, { d: 0.62, rad: 1.1 * k });
    ringFlat(F, F.x, g + 0.1, F.z, 3.2 * k, p, 0.5, 0.6);
    F.light(p[1], 60, 0.5, 16, 0.58);
  },
  death_murk(F) {
    const p = F.pal ?? PAL.murk,
      k = F.k,
      g = F.gy;
    F.dc
      .s(S('swirl'))
      .p(F.x, g + 0.06, F.z)
      .flat()
      .life(1.75)
      .size(0.3 * k, 1.9 * k, 3, 0.2)
      .rot(0, 5.5)
      .pal(p, 1)
      .add(0.25)
      .fade(0.1, 0.72)
      .halo(0.7);
    F.dc
      .s(S('dot'))
      .p(F.x, g + 0.05, F.z)
      .flat()
      .life(1.6, 0.05)
      .size(0.2 * k, 1.25 * k, 3, 0.3)
      .pal(PAL.murkDark, 0.7)
      .add(0)
      .fade(0.15, 0.7)
      .soft();
    for (let i = F.n(58); i--;) {
      const h = F.r(0.1, 2.3) * k,
        a = F.r(0, TAU),
        r = F.r(0.1, 0.62) * k,
        big = i % 5 === 0;
      F.sp
        .s(S(big ? 'wisp' : F.pick(['diamond', 'dot', 'shard'])))
        .p(F.x + Math.sin(a) * r, g + h, F.z + Math.cos(a) * r)
        .v(Math.sin(a) * 3.4, F.r(0.6, 2.6), Math.cos(a) * 3.4)
        .g(0, 1.6)
        .to(F.x, g - 0.15, F.z)
        .life(F.r(0.75, 1.15), (1 - h / (2.3 * k)) * 0.1 + (h / (2.3 * k)) * 0.5)
        .size((big ? 0.42 : F.r(0.14, 0.3)) * k, 0.08 * k)
        .wob(0.3, 5)
        .rot(F.r(0, 6), F.r(-6, 6))
        .pal(p, 1.6)
        .add(0.3)
        .fade(0.05, 0.95)
        .halo(0.6);
    }
    smokeUp(F, F.x, F.cy, F.z, 5, 0.62 * k, PAL.murkDark, { life: 0.6, rise: 0.7, rad: 0.5 * k });
    F.sp
      .s(S('mask'))
      .p(F.x, g + 1.7 * k, F.z)
      .v(0, 1.7, 0)
      .g(0, 1)
      .life(0.95, 0.12)
      .size(0.35 * k, 0.75 * k, 3)
      .pal(p, 1.1)
      .add(0.55)
      .fade(0.1, 0.3);
    F.sp
      .s(S('star4'))
      .p(F.x, g + 0.3, F.z)
      .life(0.4, 1.5)
      .size(0.2, 1.25 * k, 5, 0.6)
      .pal(p, 1.9)
      .add(0.8);
    ringFlat(F, F.x, g + 0.08, F.z, 1.9 * k, p, 0.4, 1.5, 0.25);
    F.light(p[1], 26, 0.4, 12, 1.5);
  },
  levelup(F) {
    const p = F.pal ?? PAL.gold,
      k = F.k,
      g = F.gy;
    runeCircle(F, F.x, g, F.z, 1.9 * k, p, 1.7, { spin: 0.9 });
    F.ar
      .s(ARC.wall)
      .p(F.x, g, F.z)
      .life(1.5)
      .r(1.25 * k, 1.35 * k, 0, 5 * k)
      .pal(p, 1.2)
      .add(0.85)
      .fade(0.06, 0.4)
      .spin(0.8);
    F.ar
      .s(ARC.wind)
      .p(F.x, g, F.z)
      .life(1.5, 0.05)
      .r(1.6 * k, 1.3 * k, 0, 4 * k)
      .pal(p, 1.6)
      .add(0.6)
      .fade(0.1, 0.65)
      .k(2, 1.4, 0.35, 0.5);
    for (let i = 0; i < 3; i++)
      F.ar
        .s(ARC.bell)
        .p(F.x, g + 0.3 + i * 0.85 * k, F.z)
        .life(0.7, 0.1 + i * 0.16)
        .r(1 * k, 2.3 * k)
        .scale(0.4, 1, 3)
        .pal(i === 1 ? PAL.res : p, 1.4)
        .add(0.7)
        .fade(0, 0.25);
    F.sp
      .s(S('star6'))
      .p(F.x, g + 3.3 * k, F.z)
      .life(0.8, 0.35)
      .size(0.3 * k, 1.9 * k, 6, 0.55)
      .pal(p, 1.8)
      .add(0.6)
      .rot(0, 0.8)
      .halo(1);
    F.sp
      .s(S('fan'))
      .p(F.x, g + 3.3 * k, F.z)
      .life(1, 0.37)
      .size(1 * k, 4 * k, 4)
      .pal(p, 1.2)
      .add(1)
      .rot(0, 0.5)
      .fade(0, 0.35)
      .halo(1.8);
    twinkles(F, F.x, F.cy + 0.8 * k, F.z, 18, 1.7 * k, p, { life: 0.9, size: 0.32 * k, up: 2, d: 0.1 });
    for (let i = F.n(12); i--;) {
      const a = F.r(0, TAU),
        v = F.r(2, 4.4);
      F.sp
        .s(S('star5'))
        .p(F.x, g + 3.2 * k, F.z)
        .v(Math.sin(a) * v, F.r(2, 5), Math.cos(a) * v)
        .g(-9, 0.8)
        .life(F.r(0.9, 1.3), 0.38)
        .size(0.2 * k, 0.12 * k, 1, 0.3)
        .rot(F.r(0, 6), F.r(-6, 6))
        .pal(i % 3 ? p : PAL.res, 1.4)
        .add(0.15)
        .fade(0, 0.97)
        .floor(g);
    }
    F.light(p[1], 45, 1);
  },
  // ---- traversal
  dust_run(F) {
    const p = F.pal ?? PAL.dust,
      k = F.k;
    for (let i = F.n(2); i--;) {
      const s = F.r(0.2, 0.34) * k;
      F.sp
        .s(S(i ? 'dustCurl' : F.pick(PF)))
        .p(F.x + F.r(-0.15, 0.15), F.gy + s * 0.5, F.z + F.r(-0.15, 0.15))
        .v((F.hasDir ? -F.dx * 1.2 : 0) + F.r(-0.5, 0.5), F.r(0.5, 1.1), (F.hasDir ? -F.dz * 1.2 : 0) + F.r(-0.5, 0.5))
        .g(0, 3)
        .life(F.r(0.32, 0.5))
        .size(s * 0.35, s, 4)
        .rot(F.r(-0.4, 0.4), F.r(-1, 1))
        .asp(i ? 1 : -1)
        .pal(p, 1)
        .fade(0.02, 0.25)
        .halo(0)
        .lit()
        .floor(F.gy);
    }
  },
  dust_land(F) {
    const p = F.pal ?? PAL.dust,
      k = F.k;
    dustRing(F, F.x, F.gy, F.z, 9, 4 * k, 0.42 * k, p, { life: 0.5, rise: 0.5, r0: 0.3 });
    ringFlat(F, F.x, F.gy + 0.06, F.z, 1.35 * k, p, 0.26, 0, 0.3).add(0.2);
  },
  dust_skid(F) {
    const p = F.pal ?? PAL.dust,
      k = F.k;
    for (let i = F.n(6); i--;) {
      const s = F.r(0.28, 0.5) * k,
        v = F.r(1.5, 5);
      F.sp
        .s(S(i % 2 ? 'dustCurl' : F.pick(PF)))
        .p(F.x + F.r(-0.2, 0.2), F.gy + s * 0.5, F.z + F.r(-0.2, 0.2))
        .v(F.dx * v + F.r(-0.9, 0.9), F.r(0.6, 1.8), F.dz * v + F.r(-0.9, 0.9))
        .g(0, 3.6)
        .life(F.r(0.4, 0.65), F.r(0, 0.05))
        .size(s * 0.35, s, 4)
        .rot(F.r(-0.4, 0.4), F.r(-1, 1))
        .asp(i % 3 ? 1 : -1)
        .pal(p, 1)
        .fade(0.02, 0.25)
        .halo(0)
        .lit()
        .floor(F.gy);
    }
    debris(F, SOLID.rock, F.x, F.gy + 0.05, F.z, 3, 1.6, 0.09 * k, PAL.rock, { up: 1.4, life: 0.6, dir: 2.6 });
  },
  jump_puff(F) {
    const p = F.pal ?? PAL.dust,
      k = F.k;
    dustRing(F, F.x, F.gy, F.z, 6, 2.4 * k, 0.34 * k, p, { life: 0.42, rise: 0.3 });
    for (let i = F.n(4); i--;)
      F.sp
        .s(S('spark'))
        .p(F.x + F.r(-0.4, 0.4), F.gy + 0.1, F.z + F.r(-0.4, 0.4))
        .v(0, F.r(3, 5), 0)
        .g(0, 4)
        .life(0.24)
        .size(0.07 * k, 0.03)
        .vel(6)
        .pal(PAL.white, 1)
        .add(0.5)
        .fade(0, 0.5);
  },
  double_jump(F) {
    const p = F.pal ?? PAL.res,
      k = F.k,
      y = F.y;
    F.ar
      .s(ARC.bell)
      .p(F.x, y, F.z)
      .life(0.42)
      .r(0.45 * k, 1.5 * k, 0, 0)
      .scale(0.3, 1, 4)
      .pal(p, 1.7)
      .add(0.55)
      .fade(0, 0.25);
    F.ar
      .s(ARC.wall)
      .p(F.x, y - 0.1, F.z)
      .life(0.3)
      .r(0.7 * k, 0.95 * k, 0, -0.8 * k)
      .scale(0.6, 1.1, 3)
      .pal(p, 1.1)
      .add(0.9)
      .fade(0, 0.15);
    F.sp
      .s(S('glow'))
      .p(F.x, y, F.z)
      .life(0.25)
      .size(1.5 * k, 0.8 * k)
      .pal(p, 0.8)
      .add(1)
      .halo(1)
      .fade(0, 0.05);
    for (let i = F.n(8); i--;) {
      const a = F.r(0, TAU);
      F.sp
        .s(S(i % 2 ? 'star4' : 'diamond'))
        .p(F.x + Math.sin(a) * 0.7 * k, y, F.z + Math.cos(a) * 0.7 * k)
        .v(Math.sin(a) * 2, F.r(-3, -0.6), Math.cos(a) * 2)
        .g(0, 2.5)
        .life(F.r(0.3, 0.55))
        .size(0.17 * k, 0.03, 1.4)
        .rot(0, F.r(-4, 4))
        .pal(p, 1.6)
        .add(0.5)
        .fade(0, 0.8);
    }
  },
  pound(F) {
    const p = F.pal ?? PAL.white,
      k = F.k,
      g = F.gy;
    F.sp
      .s(S('impact'))
      .p(F.x, g + 0.5 * k, F.z)
      .life(0.16)
      .size(0.6 * k, 1.5 * k, 6)
      .pal(p, 1.6)
      .add(0.4)
      .rot(F.r(0, 6))
      .fade(0, 0.3);
    ringFlat(F, F.x, g + 0.1, F.z, 3.7 * k, p, 0.42, 0, 0.45);
    ringFlat(F, F.x, g + 0.16, F.z, 2.6 * k, PAL.gold, 0.36, 0.07, 0.2);
    F.ar
      .s(ARC.wall)
      .p(F.x, g, F.z)
      .life(0.34)
      .r(2.7 * k, 3.1 * k, 0, 1.1 * k)
      .scale(0.2, 1, 3.4)
      .pal(p, 0.9)
      .add(0.8)
      .fade(0, 0.1);
    F.dc
      .s(S('crack1'))
      .p(F.x, g + 0.05, F.z)
      .flat()
      .life(1.5)
      .size(0.6 * k, 2 * k, 8)
      .rot(F.r(0, 6))
      .pal([0x6a4a34, 0x3e2a26, 0x2a1c20], 1)
      .add(0)
      .fade(0, 0.55)
      .halo(0);
    dustRing(F, F.x, g, F.z, 13, 7.5 * k, 0.62 * k, PAL.dust, { life: 0.65, rise: 0.8 });
    debris(F, SOLID.rock, F.x, g + 0.1, F.z, 9, 4.2, 0.19 * k, PAL.rock, { up: 1.6, life: 1 });
    F.light(0xffe0a0, 24, 0.2);
  },
  spring(F) {
    const p = F.pal ?? PAL.haste,
      k = F.k,
      y = F.y;
    for (let i = 0; i < 3; i++)
      F.ar
        .s(ARC.bell)
        .p(F.x, y + 0.1 + i * 0.75 * k, F.z)
        .life(0.42, i * 0.06)
        .r(0.5 * k, (1.55 - i * 0.25) * k)
        .scale(0.35, 1, 3.6)
        .pal(i % 2 ? PAL.gold : p, 1.5)
        .add(0.55)
        .fade(0, 0.25);
    F.ar
      .s(ARC.wind)
      .p(F.x, y, F.z)
      .life(0.5)
      .r(0.75 * k, 0.55 * k, 0, 3 * k)
      .pal(p, 1.2)
      .add(0.7)
      .fade(0, 0.4)
      .k(2, 1.2, 0.35, 0.55);
    F.sp
      .s(S('chevron'))
      .p(F.x, y + 0.8 * k, F.z)
      .v(0, 6, 0)
      .g(0, 3)
      .life(0.45, 0.03)
      .size(0.3 * k, 0.7 * k, 5)
      .pal(p, 1.4)
      .add(0.35)
      .fade(0, 0.4);
    dustRing(F, F.x, y, F.z, 6, 3 * k, 0.34 * k, PAL.dust, { life: 0.4 });
    twinkles(F, F.x, y + 0.6, F.z, 5, 0.7 * k, p, { size: 0.2 * k, life: 0.4 });
  },
  // ---- rewards
  coin_get(F) {
    const p = F.pal ?? PAL.gold,
      k = F.k,
      y = F.y;
    F.sp
      .s(S('star4'))
      .p(F.x, y, F.z)
      .life(0.36)
      .size(0.3 * k, 1 * k, 5, 0.6)
      .pal(p, 1.8)
      .add(0.15)
      .rot(-0.3, 2.4)
      .halo(0.8)
      .fade(0, 0.97);
    F.sp
      .s(S('ring'))
      .p(F.x, y, F.z)
      .life(0.3)
      .size(0.2 * k, 0.85 * k, 4)
      .pal(p, 1.4)
      .add(0.5)
      .fade(0, 0.3);
    for (let i = F.n(6); i--;) {
      const a = (i / F.n(6)) * TAU + 0.3;
      F.sp
        .s(S(i % 2 ? 'star4' : 'diamond'))
        .p(F.x + Math.cos(a) * 0.2, y, F.z + Math.sin(a) * 0.2)
        .v(Math.cos(a) * 2.6, F.r(1.5, 3.4), Math.sin(a) * 2.6)
        .g(-5, 2)
        .life(F.r(0.35, 0.6))
        .size(0.17 * k, 0.03, 1.3)
        .rot(0, F.r(-4, 4))
        .pal(p, 1.6)
        .add(0.4)
        .fade(0, 0.85);
    }
  },
  sparkle(F) {
    const p = F.pal ?? PAL.gold,
      k = F.k;
    twinkles(F, F.x, F.y, F.z, 8, 0.6 * k, p, { size: 0.3 * k, life: 0.7, up: 0.9, spread: 0.1 });
  },
  feather_get(F) {
    const p = F.pal ?? PAL.res,
      k = F.k,
      y = F.y;
    F.sp
      .s(S('feather'))
      .p(F.x, y, F.z)
      .v(0, 2.2, 0)
      .g(0, 1.6)
      .life(1.35)
      .size(0.25 * k, 0.95 * k, 7)
      .rot(-0.25, 0.28)
      .pal([0xffffff, 0xbdf3ff, 0x1c86c8], 1.25)
      .add(0)
      .fade(0, 0.72)
      .halo(1);
    F.sp
      .s(S('fan'))
      .p(F.x, y + 0.4, F.z)
      .v(0, 1.2, 0)
      .g(0, 1.6)
      .life(1.2)
      .size(0.8 * k, 3.2 * k, 4)
      .pal(p, 1.2)
      .add(1)
      .rot(0, 0.7)
      .fade(0.03, 0.45)
      .halo(1.8);
    for (let i = 0; i < 3; i++)
      ringFace(F, F.x, y + 0.3, F.z, (2.6 - i * 0.5) * k, i === 1 ? PAL.gold : p, 0.7, i * 0.14, 0.3, ARC.bell);
    for (let i = F.n(9); i--;) {
      F.dirn(0.6);
      F.sp
        .s(S('feather'))
        .p(F.x + F.rx * 0.3, y + F.ry * 0.3, F.z + F.rz * 0.3)
        .v(F.rx * 4.5, F.ry * 5 + 1, F.rz * 4.5)
        .g(-3.6, 2.4)
        .life(F.r(1.1, 1.8))
        .size(0.3 * k, 0.24 * k, 1, 0.25)
        .rot(F.r(-1, 1), F.r(-1.6, 1.6))
        .wob(0.4, F.r(2.5, 4))
        .asp(F.rx > 0 ? 1 : -1)
        .pal([0xffffff, 0xc8f6ff, 0x2a92cc], 1.1)
        .add(0)
        .fade(0, 0.8)
        .halo(0.4);
    }
    twinkles(F, F.x, y + 0.6, F.z, 14, 1.5 * k, p, { life: 0.9, size: 0.28 * k, up: 1.4 });
    F.light(p[1], 24, 0.8);
  },
  chest_open(F) {
    const p = F.pal ?? PAL.gold,
      k = F.k,
      y = F.y + (F.y - F.gy < 0.3 ? 0.75 * k : 0);
    F.ar
      .s(ARC.beam)
      .p(F.x, y, F.z)
      .life(2.1, 0.05)
      .r(0.42 * k, 1.35 * k, 0, 5 * k)
      .pal(p, 0.34)
      .add(1)
      .fade(0.2, 0.5)
      .k(0, 0, 0.2);
    F.ar
      .s(ARC.wall)
      .p(F.x, y, F.z)
      .life(2, 0.05)
      .r(0.5 * k, 1.7 * k, 0, 3.6 * k)
      .pal(p, 1.05)
      .add(0.95)
      .fade(0.2, 0.45)
      .spin(0.35);
    F.sp
      .s(S('glow'))
      .p(F.x, y + 0.2 * k, F.z)
      .life(2)
      .size(1.1 * k, 2.4 * k, 3)
      .pal(p, 1)
      .add(1)
      .halo(1)
      .fade(0.1, 0.5)
      .floor(F.gy);
    F.sp
      .s(S('fan'))
      .p(F.x, y + 0.4 * k, F.z)
      .life(1.9, 0.05)
      .size(1 * k, 4 * k, 4)
      .pal(p, 1.2)
      .add(1)
      .rot(0, 0.35)
      .fade(0.05, 0.5)
      .floor(F.gy)
      .halo(2);
    F.sp
      .s(S('star6'))
      .p(F.x, y + 1.5 * k, F.z)
      .life(0.7, 0.22)
      .size(0.2, 1.5 * k, 5, 0.5)
      .pal(PAL.white, 1.8)
      .add(0.7)
      .rot(0, 1);
    for (let i = F.n(26); i--;) {
      const a = F.r(0, TAU),
        r = F.r(0.1, 0.5) * k;
      F.sp
        .s(S(F.pick(['star4', 'diamond', 'dot'])))
        .p(F.x + Math.sin(a) * r, y, F.z + Math.cos(a) * r)
        .v(Math.sin(a) * 1.2, F.r(1.6, 4.6), Math.cos(a) * 1.2)
        .g(-0.7, 0.9)
        .life(F.r(0.9, 1.6), F.r(0, 0.9))
        .size(F.r(0.09, 0.24) * k, 0.03)
        .wob(0.18, 4)
        .rot(0, F.r(-3, 3))
        .pal(p, 1.7)
        .add(0.5)
        .fade(0.05, 0.8);
    }
    F.light(p[1], 40, 1.8);
  },
  save_bell(F) {
    const k = F.k,
      g = F.gy,
      y = F.y - g > 0.45 ? F.y : g + 1.5 * k,
      p = F.pal ?? PAL.gold;
    F.sp
      .s(S('star6'))
      .p(F.x, y, F.z)
      .life(0.45)
      .size(0.4 * k, 1.9 * k, 6, 0.5)
      .pal(p, 1.7)
      .add(0.7)
      .rot(0, 0.8);
    for (let i = 0; i < 3; i++) {
      ringFace(F, F.x, y, F.z, (2.8 - i * 0.4) * k, i % 2 ? PAL.res : p, 0.85, i * 0.2, 0.55, ARC.bell);
      ringFlat(F, F.x, g + 0.1, F.z, (3.4 - i * 0.5) * k, i % 2 ? PAL.res : p, 0.9, i * 0.2, 0.5, ARC.bell);
    }
    F.ar
      .s(ARC.wall)
      .p(F.x, g, F.z)
      .life(1.3, 0.1)
      .r(1.3 * k, 1.2 * k, 0, 2.6 * k)
      .pal(PAL.res, 0.8)
      .add(0.9)
      .fade(0.15, 0.35)
      .spin(0.5);
    twinkles(F, F.x, y, F.z, 14, 1.6 * k, PAL.res, { life: 1, up: 1.3, d: 0.1 });
    twinkles(F, F.x, y, F.z, 6, 1.2 * k, p, { life: 0.8, up: 1.6, spr: 'diamond' });
    F.light(0xffd070, 30, 0.8);
  },
  // ---- props and nature
  break_pot(F) {
    const p = F.pal ?? PAL.pot,
      k = F.k,
      y = F.gy + 0.45 * k;
    debris(F, SOLID.shard, F.x, y, F.z, 11, 3.6, 0.42 * k, p, { up: 1.35, life: 1.5, dir: F.hasDir ? 1.5 : 0 });
    F.sp
      .s(S('impact2'))
      .p(F.x, y, F.z)
      .life(0.14)
      .size(0.3 * k, 1 * k, 5)
      .pal(PAL.white, 1.3)
      .add(0.4)
      .rot(F.r(0, 6))
      .fade(0, 0.3);
    dustRing(F, F.x, F.gy, F.z, 7, 2.8 * k, 0.42 * k, [0xffe8d0, 0xd8a078, 0x96604a], { life: 0.55 });
  },
  break_crate(F) {
    const p = F.pal ?? PAL.wood,
      k = F.k,
      y = F.gy + 0.5 * k;
    debris(F, SOLID.plank, F.x, y, F.z, 11, 3.8, 0.95 * k, p, { up: 1.4, life: 1.6, dir: F.hasDir ? 1.6 : 0 });
    F.sp
      .s(S('impact'))
      .p(F.x, y, F.z)
      .life(0.14)
      .size(0.3 * k, 1.1 * k, 5)
      .pal(PAL.white, 1.3)
      .add(0.4)
      .rot(F.r(0, 6))
      .fade(0, 0.3);
    dustRing(F, F.x, F.gy, F.z, 8, 3 * k, 0.5 * k, PAL.dust, { life: 0.6 });
    for (let i = F.n(8); i--;) {
      F.dirn(0.7);
      F.sp
        .s(S('shard'))
        .p(F.x, y, F.z)
        .v(F.rx * 5, F.ry * 6, F.rz * 5)
        .g(-15, 0.8)
        .life(F.r(0.5, 0.8))
        .size(0.1 * k, 0.06)
        .asp(1.8)
        .rot(F.r(0, 6), F.r(-9, 9))
        .pal(PAL.wood, 1)
        .fade(0, 0.95)
        .halo(0)
        .lit()
        .floor(F.gy);
    }
  },
  leaves(F) {
    leavesOut(F, F.x, F.y, F.z, 15, 5.4 * F.k, F.pal ?? PAL.leaf, { size: 0.27 * F.k });
  },
  grass_cut(F) {
    const p = F.pal ?? PAL.grass,
      k = F.k;
    for (let i = F.n(11); i--;) {
      F.dirn(0.75);
      F.sp
        .s(S('blade'))
        .p(F.x + F.r(-0.45, 0.45) * k, F.gy + F.r(0.15, 0.5), F.z + F.r(-0.45, 0.45) * k)
        .v(F.rx * 2.6 + F.dx * (F.hasDir ? 1.6 : 0), F.r(2.2, 4.6), F.rz * 2.6 + F.dz * (F.hasDir ? 1.6 : 0))
        .g(-11, 1.3)
        .life(F.r(0.55, 0.95))
        .size(0.25 * k, 0.22 * k, 1, 0.25)
        .asp(1.5)
        .rot(F.r(0, 6), F.r(-8, 8))
        .pal(p, 1)
        .fade(0, 0.95)
        .halo(0)
        .lit()
        .floor(F.gy);
    }
    for (let i = F.n(2); i--;)
      F.sp
        .s(S(F.pick(PF)))
        .p(F.x, F.gy + 0.25, F.z)
        .v(F.r(-1, 1), 0.7, F.r(-1, 1))
        .g(0, 3)
        .life(0.35)
        .size(0.12 * k, 0.4 * k, 4)
        .pal([0xf4ffd0, 0xbfe08a, 0x9fd06c], 0.9)
        .fade(0.02, 0.1)
        .halo(0)
        .lit()
        .dim()
        .soft();
  },
  splash(F) {
    const p = F.pal ?? PAL.water,
      k = F.k,
      y = F.y;
    F.sp
      .s(S('crown'))
      .p(F.x, y + 0.42 * k, F.z)
      .v(0, 0.5, 0)
      .life(0.42)
      .size(0.45 * k, 1.05 * k, 4)
      .pal(p, 1)
      .add(0)
      .fade(0, 0.35)
      .halo(0.2);
    F.sp
      .s(S('crown'))
      .p(F.x, y + 0.7 * k, F.z)
      .v(0, 1, 0)
      .g(-4)
      .life(0.36, 0.04)
      .size(0.25 * k, 0.7 * k, 4)
      .asp(-1.4)
      .pal(p, 1.1)
      .add(0)
      .fade(0, 0.3)
      .halo(0.2);
    for (let i = 0; i < 3; i++)
      F.ar
        .s(ARC.bell)
        .p(F.x, y + 0.05, F.z)
        .life(0.7, i * 0.13)
        .r(0.5 * k, (1.9 - i * 0.3) * k)
        .scale(0.2, 1, 2.2)
        .pal(p, 1)
        .add(0.35)
        .fade(0, 0.3);
    for (let i = F.n(13); i--;) {
      const a = F.r(0, TAU),
        v = F.r(1.2, 3.4);
      F.sp
        .s(S('drop'))
        .p(F.x + Math.sin(a) * 0.3 * k, y + 0.1, F.z + Math.cos(a) * 0.3 * k)
        .v(Math.sin(a) * v, F.r(3.5, 7) * Math.sqrt(k), Math.cos(a) * v)
        .g(-17)
        .life(F.r(0.45, 0.75))
        .size(0.13 * k, 0.08 * k)
        .vel(1.8)
        .pal(p, 1.1)
        .add(0.1)
        .fade(0, 0.85)
        .halo(0.2)
        .floor(y);
    }
  },
  dust(F) {
    const k = F.k;
    dustRing(F, F.x, F.gy, F.z, 9, 3.6 * k, 0.55 * k, F.pal ?? PAL.dust, { life: 0.8, rise: 1.3 });
  },
  smoke(F) {
    smokeUp(F, F.x, F.y + 0.3, F.z, 9, 0.95 * F.k, F.pal ?? PAL.smoke, { rad: 0.75 * F.k, rise: 2.4, life: 1.3 });
  },
};

// ---------------------------------------------------------------- continuous
// tick(F, e, dt). status auras end when the scene changes, scenery stays with its scene. `ground` keeps a floor height for the emitter.
const mote = (F, e, i, rate, dt, f) => {
  for (let n = F.every(e, i, rate, dt); n--;) f(n);
};
/** area emitters: keep about `count` things alive, already in mid-flight when the area is first seen */
function area(spawn, { count, life, radius = 9, height = 4 }) {
  const go = (F, e, back) => {
    const o = e.opts,
      R = o.radius ?? radius,
      H = o.height ?? height,
      a = F.r(0, TAU),
      r = Math.sqrt(Math.random()) * R;
    spawn(F, F.x + Math.sin(a) * r, F.y + F.r(0, H), F.z + Math.cos(a) * r, e, back ? -Math.random() * life : 0, H);
  };
  return {
    range: 55,
    warm(F, e) {
      for (let i = Math.round((e.opts.count ?? count) * F.q * 0.9); i--;) go(F, e, true);
    },
    tick(F, e, dt) {
      mote(F, e, 0, (e.opts.count ?? count) / life, dt, () => go(F, e, false));
    },
  };
}
function firePlace(size, y0, pal, { embers = 2.5, glow = 1.35, speed = 1, width = 0.62, halo = 0, range = 75 } = {}) {
  return {
    range,
    tick(F, e, dt) {
      if (e.stopped) return;
      const k = F.k * size,
        p = F.pal ?? pal;
      F.fl.put(
        F.x,
        F.y + y0 * F.k,
        F.z,
        k * Math.min(1, e.age * 4) * Math.max(0, e.rate) ** 0.3,
        p,
        glow,
        e.seed,
        speed,
        width,
      );
      if (embers)
        mote(F, e, 0, embers * (F.k > 1.6 ? 2 : 1), dt, () =>
          F.sp
            .s(S('dot'))
            .p(F.x + F.r(-0.25, 0.25) * k, F.y + k * 0.5, F.z + F.r(-0.25, 0.25) * k)
            .v(F.r(-0.25, 0.25), F.r(0.9, 1.8), F.r(-0.25, 0.25))
            .g(0.4, 0.5)
            .life(F.r(0.7, 1.3))
            .size(F.r(0.035, 0.07) * Math.sqrt(k), 0.01)
            .wob(0.16, F.r(4, 8))
            .pal(p, 1.8)
            .add(0.6)
            .fade(0.1, 0.8),
        );
      if (halo)
        mote(F, e, 1, halo, dt, () =>
          F.sp
            .s(S(F.pick(PF)))
            .p(F.x, F.y + k * 1.5, F.z)
            .v(F.r(-0.1, 0.1), F.r(0.7, 1.1), F.r(-0.1, 0.1))
            .life(1.3)
            .size(0.12 * k, 0.4 * k, 1.5)
            .rot(F.r(-0.5, 0.5), 0.4)
            .pal(PAL.soot, 0.9)
            .fade(0.2, 0.2)
            .halo(0)
            .lit(),
        );
    },
  };
}
export const EMITTERS = {
  torch_fire: firePlace(0.62, 0, PAL.fire),
  candle_fire: firePlace(0.17, 0, [0xfffbe0, 0xffc24a, 0xf0641c], {
    embers: 0,
    glow: 1.4,
    speed: 0.7,
    width: 0.72,
    range: 45,
  }),
  warden_fire: {
    range: 90,
    tick(F, e, dt) {
      EMITTERS._warden.tick(F, e, dt);
      const k = F.k;
      if (!e.stopped)
        mote(F, e, 2, 3, dt, () =>
          F.sp
            .s(S('wisp'))
            .p(F.x + F.r(-0.4, 0.4) * k, F.y + F.r(0.4, 1.2) * k, F.z + F.r(-0.4, 0.4) * k)
            .v(F.r(-0.5, 0.5), F.r(1.4, 2.4), F.r(-0.5, 0.5))
            .life(F.r(0.6, 1))
            .size(0.12 * k, 0.34 * k, 2)
            .asp(F.pick([1, -1]))
            .rot(F.r(0.4, 1.6), F.r(-1, 1))
            .pal(F.pal ?? PAL.wardenF, 1.2)
            .add(0.4)
            .fade(0.08, 0.35),
        );
    },
  },
  _warden: firePlace(0.9, 0, PAL.wardenF, { embers: 5, glow: 1.25, speed: 0.8, width: 0.66 }),
  burn: {
    status: true,
    linger: 0.1,
    tick(F, e, dt) {
      if (e.stopped) return;
      const p = F.pal ?? PAL.fire,
        k = F.k;
      mote(F, e, 0, 13, dt, () => {
        const a = F.r(0, TAU),
          s = F.r(0.25, 0.5) * k;
        F.sp
          .s(S(F.pick(FL)))
          .p(F.x + Math.sin(a) * 0.5 * k, F.y + F.r(0.15, 1.5) * k, F.z + Math.cos(a) * 0.5 * k)
          .v(Math.sin(a) * 0.2, F.r(1, 1.9), Math.cos(a) * 0.2)
          .life(F.r(0.35, 0.6))
          .size(s * 0.5, s, 3)
          .asp(F.pick([1.3, -1.3]))
          .rot(F.r(-0.2, 0.2))
          .pal(p, 1.4)
          .add(0.2)
          .fade(0.04, 0.15);
      });
      mote(F, e, 1, 7, dt, () =>
        F.sp
          .s(S('dot'))
          .p(F.x + F.r(-0.5, 0.5) * k, F.y + F.r(0.5, 1.8) * k, F.z + F.r(-0.5, 0.5) * k)
          .v(0, F.r(1.4, 2.6), 0)
          .life(F.r(0.5, 0.9))
          .size(0.06 * k, 0.02)
          .wob(0.2, 6)
          .pal(p, 1.8)
          .add(0.6)
          .fade(0, 0.8),
      );
      mote(F, e, 2, 1.6, dt, () => smokeUp(F, F.x, F.y + 1.8 * k, F.z, 1, 0.4 * k, PAL.soot, { rad: 0.2, life: 0.8 }));
    },
  },
  chill: {
    status: true,
    ground: true,
    tick(F, e, dt) {
      if (e.stopped) return;
      const p = F.pal ?? PAL.frost,
        k = F.k;
      if (e.age - (e.last ?? -9) > 2.6) {
        e.last = e.age;
        crystals(F, F.x, F.gy, F.z, 6, 0.72 * k, 0.55 * k, PAL.ice, 2.9);
        F.dc
          .s(S('snow'))
          .p(F.x, F.gy + 0.05, F.z)
          .flat()
          .life(2.9)
          .size(0.5 * k, 1.15 * k, 5)
          .rot(F.r(0, 6))
          .pal(p, 0.95)
          .add(0.5)
          .fade(0.15, 0.7);
      }
      mote(F, e, 0, 5, dt, () => {
        const a = F.r(0, TAU);
        F.sp
          .s(S('snow'))
          .p(F.x + Math.sin(a) * 0.7 * k, F.gy + F.r(1, 2.3) * k, F.z + Math.cos(a) * 0.7 * k)
          .v(0, -0.8, 0)
          .life(F.r(0.9, 1.3))
          .size(0.13 * k, 0.1 * k, 1, 0.3)
          .wob(0.15, 3)
          .rot(0, F.r(-2, 2))
          .pal(p, 1.3)
          .add(0.4)
          .fade(0.12, 0.85);
      });
      mote(F, e, 1, 3.5, dt, () => {
        const a = F.r(0, TAU);
        F.sp
          .s(S(F.pick(PF)))
          .p(F.x + Math.sin(a) * 0.6 * k, F.gy + 0.25, F.z + Math.cos(a) * 0.6 * k)
          .v(Math.sin(a) * 0.5, 0.15, Math.cos(a) * 0.5)
          .life(1.1)
          .size(0.2 * k, 0.5 * k, 2)
          .pal([0xffffff, 0xb4e2fb, 0x5a9ada], 1)
          .fade(0.15, 0.2)
          .halo(0)
          .lit();
      });
    },
  },
  ward: {
    status: true,
    ground: true,
    tick(F, e, dt) {
      const p = F.pal ?? PAL.ward,
        k = F.k,
        h = F.v;
      if (h.hold(F.ar, e, 'd'))
        F.ar
          .s(ARC.dome)
          .p(F.x, F.y, F.z)
          .life(1e5)
          .r(0, 1.45 * k, 0, 2.6 * k)
          .pal(p, 0.85)
          .add(0.85)
          .scale(1, 1);
      F.ar.p(F.x, F.y - 0.02, F.z);
      if (h.hold(F.dc, e, 'r'))
        F.dc
          .s(S('runeRing'))
          .p(F.x, F.y, F.z)
          .flat()
          .life(1e5)
          .size(1.6 * k)
          .rot(0, 0.5)
          .pal(p, 1)
          .add(0.85)
          .fade(0.3, 0.999)
          .halo(0.6);
      F.dc.p(F.x, F.y + 0.05, F.z);
      mote(F, e, 0, 3, dt, () => {
        const a = F.r(0, TAU);
        F.sp
          .s(S(F.pick(RU)))
          .p(F.x + Math.sin(a) * 1.45 * k, F.y + F.r(0.2, 1.6) * k, F.z + Math.cos(a) * 1.45 * k)
          .orbit(F.x, F.y, F.z, 1.2)
          .v(0, 0.35, 0)
          .life(1.5)
          .size(0.15 * k, 0.15 * k)
          .pal(p, 1.5)
          .add(0.7)
          .fade(0.2, 0.7);
      });
    },
  },
  haste: {
    status: true,
    ground: true,
    tick(F, e, dt) {
      const p = F.pal ?? PAL.haste,
        k = F.k;
      if (F.v.hold(F.ar, e, 'w'))
        F.ar
          .s(ARC.wind)
          .p(F.x, F.y, F.z)
          .life(1e5)
          .r(0.95 * k, 0.85 * k, 0, 2.3 * k)
          .pal(p, 1.05)
          .add(0.75)
          .scale(1, 1)
          .fade(0.3)
          .k(1, 1.1, 0.35, 0.55);
      F.ar.p(F.x, F.y, F.z);
      mote(F, e, 0, 7, dt, () => {
        const a = F.r(0, TAU),
          r = F.r(0.5, 0.95) * k;
        F.sp
          .s(S('spark'))
          .p(F.x + Math.sin(a) * r, F.y + F.r(0, 0.8), F.z + Math.cos(a) * r)
          .v(0, F.r(3.5, 6), 0)
          .g(0, 1.4)
          .life(F.r(0.25, 0.42))
          .size(0.07 * k, 0.03)
          .vel(7)
          .pal(p, 1.5)
          .add(0.6)
          .fade(0.03, 0.7);
      });
      mote(F, e, 1, 1.5, dt, () =>
        F.sp
          .s(S('chevron'))
          .p(F.x + F.r(-0.7, 0.7) * k, F.y + F.r(0.3, 0.9) * k, F.z + F.r(-0.7, 0.7) * k)
          .v(0, 2, 0)
          .life(0.6)
          .size(0.12 * k, 0.24 * k, 3)
          .pal(p, 1.3)
          .add(0.4)
          .fade(0.05, 0.5),
      );
    },
  },
  dust_run: {
    status: true,
    ground: true,
    range: 45,
    tick(F, e, dt) {
      mote(F, e, 0, 9, dt, () => {
        F.hasDir = false;
        BURSTS.dust_run(F);
      });
    },
  },
  smoke: {
    tick(F, e, dt) {
      mote(F, e, 0, 4, dt, () =>
        smokeUp(F, F.x, F.y, F.z, 1, 0.55 * F.k, F.pal ?? PAL.smoke, { life: 1.6, rise: 1.1, rad: 0.2 * F.k }),
      );
    },
  },
  chimney_smoke: {
    range: 110,
    warm(F, e) {
      for (let i = 0; i < 7; i++) puffStack(F, -i * 0.62);
    },
    tick(F, e, dt) {
      mote(F, e, 0, 1.6, dt, () => puffStack(F, 0));
    },
  },
  portal: {
    range: 90,
    tick(F, e, dt) {
      const p = F.pal ?? PAL.res,
        k = F.k,
        y = F.y + 2.65 * k,
        V = F.v;
      const q = F.face(PI / 2); // flat disc stood upright, facing dir
      if (V.hold(F.ar, e, 'o'))
        F.ar.s(ARC.portal).p(F.x, y, F.z).q(q).life(1e5).r(0, 1).pal(p, 1.15).add(0.35).scale(1, 1).fade(0.5);
      F.ar.p(F.x, y, F.z).r(0, 2.05 * k);
      if (V.hold(F.ar, e, 'b'))
        F.ar.s(ARC.bell).p(F.x, y, F.z).q(q).life(1e5).pal(PAL.gold, 1.1).add(0.85).scale(1, 1).fade(0.6).spin(0.4);
      F.ar.r(1.75 * k, (2.5 + Math.sin(e.age * 1.7) * 0.1) * k);
      if (V.hold(F.sp, e, 'g'))
        F.sp
          .s(S('glow'))
          .p(F.x, y, F.z)
          .life(1e5)
          .size(4 * k)
          .pal(p, 0.55)
          .add(1)
          .halo(1)
          .fade(0.6, 0.999);
      if (V.hold(F.dc, e, 'f'))
        F.dc
          .s(S('glow'))
          .p(F.x, F.y + 0.06, F.z)
          .flat()
          .life(1e5)
          .size(3.4 * k)
          .pal(p, 0.6)
          .add(1)
          .halo(1)
          .fade(0.6, 0.999);
      mote(F, e, 0, 9, dt, () => {
        const a = F.r(0, TAU),
          r = 2.1 * k,
          sx = Math.cos(a) * r;
        F.sp
          .s(S(F.pick(['diamond', 'star4', 'dot'])))
          .p(F.x + F.dz * sx, y + Math.sin(a) * r, F.z - F.dx * sx)
          .v(
            F.dz * -Math.sin(a) * 1.4 + F.dx * F.r(-0.6, 1.4),
            Math.cos(a) * 1.4 + 0.4,
            -F.dx * -Math.sin(a) * 1.4 + F.dz * F.r(-0.6, 1.4),
          )
          .g(0, 1)
          .life(F.r(0.7, 1.3))
          .size(F.r(0.08, 0.19) * k, 0.03)
          .pal(F.r(0, 1) < 0.3 ? PAL.gold : p, 1.6)
          .add(0.6)
          .fade(0.08, 0.8);
      });
      mote(F, e, 1, 0.8, dt, () =>
        F.sp
          .s(S(F.pick(RU)))
          .p(F.x + F.dz * F.r(-1.6, 1.6) * k, F.y + 0.4, F.z - F.dx * F.r(-1.6, 1.6) * k)
          .v(F.dx * 0.4, 1.2, F.dz * 0.4)
          .life(2.2)
          .size(0.17 * k)
          .pal(p, 1.4)
          .add(0.7)
          .fade(0.3, 0.6),
      );
    },
  },
  updraft: {
    range: 80,
    tick(F, e, dt) {
      const p = F.pal ?? PAL.wind,
        R = e.opts.radius ?? 2,
        H = e.opts.height ?? 8,
        V = F.v;
      if (V.hold(F.ar, e, 'a'))
        F.ar
          .s(ARC.wind)
          .p(F.x, F.y, F.z)
          .life(1e5)
          .r(R * 0.95, R * 1.02, 0, H)
          .pal(p, 0.45)
          .add(0.8)
          .scale(1, 1)
          .fade(0.6)
          .k(2, 1.1, 0.35, 0.32);
      if (V.hold(F.ar, e, 'b'))
        F.ar
          .s(ARC.wind)
          .p(F.x, F.y, F.z)
          .life(1e5)
          .r(R * 0.55, R * 0.7, 0, H * 0.92)
          .pal(p, 0.4)
          .add(0.8)
          .scale(1, 1)
          .fade(0.6)
          .k(1, 0.7, 0.35, 0.3);
      if (V.hold(F.ar, e, 'g'))
        F.ar
          .s(ARC.wall)
          .p(F.x, F.y, F.z)
          .life(1e5)
          .r(R * 0.9, R, 0, H * 0.5)
          .pal(p, 0.3)
          .add(1)
          .scale(1, 1)
          .fade(0.6)
          .spin(0.3);
      mote(F, e, 0, 5 + R * 2, dt, () => {
        const a = F.r(0, TAU),
          r = Math.sqrt(Math.random()) * R * 0.9;
        F.sp
          .s(S('spark'))
          .p(F.x + Math.sin(a) * r, F.y + F.r(0, H * 0.4), F.z + Math.cos(a) * r)
          .v(0, F.r(5, 9), 0)
          .life(H * 0.08 + 0.2)
          .size(0.07, 0.05)
          .vel(9)
          .pal(p, 1)
          .add(0.6)
          .fade(0.15, 0.6);
      });
      mote(F, e, 1, 2, dt, () => {
        const a = F.r(0, TAU),
          r = R * F.r(0.4, 0.9);
        F.sp
          .s(S(F.pick(['leaf1', 'petal', 'wisp'])))
          .p(F.x + Math.sin(a) * r, F.y + 0.2, F.z + Math.cos(a) * r)
          .v(0, H * 0.4, 0)
          .orbit(F.x, F.y, F.z, 2.6)
          .life(2.2)
          .size(0.15)
          .tumble()
          .rot(F.r(0, 6), 4)
          .pal(PAL.mend, 1)
          .add(0)
          .fade(0.2, 0.85)
          .halo(0);
      });
      mote(F, e, 2, 1.1, dt, () =>
        F.ar
          .s(ARC.bell)
          .p(F.x, F.y + 0.1, F.z)
          .life(1.2)
          .r(R * 0.5, R * 1.1)
          .scale(0.4, 1, 2)
          .pal(p, 0.8)
          .add(0.7)
          .fade(0.1, 0.3),
      );
    },
  },
  item_glow: {
    range: 45,
    tick(F, e, dt) {
      const p = F.pal ?? PAL.gold,
        k = F.k,
        V = F.v,
        b = 1 + Math.sin(e.age * 3) * 0.08;
      if (V.hold(F.sp, e, 'g'))
        F.sp
          .s(S('glow'))
          .p(F.x, F.y, F.z)
          .life(1e5)
          .size(1.15 * k)
          .pal(p, 0.7)
          .add(1)
          .halo(1)
          .fade(0.3, 0.999);
      F.sp.p(F.x, F.y, F.z).size(1.15 * k * b);
      if (V.hold(F.sp, e, 'r')) F.sp.s(S('fan')).life(1e5).rot(0, 0.35).pal(p, 1).add(1).fade(0.3, 0.999).halo(0.85);
      F.sp.p(F.x, F.y, F.z).size(1.15 * k * (2 - b));
      mote(F, e, 0, 3.4, dt, () =>
        twinkles(F, F.x, F.y, F.z, 1, 0.65 * k, p, { size: 0.17 * k, life: 0.7, up: 0.7, spread: 0 }),
      );
    },
  },
  shard_glow: {
    range: 90,
    tick(F, e, dt) {
      const p = F.pal ?? PAL.res,
        k = F.k,
        V = F.v,
        b = 1 + Math.sin(e.age * 2.1) * 0.1;
      if (V.hold(F.sp, e, 'g')) F.sp.s(S('glow')).life(1e5).pal(p, 0.85).add(1).halo(1).fade(0.4, 0.999);
      F.sp.p(F.x, F.y, F.z).size(3.1 * k * b);
      if (V.hold(F.sp, e, 'r')) F.sp.s(S('fan')).life(1e5).rot(0, 0.2).pal(p, 1).add(1).fade(0.4, 0.999).halo(1.7);
      F.sp.p(F.x, F.y, F.z).size(3.6 * k * (2 - b));
      if (V.hold(F.sp, e, 's'))
        F.sp.s(S('fan')).life(1e5).rot(1, -0.27).pal(PAL.gold, 1).add(1).fade(0.4, 0.999).halo(1.3);
      F.sp.p(F.x, F.y, F.z).size(2.5 * k * b);
      if (V.hold(F.ar, e, 'l'))
        F.ar.s(ARC.beam).life(1e5).pal([0xbdf6f4, 0x4fe6e2, 0x0f7fb4], 0.24).add(1).scale(1, 1).fade(0.6);
      F.ar.p(F.x, F.y - 1.2 * k, F.z).r(0.35 * k, 0.7 * k, 0, 9 * k);
      mote(F, e, 0, 0.75, dt, () =>
        ringFace(F, F.x, F.y, F.z, 2.6 * k, F.r(0, 1) < 0.5 ? PAL.gold : p, 1.3, 0, 0.5, ARC.bell),
      );
      mote(F, e, 1, 1.6, dt, () => {
        const a = F.r(0, TAU);
        F.sp
          .s(S(F.pick(RU)))
          .p(F.x + Math.sin(a) * 1.5 * k, F.y + F.r(-0.7, 0.7) * k, F.z + Math.cos(a) * 1.5 * k)
          .orbit(F.x, F.y, F.z, 1)
          .life(2.4)
          .size(0.19 * k)
          .pal(p, 1.5)
          .add(0.7)
          .fade(0.4, 0.65);
      });
      mote(F, e, 2, 8, dt, () => {
        F.dirn();
        const r = F.r(1.4, 2.4) * k;
        F.sp
          .s(S('dot'))
          .p(F.x + F.rx * r, F.y + F.ry * r, F.z + F.rz * r)
          .to(F.x, F.y, F.z)
          .life(F.r(0.9, 1.5))
          .size(0.08 * k, 0.03)
          .pal(p, 1.7)
          .add(0.6)
          .fade(0.2, 0.9);
      });
    },
  },
  petals: area(
    (F, x, y, z, e, d, H) =>
      F.sp
        .s(S('petal'))
        .p(x, y + H * 0.4, z)
        .v(0.8, -0.1, 0.5)
        .g(-0.6, 0.9)
        .life(6, d)
        .size(F.r(0.09, 0.15), 0.1, 1, 0.12)
        .tumble()
        .rot(F.r(0, 6), F.r(1.5, 3.4))
        .wob(0.55, F.r(1, 2))
        .pal(F.pal ?? PAL.petal, 1)
        .fade(0, 0.97)
        .halo(0)
        .lit(),
    { count: 26, life: 6, height: 5 },
  ),
  leaves: area(
    (F, x, y, z, e, d, H) =>
      F.sp
        .s(S(F.pick(['leaf1', 'leaf2'])))
        .p(x, y + H * 0.4, z)
        .v(0.7, -0.1, 0.5)
        .g(-0.7, 0.9)
        .life(5.5, d)
        .size(F.r(0.1, 0.17), 0.12, 1, 0.12)
        .tumble()
        .rot(F.r(0, 6), F.r(1.5, 3.4))
        .wob(0.5, F.r(1, 2))
        .pal(F.pal ?? PAL.leaf, 1)
        .fade(0, 0.97)
        .halo(0)
        .lit(),
    { count: 18, life: 5.5, height: 5 },
  ),
  fireflies: area(
    (F, x, y, z, e, d) =>
      F.sp
        .s(S('dot'))
        .p(x, y, z)
        .v(F.r(-0.2, 0.2), F.r(-0.05, 0.2), F.r(-0.2, 0.2))
        .life(F.r(3.6, 5), d)
        .size(0.0, F.r(0.055, 0.09), 8, 0.5)
        .wob(0.9, F.r(0.7, 1.5))
        .pal(F.pal ?? PAL.firefly, 2)
        .add(0.6)
        .fade(0.8, 0.55)
        .halo(1),
    { count: 24, life: 4.4, height: 2.4 },
  ),
  dust_motes: area(
    (F, x, y, z, e, d) =>
      F.sp
        .s(S('dot'))
        .p(x, y, z)
        .v(F.r(-0.1, 0.1), F.r(-0.08, 0.1), F.r(-0.1, 0.1))
        .life(6, d)
        .size(F.r(0.018, 0.045))
        .wob(0.5, F.r(0.3, 0.8))
        .pal(F.pal ?? PAL.sun, 0.85)
        .add(0.8)
        .fade(1.6, 0.6)
        .dim()
        .halo(0.7),
    { count: 40, life: 6 },
  ),
  murk_mist: area(
    (F, x, y, z, e, d) => {
      const s = F.r(1.1, 2.1) * F.k;
      F.sp
        .s(S(F.pick(PF)))
        .p(x, F.y + F.r(0.1, 0.7), z)
        .v(F.r(-0.25, 0.25), 0.05, F.r(-0.25, 0.25))
        .life(7, d)
        .size(s * 0.7, s, 1)
        .asp(F.pick([0.5, -0.5]))
        .rot(F.r(-0.15, 0.15), F.r(-0.05, 0.05))
        .pal(F.pal ?? [0x9a6ae0, 0x5a34a4, 0x2c1660], 0.8)
        .fade(2, 0.45)
        .dim()
        .soft()
        .halo(0.3);
      if (Math.random() < 0.5)
        F.sp
          .s(S('dot'))
          .p(x, y, z)
          .v(0, 0.3, 0)
          .life(3, d)
          .size(0.05, 0.02)
          .wob(0.4, 1.5)
          .pal(PAL.murk, 1.7)
          .add(0.6)
          .fade(0.6, 0.7);
    },
    { count: 20, life: 7, height: 1.6 },
  ),
};
function puffStack(F, d) {
  const k = F.k,
    s = F.r(0.55, 0.8) * k;
  F.sp
    .s(S(F.pick(PF)))
    .p(F.x + F.r(-0.06, 0.06), F.y, F.z + F.r(-0.06, 0.06))
    .v(0.55 * k, 1.25 * k, 0.3 * k)
    .g(0, 0.16)
    .life(F.r(3.6, 4.6), d)
    .size(s * 0.28, s * 1.25, 1.4)
    .rot(F.r(-0.3, 0.3), F.r(-0.22, 0.22))
    .asp(F.pick([1, -1]))
    .pal(F.pal ?? PAL.smoke, 1)
    .fade(0.25, 0.35)
    .halo(0)
    .lit();
}

// ---------------------------------------------------------------- projectiles: a held head shape that points along its flight, a comet ribbon, shed particles
function head(F, s, key, spr, size, pal, glow, add, spin = null, asp = 1, turn = -PI / 2) {
  const V = F.v;
  if (V.hold(F.sp, s, key)) F.sp.s(S(spr)).life(1e5).fade(0, 0.999).pal(pal, glow).add(add).halo(0.7);
  const g = Math.min(1, s.t / Math.max(0.04, s.wind));
  let a;
  if (spin !== null) a = s.t * spin;
  else a = V.screenAngle(s.p, s.dir) + turn;
  F.sp
    .p(s.p.x, s.p.y, s.p.z)
    .size(size * s.k * g)
    .rot(a)
    .asp(asp);
}
const shed = (F, s, i, r, dt, f) => {
  if (!s.travelling) return;
  s.acc[i] += r * dt * F.q;
  while (s.acc[i] >= 1) {
    s.acc[i]--;
    f(Math.random());
  }
};
export const SHOTS = {
  ember: {
    speed: 17,
    arc: 0.8,
    tail: 0.34,
    pal: PAL.fire,
    wind: 0.1,
    tick(F, s, dt) {
      head(F, s, 'g', 'glow', 1.5, s.pal, 1, 1, 0);
      head(F, s, 'h', 'flame2', 0.62, s.pal, 1.5, 0.1, null, 1.35, PI / 2);
      head(F, s, 'c', 'dot', 0.5, s.pal, 1.8, 0.2, 0);
      shed(F, s, 0, 44, dt, u =>
        F.sp
          .s(S(F.pick(FL)))
          .p(s.p.x, s.p.y, s.p.z)
          .v(F.r(-0.7, 0.7) - s.dir.x * 2, F.r(-0.2, 1.4), F.r(-0.7, 0.7) - s.dir.z * 2)
          .life(F.r(0.25, 0.42))
          .size(0.32 * s.k, 0.12 * s.k)
          .rot(F.r(-0.6, 0.6))
          .pal(s.pal, 1.4)
          .add(0.2)
          .fade(0, 0.1),
      );
      shed(F, s, 1, 18, dt, () =>
        F.sp
          .s(S(F.pick(PF)))
          .p(s.p.x, s.p.y, s.p.z)
          .v(0, 0.8, 0)
          .life(0.6)
          .size(0.15 * s.k, 0.42 * s.k, 3)
          .rot(F.r(-1, 1))
          .pal(PAL.soot, 0.9)
          .fade(0.08, 0.2)
          .halo(0)
          .lit(),
      );
    },
  },
  frost: {
    speed: 19,
    arc: 0.5,
    tail: 0.22,
    pal: PAL.frost,
    wind: 0.1,
    tick(F, s, dt) {
      head(F, s, 'g', 'glow', 1.3, s.pal, 0.9, 1, 0);
      head(F, s, 'h', 'shard', 0.75, s.pal, 1.4, 0.15, null, 1.5);
      head(F, s, 'n', 'snow', 0.62, s.pal, 1.4, 0.6, 5);
      shed(F, s, 0, 26, dt, () =>
        F.sp
          .s(S(F.pick(['snow', 'diamond', 'shard'])))
          .p(s.p.x + F.r(-0.15, 0.15), s.p.y + F.r(-0.15, 0.15), s.p.z)
          .v(F.r(-0.6, 0.6), F.r(-0.6, 0.8), F.r(-0.6, 0.6))
          .g(-3)
          .life(F.r(0.35, 0.65))
          .size(0.14 * s.k, 0.04)
          .rot(F.r(0, 6), F.r(-6, 6))
          .pal(s.pal, 1.4)
          .add(0.4)
          .fade(0, 0.8),
      );
    },
  },
  volt: {
    speed: 26,
    arc: 0,
    tail: 0.2,
    weave: 0.7,
    pal: PAL.volt,
    wind: 0.07,
    tick(F, s, dt) {
      head(F, s, 'g', 'glow', 1.5, s.pal, 1, 1, 0);
      head(F, s, 'h', 'impact2', 0.62, s.pal, 1.8, 0.3, 17);
      shed(F, s, 0, 24, dt, () => {
        F.dirn();
        const q = F.r(0.5, 1) * s.k;
        F.v.bolt(
          s.p.x,
          s.p.y,
          s.p.z,
          s.p.x + F.rx * q - s.dir.x * 0.6,
          s.p.y + F.ry * q,
          s.p.z + F.rz * q - s.dir.z * 0.6,
          { width: 0.045 * s.k, life: 0.1, pal: s.pal, branches: 0, points: 5, jag: 1.4 },
        );
      });
      shed(F, s, 1, 30, dt, () => {
        F.dirn();
        F.sp
          .s(S('spark'))
          .p(s.p.x, s.p.y, s.p.z)
          .v(F.rx * 4, F.ry * 4, F.rz * 4)
          .life(0.2)
          .g(0, 2)
          .size(0.08 * s.k, 0.03)
          .vel(5)
          .pal(s.pal, 1.6)
          .add(0.5);
      });
    },
  },
  shadow_bolt: {
    speed: 14,
    arc: 0.4,
    tail: 0.4,
    weave: 0.5,
    pal: PAL.murk,
    wind: 0.16,
    tick(F, s, dt) {
      head(F, s, 'g', 'glow', 1.6, s.pal, 0.8, 1, 0);
      head(F, s, 'd', 'swirl', 0.78, PAL.murkDark, 1, 0.05, -9);
      head(F, s, 'h', 'mask', 0.52, s.pal, 1.5, 0.15, 0);
      shed(F, s, 0, 24, dt, u =>
        F.sp
          .s(S(u < 0.5 ? 'wisp' : F.pick(PF)))
          .p(s.p.x + F.r(-0.2, 0.2), s.p.y + F.r(-0.2, 0.2), s.p.z)
          .v(F.r(-0.5, 0.5), F.r(-0.1, 0.9), F.r(-0.5, 0.5))
          .life(F.r(0.4, 0.75))
          .size(0.34 * s.k, 0.14 * s.k)
          .rot(F.r(-1, 1), F.r(-3, 3))
          .pal(u < 0.5 ? s.pal : PAL.murkDark, 1.2)
          .add(u < 0.5 ? 0.3 : 0)
          .fade(0, 0.15)
          .halo(0.3),
      );
    },
  },
  arrow: {
    speed: 30,
    arc: 0.5,
    tail: 0.07,
    pal: PAL.steel,
    hit: 'hit',
    tick(F, s) {
      head(F, s, 'h', 'arrow', 0.75, [0xfff6e0, 0xc89a62, 0x6a4a34], 1.1, 0);
    },
  },
  dagger: {
    speed: 25,
    arc: 0.25,
    tail: 0.12,
    pal: PAL.steel,
    hit: 'hit',
    tick(F, s) {
      head(F, s, 'h', 'dagger', 0.5, [0xffffff, 0xc8dcf0, 0x6a5470], 1.2, 0, 26);
      head(F, s, 'r', 'ring', 0.5, s.pal, 0.8, 0.9, 0);
    },
  },
  bomb: {
    speed: 10,
    arc: 2.6,
    tail: 0,
    pal: PAL.fire,
    hit: 'ember',
    tick(F, s, dt) {
      head(F, s, 'h', 'bomb', 0.55, [0xffe0b0, 0x5a5a78, 0x1c1a2c], 1, 0, -7);
      shed(F, s, 0, 40, dt, () => {
        F.dirn(0.6);
        F.sp
          .s(S('spark'))
          .p(s.p.x, s.p.y + 0.3 * s.k, s.p.z)
          .v(F.rx * 2.6, F.ry * 3, F.rz * 2.6)
          .g(-6, 1)
          .life(0.28)
          .size(0.07 * s.k, 0.02)
          .vel(4)
          .pal(PAL.gold, 1.8)
          .add(0.4);
      });
      shed(F, s, 1, 10, dt, () =>
        F.sp
          .s(S(F.pick(PF)))
          .p(s.p.x, s.p.y, s.p.z)
          .v(0, 0.5, 0)
          .life(0.5)
          .size(0.08, 0.26 * s.k, 3)
          .pal(PAL.smoke, 1)
          .fade(0.05, 0.2)
          .halo(0)
          .lit(),
      );
    },
  },
};
