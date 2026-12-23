// All sound is made here, from noise and simple waves. Nothing is loaded.
import { save } from './save.js';
import { clamp } from './sim/math.js';
import { vibrate } from './shell.js';
let A = null, out, sea, seaF, roar, roarF, hiss, hissF, mus, noise, layer = [0.8, 0, 0], step = 0, nextT = 0, playing = false;
const now = () => A.currentTime;

export function wake() {
  if (A) { if (A.state !== 'running' && !document.hidden) again(); return; }
  if (navigator.audioSession) try { navigator.audioSession.type = 'ambient'; } catch { /* older */ }       // on iPhone: follow the silent switch, leave other apps' music alone
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { A = new C({ latencyHint: 'interactive' }); } catch { return; }
  const n = A.sampleRate * 3, b = noise = A.createBuffer(1, n, A.sampleRate), d = b.getChannelData(0); let s = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; s = s * 0.92 + w * 0.08; d[i] = w * 0.35 + s * 1.6; }
  const comp = A.createDynamicsCompressor(); comp.connect(A.destination); out = A.createGain(); out.gain.value = save.set.sound ? 0.9 : 0; out.connect(comp); mus = A.createGain(); mus.gain.value = 0; mus.connect(out);
  const loop = (type, f, q) => { const src = A.createBufferSource(), fl = A.createBiquadFilter(), g = A.createGain(); src.buffer = noise; src.loop = true; src.playbackRate.value = 0.8 + Math.random() * 0.3; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; src.connect(fl).connect(g).connect(out); src.start(0, Math.random() * 2); return [g, fl]; };
  [sea, seaF] = loop('lowpass', 420, 0.3); [roar, roarF] = loop('lowpass', 700, 0.4); [hiss, hissF] = loop('bandpass', 3200, 0.7);
  settings();
}
export function settings() { if (!A) return; out.gain.setTargetAtTime(save.set.sound ? 0.9 : 0, now(), 0.05); mus.gain.setTargetAtTime(save.set.music && playing ? 0.34 : 0, now(), 0.2); }
const again = () => { const p = A.resume(); if (p && p.catch) p.catch(() => {}); };                      // a phone call can refuse this; the next tap tries again
export function sleep(on) { if (!A) return; if (on) A.suspend(); else again(); }

// power: how near and heavy the whitewater is, speed and turn: the board
export function surf(power, speed, turn, muffled, t) {
  if (!A) return; const T = now(), breath = 0.5 + 0.5 * Math.sin(t * 0.55) * Math.sin(t * 0.23);
  sea.gain.setTargetAtTime(0.10 + 0.05 * breath, T, 0.3); seaF.frequency.setTargetAtTime(muffled ? 180 : 380 + 200 * breath, T, 0.2);
  roar.gain.setTargetAtTime(0.42 * power, T, 0.12); roarF.frequency.setTargetAtTime((muffled ? 260 : 520) + 900 * power, T, 0.12);
  hiss.gain.setTargetAtTime(clamp(speed * 0.10 + turn * 0.26, 0, 0.36), T, 0.05); hissF.frequency.setTargetAtTime(1700 + 1900 * speed + 1300 * turn, T, 0.06);
}
function tone(f, len, type, vol, at = 0, to = f, dest = out) { const o = A.createOscillator(), g = A.createGain(), t = now() + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g).connect(dest); o.start(t); o.stop(t + len + 0.02); }
function puff(len, f, q, vol, at = 0, type = 'bandpass', dest = out) { const s = A.createBufferSource(), fl = A.createBiquadFilter(), g = A.createGain(), t = now() + at; s.buffer = noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); s.connect(fl).connect(g).connect(dest); s.start(t, Math.random() * 2); s.stop(t + len + 0.02); }
const on = () => A && save.set.sound;
export const fx = {
  tick() { if (on() && save.set.ticks) { tone(1480, 0.045, 'square', 0.035); tone(2220, 0.03, 'square', 0.02, 0.018); } },
  pick() { if (on() && save.set.ticks) { tone(880, 0.07, 'square', 0.045); tone(1320, 0.10, 'square', 0.045, 0.055); } },
  back() { if (on() && save.set.ticks) { tone(990, 0.05, 'square', 0.035); tone(660, 0.08, 'square', 0.035, 0.045); } },
  stroke(good) { if (on()) puff(0.22, good ? 900 : 600, 0.8, good ? 0.35 : 0.2); },
  pop() { if (on()) { tone(300, 0.16, 'triangle', 0.22, 0, 760); puff(0.3, 1800, 0.6, 0.25); } },
  move(q) { if (!on()) return; const n = [659, 784, 988, 1319]; tone(n[1], 0.12, 'triangle', 0.16); tone(n[2], 0.14, 'triangle', 0.16, 0.07); if (q > 0.7) tone(n[3], 0.26, 'triangle', 0.17, 0.14); },
  splash() { if (on()) { puff(0.9, 500, 0.4, 0.8, 0, 'lowpass'); puff(0.5, 2200, 0.5, 0.4); tone(140, 0.4, 'sine', 0.3, 0, 50); } },
  count() { if (on()) tone(1180, 0.03, 'square', 0.022); },
  done(good) { if (!on()) return; (good ? [523, 659, 784, 1047] : [440, 392]).forEach((f, i) => tone(f, 0.3, 'triangle', 0.17, i * 0.09)); }
};
export function buzz(p) { if (save.set.buzz) vibrate(p); }

