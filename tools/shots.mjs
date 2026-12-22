// Plays scripted moments in Chrome and takes pictures of them. Also measures the cost of a frame.
// node tools/shots.mjs outDir [--only a,b] [--url file-or-http] [--log]   (--log prints each picture as base64)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';

const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : process.argv[i + 1]; }, has = n => process.argv.includes('--' + n);
const out = process.argv[2] || 'shots', only = arg('only') && arg('only').split(','); mkdirSync(out, { recursive: true });
const PORT = 8123, DBG = 9333, sleep = ms => new Promise(r => setTimeout(r, ms));
const server = await serve(PORT);
const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--remote-debugging-port=' + DBG, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'surf-')), '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let ws, id = 0; const wait = new Map(), errors = [];
for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${DBG}/json`)).json(); const p = l.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; }); } } catch { await sleep(250); } }
const send = (method, params = {}) => new Promise((ok, no) => { const n = ++id; wait.set(n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params })); });
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const [ok, no] = wait.get(d.id); wait.delete(d.id); d.error ? no(new Error(d.error.message)) : ok(d.result); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); else if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) { const t = d.params.args.map(a => a.value || a.description).join(' '); console.log('[page]', t.slice(0, 900)); if (d.params.type === 'error') errors.push(t); } };
const run = async js => { const r = await send('Runtime.evaluate', { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
await send('Runtime.enable'); await send('Page.enable');

// helpers that live in the page: run the game at a fixed step with drawing off, then draw once
const PAGE = `
  const { game: g, stage: st } = surfTest; g.still = true; st.fixedRes = true; const F = 1 / 60;
  const go = (s, until) => { st.skip = true; let n = Math.round(s / F); while (n-- > 0 && !(until && until())) g.frame(F); st.skip = false; };
  const { makeBot } = await import('/src/sim/bots.js'); const { save } = await import('/src/save.js');
  const { placeOnWave } = await import('/src/sim/rider.js'); const { makeWave, stepWave } = await import('/src/sim/wave.js'); const { spotById } = await import('/src/sim/spots.js');
  while (g.cutting) await new Promise(r => setTimeout(r, 60)); (await import('/src/ui.js')).fade(false);
  save.learned = true; save.look.picked = true; g.bot = null; g.autoPaddle = null;
  const ride = (spot, bot, k = 1.1, ahead = 6) => { g.surf(spot); g.waves = [g.W = makeWave({ ...g.spot, H: g.spot.H * k }, { eta: 0, life: g.spot.life, vary: 0.6, phase: 1 })]; for (let i = 0; i < 300; i++) stepWave(g.W, 1 / 120); g.S = placeOnWave(g.W, ahead, 0.35); g.state = 'ride'; g.in.setMode('ride'); g.shown = 20; g.bot = makeBot(bot); st.fresh = true; document.getElementById('sub').innerHTML = ''; };
  const paddle = () => { let n = 0; g.autoPaddle = (P, W) => { if (W && !P.caught && P.zg - W.zc < W.c * 3 && P.t - P.lastTap > 0.33) g.tap(n++ % 2 ? 1 : -1); }; };
