// Word Garden rules: boards, paths, the solver and scoring. No drawing and no DOM, so it can be tested on its own.
// The rules are Boggle's: letters must touch (sideways, up and down, or diagonally), a tile is used once per word,
// words are three letters or more (four on the big board from garden 10), and Q comes with its U on one tile.
import { WORDS, COMMON } from './wordlist.js';

export const WORD_RULES = {
  maxLen: 12,
  points: { 3: 30, 4: 60, 5: 100, 6: 160, 7: 250, 8: 400 }, // 8 stands for 8 or more
  streakStep: 10, streakCap: 50, // each word in a row adds 10, up to 50
  wrongBreaksStreak: true,
  tutorial: { label: 'Tutorial', size: 4, seconds: 0, target: 150, minLen: 3 },
  // Every garden is a little harder than the one before. All of it is here for play-testing.
  small: { until: 6, seconds: [120, -6, 90], target: [300, 50, 550] },      // gardens 1-6: 4×4. [start, change per garden, limit]
  big: { seconds: [105, -5, 75], target: [800, 80, 1300], fourFrom: 10 },   // gardens 7+: 5×5; four-letter minimum from garden 10
  powers: {
    insight: { name: "Pan Pan's Insight", what: 'Shows the first two letters of a hidden word.', done: 'Two letters revealed.', icon: 'storm', start: 2, show: 6000 },
    shuffle: { name: "Oni's Shuffle", what: 'Rearranges every letter on the board.', done: 'Letters rearranged.', icon: 'ember', start: 2 },
    freeze: { name: 'Frozen Moment', what: 'Stops the timer for 10 seconds.', done: 'Timer paused for 10 seconds.', icon: 'water', start: 2, seconds: 10 },
    double: { name: 'Double Harvest', what: 'Doubles your points for 15 seconds.', done: '×2 points for 15 seconds.', icon: 'leaf', start: 2, seconds: 15 },
    spirit: { name: 'Spirit Letter', what: 'Turns one tile into a wild letter for your next word.', done: 'Tap a tile to make it wild.', icon: 'crystal', start: 2 },
    link: { name: 'Lightning Link', what: 'Shows the whole path of one hidden word.', done: 'A hidden word has been revealed.', icon: 'storm', start: 2, show: 5000 },
  },
  // Perks open as gardens are finished. `at` is the number of gardens completed. Insight is there from the start.
  perks: [
    { at: 1, power: 'shuffle' }, { at: 2, power: 'freeze' }, { at: 3, power: 'double' }, { at: 4, power: 'spirit' }, { at: 6, power: 'link' },
    { at: 8, id: 'time', name: 'Long Afternoon', what: '10 more seconds in every garden.', icon: 'water' },
    { at: 10, id: 'streak', name: 'Green Thumb', what: 'Words in a row are worth twice the bonus.', icon: 'leaf' },
    { at: 12, id: 'dew', name: 'Morning Dew', what: "Every garden starts with a free Pan Pan's Insight.", icon: 'storm' },
  ],
  reward: { coins: 45, seed: 3, essence: 4 },
};

const step = ([start, per, limit], k) => (per < 0 ? Math.max(limit, start + per * k) : Math.min(limit, start + per * k));
// The garden a player meets after `wins` finished gardens (0 = the tutorial board).
export function gardenFor(wins) {
  if (wins <= 0) return { id: 'tutorial', n: 0, ...WORD_RULES.tutorial };
  const n = wins, S = WORD_RULES.small, B = WORD_RULES.big;
  if (n <= S.until) return { id: 'g' + n, n, label: 'Garden ' + n, size: 4, seconds: step(S.seconds, n - 1), target: step(S.target, n - 1), minLen: 3 };
  const k = n - S.until - 1;
  return { id: 'g' + n, n, label: 'Garden ' + n, size: 5, seconds: step(B.seconds, k), target: step(B.target, k), minLen: n >= B.fourFrom ? 4 : 3 };
}
export function perkAt(wins) { return WORD_RULES.perks.find(p => p.at === wins) || null; }
export function powerOpen(id, wins) { const p = WORD_RULES.perks.find(x => x.power === id); return !p || wins >= p.at; }
export function powerNeeds(id) { const p = WORD_RULES.perks.find(x => x.power === id); return p ? p.at : 0; }
export function hasPerk(id, wins) { const p = WORD_RULES.perks.find(x => x.id === id); return !!p && wins >= p.at; }
export function wordPoints(len, minLen = 3) { return len < minLen ? 0 : WORD_RULES.points[Math.min(8, len)]; }

// The dictionary is large, so its lookup tables are built the first time a board is needed, not when the game opens.
let DICT = null, PREFIX = null, EASY = null, EASYSET = null;
function ready() {
  if (DICT) return;
  DICT = new Set(WORDS.split(' ')); EASY = COMMON.split(' '); EASYSET = new Set(EASY); PREFIX = new Set();
  for (const w of DICT) for (let i = 1; i < w.length; i++) PREFIX.add(w.slice(0, i));
}
export function isWord(w) { ready(); return DICT.has(w); }
export function isCommon(w) { ready(); return EASYSET.has(w); }
export function dictionarySize() { ready(); return DICT.size; }

export function rng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function neighbours(i, n) { const r = Math.floor(i / n), c = i % n, out = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; const rr = r + dr, cc = c + dc; if (rr >= 0 && cc >= 0 && rr < n && cc < n) out.push(rr * n + cc); } return out; }
export function adjacent(a, b, n) { return a !== b && Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1 && Math.abs(a % n - b % n) <= 1; }

