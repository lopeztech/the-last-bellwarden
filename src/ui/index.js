// OWNER: UI/story team. All 2D interface. Everything is DOM over the canvas; layers that take input stack in this.layers.
import { G } from '../core/ctx.js';
import { h, refreshGlyphs, Nav } from './dom.js';
import { ScrollHint } from './scrollhint.js';
import { Coach } from './coach.js';
import { Dialogue } from './dialogue.js';
import { Hud } from './hud.js';
import { beat, BEAT_IDS } from '../data/story.js';
import { setQuest, save } from '../data/state.js';
/* keeps the game's first name so existing saves still load */ const SET = 'bellfall.settings.v1';
export class UI {
  constructor(root) {
    this.root = root;
    this.layers = [];
    this.more = new ScrollHint(this.root);
    this.held = null;
    this.bars = h('div.letterbox', h('i'), h('i'));
    root.append(this.bars);
    this.hud = new Hud(this);
    this.dlg = new Dialogue(this);
    this.coach = new Coach(this);
    this.dev = '';
    this.mods = {};
    for (const [k, f] of Object.entries({
      menu: () => import('./menu.js'),
      title: () => import('./title.js'),
      intro: () => import('./intro.js'),
      ending: () => import('./ending.js'),
      shop: () => import('./shop.js'),
      item: () => import('./itemget.js'),
      offer: () => import('./offer.js'),
      touch: () => import('./touch.js'),
    }))
      this.mods[k] = f().catch(e => {
        console.error('ui module ' + k, e);
        return null;
      });
    this.mods.touch.then(m => {
      if (m) this.touch = new m.Touch(this);
    });
    addEventListener('keydown', e => {
      G.input.device = 'keyboard';
      if (e.repeat) return;
      if (e.code === 'KeyR') G.input.press('next', 'uiR');
      if (e.code === 'KeyQ' && this.layers.length) G.input.press('prev', 'uiQ');
      if (e.code === 'Escape' && G.mode === 'field' && !this.layers.length) {
        e.preventDefault();
        setTimeout(() => {
          if (G.mode === 'field') this.openMenu();
        });
      }
    });
    addEventListener('keyup', e => {
      if (e.code === 'KeyR') G.input.release('next', 'uiR');
      if (e.code === 'KeyQ') G.input.release('prev', 'uiQ');
    });
    G.bus.once('ready', () => {
      this.applySettings(this.readSettings());
    });
    G.bus.on('zone', () => this.applySettings(this.readSettings()));
  }
  // ---- settings live beside the save, so they survive new games
  readSettings() {
    try {
      return JSON.parse(localStorage.getItem(SET)) ?? {};
    } catch {
      return {};
    }
  }
  applySettings(over) {
    const s = Object.assign(G.state.settings, over);
    s.textSpeed ??= 1;
    G.audio.setVolumes({ music: s.music, sfx: s.sfx });
    G.input.sens = s.sens;
    G.input.invertY = s.invertY; // 'high' used to be the default that nobody chose, so in an older save it means Auto
    s.graphics ??= s.quality && s.quality !== 'high' ? s.quality : 'auto';
    if (!G.params.has('q') && s.graphics !== G.gfx.picked) G.gfx.setQuality(s.graphics);
    G.gfx.setSaver(s.frames === 'saver');
    G.gfx.setMeter(!!s.meter);
    document.documentElement.dataset.text = s.text ?? 'usual';
  }
  setSetting(k, v) {
    G.state.settings[k] = v;
    this.applySettings();
    try {
      localStorage.setItem(SET, JSON.stringify(G.state.settings));
    } catch {}
  }
  // ---- layers: {el, nav, close}
  push(el, navOpts = {}) {
    const nav = navOpts.nav ?? new Nav(el, navOpts);
    const L = { el, nav };
    el.classList.add('layer');
    if (!el.parentNode) this.root.append(el);
    this.layers.push(L);
    return L;
  }
  pop(L, { gone = 260 } = {}) {
    const i = this.layers.indexOf(L);
    if (i >= 0) this.layers.splice(i, 1);
    L.el.classList.add('leaving');
    const f = this.layers.at(-1);
    if (f) f.nav.frame = G.time.frame;
    setTimeout(() => L.el.remove(), gone);
  }
  // ---- contract
  async title() {
    const m = await this.mods.title;
    return m ? m.runTitle(this) : 'new';
  }
  async intro() {
    const m = await this.mods.intro;
    if (m) await m.runIntro(this);
  }
  async dialogue(lines) {
    if (typeof lines === 'string' && BEAT_IDS.includes(lines)) {
      await beat(lines);
      return 0;
    }
    return this.dlg.run(lines);
  }
  async openMenu(tab) {
    if (this.menuOpen) return;
    if (G.zone?.pause) return G.zone.pause();
    this.menuOpen = true;
    try {
      const m = await this.mods.menu;
      if (m) await m.runMenu(this, tab);
    } finally {
      this.menuOpen = false;
    }
  }
  async openShop(id) {
    const m = await this.mods.shop;
    if (m) await m.runShop(this, id);
  }
  toast(text, o) {
    this.hud.toast(text, o);
  }
  zoneCard(title, sub) {
    this.hud.zoneCard(title, sub);
  }
  prompt(text) {
    this.hud.prompt(G.mode === 'field' ? text : null);
  }
  async itemGet(o) {
    const m = await this.mods.item;
    if (m) await m.runItemGet(this, o);
  }
  async offer() {
    const m = await this.mods.offer;
    return m ? m.runOffer(this) : false;
  }
  async gameOver() {
    const m = await this.mods.title;
    return m ? m.runGameOver(this) : 'retry';
  }
  async ending() {
    const m = await this.mods.ending;
    if (m) await m.runEnding(this);
    setQuest('done');
    save(true);
  }
  letterbox(on) {
    this.bars.classList.toggle('on', !!on);
    this.box = !!on;
    this.hud.dim(!!on);
    if (!on) G.player?.releaseShot?.();
  }
  setHudVisible(v) {
    this.hud.setVisible(v);
  }
  savedToast() {
    this.hud.savedMark();
  }
  // ---- conversation staging
  hold(npcId) {
    this.held = npcId;
    this.hud.dim(true);
    const e = G.zone?.entities.get(npcId);
    if (e) this.look(e);
  }
  release() {
    this.held = null;
    this.hud.dim(false);
    if (this.shot) {
      this.shot = false;
      G.player.releaseShot?.();
    }
  }
  look(e) {
    const p = G.player;
    if (!p?.shotBetween) return;
    try {
      p.shotBetween(p.root ?? p.position, e.root ?? e.pos);
      this.shot = true;
    } catch (x) {
      if (!this._sw) console.warn('shotBetween', x.message);
      this._sw = 1;
    }
  }
  actorOf(id) {
    if (id === 'bram') return G.player?.char;
    const e = G.zone?.entities.get(id);
    return e?.actor?.play ? e.actor : e?.char?.play ? e.char : null;
  }
  gesture(id, clip, text = '') {
    const a = this.actorOf(id);
    if (!a) return;
    const c = clip ?? (/!/.test(text) && text.length < 90 ? 'Interact' : null);
    if (!c || (a.has && !a.has(c))) return;
    const back = id === 'bram' ? null : 'Idle';
    a.play(c, { loop: false, fade: 0.15, onEnd: () => a.play(back ?? 'Idle', { fade: 0.25 }) });
  }
  update(dt) {
    if (this.dev !== G.input.device) {
      this.dev = G.input.device;
      document.body.dataset.device = this.dev;
      refreshGlyphs(this.root);
    }
    this.scene?.(dt);
    this.hud.update(dt);
    this.coach.update(dt);
    this.touch?.update(dt);
    const L = this.layers.at(-1);
    if (L) {
      L.tick?.(dt);
      L.nav.update(dt);
    } else this.dlg.update(dt);
    for (const l of this.layers) if (l !== L) l.tick?.(dt);
    this.more.update(dt, L?.el);
  }
}