`;
const SHOTS = {
  title: `g.home(); go(7);`,
  late: `ride('bells', 'trim', 1, 7); go(40, () => g.S.closing > 0.8);`,
  pick: `save.look = Object.assign(save.look, { tone: 3, hair: 2, hairTone: 0, suit: 1 }); g.pick(); go(1.5);`,
  board: `save.board = 'fish'; g.pick(); g.boardTab = true; (await import('/src/ui.js')).pickTab('board'); (await import('/src/ui.js')).pick(); go(2.5); g.boardTab = false; save.board = 'foamie';`,
  breaks: `save.spots.waikiki = { done: { ride: true, skill: true }, best: 6.17, two: 11.2, plays: 3 }; g.home(); go(5); (await import('/src/ui.js')).breaks();`,
  lineup: `g.surf('waikiki'); go(2.4);`,
  paddle: `g.surf('waikiki'); paddle(); go(12, () => g.P && g.P.zg - g.W.zc < 6.5 && g.P.strokes > 4);`,
  pop: `g.surf('waikiki'); paddle(); go(14, () => g.P.caught && g.P.tCaught > 0.25);`,
  trim: `ride('waikiki', 'trim'); go(3);`,
  bottom: `ride('waikiki', 'carve'); go(14, () => g.S.t > 3 && g.S.u > 0.62 && g.S.psiDot > 0.9);`,
  cutback: `ride('malibu', 'cutback'); go(16, () => g.S.t > 2 && g.S.rec.back && g.S.wx < -0.5);`,
  malibu: `ride('malibu', 'trim'); go(3.2);`,
  bells: `ride('bells', 'trim', 1, 9); go(3);`,
  pocket: `ride('bells', 'tube', 1.12); go(16, () => g.S.t > 2 && g.S.inBarrel && g.S.rec.tubeNow > 0.9);`,
  top: `ride('bells', 'carve'); go(16, () => g.S.t > 2 && g.S.u < 0.3 && g.S.psiDot < -0.8);`,
  wipeout: `ride('bells', 'straight'); go(9, () => g.state === 'fall' && g.F.t > 0.32);`,
  lesson: `save.learned = false; g.lesson(); paddle(); go(16, () => g.P.caught); g.stand(0.7, g.W); g.bot = makeBot('trim'); go(1.6); save.learned = true;`,
  card: `ride('waikiki', 'cutback'); go(40, () => g.state === 'card'); go(0.2);`,
  result: `ride('waikiki', 'cutback'); g.Q.scores = [4.5, 6.17]; g.Q.set = 3; g.Q.made = 1; go(40, () => g.state === 'card'); g.results(); go(4);`
};
const SIZE = { portrait: [412, 892], landscape: [892, 412] };
let fail = 0;
for (const [o, [w, h]] of Object.entries(SIZE)) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?shots${has('aa') ? '&aa' : ''}` }); let ready = false; for (let i = 0; i < 80 && !ready; i++) { await sleep(150); ready = await run('return !!window.surfReady').catch(() => false); }
  if (!ready) { console.log('page never became ready'); fail = 1; break; }
  for (const [name, js] of Object.entries(SHOTS)) {
    if (only && !only.includes(name) && !only.includes(name + '-' + o)) continue;
    try {
      const info = await run(PAGE + js + ` await document.fonts.ready; if (g.state !== 'card') g.frame(F); st.render(0); const s = g.S, c = st.r.info.render; return g.state + ' calls ' + c.calls + ' tris ' + c.triangles + (s ? ' u ' + (+s.u).toFixed(2) + ' dPeel ' + (+s.dPeel).toFixed(1) + ' t ' + s.t.toFixed(1) : '');`);
      await sleep(380); const p = await send('Page.captureScreenshot', { format: 'jpeg', quality: 66 }); writeFileSync(join(out, `${name}-${o}.jpg`), Buffer.from(p.data, 'base64')); console.log(name, o, info);
      if (has('log')) console.log(`@@SHOT ${name}-${o} ${p.data} @@`);
    } catch (e) { fail = 1; console.log('FAILED', name, o, e.message.slice(0, 700)); }
  }
}
// one whole first visit through the real buttons and a real swipe: title, surfer, first session, a set at Waikiki, result, then again from the saved file
const visit = await run(PAGE + `localStorage.clear(); (await import('/src/save.js')).reset(); save.learned = false; save.look.picked = false; save.spots = {}; g.bot = null; g.home();
  const press = t => { const b = [...document.querySelectorAll('.s.on button')].find(x => x.textContent.trim().startsWith(t) && !x.disabled); if (!b) throw new Error('no button ' + t + ' on ' + (document.querySelector('.s.on') || {}).id); b.click(); }, log = [];
  const sea = document.getElementById('sea'), pt = (type, x, y) => sea.dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const swipeUp = () => { pt('pointerdown', 200, 300); pt('pointermove', 190, 280); pt('pointermove', 180, 230); pt('pointerup', 180, 230); };
  press('Surf'); if (g.state !== 'pick') throw new Error('expected the surfer screen'); press('Paddle out'); if (!g.lesson_) throw new Error('expected the first session');
  paddle(); const kinds = { trim: 'trim', bottom: 'carve', cutback: 'cutback', kick: 'over' }; let had = null, seen = new Set();
  go(120, () => { if (g.lesson_) { const id = ['paddle', 'pop', 'trim', 'bottom', 'cutback', 'kick'][g.lesson_.at]; seen.add(id); if (g.state === 'line' && g.P.caught) swipeUp(); if (g.state === 'ride' && id !== had) { had = id; g.bot = makeBot(kinds[id] || 'trim'); } } return !g.lesson_ && !!g.Q; });
  log.push('lesson steps ' + [...seen].join(' ')); if (!save.learned) throw new Error('first session did not finish, at ' + JSON.stringify(g.lesson_) + g.state);
  for (let i = 0; i < 4; i++) { g.bot = makeBot(i ? 'cutback' : 'carve'); paddle(); go(90, () => { if (g.state === 'line' && g.P.caught) swipeUp(); return g.state === 'card'; }); if (g.state !== 'card') throw new Error('no score card, state ' + g.state); log.push(g.res.score.toFixed(2)); press(i < 3 ? 'Next set' : 'Finish'); }
  if (g.state !== 'result') throw new Error('no result'); const kept = JSON.parse(localStorage.getItem('surf-game-1')); if (!kept.learned || !kept.spots.waikiki.done.ride || !(kept.spots.waikiki.best > 0)) throw new Error('progress was not saved'); press('Malibu'); if (g.spot.id !== 'malibu' || g.state !== 'line') throw new Error('Malibu did not open'); g.pause(); if (!g.paused) throw new Error('no pause'); if (g.back() !== true || g.paused) throw new Error('back should close the pause screen'); g.bot = null; g.autoPaddle = null; return log.join(' / ');`).catch(e => { fail = 1; return 'FAILED ' + e.message; });
