// OWNER: UI/story team. Dialogue box: portraits, typewriter with voice blips, emphasis, choices, camera and gestures.
import { G } from '../core/ctx.js';
import { h, gl, Nav } from './dom.js';
import { CAST, castId, parseLine } from '../data/story.js';
import { portrait } from './stage.js';
const PAUSE = { '.': 0.26, ',': 0.11, '!': 0.24, '?': 0.26, '\u2026': 0.34, ':': 0.14, ';': 0.14, '\u2014': 0.16 };
/** 'a *b* _c_ ~d~ | e' -> {frag, chars:[{el,t}]} ; every word is unbreakable, letters fade in place so nothing reflows */
function layout(text) {
  const frag = document.createDocumentFragment(),
    chars = [];
  let mode = '',
    word = null,
    extra = 0;
  const end = () => {
    word = null;
  };
  const MODES = { '*': 'em', _: 'soft', '~': 'shk' };
  const src = text.replace(/ \| /g, '| ').replace(/\| /g, '|\u0001');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (MODES[c]) {
      mode = mode === MODES[c] ? '' : MODES[c];
      continue;
    }
    if (c === '|') {
      extra += 0.38;
      continue;
    }
    if (c === ' ' || c === '\u0001') {
      end();
      frag.append(' ');
      if (chars.length) chars[chars.length - 1].t += 0.012;
      continue;
    }
    if (c === '\n') {
      end();
      frag.append(document.createElement('br'));
      continue;
    }
    if (!word) {
      word = document.createElement('span');
      word.className = 'w';
      frag.append(word);
    }
    const s = document.createElement('span');
    s.textContent = c;
    s.className = 'c' + (mode ? ' ' + mode : '');
    if (mode === 'shk') s.style.animationDelay = -(i % 7) * 0.07 + 's';
    word.append(s);
    if (extra && chars.length) chars[chars.length - 1].t += extra;
    extra = 0;
    chars.push({ el: s, c, t: 0 });
    const nx = src[i + 1];
    if (PAUSE[c] && (!nx || /[\s\u0001|*_~\u201d]/.test(nx))) chars[chars.length - 1].t += PAUSE[c];
  }
  return { frag, chars };
}
export class Dialogue {
  constructor(ui) {
    this.ui = ui;
    /** @type {Promise<any>} */
    this.q = Promise.resolve();
    this.active = false;
    this.name = h('div.dname');
    this.pt = h('canvas.dface', { width: 256, height: 256 });
    this.txt = h('p.dtext', { 'aria-live': 'polite' });
    this.more = h('div.dmore', {
      html: '<svg viewBox="0 0 24 26"><path d="M12 2c-4 0-5.300 3-5.500 7C6.300 14 5 16 3 18.500h18C19 16 17.700 14 17.500 9 17.300 5 16 2 12 2z" fill="currentColor"/><circle cx="12" cy="21.500" r="2.400" fill="currentColor"/></svg>',
    });
    this.choices = h('div.dchoices');
    this.skip = false; // the rest of this scene is being passed over, up to the next choice
    this.skipB = h('button.dskip', { html: `Skip ${gl('menu')}`, onclick: () => this.#skip() });
    this.box = h('div.dbox.metal', this.name, h('div.dportrait', this.pt), h('div.dbody', this.txt), this.more);
    this.el = h(
      'div.dialogue',
      {
        hidden: true,
        onpointerdown: e => {
          if (!e.target.closest('.dchoices, .dskip')) this.tap = true;
        },
      },
      this.choices,
      this.skipB,
      this.box,
    );
    ui.root.append(this.el);
  }
  run(lines) {
    const p = this.q.then(() => this.#play(lines));
    this.q = p.catch(e => console.error(e));
    return p;
  }
  async #play(lines) {
    if (typeof lines === 'string') lines = [lines];
    if (!Array.isArray(lines)) lines = [lines];
    lines = lines.filter(Boolean).map(parseLine);
    if (!lines.length || (this.skip && !lines.some(l => l.choices))) return 0;
    const prev = G.mode;
    if (prev !== 'title' && prev !== 'ending') G.mode = 'dialogue';
    G.input.freePointer();
    this.active = true;
    this.el.hidden = false;
    this.ui.prompt(null);
    this.ui.hud?.dim(true);
    G.audio.duck?.(true);
    let r = 0;
    if (!this.shown) {
      this.el.classList.remove('out');
      this.el.classList.add('in');
      this.shown = true;
    }
    clearTimeout(this.hideT);
    try {
      for (const l of lines) r = await this.#line(l);
    } finally {
      this.active = false;
      this.line = null;
      G.audio.duck?.(false);
      if (G.mode === 'dialogue') G.mode = prev;
      this.el.classList.remove('in');
      this.el.classList.add('out');
      this.shown = false;
      this.hideT = setTimeout(() => {
        if (!this.active) {
          this.el.hidden = true;
        }
      }, 200);
      if (!this.ui.held && G.mode !== 'cutscene') {
        this.ui.hud?.dim(false);
        G.player?.releaseShot?.();
      }
    }
    return r;
  }
  /** Passes over what is left of the scene. The story still runs, so nothing it gives or changes is lost, and a choice still waits for an answer. */
  #skip() {
    const L = this.line;
    if (!L || L.l.choices) return;
    this.skip = true;
    G.audio.play('ui_confirm');
    this.line = null;
    L.done(0);
  }
  #line(l) {
    if (this.skip && !l.choices) return Promise.resolve(0);
    this.skip = false;
    this.skipB.hidden = !!l.choices;
    const id = castId(l.who),
      C = CAST[id] ?? { name: l.who ?? '', pitch: 1, color: '#fff4dc' };
    const nar = !C.name;
    this.el.classList.toggle('nar', nar);
    const same = this.who === id && this.shownWho;
    this.who = id;
    this.shownWho = true;
    this.name.textContent = C.name;
    this.name.hidden = nar;
    this.el.style.setProperty('--voice', C.color);
    const pc = nar ? null : portrait(id);
    this.box.classList.toggle('noface', !pc);
    if (pc) {
      const x = this.pt.getContext('2d');
      x.clearRect(0, 0, 256, 256);
      x.drawImage(pc, 0, 0, 256, 256);
    }
    if (!same) {
      this.box.classList.remove('sw');
      void this.box.offsetWidth;
      this.box.classList.add('sw');
    }
    this.ui.gesture(id, l.clip, l.text);
    const { frag, chars } = layout(l.text);
    this.txt.replaceChildren(frag);
    this.txt.classList.toggle('long', chars.length > 150);
    this.choices.replaceChildren();
    this.more.classList.remove('on');
    return new Promise(done => {
      this.line = { l, chars, i: 0, t: 0.1, C, done, frame: G.time.frame, id, blip: 0 };
      this.tap = false;
    });
  }
  #finish(L) {
    for (; L.i < L.chars.length; L.i++) L.chars[L.i].el.classList.add('v');
    L.full = true;
    this.ui.quiet?.(L.id);
    if (!L.l.choices) {
      this.more.classList.add('on');
      return;
    }
    const list = h('div.clist' + (L.l.choices.length > 4 ? '.many' : ''));
    L.l.choices.forEach((c, i) =>
      list.append(
        h(
          'button.cbtn',
          {
            nav: true,
            onclick: () => {
              if (L.picked) return;
              L.picked = true;
              G.audio.play('ui_confirm');
              this.choices.replaceChildren();
              const d = L.done;
              this.line = null;
              d(i);
            },
          },
          h('i.pip'),
          h('span', c),
        ),
      ),
    );
    this.choices.replaceChildren(list, h('div.chint', { html: `${gl('confirm')}` }));
    this.nav = new Nav(list);
    this.nav.first();
    L.nav = true;
  }
  update(dt) {
    const L = this.line,
      i = G.input;
    if (!this.active && G.mode !== 'cutscene' && G.mode !== 'dialogue') this.skip = false;
    if (!L) return;
    if (L.frame === G.time.frame) return;
    if (L.nav) {
      this.tap = false;
      this.nav.update(dt);
      return;
    }
    if (i.consume('menu') && !L.l.choices) {
      this.#skip();
      return;
    }
    const go = i.consume('confirm') | i.consume('attack') | (this.tap ? 1 : 0);
    i.consume('interact');
    i.consume('jump');
    const fast = i.held('cancel') || i.pad.has('cancel');
    this.tap = false;
    if (!L.full) {
      if (go) {
        this.#finish(L);
        return;
      }
      const sp = (G.state.settings.textSpeed ?? 1) * (fast ? 6 : 1);
      if (sp >= 9) {
        this.#finish(L);
        return;
      }
      L.t -= dt * sp;
      while (L.t <= 0 && L.i < L.chars.length) {
        const k = L.chars[L.i++];
        k.el.classList.add('v');
        L.t += 1 / 46 + k.t;
        if (/[\w]/.test(k.c) && L.blip-- <= 0) {
          L.blip = 2;
          const v = k.c.toLowerCase().charCodeAt(0);
          G.audio.play('blip', { pitch: L.C.pitch * (1 + (((v * 7) % 11) - 5) * 0.018), volume: 0.5 });
        }
      }
      if (L.i >= L.chars.length) this.#finish(L);
      return;
    }
    L.wait = (L.wait ?? 0) + dt;
    if (go || (fast && L.wait > 0.12)) {
      G.audio.play('text_done', { volume: 0.6 });
      const d = L.done;
      this.line = null;
      d(0);
    }
  }
}
