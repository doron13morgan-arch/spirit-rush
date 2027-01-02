// SPIRIT RUSH — before and after the race: the lobby, the Spirit Collection and the unlock scroll.
import { playLevel, roadAt, BUILT_LEVELS, courseOf, courseOpen, courseNeed, TRAILS, SKINS, wear, skinOwned, totalStars , clock } from './racers.js';
import { logEvent } from './log.js';
import { POWERS } from './rush.js';
import { decodeRun, GAME_URL } from './friend.js';
import { Link, cleanCode } from './net.js';
import { RECIPES } from './config.js';
import { RACERS, RACER_IDS, DIFFICULTY, COURSES, isUnlocked, goals, drawRacerCell } from './racers.js';
import { art, ready } from './art.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
// element marks: four different shapes, so nobody has to tell them apart by colour
const MARK = {
  lightning: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 5 13h5l-1 9 9-12h-5z"/></svg>',
  fire: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1-5 1-9z"/></svg>',
  wind: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  water: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/></svg>',
};
const LOCK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><rect x="5" y="11" width="14" height="10" rx="3"/></svg>';
const face = id => { const a = RACERS[id].anim.face; return `<i class="rl-face" style="background-image:url(assets/r_${id}_${a[0]}.webp)"></i>`; };
const goalRows = (race, id) => goals(race, id).map(([label, have, need]) => `<li class="${have >= need ? 'is-done' : ''}"><b>${have}/${need}</b> ${label}</li>`).join('');

