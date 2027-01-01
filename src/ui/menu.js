// OWNER: UI/story team. Pause menu. Tabs: party, gear, chimes, items, quests, map, settings, save.
import { G, clamp } from '../core/ctx.js';
import { h, gl, hint, fmt, Nav, choiceRow, sliderRow, esc } from './dom.js';
import { icon, art } from './icons.js';
import { Turntable, portraitEl } from './stage.js';
import * as P from '../data/party.js';
import { QUESTS, QUEST_ORDER, FAVOURS, objective } from '../data/quests.js';
import { save } from '../data/state.js';
import { drawMap } from './map.js';
import * as S from '../data/strays.js';
import { VOWS, VOW_LEVELS, reached, takeVow, waiting } from '../data/vows.js';
import { ENEMIES } from '../data/encounters.js';
import { strayEl } from './stage.js';
const TABS = [
  ['party', 'Party', 'party'],
  ['gear', 'Gear', 'gear'],
  ['chimes', 'Chimes', 'chime'],
  ['items', 'Items', 'items'],
  ['strays', 'Strays', 'bell'],
  ['quests', 'Quests', 'quest'],
  ['map', 'Map', 'map'],
  ['settings', 'Settings', 'settings'],
  ['save', 'Save', 'save'],
];
const STATS = ['str', 'mag', 'def', 'spr', 'spd'];
const STAT_ICON = { str: 'sword', mag: 'chime', def: 'gear', spr: 'bell', spd: 'run' };
let turn = null;
const table = () => (turn ??= new Turntable(460, 600));
export const clock = s => {
  s = Math.floor(s || 0);
  const a = Math.floor(s / 3600),
    b = Math.floor(s / 60) % 60;
  return (a ? a + ' h ' : '') + String(b).padStart(a ? 2 : 1, '0') + ' min';
};
const pct = v => Math.round(v * 100) + '%';
export const statText = (k, v) =>
  (v > 0 ? '+' : '') + (k === 'crit' || k === 'res' ? pct(v) : v) + ' ' + (P.STAT_NAMES?.[k] ?? k);
export const statLine = o =>
  Object.entries(o ?? {})
    .map(([k, v]) => `<span>${statText(k, v)}</span>`)
    .join('');

