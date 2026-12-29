// Sound effects, synthesised in the browser so every sound is original.
// TEMPORARY: stand-ins until recorded sound design and music exist.
let ctx = null;
let enabled = true;
let hapticsOn = true;

export function setSound(on) { enabled = on; }
export function setHaptics(on) { hapticsOn = on; }

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0, attack = 0.005, exact = false } = {}) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime + delay;
  if (!exact) freq *= 1 + (Math.random() - 0.5) * 0.05; // a little pitch variety so repeated sounds do not grate
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, { gain = 0.1, from = 4000, to = 300, delay = 0 } = {}) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass';
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination); src.start(t);
}

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (step) => 392 * Math.pow(2, SCALE[Math.min(step, SCALE.length - 1)] / 12);

export const sfx = {
  tap() { tone(520, 0.06, { type: 'triangle', gain: 0.06 }); },
  swap() { tone(340, 0.09, { type: 'triangle', gain: 0.07, slide: 1.5 }); },
  nope() { tone(180, 0.12, { type: 'square', gain: 0.04, slide: 0.7 }); },
  match(combo) { tone(note(combo - 1), 0.22, { type: 'triangle', gain: 0.11 }); tone(note(combo - 1) * 2, 0.16, { gain: 0.04, delay: 0.03 }); },
  special() { noise(0.28, { gain: 0.12, from: 5200, to: 500 }); tone(880, 0.25, { type: 'sawtooth', gain: 0.05, slide: 0.4 }); },
  zap() { noise(0.2, { gain: 0.14, from: 7000, to: 1800 }); tone(1400, 0.18, { type: 'square', gain: 0.05, slide: 0.3 }); },
  fire() { noise(0.45, { gain: 0.16, from: 900, to: 160 }); tone(140, 0.4, { type: 'sawtooth', gain: 0.06, slide: 0.5 }); },
  reaction() { [0, 2, 4, 6].forEach((s, i) => tone(note(s + 2), 0.18, { type: 'triangle', gain: 0.08, delay: i * 0.05 })); },
  land() { tone(150, 0.07, { type: 'sine', gain: 0.05, slide: 0.6 }); },
  hit() { noise(0.18, { gain: 0.18, from: 600, to: 120 }); tone(90, 0.2, { type: 'square', gain: 0.07, slide: 0.5 }); },
  ready() { tone(660, 0.12, { type: 'triangle', gain: 0.08 }); tone(990, 0.2, { type: 'triangle', gain: 0.08, delay: 0.09 }); },
  plant() { tone(300, 0.1, { type: 'sine', gain: 0.09, slide: 1.6 }); },
  harvest() { tone(620, 0.1, { type: 'triangle', gain: 0.09 }); tone(930, 0.16, { type: 'triangle', gain: 0.08, delay: 0.07 }); },
  build() { noise(0.12, { gain: 0.1, from: 1200, to: 300 }); tone(220, 0.14, { type: 'square', gain: 0.05, delay: 0.1 }); tone(330, 0.2, { type: 'square', gain: 0.05, delay: 0.22 }); },
  coin() { tone(1180, 0.07, { type: 'square', gain: 0.04 }); tone(1570, 0.14, { type: 'square', gain: 0.04, delay: 0.06 }); },
  win() { [0, 2, 4, 5, 7].forEach((s, i) => tone(note(s), 0.3, { type: 'triangle', gain: 0.1, delay: i * 0.1 })); },
  flow(n) { tone(440 * Math.pow(2, Math.min(n, 12) / 12), 0.12, { type: 'triangle', gain: 0.07, exact: true }); },
  gust() { noise(0.5, { gain: 0.1, from: 900, to: 3200 }); tone(520, 0.3, { type: 'sine', gain: 0.05, slide: 1.8 }); },
  crowd() { noise(1.4, { gain: 0.07, from: 700, to: 1800 }); },
  lose() { [5, 3, 1, 0].forEach((s, i) => tone(note(s) / 2, 0.34, { type: 'triangle', gain: 0.09, delay: i * 0.14 })); },
};

export function buzz(ms = 10) {
  if (!hapticsOn || !navigator.vibrate) return;
  try { navigator.vibrate(ms); } catch (e) { /* not supported here */ }
}

// ---------- course music: TEMPORARY. A short synthesised loop per course until real music is licensed or commissioned. ----------
const TUNES = {
  petal: { bpm: 132, root: 392, mel: [0, 4, 7, 9, 7, 4, 2, 4, 0, 4, 7, 12, 9, 7, 4, 2], bass: [0, 0, -5, -3] },
  bamboo: { bpm: 120, root: 330, mel: [0, 3, 5, 7, 10, 7, 5, 3, 0, 5, 7, 12, 10, 7, 5, 3], bass: [0, -2, -5, -2] },
  lantern: { bpm: 140, root: 440, mel: [0, 2, 7, 9, 12, 9, 7, 2, 4, 7, 9, 14, 12, 9, 7, 4], bass: [0, -3, -5, -7] },
  ember: { bpm: 150, root: 294, mel: [0, 3, 7, 3, 10, 7, 3, 0, 5, 8, 12, 8, 10, 7, 3, 0], bass: [0, 0, -4, -2] },
  arena: { bpm: 156, root: 349, mel: [0, 4, 7, 12, 7, 4, 9, 7, 2, 5, 9, 14, 12, 9, 7, 4], bass: [0, 5, -3, -5] },
};
let music = null;
export function stopMusic() { if (music) { clearInterval(music); music = null; } }
export function startMusic(id) {
  stopMusic(); if (!ctx || !enabled) return;
  const T = TUNES[id] || TUNES.petal, beat = 60 / T.bpm / 2; let i = 0, next = ctx.currentTime + 0.08;
  const hz = (root, semis) => root * Math.pow(2, semis / 12);
  music = setInterval(() => {
    if (!ctx || !enabled) return;
    while (next < ctx.currentTime + 0.35) {
      const d = Math.max(0, next - ctx.currentTime);
      tone(hz(T.root, T.mel[i % T.mel.length]), beat * 0.9, { type: 'triangle', gain: 0.028, delay: d, exact: true });
      if (i % 4 === 0) tone(hz(T.root / 2, T.bass[Math.floor(i / 4) % T.bass.length]), beat * 3.4, { type: 'sine', gain: 0.045, delay: d, exact: true, attack: 0.02 });
      if (i % 2 === 1) noise(0.03, { gain: 0.012, from: 6000, to: 3000, delay: d });
      i++; next += beat;
    }
  }, 110);
}
