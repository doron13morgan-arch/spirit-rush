// MKYŌ: Rival Grounds — app shell: screens, menus, saving.
import { inviteText } from './friend.js';
import { playLevel, roadAt, ROAD, BUILT_LEVELS, starsOf, starText, nextStarReward, totalStars, COURSES, courseOf, RACERS, weekKey, weekEnds, weeklyCourse, clock, boardRows, PASS, PASS_STEP, passAt, passName, addPassXp, bestOn, freeCourse, missionAt, MISSIONS, MISSION_PAY, huntAt } from './racers.js';
import { logEvent, playLog, clearLog, logSummary } from './log.js';
import { decodeRun } from './friend.js';
import { CHARACTERS, LEVELS, DUEL, RIVALRY, KITS, TILE_ORDER, fiveKinds, DUEL_ENABLED, TILES, CROPS, DECOR, COMPANIONS, RECIPES, QUESTS, STREAK, DAILY } from './config.js';
import { makeRng } from './board.js';
import { loadSave, storeSave, wipeSave, freshSave, saveTrouble } from './save.js';
import { sfx, unlockAudio, setSound, setHaptics, startMusic, stopMusic, playing } from './audio.js';
export const SHELL = window.parent !== window && /[?&]shell=1/.test(location.search);
export function setMode(m) { if (SHELL) try { window.parent.postMessage({ mkyoMode: m }, '*'); } catch (e) { /* no shell */ } }
function musicFor(id) { if (id === null) return; if (id === 'off') { stopMusic(); return; } if (playing() !== id) startMusic(id); }
import { tileIcon } from './art.js';
import { Puzzle } from './puzzle.js';
import { Home } from './home.js';
import { Duel } from './duel.js';
import { RivalRun } from './rush.js';
import { RaceLobby } from './lobby.js';
import { STORY_SCENES, playScene } from './story.js';
import { Tutorial } from './tutorial.js';
import { Lab } from './lab.js';
import { WordGarden } from './words.js';
import { Notifier } from './notify.js';
import { WORD_RULES, gardenFor } from './wordcore.js';

export const DUEL_UNLOCK_REQUIREMENT = 3;
export function isDuelUnlocked(state) { return DUEL_ENABLED; } // the race is open from the first minute; the old three-puzzle gate is gone
export function getPuzzleMode(n) { return n % 3 === 0 ? 'wordGarden' : 'standardPuzzle'; }

const $ = id => document.getElementById(id);
const SCREENS = ['title', 'select', 'home', 'puzzle', 'words', 'duel', 'run'];

// ----- animation sheets from the 2D art pack: name -> [file, frames, columns, frames per second, still frame for reduced motion] -----
const SHEETS = { run: ['h_run', 16, 4, 8, 3], jump: ['h_jump', 16, 4, 8, 8], slide: ['h_slide', 16, 4, 8, 8], items: ['h_items', 16, 4, 8, 6], stars: ['h_stars', 16, 4, 8, 11], tug: ['h_tug', 24, 6, 10, 12], treebreak: ['h_treebreak', 12, 4, 8, 11], tree: ['h_tree', 1, 1, 0, 0],
  gate: ['h_gate', 2, 2, 0, 1], bird: ['h_bird', 8, 4, 8, 4], spark: ['h_spark', 6, 3, 10, 4], cloud_idle: ['h_cloud_idle', 8, 4, 6, 0], cloud_talk: ['h_cloud_talk', 6, 3, 8, 2], cloud_happy: ['h_cloud_happy', 8, 4, 8, 2] };
// Plays one sheet on an element. With reduced motion it shows the single clearest frame and still calls onEnd on time.
function sprite(el, name, { from = 0, to, loop = true, fps, onEnd, hold } = {}) {
  const [file, frames, cols, f0, still] = SHEETS[name], rows = Math.ceil(frames / cols), rate = fps || f0; clearInterval(el._sp); clearTimeout(el._spEnd);
  el.style.backgroundImage = `url(assets/${file}.webp)`; el.style.backgroundSize = `${cols * 100}% ${rows * 100}%`; el.style.backgroundRepeat = 'no-repeat';
  const show = i => { el.style.backgroundPosition = `${cols > 1 ? (i % cols) / (cols - 1) * 100 : 0}% ${rows > 1 ? Math.floor(i / cols) / (rows - 1) * 100 : 0}%`; };
  to = to == null ? frames - 1 : to; let i = from; show(i);
  if (!rate || to === from) return;
  if (document.documentElement.classList.contains('calm') || document.body.classList.contains('calm') || document.querySelector('[data-calm]')) { show(hold != null ? hold : loop ? Math.min(to, Math.max(from, still)) : to); if (!loop && onEnd) el._spEnd = setTimeout(onEnd, (to - from + 1) * 1000 / rate); return; }
  el._sp = setInterval(() => { if (!el.isConnected) return clearInterval(el._sp); i++; if (i > to) { if (loop) i = from; else { clearInterval(el._sp); if (onEnd) onEnd(); return; } } show(i); }, 1000 / rate);
}
const stopSprite = el => { clearInterval(el._sp); clearTimeout(el._spEnd); };

