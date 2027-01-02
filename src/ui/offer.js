// Shown where the free part ends. It says what is left, what it costs and that nothing else is for sale, and it takes no for an answer.
import { G } from '../core/ctx.js';
import { h } from './dom.js';
import { price, buy, restore } from '../core/edition.js';

const SAID = {
  waiting: 'The request has been sent. Come back here once it is approved.',
  failed: 'The store could not be reached. Nothing was paid. Try again in a while.',
  none: 'No earlier payment was found on this account.',
  cancelled: 'Nothing was paid.',
};

export const WORDS = {
  adventure: [
    'The way down',
    'This is where the free part ends. Below are the Undercroft, the Hollow Warden and the end of the story.',
    'One payment opens all of it, for good. There are no adverts and nothing else to buy. Your game carries on from here.',
  ],
  roads: [
    'The way up',
    'The first two roads are free. Above them are the Old Vault, the Night Storm, the dragon\u2019s nest where the story ends, and the High Pass beyond it.',
    'One payment opens every road at once, for good. There are no adverts and nothing else to buy. Toast keeps all he has learned.',
  ],
};

/** Resolves true once the rest of the game is the player's, false if they would rather not */
export function runOffer(ui, what = 'adventure') {
  const [title, where, terms] = WORDS[what];
  return new Promise(done => {
    const mode = G.mode;
    G.mode = 'menu';
    const said = h('p.cn', { role: 'status' }),
      buyB = h('button.btn.main', { nav: true, onclick: () => ask(buy) }, 'Asking the store\u2026');
    const buttons = [
      buyB,
      h('button.btn', { nav: true, onclick: () => ask(restore) }, 'I have paid before'),
      h('button.btn', { nav: true, onclick: () => end(false) }, 'Not now'),
    ];
    const el = h(
      'div.confirm',
      h('div.cbox.metal.offer', h('h2', title), h('p', where), h('p', terms), said, h('div.cbs', ...buttons)),
    );
    let busy = true,
      over = false;
    const free = yes => {
      busy = !yes;
      for (const b of buttons.slice(0, 2)) b.toggleAttribute('data-off', !yes);
    };
    const label = async () => {
      const p = await price();
      if (over) return;
      buyB.textContent = p ? `Open it for ${p}` : 'Try again';
      buyB._price = p;
      said.textContent = p ? '' : SAID.failed;
      free(true);
    };
    const ask = async what => {
      if (busy || over) return;
      free(false);
      said.textContent = '';
      if (what === buy && !buyB._price) return label();
      const r = await what();
      if (over) return;
      if (r === 'bought') return end(true);
      said.textContent = SAID[r];
      free(true);
    };
    const end = yes => {
      if (over) return;
      over = true;
      G.audio.play(yes ? 'ui_confirm' : 'ui_cancel');
      ui.pop(L);
      G.mode = mode;
      done(yes);
    };
    const L = ui.push(el, { onCancel: () => end(false) });
    L.nav.first();
    free(false);
    label();
  });
}
