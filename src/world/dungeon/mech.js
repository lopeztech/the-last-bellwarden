// OWNER: dungeon. Moving machinery that belongs only to the Undercroft: bridges, portcullises, cracked walls, bell-pulls, the great bell, the exit light.
import * as THREE from 'three';
import { G, wait, ease, clamp, rng, smooth } from '../../core/ctx.js';
import { Mesher, PAL, mulc, mixc, bellGeometry, bellColor, linkGeometry } from './geo.js';
import { V, mat4, CYAN } from './builder.js';
import { U } from '../../gfx/materials.js';
export const sfx = (id, pos, o = {}) => {
  try {
    G.audio.play(id, { pos, ...o });
  } catch {}
};
export const fx = (name, pos, o = {}) => {
  try {
    G.vfx.burst(name, pos, o);
  } catch {}
};
export const opened = id => !!G.state.opened[id];
export const markOpen = (id, v = true) => {
  G.state.opened[id] = v;
};
const glowMat = color => {
  const m = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color[0] * 1.6 + 0.05, color[1] * 1.6 + 0.05, color[2] * 1.6 + 0.05),
  });
  m.userData.noStylize = true;
  return m;
};

/** Stone span that rises out of the dark or sinks into it. len along local z, w wide. .set(on, instant) */
export class Bridge {
  constructor(dg, room, { x, y, z, len, w = 3.2, yaw = 0, color = CYAN, on = false, drop = 4.5, seed = 4, pitch = 0 }) {
    Object.assign(this, { dg, on, drop, y, k: on ? 1 : 0, color });
    const M = new Mesher(),
      R = rng((seed + len * 10) | 0);
    const g = (this.root = new THREE.Group());
    const n = Math.round(len / 1.25),
      s = len / n;
    for (let i = 0; i < n; i++) {
      const c = mulc(mixc(PAL.slateWarm, PAL.flagCool, R()), R.range(0.85, 1.15));
      M.box(mat4(0, -0.24, -len / 2 + s * (i + 0.5)), w - R() * 0.12, 0.48, s - 0.05, c, 0.08);
    }
    for (const e of [-1, 1])
      for (let i = 0; i < n; i += 2)
        M.box(
          mat4(e * (w / 2 - 0.18), 0.1, -len / 2 + s * (i + 0.5)),
          0.36,
          0.22,
          s * 0.8,
          mulc(PAL.slateDk, 1.2),
          0.06,
        );
    for (let i = 0; i < n; i += 3)
      M.box(mat4(0, -0.75, -len / 2 + s * (i + 0.5)), w * 0.55, 0.6, 0.5, PAL.slateDk, 0.1);
    const mesh = M.build(dg.stoneDyn, { cast: true });
    g.add(mesh);
    const S = new Mesher();
    for (const e of [-1, 1]) S.box(mat4(e * (w / 2 + 0.01), -0.22, 0), 0.05, 0.1, len - 0.3, [1, 1, 1], 0);
    for (let i = 1; i < n; i += 2) S.box(mat4(0, 0.012, -len / 2 + s * (i + 0.5)), w * 0.3, 0.02, 0.16, [1, 1, 1], 0);
    const gl = new THREE.Mesh(S.geometry(), (this.mat = glowMat(color)));
    gl.userData.noCollide = true;
    g.add(gl);
    g.position.set(x, y - (on ? 0 : drop), z);
    g.rotation.set(pitch, yaw, 0, 'YXZ');
    room.group.add(g);
    this.h = dg.physics.addDynamic(g, { geometry: new THREE.BoxGeometry(w, 1, len).translate(0, -0.5, 0) });
    this.h.enabled = on;
    this.pos = V(x, y, z);
    dg.onUpdate(dt => this.update(dt));
    this.paint();
  }
  paint() {
    const k = 0.18 + 0.82 * this.k;
    this.mat.color.setRGB(
      (this.color[0] * 1.7 + 0.05) * k,
      (this.color[1] * 1.7 + 0.05) * k,
      (this.color[2] * 1.7 + 0.05) * k,
    );
  }
  set(on, instant) {
    if (this.on === on && !instant) return;
    this.on = on;
    if (instant) {
      this.k = on ? 1 : 0;
      this.root.position.y = this.y - (1 - this.k) * this.drop;
      this.h.enabled = on;
      this.paint();
    } else sfx(on ? 'bridge_up' : 'bridge_down', this.pos, { volume: 0.7 });
  }
  update(dt) {
    const t = this.on ? 1 : 0;
    if (this.k === t) return;
    this.k = clamp(this.k + Math.sign(t - this.k) * dt * (this.on ? 1.9 : 1.6));
    const e = this.on ? ease.out(this.k) : ease.inOut(this.k);
    this.root.position.y = this.y - (1 - e) * this.drop;
    this.h.enabled = this.k > 0.5;
    this.paint();
    if (this.on && this.k === 1) {
      fx('dust', this.pos, { scale: 1.4 });
      G.gfx.shake?.(0.08, 0.15);
    }
  }
}
/** Iron portcullis sized to an opening. .set(open, instant) */
export class Portcullis {
  constructor(dg, room, { x, y, z, w = 4, h = 4.4, yaw = 0, open = false, color = null, seed = 1 }) {
    Object.assign(this, { dg, open, y, h, k: open ? 1 : 0 });
    const M = new Mesher(),
      g = (this.root = new THREE.Group()),
      n = Math.round(w / 0.62);
    for (let i = 0; i <= n; i++) {
      const X = -w / 2 + 0.1 + ((w - 0.2) * i) / n;
      M.box(mat4(X, h / 2, 0), 0.17, h, 0.17, PAL.ironLt, 0.04);
      M.box(mat4(X, -0.02, 0, Math.PI / 4), 0.13, 0.34, 0.13, PAL.ironLt, 0.05);
    }
    for (let k = 0; k < 4; k++) M.box(mat4(0, 0.55 + (k * (h - 0.8)) / 3, 0), w, 0.2, 0.24, PAL.iron, 0.04);
    M.box(mat4(0, h * 0.52, 0.06), 1.15, 1.15, 0.22, PAL.bronzeDk, 0.1);
    const mesh = M.build(dg.metalDyn, { cast: true });
    g.add(mesh);
    if (color) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), glowMat(color));
      s.scale.z = 0.5;
      s.position.set(0, h * 0.52, 0.2);
      g.add(s);
      const s2 = s.clone();
      s2.position.z = -0.12;
      g.add(s2);
    }
    g.position.set(x, y + (open ? h - 0.35 : 0), z);
    g.rotation.y = yaw;
    room.group.add(g);
    this.pos = V(x, y + 1, z);
    this.H = dg.physics.addDynamic(g, { geometry: new THREE.BoxGeometry(w, h, 0.8).translate(0, h / 2, 0) });
    this.H.enabled = !open;
    dg.onUpdate(dt => this.update(dt));
  }
  set(open, instant) {
    if (this.open === open && !instant) return;
    this.open = open;
    if (instant) {
      this.k = open ? 1 : 0;
      this.root.position.y = this.y + this.k * (this.h - 0.35);
      this.H.enabled = !open;
    } else {
      sfx('gate', this.pos);
    }
  }
  update(dt) {
    const t = this.open ? 1 : 0;
    if (this.k === t) return;
    this.k = clamp(this.k + (t ? dt / 1.1 : -dt / 0.35));
    const e = t ? ease.inOut(this.k) : this.k ** 2;
    this.root.position.y = this.y + e * (this.h - 0.35);
    this.H.enabled = this.k < 0.6;
    if (this.k === t) {
      if (!t) {
        G.gfx.shake?.(0.15, 0.2);
        fx('dust', this.pos.clone().setY(this.y), { scale: 1.2 });
      }
    }
  }
}
/** Hangs a portcullis that remembers it was opened */
export const savedGate = (dg, room, id, o) => {
  const g = new Portcullis(dg, room, { ...o, open: opened(id) });
  g.unlock = () => {
    if (g.open) return;
    markOpen(id);
    g.set(true);
  };
  return g;
};

