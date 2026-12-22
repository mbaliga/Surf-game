// The board and the person on it, stepped at 120 Hz on the moving wave.
// Two states: prone in the ground frame (paddling), then standing in the wave frame (riding).
import { G, clamp, smooth, wrap } from './math.js';
import { sample, height, seaHeight, closing, lipAt } from './wave.js';

export const DT = 1 / 120;
// help: 1 = Cruise, 0.5 = Standard, 0 = Sim. It never changes the wave or the judges.
export const HELP = { cruise: 1, standard: 0.5, sim: 0 };

// ---------- paddling ----------
export function newPaddler(x, zg) {
  return { mode: 'prone', x, zg, vx: 0, vz: 0, psi: 0, h: 0, hx: 0, hz: 0, t: 0, side: 0, lastTap: -9, strokes: 0, arm: 0, even: 0, caught: false, tCaught: 0, wz: 0, u: 9 };
}

// One stroke. side -1 or 1. Alternating at an even beat pulls hardest.
export function stroke(P, B, side) {
  const gap = P.t - P.lastTap; P.lastTap = P.t;
  const good = side !== P.side, beat = gap > 0.17 && gap < 0.62;
  P.even = clamp(P.even + (good && beat ? 0.2 : -0.35), 0, 1);
  const push = B.stroke * (good ? 1 : 0.5) * (gap < 0.12 ? 0.35 : 1) * (0.8 + 0.3 * P.even) * clamp(1 - P.vz / 3.0, 0, 1);
  P.vz += push; P.side = side; P.strokes++; P.arm = side;
  return push;
}

// drift: -1..1 along the line-up. waves: every wave; W: the one being chased, or null
export function stepPaddler(P, waves, W, B, drift, dt) {
  const e = 0.08, q0 = seaHeight(waves, P.x, P.zg);
  const hz = (seaHeight(waves, P.x, P.zg + e) - seaHeight(waves, P.x, P.zg - e)) / (2 * e);
  const hx = (seaHeight(waves, P.x + e, P.zg) - seaHeight(waves, P.x - e, P.zg)) / (2 * e);
  const moving = P.vz > 0.7;
  P.vz += (-G * hz * (moving ? B.glide : 0.25) / (1 + hz * hz) - (0.12 * P.vz + 0.05 * P.vz * Math.abs(P.vz))) * dt;
  P.vx += (drift * 3.2 - 2.0 * P.vx) * dt;
  // riding over a passing swell: drift back to the take-off line
  if (!moving) P.zg += (0 - P.zg) * 0.35 * dt;
  P.x += P.vx * dt; P.zg += P.vz * dt; P.t += dt;
  P.psi += (clamp(P.vx * 0.12, -0.3, 0.3) - P.psi) * 4 * dt;
  P.h = q0; P.hx = hx; P.hz = hz; P.u = 9; P.wz = 0;
  if (!W) return null;
  const o = sample(W, P.x, P.zg - W.zc, S0);
  P.u = o.u; P.wz = P.vz - W.c; P.steep = -hz; P.m = o.m;
  if (!P.caught && P.wz > -0.5 && o.u > 0 && o.u < 0.88 && P.steep > 0.1) { P.caught = true; P.tCaught = 0; }
  if (P.caught) {
    P.tCaught += dt;
    if (o.u > 0.97 || o.m > 0.6) return W.kMax > 1.55 && o.m < 0.6 ? 'pearl' : 'late';
  }
  else if (o.m > 0.55 && o.u > 0 && o.u < 0.9) return 'late';           // the whitewater got there first
  if (P.zg - W.zc < -2.2 && P.vz < W.c) return 'missed';
  return null;
}
const S0 = {};

