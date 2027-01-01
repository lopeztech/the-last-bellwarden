// OWNER: field team. Things you collect or crack open: glints, echo feathers, shards, chests, breakables, wind-pods.
import * as THREE from 'three';
import { G, clamp, lerp, ease, tween, wait, smooth } from '../../core/ctx.js';
import { addGlints, save } from '../../data/state.js';
import { featherCount } from '../../data/quests.js';
import {
  Parts,
  C,
  stamp,
  chamferBox,
  lathe,
  ball,
  torus,
  cyl,
  gem,
  plate,
  shaft,
  halo,
  fieldTime,
  materials,
} from './parts.js';
import { V, sys, snd, fx, shake, opened, markOpen, solidBox, give, setDropper, dropGlints, seedOf } from './common.js';
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = V(),
  _p = V(),
  _e = new THREE.Euler();
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // pentatonic climb for pickup chains
const chain = { n: 0, t: -9 };
function chime(pos, big) {
  const now = G.time.now;
  chain.n = now - chain.t < 1.4 ? Math.min(chain.n + 1, SCALE.length - 1) : 0;
  chain.t = now;
  snd('glint', pos, { pitch: 2 ** (SCALE[chain.n] / 12), volume: big ? 1 : 0.8 });
}

// ---------------------------------------------------------------- glints: tiny brass bells shed by the Great Bell
let glintG, glintM;
function glintGeometry() {
  if (glintG) return glintG;
  const p = new Parts();
  p.add(
    lathe(
      [
        [0.001, 0.0],
        [0.17, -0.02],
        [0.235, -0.06],
        [0.2, 0.02],
        [0.165, 0.13],
        [0.15, 0.24],
        [0.1, 0.34],
        [0.001, 0.38],
      ],
      10,
    ),
    { mat: 'brass', color: 0xffeaa0, low: 0xf0a836 },
  )
    .add(torus(0.21, 0.032, 5, 12), {
      mat: 'brass',
      color: 0xfff2c0,
      low: 0xffc24a,
      pos: [0, -0.045, 0],
      rot: [Math.PI / 2, 0, 0],
    })
    .add(torus(0.06, 0.026, 5, 8), { mat: 'brass', color: 0xffe9a8, low: 0xd98a2a, pos: [0, 0.42, 0] })
    .add(ball(0.07, 8, 6), { mat: 'brass', color: 0xffffff, low: 0xbff6ff, pos: [0, -0.1, 0] });
  glintG = p.geometry('brass');
  glintM = materials().brass.clone();
  glintM.emissive.set(0xffb63a);
  glintM.emissiveIntensity = 0.3;
  return glintG;
}
/** What a glint looks like, for places that draw their own */
export const glintLook = () => ({ geometry: glintGeometry(), material: glintM });
class Glints {
  constructor(zone) {
    this.zone = zone;
    this.list = [];
    this.mesh = null;
    sys(zone);
    zone.onUpdate(dt => this.update(dt));
  }
  add(pos, o = {}) {
    const g = {
      kind: 'glint',
      pos: pos.clone(),
      home: pos.clone(),
      vel: null,
      t: 0,
      taken: false,
      value: o.value ?? 1,
      key: o.key,
      spin: (pos.x * 1.7 + pos.z * 2.3) % 6.28,
      mag: 0,
      life: o.life ?? Infinity,
      halo: sys(this.zone).halos.add(pos, o.value > 1 ? 0x8a5cff : 0x9a5c14, 0.62),
      radius: 0.4,
      delay: o.delay ?? 0,
    };
    if (o.vel) {
      g.vel = o.vel;
      g.floor = o.floor;
    }
    this.list.push(g);
    return g;
  }
  #grow() {
    const cap = this.list.length + 96;
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.dispose();
    }
    const m = (this.mesh = new THREE.InstancedMesh(glintGeometry(), glintM ?? (glintGeometry(), glintM), cap));
    this.cap = cap;
    m.castShadow = true;
    m.frustumCulled = false;
    m.userData.noCollide = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.zone.scene.add(m);
  }
  update(dt) {
    if (!this.mesh || this.list.length > this.cap) this.#grow();
    const P = G.player,
      pp = P?.position,
      H = sys(this.zone).halos;
    if (!pp) return;
    const px = pp.x,
      py = pp.y + 1,
      pz = pp.z,
      active = G.mode === 'field' || G.mode === 'cutscene';
    let k = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i];
      g.t += dt;
      if (g.delay > 0) {
        g.delay -= dt;
        continue;
      }
      const dx = px - g.pos.x,
        dy = py - g.pos.y,
        dz = pz - g.pos.z,
        d2 = dx * dx + dy * dy * 0.8 + dz * dz;
      let moved = false,
        sc = 1;
      if (g.vel) {
        g.vel.y -= 22 * dt;
        g.pos.addScaledVector(g.vel, dt);
        moved = true;
        if (g.pos.y < g.floor + 0.5 && g.vel.y < 0) {
          g.pos.y = g.floor + 0.5;
          g.vel.y *= -0.5;
          g.vel.x *= 0.6;
          g.vel.z *= 0.6;
          if (Math.abs(g.vel.y) < 1.2) {
            g.home.copy(g.pos);
            g.vel = null;
          }
        }
      }
      if (active && g.t > 0.35 && (d2 < 6.8 || g.mag)) {
        g.mag = Math.min(26, g.mag + dt * 46);
        const d = Math.sqrt(d2) || 1,
          s = Math.min(d, (g.mag + 3) * dt);
        g.pos.x += (dx / d) * s;
        g.pos.y += (dy / d) * s;
        g.pos.z += (dz / d) * s;
        g.vel = null;
        moved = true;
        sc = clamp(d * 0.8, 0.45, 1);
        if (d < 0.75 || d2 > 90) {
          if (d2 > 90) {
            g.mag = 0;
            g.pos.copy(g.home);
          } else {
            this.#take(g, i);
            continue;
          }
        }
      }
      if (g.life < 1e8) {
        g.life -= dt;
        if (g.life <= 0) {
          H.remove(g.halo);
          this.list.splice(i, 1);
          continue;
        }
        if (g.life < 3 && Math.sin(g.life * 22) < 0) sc = 0;
      }
      const near = d2 < 5500;
      if (!near) continue;
      const bob = g.vel || g.mag ? 0 : Math.sin(fieldTime.value * 2.4 + g.spin) * 0.09,
        tilt = Math.sin(fieldTime.value * 3.1 + g.spin * 2) * 0.16;
      _e.set(tilt, fieldTime.value * 3.2 + g.spin + g.mag * 0.3, tilt * 0.6);
      _m.compose(
        _p.set(g.pos.x, g.pos.y + bob, g.pos.z),
        _q.setFromEuler(_e),
        _s.setScalar(sc * (g.value > 1 ? 1.5 : 1.12) * Math.min(1, g.t * 5)),
      );
      this.mesh.setMatrixAt(k++, _m);
      if (moved) H.set(g.halo, g.pos);
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  #take(g, i) {
    g.taken = true;
    this.list.splice(i, 1);
    sys(this.zone).halos.remove(g.halo);
    if (g.key) markOpen(g.key);
    addGlints(g.value, g.pos);
    chime(g.pos, g.value > 1);
    fx('glint', g.pos, { color: 0xffd25e });
    g.onTake?.();
    G.player.collectPulse?.();
  }
}
const glints = zone => (zone.glints ??= new Glints(zone));
const gkey = (zone, p) => `g:${zone.id}:${Math.round(p.x * 2)},${Math.round(p.y * 2)},${Math.round(p.z * 2)}`;
/** One collectible bell. pos is where it floats (about .9 above the ground). Not in entities.list. */
export function glint(zone, o) {
  const key = o.persist === false ? null : gkey(zone, o.pos);
  if (opened(key)) return { kind: 'glint', pos: o.pos.clone(), taken: true };
  return glints(zone).add(o.pos, { ...o, key });
}
/** n glints along a polyline (or a smooth curve). arc lifts the middle by that many units: draw jump paths with it. */
export function glintTrail(zone, o) {
  const pts = o.points,
    n = o.n ?? 6,
    out = [],
    c = pts.length > 2 ? new THREE.CatmullRomCurve3(pts) : new THREE.LineCurve3(pts[0], pts[1] ?? pts[0]);
  for (let i = 0; i < n; i++) {
    const t = n < 2 ? 0.5 : i / (n - 1),
      p = c.getPointAt ? c.getPointAt(t) : c.getPoint(t);
    if (o.arc) p.y += Math.sin(t * Math.PI) * o.arc;
    out.push(glint(zone, { pos: p, value: o.value }));
  }
  return {
    kind: 'glintTrail',
    pos: pts[0].clone(),
    list: out,
    get left() {
      return out.filter(g => !g.taken).length;
    },
  };
}
setDropper((zone, pos, n) => {
  let left = n;
  const vals = [];
  while (left > 0) {
    const v = left >= 15 && vals.length < 8 ? 5 : 1;
    vals.push(v);
    left -= v;
  }
  vals.forEach((v, i) => {
    const a = i * 2.4 + pos.x,
      r = 1.6 + (i % 4) * 0.7;
    glints(zone).add(V(pos.x, pos.y + 0.8, pos.z), {
      value: v,
      vel: V(Math.cos(a) * r, 6.5 + (i % 3) * 1.3, Math.sin(a) * r),
      floor: pos.y,
      life: 16,
      delay: i * 0.035,
    });
  });
});

