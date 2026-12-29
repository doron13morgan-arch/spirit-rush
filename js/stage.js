// MKYŌ: Rival Grounds — the battlefield. Draws the arena, the two fighters, effects, impact frames and the camera,
// and plays attack timelines (js/attacks.js) on a single clock. It knows nothing about rules: when a timeline reaches
// a 'hit' it asks the battle what happened and animates the answer.
import { RIVALRY, COLORS, DUEL_CLIPS } from './config.js';
import { Tweens, Particles, ease, drawLayer, drawCell, art, ready } from './art.js';
import { SPRITES } from './sprites.js';
import { sfx, buzz } from './audio.js';

const IVORY = '#F4EBD0', BLACK = '#0E0D0C', ORANGE = '#E8742A', CRIMSON = '#7A1410';
const EASE = { in: ease.in, out: ease.out, inOut: ease.inOut, linear: ease.linear };
const rngOf = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const IDLE = ['atk', 0];
const VIDS = {};
// An animated clip for a scene, or null: not made yet, still loading, or switched off by a comfort setting (the painting is used instead).
function clip(name, settings) {
  const meta = DUEL_CLIPS[name]; if (!meta) return null;
  if (settings && (settings.reduceMotion || settings.lowFx || (meta.flashes && settings.reduceFlash))) return null;
  let v = VIDS[name];
  if (!v) { v = VIDS[name] = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; const miss = why => console.warn('[duel] clip did not load: assets/v_' + name + '.mp4 (' + why + ')'); v.onerror = () => miss('cannot be played');
    // Loaded whole and played from memory, so a clip can always be restarted or joined part-way, whatever the host supports.
    fetch('assets/v_' + name + '.mp4').then(r => (r.ok ? r.blob() : Promise.reject(new Error('HTTP ' + r.status)))).then(b => { v.src = URL.createObjectURL(b); v.load(); }).catch(e => miss(e.message)); }
  return v.readyState >= 2 ? v : null;
}
function startClip(v, from, speed) { try { v.currentTime = from || 0; v.playbackRate = Math.max(0.25, Math.min(2, speed || 1)); const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { console.warn('[duel] clip would not play: ' + e.message); } }
export function warmClips() { for (const name in DUEL_CLIPS) clip(name); }
// Where each fighter stands in the standoff painting, and where the light comes from in each attack painting (0..1).
const FOCUS = { panther: [0.1, 0.78], oni: [0.9, 0.62] };
const SCENES = {
  b_slap: { light: 'storm', at: [0.74, 0.47] }, b_flash: { light: 'storm', at: [0.76, 0.58] }, b_thunder: { light: 'storm', at: [0.8, 0.36] }, b_afterimage: { light: 'storm', at: [0.48, 0.6] },
  b_hothead: { light: 'fire', at: [0.38, 0.47] }, b_stomp: { light: 'fire', at: [0.4, 0.6] }, b_breath: { light: 'fire', at: [0.45, 0.62] }, b_flamewall: { light: 'fire', at: [0.62, 0.52] },
};

export class Stage {
  constructor(app, canvas) {
    this.app = app; this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.tw = new Tweens(); this.fxp = new Particles();
    this.speed = 1; this.paused = false; this.shakeK = 1; this.clock = 0; this.running = false;
    this.cam = { z: 1, fx: 0.5 }; this.dark = { a: 0 }; this.shake = { px: 0 };
    this.fx = []; this.ghosts = []; this.floats = []; this.tl = null; this.hold = 0; this.flashFrame = null; this.beam = null;
    this.actors = { panther: this.actor('panther', 1), oni: this.actor('oni', -1) };
    this.sil = document.createElement('canvas');
    new ResizeObserver(() => this.layout()).observe(canvas.parentElement);
    canvas.addEventListener('pointerdown', () => { if (this.tl && this.onTapSkip) this.skip(); });
  }
  // streamed in: the duel's paintings (about 4 MB) load when a duel is set up, not at start-up
  warm() { if (this.warmed) return; this.warmed = true; for (const n of ['arena1', 'arena2', 'arena3', 'arena4', 'fx', 'fx2', 's_mono', 's_eye', 'b_idle', 'b_slap', 'b_flash', 'b_thunder', 'b_afterimage', 'b_hothead', 'b_stomp', 'b_breath', 'b_flamewall']) art(n); }
  actor(id, dir) { return { id, dir, ox: 0, oy: 0, lift: 0, sx: 1, sy: 1, tilt: 0, alpha: 1, flip: false, pose: null, cyc: null, rest: IDLE, silUntil: 0, decoy: null, aura: null, quirk: 2500 + Math.random() * 2000, quirkUntil: -1, quirkPose: IDLE }; }
  reset() {
    this.tw.clear(); this.fx = []; this.ghosts = []; this.tl = null; this.hold = 0; this.flashFrame = null; this.beam = null;
    Object.assign(this.cam, { z: 1, fx: 0.5 }); this.dark.a = 0; this.shake.px = 0;
    for (const id in this.actors) Object.assign(this.actors[id], this.actor(id, this.actors[id].dir));
  }
  get calm() { const st = this.app.state.settings; return !!st.reduceMotion; }
  get quiet() { const st = this.app.state.settings; return !!(st.reduceFlash || st.reduceMotion); }
  get busy() { return !!this.tl; }
  // Painted battles use MKYŌ's battle paintings: the standoff while you choose, one keyframe per attack at contact.
  get painted() { return !this.app.state.settings.chibiBattle; }

  start() { this.layout(); this.wanted = true; if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(t => this.frame(t)); } }
  stop() { this.wanted = false; if (this.tl) this.skip(); this.tw.clear(); }
  layout() {
    const box = this.canvas.parentElement.getBoundingClientRect(); if (!box.width || !box.height) return;
    this.dpr = Math.min(2.5, window.devicePixelRatio || 1); this.W = box.width; this.H = box.height;
    this.canvas.width = Math.round(this.W * this.dpr); this.canvas.height = Math.round(this.H * this.dpr);
    this.ah = Math.min(this.H * 0.36, this.W * 0.31, 140); // fighters stand 30–40% of the battlefield tall
    const pw = Math.min(this.W * 1.06, this.H * 2); this.pw = pw; this.gy = this.H * 0.9 - pw * 195 / 1100 * 0.62;
    this.k = this.W / 390;
    if (this.painted) { this.gy = this.H * 0.8; this.ah = this.H * 0.44; }
  }
  home(a) { return this.W * (a.dir > 0 ? 0.25 : 0.75); }
  x(a) { return this.home(a) + a.ox; }

  // ---------- timelines ----------
  // def = { ms, feel, t: [[at, event, ...args]] }. who = { a, d } actor ids. hooks = { onHit, onStatus }.
  run(def, who, hooks = {}) {
    if (this.tl) this.skip();
    return new Promise(resolve => {
      const events = def.t.map((e, i) => ({ at: e[0], ev: e[1], args: e.slice(2), i })).sort((p, q) => p.at - q.at || p.i - q.i);
      this.tl = { scene: def.scene, shown: null, cutAt: 0, events, i: 0, t: 0, ms: def.ms + (this.painted && def.scene ? 500 : 0), feel: RIVALRY.feel[def.feel || 'light'], a: this.actors[who.a], d: this.actors[who.d], hooks, resolve };
      const meta = this.painted && def.scene && DUEL_CLIPS[def.scene], v = meta && meta.open ? clip(def.scene, this.app.state.settings) : null, first = events.find(e => e.ev === 'hit');
      if (v && first) { const shift = Math.max(0, meta.hit - first.at); for (const e of events) e.at += shift; const tl = this.tl; tl.shown = def.scene; tl.clip = v; tl.open = true; tl.cutAt = 0; tl.ms = Math.max(tl.ms + shift, v.duration * 1000 - 100); startClip(v, 0, this.speed); }
    });
  }
  // Jump to the end. Rules still resolve: every remaining hit and status is applied, nothing is drawn for them.
  skip() {
    const tl = this.tl; if (!tl) return;
    for (; tl.i < tl.events.length; tl.i++) { const e = tl.events[tl.i]; if (e.ev === 'hit' && tl.hooks.onHit) tl.hooks.onHit(e.args[0], e.args[1] || {}); if (e.ev === 'status' && tl.hooks.onStatus) tl.hooks.onStatus(); }
    this.endTimeline();
  }
  endTimeline() {
    const tl = this.tl; if (!tl) return; this.tl = null; if (tl.clip) tl.clip.pause(); this.tw.clear(); this.hold = 0; this.beam = null; this.flashFrame = null;
    for (const a of [tl.a, tl.d]) { const keep = a.decoy ? { ox: a.ox, alpha: a.alpha } : { ox: 0, alpha: 1 }; Object.assign(a, { oy: 0, lift: 0, sx: 1, sy: 1, tilt: 0, flip: false, pose: null, cyc: null }, keep); }
    Object.assign(this.cam, { z: 1, fx: 0.5 }); this.dark.a = 0;
    tl.resolve();
  }
  step(ms) { this.advance(ms, true); }
  advance(dt, force) {
    if (this.paused && !force) return;
    if (this.hold > 0) { this.hold -= dt; return; } // hit stop: the whole battlefield freezes for a beat
    this.clock += dt; this.tw.update(dt); this.fxp.update(dt);
    for (let i = this.floats.length - 1; i >= 0; i--) { this.floats[i].t += dt; if (this.floats[i].t >= 1300) this.floats.splice(i, 1); }
    for (let i = this.fx.length - 1; i >= 0; i--) { this.fx[i].t += dt; if (this.fx[i].t >= this.fx[i].ms) this.fx.splice(i, 1); }
    for (let i = this.ghosts.length - 1; i >= 0; i--) { this.ghosts[i].t += dt; if (this.ghosts[i].t >= 380) this.ghosts.splice(i, 1); }
    if (this.flashFrame) { this.flashFrame.t += dt; if (this.flashFrame.t >= this.flashFrame.ms) this.flashFrame = null; }
    if (this.beam) { this.beam.t += dt; if (this.beam.t >= this.beam.ms) this.beam = null; }
    const tl = this.tl;
    if (tl) {
      tl.t += dt;
      while (tl.i < tl.events.length && tl.events[tl.i].at <= tl.t) { const e = tl.events[tl.i++]; this.exec(tl, e.ev, e.args); if (this.tl !== tl) return; }
      if (tl.t >= tl.ms) this.endTimeline();
    } else this.idle(dt);
  }
  // Nobody stands still while the player thinks: a smirk, a huff, a spark.
  idle(dt) {
    for (const id in this.actors) {
      const a = this.actors[id]; if (a.rest !== IDLE || a.decoy) continue;
      a.quirk -= dt;
      if (a.quirk <= 0) { a.quirk = 2800 + Math.random() * 2600; a.quirkUntil = this.clock + (id === 'oni' ? 520 : 760); a.quirkPose = id === 'oni' ? ['react', Math.random() < 0.6 ? 3 : 0] : ['react', 0];
        if (!this.calm) { this.tw.to(a, { sy: 1.05 }, 120, ease.out).then(() => this.tw.to(a, { sy: 1 }, 200, ease.inOut)); this.addFx(id === 'oni' ? [0, 2] : [0, 0], a, { dx: 0.32, dy: -0.42, size: 0.32, ms: 420 }); } }
    }
  }

  who(tl, w) { return w === 'a' ? tl.a : tl.d; }
  exec(tl, ev, g) {
    const A = this.ah, calm = this.calm;
    if (ev === 'pose') { const a = this.who(tl, g[0]); a.pose = [g[1], g[2]]; a.cyc = null; }
    else if (ev === 'cycle') { const a = this.who(tl, g[0]); a.cyc = { sheet: g[1], ms: g[2], t0: this.clock }; }
    else if (ev === 'face') this.who(tl, g[0]).flip = !!g[1];
    else if (ev === 'move') {
      const a = this.who(tl, g[0]), o = a === tl.a ? tl.d : tl.a, to = g[1], goal = {};
      if (to.x !== undefined) { const ox = this.x(o); goal.ox = to.x === 'home' ? 0 : to.x === 'contact' ? ox - a.dir * A * 0.62 - this.home(a) : to.x === 'behind' ? ox + a.dir * A * 0.62 - this.home(a) : to.x === 'over' ? ox - this.home(a) : to.x === 'past' ? ox + a.dir * A * 0.45 - this.home(a) : a.ox + to.x * A * a.dir; }
      if (to.y !== undefined) goal.oy = to.y * A;
      if (g[2] <= 1 || calm && g[2] < 60) Object.assign(a, goal); else this.tw.to(a, goal, g[2], EASE[g[3]] || ease.out);
    }
    else if (ev === 'alpha') { const a = this.who(tl, g[0]); this.tw.to(a, { alpha: g[1] }, g[2] || 1); }
    else if (ev === 'squash') { if (!calm) this.tw.to(this.who(tl, g[0]), { sx: g[1], sy: g[2] }, g[3] || 1, ease.out); }
    else if (ev === 'tilt') this.tw.to(this.who(tl, g[0]), { tilt: g[1] }, g[2] || 1, ease.out);
    else if (ev === 'lift') { const a = this.who(tl, g[0]); this.tw.to(a, { lift: g[1] * A }, g[2] / 2, ease.out).then(() => this.tw.to(a, { lift: 0 }, g[2] / 2, ease.in)); }
    else if (ev === 'ghost') { const a = this.who(tl, g[0]); this.ghosts.push({ id: a.id, x: this.x(a), y: a.oy - a.lift, pose: this.poseOf(a), flip: a.flip, t: 0 }); }
    else if (ev === 'aura' && this.painted) { const a = this.who(tl, g[0]); a.aura = g[1]; this.text(a.id, a.id === 'oni' ? 'Flame Wall' : 'Afterimage', '#E7C973', 20); }
    else if (ev === 'decoy' && this.painted) { const a = this.who(tl, g[0]); a.decoy = { x: this.x(a), pose: ['atk', 0] }; this.text(a.id, 'Afterimage', '#E7C973', 20); }
    else if (ev === 'decoy') { const a = this.who(tl, g[0]); a.decoy = { x: this.x(a), pose: ['atk', 0] }; }
    else if (ev === 'aura') this.who(tl, g[0]).aura = g[1];
    else if (ev === 'fx' || ev === 'fx2') this.addFx(g[0], g[1] === 'mid' ? null : this.who(tl, g[1]), { ...(g[2] || {}), sheet: ev, dirOf: tl.a.dir });
    else if (ev === 'beam') this.beam = { cell: g[0], ms: g[1], t: 0, a: tl.a, d: tl.d };
    else if (ev === 'dust') { const a = this.who(tl, g[0]); this.addFx([0, 2], a, { sheet: 'fx2', dx: -0.35, dy: -0.12, size: 0.55, ms: 320, flip: a.dir < 0 }); }
    else if (ev === 'cam') { const f = g[1] === 'mid' ? 0.5 : this.x(this.who(tl, g[1])) / this.W; if (calm) return; this.tw.to(this.cam, { z: g[0], fx: 0.5 + (f - 0.5) * 0.8 }, g[2] || 1, ease.inOut); }
    else if (ev === 'dark') this.tw.to(this.dark, { a: g[0] }, g[1] || 1, ease.inOut);
    else if (ev === 'shake') this.kick((g[0] === undefined ? 1 : g[0]) * tl.feel[1]);
    else if (ev === 'stop') { if (!calm) this.hold = g[0] === undefined ? tl.feel[0] : g[0]; }
    else if (ev === 'impact') this.impact(g[0], g[1], tl.d);
    else if (ev === 'sil') this.who(tl, g[0]).silUntil = this.clock + g[1];
    else if (ev === 'sfx') { if (sfx[g[0]]) sfx[g[0]](); }
    else if (ev === 'status') { if (tl.hooks.onStatus) tl.hooks.onStatus(); }
    else if (ev === 'hit') this.hit(tl, g[0], g[1] || {});
  }
  kick(px) { if (this.calm) return; this.shake.px = px * this.k * this.shakeK; this.tw.to(this.shake, { px: 0 }, 240, ease.out); }
  impact(type, ms, target) { if (this.quiet) return; if (this.painted) return; this.flashFrame = { type, ms, t: 0, target, seed: (this.clock | 0) + 7 }; }
  addFx(cell, anchor, o = {}) {
    if (this.painted) return; // paintings carry their own effects; pastel sprites would fight them
    const A = this.ah, dir = anchor ? anchor.dir : (o.dirOf || 1);
    const x = anchor ? this.x(anchor) + (o.dx || 0) * A * dir : this.W * 0.5 + (o.dx || 0) * this.W * 0.5 * (o.dirOf || 1), y = this.gy + (anchor && !o.ground ? anchor.oy : 0) + (o.dy || 0) * A;
    this.fx.push({ cell, sheet: o.sheet === 'fx2' ? 'fx2' : 'fx', px: o.sheet === 'fx2' ? 150 : 200, x, y, size: (o.size || 1) * A, ms: o.ms || 400, t: 0, flip: !!o.flip || (o.sheet !== 'fx2' && dir < 0 && false), sway: o.sway, rise: o.rise, follow: o.follow ? anchor : null, fdx: (o.dx || 0) * A * dir, fdy: (o.dy || 0) * A });
  }
  text(id, str, color = '#C8322B', size = 22) { const a = this.actors[id]; if (this.painted) { this.floats.push({ x: this.home(a), y: this.H * 0.46 - this.floats.filter(f => f.x === this.home(a) && f.t < 500).length * this.H * 0.085, str, gold: color !== '#C8322B', big: size >= 28, t: 0 }); return; } this.fxp.text(this.x(a), this.gy + a.oy - this.ah * 1.02, str, color, size); }

  // The contact moment. The battle decides the outcome; this animates it.
  hit(tl, amount, o) {
    const d = tl.d, a = tl.a, A = this.ah, calm = this.calm;
    const res = tl.hooks.onHit ? tl.hooks.onHit(amount, o) : { dealt: amount, mode: 'hit' };
    const guarded = res.mode === 'dodge' ? 'b_afterimage' : res.mode === 'wall' ? 'b_flamewall' : null;
    if (this.painted && tl.scene && (!tl.shown || (tl.open && guarded && tl.shown !== guarded))) { // cut to the attack, or away from it when the blow is stopped
      if (tl.clip) tl.clip.pause();
      tl.shown = guarded || tl.scene; tl.cutAt = tl.t; tl.open = false;
      const v = clip(tl.shown, this.app.state.settings), meta = DUEL_CLIPS[tl.shown] || {};
      tl.clip = v; if (v) { startClip(v, meta.from, this.speed); tl.ms = Math.max(tl.ms, tl.t + (v.duration - (meta.from || 0)) * 1000 - 100); }
      this.fx = []; this.beam = null; this.flashFrame = { type: 'cut', ms: 150, t: 0 }; }
    if (res.mode === 'dodge') { // the decoy takes it and comes apart
      if (d.decoy) { this.fx.push({ cell: [0, 0], sheet: 'fx', px: 200, x: d.decoy.x, y: this.gy - A * 0.5, size: A * 1.4, ms: 380, t: 0 }); d.decoy = null; this.tw.to(d, { alpha: 1 }, 150); d.pose = ['react', 0]; }
      this.text(d.id, 'Afterimage  -' + res.dealt, COLORS.ink, 18); sfx.zap(); return;
    }
    if (res.mode === 'wall') { this.text(d.id, 'Blocked  -' + res.dealt, COLORS.ink, 18); this.addFx([1, 2], d, { dy: -0.5, size: 1.0, ms: 380 }); if (res.reflect) this.text(a.id, '-' + res.reflect + ' burn', '#D9553A', 17); d.pose = ['react', 0]; sfx.fire(); buzz(12); return; }
    this.text(d.id, '-' + res.dealt, '#C8322B', res.dealt >= 40 ? 30 : res.dealt >= 20 ? 24 : 20); sfx.hit(); buzz(res.dealt >= 40 ? 35 : 18);
    if (o.pose) { d.pose = o.pose; d.cyc = null; }
    if (calm) return;
    if (o.kb) this.tw.to(d, { ox: d.ox + a.dir * o.kb * A }, 180, ease.out);
    if (o.tilt) this.tw.to(d, { tilt: -a.dir * o.tilt }, 140, ease.out);
    if (o.spin) { d.tilt = 0; this.tw.to(d, { tilt: -a.dir * Math.PI * 2 }, 420, ease.out).then(() => { d.tilt = 0; }); this.tw.to(d, { lift: A * 0.25 }, 200, ease.out).then(() => this.tw.to(d, { lift: 0 }, 220, ease.in)); }
    if (o.up) this.tw.to(d, { oy: -o.up * A }, 260, ease.out).then(() => this.tw.to(d, { oy: 0 }, 300, ease.in));
    if (o.squash) { d.sx = o.squash[0]; d.sy = o.squash[1]; this.tw.to(d, { sx: 1, sy: 1 }, 260, ease.spring); }
    else { d.sx = 0.9; d.sy = 1.1; this.tw.to(d, { sx: 1, sy: 1 }, 220, ease.spring); }
  }
  // Round over: the decoy fades, the wall breaks apart.
  clearGuards() {
    for (const id in this.actors) { const a = this.actors[id];
      if (a.decoy) { this.fx.push({ cell: [0, 0], sheet: 'fx', px: 200, x: a.decoy.x, y: this.gy - this.ah * 0.5, size: this.ah, ms: 300, t: 0 }); a.decoy = null; }
      if (a.aura) { this.addFx([1, 2], a, { dy: -0.5, size: 1.3, ms: 420 }); a.aura = null; }
      if (a.ox || a.alpha < 1) this.tw.to(a, { ox: 0, alpha: 1 }, 220, ease.inOut);
    }
  }

  // ---------- drawing ----------
  poseOf(a) {
    if (a.cyc) return [a.cyc.sheet, Math.floor((this.clock - a.cyc.t0) / a.cyc.ms) % 4];
    if (a.pose) return a.pose;
    if (a.rest === IDLE && this.clock < a.quirkUntil) return a.quirkPose;
    return a.rest;
  }
  sprite(ctx, id, pose, x, y, h, o = {}) {
    const atlas = this.app.atlas[id]; if (!ready(atlas)) return;
    const meta = SPRITES[id], fr = meta.frames[pose[0]][pose[1]], k = h / meta.ref;
    ctx.save(); ctx.translate(x, y); ctx.rotate(o.tilt || 0); ctx.scale((o.flip ? -1 : 1) * (o.sx || 1), o.sy || 1); ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (o.tint) { // a flat silhouette of the same drawing
      const s = this.sil; s.width = fr.w; s.height = fr.h; const sc = s.getContext('2d'); sc.drawImage(atlas, fr.x, fr.y, fr.w, fr.h, 0, 0, fr.w, fr.h); sc.globalCompositeOperation = 'source-in'; sc.fillStyle = o.tint; sc.fillRect(0, 0, fr.w, fr.h);
      ctx.drawImage(s, -fr.ax * k, -fr.by * k, fr.w * k, fr.h * k);
    } else ctx.drawImage(atlas, fr.x, fr.y, fr.w, fr.h, -fr.ax * k, -fr.by * k, fr.w * k, fr.h * k);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  frame(now) {
    if (!this.wanted) { this.running = false; return; }
    if (this.app.state.settings.lowFx && now - this.last < 30) { requestAnimationFrame(t => this.frame(t)); return; } // lighter mode: every other frame
    const dt = Math.max(0, Math.min(66, now - this.last)); this.last = now;
    this.advance(dt * this.speed); this.draw(); requestAnimationFrame(t => this.frame(t));
  }
  drawPainted() {
    const ctx = this.ctx, W = this.W, H = this.H, now = this.clock, calm = this.calm ? 0 : 1, quiet = this.quiet, tl = this.tl, scene = tl && tl.shown, u = W / 800;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.fillStyle = '#0B0A09'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    const since = scene ? tl.t - tl.cutAt : 0, sh = this.shake.px;
    let z, fx, fy;
    if (scene) { z = 1.03 + 0.07 * Math.min(1, since / 1600) * calm; fx = 0.5; fy = 0.6; } // a slow push into the held keyframe
    else if (tl) { const p = ease.inOut(Math.min(1, tl.t / 380)) * calm, at = FOCUS[tl.a.id]; z = 1 + 0.85 * p; fx = 0.5 + (at[0] - 0.5) * p; fy = 0.6 + (at[1] - 0.6) * p; } // close on whoever is about to move
    else { z = 1.012 + 0.012 * Math.sin(now * 0.0011) * calm; fx = 0.5; fy = 0.6; } // the standoff breathes
    const st = this.app.state.settings, vid = scene && tl.clip;
    if (vid) { if (this.paused && !vid.paused) vid.pause(); else if (!this.paused && vid.paused && !vid.ended) { const p = vid.play(); if (p && p.catch) p.catch(() => {}); } z = 1; fx = 0.5; fy = 0.5; }
    // The standoff moves behind the menu. It fades out as a turn begins and starts again from the painting afterwards.
    const idle = clip('b_idle', st);
    this.idleA = Math.max(0, Math.min(1, (this.idleA || 0) + (!tl && idle && !this.paused ? 0.05 : -0.12)));
    if (idle) { if (!tl && idle.paused && !this.paused) { if (idle.ended || idle.duration - idle.currentTime < 0.6 || this.idleA === 0) startClip(idle, 0, 1); else { const p = idle.play(); if (p && p.catch) p.catch(() => {}); } } else if ((tl && this.idleA === 0 && !idle.paused) || (this.paused && !idle.paused)) idle.pause(); }
    const tail = idle && this.idleA > 0 ? Math.min(1, (idle.duration - idle.currentTime) / 0.5) : 0; // the last half second dissolves back to the painting, then it loops
    if (!tl && idle && idle.duration - idle.currentTime < 0.04) startClip(idle, 0, 1);
    const still = art(scene && !vid ? scene : 'b_idle');
    const draw = (im, iw, ih, dx, alpha, jit) => { const k = Math.max(W / iw, H / ih) * z, w = iw * k, h = ih * k; ctx.globalAlpha = alpha; ctx.drawImage(im, -(w - W) * fx + dx + (jit ? (Math.random() - 0.5) * sh * 2 : 0), -(h - H) * fy + (jit ? (Math.random() - 0.5) * sh : 0), w, h); ctx.globalAlpha = 1; };
    const paint = (dx, alpha) => { if (ready(still)) draw(still, still.naturalWidth, still.naturalHeight, dx, alpha, true); };
    paint(0, 1);
    if (!scene && idle && this.idleA > 0 && tail > 0 && idle.videoWidth) draw(idle, idle.videoWidth, idle.videoHeight, 0, this.idleA * tail, false);
    if (vid && vid.videoWidth) draw(vid, vid.videoWidth, vid.videoHeight, 0, Math.min(1, since / 120, Math.max(0, (vid.duration - vid.currentTime) / 0.35)), true); // ends by dissolving to the standoff
    if (scene && !vid && since < 190 && calm) { const p = 1 - since / 190, dir = tl.a.dir; for (let i = 1; i <= 5; i++) paint(-dir * p * W * 0.03 * i, 0.22 * p); } // the cut lands with a smear in the direction of the blow
    const meta = scene && !vid && SCENES[scene];
    if (meta) {
      const gx = W * meta.at[0], gy = H * meta.at[1];
      ctx.globalCompositeOperation = 'lighter';
      if (meta.light === 'fire') { const a = 0.13 + 0.06 * Math.sin(now * 0.021) + 0.04 * Math.sin(now * 0.047), g = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.5); g.addColorStop(0, `rgba(255,150,60,${a})`); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); } // firelight flickers
      else if (!quiet) { const pulse = Math.max(0, 1 - Math.abs(since - 70) / 70) + 0.6 * Math.max(0, 1 - Math.abs(since - 300) / 90); if (pulse > 0) { const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.7); g.addColorStop(0, `rgba(235,240,255,${0.42 * pulse})`); g.addColorStop(1, 'rgba(200,215,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); } } // two beats of lightning
      ctx.globalCompositeOperation = 'source-over';
      if (since < 260 && calm) { const p = since / 260, r = rngOf(tl.cutAt | 0 + 3), R = Math.hypot(W, H); ctx.fillStyle = `rgba(11,10,9,${0.85 * (1 - p)})`; for (let i = 0; i < 18; i++) { const a = r() * Math.PI * 2, w = 0.008 + r() * 0.02, r0 = H * (0.42 + r() * 0.2 + p * 0.3); ctx.beginPath(); ctx.moveTo(gx + Math.cos(a) * r0, gy + Math.sin(a) * r0); ctx.lineTo(gx + Math.cos(a - w) * R, gy + Math.sin(a - w) * R); ctx.lineTo(gx + Math.cos(a + w) * R, gy + Math.sin(a + w) * R); ctx.fill(); } } // ink speed lines off the point of contact
    }
    if (!tl && calm && !this.app.state.settings.lowFx) { ctx.fillStyle = '#F3E3DC'; for (let i = 0; i < 9; i++) { const q = (now * 0.00004 * (1 + (i % 3) * 0.3) + i * 0.137) % 1, side = i % 2 ? 0.9 : 0.06, x = W * (side + (i % 2 ? -1 : 1) * q * 0.3 + Math.sin(now * 0.001 + i) * 0.012), y = H * (0.36 + q * 0.42); ctx.globalAlpha = 0.75 * Math.sin(q * Math.PI); ctx.save(); ctx.translate(x, y); ctx.rotate(now * 0.002 + i); ctx.beginPath(); ctx.ellipse(0, 0, 3.2 * u + 1, 1.6 * u + 0.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); } ctx.globalAlpha = 1; } // blossom drifting off the trees
    ctx.restore();
    if (tl && !scene) { const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.75), a = Math.min(0.55, tl.t / 500 * 0.55); v.addColorStop(0, 'rgba(11,10,9,0)'); v.addColorStop(1, `rgba(11,10,9,${a})`); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H); }
    if (this.flashFrame) { const f = this.flashFrame; ctx.globalAlpha = 1 - f.t / f.ms; ctx.fillStyle = '#0B0A09'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const f of this.floats) { const q = f.t / 1300, size = Math.max(13, (f.big ? 46 : f.gold ? 20 : 34) * u), y = f.y - ease.out(Math.min(1, q * 2)) * H * 0.05; ctx.globalAlpha = q < 0.75 ? Math.min(1, q * 10) : 1 - (q - 0.75) / 0.25; ctx.font = `${f.gold ? 'italic 400' : '700'} ${size}px Georgia, "Times New Roman", serif`; ctx.lineWidth = size * 0.2; ctx.strokeStyle = '#0B0A09'; ctx.strokeText(f.str, f.x, y); ctx.fillStyle = f.gold ? '#E7C973' : '#F6EEDB'; ctx.fillText(f.str, f.x, y); }
    ctx.globalAlpha = 1;
  }
  draw() {
    const ctx = this.ctx; if (!this.W) return;
    if (this.painted) return this.drawPainted();
    const W = this.W, H = this.H, A = this.ah, now = this.clock, calm = this.calm ? 0 : 1, gy = this.gy;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(0, 0, W, H, 26) : ctx.rect(0, 0, W, H); ctx.clip();
    const sky = ctx.createLinearGradient(0, 0, W, 0); sky.addColorStop(0, '#C6CAE8'); sky.addColorStop(0.5, '#EFE6D8'); sky.addColorStop(1, '#F3C6A6'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const fade = ctx.createLinearGradient(0, H * 0.5, 0, H); fade.addColorStop(0, 'rgba(251,246,234,0)'); fade.addColorStop(1, 'rgba(251,246,234,.9)'); ctx.fillStyle = fade; ctx.fillRect(0, 0, W, H);
    // camera: everything on the battlefield moves with it; the HUD is ordinary page layout above and below
    const sway = Math.sin(now * 0.0005) * 3 * calm, cx = W * this.cam.fx, cy = gy - A * 0.4, sh = this.shake.px;
    ctx.translate(cx + (Math.random() - 0.5) * sh * 2, cy + (Math.random() - 0.5) * sh); ctx.scale(this.cam.z, this.cam.z); ctx.translate(-cx + sway, -cy);
    const lw = Math.max(W * 1.2, H * 1.9), pw = this.pw;
    drawLayer(ctx, 'arena1', W / 2 - sway * 0.6, H * 0.42, lw);
    drawLayer(ctx, 'arena2', W / 2 - sway * 0.3, H * 0.63, lw * 0.98);
    drawLayer(ctx, 'arena3', W / 2, H * 0.9, pw);
    for (let i = 0; i < (this.app.state.settings.lowFx ? 0 : 7); i++) { const p = (now * 0.00012 * (1 + i * 0.13) + i * 0.37) % 1; ctx.globalAlpha = (1 - p) * 0.8; ctx.fillStyle = i % 2 ? '#F2A24A' : '#E2674A'; ctx.beginPath(); ctx.arc(W * (0.6 + ((i * 0.071) % 0.38)) + Math.sin(p * 8 + i) * 8, H * (0.7 - p * 0.6), 2.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (calm && (now % 5200) < 140) { ctx.strokeStyle = 'rgba(255,248,200,.9)'; ctx.lineWidth = 2.5; ctx.beginPath(); const x0 = W * 0.16; ctx.moveTo(x0, 0); ctx.lineTo(x0 + 10, H * 0.14); ctx.lineTo(x0 - 6, H * 0.2); ctx.lineTo(x0 + 8, H * 0.34); ctx.stroke(); }
    if (this.dark.a > 0.01) { ctx.fillStyle = `rgba(20,18,30,${this.dark.a})`; ctx.fillRect(-W, -H, W * 3, H * 3); }
    for (const g of this.ghosts) this.sprite(ctx, g.id, g.pose, g.x, gy + g.y, A, { flip: g.flip, alpha: 0.5 * (1 - g.t / 380), tint: g.id === 'panther' ? '#BFD8FF' : '#FFC38A' });
    const order = this.tl ? [this.tl.d, this.tl.a] : [this.actors.panther, this.actors.oni];
    for (const a of order) {
      const x = this.x(a), air = -(a.oy - a.lift), breathe = 1 + Math.sin(now * 0.004 + (a.dir > 0 ? 0 : 2)) * 0.014 * calm * (a.pose || a.cyc ? 0 : 1);
      if (a.decoy) { this.sprite(ctx, a.id, a.decoy.pose, a.decoy.x, gy, A, { alpha: 0.75 + 0.15 * Math.sin(now * 0.03), tint: null }); this.sprite(ctx, a.id, a.decoy.pose, a.decoy.x, gy, A, { alpha: 0.25 + 0.15 * Math.sin(now * 0.03), tint: '#BFD8FF' }); }
      ctx.fillStyle = 'rgba(59,42,32,.18)'; ctx.globalAlpha = a.alpha; ctx.beginPath(); const sq = Math.max(0.35, 1 - air / (A * 1.6)); ctx.ellipse(x, gy + 2, A * 0.3 * sq, A * 0.05 * sq, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      const sil = now < a.silUntil && Math.floor(now / 60) % 2 === 0;
      this.sprite(ctx, a.id, this.poseOf(a), x, gy + a.oy - a.lift, A, { flip: a.flip, sx: a.sx, sy: a.sy * breathe, tilt: a.tilt, alpha: a.alpha, tint: sil ? IVORY : null });
      if (a.aura) { const im = art('fx'); if (ready(im)) for (let i = 0; i < 2; i++) { ctx.save(); ctx.translate(x, gy - A * 0.5); ctx.scale(i ? -1 : 1, 1); ctx.globalAlpha = 0.8; const s = A * (1.5 + 0.06 * Math.sin(now * 0.01 + i)); ctx.drawImage(im, a.aura[0] * 200, a.aura[1] * 200, 200, 200, -s / 2 + Math.sin(now * 0.008 + i * 2) * A * 0.12, -s / 2, s, s); ctx.restore(); } ctx.globalAlpha = 1; }
    }
    if (this.beam) { const b = this.beam, im = art('fx'), p = b.t / b.ms, grow = Math.min(1, p * 3.2), x0 = this.x(b.a) + b.a.dir * A * 0.35, x1 = this.x(b.d), len = Math.abs(x1 - x0) * grow + A * 0.4, hh = A * (0.75 + 0.08 * Math.sin(now * 0.05));
      if (ready(im)) { ctx.save(); ctx.translate(x0, gy - A * 0.62); ctx.scale(b.a.dir < 0 ? 1 : -1, 1); ctx.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : 1; ctx.drawImage(im, b.cell[0] * 200, b.cell[1] * 200, 200, 200, -len, -hh / 2, len, hh); ctx.restore(); ctx.globalAlpha = 1; } }
    for (const f of this.fx) { const q = f.t / f.ms, k = 0.6 + 0.5 * ease.out(Math.min(1, q * 2.4)); let x = f.follow ? this.x(f.follow) + f.fdx : f.x, y = f.follow ? gy + f.follow.oy + f.fdy : f.y; if (f.sway) x += Math.sin(now * 0.004) * A * 0.08; if (f.rise) y -= q * A * 0.3;
      ctx.globalAlpha = q < 0.65 ? 1 : 1 - (q - 0.65) / 0.35; if (f.flip) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); drawCell(ctx, f.sheet, f.px, f.cell[0], f.cell[1], 0, 0, f.size * k); ctx.restore(); } else drawCell(ctx, f.sheet, f.px, f.cell[0], f.cell[1], x, y, f.size * k); }
    ctx.globalAlpha = 1;
    drawLayer(ctx, 'arena4', W / 2, H + pw * 0.03, pw * 1.05, 0.95);
    if (this.flashFrame) this.drawImpact(ctx, this.flashFrame);
    this.fxp.draw(ctx);
    ctx.restore();
  }
  // Impact frames take over the whole battlefield for a few hundredths of a second.
  drawImpact(ctx, f) {
    const W = this.W, H = this.H, A = this.ah, t = f.target;
    const lines = (color, n) => { const r = rngOf(f.seed), cx = t ? this.x(t) : W / 2, cy = this.gy - A * 0.5, R = Math.hypot(W, H); ctx.fillStyle = color; for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, w = 0.012 + r() * 0.03, r0 = A * (0.8 + r() * 0.5); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R); ctx.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R); ctx.fill(); } };
    const still = (name, fx, zoom) => { const im = art(name); if (!ready(im)) return; const k = Math.max(H / im.naturalHeight, W / im.naturalWidth) * zoom, w = im.naturalWidth * k, h = im.naturalHeight * k; ctx.drawImage(im, -(w - W) * fx, -(h - H) / 2, w, h); };
    ctx.save(); ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (f.type === 'electric') { ctx.fillStyle = BLACK; ctx.fillRect(0, 0, W, H); const r = rngOf(f.seed); ctx.strokeStyle = IVORY; ctx.lineJoin = 'miter';
      for (let i = 0; i < 4; i++) { let x = (t ? this.x(t) : W / 2) + (r() - 0.5) * A * 1.6, y = -10; ctx.lineWidth = 2 + r() * 5; ctx.beginPath(); ctx.moveTo(x, y); while (y < H) { y += 26 + r() * 40; x += (r() - 0.5) * 60; ctx.lineTo(x, y); } ctx.stroke(); }
      lines(IVORY, 10); if (t) this.sprite(ctx, t.id, this.poseOf(t), this.x(t), this.gy + t.oy - t.lift, A, { flip: t.flip, tint: IVORY }); }
    else if (f.type === 'fire') { ctx.fillStyle = ORANGE; ctx.fillRect(0, 0, W, H); lines(CRIMSON, 22); if (t) this.sprite(ctx, t.id, this.poseOf(t), this.x(t), this.gy + t.oy - t.lift, A, { flip: t.flip, tint: BLACK }); }
    else if (f.type === 'heavy') { ctx.fillStyle = IVORY; ctx.fillRect(0, 0, W, H); still('s_eye', 0.5, 1.2); }
    else if (f.type === 'critical') { ctx.fillStyle = IVORY; ctx.fillRect(0, 0, W, H); lines(BLACK, 26); for (const id in this.actors) { const a = this.actors[id]; this.sprite(ctx, id, this.poseOf(a), this.x(a), this.gy + a.oy - a.lift, A, { flip: a.flip, tint: BLACK }); } }
    else { ctx.fillStyle = BLACK; ctx.fillRect(0, 0, W, H); still('s_mono', 0.5, 1.25); }
    ctx.restore();
  }
}
