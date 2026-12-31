// OWNER: vfx. Three-step ramps: hot core, body, edge (sRGB hex).
import * as THREE from 'three';
export const PAL = {
  fire: [0xfff2b8, 0xff9d1e, 0xe0300c],
  fireDeep: [0xffc24a, 0xf2540f, 0x8a1208],
  gold: [0xfffbdc, 0xffc93c, 0xe06a10],
  white: [0xffffff, 0xffeeb4, 0xff9a2e],
  frost: [0xffffff, 0x86e2ff, 0x1f6fe0],
  ice: [0xe6fbff, 0x5cc0f5, 0x3f7dff],
  volt: [0xffffff, 0xffdf3a, 0x7a35f0],
  res: [0xf2ffff, 0x4fe6e2, 0x0f7fb4],
  murk: [0xf6d8ff, 0x9a55f0, 0x3b1278],
  murkDark: [0xb98af0, 0x51289c, 0x1c0a3c],
  mend: [0xffffe0, 0xa6f45e, 0x0aa070],
  ward: [0xffffff, 0x86ccff, 0x2f62e8],
  haste: [0xffffff, 0x62f5c4, 0x0a93a6],
  leech: [0xffd6e6, 0xff3a72, 0x7c0d4a],
  amber: [0xffe9a8, 0xf79a2c, 0x7a3410],
  water: [0xffffff, 0x9feaf7, 0x2d8cc4],
  leaf: [0xe4f58a, 0x74c23c, 0x2c7a36],
  leafGold: [0xffe98a, 0xe6a52e, 0x9a5a1e],
  petal: [0xffffff, 0xffc4de, 0xf0709f],
  dust: [0xfff7e6, 0xe0c8a2, 0xa28465],
  dustCool: [0xe8eef8, 0xaab4cc, 0x68708e],
  smoke: [0xe9e4ea, 0xa59aa8, 0x5d5268],
  soot: [0x8f7d8c, 0x50435a, 0x241b30],
  steel: [0xffffff, 0xd6ecff, 0x6ea4dc],
  rock: [0xcdb594, 0x74604f, 0xffd79a],
  pot: [0xe08a52, 0x8a4028, 0xffd0a0],
  wood: [0xd0965a, 0x7a4a2a, 0xffd8a0],
  grass: [0xd6f27a, 0x79c840, 0x2f8a3a],
  wardenF: [0xf0ffff, 0x58d8ff, 0x7a2be0],
  firefly: [0xfdffd0, 0xd6f25a, 0x5fae30],
  sun: [0xffffff, 0xfff0c0, 0xffc870],
  wind: [0xffffff, 0xd8fbff, 0x7fd8ec],
};
const cache = new Map(),
  c = new THREE.Color(),
  h = {};
/** a ramp built around any colour */
export function palOf(color) {
  if (color === undefined || color === null) return null;
  if (Array.isArray(color)) return color;
  if (typeof color === 'string' && PAL[color]) return PAL[color];
  c.set(color);
  const key = c.getHex();
  let p = cache.get(key);
  if (p) return p;
  c.getHSL(h);
  const core = new THREE.Color().setHSL(h.h, Math.min(1, h.s), Math.min(0.97, h.l + (1 - h.l) * 0.78)).getHex(),
    edge = new THREE.Color().setHSL((h.h + 0.985) % 1, Math.min(1, h.s * 1.15), h.l * 0.5).getHex();
  p = [core, key, edge];
  if (cache.size > 200) cache.clear();
  cache.set(key, p);
  return p;
}
