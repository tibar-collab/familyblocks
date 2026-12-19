import { Game } from './engine.js';
import { Duel, WINS } from './duel.js';
import { open, newRoom, cleanRoom } from './net.js';
import { drawGame, drawBoard, drawNext, drawLogo } from './render.js';
import { drawQr } from './qr.js';
import * as audio from './audio.js';

const $ = id => document.getElementById(id);
const KEY = 'familyblocks';
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const set = { name: '', speed: 2, fives: false, ghost: true, music: true, sfx: true, touch: 'keys', best: 0, ...saved };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* privater Modus */ } };

let mode = null, game = null, duel = null, room = '', paused = false, counted = false, joinedAt = 0;

// ---------- Startseite ----------
drawLogo($('logo'));
$('name').value = set.name; $('speed').value = set.speed; $('speedOut').value = set.speed; $('touch').value = set.touch;
$('name').oninput = e => { set.name = e.target.value.trim(); save(); };
$('speed').oninput = e => { set.speed = +e.target.value; $('speedOut').value = set.speed; save(); };
$('touch').onchange = e => { set.touch = e.target.value; save(); };
for (const k of ['fives', 'ghost', 'music', 'sfx']) {
  $(k).checked = set[k];
  $(k).onchange = e => { set[k] = e.target.checked; save(); audio.setOn({ music: set.music, sfx: set.sfx }); };
}
audio.setOn({ music: set.music, sfx: set.sfx });

function show(screen) { for (const s of ['home', 'lobby', 'play']) $(s).hidden = s !== screen; }
const note = text => { $('homeNote').textContent = text; };

function home(text = '') {
  duel?.close();
  duel = game = mode = null;
  audio.music(false);
  history.replaceState(null, '', location.pathname);
  show('home'); note(text);
}
function startSolo() {
  mode = 'solo'; paused = counted = false;
  game = new Game({ seed: Math.random() * 2 ** 32, speed: set.speed, fives: set.fives, on: feedback });
  enterPlay();
}
function startDuel(host, code) {
  audio.unlock();
  mode = 'duel'; room = code; paused = false; joinedAt = Date.now();
  const me = { name: set.name || (host ? 'Spieler 1' : 'Spieler 2') };
  duel = new Duel({ host, fives: set.fives, open: f => open(room, f), me: () => ({ ...me, speed: set.speed }),
    onGame: (type, n) => { if (type === 'begin') { game = duel.game; enterPlay(); audio.sfx('count'); } else feedback(type, n); } });
  history.replaceState(null, '', '#raum=' + room);
  $('roomCode').textContent = room;
  // Ein QR-Code auf localhost würde auf dem anderen Gerät ins Leere führen.
  if (host && !['localhost', '127.0.0.1'].includes(location.hostname)) drawQr($('qr'), location.href); else $('qr').hidden = true;
  show('lobby');
}
function enterPlay() {
  audio.unlock(); audio.restart(); release();
  $('play').className = mode + (set.touch === 'swipe' ? ' swipe' : '');
  show('play'); layout();
}
function feedback(type, n) { audio.sfx(type, n); }

$('solo').onclick = startSolo;
$('create').onclick = () => startDuel(true, newRoom());
$('joinForm').onsubmit = e => {
  e.preventDefault();
  const code = cleanRoom($('code').value);
  if (code.length < 6) return note('Der Raumcode hat 6 Zeichen.');
  startDuel(false, code);
};
$('start').onclick = () => duel.startMatch();
$('leaveLobby').onclick = () => home();
$('share').onclick = async () => {
  const url = location.href;
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: 'FamilyBlocks', text: 'Duell gefällig?', url });
    await navigator.clipboard.writeText(url);
    $('share').textContent = 'Link kopiert';
  } catch (e) { if (e.name !== 'AbortError') $('share').textContent = 'Bitte den Raumcode abtippen'; }
  setTimeout(() => { $('share').textContent = 'Link kopieren'; }, 2500);
};

