import { test } from 'node:test';
import assert from 'node:assert/strict';
import REF from './reference/wave-lab-sim.js';
import { derive, makeWave, stepWave, sample, height, lipAt, column, closing } from '../src/sim/wave.js';
import { SPOTS } from '../src/sim/spots.js';
import { DT } from '../src/sim/rider.js';

const run = (W, s) => { for (let i = 0; i < s / DT; i++) stepWave(W, DT); return W; };

test('breaking numbers match the prototype for every break', () => {
  for (const p of SPOTS) { const a = derive(p), b = REF.derive(p); for (const k of ['L0', 'xi', 'type', 'c', 'vPeel', 'vNeed', 'hol', 'kMax', 'wr', 'lip']) assert.equal(a[k], b[k], p.id + ' ' + k); }
});
test('a longer period or a steeper seabed makes a hollower wave', () => {
  const p = { H: 2, T: 10, slope: 0.05, peel: 45, wind: 0 };
  assert.ok(derive({ ...p, T: 15 }).hol > derive(p).hol); assert.ok(derive({ ...p, slope: 0.09 }).hol > derive(p).hol);
  assert.equal(derive({ ...p, slope: 0.01 }).type, 'Spilling'); assert.equal(derive({ ...p, slope: 0.08 }).type, 'Plunging');
});
test('a narrower peel angle needs more speed', () => assert.ok(derive({ ...SPOTS[0], peel: 40 }).vNeed > derive(SPOTS[0]).vNeed));
test('the breaks get faster and hollower in order', () => { const d = SPOTS.map(derive); assert.ok(d[0].vNeed < d[1].vNeed && d[1].vNeed < d[2].vNeed); assert.ok(d[0].hol < d[1].hol && d[1].hol < d[2].hol); assert.ok(d[2].lip > 1, 'Bells throws a barrel'); });
test('the face is highest at the crest, falls to the flats, and has no steps', () => {
  for (const p of SPOTS) { const W = run(makeWave(p, { eta: 0 }), 3), o = {}; for (const d of [2, 8, 30]) { const x = W.xp + d; let last = height(W, x, 0); for (let z = 0.05; z < 20; z += 0.05) { const h = height(W, x, z); assert.ok(h <= last + 1e-9, 'rises toward the beach'); assert.ok(last - h < 0.35, 'step in the face'); last = h; } sample(W, x, 0, o); assert.ok(o.h > 0.4 * W.H && o.h < 1.15 * W.H); } }
});
test('the shoulder is lower and gentler than the pocket', () => { const W = run(makeWave(SPOTS[2], { eta: 0 }), 3), a = {}, b = {}; column(W, W.xp + 1, a); column(W, W.xp + 45, b); assert.ok(b.Heff < 0.75 * a.Heff && b.width > a.width); });
test('nothing is broken before the wave breaks; whitewater follows the peel after', () => {
  const W = makeWave(SPOTS[1], { eta: 3 }), o = {}; run(W, 2); for (let x = -40; x < 60; x += 5) assert.equal(sample(W, x, 1, o).m, 0);
  run(W, 6); assert.ok(sample(W, W.xp - 7, 1, o).m > 0.8); assert.equal(sample(W, W.xp + 5, 1, o).m, 0);
});
test('the lip is thrown forward and lands on the face, and only near the peel', () => {
  const W = run(makeWave(SPOTS[2], { eta: 0 }), 4), C = {}, L = {}; column(W, W.xp - W.lip * 0.7, C); lipAt(W, C, L);
  assert.ok(L.p > 0.9 && L.z > 0.8 && L.z < C.width, 'reach ' + L.z); assert.ok(Math.abs(C.Heff - L.drop - height(W, W.xp - W.lip * 0.7, L.z)) < 0.06, 'the tip stops at the face'); column(W, W.xp + 15, C); lipAt(W, C, L); assert.equal(L.p, 0);
});
test('the wave shuts down at the end of its life, with warning', () => {
  const W = makeWave(SPOTS[0], { eta: 0, life: 5 }); run(W, 5.2); assert.ok(closing(W) > 0 && closing(W) < 0.2); run(W, 6); const o = {}; assert.ok(sample(W, W.xe, 1, o).m > 0.95);
});
