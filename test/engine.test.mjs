import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, COLS, TOTAL, PIECES, GARBAGE, sequence, attackFor, turn } from '../js/engine.js';

const take = (f, n) => Array.from({ length: n }, () => f().id);
const game = (o = {}) => new Game({ seed: 7, ...o });
const fill = (g, rows, gap) => { for (let i = 1; i <= rows; i++) g.board[TOTAL - i] = Array.from({ length: COLS }, (_, x) => (x === gap ? 0 : 1)); };
const beam = g => { g.cur = { id: 10, m: turn(PIECES[9].m, 1), x: -2, y: 0 }; };

test('gleicher Startwert ergibt gleiche Steinfolge', () => {
  assert.deepEqual(take(sequence(42, true), 300), take(sequence(42, true), 300));
});
test('5er lassen sich abschalten und werden sonst häufiger', () => {
  const easy = take(sequence(1, false), 4000), beams = easy.filter(id => id === 10).length / 4000;
  assert.ok(easy.every(id => id <= 5 || id === 10)); assert.ok(beams > 0.05 && beams < 0.1, String(beams));
  const many = take(sequence(1, true), 4000).filter(id => id > 5).length / 4000;
  assert.ok(many > 0.28 && many < 0.4, String(many));
});
test('Angriffstabelle', () => assert.deepEqual([1, 2, 3, 4, 5].map(attackFor), [0, 1, 2, 4, 4]));
test('Reihen räumen, zählen und angreifen', () => {
  const g = game(); fill(g, 4, 0); beam(g); g.drop(); g.tick(1000);
  assert.equal(g.lines, 4); assert.equal(g.sent, 4);
  assert.equal(g.board[TOTAL - 1].filter(Boolean).length, 1);
});
test('Störreihen kommen nach dem Ablegen von unten', () => {
  const g = game(); g.receive(2); g.drop();
  const row = g.board[TOTAL - 1];
  assert.equal(row.filter(c => c === GARBAGE).length, COLS - 1);
  assert.deepEqual(row, g.board[TOTAL - 2]); assert.equal(g.pending, 0);
});
test('30 Reihen gewinnen', () => {
  const g = game({ goal: 30 }); g.lines = 28; fill(g, 4, 0); beam(g); g.drop(); g.tick(1000);
  assert.ok(g.won && !g.out);
});
test('volles Feld verliert, auch durch Störreihen', () => {
  const g = game(); for (let i = 0; i < 200 && !g.over; i++) { g.drop(); g.tick(1000); }
  assert.ok(g.out);
  const h = game(); h.receive(99); h.drop(); assert.ok(h.out);
});
test('Zufallsspiel bleibt immer gültig', () => {
  for (let seed = 1; seed < 150; seed++) {
    const g = game({ seed, speed: seed % 10 });
    for (let i = 0; i < 3000 && !g.over; i++) {
      [() => g.move(1), () => g.move(-1), () => g.rotate(1), () => g.rotate(-1), () => g.drop(), () => g.tick(300)][Math.floor(Math.random() * 6)]();
      assert.equal(g.board.length, TOTAL);
      if (g.cur) assert.ok(g.fits(g.cur.m, g.cur.x, g.cur.y));
    }
  }
});
