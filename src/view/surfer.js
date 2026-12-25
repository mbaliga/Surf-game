// The surfer: fourteen rigid parts moved by a small pose solver. Poses are blended and sprung, so nothing snaps.
import { THREE, toon, merge } from './gfx.js';
import { clamp, lerp } from '../sim/math.js';

export const SKIN_TONES = ['#ffdcc2', '#f0b98d', '#d1935f', '#a4673d', '#70432a', '#4a2b1d'];
export const HAIR_TONES = ['#2a1b14', '#5b3420', '#b06a2c', '#f2c14e', '#ff6f59', '#e9eef2'];
export const HAIRS = ['Crop', 'Bun', 'Ponytail', 'Curls', 'Long', 'Surf hat'];
// kind: how much it covers. a main, b second colour
export const SUITS = [
  { id: 'coral', name: 'Coral shorts', kind: 'shorts', a: '#ff4f5e', b: '#fff1d6' }, { id: 'sunny', name: 'Sunny rash vest', kind: 'rash', a: '#ffc71f', b: '#0c6fb0' },
  { id: 'two', name: 'Reef two-piece', kind: 'two', a: '#ff5fa2', b: '#ffe066' }, { id: 'mint', name: 'Mint spring suit', kind: 'spring', a: '#1fd1a5', b: '#0b4f6c' },
  { id: 'night', name: 'Night wetsuit', kind: 'full', a: '#16324f', b: '#ff5a5f' }, { id: 'plum', name: 'Plum wetsuit', kind: 'full', a: '#6a35c9', b: '#ffd23f' }
];
const P = { pelvis: 0, chest: 1, head: 2, uaF: 3, laF: 4, uaB: 5, laB: 6, thF: 7, shF: 8, thB: 9, shB: 10, ftF: 11, ftB: 12, tail: 13 }, N = 14;
const LEG = 0.41, SHIN = 0.41, UARM = 0.285, LARM = 0.30, SPINE = 0.50;

// Tapered limb from the origin up +y, coloured ring by ring.
function limb(part, len, r0, r1, col, { sx = 1, sz = 1, rings = 9, seg = 12, bulge = 0 } = {}) {
  const pos = [], nor = [], c = [], pr = [], uv = [], idx = [], rows = [];
  for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + i / 4 * Math.PI / 2; rows.push([Math.sin(a) * r0, Math.cos(a) * r0, Math.sin(a), 0]); }
  const ring = t => rows.push([t * len, lerp(r0, r1, t) + bulge * Math.sin(Math.PI * t), 0, t]);
  for (let i = 1, was = 0; i <= rings; i++) {                     // a colour change gets its own pair of rings, so cloth has a clean edge
    const t = i / rings; if (col(was, 1, 0) !== col(t, 1, 0)) { let a = was, b = t; for (let k = 0; k < 12; k++) { const m = (a + b) / 2; if (col(m, 1, 0) === col(was, 1, 0)) a = m; else b = m; } if (a > 0.001) ring(a); if (b < 0.999) ring(b); }
    if (i < rings) ring(t); was = t;
  }
  for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI / 2; rows.push([len + Math.sin(a) * r1, Math.cos(a) * r1, Math.sin(a), 1]); }
  const C = new THREE.Color();
  for (const [y, r, ny, t] of rows) for (let k = 0; k <= seg; k++) {
    const a = k / seg * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), q = Math.sqrt(1 - ny * ny); pos.push(x * r * sx, y, z * r * sz);
    const nn = new THREE.Vector3(x * q / sx, ny, z * q / sz).normalize(); nor.push(nn.x, nn.y, nn.z); C.set(col(t, z, x)); c.push(C.r, C.g, C.b); pr.push(part); uv.push(0, 0);
  }
  const M = seg + 1; for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < seg; k++) { const a = i * M + k, b = a + 1, d = a + M, e = d + 1; idx.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', c, 3], ['aPart', pr, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.setIndex(idx); return g;
}
function ball(part, r, x, y, z, col, sx = 1, sy = 1, sz = 1, seg = 12, from = 0) {
  const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75), 0, Math.PI * 2, 0, Math.PI * (1 - from)); g.scale(sx, sy, sz); g.translate(x, y, z); const n = g.attributes.position.count, C = new THREE.Color(col), c = new Float32Array(n * 3), p = new Float32Array(n).fill(part);
  for (let i = 0; i < n; i++) c.set([C.r, C.g, C.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(p, 1)); return g;
}

