// Boot, game loop and top-level flow. OWNER: core.
import * as THREE from 'three';
import { G, tickTimers } from './core/ctx.js';
import { Input } from './core/input.js';
import { Assets } from './core/assets.js';
import { Gfx } from './gfx/index.js';
import { Vfx } from './gfx/vfx.js';
import { Audio } from './audio/index.js';
import { UI } from './ui/index.js';
import { Player } from './actors/player.js';
import { ADVENTURE, PLACES, startBattles } from './adventure.js';
import { SkyRun } from './world/dash.js';
import { newState, load, save, hasSave, flag, setFlag } from './data/state.js';
import { joinParty, healAll } from './data/party.js';
import { beat } from './data/story.js';
import { mindTheBackground, takeResume } from './core/device.js';
import { playedToday } from './core/days.js';
import { arrived } from './core/door.js';
import { guard, note, notice, watch } from './core/trouble.js';
import { reached, waiting } from './data/vows.js';
import { checkOwned, locked, FREE_SPOT } from './core/edition.js';
import { RELEASE } from './version.js';

/** Play was pressed in another site's page, which the game then left */
const pressed = !ADVENTURE && arrived();
Object.assign(window, { G, THREE });
if (RELEASE) G.params.delete('dev');
const ZONES = { ...PLACES, dash: SkyRun },
  P = G.params;

G.flow = {
  busy: false,
  /** Leave the current zone and enter another at a named spawn */
  async goto(zoneId, spawn = 'default', { cover = 'fade', scene } = /** @type {any} */ ({})) {
    if (this.busy) return;
    if (locked(zoneId)) {
      if (!G.zone) return this.goto(FREE_SPOT.zone, FREE_SPOT.spawn, { cover });
      this.busy = true; // a parent may have said yes since the game started
      await checkOwned(1500);
      this.busy = false;
    }
    if (locked(zoneId)) {
      if (!(await G.ui.offer())) return;
    }
    this.busy = true;
    G.mode = 'transition';
    try {
      await this.travel(zoneId, spawn, cover, scene);
    } catch (e) {
      console.error(e);
      note(e, `travel to ${zoneId}`);
      notice('The way is blocked', 'That place could not be loaded. Your last save is safe.');
      throw e;
    } finally {
      this.busy = false;
    }
    if (zoneId === 'dash') playedToday();
    G.bus.emit('zone', zoneId);
  },
  /** scene: plays in the new place before the player takes over. It sets its first picture at once. */
  async travel(zoneId, spawn, cover, scene) {
    await G.gfx.cover(cover);
    G.vfx.clear();
    const old = G.zone;
    if (old) {
      G.player.root.removeFromParent();
      old.dispose();
    }
    const z = new ZONES[zoneId]();
    G.zone = z;
    await z.init();
    G.state.zone = zoneId;
    G.state.spawn = spawn;
    const s = z.spawns[spawn] ?? Object.values(z.spawns)[0];
    G.player.enter(z, s);
    G.gfx.setView(z.scene, G.player.camera, z.preset);
    G.audio.music(z.music);
    z.update(0);
    G.player.update(0);
    save(true);
    const playing = scene?.();
    await G.gfx.uncover(cover);
    await playing;
    this.busy = false;
    G.mode = 'field';
    G.ui.setHudVisible(true);
    if (!scene) G.ui.zoneCard(z.title); // a scene ends with the goal instead
  },
  /** Run a battle over the current field. source is the field enemy entity (removed on win). Returns the battle result. */
  async battle(encounter, { advantage = 'normal', arena, source, noFlee, music } = /** @type {any} */ ({})) {
    if (this.busy) return { result: 'busy' };
    this.busy = true;
    const before = G.mode,
      kept = JSON.stringify(G.state);
    let res;
    try {
      res = await this.fight(encounter, { advantage, arena, noFlee }, music);
      if (res.result === 'win' || res.result === 'flee') {
        await this.afterFight(res, source, before);
        return res;
      }
    } catch (e) {
      console.warn('battle', e);
      note(e, `battle ${encounter}`);
      G.state = JSON.parse(kept); // items used, wounds taken and anything won go back to how they were
      res = { result: 'broken' };
    } finally {
      this.busy = false;
    }
    // Lost, or something broke: wake at the last safe place. A broken fight gives nothing and costs nothing.
    if (res.result === 'lose') {
      const pick = await G.ui.gameOver();
      healAll();
      if (pick === 'title') {
        location.reload();
        return res;
      }
    }
    await this.goto(G.state.zone, G.state.spawn);
    if (res.result === 'broken')
      G.ui.toast('That fight broke off', { sub: 'Something went wrong. You lost nothing.', icon: 'bell' });
    return res;
  },
  async fight(encounter, opts, music) {
    G.mode = 'transition';
    G.input.freePointer();
    G.ui.prompt(null);
    G.ui.setHudVisible(false);
    G.audio.music(music ?? 'battle', { fade: 0.15 });
    await G.gfx.cover('shatter', 0.7);
    G.vfx.clear();
    G.mode = 'battle';
    const res = await G.battle.run(encounter, { ...opts, arena: opts.arena ?? G.zone?.arena ?? 'meadow' });
    G.state.stats.battles++;
    return res;
  },
  async afterFight(res, source, before) {
    const z = G.zone;
    if (res.result === 'win' && source) z.entities.remove(source);
    else source?.onFled?.();
    G.vfx.clear();
    if (z) {
      G.gfx.setView(z.scene, G.player.camera, z.preset);
      G.audio.music(z.music);
    }
    G.mode = before === 'cutscene' ? 'cutscene' : 'field';
    await G.gfx.uncover('fade', 0.4);
    G.ui.setHudVisible(true);
    G.player.invuln = 2;
    this.tellVows();
  },
  /** Once for each vow that can be chosen */
  tellVows() {
    const S = G.state,
      n = S.party.reduce((a, m) => a + reached(m).length, 0);
    if (n <= (S.vowsTold ?? 0)) return;
    S.vowsTold = n;
    const who = S.party.find(m => waiting(m));
    if (who)
      G.ui.toast(`${who.name} can make a vow`, { sub: 'Choose it on the Party page of the menu.', icon: 'bell' });
  },
  /** Wrap scripted scenes: control off, letterbox on */
  async cutscene(f) {
    const m = G.mode;
    G.mode = 'cutscene';
    G.player.setControl(false);
    G.ui.letterbox(true);
    try {
      return await f();
    } finally {
      G.ui.letterbox(false);
      G.player.setControl(true);
      G.mode = m === 'cutscene' ? m : 'field';
    }
  },
  async ending() {
    G.mode = 'ending';
    G.audio.music('ending');
    setFlag('finished');
    save(true);
    await G.ui.ending();
    location.reload();
  },
};

