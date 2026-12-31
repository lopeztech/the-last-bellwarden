// Battle interface: command menus, party panel, foe plates, turn line, timing rings, numbers, captions, results. All DOM, one injected stylesheet.
import * as THREE from 'three';
import { G, clamp, wait } from '../core/ctx.js';
import { h, gl, fmt } from '../ui/dom.js';
import { CALL_TURNS, STRAYS, beats, canBefriend, giftText, strayName } from '../data/strays.js';
import { HEROES, ITEMS, ELEMENTS, SIGNATURES, CHIMES, STAT_NAMES, xpFor, MAX_LEVEL } from '../data/party.js';
import { icon, mark, statusIcon } from './icons.js';
if (!document.getElementById('battle-css'))
  document.head.append(
    Object.assign(document.createElement('link'), {
      id: 'battle-css',
      rel: 'stylesheet',
      href: new URL('./battle.css', import.meta.url).href,
    }),
  );
let portraitEl = null;
import('../ui/stage.js').then(
  m => {
    portraitEl = m.portraitEl ?? null;
  },
  () => {},
);
const face = id => {
  const e = h('span.bt-pic');
  try {
    const p = portraitEl?.(id);
    if (p) {
      e.append(p);
      return e;
    }
  } catch {}
  e.innerHTML = icon(id);
  return e;
};
const v = new THREE.Vector3(),
  sfx = (id, o) => G.audio.play(id, o),
  TARGET_NAME = { foe: 'One foe', foes: 'All foes', ally: 'One ally', allies: 'Whole party', random: 'Random foes' };
const GLINT =
  '<svg viewBox="0 0 24 24"><path d="M12 2l6 8-6 12L6 10z" fill="#ffd56b" stroke="#0a1626" stroke-width="1.5"/><path d="M6 10h12M12 2l-2 8 2 12 2-12z" stroke="#8f6224" fill="none"/></svg>';
const CURSOR =
  '<svg viewBox="0 0 40 46"><path d="M20 3c-7 0-8.500 5-9 11S9 24 4.500 30h31C31 24 29.500 20 29 14S27 3 20 3z" fill="#ffd77a" stroke="#0a1626" stroke-width="3"/><path d="M15 34h10l-5 9z" fill="#ff6b57" stroke="#0a1626" stroke-width="2.500" stroke-linejoin="round"/></svg>';
