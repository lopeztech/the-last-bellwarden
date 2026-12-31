// OWNER: UI/story team. The hold-it-up moment: treasure, shards, new party members.
import { G } from '../core/ctx.js';
import { h, gl, Nav } from './dom.js';
import { Turntable } from './stage.js';
import { art } from './icons.js';
import { ITEMS, CHIMES, GEAR } from '../data/party.js';
let table = null,
  chain = Promise.resolve();
export function runItemGet(ui, o) {
  const p = chain.then(() => show(ui, o));
  chain = p.catch(e => console.error(e));
  return p;
}
/** {title, text, prop|shard|actor|chime|gear|item|icon, color, kind} */
function show(ui, o) {
  return new Promise(done => {
    const prev = G.mode;
    if (prev === 'field') G.mode = 'dialogue';
    G.input.freePointer();
    ui.hud.dim(true);
    ui.prompt(null);
    const color = o.color ?? CHIMES[o.chime]?.color ?? ITEMS[o.item]?.color ?? '#e9b44c';
    const def = CHIMES[o.chime] ?? GEAR[o.gear] ?? ITEMS[o.item];
    const pic = h('div.igpic');
    let live = null;
    table ??= new Turntable(520, 520);
    const hero = !!o.actor;
    if (o.actor) {
      table.hero(o.actor, 'Cheer');
      live = table;
    } else if (o.shard) {
      table.shard(o.color);
      live = table;
    } else if (o.chime || o.kind === 'chime') {
      table.crystal(color);
      live = table;
    } else if (o.prop && (typeof o.prop !== 'string' || G.assets.props.has(o.prop))) {
      table.prop(o.prop, { size: 1.8 });
      live = table;
    } else pic.innerHTML = art(o.icon ?? def?.icon ?? 'bell');
    if (live) pic.append(live.canvas);
    const big = o.shard || hero || o.big;
    const el = h(
      'div.itemget' + (hero ? '.hero' : '') + (big ? '.big' : ''),
      { style: { '--c': color } },
      h('div.rays', h('i'), h('i')),
      h(
        'div.igwrap',
        pic,
        h(
          'div.igtext',
          h('small', o.kind === 'join' ? 'Party' : o.shard ? 'Bell shard' : (o.kicker ?? 'Found')),
          h('h2', o.title ?? def?.name ?? ''),
          h('p', o.text ?? def?.desc ?? ''),
          h('div.igok', { html: gl('confirm') }),
        ),
      ),
    );
    G.audio.play(big ? 'levelup' : 'item_get');
    const close = () => {
      if (t < 0.7) return;
      G.audio.play('ui_confirm');
      ui.pop(L);
      if (G.mode === 'dialogue' && prev === 'field') G.mode = prev;
      if (!ui.box && !ui.held) ui.hud.dim(false);
      done();
    };
    let t = 0;
    el.addEventListener('click', close);
    const nav = new Nav(el, { onCancel: close, onMenu: close });
    nav.press = close;
    nav.first = close;
    const L = ui.push(el, { nav });
    L.tick = dt => {
      t += dt;
      live?.update(dt);
    };
  });
}
