// MKYŌ: Rival Grounds — all tunable data lives here.
// Every number is a first-pass balancing value, meant to be changed after playtests.

export const COLORS = {
  indigo: '#242342', lavender: '#A99BFF', cyan: '#76E4F7', ember: '#F06A2B', vermilion: '#E8232A',
  ochre: '#EBAE4C', moss: '#668B69', paper: '#FBF6EA', ink: '#3B2A20', soft: '#F1E8D6', bg: '#EFE6D2', sakura: '#F18AA8',
};

export const TILES = {
  storm: { name: 'Lightning', color: '#E3B341' },
  ember: { name: 'Ember', color: '#E2674A' },
  water: { name: 'Moonwater', color: '#6E9BD6' },
  leaf: { name: 'Moss Stone', color: '#86AD4E' },
  crystal: { name: 'Crystal Jar', color: '#9A6FB8' },
  seed: { name: 'Spirit Radish', color: '#E58BB0' },
};
export const TILE_ORDER = ['storm', 'ember', 'water', 'leaf', 'crystal', 'seed'];
// Boards use five kinds, never six: measured at about twice the tiles and chain reactions per move. The kinds a level asks for always stay in.
export const fiveKinds = (...need) => { const out = [...TILE_ORDER]; for (let i = out.length - 1; i >= 0 && out.length > 5; i--) if (!need.includes(out[i])) out.splice(i, 1); return out; };

export const CHARACTERS = {
  panther: {
    name: 'Pan Pan', accent: '#5B57C9', element: 'storm', elementName: 'Lightning', rival: 'oni', img: 'assets/panther.webp',
    blurb: 'Fast, precise, far too pleased with himself. Builds long chains.',
    abilities: [
      { id: 'flash', name: 'Flash Step', cost: 35, target: true, hint: 'Tap a tile. Its whole row is struck.' },
      { id: 'chain', name: 'Chain Shock', cost: 55, target: false, hint: 'Every Storm Crystal on the board goes off.' },
    ],
    ultimate: { id: 'thunderclaw', name: 'Thunderclaw', hint: 'Three lightning strikes rake the board.' },
  },
  oni: {
    name: 'Oni', accent: '#D9553A', element: 'ember', elementName: 'Fire', rival: 'panther', img: 'assets/oni.webp',
    blurb: 'Loud, impulsive, surprisingly resourceful. Blows things up.',
    abilities: [
      { id: 'fireball', name: 'Fireball', cost: 35, target: true, hint: 'Tap a tile. Everything around it burns.' },
      { id: 'wildfire', name: 'Wildfire', cost: 55, target: true, hint: 'Tap a tile. Fire spreads through its whole patch.' },
    ],
    ultimate: { id: 'inferno', name: 'Inferno', hint: 'A controlled eruption in the middle of the board.' },
  },
};

export const ENERGY = { perOwnTile: 7, perOtherTile: 1, perCombo: 4, max: 100, ultPerTile: 1.6, ultPerCombo: 5, ultMax: 100 };

// r = row from the top, c = column from the left
const ring = [[2, 2], [2, 3], [2, 4], [2, 5], [3, 2], [3, 5], [4, 2], [4, 5], [5, 2], [5, 3], [5, 4], [5, 5]];
const block = (r0, c0, r1, c1) => { const o = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) o.push([r, c]); return o; };
const corners = [[0, 0], [0, 7], [7, 0], [7, 7]];

