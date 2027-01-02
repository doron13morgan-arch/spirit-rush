// Live friend races. Two devices are linked directly (a WebRTC data channel). The free PeerJS broker only introduces them to
// each other; race messages then travel between the two devices. No account, no server of ours, and nothing is stored.
// With ?nettest=1 the link runs over a BroadcastChannel between two tabs of one browser, so the whole flow can be tested offline.
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
export const roomCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
export const cleanCode = t => (t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const PREFIX = 'mkyo-spirit-rush-v1-', TEST = /[?&]nettest=1/.test(location.search);
let libP = null;
const lib = () => libP || (libP = new Promise((res, rej) => { if (window.Peer) return res(); const s = document.createElement('script'); s.src = 'js/peerjs.min.js'; s.onload = () => (window.Peer ? res() : rej(new Error('lib'))); s.onerror = () => { libP = null; rej(new Error('lib')); }; document.head.appendChild(s); }));
const WHY = { 'peer-unavailable': 'No race has that code. Check it, or ask your friend to tap Invite again.', 'unavailable-id': 'taken', network: 'Could not reach the connection service. Check your internet and try again.', 'server-error': 'The connection service is busy. Try again in a moment.', 'socket-error': 'The connection service dropped. Try again.', 'socket-closed': 'The connection service dropped. Try again.', 'browser-incompatible': 'This browser cannot make a live link. Try Safari or Chrome.', webrtc: 'The two devices could not link directly. Some networks block this. Try Wi-Fi or another network.' };

export class Link {
  constructor() { this.on = {}; this.open = false; this.host = false; this.code = ''; this.dead = false; }
  emit(k, v) {
    if (this.dead) return;
    if (k === 'msg') { this.lastAt = Date.now(); if (v && v.t === 'p') return; } // a heartbeat only proves the other side is still there
    if (k === 'open') { this.lastAt = Date.now(); clearInterval(this.beat); this.beat = setInterval(() => { if (!this.open) return; this.send({ t: 'p' }); if (Date.now() - this.lastAt > 8000) this.drop(); }, 2000); } // some phones never report a closed link, so silence for 8 s counts as gone
    if (this.on[k]) this.on[k](v);
  }
  fail(type) { this.emit('error', WHY[type] || 'Could not connect. Try again.'); }
  // host: claim a room code and wait for one friend
  async hostRoom(tries = 4) {
    this.host = true; this.code = roomCode();
    if (TEST) { this.bc = new BroadcastChannel(PREFIX + this.code); this.bc.onmessage = e => { const d = e.data; if (d.from === 'guest') { if (d.hello && !this.open) { this.open = true; this.bc.postMessage({ from: 'host', welcome: 1 }); this.emit('open'); } else if (d.bye) this.drop(); else if (d.m && this.open) this.emit('msg', d.m); } }; setTimeout(() => this.emit('ready'), 30); return; }
    try { await lib(); } catch (e) { return this.fail('network'); }
    if (this.dead) return;
    const p = this.peer = new window.Peer(PREFIX + this.code);
    p.on('open', () => this.emit('ready'));
    p.on('connection', c => { if (this.conn) { c.close(); return; } this.wire(c); });
    p.on('error', e => { if (e.type === 'unavailable-id' && tries > 1 && !this.open) { p.destroy(); this.hostRoom(tries - 1); } else if (!this.open) this.fail(e.type); });
    p.on('disconnected', () => { if (!this.dead && !p.destroyed) try { p.reconnect(); } catch (e) { /* the race link itself does not need the broker */ } });
  }
  // guest: find the host by code
  async join(code) {
    this.host = false; this.code = cleanCode(code);
    if (TEST) { this.bc = new BroadcastChannel(PREFIX + this.code); this.bc.onmessage = e => { const d = e.data; if (d.from === 'host') { if (d.welcome && !this.open) { this.open = true; this.emit('open'); } else if (d.bye) this.drop(); else if (d.m && this.open) this.emit('msg', d.m); } }; this.bc.postMessage({ from: 'guest', hello: 1 }); setTimeout(() => { if (!this.open) this.fail('peer-unavailable'); }, 1500); return; }
    try { await lib(); } catch (e) { return this.fail('network'); }
    if (this.dead) return;
    const p = this.peer = new window.Peer();
    const t = setTimeout(() => { if (!this.open) this.fail('webrtc'); }, 20000); this.timer = t;
    p.on('open', () => this.wire(p.connect(PREFIX + this.code, { reliable: true, serialization: 'json' })));
    p.on('error', e => { if (!this.open) { clearTimeout(t); this.fail(e.type); } });
  }
  wire(c) {
    this.conn = c;
    c.on('open', () => { clearTimeout(this.timer); this.open = true; this.emit('open'); });
    c.on('data', d => { if (d && typeof d === 'object') this.emit('msg', d); });
    c.on('close', () => this.drop()); c.on('error', () => this.drop());
  }
  drop() { if (!this.open) return; this.open = false; this.emit('close'); }
  send(m) { if (!this.open) return; try { if (this.bc) this.bc.postMessage({ from: this.host ? 'host' : 'guest', m }); else this.conn.send(m); } catch (e) { /* a lost message is not worth a crash */ } }
  close() { if (this.bc) { try { this.bc.postMessage({ from: this.host ? 'host' : 'guest', bye: 1 }); this.bc.close(); } catch (e) { /* closed already */ } } this.dead = true; this.open = false; clearTimeout(this.timer); clearInterval(this.beat); try { if (this.conn) this.conn.close(); if (this.peer) this.peer.destroy(); } catch (e) { /* closed already */ } }
}
