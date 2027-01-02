// The Sky Run: Leo runs by himself down three lanes with a baby dragon on his helmet and its mother behind them, steered with one thumb. Made for a phone held upright.
// The road and its layouts are in dash/course.js, the rules in dash/rules.js, what is kept in dash/growth.js, the place in dash/build.js.
// This file draws the rules: it moves Leo, the dragons (dash/dragons.js), the strays and the camera, and shows the cards.
import * as THREE from 'three';
import { G, clamp, damp, dampAngle, lerp, smooth, wait } from '../core/ctx.js';
import { calmMotion } from '../core/device.js';
import { slip } from '../core/trouble.js';
import { ENEMIES } from '../data/encounters.js';
import { strayName } from '../data/strays.js';
import { createActor } from '../actors/character.js';
import { snd, fx, shake, solidBox, sys, V } from '../actors/field/common.js';
import { Zone } from './zone.js';
import { DashHud, pauseCard, resultCard } from '../ui/dash.js';
import { mapCard } from '../ui/worldmap.js';
import { albumCard, packCard, wardrobeCard, errandsCard } from '../ui/dashbook.js';
import { Swipes } from '../ui/swipes.js';
import { checkOwned, locked, sells } from '../core/edition.js';
import { layOut, roadOf, ROADS, HOME, LANE, FINISH, START, GIFTS, GRAB } from './dash/course.js';
import { Dash } from './dash/rules.js';
import { isOpen, load, keep, friendship, settle, offers, choose } from './dash/growth.js';
import { CAPES, SHELVES, worn, zeal, gotHome, hatOf } from './dash/wardrobe.js';
import { today, dayOf, dayCourse, stretch, stretchRoad, PRESENT, pin } from './dash/extras.js';
import { COMPANY, comes } from './dash/company.js';
import { ADVENTURE } from '../adventure.js';
import { hurdles, glintSwarm, planks } from './dash/build.js';
import { PLACES } from './dash/places.js';
import { Chaser, Toast } from './dash/dragons.js';

const SCALE = [0, 2, 4, 7, 9, 12]; // the climb of a chain of glints
/** Has the one payment been made, where there is a shop? */
const bought = () => sells() && !shut(HOME.id);
/** A short buzz in the hand, where the device can */
const buzz = ms => !calmMotion() && navigator.vibrate?.(ms);
const shut = id => locked(`dash:${id}`);
/** Set while a run from extras.js is on, because each of its stretches is built afresh: {kind: 'long', turn, n, last} or {kind: 'day', day} */
let extra = null;
/** Which roads they may run now */
const theirs = kept => id => isOpen(kept, id) && !shut(id);
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _e = V(),
  _f = V(),
  UP = V(0, 1, 0),
  TAU = Math.PI * 2;

