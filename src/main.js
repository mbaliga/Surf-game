import { Stage } from './view/stage.js';
import { Input } from './input.js';
import { Game } from './game.js';
import * as au from './audio.js';

const q = new URLSearchParams(location.search), test = q.has('shots');
const canvas = document.getElementById('sea');
const stage = new Stage(canvas, { keep: test, antialias: !test || q.has('aa') });
const game = new Game(stage, new Input(canvas));
let last = 0, stop = false;
function loop(now) { if (stop) return; requestAnimationFrame(loop); if (!last) last = now; const dt = (now - last) / 1000; last = now; if (innerWidth !== stage.w || innerHeight !== stage.h) stage.resize(); if (dt > 0) game.frame(dt); }
addEventListener('resize', () => stage.resize());
const away = on => { if (on) { game.pause(); au.sleep(true); } else { last = 0; stage.capped = false; au.sleep(false); } };
document.addEventListener('visibilitychange', () => away(document.hidden));
document.addEventListener('touchstart', () => {}, { passive: true });     // Safari only shows a button as pressed if someone listens
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); game.pause(); }); canvas.addEventListener('webglcontextrestored', () => location.reload());
window.surfBack = () => game.back();                              // the Android shell asks this first
window.surfAway = away;                                           // the iPhone and iPad shell says when a call or another app takes over
game.home();
if (test) { stop = true; window.surfTest = { game, stage, load: p => import(p) }; window.surfReady = true; } else requestAnimationFrame(loop);
