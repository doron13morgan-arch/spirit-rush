// SPIRIT RUSH — who races, how each computer racer decides, how hard they are, and what unlocks whom.
// Everything here is about character. Movement lives in config.js (RUSH) and is the same for every racer.

export const RACER_IDS = ['panther', 'oni', 'saint', 'kuku'];

// Sheets: [sheet, first cell, cell count]. Every sheet is a 4 x 4 grid, feet on the same line, facing right.
const OLD = { run: ['motion', 0, 8], sprint: ['motion', 8, 8], jump: ['act', 0, 4], fall: ['act', 4, 2], land: ['act', 6, 2], slide: ['act', 8, 4], dive: ['act', 12, 4], knock: ['react', 0, 8], stun: ['react', 8, 4], recover: ['react', 12, 4], face: ['motion', 0] };
const NEW = { run: ['run', 0, 8], sprint: ['run', 8, 8], air: ['jump', 0, 16], slide: ['slide', 0, 8], dive: ['slide', 8, 8], hit: ['hit', 0, 16], idle: ['idle', 0, 8], extra: ['idle', 8, 8], win: ['win', 0, 8], lose: ['win', 8, 8], face: ['idle', 0] };

export const RACERS = {
  panther: {
    name: 'Pan Pan', element: 'lightning', elementName: 'Spirit of Lightning', color: '#5B57C9', unlockedByDefault: true, anim: OLD, atlas: 'panther',
    tagline: 'Never wrong. Just ask him.', personality: 'Smug, technical',
    ultimate: { id: 'maelstrom', name: 'Maelstrom', hint: 'A burst of speed inside a lightning storm. Traps cannot touch him, and anyone he passes is zapped.' },
    ai: { aggression: 0.55, awareness: 0.90, power: 0.85, shortcut: 0.65, defensive: 0.60, mischief: 0.60 },
  },
  oni: {
    name: 'Oni', element: 'fire', elementName: 'Spirit of Fire', color: '#D9553A', unlockedByDefault: true, anim: OLD, atlas: 'oni',
    tagline: 'Loud first, sorry later.', personality: 'Competitive, aggressive',
    ultimate: { id: 'ultimateFireball', name: 'Ultimate Fireball', hint: 'A huge fireball rolls down the course. It clears traps and knocks back whoever it reaches. A shield blocks it.' },
    ai: { aggression: 0.90, awareness: 0.75, power: 0.65, shortcut: 0.85, defensive: 0.25, mischief: 0.70 },
  },
  saint: {
    name: 'Saint', element: 'wind', elementName: 'Spirit of Wind', color: '#C8322B', unlockedByDefault: false, anim: NEW,
    title: 'The Little Red Fox', tagline: "An angel when someone's watching.", personality: 'Mischievous, strategic',
    ultimate: { id: 'scarletTempest', name: 'Scarlet Tempest', hint: 'Wind at his back. Incoming shots are turned aside and a gust slows anyone close.' },
    ai: { aggression: 0.70, awareness: 0.88, power: 0.95, shortcut: 0.80, defensive: 0.45, mischief: 1.00 },
    unlock: { races: 5, ahead: 3, boxes: 20 },
  },
  kuku: {
    name: 'Kuku', element: 'water', elementName: 'Spirit of Water & Dreams', color: '#5C7FCB', unlockedByDefault: false, anim: NEW,
    title: 'The Sleepy Little Baku', tagline: "Mentally, he's still in bed.", personality: 'Sleepy, unpredictable',
    ultimate: { id: 'dreamTide', name: 'Dream Tide', hint: 'He falls asleep on a wave and surfs it over anything on the ground, pushing back anyone close.' },
    ai: { aggression: 0.25, awareness: 0.68, power: 0.60, shortcut: 0.30, defensive: 0.90, mischief: 0.35 },
    unlock: { races: 10, ahead: 5, dodges: 25 },
  },
};