// ---------- a small surf tune: eight bars, three layers that come in as the ride builds ----------
const hz = n => 440 * Math.pow(2, (n - 69) / 12), BPM = 132, ST = 60 / BPM / 4;
const ROOT = [40, 40, 45, 45, 40, 37, 42, 47], MINOR = [0, 0, 0, 0, 0, 1, 1, 0];
const LEAD = ['0..4..7.9.7.4...', '0..4..7.c.b.9.7.', '5..9..c.e.c.9...', '5..9..c.9.7.5.4.', '0..4..7.9.7.4...', '9..c..9.7.4.2...', '2..5..9.b.9.5.4.', '7.7.b.b.e.e.b.7.'];
export function music(want) { playing = want; if (A) { settings(); if (want && nextT < now()) nextT = now() + 0.1; } }
export function mix(a, b, c) { layer = [a, b, c]; }
function pluck(f, len, vol, at, dull) { const o = A.createOscillator(), o2 = A.createOscillator(), fl = A.createBiquadFilter(), g = A.createGain(), tr = A.createGain(), l = A.createOscillator(), lg = A.createGain(), t = at; o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = f; o2.frequency.value = f * 1.003; fl.type = 'lowpass'; fl.frequency.setValueAtTime(dull ? 1100 : 3000, t); fl.frequency.exponentialRampToValueAtTime(420, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0006, t + len); l.frequency.value = 7.5; lg.gain.value = 0.35; tr.gain.value = 0.7; l.connect(lg).connect(tr.gain); o.connect(fl); o2.connect(fl); fl.connect(g).connect(tr).connect(mus); for (const x of [o, o2, l]) { x.start(t); x.stop(t + len + 0.02); } }
export function beat() {
  if (!A || !playing || !save.set.music || !save.set.sound || A.state !== 'running') return; if (nextT < now() - 0.3) nextT = now() + 0.05;
  while (nextT < now() + 0.14) {
    const s = step % 16, bar = (step >> 4) % 8, at = nextT, d = at - now(), r = ROOT[bar], third = MINOR[bar] ? 3 : 4;
    if (s % 4 === 0) { tone(150, 0.14, 'sine', 0.5 * layer[0], d, 48, mus); } if (s % 8 === 4) puff(0.13, 1900, 0.5, 0.38 * layer[0], d, 'bandpass', mus); if (s % 2 === 0) puff(0.04, 7800, 0.8, (s % 4 === 2 ? 0.24 : 0.12) * layer[0], d, 'highpass', mus);
    if ([0, 3, 6, 8, 11, 14].includes(s)) tone(hz(r + (s === 6 ? 7 : s === 14 ? 12 : 0)), 0.19, 'triangle', 0.5 * layer[0], d, undefined, mus);
    if (layer[1] > 0.02 && [2, 6, 10, 14].includes(s)) for (const k of [12, 12 + third, 19]) pluck(hz(r + 12 + k), 0.13, 0.055 * layer[1], at, true);
    if (layer[2] > 0.02) { const c = LEAD[bar][s]; if (c !== '.') pluck(hz(64 + parseInt(c, 16)), 0.34, 0.10 * layer[2], at, false); }
    nextT += ST; step++;
  }
}
