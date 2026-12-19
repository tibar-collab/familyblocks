// Zeichnet Stoffflicken statt einfarbiger Klötze: jeder Stein hat Farbe und Webmuster.
import { COLS, ROWS, HIDDEN, GARBAGE } from './engine.js';
export const CELL = 10;

const LOOK = [null,
  ['#6cb4ee', '#b9defa', (x, y) => y % 3 === 1],
  ['#f2b63c', '#fbe09a', (x, y) => (x + y) % 4 === 0],
  ['#ef6f5e', '#fbb5a8', (x, y) => x % 3 === 1],
  ['#3fa796', '#9bdccb', (x, y) => x % 3 === 1 && y % 3 === 1],
  ['#f39ac1', '#fdd5e5', (x, y) => (x >> 1) + (y >> 1) & 1],
  ['#a9cf54', '#dcf0a6', (x, y) => (x - y + 12) % 4 === 0],
  ['#a58be0', '#d8c9fb', (x, y) => x === y || x === 7 - y],
  ['#e8894a', '#fccb9f', (x, y) => y % 4 < 2],
  ['#5a78d6', '#b2c3fa', (x, y) => x % 4 === 1 || y % 4 === 1],
  ['#f3e3c3', '#c98b6b', (x, y) => Math.abs(x - 3.5) + Math.abs(y - 3.5) < 2.5],
  ['#6b5f7c', '#857896', (x, y) => (x * 3 + y * 5) % 7 === 0],
];
const tiles = LOOK.map(look => {
  if (!look) return null;
  const c = Object.assign(document.createElement('canvas'), { width: CELL, height: CELL });
  const g = c.getContext('2d');
  g.fillStyle = look[0]; g.fillRect(0, 0, CELL, CELL);
  g.fillStyle = look[1];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (look[2](x, y)) g.fillRect(x + 1, y + 1, 1, 1);
  g.fillStyle = 'rgba(26,18,40,.55)';
  g.fillRect(0, CELL - 1, CELL, 1); g.fillRect(CELL - 1, 0, 1, CELL);
  return c;
});
const tile = (g, id, x, y) => tiles[id] && g.drawImage(tiles[id], x * CELL, y * CELL);

function ground(g) {
  g.fillStyle = '#1a1228'; g.fillRect(0, 0, COLS * CELL, ROWS * CELL);
  g.fillStyle = '#2c2040';
  for (let y = 1; y < ROWS; y++) for (let x = 1; x < COLS; x++) g.fillRect(x * CELL - 1, y * CELL - 1, 1, 1);
}
export function drawGame(canvas, game, ghost, time) {
  const g = canvas.getContext('2d');
  ground(g);
  if (!game) return;
  const gone = game.clearing?.rows || [];
  for (let y = HIDDEN; y < game.board.length; y++) {
    const wipe = gone.includes(y) ? Math.floor(game.clearing.t / 260 * (COLS / 2 + 1)) : -1;
    game.board[y].forEach((id, x) => {
      if (wipe >= 0 && Math.abs(x - (COLS >> 1)) < wipe) return;
      tile(g, id, x, y - HIDDEN);
    });
  }
  const c = game.cur;
  if (c) {
    const each = f => c.m.forEach((r, y) => r.forEach((v, x) => v && f(c.x + x, y)));
    if (ghost) {
      const gy = game.ghostY();
      g.fillStyle = LOOK[c.id][0];
      // Landehilfe als Nahtstiche
      each((x, y) => { const px = x * CELL, py = (gy + y - HIDDEN) * CELL;
        for (let i = 1; i < 9; i += 3) { g.fillRect(px + i, py, 2, 1); g.fillRect(px + i, py + 8, 2, 1); g.fillRect(px, py + i, 1, 2); g.fillRect(px + 8, py + i, 1, 2); } });
    }
    each((x, y) => tile(g, c.id, x, c.y + y - HIDDEN));
  }
  if (game.pending) { // rote Naht am Rand: so viele Störreihen kommen gleich
    g.fillStyle = Math.floor(time / 200) % 2 ? '#ff5a5f' : '#ffd2c9';
    const h = Math.min(game.pending, ROWS) * CELL;
    g.fillRect(0, ROWS * CELL - h, 2, h);
  }
}
export function drawBoard(canvas, text) {
  const g = canvas.getContext('2d');
  ground(g);
  [...text].forEach((c, i) => tile(g, parseInt(c, 36), i % COLS, Math.floor(i / COLS)));
}
export function drawNext(canvas, piece) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (!piece) return;
  const cells = piece.m.flatMap((r, y) => r.flatMap((v, x) => (v ? [[x, y]] : [])));
  const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
  const ox = (canvas.width / CELL - (Math.max(...xs) + Math.min(...xs) + 1)) / 2;
  const oy = (canvas.height / CELL - (Math.max(...ys) + Math.min(...ys) + 1)) / 2;
  cells.forEach(([x, y]) => tile(g, piece.id, x + ox, y + oy));
}

const FONT = {
  F: '1111 1000 1110 1000 1000', A: '0110 1001 1111 1001 1001', M: '10001 11011 10101 10001 10001',
  I: '1 1 1 1 1', L: '100 100 100 100 111', Y: '101 101 010 010 010', B: '1110 1001 1110 1001 1110',
  O: '0110 1001 1001 1001 0110', C: '0111 1000 1000 1000 0111', K: '1001 1010 1100 1010 1001', S: '0111 1000 0110 0001 1110',
};
export function drawLogo(canvas) {
  const words = ['FAMILY', 'BLOCKS'].map(w => [...w].map(ch => FONT[ch].split(' ')));
  const width = w => w.reduce((s, l) => s + l[0].length + 1, -1);
  const cols = Math.max(...words.map(width));
  canvas.width = cols * CELL; canvas.height = 11 * CELL;
  const g = canvas.getContext('2d');
  words.forEach((w, row) => {
    let x = Math.floor((cols - width(w)) / 2);
    w.forEach((l, i) => {
      l.forEach((r, dy) => [...r].forEach((v, dx) => v === '1' && tile(g, [3, 2, 4, 1, 5, 8, 7, 6, 3, 2, 1, 5][row * 6 + i], x + dx, row * 6 + dy)));
      x += l[0].length + 1;
    });
  });
}
