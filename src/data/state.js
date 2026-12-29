// Save-game state. Owned by core. Everyone reads and writes G.state; use the helpers so events fire.
import { G } from '../core/ctx.js';
/* keeps the game's first name so existing saves still load */ const KEY = 'bellfall.save.v1';
export const newState = () => ({ v: 1, party: [], bench: [], items: { potion: 3, ether: 1 }, equipment: [], chimes: [], glints: 0, flags: {}, abilities: { doubleJump: true, pound: true, glide: false }, quest: 'wake', zone: 'overworld', spawn: 'village_start', playtime: 0, opened: {}, stats: { battles: 0, coins: 0, secrets: 0 }, settings: { music: .7, sfx: .8, sens: 1, invertY: false, quality: 'high', battleSpeed: 1 } });
export const flag = k => !!G.state.flags[k];
export function setFlag(k, v = true) { if (G.state.flags[k] === v) return; G.state.flags[k] = v; G.bus.emit('flag', { k, v }); }
export function addGlints(n, pos) { G.state.glints = Math.max(0, G.state.glints + n); if (n > 0) G.state.stats.coins += n; G.bus.emit('glints', { n, total: G.state.glints, pos }); }
export function addItem(id, n = 1) { G.state.items[id] = Math.max(0, (G.state.items[id] ?? 0) + n); G.bus.emit('item', { id, n }); }
export function setQuest(q) { if (G.state.quest === q) return; G.state.quest = q; G.bus.emit('quest', q); }
export function save(silent) { try { const s = structuredClone(G.state); localStorage.setItem(KEY, JSON.stringify(s)); if (!silent) G.bus.emit('saved'); return true; } catch { return false; } }
export function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.v === 1 ? { ...newState(), ...s, settings: { ...newState().settings, ...s.settings } } : null; } catch { return null; } }
export const hasSave = () => !!load();
