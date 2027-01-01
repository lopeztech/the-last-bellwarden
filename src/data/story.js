// OWNER: UI/story team. Every spoken line, story beat and NPC in Leo and the Dragon's Egg.
// Line shorthand: 'who: text' or 'who/Clip: text' (the speaker plays that animation once).
// Markup inside text:  *stressed*   _quiet_   ~shaken~   | a short breath
import { G, wait } from '../core/ctx.js';
import { flag, setFlag, addGlints, addItem, setQuest, save } from './state.js';
import { joinParty, healAll, giveChime, giveGear, CHIMES, GEAR, ITEMS } from './party.js';
import { QUESTS, featherCount } from './quests.js';
import { WATCHES, stood, nextWatch, watchesStood } from './watches.js';
import { ENCOUNTERS } from './encounters.js';
import { STRAY_IDS } from './strays.js';
import { LOOKS } from './looks.js';
import { answer } from './doors.js';
import { slip } from '../core/trouble.js';

/** Leo with Toast on his head and the village behind them: where the story before the game ends and the talking starts */
export const firstShot = p => {
  const at = (x, y, z) => p.clone().set(p.x + x, p.y + y, p.z + z);
  return { pos: at(1.7, 1.9, 4.4), look: at(-0.1, 1.5, 0), fov: 42 };
};
export { QUESTS };

const villager = id => ({ npc: id, actor: LOOKS[id].actor, opts: LOOKS[id].actorOpts });
/** Who can speak. pitch = voice blip, colour = nameplate, look = which 3D head to photograph */
export const CAST = {
  bram: { name: 'Leo', pitch: 1, color: '#7fb2ff', look: { actor: 'knight' } },
  odile: { name: 'Odile', pitch: 1.32, color: '#c79bff', look: { actor: 'mage' } },
  sable: { name: 'Sable', pitch: 1.12, color: '#ffab6b', look: { actor: 'rogue' } },
  maren: {
    name: 'Elder Maren',
    pitch: 0.84,
    color: '#9fe0c0',
    look: villager('maren'),
  },
  tobin: { name: 'Tobin', pitch: 0.92, color: '#ffd166', look: villager('tobin') },
  pell: { name: 'Pell', pitch: 1.75, color: '#8fe3ff', look: villager('pell') },
  isolde: {
    name: 'Isolde',
    pitch: 1.05,
    color: '#ff9fb0',
    look: villager('isolde'),
  },
  gruff: { name: 'Gruff', pitch: 0.62, color: '#c3ccd8', look: villager('gruff') },
  wick: {
    name: 'Wick',
    pitch: 0.74,
    color: '#d7e38a',
    look: villager('wick'),
  },
  ghost: { name: 'Ambrose', pitch: 0.96, color: '#bfeee9', look: { npc: 'ghost', actor: 'skel_minion' } },
  marshal: { name: 'The Grave Marshal', pitch: 0.55, color: '#ff8f7d', look: { actor: 'skel_warrior' } },
  warden: {
    name: 'The Hollow Warden',
    pitch: 0.42,
    color: '#d58bff',
    look: { actor: 'hollow_warden', fallback: 'skel_warrior' },
  },
  toast: { name: 'Toast', pitch: 2.1, color: '#ffb35a', look: { actor: 'baby_dragon', rise: -0.32, far: 1.35 } },
  neighbour: { name: 'Through the door', pitch: 1.2, color: '#e8d3b4' },
  narrator: { name: '', pitch: 0.8, color: '#fff4dc' },
};
export const castId = who =>
  CAST[who]
    ? who
    : (Object.keys(CAST).find(k => CAST[k].name === who || CAST[k].name.split(' ').pop() === who) ?? null);
/** 'who/Clip: text' -> line object */
export function parseLine(l) {
  if (typeof l !== 'string') return l;
  const m = l.match(/^([a-z]+)(?:\/([\w]+))?:\s*([\s\S]*)$/);
  return m ? { who: m[1], clip: m[2], text: m[3] } : { who: 'narrator', text: l };
}

const say = (...lines) => G.ui.dialogue(lines.flat().filter(Boolean).map(parseLine));
const ask = (line, ...choices) => G.ui.dialogue([{ ...parseLine(line), choices }]);
/** true the first time it is asked, false ever after */
const first = k => {
  if (flag('t_' + k)) return false;
  setFlag('t_' + k);
  return true;
};
const has = k => G.state.party.some(m => m.id === k || m === k);
const pay = n => {
  if (G.state.glints < n) return false;
  addGlints(-n);
  return true;
};
function reward({ item, n = 1, glints, chime, gear }) {
  if (item) {
    addItem(item, n);
    G.ui.toast(`${ITEMS[item]?.name ?? item}${n > 1 ? ' \u00d7' + n : ''}`, {
      kind: 'item',
      icon: item,
      sub: 'Received',
    });
  }
  if (glints) {
    addGlints(glints);
    G.ui.toast(`${glints} glints`, { kind: 'glint', icon: 'glint', sub: 'Received' });
  }
  if (chime) {
    giveChime(chime);
    G.ui.toast(CHIMES[chime]?.name ?? chime, { kind: 'chime', icon: 'chime', sub: 'New Chime' });
  }
  if (gear) {
    giveGear(gear);
    G.ui.toast(GEAR[gear]?.name ?? gear, { kind: 'gear', icon: 'gear', sub: 'New gear' });
  }
  G.audio.play('item_get');
}
const join = async (id, text, color) => {
  joinParty(id);
  await G.ui.itemGet({ title: CAST[id].name + ' joins you', text, actor: CAST[id].look.actor, color, kind: 'join' });
};

