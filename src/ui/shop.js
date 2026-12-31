// OWNER: UI/story team. Tobin's counter: buy and sell, with opinions.
import { G } from '../core/ctx.js';
import { h, gl, hint, fmt, Nav } from './dom.js';
import { icon, art } from './icons.js';
import * as P from '../data/party.js';
import { addGlints, addItem, flag } from '../data/state.js';
import { Turntable, portraitEl } from './stage.js';
import { statLine } from './menu.js';
let turn = null;
/** what is on the shelf grows with the story */
function stock() {
  const s = [
    ['item', 'potion'],
    ['item', 'ether'],
    ['item', 'tonic'],
    ['item', 'bomb'],
    ['gear', 'copper_ring'],
    ['gear', 'heart_locket'],
    ['chime', 'frost'],
  ];
  if (flag('sable_joined'))
    s.push(
      ['item', 'hi_potion'],
      ['gear', 'oathkeeper'],
      ['gear', 'stormglass_staff'],
      ['gear', 'moonpicks'],
      ['gear', 'swift_bell'],
      ['chime', 'mend'],
    );
  if (flag('shard_sky'))
    s.push(
      ['gear', 'brass_mail'],
      ['gear', 'velvet_mantle'],
      ['gear', 'tuning_fork'],
      ['gear', 'lucky_tooth'],
      ['chime', 'volt'],
    );
  if (flag('windbell') || flag('shard_deep'))
    s.push(['gear', 'tollblade'], ['gear', 'choir_staff'], ['gear', 'widowthorns'], ['chime', 'quake']);
  const O = { item: 0, gear: 2, chime: 1 };
  return s.filter(([k, id]) => def(k, id)?.price).sort((a, b) => O[a[0]] - O[b[0]]);
}
const def = (k, id) => ({ item: P.ITEMS, gear: P.GEAR, chime: P.CHIMES })[k][id];
const SAY = {
  hello: ['Browse! Touch! Within reason!', 'Everything here was somebody\u2019s favourite.'],
  buy: [
    'Superb. I was about to raise the price.',
    'You won\u2019t regret it. Legally, you can\u2019t.',
    'I\u2019ll miss that one. I won\u2019t, but I\u2019ll say so.',
  ],
  poor: ['Ah. The eyes of a rich man. The pockets of a warden.', 'I do take glints. *Only* glints. More of them.'],
  sell: ['I\u2019ll find it a loving home. At a mark-up.', 'Sold! To me!'],
  many: ['A crowd of them! Admirable. Alarming.'],
  bye: ['Come back! Bring glints!'],
};
const pick = a => a[Math.floor(Math.random() * a.length)];
export function runShop(ui, id) {
  return new Promise(done => {
    const prev = G.mode;
    G.mode = 'menu';
    ui.hud.dim(true);
    G.audio.play('ui_open');
    turn ??= new Turntable(380, 460);
    turn.key = null;
    turn.hero('tobin');
    turn.frame(1.35, 5.2, 1.5);
    let mode = 'buy',
      cur = null;
    const quip = h('p.sq'),
      say = k => {
        quip.innerHTML = pick(SAY[k]).replace(/\*(.+?)\*/g, '<em>$1</em>');
        quip.classList.remove('go');
        void quip.offsetWidth;
        quip.classList.add('go');
        G.audio.play('blip', { pitch: 0.92, volume: 0.4 });
      };
    const purse = h('b'),
      list = h('div.mlist'),
      det = h('div.sdet.metal'),
      tabs = h('div.stabs', {
        html: `<button class="stab sel" data-m="buy">Buy</button><button class="stab" data-m="sell">Sell</button>`,
      });
    const el = h(
      'div.shop.menu',
      h('div.mshade'),
      h(
        'div.mframe',
        h(
          'header.mhead',
          h('h2.stitle', 'Tobin\u2019s Remarkable Goods'),
          h('div.purse', h('i', { html: icon('glint') }), purse),
          h('button.mclose', { onclick: () => close(), html: icon('cross'), 'aria-label': 'Close' }),
        ),
        h(
          'section.mbody.enter',
          { 'data-tab': 'shop' },
          h('div.skeep', turn.canvas, h('div.sbub.metal', quip)),
          h('div.scol', h('div.stw', { html: gl('prev') }, tabs, h('span', { html: gl('next') })), list),
          det,
        ),
        h('footer.mfoot', h('div.mhints', { html: hint('confirm', 'Trade') + hint('cancel', 'Leave') })),
      ),
    );
    const owned = (k, i) =>
      k === 'item'
        ? (G.state.items[i] ?? 0)
        : k === 'chime'
          ? G.state.chimes.filter(c => c.id === i).length
          : G.state.equipment.filter(g => g === i).length +
            G.state.party.filter(m => Object.values(m.gear).includes(i)).length;
    const show = (k, i, price) => {
      cur = [k, i];
      const d = def(k, i);
      det.style.setProperty('--c', d.color ?? '#e9b44c');
      const fits = k === 'gear' ? G.state.party.filter(m => P.canWear(m, i)) : [];
      det.replaceChildren(
        h('i.big', { html: art(d.icon) }),
        h(
          'small',
          k === 'item'
            ? 'Supplies'
            : k === 'chime'
              ? 'Chime'
              : { weapon: 'Weapon', armor: 'Armour', charm: 'Charm' }[d.slot],
        ),
        h('h2', d.name),
        h('p', d.desc),
        d.stats ? h('div.sl.c', { html: statLine(d.stats) }) : null,
        ...fits.map(m => {
          const a = P.memberStats(m),
            b = P.memberStats(m, { gear: { [d.slot]: i } });
          const ch = [
            ['str', 'Might'],
            ['mag', 'Magic'],
            ['def', 'Guard'],
            ['spr', 'Spirit'],
            ['spd', 'Speed'],
            ['hpMax', 'HP'],
            ['mpMax', 'MP'],
          ]
            .filter(([q]) => a[q] !== b[q])
            .slice(0, 3);
          return h(
            'div.fit',
            { style: { '--hero': P.HEROES[m.id].color } },
            h('div.hface', portraitEl(m.id)),
            h('b', m.name),
            m.gear[d.slot] === i
              ? h('em', 'Wearing it')
              : h(
                  'span',
                  ...ch.map(([q, n]) =>
                    h('u' + (b[q] > a[q] ? '.up' : '.dn'), `${n} ${b[q] > a[q] ? '+' : ''}${b[q] - a[q]}`),
                  ),
                ),
          );
        }),
        h('div.own2', `You have ${owned(k, i)}`),
      );
    };
    const row = (k, i, price, n) => {
      const d = def(k, i),
        e = h(
          'button.li' + (mode === 'buy' && G.state.glints < price ? '.poor' : ''),
          {
            nav: true,
            style: { '--c': d.color ?? '#e9b44c' },
            'data-k': k + i,
            onclick: () => (mode === 'buy' ? buy(k, i, price, e) : sell(k, i, price)),
          },
          h('i.gi', { html: art(d.icon) }),
          h('div', h('b', d.name)),
          n ? h('span.ct', '\u00d7' + n) : null,
          h('span.pr', { html: icon('glint') + `<b>${price}</b>` }),
        );
      e._focus = () => show(k, i, price);
      return e;
    };
    const draw = keep => {
      purse.textContent = fmt(G.state.glints);
      const rows =
        mode === 'buy'
          ? stock().map(([k, i]) => row(k, i, def(k, i).price))
          : [
              ...Object.entries(G.state.items)
                .filter(([i, n]) => n > 0 && P.ITEMS[i]?.price)
                .map(([i, n]) => row('item', i, Math.floor(P.ITEMS[i].price * 0.4), n)),
              ...[...new Set(G.state.equipment)]
                .filter(i => P.GEAR[i])
                .map(i =>
                  row(
                    'gear',
                    i,
                    Math.max(5, Math.floor(P.GEAR[i].price * 0.4)),
                    G.state.equipment.filter(g => g === i).length,
                  ),
                ),
            ];
      list.replaceChildren(...(rows.length ? rows : [h('p.none', 'Nothing Tobin would admit to wanting.')]));
      const t = keep && list.querySelector(`[data-k="${keep}"]`);
      nav.cur = null;
      if (t) {
        nav.cur = t;
        t.classList.add('on');
        show(...cur);
      } else nav.first(list.querySelector('[data-nav]') ? '.mlist [data-nav]' : undefined);
    };
    const buy = (k, i, price, e) => {
      if (G.state.glints < price) {
        G.audio.play('ui_error');
        e.classList.remove('nope');
        void e.offsetWidth;
        e.classList.add('nope');
        say('poor');
        return;
      }
      addGlints(-price);
      if (k === 'item') addItem(i);
      else if (k === 'chime') P.giveChime(i);
      else P.giveGear(i);
      G.audio.play('coin_spend');
      say(k === 'item' && owned(k, i) > 9 ? 'many' : 'buy');
      turn.actor?.play('Cheer', { loop: false, onEnd: () => turn.actor?.play('Idle') });
      draw(k + i);
    };
    const sell = (k, i, price) => {
      if (k === 'item') addItem(i, -1);
      else G.state.equipment.splice(G.state.equipment.indexOf(i), 1);
      addGlints(price);
      G.audio.play('coin_spend', { pitch: 0.85 });
      say('sell');
      draw(k + i);
    };
    const setMode = m => {
      if (mode === m) return;
      mode = m;
      for (const b of tabs.children) b.classList.toggle('sel', b.dataset.m === m);
      G.audio.play('ui_move', { pitch: 1.3 });
      draw();
    };
    tabs.addEventListener('click', e => {
      const m = e.target.dataset?.m;
      if (m) setMode(m);
    });
    let gone = false;
    const close = () => {
      if (gone) return;
      gone = true;
      G.audio.play('ui_close');
      ui.pop(L);
      G.mode = prev;
      if (!ui.held) ui.hud.dim(false);
      done();
    };
    const nav = new Nav(el, { onCancel: close, onMenu: close, onTab: () => setMode(mode === 'buy' ? 'sell' : 'buy') });
    const L = ui.push(el, { nav });
    L.tick = dt => turn.update(dt);
    draw();
    say('hello');
  });
}
