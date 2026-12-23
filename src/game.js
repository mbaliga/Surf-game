// The game: what is happening now, and what the thumb means.
import { clamp, smooth, lerp } from './sim/math.js';
import { makeWave, stepWave, seaHeight, sample } from './sim/wave.js';
import { DT, HELP, newPaddler, stepPaddler, stroke, popUp, placeOnWave, stepRider, finish } from './sim/rider.js';
import { BOARDS } from './sim/boards.js';
import { SPOTS, spotById } from './sim/spots.js';
import { newSession, buildSet, stepWaves, facing, take, goals, over, topTwo } from './sim/session.js';
import { judge, MOVE_NAME } from './sim/judge.js';
import { makeBot } from './sim/bots.js';
import { save, store, spotSave, passed, cleared, calm } from './save.js';
import { SKINS } from './view/board3d.js';
import { THREE } from './view/gfx.js';
import * as ui from './ui.js';
import * as au from './audio.js';

const LESSON = [
  { id: 'paddle', say: 'Tap left, right, left' }, { id: 'pop', say: 'Swipe up to stand' },
  { id: 'trim', say: 'Drag to follow the arrows', path: 'trim' }, { id: 'bottom', say: 'Drop low, then turn up', path: 'bottom' },
  { id: 'cutback', say: 'Turn back to the foam, then away', path: 'cutback' }, { id: 'kick', say: 'Go up and over the top', path: 'kick' }
];
const ENDS = { early: 'Too early', late: 'Too late', missed: 'Missed it', pearl: 'Nose-dive', foam: 'Caught', closeout: 'Closed out', rail: 'Caught a rail', sink: 'Lost speed', flat: 'Lost the wave' };

export class Game {
  constructor(stage, input) {
    this.st = stage; this.in = input; this.state = 'none'; this.t = 0; this.acc = 0; this.rate = 1; this.waves = []; this.W = null; this.S = null; this.P = null; this.spot = SPOTS[0]; this.inp = { active: false, x: 1, z: 0, tuck: false }; this.v3 = new THREE.Vector3(); this.still = false; this.bot = null;
    input.onStroke = s => this.tap(s); input.onSwipe = (x, y) => this.swipe(x, y); input.onAny = () => au.wake(); input.ui = ui.stick;
    for (const k of ['play', 'home', 'lesson', 'pause', 'resume']) this[k] = this[k].bind(this);
    ui.build(this); this.applySettings();
  }
  get help() { return HELP[save.set.help] ?? 1; }
  get board() { return BOARDS[save.board]; }
  isCalm() { return calm(); }
  applySettings() { this.st.calmCam = calm(); document.body.classList.toggle('calm', calm()); }
  dress() { this.st.dress(save.look, save.board, save.skins[save.board]); }
  setSpot(s) { if (this.st.spot !== s) this.st.setSpot(s); this.spot = s; this.dress(); }
  cut(fn) { if (this.still) return fn(); if (this.cutting) return; this.cutting = true; ui.fade(true); setTimeout(() => { this.cutting = false; fn(); ui.fade(false); }, 240); }
  clean() { ui.say(''); ui.pop(''); ui.pads(false); ui.swipe(false); ui.tags([]); ui.hud(null, ''); this.in.setMode('none'); this.st.marker.visible = this.st.guide.visible = false; this.rate = 1; this.paused = false; this.st.standing(); this.st.track.clear(); this.st.fresh = true; this.lesson_ = null; }

