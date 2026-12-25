// The wave. Pure and deterministic. One function feeds both the board physics and the picture.
//
// Frames: x runs along the crest in the direction the wave peels. z runs toward the beach.
// `zc` is the crest's place on the ground, so wave-frame z = ground z - zc.
import { G, clamp, smooth } from './math.js';

// Breaking-wave numbers from swell and seabed. Same relations as the prototype.
export function derive(p) {
  const L0 = G * p.T * p.T / (2 * Math.PI);                 // deep-water wavelength
  const xi = p.slope / Math.sqrt(p.H / L0);                 // Iribarren number
  const type = xi < 0.5 ? 'Spilling' : xi < 3.3 ? 'Plunging' : 'Surging';
  const c = Math.sqrt(1.28 * G * p.H);                      // wave speed at breaking
  const th = (type === 'Surging' ? Math.min(p.peel, 8) : p.peel) * Math.PI / 180;
  const hol = clamp((xi - 0.3) / 1.3 + 0.15 * p.wind, 0, 1); // hollowness 0..1
  return {
    H: p.H, T: p.T, slope: p.slope, wind: p.wind, L0, xi, type, c, hol,
    vPeel: c / Math.tan(th), vNeed: c / Math.sin(th),
    kMax: 1.3 + 1.9 * hol, wr: 5.2 - 3.0 * hol,
    lip: hol > 0.25 ? (hol - 0.25) * 1.33 * (5 + 3 * p.H) : 0, // length of open barrel, m
    chop: Math.max(0, -p.wind), Lsh: 7 + 3.2 * p.H
  };
}

// opt: x0 where it first breaks, eta seconds until then, life seconds of open wall before it shuts down, phase for its sections
export function makeWave(p, opt = {}) {
  const W = derive(p);
  W.x0 = opt.x0 || 0; W.tb = opt.eta ?? 0; W.life = opt.life ?? Infinity; W.phase = opt.phase || 0;
  W.vary = opt.vary ?? 1;                                    // how uneven the sections are
  W.t = 0; W.xp = W.x0; W.xl = W.x0; W.zb = opt.zb ?? 6;     // zb: where on the ground it breaks
  W.zc = W.zb - W.c * W.tb; W.xe = Infinity; W.te = Infinity;
  return W;
}

export const section = (W, x) => 1 + W.vary * (0.28 * Math.sin(x * 0.045 + W.phase) + 0.17 * Math.sin(x * 0.113 + 1.7 + W.phase * 2.3));
const WARN = 3.2;                                            // seconds the inside section feathers before it shuts

export function stepWave(W, dt) {
  W.t += dt; W.zc += W.c * dt;
  if (W.t < W.tb) return;
  W.xp += W.vPeel * section(W, W.xp) * dt;
  W.xl -= W.vPeel * 0.4 * dt;
  if (W.te === Infinity && W.t - W.tb > W.life) { W.te = W.t + WARN; W.xe = W.xp + W.vPeel * WARN + 13 + 2 * W.H; }
}
export const closing = W => W.te === Infinity ? 0 : clamp((W.t - W.te + WARN) / WARN, 0, 1);

