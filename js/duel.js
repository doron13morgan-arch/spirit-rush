// MKYŌ: Rival Grounds — The Rivalry Duel: rules, turns, the rival's decisions, statuses and the HUD.
// Drawing and animation live in js/stage.js; choreography in js/attacks.js; cinematics in js/cine.js; numbers in js/config.js.
import { CHARACTERS, KITS, RIVALRY, COLORS } from './config.js';
import { ATTACKS } from './attacks.js';
import { Stage, warmClips } from './stage.js';
import { sfx, buzz } from './audio.js';
import { Cine } from './cine.js';

const $ = id => document.getElementById(id);
const SIDE = { panther: 'l', oni: 'r' };
const wait = ms => new Promise(r => setTimeout(r, ms));

export class Duel {
  constructor(app) {
    this.app = app; this.stage = new Stage(app, $('du-canvas')); this.cine = new Cine(app);
    this.busy = true; this.f = null; this.lab = false; this.cheat = { hp: false, en: false };
    [0, 1, 2].forEach(i => $('du-m' + i).addEventListener('click', () => this.choose({ type: 'move', i })));
    $('du-ult').addEventListener('click', () => this.choose({ type: 'ult' }));
    $('du-guard').addEventListener('click', () => this.choose({ type: 'guard' }));
    // keys: 1 2 3 attack, 4 ultimate, D or space defend
    document.addEventListener('keydown', e => { if (this.app.screen !== 'duel' || this.lab || !$('sheet').hidden || e.repeat) return; const k = e.key.toLowerCase(); if (k >= '1' && k <= '3') this.choose({ type: 'move', i: +k - 1 }); else if (k === '4') this.choose({ type: 'ult' }); else if (k === 'd' || k === ' ') { e.preventDefault(); this.choose({ type: 'guard' }); } });
    $('du-leave').addEventListener('click', () => { sfx.tap(); if (this.lab) return this.app.goHome(); this.app.sheet({ title: 'Leave the duel?', body: '<p>Walking away counts as nothing. No loss, no reward.</p>', actions: [{ label: 'Keep fighting', primary: true }, { label: 'Leave', run: () => this.app.goHome() }] }); });
  }

  fighter(id, hp, mult) { return { id, kit: KITS[id], name: CHARACTERS[id].name, hp, max: hp, en: 0, mult, ultUsed: false, guardCd: 0, guard: false, guardHit: false, streak: 0, static: false, burn: 0, history: [] }; }

  setup(practice) { this.stage.warm(); this.cine.warm();
    const s = this.app.state, meId = s.char, foeId = CHARACTERS[meId].rival, tier = Math.min(RIVALRY.maxTier, s.rivalry.wins);
    this.practice = practice; this.tier = tier;
    this.f = { [meId]: this.fighter(meId, RIVALRY.hp, 1), [foeId]: practice ? this.fighter(foeId, 240, 0.5) : this.fighter(foeId, RIVALRY.hp + tier * RIVALRY.hpPerWin, 1 + tier * RIVALRY.dmgPerWin) };
    this.me = this.f[meId]; this.foe = this.f[foeId];
    this.round = 1; this.ended = false; this.busy = true; this.acting = null;
    $('screen-duel').classList.toggle('is-painted', this.stage.painted); this.stage.reset(); this.stage.layout(); this.stage.onTapSkip = false;
    this.me.kit.moves.forEach((m, i) => { $('du-m' + i).innerHTML = `<strong>${m.name}</strong><small>${m.dmg} damage</small>`; $('du-m' + i).title = m.line; });
    $('du-guard').innerHTML = `<strong>${this.me.kit.guard.name}</strong><small>${this.me.kit.guard.line}</small>`;
    for (const id in this.f) { const d = SIDE[id]; $('du-name-' + d).textContent = this.f[id].name + (id === foeId && tier && !practice ? ' · rank ' + (tier + 1) : ''); $('du-card-' + d).classList.toggle('is-me', id === meId); $('du-face-' + d).src = `assets/${id}.webp`; }
    this.log(`${this.me.kit.passive.name}: ${this.me.kit.passive.line}`);
    this.refresh(); this.stage.start();
  }
  async start() {
    const s = this.app.state; this.lab = false; warmClips(); // the clips load while the entrance plays
    this.setup(!this.app.tut.t.combatDone); // the first duel is a guided, forgiving practice bout
    const first = !s.rivalry.seenIntro; s.rivalry.seenIntro = true; s.rivalry.unlocked = true; this.app.save();
    for (const d of ['l', 'r']) { $('du-hp-' + d).style.setProperty('--v', 0); }
    await this.cine.intro(`${this.foe.name.toUpperCase()} HAS ACCEPTED|YOUR CHALLENGE.`, !first);
    this.busy = false; this.refresh(); // the bars fill as the arena appears
  }
  stop() { this.stage.stop(); this.cine.stop(); }