// Reaction time and how often an obstacle is cleared. A racer's own awareness places it inside the band.
export const DIFFICULTY = {
  casual: { name: 'Casual', react: [0.35, 0.5], success: [0.72, 0.82], jitter: 0.1, mult: 1, calm: 0.45 },
  competitive: { name: 'Competitive', react: [0.22, 0.35], success: [0.85, 0.93], jitter: 0.075, mult: 1.5 },
  expert: { name: 'Expert', react: [0.13, 0.25], success: [0.93, 0.98], jitter: 0.05, mult: 2 },
};
export function skill(id, diff) {
  const d = DIFFICULTY[diff] || DIFFICULTY.casual, a = RACERS[id].ai, q = Math.max(0, Math.min(1, (a.awareness - 0.68) / 0.22));
  return { react: d.react, miss: 1 - (d.success[0] + (d.success[1] - d.success[0]) * q), jitter: d.jitter, late: id === 'kuku' ? 0.06 : 0 };
}

export const COURSES = [ // four courses, all painted from scenery already in the game
  { id: 'petal', hd: 'petal', lip: 58, soil: '#BC9574', name: 'Petal Path', theme: 'Cherry blossoms and shrine gardens', layers: ['farm1', 'farm2', 'farm3'], sky: ['#DCE9E4', '#F6EFD9'], wash: 'rgba(240,236,220,.42)', level: 1 },
  { id: 'bamboo', hd: 'bamboo', lip: 50, soil: '#353A3C', name: 'Bamboo Bend', theme: 'Moonlit bamboo and low branches', layers: ['grove1', 'grove2', 'grove3'], sky: ['#B9C7DE', '#E6EBDD'], wash: 'rgba(226,232,226,.34)', level: 4 },
  { id: 'lantern', hd: 'lantern', lip: 53, soil: '#634040', name: 'Lantern Lane', theme: 'Night market rooftops', layers: ['market1', 'market2', 'market3'], sky: ['#C9B6D6', '#F4DFC4'], wash: 'rgba(244,232,214,.34)', level: 5 },
  { id: 'ember', hd: 'ember', lip: 43, soil: '#B16A4F', name: 'Ember Ridge', theme: 'Hot springs under the volcano', layers: ['ember1', 'ember2', 'ember3'], sky: ['#E9C9B4', '#F6E6CC'], wash: 'rgba(246,232,214,.36)', level: 6 },
  { id: 'arena', hd: 'arena', lip: 33, soil: '#745143', name: 'Spirit Arena', theme: 'The stadium in the storm clouds', layers: ['arena1', 'arena2', 'arena4'], sky: ['#BFC6E4', '#EFE3D6'], wash: 'rgba(236,230,232,.34)', level: 7 },
];
export const courseOf = id => COURSES.find(c => c.id === id) || COURSES[0];
export const courseOpen = (R, id) => { const c = courseOf(id); return c.stars ? totalStars(R) >= c.stars : (R.level || 0) >= c.level - 1; };
export const courseNeed = c => (c.stars ? `Earn ${c.stars} stars on the road` : `Reach Level ${c.level}`); // a course opens when its level is the next one to run
// Trails are the first looks: drawn behind your racer, never a stat. Clothing skins wait for painted art.
export const TRAILS = [
  { id: 'none', name: 'No trail' },
  { id: 'spark', name: 'Spark trail', sheet: 'speed', cost: 60 },
  { id: 'cloud', name: 'Cloud trail', sheet: 'cloud', cost: 120 },
  { id: 'storm', name: 'Storm trail', sheet: 'lightning', cost: 200 },
  { id: 'ember', name: 'Ember trail', sheet: 'fireball', level: 6 },
];