function step(rawDt) {
  // one frame of simulation
  const T = G.time;
  const dt = Math.min(rawDt, 1 / 20) * T.scale;
  T.dt = dt;
  T.now += dt;
  T.frame++;
  G.input.update(rawDt);
  tickTimers(dt);
  if (G.zone && G.player.zone === G.zone && G.mode !== 'battle' && G.mode !== 'menu' && G.mode !== 'title') {
    G.zone.update(dt);
    G.player.update(dt);
  }
  if (G.mode === 'field') {
    G.state.playtime += rawDt;
    if (G.input.consume('menu')) {
      G.input.freePointer();
      G.ui.openMenu();
    }
  }
  if (G.mode === 'battle') G.battle.update(dt);
  G.vfx.update(dt);
  G.ui.update(rawDt);
  G.audio.update(rawDt);
}
/** Headless/testing: advance the game without drawing. await G.sim(2) ; keys held via G.input.press/release */
G.sim = async (sec, fps = 30) => {
  G.manual = true;
  for (let i = 0; i < sec * fps; i++) {
    step(1 / fps);
    if (i % 3 === 0) await new Promise(r => setTimeout(r));
    else await null;
  }
};
G.draw = () => G.gfx.render(0.0001);

/** Milliseconds. A 120 Hz screen draws every second refresh: nobody asked it to run twice as hot. */
const FASTEST = 10;
/** The world stands still behind a menu, so most of its frames need not be drawn again */
let menuFrames = 0;
function behindMenu() {
  menuFrames = G.mode === 'menu' ? menuFrames + 1 : 0;
  return menuFrames > 20 && menuFrames % 10 > 0;
}