  // ---------- hud ----------
  log(text) { $('du-log').textContent = text; }
  refresh() {
    if (!this.f) return;
    for (const id in this.f) {
      const f = this.f[id], d = SIDE[id], tags = [];
      $('du-hp-' + d).style.setProperty('--v', Math.max(0, f.hp / f.max)); $('du-hpn-' + d).textContent = Math.max(0, Math.ceil(f.hp)) + ' / ' + f.max;
      $('du-en-' + d).style.setProperty('--v', f.en / 100); const full = f.en >= 100 && !f.ultUsed; $('du-en-' + d).classList.toggle('is-full', full); $('du-card-' + d).classList.toggle('is-charged', full);
      if (f.ultUsed) tags.push('Ultimate spent'); else if (full) tags.push('Ultimate ready');
      if (f.static) tags.push('Static'); if (f.burn) tags.push(`Burn ×${f.burn}`);
      if (f.guardCd && !tags.length) tags.push(f.kit.guard.name + ' resting');
      $('du-st-' + d).textContent = tags.join(' · ');
    }
    const me = this.me, lock = this.busy || this.ended;
    [0, 1, 2].forEach(i => $('du-m' + i).setAttribute('aria-disabled', lock));
    const ultOk = me.en >= 100 && !me.ultUsed;
    $('du-ult').innerHTML = `<strong>${me.kit.ult.name}</strong><small>${me.ultUsed ? 'Used this duel' : ultOk ? RIVALRY.ultDamage + ' damage · ready' : Math.floor(me.en) + '% charged'}</small>`;
    $('du-ult').setAttribute('aria-disabled', lock || !ultOk); $('du-ult').classList.toggle('is-ready', ultOk && !lock);
    $('du-guard').setAttribute('aria-disabled', lock || me.guardCd > 0);
    this.app.tut.render();
    $('du-turn').textContent = this.lab ? 'Animation Lab' : this.ended ? 'Duel over' : this.busy ? (this.acting ? this.acting + "'s move" : '…') : 'Round ' + this.round + ' · your move';
  }

  // ---------- the rival's head ----------
  // Uses only what is on the table: health, meters, cooldowns and what the player did in earlier rounds.
  aiPick() {
    const f = this.foe, me = this.me, r = Math.random(), past = me.history.slice(-3);
    if (f.en >= 100 && !f.ultUsed && Math.random() < 0.85) return { type: 'ult' };
    const attacks = past.filter(a => a === 'move').length, guards = past.filter(a => a === 'guard').length, hp = f.hp / f.max;
    let wall = 0.08 + (attacks >= 3 ? 0.22 : 0) + (me.en >= 100 && !me.ultUsed ? 0.3 : 0); if (hp < 0.25) wall = 0.04;
    if (f.guardCd === 0 && Math.random() < wall) return { type: 'guard' };
    let heavy = 0.25 + this.tier * 0.04 + (guards >= 2 ? 0.25 : 0) + (hp < 0.5 ? 0.15 : 0) + (hp < 0.25 ? 0.25 : 0), light = hp > 0.85 ? 0.45 : 0.25;
    heavy = Math.min(0.8, heavy);
    return { type: 'move', i: r < heavy ? 2 : r < heavy + light ? 0 : 1 };
  }

