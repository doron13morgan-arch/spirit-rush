// SPIRIT RUSH — a side-on race over one continuous piece of ground.
//
// World: units, x to the right, heights measured up from the ground under each thing. The ground itself is ground(x), one smooth curve;
// the picture of the terrain and every collision read that same function. The camera never turns or zooms in normal play.
// Five kinds of thing, each with one look:  rises from the ground = JUMP · hangs from above down to a gap = SLIDE ·
// flat wooden deck = LAND · floats and bobs = COLLECT · pale and behind = SCENERY.
//
// ART: racers, Spirit Box and power-up icons = the owner's Rush sheets. Hurdles, the hanging log and the mushroom spring = the
// owner's Course pack, placed by measured anchors (raceassets.js). Scenery = the farm strips, washed out so they sit back.
// DRAWN IN CODE (no painted art yet): the terrain itself, water, the slide gate's frame and slats, the rooftop deck, the finish flag.
// Not used: the Course pack's arches, gates, round ponds and front-view mushrooms: they are painted from the front or from above
// and do not read correctly side-on.
import { playLevel, roadAt, BUILT_LEVELS, starsOf, starText, courseOf, TRAILS, wear, claimSkins, SKINS, claimStarRewards, nextStarReward, totalStars, recordRun, addPassXp, raceXp, passAt, passName, PASS_STEP, bestOn, freeCourse, starsLeft, clock, missionRace, missionAt, huntAt, huntAdd } from './racers.js';
import { RUSH } from './config.js';
import { SPLITS, encodeRun, ghostAt } from './friend.js';
import { RACERS, DIFFICULTY, skill, lineup, claimUnlocks, drawRacerCell } from './racers.js';
import { logEvent } from './log.js';
import { RACE_ASSETS } from './raceassets.js';
import { drawActor, drawFrame, drawLayer, drawCell, roundRect, art, ready, Particles, INK } from './art.js';
import { sfx, buzz, startMusic, stopMusic } from './audio.js';
import { makeRng } from './board.js';

const $ = id => document.getElementById(id);
const FACING = { panther: 1, oni: -1 };
const SKY = ['#DCE9E4', '#F6EFD9'];
const STEP = 1 / 120; // fixed physics step
const H = RUSH.bodyH;  // a racer's standing height: the yardstick for every obstacle
// Rush sheets: [sheet, first cell, cell count, frames per second]
const CELL = 256;
// FX pack: every sheet is 4 x 4, centre-anchored. [sheet, first frame, frames]. Items and abilities: 0-3 start, 4-11 active, 12-15 exit.
const FX = { takeoff: ['takeoff_landing', 0, 8], landing: ['takeoff_landing', 8, 8], jump2: ['doublejump_dive', 0, 8], dive: ['doublejump_dive', 8, 8], slide: ['slide_splash', 0, 8], splash: ['slide_splash', 8, 8], impact: ['stun_impact', 8, 8], boxbreak: ['smoke_boxbreak', 8, 8], smoke: ['smoke_boxbreak', 0, 8], pickup: ['pickup_crystal', 0, 8], perfect: ['perfect', 0, 16], lightning: ['lightning', 0, 16], vortex: ['vortex', 0, 16], tempest: ['tempest', 0, 16], wave: ['wave', 0, 16], boom: ['radish', 12, 4], shieldpop: ['shieldfront', 12, 4] };
const ULT_ART = { maelstrom: 'maelstrom', scarletTempest: 'scarlettempest', dreamTide: 'dreamtide', ultimateFireball: 'ultimatefireball' };
const AUTO_SKILL = { react: [0.3, 0.45], miss: 0.08, jitter: 0.085, late: 0 }; // the stand-in for a person in automated races

// ---------- rival voices: each line is tied to something that just happened ----------
const QUIPS = {
  panther: { you: ['Catch me.', 'Try harder.'], pass: ['Too slow.', 'As planned.', 'Obviously.', 'Bye now.'], passed: ['A fluke.', 'Enjoy it.', 'Noted.', 'Not for long.'], hit: ['Predictable.', 'Sit down.', 'Called it.'], hurt: ['Rude!', 'My fur!', 'Unfair.'], win: 'Naturally.', lose: 'Recount.' },
  oni: { you: ['YOU AND ME!', 'RACE ME!'], pass: ['MOVE!', 'HA HA!', 'TOO EASY!', 'EAT DUST!'], passed: ['HEY!', 'GET BACK!', 'NO WAY!', 'GRRR!'], hit: ['BOOM!', 'GOTCHA!', 'TAKE THAT!'], hurt: ['OW!', 'WHO DID THAT?', 'ARGH!'], win: 'I WIN!', lose: 'REMATCH!' },
  saint: { you: ['Keep up.', 'Nice shoes.'], pass: ['Later.', 'Smooth.', 'Easy.', 'Scenic route?'], passed: ['Not bad.', 'Cute.', 'Okay then.', 'Hm.'], hit: ['Oops.', 'My bad.', 'Clean.'], hurt: ['Cold.', 'Fine.', 'Really?'], win: 'Told you.', lose: 'Well run.' },
  kuku: { you: ['Oh. Hi.', 'Race? Now?'], pass: ['Oh. Passing.', 'Sorry...', 'Huh. Me?', 'Sleepy win.'], passed: ['Bye...', 'So fast...', 'Wait up...', 'Okay...'], hit: ['Oops...', 'Was that me?', 'Sorry.'], hurt: ['Ow...', 'I was napping.', 'Mean...'], win: 'I won? Oh.', lose: 'Nap time.' },
};
// ---------- power-ups ----------
export const POWERS = { // six plain items; the rest of the art pack waits for readability tests
  thunder: { name: 'Lightning', cat: 'off', needsAhead: true, after: 3, verb: 'ZAP', fam: 'strike', tip: 'Zap the racer ahead' },
  fireball: { name: 'Fireball', cat: 'off', needsAhead: true, after: 4, verb: 'FIRE', fam: 'strike', tip: 'Roll fire at the racer ahead' },
  bell: { name: 'Shield', cat: 'def', after: 2, verb: 'BLOCK', fam: 'guard', tip: 'Block the next hit' },
  dash: { name: 'Dash', cat: 'spd', after: 1, verb: 'DASH', fam: 'go', tip: 'Sprint for two seconds' },
  seeker: { name: 'Storm Wheel', cat: 'off', needsAhead: true, after: 6, verb: 'HUNT', fam: 'strike', tip: 'It chases the racer ahead and cannot be jumped. Only a Shield stops it' },
  banana: { name: 'Banana', cat: 'util', needsBehind: true, after: 5, verb: 'DROP', fam: 'trick', tip: 'Drop it. Racers behind slip' },
  cloud: { name: 'Cloud', cat: 'util', after: 6, verb: 'FLOAT', fam: 'go', tip: 'Float over what is on the ground' },
  mochi: { name: 'Sticky Mochi', cat: 'util', needsBehind: true, after: 7, verb: 'DROP', fam: 'trick', tip: 'Drop it. It slows whoever steps in it' },
  radish: { name: 'Radish Bomb', cat: 'util', needsBehind: true, after: 8, verb: 'DROP', fam: 'trick', tip: 'Drop it. It pops under the next racer' },
  fruit: { name: 'Golden Fruit', cat: 'spd', lastOnly: true, after: 9, verb: 'RUSH', fam: 'go', tip: 'Three seconds of sprint nothing can stop. Last place only' }, // 'after' = the first level whose boxes hold it. 4 stands for 'every built level done' until Levels 4-9 exist
};
const ODDS = { def: [45, 30, 20, 15], off: [25, 35, 35, 25], spd: [10, 20, 30, 45], util: [20, 15, 15, 15] }; // by place, the same table for the player and the computer
export function rollPower(rng, place, count, last, level = 10) {
  const row = count < 2 ? 0 : Math.round((place / (count - 1)) * 3);
  const few = Object.keys(POWERS).filter(id => POWERS[id].after <= level).length < 3; // early levels have one or two items: repeats are allowed there
  const ok = id => POWERS[id].after <= level && (few || id !== last) && !(POWERS[id].needsAhead && place === 0) && !(POWERS[id].needsBehind && place === count - 1) && !(POWERS[id].lastOnly && place !== count - 1);
  const pool = Object.keys(POWERS).filter(ok).map(id => [id, ODDS[POWERS[id].cat][row]]);
  let n = rng() * pool.reduce((a, p) => a + p[1], 0);
  for (const [id, w] of pool) { n -= w; if (n <= 0) return id; }
  if (!pool.length) return 'dash';
  return pool[pool.length - 1][0];
}

// ---------- spacing: worked out from speed and time, never guessed ----------
const JUMP_SECS = 2 * RUSH.jump / RUSH.gravity;
export const minimumObstacleSpacing = (speed, actionDuration, recoveryTime, reactionTime) => speed * (actionDuration + recoveryTime + reactionTime);
// minimum seconds between two required actions (beginner values from the brief)
const GAP_SECS = { 'jump>jump': 1.5, 'jump>slide': 1.8, 'slide>jump': 1.5, 'slide>slide': 1.4, 'water>jump': 2, 'water>slide': 2, 'jump>water': 1.5, 'slide>water': 1.5, 'water>water': 2 };

// ---------- Petal Path: authored by hand, by distance in H (480H, about 75 s clean). teach = the 40-second first run. ----------
export function buildCourse(teach, id = 'petal', gen = null) {
  const at = h => Math.round(h * H), V = RUSH.speed;
  const c = { teach: !!teach, hurdles: [], gates: [], waters: [], plats: [], boxes: [], springs: [], pads: [], gems: [], hills: [], actions: [], forks: [], gusts: [], len: at(teach ? RUSH.teachLenH : RUSH.lenH) };
  const jumpLen = JUMP_SECS * V;
  const arc = (x, n, w, peak, base = 30) => { for (let i = 0; i < n; i++) { const q = i / (n - 1); c.gems.push({ x: x - w / 2 + w * q, y: base + (peak - base) * Math.sin(q * Math.PI) }); } };
  const line = (h0, h1, y = 30, step = 80, gold) => { for (let x = at(h0); x <= at(h1); x += Math.max(step, 150)) c.gems.push({ x, y, gold }); }; // crystals are spaced out so obstacles and boxes read first
  const hurdle = (h, id) => { const x = at(h), a = RACE_ASSETS[id]; c.hurdles.push({ x, id, hw: a.hitbox.width / 2, hh: a.hitbox.height }); c.actions.push({ x, kind: 'jump', edge: x - a.hitbox.width / 2 - 78 }); arc(x, 5, jumpLen * 0.8, a.height + 64); };
  const canopy = (h, lenH) => { const x = at(h), len = at(lenH); c.gates.push({ x, len, gap: RUSH.gateGap, top: RUSH.gateTop }); c.actions.push({ x, kind: 'slide', edge: x - len / 2 - 44 }); for (let gx = x - len / 2 - 40; gx <= x + len / 2 + 40; gx += 46) c.gems.push({ x: gx, y: 13 }); };
  const water = (h, wH) => { const x = at(h), w = at(wH); c.waters.push({ x, w, depth: 24 }); }; // shallow: wading only slows you, so it is never a required action
  // low = on the running line, picked up without a jump; the rest reward a jump
  const box = (h, base = 0, give, low) => { const x = at(h), y = low ? RUSH.boxLowY : base + RUSH.boxY; c.boxes.push({ x, y, give }); if (!low) arc(x, 3, 120, y - 34, base + 40); };
  const deck = (h0, h1, y = RUSH.platY) => { c.plats.push({ x0: at(h0), x1: at(h1), y }); line(h0 + 1.2, h1 - 1.2, y + 30, 74, y === RUSH.platY); };
  // A fork, both ways in plain view. Jump where the gold trail rises and a low step leads up to the roofs; stay on the ground for the canal.
  // Miss a roof jump and you simply come down on the lower way.
  const fork = (h, roofs) => { c.forks.push({ x: at(h), x1: at(roofs[roofs.length - 1][1]) }); for (let i = 0; i < 4; i++) c.gems.push({ x: at(h - 2.4 + i * 1.3), y: 34 + i * 34, gold: true, feather: true }); deck(h + 2, h + 6.5, RUSH.stairY); for (const [a, b] of roofs) deck(a, b); };
  if (teach) { // one log, one willow, one Speed box, then a clear run
    c.hills = [[0, 0], [RUSH.teachLenH + 1, 0]].map(([x, y]) => [at(x), y * H]);
    line(6, 24); hurdle(34, 'log'); line(42, 54); canopy(64, 2.6); line(70, 80); box(88, 0, 'dash', true); line(96, RUSH.teachLenH - 6, 30, 110);
    return c;
  }
  const hills = pts => { c.hills = pts.map(([x, y]) => [at(x), y * H]); }, spring = h => c.springs.push({ x: at(h) }), cloud = h => { spring(h); c.pads.push({ x0: at(h + 1.5), x1: at(h + 5.6) }); line(h + 7, h + 20, 22, 70, true); };
  if (gen) { // a layout from a seed. The rhythm comes first (two challenges, a reward, a breather); the pieces are the same ones the hand-made courses use.
    const rng = makeRng(gen.seed), d = gen.d, R = (a, b) => a + rng() * (b - a), pick = arr => arr[Math.floor(rng() * arr.length)], LEN = RUSH.lenH;
    const kinds = d < 0.4 ? ['log', 'crates', 'fox', 'pumpkins'] : ['log', 'crates', 'fox', 'pumpkins', 'barrel', 'boulder', 'fence'], gap = 18 - 4 * d;
    let x = 32, y = 0, forks = 0, clouds = 0, rel = 0; const pts = [[0, 0]];
    line(4, 18); box(22, 0, 'dash', true);
    const part = {
      J: () => { hurdle(x + 6, pick(kinds)); return gap; },
      S: () => { canopy(x + 7, 2.6); return gap + 2; },
      JJ: () => { hurdle(x + 6, pick(kinds)); hurdle(x + 6 + gap, pick(kinds)); return 2 * gap + 2; },
      SS: () => { canopy(x + 7, 2.6); canopy(x + 8 + gap, 2.6); return 2 * gap + 4; },
      JS: () => { hurdle(x + 6, pick(kinds)); canopy(x + 8 + gap, 2.6); return 2 * gap + 4; },
      SJ: () => { canopy(x + 7, 2.6); hurdle(x + 8 + gap, pick(kinds)); return 2 * gap + 3; },
      B: () => { box(x + 5); return 12; },
      BL: () => { box(x + 5, 0, null, true); return 10; },
      SP: () => { spring(x + 4); for (let i = 0; i < 5; i++) c.gems.push({ x: at(x + 6 + i * 1.3), y: 210 - i * 40, gold: true }); box(x + 18, 0, null, true); return 24; },
      F: () => { const n = 2 + Math.floor(rng() * (1.5 + 1.5 * d)), roofs = []; for (let i = 0; i < n; i++) roofs.push([x + 10.5 + 17 * i, x + 24 + 17 * i]); fork(x + 2, roofs); for (let i = 0; i < n; i++) { if (i % 2) water(x + 17 + 17 * i, 4); else box(x + 17 + 17 * i, 0, null, true); } forks++; return 10.5 + 17 * n + 8; },
      C: () => { cloud(x + 4); clouds++; return 30; },
      HILL: () => { const ny = Math.max(-0.6, Math.min(1.2, y + (rng() < 0.5 ? -1 : 1) * R(0.5, 1.1))); pts.push([x + 2, y], [x + 16, ny]); y = ny; line(x + 3, x + 15, 30, 80); return 18; },
      REST: () => { line(x + 2, x + 10); return 12; },
    };
    const run = k => { x += part[k](); };
    while (x < LEN - 62) {
      const hard = rng() < 0.25 + 0.5 * d; run(hard ? pick(['JJ', 'SS', 'JS', 'SJ']) : pick(['J', 'S'])); if (x > LEN - 62) break;
      run(rng() < 0.35 + 0.35 * d ? pick(['JS', 'SJ', 'J', 'S']) : pick(['J', 'S'])); if (x > LEN - 50) break;
      run(pick(['B', 'BL', 'B', 'SP'])); if (x > LEN - 86) continue;
      rel++; run(rel === 1 ? 'F' : rel === 2 ? 'C' : pick([forks < 3 ? 'F' : 'REST', clouds < 2 ? 'C' : 'HILL', 'HILL', 'REST']));
    }
    if (x < LEN - 44) { box(x + 5, 0, null, true); x += 12; } if (x < LEN - 40) hurdle(x + 6, pick(kinds));
    line(LEN - 29, LEN - 5, 30, 110); pts.push([LEN, y]); hills(pts);
    c.actions.sort((a, b) => a.x - b.x); return c;
  }
  if (id === 'bamboo') { // low branches: the slide course, with a long high trail
    hills([[0, 0], [150, 0], [165, 1.2], [230, 1.2], [250, 0], [481, 0]]);
    const sp = h => { spring(h); for (let i = 0; i < 5; i++) c.gems.push({ x: at(h + 2 + i * 1.3), y: 210 - i * 40, gold: true }); }; // Bamboo Bend: bamboo springs and long slides
    line(4, 20); box(24, 0, 'dash', true); canopy(42, 2.6); hurdle(60, 'fence'); box(74); canopy(92, 2.6); canopy(110, 2.6);
    fork(126, [[134.5, 148], [151, 164]]); box(140, 0, null, true); water(156, 4); box(170, 0, null, true);
    sp(184); cloud(205); box(236); canopy(254, 2.6); hurdle(272, 'fence'); box(286, 0, null, true);
    fork(300, [[308.5, 322], [325, 338], [341, 356]]); water(316, 4); box(330, 0, null, true); water(346, 4);
    canopy(372, 2.6); box(386); sp(400); box(416, 0, null, true); canopy(434, 2.6); line(450, 476, 30, 110);
    c.actions.sort((a, b) => a.x - b.x); return c;
  }
  if (id === 'lantern') { // rooftops: three forks, the most boxes
    hills([[0, 0], [481, 0]]);
    line(4, 18); box(22, 0, 'dash', true); hurdle(36, 'crates'); fork(50, [[58.5, 72], [75, 88], [91, 104]]); water(66, 4); box(80, 0, null, true); water(96, 4);
    box(118); canopy(132, 2.6); hurdle(150, 'barrel'); spring(164); for (let i = 0; i < 5; i++) c.gems.push({ x: at(166 + i * 1.3), y: 210 - i * 40, gold: true }); box(178, 0, null, true);
    fork(192, [[200.5, 216], [219, 234], [237, 252], [255, 270]]); water(210, 5); box(226, 0, null, true); water(244, 5); box(262, 0, null, true);
    hurdle(290, 'crates'); box(304); cloud(318); canopy(352, 2.6); fork(366, [[374.5, 390], [393, 408]]); box(382, 0, null, true); water(398, 4);
    box(422, 0, null, true); hurdle(438, 'barrel'); line(452, 476, 30, 110);
    c.actions.sort((a, b) => a.x - b.x); return c;
  }
  if (id === 'arena') { // the stadium: a little of everything, and the longest roof run
    hills([[0, 0], [100, 0], [118, 1], [170, 1], [190, 0], [481, 0]]);
    for (const h of [92, 318, 458]) c.gusts.push({ x: at(h), y: 1.3 * H }); // the Arena borrows the petal gusts: jump a fence into one
    line(4, 18); box(22, 0, 'dash', true); hurdle(36, 'fence'); canopy(52, 2.6); box(66); hurdle(82, 'fox'); cloud(124);
    canopy(160, 2.6); box(176, 0, null, true);
    fork(196, [[204.5, 220], [223, 238], [241, 256], [259, 274], [277, 292]]); water(212, 4); box(228, 0, null, true); water(246, 4); box(264, 0, null, true); water(282, 4);
    hurdle(308, 'pumpkins'); box(322); canopy(338, 2.6); cloud(352); hurdle(386, 'fence'); box(400, 0, null, true);
    fork(412, [[420.5, 436]]); box(428, 0, null, true); hurdle(448, 'fox'); line(458, 476, 30, 110);
    c.actions.sort((a, b) => a.x - b.x); return c;
  }
  if (id === 'ember') { // hills and hazards: two cloud banks to skip
    hills([[0, 0], [60, 0], [80, 1.3], [120, 1.3], [140, -0.6], [200, -0.6], [220, 1.1], [300, 1.1], [330, -0.8], [400, -0.8], [420, 0.4], [481, 0.4]]); // Ember Ridge: the steepest ground, boulders and barrels
    line(4, 18); box(22, 0, 'dash', true); hurdle(36, 'boulder'); hurdle(52, 'pumpkins'); box(66); cloud(84);
    canopy(118, 2.6); hurdle(150, 'boulder'); box(164, 0, null, true); hurdle(180, 'barrel'); canopy(196, 2.6);
    fork(212, [[220.5, 236], [239, 254], [257, 272]]); water(228, 4); box(244, 0, null, true); water(262, 4);
    box(286); hurdle(300, 'boulder'); cloud(314); hurdle(346, 'pumpkins'); canopy(362, 2.6); box(376, 0, null, true);
    hurdle(392, 'boulder'); hurdle(408, 'barrel'); box(422, 0, null, true); hurdle(438, 'boulder'); line(452, 476, 30, 110);
    c.actions.sort((a, b) => a.x - b.x); return c;
  }
  c.hills = [[0, 0], [300, 0], [313, 1], [318, 1], [338, -0.6], [481, -0.6]].map(([x, y]) => [at(x), y * H]);
  for (const h of [34, 212, 262, 408, 462]) c.gusts.push({ x: at(h), y: 1.3 * H }); // Petal Path only: jump into a petal gust to be carried forward
  line(4, 18); hurdle(24, 'log'); line(30, 42);                                                 // 0-5 s    flat start, then one mossy log on its own (about 3.5 s in) and a broad landing
  canopy(48, 2.6); line(52, 64); box(69, 0, 'dash', true);                                      // 5-12 s   one low branch on its own (about 7 s), then the first Spirit Box (about 10 s)
  c.springs.push({ x: at(88) }); for (let i = 0; i < 5; i++) c.gems.push({ x: at(90 + i * 1.3), y: 210 - i * 40, gold: true }); // float, dive down a trail of crystals,
  box(102, 0, null, true); canopy(116, 2.6);                                                    //          slide under the willow
  fork(132, [[140.5, 152], [155, 166], [169, 181], [184, 198]]);                                // 20-34 s  the roofs above...
  water(150, 5); box(160, 0, null, true); water(176, 5); box(190, 0, null, true);               //          ...the canal below, slower, with two sure boxes
  line(204, 226, 30, 100); box(230); hurdle(250, 'log'); box(270, 0, null, true); canopy(286, 2.6); // 34-47 s the ways join: a safe straight
  line(298, 312, 30, 90); c.springs.push({ x: at(317) }); c.pads.push({ x0: at(318.5), x1: at(322.6) }); line(324, 340, 22, 70, true); // 47-61 s the cloud bank: dive onto it, let go, skip
  fork(350, [[358.5, 370], [373, 385]]); water(366, 4); box(372, 0, null, true);               //          and a second, shorter choice of ways
  box(400, 0, null, true); hurdle(420, 'log'); deck(432, 446, RUSH.stairY); line(450, 476, 30, 110); // 61-75 s the long finish: one last log, a low line of crystals for those who jump, flat for those who do not
  c.actions.sort((a, b) => a.x - b.x);
  return c;
}
// Every pair of required actions must be far enough apart at running speed, and still reactable at full boost.
export function checkCourse(c) {
  const out = [];
  for (let i = 1; i < c.actions.length; i++) {
    const a = c.actions[i - 1], b = c.actions[i], need = (GAP_SECS[a.kind + '>' + b.kind] || 1.5) * RUSH.speed, gap = b.x - a.x;
    if (gap < need) out.push(`${a.kind} at ${a.x} then ${b.kind} at ${b.x}: ${gap} apart, needs ${need}`);
    if (gap / (RUSH.speed * RUSH.dashBy) < 0.85) out.push(`${a.kind}>${b.kind} at ${b.x}: under 0.85 s at boost speed`);
  }
  return out;
}

