import { Stage } from './view/stage.js';
import { Input } from './input.js';
import { Game } from './game.js';
import * as au from './audio.js';

const q = new URLSearchParams(location.search), test = q.has('shots');
const canvas = document.getElementById('sea');
const stage = new Stage(canvas, { keep: test, antialias: !test || q.has('aa') });
const game = new Game(stage, new Input(canvas));
let last = 0, stop = false;
function loop(now) { if (stop) return; requestAnimationFrame(loop); if (!last) last = now; const dt = (now - last) / 1000; last = now; if (dt > 0) game.frame(dt); }
addEventListener('resize', () => stage.resize());
document.addEventListener('visibilitychange', () => { if (document.hidden) { game.pause(); au.sleep(true); } else { last = 0; au.sleep(false); } });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); game.pause(); }); canvas.addEventListener('webglcontextrestored', () => location.reload());
window.surfBack = () => game.back();                              // the Android shell asks this first
game.home();
if (test) { stop = true; window.surfTest = { game, stage }; window.surfReady = true; } else requestAnimationFrame(loop);