export function runMenu(ui, tab = 'party') {
  return new Promise(done => new Menu(ui, tab, done));
}
class Menu {
  constructor(ui, tab, done) {
    this.ui = ui;
    this.done = done;
    this.prev = G.mode;
    G.mode = 'menu';
    G.input.freePointer();
    G.audio.play('ui_open');
    G.audio.duck?.(true);
    ui.hud.dim(true);
    this.hero = 0;
    this.tabs = h(
      'nav.mtabs',
      { role: 'tablist' },
      h('span.mq', { html: gl('prev') }),
      ...TABS.map(([id, label, ic]) => {
        const b = h('button.mtab', {
          nav: true,
          onclick: () => this.open(id),
          html: `${icon(ic)}<span>${label}</span>`,
          'aria-label': label,
        });
        b._id = id;
        b._lr = d => {
          this.step(d);
          this.nav.focus(this.tabs.querySelector('.sel'), true);
        };
        return b;
      }),
      h('span.mq', { html: gl('next') }),
    );
    this.body = h('section.mbody');
    this.hints = h('div.mhints');
    this.info = h('div.minfo');
    this.el = h(
      'div.menu',
      h('div.mshade'),
      h(
        'div.mframe',
        h(
          'header.mhead',
          this.tabs,
          h('button.mclose', { onclick: () => this.close(), html: icon('cross'), 'aria-label': 'Close' }),
        ),
        this.body,
        h('footer.mfoot', this.hints, this.info),
      ),
    );
    this.nav = new Nav(this.el, {
      onCancel: () => this.back(),
      onMenu: () => this.close(),
      onTab: d => this.step(d),
      onMove: e => {
        e._desc !== undefined && this.descEl && (this.descEl.textContent = e._desc ?? '');
      },
    });
    this.L = ui.push(this.el, { nav: this.nav });
    this.L.tick = dt => this.tick?.(dt);
    this.open(tab, true);
  }
  get P() {
    return G.state.party;
  }
  get m() {
    return this.P[(this.hero = clamp(this.hero, 0, this.P.length - 1))];
  }
  step(d) {
    const i = TABS.findIndex(t => t[0] === this.tab);
    this.open(TABS[(i + d + TABS.length) % TABS.length][0]);
  }
  open(id, quiet) {
    this.sub = null;
    this.nav.root = this.el;
    this.tab = id;
    if (!quiet) G.audio.play('ui_move', { pitch: 1.3 });
    for (const b of this.tabs.querySelectorAll('.mtab')) b.classList.toggle('sel', b._id === id);
    this.tick = null;
    this.descEl = null;
    this.render();
    const f =
      this.body.querySelector('[data-first]') ??
      this.body.querySelector('[data-nav]') ??
      this.tabs.querySelector('.sel');
    this.nav.first();
    this.nav.cur?.classList.remove('on');
    this.nav.cur = null;
    if (f) {
      this.nav.cur = f;
      f.classList.add('on');
      this.nav.onMove(f);
      f._focus?.();
    }
  }
  render() {
    this.body.replaceChildren();
    this.body.dataset.tab = this.tab;
    this.foot();
    this[this.tab]();
    this.body.classList.remove('enter');
    void this.body.offsetWidth;
    this.body.classList.add('enter');
  }
  foot(
    list = [
      ['confirm', 'Select'],
      ['cancel', 'Back'],
    ],
  ) {
    this.hints.innerHTML = list.map(x => hint(...x)).join('');
    this.info.innerHTML = `<span class="place">${esc(G.zone?.title ?? '')}</span><span>${clock(G.state.playtime)}</span><span class="gl2">${icon('glint')}<b>${fmt(G.state.glints)}</b></span>`;
  }
  back() {
    if (this.sub) {
      const s = this.sub;
      this.sub = null;
      s();
      G.audio.play('ui_cancel');
      return;
    }
    this.close();
  }
  close(silent) {
    if (this.closed) return;
    this.closed = true;
    if (!silent) G.audio.play('ui_close');
    G.audio.duck?.(false);
    this.ui.pop(this.L);
    G.mode = this.prev;
    this.ui.hud.dim(false);
    this.ui.hud.dirty = true;
    this.ui.hud.wake();
    this.done();
  }
  /** hero selector column used by three tabs */
  heroes(pick) {
    return h(
      'div.mheroes',
      ...this.P.map((m, i) => {
        const s = P.memberStats(m),
          H = P.HEROES[m.id],
          e = h(
            'button.mhero' + (i === this.hero ? '.sel' : ''),
            { nav: true, style: { '--hero': H.color }, onclick: () => pick(i) },
            h('div.hface', portraitEl(m.id)),
            h(
              'div.mhi',
              h('b', m.name),
              h('small', `Level ${m.level}`),
              h('div.bar.b1', h('i.hp', { style: `width:${(s.hp / s.hpMax) * 100}%` })),
              h('div.bar.b2', h('i.mp', { style: `width:${(s.mp / s.mpMax) * 100}%` })),
            ),
          );
        if (i === this.hero) e.dataset.first = '';
        e._focus = () => {
          if (this.live && i !== this.hero) pick(i, true);
        };
        return e;
      }),
    );
  }
  refocus(sel) {
    const e = this.body.querySelector(sel);
    this.nav.root = this.el;
    if (e) {
      this.nav.cur?.classList.remove('on');
      this.nav.cur = e;
      e.classList.add('on');
      this.nav.onMove(e);
    }
  }

  party() {
    this.live = true;
    const m = this.m;
    if (!m) return;
    const H = P.HEROES[m.id],
      s = P.memberStats(m),
      xp = P.xpProgress(m),
      sig = P.SIGNATURES?.[H.signature];
    const T = table();
    T.hero(m.id);
    this.tick = dt => T.update(dt);
    const max = Math.max(
      ...this.P.flatMap(x => {
        const q = P.memberStats(x);
        return STATS.map(k => q[k]);
      }),
      10,
    );
    this.body.append(
      this.heroes(i => {
        this.hero = i;
        this.render();
        this.refocus('.mhero.sel');
      }),
      h('div.mstage', { style: { '--hero': H.color } }, h('div.ped'), T.canvas),
      h(
        'div.mcard.metal',
        { style: { '--hero': H.color } },
        h('div.cap', h('h2', m.name), h('small', `${H.title}, level ${m.level}`)),
        h('p.desc', H.desc),
        h(
          'div.vit',
          h(
            'div',
            h('span', 'HP'),
            h('b', `${s.hp}`),
            h('em', `/ ${s.hpMax}`),
            h('div.bar.b1', h('i.hp', { style: `width:${(s.hp / s.hpMax) * 100}%` })),
          ),
          h(
            'div',
            h('span', 'MP'),
            h('b', `${s.mp}`),
            h('em', `/ ${s.mpMax}`),
            h('div.bar.b2', h('i.mp', { style: `width:${(s.mp / s.mpMax) * 100}%` })),
          ),
        ),
        h(
          'div.stats',
          ...STATS.map(k =>
            h(
              'div.st',
              h('i.si', { html: icon(STAT_ICON[k]) }),
              h('span', P.STAT_NAMES[k]),
              h('div.meter', h('i', { style: `width:${(s[k] / max) * 100}%` })),
              h('b', String(s[k])),
            ),
          ),
        ),
        sig
          ? h(
              'div.sig',
              h('i.si', { html: art(sig.icon) }),
              h('div', h('small', 'Resonance'), h('b', sig.name), h('p', sig.desc)),
            )
          : null,
        ...this.vows(m),
        h(
          'div.xp',
          h('span', xp.need ? `${fmt(xp.need - xp.into)} XP to level ${m.level + 1}` : 'Highest level'),
          h('div.bar.b3', h('i', { style: `width:${xp.frac * 100}%` })),
        ),
      ),
    );
  }

