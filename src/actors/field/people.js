// OWNER: field team. Villagers, signs and the standing bells that save the game.
import * as THREE from 'three';
import { G, clamp, damp, dampAngle, wait, rng } from '../../core/ctx.js';
import { save } from '../../data/state.js';
import { createActor } from '../character.js';
import { C, stamp, chamferBox, lathe, ball, torus, plate, bellProfile, fieldTime } from './parts.js';
import { V, sys, snd, fx, shake, solidBox, solidCyl, seedOf } from './common.js';
const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** Turn a rig's head toward a world point, on top of whatever clip is playing. state = {y,x} smoothed */
export function lookAt(actor, yaw, target, st, dt, amt = 1) {
  let ty = 0,
    tx = 0;
  if (target) {
    const r = actor.root,
      p = r.getWorldPosition(_p);
    ty = clamp(wrap(angTo(p, target) - yaw), -1.15, 1.15) * amt;
    const d = Math.hypot(target.x - p.x, target.z - p.z);
    tx = clamp(-(target.y + 1.5 - (p.y + actor.height * 0.75)) / Math.max(1, d), -0.45, 0.45) * amt;
    if (Math.abs(wrap(angTo(p, target) - yaw)) > 2.1) ty = tx = 0;
  }
  st.y = damp(st.y ?? 0, ty, 6, dt);
  st.x = damp(st.x ?? 0, tx, 6, dt);
  const h = actor.head;
  if (h?.isBone) {
    h.rotateY(st.y * 0.8);
    h.rotateX(st.x);
  } else if (h) {
    h.rotation.y = st.y * 0.7;
  }
}
const _p = V();

/** Someone to talk to. actor id + actorOpts go to createActor. wander = radius in units. idle = clip name. Walking up shows the prompt; interact calls talkTo(id). */
export function npc(
  zone,
  { id, pos, yaw = 0, actor = 'villager', actorOpts, name, idle = 'Idle', wander = 0, talk, prompt },
) {
  const s = sys(zone),
    a = createActor(actor, actorOpts),
    R = rng(seedOf(id)),
    home = pos.clone(),
    st = {},
    blob = s.blobs.add({ pos: pos.clone(), r: 0.85 * (a.radius / 0.5) });
  a.root.position.copy(pos);
  a.root.rotation.y = yaw;
  zone.root.add(a.root);
  a.play(a.has(idle) ? idle : 'Idle', { at: R() * 0.8 });
  let cur = yaw,
    t = R() * 4 + 1,
    goal = null,
    near = false,
    talking = false,
    fid = R() * 9 + 5,
    grace = 0;
  const e = {
    id,
    kind: 'npc',
    name,
    pos: pos.clone(),
    radius: 0.75,
    height: a.height,
    solidR: 0.55 * (a.radius / 0.5),
    root: a.root,
    actor: a,
    def: { actor, actorOpts },
    prompt: prompt ?? (name ? `Talk to ${name}` : 'Talk'),
    get yaw() {
      return cur;
    },
    set yaw(v) {
      yaw = cur = v;
    },
    moveTo(p, y) {
      e.pos.copy(p);
      home.copy(p);
      a.root.position.copy(p);
      blob.pos.copy(p);
      goal = null;
      if (y !== undefined) yaw = cur = y;
    },
    canInteract: () => !talking && a.root.visible,
    async interact() {
      talking = true;
      goal = null;
      const P = G.player;
      P.faceTo?.(e.pos);
      snd('talk', e.pos);
      try {
        const { talkTo } = await import('../../data/story.js');
        P.shotBetween?.(e, { auto: true });
        if (talk) await talk(e);
        else await talkTo(id, e);
      } finally {
        talking = false;
        grace = 2.5;
        P.releaseShot?.(0.55);
      }
    },
    update(dt) {
      const P = G.player,
        d = P.position.distanceTo(e.pos),
        far = d > 75;
      if (far) {
        a.root.visible = false;
        blob.visible = false;
        return;
      }
      if (!a.root.visible && e.hidden !== true) {
        a.root.visible = true;
        blob.visible = true;
      }
      grace -= dt;
      near = d < (near ? 5.5 : 4.4);
      let ty = yaw;
      if (talking || near || grace > 0) {
        ty = angTo(e.pos, P.position);
        if (goal) {
          goal = null;
        }
      } else if (wander) {
        t -= dt;
        if (goal) {
          const dx = goal.x - e.pos.x,
            dz = goal.z - e.pos.z,
            l = Math.hypot(dx, dz);
          if (l < 0.25 || t < -9) {
            goal = null;
            t = 2 + R() * 5;
          } else {
            ty = Math.atan2(dx, dz);
            if (Math.abs(wrap(ty - cur)) < 0.9) {
              const v = 1.45 * dt;
              e.pos.x += (dx / l) * v;
              e.pos.z += (dz / l) * v;
              const g = zone.physics.raycast(_p.copy(e.pos).setY(e.pos.y + 1), DOWN, 2.4);
              if (!g || Math.abs(g.point.y - e.pos.y) > 0.5) {
                e.pos.x -= (dx / l) * v;
                e.pos.z -= (dz / l) * v;
                goal = null;
                t = 1;
              } else e.pos.y = g.point.y;
            }
          }
        } else if (t <= 0) {
          const q = R() * 6.28,
            r = R() * wander;
          goal = V(home.x + Math.cos(q) * r, home.y, home.z + Math.sin(q) * r);
        }
      }
      cur = dampAngle(cur, ty, talking ? 9 : 5, dt);
      a.root.position.copy(e.pos);
      blob.pos.copy(e.pos);
      a.root.rotation.y = cur;
      if (goal) {
        if (a.currentName !== 'Walking_A') a.play('Walking_A', { speed: 1.05, fade: 0.25 });
        fid = 4;
      } else if (a.currentName === 'Walking_A') a.play(a.has(idle) ? idle : 'Idle', { fade: 0.3 });
      if (!goal && !talking && (fid -= dt) < 0 && idle === 'Idle' && !a.id.startsWith('skel')) {
        fid = 7 + R() * 9;
        a.play(near ? 'Interact' : ['Use_Item', 'Interact', 'Cheer'][R.int(0, 2)], {
          loop: false,
          fade: 0.3,
          speed: 0.9,
          onEnd: () => a.play('Idle', { fade: 0.35 }),
        });
      }
      if (d < 40) {
        a.update(dt);
        lookAt(a, cur, near || talking ? P.position : null, st, dt);
      }
    },
    dispose() {
      s.blobs.remove(blob);
      a.dispose();
    },
  };
  return zone.entities.add(e);
}
const DOWN = V(0, -1, 0);

