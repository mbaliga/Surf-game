// Five judges, 0 to 10 a wave. Highest and lowest are dropped, the other three averaged, as in contests.
// The scale is set per break: a 9 at Waikiki and a 9 at Bells both mean near the ceiling for that wave.
import { clamp, smooth } from './math.js';

export const CRITERIA = ['commitment', 'innovation', 'combination', 'variety', 'flow'];
// Each judge leans a little: one likes risk, one progression, one linked turns, one range, one style.
const LEAN = [[1.25, 0.95, 0.95, 0.9, 0.95], [0.95, 1.3, 0.95, 0.95, 0.95], [0.95, 0.9, 1.25, 0.95, 0.95], [0.95, 0.95, 0.95, 1.25, 0.9], [0.95, 0.9, 0.9, 0.95, 1.25]];
const WEIGHT = [0.26, 0.12, 0.26, 0.14, 0.22];
const WORTH = { bottom: 0.45, top: 0.8, snap: 1.15, cutback: 1, floater: 1, tube: 1.6, kick: 0.25 };
const MAJOR = { top: 1, snap: 1, cutback: 1, floater: 1, tube: 1 };
export const MOVE_NAME = { bottom: 'Bottom turn', top: 'Top turn', snap: 'Snap', cutback: 'Cutback', floater: 'Floater', tube: 'Barrel', kick: 'Kick out' };

export const band = s => s < 2 ? 'Poor' : s < 5 ? 'Fair' : s < 6.5 ? 'Good' : s < 8 ? 'Very good' : 'Excellent';

export function judge(r, spot) {
  const moves = r.moves, majors = moves.filter(m => MAJOR[m.type]);
  const size = clamp((r.H / spot.H - 0.75) / 0.5, 0, 1);           // against this break's own range
  const seen = {}; let combo = 0;
  const worth = moves.map(m => { const n = seen[m.type] = (seen[m.type] || 0) + 1; return WORTH[m.type] * m.q * Math.pow(0.74, n - 1); }); // repeats count for less
  for (const w of worth) combo += w;
  const best = majors.map(m => m.near * (0.45 + 0.55 * m.steep) * m.q).sort((a, b) => b - a).slice(0, 3);
  const crit = best.length ? best.reduce((a, b) => a + b, 0) / 3 : 0;
  const kinds = new Set(moves.map(m => m.type)).size;
  const secs = Math.max(r.time, 0.1);
  const sub = {
    commitment: clamp(0.18 * r.depth + 0.27 * size + 0.75 * crit, 0, 1),
    innovation: clamp(0.35 * smooth(r.tube / 2.5) + 0.4 * (seen.snap ? 0.6 + 0.2 * Math.min(2, seen.snap - 1) : 0) + 0.3 * (seen.floater ? 1 : 0) + 0.25 * (majors.length ? Math.max(...majors.map(m => m.q)) : 0), 0, 1),
    combination: 1 - Math.exp(-combo / (spot.par * 0.62)),
    variety: clamp((kinds - 1) / 4, 0, 1),
    flow: clamp(0.5 * clamp((r.avg / r.vNeed - 0.7) / 0.5, 0, 1) + 0.3 * smooth(secs / 16) + 0.2 * (r.pocket / secs), 0, 1)
  };
  const short = smooth(secs / 7);                                    // a two-second ride is not a wave
  const v = CRITERIA.map(k => sub[k]);
  const panel = LEAN.map(l => {
    let t = 0; for (let i = 0; i < 5; i++) t += v[i] * l[i] * WEIGHT[i];
    return clamp(Math.round(10 * Math.pow(t, 0.86) * 1.22 * (0.25 + 0.75 * short) * (r.made ? 1 : 0.8) * 2) / 2, 0.1, 10);
  });
  const mid = [...panel].sort((a, b) => a - b).slice(1, 4);
  const score = Math.round(mid.reduce((a, b) => a + b, 0) / 3 * 100) / 100;
  return { score, panel, sub, band: band(score), tip: tip(r, sub, majors) };
}

// One short coaching line, about the thing that cost most.
function tip(r, sub, majors) {
  const e = r.end;
  if (e === 'pearl') return 'Aim along the wave as you stand';
  if (e === 'early') return 'Stand up later';
  if (e === 'late') return 'Stand up sooner';
  if (e === 'closeout') return 'Kick out when the wall ahead turns white';
  if (e === 'foam') return r.time < 5 ? 'Turn along the wave sooner' : 'Stay high to stay ahead';
  if (e === 'rail') return 'Ease into the turn';
  if (e === 'flat' || e === 'sink') return 'Turn back up before the flats';
  if (!majors.length) return 'Drop low, then turn up hard';
  if (r.time < 9) return 'Stay on longer';
  const low = CRITERIA.reduce((a, k) => sub[k] < sub[a] ? k : a, 'commitment');
  if (low === 'variety') return 'Mix your turns';
  if (low === 'combination') return 'Link more turns';
  if (low === 'commitment') return 'Turn closer to the whitewater';
  if (low === 'innovation') return 'Hit the top harder';
  return 'Keep your speed between turns';
}