// ---------------------------------------------------------------- echo feather
const featherModel = own =>
  stamp(
    'feather',
    p => {
      const n = 9,
        L = [],
        R = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          w = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.92) ** 0.7 * 0.27 * (1 - t * 0.25) + 0.012,
          bend = Math.sin(t * 2.2) * 0.2,
          notch = i % 3 === 1 ? 0.06 : 0;
        L.push([bend - w + notch, t * 1.35]);
        R.push([bend + w * 0.72 - notch * 0.6, t * 1.35 + 0.05]);
      }
      const outline = [...L, ...R.reverse()];
      p.add(plate(outline, 0.07, 0.025), { mat: 'glow', color: 0xeaffff, low: 0x2fb8d8 });
      for (let i = 0; i < 6; i++) {
        const t = 0.08 + i / 7,
          b = Math.sin(t * 2.2) * 0.2;
        p.add(chamferBox(0.05, 0.24, 0.12, 0.02), {
          mat: 'brass',
          color: 0xfff0b8,
          low: 0xe9b44c,
          pos: [b, t * 1.35, 0],
          rot: [0, 0, -0.28 * Math.cos(t * 2.2)],
        });
      }
      p.add(cyl(0.02, 0.035, 0.42, 6), { mat: 'brass', color: 0xe9b44c, pos: [-0.04, -0.12, 0], rot: [0, 0, -0.2] });
      return p;
    },
    { own },
  );
