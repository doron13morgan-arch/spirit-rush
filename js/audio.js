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

// ---------- music: TEMPORARY. Original jazz hip-hop written as code and played by the browser: swung drums, a walking bass, electric-piano chords
// and a lead that plays a set phrase and then improvises on it. Nothing is sampled or copied from a recording. A stand-in until recorded music exists. ----------
const Q = { M: [4, 7, 11, 14], m: [3, 7, 10, 14], d: [4, 7, 10, 14], h: [3, 6, 10, 13] }; // 3rd, 5th, 7th, 9th of each chord type
const TUNES = {
  garden: { bpm: 84, key: 5, swing: 0.6, feel: 'boom', chords: [[5, 'M'], [4, 'm'], [2, 'm'], [0, 'M'], [5, 'M'], [4, 'm'], [2, 'm'], [7, 'd']], lead: 'flute', seed: 11 },
  petal: { bpm: 96, key: 0, swing: 0.6, feel: 'boom', chords: [[2, 'm'], [7, 'd'], [0, 'M'], [9, 'm'], [2, 'm'], [7, 'd'], [4, 'm'], [9, 'd']], lead: 'piano', seed: 23 },
  bamboo: { bpm: 90, key: 3, swing: 0.62, feel: 'boom', chords: [[0, 'm'], [5, 'd'], [10, 'M'], [3, 'M'], [8, 'M'], [2, 'h'], [7, 'd'], [7, 'd']], lead: 'flute', seed: 37 },
  lantern: { bpm: 104, key: 7, swing: 0.6, feel: 'boom', chords: [[5, 'M'], [7, 'd'], [4, 'm'], [9, 'm'], [2, 'm'], [7, 'd'], [0, 'M'], [0, 'M']], lead: 'piano', seed: 41 },
  ember: { bpm: 152, key: 2, swing: 0.64, feel: 'swing', chords: [[0, 'm'], [0, 'm'], [5, 'd'], [5, 'd'], [0, 'm'], [8, 'd'], [7, 'd'], [0, 'm']], lead: 'horn', seed: 53 },
  arena: { bpm: 164, key: 10, swing: 0.64, feel: 'swing', chords: [[0, 'd'], [5, 'd'], [0, 'd'], [0, 'd'], [5, 'd'], [5, 'd'], [0, 'd'], [9, 'd'], [2, 'm'], [7, 'd'], [0, 'd'], [7, 'd']], lead: 'horn', seed: 67 },
};
let music = null, musicId = null, bus = null;
export const playing = () => (music ? musicId : null);
export function stopMusic() { if (music) { clearInterval(music); music = null; musicId = null; } if (bus && ctx) { const b = bus; bus = null; try { b.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08); setTimeout(() => { try { b.disconnect(); } catch (e) { /* gone */ } }, 600); } catch (e) { /* gone */ } } }
const mhz = n => 440 * Math.pow(2, (n - 69) / 12);
function voice(t, midi, dur, type, gain, cut, attack) { // one note into the music bus, through a soft low-pass so nothing sounds harsh
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = type; o.frequency.setValueAtTime(mhz(midi), t); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(200, cut * 0.45), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + (attack || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(f).connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.03);
}
function hit(t, dur, gain, type, freq, q) { // a drum made from filtered noise
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur)), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7; g.gain.value = gain; src.connect(f).connect(g).connect(bus); src.start(t);
}
function kick(t, gain) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o.connect(g).connect(bus); o.start(t); o.stop(t + 0.25); }
export function startMusic(id) {
  stopMusic(); if (!ctx || !enabled) return;
  const T = TUNES[id] || TUNES.petal, beat = 60 / T.bpm, swingFeel = T.feel === 'swing'; musicId = id;
  bus = ctx.createGain(); bus.gain.value = 0.0001; bus.gain.setTargetAtTime(0.5, ctx.currentTime, 0.4); bus.connect(ctx.destination);
  let sd = T.seed; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const PENT = [0, 2, 4, 7, 9], scaleNote = d => 72 + T.key + PENT[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5) - (T.chords[0][1] === 'm' || T.chords[0][1] === 'd' && swingFeel ? 0 : 0);
  const minor = T.chords[0][1] === 'm', lift = minor ? 3 : 0; // a minor tune uses the pentatonic of its relative major
  // the phrase: two bars the lead keeps coming back to, so the tune has a hook
  const hook = []; let deg = 2; for (let i = 0; i < 16; i++) { const strong = i % 4 === 0, play = rnd() < (strong ? 0.8 : i % 2 ? 0.45 : 0.6); if (play) { deg = Math.max(-2, Math.min(7, deg + [-2, -1, -1, 1, 1, 2, 0][Math.floor(rnd() * 7)])); hook.push(deg); } else hook.push(null); } hook[0] = hook[0] === null ? 2 : hook[0];
  let step = 0, next = ctx.currentTime + 0.1, vary = hook.slice();
  const lead = (t, d, len, loud) => { const n = scaleNote(d) + lift; if (T.lead === 'flute') { voice(t, n, len, 'sine', 0.085 * loud, 3200, 0.03); voice(t, n + 12, len * 0.6, 'sine', 0.012 * loud, 5000, 0.03); } else if (T.lead === 'horn') { voice(t, n - 12, len, 'sawtooth', 0.05 * loud, 1700, 0.02); voice(t, n - 12, len, 'square', 0.014 * loud, 1100, 0.02); } else { voice(t, n, len * 1.6, 'triangle', 0.075 * loud, 3600, 0.004); voice(t, n + 12, len, 'sine', 0.015 * loud, 5200, 0.004); } };
  music = setInterval(() => {
    if (!ctx || !enabled || !bus) return;
    while (next < ctx.currentTime + 0.4) {
      const t = next, s8 = step % 8, bar = Math.floor(step / 8), ch = T.chords[bar % T.chords.length], nx = T.chords[(bar + 1) % T.chords.length], root = 36 + ((T.key + ch[0]) % 12), tones = Q[ch[1]], cyc = Math.floor(bar / 8) % 4, long = beat * 2 * (s8 % 2 ? 1 - T.swing : T.swing);
      // drums
      if (swingFeel) { if (s8 % 2 === 0 || s8 === 3 || s8 === 7) hit(t, 0.09, s8 % 4 === 2 ? 0.05 : 0.035, 'highpass', 7000); if (s8 === 2 || s8 === 6) hit(t, 0.05, 0.03, 'bandpass', 9000, 2); if (s8 === 0 && bar % 2 === 0) kick(t, 0.2); if (rnd() < 0.12 && s8 % 2) hit(t, 0.07, 0.05, 'bandpass', 1900, 1); }
      else { if (s8 === 0 || s8 === 5 || (s8 === 3 && bar % 2)) kick(t, 0.42); if (s8 === 2 || s8 === 6) { hit(t, 0.16, 0.16, 'bandpass', 1700, 0.8); hit(t, 0.05, 0.05, 'highpass', 5000); } hit(t, 0.04, s8 % 2 ? 0.02 : 0.035, 'highpass', 8000); }
      // bass
      if (swingFeel) { if (s8 % 2 === 0) { const q = s8 / 2, nr = 36 + ((T.key + nx[0]) % 12), n = q === 0 ? root : q === 1 ? root + tones[0] : q === 2 ? root + tones[1] : nr + (rnd() < 0.5 ? 1 : -1); voice(t, n, beat * 0.95, 'triangle', 0.2, 600, 0.01); } }
      else if (s8 === 0 || s8 === 3 || s8 === 6) voice(t, s8 === 6 ? root + tones[1] - 12 : root, beat * (s8 === 0 ? 1.4 : 0.8), 'triangle', 0.24, 520, 0.012);
      // electric-piano chords: a long one on the bar, a short push before beat three
      if (s8 === 0 || (s8 === 3 && (bar + cyc) % 2 === 0) || (swingFeel && s8 === 5 && bar % 2)) { const len = s8 === 0 ? beat * (swingFeel ? 1.2 : 2.6) : beat * 0.5; for (const iv of tones) { voice(t, root + 24 + iv, len, 'sine', 0.045, 2400, 0.012); voice(t, root + 24 + iv, len * 0.5, 'triangle', 0.012, 3000, 0.006); } }
      // the lead: the hook twice, a variation, then the hook again; it sits out the first pass so the groove settles first
      if (bar >= 2) { const pos = step % 16, sec = Math.floor((bar - 2) / 2) % 4; if (pos === 0 && sec === 2) { vary = hook.map(d => (d !== null && rnd() < 0.4 ? d + (rnd() < 0.5 ? 1 : -1) : rnd() < 0.15 ? Math.floor(rnd() * 6) : d)); } const d = (sec === 2 ? vary : hook)[pos]; if (d !== null && !(sec === 3 && pos > 11)) lead(t, d, Math.max(0.16, long * 1.5), s8 % 4 === 0 ? 1 : 0.8); if (sec === 3 && pos === 12) lead(t, 0, beat * 1.6, 1); }
      step++; next += long;
    }
  }, 100);
}
