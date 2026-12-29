import { SPRITES } from './sprites.js';
// Drawing helpers shared by the puzzle and the homestead: tile artwork, tweens, particles.
// TEMPORARY ART: tiles, buildings and scenery are drawn in code as stand-ins for
// illustrated production assets. Panther and Oni are MKYŌ's own illustrations.
import { TILES, COLORS } from './config.js';

export const INK = COLORS.ink;

// ---------- easing + tweens ------------------------------------------------
export const ease = {
  linear: t => t,
  out: t => 1 - Math.pow(1 - t, 3),
  inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  in: t => t * t,
  back: t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  spring: t => 1 - Math.cos(t * Math.PI * 3.2) * Math.exp(-t * 5.5),
};

export class Tweens {
  constructor() { this.list = []; }
  to(obj, props, ms, fn = ease.out, delay = 0) {
    return new Promise(resolve => {
      this.list.push({ obj, props, from: null, ms: Math.max(1, ms), fn, delay, t: 0, resolve });
    });
  }
  wait(ms) { return this.to({}, {}, ms, ease.linear); }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const tw = this.list[i];
      if (tw.delay > 0) { tw.delay -= dt; continue; }
      if (!tw.from) { tw.from = {}; for (const k in tw.props) tw.from[k] = tw.obj[k]; }
      tw.t += dt;
      const p = Math.min(1, tw.t / tw.ms), e = tw.fn(p);
      for (const k in tw.props) tw.obj[k] = tw.from[k] + (tw.props[k] - tw.from[k]) * e;
      if (p >= 1) { for (const k in tw.props) tw.obj[k] = tw.props[k]; this.list.splice(i, 1); tw.resolve(); }
    }
  }
  clear() { for (const tw of this.list) tw.resolve(); this.list.length = 0; }
}

// ---------- particles ------------------------------------------------------
export class Particles {
  constructor() { this.list = []; }
  burst(x, y, color, n = 8, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4, s = 0.16 * power;
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 320, color, size: 5 });
    }
  }
  text(x, y, str, color = COLORS.paper, size = 18) {
    this.list.push({ x, y, vx: 0, vy: -0.05, life: 0, max: 900, color, size, str });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (!p.str) { p.vx *= 0.94; p.vy *= 0.94; }
      if (p.life >= p.max) this.list.splice(i, 1);
    }
  }
  draw(ctx) {
    for (const p of this.list) {
      const k = 1 - p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      if (p.str) {
        ctx.font = `700 ${p.size}px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif`;
        ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = '#fff';
        ctx.strokeText(p.str, p.x, p.y); ctx.fillStyle = p.color; ctx.fillText(p.str, p.x, p.y);
      } else {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * k * 0.5 + 0.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

// ---------- tile artwork ---------------------------------------------------
const P = {
  storm: s => { const pts = [[0.2, -0.95], [-0.6, 0.12], [-0.1, 0.12], [-0.32, 0.95], [0.62, -0.22], [0.12, -0.22], [0.5, -0.95]]; const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x * s, y * s) : p.moveTo(x * s, y * s))); p.closePath(); return p; },
  ember: s => new Path2D(`M ${0.05 * s} ${-0.95 * s} C ${0.2 * s} ${-0.5 * s} ${0.8 * s} ${-0.25 * s} ${0.7 * s} ${0.3 * s} C ${0.62 * s} ${0.75 * s} ${0.25 * s} ${0.95 * s} 0 ${0.95 * s} C ${-0.4 * s} ${0.95 * s} ${-0.75 * s} ${0.65 * s} ${-0.7 * s} ${0.2 * s} C ${-0.67 * s} ${-0.1 * s} ${-0.45 * s} ${-0.25 * s} ${-0.4 * s} ${-0.5 * s} C ${-0.2 * s} ${-0.4 * s} ${-0.15 * s} ${-0.2 * s} ${-0.1 * s} ${-0.05 * s} C 0 ${-0.35 * s} ${0.1 * s} ${-0.6 * s} ${0.05 * s} ${-0.95 * s} Z`),
  water: s => new Path2D(`M 0 ${-0.95 * s} C ${0.3 * s} ${-0.4 * s} ${0.75 * s} 0 ${0.75 * s} ${0.35 * s} C ${0.75 * s} ${0.72 * s} ${0.42 * s} ${0.95 * s} 0 ${0.95 * s} C ${-0.42 * s} ${0.95 * s} ${-0.75 * s} ${0.72 * s} ${-0.75 * s} ${0.35 * s} C ${-0.75 * s} 0 ${-0.3 * s} ${-0.4 * s} 0 ${-0.95 * s} Z`),
  leaf: s => new Path2D(`M 0 ${0.92 * s} C ${-0.95 * s} ${0.6 * s} ${-0.98 * s} ${-0.3 * s} ${-0.62 * s} ${-0.9 * s} C ${-0.1 * s} ${-0.5 * s} ${0.05 * s} ${0.2 * s} 0 ${0.92 * s} Z M 0 ${0.92 * s} C ${0.05 * s} ${0.3 * s} ${0.28 * s} ${-0.3 * s} ${0.8 * s} ${-0.55 * s} C ${0.98 * s} 0 ${0.78 * s} ${0.7 * s} 0 ${0.92 * s} Z`),
  crystal: s => { const pts = [[0, -0.95], [0.72, -0.4], [0.56, 0.5], [0, 0.95], [-0.56, 0.5], [-0.72, -0.4]]; const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x * s, y * s) : p.moveTo(x * s, y * s))); p.closePath(); return p; },
  seed: s => { const p = new Path2D(); p.ellipse(0, 0.28 * s, 0.68 * s, 0.62 * s, 0, 0, Math.PI * 2); return p; },
};

