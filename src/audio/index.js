// OWNER: audio team. The sound of Leo and the Dragon’s Egg: music, effects, ambience. All synthesised in the browser (see dsp.js, sfxdefs.js, songs.js).
// Every method is safe to call at any time: before unlock(), with no AudioContext, or with an unknown id.
import { G, clamp } from '../core/ctx.js';
import { Bank } from './bank.js';
import { buildGraph, SPACES } from './graph.js';
import { Track, song, songKeys } from './player.js';
import { SONGS, ALIAS } from './songs.js';
import { SFX, SPOTS } from './sfxdefs.js';
import { Ambience, isPlace, isCave } from './ambience.js';

/** Other names in use around the code -> [id, { pitch, volume }] */
export const SFX_ALIAS = {
  secret: ['quest'],
  bell_small: ['crystal', { pitch: 0.6 }],
  bell_great: ['great_bell'],
  bridge_up: ['gate', { pitch: 0.85 }],
  bridge_down: ['gate', { pitch: 0.75 }],
  gate_open: ['gate'],
  gate_close: ['gate', { pitch: 1.2 }],
  stone_hit: ['block', { pitch: 0.7 }],
  wall_break: ['crumble', { pitch: 0.85, volume: 1.5 }],
  wrong: ['ui_error'],
  murk: ['shadow', { pitch: 0.8 }],
  break_wood: ['break_crate'],
  shadow_bolt: ['shadow', { pitch: 1.2 }],
  slash_heavy: ['sword_3'],
  enemy_hit: ['sword_hit'],
  stomp: ['enemy_stomp'],
  coin_get: ['glint'],
  heal: ['mend'],
  swing1: ['sword_1'],
  swing2: ['sword_2'],
  swing3: ['sword_3'],
  door_close: ['door_open', { pitch: 1.2 }],
  glide: ['glide_open'],
  step_dirt: ['step_grass', { pitch: 0.88 }],
  step_sand: ['step_grass', { pitch: 0.8 }],
  // scatter sounds asked for by name are wanted up front, not in the distance
  groan: ['groan', { volume: 3 }],
  chimes: ['chimes', { volume: 3 }],
  thunder: ['thunder', { volume: 2 }],
};
/** What the running level plays most. Any other sound is made the first time it is asked for. */
export const RUN_SFX = [
  'step_stone',
  'step_grass',
  'jump',
  'land',
  'dash',
  'glint',
  'hurt',
  'block',
  'bounce',
  'quest',
  'levelup',
  'resonance_ready',
  'puzzle_solved',
  'break_crate',
  'break_pot',
  'toast_cheep',
  'dragon_roar',
  'dragon_fire',
  'dragon_wing',
  'dragon_burst',
  'volt',
  'thunder',
];
const ZONE_TRACKS = new Set(['village', 'field', 'skystair', 'dungeon', 'bridge', 'meadow', 'vault']),
  NOOP = { stop() {}, set() {}, playing: false },
  curve = (v, unity) => (clamp(v ?? unity) / unity) ** 1.7;
/** Names of the notes worth holding while a score plays: its own, the last places', and the fight that may start any moment */
export const notesFor = (id, places = []) => {
  const scores = new Set([id, ...places, 'battle', 'victory', ...(places.includes('dungeon') ? ['boss'] : [])]);
  return new Set([...scores].flatMap(s => songKeys(s).map(([i, k]) => `note:${i}:${k}`)));
};
const warned = new Set(),
  warnOnce = (k, ...m) => {
    if (!warned.has(k)) {
      warned.add(k);
      console.warn(...m);
    }
  };

