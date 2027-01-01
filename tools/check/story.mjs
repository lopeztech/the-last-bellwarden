// The whole main story, in order, in one sitting. Each step is played with real buttons and must change the game as the story needs.
// Steps run in the page with D from driver.mjs.
export const STORY = [
  [
    'Maren sends Leo out, and Odile joins',
    async () => {
      await D.use('maren', () => G.state.quest === 'gate' && G.state.party.length === 2);
    },
  ],
  [
    'the ambush at the gate',
    async () => {
      await D.enter(
        'gate_ambush',
        () => G.state.flags.gate_cleared && G.state.quest === 'skystair',
        'the ambush to end',
      );
    },
  ],
  [
    'rescuing Sable',
    async () => {
      await D.enter('sable_rescue_a', () => G.state.flags.sable_joined && G.state.party.length === 3, 'Sable to join');
    },
  ],
  [
    'beating the Grave Marshal',
    async () => {
      await D.enter('marshal', () => G.state.flags.marshal_defeated, 'the marshal to fall');
    },
  ],
  [
    'taking the Sky Ember, which Toast eats',
    async () => {
      await D.enter('shard_sky_e', () => G.state.quest === 'undercroft', 'the ember');
    },
  ],
  [
    'the ruin opens and leads down',
    async () => {
      const z = G.zone,
        p = z.doorTrigger;
      await D.put(p.x + 4 * Math.sin(z.doorYaw), p.y + 0.5, p.z + 4 * Math.cos(z.doorYaw));
      await D.until(() => z.undercroftDoor.open, 'the ruin door to roll away');
      await D.put(p.x, p.y + 0.2, p.z);
      await D.until(() => G.zone.id === 'undercroft' && D.calm(), 'the Undercroft');
    },
  ],
  [
    'first yard: one stone, one plate',
    async () => {
      const b = D.entity('uc_b0');
      for (let i = 0; i < 3; i++) await D.push(b, 0, -1);
      await D.until(() => D.opened('uc_gate_yard1'), 'the first yard gate');
      await D.put(-44, 0.1, 0);
      await D.walk(-50, 0, 'the first yard gate');
    },
  ],
  [
    'second yard: two stones, two plates',
    async () => {
      const { YARD, cellX, cellZ } = await import('/src/world/dungeon/west.js'),
        blocks = [D.entity('uc_b1'), D.entity('uc_b2')];
      const cell = b => [Math.round((b.pos.x - cellX(0)) / 2), Math.round((b.pos.z - cellZ(0)) / 2)],
        moves = D.solveStones(YARD, { stones: blocks.map(cell), at: [6, 7] });
      if (!moves) throw new Error('the second yard has no solution');
      for (const [n, dx, dz] of moves) await D.push(blocks[n], dx, dz);
      await D.until(() => D.opened('uc_gate_yard2'), 'the second yard gate');
    },
  ],
  [
    'the chapel: lamps in the wrong order go out',
    async () => {
      await D.use('uc_t0', () => D.opened('uc_gate_chapel'));
      await D.use('uc_t_star', () => true);
      await G.sim(1.5);
      if (D.entity('uc_t_star').lit) throw new Error('a lamp lit out of order stayed lit');
    },
  ],
  [
    'the chapel: lamps in the order of the mural',
    async () => {
      for (const k of ['sun', 'wave', 'moon', 'star']) await D.use('uc_t_' + k, () => D.entity('uc_t_' + k).lit);
      await D.until(() => D.opened('uc_gate_key'), 'the key alcove');
    },
  ],
  [
    'the small key opens the east door',
    async () => {
      await D.use('uc_key_small', () => G.state.items.small_key > 0);
      await D.use('uc_door_east', () => D.opened('uc_door_east') && !G.state.items.small_key);
    },
  ],
  [
    'the singing bridges, crossed on foot',
    async () => {
      const song = () => G.zone.song.on;
      await D.strike('uc_k0', () => song() === true);
      await G.sim(1);
      await D.put(38.5, 0.1, 0);
      await D.walk(53, 0, 'the first bridge');
      await D.strike('uc_k1', () => song() === false);
      await G.sim(1);
      await D.put(55, 0.1, 3.5);
      await D.walk(55, 17, 'the second bridge');
      await D.strike('uc_k2', () => song() === true);
      await G.sim(1);
      await D.put(58.5, 0.1, 20.5);
      await D.walk(72.5, 20.5, 'the third bridge');
    },
  ],
  [
    'riding the lift and striking the last crystal in passing',
    async () => {
      const p = G.player.position,
        lift = G.zone.lift;
      await D.put(74.8, 0.1, 15.6);
      await D.until(() => lift.pos.z > 11.6, 'the lift to come down', 30);
      await D.put(lift.pos.x, lift.pos.y + 0.1, lift.pos.z);
      for (let t = 0; t < 14 && p.z > -4.5; t += 0.1) {
        const k = D.entity('uc_k3').pos;
        if (G.zone.song.on && Math.hypot(k.x - p.x, k.z - p.z) < 3.6) {
          G.player.yaw = Math.atan2(k.x - p.x, k.z - p.z);
          D.tap('attack');
        }
        await G.sim(0.1);
        if (p.y < -2) throw new Error('Leo fell off the lift');
      }
      if (G.zone.song.on) throw new Error('the last crystal cannot be struck from the lift');
      if (p.y < 4) throw new Error('the lift does not reach the top');
      await D.put(70, 5.1, -13);
      await D.walk(70, -21, 'the crystal gate');
    },
  ],
  [
    'the crypt opens when its dead rest',
    async () => {
      for (const id of ['uc_e_crypt1', 'uc_e_crypt2']) await D.enter(id, () => D.opened(id), id + ' to fall');
      await D.until(() => D.opened('uc_gate_crypt'), 'the crypt gate');
      await D.put(52, 5.1, -30);
      await D.walk(43, -30, 'the crypt gate');
    },
  ],
  [
    'the Windbell, and rising on the air',
    async () => {
      await D.use('uc_windbell', () => G.state.abilities.glide && G.state.flags.windbell_talk);
      const a = (225 * Math.PI) / 180,
        p = G.player.position;
      await D.put(30 + Math.sin(a) * 4.9, 5.2, -30 - Math.cos(a) * 4.9);
      D.tap('jump');
      await G.sim(0.3);
      G.input.press('jump', 'check');
      let top = 0;
      for (let t = 0; t < 6; t += 0.1) {
        await G.sim(0.1);
        top = Math.max(top, p.y);
      }
      G.input.release('jump', 'check');
      if (top < 11) throw new Error(`the updraft only lifts Leo to ${top.toFixed(1)}; the ledge is at 10`);
    },
  ],
  [
    'the gallery gate can be reached before it drops',
    async () => {
      const p = G.player.position,
        left = G.zone.galleryTimer;
      await D.strike('uc_k_gallery', () => left() > 0);
      // from the edge by the crystal: off into the updraft, up, and over to the far floor
      await D.put(-31.6, 13.1, -48);
      await D.strike('uc_k_gallery', () => left() > 0);
      await D.put(-31.6, 13.1, -48);
      D.tap('jump');
      await G.sim(0.2);
      G.input.press('jump', 'check');
      try {
        for (let t = 0; t < 9; t += 0.1) {
          const up = p.y > 18.6 || p.x > -24;
          D.aim((up ? -19.3 : -26.6) - p.x, (up ? -47.5 : -48) - p.z);
          if (up || Math.hypot(p.x + 26.6, p.z + 48) > 0.8) G.input.press('up', 'check');
          else G.input.release('up', 'check');
          await G.sim(0.1);
          if (p.x > -21.5 && G.player.body.grounded) break;
        }
      } finally {
        G.input.release('up', 'check');
        G.input.release('jump', 'check');
      }
      if (p.x < -23 || p.y < 16.5)
        throw new Error(
          `Leo could not ride the wind across (ended at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`,
        );
      await D.walk(-19.3, -48, 'the far floor', 3);
      await D.walk(-19.3, -53, 'the gate before it drops', 5);
    },
  ],
  [
    'the elite guard and the Warden\u2019s Key',
    async () => {
      if (!D.opened('uc_e_elite')) await D.enter('uc_e_elite', () => D.opened('uc_e_elite'), 'the elite guard to fall');
      await D.use('uc_key_boss', () => G.state.items.boss_key > 0);
    },
  ],
  [
    'the last door',
    async () => {
      await D.use('uc_door_boss', () => D.opened('uc_door_boss'));
      await D.put(0, 0.1, -56);
      await D.walk(0, -66, 'the last door');
    },
  ],
  [
    'the Hollow Warden, and the Deep Shard',
    async () => {
      await D.enter(
        'uc_warden_intro',
        () => G.state.flags.warden_defeated && G.state.quest === 'ring',
        'the Warden to rest',
      );
    },
  ],
  [
    'the way home',
    async () => {
      await D.put(0, 0.1, -84);
      await D.until(() => !!G.zone.exit, 'the way out to appear', 10);
      G.player.teleport(new THREE.Vector3(0, 0.1, -90), 0);
      await D.until(() => G.zone.id === 'overworld' && D.calm(), 'Hearthmere');
    },
  ],
];
