// OWNER: field team. Puzzle parts: plates, push blocks, braziers, crystal switches, doors, triggers.
// Restored state: a sticky plate, torch or crystal that was saved "on" fires its callback once on the first frame with a second argument {restored:true}.
import * as THREE from 'three';
import { G, damp, lerp, ease, tween, wait } from '../../core/ctx.js';
import { addItem } from '../../data/state.js';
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
  plate as slabShape,
  bellProfile,
  flame,
  fieldTime,
} from './parts.js';
import { V, sys, snd, fx, shake, opened, markOpen, solidCyl, inParty } from './common.js';
const PI = Math.PI;

// ---------------------------------------------------------------- pressure plate (2x2, flush to walk on)
const plateFrame = () =>
  stamp('plateF', p => {
    for (const [x, z, w, d] of [
      [0, 1.02, 2.3, 0.26],
      [0, -1.02, 2.3, 0.26],
      [1.02, 0, 0.26, 1.8],
      [-1.02, 0, 0.26, 1.8],
    ])
      p.add(chamferBox(w, 0.16, d, 0.05), { color: 0x7d8796, low: 0x4c5568, pos: [x, 0.06, z] });
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        p.add(cyl(0.12, 0.14, 0.22, 8), { mat: 'brass', color: C.brass, pos: [x * 1.02, 0.09, z * 1.02] });
    return p;
  });
const plateTop = block =>
  stamp(
    'plateT' + block,
    p => {
      p.add(chamferBox(1.72, 0.22, 1.72, 0.07), {
        color: block ? 0xc6a27a : 0xd9d2c2,
        low: 0x8f8776,
        pos: [0, 0.1, 0],
      });
      if (block) {
        for (const [x, z, w, d] of [
          [0, 0.46, 1.1, 0.12],
          [0, -0.46, 1.1, 0.12],
          [0.49, 0, 0.12, 0.8],
          [-0.49, 0, 0.12, 0.8],
        ])
          p.add(chamferBox(w, 0.05, d, 0.015), { mat: 'glow', color: 0xffffff, low: 0xffffff, pos: [x, 0.215, z] });
      } else
        p.add(torus(0.5, 0.055, 4, 28), {
          mat: 'glow',
          color: 0xffffff,
          low: 0xffffff,
          pos: [0, 0.2, 0],
          rot: [PI / 2, 0, 0],
        }).add(cyl(0.16, 0.16, 0.05, 16), { mat: 'glow', color: 0xffffff, low: 0xffffff, pos: [0, 0.21, 0] });
      return p;
    },
    { own: true },
  );
