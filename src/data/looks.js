// How the people of Hearthmere look. The art has five bodies, so hair, skin, clothes and what they wear on their heads tell them apart.
// hide: parts of the body's own outfit to leave off. wear: names from src/actors/wear.js. recolor, hair, skin: see Character.

export const LOOKS = {
  maren: {
    actor: 'mage',
    actorOpts: {
      recolor: { from: 265, width: 70, to: 170, sat: 0.7, light: 1.05 },
      hair: '#dfe3ec',
      hide: ['Mage_Hat'],
      wear: ['bun', 'spectacles'],
    },
  },
  wick: {
    actor: 'mage',
    actorOpts: {
      recolor: { from: 265, width: 70, to: 95, sat: 0.6, light: 0.95 },
      hair: '#b9a58c',
      skin: '#d99a72',
      wear: ['beard'],
    },
  },
  tobin: { actor: 'barbarian' },
  pell: { actor: 'villager', actorOpts: { scale: 0.75, hair: '#f2c04e', wear: ['tuft'] } },
  isolde: {
    actor: 'villager',
    actorOpts: {
      recolor: { from: 135, width: 60, to: 330, sat: 0.6, light: 1.1 },
      hair: '#35222a',
      skin: '#a4683f',
      wear: ['flower'],
    },
  },
  gruff: {
    actor: 'knight',
    actorOpts: {
      recolor: { from: 220, width: 60, to: 30, sat: 0.6, light: 0.95 },
      hair: '#6d6a72',
      skin: '#d79a77',
      hide: ['Knight_Helmet'],
      wear: ['moustache', 'eyepatch'],
    },
  },
};
