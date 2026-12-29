// A play log kept on this device only. Nothing is sent anywhere; a tester can choose to copy or save it from Settings.
const KEY = 'mkyo-playlog', MAX = 1500;
let cache = null;
const load = () => { if (cache) return cache; try { cache = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { cache = []; } return cache; };
export function logEvent(ev, data) { try { const l = load(); l.push(Object.assign({ t: Date.now(), ev }, data || {})); if (l.length > MAX) l.splice(0, l.length - MAX); localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) { /* storage full or blocked: play on without the log */ } }
export const playLog = () => load().slice();
export function clearLog() { cache = []; try { localStorage.removeItem(KEY); } catch (e) { /* nothing to clear */ } }
// the handful of numbers worth reading at a glance
export function logSummary() {
  const l = load(), n = ev => l.filter(x => x.ev === ev).length, days = new Set(l.map(x => new Date(x.t).toDateString())).size, ends = l.filter(x => x.ev === 'race_end');
  return { events: l.length, days, sessions: n('session'), started: n('race_start'), finished: ends.length, quit: n('race_quit'), wins: ends.filter(x => x.place === 1).length, bests: ends.filter(x => x.pb).length, rematches: n('rematch'), replays: n('replay_level'), buys: n('buy'), garden: l.filter(x => x.ev === 'screen' && x.name === 'home').length };
}