export function plate(zone, { id, pos, yaw = 0, needs = 'any', sticky = false, onChange, size = 1 }) {
  const s = sys(zone),
    root = new THREE.Group(),
    top = plateTop(needs === 'block');
  root.position.copy(pos);
  root.rotation.y = yaw;
  root.scale.setScalar(size);
  root.add(plateFrame(), top);
  let down = false,
    y = 0,
    first = true,
    latched = sticky && opened(id);
  const off = new THREE.Color(needs === 'block' ? 0xd98a3c : 0x3f7f8f),
    on = new THREE.Color(0x7ffcf0).multiplyScalar(2);
  top.glow.material.color.copy(off);
  const over = p =>
    Math.abs(p.x - pos.x) < 1.05 * size &&
    Math.abs(p.z - pos.z) < 1.05 * size &&
    p.y > pos.y - 0.5 &&
    p.y < pos.y + 0.7;
  const e = {
    id,
    kind: 'plate',
    pos: pos.clone(),
    radius: 1,
    root,
    get down() {
      return down;
    },
    reset() {
      latched = false;
      markOpen(id, false);
    },
    update(dt) {
      const now =
        latched ||
        (needs !== 'block' && G.player.body.grounded && over(G.player.position)) ||
        s.blocks.some(b => !b.moving && over(b.pos));
      if (now !== down) {
        down = now;
        const restored = first && latched;
        if (!restored) {
          snd(down ? 'plate_down' : 'plate_up', pos);
          if (down) {
            fx('dust', pos, { count: 6 });
            fx('ring', V(pos.x, pos.y + 0.25, pos.z), { color: 0x7ffcf0, scale: 1.2 });
            shake(0.06, 0.1);
          }
        }
        if (down && sticky && !latched) {
          latched = true;
          markOpen(id);
        }
        onChange?.(down, { restored });
      }
      first = false;
      y = damp(y, down ? -0.13 : 0, 22, dt);
      top.position.y = y;
      top.glow.material.color.lerp(down ? on : off, 1 - Math.exp(-10 * dt));
    },
  };
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- push block: a carved bell-stone that slides one cell at a time
const blockModel = size =>
  stamp('block' + size, p => {
    const h = size / 2;
    p.add(chamferBox(size * 0.97, size, size * 0.97, 0.12), { color: 0xcdb490, low: 0x7d6452, pos: [0, h, 0] });
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2,
        x = Math.sin(a),
        z = Math.cos(a),
        at = d => [x * d, h, z * d];
      p.add(
        slabShape(
          [
            [-0.58 * h, -0.58 * h],
            [0.58 * h, -0.58 * h],
            [0.58 * h, 0.58 * h],
            [-0.58 * h, 0.58 * h],
          ],
          0.1,
          0.03,
        ),
        { color: 0xe6d3ae, low: 0xa88a68, pos: at(h * 0.985), rot: [0, a, 0] },
      );
      const bell = bellProfile(0.3 * h, 0.56 * h),
        out = [
          ...bell.map(q => [q[0], q[1] - 0.24 * h]),
          ...bell
            .slice()
            .reverse()
            .map(q => [-q[0], q[1] - 0.24 * h]),
        ];
      p.add(slabShape(out, 0.1, 0.02), {
        mat: 'brass',
        color: 0xffd777,
        low: 0xa8682a,
        pos: at(h * 1.02),
        rot: [0, a, 0],
      }).add(ball(0.075 * h, 8, 6), { mat: 'brass', color: 0xffe9a8, pos: [x * h * 1.03, h - 0.3 * h, z * h * 1.03] });
      for (const q of [-1, 1])
        for (const r of [-1, 1])
          p.add(ball(0.07 * h, 8, 6), {
            mat: 'brass',
            color: 0xf3c25c,
            pos: [x * h * 0.99 + z * q * h * 0.8, h + r * h * 0.8, z * h * 0.99 - x * q * h * 0.8],
          });
    }
    p.add(torus(h * 0.5, 0.05, 5, 24), { mat: 'brass', color: C.brass, pos: [0, size, 0], rot: [PI / 2, 0, 0] });
    return p;
  });
