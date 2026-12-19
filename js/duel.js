// Duell-Ablauf. Jeder schickt regelmäßig seinen ganzen Stand, darum schadet eine verlorene
// Nachricht nicht. Der Gastgeber entscheidet über Rundenstart und Rundensieg.
import { Game, GOAL, ROWS, TOTAL } from './engine.js';

export const WINS = 3;
const STALE = 3500, NEXT_ROUND = 4500, COUNTDOWN = 3000;
const rand = () => Math.floor(Math.random() * 2 ** 31);

export class Duel {
  constructor({ host, fives = true, open, me, onGame }) {
    Object.assign(this, { host, me, onGame });
    this.id = rand().toString(36) + rand().toString(36);
    this.match = { key: 0, seed: 0, fives, round: 0, phase: 'lobby', wins: [0, 0], winner: null };
    this.peer = null; this.seen = 0; this.peerId = null;
    this.game = null; this.count = 0; this.got = 0;
    this.paused = false; this.rematch = 0; this.full = false; this.left = false;
    this.waitSince = 0; this.overAt = 0;
    this.link = open(m => this.receive(m));
    this.timer = setInterval(() => this.beat(), 400);
    this.send();
  }
  get side() { return this.host ? 0 : 1; }
  get connected() { return !!this.peer && !this.left && Date.now() - this.seen < STALE; }
  get running() { return this.match.phase === 'play' && this.connected && !this.paused && !this.peer.paused; }
  get waited() { return this.waitSince ? Date.now() - this.waitSince : 0; }

  send() {
    const g = this.game;
    this.link.send({
      from: this.id, host: this.host, to: this.peerId, ...this.me(),
      paused: this.paused, rematch: this.rematch, key: this.match.key,
      match: this.host ? this.match : undefined,
      lines: g?.lines ?? 0, sent: g?.sent ?? 0, out: !!g?.out, height: g?.height ?? 0,
      board: g ? g.board.slice(TOTAL - ROWS).map(r => r.map(c => c.toString(36)).join('')).join('') : '',
    });
  }
  receive(m) {
    if (m.from === this.id || m.host === this.host || this.left) return;
    if (m.to && m.to !== this.id) {
      // Gastgeber spricht mit jemand anderem: Raum ist belegt.
      if (!this.host && !this.peer) this.full = true;
      return;
    }
    if (m.bye) { if (m.from === this.peerId) this.left = true; return; }
    let replaced = false;
    if (this.peerId !== m.from) {
      if (this.peerId && this.connected) return;
      replaced = !!this.peerId;
      this.peerId = m.from;
    }
    this.full = false;
    this.peer = m; this.seen = Date.now();
    if (this.host) {
      // Gast hat die Seite neu geladen: laufende Runde für beide neu beginnen.
      if (replaced && this.match.phase === 'play') this.startRound(false);
    } else if (m.match.key !== this.match.key) {
      this.match = m.match; this.begin();
    } else this.match = m.match;
    if (m.key === this.match.key && this.game && m.sent > this.got) {
      this.game.receive(m.sent - this.got); this.got = m.sent;
    }
    this.judge();
  }
  startMatch() { Object.assign(this.match, { wins: [0, 0], round: 0 }); this.startRound(); }
  startRound(next = true) {
    this.match = { ...this.match, key: rand() + 1, seed: rand(), phase: 'play', winner: null,
      round: this.match.round + (next ? 1 : 0) };
    this.begin(); this.send();
  }
  begin() {
    this.got = 0; this.count = COUNTDOWN; this.waitSince = 0;
    this.game = new Game({ seed: this.match.seed, fives: this.match.fives, speed: this.me().speed, goal: GOAL,
      on: (type, n) => { this.onGame(type, n); if (['cleared', 'out', 'won', 'garbage', 'lock'].includes(type)) queueMicrotask(() => { this.send(); this.judge(); }); } });
    this.onGame('begin');
  }
  judge() {
    const { match: m, game: g, peer: p } = this;
    if (!this.host || m.phase !== 'play' || !g || !p) return;
    const same = p.key === m.key;
    let winner = null;
    if (g.out) winner = 1;
    else if (same && p.out) winner = 0;
    else if (g.won) winner = 0;
    else if (same && p.lines >= GOAL) winner = 1;
    if (winner === null) return;
    const wins = [...m.wins]; wins[winner]++;
    this.match = { ...m, wins, winner, phase: wins[winner] >= WINS ? 'done' : 'over' };
    this.overAt = Date.now(); this.send();
  }
  beat() {
    if (this.host && this.connected && !this.paused && !this.peer.paused) {
      if (this.match.phase === 'over' && Date.now() - this.overAt > NEXT_ROUND) this.startRound();
      if (this.match.phase === 'done' && this.rematch === this.match.key && this.peer.rematch === this.match.key) this.startMatch();
    }
    const stuck = this.peer && this.match.phase !== 'lobby' && (!this.connected || this.paused || this.peer.paused);
    if (!stuck) this.waitSince = 0; else this.waitSince ||= Date.now();
    this.send();
  }
  tick(ms) {
    if (!this.running) return;
    if (this.count > 0) {
      const before = Math.ceil(this.count / 1000);
      this.count -= ms;
      if (Math.ceil(this.count / 1000) !== before) this.onGame('count');
    } else this.game.tick(ms);
  }
  setPaused(p) { if (this.paused !== p) { this.paused = p; this.send(); } }
  askRematch() { this.rematch = this.match.key; this.send(); }
  close() {
    clearInterval(this.timer);
    this.link.send({ from: this.id, host: this.host, to: this.peerId, bye: true });
    this.link.close();
  }
}