// ---------- progress kept in the save ----------
export const freshRace = () => ({ racer: null, difficulty: 'casual', races: 0, wins: 0, boxes: 0, dodges: 0, hits: 0, ahead: { saint: 0, kuku: 0 }, unlocked: {}, best: {}, lastPaid: 0, taught: false, memory: {}, level: 0, stars: {}, receipts: [], snack: null, sample: false, course: 'petal', trail: 'none', trails: { none: 1 }, pick: null, skin: {}, skins: {}, winsBy: {}, name: '', friends: [], myCode: '', steps: {}, guideOff: false });
export const isUnlocked = (race, id) => !!RACERS[id].unlockedByDefault || !!race.unlocked[id];
// [label, have, need] for each goal of a locked racer
export function goals(race, id) {
  const u = RACERS[id].unlock, n = RACERS[id].name; if (!u) return [];
  const out = [['races completed', race.races, u.races], [`finishes ahead of ${n}`, race.ahead[id] || 0, u.ahead]];
  if (u.boxes) out.push(['Spirit Boxes collected', race.boxes, u.boxes]);
  if (u.dodges) out.push(['obstacles dodged', race.dodges, u.dodges]);
  return out.map(([label, have, need]) => [label, Math.min(have, need), need]);
}
// Returns the ids that have just become playable (and records them, so each is celebrated once).
export function claimUnlocks(race) {
  const got = [];
  for (const id of RACER_IDS) if (!isUnlocked(race, id) && goals(race, id).every(g => g[1] >= g[2])) { race.unlocked[id] = true; got.push(id); }
  return got;
}
// The player's pick, then the other three. No racer appears twice.
export const lineup = pick => [pick, ...RACER_IDS.filter(id => id !== pick)];

// ---------- drawing a racer cell: used by the race, the lobby and the collection ----------
export const SHEET_CELL = 256, PIVOT = 476 / 512, BODY = 360 / 512;
// ---------- skins: colour looks made from each racer's own painted sheets. Looks only. ----------
export const SKINS = {
  panther: [{ id: 'classic', name: 'Classic', dot: '#6B4A7E' }, { id: 'midnight', name: 'Midnight', dot: '#3C3F6B', cost: 150 }, { id: 'forest', name: 'Forest', dot: '#5B6238', wins: 3 }],
  oni: [{ id: 'classic', name: 'Classic', dot: '#F2A93B' }, { id: 'frost', name: 'Frost', dot: '#58A8E8', cost: 150 }, { id: 'jade', name: 'Jade', dot: '#4FD98A', wins: 3 }],
  saint: [{ id: 'classic', name: 'Classic', dot: '#D9342B' }, { id: 'dusk', name: 'Dusk', dot: '#6A3FD0', cost: 150 }, { id: 'snow', name: 'Snow', dot: '#F4DADB', wins: 3 }],
  kuku: [{ id: 'classic', name: 'Classic', dot: '#6C9BD8' }, { id: 'blossom', name: 'Blossom', dot: '#C06AA8', cost: 150 }, { id: 'mint', name: 'Mint', dot: '#5FC27A', wins: 3 }],
};
const WORN = {}; // racer id -> skin id being worn
export function wear(R) { for (const id of RACER_IDS) { const s = (R.skin || {})[id]; WORN[id] = s && s !== 'classic' && ((R.skins || {})[id] || {})[s] ? s : null; } }
export const skinOwned = (R, id, skin) => skin === 'classic' || !!(((R.skins || {})[id] || {})[skin]);
// skins earned by winning with that racer are claimed here; returns the names of any new ones
export function claimSkins(R) { const got = []; R.skins = R.skins || {}; for (const id of RACER_IDS) for (const s of SKINS[id]) if (s.wins && ((R.winsBy || {})[id] || 0) >= s.wins && !skinOwned(R, id, s.id)) { (R.skins[id] = R.skins[id] || {})[s.id] = 1; got.push(`${RACERS[id].name} · ${s.name}`); } return got; }
export const totalStars = R => Object.values(R.stars || {}).reduce((n, s) => n + (s.f ? 1 : 0) + (s.g ? 1 : 0) + (s.w ? 1 : 0), 0);
export const sheetName = (id, key) => 'r_' + id + '_' + RACERS[id].anim[key][0];
export function drawRacerCell(ctx, art, ready, id, key, frame, x, footY, bodyPx, alpha = 1, skin) {
  const a = RACERS[id].anim[key]; if (!a) return false; const w = skin === undefined ? WORN[id] : skin === 'classic' ? null : skin; let im = w ? art('r_' + id + '_' + a[0] + '__' + w) : null; if (!im || !ready(im)) im = art('r_' + id + '_' + a[0]); if (!ready(im)) return false; // the classic sheet stands in while a skin is still loading
  const cell = a[1] + Math.max(0, Math.min((a[2] || 1) - 1, frame)), D = bodyPx / BODY;
  ctx.globalAlpha = alpha; ctx.drawImage(im, (cell % 4) * SHEET_CELL, Math.floor(cell / 4) * SHEET_CELL, SHEET_CELL, SHEET_CELL, x - D / 2, footY - D * PIVOT, D, D); ctx.globalAlpha = 1; return true;
}