export class RivalRun {
  constructor(app) {
    this.app = app; this.canvas = $('run-canvas'); this.ctx = this.canvas.getContext('2d'); this.fxp = new Particles(); this.dev = false; this.fps = 60;
    new ResizeObserver(() => this.layout()).observe(this.canvas.parentElement);
    const hold = (el, down, up) => { let id = null; el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { /* older browsers */ } el.classList.add('is-down'); down(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, e => { if (e.pointerId !== id) return; id = null; el.classList.remove('is-down'); if (up) up(); }); el.addEventListener('click', e => e.preventDefault()); };
    hold(this.canvas, () => this.press('jump'), () => this.release());
    hold($('run-jump'), () => this.press('jump'), () => this.release());
    hold($('run-dive'), () => this.press('dive'), () => this.releaseDive());
    $('run-skip').addEventListener('click', () => { sfx.tap(); const R = this.app.state.race; R.taught = true; if ((R.level || 0) < 1) { R.level = 1; this.app.state.inv.seed++; R.stars[1] = { f: 1, g: 0, w: 0 }; } this.app.save(); this.start(); });
    $('run-assist').addEventListener('click', () => { sfx.tap(); const st = this.app.state.settings; st.skipAssist = !st.skipAssist; this.app.save(); $('run-assist').textContent = 'Cloud Skip assist: ' + (st.skipAssist ? 'on' : 'off'); });
    hold($('run-item'), () => this.press('item'));
    hold($('run-rush'), () => this.press('rush'));
    $('run-pause').addEventListener('click', () => this.pause(true));
    $('run-resume').addEventListener('click', () => this.pause(false));
    for (const id of ['run-home', 'run-home2', 'run-turn-back']) $(id).addEventListener('click', () => { sfx.tap(); this.app.goHome(); });
    $('run-share').addEventListener('click', () => { sfx.tap(); this.app.invite(); });
    $('run-code-copy').addEventListener('click', () => { sfx.tap(); const b = $('run-code-copy'), code = this.app.state.race.myCode; try { navigator.clipboard.writeText(code).then(() => { b.textContent = 'Copied ✓'; }, () => { b.textContent = 'Hold the code to copy'; }); } catch (e) { b.textContent = 'Hold the code to copy'; } });
    $('run-again').addEventListener('click', () => { sfx.tap(); if (this.live) { this.app.lobby.liveAgain(); return; } if (this.rematch) logEvent('rematch', { by: this.rematch.by }); if (this.rematch) this.start({ course: this.courseId, level: this.freeRun ? undefined : this.level, pick: this.opts.pick }); else this.start(this.opts && this.opts.pick ? { pick: this.opts.pick } : undefined); }); // a rematch keeps the same course; otherwise the next race moves on
    $('run-res-road').addEventListener('click', e => { const b = e.target.closest('[data-replay]'); if (!b) return; sfx.tap(); logEvent('replay_level', { level: +b.dataset.replay }); this.start({ level: +b.dataset.replay, pick: this.opts && this.opts.pick }); });
    $('run-lobby-btn').addEventListener('click', () => { sfx.tap(); this.stop(); this.app.lobby.open(); });
    $('run-mirror').addEventListener('click', () => { sfx.tap(); const s = this.app.state.settings; s.raceMirror = !s.raceMirror; this.app.save(); $('screen-run').classList.toggle('is-mirrored', !!s.raceMirror); });
    $('run-turn-stay').addEventListener('click', () => { sfx.tap(); this.upright = true; this.app.state.settings.raceUpright = true; this.app.save(); this.turned(); }); // asked once, then remembered
    let taps = 0, tapAt = 0; $('run-place').addEventListener('click', () => { const n = performance.now(); taps = n - tapAt < 500 ? taps + 1 : 1; tapAt = n; if (taps >= 5) { taps = 0; this.dev = !this.dev; } }); // hidden: five quick taps on the place badge
    window.addEventListener('resize', () => this.turned()); window.addEventListener('orientationchange', () => setTimeout(() => this.turned(), 250));
    window.addEventListener('keydown', e => { if (this.app.screen !== 'run' || e.repeat) return; const k = e.code; if (k === 'Space' || k === 'ArrowUp') { e.preventDefault(); this.press('jump'); } else if (k === 'KeyS' || k === 'ArrowDown') this.press('dive'); else if (k === 'KeyE') this.press('item'); else if (k === 'KeyQ') this.press('rush'); else if (k === 'Escape') this.pause(!this.paused); else if (k === 'KeyC') this.dev = !this.dev; });
    window.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'ArrowUp') this.release(); else if (e.code === 'KeyS' || e.code === 'ArrowDown') this.releaseDive(); });
  }

  // ---------- one virtual screen: the view is always RUSH.viewH units tall (wider phones just see further) ----------
  layout() {
    const p = this.canvas.parentElement, w = p.clientWidth, h = p.clientHeight; if (!w || !h) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1); this.W = w; this.H = h; this.tall = w < h;
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    // The usable rectangle inside the notch and home bar. The picture bleeds to the edges; the camera and the HUD are measured inside it. Each inset is applied once, here.
    const cs = getComputedStyle(document.documentElement), ins = k => parseFloat(cs.getPropertyValue('--sa-' + k)) || 0, sl = ins('left'), sr = ins('right'), st = ins('top'), sb = ins('bottom');
    const safeW = w - sl - sr, safeH = h - st - sb, actW = this.tall ? safeW : Math.min(safeW, RUSH.wideCap * safeH); // a very wide screen keeps the same view; the scenery just carries on at both sides
    this.safe = { l: sl, t: st, w: safeW, h: safeH, b: sb, r: sr }; this.actL = sl + (safeW - actW) / 2; this.actW = actW; this.sab = sb;
    this.k = actW / RUSH.viewL; this.zoom = 1; this.kd = this.k; // one scale for the whole race: the same length of course is always in view
    this.gy = st + safeH * (this.tall ? RUSH.groundAtTall : RUSH.groundAt);
  }

  // ---------- the ground: one smooth curve, used by drawing and by collision alike ----------
  ground(x) {
    const hs = this.course.hills; let y = hs[hs.length - 1][1];
    if (x <= hs[0][0]) y = hs[0][1];
    else for (let i = 1; i < hs.length; i++) if (x < hs[i][0]) { const [x0, y0] = hs[i - 1], [x1, y1] = hs[i], q = (x - x0) / (x1 - x0); y = y0 + (y1 - y0) * (0.5 - 0.5 * Math.cos(q * Math.PI)); break; }
    y *= RUSH.hillBy;
    for (const w of this.course.waters) { const q = (x - w.x) / (w.w / 2); if (q > -1 && q < 1) y -= w.depth * Math.pow(Math.cos(q * Math.PI / 2), 1.2); } // water lies in a dip
    return y;
  }
  slope(x) { return (this.ground(x + 6) - this.ground(x - 6)) / 12; }

  // ---------- orientation ----------
  needsTurn() { return !this.upright && !this.app.state.settings.raceUpright && window.innerHeight > window.innerWidth && window.matchMedia('(pointer:coarse)').matches; }
  turned() {
    if (this.app.screen !== 'run') return; const gate = $('run-turn'); this.layout();
    if (this.waiting && !this.needsTurn()) { this.waiting = false; gate.hidden = true; this.begin(this.startOpts || {}); }
    else if (!this.waiting && !this.ended && this.running && this.needsTurn()) { this.heldForTurn = true; this.paused = true; gate.hidden = false; }
    else if (!this.waiting && !this.ended && this.running && this.count <= 0 && this.wasTall !== undefined && this.wasTall !== (window.innerWidth < window.innerHeight)) { for (const r of this.racers) { r.held = false; r.diveHeld = false; r.buffer = 0; } this.resumeCount = true; if (!this.paused) this.pause(true); } // the screen really turned: stop, let go of every button, and wait for a tap
    else if (this.heldForTurn && !this.needsTurn()) { this.heldForTurn = false; gate.hidden = true; this.paused = false; this.last = performance.now(); if (this.count <= 0) this.count = 2.4; }
    this.wasTall = window.innerWidth < window.innerHeight;
  }
  start(opts) {
    opts = opts || {}; if (!opts.teach && !opts.ghost && !opts.auto && !this.app.state.race.taught) opts = { teach: true };
    if (!opts.practice) this.app.peachPractice = false; // nobody meets the full course before the opening lesson
    try { if (window.parent !== window) window.parent.postMessage({ mkyoMode: 'race' }, '*'); } catch (e) { /* no shell */ }
    this.startOpts = opts; this.logged = false; $('run-result').hidden = true; $('run-paused').hidden = true; { const mo = $('res-moment'), rc = $('run-result').querySelector('.run-card'); if (mo) mo.hidden = true; if (rc) rc.hidden = false; }
    if (this.needsTurn()) { this.waiting = true; this.running = false; $('run-turn').hidden = false; try { const el = document.documentElement; if (el.requestFullscreen) el.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {}); } catch (e) { /* not supported here */ } return; }
    $('run-turn').hidden = true; this.waiting = false; this.heldForTurn = false; this.begin(this.startOpts);
  }

  // ---------- race set-up. opts: { solo, noItems } are for testing the bare course ----------
  begin(opts = {}) {
    const s = this.app.state; if (opts.teach) opts = { ...opts, noItems: true }; this.opts = opts;
    this.rng = makeRng(9000 + (s.rivalry.wins + s.rivalry.losses) * 17);
    const full = !(opts.solo || opts.noItems || opts.auto || opts.teach);
    this.level = opts.teach ? 1 : opts.level || (full ? playLevel(s.race) || BUILT_LEVELS : 10); this.fix = {}; this.raceId = Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    const ld = roadAt(this.level); this.freeRun = full && !opts.level && !opts.course && !playLevel(s.race); this.courseId = opts.teach ? 'petal' : opts.course || (this.freeRun ? freeCourse(s.race) : ld ? ld.course : s.race.course) || 'petal'; this.theme = courseOf(this.courseId);
    this.gen = !opts.teach && !this.freeRun && ld && ld.gen && this.courseId === ld.course ? ld.gen : null; this.runKey = this.gen ? this.courseId + '-L' + this.level : this.courseId; // a generated level keeps its own best time and ghost
    this.course = buildCourse(opts.teach, this.courseId, this.gen); this.lastPl = undefined; this.stretchSaid = false; this.shake = 0; this.callAt = -9; this.canvas.style.transform = '';
    this.ghost = full && opts.ghost ? opts.ghost : null; this.splits = []; { const own = (s.race.pbRun || {})[this.runKey]; if (!this.ghost && full && !opts.teach && own && own.splits && own.splits.length === SPLITS) this.ghost = { name: 'Your best', self: true, racer: own.racer, skin: own.skin, splits: own.splits, time: own.splits[SPLITS - 1] }; } // a friend's recorded run, and the record of this one
    wear(s.race); this.poolLevel = opts.free ? Math.min(10, (s.race.level || 0) + 1) : this.level; // an open race on a chosen course uses every power-up you have reached
    const tr = TRAILS.find(t => t.id === s.race.trail); this.trail = tr && tr.sheet && s.race.trails[tr.id] ? tr.sheet : null;
    if (ld && ld.hard) { const more = this.course.boxes.filter(b => !b.give).map(b => ({ x: b.x + 2.2 * H, y: b.y, give: null })); this.course.boxes.push(...more); this.course.boxes.sort((a, b) => a.x - b.x); } // harder levels: boxes come in pairs, so there is always something in your hand
    for (const b of this.course.boxes) b.taken = {}; for (const g of this.course.gems) g.taken = {}; for (const g of this.course.gusts) g.took = {};
    if (this.theme && this.theme.hd) for (const l of ['far', 'mid', 'near', 'ground']) art('hd_' + this.theme.hd + '_' + l); for (const n of ['hd_zip', 'hd_star', 'hd_wings', 'hd_topspeed']) art(n); // ask for the course's paintings up front
    this.course.letters = []; this.lettersGot = 0; if (full && !opts.teach) { const hu = huntAt(s.race, this.app.today()), hs = this.course.hurdles; if (!hu.waiting && hs.length >= 4) for (let i = 0; i < 2 && hu.got + i < hu.word.length; i++) { const h = hs[Math.floor(hs.length * (i ? 0.7 : 0.3))]; this.course.letters.push({ x: h.x, y: h.hh + 58, ch: hu.word[hu.got + i] }); this.course.gems = this.course.gems.filter(g => Math.abs(g.x - h.x) > 34); } this.huntWord = hu.waiting ? null : hu; }
    if (!opts.auto) logEvent('race_start', { course: this.courseId, level: this.level, racer: opts.pick || s.race.racer || s.char, teach: !!opts.teach, free: !!this.freeRun, replay: !!opts.level });
    this.course.zips = []; if (!opts.teach) { const c = this.course, near = [...c.hurdles.map(o => [o.x, o.hw || 30]), ...c.gates.map(o => [o.x, o.len / 2]), ...c.waters.map(o => [o.x, o.w / 2]), ...c.springs.map(o => [o.x, 24]), ...c.pads.map(o => [(o.x0 + o.x1) / 2, (o.x1 - o.x0) / 2]), ...c.boxes.map(o => [o.x, 30]), ...c.plats.map(o => [(o.x0 + o.x1) / 2, (o.x1 - o.x0) / 2])];
      const busy = x => near.some(([ox, hw]) => Math.abs(ox - x) < hw + 3.4 * H); for (let x = 46 * H; x < c.len - 34 * H; x += 62 * H) { let px = x; for (let n = 0; n < 10 && busy(px); n++) px += 3 * H; if (!busy(px)) c.zips.push({ x: px, took: {} }); } } // placed only on clear, flat road
    const ldef = full && !opts.free ? roadAt(playLevel(s.race)) : null; // the late levels set their own difficulty
    const diff = ldef && ldef.diff ? ldef.diff : DIFFICULTY[s.race.difficulty] ? s.race.difficulty : 'casual'; this.diff = diff;
    const racer = (id, human) => ({ id, human, key: id, name: RACERS[id].name, ai: RACERS[id].ai, sk: human ? (opts.autoSkill || AUTO_SKILL) : skill(id, diff), x: 0, y: 0, vy: 0, ground: true, plat: null, coyote: 0, buffer: 0, held: false, slide: 0, skid: false, stun: 0, stunLen: 0, stunKind: '', safe: 0, guard: 0, float: 0, cloudT: 0, cloudAuto: 0, diveHeld: false, roof: 0, dash: 0, slow: 0, ult: 0, ultKind: '', ults: 0, shield: 0, carry: 0, wet: 0, mood: 0, nap: 0, item: null, rolling: 0, lastItem: null, meter: 0, done: 0, diving: false, dove: false, jumped2: false, diveT: 0, peak: 0, landed: 9, airT: 0, combo: 0, flow: 0, seen: new Set(), plan: new Map(), passAt: {}, useAt: 0, ultAt: 0, warn: 0, st: { boxes: 0, hits: 0, dodges: 0, passes: 0, trips: 0, knocked: 0, blocks: 0, full: 0, used: {} }, actor: { clip: 'idle', clipAt: performance.now(), rest: 'idle' } });
    const pick = opts.pick || s.race.racer || s.char, ids = lineup(RACERS[pick] ? pick : 'panther'); // the player's racer, then the other three: nobody appears twice
    this.me = racer(ids[0], true);
    this.racers = opts.solo ? [this.me] : ids.map((id, i) => (i ? racer(id, false) : this.me));
    this.live = null; if (opts.live) { const L = opts.live, rm = racer(RACERS[L.racer] ? L.racer : 'oni', false); rm.net = true; rm.key = 'net'; rm.name = L.name; rm.snaps = []; this.racers = [this.me, rm]; this.live = { link: L.link, rm, sendAt: 0, sentDone: false, waitSaid: false }; this.ghost = null; } // a live friend race: you and one real player, no CPU racers
    this.snack = full && s.race.snack && s.meals[s.race.snack] > 0 ? s.race.snack : null; this.me.bun = this.snack === 'bun'; this.bunStart = this.me.bun; if (this.snack === 'jam') this.me.meter = 33; this.me.skewer = this.snack === 'skewer'; // one snack rides along: it is not the item slot // a baked bun rides along as a bubble: it is not the item slot
    if (opts.teach) { const demo = this.racers.find(q => !q.human && q.id === (this.me.id === 'saint' ? 'kuku' : 'saint')); demo.x = 3 * H; } // one friendly rival runs just ahead and shows each move
    { const mem = (s.race.memory || {}).last, bots = this.racers.filter(q => !q.human); this.rival = full && bots.length && !this.live ? (bots.find(q => mem && q.id === mem.id) || bots[(s.race.races || 0) % bots.length]) : null; this.rv = { passes: 0, lost: 0, hitThem: 0, hitMe: 0 }; this.quip = null; this.quipAt = -9; this.saidRival = false; this.musicOn = false; this.crowd = false; }
    for (const q of this.racers) if (!q.human && q.id === 'kuku' && this.rng() < 0.35) q.nap = 0.3 + this.rng() * 0.3; // now and then Kuku sleeps through "GO"
    if (!opts.teach && !this.live && this.racers.length > 2) { // a starting grid, one body apart, so nobody stands inside anybody; you are third of four. Rivals also leave the line a beat apart and hold slightly different paces.
      const bots = this.racers.filter(q => !q.human), slot = [3, 2, 0]; for (let i = bots.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [bots[i], bots[j]] = [bots[j], bots[i]]; }
      bots.forEach((q, i) => { q.x = slot[i % 3] * 1.05 * H; q.lag = this.rng() * 0.25; q.pace = 0.975 + this.rng() * 0.05; }); this.me.x = 1.05 * H; }
    this.fxs = []; this.traps = []; this.shots = []; this.bolts = []; this.breaks = []; this.pops = []; this.fxp.list.length = 0;
    this.t = 0; this.goAt = 1e9; this.gems = 0; this.cut = null; this.unlocks = []; this.stretch = false; this.count = 3.4; this.ended = false; this.paused = false; this.acc = 0; this.firstBox = !s.rivalry.rushTaught; if (opts.teach) this.count = 0.9; this.intro = opts.teach || opts.auto ? 0 : 1.9; // the start: a close look at your racer, then the line-up and 3 2 1
    this.les = { hold: null, done: {}, miss: {}, said: {}, rate: 1 }; this.caption(opts.teach ? 'You run on your own. Beat the others to the gate.' : ''); this.setCue(null); this.finSaid = false; this.msg = null; this.paid = false; this.memoed = false; this.settled = null; this.newSkins = null; this.myCode = null; this.camY = 0; this.zoom = 1;
    $('run-result').hidden = true; $('run-paused').hidden = true;
    $('screen-run').classList.toggle('is-mirrored', !!s.settings.raceMirror); $('screen-run').classList.remove('is-ended'); $('screen-run').classList.toggle('is-teach', !!opts.teach);
    this.layout(); this.camY = this.ground(0); this.hud();
    if (this.live) { this.live.hold = !(opts.live.ready && opts.live.ready()); this.live.held = 0; this.live.link.send({ t: 'rdy' }); }
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(n => this.frame(n)); }
  }
  stop() { if (this.running && !this.ended && this.me && this.opts && !this.opts.auto && this.count <= 0) logEvent('race_quit', { course: this.courseId, level: this.level, at: +Math.max(0, Math.min(1, (this.me.x / this.course.len) || 0)).toFixed(2) }); this.running = false; this.waiting = false; this.heldForTurn = false; stopMusic(); }
  pause(on) { if (this.ended || this.heldForTurn) return; if (!on && this.resumeCount) { this.resumeCount = false; if (this.count <= 0) this.count = 1.3; } this.paused = on; $('run-paused').hidden = !on; this.last = performance.now(); sfx.tap(); if (on) stopMusic(); else if (this.musicOn) startMusic(this.courseId); }

  // ---------- input ----------
  press(what) {
    if (this.intro > 0.6 && this.running && !this.paused) { this.intro = 0.6; return; } // a tap skips the close-up
    if (!this.me || !this.running || this.ended || this.paused || this.count > 0.25) return; const m = this.me;
    if (this.opts.teach && this.les.hold) { const need = this.les.hold, ok = (need === 'jump' && what === 'jump') || (need === 'slide' && what === 'dive') || (need === 'item' && what === 'item'); if (!ok) { this.les.nudge = performance.now(); sfx.nope && sfx.nope(); return; } this.les.done[need] = this.les.done[need] || 'completed'; this.les.hold = null; this.setCue(null); this.caption(''); }
    else if (this.opts.teach && what === 'jump' && this.les.block) return; // after a miss, the next press waits for the right moment
    if (what === 'jump') { m.buffer = RUSH.buffer; m.held = true; }
    else if (what === 'dive') { m.diveHeld = true; this.dive(m); }
    else if (what === 'item') this.useItem(m);
    else if (what === 'rush') this.rush(m);
  }
  // Letting go of Dive: in the spring-back of a cloud bank it is a Cloud Skip; in the air it turns the dive back into an ordinary landing.
  releaseDive() { const m = this.me; if (!m) return; m.diveHeld = false; if (m.cloudT > 0) this.skip(m); else if (!m.ground && m.diving) m.diving = false; }
  // FLOW: every clean action in a row adds one. At 3, 5 and 8 the racer runs 2, 4 and 6 % faster. A trip or a hit resets it. The same rule for all four racers.
  flowUp(r) { r.flow++; r.st.flow = Math.max(r.st.flow || 0, r.flow); if (r.human) { sfx.flow(r.flow); if (r.flow === 3 || r.flow === 5) { this.say('FLOW ×' + r.flow, '#F0762B'); buzz(10); } else if (r.flow === 8) { this.say('TOP SPEED!', '#F3D34A'); buzz(18); } } }
  evade(r) { r.st.evades = (r.st.evades || 0) + 1; r.meter = Math.min(100, r.meter + RUSH.meter.hit); this.flowUp(r); r.guard = Math.max(r.guard, 1); if (r.human) { this.say('DODGED!', '#D6A447'); sfx.ready(); buzz(15); this.fxp.burst(this.sx(r.x), this.sy(r.y + 26, r.x), '#FFF5DF', 10, 1.2); } } // reading an attack and beating it is rewarded like landing one
  flowTier(r) { return r.flow >= 8 ? 3 : r.flow >= 5 ? 2 : r.flow >= 3 ? 1 : 0; }
  rivalSay(kind) { const v = this.rival; if (!v || this.ended || this.t - this.quipAt < 2.5) return; const list = QUIPS[v.id][kind]; if (!list) return; this.quipAt = this.t; this.quip = { id: v.id, text: list[Math.floor(this.rng() * list.length)], until: this.t + 1.8 }; }
  rivalHit(r, from) { if (!this.rival || !from) return; if (from === this.rival && r === this.me) { this.rv.hitMe++; this.rivalSay('hit'); } else if (from === this.me && r === this.rival) { this.rv.hitThem++; this.rivalSay('hurt'); } }
  kcell(ctx, name, frame, px, py, size, alpha = 1, cols = 4) { const im = art(name); if (!ready(im)) return; const cs = im.naturalWidth / cols; ctx.globalAlpha = alpha; ctx.drawImage(im, (frame % cols) * cs, Math.floor(frame / cols) * cs, cs, cs, px - size / 2, py - size / 2, size, size); ctx.globalAlpha = 1; }
  skip(r) {
    r.st.skips = (r.st.skips || 0) + 1; r.cloudT = 0; r.cloudAuto = 0; r.slide = 0; r.skid = false; r.vy = RUSH.skipJump; r.ground = false; r.plat = null; r.airT = 0; r.jumped2 = false; r.peak = 0; r.carry = RUSH.skipCarry; r.meter = Math.min(100, r.meter + RUSH.meter.land); this.flowUp(r);
    this.spawn('perfect', r.x, 1.3 * H, 2.2, r); if (r.human) { this.say('CLOUD SKIP!', '#D6A447'); sfx.reaction(); buzz(20); }
  }
  release() { const m = this.me; if (!m) return; m.held = false; if (!m.ground && !m.diving && m.vy > RUSH.hopCap) m.vy = RUSH.hopCap; } // letting go early makes a short hop

  // ---------- moves ----------
  underGate(r, pad = 0) { return this.course.gates.find(g => Math.abs(g.x - r.x) < g.len / 2 + pad); }
  tryJump(r) {
    if (r.stun > 0 || (r.slide > 0 && this.underGate(r, 4))) return false; // no standing up under a low branch
    if (!r.ground && r.coyote <= 0) { // already in the air: one more jump per airtime
      if (r.jumped2 || r.diving || (r.vy < 0 && r.y < 0.4 * H)) return false; // about to land: the press is kept for the ground instead
      r.jumped2 = true; r.vy = RUSH.jump2; r.buffer = 0; if (r.human) { sfx.tap(); buzz(5); } this.spawn('jump2', r.x, r.y + 6, 1.5); return true;
    }
    r.vy = RUSH.jump; r.ground = false; r.plat = null; r.coyote = 0; r.buffer = 0; r.slide = 0; r.skid = false; r.airT = 0; r.dove = false; r.jumped2 = false; r.peak = 0;
    this.spawn('takeoff', r.x, r.y + 8, 1.3); if (r.human) { sfx.tap(); buzz(5); } return true;
  }
  // Slide travels under. Dive drives down and forward: it trades the rest of the jump for an earlier landing and a short burst. One per airtime.
  dive(r) {
    if (r.stun > 0) return;
    if (r.ground) { if (r.slide <= 0) { r.slide = RUSH.slideSecs; r.skid = false; this.spawn('slide', r.x - 20, 14, 1.6, r); if (r.human) sfx.swap(); } return; }
    if (r.dove) return; r.dove = true; r.diving = true; r.diveT = 0; this.spawn('dive', r.x, 0.5 * H, 1.7, r); r.vy = Math.min(r.vy, -RUSH.diveDown); if (r.human) { sfx.swap(); buzz(8); }
  }
  speed(r) {
    if (r.done) return RUSH.speed * 0.6;
    if (r.nap > 0 && this.t - this.goAt < r.nap) return 0; // asleep on the line
    if (r.lag && this.t - this.goAt < r.lag) return 0; // each rival reacts to GO a beat apart
    if (r.stun > 0) return RUSH.speed * RUSH.hitKeeps;
    const go = Math.min(1, 0.3 + (this.t - this.goAt) / RUSH.accelSecs * 0.7), hill = r.ground && !r.plat ? Math.max(0.88, Math.min(1.18, 1 - this.slope(r.x) * 0.55)) : 1;
    const fast = Math.min(RUSH.speedCap, Math.max(r.ult > 0 ? RUSH.ultBy : 1, r.dash > 0 ? RUSH.dashBy : 1, r.diving ? RUSH.diveBy : 1, r.carry > 0 ? RUSH.carryBy : 1) * (r.plat ? RUSH.upperBy : 1)); // the fastest single effect counts; nothing stacks past the cap
    return RUSH.speed * go * hill * fast * (!r.ground && fast === 1 && r.float <= 0 ? RUSH.airBy : 1) * (r.slow > 0 ? RUSH.slowBy : 1) * (r.wet > 0 ? RUSH.wetBy : 1) * (1 + [0, 0.03, 0.06, 0.1][this.flowTier(r)]) * (r.pace || 1); // momentum: clean running is the fastest thing in the game
  }
  places() { return [...this.racers].sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.x - a.x)); }

  // attack = came from another racer (a shield or an ultimate stops it); otherwise it is the course itself
  // can an attack land on this racer right now? (a shield or bun still answers it, visibly)
  open(o) { return !o.done && o.safe <= 0 && o.guard <= 0 && !(o.ult > 0); }
  hit(r, kind, secs, attack, from) {
    if (r.net) { if (attack && !r.done && this.live && this.live.link.open) { this.live.link.send({ t: 'hit', k: kind, s: +secs || 0 }); return true; } return false; } // the friend's own device decides whether it landed (shield, bun) and answers
    if (this.opts.teach) { if (!attack && r.human) { const a = [...this.course.actions].reverse().find(q => q.edge <= r.x + 40) || this.course.actions[0], back = r.x - (a.edge - 1.5 * RUSH.speed);
        if (a && back > 0) { for (const q of this.racers) { q.x -= back; q.y = 0; q.vy = 0; q.ground = true; q.plat = null; q.slide = 0; for (const o of [...this.course.hurdles, ...this.course.gates]) if (o.x > q.x) q.seen.delete(o); } a.taught = false; this.les.miss[a.kind] = (this.les.miss[a.kind] || 0) + 1; this.les.block = true; this.les.done[a.kind] = null; this.say('TRY AGAIN', '#FFF5DF'); sfx.land(); } } return false; } // the first run cannot be lost: a miss is a bounce
    if (r.done || r.safe > 0 || (attack && (r.ult > 0 || r.guard > 0))) { if (attack && from && from.human && !r.human && !r.done) this.say(`${r.name.toUpperCase()} WAS PROTECTED`, '#FFF5DF'); return false; } // guard: nobody is hit by other racers twice in quick succession
    if (attack && r.shield > 0) { r.shield = 0; r.guard = RUSH.safeSecs; r.st.blocks++; this.spawn('shieldpop', r.x, 0.5 * H, 2.2, r); if (r.human) { this.say('BLOCKED!', '#D6A447'); sfx.ready(); } else if (from && from.human) { this.say(`${r.name.toUpperCase()} BLOCKED IT`, '#FFF5DF'); sfx.nope(); } return false; }
    if (attack && r.bun) { r.bun = false; r.guard = RUSH.safeSecs; r.st.blocks++; r.bunBlocked = from && from.name; this.spawn('shieldpop', r.x, 0.5 * H, 2.2, r); if (r.human) { this.say('BUN BLOCKED IT!', '#D6A447'); sfx.ready(); buzz(15); } return false; } // one defence per hit: an active shield goes first, the bun waits
    if (kind === 'zap') { r.flow = 0; r.slow = RUSH.zapSlow; r.guard = RUSH.attackGuard; r.safe = RUSH.zapSlow + RUSH.safeSecs; r.st.knocked++; this.spawn('impact', r.x, r.y + 0.5 * H, 1.6); if (from) { from.st.hits++; from.meter = Math.min(100, from.meter + RUSH.meter.hit); } this.rivalHit(r, from); if (r.human) { sfx.nope(); buzz(15); this.say('ZAPPED!', '#B94432'); } else if (from && from.human) { sfx.special(); this.say('DIRECT HIT!', '#D6A447'); } return true; } // lightning slows by a quarter for 0.8 s: you keep jumping and steering
    r.stun = secs; r.stunLen = secs; r.stunKind = kind; r.safe = secs + RUSH.safeSecs; r.dash = 0; r.slide = 0; r.skid = false; r.held = false; r.diving = false; r.combo = 0; r.flow = 0; r.ult = 0;
    if (kind === 'boom') { r.vy = 420; r.ground = false; r.plat = null; }
    if (attack) r.guard = RUSH.attackGuard;
    r.st[attack ? 'knocked' : 'trips']++; this.spawn('impact', r.x, r.y + 0.5 * H, 2);
    if (from) { from.st.hits++; from.meter = Math.min(100, from.meter + RUSH.meter.hit); } this.rivalHit(r, from);
    if (r.human) { this.shake = 0.2; sfx.nope(); buzz(25); this.say({ trip: 'WHAM!', zap: 'BZZZT!', burn: 'TOASTED!', boom: 'BOOM!', wave: 'SPLASH!' }[kind], '#B94432'); }
    else if (from && from.human) { sfx.special(); this.say('DIRECT HIT!', '#D6A447'); }
    return true;
  }
  // one-shot effects from the FX pack. Fixed to a place on the course, or following a racer (then y is a height above the racer's feet).
  spawn(name, x, y, sizeH, follow) { if (!this.fxs) this.fxs = []; if (this.W && Math.abs(x - this.me.x) < 1400) this.fxs.push({ a: FX[name], x, y, dx: follow ? x - follow.x : 0, size: sizeH * H, t: 0, follow }); }
  cell(ctx, sheet, frame, px, py, size, alpha = 1) { const im = art('fx_' + sheet); if (!ready(im)) return; ctx.globalAlpha = alpha; ctx.drawImage(im, (frame % 4) * CELL, Math.floor(frame / 4) * CELL, CELL, CELL, px - size / 2, py - size / 2, size, size); ctx.globalAlpha = 1; }
  ring(r, color) { this.fxp.burst(this.sx(r.x), this.sy(r.y + 26, r.x), color, 10, 1.2); }
  say(text, color) { this.msg = { text, color: color || INK, until: this.t + 0.8 }; }

  // ---------- power-ups ----------
  useItem(r) {
    if (!r.item || r.rolling > 0 || r.stun > 0 || r.done) return; if (!this.canAttack(r.item)) { if (r.human) this.say(this.t - this.goAt < RUSH.noAttackSecs ? 'ATTACKS OPEN AT 0:08' : 'NO ATTACKS ON THE FINAL STRETCH', '#FFF5DF'); return; } const id = r.item, others = this.racers.filter(o => o !== r && !o.done);
    const ahead = others.filter(o => o.x > r.x).sort((a, b) => a.x - b.x)[0];
    const target = others.filter(o => o.x > r.x && this.open(o) && !(o.warn > 0)).sort((a, b) => a.x - b.x)[0];
    if (id === 'seeker' && !ahead) { if (r.human) this.say('WAIT FOR A RIVAL AHEAD', '#FFF5DF'); return; }
    if (id === 'thunder' && !target) { if (r.human) this.say(ahead ? 'RIVAL IS PROTECTED · HOLD IT' : 'WAIT FOR A RIVAL', '#FFF5DF'); return; } // never spent on nobody
    r.item = null; r.lastItem = id; r.st.used[id] = 1; if (r.human) { sfx.special(); buzz(12); }
    if (id === 'bell' && r.human && this.level === 2 && !this.fix.fired && !this.opts.auto) { this.fix.fired = true; this.fix.fireAt = this.t + 0.9; } // Level 2: the first shield is answered by one warned fireball from the course
    if (id === 'thunder') { const tg = target; if (tg) { tg.warn = RUSH.warnSecs; tg.warnFrom = r; tg.warnId = this.t; } }
    else if (id === 'seeker') this.shots.push({ x: r.x + 30, x0: 'k' + r.x + ':' + this.t, y: 26, vx: 0, t: 0, from: r, seek: ahead }); // a homing wheel: it follows its target up, down and over everything
    else if (id === 'fireball') this.shots.push({ x: r.x + 30, x0: r.x + ':' + this.t, y: 20, vx: RUSH.speed + RUSH.fireSpeed, t: 0, from: r });
    else if (id === 'bell') { r.shield = RUSH.bellSecs; this.ring(r, '#E9B949'); }
    else if (id === 'dash') { r.dash = RUSH.dashSecs + (r.skewer ? 1 : 0); r.skewer = false; r.slow = 0; }
    else if (id === 'fruit') { r.dash = 3; r.safe = Math.max(r.safe, 3); r.slow = 0; r.fruit = 3; } // a protected sprint: hits and trips bounce off for three seconds
    else if (id === 'cloud') r.float = RUSH.floatSecs; // rides over anything on the ground for a few seconds
    else this.traps.push({ kind: id, x: r.x - 34, from: r, t: 0 });
    if (r.human) { this.say(id === 'dash' ? 'SPEED BOOST!' : POWERS[id].name.toUpperCase() + '!', '#FFF5DF'); this.hud(); }
  }
  // ---- live friend race: the friend's racer is drawn from what their device reports ----
  netSend(dt) {
    const L = this.live, m = this.me; if (!L.link.open) return;
    if (m.done && !L.sentDone) { L.sentDone = true; L.link.send({ t: 'done', e: +(m.done - this.goAt).toFixed(2) }); }
    L.sendAt -= dt; if (L.sendAt > 0) return; L.sendAt = 0.066;
    L.link.send({ t: 's', x: +m.x.toFixed(1), y: +m.y.toFixed(1), vy: Math.round(m.vy), v: Math.round(this.speed(m)), g: m.ground ? 1 : 0, sl: m.slide > 0 ? 1 : 0, st: m.stun > 0 ? 1 : 0, sk: m.stunKind || '', d: m.dash > 0 ? 1 : 0, sh: m.shield > 0 || m.bun ? 1 : 0, u: m.ult > 0 ? 1 : 0, fl: m.float > 0 ? 1 : 0 });
  }
  netMsg(m) {
    const L = this.live; if (!L || !this.running) return; const rm = L.rm, num = v => (Number.isFinite(+v) ? +v : 0);
    if (m.t === 's') { rm.snaps.push({ at: performance.now(), x: Math.max(0, Math.min(this.course.len + 4000, num(m.x))), y: Math.max(0, Math.min(2000, num(m.y))), vy: num(m.vy), v: Math.max(0, Math.min(3000, num(m.v))), g: !!m.g, sl: !!m.sl, st: !!m.st, sk: typeof m.sk === 'string' ? m.sk.slice(0, 8) : '', d: !!m.d, sh: !!m.sh, u: !!m.u, fl: !!m.fl }); if (rm.snaps.length > 24) rm.snaps.shift(); }
    else if (m.t === 'hit') { if (this.ended || this.count > 0 || this.me.done || RUSH.stun[m.k] === undefined) return; const ok = this.hit(this.me, m.k, RUSH.stun[m.k], true, rm); L.link.send({ t: 'hr', ok: ok ? 1 : 0 }); }
    else if (m.t === 'hr') { if (this.ended) return; if (m.ok) { this.me.st.hits++; this.me.meter = Math.min(100, this.me.meter + RUSH.meter.hit); sfx.special(); this.say('DIRECT HIT!', '#D6A447'); } else { sfx.nope(); this.say(rm.name.toUpperCase() + ' BLOCKED IT', '#FFF5DF'); } }
    else if (m.t === 'rdy') L.hold = false;
    else if (m.t === 'done') { const e = num(m.e); if (e > 5 && e < 900 && !rm.done && this.goAt < 1e8) rm.done = this.goAt + e; }
  }
  netGone() { const L = this.live; if (!L) return; L.rm.left = true; if (this.running && !this.ended && !L.rm.done) this.say(L.rm.name.toUpperCase() + ' LEFT THE RACE', '#FFF5DF'); }
  netMove(r, dt) {
    const s = r.snaps, now = performance.now() - 110; // drawn a tenth of a second in the past, between two reports, so it moves smoothly
    if (r.warn > 0) { r.warn -= dt; if (r.warn <= 0) { this.spawn('lightning', r.x, r.y + 1.25 * H, 3.2); this.hit(r, 'zap', RUSH.stun.zap, true, r.warnFrom); } }
    if (!s.length) return; let i = s.length - 1; while (i > 0 && s[i].at > now) i--; const a = s[i], b = s[i + 1] || a, f = b === a ? 0 : Math.max(0, Math.min(1, (now - a.at) / Math.max(1, b.at - a.at)));
    let x = a.x + (b.x - a.x) * f; if (b === a && !a.st) x += a.v * Math.max(0, Math.min(0.4, (now - a.at) / 1000)); // no newer report yet: carry on at the last speed for a moment
    r.x = r.done ? Math.max(r.x, x) : x; r.y = a.y + (b.y - a.y) * f; r.vy = b.vy; r.ground = b.g && r.y < 2; r.slide = b.sl ? 0.2 : 0; r.stun = b.st ? 0.2 : 0; r.stunLen = 0.45; r.stunKind = b.sk || 'trip'; r.dash = b.d ? 0.2 : 0; r.shield = b.sh ? 1 : 0; r.ult = b.u ? 0.2 : 0; r.float = b.fl ? 0.2 : 0;
  }
  // no attacks in the first seven seconds or on the last clear run to the ribbon
  canAttack(id) { const c = POWERS[id].cat; if (c !== 'off' && !POWERS[id].needsBehind) return true; return this.t - this.goAt >= RUSH.noAttackSecs && this.racers.every(q => q.x < this.course.len - RUSH.quietEndH * H); }
  // ---------- signature abilities: at 100 Spirit, twice a race at most ----------
  rush(r) {
    if (r.meter < 100 || r.stun > 0 || r.done || r.ult > 0 || r.ults >= RUSH.ultMax) return;
    const kind = RACERS[r.id].ultimate.id, near = this.racers.filter(o => o !== r && !o.done && Math.abs(o.x - r.x) < RUSH.ultNearH * H);
    r.ults++; r.meter = 0; r.slow = 0; r.passed = new Set(near);
    if (kind === 'ultimateFireball') this.shots.push({ x: r.x + 40, y: 34, vx: RUSH.speed + RUSH.fireSpeed, t: 0, from: r, big: true, struck: new Set() }), r.dash = Math.max(r.dash, RUSH.fireChase); // rolls down the course; a shield stops it. He chases it for a moment (a balance addition: without it Oni almost never won)
    else {
      r.ult = RUSH.ultSecs; r.ultKind = kind;
      if (kind === 'maelstrom') for (const o of near) this.hit(o, 'zap', RUSH.stun.zap, true, r);
      if (kind === 'dreamTide') for (const o of near) this.hit(o, 'wave', RUSH.stun.zap, true, r);
      if (kind === 'scarletTempest') for (const o of near) { if (o.shield > 0) { o.shield = 0; this.ring(o, '#E9B949'); } else if (o.safe <= 0 && o.ult <= 0 && o.guard <= 0) { o.slow = RUSH.gustSecs; o.safe = RUSH.safeSecs; o.guard = RUSH.attackGuard; if (o.human) { this.say('GUST!', '#B94432'); sfx.nope(); } } }
    }
    r.cast = 0.55; this.spawn({ maelstrom: 'vortex', scarletTempest: 'tempest', dreamTide: 'wave', ultimateFireball: 'smoke' }[kind], r.x, r.y + 0.5 * H, 3.2);
    this.cut = { id: r.id, at: this.t, name: RACERS[r.id].ultimate.name }; sfx.reaction(); if (r.human) { buzz(30); this.hud(); }
  }
  nextAction(x, within) { return this.course.actions.find(a => a.x > x && a.x - x < within); }

  // ---------- one physics step for one racer ----------
  move(r, dt) {
    const c = this.course, x0 = r.x;
    for (const k of ['stun', 'safe', 'dash', 'slow', 'ult', 'shield', 'slide', 'coyote', 'buffer', 'rolling', 'carry', 'wet', 'mood', 'cast', 'guard', 'float']) if (r[k] > 0) { r[k] = Math.max(0, r[k] - dt); if (k === 'rolling' && r[k] === 0 && r.human) { sfx.ready(); this.hud(); } }
    if (r.warn > 0) { r.warn -= dt; if (r.warn <= 0) { this.spawn('lightning', r.x, r.y + 1.25 * H, 3.2); if (r.slide > 0 && r.ground && !(r.shield > 0 || r.bun) && r.stun <= 0) { this.evade(r); if (r.warnFrom && r.warnFrom.human && !r.human) this.say(r.name.toUpperCase() + ' SLID UNDER IT', '#FFF5DF'); } else if (this.hit(r, 'zap', RUSH.stun.zap, true, r.warnFrom)) this.fxp.burst(this.sx(r.x), this.sy(r.y + 26, r.x), '#F3D34A', 12, 1.4); } }
    if (r.slide > 0 && r.slide < 0.12 && this.underGate(r, 10)) r.slide = 0.12; // stays low until clear
    if (r.buffer > 0) this.tryJump(r);
    r.landed += dt; if (!r.ground) r.airT += dt;
    const g0 = this.ground(r.x);
    r.x += this.speed(r) * dt;
    // vertical. In the air the racer flies on its own arc while the land moves underneath; on the ground it follows the land.
    if (!r.ground) {
      const y0 = r.y; r.vy = Math.max(-RUSH.maxFall, r.vy - RUSH.gravity * dt); if (r.diving) r.diveT += dt;
      r.y = y0 + (g0 - this.ground(r.x)) + r.vy * dt; r.peak = Math.max(r.peak || 0, r.y);
      if (r.vy <= 0) {
        const p = c.plats.find(p => r.x > p.x0 - 6 && r.x < p.x1 + 6 && y0 >= p.y && r.y <= p.y);
        if (p) { r.y = p.y; r.vy = 0; r.ground = true; r.plat = p; if (p.y === RUSH.platY && r.x < c.len * 0.5) r.roof++; if (r.lastPlat !== p && p.y === RUSH.platY) { r.lastPlat = p; this.flowUp(r); } this.land(r); }
        else if (r.y <= 0) { r.y = 0; r.vy = 0; r.ground = true; r.plat = null; this.land(r); }
      }
    } else if (r.plat && r.x > r.plat.x1 + 6) { r.ground = false; r.plat = null; r.coyote = RUSH.coyote; r.vy = 0; r.dove = false; r.jumped2 = false; r.peak = r.y; }
    if (r.slide <= 0) r.skid = false;
    if (r.cloudT > 0) { r.cloudT -= dt; if (r.cloudAuto && RUSH.skipWindow - r.cloudT >= r.cloudAuto) this.skip(r); }
    const ult = r.ult > 0, surf = ult && r.ultKind === 'dreamTide', ghost = surf || r.float > 0, onRoad = !r.plat, bodyH = surf || (r.slide > 0 && r.ground) ? H * RUSH.slideH : H; // Kuku sleeps flat on his wave: over ground hazards, under branches
    // shallow water: wade and lose a little speed, or jump it
    const w = onRoad && r.ground && c.waters.find(w => Math.abs(w.x - r.x) < w.w / 2 - 14);
    if (w && !(r.wet > 0)) { this.spawn('splash', r.x, 16, 1.8); if (r.human) sfx.swap(); }
    if (w && !ghost) r.wet = RUSH.wetSecs;
    // JUMP obstacles: the body box against the painting's own hitbox
    if (onRoad) for (const h of c.hurdles) if (!r.seen.has(h) && Math.abs(h.x - r.x) < h.hw + RUSH.bodyHalf && r.y < h.hh) { r.seen.add(h); if (!ghost && this.hit(r, 'trip', RUSH.stun.trip, false)) break; }
    // SLIDE obstacles: solid from the gap up to the frame, so only a slide gets through
    if (onRoad) for (const g of c.gates) if (!r.seen.has(g) && Math.abs(g.x - r.x) < g.len / 2 - 4 && r.y + bodyH > g.gap + 2 && r.y < g.top) { r.seen.add(g); if (!ghost && this.hit(r, 'trip', RUSH.stun.trip, false)) break; }
    // mushroom spring
    if (r.ground && onRoad && r.stun <= 0) for (const s of c.springs) if (Math.abs(s.x - r.x) < 18) { r.vy = RUSH.springJump; r.ground = false; r.coyote = 0; r.slide = 0; r.airT = 0; r.dove = false; r.jumped2 = false; r.peak = 0; s.squash = this.t; if (r.human) { sfx.reaction(); buzz(14); } }
    // petal gusts: only in the air. Carried forward, a little lift, and one step of flow
    for (const gu of c.gusts) if (!gu.took[r.key] && !r.ground && r.stun <= 0 && Math.abs(gu.x - r.x) < 34 && r.y > 0.4 * H && r.y < 2.6 * H) { gu.took[r.key] = this.t; r.carry = Math.max(r.carry, 1.2); r.vy = Math.max(r.vy, RUSH.jump * 0.42); r.dove = false; this.flowUp(r); r.meter = Math.min(100, r.meter + RUSH.meter.clear); r.st.gusts = (r.st.gusts || 0) + 1; if (r.human) { gu.hitAt = this.t; this.say('PETAL GUST!', '#D6A447'); sfx.gust(); buzz(12); } }
    // zip strips: run over one on the road for a short burst
    if (r.ground && onRoad && r.stun <= 0) for (const z of c.zips) if (!z.took[r.key] && Math.abs(z.x - r.x) < 30) { z.took[r.key] = this.t; r.dash = Math.max(r.dash, 1.1); r.st.zips = (r.st.zips || 0) + 1; this.flowUp(r); if (r.human) { this.say('ZIP!', '#F3D34A'); sfx.gust(); buzz(12); } }
    if (r.human) for (const L of c.letters) if (!L.got && Math.abs(L.x - r.x) < 30 && Math.abs(r.y + bodyH / 2 - L.y) < bodyH / 2 + 26) { L.got = true; this.lettersGot++; sfx.reaction(); buzz(15); this.fxp.burst(this.sx(L.x), this.sy(L.y, L.x), '#FFF5DF', 10, 1.2); }
    // crystals (at full flow they are drawn in from a little further away)
    for (const g of c.gems) if (!g.taken[r.key] && Math.abs(g.x - r.x) < (this.flowTier(r) === 3 ? 44 : 24) && Math.abs(r.y + bodyH / 2 - g.y) < bodyH / 2 + (this.flowTier(r) === 3 ? 40 : 16)) {
      g.taken[r.key] = 1; r.combo++; r.meter = Math.min(100, r.meter + (g.gold ? RUSH.meter.starGold : RUSH.meter.star)); r.st.stars = (r.st.stars || 0) + 1;
      if (r.combo % 20 === 0) r.carry = Math.max(r.carry, 0.8);
      if (r.human) { this.gems += g.gold ? 3 : 1; sfx.match(1 + r.combo % 7); this.pops.push({ x: g.x, y: g.y, t: 0 }); }
    }
    // a cleared obstacle counts once: Spirit, and a dodge on the scorecard
    for (const h of c.hurdles) if (x0 < h.x + 30 && r.x >= h.x + 30 && !r.seen.has(h)) { r.seen.add(h); r.meter = Math.min(100, r.meter + RUSH.meter.clear); r.st.dodges++; this.flowUp(r); }
    for (const g of c.gates) { const end = g.x + g.len / 2; if (x0 < end && r.x >= end && !r.seen.has(g)) { r.seen.add(g); r.meter = Math.min(100, r.meter + RUSH.meter.clear); r.st.dodges++; this.flowUp(r); } }
    // Spirit Boxes
    if (r.item && r.human && !this.opts.noItems) for (const b of c.boxes) if (!b.taken[r.key] && Math.abs(b.x - r.x) < 26 && Math.abs(r.y + H / 2 - b.y) < 46) { b.taken[r.key] = this.t; r.st.boxes++; r.st.full++; this.spawn('boxbreak', b.x, b.y, 1.6); this.say('+' + RUSH.fullBoxPay, '#D6A447'); sfx.coin && sfx.coin(); } // slot full: the box pays crystals instead and still counts as a box
    if (!r.item && (!this.opts.noItems || (this.opts.teach && r.human))) for (const b of c.boxes) if (!b.taken[r.key] && Math.abs(b.x - r.x) < 26 && Math.abs(r.y + H / 2 - b.y) < 46) {
      b.taken[r.key] = this.t; const order = this.places();
      r.item = b.give || (this.level === 2 && r.human && !this.fix.gave ? (this.fix.gave = true, 'bell') : rollPower(this.rng, order.indexOf(r), order.length, r.lastItem, this.poolLevel));
      if (r.human && r.item) this.tipAt = this.t; r.rolling = RUSH.rollSecs; r.meter = Math.min(100, r.meter + RUSH.meter.box); r.useAt = this.t + RUSH.rollSecs + 0.3 + this.rng() * 1.6;
      r.st.boxes++; this.flowUp(r);
      if (r.human) { sfx.match(3); buzz(10); this.spawn('boxbreak', b.x, b.y, 1.9); this.hud(); }
    }
    // traps left by others
    if (r.y < 14 && onRoad) for (const t of this.traps) if (!t.gone && t.from !== r && Math.abs(t.x - r.x) < 18) {
      if (ult || r.float > 0 || (!this.open(r) && !(r.shield > 0 || r.bun))) continue; t.gone = true;
      if (t.kind === 'mochi') { if (r.shield > 0 || r.bun) this.hit(r, 'trip', 0, true, t.from); else if (r.safe <= 0 && r.guard <= 0 && !(r.ult > 0)) { r.slow = 1; r.guard = RUSH.attackGuard; r.safe = 1 + RUSH.safeSecs; r.st.knocked++; if (t.from) t.from.st.hits++; if (r.human) { this.say('STUCK!', '#B94432'); sfx.nope(); this.shake = 0.12; } } }
      else if (t.kind === 'radish') { if (this.hit(r, 'boom', RUSH.stun.boom, true, t.from)) this.spawn('boom', t.x, 30, 2.6); }
      else if (this.hit(r, 'trip', RUSH.stun.trip, true, t.from) && r.human) this.say('SLIPPED!', '#B94432');
    }
    if (ult && r.ultKind !== 'scarletTempest') for (const o of this.racers) if (o !== r && !r.passed.has(o) && Math.abs(o.x - r.x) < 26 && Math.abs(o.y - r.y) < 60) { r.passed.add(o); this.hit(o, surf ? 'wave' : 'zap', RUSH.stun.zap, true, r); }
    if (!r.done && r.x >= c.len) { r.done = this.t - (r.x - c.len) / Math.max(1, this.speed(r)); r.dash = r.ult = 0; }
  }
  land(r) {
    if (r.diving && (r.peak || 0) >= RUSH.diveMinH) { // a real dive skids and carries its speed; a tiny hop earns nothing
      r.slide = Math.max(r.slide, RUSH.diveSkid); r.skid = true; r.carry = RUSH.carrySecs;
      const pad = !r.plat && this.course.pads.find(p => r.x >= p.x0 - 10 && r.x <= p.x1 + 10);
      if (pad) { pad.hitAt = this.t; r.cloudT = RUSH.skipWindow; r.cloudAuto = r.human ? (this.app.state.settings.skipAssist || this.opts.auto ? 0.12 : 0) : (r.willSkip ? 0.1 + this.rng() * 0.08 : 0); if (r.human) sfx.swap(); } // the bank squashes: let go as it springs back
      else if (r.human) this.fxp.burst(this.sx(r.x), this.sy(0, r.x), '#F4C6D4', 8, 1);
    }
    if ((r.airT || 0) > 0.3) this.spawn('landing', r.x, r.plat ? r.plat.y + 8 : 8, 1.3); if (r.human) sfx.land(); r.diving = false; r.dove = false; r.jumped2 = false; r.landed = 0; r.airT = 0; r.peak = 0;
  }

  // ---------- computer racers (and the test driver): same physics, same buttons ----------
  // Each bot notices a hazard when it comes into the same view the player has, waits out its reaction time, then presses at its own
  // (slightly wrong) idea of the right moment. Same buttons and physics as the player; no speed changes, no snapping.
  // What differs between them is judgement: r.ai (the personality weights) and r.sk (reaction time and accuracy for the chosen difficulty).
  think(r, perfect) {
    if (r.stun > 0 || r.done || (r.nap > 0 && this.t - this.goAt < r.nap)) return;
    const c = this.course, P = r.ai, S = r.sk, lead = this.speed(r) / RUSH.speed, view = this.W ? this.W * (1 - this.camX()) / this.kd : 700;
    const place = this.places().indexOf(r), fired = r.mood > 0, chance = p => this.rng() < p, calm = r.human ? 1 : DIFFICULTY[this.diff].calm || 1; // Casual opponents are slower to reach for attacks and abilities
    const err = key => {
      if (perfect) return 0;
      if (!r.plan.has(key)) {
        let miss = S.miss; if (r.id === 'panther' && place === 0 && r.x > c.len * 0.85) miss *= 2.2; // Pan Pan gets careless when he thinks he has won
        if (fired) miss *= 0.7;                                                                     // Oni concentrates when he has just been passed
        const fluke = r.id === 'kuku' && !r.human && chance(0.18);                                  // Kuku, now and then, is perfect by accident
        let off = fluke ? 0 : (this.rng() * 2 - 1) * S.jitter * RUSH.speed; if (r.id === 'oni' && !r.human && chance(0.07)) off += 0.07 * RUSH.speed; // Oni sometimes goes too early
        r.plan.set(key, { seenAt: this.t, off, miss: !fluke && chance(miss), react: Math.max(0.08, S.react[0] + this.rng() * (S.react[1] - S.react[0]) + S.late - (fired ? 0.04 : 0)) });
      }
      return r.plan.get(key);
    };
    const ready = (o, key, dist, act) => { const d = o.x - r.x; if (d > view || d < -5 || r.seen.has(key)) return; const p = err(key); if (p && this.t - p.seenAt < p.react) return; if (d < dist * lead + (p ? p.off : 0)) { r.seen.add(key); if (!p || !p.miss) act(); } };
    const once = (key, p) => { if (!r.plan.has(key)) r.plan.set(key, perfect || chance(p)); return r.plan.get(key); }; // a choice made once and kept
    const hop = () => { this.tryJump(r); };
    if (!perfect && r.stun <= 0 && !(r.shield > 0 || r.bun)) { const sees = Math.max(0, P.awareness - 0.25) * (1 - S.miss) * (r.human ? 1 : calm); // how often this racer reads an incoming attack in time
      if (r.warn > 0 && r.warn < 0.3 && r.ground && r.slide <= 0 && once('zw' + r.warnId, sees)) this.dive(r);
      const sh = this.shots.find(q => !q.gone && !q.big && !q.seek && q.from !== r && q.x < r.x && r.x - q.x < 1.15 * H + S.jitter * RUSH.speed); if (sh && r.ground && once('fw' + sh.x0, sees)) hop(); }
    if (!r.plat && r.ground && !(r.ult > 0 && r.ultKind === 'dreamTide')) {
      const lift = () => { if (!(r.float > 0)) hop(); }; // on a cloud there is nothing to jump
      for (const h of c.hurdles) ready(h, 'h' + h.x, h.hw + 78, lift);
      for (const g of c.gates) ready(g, 'g' + g.x, g.len / 2 + 44, () => this.dive(r));
      for (const gu of c.gusts) ready(gu, 'q' + gu.x, 0.9 * H, () => { if (once('qq' + gu.x, 0.3 + 0.55 * P.shortcut)) lift(); });
      for (const w of c.waters) ready(w, 'w' + w.x, w.w / 2 + 20, () => { if (!c.plats.some(q => q.x0 < w.x + 3 * H && q.x1 > w.x - 3 * H)) lift(); }); // under the roofs the canal is waded, not jumped: a jump there would land you on the roof
      // a fork: go up by jumping where the trail rises, or stay low. Saint always wants the roof; the careful ones mostly do not.
      for (const f of c.forks) { const d = f.x - r.x, key = 'f' + f.x; if (d < 0.9 * H && d > -2 * H && !r.seen.has(key)) { if (r.id === 'saint' && (!r.ground || r.stun > 0) && d > -1.2 * H) continue; r.seen.add(key); const p = err(key); if (once('r' + f.x, r.id === 'saint' ? 0.95 : Math.min(0.9, P.shortcut + (place >= 2 ? 0.15 : 0))) && (r.id === 'saint' || !(p && p.miss))) hop(); } }
      // the leaf spring leads up to the roofs: bold racers take it, careful ones hop over it; anyone trailing is more tempted
      for (const s of c.springs) if (s.x > r.x && s.x - r.x < 80 * lead && !r.seen.has('u' + s.x)) { r.seen.add('u' + s.x); if (!perfect && !chance(Math.min(0.95, P.shortcut + (place >= 2 ? 0.15 : 0)))) hop(); }
      const low = c.gates.some(g => g.x - g.len / 2 - r.x < 2.4 * H && g.x + g.len / 2 > r.x); // a branch is coming: jumping a trap here means jumping into it
      for (const t of this.traps) if (!t.gone && t.from !== r && !r.seen.has(t) && t.x > r.x && t.x - r.x < 70) { r.seen.add(t); if (!low && chance(P.awareness * 0.85 * (r.human ? 1 : calm))) hop(); } // on Casual most traps land
    }
    // on the roofs: jump the gap to the next one, or drop
    if (r.plat && r.ground && r.x > r.plat.x1 - 1.0 * H && !r.seen.has(r.plat)) { r.seen.add(r.plat); const next = c.plats.find(q => q.x0 > r.plat.x1 && q.x0 - r.plat.x1 < 4.2 * H && q.y >= r.plat.y), p = err('d' + r.plat.x1); if (next && ((r.id === 'saint' && r.plat.y < RUSH.platY) || !(p && p.miss))) hop(); }
    if (!r.ground && !r.dove) {
      // the leaf pad: dive at the top of the spring's arc
      const pad = c.pads.find(p => p.x0 - r.x < 1.55 * H && p.x1 > r.x); if (pad && r.y > H && once('p' + pad.x0, P.shortcut * 0.8)) { r.willSkip = perfect || chance(0.5 + 0.4 * P.awareness); this.dive(r); }
      // a jump that is coming down on top of something: a second jump can still save it
      if (!r.jumped2 && r.vy < 0) { const h = c.hurdles.find(h => !r.seen.has(h) && h.x - r.x > -h.hw && h.x - r.x < h.hw + 44 && r.y < h.hh + 16 && r.y > 0.4 * H); if (h && once('s' + h.x, P.awareness * 0.6)) this.tryJump(r); }
    }
    if (r.ground && !r.item && !this.opts.noItems) { const b = c.boxes.find(b => !b.taken[r.key] && !r.seen.has('b' + b.x) && b.x > r.x && Math.abs(b.y - RUSH.boxY - r.y) < 20); if (b && b.x - r.x < 70 * lead) { r.seen.add('b' + b.x); if (!(r.human && this.opts.plain) && (perfect || chance(0.4 + 0.55 * P.power))) hop(); } }
    // power-ups: looked at four times a second, like a person glancing at the button
    if (r.item && r.rolling <= 0 && this.t > r.useAt) {
      r.useAt = this.t + 0.25;
      const id = r.item, cat = POWERS[id].cat, others = this.racers.filter(o => o !== r && !o.done);
      const ahead = others.filter(o => o.x > r.x && o.x - r.x < 14 * H).sort((a, b) => a.x - b.x)[0], behind = others.filter(o => o.x < r.x && r.x - o.x < 8 * H).sort((a, b) => b.x - a.x)[0];
      let p = 0;
      if (!this.canAttack(id)) p = 0;
      else if (cat === 'off') { if (ahead) { const open = !ahead.ground || !!this.nextAction(ahead.x, 2.5 * H); p = open ? 0.45 + P.aggression * 0.5 : (1 - P.power) * 0.5 + P.aggression * 0.25; if (fired) p *= 1.6; } } // patient racers wait until the target is busy
      else if (id === 'cloud') p = c.hurdles.some(h => h.x > r.x && h.x - r.x < 3 * H) || c.waters.some(w => w.x > r.x && w.x - r.x < 3 * H) ? 0.8 : 0.03;
      else if (cat === 'util') { if (behind) p = this.nextAction(r.x, 3 * H) ? 0.3 + 0.7 * P.mischief : (1 - P.power) * 0.35; }                                                       // a trap just before an obstacle is the cruel place for it
      else if (cat === 'def') { const shot = this.shots.some(s => !s.gone && s.from !== r && s.x < r.x && r.x - s.x < 5 * H); p = r.warn > 0 || shot ? 0.9 * P.awareness : behind && behind.item ? 0.12 * P.defensive : 0.02 * P.defensive; }
      else { const busy = this.nextAction(r.x, 2.5 * H); p = busy && chance(P.awareness) ? 0 : place > 0 || behind ? 0.5 : 0.05 + (1 - P.power) * 0.2; }                                // not into an obstacle, and not wasted with a clear lead
      if (chance(cat === 'off' || cat === 'util' ? p * calm : p)) this.useItem(r);
    }
    if (r.meter >= 100 && r.ults < RUSH.ultMax && this.t > r.ultAt) {
      r.ultAt = this.t + 0.25; const kind = RACERS[r.id].ultimate.id, others = this.racers.filter(o => o !== r && !o.done), ahead = others.some(o => o.x > r.x && o.x - r.x < 20 * H), close = others.some(o => Math.abs(o.x - r.x) < 4 * H);
      const want = kind === 'ultimateFireball' ? ahead : place > 0 || close;
      if (chance((want ? 0.2 + P.aggression * 0.3 : 0.01) * calm)) this.rush(r);
    }
  }

  // ---------- the race clock ----------
  caption(text) { const el = $('run-teach'); if (!el) return; if (this.capWas === text) return; this.capWas = text; el.textContent = text; el.hidden = !text; }
  setCue(kind) { $('run-jump').classList.toggle('is-cue', kind === 'jump'); $('run-dive').classList.toggle('is-cue', kind === 'slide'); $('run-item').classList.toggle('is-cue', kind === 'item'); $('run-keep').hidden = kind !== 'item'; $('screen-run').classList.toggle('is-held', !!kind); }
  // The opening lesson. It watches the real race: slows the world on the way in, holds it at the last safe moment, and lets go on the first right press.
  lesson(dt) {
    const m = this.me, L = this.les; if (this.ended || this.count > 0 || m.done) return dt;
    if (L.hold) return 0;
    if (m.item && !L.done.item && !(m.rolling > 0)) { if (!L.gotAt) { L.gotAt = this.t; this.caption('Boxes give you powers.'); } else if (this.t - L.gotAt > 0.7) { L.hold = 'item'; this.setCue('item'); this.caption('Tap Dash for a speed boost.'); return 0; } }
    const a = this.course.actions.find(q => !q.taught);
    if (a) { const d = a.edge - m.x, word = a.kind === 'jump' ? 'Tap Jump to clear the log.' : 'Tap Slide to go underneath.';
      if (d <= 0) { a.taught = true; L.block = false; const doing = a.kind === 'jump' ? !m.ground || m.buffer > 0 : m.slide > 0; if (!doing) { L.hold = a.kind; this.setCue(a.kind); this.caption(word); return 0; } L.done[a.kind] = L.done[a.kind] || 'completed'; this.caption(''); }
      else if (d < RUSH.speed * 1.6) { this.caption(word); return dt * Math.max(0.35, d / (RUSH.speed * 1.6)); } }
    else if (!m.item && L.done.item && this.capWas !== 'Reach the gate to restore the island.') this.caption('Reach the gate to win back the peach.');
    return dt;
  }
  tick(dt) {
    if (this.opts.teach && !this.opts.auto) { dt = this.lesson(dt); if (!dt) return; }
    if (this.live && this.live.hold) { this.live.held += dt; if (!this.live.link.open || this.live.held > 25) this.live.hold = false; else { this.msg = { text: 'WAITING FOR ' + this.live.rm.name.toUpperCase(), color: '#FFF5DF', until: this.t + 0.3 }; return; } this.msg = null; } // nobody starts until both screens are on the start line
    if (this.intro > 0) { this.intro -= dt; return; }
    this.t += dt;
    if (this.count > 0) { const b = Math.ceil(this.count); this.count -= dt / 0.6; if (Math.ceil(this.count) !== b && this.count > 0) sfx.tap(); if (this.count <= 0) { sfx.ready(); if (this.goAt > this.t) this.goAt = this.t; } return; }
    if (this.ended) { for (const r of this.racers) if (r.net) this.netMove(r, dt); else this.move(r, dt); return; }
    if (!this.musicOn && !this.opts.auto) { this.musicOn = true; startMusic(this.courseId); }
    if (this.rival && !this.saidRival && this.t - this.goAt > 0.6) { this.saidRival = true; this.quipAt = -9; this.rivalSay('you'); if (this.quip) { this.quip.hello = true; this.quip.until = this.t + 2.4; } }
    if (!this.crowd && this.me.x > this.course.len - RUSH.quietEndH * H) { this.crowd = true; sfx.crowd(); }
    const before = this.places();
    for (const r of this.racers) { if (r.net) { this.netMove(r, dt); continue; } if (!r.human || this.opts.auto) this.think(r, this.opts.teach && !r.human); this.move(r, dt); }
    if (this.live) this.netSend(dt);
    if (!this.me.done && this.splits.length < SPLITS - 1 && this.me.x >= this.course.len * (this.splits.length + 1) / SPLITS) this.splits.push(+(this.t - this.goAt).toFixed(2));
    if (!this.opts.teach && this.racers.length > 1 && !this.me.done) { const pl = this.places().indexOf(this.me); // every place gained is called out
      if (this.lastPl !== undefined && pl < this.lastPl && this.t - this.goAt > 2 && this.t - (this.callAt || -9) > 1.5) { this.callAt = this.t; this.say(['1ST!', '2ND!', '3RD!'][pl] || '', '#D6A447'); sfx.reaction(); buzz(15); }
      else if (this.lastPl !== undefined && pl > this.lastPl && this.t - this.goAt > 2) { this.shake = Math.max(this.shake, 0.08); }
      this.lastPl = pl;
      if (!this.stretchSaid && this.me.x > this.course.len - RUSH.quietEndH * H) { this.stretchSaid = true; this.say('FINAL STRETCH!', '#FFF5DF'); sfx.ready(); } }
    if (this.shake > 0) { this.shake -= dt; const calm = this.app.state.settings.reduceMotion, amp = Math.max(0, this.shake) / 0.2 * 7, j = () => ((this.rng2 = ((this.rng2 || 7) * 16807) % 2147483647) / 2147483647 - 0.5) * amp; this.canvas.style.transform = calm || this.shake <= 0 ? '' : `translate(${j().toFixed(1)}px,${j().toFixed(1)}px)`; }
    if (this.fix.fireAt && this.t >= this.fix.fireAt) { this.fix.fireAt = 0; const m = this.me; this.shots.push({ x: m.x - 5.2 * H, y: 20, vx: this.speed(m) + RUSH.fireSpeed, t: 0, from: { name: 'The course', st: { hits: 0 }, meter: 0 } }); this.say('FIREBALL BEHIND YOU!', '#B94432'); sfx.nope(); }
    for (const s of this.shots) {
      if (s.gone) continue;
      if (s.seek) { const o = s.seek; s.t += dt; if (o.done || s.t > 9) { s.gone = true; if (s.from.human && !this.ended) this.say('STORM WHEEL FADED', '#FFF5DF'); continue; }
        s.x = Math.min(o.x - 8, s.x + (Math.max(this.speed(o), RUSH.speed) + RUSH.fireSpeed) * dt); s.y += (o.y + 26 - s.y) * Math.min(1, dt * 9);
        if (s.x >= o.x - 9) { if (!o.net && !this.open(o) && !(o.shield > 0 || o.bun)) continue; // the target is untouchable for a moment: the wheel stays on its heels and waits
          s.gone = true; if (this.hit(o, 'burn', RUSH.stun.burn, true, s.from) && !o.net) this.fxp.burst(this.sx(o.x), this.sy(o.y + 26, o.x), '#8A5BD6', 16, 1.6); }
        continue; }
      s.t += dt; s.x += s.vx * dt; s.y = s.big ? 34 : Math.abs(Math.sin(s.t * 9)) * 44 + 8;
      if (s.big) for (const t of this.traps) if (!t.gone && Math.abs(t.x - s.x) < 30) t.gone = true; // the great fireball clears traps as it rolls
      for (const o of this.racers) if (o !== s.from && !o.done && !s.big && s.x > o.x + 26 && !(s.passed || (s.passed = new Set())).has(o)) { s.passed.add(o); if (!o.ground && o.y > 30 && this.open(o) && !(o.shield > 0 || o.bun)) { this.evade(o); if (s.from.human && !o.human) this.say(o.name.toUpperCase() + ' JUMPED IT', '#FFF5DF'); } } // it went under a racer who jumped it
      for (const o of this.racers) if (o !== s.from && !o.done && Math.abs(o.x - s.x) < (s.big ? 34 : 22) && Math.abs(o.y + 26 - s.y) < (s.big ? 70 : 62)) { // a small hop does not clear it: only a full jump does
        if (!s.big && !this.open(o) && !(o.shield > 0 || o.bun)) continue;
        if (s.big) { if (s.struck.has(o)) continue; s.struck.add(o); } else s.gone = true;
        if (o.ult > 0 && o.ultKind === 'scarletTempest') { this.ring(o, '#C8322B'); s.gone = true; continue; } // Saint's wind turns it aside
        if (this.hit(o, s.big ? 'boom' : 'burn', s.big ? RUSH.stun.boom : RUSH.stun.burn, true, s.from)) this.fxp.burst(this.sx(s.x), this.sy(s.y, s.x), '#F0762B', 14, 1.5);
      }
      if (s.t > (s.big ? 3.2 : 5)) s.gone = true;
    }
    // overtakes: Spirit for the passer (each pair at most once every six seconds, so it cannot be farmed); Oni takes being passed personally
    const after = this.places();
    for (const r of this.racers) if (after.indexOf(r) < before.indexOf(r) && !r.done) for (const o of this.racers) if (o !== r && before.indexOf(o) < before.indexOf(r) && after.indexOf(o) > after.indexOf(r)) {
      if (o.id === 'oni') o.mood = 4;
      if (this.rival && this.t - this.goAt > 2) { if (r === this.me && o === this.rival) { this.rv.passes++; this.rivalSay('passed'); } else if (r === this.rival && o === this.me) { this.rv.lost++; this.rivalSay('pass'); } }
      if (this.t - (r.passAt[o.key] || -9) < 6) continue; r.passAt[o.key] = this.t; r.meter = Math.min(100, r.meter + RUSH.meter.pass); r.st.passes++; if (r.human) sfx.match(4);
    }
    if (!this.stretch && this.me.x > this.course.len * 0.85) { this.stretch = true; this.say('FINAL STRETCH!', '#D6A447'); sfx.ready(); }
    const others = this.racers.filter(r => !r.human);
    if (this.live && this.me.done && !this.live.rm.done && !this.live.rm.left && this.live.link.open && this.t - this.me.done < 15) { if (!this.live.waitSaid) { this.live.waitSaid = true; this.msg = { text: 'WAITING FOR ' + this.live.rm.name.toUpperCase(), color: '#FFF5DF', until: this.t + 15 }; } } // both times are needed to name the winner
    else if (this.me.done || (others.length && others.every(r => r.done) && this.t - Math.max(...others.map(r => r.done)) > RUSH.graceSecs)) { if (this.live && this.msg && this.live.waitSaid) this.msg = null; this.finish(); }
    if (this.t % 0.1 < dt) this.hud();
  }

  finish() {
    if (this.opts.teach && !this.finSaid) { this.finSaid = true; this.say('FIRST ISLAND RESTORED!', '#F3D34A'); }
    if (this.ended) return; this.ended = true; this.shake = 0; this.canvas.style.transform = ''; stopMusic();
    // the player's race is over; the rest of the pack is run out quickly under the same rules, so every place and time is real
    for (let n = 0; this.me.done && this.racers.some(q => !q.done) && n < 120 * 45; n++) { this.t += STEP; for (const q of this.racers) if (!q.done) { this.think(q); this.move(q, STEP); } }
    const s = this.app.state, order = this.places(), place = order.indexOf(this.me), won = place === 0, teach = !!this.opts.teach, test = this.opts.solo || this.opts.noItems || this.opts.auto || teach, me = this.me, R = s.race, D = DIFFICULTY[this.diff];
    this.order = order; this.endAt = performance.now(); $('screen-run').classList.add('is-ended');
    // by place 30 / 24 / 20 / 16 (times the difficulty), plus at most 10 for pickups: crystals gathered and boxes met with a full slot
    const bonus = Math.min(RUSH.crystalBonusMax, Math.floor(this.gems / 12) + RUSH.fullBoxPay * me.st.full), reward = Math.round(RUSH.rewards[Math.min(RUSH.rewards.length - 1, place)] * D.mult) + bonus;
    const lvl = this.level, goal = lvl === 1 ? !!me.st.used.dash : lvl === 2 ? me.st.blocks > 0 : lvl === 3 ? me.st.passes > 0 || won : lvl === 4 ? me.roof > 0 : lvl === 5 ? me.st.boxes >= 4 : lvl === 6 ? (me.st.skips || 0) > 0 : lvl === 7 ? me.st.hits >= 2 : lvl === 8 ? me.st.blocks >= 2 : lvl === 9 ? place <= 1 : lvl === 10 ? (me.st.knocked + me.st.trips) === 0 : roadAt(lvl) && roadAt(lvl).test ? !!roadAt(lvl).test(me) : false, def = roadAt(lvl); // Level 3: leading from start to finish counts as holding first
    let newBest = false, firstFinish = false, gotSeed = 0, sample = false;
    const seen = R.receipts.includes(this.raceId); const heldBefore = { ...(R.stars[teach ? 1 : lvl] || {}) };
    if (!this.paid && !seen && (!test || teach) && !this.opts.practice) { // one settlement per race, kept as a receipt: crystals, seed, level, stars and the snack are saved together
      this.paid = true; R.receipts.push(this.raceId); if (R.receipts.length > 40) R.receipts.shift();
      if (teach) { if ((R.level || 0) < 1) { R.level = 1; firstFinish = true; s.inv.seed++; gotSeed = 1; } R.taught = true; const st = R.stars[1] || {}; R.stars[1] = { f: 1, g: st.g || (goal ? 1 : 0), w: st.w || (won ? 1 : 0) }; R.lessons = { ...(R.lessons || {}), ...Object.fromEntries(Object.entries(this.les.done).filter(([, v]) => v)) }; }
      else {
        s.inv.crystal += reward; s.inv.seed++; gotSeed = 1;
        if (def && !def.soon && lvl <= BUILT_LEVELS && !this.freeRun && (!def.gen || this.gen)) { if ((R.level || 0) < lvl) { R.level = lvl; firstFinish = true; if (def.pay) { s.inv.crystal += def.pay.crystals || 0; if (def.pay.title) { (R.titles = R.titles || {})[def.pay.title] = 1; if (!R.title) R.title = def.pay.title; } } } const st = R.stars[lvl] || {}; R.stars[lvl] = { f: 1, g: st.g || (goal ? 1 : 0), w: st.w || (won ? 1 : 0) }; }
        if (firstFinish && lvl === 3) { s.buildings.kitchen = Math.max(1, s.buildings.kitchen || 0); if (!R.sample && !s.meals.bun && s.inv.cloud < 2) { R.sample = true; s.inv.cloud += 2; sample = true; } } // never planted: enough wheat for one bun, once
        if (this.snack) { (R.steps = R.steps || {}).snackRace = 1; s.meals[this.snack] = Math.max(0, s.meals[this.snack] - 1); if (!s.meals[this.snack]) R.snack = null; } // the snack is settled once, at the finish; an abandoned race keeps it
        R.races++; if (won) R.wins++; R.boxes += me.st.boxes; R.dodges += me.st.dodges; R.hits += me.st.hits;
        for (const id of ['saint', 'kuku']) { const o = this.racers.find(q => q.id === id); if (o && order.indexOf(me) < order.indexOf(o)) R.ahead[id] = (R.ahead[id] || 0) + 1; }
        if (firstFinish && lvl === 6) R.trails.ember = 1;
        if (firstFinish && lvl === 10) { R.skins = R.skins || {}; for (const id of Object.keys(RACERS)) { const sk = (SKINS[id] || []).find(x => x.wins); if (sk) (R.skins[id] = R.skins[id] || {})[sk.id] = 1; } }
        if (me.done && !this.gen && this.splits.length === SPLITS - 1) { const code = encodeRun({ course: this.courseId, racer: me.id, skin: (R.skin || {})[me.id], name: R.name || 'Friend', splits: [...this.splits, +me.done.toFixed(2)] }); if (code) R.myCode = code; this.myCode = code; }
        if (won) { R.winsBy = R.winsBy || {}; R.winsBy[me.id] = (R.winsBy[me.id] || 0) + 1; } this.newSkins = claimSkins(R);
        const cid = this.runKey; this.pb = me.done ? { prev: bestOn(R, cid), t: +me.done.toFixed(2) } : null; if (me.done) recordRun(R, cid, me.done, me.id); if (me.done && this.splits.length === SPLITS - 1 && (!this.pb.prev || this.pb.t < this.pb.prev)) (R.pbRun = R.pbRun || {})[cid] = { racer: me.id, skin: (R.skin || {})[me.id], splits: [...this.splits, +me.done.toFixed(2)] }; // your fastest run on this course, kept to race against
        if (me.done && (!R.best[cid] || me.done < R.best[cid])) { newBest = !!R.best[cid]; R.best[cid] = +me.done.toFixed(1); }
        if (won) { s.rivalry.wins++; this.app.tut.emit('DUEL_WON'); if (!s.rivalry.art) s.rivalry.art = true; } else s.rivalry.losses++;
        s.rivalry.rushTaught = true; this.unlocks = claimUnlocks(R);
      }
      const starGot = claimStarRewards(R, s.inv), xp = raceXp(place, me.st.stars, me.st.flow), passGot = addPassXp(s, xp), misGot = me.done ? missionRace(s, { place, stars: me.st.stars || 0, boxes: me.st.boxes || 0, dodges: me.st.dodges || 0, zips: me.st.zips || 0, evades: me.st.evades || 0, hits: me.st.hits || 0, flow: me.st.flow || 0, skips: me.st.skips || 0, trips: me.st.trips || 0, blocks: me.st.blocks || 0, items: Object.values(me.st.used || {}).reduce((q, v) => q + v, 0), best: !!(this.pb && this.pb.prev && this.pb.t < this.pb.prev) }) : null, huntGot = me.done ? huntAdd(s, this.lettersGot, this.app.today()) : null; if (s.daily) { s.daily.races = (s.daily.races || 0) + 1; s.daily.stars = (s.daily.stars || 0) + (me.st.stars || 0); }
      this.app.save(); this.settled = { lvl, firstFinish, gotSeed, sample, goal, reward, held: heldBefore, starGot, xp, passGot, misGot, huntGot };
    }
    const S = this.settled || { lvl, goal, reward: 0 };
    for (const r of this.racers) { if (!r.done) r.done = 0; const a = r.actor; a.clip = order[0] === r ? 'cheer' : 'defeat'; a.clipAt = performance.now(); a.rest = a.clip; r.stun = 0; }
    won ? sfx.win() : sfx.lose();
    const nth = ['1st', '2nd', '3rd', '4th'], secs = v => (v ? v.toFixed(1) + ' s' : '—');
    // what the player is told is only what was measured: the real margin, and the route the winner really took
    const first = order[0]; let note = '';
    if (!teach && !won && first.done && me.done) { note = `${first.name} beat you by ${(me.done - first.done).toFixed(2)} s.`; if (first.roof && !me.roof) note += ' Try the roof where the gold trail rises.'; else if (!first.roof && me.roof) note += ' The canal was quicker for them this time.'; }
    else if (!teach && won) note = newBest ? 'A new personal best.' : !me.roof ? 'You have not tried the roof yet.' : '';
    if (!this.memoed && !test) { this.memoed = true; R.memory = R.memory || {}; if (!won && first.done && me.done) R.memory.last = { id: first.id, by: +(me.done - first.done).toFixed(2), roof: !!first.roof && !me.roof }; else R.memory.last = null; this.app.save(); }
    if (this.rival && !teach && me.done) { const v = this.rival, d = v.done ? v.done - me.done : 0, beat = order.indexOf(me) < order.indexOf(v); let rn = v.done ? (beat ? `You beat your rival ${v.name} by ${Math.abs(d).toFixed(2)} s.` : `Your rival ${v.name} beat you by ${Math.abs(d).toFixed(2)} s.`) : `You finished ahead of your rival ${v.name}.`; if (this.rv.passes) rn += ` You passed ${v.name} ${this.rv.passes === 1 ? 'once' : this.rv.passes + ' times'}.`; rn += ` ${v.name}: “${QUIPS[v.id][beat ? 'lose' : 'win']}”`; if (first === v) note = note.replace(/^.*? beat you by [\d.]+ s\.\s?/, ''); note = rn + ' ' + note; }
    if (this.live && !teach) { const v = this.live.rm; note = v.done && me.done ? (me.done < v.done ? `You beat ${v.name} by ${(v.done - me.done).toFixed(2)} s.` : `${v.name} beat you by ${(me.done - v.done).toFixed(2)} s.`) : v.left ? `${v.name} left before the finish.` : me.done ? `${v.name} did not finish in time.` : `${v.name} finished first.`; }
    if (this.ghost && !this.ghost.self && me.done) { const d = me.done - this.ghost.time; note = (d < 0 ? `You beat ${this.ghost.name}'s recorded run by ${(-d).toFixed(2)} s. ` : `${this.ghost.name}'s recorded run beat you by ${d.toFixed(2)} s. `) + note; }
    if (!this.logged && !this.opts.auto && me.done) { this.logged = true; logEvent('race_end', { course: this.courseId, level: this.level, place: place + 1, secs: +me.done.toFixed(2), pb: !!(this.pb && this.pb.prev && this.pb.t < this.pb.prev), trips: me.st.trips || 0, knocked: me.st.knocked || 0, dealt: me.st.hits || 0, blocks: me.st.blocks || 0, evades: me.st.evades || 0, items: Object.values(me.st.used || {}).reduce((q, v) => q + v, 0), flow: me.st.flow || 0, stars: me.st.stars || 0, teach }); }
    this.rematch = null; if (this.rival && !teach && me.done && this.rival.done && order.indexOf(me) > order.indexOf(this.rival) && me.done - this.rival.done < 1) this.rematch = { name: this.rival.name, by: +(me.done - this.rival.done).toFixed(2) };
    if (this.pb && !teach && !test) { const cn = this.gen ? 'Level ' + this.level : courseOf(this.courseId).name; note = note.replace(/\s*A new personal best\.?/i, ''); if (this.pb.prev && this.pb.t < this.pb.prev) note = `New best on ${cn}: ${clock(this.pb.t)}, ${(this.pb.prev - this.pb.t).toFixed(2)} s faster. ` + note; else if (!this.pb.prev) note = `First time on ${cn}: ${clock(this.pb.t)}. ` + note; else note = `${cn}: ${clock(this.pb.t)}. Your best is ${clock(this.pb.prev)}. ` + note; }
    $('run-share').hidden = teach || !this.myCode; $('run-code').hidden = teach || !this.myCode; if (this.myCode) { $('run-code-t').textContent = this.myCode; $('run-code-copy').textContent = 'Copy'; }
    if (this.newSkins && this.newSkins.length) note = `New skin: ${this.newSkins.join(', ')}. ` + note;
    if (me.bunBlocked) note = `Your bun blocked ${me.bunBlocked === 'The course' ? 'a fireball' : me.bunBlocked + "'s hit"}. ` + note;
    const nextN = playLevel(R), nextDef = nextN ? roadAt(nextN) : null, stars = def && lvl <= BUILT_LEVELS ? starsOf(R, lvl) : 0;
    let road = '';
    if (teach) road = this.opts.practice ? 'Practice only. Nothing was spent or earned.' : 'That is the game: win races to earn crystals and seeds. Seeds grow power-ups in your garden.';
    else if (def && lvl <= BUILT_LEVELS) road = (S.firstFinish ? `${def.reward}: ${def.opens}` : '') + (S.sample ? (S.firstFinish ? ' · ' : '') + 'Kuku left 2 Cloud Wheat in the pantry' : '');
    const awardLvl = teach ? 1 : lvl, aDef = roadAt(awardLvl), now_ = R.stars[awardLvl] || {}, held = S.held || now_;
    const awards = aDef && awardLvl <= BUILT_LEVELS && !this.freeRun ? [['f', 'Finished the race', 'Reach the gate'], ['g', aDef.did || aDef.goal, aDef.goal], ['w', 'Finished first', 'Finish first on a replay']].map(([k, done, todo]) => `<li class="${now_[k] ? 'is-on' : ''}"><i class="aw-star" aria-hidden="true">${now_[k] ? '★' : '☆'}</i><span>${now_[k] ? done : todo}</span><em>${now_[k] ? (held[k] ? 'Kept' : 'New') : 'Not yet'}</em></li>`).join('') : '';
    const haveN = aDef ? starsOf(R, awardLvl) : 0, openMsg = S.firstFinish && nextN ? ` • Level ${nextN} open` : '';
    const nc = nextN ? null : freeCourse(R), nb = nc ? bestOn(R, nc) : 0, left = nextN ? null : starsLeft(R);
    const ahead = nextN ? `Next: Level ${nextN} · ${courseOf(nextDef.course).name} · earn ${nextDef.reward.charAt(0).toLowerCase() + nextDef.reward.slice(1)}` : `Next: ${courseOf(nc).name} · ${nb ? 'beat your best ' + clock(nb) : 'set your first time'}` + (left ? `</b><button class="res-replay" data-replay="${left.n}">${left.miss.length} star${left.miss.length === 1 ? '' : 's'} left on Level ${left.n} · Replay</button><b>` : '');
    let brief = ''; if (!teach) { const rv = this.rival, t = me.done ? clock(me.done) : ''; const d = (a, b) => Math.abs(a - b).toFixed(2); brief = won ? (this.pb && this.pb.prev && this.pb.t < this.pb.prev ? 'New best time!' : 'You won!') : rv && rv.done && me.done ? (order.indexOf(me) < order.indexOf(rv) ? `You beat ${rv.name} by ${d(rv.done, me.done)} s` : `${rv.name} beat you by ${d(me.done, rv.done)} s`) : first.done && me.done ? `${first.name} won by ${d(me.done, first.done)} s` : ''; brief = [t, brief].filter(Boolean).join(' · '); }
    $('run-res-line').textContent = teach ? road : brief; $('run-res-note').textContent = teach ? '' : note;
    const nx = nextStarReward(R), starLine = (S.starGot && S.starGot.length ? `<li class="aw-got">${totalStars(R)} stars • You earned ${S.starGot.join(' and ')}!</li>` : '') + (nx ? `<li class="aw-next">${nx.need} more star${nx.need === 1 ? '' : 's'} for ${nx.name}</li>` : '');
    $('run-res-awards').innerHTML = awards ? `<li class="aw-head"><b>${haveN}/3 stars${openMsg}</b></li>` + awards + starLine : ''; $('run-res-awards').hidden = !awards;
    const pa = passAt(R), mi = missionAt(R);
    const earned = [S.passGot && S.passGot.length ? `Pass reward: ${S.passGot.join(', ')}` : '', S.misGot ? `Mission set ${S.misGot.rank} done · +${S.misGot.pay} crystals${S.misGot.title ? ` · title “${S.misGot.title}”` : ''}` : '', S.huntGot && S.huntGot.done ? `Word found: ${S.huntGot.word} · +${S.huntGot.pay} crystals` : ''].filter(Boolean).map(t => `<span class="res-pass"><b>${t}</b></span>`).join('');
    const progress = [S.xp ? `Spirit Pass: tier ${pa.tier}${pa.next ? `, ${PASS_STEP - pa.into} XP to ${passName(pa.next)}` : ', complete'}` : '', mi.set && !teach ? 'Missions: ' + mi.tasks.map(t => `${t.text} ${t.have}/${t.n}`).join(' · ') : '', S.huntGot && !S.huntGot.done ? 'Word hunt: ' + S.huntGot.word.split('').map((ch, i) => i < S.huntGot.got ? ch : '_').join(' ') : ''].filter(Boolean);
    $('run-res-progress').innerHTML = progress.map(t => `<p>${t}</p>`).join('');
    const passLine = earned, misLine = '', huntLine = '';
    $('run-res-road').innerHTML = passLine + misLine + huntLine + (teach ? (S.gotSeed ? '<span>+1 Cloud Wheat seed • Grow wheat for a shield bun.</span>' : '') : `${road ? `<span class="res-pass"><b>Unlocked: ${road.split(':')[0].split(' · ')[0]}</b></span>` : ''}<b>${ahead}</b>`); if (road && !teach) $('run-res-note').textContent = (note + ' ' + road).trim();
    $('run-result').classList.toggle('is-teach', teach); $('run-again').textContent = teach || (S.firstFinish && nextN) ? 'Next Race' : this.rematch ? `Rematch ${this.rematch.name} · lost by ${this.rematch.by.toFixed(2)} s` : nextN ? 'Retry' : 'Next Race'; if (this.rematch && (teach || (S.firstFinish && nextN))) this.rematch = null; $('run-home2').textContent = teach && S.gotSeed ? 'Plant wheat' : 'Garden';
    if (this.live) $('run-again').textContent = this.live.link.open ? 'Rematch ' + this.live.rm.name : 'Race again';
    this.resPlace = place; this.resWon = won;
    $('run-res-title').textContent = teach ? `${nth[place]} place • Peach won back` : won ? 'You win!' : nth[place] + ' place';
    if (teach) { this.caption(''); this.setCue(null); }
    { const t0 = order[0].done; $('run-res-list').innerHTML = order.map((r, i) => `<li class="${r.human ? 'is-me' : ''}" style="--i:${i}"><b>${i + 1}<small>${['st', 'nd', 'rd', 'th'][i]}</small></b><i style="background-image:url(assets/r_${r.id}_${RACERS[r.id].anim.face[0]}.webp)"></i><span>${r.human ? (this.app.state.race.name || r.name) : r.name}<small>${r.human ? 'YOU · ' + RACERS[r.id].name : (r.net ? 'LIVE' : 'CPU')}</small></span><em>${r.done ? (i && t0 ? '+' + (r.done - t0).toFixed(1) + ' s' : clock(r.done)) : '—'}</em></li>`).join(''); } // the scoreboard: big place, face, name, time or gap
    $('run-res-reward').innerHTML = teach ? '' : `<b class="rw rw--c">+${S.reward || reward}<small>crystals</small></b><b class="rw rw--s">+1<small>seed</small></b>` + (S.xp ? `<b class="rw rw--x">+${S.xp}<small>pass XP</small></b>` : '');
    $('run-res-stats').innerHTML = [['Time', secs(me.done)], ['Best', secs(R.best[this.runKey]) + (newBest ? ' · new' : '')], ['Spirit Stars', me.st.stars || 0], ['Best flow', '×' + (me.st.flow || 0)], ['Opponents hit', me.st.hits], ['Obstacles avoided', me.st.dodges]].map(([k, v]) => `<span><small>${k}</small><b>${v}</b></span>`).join('');
    this.app.lobby.progress($('run-res-unlock'));
    setTimeout(() => { if (this.app.screen !== 'run' || !this.ended) return; const show = () => { $('run-result').hidden = false; this.moments(); }; if (this.unlocks.length) this.app.lobby.celebrate(this.unlocks, show); else show(); }, 2600); // the podium first, then the card
    this.hud();
  }

  hud() {
    const put = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
    const m = this.me, nth = ['1st', '2nd', '3rd', '4th'], place = this.places().indexOf(m);
    put('run-place', nth[place]); if ($('run-place').dataset.p !== String(place)) $('run-place').dataset.p = place;
    const it = $('run-item'), rolling = m.rolling > 0, ids = Object.keys(POWERS), ru = $('run-rush');
    it.disabled = !m.item || rolling || this.ended; it.classList.toggle('is-ready', !!m.item && !rolling); it.classList.toggle('is-rolling', rolling);
    put('run-item-name', rolling ? POWERS[ids[Math.floor(this.t * 14) % ids.length]].name : m.item ? POWERS[m.item].name : 'Power-up'); it.classList.toggle('is-empty', !m.item && !rolling);
    const shown = rolling ? ids[Math.floor(this.t * 14) % ids.length] : m.item, ic = $('run-item-icon'); ic.hidden = !shown; if (shown && ic.dataset.id !== shown) { ic.dataset.id = shown; ic.style.background = `url(assets/ic_${shown}.webp) center / contain no-repeat`; }
    { const tt = Math.max(0, this.t - this.goAt), el = $('run-time'); if (!this.ended) el.textContent = this.goAt > this.t ? '0:00.0' : Math.floor(tt / 60) + ':' + (tt % 60).toFixed(1).padStart(4, '0'); } const dv = $('run-dive'); if (dv.dataset.air !== String(!m.ground)) { dv.dataset.air = String(!m.ground); $('run-dive-label').textContent = m.ground ? 'Slide' : 'Dive'; }
    it.classList.toggle('is-held', !!m.item && !rolling && !this.canAttack(m.item)); ru.hidden = m.ults >= RUSH.ultMax; ru.dataset.left = RUSH.ultMax - m.ults;
    put('run-item-verb', m.item ? POWERS[m.item].verb : ''); { const fam = m.item ? POWERS[m.item].fam : ''; if (it.dataset.fam !== fam) it.dataset.fam = fam; }
    const chip = m.bun ? 'Bun · blocks 1 hit' : m.skewer ? 'Skewer · longer Dash' : this.snack === 'jam' && this.t - this.goAt < 6 ? 'Jam · 33% Spirit' : ''; $('run-bun').hidden = !chip; if (chip) put('run-bun', chip);
    const tip = false; $('run-tip').hidden = !tip; if (tip) { $('run-tip').textContent = POWERS[m.item].verb + ' · ' + POWERS[m.item].tip; $('run-tip').dataset.fam = POWERS[m.item].fam; }
    const fire = this.shots.find(q => !q.gone && q.from !== m && q.x < m.x && m.x - q.x < 5 * H && (!q.seek || q.seek === m)), zap = m.warn > 0, canBlock = m.item === 'bell' || m.shield > 0 || m.bun, wtxt = this.ended ? '' : fire ? (m.shield > 0 || m.bun ? (fire.seek ? 'Storm Wheel · your shield has it' : 'Fireball behind · your shield has it') : (fire.seek ? 'Storm Wheel on your heels' + (m.item === 'bell' ? ' · BLOCK' : '') : 'Fireball behind · JUMP' + (m.item === 'bell' ? ' or BLOCK' : ''))) : zap ? (m.shield > 0 || m.bun ? 'Lightning · your shield has it' : m.item === 'bell' ? 'Lightning · SLIDE or BLOCK' : 'Lightning · SLIDE') : '';
    $('run-warn').hidden = !wtxt; if (wtxt) put('run-warn', wtxt); if (!this.opts.teach) { $('run-jump').classList.toggle('is-cue', !!fire && !(m.shield > 0 || m.bun)); $('run-dive').classList.toggle('is-cue', zap && !fire && !(m.shield > 0 || m.bun)); if (this.level !== 2) it.classList.toggle('is-cue', (!!fire || zap) && m.item === 'bell'); } if (this.level === 2 && !this.opts.teach) it.classList.toggle('is-cue', m.item === 'bell' && !this.fix.fired);

    { const fill = Math.round(m.meter) + '%'; if (this.fillWas !== fill) { this.fillWas = fill; ru.style.setProperty('--fill', fill); } } ru.disabled = m.meter < 100 || this.ended; ru.classList.toggle('is-ready', m.meter >= 100);
  }

  // ---------- loop ----------
  frame(now) {
    if (!this.running) return;
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (dt > 0) this.fps += (1 / dt - this.fps) * 0.05;
    if (!this.paused) {
      this.rdt = dt; this.acc += dt; while (this.acc >= STEP) { this.tick(STEP); this.acc -= STEP; }
      this.fxp.update(dt * 1000);
      for (const l of [this.bolts, this.breaks, this.pops, this.fxs]) for (const b of l) b.t += dt; this.fxs = this.fxs.filter(f => f.t * 16 < f.a[2]);
      this.bolts = this.bolts.filter(b => b.t < 0.3); this.breaks = this.breaks.filter(b => b.t < 0.55); this.pops = this.pops.filter(b => b.t < 0.3);
      // camera: X follows your racer exactly; Y follows a smoothed line along the ground under you. Jumps, slides, hits, boosts and specials never move it.
      const m = this.me; this.camY += (this.ground(m.x) - this.camY) * (1 - Math.exp(-Math.min(dt, 0.05) / 0.16)); { const q = Math.max(0, Math.min(1, (this.intro || 0) / 0.6)); this.iz = q * q * (3 - 2 * q); } this.kd = this.k * (1 + 0.85 * this.iz); this.shX = 0; this.shY = 0; // only before the countdown: the race itself keeps one scale
      { const cnt = (this.intro > 0 || this.count > 0.3) && !this.opts.teach; if (cnt !== this.cntOn) { this.cntOn = cnt; $('screen-run').classList.toggle('is-count', cnt); } }
      if (m.rolling > 0 || String(!m.ground) !== $('run-dive').dataset.air) this.hud();
    }
    this.draw(now);
    requestAnimationFrame(n => this.frame(n));
  }

  sx(x) { return this.W * this.camX() + (x - this.me.x) * this.kd + (this.shX || 0); }
  sy(y, x) { return this.gy - (this.ground(x) + y - this.camY) * this.kd + (this.shY || 0); } // y = height above the ground at x
  // the player sits further left on narrow screens, so at least 1.2 s of road shows at full boost
  camX() { return (this.actL + (RUSH.camX + (0.4 - RUSH.camX) * (this.iz || 0)) * this.actW) / this.W; } // your racer stays 29% across the active picture
  // a Course-pack painting, standing on the ground at world x by its measured anchor
  prop(ctx, id, x, lift = 0, squashY = 1) {
    const a = RACE_ASSETS[id], im = art(a.image); if (!ready(im)) return; const s = a.renderScale * this.kd, cx = (a.cell % a.cols) * CELL, cy = Math.floor(a.cell / a.cols) * CELL;
    ctx.save(); ctx.translate(this.sx(x), this.sy(lift, x)); ctx.scale(1, squashY); ctx.drawImage(im, cx, cy, CELL, CELL, -a.anchorX * s, -a.anchorY * s, CELL * s, CELL * s); ctx.restore();
  }

  draw(now) {
    if (!this.W || !this.kd) { this.layout(); if (!this.W || !this.kd) return; } // never draw before the canvas has a size
    const ctx = this.ctx, W = this.W, Hh = this.H, k = this.kd, me = this.me, c = this.course, calm = this.app.state.settings.reduceMotion;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.clearRect(0, 0, W, Hh);
    const gy = this.gy, cam = me.x * k, x0 = me.x - W * this.camX() / k - 60, x1 = x0 + W / k + 120, vis = (x, pad = 120) => x > x0 - pad && x < x1 + pad;
    // ----- SCENERY: sky, then three painted strips at 5 / 15 / 30 % speed, washed so they stay behind the action -----
    const g = ctx.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, this.theme.sky[0]); g.addColorStop(1, this.theme.sky[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hh);
    const lw = 1040 * this.k, strip = (name, base, speed, alpha) => { const off = ((cam * speed) % lw + lw) % lw; for (let cx = lw / 2 - off; cx - lw / 2 < W; cx += lw) drawLayer(ctx, name, cx, base, lw, alpha); };
    const hd = this.theme.hd, hdOn = hd && ready(art('hd_' + hd + '_far')) && ready(art('hd_' + hd + '_mid')) && ready(art('hd_' + hd + '_near')), hdGround = hdOn && ready(art('hd_' + hd + '_ground'));
    if (hdOn) { // the HD paintings: three strips at 4 / 13 / 28 % speed, each tile as wide as its own painting needs
      const sk = this.tall ? this.k * 1.55 : this.k * 0.58, wide = (name, base, width, speed, alpha) => { const w = width * sk, off = ((cam * speed) % w + w) % w; for (let cx = w / 2 - off; cx - w / 2 < W; cx += w) drawLayer(ctx, name, cx, base, w + 1, alpha); };
      wide('hd_' + hd + '_far', gy - 96 * sk, 2100, 0.05, 0.9); wide('hd_' + hd + '_mid', gy + 4 * sk, 1900, 0.18, 0.95);
      ctx.fillStyle = this.theme.wash.replace(/[\d.]+\)$/, this.tall ? '.3)' : '.5)'); ctx.fillRect(0, 0, W, Hh); wide('hd_' + hd + '_near', gy + 10 * sk, 1500, 0.4, this.tall ? 0.9 : 0.7);
      const haze = ctx.createLinearGradient(0, gy - 150 * this.k, 0, gy); haze.addColorStop(0, this.theme.wash.replace(/[\d.]+\)$/, '0)')); haze.addColorStop(1, this.theme.wash.replace(/[\d.]+\)$/, '.42)')); ctx.fillStyle = haze; ctx.fillRect(0, gy - 150 * this.k, W, 150 * this.k); // a soft haze over the lane so racers, stars and obstacles stand out
    } else {
      const L = this.theme.layers; strip(L[0], gy - 124 * this.k, 0.05, 0.75); strip(L[1], gy - 40 * this.k, 0.15, 0.8); strip(L[2], gy + 32 * this.k, 0.3, 0.85);
      ctx.fillStyle = this.theme.wash; ctx.fillRect(0, 0, W, Hh);
    }
    if (!calm && !this.ended && (me.dash > 0 || me.ult > 0 || me.carry > 0.2)) { ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3 * k; ctx.lineCap = 'round'; for (let i = 0; i < 9; i++) { const ph = (now * 0.0016 + i * 0.37) % 1, y = gy - (30 + ((i * 53) % 190)) * this.k, x = W * (1.1 - ph * 1.3), len = (60 + (i % 3) * 40) * k; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke(); } } // speed lines while boosting
    // ----- the rooftop deck's posts stand behind the road -----
    for (const p of c.plats) { if (p.x1 < x0 || p.x0 > x1) continue; ctx.fillStyle = '#8A6240'; for (let x = p.x0 + 50; x < p.x1; x += 200) { const px = this.sx(x); ctx.fillRect(px - 4 * k, this.sy(p.y, x), 8 * k, (p.y) * k + 4); } }
    // ----- SLIDE, back half: the tree's trunk stands behind the lane, pale, and never collides -----
    for (const gt of c.gates) { if (!vis(gt.x, 260)) continue; const tx = this.sx(gt.x + gt.len * 0.18), base = this.sy(0, gt.x), w = 34 * k; ctx.fillStyle = '#B79A7C'; ctx.beginPath(); ctx.moveTo(tx - w * 0.7, base + 6); ctx.quadraticCurveTo(tx - w * 0.2, base - 120 * k, tx - w * 0.45, -10); ctx.lineTo(tx + w * 0.45, -10); ctx.quadraticCurveTo(tx + w * 0.25, base - 120 * k, tx + w * 0.8, base + 6); ctx.closePath(); ctx.fill(); }
    // ----- GROUND: one continuous shape from ground(x): soil body, grass band on top, small details pinned to the world -----
    const stepW = 14, gx0 = Math.floor(x0 / stepW) * stepW, top = [];
    for (let x = gx0; x <= x1 + stepW; x += stepW) top.push([this.sx(x), this.sy(0, x)]);
    ctx.beginPath(); ctx.moveTo(top[0][0], Hh + 4); for (const [px, py] of top) ctx.lineTo(px, py); ctx.lineTo(top[top.length - 1][0], Hh + 4); ctx.closePath();
    const soil = ctx.createLinearGradient(0, gy - 40, 0, Hh); soil.addColorStop(0, '#C9A678'); soil.addColorStop(1, '#A9855C'); ctx.fillStyle = hdGround ? this.theme.soil : soil; ctx.fill();
    if (hdGround) { // the painted track: the tile is cut into thin slices so its grass lip follows every hill
      const gim = art('hd_' + hd + '_ground'), TW = Math.max(450, Math.min(150, (Hh - gy) / k) * gim.naturalWidth / gim.naturalHeight * 1.12), gh = TW * gim.naturalHeight / gim.naturalWidth, lip = this.theme.lip / gim.naturalHeight * gh, sl = 7, pxw = gim.naturalWidth / TW;
      for (let x = Math.floor(x0 / sl) * sl; x <= x1 + sl; x += sl) { const u = ((x % TW) + TW) % TW, a = this.sx(x), b = this.sx(x + sl); ctx.drawImage(gim, Math.min(gim.naturalWidth - sl * pxw, u * pxw), 0, sl * pxw, gim.naturalHeight, a, this.sy(lip, x + sl / 2), b - a + 0.7, gh * k); }
    } else {
    ctx.fillStyle = 'rgba(88,60,36,.18)'; for (let i = Math.floor(x0 / 64); i < x1 / 64; i++) { const hx = i * 64 + ((i * 37) % 41), d = 26 + ((i * 53) % 70); const px = this.sx(hx), py = this.sy(-d, hx); if (py < Hh) { ctx.beginPath(); ctx.ellipse(px, py, (5 + i % 4) * k, (3 + i % 3) * k, 0, 0, Math.PI * 2); ctx.fill(); } }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const edge = (dy, width, color) => { ctx.beginPath(); top.forEach(([px, py], i) => (i ? ctx.lineTo(px, py + dy) : ctx.moveTo(px, py + dy))); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); };
    edge(7 * k, 16 * k, '#5E8A4A'); edge(4 * k, 13 * k, '#86B565'); edge(0.5 * k, 4 * k, '#B4D68A'); edge(-1.5 * k, 2, 'rgba(56,37,29,.55)');
    for (let i = Math.floor(x0 / 110); i < x1 / 110; i++) { const tx = i * 110 + ((i * 29) % 60); if (c.waters.some(w => Math.abs(w.x - tx) < w.w / 2 + 10)) continue; const px = this.sx(tx), py = this.sy(0, tx); ctx.strokeStyle = '#4F7B3E'; ctx.lineWidth = 2.2 * k; ctx.beginPath(); for (const d of [-5, 0, 5]) { ctx.moveTo(px + d * k, py); ctx.lineTo(px + d * 1.7 * k, py - (6 + (i % 3) * 2) * k); } ctx.stroke(); if (i % 4 === 0) { ctx.fillStyle = '#F4C6D4'; ctx.beginPath(); ctx.arc(px + 14 * k, py - 3 * k, 2.6 * k, 0, Math.PI * 2); ctx.fill(); } }
    }
    // ----- WATER: fills the dip up to bank level -----
    for (const w of c.waters) { if (!vis(w.x, 200)) continue; const a = w.x - w.w / 2, b = w.x + w.w / 2, bankY = Math.max(this.sy(0, a), this.sy(0, b)) + 5 * k; ctx.beginPath(); ctx.moveTo(this.sx(a), bankY); for (let x = a; x <= b; x += 8) ctx.lineTo(this.sx(x), Math.max(bankY, this.sy(0, x) - 1)); ctx.lineTo(this.sx(b), bankY); ctx.closePath(); ctx.fillStyle = '#7CC3D9'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2 * k; for (let i = 0; i < 3; i++) { const rx = a + 24 + ((now * 0.012 + i * 47) % (w.w - 60)), ry = bankY + (5 + i * 5) * k; ctx.beginPath(); ctx.moveTo(this.sx(rx), ry); ctx.lineTo(this.sx(rx + 14), ry); ctx.stroke(); } ctx.strokeStyle = '#4E9AB3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(this.sx(a + 6), bankY); ctx.lineTo(this.sx(b - 6), bankY); ctx.stroke(); }
    // ----- PLATFORM: one flat wooden deck -----
    for (const p of c.plats) { if (p.x1 < x0 || p.x0 > x1) continue; const xa = this.sx(p.x0), xb = this.sx(p.x1), y = this.sy(p.y, p.x0); ctx.fillStyle = '#A9743F'; roundRect(ctx, xa, y, xb - xa, 13 * k, 5 * k); ctx.fill(); ctx.fillStyle = '#D0A06A'; roundRect(ctx, xa, y, xb - xa, 5 * k, 3 * k); ctx.fill(); ctx.strokeStyle = 'rgba(56,37,29,.8)'; ctx.lineWidth = 2; roundRect(ctx, xa, y, xb - xa, 13 * k, 5 * k); ctx.stroke(); ctx.strokeStyle = 'rgba(56,37,29,.25)'; for (let x = p.x0 + 40; x < p.x1; x += 40) { const px = this.sx(x); ctx.beginPath(); ctx.moveTo(px, y + 1); ctx.lineTo(px, y + 12 * k); ctx.stroke(); } }
    // ----- finish flag -----
    if (vis(c.len)) { const fx = this.sx(c.len), fy = this.sy(0, c.len); for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#FBF6EA' : INK; ctx.fillRect(fx + j * 9 * k, fy - (i + 1) * 13 * k, 9 * k, 13 * k); } }
    // ----- DIVE: a broad leaf lying on the downhill. Optional: land a dive on it for a burst. -----
    for (const p of c.pads) { if (p.x1 < x0 || p.x0 > x1) continue; const q = Math.max(0, 1 - (this.t - (p.hitAt || -9)) / 0.3), n = 4, s = 2.1 * H * k; for (let i = 0; i < n; i++) { const wx = p.x0 + (p.x1 - p.x0) * (i + 0.5) / n; ctx.save(); ctx.translate(this.sx(wx), this.sy(6, wx)); ctx.scale(1 + q * 0.12, 1 - q * 0.35); this.cell(ctx, 'cloud', 5 + (i % 3), 0, -s * 0.02, s); ctx.restore(); } }
    // ----- JUMP obstacles and the spring: painted, standing on the ground by their anchors -----
    for (const h of c.hurdles) if (vis(h.x)) this.prop(ctx, h.id, h.x);
    for (const s of c.springs) if (vis(s.x)) { const q = Math.max(0, 1 - (this.t - (s.squash || -9)) / 0.25); this.prop(ctx, 'spring', s.x, 0, 1 - q * 0.3); }
    for (const gu of c.gusts) { if (!vis(gu.x, 200)) continue; const took = gu.took[me.key], q = took ? (this.t - took) / 0.5 : 0; if (q >= 1) continue; const f = took ? 8 + Math.min(7, Math.floor(q * 8)) : 4 + Math.floor(now / 110 + gu.x) % 4; this.kcell(ctx, 'k_gust', f, this.sx(gu.x + (took ? q * 120 : 0)), this.sy(gu.y + (calm ? 0 : Math.sin(now * 0.004 + gu.x) * 6), gu.x), 2.6 * H * k, took ? 1 - q * 0.6 : 0.95); }
    // ----- COLLECT: crystals and boxes float and bob -----
    for (const L of c.letters) { if (L.got || !vis(L.x, 40)) continue; const lx = this.sx(L.x), ly = this.sy(L.y, L.x) + (calm ? 0 : Math.sin(now * 0.004 + L.x) * 3 * k), sz = 30 * k; ctx.fillStyle = '#FFF8E8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; roundRect(ctx, lx - sz / 2, ly - sz / 2, sz, sz, 7 * k); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.font = `700 ${Math.round(20 * k)}px Fredoka, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(L.ch, lx, ly + 1); ctx.textBaseline = 'alphabetic'; } // a letter tile for the word hunt (drawn in code, not painted art)
    for (const gm of c.gems) { if (gm.taken[me.key] || !vis(gm.x, 30)) continue; const big = gm.gold || gm.feather, py = this.sy(gm.y, gm.x) + (calm ? 0 : Math.sin(now * 0.005 + gm.x * 0.05) * 2.5 * k); if (ready(art('hd_star'))) this.kcell(ctx, 'hd_star', calm ? 0 : Math.floor(now / 95 + gm.x * 0.03) % 8, this.sx(gm.x), py, (big ? 58 : 42) * k); else this.kcell(ctx, 'ku_star', 0, this.sx(gm.x), py, (big ? 46 : 34) * k, 1, 1); }
    for (const p of this.pops) { const q = p.t / 0.3; ctx.globalAlpha = 1 - q; drawCell(ctx, 'extras', 120, 2, 0, this.sx(p.x), this.sy(p.y, p.x) - q * 18, 31 * k * (1 + q)); ctx.globalAlpha = 1; }
    for (const b of c.boxes) { if (b.taken[me.key] || !vis(b.x)) continue; const f = Math.floor(now / 110 + b.x) % 8; drawCell(ctx, 'r_box', CELL, f % 4, Math.floor(f / 4), this.sx(b.x), this.sy(b.y, b.x) + (calm ? 0 : Math.sin(now * 0.004 + b.x) * 4 * k), 64 * k); }
    for (const b of this.breaks) { const f = 8 + Math.min(7, Math.floor(b.t / 0.55 * 8)); drawCell(ctx, 'r_box', CELL, f % 4, Math.floor(f / 4), this.sx(b.x), this.sy(b.y, b.x), 64 * k); }
    for (const t of this.traps) { if (t.gone || !vis(t.x)) continue; const s = 1.5 * H * k; this.cell(ctx, t.kind, 4 + Math.floor(now / 110) % 8, this.sx(t.x), this.sy(0, t.x) - s * 0.2, s); }
    for (const s of this.shots) { if (!s.gone) this.cell(ctx, s.big ? 'inferno' : s.seek ? 'vortex' : 'fireball', 4 + Math.floor(now / 62) % 8, this.sx(s.x), this.sy(s.y, s.x), (s.big ? 3 : s.seek ? 1.5 : 1.7) * H * k); }
    if (!this.ended) { const lead = Math.max(...this.racers.map(q => q.x)), fxw = Math.min(c.len + 3 * H, lead + 7 * H), up = c.forks.some(f => fxw > f.x && fxw < f.x1) ? 3.6 : 2.5; this.fruitY = (this.fruitY || 2.5) + (up - (this.fruitY || 2.5)) * 0.04; const chased = lead === me.x && this.t - this.goAt > 3; if (vis(fxw)) this.kcell(ctx, 'k_bird', chased ? 8 + Math.floor(now / 100) % 4 : Math.floor(now / 90) % 8, this.sx(fxw), this.sy(this.fruitY * H + Math.sin(now * 0.004) * 8, fxw), 1.9 * H * k); }
    // ----- racers -----
    const ah = H * k;
    const zim = art('hd_zip'); if (ready(zim)) { for (const z of c.zips) if (vis(z.x)) { const zw = 150 * k, zh = zw / 4, f = calm ? 3 : Math.floor(now / 110) % 4; ctx.drawImage(zim, f * zim.naturalWidth / 4, 0, zim.naturalWidth / 4, zim.naturalHeight, this.sx(z.x) - zw / 2, this.sy(0, z.x) - zh * 0.62, zw, zh); } } else
    for (const z of c.zips) if (vis(z.x)) { const px = this.sx(z.x), py = this.sy(0, z.x) - 5 * k, ph = calm ? 0 : Math.floor(now / 110) % 3; ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; // three arrows painted on the road
      for (let i = 0; i < 3; i++) { const ox = px + (i - 1) * 19 * k; for (const [w, col] of [[7 * k, '#38251D'], [3.6 * k, i === ph ? '#FFF5DF' : '#F3D34A']]) { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(ox - 6 * k, py - 7 * k); ctx.lineTo(ox + 5 * k, py); ctx.lineTo(ox - 6 * k, py + 7 * k); ctx.stroke(); } } ctx.restore(); }
    if (this.ghost && !this.ended && this.count <= 0) { const gx = ghostAt(this.ghost, this.t - this.goAt) * c.len; if (vis(gx)) { const px = this.sx(gx), py = this.sy(0, gx); // a friend's recorded run: see-through, labelled, never in the way
      drawRacerCell(ctx, art, ready, this.ghost.racer, 'run', Math.floor(now / 80) % 8, px, py, ah, 0.5, this.ghost.skin);
      const tag = this.ghost.self ? `Your best · ${clock(this.ghost.time)}` : `${this.ghost.name} · recorded`; ctx.font = `800 ${12 * k + 4}px Nunito, Arial, sans-serif`; ctx.textAlign = 'center'; const tw = ctx.measureText(tag).width + 14; ctx.fillStyle = 'rgba(255,246,229,.9)'; roundRect(ctx, px - tw / 2, py - ah * 1.32 - 18, tw, 22, 11); ctx.fill(); ctx.fillStyle = INK; ctx.textBaseline = 'middle'; ctx.fillText(tag, px, py - ah * 1.32 - 6); } }
    for (const r of [...this.racers].sort((a, b) => a.human - b.human)) {
      if (!vis(r.x) || (this.ended && now - this.endAt > 300)) continue; const x = this.sx(r.x), fy = this.sy(r.y, r.x), a = r.actor, sliding = r.slide > 0 && r.ground;
      const lean = r.ground && !r.plat ? -Math.atan(this.slope(r.x)) * 0.8 : 0; // feet follow the slope
      if (r.ground) { ctx.fillStyle = 'rgba(56,37,29,.18)'; ctx.beginPath(); ctx.ellipse(x, fy + 2 * k, 24 * k, 5 * k, 0, 0, Math.PI * 2); ctx.fill(); }
      if (r.float > 0) this.cell(ctx, 'cloud', 4 + Math.floor(now / 125) % 8, x, fy + ah * 0.02, ah * 2.1);
      if (r.human && this.trail && !this.ended && r.stun <= 0) for (let i = 1; i <= 3; i++) this.cell(ctx, this.trail, 4 + (Math.floor(now / 90) + i * 2) % 8, x - i * ah * 0.5, fy - ah * 0.42, ah * (1.25 - i * 0.22), 0.55 - i * 0.13);
      { const ft = this.flowTier(r); if (ft && !this.ended && r.stun <= 0) { const wob = calm ? 1 : 1 + Math.sin(now * 0.02 + r.x) * 0.08; this.kcell(ctx, 'k_flow', 3 + ft, x - ah * 0.95, fy - ah * 0.32, ah * 1.25, 0.85); this.kcell(ctx, 'k_flow', ft - 1, x - ah * 0.5, fy - ah * (0.62 + 0.06 * ft), ah * (0.5 + 0.13 * ft) * wob); if (r.human) { ctx.font = `800 ${Math.round(13 * k + 3)}px Nunito, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#191714'; ctx.strokeText('×' + r.flow, x - ah * 0.5, fy - ah * 0.2); ctx.fillStyle = '#FFE9A8'; ctx.fillText('×' + r.flow, x - ah * 0.5, fy - ah * 0.2); } } }
      if (r.shield > 0 || r.bun) this.cell(ctx, 'shieldrear', 4 + Math.floor(now / 62) % 8, x, fy - ah * 0.5, ah * 2.3);
      if (this.flowTier(r) === 3 && r.stun <= 0 && !calm && ready(art('hd_topspeed'))) this.kcell(ctx, 'hd_topspeed', Math.floor(now / 70) % 8, x - ah * 0.15, fy - ah * 0.5, ah * 2.1, r.human ? 0.9 : 0.5);
      if (r.dash > 0 && r.ult <= 0 && ready(art('hd_wings'))) this.kcell(ctx, 'hd_wings', calm ? 0 : Math.floor(now / 60) % 8, x - ah * 0.04, fy - ah * 0.12, ah * 1.05);
      else if (r.dash > 0 && r.ult <= 0) { const wi = art('ic_dash'); if (ready(wi)) { const ws = ah * 0.46, flap = Math.sin(now * 0.03) * 0.25; for (const dx of [-0.2, 0.16]) { ctx.save(); ctx.translate(x + dx * ah, fy - ah * 0.1); ctx.rotate(-0.25 + flap); ctx.globalAlpha = dx < 0 ? 0.8 : 1; ctx.drawImage(wi, -ws / 2, -ws / 2, ws, ws); ctx.restore(); } } }
      {
        const back = 0; // everyone stands on the same line and is drawn where they really are
        const cover = !r.human && Math.abs(r.x - me.x) < H * 0.33 && Math.abs(r.y - me.y) < H * 0.6; r.fadeA = (r.fadeA === undefined ? 1 : r.fadeA) + ((cover ? 0.35 : 1) - (r.fadeA === undefined ? 1 : r.fadeA)) * Math.min(1, (this.rdt || 0.016) / 0.1); // a rival standing on top of you turns see-through; you never do
        const p = this.pose(r, now), fade = (r.safe > 0 && r.stun <= 0 && Math.floor(now / 80) % 2 ? 0.55 : 1) * (r.human ? 1 : r.fadeA);
        ctx.save(); ctx.translate(x - back, fy + 2 * k); ctx.rotate(lean); if (r.slow > 0) ctx.scale(1.12, 0.9); if (!calm) { const sq = r.ground && r.landed < 0.12 ? 1 - (0.12 - r.landed) / 0.12 * 0.16 : !r.ground && r.vy > 2 * H ? 1.07 : 1; if (sq !== 1) ctx.scale(2 - sq, sq); }
        const big = r.ult > 0 ? ULT_ART[r.ultKind] : r.cast > 0 && RACERS[r.id].ultimate.id === 'ultimateFireball' ? ULT_ART.ultimateFireball : null; // the ability paintings show the racer transformed
        if (big && ready(art('fx_' + big))) this.cell(ctx, big, r.ult > 0 && r.ult < 0.25 ? 12 + Math.min(3, Math.floor((0.25 - r.ult) * 16)) : 4 + Math.floor(now / 62) % 8, 0, -ah * 0.62, ah * 2.5, fade);
        else if (p) drawRacerCell(ctx, art, ready, r.id, p[0], p[1], 0, 0, ah, fade);
        else { Object.assign(a, { x: 0, y: 1, h: ah, lift: 0, flip: FACING[r.id] < 0, sx: 1, sy: 1, tilt: 0, alpha: fade }); drawActor(ctx, this.app.atlas[r.id], r.id, a, now); }
        ctx.restore();
      }
      if (r.human && !this.ended) { ctx.fillStyle = '#FFF5DF'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, fy - ah * 1.08); ctx.lineTo(x - 6 * k, fy - ah * 1.08 - 9 * k); ctx.lineTo(x + 6 * k, fy - ah * 1.08 - 9 * k); ctx.closePath(); ctx.fill(); ctx.stroke(); } // the ivory marker: this one is you
      if (r === this.rival && !this.ended) this.kcell(ctx, 'k_flow', 8, x, fy - ah * 1.38 + (calm ? 0 : Math.sin(now * 0.006) * 3 * k), ah * 0.62);
      if (r.human && this.snack && this.t - this.goAt < 1.5) { const im = art('kf_' + this.snack); if (ready(im)) { const sz = ah * 0.6; ctx.drawImage(im, x - sz / 2, fy - ah * 1.75, sz, sz * im.naturalHeight / im.naturalWidth); } }
      if (r.wet > 0 && !calm) { ctx.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 3; i++) { const o = (now * 0.3 + i * 40) % 30; ctx.beginPath(); ctx.arc(x - (8 + o) * k, fy - (4 + (o % 10)) * k, 2.5 * k, 0, Math.PI * 2); ctx.fill(); } }
      if (r.shield > 0 || r.bun) this.cell(ctx, 'shieldfront', 4 + Math.floor(now / 62) % 8, x, fy - ah * 0.5, ah * 2.3);
      if (r.stun > 0) this.cell(ctx, 'stun_impact', Math.floor(now / 62) % 8, x, fy - ah * 1.05, ah * 1.3);
      if (r.nap > 0 && this.t - this.goAt < r.nap || (this.count > 0 && r.id === 'kuku' && !r.human)) this.cell(ctx, 'sleep', 4 + Math.floor(now / 110) % 8, x + ah * 0.4 - this.racers.indexOf(r) * 52 * k, fy - ah * 1.2, ah * 0.9);
      if (!r.human && !r.done && this.count <= 0 && !this.ended) { const ty = fy - ah - 16 * k, tx = x + 16 * k; ctx.globalAlpha = Math.min(0.9, r.fadeA === undefined ? 0.9 : r.fadeA); ctx.strokeStyle = '#FFF8E8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 2 * k, fy - ah - 2 * k); ctx.lineTo(tx - 3, ty + 2); ctx.stroke(); ctx.font = '700 12px Nunito, Arial, sans-serif'; ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(56,37,29,.8)'; ctx.strokeText(r.name, tx, ty); ctx.fillStyle = '#FFF8E8'; ctx.fillText(r.name, tx, ty); ctx.textAlign = 'center'; ctx.globalAlpha = 1; } // who that is, as in kart racers
      if (r.warn > 0) { const wy = fy - ah - 24 * k; ctx.beginPath(); ctx.arc(x, wy, 14 * k, 0, Math.PI * 2); ctx.fillStyle = '#F3D34A'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = INK; ctx.font = `800 ${19 * k}px Nunito, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', x, wy + 1); ctx.textBaseline = 'alphabetic'; }
    }
    // ----- SLIDE, front half: a low blossom canopy on a heavy limb. It is solid from its underside to off the top of the screen, so the only way is under. -----
    for (const gt of c.gates) {
      if (!vis(gt.x, 260)) continue; const xa = this.sx(gt.x - gt.len / 2), xb = this.sx(gt.x + gt.len / 2), under = this.sy(gt.gap, gt.x), n = Math.max(5, Math.round(gt.len / 26));
      const blob = (px, py, rad, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill(); };
      for (let row = 13; row >= 0; row--) // the mass of the canopy, built from the top of the screen down so the lowest blossoms sit in front
        for (let i = -1; i <= n; i++) { const s = (i * 7 + row * 13 + Math.round(gt.x)) % 9, px = xa + (xb - xa) * (i + 0.5 + (row % 2) * 0.5) / n, py = under - (26 + row * 34) * k + (s - 4) * k; if (py < -50 * k) continue; blob(px, py, (34 + s * 1.6 + row * 1.2) * k, ['#F2C4CC', '#E9AFB5', '#F7D9DD', '#EDB9C1'][(i + row * 3 + 40) % 4]); }
      ctx.strokeStyle = 'rgba(56,37,29,.55)'; ctx.lineWidth = 2; ctx.fillStyle = '#8A6240'; ctx.beginPath(); ctx.moveTo(xa - 22 * k, under - 15 * k); ctx.quadraticCurveTo((xa + xb) / 2, under - 4 * k, xb + 22 * k, under - 17 * k); ctx.lineTo(xb + 22 * k, under - 4 * k); ctx.quadraticCurveTo((xa + xb) / 2, under + 9 * k, xa - 22 * k, under - 2 * k); ctx.closePath(); ctx.fill(); ctx.stroke(); // the limb: its lower edge is the collision line
      for (let i = 0; i < n; i++) { const s = (i * 5 + Math.round(gt.x)) % 7; blob(xa + (xb - xa) * (i + 0.5) / n, under - (10 + s) * k, (9 + s) * k, i % 2 ? '#F7D9DD' : '#F2C4CC'); }
    }
    for (const f of this.fxs) { const fxX = f.follow ? f.follow.x + f.dx : f.x, yy = f.follow ? f.follow.y + f.y : f.y; if (vis(fxX, 300)) this.cell(ctx, f.a[0], f.a[1] + Math.min(f.a[2] - 1, Math.floor(f.t * 16)), this.sx(fxX), this.sy(yy, fxX), f.size * k); }
    this.fxp.draw(ctx);
    // ----- race tracker -----
    // the tracker: centred at the top of the safe rectangle, with the four real positions on it
    const low = false, bx = this.actL + this.actW * (this.tall ? 0.3 : 0.2), bw = this.actW * (this.tall ? 0.4 : 0.6), by = this.safe.t + (this.tall ? 24 : 30); ctx.strokeStyle = 'rgba(58,36,22,.3)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    if (low) { ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by); ctx.stroke(); ctx.strokeStyle = '#FFF8E8'; ctx.lineWidth = 5; }
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by); ctx.stroke(); ctx.lineCap = 'butt';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#FBF6EA' : INK; ctx.fillRect(bx + bw + 5 + j * 5, by - 8 + i * 5, 5, 5); }
    const up = low ? -1 : 1, mePlace = [...this.racers].sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || b.x - a.x).indexOf(me);
    [...this.racers].sort((a, b) => a.human - b.human).forEach((r, i) => { const px = bx + bw * Math.min(1, r.x / c.len), sz = r.human ? 30 : 22, py = low ? by - (r.human ? 8 : 3) : by + (r.human ? 18 : i % 2 ? 6 : 11); if (r.human) { ctx.fillStyle = '#FFF5DF'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py - sz * 0.5, sz * 0.62, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); } drawRacerCell(ctx, art, ready, r.id, 'face', 0, px, py, sz, r.human ? 1 : 0.9);
      if (r.human && low) { const tag = ['1ST', '2ND', '3RD', '4TH'][mePlace] || ''; ctx.font = '700 13px Fredoka, Arial, sans-serif'; const tw = ctx.measureText(tag).width + 14, ty = py - sz - 22; ctx.fillStyle = mePlace === 0 ? '#F6CB45' : '#FFF8E8'; ctx.strokeStyle = INK; ctx.lineWidth = 2; roundRect(ctx, px - tw / 2, ty, tw, 19, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tag, px, ty + 10); } });
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    { const lead = this.places().find(q => !q.human && !q.done && this.sx(q.x) > W + 40); if (lead && !this.ended && this.count <= 0) { ctx.fillStyle = INK; ctx.font = '700 13px Nunito, Arial, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(lead.name + ' ' + Math.round((lead.x - me.x) / H) + ' ahead ▶', W - 14, Hh * 0.2); ctx.textAlign = 'center'; } } // only the nearest thing that matters: who is ahead, off screen
    // action lettering: only the countdown and short call-outs, high on the screen; the course itself says what to do
    const big = (text, y, size, color, turn = -0.05) => { ctx.save(); ctx.translate(W / 2, y); ctx.rotate(calm ? 0 : turn); ctx.font = `400 ${size}px Bangers, Impact, sans-serif`; ctx.lineWidth = Math.max(4, size / 7); ctx.lineJoin = 'round'; ctx.strokeStyle = '#191714'; ctx.strokeText(text, 0, 0); ctx.fillStyle = color || '#FFF5DF'; ctx.fillText(text, 0, 0); ctx.restore(); };
    if (this.count > 0 && !(this.intro > 0) && !this.opts.teach) { // the roster: who is racing, yours first, while 3 2 1 counts
      const ids = [me, ...this.racers.filter(r => !r.human)], al = Math.min(1, this.count / 0.3), R0 = Math.min(30, this.safe.h * 0.075), ry = this.safe.t + this.safe.h * 0.28;
      ids.forEach((r, i) => { const rx = this.actL + this.actW * (0.2 + 0.2 * i); ctx.globalAlpha = al; ctx.fillStyle = r.human ? '#F6CB45' : '#FFF8E8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(rx, ry, R0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        drawRacerCell(ctx, art, ready, r.id, 'face', 0, rx, ry + R0 * 0.78, R0 * 1.75, al); ctx.globalAlpha = al; ctx.font = `700 ${Math.round(R0 * 0.46)}px Fredoka, Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; const tag = r.human ? 'YOU' : (r.net ? 'LIVE' : 'CPU'), tw = ctx.measureText(tag).width + 12; ctx.fillStyle = r.human ? INK : '#FFF8E8'; roundRect(ctx, rx - tw / 2, ry + R0 + 3, tw, R0 * 0.62, 6); ctx.fill(); ctx.stroke(); ctx.fillStyle = r.human ? '#FFF8E8' : INK; ctx.fillText(tag, rx, ry + R0 + 5); ctx.globalAlpha = 1; });
      ctx.textBaseline = 'alphabetic';
    }
    if (this.intro > 0 && this.iz > 0.05) { // name plate beside your racer while the picture is close
      const al = Math.min(1, this.iz * 1.4), nm = (this.app.state.race.name || 'You'), sub = RACERS[me.id].name + ' · ' + RACERS[me.id].ultimate.name, px = this.sx(me.x) + 78 * k, py = this.gy - 62 * k;
      ctx.globalAlpha = al; ctx.font = '700 22px Fredoka, Arial, sans-serif'; const w1 = ctx.measureText(nm).width; ctx.font = '700 13px Nunito, Arial, sans-serif'; const w2 = ctx.measureText(sub).width, pw = Math.max(w1, w2) + 28;
      ctx.fillStyle = '#F6CB45'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; roundRect(ctx, px, py, pw, 54, 12); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.font = '700 22px Fredoka, Arial, sans-serif'; ctx.fillText(nm, px + 14, py + 7); ctx.font = '700 13px Nunito, Arial, sans-serif'; ctx.fillText(sub, px + 14, py + 33); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center'; ctx.globalAlpha = 1;
    }
    if (this.count > 0 && !(this.intro > 0)) { const n = Math.ceil(this.count - 0.3), q = (this.count - 0.3) % 1, pop = n > 0 ? 1 + Math.max(0, q - 0.75) * 1.6 : 1.1; big(n > 0 ? String(n) : 'GO!', Hh * (this.opts.teach ? 0.42 : 0.56), Math.min(100, Hh * 0.26) * pop, null, n % 2 ? 0.07 : -0.07); }
    else if (this.msg && this.t < this.msg.until) big(this.msg.text, Math.max(64, Hh * 0.13), Math.min(24, Hh * 0.07), this.msg.color);
    if (this.quip && this.t < this.quip.until && !this.ended && this.count <= 0 && !(this.msg && this.t < this.msg.until)) { const q = this.quip, txt = (q.hello ? 'Your rival · ' : '') + RACERS[q.id].name + ': ' + q.text, ph = 28, cy = Math.max(64, Hh * 0.13) - 8; ctx.font = '800 14px Nunito, Arial, sans-serif'; const tw = ctx.measureText(txt).width, pw = tw + ph + 22, px = W / 2 - pw / 2; ctx.fillStyle = 'rgba(255,246,229,.94)'; ctx.strokeStyle = INK; ctx.lineWidth = 2; roundRect(ctx, px, cy - ph / 2, pw, ph, ph / 2); ctx.fill(); ctx.stroke(); drawRacerCell(ctx, art, ready, q.id, 'face', 0, px + ph / 2 + 2, cy + ph * 0.42, ph * 0.9); ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, px + ph + 8, cy + 1); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; }
    if (this.cut && this.t - this.cut.at < 0.9 && !this.ended && !(this.msg && this.t < this.msg.until)) { // an ability: a short banner with the racer's face. The race carries on underneath.
      const q = (this.t - this.cut.at) / 0.9, inn = Math.min(1, q * 7), out = Math.max(0, (q - 0.8) * 5), bw2 = Math.min(W * 0.42, 290), bh = Math.min(42, Hh * 0.11), cx = W / 2 + (1 - inn) * -W * 0.6 + out * W * 0.7, cy = Math.max(58, Hh * 0.15) + bh * 0.5 + 6;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(calm ? 0 : -0.045); ctx.fillStyle = RACERS[this.cut.id].color; ctx.strokeStyle = '#191714'; ctx.lineWidth = 4; roundRect(ctx, -bw2 / 2, -bh / 2, bw2, bh, 12); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.beginPath(); roundRect(ctx, -bw2 / 2 + 3, -bh / 2 + 3, bh * 1.3, bh - 6, 9); ctx.clip(); ctx.fillStyle = '#FFF5DF'; ctx.fillRect(-bw2 / 2, -bh / 2, bh * 1.4, bh); drawRacerCell(ctx, art, ready, this.cut.id, 'face', 0, -bw2 / 2 + bh * 0.66, bh * 1.05, bh * 1.75); ctx.restore();
      ctx.font = `400 ${Math.round(bh * 0.5)}px Bangers, Impact, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeText(this.cut.name.toUpperCase(), -bw2 / 2 + bh * 1.5, 2); ctx.fillStyle = '#FFF5DF'; ctx.fillText(this.cut.name.toUpperCase(), -bw2 / 2 + bh * 1.5, 2); ctx.restore(); ctx.textBaseline = 'alphabetic';
    }
    if (this.ended && this.order) this.drawPodium(ctx, now);
    if (this.dev) this.drawDev(ctx, now);
    ctx.textAlign = 'left';
  }

  // ---------- results, one moment at a time: place, then stars, then the Spirit Pass, then the full card ----------
  moments() {
    const box = $('res-moment'), card = $('run-result').querySelector('.run-card'), S = this.settled, R = this.app.state.race; if (!box || !card) return;
    if (!S || !S.xp || this.opts.teach || this.opts.practice) { box.hidden = true; card.hidden = false; return; }
    const place = this.resPlace || 0, nth = ['1st', '2nd', '3rd', '4th'], st = (R.stars || {})[S.lvl] || {}, got = [st.f, st.g, st.w].filter(Boolean).length, rows = [...$('run-res-awards').querySelectorAll('li')].slice(1, 4).map(li => li.textContent.replace(/NEW|KEPT|NOT YET/gi, '').replace(/[★☆]/g, '').trim());
    const pa = passAt(R), tiered = S.passGot && S.passGot.length, from = tiered ? 0 : Math.max(0, pa.into - S.xp), steps = [
      () => `<div class="mo-ribbon" style="background-position:${place * 33.333}% 0">${place + 1}</div><h2>${this.resWon ? 'You win!' : nth[place] + ' place'}</h2>${this.pb && this.pb.prev && this.pb.t < this.pb.prev ? `<p class="mo-got">New best · ${clock(this.pb.t)}</p>` : ''}<p>${$('run-res-line').textContent}</p>`,
      S.lvl ? () => `<h2>Level ${S.lvl}</h2><div class="mo-stars">${[0, 1, 2].map(() => '<i>★</i>').join('')}</div><ul class="mo-rows">${rows.map((t, i) => `<li class="${[st.f, st.g, st.w][i] ? '' : 'is-off'}"><span>${t}</span><span>${[st.f, st.g, st.w][i] ? '★' : '☆'}</span></li>`).join('')}</ul>` : null,
      () => `<h2>+${S.xp} Pass XP</h2><p>Spirit Pass · Tier ${pa.tier}${pa.next ? ` · ${PASS_STEP - pa.into} XP to ${passName(pa.next)}` : ' · complete'}</p><div class="mo-bar"><i style="width:${from}%"></i></div>${tiered ? `<p class="mo-got">New: ${S.passGot.join(', ')}</p>` : ''}`,
    ].filter(Boolean);
    let i = 0; const next = () => { if (i >= steps.length) { box.hidden = true; card.hidden = false; return; }
      box.innerHTML = steps[i]() + `<button class="btn btn--go" id="mo-next">Continue</button>`; i++; box.style.animation = 'none'; void box.offsetWidth; box.style.animation = '';
      box.querySelector('#mo-next').addEventListener('click', () => { sfx.tap(); next(); });
      setTimeout(() => { box.querySelectorAll('.mo-stars i').forEach((el, n) => { if (n < got) setTimeout(() => { el.classList.add('is-on'); sfx.coin(); }, n * 280); }); const bar = box.querySelector('.mo-bar i'); if (bar) bar.style.width = Math.round(pa.into / PASS_STEP * 100) + '%'; }, 120); };
    card.hidden = true; box.hidden = false; next();
  }
  // ---------- which drawing a racer shows. The physics decides; this only reads it. Returns [animation, frame], or nothing for the old idle. ----------
  pose(r, now) {
    const A = RACERS[r.id].anim, old = !A.air, sliding = r.slide > 0 && r.ground, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    if (this.count > 0 || (r.nap > 0 && this.t - this.goAt < r.nap)) return old ? null : [r.id === 'kuku' && !r.human ? 'extra' : 'idle', Math.floor(now / 166) % 8]; // 6 a second; Kuku sleeps until GO
    if (r.stun > 0) {
      const into = r.stunLen - r.stun;
      if (!old) return ['hit', clamp(Math.floor(into / r.stunLen * 16), 0, 15)];
      if (r.stun < 0.2) return ['recover', clamp(Math.floor((0.2 - r.stun) / 0.05), 0, 3)]; return into < 0.32 ? ['knock', clamp(Math.floor(into / 0.04), 0, 7)] : ['stun', Math.floor(into * 7) % 4];
    }
    if (r.ult > 0 && r.ultKind === 'dreamTide') return ['slide', 5];
    if (!r.ground) {
      if (r.diving) return old ? ['dive', Math.min(r.vy < -RUSH.diveDown * 1.5 ? 3 : 2, Math.floor(r.diveT / 0.05))] : ['dive', r.diveT < 0.06 ? 1 : r.vy < -RUSH.diveDown * 1.5 ? 3 : 2]; // head first
      if (old) return r.vy > 0 ? ['jump', clamp(Math.floor((1 - r.vy / RUSH.springJump) * 4), 0, 3)] : ['fall', Math.floor(now / 120) % 2];
      const v = r.vy / RUSH.jump; return ['air', v > 0.75 ? 2 : v > 0.5 ? 3 : v > 0.25 ? 4 : v > 0 ? 5 : v > -0.2 ? 6 : v > -0.6 ? 7 : v > -1 ? 8 : 9]; // the frame follows the real vertical speed
    }
    if (sliding) {
      if (old) return ['slide', clamp(Math.floor((1 - Math.min(1, r.slide / RUSH.slideSecs)) * 4), 0, 3)];
      if (r.skid) return ['dive', 4 + clamp(Math.floor((RUSH.diveSkid - r.slide) / 0.07), 0, 2)];
      const into = RUSH.slideSecs - r.slide; return ['slide', into < 0.05 ? 2 : into < 0.1 ? 3 : r.slide < 0.06 ? 6 : 4 + (Math.floor(now / 120) % 2)];
    }
    if (r.landed < 0.1) return old ? ['land', r.landed < 0.05 ? 0 : 1] : ['air', r.landed < 0.05 ? 10 : 11];
    const fast = r.dash > 0 || r.ult > 0 || r.carry > 0;
    return old ? [fast ? 'sprint' : 'run', Math.floor(r.x / (fast ? 22 : 17)) % 8] : [fast ? 'sprint' : 'run', Math.floor(now / (fast ? 62.5 : 83.3)) % 8]; // 12 a second running, 16 sprinting
  }

  // ---------- after the line: four steps, four reactions ----------
  drawPodium(ctx, now) {
    const W = this.W, Hh = this.H, t = (now - this.endAt) / 1000, q = Math.min(1, t / 0.35), order = this.order, n = order.length, body = Math.min(Hh * 0.24, W * 0.13), gap = Math.min(W / (n + 0.6), body * 1.7), base = Hh * 0.8;
    ctx.fillStyle = `rgba(27,23,20,${0.5 * q})`; ctx.fillRect(0, 0, W, Hh);
    const slot = [1, 0, 2, 3], steps = [0.62, 0.42, 0.28, 0.16];
    if (!this.app.state.settings.reduceMotion) { const cs = Math.min(W, Hh * 1.4) * 0.7, cf = Math.floor(t * 12) % 16; this.cell(ctx, 'confetti', cf, W / 2 - cs * 0.45, Hh * 0.38, cs); this.cell(ctx, 'confetti', (cf + 7) % 16, W / 2 + cs * 0.45, Hh * 0.38, cs); }
    order.forEach((r, i) => {
      const x = W / 2 + (slot[i] - (n - 1) / 2) * gap, h = body * steps[i] * q, top = base - h;
      ctx.fillStyle = i ? '#C9A678' : '#D6A447'; ctx.strokeStyle = '#191714'; ctx.lineWidth = 3; roundRect(ctx, x - gap * 0.44, top, gap * 0.88, h + 8, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#38251D'; ctx.font = `700 ${Math.round(body * 0.2)}px Fredoka, Arial, sans-serif`; ctx.textAlign = 'center'; if (h > body * 0.14) ctx.fillText(['1st', '2nd', '3rd', '4th'][i], x, top + body * 0.2);
      const A = RACERS[r.id].anim, f = Math.floor(t * 8);
      if (A.win) { // Saint and Kuku have their own endings; Kuku is asleep before his is over
        let key = i === 0 ? 'win' : 'lose', fr = i === 0 ? f % 8 : Math.min(7, f);
        if (r.id === 'kuku' && (i === 0 ? f >= 12 : f >= 3)) { key = 'extra'; fr = Math.floor(t * 4) % 8; }
        drawRacerCell(ctx, art, ready, r.id, key, fr, x, top + 2, body);
      } else { const a = r.actor; Object.assign(a, { x, y: top + 3, h: body, lift: 0, flip: FACING[r.id] < 0, sx: 1, sy: 1, tilt: 0, alpha: 1 }); drawActor(ctx, this.app.atlas[r.id], r.id, a, now); }
      if (r.human) { ctx.fillStyle = '#FFF5DF'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; const ty = top - body * 1.08; ctx.beginPath(); ctx.moveTo(x, ty); ctx.lineTo(x - 7, ty - 11); ctx.lineTo(x + 7, ty - 11); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    });
  }

  // ---------- developer view (key C, or five quick taps on the place badge): what the game actually collides with ----------
  drawDev(ctx, now) {
    { const ax = this.actL + RUSH.camX * this.actW, rx = this.actL + 0.94 * this.actW; ctx.lineWidth = 1; ctx.setLineDash([6, 5]); ctx.strokeStyle = '#D9553A'; ctx.beginPath(); ctx.moveTo(ax, 0); ctx.lineTo(ax, this.H); ctx.stroke(); ctx.strokeStyle = '#2F6B57'; ctx.beginPath(); ctx.moveTo(rx, 0); ctx.lineTo(rx, this.H); ctx.stroke(); ctx.strokeStyle = '#5B57C9'; ctx.beginPath(); ctx.moveTo(0, this.gy); ctx.lineTo(this.W, this.gy); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#1B1714'; ctx.font = '700 11px Nunito, Arial, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`anchor 29%  ·  read line 94%  ·  ground guide  ·  ${(this.speed(this.me) / H).toFixed(1)} bodies/s  ·  ${Math.round(H * this.kd)} px racer`, this.actL + 8, this.H - 6); }
    const c = this.course, k = this.kd, me = this.me, W = this.W, Hh = this.H, box = (x, y0, w, h, color, label) => { const px = this.sx(x - w / 2), py = this.sy(y0 + h, x); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(px, py, w * k, h * k); if (label) { ctx.fillStyle = color; ctx.font = '700 10px Nunito, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, px + w * k / 2, py - 3); } };
    ctx.save();
    ctx.strokeStyle = '#E0218A'; ctx.lineWidth = 2; ctx.beginPath(); for (let px = 0; px <= W; px += 6) { const wx = me.x + (px - W * this.camX()) / k; const py = this.sy(0, wx); px ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); // terrain collision surface
    for (const h of c.hurdles) { box(h.x, 0, h.hw * 2, h.hh, '#D1242F', 'JUMP'); ctx.fillStyle = '#D1242F'; ctx.fillRect(this.sx(h.x) - 3, this.sy(0, h.x) - 3, 6, 6); }
    for (const g of c.gates) box(g.x, g.gap, g.len - 8, g.top - g.gap, '#8250DF', 'SLIDE  gap ' + (g.gap / H).toFixed(2) + 'H');
    for (const w of c.waters) box(w.x, -4, w.w - 28, 8, '#0969DA', 'WATER');
    for (const p of c.plats) { ctx.strokeStyle = '#1A7F37'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(this.sx(p.x0), this.sy(p.y, p.x0)); ctx.lineTo(this.sx(p.x1), this.sy(p.y, p.x1)); ctx.stroke(); }
    for (const s of c.springs) box(s.x, 0, 36, 10, '#1A7F37', 'SPRING');
    for (const p of c.pads) box((p.x0 + p.x1) / 2, 0, p.x1 - p.x0 + 20, 8, '#1A7F37', 'DIVE PAD');
    for (const a of c.actions) { const rx = a.x - RUSH.speed * 1.3; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(this.sx(rx), this.sy(0, rx)); ctx.lineTo(this.sx(rx), this.sy(90, rx)); ctx.stroke(); ctx.setLineDash([]); } // where the 1.3 s warning begins
    for (const r of this.racers) { const sl = r.slide > 0 && r.ground; box(r.x, r.y, RUSH.bodyHalf * 2, sl ? H * RUSH.slideH : H, r.human ? '#111' : '#666', sl ? 'slide ' + RUSH.slideH + 'H' : '1.0H'); ctx.fillStyle = '#E0218A'; ctx.beginPath(); ctx.arc(this.sx(r.x), this.sy(r.y, r.x), 3.5, 0, Math.PI * 2); ctx.fill(); }
    // the full jump the player would make from here, and where it lands
    ctx.strokeStyle = '#BF8700'; ctx.setLineDash([6, 5]); ctx.beginPath(); const v = this.speed(me) || RUSH.speed; for (let t = 0; t <= JUMP_SECS + 0.001; t += 0.03) { const jx = me.x + v * t, jy = RUSH.jump * t - RUSH.gravity * t * t / 2; t ? ctx.lineTo(this.sx(jx), this.sy(Math.max(0, jy), jx)) : ctx.moveTo(this.sx(jx), this.sy(0, jx)); } ctx.stroke(); ctx.setLineDash([]);
    const lx = me.x + v * JUMP_SECS; ctx.fillStyle = '#BF8700'; ctx.fillRect(this.sx(lx) - 2, this.sy(0, lx) - 10, 4, 10);
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.strokeRect(1, 1, W - 2, Hh - 2); ctx.beginPath(); ctx.moveTo(W * this.camX(), 0); ctx.lineTo(W * this.camX(), 14); ctx.moveTo(0, this.gy); ctx.lineTo(14, this.gy); ctx.stroke();
    const nextA = c.actions.find(a => a.x > me.x), lines = [`${Math.round(this.fps)} fps   speed ${Math.round(this.speed(me))} u/s   x ${Math.round(me.x)}   t ${this.t.toFixed(1)}s`, `view ${Math.round(W / k)} × ${Math.round(Hh / k)} units   racer ${(H * k / Hh * 100).toFixed(1)}% of height   player at ${(this.camX() * 100) | 0}%   ground at ${(RUSH.groundAt * 100) | 0}%`, `jump ${JUMP_SECS.toFixed(2)}s, ${(RUSH.jump * RUSH.jump / 2 / RUSH.gravity / H).toFixed(2)}H high, ${Math.round(v * JUMP_SECS)} u long`, nextA ? `next: ${nextA.kind.toUpperCase()} in ${((nextA.x - me.x) / v).toFixed(1)}s` : 'next: finish', `state ${me.stun > 0 ? 'stun' : me.diving ? 'dive' : !me.ground ? 'air' : me.slide > 0 ? 'slide' : 'run'}   vy ${Math.round(me.vy)}   peak ${(me.peak / H).toFixed(2)}H   x ${(me.x / H).toFixed(1)}H`];
    ctx.font = '700 11px Nunito, Arial, sans-serif'; ctx.textAlign = 'left'; lines.forEach((l, i) => { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(8, Hh * 0.3 + i * 15 - 11, ctx.measureText(l).width + 8, 14); ctx.fillStyle = '#111'; ctx.fillText(l, 12, Hh * 0.3 + i * 15); });
    ctx.restore();
  }
}