// A word as tiles: "quiet" is QU-I-E-T. Returns null for a Q with no U, which no tile can spell.
export function tilesOf(word) { const out = []; for (let i = 0; i < word.length; i++) { if (word[i] === 'q') { if (word[i + 1] !== 'u') return null; out.push('qu'); i++; } else out.push(word[i]); } return out; }

// Every word on the board (`cells` is an array of tiles), each with one path that spells it.
export function solve(cells, n, minLen = 3) {
  ready();
  const found = new Map(), path = [], used = new Uint8Array(n * n), max = WORD_RULES.maxLen;
  const walk = (i, str) => {
    str += cells[i]; if (str.length > max) return;
    const word = DICT.has(str), more = PREFIX.has(str); if (!word && !more) return;
    used[i] = 1; path.push(i);
    if (word && str.length >= minLen && !found.has(str)) found.set(str, path.slice());
    if (more) for (const j of neighbours(i, n)) if (!used[j]) walk(j, str);
    used[i] = 0; path.pop();
  };
  for (let i = 0; i < n * n; i++) walk(i, '');
  return found;
}

// What a path spells. A wild tile takes whichever letter makes a word (an everyday word if there is one); null when nothing fits.
export function readPath(cells, path, wild = -1) {
  ready();
  if (wild < 0 || !path.includes(wild)) { const raw = path.map(i => cells[i]).join(''); return DICT.has(raw) ? raw : null; }
  const at = path.indexOf(wild), head = path.slice(0, at).map(i => cells[i]).join(''), tail = path.slice(at + 1).map(i => cells[i]).join(''); let best = null;
  for (let c = 97; c <= 122; c++) { const w = head + String.fromCharCode(c) + tail; if (DICT.has(w) && (!best || (EASYSET.has(w) && !EASYSET.has(best)))) best = w; }
  return best;
}

const FREQ = 'eeeeeeeeeeeeaaaaaaaaaiiiiiiiioooooooonnnnnnrrrrrrttttttllllssssuuuuddddgggbbccmmppffhhvvwwyykjxqz';
const tile = ch => (ch === 'q' ? 'qu' : ch);
function place(grid, n, word, rand) {
  const t = tilesOf(word); if (!t) return null;
  for (let tries = 0; tries < 60; tries++) {
    const path = [Math.floor(rand() * n * n)]; let ok = !grid[path[0]] || grid[path[0]] === t[0];
    for (let k = 1; ok && k < t.length; k++) {
      const opts = neighbours(path[k - 1], n).filter(j => !path.includes(j) && (!grid[j] || grid[j] === t[k]));
      if (!opts.length) ok = false; else path.push(opts[Math.floor(rand() * opts.length)]);
    }
    if (ok) { path.forEach((i, k) => { grid[i] = t[k]; }); return path; }
  }
  return null;
}

// How rich a board is. Only everyday words count toward "enough", so no board depends on obscure entries.
export function measure(cells, n, minLen = 3, skip) {
  const all = solve(cells, n, minLen); let easyScore = 0, easyCount = 0;
  for (const w of all.keys()) if (EASYSET.has(w) && !(skip && skip.has(w))) { easyScore += wordPoints(w.length, minLen); easyCount++; }
  return { all, easyScore, easyCount };
}
export function enough(m, target) { return m.easyCount >= 12 && m.easyScore >= target * 2; }

export function makeBoard({ size, target, seed, minLen = 3, must = [] }) {
  ready();
  const rand = rng(seed), pool = EASY.filter(w => w.length >= Math.max(4, minLen) && w.length <= (size === 4 ? 6 : 7));
  let best = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    const grid = new Array(size * size).fill('');
    if (must.some(w => !place(grid, size, w, rand))) continue;
    for (let k = 0, seeds = size === 4 ? 3 : 6; k < seeds; k++) place(grid, size, pool[Math.floor(rand() * pool.length)], rand);
    for (let i = 0; i < grid.length; i++) if (!grid[i]) grid[i] = tile(FREQ[Math.floor(rand() * FREQ.length)]);
    const m = measure(grid, size, minLen);
    if (must.some(w => !m.all.has(w))) continue;
    if (!best || m.easyScore > best.m.easyScore) best = { cells: grid, m };
    if (enough(m, target)) break;
  }
  return best && { cells: best.cells, size, words: best.m.all, easyScore: best.m.easyScore, easyCount: best.m.easyCount };
}

// Oni's Shuffle: the same tiles in new places, and still enough words left to reach the target.
export function shuffleBoard(cells, size, need, found, seed, minLen = 3) {
  const rand = rng(seed), arr = cells.slice(), was = cells.join(','); let best = null;
  for (let attempt = 0; attempt < 300; attempt++) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    if (arr.join(',') === was) continue;
    const m = measure(arr, size, minLen, found);
    if (!best || m.easyScore > best.m.easyScore) best = { cells: arr.slice(), m };
    if (m.easyCount >= 8 && m.easyScore >= need * 2) break;
  }
  if (best && best.m.easyScore >= need * 1.5) return { cells: best.cells, words: best.m.all };
  const fresh = makeBoard({ size, target: Math.max(need, 150), seed: seed + 17, minLen }); // these tiles cannot do it: deal new ones
  return { cells: fresh.cells, words: fresh.words };
}

// A word still to find, for hints: everyday words first, longer ones first among those.
export function hintWord(words, found, rand = Math.random) {
  ready();
  const open = [...words.keys()].filter(w => !found.has(w)); if (!open.length) return null;
  const easy = open.filter(w => EASYSET.has(w)), from = easy.length ? easy : open;
  from.sort((a, b) => b.length - a.length);
  const top = from.slice(0, Math.max(1, Math.ceil(from.length / 3)));
  const w = top[Math.floor(rand() * top.length)]; return { word: w, path: words.get(w) };
}
