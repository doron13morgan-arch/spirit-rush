// One notification area for every mode: power-ups, rewards, unlocks and warnings.
// One card at a time, top centre, queued by priority; repeats are dropped and rewards are merged.
import { tileIcon } from './art.js';

const PRIORITY = { unlock: 3, warning: 2, powerup: 1, reward: 0 };

export class Notifier {
  constructor(el) { this.el = el; this.queue = []; this.now = null; this.timer = 0; this.seq = 0; }

  // { type: 'powerup' | 'reward' | 'unlock' | 'warning', title, description?, icon? (a tile name), duration?, priority? }
  push(n) {
    const note = { id: 'n' + (++this.seq), type: n.type || 'powerup', title: String(n.title || '').trim(), description: n.description || '', icon: n.icon || '', amount: n.amount || 0, unit: n.unit || '' };
    if (!note.title) return;
    note.duration = Math.max(1200, Math.min(2000, n.duration || (note.description ? 1800 : 1300)));
    note.priority = n.priority != null ? n.priority : PRIORITY[note.type] || 0;
    const same = x => x && x.type === note.type && x.title === note.title;
    if (note.type === 'reward' && note.amount) { // "+2 seeds" three times becomes "+6 seeds"
      const q = this.queue.find(same);
      if (q) { q.amount += note.amount; q.description = '+' + q.amount + ' ' + q.unit; return; }
      note.description = '+' + note.amount + ' ' + note.unit;
    } else if (same(this.now) && this.now.description === note.description) return;
    else if (this.queue.some(x => same(x) && x.description === note.description)) return;
    this.queue.push(note); this.queue.sort((a, b) => b.priority - a.priority);
    if (!this.now) this.next();
  }

  next() {
    clearTimeout(this.timer);
    const n = this.now = this.queue.shift() || null, el = this.el;
    if (!n) { el.classList.remove('is-in'); this.timer = setTimeout(() => { if (!this.now) el.hidden = true; }, 220); return; }
    el.hidden = false; el.dataset.type = n.type; el.innerHTML = '';
    if (n.icon) { const i = document.createElement('span'); i.className = 'note-icon'; i.appendChild(tileIcon(n.icon, 30)); el.appendChild(i); }
    const t = document.createElement('span'); t.className = 'note-text';
    const b = document.createElement('strong'); b.textContent = n.title; t.appendChild(b);
    if (n.description) { const d = document.createElement('small'); d.textContent = n.description; t.appendChild(d); }
    el.appendChild(t);
    el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in');
    this.timer = setTimeout(() => { el.classList.remove('is-in'); this.timer = setTimeout(() => this.next(), 200); }, 150 + n.duration);
  }

  // Leaving a screen: whatever was waiting is stale.
  clear() { clearTimeout(this.timer); this.queue = []; this.now = null; this.el.classList.remove('is-in'); this.el.hidden = true; }
}
