// MKYŌ: Rival Grounds — cinematics. Every shot is one of MKYŌ's full-resolution paintings, shown whole in a 16:9 frame
// with a slow camera move. In a duel the frame sits exactly over the battlefield, so a cinematic begins and ends on the
// same picture the player was already looking at. Elsewhere it is letterboxed on black.
import { art, ready } from './art.js';
import { sfx, buzz } from './audio.js';
import { RIVALRY, CHARACTERS } from './config.js';

const IVORY = '#F1E6C8', BLACK = '#0B0A09', GOLD = '#D9B45A', CRIMSON = '#8A1F1A';
const SERIF = 'Georgia, "Times New Roman", serif';
const lerp = (a, b, p) => a + (b - a) * p, clamp = p => Math.max(0, Math.min(1, p)), out = p => 1 - Math.pow(1 - p, 3), ease = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const ALL = ['b_idle', 'b_flash', 'b_mael', 'b_mael_imp', 'b_fire', 'b_fire_imp', 'b_clash', 's_vault', 's_sun', 's_eye', 's_jade', 's_clash'];

export class Cine {
  constructor(app) {
    this.app = app; this.canvas = document.getElementById('cine'); this.ctx = this.canvas.getContext('2d');
    this.run = null; this.vt = 0; this.speed = 1; this.paused = false;
    this.canvas.addEventListener('pointerdown', () => { if (this.onTap) this.onTap(); });
  }
  // streamed in: the cinematic paintings (about 4 MB) load the first time a cinematic is about to play, not at start-up
  warm() { if (this.warmed) return; this.warmed = true; for (const n of ALL) art(n); }
  get calm() { const st = this.app.state.settings; return !!(st.reduceFlash || st.reduceMotion); }

  // Place the frame: over the battlefield in a duel, otherwise the largest 16:9 box on screen.
  fit() {
    const stage = this.app.screen === 'duel' ? document.getElementById('du-canvas').getBoundingClientRect() : null, vw = window.innerWidth, vh = window.innerHeight;
    let r = stage && stage.width > 40 ? stage : null;
    if (!r) { const w = Math.min(vw, vh * 16 / 9), h = w * 9 / 16; r = { left: (vw - w) / 2, top: (vh - h) / 2, width: w, height: h }; }
    Object.assign(this.canvas.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', boxShadow: stage ? 'none' : '0 0 0 200vmax ' + BLACK });
    this.dpr = Math.min(2.5, window.devicePixelRatio || 1); this.W = r.width; this.H = r.height; this.u = r.width / 800; // u: one unit at an 800-wide frame
    this.canvas.width = Math.round(this.W * this.dpr); this.canvas.height = Math.round(this.H * this.dpr);
  }

  // ---------- drawing ----------
  // A painting, filling the frame. zoom 1 shows all of it; fx, fy (0..1) say where the camera looks once zoomed in.
  still(name, fx = 0.5, fy = 0.5, zoom = 1, shake = 0, alpha = 1) {
    const im = art(name); if (!ready(im)) return;
    const ctx = this.ctx, k = Math.max(this.W / im.naturalWidth, this.H / im.naturalHeight) * zoom, w = im.naturalWidth * k, h = im.naturalHeight * k, s = this.calm ? 0 : shake * this.u;
    ctx.globalAlpha = alpha; ctx.drawImage(im, -(w - this.W) * fx + (Math.random() - 0.5) * s, -(h - this.H) * fy + (Math.random() - 0.5) * s, w, h); ctx.globalAlpha = 1;
  }
  fill(color, alpha = 1) { const ctx = this.ctx; ctx.globalAlpha = Math.max(0, Math.min(1, alpha)); ctx.fillStyle = color; ctx.fillRect(0, 0, this.W, this.H); ctx.globalAlpha = 1; }
  // Shots are joined by a short dip through black, never a white flash.
  dip(p, ms = 0.12) { this.fill(BLACK, 1 - clamp(p / ms)); }
  // A caption plate: small gold capitals over a larger ivory line, on a soft band.
  caption(top, main, p, y = 0.8) {
    const ctx = this.ctx, u = this.u, a = clamp(p * 6) * clamp((1 - p) * 6), cy = this.H * y;
    const g = ctx.createLinearGradient(0, cy - 70 * u, 0, cy + 60 * u); g.addColorStop(0, 'rgba(11,10,9,0)'); g.addColorStop(0.5, 'rgba(11,10,9,.78)'); g.addColorStop(1, 'rgba(11,10,9,0)');
    ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, cy - 70 * u, this.W, 130 * u);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const spaced = (str, size, color, yy, gap) => { ctx.font = `${size}px ${SERIF}`; ctx.fillStyle = color; const chars = [...str], widths = chars.map(c => ctx.measureText(c).width + gap), total = widths.reduce((n, w) => n + w, 0) - gap; let x = this.W / 2 - total / 2; ctx.textAlign = 'left'; chars.forEach((c, i) => { ctx.fillText(c, x, yy); x += widths[i]; }); ctx.textAlign = 'center'; };
    if (top) spaced(top.toUpperCase(), Math.max(9, 13 * u), GOLD, cy - 22 * u, 4 * u);
    spaced(main.toUpperCase(), Math.max(15, 34 * u), IVORY, cy + 8 * u, 5 * u);
    ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(1, 1.2 * u); const lw = 120 * u; ctx.beginPath(); ctx.moveTo(this.W / 2 - lw, cy + 36 * u); ctx.lineTo(this.W / 2 + lw, cy + 36 * u); ctx.stroke();
    ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
  }