export const LEVELS = [
  { id: 1, name: 'First Sprout', place: 'Home Island', moves: 16, types: ['storm', 'ember', 'water', 'leaf', 'seed'], seed: 11,
    goals: [{ kind: 'collect', type: 'seed', n: 28 }], note: 'The broken tree threw seeds everywhere. Gather some.', reward: { coins: 40, essence: 5 }, tutorial: true },
  { id: 2, name: 'Charged Air', place: 'Stormwood', moves: 18, types: ['storm', 'ember', 'water', 'leaf', 'seed'], seed: 22,
    goals: [{ kind: 'collect', type: 'storm', n: 40 }, { kind: 'collect', type: 'water', n: 30 }], note: 'Match lightning and water in one move to set off a Conductive Chain.', reward: { coins: 50, essence: 6 } },
  { id: 3, name: 'Sour Ground', place: 'Stormwood', moves: 20, types: ['storm', 'ember', 'water', 'leaf', 'seed'], seed: 33, corrupt: block(3, 2, 4, 5),
    goals: [{ kind: 'cleanse' }], note: 'The collision soured this soil. Match on top of it to heal it.', reward: { coins: 60, essence: 8 }, unlock: 'mochi' },
  { id: 4, name: 'Kitchen Fire', place: 'Emberlands', moves: 20, types: fiveKinds('ember', 'crystal', 'leaf'), seed: 44,
    goals: [{ kind: 'collect', type: 'ember', n: 42 }, { kind: 'collect', type: 'crystal', n: 28 }], note: 'Fire and leaf in one move starts a Wildfire.', reward: { coins: 70, essence: 8 } },
  { id: 5, name: 'Bad Blood', place: 'The Crossroads', moves: 24, types: fiveKinds(), seed: 55,
    goals: [{ kind: 'rival', hp: 360, hit: 14, every: 3 }], note: 'Your rival wants the golden fruit back. Settle it.', reward: { coins: 120, essence: 15 } },
  { id: 6, name: 'Hollow Ring', place: 'Hollow Grove', moves: 22, types: fiveKinds('leaf'), seed: 66, holes: corners, corrupt: ring,
    goals: [{ kind: 'cleanse' }, { kind: 'collect', type: 'leaf', n: 30 }], note: 'A ring of sour ground around a sleeping shrine.', reward: { coins: 90, essence: 10 }, unlock: 'pip' },
  { id: 7, name: 'Upward River', place: 'Moonwater', moves: 20, types: fiveKinds('water', 'seed', 'leaf'), seed: 77,
    goals: [{ kind: 'collect', type: 'water', n: 48 }, { kind: 'collect', type: 'seed', n: 36 }], note: 'Leaf and water together make the vines gather every seed.', reward: { coins: 100, essence: 10 } },
  { id: 8, name: 'Molten Honey', place: 'Emberlands', moves: 22, types: fiveKinds('ember'), seed: 88, holes: [[3, 3], [3, 4], [4, 3], [4, 4]], corrupt: [...block(0, 0, 1, 7)],
    goals: [{ kind: 'cleanse' }, { kind: 'collect', type: 'ember', n: 40 }], note: 'A vent in the middle. The sour ground is up top.', reward: { coins: 110, essence: 12 } },
  { id: 9, name: 'Storm Garden', place: 'Stormwood', moves: 22, types: fiveKinds('storm', 'crystal', 'leaf'), seed: 99,
    goals: [{ kind: 'collect', type: 'storm', n: 44 }, { kind: 'collect', type: 'crystal', n: 34 }, { kind: 'collect', type: 'leaf', n: 34 }], note: 'Three harvests, not many moves. Use your abilities.', reward: { coins: 120, essence: 14 } },
  { id: 10, name: 'The Sleeping Eye', place: 'The Crossroads', moves: 28, types: fiveKinds(), seed: 110,
    goals: [{ kind: 'rival', hp: 540, hit: 18, every: 3 }], note: 'The big spirit is waking up. Your rival blames you. Naturally.', reward: { coins: 200, essence: 25 } },
];

export const DUEL = { baseHp: 390, hpPerWin: 50, baseHit: 14, hitPerWin: 2, every: 3, moves: 26, playerHp: 100, ownDmg: 4, otherDmg: 1, comboDmg: 3, heal: 1, shield: 1, reward: { coins: 80, essence: 10 } };

