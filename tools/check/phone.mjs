// A pretend iPhone: its screen, its notch, and fingers that go through the browser's own touch handling.
/** iPhone 17 Pro held sideways, in the points a page is laid out in */
export const PHONE = { viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true };
const NOTCH = '--sl:59px;--sr:59px;--sb:20px';

/** The same phone held upright */
export const UPRIGHT = { ...PHONE, viewport: { width: 402, height: 874 } };
export const UPRIGHT_NOTCH = '--st:62px;--sb:34px';

export async function fingers(page, notch = NOTCH) {
  const cdp = await page.context().newCDPSession(page),
    down = new Map();
  await page.addInitScript(
    css =>
      addEventListener('DOMContentLoaded', () => {
        document.documentElement.style.cssText = css;
      }),
    notch,
  );
  const send = type =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...down].map(([id, [x, y]]) => ({ id, x, y })) });
  const F = {
    async press(id, x, y) {
      down.set(id, [x, y]);
      await send('touchStart');
    },
    /** The browser hands moves over with its next frame, so wait for that */
    async move(id, x, y) {
      down.set(id, [x, y]);
      await send('touchMove');
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    },
    async lift(id) {
      down.delete(id);
      await send(down.size ? 'touchMove' : 'touchEnd');
    },
    /** Where the middle of a control is, if a finger there would really land on it */
    async find(what, text) {
      const p = await page.evaluate(
        ([what, text]) => {
          for (const e of document.querySelectorAll(what)) {
            if (text && !e.textContent.includes(text)) continue;
            const r = e.getBoundingClientRect(),
              x = r.x + r.width / 2,
              y = r.y + r.height / 2;
            if (!r.width) continue;
            const top = document.elementFromPoint(x, y);
            if (top && (e === top || e.contains(top))) return [x, y];
          }
          return null;
        },
        [what, text],
      );
      if (!p)
        throw new Error(
          `a finger cannot reach "${text ?? what}"; it is ${await page.evaluate(w => {
            const r = document.querySelector(w)?.getBoundingClientRect(),
              t = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return r
              ? `at ${[r.x, r.y, r.width, r.height].map(Math.round)} under ${t?.className || t?.id}`
              : 'not there';
          }, what)}`,
        );
      return p;
    },
    async tap(what, text, hold = 0.1) {
      const [x, y] = await F.find(what, text);
      await F.press(9, x, y);
      await page.evaluate(s => G.sim(s), hold);
      await F.lift(9);
      await page.evaluate(() => G.sim(0.4));
    },
    /** From one place to another in a few moves, as a thumb goes */
    async swipe(x, y, dx, dy) {
      await F.press(9, x, y);
      for (const k of [0.3, 0.7, 1]) await F.move(9, x + dx * k, y + dy * k);
      await F.lift(9);
      await page.evaluate(() => G.sim(0.05));
    },
    async tapAt(x, y) {
      await F.press(9, x, y);
      await page.evaluate(() => G.sim(0.1));
      await F.lift(9);
      await page.evaluate(() => G.sim(0.3));
    },
  };
  return F;
}

/** Buttons a player can see but that are cut off by the screen's edge or the notch, or are too small for a finger. Lists that scroll may run on. */
export const awkward = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#ui button')]
      .map(e => {
        const r = e.getBoundingClientRect(),
          s = getComputedStyle(e);
        if (
          !r.width ||
          s.visibility === 'hidden' ||
          s.pointerEvents === 'none' ||
          !e.checkVisibility({ opacityProperty: true })
        )
          return null;
        let box = e.parentElement;
        while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
        const out = !box && (r.left < 40 || r.right > innerWidth - 40 || r.top < 0 || r.bottom > innerHeight),
          small = Math.min(r.width, r.height) < 34;
        return out || small
          ? `${e.textContent.trim() || e.className} (${out ? 'off the edge' : 'too small'}: ${[r.x, r.y, r.width, r.height].map(Math.round)})`
          : null;
      })
      .filter(Boolean),
  );
