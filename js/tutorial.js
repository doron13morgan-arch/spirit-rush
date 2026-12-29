// MKYŌ: Rival Grounds — The Spirit Scroll. One small parchment that teaches by doing, then stays on as the objective tracker.
// It only listens: the game reports what the player did (emit), the scroll works out what that completes.
import { CHARACTERS, KITS, RIVALRY, DUEL_ENABLED } from './config.js';
import { sfx, buzz } from './audio.js';
import { tileIcon } from './art.js';

const $ = id => document.getElementById(id);
export const TUT_VERSION = 1;
// Chapter 01. Rewards are Spirit Crystals and add up to 40. All values are starting points for playtesting.
const CHAPTER = [
  { id: 'plant', title: "Someone's hungry.", text: 'Plant your first seed to start rebuilding the garden.', reward: 5, say: "Let's start with something you can't mess up.", at: 'home' },
  { id: 'harvest', title: 'Pull it up', text: 'When the crop shakes, it is ready. Tap it.', reward: 10, say: 'Go on. Pull it.', at: 'home' },
  { id: 'match', title: "Let's fix this mess.", text: 'Match three tiles to restore part of the island.', reward: 10, say: 'Three of a kind. Even {rival} could figure this out.', at: 'puzzle' },
  { id: 'four', title: 'Match four', text: 'Line up four in a row to forge a {strike}.', reward: 15, say: 'Three works. Four makes things interesting.', at: 'puzzle' },
];
// After the chapter: six open objectives, any order, 10 crystals each. 40 + 60 = the 100 the duel needs.
const OBJECTIVES = [
  { id: 'h3', title: 'Harvest three crops', text: 'Plant, wait, pull.', key: 'harvest', need: 3 },
  { id: 'm5', title: 'Make five matches', text: 'Any puzzle counts.', key: 'matches', need: 5 },
  { id: 'strike', title: 'Set off a {strike}', text: 'Match four, then match the charged piece.', key: 'strike', need: 1 },
  { id: 'spirit', title: 'Discover a spirit', text: 'Match four pieces in a square.', key: 'spirit', need: 1 },
  { id: 'combo', title: 'Land a three-hit combo', text: 'One move, three matches in a row.', key: 'combo3', need: 1 },
  { id: 'magic', title: 'Harvest a magical crop', text: 'Grow a Thunderberry or an Ember Pepper.', key: 'magic', need: 1 },
];
const OBJ_REWARD = 10;
const fresh = () => ({ v: TUT_VERSION, completed: false, skipped: false, minimized: false, done: [], claimed: [], combatDone: false, combatStep: 0, hints: true, teased: false, opened: false, counts: {}, log: [] });

export class Tutorial {
  constructor(app) {
    this.app = app; this.el = $('spirit'); this.flash = null; this.line = null;
    this.el.addEventListener('click', e => {
      const b = e.target.closest('[data-ss]'); if (!b) return; sfx.tap();
      const a = b.dataset.ss;
      if (a === 'min') { this.t.minimized = !this.t.minimized; this.app.save(); this.render(); }
      else if (a === 'skip') this.skip();
      else if (a === 'show') this.showMe();
      else if (a === 'go') this.app.openBattle();
    });
  }
  // Saved state, repaired if it is missing or from an older shape.
  get t() {
    const s = this.app.state; let t = s.tut;
    if (!t || typeof t !== 'object' || t.v !== TUT_VERSION) t = s.tut = { ...fresh(), ...(t && typeof t === 'object' ? t : {}), v: TUT_VERSION };
    for (const k of ['done', 'claimed', 'log']) if (!Array.isArray(t[k])) t[k] = [];
    if (!t.counts || typeof t.counts !== 'object') t.counts = {};
    return t;
  }
  words(str) {
    const s = this.app.state, me = CHARACTERS[s.char] || CHARACTERS.panther, rival = CHARACTERS[me.rival];
    return str.replace('{rival}', rival.name).replace('{me}', me.name).replace('{strike}', s.char === 'oni' ? 'Fire Strike' : 'Lightning Strike');
  }
  crystals() { return this.app.state.inv.crystal || 0; }
  step() { const t = this.t; return CHAPTER.find(c => !t.done.includes(c.id)) || null; }
  objective() { const t = this.t; return OBJECTIVES.find(o => !t.done.includes(o.id)) || null; }
  guiding() { const t = this.t; return !t.completed && !t.skipped; }

