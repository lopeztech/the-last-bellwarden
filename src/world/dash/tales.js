// One beat of story after each run, of three lines at most. It is on the card that is shown anyway, so it never holds the next run up.
const BEATS = [
  ['Toast', 'Mama!', 'Bram', "I'm not your mama. That's your mama."],
  ['Pell', "He's the colour of toast. He's called Toast.", 'Bram', "We're not keeping him."],
  ['Odile', "One dragon's egg, stolen. You are holding the evidence.", 'Bram', "It's asleep."],
  ['Sable', "Who'd steal an egg? Terrible person, probably.", 'Odile', 'You have gone red.'],
  ['Bram', 'She had us. Right there. And she missed.', 'Maren', "Dragons don't miss, love."],
];
const LATER = [
  ['Toast', 'Mama?', 'Bram', 'Still no.'],
  ['Pell', 'He sneezed and the curtains are gone.', 'Bram', 'Which curtains?', 'Pell', 'All the curtains.'],
  ['Maren', 'She never singes the road, you know. Only the edges.'],
  ['Odile', 'I have listed him as luggage.', 'Toast', 'Mama!'],
];
/** [who, what they say, ...] for the card after run number `run`, counted from 1 */
export const tale = run => BEATS[run - 1] ?? LATER[(run - 1 - BEATS.length) % LATER.length];
