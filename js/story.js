// CHAPTER ONE — The Day the Sky Fell Apart. Eight panels.
// Words: the owner's script, unchanged. Pictures: put together here from the owner's art, because no panel has been painted yet:
//   the title painting (splash.webp) for the sky, islands, Spirit Tree and bridge; the four racers' own animation sheets; the Spirit Rush FX sheets.
// Not shown because there is no art for it: the little blue bird, Pan Pan's blueprint, Oni's rock, Kuku's umbrella and spoon.
import { art, ready } from './art.js';
import { drawRacerCell } from './racers.js';

export const STORY_SCENES = [
  { id: 'above', title: 'Somewhere above the clouds', alt: 'Sunrise over floating islands. Kuku drifts past asleep on a cloud.', narration: ['High above the clouds, where yesterday meets tomorrow, there was a little world called the Inbetween.'] },
  { id: 'four', title: 'Four little spirits', alt: 'Pan Pan, Oni, Saint and Kuku on the red bridge.', narration: ['Four little spirits were trusted to look after it.', 'Nobody remembers who made that decision.'] },
  { id: 'fruit', title: 'Once every hundred years', alt: 'A golden fruit glows in front of the Spirit Tree.', narration: ['Once every hundred years, the Spirit Tree grew a golden fruit.', 'One bite could change the way you saw everything.'] },
  { id: 'keepers', title: 'Finders keepers', alt: 'Pan Pan and Oni race for the tree. Saint already has the fruit.', narration: ['Pan Pan had a plan.', 'Oni had a better plan.', 'Saint had already stolen it.'] },
  { id: 'discussion', title: 'A small disagreement', alt: 'Lightning, fire, wind and water all collide.', narration: ['What followed was a perfectly reasonable discussion between friends.'] },
  { id: 'oops', title: 'Oops.', alt: 'An explosion. All four are thrown backwards and the fruit flies away.', narration: ['They accidentally destroyed the Spirit World.'] },
  { id: 'clouds', title: 'Behind the clouds', alt: 'A grey sky. Kuku turns a broken crystal and a beam of sunlight comes through.', narration: ['For the first time, the morning sun disappeared.', 'Or so they thought.'] },
  { id: 'home', title: 'A different way home', alt: 'All four sprint across the bridge, Saint a little ahead.', buttonLabel: 'Begin Your Adventure', narration: ['The world was in pieces.', 'Luckily, pieces can be put back together.', 'They just needed to look at them a little differently.'] },
];