// ---------- the road: one progress measure, the first finish of each numbered level ----------
// Levels 1-3 are built. 4-6 are named so the player can see what is next; they open in the next build.
export const ROAD = [
  { n: 1, course: 'petal', reward: 'Cloud Wheat seed', opens: 'Your garden plots', goal: 'Use Dash', did: 'Used Dash', win: 'Beat Saint' },
  { n: 2, course: 'petal', reward: 'Bubble Shield', opens: 'Shields join the boxes', goal: 'Block a hit' },
  { n: 3, course: 'petal', reward: 'Kitchen', opens: 'Bake a Cloud Bun: it blocks one hit', goal: 'Pass a rival' },
  { n: 4, course: 'bamboo', reward: 'Stormberry', opens: 'Storm Jam: start a race with 33% Spirit. Fireball joins the boxes', goal: 'Run the high trail' },
  { n: 5, course: 'lantern', reward: 'Fire Pepper', opens: 'Pepper Skewer: a longer first Dash. Banana joins the boxes', goal: 'Pop 4 boxes' },
  { n: 6, course: 'ember', reward: 'Ember trail', opens: 'A look for your racer. Cloud joins the boxes', goal: 'Land a Cloud Skip' },
  { n: 7, course: 'arena', reward: 'Sticky Mochi', opens: 'Spirit Arena. Rivals race harder and boxes come in pairs', goal: 'Hit 2 rivals', diff: 'competitive', hard: true },
  { n: 8, course: 'bamboo', reward: 'Radish Bomb', opens: 'Bamboo Bend at night pace', goal: 'Block 2 hits', diff: 'competitive', hard: true },
  { n: 9, course: 'lantern', reward: 'Golden Fruit', opens: 'The comeback item: last place only', goal: 'Finish in the top 2', diff: 'expert', hard: true },
  { n: 10, course: 'ember', reward: 'Champion skin colours', opens: 'Every racer gets their win-skin', goal: 'Finish without being hit', diff: 'expert', hard: true },
];
export const BUILT_LEVELS = 10;
export const roadAt = n => ROAD.find(l => l.n === n);
// the level a race will be: the next unfinished built level, or 0 for an open race once all built levels are done
export const playLevel = R => ((R.level || 0) < BUILT_LEVELS ? (R.level || 0) + 1 : 0);
export const starsOf = (R, n) => { const s = (R.stars || {})[n] || {}; return (s.f ? 1 : 0) + (s.g ? 1 : 0) + (s.w ? 1 : 0); };
export const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n);

