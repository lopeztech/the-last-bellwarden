// OWNER: battle team. Procedural monsters with the same interface as Character (see character.js):
// root, height, radius, handR/handL/head/chest (Object3D anchors), materials[], play(name,opts), act(), has(), duration(), hitTime(), flash(), dissolve, update(dt), dispose().
// Clips: Idle, Walking_A, Running_A, Attack, Attack_Heavy, Cast, Hit_A, Death_A, Taunt, Squash (stomped in the field), Stagger (dizzy loop). Character clip names map to the nearest of these.
import * as THREE from 'three';
import { clamp, damp, smooth, lerp } from '../core/ctx.js';
import {
  Creature,
  Eye,
  TAU,
  noise3,
  sculpt,
  paint,
  mix3,
  bodyMat,
  glowMat,
  mesh,
  tube,
  bump,
} from './creatures_lib.js';
import { dress } from './creature_looks.js';
import { BabyDragon, MotherDragon } from './dragons.js';
import { HollowWarden } from './creatures_warden.js';

// ------------------------------------------------------------------ Murkling: a bell-shaped blob of Murk, its mouth a bell-shaped crack of light
class Murkling extends Creature {
  constructor(o = {}) {
    super('murkling', { height: 1.55, radius: 0.78, ...o });
    const sway = (this.sway = { value: new THREE.Vector4() });
    const B = (this.body = new THREE.Group());
    this.model.add(B);
    const prof = (this.prof = y => {
      const t = clamp(y / 1.45);
      return t > 0.985
        ? 0.02
        : 0.92 * Math.sqrt(Math.max(0, 1 - ((t - 0.0) / 1) ** 3.4)) * (1 - 0.3 * smooth(0.08, 0.55, t)) +
            0.13 * Math.exp(-(((t - 0.07) / 0.1) ** 2));
    });
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const y = (i / 40) * 1.45;
      pts.push(new THREE.Vector2(i === 40 ? 0 : prof(y), y));
    }
    pts.unshift(new THREE.Vector2(0.0, 0.06), new THREE.Vector2(0.5, 0.02), new THREE.Vector2(0.84, 0.0));
    const g = sculpt(new THREE.LatheGeometry(pts, 56), p => {
      const a = Math.atan2(p.x, p.z),
        n = noise3(Math.sin(a) * 1.7 + 4, p.y * 1.9, Math.cos(a) * 1.7) * 0.045;
      const drip = p.y < 0.3 ? (Math.sin(a * 7 + 1) * 0.5 + 0.5) * 0.06 * (1 - p.y / 0.3) : 0;
      const r = Math.hypot(p.x, p.z);
      if (r > 0.01) {
        const s = 1 + (n + drip) / r;
        p.x *= s;
        p.z *= s;
      }
      if (p.y > 1.1) {
        p.x += (p.y - 1.1) ** 2 * 0.9;
        p.z -= (p.y - 1.1) * 0.28;
      }
    });
    paint(g, (p, n, c) => {
      mix3(
        c,
        [
          [0, '#2a0f63'],
          [0.2, '#5423b0'],
          [0.55, '#8a45e8'],
          [0.85, '#b577ff'],
          [1, '#e5b8ff'],
        ],
        p.y / 1.4 + noise3(p.x * 3, p.y * 3, p.z * 3) * 0.07,
      );
      if (n.y < -0.3) c.multiplyScalar(0.35);
      const m = Math.exp(-(p.x ** 2 * 5 + (p.y - 0.46) ** 2 * 9)) * (p.z > 0 ? 1 : 0);
      c.lerp(new THREE.Color('#ff9ae0'), m * 0.4);
    });
    const mat = bodyMat({ rough: 0.24, rim: 0xc46bff, rimAmt: 0.95, rimPower: 2.2, emissive: 0x1a0638, sway });
    this.skin = mesh(g, mat);
    B.add(this.skin);
    // curl on top: a lick of cloud, like the crown loop of a bell
    const curl = tube(
      [
        [0.1, 1.36, -0.08],
        [0.2, 1.62, -0.14],
        [0.42, 1.74, -0.1],
        [0.52, 1.6, 0],
        [0.42, 1.52, 0.03],
      ],
      t => 0.15 * (1 - t) ** 0.8 + 0.03,
      { seg: 22, rad: 10 },
    );
    paint(curl, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#a263f7'],
          [1, '#f2c9ff'],
        ],
        (p.y - 1.35) / 0.4,
      ),
    );
    this.curl = mesh(curl, mat);
    B.add(this.curl);
    // mouth: a bell of light with cracks running from it
    const bell = (s, dy = 0) => {
      const h = new THREE.Shape();
      h.moveTo(-0.3 * s, -0.17 * s + dy);
      h.quadraticCurveTo(-0.19 * s, -0.1 * s + dy, -0.17 * s, 0.06 * s + dy);
      h.quadraticCurveTo(-0.15 * s, 0.25 * s + dy, 0, 0.27 * s + dy);
      h.quadraticCurveTo(0.15 * s, 0.25 * s + dy, 0.17 * s, 0.06 * s + dy);
      h.quadraticCurveTo(0.19 * s, -0.1 * s + dy, 0.3 * s, -0.17 * s + dy);
      h.quadraticCurveTo(0.12 * s, -0.22 * s + dy, 0.07 * s, -0.21 * s + dy);
      h.quadraticCurveTo(0, -0.33 * s + dy, -0.07 * s, -0.21 * s + dy);
      h.quadraticCurveTo(-0.12 * s, -0.22 * s + dy, -0.3 * s, -0.17 * s + dy);
      return h;
    };
    const wrap = (geo, lift) => {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i) + 0.44,
          r = prof(y) + lift,
          a = x / 0.8;
        p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r);
      }
      geo.computeVertexNormals();
      return geo;
    };
    const M = (this.mouth = new THREE.Group());
    B.add(M);
    const dense = s => {
      const g0 = new THREE.ShapeGeometry(s, 14);
      return g0;
    };
    this.mouthMat = glowMat(0xffc04a, 1.55, { sway });
    this.lipMat = glowMat(0x3a0c66, 1, { sway });
    M.add(
      mesh(wrap(dense(bell(1.18)), 0.035), this.lipMat, { shadow: false }),
      mesh(wrap(dense(bell(1)), 0.055), this.mouthMat, { shadow: false }),
    );
    const cr = [];
    for (const [x0, y0, dx, dy] of [
      [-0.2, 0.1, -0.26, 0.18],
      [0.19, 0.16, 0.24, 0.26],
      [0.3, -0.15, 0.2, -0.02],
      [-0.3, -0.14, -0.16, -0.12],
      [0.02, 0.27, -0.09, 0.2],
    ]) {
      const s = new THREE.Shape(),
        q = [
          [0, 0],
          [0.35, 0.12],
          [0.6, -0.08],
          [1, 0.1],
        ],
        w = 0.022;
      const P = q.map(([t, j]) => [x0 + dx * t - dy * j, y0 + dy * t + dx * j]);
      s.moveTo(P[0][0], P[0][1] - w);
      P.slice(1).forEach(p => s.lineTo(p[0], p[1] - w * 0.3));
      P.slice(1, -1)
        .reverse()
        .forEach(p => s.lineTo(p[0], p[1] + w * 0.7));
      s.lineTo(P[0][0], P[0][1] + w);
      cr.push(mesh(wrap(new THREE.ShapeGeometry(s, 2), 0.05), this.mouthMat, { shadow: false }));
    }
    M.add(...cr);
    const lid = bodyMat({ color: 0x7a38d8, rough: 0.3, vertexColors: false, rim: 0xc46bff, rimAmt: 0.5 });
    this.eyeG = new THREE.Group();
    B.add(this.eyeG);
    this.eyeList = [-1, 1].map(s => {
      const e = new Eye({ r: 0.175, lid, side: s, tall: 1.25 });
      const a = s * 0.36,
        y = 0.92,
        r = prof(y) + 0.0;
      e.root.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      e.root.rotation.set(-0.16, a * 0.8, 0);
      this.eyeG.add(e.root);
      return e;
    });
    this.drops = Array.from({ length: 5 }, (_, i) => {
      const d = mesh(new THREE.SphereGeometry(0.07 + 0.025 * (i % 3), 12, 9), mat, { shadow: false });
      this.model.add(d);
      return d;
    });
    this.anchor('head', B, [0, 1.3, 0]);
    this.anchor('chest', B, [0, 0.7, 0]);
    this.anchor('handR', B, [0.8, 0.6, 0.3]);
    this.anchor('handL', B, [-0.8, 0.6, 0.3]);
    this.collect();
    this.sw = new THREE.Vector2();
    this.swv = new THREE.Vector2();
    this.mouthO = 1;
    this.eo = 1;
  }
  pose(dt, n, t, k) {
    let sq = 1,
      y = 0,
      z = 0,
      tilt = 0,
      yaw = 0,
      open = 1.0,
      angry = 0.18 + this.mood,
      mouth = 0.85,
      big = 1,
      kSpring = 210,
      dead = false;
    const hop = (per, h) => {
      const p = (t / per) % 1,
        air = clamp((p - 0.22) / 0.78);
      y = p > 0.22 ? Math.sin(air * Math.PI) * h : 0;
      sq = p < 0.22 ? 1 - 0.34 * Math.sin((p / 0.22) * Math.PI) : 1.0 + 0.22 * Math.cos(air * Math.PI) ** 2;
      tilt = p > 0.22 ? Math.cos(air * Math.PI) * -0.2 : 0;
    };
    if (n === 'Idle') {
      sq = 1 + 0.055 * Math.sin(t * 3.1);
      yaw = Math.sin(this.time * 0.8) * 0.08;
      const c = this.time % 4.6;
      if (c < 0.5) {
        y = Math.sin((c / 0.5) * Math.PI) * 0.22;
        sq += 0.1 * Math.cos((c / 0.5) * TAU);
      }
      mouth = 0.82 + 0.1 * Math.sin(t * 3.1 + 1);
    } else if (n === 'Walking_A') hop(0.62, 0.3);
    else if (n === 'Running_A') {
      hop(0.44, 0.5);
      angry = 0.7;
      mouth = 1.15;
    } else if (n === 'Attack') {
      const w = bump(t, 0, 0.27, 0.4),
        l = bump(t, 0.3, 0.46, 0.85);
      sq = 1 - 0.48 * w + 0.4 * l;
      z = -0.3 * w + 0.75 * l;
      y = 0.5 * bump(t, 0.3, 0.42, 0.55);
      tilt = -0.3 * w + 0.5 * l;
      angry = 0.95;
      mouth = 0.7 + 0.9 * smooth(0.3, 0.44, t) * (1 - smooth(0.6, 0.85, t));
    } else if (n === 'Attack_Heavy') {
      const w = bump(t, 0, 0.4, 0.58),
        l = bump(t, 0.5, 0.72, 1.15);
      sq = 1 - 0.58 * w + 0.5 * l;
      y = 1.3 * bump(t, 0.5, 0.62, 0.74);
      z = 0.7 * l;
      yaw = smooth(0.5, 0.72, t) * TAU;
      angry = 1;
      mouth = 1.4;
    } else if (n === 'Cast') {
      const w = smooth(0, 0.5, t) * (1 - smooth(0.56, 0.64, t));
      big = 1 + 0.22 * w;
      sq = 1 + 0.1 * w - 0.35 * bump(t, 0.56, 0.66, 0.95);
      tilt = -0.4 * w + 0.4 * bump(t, 0.56, 0.64, 0.95);
      angry = 0.8;
      mouth = lerp(0.8, 0.25, w) + 1.1 * bump(t, 0.54, 0.62, 0.95);
    } else if (n === 'Hit_A') {
      const h = 1 - smooth(0, 0.5, t);
      sq = 1 - 0.38 * bump(t, 0, 0.07, 0.3) + 0.12 * bump(t, 0.2, 0.3, 0.5);
      tilt = -0.55 * h;
      z = -0.25 * h;
      open = 0.1;
      angry = -0.7;
      mouth = 1.3;
    } else if (n === 'Death_A') {
      big = 1 + 0.28 * bump(t, 0, 0.3, 0.46);
      sq = t < 0.34 ? 1.12 : lerp(1.1, 0.13, smooth(0.34, 0.7, t));
      kSpring = 320;
      yaw = Math.sin(t * 30) * 0.05;
      open = t < 0.34 ? 1.2 : 0.05;
      angry = -1;
      mouth = t < 0.4 ? 0.4 : 1.5;
      dead = true;
    } else if (n === 'Taunt') {
      const p = t % 0.65;
      y = Math.sin(clamp(p / 0.5) * Math.PI) * 0.55;
      sq = 1 + 0.18 * Math.cos((p / 0.65) * TAU);
      yaw = smooth(0.65, 1.15, t) * TAU;
      mouth = 1.35;
      angry = -0.2;
    } else if (n === 'Squash') {
      sq = t < 0.4 ? 0.16 : lerp(0.5, 1, smooth(0.4, 0.75, t));
      kSpring = t < 0.4 ? 900 : 240;
      open = t < 0.5 ? 0.06 : 1.2;
      angry = -1;
      mouth = 0.4;
    } else if (n === 'Stagger') {
      sq = 0.8 + 0.05 * Math.sin(t * 5);
      tilt = 0.12 * Math.sin(t * 2.6);
      this.look.set(Math.cos(t * 6), Math.sin(t * 6));
      open = 0.6;
      angry = -0.9;
      mouth = 1.1 + 0.1 * Math.sin(t * 5);
    }
    if (n !== 'Stagger') {
      const lx = Math.sin(this.time * 0.7) * 0.35,
        ly = Math.sin(this.time * 0.53 + 2) * 0.2;
      this.look.x = damp(this.look.x, lx, 5, dt);
      this.look.y = damp(this.look.y, ly, 5, dt);
    }
    const s = this.spring(sq, dt, kSpring, 12),
      w = s < 1 ? Math.min(1.62, 1 / Math.sqrt(s)) : 1 / Math.sqrt(s);
    const lz = (this.zl = damp(this.zl ?? 0, z, 22, dt)),
      ly = (this.yl = damp(this.yl ?? 0, y, 26, dt));
    this.tl = damp(this.tl ?? 0, tilt, 16, dt);
    this.body.scale.set(w * big, s * big, w * big);
    this.body.position.set(0, ly, lz);
    this.body.rotation.set(this.tl * 0.55, yaw, 0);
    // jelly top lags behind
    const tx = Math.sin(this.time * 2.1) * 0.03,
      tz =
        this.tl * 0.16 -
        (this._lz !== undefined ? clamp(((lz - this._lz) / Math.max(dt, 1e-3)) * 0.025, -0.25, 0.25) : 0);
    this._lz = lz;
    const sub = Math.min(dt, 0.05);
    for (let i = 0; i < 3; i++) {
      const h = sub / 3;
      this.swv.x += ((tx - this.sw.x) * 130 - this.swv.x * 6) * h;
      this.swv.y += ((tz - this.sw.y) * 130 - this.swv.y * 6) * h;
      this.sw.addScaledVector(this.swv, h);
    }
    this.sway.value.set(this.sw.x, this.sw.y, 0.012, this.time * 6);
    this.eyeG.position.set(this.sw.x * 0.85, 0, this.sw.y * 0.85);
    this.head.position.set(this.sw.x * 1.7, 1.35, this.sw.y * 1.7);
    this.mouthO = damp(this.mouthO, mouth, 18, dt);
    this.mouth.scale.set(0.75 + 0.25 * this.mouthO, this.mouthO, 1);
    this.mouth.position.y = 0.44 * (1 - this.mouthO);
    const f = 1 + 0.18 * Math.sin(this.time * 5) + 0.1 * Math.sin(this.time * 13);
    this.mouthMat.color.copy(this.mouthMat.userData.base).multiplyScalar(f);
    this.eo = damp(this.eo, open, 24, dt);
    this.ang = damp(this.ang ?? 0, angry, 14, dt);
    this.eyes(dt, this.eo, this.ang, dead);
    const lx = this.look;
    this.drops.forEach((d, i) => {
      const a = Math.PI * 1.5 + 1.9 * Math.sin(this.time * (0.4 + i * 0.07) + i * 1.9),
        r = (0.98 + 0.1 * Math.sin(this.time + i)) * w;
      d.position.set(
        Math.cos(a) * r,
        (0.2 + 0.55 * ((Math.sin(this.time * 0.9 + i * 2.2) + 1) / 2)) * Math.max(0.4, s) + ly * 0.7,
        Math.sin(a) * r + lz * 0.8,
      );
      const q = n === 'Death_A' ? 1 - smooth(0.3, 0.6, t) : 1;
      d.scale.setScalar(q * (0.75 + 0.25 * Math.sin(this.time * 2 + i)));
    });
    this._ = lx;
  }
}

