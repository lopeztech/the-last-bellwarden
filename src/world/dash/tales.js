// One beat of story after each run, of three lines at most. It is on the card that is shown anyway, so it never holds the next run up.
const BEATS = [
  ['Pell', 'You broke it.', 'Bram', 'It was taking you.', 'Pell', "It's still coming."],
  ['Odile', 'Somebody broke the bell. I shall find out who.', 'Bram', '...Good.'],
  ['Bram', "A piece of the bell. It's humming.", 'Pell', "Bram. That's my voice."],
  ['Maren', 'Thirty-one years I rang it. I never asked whose voice it was.'],
  ['Odile', 'These are hammer marks. Bram, where is your hammer?'],
];
const LATER = [
  ['Pell', 'It rolls faster when I sing. I stopped singing.'],
  ['Pell', 'The strays hum back at it. Do you think it can hear them?'],
  ['Bram', 'Once more. I can hear it turning round.'],
];
/** [who, what they say, ...] for the card after run number `run`, counted from 1 */
export const tale = run => BEATS[run - 1] ?? LATER[(run - 1 - BEATS.length) % LATER.length];
