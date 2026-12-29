// MKYŌ: Rival Grounds — Battle Animation Lab. A developer tool, not part of the player's game:
// it opens only from a hidden gesture (five taps on "About this build" in Settings) or ?lab in the address.
import { CHARACTERS, KITS } from './config.js';
import { SPRITES } from './sprites.js';

const $ = id => document.getElementById(id);
const IMPACTS = ['electric', 'fire', 'physical', 'heavy', 'critical'];

export class Lab {
  constructor(app) { this.app = app; this.el = $('lab'); this.side = 'panther'; this.el.addEventListener('click', e => { const b = e.target.closest('[data-lab]'); if (b) this.do(b.dataset.lab, b.dataset.v); }); this.el.addEventListener('input', e => { const t = e.target; if (t.dataset.labIn === 'shake') this.app.duel.stage.shakeK = +t.value; if (t.dataset.labIn === 'pose') { const [sheet, i] = t.value.split(':'); this.app.duel.stage.actors[this.side].rest = [sheet, +i]; } }); }
  open() {
    const app = this.app, d = app.duel; if (!app.state.char) return;
    app.closeSheet(); app.show('duel'); d.cine.stop(); d.lab = true; d.setup(false); d.busy = false;
    document.querySelector('.du-moves').hidden = true; this.el.hidden = false; this.render(); d.refresh(); d.log('Animation Lab. Nothing here is saved.');
  }
  close() { if (this.el.hidden) return; const d = this.app.duel; this.el.hidden = true; document.querySelector('.du-moves').hidden = false; d.lab = false; d.stage.speed = d.cine.speed = 1; d.stage.paused = d.cine.paused = false; d.stage.shakeK = 1; }
  render() {
    const d = this.app.duel, k = KITS[this.side], S = d.stage, on = v => (v ? ' class="on"' : '');
    const poses = Object.keys(SPRITES[this.side].frames).filter(s => s !== 'radish').flatMap(s => [0, 1, 2, 3].map(i => `<option value="${s}:${i}">${s} ${i + 1}</option>`)).join('');
    this.el.innerHTML = `<h4>Who acts</h4><div class="lr">${['panther', 'oni'].map(id => `<button data-lab="side" data-v="${id}"${on(this.side === id)}>${CHARACTERS[id].name}</button>`).join('')}</div>
      <h4>Attacks and defence</h4><div class="lr">${k.moves.map((m, i) => `<button data-lab="move" data-v="${i}">${m.name}</button>`).join('')}<button data-lab="guard">${k.guard.name}</button></div>
      <h4>Cinematics</h4><div class="lr"><button data-lab="ult">${k.ult.name}</button><button data-lab="clash">Yin-Yang Clash</button><button data-lab="intro">Entrance</button></div>
      <h4>Impact frames (held 0.8s)</h4><div class="lr">${IMPACTS.map(t => `<button data-lab="impact" data-v="${t}">${t}</button>`).join('')}</div>
      <h4>Playback</h4><div class="lr"><button data-lab="pause"${on(S.paused)}>${S.paused ? 'Resume' : 'Pause'}</button><button data-lab="step">Step 1 frame</button>${[0.25, 0.5, 1, 2].map(v => `<button data-lab="speed" data-v="${v}"${on(S.speed === v)}>${v}×</button>`).join('')}</div>
      <h4>Pose · camera shake</h4><div class="lr"><select data-lab-in="pose" aria-label="Pose"><option value="atk:0">idle</option>${poses}</select><input type="range" min="0" max="2" step="0.1" value="${S.shakeK}" data-lab-in="shake" aria-label="Camera shake intensity"></div>
      <h4>Testing</h4><div class="lr"><button data-lab="hp"${on(d.cheat.hp)}>Infinite health</button><button data-lab="en"${on(d.cheat.en)}>Infinite energy</button><button data-lab="style">${S.painted ? 'Painted' : 'Chibi'} battlefield</button><button data-lab="reset">Reset battle</button></div>`;
  }
  async do(act, v) {
    const d = this.app.duel, S = d.stage, C = d.cine, att = d.f[this.side], def = d.f[CHARACTERS[this.side].rival];
    const settle = () => { S.clearGuards(); for (const id in d.f) { d.f[id].guard = false; d.f[id].guardHit = false; if (d.f[id].hp <= 0) d.f[id].hp = d.f[id].max; S.actors[id].rest = ['atk', 0]; } d.cheats(); d.refresh(); };
    if (act === 'side') { this.side = v; this.render(); return; }
    if (act === 'pause') { S.paused = C.paused = !S.paused; this.render(); return; }
    if (act === 'step') { S.paused = C.paused = true; S.step(33); C.vt += 33; this.render(); return; }
    if (act === 'speed') { S.speed = C.speed = +v; this.render(); return; }
    if (act === 'hp' || act === 'en') { d.cheat[act] = !d.cheat[act]; d.cheats(); d.refresh(); this.render(); return; }
    if (act === 'style') { const st = this.app.state.settings; st.chibiBattle = !st.chibiBattle; this.app.save(); d.setup(false); d.lab = true; d.busy = false; d.refresh(); this.render(); return; }
    if (act === 'reset') { d.setup(false); d.lab = true; d.busy = false; d.refresh(); this.render(); return; }
    if (act === 'impact') { S.flashFrame = { type: v, ms: 800, t: 0, target: S.actors[def.id], seed: 11 }; return; }
    if (S.busy || C.run) return; // one thing at a time
    if (act === 'move') { await d.act(att, def, { type: 'move', i: +v }); settle(); }
    else if (act === 'guard') await d.raiseGuard(att);
    else if (act === 'ult') { att.ultUsed = false; await d.ultimate(att, def); settle(); }
    else if (act === 'clash') { await d.clash(); settle(); }
    else if (act === 'intro') await C.intro(`${def.name.toUpperCase()} HAS ACCEPTED|YOUR CHALLENGE.`, false);
  }
}