export function feather(zone, { id, pos }) {
  if (opened(id)) return zone.entities.add({ id, kind: 'feather', pos: pos.clone(), taken: true, radius: 0 });
  const s = sys(zone),
    root = new THREE.Group(),
    m = featherModel();
  root.add(m);
  root.position.copy(pos);
  m.position.y = -0.6;
  const h = s.halos.add(pos, 0x2a8fa8, 2.4),
    beam = shaft(0x3fc9e0, { r0: 0.16, r1: 0.5, height: 5, amount: 0.35, rays: 3 });
  beam.position.y = -0.9;
  root.add(beam);
  let ring = 0;
  const e = {
    id,
    kind: 'feather',
    pos: pos.clone(),
    radius: 0.6,
    root,
    taken: false,
    update(dt) {
      const t = fieldTime.value;
      root.rotation.y += dt * 1.5;
      m.position.y = -0.6 + Math.sin(t * 1.9 + pos.x) * 0.14;
      m.rotation.z = Math.sin(t * 1.3) * 0.16;
      const d = G.player.position.distanceTo(e.pos);
      if (d < 14 && (ring -= dt) <= 0) {
        ring = 2.4;
        snd('feather_hum', e.pos, { volume: clamp(1 - d / 14) * 0.6 });
        fx('sparkle', e.pos, { color: 0x8ff2ff, count: 4 });
      }
      if (
        !e.taken &&
        G.mode === 'field' &&
        Math.hypot(G.player.position.x - pos.x, G.player.position.z - pos.z) < 1.15 &&
        Math.abs(G.player.position.y + 1 - pos.y) < 1.7
      )
        take();
    },
  };
  async function take() {
    e.taken = true;
    markOpen(id);
    G.state.stats.secrets++;
    const n = featherCount();
    snd('feather', e.pos);
    fx('feather', e.pos, { color: 0x9ff6ff });
    G.bus.emit('feather', { id, n });
    G.ui.toast('Echo Feather', { sub: `${n} of 12`, icon: 'feather', kind: 'secret' });
    save(true);
    s.halos.remove(h);
    G.player.celebrate?.(0.5);
    const y0 = root.position.y;
    await tween(
      0.7,
      k => {
        root.position.y = y0 + k * 1.9;
        root.rotation.y += 0.5;
        root.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.35 - smooth(0.7, 1, k) * 0.95);
        beam.amount = 0.35 + k * 0.9 * (1 - k);
      },
      ease.out,
    );
    zone.entities.remove(e);
  }
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- bell shard: the big story pickup
export function shard(zone, { id, pos, onGet }) {
  if (opened(id)) return zone.entities.add({ id, kind: 'shard', pos: pos.clone(), taken: true, radius: 0 });
  const s = sys(zone),
    root = new THREE.Group(),
    spin = new THREE.Group();
  root.position.copy(pos);
  root.add(spin);
  const p = new Parts(),
    N = 9,
    a0 = -0.62,
    a1 = 0.62; // a curved, broken piece of bell wall
  for (let i = 0; i < N; i++) {
    const a = lerp(a0, a1, i / (N - 1)),
      jag = [0.0, 0.32, 0.12, 0.4, 0.2, 0.5, 0.28, 0.1, -0.1][i],
      w = (1.24 / (N - 1)) * 1.55;
    p.add(chamferBox(w * 1.18, 1.55 + jag, 0.2, 0.05), {
      mat: 'brass',
      color: i % 2 ? 0xffdf8a : 0xf7c65c,
      low: 0xb06a1e,
      pos: [Math.sin(a) * 1.35, (1.55 + jag) / 2 - 0.75, Math.cos(a) * 1.35 - 1.15],
      rot: [-0.08, a, 0],
    });
    p.add(chamferBox(w * 1.22, 0.16, 0.3, 0.05), {
      mat: 'brass',
      color: 0xfff0b0,
      low: 0xe0912c,
      pos: [Math.sin(a) * 1.4, -0.72, Math.cos(a) * 1.4 - 1.15],
      rot: [0, a, 0],
    });
    if (i % 2 === 0)
      p.add(gem(0.075, 0.42, 4), {
        mat: 'glow',
        color: 0xc8fffb,
        low: 0x3fd9e0,
        pos: [Math.sin(a) * 1.47, -0.1 + jag * 0.3, Math.cos(a) * 1.47 - 1.15],
        rot: [0, a, 0],
      });
  }
  const body = p.build({ own: true });
  spin.add(body);
  const beam = shaft(0x59e6ea, { r0: 0.5, r1: 1.8, height: 11, amount: 0.8, rays: 6 });
  beam.position.y = -1.2;
  root.add(beam);
  const h1 = halo(0x3fd0dc, 4.6, 0.55);
  root.add(h1);
  const light = s.lights.add({ pos: pos.clone().add(V(0, 0.6, 0)), color: 0x7ff2ee, intensity: 40, range: 16 });
  let t = 0,
    em = null;
  const e = {
    id,
    kind: 'shard',
    pos: pos.clone(),
    radius: 1,
    root,
    update(dt) {
      t += dt;
      spin.rotation.y += dt * 0.9;
      spin.position.y = Math.sin(t * 1.4) * 0.16;
      body.rotation.z = Math.sin(t * 0.8) * 0.08;
      h1.material.opacity = 0.45 + Math.sin(t * 2.2) * 0.12;
      body.glow.material.color.setScalar(1.6 + Math.sin(t * 2.2) * 0.5);
      if (!e.taken && G.mode === 'field' && G.player.position.distanceTo(_p.set(pos.x, pos.y - 0.8, pos.z)) < 1.7)
        take();
    },
    dispose() {
      em?.stop();
      s.lights.remove(light);
    },
  };
  async function take() {
    e.taken = true;
    markOpen(id);
    snd('shard');
    fx('shard', pos, { color: 0x9ff6ff, scale: 1.4 });
    G.gfx.flash(0xc8fffb, 0.5, 0.7);
    shake(0.35, 0.5);
    G.player.celebrate?.(1.1);
    await tween(
      0.9,
      k => {
        root.position.y = pos.y + k * 1.6;
        spin.rotation.y += 0.22;
        root.scale.setScalar(1 - smooth(0.55, 1, k) * 0.98);
        beam.amount = 0.8 + Math.sin(k * Math.PI) * 1.8;
      },
      ease.inOut,
    );
    zone.entities.remove(e);
    await onGet?.();
  }
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- chests
/** The kit chest with a hinged lid. Front faces +Z at yaw 0. `hidden` chests appear with .reveal(). */
export function chest(zone, { id, pos, yaw = 0, big = false, contents = [], hidden = false }) {
  const s = sys(zone),
    k = big ? 1.35 : 1.02,
    root = new THREE.Group();
  root.position.copy(pos);
  root.rotation.y = yaw;
  const m = G.assets.prop(big ? 'd_chest_gold' : 'd_chest', { scale: k });
  root.add(m);
  let lid = null;
  m.traverse(o => {
    if (/_lid$/.test(o.name)) lid = o;
  });
  const hinge = new THREE.Group();
  if (lid) {
    const par = lid.parent;
    hinge.position.set(0, 0.62, -0.62);
    par.add(hinge);
    hinge.updateMatrix();
    const old = lid.position.clone();
    hinge.add(lid);
    lid.position.copy(old).sub(hinge.position);
  }
  const wasOpen = opened(id);
  let open = wasOpen,
    shown = !hidden || wasOpen,
    t = 0,
    bump = 0;
  const inner = shaft(big ? 0xffd37a : 0xffc766, { r0: 0.55 * k, r1: 1.5 * k, height: 4.2 * k, amount: 0, rays: 5 });
  inner.position.y = 0.45 * k;
  root.add(inner);
  const glow = halo(0xffcf70, 3.4 * k, 0);
  glow.position.y = 0.7 * k;
  root.add(glow);
  if (wasOpen) hinge.rotation.x = -1.9;
  const mkCol = () => solidBox(zone, V(pos.x, pos.y + 0.55 * k, pos.z), V(1.6 * k, 1.1 * k, 1.3 * k), yaw);
  if (shown) mkCol();
  else root.visible = false;
  const light = s.lights.add({
    pos: V(pos.x, pos.y + 1.6, pos.z),
    color: 0xffc873,
    intensity: 26,
    range: 9,
    on: false,
  });
  const h = s.halos.add(V(pos.x, pos.y + 0.8 * k, pos.z), !open && shown ? (big ? 0x6a4310 : 0x2c1c08) : 0, 2.6 * k);
  const e = {
    id,
    kind: 'chest',
    pos: pos.clone(),
    radius: 1.05 * k,
    root,
    yaw,
    prompt: 'Open',
    get opened() {
      return open;
    },
    canInteract: () => shown && !open,
    async interact() {
      if (open) return;
      open = true;
      markOpen(id);
      s.halos.set(h, null, 0, 0);
      const P = G.player,
        face = V(Math.sin(yaw), 0, Math.cos(yaw));
      await G.flow.cutscene(async () => {
        P.faceTo?.(pos);
        P.act?.('Interact', { speed: 1.25 });
        if (big)
          P.shot?.({
            pos: V(pos.x, pos.y + 2.3, pos.z)
              .addScaledVector(face, 4.4)
              .add(V(face.z * 1.7, 0, -face.x * 1.7)),
            look: V(pos.x, pos.y + 1.1, pos.z),
            fov: 42,
            dur: 0.9,
          });
        snd(big ? 'chest_open_big' : 'chest_open', pos);
        light.on = true;
        await wait(0.18);
        tween(0.16, q => {
          root.scale.set(1 + q * 0.06, 1 - q * 0.1, 1 + q * 0.06);
        }).then(() =>
          tween(
            0.35,
            q => {
              root.scale.set(1.06 - q * 0.06, 0.9 + q * 0.1, 1.06 - q * 0.06);
            },
            ease.elastic,
          ),
        );
        tween(
          big ? 1.1 : 0.55,
          q => {
            hinge.rotation.x = -1.9 * q;
          },
          big ? ease.inOut : ease.back,
        );
        tween(0.5, q => {
          inner.amount = q * 1.5;
          glow.material.opacity = q * 0.8;
        });
        await wait(big ? 0.75 : 0.32);
        fx('chest', V(pos.x, pos.y + 1, pos.z), { color: 0xffd98a, scale: k });
        if (big) shake(0.12, 0.3);
        await wait(0.2);
        P.celebrate?.(0);
        await give(contents, V(pos.x, pos.y, pos.z).addScaledVector(face, 1.1), zone);
        if (big) P.releaseShot?.(0.6);
      });
      tween(1.6, q => {
        inner.amount = 1.5 * (1 - q);
        glow.material.opacity = 0.8 * (1 - q);
      }).then(() => {
        light.on = false;
      });
      G.bus.emit('chest', id);
    },
    onHit({ kind }) {
      if (shown && !open) {
        bump = 1;
        snd('clank', pos);
      }
      return shown && !open ? undefined : false;
    },
    async reveal({ silent } = {}) {
      if (shown) return;
      shown = true;
      root.visible = true;
      mkCol();
      s.halos.set(h, null, big ? 0x6a4310 : 0x2c1c08, 2.6 * k);
      if (silent) return;
      snd('secret', pos);
      fx('poof', V(pos.x, pos.y + 0.6, pos.z), { scale: 1.5 * k, color: 0xffe2a8 });
      await tween(
        0.6,
        q => {
          root.scale.setScalar(Math.max(0.01, q));
          root.position.y = pos.y + (1 - q) * 1.6;
        },
        ease.back,
      );
      shake(0.12, 0.15);
      fx('land', pos, { scale: 1.3 });
    },
    update(dt) {
      t += dt;
      if (bump > 0) {
        bump = Math.max(0, bump - dt * 4);
        root.rotation.z = Math.sin(bump * 18) * 0.05 * bump;
      } else if (!open && shown && !G.busy) {
        const f = (t + pos.x) % 4.2;
        root.rotation.z = f < 0.35 ? Math.sin(f * 40) * 0.018 * (1 - f / 0.35) : 0;
      }
    },
    dispose() {
      s.lights.remove(light);
      s.halos.remove(h);
    },
  };
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- pots, crates, barrels
const potModel = v =>
  stamp('pot' + v, p => {
    const c = [0xd98a5a, 0x5fa8b8, 0xb9a5d9][v],
      d = [0x8f4a30, 0x2d6276, 0x5d4a8c][v];
    return p
      .add(
        lathe(
          [
            [0.001, 0],
            [0.3, 0],
            [0.36, 0.06],
            [0.5, 0.34],
            [0.52, 0.52],
            [0.42, 0.78],
            [0.27, 0.92],
            [0.26, 1.0],
            [0.37, 1.1],
            [0.36, 1.15],
            [0.24, 1.14],
            [0.2, 1.0],
            [0.001, 0.95],
          ],
          14,
        ),
        { color: c, low: d },
      )
      .add(torus(0.505, 0.045, 5, 14), { color: C.cream, low: 0xcdbb95, pos: [0, 0.46, 0], rot: [Math.PI / 2, 0, 0] })
      .add(torus(0.41, 0.035, 5, 14), { color: C.brass, pos: [0, 0.78, 0], rot: [Math.PI / 2, 0, 0] });
  });
const BREAK = {
  pot: { r: 0.52, h: 1.1, colors: [0xd98a5a, 0xb0623f, 0xf0c79a], snd: 'break_pot', fx: 'break_pot' },
  crate: { r: 0.55, h: 1.05, colors: [0xa5643a, 0x7c4527, 0x9aa3ad], snd: 'break_wood', fx: 'break_wood' },
  barrel: { r: 0.5, h: 1.05, colors: [0xa5643a, 0x7c4527, 0x9aa3ad], snd: 'break_wood', fx: 'break_wood' },
};
export function breakable(zone, { pos, kind = 'pot', drop, id }) {
  const s = sys(zone),
    B = BREAK[kind] ?? BREAK.pot,
    sd = seedOf(pos.x + ',' + pos.z),
    root = new THREE.Group();
  root.position.copy(pos);
  root.rotation.y = (sd % 628) / 100;
  const m =
    kind === 'pot'
      ? potModel(sd % 3)
      : G.assets.prop(kind === 'crate' ? 'd_box_small' : 'd_barrel_small', { scale: 1.05 });
  root.add(m);
  const box = new THREE.Object3D();
  box.position.set(pos.x, pos.y + B.h / 2, pos.z);
  if (kind === 'crate') box.rotation.y = root.rotation.y;
  const col = zone.physics.addDynamic(box, {
    geometry: kind === 'crate' ? new THREE.BoxGeometry(1.05, B.h, 1.05) : new THREE.CylinderGeometry(B.r, B.r, B.h, 8),
    noCam: true,
    soft: true,
  });
  let wob = 0,
    chk = 0;
  const e = {
    id,
    kind: 'breakable',
    pos: pos.clone(),
    radius: B.r,
    height: B.h,
    root,
    broken: false,
    onHit({ dir, kind: how } = {}) {
      if (e.broken) return false;
      e.broken = true;
      col.remove();
      const at = V(pos.x, pos.y + 0.5, pos.z);
      s.debris.spawn(pos, {
        count: how === 'pound' ? 14 : 10,
        colors: B.colors,
        size: 0.34,
        power: how === 'pound' ? 6.5 : 5,
        dir,
      });
      snd(B.snd, pos, { pitch: 0.92 + (sd % 9) * 0.02 });
      fx(B.fx, at, { color: B.colors[0], dir });
      fx('dust', at, { count: 5 });
      const d = drop ?? (sd % 3 ? { glints: 1 + (sd % 3) } : null);
      if (d) {
        if (d.glints) dropGlints(zone, pos, d.glints);
        else give([d], pos, zone);
      }
      zone.entities.remove(e);
      G.bus.emit('break', { kind, pos });
    },
    onPound() {
      return e.onHit({ kind: 'pound' });
    },
    update(dt) {
      if ((chk -= dt) <= 0) {
        chk = 0.3;
        const d = pos.distanceToSquared(G.player.position);
        col.enabled = d < 90 || (!!s.blocks.length && d < 400);
        root.visible = d < 4900;
      }
      const P = G.player;
      if (P.body.wall && wob <= 0 && Math.hypot(P.position.x - pos.x, P.position.z - pos.z) < B.r + 0.6) wob = 1;
      if (wob > 0) {
        wob -= dt * 3;
        root.rotation.z = Math.sin(wob * 16) * 0.06 * Math.max(0, wob);
      }
    },
    dispose() {
      col.remove();
    },
  };
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- wind-pod: a hanging seed-lantern you bonk from below or pound from above
const podModel = () =>
  stamp(
    'pod',
    p => {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        p.add(ball(0.5, 8, 8), {
          color: i % 2 ? 0x8fd0a0 : 0xb8e6a4,
          low: 0x2f7f86,
          pos: [Math.cos(a) * 0.27, 0, Math.sin(a) * 0.27],
          scale: [0.62, 1.02, 0.62],
        });
      }
      p.add(torus(0.44, 0.07, 6, 14), {
        mat: 'brass',
        color: C.brass,
        low: C.brassDark,
        pos: [0, 0.4, 0],
        rot: [Math.PI / 2, 0, 0],
      })
        .add(
          lathe(
            [
              [0.001, 0.4],
              [0.46, 0.42],
              [0.2, 0.56],
              [0.12, 0.7],
              [0.001, 0.72],
            ],
            10,
          ),
          { mat: 'brass', color: 0xffe0a0, low: C.brassDark },
        )
        .add(torus(0.09, 0.035, 5, 10), { mat: 'brass', color: C.brass, pos: [0, 0.8, 0] });
      p.add(gem(0.2, 0.5, 6), { mat: 'glow', color: 0xeaffd8, low: 0x66e6c0, pos: [0, -0.55, 0] });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        p.add(
          plate(
            [
              [0, 0],
              [0.16, 0.3],
              [0, 0.75],
              [-0.16, 0.3],
            ],
            0.06,
            0.02,
          ),
          {
            color: 0x9ad86a,
            low: 0x3c8a4a,
            pos: [Math.cos(a) * 0.3, 0.5, Math.sin(a) * 0.3],
            rot: [0.8, Math.PI / 2 - a, 0, 'YXZ'],
          },
        );
      }
      return p;
    },
    { own: true },
  );
/** pos = centre of the pod. Hang it so its underside (pos.y - .7) is 3 to 4.4 above the floor below: a single jump bonks at up to 4.6. */
export function blockHit(zone, { id, pos, contents = [{ glints: 5 }] }) {
  const s = sys(zone),
    root = new THREE.Group();
  root.position.copy(pos);
  const m = podModel();
  root.add(m);
  let spent = opened(id),
    kick = 0,
    vel = 0,
    t = pos.x;
  const h = s.halos.add(pos, spent ? 0 : 0x1f6a58, 2.2);
  if (spent) dim();
  function dim() {
    m.traverse(o => {
      if (o.isMesh && o !== m.glow) {
        o.material = o.material.clone();
        o.material.color.setScalar(0.5);
      }
    });
    if (m.glow) m.glow.visible = false;
    m.scale.set(0.86, 0.74, 0.86);
  }
  async function pop(dirY) {
    if (spent) {
      vel += dirY * 6;
      snd('pod_empty', pos);
      return;
    }
    spent = true;
    markOpen(id);
    vel += dirY * 14;
    snd('pod', pos);
    fx('pod', pos, { color: 0xb8ffd0 });
    s.halos.set(h, null, 0, 0);
    shake(0.08, 0.1);
    await wait(0.05);
    const g = zone.physics.groundY(pos.x, pos.z, pos.y);
    dropGlintsAt(contents, g);
    dim();
  }
  function dropGlintsAt(list, g) {
    for (const c of list)
      if (c.glints) {
        const n = c.glints === true ? (c.n ?? 1) : c.glints;
        for (let i = 0; i < n; i++)
          glints(zone).add(V(pos.x, pos.y + 0.7, pos.z), {
            vel: V(Math.cos(i * 2.4) * 2.2, 7 + (i % 3), Math.sin(i * 2.4) * 2.2),
            floor: g ?? pos.y - 3,
            life: 16,
            delay: i * 0.06,
          });
      }
    const rest = list.filter(c => !c.glints);
    if (rest.length) give(rest, pos, zone);
  }
  const e = {
    id,
    kind: 'blockHit',
    pos: pos.clone(),
    radius: 0.7,
    height: 0.1,
    root,
    get spent() {
      return spent;
    },
    onHit({ kind }) {
      pop(kind === 'pound' ? -1 : 1);
      return undefined;
    },
    update(dt) {
      t += dt;
      vel += (-kick * 260 - vel * 9) * dt;
      kick += vel * dt;
      root.position.y = pos.y + kick * 0.6 + Math.sin(t * 1.6) * 0.06;
      m.rotation.z = Math.sin(t * 1.1) * 0.06;
      m.rotation.y += dt * 0.25;
      const q = clamp(kick, -0.5, 0.5);
      if (!spent) m.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5);
      const P = G.player,
        b = P.body,
        dx = b.position.x - pos.x,
        dz = b.position.z - pos.z;
      if (dx * dx + dz * dz < 0.95 && b.velocity.y > 0.5) {
        const head = b.position.y + b.height;
        if (head > pos.y - 0.85 && head < pos.y + 0.1) {
          pop(1);
          b.velocity.y = -2.5;
          P.squash?.(0.8);
        }
      }
    },
    dispose() {
      s.halos.remove(h);
    },
  };
  return zone.entities.add(e);
}