  /** two promises at each level that gives one; tap to take or change */
  vows(m) {
    const next = VOW_LEVELS.find(l => l > m.level),
      left = waiting(m);
    return [
      h('h3.vowh', left ? `Vows: ${left} to choose` : 'Vows'),
      ...reached(m).map(l =>
        h(
          'div.vows',
          ...VOWS[m.id][l].map((v, i) => {
            const on = m.vows?.[l] === i;
            return h(
              'button.vow',
              {
                nav: true,
                'data-vow': `${l}-${i}`,
                'aria-pressed': String(on),
                onclick: () => {
                  if (!takeVow(m, l, i)) return;
                  const s = P.memberStats(m);
                  m.hp = Math.min(m.hp, s.hpMax);
                  m.mp = Math.min(m.mp, s.mpMax);
                  G.audio.play('ui_confirm', { pitch: 1.2 });
                  const card = this.body.querySelector('.mcard').scrollTop;
                  this.render();
                  this.body.querySelector('.mcard').scrollTop = card;
                  this.refocus(`[data-vow="${l}-${i}"]`);
                },
              },
              h('b', v.name),
              h('p', v.desc),
              h('div.sl', { html: statLine(v.stats) }),
            );
          }),
        ),
      ),
      next ? h('p.vown', `${reached(m).length ? 'The next' : 'The first'} vow comes at level ${next}.`) : null,
    ];
  }

