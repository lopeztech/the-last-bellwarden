// On-screen stick and buttons. The stick appears under the left thumb; a drag on the right turns the view.
// Buttons that would do nothing right now stay away: Use shows beside something to use, Lock near a foe.
import { G } from '../core/ctx.js';
import { h, ON_SCREEN } from './dom.js';
import { icon } from './icons.js';

/** action, place */
const BUTTONS = [
  ['attack', 'b1'],
  ['jump', 'b2'],
  ['dash', 'b3'],
  ['pound', 'b4'],
  ['interact', 'b5'],
  ['lock', 'b6'],
];
const REACH = 50,
  FAR = 1.45,
  LOCK_RANGE = 16,
  SLIP = 14;

export class Touch {
  constructor(ui) {
    this.ui = ui;
    this.buttons = {};
    this.stick = h('div.tstick', h('i'));
    this.guide = h('div.tguide', h('i'));
    this.el = h('div.touch', this.guide, this.stick, ...BUTTONS.map(b => this.#button(...b)));
    ui.root.prepend(this.el);
    addEventListener(
      'pointerdown',
      e => {
        if (e.pointerType === 'touch') {
          G.input.device = 'touch';
          G.input.lastTouch = performance.now();
        } else if (e.pointerType === 'mouse' && !G.input.tapped && G.input.device === 'touch')
          G.input.device = 'keyboard';
      },
      true,
    );
    addEventListener(
      'pointerup',
      e => {
        if (e.pointerType === 'touch') G.input.lastTouch = performance.now();
      },
      true,
    );
    this.#thumbs(G.canvas ?? document.getElementById('game'));
  }
  #button(action, cls) {
    let at = null;
    const b = (this.buttons[action] = h('button.tb.' + cls, { html: icon(ON_SCREEN[action]), 'aria-label': action }));
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      G.input.press(action, 't' + action);
      b.classList.add('dn');
      b.setPointerCapture?.(e.pointerId);
      at = { x: e.clientX, y: e.clientY, turning: false };
    });
    b.addEventListener('pointermove', e => {
      // a thumb that holds Jump to glide can still turn the view
      if (!at || G.mode !== 'field') return;
      const x = e.clientX - at.x,
        y = e.clientY - at.y;
      if (!at.turning && Math.hypot(x, y) < SLIP) return;
      if (at.turning) this.#look(x, y);
      at = { x: e.clientX, y: e.clientY, turning: true };
    });
    for (const n of ['pointerup', 'pointercancel'])
      b.addEventListener(n, () => {
        G.input.release(action, 't' + action);
        b.classList.remove('dn');
        at = null;
      });
    return b;
  }
  #look(dx, dy) {
    const t = (G.input.touch.look ??= { x: 0, y: 0 });
    t.x -= dx * 0.0065;
    t.y -= dy * 0.005;
  }
  #thumbs(cv) {
    let mover = null,
      looker = null,
      ox = 0,
      oy = 0,
      lx = 0,
      ly = 0;
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch' || G.mode !== 'field') return;
      if (e.clientX < innerWidth * 0.45 && mover === null) {
        mover = e.pointerId;
        ox = e.clientX;
        oy = e.clientY;
        this.stick.style.cssText = `left:${ox}px;top:${oy}px`;
        this.stick.classList.add('on');
        this.el.classList.add('used');
        G.input.touch.move = { x: 0, y: 0 };
      } else if (looker === null) {
        looker = e.pointerId;
        lx = e.clientX;
        ly = e.clientY;
      }
      cv.setPointerCapture?.(e.pointerId);
    });
    cv.addEventListener('pointermove', e => {
      if (e.pointerId === mover) {
        const x = (e.clientX - ox) / REACH,
          y = (e.clientY - oy) / REACH,
          l = Math.hypot(x, y),
          k = l > 1 ? 1 / l : 1;
        G.input.touch.move = { x: x * k, y: -y * k };
        this.#sprint(l > FAR);
        this.stick.firstChild.style.transform = `translate(${x * k * 44}px,${y * k * 44}px)`;
      } else if (e.pointerId === looker) {
        this.#look(e.clientX - lx, e.clientY - ly);
        lx = e.clientX;
        ly = e.clientY;
      }
    });
    const up = e => {
      if (e.pointerId === mover) {
        mover = null;
        G.input.touch.move = null;
        this.#sprint(false);
        this.stick.classList.remove('on');
        this.stick.firstChild.style.transform = '';
      }
      if (e.pointerId === looker) looker = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
  }
  /** Pushing the stick well past its edge dashes, so the right thumb stays free to jump */
  #sprint(on) {
    if (on === this.far) return;
    this.far = on;
    this.stick.classList.toggle('far', on);
    if (on) G.input.press('dash', 'stick');
    else G.input.release('dash', 'stick');
  }
  update() {
    const on = G.input.device === 'touch' && G.mode === 'field';
    if (on !== this.on) {
      this.on = on;
      this.el.classList.toggle('on', on);
      if (!on) this.#sprint(false);
    } // a thumb still on the stick keeps its direction through a scene
    if (!on || G.time.frame % 6) return;
    const P = G.player,
      near =
        P.lock ||
        G.zone?.entities.list.some(e => e.lockable && !e.removed && e.pos.distanceTo(P.position) < LOCK_RANGE);
    this.buttons.interact.classList.toggle('can', !!P.prompted);
    this.buttons.lock.classList.toggle('can', !!near);
    this.buttons.lock.classList.toggle('held', !!P.lock);
  }
}
