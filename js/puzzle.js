// Puzzle screen: draws the board, handles touch, runs abilities and the rival duel.
// All rules come from board.js; this file only animates what the rules report.
import { Board } from './board.js';
import { TILES, CHARACTERS, ENERGY, COLORS, DUEL, FLOW } from './config.js';
import { Tweens, Particles, ease, makeTileSprites, tileIcon, drawSpecial, drawBurst, drawLayer, drawCell, roundRect, drawActor, playClip, speech, INK } from './art.js';
import { sfx, buzz } from './audio.js';

const $ = id => document.getElementById(id);
const SCENES = { 'Home Island': 'farm', Stormwood: 'grove', 'Hollow Grove': 'grove', Moonwater: 'grove', Emberlands: 'ember', 'The Crossroads': 'market', 'Rival challenge': 'market' };
const SKY = { farm: ['#DCE9E4', '#F6EFD9'], grove: ['#CBD3EA', '#EDE9DC'], ember: ['#F3D2B8', '#F8EBD6'], market: ['#E3DAEC', '#F7EEDC'] };
const FACING = { panther: 1, oni: -1 }; // which way each illustration looks

const TAUNTS = {
  panther: ['Too slow.', 'Obviously.', 'I planned that.', 'Watch closely.'],
  oni: ['HA!', 'Mine now!', 'Boom.', 'Smells like winning.'],
};
const GRUMBLES = { panther: ['Luck.', 'Hmph.', 'Unrefined.'], oni: ['Hey!', 'No fair!', 'Grr.'] };
const pick = list => list[Math.floor(Math.random() * list.length)];

const CHEERS = ['Nice!', 'Sweet!', 'Fierce!', 'Savage!', 'Unreal!', 'LEGENDARY!'];

export class Puzzle {
  constructor(app) {
    this.app = app;
    this.canvas = $('pz-canvas'); this.ctx = this.canvas.getContext('2d');
    this.tw = new Tweens(); this.fxp = new Particles();
    this.views = new Map(); this.fx = [];
    this.running = false; this.last = 0;
    this.bindInput();
    $('pz-pause').addEventListener('click', () => this.pause());
    ['pz-a0', 'pz-a1'].forEach((id, i) => $(id).addEventListener('click', () => this.pressAbility(i)));
    $('pz-ult').addEventListener('click', () => this.pressUltimate());
    new ResizeObserver(() => this.layout()).observe(this.canvas.parentElement);
  }