const signModel = () =>
  stamp('sign', p =>
    p
      .add(chamferBox(0.2, 1.7, 0.2, 0.05), { color: 0x8a5a3a, low: 0x4c2f22, pos: [0, 0.85, 0] })
      .add(
        plate(
          [
            [-0.95, 0.02],
            [-0.82, -0.36],
            [0.78, -0.4],
            [1.02, -0.02],
            [0.84, 0.4],
            [-0.8, 0.36],
          ],
          0.16,
          0.04,
        ),
        { color: 0xc98a56, low: 0x8a5434, pos: [0, 1.42, 0.14] },
      )
      .add(
        plate(
          [
            [-0.8, 0.0],
            [-0.7, -0.25],
            [0.68, -0.28],
            [0.84, -0.01],
            [0.7, 0.28],
            [-0.68, 0.25],
          ],
          0.05,
          0.01,
        ),
        { color: 0xe9c391, low: 0xc99a66, pos: [0, 1.42, 0.23] },
      )
      .add(ball(0.06, 8, 6), { mat: 'brass', color: C.brass, pos: [-0.72, 1.42, 0.26] })
      .add(ball(0.06, 8, 6), { mat: 'brass', color: C.brass, pos: [0.76, 1.4, 0.26] })
      .add(chamferBox(0.92, 0.05, 0.03, 0.01), { color: 0x7a4a30, pos: [-0.02, 1.52, 0.26], rot: [0, 0, 0.02] })
      .add(chamferBox(0.7, 0.05, 0.03, 0.01), { color: 0x7a4a30, pos: [-0.12, 1.38, 0.26], rot: [0, 0, -0.015] })
      .add(
        lathe(
          [
            [0.001, 0],
            [0.13, 0],
            [0.15, 0.05],
            [0.06, 0.16],
            [0.001, 0.18],
          ],
          8,
        ),
        { mat: 'brass', color: C.brass, pos: [0, 1.7, 0] },
      )
      .add(ball(0.3, 7, 5), {
        color: 0x6fae4a,
        low: 0x2f6b34,
        pos: [0.12, 0.06, 0.05],
        scale: [1, 0.5, 0.8],
        flat: true,
      }),
  );
