// The mixing desk. Same graph for the speakers and for offline test renders.
export const LEVEL = { music: 1, sfx: 1, amb: 1 };
/** ir: { hall, room } as { b: AudioBuffer } ; either may arrive later through setHall/setRoom */
export function buildGraph(ctx) {
  const G = o => {
      const g = ctx.createGain();
      g.gain.value = o;
      return g;
    },
    comp = (th, kn, ra, at, re, post) => {
      const c = ctx.createDynamicsCompressor();
      c.threshold.value = th;
      c.knee.value = kn;
      c.ratio.value = ra;
      c.attack.value = at;
      c.release.value = re;
      const g = G(post);
      c.connect(g);
      return { in: c, out: g };
    };
  // music: volume -> duck -> glue compressor (its automatic make-up gain is undone by the post gain)
  const music = G(1),
    musicWet = G(1),
    hall = ctx.createConvolver(),
    hallOut = G(0.9),
    glue = comp(-22, 14, 2.2, 0.025, 0.28, 0.95),
    duck = G(1),
    musicVol = G(1);
  const eq = (type, f, q, g) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      b.gain.value = g;
      return b;
    },
    lowCut = eq('highpass', 36, 0.7, 0),
    dip = eq('peaking', 430, 0.65, -2.8),
    air = eq('highshelf', 2800, 0.7, 4.5);
  lowCut.connect(dip);
  dip.connect(air);
  air.connect(glue.in);
  hall.normalize = false;
  musicWet.connect(hall);
  hall.connect(hallOut);
  music.connect(lowCut);
  hallOut.connect(lowCut);
  glue.out.connect(duck);
  duck.connect(musicVol);
  // effects and ambience share a second, zone-dependent space
  const sfx = G(1),
    sfxWet = G(1),
    room = ctx.createConvolver(),
    roomOut = G(0.8),
    sfxVol = G(1),
    amb = G(1),
    ambVol = G(1);
  room.normalize = false;
  sfx.connect(sfxVol);
  sfxWet.connect(room);
  room.connect(roomOut);
  roomOut.connect(sfxVol);
  amb.connect(ambVol);
  // master: limiter, then a soft ceiling at about -1.2 dBFS that is a straight wire below -4 dBFS
  const sum = G(1),
    lim = comp(-5, 4, 20, 0.002, 0.14, 0.578),
    half = G(0.5),
    ceil = ctx.createWaveShaper(),
    out = G(1);
  const N = 4097,
    c = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = ((i / (N - 1)) * 2 - 1) * 2,
      a = Math.abs(x),
      k = 0.62,
      m = 0.87;
    c[i] = a < k ? x : Math.sign(x) * (k + (m - k) * Math.tanh((a - k) / (m - k)));
  }
  ceil.curve = c;
  musicVol.connect(sum);
  sfxVol.connect(sum);
  ambVol.connect(sum);
  sum.connect(lim.in);
  lim.out.connect(half);
  half.connect(ceil);
  ceil.connect(out);
  out.connect(ctx.destination);
  return {
    music,
    musicWet,
    duck,
    musicVol,
    sfx,
    sfxWet,
    sfxVol,
    amb,
    ambVol,
    roomOut,
    hallOut,
    out,
    setHall: b => {
      hall.buffer = b;
    },
    setRoom: b => {
      room.buffer = b;
    },
  };
}
/** Impulse recipes: the concert hall for music, and one space per kind of place for effects */
export const SPACES = {
  hall: { dur: 2.8, t60: 2.4, pre: 0.022, dark: 4300, seed: 5 },
  open: { dur: 1.1, t60: 0.8, pre: 0.03, dark: 3600, early: 5, seed: 8 },
  cave: { dur: 3, t60: 2.9, pre: 0.02, dark: 2700, early: 14, seed: 13 },
};