const app = {
  state: null, img: {}, atlas: {}, puzzle: null, home: null, screen: 'title',

  save() { if (!storeSave(this.state) && !this.toldSave && this.notify) { this.toldSave = true; this.notify.push({ type: 'warning', title: 'Not saved', description: 'This browser is not storing progress.', duration: 2000 }); } },

  show(name) {
    if (this.screen !== name && this.notify) this.notify.clear(); // waiting notices are stale on a new screen
    if (this.screen !== name) logEvent('screen', { name }); this.screen = name; if (name !== 'run') setMode('ui'); if (name !== 'select') { try { $('pe-vid').pause(); } catch (e) { /* no film */ } } musicFor(name === 'home' ? 'garden' : 'off');
    for (const s of SCREENS) $('screen-' + s).hidden = s !== name;
    if (name !== 'home' && this.tourEnd) this.tourEnd(true);
    if (name === 'home') { this.puzzle.stop(); this.home.start(); this.rollDay(); this.refreshHud(); if ((this.state.race.level || 0) >= 1 && !(this.state.race.steps || {}).tour) setTimeout(() => { if (this.screen === 'home' && $('sheet').hidden && $('pager').hidden) this.tourStart(); }, 900); if (this.state.gift && (this.tut.t.completed || this.tut.t.skipped) && !this.storyDue()) this.openGift(); } else this.home.stop();
    if (name !== 'puzzle') this.puzzle.stop();
    if (name !== 'words' && this.words) this.words.stop();
    if (name !== 'duel') { this.duel.stop(); this.lab.close(); }
    if (name !== 'run' && this.run) this.run.stop();
    document.body.dataset.screen = name;
    this.tut.mount(name);
    if (name === 'home' && this.state.char) this.duelNews();
    if (name === 'home' && this.tut.t && this.state.char && this.tut.t.completed && !this.tut.t.teased) { this.tut.t.teased = true; this.save(); this.duel.cine.teaser(); }
  },

  applySettings() {
    const st = this.state.settings;
    setSound(st.sound); setHaptics(st.haptics);
    document.body.classList.toggle('contrast', !!st.contrast); document.body.classList.toggle('big', !!st.bigText); if (st.reduceMotion) document.body.dataset.calm = '1'; else delete document.body.dataset.calm;
    document.body.dataset.char = this.state.char || '';
    this.accent = this.state.char ? CHARACTERS[this.state.char].accent : '#5B57C9';
  },

  refreshHud() {
    const s = this.state;
    $('hud-coins').textContent = s.coins; $('hud-essence').textContent = s.essence;
    $('hud-seeds').textContent = s.inv.seed; $('hud-crystals').textContent = s.inv.crystal;
    this.renderGuide(); { const ch = $('home-chain'); if (ch) ch.innerHTML = this.chainHtml(); }
    { const lv = playLevel(s.race), d = lv ? roadAt(lv) : null; const fc = d ? null : freeCourse(s.race), fb = fc ? bestOn(s.race, fc) : 0; $('home-race-t').textContent = d ? `Race • Level ${lv}` : (s.race.level || 0) >= BUILT_LEVELS ? `Race • ${courseOf(fc).name}` : 'Race'; const nx = nextStarReward(s.race); $('home-race-s').textContent = (d ? `Earn ${d.reward}` : fb ? `Beat your best ${clock(fb)}` : 'Set your first time') + (nx && (s.race.level || 0) >= 1 ? ` · ${nx.need}★ to ${nx.name}` : ''); }
    const ripe = s.plots.some(p => this.home.ripe(p)), growing = s.plots.some(p => p);
    $('home-tip').textContent = ripe ? 'Ready to harvest' : growing ? 'Growing, even while you are away' : 'Tap a plot to plant';
    const done = QUESTS.filter(q => s.daily[q.id] >= q.need).length;
    const open = QUESTS.some(q => s.daily[q.id] >= q.need && !s.daily.claimed[q.id]) || !s.daily.challenge;
    $('today-label').textContent = `Today ${done}/${QUESTS.length}`; $('hud-today').classList.toggle('is-hot', open);
    $('hud-streak').textContent = 'Day ' + Math.max(1, s.streak) + ' streak';
    $('hud-name').textContent = 'Blossom Valley';
    const next = LEVELS[Math.min(s.cleared, LEVELS.length - 1)], no = (s.completedPuzzles || 0) + 1;
    if (this.nextMode() === 'wordGarden') { $('hc-sub').textContent = `Puzzle ${no} · Word Garden`; const g = gardenFor(s.word && s.word.tut ? Math.max(1, s.word.wins) : 0); $('hc-name').textContent = g.n ? `${g.label} · ${g.size}×${g.size}` : 'Your first garden'; }
    else { $('hc-sub').textContent = `Shrine Match ${next.id} · ${next.place}`; $('hc-name').textContent = next.name; }
    if (!DUEL_ENABLED) { const b = $('nav-battle'), g = gardenFor(s.word && s.word.tut ? Math.max(1, s.word.wins) : 0); b.classList.add('is-words'); b.classList.remove('is-locked', 'is-new'); b.setAttribute('aria-label', 'Word Garden'); b.querySelector('b').textContent = 'WORDS'; $('duel-sub').textContent = g.n ? g.label : 'Word Garden'; return; }
    const duelOpen = isDuelUnlocked(s), have = Math.min(DUEL_UNLOCK_REQUIREMENT, s.completedPuzzles || 0), btn = $('nav-battle');
    btn.classList.toggle('is-locked', !duelOpen); btn.setAttribute('aria-label', duelOpen ? 'Spirit Rush' : `Spirit Rush, locked. ${have} of ${DUEL_UNLOCK_REQUIREMENT} puzzles complete`);
    [...$('duel-pips').children].forEach((p, i) => p.classList.toggle('is-on', i < have));
    $('duel-sub').textContent = duelOpen ? 'Spirit Rush' : `${have}/${DUEL_UNLOCK_REQUIREMENT} puzzles`;
  },

  // ---------- daily loop ----------
  today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
  rollDay() {
    const s = this.state, t = this.today();
    if (s.daily.date === t) return;
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yest = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0');
    s.streak = s.lastDay === yest ? s.streak + 1 : 1; // a missed day restarts the count, nothing is taken away
    s.lastDay = t; s.gift = true;
    s.daily = { date: t, wins: 0, harvests: 0, reactions: 0, claimed: {}, challenge: false };
    this.save();
  },
  openGift() {
    const s = this.state, rival = CHARACTERS[CHARACTERS[s.char].rival].name;
    const coins = STREAK.base + STREAK.perDay * Math.min(s.streak, STREAK.cap);
    const ripe = s.plots.filter(p => this.home.ripe(p)).length;
    if (true) { s.coins += coins; s.gift = false; this.save(); this.refreshHud(); const tip = $('home-tip'); if (tip) tip.textContent = `Day ${s.streak} · +${coins} coins`; return; } // no pop-up on arrival: the daily coins are simply added and noted
    this.sheet({
      title: 'Day ' + s.streak,
      body: `<p class="big">+${coins}</p><p>Coins for showing up${s.streak > 1 ? `, ${s.streak} days running` : ''}. ${ripe ? ripe + ' crop' + (ripe > 1 ? 's are' : ' is') + ' ready to harvest.' : ''}</p><p>${rival} left a challenge on your doorstep. It is under Today.</p>`,
      actions: [{ label: 'Take it', primary: true, run: () => { s.coins += coins; s.gift = false; this.save(); this.refreshHud(); sfx.coin(); } }],
    });
  },
  openToday() {
    const s = this.state, rival = CHARACTERS[CHARACTERS[s.char].rival].name;
    const rows = QUESTS.map(q => {
      const have = Math.min(q.need, s.daily[q.id] || 0), done = have >= q.need, got = s.daily.claimed[q.id];
      const prize = Object.keys(q.reward).map(k => q.reward[k] + ' ' + (k === 'seed' ? 'seeds' : k)).join(', ');
      return `<button class="row ${got ? 'is-on' : ''}" data-quest="${q.id}" ${done && !got ? '' : 'aria-disabled="true"'}><span><strong>${q.label}</strong><small>${have} of ${q.need}</small></span><em>${got ? 'Claimed' : (done ? 'Claim ' : '') + prize + ' + 40 XP'}</em></button>`;
    }).join('');
    this.sheet({
      title: 'Today',
      body: `<h3>${rival}'s challenge</h3><div class="rows"><button class="row ${s.daily.challenge ? 'is-on' : ''}" data-daily><span><strong>Beat today's board</strong><small>Same board for every player today. ${DAILY.moves} moves.</small></span><em>${s.daily.challenge ? 'Done · replay' : DAILY.reward.coins + ' coins'}</em></button></div>
        ${this.missionCard()}${this.passCard()}<h3>Quests</h3><div class="rows">${rows}</div><p style="margin-top:10px">New quests and a new board every day. Miss a day and nothing is lost.</p>`,
      actions: [{ label: 'Close' }],
      onOpen: root => {
        root.querySelector('[data-daily]').addEventListener('click', () => { sfx.tap(); this.startDaily(); });
        root.querySelectorAll('[data-title]').forEach(b => b.addEventListener('click', () => { sfx.tap(); s.race.title = b.dataset.title; this.save(); this.openToday(); }));
        root.querySelectorAll('[data-quest]').forEach(b => b.addEventListener('click', () => {
          const q = QUESTS.find(x => x.id === b.dataset.quest);
          if ((s.daily[q.id] || 0) < q.need || s.daily.claimed[q.id]) { sfx.nope(); return; }
          s.daily.claimed[q.id] = true; addPassXp(s, 40); s.coins += q.reward.coins || 0; s.essence += q.reward.essence || 0; s.inv.seed += q.reward.seed || 0;
          sfx.coin(); this.save(); this.refreshHud(); this.openToday();
        }));
      },
    });
  },
  startDaily() {
    const s = this.state, t = this.today(), seed = Number(t.replace(/-/g, ''));
    const rng = makeRng(seed), a = TILE_ORDER[Math.floor(rng() * 6)]; let b = TILE_ORDER[Math.floor(rng() * 6)]; if (b === a) b = TILE_ORDER[(TILE_ORDER.indexOf(a) + 1) % 6];
    const level = { id: 'daily', name: 'Daily ' + t.slice(5).replace('-', '.'), place: 'Rival challenge', moves: DAILY.moves, types: fiveKinds(a, b), seed, fixedSeed: true,
      goals: [{ kind: 'collect', type: a, n: DAILY.each }, { kind: 'collect', type: b, n: DAILY.each }], note: 'Same board for everyone today. Chains of three win a move back.', reward: s.daily.challenge ? { coins: 10, essence: 0 } : DAILY.reward };
    this.closeSheet(); this.show('puzzle'); this.puzzle.start({ level, duel: false, daily: true });
  },

  // ---------- scrolls: the story and the guide ----------
  pager({ pages, last = 'Done', done }) {
    let i = 0; const box = $('pager'), card = $('pg');
    const close = () => { box.hidden = true; if (done) done(); };
    const draw = () => {
      const pg = pages[i];
      $('pg-art').innerHTML = pg.art; $('pg-art').classList.toggle('is-pair', !!pg.pair); $('pg-back').hidden = i === 0; $('pg-step').textContent = pg.step || ''; $('pg-title').textContent = pg.title; $('pg-text').innerHTML = pg.text;
      $('pg-dots').innerHTML = pages.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
      $('pg-next').textContent = i === pages.length - 1 ? (pg.buttonLabel || last) : 'Next'; $('pg-skip').style.visibility = i === pages.length - 1 ? 'hidden' : '';
      if (pg.onShow) pg.onShow($('pg-art'));
      card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
    };
    $('pg-next').onclick = () => { sfx.tap(); if (i < pages.length - 1) { i++; draw(); } else close(); };
    $('pg-back').onclick = () => { sfx.tap(); if (i > 0) { i--; draw(); } };
    $('pg-skip').onclick = () => { sfx.tap(); close(); };
    box.hidden = false; draw(); $('pg-next').focus({ preventScroll: true });
  },
  // from/to pick a run of panels: the story is told in two halves after the first two wins, and whole from Settings
  openStory(done, from = 0, to = STORY_SCENES.length) {
    this.pager({ last: to >= STORY_SCENES.length ? 'Begin' : 'Continue', done: () => { if (to >= STORY_SCENES.length) this.state.seenStory = true; this.save(); if (done) done(); }, pages: STORY_SCENES.slice(from, to).map((sc, k) => ({ n: from + k, sc })).map(({ sc, n }) => ({
      art: `<canvas class="pg-scene" role="img" aria-label="${sc.alt}"></canvas>`, step: `Chapter one · ${n + 1} of ${STORY_SCENES.length}`, title: sc.title, buttonLabel: to >= STORY_SCENES.length ? sc.buttonLabel : null,
      onShow: root => playScene(root.querySelector('canvas'), sc.id, !!this.state.settings.reduceMotion),
      text: `<div class="pg-lines">${sc.narration.map(l => `<p>${l}</p>`).join('')}</div>` })) });
  },
  openGuide(done) {
    const strip = (file, cols, rows, row = 0) => `<div class="pg-strip" style="aspect-ratio:${cols}/1;background-image:url(assets/${file}.webp);background-size:100% ${rows * 100}%;background-position:0 ${rows > 1 ? (row / (rows - 1)) * 100 : 0}%"></div>`;
    const page = (art, title, text, where) => ({ art, title, text: `<p>${text}</p><span class="pg-where">${where}</span>` });
    const pages = [
      page(strip('tiles', 6, 2), 'Puzzles', 'Drag a tile onto its neighbour to line up three. Reach the goal before your moves run out. A chain of three wins a move back.', 'Play button · Levels tab'),
      page(strip('fx', 5, 5, this.state.char === 'oni' ? 2 : 0), 'Powers', 'Every match charges two abilities and an ultimate. Tap one when it lights up. Powers never cost a move.', 'Bottom of every puzzle'),
      page(strip('crops', 9, 3), 'Your farm', 'Tap a plot to plant. Crops grow while you are away. Harvest them, cook meals, and build the Kitchen and Shrine for boosts.', 'Home tab'),
      page(strip('ui', 8, 1), 'Every day', 'A gift for showing up, three small quests, and one board that every player shares. Miss a day and nothing is lost.', 'Today tab'),
      page('<img src="assets/s_clash.webp" alt="">', 'Spirit Rush', 'Finish three puzzles and the race opens. Jump, slide, grab Spirit Boxes and use what they give you to reach the finish before your rival.', 'Race tab'),
      page('<img src="assets/market3.webp" alt="">', 'Your stash', 'Companions that move in, decorations, your pantry, and artwork won in races.', 'Stash tab'),
    ];
    pages.forEach((pg, k) => { pg.step = `How to play · ${k + 1} of ${pages.length}`; });
    this.pager({ pages, last: 'Got it', done: () => { this.state.seenGuide = true; this.save(); if (done) done(); } });
  },

  // ---------- bottom sheet ----------
  // ----- the opening scene: one tap picks the racer and starts the tug -----
  // The film runs up to the standoff, waits there on the still picture for the choice, then runs on to the gate.
  // If the film cannot play (or motion is turned down) the still picture and the choice appear straight away.
  peachReset() {
    clearTimeout(this.peT); clearTimeout(this.peT2); const v = $('pe-vid'), still = $('pe-still'), picks = document.querySelectorAll('#pe-stage .pe-pick'), CUT = 4.4; this.peOver = false;
    const say = (q, cap) => { $('pe-q').textContent = q; $('pe-cap').textContent = cap || ''; };
    const choose = () => { if (this.peChoosing) return; this.peChoosing = true; clearTimeout(this.peT); try { v.pause(); } catch (e) { /* not playing */ } v.ontimeupdate = null; still.hidden = false; picks.forEach(b => { b.hidden = false; }); $('pe-skip').hidden = true; say('Pick your racer', 'You play as them. The other one races against you.'); };
    this.peChoosing = false; still.hidden = true; picks.forEach(b => { b.hidden = true; }); $('pe-skip').hidden = false; $('pe-skip').onclick = () => { sfx.tap(); choose(); }; say('The golden peach', 'One grows each year on the Spirit Tree.');
    if (document.documentElement.hasAttribute('data-calm')) return choose();
    const start = () => { if (this.peChoosing) return; try { v.currentTime = 0; } catch (e) { /* not seekable yet */ } v.ontimeupdate = () => { if (v.currentTime >= 2.2 && v.currentTime < CUT) $('pe-cap').textContent = 'Pan Pan and Oni both want it. Only one can have it.'; if (v.currentTime >= CUT) choose(); }; const pl = v.play(); if (pl && pl.catch) pl.catch(() => choose()); };
    if (this.peBlob) start(); else if (!this.peLoading) { this.peLoading = true; fetch('assets/wish.mp4').then(r => (r.ok ? r.blob() : Promise.reject(new Error('HTTP ' + r.status)))).then(b => { this.peBlob = URL.createObjectURL(b); v.src = this.peBlob; v.load(); if (this.screen === 'select') start(); }).catch(() => choose()); }
    this.peT = setTimeout(() => { if (!this.peChoosing && (v.paused || v.currentTime < 0.2)) choose(); }, 6000); // the film never started: go to the choice
  },
  peach(char, done) {
    const v = $('pe-vid'), name = char === 'oni' ? 'Oni' : 'Pan Pan'; let over = false; clearTimeout(this.peT);
    const end = () => { if (over) return; over = true; clearTimeout(this.peT2); v.ontimeupdate = null; v.onended = null; try { v.pause(); } catch (e) { /* stopped */ } if (this.screen === 'select') done(); };
    document.querySelectorAll('#pe-stage .pe-pick').forEach(b => { b.hidden = true; }); $('pe-skip').hidden = false; $('pe-skip').onclick = () => { sfx.tap(); end(); };
    $('pe-q').textContent = 'A bird stole the peach!'; $('pe-cap').textContent = `First to the gate wins it back. Run, ${name}!`;
    const ok = this.peBlob && v.readyState >= 1 && !document.documentElement.hasAttribute('data-calm');
    if (!ok) { this.peT2 = setTimeout(end, 1600); return; }
    $('pe-still').hidden = true; try { v.currentTime = 4.56; } catch (e) { /* stays where it paused */ }
    v.ontimeupdate = () => { if (v.currentTime >= 8.3) { $('pe-q').textContent = 'How to play'; $('pe-cap').textContent = 'You run on your own. Tap Jump and Slide to dodge.'; } }; v.onended = end;
    const pl = v.play(); if (pl && pl.catch) pl.catch(end); this.peT2 = setTimeout(end, 8000);
  },
  replayOpening() { this.closeSheet && this.closeSheet(); this.tourEnd(true); this.run.stop(); this.peachPractice = true; this.peachReset(); this.show('select'); },
  openHelp() {
    const cards = [['run', 'You run by yourself.'], ['jump', 'Tap Jump to clear low things.'], ['slide', 'Tap Slide to go under.'], ['items', 'Boxes give powers. Tap to use.'], ['stars', 'Stars fill your special.']]; let at = 0;
    this.sheet({ title: 'How to play', body: `<div class="howto"><i class="how-anim" id="how-anim" role="img"></i><p class="how-line" id="how-line" aria-live="polite"></p><div class="how-dots" id="how-dots">${cards.map(() => '<i></i>').join('')}</div><div class="how-nav"><button class="btn" id="how-back">Back</button><button class="btn btn--go" id="how-next">Next</button></div><div class="how-end" id="how-end" hidden><button class="btn btn--go" id="how-replay">Play the lesson</button><button class="btn" id="how-tour">Tour the garden</button></div></div>`, actions: [{ label: 'Close' }],
      onOpen: root => { const q = id => root.querySelector('#' + id), draw = () => { const [nm, line] = cards[at]; sprite(q('how-anim'), nm); q('how-anim').setAttribute('aria-label', line); q('how-line').textContent = line; [...q('how-dots').children].forEach((d, i) => d.classList.toggle('is-on', i === at)); q('how-back').disabled = at === 0; const last = at === cards.length - 1; q('how-next').hidden = last; q('how-end').hidden = !last; };
        q('how-next').addEventListener('click', () => { sfx.tap(); at = Math.min(cards.length - 1, at + 1); draw(); }); q('how-back').addEventListener('click', () => { sfx.tap(); at = Math.max(0, at - 1); draw(); });
        q('how-replay').addEventListener('click', () => { sfx.tap(); this.replayOpening(); }); q('how-tour').addEventListener('click', () => { sfx.tap(); this.closeSheet(); if (this.screen !== 'home') this.show('home'); setTimeout(() => this.tourStart(), 400); }); draw(); } });
  },
  // ----- missions and the word hunt: what to aim for in your next few races -----
  missionCard() {
    const R = this.state.race, mi = missionAt(R), hu = huntAt(R, this.today());
    const rows = mi.set ? mi.tasks.map(t => `<div class="mis-row ${t.have >= t.n ? 'is-on' : ''}"><span>${t.text}</span><em>${t.have >= t.n ? 'Done' : t.have + ' / ' + t.n}</em><i><b style="width:${Math.round(t.have / t.n * 100)}%"></b></i></div>`).join('') : '<p class="pass-how">Every mission set is finished.</p>';
    const word = hu.waiting ? `<p class="pass-how">Today's word is found. A new one arrives tomorrow.</p>` : `<div class="hunt">${hu.word.split('').map((ch, i) => `<b class="${i < hu.got ? 'is-on' : ''}">${i < hu.got ? ch : ''}</b>`).join('')}</div><p class="pass-how">Two letter tiles float above jumps in each race. Finish the race to keep them. The word waits until you finish it.</p>`;
    return `<h3>Missions <small style="font-weight:800;color:var(--ink-secondary)">Rank ${mi.rank}${mi.set ? ` · set ${mi.rank + 1} of ${MISSIONS.length} pays ${MISSION_PAY[mi.rank]} crystals` : ''}</small></h3><div class="mis">${rows}</div><h3>Word hunt</h3>${word}`;
  },
  // ----- the Spirit Pass card: where you are, what is next, and the title you wear -----
  passCard() {
    const R = this.state.race, pa = passAt(R), titles = Object.keys(R.titles || {}), upcoming = PASS.slice(pa.tier, pa.tier + 3).map((t, i) => `<li><b>${pa.tier + i + 1}</b><span>${passName(t)}</span></li>`).join('');
    return `<div class="pass"><h3>Spirit Pass <small>free · never expires</small></h3><p class="pass-at"><b>Tier ${pa.tier} of ${PASS.length}</b>${pa.next ? ` · ${pa.into} / ${PASS_STEP} XP` : ' · complete'}</p><div class="pass-bar"><i style="width:${Math.round(pa.into / PASS_STEP * 100)}%"></i></div>
      ${upcoming ? `<ol class="pass-next">${upcoming}</ol>` : ''}<p class="pass-how">Every race pays XP: more for placing higher, collecting stars and holding top speed. Quests pay 40.</p>
      ${titles.length ? `<div class="pass-titles"><small>Your title</small>${titles.map(t => `<button class="${R.title === t ? 'is-on' : ''}" data-title="${t}">${t}</button>`).join('')}</div>` : ''}</div>`;
  },
  // ----- the leaderboard: your times and your friends' recorded runs. Nothing on it is invented. -----
  openBoard(tab, course) {
    if (!this.state.race.name && !this.state.race.nameAsked) return this.openName(() => this.openBoard(tab, course));
    const R = this.state.race, esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), wkCourse = weeklyCourse(); tab = tab || 'week'; course = tab === 'week' ? wkCourse : course || R.pick || wkCourse;
    const rows = boardRows(R, course, tab === 'week'), me = rows.find(r => r.me), others = rows.filter(r => !r.me), ends = weekEnds(), left = Math.max(0, ends - Date.now()), d = Math.floor(left / 864e5), h = Math.floor(left % 864e5 / 36e5);
    const when = ends.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    let target;
    if (!me) target = others.length ? `Finish once to set your time. ${esc(others[0].name)} leads with ${clock(others[0].time)}.` : 'Finish once to set your time.';
    else if (!others.length) target = `Your best is ${clock(me.time)}. Set a time, then invite a friend.`;
    else if (me.rank === 1) { const nx = rows[rows.indexOf(me) + 1]; target = nx ? `You lead. ${esc(nx.name)} is ${(nx.time - me.time).toFixed(2)} s behind.` : `You lead with ${clock(me.time)}.`; }
    else { const up = rows[rows.indexOf(me) - 1]; target = `${esc(up.name)} ${clock(up.time)} • You ${clock(me.time)} • Cut ${(me.time - up.time + 0.01).toFixed(2)} s to pass ${esc(up.name)}.`; }
    const list = rows.length ? rows.map(r => `<li class="${r.me ? 'is-me' : ''}"><b>${r.rank}</b><span><strong>${esc(r.me ? (R.name || 'You') + (R.name ? ' (you)' : '') : r.name)}</strong><small>${(RACERS[r.racer] || {}).name || ''}${r.me ? (R.title ? ' · ' + esc(R.title) : '') + ((R.mis || {}).set ? ' · Rank ' + R.mis.set : '') : ' · recorded run'}</small></span><em>${clock(r.time)}</em>${r.me ? '' : `<button class="lb-race" data-idx="${r.idx}">Race</button>`}</li>`).join('') : '<li class="lb-empty">No times yet.</li>';
    const mine = tab === 'all' ? ((R.log || {})[course] || []) : [], hist = mine.length > 1 ? `<p class="lb-hist"><b>Your best runs</b> ${mine.map(x => clock(x.t)).join(' · ')}</p>` : '';
    const last = tab === 'week' && R.weekly && R.weekly.last ? `<p class="lb-hist">Last week: ${courseOf(R.weekly.last.course).name}, ${clock(R.weekly.last.best)}</p>` : '';
    const chips = tab === 'all' ? `<div class="lb-chips">${COURSES.map(c => `<button class="${c.id === course ? 'is-on' : ''}" data-course="${c.id}">${c.name}</button>`).join('')}</div>` : '';
    this.sheet({ title: 'Leaderboard', body: `<div class="lb"><div class="lb-tabs"><button class="${tab === 'week' ? 'is-on' : ''}" data-tab="week">This week</button><button class="${tab === 'all' ? 'is-on' : ''}" data-tab="all">All time</button></div>${chips}
      <p class="lb-head"><b>${courseOf(course).name}</b> · Fastest time wins${tab === 'week' ? `<small>New course ${when} · ${d ? d + ' d ' : ''}${h} h left</small>` : ''}</p><ol class="lb-list">${list}</ol><p class="lb-target">${target}</p>${hist}${last}
      <div class="lb-acts"><button class="btn btn--go" id="lb-try">Try course</button><button class="btn" id="lb-invite">Invite a friend</button><button class="btn" id="lb-code">Add a friend's code</button></div>
      <p class="lb-note">Friends' times come from the race codes they send you. A worldwide board needs online play, which is not built yet.</p></div>`, actions: [{ label: 'Close' }],
      onOpen: root => { const go = opts => { sfx.tap(); this.closeSheet(); this.tourEnd(true); this.run.stop(); this.show('run'); this.lobby.close(); this.run.start({ course, free: true, level: 10, pick: R.racer || this.state.char, ...opts }); };
        root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { sfx.tap(); this.openBoard(b.dataset.tab, course); })); root.querySelectorAll('[data-course]').forEach(b => b.addEventListener('click', () => { sfx.tap(); this.openBoard('all', b.dataset.course); }));
        root.querySelector('#lb-try').addEventListener('click', () => go({})); root.querySelector('#lb-invite').addEventListener('click', () => { sfx.tap(); this.invite(); });
        root.querySelector('#lb-code').addEventListener('click', () => { sfx.tap(); this.closeSheet(); this.lobby.friend(); });
        root.querySelectorAll('.lb-race').forEach(b => b.addEventListener('click', () => { const f = (R.friends || [])[+b.dataset.idx], run = f && decodeRun(f.code); if (!run || run.error) { sfx.nope(); return; } go({ ghost: run }); })); } });
  },
  // ----- the cloud spirit's tour: one line per place, a ring on the thing itself -----
  tourStops() { const g = (x, y, w, h) => ({ garden: [x, y, w, h] }), lvl = this.state.race.level || 0; return [
    { ...g(52, 266, 70, 70), text: 'The Race Gate. Every race starts here.' }, { ...g(195, 375, 190, 76), text: 'Plots. Plant a seed. It grows while you race.' },
    { ...g(92, 296, 76, 70), text: 'House. Change racer and try their powers.' }, { ...g(195, 296, 76, 70), text: 'Shrine. Match tiles to win seeds.' },
    { ...g(298, 296, 76, 70), text: lvl >= 3 ? 'Kitchen. Bake snacks that help you race.' : 'Kitchen. Opens when you finish Level 3.' }, { ...g(152, 256, 100, 100), text: 'The Spirit Tree. Finish levels to grow it back.' },
    { el: 'home-race', text: 'Race. Always your next level.' }, { el: 'home-road', text: 'Path. Every level and its reward.' }, { el: 'home-board', text: 'Rank. Beat your friends\' times.' }, { el: 'nav-explore', text: 'Games. Mini-games pay seeds and crystals.' }, { el: 'nav-collection', text: 'Stash. Everything you own.' }, { el: 'hud-help', text: 'Need me again? Tap the question mark.' }]; },
  tourStart() { if (this.screen !== 'home') return; this.tourAt = -1; $('tour').hidden = false; $('guide').classList.add('is-toured'); this.tourStep(1); },
  tourEnd(quiet) { if ($('tour').hidden) return; $('tour').hidden = true; stopSprite(document.querySelector('.tour-face')); $('guide').classList.remove('is-toured'); (this.state.race.steps = this.state.race.steps || {}).tour = 1; if (!quiet) this.save(); },
  tourStep(d) {
    const stops = this.tourStops(); this.tourAt += d; if (this.tourAt >= stops.length) return this.tourEnd();
    const st = stops[this.tourAt], host = $('screen-home').getBoundingClientRect(); let r;
    if (st.garden) { const c = $('home-canvas').getBoundingClientRect(), h = this.home, [x, y, w, hh] = st.garden; r = { left: c.left + h.ox + (x - w / 2) * h.k, top: c.top + h.oy + (y - hh / 2) * h.k, width: w * h.k, height: hh * h.k }; }
    else { const e = $(st.el); if (!e || !e.getBoundingClientRect().width) return this.tourStep(1); r = e.getBoundingClientRect(); }
    const ring = $('tour-ring'), card = $('tour-card'), pad = 5; ring.style.left = r.left - host.left - pad + 'px'; ring.style.top = r.top - host.top - pad + 'px'; ring.style.width = r.width + pad * 2 + 'px'; ring.style.height = r.height + pad * 2 + 'px';
    sprite(document.querySelector('.tour-face'), this.tourAt === stops.length - 1 ? 'cloud_happy' : 'cloud_talk');
    $('tour-text').textContent = st.text; $('tour-n').textContent = `${this.tourAt + 1} of ${stops.length}`; $('tour-next').textContent = this.tourAt === stops.length - 1 ? 'Got it' : 'Next';
    const ch = card.offsetHeight || 96, mid = r.top - host.top + r.height / 2, below = r.top - host.top + r.height + 14; card.style.top = (mid < host.height * 0.55 ? Math.min(below, host.height - ch - 10) : Math.max(10, r.top - host.top - ch - 14)) + 'px';
  },
  sheet({ title, body, actions = [], onOpen }) {
    $('sh-title').textContent = title;
    $('sh-body').innerHTML = body || '';
    const box = $('sh-actions'); box.textContent = '';
    actions.forEach((a, i) => {
      const b = document.createElement('button');
      b.className = 'btn' + (a.primary ? ' btn--go' : i ? ' btn--ghost' : '');
      b.textContent = a.label;
      if (a.disabled) b.setAttribute('aria-disabled', 'true');
      b.addEventListener('click', () => { if (performance.now() - this.sheetAt < 350) return; sfx.tap(); if (!a.keep) this.closeSheet(); if (a.run) a.run(); });
      box.append(b);
    });
    $('sheet').hidden = false; this.sheetAt = performance.now(); // a finger tap that opens a sheet is followed by a click in the same spot: it must not close the sheet it just opened
    if (onOpen) onOpen($('sh-body'));
    const first = box.querySelector('button'); if (first) first.focus({ preventScroll: true });
  },
  closeSheet() { $('sheet').hidden = true; },

  // ---------- flow ----------
  goHome() { this.closeSheet(); this.show('home'); this.nextStory(); },
  // Chapter one arrives in two halves, each after a win, so the first thing a new player does is play
  // true when a half of the story is waiting to be shown: the daily gift and the race news then wait their turn
  storyDue() { const s = this.state, wins = s.completedPuzzles || 0; return !s.seenStory && ((!s.storyPart && wins >= 1) || (s.storyPart === 1 && wins >= 2)); },
  nextStory() {
    const s = this.state, wins = s.completedPuzzles || 0, half = Math.ceil(STORY_SCENES.length / 2); if (s.seenStory || !$('pager').hidden) return;
    if (!s.storyPart && wins >= 1) { s.storyPart = 1; this.save(); this.openStory(null, 0, half); }
    else if (s.storyPart === 1 && wins >= 2) { s.storyPart = 2; this.save(); this.openStory(null, half, STORY_SCENES.length); }
  },

  startLevel(index) {
    const level = LEVELS[index]; if (!level) return;
    this.closeSheet(); this.show('puzzle'); this.puzzle.start({ level, duel: false });
  },

  // Every third puzzle is a Word Garden. The count is of puzzles finished, so a restart never moves it.
  nextMode() { const s = this.state; return s.word && !s.word.tut && (s.completedPuzzles || 0) < 2 ? 'standardPuzzle' : getPuzzleMode((s.completedPuzzles || 0) + 1); },
  playNext() { if (this.nextMode() === 'wordGarden') this.startWords(); else this.startLevel(Math.min(this.state.cleared, LEVELS.length - 1)); },
  startWords(opts) { this.closeSheet(); this.show('words'); this.words.start(opts); },
  // A puzzle was finished successfully (any mode). The third one opens the Rivalry Duel.
  puzzleDone() {
    const s = this.state; s.completedPuzzles = (s.completedPuzzles || 0) + 1;
    if (DUEL_ENABLED && !s.rivalry.unlocked && s.completedPuzzles >= DUEL_UNLOCK_REQUIREMENT) { s.rivalry.unlocked = true; s.duelNews = true; this.notify.push({ type: 'unlock', title: 'Rival Run unlocked', description: CHARACTERS[CHARACTERS[s.char].rival].name + ' is waiting for you.', icon: 'storm', duration: 2000 }); }
    this.save();
  },
  // Back on the farm after the unlock: the emblem comes alive and the player is asked, never pushed.
  duelNews() {
    const s = this.state; if (!DUEL_ENABLED || !s.duelNews) return;
    if (this.storyDue() || !$('sheet').hidden || !$('pager').hidden) return; // one thing at a time: the news keeps until the next visit home
    s.duelNews = false; this.save();
    const rival = CHARACTERS[CHARACTERS[s.char].rival].name, btn = $('nav-battle');
    this.refreshHud(); btn.classList.remove('is-new'); void btn.offsetWidth; btn.classList.add('is-new'); setTimeout(() => btn.classList.remove('is-new'), 1600);
    setTimeout(() => { if (this.screen !== 'home' || !$('sheet').hidden || !$('pager').hidden) return; this.sheet({ title: 'There goes that bird!', body: `<p>The golden fruit has been spotted.</p>`, actions: [{ label: 'Race Now', primary: true, run: () => this.startRivalry() }, { label: 'Later' }] }); }, 1500);
  },
  showWordResult({ won, score, level, found, gift, perk, next, replay, best }) {
    const r = WORD_RULES.reward, cry = won && !replay ? Math.min(24, found) : 0; if (cry) { this.state.inv.crystal += cry; this.save(); this.refreshHud(); }
    let body = `<p class="big">${score.toLocaleString()}</p><p>${found} word${found === 1 ? '' : 's'} found${best ? ' · longest: ' + best.toUpperCase() : ''}</p>`;
    if (won && !replay) body += `<p>+${r.coins} coins · +${r.seed} seeds · +${r.essence} essence${gift ? ' · +1 ' + gift : ''}</p><div class="plot-card"><b>For the race: +${cry} crystals · +${r.seed} seeds</b>Crystals buy trails. Seeds grow snacks that boost your next race.</div>`;
    else if (won) body += '<p>Practice round: nothing is counted twice.</p>';
    if (perk) body += `<p><strong>Perk unlocked: ${perk.name}.</strong> ${perk.what}</p>`;
    if (next) body += `<p><small>Next: ${next.label}, ${next.size}×${next.size}, ${next.target} points${next.seconds ? ' in ' + next.seconds + ' seconds' : ''}${next.minLen > 3 ? ', words of ' + next.minLen + ' letters or more' : ''}.</small></p>`;
    else body += `<p>${score} of ${level.target}. Nothing is lost. ${this.state.settings.untimedWords ? '' : 'You can turn the timer off in Settings.'}</p>`;
    const actions = won ? [{ label: 'Next puzzle', primary: true, run: () => this.playNext() }, { label: 'Back home', run: () => this.goHome() }] : [{ label: 'Try again', primary: true, run: () => this.startWords() }, { label: 'Back home', run: () => this.goHome() }];
    this.sheet({ title: won ? 'Garden complete' : "Time's up", body, actions });
  },

  startRivalry() { if (!isDuelUnlocked(this.state)) return this.openBattle(); this.closeSheet(); this.run.stop(); this.show('run'); this.lobby.open(); },

  startDuel() {
    const s = this.state, n = s.duelWins;
    const level = {
      id: 'duel', name: 'Rival Duel', place: 'The Crossroads', moves: DUEL.moves, types: fiveKinds('storm', 'ember', 'water', 'leaf'), seed: 1000 + n * 13,
      goals: [{ kind: 'rival', hp: DUEL.baseHp + n * DUEL.hpPerWin, hit: DUEL.baseHit + n * DUEL.hitPerWin, every: DUEL.every }],
      note: `Your element hurts most. Moonwater heals you. Spirit Leaf builds guard.`, reward: DUEL.reward,
    };
    this.closeSheet(); this.show('puzzle'); this.puzzle.start({ level, duel: true });
  },

  showResult({ won, stars, level, duel, daily, gains, pipBonus, bonusCoins, points, newBest, knocked, unlocked }) {
    const me = CHARACTERS[this.state.char].name, rival = CHARACTERS[CHARACTERS[this.state.char].rival].name;
    let body = `<p class="big">${points.toLocaleString()}</p>`;
    if (won) {
      if (!duel && !daily) body += `<p class="stars" aria-label="${stars} of 3 stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</p>`;
      body += `<p>${newBest ? 'New best. ' : ''}+${level.reward.coins + bonusCoins} coins${bonusCoins ? ' (' + bonusCoins + ' for moves saved)' : ''} · +${level.reward.essence} essence</p><div class="gains" id="res-gains"></div>`;
      body += `<div class="plot-card"><b>For the race: +${(gains && gains.seed) || 0} seeds</b>Plant them. Two crops make a snack that boosts your next race.</div>`;
      if (pipBonus) body += `<p>Pip found ${pipBonus} extra seeds.</p>`;
      if (unlocked) body += `<p><strong>${COMPANIONS[unlocked].name} moved in.</strong> ${COMPANIONS[unlocked].what}</p>`;
    } else {
      body += `<p>${duel || level.goals.some(g => g.kind === 'rival') ? rival + ' is going to be unbearable about this.' : 'So close. Nothing is lost.'}</p>`;
    }
    const brag = `${me} scored ${points.toLocaleString()} on ${level.name} in MKYŌ: Rival Grounds. ${rival} is furious. mkyostudio.com`;
    const nextIndex = LEVELS.findIndex(l => l.id === level.id) + 1;
    const again = () => (daily ? this.startDaily() : duel ? this.startDuel() : this.startLevel(nextIndex - 1));
    const actions = [];
    if (won && !duel && !daily && nextIndex > 0 && nextIndex < LEVELS.length) actions.push({ label: this.nextMode() === 'wordGarden' ? 'Next: Word Garden' : 'Next level', primary: true, run: () => (this.nextMode() === 'wordGarden' ? this.startWords() : this.startLevel(nextIndex)) });
    if (won && duel) actions.push({ label: 'Fight again (harder)', primary: true, run: () => this.startDuel() });
    if (!won) actions.push({ label: 'Try again', primary: true, run: again });
    if (won) actions.push({ label: 'Copy score to share', keep: true, run: () => {
      const btn = [...document.querySelectorAll('#sh-actions button')].find(b => b.textContent.startsWith('Cop'));
      const ok = () => { if (btn) btn.textContent = 'Copied'; };
      try { navigator.clipboard.writeText(brag).then(ok, () => { if (btn) btn.textContent = 'Copy not allowed here'; }); } catch (e) { if (btn) btn.textContent = 'Copy not allowed here'; }
    } });
    if (won && (daily || duel)) actions.push({ label: 'Play it again', run: again });
    actions.push({ label: 'Back home', run: () => this.goHome() });
    this.sheet({
      title: won ? (duel ? rival + ' beaten' : daily ? 'Daily cleared' : 'Cleared') : (knocked ? 'Out of energy' : 'Out of moves'), body, actions,
      onOpen: root => {
        const g = root.querySelector('#res-gains'); if (!g) return;
        for (const type of TILE_ORDER) if (gains[type]) { const p = document.createElement('span'); p.append(tileIcon(type, 18), '+' + gains[type]); g.append(p); }
        if (!g.children.length) g.remove();
      },
    });
  },

  // ---------- menus ----------
  openExplore() {
    const s = this.state;
    const rows = LEVELS.map((l, i) => {
      const open = i <= s.cleared, best = s.best[l.id] || 0;
      const kind = l.goals.some(g => g.kind === 'rival') ? 'Rival puzzle' : l.goals.some(g => g.kind === 'cleanse') ? 'Heal the soil' : 'Harvest';
      return `<button class="row" data-level="${i}" ${open ? '' : 'aria-disabled="true"'}><span><strong>${l.id}. ${l.name}</strong><small>${l.place} · ${kind}</small></span><em>${open ? (best ? '★'.repeat(best) + '☆'.repeat(3 - best) : 'New') : 'Locked'}</em></button>`;
    }).join('');
    this.sheet({
      title: 'Levels', body: `<p>Ten islands knocked loose when the Spirit World broke. Clear one to open the next.</p><div class="rows">${rows}</div>`, actions: [{ label: 'Close' }],
      onOpen: root => root.querySelectorAll('[data-level]').forEach(b => b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') === 'true') { sfx.nope(); return; } sfx.tap(); this.startLevel(+b.dataset.level); })),
    });
  },

  openBattle() {
    const s = this.state, me = CHARACTERS[s.char], rival = CHARACTERS[me.rival], kit = KITS[s.char], rv = s.rivalry;
    const open = isDuelUnlocked(s), have = Math.min(DUEL_UNLOCK_REQUIREMENT, s.completedPuzzles || 0), tier = Math.min(RIVALRY.maxTier, rv.wins);
    if (!open) {
      const pips = [0, 1, 2].map(i => `<i class="${i < have ? 'is-on' : ''}"></i>`).join('');
      return this.sheet({ title: 'Race Your Rival', body: `<p>Complete ${DUEL_UNLOCK_REQUIREMENT} puzzles to unlock Spirit Rush.</p><div class="duel-prog" role="img" aria-label="${have} of ${DUEL_UNLOCK_REQUIREMENT} puzzles complete">${pips}<span>Progress — ${have}/${DUEL_UNLOCK_REQUIREMENT}</span></div><p><small>Only finished puzzles count. Every third puzzle is a Word Garden.</small></p>`,
        actions: [{ label: 'Play puzzle', primary: true, run: () => this.playNext() }, { label: 'Close' }] });
    }
    this.startRivalry(); // straight to the race lobby
  },


  // the numbered road: where you are and what the next finishes open
  // The path: every level as a stop on one winding trail. Gold = finished, pulsing = next, grey = not yet.
  openRoad() {
    const R = this.state.race, at = playLevel(R), lv = R.level || 0, me = R.racer || this.state.char, face = RACERS[me] && RACERS[me].anim.face;
    const missing = l => { const st = (R.stars || {})[l.n] || {}; return [!st.g && l.goal, !st.w && 'Finish first'].filter(Boolean); };
    let last = null, k = 0;
    const stops = ROAD.map(l => { const done = lv >= l.n, next = l.n === at, c = l.course && courseOf(l.course); let head = '';
      const dx = Math.round(Math.sin(k++ * 1.1) * 26);
      if (l.course !== last) { head = (last === null ? '' : '</div></li>') + `<li class="path-world ${lv + 1 >= l.n ? '' : 'pw-locked'}" style="--bg:url(assets/crs_${l.course}.webp)"><b class="path-name">${c ? c.name : ''}</b><div class="path-stops">`; last = l.course; } // each stretch of the path sits in its own world
      return head + `<div class="path-stop ${done ? 'pst-done' : next ? 'pst-next' : 'pst-locked'}" style="--dx:${dx}%"><button data-stop="${l.n}" aria-label="Level ${l.n}${done ? ', finished' : next ? ', next' : ', locked'}">${next && face ? `<i class="path-me" style="background-image:url(assets/r_${me}_${face[0]}.webp)"></i>` : ''}${l.soon ? '…' : l.n}</button><span>${done ? starText(starsOf(R, l.n)) : ''}</span><small>${l.reward}</small></div>`; }).join('') + '</div></li>';
    const nx = nextStarReward(R), total = totalStars(R), all = BUILT_LEVELS * 3;
    const card = n => { const l = ROAD.find(x => x.n === n) || ROAD[0], done = lv >= l.n, next = l.n === at, miss = done ? missing(l) : [];
      const line = l.soon ? 'Coming in a later update.' : done ? (miss.length ? 'Stars left: ' + miss.join(' · ') : 'All three stars earned.') : next ? `${l.opens}. Extra star: ${l.goal}.` : `Finish Level ${l.n - 1} to open this.`;
      const btn = l.soon ? '' : done ? (miss.length ? `<button class="btn btn--go" data-go="${l.n}">Replay Level ${l.n}</button>` : '') : next ? `<button class="btn btn--go" data-go="0">Race • Level ${l.n}</button>` : '';
      return `<h4>Level ${l.n} · ${l.reward}</h4><p>${line}</p>${btn}`; };
    this.sheet({ title: 'The path', body: `<p class="path-top"><b>${total} of ${all} stars</b>${nx ? ` · ${nx.need} more for ${nx.name}` : ' · every star reward earned'}</p><div class="path-bar"><i style="width:${Math.round(total / all * 100)}%"></i></div><ol class="path">${stops}</ol><div class="path-card" id="path-card">${card(at || lv || 1)}</div>`,
      onOpen: root => { const box = root.querySelector('#path-card'), pick = n => { box.innerHTML = card(n); root.querySelectorAll('.path-stop').forEach(li => li.classList.toggle('pst-sel', +li.querySelector('button').dataset.stop === n)); };
        root.querySelectorAll('[data-stop]').forEach(b => b.addEventListener('click', () => { sfx.tap(); pick(+b.dataset.stop); }));
        box.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; sfx.tap(); this.closeSheet(); if (+b.dataset.go) { this.run.stop(); this.show('run'); this.lobby.close(); this.run.start({ level: +b.dataset.go, pick: this.state.race.racer || this.state.char }); } else this.startRivalry(); });
        const cur = root.querySelector('.path-stop.pst-next') || root.querySelector('.path-stop'); if (cur) cur.scrollIntoView({ block: 'center' }); },
      actions: [{ label: 'Close' }] });
  },
  // Getting started: one step at a time, in plain words, with one button that takes you there. It reads the save, so it can never get stuck.
  guideSteps() {
    const s = this.state, R = s.race, st = R.steps || {}, lv = R.level || 0, grow = s.plots.find(p => p), ripe = s.plots.some(p => this.home.ripe(p));
    const left = grow && !ripe ? Math.max(1, Math.ceil((this.home.growMs(grow.crop) - (Date.now() - grow.at)) / 1000)) : 0;
    return [
      { t: 'Run your first race', x: 'Jump the log, slide under the branch, grab the box.', done: lv >= 1, go: 'race', b: 'Race' },
      { t: 'Plant your seed', x: 'Tap an empty plot. Cloud Wheat grows in 20 seconds.', done: !!st.plant || !!st.harvest, go: 'plant', b: 'Plant' },
      { t: ripe ? 'Harvest your wheat' : 'Your wheat is growing', x: ripe ? 'Tap the crop with the leaf bouncing on it.' : `Ready in ${left || 20} s. It keeps growing while you race.`, done: !!st.harvest, go: ripe ? 'harvest' : 'race', b: ripe ? 'Harvest' : 'Race meanwhile' },
      { t: 'Finish Level 3', x: `The kitchen opens there. You are on Level ${Math.min(3, lv + 1)}.`, done: lv >= 3, go: 'race', b: 'Race' },
      { t: 'Make a snack', x: '2 wheat make a Cloud Bun. It blocks one hit in a race.', done: !!st.bake || !!st.snackRace, go: 'kitchen', b: 'Open kitchen' },
      { t: 'Race with your snack', x: 'It rides with you and is used when you finish.', done: !!st.snackRace, go: 'race', b: 'Race' },
    ];
  },
  renderGuide() {
    const el = $('guide'); if (!el) return; const R = this.state.race, steps = this.guideSteps(), i = steps.findIndex(x => !x.done), on = !!this.state.char && !R.guideOff && i >= 0;
    el.hidden = !on; document.body.classList.toggle('has-guide', on); if (!on) return; const cur = steps[i];
    el.innerHTML = `<div class="gd-top"><b>Getting started</b><span class="gd-dots">${steps.map((x, n) => `<i class="${x.done ? 'on' : n === i ? 'now' : ''}"></i>`).join('')}</span><button class="gd-hide" id="gd-hide" aria-label="Hide the guide">Hide</button></div><div class="gd-step"><span><strong>${i + 1}. ${cur.t}</strong><small>${cur.x}</small></span><button class="btn btn--go" id="gd-go">${cur.b}</button></div>`;
    $('gd-hide').addEventListener('click', () => { sfx.tap(); R.guideOff = true; this.save(); this.renderGuide(); });
    $('gd-go').addEventListener('click', () => { sfx.tap(); const s = this.state, free = s.plots.findIndex((p, n) => !p && n < this.home.plotsOpen());
      if (cur.go === 'race') this.startRivalry(); else if (cur.go === 'plant') this.home.openPlant(Math.max(0, free)); else if (cur.go === 'harvest') { const n = s.plots.findIndex(p => this.home.ripe(p)); if (n >= 0) this.home.tapPlot(n); setTimeout(() => this.refreshHud(), 900); } else if (cur.go === 'kitchen') this.home.openKitchen(); });
  },
  // Send the game to a friend: the phone's share sheet where there is one, otherwise copy, otherwise show the text to copy by hand.
  invite() { if (!this.state.race.name && !this.state.race.nameAsked) return this.openName(() => this.invite());
    const text = inviteText(this.state.race), show = note => this.sheet({ title: 'Send to a friend', body: `<p>${note}</p><textarea class="inv" readonly rows="5">${text.replace(/[<>&]/g, '')}</textarea><p><small>Your friend opens the link, plays, and can enter your code under Race → Friend race.</small></p>`, actions: [{ label: 'Copy', primary: true, keep: true, run: () => { const t = document.querySelector('.inv'); if (t) { t.focus(); t.select(); try { document.execCommand('copy'); } catch (e) { /* they can copy by hand */ } } } }, { label: 'Close' }] });
    if (navigator.share) { navigator.share({ text }).catch(e => { if (!e || e.name !== 'AbortError') show('Sharing is not available here. Copy this message and send it.'); }); return; }
    try { navigator.clipboard.writeText(text).then(() => show('Copied. Paste it into a text to your friend.'), () => show('Copy this message and send it to your friend.')); } catch (e) { show('Copy this message and send it to your friend.'); }
  },
  // The chain in one line, with what you hold at each link: mini games -> seeds -> crops -> snacks -> race boost
  chainHtml() {
    const s = this.state, R = s.race, crops = s.inv.cloud + s.inv.thunder + s.inv.pepper, growing = s.plots.filter(p => p).length, snacks = s.meals.bun + s.meals.jam + s.meals.skewer, eq = R.snack && s.meals[R.snack] > 0 ? RECIPES[R.snack] : null;
    const link = (t, n, x) => `<span class="ch"><b>${t}</b><em>${n}</em><small>${x}</small></span>`;
    return `<div class="chain">${link('Mini games', '▶', 'win seeds')}<i>→</i>${link('Seeds', s.inv.seed, 'plant them')}<i>→</i>${link('Crops', crops + (growing ? '+' + growing : ''), 'harvest 2')}<i>→</i>${link('Snacks', snacks, 'make 1')}<i>→</i>${link('Race boost', eq ? '✓' : '–', eq ? eq.name : 'equip one')}</div>`;
  },
  openGames() {
    const s = this.state, wordsOpen = !!(s.word);
    this.sheet({ title: 'Mini games', body: `<p>Mini games win you <b>seeds</b>. Seeds grow <b>crops</b>. Two crops make a <b>snack</b>. A snack gives you a <b>boost in your next race</b>.</p>${this.chainHtml()}
      <div class="rows"><button class="row row--pic" data-game="match"><i class="th" style="background-image:url(assets/kn_shrine.webp);background-size:contain"></i><span><strong>Shrine Match</strong><small>Match three. Every seed tile you clear is a seed.</small></span><em class="pill pill--buy">Play</em></button>
      <button class="row row--pic" data-game="words"><i class="th" style="background-image:url(assets/kn_story.webp);background-size:contain"></i><span><strong>Word Garden</strong><small>Spell words. Pays seeds, and 1 crystal a word for skins.</small></span><em class="pill pill--buy">Play</em></button><button class="row row--pic" data-game="levels"><i class="th" style="background-image:url(assets/kn_map.webp);background-size:contain"></i><span><strong>Match levels</strong><small>Pick any Shrine Match level you have opened.</small></span><em class="pill">Open</em></button></div>
      <div class="plot-card"><b>What each snack does in a race</b>Cloud Bun (2 Cloud Wheat): blocks one hit.<br>Storm Jam (2 Stormberry, from Level 4): start with 33% Spirit.<br>Pepper Skewer (2 Fire Pepper, from Level 5): your first Dash lasts longer.</div>`,
      actions: [{ label: 'Close' }], onOpen: root => root.querySelectorAll('[data-game]').forEach(b => b.addEventListener('click', () => { sfx.tap(); if (b.dataset.game === 'words') this.startWords(); else if (b.dataset.game === 'levels') this.openExplore(); else this.startLevel(Math.min(this.state.cleared, LEVELS.length - 1)); })) });
  },
  // one card that says what each part of the game pays into the race
  openHow() {
    const card = (t, x) => `<div class="plot-card"><b>${t}</b>${x}</div>`;
    this.sheet({ title: 'How it all feeds the race', body:
      card('Race', 'Finish a level to open the next course, crop or power-up. Every race pays crystals and 1 seed.') +
      card('Garden → Kitchen', 'Plant a seed, harvest 2, make a snack. One snack rides with you:<br>Cloud Bun blocks one hit · Storm Jam starts you at 33% Spirit · Pepper Skewer makes your first Dash longer.') +
      card('Shrine Match', 'Seed tiles you match become seeds for the garden.') +
      card('Word Garden', 'Pays seeds, and 1 crystal for every word you find.') +
      card('Crystals', 'Buy skins and trails in the race lobby. Looks only.') +
      card('Stars and wins', 'Level 7 opens the Spirit Arena. Winning 3 races as a racer earns that racer a skin.'),
      actions: [{ label: 'Race', primary: true, run: () => this.startRivalry() }, { label: 'Close' }] });
  },
  openCollection() {
    const s = this.state;
    const pipPic = '<svg class="th" viewBox="0 0 52 52" aria-hidden="true"><ellipse cx="18" cy="43" rx="9" ry="4.5" fill="#FBF6EA" stroke="#38251D" stroke-width="2.5"/><ellipse cx="35" cy="43" rx="9" ry="4.5" fill="#FBF6EA" stroke="#38251D" stroke-width="2.5"/><rect x="20" y="27" width="12" height="14" rx="4" fill="#FBF6EA" stroke="#38251D" stroke-width="2.5"/><path d="M10 28a16 13 0 0 1 32 0z" fill="#D9553A" stroke="#38251D" stroke-width="2.5"/><circle cx="20" cy="21" r="2.4" fill="#FBF6EA"/><circle cx="31" cy="19" r="2" fill="#FBF6EA"/></svg>';
    const comp = Object.keys(COMPANIONS).map(id => { const c = COMPANIONS[id], has = s.companions[id]; return `<div class="row row--pic ${has ? 'is-have' : 'is-locked'}">${id === 'mochi' ? '<i class="th" style="background-image:url(assets/ic_mochi.webp);background-size:contain"></i>' : pipPic}<span><strong>${c.name}</strong><small>${c.what}</small></span><em>${has ? 'Lives here' : c.from}</em></div>`; }).join('');
    const thumb = d => d.cell < 0 ? 'background-image:url(assets/h_gate.webp);background-size:200% 100%;background-position:0 0' : `background-position:${(d.cell % 4) * 33.333}% ${Math.floor(d.cell / 4) * 33.333}%`;
    const decor = Object.keys(DECOR).map(id => { const d = DECOR[id], st = s.decor[id], poor = st === undefined && s.coins < d.cost; return `<button class="row row--pic ${st ? 'is-have' : ''}" data-decor="${id}"><i class="th th--kit" style="${thumb(d)}"></i><span><strong>${d.name}</strong><small>${st === undefined ? d.what : st ? 'In your garden' : 'Put away'}</small></span><em class="pill ${st === undefined ? (poor ? 'pill--no' : 'pill--buy') : ''}">${st === undefined ? `<i class="coin"></i>${d.cost}` : st ? 'Put away' : 'Place'}</em></button>`; }).join('');
    const crops = Object.keys(CROPS).map(id => { const c = CROPS[id]; return `<button class="row" data-sell="${id}" ${s.inv[id] ? '' : 'aria-disabled="true"'}><span><strong>${c.name}</strong><small>You have ${s.inv[id]}</small></span><em>Sell 1 for ${c.sell} coins</em></button>`; }).join('');
    const meals = Object.keys(RECIPES).filter(id => s.meals[id]).map(id => `${s.meals[id]} ${RECIPES[id].name}`).join(', ');
    this.sheet({
      title: 'Stash',
      body: `${s.rivalry.art ? '<h3>Artwork</h3><img class="art-card" src="assets/yinyang.webp" alt="Yin-Yang (Dark): the panther and the oni in their true forms, circling a yin-yang.">' : ''}<h3>Companions</h3><div class="rows">${comp}</div><h3>Decorations</h3><div class="rows">${decor}</div>
        <h3>Pantry</h3><div class="gains" id="col-inv"></div><div class="rows">${crops}</div><p style="margin-top:10px">${meals ? 'Cooked and waiting: ' + meals + '.' : 'No meals cooked. Build the Kitchen to cook.'}</p>`,
      actions: [{ label: 'Close' }],
      onOpen: root => {
        const inv = root.querySelector('#col-inv');
        for (const type of TILE_ORDER) { const p = document.createElement('span'); p.title = TILES[type].name; p.append(tileIcon(type, 18), String(s.inv[type] || 0)); inv.append(p); }
        root.querySelectorAll('[data-decor]').forEach(b => b.addEventListener('click', () => {
          const id = b.dataset.decor, d = DECOR[id];
          if (s.decor[id] === undefined) { if (s.coins < d.cost) { sfx.nope(); b.classList.remove('is-shake'); void b.offsetWidth; b.classList.add('is-shake'); return; } s.coins -= d.cost; s.decor[id] = true; sfx.build(); } else { s.decor[id] = !s.decor[id]; sfx.tap(); }
          if (s.decor[id]) this.home.pop['d_' + id] = performance.now();
          this.save(); this.refreshHud(); this.openCollection();
        }));
        root.querySelectorAll('[data-sell]').forEach(b => b.addEventListener('click', () => {
          const id = b.dataset.sell; if (!s.inv[id]) { sfx.nope(); return; }
          s.inv[id]--; s.coins += CROPS[id].sell; sfx.coin(); this.save(); this.refreshHud(); this.openCollection();
        }));
      },
    });
  },

  // Your racing name: shown on the leaderboard and carried in the codes you send to friends. Kept on this device; there are no accounts.
  openName(after) {
    const R = this.state.race, clean = v => String(v || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 10); R.nameAsked = true; this.save();
    this.sheet({ title: 'Your name', body: `<p>This is the name friends see on the leaderboard and on the codes you send. It is saved on this device only.</p><label class="flab">Name<input id="nm-in" maxlength="10" value="${(R.name || '').replace(/[^A-Za-z0-9]/g, '')}" placeholder="Letters and numbers" autocomplete="off" autocapitalize="words" enterkeyhint="done"></label><p id="nm-msg" aria-live="polite"></p>`,
      onOpen: root => { const el = root.querySelector('#nm-in'); if (el) { el.addEventListener('input', () => { const v = clean(el.value); if (v !== el.value) el.value = v; }); el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } }); } },
      actions: [{ label: 'Save', primary: true, keep: true, run: () => { const el = document.getElementById('nm-in'), v = clean(el && el.value); if (!v) { const m = document.getElementById('nm-msg'); if (m) m.textContent = 'Type at least one letter or number.'; return; } R.name = v; this.save(); sfx.coin(); this.closeSheet(); if (after) after(); else this.openSettings(); } }, { label: R.name ? 'Keep ' + R.name : 'Not now', keep: true, run: () => { this.closeSheet(); if (after) after(); } }] });
  },
  // The tester's play log: what it holds, and three plain choices. Nothing leaves the device unless the player shares it.
  openPlayLog() {
    const m = logSummary(), text = () => JSON.stringify({ game: 'MKYŌ Spirit Rush', build: BUILD, exported: new Date().toISOString(), summary: logSummary(), events: playLog() });
    this.sheet({ title: 'Play log', body: `<p>This is a record of races and screens on this device, for testing. It holds no name, contact or location. Nothing is sent anywhere unless you share it.</p><div class="rows"><div class="row"><span><strong>${m.finished} races finished</strong><small>${m.started} started · ${m.quit} left early · ${m.wins} won · ${m.bests} new bests</small></span></div><div class="row"><span><strong>${m.days} day${m.days === 1 ? '' : 's'} played</strong><small>${m.sessions} visits · ${m.rematches} rematches · ${m.replays} level replays · ${m.buys} purchases</small></span></div></div><p id="pl-msg" aria-live="polite"></p>`,
      actions: [{ label: 'Copy the log', primary: true, keep: true, run: () => { const done = ok => { const el = document.getElementById('pl-msg'); if (el) el.textContent = ok ? 'Copied. Paste it into a message or email.' : 'Copying is blocked here. Use Save as a file.'; }; try { navigator.clipboard.writeText(text()).then(() => done(true), () => done(false)); } catch (e) { done(false); } } },
        { label: 'Save as a file', keep: true, run: () => { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text()], { type: 'application/json' })); a.download = 'mkyo-play-log.json'; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { const el = document.getElementById('pl-msg'); if (el) el.textContent = 'Saving is blocked here. Use Copy the log.'; } } },
        { label: 'Clear the log', keep: true, run: () => { clearLog(); this.openPlayLog(); } }, { label: 'Close' }] });
  },
  openSettings() {
    const st = this.state.settings;
    const toggle = (key, label, hint) => `<button class="row ${st[key] ? 'is-on' : ''}" data-set="${key}" role="switch" aria-checked="${!!st[key]}"><span><strong>${label}</strong><small>${hint}</small></span><em>${st[key] ? 'On' : 'Off'}</em></button>`;
    this.sheet({
      title: 'Settings',
      body: `<div class="rows">${toggle('sound', 'Sound', 'Match, harvest and race sounds')}${toggle('haptics', 'Vibration', 'Short buzz on matches, where the phone allows it')}${toggle('reduceMotion', 'Reduce motion', 'No screen shake, hops or idle sway')}${toggle('reduceFlash', 'Reduce flashes', 'Ultimates play without white flashes or shake, with fewer frames')}${toggle('untimedWords', 'Word Garden without a timer', 'Take as long as you like on every word board')}${toggle('contrast', 'High contrast', 'Brighter surfaces and heavier outlines')}${toggle('bigText', 'Larger text', 'Bigger instructions, hints and menus')}
        <button class="row" data-act="replay"><span><strong>Replay the tutorial</strong><small>The Spirit Scroll walks you through again. No rewards twice.</small></span><em>Start</em></button>
        <button class="row" data-act="wordtut"><span><strong>How to play Word Garden</strong><small>A practice board with the five steps again</small></span><em>Start</em></button>
        <button class="row" data-act="guide"><span><strong>How to play</strong><small>The six things this game has</small></span><em>Open</em></button>
        <button class="row" data-act="story"><span><strong>The story</strong><small>How the Spirit World got broken</small></span><em>Open</em></button>
        <button class="row" data-act="switch"><span><strong>Switch character</strong><small>Keeps your island and progress</small></span><em>${CHARACTERS[this.state.char].name}</em></button>
        <button class="row" data-act="name"><span><strong>Your name</strong><small>Shown on the leaderboard and on codes you send</small></span><em>${this.state.race.name || 'Set'}</em></button>
        <button class="row" data-act="playlog"><span><strong>Play log</strong><small>Kept on this device only. Share it if you are helping test.</small></span><em>Open</em></button>
        <button class="row" data-act="erase"><span><strong>Erase save</strong><small>Start over from the title screen</small></span><em>Asks first</em></button></div>
        <h3>About this build</h3><p>Build ${BUILD}. The music is an original jazz loop made in the browser, a stand-in until recorded music exists. ${(window.__artFails || []).length ? 'Art that failed to load on this device: ' + window.__artFails.join(', ') + '.' : 'All art asked for so far has loaded on this device.'} Characters, tiles, crops, scenery, effects and the Yin-Yang artwork are MKYŌ's own art. The race uses MKYŌ's Rush and Course sheets; the earlier battle paintings are kept but unused; the attack and standoff clips were animated from those paintings with Higgsfield as 480p drafts. Companions, decorations and all sounds are temporary stand-ins made in code. Music, online play and purchases are not in this build. Progress is saved in this browser only.</p>`,
      actions: [{ label: 'Close' }],
      onOpen: root => {
        root.querySelectorAll('[data-set]').forEach(b => b.addEventListener('click', () => { st[b.dataset.set] = !st[b.dataset.set]; this.applySettings(); this.save(); sfx.tap(); this.openSettings(); }));
        let taps = 0; const about = [...root.querySelectorAll('h3')].pop(); if (about) about.addEventListener('click', () => { if (++taps >= 5) this.lab.open(); }); // developer door to the Animation Lab
        root.querySelector('[data-act="replay"]').addEventListener('click', () => { sfx.tap(); this.closeSheet(); this.tut.replay(); this.show('home'); });
        root.querySelector('[data-act="wordtut"]').addEventListener('click', () => { sfx.tap(); this.startWords({ tutorial: true }); });
        root.querySelector('[data-act="guide"]').addEventListener('click', () => { sfx.tap(); this.closeSheet(); this.openGuide(); });
        root.querySelector('[data-act="story"]').addEventListener('click', () => { sfx.tap(); this.closeSheet(); this.openStory(); });
        root.querySelector('[data-act="name"]').addEventListener('click', () => { sfx.tap(); this.openName(); });
        root.querySelector('[data-act="playlog"]').addEventListener('click', () => { sfx.tap(); this.openPlayLog(); });
        root.querySelector('[data-act="switch"]').addEventListener('click', () => { sfx.tap(); this.closeSheet(); this.show('select'); });
        root.querySelector('[data-act="erase"]').addEventListener('click', () => this.sheet({
          title: 'Erase everything?', body: '<p>Your island, levels, coins and companions will be gone. This cannot be undone.</p>',
          actions: [{ label: 'Keep my save', primary: true }, { label: 'Erase and restart', run: () => { wipeSave(); this.state = freshSave(); this.applySettings(); this.save(); this.show('title'); $('tt-start').textContent = 'Start'; } }],
        }));
      },
    });
  },
};

