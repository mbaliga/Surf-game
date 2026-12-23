// Plays scripted moments in Chrome and takes pictures of them. Also measures the cost of a frame.
// node tools/shots.mjs outDir [--only a,b] [--url file-or-http] [--log]   (--log prints each picture as base64)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';
import { PAGE, SHOTS } from './moments.mjs';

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

// A phone gets every moment. Tablets, a third of a tablet screen, an odd window and the smallest phone get the ones where the layout can go wrong.
const SOME = ['title', 'pick', 'breaks', 'paddle', 'trim', 'pocket', 'card', 'result', 'settings', 'paused'];
const SIZE = { portrait: [412, 892], landscape: [892, 412], 'tablet-portrait': [820, 1180, SOME], 'tablet-landscape': [1180, 820, SOME], third: [375, 1180, ['pick', 'card', 'trim']], window: [640, 560, ['title', 'pick', 'card', 'settings']], small: [375, 667, ['title', 'pick', 'board', 'card', 'result', 'settings', 'paused']], 'small-landscape': [667, 375, ['title', 'pick', 'board', 'card', 'settings']] };
let fail = 0;
for (const [o, [w, h, few]] of Object.entries(SIZE)) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?shots${has('aa') ? '&aa' : ''}` }); let ready = false; for (let i = 0; i < 80 && !ready; i++) { await sleep(150); ready = await run('return !!window.surfReady').catch(() => false); }
  if (!ready) { console.log('page never became ready'); fail = 1; break; }
  for (const [name, js] of Object.entries(SHOTS)) {
    if (few && !few.includes(name) || !few && ['settings', 'paused'].includes(name)) continue;
    if (only && !only.includes(name) && !only.includes(name + '-' + o)) continue;
    try {
      const info = await run(PAGE + js + ` await document.fonts.ready; if (g.state !== 'card') g.frame(F); st.render(0); const s = g.S, c = st.r.info.render, wide = [...document.querySelectorAll('.s.on *, #say.on, #sub')].filter(e => { const b = e.getBoundingClientRect(); return b.width && e.checkVisibility() && (b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.left < -1 || b.top < -1); }); if (wide.length) console.warn('off screen: ' + [...new Set(wide.map(e => e.tagName + ' ' + e.className + ' ' + e.textContent.slice(0, 30)))].slice(0, 4).join(' | ')); return g.state + ' calls ' + c.calls + ' tris ' + c.triangles + (s ? ' u ' + (+s.u).toFixed(2) + ' dPeel ' + (+s.dPeel).toFixed(1) + ' t ' + s.t.toFixed(1) : '');`);
      await sleep(380); const p = await send('Page.captureScreenshot', { format: 'jpeg', quality: 66 }); writeFileSync(join(out, `${name}-${o}.jpg`), Buffer.from(p.data, 'base64')); console.log(name, o, info);
      if (has('log')) console.log(`@@SHOT ${name}-${o} ${p.data} @@`);
    } catch (e) { fail = 1; console.log('FAILED', name, o, e.message.slice(0, 700)); }
  }
}
// one whole first visit through the real buttons and a real swipe: title, surfer, first session, a set at Waikiki, result, then again from the saved file
const visit = await run(PAGE + `localStorage.clear(); (await surfTest.load('/src/save.js')).reset(); save.learned = false; save.look.picked = false; save.spots = {}; g.bot = null; g.home();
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
