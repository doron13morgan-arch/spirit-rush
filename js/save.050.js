// Save data. Versioned so later builds can migrate old saves instead of wiping them.
import { BUILDINGS, CROPS } from './config.js';
import { freshRace, RACERS } from './racers.js';

const KEY = 'mkyo-rival-grounds';
export const SAVE_VERSION = 3; // 2: completedPuzzles, Word Garden, values checked on load · 3: Spirit Rush roster, unlock progress, difficulty

export function freshSave() {
  const buildings = {};
  for (const id in BUILDINGS) buildings[id] = BUILDINGS[id].start;
  return {
    v: SAVE_VERSION, char: null, coins: 60, essence: 0,
    inv: { storm: 0, ember: 0, water: 0, leaf: 0, crystal: 0, seed: 0, cloud: 0, thunder: 0, pepper: 0 },
    meals: { bun: 0, jam: 0, skewer: 0 },
    cleared: 0, best: {}, duelWins: 0, duelLosses: 0, completedPuzzles: 0, duelNews: false,
    word: { wins: 0, tut: false, seen: {}, powers: {} },
    plots: [null, null, null, null, null, null],
    buildings, decor: {}, companions: {},
    settings: { sound: true, haptics: true, reduceMotion: false, reduceFlash: false, contrast: false, untimedWords: false },
    rivalry: { unlocked: false, wins: 0, losses: 0, art: false, seenIntro: false },
    race: freshRace(),
    tut: null, seenIntro: false, seenStory: false, seenGuide: false, tutorialDone: false, plays: 0,
    streak: 0, lastDay: '', gift: false, bestScore: {},
    daily: { date: '', wins: 0, harvests: 0, reactions: 0, claimed: {}, challenge: false },
  };
}

export function migrate(data) {
  if (!data || typeof data !== 'object') return freshSave();
  const base = freshSave();
  // v1 is the first format. Later versions convert here, step by step.
  const out = { ...base, ...data, v: SAVE_VERSION };
  out.inv = { ...base.inv, ...(data.inv || {}) };
  out.meals = { ...base.meals, ...(data.meals || {}) };
  out.buildings = { ...base.buildings, ...(data.buildings || {}) };
  out.settings = { ...base.settings, ...(data.settings || {}) };
  out.rivalry = { ...base.rivalry, ...(data.rivalry || {}) };
  // v2 -> v3: races already run count toward the new unlocks; nothing the player had is taken away
  const old = data.race && typeof data.race === 'object' ? data.race : null;
  out.race = { ...base.race, ...(old || {}) };
  out.race.ahead = { ...base.race.ahead, ...((old && old.ahead) || {}) }; out.race.unlocked = { ...((old && old.unlocked) || {}) }; out.race.best = { ...((old && old.best) || {}) }; out.race.memory = { ...((old && old.memory) || {}) }; out.race.stars = { ...((old && old.stars) || {}) }; out.race.trails = { none: 1, ...((old && old.trails) || {}) }; out.race.skin = { ...((old && old.skin) || {}) }; out.race.skins = JSON.parse(JSON.stringify((old && old.skins) || {})); out.race.winsBy = { ...((old && old.winsBy) || {}) }; out.race.steps = { ...((old && old.steps) || {}) }; out.race.friends = Array.isArray(old && old.friends) ? old.friends.filter(f => f && typeof f.code === 'string').slice(0, 6) : []; out.race.receipts = Array.isArray(old && old.receipts) ? old.receipts.slice(-40) : [];
  // the road (build 0.38): anyone who has already run full races keeps everything those races had, so they start past Level 3 with the kitchen open
  if (!old || old.level === undefined) { out.race.level = out.race.races > 0 ? 3 : out.race.taught || (old && old.taught) ? 1 : 0; if (out.race.level >= 3) out.buildings.kitchen = Math.max(1, out.buildings.kitchen || 0); }
  if (old ? old.taught === undefined && out.race.races > 0 : (out.rivalry.wins || 0) + (out.rivalry.losses || 0) > 0) out.race.taught = true; // anyone who has raced before skips the teaching run
  if (!old) { out.race.races = (out.rivalry.wins || 0) + (out.rivalry.losses || 0); out.race.wins = out.rivalry.wins || 0; if (out.rivalry.bestTime > 0) out.race.best.petal = out.rivalry.bestTime; }
  out.daily = { ...base.daily, ...(data.daily || {}) };
  out.daily.claimed = { ...(out.daily.claimed || {}) };
  out.bestScore = { ...(data.bestScore || {}) };
  out.word = { ...base.word, ...(data.word || {}) }; out.word.seen = { ...(out.word.seen || {}) }; out.word.powers = { ...(out.word.powers || {}) };
  if (data.completedPuzzles == null) out.completedPuzzles = Math.max(0, data.cleared || 0); // levels cleared before this build count
  if (out.completedPuzzles >= 3) out.rivalry.unlocked = true;
  out.plots = Array.isArray(data.plots) ? base.plots.map((_, i) => data.plots[i] || null) : base.plots;
  return out;
}