  // ---------- the duel entrance: the two of them, then the whole courtyard ----------
  intro(line, short = false) {
    const S = [], shot = (a, b, draw) => S.push({ a, b, draw }), s = this.app.state, me = CHARACTERS[s.char], foe = CHARACTERS[me.rival];
    const tag = id => (id === 'panther' ? 'Lightning' : 'Fire'), at = id => (id === 'panther' ? [0.08, 0.72] : [0.92, 0.6]);
    shot(0, 1500, p => { this.fill(BLACK); this.caption('The Rivalry Arena', line.replace('|', ' ').replace(/\.$/, ''), p, 0.5); });
    shot(1500, 2700, p => { const f = at(s.char); this.still('b_idle', f[0], f[1], lerp(2.05, 1.9, p)); this.caption(tag(s.char), me.name, p); this.dip(p); });
    shot(2700, 3900, p => { const f = at(me.rival); this.still('b_idle', f[0], f[1], lerp(2.05, 1.9, p)); this.caption(tag(me.rival), foe.name, p); this.dip(p); });
    shot(3900, 5100, p => { const f = at(me.rival), e = ease(p); this.still('b_idle', lerp(f[0], 0.5, e), lerp(f[1], 0.5, e), lerp(1.9, 1, e)); }); // pull back to exactly what the battlefield shows
    return this.play(S, [[0, () => sfx.ready()], [1500, () => sfx.zap()], [2700, () => sfx.fire()], [3900, () => sfx.special()]], 5100, { from: short ? 3900 : 0, skippable: true });
  }
  // A glimpse of what they really are, shown once when the first chapter ends.
  teaser() {
    const S = [{ a: 0, b: 1200, draw: p => { this.still('s_jade', 0.18, 0.42, lerp(1.7, 1.85, p)); this.dip(p); } },
      { a: 1200, b: 2400, draw: p => { this.still('s_eye', 0.5, 0.12, lerp(1.35, 1.5, p)); this.dip(p); } },
      { a: 2400, b: 2800, draw: p => { this.still('s_eye', 0.5, 0.12, 1.5); this.fill(BLACK, p); } }];
    return this.play(S, [[0, () => sfx.zap()], [1200, () => sfx.fire()]], 2800, { skippable: true });
  }

  // ---------- ultimates ----------
  // who = the attacker. from = start time in ms (the clash winner skips the opening shots).
  ultimate(who, from = 0) {
    const storm = who === 'panther', S = [], shot = (a, b, draw) => S.push({ a, b, draw });
    const self = storm ? [0.08, 0.72] : [0.92, 0.6], kit = storm ? 'Maelstrom' : 'Ultimate Fireball', name = CHARACTERS[who].name;
    shot(0, 1400, p => { this.still('b_idle', self[0], self[1], lerp(1.6, 2.15, out(p))); this.fill(BLACK, 0.25 * clamp(p * 3)); this.caption(name, kit, p); });
    if (storm) {
      shot(1400, 2600, p => { this.still('s_vault', lerp(0.7, 0.3, ease(p)), 0.4, 1.22); this.dip(p); });
      shot(2600, 3600, p => { this.still('b_flash', lerp(0.25, 0.8, ease(p)), 0.6, 1.3); this.dip(p); });
      shot(3600, 4900, p => { this.still('b_mael', lerp(0.35, 0.65, ease(p)), 0.5, lerp(1.22, 1.12, p)); this.dip(p); });
      shot(4900, 6200, p => { this.still('b_mael_imp', 0.6, 0.55, lerp(1.22, 1.06, out(p)), 26 * (1 - clamp(p * 2.5))); this.dip(p, 0.06); });
    } else {
      shot(1400, 2500, p => { this.still('s_eye', 0.5, 0.15, lerp(1.45, 1.25, out(p))); this.dip(p); });
      shot(2500, 3700, p => { this.still('s_sun', lerp(0.35, 0.8, ease(p)), lerp(0.7, 0.3, ease(p)), 1.25); this.dip(p); });
      shot(3700, 4900, p => { this.still('b_fire', lerp(0.75, 0.3, ease(p)), 0.55, lerp(1.25, 1.15, p)); this.dip(p); });
      shot(4900, 6200, p => { this.still('b_fire_imp', 0.3, 0.55, lerp(1.22, 1.06, out(p)), 26 * (1 - clamp(p * 2.5))); this.dip(p, 0.06); });
    }
    shot(6200, 6900, p => { this.still('b_idle', 0.5, 0.5, 1, 0, 1); this.fill(BLACK, 1 - clamp(p * 1.6)); }); // settle back on the standoff
    const el = storm ? sfx.zap : sfx.fire, ev = [[0, () => sfx.ready()], [1400, () => { el(); buzz(40); }], [2600, () => el()], [3700, () => el()], [4900, () => { sfx.special(); sfx.hit(); buzz(120); }]];
    return this.play(S, ev, 6900, { from, impactAt: 5150 });
  }