// ---------- Steuerung ----------
const active = () => game && !game.over && (mode === 'solo' ? !paused : duel.running && duel.count <= 0);
const act = {
  left: () => game.move(-1), right: () => game.move(1), cw: () => game.rotate(1), ccw: () => game.rotate(-1),
  drop: () => game.drop(), down: () => { game.soft = true; },
};
const held = new Map(); // Taste -> Zeit bis zur nächsten Wiederholung
function press(k) { if (active()) act[k](); if (['left', 'right', 'down'].includes(k)) held.set(k, 170); }
function lift(k) { held.delete(k); if (k === 'down' && game) game.soft = false; }
function release() { for (const k of [...held.keys()]) lift(k); }
function repeat(ms) {
  for (const k of ['left', 'right']) {
    if (!held.has(k)) continue;
    let t = held.get(k) - ms;
    while (t <= 0) { if (active()) act[k](); t += 45; }
    held.set(k, t);
  }
}
const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'down', ArrowUp: 'cw', x: 'cw', y: 'ccw', z: 'ccw', ' ': 'drop' };
const keyOf = e => KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
addEventListener('keydown', e => {
  if ($('play').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.toLowerCase() === 'p' || e.key === 'Escape') { if (!e.repeat) togglePause(); return; }
  const k = keyOf(e);
  if (!k || (k === 'drop' && e.target.closest?.('#overlay'))) return;
  e.preventDefault();
  if (!e.repeat) press(k);
});
addEventListener('keyup', e => { const k = keyOf(e); if (k) lift(k); });
addEventListener('blur', release);
for (const b of $('keys').children) {
  b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); press(b.dataset.k); };
  b.onpointerup = b.onpointercancel = () => lift(b.dataset.k);
  b.oncontextmenu = e => e.preventDefault();
}
let drag = null;
$('stage').addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || set.touch !== 'swipe' || e.target.closest('#overlay')) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, y0: e.clientY, t: performance.now(), moved: false };
  $('stage').setPointerCapture(e.pointerId);
});
$('stage').addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const step = Math.max(22, $('board').clientWidth / 11);
  while (Math.abs(e.clientX - drag.x) >= step) {
    const d = Math.sign(e.clientX - drag.x);
    if (active()) game.move(d);
    drag.x += d * step; drag.moved = true;
  }
  if (e.clientY - drag.y0 > 30) { drag.moved = true; if (active() && performance.now() - drag.t > 220) game.soft = true; }
});
for (const type of ['pointerup', 'pointercancel']) $('stage').addEventListener(type, e => {
  if (!drag || e.pointerId !== drag.id) return;
  const quick = performance.now() - drag.t < 260, down = e.clientY - drag.y0;
  if (game) game.soft = false;
  if (type === 'pointerup' && active()) {
    if (quick && down > 50) game.drop();
    else if (!drag.moved && quick) game.rotate(1);
  }
  drag = null;
});

// ---------- Pause ----------
function togglePause(to) {
  if (!game || (mode === 'solo' && game.over)) return;
  paused = to ?? !paused;
  if (paused) release();
  duel?.setPaused(paused);
}
$('pause').onclick = () => { togglePause(); $('pause').blur(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && game) togglePause(true); });
addEventListener('pagehide', () => duel?.close());

// ---------- Anzeige ----------
function layout() {
  const s = $('stage').getBoundingClientRect(), wide = innerWidth >= 700 && innerHeight > 480;
  const side = innerHeight <= 480 && innerWidth >= 560;
  const maxW = wide ? innerWidth - 340 : side ? innerWidth - 360 : s.width - (mode === 'duel' ? 24 : 8);
  const scale = Math.max(1, Math.min((s.height - 8) / 190, maxW / 110));
  // ganze Gerätepixel halten die Flicken scharf
  const r = devicePixelRatio || 1, px = Math.max(1 / r, Math.floor(scale * r) / r);
  $('board').style.width = 110 * px + 'px'; $('board').style.height = 190 * px + 'px';
  $('bar').style.height = 190 * px + 'px';
}
addEventListener('resize', () => { if (!$('play').hidden) layout(); });

let shown = '';
function overlay(title, text = '', buttons = [], cls = '') {
  const key = JSON.stringify([title, text, buttons.map(b => b[0]), cls]);
  if (key === shown) return;
  shown = key;
  const box = $('overlay');
  box.hidden = !title; box.className = cls; box.replaceChildren();
  if (!title) return;
  box.append(Object.assign(document.createElement('strong'), { textContent: title }));
  if (text) box.append(Object.assign(document.createElement('span'), { textContent: text }));
  buttons.forEach(([label, onclick], i) => box.append(Object.assign(document.createElement('button'), { textContent: label, onclick, className: i ? '' : 'main' })));
}
const END = ['Match beenden', () => home('Match ohne Wertung beendet.')];