/** Front faces +Z at yaw 0 */
export function sign(zone, { id, pos, yaw = 0, text, who }) {
  const root = signModel();
  root.position.copy(pos);
  root.rotation.y = yaw;
  solidCyl(zone, pos, 0.28, 1.6);
  let wob = 0;
  const e = {
    id,
    kind: 'sign',
    pos: pos.clone(),
    radius: 0.7,
    root,
    prompt: 'Read',
    async interact() {
      G.player.faceTo?.(pos);
      snd('sign', pos);
      await G.ui.dialogue(
        (Array.isArray(text) ? text : [text]).map(t => ({ who: who ?? null, text: t, kind: 'sign' })),
      );
    },
    onHit() {
      wob = 1;
      snd('clank_wood', pos);
    },
    update(dt) {
      if (wob > 0) {
        wob = Math.max(0, wob - dt * 1.6);
        root.rotation.z = Math.sin(wob * 20) * 0.16 * wob;
      }
    },
  };
  return zone.entities.add(e);
}

// ---------------------------------------------------------------- the small standing bell
const bellFrame = () =>
  stamp('bellFrame', p => {
    p.add(
      lathe(
        [
          [0.001, 0],
          [1.22, 0],
          [1.28, 0.08],
          [1.14, 0.2],
          [0.9, 0.22],
          [0.86, 0.34],
          [0.001, 0.36],
        ],
        10,
      ),
      { color: 0xc9c3b2, low: 0x7d786c, flat: true },
    );
    for (const x of [-1, 1]) {
      p.add(chamferBox(0.2, 2.35, 0.24, 0.05), {
        color: 0x9a6640,
        low: 0x54331f,
        pos: [x * 0.72, 1.5, 0],
        rot: [0, 0, x * 0.06],
      })
        .add(chamferBox(0.32, 0.2, 0.36, 0.05), { mat: 'brass', color: C.brass, pos: [x * 0.78, 0.44, 0] })
        .add(
          plate(
            [
              [0, 0],
              [0.34, 0.1],
              [0.44, 0.42],
              [0.14, 0.3],
            ],
            0.12,
            0.03,
          ),
          { color: 0x9a6640, low: 0x54331f, pos: [x * 0.6, 2.3, 0], rot: [0, x > 0 ? PI_ : 0, 0] },
        );
    }
    p.add(chamferBox(2.1, 0.24, 0.3, 0.07), { color: 0xb57a4a, low: 0x6d4229, pos: [0, 2.72, 0] })
      .add(
        plate(
          [
            [-1.25, 0],
            [1.25, 0],
            [0.85, 0.34],
            [0, 0.58],
            [-0.85, 0.34],
          ],
          0.5,
          0.07,
        ),
        { color: 0x3f8fa8, low: 0x24566e, pos: [0, 2.86, 0] },
      )
      .add(ball(0.13, 8, 6), { mat: 'brass', color: 0xffe9a8, pos: [0, 3.5, 0] });
    return p;
  });
const PI_ = Math.PI;
const bellBody = () =>
  stamp(
    'bellBody',
    p =>
      p
        .add(lathe([[0.001, -0.95], ...bellProfile(0.56, 0.92).map(q => [q[0], q[1] - 1.04])].slice(1), 22), {
          mat: 'brass',
          color: 0xffdf8a,
          low: 0xc27a2a,
        })
        .add(torus(0.545, 0.055, 6, 22), {
          mat: 'brass',
          color: 0xfff0b8,
          low: 0xe9a63c,
          pos: [0, -1.0, 0],
          rot: [PI_ / 2, 0, 0],
        })
        .add(
          lathe(
            bellProfile(0.53, 0.86)
              .map(q => [q[0], q[1] - 1.03])
              .reverse(),
            22,
          ),
          { mat: 'brass', color: 0x8a5a24, low: 0x5a3516 },
        )
        .add(torus(0.4, 0.03, 6, 22), {
          mat: 'glow',
          color: 0x9ffcf4,
          low: 0x9ffcf4,
          pos: [0, -0.62, 0],
          rot: [PI_ / 2, 0, 0],
        })
        .add(torus(0.1, 0.035, 5, 10), { mat: 'brass', color: C.brass, pos: [0, -0.06, 0] })
        .add(ball(0.13, 10, 8), { mat: 'brass', color: 0xd9a044, low: 0x7a4a20, pos: [0, -1.08, 0] }),
    { own: true },
  );
