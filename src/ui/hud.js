// OWNER: UI/story team. In-field HUD: party, glints, objective with needle, prompt, zone cards, toasts, banter, saved mark. Quiet when nothing changes.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { h, glyph, fmt, esc } from './dom.js';
import { icon, art } from './icons.js';
import { objective, goalPos, QUESTS } from '../data/quests.js';
import { memberStats, HEROES, ITEMS } from '../data/party.js';
import { portraitEl } from './stage.js';
import { CAST, parseLine, BANTER } from '../data/story.js';
import { flag, setFlag } from '../data/state.js';
const _v = new THREE.Vector3(),
  _f = new THREE.Vector3();
const EDGE = { x: 0.8, y: 0.62 }; // how far out the goal's mark may go, clear of the corners
export class Hud {
  constructor(ui) {
    this.ui = ui;
    this.vis = false;
    this.calm = 0;
    this.cards = new Map();
    this.shownGl = 0;
    this.gT = 0;
    this.last = new THREE.Vector3();
    this.party = h('div.hparty');
    this.num = h('b', '0');
    this.plus = h('i.plus');
    this.gl = h('div.hglint', { html: `<span class="gem">${icon('glint')}</span>` }, this.num, this.plus);
    this.needle = h('i.needle', { html: icon('needle') });
    this.dist = h('span.dist');
    this.oTitle = h('b.ot');
    this.oText = h('span.otx');
    this.obj = h('div.hobj', h('div.ncol', this.needle, this.dist), h('div.ocol', this.oTitle, this.oText));
    this.mark = h(
      'div.hmark',
      {
        html: '<svg viewBox="0 0 24 30"><path d="M12 1l9 11-9 17L3 12z" fill="#0d1b2e" stroke="#5fe3e0" stroke-width="2"/><path d="M12 7l4.500 5.500L12 21l-4.500-8.500z" fill="#5fe3e0"/></svg>',
      },
      (this.markN = h('b')),
      (this.markD = h('span')),
    );
    this.pr = h('div.hprompt');
    this.toasts = h('div.htoasts');
    this.card = h('div.zcard');
    this.goal = h('div.gcard', { role: 'status' });
    this.saved = h('div.hsaved', { html: `${icon('bell')}<span>Saved</span>` });
    this.bark = h('div.hbark');
    this.menuBtn = h('button.hmenu', { onclick: () => ui.openMenu(), html: icon('settings'), 'aria-label': 'Menu' });
    this.el = h('div.hud', this.party, this.gl, this.obj, this.mark, this.pr, this.bark, this.menuBtn);
    this.top = h('div.htop', this.toasts, this.card, this.goal, this.saved);
    ui.root.append(this.el, this.top);
    const b = G.bus,
      wake = () => {
        this.dirty = true;
        this.wake();
      };
    b.on('party', wake);
    b.on('item', wake);
    b.on('glints', d => {
      this.addT = 0.9;
      this.pend = (this.pend ?? 0) + d.n;
      this.wake();
      if (d.n > 0) {
        this.plus.textContent = '+' + this.pend;
        this.plus.classList.remove('go');
        void this.plus.offsetWidth;
        this.plus.classList.add('go');
      } else this.plus.textContent = '';
    });
    b.on('quest', id => {
      this.wake();
      this.drawObj(true);
      if (QUESTS[id] && G.mode !== 'title' && !flag('finished')) this.goalCard();
    });
    b.on('flag', () => {
      this.objDirty = true;
    });
    b.on('item', () => {
      this.objDirty = true;
    });
    b.on('zone', () => {
      this.dirty = true;
      this.shownGl = G.state.glints;
      this.drawObj();
      this.wake();
      this.barkT = 9;
    });
    b.on('saved', () => this.savedMark());
  }
  setVisible(v) {
    this.vis = v;
    if (!v) this.card.classList.remove('go');
    if (!v) this.goal.classList.remove('go');
    this.el.classList.toggle('show', v);
    if (v) {
      this.dirty = true;
      this.objDirty = true;
      this.wake();
    } else this.prompt(null);
  }
  dim(v) {
    this.el.classList.toggle('dim', v);
  }
  wake() {
    this.calm = 0;
    this.el.classList.remove('calm');
  }
  drawParty() {
    this.dirty = false;
    const P = G.state.party;
    const ids = P.map(m => m.id).join();
    if (this.ids !== ids) {
      this.ids = ids;
      this.cards.clear();
      this.party.replaceChildren(
        ...P.map(m => {
          const hp = h('i.hp'),
            lag = h('i.lag'),
            mp = h('i.mp'),
            n = h('b.hpn'),
            e = h(
              'div.hcard',
              { style: { '--hero': HEROES[m.id]?.color ?? CAST[m.id]?.color } },
              h('div.hface', portraitEl(m.id)),
              h(
                'div.hbars',
                h('div.hnm', m.name ?? CAST[m.id]?.name, n),
                h('div.bar.b1', lag, hp),
                h('div.bar.b2', mp),
              ),
            );
          this.cards.set(m.id, { e, hp, lag, mp, n });
          return e;
        }),
      );
    }
    for (const m of P) {
      const c = this.cards.get(m.id),
        s = memberStats(m);
      const f = clamp(s.hp / (s.hpMax || 1)),
        g = clamp(s.mp / (s.mpMax || 1));
      c.hp.style.width = c.lag.style.width = f * 100 + '%';
      c.mp.style.width = g * 100 + '%';
      c.n.textContent = Math.round(s.hp ?? 0);
      c.e.classList.toggle('low', f < 0.3);
      c.e.classList.toggle('ko', m.hp <= 0);
      this.low = P.some(x => x.hp < memberStats(x).hpMax * 0.3);
    }
  }
  drawObj(fresh) {
    this.objDirty = false;
    const o = objective();
    if (!o) {
      this.obj.hidden = true;
      return;
    }
    this.obj.hidden = false;
    const key = o.id + o.index;
    if (key === this.objKey) return;
    this.oTitle.textContent = o.title;
    this.oText.textContent = o.text;
    this.markN.textContent = o.goal.who ?? '';
    if (this.objKey) {
      this.obj.classList.remove('new');
      void this.obj.offsetWidth;
      this.obj.classList.add('new');
      this.wake();
    }
    this.objKey = key;
  }
  prompt(t) {
    if (t === this.prText && this.prDev === G.input?.device) return;
    this.prText = t;
    this.prDev = G.input?.device;
    if (!t) {
      this.pr.classList.remove('on');
      return;
    }
    const o = typeof t === 'object' ? t : { text: t };
    this.pr.innerHTML = `<span class="pg">${glyph(o.action ?? 'interact')}</span><b>${esc(o.text)}</b>`;
    this.pr.classList.add('on');
  }
  toast(text, { icon: ic, sub, kind = '' } = /** @type {any} */ ({})) {
    const svg = ITEMS[ic]
      ? art(ITEMS[ic].icon)
      : ({ chime: icon('chime'), gear: icon('gear') }[ic] ??
        icon(ic ?? { item: 'items', glint: 'glint', quest: 'quest', save: 'save', heal: 'heart' }[kind] ?? 'bell'));
    const same = [...this.toasts.children].find(e => e._k === text + sub && !e._out);
    if (same) {
      same._n = (same._n ?? 1) + 1;
      same.querySelector('.tn').textContent = '\u00d7' + same._n;
      same._t = 3;
      return;
    }
    const e = h(
      'div.toast' + (kind ? '.k-' + kind : ''),
      h('span.ti', { html: svg }),
      h('span.tt', sub ? h('small', sub) : null, h('b', text)),
      h('span.tn'),
    );
    e._k = text + sub;
    e._t = 3.4;
    this.toasts.append(e);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
  }
  zoneCard(title, sub) {
    if (!title) return;
    this.cardT = 4.2;
    this.due = [title, sub];
    if (G.mode === 'field') this.#showCard();
  }
  /** What to do next, and why, in the middle of the screen. It waits until nobody is talking and the place's name has gone. */
  goalCard() {
    this.goalDue = true;
    this.goalT = 0;
  }
  #tellGoal(dt) {
    if (!this.goalDue) return;
    const on = this.goal.classList.contains('go');
    if (G.mode !== 'field' || G.flow.busy || this.due || !this.vis) {
      if (on) this.goal.classList.remove('go');
      return;
    }
    if (on) {
      if ((this.goalT -= dt) <= 0) {
        this.goalDue = false;
        this.goal.classList.remove('go');
      }
      return;
    }
    const o = objective();
    if (!o) return;
    this.goalT = 6.5;
    this.goal.replaceChildren(h('small', 'Your goal'), h('b', o.text), h('p', QUESTS[o.id].summary));
    void this.goal.offsetWidth;
    this.goal.classList.add('go');
    G.audio.play('quest', { volume: 0.6 });
  }
  /** The place's name never lies over people talking: it waits, or comes back if they cut in early */
  #minding(dt) {
    if (!this.due) return;
    const on = this.card.classList.contains('go');
    if (G.mode !== 'field') {
      if (on) this.card.classList.remove('go');
    } else if (!on) this.#showCard();
    else if ((this.cardT -= dt) <= 1.2) this.due = null;
  }
  #showCard() {
    const [title, sub] = this.due;
    this.cardT = 4.2;
    this.card.replaceChildren(
      h('div.zt', {
        html: [...title].map((c, i) => `<span style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</span>`).join(''),
      }),
      h('div.zr', {
        html: '<svg viewBox="0 0 400 14"><path d="M0 7h168M232 7h168" stroke="currentColor"/><path d="M200 1l7 6-7 6-7-6z" fill="currentColor"/><path d="M180 7l4-3 4 3-4 3zM220 7l-4-3-4 3 4 3z" fill="currentColor"/></svg>',
      }),
      h(
        'div.zs',
        sub ??
          {
            overworld: 'The last island still ringing. Until last night',
            undercroft: 'Where the first wardens sleep. Mostly',
          }[G.zone?.id] ??
          '',
      ),
    );
    this.card.classList.remove('go');
    void this.card.offsetWidth;
    this.card.classList.add('go');
  }
  savedMark() {
    this.saved.classList.remove('go');
    void this.saved.offsetWidth;
    this.saved.classList.add('go');
  }
  // ---- banter
  updateBark(dt) {
    if (this.bk) {
      const b = this.bk;
      if (G.mode !== 'field') {
        if (G.mode === 'battle' || G.mode === 'transition') this.endBark();
        return;
      }
      b.t -= dt;
      if (b.t <= 0) {
        if (++b.i >= b.lines.length) return this.endBark();
        this.barkLine();
      }
      return;
    }
    if (G.mode !== 'field' || !this.vis) return;
    this.barkT = (this.barkT ?? 8) - dt;
    if (this.barkT > 0) return;
    this.barkT = 3;
    const b = BANTER.find(b => !flag(b.id) && b.when());
    if (!b) {
      this.barkT = 5;
      return;
    }
    setFlag(b.id);
    this.bk = { lines: b.lines.map(parseLine), i: 0, t: 0 };
    this.barkLine();
  }
  barkLine() {
    const l = this.bk.lines[this.bk.i],
      C = CAST[l.who];
    const txt = l.text.replace(/\|/g, '').replace(/[*_~]([^*_~]+)[*_~]/g, '<em>$1</em>');
    this.bk.t = 1.7 + l.text.length * 0.048;
    const e = h(
      'div.bk',
      { style: { '--voice': C.color } },
      portraitEl(l.who),
      h('div', h('small', C.name), h('p', { html: txt })),
    );
    this.bark.replaceChildren(e);
    this.bark.classList.add('on');
    G.audio.play('blip', { pitch: C.pitch, volume: 0.35 });
  }
  endBark() {
    this.bk = null;
    this.bark.classList.remove('on');
    this.barkT = 38;
  }
  update(dt) {
    this.#minding(dt);
    this.#tellGoal(dt);
    for (const e of [...this.toasts.children]) {
      e._t -= dt;
      if (e._t <= 0 && !e._out) {
        e._out = 1;
        e.classList.add('out');
        e._t = 0.4;
      } else if (e._t <= 0) e.remove();
    }
    if (!G.state?.party) return;
    if (this.shownGl !== G.state.glints) {
      this.gT -= dt;
      if (this.gT <= 0) {
        const d = G.state.glints - this.shownGl,
          s = Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) / 9));
        this.shownGl += s;
        this.num.textContent = fmt(this.shownGl);
        this.gT = 0.035;
        this.gl.classList.toggle('bump');
        if (d > 0) G.audio.play('glint', { volume: 0.12, pitch: 1 + (this.shownGl % 8) * 0.04 });
      }
    } else if (this.num._v !== this.shownGl) {
      this.num.textContent = fmt(this.shownGl);
      this.num._v = this.shownGl;
    }
    if (this.addT > 0) {
      this.addT -= dt;
      if (this.addT <= 0) this.pend = 0;
    }
    this.updateBark(dt);
    if (!this.vis || G.mode === 'battle') return;
    if (this.dirty) this.drawParty();
    if (this.objDirty) this.drawObj();
    if (this.prText && this.prDev !== G.input.device) {
      const t = this.prText;
      this.prText = null;
      this.prompt(t);
    }
    if (G.mode !== 'field' || !G.player) {
      this.mark.style.opacity = 0;
      return;
    }
    this.calm += dt;
    this.still = this.last.distanceToSquared(G.player.position) < 0.0004 ? (this.still ?? 0) + dt : 0;
    this.last.copy(G.player.position);
    if (this.still > 2.6) {
      this.calm = 0;
      this.el.classList.remove('calm');
    } else if (this.calm > 7 && !this.low) this.el.classList.add('calm');
    const g = goalPos(),
      cam = G.player.camera ?? G.camera;
    if (!g || !cam) {
      this.needle.hidden = true;
      this.dist.textContent = '';
      this.mark.style.opacity = 0;
      return;
    }
    this.needle.hidden = false;
    const p = G.player.position,
      dx = g.x - p.x,
      dz = g.z - p.z,
      d = Math.hypot(dx, dz, g.y - p.y);
    cam.getWorldDirection(_f);
    let a = Math.atan2(dx, dz) - Math.atan2(_f.x, _f.z);
    const deg = (-a * 180) / Math.PI;
    this.needle.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    const m = Math.round(d * 0.75);
    if (m !== this.lastM) {
      this.lastM = m;
      this.dist.textContent = m + ' m';
      this.markD.textContent = m + ' m';
    }
    _v.set(g.x, g.y + 3.4, g.z).project(cam);
    // off the screen, the mark waits at the edge nearest to it
    const behind = _v.z > 1;
    if (behind) _v.x = _v.x > 0 ? -2 : 2;
    const on = d > 5,
      // the top left corner holds the goal's words, with the party under them on a phone
      left = EDGE.x - (innerHeight < 600 ? 0.38 * clamp((_v.y + 0.3) / 0.15) : 0),
      top = EDGE.y - 0.17 * clamp(-_v.x / 0.1);
    _v.x = clamp(_v.x, -left, EDGE.x);
    _v.y = behind ? 0.1 : clamp(_v.y, -EDGE.y, top);
    const o = on ? (this.calm < 7 ? 1 : 0.7) : 0;
    if (this.mo !== o) this.mark.style.opacity = this.mo = o;
    if (on)
      this.mark.style.transform = `translate(${((_v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-_v.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`;
  }
}
