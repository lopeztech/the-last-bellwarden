// OWNER: UI/story team. The story before the game: the egg, the hatching and the mother, in the real village with the same Bram the player is about to be.
import * as THREE from 'three';
import { G, ease } from '../core/ctx.js';
import { calmMotion } from '../core/device.js';
import { createActor } from '../actors/character.js';
import { Egg } from '../actors/dragons.js';
import { TOP, RIDE } from '../actors/field/toast.js';
import { h, gl, Nav } from './dom.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mark = t =>
  t
    .split(' | ')
    .map(
      (p, i) =>
        `<span class="ip" style="--k:${i}">${p.replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/_(.+?)_/g, '<i>$1</i>')}</span>`,
    )
    .join(' ');

const UP = V(0, 1, 0);
/** a place beside Bram: right, up, ahead of him */
const by = (at, yaw, x, y, z) => V(-x, y, z).applyAxisAngle(UP, yaw).add(at);
const say = (who, t) => `<b class="iwho">${who}</b> ${t}`;

/** Each scene: the words, how long it stays, and what happens in the world.
 *  play(w) sets it up and returns what to do every frame: (seconds into the scene, seconds since the last frame) => void */
export const SCENES = [
  {
    text: 'Bram was having a quiet morning. | Then the sky dropped an *egg.*',
    stay: 4.6,
    play({ at, egg, P, look }) {
      const from = at.clone().add(V(-16, 62, -34)),
        to = at.clone().add(V(-1, 17, -6)),
        p = V();
      P.teleport(at, Math.PI);
      egg.root.visible = true;
      G.audio.play('wind', { volume: 0.6 });
      return t => {
        const k = Math.min(1, t / 4.6);
        p.lerpVectors(from, to, k * k * 0.6 + k * 0.4);
        egg.root.position.copy(p);
        egg.root.rotation.set(t * 2.3, t * 1.1, t * 3.1);
        look(p.clone().add(V(3.2 - k, 2.2 - k * 0.6, 6.4 - k * 1.6)), p.clone().add(V(0.6, -0.5, 0)), 44);
      };
    },
  },
  {
    text: say('Bram', 'I\u2019ve got it! | I\u2019ve got it, I\u2019ve got it\u2026'),
    stay: 3.8,
    play({ at, yaw, egg, P, look }) {
      const go = by(at, yaw, 0, 0, -4.6),
        end = by(at, yaw, 0, 1.25, 0.75),
        high = by(at, yaw, 1, 15, 4),
        p = V();
      let caught = false;
      P.pose = 'Running_A';
      return t => {
        const run = Math.min(1, t / 1.9);
        P.teleport(p.lerpVectors(go, at, run), yaw);
        const k = Math.min(1, t / 2.1);
        egg.root.position.lerpVectors(high, end, k ** 1.7);
        egg.root.rotation.set((1 - k) * 7, 0, (1 - k) * 9);
        if (run === 1 && P.pose === 'Running_A') P.pose = 'Interact';
        if (k === 1 && !caught) {
          caught = true;
          P.pose = 'Idle';
          G.audio.play('land_heavy', { volume: 0.7 });
          G.vfx.burst('dust_land', at, { scale: 1.1 });
        }
        look(by(at, yaw, 3.6, 1.5, 4.4), by(at, yaw, 0, 1.7 + (1 - k) * 2.2, -0.6), 46);
      };
    },
  },
  {
    text: say('Dragon', '*Mama?*') + ' | ' + say('Bram', '\u2026No.'),
    stay: 6.4,
    play({ at, yaw, egg, P, baby, look }) {
      const hold = by(at, yaw, 0, 0.72, 0.86);
      P.teleport(at, yaw);
      P.pose = 'Idle';
      egg.root.visible = true;
      egg.root.rotation.set(0, yaw, 0);
      egg.root.position.copy(hold);
      egg.open = 0;
      egg.rock = 1;
      let out = false;
      return (t, dt) => {
        if (t > 1.1 && egg.open === 0) {
          G.audio.play('break_pot', { volume: 0.8, pitch: 1.5 });
          G.vfx.burst('sparkle', hold.clone().add(V(0, 0.6, 0)), { color: 0xffd27a, scale: 1 });
        }
        egg.open = Math.min(1, Math.max(0, (t - 1.1) / 0.5));
        egg.rock = t < 1.1 ? 1 : 0;
        egg.top.visible = t < 1.7; // he keeps that piece on
        baby.root.visible = t > 1.25;
        if (t > 1.25) {
          const k = ease.out(Math.min(1, (t - 1.25) / 0.5));
          baby.root.position.copy(hold).add(V(0, -0.3 + 0.42 * k, 0));
          baby.root.rotation.y = yaw + (t > 2.6 ? Math.PI * 0.82 * ease.inOut(Math.min(1, (t - 2.6) / 0.6)) : 0); // round to look up at him
          baby.root.scale.setScalar(0.62);
          if (!out) {
            out = true;
            baby.play('Cheer', { loop: false, onEnd: () => baby.play('Idle') });
          }
          baby.update(dt);
        }
        look(by(at, yaw, 1.5 + t * 0.06, 1.75, 3.5 - t * 0.08), by(at, yaw, 0.1, 1.32, 0.3), 40);
      };
    },
  },
  {
    text: say('Bram', 'Then who\u2019s your\u2026') + ' | ' + say('Bram', 'Oh *no.*'),
    stay: 5.4,
    play({ at, yaw, egg, P, baby, zone, look }) {
      P.teleport(at, yaw);
      P.pose = 'Idle';
      baby.root.visible = true;
      baby.root.scale.setScalar(RIDE);
      baby.play('Ride', { speed: 0.3 });
      egg.root.visible = false;
      const from = by(at, yaw, -7, 30, -46),
        to = by(at, yaw, -0.6, 4.4, -12.5),
        p = V();
      let roared = false;
      zone.nest.direct((dt, M, t) => {
        const k = ease.out(Math.min(1, t / 2.9));
        zone.nest.steer(M, p.lerpVectors(from, to, k), dt, 9);
        M.root.rotation.set(0.12, yaw, 0);
        if (t < 2.5) M.play('Fly');
        else if (!roared) {
          roared = true;
          M.play('Roar', { loop: false });
          G.audio.play('warden_roar', { volume: 1, pitch: 1.3 });
          if (!calmMotion()) G.gfx.shake(0.45, 1.6);
        }
      });
      return (t, dt) => {
        ride(P, baby, dt);
        look(by(at, yaw, 1.5, 0.75, 5.6 - t * 0.12), by(at, yaw, 0, 3.1, -3), 54);
      };
    },
  },
  {
    text: 'The biggest dragon in the sky thinks you stole her baby. | *Run!*',
    stay: 5,
    play({ at, yaw, P, baby, zone, look }) {
      const from = by(at, yaw, 0, 0, -9),
        to = by(at, yaw, 0, 0, 5),
        p = V(),
        q = V();
      let shots = 0;
      P.pose = 'Running_A';
      zone.nest.direct((dt, M, t) => {
        M.root.position.copy(by(P.position, yaw, -0.8, 5.2 + t * 0.9, -13 + t * 1.8));
        M.root.rotation.set(0.16, yaw, Math.sin(t * 1.3) * 0.12);
        if (t < 0.9) M.play('Fly');
        else if (M.name !== 'Fire' && !shots) M.play('Fire', { loop: false, onEnd: () => M.play('Fly') });
      });
      return (t, dt) => {
        P.teleport(p.lerpVectors(from, to, Math.min(1, t / 4.4)), yaw);
        if (t > 4.3) P.pose = 'Idle';
        ride(P, baby, dt);
        if (t > 1.7 + shots * 0.24 && shots < 8) {
          q.copy(by(P.position, yaw, shots % 2 ? 2.6 : -2.8, 0.1, -2.4));
          G.vfx.burst('ember', q, { scale: 1.3 });
          if (!(shots % 3)) G.audio.play('ember', { volume: 0.7 });
          shots++;
        }
        look(by(P.position, yaw, 2.2, 1.5, 6.2), by(P.position, yaw, -0.3, 2.9, -3), 56);
      };
    },
  },
];
/** Toast holds on to the top of the helmet */
function ride(P, baby, dt) {
  const head = P.char.head;
  head.updateWorldMatrix(true, false);
  head.localToWorld(baby.root.position.set(0, TOP, -0.08));
  baby.root.rotation.y = P.yaw;
  baby.update(dt);
}

