// Übertragung zwischen zwei Spielern. Beide Wege haben dieselbe Form:
// open(raum, empfangen) -> { send(nachricht), close(), online }
import { REALTIME } from './config.js';

function openLocal(room, receive) {
  const ch = new BroadcastChannel('familyblocks-' + room);
  ch.onmessage = e => receive(e.data);
  return { online: true, send: m => ch.postMessage(m), close: () => ch.close() };
}

// Supabase Realtime (Protokoll 1.0.0): nur flüchtige Nachrichten, es wird nichts gespeichert.
export function openRealtime({ url, key }, room, receive, Socket = WebSocket) {
  const topic = 'realtime:familyblocks-' + room;
  const link = { online: false, send, close };
  let ws, ref = 0, joinRef, beat, retry, tries = 0, closed = false;
  const push = (event, payload, t = topic) => {
    const id = String(++ref);
    if (event === 'phx_join') joinRef = id;
    ws.send(JSON.stringify({ topic: t, event, payload, ref: id, ...(t === topic && { join_ref: joinRef }) }));
  };
  function connect() {
    const mine = ws = new Socket(`${url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`);
    let alive = true, answered = true;
    const lost = () => {
      if (!alive) return;
      alive = link.online = false;
      clearInterval(beat);
      try { mine.close(); } catch { /* schon zu */ }
      if (!closed) retry = setTimeout(connect, [1000, 2000, 5000, 10000][Math.min(tries++, 3)]);
    };
    mine.onopen = () => {
      push('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } });
      beat = setInterval(() => {
        if (!answered) return lost();
        answered = false; push('heartbeat', {}, 'phoenix');
      }, 20000);
    };
    mine.onmessage = e => {
      if (!alive) return;
      const m = JSON.parse(e.data);
      if (m.topic === 'phoenix') { answered = true; return; }
      if (m.topic !== topic) return;
      if (m.event === 'broadcast' && m.payload.event === 'stand') receive(m.payload.payload);
      else if (m.event === 'phx_reply' && m.ref === joinRef) {
        if (m.payload.status === 'ok') { link.online = true; tries = 0; } else lost();
      } else if (m.event === 'phx_error' || m.event === 'phx_close') lost();
    };
    mine.onclose = mine.onerror = lost;
  }
  function send(m) { if (link.online && ws.readyState === 1) push('broadcast', { type: 'broadcast', event: 'stand', payload: m }); }
  function close() { closed = true; link.online = false; clearInterval(beat); clearTimeout(retry); ws.close(); }
  connect();
  return link;
}

export const open = (room, receive) => (REALTIME.url ? openRealtime(REALTIME, room, receive) : openLocal(room, receive));

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newRoom = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => ABC[b % ABC.length]).join('');
export const cleanRoom = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
