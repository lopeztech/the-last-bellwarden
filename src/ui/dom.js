// OWNER: UI/story team. Tiny DOM helpers, button glyphs and focus navigation (one system for keys, pad and pointer).
import { G } from '../core/ctx.js';
import { icon } from './icons.js';
/** h('div.panel.big', {onclick, html, style}, ...children) */
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.'),
    e = document.createElement(tag || 'div');
  if (cls.length) e.className = cls.join(' ');
  if (props && (props.nodeType || typeof props !== 'object' || Array.isArray(props))) {
    kids.unshift(props);
    props = null;
  }
  for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'html') e.innerHTML = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style')
      typeof v === 'string' ? (e.style.cssText = v) : Object.entries(v).forEach(([a, b]) => e.style.setProperty(a, b));
    else if (k === 'nav') {
      e.dataset.nav = v === true ? '' : v;
    } else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
export const svg = html => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstChild;
};
export const esc = s =>
  String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u2009');

const KEY = {
  interact: 'E',
  confirm: 'E',
  cancel: 'Esc',
  menu: 'Tab',
  jump: 'Space',
  dash: 'Shift',
  pound: 'C',
  lock: 'Q',
  prev: 'Q',
  next: 'R',
  attack: 'mouse',
  move: 'WASD',
  look: 'mousemove',
  skip: 'Hold E',
  turn: ', .',
};
const PAD = {
  interact: 'Y',
  confirm: 'A',
  cancel: 'B',
  jump: 'A',
  attack: 'X',
  pound: 'B',
  dash: 'RT',
  prev: 'LB',
  next: 'RB',
  menu: 'start',
  lock: 'RS',
  move: 'LS',
  look: 'RS',
  turn: 'RS',
  skip: 'A',
};
const MOUSE =
    '<svg viewBox="0 0 20 26"><rect x="2" y="2" width="16" height="22" rx="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 2v9H2.2C2 6 4.500 2.400 10 2z" fill="currentColor"/></svg>',
  MOVE =
    '<svg viewBox="0 0 28 26"><rect x="7" y="4" width="13" height="18" rx="6.500" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 10l-3 3 3 3M23 10l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  START =
    '<svg viewBox="0 0 20 20"><path d="M4 6h12M4 10h12M4 14h12" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>',
  TAP =
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.600" opacity=".6"/><path d="M10 8.500a2 2 0 0 1 4 0V14l3.600 1.200c1 .4 1.600 1.400 1.400 2.500L18 22h-7l-4-5.500c-.6-1 .7-2.300 1.700-1.500L10 16z" fill="currentColor"/></svg>';
/** The picture on each on-screen button, so a hint shows the button to press */
export const ON_SCREEN = {
  attack: 'sword',
  jump: 'jump',
  dash: 'run',
  pound: 'fist',
  interact: 'bell',
  lock: 'diamond',
  menu: 'settings',
};
export const device = () => G.input?.device ?? 'keyboard';
/** HTML for the button that does this action on the current device */
export function glyph(a) {
  const d = device();
  if (d === 'touch')
    return ON_SCREEN[a] ? `<i class="gl tap tbtn">${icon(ON_SCREEN[a])}</i>` : `<i class="gl tap">${TAP}</i>`;
  if (d === 'gamepad') {
    const k = PAD[a] ?? a;
    return k === 'start' ? `<i class="gl pad st">${START}</i>` : `<i class="gl pad p-${k}">${k}</i>`;
  }
  const k = KEY[a] ?? a;
  return k === 'mouse'
    ? `<i class="gl ms">${MOUSE}</i>`
    : k === 'mousemove'
      ? `<i class="gl ms">${MOVE}</i>`
      : `<i class="gl key${k.length > 1 ? ' wide' : ''}">${k}</i>`;
}
/** <span data-gl="confirm"> elements re-render themselves when the device changes */
export const gl = a => `<span data-gl="${a}">${glyph(a)}</span>`;
export const hint = (a, label) => `<span class="hint">${gl(a)}<b>${label}</b></span>`;
export function refreshGlyphs(root) {
  root.querySelectorAll('[data-gl]').forEach(e => {
    e.innerHTML = glyph(e.dataset.gl);
  });
}