/** pos = centre of its base. Walk into a face to push it `cell` units. Blocked by walls, other blocks, ledges (falls when the floor below is close) and canMove. */
export function pushBlock(zone, { id, pos, size = 2, cell = 2, canMove }) {
  const s = sys(zone),
    root = new THREE.Group();
  root.position.copy(pos);
  root.add(blockModel(size));
  zone.root.add(root);
  const col = zone.physics.addDynamic(root, {
    geometry: new THREE.BoxGeometry(size * 0.97, size, size * 0.97).translate(0, size / 2, 0),
    tag: 'block',
  });
  let push = 0,
    dirKey = '',
    from = V(),
    to = V(),
    t = 1,
    vy = 0,
    deny = 0,
    dust = 0;
  const _d = V(),
    _o = V();
  const e = {
    id,
    kind: 'pushBlock',
    pos: pos.clone(),
    radius: size * 0.7,
    height: size,
    root,
    collider: col,
    moving: false,
    reset({ silent } = {}) {
      if (!silent && e.pos.distanceTo(pos) > 0.1) {
        fx('poof', e.pos, { scale: 1.4 });
        fx('poof', pos, { scale: 1.4 });
        snd('block_reset', pos);
      }
      root.position.copy(pos);
      e.pos.copy(pos);
      e.moving = false;
      vy = 0;
      t = 1;
    },
    blocked(d) {
      _o.copy(e.pos).addScaledVector(d, cell);
      if (
        s.blocks.some(
          b =>
            b !== e &&
            Math.abs(b.pos.x - _o.x) < size * 0.9 &&
            Math.abs(b.pos.z - _o.z) < size * 0.9 &&
            Math.abs(b.pos.y - _o.y) < size * 0.9,
        )
      )
        return true;
      col.enabled = false;
      let hit = false;
      for (const [q, h] of [
        [0, 0.5],
        [-0.38, 0.5],
        [0.38, 0.5],
        [0, 0.15],
        [0, 0.85],
      ]) {
        const o = V(e.pos.x + d.z * q * size, e.pos.y + h * size, e.pos.z - d.x * q * size);
        if (zone.physics.raycast(o, d, size / 2 + cell - 0.12)) {
          hit = true;
          break;
        }
      }
      const g = hit ? null : zone.physics.raycast(V(_o.x, _o.y + 0.4, _o.z), V(0, -1, 0), 14);
      col.enabled = true;
      if (hit || !g) return true;
      return canMove ? !canMove(e.pos.clone(), _o.clone()) : false;
    },
    tryPush(d) {
      if (e.moving || vy) return false;
      if (e.blocked(d)) {
        if (deny <= 0) {
          snd('block_stuck', e.pos);
          deny = 0.7;
        }
        return false;
      }
      from.copy(e.pos);
      to.copy(e.pos).addScaledVector(d, cell);
      t = 0;
      e.moving = true;
      snd('block_push', e.pos);
      return true;
    },
    move(dt) {
      deny -= dt;
      if (e.moving) {
        t = Math.min(1, t + dt / (0.24 * cell));
        const k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        root.position.lerpVectors(from, to, k);
        root.position.y = e.pos.y;
        e.pos.x = root.position.x;
        e.pos.z = root.position.z;
        if ((dust -= dt) <= 0) {
          dust = 0.09;
          fx('dust', V(e.pos.x, e.pos.y + 0.05, e.pos.z).addScaledVector(_d, -size * 0.5), { count: 2, scale: 0.7 });
        }
        if (t >= 1) {
          e.moving = false;
          e.pos.copy(to);
          root.position.copy(to);
          G.bus.emit('block', e);
        }
      }
      if (!e.moving) {
        col.enabled = false;
        const g = zone.physics.raycast(_o.copy(e.pos).setY(e.pos.y + 0.3), DOWN, 40);
        col.enabled = true;
        const gy = g ? g.point.y : -1e3;
        if (e.pos.y > gy + 0.04) {
          vy -= 30 * dt;
          e.pos.y = Math.max(gy, e.pos.y + vy * dt);
          if (e.pos.y <= gy + 0.001) {
            snd('block_land', e.pos);
            fx('land', e.pos, { scale: 1.6 });
            shake(0.2, 0.2);
            vy = 0;
          }
          if (e.pos.y < zone.killY) e.reset();
        } else {
          vy = 0;
          if (g && !g.collider) e.pos.y = gy;
        }
        root.position.y = e.pos.y;
      }
    },
    update(dt) {
      if (G.mode !== 'field' || e.moving) return;
      const P = G.player,
        p = P.position,
        w = P.wish;
      if (!w || w.lengthSq() < 0.2 || !P.body.grounded || p.y > e.pos.y + size - 0.5 || p.y < e.pos.y - 0.5) {
        push = 0;
        return;
      }
      const dx = e.pos.x - p.x,
        dz = e.pos.z - p.z,
        h = size / 2,
        ax = Math.abs(dx),
        az = Math.abs(dz),
        reach = h + 0.45 + 0.16;
      _d.set(0, 0, 0);
      if (ax > az && ax < reach && az < h * 0.86) _d.x = Math.sign(dx);
      else if (az >= ax && az < reach && ax < h * 0.86) _d.z = Math.sign(dz);
      else {
        push = 0;
        return;
      }
      const l = w.length();
      if ((w.x * _d.x + w.z * _d.z) / l < 0.72) {
        push = 0;
        return;
      }
      const key = _d.x + ',' + _d.z;
      if (key !== dirKey) {
        dirKey = key;
        push = 0;
      }
      P.pushing = 0.12;
      push += dt;
      if (push > 0.16) e.tryPush(_d.clone());
    },
    dispose() {
      col.remove();
      let i = s.platforms.indexOf(e);
      if (i >= 0) s.platforms.splice(i, 1);
      i = s.blocks.indexOf(e);
      if (i >= 0) s.blocks.splice(i, 1);
    },
  };
  s.platforms.push(e);
  s.blocks.push(e);
  return zone.entities.add(e);
}
const DOWN = V(0, -1, 0);

