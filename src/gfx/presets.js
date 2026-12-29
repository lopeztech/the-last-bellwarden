// OWNER: graphics. Lighting presets. Every number here blends smoothly in Gfx.setPreset. Colours are sRGB hex.
const day = {
  outdoor: 1, sunDir: [.55, .62, .5], sun: 0xffe2b0, sunI: 3.7, hemiSky: 0x9cc8ff, hemiGround: 0xa08c68, hemiI: 1.6, rim: 0x9fd0ff,
  fog: 0xb4dcec, fogD: .0026, fogMax: .94, fogStart: 18, fogSun: 0xffe6b8, fogSunAmt: .55, low: 0x9a7be0, lowLevel: -26, lowD: .02, lowK: .11,
  skyTop: 0x1a6fd0, skyMid: 0x4fb4e4, skyLow: 0xc3ebee, skyBelow: 0xb9a9e8, skySun: 0xffe9bd, cloudLit: 0xfffaf0, cloudShade: 0x8fb2dc, clouds: 1, stars: 0, aurora: 0, storm: 0, auroraC: 0x5fe3c0,
  exposure: 1.0, sat: 1.12, contrast: 1.1, shadowTint: 0x2a4a8c, shadowAmt: .1, highTint: 0xffd9a0, highAmt: .1, lift: 0, vignette: .32, bloom: .5, bloomTh: 1.05, shafts: .5, ao: 2.6, edges: .5, wind: .35,
};
const night = { outdoor: 1, stars: 1, clouds: .9 };
const cave = {
  outdoor: 0, sunDir: [.3, .9, .28], sun: 0x86c9ff, sunI: 1.15, hemiSky: 0x3f7fa6, hemiGround: 0x1d2b47, hemiI: 1.5, rim: 0x5fd8ff, fog: 0x0f3346, fogD: .017, fogMax: .92, fogStart: 6, fogSun: 0x1d5b70, fogSunAmt: .2, low: 0x15505f, lowLevel: 0, lowD: .004, lowK: .3,
  skyTop: 0x0a1c2c, skyMid: 0x0d2838, skyLow: 0x0f3346, skyBelow: 0x0a1c2c, skySun: 0x000000, cloudLit: 0x2c6b80, cloudShade: 0x0d2838, clouds: 0, stars: 0, aurora: 0, storm: 0, auroraC: 0x5fe3e0,
  exposure: 1.12, sat: 1.12, contrast: 1.1, shadowTint: 0x0d3a66, shadowAmt: .2, highTint: 0xffc987, highAmt: .16, lift: 0, vignette: .5, bloom: .8, bloomTh: .95, shafts: 0, ao: 3.2, edges: .5, wind: .1,
};
export const PRESETS = {
  meadow: day,
  village: { ...day, sunDir: [.6, .52, .42], sun: 0xffdaa0, sunI: 3.8, hemiSky: 0xa6caff, hemiGround: 0xa88e68, fog: 0xc2deE2, skyMid: 0x5cb8e0, skyLow: 0xd6ece2, fogSun: 0xffdfa6, highAmt: .14 },
  skystair: { ...day, sunDir: [.5, .5, .62], sun: 0xffe9c4, hemiSky: 0x8fc0ff, skyTop: 0x1257b8, skyMid: 0x3d9fe4, skyLow: 0xbfe6f4, fogD: .0021, fog: 0xa8d8f0, wind: .7, shafts: .6, lowD: .015 },
  title: { ...day, sunDir: [.62, .2, -.76], sun: 0xffb469, sunI: 3.6, hemiSky: 0x8f9cf0, hemiGround: 0x8a5a78, hemiI: 1.5, rim: 0xffb0a0, fog: 0xe9a9a8, fogSun: 0xffd08a, fogSunAmt: .8, fogD: .003, low: 0x8a5fd0, skyTop: 0x2c3f94, skyMid: 0x9a78c8, skyLow: 0xffc49a, skyBelow: 0xb083c8, skySun: 0xffc27a, cloudLit: 0xffdcb8, cloudShade: 0x8a78c0, stars: .25, shadowTint: 0x4a2f8c, shadowAmt: .14, shafts: .9, bloom: .65, highTint: 0xffc080, highAmt: .16 },
  ending: { ...day, ...night, sunDir: [-.5, .16, -.8], sun: 0xffa35c, sunI: 3.2, hemiSky: 0x7f8cf0, hemiGround: 0x6a4a80, hemiI: 1.5, rim: 0xffa8b8, fog: 0xd58aa6, fogSun: 0xffc078, fogSunAmt: .8, fogD: .003, low: 0x6f48c0, skyTop: 0x141c5c, skyMid: 0x6a4fae, skyLow: 0xffa583, skyBelow: 0x8a5cb8, skySun: 0xffb060, cloudLit: 0xffc8a8, cloudShade: 0x6a58b0, stars: .8, aurora: .55, shadowTint: 0x3a2a88, shadowAmt: .16, shafts: .9, bloom: .75, highTint: 0xffb878, highAmt: .18 },
  battle_meadow: { ...day, sunDir: [.52, .5, .6], sunI: 3.9, fogStart: 24, vignette: .42, contrast: 1.13, sat: 1.15 },
  battle_sky: { ...day, sunDir: [.5, .42, .6], sun: 0xffe2b4, skyTop: 0x1250b0, skyMid: 0x3a98e0, skyLow: 0xc4e6f2, fogD: .0022, fogStart: 24, vignette: .42, contrast: 1.13, sat: 1.15, wind: .8 },
  dungeon: cave,
  battle_undercroft: { ...cave, sun: 0xa4d4ff, sunI: 1.9, hemiI: 1.8, fogStart: 14, fogD: .02, vignette: .5 },
  crypt_warm: { ...cave, sun: 0xffc98c, sunI: 1.3, hemiSky: 0x7a6f8c, hemiGround: 0x4a2f2c, hemiI: 1.45, rim: 0xffb070, fog: 0x3a2434, fogSun: 0x8a4a30, low: 0x4a2a44, skyLow: 0x3a2434, skyTop: 0x1c1220, skyMid: 0x2a1a2a, skyBelow: 0x1c1220, shadowTint: 0x2a2a66, highTint: 0xffc070, highAmt: .2 },
  boss: { ...cave, outdoor: 1, sunDir: [-.5, .62, .42], sun: 0xe4ecff, sunI: 2.9, hemiSky: 0x8a90c8, hemiGround: 0x4a3a6c, hemiI: 1.7, rim: 0xff4fc8, fog: 0x231544, fogD: .0105, fogStart: 16, fogSun: 0x7a34a8, fogSunAmt: .45, low: 0x4a2a90, lowLevel: -12, lowD: .02, lowK: .2, skyTop: 0x080412, skyMid: 0x1c0c38, skyLow: 0x3c2068, skyBelow: 0x2a1450, skySun: 0xc060d0, cloudLit: 0x6a3c9c, cloudShade: 0x150a2c, clouds: 0, stars: .2, storm: 1, auroraC: 0xff4fd0, shadowTint: 0x34209a, shadowAmt: .15, highTint: 0xfff0f4, highAmt: .08, vignette: .55, bloom: .9, shafts: .2, sat: 1.08, wind: .9 },
};
PRESETS.battle_boss = { ...PRESETS.boss, sunI: 3.3, hemiI: 1.9, fogStart: 20 };
