// The settings rows, the yes-or-no box and how a length of time is written. The title screen and the menu share them.
import { ADVENTURE } from '../adventure.js';
import { G } from '../core/ctx.js';
import { h, choiceRow, sliderRow } from './dom.js';

export const clock = s => {
  s = Math.floor(s || 0);
  const a = Math.floor(s / 3600),
    b = Math.floor(s / 60) % 60;
  return (a ? a + ' h ' : '') + String(b).padStart(a ? 2 : 1, '0') + ' min';
};
export const pct = v => Math.round(v * 100) + '%';

export function settingsRows(ui) {
  const g = k => () => G.state.settings[k],
    s = k => v => ui.setSetting(k, v);
  /** rows that only mean something in the adventure */
  const adventure = (...rows) => (ADVENTURE ? rows : []);
  const full = () => !!document.fullscreenElement;
  return [
    sliderRow('Music', 0, 1, 0.05, g('music'), s('music'), pct, 'How loud the band is.'),
    sliderRow('Sound effects', 0, 1, 0.05, g('sfx'), s('sfx'), pct, 'Swords, springs, snails.'),
    ...adventure(
      sliderRow('Camera speed', 0.3, 2.5, 0.1, g('sens'), s('sens'), v => v.toFixed(1), 'How fast the view turns.'),
      choiceRow(
        'Look up and down',
        [
          [false, 'Normal'],
          [true, 'Inverted'],
        ],
        g('invertY'),
        s('invertY'),
        'Inverted: pull back to look up.',
      ),
    ),
    choiceRow(
      'Shake and flashes',
      [
        ['full', 'Full'],
        ['calm', 'Calm'],
      ],
      () => G.state.settings.motion ?? 'full',
      s('motion'),
      'Calm stops the screen shaking and softens flashes.',
    ),
    choiceRow(
      'Graphics',
      [
        ['auto', 'Auto'],
        ['low', 'Low'],
        ['light', 'Light'],
        ['medium', 'Medium'],
        ['high', 'High'],
      ],
      () => G.state.settings.graphics ?? 'auto',
      s('graphics'),
      'Auto fits the game to this computer. Light suits thin laptops. Grass and light effects change most.',
    ),
    choiceRow(
      'Frame rate',
      [
        ['smooth', 'Smooth'],
        ['saver', 'Save battery'],
      ],
      () => G.state.settings.frames ?? 'smooth',
      s('frames'),
      'Save battery draws half as often. The game runs cooler and lasts longer away from a charger.',
    ),
    choiceRow(
      'Frame counter',
      [
        [false, 'Off'],
        [true, 'On'],
      ],
      () => !!G.state.settings.meter,
      s('meter'),
      'Shows at the top of the screen how smoothly the game is running.',
    ),
    choiceRow(
      'Text size',
      [
        ['usual', 'Usual'],
        ['large', 'Large'],
      ],
      () => G.state.settings.text ?? 'usual',
      s('text'),
      'Large makes every word on the screen bigger.',
    ),
    ...adventure(
      choiceRow(
        'Battle speed',
        [
          [0.75, 'Unhurried'],
          [1, 'Normal'],
          [1.35, 'Brisk'],
        ],
        g('battleSpeed'),
        s('battleSpeed'),
        'How quickly the charge gauges fill.',
      ),
      choiceRow(
        'Text speed',
        [
          [0.6, 'Slow'],
          [1, 'Normal'],
          [1.8, 'Fast'],
          [9, 'Instant'],
        ],
        () => G.state.settings.textSpeed ?? 1,
        s('textSpeed'),
        'How fast people talk.',
      ),
      choiceRow(
        'Guiding light',
        [
          [true, 'On'],
          [false, 'Off'],
        ],
        () => G.state.settings.guide ?? true,
        s('guide'),
        'A trail of light that leads to your goal: always at first, then only when you seem lost.',
      ),
    ),
    choiceRow(
      'Full screen',
      [
        [false, 'Off'],
        [true, 'On'],
      ],
      full,
      v => {
        try {
          const p = v ? document.documentElement.requestFullscreen?.() : document.exitFullscreen?.();
          p?.catch?.(() => ui.toast('Full screen is not available here', { icon: 'cross' }));
        } catch {}
      },
      'Fill the whole display.',
    ),
  ];
}
/** resolves to an index; cancel = 0 (the safe choice is always first) */
export function confirmBox(ui, title, text, labels) {
  return new Promise(r => {
    const el = h(
      'div.confirm',
      h(
        'div.cbox.metal',
        h('h2', title),
        h('p', text),
        h(
          'div.cbs',
          ...labels.map((l, i) => h('button.btn' + (i === 0 ? '.main' : ''), { nav: true, onclick: () => end(i) }, l)),
        ),
      ),
    );
    const end = i => {
      if (el._d) return;
      el._d = 1;
      G.audio.play(i ? 'ui_confirm' : 'ui_cancel');
      ui.pop(L);
      r(i);
    };
    const L = ui.push(el, { onCancel: () => end(0) });
    L.nav.first();
  });
}