  // What the farm should point at right now, if anything.
  focus() {
    if (!this.guiding() || this.t.minimized) return null;
    const st = this.step(); if (!st || st.at !== 'home') return null;
    const s = this.app.state, open = this.app.home.plotsOpen();
    if (st.id === 'plant') { for (let i = 0; i < open; i++) if (!s.plots[i]) return { plot: i }; return null; }
    for (let i = 0; i < open; i++) if (s.plots[i]) return { plot: i, wait: !this.app.home.ripe(s.plots[i]) };
    return null;
  }
  // The very first crop grows in a few seconds so the whole farming loop is felt at once.
  quickCrop() { return !this.t.done.includes('harvest'); }
  // While the first two puzzle lessons run, moves are not spent.
  freeMoves() { const st = this.step(); return this.guiding() && !!st && st.at === 'puzzle'; }
  wantsFour() { const st = this.step(); return !!st && st.id === 'four'; }

  // ---------- events from the game ----------
  emit(name, data = {}) {
    if (!this.app.state.char) return;
    const t = this.t, c = t.counts, add = k => { c[k] = (c[k] || 0) + 1; };
    this.line = null;
    t.log.push([name, Date.now()]); if (t.log.length > 200) t.log.splice(0, t.log.length - 200); // local record only; nothing is sent anywhere
    if (name === 'SEED_PLANTED') this.finish('plant');
    if (name === 'CROP_HARVESTED') { this.finish('harvest'); add('harvest'); if (data.crop && data.crop !== 'cloud') add('magic'); }
    if (name === 'MATCH') {
      this.finish('match'); add('matches');
      if (data.made) this.finish('four');
      if (data.struck) add('strike');
      if (data.spirit) add('spirit');
      if (data.combo >= 3) { add('combo3'); this.say('Wait. Do that again.'); }
    }
    if (name === 'ATTACK_USED' || name === 'DEFENSE_USED' || name === 'ULTIMATE_READY' || name === 'ULTIMATE_ACTIVATED' || name === 'DUEL_WON') this.combat(name, data);
    // objectives can be finished in any order, and ahead of time
    if (t.done.includes('four') || t.skipped) for (const o of OBJECTIVES) if (!t.done.includes(o.id) && (c[o.key] || 0) >= o.need) this.finish(o.id, OBJ_REWARD, o.title);
    if (!t.completed && !this.step()) { t.completed = true; this.say(null); this.log('TUTORIAL_COMPLETED'); }
    this.app.save(); this.render();
  }
  log(name) { this.t.log.push([name, Date.now()]); }
  finish(id, reward, title) {
    const t = this.t; if (t.done.includes(id)) return;
    const st = CHAPTER.find(c => c.id === id); if (st) { reward = st.reward; title = st.title; }
    t.done.push(id);
    if (reward && !t.claimed.includes(id)) { t.claimed.push(id); this.app.state.inv.crystal += reward; this.flash = { title: this.words(title), reward, until: performance.now() + 1900 }; sfx.coin(); this.fly(reward); buzz(15); setTimeout(() => this.render(), 1950); }
    if (id === 'match') this.say('Okay, I see you.');
    this.app.refreshHud();
  }
  say(line) { this.line = line; }
  // Reward crystals leave the scroll and travel to the counter (or off the top, on screens without one).
  fly(n) {
    if (this.app.state.settings.reduceMotion || !this.el.animate) return;
    const from = this.el.getBoundingClientRect(), pill = $('hud-crystal-pill').getBoundingClientRect(), host = $('app').getBoundingClientRect();
    const to = pill.width ? [pill.left + pill.width / 2, pill.top + pill.height / 2] : [host.right - 40, host.top + 20];
    for (let i = 0; i < Math.min(6, Math.max(3, Math.round(n / 3))); i++) {
      const c = tileIcon('crystal', 26); Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 35, pointerEvents: 'none' }); document.body.append(c);
      const x0 = from.left + 40 + Math.random() * 60, y0 = from.top + 20 + Math.random() * 20, mx = (x0 + to[0]) / 2 + (Math.random() - 0.5) * 80, my = Math.min(y0, to[1]) - 40 - Math.random() * 40;
      c.animate([{ transform: `translate(${x0}px,${y0}px) scale(.4)`, opacity: 0 }, { transform: `translate(${x0}px,${y0 - 10}px) scale(1.1)`, opacity: 1, offset: 0.15 }, { transform: `translate(${mx}px,${my}px) scale(1)`, opacity: 1, offset: 0.6 }, { transform: `translate(${to[0] - 13}px,${to[1] - 13}px) scale(.5)`, opacity: 0.2 }], { duration: 750 + i * 90, delay: i * 70, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' }).onfinish = () => c.remove();
    }
  }

