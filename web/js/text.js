// Every word the player reads.
export const RANKS = ['Cold', 'Sharp', 'Vicious', 'Lethal', 'Last Warning']
export const TAGS = ['Shot', 'Precision', 'Point blank', 'Strike', 'Kick', 'Sweep', 'Flying knee', 'Counter', 'Disarm', 'Throw', 'Finisher', 'Dodge', 'Perfect dodge', 'Slide shot', 'Dive shot', 'Vault', 'Pickup', 'Blade', 'Hurled', 'Slammed', 'Through glass', 'Chandelier', 'Speaker blast', 'Furniture', 'Bowled over', 'Blackout', 'Deflect', 'Shoulder charge', 'Double', 'Last one standing']
export const ARMS = ['Bare hands', 'Kite-9', 'Twin Kites', 'Magistrate', 'Hornet', 'Verdict', 'Lancer', 'Halo', 'Shock baton', 'Rapier', 'Pool cue', 'Bottle', 'Bar stool', 'Ice bucket']
export const GRADES = ['D', 'C', 'B', 'A', 'S', 'S+', 'Legendary']
// Where each grade starts, and what each part of it weighs: the same numbers as Flow.grade in game/combat/flow.blood.
export const CUTS = [0, 0.38, 0.52, 0.65, 0.77, 0.86, 0.93]
export const AXES = [
  ['Variety', 0, 0.26, 'Use more of the room. Twenty different moves fills this.'],
  ['Flow', 4, 0.26, 'Stay at Vicious or better, and let one chain run long.'],
  ['Grace', 2, 0.22, 'Fewer hits taken. Dodge or counter when a weapon flashes.'],
  ['Tempo', 1, 0.16, 'Go to them. Every second counts against this one.'],
  ['Accuracy', 3, 0.10, 'Fire less, from closer. A slide shot rarely misses.'],
]
// Two deeds close together that deserve a name. For show: the score comes from the deeds themselves.
export const NUMBERS = [
  [13, 5, 'Low road'], [8, 9, 'Return to sender'], [9, 16, 'Fair trade'], [12, 7, 'After you'], [12, 10, 'Not tonight'], [7, 10, 'Last word'], [6, 10, 'Dropped in'], [5, 10, 'Rug pulled'],
  [20, 14, 'Grand entrance'], [20, 10, 'Grand entrance'], [15, 14, 'Over the bar'], [15, 6, 'Over the bar'], [25, 10, 'Lights out'], [26, 10, 'Point taken'], [27, 19, 'Wallflower'], [23, 18, 'Table service'], [4, 24, 'Ten pins'],
  [16, 2, 'Found this'], [17, 26, 'On guard'], [22, 28, 'Encore'], [8, 2, 'Yours, I think'], [9, 6, 'Package deal'], [18, 10, 'House clearance'], [21, 28, 'Mind your heads'],
]
export const CHAINS = [[50, 'They’ll talk about this'], [36, 'Standing ovation'], [25, 'Full house'], [16, 'Showstopper'], [10, 'Centre stage'], [5, 'On the floor']]
export const LINES = [
  ['Doorman', 'Private function. Whoever you were, you’re retired.'],
  ['House speaker', 'Ladies and gentlemen, please remain near the exits.'],
  ['The Maître', 'They cleared the floor for you. Do try to be worth it.'],
  ['The Maître', 'You sent word you were coming. How very old-fashioned.'],
  ['', ''],
  ['The Maître', 'Lights. A little mystery improves everyone.'],
  ['The Maître', 'No more guests. No more manners.'],
  ['', ''],
  ['Vale', 'I know this room in the dark.'],
]
export const STAGES = ['Get past the door', 'Clear the foyer', 'Take the dance floor', 'Hold the floor', 'Break the house guard', 'The Maître', 'Contract closed', 'Survive']
export const PLACES = ['the street door', 'the foyer', 'the dance floor', 'the second wave', 'the house guard', 'the Maître']
export const WAVES = ['', 'They’re coming', 'More of them', 'House guard']
export const MODES = [
  { id: 'story', mode: 0, name: 'The Contract', note: 'Street door to dance floor to the host himself. Fall, and you get up at the last checkpoint.' },
  { id: 'endless', mode: 4, name: 'Endless', note: 'The doors keep opening. Every wave is larger than the last.' },
  { id: 'daily', mode: 5, name: 'Daily Contract', note: 'Six waves, the same six for everyone today. New ones at midnight UTC.' },
  { id: 'onetake', mode: 1, name: 'One Take', note: 'The whole contract with no checkpoints. Fall once and it’s over.' },
  { id: 'glass', mode: 2, name: 'Glass', note: 'Any hit ends you.' },
  { id: 'improviser', mode: 3, name: 'Improviser', note: 'You arrive with empty hands. Everything else is in the room.' },
  { id: 'sandbox', mode: 6, name: 'Sandbox', note: 'No damage, bottomless focus, a steady supply of volunteers. The place to practise.' },
]
export const LEVELS = [{ name: 'Matinee', note: 'Hits hurt about half as much, and you get longer warnings.' }, { name: 'Evening', note: 'As intended.' }, { name: 'After hours', note: 'Hits hurt half as much again, and more of them attack at once.' }]
export const PROMPTS = { 2: ['strike', 'Finish'], 3: ['strike', 'Counter'], 4: ['fire', 'Cut the chain'], 5: ['use', 'Kill the lights'], 6: ['grab', 'Disarm'], 7: ['grab', 'Throw'] }
export const DEATHS = ['You were warned.', 'They did mention it.', 'Not on the list.', 'Mind the floor.', 'Last orders.']
// By who landed the last hit. Index is the enemy kind.
export const LESSONS = [
  'Weapons flash before they move. Strike on the flash to counter, or dodge through it.',
  'Enforcers stand still to aim. When the laser finds you, move sideways, or close the gap and take the gun.',
  'Runners fire while moving. Sweep them, or make them come round a column.',
  'Duelists parry gunfire. Counter the lunge and the guard drops with it.',
  'Wardens only have a front. Slide past the shield, or break it with something heavy.',
  'The Maître breaks when his amber bar fills. Counter his swings, then finish.',
]
export const ACTS = [['up', 'Move up'], ['left', 'Move left'], ['down', 'Move down'], ['right', 'Move right'], ['fire', 'Fire'], ['strike', 'Strike, counter, finish'], ['dodge', 'Dodge'], ['slide', 'Slide'], ['grab', 'Disarm or throw'], ['use', 'Pick up, use'], ['focus', 'Focus'], ['reload', 'Reload']]
// How to play: heading, sentence, and a line of moves with what each pays from Cold.
export const FLOW = [
  ['Change it up', 'The same move again pays less than half. A different one pays full price.', [['fire', 'Shot', 30], ['fire', 'Again', 13], ['fire', 'Again', 8], ['strike', 'Kick', 60]]],
  ['Don’t stop to think', 'Everything cancels into everything. Fire during a slide, sweep out of it, take their gun.', [['slide', 'Slide', 0], ['fire', 'Slide shot', 90], ['strike', 'Sweep', 100], ['grab', 'Disarm', 120]]],
  ['Answer the flash', 'A weapon flashes before it swings. Strike to counter it. Dodge late and time slows.', [['strike', 'Counter', 140], ['strike', 'Finisher', 180]]],
  ['Throw the empty one', 'Out of rounds, fire throws the gun. There is always another on the floor.', [['fire', 'Throw', 130], ['use', 'Pickup', 40]]],
]
// First-run coaching. Each goes away for good once you have done it.
export const TIPS = {
  move: [['up', 'left', 'down', 'right'], 'to move'], fire: [['fire'], 'to fire'], slide: [['slide', 'fire'], 'to shoot out of a slide'], counter: [['strike'], 'when a weapon flashes'],
  vary: [[], 'Repeats pay less. Try something else.'], grab: [['grab'], 'up close to take their gun'], throw: [['fire'], 'to throw the empty gun'], focus: [['focus'], 'to slow the room down'],
}
const pct = v => Math.round(v * 100) + '%'
// Settings. Each explains itself; `fmt` turns the number into words.
export const OPTIONS = [
  ['Picture', [
    { k: 'quality', name: 'Quality', pick: { auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' }, note: 'Shadow, haze and reflection detail.' },
    { k: 'scale', name: 'Resolution', min: 0.5, max: 1, fmt: pct, note: 'The first thing to lower on a slow machine.' },
    { k: 'adaptive', name: 'Hold the frame rate', note: 'Drops resolution for a moment when frames arrive late.' },
    { k: 'brightness', name: 'Brightness', min: 0.6, max: 1.6, fmt: pct, note: 'Raise it until you can see into the corners.' },
    { k: 'fog', name: 'Haze', note: 'Smoke in the air, and the beams of light it catches.' },
    { k: 'shadows', name: 'Shadows', note: 'From the moonlight and the four nearest spotlights.' },
    { k: 'reflections', name: 'Floor reflections', note: 'The room again, upside down, in polish and puddles.' },
  ]],
  ['Film', [
    { k: 'grain', name: 'Film grain', min: 0, max: 1.5, fmt: pct, note: 'Zero is a clean picture.' },
    { k: 'aberration', name: 'Lens fringing', min: 0, max: 1.5, fmt: pct, note: 'Colour split towards the edges of the frame.' },
    { k: 'shake', name: 'Camera shake', min: 0, max: 1.5, fmt: pct, note: 'Zero holds the camera still.' },
    { k: 'cinema', name: 'Slow motion', note: 'The held breath on a heavy hit, and the close-up on the last one standing. A change applies from your next run.' },
    { k: 'flashes', name: 'Impact flashes', min: 0, max: 1, fmt: pct, note: 'The red edge when you are hit, and the lens jolt on a new rank.' },
    { k: 'gore', name: 'Blood', min: 0, max: 1, fmt: v => v ? pct(v) : 'None', note: 'Zero removes it.' },
    { k: 'calm', name: 'Still interface', note: 'Menus and score fade instead of moving. Follows your system until you set it.' },
  ]],
  ['Sound', [
    { k: 'master', name: 'Overall', min: 0, max: 1, fmt: pct, note: 'Everything together.' },
    { k: 'music', name: 'Music', min: 0, max: 1, fmt: pct, note: 'The score follows the fight.' },
    { k: 'sfx', name: 'Effects', min: 0, max: 1, fmt: pct, note: 'Guns, glass, footsteps, and the click before an attack.' },
    { k: 'subtitles', name: 'Subtitles', note: 'Lines are written, not spoken. Turn this off for a wordless fight.' },
  ]],
  ['Interface', [
    { k: 'hudScale', name: 'Size in play', min: 0.8, max: 1.6, fmt: pct, note: 'Health, ammunition, score and subtitles.' },
    { k: 'textScale', name: 'Size in menus', min: 1, max: 1.4, fmt: pct, note: 'This text.' },
    { k: 'tells', name: 'Warning shapes', note: 'Draws a shape over anyone about to attack, so you need not rely on colour. Triangle: gun. Circle: quick swing. Square: heavy.' },
    { k: 'threats', name: 'Off-screen arrows', note: 'Points at people you can’t see. The arrow fills when they are about to attack.' },
    { k: 'ticker', name: 'Move names', note: 'Names each move and what it paid.' },
    { k: 'sight', name: 'Reticle size', min: 0.8, max: 2, fmt: pct, note: 'The outer arc is the rounds you have left.' },
    { k: 'hints', name: 'Coaching', note: 'One-line reminders until you have done each move once.' },
  ]],
  ['Controls', [
    { k: 'lock', name: 'Hold the pointer', note: 'Keeps the pointer inside the game. Useful with a second screen.' },
    { k: 'sens', name: 'Pointer speed', min: 0.4, max: 2.5, fmt: pct, note: 'Applies while the pointer is held.' },
    { k: 'dead', name: 'Stick dead zone', min: 0.05, max: 0.4, fmt: pct, note: 'Raise it if Vale drifts with your hands off the controller.' },
    { k: 'rumble', name: 'Controller rumble', note: 'On hits given and taken.' },
  ]],
]
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const num = n => Math.round(n).toLocaleString('en')
