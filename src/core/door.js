// Out of another site's page. Itch.io shows a game in a frame, where iPhones and Safari forget what it keeps once the browser closes.
// There Play takes the game to its own address and goes straight on, with the settings and progress made so far.
const MARK = '#play',
  /** What moves along. Nothing that was paid for: a link must not be able to hand that out. */
  MOVES = ['bellfall.settings.v1', 'bellfall.dash.v1', 'bellfall.days.v1'];

/** In a frame, in a browser that forgets. Every browser on an iPhone is Safari inside. */
export const forgets = (agent = navigator.userAgent, framed = window.top !== window) =>
  framed && /AppleWebKit/.test(agent) && !/Chrome|Chromium|Android|Edg/.test(agent);

/** Leaves the frame. Gives false if the site does not allow it, and then the game plays where it is. */
export function leaveFrame(wait = 4000) {
  const kept = {};
  try {
    for (const k of MOVES) if (localStorage.getItem(k) !== null) kept[k] = localStorage.getItem(k);
  } catch {
    /* storage may be blocked */
  }
  return new Promise(done => {
    try {
      window.top.location.href = location.href.split('#')[0] + MARK + encodeURIComponent(JSON.stringify(kept));
      setTimeout(() => done(false), wait); // a browser may refuse without a word
    } catch {
      done(false);
    }
  });
}

/** At the start, before anything is read: did the player already press Play? What they bring never replaces what is kept here. */
export function arrived() {
  if (!location.hash.startsWith(MARK)) return false;
  const text = location.hash.slice(MARK.length);
  history.replaceState(null, '', location.href.split('#')[0]);
  try {
    const brought = JSON.parse(decodeURIComponent(text));
    for (const k of MOVES)
      if (typeof brought?.[k] === 'string' && localStorage.getItem(k) === null) localStorage.setItem(k, brought[k]);
  } catch {
    /* nothing to bring, or storage is blocked */
  }
  return true;
}