  gear() {
    this.live = true;
    const m = this.m,
      H = P.HEROES[m.id];
    const SL = [
      ['weapon', 'Weapon', 'sword'],
      ['armor', 'Armour', 'armor'],
      ['charm', 'Charm', 'charm'],
    ];
    const cmp = h('div.cmp'),
      list = h('div.mlist'),
      title = h('h3');
    let slot = this.slot ?? 'weapon';
    const compare = over => {
      const a = P.memberStats(m),
        b = over ? P.memberStats(m, { gear: over }) : a;
      const rows = [
        ['hpMax', 'HP'],
        ['mpMax', 'MP'],
        ...STATS.map(k => [k, P.STAT_NAMES[k]]),
        ['crit', 'Critical'],
        ['res', 'Resonance'],
      ];
      cmp.replaceChildren(
        ...rows.map(([k, n]) => {
          const p = k === 'crit' || k === 'res',
            d = b[k] - a[k],
            f = v => (p ? pct(v) : String(v));
          return h(
            'div.cr' + (Math.abs(d) < 0.001 ? '' : d > 0 ? '.up' : '.dn'),
            h('span', n),
            h('b', f(a[k])),
            h('i', { html: Math.abs(d) < 0.001 ? '' : icon('right') }),
            h('b.nw', Math.abs(d) < 0.001 ? '' : f(b[k])),
          );
        }),
      );
    };
    const slots = h(
      'div.gslots',
      ...SL.map(([id, n, ic]) => {
        const g = P.GEAR[m.gear[id]];
        const e = h(
          'button.gslot',
          {
            nav: true,
            'data-slot': id,
            onclick: () => {
              slot = this.slot = id;
              fill();
              enter();
            },
          },
          h('i.gi', { html: g ? art(g.icon) : icon(ic) }),
          h('div', h('small', n), h('b', g?.name ?? 'Nothing'), h('div.sl', { html: statLine(g?.stats) })),
        );
        e._focus = () => {
          if (this.sub) return;
          slot = this.slot = id;
          fill();
          compare();
          desc(g);
        };
        return e;
      }),
    );
    const dsc = h('p.gdesc'),
      desc = g => {
        dsc.textContent = g?.desc ?? 'An empty slot, and a draught.';
      };
    const fill = () => {
      title.textContent = SL.find(s => s[0] === slot)[1] + 's in the bag';
      if (slot === 'armor') title.textContent = 'Armour in the bag';
      const seen = {};
      for (const g of G.state.equipment) if (P.GEAR[g]?.slot === slot && P.canWear(m, g)) seen[g] = (seen[g] ?? 0) + 1;
      const ids = Object.keys(seen);
      list.replaceChildren(
        ...ids.map(id => {
          const g = P.GEAR[id],
            e = h(
              'button.li',
              {
                nav: true,
                onclick: () => {
                  P.equipGear(m, slot, id);
                  G.audio.play('ui_confirm', { pitch: 1.2 });
                  this.sub = null;
                  this.render();
                  this.refocus(`[data-slot=${slot}]`);
                  this.nav.cur?._focus?.();
                },
              },
              h('i.gi', { html: art(g.icon) }),
              h('div', h('b', g.name), h('div.sl', { html: statLine(g.stats) })),
              seen[id] > 1 ? h('span.ct', '\u00d7' + seen[id]) : null,
            );
          e._focus = () => {
            compare({ [slot]: id });
            desc(g);
          };
          return e;
        }),
        ...(m.gear[slot] && slot === 'charm'
          ? [
              (() => {
                const e = h(
                  'button.li.off',
                  {
                    nav: true,
                    onclick: () => {
                      P.equipGear(m, slot, null);
                      G.audio.play('ui_confirm', { pitch: 1.2 });
                      this.sub = null;
                      this.render();
                      this.refocus(`[data-slot=${slot}]`);
                    },
                  },
                  h('i.gi', { html: icon('cross') }),
                  h('div', h('b', 'Take it off')),
                );
                e._focus = () => {
                  compare({ [slot]: null });
                  desc(null);
                };
                return e;
              })(),
            ]
          : []),
      );
      if (!list.children.length)
        list.append(
          h(
            'p.none',
            slot === 'charm' ? 'No charms yet. Tobin sells a few, with stories attached.' : 'Nothing else that fits.',
          ),
        );
    };
    const enter = () => {
      const f = list.querySelector('[data-nav]');
      if (!f) {
        G.audio.play('ui_error');
        return;
      }
      G.audio.play('ui_confirm');
      this.sub = () => {
        this.nav.root = this.el;
        list.classList.remove('act');
        this.refocus(`[data-slot=${slot}]`);
        compare();
      };
      list.classList.add('act');
      this.nav.root = list;
      this.nav.first();
    };
    this.body.append(
      this.heroes(i => {
        this.hero = i;
        this.sub = null;
        this.render();
        this.refocus('.mhero.sel');
      }),
      h('div.gmid', { style: { '--hero': H.color } }, h('h3', `${m.name} wears`), slots, dsc),
      h('div.gright.metal', title, list, cmp),
    );
    fill();
    compare();
    desc(P.GEAR[m.gear[slot]]);
  }