// ------------------------------------------------------------------ Gloomwisp: an iron lantern wearing a rag of night, with a cold flame for a face
class Gloomwisp extends Creature {
  constructor(o = {}) {
    super('gloomwisp', { height: 2.35, radius: 0.6, ...o });
    const B = (this.body = new THREE.Group());
    this.model.add(B);
    const iron = bodyMat({ rough: 0.42, metal: 0.55, rim: 0x6fd8ff, rimAmt: 0.5, rimPower: 3 }),
      brass = bodyMat({ rough: 0.35, metal: 0.7, rim: 0xffd58a, rimAmt: 0.5 });
    const ip = (g, a = '#2b3350', b = '#5a6796') =>
      paint(g, (p, n, c) => {
        const e = noise3(p.x * 6, p.y * 6, p.z * 6) * 0.5 + 0.5;
        mix3(
          c,
          [
            [0, a],
            [1, b],
          ],
          0.3 * e + 0.55 * clamp(n.y * 0.5 + 0.5),
        );
      });
    const bp = g =>
      paint(g, (p, n, c) =>
        mix3(
          c,
          [
            [0, '#7a4a1c'],
            [0.6, '#d79a3e'],
            [1, '#ffd98a'],
          ],
          n.y * 0.5 + 0.55,
        ),
      );
    const L = (this.lantern = new THREE.Group());
    L.position.y = 1.35;
    B.add(L);
    const lathe = (pts, seg = 6) => {
      const g = new THREE.LatheGeometry(
        pts.map(p => new THREE.Vector2(...p)),
        seg,
      ).toNonIndexed();
      g.computeVertexNormals();
      return g;
    };
    L.add(
      mesh(
        ip(
          lathe([
            [0, 0.98],
            [0.07, 0.95],
            [0.11, 0.86],
            [0.2, 0.76],
            [0.46, 0.6],
            [0.56, 0.5],
            [0.58, 0.44],
            [0.5, 0.43],
            [0.42, 0.44],
          ]),
        ),
        iron,
      ),
      mesh(
        bp(
          lathe([
            [0.4, 0.45],
            [0.505, 0.45],
            [0.505, 0.39],
            [0.4, 0.39],
          ]),
        ),
        brass,
      ),
      mesh(
        ip(
          lathe([
            [0, -0.3],
            [0.36, -0.3],
            [0.5, -0.22],
            [0.5, -0.12],
            [0.4, -0.08],
            [0, -0.08],
          ]),
        ),
        iron,
      ),
      mesh(
        bp(
          lathe([
            [0.02, -0.5],
            [0.06, -0.44],
            [0.13, -0.38],
            [0.3, -0.29],
            [0.36, -0.29],
          ]),
        ),
        brass,
      ),
    );
    for (let i = 0; i < 6; i++) {
      if (i === 0) continue;
      const a = (i / 6) * TAU;
      L.add(
        mesh(
          ip(
            tube(
              [
                [Math.sin(a) * 0.43, -0.12, Math.cos(a) * 0.43],
                [Math.sin(a) * 0.55, 0.15, Math.cos(a) * 0.55],
                [Math.sin(a) * 0.46, 0.43, Math.cos(a) * 0.46],
              ],
              0.034,
              { seg: 8, rad: 5 },
            ),
          ),
          iron,
        ),
      );
    }
    this.ring = new THREE.Group();
    this.ring.position.y = 0.97;
    this.ring.add(mesh(bp(new THREE.TorusGeometry(0.13, 0.032, 8, 20)), brass, { pos: [0, 0.12, 0] }));
    L.add(this.ring);
    // flame: layered teardrop with a face
    const flame = (r, h, col, i, op) => {
      const g = sculpt(new THREE.SphereGeometry(r, 28, 24), p => {
        const t = clamp((p.y / r + 1) / 2);
        p.y = t ** 0.9 * h;
        const s = 1 - 0.82 * smooth(0.45, 1, t) + 0.08 * Math.sin(t * 9);
        p.x *= s;
        p.z *= s;
      });
      const m = glowMat(col, i, { opacity: op, additive: op < 1, side: op < 1 ? THREE.BackSide : THREE.FrontSide });
      const o = mesh(g, m, { shadow: false });
      o.position.y = -0.12;
      return o;
    };
    this.flames = [flame(0.36, 0.8, 0x1f7dff, 0.7, 0.5), flame(0.29, 0.62, 0x4fdcff, 0.82, 1)];
    const F = (this.flameG = new THREE.Group());
    F.add(...this.flames);
    L.add(F);
    const lid = glowMat(0x3fbde8, 0.85);
    this.eyeList = [-1, 1].map(s => {
      const e = new Eye({
        r: 0.085,
        lid,
        side: s,
        tall: 1.45,
        white: 0x0b1a3c,
        whiteI: 1,
        iris: 0xf4ffff,
        pupil: 0.34,
        depth: 0.5,
      });
      e.root.position.set(s * 0.115, 0.12, 0.275);
      e.root.rotation.y = s * 0.25;
      F.add(e.root);
      return e;
    });
    const ms = new THREE.Shape();
    ms.absellipse(0, 0, 0.05, 0.035, 0, TAU);
    this.mouth = mesh(new THREE.ShapeGeometry(ms, 14), glowMat(0x0b1a3c, 1), { pos: [0, -0.0, 0.3], shadow: false });
    F.add(this.mouth);
    // ragged cloak hanging from the lantern: flutters in the vertex shader
    this.cu = { uT: { value: 0 }, uFly: { value: new THREE.Vector3() }, uDis: { value: 0 } };
    const cg = new THREE.CylinderGeometry(0.3, 0.62, 1.25, 40, 16, true);
    cg.translate(0, -0.625, 0);
    sculpt(cg, p => {
      const a = Math.atan2(p.x, p.z),
        t = -p.y / 1.25;
      const f = 1 + (0.12 * Math.sin(a * 6) + 0.05 * Math.sin(a * 11 + 1)) * t;
      p.x *= f;
      p.z *= f;
      p.y -= t > 0.55 ? (t - 0.55) * (Math.sin(a * 5 + 0.6) * 0.5 + Math.sin(a * 8) * 0.32) * 0.75 : 0;
    });
    paint(cg, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#1c2352'],
          [0.45, '#3c3a92'],
          [0.8, '#6b54d6'],
          [1, '#6fe0ff'],
        ],
        -p.y / 1.35,
      ),
    );
    const cm = (this.cloakMat = bodyMat({
      rough: 0.75,
      rim: 0x59c8ff,
      rimAmt: 0.75,
      rimPower: 1.9,
      side: THREE.DoubleSide,
      emissive: 0x070a20,
    }));
    const prev = cm.onBeforeCompile;
    cm.onBeforeCompile = (s, r) => {
      prev.call(cm, s, r);
      Object.assign(s.uniforms, this.cu);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT; uniform vec3 uFly; varying float vH;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n{ float h = clamp(-transformed.y / 1.25, 0., 1.5); vH = h; float a = atan(transformed.x, transformed.z); float w = h * h; transformed.xz *= 1. + w * .13 * sin(a * 3. + uT * 3.1 - h * 4.); transformed.x += w * (.16 * sin(uT * 2.3 - h * 3.) + uFly.x); transformed.z += w * (.13 * cos(uT * 1.9 - h * 3.4) + uFly.z); transformed.y += w * .05 * sin(a * 5. - uT * 4.) + w * uFly.y; }',
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vH;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.10,.42,.62) * smoothstep(.55, 1.2, vH) * .9;',
        );
    };
    const k0 = cm.customProgramCacheKey;
    cm.customProgramCacheKey = () => k0() + 'cloak';
    this.cloak = mesh(cg, cm, { pos: [0, 1.0, 0] });
    B.add(this.cloak);
    const collar = sculpt(new THREE.TorusGeometry(0.35, 0.11, 10, 28).rotateX(Math.PI / 2), p => {
      const a = Math.atan2(p.x, p.z);
      p.y += 0.035 * Math.sin(a * 6);
    });
    paint(collar, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#1a2050'],
          [1, '#4a48a8'],
        ],
        n.y * 0.5 + 0.5,
      ),
    );
    B.add(mesh(collar, bodyMat({ rough: 0.8, rim: 0x59c8ff, rimAmt: 0.4 }), { pos: [0, 1.03, 0] }));
    // two mitten hands of the same cold fire
    this.hands = [-1, 1].map(s => {
      const h = new THREE.Group();
      const g = sculpt(new THREE.SphereGeometry(0.15, 18, 14), p => {
        p.z *= 1.25;
        p.y *= 0.72;
        const f = Math.max(0, p.z);
        p.y += Math.sin(p.x * 34) * 0.025 * f * 6;
      });
      paint(g, (p, n, c) =>
        mix3(
          c,
          [
            [0, '#2b2f86'],
            [1, '#7fe6ff'],
          ],
          p.z * 2.4 + 0.5,
        ),
      );
      const m = mesh(g, (this.handMat ??= bodyMat({ rough: 0.5, rim: 0x8df0ff, rimAmt: 1, emissive: 0x0b2a4a })));
      h.add(m);
      const th = mesh(new THREE.SphereGeometry(0.06, 10, 8), this.handMat, {
        pos: [-s * 0.12, 0.03, 0.05],
        scale: [1, 0.8, 1.5],
      });
      paint(th.geometry, (p, n, c) => c.set('#5cc4f4'));
      h.add(th);
      B.add(h);
      return h;
    });
    this.halo = mesh(
      new THREE.SphereGeometry(0.8, 20, 16),
      glowMat(0x2f9fff, 0.16, { additive: true, opacity: 0.99, side: THREE.BackSide }),
      { shadow: false },
    );
    L.add(this.halo);
    this.halo.position.y = 0.15;
    this.halo.visible = false;
    this.anchor('head', L, [0, 0.5, 0]);
    this.anchor('chest', L, [0, 0.1, 0]);
    this.handR = this.hands[1];
    this.handL = this.hands[0];
    this.collect();
    this.fl = 1;
    this.eo = 1;
    this.vel = new THREE.Vector3();
    this.pp = null;
  }
  pose(dt, n, t, k) {
    let y = 0.12 * Math.sin(this.time * 1.9),
      z = 0,
      tilt = 0.0,
      roll = 0.07 * Math.sin(this.time * 1.3),
      yaw = 0,
      fl = 1,
      open = 1,
      angry = 0.25 + this.mood,
      m = 0.7,
      hx = 0.62,
      hy = 0.95 + 0.06 * Math.sin(this.time * 2.4),
      hz = 0.2,
      dead = false;
    const T = this.time;
    if (n === 'Walking_A') {
      tilt = 0.16;
    } else if (n === 'Running_A') {
      tilt = 0.42;
      angry = 0.8;
      hz = 0.55;
      hy = 1.1;
    } else if (n === 'Attack') {
      const w = bump(t, 0, 0.26, 0.42),
        l = bump(t, 0.3, 0.46, 0.85);
      z = -0.4 * w + 0.8 * l;
      tilt = -0.45 * w + 0.6 * l;
      hz = 0.1 - 0.5 * w + 1.0 * l;
      hy = 1.0 + 0.5 * w - 0.1 * l;
      hx = 0.62 - 0.3 * l;
      fl = 1 + 0.5 * l;
      angry = 1;
      m = 1.8;
    } else if (n === 'Attack_Heavy') {
      const w = bump(t, 0, 0.45, 0.62),
        l = bump(t, 0.55, 0.72, 1.15);
      yaw = smooth(0.1, 0.7, t) * TAU * 2;
      y += 0.6 * w;
      z = 0.9 * l;
      fl = 1 + 0.8 * l;
      angry = 1;
      m = 2;
      hz = 0.8 * l;
    } else if (n === 'Cast') {
      const w = smooth(0, 0.4, t) * (1 - smooth(0.58, 0.66, t)),
        l = bump(t, 0.56, 0.66, 1.1);
      tilt = -0.28 * w + 0.35 * l;
      hy = 1.05 + 0.55 * w;
      hx = 0.62 + 0.1 * w - 0.35 * l;
      hz = 0.15 + 0.85 * l;
      fl = 1 + 0.55 * w;
      y += 0.25 * w;
      angry = 0.7;
      m = 1 + l;
    } else if (n === 'Hit_A') {
      const h = 1 - smooth(0, 0.5, t);
      tilt = -0.75 * h;
      roll = Math.sin(t * 34) * 0.3 * h;
      z = -0.35 * h;
      fl = 0.45 + 0.5 * k;
      open = 0.15;
      angry = -0.8;
      m = 1.7;
      hy = 1.35;
      hx = 0.75;
    } else if (n === 'Death_A') {
      const d = smooth(0.1, 0.8, t);
      fl = Math.max(0.02, 1 - d) * (1 + 0.4 * Math.sin(t * 40) * (1 - d));
      y = lerp(0, -0.98, smooth(0.35, 0.75, t) ** 2) + 0.15 * bump(t, 0.75, 0.84, 0.95);
      tilt = 0.5 * smooth(0.4, 0.8, t);
      roll = 0.5 * smooth(0.5, 0.8, t);
      open = 1 - d;
      angry = -1;
      hy = lerp(1, 0.15, d);
      dead = true;
    } else if (n === 'Taunt') {
      yaw = smooth(0.1, 0.9, t) * TAU;
      y += 0.35 * bump(t, 0, 0.5, 1.2);
      fl = 1.35;
      m = 1.6;
      hy = 1.5;
      angry = -0.1;
    } else if (n === 'Squash') {
      y = t < 0.4 ? -0.55 : lerp(-0.4, 0, smooth(0.4, 0.8, t));
      fl = t < 0.45 ? 0.4 : 1;
      open = 0.1;
      angry = -1;
    } else if (n === 'Stagger') {
      roll = 0.35 * Math.sin(t * 2.4);
      tilt = 0.3 + 0.1 * Math.sin(t * 3.1);
      y = -0.35 + 0.06 * Math.sin(t * 4);
      fl = 0.5 + 0.12 * Math.sin(t * 17);
      open = 0.5;
      angry = -1;
      hy = 0.6;
      this.look.set(Math.cos(t * 6), Math.sin(t * 6));
    }
    if (n !== 'Stagger') {
      this.look.x = damp(this.look.x, Math.sin(T * 0.6) * 0.5, 4, dt);
      this.look.y = damp(this.look.y, Math.sin(T * 0.9) * 0.3, 4, dt);
    }
    this.yl = damp(this.yl ?? 0, y, n === 'Death_A' ? 30 : 9, dt);
    this.zl = damp(this.zl ?? 0, z, 20, dt);
    this.tl = damp(this.tl ?? 0, tilt, 11, dt);
    this.rl = damp(this.rl ?? 0, roll, 9, dt);
    this.fl = damp(this.fl, fl, 14, dt);
    const sq = this.spring(n === 'Squash' && t < 0.4 ? 0.55 : 1 + 0.02 * Math.sin(T * 3), dt, 200, 11);
    this.body.position.set(0, this.yl + 0.12, this.zl);
    this.body.rotation.set(0, yaw, 0);
    this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    this.lantern.rotation.set(this.tl * 0.8, 0, this.rl);
    this.ring.rotation.set(-this.tl + Math.sin(T * 2.2) * 0.2, 0, Math.sin(T * 1.7) * 0.25);
    // cloak trails real motion
    const p = (this._wp ??= new THREE.Vector3()),
      q = (this._wq ??= new THREE.Vector3());
    this.body.getWorldPosition(p);
    if (this.pp && dt > 0) {
      q.copy(p).sub(this.pp).divideScalar(dt);
      const yw = this.root.rotation.y,
        c = Math.cos(yw),
        s = Math.sin(yw);
      this.vel.set(q.x * c - q.z * s, q.y, q.x * s + q.z * c);
    }
    (this.pp ??= p.clone()).copy(p);
    const fy = this.cu.uFly.value;
    fy.x = damp(fy.x, clamp(-this.vel.x * 0.07, -0.6, 0.6), 7, dt);
    fy.z = damp(fy.z, clamp(-this.vel.z * 0.08 - this.tl * 0.5, -0.8, 0.8), 7, dt);
    fy.y = damp(
      fy.y,
      clamp(-this.vel.y * 0.05, -0.3, 0.3) + (n === 'Death_A' ? 0.75 * smooth(0.4, 0.8, t) : 0),
      10,
      dt,
    );
    this.cu.uT.value = T;
    this.cloak.rotation.set(this.tl * 0.35, 0, this.rl * 0.5);
    const fk = 1 + 0.07 * Math.sin(T * 11) + 0.05 * Math.sin(T * 17.3);
    this.flames.forEach((f, i) => {
      const fw = Math.min(1.12, this.fl) * (1 + 0.04 * Math.sin(T * 7 + i));
      f.scale.set(fw, Math.min(1.25, Math.max(0.05, this.fl)) * fk * (1 + 0.08 * Math.sin(T * (9 + i * 3) + i)), fw);
      f.rotation.z = 0.06 * Math.sin(T * 5 + i) - this.rl * 0.6;
    });
    const vis = this.fl > 0.15;
    this.eyeList.forEach(e => {
      e.root.visible = vis;
      e.root.position.y = 0.12 * this.fl + 0.02;
    });
    this.mouth.visible = vis;
    this.mouth.scale.set(0.9 + 0.2 * m, m * 0.75, 1);
    this.hands.forEach((h, i) => {
      const s = i ? 1 : -1;
      const tx = s * hx,
        ty = hy + 0.07 * Math.sin(T * 2.2 + i * 2.4),
        tz = hz + 0.06 * Math.sin(T * 1.7 + i);
      h.position.x = damp(h.position.x, tx, 13, dt);
      h.position.y = damp(h.position.y, ty, 13, dt);
      h.position.z = damp(h.position.z, tz, 15, dt);
      h.rotation.set(-0.5 * (hy - 0.95), s * -0.35, s * 0.35 * Math.sin(T * 1.9 + i));
      h.scale.setScalar(dead ? 1 - smooth(0.4, 0.8, t) : 1);
    });
    this.eo = damp(this.eo, open, 20, dt);
    this.ang = damp(this.ang ?? 0, angry, 12, dt);
    this.eyes(dt, this.eo, this.ang, dead);
  }
}