  // ---------- menus ----------
  home() { this.cut(() => { this.clean(); this.Q = null; this.setSpot(this.lastSpot()); this.state = 'title'; this.demo(); ui.title(); au.music(true); au.mix(0.7, 0.7, 0.6); }); }
  lastSpot() { let s = SPOTS[0]; for (const p of SPOTS) if (save.spots[p.id]) s = p; return s; }
  demo() { this.W = makeWave({ ...this.spot, H: Math.max(1.7, this.spot.H), slope: Math.max(0.058, this.spot.slope), wind: 0.4, peel: 52 }, { eta: 0, life: 40, vary: 0.4, phase: 1 }); this.waves = [this.W]; for (let i = 0; i < 360; i++) stepWave(this.W, DT); this.S = placeOnWave(this.W, 5, 0.4); this.S.t = 1; this.bot = makeBot(this.spot.id === 'waikiki' ? 'cutback' : 'carve'); this.st.track.clear(); this.st.standing(); this.st.fresh = true; this.titleYaw = Math.random() * 6; }
  play() { if (!save.look.picked) { save.look.picked = true; store(); this.pick(true); } else if (!save.learned) this.lesson(); else this.cut(() => { ui.breaks(); }); }
  pick(first) { this.cut(() => { this.clean(); this.state = 'pick'; this.pickT = 0; this.boardView = 0; ui.pickTab('surfer'); this.setSpot(this.spot); ui.pick(first); }); }
  view(t) { this.boardTab = t === 'board'; }
  settings() { ui.settingsScreen(() => this.state === 'title' ? ui.title() : this.home()); }
  pause() { if (this.paused || !['line', 'ride', 'fall', 'out'].includes(this.state)) return; this.paused = true; this.in.clear(); ui.pause(this.Q && goals(this.Q)); au.mix(0.4, 0.3, 0); }
  resume() { this.paused = false; ui.show('hud'); this.lastT = 0; }
  back() { // the phone's back button: true if the game used it
    if (this.paused) { this.resume(); return true; } if (['line', 'ride', 'fall', 'out'].includes(this.state)) { this.pause(); return true; }
    if (this.state === 'title' && document.getElementById('s-title').classList.contains('on')) return false; this.home(); return true;
  }

  // ---------- a session ----------
  surf(id) { this.cut(() => { this.clean(); this.setSpot(spotById(id)); const rec = spotSave(id); rec.plays++; store(); this.Q = newSession(this.spot, rec.plays * 7919 + 13); this.lineup(7.5); }); }
  lineup(first) {
    this.state = 'line'; this.st.standing(); this.st.track.clear(); this.st.fresh = true; this.waves = this.Q ? buildSet(this.Q, first) : [this.makePractice(first)]; this.W = this.waves[0]; this.P = newPaddler(this.W.x0 + 3, 0); this.P.x = this.Q ? 0 : this.W.x0 + 3; this.S = null; this.rate = 1; this.chase = 0; this.near = 0; this.idle = 0; this.kickT = 0;
    this.in.setMode('paddle'); ui.show('hud'); this.say_ = ''; au.music(true); au.mix(0.55, 0.45, 0);
    if (this.Q) { ui.hud(null, `<span class="v fast">Set ${this.Q.set + 1} / ${this.Q.sets}</span>`); }
  }
  makePractice(eta) { return makeWave({ ...this.spot, H: this.spot.H * 1.12, peel: 60 }, { eta, life: Infinity, vary: 0.25, x0: 0 }); }

  tap(side) { if (this.state !== 'line' || this.paused) return; const P = this.P; const good = side !== P.side; stroke(P, this.board, side); this.idle = 0; ui.pads(this.padsOn, side); au.fx.stroke(good); au.buzz(good ? 9 : 4); }
  swipe(dx, dy) {
    if (this.state !== 'line' || this.paused || !this.W) return; const P = this.P, i = this.W; if (!P.caught && (P.u > 1.05 || P.u < 0 || P.vz < 1)) return;
    const m = Math.hypot(dx, dy) || 1; this.stand(clamp(0.5 + 0.85 * dx / m * this.st.way, 0.05, 1), i);
  }
  stand(aim, W) { this.S = popUp(this.P, W, this.board, aim); this.state = 'ride'; this.in.setMode('ride'); this.rate = 1; ui.pads(false); ui.swipe(false); ui.say(''); ui.tags([]); this.st.marker.visible = false; au.fx.pop(); au.buzz([14, 30, 18]); this.st.track.clear(); this.shown = 0; if (this.lesson_) this.lesson_.at = Math.max(2, this.lesson_.at); if (this.Q) ui.hud(0, ''); }