// ------------------------------------------------------------------------------------------------ story beats
const BEATS = {
  async opening() {
    if (flag('opened_eyes')) return;
    setFlag('opened_eyes'); // from here on Toast rides with Leo
    await G.flow.cutscene(async () => {
      const P = G.player,
        pell = G.zone.entities.get('pell'),
        maren = G.zone.entities.get('maren'),
        at = P.position,
        near = (x, y, z) => at.clone().set(at.x + x, at.y + y, at.z + z);
      pell?.moveTo(near(1.9, 0, 1.3), Math.PI + 0.9);
      P.shot({ ...firstShot(at), dur: 0 });
      await wait(0.9);
      await say(
        'pell: Leo! *Leo!* She went right *over* you!',
        'bram: I caught an egg. | It hatched.',
        'toast: *Mama!*',
        'bram: I\u2019m not your mama. | *That\u2019s* your mama.',
        'pell: He\u2019s the colour of toast. | He\u2019s called Toast.',
        'bram: We\u2019re not *keeping* him.',
      );
      // look where to go, and at who is waiting there
      if (maren) P.shot({ pos: near(2.2, 3.4, 6.2), look: at.clone().set(0, 10, -4), fov: 40, dur: 1.4 });
      await say(
        'pell: Elder Maren\u2019s up by the tower. Top of the big steps. | That\u2019s the dragon\u2019s *nest,* up there. She\u2019ll know what to do.',
        'bram: Right. Up the steps. Give him back. | Home by lunch.',
        'toast: _Mama._',
      );
    });
    G.ui.hud.goalCard();
    save(true);
  },

  async gate_ambush() {
    if (flag('gate_cleared')) return;
    await G.flow.cutscene(async () => {
      if (first('gate_talk'))
        await say(
          'odile: Before we go any further. I am not \u201calong for the walk\u201d. I am the Court\u2019s Inspector of Dragons, and this is my investigation.',
          'bram: There\u2019s an Inspector of Dragons?',
          'odile: There is as of last night. The last one retired. | To a *hill.* | He was very specific about there being no dragons on it.',
          'bram/Block: Odile. The mist by the gatepost. | Is it supposed to have legs?',
          'odile: \u2026It is not on the form.',
        );
      else await say('odile: Again. And this time, hit the ones that are hitting *me.*');
      const r = await G.flow.battle('tutorial', { noFlee: true });
      if (r?.result !== 'win') return;
      setFlag('gate_cleared');
      setQuest('skystair');
      await say(
        'odile: Murk. Walking about, on legs, in *daylight.*',
        'bram: Her fire keeps it down. | Kept.',
        'odile: Then we should be quick. Seven hundred feet since midnight, and the Murk is not getting any further away.',
        'odile: Who knew there was an egg up there, incidentally? For the report.',
        'bram: Everyone. | You can see the nest from the *shop.*',
        'odile: \u2026That is not a helpful answer.',
        'bram: The Skystair\u2019s straight across the meadow. The first ember\u2019s at the top.',
      );
    });
    save(true);
  },

  async sable_rescue() {
    if (flag('sable_joined')) return;
    await G.flow.cutscene(async () => {
      if (first('sable_talk'))
        await say(
          'sable: Hello. Don\u2019t mind me. I\u2019m being murdered.',
          'bram: Hold on! We\u2019re coming!',
          'sable: No rush. There\u2019s only the four of them. | Five. | One was lying down.',
          'odile: Why are they after *you?*',
          'sable: I have something of theirs. I was *returning* it. | Nobody ever lets me finish that sentence.',
        );
      else await say('sable: You came back. | They were just telling me you wouldn\u2019t.');
      const r = await G.flow.battle('sable_rescue', { noFlee: true });
      if (r?.result !== 'win') return;
      await say(
        'sable: Thank you. | That\u2019s one bronze buckle, back with its owner. Seven graves to go.',
        'odile: You are a grave-robber.',
        'sable: Lapsed.',
        'odile: One does not *lapse* from\u2014',
        'sable: The dead lie still while the ground\u2019s warm. No dragon, no warmth, and they get up and count their belongings. | I\u2019ve been having a very long day.',
        'toast: Mama!',
        'sable: \u2026That\u2019s a dragon. | On your *head.*',
        'bram: Somebody stole his egg. We\u2019re taking him home.',
        'sable: Who\u2019d steal an *egg?* | Terrible person, probably.',
        'odile: You have gone red.',
        'sable: It\u2019s the hood.',
        'bram: We need his mother\u2019s embers. The first one\u2019s at the top of the Skystair.',
        'sable: There\u2019s also a Marshal at the top of the Skystair. Dead two centuries. Still inspecting the troops.',
        'sable: I know the way up. And I owe you. | I hate owing people. You can\u2019t put it back in the ground.',
      );
      setFlag('sable_joined');
      await join('sable', 'Knives, traps, and a list of things to give back.', '#ffab6b');
      await say('odile: For the record, I object.', 'sable: Is there a record?', 'odile: There is *always* a record.');
    });
    save(true);
  },

  async marshal() {
    if (flag('marshal_defeated')) return;
    await G.flow.cutscene(async () => {
      if (first('marshal_talk'))
        await say(
          'marshal/Taunt: You there! | You are out of uniform.',
          'bram: I\u2019m\u2014 | we\u2019ve come for the ember, sir.',
          'marshal: The ember is on the *high ground.* I hold the high ground. That is the whole of the military art, boy.',
          'odile: The high ground is sinking.',
          'marshal: \u2026Then we shall hold it *lower.*',
          'sable: He was like this in life. It\u2019s on his headstone.',
          'marshal/Taunt_Longer: Company! | Such as remains! | *Advance!*',
        );
      else await say('marshal: Back in the ranks, are we? | Good. I do so hate a short battle.');
      const r = await G.flow.battle('marshal', { arena: 'sky', noFlee: true });
      if (r?.result !== 'win') return;
      setFlag('marshal_defeated');
      await say(
        'marshal: Well fought. | Tell me. Did we hold?',
        'bram: \u2026You held, sir. Everyone got home.',
        'marshal: Ah. | _Dismissed, then._',
        'odile: That was not true.',
        'bram: No.',
        'odile: \u2026I shall leave it out of the report.',
      );
    });
    save(true);
  },

  async first_shard() {
    if (flag('shard_sky')) return;
    setFlag('marshal_defeated');
    await G.flow.cutscene(async () => {
      await G.ui.itemGet({
        title: 'The Sky Ember',
        text: 'A coal from the Ashmother\u2019s nest. There is a fire asleep in it.',
        shard: true,
        color: '#ff8a2e',
      });
      await say('bram: It\u2019s warm.', 'toast: *Ooh.*', 'bram: No. | Toast, that\u2019s not for| *Toast!*');
      setFlag('shard_sky'); // he eats it, and grows
      await wait(1.5);
      await say(
        'sable: He ate it. | He ate the *whole thing.*',
        'bram: Is he| bigger?',
        'odile: An ember is a hatchling\u2019s first meal. I have read about this. He will carry the fire home himself. | It is, irritatingly, *efficient.*',
        'bram: She had us, on the way up here. Right out in the open. | And she missed.',
        'odile: I have been *counting.* She always misses. By four paces, and on the same side.',
        'sable: So she\u2019s a bad shot.',
        'odile: Nobody is that bad, that *precisely.* She is not aiming at us. | She is steering us. Like sheep.',
        'bram: Where to?',
        'odile: Home. | *Away* from something.',
        'sable: \u2026',
        'odile: You are pale.',
        'sable: It\u2019s high up.',
        'sable: The other ember went down by the old ruins. *Under* the old ruins, by now. | There\u2019s a door. I\u2019ve never been able to open it.',
        'sable: And I have opened a lot of doors that didn\u2019t want me to.',
        'odile: Then let us see whether it cares for dragons.',
      );
      setQuest('undercroft');
    });
    save(true);
  },

  async windbell() {
    if (flag('windbell_talk')) return;
    setFlag('windbell_talk');
    setFlag('windbell');
    await say(
      'odile: A Windbell. The first wardens hung them on their belts and stepped off things.',
      'sable: On purpose?',
      'odile: One assumes it became on purpose.',
      'bram: So if I jump, and hold on\u2026',
      'odile: You fall *slowly.* | It is not flying. Please do not tell people that it is flying.',
    );
  },

  async warden_intro() {
    if (flag('warden_defeated')) return BEATS.warden_defeated();
    let won = false;
    await G.flow.cutscene(async () => {
      if (!flag('warden_spoke')) {
        await say(
          'warden: Who goes there.',
          'bram: Leo. Of Hearthmere. | I\u2019m looking for an ember.',
          'warden: It is not lost. | *I* am keeping it.',
          'odile: Orrin. | The first warden of the nest. He is in the front of the *book,* Leo. He has been dead three hundred years.',
          'warden: The nest went cold, so I rose. Somebody must keep the fire. | And here you have brought me the rest of it.',
          'toast: \u2026Mama?',
          'bram: He\u2019s not yours, sir. He\u2019s hers.',
          'warden: She *leaves.* Every morning, she leaves. | A small fire, kept down here, would never leave.',
          'sable: Leo? He\u2019s picking something up. | Leo, it\u2019s a very *large* something.',
          'bram: *That\u2019s* what she was steering us away from.',
          'warden: No one has relieved me. | And I do not leave my post.',
        );
        setFlag('warden_spoke');
      } else
        await say(
          'warden: You have come back. | _They do not usually come back._',
          'bram: You\u2019ve got something of his. I have to.',
        );
      const r = await G.flow.battle('warden', { arena: 'boss', noFlee: true, music: 'boss' });
      won = r?.result === 'win';
      if (won) setFlag('warden_defeated');
    });
    if (won) await BEATS.warden_defeated();
  },

  async warden_defeated() {
    if (flag('shard_deep')) return;
    setFlag('warden_defeated');
    await G.flow.cutscene(async () => {
      await wait(0.5);
      await say(
        'warden: You fight like a man with something to lose.',
        'sable: \u2026It was me.',
        'odile: Sable?',
        'sable: The egg. Last night. There was a voice, under the ruins, and it had *gold.* It said, bring me the egg and the two coals. | So I climbed up there and I took them.',
        'sable: And then it *kicked.* Halfway down. I thought, that\u2019s not a something. That\u2019s a *somebody.* | And I dropped the lot.',
        'bram: You dropped him on *me.*',
        'sable: I\u2019ve been trying to say so since breakfast. | Nobody ever lets me finish.',
        'odile: \u2026',
        'warden: I asked it of her. The fault is mine. | It is an old fault.',
        'warden: I slept. One night, in the fourth year, and the nest went cold. There was another island, then. Forty houses. | You will not find it in the front of the book.',
        'warden: So I stayed awake. I have stayed awake ever since. I thought: _a fire that cannot leave. Then it will never happen again._',
        'bram: He\u2019d have been cold down here. | He\u2019d have called you Mama, and he\u2019d have been *cold.*',
        'warden: \u2026Yes.',
      );
      await ask(
        'warden: The ember is yours, boy. But the watch is still mine. No one ever came. | I do not know how to stop.',
        '\u201cI\u2019m here. Go to sleep.\u201d',
      );
      await say(
        'bram: _I\u2019m here._ | _Go to sleep._',
        'warden: \u2026',
        'warden: Somebody used to say that to me.',
        'warden: ~Oh.~ | Is it always this quiet?',
        'He puts the ember into Leo\u2019s hands, the way you pass a lantern across a doorstep. Then there is only armour, and it is very light.',
      );
      await G.ui.itemGet({
        title: 'The Deep Ember',
        text: 'The other half of the fire. It has been held very carefully for a very long time.',
        shard: true,
        color: '#ff5a6e',
      });
      setFlag('shard_deep'); // the second one: he is as big as he will get for now
      await wait(1.5);
      setQuest('ring');
      await say(
        'toast: *Mama!*',
        'bram: \u2026He\u2019s as big as *me.*',
        'sable: Go on, then, Odile. | Say it.',
        'odile: I am writing the report.',
        'odile: \u201cEgg stolen by one thief. Egg *returned* by the same thief, up one staircase, down one crypt, and through some forty skeletons.\u201d',
        'odile: \u201cRecommendation: a lock for the tower, a warmer hood for the thief, and no further action.\u201d',
        'bram: That\u2019s the nicest thing I\u2019ve ever heard you say. | It had a *hood* in it.',
        'sable: \u2026Thank you.',
        'odile: Do not thank me. Walk. We are still sinking.',
      );
    });
    save(true);
  },

  async ring_bell() {
    if (flag('finished')) {
      await say('bram: She\u2019s asleep. | Nobody wake the dragon. It\u2019s on the *sign* now.');
      return;
    }
    if (!flag('shard_deep')) {
      await say(
        flag('shard_sky')
          ? 'bram: One ember in him. | One to go.'
          : 'bram: This is the way up to the nest. | The stone\u2019s gone cold.',
      );
      return;
    }
    let go = false;
    await G.flow.cutscene(async () => {
      if (first('confess')) {
        await say(
          'maren: You\u2019ve brought it all home. | Well now. Look at the *size* of him.',
          'bram: Maren, before we light it. | If I do this, she comes down.',
          'maren: That\u2019s the idea, love.',
          'bram: And then he goes home.',
          'maren: Yes.',
          'bram: I could just *not.* | He likes me. He\u2019s no trouble. He only ate the one door.',
          'maren: You could. | Somebody did, once. Kept hold of a thing because he couldn\u2019t bear it to leave.',
          'bram: \u2026He\u2019s under the hill.',
          'maren: You told that baby who his mama was. Every single time he asked. | I don\u2019t know that I\u2019d have managed it.',
          'toast: Mama?',
          'bram: \u2026I\u2019m not your mama. | Come on. Let\u2019s get you to her.',
        );
      } else await say('maren: Whenever you\u2019re ready, love. It\u2019s waited this long.');
      const c = await ask(
        'maren: He\u2019s got both halves of the fire in him. | Go on up, all of you. And stand well back from the front end.',
        'Light the nest',
        'Not just yet',
      );
      go = c === 0;
      if (go) await say('sable: Do we count to three, or go *on* three?', 'odile: On three.', 'bram: One. | Two\u2014');
      else await say('maren: Then have a look round first. It\u2019s a good view, when it isn\u2019t falling.');
    });
    if (go) await G.flow.ending();
  },
};
BEATS.marshal_intro = BEATS.marshal;
BEATS.glide = BEATS.windbell;
BEATS.shard_sky = BEATS.first_shard;
BEATS.shard_deep = BEATS.warden_defeated;