// pieces of the title painting, as [x, y, w, h] in its own pixels (941 x 1672)
const SKY = [90, 335, 420, 280], TREE = [470, 345, 450, 300], FOUR = [0, 610, 941, 627], BRIDGE = [60, 1430, 820, 230];
const W = 720, H = 480;
const cover = (ctx, im, [sx, sy, sw, sh], x, y, w, h) => { const k = Math.max(w / sw, h / sh), cw = w / k, ch = h / k; ctx.drawImage(im, sx + (sw - cw) / 2, sy + (sh - ch) / 2, cw, ch, x, y, w, h); };
const fx = (ctx, name, frame, x, y, size, alpha = 1) => { const im = art('fx_' + name); if (!ready(im)) return; ctx.globalAlpha = alpha; ctx.drawImage(im, (frame % 4) * 256, Math.floor(frame / 4) * 256, 256, 256, x - size / 2, y - size / 2, size, size); ctx.globalAlpha = 1; };
const who = (ctx, id, key, frame, x, footY, body) => drawRacerCell(ctx, art, ready, id, key, frame, x, footY, body);
const SCENES = {
  above(ctx, t, bg, calm) { const z = calm ? 1 : 1 + 0.03 * Math.sin(t * 0.25); ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); cover(ctx, bg, SKY, -W / 2, -H / 2, W, H); ctx.restore();
    const x = calm ? W * 0.6 : ((t * 22 + 420) % (W + 260)) - 130, y = H * 0.62 + (calm ? 0 : Math.sin(t * 1.3) * 6); fx(ctx, 'cloud', 4 + Math.floor(t * 6) % 8, x, y + 40, 250); who(ctx, 'kuku', 'slide', 5, x, y + 30, 120); fx(ctx, 'sleep', 4 + Math.floor(t * 6) % 8, x + 56, y - 76, 90, 0.9); },
  four(ctx, t, bg, calm) { const z = calm ? 1.04 : 1.04 + 0.03 * Math.sin(t * 0.3); ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); cover(ctx, bg, FOUR, -W / 2, -H / 2, W, H); ctx.restore(); },
  fruit(ctx, t, bg, calm) { cover(ctx, bg, TREE, 0, 0, W, H); const g = ctx.createRadialGradient(W / 2, H * 0.5, 10, W / 2, H * 0.5, 260); g.addColorStop(0, 'rgba(255,236,170,.75)'); g.addColorStop(1, 'rgba(255,236,170,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (!calm) { ctx.save(); ctx.translate(W / 2, H * 0.5); ctx.rotate(t * 0.15); ctx.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-22, -420); ctx.lineTo(22, -420); ctx.closePath(); ctx.fill(); } ctx.restore(); } // light through the crystals
    fx(ctx, 'fruit', 4 + Math.floor(t * 8) % 8, W / 2, H * 0.5 + (calm ? 0 : Math.sin(t * 2) * 5), 300); },
  keepers(ctx, t, bg) { cover(ctx, bg, TREE, 0, 0, W, H); ctx.fillStyle = 'rgba(250,240,215,.35)'; ctx.fillRect(0, 0, W, H);
    who(ctx, 'saint', 'extra', Math.floor(t * 6) % 8, W * 0.76, H * 0.5, 170); fx(ctx, 'fruit', 4 + Math.floor(t * 8) % 8, W * 0.9, H * 0.3, 120);
    who(ctx, 'kuku', 'idle', Math.floor(t * 6) % 8, W * 0.1, H * 0.96, 130); who(ctx, 'panther', 'sprint', Math.floor(t * 16) % 8, W * 0.34, H * 0.97, 160); who(ctx, 'oni', 'sprint', Math.floor(t * 16 + 3) % 8, W * 0.55, H * 0.97, 160); },
  discussion(ctx, t, bg, calm) { ctx.fillStyle = '#2B1C2E'; ctx.fillRect(0, 0, W, H); const f = 4 + Math.floor(t * 12) % 8, q = calm ? 1 : Math.min(1, (t % 4.5) / 1.6), pull = 1 - q * 0.45; // four powers close on the middle
    fx(ctx, 'maelstrom', f, W / 2 - 230 * pull, H / 2 - 110 * pull, 290); fx(ctx, 'ultimatefireball', f, W / 2 + 230 * pull, H / 2 - 110 * pull, 290); fx(ctx, 'scarlettempest', f, W / 2 - 230 * pull, H / 2 + 120 * pull, 290); fx(ctx, 'dreamtide', f, W / 2 + 230 * pull, H / 2 + 120 * pull, 290);
    if (!calm && t % 4.5 > 2.2) { const u = (t % 4.5) - 2.2; fx(ctx, 'stun_impact', 8 + Math.min(7, Math.floor(u * 10)), W / 2, H / 2, 260); ctx.save(); ctx.translate(W / 2, H / 2 + 8); ctx.rotate(-0.08); ctx.font = '400 84px Bangers, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 10; ctx.lineJoin = 'round'; ctx.strokeStyle = '#191714'; ctx.strokeText('CRK.', 0, 0); ctx.fillStyle = '#FFF5DF'; ctx.fillText('CRK.', 0, 0); ctx.restore(); } },
  oops(ctx, t, bg, calm) { cover(ctx, bg, SKY, 0, 0, W, H); ctx.fillStyle = 'rgba(255,245,223,.5)'; ctx.fillRect(0, 0, W, H); const f = Math.floor(t * 9), loop = f % 22, ex = 4 + loop % 8;
    fx(ctx, 'vortex', ex, W * 0.3, H * 0.38, 330, 0.85); fx(ctx, 'inferno', ex, W * 0.7, H * 0.36, 330, 0.85); fx(ctx, 'tempest', ex, W * 0.3, H * 0.66, 300, 0.8); fx(ctx, 'wave', ex, W * 0.72, H * 0.66, 300, 0.8);
    const k = calm ? 8 : Math.min(15, loop); who(ctx, 'saint', 'hit', k, W * 0.2, H * 0.98, 150); who(ctx, 'kuku', 'hit', k, W * 0.82, H * 0.98, 150); who(ctx, 'panther', 'knock', Math.min(7, k), W * 0.42, H * 0.98, 150); who(ctx, 'oni', 'knock', Math.min(7, k), W * 0.62, H * 0.98, 150);
    const u = calm ? 0.5 : (t % 2.4) / 2.4; fx(ctx, 'fruit', 5, W * (0.5 + u * 0.5), H * (0.5 - u * 0.55), 110 * (1 - u * 0.5)); }, // and the fruit sails away
  clouds(ctx, t, bg, calm) { cover(ctx, bg, SKY, 0, 0, W, H); ctx.fillStyle = 'rgba(96,100,112,.78)'; ctx.fillRect(0, 0, W, H); const lit = calm ? 1 : Math.max(0, Math.min(1, (t % 7 - 2) / 1.2));
    if (lit > 0) { ctx.save(); ctx.globalAlpha = lit * 0.8; const g = ctx.createLinearGradient(W * 0.72, H * 0.6, 0, H * 0.3); g.addColorStop(0, 'rgba(255,226,140,.95)'); g.addColorStop(1, 'rgba(255,226,140,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(W * 0.74, H * 0.62); ctx.lineTo(0, H * 0.12); ctx.lineTo(0, H); ctx.lineTo(W * 0.3, H); ctx.closePath(); ctx.fill(); ctx.restore(); }
    who(ctx, 'panther', 'stun', Math.floor(t * 4) % 4, W * 0.16, H * 0.97, 150); who(ctx, 'oni', 'stun', Math.floor(t * 4 + 2) % 4, W * 0.37, H * 0.97, 150); who(ctx, 'saint', 'lose', 7, W * 0.57, H * 0.97, 150); who(ctx, 'kuku', 'idle', Math.floor(t * 6) % 8, W * 0.8, H * 0.97, 150);
    fx(ctx, 'pickup_crystal', 8 + (lit > 0 ? 3 + Math.floor(t * 6) % 3 : 2), W * 0.73, H * 0.6, 120); },
  home(ctx, t, bg) { cover(ctx, bg, SKY, 0, 0, W, H * 0.62); cover(ctx, bg, BRIDGE, 0, H * 0.58, W, H * 0.42); const f = Math.floor(t * 14);
    who(ctx, 'kuku', 'run', f % 8, W * 0.14, H * 0.95, 130); who(ctx, 'oni', 'sprint', (f + 3) % 8, W * 0.36, H * 0.95, 150); who(ctx, 'panther', 'sprint', (f + 5) % 8, W * 0.56, H * 0.95, 150); who(ctx, 'saint', 'sprint', (f + 1) % 8, W * 0.84, H * 0.93, 140); },
};

// Draws one panel into its canvas until the canvas leaves the page. calm = reduced motion: one still frame, redrawn until the art has loaded.
export function playScene(canvas, id, calm) {
  const ctx = canvas.getContext('2d'), bg = art('splash'), t0 = performance.now(); canvas.width = W; canvas.height = H;
  const frame = now => { if (!canvas.isConnected) return; const t = (now - t0) / 1000; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); if (ready(bg)) SCENES[id](ctx, calm ? 3 : t, bg, calm); if (!calm || t < 3) requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
}