function soloOverlay() {
  if (game.over) {
    if (!counted) {
      counted = true; game.record = game.score > set.best;
      if (game.record) { set.best = game.score; save(); }
      audio.sfx(game.record ? 'win' : 'lose');
    }
    return overlay(game.record ? 'Neuer Highscore!' : 'Runde vorbei', `${game.score} Punkte, ${game.lines} Reihen. Bestwert: ${set.best}`, [['Noch einmal', startSolo], ['Zum Start', () => home()]]);
  }
  if (paused) return overlay('Pause', `Bestwert: ${set.best}`, [['Weiter', () => togglePause(false)], ['Zum Start', () => home()]]);
  overlay('');
}
let cheered = 0;
function duelOverlay() {
  const d = duel, m = d.match, them = d.peer.name;
  if (d.left) return overlay(`${them} ist gegangen`, '', [['Zum Start', () => home()]]);
  if (m.phase === 'over' || m.phase === 'done') {
    const won = m.winner === d.side;
    if (cheered !== m.key) { cheered = m.key; audio.sfx(won ? 'win' : 'lose'); }
  }
  if (m.phase === 'done') {
    const won = m.winner === d.side, asked = d.rematch === m.key;
    const text = `${m.wins[d.side]} : ${m.wins[1 - d.side]}` + (asked ? ` – warte auf ${them}` : d.peer.rematch === m.key ? ` – ${them} will Revanche!` : '');
    return overlay(won ? 'Match gewonnen!' : `${them} gewinnt das Match`, text, [...(asked ? [] : [['Revanche', () => d.askRematch()]]), ['Zum Start', () => home()]]);
  }
  if (paused) return overlay('Pause', `${them} wartet auf dich.`, [['Weiter', () => togglePause(false)], END]);
  if (!d.connected || d.peer.paused) {
    const late = d.waited > 30000, gone = !d.connected;
    return overlay(gone ? 'Verbindung unterbrochen' : `${them} macht Pause`,
      late ? `${them} ist seit über 30 Sekunden weg.` : `Das Spiel wartet auf ${them}.`,
      late ? [['Weiter warten', () => { d.waitSince = Date.now(); }], END] : []);
  }
  if (m.phase === 'over') return overlay(m.winner === d.side ? 'Runde gewonnen!' : `Runde an ${them}`, `${m.wins[d.side]} : ${m.wins[1 - d.side]} – gleich geht es weiter`);
  if (d.count > 0) return overlay(String(Math.ceil(d.count / 1000)), '', [], 'count');
  overlay('');
}
function lobbyView() {
  const d = duel, peer = d.connected ? d.peer.name : null;
  $('start').hidden = !(d.host && peer);
  $('lobbyNote').textContent = d.left ? 'Die andere Person ist gegangen.' : d.full ? 'In diesem Raum spielen schon zwei.'
    : !d.link.online ? 'Verbinde mit dem Internet …'
    : d.host ? (peer ? `${peer} ist da.` : 'Schicke den Link oder nenne den Code. Warte auf Mitspieler …')
    : peer ? `Verbunden mit ${peer}. Gleich geht es los …` : Date.now() - joinedAt > 6000 ? 'Noch niemand da. Stimmt der Code?' : 'Suche den Raum …';
}

let last = performance.now();
function frame(now) {
  const ms = Math.min(now - last, 100); last = now;
  requestAnimationFrame(frame);
  if (!mode) return;
  if (mode === 'duel' && !game) return lobbyView();
  if (mode === 'solo') { if (!paused) game.tick(ms); } else duel.tick(ms);
  game = duel ? duel.game : game;
  repeat(ms);
  if (held.has('down') && active()) game.soft = game.soft || game.cur?.y > 3;
  audio.music(active() && set.music, game.speed);
  drawGame($('board'), game, set.ghost, now);
  drawNext($('next'), game.queued);
  $('lines').textContent = mode === 'duel' ? `${game.lines}/30` : game.lines;
  $('pace').textContent = game.speed; $('score').textContent = game.score;
  if (duel) {
    const p = duel.peer, w = duel.match.wins, dots = n => '●'.repeat(n) + '○'.repeat(WINS - n);
    $('rivalName').textContent = p.name; $('rivalLines').textContent = `${p.lines}/30 Reihen`;
    $('wins').textContent = `Du ${dots(w[duel.side])}  ${dots(w[1 - duel.side])}`;
    $('bar').firstChild.style.height = p.height / 19 * 100 + '%';
    if (p.board && p.key === duel.match.key) drawBoard($('rivalBoard'), p.board);
    duelOverlay();
  } else soloOverlay();
}
requestAnimationFrame(frame);

const invite = cleanRoom(new URLSearchParams(location.hash.slice(1)).get('raum') || '');
if (invite.length === 6) { $('code').value = invite; note('Du bist eingeladen. Tippe auf „Beitreten“.'); }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