function detail(ctx, type, s) {
  ctx.strokeStyle = INK; ctx.lineWidth = s * 0.07; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (type === 'crystal') {
    ctx.beginPath(); ctx.moveTo(-0.72 * s, -0.4 * s); ctx.lineTo(0, -0.1 * s); ctx.lineTo(0.72 * s, -0.4 * s); ctx.moveTo(0, -0.1 * s); ctx.lineTo(0, 0.95 * s); ctx.stroke();
  } else if (type === 'leaf') {
    ctx.beginPath(); ctx.moveTo(-0.08 * s, 0.6 * s); ctx.quadraticCurveTo(-0.35 * s, 0, -0.5 * s, -0.5 * s); ctx.moveTo(0.12 * s, 0.6 * s); ctx.quadraticCurveTo(0.4 * s, 0.15 * s, 0.66 * s, -0.25 * s); ctx.stroke();
  } else if (type === 'seed') {
    ctx.beginPath(); ctx.moveTo(0, -0.3 * s); ctx.quadraticCurveTo(-0.02 * s, -0.55 * s, 0.05 * s, -0.62 * s); ctx.stroke();
    ctx.fillStyle = TILES.leaf.color; ctx.lineWidth = s * 0.07;
    for (const dir of [-1, 1]) { ctx.beginPath(); ctx.ellipse(0.05 * s + dir * 0.26 * s, -0.74 * s, 0.26 * s, 0.14 * s, dir * -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  } else if (type === 'ember') {
    ctx.fillStyle = '#FFD23F'; ctx.beginPath(); ctx.ellipse(0, 0.42 * s, 0.26 * s, 0.34 * s, 0, 0, Math.PI * 2); ctx.fill();
  } else if (type === 'water') {
    ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(-0.12 * s, 0.34 * s, 0.4 * s, Math.PI * 0.75, Math.PI * 1.2); ctx.stroke();
  } else if (type === 'storm') {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = s * 0.06; ctx.beginPath(); ctx.moveTo(0.22 * s, -0.7 * s); ctx.lineTo(-0.28 * s, -0.02 * s); ctx.stroke();
  }
}

function drawTileShape(ctx, type, s) {
  const path = P[type](s), def = TILES[type];
  // flat ink-and-colour print: one fill, one outline, no shading
  ctx.fillStyle = def.color; ctx.fill(path);
  ctx.strokeStyle = INK; ctx.lineWidth = s * 0.1; ctx.lineJoin = 'round'; ctx.stroke(path);
  detail(ctx, type, s);
}

// One pre-drawn sprite per tile type, so the board only blits images each frame.
// Painted art is loaded once and shared.
const CACHE = {};
export function art(name) { let im = CACHE[name]; if (!im) { im = CACHE[name] = new Image(); im.onerror = () => { (window.__artFails = window.__artFails || []).push(name); console.warn('[art] missing image: assets/' + name + '.webp'); }; im.src = 'assets/' + name + '.webp'; } return im; }
export const ready = im => im && im.complete && im.naturalWidth > 0;
const TCELL = 168, TORDER = ['storm', 'ember', 'water', 'leaf', 'crystal', 'seed'];
function paintTile(ctx, type, px, row = 0) {
  const im = art('tiles'), i = TORDER.indexOf(type);
  if (ready(im) && i >= 0) { ctx.drawImage(im, i * TCELL, row * TCELL, TCELL, TCELL, -px * 0.44, -px * 0.44, px * 0.88, px * 0.88); return true; }
  drawTileShape(ctx, type, px * 0.36); return false;
}
export function drawBurst(ctx, type, size) { const im = art('tiles'), i = TORDER.indexOf(type); if (ready(im) && i >= 0) ctx.drawImage(im, i * TCELL, TCELL, TCELL, TCELL, -size / 2, -size / 2, size, size); }
function whenTiles(fn) { const im = art('tiles'); if (!ready(im)) im.addEventListener('load', fn, { once: true }); }

export function makeTileSprites(px) {
  const out = {};
  const fill = () => { for (const type in P) { const c = out[type], ctx = c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.translate(px / 2, px / 2); paintTile(ctx, type, px); } };
  for (const type in P) { const c = document.createElement('canvas'); c.width = c.height = Math.ceil(px); out[type] = c; }
  fill(); whenTiles(fill);
  return out;
}

export function tileIcon(type, px = 28) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = document.createElement('canvas'); c.width = c.height = px * dpr; c.style.width = c.style.height = px + 'px';
  const fill = () => { const ctx = c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.translate(c.width / 2, c.height / 2); paintTile(ctx, type, c.width * 1.1); };
  fill(); whenTiles(fill);
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', TILES[type].name);
  return c;
}

// A strip of painted scenery, bottom edge at `base`, scaled to `width`, centred on cx.
export function drawLayer(ctx, name, cx, base, width, alpha = 1) {
  const im = art(name); if (!ready(im)) return;
  const h = width * im.naturalHeight / im.naturalWidth;
  ctx.globalAlpha = alpha; ctx.drawImage(im, cx - width / 2, base - h, width, h); ctx.globalAlpha = 1;
}
// One frame from a square-cell atlas.
export function drawCell(ctx, name, cell, col, row, x, y, size, anchorBottom = false) {
  const im = art(name); if (!ready(im)) return;
  ctx.drawImage(im, col * cell, row * cell, cell, cell, x - size / 2, anchorBottom ? y - size : y - size / 2, size, size);
}

// Marks drawn on top of a special tile. t = time in ms.
export function drawSpecial(ctx, special, s, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.006);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (special === 'lineH' || special === 'lineV') {
    ctx.save(); if (special === 'lineV') ctx.rotate(Math.PI / 2);
    for (const dir of [-1, 1]) {
      const x = dir * (s * 0.92 + pulse * s * 0.12);
      ctx.beginPath(); ctx.moveTo(x - dir * s * 0.22, -s * 0.26); ctx.lineTo(x, 0); ctx.lineTo(x - dir * s * 0.22, s * 0.26);
      ctx.strokeStyle = INK; ctx.lineWidth = s * 0.24; ctx.stroke(); ctx.strokeStyle = COLORS.paper; ctx.lineWidth = s * 0.11; ctx.stroke();
    }
    ctx.restore();
  } else if (special === 'burst') {
    ctx.beginPath(); ctx.arc(0, 0, s * (1.08 + pulse * 0.08), 0, Math.PI * 2);
    ctx.strokeStyle = INK; ctx.lineWidth = s * 0.2; ctx.stroke();
    ctx.setLineDash([s * 0.3, s * 0.22]); ctx.lineDashOffset = -t * 0.02; ctx.strokeStyle = COLORS.paper; ctx.lineWidth = s * 0.09; ctx.stroke(); ctx.setLineDash([]);
  } else if (special === 'spirit') {
    ctx.fillStyle = COLORS.paper; ctx.strokeStyle = INK; ctx.lineWidth = s * 0.07;
    for (const dir of [-1, 1]) { ctx.beginPath(); ctx.ellipse(dir * s * 0.24, s * 0.12 + Math.sin(t * 0.005) * s * 0.03, s * 0.15, s * 0.19, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(dir * s * 0.24, s * 0.16, s * 0.07, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = COLORS.paper; }
  } else if (special === 'core') {
    ctx.save(); ctx.rotate(t * 0.0016);
    ctx.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? s * 0.62 : s * 1.12; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fillStyle = INK; ctx.fill(); ctx.strokeStyle = COLORS.ochre; ctx.lineWidth = s * 0.09; ctx.stroke();
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, s * 0.3 + pulse * s * 0.06, 0, Math.PI * 2); ctx.fillStyle = COLORS.ochre; ctx.fill();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// A character illustration with squash, tilt and bob. anchor = feet.
// Each clip is a list of [sheet, frame, ms]. `hold` keeps the last frame; `loop` repeats; otherwise it falls back to `rest`.
const seq = (sheet, ms) => [0, 1, 2, 3].map((f, i) => [sheet, f, Array.isArray(ms) ? ms[i] : ms]);
export const CLIPS = {
  idle: { f: [['atk', 0, 1e9]] },
  front: { f: [['react', 0, 1e9]] },
  run: { f: seq('run', 85), loop: true },
  jump: { f: seq('jump', [80, 110, 170, 130]) },
  harvest: { f: seq('radish', [170, 190, 200, 650]) },
  attack: { f: seq('atk', [110, 170, 280, 220]) },
  ult: { f: seq('ult', [150, 230, 560, 800]) },
  hit: { f: [['emote', 0, 480]] },
  shock: { f: [['react', 2, 520]] },
  pump: { f: [['emote', 1, 620]] },
  smug: { f: [['react', 0, 900]] },
  laugh: { f: [['react', 1, 900]] },
  angry: { f: [['react', 3, 800]] },
  cheer: { f: [['emote', 2, 1e9]] },
  defeat: { f: [['emote', 3, 1e9]] },
  sooty: { f: [['ult', 3, 1e9]] },
};
const LOCKS = { attack: 1, ult: 1, harvest: 1 };
export function playClip(a, name, rest) {
  if (rest) a.rest = rest;
  // a strike or a harvest plays through; small reactions wait their turn
  if (LOCKS[a.clip] && !LOCKS[name] && !rest) { const c = CLIPS[a.clip]; if (performance.now() - a.clipAt < c.f.reduce((n, f) => n + f[2], 0)) return; }
  a.clip = name; a.clipAt = performance.now(); if (rest) a.rest = rest; }
function frameOf(a, now) {
  let c = CLIPS[a.clip] || CLIPS[a.rest || 'idle'], t = now - (a.clipAt || 0);
  const total = c.f.reduce((n, f) => n + f[2], 0);
  if (c.loop) t %= total;
  else if (t >= total) { a.clip = a.rest || 'idle'; c = CLIPS[a.clip]; t = 0; }
  for (const f of c.f) { if (t < f[2]) return f; t -= f[2]; }
  return c.f[c.f.length - 1];
}
// a.h is the on-screen height of the character's standing body; every frame shares that scale and the same ground line.
export function drawActor(ctx, atlas, who, a, now = performance.now()) {
  if (!atlas || !atlas.complete || !atlas.naturalWidth) return;
  const meta = SPRITES[who], [sheet, idx] = frameOf(a, now), fr = meta.frames[sheet][idx], k = a.h / meta.ref;
  ctx.save();
  ctx.translate(a.x + (a.shake || 0), a.y - (a.lift || 0));
  ctx.rotate(a.tilt || 0);
  ctx.scale((a.flip ? -1 : 1) * (a.sx || 1), a.sy || 1);
  ctx.globalAlpha = a.alpha == null ? 1 : a.alpha;
  ctx.drawImage(atlas, fr.x, fr.y, fr.w, fr.h, -fr.ax * k, -fr.by * k, fr.w * k, fr.h * k);
  ctx.restore();
  ctx.globalAlpha = 1;
}

// One named frame, no clip state. Used by the cinematics.
export function drawFrame(ctx, atlas, who, sheet, idx, x, y, h, flip = false, alpha = 1) {
  if (!ready(atlas)) return;
  const meta = SPRITES[who], fr = meta.frames[sheet][idx], k = h / meta.ref;
  ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -1 : 1, 1); ctx.globalAlpha = alpha;
  ctx.drawImage(atlas, fr.x, fr.y, fr.w, fr.h, -fr.ax * k, -fr.by * k, fr.w * k, fr.h * k);
  ctx.restore(); ctx.globalAlpha = 1;
}

export function speech(ctx, x, y, str, maxW = 170) {
  ctx.font = '600 13px "Fredoka", "Arial Rounded MT Bold", Arial, sans-serif';
  const w = Math.min(maxW, ctx.measureText(str).width + 22);
  roundRect(ctx, x - w / 2, y - 30, w, 26, 13); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, x, y - 16.5, maxW - 14);
  ctx.textBaseline = 'alphabetic';
}