// The crop registry. Every system (planting, growth, harvest, inventory, cooking) looks a crop up here by its id.
// Art: one row of assets/crops.webp per crop, 176px cells: 0 seed, 1-5 the five growth stages, 6 being pulled, 7 the harvested item.
export const CROP_CELL = 176;
export const CROPS = {
  cloud: { name: 'Cloud Wheat', seconds: 20, seeds: 1, after: 1, makes: 'bun', yield: 2, sell: 6, color: '#DDE9F2', row: 0, seedCell: 0, stages: [1, 2, 3, 4, 5], pullCell: 6, itemCell: 7, pull: 'pluck' },
  thunder: { name: 'Stormberry', seconds: 60, seeds: 1, after: 4, makes: 'jam', yield: 2, sell: 16, color: '#A99BFF', row: 1, seedCell: 0, stages: [1, 2, 3, 4, 5], pullCell: 6, itemCell: 7, pull: 'lift' },
  pepper: { name: 'Fire Pepper', seconds: 90, seeds: 1, after: 5, makes: 'skewer', yield: 2, sell: 30, color: '#F06A2B', row: 2, seedCell: 0, stages: [1, 2, 3, 4, 5], pullCell: 6, itemCell: 7, pull: 'pluck' },
};
const warned = {};
export function cropDef(id) { const d = CROPS[id]; if (!d || d.row == null) { if (!warned[id]) { warned[id] = 1; console.warn('[crops] no artwork registered for crop "' + id + '"'); } return null; } return d; }

export const BUILDINGS = {
  house: { name: 'Spirit House', max: 3, start: 1, what: ['', '3 garden plots', '4 garden plots', '6 garden plots'], cost: [null, null, { coins: 120, crystal: 10 }, { coins: 320, crystal: 25 }] },
  kitchen: { name: 'Kitchen', max: 1, start: 0, what: ['Not built yet', 'Cook meals that help in puzzles'], cost: [null, { coins: 90, crystal: 8 }] },
  shrine: { name: 'Elemental Shrine', max: 3, start: 0, what: ['Not built yet', 'Abilities charge 15% faster', 'Abilities charge 30% faster', 'Abilities charge 45% faster'], cost: [null, { coins: 150, crystal: 12, essence: 10 }, { coins: 300, crystal: 24, essence: 25 }, { coins: 520, crystal: 40, essence: 45 }] },
};
export const PLOTS_BY_HOUSE = [0, 3, 4, 6];

export const RECIPES = {
  bun: { name: 'Cloud Bun', needs: { cloud: 2 }, effect: 'Blocks one hit next race', race: true, after: 3 },
  jam: { name: 'Storm Jam', needs: { thunder: 2 }, effect: 'Start next race with 33% Spirit', race: true, after: 4 },
  skewer: { name: 'Pepper Skewer', needs: { pepper: 2 }, effect: 'Your first Dash lasts 1s longer', race: true, after: 5 },
};

export const DECOR = { // ids stay as they were so nobody loses a purchase; each one is now a painted piece from the garden kit
  lantern: { name: 'Garden Lantern', cost: 60, cell: 9, what: 'Glows beside the Spirit Tree' },
  arch: { name: 'Golden Torii', cost: 140, cell: -1, what: 'A shining gate by your plots' },
  pond: { name: 'Sacred Rock', cost: 110, cell: 6, what: 'A mossy stone tied with rope' },
  guardian: { name: 'Stone Guardian', cost: 90, cell: 3, what: 'A carved stone that watches the garden' },
  banner: { name: 'Picnic Basket', cost: 70, cell: 8, what: 'Snacks for the spirits' },
};

export const COMPANIONS = {
  mochi: { name: 'Mochi', what: 'A sleepy mochi spirit. Crops grow 25% faster.', from: 'Clear level 3' },
  pip: { name: 'Pip', what: 'A tiny mushroom with big feet. 2 extra seeds after every win.', from: 'Clear level 6' },
};

