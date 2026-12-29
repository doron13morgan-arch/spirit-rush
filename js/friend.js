// Friend races by code. No server and no account: a finished race becomes a short code, a friend types it in and races that
// recorded run. It is always shown as a recording, never as a live player.
import { RACER_IDS, COURSES, SKINS } from './racers.js';

export const SPLITS = 12; // the course is cut into 12 equal parts; the code stores the time at each (older codes used 24 and still work)
const B = n => Math.max(0, Math.min(1295, Math.round(n))).toString(36).padStart(2, '0');
const sum = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1296; return B(h); };
const cleanName = n => (n || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 10) || 'Friend';

// run = { course, racer, skin, name, splits: [seconds at each 1/24 of the course] }
export function encodeRun(run) {
  const c = COURSES.findIndex(x => x.id === run.course), r = RACER_IDS.indexOf(run.racer), k = Math.max(0, SKINS[run.racer].findIndex(x => x.id === (run.skin || 'classic')));
  if (c < 0 || r < 0 || run.splits.length !== SPLITS) return null;
  let prev = 0, body = ''; for (const t of run.splits) { body += B((t - prev) * 50); prev = t; } // each part as fiftieths of a second
  const core = `${c}${r}${k}-${cleanName(run.name)}-${body}`.toUpperCase(); return `MK2-${core}-${sum(core).toUpperCase()}`; // the check is taken on the upper-case text, which is what gets typed
}
export function decodeRun(text) {
  const m = /^MK[12]-(\d)(\d)(\d)-([A-Z0-9]{1,10})-([A-Z0-9]{24}|[A-Z0-9]{48})-([A-Z0-9]{2})$/.exec((text || '').trim().toUpperCase().replace(/\s+/g, ''));
  if (!m) return { error: 'That does not look like a race code. It starts with MK2.' };
  if (sum(`${m[1]}${m[2]}${m[3]}-${m[4]}-${m[5]}`).toUpperCase() !== m[6]) return { error: 'One character is off. Ask for the code again, or check it.' };
  const course = COURSES[+m[1]], racer = RACER_IDS[+m[2]]; if (!course || !racer) return { error: 'This code is from a newer version of the game.' };
  const skin = (SKINS[racer][+m[3]] || SKINS[racer][0]).id, splits = []; let t = 0;
  for (let i = 0; i < m[5].length / 2; i++) { t += parseInt(m[5].slice(i * 2, i * 2 + 2), 36) / 50; splits.push(+t.toFixed(2)); }
  if (!(t > 20 && t < 400)) return { error: 'That run does not look right.' };
  return { course: course.id, racer, skin, name: m[4].charAt(0) + m[4].slice(1).toLowerCase(), splits, time: +t.toFixed(2), code: text.trim().toUpperCase() };
}
// where the recorded run is, as a share of the course (0..1), t seconds after GO
export function ghostAt(run, t) {
  if (t <= 0) return 0; const s = run.splits, N = s.length; if (t >= s[N - 1]) return 1;
  let i = 0; while (s[i] < t) i++; const t0 = i ? s[i - 1] : 0; return (i + (t - t0) / Math.max(0.01, s[i] - t0)) / N;
}

// The game's public page. Used for "send to a friend": the message carries this link, and your race code when you have one.
export const GAME_URL = 'https://mkyostudio.com/rush'; // a redirect on the MKYŌ store to the game's public page
export function inviteText(R) {
  const base = ((R && R.shareUrl) || '').trim() || GAME_URL, code = R && R.myCode;
  return code ? `Race me in MKYŌ Spirit Rush! Play here: ${base}\nThen tap Race → Friend race and enter my code: ${code}` : `Come race me in MKYŌ Spirit Rush! Play here: ${base}`;
}