// Everything that depends only on the place along the crest. C is reused to keep the frame free of garbage.
export function column(W, x, C) {
  const right = x >= (W.xp + W.xl) / 2, d = right ? x - W.xp : W.xl - x;
  const tau = Math.max(0, W.tb - W.t), dd = Math.max(0, d) + tau * 5;
  let s = d >= 0 || tau > 0 ? 0.28 + 0.72 * Math.exp(-dd / W.Lsh) : 1;
  const born = smooth((W.t - W.tb) / 1.6), lip = right ? W.lip * born : 0;
  let m = born * smooth((-lip - d) / 5), warn = 0;
  if (W.te !== Infinity) {
    warn = closing(W) * smooth((x - W.xe + 14) / 12);
    s = Math.max(s, 0.28 + 0.72 * warn);
    m = Math.max(m, smooth((W.t - W.te - Math.abs(x - W.xe) / 14) / 1.1));
  }
  C.d = d; C.s = s; C.m = m; C.lip = lip; C.warn = warn; C.right = right;
  const lump = 0.055 * Math.sin(x * 0.37 + W.phase) + 0.035 * Math.sin(x * 0.93 + W.phase * 1.7);   // no crest is ruler straight
  C.Heff = W.H * (0.55 + 0.45 * s) * (1 + lump);                          // full height at the break, a low roll out on the shoulder
  C.k = 1 + (W.kMax - 1) * s;
  C.width = W.H * W.wr * (2.0 - 1.0 * s);
  C.form = smooth((s - 0.3) / 0.45);                          // 0 = rolling swell, 1 = breaking face
  C.back = 2.2 * W.H + 3;
  C.bore = (0.5 + 0.1 * W.hol) * W.H;
  return C;
}

// Height on that column. The face blends from a rounded swell into the prototype's concave breaking face.
export function heightC(C, z) {
  let h;
  if (z < 0) { const b = z / C.back; h = C.Heff * Math.exp(-b * b); }
  else {
    const u = z / C.width;
    if (u >= 1) h = 0;
    else {
      const f = C.form;
      h = f > 0 ? C.Heff * Math.pow(1 - u, C.k) * f : 0;
      if (f < 1) h += C.Heff * 0.5 * (1 + Math.cos(Math.PI * u)) * (1 - f);
    }
  }
  if (C.m > 0) { const zz = (z - 0.3 * C.width) / (0.75 * C.width); h = h * (1 - C.m) + C.bore * Math.exp(-zz * zz) * C.m; }
  return h;
}

const tmp = {};
export function chopAt(W, x, z) { return W.chop > 0 ? W.chop * 0.05 * W.H * Math.sin(x * 1.3 + W.t * 2.1) * Math.sin(z * 0.9 - W.t * 1.7) : 0; }
export function height(W, x, z) { return heightC(column(W, x, tmp), z) + chopAt(W, x, z); }
export function sample(W, x, z, o) {
  column(W, x, o); o.h = heightC(o, z) + chopAt(W, x, z); o.u = z / o.width; return o;
}

// The thrown lip, as a sheet leaving the crest: L.p how far thrown 0..1, L.z reach, L.drop fall of its tip, L.th thickness.
// Water leaves the crest at a steady speed and falls freely, so the sheet is a parabola.
export function lipAt(W, C, L) {
  const lead = 1.2 + 0.8 * W.H + 1.6 * (1 - smooth(W.hol / 0.4)), run = lead + Math.max(1.2, C.lip * 0.55);
  let p = C.right || W.t > W.tb ? smooth((lead - C.d) / run) * smooth((W.t - W.tb + 0.5) / 1.4) : 0;
  if (C.warn > 0.4) p = Math.max(p, (C.warn - 0.4) * 0.9);
  p *= 1 - smooth(C.m * 1.5);
  const power = 0.34 + 0.66 * smooth((W.hol - 0.05) / 0.4);   // a spilling wave only crumbles over
  const T = Math.sqrt(2 * 0.92 * C.Heff / G);
  L.p = p; L.z = W.c * 0.62 * T * p * power; L.up = 0.05 * C.Heff * p;
  L.drop = p > 0 ? Math.min(0.92 * C.Heff * p * p * power, C.Heff - heightC(C, L.z) - 0.02) : 0;   // it stops where it meets the face
  L.th = (0.05 + 0.07 * W.H) * Math.min(1, p * 3) * (0.6 + 0.4 * power);
  return L;
}

// Sea surface under anything, summing every wave in the water.
export function seaHeight(waves, x, zg) {
  let h = 0;
  for (const w of waves) { const z = zg - w.zc; if (z > -30 && z < 40) h += heightC(column(w, x, tmp), z); }
  return h;
}
