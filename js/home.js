// Homestead: the player's floating island. Crops grow on real time, including while away.
// TEMPORARY ART: island, buildings, crops and companions are drawn in code.
import { COLORS, CROPS, BUILDINGS, PLOTS_BY_HOUSE, RECIPES, CHARACTERS, cropDef, CROP_CELL } from './config.js';
import { Tweens, Particles, ease, roundRect, drawActor, playClip, drawLayer, drawCell, speech, INK, art, ready } from './art.js';
import { RACERS, drawRacerCell } from './racers.js';
import { sfx, buzz } from './audio.js';

const PLOT_POS = [[125, 352], [195, 352], [265, 352], [125, 398], [195, 398], [265, 398]];
const SPOT = { house: [92, 306], kitchen: [298, 306], shrine: [195, 306] };
const HARVEST_MS = 1500;
const HOME_AT = [58, 392];
const L = { tree: 250, bld: 330, p1: 400, p2: 452, comp: 512, u: 1 }; // row heights of the garden, set by layout() to suit the shape of the screen
const FACING = { panther: 1, oni: -1 };
const LINES = {
  panther: ['All according to plan.', 'Do not touch my berries.', 'I meant to do that.', 'Hm. Acceptable.'],
  oni: ['Is it lunch yet?', 'I did not burn it. Much.', 'WATCH THIS.', 'Mine!'],
};
const HOME_LINES = { panther: ['I am supervising.', 'The fruit is mine. Technically.', 'Water them properly.'], oni: ['RACE ME!', 'Is the bun ready?', 'I am helping!'], saint: ['Nice garden.', 'I was here first.', 'The tree likes you.'], kuku: ['Zzz... oh. Hi.', 'Five more minutes.', 'The bench is warm.'] };
const CROP_ROW = { cloud: 0, thunder: 4, pepper: 8 }, SEED_ART = { cloud: 'wheatSeeds', thunder: 'berrySeeds', pepper: 'pepperSeeds' };
const fmt = ms => { const s = Math.ceil(ms / 1000); return s >= 3600 ? Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm' : s >= 60 ? Math.floor(s / 60) + 'm ' + (s % 60) + 's' : s + 's'; };

export class Home {
  constructor(app) {
    this.app = app;
    this.canvas = document.getElementById('home-canvas'); this.ctx = this.canvas.getContext('2d');
    this.tw = new Tweens(); this.fxp = new Particles();
    this.actor = { x: HOME_AT[0], y: HOME_AT[1], lift: 0, sx: 1, sy: 1, tilt: 0, flip: false, rest: 'front' };
    this.bubble = null; this.running = false; this.last = 0; this.pop = {};
    new ResizeObserver(() => this.layout()).observe(this.canvas.parentElement);
    this.canvas.addEventListener('pointerdown', e => this.tapAt(e));
  }

  start() {
    this.layout();
    this.actor.flip = false; this.actor.clip = 'front';
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(t => this.frame(t)); }
  }
  stop() { this.running = false; }

  layout() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    if (!box.width || !box.height) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = box.width; this.H = box.height;
    this.canvas.width = Math.round(this.W * this.dpr); this.canvas.height = Math.round(this.H * this.dpr);
    this.k = Math.min(this.W / 346, this.H / 300); // the island fills the width; its bushy edges run off the sides
    this.ox = (this.W - 390 * this.k) / 2; this.oy = this.H * 0.5 - 300 * this.k;
    // Rows, top to bottom: the gate, tree and bench; the three buildings; two rows of plots; then you and the other spirits.
    // A tall screen spreads the rows out so nothing sits on top of anything else; a short one draws everything a little smaller.
    const band = Math.max(300, Math.min(470, this.H / this.k)), c = 300, u = L.u = Math.max(0.7, Math.min(1.05, band / 370)), xs = L.xs = Math.max(1, Math.min(1.5, this.W / this.k / 346));
    L.tree = c - 0.175 * band; L.bld = c + 0.02 * band; L.p1 = c + 0.15 * band; L.p2 = c + 0.245 * band; L.comp = c + 0.485 * band; L.gx = 195 - 133 * xs; L.bx = 195 + 131 * xs;
    const px = [195 - 86 * u * xs, 195, 195 + 86 * u * xs]; for (let i = 0; i < 6; i++) { PLOT_POS[i][0] = px[i % 3]; PLOT_POS[i][1] = i < 3 ? L.p1 : L.p2; }
    SPOT.house[0] = 195 - 112 * u * xs; SPOT.shrine[0] = 195; SPOT.kitchen[0] = 195 + 112 * u * xs; for (const id in SPOT) SPOT[id][1] = L.bld;
    HOME_AT[0] = 195 - 131 * xs; HOME_AT[1] = L.comp; this.actor.x = HOME_AT[0]; this.actor.y = HOME_AT[1];
  }

  // ---------- rules ----------
  growMs(crop) { return CROPS[crop].seconds * 1000 * (this.app.state.companions.mochi ? 0.75 : 1); }
  plotsOpen() { return PLOTS_BY_HOUSE[this.app.state.buildings.house]; }
  ripe(p) { return p && Date.now() - p.at >= this.growMs(p.crop); }

  canPay(cost) { const s = this.app.state; return s.coins >= (cost.coins || 0) && s.inv.crystal >= (cost.crystal || 0) && s.essence >= (cost.essence || 0); }
  pay(cost) { const s = this.app.state; s.coins -= cost.coins || 0; s.inv.crystal -= cost.crystal || 0; s.essence -= cost.essence || 0; }
  costText(cost) { return [cost.coins && cost.coins + ' coins', cost.crystal && cost.crystal + ' crystals', cost.essence && cost.essence + ' essence'].filter(Boolean).join(' + '); }

  // ---------- input ----------
  tapAt(e) {
    const b = this.canvas.getBoundingClientRect();
    const x = (e.clientX - b.left - this.ox) / this.k, y = (e.clientY - b.top - this.oy) / this.k;
    for (let i = 0; i < 6; i++) { const [px, py] = PLOT_POS[i]; if (Math.abs(x - px) < 36 * L.u && Math.abs(y - py) < 24 * L.u) return this.tapPlot(i); }
    for (const sp of this.spirits || []) if (Math.abs(x - sp.x) < sp.h * 0.5 && y > sp.y - sp.h && y < sp.y + 6) { sfx.tap(); const say = HOME_LINES[sp.id]; this.pop['sp_' + sp.id] = performance.now(); this.bubble = { text: say[Math.floor(Math.random() * say.length)], until: performance.now() + 1900, x: sp.x, y: sp.y - sp.h - 8 }; return; }
    if (Math.abs(x - L.gx) < 40 * L.u && y > L.tree - 78 * L.u && y < L.tree + 8) { sfx.tap(); this.pop.gate = performance.now(); return this.app.startRivalry(); }
    for (const id in SPOT) { const [bx, by] = SPOT[id]; if (Math.abs(x - bx) < 44 * L.u && y > by - 80 * L.u && y < by + 26) { this.pop['b_' + id] = performance.now(); return this.openBuilding(id); } }
    if (Math.abs(x - this.actor.x) < 40 && y > this.actor.y - 100 && y < this.actor.y + 8) { playClip(this.actor, Math.random() < 0.5 ? 'laugh' : 'smug'); this.say(LINES[this.app.state.char][Math.floor(Math.random() * 4)]); sfx.tap(); }
  }

  async walkTo(x, y) {
    const a = this.actor, char = this.app.state.char;
    a.flip = (x < a.x) === (FACING[char] > 0);
    if (this.app.state.settings.reduceMotion) { a.x = x; a.y = y; return; }
    const dist = Math.hypot(x - a.x, y - a.y);
    if (dist > 6) playClip(a, 'run');
    await this.tw.to(a, { x, y }, Math.min(900, 180 + dist * 4), ease.inOut);
    a.clip = 'front'; a.flip = false;
  }
  hop() {
    const a = this.actor; if (this.app.state.settings.reduceMotion) return;
    playClip(a, 'jump');
    this.tw.to(a, { lift: 10 }, 130, ease.out).then(() => this.tw.to(a, { lift: 0 }, 150, ease.in));
  }
  say(text) { this.bubble = { text, until: performance.now() + 1700 }; }
  note(i, text) { const [x, y] = PLOT_POS[i]; this.fxp.text(this.ox + x * this.k, this.oy + (y - 26) * this.k, text, COLORS.ink, 16); }

  tapPlot(i) {
    const s = this.app.state, p = s.plots[i];
    if ((this.pulls || []).some(h => h.i === i)) return; // mid-harvest: a second tap does nothing
    if (i >= this.plotsOpen()) { sfx.nope(); this.note(i, 'Upgrade the Spirit House'); return; }
    if (!p) return this.openPlant(i);
    if (!this.ripe(p)) { sfx.tap(); this.note(i, fmt(this.growMs(p.crop) - (Date.now() - p.at))); return; }
    const crop = CROPS[p.crop];
    s.inv[p.crop] += crop.yield; s.plots[i] = null; (s.race.steps = s.race.steps || {}).harvest = 1; s.daily.harvests++; this.app.save(); this.app.refreshHud(); this.app.tut.emit('CROP_HARVESTED', { crop: p.crop });
    sfx.harvest(); buzz(12);
    const [x, y] = PLOT_POS[i];
    setTimeout(() => this.note(i, '+' + crop.yield + ' ' + crop.name), 720);
    (this.pulls = this.pulls || []).push({ i, crop: p.crop, t0: performance.now(), dirt: false });
    this.walkTo(x - 34, y + 22).then(() => { this.actor.flip = FACING[this.app.state.char] < 0; playClip(this.actor, 'pump'); });
  }

  // which crops this player can plant: by level on the road, or anything an older save already holds
  cropOpen(id) { const s = this.app.state; return (s.race.level || 0) >= CROPS[id].after || s.inv[id] > 0 || s.plots.some(p => p && p.crop === id) || (s.cleared || 0) > 0; }
  openPlant(i) {
    const s = this.app.state, R = s.race;
    // never a dead end: with no seed, no wheat and nothing growing, Kuku hands over one starter seed
    if (s.inv.seed < 1 && s.inv.cloud < 1 && !s.plots.some(p => p)) { s.inv.seed = 1; this.app.save(); this.app.refreshHud(); this.say('Kuku found a seed.'); }
    const open = Object.keys(CROPS).filter(id => this.cropOpen(id));
    const card = id => { const c = CROPS[id], r = RECIPES[c.makes]; return `<div class="plot-card has-pic"><img class="fi" src="assets/kf_${SEED_ART[id]}.webp" alt=""><b>${c.name} · ${fmt(this.growMs(id))}</b>Harvest ${c.yield} → ${id === 'cloud' ? 'Bake' : 'Cook'} 1 ${r.name}<br>${r.effect}</div>`; };
    const rows = open.length > 1 ? '<div class="rows">' + open.map(id => `<button class="row" data-crop="${id}" ${s.inv.seed < 1 ? 'aria-disabled="true"' : ''}><img class="fi" src="assets/kf_${SEED_ART[id]}.webp" alt=""><span><strong>${CROPS[id].name}</strong><small>${fmt(this.growMs(id))} · 2 make a ${RECIPES[CROPS[id].makes].name}: ${RECIPES[CROPS[id].makes].effect.toLowerCase()}</small></span><em>1 seed</em></button>`).join('') + '</div>' : '';
    const have = s.inv.seed >= 1, kitchenNote = s.buildings.kitchen ? '' : '<p>The kitchen opens when you finish Level 3. Wheat keeps until then.</p>';
    const cards = open.length > 1 ? '' : open.map(card).join(''); // several crops: the rows carry the picture, the time and what it becomes
    const actions = open.length > 1 ? [] : [{ label: have ? 'Plant wheat' : 'No seeds', primary: true, disabled: !have, keep: true, run: () => plant('cloud') }];
    if (!have) actions.push({ label: 'Race for a seed', primary: true, run: () => this.app.startRivalry() });
    actions.push({ label: 'Close' });
    const plant = id => {
      if (s.inv.seed < 1) { sfx.nope(); return; }
      s.inv.seed -= 1; s.plots[i] = { crop: id, at: Date.now() }; (R.steps = R.steps || {}).plant = 1; this.app.save(); this.app.refreshHud(); this.app.closeSheet();
      if (this.app.tut.quickCrop()) s.plots[i].at = Date.now() - this.growMs(id) + 3500; // the first crop is ready in seconds
      this.app.tut.emit('SEED_PLANTED');
      sfx.plant(); const [x, y] = PLOT_POS[i]; this.pop[i] = performance.now();
      this.walkTo(x - 34, y + 22).then(() => this.hop());
    };
    this.app.sheet({
      title: open.length > 1 ? 'Plant something' : 'Plant Cloud Wheat', body: cards + `<p>Seeds: ${s.inv.seed}. Every race pays one.</p>` + kitchenNote + rows, actions,
      onOpen: root => root.querySelectorAll('[data-crop]').forEach(btn => btn.addEventListener('click', () => plant(btn.dataset.crop))),
    });
  }

  // The kitchen opens with Level 3, never with coins. One recipe at a time; a baked bun is equipped for the next race.
  openKitchen() {
    const s = this.app.state, R = s.race, lv = s.buildings.kitchen; sfx.tap();
    if (!lv) return this.app.sheet({ title: 'Kitchen', body: `<div class="plot-card"><b>Finish Level 3</b>Then bake Cloud Buns here. A bun blocks one hit in your next race.</div><p>You are on Level ${Math.min(3, (R.level || 0) + 1)}.</p>`, actions: [{ label: 'Race', primary: true, run: () => this.app.startRivalry() }, { label: 'Close' }] });
    const lvl = R.level || 0, canMake = k => Object.keys(RECIPES[k].needs).every(n => s.inv[n] >= RECIPES[k].needs[n]);
    const rows = Object.keys(RECIPES).map(k => { const q = RECIPES[k], crop = Object.keys(q.needs)[0], open = lvl >= q.after || s.meals[k] > 0 || canMake(k), on = R.snack === k && s.meals[k] > 0;
      const state = !open ? 'Finish Level ' + q.after : on ? 'Equipped ✓' : s.meals[k] ? 'Equip' : canMake(k) ? 'Make' : `Need 2 ${CROPS[crop].name}`;
      return `<button class="row" data-snack="${k}" ${open ? '' : 'aria-disabled="true"'}><img class="fi" src="assets/kf_${k}.webp" alt=""><span><strong>${q.name}${s.meals[k] ? ' ×' + s.meals[k] : ''}</strong><small>${q.effect} · 2 ${CROPS[crop].name} (have ${s.inv[crop]})</small></span><em>${state}</em></button>`; }).join('');
    const eq = R.snack && s.meals[R.snack] > 0 ? RECIPES[R.snack] : null;
    const body = `<div class="plot-card"><b>${eq ? eq.name + ' is equipped' : 'No snack equipped'}</b>One snack rides with you each race. It is used up when you finish, and kept if you quit.${eq ? '<br>' + eq.effect + '.' : ''}</div><div class="rows">${rows}</div>`;
    const actions = []; if (eq) actions.push({ label: 'Race with it', primary: true, run: () => this.app.startRivalry() }); else if (!Object.keys(RECIPES).some(k => s.meals[k] > 0 || canMake(k))) actions.push({ label: 'Plant a seed', primary: true, keep: true, run: () => { const i = s.plots.findIndex((p, n) => !p && n < this.plotsOpen()); if (i >= 0) this.openPlant(i); else this.app.closeSheet(); } });
    actions.push({ label: 'Close' });
    this.app.sheet({ title: 'Kitchen', body, actions, onOpen: root => root.querySelectorAll('[data-snack]').forEach(btn => btn.addEventListener('click', () => {
      const k = btn.dataset.snack, q = RECIPES[k]; if (btn.getAttribute('aria-disabled')) { sfx.nope(); return; }
      if (R.snack === k && s.meals[k] > 0) R.snack = null; // tap the equipped one to take it off
      else if (s.meals[k] > 0) R.snack = k;
      else if (canMake(k)) { for (const n in q.needs) s.inv[n] -= q.needs[n]; s.meals[k]++; R.snack = k; (R.steps = R.steps || {}).bake = 1; sfx.harvest(); this.say(q.name + ' equipped.'); }
      else { sfx.nope(); return; }
      this.app.save(); this.app.refreshHud(); this.openKitchen();
    })) });
  }
  openBuilding(id) {
    const s = this.app.state, def = BUILDINGS[id], lv = s.buildings[id];
    sfx.tap();
    if (id === 'kitchen') return this.openKitchen();
    const next = lv < def.max ? def.cost[lv + 1] : null;
    let body = `<p><strong>${lv ? 'Level ' + lv : 'Not built'}</strong> · ${def.what[lv]}</p>`;
    if (next) body += `<p>${lv ? 'Next level' : 'When built'}: ${def.what[lv + 1]}.<br>Costs ${this.costText(next)}.</p>`;
    else body += '<p>Fully upgraded.</p>';
    if (id === 'kitchen' && lv) {
      body += '<div class="rows">' + Object.keys(RECIPES).map(rid => {
        const r = RECIPES[rid]; const need = Object.keys(r.needs).map(k => r.needs[k] + ' ' + CROPS[k].name).join(', ');
        const ok = Object.keys(r.needs).every(k => s.inv[k] >= r.needs[k]);
        return `<button class="row" data-cook="${rid}" ${ok ? '' : 'aria-disabled="true"'}><span><strong>${r.name}</strong><small>${r.effect}</small></span><em>${need}${s.meals[rid] ? ' · have ' + s.meals[rid] : ''}</em></button>`;
      }).join('') + '</div>';
    }
    const actions = [];
    if (next) actions.push({
      label: (lv ? 'Upgrade' : 'Build') + ' for ' + this.costText(next), primary: true, disabled: !this.canPay(next), keep: true,
      run: () => {
        if (!this.canPay(next)) { sfx.nope(); return; }
        this.pay(next); s.buildings[id]++; this.app.save(); this.app.refreshHud(); this.app.closeSheet();
        sfx.build(); buzz(20); this.pop[id] = performance.now();
        const [x, y] = SPOT[id]; this.fxp.burst(this.ox + x * this.k, this.oy + (y - 30) * this.k, COLORS.ochre, 18, 1.3);
        this.walkTo(x, y + 40).then(() => { this.hop(); this.say(lv ? 'Bigger. Better.' : 'Built it myself.'); });
      },
    });
    actions.push({ label: 'Close' });
    this.app.sheet({
      title: def.name, body, actions,
      onOpen: root => root.querySelectorAll('[data-cook]').forEach(btn => btn.addEventListener('click', () => {
        const r = RECIPES[btn.dataset.cook];
        if (!Object.keys(r.needs).every(k => s.inv[k] >= r.needs[k])) { sfx.nope(); return; }
        for (const k in r.needs) s.inv[k] -= r.needs[k];
        s.meals[btn.dataset.cook]++; this.app.save(); sfx.harvest(); this.app.closeSheet(); this.say(r.name + '. Smells good.');
      })),
    });
  }

  // ---------- drawing ----------
  frame(now) {
    if (!this.running) return;
    const dt = Math.min(50, now - this.last); this.last = now;
    this.tw.update(dt); this.fxp.update(dt);
    this.draw(now);
    requestAnimationFrame(t => this.frame(t));
  }

  draw(now) {
    const ctx = this.ctx; if (!this.W) return;
    const s = this.app.state, calm = s.settings.reduceMotion ? 0 : 1;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    ctx.save(); ctx.translate(this.ox, this.oy); ctx.scale(this.k, this.k);
    this.drawFarm(ctx, now, calm);
    const pop = id => { const t = this.pop[id]; if (!t) return 1; const p = (now - t) / 500; if (p >= 1) { delete this.pop[id]; return 1; } return 0.6 + ease.spring(p) * 0.4; };
    for (const d of ['banner', 'arch', 'lantern', 'guardian', 'pond']) if (s.decor[d]) this.drawDecor(ctx, d, now);
    this.drawBuilding(ctx, 'shrine', pop('shrine'), now);
    this.drawBuilding(ctx, 'house', pop('house'), now);
    this.drawBuilding(ctx, 'kitchen', pop('kitchen'), now);
    for (let i = 0; i < 6; i++) this.drawPlot(ctx, i, now, pop(i));
    if (s.companions.pip) this.drawPip(ctx, now, calm);
    const a = this.actor, t = now * 0.0025;
    ctx.fillStyle = 'rgba(22,22,26,.14)'; ctx.beginPath(); ctx.ellipse(a.x, a.y, 28 - a.lift * 0.5, 5, 0, 0, Math.PI * 2); ctx.fill();
    a.h = 62 * L.u; a.sy = 1 + Math.sin(t * 0.8) * 0.012 * calm; drawActor(ctx, this.app.atlas[s.char], s.char, a, now);
    if (s.companions.mochi) this.drawMochi(ctx, now, calm);
    this.drawFront(ctx);
    const f = this.app.tut.focus();
    if (f) { // dim everything but the plot the scroll is talking about, and point at it
      const [x, y] = PLOT_POS[f.plot], bob = calm ? Math.sin(now * 0.006) * 4 : 0;
      ctx.fillStyle = 'rgba(40,28,20,.4)'; ctx.beginPath(); ctx.rect(-600, -600, 1600, 1800); ctx.arc(x, y - 6, 36, 0, Math.PI * 2); ctx.fill('evenodd');
      ctx.strokeStyle = '#F2C14E'; ctx.lineWidth = 3; ctx.setLineDash([7, 6]); ctx.lineDashOffset = -now * 0.02 * calm; ctx.beginPath(); ctx.arc(x, y - 6, 36, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      if (!f.wait) { ctx.save(); ctx.translate(x, y - 58 + bob); ctx.fillStyle = '#FBF6EA'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(-7, -30); ctx.lineTo(7, -30); ctx.lineTo(6, -12); ctx.lineTo(15, -13); ctx.lineTo(0, 6); ctx.lineTo(-15, -13); ctx.lineTo(-6, -12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
    }
    if (this.bubble && now < this.bubble.until) { if (this.bubble.x != null) speech(ctx, Math.max(90, Math.min(300, this.bubble.x)), this.bubble.y, this.bubble.text, 170); else speech(ctx, Math.max(80, Math.min(310, a.x)), a.y - 122 - a.lift, this.bubble.text, 200); }
    ctx.restore();
    this.fxp.draw(ctx);
  }

  // The garden: one painted meadow, the kit's buildings standing on it, the Spirit Tree growing with the road, and the other spirits at home.
  kit(ctx, cell, x, y, size, alpha = 1) { const im = art('k_kit'); if (!ready(im)) return; const cs = im.naturalWidth / 4; ctx.globalAlpha = alpha; ctx.drawImage(im, (cell % 4) * cs, Math.floor(cell / 4) * cs, cs, cs, x - size / 2, y - size * 0.94, size, size); ctx.globalAlpha = 1; }
  drawFarm(ctx, now, calm) {
    const s = this.app.state, lv = s.race.level || 0;
    drawLayer(ctx, 'k_garden', 195, 800, Math.max(410, this.W / this.k + 6)); // the meadow always reaches both edges
    const u = L.u, hop = id => { const t = this.pop[id]; if (!t) return 0; const p = (now - t) / 420; if (p >= 1) return 0; return Math.sin(p * Math.PI) * 9; };
    this.kit(ctx, lv >= 10 ? 15 : lv >= 6 ? 14 : lv >= 3 ? 13 : 12, 195, L.tree + 4, 110 * u); // stump, sapling, tree, bloom: Levels 3, 6 and 10
    this.kit(ctx, 4, L.gx, L.tree + 6 - hop('gate'), 86 * u); this.kit(ctx, 5, L.bx, L.tree + 2, 64 * u);
    this.kit(ctx, 1, SPOT.house[0], L.bld - hop('b_house'), 80 * u); this.kit(ctx, 2, SPOT.shrine[0], L.bld - hop('b_shrine'), 80 * u, s.buildings.shrine ? 1 : 0.55); this.kit(ctx, 0, SPOT.kitchen[0], L.bld - hop('b_kitchen'), 80 * u, s.buildings.kitchen ? 1 : 0.55);
    const me = s.race.racer || s.char, others = Object.keys(RACERS).filter(id => id !== me), slots = [[195 + 127 * L.xs, L.comp, 50 * u], [195 + 62 * L.xs, L.comp, 50 * u], [195 - 40 * L.xs, L.comp, 50 * u]]; this.spirits = [];
    for (const id of others) { const at = id === 'kuku' ? [L.bx, L.tree - 14 * u, 44 * u] : slots.shift(), up = hop('sp_' + id); this.spirits.push({ id, x: at[0], y: at[1], h: at[2] }); ctx.fillStyle = 'rgba(22,22,26,.12)'; ctx.beginPath(); ctx.ellipse(at[0], at[1], at[2] * 0.3, 4, 0, 0, Math.PI * 2); ctx.fill(); drawRacerCell(ctx, art, ready, id, id === 'kuku' ? 'extra' : RACERS[id].anim.idle ? 'idle' : 'face', calm ? Math.floor(now / 166) % 8 : 0, at[0], at[1] - up, at[2]); }
  }
  drawFront(ctx) {}

  drawBuilding(ctx, id, k, now) {
    const s = this.app.state, lv = s.buildings[id], [x, y] = SPOT[id], name = BUILDINGS[id].name.replace('Spirit ', '').replace('Elemental ', ''), u = L.u;
    ctx.save(); ctx.translate(x, y + 13 * u); ctx.scale(k, k);
    ctx.font = `600 ${Math.round(10.5 * u)}px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = lv ? name : id === 'kitchen' ? 'Kitchen · Level 3' : 'Build ' + name, w = ctx.measureText(label).width + 16 + (lv ? lv * 6 : 0), h = 19 * u;
    roundRect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = lv ? 'rgba(251,246,234,.92)' : 'rgba(251,246,234,.8)'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5; if (!lv) ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = INK; ctx.fillText(label, -(lv ? lv * 3 : 0), 0.5);
    ctx.fillStyle = this.app.accent; for (let i = 0; i < lv; i++) { ctx.beginPath(); ctx.arc(w / 2 - 8 - i * 6, 0, 2.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore(); ctx.textBaseline = 'alphabetic';
  }

  drawPlot(ctx, i, now, k) {
    const s = this.app.state, [x, y] = PLOT_POS[i], open = i < this.plotsOpen(), p = s.plots[i], calm = s.settings.reduceMotion;
    const pull = (this.pulls || []).find(h => h.i === i);
    const cell = (def, col, size, sx = 1, sy = 1, rot = 0, dx = 0, dy = 0) => { ctx.save(); ctx.translate(dx, 14 + dy); ctx.rotate(rot); ctx.scale(sx, sy); drawCell(ctx, 'crops', CROP_CELL, col, def.row, 0, 0, size, true); ctx.restore(); };
    const SIZE = 66;
    const kc = (cellN, size, dy = 0, alpha = 1, rot = 0) => { const im = art('k_crops'); if (!ready(im)) return; const cs = im.naturalWidth / 4; ctx.save(); ctx.translate(0, 17 + dy); ctx.rotate(rot); ctx.globalAlpha = alpha; ctx.drawImage(im, (cellN % 4) * cs, Math.floor(cellN / 4) * cs, cs, cs, -size / 2, -size * 0.94, size, size); ctx.restore(); ctx.globalAlpha = 1; };
    ctx.save(); ctx.translate(x, y); ctx.scale(1.12 * L.u, 1.12 * L.u);
    if (pull) { // the harvest: the soil stays, the picked crop lifts out and fades toward the pantry
      const t = now - pull.t0, row = CROP_ROW[pull.crop] || 0;
      if (t >= HARVEST_MS) this.pulls.splice(this.pulls.indexOf(pull), 1);
      kc(12, 58);
      if (t > 150 && !pull.dirt) { pull.dirt = true; this.fxp.burst(this.ox + x * this.k, this.oy + (y + 6) * this.k, '#8A6A4C', 9, 0.7); }
      const q = ease.out(Math.min(1, t / 600)); kc(row + 3, 56 + 8 * q, -6 - 30 * q, t > 950 ? Math.max(0, 1 - (t - 950) / 450) : 1);
    } else if (!p || !open) {
      ctx.globalAlpha = open ? 0.9 : 0.35; kc(12, 58); ctx.globalAlpha = 1;
      if (open) { ctx.fillStyle = COLORS.paper; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -12, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.strokeStyle = this.app.accent; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-3.5, -12); ctx.lineTo(3.5, -12); ctx.moveTo(0, -15.5); ctx.lineTo(0, -8.5); ctx.stroke(); }
    } else {
      const def = cropDef(p.crop);
      if (def) {
        const total = this.growMs(p.crop), g = Math.min(1, (Date.now() - p.at) / total), ripe = g >= 1;
        const stage = ripe ? 4 : g < 0.12 ? 0 : g < 0.4 ? 1 : g < 0.72 ? 2 : 3; // planted, sprouting, growing, mature, harvestable
        const sway = ripe && !calm ? Math.sin(now * 0.0026 + i * 1.7) * 0.045 : 0; // ready crops sway, nothing more
        ctx.save(); ctx.scale(k, k); const row = CROP_ROW[p.crop] || 0; if (g < 0.12) kc(13, 58); else kc(row + (ripe ? 2 : g < 0.5 ? 0 : 1), 64, 0, 1, sway); ctx.restore();
        if (!ripe) { ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(59,42,32,.28)'; ctx.beginPath(); ctx.moveTo(-13, 19); ctx.lineTo(13, 19); ctx.stroke(); ctx.strokeStyle = this.app.accent; ctx.beginPath(); ctx.moveTo(-13, 19); ctx.lineTo(-13 + 26 * g, 19); ctx.stroke(); } // the timer sits under the soil, clear of the leaves
      }
    }
    ctx.restore();
  }

  drawDecor(ctx, id, now) {
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    if (id === 'lantern') { ctx.translate(195 - 165 * L.xs, L.p1 + 8); ctx.fillStyle = '#5b4a5e'; ctx.fillRect(-2, -34, 4, 34); ctx.strokeRect(-2, -34, 4, 34); ctx.fillStyle = COLORS.ochre; ctx.globalAlpha = 0.3 + 0.15 * Math.sin(now * 0.005); ctx.beginPath(); ctx.arc(0, -42, 15, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; roundRect(ctx, -7, -50, 14, 17, 4); ctx.fill(); ctx.stroke(); }
    else if (id === 'arch') { ctx.translate(195 + 151 * L.xs, L.p1 + 6); ctx.fillStyle = this.app.accent; ctx.fillRect(-16, -40, 5, 40); ctx.strokeRect(-16, -40, 5, 40); ctx.fillRect(11, -40, 5, 40); ctx.strokeRect(11, -40, 5, 40); roundRect(ctx, -23, -47, 46, 8, 3); ctx.fill(); ctx.stroke(); }
    else if (id === 'pond') { ctx.translate(195 + 147 * L.xs, L.p2 + 8); ctx.fillStyle = COLORS.cyan; ctx.beginPath(); ctx.ellipse(0, 0, 24, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = COLORS.ember; const a = now * 0.0012; ctx.beginPath(); ctx.ellipse(Math.cos(a) * 12, Math.sin(a) * 4, 4, 2, a + 1.57, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = COLORS.paper; ctx.beginPath(); ctx.ellipse(Math.cos(a + 3) * 12, Math.sin(a + 3) * 4, 4, 2, a + 4.7, 0, Math.PI * 2); ctx.fill(); }
    else if (id === 'guardian') { ctx.translate(195 + 70 * L.xs, L.tree + 2); ctx.fillStyle = '#9a96a8'; roundRect(ctx, -11, -20, 22, 20, 5); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -28, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.fillRect(-5, -30, 3, 3); ctx.fillRect(2, -30, 3, 3); }
    else if (id === 'banner') { ctx.translate(195 - 74 * L.xs, L.tree + 2); ctx.fillStyle = '#5b4a5e'; ctx.fillRect(-2, -56, 4, 56); ctx.strokeRect(-2, -56, 4, 56); const w = Math.sin(now * 0.003) * 3; ctx.fillStyle = this.app.accent; ctx.beginPath(); ctx.moveTo(2, -54); ctx.quadraticCurveTo(14, -52 + w, 26, -54); ctx.lineTo(26, -26); ctx.quadraticCurveTo(14, -24 + w, 2, -26); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = COLORS.paper; ctx.font = '700 15px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ō', 14, -35); }
    ctx.restore();
  }

  drawMochi(ctx, now, calm) {
    const x = 195 + Math.sin(now * 0.0005) * 70 * calm, y = L.tree - 118 * L.u + Math.sin(now * 0.0018) * 5 * calm;
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = COLORS.paper; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(-13, 2, 10, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(-3, -7, 11, Math.PI, Math.PI * 1.9); ctx.arc(11, -2, 10, Math.PI * 1.3, Math.PI * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-6, 0, 3, 0.1, Math.PI - 0.1); ctx.stroke(); ctx.beginPath(); ctx.arc(6, 0, 3, 0.1, Math.PI - 0.1); ctx.stroke();
    ctx.fillStyle = COLORS.cyan; for (let i = 0; i < 3; i++) { const p = (now * 0.001 + i / 3) % 1; ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.arc(-8 + i * 8, 14 + p * 22, 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  drawPip(ctx, now, calm) {
    const phase = (now * 0.0007) % 2, dir = phase < 1 ? 1 : -1, p = phase < 1 ? phase : 2 - phase;
    const x = 150 + p * 110, hopY = Math.abs(Math.sin(now * 0.008)) * 7 * calm;
    ctx.save(); ctx.translate(x, (L.p2 + L.comp) / 2 + 6 - hopY); ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.fillStyle = COLORS.paper; ctx.beginPath(); ctx.ellipse(-5 * dir, 2 + hopY * 0.3, 6, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(6 * dir, 2 + hopY * 0.3, 6, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    roundRect(ctx, -4, -8, 8, 9, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = this.app.accent; ctx.beginPath(); ctx.ellipse(0, -10, 10, 7, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = COLORS.paper; ctx.beginPath(); ctx.arc(-4, -13, 1.6, 0, Math.PI * 2); ctx.arc(3, -14, 1.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
