import test from 'node:test';
import assert from 'node:assert/strict';
import { openRealtime } from '../js/net.js';
import { qr, ecc, mul } from '../js/qr.js';

test('Realtime: beitreten, senden, empfangen, nach Abbruch neu verbinden', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const socks = [], got = [];
  class Fake { constructor(u) { this.url = u; this.out = []; this.readyState = 1; socks.push(this); } send(s) { this.out.push(JSON.parse(s)); } close() { this.readyState = 3; } }
  const link = openRealtime({ url: 'https://x.supabase.co', key: 'k' }, 'ABCDEF', m => got.push(m), Fake);
  const say = (s, m) => s.onmessage({ data: JSON.stringify(m) });
  let s = socks[0];
  assert.ok(s.url.startsWith('wss://x.supabase.co/realtime/v1/websocket?apikey=k'));
  s.onopen(); link.send({ a: 1 }); assert.equal(s.out.length, 1);
  const { topic, ref } = s.out[0];
  say(s, { topic, event: 'phx_reply', ref, payload: { status: 'ok' } }); assert.ok(link.online);
  link.send({ a: 2 }); assert.deepEqual(s.out[1].payload.payload, { a: 2 });
  say(s, { topic, event: 'broadcast', payload: { event: 'stand', payload: { b: 1 } } }); assert.deepEqual(got, [{ b: 1 }]);
  t.mock.timers.tick(20000); t.mock.timers.tick(20000); assert.ok(!link.online); // Herzschlag unbeantwortet
  t.mock.timers.tick(1000); assert.equal(socks.length, 2);
  link.close(); socks[1].onclose(); t.mock.timers.tick(60000); assert.equal(socks.length, 2);
});
test('QR-Code lässt sich zurücklesen', () => {
  // Bekannter Vektor aus der QR-Norm gibt es nur für andere Versionen; darum Syndrome und Rücklesen prüfen.
  const url = 'https://beispiel.github.io/familyblocks/#raum=ABC234', m = qr(url), n = 33;
  const fixed = (r, c) => (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9) || r === 6 || c === 6 || (Math.abs(r - 26) < 3 && Math.abs(c - 26) < 3);
  let bits = '', dir = -1, r = n - 1;
  for (let c = n - 1; c > 0; c -= 2) {
    if (c === 6) c = 5;
    for (; r >= 0 && r < n; r += dir) for (const x of [c, c - 1]) if (!fixed(r, x)) bits += m[r][x] ^ ((r + x) % 2 ? 0 : 1);
    dir = -dir; r += dir;
  }
  assert.equal(bits.length, 807);
  const words = bits.match(/.{8}/g).map(b => parseInt(b, 2));
  let x = 1;
  for (let i = 0; i < 20; i++) { assert.equal(words.reduce((s, w) => mul(s, x) ^ w, 0), 0); x = mul(x, 2); }
  const len = parseInt(bits.slice(4, 12), 2);
  assert.equal(String.fromCharCode(...bits.slice(12, 12 + len * 8).match(/.{8}/g).map(b => parseInt(b, 2))), url);
  assert.ok(m.flat().every(v => v === 0 || v === 1)); assert.equal(qr('x'.repeat(79)), null); assert.equal(ecc(Array(80).fill(0)).length, 20);
});