/** A wall that gives way to a ground pound, bomb or a few sword blows. The reveal is remembered. */
export function crackedWall(dg, room, { id, x, y, z, yaw = 0, w = 4, h = 4, onBreak }) {
  if (opened(id)) return { broken: true };
  const root = new THREE.Group(),
    M = new Mesher(),
    R = rng(id.length * 91 + 7);
  const cols = 5,
    rows = 5;
  const cell = [];
  for (let i = 0; i < cols; i++)
    for (let k = 0; k < rows; k++) {
      const bw = w / cols,
        bh = h / rows,
        X = -w / 2 + bw * (i + 0.5) + (k % 2 ? 0.12 : -0.12),
        Y2 = bh * (k + 0.5),
        d = Math.hypot(X / w, (Y2 - h * 0.45) / h),
        out = d < 0.34 ? R.range(-0.1, 0.22) : R.range(-0.04, 0.05),
        c = mulc(mixc(PAL.slateWarm, PAL.slateDk, R()), d < 0.3 ? 1.15 : 1);
      M.box(
        mat4(X, Y2, out, R.range(-0.09, 0.09), 1, R.range(-0.06, 0.06), R.range(-0.07, 0.07)),
        bw - 0.07,
        bh - 0.07,
        0.9,
        c,
        0.1,
      );
      cell.push([X, Y2]);
    }
  // dark, branching cracks with a breath of light behind them
  const C = new Mesher();
  for (let b = 0; b < 7; b++) {
    let a = (b / 7) * 6.28 + R(),
      px = 0,
      py = h * 0.45,
      wd = 0.16;
    for (let s = 0; s < 5; s++) {
      const l = (R.range(0.25, 0.5) * h) / 4,
        nx = px + (Math.cos(a) * l * w) / h,
        ny = py + Math.sin(a) * l;
      if (Math.abs(nx) > w / 2 - 0.2 || ny < 0.1 || ny > h - 0.15) break;
      const ox = -Math.sin(a) * wd,
        oy = Math.cos(a) * wd;
      C.quad(
        [px - ox, py - oy, 0.62],
        [nx - ox * 0.6, ny - oy * 0.6, 0.6],
        [nx + ox * 0.6, ny + oy * 0.6, 0.6],
        [px + ox, py + oy, 0.62],
        [1, 1, 1],
        [0, 0, 1],
      );
      px = nx;
      py = ny;
      a += R.range(-0.7, 0.7);
      wd *= 0.72;
    }
  }
  root.add(M.build(dg.stoneDyn, { cast: true }));
  const cm = new THREE.MeshBasicMaterial({ color: 0x0a1215 });
  cm.userData.noStylize = true;
  const cr = new THREE.Mesh(C.geometry(), cm);
  root.add(cr);
  const cb = cr.clone();
  cb.rotation.y = Math.PI;
  root.add(cb);
  root.position.set(x, y, z);
  root.rotation.y = yaw;
  room.group.add(root);
  const H = dg.physics.addDynamic(root, { geometry: new THREE.BoxGeometry(w, h, 1.1).translate(0, h / 2, 0) });
  let hp = 3,
    shakeT = 0;
  const e = dg.entities.add({
    id,
    kind: 'cracked',
    pos: V(x, y + 1, z),
    radius: w * 0.42,
    update(dt) {
      if (shakeT > 0) {
        shakeT -= dt;
        root.position.x = x + Math.sin(shakeT * 90) * 0.05 * (shakeT > 0 ? 1 : 0);
      }
    },
    onHit(info) {
      const p = info?.kind === 'pound' || info?.kind === 'bomb';
      hp -= p ? 3 : 1;
      if (hp > 0) {
        shakeT = 0.22;
        sfx('stone_hit', e.pos);
        fx('dust', e.pos.clone().add(V(Math.sin(yaw) * 0.7, 0.4, Math.cos(yaw) * 0.7)), { scale: 0.8 });
        G.gfx.hitStop?.(0.04);
        cm.color.setHex(hp === 1 ? 0x1d6b70 : 0x10333a);
        return true;
      }
      H.remove();
      markOpen(id);
      G.state.stats.secrets++;
      sfx('wall_break', e.pos);
      G.gfx.shake?.(0.45, 0.4);
      G.gfx.hitStop?.(0.08);
      fx('rubble', e.pos, { scale: 2 });
      fx('dust', e.pos, { scale: 3, count: 30 });
      root.removeFromParent();
      dg.entities.remove(e);
      shatter(dg, room, cell, w / cols, h / rows, x, y, z, yaw);
      wait(0.35).then(() => sfx('secret', e.pos));
      onBreak?.();
      return true;
    },
  });
  e.break = () => e.onHit({ kind: 'bomb' });
  return e;
}
/** tumbling blocks (one instanced mesh, fades by sinking) */
function shatter(dg, room, cells, bw, bh, x, y, z, yaw) {
  const m = new Mesher();
  m.box(new THREE.Matrix4(), bw * 0.8, bh * 0.8, 0.7, PAL.slateWarm, 0.1);
  const im = new THREE.InstancedMesh(m.geometry(), dg.stoneDyn, cells.length);
  im.castShadow = true;
  im.frustumCulled = false;
  room.group.add(im);
  const R = rng(9),
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    side = Math.sign((G.player.position.x - x) * s + (G.player.position.z - z) * c) || 1;
  const P = cells.map(([X, Y2]) => ({
    p: V(x + X * c, y + Y2, z - X * s),
    v: V(-s * side * R.range(2, 7) + R.range(-2, 2), R.range(1, 6), -c * side * R.range(2, 7) + R.range(-2, 2)),
    r: V(R() * 6, R() * 6, R() * 6),
    w: V(R.range(-7, 7), R.range(-7, 7), R.range(-7, 7)),
  }));
  let t = 0;
  const q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    M = new THREE.Matrix4(),
    one = V(1, 1, 1);
  const f = dt => {
    t += dt;
    P.forEach((o, i) => {
      o.v.y -= 24 * dt;
      o.p.addScaledVector(o.v, dt);
      o.r.addScaledVector(o.w, dt);
      if (o.p.y < y + 0.25 && t < 2.2) {
        o.p.y = y + 0.25;
        o.v.y *= -0.3;
        o.v.x *= 0.6;
        o.v.z *= 0.6;
        o.w.multiplyScalar(0.5);
      }
      if (t > 2.2) o.p.y = Math.min(o.p.y, y + 0.25 - (t - 2.2) * 0.7);
      im.setMatrixAt(i, M.compose(o.p, q.setFromEuler(E.set(o.r.x, o.r.y, o.r.z)), one));
    });
    im.instanceMatrix.needsUpdate = true;
    if (t > 3.4) {
      im.removeFromParent();
      im.dispose();
      dg.updaters.splice(dg.updaters.indexOf(f), 1);
    }
  };
  dg.onUpdate(f);
}
/** Rope with a hand bell. {once} levers stay pulled. */
export function bellPull(
  dg,
  room,
  { id, x, y, z, yaw = 0, prompt = 'Pull the bell-rope', once = false, onPull, height = 4.2 },
) {
  const g = new THREE.Group(),
    M = new Mesher(),
    R = rng(5);
  M.box(mat4(0, height, -0.35), 0.3, 0.3, 1.5, PAL.woodDk, 0.06);
  M.box(mat4(0, height - 0.55, -0.95), 0.3, 1.4, 0.3, PAL.woodDk, 0.06, '');
  M.geo(bellGeometry(16), mat4(0, height - 1.35, 0.2, 0, 0.95), bellColor(R));
  g.add(M.build(dg.metalDyn, { cast: true }));
  const rope = new THREE.Group();
  rope.position.set(0, height - 0.6, 0.2);
  const r2 = new Mesher();
  r2.tube(
    [
      [0, 0, 0],
      [0.03, -1, 0],
      [0, -height + 2.1, 0],
    ],
    0.05,
    0.05,
    PAL.bone,
    { seg: 6, radial: 5 },
  );
  r2.box(mat4(0, -height + 1.95, 0), 0.2, 0.42, 0.2, PAL.clay, 0.06);
  r2.box(mat4(0, -height + 1.68, 0), 0.13, 0.2, 0.13, PAL.gold, 0.04);
  rope.add(r2.build(dg.stoneDyn));
  g.add(rope);
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  room.group.add(g);
  let t = 9,
    busy = false;
  const e = dg.entities.add({
    id,
    kind: 'bellpull',
    pos: V(x + Math.sin(yaw) * 0.5, y + 1, z + Math.cos(yaw) * 0.5),
    radius: 0.8,
    prompt,
    pulled: once && opened(id),
    canInteract: () => !busy && !e.pulled,
    async interact() {
      busy = true;
      t = 0;
      if (once) {
        markOpen(id);
        e.pulled = true;
      }
      sfx('bell_small', e.pos);
      await wait(0.25);
      await onPull?.();
      await wait(0.5);
      busy = false;
    },
    update(dt) {
      t += dt;
      const k = t < 0.25 ? smooth(0, 0.25, t) : Math.exp(-(t - 0.25) * 2.6);
      rope.position.y = height - 0.6 - k * 0.38;
      rope.rotation.z = Math.sin(t * 5) * 0.16 * Math.exp(-t * 0.8) + Math.sin(G.time.now * 0.9 + x) * 0.015;
    },
  });
  return e;
}
const linkGeo = linkGeometry();
/** taut chain between points as one instanced mesh */
export function chain(room, a, b, scale = 1, sag = 0) {
  const L = a.distanceTo(b),
    st = 0.62 * scale,
    n = Math.max(2, Math.round(L / st)),
    out = room.dg.links,
    p = V(0, 0, 0),
    q = V(0, 0, 0),
    Q = new THREE.Quaternion(),
    T = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      f = u =>
        p
          .copy(a)
          .lerp(b, u)
          .setY(a.y + (b.y - a.y) * u - Math.sin(u * Math.PI) * sag);
    q.copy(f(Math.min(1, t + 0.02)))
      .sub(f(Math.max(0, t - 0.02)))
      .normalize();
    f(t);
    Q.setFromUnitVectors(_up, q);
    if (i % 2) Q.multiply(T.setFromAxisAngle(_up, Math.PI / 2));
    out.push({ room: room.id, m: new THREE.Matrix4().compose(p, Q, V(scale, scale, scale)) });
  }
}
const _up = V(0, 1, 0);
export { linkGeo };

