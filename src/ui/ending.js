// OWNER: UI/story team. Toast lights the nest, his mother comes home, the islands rise, and Leo has to let go. Then the credits.
import { LOOKS } from '../data/looks.js';
import * as THREE from 'three';
import { G, wait, tween, ease, lerp, smooth } from '../core/ctx.js';
import { h, hint, Nav } from './dom.js';
import { logo } from './logo.js';
import { Diorama } from './diorama.js';
const CREDITS = [
  ['The egg', 'Leo, who caught it', 'Odile Vantreaux, who wrote it up', 'Sable, who gave it back'],
  ['Hearthmere', 'Maren, Tobin, Pell, Isolde, Gruff and Wick', 'and the first warden, asleep at last'],
  ['The sky', 'Toast', 'and his mama'],
  ['Characters and kits', 'Kay Lousberg, KayKit (CC0)', 'Kenney (CC0)'],
  ['Built on', 'three.js', 'postprocessing and N8AO', 'three-mesh-bvh', 'meshoptimizer and glTF Transform'],
  ['Made with', 'Claude'],
];
const say = (...l) =>
  G.ui.dialogue(
    l.map(x => {
      const i = x.indexOf(': ');
      return { who: x.slice(0, i), text: x.slice(i + 2) };
    }),
  );
