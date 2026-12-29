// Word Garden: the screen, the input and the power-ups. Rules live in wordcore.js.
import { WORD_RULES, gardenFor, wordPoints, makeBoard, shuffleBoard, readPath, hintWord, adjacent, perkAt, powerOpen, powerNeeds, hasPerk } from './wordcore.js';
import { CHARACTERS } from './config.js';
import { tileIcon } from './art.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const POWERS = WORD_RULES.powers;
const clock = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');

export class WordGarden {
  constructor(app) {
    this.app = app; this.on = false; this.path = [];
    const grid = $('wg-grid');
    grid.addEventListener('pointerdown', e => this.down(e));
    window.addEventListener('pointermove', e => this.move(e));
    window.addEventListener('pointerup', e => this.up(e));
    window.addEventListener('pointercancel', () => { this.drag = null; });
    $('wg-submit').addEventListener('click', () => this.submit());
    $('wg-clear').addEventListener('click', () => { sfx.tap(); this.setPath([]); });
    $('wg-back').addEventListener('click', () => this.pause());
    $('wg-coach-next').addEventListener('click', () => this.coachNext());
    $('wg-coach-skip').addEventListener('click', () => this.endTutorial(true));
    window.addEventListener('resize', () => { if (this.on) this.drawPath(); });
    document.addEventListener('keydown', e => { if (!this.on || this.held()) return; if (e.key === 'Enter') this.submit(); else if (e.key === 'Escape' || e.key === 'Backspace') this.setPath(this.path.slice(0, -1)); });
  }

  save() { const s = this.app.state; s.word = s.word || { wins: 0, tut: false, seen: {}, powers: {} }; s.word.seen = s.word.seen || {}; s.word.powers = s.word.powers || {}; for (const id in POWERS) if (s.word.powers[id] == null) s.word.powers[id] = POWERS[id].start; return s.word; }

  start(opts = {}) {
    const w = this.save(), s = this.app.state;
    this.tutorial = opts.tutorial || !w.tut; this.replay = !!opts.tutorial && w.tut;
    this.level = { ...gardenFor(this.tutorial ? 0 : Math.max(1, w.wins)) }; this.wins = w.wins; // the tutorial board counts as the first win, so Garden 1 follows it; each one after is a step harder
    if (this.level.seconds && hasPerk('time', w.wins)) this.level.seconds += 10;
    if (!this.tutorial && hasPerk('dew', w.wins)) w.powers.insight = (w.powers.insight || 0) + 1;
    this.untimed = !this.level.seconds || s.settings.untimedWords;
    this.seed = (Date.now() ^ (w.wins * 7919 + (s.plays || 0) * 31)) >>> 0;
    let b = null; for (let k = 0; k < 5 && !b; k++) b = makeBoard({ size: this.level.size, target: this.level.target, minLen: this.level.minLen, seed: this.seed + k * 9973, must: this.tutorial ? ['cat'] : [] });
    if (!b) { console.warn('[words] no board could be built'); this.app.notify.push({ type: 'warning', title: 'Word Garden', description: 'That board would not grow. Try again.' }); return this.app.goHome(); }
    this.n = b.size; this.letters = b.cells; this.words = b.words; this.minLen = this.level.minLen;
    this.found = new Set(); this.score = 0; this.streak = 0; this.left = this.level.seconds; this.ended = false;
    this.wild = -1; this.picking = false; this.reveal = null; this.fx = { freeze: 0, double: 0 }; this.busy = false; this.sheetOpen = false;
    this.step = this.tutorial ? 0 : -1; this.gift = false;
    this.on = true; this.last = performance.now();
    $('wg-level').textContent = this.level.label + (this.minLen > 3 ? ' · ' + this.minLen + '+ letters' : ''); $('wg-found').innerHTML = '';
    this.build(); this.setPath([]); this.renderPowers(); this.hud(); this.coach();
    cancelAnimationFrame(this.raf); const tick = t => { if (!this.on) return; this.tick(t); this.raf = requestAnimationFrame(tick); }; this.raf = requestAnimationFrame(tick);
  }
  stop() { this.on = false; cancelAnimationFrame(this.raf); clearTimeout(this.revealTimer); }