function bodyGeometry(L) {
  const s = SKIN_TONES[L.tone], h = HAIR_TONES[L.hairTone], u = SUITS[L.suit], k = u.kind, a = u.a, b = u.b, g = [];
  const top = k === 'shorts' ? 0 : k === 'two' ? 1 : 2, sleeve = { shorts: 0, rash: 0.72, two: 0, spring: 0.72, full: 1 }[k], leg = { shorts: 0.72, rash: 0.6, two: 0.0, spring: 0.55, full: 1 }[k], low = k === 'rash' ? b : a, full = k === 'full';
  g.push(limb(P.pelvis, 0.12, 0.132, 0.122, (t, z, x) => k === 'spring' && Math.abs(x) > 0.75 ? b : low, { sx: 1.10, sz: 0.88 }));
  g.push(limb(P.chest, 0.36, 0.112, 0.146, (t, z, x) => top === 2 ? (t > 0.52 && t < 0.72 ? b : (full || k === 'spring') && Math.abs(x) > 0.8 ? b : a) : top === 1 && t > 0.5 && t < 0.86 ? a : t < 0.06 ? low : s, { sx: 1.12, sz: 0.78, rings: 14, bulge: -0.004 }));
  g.push(limb(P.chest, 0.12, 0.05, 0.046, () => s, {}).translate(0, 0.45, 0));
  // head: face on +z
  g.push(ball(P.head, 0.152, 0, 0.13, 0, s, 0.96, 1.08, 0.98, 18), ball(P.head, 0.024, 0, 0.115, 0.152, s, 1, 1, 1.1, 8));
  for (const x of [-0.057, 0.057]) {                                // eyes with a glint, ears, and a dab of zinc on each cheek
    g.push(ball(P.head, 0.0215, x, 0.146, 0.1355, '#16151f', 0.95, 1.55, 0.55, 10), ball(P.head, 0.0075, x + 0.007, 0.160, 0.1475, '#ffffff', 1, 1, 0.6, 6), ball(P.head, 0.03, x * 2.6, 0.12, -0.005, s, 0.5, 1, 0.8, 8), ball(P.head, 0.019, x * 1.55, 0.098, 0.122, u.b === '#0b4f6c' || u.b === '#0c6fb0' ? '#ffffff' : u.b, 1.25, 0.42, 0.5, 8));
  }
  const smile = new THREE.TorusGeometry(0.036, 0.0068, 6, 12, Math.PI * 0.8); smile.rotateZ(Math.PI * 1.1); smile.translate(0, 0.093, 0.143); { const n = smile.attributes.position.count, C = new THREE.Color('#5a1f22'); smile.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [C.r, C.g, C.b][i % 3]), 3)); smile.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(P.head), 1)); g.push(smile); }
  const cap = (r = 0.166, from = 0.44) => { const q = ball(P.head, r, 0, 0, 0, h, 0.98, 1.04, 1.0, 18, from); q.rotateX(-0.42); q.translate(0, 0.142, -0.012); return q; };
  const H = HAIRS[L.hair];
  if (H !== 'Surf hat') g.push(cap());
  if (H === 'Crop') g.push(ball(P.head, 0.07, 0.03, 0.29, 0.06, h, 1.5, 0.6, 1.1), ball(P.head, 0.05, -0.05, 0.285, 0.06, h, 1.2, 0.6, 1));
  if (H === 'Bun') g.push(ball(P.head, 0.078, 0, 0.325, -0.07, h), ball(P.head, 0.04, 0, 0.275, -0.055, SUITS[L.suit].b));
  if (H === 'Curls') for (let i = 0; i < 24; i++) { const y = 1 - i / 23 * 1.15, r = Math.sqrt(Math.max(0, 1 - y * y)), t = i * 2.4; const x = Math.cos(t) * r, z = Math.sin(t) * r; if (z > 0.45 && y < 0.45) continue; g.push(ball(P.head, 0.066, x * 0.165, 0.16 + y * 0.165, z * 0.165 - 0.015, h, 1, 1, 1, 8)); }
  if (H === 'Long') g.push(ball(P.head, 0.15, 0, 0.06, -0.07, h, 1.08, 1.15, 0.72, 14));
  if (H === 'Surf hat') { const c = new THREE.CylinderGeometry(0.14, 0.172, 0.13, 18); c.translate(0, 0.255, 0); const d = new THREE.CylinderGeometry(0.18, 0.27, 0.05, 20); d.translate(0, 0.178, 0); for (const [q, col] of [[c, a], [d, b]]) { const n = q.attributes.position.count, C = new THREE.Color(col); q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [C.r, C.g, C.b][i % 3]), 3)); q.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(P.head), 1)); g.push(q); } g.push(ball(P.head, 0.15, 0, 0.08, -0.05, h, 1.02, 0.9, 0.8, 12)); }
  const tl = H === 'Ponytail' ? 0.34 : H === 'Long' ? 0.30 : 0;
  g.push(tl ? limb(P.tail, tl, H === 'Long' ? 0.1 : 0.05, H === 'Long' ? 0.05 : 0.018, t => H === 'Ponytail' && t < 0.08 ? b : h, { sx: H === 'Long' ? 1.3 : 1, bulge: 0.025 }) : ball(P.tail, 0.001, 0, 0, 0, h));
  for (const [ua, la] of [[P.uaF, P.laF], [P.uaB, P.laB]]) {
    g.push(limb(ua, UARM, 0.055, 0.046, t => t < sleeve ? (full && t < 0.25 ? b : a) : s), limb(la, LARM, 0.048, 0.036, t => full ? (t > 0.9 ? s : a) : s), ball(la, 0.052, 0, LARM + 0.035, 0, s, 0.8, 1.25, 1, 10), ball(la, 0.022, 0.035, LARM + 0.02, 0.02, s, 1, 1.7, 1, 6));
  }
  for (const [th, sh] of [[P.thF, P.shF], [P.thB, P.shB]]) {
    g.push(limb(th, LEG, 0.098, 0.066, (t, z, x) => t < leg ? (t > leg - 0.12 && !full ? b : full && Math.abs(x) > 0.85 ? b : low) : k === 'two' && t < 0.02 ? a : s, { rings: 12 }));
    g.push(limb(sh, SHIN, 0.064, 0.04, t => full ? (t > 0.94 ? s : a) : s, { bulge: 0.012 }));
  }
  for (const f of [P.ftF, P.ftB]) g.push(limb(f, 0.17, 0.042, 0.05, () => s, { sx: 1.05, sz: 0.62, rings: 4 }));
  g.push(limb(P.shB, 0.02, 0.05, 0.05, () => '#12384f').translate(0, SHIN - 0.07, 0));       // leash cuff
  for (const q of g) if (q.attributes.aPart.array[0] === P.head) q.scale(1.2, 1.2, 1.2);
  return merge(g);
}

