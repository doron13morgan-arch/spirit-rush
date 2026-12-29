// MKYŌ: Rival Grounds — puzzle rules.
// Pure logic: no drawing, no DOM, no clock. Same seed + same moves = same result,
// so this file can be ported to Unity/C# line for line and replayed on a server later.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pairs of elements that react when both are matched during one move.
export const REACTIONS = [
  { id: 'conduct', a: 'storm', b: 'water', name: 'Conductive Chain' },
  { id: 'wildfire', a: 'ember', b: 'leaf', name: 'Wildfire' },
  { id: 'steam', a: 'ember', b: 'water', name: 'Steam' },
  { id: 'plasma', a: 'storm', b: 'ember', name: 'Plasma Burst' },
  { id: 'overgrowth', a: 'leaf', b: 'water', name: 'Overgrowth' },
];

const key = (r, c) => r * 16 + c;

export class Board {
  constructor({ w = 8, h = 8, types, seed = 1, holes = [], corrupt = [] }) {
    this.w = w; this.h = h; this.types = types.slice();
    this.rng = makeRng(seed);
    this.nextId = 1;
    this.hole = new Set(holes.map(([r, c]) => key(r, c)));
    this.corrupt = new Set(corrupt.map(([r, c]) => key(r, c)));
    this.cells = [];
    for (let r = 0; r < h; r++) this.cells.push(new Array(w).fill(null));
    this.fill();
  }

  inside(r, c) { return r >= 0 && c >= 0 && r < this.h && c < this.w && !this.hole.has(key(r, c)); }
  at(r, c) { return this.inside(r, c) ? this.cells[r][c] : null; }
  isCorrupt(r, c) { return this.corrupt.has(key(r, c)); }
  randomType() { return this.types[Math.floor(this.rng() * this.types.length)]; }
  newTile(type) { return { id: this.nextId++, type, special: null }; }