let running = null;
/** Named story beats called by zones. Safe to call twice: finished beats do nothing, a running beat is not started again. */
export async function beat(id) {
  const f = BEATS[id];
  if (!f) {
    console.warn('no beat', id);
    return;
  }
  if (running) return running.p;
  const run = { id };
  running = run;
  run.p = (async () => {
    try {
      await f();
    } catch (e) {
      slip(e, `beat ${id}`);
    } finally {
      running = null;
    }
  })();
  return run.p;
}

// ------------------------------------------------------------------------------------------------ villagers
const stage = () => (flag('finished') ? 'done' : G.state.quest);
/** pick by stage, falling back to the nearest earlier stage that has lines */
const ORDER = ['wake', 'gate', 'skystair', 'undercroft', 'warden', 'ring', 'done'];
const byStage = t => {
  for (let i = ORDER.indexOf(stage()); i >= 0; i--) if (t[ORDER[i]]) return [ORDER[i], t[ORDER[i]]];
  return ['', { a: [] }];
};
/** Leo knocks at a door (src/data/doors.js) */
export const knock = id => say(answer(id, stage(), ORDER));
/** {stage:{a:[first time lines], b:[every time after]}} */
async function chat(npc, table) {
  const [s, t] = byStage(table);
  if (!s) return;
  if (first(npc + '_' + s) || !t.b) await say(t.a);
  else await say(t.b);
}