  // ---------- a round ----------
  async choose(action) {
    if (this.busy || this.ended || this.lab) return;
    const me = this.me, foe = this.foe;
    if (action.type === 'ult' && (me.en < 100 || me.ultUsed)) { sfx.nope(); this.log(me.ultUsed ? 'One ultimate per duel.' : `${me.kit.ult.name} needs a full meter. Land hits to charge it.`); return; }
    if (action.type === 'guard' && me.guardCd > 0) { sfx.nope(); this.log(`${me.kit.guard.name} needs a round to recover.`); return; }
    sfx.tap(); this.busy = true; this.refresh();
    const reply = this.practice ? { type: 'move', i: [0, 1, 0, 1][(this.round - 1) % 4] } : this.aiPick();
    me.history.push(action.type); foe.history.push(reply.type);
    this.app.tut.emit(action.type === 'move' ? 'ATTACK_USED' : action.type === 'guard' ? 'DEFENSE_USED' : 'ULTIMATE_ACTIVATED', { i: action.i });
    // defences go up first, then attacks; a fighter who is already down does not swing
    for (const [f, a] of [[me, action], [foe, reply]]) if (a.type === 'guard') await this.raiseGuard(f);
    if (action.type === 'ult' && reply.type === 'ult') await this.clash();
    else {
      await this.act(me, foe, action);
      if (foe.hp > 0 && me.hp > 0) await this.act(foe, me, reply);
    }
    await this.endRound();
  }
  async endRound() {
    const me = this.me, foe = this.foe;
    for (const f of [me, foe]) if (f.burn > 0 && f.hp > 0) { f.burn--; f.hp = Math.max(0, f.hp - RIVALRY.status.burn.dmg); this.stage.text(f.id, '-' + RIVALRY.status.burn.dmg + ' burn', '#D9553A', 18); this.stage.addFx([0, 2], this.stage.actors[f.id], { dy: -0.5, size: 0.8, ms: 400 }); sfx.fire(); this.refresh(); await wait(450); }
    this.stage.clearGuards();
    for (const f of [me, foe]) { if (f.guard && f.kit.guard.kind === 'dodge' && !f.guardHit) this.log(`${f.name}'s decoy fades. Nothing came.`); f.guardCd = f.guard ? RIVALRY.guardCooldown : Math.max(0, f.guardCd - 1); f.guard = false; f.guardHit = false; }
    this.acting = null;
    if (me.hp <= 0 || foe.hp <= 0) return this.finish(foe.hp <= 0 && me.hp > 0);
    this.round++; this.busy = false; this.refresh();
    if (me.en >= 100 && !me.ultUsed) this.log(`${me.kit.ult.name} is ready.`);
  }

  async raiseGuard(f) {
    this.acting = f.name; f.guard = true; this.refresh(); this.log(`${f.name} readies ${f.kit.guard.name}.`);
    const other = f === this.me ? this.foe : this.me;
    await this.stage.run(ATTACKS[f.kit.guard.id], { a: f.id, d: other.id });
  }
  gain(f, n) { const was = f.en; if (this.practice && f === this.me) n *= 2; f.en = Math.min(100, f.en + n); if (was < 100 && f.en >= 100 && !f.ultUsed) { sfx.ready(); if (f === this.me) { buzz(20); this.app.tut.emit('ULTIMATE_READY'); } } }

  // One contact. Returns what the stage should show.
  resolveHit(att, def, move, amount) {
    let dmg = Math.round(amount * att.mult * (att.static ? 1 - RIVALRY.status.static.cut : 1)), mode = 'hit', reflect = 0;
    if (def.guard) {
      const g = def.kit.guard; dmg = Math.max(1, Math.round(dmg * (1 - g.cut))); mode = g.kind;
      if (!def.guardHit) { def.guardHit = true; if (g.gain) this.gain(def, g.gain); }
      if (g.reflect && move.physical) { reflect = g.reflect; att.hp = Math.max(0, att.hp - reflect); }
    }
    def.hp = Math.max(0, def.hp - dmg); this.landed = true;
    if (def.id === 'oni') this.gain(def, Math.round(dmg * RIVALRY.temper)); // Short Temper
    this.refresh();
    return { dealt: dmg, mode, reflect };
  }
  rollStatus(att, def, move) {
    if (!move.status || def.hp <= 0 || def.guard) return;
    const st = RIVALRY.status[move.status]; if (Math.random() > st.chance) return;
    if (move.status === 'static') { def.static = true; this.stage.text(def.id, 'Static', '#5B57C9', 18); } else { def.burn = st.turns; this.stage.text(def.id, 'Burn', '#D9553A', 18); }
    this.refresh();
  }

  async act(att, def, action) {
    if (action.type === 'guard') return;
    this.acting = att.name; this.refresh();
    if (action.type === 'ult') return this.ultimate(att, def);
    const m = att.kit.moves[action.i]; this.landed = false;
    this.log(`${att.name} uses ${m.name}. ${m.line}`);
    await this.stage.run(ATTACKS[m.id], { a: att.id, d: def.id }, { onHit: amt => this.resolveHit(att, def, m, amt), onStatus: () => this.rollStatus(att, def, m) });
    att.static = false;
    if (this.landed) { att.streak++; this.gain(att, m.gain + (att.id === 'panther' ? RIVALRY.streakBonus * Math.min(RIVALRY.streakCap, att.streak - 1) : 0)); } // Static Build-Up
    this.cheats(); this.refresh();
  }

