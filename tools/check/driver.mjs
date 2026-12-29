// Runs inside the page, before the game starts. `D` plays the game through the same buttons a player uses.
// The one shortcut: D.put() moves Bram between places instead of walking the whole way.
window.D = {
  opened: id => !!G.state.opened[id],
  entity(id) { const e = G.zone.entities.get(id); if (!e) throw new Error(`there is no "${id}" in the ${G.zone.id}`); return e; },
  tap(action) { G.input.press(action, 'check'); G.input.release(action, 'check'); },
  calm: () => G.mode === 'field' && !G.flow.busy && !G.ui.layers.length && !G.player.recovering,

  /** Steps the clock until done() holds. Clears dialogue and pop-ups, and wins any battle that starts. */
  async until(done, what, limit = 60) {
    for (let t = 0; t < limit; t += .2) {
      if (done()) return;
      const c = G.battle.active && G.battle.combat;
      if (c) { for (const h of c.heroes) h.hp = h.hpMax; for (const f of c.foes) f.hp = Math.min(f.hp, Math.max(1, f.boss ? f.hpMax * .1 : 1)); }
      if (G.mode !== 'field') D.tap('confirm');
      await G.sim(.2);
    }
    const p = G.player.position; throw new Error(`waited ${limit} game seconds for ${what} (mode "${G.mode}", Bram at ${[p.x, p.y, p.z].map(v => v.toFixed(1))})`);
  },
  settle: (what = 'things to settle') => D.until(D.calm, what, 240),

  async put(x, y, z) { await D.settle(); G.player.teleport(new THREE.Vector3(x, y, z), 0); await G.sim(.3); },
  /** Turns the camera so that "up" on the stick means the direction dx, dz */
  aim(dx, dz) { const want = Math.atan2(dx, dz), f = new THREE.Vector3(); G.player.camYaw = 0; G.player.rig.forward(f); G.player.camYaw = want - Math.atan2(f.x, f.z); },
  /** Walks in a straight line to a spot. A fall, or a wall in the way, fails. */
  async walk(x, z, what, limit = 8) {
    const p = G.player.position, y = p.y;
    try {
      for (let t = 0; t < limit; t += 1 / 15) {
        // a foe on the road starts a fight: win it, then walk on
        if (G.mode !== 'field') { G.input.release('up', 'check'); await D.settle(); }
        const dx = x - p.x, dz = z - p.z; if (Math.hypot(dx, dz) < .5) return;
        if (p.y < y - 3 || G.player.recovering) throw new Error(`Bram fell on the way: ${what}`);
        D.aim(dx, dz); G.input.press('up', 'check'); await G.sim(1 / 15);
      }
    } finally { G.input.release('up', 'check'); }
    throw new Error(`Bram could not get through: ${what} (stopped at ${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
  },
  /** Stands next to a thing, on whichever side offers its prompt, and presses the use button */
  async use(id, done, what) {
    const e = D.entity(id), r = (e.radius ?? 1) + .8;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4; await D.put(e.pos.x + Math.sin(a) * r, e.pos.y + .3, e.pos.z + Math.cos(a) * r);
      if (G.player.focusE !== e) continue;
      D.tap('interact'); await G.sim(.2); await D.until(() => done() && D.calm(), what ?? `${id} to work`, 240); return;
    }
    throw new Error(`"${id}" never offers its prompt`);
  },
  /** Stands next to a thing and swings the sword at it */
  async strike(id, done) {
    const e = D.entity(id), r = (e.radius ?? .5) + .9;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4; await D.put(e.pos.x + Math.sin(a) * r, e.pos.y + .2, e.pos.z + Math.cos(a) * r);
      if (Math.abs(G.player.position.y - e.pos.y) > .8) continue;
      D.tap('attack'); await G.sim(.6); if (done()) return;
    }
    throw new Error(`striking "${id}" does nothing`);
  },
  /** Steps into a trigger or a foe */
  async enter(id, done, what) { const e = D.entity(id); await D.put(e.pos.x, e.pos.y + (e.kind === 'trigger' ? -.5 : .1), e.pos.z); await D.until(() => done() && D.calm(), what, 300); },

  /** Pushes a stone one cell by walking into it */
  async push(block, dx, dz) {
    const x = block.pos.x + dx * 2, z = block.pos.z + dz * 2; await D.put(block.pos.x - dx * 1.7, block.pos.y + .1, block.pos.z - dz * 1.7);
    D.aim(dx, dz); G.input.press('up', 'check');
    try { for (let t = 0; t < 3; t += 1 / 15) { await G.sim(1 / 15); if (block.moving) break; } } finally { G.input.release('up', 'check'); }
    await G.sim(.8); if (Math.hypot(block.pos.x - x, block.pos.z - z) > .1) throw new Error(`the stone ${block.id} would not move from ${block.pos.x}, ${block.pos.z}`);
  },
  /** Finds the shortest list of pushes that puts a stone on every plate, with Bram able to walk to each push. null if there is none. */
  solveStones(map, start) {
    const W = map[0].length, H = map.length, wall = (i, j) => i < 0 || i >= W || j < 0 || j > H || map[j]?.[i] === '#', key = (i, j) => i + ',' + j;
    const plates = []; map.forEach((row, j) => [...row].forEach((c, i) => { if (c === 'o') plates.push(key(i, j)); }));
    const reach = (from, stones) => { const seen = new Set([key(...from)]), q = [from]; for (const [i, j] of q) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if (!wall(i + a, j + b) && !stones.some(s => key(...s) === k) && !seen.has(k)) { seen.add(k); q.push([i + a, j + b]); } } return seen; };
    const q = [{ stones: start.stones, at: start.at, moves: [] }], seen = new Set();
    for (const s of q) {
      if (plates.every(p => s.stones.some(b => key(...b) === p))) return s.moves; const r = reach(s.at, s.stones), id = s.stones.map(b => key(...b)).join('|') + '@' + [...r].sort()[0]; if (seen.has(id)) continue; seen.add(id);
      s.stones.forEach(([i, j], n) => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + a, nj = j + b; if (!r.has(key(i - a, j - b)) || wall(ni, nj) || nj < 1 || nj >= H || s.stones.some(o => key(...o) === key(ni, nj))) continue; const stones = s.stones.map((o, m) => m === n ? [ni, nj] : o); q.push({ stones, at: [i, j], moves: [...s.moves, [n, a, b]] }); } });
    }
    return null;
  },
};
