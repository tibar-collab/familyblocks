// Kleiner QR-Erzeuger: feste Version 4, Fehlerkorrektur L, Maske 0. Reicht für Links bis 78 Zeichen.
const N = 33, DATA = 80, ECC = 20;
const EXP = [], LOG = [];
for (let i = 0, v = 1; i < 255; i++) { EXP[i] = v; LOG[v] = i; v <<= 1; if (v > 255) v ^= 0x11d; }
export const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

export function ecc(data) {
  let gen = [1];
  for (let i = 0; i < ECC; i++) {
    const next = Array(gen.length + 1).fill(0);
    gen.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]); });
    gen = next;
  }
  const rest = [...data, ...Array(ECC).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = rest[i]; gen.forEach((c, j) => { rest[i + j] ^= mul(c, f); }); }
  return rest.slice(data.length);
}
export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > DATA - 2) return null;
  let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map(b => b.toString(2).padStart(8, '0')).join('') + '0000';
  const data = bits.match(/.{8}/g).map(b => parseInt(b, 2));
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  bits = [...data, ...ecc(data)].map(b => b.toString(2).padStart(8, '0')).join('');

  const m = Array.from({ length: N }, () => Array(N).fill(null));
  const put = (r, c, v) => { if (r >= 0 && c >= 0 && r < N && c < N) m[r][c] = v ? 1 : 0; };
  for (const [r0, c0] of [[0, 0], [0, N - 7], [N - 7, 0]])
    for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) {
      const d = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      put(r0 + r, c0 + c, d !== 2 && d !== 4);
    }
  for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) put(26 + r, 26 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < N - 8; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  [...'111011111000100'].forEach((b, i) => {
    const v = +b;
    if (i < 6) put(8, i, v); else if (i === 6) put(8, 7, v); else if (i === 7) put(8, 8, v); else if (i === 8) put(7, 8, v); else put(14 - i, 8, v);
    if (i < 7) put(N - 1 - i, 8, v); else put(8, N - 15 + i, v);
  });
  put(N - 8, 8, 1);
  let i = 0, up = true;
  for (let c = N - 1; c > 0; c -= 2, up = !up) {
    if (c === 6) c--;
    for (let k = 0; k < N; k++) {
      const r = up ? N - 1 - k : k;
      for (const x of [c, c - 1]) if (m[r][x] === null) m[r][x] = +(bits[i++] || 0) ^ ((r + x) % 2 === 0 ? 1 : 0);
    }
  }
  return m;
}
export function drawQr(canvas, text) {
  const m = qr(text);
  canvas.hidden = !m;
  if (!m) return;
  canvas.width = canvas.height = N + 8;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, N + 8, N + 8);
  g.fillStyle = '#000';
  m.forEach((row, r) => row.forEach((v, c) => v && g.fillRect(c + 4, r + 4, 1, 1)));
}