/** Sets the first picture at once. Resolves when the last scene is over or skipped. */
export function runIntro(ui) {
  return new Promise(done => {
    const zone = G.zone,
      P = G.player,
      start = zone.spawns.village_start,
      at = start.pos.clone(),
      yaw = START_YAW,
      egg = new Egg({ size: 0.46 }),
      baby = createActor('baby_dragon'),
      w = {
        zone,
        P,
        at,
        yaw,
        egg,
        baby,
        look: (pos, look, fov) => {
          P.shot({ pos, look, fov, dur: 0 });
          P.rig.update(0);
        },
      };
    for (const o of [egg, baby]) {
      o.root.visible = false;
      o.root.traverse(m => (m.userData.noCollide = true));
      zone.root.add(o.root);
    }
    const cap = h('div.icap'),
      pips = h('div.ipips', ...SCENES.map(() => h('u'))),
      veil = h('div.iveil'),
      el = h(
        'div.intro',
        veil,
        cap,
        h(
          'div.ibar',
          pips,
          h('div.ihint', { html: `${gl('confirm')}` }),
          h('button.iskip', {
            onclick: e => {
              e.stopPropagation();
              end();
            },
            html: `Skip ${gl('cancel')}`,
          }),
        ),
      );
    let i = -1,
      t = 0,
      each = null,
      gone = false;
    const people = zone.entities.list.filter(e => e.kind === 'npc');
    const sleep = on => {
      for (const e of people) {
        e.hidden = on;
        e.root.visible = !on;
      }
    };
    G.mode = 'cutscene';
    P.setControl(false);
    ui.setHudVisible(false);
    sleep(true);
    const end = () => {
      if (gone) return;
      gone = true;
      G.audio.play('ui_confirm');
      zone.nest.direct(null);
      egg.dispose();
      baby.root.removeFromParent();
      baby.dispose();
      sleep(false);
      P.pose = null;
      P.teleport(at, yaw);
      // straight to the face that is about to speak, so the game never shows a picture between the two
      P.shot({ ...firstShot(at), dur: 0 });
      P.rig.update(0);
      el.classList.add('done');
      ui.pop(L, { gone: 600 });
      done();
    };
    const next = () => {
      if (gone) return;
      if (++i >= SCENES.length) return end();
      t = 0;
      const s = SCENES[i];
      veil.classList.remove('go');
      void veil.offsetWidth;
      veil.classList.add('go');
      each = s.play(w);
      each(0, 0);
      cap.innerHTML = `<p>${mark(s.text)}</p>`;
      pips.childNodes.forEach((u, k) => u.classList.toggle('a', k <= i));
    };
    el.addEventListener('click', () => {
      if (t > 0.5) next();
    });
    const nav = new Nav(el, { onCancel: end, onMenu: end });
    nav.first = () => {
      if (t > 0.5) next();
    };
    const L = ui.push(el, { nav });
    L.tick = dt => {
      t += dt;
      if (!gone) {
        each?.(t, dt);
        egg.update(dt);
      }
      if (t > SCENES[Math.min(i, SCENES.length - 1)].stay) next();
    };
    next();
  });
}
/** Bram stands with his back to the village, so that she can come over the roofs behind him */
const START_YAW = 0;
/** Bram with Toast on his head, and the village behind them */
export const firstShot = p => ({ pos: p.clone().add(V(1.7, 1.9, 4.2)), look: p.clone().add(V(-0.3, 1.6, 0)), fov: 42 });