  // ---------- the practice duel ----------
  combatSteps() {
    const k = KITS[this.app.state.char], rival = CHARACTERS[CHARACTERS[this.app.state.char].rival].name;
    return [
      { on: 'ATTACK_USED', title: 'A basic attack', text: `Use ${k.moves[0].name}. It always lands.`, glow: 'du-m0' },
      { on: 'DEFENSE_USED', title: 'Defend', text: `${rival} is winding up. Use ${k.guard.name}.`, glow: 'du-guard' },
      { on: 'ATTACK_USED', title: 'A heavy attack', text: `Use ${k.moves[2].name}. More damage, but it can miss.`, glow: 'du-m2' },
      { on: 'ULTIMATE_READY', title: 'Fill the meter', text: 'Every hit charges your ultimate. Keep attacking.', glow: null },
      { on: 'ULTIMATE_ACTIVATED', title: 'Now', text: `Use ${k.ult.name}.`, glow: 'du-ult' },
      { on: 'DUEL_WON', title: 'Finish it', text: `${rival} is on the ropes. Keep hitting.`, glow: null },
    ];
  }
  combat(name, data) {
    const t = this.t; if (t.combatDone) return;
    const steps = this.combatSteps(), st = steps[t.combatStep];
    if (name === 'DUEL_WON') { t.combatDone = true; this.log('FIRST_DUEL_COMPLETED'); return; }
    if (st && st.on === name) t.combatStep++;
    else if (name === 'ULTIMATE_READY' && t.combatStep < 4) t.combatStep = 4;
    else if (name === 'ULTIMATE_ACTIVATED') t.combatStep = 5;
  }

  // ---------- buttons ----------
  skip() { const t = this.t; t.skipped = true; this.say(null); this.log('TUTORIAL_SKIPPED'); this.app.save(); this.render(); } // the rewards can still be earned, just without the pointing
  replay() { const t = this.t; t.skipped = false; t.completed = false; t.minimized = false; t.done = t.done.filter(id => !CHAPTER.some(c => c.id === id)); this.say(null); this.log('TUTORIAL_REPLAYED'); this.app.save(); this.render(); } // claimed rewards stay claimed
  showMe() {
    const st = this.step(), app = this.app;
    if (app.screen === 'puzzle') { app.puzzle.demo(this.wantsFour()); return; }
    if (st && st.at === 'puzzle') { $('nav-play').classList.add('tut-glow'); this.say('The Play button. Right there.'); this.render(); return; }
    app.home.nudge = performance.now();
  }