// ------------------------------------------------------------------ Thornback: a squat bramble beetle that is secretly quite proud of its flower
class Thornback extends Creature {
  constructor(o = {}) {
    super('thornback', { height: 1.75, radius: 1.05, ...o });
    const B = (this.body = new THREE.Group());
    B.position.y = 0.52;
    this.model.add(B);
    const shellM = bodyMat({ rough: 0.7, rim: 0x9fe06a, rimAmt: 0.32, rimPower: 3 }),
      hideM = bodyMat({ rough: 0.8, rim: 0xffb36b, rimAmt: 0.25, rimPower: 3 }),
      thornM = bodyMat({ rough: 0.5, rim: 0xffe0b0, rimAmt: 0.35 });
    const S = (this.shell = new THREE.Group());
    B.add(S);
    const plates = 6;
    const sg = new THREE.SphereGeometry(1, 60, 40, 0, TAU, 0, Math.PI * 0.56);
    sculpt(sg, p => {
      const a = Math.atan2(p.x, p.z),
        t = p.y,
        r = Math.hypot(p.x, p.z);
      p.x *= 1.02;
      p.z *= 1.16;
      p.y *= 0.92;
      const band = Math.abs(((((p.z + 1.3) / 2.6) * plates) % 1) - 0.5) * 2;
      const ridge = smooth(0.72, 1, band) * -0.07 + 0.03 * noise3(p.x * 3, p.y * 3, p.z * 3);
      const spine = Math.exp(-((p.x / 0.12) ** 2)) * 0.05;
      const k = 1 + ridge + spine + (t < 0.06 ? 0.06 : 0) + (r > 0.9 ? 0.02 * Math.sin(a * 14) : 0);
      p.multiplyScalar(k);
    });
    paint(sg, (p, n, c) => {
      const band = Math.abs(((((p.z / 1.16 + 1.3) / 2.6) * plates) % 1) - 0.5) * 2;
      mix3(
        c,
        [
          [0, '#2c3a1d'],
          [0.35, '#4d6a2a'],
          [0.7, '#86a63a'],
          [1, '#c9d65e'],
        ],
        p.y * 0.85 + noise3(p.x * 4, p.y * 4, p.z * 4) * 0.16 + 0.05,
      );
      c.lerp(new THREE.Color('#3a2413'), smooth(0.7, 1, band) * 0.75);
      if (p.y < 0.14) c.lerp(new THREE.Color('#6b3f1e'), 0.7);
    });
    S.add(mesh(sg, shellM));
    const under = sculpt(new THREE.SphereGeometry(0.86, 30, 18), p => {
      p.y *= 0.42;
      p.z *= 1.15;
    });
    paint(under, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#4a2a18'],
          [1, '#9a6236'],
        ],
        p.y + 0.6,
      ),
    );
    B.add(mesh(under, hideM, { pos: [0, 0.02, 0] }));
    const thorn = new THREE.ConeGeometry(1, 1, 7, 5);
    thorn.translate(0, 0.5, 0);
    sculpt(thorn, p => {
      p.z -= p.y * p.y * 0.45;
    });
    paint(thorn, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#5b2f1a'],
          [0.45, '#a8552a'],
          [1, '#ffe3a6'],
        ],
        p.y,
      ),
    );
    const L = [];
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 9; i++) {
        const el = 0.28 + r * 0.32,
          a = ((i + (r % 2) * 0.5) / 9) * TAU;
        if (r === 3 && i % 3) continue;
        if (Math.abs(((a + Math.PI) % TAU) - Math.PI) < 0.35 && r < 2) continue;
        const d = new THREE.Vector3(
            Math.sin(a) * Math.cos(el) * 1.02,
            Math.sin(el) * 0.92,
            Math.cos(a) * Math.cos(el) * 1.16,
          ),
          nn = new THREE.Vector3(
            Math.sin(a) * Math.cos(el),
            Math.sin(el) * 1.15,
            Math.cos(a) * Math.cos(el) * 0.85,
          ).normalize();
        const s = (0.115 + (0.04 * ((i * 7 + r * 3) % 3)) / 2) * (1 + r * 0.08);
        L.push(
          new THREE.Matrix4().compose(
            d.multiplyScalar(0.97),
            new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nn),
            new THREE.Vector3(s, s * 3.1, s),
          ),
        );
      }
    const im = new THREE.InstancedMesh(thorn, thornM, L.length);
    L.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    S.add(im);
    // bramble vines woven over the shell
    const vm = bodyMat({ rough: 0.85 });
    for (const [a0, a1, tw] of [
      [-1.2, 1.9, 0.3],
      [0.4, 3.6, -0.35],
      [2.2, 5.1, 0.25],
    ]) {
      const P = [];
      for (let i = 0; i <= 9; i++) {
        const t = i / 9,
          a = a0 + (a1 - a0) * t,
          e = 0.16 + Math.sin(t * Math.PI) * (1.0 + tw * 0.5);
        P.push(
          new THREE.Vector3(Math.sin(a) * Math.cos(e) * 1.07, Math.sin(e) * 0.99, Math.cos(a) * Math.cos(e) * 1.22),
        );
      }
      const g = tube(P, t => 0.055 * (1 - 0.4 * t), { seg: 40, rad: 7 });
      paint(g, (p, n, c) =>
        mix3(
          c,
          [
            [0, '#3b2414'],
            [1, '#8d5c2e'],
          ],
          n.y * 0.5 + 0.5,
        ),
      );
      S.add(mesh(g, vm));
    }
    const leaf = new THREE.SphereGeometry(1, 12, 8);
    sculpt(leaf, p => {
      p.y *= 0.1;
      p.x *= 0.5 * (1 - 0.4 * Math.max(0, p.z));
      p.y += p.x * p.x * 0.5 - 0.25 * p.z * p.z;
    });
    paint(leaf, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#3f8a2c'],
          [1, '#c4ee5a'],
        ],
        0.5 + p.z * 0.5,
      ),
    );
    const lm = bodyMat({ rough: 0.7, rim: 0xd6ff8a, rimAmt: 0.3 });
    this.leaves = [];
    for (const [x, y, z, ry, s] of [
      [-0.45, 0.8, 0.25, -1.2, 0.24],
      [0.5, 0.74, -0.35, 1.9, 0.27],
      [0.12, 0.93, -0.62, 3, 0.22],
      [-0.62, 0.56, -0.55, -2.2, 0.25],
      [0.72, 0.5, 0.35, 1.1, 0.2],
    ]) {
      const l = mesh(leaf, lm, { pos: [x * 1.05, y, z * 1.1], rot: [-0.5, ry, 0], scale: s });
      S.add(l);
      this.leaves.push(l);
    }
    const fl = (this.flower = new THREE.Group());
    fl.position.set(0.1, 0.93, -0.05);
    fl.rotation.set(0.25, 0, -0.12);
    const pet = sculpt(new THREE.SphereGeometry(0.15, 14, 10), p => {
      p.y *= 0.28;
      p.z = p.z * 1.25 + 0.16;
      p.y += p.z * p.z * 0.6;
    });
    paint(pet, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#ff5f9a'],
          [1, '#ffd0e4'],
        ],
        p.z * 2.6,
      ),
    );
    const pmt = bodyMat({ rough: 0.6, rim: 0xffd0ff, rimAmt: 0.5, emissive: 0x220410 });
    for (let i = 0; i < 6; i++) fl.add(mesh(pet, pmt, { rot: [0, (i / 6) * TAU, 0] }));
    fl.add(mesh(new THREE.SphereGeometry(0.085, 14, 10), glowMat(0xffd34d, 1.1), { pos: [0, 0.06, 0] }));
    S.add(fl);
    // head
    const H = (this.headG = new THREE.Group());
    H.position.set(0, 0.1, 1.02);
    B.add(H);
    const hg = sculpt(new THREE.SphereGeometry(0.52, 36, 26), p => {
      p.x *= 1.14;
      p.y *= 0.82;
      p.z *= 0.92;
      if (p.y < -0.05 && p.z > 0) p.z += 0.1;
      if (p.y > 0.12) p.z -= (p.y - 0.12) * 0.3;
      p.addScaledVector(p.clone().normalize(), 0.015 * noise3(p.x * 7, p.y * 7, p.z * 7));
    });
    paint(hg, (p, n, c) => {
      mix3(
        c,
        [
          [0, '#7a4a28'],
          [0.5, '#b9793f'],
          [1, '#e8b36a'],
        ],
        0.55 + p.y * 1.1 + noise3(p.x * 5, p.y * 5, p.z * 5) * 0.1,
      );
    });
    H.add(mesh(hg, hideM));
    const jaw = (this.jaw = new THREE.Group());
    jaw.position.set(0, -0.18, 0.1);
    const jg = sculpt(new THREE.SphereGeometry(0.4, 28, 16), p => {
      p.x *= 1.22;
      p.y *= 0.42;
      p.z = p.z * 0.9 + 0.1;
    });
    paint(jg, (p, n, c) =>
      mix3(
        c,
        [
          [0, '#7a4524'],
          [1, '#c98a4c'],
        ],
        p.y * 2 + 0.5,
      ),
    );
    jaw.add(mesh(jg, hideM));
    for (const s of [-1, 1]) {
      const tk = new THREE.ConeGeometry(0.085, 0.34, 8, 4);
      sculpt(tk, p => {
        p.x += s * (p.y + 0.17) ** 2 * 0.6;
      });
      paint(tk, (p, n, c) =>
        mix3(
          c,
          [
            [0, '#d9b27a'],
            [1, '#fff4d8'],
          ],
          p.y * 3 + 0.5,
        ),
      );
      jaw.add(mesh(tk, thornM, { pos: [s * 0.27, 0.2, 0.37], rot: [0.12, 0, s * -0.1] }));
    }
    H.add(jaw);
    for (const s of [-1, 1]) {
      const horn = tube(
        [
          [s * 0.3, 0.26, -0.02],
          [s * 0.5, 0.5, 0.02],
          [s * 0.52, 0.72, 0.2],
          [s * 0.42, 0.84, 0.42],
        ],
        t => 0.115 * (1 - t) + 0.012,
        { seg: 20, rad: 9 },
      );
      paint(horn, (p, n, c) =>
        mix3(
          c,
          [
            [0, '#4d2b16'],
            [0.6, '#a86a33'],
            [1, '#ffe7b4'],
          ],
          (p.y - 0.2) * 1.4 + noise3(p.y * 14, 0, 0) * 0.1,
        ),
      );
      H.add(mesh(horn, thornM));
    }
    this.eyeList = [-1, 1].map(s => {
      const e = new Eye({
        r: 0.125,
        lid: hideM.clone ? (this.lidM ??= bodyMat({ color: 0x8c5a30, vertexColors: false, rough: 0.8 })) : hideM,
        side: s,
        white: 0xffd76a,
        whiteI: 1.15,
        iris: 0x2b1206,
        tall: 1.05,
        pupil: 0.5,
        depth: 0.6,
      });
      e.root.position.set(s * 0.27, 0.1, 0.43);
      e.root.rotation.y = s * 0.35;
      H.add(e.root);
      return e;
    });
    H.add(
      mesh(
        paint(
          sculpt(new THREE.SphereGeometry(0.13, 14, 10), p => {
            p.x *= 1.5;
            p.y *= 0.7;
          }),
          (p, n, c) => c.set('#5a2f1a'),
        ),
        hideM,
        { pos: [0, -0.02, 0.55] },
      ),
    );
    // legs
    this.legs = [];
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1,
        row = Math.floor(i / 2) - 1,
        g = new THREE.Group();
      g.position.set(s * 0.68, -0.02, row * -0.62 + 0.02);
      const lg = sculpt(new THREE.CapsuleGeometry(0.17, 0.28, 6, 14), p => {
        const t = (p.y + 0.3) / 0.6;
        p.x *= 1.25 - 0.3 * t;
        p.z *= 1.25 - 0.3 * t;
      });
      paint(lg, (p, n, c) =>
        mix3(
          c,
          [
            [0, '#3c2213'],
            [0.5, '#8a5630'],
            [1, '#a8713f'],
          ],
          p.y * 1.6 + 0.5,
        ),
      );
      g.add(mesh(lg, hideM, { pos: [s * 0.1, -0.27, 0], rot: [0, 0, s * 0.22] }));
      for (const d of [-1, 0, 1])
        g.add(
          mesh(
            paint(new THREE.ConeGeometry(0.055, 0.15, 6), (p, n, c) => c.set('#f0d6a0')),
            thornM,
            { pos: [s * 0.18 + d * 0.1, -0.46, 0.17], rot: [Math.PI / 2 - 0.2, 0, 0] },
          ),
        );
      B.add(g);
      this.legs.push({ g, s, row, ph: (row + 1 + (s > 0 ? 1 : 0)) % 2 });
    }
    this.anchor('head', H, [0, 0.3, 0.1]);
    this.anchor('chest', B, [0, 0.4, 0.3]);
    this.anchor('handR', H, [0.4, -0.1, 0.6]);
    this.anchor('handL', H, [-0.4, -0.1, 0.6]);
    this.collect();
    this.eo = 1;
  }
  pose(dt, n, t, k) {
    const T = this.time;
    let y = 0,
      z = 0,
      pitch = 0,
      roll = 0,
      sq = 1 + 0.025 * Math.sin(T * 2.5),
      jaw = 0.06 + 0.03 * Math.sin(T * 2.5),
      hp = 0.04 * Math.sin(T * 2.5 + 0.6),
      hy = 0.18 * Math.sin(T * 0.7),
      step = 0,
      amp = 0,
      open = 0.8,
      angry = 0.75 + this.mood,
      tuck = 0,
      spin = 0,
      dead = false;
    if (n === 'Walking_A') {
      step = t * 9;
      amp = 0.45;
      y = Math.abs(Math.sin(step)) * 0.05;
      roll = Math.sin(step) * 0.05;
    } else if (n === 'Running_A') {
      step = t * 17;
      amp = 0.8;
      y = Math.abs(Math.sin(step)) * 0.12;
      pitch = 0.08 + Math.sin(step) * 0.05;
      hp = 0.25;
      angry = 1;
    } else if (n === 'Idle') {
      const c = T % 6;
      if (c < 0.8) {
        step = c * 20;
        amp = 0.25;
        hp = 0.22;
      }
    } else if (n === 'Attack') {
      const w = bump(t, 0, 0.28, 0.42),
        l = bump(t, 0.3, 0.46, 0.9);
      z = -0.4 * w + 0.7 * l;
      pitch = -0.18 * w + 0.16 * l;
      hp = -0.15 * w - 0.5 * l + 0.55 * bump(t, 0.28, 0.36, 0.46);
      jaw = 0.5 * w + 0.1;
      sq = 1 - 0.18 * w + 0.08 * l;
      y = 0.16 * l;
      step = t * 24;
      amp = 0.5 * w;
      angry = 1;
    } else if (n === 'Attack_Heavy') {
      tuck = smooth(0.1, 0.4, t) * (1 - smooth(0.95, 1.2, t));
      spin = smooth(0.25, 1.0, t) * TAU * 2;
      y = 0.7 * bump(t, 0.4, 0.58, 0.74) + 0.12 * tuck;
      z = 0.8 * bump(t, 0.5, 0.72, 1.2);
      angry = 1;
    } else if (n === 'Cast') {
      const w = smooth(0, 0.42, t) * (1 - smooth(0.56, 0.64, t)),
        l = bump(t, 0.54, 0.64, 1);
      pitch = -0.42 * w + 0.2 * l;
      y = 0.22 * w;
      hp = -0.3 * w;
      jaw = 0.55 * w + 0.4 * l;
      sq = 1 + 0.1 * w - 0.15 * l;
      angry = 1;
      this.shake = l;
    } else if (n === 'Hit_A') {
      const h = 1 - smooth(0, 0.5, t);
      z = -0.3 * h;
      pitch = -0.22 * h;
      roll = Math.sin(t * 30) * 0.1 * h;
      hp = 0.3 * h;
      open = 0.12;
      angry = -0.6;
      jaw = 0.4 * h;
      sq = 1 - 0.16 * bump(t, 0, 0.06, 0.25);
    } else if (n === 'Death_A') {
      const f = smooth(0.12, 0.55, t);
      roll = f * Math.PI * 0.97;
      y = Math.sin(f * Math.PI) * 0.75 + f * 0.28;
      step = t * 22 * (1 - k);
      amp = 0.7 * (1 - k) + 0.15;
      open = t < 0.5 ? 1.2 : 0.05;
      angry = -1;
      jaw = 0.5;
      dead = true;
    } else if (n === 'Taunt') {
      step = t * 22;
      amp = 0.6 * bump(t, 0.05, 0.4, 1.2);
      hp = -0.35 * bump(t, 0.1, 0.5, 1.2);
      jaw = 0.6 * bump(t, 0.2, 0.5, 1.1);
      pitch = -0.14 * bump(t, 0.1, 0.5, 1.2);
    } else if (n === 'Squash') {
      sq = t < 0.4 ? 0.38 : lerp(0.6, 1, smooth(0.4, 0.75, t));
      tuck = t < 0.45 ? 0.8 : 0;
      open = 0.08;
      angry = -1;
    } else if (n === 'Stagger') {
      roll = 0.1 * Math.sin(t * 2.8);
      y = -0.2;
      hp = 0.4 + 0.1 * Math.sin(t * 2.8);
      hy = 0.3 * Math.sin(t * 2.2);
      jaw = 0.45;
      open = 0.5;
      angry = -1;
      amp = 0;
      this.look.set(Math.cos(t * 6), Math.sin(t * 6));
    }
    if (n !== 'Stagger') {
      this.look.x = damp(this.look.x, Math.sin(T * 0.7) * 0.4, 4, dt);
      this.look.y = damp(this.look.y, 0, 4, dt);
    }
    const D = (k2, v, r) => (this[k2] = damp(this[k2] ?? v, v, r, dt));
    const s = this.spring(sq, dt, 260, 13),
      w = 1 / Math.sqrt(s);
    D('yl', y, 24);
    D('zl', z, 20);
    D('pl', pitch, 16);
    D('rl', roll, 18);
    D('jl', jaw, 18);
    D('hpl', hp, 16);
    D('hyl', hy, 8);
    D('tk', tuck, 18);
    D('am', amp, 16);
    this.body.position.set(0, (0.52 - this.tk * 0.12) * Math.min(1.1, s) + this.yl, this.zl);
    this.body.scale.set(w, s, w);
    this.body.rotation.set(this.pl + spin, 0, this.rl);
    this.headG.rotation.set(this.hpl, this.hyl, 0);
    this.headG.position.set(0, 0.1, 1.02 - this.tk * 0.42);
    this.headG.scale.setScalar(1 - this.tk * 0.3);
    this.jaw.rotation.x = this.jl;
    for (const L of this.legs) {
      const p = step + L.ph * Math.PI;
      L.g.rotation.x = Math.sin(p) * this.am * 0.8;
      L.g.position.y = -0.02 + Math.max(0, Math.cos(p)) * this.am * 0.22 + this.tk * 0.3;
      L.g.scale.setScalar(1 - this.tk * 0.45);
    }
    this.flower.rotation.z = -0.12 + 0.1 * Math.sin(T * 2) - this.rl * 0.3;
    this.flower.scale.setScalar(1 + 0.05 * Math.sin(T * 2.5));
    this.leaves.forEach((l, i) => {
      l.rotation.x = -0.5 + 0.14 * Math.sin(T * 2.3 + i * 1.7);
    });
    this.eo = damp(this.eo, open, 20, dt);
    this.ang = damp(this.ang ?? 0, angry, 12, dt);
    this.eyes(dt, this.eo, this.ang, dead);
  }
}

export const CREATURES = {
  murkling: o => new Murkling(o),
  gloomwisp: o => new Gloomwisp(o),
  thornback: o => new Thornback(o),
  hollow_warden: o => new HollowWarden(o),
  baby_dragon: o => new BabyDragon(o),
  mother_dragon: o => new MotherDragon(o),
}; // id -> builder
export function createCreature(id, o) {
  const c = CREATURES[id](o);
  return o?.look ? dress(c, o.look) : c;
}