// Swipe up. aim 0 = straight at the beach, 1 = hard along the wave.
export function popUp(P, W, B, aim) {
  const z = P.zg - W.zc, vx = 0.6 + 2.6 * aim, o = sample(W, P.x, z, {});
  const early = P.wz < -0.75;
  const S = {
    mode: 'stand', x: P.x, z, wx: vx, wz: Math.max(P.wz, early ? P.wz : -0.2) + (early ? 0 : 0.5), psi: Math.atan2(vx, P.vz), psiDot: 0,
    ul: P.vz, hx: P.hx, hz: P.hz, h: P.h, t: 0, x0: P.x, early, aim, lateness: smooth((o.u < 0.5 ? (0.5 - o.u) * 0 : (o.u - 0.5) * 2)),
    load: 0, push: 0, tuck: false, pumpT: 0, auto: 0, dPeel: 9, inBarrel: false, onFoam: 0, slip: 0
  };
  S.startDepth = clamp(1 - Math.max(0, P.x - W.xp) / 12, 0, 1);
  S.startU = o.u; S.rec = newRecord(S);
  return S;
}
// Skip the paddle: already up and trimming. Used by practice, the title and the tests.
export function placeOnWave(W, ahead = 7, u = 0.35) {
  const o = sample(W, W.xp + ahead, 0, {}), z = u * o.width;
  const P = { x: W.xp + ahead, zg: z + W.zc, vz: W.c + 0.4, wz: 0.4, hx: 0, hz: 0, h: 0 };
  return popUp(P, W, null, 0.85);
}