  chimes() {
    this.live = true;
    const m = this.m,
      n = P.chimeSlots(m),
      H = P.HEROES[m.id];
    let slot = this.cslot ?? 0;
    if (slot >= n) slot = 0;
    const info = h('div.cinfo.metal'),
      list = h('div.clistg'),
      rack = h('div.rack', { style: { '--hero': H.color } });
    const worn = m.chimes.slice(0, n).map(P.chimeByUid),
      ids = () =>
        m.chimes
          .slice(0, n)
          .map(P.chimeByUid)
          .filter(Boolean)
          .map(c => c.id);
    const show = (c, preview) => {
      if (!c) {
        info.replaceChildren(
          h('h3', 'Empty socket'),
          h('p', 'Slot a Chime here to learn its spell. Some pairs ring true together, and teach a third.'),
        );
        return;
      }
      const d = P.CHIMES[c.id],
        r = P.chimeRank(c),
        next = P.RANK_AP[r];
      const owner = P.chimeOwner(c.uid);
      const pairs = Object.entries(P.HARMONIES).filter(([, x]) => x.of.includes(c.id));
      info.style.setProperty('--c', d.color);
      info.replaceChildren(
        ...[
          h(
            'div.cih',
            h('i.ci', { html: art(d.icon) }),
            h(
              'div',
              h('h3', d.name),
              h(
                'div.rk',
                ...[1, 2, 3].map(k => h('u' + (k <= r ? '.a' : ''))),
                h('small', next ? `${c.ap} / ${next} AP` : 'Mastered'),
              ),
            ),
          ),
          h('p', d.desc),
          h(
            'div.kv',
            h('span', 'Spell'),
            h('b', d.spell + (r > 1 ? `, ${d.peal}` : '')),
            h('span', 'Costs'),
            h('b', `${d.mp[r - 1]} MP`),
            d.power[r - 1] ? h('span', 'Power') : null,
            d.power[r - 1] ? h('b', String(d.power[r - 1])) : null,
            h('span', 'Wearer'),
            h(
              'b',
              Object.entries(d.bonus ?? {})
                .map(([k, v]) => statText(k, v))
                .join(', ') || 'No bonus',
            ),
          ),
          h('h4', 'Rings true with'),
          h(
            'div.pairs',
            ...pairs.map(([, x]) => {
              const o = x.of.find(k => k !== c.id),
                on = ids().includes(o) && (preview ? true : ids().includes(c.id));
              return h(
                'div.pair' + (on ? '.on' : ''),
                { style: { '--c': x.color } },
                h('i', { html: art(P.CHIMES[o].icon) }),
                h('div', h('b', x.name), h('small', on ? x.desc : `with ${P.CHIMES[o].name}`)),
              );
            }),
          ),
          owner && owner !== m ? h('p.own', `Worn by ${owner.name}. Taking it will swap.`) : null,
        ].filter(Boolean),
      );
    };
    // the rack: sockets hang from a brass yoke, strings light up between chimes that harmonise
    const W = 520,
      pos = [
        [120, 168],
        [400, 168],
        [260, 250],
      ];

    const link = (a, b) => {
      if (b >= n) return '';
      const A = worn[a]?.id,
        B = worn[b]?.id,
        H2 = A && B && Object.values(P.HARMONIES).find(x => x.of.includes(A) && x.of.includes(B) && A !== B);
      const [x1, y1] = pos[a],
        [x2, y2] = pos[b];
      return (
        `<path class="lk${H2 ? ' on' : ''}" style="--c:${H2?.color ?? '#33496b'}" d="M${x1} ${y1}Q${(x1 + x2) / 2} ${Math.max(y1, y2) + 34} ${x2} ${y2}"/>` +
        (H2
          ? `<g class="hn" transform="translate(${(x1 + x2) / 2} ${(y1 + y2) / 2 + (a === 0 && b === 1 ? 17 : 14)})"><rect x="-70" y="-14" width="140" height="28" rx="14"/><text y="5.500" fill="${H2.color}">${H2.name}</text></g>`
          : '')
      );
    };
    rack.innerHTML = `<svg class="yoke" viewBox="0 0 ${W} 330"><path d="M260 16C180 16 110 50 82 96M260 16C340 16 410 50 438 96" class="yk"/><path d="M82 96q-8 14 38 20M438 96q8 14-38 20" class="yk t"/><path d="M260 16V196" class="yk t${n < 3 ? ' dimm' : ''}"/><circle cx="260" cy="16" r="11" class="yb"/><circle cx="82" cy="96" r="6" class="yb"/><circle cx="438" cy="96" r="6" class="yb"/>${link(0, 1)}${link(0, 2)}${link(1, 2)}</svg>`;
    [0, 1, 2].forEach(i => {
      const c = worn[i],
        d = c && P.CHIMES[c.id],
        locked = i >= n;
      const e = h(
        'button.sock' + (locked ? '.locked' : c ? '.full' : ''),
        {
          nav: !locked,
          'data-sock': i,
          style: {
            left: (pos[i][0] / W) * 100 + '%',
            top: (pos[i][1] / 330) * 100 + '%',
            '--c': d?.color ?? '#5fe3e0',
          },
          onclick: () => {
            if (locked) return;
            slot = this.cslot = i;
            enter();
          },
          'aria-label': d?.name ?? 'Empty socket',
        },
        h('i', { html: locked ? icon('lock') : d ? art(d.icon) : icon('chime') }),
        h('b', locked ? 'Level 5' : (d?.name.replace(' Chime', '') ?? 'Empty')),
      );
      e._focus = () => {
        if (this.sub) return;
        slot = this.cslot = i;
        show(c);
      };
      rack.append(e);
    });
    const all = [...G.state.chimes].sort((a, b) => a.id.localeCompare(b.id) || b.ap - a.ap);
    list.append(
      ...all.map(c => {
        const d = P.CHIMES[c.id],
          o = P.chimeOwner(c.uid),
          e = h(
            'button.cm' + (o === m ? '.mine' : ''),
            {
              nav: true,
              style: { '--c': d.color },
              onclick: () => {
                if (!this.sub) {
                  slot = this.cslot ?? 0;
                }
                P.equipChime(m, slot, m.chimes[slot] === c.uid ? null : c.uid);
                G.audio.play('ui_confirm', { pitch: 1.35 });
                this.sub = null;
                this.render();
                this.refocus(`[data-sock="${slot}"]`);
                this.nav.cur?._focus?.();
              },
            },
            h('i', { html: art(d.icon) }),
            h('div', h('b', d.spell), h('div.rk', ...[1, 2, 3].map(k => h('u' + (k <= P.chimeRank(c) ? '.a' : ''))))),
            o ? h('span.who', portraitEl(o.id)) : null,
          );
        e._focus = () => show(c, true);
        return e;
      }),
    );
    const enter = () => {
      if (!all.length) {
        G.audio.play('ui_error');
        return;
      }
      G.audio.play('ui_confirm');
      rack.querySelector(`[data-sock="${slot}"]`).classList.add('tgt');
      this.sub = () => {
        rack.querySelector('.tgt')?.classList.remove('tgt');
        list.classList.remove('act');
        this.refocus(`[data-sock="${slot}"]`);
        show(worn[slot]);
      };
      list.classList.add('act');
      this.nav.root = list;
      const cur = all.findIndex(c => c.uid === m.chimes[slot]);
      this.nav.first();
      if (cur >= 0) this.nav.focus(list.children[cur], true);
    };
    this.body.append(
      this.heroes(i => {
        this.hero = i;
        this.render();
        this.refocus('.mhero.sel');
      }),
      h('div.cmid', rack, h('h3', 'All Chimes'), list),
      info,
    );
    show(worn[slot]);
  }

