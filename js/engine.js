// Spielregeln von FamilyBlocks – ohne Browser-Abhängigkeiten, daher direkt testbar.
export const COLS = 11, ROWS = 19, HIDDEN = 3, TOTAL = ROWS + HIDDEN;
export const GOAL = 30;
export const GARBAGE = 11;

// Eigener Steinsatz: 3, 4 und 5 Kästchen. `w` ist die Häufigkeit innerhalb der Gruppe.
export const PIECES = [
  { name: 'Steg',     w: 1, m: ['000', '111', '000'] },
  { name: 'Ecke',     w: 2, m: ['10', '11'] },
  { name: 'Haken',    w: 4, m: ['001', '111', '000'] },
  { name: 'Griff',    w: 4, m: ['100', '111', '000'] },
  { name: 'Kissen',   w: 4, m: ['11', '11'] },
  { name: 'Sessel',   w: 3, m: ['110', '111', '000'] },
  { name: 'Sofa',     w: 3, m: ['011', '111', '000'] },
  { name: 'Wanne',    w: 2, m: ['101', '111', '000'] },
  { name: 'Regal',    w: 2, m: ['100', '100', '111'] },
  { name: 'Balken',   w: 2, m: ['00000', '00000', '11111', '00000', '00000'] },
].map((p, i) => ({ ...p, id: i + 1, five: i >= 5, m: p.m.map(r => [...r].map(Number)) }));

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Die Folge hängt nur von Startwert und Position ab: Beide Spieler bekommen dieselben Steine.
export function sequence(seed, fives) {
  const rand = rng(seed);
  let n = 0, last = -1;
  const pick = () => {
    // Der lange Balken kommt auch ohne die übrigen großen Steine ab und zu.
    if (!fives && rand() < 0.08) return PIECES[9];
    const five = fives && rand() < Math.min(0.08 + n * 0.003, 0.35);
    const group = PIECES.filter(p => p.five === five);
    let r = rand() * group.reduce((s, p) => s + p.w, 0);
    return group.find(p => (r -= p.w) < 0) || group[0];
  };
  return () => {
    let p = pick();
    if (p.id === last) p = pick();
    last = p.id; n++;
    return p;
  };
}

export const turn = (m, dir) => m.map((_, y) => m.map((_, x) =>
  dir > 0 ? m[m.length - 1 - x][y] : m[x][m.length - 1 - y]));

export const attackFor = rows => (rows < 2 ? 0 : rows === 2 ? 1 : rows === 3 ? 2 : 4);
export const fallTime = speed => Math.max(70, 900 * 0.83 ** speed);

const LOCK = 450, CLEAR = 260;
const emptyRow = () => Array(COLS).fill(0);

export class Game {
  constructor({ seed, speed = 0, fives = true, goal = 0, on = () => {} }) {
    Object.assign(this, { startSpeed: speed, goal, on });
    this.next = sequence(seed, fives);
    this.board = Array.from({ length: TOTAL }, emptyRow);
    this.lines = 0; this.score = 0; this.sent = 0; this.pending = 0;
    this.out = false; this.won = false; this.soft = false;
    this.clearing = null; this.fall = 0; this.lock = 0; this.resets = 0;
    this.queued = this.next();
    this.spawn();
  }
  get speed() { return Math.min(15, this.startSpeed + Math.floor(this.lines / 10)); }
  get over() { return this.out || this.won; }
  get height() {
    const top = this.board.findIndex(r => r.some(Boolean));
    return top < 0 ? 0 : Math.min(ROWS, TOTAL - top);
  }
  fits(m, x, y) {
    return m.every((row, dy) => row.every((c, dx) => !c ||
      (x + dx >= 0 && x + dx < COLS && y + dy >= 0 && y + dy < TOTAL && !this.board[y + dy][x + dx])));
  }
  spawn() {
    const p = this.queued;
    this.queued = this.next();
    const lowest = p.m.reduce((a, r, i) => (r.some(Boolean) ? i : a), 0);
    this.cur = { id: p.id, m: p.m, x: Math.floor((COLS - p.m.length) / 2), y: HIDDEN - lowest };
    this.fall = this.lock = this.resets = 0;
    this.soft = false;
    if (!this.fits(p.m, this.cur.x, this.cur.y)) this.lose();
  }
  lose() { if (!this.over) { this.out = true; this.cur = null; this.on('out'); } }
  touched() { if (this.lock && this.resets++ < 12) this.lock = 0; }
  move(dx) {
    const c = this.cur;
    if (!c || !this.fits(c.m, c.x + dx, c.y)) return false;
    c.x += dx; this.touched(); this.on('move'); return true;
  }
  rotate(dir) {
    const c = this.cur;
    if (!c) return false;
    const m = turn(c.m, dir);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, -1], [2, 0], [-2, 0], [0, -2]]) {
      if (this.fits(m, c.x + dx, c.y + dy)) {
        c.m = m; c.x += dx; c.y += dy; this.touched(); this.on('turn'); return true;
      }
    }
    return false;
  }
  ghostY() { let y = this.cur.y; while (this.fits(this.cur.m, this.cur.x, y + 1)) y++; return y; }
  drop() {
    if (!this.cur) return;
    const y = this.ghostY();
    this.score += y - this.cur.y;
    this.cur.y = y; this.settle();
  }
  receive(n) { this.pending += n; }
  settle() {
    const { m, x, y, id } = this.cur;
    m.forEach((r, dy) => r.forEach((c, dx) => { if (c) this.board[y + dy][x + dx] = id; }));
    this.cur = null;
    this.on('lock');
    const rows = this.board.flatMap((r, i) => (r.every(Boolean) ? [i] : []));
    if (rows.length) { this.clearing = { rows, t: 0 }; this.on('clear', rows.length); }
    else this.advance();
  }
  finishClear() {
    const { rows } = this.clearing, n = rows.length;
    this.clearing = null;
    this.score += 50 * n * n * (this.speed + 1);
    this.board = this.board.filter((_, i) => !rows.includes(i));
    while (this.board.length < TOTAL) this.board.unshift(emptyRow());
    this.lines += n;
    this.sent += attackFor(n);
    this.on('cleared', n);
    if (this.goal && this.lines >= this.goal) { this.won = true; this.on('won'); return; }
    this.advance();
  }
  advance() {
    if (this.pending) {
      const hole = Math.floor(Math.random() * COLS);
      let burst = false;
      for (let n = Math.min(this.pending, TOTAL); n > 0; n--) {
        burst ||= this.board.shift().some(Boolean);
        this.board.push(Array.from({ length: COLS }, (_, x) => (x === hole ? 0 : GARBAGE)));
      }
      this.pending = 0;
      this.on('garbage');
      if (burst) return this.lose();
    }
    this.spawn();
  }
  tick(ms) {
    if (this.over) return;
    if (this.clearing) {
      if ((this.clearing.t += ms) >= CLEAR) this.finishClear();
      return;
    }
    const c = this.cur;
    if (!this.fits(c.m, c.x, c.y + 1)) {
      this.fall = 0;
      if ((this.lock += ms) >= LOCK || this.resets > 12) this.settle();
      return;
    }
    const step = this.soft ? Math.min(45, fallTime(this.speed)) : fallTime(this.speed);
    this.fall += ms;
    while (this.fall >= step && this.fits(c.m, c.x, c.y + 1)) {
      this.fall -= step; c.y++; this.lock = 0;
      if (this.soft) this.score++;
    }
  }
}
