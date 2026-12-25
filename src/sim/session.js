// A session: four sets of three waves. Take one wave from each set; the rest go by while you paddle back.
// Three goals, as in the plan: ride one out, do the skill, hit the score. One passes the break, all three earn its board skin.
import { makeWave, stepWave } from './wave.js';
import { rng } from './math.js';

export const GAP = 7.5;                                        // seconds between waves in a set
export function newSession(spot, seed = 1) {
  return { spot, seed, r: rng(seed), set: 0, sets: spot.sets.length, scores: [], skill: 0, made: 0, waves: [], next: 0, t: 0 };
}

// Lay out the coming set. first: seconds until the first wave breaks.
export function buildSet(Q, first = 8) {
  const { spot, r } = Q, sizes = spot.sets[Math.min(Q.set, Q.sets - 1)];
  let x = 0;
  Q.waves = sizes.map((k, i) => {
    x = i === 0 ? (r() - 0.5) * spot.spread : (r() - 0.35) * 2 * spot.spread;          // later, bigger waves break further along
    return makeWave({ H: spot.H * k, T: spot.T, slope: spot.slope, peel: spot.peel + (r() - 0.5) * 5 - i * 1.5, wind: spot.wind },
      { x0: x, eta: first + i * GAP, life: spot.life * (0.9 + 0.2 * r()), phase: r() * 6.28, vary: spot.vary, zb: 6 });
  });
  Q.next = 0;
  return Q.waves;
}
export function stepWaves(Q, dt) { for (const w of Q.waves) stepWave(w, dt); }
// The wave the paddler is waiting for: the first whose crest has not gone under them.
export function facing(Q, zg) { for (let i = 0; i < Q.waves.length; i++) if (Q.waves[i].zc < zg + 1.5) return i; return -1; }

export function take(Q, r, result) {
  Q.scores.push(result.score);
  if (r.made) Q.made++;
  if (r.made || r.time > 6) Q.skill += r.moves.filter(m => m.q >= 0.5 && (m.type === Q.spot.skill || Q.spot.skill === 'top' && m.type === 'snap')).length;
  Q.set++;
  return goals(Q);
}
export const best = Q => Q.scores.length ? Math.max(...Q.scores) : 0;
export const topTwo = Q => [...Q.scores].sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0);
export function goals(Q) {
  return [
    { id: 'ride', name: 'Ride one and kick out', have: Math.min(1, Q.made), need: 1, done: Q.made > 0 },
    { id: 'skill', name: Q.spot.skillName, have: Math.min(Q.spot.skillNeed, Q.skill), need: Q.spot.skillNeed, done: Q.skill >= Q.spot.skillNeed },
    { id: 'score', name: 'Score ' + Q.spot.score.toFixed(1), have: Math.min(best(Q), Q.spot.score), need: Q.spot.score, done: best(Q) >= Q.spot.score }
  ];
}
export const over = Q => Q.set >= Q.sets;
