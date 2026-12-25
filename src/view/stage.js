// Everything on screen, drawn from the sim. Owns the camera and keeps the frame rate by trading resolution.
import { THREE, env, noiseSheet, toon } from './gfx.js';
import { waterMaterial, WaveSheet, openSea, Billows, Track } from './water.js';
import { Spray } from './spray.js';
import { Backdrop } from './backdrop.js';
import { Surfer, rideWeights } from './surfer.js';
import { Board3D, skinById } from './board3d.js';
import { G, clamp, lerp, smooth, ease } from '../sim/math.js';
import { column, heightC, height, lipAt } from '../sim/wave.js';

export class Stage {
  constructor(canvas, opt = {}) {
    const r = this.r = opt.renderer || new THREE.WebGLRenderer({ canvas, antialias: opt.antialias !== false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.keep });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = true;
    this.maxPx = Math.min(window.devicePixelRatio || 1, 2); this.px = this.maxPx; r.setPixelRatio(this.px);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(50, 1, 0.3, 2000);
    this.world = new THREE.Group(); this.scene.add(this.world);                                   // mirrored for waves that break to the right
    this.tex = noiseSheet(); this.wm = waterMaterial(this.tex);
    this.main = new WaveSheet(this.wm, 104, 46, 46); this.others = [0, 1].map(() => new WaveSheet(this.wm, 46, 16, 10)); this.sea = openSea(this.wm); this.main.mat.defines = { CUT: 1 }; this.main.makeVeil(); this.sea.renderOrder = 0.5;   // the wave first, so hidden sea is never shaded
    this.bill = new Billows(640); this.spray = new Spray(420); this.track = new Track(this.tex); this.back = new Backdrop();
    this.world.add(this.back.group, this.sea, this.main.mesh, ...this.others.map(o => o.mesh), this.bill.mesh, this.track.mesh, this.spray.mesh);
    this.surfer = new Surfer(); this.board = new Board3D(); this.rider = new THREE.Group(); this.lean = new THREE.Group(); this.rider.add(this.lean); this.lean.add(this.board.group, this.surfer.group); this.world.add(this.rider);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x04506e, transparent: true, opacity: 0.30, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30 })); this.shadow.renderOrder = 1; this.world.add(this.shadow);
    this.marker = this.makeMarker(); this.world.add(this.marker);
    this.guide = this.makeGuide(); this.world.add(this.guide);
    this.camPos = new THREE.Vector3(0, 6, 12); this.camAt = new THREE.Vector3(); this.wantP = new THREE.Vector3(); this.wantA = new THREE.Vector3(); this.yaw = 0; this.fresh = true; this.shake = 0;
    this.leanNow = 0; this.pitch = 0; this.weights = {}; this.o = {}; this.L = {}; this.ft = 16; this.slow = 0; this.way = 1; this.calmCam = false;
    this.resize();
  }
  makeMarker() {                                                                                 // where to sit: a soft ring that breathes, open toward the way you will go
    const g = new THREE.RingGeometry(1.32, 1.42, 48, 1, 0.45, Math.PI * 2 - 0.9); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false })); m.renderOrder = 4; m.visible = false; return m;
  }
  makeGuide() {                                                                                  // chevrons on the water for the first session
    const s = new THREE.Shape(); s.moveTo(0, 0.5); s.lineTo(0.75, 0); s.lineTo(0, -0.5); s.lineTo(0, -0.17); s.lineTo(0.28, 0); s.lineTo(0, 0.17); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false, depthWrite: false }), 7); m.renderOrder = 4; m.frustumCulled = false; m.visible = false; return m;
  }
  resize() { const w = this.w = innerWidth, h = this.h = innerHeight; this.r.setSize(w, h, false); this.aspect = w / h; this.cam.aspect = this.aspect; this.cam.updateProjectionMatrix(); this.spray.mat.uniforms.uPx.value = h * this.px / (2 * Math.tan(this.cam.fov * Math.PI / 360)); this.portrait = this.aspect < 0.95;
    this.fit = this.portrait ? Math.max(1, Math.pow(0.46 / this.aspect, 0.8)) : 1 + 0.45 * clamp(1.8 - this.aspect, 0, 1); }     // the shots are framed for a phone: a thin window or a squarer one steps back to show as much wave
  setSpot(spot) {
    const L = spot.look, u = this.wm.uniforms; this.spot = spot; this.way = spot.way; this.world.scale.x = spot.way;
    u.uDeep.value.set(L.deep); u.uSea.value.set(L.sea); u.uFace.value.set(L.face); u.uGlow.value.set(L.glow); u.uSky.value.set(L.haze); this.back.set(L); env.uShade.value.set(L.sea).lerp(new THREE.Color(0xffffff), 0.15);
    this.bill.mat.uniforms.uLow.value.set(L.sea).lerp(new THREE.Color(0xffffff), 0.52); this.fresh = true;
  }
  dress(look, kind, skin) { this.surfer.dress(look); this.board.set(kind, skinById(skin)); this.kind = kind; this.stance = look.stance === 'goofy' ? -1 : 1; this.surfer.face = this.stance * this.way; const B = kind === 'longboard' ? 1.7 : kind === 'foamie' ? 1.5 : 1.1; this.shadow.scale.set(B, 1, 0.45); }

  // ---------- water ----------
  water(waves, main, focus, t) {
    this.wm.uniforms.uT.value = t; let n = 0;
    if (main) { this.main.update(main, focus, 95, 46); this.main.mesh.visible = true; } else this.main.mesh.visible = false;
    for (const w of waves) { if (w === main || n > 1) continue; const dz = main ? Math.abs(w.zc - main.zc) : 0; if (dz > 130) continue; const s = this.others[n++]; s.update(w, focus, 95, 60); s.mesh.visible = true; }
    for (; n < 2; n++) this.others[n].mesh.visible = false;
    this.bill.update(waves, focus, main); this.sea.position.x = 0;
  }
  // seaward plume off the crest, and the burst under the lip
  // open the lip in front of a rider who is behind it
  cut(S, W, dt) { const c = this.wm.uniforms.uCut.value, on = S && S.inBarrel ? 1 : 0; c.w += (on - c.w) * ease(6, dt); if (c.w < 0.01) c.w = 0; this.main.veil.visible = c.w > 0; if (S) c.set(S.x * this.way, S.h + 0.9, S.z + W.zc, c.w); }
  ambient(W, focus, dt) {
    if (!W || W.t < W.tb) return; const R = Math.random, s = this.spray, k = dt * 60;
    for (let i = 0; i < 3; i++) if (R() < 0.7 * k) { const x = W.xp + 2 - R() * 7; column(W, x, this.o); lipAt(W, this.o, this.L); const z = this.L.z; s.add(x, heightC(this.o, z) + 0.1, W.zc + z, (R() - 0.3) * 2, (1.4 + R() * 2.4) * Math.sqrt(W.H), W.c + R() * 1.5, 0.35 + R() * 0.35, 0.06 + R() * 0.12); }
    if (W.wind > 0.1 && R() < 0.9 * k) { const x = W.xp - 1 + R() * 12; column(W, x, this.o); s.add(x, this.o.Heff + 0.1, W.zc, 0, 0.8 + 1.4 * W.wind, W.c - 1.5 - 5 * W.wind * R(), 0.5 + R() * 0.4, 0.04 + R() * 0.07); }
  }

  // ---------- rider ----------
  place(x, y, z, hx, hz, psi, dt) {
    const dx = Math.sin(psi), dz = Math.cos(psi); X.set(dx, hx * dx + hz * dz, dz).normalize(); Y.set(-hx, 1, -hz).normalize(); Z.crossVectors(X, Y).normalize(); M.makeBasis(X, Y, Z);
    Q.setFromRotationMatrix(M); this.rider.quaternion.slerp(Q, dt > 0 ? ease(16, dt) : 1); this.rider.position.set(x, y, z); this.rider.visible = true;
  }
  shadowAt(x, y, z, on = 1) { this.shadow.visible = on > 0; this.shadow.quaternion.copy(this.rider.quaternion); this.shadow.position.set(x + 0.15, y + 0.02, z - 0.1); this.shadow.material.opacity = 0.3 * on; }
  paddling(P, waves, pose, dt, t) {
    let y = 0; for (const w of waves) { const z = P.zg - w.zc; if (z > -30 && z < 60) y = Math.max(y, height(w, P.x, z)); }
    const bob = 0.035 * Math.sin(t * 1.7); this.place(P.x, y + 0.02 + bob, P.zg, P.hx, P.hz, P.psi, dt); this.shadowAt(P.x, y, P.zg, 0.7); this.leanNow += (0 - this.leanNow) * ease(6, dt); this.lean.rotation.set(this.leanNow, 0, 0); this.lean.position.set(0, 0, 0);
    this.strokeT = (this.strokeT || 0) + dt; if (P.strokes !== this.lastStroke) { this.lastStroke = P.strokes; this.strokeT = 0; this.strokeSide = P.side; for (let i = 0; i < 4; i++) this.spray.add(P.x + (Math.random() - 0.5) * 0.3 + P.side * this.way * 0.4, y + 0.1, P.zg + 0.3, P.side * this.way * Math.random(), 1 + Math.random(), P.vz + Math.random(), 0.35, 0.07); }
    const face = this.surfer.face, side = this.strokeSide || 1, st = this.strokeT, w = pose === 'prone' ? 1 : 0;
    this.surfer.aim(w ? { prone: 1 } : { sit: 1 }, dt, 9, g => { if (!w) return; for (const [k, s] of [['hF', -face], ['hB', face]]) { const mine = s === -side * this.way, a = mine ? Math.min(st / 0.5, 1) : 0, c = a * Math.PI * 2; g[k].x = 0.42 + 0.42 * Math.cos(c); g[k].y = mine && a < 1 ? 0.16 - 0.34 * Math.sin(c) : 0.06; } });
  }
  popping(k) { return k < 0.45 ? { push: 1 } : { crouch: 1 }; }
  riding(S, W, dt, t) {
    const zg = S.z + W.zc; this.place(S.x, S.h + 0.04, zg, S.hx, S.hz, S.psi, dt); this.shadowAt(S.x, S.h, zg);
    const bank = clamp(-Math.atan(S.psiDot * Math.max(S.ul, 0) / G), -0.95, 0.95); this.leanNow += (bank - this.leanNow) * ease(9, dt);
    this.pitch += ((S.tuck ? 0 : clamp((S.push > 0 ? -0.06 : 0) + 0.05, -0.1, 0.1)) - this.pitch) * ease(6, dt); this.lean.rotation.set(this.leanNow, 0, this.pitch); this.lean.position.set(0, 0, 0);
    if (S.t < 0.5) this.surfer.aim(this.popping(S.t / 0.5), dt, 16);
    else this.surfer.aim(rideWeights(S, this.surfer.face, this.weights), dt, 9, g => { const w = t * 5, a = 0.03 + 0.05 * Math.min(1, S.steep); g.hF.y += Math.sin(w) * a; g.hB.y += Math.sin(w + 2) * a; g.pel.y -= 0.02 * Math.abs(Math.sin(t * 7)); if (S.inBarrel) g.hB.z += 0.05 * Math.sin(t * 11); });
    // water thrown by the rail, and the line left behind
    const dx = Math.sin(S.psi), dz = Math.cos(S.psi), R = Math.random, k = Math.abs(S.psiDot) * Math.max(S.ul, 0), side = Math.sign(S.psiDot), len = this.kind === 'longboard' || this.kind === 'foamie' ? 1.1 : 0.75, tx = S.x - dx * len, tz = zg - dz * len;
    this.sprayDebt = (this.sprayDebt || 0) + dt * (k > 3 ? Math.min(150, 14 * (k - 3)) : 0) + dt * 14;
    while (this.sprayDebt > 1) { this.sprayDebt--; const big = clamp((k - 3) / 9, 0, 1), f = R(); this.spray.add(tx + dx * f * len, S.h + 0.06, tz + dz * f * len, (-dz * side * (1.5 + 4.5 * big) * (0.4 + R())) + dx * S.ul * 0.35, 0.8 + (1.2 + 3.6 * big) * R(), dx * side * (1.5 + 4.5 * big) * (0.4 + R()) + dz * S.ul * 0.35, 0.3 + 0.45 * R(), 0.04 + 0.11 * R() * (0.4 + big)); }
    if (S.u < 1.6) this.track.add(tx, tz, 0.13 + 0.10 * clamp(k / 8, 0, 1), t);
  }
  falling(F, W, dt, t) {                                                                          // F: where and how long since the fall
    F.vy -= 9 * dt; F.x += F.vx * dt; F.y += F.vy * dt; F.z += F.vz * dt; const sea = height(W, F.x, F.z - W.zc), under = F.y < sea - 0.25;
    if (under) { F.y = Math.max(F.y, sea - 0.9 + 0.55 * smooth((F.t - 0.7) / 0.8)); F.vy *= Math.pow(0.02, dt); F.vx *= Math.pow(0.2, dt); F.vz += (W.c * 0.7 - F.vz) * dt * 2; if (!F.splash) { F.splash = 1; this.burst(F.x, sea, F.z, 46, W.H, W.c); } }
    F.t += dt; const spin = Math.max(0, 1 - F.t / 1.3); F.a += dt * (7.5 * spin); this.surfer.group.position.set(0, 0, 0);
    this.rider.position.set(F.x, F.y, F.z); this.lean.rotation.set(0, 0, 0); this.lean.position.set(0, 0, 0); Q.setFromEuler(E.set(F.a * 0.9, F.psi, F.a * F.dir * 0.7)); this.surfer.group.quaternion.slerp(F.t < 1.25 ? Q : QI, ease(F.t < 1.25 ? 30 : 5, dt)); this.rider.quaternion.slerp(QI, ease(3, dt));
    this.board.group.position.set(-0.7 - 0.9 * Math.min(1, F.t), 0.35 * Math.sin(Math.min(3.1, F.t * 3)) - (under ? Math.min(0, F.y - sea) : 0), 0.5 * Math.min(1, F.t * 2)); this.board.group.rotation.set(F.a * 0.8 * spin, F.a * 0.4, 0.5 * spin);
    const f = Math.sin(t * 17), h = Math.cos(t * 14); this.surfer.aim(F.t < 1.25 ? { claim: 0.6, crouch: 0.5 } : { claim: 0.35, stand: 0.65 }, dt, 14, g => { const s = 0.35 * (spin + 0.15); g.hF.x += f * s; g.hB.y += h * s; g.hB.x -= h * s; g.fF.x += h * s * 0.7; g.fB.y += Math.abs(f) * s * 0.7; g.fF.y += Math.abs(h) * s * 0.5; }); this.shadow.visible = false;
  }
  standing() { this.surfer.group.position.set(0, 0, 0); this.surfer.group.quaternion.identity(); this.board.group.position.set(0, 0, 0); this.board.group.rotation.set(0, 0, 0); }
  burst(x, y, z, n, H = 1, c = 0) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 0.6 + Math.random() * 3; this.spray.add(x, y + 0.1, z, Math.cos(a) * r, (1.6 + Math.random() * 3.6) * Math.sqrt(H), Math.sin(a) * r + c * 0.6, 0.5 + Math.random() * 0.5, 0.06 + Math.random() * 0.16); } }

  // ---------- camera ----------
  // Every shot is a point to look at, a turn (yaw), a height angle (tilt), a distance and a lens.
  shoot(x, y, z, yaw, tilt, dist, fov, dt, rate = 4, lockX = false) {
    dist *= this.fit;
    const fx = Math.sin(yaw), fz = -Math.cos(yaw), a = this.fresh || dt <= 0 ? 1 : ease(rate, dt); this.wantA.set(x, y, z); this.wantP.set(x - fx * Math.cos(tilt) * dist, y + Math.sin(tilt) * dist, z - fz * Math.cos(tilt) * dist);
    if (lockX && !this.fresh) { const d = this.lastX === undefined ? 0 : x - this.lastX; this.camAt.x += d; this.camPos.x += d; } this.lastX = x;
    if (this.lastZ !== undefined && !this.fresh && lockX) { const d = z - this.lastZ; if (Math.abs(d) < 2) { this.camAt.z += d * 0.92; this.camPos.z += d * 0.92; } } this.lastZ = z;
    this.camAt.lerp(this.wantA, a); this.camPos.lerp(this.wantP, a); this.yaw += (yaw - this.yaw) * a; const f = lerp(this.cam.fov, fov, this.fresh ? 1 : ease(3, dt)); if (Math.abs(f - this.cam.fov) > 0.01) { this.cam.fov = f; this.cam.updateProjectionMatrix(); this.spray.mat.uniforms.uPx.value = innerHeight * this.px / (2 * Math.tan(f * Math.PI / 360)); }
    this.fresh = false; const s = this.shake *= Math.exp(-5 * Math.max(dt, 0)), w = this.way, n = this.calmCam ? 0 : s;
    this.cam.position.set(this.camPos.x * w + (Math.random() - 0.5) * n, Math.max(this.camPos.y, 0.5) + (Math.random() - 0.5) * n, this.camPos.z); this.cam.lookAt(this.camAt.x * w, this.camAt.y, this.camAt.z);
    this.back.land.position.set(x * 0.92, 0, z * 0.92);           // the coast slides by slowly, so a long ride never runs into it
    env.uNear.value = Math.max(38, dist * 2.2); env.uFar.value = env.uNear.value + 260;
  }
  // Thumb direction on screen to a direction on the wave, for whatever way the camera is turned.
  toWave(jx, jy) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return { x: this.way * jx * c + jy * s, z: this.way * jx * s - jy * c }; }
  rideCam(S, W, dt) {
    const p = this.portrait, wP = W.H * W.wr, deep = smooth(1 - (S.dPeel - 0.5) / 4.5) * smooth((W.lip + 0.6) / 1.6) * (S.u < 0.8 ? 1 : 0.4); this.pocketK = (this.pocketK || 0) + ((S.inBarrel ? 1 : deep * 0.75) - (this.pocketK || 0)) * ease(2.2, dt); const k = this.calmCam ? this.pocketK * 0.5 : this.pocketK;
    const speed = clamp((S.gs - 4) / 6, 0, 1), dist = (p ? 10.4 + 2.4 * W.H : 9.4 + 2.1 * W.H) * lerp(1, p ? 0.86 : 0.74, k), yaw = p ? lerp(0.74, 0.42, k) : lerp(0.40, 0.50, k), tilt = p ? lerp(0.70, 0.42, k) : lerp(0.64, 0.34, k);
    const zc = clamp(S.z, -1, wP * 1.6), fx = Math.sin(yaw), fz = -Math.cos(yaw), lead = p ? dist * 0.27 : dist * 0.12;
    this.shoot(S.x + fx * lead + (p ? 0 : 1.2 + S.wx * 0.22), W.H * lerp(0.42, 0.55, k) + S.h * 0.25, W.zc + zc * 0.75 + wP * 0.10 + fz * lead * 0.6, yaw, tilt, dist, (p ? 57 : 44) + (this.calmCam ? 0 : speed * 5), dt, 5, true);
  }
  lineupCam(P, W, dt, chase) {
    const p = this.portrait, near = chase; this.shoot(P.x + (p ? 0.5 : 2.5), 0.4 + 0.4 * near, P.zg - lerp(p ? 9 : 6, 1.5, near), lerp(p ? 0.12 : 0.18, p ? 0.55 : 0.4, near), lerp(p ? 0.56 : 0.44, 0.60, near), lerp(p ? 23 : 17, p ? 14 : 11.5, near), p ? 56 : 46, dt, 2.6);
  }

  // ---------- frame ----------
  // A phone saving power draws 30 times a second whatever the resolution. If going all the way down won nothing, go back to sharp.
  render(dtReal) {
    if (this.skip) return; this.r.render(this.scene, this.cam);
    if (!dtReal || this.fixedRes) return; this.ft += (Math.min(dtReal, 0.1) * 1000 - this.ft) * 0.05; this.slow += dtReal;
    if (this.capped && this.ft > this.ft0 * 1.25) this.capped = false;
    if (this.slow > 1.2) { const old = this.px; if (this.capped) this.good = 0; else if (this.ft > 19.5) { if (this.px === this.maxPx) this.ft0 = this.ft; if (this.px <= 0.7 && this.ft > this.ft0 * 0.97) { this.capped = true; this.px = this.maxPx; } else this.px = Math.max(0.7, this.px * 0.85); } else if (this.ft < 17.2 && this.px < this.maxPx) { this.good = (this.good || 0) + 1; if (this.good > 6) { this.px = Math.min(this.maxPx, this.px * 1.08); this.good = 0; } } if (this.px !== old) { if (this.px < old) this.good = -6; this.r.setPixelRatio(this.px); this.resize(); } this.slow = 0; }
  }
}
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), QI = new THREE.Quaternion(), E = new THREE.Euler();
