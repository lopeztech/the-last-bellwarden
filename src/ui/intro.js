// OWNER: UI/story team. The story before the game, told in the real village by the same Bram the player is about to be.
import * as THREE from 'three';
import { G, wait, tween, ease } from '../core/ctx.js';
import { calmMotion } from '../core/device.js';
import { halo } from '../actors/field/parts.js';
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

/** Each scene: the words, how long it stays, and what happens in the world. w: {zone, P, bed, bell, glide(from, to, seconds, fov)} */
export const SCENES = [
  {
    text: 'These islands *float.* | They are held up by one sound: a bell, rung every night at *midnight.*',
    stay: 9,
    play({ zone, bell, glide }) {
      glide([V(40, 17, 62), V(0, 11, 0)], [V(27, 20, 50), V(0, 14, -4)], 10, 42);
      toll(zone, bell, 0.8);
    },
  },
  {
    text: 'Ringing it is *your* job. | You are *Bram,* the last bell-ringer, and you have never missed a night.',
    stay: 9,
    play({ zone, P, bell, glide }) {
      P.teleport(V(bell.x + 1.2, zone.belfryY + 0.05, bell.z + 2.6), 0.5);
      glide(
        [V(bell.x + 5.4, zone.belfryY + 2.2, bell.z + 13), V(bell.x, zone.belfryY + 3.4, bell.z)],
        [V(bell.x + 3.4, zone.belfryY + 2, bell.z + 10.4), V(bell.x, zone.belfryY + 3, bell.z)],
        10,
        46,
      );
      toll(zone, bell, 0.7, 0.9);
    },
  },
  {
    text: 'Last night, on your way up, you sat down for a rest. | _Only for a moment._',
    stay: 8,
    play({ P, bed, glide }) {
      P.teleport(bed.pos, bed.yaw);
      P.pose = 'Lie_Idle';
      glide(
        [bed.pos.clone().add(V(-3.4, 2.5, -3.2)), bed.pos.clone().add(V(0, 0.5, 0))],
        [bed.pos.clone().add(V(-2.5, 1.8, -2.4)), bed.pos.clone().add(V(0, 0.5, 0))],
        9,
        40,
      );
    },
  },
  {
    text: 'Midnight came, and *nobody rang.* | The bell cracked. Two pieces of it flew away.',
    stay: 9,
    play({ zone, bed, bell, glide, over }) {
      glide(
        [bed.pos.clone().add(V(2.6, 1.3, 5.6)), V(0, 13, -7)],
        [bed.pos.clone().add(V(2.2, 1.2, 4.9)), V(0, 15, -7)],
        9,
        44,
      );
      wait(1.6).then(() => {
        if (over()) return;
        crack(zone, bell);
      });
    },
  },
  {
    text: 'Now your island is *sinking.* | Find the two pieces and ring the bell *before the next midnight.*',
    stay: 10,
    play({ zone, glide }) {
      glide([V(46, 2, 64), V(4, 6, 4)], [V(50, 19, 66), V(2, 1, 4)], 10, 46); // the view climbs, so the island drops away under it
      zone.holdHour = 'morning';
      zone.dawn = 6;
      if (!calmMotion()) G.gfx.shake(0.12, 2.5);
      G.audio.play('crumble', { volume: 0.5, pitch: 0.6 });
    },
  },
];

function toll(zone, bell, volume, pitch = 1) {
  zone.bell.swing = 0.3;
  G.audio.play('bell_toll', { volume, pitch });
  G.vfx.burst('bellwave', bell, { scale: 2.2 });
}
function crack(zone, bell) {
  zone.bell.crack.visible = true;
  zone.bell.group.rotation.y = 0;
  G.audio.play('bell_crack', { volume: 0.9 });
  if (!calmMotion()) {
    G.gfx.shake(0.4, 0.8);
    G.gfx.flash(0xc9fffb, 0.5, 0.35);
  }
  for (const [to, peak] of [
    [V(70, 60, -46), 16],
    [V(64, 6, 20), 26],
  ]) {
    const s = halo(0x8ff4ef, 3.4, 1),
      from = bell.clone();
    zone.root.add(s);
    tween(
      3,
      k => {
        s.position.lerpVectors(from, to, k);
        s.position.y += Math.sin(k * Math.PI) * peak;
        s.material.opacity = 1 - k ** 4;
      },
      ease.out,
    ).then(() => {
      s.removeFromParent();
      s.material.dispose();
    });
  }
}

/** Sets the first picture at once. Resolves when the last scene is over or skipped. */
export function runIntro(ui) {
  return new Promise(done => {
    const zone = G.zone,
      P = G.player,
      start = zone.spawns.village_start,
      w = {
        zone,
        P,
        bed: { pos: start.pos.clone(), yaw: start.yaw },
        bell: zone.bell.pos.clone(),
        over: () => gone,
        glide: ([p0, l0], [p1, l1], dur, fov) => {
          P.shot({ pos: p0, look: l0, fov, dur: 0 });
          P.rig.update(0);
          P.shot({ pos: p1, look: l1, fov, dur, ease: k => k, drift: false });
        },
      };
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
    zone.holdHour = 'night';
    zone.dawn = 0;
    zone.bell.crack.visible = false;
    zone.bell.group.rotation.y = Math.PI / 2; // its whole side, until it breaks
    const end = () => {
      if (gone) return;
      gone = true;
      G.audio.play('ui_confirm');
      zone.holdHour = null;
      zone.dawn = null;
      zone.bell.crack.visible = true;
      zone.bell.group.rotation.y = 0;
      zone.update(0);
      sleep(false);
      P.teleport(w.bed.pos, w.bed.yaw);
      P.pose = 'Lie_Idle'; // the opening scene wakes him
      // straight to the face that is about to wake up, so the game never shows a picture between the two
      P.shot({ ...wakeShot(w.bed.pos), dur: 0 });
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
      s.play(w);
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
      if (t > SCENES[Math.min(i, SCENES.length - 1)].stay) next();
    };
    next();
  });
}
/** Bram on the ground, seen from the tower side */
export const wakeShot = p => ({ pos: p.clone().add(V(-2.4, 1.7, -3)), look: p.clone().add(V(0.5, 0.7, 0)), fov: 42 });
