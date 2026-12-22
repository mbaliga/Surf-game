import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judge, band, CRITERIA } from '../src/sim/judge.js';
import { newSession, buildSet, take, goals, over, topTwo, facing, stepWaves } from '../src/sim/session.js';
import { SPOTS } from '../src/sim/spots.js';
import { BOARDS, feel } from '../src/sim/boards.js';

const spot = SPOTS[1], mv = (type, q = 0.8, near = 0.8) => ({ type, q, near, steep: 0.8, t: 5, v: 6, u: 0.2 });
const rec = (moves, o = {}) => ({ moves, tube: 0, time: 18, end: 'kick', made: true, avg: 6.4, vNeed: 5.9, H: spot.H, depth: 0.8, pocket: 12, length: 90, top: 8, ...o });

test('five judges, highest and lowest dropped, the rest averaged', () => { const j = judge(rec([mv('cutback'), mv('top')]), spot); assert.equal(j.panel.length, 5); const m = [...j.panel].sort((a, b) => a - b).slice(1, 4); assert.ok(Math.abs(j.score - (m[0] + m[1] + m[2]) / 3) < 0.01); for (const v of j.panel) assert.ok(v >= 0 && v <= 10); for (const k of CRITERIA) assert.ok(j.sub[k] >= 0 && j.sub[k] <= 1, k); });
test('bands follow the contest scale', () => assert.deepEqual([1.9, 2, 4.99, 5, 6.5, 8].map(band), ['Poor', 'Fair', 'Fair', 'Good', 'Very good', 'Excellent']));
test('repeating one turn is worth less than mixing', () => assert.ok(judge(rec([mv('top'), mv('cutback'), mv('snap')]), spot).score > judge(rec([mv('top'), mv('top'), mv('top')]), spot).score + 0.4));
test('turns by the whitewater beat turns on the shoulder', () => assert.ok(judge(rec([mv('top', 0.8, 0.95), mv('cutback', 0.8, 0.95)]), spot).score > judge(rec([mv('top', 0.8, 0.1), mv('cutback', 0.8, 0.1)]), spot).score));
test('finishing the wave beats falling', () => { const m = [mv('top'), mv('cutback')]; assert.ok(judge(rec(m), spot).score > judge(rec(m, { made: false, end: 'foam' }), spot).score); });
test('a wave with no turns stays under Good, and a two-second ride is Poor', () => { assert.ok(judge(rec([mv('kick')]), spot).score < 5); assert.equal(judge(rec([], { time: 1.5, made: false, end: 'foam' }), spot).band, 'Poor'); });
test('every ending has a short coaching line', () => { for (const end of ['early', 'late', 'pearl', 'foam', 'closeout', 'rail', 'sink', 'flat', 'kick']) { const t = judge(rec([], { end, made: end === 'kick' }), spot).tip; assert.ok(t.length > 5 && t.length < 48, end); } });
test('a session is four sets of three; one wave from each; best two count', () => {
  const Q = newSession(spot, 5); let n = 0; while (!over(Q)) { const w = buildSet(Q); assert.equal(w.length, 3); assert.ok(w[2].H > w[0].H, 'the last wave of a set is the biggest'); assert.ok(w[0].tb < w[1].tb && w[1].tb < w[2].tb); take(Q, rec([mv('top'), mv('top')]), { score: 3 + n }); n++; }
  assert.equal(n, 4); assert.equal(topTwo(Q), 11); const g = goals(Q); assert.deepEqual(g.map(x => x.done), [true, true, true]);
});
test('the wave you face moves on as each one passes under you', () => { const Q = newSession(spot, 2); buildSet(Q, 2); assert.equal(facing(Q, 0), 0); for (let i = 0; i < 120 * 6; i++) stepWaves(Q, 1 / 120); assert.equal(facing(Q, 0), 1); });
test('a session with the same seed brings the same waves', () => { const a = buildSet(newSession(spot, 9)), b = buildSet(newSession(spot, 9)); assert.deepEqual(a.map(w => [w.H, w.x0, w.vPeel]), b.map(w => [w.H, w.x0, w.vPeel])); });
test('board strokes on the pick screen stay in range', () => { for (const b of Object.values(BOARDS)) for (const [k, v] of Object.entries(feel(b))) assert.ok(v >= 0 && v <= 1.05, b.name + ' ' + k + ' ' + v); });