  // ---------- the clash ----------
  // Resolves 'perfect' | 'good' | 'neutral' | 'miss' from the timing ring.
  async clash() {
    const S = [{ a: 0, b: 1300, draw: p => { this.still('b_clash', lerp(0.2, 0.8, ease(p)), 0.5, 1.3); this.dip(p); } },
      { a: 1300, b: 2900, draw: p => { this.still('s_clash', 0.5, 0.5, lerp(1.25, 1.02, out(p))); this.caption('Both ultimates', 'Yin-Yang Clash', p, 0.84); this.dip(p); } }];
    await this.play(S, [[0, () => { sfx.zap(); sfx.fire(); buzz(80); }], [1300, () => sfx.special()]], 2900, { keep: true });
    return this.clashGame();
  }
  // A ring closes on the emblem. Tap as it meets the gold circle. Slower when motion is reduced.
  clashGame() {
    return new Promise(resolve => {
      const C = RIVALRY.clash, total = C.seconds * 1000 * (this.app.state.settings.reduceMotion ? 1.6 : 1), t0 = this.vt; let done = null;
      const NAME = { perfect: 'Perfect', good: 'Good', neutral: 'Even', miss: 'Miss' };
      const settle = grade => { if (done) return; done = { grade, at: this.vt }; (grade === 'miss' ? sfx.nope : sfx.special)(); buzz(30); setTimeout(() => { this.run = null; this.onTap = null; resolve(grade); }, 800); };
      const radius = t => lerp(2.4, 0.3, clamp((t - t0) / total));
      this.onTap = () => { const d = Math.abs(radius(this.vt) - 1); settle(d < C.bands[0] ? 'perfect' : d < C.bands[1] ? 'good' : d < C.bands[2] ? 'neutral' : 'miss'); };
      this.loop(now => {
        const ctx = this.ctx, u = this.u, cx = this.W * 0.5, cy = this.H * 0.48, R = this.H * 0.2;
        this.still('s_clash', 0.5, 0.5, 1.02); this.fill(BLACK, 0.45);
        if (!done && now - t0 > total) settle('miss');
        ctx.strokeStyle = GOLD; ctx.globalAlpha = 0.3; ctx.lineWidth = R * C.bands[1] * 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1.5, 2.5 * u); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = IVORY; ctx.lineWidth = Math.max(2, 4 * u); ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, radius(done ? done.at : now) * R), 0, Math.PI * 2); ctx.stroke();
        if (done) this.caption(null, NAME[done.grade], clamp((now - done.at) / 800) * 0.5 + 0.2, 0.86);
        else { ctx.font = `${Math.max(11, 17 * u)}px ${SERIF}`; ctx.textAlign = 'center'; ctx.fillStyle = IVORY; ctx.fillText('Tap when the ring meets the gold circle', cx, this.H * 0.93); }
      });
    });
  }

  // ---------- running ----------
  // One virtual clock for every cinematic, so the lab can slow, pause and step them.
  loop(draw) { this.warm();
    this.canvas.hidden = false; this.fit(); const id = (this.run = {}); let last = performance.now();
    const tick = now => { if (this.run !== id) return; const dt = Math.min(100, now - last); last = now; if (!this.paused) this.vt += dt * this.speed; this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); this.ctx.clearRect(0, 0, this.W, this.H); draw(this.vt); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  stop() { this.run = null; this.onTap = null; this.canvas.hidden = true; }
  play(shots, events, dur, { from = 0, impactAt = null, skippable = false, keep = false } = {}) { this.warm();
    return new Promise(resolve => {
      const start = this.vt - from, fired = new Set(); let hit = false;
      if (skippable) this.onTap = () => { this.skipTo = dur; };
      this.skipTo = 0;
      this.loop(now => {
        const t = Math.max(now - start, this.skipTo);
        for (const [at, fn] of events) if (t >= at && at >= from && !fired.has(at)) { fired.add(at); fn(); }
        if (impactAt != null && t >= impactAt && !hit) { hit = true; if (this.onImpact) this.onImpact(); }
        if (t >= dur) { if (!keep) this.stop(); else { this.run = null; this.onTap = null; } resolve(); return; }
        for (const s of shots) if (t >= s.a && t < s.b) s.draw((t - s.a) / (s.b - s.a), t);
      });
    });
  }
}
