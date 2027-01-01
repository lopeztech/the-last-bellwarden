// What happens when something breaks: remember it, and tell the player plainly instead of freezing.
import { GAME } from '../data/names.js';
import { G } from './ctx.js';
import { VERSION } from '../version.js';
import { save } from '../data/state.js';
import { askResume, calm } from './device.js';
const LOG = 'bellfall.trouble.v1',
  KEEP = 10;
let shown = false,
  streak = 0;

/** Keeps the last few faults in this browser only. Nothing is sent anywhere. */
export function note(e, where = '') {
  const fault = {
    at: new Date().toISOString(),
    version: VERSION,
    where,
    message: String(e?.message ?? e).slice(0, 300),
    stack: String(e?.stack ?? '').slice(0, 900),
  };
  try {
    const list = JSON.parse(localStorage.getItem(LOG)) ?? [];
    list.push(fault);
    localStorage.setItem(LOG, JSON.stringify(list.slice(-KEEP)));
  } catch {
    /* storage may be blocked */
  }
  return fault;
}

/** A scene, a talk or a switch that broke. It is kept and the player hears of it, because something they expected did not happen. */
export function slip(e, where) {
  console.error(where, e);
  note(e, where);
  G.ui?.toast?.('Something went wrong there', {
    sub: 'You can carry on. Settings, About can copy a report.',
    icon: 'bell',
  });
}
G.fault = note; // for the event bus, which sits below this file

/** What someone fixing the game would need to know, as plain text. The player decides whether to pass it on. */
export function report() {
  let faults = [];
  try {
    faults = JSON.parse(localStorage.getItem(LOG)) ?? [];
  } catch {
    /* storage may be blocked */
  }
  const g = G.gfx,
    s = G.state;
  return [
    `${GAME} ${VERSION}`,
    `Device: ${navigator.userAgent}`,
    `Screen: ${innerWidth} x ${innerHeight} at ${devicePixelRatio}`,
    `Graphics: ${g?.card ?? 'unknown'}, ${G.quality}`,
    `Place: ${s?.zone}, ${s?.quest}`,
    `Faults kept: ${faults.length}`,
    ...faults.map(f => `\n${f.at} (${f.version}) ${f.where}\n${f.message}\n${f.stack}`),
  ].join('\n');
}

/** A plain notice over the game, with a way back */
export function notice(title, text) {
  if (shown) return;
  shown = true;
  const el = document.createElement('div');
  el.className = 'trouble';
  el.setAttribute('role', 'alertdialog');
  el.innerHTML =
    '<div class="cbox metal"><h2></h2><p></p><div class="cbs"><button class="btn main">Reload the game</button></div></div>';
  el.querySelector('h2').textContent = title;
  el.querySelector('p').textContent = text;
  const b = el.querySelector('button');
  b.onclick = () => {
    askResume();
    location.reload();
  };
  document.body.append(el);
  b.focus();
}

/** Wraps one frame. One bad frame is logged and play goes on; sixty in a row bring up the notice. */
export function guard(frame) {
  let last = '';
  return dt => {
    try {
      frame(dt);
      streak = 0;
    } catch (e) {
      if (e.message !== last) {
        last = e.message;
        console.error(e);
        note(e, 'frame');
      }
      if (++streak === 60) notice('The game has stopped', 'Something broke. Your last save is safe.');
    }
  };
}

export function watch(canvas) {
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    if (calm()) save(true);
    note('graphics context lost', G.zone?.id);
    notice(
      'The graphics have stopped',
      'The computer took the graphics back, often because it was low on memory. Your game is safe.',
    );
  });
  addEventListener('unhandledrejection', e => note(e.reason, 'promise'));
  addEventListener('error', e => note(e.error ?? e.message, 'script'));
}