/** Column of light that carries the party home */
export function exitLight(dg, { x, y, z, onEnter }) {
  const g = new THREE.Group(),
    geo = new THREE.CylinderGeometry(2.1, 2.5, 26, 40, 1, true).translate(0, 13, 0),
    mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, uNoise: U.uNoise, uK: { value: 0 } },
      vertexShader:
        'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader:
        'uniform float uTime, uK; uniform sampler2D uNoise; varying vec2 vU; varying vec3 vN, vV; void main(){ float n = texture2D(uNoise, vec2(vU.x * 3., vU.y * 1.2 - uTime * .25)).r, n2 = texture2D(uNoise, vec2(vU.x * 6. + .3, vU.y * .5 - uTime * .4)).g; float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 1.4) * smoothstep(0., .03, vU.y) * pow(1. - vU.y, 1.3) * (.35 + n * n2 * 2.6); vec3 c = mix(vec3(1., .82, .45), vec3(.55, 1., .95), vU.y * 1.3 + n * .3); gl_FragColor = vec4(c * a * 1.7 * uK, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  g.add(m);
  const m2 = m.clone();
  m2.scale.set(0.55, 0.8, 0.55);
  g.add(m2);
  g.position.set(x, y, z);
  dg.root.add(g);
  const gl = [
    dg.glows.add(x, y + 0.08, z, 8, [1, 0.85, 0.5], 0.9, { flat: true, pulse: 0.02 }),
    dg.glows.add(x, y + 2, z, 9, [0.6, 1, 0.95], 0.5, { pulse: 0.02 }),
  ];
  const l = dg.pool.add(x, y + 3, z, [1, 0.9, 0.65], 60, { dist: 22, flicker: 0.03 });
  void gl;
  void l;
  let t = 0,
    used = false;
  return dg.entities.add({
    id: 'uc_exit',
    kind: 'exit',
    pos: V(x, y + 1, z),
    radius: 1.6,
    root: null,
    prompt: 'Step into the light',
    canInteract: () => !used && G.mode === 'field',
    async interact() {
      used = true;
      await onEnter();
      used = false;
    },
    update(dt) {
      t += dt;
      mat.uniforms.uK.value = smooth(0, 1.6, t);
      m.rotation.y += dt * 0.15;
      m2.rotation.y -= dt * 0.3;
      const p = G.player.position;
      if (t > 2.5 && !used && G.mode === 'field' && Math.hypot(p.x - x, p.z - z) < 1.3 && Math.abs(p.y - y) < 2)
        this.interact();
    },
  });
}
/** The colossal bell. k lights (0..n) around its waist show how far the dungeon has come. */
export class GreatBell {
  constructor(dg, room, { x, y, z, size = 11 }) {
    this.dg = dg;
    const g = (this.root = new THREE.Group()),
      R = rng(12),
      M = new Mesher();
    M.geo(bellGeometry(56), mat4(0, 0, 0, 0, V(size, size, size)), bellColor(R, { k: 1 }));
    const lug = size * 1.0;
    M.box(mat4(0, lug + 0.5, 0), 1.6, 1.4, 5.4, PAL.bronzeDk, 0.2);
    for (const e of [-1, 1]) M.box(mat4(0, lug + 0.2, e * 1.7), 2.1, 2.2, 0.6, PAL.bronze, 0.15);
    M.box(mat4(0, lug + 1.9, 0), 3, 1.7, 9.5, PAL.woodDk, 0.2);
    for (const e of [-3.4, -1.2, 1.2, 3.4]) M.box(mat4(0, lug + 1.9, e), 3.25, 1.95, 0.5, PAL.iron, 0.1);
    M.geo(new THREE.SphereGeometry(1, 16, 12), mat4(0, 0.6, 0, 0, 1.25), PAL.iron);
    M.geo(new THREE.CylinderGeometry(0.22, 0.32, size * 0.8, 8), mat4(0, size * 0.45, 0), PAL.iron);
    g.add(M.build(dg.metalDyn, { cast: true }));
    g.position.set(x, y, z);
    room.group.add(g);
    this.base = V(x, y, z);
    this.gems = [];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / 12,
        r = size * 0.478,
        mt = new THREE.MeshBasicMaterial({ color: 0x0d3036 });
      mt.userData.noStylize = true;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), mt);
      gem.scale.set(0.8, 1.35, 0.5);
      gem.position.set(Math.sin(a) * r, size * 0.21, Math.cos(a) * r);
      gem.rotation.y = a;
      g.add(gem);
      this.gems.push({ mt, k: 0, t: 0, a });
    }
    this.lip = size * 0.62;
    this.size = size;
    this.n = 0;
    this.swing = 0;
    dg.onUpdate(dt => this.update(dt));
  }
  /** light the first n gems */
  setLit(n, instant) {
    this.n = n;
    this.gems.forEach((q, i) => {
      q.t = i < n ? 1 : 0;
      if (instant) {
        q.k = q.t;
        this.tint(q);
      }
    });
  }
  tint(q) {
    const k = q.k;
    q.mt.color.setRGB(0.05 + k * 0.5, 0.17 + k * 1.9, 0.2 + k * 2);
  }
  toll() {
    this.swing = 1;
    sfx('bell_great', this.base, { volume: 1 });
    fx('bellwave', this.base.clone().setY(this.base.y + 1), { color: 0x5fe3e0, scale: 6 });
    G.gfx.shake?.(0.35, 0.9);
  }
  update(dt) {
    for (let i = 0; i < this.gems.length; i++) {
      const q = this.gems[i];
      if (q.k !== q.t) {
        q.k =
          q.t > q.k
            ? Math.min(1, q.k + dt * 1.6 * (i === 0 || this.gems[i - 1].k > 0.4 || this.gems[i - 1].t === 0 ? 1 : 0))
            : Math.max(0, q.k - dt);
        this.tint(q);
      }
    }
    this.swing *= Math.exp(-dt * 0.45);
    const t = G.time.now;
    this.root.rotation.z = Math.sin(t * 0.5) * 0.006 + Math.sin(t * 1.9) * 0.045 * this.swing;
    this.root.rotation.x = Math.cos(t * 0.37) * 0.005;
  }
}
