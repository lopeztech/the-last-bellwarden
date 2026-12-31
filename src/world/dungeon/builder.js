// OWNER: dungeon. Room construction kit: walls, floors, doorways, sconces and dressing, each with matching collision and light.
import * as THREE from 'three';
import { G, rng } from '../../core/ctx.js';
import { Mesher, PAL, mulc, mixc } from './geo.js';
import { crystalGeometry } from '../../gfx/terrain.js';
import { stylize } from '../../gfx/materials.js';
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const WARM = [1, 0.5, 0.17],
  CYAN = [0.18, 0.85, 0.9],
  AMBER = [1, 0.62, 0.15],
  VIOLET = [0.6, 0.25, 1],
  MOON = [0.42, 0.68, 0.9],
  ROSE = [1, 0.22, 0.5];
const Y = new THREE.Vector3(0, 1, 0);
export const mat4 = (x, y, z, yaw = 0, s = 1, pitch = 0, roll = 0) =>
  new THREE.Matrix4().compose(
    V(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')),
    s.isVector3 ? s : V(s, s, s),
  );
export class Room {
  constructor(dg, id, { boxes, y = 0, amb, fade = [6, 15], links = [], see = [], deep }) {
    this.dg = dg;
    this.id = id;
    this.y = y;
    this.see = see;
    this.boxes = boxes;
    this.group = new THREE.Group();
    this.group.name = 'room_' + id;
    dg.root.add(this.group);
    this.m = new Mesher();
    this.big = new Mesher();
    this.tiles = new Map();
    this.ct = [];
    this.R = rng([...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7));
    dg.rooms.set(id, this);
    dg.vol.addRoom({ id, boxes, y, amb, fade, links, deep });
    const b = boxes[0];
    this.cx = b.circle ? b.circle[0] : (b.x0 + b.x1) / 2;
    this.cz = b.circle ? b.circle[1] : (b.z0 + b.z1) / 2;
  }
  get phys() {
    return this.dg.physics;
  }
  /** queue an instanced kit piece */
  tile(id, x, y, z, yaw = 0, s = 1, { tint = null, pitch = 0, roll = 0, cast = true } = {}) {
    let t = this.tiles.get(id);
    if (!t) this.tiles.set(id, (t = { m: [], c: [], cast }));
    t.m.push(mat4(x, y, z, yaw, s, pitch, roll));
    t.c.push(tint ?? [1, 1, 1]);
    return this;
  }
  solid(x, y, z, sx, sy, sz, yaw = 0, pitch = 0) {
    this.phys.addBox(V(x, y, z), V(sx, sy, sz), yaw, pitch);
    return this;
  } // centre
  prop(id, x, y, z, yaw = 0, s = 1, { solid = null, ...o } = {}) {
    this.tile(id, x, y, z, yaw, s, o);
    const sc = s.isVector3 ? s.y : s;
    if (solid) {
      const q = G.assets.size(id);
      if (solid === 'cyl')
        this.phys.addCylinder(V(x, y + (q[1] * sc) / 2, z), Math.max(q[0], q[2]) * sc * 0.45, q[1] * sc, 10);
      else this.solid(x, y + (q[1] * sc) / 2, z, q[0] * sc * 0.95, q[1] * sc, q[2] * sc * 0.95, yaw);
    }
    return this;
  }
  /** Straight wall a->b. openings: [{at, w, h, arch?:bool, spring?}] distances along a->b. kit: use kit walls for the bottom tier */
  wall(
    ax,
    az,
    bx,
    bz,
    {
      y = this.y,
      h = 12,
      openings = [],
      kit = true,
      seed = this.R.int(1, 1e6),
      t = 1.6,
      variants = true,
      ragged = 3,
      inward = null,
      col,
      col2,
      tiers = 1,
      collide = true,
    } = {},
  ) {
    const L = Math.hypot(bx - ax, bz - az),
      dx = (bx - ax) / L,
      dz = (bz - az) / L;
    let ox = -dz,
      oz = dx;
    const mx = (ax + bx) / 2,
      mz = (az + bz) / 2;
    if (inward) {
      if (ox * inward[0] + oz * inward[1] < 0) {
        ox = -ox;
        oz = -oz;
      }
    } else if (ox * (this.cx - mx) + oz * (this.cz - mz) < 0) {
      ox = -ox;
      oz = -oz;
    }
    const yaw = Math.atan2(ox, oz),
      R = rng(seed),
      P = (s, d) => [ax + dx * s + ox * d, az + dz * s + oz * d];
    const ops = [...openings].sort((a, b) => a.at - b.at);
    const spans = [];
    let s = 0;
    for (const o of ops) {
      if (o.at - o.w / 2 > s + 0.01) spans.push([s, o.at - o.w / 2]);
      s = o.at + o.w / 2;
    }
    if (s < L - 0.01) spans.push([s, L]);
    const ry = Math.atan2(dx, dz) + Math.PI / 2; // box long axis = local x
    for (const [a, b] of spans) {
      const l = b - a;
      if (collide) {
        const [px, pz] = P((a + b) / 2, -t / 2);
        this.solid(px, y + h / 2 - 0.5, pz, l, h + 1, t, ry);
      }
      const th = kit ? 4 * tiers : 0;
      if (kit)
        for (let k = 0; k < tiers; k++) {
          const n = Math.max(1, Math.round(l / 4)),
            w = l / n;
          for (let i = 0; i < n; i++) {
            const [px, pz] = P(a + w * (i + 0.5), -0.5);
            const v = R(),
              id = !variants || k ? 'd_wall' : v < 0.1 ? 'd_wall_cracked' : v < 0.22 ? 'd_wall_arched' : 'd_wall';
            this.tile(id, px, y + 4 * k, pz, yaw, V(w / 4, 1, 1), { cast: false });
          }
        }
      if (h > th)
        this.m.masonry(P(a, 0), P(b, 0), y + th, y + h, {
          out: [ox, oz],
          seed: (seed + a * 13) | 0,
          ragged,
          rowH: 1.05,
          blockW: 1.9,
          depth: kit ? -0.12 : 0.12,
          col: col ?? PAL.slate,
          col2: col2 ?? PAL.slateDk,
        });
    }
    for (const o of ops) {
      const [px, pz] = P(o.at, -t / 2);
      if (h - o.h > 0.1) {
        if (collide) this.solid(px, y + o.h + (h - o.h) / 2, pz, o.w, h - o.h, t, ry);
        if (o.arch === false)
          this.m.masonry(P(o.at - o.w / 2, 0), P(o.at + o.w / 2, 0), y + o.h, y + h, {
            out: [ox, oz],
            seed: seed + 5,
            ragged,
            col: col ?? PAL.slate,
            col2: col2 ?? PAL.slateDk,
          });
        else {
          const sp = o.spring ?? o.h - o.w / 2,
            r = o.w / 2 + 0.35,
            hole = (u, v) => {
              const X = u - r;
              const yy = v - sp;
              return yy < 0 || X * X + yy * yy < (o.w / 2 + 0.15) ** 2;
            };
          const q0 = P(o.at - r, 0.02),
            q1 = P(o.at + r, 0.02);
          this.m.masonry(q0, q1, y + sp, y + h, {
            out: [ox, oz],
            seed: seed + 5,
            ragged,
            rowH: 0.6,
            blockW: 0.9,
            depth: -0.1,
            col: col ?? PAL.slate,
            col2: col2 ?? PAL.slateDk,
            holes: (u, v) => hole(u, v - y),
          });
        }
      }
      if (o.arch !== false) {
        const [qx, qz] = P(o.at, -0.35);
        this.m.arch(qx, y, qz, yaw, {
          w: o.w,
          spring: o.spring ?? o.h - o.w / 2,
          depth: 1.5,
          size: o.size ?? 0.8,
          n: o.w > 5 ? 13 : 9,
          key: o.key ?? PAL.gold,
          seed: seed + 9,
        });
      }
    }
    return this;
  }
  /** paved rectangle + collision slab. edge: which sides hang over a drop ('nsew') and get cliff masonry */
  floor(
    x0,
    z0,
    x1,
    z1,
    {
      y = this.y,
      style = 'flag',
      edge = '',
      drop = 5,
      seed = this.R.int(1, 1e6),
      size,
      thick = 1.6,
      solid = true,
      col,
      col2,
      missing = 0,
    } = {},
  ) {
    if (solid) this.solid((x0 + x1) / 2, y - thick / 2, (z0 + z1) / 2, x1 - x0, thick, z1 - z0);
    if (style === 'flag')
      this.m.pave(x0, z0, x1, z1, y, { seed, size: size ?? 1.7, dir: x1 - x0 < z1 - z0 ? 1 : 0, col, col2, missing });
    else if (style === 'cool')
      this.m.pave(x0, z0, x1, z1, y, {
        seed,
        size: size ?? 1.5,
        dir: x1 - x0 < z1 - z0 ? 1 : 0,
        col: PAL.flagCool,
        col2: PAL.slateDk,
        missing,
      });
    else if (style === 'tile' || style === 'dirt') {
      const nx = Math.max(1, Math.round((x1 - x0) / 4)),
        nz = Math.max(1, Math.round((z1 - z0) / 4)),
        w = (x1 - x0) / nx,
        d = (z1 - z0) / nz,
        R = rng(seed);
      for (let i = 0; i < nx; i++)
        for (let k = 0; k < nz; k++) {
          const v = R();
          this.tile(
            style === 'dirt'
              ? v < 0.3
                ? 'd_floor_dirt_large_rocky'
                : 'd_floor_dirt_large'
              : v < 0.08
                ? 'd_floor_tile_large_rocks'
                : 'd_floor_tile_large',
            x0 + w * (i + 0.5),
            y - 0.05,
            z0 + d * (k + 0.5),
            0,
            V(w / 4, 1, d / 4),
            { cast: false, tint: [0.8, 0.79, 0.84] },
          );
        }
    }
    for (const e of edge) {
      const [a, b, o] = {
        n: [
          [x0, z0],
          [x1, z0],
          [0, -1],
        ],
        s: [
          [x0, z1],
          [x1, z1],
          [0, 1],
        ],
        w: [
          [x0, z0],
          [x0, z1],
          [-1, 0],
        ],
        e: [
          [x1, z0],
          [x1, z1],
          [1, 0],
        ],
      }[e];
      this.cliff(a, b, o, y, drop, seed + e.charCodeAt(0));
    }
    return this;
  }
  /** hanging, crumbling masonry under a floor edge with a lip */
  cliff(a, b, out, y, drop, seed = 1) {
    const R = rng(seed),
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      dx = (b[0] - a[0]) / L,
      dz = (b[1] - a[1]) / L;
    this.m.masonry(a, b, y - drop, y - 0.32, {
      out,
      seed,
      rowH: 0.8,
      blockW: 1.5,
      depth: 0.02,
      jitter: 0.14,
      col: PAL.slateWarm,
      col2: PAL.slateDk,
    });
    let s = 0;
    while (s < L) {
      const w = Math.min(L - s, R.range(1.1, 2)),
        m = s + w / 2;
      if (R() > 0.07)
        this.m.box(
          mat4(
            a[0] + dx * m + out[0] * 0.02,
            y - 0.17,
            a[1] + dz * m + out[1] * 0.02,
            Math.atan2(dx, dz) + Math.PI / 2,
          ),
          w - 0.05,
          0.32,
          0.5 + R() * 0.14,
          mulc(PAL.slateWarm, R.range(0.95, 1.25)),
          0.07,
          'x',
        );
      s += w;
    }
  }
  /** steps between two heights. axis dir = [dx,dz] uphill; x,z = centre of the bottom edge */
  stairs(x, z, dir, w, y0, y1, run, { seed = 3, cheek = true, col = PAL.slateWarm, col2 = PAL.flag } = {}) {
    const n = Math.round((y1 - y0) / 0.34),
      R = rng(seed),
      yaw = Math.atan2(dir[0], dir[1]),
      rh = (y1 - y0) / n,
      rd = run / n;
    for (let i = 0; i < n; i++) {
      const d = rd * (i + 0.5),
        hh = rh * (i + 1);
      let u = -w / 2;
      while (u < w / 2 - 0.02) {
        let bw = R.range(1.1, 2.1);
        if (w / 2 - u - bw < 0.6) bw = w / 2 - u;
        const c = u + bw / 2;
        this.m.box(
          mat4(x + dir[0] * d + dir[1] * c, y0 + hh - rh * 1.15, z + dir[1] * d - dir[0] * c, yaw),
          bw - 0.04,
          rh * 1.5,
          rd + 0.16,
          mulc(mixc(col, col2, R()), R.range(0.85, 1.1)),
          0.05,
          'yZ',
        );
        u += bw;
      }
    }
    const len = Math.hypot(run, y1 - y0),
      p = Math.atan2(y1 - y0, run);
    const th = 1.2;
    this.solid(
      x + (dir[0] * run) / 2 + 0,
      (y0 + y1) / 2 - th / 2 / Math.cos(p) + 0.06,
      z + (dir[1] * run) / 2,
      w,
      th,
      len + 0.3,
      yaw,
      -p,
    );
    return this;
  }
  /** ring sector platform (angles from north, clockwise). faces: i inner, o outer, a start, b end get cliff masonry */
  sector(
    cx,
    cz,
    r0,
    r1,
    a0,
    a1,
    y,
    {
      faces = '',
      drop = 5,
      seed = this.R.int(1, 1e6),
      thick = 1.6,
      size = 1.6,
      keep = null,
      pave = true,
      solid = true,
      col,
      col2,
    } = {},
  ) {
    const P = (r, a) => [cx + Math.sin(a) * r, cz - Math.cos(a) * r];
    if (pave) this.m.paveRing(cx, cz, r0, r1, a0, a1, y, { seed, size, keep, col, col2 });
    const n = Math.max(1, Math.round(((a1 - a0) * r1) / 3)),
      C = new Mesher(),
      da = (a1 - a0) / n;
    for (let i = 0; i < n; i++) {
      const s = a0 + da * i,
        t = s + da;
      if (solid && !(keep && !keep((r0 + r1) / 2, (s + t) / 2)))
        C.slab([P(r0, s), P(r0, t), P(r1, t), P(r1, s)], y, thick, 0.001, PAL.slate);
      const m = (s + t) / 2;
      if (faces.includes('i')) this.cliff(P(r0, s), P(r0, t), [-Math.sin(m), Math.cos(m)], y, drop, seed + i);
      if (faces.includes('o')) this.cliff(P(r1, s), P(r1, t), [Math.sin(m), -Math.cos(m)], y, drop, seed + i + 50);
    }
    if (faces.includes('a')) this.cliff(P(r0, a0), P(r1, a0), [-Math.cos(a0), -Math.sin(a0)], y, drop, seed + 97);
    if (faces.includes('b')) this.cliff(P(r0, a1), P(r1, a1), [Math.cos(a1), Math.sin(a1)], y, drop, seed + 98);
    if (solid && C.count) this.phys.addStatic(C.build(null));
    return this;
  }
  /** polygonal rotunda wall. n chords around apothem R. panels: Map(centreIndex -> [{y,h,openings?}]) replaces 3 chords by one straight panel */
  rotunda(
    cx,
    cz,
    n,
    R,
    y,
    h,
    panels = {},
    { span = 1, ribs = true, ribH = 11, reach = 9, ribCol = PAL.slateDk, wall = {} } = {},
  ) {
    const da = (Math.PI * 2) / n,
      Rv = R / Math.cos(da / 2),
      at = a => [cx + Math.sin(a) * Rv, cz - Math.cos(a) * Rv],
      used = new Set();
    for (const k in panels) for (let q = -span; q <= span; q++) used.add((+k + q + n) % n);
    for (const k in panels) {
      const a = k * da,
        w = (span + 0.5) * da,
        A = at(a - w),
        B = at(a + w),
        inw = [-Math.sin(a), Math.cos(a)],
        L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      for (const p of panels[k])
        this.wall(A[0], A[1], B[0], B[1], {
          inward: inw,
          ...wall,
          ...p,
          openings: (p.openings ?? []).map(o => ({ at: L / 2, ...o })),
        });
    }
    for (let i = 0; i < n; i++)
      if (!used.has(i)) {
        const a = i * da,
          A = at(a - da / 2),
          B = at(a + da / 2);
        this.wall(A[0], A[1], B[0], B[1], { inward: [-Math.sin(a), Math.cos(a)], y, h, ...wall });
      }
    if (ribs)
      for (const k in panels)
        for (const s of [-1, 1])
          this.rib(cx, cz, k * da + s * (span + 0.5) * da, Rv - 0.25, y, ribH, { reach, col: ribCol });
    return this;
  }
  /** great pilaster that bends into a vault rib and dies in the dark */
  rib(cx, cz, a, R, y, h, { reach = 9, col = PAL.slateDk, w = 1.25, d = 1.5, solid = true } = {}) {
    const S = Math.sin(a),
      C = -Math.cos(a),
      yaw = Math.atan2(-S, -C),
      M = this.m,
      rr = this.R;
    const px = r => cx + S * r,
      pz = r => cz + C * r;
    M.boxAt(px(R - d / 2), y, pz(R - d / 2), w + 0.7, 0.9, d + 0.7, mulc(col, 1.25), { yaw, bev: 0.12 });
    let H = 0.9;
    while (H < h - 0.4) {
      const b = Math.min(rr.range(1, 1.5), h - H);
      M.boxAt(
        px(R - d / 2),
        y + H,
        pz(R - d / 2),
        w,
        b - 0.04,
        d,
        mulc(mixc(col, PAL.slate, rr() * 0.6), rr.range(0.9, 1.15)),
        { yaw, bev: 0.09 },
      );
      H += b;
    }
    M.boxAt(px(R - d / 2 - 0.1), y + h, pz(R - d / 2 - 0.1), w + 0.8, 0.8, d + 0.9, mulc(col, 1.4), { yaw, bev: 0.15 });
    if (reach)
      for (let i = 0, n = 9; i < n; i++) {
        const t0 = (i / n) * 1.35,
          r = R - d / 2 - Math.sin(t0) * 0 - (1 - Math.cos(t0)) * reach,
          yy = y + h + 0.8 + Math.sin(t0) * reach * 1.05;
        M.box(
          mat4(px(r), yy + 0.4, pz(r), yaw, 1, t0),
          w * 0.9,
          reach * 0.17,
          d * 0.85,
          mulc(mixc(col, PAL.slate, rr() * 0.5), rr.range(0.9, 1.1)),
          0.1,
        );
      }
    if (solid) this.solid(px(R - d / 2), y + h / 2, pz(R - d / 2), w, h, d, yaw);
    return this;
  }
  light(x, y, z, color, r, i) {
    this.dg.vol.add({ x, y, z, color, r, i, room: this.id });
    return this;
  }
  /** Mounted torch. x,z on the wall face, yaw faces the room */
  sconce(x, y, z, yaw, { color = WARM, i = 1.5, r = 13, power = 34, live = true, s = 1.25 } = {}) {
    const ox = Math.sin(yaw),
      oz = Math.cos(yaw);
    this.tile('d_torch_mounted', x + ox * 0.02, y, z + oz * 0.02, yaw, s);
    this.m.boxAt(x + ox * 0.1, y - 0.9 * s, z + oz * 0.1, 0.7, 1.5 * s, 0.22, PAL.iron, { yaw });
    return this.fire(x + ox * 0.33 * s, y + 0.62 * s, z + oz * 0.33 * s, { color, i, r, power, live, size: 1.05 });
  }
  /** flame + halo + baked light + pooled light. Returns handle {set(on)} */
  fire(
    x,
    y,
    z,
    { color = WARM, i = 1.5, r = 13, power = 34, live = true, size = 1, halo = 1, bake = true, on = true } = {},
  ) {
    const f = this.dg.flames.add(x, y, z, size, color, on),
      g = this.dg.glows.add(x, y + 0.35 * size, z, 5.2 * size, color, on ? 0.3 * halo : 0, {});
    if (bake) this.light(x, y + 0.4, z, color, r, i);
    const l = live ? this.dg.pool.add(x, y + 0.6, z, color, power, { on }) : null;
    this.last = {
      set: v => {
        f.on = v;
        g.k = v ? 0.3 * halo : 0;
        if (l) l.on = v;
        this.dg.flames.dirty();
        this.dg.glows.dirty();
      },
      pos: V(x, y, z),
    };
    return this;
  }
  /** candles: a cluster on a surface */
  candles(x, y, z, n = 5, rad = 0.7, { i = 0.8, r = 7, live = false, seed = 5 } = {}) {
    const R = rng((seed + x * 7 + z * 13) | 0);
    for (let k = 0; k < n; k++) {
      const a = R() * 6.28,
        d = Math.sqrt(R()) * rad,
        s = R.range(0.75, 1.35),
        id = R.pick(['h_candle', 'h_candle_melted', 'h_candle_thin']);
      const hh = { h_candle: 0.79, h_candle_melted: 0.63, h_candle_thin: 0.79 }[id],
        px = x + Math.cos(a) * d,
        pz = z + Math.sin(a) * d;
      this.tile(id, px, y, pz, R() * 6, s, { cast: false });
      this.dg.flames.add(px, y + hh * s - 0.06, pz, 0.34, WARM);
    }
    this.dg.glows.add(x, y + 0.9, z, 3.4, WARM, 0.34);
    this.light(x, y + 1.1, z, WARM, r, i);
    if (live) this.dg.pool.add(x, y + 1.6, z, WARM, 18);
    return this;
  }
  /** cluster of glowing bell-crystal */
  crystals(
    x,
    y,
    z,
    n = 5,
    size = 1,
    { color = CYAN, i = 1.1, r = 9, tilt = [0, 1, 0], live = false, seed = 1, power = 22 } = {},
  ) {
    const R = rng((seed + x * 11 + z * 17 + n) | 0),
      up = V(...tilt).normalize();
    for (let k = 0; k < n; k++) {
      const a = R() * 6.28,
        d = k ? R.range(0.3, 1) * size * 0.75 : 0,
        s = size * (k ? R.range(0.35, 0.75) : 1),
        q = new THREE.Quaternion().setFromUnitVectors(
          Y,
          up
            .clone()
            .add(V((Math.cos(a) * d * 0.55) / size, 0, (Math.sin(a) * d * 0.55) / size))
            .normalize(),
        );
      const o = V(Math.cos(a) * d, 0, Math.sin(a) * d).applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(Y, up),
      );
      this.dg.crystal(
        color,
        new THREE.Matrix4().compose(V(x, y, z).add(o), q, V(s, s * R.range(0.9, 1.4), s)),
        this.id,
      );
    }
    this.dg.glows.add(x + up.x, y + up.y * size, z + up.z, 5 * size, color, 0.3, { pulse: 0.02 });
    this.light(x + up.x * 1.2, y + up.y * 1.2 + 0.3, z + up.z * 1.2, color, r, i);
    if (live) this.dg.pool.add(x + up.x * 1.5, y + up.y * 1.5 + 0.5, z + up.z * 1.5, color, power, { flicker: 0.02 });
    return this;
  }
  finish() {
    const dg = this.dg;
    if (this.m.count) this.group.add(this.m.build(dg.stone));
    if (this.big.count) {
      const b = this.big.build(dg.metal, { cast: true });
      this.group.add(b);
    }
    for (const [id, t] of this.tiles) {
      const g = G.assets.instances(id, t.m, { shadow: t.cast });
      g.traverse(o => {
        if (!o.isInstancedMesh) return;
        o.material = dg.vol.lit(o.material);
        if (t.c.some(c => c[0] !== 1 || c[1] !== 1 || c[2] !== 1))
          t.c.forEach((c, i) => o.setColorAt(i, _c.setRGB(...c)));
      });
      g.userData.noCollide = true;
      this.group.add(g);
    }
    this.tiles.clear();
  }
}
const _c = new THREE.Color();
/** emissive crystal material, one per colour */
export function crystalMaterial(color) {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color[0] * 0.35 + 0.1, color[1] * 0.35 + 0.1, color[2] * 0.35 + 0.1),
    emissive: new THREE.Color(...color),
    emissiveIntensity: 0.9,
    roughness: 0.18,
    flatShading: true,
  });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n{ float f = 1. - saturate(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance *= .35 + 1.9 * f * f + .5 * saturate(normal.y); }',
    );
  };
  m.customProgramCacheKey = () => 'dgcrystal';
  return stylize(m, { kind: 'prop', brush: 0.05, rim: 0.6, keepRoughness: true });
}
export { crystalGeometry };