  strays() {
    this.live = false;
    const info = h('div.sinfo.metal'),
      grid = h('div.strays'),
      have = G.state.strays.length;
    const show = id => {
      this.stray = id;
      const d = ENEMIES[id],
        s = S.kept(id),
        known = s || S.met(id),
        pal = s && S.companion() === s,
        gift = S.STRAYS[id].gift;
      info.classList.toggle('un', !known);
      const next = s && s.level < P.MAX_LEVEL ? P.xpFor(s.level + 1) - s.xp : 0;
      info.replaceChildren(
        ...[
          strayEl(id),
          h('h2', known ? d.name : 'Not met yet'),
          h('p', s ? S.STRAYS[id].note : known ? d.desc : 'Something is out there. You have not seen it.'),
          h(
            'div.kv',
            ...(s
              ? [
                  h('span', 'Level'),
                  h('b', [s.level, S.stageName(s.level), S.nextStage(s.level)].filter(Boolean).join(', ')),
                  next ? h('span', 'Next') : null,
                  next ? h('b', `${next} XP`) : null,
                  h('span', 'Gift'),
                  h('b', gift.name),
                  h('span'),
                  h('small', S.giftText(id)),
                ]
              : [h('span', 'Home'), h('b', S.STRAYS[id].home)]
            ).filter(Boolean),
          ),
          s
            ? h(
                'button.btn' + (pal ? '' : '.main'),
                {
                  nav: true,
                  onclick: () => {
                    G.audio.play('ui_confirm', { pitch: 1.2 });
                    S.walkWith(pal ? null : s.uid);
                    this.render();
                    this.refocus(`[data-stray=${id}]`);
                  },
                },
                pal ? 'Let it rest' : 'Walk with me',
              )
            : null,
        ].filter(Boolean),
      );
    };
    grid.append(
      ...S.STRAY_IDS.map((id, i) => {
        const s = S.kept(id),
          known = s || S.met(id),
          c = P.ELEMENTS[S.STRAYS[id].gift.element]?.color ?? '#8be28f';
        const e = h(
          'button.strayc' + (s ? '' : '.un') + (s && S.companion() === s ? '.with' : ''),
          {
            nav: true,
            'data-stray': id,
            style: { '--c': c },
            onclick: () => {
              show(id);
              G.audio.play('ui_move');
            },
          },
          strayEl(id),
          h('b', known ? ENEMIES[id].name : '?'),
          h('small', s ? `Level ${s.level}` : known ? 'Seen' : 'Unknown'),
        );
        if (id === this.stray || (!this.stray && !i)) e.dataset.first = '';
        e._focus = () => show(id);
        return e;
      }),
    );
    this.body.append(h('div.scol', h('h3', `Strays: ${have} of ${S.STRAY_IDS.length}`), grid), info);
    show(this.stray ?? S.STRAY_IDS[0]);
  }

