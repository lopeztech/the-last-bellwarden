// Small things people wear on their heads. Who wears which is in src/data/looks.js.
import { stamp, ball, torus, cyl } from './field/parts.js';

const SILVER = { color: 0xe6e9f2, low: 0xaab0c4 },
  TAN = { color: 0xc4b199, low: 0x8f7c66 },
  GREY = { color: 0x7b7882, low: 0x55525c };
/** Built around the head bone: y up, z out of the face. Shared by everyone who wears one. */
export const WEAR = {
  bun: p =>
    p
      .add(ball(0.27, 12, 10), { ...SILVER, pos: [0, 1.08, -0.2], scale: [1, 0.85, 1] })
      .add(torus(0.17, 0.035, 6, 16), { color: 0x2f8f83, pos: [0, 0.92, -0.17], rot: [1.35, 0, 0] })
      .add(cyl(0.02, 0.02, 0.8, 6), { mat: 'brass', color: 0xffd25e, pos: [0, 1.1, -0.2], rot: [0, 0, 1.15] }),
  spectacles: p =>
    p
      .add(torus(0.14, 0.022, 6, 18), { mat: 'brass', color: 0xffd25e, pos: [-0.2, 0.37, 0.53] })
      .add(torus(0.14, 0.022, 6, 18), { mat: 'brass', color: 0xffd25e, pos: [0.2, 0.37, 0.53] })
      .add(cyl(0.02, 0.02, 0.12, 6), { mat: 'brass', color: 0xffd25e, pos: [0, 0.4, 0.55], rot: [0, 0, Math.PI / 2] }),
  beard: p =>
    p
      .add(ball(0.3, 12, 10), { ...TAN, pos: [0, 0.02, 0.36], scale: [1.15, 0.8, 0.6] })
      .add(ball(0.2, 10, 8), { ...TAN, pos: [0, -0.2, 0.4], scale: [0.9, 1.1, 0.6] })
      .add(ball(0.12, 8, 6), { ...TAN, pos: [-0.11, 0.15, 0.53], scale: [1.3, 0.55, 0.6], rot: [0, 0, 0.3] })
      .add(ball(0.12, 8, 6), { ...TAN, pos: [0.11, 0.15, 0.53], scale: [1.3, 0.55, 0.6], rot: [0, 0, -0.3] }),
  moustache: p =>
    p
      .add(ball(0.14, 10, 8), { ...GREY, pos: [-0.13, 0.12, 0.53], scale: [1.35, 0.6, 0.6], rot: [0, 0, 0.35] })
      .add(ball(0.14, 10, 8), { ...GREY, pos: [0.13, 0.12, 0.53], scale: [1.35, 0.6, 0.6], rot: [0, 0, -0.35] }),
  eyepatch: p =>
    p
      .add(ball(0.13, 12, 8), { color: 0x2a2230, low: 0x17121c, pos: [0.2, 0.36, 0.49], scale: [1, 1, 0.45] })
      .add(torus(0.52, 0.018, 5, 32), {
        color: 0x2a2230,
        pos: [0, 0.46, 0],
        rot: [Math.PI / 2, 0.2, 0],
        scale: [1, 1, 1],
      }),
  flower: p => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      p.add(ball(0.085, 8, 6), {
        color: 0xff8fb4,
        low: 0xe0507f,
        pos: [0.5, 0.72 + Math.sin(a) * 0.1, 0.24 + Math.cos(a) * 0.1],
        scale: [0.45, 1, 1],
      });
    }
    return p.add(ball(0.06, 8, 6), { color: 0xffe08a, pos: [0.54, 0.72, 0.24] });
  },
  tuft: p =>
    p
      .add(cyl(0.005, 0.075, 0.34, 7), { color: 0xffd268, low: 0xd89a30, pos: [0.02, 1.02, 0.1], rot: [0.5, 0, -0.35] })
      .add(cyl(0.005, 0.06, 0.26, 7), { color: 0xffd268, low: 0xd89a30, pos: [-0.07, 1.0, 0.06], rot: [0.2, 0, 0.5] }),
};
export const wearable = name => stamp('wear_' + name, WEAR[name]);