// ---------- poses: board space, x to the nose, y up from the deck, z the way the chest faces ----------
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const pose = o => ({ pel: v(...o.pel), sp: v(...o.sp), ax: v(...o.ax), look: v(...o.look), hF: v(...o.hF), hB: v(...o.hB), fF: v(...o.fF), fB: v(...o.fB), kF: v(...(o.kF || [0.3, 0.2, 1])), kB: v(...(o.kB || [-0.05, 0.2, 1])), eF: v(...(o.eF || [0, -1, -0.4])), eB: v(...(o.eB || [0, -1, -0.4])), toe: v(...(o.toe || [0.25, 0, 1])) });
const FEET = { fF: [0.40, 0.07, -0.05], fB: [-0.40, 0.07, -0.04] };
export const POSES = {
  sit: pose({ pel: [-0.2, 0.16, 0], sp: [-0.03, 1, 0], ax: [0, 0, -1], look: [1, 0.05, 0], hF: [0.18, 0.22, -0.2], hB: [0.18, 0.22, 0.2], fF: [0.22, -0.42, -0.34], fB: [0.18, -0.42, 0.34], kF: [1, 0.5, -0.5], kB: [1, 0.5, 0.5], toe: [1, -0.6, 0], eF: [-0.6, -0.5, -0.7], eB: [-0.6, -0.5, 0.7] }),
  prone: pose({ pel: [-0.32, 0.17, 0], sp: [1, 0.42, 0], ax: [0, 0, -1], look: [1, 0.12, 0], hF: [0.55, 0.0, -0.42], hB: [0.2, 0.0, 0.42], fF: [-1.1, 0.2, -0.1], fB: [-1.1, 0.16, 0.1], kF: [0, -1, -0.1], kB: [0, -1, 0.1], toe: [-1, 0.1, 0], eF: [-0.3, 0.8, -0.8], eB: [-0.3, 0.8, 0.8] }),
  push: pose({ pel: [-0.24, 0.42, 0], sp: [1, 0.55, 0], ax: [0.25, 0, -1], look: [1, 0.1, 0], hF: [0.36, 0.09, -0.24], hB: [0.36, 0.09, 0.24], fF: [-0.1, 0.12, -0.06], fB: [-0.7, 0.1, 0.05], kF: [0.8, 0.1, 0.5], kB: [0.4, -0.6, 0.2], toe: [0.2, 0, 0.7], eF: [-0.6, 0.1, -0.9], eB: [-0.6, 0.1, 0.9] }),
  ride: pose({ pel: [-0.05, 0.60, -0.12], sp: [0.12, 1, 0.24], ax: [0.92, 0, -0.30], look: [1, -0.05, 0.25], hF: [0.62, 0.86, 0.26], hB: [-0.62, 1.04, 0.02], ...FEET, eF: [0, -1, 0.1], eB: [-0.2, -1, -0.2] }),
  crouch: pose({ pel: [-0.04, 0.38, -0.20], sp: [0.26, 1, 0.62], ax: [0.92, -0.05, -0.36], look: [1, 0.05, 0.2], hF: [0.66, 0.50, 0.40], hB: [-0.56, 0.72, 0.10], ...FEET }),
  tube: pose({ pel: [-0.12, 0.34, -0.20], sp: [0.42, 1, 0.42], ax: [0.95, 0, -0.45], look: [1, 0, 0.05], hF: [0.70, 0.62, 0.12], hB: [-0.34, 0.78, 0.66], ...FEET, eB: [-0.6, -0.6, 0.3] }),
  toe: pose({ pel: [-0.02, 0.42, 0.02], sp: [0.18, 0.92, 0.66], ax: [0.88, -0.16, 0.22], look: [0.7, 0.2, 0.7], hF: [0.52, 0.34, 0.86], hB: [-0.42, 1.10, 0.02], ...FEET }),
  heel: pose({ pel: [-0.02, 0.42, -0.34], sp: [0.10, 1, 0.20], ax: [0.78, 0.22, -0.52], look: [0.8, 0, -0.55], hF: [0.62, 0.98, 0.20], hB: [-0.34, 0.30, -0.66], ...FEET, eB: [-0.7, -0.3, 0.2] }),
  whip: pose({ pel: [-0.14, 0.52, -0.10], sp: [-0.10, 1, 0.20], ax: [0.42, 0.1, -0.88], look: [0.25, -0.1, -1], hF: [0.30, 1.10, -0.55], hB: [-0.22, 0.98, 0.66], ...FEET }),
  claim: pose({ pel: [0, 0.70, -0.04], sp: [0, 1, 0.02], ax: [0.95, 0, -0.2], look: [0.8, 0.35, 0.4], hF: [0.36, 1.72, 0.05], hB: [-0.40, 1.70, 0.0], ...FEET, eF: [1, 0, 0.2], eB: [-1, 0, 0.2] }),
  stand: pose({ pel: [0, 0.76, 0], sp: [0, 1, 0.02], ax: [1, 0, 0], look: [0, 0, 1], hF: [0.34, 0.72, 0.10], hB: [-0.30, 0.80, 0.02], fF: [0.13, 0.04, 0], fB: [-0.13, 0.04, 0], kF: [0.2, 0, 1], kB: [-0.2, 0, 1], toe: [0, 0, 1], eF: [0.8, 0, -0.6], eB: [-0.8, 0, -0.6] })
};
const KEYS = Object.keys(POSES.ride);

