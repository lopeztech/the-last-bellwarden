// What the Tolling Road shows: the clock while running, and the card at the end.
import { G } from '../core/ctx.js';
import { h } from './dom.js';
import { clock } from '../world/road/run.js';

const MEDAL = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', finished: 'Finished' };
export class RunHud {
  constructor() {
    this.time = h('b');
    this.crates = h('span');
    this.el = h('div.runhud', this.time, this.crates);
    this.cry = h('div.runcry');
    G.ui.root.append(this.el, this.cry);
  }
  update(run) {
    this.el.classList.toggle('on', run.state === 'running' && G.mode === 'field');
    G.ui.root.classList.add('onroad');
    const t = clock(run.time),
      c = `${run.crates} crates`;
    if (t !== this.t) this.time.textContent = this.t = t;
    if (c !== this.c) this.crates.textContent = this.c = c;
  }
  /** A word of warning in the middle of the screen, for as long as it matters */
  warn(text) {
    this.cry.textContent = text;
    this.cry.classList.remove('on');
    void this.cry.offsetWidth;
    this.cry.classList.add('on');
  }
  dispose() {
    this.el.remove();
    this.cry.remove();
    G.ui.root.classList.remove('onroad');
  }
}
/** Resolves to 'again' or 'leave' */
export function runCard(r, { best, faster }) {
  return new Promise(done => {
    const prev = G.mode;
    G.mode = 'menu';
    G.input.freePointer();
    G.ui.hud.dim(true);
    const line = (k, v) => h('div', h('span', k), h('b', v));
    const el = h(
      'div.confirm',
      h(
        'div.cbox.metal.runcard',
        h(`div.medal.${r.medal}`, MEDAL[r.medal]),
        h('h2', faster ? 'Your best run' : 'The Tolling Road'),
        h(
          'div.runlines',
          line('Time', clock(r.time)),
          line('Best', clock(best.time)),
          line('Crates', `${r.crates} of ${r.of}`),
          line('Falls', String(r.falls)),
        ),
        h(
          'div.cbs',
          h('button.btn.main', { nav: true, onclick: () => end('again') }, 'Run it again'),
          h('button.btn', { nav: true, onclick: () => end('leave') }, 'Back to the meadow'),
        ),
      ),
    );
    let over = false;
    const end = v => {
      if (over) return;
      over = true;
      G.audio.play('ui_confirm');
      G.ui.pop(L);
      G.mode = prev;
      G.ui.hud.dim(false);
      done(v);
    };
    const L = G.ui.push(el, { onCancel: () => end('leave') });
    L.nav.first();
  });
}