export class Audio {
  /** adventure: false when only the running level is in the game */
  constructor({ adventure = true } = /** @type {any} */ ({})) {
    this.ctx = null;
    this.dead = false;
    this.vol = { music: 0.7, sfx: 0.8 };
    this.wanted = null;
    this.track = null;
    this.token = 0;
    this.resume = {};
    this.voices = [];
    this.last = {};
    this.take = {};
    this.ducked = false;
    this.dip = 0;
    this.acc = 0;
    this.heat = 0;
    this.glideH = null;
    this.space = null;
    try {
      this.bank = new Bank();
      this.#preload(adventure);
    } catch (e) {
      this.dead = true;
      console.warn('audio: off', e);
    }
    try {
      document.addEventListener('visibilitychange', () => this.#visibility());
    } catch {
      /* no document */
    }
    G.bus?.on('zone', () => {
      this.acc = 9;
    });
  }
  /** Title score first, then what the first minutes need, then the rest, one small job at a time off the main thread */
  #preload(adventure) {
    const b = this.bank,
      notes = id => songKeys(id).forEach(([i, k]) => b.want('note', i, k)),
      fx = id => {
        for (let v = 0; v < ((SFX[id] ?? SPOTS[id]).vars ?? 1); v++) b.want('sfx', id, v);
      };
    b.want('ir', 'hall', 0, { o: SPACES.hall });
    notes('title');
    ['ui_move', 'ui_confirm', 'ui_cancel', 'ui_open', 'ui_close', 'ui_error', 'blip', 'text_done'].forEach(fx);
    b.want('ir', 'open', 0, { o: SPACES.open });
    if (!adventure) {
      RUN_SFX.forEach(fx);
      return notes('bridge');
    }
    notes('village');
    [
      'jump',
      'double_jump',
      'land',
      'step_grass',
      'step_stone',
      'step_wood',
      'sword_1',
      'sword_2',
      'sword_3',
      'glint',
      'bell_toll',
    ].forEach(fx);
    notes('battle');
    ['battle_start', 'attack_swing', 'hit', 'crit'].forEach(fx);
    notes('victory');
    notes('field');
    Object.keys(SFX).forEach(fx);
    b.want('ir', 'cave', 0, { o: SPACES.cave });
  }
  /** Scores hold most of the memory sound takes. Keep the last two places, the fights and what is playing. */
  #tidy(id) {
    if (ZONE_TRACKS.has(id)) this.places = [id, ...(this.places ?? []).filter(x => x !== id)].slice(0, 2);
    if (id === 'dungeon') songKeys('boss').forEach(([i, k]) => this.bank.want('note', i, k)); // its fight starts at once, so it must be ready
    clearTimeout(this.tidyT);
    this.tidyT = setTimeout(() => this.bank.keepNotes(notesFor(id, this.places)), 5000); // the last score is still fading
  }
  /** Call from a user gesture. Safe to call again */
  unlock() {
    if (this.dead) return;
    if (!this.ctx) {
      try {
        const C = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (!C) throw new Error('no AudioContext');
        this.ctx = new C({ latencyHint: 'interactive' });
        const g = (this.desk = buildGraph(this.ctx));
        this.amb = new Ambience(this.ctx, this.bank, g.amb, g.sfxWet);
        this.bank.want('ir', 'hall', 0, { o: SPACES.hall, urgent: true }).then(s => s && g.setHall(s.b));
      } catch (e) {
        this.dead = true;
        console.warn('audio: off', e.message);
        return;
      }
      if (G.state?.settings) this.setVolumes(G.state.settings);
      this.#volumes(0);
      this.timer = setInterval(() => this.#pump(), 120);
      const again = () => {
        if (this.ctx.state === 'running')
          for (const e of ['pointerup', 'touchend', 'click', 'keydown']) removeEventListener(e, again, true);
        else this.ctx.resume().catch(() => {});
      };
      for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, again, true);
      const w = this.wanted;
      this.wanted = null;
      if (w) this.music(w.id, { fade: w.fade });
    }
    if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
  }
  /** crossfade to a track: title village field skystair dungeon battle boss victory gameover ending. null fades to silence */
  music(id, { fade = 1.2 } = /** @type {any} */ ({})) {
    if (this.dead) return;
    id = id ? (ALIAS[id] ?? id) : null;
    if (id && !SONGS[id]) {
      warnOnce('m' + id, 'audio: no track called', id);
      return;
    }
    if (this.wanted && this.wanted.id === id) return;
    this.wanted = { id, fade };
    if (!this.ctx) return;
    const tk = ++this.token,
      keep = this.track;
    if (!id) {
      this.#leave(fade);
      return;
    }
    const keys = songKeys(id);
    const all = Promise.all(
      keys.map(([i, k]) => this.bank.want('note', i, k, { urgent: !this.bank.get('note', i, k) })),
    );
    const late = new Promise(r => setTimeout(r, id === 'battle' || id === 'boss' || id === 'victory' ? 700 : 5000)); // start with what is ready rather than leave a hole
    Promise.race([all, late]).then(() => {
      if (tk !== this.token || this.dead) return;
      this.#leave(fade);
      const g = this.desk,
        t = new Track(this.ctx, this.bank, id, g.music, g.musicWet),
        cut = !ZONE_TRACKS.has(id),
        r = this.resume[id];
      let from = 0;
      if (r && !cut && performance.now() - r.at < 24e4)
        for (const m of song(id).marks) if (m.t <= r.pos + 0.5) from = m.t;
      t.start(
        this.ctx.currentTime + (keep && !cut ? 0.12 + fade * 0.3 : 0.05),
        from,
        cut ? 0 : from ? fade : fade * 0.5,
      );
      this.track = t;
      t.intensity(this.heat);
      this.#pump();
      this.#tidy(id);
    });
  }
  #leave(fade) {
    const t = this.track;
    if (!t) return;
    if (ZONE_TRACKS.has(t.id)) this.resume[t.id] = { pos: t.position, at: performance.now() };
    t.stop(Math.max(0.08, fade));
    this.track = null;
  }
  #pump() {
    if (this.ctx?.state === 'running') this.track?.schedule(this.ctx.currentTime + 1.4);
  }

  /** play('jump', { pos, volume, pitch }) -> handle { stop(fade), set({ pos, volume, pitch }), playing }.
   *  pitch is a playback ratio (1 = as made, 2 = an octave up); values above 4.5 or below 0 are read as semitones */
  play(id, { pos = null, volume = 1, pitch = 1 } = /** @type {any} */ ({})) {
    if (this.dead || !this.ctx || this.ctx.state !== 'running') return NOOP;
    const al = SFX_ALIAS[id];
    if (al) {
      id = al[0];
      volume *= al[1]?.volume ?? 1;
      pitch = this.#ratio(pitch) * (al[1]?.pitch ?? 1);
    }
    const D = SFX[id] ?? SPOTS[id];
    if (!D) {
      warnOnce('s' + id, 'audio: no sound called', id);
      return NOOP;
    }
    if (!(volume > 0.004)) return NOOP;
    const now = this.ctx.currentTime,
      place = pos ? this.#place(pos, D) : null;
    if (place && place.g < 0.012) return NOOP;
    if (now - (this.last[id] ?? -9) < (D.gap ?? 35) / 1000) return NOOP;
    this.last[id] = now;
    this.voices = this.voices.filter(v => v.playing);
    const same = this.voices.filter(v => v.id === id);
    if (same.length >= (D.max ?? 4)) same[0].stop(0.04);
    if (this.voices.length >= 28) (this.voices.find(v => !v.loop) ?? this.voices[0]).stop(0.05);
    const n = D.vars ?? 1;
    let k = Math.floor(Math.random() * n);
    if (n > 1 && k === this.take[id]) k = (k + 1) % n;
    this.take[id] = k;
    const h = {
      id,
      loop: !!D.loop,
      playing: true,
      D,
      vol: volume,
      stop: (f = D.r ?? 0.12) => {
        if (!h.playing) return;
        h.playing = false;
        if (h.src) {
          const t = this.ctx.currentTime;
          h.g.gain.cancelScheduledValues(t);
          h.g.gain.setTargetAtTime(0, t, Math.max(0.008, f / 4));
          try {
            h.src.stop(t + f * 1.6 + 0.03);
          } catch {
            /* ended */
          }
        }
      },
      set: o => {
        if (!h.src || !h.playing) return;
        const t = this.ctx.currentTime;
        if (o.volume != null) h.vol = o.volume;
        if (o.pos) {
          h.at = this.#place(o.pos, D);
          h.p.pan.setTargetAtTime(h.at.pan, t, 0.05);
        }
        h.g.gain.setTargetAtTime(Math.min(3, h.vol) * (h.at?.g ?? 1), t, 0.06);
        if (o.pitch != null) h.src.playbackRate.setTargetAtTime(this.#ratio(o.pitch), t, 0.06);
      },
    };
    const s = this.bank.get('sfx', id, k) ?? this.bank.get('sfx', id, 0);
    this.voices.push(h);
    if (s) this.#fire(h, s, pitch, place);
    else
      this.bank.want('sfx', id, k, { urgent: true }).then(b => {
        if (b && h.playing && (h.loop || this.ctx.currentTime - now < 0.16)) this.#fire(h, b, pitch, place);
        else h.playing = false;
      });
    return h;
  }
  #ratio(p) {
    return p == null ? 1 : p > 0 && p <= 4.5 ? p : 2 ** (p / 12);
  }
  #fire(h, s, pitch, place) {
    const c = this.ctx,
      d = this.desk,
      D = h.D,
      src = c.createBufferSource(),
      g = c.createGain(),
      p = c.createStereoPanner(),
      w = c.createGain(),
      t = c.currentTime,
      v = Math.min(3, h.vol) * (place?.g ?? 1);
    src.buffer = s.b;
    src.playbackRate.value = this.#ratio(pitch) * (1 + (Math.random() - 0.5) * 2 * (D.jit ?? 0));
    if (s.loop) {
      src.loop = true;
      [src.loopStart, src.loopEnd] = s.loop;
    }
    if (D.a) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + D.a);
    } else g.gain.value = v;
    p.pan.value = place?.pan ?? 0;
    w.gain.value = (D.rev ?? 0.12) * (place ? 1 + place.far : 1);
    src.connect(g);
    g.connect(p);
    p.connect(d.sfx);
    p.connect(w);
    w.connect(d.sfxWet);
    h.src = src;
    h.g = g;
    h.p = p;
    h.at = place;
    src.start(t, s.loop ? Math.random() * s.b.duration : 0);
    src.onended = () => {
      h.playing = false;
      p.disconnect();
      w.disconnect();
    };
    if (D.duck && v > 0.3) {
      this.dip = Math.max(this.dip, t + D.duck);
      this.#duckNow(0.12);
    }
  }
  /** Loudness and pan of a world position as heard from the camera */
  #place(pos, D) {
    const cam = G.camera,
      x = pos.x ?? pos[0],
      y = pos.y ?? pos[1],
      z = pos.z ?? pos[2];
    if (!cam || x == null) return { g: 1, pan: 0, far: 0 };
    const e = cam.matrixWorld.elements,
      dx = x - e[12],
      dy = y - e[13],
      dz = z - e[14],
      dist = Math.hypot(dx, dy, dz),
      near = D.near ?? 10,
      far = D.far ?? 60;
    if (dist > far) return { g: 0, pan: 0, far: 1 };
    const over = Math.max(0, dist - near),
      g = (1 / (1 + (over / near) ** 1.3)) * (1 - clamp((dist - far * 0.7) / (far * 0.3))),
      side = dx * e[0] + dy * e[1] + dz * e[2];
    return { g, pan: clamp(side / (dist + 3), -1, 1) * 0.75, far: clamp(over / far) };
  }
  setVolumes({ music, sfx } = /** @type {any} */ ({})) {
    if (Number.isFinite(music)) this.vol.music = clamp(music);
    if (Number.isFinite(sfx)) this.vol.sfx = clamp(sfx);
    this.#volumes(0.05);
  }
  #volumes(k) {
    if (!this.desk) return;
    const t = this.ctx.currentTime,
      d = this.desk,
      s = (p, v) => (k ? p.setTargetAtTime(v, t, k) : p.setValueAtTime(v, t));
    s(d.musicVol.gain, curve(this.vol.music, 0.7));
    s(d.sfxVol.gain, curve(this.vol.sfx, 0.8));
    s(d.ambVol.gain, curve(this.vol.sfx, 0.8));
  }
  /** Lower the music under talk and fanfares */
  duck(on) {
    this.ducked = !!on;
    if (this.desk) this.#duckNow(on ? 0.12 : 0.35);
  }
  #duckNow(k) {
    const t = this.ctx.currentTime,
      v = t < this.dip ? 0.32 : this.ducked ? 0.5 : 1;
    if (v === this.duckV) return;
    this.duckV = v;
    this.desk.duck.gain.cancelScheduledValues(t);
    this.desk.duck.gain.setTargetAtTime(v, t, k);
  }
  #visibility() {
    const c = this.ctx;
    if (!c) return;
    const g = this.desk.out.gain,
      t = c.currentTime;
    clearTimeout(this.hideT);
    g.cancelScheduledValues(t);
    if (document.hidden) {
      g.setTargetAtTime(0, t, 0.06);
      this.hideT = setTimeout(() => {
        if (document.hidden) c.suspend().catch(() => {});
      }, 350);
    } else {
      c.resume()
        .then(() => {
          g.setTargetAtTime(1, c.currentTime, 0.15);
        })
        .catch(() => {});
    }
  }
  update(dt) {
    if (!this.desk || this.ctx.state !== 'running') return;
    this.acc += dt;
    const P = G.player,
      field = G.mode === 'field';
    if (field && P?.gliding) {
      if (!this.glideH?.playing) this.glideH = this.play('glide_loop');
    } else if (this.glideH) {
      this.glideH.stop(0.35);
      this.glideH = null;
    }
    const own = G.zone?.heat; // a place may say for itself how stirred up it is
    this.heat += ((own ?? (field && (P?.speed ?? 0) > 1 ? 1 : 0.25)) - this.heat) * Math.min(1, dt * (own ? 1.5 : 0.5));
    if (this.acc < 0.4) return;
    this.acc = 0;
    if (this.dip && this.ctx.currentTime >= this.dip) {
      this.dip = 0;
      this.#duckNow(0.4);
    }
    this.track?.intensity(this.heat);
    const z = G.zone,
      where =
        G.mode === 'title'
          ? 'title'
          : G.mode === 'ending'
            ? 'ending'
            : z
              ? isPlace(z.preset)
                ? z.preset
                : z.id === 'undercroft'
                  ? 'dungeon'
                  : 'meadow'
              : null;
    this.amb.set(where);
    this.amb.update();
    this.desk.amb.gain.setTargetAtTime(
      G.mode === 'battle' ? 0.35 : G.mode === 'menu' ? 0.6 : 1,
      this.ctx.currentTime,
      0.5,
    );
    const sp = isCave(where) ? 'cave' : 'open';
    if (sp !== this.space) {
      this.space = sp;
      this.bank.want('ir', sp, 0, { o: SPACES[sp] }).then(s => {
        if (!s || this.space !== sp) return;
        const o = this.desk.roomOut.gain;
        o.setTargetAtTime(0, this.ctx.currentTime, 0.03);
        setTimeout(() => {
          this.desk.setRoom(s.b);
          o.setTargetAtTime(sp === 'cave' ? 0.9 : 0.6, this.ctx.currentTime, 0.05);
        }, 160);
      });
    }
  }
}