  fill() {
    for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) {
      if (!this.inside(r, c)) continue;
      let type, guard = 0;
      do { type = this.randomType(); guard++; }
      while (guard < 40 && (
        (this.typeAt(r, c - 1) === type && this.typeAt(r, c - 2) === type) ||
        (this.typeAt(r - 1, c) === type && this.typeAt(r - 2, c) === type) ||
        (this.typeAt(r - 1, c) === type && this.typeAt(r, c - 1) === type && this.typeAt(r - 1, c - 1) === type)));
      this.cells[r][c] = this.newTile(type);
    }
    if (!this.findMove()) this.shuffle();
  }

  typeAt(r, c) { const t = this.at(r, c); return t ? t.type : null; }

  // ---- match detection -------------------------------------------------
  findGroups() {
    const { w, h } = this;
    const runs = [];
    for (let r = 0; r < h; r++) {
      let c = 0;
      while (c < w) {
        const t = this.typeAt(r, c); let e = c + 1;
        if (t) while (e < w && this.typeAt(r, e) === t) e++;
        if (t && e - c >= 3) runs.push({ type: t, dir: 'h', cells: Array.from({ length: e - c }, (_, i) => [r, c + i]) });
        c = e;
      }
    }
    for (let c = 0; c < w; c++) {
      let r = 0;
      while (r < h) {
        const t = this.typeAt(r, c); let e = r + 1;
        if (t) while (e < h && this.typeAt(e, c) === t) e++;
        if (t && e - r >= 3) runs.push({ type: t, dir: 'v', cells: Array.from({ length: e - r }, (_, i) => [r + i, c]) });
        r = e;
      }
    }
    for (let r = 0; r < h - 1; r++) for (let c = 0; c < w - 1; c++) {
      const t = this.typeAt(r, c);
      if (t && this.typeAt(r, c + 1) === t && this.typeAt(r + 1, c) === t && this.typeAt(r + 1, c + 1) === t)
        runs.push({ type: t, dir: 'sq', cells: [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]] });
    }
    // merge runs that share a cell into one group
    const groups = [];
    for (const run of runs) {
      const hit = groups.filter(g => g.type === run.type && run.cells.some(([r, c]) => g.set.has(key(r, c))));
      let g = hit[0];
      if (!g) { g = { type: run.type, set: new Set(), cells: [], runs: [] }; groups.push(g); }
      for (const other of hit.slice(1)) {
        for (const cell of other.cells) if (!g.set.has(key(cell[0], cell[1]))) { g.set.add(key(cell[0], cell[1])); g.cells.push(cell); }
        g.runs.push(...other.runs); groups.splice(groups.indexOf(other), 1);
      }
      for (const cell of run.cells) if (!g.set.has(key(cell[0], cell[1]))) { g.set.add(key(cell[0], cell[1])); g.cells.push(cell); }
      g.runs.push(run);
    }
    for (const g of groups) g.shape = this.shapeOf(g);
    return groups;
  }

  shapeOf(g) {
    const lines = g.runs.filter(r => r.dir !== 'sq');
    const longest = lines.reduce((m, r) => Math.max(m, r.cells.length), 0);
    if (longest >= 5) return 'core';
    if (lines.some(r => r.dir === 'h') && lines.some(r => r.dir === 'v')) return 'burst';
    if (longest === 4) return lines.find(r => r.cells.length === 4).dir === 'h' ? 'lineH' : 'lineV';
    if (g.runs.some(r => r.dir === 'sq')) return 'spirit';
    return null;
  }

  // ---- moves -----------------------------------------------------------
  adjacent(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1; }

  swapCells(a, b) {
    const t = this.cells[a[0]][a[1]]; this.cells[a[0]][a[1]] = this.cells[b[0]][b[1]]; this.cells[b[0]][b[1]] = t;
  }

  // Would swapping a and b do anything? (used for hints and dead-board checks)
  moveWorks(a, b) {
    const ta = this.at(a[0], a[1]), tb = this.at(b[0], b[1]);
    if (!ta || !tb) return false;
    if (ta.special === 'core' || tb.special === 'core') return true;
    if (ta.special && tb.special) return true;
    this.swapCells(a, b);
    const ok = this.findGroups().some(g => g.set.has(key(a[0], a[1])) || g.set.has(key(b[0], b[1])));
    this.swapCells(a, b);
    return ok;
  }

  // A swap that makes a group of four or more, if the board has one.
  findBigMove() {
    const big = (a, b) => { this.swapCells(a, b); const ok = this.findGroups().some(g => g.set.size >= 4 && (g.set.has(key(a[0], a[1])) || g.set.has(key(b[0], b[1])))); this.swapCells(a, b); return ok; };
    for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) {
      const t = this.at(r, c); if (!t || t.special) continue;
      const right = this.at(r, c + 1), down = this.at(r + 1, c);
      if (right && !right.special && big([r, c], [r, c + 1])) return [[r, c], [r, c + 1]];
      if (down && !down.special && big([r, c], [r + 1, c])) return [[r, c], [r + 1, c]];
    }
    return null;
  }
  findMove() {
    for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) {
      if (!this.at(r, c)) continue;
      if (this.at(r, c + 1) && this.moveWorks([r, c], [r, c + 1])) return [[r, c], [r, c + 1]];
      if (this.at(r + 1, c) && this.moveWorks([r, c], [r + 1, c])) return [[r, c], [r + 1, c]];
    }
    return null;
  }

  shuffle() {
    const spots = [];
    for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) if (this.at(r, c)) spots.push([r, c]);
    for (let tries = 0; tries < 60; tries++) {
      const tiles = spots.map(([r, c]) => this.cells[r][c]);
      for (let i = tiles.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
      spots.forEach(([r, c], i) => { this.cells[r][c] = tiles[i]; });
      if (this.findGroups().length === 0 && this.findMove()) return true;
    }
    // last resort: fresh tiles
    for (const [r, c] of spots) this.cells[r][c] = null;
    this.fill();
    return true;
  }

  // Player swap. Returns { valid, steps } where steps drive the animation.
  swap(a, b) {
    if (!this.adjacent(a, b) || !this.at(a[0], a[1]) || !this.at(b[0], b[1])) return { valid: false, steps: [] };
    const ta = this.at(a[0], a[1]), tb = this.at(b[0], b[1]);
    this.swapCells(a, b);
    const first = new Map();
    const add = (r, c, by) => { if (this.at(r, c) && !first.has(key(r, c))) first.set(key(r, c), { r, c, by }); };
    let boostType = null;
    if (ta.special === 'core' || tb.special === 'core') {
      const other = ta.special === 'core' ? tb : ta;
      boostType = other.special === 'core' ? null : other.type;
      add(a[0], a[1], 'core'); add(b[0], b[1], 'core');
    } else if (ta.special && tb.special) {
      add(a[0], a[1], 'combo'); add(b[0], b[1], 'combo');
    } else if (!this.findGroups().some(g => g.set.has(key(a[0], a[1])) || g.set.has(key(b[0], b[1])))) {
      this.swapCells(a, b);
      return { valid: false, steps: [] };
    }
    return { valid: true, steps: this.resolve([...first.values()], { focus: [b, a], boostType }) };
  }

  // Ability or reaction: clear these cells outright, then cascade.
  blast(cells, by = 'ability') {
    const list = [];
    const seen = new Set();
    for (const [r, c] of cells) if (this.at(r, c) && !seen.has(key(r, c))) { seen.add(key(r, c)); list.push({ r, c, by }); }
    return this.resolve(list, { focus: [] });
  }

  // ---- resolution ------------------------------------------------------
  resolve(initial, ctx) {
    const steps = [];
    const matchedTypes = new Set();
    const fired = new Set();
    let combo = 0;
    let pending = initial;
    for (let guard = 0; guard < 60; guard++) {
      const groups = this.findGroups();
      if (!groups.length && !pending.length) break;
      combo++;
      const clear = new Map();
      const created = [];
      const reactions = [];
      const mark = (r, c, by) => { if (this.at(r, c) && !clear.has(key(r, c))) { clear.set(key(r, c), { r, c, by }); return true; } return false; };
      for (const p of pending) mark(p.r, p.c, p.by);
      pending = [];

      for (const g of groups) {
        for (const [r, c] of g.cells) mark(r, c, 'match');
        matchedTypes.add(g.type);
        if (g.shape) {
          let spot = g.cells[Math.floor(g.cells.length / 2)];
          for (const f of ctx.focus) if (g.set.has(key(f[0], f[1]))) { spot = f; break; }
          created.push({ r: spot[0], c: spot[1], type: g.type, special: g.shape });
        }
      }

      // elemental reactions: both elements matched during this move
      for (const rx of REACTIONS) {
        if (fired.has(rx.id) || !matchedTypes.has(rx.a) || !matchedTypes.has(rx.b)) continue;
        fired.add(rx.id);
        const cells = this.reactionCells(rx.id, groups);
        if (!cells.length) continue;
        reactions.push({ id: rx.id, name: rx.name, cells });
        for (const [r, c] of cells) mark(r, c, rx.id);
      }

      // specials caught in the clear set go off, possibly chaining
      const queue = [...clear.values()];
      while (queue.length) {
        const cell = queue.shift();
        const t = this.at(cell.r, cell.c);
        if (!t || !t.special || cell.fired) continue;
        cell.fired = true; cell.special = t.special;
        for (const [r, c] of this.specialCells(t, cell.r, cell.c, ctx)) {
          if (mark(r, c, t.special)) queue.push(clear.get(key(r, c)));
        }
      }

      // apply
      const cleared = [];
      const counts = {};
      let cleansed = 0;
      const createdAt = new Map(created.map(k => [key(k.r, k.c), k]));
      for (const cell of clear.values()) {
        const t = this.cells[cell.r][cell.c];
        counts[t.type] = (counts[t.type] || 0) + 1;
        let wasCorrupt = false;
        if (this.corrupt.delete(key(cell.r, cell.c))) { cleansed++; wasCorrupt = true; }
        cleared.push({ r: cell.r, c: cell.c, id: t.id, type: t.type, special: cell.special || null, by: cell.by, wasCorrupt });
        this.cells[cell.r][cell.c] = null;
      }
      const born = [];
      for (const k of createdAt.values()) {
        if (this.cells[k.r][k.c]) continue;
        const t = this.newTile(k.type); t.special = k.special;
        this.cells[k.r][k.c] = t;
        born.push({ r: k.r, c: k.c, id: t.id, type: t.type, special: t.special });
      }
      steps.push({ kind: 'clear', combo, cleared, created: born, reactions, counts, cleansed, groups: groups.map(g => ({ type: g.type, size: g.cells.length, shape: g.shape })) });
      steps.push(this.gravity());
    }
    let reshuffled = false;
    if (!this.findMove()) { this.shuffle(); reshuffled = true; }
    if (reshuffled) steps.push({ kind: 'shuffle', layout: this.snapshot() });
    return steps;
  }

  specialCells(t, r, c, ctx) {
    const out = [];
    if (t.special === 'lineH') for (let x = 0; x < this.w; x++) out.push([r, x]);
    else if (t.special === 'lineV') for (let y = 0; y < this.h; y++) out.push([y, c]);
    else if (t.special === 'burst') { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out.push([r + dy, c + dx]); }
    else if (t.special === 'spirit') {
      // the little spirit runs off and collects three more tiles, corrupted ground first
      const pool = [];
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.at(y, x) && (y !== r || x !== c)) pool.push([y, x]);
      const dirty = pool.filter(([y, x]) => this.isCorrupt(y, x));
      const from = dirty.length >= 3 ? dirty : pool;
      for (let i = 0; i < 3 && from.length; i++) out.push(from.splice(Math.floor(this.rng() * from.length), 1)[0]);
    } else if (t.special === 'core') {
      let type = ctx && ctx.boostType;
      if (!type) {
        const tally = {};
        for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const q = this.at(y, x); if (q && !q.special) tally[q.type] = (tally[q.type] || 0) + 1; }
        type = Object.keys(tally).sort((p, q) => tally[q] - tally[p])[0];
      }
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.typeAt(y, x) === type) out.push([y, x]);
    }
    return out.filter(([y, x]) => this.inside(y, x));
  }

  reactionCells(id, groups) {
    const all = (type) => { const o = []; for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) if (this.typeAt(r, c) === type) o.push([r, c]); return o; };
    const of = (type) => groups.filter(g => g.type === type).flatMap(g => g.cells);
    const near = (cells, reach) => { const o = []; for (const [r, c] of cells) for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) if (this.inside(r + dy, c + dx)) o.push([r + dy, c + dx]); return o; };
    if (id === 'conduct') return all('water');
    if (id === 'overgrowth') return all('seed');
    if (id === 'wildfire') { const src = of('ember').length ? of('ember') : of('leaf'); return src.flatMap(([r, c]) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]).filter(([r, c]) => this.inside(r, c)); }
    if (id === 'plasma') { const src = [...of('storm'), ...of('ember')]; const mid = src[Math.floor(src.length / 2)]; return mid ? near([mid], 1) : []; }
    if (id === 'steam') {
      const pool = [];
      for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) if (this.at(r, c)) pool.push([r, c]);
      const dirty = pool.filter(([r, c]) => this.isCorrupt(r, c));
      const from = dirty.length ? dirty : pool, out = [];
      for (let i = 0; i < 5 && from.length; i++) out.push(from.splice(Math.floor(this.rng() * from.length), 1)[0]);
      return out;
    }
    return [];
  }

  gravity() {
    const moves = [], spawns = [];
    for (let c = 0; c < this.w; c++) {
      const rows = [];
      for (let r = this.h - 1; r >= 0; r--) if (this.inside(r, c)) rows.push(r);
      let write = 0;
      for (let i = 0; i < rows.length; i++) {
        const t = this.cells[rows[i]][c];
        if (!t) continue;
        if (i !== write) { this.cells[rows[write]][c] = t; this.cells[rows[i]][c] = null; moves.push({ id: t.id, c, from: rows[i], to: rows[write] }); }
        write++;
      }
      let n = 0;
      for (let i = write; i < rows.length; i++) {
        const t = this.newTile(this.randomType());
        this.cells[rows[i]][c] = t; n++;
        spawns.push({ id: t.id, type: t.type, special: null, c, to: rows[i], from: -n });
      }
    }
    return { kind: 'fall', moves, spawns };
  }

  snapshot() {
    const out = [];
    for (let r = 0; r < this.h; r++) for (let c = 0; c < this.w; c++) { const t = this.at(r, c); if (t) out.push({ r, c, id: t.id, type: t.type, special: t.special }); }
    return out;
  }
}