// ---------- riding ----------
// inp: active, x, z = wanted direction in the wave frame (unit vector); tuck = second thumb held
export function stepRider(S, W, B, inp, help, dt) {
  const ux0 = S.wx, uz0 = S.wz + W.c;
  const ulNow = ux0 * Math.sin(S.psi) + uz0 * Math.cos(S.psi);
  const up = smooth(S.t / 0.45);                                       // still finding their feet
  if (inp.active) {
    const vd = Math.max(Math.hypot(S.wx, S.wz), 3.5);
    // To climb, a board has to run along the wave: pointing at the sea only stalls it.
    const side = inp.x < 0 && S.wx < 0 ? -1 : 1, run = inp.z < 0 ? Math.max(Math.abs(vd * inp.x), -inp.z * W.c * 0.9) * (inp.x < -0.3 ? Math.sign(inp.x) : side) : vd * inp.x;
    const des = Math.atan2(run, vd * inp.z + W.c);                     // the board points along ground travel
    const rate = Math.min(B.turn, 0.85 * B.hold / Math.max(ulNow, 1.5)) * (S.tuck ? 0.8 : 1) * (0.35 + 0.65 * up);
    S.psiDot += (clamp(wrap(des - S.psi) * 6, -rate, rate) - S.psiDot) * Math.min(1, dt * 22);
  } else S.psiDot *= Math.pow(0.02, dt);
  S.psi = clamp(S.psi + S.psiDot * dt, -2.2, 2.2);

  const dx = Math.sin(S.psi), dz = Math.cos(S.psi), nx = dz, nz = -dx;
  const ul = ux0 * dx + uz0 * dz, un = ux0 * nx + uz0 * nz;            // along-board and sideways speed through the water
  const e = 0.05;
  const hx = (height(W, S.x + e, S.z) - height(W, S.x - e, S.z)) / (2 * e);
  const hz = (height(W, S.x, S.z + e) - height(W, S.x, S.z - e)) / (2 * e);
  const q = 1 / (1 + hx * hx + hz * hz), steep = Math.hypot(hx, hz);
  const o = sample(W, S.x, S.z, S1);
  let ax = -G * hx * q, az = -G * hz * q;                              // gravity along the surface

  // compress and extend: extending on a sloping face pays out as speed, on the flats it does nothing
  const wasTuck = S.tuck; S.tuck = !!inp.tuck;
  if (S.tuck) S.load = Math.min(1, S.load + dt / 0.38);
  else {
    if (wasTuck && S.load > 0.3) { S.push = S.load * 0.26; S.pumped = S.load; S.rec.pumps += o.u < 0.7 && o.u > 0 ? 1 : 0; }
    S.load = Math.max(0, S.load - dt * 4);
  }
  if (help > 0.7 && !S.tuck && S.push <= 0) {                          // Cruise pumps for you when you hold a line
    S.auto += dt; if (S.auto > 0.85 && o.u > 0.05 && o.u < 0.6 && ul < W.vNeed * 1.12) { S.auto = 0; S.push = 0.16; S.pumped = 0.5; }
  }
  if (S.push > 0) { const k = B.pump * clamp(steep * 2.6, 0, 1.2); ax += k * dx; az += k * dz; S.push -= dt; }

  // keep crouching ahead of the lip and the back hand goes in the face: a stall, to let the barrel catch up
  S.stall = S.tuck && S.load >= 1 && !S.inBarrel && W.lip > 1 && o.u < 0.7 && S.dPeel > W.lip * 0.55;
  if (S.stall) { ax -= 3.2 * dx; az -= 3.2 * dz * 0.4; }
  const thin = S.tuck ? 0.9 : 1;                                       // crouched, less spray and air drag
  const D = (B.cd1 * ul + B.cd2 * ul * Math.abs(ul)) * thin + B.crail * Math.abs(S.psiDot) * ul;
  ax -= D * dx; az -= D * dz;
  const L = clamp(-B.clat * un, -B.hold, B.hold);                      // fin and rail hold
  S.slip = Math.max(0, Math.abs(B.clat * un) - B.hold);
  ax += L * nx; az += L * nz;
  if (o.m > 0.3) { ax -= (2.5 - help) * o.m * S.wx; az += 3 * o.m; }   // whitewater shoves toward shore
  const over = inp.active && inp.z < -0.7;
  if (S.z < 0.6 && !over && !S.early) az += ((0.6 - S.z) * 9 - Math.min(0, S.wz) * 3) * (0.45 + 0.55 * help); // held under the crest unless steering firmly over it
  S.wx += ax * dt; S.wz += az * dt; S.x += S.wx * dt; S.z += S.wz * dt;
  S.ul = ul; S.hx = hx; S.hz = hz; S.steep = steep; S.h = o.h; S.t += dt; S.u = o.u; S.m = o.m; S.width = o.width; S.s = o.s;
  S.d = o.d; S.dPeel = o.right ? o.d + o.lip : o.d;
  S.inBarrel = false;
  if (o.lip > 1 && o.right && o.m < 0.3) { lipAt(W, o, S2); S.inBarrel = S2.p > 0.55 && S.z > 0 && S.z < S2.z * 1.08; }      // under the thrown lip
  S.onFoam = o.m > 0.45 ? S.onFoam + dt : Math.max(0, S.onFoam - dt * 2);
  S.closing = closing(W);
  record(S, W, dt);

  // how a ride ends
  if (S.z < -1.6) return S.early && S.t < 1.5 ? 'early' : 'kick';
  if (S.early && S.t > 0.4 && S.wz < -1.2) return 'early';
  if (S.onFoam > 0.55 + 0.5 * help && S.z > -1) return S.closing >= 1 && o.d > 0 ? 'closeout' : 'foam';
  if (o.s > 0.8 && W.kMax > 1.7 && o.u > 0.75 && o.u < 1.1 && Math.abs(S.psi) < 0.38 - 0.14 * help && S.wz > 0.62 * Math.sqrt(2 * G * W.H)) return 'pearl';
  if (help < 0.3 && S.slip > 14 && Math.abs(S.psiDot) > B.turn * 0.8) return 'rail';
  if (S.t > 1.5 && ul < 1.4 && o.u > 1.1) return 'sink';
  if (S.z > o.width * 1.15 + 9) return 'flat';
  return null;
}
const S1 = {}, S2 = {};

// ---------- what the ride was made of ----------
function newRecord(S) { return { moves: [], pending: null, vdir: 1, turnV: 0, turnFrom: S.psi, back: false, backT: 0, tube: 0, tubeNow: 0, foamTop: 0, trim: 0, top: 0, sumV: 0, n: 0, pumps: 0, pocket: 0, dist: 0, rough: 0, lowU: 0, highU: 9, minWx: 9, maxRate: 0, upT: 0 }; }