export const REGIONS = [
  { id: 'stormwood', name: 'Stormwood', element: 'Lightning' },
  { id: 'emberlands', name: 'Emberlands', element: 'Fire' },
  { id: 'moonwater', name: 'Moonwater', element: 'Water' },
  { id: 'hollow', name: 'Hollow Grove', element: 'Nature' },
  { id: 'market', name: 'The Market', element: 'Neutral' },
  { id: 'crossroads', name: 'The Crossroads', element: 'All' },
];

// ---- daily loop: reasons to come back, never a penalty for missing a day ----
export const QUESTS = [
  { id: 'races', label: 'Finish 2 races', need: 2, reward: { coins: 40 } },
  { id: 'harvests', label: 'Harvest 3 crops', need: 3, reward: { seed: 6 } },
  { id: 'stars', label: 'Collect 150 Spirit Stars', need: 150, reward: { essence: 6 } },
];
export const STREAK = { base: 30, perDay: 20, cap: 7 };
export const DAILY = { moves: 20, each: 38, reward: { coins: 100, essence: 10 } };
// false puts Word Garden in the Duel button's place instead.
export const DUEL_ENABLED = true;
// Spirit Rush (Dec 28): the Duel button now starts a race. The turn-based duel, its paintings and clips are kept in the project but nothing opens them. Every number is a starting value for playtesting.
const RH = 62; // H: a racer's standing collider height in world units. Every race number below is written in H and seconds, from the Spirit Rush brief and its movement reference.
export const RUSH = {
  // camera: player a quarter of the way in, feet at 74% of the height, a racer 12% of the screen
  viewH: Math.round(RH / 0.215), minViewW: 380, camX: 0.29, groundAt: 0.66, groundAtTall: 0.58, viewL: 844 * RH / 70, wideCap: 2.3, // brief: one fixed course width L on screen (a 70 px racer on an 844 px wide phone), your racer 29% across, the ground 66% down (58% upright)
  bodyH: RH, bodyHalf: 13, slideH: 0.42,
  // movement (movement.mjs): 6.4 H/s, gravity 28 H/s², launch 10.5 H/s  ->  1.93H high, 4.8H long, 0.75 s
  speed: 6.9 * RH, // 8% quicker than build 0.39: reviews of the genre punish a sequel that feels slower
  accelSecs: 0.65, gravity: 28 * RH, jump: 10.5 * RH, hopCap: 5.8 * RH, maxFall: 16 * RH, springJump: 12.5 * RH, jump2: 8.6 * RH, slideSecs: 0.5, coyote: 0.1, buffer: 0.12,
  // dive: straight down and forward, then a short skid that keeps the speed
  diveDown: 8 * RH, diveBy: 1.32, diveSkid: 0.22, carryBy: 1.16, carrySecs: 0.32, diveMinH: 0.45 * RH,
  // course pieces
  lenH: 480, teachLenH: 122, stairY: 1.0 * RH, gateGap: 0.62 * RH, gateTop: 3.6 * RH, platY: 1.7 * RH, boxY: 1.85 * RH, boxLowY: 0.55 * RH, upperBy: 1.08, wetBy: 0.85, wetSecs: 0.45,
  // items and knocks: hits cost 0.35–0.55 s and keep 60% of your speed; nothing stacks past 1.5x
  dashBy: 1.3, dashSecs: 1.8, ultBy: 1.45, ultSecs: 2.2, ultMax: 1, ultNearH: 2.6, gustSecs: 0.9, fireChase: 1.3, speedCap: 1.5, slowBy: 0.75, mochiSecs: 0.65, bellSecs: 5, fireSpeed: 4.2 * RH, warnSecs: 0.75, rollSecs: 0, safeSecs: 1.5, graceSecs: 12,
  noAttackSecs: 8, quietEndH: 24, skipWindow: 0.25, skipJump: 5.5 * RH, skipCarry: 1.1, floatSecs: 3, lookH: 6.9, attackGuard: 2.5, hitKeeps: 0.22, hillBy: 2.3, airBy: 0.95,
  stun: { trip: 0.4, zap: 0.45, burn: 0.45, boom: 0.45 }, meter: { clear: 5, box: 8, hit: 10, pass: 5, land: 5, star: 1, starGold: 3 },
  // computer racers: see js/racers.js (personalities and the three difficulties)
  rewards: [30, 24, 20, 16], crystalBonusMax: 10, fullBoxPay: 2, zapSlow: 0.8 };