  // ---------- setup ----------
  start(spec) {
    const s = this.app.state;
    this.spec = spec; this.level = spec.level;
    this.me = CHARACTERS[s.char]; this.meId = s.char; this.rivalId = this.me.rival; this.rival = CHARACTERS[this.rivalId];
    this.board = new Board({ types: this.level.types, seed: this.level.fixedSeed ? this.level.seed : this.level.seed + s.plays * 7919, holes: this.level.holes || [], corrupt: this.level.corrupt || [] });
    s.plays++;
    this.tw.clear(); this.views.clear(); this.fx.length = 0; this.fxp.list.length = 0;
    for (const t of this.board.snapshot()) this.views.set(t.id, this.makeView(t, t.r, t.c));
    this.moves = this.level.moves; this.movesStart = this.moves;
    this.goals = this.level.goals.map(g => ({ ...g, have: 0 }));
    this.duel = this.goals.find(g => g.kind === 'rival') || null;
    this.collected = {}; this.points = 0; this.stats = { reactions: 0 }; this.bonusGiven = false;
    this.energy = 0; this.ult = 0; this.shield = 0;
    this.hpMax = DUEL.playerHp; this.hp = this.hpMax;
    this.rivalHp = this.duel ? this.duel.hp : 0; this.rivalTimer = this.duel ? this.duel.every : 0;
    this.busy = false; this.ended = false; this.targeting = null; this.selected = null; this.drag = null;
    this.idle = 0; this.hint = null; this.shake = 0; this.bubble = null; this.tutStep = this.level.tutorial && !s.tutorialDone ? 0 : -1;
    this.actors = {
      me: { h: 0, lift: 0, sx: 1, sy: 1, tilt: 0, shake: 0 },
      rival: { h: 0, lift: 0, sx: 1, sy: 1, tilt: 0, shake: 0 },
    };
    // meals cooked at home are eaten automatically
    const notes = [];
    this.app.save();

    $('pz-place').textContent = this.level.place;
    $('pz-name').textContent = this.level.name;
    this.buildGoals(); this.buildAbilities(); this.refreshHud();
    this.coach(notes.length ? notes.join(' · ') : this.level.note);
    if (this.tutStep === 0) this.coach('Drag a tile onto its neighbour to line up three of a kind.');
    this.layout();
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(t => this.frame(t)); }
  }

  stop() { this.running = false; this.tw.clear(); }

  makeView(t, r, c) { return { id: t.id, type: t.type, special: t.special, x: c, y: r, ox: 0, oy: 0, sx: 1, sy: 1, alpha: 1, rot: 0 }; }

  layout() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    this.W = box.width; this.H = box.height; this.dpr = dpr;
    this.canvas.width = Math.round(box.width * dpr); this.canvas.height = Math.round(box.height * dpr);
    const pad = 8, size = Math.floor(Math.min(this.W - pad * 2, this.H * 0.7 - pad * 2, 540));
    this.pad = pad; this.cell = size / 8; this.bx = (this.W - size) / 2; this.by = this.H - size - pad;
    this.sceneH = Math.max(70, this.by - pad - 8);
    this.sprites = makeTileSprites(this.cell * dpr);
  }

  buildGoals() {
    const box = $('pz-goals'); box.textContent = '';
    for (const g of this.goals) {
      const chip = document.createElement('div'); chip.className = 'goal';
      if (g.kind === 'collect') chip.append(tileIcon(g.type, 26));
      else { const tag = document.createElement('span'); tag.className = 'goal__tag'; tag.textContent = g.kind === 'cleanse' ? 'Heal soil' : 'Beat ' + this.rival.name; chip.append(tag); }
      const n = document.createElement('strong'); chip.append(n); g.el = n; g.chip = chip;
      box.append(chip);
    }
    const sc = document.createElement('div'); sc.className = 'goal goal--score';
    sc.innerHTML = '<span class="goal__tag">Score</span><strong id="pz-score">0</strong>'; box.append(sc);
  }

  buildAbilities() {
    this.me.abilities.forEach((a, i) => {
      const b = $('pz-a' + i);
      b.innerHTML = `<span class="ab__fill"></span><span class="ab__name">${a.name}</span><span class="ab__cost">${a.cost}</span>`;
      b.title = a.hint;
    });
    $('pz-ult').innerHTML = `<span class="ab__fill"></span><span class="ab__name">${this.me.ultimate.name}</span><span class="ab__cost">Ultimate</span>`;
    $('pz-ult').title = this.me.ultimate.hint;
  }

  refreshHud() {
    $('pz-moves').textContent = this.moves; $('pz-moves-box').classList.toggle('is-low', this.moves <= 3);
    const sc = $('pz-score'); if (sc) sc.textContent = this.points;
    for (const g of this.goals) {
      let left;
      if (g.kind === 'collect') left = Math.max(0, g.n - g.have);
      else if (g.kind === 'cleanse') left = this.board.corrupt.size;
      else left = Math.max(0, Math.ceil(this.rivalHp));
      g.done = left <= 0;
      g.el.textContent = g.done ? 'Done' : left;
      g.chip.classList.toggle('is-done', g.done);
    }
    this.me.abilities.forEach((a, i) => {
      const b = $('pz-a' + i), ready = this.energy >= a.cost;
      b.style.setProperty('--fill', Math.min(1, this.energy / a.cost));
      b.classList.toggle('is-ready', ready); b.classList.toggle('is-armed', this.targeting === a);
      b.setAttribute('aria-disabled', ready ? 'false' : 'true');
    });
    const u = $('pz-ult'), ready = this.ult >= ENERGY.ultMax;
    u.style.setProperty('--fill', Math.min(1, this.ult / ENERGY.ultMax));
    u.classList.toggle('is-ready', ready); u.setAttribute('aria-disabled', ready ? 'false' : 'true');
  }

  // The match-four lesson needs a four to exist. If the board has none, three pieces quietly change kind to set one up.
  plantFour() {
    const b = this.board, types = this.level.types;
    for (let r = 1; r < b.h; r++) for (let c = 0; c + 3 < b.w; c++) {
      const spots = [[r, c], [r, c + 1], [r, c + 3], [r - 1, c + 2]], cells = spots.map(([y, x]) => b.at(y, x)), gap = b.at(r, c + 2);
      if (cells.some(t => !t || t.special) || !gap || gap.special) continue;
      for (const type of types) {
        if (gap.type === type) continue;
        const old = cells.map(t => t.type); cells.forEach(t => { t.type = type; });
        if (!b.findGroups().length && b.findBigMove()) { for (const t of cells) { const v = this.views.get(t.id); if (v) { v.type = type; v.sx = v.sy = 0.4; this.tw.to(v, { sx: 1, sy: 1 }, 260, ease.back); } } this.hint = null; return true; }
        cells.forEach((t, i) => { t.type = old[i]; });
      }
    }
    return false;
  }
  // Show me: outline the two pieces to swap.
  demo(four) { if (this.busy || this.ended) return; this.ghost = true; this.hint = (four && this.board.findBigMove()) || this.board.findMove(); this.idle = 0; if (four && !this.board.findBigMove()) this.coach('No four on the board yet. Make any match and look again.'); }
  coach(text) { $('pz-coach').textContent = text || ''; }

  // ---------- input ----------
  cellAt(px, py) {
    const c = Math.floor((px - this.bx) / this.cell), r = Math.floor((py - this.by) / this.cell);
    return this.board.at(r, c) ? [r, c] : null;
  }

  bindInput() {
    const pos = e => { const b = this.canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    this.canvas.addEventListener('pointerdown', e => {
      if (!this.board || this.busy || this.ended) return;
      const [x, y] = pos(e); const cell = this.cellAt(x, y);
      this.idle = 0; this.hint = null; this.ghost = false;
      if (!cell) { if (y < this.by) this.pokeActor(x); return; }
      if (this.targeting) { this.fireAbility(this.targeting, cell); return; }
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      this.drag = { cell, x0: x, y0: y, axis: null, other: null, d: 0 };
    });
    this.canvas.addEventListener('pointermove', e => {
      const d = this.drag; if (!d || this.busy) return;
      const [x, y] = pos(e); const dx = (x - d.x0) / this.cell, dy = (y - d.y0) / this.cell;
      if (!d.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 0.14) d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (!d.axis) return;
      let v = Math.max(-1, Math.min(1, d.axis === 'x' ? dx : dy));
      const dir = Math.sign(v) || 1;
      const other = d.axis === 'x' ? [d.cell[0], d.cell[1] + dir] : [d.cell[0] + dir, d.cell[1]];
      const has = !!this.board.at(other[0], other[1]);
      if (d.other && (!has || d.other[0] !== other[0] || d.other[1] !== other[1])) this.setOffset(d.other, 0, 0);
      d.other = has ? other : null;
      if (!has) v *= 0.18;
      d.d = v;
      this.setOffset(d.cell, d.axis === 'x' ? v : 0, d.axis === 'y' ? v : 0);
      if (has) this.setOffset(other, d.axis === 'x' ? -v : 0, d.axis === 'y' ? -v : 0);
    });
    const up = () => {
      const d = this.drag; if (!d) return; this.drag = null;
      if (d.axis && d.other && Math.abs(d.d) > 0.36) { this.selected = null; this.trySwap(d.cell, d.other); return; }
      if (d.axis) { this.springBack(d.cell); if (d.other) this.springBack(d.other); return; }
      this.tap(d.cell);
    };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
  }

  viewAt(cell) { const t = this.board.at(cell[0], cell[1]); return t ? this.views.get(t.id) : null; }
  setOffset(cell, ox, oy) { const v = this.viewAt(cell); if (v) { v.ox = ox; v.oy = oy; } }
  springBack(cell) { const v = this.viewAt(cell); if (v) this.tw.to(v, { ox: 0, oy: 0 }, 160, ease.out); }

  tap(cell) {
    const s = this.selected;
    if (s && this.board.adjacent(s, cell)) { this.selected = null; this.trySwap(s, cell); return; }
    this.selected = s && s[0] === cell[0] && s[1] === cell[1] ? null : cell;
    sfx.tap();
    const v = this.viewAt(cell); if (v) { v.sx = v.sy = 0.9; this.tw.to(v, { sx: 1, sy: 1 }, 140, ease.out); }
  }

  async trySwap(a, b) {
    if (this.busy || this.ended) return;
    this.busy = true;
    const va = this.viewAt(a), vb = this.viewAt(b);
    // fold the finger offset into the position so the slide continues from where the finger left it
    for (const v of [va, vb]) { v.x += v.ox; v.y += v.oy; v.ox = 0; v.oy = 0; }
    const res = this.board.swap(a, b);
    sfx.swap();
    await Promise.all([this.tw.to(va, { x: b[1], y: b[0] }, 105, ease.out), this.tw.to(vb, { x: a[1], y: a[0] }, 105, ease.out)]);
    if (!res.valid) {
      sfx.nope(); buzz(8);
      await Promise.all([this.tw.to(va, { x: a[1], y: a[0] }, 150, ease.inOut), this.tw.to(vb, { x: b[1], y: b[0] }, 150, ease.inOut)]);
      this.busy = false; return;
    }
    if (!this.app.tut.freeMoves()) this.moves--; // the first lessons cost nothing
    this.bonusGiven = false; this.refreshHud();
    await this.play(res.steps);
    await this.afterMove(true);
    this.busy = false;
  }

  // ---------- animation of rule steps ----------
  async play(steps) {
    for (const step of steps) {
      if (step.kind === 'clear') await this.playClear(step);
      else if (step.kind === 'fall') await this.playFall(step);
      else if (step.kind === 'shuffle') await this.playShuffle(step);
    }
  }

  cx(c) { return this.bx + (c + 0.5) * this.cell; }
  cy(r) { return this.by + (r + 0.5) * this.cell; }

  async playClear(step) {
    const jobs = [], n = step.cleared.length;
    for (const rx of step.reactions) { this.banner(rx.name); sfx.reaction(); this.stats.reactions++; }
    if (step.cleared.some(k => k.special)) sfx.special();
    sfx.match(step.combo); buzz(n >= 9 ? 20 : 8);
    if (n >= 9 || step.combo >= 2) this.kick(Math.min(9, 2 + step.combo * 1.5 + (n >= 9 ? 2 : 0)));
    for (const k of step.cleared) {
      const v = this.views.get(k.id); if (!v) continue;
      this.fx.push({ kind: 'pop', r: k.r, c: k.c, t: 0, dur: 240, color: TILES[k.type].color }); this.fx.push({ kind: 'shards', r: k.r, c: k.c, t: 0, dur: 330, type: k.type });
      if (k.special === 'lineH' || k.special === 'lineV') this.fx.push({ kind: 'beam', r: k.r, c: k.c, dir: k.special, t: 0, dur: 240, color: TILES[k.type].color });
      if (k.special === 'burst' || k.special === 'core') this.fx.push({ kind: 'ring', r: k.r, c: k.c, t: 0, dur: 320, color: TILES[k.type].color, size: k.special === 'core' ? 5 : 2 });
      jobs.push(this.tw.to(v, { sx: 1.16, sy: 1.16 }, 40, ease.out)
        .then(() => this.tw.to(v, { sx: 0, sy: 0 }, 85, ease.in))
        .then(() => this.views.delete(k.id)));
    }
    for (const k of step.created) {
      const v = this.makeView(k, k.r, k.c); v.sx = v.sy = 0; this.views.set(k.id, v);
      jobs.push(this.tw.to(v, { sx: 1, sy: 1 }, 200, ease.back, 70));
    }
    this.score(step);
    this.app.tut.emit('MATCH', { combo: step.combo, made: step.created.length > 0, spirit: step.created.some(k => k.special === 'spirit'), struck: step.cleared.some(k => k.special === 'lineH' || k.special === 'lineV') });
    await Promise.all(jobs);
  }

  async playFall(step) {
    // every tile falls under the same gravity, then settles once: no stagger, no wobble
    const jobs = [];
    const drop = (v, dist) => this.tw.to(v, { y: v.ty }, 45 + 68 * Math.sqrt(dist), ease.in)
      .then(() => { v.sy = 0.9; return this.tw.to(v, { sy: 1 }, 80, ease.out); });
    for (const m of step.moves) { const v = this.views.get(m.id); if (!v) continue; v.ty = m.to; jobs.push(drop(v, m.to - m.from)); }
    for (const sp of step.spawns) { const v = this.makeView(sp, sp.from, sp.c); v.ty = sp.to; this.views.set(sp.id, v); jobs.push(drop(v, sp.to - sp.from)); }
    await Promise.all(jobs);
    if (jobs.length) sfx.land();
  }

  async playShuffle(step) {
    this.banner('Shuffle', 'No moves left, so the board was mixed.');
    const jobs = [];
    for (const t of step.layout) {
      let v = this.views.get(t.id);
      if (!v) { v = this.makeView(t, t.r, t.c); v.sx = v.sy = 0; this.views.set(t.id, v); }
      v.type = t.type; v.special = t.special;
      jobs.push(this.tw.to(v, { x: t.c, y: t.r, sx: 1, sy: 1 }, 420, ease.inOut));
    }
    const live = new Set(step.layout.map(t => t.id));
    for (const id of [...this.views.keys()]) if (!live.has(id)) this.views.delete(id);
    await Promise.all(jobs);
  }

  banner(text, description = '', icon = '') { this.app.notify.push({ type: 'powerup', title: text, description, icon }); } // one shared notice area, never text across the board
  kick(amount) { if (this.app.state.settings.reduceMotion) return; this.shake = amount; this.tw.to(this, { shake: 0 }, 260, ease.out); }

  // Turn what was cleared into goals, energy, damage and reactions from the cast.
  score(step) {
    const own = this.me.element;
    const shrine = 1 + 0.15 * (this.app.state.buildings.shrine || 0);
    let total = 0;
    for (const type in step.counts) {
      const n = step.counts[type]; total += n;
      this.collected[type] = (this.collected[type] || 0) + n;
      for (const g of this.goals) if (g.kind === 'collect' && g.type === type) g.have += n;
      this.energy += n * (type === own ? ENERGY.perOwnTile : ENERGY.perOtherTile) * shrine;
    }
    this.energy = Math.min(ENERGY.max, this.energy + (step.combo - 1) * ENERGY.perCombo);
    this.points += total * FLOW.pointsPerTile * step.combo;
    // skill buys time: a 3-chain or a reaction trips the rival and hands you a move back
    if (!this.bonusGiven && !this.ended && (step.combo === FLOW.bonusMoveAtCombo || step.reactions.length)) {
      this.bonusGiven = true; this.moves++;
      this.app.notify.push({ type: 'reward', title: 'Extra moves', amount: 1, unit: 'move' });
      playClip(this.actors.rival, 'angry'); this.say('rival', pick(GRUMBLES[this.rivalId]), 200);
    }
    const before = this.ult;
    this.ult = Math.min(ENERGY.ultMax, this.ult + total * ENERGY.ultPerTile + (step.combo - 1) * ENERGY.ultPerCombo);
    if (before < ENERGY.ultMax && this.ult >= ENERGY.ultMax) { sfx.ready(); this.say('me', this.me.ultimate.name + '!'); }
    if (this.duel) {
      const ownN = step.counts[own] || 0;
      const dmg = ownN * DUEL.ownDmg + (total - ownN) * DUEL.otherDmg + (step.combo - 1) * DUEL.comboDmg;
      this.rivalHp = Math.max(0, this.rivalHp - dmg);
      this.hp = Math.min(this.hpMax, this.hp + (step.counts.water || 0) * DUEL.heal);
      this.shield = Math.min(30, this.shield + (step.counts.leaf || 0) * DUEL.shield);
      if (dmg > 0) { this.fxp.text(this.W * 0.78, this.sceneH * 0.5, '-' + Math.round(dmg), this.app.accent, 18); this.jolt('rival'); }
    }
    // one call-out at a time, above the board; nothing is written on the tiles
    const cheer = step.combo >= 2 ? CHEERS[Math.min(CHEERS.length - 1, step.combo - 2)] + '  ×' + step.combo : total >= 9 ? 'Boom!' : '';
    if (cheer) { this.fxp.list = this.fxp.list.filter(q => !q.cheer); this.fxp.text(this.W / 2, this.by - 14, cheer, this.app.accent, Math.min(28, 17 + step.combo * 2)); const last = this.fxp.list[this.fxp.list.length - 1]; if (last) last.cheer = true; }
    if (step.combo > (this.stats.bestChain || 0)) this.stats.bestChain = step.combo;
    if (step.combo === 2 || total >= 7) playClip(this.actors.me, 'pump');
    if (step.combo === 4) this.say('me', pick(TAUNTS[this.meId]));
    if (this.tutStep === 0) { this.tutStep = 1; this.coach(`Nice. ${TILES[own].name} tiles charge ${this.me.name}'s abilities fastest.`); }
    this.refreshHud();
    if (this.tutStep === 1 && this.energy >= this.me.abilities[0].cost) { this.tutStep = 2; this.coach(`${this.me.abilities[0].name} is ready. Tap it below, then tap a tile.`); sfx.ready(); }
  }

  // ---------- abilities ----------
  pressAbility(i) {
    const a = this.me.abilities[i];
    if (this.busy || this.ended) return;
    if (this.energy < a.cost) { sfx.nope(); this.coach(`${a.name} needs ${a.cost} energy. Match ${TILES[this.me.element].name} tiles.`); return; }
    sfx.tap();
    if (!a.target) { this.fireAbility(a, null); return; }
    this.targeting = this.targeting === a ? null : a;
    this.coach(this.targeting ? a.hint : this.level.note);
    this.refreshHud();
  }

  pressUltimate() {
    if (this.busy || this.ended) return;
    if (this.ult < ENERGY.ultMax) { sfx.nope(); this.coach('The ultimate fills as you match. Long combos fill it faster.'); return; }
    this.fireAbility(this.me.ultimate, null, true);
  }

  abilityCells(id, cell) {
    const b = this.board, out = [];
    const all = fn => { for (let r = 0; r < b.h; r++) for (let c = 0; c < b.w; c++) if (b.at(r, c) && fn(r, c)) out.push([r, c]); };
    if (id === 'flash') all(r => r === cell[0]);
    else if (id === 'chain') all((r, c) => b.typeAt(r, c) === 'storm');
    else if (id === 'fireball') all((r, c) => Math.abs(r - cell[0]) <= 1 && Math.abs(c - cell[1]) <= 1);
    else if (id === 'wildfire') {
      const type = b.typeAt(cell[0], cell[1]), seen = new Set(), stack = [cell];
      while (stack.length) {
        const [r, c] = stack.pop(), k = r * 16 + c;
        if (seen.has(k) || b.typeAt(r, c) !== type) continue;
        seen.add(k); out.push([r, c]); stack.push([r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]);
      }
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (b.at(cell[0] + dr, cell[1] + dc)) out.push([cell[0] + dr, cell[1] + dc]);
    } else if (id === 'thunderclaw') {
      const rows = new Set(); while (rows.size < 3) rows.add(Math.floor(b.rng() * b.h));
      all(r => rows.has(r)); this.fxRows = [...rows];
    } else if (id === 'inferno') all((r, c) => Math.hypot(r - 3.5, c - 3.5) < 2.7 || b.typeAt(r, c) === 'ember');
    return out;
  }

  async fireAbility(a, cell, isUlt = false) {
    const cells = this.abilityCells(a.id, cell);
    if (!cells.length) { sfx.nope(); this.coach('Nothing for ' + a.name + ' to hit right now.'); return; }
    this.busy = true; this.targeting = null; this.bonusGiven = true;
    if (isUlt) this.ult = 0; else this.energy -= a.cost;
    this.refreshHud(); playClip(this.actors.me, isUlt ? 'ult' : 'attack'); this.say('me', a.name + '!');
    const fire = this.meId === 'oni';
    if (fire) sfx.fire(); else sfx.zap();
    buzz(30);
    if (a.id === 'flash') this.fx.push({ kind: 'beam', r: cell[0], c: 3.5, dir: 'lineH', t: 0, dur: 300, color: TILES.storm.color });
    else if (a.id === 'thunderclaw') for (const r of this.fxRows) this.fx.push({ kind: 'beam', r, c: 3.5, dir: 'lineH', t: 0, dur: 380, color: TILES.storm.color });
    else if (cell) this.fx.push({ kind: 'ring', r: cell[0], c: cell[1], t: 0, dur: 420, color: fire ? TILES.ember.color : TILES.storm.color, size: 2.4 });
    else this.fx.push({ kind: 'ring', r: 3.5, c: 3.5, t: 0, dur: 520, color: fire ? TILES.ember.color : TILES.storm.color, size: 5 });
    this.kick(isUlt ? 9 : 5);
    if (this.tutStep === 2) { this.tutStep = -1; this.app.state.tutorialDone = true; this.coach('Abilities are free. They never cost a move.'); }
    await this.tw.wait(140);
    await this.play(this.board.blast(cells, a.id));
    await this.afterMove(false);
    this.busy = false;
  }

  // ---------- turn end ----------
  async afterMove(spentMove) {
    this.refreshHud();
    if (this.goals.every(g => g.done)) return this.finish(true);
    if (this.duel && spentMove) {
      this.rivalTimer--;
      if (this.rivalTimer <= 0) { this.rivalTimer = this.duel.every; await this.rivalAttack(); if (this.hp <= 0) return this.finish(false); }
    }
    if (this.moves <= 0) return this.finish(false);
    this.idle = 0;
  }

  async rivalAttack() {
    const raw = this.duel.hit, blocked = Math.min(this.shield, raw), dmg = raw - blocked;
    this.shield -= blocked;
    playClip(this.actors.rival, 'attack'); this.say('rival', pick(TAUNTS[this.rivalId]));
    await this.tw.wait(280);
    if (this.rivalId === 'oni') sfx.fire(); else sfx.zap();
    sfx.hit(); buzz(40);
    this.hp = Math.max(0, this.hp - dmg);
    this.jolt('me');
    this.fxp.text(this.W * 0.22, this.sceneH * 0.5, dmg ? '-' + dmg : 'Blocked', dmg ? '#E8232A' : COLORS.ink, 18);
    this.kick(7);
    await this.tw.wait(320);
  }

  async finish(won) {
    if (this.ended) return; this.ended = true;
    const s = this.app.state, lv = this.level;
    let spare = 0;
    const gains = { ...this.collected }; // loot is what you matched; the finishing blasts only add score
    if (won) {
      // the payoff: every move you saved goes off as a blast before the score screen
      spare = this.moves;
      sfx.win(); playClip(this.actors.me, 'cheer', 'cheer'); playClip(this.actors.rival, 'defeat', 'defeat'); this.say('me', pick(TAUNTS[this.meId]));
      const shots = Math.min(spare, FLOW.finishBlasts);
      for (let i = 0; i < shots; i++) {
        const r = 1 + Math.floor(this.board.rng() * 6), c = 1 + Math.floor(this.board.rng() * 6), cells = [];
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) cells.push([r + dr, c + dc]);
        this.moves--; this.points += FLOW.pointsPerSpareMove; this.refreshHud();
        this.fx.push({ kind: 'ring', r, c, t: 0, dur: 320, color: this.app.accent, size: 2.2 }); sfx.special(); this.kick(4);
        await this.play(this.board.blast(cells, 'finish'));
      }
      this.points += (spare - shots) * FLOW.pointsPerSpareMove; this.refreshHud();
    } else { sfx.lose(); playClip(this.actors.me, 'defeat', 'defeat'); playClip(this.actors.rival, 'laugh', 'smug'); this.say('rival', pick(TAUNTS[this.rivalId])); }
    const stars = won ? (spare >= this.movesStart * 0.35 ? 3 : spare >= this.movesStart * 0.12 ? 2 : 1) : 0;
    let pipBonus = 0, bonusCoins = 0, newBest = false;
    s.daily.reactions += this.stats.reactions;
    if (won) {
      for (const type in gains) s.inv[type] = (s.inv[type] || 0) + gains[type];
      bonusCoins = spare * FLOW.coinsPerSpareMove;
      s.coins += lv.reward.coins + bonusCoins; s.essence += lv.reward.essence; s.daily.wins++;
      if (s.companions.pip) { pipBonus = 2; s.inv.seed += 2; }
      if (this.points > (s.bestScore[lv.id] || 0)) { s.bestScore[lv.id] = this.points; newBest = true; }
      if (!this.spec.duel) this.app.puzzleDone();
      if (this.spec.daily) s.daily.challenge = true;
      else if (this.spec.duel) s.duelWins++;
      else { s.cleared = Math.max(s.cleared, lv.id); s.best[lv.id] = Math.max(s.best[lv.id] || 0, stars); if (lv.unlock) s.companions[lv.unlock] = true; }
    } else if (this.spec.duel) s.duelLosses++;
    this.app.save();
    setTimeout(() => this.app.showResult({ won, stars, level: lv, duel: !!this.spec.duel, daily: !!this.spec.daily, gains: won ? gains : {}, pipBonus, bonusCoins, points: this.points, newBest, knocked: this.hp <= 0, unlocked: won && !this.spec.duel && !this.spec.daily ? lv.unlock : null }), 500);
  }

  pause() {
    if (this.ended) return;
    sfx.tap();
    this.app.sheet({
      title: 'Paused', body: `<p>${this.level.note}</p>`,
      actions: [
        { label: 'Keep playing', primary: true },
        { label: 'Restart', run: () => this.start(this.spec) },
        { label: 'Leave for home', run: () => this.app.goHome() },
      ],
    });
  }

  // ---------- cast ----------
  hop(who) {
    const a = this.actors[who]; if (this.app.state.settings.reduceMotion) return;
    if (!a.clip || a.clip === 'idle') playClip(a, 'jump');
    this.tw.to(a, { lift: this.sceneH * 0.08 }, 130, ease.out).then(() => this.tw.to(a, { lift: 0 }, 150, ease.in));
  }
  jolt(who) {
    const a = this.actors[who]; if (this.app.state.settings.reduceMotion) return;
    if (!this.ended) playClip(a, who === 'me' ? 'hit' : 'shock');
    a.shake = who === 'me' ? -8 : 8;
    this.tw.to(a, { shake: 0 }, 220, ease.out);
  }
  say(who, text, delay = 0) { setTimeout(() => { this.bubble = { who, text, until: performance.now() + 1500 }; }, delay); }
  pokeActor(x) { const who = x < this.W / 2 ? 'me' : 'rival'; playClip(this.actors[who], who === 'me' ? 'smug' : 'laugh'); this.say(who, who === 'me' ? pick(TAUNTS[this.meId]) : pick(GRUMBLES[this.rivalId])); sfx.tap(); }

  // ---------- drawing ----------
  frame(now) {
    if (!this.running) return;
    const dt = Math.min(50, now - this.last); this.last = now;
    this.tw.update(dt); this.fxp.update(dt);
    for (let i = this.fx.length - 1; i >= 0; i--) { this.fx[i].t += dt; if (this.fx[i].t >= this.fx[i].dur) this.fx.splice(i, 1); }
    if (this.busy || this.drag) this.fourSeen = false;
    if (!this.busy && !this.ended && !this.drag) {
      this.idle += dt;
      if (!this.fourSeen && this.idle > 250 && this.app.tut.wantsFour()) { this.fourSeen = true; if (!this.board.findBigMove()) this.plantFour(); }
      if (this.app.tut.freeMoves() && this.idle > 10000) this.ghost = true;
      if (!this.hint && this.idle > (this.tutStep === 0 ? 1400 : this.app.tut.freeMoves() ? 5000 : 6500)) this.hint = (this.app.tut.wantsFour() && this.board.findBigMove()) || this.board.findMove();
    }
    this.draw(now);
    requestAnimationFrame(t => this.frame(t));
  }

  draw(now) {
    const ctx = this.ctx; if (!this.W) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    this.drawScene(ctx, now);
    ctx.save();
    if (this.shake) ctx.translate(0, Math.sin(now * 0.05) * this.shake);
    this.drawBoard(ctx, now);
    ctx.restore();
    this.fxp.draw(ctx);
  }

  drawScene(ctx, now) {
    const x = 0, y = 0, w = this.W, h = this.sceneH, duel = !!this.duel, accent = this.app.accent;
    ctx.save(); roundRect(ctx, x, y, w, h, 26); ctx.clip();
    const set = SCENES[this.level.place] || 'farm', sky = SKY[set], calm = this.app.state.settings.reduceMotion ? 0 : 1;
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    const gy = y + h - 12, lw = Math.max(w * 1.25, h * 2.1), drift = Math.sin(now * 0.00025) * 10 * calm;
    drawLayer(ctx, set + '1', x + w / 2 + drift * 0.4, y + h * 0.5, lw, 0.9);
    drawLayer(ctx, set + '2', x + w / 2 + drift * 0.7, y + h * 0.76, lw);
    drawLayer(ctx, set + '3', x + w / 2 + drift, y + h * 0.93, lw);
    drawLayer(ctx, set + '4', x + w / 2 + drift * 1.4, y + h + lw * 0.035, lw * 1.1);
    // the living patch: a spirit crop grows as the goals fill in
    const prog = this.progress(), stage = prog >= 1 ? 5 : 1 + Math.floor(prog * 4);
    drawCell(ctx, 'crops', 176, stage, 0, x + w / 2, gy + 4, Math.min(64, h * 0.3), true);
    const ah = Math.min(h * 0.62, 130), t = now * 0.002;
    const me = this.actors.me, rv = this.actors.rival;
    Object.assign(me, { x: x + w * 0.2, y: gy + 6, h: ah, flip: FACING[this.meId] < 0 });
    Object.assign(rv, { x: x + w * 0.82, y: gy + 6, h: ah * (duel ? 1 : 0.78), flip: FACING[this.rivalId] > 0 });
    const idle = this.app.state.settings.reduceMotion ? 0 : 1;
    drawActor(ctx, this.app.atlas[this.meId], this.meId, Object.assign(me, { sy: 1 + Math.sin(t) * 0.012 * idle }), now);
    drawActor(ctx, this.app.atlas[this.rivalId], this.rivalId, Object.assign(rv, { sy: 1 + Math.sin(t + 2) * 0.012 * idle }), now);
    ctx.restore();
    if (duel) {
      this.bar(ctx, x + 14, y + 14, w * 0.36, this.hp / this.hpMax, accent, this.me.name + ' ' + Math.ceil(this.hp) + (this.shield ? '  +' + this.shield : ''));
      this.bar(ctx, x + w - 14 - w * 0.36, y + 14, w * 0.36, this.rivalHp / this.duel.hp, COLORS.ink, this.rival.name + ' ' + Math.ceil(this.rivalHp), true);
      const soon = this.rivalTimer === 1, msg = soon ? `${this.rival.name} strikes next` : `strikes in ${this.rivalTimer}`;
      ctx.font = '600 12px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif'; ctx.textAlign = 'center';
      const mw = ctx.measureText(msg).width + 20; roundRect(ctx, x + w / 2 - mw / 2, y + 12, mw, 22, 11); ctx.fillStyle = soon ? '#E8232A' : COLORS.soft; ctx.fill();
      ctx.fillStyle = soon ? COLORS.paper : COLORS.ink; ctx.fillText(msg, x + w / 2, y + 27);
    }
    if (this.bubble && now < this.bubble.until) { const a = this.actors[this.bubble.who]; speech(ctx, Math.max(x + 90, Math.min(x + w - 90, a.x)), Math.max(y + 34, a.y - a.h - a.lift + 6), this.bubble.text); }
  }

  bar(ctx, x, y, w, k, color, label, right) {
    roundRect(ctx, x, y, w, 10, 5); ctx.fillStyle = COLORS.soft; ctx.fill();
    const fw = Math.max(0, Math.min(1, k)) * w;
    if (fw > 4) { roundRect(ctx, right ? x + w - fw : x, y, fw, 10, 5); ctx.fillStyle = color; ctx.fill(); }
    ctx.font = '600 12px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif'; ctx.textAlign = right ? 'right' : 'left'; ctx.fillStyle = COLORS.ink;
    ctx.fillText(label, right ? x + w : x, y + 26);
  }

  progress() {
    let sum = 0;
    for (const g of this.goals) {
      if (g.kind === 'collect') sum += Math.min(1, g.have / g.n);
      else if (g.kind === 'cleanse') { const all = (this.level.corrupt || []).length || 1; sum += 1 - this.board.corrupt.size / all; }
      else sum += 1 - this.rivalHp / g.hp;
    }
    return sum / this.goals.length;
  }

  drawBoard(ctx, now) {
    const b = this.board, cell = this.cell, size = cell * 8, p = this.pad, accent = this.app.accent;
    roundRect(ctx, this.bx - p, this.by - p, size + p * 2, size + p * 2, 26); ctx.fillStyle = COLORS.paper; ctx.fill();
    const rr = cell * 0.24;
    for (let r = 0; r < b.h; r++) for (let c = 0; c < b.w; c++) {
      if (!b.inside(r, c)) continue;
      const x = this.bx + c * cell, y = this.by + r * cell;
      roundRect(ctx, x + 2, y + 2, cell - 4, cell - 4, rr);
      if (b.isCorrupt(r, c)) {
        ctx.fillStyle = '#2B2B31'; ctx.fill();
        ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; const off = (now * 0.008) % 10;
        for (let k = -cell; k < cell * 2; k += 10) { ctx.beginPath(); ctx.moveTo(x + k + off, y); ctx.lineTo(x + k + off - cell, y + cell); ctx.stroke(); }
        ctx.restore();
      } else { ctx.fillStyle = COLORS.soft; ctx.fill(); }
    }
    if (this.targeting) { roundRect(ctx, this.bx - p + 2, this.by - p + 2, size + p * 2 - 4, size + p * 2 - 4, 24); ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.stroke(); }
    // tiles (the dragged one last, so it sits on top)
    const dragId = this.drag ? (b.at(this.drag.cell[0], this.drag.cell[1]) || {}).id : null;
    const hintIds = this.hint ? this.hint.map(([r, c]) => (b.at(r, c) || {}).id) : [];
    ctx.save(); roundRect(ctx, this.bx - p, this.by - p, size + p * 2, size + p * 2, 26); ctx.clip();
    if (this.selected) { const [r, c] = this.selected; roundRect(ctx, this.bx + c * cell + 2, this.by + r * cell + 2, cell - 4, cell - 4, rr); ctx.fillStyle = accent; ctx.globalAlpha = 0.22; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.stroke(); }
    let top = null;
    for (const v of this.views.values()) { if (v.id === dragId) { top = v; continue; } this.drawTile(ctx, v, now, hintIds.includes(v.id)); }
    if (top) this.drawTile(ctx, top, now, false, 1.1);
    if (this.hint && this.ghost && !this.drag && this.app.tut.freeMoves()) { // a ghost of the piece makes the swap, with a fingertip on it
      const [[r0, c0], [r1, c1]] = this.hint, t = b.at(r0, c0), q = (now % 1500) / 1500, p = q < 0.2 ? 0 : q < 0.65 ? ease.inOut((q - 0.2) / 0.45) : 1;
      if (t && !t.special) { const x = this.cx(c0 + (c1 - c0) * p), y = this.cy(r0 + (r1 - r0) * p); ctx.globalAlpha = q > 0.85 ? (1 - q) / 0.15 * 0.6 : 0.6; ctx.drawImage(this.sprites[t.type], x - cell / 2, y - cell / 2, cell, cell);
        ctx.globalAlpha *= 1.4; ctx.fillStyle = COLORS.paper; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x + cell * 0.18, y + cell * 0.22, cell * 0.17, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    for (const f of this.fx) {
      const q = f.t / f.dur, a = 1 - q;
      ctx.globalAlpha = a;
      if (f.kind === 'shards') { ctx.save(); ctx.translate(this.cx(f.c), this.cy(f.r)); ctx.globalAlpha = q < 0.2 ? q * 5 : 1 - (q - 0.2) / 0.8; drawBurst(ctx, f.type, cell * (0.8 + q * 0.8)); ctx.restore(); }
      else if (f.kind === 'beam') {
        ctx.fillStyle = f.color; const th = cell * 0.62 * a;
        if (f.dir === 'lineH') { roundRect(ctx, this.bx, this.cy(f.r) - th / 2, size, th, th / 2); ctx.fill(); } else { roundRect(ctx, this.cx(f.c) - th / 2, this.by, th, size, th / 2); ctx.fill(); }
      } else if (f.kind === 'pop') {
        ctx.strokeStyle = f.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(this.cx(f.c), this.cy(f.r), cell * (0.26 + 0.3 * ease.out(q)), 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.strokeStyle = f.color; ctx.lineWidth = cell * 0.26 * a + 2;
        ctx.beginPath(); ctx.arc(this.cx(f.c), this.cy(f.r), cell * f.size * ease.out(q), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  drawTile(ctx, v, now, hinted, lift = 1) {
    const cell = this.cell, x = this.cx(v.x + v.ox), y = this.cy(v.y + v.oy);
    if (y < this.by - cell) return;
    ctx.save(); ctx.translate(x, y + (1 - v.sy) * cell * 0.35); ctx.scale(v.sx * lift, v.sy * lift);
    if (hinted) { roundRect(ctx, -cell / 2 + 2, -cell / 2 + 2, cell - 4, cell - 4, cell * 0.24); ctx.strokeStyle = this.app.accent; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -now * 0.02; ctx.stroke(); ctx.setLineDash([]); }
    if (v.special === 'core') drawSpecial(ctx, 'core', cell * 0.34, now);
    else {
      ctx.drawImage(this.sprites[v.type], -cell / 2, -cell / 2, cell, cell);
      if (v.special) drawSpecial(ctx, v.special, cell * 0.34, now);
    }
    ctx.restore();
  }
}
