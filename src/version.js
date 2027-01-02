// The game's version. Raise it with every release; it is shown on the title screen and kept with any fault.

export const VERSION = '0.34.3';
/** True only in the packed game (tools/build.mjs sets it). The links developers use to jump about are off there. */
export const RELEASE = false;
/** True only in the package for a phone's store (tools/build.mjs --app). There the paid part stays shut until the store says otherwise. */
export const APP = false;