  // ---------- drawing ----------
  mount(screen) { const slot = $('tut-slot-' + screen); if (slot) slot.append(this.el); this.render(); }
  render() {
    const app = this.app, s = app.state, el = this.el;
    if (!s.char || !['home', 'puzzle', 'duel'].includes(app.screen)) { el.hidden = true; return; }
    const t = this.t, me = CHARACTERS[s.char], rival = CHARACTERS[me.rival], now = performance.now();
    $('nav-play').classList.toggle('tut-glow', app.screen === 'home' && this.guiding() && !!this.step() && this.step().at === 'puzzle');
    for (const id of ['du-m0', 'du-m2', 'du-guard', 'du-ult']) $(id).classList.remove('tut-glow');
    document.body.dataset.tutAt = '';
    let v = null;
    if (app.screen === 'duel') {
      if (!t.combatDone && app.duel.practice) { const steps = this.combatSteps(), st = steps[Math.min(t.combatStep, steps.length - 1)]; v = { battle: true, kick: `Practice duel · ${Math.min(t.combatStep + 1, steps.length)}/${steps.length}`, title: st.title, text: st.text, dots: [t.combatStep, steps.length], face: s.char }; if (st.glow && !app.duel.busy) $(st.glow).classList.add('tut-glow'); }
    } else if (this.flash && now < this.flash.until) {
      v = { kick: 'Done', title: '✓ ' + this.flash.title, text: '', reward: `+${this.flash.reward} Spirit Crystals`, face: s.char, done: true };
    } else if (this.guiding() && this.step()) {
      const st = this.step(), i = CHAPTER.indexOf(st), away = st.at !== app.screen; document.body.dataset.tutAt = st.at; // the farm hides the puzzle button while the task is on the farm, and the reverse
      v = { kick: `Chapter 01 · ${i + 1}/${CHAPTER.length}`, title: st.title, text: away ? (st.at === 'puzzle' ? 'Press Play to open a puzzle.' : 'Finish here, then head home to the farm.') : this.words(st.text), say: '', reward: `+${st.reward} Spirit Crystals`, dots: [i, CHAPTER.length], face: s.char, show: true, skip: true };
    } else if (app.screen === 'home' || app.screen === 'puzzle') {
      const need = 3, have = Math.min(need, s.completedPuzzles || 0), o = this.objective(), open = s.rivalry.unlocked || have >= need;
      if (!DUEL_ENABLED) { if (o) v = { kick: 'The Spirit Scroll', title: this.words(o.title), text: `${o.text} ${Math.min(o.need, t.counts[o.key] || 0)}/${o.need}`, say: this.line || '', reward: `+${OBJ_REWARD} Spirit Crystals`, face: s.char }; }
      else       if (open && !s.rivalry.seenIntro) v = { kick: 'The Spirit Scroll', title: 'The race is on', text: `${rival.name} and two more are waiting at the gate.`, say: "Finally. Let's go humble him.", face: s.char, go: app.screen === 'home' };
      else if (!open) v = o
        ? { kick: 'Garden guide', title: this.words(o.title), text: `${o.text} ${Math.min(o.need, t.counts[o.key] || 0)}/${o.need}`, say: this.line || (t.completed && !t.done.some(id => OBJECTIVES.some(x => x.id === id)) ? `“All that work and you still can't outrun me?”` : ''), reward: `+${OBJ_REWARD} Spirit Crystals`, bar: have / need, face: this.line ? s.char : me.rival }
        : { kick: 'Garden guide', title: 'Grow a snack', text: 'Plant, harvest and make a snack. It rides with you in your next race.', bar: have / need, face: s.char };
    }
    if (!v) { el.hidden = true; return; }
    t.opened = true; el.hidden = false;
    el.className = 'ss' + (v.battle ? ' is-battle' : '') + (v.done ? ' is-done' : '') + (t.minimized && !v.done ? ' is-min' : '');
    const dots = v.dots ? `<span class="ss-dots">${Array.from({ length: v.dots[1] }, (_, k) => `<i class="${k < v.dots[0] ? 'on' : k === v.dots[0] ? 'now' : ''}"></i>`).join('')}</span>` : '';
    el.innerHTML = t.minimized && !v.done
      ? `<button class="ss-mini" data-ss="min" aria-label="Open the Spirit Scroll"><span class="ss-roll"></span><b>${v.title}</b>${dots}</button>`
      : `<span class="ss-face"><img src="assets/${v.face}.webp" alt=""></span>
        <div class="ss-body"><span class="ss-kick">${v.kick}${dots}</span><strong class="ss-title">${v.title}</strong>
        ${v.text ? `<p class="ss-text">${v.text}</p>` : ''}${v.say ? `<p class="ss-say">${v.say}</p>` : ''}
        ${v.bar != null ? `<span class="ss-bar"><i style="width:${Math.min(100, v.bar * 100)}%"></i></span>` : ''}
        <div class="ss-foot">${v.reward ? `<span class="ss-reward">◆ ${v.reward}</span>` : ''}${v.show && t.hints ? '<button class="ss-btn" data-ss="show">Show me</button>' : ''}${v.go ? '<button class="ss-btn ss-btn--go" data-ss="go">Go</button>' : ''}${v.skip ? '<button class="ss-btn ss-btn--quiet" data-ss="skip">Skip tutorial</button>' : ''}</div></div>
        ${v.done ? '' : '<button class="ss-min" data-ss="min" aria-label="Minimise the Spirit Scroll">–</button>'}`;
  }
}