export async function runEnding(ui) {
  ui.setHudVisible(false);
  ui.letterbox(true);
  await G.gfx.cover('fade', 0.8);
  const d = new Diorama({ preset: 'boss', ending: true }),
    cam = d.cam,
    base = d.islands.position.y;
  d.held = true;
  d.show();
  const cast = {
    odile: d.add('mage', 2.9, 2.6, Math.PI - 0.5),
    bram: d.add('knight', 5, 2.9, Math.PI - 0.2, { at: 0.5 }),
    sable: d.add('rogue', 8.9, 2.9, Math.PI + 0.35, { at: 0.9 }),
    maren: d.add(LOOKS.maren.actor, 0.9, 1.5, Math.PI - 0.9, { at: 0.3, ...LOOKS.maren.actorOpts }),
    toast: d.add('baby_dragon', 6.7, 2.1, Math.PI, { growth: 1 }),
  };
  const mother = d.mother,
    seat = new THREE.Vector3(6.5, d.ground(6.5, -3.5) + 0.3, -4.6);
  cast.toast.root.scale.setScalar(0.8);
  mother.root.scale.setScalar(0.82);
  mother.root.position.set(-60, 60, -140);
  mother.play('Fly');
  const from = { p: new THREE.Vector3(10.4, 2.7, 10.4), l: new THREE.Vector3(5.8, 1.7, -1) },
    look = from.l.clone();
  let target = null,
    ct = 0,
    dur = 1,
    a0 = null;
  const shot = (p, l, t) => {
    a0 = { p: cam.position.clone(), l: look.clone() };
    target = { p: new THREE.Vector3(...p), l: new THREE.Vector3(...l) };
    ct = 0;
    dur = t;
  };
  cam.position.copy(from.p);
  const veil = h('div.endv');
  ui.root.append(veil);
  ui.scene = dt => {
    d.update(dt);
    const pt = innerWidth / innerHeight < 1.1;
    cam.aspect = innerWidth / innerHeight;
    cam.fov = pt ? 58 : 40;
    cam.updateProjectionMatrix();
    if (target) {
      ct = Math.min(1, ct + dt / dur);
      const k = ease.inOut(ct);
      cam.position.lerpVectors(a0.p, target.p, k);
      look.lerpVectors(a0.l, target.l, k);
    }
    cam.position.y += Math.sin(d.t * 0.5) * 0.002;
    cam.lookAt(look);
  };
  G.ui.scene(0.001);
  await G.gfx.uncover('fade', 1);
  const turn = (a, yaw, t = 0.8) => {
    const s = a.root.rotation.y,
      by = Math.atan2(Math.sin(yaw - s), Math.cos(yaw - s));
    return tween(t, k => (a.root.rotation.y = s + by * k), ease.inOut);
  };
  /** Toast goes somewhere by himself: a hop on his wings, and down */
  const flit = async (x, y, z, t, yaw) => {
    const T = cast.toast.root,
      p = T.position.clone(),
      to = new THREE.Vector3(x, y, z);
    cast.toast.play('Fly');
    T.rotation.y = Math.atan2(x - p.x, z - p.z);
    await tween(
      t,
      k => {
        T.position.lerpVectors(p, to, k);
        T.position.y += Math.sin(k * Math.PI) * 1.3;
      },
      ease.inOut,
    );
    cast.toast.play('Idle');
    await turn(cast.toast, yaw, 0.35);
  };
  // one breath, and the nest is alight
  await wait(0.5);
  cast.toast.play('Fire', { loop: false, onEnd: () => cast.toast.play('Idle') });
  await wait(0.5);
  const hearth = d.nest.root.position.clone().add(new THREE.Vector3(0, 1.2, 0));
  d.warm = 1;
  G.audio.play('dragon_fire', { volume: 1, pitch: 1.5 });
  G.audio.play('great_bell', { volume: 0.5, pitch: 0.7 });
  G.vfx.burst('ember', hearth, { scale: 2.6 });
  G.gfx.shake(0.3, 0.9);
  G.gfx.flash(0xffc070, 0.5, 0.45);
  for (const a of [cast.bram, cast.sable]) a.play('Cheer', { loop: false, onEnd: () => a.play('Idle') });
  await wait(2.2);
  // she sees it from the far side of the sky
  shot([1, 4.5, 17], [7, 8, -18], 3.5);
  G.gfx.setPreset('ending', 7);
  G.audio.play('dragon_roar', { volume: 0.5, pitch: 1.1 });
  const sky = mother.root.position.clone(),
    over = new THREE.Vector3(-14, 22, -50),
    at = new THREE.Vector3();
  const down = tween(6.5, k => {
    const e = 1 - (1 - k) ** 2;
    at.lerpVectors(sky, over, Math.min(1, e * 1.6)).lerp(seat, ease.inOut(Math.max(0, (e - 0.35) / 0.65)));
    const M = mother.root;
    if (k > 0.02) {
      // nose to where she is going, and round to face them all as she comes in
      const go = lerp(Math.atan2(at.x - M.position.x, at.z - M.position.z), -0.12, smooth(0.55, 0.92, k));
      M.rotation.y += (go - M.rotation.y) * 0.3;
    }
    M.position.copy(at);
    if (k > 0.94 && mother.name !== 'Idle') {
      mother.play('Idle');
      G.gfx.shake(0.5, 0.7);
      G.audio.play('land_heavy', { volume: 1, pitch: 0.6 });
    }
  });
  await wait(4.4);
  shot([-0.6, 2, 10.5], [6.2, 3.2, -2.5], 3);
  await down;
  tween(
    9,
    k => {
      d.murk.position.y = lerp(0, -26, k);
    },
    ease.inOut,
  );
  tween(
    12,
    k => {
      d.islands.position.y = lerp(base - 16, base + 20, k);
    },
    ease.inOut,
  );
  G.audio.play('groan', { volume: 0.5 });
  mother.gaze(0, -1.6);
  await wait(1.4);
  await say(
    'sable: That was on *two.*',
    'odile: It was. It will be in the report.',
    'bram: Hello. | He\u2019s all right. He\u2019s eaten two coals and a door, but he\u2019s all right.',
    'toast: \u2026Mama?',
    'bram: Yes. | *That\u2019s* your mama.',
  );
  await flit(6.1, d.ground(6.5, -3.5) + 1.5, -0.5, 1.2, Math.PI);
  G.audio.play('toast_cheep');
  cast.toast.play('Cheer', { loop: false, onEnd: () => cast.toast.play('Idle') });
  await wait(1);
  shot([8.6, 2.4, 9.6], [4.9, 1.5, 0], 3);
  await say(
    'bram: All that fire, and she never once hit us.',
    'maren: Dragons don\u2019t miss, love. | Not unless they mean to.',
    'bram: \u2026Right. | Well. That\u2019s that, then.',
  );
  // and back again, because he can
  await flit(5.9, d.ground(5.9, 1.7), 1.7, 1.1, -0.6);
  turn(cast.bram, Math.PI - 0.7);
  await say(
    'toast: Weo.',
    'bram: What?',
    'toast: *Weo!*',
    'sable: That\u2019s *you,* you lump.',
    'bram: \u2026I\u2019ve got something in my helmet.',
  );
  for (const [a, y] of [
    [cast.bram, 0.35],
    [cast.odile, 0.75],
    [cast.sable, -0.55],
    [cast.maren, 1.1],
  ])
    turn(a, y);
  shot([6.4, 2.3, 10.6], [5.4, 1.7, 0], 3);
  await wait(1);
  await say(
    'odile: \u201cOne egg, returned. Somewhat larger.\u201d | I have never closed a case before. It is quite *nice.*',
    'bram: I should stay up. In case he wakes. | Somebody ought to be here.',
  );
  {
    const s = cast.sable,
      x = s.root.position.x,
      z = s.root.position.z;
    s.play('Walking_A');
    s.root.rotation.y = -Math.PI / 2;
    await tween(1.1, k => {
      const x1 = lerp(x, 7.3, k),
        z1 = lerp(z, 3.1, k);
      s.root.position.set(x1, d.ground(x1, z1), z1);
    });
    s.play('Idle');
  }
  await say(
    'sable: Sit down.',
    'bram: I\u2019m not| tired.',
    'odile: It is an instruction. I have a form.',
    'sable: We\u2019re here. | *Go to sleep.*',
  );
  cast.bram.play('Sit_Floor_Down', { loop: false, onEnd: () => cast.bram.play('Sit_Floor_Idle') });
  await wait(2.4);
  cast.toast.play('Sleep');
  shot([-6, 9, 26], [9, 5, -20], 26);
  // credits
  const roll = h(
      'div.croll',
      h('div.tlogo', { html: logo() }),
      ...CREDITS.flatMap(([t, ...n]) => [h('h3', t), ...n.map(x => h('p', x))]),
      h('p.last', 'Toast visits whenever he likes. He likes Tuesdays, and every other day.'),
    ),
    el = h('div.cred', roll, h('div.cskip', { html: hint('confirm', 'Hold on, or skip') }));
  await new Promise(done => {
    let y = 0,
      gone = false;
    const end = () => {
      if (gone) return;
      gone = true;
      done();
    };
    const nav = new Nav(el, { onCancel: end, onMenu: end });
    nav.first = () => {};
    const L = ui.push(el, { nav });
    let armed = 0;
    requestAnimationFrame(() => el.classList.add('on'));
    el.classList.add('on');
    L.tick = dt => {
      armed += dt;
      y += dt * Math.max(44, innerHeight * 0.062);
      roll.style.transform = `translateY(${-y}px)`;
      if (armed > 2 && G.input.pressed('confirm')) end();
      if (y > roll.offsetHeight + innerHeight * 0.28) end();
    };
    ui.credits = L;
  });
  await tween(2, k => {
    veil.style.background = '#0a1322';
    veil.style.opacity = k;
  });
  ui.scene = null;
  veil.remove();
  d.dispose();
}