console.log('page: a first visit:', visit);
// cost of a frame without the graphics chip: sim, water sheet, poses, buffers
const cost = await run(PAGE + `const out = {}; for (const [spot, bot] of [['waikiki', 'cutback'], ['bells', 'cutback']]) { ride(spot, bot); st.skip = true; for (let i = 0; i < 120; i++) g.frame(F); const T = []; for (let i = 0; i < 480 && g.state === 'ride'; i++) { const a = performance.now(); g.frame(F); T.push(performance.now() - a); } T.sort((a, b) => a - b); st.skip = false; g.frame(F); st.render(0); const c = st.r.info; out[spot] = { median: +T[T.length >> 1].toFixed(2), p95: +T[Math.floor(T.length * 0.95)].toFixed(2), calls: c.render.calls, triangles: c.render.triangles, textures: c.memory.textures, frames: T.length }; } return JSON.stringify(out);`).catch(e => { fail = 1; return e.message; });
console.log('frame cost (ms of script on this machine):', cost);
try { for (const v of Object.values(JSON.parse(cost))) if (v.calls > 40 || v.triangles > 200000 || v.median > 8) { console.log('over budget: at most 40 calls, 200000 triangles, 8 ms'); fail = 1; } } catch { fail = 1; }
// the one-file build must start on its own and ask for nothing
if (existsSync('dist/index.html')) {
  const asked = []; const old = ws.onmessage; ws.onmessage = m => { const d = JSON.parse(m.data); if (d.method === 'Network.requestWillBeSent' && !/^(data|blob):/.test(d.params.request.url)) asked.push(d.params.request.url); old(m); }; await send('Network.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/dist/index.html?shots` }); let ok = false; for (let i = 0; i < 80 && !ok; i++) { await sleep(150); ok = await run('return !!window.surfReady').catch(() => false); }
  const extra = asked.filter(u => !/dist\/index\.html|favicon/.test(u)); console.log('page: one-file build', ok ? 'starts' : 'DOES NOT START', '/ other requests', extra.length); if (!ok || extra.length) { fail = 1; console.log(extra.join('\n')); }
}
if (errors.length) { console.log('page errors:\n' + [...new Set(errors)].join('\n').slice(0, 4000)); fail = 1; }
chrome.kill(); server.close(); process.exit(fail);
