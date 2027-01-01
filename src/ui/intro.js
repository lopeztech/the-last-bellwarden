// OWNER: UI/story team. The story before the game, told in the real village by the same Bram the player is about to be.
import * as THREE from 'three';
import { G, wait, tween, ease } from '../core/ctx.js';
import { calmMotion } from '../core/device.js';
import { chamferBox, halo, shaft } from '../actors/field/parts.js';
import { createActor } from '../actors/character.js';
import { LOOKS } from '../data/looks.js';
import { afterShot } from '../data/shots.js';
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

/** Each scene: the words, how long it stays, and what happens in the world.
 *  w: {zone, P, bell, pell, hammer, glide(from, to, seconds, fov), over(), now()}; now() is false once the next scene has begun */
export const SCENES = [
  {
    text: '\u201cBram? | _It knows my name._\u201d',
    stay: 7,
    play({ zone, P, bell, pell, hammer, glide }) {
      const y = zone.belfryY;
      P.teleport(V(bell.x + 1.9, y + 0.05, bell.z + 2.7), -Math.PI / 2);
      hammer(true);
      pell.rise(V(bell.x - 0.9, y + 0.7, bell.z + 3), 1.5, 9);
      zone.bell.call = 1;
      glide(
        [V(bell.x - 2.6, y + 1.2, bell.z + 9.5), V(bell.x - 0.6, y + 1.9, bell.z + 2)],
        [V(bell.x - 1.8, y + 1.5, bell.z + 8), V(bell.x - 0.6, y + 2.5, bell.z + 2)],
        8,
        40,
      );
      hum(bell, 0.5);
    },
  },
  {
    text: 'The Great Bell holds these islands *up.* | When its voice wears out, it takes a *person* to be the new one.',
    stay: 9,
    play({ zone, glide }) {
      glide([V(34, 15, 50), V(0, 13, -4)], [V(22, 18, 38), V(0, 17, -6)], 10, 42);
      zone.bell.call = 1;
    },
  },
  {
    text: 'Tonight it chose *Pell,* your little sister. | So you *broke it.*',
    stay: 8,
    play({ zone, P, bell, pell, hammer, glide, now }) {
      const y = zone.belfryY;
      P.teleport(V(bell.x + 1.9, y + 0.05, bell.z + 2.7), -Math.PI / 2 - 0.5);
      hammer(true);
      pell.rise(V(bell.x - 1.1, y + 2.1, bell.z + 2.8), 0.4, 4);
      zone.bell.call = 1;
      glide(
        [V(bell.x + 3.6, y + 1.7, bell.z + 10.6), V(bell.x + 0.3, y + 2.4, bell.z)],
        [V(bell.x + 2.9, y + 1.5, bell.z + 9), V(bell.x + 0.3, y + 2.2, bell.z)],
        8,
        44,
      );
      const swing = async () => {
        await wait(2.5);
        if (!now()) return;
        P.pose = '2H_Melee_Attack_Chop';
        await wait(0.72);
        if (!now()) return;
        zone.bell.call = 0;
        crack(zone, bell);
        pell.drop(y + 0.05);
      };
      swing();
    },
  },
  {
    text: 'Pell is safe. | But now nothing is holding your island *up.*',
    stay: 9,
    play({ zone, glide }) {
      zone.bell.call = 0;
      glide([V(46, 2, 64), V(4, 6, 4)], [V(50, 19, 66), V(2, 1, 4)], 10, 46); // the view climbs, so the island drops away under it
      zone.holdHour = 'morning';
      zone.dawn = 6;
      if (!calmMotion()) G.gfx.shake(0.12, 2.5);
      G.audio.play('crumble', { volume: 0.5, pitch: 0.6 });
    },
  },
];