  items() {
    this.live = false;
    const its = Object.entries(G.state.items).filter(([k, n]) => n > 0 && P.ITEMS[k]);
    const det = h('div.idet.metal'),
      list = h('div.mlist');
    const who = h('div.iwho');
    let cur = this.item ?? its[0]?.[0];
    const show = id => {
      cur = this.item = id;
      const d = P.ITEMS[id];
      det.style.setProperty('--c', d.color);
      det.replaceChildren(
        h('i.big', { html: art(d.icon) }),
        h('h2', d.name),
        h('p', d.desc),
        h(
          'small.use',
          d.use === 'key' ? 'A key. It knows its door.' : d.use === 'battle' ? 'Only in battle.' : 'Use it on:',
        ),
        d.use === 'both' ? who : h('span'),
      );
      drawWho();
    };
    const drawWho = () =>
      who.replaceChildren(
        ...this.P.map((m, i) => {
          const s = P.memberStats(m),
            e = h(
              'button.mhero.sm',
              { nav: true, 'data-who': i, style: { '--hero': P.HEROES[m.id].color }, onclick: () => use(m, i) },
              h('div.hface', portraitEl(m.id)),
              h('div.mhi', h('b', m.name), h('small', `${s.hp}/${s.hpMax} HP`), h('small', `${s.mp}/${s.mpMax} MP`)),
            );
          return e;
        }),
      );
    const use = (m, i) => {
      if (!P.useItem(cur, m)) {
        G.audio.play('ui_error');
        const e = who.children[i];
        e?.classList.remove('nope');
        void e?.offsetWidth;
        e?.classList.add('nope');
        return;
      }
      G.audio.play('mend');
      if (!(G.state.items[cur] > 0)) {
        this.sub = null;
        this.item = undefined;
        this.nav.root = this.el;
        this.open('items', true);
        return;
      }
      drawWho();
      const row = list.querySelector(`[data-it=${cur}] .ct`);
      if (row) row.textContent = '\u00d7' + G.state.items[cur];
      if (this.sub) {
        this.nav.root = who;
        this.nav.focus(who.children[i], true);
        who.children[i].classList.add('hit');
      }
    };
    list.append(
      ...its.map(([id, n]) => {
        const d = P.ITEMS[id],
          e = h(
            'button.li',
            {
              nav: true,
              'data-it': id,
              style: { '--c': d.color },
              onclick: () => {
                show(id);
                if (d.use !== 'both') {
                  G.audio.play('ui_error');
                  return;
                }
                G.audio.play('ui_confirm');
                this.sub = () => {
                  who.classList.remove('act');
                  this.refocus(`[data-it=${id}]`);
                };
                who.classList.add('act');
                this.nav.root = who;
                this.nav.first();
              },
            },
            h('i.gi', { html: art(d.icon) }),
            h('div', h('b', d.name)),
            h('span.ct', '\u00d7' + n),
          );
        if (id === cur) e.dataset.first = '';
        e._focus = () => {
          if (!this.sub) show(id);
        };
        return e;
      }),
    );
    if (!its.length) {
      this.body.append(h('p.none.wide', 'The bag is empty, apart from some string.'));
      return;
    }
    this.body.append(h('div.icol', h('h3', 'In the bag'), list), det);
    show(P.ITEMS[cur] && G.state.items[cur] > 0 ? cur : its[0][0]);
  }