export class SkyRun extends Zone {
  id = 'dash';
  music = 'skystair';
  title = '';
  /** Nothing here belongs to the adventure: the game is not saved while in this place */
  apart = true;
  /** and it has a Toast of its own */
  noToast = true;
  /** Everything here goes by fast, so its shadows are drawn every frame */
  quick = true;
  /** While he runs, nothing about the picture is tried out */
  get still() {
    return this.run?.state === 'running';
  }
  /** @type {*} Toast's mother at her nest, on the road that ends there */
  home = null;
  async build() {
    this.kept = load(bought());
    // a road that is no longer theirs, as after a refund, is left for the last free one
    while (shut(this.kept.road)) this.kept.road = ROADS[ROADS.indexOf(roadOf(this.kept.road)) - 1].id;
    const way = (this.way =
        extra?.kind === 'long'
          ? stretchRoad(this.kept, shut, extra.turn, extra.n)
          : extra
            ? extra.day.road
            : roadOf(this.kept.road)),
      place = PLACES[way.id];
    this.preset = place.preset;
    this.music = place.music ?? this.music;
    place.build(this, way);
    solidBox(this, this.#at(START, 0, -0.5), V(12, 1, 12));
    this.hurdles = hurdles(this, way, place.shapes, place.paints);
    this.planks = planks(this, way);
    this.glints = glintSwarm(this, way);
    this.mother = new (place.chaser ?? Chaser)(this);
    this.toast = new Toast(this);
    this.wearing = {};
    this.spawns = { start: { pos: this.#at(START), yaw: this.way.heading(START) } };
    this.view = { pos: V(), look: V(), cut: true };
    this.pals = [];
    this.hud = new DashHud({
      way,
      onPause: () => this.pause(),
      pages: {
        map: () => this.map(),
        pack: () => this.#page(() => this.#pack()),
      },
    });
    this.swipes = new Swipes(a => this.#act(a));
    // a call, a message or another app: nobody should come back to a knock
    this.away = () => this.run.state === 'running' && this.pause().catch(e => slip(e, 'the pause'));
    addEventListener('blur', this.away);
    document.addEventListener('visibilitychange', this.away);
    this.#fresh();
  }
  /** How much of the music plays: all of it with her at his heels */
  get heat() {
    return this.run?.near > 0 || this.run?.state === 'done' ? 1 : this.run?.state === 'running' ? 0.55 : 0.2;
  }
  #at(d, off = 0, up = 0, out = V()) {
    const p = this.way.at(d, off, up);
    return out.set(p.x, p.y, p.z);
  }
  /** Sets out the next run and waits for a tap */
  #fresh() {
    const last = extra?.last,
      friend = comes(this.kept),
      push = zeal(this.kept.ranks) + (COMPANY[friend]?.push ?? 0);
    if (last) extra.last = null;
    this.run = new Dash(
      extra?.kind === 'long'
        ? stretch(this.way, extra.turn, extra.n, push)
        : extra
          ? dayCourse(extra.day, push)
          : layOut(this.kept.tries[this.way.id] ?? 0, this.way, { push }),
      this.kept.ranks,
      this.kept.learned,
      this.kept.runs ? 0 : 1,
      Object.fromEntries(Object.keys(this.kept.strays).map(id => [id, friendship(this.kept, id)])),
      friend,
    );
    for (const p of this.pals) this.#sendOff(p);
    // all who will be met are built now, behind the wipe, and not in the middle of a run
    this.pals = this.run.strays.map(s => this.#bring(s));
    if (friend) this.pals.push(this.#bring({ id: friend, state: 'caught', along: true }));
    this.hurdles.lay(this.run.rows);
    this.planks.show(this.run.course.gaps);
    this.mother.fresh();
    this.home?.fresh();
    this.toast.grow(this.kept.ranks);
    G.audio.music(this.music); // the nest ends on another song
    this.#dress();
    this.chain = { n: 0, t: -9 };
    this.view.cut = true;
    this.after = 0;
    this.easeIn = 1;
    this.pose = { lean: 0, yaw: this.way.heading(START) };
    this.ending = false;
    this.#ready();
    if (!last) return;
    this.run.follow(last);
    this.hud.go();
    this.hud.say(`${Math.round(this.run.total)} so far. Now faster!`);
  }
  #ready() {
    this.hud.start(this.run, this.kept, extra ? null : today(this.kept, shut));
  }
  /** The end of a stretch: through the arch and out onto another road, still running */
  async #through() {
    extra = { ...extra, n: extra.n + 1, last: this.run };
    await G.flow.goto('dash', 'start', { cover: 'iris' });
  }
  #act(a) {
    if (G.mode !== 'field' || G.flow.busy) return;
    if (this.run.state === 'ready') {
      this.run.go();
      this.hud.go();
      this.mother.roar();
      snd('toast_cheep', G.player.position);
      return;
    }
    this.run.act(a === 'tap' ? 'jump' : a);
  }
  #keys() {
    const i = G.input;
    for (const [key, a] of [
      ['left', 'left'],
      ['right', 'right'],
      ['up', 'jump'],
      ['jump', 'jump'],
      ['down', 'roll'],
      ['pound', 'roll'],
    ])
      if (i.consume(key)) return this.#act(a);
    if (i.consume('confirm') && this.run.state === 'ready') this.#act('tap');
  }
  async pause() {
    if (G.mode !== 'field' || this.ending || G.flow.busy) return;
    const pick = await pauseCard();
    if (pick === 'leave') {
      // what was earned so far is theirs
      if (this.run.state === 'running') {
        settle(this.kept, this.run, 0, theirs(this.kept));
        keep(this.kept);
      }
      return this.leave();
    }
    this.easeIn = 0; // the run comes back up to speed, so nobody is thrown straight into a hurdle
    this.swipes.letGo();
  }
  /** Opens one of the pages of the ready screen, where nothing is running yet */
  async #page(open) {
    if (G.mode !== 'field' || this.run.state !== 'ready' || G.flow.busy) return;
    const friend = comes(this.kept);
    await open();
    this.swipes.letGo();
    if (this.run.state !== 'ready') return;
    if (comes(this.kept) === friend) return this.#ready();
    keep(this.kept);
    this.#fresh();
  }
  /** What Leo carries: the album, the errands and the wardrobe. Each leads back to it. */
  async #pack() {
    for (;;) {
      const to = await packCard({ kept: this.kept, has: theirs(this.kept) });
      if (to === 'album') {
        await albumCard({ kept: this.kept });
        keep(this.kept); // somebody may have been asked along
      } else if (to === 'errands') await errandsCard({ kept: this.kept, has: theirs(this.kept) });
      else if (to === 'wardrobe') await this.#wardrobe();
      else if (to === 'leave') return this.leave();
      else return null;
    }
  }
  /** Leo and Toast are in plain sight above the card, so what is tried on is shown on them */
  async #wardrobe() {
    const look = shelf => {
      this.trying = shelf;
      this.#show(G.player, 0);
    };
    look('hat');
    await wardrobeCard({
      kept: this.kept,
      look,
      show: (shelf, id) => this.#wear(shelf, id),
      save: () => keep(this.kept),
    });
    this.#dress();
    look(null);
  }
  #wear(shelf, id) {
    if (this.wearing[shelf] === id) return;
    this.wearing[shelf] = id;
    if (shelf === 'hat') this.toast.wear(id);
    else G.player.char.dress('Knight_Cape', CAPES[id].dye && { from: 0, width: 40, ...CAPES[id].dye }, id);
  }
  #dress() {
    for (const shelf in SHELVES) this.#wear(shelf, worn(this.kept, shelf));
  }
  /** The map, before a run. Nothing happens if the same road is picked. */
  async map() {
    if (G.mode !== 'field' || this.run.state !== 'ready' || G.flow.busy) return;
    await this.#travel();
    this.swipes.letGo();
  }
  /** Shows the map and goes where the player points. Returns whether that was somewhere else. */
  async #travel() {
    const here = extra ? null : this.way,
      day = today(this.kept, shut);
    pin(this.kept, day);
    keep(this.kept);
    // the release has no such button: it is for whoever tries the game on its page
    let to = await mapCard({ kept: this.kept, here, day, openAll: ADVENTURE });
    if (to === 'all') {
      this.kept.all = 1;
      keep(this.kept);
      to = await mapCard({ kept: this.kept, here, day: today(this.kept, shut) });
    }
    if (to === 'long' || to === 'day') return this.#extra(to);
    if (!to || (to === this.way.id && !extra)) return false;
    return this.#goTo(to);
  }
  /** Changes to another road, once it is paid for. Returns whether he is there. */
  async #goTo(to, walk) {
    if (shut(to)) await checkOwned(1500); // a parent may have said yes since the game started
    if (shut(to) && !(await G.ui.offer('roads'))) return false;
    this.kept.paid = bought();
    if (!isOpen(this.kept, to)) return false;
    if (walk)
      await mapCard({ kept: this.kept, here: this.way, day: today(this.kept, shut), fresh: roadOf(to), walk: true });
    extra = null;
    this.kept.road = to;
    keep(this.kept);
    await G.flow.goto('dash', 'start', { cover: 'iris' });
    return true;
  }
  async #extra(kind) {
    extra = kind === 'long' ? { kind, turn: this.kept.long.tries ?? 0, n: 0 } : { kind, day: today(this.kept, shut) };
    await G.flow.goto('dash', 'start', { cover: 'iris' });
    return true;
  }
  leave() {
    location.reload();
  }

  // ---------------------------------------------------------------- every frame: called by the player in place of walking
  drive(P, dt) {
    if (dt <= 0) {
      this.#show(P, 0);
      return;
    }
    if (G.mode === 'field') this.#keys();
    const R = this.run;
    this.easeIn = Math.min(1, this.easeIn + dt * 0.9);
    const k = lerp(0.25, 1, this.easeIn);
    // nothing moves while a place is being changed, but he does run on through an arch
    if (!G.flow.busy || R.passed) for (const n of R.step(dt * k)) this.#on(n, P);
    if (R.state === 'done' || R.state === 'caught') {
      this.after += dt;
      if (!this.ending)
        this.#end().catch(e => {
          slip(e, 'the end of a run');
          G.mode = 'field';
          this.#fresh(); // whatever broke, he can run again
        });
    }
    this.#show(P, dt);
    this.hud.update(R, dt);
  }
  #on(n, P) {
    const p = P.position;
    if (n.what === 'side') snd('dash', p, { volume: 0.35, pitch: 1.5 });
    if (n.what === 'jump') {
      snd('jump', p);
      fx('jump', p);
      P.char.play('Jump_Start', { loop: false, fade: 0.05, speed: 1.9 });
    }
    if (n.what === 'fly') {
      snd('dragon_wing', p, { pitch: 1.6 });
      snd('toast_cheep', p);
      fx('jump', p, { scale: 1.6 });
      buzz(30);
      this.toast.do('Fly', 3);
      this.hud.say('Hold on to Toast!');
    }
    if (n.what === 'roll') {
      snd('roll', p);
      fx('dash', p, { dir: V(Math.sin(P.yaw), 0, Math.cos(P.yaw)) });
      P.char.play('Sit_Floor_Idle', { fade: 0.08 });
    }
    if (n.what === 'land') {
      snd('land', p, { volume: 0.5, surface: 'stone' });
      fx('land', p, { scale: 0.6 });
    }
    if (n.what === 'glint') {
      const now = G.time.now,
        c = this.chain;
      c.n = now - c.t < 0.9 ? Math.min(c.n + 1, SCALE.length - 1) : 0;
      c.t = now;
      this.#at(n.glint.d, n.glint.off, n.glint.h, _a);
      snd('glint', _a, { pitch: 2 ** (SCALE[c.n] / 12), volume: 0.7 });
      fx('glint', _a, { color: 0xffd25e, scale: 0.55 }); // small, because it goes off over his back
    }
    if (n.what === 'hit' || n.what === 'fall' || n.what === 'caught') this.#hurt(n, P);
    if (n.what === 'saved') {
      snd('block', p);
      fx('guard', _a.copy(p).setY(p.y + 1.1), { color: 0x8ff2ff, scale: 0.55 });
      shake(0.2, 0.2);
      this.#smash(n);
      this.hud.say('Saved!');
    }
    if (n.what === 'through') {
      snd('puzzle_solved');
      this.#through().catch(e => slip(e, 'the next stretch'));
    }
    if (n.what === 'big') {
      this.mother.roar();
      this.hud.say(n.say);
    }
    if (n.what === 'mended') {
      snd('toast_cheep', p);
      this.hud.say('His shell has mended');
    }
    if (n.what === 'smash') {
      this.toast.do('Fire', 0.9);
      snd('dragon_fire', p, { pitch: 1.7, volume: 0.7 });
      this.#smash(n, 'fire_puff');
      shake(0.16, 0.15);
    }
    if (n.what === 'mark') {
      this.#at(n.row.d, (n.row.kinds.findIndex(Boolean) - 1) * LANE, 0.3, _a);
      if (n.row.mark === 'reach') this.mother.reach(n.row);
      else if (n.row.mark === 'flame') this.mother.spit(n.row);
      else if (n.row.mark === 'swoop') {
        this.mother.swoop(n.row);
        this.hud.say('She dives! Get down!');
        buzz(40);
      } else snd('crystal', _a, { volume: 0.5, pitch: 1.5 });
    }
    if (n.what === 'snatch') {
      this.mother.snatch(n);
      this.hud.say('She is coming for you!');
      buzz(30);
    }
    if (n.what === 'lunge') {
      this.mother.lunge();
      snd('toast_cheep', p);
      shake(0.08, 0.3);
    }
    if (n.what === 'singed') {
      this.mother.ouch();
      this.toast.do('Fire', 0.6);
      if (!this.home) this.hud.say("She fears Toast's fire!"); // the Warden is behind them, where nobody sees him flinch
    }
    if (n.what === 'grab') {
      snd('dragon_wing', p, { volume: 1, pitch: 0.7 });
      buzz(80);
      fx('dust', p, { scale: 1.2 });
      this.hud.say('Swipe to break free!', 9); // until he is, or she lets go
    }
    if (n.what === 'wriggle') {
      if (n.n > GRAB.wriggles) return;
      // Toast does his part
      this.toast.do('Fire', 0.5);
      snd('toast_cheep', p);
      this.toast.root.getWorldPosition(_a).y += 0.5;
      fx('fire_puff', _a, { scale: 0.45 });
      buzz(25);
      if (n.n < GRAB.wriggles) return;
      this.mother.ouch();
      this.hud.say('She is letting go!');
    }
    if (n.what === 'dropped') {
      this.mother.drop();
      fx('land', p, { scale: 1.1 });
      buzz(40);
      if (n.free) this.toast.do('Cheer', 1.1);
      const spare = this.run.hearts + this.run.ward + this.run.rescue;
      this.hud.say(
        n.free ? 'You got away from her!' : spare ? 'Stay on your feet!' : 'One more knock and she has you!',
      );
    }
    if (n.what === 'volley') {
      this.mother.volley(n.rows);
      this.hud.say('Dodge her fire!');
      buzz(40);
    }
    if (n.what === 'flame') {
      this.#at(n.row.d, (n.row.kinds.indexOf('flame') - 1) * LANE, 0.1, _a);
      fx('ember', _a, { scale: 0.6, clean: true });
      snd('dragon_burst', _a);
      shake(0.07, 0.12);
    }
    if (n.what === 'dodged') {
      snd('toast_cheep', p);
      this.toast.do('Cheer', 1.1);
      this.hud.say('Nice dodging!');
    }
    if (n.what === 'under') {
      snd('toast_cheep', p);
      this.toast.do('Cheer', 1.1);
      this.hud.say('Right over your head!');
    }
    if (n.what === 'strike') this.#strike(n.row);
    if (n.what === 'reach') this.#claws(n.row);
    if (n.what === 'rescue') {
      const q = this.pals.find(q => q.stray.along);
      snd('resonance_ready', p);
      buzz(50);
      fx('levelup', p, { color: 0xffe08a });
      shake(0.3, 0.4);
      G.gfx.flash(0xffe9b0, 0.2, calmMotion() ? 0.08 : 0.3);
      this.#smash(n);
      this.hud.say(`${strayName(q.stray.id)} got you away!`);
    }
    if (n.what === 'lesson') this.hud.lesson(n.act, n.to);
    if (n.what === 'stray') this.#meet(n.stray);
    if (n.what === 'strayhop') snd('bounce', this.#pal(n.stray)?.pos, { volume: 0.5, pitch: 1.3 });
    if (n.what === 'catch') {
      const q = this.#pal(n.stray);
      snd('resonance_ready', p);
      buzz(20);
      fx('levelup', q?.pos ?? p, { scale: 0.4 });
      q?.actor.play('Taunt', { loop: false });
      this.toast.do('Cheer', 1.2);
      snd('toast_cheep', p);
      this.hud.caught(n.gift, GIFTS[n.gift].text);
    }
    if (n.what === 'miss') {
      this.hud.say('It got away');
      const q = this.#pal(n.stray);
      if (q) q.off = true;
    }
  }
  #hurt(n, P) {
    const p = P.position;
    snd('hurt', p);
    buzz(n.what === 'caught' ? 120 : 50);
    fx('hurt', _a.copy(p).setY(p.y + 1.1), { color: 0xff6b57, scale: 0.55 });
    shake(0.4, 0.3);
    G.gfx.hitStop(0.07);
    P.char.flash(0xff6b57, 1);
    this.#smash(n);
    if (n.what === 'caught') return;
    P.char.play('Hit_A', { loop: false, fade: 0.05, speed: 1.6 });
    this.toast.do('Hit_A', 0.5);
    snd('dragon_roar', this.mother.root.position, { volume: 0.7, pitch: 1.15 });
    const who = this.home ? 'He' : 'She';
    this.hud.say(
      // in a dive, or ahead of him spitting fire, she is not behind him yet
      this.mother.dive
        ? 'She got you! Stay on your feet'
        : `${who} is ${gotHome(this.kept) && !this.home ? 'gaining on' : 'right behind'} you! Stay on your feet`,
    );
  }
  /** Lightning comes down in every lane it has marked */
  #strike(row) {
    row.kinds.forEach((k, i) => {
      if (k !== 'strike') return;
      const p = this.#at(row.d, (i - 1) * LANE, 0.1);
      G.vfx.bolt(p.x, p.y + 30, p.z, p.x, p.y, p.z, {
        width: 0.3,
        life: 0.3,
        jag: 0.28,
        branches: 3,
        glow: 2,
        points: 15,
      });
      fx('ember', p, { scale: 0.9, clean: true });
      snd('volt', p, { volume: 0.9 });
    });
    snd('thunder', null, { volume: 0.7 });
    shake(0.18, 0.25);
    G.gfx.flash(0xcfe0ff, 0.14, calmMotion() ? 0.05 : 0.14);
  }
  /** They close on the lane they marked, all along it */
  #claws(row) {
    const lane = row.kinds.indexOf('reach');
    for (let i = 0; i < 4; i++)
      fx('land', this.#at(row.d + 1 + (i * row.len) / 4, (lane - 1) * LANE, 0.1, _a), { scale: 1.2 });
    snd('crumble_fall', _a, { volume: 0.7 });
    shake(0.16, 0.25);
  }
  #smash(n, how = 'break_wood') {
    if (!n.row || n.row.mark === 'swoop') return;
    this.#at(n.row.d, (n.lane - 1) * 2.3, 0.7, _a);
    snd(n.row.kinds[n.lane] === 'bar' ? 'break_wood' : 'crumble_fall', _a);
    // small, for he runs on through it and is to be seen; and only what is made of something breaks
    const solid = ['low', 'bar', 'wall', 'log', 'ball'].includes(n.row.kinds[n.lane]);
    if (solid || how !== 'break_wood') fx(how, _a, { scale: 0.8 });
    fx('dust', _a, { scale: 0.7 });
    this.hurdles.lay(this.run.rows);
  }

  // ---------------------------------------------------------------- strays
  #pal(stray) {
    return this.pals.find(p => p.stray === stray);
  }
  /** Builds a creature, and keeps it out of sight until it is met */
  #bring(stray) {
    const d = ENEMIES[stray.id],
      actor = createActor(d.actor, { look: d.look, scale: (d.scale ?? 1) * 0.85 }),
      root = new THREE.Group();
    root.add(actor.root);
    this.root.add(root);
    actor.play('Running_A');
    root.position.copy(this.#at(START, 0, -300, _a));
    return { stray, actor, root, pos: root.position, t: 0 };
  }
  #meet(stray) {
    snd('secret', null, { volume: 0.5 });
    this.hud.say(`Catch the ${strayName(stray.id)}!`);
  }
  #sendOff(p) {
    p.root.removeFromParent();
    p.actor.dispose?.();
    if (p.blob) sys(this).blobs.remove(p.blob);
  }
  #strays(dt) {
    const R = this.run;
    let n = 0;
    for (const p of [...this.pals]) {
      const s = p.stray;
      if (s.state === 'waiting') {
        p.root.visible = R.state === 'ready'; // drawn once before the run, far below, so that the graphics card knows it
        continue;
      }
      p.root.visible = true;
      p.blob ??= sys(this).blobs.add({ pos: V(), r: 0.7 });
      p.t += dt;
      if (s.state === 'running') {
        const hop = Math.sin((1 - s.hop / 0.34) * Math.PI) * (s.hop > 0 ? 1.1 : 0) + Math.abs(Math.sin(p.t * 9)) * 0.28;
        this.#at(s.d, s.off, hop, p.pos);
        p.root.rotation.y = this.way.heading(s.d);
      } else if (s.along && R.state === 'ready') {
        this.#at(R.d + 0.9, 1.5, 0, p.pos);
        p.root.rotation.y = this.way.heading(R.d);
        p.root.scale.setScalar(0.5);
        p.actor.play('Idle');
      } else if (s.state === 'caught') {
        // at his sides and small, so that none of them comes between him and the camera
        const back = 0.7 + 1.1 * n++,
          side = n % 2 ? 1 : -1;
        this.#at(
          R.d - back,
          R.off + side * (1.15 + 0.1 * n),
          Math.max(0, R.h) * 0.8 + Math.abs(Math.sin(p.t * 9 + n)) * 0.3,
          _a,
        );
        p.pos.lerp(_a, 1 - Math.exp(-14 * dt));
        p.root.rotation.y = this.way.heading(R.d);
        p.root.scale.setScalar(damp(p.root.scale.x, 0.42, 5, dt));
        if (p.actor.currentName !== 'Running_A' && p.t > 1) p.actor.play('Running_A');
      } else {
        // missed: it hops off the road and away
        p.gone = (p.gone ?? 0) + dt;
        const side = s.off < 0 || (s.off === 0 && s.lane < 1) ? -1 : 1;
        this.#at(s.d + p.gone * 6, s.off + side * p.gone * 8, Math.sin(Math.min(1, p.gone) * Math.PI) * 2.5, p.pos);
        if (p.gone > 1) {
          this.pals.splice(this.pals.indexOf(p), 1);
          this.#sendOff(p);
          continue;
        }
      }
      p.blob.pos.copy(p.pos).y =
        this.way.at(s.state === 'running' ? s.d : R.state === 'ready' ? R.d + 0.9 : R.d - 2).y + 0.02;
      p.actor.update(dt);
    }
  }

  // ---------------------------------------------------------------- putting everything where the rules say
  #show(P, dt) {
    const R = this.run,
      o = this.pose,
      home = this.home && R.state === 'done',
      far = home ? 17 : 13,
      over = R.state === 'done' ? Math.min(far, this.after * 7) : 0,
      d = R.d + over,
      off = home ? lerp(R.off, -0.7, over / far) : R.off; // to one side, so that the nest is seen past him
    const p = this.#at(d, off, R.h, P.body.position);
    P.speed = R.speed;
    const slide = clamp((R.lane - 1) * 2.3 - R.off, -1, 1);
    // off is to the runner's right, and a yaw turns him to his left
    const yaw = this.way.heading(d) - slide * 0.45;
    P.yaw = o.yaw = dt ? dampAngle(o.yaw, R.state === 'ready' ? this.way.heading(d) : yaw, 16, dt) : yaw;
    o.lean = damp(o.lean, slide * 0.28, 14, dt);
    this.#clip(P, over >= far);
    this.#steps(p, dt);
    P.squashG.scale.set(1, 1, 1);
    // a slide: down on his back, feet first and a little sideways, so that it is seen from behind
    const k = (o.slide = dt ? damp(o.slide ?? 0, R.roll > 0.08 ? 1 : 0, R.roll > 0 ? 22 : 13, dt) : 0);
    P.spinG.position.y = lerp(1.05, 0.68, k);
    P.spinG.rotation.set(lerp(R.state === 'running' ? 0.12 : 0, -1, k), 1.05 * k, o.lean + 0.2 * k, 'YXZ');
    if (k > 0.5 && R.roll > 0 && G.time.frame % 3 === 0)
      fx('dust_skid', p, { dir: V(Math.sin(P.yaw), 0, Math.cos(P.yaw)) });
    P.root.position.copy(p);
    P.root.rotation.y = P.yaw;
    P.char.update(dt);
    // he glows for as long as nothing can hurt him again, and never goes out of sight
    if (R.safe > 0 && R.state === 'running' && Math.sin(G.time.now * 22) > 0.3) P.char.flash(0xfff0d8, 0.35);
    P.blob.pos.copy(p).y = this.way.at(d).y + 0.02;
    P.blob.visible = !R.flying && !R.course.gaps.some(g => d > g.a && d < g.b);
    P.blob.r = 0.8;
    P.ringM.visible = false;
    if (R.ram > 0 && R.h < 0.5 && G.time.frame % 4 === 0) fx('dust', p, { scale: 0.6 });
    this.mother.update(dt, R, d, this.after);
    this.home?.update(dt, R.state === 'done' ? this.after : 0, d);
    // at the nest he goes to his mother by himself
    const goes = home ? clamp((this.after - 2.5) / 1.3) : 0;
    this.toast.update(dt, P, R, goes, this.home?.lap);
    this.#strays(dt);
    this.glints.show(R, d, dt);
    this.hurdles.show(d);
    this.#camera(P, dt, d);
    if (G.gfx.focusTarget !== undefined) G.gfx.focusTarget = P.position;
  }
  /** His footsteps, by the distance he runs */
  #steps(p, dt) {
    const R = this.run;
    if (R.state !== 'running' || R.h > 0 || R.roll > 0) return;
    this.stride = (this.stride ?? 0) + R.speed * dt;
    if (this.stride < 2.5) return;
    this.stride %= 2.5;
    this.foot = !this.foot;
    const surface = PLACES[this.way.id].step ?? 'stone';
    snd(`step_${surface}`, p, { volume: 0.34, pitch: this.foot ? 1.04 : 0.94 });
    if (this.foot) fx('step', p, { surface });
  }
  #clip(P, there) {
    const R = this.run,
      c = P.char,
      now = c.currentName;
    if (R.state === 'ready') return c.play('Idle');
    if (R.state === 'done' && there) return now === 'Cheer' ? null : c.play('Cheer', { loop: true, fade: 0.2 });
    if (R.state === 'caught') return c.play('Death_A', { loop: false, restart: false, fade: 0.05, speed: 1.5 });
    if (R.h > 0.05 || R.vy < -1) {
      if (now !== 'Jump_Start' || R.vy < 0) c.play('Jump_Idle', { fade: 0.2 });
    } else if (R.roll <= 0 && R.slow <= 0.1) c.play('Running_A', { fade: 0.12, speed: Math.max(1.2, R.speed / 6.2) });
    return null;
  }
  /** From behind him to in front of him or back, round him and never through him, so that he stays in the picture. k: 0..1. Changes the place and the look of the camera that are passed in. */
  #round(k, d, from, pos, look) {
    const o = this.#at(d, this.run.off, 0),
      yaw = this.way.heading(d),
      turn = q => {
        const x = q.x - o.x,
          z = q.z - o.z;
        return { a: Math.atan2(x, z) - yaw, r: Math.hypot(x, z), y: q.y };
      },
      A = turn(from.pos),
      B = turn(pos),
      e = k * k * (6 - 8 * k + 3 * k * k); // behind him soon, so that left and right are what they seem, and settling slowly
    // always past the same side of him, which is the one the camera stands on before a run
    const side = q => ((q % TAU) + TAU) % TAU,
      a = yaw + lerp(side(A.a), side(B.a), e),
      r = lerp(A.r, B.r, e);
    pos.set(o.x + Math.sin(a) * r, lerp(A.y, B.y, e) + Math.sin(Math.PI * e) * 0.6, o.z + Math.cos(a) * r);
    // on the way round the eye is on him, and not on what lies ahead or behind
    o.y += 1.3 + this.run.h;
    const old = smooth(0.4, 0, e),
      now = smooth(0.6, 1, e);
    _c.copy(o).addScaledVector(_d.copy(from.look).sub(o), old);
    look.copy(_c.addScaledVector(_d.copy(look).sub(o), now));
  }
  #camera(P, dt, d) {
    const R = this.run,
      C = P.camera,
      W = this.view,
      tall = C.aspect < 0.9,
      near = clamp((17 - R.behind) / 14),
      seen = R.state === 'done' && !this.home && this.after > 0.3; // from in front, a moment after he is through
    let pos, look, fov, k;
    if (this.trying) {
      // above the wardrobe's card: him from behind for a cape, and Toast's face for a hat
      const back = this.trying === 'cape';
      pos = this.#at(d + (back ? -6.4 : 4.4), back ? -1.6 : -1, back ? 2.6 : 2.9, _a);
      look = this.#at(d, 0, tall ? (back ? 0.1 : 1.6) : 1.6, _b);
      fov = tall ? 50 : 46;
      k = 30;
    } else if (R.state === 'ready') {
      // in front of him, looking back at who is coming
      pos = this.#at(d + (tall ? 6.4 : 5.4), tall ? -1.1 : -2.4, 1.5, _a);
      look = this.#at(d - 3, tall ? 0.3 : 1.4, tall ? 1.9 : 1.6, _b);
      fov = tall ? 58 : 46;
      k = 30;
    } else if (seen) {
      pos = this.#at(FINISH + 21, R.off * 0.7 + (tall ? -1.2 : -3.4), 2.6, _a);
      look = this.#at(FINISH + 5, R.off * 0.8, 1.9, _b);
      fov = tall ? 56 : 46;
      k = 14;
    } else {
      const back = tall ? lerp(7.4, 11.6, near) : lerp(7.6, 11, near),
        up = tall ? lerp(5, 7.8, near) : lerp(4, 6.4, near);
      // in a flight it goes up with them
      this.air = dt ? damp(this.air ?? 0, R.flying ? R.h : 0, 5, dt) : 0;
      pos = this.#at(d - back, R.off * 0.62, up + (R.flying ? 0 : Math.max(0, R.h) * 0.18) + this.air * 0.8, _a);
      look = this.#at(d + (tall ? 6.5 : 7), R.off * 0.7, (tall ? 0.6 : 0.9) + this.air * 0.72, _b);
      fov = (tall ? 70 : 58) + (calmMotion() ? 0 : (R.speed / 15) * 4);
      k = 14;
      if (R.state === 'done' && this.home) {
        // and then over his shoulder, at the nest and who comes down to it
        const go = smooth(0, 2, this.after);
        pos.lerp(this.#at(d - 7.6, 0.3, lerp(4.6, 3, clamp(this.after / 2)), _c), go);
        look.lerp(this.#at(FINISH + 31, 0.2, 3.4, _c), go);
        fov = lerp(fov, tall ? 56 : 42, go);
      }
    }
    // in her claws he is looked at from further back and from below, with her over him
    const o = this.pose,
      held = (o.held = dt ? damp(o.held ?? 0, (o.hold = damp(o.hold ?? 0, R.held ? 1 : 0, 8, dt)), 8, dt) : 0);
    if (held > 0.001 && R.state === 'running') {
      this.#at(d - 12.5, R.off * 0.4, 4.6, _c);
      pos.lerp(_c, held);
      look.y += 1.6 * held;
    }
    // Down with him, for a better look at the slide. Eased twice: the camera keeps its place on the road exactly, so a sudden start would be a jolt.
    o.dip = dt ? damp(o.dip ?? 0, R.state === 'running' ? o.slide : 0, 11, dt) : 0;
    o.dipped = dt ? damp(o.dipped ?? 0, o.dip, 11, dt) : 0;
    pos.y -= 1.5 * o.dipped;
    look.y -= 0.5 * o.dipped;
    // as he sets off it goes round him. Past the finish there are an arch and trees in the way, so there it cuts.
    const stage = R.state === 'ready' || this.trying ? 'ready' : seen ? 'done' : 'run';
    if (stage !== W.stage && W.stage && (stage === 'done' || calmMotion())) W.cut = true;
    else if (stage === 'run' && W.stage === 'ready' && !W.cut && dt)
      W.turn = { t: 0, d, pos: W.pos.clone().sub(P.position), look: W.look.clone().sub(P.position), fov: W.fov };
    W.stage = stage;
    if (W.cut || stage === 'ready') W.turn = null;
    const T = W.turn;
    if (T) {
      // what it turns away from goes along with him
      T.t += dt;
      const by = this.way.heading(d) - this.way.heading(T.d),
        q = clamp(T.t / 1.2);
      this.#round(
        q,
        d,
        {
          pos: _e.copy(T.pos).applyAxisAngle(UP, by).add(P.position),
          look: _f.copy(T.look).applyAxisAngle(UP, by).add(P.position),
        },
        pos,
        look,
      );
      fov = lerp(T.fov, fov, q);
      W.pos.copy(pos);
      W.look.copy(look);
      W.fov = fov;
      W.blend = 1;
      if (q >= 1) W.turn = null;
    } else if (W.cut || !dt) {
      W.pos.copy(pos);
      W.look.copy(look);
      W.fov = fov;
      W.cut = false;
    } else if (k === 14) {
      // the camera keeps its place on the road exactly, and only its sideways and upward moves are eased
      W.blend = Math.min(1, (W.blend ?? 0) + dt * 2);
      const e = lerp(1 - Math.exp(-7 * dt), 1, W.blend * W.blend);
      W.pos.lerp(pos, e);
      W.look.lerp(look, e);
      W.fov = damp(W.fov, fov, 5, dt);
    } else {
      W.blend = 0;
      const e = 1 - Math.exp(-k * dt);
      W.pos.lerp(pos, e);
      W.look.lerp(look, e);
      W.fov = damp(W.fov, fov, 5, dt);
    }
    C.position.copy(W.pos);
    C.up.set(0, 1, 0);
    C.lookAt(W.look);
    if (Math.abs(C.fov - W.fov) > 0.01) {
      C.fov = W.fov;
      C.updateProjectionMatrix();
    }
  }

  // ---------------------------------------------------------------- the end of a run
  async #end() {
    this.ending = true;
    const R = this.run,
      won = R.state === 'done',
      P = G.player;
    if (won) {
      if (this.home) G.audio.music('ending', { fade: 1.5 });
      snd('puzzle_solved');
      fx('levelup', P.position, { scale: 0.55 }); // he is to be seen in it
      this.toast.do('Cheer', 2.4);
    }
    const s = this.kept,
      news = settle(s, R, PRESENT, theirs(s));
    // he puts on what he has just won, unless he is wearing something already
    if (news.full && !worn(s, 'hat')) s.worn.hat = hatOf(this.way.id);
    const unsaved = !keep(s);
    this.#dress();
    await wait(won ? (this.home ? 5.6 : 3) : 1.3);
    const pick = await resultCard({
      run: R,
      kept: s,
      ...news,
      unsaved,
      offers: offers(s),
      choose: k => {
        choose(s, k);
        keep(s);
        this.toast.grow(s.ranks);
        this.toast.do('Cheer', 1.2);
        snd('toast_cheep', P.position);
      },
    });
    if (pick === 'map' && (await this.#travel())) return null;
    if (pick === 'next') {
      const to = ROADS[ROADS.indexOf(this.way) + 1].id;
      // the first time, he is seen on his way there
      if (await this.#goTo(to, !s.tries[to])) return null;
    }
    // another Long Run starts on another road, and Today's Road may have become tomorrow's
    if (extra && (extra.kind === 'long' || extra.day.date !== dayOf())) return this.#extra(extra.kind);
    await G.gfx.cover('iris', 0.25);
    this.#fresh();
    // the creatures of the next run are made ready for the screen while it is covered, or each would hold the run up as it appears
    await Promise.race([G.gfx.warm(), wait(4)]);
    await G.gfx.uncover('iris', 0.3);
    return null;
  }
  dispose() {
    G.player?.char.dress('Knight_Cape', null);
    removeEventListener('blur', this.away);
    document.removeEventListener('visibilitychange', this.away);
    this.swipes.dispose();
    this.hud.dispose();
    this.mother.dispose();
    this.home?.dispose();
    this.toast.dispose();
    for (const p of this.pals) p.actor.dispose?.();
    super.dispose();
  }
}