  async ultimate(att, def, from = 0, amount = RIVALRY.ultDamage) {
    att.ultUsed = true; att.en = 0; this.refresh(); this.log(`${att.name}: ${att.kit.ult.name}.`);
    const S = this.stage;
    this.cine.onImpact = () => { // back in the small world, the loser of the exchange looks ridiculous
      const res = this.resolveHit(att, def, { physical: false }, amount);
      S.actors[def.id].rest = def.id === 'oni' ? ['emote', 3] : ['ult', 3]; S.actors[att.id].rest = att.id === 'oni' ? ['react', 1] : ['react', 0];
      S.text(def.id, '-' + res.dealt, '#C8322B', 34); if (res.mode !== 'hit') S.text(att.id, def.kit.guard.name + ' held', COLORS.ink, 16);
      sfx.hit(); buzz(60);
    };
    await this.cine.ultimate(att.id, from);
    this.cine.onImpact = null;
    await wait(1100);
    for (const id in S.actors) if (this.f[id].hp > 0) S.actors[id].rest = ['atk', 0];
    this.cheats(); this.refresh();
  }

  // Both ultimates in one round. The timing ring decides it.
  async clash() {
    const me = this.me, foe = this.foe, C = RIVALRY.clash; this.acting = 'Both'; this.refresh(); this.log('Both ultimates at once. Yin-Yang Clash.');
    const grade = await this.cine.clash();
    me.ultUsed = foe.ultUsed = true; me.en = foe.en = 0; me.guard = foe.guard = false;
    if (grade === 'perfect' || grade === 'good') { this.log(grade === 'perfect' ? `Perfect. ${me.name} tears straight through.` : `${me.name} breaks through.`); await this.ultimate(me, foe, 3600, C[grade]); }
    else if (grade === 'neutral') { this.cine.stop(); this.log('Dead even. Both of you eat it.'); for (const f of [me, foe]) { f.hp = Math.max(0, f.hp - C.neutral); this.stage.text(f.id, '-' + C.neutral, '#C8322B', 30); } this.stage.kick(10); sfx.hit(); this.refresh(); await wait(900); }
    else { this.log(`${foe.name} overwhelms you.`); await this.ultimate(foe, me, 3600, C.miss); }
  }

  cheats() { if (!this.lab) return; for (const id in this.f) { const f = this.f[id]; if (this.cheat.hp) f.hp = f.max; if (this.cheat.en) { f.en = 100; f.ultUsed = false; } } }

  finish(won) {
    if (this.ended) return; // rewards are paid once
    this.ended = true; this.busy = true; this.refresh();
    const s = this.app.state, me = this.me, foe = this.foe, r = RIVALRY.reward, S = this.stage, practice = this.practice;
    S.actors[won ? me.id : foe.id].rest = ['emote', 2]; S.actors[won ? foe.id : me.id].rest = ['emote', 3];
    won ? sfx.win() : sfx.lose();
    let firstArt = false;
    if (won) this.app.tut.emit('DUEL_WON');
    if (won) { s.rivalry.wins++; s.coins += r.coins; s.inv.crystal += r.crystal; s.inv.seed += r.seed; if (!s.rivalry.art) { s.rivalry.art = true; firstArt = true; } } else if (!practice) s.rivalry.losses++;
    this.app.save();
    const next = Math.min(RIVALRY.maxTier, s.rivalry.wins);
    setTimeout(() => this.app.sheet({
      title: won ? foe.name + ' defeated' : 'Defeated',
      body: won
        ? `<p class="big">Round ${this.round}</p><p>+${r.coins} coins · +${r.crystal} Spirit Crystals · +${r.seed} seeds</p>${firstArt ? '<p><strong>Collectible unlocked:</strong> the Yin-Yang artwork is now in your Stash.</p>' : ''}<p>${foe.name} is training. Next time: ${RIVALRY.hp + next * RIVALRY.hpPerWin} health and harder hits.</p>`
        : practice ? `<p>That was practice. Nothing is lost and it does not count. Go again.</p>` : `<p>${foe.name} is going to be unbearable about this. Nothing is lost.</p>`,
      actions: [{ label: won ? 'Rematch (harder)' : 'Try again', primary: true, run: () => this.app.startRivalry() }, { label: 'Back home', run: () => this.app.goHome() }],
    }), 1300);
  }
}