function mark(S, W, type, q) {
  const r = S.rec, near = Math.exp(-Math.max(0, S.dPeel) / (5 + 1.5 * W.H));
  if (r.pending && S.t - r.pending.t < 0.35 && r.pending.type === type) return;
  settle(S, true);
  r.pending = { type, q: clamp(q, 0.1, 1), t: S.t, near, steep: clamp(S.steep / 0.9, 0, 1), v: S.ul, u: S.u };
}
// a move counts once the rider has stayed on their feet after it
function settle(S, force) {
  const r = S.rec; if (!r.pending) return;
  if (force || S.t - r.pending.t > 0.55) { r.moves.push(r.pending); r.fresh = r.pending; r.pending = null; }
}
function record(S, W, dt) {
  const r = S.rec, gs = Math.hypot(S.wx, S.wz + W.c), rate = Math.abs(S.psiDot);
  S.gs = gs; r.top = Math.max(r.top, gs); r.sumV += gs; r.n++; r.dist += gs * dt; r.rough += Math.abs(S.psiDot - (r.pd || 0)); r.pd = S.psiDot;
  if (S.u > 0 && S.u < 1.1 && S.dPeel < 9 && S.dPeel > -1) r.pocket += dt;
  if (Math.abs(S.wz) < 0.9 && S.wx > W.vPeel * 0.7 && S.u < 0.7) r.trim += dt;
  r.lowU = Math.max(r.lowU * Math.pow(0.5, dt), S.u); r.highU = Math.min(r.highU + dt * 0.4, S.u);
  r.maxRate = Math.max(r.maxRate * Math.pow(0.15, dt), rate);
  if (r.vdir > 0 && S.wz < -0.8) { r.vdir = -1; r.upT = S.t; if (S.t > 0.5 && r.lowU > 0.5) mark(S, W, 'bottom', 0.25 + 0.45 * clamp(S.ul / (W.vNeed * 1.15), 0, 1.2) + 0.3 * smooth((r.lowU - 0.5) * 2)); }
  else if (r.vdir < 0 && S.wz > 0.8) {
    r.vdir = 1; const high = r.highU, sharp = r.maxRate / 2.6;
    if (high < 0.42 && !r.back) { const snap = sharp > 0.8 && high < 0.2 && S.steep > 0.45; mark(S, W, snap ? 'snap' : 'top', 0.2 + 0.4 * clamp(sharp, 0, 1.1) + 0.4 * smooth(1 - high / 0.42)); }
    r.highU = S.u;
  }
  if (!r.back && S.wx < -0.6) { r.back = true; r.backT = S.t; r.minWx = S.wx; }
  if (r.back) { r.minWx = Math.min(r.minWx, S.wx); if (S.wx > 1.2) { r.back = false; if (S.t - r.backT > 0.25) mark(S, W, 'cutback', 0.35 + 0.3 * clamp(-r.minWx / 3.5, 0, 1) + 0.35 * Math.exp(-Math.max(0, S.dPeel) / 6)); } }
  if (S.inBarrel) { r.tube += dt; r.tubeNow += dt; }
  else { if (r.tubeNow > 0.5) mark(S, W, 'tube', 0.4 + 0.25 * r.tubeNow); r.tubeNow = 0; }
  if (S.m > 0.35 && S.u < 0.35 && S.wx > 1.5) r.foamTop += dt; else { if (r.foamTop > 0.3 && S.m < 0.2) mark(S, W, 'floater', 0.5 + 0.5 * r.foamTop); r.foamTop = 0; }
  settle(S, false);
}
export function finish(S, W, end) {
  const r = S.rec;
  if (end === 'kick' || end === 'made') { settle(S, true); r.moves.push({ type: 'kick', q: clamp(0.4 + 0.3 * S.closing + 0.02 * S.t, 0, 1), t: S.t, near: 0.5, steep: 0.5, v: S.ul, u: 0 }); }
  else r.pending = null;                                               // falling on the last move loses that move
  r.time = S.t; r.end = end; r.made = end === 'kick' || end === 'made'; r.avg = r.n ? r.sumV / r.n : 0; r.H = W.H; r.vNeed = W.vNeed;
  r.depth = S.startDepth; r.lateness = S.lateness; r.length = Math.abs(S.x - S.x0);
  return r;
}