/** Gruff's list, once the bell has rung: one hour at a time, in order. An hour already stood can be stood again. */
async function nightWatch() {
  if (first('watch_hello')) {
    await say(
      'gruff: About nights. | The mist comes up to the gate. Since you lit that nest.',
      'gruff: It\u2019s got *echoes* in it. Everything that fire ever burned off. They\u2019re stronger than they were. | They\u2019ve had time to think.',
      'odile: And you have been holding them off alone?',
      'gruff: I\u2019ve been holding the *gate.* | There\u2019s a rota. Six hours. They\u2019re all blank.',
    );
  }
  const next = nextWatch(),
    done = WATCHES.filter(stood);
  const options = [
    next && [`Stand ${next.name}`, next],
    done.length && ['Stand an hour again', 'again'],
    ['Not tonight', null],
  ].filter(Boolean);
  let [, pick] =
    options[
      await ask(
        next
          ? `gruff: ${watchesStood() ? `${watchesStood()} of ${WATCHES.length} signed for.` : 'First one\u2019s the cellar.'} | You standing?`
          : 'gruff: Rota\u2019s full. Every hour signed. | You can always go round again.',
        ...options.map(o => o[0]),
      )
    ];
  if (pick === 'again') pick = done[await ask('gruff: Which?', ...done.map(w => w.name), 'Never mind')] ?? null;
  if (!pick) {
    await say('gruff: Gate\u2019ll be here.');
    return;
  }
  await standWatch(pick);
}
async function standWatch(w) {
  await G.flow.cutscene(async () => {
    await say(w.before);
    healAll();
    const r = await G.flow.battle(w.id, {
      arena: ENCOUNTERS[w.id].arena,
      music: ENCOUNTERS[w.id].boss ? 'boss' : undefined,
    });
    if (r?.result !== 'win') return;
    if (stood(w)) {
      await say('gruff: Signed for. | Again.');
      return;
    }
    setFlag(w.id);
    await say(w.after);
    reward(w.prize);
  });
  save(true);
}