  held() { return this.ended || this.busy || this.sheetOpen || (this.step >= 0 && this.step !== 1 && this.step !== 3); } // the timer and the board wait during instructions

  tick(t) {
    const dt = Math.min(0.25, (t - this.last) / 1000); this.last = t;
    if (this.ended || this.sheetOpen || this.step >= 0 || $('sheet') && !$('sheet').hidden) return;
    if (this.fx.double > 0) { this.fx.double = Math.max(0, this.fx.double - dt); if (!this.fx.double) this.renderPowers(); }
    if (this.fx.freeze > 0) { this.fx.freeze = Math.max(0, this.fx.freeze - dt); if (!this.fx.freeze) { $('wg-board').classList.remove('is-frozen'); this.renderPowers(); } }
    else if (!this.untimed) { this.left -= dt; if (this.left <= 0) { this.left = 0; this.hud(); return this.finish(false); } }
    this.hud();
  }

  hud() {
    $('wg-score').textContent = this.score; $('wg-target').textContent = this.level.target;
    $('wg-bar').style.transform = `scaleX(${Math.min(1, this.score / this.level.target)})`;
    const time = $('wg-time'); time.textContent = this.untimed ? 'No timer' : clock(Math.ceil(this.left)); time.classList.toggle('is-low', !this.untimed && this.left <= 15);
    const chips = [];
    if (this.fx.double > 0) chips.push(`<span class="wg-chip">×2 points · ${Math.ceil(this.fx.double)}s</span>`);
    if (this.fx.freeze > 0) chips.push(`<span class="wg-chip">Timer paused · ${Math.ceil(this.fx.freeze)}s</span>`);
    if (this.wild >= 0) chips.push('<span class="wg-chip">Wild letter ready</span>');
    if (this.streak >= 2) chips.push(`<span class="wg-chip">${this.streak} in a row</span>`);
    const html = chips.join(''); if (this.chipHtml !== html) { this.chipHtml = html; $('wg-chips').innerHTML = html; }
  }

  build() {
    const grid = $('wg-grid'); grid.style.setProperty('--n', this.n); grid.innerHTML = '';
    for (let i = 0; i < this.n * this.n; i++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'wg-tile'; b.dataset.i = i;
      b.addEventListener('click', e => { if (e.detail === 0) this.tap(i); }); // keyboard and switch access; pointers are handled below
      grid.appendChild(b);
    }
    this.paintTiles();
  }
  face(i) { const c = this.letters[i]; return c === 'qu' ? 'Qu' : c.toUpperCase(); }
  paintTiles() {
    [...$('wg-grid').children].forEach((b, i) => {
      const wild = i === this.wild, k = this.path.indexOf(i), mark = this.reveal && this.reveal.path.indexOf(i);
      b.innerHTML = `<span>${wild ? '✦' : this.face(i)}</span>` + (mark != null && mark >= 0 ? `<i>${mark + 1}</i>` : '');
      b.classList.toggle('is-on', k >= 0); b.classList.toggle('is-last', k >= 0 && k === this.path.length - 1); b.classList.toggle('is-wild', wild); b.classList.toggle('is-hint', mark != null && mark >= 0);
      b.setAttribute('aria-label', (wild ? 'Wild letter' : 'Letter ' + this.face(i)) + (k >= 0 ? ', selected ' + (k + 1) : ''));
      b.setAttribute('aria-pressed', k >= 0);
    });
  }