  quests() {
    this.live = false;
    const now = QUEST_ORDER.indexOf(G.state.quest),
      o = objective();
    const det = h('div.qdet.metal');
    const show = id => {
      const q = QUESTS[id],
        i = QUEST_ORDER.indexOf(id),
        cur = i === now;
      det.replaceChildren(
        h('small', cur ? 'Current' : 'Done'),
        h('h2', q.title),
        h('p', q.summary),
        h(
          'div.goals',
          ...q.goals.map((g, k) => {
            const done = !cur || (g.done ? g.done() : false),
              act = cur && k === o.index;
            return !done && !act
              ? null
              : h('div.goal' + (done ? '.done' : ''), h('i', { html: icon(done ? 'check' : 'diamond') }), g.text);
          }),
        ),
      );
    };
    const favs = FAVOURS.map(f => [f, f.step()]).filter(x => x[1]);
    const li = [
      ...QUEST_ORDER.slice(0, now + 1)
        .reverse()
        .map(id => {
          const c = id === G.state.quest,
            e = h(
              'button.li.q' + (c ? '.cur' : '.past'),
              { nav: true, onclick: () => {} },
              h('i.gi', { html: icon(c ? 'bell' : 'check') }),
              h('div', h('b', QUESTS[id].title)),
            );
          e._focus = () => show(id);
          if (c) e.dataset.first = '';
          return e;
        }),
    ];
    const fl = favs.map(([f, s]) => {
      const e = h(
        'button.li.q' + (s.done ? '.past' : ''),
        { nav: true, onclick: () => {} },
        h('i.gi', {
          html: icon(s.done ? 'check' : f.id === 'feathers' ? 'feather' : f.id === 'soup' ? 'soup' : 'quest'),
        }),
        h('div', h('b', f.title), h('small', 'For ' + f.from)),
      );
      e._focus = () => det.replaceChildren(h('small', s.done ? 'Done' : 'Favour'), h('h2', f.title), h('p', s.text));
      return e;
    });
    this.body.append(
      h(
        'div.icol',
        h('h3', 'The watch'),
        h('div.mlist', ...li.slice(0, 1), ...li.slice(1)),
        fl.length ? h('h3', 'Favours') : null,
        h('div.mlist', ...fl),
      ),
      det,
    );
    show(G.state.quest);
    this.foot([['cancel', 'Back']]);
  }

  map() {
    this.live = false;
    const c = h('canvas.mapc', { width: 900, height: 620 }),
      wrap = h('div.mapw.metal', c);
    const o = objective();
    this.body.append(
      wrap,
      h(
        'div.mapside',
        h('h2', G.zone?.title ?? ''),
        h('p.mo', h('i', { html: icon('diamond') }), o?.text ?? ''),
        h(
          'div.legend',
          h('span', h('i.lme'), 'You'),
          h('span', h('i.lgo'), 'Goal'),
          h('span', h('i.lfo'), 'Someone to talk to'),
          h('span', h('i.lsv'), 'Standing bell'),
        ),
      ),
    );
    this.foot([['cancel', 'Back']]);
    let t = 0;
    const draw = () => drawMap(c, t);
    draw();
    this.tick = dt => {
      t += dt;
      if ((t * 20) % 1 < dt * 20) draw();
    };
  }

  settings() {
    this.live = false;
    this.descEl = h('p.sdesc');
    this.body.append(h('div.setw.metal', ...settingsRows(this.ui), this.descEl));
    this.foot([
      ['confirm', 'Change'],
      ['cancel', 'Back'],
    ]);
  }

  save() {
    this.live = false;
    const s = G.state,
      o = objective();
    const card = h(
      'div.savecard.metal',
      h('div.svh', ...this.P.map(m => h('div.hface', { style: { '--hero': P.HEROES[m.id].color } }, portraitEl(m.id)))),
      h('h2', G.zone?.title ?? ''),
      h('p', `${o?.title ?? ''}, level ${this.P[0]?.level ?? 1}, ${clock(s.playtime)}`),
    );
    const msg = h('p.smsg');
    this.body.append(
      h(
        'div.savew',
        card,
        h(
          'button.btn.main',
          {
            nav: true,
            onclick: () => {
              const ok = save(true);
              G.audio.play(ok ? 'save_bell' : 'ui_error');
              if (ok) this.ui.savedToast();
              msg.textContent = ok
                ? 'Saved. You will wake where you last entered or last rang a standing bell.'
                : 'This browser is not letting the game store a save.';
              card.classList.remove('pulse');
              void card.offsetWidth;
              card.classList.add('pulse');
            },
          },
          h('i', { html: icon('save') }),
          'Save game',
        ),
        h('button.btn', { nav: true, onclick: () => this.quit() }, 'Quit to title'),
        msg,
      ),
    );
    this.foot([
      ['confirm', 'Select'],
      ['cancel', 'Back'],
    ]);
  }
  async quit() {
    const c = await confirmBox(this.ui, 'Leave the island?', 'Anything since the last save will be forgotten.', [
      'Stay',
      'Save and quit',
      'Quit without saving',
    ]);
    if (c === 1) save(true);
    if (c === 1 || c === 2) {
      await G.gfx.cover('fade', 0.4);
      location.reload();
    }
  }
}
export function settingsRows(ui) {
  const g = k => () => G.state.settings[k],
    s = k => v => ui.setSetting(k, v);
  const full = () => !!document.fullscreenElement;
  return [
    sliderRow('Music', 0, 1, 0.05, g('music'), s('music'), pct, 'How loud the band is.'),
    sliderRow('Sound effects', 0, 1, 0.05, g('sfx'), s('sfx'), pct, 'Swords, springs, snails.'),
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
