// Hats for a small dragon. Built around the middle of Toast's head: y up, z out of his face.
import { stamp, ball, torus, cyl, lathe } from './field/parts.js';

const GOLD = { mat: 'brass', color: 0xffd25e };
const HATS = {
  flowers: p => {
    p.add(torus(0.4, 0.035, 6, 24), { color: 0x4f9a3c, low: 0x2f6a2a, pos: [0, 0.27, -0.02], rot: [1.45, 0, 0] });
    const tints = [0xff8fb4, 0xffffff, 0xffd25e, 0xb48cff];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2,
        x = Math.cos(a) * 0.41,
        z = Math.sin(a) * 0.41 - 0.02,
        y = 0.29 - Math.sin(a) * 0.05;
      p.add(ball(0.085, 8, 6), { color: tints[i % 4], pos: [x, y, z], scale: [1, 0.8, 1] });
      p.add(ball(0.04, 6, 5), { color: i % 4 === 2 ? 0xd8782a : 0xffc940, pos: [x * 1.13, y + 0.05, z * 1.13] });
    }
    return p;
  },
  party: p => {
    p.add(cyl(0.012, 0.25, 0.62, 18), { color: 0x38b6e8, low: 0x2a6fd0, pos: [0, 0.68, -0.04], rot: [-0.08, 0, 0] });
    for (const [y, r] of [
      [0.5, 0.215],
      [0.68, 0.14],
      [0.84, 0.075],
    ])
      p.add(torus(r, 0.028, 6, 20), { color: 0xffe08a, pos: [0, y, -0.03 - (y - 0.5) * 0.08], rot: [1.49, 0, 0] });
    return p.add(ball(0.085, 10, 8), { color: 0xff6a8a, pos: [0, 1, -0.07] });
  },
  helm: p =>
    p
      .add(ball(0.5, 18, 12), { color: 0xaab4c6, low: 0x6f7a90, pos: [0, 0.14, -0.06], scale: [1.04, 0.86, 1] })
      .add(torus(0.49, 0.035, 6, 26), { ...GOLD, pos: [0, 0.17, -0.06], rot: [1.45, 0, 0] })
      .add(ball(0.09, 10, 8), { ...GOLD, pos: [0, 0.6, -0.08] })
      .add(ball(0.17, 10, 8), { color: 0xd8342c, low: 0x8f1f24, pos: [0, 0.68, -0.22], scale: [0.5, 0.8, 1.7] }),
  witch: p =>
    p
      .add(cyl(0.62, 0.66, 0.045, 22), { color: 0x4b2f7a, low: 0x2f1d52, pos: [0, 0.34, -0.04], rot: [-0.1, 0, 0] })
      .add(cyl(0.17, 0.35, 0.36, 16), { color: 0x5a3a92, low: 0x3a2466, pos: [0, 0.52, -0.06], rot: [-0.1, 0, 0] })
      .add(cyl(0.015, 0.17, 0.42, 12), {
        color: 0x5a3a92,
        low: 0x5a3a92,
        pos: [0.06, 0.85, -0.17],
        rot: [-0.45, 0, -0.3],
      })
      .add(torus(0.335, 0.035, 6, 22), { ...GOLD, pos: [0, 0.4, -0.045], rot: [1.47, 0, 0] }),
  crown: p => {
    p.add(
      lathe(
        [
          [0.3, 0],
          [0.33, 0],
          [0.36, 0.17],
          [0.33, 0.17],
          [0.3, 0],
        ],
        20,
      ),
      { ...GOLD, pos: [0, 0.34, -0.04], rot: [-0.06, 0, 0] },
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 2,
        x = Math.cos(a) * 0.345,
        z = Math.sin(a) * 0.345 - 0.05;
      p.add(cyl(0.005, 0.075, 0.2, 5), { ...GOLD, pos: [x, 0.58, z] });
      p.add(ball(0.045, 8, 6), { color: i % 2 ? 0x4fd0ff : 0xff4f6a, pos: [x * 1.02, 0.7, z] });
    }
    return p;
  },
};
export const hat = name => stamp('hat_' + name, HATS[name]);
