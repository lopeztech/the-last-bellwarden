// On how many days somebody came to play. Kept on the device for the player to copy from About; nothing is sent.
const KEY = 'bellfall.days.v1';
const date = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');

/** @returns {{ days: number, first: string, last: string }} no days yet, or a record that cannot be read, is as good as new */
export function daysPlayed() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (Number.isInteger(s?.days) && s.days > 0 && typeof s.first === 'string' && typeof s.last === 'string') return s;
  } catch {
    /* as good as new */
  }
  return { days: 0, first: '', last: '' };
}
export function playedToday(now = new Date()) {
  const s = daysPlayed(),
    today = date(now);
  if (s.last === today) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ days: s.days + 1, first: s.first || today, last: today }));
  } catch {
    /* storage may be blocked */
  }
}
