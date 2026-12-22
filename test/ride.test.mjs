import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWave, stepWave } from '../src/sim/wave.js';
import { DT, newPaddler, stepPaddler, stroke, popUp, placeOnWave, stepRider, finish } from '../src/sim/rider.js';
import { makeBot } from '../src/sim/bots.js';
import { BOARDS } from '../src/sim/boards.js';
import { SPOTS } from '../src/sim/spots.js';
import { judge } from '../src/sim/judge.js';

const [WAIKIKI, MALIBU, BELLS] = SPOTS;
function ride(spot, kind, board = 'foamie', help = 0.5, { ahead = 5, phase = 1 } = {}) {
  const W = makeWave(spot, { eta: 0, life: spot.life, vary: spot.vary, phase }); for (let i = 0; i < 120; i++) stepWave(W, DT);
  const S = placeOnWave(W, ahead), bot = makeBot(kind); let e = null; while (!e && S.t < 90) { stepWave(W, DT); e = stepRider(S, W, BOARDS[board], bot(S, W, DT), help, DT); }
  const r = finish(S, W, e || 'none'); return { e, S, W, r, j: judge(r, spot), n: t => r.moves.filter(m => m.type === t).length };
}
// paddle for a wave from a spot on the line-up, tapping at a rate, standing at a point in the window
function takeOff(spot, { at = 3, rate = 3, from = 3, pop = 0.4, aim = 0.6, board = 'foamie' } = {}) {
  const W = makeWave(spot, { eta: 7, life: spot.life }), P = newPaddler(at, 0), B = BOARDS[board]; let e = null, n = 0;
  while (!e && P.t < 20) { stepWave(W, DT); if (rate && P.zg - W.zc < W.c * from && !P.caught && P.t - P.lastTap >= 1 / rate) stroke(P, B, n++ % 2 ? 1 : -1); e = stepPaddler(P, [W], W, B, 0, DT); if (P.caught && P.tCaught > pop) { const S = popUp(P, W, B, aim), bot = makeBot('exit'); while (!e && S.t < 60) { stepWave(W, DT); e = stepRider(S, W, B, bot(S, W, DT), 0.5, DT); } return { e, S, P }; } }
  return { e, P };
}

test('the same inputs give the same ride', () => { const a = ride(BELLS, 'cutback'), b = ride(BELLS, 'cutback'); assert.deepEqual([a.e, a.S.x, a.S.z, a.j.score], [b.e, b.S.x, b.S.z, b.j.score]); });
test('holding a line and kicking out completes every break on every board', () => { for (const s of SPOTS) for (const b in BOARDS) { const q = ride(s, 'exit', b); assert.equal(q.e, 'kick', s.id + ' ' + b); assert.ok(q.S.t > 15); } });
test('staying on past the end is a close-out', () => { for (const s of SPOTS) assert.equal(ride(s, 'trim').e, 'closeout', s.id); });
test('going straight at the beach is caught by the whitewater', () => { for (const s of SPOTS) assert.ok(['foam', 'pearl'].includes(ride(s, 'straight').e), s.id); });
test('steering up and over is a kick out', () => { for (const s of SPOTS) assert.equal(ride(s, 'over').e, 'kick', s.id); });
test('carving makes bottom and top turns, cutting back makes cutbacks', () => { const a = ride(WAIKIKI, 'carve'); assert.ok(a.n('bottom') >= 3 && a.n('top') + a.n('snap') >= 2); assert.ok(ride(WAIKIKI, 'cutback').n('cutback') >= 2); assert.ok(ride(MALIBU, 'cutback').n('cutback') >= 2); });
test('there is a barrel at Bells and none at Waikiki', () => { assert.ok(ride(BELLS, 'tube').r.tube > 0.8); assert.equal(ride(WAIKIKI, 'tube').r.tube, 0); });
test('boards ride differently: a shortboard turns tighter, a longboard paddles faster', () => {
  const swing = b => { const W = makeWave(MALIBU, { eta: 0 }); for (let i = 0; i < 240; i++) stepWave(W, DT); const S = placeOnWave(W, 8, 0.5); for (let i = 0; i < 120; i++) { stepWave(W, DT); stepRider(S, W, BOARDS[b], { active: false }, 0.5, DT); } const p = S.psi; for (let i = 0; i < 50; i++) { stepWave(W, DT); stepRider(S, W, BOARDS[b], { active: true, x: -1, z: 0.2 }, 0.5, DT); } return p - S.psi; };
  assert.ok(swing('shortboard') > 1.4 * swing('longboard'));
  const dash = b => { const P = newPaddler(0, 0); for (let i = 0; i < 360; i++) { if (i % 40 === 0) stroke(P, BOARDS[b], i % 80 ? 1 : -1); stepPaddler(P, [], null, BOARDS[b], 0, DT); } return P.vz; }; assert.ok(dash('longboard') > dash('shortboard'));
});
test('extending on the face adds speed; on the flats it does nothing', () => {
  const go = (u, pump) => { const W = makeWave(MALIBU, { eta: 0 }); for (let i = 0; i < 240; i++) stepWave(W, DT); const S = placeOnWave(W, 6, u); for (let i = 0; i < 90; i++) { stepWave(W, DT); stepRider(S, W, BOARDS.fish, { active: true, x: 1, z: 0, tuck: pump && i < 50 }, 0, DT); } return S.ul; };
  assert.ok(go(0.3, true) > go(0.3, false) + 0.25); assert.ok(Math.abs(go(2.2, true) - go(2.2, false)) < 0.12);
});
test('without a stroke the wave rolls under', () => { for (const s of SPOTS) assert.equal(takeOff(s, { rate: 0 }).e, 'missed', s.id); });
test('three taps a second from a good spot catches every break, and the ride can be finished', () => { for (const s of SPOTS) { const q = takeOff(s); assert.ok(q.P.caught, s.id); assert.equal(q.e, 'kick', s.id); } });
test('never standing up is too late', () => { for (const s of SPOTS) assert.ok(['late', 'pearl'].includes(takeOff(s, { pop: 99 }).e), s.id); });
test('uneven, one-sided paddling is slower', () => { const v = alt => { const P = newPaddler(0, 0); for (let i = 0; i < 360; i++) { if (i % 40 === 0) stroke(P, BOARDS.foamie, alt && i % 80 ? 1 : -1); stepPaddler(P, [], null, BOARDS.foamie, 0, DT); } return P.vz; }; assert.ok(v(true) > 1.25 * v(false)); });