const NPCS = {
  async maren() {
    if (!flag('met_maren')) {
      await say(
        'maren: There you are. | You\u2019ve got a dragon on your head, love.',
        'bram: It fell on me. | Is it yours?',
        'maren: He\u2019s the *Ashmother\u2019s.* She sleeps on this tower, and the heat of her goes down through the stone. That\u2019s what holds the island up.',
        'maren: Last night somebody took her egg. So she\u2019s out looking for it, and her nest\u2019s gone cold. | We\u2019ve been sinking since midnight.',
        'bram: But I\u2019ve *got* him! | EXCUSE ME! HE\u2019S DOWN HERE!',
        'odile: I would not. She sees a boy in armour, wearing her child. | What would *you* conclude?',
      );
      await say(
        'odile: Odile Vantreaux, Court Inspector of Dragons. One dragon\u2019s egg, stolen. | You are wearing the evidence.',
        'maren: She\u2019ll not land for a thief. But no dragon stays away from a lit nest. | Her two embers went missing with the egg. Bring me those, and she\u2019ll come down, and you can hand him over gently.',
        'maren: One fell at the top of the *Skystair.* The other went down under the old *ruins.* | And it has to be tonight, or we\u2019re in the Murk. Houses and all.',
        'bram: I\u2019ll get them. Both. Today.',
        'odile: *We* will. I need them for the report. You may carry things. | You appear to have a gift for it.',
        'maren: Leo. | He\u2019ll be frightened, later, when it\u2019s dark. When you were small and couldn\u2019t sleep, what did I say to you?',
        'bram: You said, \u201cI\u2019m here. Go to sleep.\u201d',
        'maren: That\u2019s right. | It\u2019s all any of them want.',
      );
      setFlag('met_maren');
      setFlag('odile_joined');
      await join('odile', 'Court mage. Fire, ice, and a clipboard.', '#c79bff');
      setQuest('gate');
      save(true);
      await say(
        'maren: The Skystair first. Out through the gate, past the market, and over the bridge. | Follow the light. It\u2019s what\u2019s left of her warmth, and it knows where the rest went.',
        'odile: The gate, then. Try to keep up.',
        'bram: You don\u2019t know where it is.',
        'odile: I will know when I am *there.*',
      );
      return;
    }
    await chat('maren', {
      gate: {
        a: ['maren: Out by the gate, love. Gruff will grumble. Let him, it\u2019s his hobby.'],
        b: ['maren: Eat something first. Isolde\u2019s got a pot on.'],
      },
      skystair: {
        a: [
          'maren: The Skystair\u2019s only frightening if you look down. And you can\u2019t see the bottom now anyway, so that\u2019s something.',
          'maren: Has he eaten?',
          'bram: He\u2019s eaten my *glove.*',
          'maren: That\u2019ll be his teeth coming.',
        ],
        b: ['maren: Up is the hard one. Down looks after itself.'],
      },
      undercroft: {
        a: [
          'maren: He\u2019s *grown!* And warm as a loaf. | You\u2019re good at this, love.',
          'maren: Leo, there\u2019s a thing I should say to you. About when his mother comes\u2014',
          'bram: When I\u2019m back! I promise! We\u2019re nearly there!',
          'maren: \u2026Yes, all right, love. When you\u2019re back.',
        ],
        b: ['maren: It\u2019ll keep. | It\u2019s kept this long.'],
      },
      warden: {
        a: [
          'maren: You\u2019ve been down there, then. Is he still keeping watch?',
          'bram: Who?',
          'maren: There\u2019s a line in the front of the book. \u201cOrrin has the nest.\u201d | Nobody ever wrote that he *finished.*',
        ],
        b: ['maren: Be kind to him, if you can. He\u2019s only doing what we asked.'],
      },
      ring: {
        a: [
          'maren: Whenever you\u2019re ready. | I\u2019m not going anywhere. None of us are, thanks to you. | _Well. Down a bit._',
        ],
      },
      done: {
        a: [
          'maren: Warm feet. First time in days. | She snores, mind. It comes right down the chimney.',
          'maren: I wouldn\u2019t change it.',
        ],
        b: ['maren: He was down here before breakfast, looking for you. | Well. Shouting \u201c*Weo!*\u201d'],
      },
    });
  },

  async tobin() {
    await chat('tobin', {
      wake: {
        a: [
          'tobin/Cheer: Leo! My friend! Catastrophe! | Have you considered *shopping?*',
          'tobin: Everything\u2019s half price. | Everything was doubled this morning. But it\u2019s half price *now.*',
        ],
        b: [
          'tobin: Prices are falling almost as fast as we are! | Maren\u2019s waiting for you, by the way. Up by the tower.',
        ],
      },
      gate: {
        a: [
          'tobin: Going outside? *Brave!* Going outside without a potion? | Also brave. Briefly.',
          'odile: These are labelled \u201cPosh Water\u201d.',
          'tobin: Imported water, madam.',
        ],
        b: ['tobin: Every item guaranteed, until you leave the shop!'],
      },
      skystair: {
        a: [
          'tobin/Cheer: The Skystair! I sold a rope to the last fellow who climbed that.',
          'bram: How did it go?',
          'tobin: He never came back to complain!',
        ],
        b: ['tobin: I have a ladder. It\u2019s decorative. | It leans on you.'],
      },
      undercroft: {
        a: [
          'tobin: A crypt, you say. Untouched, you say. | Tell me, are there *fixtures?*',
          'sable: No.',
          'tobin: Is that a professional opinion?',
          'sable: It\u2019s a warning.',
        ],
        b: ['tobin: If you see a nice candlestick, I\u2019m only asking you to *look* at it.'],
      },
      ring: {
        a: [
          'tobin: You did it. You actually\u2014 | I had \u201cSinking Sale\u201d painted. On *both sides.*',
          'tobin: I\u2019m very happy. I\u2019ll be very happy tomorrow. Let me have today.',
        ],
        b: ['tobin: Buy something heavy. Quickly. For balance.'],
      },
      done: {
        a: ['tobin/Cheer: Real estate, my friend! Everything here has just gone *up!*'],
        b: ['tobin: Altitude surcharge. I\u2019m sorry. It\u2019s the air. It\u2019s fresher.'],
      },
    });
    await G.ui.openShop('tobin');
  },

  async pell() {
    if (flag('snail_found') && !flag('snail_done')) {
      await say(
        'bram: Pell. Is this him?',
        'pell/Cheer: *General Lettuce!* You were gone for _five hours!_ That\u2019s ten feet!',
        'pell: He went to leave the island. He told me with his eyes. Except they\u2019re on sticks, so they\u2019re hard to read.',
        'pell: You can have my best thing. I found it in the well. It sings if you\u2019re sad at it.',
      );
      setFlag('snail_done');
      reward({ chime: 'haste', glints: 25 });
      save(true);
      return;
    }
    const met = G.state.strays.length,
      treat = PELL.find(([need]) => met >= need && !flag('strays_' + need));
    if (treat) {
      const [need, prize, lines] = treat;
      setFlag('strays_' + need);
      await say(lines);
      reward(prize);
      save(true);
      return;
    }
    await chat('pell', {
      wake: {
        a: [
          'pell: Leo, why are we closer to the clouds that are *under* us?',
          'bram: His mum keeps us up. And she\u2019s out looking for him.',
          'pell: But he\u2019s *here.*',
          'bram: I know he\u2019s here.',
          'pell: Have you *told* her?',
          'bram: \u2026She\u2019s not a good listener.',
        ],
        b: [
          'pell: If the island goes all the way down, will we be a *normal* island? | Ask Maren! She\u2019s up by the tower!',
        ],
      },
      gate: {
        a: [
          'pell: If he thinks you\u2019re his mum, do you have to do what mums do?',
          'bram: Like what?',
          'pell: Say no to things.',
          'bram: I don\u2019t think I\u2019d be any| Toast. *No.* Put it down.',
          'pell: You\u2019re really good!',
        ],
        b: ['pell: Is Odile your boss or your mum?', 'odile: Neither.', 'pell: That\u2019s what a boss would say.'],
      },
      skystair: {
        a: [
          'pell: Do skeletons know they\u2019re skeletons? | Or do they just think everyone else is wearing too much?',
          'sable: \u2026I\u2019m going to be thinking about that for the rest of my life.',
        ],
        b: ['pell: How high do you have to go before it\u2019s down again?'],
      },
      undercroft: {
        a: ['pell: Is it dark in the Undercroft?', 'bram: Very.', 'pell: Then how does the dark know where to stop?'],
        b: ['pell: If you meet someone dead, ask them if it\u2019s boring.'],
      },
      ring: {
        a: [
          'pell: You look different.',
          'bram: Taller?',
          'pell: No. | Like when you\u2019ve been sick, and then you\u2019ve *been* sick.',
        ],
        b: ['pell: Can I hold him one last time? | Two last times?'],
      },
      done: {
        a: [
          'pell: I can see all the other islands again. Do you think they can see *us?*',
          'bram: I should think so.',
          'pell: Good. | I\u2019ve been waving for ages.',
        ],
        b: [
          'pell: Toast comes down at breakfast and sits on the roof. Isolde says it\u2019s a very strong roof. | It *isn\u2019t.*',
        ],
      },
    });
    if (!flag('snail_asked') && ORDER.indexOf(stage()) >= 1) {
      setFlag('snail_asked');
      await say(
        'pell: Also I\u2019ve lost General Lettuce. He\u2019s a snail. He was going towards the gate. | He had a *look* about him.',
      );
      G.ui.toast('General Lettuce', { kind: 'quest', icon: 'quest', sub: 'New favour' });
    } else if (flag('snail_asked') && !flag('snail_found'))
      await say('pell: Any sign of the General? He\u2019s about this big, and *very* disappointed in everyone.');
  },

  async gruff() {
    if (flag('snail_asked') && !flag('snail_found')) {
      await say(
        'bram: Gruff, you haven\u2019t seen a snail?',
        'gruff: Papers.',
        'bram: Sorry?',
        'gruff: That\u2019s what I said to *him.* He had none. So he\u2019s been detained.',
        'gruff: \u2026He\u2019s on my sandwich. He\u2019s been on it since ten. I didn\u2019t like to say anything.',
        'gruff: Take him. Mind his head.',
      );
      setFlag('snail_found');
      G.ui.toast('General Lettuce', { kind: 'quest', icon: 'quest', sub: 'In custody' });
      save(true);
      return;
    }
    if (flag('finished') && flag('t_gruff_done')) {
      await nightWatch();
      return;
    }
    await chat('gruff', {
      wake: {
        a: [
          'gruff: Gate\u2019s shut.',
          'bram: Why?',
          'gruff: Elder\u2019s orders. | Also, I looked over the edge. | Also, I\u2019m not doing that again.',
        ],
        b: ['gruff: Talk to Maren. Then talk to me. Then I\u2019ll sigh, and open it.'],
      },
      gate: {
        a: [
          'gruff: \u2026',
          'gruff: _Hhhhh._ | Go on, then. It\u2019s open.',
          'gruff: There\u2019s something moving in the mist out there. I asked it for papers.',
          'odile: And?',
          'gruff: It had *teeth.* Is that a form of papers?',
        ],
        b: ['gruff: It\u2019s open. Don\u2019t make me do the sigh again.'],
      },
      skystair: {
        a: [
          'gruff: Heard the fight. Would\u2019ve helped. | Somebody has to hold the gate.',
          'sable: It\u2019s attached to the wall.',
          'gruff: And whose doing d\u2019you think *that* is?',
        ],
        b: ['gruff: Twenty-six years on this gate. It\u2019s never once got away.'],
      },
      undercroft: {
        a: [
          'gruff: Another one\u2019s come through while you were up there. Bony fellow. *Very* polite. Wiped his feet.',
          'gruff: They were only feet. | No boots. | He still wiped them.',
        ],
        b: ['gruff: You look after that lot. The mage is scared stiff. She walks loud.'],
      },
      ring: {
        a: [
          'gruff: That\u2019s both of them? | Hm.',
          'gruff: Never doubted it.',
          'gruff: _I did. All day. But I did it facing the other way._',
        ],
        b: ['gruff: Go and light it. I\u2019ll be facing the right way, this once.'],
      },
      done: {
        a: [
          'gruff: She came past the gate last night. The big one. I asked her for papers.',
          'bram: You *didn\u2019t.*',
          'gruff: She looked at me. | I\u2019ve put her down as \u201cknown to the gate\u201d.',
        ],
        b: ['gruff: Papers. | \u2026I\u2019m joking. That was a joke. I\u2019m trying it out.'],
      },
    });
  },

  async isolde() {
    if (flag('soup_eaten') && !flag('soup_done')) {
      await say(
        'isolde: He ate it? All of it? Did he say anything?',
        'bram: He said, \u201cTell the pot I forgive it.\u201d',
        'isolde: \u2026That\u2019s my father\u2019s way of saying it needed salt.',
        'bram: Wick is your *father?*',
        'isolde: Four years on that hill, because I said I didn\u2019t need help with the stairs. We\u2019re both waiting for the other one to go first.',
        'isolde: Here. For your trouble. | And take him another bowl tomorrow. *I\u2019m* not asking. The *pot* is asking.',
      );
      setFlag('soup_done');
      reward({ item: 'hi_potion', n: 2 });
      save(true);
    } else if (flag('tab_asked') && !flag('tab_paid')) {
      const c = await ask(
        'isolde: Ambrose? | *Ambrose.* Nine glints, one pear cider, two hundred and six years ago. It\u2019s the first line in the oldest book. My family\u2019s been *furious* about it.',
        'Pay the nine glints',
        'Later',
      );
      if (c === 0) {
        if (pay(9)) {
          setFlag('tab_paid');
          await say(
            'isolde: \u2026There. Crossed out. | I thought I\u2019d feel triumphant.',
            'isolde: Tell him it\u2019s settled. And tell him the cider\u2019s better now. We changed the pears.',
          );
          save(true);
        } else
          await say(
            'isolde: You\u2019re short, love. It\u2019s waited two centuries. It\u2019ll wait while you find a coin.',
          );
      }
    } else
      await chat('isolde', {
        wake: {
          a: [
            'isolde: Leo. | What is that, and why is it looking at my *pie?*',
            'bram: He\u2019s only a baby.',
            'isolde: So were you, once, and you ate the table.',
          ],
          b: [
            'isolde: Every cup in the house slid an inch to the left this morning. I\u2019ve moved the house instead.',
          ],
        },
        gate: {
          a: [
            'isolde: You\u2019re the court mage? You\u2019re very small.',
            'odile: I am *standard.* It is the hat that is large.',
          ],
          b: ['isolde: Beds are free today. If we hit the Murk, I\u2019ll bill you.'],
        },
        skystair: {
          a: [
            'isolde: You\u2019ve grass in your hair, and is that a *bone?*',
            'sable: That one\u2019s mine. | I mean. It isn\u2019t. But I\u2019m looking after it.',
          ],
          b: ['isolde: Bed or broth? You look like both.'],
        },
        undercroft: {
          a: ['isolde: Bread\u2019s rising. | It\u2019s the only thing on this island that is.'],
          b: ['isolde: I\u2019ve put the lamp in the window. It\u2019s daft, at noon. I know it is.'],
        },
        ring: { a: ['isolde: Go *on!* What are you doing in here? | \u2026All right. One bowl. Then go on.'] },
        done: {
          a: [
            'isolde: My father came down for supper. | He said the stairs needed sweeping. I said, \u201cThere\u2019s the broom.\u201d',
            'isolde: Best evening of my life.',
          ],
          b: ['isolde: He\u2019s asleep on my chimney. I\u2019ve not lit a fire since. | Haven\u2019t needed to.'],
        },
      });
    if (!flag('soup_asked') && ORDER.indexOf(stage()) >= 2) {
      const c = await ask(
        'isolde: If you\u2019re passing the hermit in the meadow, would you take him this? It\u2019s only soup. I had too much. | I made too much. | On purpose.',
        'Take the soup',
        'Not now',
      );
      if (c === 0) {
        setFlag('soup_asked');
        G.ui.toast('Isolde\u2019s soup', { kind: 'quest', icon: 'soup', sub: 'New favour' });
      }
    }
    const c = await ask('isolde: Will you rest a minute?', 'Rest by the fire', 'No, thank you');
    if (c === 0) {
      await G.gfx.cover('fade', 0.6);
      healAll();
      G.audio.play('mend');
      await wait(0.7);
      await G.gfx.uncover('fade', 0.8);
      G.ui.toast('Everyone is rested', { kind: 'heal', icon: 'heart', sub: 'HP and MP restored' });
      save();
    }
  },

  async wick() {
    if (flag('soup_asked') && !flag('soup_eaten')) {
      await say(
        'wick: You smell of thyme and an argument.',
        'bram: Isolde sent soup.',
        'wick: She did not. The soup escaped, and you happened to be in front of it.',
        'wick/Use_Item: \u2026',
        'wick: \u2026',
        'wick: Tell the pot I forgive it.',
      );
      setFlag('soup_eaten');
      G.ui.toast('One empty bowl', { kind: 'quest', icon: 'soup', sub: 'Take it back to Isolde' });
      save(true);
      return;
    }
    const n = featherCount();
    if (first('wick_hello'))
      await say(
        'wick: Good evening.',
        'bram: It\u2019s morning.',
        'wick: For *you,* perhaps. I\u2019m facing the other way.',
        'wick: Echo feathers. Big wings shake them out of the air, and they fall where no one looks. | Twelve, on this island and under it. Bring me some. I\u2019m building a bird. | *Slowly.*',
      );
    setFlag('feathers_asked');
    for (const [need, r, lines] of WICK)
      if (n >= need && !flag('feathers_' + need)) {
        setFlag('feathers_' + need);
        await say(lines);
        reward(r());
        save(true);
        return;
      }
    await chat('wick', {
      wake: { a: ['wick: The staircase is afraid of you. That\u2019s why it moves.'] },
      skystair: {
        a: [
          'wick: The stair that crumbles is only shy. Don\u2019t stand there *looking* at it.',
          'wick: And if a spring won\u2019t take you high enough, ask it twice before you ask it to be a different spring.',
        ],
        b: [
          'wick: Hit a thing from above and it will tell you what\u2019s in it. | This is also true of people, but it\u2019s *rude.*',
        ],
      },
      undercroft: {
        a: [
          'wick: You have half a fire at your shoulder. The ruin\u2019s only waiting to be warmed.',
          'wick: Down there, a light isn\u2019t for seeing by. It\u2019s for *telling* things. | The mage will understand. She\u2019ll pretend she doesn\u2019t.',
        ],
        b: ['wick: A heavy thing wants to be sat on a plate. Don\u2019t we all.'],
      },
      warden: {
        a: [
          'wick: When the floor\u2019s too far away, stop asking the floor. | The air down there has been holding its breath for years. Let it *out* under you.',
        ],
        b: ['wick: If you want to beat a man who never sleeps, don\u2019t bother being quiet.'],
      },
      ring: {
        a: [
          'wick: You put somebody to bed. I can always tell.',
          'wick: It\u2019s the hardest thing in the world, going to sleep. You have to believe that everyone else will *manage.*',
        ],
        b: ['wick: Go and light your lamp. I\u2019ll be the one not clapping. | I\u2019ll be holding a bird.'],
      },
      done: {
        a: ['wick: I went down the hill. It\u2019s closer than it was. | That\u2019s hills for you.'],
        b: ['wick: There\u2019s a broom in that inn that has been waiting for me *personally.*'],
      },
    });
    if (n && n < 12) {
      const next = WICK.find(w => n < w[0]);
      if (next)
        await say(
          `wick: ${n === 1 ? 'One feather' : n + ' feathers'}. | At ${next[0]} we\u2019ll talk again. Or I will, and you\u2019ll be nearby.`,
        );
    }
  },

  async ghost() {
    if (flag('tab_paid') && !flag('tab_done')) {
      await say(
        'bram: Ambrose? It\u2019s paid. The nine glints. She crossed it out.',
        'ghost: Oh. | Oh, that *is* kind.',
        'ghost: Two hundred and six years I\u2019ve been lying there thinking, _I must pop back._ And one never does.',
        'bram: She says they changed the pears.',
        'ghost: Have they! | Well. One can\u2019t be there for everything.',
        'ghost: Please, have this. I was buried with it, and I\u2019m afraid I never learned to play.',
      );
      setFlag('tab_done');
      reward({ chime: 'volt' });
      save(true);
      return;
    }
    if (first('ghost_hello')) {
      await say(
        'ghost: Oh! I do beg your pardon. I\u2019d have tidied.',
        'bram/Block: ~Skeleton!~',
        'ghost: Where? | Ah. | Yes. I\u2019m so sorry. That\u2019ll be me.',
        'ghost: Ambrose. Deceased. It\u2019s really no trouble. How do you do?',
        'odile: \u2026How do you *do.*',
        'ghost: Normally I\u2019d be asleep. But it\u2019s gone so *cold* upstairs. One does lie awake, wondering if something\u2019s the matter.',
        'bram: \u2026I\u2019m sorry. We\u2019re mending it.',
        'ghost: Oh, please don\u2019t be sorry. | I\u2019m only dead. It isn\u2019t as though I had plans.',
      );
      return;
    }
    if (!flag('tab_asked')) {
      setFlag('tab_asked');
      await say(
        'ghost: I wonder if I might ask a small favour. It\u2019s rather embarrassing.',
        'ghost: I left the inn without paying. One cider. Nine glints. I\u2019d gone out to look at the stars, you see, and there was less railing than I remembered.',
        'ghost: If you were passing, with nine glints about you\u2026 I\u2019d hate to be thought *that* sort of person.',
      );
      G.ui.toast('An old tab', { kind: 'quest', icon: 'quest', sub: 'New favour' });
      save(true);
      return;
    }
    await chat('ghost', {
      wake: {
        a: [
          'ghost: The large gentleman at the end? That\u2019s Orrin. He was first. He never took a day off. | I\u2019m told that\u2019s how it started.',
        ],
      },
      warden: {
        a: [
          'ghost: The large gentleman past the last door? That\u2019s Orrin. The first warden. He never took a day off. | I\u2019m told that\u2019s how it *started.*',
          'ghost: He walks the hall at midnight, and he stops at each of us, and he says, \u201cAll\u2019s well.\u201d',
          'ghost: It isn\u2019t, of course. But one does appreciate being told.',
        ],
        b: ['ghost: Mind the third step. It isn\u2019t dangerous. It\u2019s only that I\u2019m fond of it.'],
      },
      ring: {
        a: [
          'ghost: He went past just now, without his armour. | He looked ever so young.',
          'ghost: He said \u201cGood night, Ambrose.\u201d Not \u201cAll\u2019s well.\u201d \u201c*Good night.*\u201d',
          'ghost: Do go and light it. I believe I could sleep, now.',
        ],
        b: ['ghost: Good night. | It\u2019s been so nice to have been up.'],
      },
    });
  },
};
/** strays befriended, reward, lines */
const PELL = [
  [
    4,
    { chime: 'frost', glints: 40 },
    [
      'pell: You\u2019ve got *four!* Can I hold one? | Can I hold all of them?',
      'bram: One at a time. That one\u2019s a bit| sharp.',
      'pell: I\u2019m going to write them all down in a book. You bring them, I\u2019ll do the drawings. | Here. This was humming at me. It likes them more than it likes me.',
    ],
  ],
  [
    8,
    { gear: 'snail_shell', glints: 100 },
    [
      'pell: Eight! I\u2019ve had to turn the page.',
      'pell: The General wants you to have his old shell. | He\u2019s been *very* brave about sharing the garden.',
      'bram: Tell him I\u2019m honoured.',
      'pell: He knows. He\u2019s insufferable.',
    ],
  ],
  [
    STRAY_IDS.length,
    { gear: 'wild_bell', glints: 300 },
    [
      'pell: That\u2019s all of them. | That\u2019s *all* of them!',
      'pell: I tied a bell to a string and every single one came to look. So it\u2019s theirs, really. But they haven\u2019t got pockets.',
      'pell: Leo? Can they all go up the tower and meet Toast\u2019s mum?',
      'bram: I\u2019d worry if they didn\u2019t.',
    ],
  ],
];
/** feathers needed, reward, lines */
const WICK = [
  [
    3,
    () => ({ item: 'ether', n: 2, glints: 40 }),
    [
      'wick: Three. That\u2019s an *opinion* of a bird.',
      'wick: Take these. I drank one once, and could hear colours. They were mostly complaining.',
    ],
  ],
  [
    6,
    () => ({ chime: 'quake', glints: 80 }),
    [
      'wick: Six is a wing. A wing on its own is only a *wave.* | Hello. | You see?',
      'wick: This was in my shoe. It\u2019s been biting me for a year. You\u2019ll like it.',
    ],
  ],
  [
    12,
    () => ({ gear: 'bellplate', glints: 200 }),
    [
      'wick: \u2026Twelve.',
      'wick: I never thought about what I\u2019d do when it was a bird.',
      'bram: Does it fly?',
      'wick: It\u2019s made of *echoes,* lad. It doesn\u2019t fly. | It *comes back.*',
      'wick: Here. I was a warden too, for one summer. I put this down and never picked it up. You look like someone who\u2019ll carry it lightly.',
    ],
  ],
];