  // ---------- first session ----------
  lesson() { this.cut(() => { this.clean(); this.setSpot(SPOTS[0]); this.Q = null; this.lesson_ = { at: 0, hold: 0, wait: 0 }; this.lineup(6.5); }); }
  teach(dt) {
    const L = this.lesson_, step = LESSON[L.at], S = this.S, g = this.st.guide; if (!step) return; g.visible = false;
    if (this.state === 'line') { const c = this.P.caught; L.at = c ? 1 : 0; const close = this.P.zg - this.W.zc < this.W.c * 4.2; ui.say(c ? LESSON[1].say : close || this.P.strokes ? LESSON[0].say : 'Here comes one'); ui.swipe(c); return; }
    if (this.state !== 'ride') { ui.say(''); return; }
    const r = S.rec; let bar;
    if (step.id === 'trim') { if (S.u > 0.02 && S.u < 0.7 && S.wx > 1.2 && S.t > 0.6) L.hold += dt; bar = L.hold / 3; if (bar >= 1) this.nextStep(); }
    if (step.id === 'bottom' && r.moves.concat(r.pending || []).some(m => m.type === 'bottom' && m.t > L.since)) this.nextStep();
    if (step.id === 'cutback' && r.moves.concat(r.pending || []).some(m => m.type === 'cutback' && m.t > L.since)) this.nextStep();
    if (L.at < LESSON.length) { const n = LESSON[L.at]; ui.say(n.say, bar === undefined || L.at !== 2 ? undefined : bar); this.guidePath(n.path, S, this.W); } this.rate = L.fresh > 0 ? 0.55 : 0.85; L.fresh -= dt;
  }
  nextStep() { const L = this.lesson_; ui.pop('Good'); au.fx.done(true); au.buzz(24); L.at++; L.since = this.S.t; L.hold = 0; L.fresh = 1.4; }
  guidePath(path, S, W) {
    const g = this.st.guide, n = g.count, o = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), w = sample(W, S.x, S.z, o).width; g.visible = true; let x = S.x + 1.7, u = S.u, px = S.x, pz = S.z;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n; let z;
      if (path === 'trim') { u += (0.34 - u) * 0.35; z = u * w; x += 1.15; }
      else if (path === 'bottom') { const low = S.rec.vdir > 0 || S.u < 0.5; z = lerp(S.z, w * (low ? (k < 0.55 ? 0.85 : 0.85 - (k - 0.55) * 1.5) : 0.2), smooth(k * 1.7)); x += low && k > 0.4 && k < 0.7 ? 0.6 : 1.0; }
      else if (path === 'cutback') { const back = S.rec.back || S.wx < 0.4; if (back) { x = S.x + 0.6 * i + 1; z = lerp(S.z, 0.3 * w, k); } else { const a = k * 3.4; x = S.x + 1.2 + Math.sin(a) * 2.4 - (a > 1.57 ? (a - 1.57) * 0.9 : 0); z = S.z + (1 - Math.cos(a)) * w * 0.24; } }
      else { z = lerp(S.z, -2.2, k); x += 0.8; }
      sample(W, x, z, o); const dx = x - px, dz = z - pz; e.set(0, -Math.atan2(dz, dx), 0); q.setFromEuler(e); const s = 0.62 + 0.28 * Math.max(0, Math.sin(this.t * 6 - i * 0.8)); m.compose(this.v3.set(x, o.h + 0.12, z + W.zc), q, new THREE.Vector3(s, s, s)); g.setMatrixAt(i, m); px = x; pz = z;
    }
    g.instanceMatrix.needsUpdate = true;
  }

  // ---------- one step of the world ----------
  step(dt) {
    if (this.state === 'line') return this.stepLine(dt); if (this.state === 'pick') return;
    if (this.state === 'title') { stepWave(this.W, dt); const e = stepRider(this.S, this.W, this.board, this.bot(this.S, this.W, dt), 1, dt); if ((e || this.S.t > 40) && !this.cutting) this.demoDone = true; return; }
    for (const w of this.waves) stepWave(w, dt);
    if (this.state === 'ride') {
      const inp = this.bot ? this.bot(this.S, this.W, dt) : this.inp, e = stepRider(this.S, this.W, this.board, inp, this.help, dt), r = this.S.rec;
      if (r.fresh) { const m = r.fresh; r.fresh = null; if (!this.lesson_ && m.type !== 'bottom') { ui.pop(MOVE_NAME[m.type], m.q > 0.82 ? 'big' : ''); au.fx.move(m.q); } else if (m.type === 'bottom') au.fx.tick(); au.buzz(m.q > 0.7 ? [20, 20, 30] : 16); }
      if (e) this.end(e);
    }
  }
  stepLine(dt) {
    const P = this.P, Q = this.Q; for (const w of this.waves) stepWave(w, dt);
    let W = this.W; if (Q) { const i = facing(Q, P.zg); if (!P.caught) W = this.W = i < 0 ? null : this.waves[i]; if (i < 0) { return this.setGone(); } }
    const drift = P.vz > 1.6 ? 0 : clamp(this.in.readDrift() * this.st.way, -1, 1); if (this.autoPaddle) this.autoPaddle(P, W);
    const e = stepPaddler(P, this.waves, W, this.board, drift, dt);
    if (e === 'missed') { P.caught = false; P.vz *= 0.3; if (this.t - (this.missT || -9) > 2) { this.missT = this.t; if (P.strokes > 2) ui.pop('Missed it'); } P.strokes = 0; if (!Q) this.retry(); } else if (e) this.end(e);
  }
  setGone() { if (this.cutting) return; ui.pop('Set gone by'); this.Q.set++; this.Q.scores.push(0); if (over(this.Q)) this.results(); else this.cut(() => this.lineup(6)); }
  retry() { this.cut(() => { const L = this.lesson_; this.lineup(5.5); this.lesson_ = L; }); }

  end(e) {
    const good = e === 'kick'; this.endT = 0; this.ended = e; this.in.setMode('none'); ui.swipe(false); ui.pads(false); this.rate = 1;
    if (this.S) { const r = finish(this.S, this.W, e); this.r = r; }
    else { const P = this.P; this.r = { moves: [], tube: 0, time: P.tCaught, end: e, made: false, avg: 0, vNeed: 1, H: this.W.H, depth: 0, pocket: 0, length: 0, top: P.vz }; }
    if (good) { this.state = 'out'; if (!this.lesson_) { ui.pop('Kick out'); au.fx.move(1); } }
    else {
      const S = this.S, x = S ? S.x : this.P.x, z = S ? S.z + this.W.zc : this.P.zg, h = S ? S.h : this.P.h; this.state = 'fall';
      this.F = { x, y: h + 0.5, z, vx: S ? S.wx * 0.8 : 0.5, vy: e === 'pearl' ? 3.6 : 4.4, vz: this.W.c + (e === 'pearl' ? 3 : 1.4), t: 0, a: 0, psi: S ? S.psi : 0, dir: Math.random() < 0.5 ? -1 : 1 };
      this.st.burst(x, h, z, 34, this.W.H, this.W.c); this.st.shake = calm() ? 0 : 0.35; au.fx.splash(); au.buzz([40, 30, 70]); if (ENDS[e]) ui.pop(ENDS[e]);
    }
  }
  afterEnd() {
    if (this.lesson_) { const L = this.lesson_; if (this.ended === 'kick' && L.at >= 5) { save.learned = true; store(); this.lesson_ = null; au.fx.done(true); this.surf('waikiki'); return; } if (L.at < 2) return this.retry(); return this.cut(() => { this.waves = [this.W = this.makePractice(0)]; for (let i = 0; i < 200; i++) stepWave(this.W, DT); this.S = placeOnWave(this.W, 6, 0.4); this.st.standing(); this.st.track.clear(); this.st.fresh = true; L.since = 0; L.hold = 0; L.fresh = 1.2; this.state = 'ride'; this.in.setMode('ride'); }); }
    const res = judge(this.r, this.spot), Q = this.Q, g = take(Q, this.r, res); this.res = res; this.state = 'card'; ui.hud(null, ''); ui.pop(''); save.rides++; const rec = spotSave(this.spot.id), opened = passed(this.spot.id), earned = cleared(this.spot.id); rec.best = Math.max(rec.best, res.score); for (const k of g) if (k.done) rec.done[k.id] = true; store(); this.news = this.news || []; const i = SPOTS.indexOf(this.spot);
    if (!opened && passed(this.spot.id) && SPOTS[i + 1]) this.news.push(SPOTS[i + 1].name + ' is open'); if (!earned && cleared(this.spot.id)) this.news.push('New board skin: ' + SKINS.find(k => k.by === this.spot.id).name);
    au.mix(0.5, 0.4, res.score >= 6 ? 0.7 : 0.2); ui.card(res, this.r, g, !over(Q), () => { if (over(Q)) this.results(); else this.cut(() => this.lineup(6)); });
  }
  results() { const Q = this.Q, rec = spotSave(this.spot.id), i = SPOTS.indexOf(this.spot), two = topTwo(Q), nx = SPOTS[i + 1]; rec.two = Math.max(rec.two, two); store(); this.cut(() => { this.clean(); this.state = 'result'; ui.result({ spot: this.spot, two, count: Q.scores.length, goals: goals(Q), done: rec.done, news: this.news || [], next: nx && passed(this.spot.id) && !passed(nx.id) ? nx : null, again: () => this.surf(this.spot.id) }); this.news = []; this.demo(); au.music(true); au.mix(0.7, 0.7, two >= 10 ? 0.8 : 0.4); }); }

  // ---------- one drawn frame ----------
  frame(dtReal) {
    const dt = Math.min(dtReal, 0.05); if (!this.paused) { this.acc += dt * this.rate; this.readInput(); let n = 0; while (this.acc >= DT && n++ < 12) { this.acc -= DT; this.step(DT); } if (n >= 12) this.acc = 0; this.t += dt * this.rate; }
    this.draw(this.paused ? 0 : dt * this.rate, dt); this.sound(); au.beat();
  }
  readInput() { const i = this.in.read(); this.inp.active = false; this.inp.tuck = i.tuck; if (i.on && this.state === 'ride') { const d = this.st.toWave(i.x, i.y), m = Math.hypot(d.x, d.z) || 1; this.inp.active = true; this.inp.x = d.x / m; this.inp.z = d.z / m; } }
  draw(dt, dtR) {
    const st = this.st, S = this.S, W = this.W, t = this.t;
    if (this.state === 'title' || this.state === 'result') {
      if (this.demoDone) { this.demoDone = false; const at = this.state; this.cut(() => { if (this.state === at) this.demo(); }); } st.riding(this.S, this.W, dt, t); st.water(this.waves, this.W, this.S.x, t); st.ambient(this.W, this.S.x, dt); const p = st.portrait, H = this.W.H;
      const near = clamp(this.S.dPeel, 0, 9); st.shoot(this.S.x - (p ? 0.8 + near * 0.13 : 1.6), 0.55 * H + (p ? -0.5 : 0.4), this.S.z + this.W.zc + (p ? -0.8 : 0), (p ? 0.45 : 0.86) + 0.10 * Math.sin(t * 0.12), p ? 0.24 : 0.15, (p ? 11.5 : 5.8) + 2.0 * H, p ? 56 : 44, dt, 5, true);
    } else if (this.state === 'pick') this.drawPick(dt, t);
    else if (this.state === 'line') this.drawLine(dt, t);
    else if (S || this.F) {
      if (this.state === 'ride') { st.riding(S, W, dt, t); if (this.lesson_) this.teach(dt); this.rideHud(S); }
      else if (this.state === 'out') { this.endT += dt; const k = this.endT; S.x += S.wx * dt * 0.7; S.z -= (2.6 * Math.exp(-k)) * dt; S.wx *= Math.pow(0.4, dt); st.place(S.x, seaHeight([W], S.x, S.z + W.zc) + 0.04 - 0.1 * smooth(k - 0.6), S.z + W.zc, 0, 0, S.psi, dt); st.shadowAt(S.x, 0.1, S.z + W.zc, 0.5); st.leanNow *= Math.pow(0.02, dt); st.lean.rotation.set(st.leanNow, 0, 0); const big = this.r && this.r.moves.length > 3; st.surfer.aim(big ? { claim: 1 } : { ride: 1, claim: 0.35 }, dt, 7); if (k > 1.25 && !this.gone) { this.gone = true; this.afterEnd(); } }
      else if (this.state === 'fall') { st.falling(this.F, W, dt, t); if (this.F.t > 1.9 && !this.gone) { this.gone = true; this.afterEnd(); } }
      if (this.state === 'ride') this.gone = false;
      const fx = this.state === 'fall' || this.state === 'card' && this.F && this.r && !this.r.made ? this.F.x : S ? S.x : this.P.x; st.water(this.waves, W, fx, t); st.cut(this.state === 'ride' ? S : null, W, dt); st.ambient(W, fx, dt); st.track.update(W, t);
      if (S && (this.state === 'ride' || this.state === 'out' || this.r && this.r.made)) st.rideCam(S, W, dt); else if (this.F) st.shoot(this.F.x, W.H * 0.4, this.F.z, st.portrait ? 0.9 : 0.42, 0.62, (st.portrait ? 10 : 8) + 2 * W.H, st.portrait ? 57 : 44, dt, 2.4, true);
    }
    if (this.state === 'title' || this.state === 'result') st.track.update(this.W, t);
    st.spray.step(dt); st.render(this.paused ? 0 : dtR);
  }
  rideHud(S) { if (this.lesson_) return; const sp = this.spot, first = sp.hint && spotSave(sp.id).plays < 3 && this.Q && this.Q.set === 0 && !this.bot; ui.say(first && S.t > 1.2 && S.t < 5 ? sp.hint : ''); this.shown += (S.gs * 3.6 - this.shown) * 0.12; ui.hud(this.shown, S.closing > 0.3 ? '<b style="color:var(--sun)">Closing, kick out</b>' : S.inBarrel ? 'In the barrel' : ''); const n = S.rec.moves.length; au.mix(0.75, clamp(0.35 + n * 0.12, 0, 1), clamp(n * 0.22, 0, 1)); if (S.push > 0 && !this.buzzed && this.inp.tuck === false && S.pumped > 0.6) { au.buzz(8); this.buzzed = true; } else if (S.push <= 0) this.buzzed = false; }
  drawLine(dt, t) {
    const st = this.st, P = this.P, W = this.W || this.waves[this.waves.length - 1], away = this.W ? P.zg - this.W.zc : 99, close = this.W ? smooth(1 - (away - this.W.c * 1.2) / (this.W.c * 2.6)) : 0, going = P.vz > 0.9 || P.caught;
    this.chase += ((going ? 1 : close * 0.5) - this.chase) * (1 - Math.exp(-2.2 * dt)); const pose = going || close > 0.55 || P.strokes ? 'prone' : 'sit'; st.paddling(P, this.waves, pose, dt, t); st.water(this.waves, W, P.x, t); st.ambient(W, P.x, dt); st.lineupCam(P, W, dt, this.chase);
    // slow the world while the stand-up window is open, by how much help was asked for
    const slow = P.caught ? lerp(1, this.lesson_ ? 0.38 : 0.55, Math.max(this.help, this.lesson_ ? 1 : 0)) : this.lesson_ && going ? 0.8 : 1; this.rate += (slow - this.rate) * Math.min(1, dt * 14 + 0.02);
    const m = st.marker; m.visible = !!this.W && this.help > 0 && !P.caught && !!this.Q && away > 4; if (m.visible) { const x = this.W.x0 + 3.2; m.position.set(x, seaHeight(this.waves, x, 0.2) + 0.1, 0.2); const k = 1 + 0.06 * Math.sin(t * 4); m.scale.set(k, 1, k); m.material.opacity = Math.abs(P.x - x) < 1.6 ? 0.95 : 0.55; m.material.color.setHex(Math.abs(P.x - x) < 1.6 ? 0xffdf4d : 0xffffff); }
    this.padsOn = close > 0.3 || going; ui.pads(this.padsOn && !P.caught); ui.swipe(P.caught && (this.help > 0 || this.lesson_)); if (P.caught && !this.buzzC) { this.buzzC = true; au.buzz(22); } if (!P.caught) this.buzzC = false;
    if (this.lesson_) this.teach(dt); else { ui.say(P.caught ? (this.help > 0 ? 'Swipe up' : '') : close > 0.35 && this.help > 0 && P.strokes < 3 ? 'Paddle' : ''); }
    if (this.Q) ui.tags(this.waves.map((w, i) => this.tagFor(w, i)));
  }
  tagFor(w, i) { const away = this.P.zg - w.zc; if (away < 5 || this.P.caught) return null; const x = w.x0 + 3; this.v3.set(x * this.st.way, w.H * 0.75 + 0.7, w.zc).project(this.st.cam); if (this.v3.z > 1 || Math.abs(this.v3.x) > 0.9 || this.v3.y > 0.8) return null; const k = w.vNeed / this.spot.H > 0 ? Math.round(clamp((w.vNeed * 3.6 - 14) / 5, 1, 3)) : 1; return { txt: `${w.H.toFixed(1)} m <b>${(this.st.way > 0 ? '›' : '‹').repeat(k)}</b>`, x: (this.v3.x * 0.5 + 0.5) * innerWidth, y: (0.5 - this.v3.y * 0.5) * innerHeight, a: clamp(1.4 - away / 60, 0.35, 1) }; }
  drawPick(dt, t) {
    const st = this.st; this.boardK = (this.boardK || 0) + ((this.boardTab ? 1 : 0) - (this.boardK || 0)) * (1 - Math.exp(-4 * dt)); const k = this.boardK, p = st.portrait; if (!this.calmW) this.calmW = makeWave({ ...SPOTS[0], H: 0.25 }, { eta: 30, zb: 100 });
    this.pickT += dt; const psi = st.surfer.face * (Math.PI / 2 - 0.45 * (1 - k)) + 0.3 * Math.sin(t * 0.35) * (1 - k * 0.6); st.water([], null, 0, t); st.place(0, 0.02 + 0.03 * Math.sin(t * 1.4), 0, 0.02 * Math.sin(t), 0.02 * Math.cos(t * 0.8), psi, dt); st.shadowAt(0, 0, 0, 0.8); st.lean.rotation.set(0.03 * Math.sin(t * 1.1), 0, 0); st.surfer.aim({ ride: 0.55, stand: 0.45 }, dt, 6, g => { g.pel.y += 0.012 * Math.sin(t * 2.1); g.hF.y += 0.03 * Math.sin(t * 1.7); }); st.track.mesh.visible = false; st.main.mesh.visible = false;
    const yaw = 0.06, tilt = lerp(0.13, 0.85, k), dist = lerp(p ? 6.0 : 4.2, p ? 7.6 : 5.2, k); st.shoot(p ? 0 : -1.35 * st.way, p ? lerp(-0.05, -1.0, k) - 0.5 * clamp((740 - st.h) / 70, 0, 1) * (1 - k) : lerp(0.86, 0.1, k), p ? lerp(0, 0.7, k) : 0, yaw, tilt, dist, p ? 52 : 40, dt, 5);
  }
  sound() {
    if (this.paused) return au.surf(0.05, 0, 0, true, this.t); const S = this.S, W = this.W; if ((this.state === 'ride' || this.state === 'title') && S && W) { const near = Math.exp(-Math.max(0, S.dPeel || 9) / 6); au.surf(clamp(0.12 + 0.85 * near * (0.6 + 0.2 * W.H), 0, 1) * (this.state === 'title' ? 0.4 : 1), clamp((S.ul || 0) / 9, 0, 1), clamp(Math.abs(S.psiDot) * (S.ul || 0) / 14, 0, 1), S.inBarrel, this.t); }
    else if (this.state === 'fall') au.surf(0.9, 0, 0, this.F.t > 0.25 && this.F.t < 1.2, this.t); else au.surf(this.W && this.W.t > this.W.tb ? 0.4 : 0.12, 0, 0, false, this.t);
  }
}
