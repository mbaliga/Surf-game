// The sim core of the "Surf Wave Lab" prototype, moved over unchanged.
// The game's wave and rider grew from it (src/sim). Tests hold the grown code to its breaking-wave numbers.
/*SIM-START*/
// ===== sim core: pure, deterministic, no rendering. Wave frame: x along crest, z toward shore, crest at z=0. =====
const SIM = (() => {
  const G = 9.81;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  function derive(p) {
    const L0 = G * p.T * p.T / (2 * Math.PI);            // deep-water wavelength
    const xi = p.slope / Math.sqrt(p.H / L0);            // Iribarren number
    const type = xi < 0.5 ? 'Spilling' : xi < 3.3 ? 'Plunging' : 'Surging';
    const c = Math.sqrt(1.28 * G * p.H);                 // wave speed at breaking
    const peelDeg = type === 'Surging' ? Math.min(p.peel, 8) : p.peel;
    const th = peelDeg * Math.PI / 180;
    const hol = clamp((xi - 0.3) / 1.3 + 0.15 * p.wind, 0, 1);   // hollowness 0..1
    return {
      H: p.H, T: p.T, slope: p.slope, wind: p.wind, L0, xi, type, c,
      vPeel: c / Math.tan(th), vNeed: c / Math.sin(th), hol,
      kMax: 1.3 + 1.9 * hol,                 // face concavity at the pocket
      wr: 5.2 - 3.0 * hol,                   // face width / height at the pocket
      lip: hol > 0.25 ? (hol - 0.25) * 1.33 * (5 + 3 * p.H) : 0,   // barrel length, m
      chop: Math.max(0, -p.wind), Lsh: 10 + 4 * p.H, xp: 0, t: 0
    };
  }
  const section = x => 1 + 0.28 * Math.sin(x * 0.045) + 0.17 * Math.sin(x * 0.113 + 1.7);
  function stepWave(W, dt) { W.xp += W.vPeel * section(W.xp) * dt; W.t += dt; }

  // surface sample. o.h height, o.u 0..1 down the face, o.m 0..1 broken, o.d metres ahead of the peel
  function sample(W, x, z, o) {
    const d = x - W.xp;
    const s = d >= 0 ? 0.28 + 0.72 * Math.exp(-d / W.Lsh) : 1;
    const Heff = W.H * (0.72 + 0.28 * s);
    const k = 1 + (W.kMax - 1) * s;
    const width = W.H * W.wr * (1.7 - 0.7 * s);
    let h, u = z / width;
    if (z >= 0) h = u < 1 ? Heff * Math.pow(1 - u, k) : 0;
    else { const b = z / (2.2 * W.H + 3); h = Heff * Math.exp(-b * b); }
    const db = -W.lip - d;
    let m = 0;
    if (db > 0) {
      m = smooth(db / 5);
      const zz = (z - 0.3 * width) / (0.75 * width);
      h = h * (1 - m) + 0.5 * W.H * Math.exp(-zz * zz) * m;
    }
    if (W.chop > 0) h += W.chop * 0.05 * W.H * Math.sin(x * 1.3 + W.t * 2.1) * Math.sin(z * 0.9 - W.t * 1.7);
    o.h = h; o.u = u; o.m = m; o.d = d; o.s = s; o.width = width; o.Heff = Heff;
    return o;
  }
  const tmp = {};
  const height = (W, x, z) => sample(W, x, z, tmp).h;

  const BOARDS = {
    longboard:  { name: 'Longboard',  len: 2.75, turn: 1.3, hold: 9,  cd1: 0.05, cd2: 0.0125, crail: 0.10, clat: 7 },
    fish:       { name: 'Fish',       len: 1.72, turn: 2.3, hold: 12, cd1: 0.05, cd2: 0.0120, crail: 0.07, clat: 8 },
    shortboard: { name: 'Shortboard', len: 1.83, turn: 3.0, hold: 16, cd1: 0.06, cd2: 0.0140, crail: 0.05, clat: 9 }
  };

  function newRider(W) {
    const o = sample(W, W.xp + 8, 0, {});
    return { x: W.xp + 8, z: 0.3 * o.width, wx: 3, wz: 1.2, psi: Math.atan2(3, W.c + 1.2), psiDot: 0, ul: 0, hx: 0, hz: 0, h: 0,
      t: 0, x0: W.xp + 8, top: 0, turns: 0, cutbacks: 0, pocket: 0, barrel: 0, inBarrel: false, vdir: 1, back: false };
  }

  // inp: {active, x, z} = wanted direction of travel in the wave frame (unit vector). Returns end event or null.
  function stepRider(S, W, B, inp, dt) {
    const ux0 = S.wx, uz0 = S.wz + W.c;
    const ulNow = ux0 * Math.sin(S.psi) + uz0 * Math.cos(S.psi);
    if (inp.active) {
      const vd = Math.max(Math.hypot(S.wx, S.wz), 3.5);
      const des = Math.atan2(vd * inp.x, vd * inp.z + W.c);          // board points along ground-frame travel
      const rate = Math.min(B.turn, 0.85 * B.hold / Math.max(ulNow, 1.5));
      S.psiDot = clamp(wrap(des - S.psi) * 6, -rate, rate);
    } else S.psiDot *= Math.pow(0.02, dt);
    S.psi = clamp(S.psi + S.psiDot * dt, -2.0, 2.0);

    const dx = Math.sin(S.psi), dz = Math.cos(S.psi), nx = dz, nz = -dx;
    const ul = ux0 * dx + uz0 * dz, un = ux0 * nx + uz0 * nz;       // along-board and sideways speed through the water
    const e = 0.05;
    const hx = (height(W, S.x + e, S.z) - height(W, S.x - e, S.z)) / (2 * e);
    const hz = (height(W, S.x, S.z + e) - height(W, S.x, S.z - e)) / (2 * e);
    const q = 1 / (1 + hx * hx + hz * hz);
    let ax = -G * hx * q, az = -G * hz * q;                           // gravity along the surface
    const D = B.cd1 * ul + B.cd2 * ul * Math.abs(ul) + B.crail * Math.abs(S.psiDot) * ul;
    ax -= D * dx; az -= D * dz;                                       // planing drag
    const L = clamp(-B.clat * un, -B.hold, B.hold);                   // fin and rail hold
    ax += L * nx; az += L * nz;
    const o = sample(W, S.x, S.z, tmp);
    if (o.m > 0.3) { ax -= 2.5 * o.m * S.wx; az += 3 * o.m; }
    if (S.z < 0.6 && !(inp.active && inp.z < -0.7)) az += (0.6 - S.z) * 9 - Math.min(0, S.wz) * 3;   // assist: hold under the crest unless steering firmly over it         // whitewater shoves toward shore
    S.wx += ax * dt; S.wz += az * dt; S.x += S.wx * dt; S.z += S.wz * dt;
    S.ul = ul; S.hx = hx; S.hz = hz; S.h = o.h; S.t += dt;

    // stats
    const gs = Math.hypot(S.wx, S.wz + W.c);
    if (gs > S.top) S.top = gs;
    if (S.vdir > 0 && S.wz < -0.8) { S.vdir = -1; if (S.t > 0.4) S.turns++; }
    else if (S.vdir < 0 && S.wz > 0.8) { S.vdir = 1; S.turns++; }
    if (!S.back && S.wx < -0.8) S.back = true;
    else if (S.back && S.wx > 1.5) { S.back = false; S.cutbacks++; }
    const onFace = o.u > 0 && o.u < 1.1;
    if (onFace && o.d < 12 && o.d > -W.lip - 1) S.pocket += dt;
    S.inBarrel = W.lip > 1 && o.d < 0 && o.d > -W.lip && o.u > 0.05 && o.u < 0.65;
    if (S.inBarrel) S.barrel += dt;
    S.dPeel = o.d + W.lip;

    // ends
    if (S.z < -1.5) return 'kick';
    if (o.d < -W.lip - 3 && S.z > -1 && S.z < o.width * 1.4) return 'foam';
    if (o.s > 0.8 && W.kMax > 2.2 && o.u > 0.8 && o.u < 1.05 && Math.abs(S.psi) < 0.35 && S.wz > 0.7 * Math.sqrt(2 * G * W.H)) return 'pearl';
    return null;
  }
  return { G, clamp, smooth, derive, stepWave, sample, height, BOARDS, newRider, stepRider, section };
})();
/*SIM-END*/
export default SIM;