export class Surfer {
  constructor() {
    this.group = new THREE.Group(); this.mat = toon({ bones: N }); this.inkMat = toon({ bones: N, ink: 0.013 }); this.inkMat.uniforms.uB = this.mat.uniforms.uB;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.ink = new THREE.Mesh(this.mesh.geometry, this.inkMat); this.mesh.frustumCulled = this.ink.frustumCulled = false; this.group.add(this.mesh, this.ink);
    this.cur = {}; for (const k of KEYS) this.cur[k] = POSES.ride[k].clone(); this.goal = {}; for (const k of KEYS) this.goal[k] = v(0, 0, 0); this.w = {}; this.face = 1; this.lag = v(-1, -1, 0); this.B = this.mat.uniforms.uB.value; this.tuck = 0;
  }
  dress(look) { const key = JSON.stringify(look); if (key === this.key) return; this.key = key; const o = this.mesh.geometry; this.mesh.geometry = this.ink.geometry = bodyGeometry(look); o.dispose(); }
  // weights: { ride: 0.6, toe: 0.4 }. swing: extra hand offsets. rate: how fast to get there.
  aim(weights, dt, rate = 11, tweak) {
    const g = this.goal; let sum = 0; for (const k in weights) sum += weights[k]; if (sum <= 0) return;
    for (const k of KEYS) { g[k].set(0, 0, 0); for (const n in weights) if (weights[n] > 0) g[k].addScaledVector(POSES[n][k], weights[n] / sum); }
    if (tweak) tweak(g);
    const a = dt > 0 ? 1 - Math.exp(-rate * dt) : 1; for (const k of KEYS) this.cur[k].lerp(g[k], a);
    this.solve(dt);
  }
  solve(dt) {
    const c = this.cur, f = this.face, q = (o, s) => o.copy(s).setComponent(2, s.z * f);
    const pel = q(T[0], c.pel), sp = q(T[1], c.sp).normalize(), ax = q(T[2], c.ax); ax.addScaledVector(sp, -ax.dot(sp)).normalize();
    const out = T[3].crossVectors(ax, sp).normalize(); if (f < 0) out.negate();                                     // the way the chest faces
    const right = T[4].crossVectors(sp, out);                                                                        // keeps every part right-handed
    const chest = T[5].copy(pel).addScaledVector(sp, 0.10), neck = T[6].copy(pel).addScaledVector(sp, SPINE + 0.115);
    frame(this.B[P.chest], chest, right, sp, out);
    const hipAx = T[7].set(1, 0, 0).lerp(ax, 0.6); const up = T[8].set(0, 1, 0).lerp(sp, 0.5).normalize(); hipAx.addScaledVector(up, -hipAx.dot(up)).normalize(); const ho = T[9].crossVectors(hipAx, up); if (f < 0) ho.negate(); frame(this.B[P.pelvis], pel, T[10].crossVectors(up, ho), up, ho);
    // head looks where the ride is going, within what a neck allows
    const lk = q(T[11], c.look).normalize(); lk.lerp(out, 0.18).normalize(); const hu = T[12].set(0, 1, 0).lerp(sp, 0.45).normalize(); hu.addScaledVector(lk, -hu.dot(lk) * 0.85).normalize(); const hz = T[13].copy(lk).addScaledVector(hu, -lk.dot(hu)).normalize();
    frame(this.B[P.head], neck, T[14].crossVectors(hu, hz), hu, hz);
    const tailAt = T[15].copy(neck).addScaledVector(hu, 0.20).addScaledVector(hz, -0.17); const down = T[16].set(-0.8, -1, 0).addScaledVector(hz, -0.7).normalize(); this.lag.lerp(down, dt > 0 ? 1 - Math.exp(-6 * dt) : 1); const t = this.time = (this.time || 0) + (dt || 0);
    const td = T[17].copy(this.lag).normalize(); td.y += Math.sin(t * 9) * 0.10; td.z += Math.sin(t * 7.3) * 0.12; td.normalize(); limbFrame(this.B[P.tail], tailAt, td, hz);
    // arms, legs
    const sh = 0.166, hip = 0.088, A = T[18], H = T[19], K = T[20];
    A.copy(chest).addScaledVector(sp, 0.355).addScaledVector(ax, sh); this.two(P.uaF, P.laF, A, q(H, c.hF), q(K, c.eF), UARM, LARM + 0.03, out);
    A.copy(chest).addScaledVector(sp, 0.355).addScaledVector(ax, -sh); this.two(P.uaB, P.laB, A, q(H, c.hB), q(K, c.eB), UARM, LARM + 0.03, out);
    const toe = q(T[21], c.toe).normalize();
    A.copy(pel).addScaledVector(hipAx, hip); this.two(P.thF, P.shF, A, q(H, c.fF), q(K, c.kF), LEG, SHIN, out); this.foot(P.ftF, H, toe);
    A.copy(pel).addScaledVector(hipAx, -hip); this.two(P.thB, P.shB, A, q(H, c.fB), q(K, c.kB), LEG, SHIN, out); this.foot(P.ftB, H, toe);
  }
  two(a, b, from, to, pole, l1, l2, out) {
    const d = U[0].subVectors(to, from); let L = d.length(); const max = (l1 + l2) * 0.995; if (L > max) { to.copy(from).addScaledVector(d, max / L); d.subVectors(to, from); L = max; } if (L < 0.05) L = 0.05; d.multiplyScalar(1 / L);
    const x = clamp((l1 * l1 - l2 * l2 + L * L) / (2 * L), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); const p = U[1].copy(pole).addScaledVector(d, -pole.dot(d)); if (p.lengthSq() < 1e-6) p.set(0, 0, 1); p.normalize();
    const mid = U[2].copy(from).addScaledVector(d, x).addScaledVector(p, h);
    limbFrame(this.B[a], from, U[3].subVectors(mid, from).normalize(), p); limbFrame(this.B[b], mid, U[3].subVectors(to, mid).normalize(), out);
  }
  foot(i, at, toe) { const o = U[4].copy(at).addScaledVector(toe, -0.05); o.y += 0.03; limbFrame(this.B[i], o, toe, U[5].set(0, 1, 0)); }
}
const T = Array.from({ length: 24 }, () => v(0, 0, 0)), U = Array.from({ length: 8 }, () => v(0, 0, 0)), X = v(0, 0, 0), Z = v(0, 0, 0);
function frame(m, o, x, y, z) { m.makeBasis(x, y, z); m.setPosition(o); }
function limbFrame(m, o, y, hint) { Z.copy(hint).addScaledVector(y, -hint.dot(y)); if (Z.lengthSq() < 1e-6) Z.set(y.y, -y.x, 0.01); Z.normalize(); X.crossVectors(y, Z); m.makeBasis(X, y, Z); m.setPosition(o); }

// How a rider's body answers the board. Returns pose weights.
export function rideWeights(S, face, out) {
  for (const k in out) delete out[k];
  const turn = clamp(S.psiDot / 1.9, -1.2, 1.2), load = Math.abs(turn);
  const toeSide = turn * -face;                                     // which rail is buried: psi grows turning to the left rail
  out.ride = 1; out.crouch = S.tuck ? 1.4 : clamp(S.u - 0.55, 0, 0.5) * 1.2;
  if (toeSide > 0) out.toe = load * 2.2; else out.heel = load * 2.2;
  if (toeSide < 0 && load > 0.4 && S.u < 0.45) out.whip = load * 2.4;
  if (S.inBarrel) out.tube = 5; else if (S.stall) out.tube = 3;
  if (S.push > 0) out.claim = 0.18;
  return out;
}