export const FLOW = { bonusMoveAtCombo: 3, finishBlasts: 2, pointsPerTile: 10, pointsPerSpareMove: 150, coinsPerSpareMove: 5 };

// ---------- The Rivalry Duel (turn-based). Every number here is a starting value for playtesting. ----------
export const RIVALRY = {
  unlock: 100, hp: 300, hpPerWin: 30, dmgPerWin: 0.08, maxTier: 5, ultDamage: 120, guardCooldown: 2,
  streakBonus: 5, streakCap: 3, temper: 0.25, reward: { coins: 120, crystal: 15, seed: 6 },
  status: { static: { chance: 0.5, cut: 0.4 }, burn: { chance: 0.6, dmg: 8, turns: 2 } },
  clash: { perfect: 150, good: 120, neutral: 60, miss: 120, seconds: 2.4, bands: [0.07, 0.17, 0.32] },
  // hit stop (ms) and camera displacement (px at a 390-wide battlefield) by strength
  feel: { light: [35, 3], medium: [60, 5], heavy: [90, 8], ultimate: [140, 13] },
};
// id = the choreography in js/attacks.js. physical = makes contact (Flame Wall burns those).
export const KITS = {
  panther: {
    moves: [
      { id: 'static_slap', name: 'Static Slap', dmg: 25, gain: 15, physical: true, line: 'A dismissive backhand.' },
      { id: 'flash_step', name: 'Flash Step', dmg: 35, gain: 20, physical: true, line: 'Three strikes from three sides.' },
      { id: 'thunderclap', name: 'Thunderclap', dmg: 45, gain: 25, status: 'static', line: 'A private thundercloud. May leave Static.' },
    ],
    ult: { name: 'Maelstrom', cine: 'maelstrom' },
    guard: { id: 'afterimage', name: 'Afterimage', kind: 'dodge', cut: 0.8, gain: 10, line: 'A decoy takes 80% of the next hit.' },
    passive: { name: 'Static Build-Up', line: 'Hits in a row charge the ultimate faster.' },
  },
  oni: {
    moves: [
      { id: 'hot_head', name: 'Hot Head', dmg: 25, gain: 15, physical: true, line: 'A flaming headbutt.' },
      { id: 'hell_stomp', name: 'Hell Stomp', dmg: 35, gain: 20, line: 'Three pillars of fire from below.' },
      { id: 'dragons_breath', name: "Dragon's Breath", dmg: 45, gain: 25, status: 'burn', line: 'A long stream of flame. May Burn.' },
    ],
    ult: { name: 'Ultimate Fireball', cine: 'fireball' },
    guard: { id: 'flame_wall', name: 'Flame Wall', kind: 'wall', cut: 0.7, reflect: 6, line: 'Blocks 70% and burns whoever touches it.' },
    passive: { name: 'Short Temper', line: 'Taking damage charges the ultimate.' },
  },
};

// Animated attack clips that exist in assets/ as v_<scene>.mp4. A scene not listed here plays as its painting.
export const DUEL_CLIPS = {
  // Pan Pan's clips open on the moment of contact, so they start where the painting used to cut in.
  b_slap: {}, b_flash: {}, b_thunder: { flashes: true },
  // Oni's clips open on the standoff and show the wind-up, so they play from the start of the turn; `hit` is when the blow lands in the clip (ms).
  b_hothead: { open: true, hit: 2900 }, b_stomp: { open: true, hit: 2300 }, b_breath: { open: true, hit: 1700 },
  b_flamewall: { from: 1.0 }, // joined just before Pan Pan leaps
  b_idle: { idle: true }, // the standoff, behind the action menu
};