function hum(bell, volume) {
  G.audio.play('bell_toll', { volume, pitch: 0.6 });
  G.vfx.burst('bellwave', bell, { scale: 2.2 });
}
/** Pell, who the bell is lifting off the floor. A figure of our own, because the one in the village walks about. */
function floating(zone, bell) {
  const a = createActor(LOOKS.pell.actor, LOOKS.pell.actorOpts),
    light = halo(0x8ff4ef, 4.2, 0.6),
    beam = shaft(0x8ff4ef, { r0: 1.5, r1: 0.8, height: 5, amount: 0, rays: 4 }),
    from = V(0, 0, 0);
  let up = 0,
    dur = 1,
    t = 0,
    fall = null;
  a.root.visible = false;
  zone.root.add(a.root, light, beam);
  return {
    rise(at, by, seconds) {
      from.copy(at);
      up = by;
      dur = seconds;
      t = 0;
      fall = null;
      a.root.visible = true;
      a.root.rotation.y = 0.35;
      a.play('Jump_Idle');
    },
    drop(y) {
      fall = { y, v: 0 };
    },
    update(dt) {
      a.update(dt);
      t += dt;
      const call = zone.bell.call ?? 0;
      const p = a.root.position;
      light.position.set(p.x, p.y + 0.8, p.z - 0.3);
      light.material.opacity = call * (0.5 + Math.sin(t * 2.4) * 0.14);
      light.visible = call > 0;
      beam.position.set(p.x, zone.belfryY, p.z);
      beam.amount = call * 1.3;
      if (fall) {
        fall.v += dt * 12;
        p.y = Math.max(fall.y, p.y - fall.v * dt);
        if (p.y === fall.y && a.currentName === 'Jump_Idle')
          a.play('Jump_Land', { loop: false, onEnd: () => a.play('Idle') });
      } else p.set(from.x, from.y + ease.inOut(Math.min(1, t / dur)) * up + Math.sin(t * 1.7) * 0.06, from.z);
    },
    remove() {
      a.root.removeFromParent();
      light.removeFromParent();
      beam.removeFromParent();
      light.material.dispose();
    },
  };
}
/** The frost hammer, in Bram's hand in place of the sword */
function frostHammer(P) {
  const g = new THREE.Group(),
    wood = new THREE.Mesh(
      chamferBox(0.09, 1.5, 0.09, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.9 }),
    ),
    head = new THREE.Mesh(
      chamferBox(0.42, 0.42, 0.78, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x77839a, roughness: 0.45, metalness: 0.5 }),
    );
  wood.position.y = 0.35;
  head.position.y = 1.05;
  g.add(wood, head);
  const arms = /1H_Sword|Badge_Shield/,
    had = Object.entries(P.char.parts).filter(([n, o]) => arms.test(n) && o.visible);
  return on => {
    if (on) P.char.handR?.add(g);
    else {
      g.removeFromParent();
      for (const m of [wood, head]) {
        m.geometry.dispose();
        m.material.dispose();
      }
    }
    for (const [, o] of had) o.visible = !on;
  };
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
        bell: zone.bell.pos.clone(),
        pell: floating(zone, zone.bell.pos),
        hammer: frostHammer(P),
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
    const away = on => {
      for (const e of people) {
        e.hidden = on;
        e.root.visible = !on;
      }
    };
    G.mode = 'cutscene';
    P.setControl(false);
    ui.setHudVisible(false);
    away(true);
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
      away(false);
      zone.bell.call = 0;
      w.pell.remove();
      w.hammer(false);
      P.pose = null;
      P.teleport(start.pos, start.yaw);
      // straight to where the opening scene begins, so the game never shows a picture between the two
      P.shot({ ...afterShot(start.pos), dur: 0 });
      P.rig.update(0);
      el.classList.add('done');
      ui.pop(L, { gone: 600 });
      done();
    };
    const next = () => {
      if (gone) return;
      if (++i >= SCENES.length) return end();
      t = 0;
      const s = SCENES[i],
        mine = i;
      P.pose = null;
      veil.classList.remove('go');
      void veil.offsetWidth;
      veil.classList.add('go');
      s.play({ ...w, now: () => !gone && i === mine });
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
      w.pell.update(dt);
      if (t > SCENES[Math.min(i, SCENES.length - 1)].stay) next();
    };
    next();
  });
}