let talking = false;
/** Called when the player talks to an npc id. Runs the right conversation for current flags/quest and applies results. */
export async function talkTo(npcId) {
  const f = NPCS[npcId];
  if (!f) {
    console.warn('no npc', npcId);
    return;
  }
  if (talking || running) return;
  talking = true;
  const m = G.mode;
  G.ui.hold?.(npcId);
  G.mode = 'dialogue';
  try {
    await f();
  } catch (e) {
    slip(e, `talk ${npcId}`);
  } finally {
    talking = false;
    G.ui.release?.();
    if (G.mode === 'dialogue') G.mode = m === 'dialogue' ? 'field' : m;
  }
}
export const BEAT_IDS = Object.keys(BEATS),
  NPC_IDS = Object.keys(NPCS);

// ------------------------------------------------------------------------------------------------ banter: spoken over play, never stops the game
/** {id, when(), lines} : each plays once, when things are calm. Order is priority. */
const Z = () => G.zone?.id,
  q = s => G.state.quest === s;
export const BANTER = [
  {
    id: 'b_gate',
    when: () => q('gate') && has('odile'),
    lines: [
      'odile: Is that house *supposed* to lean?',
      'bram: It\u2019s the island that\u2019s leaning. The house is fine.',
      'odile: That is so much worse.',
    ],
  },
  {
    id: 'b_meadow',
    when: () => q('skystair') && !has('sable'),
    lines: ['bram: You could just say you\u2019re nervous.', 'odile: I could also say I am a teapot.'],
  },
  {
    id: 'b_sable1',
    when: () => q('skystair') && has('sable'),
    lines: [
      'sable: So how does one become an Inspector of Dragons?',
      'odile: Examination.',
      'sable: And how many people sat it?',
      'odile: \u2026It was a *difficult* examination.',
    ],
  },
  {
    id: 'b_climb',
    when: () => q('skystair') && has('sable') && (G.player?.position?.y ?? 0) > 14,
    lines: ['bram: Don\u2019t look down.', 'sable: I like down. I\u2019ve got friends there.'],
  },
  {
    id: 'b_held',
    when: () => q('undercroft'),
    lines: [
      'odile: Sable. How did you know that the second ember fell by the ruins?',
      'sable: It\u2019s| a guess.',
      'bram: It was a *really* good guess.',
    ],
  },
  {
    id: 'b_crypt1',
    when: () => Z() === 'undercroft',
    lines: [
      'sable: Nobody touch anything.',
      'odile: You are telling *us?*',
      'sable: I\u2019m mostly saying it out loud for me.',
    ],
  },
  {
    id: 'b_crypt2',
    when: () => Z() === 'undercroft' && (flag('windbell') || G.state.abilities.glide),
    lines: ['bram: I\u2019m *flying!*', 'odile: You are not.'],
  },
  {
    id: 'b_crypt3',
    when: () => Z() === 'undercroft' && (G.state.items.boss_key ?? 0) > 0,
    lines: [
      'sable: That key\u2019s been polished. Recently.',
      'odile: By whom?',
      'sable: By somebody who\u2019s *waiting.*',
    ],
  },
  {
    id: 'b_tired',
    when: () => q('warden') && flag('t_ghost_hello'),
    lines: ['odile: You are humming to it.', 'bram: He likes it.', 'odile: \u2026Do the second part again.'],
  },
  {
    id: 'b_ring',
    when: () => q('ring') && Z() === 'overworld',
    lines: [
      'sable: What will you do after?',
      'bram: Give him back.',
      'sable: And after that?',
      'odile: _We are working on it._',
    ],
  },
  {
    id: 'b_done',
    when: () => q('done'),
    lines: ['odile: I have extended my inspection.', 'bram: Until when?', 'odile: The form does not specify.'],
  },
];