/** Focus group. Items are elements with [data-nav] inside root. Pointer hover and arrows share one cursor. */
export class Nav {
  /** @type {any} */
  root;
  /** @type {any} */
  onCancel;
  /** @type {any} */
  onTab;
  /** @type {any} */
  onMenu;
  /** @type {any} */
  onMove;
  /** @type {any} */
  wrap;
  constructor(root, { onCancel, onTab, onMenu, onMove, wrap = true } = /** @type {any} */ ({})) {
    Object.assign(this, { root, onCancel, onTab, onMenu, onMove, wrap });
    this.cur = null;
    this.frame = G.time.frame;
    this.rep = 0;
    root.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const t = e.target.closest?.('[data-nav]');
      if (t && this.root.contains(t) && t !== this.cur && !t.hasAttribute('data-off')) this.focus(t, true);
    });
    root.addEventListener('mousedown', e => e.preventDefault());
  }
  items() {
    return [...this.root.querySelectorAll('[data-nav]')].filter(
      e => e.offsetParent !== null || e.getClientRects().length,
    );
  }
  focus(e, silent) {
    if (typeof e === 'string') e = this.root.querySelector(e);
    if (!e) return;
    if (this.cur !== e) {
      this.cur?.classList.remove('on');
      this.cur = e;
      e.classList.add('on');
      if (!silent) G.audio.play('ui_move');
      else G.audio.play('ui_move', { volume: 0.5 });
      this.onMove?.(e);
      e._focus?.();
      if (!silent) e.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }
  first(sel) {
    const it = this.items();
    const e = sel ? this.root.querySelector(sel) : null;
    this.cur?.classList.remove('on');
    this.cur = null;
    const t = e ?? it[0];
    if (t) {
      this.cur = t;
      t.classList.add('on');
      this.onMove?.(t);
      t._focus?.();
      t.scrollIntoView?.({ block: 'nearest' });
    }
  }
  move(d) {
    if (this.cur && !this.root.contains(this.cur)) this.cur = null;
    const it = this.items();
    if (!it.length) return;
    if (!this.cur) return this.first();
    if ((d === 'left' || d === 'right') && this.cur._lr) {
      this.cur._lr(d === 'right' ? 1 : -1);
      return;
    }
    const r = this.cur.getBoundingClientRect(),
      cx = r.x + r.width / 2,
      cy = r.y + r.height / 2;
    let best = null,
      bs = 1e9;
    const [vx, vy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d];
    const score = (e, wrap) => {
      const q = e.getBoundingClientRect();
      let along, across;
      if (vx) {
        along = vx > 0 ? q.left - r.right : r.left - q.right;
        across = Math.max(0, q.top - r.bottom + 2, r.top - q.bottom + 2);
        if (across > 0) across = across * 3 + 40;
        across += Math.abs(q.y + q.height / 2 - cy) * 0.3;
      } else {
        along = vy > 0 ? q.top - r.bottom : r.top - q.bottom;
        across = Math.max(0, q.left - r.right, r.left - q.right) * 2 + Math.abs(q.x + q.width / 2 - cx) * 0.25;
      }
      if (wrap) return along + across;
      return along < -6 ? 1e9 : along + across;
    };
    for (const e of it)
      if (e !== this.cur) {
        const s = score(e);
        if (s < bs) {
          bs = s;
          best = e;
        }
      }
    if (!best && this.wrap && vy) {
      bs = 1e9;
      for (const e of it)
        if (e !== this.cur) {
          const s = score(e, true);
          if (s < bs) {
            bs = s;
            best = e;
          }
        }
    }
    if (best) this.focus(best);
  }
  /** called once a frame by UI for the top layer */
  update(dt) {
    if (this.frame === G.time.frame) return;
    const i = G.input;
    for (const d of ['up', 'down', 'left', 'right'])
      if (i.consume(d)) {
        this.move(d);
        this.rep = 0.38;
        this.dir = d;
      }
    if (this.dir && (i.held(this.dir) || i.pad.has('s' + this.dir))) {
      this.rep -= dt;
      if (this.rep <= 0) {
        this.rep = 0.085;
        this.move(this.dir);
      }
    } else this.dir = null;
    if (i.consume('prev')) this.onTab?.(-1);
    if (i.consume('next')) this.onTab?.(1);
    if (i.consume('confirm')) {
      i.consume('jump');
      i.consume('interact');
      if (this.cur && this.root.contains(this.cur)) this.press(this.cur);
      else this.first();
      return;
    }
    if (i.consume('menu') && this.onMenu) {
      this.onMenu();
      return;
    }
    if (i.consume('cancel')) this.onCancel?.();
  }
  press(e) {
    if (e.hasAttribute('data-off')) {
      G.audio.play('ui_error');
      e.classList.remove('nope');
      void e.offsetWidth;
      e.classList.add('nope');
      return;
    }
    e.classList.remove('hit');
    void e.offsetWidth;
    e.classList.add('hit');
    e.click();
  }
}
/** Slider / choice row used by settings */
export function choiceRow(label, options, get, set, desc) {
  const val = h('div.val'),
    row = h(
      'div.row.pick',
      { nav: true },
      h('span.lab', label),
      h('button.arr', {
        onclick: e => {
          e.stopPropagation();
          row._lr(-1);
        },
        html: icon('left'),
      }),
      val,
      h('button.arr', {
        onclick: e => {
          e.stopPropagation();
          row._lr(1);
        },
        html: icon('right'),
      }),
    );
  const draw = () => {
    const i = options.findIndex(o => o[0] === get());
    val.innerHTML = `<span>${options[Math.max(0, i)][1]}</span><i class="dots">${options.map((_, k) => `<u class="${k === i ? 'a' : ''}"></u>`).join('')}</i>`;
  };
  row._lr = d => {
    const i = Math.max(
      0,
      options.findIndex(o => o[0] === get()),
    );
    set(options[(i + d + options.length) % options.length][0]);
    G.audio.play('ui_move');
    draw();
  };
  row.addEventListener('click', () => row._lr(1));
  row._desc = desc;
  draw();
  return row;
}
export function sliderRow(label, min, max, stepV, get, set, show = v => v, desc) {
  const fill = h('i'),
    knob = h('u'),
    bar = h('div.slider', fill, knob),
    out = h('b.num'),
    row = h('div.row.slide', { nav: true }, h('span.lab', label), bar, out);
  const draw = () => {
    const t = (get() - min) / (max - min);
    fill.style.width = knob.style.left = t * 100 + '%';
    out.textContent = show(get());
  };
  const put = v => {
    v = Math.round(v / stepV) * stepV;
    v = Math.min(max, Math.max(min, +v.toFixed(3)));
    if (v !== get()) {
      set(v);
      draw();
      G.audio.play('ui_move', { volume: 0.7 });
    }
  };
  row._lr = d => put(get() + d * stepV);
  const at = e => {
    const r = bar.getBoundingClientRect();
    put(min + ((e.clientX - r.x) / r.width) * (max - min));
  };
  bar.addEventListener('pointerdown', e => {
    bar.setPointerCapture?.(e.pointerId);
    bar._d = 1;
    at(e);
  });
  bar.addEventListener('pointermove', e => {
    if (bar._d) at(e);
  });
  for (const n of ['pointerup', 'pointercancel'])
    bar.addEventListener(n, () => {
      bar._d = 0;
    });
  row._desc = desc;
  draw();
  return row;
}