// ---------------------------------------------------------------- brazier / torch
const brazier = () =>
  stamp('brazier', p => {
    p.add(
      lathe(
        [
          [0.001, 1.02],
          [0.3, 1.04],
          [0.52, 1.22],
          [0.6, 1.42],
          [0.52, 1.44],
          [0.42, 1.3],
          [0.001, 1.26],
        ],
        12,
      ),
      { mat: 'brass', color: 0xf0bd58, low: 0x7a4a20 },
    )
      .add(torus(0.56, 0.06, 6, 14), { mat: 'brass', color: 0xffe0a0, pos: [0, 1.42, 0], rot: [PI / 2, 0, 0] })
      .add(cyl(0.09, 0.12, 1.0, 8), { color: 0x4b5468, low: 0x2c3346, pos: [0, 0.55, 0] })
      .add(ball(0.16, 8, 6), { mat: 'brass', color: C.brass, pos: [0, 0.62, 0] });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2;
      p.add(chamferBox(0.13, 0.14, 0.62, 0.04), {
        color: 0x4b5468,
        low: 0x2c3346,
        pos: [Math.sin(a) * 0.28, 0.08, Math.cos(a) * 0.28],
        rot: [0, a, 0],
      });
    }
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      p.add(chamferBox(0.24, 0.16, 0.2, 0.05), {
        color: 0x4a3a3a,
        low: 0x241c22,
        pos: [Math.sin(a) * 0.22, 1.36 + (i % 2) * 0.06, Math.cos(a) * 0.22],
        rot: [a, a * 2, 0],
        flat: true,
      });
    }
    return p;
  });
