// Eigene Komposition „Flickenwalzer" (F-Dur, 3/4) und Effekte, alles live erzeugt.
let ctx, musicBus, sfxBus, timer, at = 0, pos = 0, tempo = 1;
const on = { music: true, sfx: true };

// Je Takt sechs Achtel; '-' hält den Ton, '.' ist Pause.
const LEAD = `A4 - C5 A4 F4 -|G4 A4 C5 - . .|D5 - C5 Bb4 D5 -|C5 - G4 - . .
F4 G4 A4 C5 F5 -|E5 D5 A4 - . .|Bb4 D5 C5 Bb4 G4 A4|G4 - E4 - . .
D5 - F5 - D5 Bb4|C5 - E5 - C5 G4|A4 C5 E5 - C5 A4|F5 - E5 D5 . .
Bb4 - G4 Bb4 D5 -|C5 Bb4 A4 G4 E4 G4|F4 - A4 C5 A4 -|F4 - - - . .`;
const CHORDS = 'F F Bb C F Dm Gm C Bb C Am Dm Gm C F F'.split(' ');
const TRIAD = { F: [41, 57, 60], Bb: [46, 58, 62], C: [36, 55, 64], Dm: [38, 57, 65], Gm: [43, 58, 62], Am: [45, 60, 64] };
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, Bb: 10 };
const midi = n => 12 * (+n.at(-1) + 1) + NAMES[n.slice(0, -1)];
const hz = m => 440 * 2 ** ((m - 69) / 12);
const steps = LEAD.split(/[|\n]/).flatMap(b => b.trim().split(/\s+/));

function tone(bus, type, freq, t, len, vol, to = freq) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(bus); o.start(t); o.stop(t + len);
}
function schedule() {
  const e = 0.2 / tempo;
  if (at < ctx.currentTime) at = ctx.currentTime + 0.05;
  while (at < ctx.currentTime + 0.3) {
    const i = pos % steps.length, s = steps[i], c = TRIAD[CHORDS[Math.floor(i / 6)]], beat = i % 6;
    if (s !== '-' && s !== '.') {
      let hold = 1; while (steps[i + hold] === '-') hold++;
      tone(musicBus, 'square', hz(midi(s)), at, e * hold * 0.95, 0.07);
    }
    if (beat === 0) tone(musicBus, 'triangle', hz(c[0]), at, e * 1.8, 0.22);
    if (beat === 2 || beat === 4) c.slice(1).forEach(n => tone(musicBus, 'triangle', hz(n), at, e * 0.9, 0.06));
    at += e; pos++;
  }
}
export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    [musicBus, sfxBus] = [ctx.createGain(), ctx.createGain()];
    musicBus.connect(ctx.destination); sfxBus.connect(ctx.destination);
    setOn(on);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function setOn(next) {
  Object.assign(on, next);
  if (ctx) { musicBus.gain.value = on.music ? 1 : 0; sfxBus.gain.value = on.sfx ? 1 : 0; }
}
export function music(play, speed = 0) {
  tempo = 1 + Math.min(speed, 15) * 0.03;
  if (!ctx) return;
  if (play && !timer) timer = setInterval(schedule, 80);
  if (!play && timer) { clearInterval(timer); timer = null; }
}
export function restart() { pos = 0; }
export function sfx(type, n = 1) {
  if (!ctx || !on.sfx) return;
  const t = ctx.currentTime, s = (...a) => tone(sfxBus, ...a);
  const run = (notes, gap, type = 'square') => notes.forEach((m, i) => s(type, hz(m), t + i * gap, gap * 1.6, 0.12));
  if (type === 'move') s('square', 220, t, 0.03, 0.05);
  if (type === 'turn') s('square', 330, t, 0.05, 0.06, 440);
  if (type === 'lock') s('triangle', 150, t, 0.1, 0.3, 60);
  if (type === 'clear') run([65, 69, 72, 77, 81].slice(0, Math.min(n, 5) + 1), 0.06);
  if (type === 'garbage') s('sawtooth', 110, t, 0.3, 0.15, 45);
  if (type === 'count') s('square', 523, t, 0.12, 0.08);
  if (type === 'win') run([65, 69, 72, 70, 74, 77], 0.11);
  if (type === 'lose') run([64, 60, 57, 53], 0.16, 'triangle');
}
