// OWNER: UI/story team. On-screen stick and buttons, shown only once a finger touches the screen.
import { G } from '../core/ctx.js';
import { h } from './dom.js';
import { icon } from './icons.js';
export class Touch {
  constructor(ui) {
    this.ui = ui; this.stick = h('div.tstick', h('i')); this.btns = h('div.tbtns', ...[['attack', 'sword', 'b1'], ['jump', 'jump', 'b2'], ['dash', 'run', 'b3'], ['pound', 'fist', 'b4'], ['interact', 'bell', 'b5']].map(([a, ic, c]) => { const b = h('button.tb.' + c, { html: icon(ic), 'aria-label': a }); b.addEventListener('pointerdown', e => { e.preventDefault(); G.input.press(a, 't' + a); b.classList.add('dn'); b.setPointerCapture?.(e.pointerId); }); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { G.input.release(a, 't' + a); b.classList.remove('dn'); }); return b; })); this.el = h('div.touch', this.stick, this.btns); ui.root.prepend(this.el);
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { G.input.device = 'touch'; } else if (e.pointerType === 'mouse' && G.input.device === 'touch') G.input.device = 'keyboard'; }, true);
    const cv = G.canvas ?? document.getElementById('game'); let mv = null, lk = null, ox = 0, oy = 0, lx = 0, ly = 0; cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || G.mode !== 'field') return; if (e.clientX < innerWidth * .45 && mv === null) { mv = e.pointerId; ox = e.clientX; oy = e.clientY; this.stick.style.cssText = `left:${ox}px;top:${oy}px`; this.stick.classList.add('on'); G.input.touch.move = { x: 0, y: 0 }; } else if (lk === null) { lk = e.pointerId; lx = e.clientX; ly = e.clientY; } cv.setPointerCapture?.(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (e.pointerId === mv) { let x = (e.clientX - ox) / 56, y = (e.clientY - oy) / 56; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } G.input.touch.move = { x, y: -y }; this.stick.firstChild.style.transform = `translate(${x * 44}px,${y * 44}px)`; } else if (e.pointerId === lk) { const t = G.input.touch.look ?? { x: 0, y: 0 }; t.x -= (e.clientX - lx) * .006; t.y -= (e.clientY - ly) * .005; lx = e.clientX; ly = e.clientY; G.input.touch.look = t; } });
    const up = e => { if (e.pointerId === mv) { mv = null; G.input.touch.move = null; this.stick.classList.remove('on'); this.stick.firstChild.style.transform = ''; } if (e.pointerId === lk) lk = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  update() { const on = G.input.device === 'touch' && G.mode === 'field'; if (on !== this.on) { this.on = on; this.el.classList.toggle('on', on); if (!on) G.input.touch.move = null; } }
}