/** pos = floor (mount:'floor', default) or the bracket point on a wall with yaw facing out (mount:'wall'). color:'warm'|'cyan' */
export function torch(zone, { id, pos, yaw = 0, lit = false, onLight, mount = 'floor', color = 'warm', light = true }) {
  const s = sys(zone),
    root = new THREE.Group();
  root.position.copy(pos);
  root.rotation.y = yaw;
  const wall = mount === 'wall';
  root.add(wall ? G.assets.prop('d_torch_mounted', { scale: 1.15 }) : brazier());
  const cy = color === 'cyan',
    cols = cy ? [0x1f8fe0, 0x52e6ea, 0xe9ffff] : undefined,
    col = cy ? 0x66e0f0 : 0xffa24a,
    fy = wall ? 0.52 : 1.36,
    fl = flame(wall ? 0.85 : 1.25, cols),
    fp = V(0, fy, wall ? 0.12 : 0);
  fl.position.copy(fp);
  root.add(fl);
  const at = fp
    .clone()
    .applyAxisAngle(V(0, 1, 0), yaw)
    .add(pos)
    .add(V(0, 0.5, 0));
  const h = s.halos.add(at, 0, wall ? 2.4 : 3.4),
    L = light
      ? s.lights.add({
          pos: at.clone().add(V(0, 0.4, 0)),
          color: col,
          intensity: 34,
          range: 15,
          on: false,
          flicker: 0.16,
        })
      : null;
  let on = false,
    first = true,
    k = 0,
    em = null;
  const start = lit || opened(id);
  if (!wall) solidCyl(zone, pos, 0.42, 1.3);
  function set(v, how) {
    if (on === v) return;
    on = v;
    if (L) L.on = v;
    s.halos.set(h, null, v ? (cy ? 0x145a68 : 0x8a4412) : 0);
    if (v) {
      if (how !== 'start') {
        snd('torch_light', pos);
        fx('ignite', at, { color: col });
      }
    } else {
      em?.stop();
      em = null;
    }
  }
  const e = {
    id,
    kind: 'torch',
    pos: pos.clone(),
    radius: 0.8,
    root,
    prompt: 'Light',
    get lit() {
      return on;
    },
    canInteract: () => !on && inParty('odile'),
    async interact() {
      const P = G.player;
      await G.flow.cutscene(async () => {
        P.faceTo?.(pos);
        await P.partyCast?.('odile', at, { color: col, name: 'ember' });
      });
      e.light();
    },
    light() {
      if (on) return;
      set(true);
      if (id) markOpen(id);
      onLight?.(true, {});
    },
    douse() {
      set(false);
      if (id) markOpen(id, false);
    },
    onHit({ kind }) {
      return kind === 'fire' ? (e.light(), undefined) : false;
    },
    update(dt) {
      if (first) {
        first = false;
        if (start) {
          set(true, 'start');
          k = 1;
          if (!lit) onLight?.(true, { restored: true });
        }
      }
      k = damp(k, on ? 1 : 0, 8, dt);
      fl.visible = k > 0.02;
      fl.scale.setScalar((wall ? 0.85 : 1.25) * k);
    },
    dispose() {
      em?.stop();
      if (L) s.lights.remove(L);
      s.halos.remove(h);
    },
  };
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- crystal switch: strike it
const cradle = () =>
  stamp('cradle', p => {
    p.add(
      lathe(
        [
          [0.001, 0],
          [0.62, 0],
          [0.66, 0.07],
          [0.52, 0.2],
          [0.3, 0.3],
          [0.24, 0.5],
          [0.34, 0.62],
          [0.001, 0.64],
        ],
        8,
      ),
      { color: 0x7d8796, low: 0x414a5e, flat: true },
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2;
      p.add(
        slabShape(
          [
            [0, 0],
            [0.34, 0.28],
            [0.42, 0.74],
            [0.2, 1.06],
            [0.27, 0.7],
            [0.18, 0.38],
            [-0.02, 0.2],
          ],
          0.12,
          0.03,
        ),
        {
          mat: 'brass',
          color: 0xffd777,
          low: 0x9a6424,
          pos: [Math.cos(a) * 0.2, 0.5, -Math.sin(a) * 0.2],
          rot: [0, a, 0],
        },
      );
    }
    return p;
  });
export function crystalSwitch(zone, { id, pos, on = false, onHit, persist = true }) {
  const s = sys(zone),
    root = new THREE.Group(),
    cry = stamp(
      'crystalS',
      p =>
        p
          .add(gem(0.34, 1.35, 6), { mat: 'glow', color: 0xffffff, low: 0x9fc4ff })
          .add(gem(0.16, 0.6, 5), {
            mat: 'glow',
            color: 0xffffff,
            low: 0x9fc4ff,
            pos: [0.3, -0.2, 0.1],
            rot: [0, 0, -0.4],
          })
          .add(gem(0.14, 0.5, 5), {
            mat: 'glow',
            color: 0xffffff,
            low: 0x9fc4ff,
            pos: [-0.26, -0.24, -0.12],
            rot: [0.2, 0, 0.45],
          }),
      { own: true },
    );
  root.position.copy(pos);
  root.add(cradle(), cry);
  cry.position.y = 1.42;
  const saved = persist && G.state.opened[id];
  let state = saved ? saved === 'on' : on,
    first = true,
    spin = 0,
    k = 0,
    cool = 0;
  const A = new THREE.Color(0x4a3a9a),
    B = new THREE.Color(0x6ffcf2).multiplyScalar(1.7),
    h = s.halos.add(V(pos.x, pos.y + 1.4, pos.z), state ? 0x1f8f98 : 0x22184a, 3);
  cry.glow.material.color.copy(state ? B : A);
  solidCyl(zone, pos, 0.5, 1.9);
  const L = s.lights.add({ pos: V(pos.x, pos.y + 1.7, pos.z), color: 0x6ff0ee, intensity: 18, range: 9, on: state });
  const e = {
    id,
    kind: 'crystalSwitch',
    pos: pos.clone(),
    radius: 0.75,
    height: 2.1,
    root,
    lockable: true,
    lockY: 1.4,
    get on() {
      return state;
    },
    set(v, silent) {
      if (state === v) return;
      state = v;
      if (persist) markOpen(id, v ? 'on' : 'off');
      L.on = v;
      s.halos.set(h, null, v ? 0x1f8f98 : 0x22184a);
      if (!silent) onHit?.(state, {});
    },
    onHit() {
      if (cool > 0) return false;
      cool = 0.4;
      spin = 26;
      k = 1;
      snd(state ? 'crystal_off' : 'crystal_on', pos);
      fx('crystal', V(pos.x, pos.y + 1.4, pos.z), { color: state ? 0x8a6cff : 0x7ffcf0 });
      e.set(!state);
    },
    update(dt) {
      cool -= dt;
      if (first) {
        first = false;
        if (saved && state !== on) onHit?.(state, { restored: true });
      }
      spin = damp(spin, state ? 1.6 : 0.4, 2.4, dt);
      k = damp(k, 0, 6, dt);
      cry.rotation.y += spin * dt;
      cry.position.y = 1.42 + Math.sin(fieldTime.value * 1.8 + pos.x) * 0.07;
      cry.scale.set(1 + k * 0.35, 1 - k * 0.25, 1 + k * 0.35);
      cry.glow.material.color.lerp(state ? B : A, 1 - Math.exp(-9 * dt));
    },
    dispose() {
      s.lights.remove(L);
      s.halos.remove(h);
    },
  };
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- doors. All sit on a 4 wide, 4 high, 1 deep wall tile centred on pos, facing +Z.
function bossDoor() {
  // two slabs that part, brass bell crest split down the middle
  const frame = new Parts(),
    leaf = side => {
      const p = new Parts();
      p.add(chamferBox(1.36, 3.3, 0.42, 0.07), { color: 0x4f5a74, low: 0x2a3148, pos: [side * 0.69, 1.65, 0] });
      for (const y of [0.38, 2.92])
        p.add(chamferBox(1.32, 0.26, 0.54, 0.05), {
          mat: 'brass',
          color: 0xf0bd58,
          low: 0x8a5424,
          pos: [side * 0.69, y, 0],
        });
      for (const y of [0.38, 2.92])
        for (const x of [0.24, 0.69, 1.14])
          p.add(ball(0.08, 8, 6), { mat: 'brass', color: 0xffe9a8, pos: [side * x, y, 0.28] });
      const b = bellProfile(0.62, 1.35),
        out = [[0, 0], ...b, [0, 1.35]];
      for (const z of [0.2, -0.2])
        p.add(slabShape(side > 0 ? out : out.map(q => [-q[0], q[1]]).reverse(), 0.16, 0.03), {
          mat: 'brass',
          color: 0xffd777,
          low: 0xa8682a,
          pos: [0, 1.02, z],
        });
      for (const [x, y, h] of [
        [0.9, 1.7, 0.9],
        [1.12, 1.45, 0.5],
        [1.12, 2.1, 0.5],
      ])
        p.add(gem(0.055, h, 4), { mat: 'glow', color: 0xffffff, low: 0xffffff, pos: [side * x, y, 0.22] });
      return p;
    };
  for (const x of [-1, 1])
    frame
      .add(chamferBox(0.64, 4, 1.1, 0.1), { color: 0x6a758c, low: 0x363f56, pos: [x * 1.68, 2, 0] })
      .add(chamferBox(0.78, 0.42, 1.24, 0.08), { color: 0x8a94a8, low: 0x4e586e, pos: [x * 1.68, 0.21, 0] })
      .add(chamferBox(0.78, 0.34, 1.24, 0.08), { color: 0x8a94a8, low: 0x4e586e, pos: [x * 1.68, 3.3, 0] });
  frame.add(chamferBox(4, 0.72, 1.14, 0.1), { color: 0x7a859c, low: 0x444d64, pos: [0, 3.66, 0] });
  for (const z of [0.62, -0.62]) {
    frame
      .add(
        slabShape(
          [
            [-0.5, 0],
            [0.5, 0],
            [0.62, 0.34],
            [0, 0.78],
            [-0.62, 0.34],
          ],
          0.2,
          0.04,
        ),
        { mat: 'brass', color: 0xffd777, low: 0x9a6424, pos: [0, 3.35, z] },
      )
      .add(gem(0.13, 0.46, 6), { mat: 'glow', color: 0xffffff, low: 0xffffff, pos: [0, 3.7, z + Math.sign(z) * 0.1] });
  }
  return { frame: frame.build({ own: true }), l: leaf(-1).build({ own: true }), r: leaf(1).build({ own: true }) };
}
function portcullis() {
  const f = new Parts(),
    g = new Parts();
  for (const x of [-1, 1])
    f.add(chamferBox(0.6, 4, 1.05, 0.1), { color: 0x7d8796, low: 0x444d60, pos: [x * 1.7, 2, 0] });
  f.add(chamferBox(4, 0.7, 1.1, 0.1), { color: 0x8a94a4, low: 0x555f72, pos: [0, 3.65, 0] }).add(
    torus(0.24, 0.06, 6, 16),
    { mat: 'brass', color: C.brass, pos: [0, 3.65, 0.56] },
  );
  for (let i = 0; i < 6; i++) {
    const x = -1.2 + i * 0.48;
    g.add(cyl(0.07, 0.07, 3.1, 6), { color: 0x59637a, low: 0x2b3245, pos: [x, 1.72, 0] }).add(gem(0.11, 0.42, 4), {
      mat: 'brass',
      color: C.brass,
      pos: [x, 0.17, 0],
    });
  }
  for (const y of [0.75, 1.75, 2.75])
    g.add(chamferBox(2.76, 0.14, 0.2, 0.04), { mat: 'brass', color: 0xd9a044, low: 0x7a4a20, pos: [0, y, 0] });
  return { frame: f.build(), g: g.build() };
}
const padlock = boss =>
  stamp('lock' + boss, p =>
    p
      .add(chamferBox(0.5, 0.46, 0.22, 0.07), { mat: 'brass', color: 0xffd777, low: 0x9a6424, pos: [0, 0, 0] })
      .add(torus(0.17, 0.05, 6, 14, PI), { color: 0xc4ccd8, low: 0x7d8796, pos: [0, 0.22, 0] })
      .add(cyl(0.07, 0.07, 0.05, 10), {
        mat: 'glow',
        color: boss ? 0xd8a8ff : 0x9ffcf0,
        low: boss ? 0x9a5cff : 0x3fd9e0,
        pos: [0, 0.03, 0.12],
        rot: [PI / 2, 0, 0],
      })
      .add(chamferBox(0.06, 0.16, 0.04, 0.01), {
        mat: 'glow',
        color: boss ? 0xd8a8ff : 0x9ffcf0,
        low: boss ? 0x9a5cff : 0x3fd9e0,
        pos: [0, -0.07, 0.12],
      }),
  );
/** kind 'door': stone wall tile with a wooden door. 'gate': portcullis in a stone frame. 'boss': great sealed doors. Opening is about 1.6 / 2.8 / 2.8 wide.
 *  setOpen(true) is saved under id (persist:false to turn that off). frame:false gives only the moving part. */
export function door(
  zone,
  { id, pos, yaw = 0, kind = 'door', locked = null, open = false, persist = true, frame = true, scale = 1 },
) {
  const root = new THREE.Group();
  root.position.copy(pos);
  root.rotation.y = yaw;
  const k = scale,
    inner = new THREE.Group();
  inner.scale.setScalar(k);
  root.add(inner);
  let isOpen = open || (persist && opened(id)),
    lock = isOpen ? null : locked,
    amt = isOpen ? 1 : 0,
    busy = false,
    setPose,
    fr,
    glows = [],
    w;
  const fwd = V(Math.sin(yaw), 0, Math.cos(yaw));
  let side = 1;
  if (kind === 'boss') {
    const b = bossDoor();
    fr = b.frame;
    inner.add(fr, b.l, b.r);
    glows = [b.frame.glow, b.l.glow, b.r.glow];
    w = 2.75;
    setPose = a => {
      b.l.position.x = -a * 1.3;
      b.r.position.x = a * 1.3;
      b.l.position.z = b.r.position.z = 0;
      for (const g of glows) g.material.color.set(isOpen ? 0x6ffcf2 : 0x9a5cff).multiplyScalar(1.5);
    };
  } else if (kind === 'gate') {
    const b = portcullis();
    fr = b.frame;
    inner.add(fr, b.g);
    w = 2.8;
    setPose = a => {
      b.g.position.y = a * 2.95;
    };
  } else {
    const m = G.assets.prop('d_wall_doorway');
    let leaf;
    m.traverse(o => {
      if (/_door$/.test(o.name)) leaf = o;
    });
    inner.add(m);
    w = 1.7;
    const hinge = new THREE.Group();
    if (leaf) {
      leaf.geometry.computeBoundingBox();
      const hw = leaf.scale.x * leaf.geometry.boundingBox.max.x;
      hinge.position.set(leaf.position.x - hw, 0, 0);
      leaf.parent.add(hinge);
      const lx = leaf.position.x;
      hinge.add(leaf);
      leaf.position.x = lx - hinge.position.x;
      w = hw * 2;
    }
    fr = m;
    setPose = a => {
      hinge.rotation.y = side * a * 1.75;
    };
  }
  if (frame) {
    const save = [];
    fr.traverse(o => {
      if (/_door$/.test(o.name)) {
        save.push(o);
        o.userData.noCollide = true;
      }
    });
    root.updateMatrixWorld(true);
    if (!zone.physics.bvh) zone.physics.addStatic(fr);
    else zone.physics.addDynamic(fr, { noCam: false });
  } else if (kind !== 'door') fr.visible = false;
  const col = zone.physics.addDynamic(Object.assign(new THREE.Object3D(), { name: 'doorcol' }), {
    geometry: new THREE.BoxGeometry(w * k, 3.2 * k, 0.42 * k).translate(0, 1.6 * k, 0),
    tag: 'door',
  });
  col.obj.position.copy(pos);
  col.obj.rotation.y = yaw;
  col.obj.updateMatrixWorld(true);
  col.prev.copy(col.obj.matrixWorld);
  col.cur.copy(col.obj.matrixWorld);
  col.enabled = !isOpen;
  const lk = lock ? padlock(lock === 'boss_key') : null;
  if (lk) {
    lk.position.set(kind === 'door' ? 0.1 : 0, kind === 'boss' ? 1.15 : 1.5, kind === 'boss' ? 0.42 : 0.3);
    const back = lk.clone();
    back.position.z *= -1;
    back.rotation.y = PI;
    lk.back = back;
    inner.add(lk, back);
  }
  setPose(amt);
  const e = {
    id,
    kind: 'door',
    pos: pos.clone(),
    radius: 1.3 * k,
    root,
    collider: col,
    get isOpen() {
      return isOpen;
    },
    get locked() {
      return lock;
    },
    get prompt() {
      return lock ? 'Unlock' : 'Open';
    },
    canInteract: () => !isOpen && !busy && (!!lock || kind === 'door'),
    async interact() {
      const P = G.player;
      P.faceTo?.(pos);
      if (lock) {
        if (!(G.state.items[lock] > 0)) {
          snd('locked', pos);
          fx('clank', V(pos.x, pos.y + 1.5, pos.z));
          G.ui.toast(lock === 'boss_key' ? "Sealed. It wants the Warden's Key" : 'Locked. It wants a small key', {
            icon: lock,
            kind: 'warn',
          });
          if (lk) {
            busy = true;
            await tween(0.35, t => {
              lk.rotation.z = lk.back.rotation.z = Math.sin(t * 22) * 0.25 * (1 - t);
            });
            busy = false;
          }
          return;
        }
        busy = true;
        addItem(lock, -1);
        await G.flow.cutscene(async () => {
          P.act?.('Interact', { speed: 1.3 });
          await wait(0.3);
          snd('unlock', pos);
          if (lk) {
            fx('sparkle', V(pos.x, pos.y + 1.4, pos.z), { color: 0xffe08a, count: 10 });
            await tween(0.45, t => {
              for (const q of [lk, lk.back]) {
                q.position.y -= 0.06 * t;
                q.rotation.z = t * 1.2;
                q.scale.setScalar(1 - t * t);
              }
            });
            lk.removeFromParent();
            lk.back.removeFromParent();
          }
          lock = null;
          busy = false;
          await e.setOpen(true);
        });
        return;
      }
      await e.setOpen(true);
    },
    async setOpen(v, { silent = false } = {}) {
      if (v === isOpen) return;
      isOpen = v;
      if (v) {
        lock = null;
        lk?.removeFromParent();
        lk?.back.removeFromParent();
      }
      if (persist) markOpen(id, v);
      if (v) {
        const P = G.player.position;
        side = (P.x - pos.x) * fwd.x + (P.z - pos.z) * fwd.z > 0 ? 1 : -1;
      }
      if (silent) {
        amt = v ? 1 : 0;
        col.enabled = !v;
        setPose(amt);
        return;
      }
      const dur = kind === 'boss' ? 2.1 : kind === 'gate' ? 0.9 : 0.5,
        a0 = amt;
      snd(
        kind === 'boss'
          ? 'door_boss'
          : kind === 'gate'
            ? v
              ? 'gate_open'
              : 'gate_close'
            : v
              ? 'door_open'
              : 'door_close',
        pos,
      );
      if (kind === 'boss') {
        shake(0.18, 1.6);
        fx('door_dust', pos, { scale: 2 });
      }
      if (!v) col.enabled = true;
      tween(dur * 0.5, () => {}).then(() => {
        if (isOpen) col.enabled = false;
      });
      await tween(
        dur,
        t => {
          if (isOpen !== v) return;
          amt = lerp(a0, v ? 1 : 0, t);
          setPose(amt);
        },
        kind === 'door' ? ease.back : kind === 'gate' && !v ? ease.in : ease.inOut,
      );
      if (isOpen !== v) return;
      if (kind !== 'door') {
        fx('dust', pos, { count: 8, scale: 1.4 });
        shake(0.1, 0.15);
        snd('door_thud', pos);
      }
    },
    onHit() {
      if (isOpen) return false;
      snd('clank', pos);
    },
    dispose() {
      col.remove();
    },
  };
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- invisible volume. pos = centre of the box
export function trigger(zone, { id, pos, size, yaw = 0, once = false, when, onEnter, onExit }) {
  let inside = false,
    done = once && opened(id);
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const e = {
    id,
    kind: 'trigger',
    pos: pos.clone(),
    radius: Math.max(...size) / 2,
    get inside() {
      return inside;
    },
    reset() {
      done = false;
      markOpen(id, false);
    },
    update() {
      if (done || G.mode !== 'field') return;
      const p = G.player.position,
        dx = p.x - pos.x,
        dz = p.z - pos.z,
        lx = dx * cy - dz * sy,
        lz = dx * sy + dz * cy,
        now = Math.abs(lx) < size[0] / 2 && Math.abs(p.y + 1 - pos.y) < size[1] / 2 + 1 && Math.abs(lz) < size[2] / 2;
      if (now && !inside) {
        if (when && !when()) return;
        inside = true;
        if (once) {
          done = true;
          markOpen(id);
        }
        onEnter?.(e);
      } else if (!now && inside) {
        inside = false;
        onExit?.(e);
      }
    },
  };
  return zone.entities.add(e);
}