async function boot() {
  const bar = document.getElementById('bootbar'),
    msg = document.getElementById('bootmsg');
  try {
    G.canvas = document.getElementById('game');
    G.quality = P.get('q') ?? 'light';
    G.gfx = new Gfx(G.canvas);
    G.input = new Input(G.canvas);
    watch(G.canvas);
    mindTheBackground();
    G.state = newState();
    G.vfx = new Vfx();
    G.audio = new Audio({ adventure: ADVENTURE });
    G.ui = new UI(document.getElementById('ui'));
    G.assets = new Assets();
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => G.audio.unlock(), { once: true });
    await G.assets.loadAll(p => {
      bar.style.width = p * 100 + '%';
    });
    if (ADVENTURE) G.battle = startBattles();
    G.player = new Player();
    G.gfx.setQuality(P.get('q') ?? 'auto');
    const frame = guard(dt => {
      step(dt);
      if (G.scene && !behindMenu()) G.gfx.render(dt);
    });
    let last = performance.now();
    const loop = t => {
      requestAnimationFrame(loop);
      if (G.manual) {
        last = t;
        return;
      }
      const held = G.gfx.pacer.held && (G.mode !== 'title' || G.gfx.pacer.saver);
      if (t - last < (held ? 1000 / 30 - 4 : FASTEST)) return;
      let dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      // a screen's refreshes are even, but browsers round the time they give for them: uneven steps would show as a tremble
      if (!held && Math.abs(dt - 1 / 60) < 0.0025) dt = 1 / 60;
      if (held && Math.abs(dt - 1 / 30) < 0.006) dt = 1 / 30;
      frame(dt);
    };
    requestAnimationFrame(loop);
    await Promise.all([checkOwned(), G.gfx.whole()]);
    document.body.classList.add('upright'); // the title can be read either way up
    document.getElementById('boot').remove();
    G.ready = true;
    G.bus.emit('ready');
    // ?dev=1&zone=undercroft&spawn=hall&battle=enc&party=all&flags=a,b jumps straight in
    if (P.has('dev')) {
      document.body.classList.remove('upright');
      const party = (P.get('party') ?? 'bram,odile,sable').split(',');
      party.forEach(joinParty);
      (P.get('flags') ?? '')
        .split(',')
        .filter(Boolean)
        .forEach(f => setFlag(f));
      if (P.has('glide')) G.state.abilities.glide = true;
      if (P.has('quest')) G.state.quest = P.get('quest');
      if (P.get('zone') !== 'none') await G.flow.goto(P.get('zone') ?? 'overworld', P.get('spawn') ?? undefined);
      G.bus.emit('dev');
      if (P.has('battle')) G.flow.battle(P.get('battle'), { arena: P.get('arena') ?? undefined });
      return;
    }
    G.mode = 'title';
    G.audio.music('title');
    const resume = takeResume();
    const pick =
      !ADVENTURE && (resume || pressed) ? 'run' : ADVENTURE && resume && hasSave() ? 'continue' : await G.ui.title();
    if (pick !== 'run') document.body.classList.remove('upright');
    const settings = G.state.settings;
    if (pick === 'run') {
      G.state = { ...newState(), settings };
      joinParty('bram');
      await G.flow.goto('dash');
      return;
    }
    const s = pick === 'continue' ? load() : null;
    G.state = s ?? { ...newState(), settings };
    if (!s) joinParty('bram');
    // the story before the game is told in the village itself; a player who left in the middle sees it again
    const begin = !flag('opened_eyes') && G.state.quest === 'wake';
    await G.flow.goto(G.state.zone, G.state.spawn, { scene: begin ? () => G.ui.intro() : undefined });
    if (begin) beat('opening');
  } catch (e) {
    console.error(e);
    note(e, 'start');
    if (msg) msg.textContent = 'Something stopped the game from starting: ' + e.message;
    G.failed = e;
  }
}
boot();