export class RaceLobby {
  constructor(app) {
    this.app = app; this.view = 'panther'; this.loop = false; this.canvases = [];
    $('rl-back').addEventListener('click', () => { sfx.tap(); app.goHome(); });
    $('rl-coll').addEventListener('click', () => { sfx.tap(); this.collection(); });
    $('rl-friend').addEventListener('click', () => { sfx.tap(); this.live(); });
    $('rl-online').addEventListener('click', () => { const R = app.state.race; if (!isUnlocked(R, this.view)) { sfx.nope(); return; } sfx.tap(); R.racer = this.view; app.save(); this.live(); });
    $('rl-items').addEventListener('click', () => { sfx.tap(); this.items(); });
    $('rl-trail').addEventListener('click', () => { sfx.tap(); this.skins(); });
    $('rl-course-art').addEventListener('click', () => { sfx.tap(); this.courses(); });
    $('rc-back').addEventListener('click', () => { sfx.tap(); $('run-collection').hidden = true; this.open(); });
    $('rl-start').addEventListener('click', () => { const R = app.state.race; if (!isUnlocked(R, this.view)) { sfx.nope(); return; } sfx.tap(); R.racer = this.view; app.save(); this.close(); const free = this.freeCourse(); app.run.start(free ? { course: free, free: true, level: 10 } : undefined); });
    $('ru-race').addEventListener('click', e => { e.stopPropagation(); sfx.tap(); app.state.race.racer = this.unlocking; app.save(); this.endCelebration(true); this.close(); app.run.start(); });
    $('ru-view').addEventListener('click', e => { e.stopPropagation(); sfx.tap(); this.endCelebration(true); $('run-result').hidden = true; this.collection(this.unlocking); });
    $('run-unlock').addEventListener('click', () => { if (this.cel && performance.now() - this.cel.at < 3200) this.cel.at = performance.now() - 3200; }); // a tap skips to the end
  }
  // every power-up on one card: its family colour and shape, its verb, what it does, and when it joins the boxes
  items() {
    const R = this.app.state.race, lv = R.level || 0, fam = { go: 'GO ➤ on you', guard: 'GUARD ● around you', strike: 'STRIKE ✸ ahead of you', trick: 'TRICK ▼ behind you' };
    const rows = Object.keys(POWERS).sort((a, b) => POWERS[a].after - POWERS[b].after).map(id => { const p = POWERS[id], open = lv >= p.after - 1; return `<div class="pw ${open ? '' : 'is-locked'}" data-fam="${p.fam}"><img src="assets/ic_${id}.webp" alt=""><span><b>${p.verb} · ${p.name}</b>${p.tip}. <small>${fam[p.fam]}${open ? '' : ' · from Level ' + p.after}</small></span></div>`; }).join('');
    this.app.sheet({ title: 'Power-ups', body: `<p><b>Luck is only in the boxes.</b> Leaders draw more shields, last place draws more speed. Nobody gets hidden speed. Flow is the same rule for all four racers.</p>` + `<p>Run through a box to get one. Tap the item button to use it. With the slot full, a box pays 2 crystals instead.</p>${rows}<p>A red banner at the top warns you of a hit on its way and says what to press.</p>`, actions: [{ label: 'Got it', primary: true }] });
  }
  // the course for the next race: null = the road's next level, otherwise an open race on a course you have unlocked
  freeCourse() { const R = this.app.state.race; if (R.pick && courseOpen(R, R.pick)) return R.pick; return playLevel(R) ? null : (courseOpen(R, R.course) ? R.course : 'petal'); }
  courses() {
    const s = this.app.state, R = s.race, lv = playLevel(R), free = this.freeCourse(), stars = totalStars(R);
    const card = (id, img, name, tag, sub, on, locked, road) => `<button class="crs ${on ? 'is-on' : ''} ${locked ? 'is-locked' : ''} ${road ? 'crs--road' : ''}" data-course="${id}" ${locked ? 'aria-disabled="true"' : ''} aria-label="${name}. ${tag}. ${sub}"><i style="background-image:url(assets/crs_${img}.webp)"></i><em>${tag}</em>${on ? '<u aria-hidden="true">✓</u>' : ''}<span><strong>${name}</strong><small>${sub}</small></span></button>`;
    const road = lv ? card('', roadAt(lv).course, `Level ${lv}`, 'Next level', `${courseOf(roadAt(lv).course).name} · earn ${roadAt(lv).reward}`, !free, false, true) : '';
    const rows = COURSES.map(c => { const open = courseOpen(R, c.id); return card(c.id, c.id, c.name, open ? (R.best[c.id] ? 'Best ' + clock(R.best[c.id]) : 'Open race') : 'Locked', open ? c.theme : courseNeed(c), free === c.id, !open, false); }).join('');
    this.app.sheet({ title: 'Courses', body: `<div class="crs-grid">${road}${rows}</div><p class="crs-note">${stars} of ${BUILT_LEVELS * 3} stars. Levels open new courses. An open race still pays crystals and a seed.</p>`, actions: [{ label: 'Close' }],
      onOpen: root => root.querySelectorAll('[data-course]').forEach(b => b.addEventListener('click', () => { if (b.getAttribute('aria-disabled')) { sfx.nope(); return; } const id = b.dataset.course; R.pick = id || null; if (id) R.course = id; this.app.save(); sfx.tap(); this.app.closeSheet(); this.open(this.view); })) });
  }
  // ---- Live friend race: one invites, the other opens the link (or types four letters), and both race at the same moment ----
  liveName() { return (this.app.state.race.name || '').replace(/[^\w \-]/g, '').slice(0, 12) || 'Player'; }
  liveLink() { const R = this.app.state.race; return (((R.shareUrl || '').trim()) || GAME_URL) + '#live=' + this.lv.link.code; }
  liveDrop(why) { if (this.lv) { this.lv.link.close(); this.lv = null; } if (why !== undefined) this.live(why); }
  liveWire(link) {
    const lv = this.lv = { link, state: 'wait', peer: null, msg: '' }, R = this.app.state.race;
    link.on.ready = () => { lv.state = 'room'; this.liveDraw(); };
    link.on.open = () => { lv.state = 'linked'; link.send({ t: 'hello', n: this.liveName(), r: this.view && isUnlocked(R, this.view) ? this.view : (R.racer || this.app.state.char), c: link.host ? this.liveCourse() : '' }); this.liveDraw(); sfx.ready(); };
    link.on.error = text => { if (this.lv !== lv) return; this.liveDrop(); this.live(text); sfx.nope(); };
    link.on.close = () => { if (this.lv !== lv) return; const name = lv.peer ? lv.peer.name : 'Your friend'; this.app.run.netGone(); this.lv = null; link.close(); if (this.app.screen !== 'run' || !this.app.run.running || this.app.run.ended || !$('run-lobby').hidden) this.live(name + ' left. Invite them again to keep racing.'); };
    link.on.msg = m => {
      if (!m || typeof m.t !== 'string') return;
      if (m.t === 'hello') { lv.peer = { name: String(m.n || 'Friend').replace(/[^\w \-]/g, '').slice(0, 12) || 'Friend', racer: RACERS[m.r] ? m.r : 'oni', course: COURSES.some(c => c.id === m.c) ? m.c : '' }; this.liveDraw(); }
      else if (m.t === 'go' && !link.host) { if (lv.peer && COURSES.some(c => c.id === m.c)) this.liveRace(m.c); }
      else if (m.t === 're' && link.host) { if (this.app.run.ended || !$('run-lobby').hidden) this.liveGo(); }
      else { if (m.t === 'rdy') lv.rdy = true; this.app.run.netMsg(m); }
    };
  }
  liveDraw() { if (this.lv && this.liveOpen) this.live(); }
  liveGo() { const lv = this.lv; if (!lv || !lv.link.open || !lv.link.host || !lv.peer) return; const c = this.liveCourse(); lv.link.send({ t: 'go', c }); this.liveRace(c); }
  liveRace(course) { const lv = this.lv, R = this.app.state.race; if (isUnlocked(R, this.view)) R.racer = this.view; this.liveHide(); this.app.closeSheet(); this.close(); this.app.run.stop(); this.app.show('run'); lv.rdy = false; this.app.run.start({ course, free: true, level: 10, live: { link: lv.link, name: lv.peer.name, racer: lv.peer.racer, ready: () => !!lv.rdy } }); }
  liveAgain() { const lv = this.lv; if (!lv || !lv.link.open) { this.app.goHome(); setTimeout(() => { this.app.startRivalry(); setTimeout(() => this.live(), 300); }, 300); return; } if (lv.link.host) this.liveGo(); else { lv.link.send({ t: 're' }); $('run-again').textContent = 'Asked ' + lv.peer.name + '…'; } }
  liveJoin(code) { code = cleanCode(code); if (code.length !== 4) return this.live('A race code is four letters or numbers.'); this.liveDrop(); const link = new Link(); this.liveWire(link); this.lv.state = 'joining'; link.join(code); this.live(); }
  liveCourse() { const R = this.app.state.race; return this.freeCourse() || (roadAt(playLevel(R) || BUILT_LEVELS) || {}).course || 'petal'; }
  liveHide() { this.liveOpen = false; $('run-live').hidden = true; }
  // The online lobby: a full screen with two player slots, the room code, the course and one Start button.
  live(note) {
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), lv = this.lv, R = this.app.state.race, me = this.liveName(), box = $('run-live');
    const face = id => `<i class="lv-face" style="background-image:url(assets/r_${id}_${RACERS[id].anim.face[0]}.webp)"></i>`, myR = this.view && isUnlocked(R, this.view) ? this.view : (R.racer || this.app.state.char);
    const top = `<header class="lv-top"><button class="round" id="lv-back" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>Online lobby</h2>${lv && lv.state !== 'wait' ? `<span class="lv-room"><small>ROOM</small><b id="lv-show">${esc(lv.link.code)}</b></span>` : '<span></span>'}</header>`;
    const slot = (id, name, tags, mine) => `<div class="lv-slot ${mine ? 'is-me' : 'is-them' + (this.lvSeen === name ? '' : ' is-new')}" data-el="${RACERS[id].element || ''}"><span class="lv-rays"></span>${face(id)}<b>${esc(name)}</b><small>${tags}</small><em class="lv-ready">✓ Ready</em></div>`;
    let body;
    if (!lv) body = `<div class="lv-body lv-body--start"><div class="lv-hero">${face(myR)}<span><b>${esc(me)}</b><small>Race a friend live, from anywhere. One of you makes a room, the other joins it.</small></span></div>
      ${note ? `<p class="lv-note">${esc(note)}</p>` : ''}
      <button class="btn btn--go lv-big" id="lv-host">Create a room<small>You get a code to send</small></button>
      <div class="lv-or"><span>or join a room</span></div>
      <div class="lv-join"><input id="lv-code" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Room code" value="${esc(this.app.pendingLive || '')}"><button class="btn lv-joinbtn" id="lv-join">Join</button></div>
      <button class="lv-old" id="lv-old">Friend not online? Race their recorded run</button></div>`;
    else {
      const host = lv.link.host, linked = lv.state === 'linked' && lv.peer, busy = lv.state === 'wait' || lv.state === 'joining', course = host ? this.liveCourse() : (lv.peer && lv.peer.course) || '';
      const other = linked ? slot(lv.peer.racer, lv.peer.name, host ? 'PLAYER 2' : 'HOST', false)
        : `<div class="lv-slot is-empty"><span class="lv-spin"></span><b>${busy ? (lv.state === 'joining' ? 'Joining…' : 'Opening room…') : 'Waiting for a player'}</b>${host && !busy ? '<small>Send them your room code</small><button class="btn lv-invite" id="lv-share">Send invite</button>' : ''}</div>`;
      body = `<div class="lv-body lv-body--room"><div class="lv-slots">${slot(myR, me, host ? 'HOST · YOU' : 'YOU', true)}<i class="lv-vsm">VS</i>${other}</div>
        <div class="lv-side">${course ? `<div class="lv-course" style="background-image:url(assets/crs_${course}.webp)"><small>Course</small><b>${esc(courseOf(course).name)}</b></div>` : ''}<p class="lv-note" id="lv-msg">${note ? esc(note) : ''}</p>
        ${host ? `<button class="btn btn--go lv-big" id="lv-go" ${linked ? '' : 'disabled'}>${linked ? 'Start race' : 'Waiting for a player'}</button>` : `<div class="lv-hold"><span class="lv-spin"></span>${linked ? esc(lv.peer.name) + ' starts the race' : 'Connecting'}</div>`}
        <button class="lv-old" id="lv-leave">Leave room</button></div></div>`;
    }
    box.innerHTML = `<div class="lv-bg" style="background-image:url(assets/crs_${(lv && (lv.link.host ? this.liveCourse() : lv.peer && lv.peer.course)) || this.liveCourse()}.webp)"></div><i class="lv-petal"></i><i class="lv-petal"></i><i class="lv-petal"></i><i class="lv-petal"></i><i class="lv-petal"></i>` + top + body; box.hidden = false; this.lvSeen = lv && lv.state === 'linked' && lv.peer ? lv.peer.name : null; this.liveOpen = true; this.app.pendingLive = ''; // a player who has just arrived pops in once
    const q = id => box.querySelector('#' + id), on = (id, fn) => { const el = q(id); if (el) el.addEventListener('click', fn); };
    on('lv-back', () => { sfx.tap(); if (this.lv) this.liveDrop(); this.liveHide(); });
    on('lv-leave', () => { sfx.tap(); this.liveDrop(); this.live(); });
    on('lv-host', () => { sfx.tap(); const link = new Link(); this.liveWire(link); link.hostRoom(); this.live(); });
    if (q('lv-join')) { const go = () => { sfx.tap(); this.liveJoin(q('lv-code').value); }; q('lv-join').addEventListener('click', go); q('lv-code').addEventListener('keydown', e => { if (e.key === 'Enter') go(); }); q('lv-code').addEventListener('input', () => { q('lv-code').value = cleanCode(q('lv-code').value); }); }
    on('lv-old', () => { sfx.tap(); this.liveHide(); this.friend(); });
    on('lv-share', () => { sfx.tap(); const url = this.liveLink(), text = `Race me live in MKYŌ Spirit Rush! Open this and we start: ${url}`, say = t => { const m = q('lv-msg'); if (m) m.textContent = t; };
      if (navigator.share) navigator.share({ title: 'MKYŌ Spirit Rush', text }).catch(() => {}); else try { navigator.clipboard.writeText(text).then(() => say('Invite copied. Paste it in a text to your friend.'), () => say('Copy is blocked here. Tell your friend the room code ' + this.lv.link.code + '.')); } catch (e) { say('Tell your friend the room code ' + this.lv.link.code + '.'); } });
    on('lv-go', () => { sfx.tap(); this.liveGo(); });
  }

  // Friend races by code: paste a friend's code to race their recorded run, or send your own.
  friend(fromResult) {
    const s = this.app.state, R = s.race, esc = t => String(t).replace(/[<>&"]/g, '');
    const base = (R.shareUrl || '').trim() || (location.protocol === 'https:' && !/claude|anthropic/i.test(location.host) ? location.origin + location.pathname.replace(/play\.html$/, '') : ''), link = base && R.myCode ? base.replace(/#.*$/, '') + '#race=' + R.myCode : '';
    const mine = R.myCode ? `<div class="plot-card"><b>Your latest run</b><code class="fcode" id="fr-mine">${esc(R.myCode)}</code><span class="frow"><button class="btn" id="fr-copy">Copy code</button><button class="btn" id="fr-share">Send to a friend</button></span><small>Sends the game link and this code together.</small></div>` : '<div class="plot-card"><b>Your code</b>You get a code each time you finish a race. Run one and it appears here, ready to send.<span class="frow"><button class="btn btn--go" id="fr-first">Race now</button></span></div>';
    const saved = (R.friends || []).map((f, i) => `<button class="row" data-fr="${i}"><span><strong>${esc(f.name)} · ${courseOf(f.course).name}</strong><small>${RACERS[f.racer].name} · ${f.time.toFixed(1)} s · recorded run</small></span><em>${courseOpen(R, f.course) ? 'Race it' : courseNeed(courseOf(f.course))}</em></button>`).join('');
    this.app.sheet({ title: 'Race a friend', body: `<p>Finish a race to get your code. Send it. Your friend enters it here and races your <b>recorded run</b>, then sends theirs back.</p>
      <span class="frow"><button class="btn btn--go" id="fr-invite">Send the game to a friend</button></span>
      <label class="flab">Your name on your codes<input id="fr-name" maxlength="10" value="${esc(R.name || '')}" placeholder="Name" autocomplete="off"></label>${mine}
      <label class="flab">A friend's code<input id="fr-code" value="${esc(this.app.pendingCode || '')}" placeholder="MK2-…" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><p id="fr-msg" class="fmsg"></p><span class="frow"><button class="btn btn--go" id="fr-go">Race this code</button></span>
      ${saved ? '<h3>Friends\' runs</h3><div class="rows">' + saved + '</div>' : ''}<label class="flab">Game web address (optional)<input id="fr-url" value="${esc(R.shareUrl || '')}" placeholder="https://…" autocomplete="off" autocapitalize="none" spellcheck="false"></label>`, actions: [{ label: 'Close' }],
      onOpen: root => { const q = id => root.querySelector('#' + id), msg = t => { q('fr-msg').textContent = t; };
        q('fr-name').addEventListener('change', () => { R.name = q('fr-name').value.replace(/[^A-Za-z0-9]/g, '').slice(0, 10); this.app.save(); if (R.myCode) msg('Your name will be on the code from your next race.'); });
        const race = run => { if (!courseOpen(R, run.course)) { sfx.nope(); return msg(`That run is on ${courseOf(run.course).name}. ${courseNeed(courseOf(run.course))} first.`); } if (!isUnlocked(R, this.view)) { sfx.nope(); return msg('Pick a racer you have unlocked first.'); }
          R.friends = [{ code: run.code, name: run.name, course: run.course, racer: run.racer, time: run.time, at: ((R.friends || []).find(f => f.code === run.code) || {}).at || Date.now() }, ...(R.friends || []).filter(f => f.code !== run.code)].slice(0, 24); R.racer = this.view; this.app.save(); this.app.closeSheet(); this.close(); this.app.show('run'); this.app.run.start({ course: run.course, free: true, level: 10, ghost: run }); };
        q('fr-url').addEventListener('change', () => { const v = q('fr-url').value.trim(); R.shareUrl = /^https:\/\//i.test(v) ? v : ''; this.app.save(); this.friend(); });
        if (q('fr-first')) q('fr-first').addEventListener('click', () => { sfx.tap(); this.app.closeSheet(); });
        this.app.pendingCode = '';
        q('fr-invite').addEventListener('click', () => { sfx.tap(); this.app.invite(); });
        q('fr-go').addEventListener('click', () => { const run = decodeRun(q('fr-code').value); if (run.error) { sfx.nope(); return msg(run.error); } sfx.tap(); race(run); });
        root.querySelectorAll('[data-fr]').forEach(b => b.addEventListener('click', () => { const run = decodeRun(R.friends[+b.dataset.fr].code); if (run.error) { sfx.nope(); return msg(run.error); } sfx.tap(); race(run); }));
        if (R.myCode) { q('fr-copy').addEventListener('click', () => { const done = () => { q('fr-copy').textContent = 'Copied'; }; try { navigator.clipboard.writeText(R.myCode).then(done, () => msg('Copy is blocked here. Press and hold the code to copy it.')); } catch (e) { msg('Press and hold the code to copy it.'); } });
          q('fr-share').addEventListener('click', () => { sfx.tap(); this.app.invite(); }); }
      } });
  }
  // skins for the racer on show: bought with crystals or earned by winning with that racer
  skins() {
    const s = this.app.state, R = s.race, id = this.view, name = RACERS[id].name, wins = (R.winsBy || {})[id] || 0, worn = (R.skin || {})[id] || 'classic';
    const rows = SKINS[id].map(k => { const own = skinOwned(R, id, k.id), on = worn === k.id || (!own && false); return `<button class="row" data-skin="${k.id}"><span><strong><i class="dot" style="background:${k.dot}"></i>${k.name}</strong><small>${own ? (worn === k.id ? 'Wearing it' : 'Owned') : k.cost ? 'Looks only. No speed.' : `Win ${k.wins} races as ${name} (${Math.min(wins, k.wins)}/${k.wins})`}</small></span><em>${worn === k.id && own ? '✓' : own ? 'Wear' : k.cost ? k.cost + ' crystals' : 'Locked'}</em></button>`; }).join('');
    this.app.sheet({ title: `${name}'s skins`, body: `<p>You have ${s.inv.crystal} Spirit Crystals. Pick another racer in the lobby to see theirs.</p><div class="rows">${rows}</div><p><small>These are colour looks made from the painted racers. Outfits need new art.</small></p>`, actions: [{ label: 'Trails', keep: true, run: () => this.trails() }, { label: 'Close' }],
      onOpen: root => root.querySelectorAll('[data-skin]').forEach(b => b.addEventListener('click', () => { const k = SKINS[id].find(x => x.id === b.dataset.skin);
        if (!skinOwned(R, id, k.id)) { if (!k.cost || s.inv.crystal < k.cost) { sfx.nope(); return; }
          return this.app.sheet({ title: `${name} · ${k.name}`, body: `<p>Buy this skin for ${k.cost} Spirit Crystals? You have ${s.inv.crystal}. It is a look only.</p>`, actions: [{ label: `Buy for ${k.cost}`, primary: true, keep: true, run: () => { logEvent('buy', { kind: 'skin', id: id + ':' + k.id, cost: k.cost }); s.inv.crystal -= k.cost; (R.skins[id] = R.skins[id] || {})[k.id] = 1; R.skin[id] = k.id; this.app.save(); sfx.coin && sfx.coin(); this.open(this.view); this.skins(); } }, { label: 'Not now', keep: true, run: () => this.skins() }] }); }
        R.skin[id] = k.id; this.app.save(); sfx.tap(); this.open(this.view); this.skins(); })) });
  }
  // trails: the first looks. Bought with crystals or earned on the road; they never change speed.
  trails() {
    const s = this.app.state, R = s.race;
    const rows = TRAILS.map(t => { const own = !!R.trails[t.id], on = R.trail === t.id; return `<button class="row" data-trail="${t.id}"><span><strong>${t.name}</strong><small>${own ? (on ? 'Wearing it' : 'Owned') : t.level ? 'Finish Level ' + t.level : 'Looks only. No speed.'}</small></span><em>${on ? '✓' : own ? 'Wear' : t.level ? 'Locked' : t.cost + ' crystals'}</em></button>`; }).join('');
    this.app.sheet({ title: 'Trails', body: `<p>You have ${s.inv.crystal} Spirit Crystals. Races and Word Garden pay them.</p><div class="rows">${rows}</div>`, actions: [{ label: 'Skins', keep: true, run: () => this.skins() }, { label: 'Close' }],
      onOpen: root => root.querySelectorAll('[data-trail]').forEach(b => b.addEventListener('click', () => { const t = TRAILS.find(x => x.id === b.dataset.trail);
        if (!R.trails[t.id]) { if (t.level || s.inv.crystal < t.cost) { sfx.nope(); return; }
          return this.app.sheet({ title: t.name, body: `<p>Buy the ${t.name} for ${t.cost} Spirit Crystals? You have ${s.inv.crystal}. It is a look only.</p>`, actions: [{ label: `Buy for ${t.cost}`, primary: true, keep: true, run: () => { s.inv.crystal -= t.cost; R.trails[t.id] = 1; R.trail = t.id; this.app.save(); sfx.coin && sfx.coin(); this.trails(); } }, { label: 'Not now', keep: true, run: () => this.trails() }] }); }
        R.trail = t.id; this.app.save(); sfx.tap(); this.trails(); })) });
  }
  close() { this.liveOpen = false; for (const id of ['run-lobby', 'run-collection', 'run-unlock', 'run-live']) $(id).hidden = true; this.canvases = []; this.cel = null; }

  // ---------- the lobby ----------
  open(view) {
    const s = this.app.state, R = s.race; this.close();
    this.view = view || (R.racer && isUnlocked(R, R.racer) ? R.racer : s.char) || 'panther';
    try { if (window.parent !== window) window.parent.postMessage({ mkyoMode: 'ui' }, '*'); } catch (e) { /* no shell */ }
    $('run-result').hidden = true; $('run-paused').hidden = true; $('run-turn').hidden = true; $('run-lobby').hidden = false; $('screen-run').classList.remove('is-ended');
    $('rl-diff').innerHTML = Object.keys(DIFFICULTY).map(k => `<button role="radio" data-d="${k}" aria-checked="${R.difficulty === k}"><b>${DIFFICULTY[k].name}</b><small>${DIFFICULTY[k].mult === 1 ? 'crystals ×1' : 'crystals ×' + DIFFICULTY[k].mult}</small></button>`).join('');
    $('rl-diff').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { sfx.tap(); R.difficulty = b.dataset.d; this.app.save(); this.open(this.view); }));
    $('rl-picks').innerHTML = RACER_IDS.map(id => { const open = isUnlocked(R, id), g = goals(R, id), done = g.filter(x => x[1] >= x[2]).length; return `<button data-r="${id}" class="${id === this.view ? 'is-on' : ''} ${open ? '' : 'is-locked'}" aria-label="${RACERS[id].name}${open ? '' : ', locked'}">${face(id)}<span>${RACERS[id].name}</span>${open ? '' : `<em>${LOCK}${done}/${g.length}</em>`}</button>`; }).join('');
    $('rl-picks').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { sfx.tap(); this.open(b.dataset.r); }));
    const c = RACERS[this.view], open = isUnlocked(R, this.view);
    $('rl-name').textContent = c.name; $('rl-elem').innerHTML = MARK[c.element] + `<span>${c.elementName}</span>`; $('rl-elem').style.color = c.color; $('rl-tag').textContent = c.tagline;
    $('rl-goals').innerHTML = open ? `<li class="rl-ult"><b>${c.ultimate.name}</b> ${c.ultimate.hint}</li>` : goalRows(R, this.view);
    $('rl-goals').classList.toggle('is-locked', !open);
    wear(R); const free = this.freeCourse(), lv = free ? 0 : playLevel(R), ld = lv ? roadAt(lv) : null, cid = free || (ld ? ld.course : 'petal'), crs = courseOf(cid);
    $('rl-stats').innerHTML = [['Best', R.best[cid] ? R.best[cid].toFixed(1) + ' s' : '—'], ['Races', R.races], ['Wins', R.wins], ['Boxes', R.boxes]].map(([k, v]) => `<span><small>${k}</small><b>${v}</b></span>`).join('');
    $('rl-course-name').textContent = crs.name + ' ›'; $('rl-course-art').style.backgroundImage = `linear-gradient(rgba(255,246,229,.2),rgba(255,246,229,.92) 70%),url(assets/${crs.layers[1]}.webp)`;
    const last = R.memory && R.memory.last; $('rl-last').textContent = last && RACERS[last.id] ? `Last race: ${RACERS[last.id].name} beat you by ${last.by.toFixed(2)} s${last.roof ? ', over the roofs' : ''}.` : '';
    $('rl-course-theme').textContent = ld ? `Level ${lv} · Earn ${ld.reward} · Extra star: ${ld.goal}` : `${crs.theme} · open race`;
    const snack = R.snack && s.meals[R.snack] > 0 ? `${RECIPES[R.snack].name} · ${RECIPES[R.snack].effect.toLowerCase()}` : '';
    const st = $('rl-start'); st.innerHTML = open ? 'Solo' + `<small>${snack || (ld ? `Level ${lv} · vs CPU racers` : 'vs CPU racers')}</small>` : 'Locked'; st.disabled = !open; st.classList.toggle('is-locked', !open);
    { const on = $('rl-online'); on.disabled = !open; on.classList.toggle('is-locked', !open); }
    this.canvases = [{ el: $('rl-canvas'), id: this.view, locked: !open }]; this.run();
  }

  // ---------- Spirit Collection: all four, locked or not, with their real drawings ----------
  collection(focus) {
    const R = this.app.state.race; this.close(); $('run-collection').hidden = false;
    $('rc-list').innerHTML = RACER_IDS.map(id => { const c = RACERS[id], open = isUnlocked(R, id);
      return `<article class="rc-card ${open ? '' : 'is-locked'}" data-r="${id}"><canvas width="240" height="240"></canvas><div><h3>${c.name}${open ? '' : LOCK}</h3>${c.title ? `<small>${c.title}</small>` : ''}<p class="rc-el" style="color:${c.color}">${MARK[c.element]}<span>${c.elementName}</span></p><em>${c.tagline}</em><p>${c.personality}.</p><p><b>${c.ultimate.name}.</b> ${c.ultimate.hint}</p>${open ? '<p class="rc-ok">Playable</p>' : `<ul>${goalRows(R, id)}</ul>`}</div></article>`; }).join('');
    this.canvases = [...$('rc-list').querySelectorAll('.rc-card')].map(el => ({ el: el.querySelector('canvas'), id: el.dataset.r, locked: false, extra: true }));
    if (focus) { const el = $('rc-list').querySelector(`[data-r="${focus}"]`); if (el) el.scrollIntoView({ block: 'center' }); }
    this.run();
  }

  // progress toward whoever is still locked, for the results card
  progress(el) {
    const R = this.app.state.race, left = RACER_IDS.filter(id => !isUnlocked(R, id));
    el.hidden = !left.length; el.innerHTML = left.map(id => `<div><strong>${face(id)}${RACERS[id].name}</strong><ul>${goalRows(R, id)}</ul></div>`).join('');
  }

  // ---------- the unlock scroll: under five seconds, and a tap skips it ----------
  celebrate(ids, then) {
    const id = ids[0], c = RACERS[id]; this.unlocking = id; this.then = () => (ids.length > 1 ? this.celebrate(ids.slice(1), then) : then());
    $('run-unlock').hidden = false; $('run-unlock').classList.remove('is-shown'); $('run-unlock').dataset.r = id;
    $('ru-name').textContent = c.name; $('ru-elem').innerHTML = MARK[c.element] + `<span>${c.elementName}</span>`; $('ru-elem').style.color = c.color; $('ru-ult').innerHTML = `<b>${c.ultimate.name}.</b> ${c.ultimate.hint}`;
    this.cel = { id, at: performance.now(), shown: false }; sfx.win(); this.run();
  }
  endCelebration(silent) { $('run-unlock').hidden = true; this.cel = null; if (!silent && this.then) this.then(); this.then = null; }

  // ---------- one drawing loop for whatever is on screen ----------
  run() { if (this.loop) return; this.loop = true; requestAnimationFrame(n => this.frame(n)); }
  frame(now) {
    if (this.app.screen !== 'run' || (!this.canvases.length && !this.cel)) { this.loop = false; return; }
    for (const c of this.canvases) {
      const ctx = c.el.getContext('2d'), w = c.el.width, A = RACERS[c.id].anim; ctx.clearRect(0, 0, w, w);
      ctx.fillStyle = 'rgba(56,37,29,.14)'; ctx.beginPath(); ctx.ellipse(w / 2, w * 0.9, w * 0.26, w * 0.045, 0, 0, Math.PI * 2); ctx.fill();
      let key = A.idle ? 'idle' : 'run', f = Math.floor(now / (A.idle ? 166 : 100)) % 8; // 6 a second standing; Pan Pan and Oni have no standing sheet in this set, so they jog
      if (c.extra && A.extra && Math.floor(now / 2700) % 2) key = 'extra';
      drawRacerCell(ctx, art, ready, c.id, key, f, w / 2, w * 0.9, w * 0.66);
    }
    if (this.cel) this.drawScroll(now);
    requestAnimationFrame(n => this.frame(n));
  }
  drawScroll(now) {
    const el = $('ru-canvas'), ctx = el.getContext('2d'), w = el.width, id = this.cel.id, t = (now - this.cel.at) / 1000, A = RACERS[id].anim, calm = this.app.state.settings.reduceMotion;
    ctx.clearRect(0, 0, w, w); const cx = w / 2, fy = w * 0.86, body = w * 0.6;
    if (t < 1) { // the silhouette
      drawRacerCell(ctx, art, ready, id, A.idle ? 'idle' : 'run', 0, cx, fy, body); ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = '#191714'; ctx.fillRect(0, 0, w, w); ctx.globalCompositeOperation = 'source-over';
      if (!calm && t > 0.7) { ctx.save(); ctx.translate((Math.random() - 0.5) * 6, 0); ctx.restore(); }
    } else {
      const u = t - 1, pop = calm ? 1 : 1 + Math.max(0, 0.25 - u) * 1.2;
      if (!this.cel.shown) { this.cel.shown = true; $('run-unlock').classList.add('is-shown'); sfx.reaction(); }
      if (id === 'saint' && !calm) { ctx.fillStyle = '#C8322B'; for (let i = 0; i < 14; i++) { const a = i * 0.449 + u * 2.2, rad = w * (0.16 + Math.min(0.3, u * 0.5)) + (i % 3) * 8; ctx.save(); ctx.translate(cx + Math.cos(a) * rad, fy - body * 0.5 + Math.sin(a) * rad * 0.7); ctx.rotate(a * 2); ctx.globalAlpha = Math.max(0, 1 - u / 2.6); ctx.beginPath(); ctx.ellipse(0, 0, 11, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); } ctx.globalAlpha = 1; }
      let key = A.win ? 'win' : 'run', f = Math.floor(u * 8), lift = 0;
      if (id === 'kuku') { // floats down in a bubble, nods off, lands on his belly
        lift = calm ? 0 : Math.max(0, 1 - u / 1.2) * w * 0.2; if (u > 1.9) { key = 'dive'; f = 5; } else if (u > 1.2) { key = 'extra'; f = Math.floor(u * 6) % 8; }
        if (u < 1.2) { ctx.strokeStyle = 'rgba(124,195,217,.9)'; ctx.lineWidth = 4; ctx.fillStyle = 'rgba(191,228,238,.35)'; ctx.beginPath(); ctx.arc(cx, fy - body * 0.5 - lift, body * 0.72, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      } else f = f % 8;
      ctx.save(); ctx.translate(cx, fy - lift); ctx.scale(pop, pop); drawRacerCell(ctx, art, ready, id, key, Math.min(7, f), 0, 0, body); ctx.restore();
    }
  }
}
