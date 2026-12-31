// OWNER: field team. Platforming pieces: springs, moving and crumbling platforms, spikes, updrafts.
import * as THREE from 'three';
import { G, clamp, damp, ease, rng } from '../../core/ctx.js';
import { C, stamp, chamferBox, lathe, ball, torus, gem, plate, fieldTime } from './parts.js';
import { V, sys, snd, fx, seedOf } from './common.js';

// ---------------------------------------------------------------- bell-cap spring: an upturned bell with a drum-tight skin
const springBase = () =>
  stamp('springBase', p => {
    p.add(
      lathe(
        [
          [0.001, 0],
          [0.62, 0],
          [0.66, 0.06],
          [0.56, 0.14],
          [0.34, 0.2],
          [0.28, 0.3],
          [0.001, 0.3],
        ],
        14,
      ),
      { color: 0xb7a98f, low: 0x6d6459 },
    ).add(torus(0.36, 0.06, 6, 16), { mat: 'brass', color: C.brass, pos: [0, 0.24, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283 + 0.3;
      p.add(
        plate(
          [
            [0, 0],
            [0.2, 0.22],
            [0, 0.8],
            [-0.2, 0.22],
          ],
          0.07,
          0.02,
        ),
        {
          color: 0x7fcf6a,
          low: 0x2f7d46,
          pos: [Math.cos(a) * 0.4, 0.08, Math.sin(a) * 0.4],
          rot: [1.02, Math.PI / 2 - a, 0, 'YXZ'],
        },
      );
    }
    return p;
  });
const springCup = () =>
  stamp('springCup', p => {
    p.add(
      lathe(
        [
          [0.001, 0],
          [0.2, 0.02],
          [0.42, 0.12],
          [0.58, 0.3],
          [0.68, 0.5],
          [0.86, 0.66],
          [0.98, 0.72],
          [0.98, 0.8],
          [0.8, 0.78],
        ],
        20,
      ),
      { mat: 'brass', color: 0xffd777, low: 0x9a5a1e },
    ).add(torus(0.93, 0.075, 7, 24), {
      mat: 'brass',
      color: 0xfff0b8,
      low: 0xe9a63c,
      pos: [0, 0.77, 0],
      rot: [Math.PI / 2, 0, 0],
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      p.add(ball(0.06, 8, 6), { mat: 'brass', color: 0xfff6d8, pos: [Math.cos(a) * 0.74, 0.52, Math.sin(a) * 0.74] });
    }
    return p;
  });
const springSkin = () =>
  stamp('springSkin', p => {
    p.add(
      lathe(
        [
          [0.88, 0],
          [0.62, 0.06],
          [0.3, 0.17],
          [0.001, 0.2],
        ],
        24,
      ),
      { color: 0xff8a6a, low: 0xe0455a },
    );
    p.add(torus(0.5, 0.045, 5, 24), { color: 0xfff1cf, low: 0xfff1cf, pos: [0, 0.125, 0], rot: [Math.PI / 2, 0, 0] });
    p.add(
      lathe(
        [
          [0.2, 0.17],
          [0.16, 0.21],
          [0.001, 0.225],
        ],
        16,
      ),
      { color: 0xfff1cf, low: 0xfff1cf },
    );
    return p;
  });
/** power = launch speed. Straight up it lifts about power^2/59 units (20 -> 6.8, 26 -> 11.5). dir: optional V3 launch direction (tilts the bell). */
/** walking or running straight at the bell counts too, not just landing on it */
const walkedInto = (P, dx, dz, dy) =>
  P.body.grounded &&
  dy > -0.3 &&
  P.control &&
  P.wish.lengthSq() > 4 &&
  -(P.wish.x * dx + P.wish.z * dz) > 0.7 * P.wish.length() * Math.hypot(dx, dz);
export function spring(zone, { id, pos, power = 20, dir }) {
  sys(zone);
  const root = new THREE.Group(),
    tilt = new THREE.Group(),
    cup = springCup(),
    skin = springSkin();
  root.position.copy(pos);
  root.add(springBase(), tilt);
  tilt.add(cup, skin);
  tilt.position.y = 0.24;
  skin.position.y = 0.76;
  const d = (dir ? dir.clone() : V(0, 1, 0)).normalize();
  tilt.quaternion.setFromUnitVectors(V(0, 1, 0), V(d.x * 0.7, d.y, d.z * 0.7).normalize());
  let sq = 0,
    vel = 0,
    cool = 0,
    t = pos.x;
  const e = {
    id,
    kind: 'spring',
    pos: pos.clone(),
    radius: 1,
    height: 1.1,
    root,
    fire() {
      cool = 0.18;
      sq = -0.42;
      vel = 0;
      const P = G.player,
        v = d.clone().multiplyScalar(power);
      P.launch(v, dir ? 0.55 : 0);
      snd('spring', pos, { pitch: clamp(1.25 - (power - 16) * 0.02, 0.8, 1.3) });
      fx('spring', V(pos.x, pos.y + 1.1, pos.z), { color: 0xffe08a, dir: d });
    },
    onPound() {
      cool = 0;
      G.player.position.y = Math.max(G.player.position.y, pos.y + 0.8);
      const P = G.player;
      e.fire();
      P.body.velocity.multiplyScalar(1.12);
      return true;
    },
    update(dt) {
      t += dt;
      cool -= dt;
      vel += (-sq * 420 - vel * 11) * dt;
      sq += vel * dt;
      const q = clamp(sq, -0.6, 0.5);
      cup.scale.set(1 - q * 0.35, 1 + q, 1 - q * 0.35);
      skin.scale.set(1 - q * 0.3, 1 + q * 2.4, 1 - q * 0.3);
      skin.position.y = 0.77 * (1 + q);
      root.rotation.z = Math.sin(t * 1.7) * 0.012;
      const P = G.player,
        b = P.body;
      if (cool > 0 || G.mode !== 'field') return;
      const dx = b.position.x - pos.x,
        dz = b.position.z - pos.z,
        dy = b.position.y - pos.y;
      if (
        dx * dx + dz * dz < 1.32 &&
        (dy > 0.25 || walkedInto(P, dx, dz, dy)) &&
        dy < 1.35 + Math.max(0, -b.velocity.y) * dt &&
        b.velocity.y <= 0.5
      ) {
        b.position.y = pos.y + 1.05;
        e.fire();
      }
    },
  };
  if (!zone.physics.bvh) zone.physics.addCylinder(V(pos.x, pos.y + 0.42, pos.z), 0.5, 0.84);
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- platforms
/** Pale stone slab in a brass frame, held up by a humming bell-crystal. Top surface at y=0. */
function slab(w, h, d, look = 'stone') {
  return stamp(`slab${w}|${h}|${d}|${look}`, p => {
    const top = Math.min(0.32, h * 0.5),
      r = Math.min(w, d);
    const col = look === 'crumble' ? [0xd9b48c, 0x8a5f48] : [0xe4ddc9, 0x9c9488];
    const nx = Math.max(1, Math.round(w / 1.6)),
      nz = Math.max(1, Math.round(d / 1.6)),
      R = rng(seedOf(w + 'x' + d));
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const k = R.range(0.9, 1.04),
          c = new THREE.Color(col[0]).multiplyScalar(k);
        p.add(chamferBox(w / nx - 0.05, top, d / nz - 0.05, 0.07), {
          color: c.getHex(),
          low: col[1],
          pos: [((i + 0.5) * w) / nx - w / 2, -top / 2, ((j + 0.5) * d) / nz - d / 2],
          rot: look === 'crumble' ? [0, R.range(-0.05, 0.05), 0] : [0, 0, 0],
        });
      }
    if (look === 'crumble') {
      p.add(chamferBox(w * 0.84, Math.max(0.12, h - top), d * 0.84, 0.08), {
        color: 0x9b6d50,
        low: 0x5d3d33,
        pos: [0, -top - (h - top) / 2 + 0.02, 0],
      });
      for (let i = 0; i < 6; i++)
        p.add(chamferBox(R.range(0.25, 0.5), R.range(0.2, 0.45), R.range(0.25, 0.5), 0.06), {
          color: 0x8a5f48,
          low: 0x4e332c,
          pos: [R.range(-0.36, 0.36) * w, -h - 0.02, R.range(-0.36, 0.36) * d],
          rot: [R() * 3, R() * 3, 0],
          flat: true,
        });
      return p;
    }
    const f = 0.17,
      y = -top * 0.55;
    for (const [x, z, sx, sz] of [
      [0, d / 2, w + f, f],
      [0, -d / 2, w + f, f],
      [w / 2, 0, f, d + f],
      [-w / 2, 0, f, d + f],
    ])
      p.add(chamferBox(sx, top * 0.8, sz, 0.045), { mat: 'brass', color: 0xf3c25c, low: 0x9a6424, pos: [x, y, z] });
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        p.add(ball(0.17, 8, 6), { mat: 'brass', color: 0xfff0b8, low: 0xc98a34, pos: [(sx * w) / 2, y, (sz * d) / 2] });
    const hh = Math.max(0.3, h - top);
    p.add(chamferBox(w * 0.8, hh * 0.5, d * 0.8, 0.1), {
      color: 0x8f97a6,
      low: 0x565f73,
      pos: [0, -top - hh * 0.24, 0],
    }).add(chamferBox(w * 0.5, hh * 0.55, d * 0.5, 0.1), {
      color: 0x7a8396,
      low: 0x474f66,
      pos: [0, -top - hh * 0.7, 0],
    });
    const g = clamp(r * 0.16, 0.22, 0.5);
    p.add(torus(g * 1.25, 0.06, 6, 18), {
      mat: 'brass',
      color: C.brass,
      pos: [0, -h - 0.02, 0],
      rot: [Math.PI / 2, 0, 0],
    }).add(gem(g, g * 3, 6), { mat: 'glow', color: 0xb8fffb, low: 0x27b9cc, pos: [0, -h - g * 0.7, 0] });
    return p;
  });
}
/** Kinematic platform. path points are where the centre of the TOP surface goes (or root's origin when you pass root).
 *  period = seconds for the whole loop there and back (or once round when the first and last point are equal). phase 0..1. rotate = turns per second about y. */
export function platform(
  zone,
  { id, size = [3, 0.8, 3], root: given, path, period = 6, phase = 0, rotate = 0, pause = 0.12, active = true },
) {
  const s = sys(zone),
    root = new THREE.Group(),
    body = given ?? slab(size[0], size[1], size[2]);
  root.add(body);
  if (given) body.position.set(0, 0, 0);
  path = path?.length ? path : [root.position.clone()];
  root.position.copy(path[0]);
  zone.root.add(root);
  const col = given
    ? zone.physics.addDynamic(root, { noCam: true, tag: 'platform' })
    : zone.physics.addDynamic(root, {
        geometry: new THREE.BoxGeometry(size[0] + 0.1, size[1], size[2] + 0.1).translate(0, -size[1] / 2, 0),
        noCam: true,
        tag: 'platform',
      });
  const closed = path.length > 2 && path[0].distanceTo(path.at(-1)) < 0.01,
    seg = [],
    n = path.length - 1;
  let len = 0;
  for (let i = 0; i < n; i++) {
    const l = path[i].distanceTo(path[i + 1]);
    seg.push(l);
    len += l;
  }
  let t = phase * period,
    dip = 0,
    dipV = 0,
    stood = false,
    on = active;
  col.onStand = b => {
    if (b === G.player.body) {
      if (!stood) dipV -= 1.5;
      stood = true;
      b.standFrame = G.time.frame;
    }
  };
  const wp = V();
  const at = k => {
    if (!n) return wp.copy(path[0]);
    if (closed) {
      k = k % 1;
    } else {
      const h = k % 1;
      k = h < 0.5 ? h * 2 : 2 - h * 2;
      k = clamp((k - pause) / (1 - 2 * pause));
      k = k * k * (3 - 2 * k);
    }
    let q = k * len;
    for (let i = 0; i < n; i++) {
      if (q <= seg[i] || i === n - 1) return wp.lerpVectors(path[i], path[i + 1], seg[i] ? clamp(q / seg[i]) : 0);
      q -= seg[i];
    }
    return wp;
  };
  const e = {
    id,
    kind: 'platform',
    pos: path[0].clone(),
    radius: Math.max(...(given ? [2] : size)) / 2,
    root,
    collider: col,
    get active() {
      return on;
    },
    set active(v) {
      on = v;
    },
    move(dt) {
      if (on) t += dt;
      if (G.player?.body.ground !== col) stood = false;
      dipV += (-dip * 90 - dipV * 9 - (stood ? 5 : 0)) * dt;
      dip += dipV * dt;
      root.position.copy(at(t / period));
      root.position.y += dip * 0.8;
      e.pos.copy(root.position);
      if (rotate) root.rotation.y += rotate * Math.PI * 2 * dt;
    },
    update() {
      root.visible = e.pos.distanceToSquared(G.player.position) < 14400;
      col.enabled = e.pos.distanceToSquared(G.player.position) < 1600;
    },
    dispose() {
      col.remove();
      const i = s.platforms.indexOf(e);
      if (i >= 0) s.platforms.splice(i, 1);
    },
  };
  at(t / period);
  root.position.copy(wp);
  root.updateMatrixWorld(true);
  col.prev.copy(root.matrixWorld);
  col.cur.copy(root.matrixWorld);
  s.platforms.push(e);
  return zone.entities.add(e);
}
/** pos = centre of the top surface. Shakes for half a second under your feet, drops, and grows back after `back` seconds. */
export function crumble(zone, { id, pos, size = [2.4, 0.7, 2.4], hold = 0.55, back = 3.6 }) {
  const s = sys(zone),
    root = new THREE.Group(),
    m = slab(size[0], size[1], size[2], 'crumble');
  root.add(m);
  root.position.copy(pos);
  zone.root.add(root);
  const col = zone.physics.addDynamic(root, {
    geometry: new THREE.BoxGeometry(size[0], size[1], size[2]).translate(0, -size[1] / 2, 0),
    noCam: true,
    tag: 'crumble',
  });
  let st = 'idle',
    t = 0,
    vy = 0;
  col.onStand = b => {
    if (st === 'idle' && b === G.player.body) {
      st = 'shake';
      t = 0;
      snd('crumble', pos);
      fx('dust', V(pos.x, pos.y - size[1], pos.z), { count: 6 });
    }
  };
  const e = {
    id,
    kind: 'crumble',
    pos: pos.clone(),
    radius: size[0] / 2,
    root,
    collider: col,
    get state() {
      return st;
    },
    onPound() {
      if (st === 'idle' || st === 'shake') {
        st = 'shake';
        t = hold;
      }
    },
    move(dt) {
      t += dt;
      if (st === 'shake') {
        const k = t / hold;
        m.position.set(Math.sin(t * 61) * 0.045 * (1 + k), -k * 0.06, Math.cos(t * 53) * 0.045 * (1 + k));
        m.rotation.z = Math.sin(t * 47) * 0.012;
        if (t > hold) {
          st = 'fall';
          t = 0;
          vy = 0;
          snd('crumble_fall', pos);
          s.debris.spawn(V(pos.x, pos.y - 0.6, pos.z), {
            count: 9,
            colors: [0xd9b48c, 0x8a5f48, 0x9b6d50],
            size: 0.4,
            power: 2.4,
            floor: pos.y - 14,
          });
        }
      } else if (st === 'fall') {
        vy -= 26 * dt;
        root.position.y += vy * dt;
        root.rotation.x += dt * 0.5;
        root.rotation.z += dt * 0.3;
        if (t > 0.16) col.enabled = false;
        if (t > 0.5) m.scale.setScalar(Math.max(0.01, 1 - (t - 0.5) * 1.6));
        if (t > 1.1) {
          st = 'gone';
          t = 0;
          root.visible = false;
        }
      } else if (st === 'gone') {
        if (t > back - 1.1) {
          const P = G.player.position;
          if (
            Math.abs(P.x - pos.x) < size[0] / 2 + 0.5 &&
            Math.abs(P.z - pos.z) < size[2] / 2 + 0.5 &&
            P.y < pos.y + 0.1 &&
            P.y > pos.y - size[1] - 2.2
          )
            return;
          st = 'grow';
          t = 0;
          root.position.copy(pos);
          root.rotation.set(0, 0, 0);
          m.position.set(0, 0, 0);
          m.rotation.z = 0;
          root.visible = true;
          snd('crumble_back', pos, { volume: 0.5 });
          fx('poof', pos, { scale: 0.9 });
        }
      } else if (st === 'grow') {
        m.scale.setScalar(Math.max(0.01, ease.back(clamp(t / 0.4))));
        if (t > 0.2) col.enabled = true;
        if (t > 0.4) {
          m.scale.setScalar(1);
          st = 'idle';
        }
      }
    },
    dispose() {
      col.remove();
      const i = s.platforms.indexOf(e);
      if (i >= 0) s.platforms.splice(i, 1);
    },
  };
  s.platforms.push(e);
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- spikes
/** Kit spike tile, 4x4 (size scales it). period = full cycle, up for 40% of it, with a clear half-second warning. period 0 = always up. */
export function spikes(zone, { id, pos, yaw = 0, period = 3, phase = 0, size = 4 }) {
  sys(zone);
  const k = size / 4,
    root = new THREE.Group();
  root.position.copy(pos);
  root.rotation.y = yaw;
  const m = G.assets.prop('d_floor_tile_big_spikes', { scale: k });
  root.add(m);
  let sp = null;
  m.traverse(o => {
    if (o.name === 'spikes') sp = o;
  });
  const y0 = sp?.position.y ?? 1;
  let t = phase * period,
    h = 0,
    was = 0;
  const half = size / 2 - 0.1;
  const e = {
    id,
    kind: 'spikes',
    hazard: true,
    pos: pos.clone(),
    radius: size * 0.7,
    root,
    get up() {
      return h > 0.45;
    },
    update(dt) {
      t += dt;
      const c = period ? (t % period) / period : 0.5,
        w = period ? 0.5 / period : 0;
      let target = 0;
      if (!period || c > 0.6) target = 1;
      else if (c > 0.6 - w) target = 0.13 + Math.sin(t * 60) * 0.012;
      const d = G.player.position.distanceTo(pos);
      if (target === 1 && was !== 1) {
        if (d < 24) snd('spikes', pos, { volume: clamp(1 - d / 26) });
      }
      if (target > 0 && was === 0 && d < 24) snd('spikes_warn', pos, { volume: clamp(1 - d / 26) * 0.6 });
      was = target === 1 ? 1 : target > 0 ? 0.13 : 0;
      h = damp(h, target, target === 1 ? 34 : 9, dt);
      if (sp) sp.position.y = y0 - (1 - h) * 2.05;
      if (h > 0.45 && G.mode === 'field') {
        const p = G.player.position,
          dx = p.x - pos.x,
          dz = p.z - pos.z,
          cx = Math.cos(yaw),
          sx = Math.sin(yaw),
          lx = dx * cx - dz * sx,
          lz = dx * sx + dz * cx;
        if (Math.abs(lx) < half && Math.abs(lz) < half && p.y > pos.y - 0.4 && p.y < pos.y + 1.7 * h * k)
          G.player.hurt({ from: pos, amount: 0.08, up: 9 });
      }
    },
  };
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- updraft: lifts an open Windbell
const DV = `varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normal); vF=pow(abs(dot(n,normalize(-mv.xyz))),1.2); gl_Position=projectionMatrix*mv; }`;
const DF = `uniform float uTime,uSeed,uH,uAmt; varying vec2 vUv; varying float vF; float h1(float n){ return fract(sin(n*91.7+uSeed)*4371.3); } void main(){ float cols=26., x=vUv.x*cols+vUv.y*1.6, id=floor(x), fx=fract(x)-.5; float sp=.35+.5*h1(id), off=h1(id+7.); float y=fract(vUv.y*uH/9.-uTime*sp+off); float line=smoothstep(.5,.0,abs(fx)*2.2)*smoothstep(0.,.55,y)*smoothstep(1.,.86,y)*step(.35,h1(id+3.)); float fade=smoothstep(0.,.08,vUv.y)*smoothstep(1.,.7,vUv.y); vec3 c=mix(vec3(.35,.9,.95),vec3(1.,1.,.92),line); gl_FragColor=vec4(c*(line*.55+.05)*fade*vF*uAmt,1.); }`;
/** pos = floor centre. While the player glides inside, he rises to pos.y + height. */
export function updraft(zone, { id, pos, radius = 2.4, height = 12 }) {
  sys(zone);
  const root = new THREE.Group();
  root.position.copy(pos);
  const mk = (r, seed, amt) => {
    const g = new THREE.CylinderGeometry(r * 1.12, r, height + 1, 28, 1, true);
    g.translate(0, height / 2, 0);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uTime: fieldTime, uSeed: { value: seed }, uH: { value: height }, uAmt: { value: amt } },
        vertexShader: DV,
        fragmentShader: DF,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    m.userData.noCollide = true;
    m.renderOrder = 5;
    root.add(m);
    return m;
  };
  const a = mk(radius, 1.3, 0.9),
    b = mk(radius * 0.55, 4.1, 0.8);
  const vane = stamp('vane', p => {
    p.add(
      lathe(
        [
          [0.001, 0],
          [0.95, 0],
          [1, 0.06],
          [0.86, 0.16],
          [0.6, 0.16],
          [0.52, 0.08],
          [0.001, 0.08],
        ],
        20,
      ),
      { color: 0xc9c3b2, low: 0x77736b },
    ).add(torus(0.78, 0.055, 6, 22), { mat: 'brass', color: C.brass, pos: [0, 0.16, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 6; i++) {
      const q = (i / 6) * 6.283;
      p.add(chamferBox(0.42, 0.05, 0.16, 0.02), {
        mat: 'glow',
        color: 0xb8fff8,
        low: 0x3fd0d8,
        pos: [Math.cos(q) * 0.33, 0.1, Math.sin(q) * 0.33],
        rot: [0.5, -q, 0],
      });
    }
    return p;
  });
  vane.scale.setScalar(radius * 0.5);
  root.add(vane);
  let hum = 0;
  const e = {
    id,
    kind: 'updraft',
    pos: pos.clone(),
    radius,
    height,
    root,
    update(dt) {
      const P = G.player,
        p = P.position,
        dx = p.x - pos.x,
        dz = p.z - pos.z,
        inside = dx * dx + dz * dz < (radius + 0.3) ** 2 && p.y > pos.y - 0.5 && p.y < pos.y + height + 1;
      a.rotation.y += dt * 0.25;
      b.rotation.y -= dt * 0.4;
      vane.rotation.y += dt * 1.4;
      if (inside) {
        P.updraft = { top: pos.y + height, power: 8.5, frame: G.time.frame };
        if ((hum -= dt) <= 0) {
          hum = 1.1;
          snd('updraft', pos, { volume: 0.6 });
        }
      }
    },
  };
  return zone.entities.add(e);
}
