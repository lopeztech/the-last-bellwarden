// Where the six places lie on the world map, in the picture's own units. tools/worldmap.mjs draws the picture by this, and the card puts its words by it.
export const WIDE = 360,
  TALL = 1140;
/** What holds one island with all that stands on it: so large, and with its middle `up` above the spot */
export const BOX = { wide: 196, tall: 236, up: 22 };
/** @type {Record<string, [number, number]>} */
export const SPOTS = {
  sunset: [112, 1010],
  meadow: [248, 836],
  vault: [112, 664],
  storm: [248, 492],
  nest: [112, 320],
  pass: [248, 168],
};
/** Points on the way from the middle of one island to the middle of the next: up and over in one curve */
export const way = ([x, y], [u, v], n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      s = 1 - t;
    return [
      s ** 3 * x + 3 * s * s * t * x + 3 * s * t * t * u + t ** 3 * u,
      s ** 3 * y + 3 * s * s * t * (y - 78) + 3 * s * t * t * (v + 92) + t ** 3 * v,
    ];
  });