const BUILD = '0.86';
function boot(restored) {
  app.state = loadSave(restored); logEvent('session', { build: BUILD, w: innerWidth, h: innerHeight, dpr: +(devicePixelRatio || 1).toFixed(1), level: (app.state.race || {}).level || 0, standalone: !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)) });
  for (const id in CHARACTERS) { const im = new Image(); im.src = CHARACTERS[id].img; app.img[id] = im; const at = new Image(), load = () => { if (!at.src) at.src = 'assets/' + id + '-atlas.webp'; }; app.atlas[id] = at; if (app.state.char === id) load(); else setTimeout(load, 2500); } // your own spirit's sheet first; the other one (about 1 MB) follows once the title is up
  window.addEventListener('error', e => { if (!app.toldError && app.notify && e && e.message && !/ResizeObserver/.test(e.message)) { app.toldError = true; console.warn('[game] ' + e.message); app.notify.push({ type: 'warning', title: 'Something went wrong', description: 'If the game looks stuck, reload the page. Your progress is saved.', duration: 4000 }); } });
  if (document.fonts) for (const f of ['600 16px Fredoka', '700 16px Fredoka', '700 16px Nunito', '900 16px Nunito', '400 16px Bangers']) document.fonts.load(f); // canvas text needs the faces loaded before it draws them
  app.puzzle = new Puzzle(app); app.home = new Home(app); app.duel = new Duel(app); app.run = new RivalRun(app); app.lobby = new RaceLobby(app); app.tut = new Tutorial(app); app.lab = new Lab(app); app.words = new WordGarden(app); app.notify = new Notifier($('note'));
  if (saveTrouble) app.notify.push({ type: 'warning', title: 'Not saved', description: 'This browser is not storing progress.', duration: 2000 });
  app.applySettings();
  $('hud-seed-pill').prepend(tileIcon('seed', 18)); $('hud-crystal-pill').prepend(tileIcon('crystal', 18));
  $('tt-start').textContent = app.state.char ? 'Continue' : 'Play'; $('op-ver').textContent = 'Build ' + BUILD;

  document.addEventListener('pointerdown', () => { unlockAudio(); if (app.screen === 'home' && !playing()) startMusic('garden'); }, { passive: true });
  $('tt-start').addEventListener('click', () => { sfx.tap(); if (app.state.char && app.state.race.taught) { app.show('home'); app.nextStory(); } else { app.peachReset(); app.show('select'); } });
  $('tt-how').addEventListener('click', () => { sfx.tap(); if (app.state.char && app.state.race.taught) app.openHelp(); else { app.peachReset(); app.show('select'); } });
  $('hud-help').addEventListener('click', () => { sfx.tap(); app.openHelp(); });
  $('home-board').addEventListener('click', () => { sfx.tap(); app.openBoard(); });
  $('tour-next').addEventListener('click', () => { sfx.tap(); app.tourStep(1); });
  $('tour-skip').addEventListener('click', () => { sfx.tap(); app.tourEnd(); });
  $('run-keep').addEventListener('click', () => { const r = app.run; if (r.les && r.les.hold === 'item') { sfx.tap(); r.les.done.item = 'skipped'; r.les.hold = null; r.setCue(null); r.caption('Reach the gate to restore the island.'); } }); // first time: the story, then pick a guardian
  document.querySelectorAll('#screen-home .chip[title]').forEach(c => c.addEventListener('click', () => { sfx.tap(); app.notify.push({ type: 'reward', title: c.title, description: ({ Coins: 'Buy decorations and buildings.', 'Spirit Seeds': 'Plant them on your farm.', 'Spirit Crystals': 'Restore the Spirit Tree. Earned from tasks and races.' })[c.title] || '' }); }));
  $('op-settings').addEventListener('click', () => { sfx.tap(); app.openSettings(); });
  document.querySelectorAll('[data-char]').forEach(b => b.tagName === 'BUTTON' && b.addEventListener('click', () => {
    if (app.peachPractice) { app.peachPractice = false; sfx.ready(); return app.peach(b.dataset.char, () => { app.show('run'); app.lobby.close(); app.run.start({ teach: true, practice: true, pick: b.dataset.char }); }); } // a replay from Help: same scene, nothing saved or paid
    const first = !app.state.char || !app.state.race.taught;
    app.state.char = b.dataset.char; app.applySettings(); app.save(); sfx.ready();
    app.state.rivalry.unlocked = true; app.save();
    if (first) { try { app.tut.skip(); } catch (e) { /* the old guided chapter is replaced by the Getting started card */ } }
    if (first && !app.state.race.taught) app.peach(b.dataset.char, () => { app.show('run'); app.lobby.close(); app.run.start({ teach: true }); }); // first visit: the peach, the crack, then straight into the run
    else app.show('home');
  }));
  $('nav-home').addEventListener('click', () => { sfx.tap(); app.home.walkTo(58, 392).then(() => { app.home.hop(); app.home.say('Home sweet floating home.'); }); });
  $('nav-explore').addEventListener('click', () => { sfx.tap(); app.openGames(); }); // the Games tab opens the two mini games, as the tour says
  $('nav-play').addEventListener('click', () => { sfx.tap(); app.openGames(); });
  $('home-invite').addEventListener('click', () => { sfx.tap(); app.invite(); });
  $('home-chain').addEventListener('click', () => { sfx.tap(); app.openGames(); });
  $('hud-seed-pill').addEventListener('click', () => { sfx.tap(); app.openGames(); });
  setInterval(() => { if (app.screen === 'home' && !$('guide').hidden && $('sheet').hidden) app.renderGuide(); }, 1000); // the growing countdown in the guide stays live
  // a link like …#race=MK2-… opens straight on that friend's run
  { const lm = /[#&]live=([A-Za-z0-9]{4})\b/.exec(location.hash || ''); if (lm) { app.pendingLive = lm[1].toUpperCase(); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* fine */ } if (app.state.char && app.state.race.taught) setTimeout(() => { app.closeSheet(); app.startRivalry(); setTimeout(() => app.lobby.liveJoin(app.pendingLive), 400); }, 600); } } // a live-race link joins the race by itself
  { const hm = /[#&]race=([A-Za-z0-9-]+)/.exec(location.hash || ''); if (hm) { app.pendingCode = hm[1].toUpperCase(); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* fine */ } if (app.state.char) setTimeout(() => { app.closeSheet(); app.startRivalry(); setTimeout(() => app.lobby.friend(), 400); }, 600); } }
  $('home-road').addEventListener('click', () => { sfx.tap(); app.openRoad(); });
  $('home-how').addEventListener('click', () => { sfx.tap(); app.openHow(); });
  $('hud-name').addEventListener('click', () => { sfx.tap(); app.openRoad(); });
  $('home-race').addEventListener('click', () => { sfx.tap(); app.startRivalry(); });
  $('nav-battle').addEventListener('click', () => { sfx.tap(); if (DUEL_ENABLED) app.openBattle(); else app.startWords(); });
  $('nav-collection').addEventListener('click', () => { sfx.tap(); app.openCollection(); });
  $('hud-settings').addEventListener('click', () => { sfx.tap(); app.openSettings(); });
  $('hud-today').addEventListener('click', () => { sfx.tap(); app.openToday(); });
  $('sheet').addEventListener('click', e => { if (e.target.id === 'sheet' && performance.now() - app.sheetAt > 350 && app.screen !== 'puzzle' && app.screen !== 'duel' && app.screen !== 'words') app.closeSheet(); });
  setInterval(() => { if (app.screen === 'home') app.refreshHud(); }, 2000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) app.save(); });

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => app.state);
  app.show('title');
  if (/[?#&]lab\b/.test(location.search + location.hash) && app.state.char) app.lab.open();
  window.__mkyo = app; // handle for automated tests
}

const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready(data => boot(data || {})); else boot((hot && hot.data) || {});