export class BattleUI {
  constructor() {
    this.el = h('div.bt', { hidden: true });
    this.shade = h('div.bt-shade');
    this.nums = h('div.bt-nums');
    this.plates = h('div.bt-plates');
    this.rings = h('div.bt-rings');
    this.order = h('div.bt-order');
    this.cap = h('div.bt-cap');
    this.say = h('div.bt-say');
    this.bossEl = h('div.bt-boss', { hidden: true });
    this.party = h('div.bt-party');
    this.cmd = h('div.bt-cmd');
    this.tip = h('div.bt-tip');
    this.big = h('div.bt-big');
    this.count = h('div.bt-count', { hidden: true });
    this.res = h('div.bt-res', { hidden: true });
    this.coach = h('div.bt-coach', { hidden: true });
    this.el.append(
      this.shade,
      this.plates,
      this.rings,
      this.nums,
      this.order,
      this.bossEl,
      this.cap,
      this.big,
      this.count,
      this.say,
      this.coach,
      this.party,
      this.tip,
      this.cmd,
      this.res,
    );
    (document.getElementById('ui') ?? document.body).append(this.el);
    this.el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') G.input.device = 'touch';
      if (e.target.closest('button,[data-foe]')) return;
      this.tap = true;
      this.#pickNear(e);
    });
    this.el.append(
      h('button.bt-back', {
        type: 'button',
        html: `${gl('cancel')}<span>Back</span>`,
        onclick: e => {
          e.stopPropagation();
          this.cancelMenu();
        },
      }),
    );
    this.live = [];
    this.ringList = [];
    this.stack = [];
    this.memo = {};
    this.cursors = [];
  }
  open(B) {
    this.B = B;
    this.el.hidden = false;
    this.el.className = 'bt';
    this.nums.replaceChildren();
    this.live.length = 0;
    this.rings.replaceChildren();
    this.ringList.length = 0;
    this.stack.length = 0;
    this.suspend(false);
    this.cmd.replaceChildren();
    this.res.hidden = true;
    this.res.replaceChildren();
    this.cap.className = 'bt-cap';
    this.say.className = 'bt-say';
    this.big.replaceChildren();
    this.count.hidden = true;
    this.coach.hidden = true;
    this.tip.className = 'bt-tip';
    this.plates.replaceChildren();
    this.cursors.length = 0;
    this.aim = null;
    this.plateMap = new Map();
    this.memo = {};
    this.buildParty();
    this.bossU = null;
    this.bk = '';
    this.bossEl.hidden = true;
    this.setChrome(false);
    for (const u of B.foes) this.addPlate(u);
    this.orderKey = '';
    this.tap = false;
    this.resTick = null;
  }
  close() {
    this.el.hidden = true;
    this.stack.length = 0;
    this.plates.replaceChildren();
    this.cursors.length = 0;
    this.plateMap?.clear();
    this.rows?.clear();
    this.aim = null;
    this.hero = null;
    this.bossU = null;
    this.finish = null;
    this.pick = null;
    this.resTick = null;
    this.B = null;
  }
  /** panels slide in once the opening shot settles, and out for set pieces */
  setChrome(on) {
    this.el.classList.toggle('chrome', on);
    this.chrome = on;
    if (this.bossU) this.bossEl.hidden = false;
  }
  project(p, o = {}) {
    const c = G.camera;
    v.copy(p).project(c);
    o.x = (v.x * 0.5 + 0.5) * innerWidth;
    o.y = (-v.y * 0.5 + 0.5) * innerHeight;
    o.ok = v.z < 1 && v.z > -1;
    return o;
  }
  // ---------------------------------------------------------------- party panel
  buildParty() {
    this.rows = new Map();
    this.party.replaceChildren(
      ...this.B.heroes.map(u => {
        const f = u.f,
          r = { f };
        r.hpn = h('b.hpn');
        r.mpn = h('span.mpn');
        r.hp = h('i.hp');
        r.lag = h('i.lag');
        r.mp = h('i.mp');
        r.g = h('i.g');
        r.res = h('i.r');
        r.st = h('span.bt-st');
        r.el = h(
          'div.bt-row',
          { style: { '--hero': f.color } },
          h('span.bt-face', face(f.id)),
          h(
            'div.bt-rb',
            h('div.bt-nm', h('b.nm', f.name), r.st, h('span.sp'), r.hpn),
            h('div.bar.bhp', r.lag, r.hp),
            h('div.bt-l2', h('div.bar.bmp', r.mp), r.mpn),
            h('div.bt-l3', h('div.bar.bg', r.g), h('div.bar.br', { title: 'Resonance' }, r.res)),
          ),
        );
        this.rows.set(f, r);
        r.el.addEventListener('pointerdown', ev => {
          if (this.pick) {
            ev.stopPropagation();
            this.pick(f);
          }
        });
        return r.el;
      }),
    );
  }
  syncParty() {
    for (const [f, r] of this.rows) {
      const hp = Math.max(0, Math.round(f.hp)),
        k = `${hp}|${Math.round(f.mp)}|${Math.round(f.res)}|${Object.keys(f.status)}|${f.alive}|${f.guard}`;
      r.g.style.transform = `scaleX(${clamp(f.gauge)})`;
      r.el.classList.toggle('ready', f.gauge >= 1 && f.alive);
      if (r.k === k) continue;
      const full = f.res >= 100;
      if (full && !r.full && f.alive && r.k) sfx('resonance_ready');
      r.full = full;
      r.k = k;
      r.hpn.innerHTML = `${hp}<small>/${f.hpMax}</small>`;
      r.mpn.innerHTML = `${Math.round(f.mp)}<small> MP</small>`;
      r.hp.style.width = r.lag.style.width = (f.hp / f.hpMax) * 100 + '%';
      r.mp.style.width = (f.mp / Math.max(1, f.mpMax)) * 100 + '%';
      r.res.style.width = f.res + '%';
      r.el.classList.toggle('low', f.alive && f.hp / f.hpMax < 0.3);
      r.el.classList.toggle('ko', !f.alive);
      r.el.classList.toggle('full', full);
      r.st.innerHTML = Object.keys(f.status).map(statusIcon).join('') + (f.guard ? icon('guard') : '');
    }
  }
  bump(f, cls) {
    const r = this.rows.get(f);
    if (!r) return;
    r.el.classList.remove('hurt', 'heal');
    void r.el.offsetWidth;
    r.el.classList.add(cls);
  }
  active(f) {
    for (const [k, r] of this.rows) r.el.classList.toggle('act', k === f);
  }
  // ---------------------------------------------------------------- foes
  addPlate(u) {
    const f = u.f;
    if (u.boss) {
      this.bossU = u;
      this.bossEl.replaceChildren(
        h('div.bt-bn', h('b', f.name), h('span.wk')),
        h(
          'div.bt-bar',
          h('i.lag'),
          h('i.hp'),
          ...(f.def_.phases ?? []).slice(1).map(p => h('u', { style: { left: p.at * 100 + '%' } })),
        ),
        h('div.bt-bs', h('i'), h('span', 'Stagger')),
        h('div.bt-bst'),
      );
      this.bossEl.onpointerdown = () => this.pick?.(f);
      return;
    }
    const e = h(
      'div.bt-plate',
      { 'data-foe': f.uid },
      h('div.nm', h('b'), h('span.wk')),
      h('div.bar.ph', h('i.lag'), h('i.hp')),
      h('div.bar.ps', h('i')),
      h('div.pst'),
    );
    this.plates.append(e);
    this.plateMap.set(f, {
      e,
      nm: e.querySelector('.nm b'),
      wk: e.querySelector('.wk'),
      hp: e.querySelector('.hp'),
      lag: e.querySelector('.lag'),
      ps: e.querySelector('.ps i'),
      st: e.querySelector('.pst'),
    });
    e.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      this.pick?.(f);
    });
  }
  weakHtml(f) {
    const K = this.B.known(f);
    return f.weak
      .map(w =>
        K.includes(w)
          ? `<i style="color:${ELEMENTS[w].color}" title="Weak to ${ELEMENTS[w].name}">${mark(ELEMENTS[w].icon)}</i>`
          : '<i class="q">?</i>',
      )
      .join('');
  }
  syncFoes() {
    for (const u of this.B.foes) {
      const f = u.f;
      if (u.boss) {
        const E = this.bossEl,
          k = `${Math.round(f.hp)}|${Math.round(f.poise)}|${f.broken > 0}|${this.B.known(f)}|${f.weak}|${Object.keys(f.status)}|${f.toll}`;
        E.classList.toggle('brk', f.broken > 0);
        if (f.broken > 0) E.querySelector('.bt-bs i').style.width = clamp(f.broken / 4.2) * 100 + '%';
        if (this.bk === k) continue;
        this.bk = k;
        E.querySelector('.hp').style.width = E.querySelector('.lag').style.width = (f.hp / f.hpMax) * 100 + '%';
        if (!(f.broken > 0)) E.querySelector('.bt-bs i').style.width = (f.poise / f.poiseMax) * 100 + '%';
        E.querySelector('.bt-bs span').textContent = f.broken > 0 ? 'Broken' : 'Stagger';
        E.querySelector('.wk').innerHTML = this.weakHtml(f);
        E.querySelector('.bt-bst').innerHTML = Object.keys(f.status).map(statusIcon).join('');
        continue;
      }
      const p = this.plateMap.get(f);
      if (!p) continue;
      const show = f.alive && !u.gone && this.chrome;
      if (p.sh !== show) {
        p.sh = show;
        p.e.classList.toggle('show', show);
      }
      if (!show) continue;
      v.copy(u.root.position);
      v.y += u.height + (u.fly ? 0.35 : 0.28);
      const q = this.project(v, (p.q ??= {}));
      p.e.style.transform = `translate(${q.x.toFixed(1)}px,${Math.max(70, q.y).toFixed(1)}px)`;
      p.e.style.visibility = q.ok ? '' : 'hidden';
      const k = `${Math.round(f.hp)}|${Math.round(f.poise)}|${f.broken > 0}|${this.B.known(f)}|${Object.keys(f.status)}|${f.name}`;
      if (f.broken > 0) p.ps.style.width = clamp(f.broken / 4.2) * 100 + '%';
      if (p.k === k) continue;
      p.k = k;
      p.nm.textContent = f.name;
      p.hp.style.width = p.lag.style.width = (f.hp / f.hpMax) * 100 + '%';
      if (!(f.broken > 0)) p.ps.style.width = (f.poise / f.poiseMax) * 100 + '%';
      p.e.classList.toggle('brk', f.broken > 0);
      p.wk.innerHTML = this.weakHtml(f);
      p.st.innerHTML = Object.keys(f.status).map(statusIcon).join('');
    }
  }
  // ---------------------------------------------------------------- who acts next
  syncOrder() {
    const c = this.B.combat,
      L = [];
    for (const f of c.all) {
      if (!f.alive) continue;
      const r = Math.max(0.02, c.rate(f)),
        hold = Math.max(f.broken, f.status.stun?.t ?? 0);
      for (let i = 0; i < 4; i++) L.push({ f, t: hold + (Math.max(0, 1 - f.gauge) + i) / (r > 0.02 ? r : f.spd / 32) });
    }
    L.sort((a, b) => a.t - b.t);
    const top = L.slice(0, innerWidth < 900 ? 5 : 7),
      k = top.map(x => x.f.uid).join();
    if (k === this.orderKey) return;
    this.orderKey = k;
    this.order.replaceChildren(
      ...top.map(({ f }, i) => {
        const e = h('span.bt-o' + (f.side === 'hero' ? '.hero' : '.foe') + (i ? '' : '.now'), {
          style: { '--hero': f.color ?? '#a36bff' },
        });
        if (f.side === 'hero') e.append(face(f.id));
        else {
          e.innerHTML = icon('foe_' + f.id) || icon('foe_' + f.def_.actor);
          if (f.def_.look)
            e.firstElementChild.style.filter = `hue-rotate(${f.def_.look.hue}turn) saturate(${f.def_.look.sat})`;
          const m = f.name.match(/ ([A-G])$/);
          if (m) e.append(h('small', m[1]));
        }
        return e;
      }),
    );
  }
  // ---------------------------------------------------------------- captions
  caption(text, { sec = 1.5, kind = '', art = '' } = {}) {
    this.cap.innerHTML = (art ? `<span class="ci">${icon(art)}</span>` : '') + '<b></b>';
    this.cap.querySelector('b').textContent = text;
    this.cap.className = 'bt-cap';
    void this.cap.offsetWidth;
    this.cap.className = 'bt-cap on ' + kind;
    this.capT = sec;
  }
  /** a line spoken during the fight; resolves when it has been read (or skipped) */
  async speak(who, text, { sec, color = '#ff9af0' } = {}) {
    this.say.replaceChildren(h('b', { style: { color } }, who), h('p', text));
    this.say.className = 'bt-say on';
    const t = sec ?? 1.1 + text.length * 0.045;
    let left = t;
    while (left > 0) {
      await this.B.frame();
      left -= G.time.dt || 0.016;
      if (left < t - 0.35 && this.confirm()) break;
    }
    this.say.className = 'bt-say';
    await wait(0.12);
  }
  bigText(text, cls = '', sec = 1.1) {
    const e = h('div.bg-t' + (cls ? '.' + cls : ''), h('span', text));
    e.style.setProperty('--d', sec + 's');
    this.big.append(e);
    wait(sec + 0.3).then(() => e.remove());
  }
  setCount(n) {
    const e = this.count;
    if (n == null) {
      e.hidden = true;
      return;
    }
    e.hidden = false;
    e.innerHTML = `<span class="cb">${icon('bell')}</span><b>${n}</b><small>Break its stagger to stop the toll</small>`;
    e.classList.remove('hit');
    void e.offsetWidth;
    e.classList.add('hit');
    e.classList.toggle('last', n <= 1);
  }
  tipShow(html) {
    this.coach.hidden = !html;
    if (html) {
      this.coach.innerHTML = `<span class="cg">${icon('bell')}</span><p>${html}</p>`;
      this.coach.classList.remove('in');
      void this.coach.offsetWidth;
      this.coach.classList.add('in');
    }
  }
  // ---------------------------------------------------------------- numbers
  num(pos, text, { cls = '', tag = '', color, dx = 0 } = {}) {
    const e = h(
      'div.bt-n' + (cls ? '.' + cls.trim().split(/\s+/).join('.') : ''),
      h('b', String(text)),
      tag ? h('small', { html: tag }) : null,
    );
    if (color) e.style.setProperty('--c', color);
    this.nums.append(e);
    const n = { e, p: pos.clone(), t: 0, life: /crit|big/.test(cls) ? 1.25 : 1.0, dx: dx + (Math.random() - 0.5) * 26 };
    this.live.push(n);
    this.placeNum(n);
  }
  placeNum(n) {
    const q = this.project(n.p, (n.q ??= {}));
    const k = n.t / n.life;
    n.e.style.transform = `translate(${(q.x + n.dx * Math.min(1, k * 2.4)).toFixed(1)}px,${(q.y - 54 * (1 - (1 - Math.min(1, k * 1.6)) ** 3)).toFixed(1)}px)`;
    n.e.style.opacity = k > 0.75 ? 1 - (k - 0.75) * 4 : 1;
  }
  // ---------------------------------------------------------------- timing ring
  /** A ring closes on `at()` over `lead` seconds of game time; press as it lands. Returns {settle(): Promise<grade>, cancel()}. kind 'atk' | 'def' */
  ring(at, lead, kind = 'atk', size = 1) {
    const e = h('div.bt-ring.' + kind, h('i.base'), h('i.move'), h('i.fx'), h('span.g', { html: gl('confirm') }));
    this.rings.append(e);
    const r = {
      e,
      at,
      lead,
      t: 0,
      kind,
      size,
      grade: null,
      armed: !G.input.held('confirm') && !G.input.held('attack'),
      move: e.querySelector('.move'),
    };
    this.ringList.push(r);
    this.tap = false;
    r.settle = async () => {
      while (r.grade === null && r.t < r.lead + 0.075) await this.B.frame();
      r.grade ??= 'none';
      this.endRing(r);
      return r.grade;
    };
    r.cancel = () => {
      r.grade ??= 'none';
      this.endRing(r);
    };
    return r;
  }
  press(r) {
    const d = r.t - r.lead;
    if (d < -0.42) return;
    r.grade = d < -0.2 ? 'none' : Math.abs(d) <= 0.075 ? 'perfect' : 'good';
    r.e.classList.add(r.grade);
    if (r.grade === 'none') {
      sfx('miss');
      r.e.classList.add('early');
    } else
      sfx(r.grade === 'perfect' ? 'perfect' : r.kind === 'def' ? 'block' : 'ui_confirm', {
        pitch: r.grade === 'perfect' ? 1 : 1.2,
      });
  }
  endRing(r) {
    if (r.done) return;
    r.done = true;
    const g = r.grade;
    if (g !== 'none') {
      r.e.append(h('em', g === 'perfect' ? 'Perfect' : 'Good'));
      r.e.classList.add('win');
    } else r.e.classList.add('gone');
    wait(g === 'none' ? 0.2 : 0.6).then(() => {
      r.e.remove();
      const i = this.ringList.indexOf(r);
      if (i >= 0) this.ringList.splice(i, 1);
    });
  }
  confirm() {
    const I = G.input,
      a = I.consume('confirm'),
      b = I.consume('attack'),
      t = this.tap;
    this.tap = false;
    if (a) I.consume('jump');
    return a || b || t;
  }
  updateRings(dt) {
    let first = null;
    for (const r of this.ringList) {
      r.t += dt;
      if (!r.armed && !G.input.held('confirm') && !G.input.held('attack')) r.armed = true;
      const p = this.project(r.at(), (r.q ??= {})),
        k = clamp(r.t / r.lead),
        s = 1 + (1 - k) * 2.1;
      r.e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) scale(${r.size})`;
      r.move.style.transform = `scale(${s.toFixed(3)})`;
      r.e.classList.toggle('hot', r.grade === null && r.t > r.lead - 0.2);
      if (r.grade === null && !r.done && (!first || r.lead - r.t < first.lead - first.t)) first = r;
    }
    if (first && first.armed && (G.input.pressed('confirm') || G.input.pressed('attack') || this.tap)) {
      this.confirm();
      this.press(first);
    }
  }
  // ---------------------------------------------------------------- command menus
  /** Resolves with {type, spell?, item?, targets:[fighter]} */
  command(u) {
    const f = u.f,
      B = this.B,
      c = B.combat;
    this.hero = u;
    this.active(f);
    return new Promise(done => {
      this.finish = r => {
        this.stack.length = 0;
        this.cmd.replaceChildren();
        this.cmd.className = 'bt-cmd';
        this.tip.className = 'bt-tip';
        this.setTargets(null);
        this.pick = null;
        this.finish = null;
        this.tipShow(null);
        done(r);
      };
      const sig = SIGNATURES[HEROES[f.id].signature],
        spells = c.spells(f),
        full = f.res >= 100,
        stay = c.enc.noFlee || B.opts.noFlee;
      const inv = Object.keys(ITEMS).filter(k => ITEMS[k].use !== 'key' && G.state.items[k] > 0);
      const wild = c.foes.filter(x => canBefriend(x, c.enc)),
        pal = B.friend,
        ready = B.charge >= CALL_TURNS;
      const root = [
        full && {
          id: 'sig',
          label: sig.name,
          art: sig.icon,
          cls: 'sig',
          desc: sig.desc,
          run: () =>
            this.chooseTarget(c.signature(f).targeting, T => this.finish({ type: 'signature', targets: T }), sig.name),
        },
        {
          id: 'attack',
          label: 'Attack',
          art: 'attack',
          desc:
            f.id === 'odile'
              ? 'A bolt from the staff. Good timing restores a little MP.'
              : f.id === 'sable'
                ? 'Two quick cuts. Good timing restores a little MP.'
                : 'A solid strike. Good timing restores a little MP.',
          run: () => this.chooseTarget('foe', T => this.finish({ type: 'attack', targets: T }), 'Attack'),
        },
        {
          id: 'chimes',
          label: 'Chimes',
          art: 'chimes',
          off: !spells.length,
          desc: spells.length ? 'Magic from slotted Chimes.' : 'No Chimes slotted yet.',
          run: () =>
            this.push(
              spells.map(s => ({
                id: s.key,
                label: s.name,
                art: s.icon,
                cls: s.harmony ? 'harm' : '',
                color: s.color,
                cost: s.mp,
                off: !s.ok,
                desc: s.desc,
                sub: s.harmony ? 'Harmony: ' + s.of.map(k => CHIMES[k].spell).join(' and ') : TARGET_NAME[s.targeting],
                hint: s.element,
                run: () =>
                  this.chooseTarget(s.targeting, T => this.finish({ type: 'spell', spell: s, targets: T }), s.name, s),
              })),
              'Chimes',
              'spells',
            ),
        },
        {
          id: 'items',
          label: 'Items',
          art: 'item',
          off: !inv.length,
          desc: inv.length ? 'Drink it, throw it, share it.' : 'The bag is empty.',
          run: () =>
            this.push(
              inv.map(k => ({
                id: k,
                label: ITEMS[k].name,
                art: ITEMS[k].icon,
                color: ITEMS[k].color,
                cost: '×' + G.state.items[k],
                desc: ITEMS[k].desc,
                off: ITEMS[k].target === 'fallen' && c.heroes.every(x => x.alive),
                run: () =>
                  this.chooseTarget(
                    ITEMS[k].target,
                    T => this.finish({ type: 'item', item: k, targets: T }),
                    ITEMS[k].name,
                    { kind: 'item' },
                  ),
              })),
              'Items',
              'items',
            ),
        },
        wild.length && {
          id: 'befriend',
          label: 'Befriend',
          art: 'bell',
          desc: `Keep time with its song: ${Math.min(...wild.map(beats))} or more beats. Weary and broken creatures sing shorter ones.`,
          run: () => this.chooseTarget('stray', T => this.finish({ type: 'befriend', targets: T }), 'Befriend'),
        },
        pal && {
          id: 'call',
          label: ready ? 'Call' : `Call ${B.charge}/${CALL_TURNS}`,
          art: STRAYS[pal.id].gift.fx === 'volt' ? 'volt' : STRAYS[pal.id].gift.fx,
          off: !ready,
          desc: ready
            ? `${strayName(pal.id)}: ${STRAYS[pal.id].gift.name}. ${giftText(pal.id)}`
            : `${strayName(pal.id)} will answer after ${CALL_TURNS - B.charge} more turn${CALL_TURNS - B.charge > 1 ? 's' : ''}.`,
          run: () => {
            const t = STRAYS[pal.id].gift.target;
            if (t === 'foe')
              this.chooseTarget('foe', T => this.finish({ type: 'call', targets: T }), STRAYS[pal.id].gift.name);
            else this.finish({ type: 'call', targets: t === 'foes' ? c.alive('foe') : c.alive('hero') });
          },
        },
        {
          id: 'guard',
          label: 'Guard',
          art: 'guard',
          desc:
            f.id === 'bram'
              ? 'Halve damage and draw attacks until the next turn.'
              : 'Halve damage until the next turn, which comes sooner.',
          run: () => this.finish({ type: 'guard', targets: [f] }),
        },
        {
          id: 'flee',
          label: 'Flee',
          art: 'flee',
          cls: 'small',
          off: stay,
          desc: stay ? 'No running from this one.' : 'Try to slip away.',
          run: () => this.finish({ type: 'flee', targets: [] }),
        },
      ].filter(Boolean);
      this.push(root, f.name, 'root', this.memo[f.id]);
    });
  }
  push(items, title, kind, at) {
    const L = { items, i: 0, kind },
      list = h('div.bt-list.' + kind);
    L.el = h('div.bt-menu.' + kind + '.metal', { style: { '--hero': this.hero.f.color } }, h('div.bt-mt', title), list);
    L.rows = items.map((it, i) => {
      const b = h(
        'button.bt-i' + (it.cls ? '.' + it.cls : '') + (it.off ? '.off' : ''),
        {
          type: 'button',
          style: it.color ? { '--c': it.color } : null,
          onpointerenter: e => {
            if (e.pointerType !== 'touch' && this.top === L && L.i !== i) {
              L.i = i;
              this.mark(L);
            }
          },
          onclick: e => {
            e.stopPropagation();
            if (this.top !== L) this.popTo(L);
            L.i = i;
            this.mark(L, true);
            this.act(L);
          },
        },
        h('span.a', { html: icon(it.art) }),
        h('span.l', h('b', it.label), it.sub ? h('small', it.sub) : null),
        it.cost !== undefined ? h('span.c', String(it.cost)) : null,
      );
      list.append(b);
      return b;
    });
    if (this.stack.length) this.stack.at(-1).el.classList.add('under');
    this.stack.push(L);
    this.cmd.append(L.el);
    this.cmd.className = 'bt-cmd d' + this.stack.length;
    const j = at ? items.findIndex(x => x.id === at && !x.off) : -1;
    L.i = items[0]?.id === 'sig' ? 0 : Math.max(0, j);
    this.mark(L, true);
    sfx('ui_open', { volume: 0.5 });
    this.frameN = G.time.frame;
  }
  get top() {
    return this.stack.at(-1);
  }
  popTo(L) {
    while (this.top && this.top !== L) {
      const t = this.stack.pop();
      t.el?.remove();
      if (t.target) {
        this.setTargets(null);
        this.pick = null;
      }
    }
    this.top?.el.classList.remove('under', 'aim');
    this.cmd.className = 'bt-cmd d' + this.stack.length;
  }
  cancelMenu() {
    if (this.stack.length < 2) return false;
    const t = this.stack.pop();
    t.el?.remove();
    if (t.target) {
      this.setTargets(null);
      this.pick = null;
      this.B.dir.to(this.B.dir.command(this.hero), 0.35);
    }
    this.top.el?.classList.remove('under', 'aim');
    this.cmd.className = 'bt-cmd d' + this.stack.length;
    sfx('ui_cancel');
    this.mark(this.top, true);
    return true;
  }
  mark(L, silent) {
    L.rows.forEach((r, i) => r.classList.toggle('on', i === L.i));
    const it = L.items[L.i],
      r = L.rows[L.i];
    r?.scrollIntoView?.({ block: 'nearest' });
    if (!silent) sfx('ui_move');
    this.tip.className = 'bt-tip on';
    const el = it.hint && ELEMENTS[it.hint];
    this.tip.innerHTML = `${el ? `<i style="color:${el.color}">${mark(el.icon)}</i>` : ''}<span></span>`;
    this.tip.querySelector('span').textContent = it.desc ?? '';
  }
  act(L) {
    const it = L.items[L.i];
    if (it.off) {
      sfx('ui_error');
      const r = L.rows[L.i];
      r.classList.remove('nope');
      void r.offsetWidth;
      r.classList.add('nope');
      return;
    }
    sfx('ui_confirm');
    if (L.kind === 'root') this.memo[this.hero.f.id] = it.id === 'sig' ? 'attack' : it.id;
    it.run();
  }
  /** While choosing a target, touching the body of a foe or friend is as good as touching its name */
  #pickNear(e) {
    if (!this.top?.target || !this.pick) return;
    let best = null,
      bd = 90;
    for (const u of [...this.B.foes, ...this.B.heroes]) {
      if (u.gone) continue;
      v.copy(u.root.position);
      v.y += u.height / 2;
      const q = this.project(v, {}),
        d = Math.hypot(q.x - e.clientX, q.y - e.clientY);
      if (q.ok && d < bd) {
        bd = d;
        best = u.f;
      }
    }
    if (best) this.pick(best);
  }
  /** mode: foe | foes | ally | allies | fallen | random */
  chooseTarget(mode, cb, title, spell) {
    const B = this.B,
      foe = ['foe', 'foes', 'random', 'stray'].includes(mode),
      all = ['foes', 'allies', 'random'].includes(mode);
    const list = (foe ? B.foes : B.heroes).filter(u =>
      mode === 'fallen' ? !u.f.alive : mode === 'stray' ? !u.gone && canBefriend(u.f, B.enc) : u.f.alive && !u.gone,
    );
    if (!list.length) {
      sfx('ui_error');
      return;
    }
    list.sort((a, b) => a.home.z - b.home.z);
    let i = 0;
    if (foe && !all) {
      const l = list.findIndex(u => u.f.uid === this.memo.last),
        tl = list.findIndex(u => u.f.toll > 0);
      i = l >= 0 ? l : tl >= 0 ? tl : Math.floor((list.length - 1) / 2);
    }
    if (mode === 'ally') {
      let best = 2;
      list.forEach((u, k) => {
        const q = spell?.kind === 'buff' ? (u === this.hero ? 0 : 1) : u.f.hp / u.f.hpMax;
        if (q < best) {
          best = q;
          i = k;
        }
      });
    }
    const go = () => {
      sfx('ui_confirm');
      if (foe && !all) this.memo.last = list[i].f.uid;
      cb((all ? list : [list[i]]).map(u => u.f));
    };
    const show = mv => {
      this.setTargets(all ? list : [list[i]]);
      if (mv) sfx('ui_move');
      this.tip.className = 'bt-tip on aim';
      const n = all ? (foe ? 'Every foe' : 'Everyone') : list[i].f.name;
      this.tip.innerHTML = `<b></b><span class="tn"></span>${foe && !all ? `<span class="wk">${this.weakHtml(list[i].f)}</span>` : ''}<span class="hs">${gl('confirm')} Choose ${gl('cancel')} Back</span>`;
      this.tip.querySelector('b').textContent = title;
      this.tip.querySelector('.tn').textContent = n;
      B.dir.to(foe ? B.dir.target(all ? list : [list[i]]) : B.dir.ally(all ? list : [list[i]]), 0.4);
    };
    const T = {
      target: true,
      el: h('div'),
      items: [],
      move: d => {
        if (all) return;
        i = (i + d + list.length) % list.length;
        show(true);
      },
      go,
    };
    this.top.el.classList.add('aim');
    this.stack.push(T);
    this.cmd.classList.add('aiming');
    this.pick = f => {
      const k = list.findIndex(u => u.f === f);
      if (k < 0) return;
      if (all || k === i) return go();
      i = k;
      show(true);
    };
    this.frameN = G.time.frame;
    show(false);
  }
  setTargets(units) {
    this.aim = units;
    for (const [f, p] of this.plateMap ?? []) p.e.classList.toggle('aim', !!units?.some(u => u.f === f));
    for (const [f, r] of this.rows ?? []) r.el.classList.toggle('aim', !!units?.some(u => u.f === f));
    this.bossEl.classList.toggle('aim', !!units?.some(u => u.boss));
    const n = units?.length ?? 0;
    while (this.cursors.length < n) {
      const e = h('div.bt-cur', { html: CURSOR });
      this.plates.append(e);
      this.cursors.push(e);
    }
    this.cursors.forEach((e, i) => {
      e.hidden = i >= n;
    });
  }
  updateMenu(dt) {
    const L = this.top;
    if (!L || this.suspended || this.frameN === G.time.frame) return;
    const I = G.input;
    const dn = I.consume('down'),
      up = I.consume('up'),
      rt = I.consume('right'),
      lf = I.consume('left'),
      pv = I.consume('prev'),
      nx = I.consume('next');
    let d = dn || nx ? 1 : up || pv ? -1 : 0;
    const hd = I.held('down') || I.pad.has('sdown') ? 1 : I.held('up') || I.pad.has('sup') ? -1 : 0;
    if (d) this.rep = 0.36;
    else if (hd) {
      this.rep -= dt;
      if (this.rep <= 0) {
        this.rep = 0.09;
        d = hd;
      }
    }
    this.tap = false;
    const back = I.consume('cancel') || I.consume('pound');
    if (L.target) {
      if (rt) d = 1;
      if (lf) d = -1;
      if (d) L.move(d);
      if (back) {
        this.cancelMenu();
        return;
      }
      if (this.confirm()) L.go();
      return;
    }
    const n = L.items.length;
    if (rt && L.kind === 'root' && ['chimes', 'items'].includes(L.items[L.i].id)) {
      this.act(L);
      return;
    }
    if (lf && L.kind !== 'root') {
      this.cancelMenu();
      return;
    }
    if (d) {
      L.i = (L.i + d + n) % n;
      this.mark(L);
    }
    if (back && this.cancelMenu()) return;
    if (this.confirm()) this.act(L);
  }
  suspend(s) {
    this.suspended = s;
    this.cmd.classList.toggle('sus', s);
    this.tip.classList.toggle('sus', s);
  }
  update(dt) {
    if (this.el.hidden || !this.B) return;
    this.updateRings(dt);
    if (this.stack.length) this.updateMenu(dt);
    if (!this.B) return;
    if (this.rows) this.syncParty();
    this.syncFoes();
    if (this.chrome) this.syncOrder();
    if (this.capT > 0) {
      this.capT -= dt;
      if (this.capT <= 0) this.cap.classList.remove('on');
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const n = this.live[i];
      n.t += dt;
      if (n.t >= n.life) {
        n.e.remove();
        this.live.splice(i, 1);
      } else this.placeNum(n);
    }
    if (this.aim)
      this.aim.forEach((u, i) => {
        const e = this.cursors[i];
        if (!e) return;
        v.copy(u.root.position);
        v.y +=
          u.height * (u.boss ? 0.92 : 1) +
          (u.f.side === 'foe' && !u.boss ? 0.9 : 0.45) +
          Math.sin(G.time.now * 5) * 0.06;
        const q = this.project(v);
        e.style.transform = `translate(${q.x.toFixed(1)}px,${Math.max(64, q.y).toFixed(1)}px)`;
      });
    this.resTick?.(dt);
  }
  // ---------------------------------------------------------------- results
  /** rows: [{m (saved member, already levelled), from:{level,xp}, ups, ranks, ko, onUp}] */
  results({ xp, glints, drops, rows }) {
    return new Promise(done => {
      this.setChrome(false);
      this.bossEl.hidden = true;
      const R = this.res;
      R.hidden = false;
      const total = rows.map(r => {
        const line = h('i'),
          lv = h('b.lv', 'Lv ' + r.from.level),
          nx = h('span.nx'),
          ups = h('div.ups');
        const e = h(
          'div.rr' + (r.ko ? '.ko' : ''),
          { style: { '--hero': HEROES[r.m.id].color } },
          h('span.bt-face', face(r.m.id)),
          h('div.rb', h('div.rn', h('b', r.m.name), lv, nx), h('div.bar.rx', line), ups),
        );
        return { r, e, line, lv, nx, ups, x: r.from.xp, L: r.from.level, end: r.m.xp };
      });
      const g = h('b.gv', '0'),
        left = h('div.rl', ...total.map(t => t.e)),
        extra = [];
      for (const d of drops)
        extra.push(
          h(
            'div.rd',
            { style: { '--c': ITEMS[d.id]?.color ?? '#e9b44c' } },
            h('span', { html: icon(d.id) }),
            h('b', ITEMS[d.id]?.name ?? d.id),
            h('small', '×' + d.n),
          ),
        );
      for (const r of rows)
        for (const k of r.ranks)
          extra.push(
            h(
              'div.rd.ck',
              { style: { '--c': CHIMES[k.id].color } },
              h('span', { html: icon(k.id) }),
              h('b', CHIMES[k.id].name),
              h('small', 'Rank ' + k.rank + (k.rank === 2 ? ', learned ' + CHIMES[k.id].peal : '')),
            ),
          );
      const go = h('button.rgo', {
        type: 'button',
        html: `${gl('confirm')} <b>Continue</b>`,
        onclick: e => {
          e.stopPropagation();
          press();
        },
      });
      R.replaceChildren(
        h('div.rt', h('h2', 'Victory'), h('p', `${fmt(xp)} experience`)),
        h(
          'div.rp.metal',
          left,
          h('div.rs', h('div.rg', h('span', { html: GLINT }), g, h('small', 'glints')), ...extra),
        ),
        go,
      );
      R.classList.remove('in', 'done');
      void R.offsetWidth;
      R.classList.add('in');
      const max = Math.max(1, ...total.map(t => t.end - t.x));
      let t = -0.55,
        fast = 1,
        finished = false,
        tickT = 0;
      const draw = T => {
        const a = xpFor(T.L),
          b = xpFor(T.L + 1),
          top = T.L >= MAX_LEVEL;
        T.line.style.width = (top ? 1 : clamp((T.x - a) / (b - a))) * 100 + '%';
        T.nx.textContent = top ? 'Highest level' : Math.max(0, Math.round(b - T.x)) + ' to next';
      };
      total.forEach(draw);
      const press = () => {
        if (!finished) {
          fast = 40;
          return;
        }
        sfx('ui_confirm');
        this.resTick = null;
        R.classList.add('out');
        wait(0.25).then(() => {
          R.hidden = true;
          R.classList.remove('out', 'in');
          done();
        });
      };
      const levelUp = T => {
        T.L++;
        T.lv.textContent = 'Lv ' + T.L;
        T.e.classList.remove('up');
        void T.e.offsetWidth;
        T.e.classList.add('up');
        sfx('levelup');
        T.r.onUp?.();
        const u = T.r.ups.find(x => x.level === T.L);
        if (u) {
          const first = T.r.ups[0].before;
          T.ups.replaceChildren(
            h('em', 'Level up'),
            ...['hpMax', 'mpMax', 'str', 'mag', 'def', 'spr', 'spd']
              .filter(k => u.after[k] > first[k])
              .map(k => h('span', STAT_NAMES[k.replace('Max', '')] + ' ', h('b', '+' + (u.after[k] - first[k])))),
          );
        }
      };
      this.resTick = dt => {
        t += dt;
        if (this.confirm()) {
          press();
          if (!this.resTick) return;
        }
        if ((t < 0 && fast === 1) || finished) return;
        const st = Math.max(22, max / 1.6) * dt * fast;
        let going = false;
        for (const T of total) {
          if (T.x >= T.end) continue;
          going = true;
          T.x = Math.min(T.end, T.x + st);
          while (T.L < MAX_LEVEL && T.x >= xpFor(T.L + 1)) levelUp(T);
          draw(T);
        }
        g.textContent = fmt(glints * clamp(t / 1.2));
        tickT -= dt;
        if (going && tickT <= 0) {
          tickT = 0.07;
          sfx('glint', { volume: 0.16, pitch: 1 + Math.random() * 0.2 });
        }
        if (!going && (t > 1.2 || fast > 1)) {
          finished = true;
          g.textContent = fmt(glints);
          R.classList.add('done');
        }
      };
    });
  }
}