/** Heals the party, sets the respawn point to `spawn`, saves. */
export function savePoint(zone, { id, pos, yaw = 0, spawn }) {
  const s = sys(zone),
    root = new THREE.Group(),
    b = bellBody();
  root.position.copy(pos);
  root.rotation.y = yaw;
  root.add(bellFrame(), b);
  b.position.y = 2.6;
  if (!zone.physics.bvh) {
    zone.physics.addCylinder(V(pos.x, pos.y + 0.17, pos.z), 1.2, 0.34);
  }
  for (const x of [-0.75, 0.75])
    solidBox(zone, V(pos.x + Math.cos(yaw) * x, pos.y + 1.5, pos.z - Math.sin(yaw) * x), V(0.26, 2.6, 0.3), yaw);
  const gl = s.halos.add(V(pos.x, pos.y + 1.9, pos.z), 0x1c5a60, 3.4),
    L = s.lights.add({ pos: V(pos.x, pos.y + 2, pos.z + 0.4), color: 0x9ff2e6, intensity: 16, range: 10 });
  let sw = 0,
    v = 0,
    busy = false;
  const ring = force => {
    v += force;
  };
  const e = {
    id,
    kind: 'savePoint',
    pos: pos.clone(),
    radius: 1.3,
    root,
    prompt: 'Ring the bell',
    canInteract: () => !busy,
    async interact() {
      busy = true;
      const P = G.player;
      await G.flow.cutscene(async () => {
        const f = V(Math.sin(yaw), 0, Math.cos(yaw)),
          sd = (P.position.x - pos.x) * f.x + (P.position.z - pos.z) * f.z >= 0 ? 1 : -1;
        f.multiplyScalar(sd);
        P.faceTo?.(pos);
        P.shot?.({
          pos: V(pos.x, pos.y + 2, pos.z)
            .addScaledVector(f, 5.6)
            .add(V(f.z * 2.6, 0.3, -f.x * 2.6)),
          look: V(pos.x, pos.y + 1.7, pos.z),
          fov: 44,
          dur: 0.8,
        });
        await wait(0.25);
        P.act?.('1H_Melee_Attack_Slice_Horizontal', { speed: 1.5 });
        await wait(0.42);
        ring(5.2 * sd);
        snd('bell_save', pos);
        fx('bell_ring', V(pos.x, pos.y + 1.9, pos.z), { color: 0x9ffcf0, scale: 1.6 });
        shake(0.1, 0.3);
        await wait(0.25);
        const { healAll } = await import('../../data/party.js');
        healAll();
        fx('heal', P.position.clone().add(V(0, 0.8, 0)), { scale: 0.8 });
        for (const q of P.followerSpots?.() ?? []) fx('heal', q, { scale: 0.7 });
        snd('heal', P.position);
        if (spawn) G.state.spawn = spawn;
        G.state.zone = zone.id;
        const kept = save();
        await wait(0.95);
        G.ui.toast(kept ? 'Rested and saved' : 'Rested, but not saved', {
          sub: kept ? 'The party is healed' : 'This browser is not letting the game store a save',
          icon: 'bell',
          kind: 'save',
        });
        P.releaseShot?.(0.6);
        await wait(0.3);
      });
      busy = false;
    },
    onHit({ dir } = {}) {
      ring(5 * Math.sign((dir?.x ?? 0) * Math.sin(yaw) + (dir?.z ?? 1) * Math.cos(yaw) || 1));
      snd('bell_small', pos);
      fx('bell_ring', V(pos.x, pos.y + 1.9, pos.z), { color: 0xffe0a0, scale: 0.7 });
    },
    update(dt) {
      v += (-sw * 34 - v * 1.1) * dt;
      sw += v * dt;
      b.rotation.x = clamp(sw, -1.1, 1.1);
      const k = 0.5 + 0.5 * Math.sin(fieldTime.value * 1.7);
      b.glow.material.color.setScalar(1 + k * 0.9);
    },
    dispose() {
      s.halos.remove(gl);
      s.lights.remove(L);
    },
  };
  return zone.entities.add(e);
}