// Numbers a player can never legitimately have (negative, NaN, text) are put back to a safe value instead of spreading.
const count = (v, d = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : d);
function repair(out, base) {
  for (const k of ['coins', 'essence', 'cleared', 'duelWins', 'duelLosses', 'completedPuzzles', 'plays', 'streak']) out[k] = count(out[k], base[k]);
  for (const k in out.inv) out.inv[k] = count(out.inv[k]);
  for (const k in out.meals) out.meals[k] = count(out.meals[k]);
  for (const k in out.word.powers) out.word.powers[k] = count(out.word.powers[k]);
  for (const k of ['races', 'wins', 'boxes', 'dodges', 'hits']) out.race[k] = count(out.race[k]); for (const k of ['saint', 'kuku']) out.race.ahead[k] = count(out.race.ahead[k]);
  if (!RACERS[out.race.racer] || !(RACERS[out.race.racer].unlockedByDefault || out.race.unlocked[out.race.racer])) out.race.racer = null;
  if (!['casual', 'competitive', 'expert'].includes(out.race.difficulty)) out.race.difficulty = 'casual';
  out.word.wins = count(out.word.wins); out.rivalry.wins = count(out.rivalry.wins); out.rivalry.losses = count(out.rivalry.losses);
  for (const id in base.buildings) out.buildings[id] = Math.min(BUILDINGS[id].max, count(out.buildings[id], base.buildings[id]));
  out.plots = out.plots.map(p => (p && CROPS[p.crop] && typeof p.at === 'number' && isFinite(p.at) ? { crop: p.crop, at: Math.min(p.at, Date.now()) } : null)); // unknown crops and clocks set in the future are cleared
  for (const k of ['best', 'bestScore', 'decor', 'companions']) if (!out[k] || typeof out[k] !== 'object') out[k] = {};
  if (out.char !== 'panther' && out.char !== 'oni') out.char = null;
  return out;
}

// A save that cannot be read is never thrown away: the raw text is kept under a dated key before a fresh game starts.
function keepBroken(text, why) {
  try { localStorage.setItem(KEY + '.broken-' + Date.now(), text); console.warn('[save] the saved game could not be read (' + why + '). It was kept as a backup and a new game was started.'); } catch (e) { console.warn('[save] the saved game could not be read and could not be backed up: ' + e.message); }
}

export let saveTrouble = ''; // set when this browser refuses to store progress

export function loadSave(fallback) {
  let text = null, raw = null;
  try { text = localStorage.getItem(KEY); } catch (e) { saveTrouble = 'This browser is blocking saved games, so progress will not be kept.'; }
  if (text) { try { raw = JSON.parse(text); } catch (e) { keepBroken(text, 'not valid data'); raw = null; } }
  if (raw && typeof raw !== 'object') { keepBroken(text, 'unexpected shape'); raw = null; }
  if (!raw && fallback && fallback.v) raw = fallback;
  try { return repair(migrate(raw), freshSave()); } catch (e) { if (text) keepBroken(text, e.message); return freshSave(); }
}

export function storeSave(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveTrouble = ''; return true; } catch (e) { saveTrouble = 'Progress could not be saved in this browser (storage is full or blocked).'; return false; }
}

export function wipeSave() {
  try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ }
}
