// OWNER: UI/story team. Title screen, controls card, game over.
import { G } from '../core/ctx.js';
import { h, gl, hint, device } from './dom.js';
import { aboutCard } from './about.js';
import { logo } from './logo.js';
import { load, keepEarlier, earlier, bringBackEarlier } from '../data/state.js';
import { VERSION } from '../version.js';
import { QUESTS } from '../data/quests.js';
import { settingsRows, confirmBox, clock } from './settings.js';
import { ADVENTURE } from '../adventure.js';
import { Diorama } from './diorama.js';
export async function runTitle(ui) {
  ui.setHudVisible(false);
  // the running level keeps its own record, so without the adventure there is no game to continue
  const s = ADVENTURE ? load() : null,
    old = ADVENTURE ? earlier() : null;
  if (s?.settings) ui.applySettings({ ...s.settings, ...ui.readSettings() });
  let dio = null;
  try {
    dio = new Diorama({ preset: 'title' });
    dio.show();
    ui.scene = dt => dio.update(dt);
  } catch (e) {
    console.error('title scene', e);
  }
  const item = (label, sub, f, cls = '') =>
    h('button.titem' + cls, { nav: true, onclick: f }, h('i.pip'), h('span', label, sub ? h('small', sub) : null));
  const pick = await new Promise(done => {
    let gone = false;
    const end = async v => {
      if (gone) return;
      gone = true;
      G.audio.play('ui_confirm');
      el.classList.add('go');
      await G.gfx.cover('fade', 0.7);
      ui.pop(L, { gone: 10 });
      done(v);
    };
    const list = h(
      'div.tlist',
      item('Play', null, () => end('run'), '.trun'),
      ADVENTURE &&
        item('Adventure', 'The older, longer game', async () => {
          const v = await adventureCard(ui, s, old);
          if (v) end(v);
        }),
      // inside another site's page (itch.io shows games that way), an iPhone forgets what the game keeps once the browser closes
      !ADVENTURE &&
        window.top !== window &&
        item('Open on its own page', 'So your progress is kept', () =>
          window.open(location.href, '_blank', 'noopener'),
        ),
      h(
        'div.trow',
        item('Settings', null, () => settingsCard(ui)),
        item('About', null, () => aboutCard(ui)),
      ),
    );
    const el = h(
      'div.title',
      h('div.tshade'),
      h('div.tcol', h('div.tlogo', { html: logo() }), list),
      h('div.tfoot', {
        html: hint('confirm', 'Select') + `<span class="ver">${VERSION}</span>`,
      }),
    );
    const L = ui.push(el, {});
    L.nav.first();
  });
  ui.scene = null;
  dio?.dispose();
  return pick;
}
/** The adventure's own menu. Gives 'continue' or 'new', or null to stay on the title. */
function adventureCard(ui, s, old) {
  return new Promise(done => {
    const about = g => `${QUESTS[g.quest]?.title ?? ''}, ${clock(g.playtime)}`,
      place = { undercroft: 'The Undercroft', road: 'The Tolling Road' };
    const row = (label, sub, onclick) => h('button.btn', { nav: true, onclick }, label, sub ? h('small', sub) : null);
    const el = h(
      'div.confirm',
      h(
        'div.cbox.metal.advc',
        h('h2', 'Adventure'),
        h('p', 'Villages, a puzzle dungeon and battles. Hold a phone sideways for this one.'),
        h(
          'div.advs',
          s && row('Continue', `${place[s.zone] ?? 'Hearthmere'}, ${about(s)}`, () => end('continue')),
          row('New game', null, async () => {
            if (s) {
              const c = await confirmBox(
                ui,
                'Start again?',
                'Your current game will be set aside. You can bring it back from this screen.',
                ['Keep it', 'Start again'],
              );
              if (c !== 1) return;
              keepEarlier();
            }
            end('new');
          }),
          old &&
            row('Earlier game', about(old), async () => {
              const c = await confirmBox(
                ui,
                'Bring back the earlier game?',
                s
                  ? 'It will swap places with your current game. Neither is lost.'
                  : 'It will become your current game.',
                ['Not now', 'Bring it back'],
              );
              if (c === 1 && bringBackEarlier()) end('continue');
            }),
          row('Controls', null, () => controlsCard(ui)),
          row('Back', null, () => end(null)),
        ),
      ),
    );
    const end = v => {
      G.audio.play(v ? 'ui_confirm' : 'ui_cancel');
      ui.pop(L);
      done(v);
    };
    const L = ui.push(el, { onCancel: () => end(null) });
    L.nav.first();
  });
}
const ROWS = [
  ['move', 'Walk and run'],
  ['look', 'Look around'],
  ['turn', 'Turn the view without a mouse'],
  ['jump', 'Jump. Again in the air. Hold to glide, once you can'],
  ['attack', 'Swing your sword'],
  ['pound', 'In the air: drop like a bell'],
  ['dash', 'Dash'],
  ['interact', 'Talk, open, light, read'],
  ['lock', 'Keep an eye on a foe'],
  ['menu', 'Menu'],
];
/** With fingers there are no keys to name: say where to put them instead */
const HANDS = {
  move: ['Left', 'Slide to walk. Push past the ring to run'],
  look: ['Right', 'Drag to look around, even while holding Jump'],
  turn: null,
};
function controlsCard(ui) {
  return new Promise(done => {
    const touch = device() === 'touch';
    const row = ([a, t]) => {
      const hand = touch ? HANDS[a] : undefined;
      if (hand === null) return null;
      return hand
        ? h('div', h('span.cg', hand[0]), h('span', hand[1]))
        : h('div', h('span.cg', { html: gl(a) }), h('span', t));
    };
    const el = h(
      'div.confirm',
      h(
        'div.cbox.metal.ctl',
        h('h2', 'Controls'),
        h('div.crows', ...ROWS.map(row)),
        h('p.cn', 'A gamepad works too. The labels change when you pick one up.'),
        h('div.cbs', h('button.btn.main', { nav: true, onclick: () => end() }, 'Got it')),
      ),
    );
    const end = () => {
      G.audio.play('ui_cancel');
      ui.pop(L);
      done();
    };
    const L = ui.push(el, { onCancel: end });
    L.nav.first();
  });
}
function settingsCard(ui) {
  return new Promise(r => {
    const d = h('p.sdesc'),
      el = h(
        'div.confirm',
        h(
          'div.cbox.metal.stc',
          h('h2', 'Settings'),
          h('div', ...settingsRows(ui)),
          d,
          h('div.cbs', h('button.btn', { nav: true, onclick: () => end() }, 'Done')),
        ),
      );
    const end = () => {
      G.audio.play('ui_cancel');
      ui.pop(L);
      r();
    };
    const L = ui.push(el, {
      onCancel: end,
      onMove: e => {
        if (e._desc) d.textContent = e._desc;
      },
    });
    L.nav.first();
  });
}
export function runGameOver(ui) {
  return new Promise(done => {
    const prev = G.mode;
    G.mode = 'menu';
    G.audio.music('gameover');
    const el = h(
      'div.gameover',
      h(
        'div.gowrap',
        h('div.gobell', {
          html: '<svg viewBox="0 0 120 130"><path d="M60 8c-22 0-30 18-31 40-1 24-8 34-18 46h98c-10-12-17-22-18-46C90 26 82 8 60 8z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M62 10l-9 17 12 13-14 15 11 12-10 14 8 13" fill="none" stroke="#5fe3e0" stroke-width="2.500"/><circle cx="60" cy="108" r="8" fill="none" stroke="currentColor" stroke-width="3"/></svg>',
        }),
        h('h2', 'All quiet'),
        h('p', 'The party has fallen. Somewhere, very faintly, half a note is still going.'),
        h(
          'div.cbs',
          h('button.btn.main', { nav: true, onclick: () => end('retry') }, 'Get up again'),
          h('button.btn', { nav: true, onclick: () => end('title') }, 'Quit to title'),
        ),
      ),
    );
    const end = v => {
      if (el._d) return;
      el._d = 1;
      G.audio.play('ui_confirm');
      ui.pop(L, { gone: 700 });
      G.mode = prev === 'menu' ? 'field' : prev;
      done(v);
    };
    const L = ui.push(el);
    L.nav.first();
  });
}
