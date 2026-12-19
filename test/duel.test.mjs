import test from 'node:test';
import assert from 'node:assert/strict';
import { Duel } from '../js/duel.js';

// Gemeinsamer Raum mit sofortiger Zustellung; `drop` simuliert verlorene Nachrichten.
function setup(t) {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1e6 });
  const seats = new Set(), net = { down: false, loss: 0 };
  const open = f => { seats.add(f); return {
    send: m => { if (net.down || Math.random() < net.loss) return; const s = structuredClone(m); for (const g of [...seats]) if (g !== f) g(s); },
    close: () => seats.delete(f) }; };
  const make = (host, name, speed = 0) => new Duel({ host, open, me: () => ({ name, speed }), onGame() {} });
  const go = ms => { for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100); };
  return { make, go, net };
}
const flush = () => new Promise(r => setImmediate(r));

test('ganzes Match, Revanche, gleiche Steine', async t => {
  const { make, go } = setup(t), a = make(true, 'A', 3), b = make(false, 'B', 0);
  go(1000); assert.ok(a.connected && b.connected);
  a.startMatch();
  assert.equal(a.game.queued.id, b.game.queued.id);
  assert.equal(a.game.speed, 3); assert.equal(b.game.speed, 0);
  for (let i = 1; i <= 3; i++) {
    assert.equal(a.match.round, i);
    b.game.lose(); await flush();
    assert.deepEqual(b.match.wins, [i, 0]);
    go(5500);
  }
  assert.equal(a.match.phase, 'done'); assert.equal(b.match.phase, 'done');
  b.askRematch(); go(1000); assert.equal(a.match.phase, 'done');
  a.askRematch(); go(1000); assert.equal(a.match.phase, 'play'); assert.deepEqual(b.match.wins, [0, 0]);
  a.close(); assert.ok(b.left); b.close();
});
test('Angriffe kommen trotz Nachrichtenverlust genau einmal an', async t => {
  const { make, go, net } = setup(t), a = make(true, 'A'), b = make(false, 'B');
  go(1000); a.startMatch(); net.loss = 0.5;
  for (let i = 0; i < 10; i++) { b.game.sent += 2; go(400); }
  net.loss = 0; go(1000);
  assert.equal(a.game.pending, 20); assert.equal(b.game.pending, 0);
  a.close(); b.close();
});
test('30 Reihen des Gastes gewinnen', async t => {
  const { make, go } = setup(t), a = make(true, 'A'), b = make(false, 'B');
  go(1000); a.startMatch(); b.game.lines = 30; b.game.won = true; go(800);
  assert.equal(a.match.winner, 1); assert.deepEqual(b.match.wins, [0, 1]);
  a.close(); b.close();
});
test('Abbruch hält beide an, danach geht es weiter', t => {
  const { make, go, net } = setup(t), a = make(true, 'A'), b = make(false, 'B');
  go(1000); a.startMatch(); net.down = true; go(5000);
  assert.ok(!a.running && !b.running); go(32000); assert.ok(a.waited > 30000);
  net.down = false; go(1000); assert.ok(a.running && b.running); assert.equal(a.waited, 0);
  b.setPaused(true); assert.ok(!a.running); b.setPaused(false); assert.ok(a.running);
  a.close(); b.close();
});
test('dritte Person wird abgewiesen, neu geladener Gast kommt zurück', t => {
  const { make, go } = setup(t), a = make(true, 'A'), b = make(false, 'B');
  go(1000); a.startMatch();
  const c = make(false, 'C'); go(1000); assert.ok(c.full); assert.ok(!c.connected); assert.equal(a.peer.name, 'B'); c.close();
  assert.ok(a.connected && !a.left);
  clearInterval(b.timer); b.link.close(); go(5000); // Absturz ohne Abschied
  const key = a.match.key, b2 = make(false, 'B'); go(1000);
  assert.notEqual(a.match.key, key); assert.equal(a.match.round, 1); assert.ok(a.running && b2.running);
  a.close(); b2.close();
});