  tileAt(x, y) { const el = document.elementFromPoint(x, y), t = el && el.closest && el.closest('.wg-tile'); if (!t) return -1; const r = t.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; return Math.hypot(x - cx, y - cy) < r.width * 0.46 ? +t.dataset.i : -1; } // corners do not count, so diagonals are easy to draw
  down(e) {
    const t = e.target.closest('.wg-tile'); if (!t || this.held()) return; e.preventDefault();
    const i = +t.dataset.i;
    if (this.picking) return this.makeWild(i);
    this.drag = { start: i, moved: false, id: e.pointerId, before: this.path.slice() };
    this.extend(i, true);
  }
  move(e) {
    if (!this.drag || !this.on || e.pointerId !== this.drag.id) return;
    const i = this.tileAt(e.clientX, e.clientY); if (i < 0) return;
    const last = this.path[this.path.length - 1]; if (i === last) return;
    if (!this.drag.moved) { this.drag.moved = true; if (this.drag.before.length && !this.drag.before.includes(this.drag.start)) { /* dragging on from a tapped path */ } else if (this.drag.before.length) this.path = [this.drag.start]; }
    this.extend(i, false);
  }
  up(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
    if (d.moved && this.path.length >= 2) this.submit();
  }
  tap(i) { if (this.held()) return; if (this.picking) return this.makeWild(i); this.extend(i, true); }