// ---------- stars are never spent: at each total they hand over a cosmetic the game already has ----------
export const STAR_REWARDS = [{ at: 5, trail: 'spark', name: 'Spark trail' }, { at: 10, crystals: 80, name: '80 crystals' }, { at: 15, trail: 'cloud', name: 'Cloud trail' }, { at: 20, skins: true, name: 'a new look for every racer' }, { at: 25, trail: 'storm', name: 'Storm trail' }, { at: 30, crystals: 250, name: '250 crystals' }];
export const nextStarReward = R => { const n = totalStars(R), r = STAR_REWARDS.find(x => x.at > Math.max(n, R.starPaid || 0)) || null; return r ? { ...r, need: r.at - n } : null; };
// Pays every milestone reached and not yet paid, once. A trail already bought turns into its price in crystals.
export function claimStarRewards(R, inv) {
  const n = totalStars(R), got = [];
  for (const r of STAR_REWARDS) { if (r.at > n || r.at <= (R.starPaid || 0)) continue; R.starPaid = r.at;
    if (r.crystals) inv.crystal += r.crystals;
    if (r.trail) { R.trails = R.trails || { none: 1 }; if (R.trails[r.trail]) inv.crystal += (TRAILS.find(t => t.id === r.trail) || {}).cost || 0; else R.trails[r.trail] = 1; }
    if (r.skins) { R.skins = R.skins || {}; for (const id of RACER_IDS) { const sk = SKINS[id].find(x => x.cost); if (sk) (R.skins[id] = R.skins[id] || {})[sk.id] = 1; } }
    got.push(r.name); }
  return got;
}

// ---------- the leaderboard. Everything on it is a real finished run: yours, or a friend's from the race code they sent. ----------
const WEEK = 7 * 864e5;
export const weekKey = (d = new Date()) => { const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), day = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - day * 864e5).toISOString().slice(0, 10); }; // weeks turn over on Monday 00:00 UTC
export const weekEnds = (d = new Date()) => new Date(Date.parse(weekKey(d) + 'T00:00:00Z') + WEEK);
export const weeklyCourse = (d = new Date()) => COURSES[Math.floor(Date.parse(weekKey(d) + 'T00:00:00Z') / WEEK) % COURSES.length].id;
export const clock = t => { const h = Math.round(t * 100), m = Math.floor(h / 6000), s = Math.floor(h % 6000 / 100); return `${m}:${String(s).padStart(2, '0')}.${String(h % 100).padStart(2, '0')}`; };
// Called once per finished full race. Keeps the five best runs on each course and this week's best on the weekly course.
export function recordRun(R, course, secs, racer, now = new Date()) {
  const t = +secs.toFixed(2); (R.seen = R.seen || {})[course] = now.getTime(); R.log = R.log || {}; R.log[course] = [...(R.log[course] || []), { t, r: racer, d: now.getTime() }].sort((a, b) => a.t - b.t).slice(0, 5);
  const wk = weekKey(now); if (!R.weekly || R.weekly.week !== wk) R.weekly = { week: wk, course: weeklyCourse(now), best: 0, racer: null, last: R.weekly && R.weekly.best ? { week: R.weekly.week, course: R.weekly.course, best: R.weekly.best } : (R.weekly && R.weekly.last) || null };
  if (course === R.weekly.course && (!R.weekly.best || t < R.weekly.best)) { R.weekly.best = t; R.weekly.racer = racer; }
}
// rows for one course: you and each friend's best recorded run, fastest first. Equal times (to the hundredth) share a rank: 1, 2, 2, 4.
export function boardRows(R, course, weekOnly, now = new Date()) {
  const wk = weekKey(now), rows = [], mine = weekOnly ? (R.weekly && R.weekly.week === wk && R.weekly.course === course ? R.weekly.best : 0) : ((R.log || {})[course] || [])[0] ? R.log[course][0].t : (R.best || {})[course] || 0;
  if (mine) rows.push({ me: true, name: R.name || 'You', racer: weekOnly ? R.weekly.racer : ((R.log || {})[course] || [{}])[0].r || R.racer, time: mine });
  const best = {}; for (const [i, f] of (R.friends || []).entries()) { if (f.course !== course || (weekOnly && !(f.at && weekKey(new Date(f.at)) === wk))) continue; const k = f.name.toLowerCase(); if (!best[k] || f.time < best[k].time) best[k] = { name: f.name, racer: f.racer, time: f.time, idx: i }; }
  rows.push(...Object.values(best)); rows.sort((a, b) => Math.round(a.time * 100) - Math.round(b.time * 100) || (a.me ? -1 : 1));
  rows.forEach((r, i) => { r.rank = i && Math.round(rows[i - 1].time * 100) === Math.round(r.time * 100) ? rows[i - 1].rank : i + 1; }); return rows;
}

