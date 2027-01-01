// OWNER: UI/story team. The bell rings, the islands rise, the rope is handed over, credits.
import { LOOKS } from '../data/looks.js';
import * as THREE from 'three';
import { G, wait, tween, ease, lerp } from '../core/ctx.js';
import { h, hint, Nav } from './dom.js';
import { logo } from './logo.js';
import { Diorama } from './diorama.js';
const CREDITS = [
  ['The watch', 'Bram, who broke it', 'Odile Vantreaux, who wrote it up', 'Sable, who stayed'],
  ['Hearthmere', 'Maren, Tobin, Pell, Isolde, Gruff and Wick', 'and the first warden, relieved at last'],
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
    odile: d.add('mage', 3.4, 0.3, Math.PI + 0.1),
    bram: d.add('knight', 5.6, 0.1, Math.PI + 0.02, { at: 0.5 }),
    sable: d.add('rogue', 7.7, 0.6, Math.PI - 0.15, { at: 0.9 }),
    pell: d.add(LOOKS.pell.actor, 2.2, 1, Math.PI - 0.3, { at: 0.7, ...LOOKS.pell.actorOpts }),
    maren: d.add(LOOKS.maren.actor, 0.6, 1.4, Math.PI - 0.5, { at: 0.3, ...LOOKS.maren.actorOpts }),
  };
  const from = { p: new THREE.Vector3(9.5, 3.2, 11), l: new THREE.Vector3(5.8, 4.2, -3) },
    look = from.l.clone();
  let swing = 0,
    target = null,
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
    swing = Math.max(0, swing - dt * 0.045);
    d.hang.rotation.x = Math.sin(d.t * 1.7) * swing * 0.42;
    d.bell.userData.clapper.rotation.x = -Math.sin(d.t * 1.7 + 0.5) * swing * 0.7;
  };
  G.ui.scene(0.001);
  await G.gfx.uncover('fade', 1);
  const crack = d.bell.userData.crack,
    bellPos = new THREE.Vector3();
  d.gantry.updateWorldMatrix(true, true);
  d.bell.getWorldPosition(bellPos);
  bellPos.y += 1.6;
  const toll = async (n, vol) => {
    swing = 1;
    d.t = Math.PI / 2 / 1.7;
    G.audio.play('great_bell', { volume: vol });
    G.vfx.burst('bellwave', bellPos, { scale: 2.4 + n });
    G.gfx.shake(0.25 + n * 0.12, 0.9);
    G.gfx.flash(0xffe7b0, 0.5, 0.3 + n * 0.1);
    tween(1.4, k => {
      veil.style.opacity = (1 - k) * (0.2 + n * 0.12);
    });
  };
  for (const a of [cast.bram, cast.odile, cast.sable]) a.play('Interact', { loop: false, onEnd: () => a.play('Idle') });
  await wait(0.7);
  await toll(0, 0.8);
  await wait(2.6);
  shot([2, 7, 21], [5, 4, -14], 9);
  G.gfx.setPreset('ending', 7);
  tween(
    7,
    k => {
      d.murk.position.y = lerp(0, -26, k);
    },
    ease.inOut,
  );
  tween(
    11,
    k => {
      d.islands.position.y = lerp(base - 16, base + 20, k);
    },
    ease.inOut,
  );
  await toll(1, 0.9);
  await wait(3.2);
  await toll(2, 1);
  tween(3, k => {
    crack.scale.setScalar(1);
    crack.material.opacity = 1 - k;
    crack.material.transparent = true;
    crack.visible = k < 1;
  });
  for (const a of [cast.bram, cast.sable]) a.play('Cheer', { loop: false, onEnd: () => a.play('Idle') });
  await wait(5);
  shot([9.2, 2.5, 8.6], [5.4, 1.6, -0.6], 3.5);
  for (const [a, y] of [
    [cast.bram, 0.35],
    [cast.odile, 0.75],
    [cast.sable, -0.55],
    [cast.maren, 1.1],
    [cast.pell, 0.9],
  ]) {
    const s = a.root.rotation.y;
    tween(
      0.9,
      k => {
        a.root.rotation.y = lerp(s, y, k);
      },
      ease.inOut,
    );
  }
  await wait(2.6);
  await say(
    'sable: That was on *two.*',
    'odile: It was. It will be in the report.',
    'bram: Is it a bad report?',
    'odile: \u201cStruck by five persons, out of time, in good tone.\u201d | I have never written \u201cgood tone\u201d before.',
  );
  await say('pell: It isn\u2019t saying my name any more.', 'bram: What is it saying?', 'pell: *Everybody\u2019s.*');
  await say(
    'maren: Listen to that. | Thirty-one years, and I never once heard it from the *outside.*',
    'bram: I should stay up. In case. | Somebody has to be here at midnight.',
  );
  {
    const s = cast.sable,
      x = s.root.position.x,
      z = s.root.position.z;
    s.play('Walking_A');
    await tween(1.1, k => {
      s.root.position.set(lerp(x, 6.75, k), d.ground(6.7, 0.2), lerp(z, 0.15, k));
    });
    s.play('Idle');
  }
  await say(
    'sable: Give me the rope.',
    'bram: You don\u2019t know the words.',
    'odile: I may have told her the words.',
    'sable: \u2026 | I have it. | *Go and sleep.*',
  );
  cast.bram.play('Sit_Floor_Down', { loop: false, onEnd: () => cast.bram.play('Sit_Floor_Idle') });
  await wait(2.4);
  shot([-6, 9, 26], [9, 5, -20], 26);
  // credits
  const roll = h(
      'div.croll',
      h('div.tlogo', { html: logo() }),
      ...CREDITS.flatMap(([t, ...n]) => [h('h3', t), ...n.map(x => h('p', x))]),
      h('p.last', 'Four hundred and twelve nights, and one good sleep.'),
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