  // Add a tile, step back to the one before, or start again from somewhere new.
  extend(i, tapped) {
    const p = this.path, at = p.indexOf(i), last = p[p.length - 1];
    if (at >= 0) {
      if (at === p.length - 2) this.setPath(p.slice(0, -1)); // back over the previous letter
      else if (tapped && at === p.length - 1 && this.len >= this.minLen) return this.submit(); // tap the last letter again to enter the word
      return;
    }
    if (!p.length || adjacent(last, i, this.n)) { sfx.tap(); this.setPath([...p, i]); }
    else if (tapped) { sfx.tap(); this.setPath([i]); }
  }
  setPath(p) {
    this.path = p; this.paintTiles(); this.drawPath();
    const raw = p.map(i => (i === this.wild ? '✦' : this.letters[i].toUpperCase())).join(''), len = p.reduce((n, i) => n + (i === this.wild ? 1 : this.letters[i].length), 0);
    const el = $('wg-word'); el.textContent = raw || 'Connect letters'; el.classList.toggle('is-empty', !raw);
    $('wg-submit').disabled = len < this.minLen; this.len = len; $('wg-clear').disabled = !p.length;
  }
  drawPath() {
    const svg = $('wg-path'), board = $('wg-grid').getBoundingClientRect(), tiles = $('wg-grid').children;
    svg.setAttribute('viewBox', `0 0 ${board.width} ${board.height}`);
    const pts = this.path.map(i => { const r = tiles[i].getBoundingClientRect(); return [r.left - board.left + r.width / 2, r.top - board.top + r.height / 2]; });
    const d = pts.map((q, k) => (k ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
    const w = tiles[0] ? tiles[0].getBoundingClientRect().width : 60;
    svg.innerHTML = pts.length > 1 ? `<path d="${d}" class="wg-ink" stroke-width="${(w * 0.3).toFixed(1)}"/><path d="${d}" class="wg-ink2" stroke-width="${(w * 0.09).toFixed(1)}"/>` : '';
    const hp = this.reveal && this.reveal.full ? this.reveal.path.map(i => { const r = tiles[i].getBoundingClientRect(); return [r.left - board.left + r.width / 2, r.top - board.top + r.height / 2]; }) : null;
    if (hp) svg.innerHTML += `<path d="${hp.map((q, k) => (k ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ')}" class="wg-bolt" stroke-width="${(w * 0.07).toFixed(1)}"/>`;
  }

  float(text, bad) { const f = document.createElement('span'); f.className = 'wg-float' + (bad ? ' is-bad' : ''); f.textContent = text; $('wg-wordwrap').appendChild(f); setTimeout(() => f.remove(), 900); }

  submit() {
    if (this.held()) return;
    if ((this.len || 0) < this.minLen) { if (this.path.length) { this.float(`✕ ${this.minLen} letters or more`, true); sfx.nope(); this.setPath([]); } return; }
    const word = readPath(this.letters, this.path, this.wild), el = $('wg-wordwrap');
    const fail = msg => { sfx.nope(); if (WORD_RULES.wrongBreaksStreak) this.streak = 0; this.float(msg, true); if (!this.app.state.settings.reduceMotion) { el.classList.remove('is-shake'); void el.offsetWidth; el.classList.add('is-shake'); } this.setPath([]); this.hud(); };
    if (!word) return fail('✕ Not a word');
    if (this.found.has(word)) return fail('✕ Already found');
    const usedWild = this.wild >= 0 && this.path.includes(this.wild);
    this.found.add(word); this.streak++;
    const thumb = hasPerk('streak', this.wins) ? 2 : 1, base = wordPoints(word.length, this.minLen), bonus = Math.min(WORD_RULES.streakCap, (this.streak - 1) * WORD_RULES.streakStep) * thumb, gain = (base + bonus) * (this.fx.double > 0 ? 2 : 1);
    this.score += gain; sfx.reaction();
    this.float('+' + gain);
    const chip = document.createElement('span'); chip.textContent = word.toUpperCase(); $('wg-found').prepend(chip);
    if (usedWild) { this.wild = -1; this.renderPowers(); }
    if (this.reveal && this.reveal.word === word) this.clearReveal();
    this.setPath([]); this.hud();
    if (this.step === 1 && word === 'cat') { this.step = 2; this.coach(); }
    if (this.score >= this.level.target && this.step < 0) this.finish(true);
  }

  // ---------- power-ups ----------
  renderPowers() {
    const w = this.save(), bar = $('wg-powers'); bar.innerHTML = '';
    for (const id in POWERS) {
      const p = POWERS[id], open = powerOpen(id, w.wins) || (this.tutorial && id === 'insight'), n = open ? w.powers[id] || 0 : 0, active = (id === 'freeze' && this.fx.freeze > 0) || (id === 'double' && this.fx.double > 0) || (id === 'spirit' && (this.wild >= 0 || this.picking)) || ((id === 'insight' || id === 'link') && !!this.reveal);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'wg-power' + (active ? ' is-active' : ''); b.dataset.power = id; b.disabled = open && !n && !active; b.classList.toggle('is-locked', !open);
      b.setAttribute('aria-label', open ? `${p.name}. ${p.what} ${n} left.` : `${p.name}. Locked. Opens after ${powerNeeds(id)} gardens.`);
      b.appendChild(tileIcon(p.icon, 26)); const name = document.createElement('span'); name.textContent = p.name.replace("Pan Pan's ", '').replace("Oni's ", ''); b.appendChild(name);
      const q = document.createElement('em'); q.textContent = !open ? '🔒' : active ? 'On' : '×' + n; if (!open) { const s = document.createElement('small'); s.textContent = 'After garden ' + powerNeeds(id); name.appendChild(s); } b.appendChild(q);
      b.addEventListener('click', () => this.power(id)); bar.appendChild(b);
    }
  }
  power(id) {
    const w = this.save(), p = POWERS[id];
    if (!(powerOpen(id, w.wins) || (this.tutorial && id === 'insight'))) { sfx.nope(); this.app.notify.push({ type: 'warning', title: p.name, description: `Opens after ${powerNeeds(id)} garden${powerNeeds(id) === 1 ? '' : 's'}.`, icon: p.icon }); return; }
    if (this.ended || this.busy || this.sheetOpen || (this.step >= 0 && !(this.step === 3 && id === 'insight'))) return;
    if (this.picking && id === 'spirit') { this.picking = false; this.renderPowers(); this.hud(); return; } // change of mind: nothing is spent
    const clash = (id === 'freeze' && this.fx.freeze > 0) || (id === 'double' && this.fx.double > 0) || (id === 'spirit' && this.wild >= 0) || ((id === 'insight' || id === 'link') && this.reveal) || (id === 'shuffle' && (this.reveal || this.picking)) || (id === 'freeze' && this.untimed) || this.picking;
    if (clash) { sfx.nope(); this.app.notify.push({ type: 'warning', title: p.name, description: id === 'freeze' && this.untimed ? 'There is no timer to pause.' : id === 'shuffle' ? 'Finish the hint first.' : 'Already in use.', icon: p.icon }); return; }
    if (!(w.powers[id] > 0)) { sfx.nope(); return; }
    const go = () => {
      w.powers[id]--; this.app.save(); sfx.special && sfx.special();
      if (id === 'insight' || id === 'link') {
        const h = hintWord(this.words, this.found); if (!h) { w.powers[id]++; return; }
        this.setPath([]); this.reveal = { word: h.word, path: id === 'link' ? h.path : h.path.slice(0, 2), full: id === 'link' };
        clearTimeout(this.revealTimer); this.revealTimer = setTimeout(() => this.clearReveal(), p.show);
        this.paintTiles(); this.drawPath();
        if (this.step === 3) { this.step = 4; this.coach(); }
      } else if (id === 'shuffle') {
        this.setPath([]); this.busy = true; $('wg-board').classList.add('is-shuffling');
        const next = shuffleBoard(this.letters, this.n, Math.max(60, this.level.target - this.score), this.found, (this.seed += 101), this.minLen);
        setTimeout(() => { this.letters = next.cells; this.words = next.words; this.wild = -1; this.paintTiles(); $('wg-board').classList.remove('is-shuffling'); this.busy = false; this.renderPowers(); }, this.app.state.settings.reduceMotion ? 0 : 380);
      } else if (id === 'spirit') { this.picking = true; this.setPath([]); }
      else if (id === 'freeze') { this.fx.freeze = p.seconds; $('wg-board').classList.add('is-frozen'); }
      else if (id === 'double') this.fx.double = p.seconds;
      this.app.notify.push({ type: 'powerup', title: p.name, description: p.done, icon: p.icon });
      this.renderPowers(); this.hud();
    };
    if (w.seen[id]) return go();
    this.sheetOpen = true; // first use: say what it does, with the timer stopped
    this.app.sheet({ title: p.name, body: `<p>${p.what}</p><p><small>You have ${w.powers[id]}. You earn more by finishing Word Gardens.</small></p>`,
      actions: [{ label: 'Use it', primary: true, run: () => { w.seen[id] = true; this.sheetOpen = false; this.last = performance.now(); go(); } }, { label: 'Not now', run: () => { this.sheetOpen = false; this.last = performance.now(); } }] });
  }
  makeWild(i) { this.picking = false; this.wild = i; sfx.tap(); this.paintTiles(); this.renderPowers(); this.hud(); }
  clearReveal() { clearTimeout(this.revealTimer); this.reveal = null; if (this.on) { this.paintTiles(); this.drawPath(); this.renderPowers(); } }

  // ---------- first-time tutorial ----------
  coach() {
    const el = $('wg-coach'), w = this.save(), me = CHARACTERS[this.app.state.char] || CHARACTERS.panther;
    $('wg-board').classList.toggle('is-lesson', this.step === 1); $('wg-powers').classList.toggle('is-lesson', this.step === 3);
    if (this.step < 0) { el.hidden = true; this.clearGhost(); return; }
    const S = [
      ['Welcome to Word Garden', 'Connect letters that touch, in any direction, diagonals too. Use each tile once per word. Three letters or more.', 'Next'],
      ['Try it', 'Drag from C to A to T, or tap each letter and then tap ✓.', ''],
      ['Grow your score', 'Longer words earn more points. Three letters is 30, five is 100.', 'Next'],
      ['Need a little help?', `Use ${POWERS.insight.name} to uncover a hidden word. This one is on the house.`, 'Later'],
      ["You're ready!", `Reach ${this.level.target} points to complete the garden.`, 'Start'],
    ][this.step];
    el.hidden = false; $('wg-coach-kick').textContent = `Word Garden · ${this.step + 1}/5`; $('wg-coach-title').textContent = S[0]; $('wg-coach-text').textContent = S[1];
    const next = $('wg-coach-next'); next.hidden = !S[2]; next.textContent = S[2] || '';
    $('wg-coach-face').style.backgroundImage = `url(assets/${me.id || this.app.state.char}.webp)`;
    if (this.step === 1) this.ghost(this.words.get('cat')); else this.clearGhost();
    if (this.step === 3 && !this.gift) { this.gift = true; w.powers.insight = (w.powers.insight || 0) + 1; w.seen.insight = true; this.app.save(); this.renderPowers(); }
    this.hud();
  }
  coachNext() { sfx.tap(); if (this.step === 0) this.step = 1; else if (this.step === 2) this.step = 3; else if (this.step === 3) this.step = 4; else if (this.step === 4) return this.endTutorial(false); this.coach(); }
  endTutorial(skipped) {
    const w = this.save(); w.tut = true; this.app.save(); this.step = -1; this.last = performance.now(); this.coach();
    if (skipped) sfx.tap();
    if (this.score >= this.level.target) this.finish(true);
  }
  ghost(path) {
    this.clearGhost(); if (!path) return;
    const tiles = $('wg-grid').children; path.forEach((i, k) => { tiles[i].classList.add('is-ghost'); tiles[i].style.setProperty('--d', k * 0.28 + 's'); });
  }
  clearGhost() { [...$('wg-grid').children].forEach(t => t.classList.remove('is-ghost')); }

  // ---------- ending ----------
  pause() {
    if (this.ended) return; sfx.tap(); this.sheetOpen = true;
    this.app.sheet({ title: 'Word Garden', body: `<p>${this.level.label} · ${this.score} of ${this.level.target} points${this.untimed ? '' : ' · ' + clock(Math.ceil(this.left)) + ' left'}</p><p><small>Leaving now does not count as a finished puzzle.</small></p>`,
      actions: [{ label: 'Keep playing', primary: true, run: () => { this.sheetOpen = false; this.last = performance.now(); } }, { label: 'Leave', run: () => { this.stop(); this.app.goHome(); } }] });
  }
  finish(won) {
    if (this.ended) return; this.ended = true; this.clearReveal(); this.perk = null;
    const s = this.app.state, w = this.save(); let gift = null;
    if (won) {
      sfx.win();
      if (!this.replay) {
        w.wins++; w.tut = true;
        s.coins += WORD_RULES.reward.coins; s.inv.seed += WORD_RULES.reward.seed; s.essence += WORD_RULES.reward.essence; if (s.daily) s.daily.wins++;
        const perk = perkAt(w.wins); // finishing gardens opens perks, one at a time
        if (perk) { this.perk = perk.power ? { name: POWERS[perk.power].name, what: POWERS[perk.power].what, icon: POWERS[perk.power].icon } : perk; if (perk.power) w.powers[perk.power] = Math.max(w.powers[perk.power] || 0, POWERS[perk.power].start); this.app.notify.push({ type: 'unlock', title: 'Perk unlocked', description: this.perk.name, icon: this.perk.icon, duration: 2000 }); }
        const ids = Object.keys(POWERS).filter(id => powerOpen(id, w.wins)); gift = ids[Math.floor(Math.random() * ids.length)]; w.powers[gift] = (w.powers[gift] || 0) + 1;
        this.app.puzzleDone('words');
      }
    } else sfx.lose();
    this.app.save();
    setTimeout(() => this.app.showWordResult({ won, score: this.score, level: this.level, found: this.found.size, gift: gift && POWERS[gift].name, perk: this.perk, next: won && !this.replay ? gardenFor(w.wins) : null, replay: this.replay, best: [...this.found].sort((a, b) => b.length - a.length)[0] }), 450);
  }
}