// ---------- the Spirit Pass: a free reward track. It never expires and nothing on it can be bought. ----------
export const PASS_STEP = 100;
export const PASS = [{ crystals: 30 }, { seed: 2 }, { title: 'Gate Runner' }, { crystals: 40 }, { snack: 'bun' }, { title: 'Star Catcher' }, { crystals: 60 }, { seed: 3 }, { title: 'Slipstream' }, { crystals: 100, title: 'Peach Thief' },
  { seed: 3 }, { crystals: 70 }, { title: 'Roof Hopper' }, { snack: 'bun' }, { crystals: 120, title: 'Storm Chaser' }, { seed: 4 }, { crystals: 90 }, { title: 'Bird Whisperer' }, { crystals: 150 }, { crystals: 300, title: 'Spirit Legend' }];
export const passName = t => [t.crystals && `${t.crystals} crystals`, t.seed && `${t.seed} seeds`, t.snack && 'a Cloud Bun', t.title && `the title "${t.title}"`].filter(Boolean).join(' and ');
export const passAt = R => { const xp = (R.pass || {}).xp || 0, tier = Math.min(PASS.length, Math.floor(xp / PASS_STEP)); return { xp, tier, into: tier >= PASS.length ? PASS_STEP : xp % PASS_STEP, next: PASS[tier] || null }; };
// Adds XP and hands over every tier reached, once each. Returns the names of what was just earned.
export function addPassXp(S, n) {
  const R = S.race; R.pass = R.pass || { xp: 0, paid: 0 }; R.pass.xp += Math.max(0, Math.round(n)); const got = [];
  while (R.pass.paid < Math.min(PASS.length, Math.floor(R.pass.xp / PASS_STEP))) { const t = PASS[R.pass.paid++];
    if (t.crystals) S.inv.crystal += t.crystals; if (t.seed) S.inv.seed += t.seed; if (t.snack && S.meals) S.meals[t.snack] = (S.meals[t.snack] || 0) + 1;
    if (t.title) { (R.titles = R.titles || {})[t.title] = 1; if (!R.title) R.title = t.title; } got.push(passName(t)); }
  return got;
}
export const raceXp = (place, stars, flow) => 30 + ([30, 20, 10, 0][place] || 0) + Math.min(25, Math.floor((stars || 0) / 4)) + (flow >= 8 ? 10 : 0);

// ---------- after the last level: something new to chase every race ----------
export const bestOn = (R, course) => { const l = (R.log || {})[course]; return l && l.length ? l[0].t : 0; };
// the open course you raced longest ago (never-raced first), so Next Race keeps moving round all five
export const freeCourse = R => { const open = COURSES.filter(c => courseOpen(R, c.id)); if (!open.length) return 'petal'; const seen = R.seen || {}; return open.slice().sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0))[0].id; };
// the first finished level that still has a star to earn
export const starsLeft = R => { for (const l of ROAD) { if (l.soon || l.n > BUILT_LEVELS || (R.level || 0) < l.n) continue; const st = (R.stars || {})[l.n] || {}, miss = [!st.g && l.goal, !st.w && 'Finish first'].filter(Boolean); if (miss.length) return { n: l.n, miss }; } return null; };
