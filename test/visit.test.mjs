// A whole first visit, through the real menus and touch handling, with nothing drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ui, sea, renderer } from './reference/fake-page.mjs';
const { Stage } = await import('../src/view/stage.js'), { Input } = await import('../src/input.js'), { Game } = await import('../src/game.js'), { save } = await import('../src/save.js'), { makeBot } = await import('../src/sim/bots.js');

const g = new Game(new Stage(sea, { renderer }), new Input(sea)); g.still = true; g.st.fixedRes = true;
const run = (s, until) => { for (let i = 0; i < s * 60; i++) { if (until && until()) return true; g.frame(1 / 60); } return !until; };
const press = t => { const s = ui.children.find(e => e.cls.has('s') && e.cls.has('on')), b = s && s.all().find(e => e.tag === 'button' && !e.disabled && (e.textContent.trim().startsWith(t) || e.attrs['aria-label'] === t)); assert.ok(b, `no "${t}" on ${s && s.id}`); b.onclick(); };
const touch = (t, id, x, y) => sea.fire(t, { pointerId: id, clientX: x, clientY: y });
const paddle = () => { let n = 0; g.autoPaddle = (P, W) => { if (W && !P.caught && P.zg - W.zc < W.c * 3 && P.t - P.lastTap > 0.33) { const x = n++ % 2 ? 300 : 100; touch('pointerdown', 9, x, 700); touch('pointerup', 9, x, 700); } }; };
const swipe = () => { touch('pointerdown', 5, 200, 600); touch('pointermove', 5, 190, 575); touch('pointermove', 5, 180, 520); touch('pointerup', 5, 180, 520); };

test('first visit: surfer, first session, four sets, result, saved, next break', () => {
  g.home(); run(2); press('Surf'); assert.equal(g.state, 'pick'); press('Next Suit'); press('Board'); press('Next Shape'); run(1); assert.equal(save.board, 'longboard'); press('Previous Shape'); press('Paddle out'); assert.ok(g.lesson_);
  paddle(); const bots = { trim: 'trim', bottom: 'carve', cutback: 'cutback', kick: 'over' }, ids = ['paddle', 'pop', 'trim', 'bottom', 'cutback', 'kick'], seen = new Set(); let had;
  assert.ok(run(150, () => { if (g.lesson_) { const id = ids[g.lesson_.at]; seen.add(id); if (g.state === 'line' && g.P.caught) swipe(); if (g.state === 'ride' && id !== had) { had = id; g.bot = makeBot(bots[id] || 'trim'); } } return !g.lesson_ && g.Q; }), 'stuck at ' + JSON.stringify(g.lesson_) + g.state);
  assert.deepEqual([...seen], ids); assert.ok(save.learned);
  for (let i = 0; i < 4; i++) { g.bot = makeBot(i ? 'cutback' : 'carve'); paddle(); assert.ok(run(120, () => { if (g.state === 'line' && g.P.caught) swipe(); return g.state === 'card'; }), 'set ' + i + ' ended in ' + g.state); assert.ok(g.res.score > 0); press(i < 3 ? 'Next set' : 'Finish'); }
  assert.equal(g.state, 'result'); const kept = JSON.parse(localStorage.getItem('surf-game-1')); assert.ok(kept.spots.waikiki.done.ride && kept.spots.waikiki.best > 2); press('Malibu'); assert.equal(g.spot.id, 'malibu'); assert.equal(g.state, 'line');
});
test('thumb steering: the stick turns the board, a second thumb crouches, lifting lets go', () => {
  g.bot = null; paddle(); assert.ok(run(60, () => { if (g.state === 'line' && g.P.caught) swipe(); return g.state === 'ride'; })); touch('pointerdown', 1, 150, 600); touch('pointermove', 1, 100, 610); run(0.6); assert.ok(g.inp.active && g.inp.x > 0.3, 'left on screen runs along a right-hander'); touch('pointerdown', 2, 330, 600); run(0.3); assert.ok(g.S.tuck); touch('pointerup', 2, 330, 600); run(0.1); assert.ok(!g.S.tuck); touch('pointerup', 1, 100, 610); run(0.05); assert.ok(!g.inp.active);
});
test('pause holds the sea still; back closes pause, then pauses, and only the title lets go', () => {
  g.pause(); const z = g.W.zc; run(1); assert.equal(g.W.zc, z); assert.equal(g.back(), true); assert.ok(!g.paused); assert.equal(g.back(), true); assert.ok(g.paused); press('Leave the water'); assert.equal(g.state, 'title'); assert.equal(g.back(), false);
});
test('never standing up, and going straight in, both end in a wipeout and a score card', () => { press('Surf'); press('Waikiki'); g.bot = null; paddle(); assert.ok(run(60, () => g.state === 'fall')); assert.ok(['late', 'pearl'].includes(g.ended)); assert.ok(run(5, () => g.state === 'card')); press('Next set'); g.bot = makeBot('straight'); paddle(); assert.ok(run(60, () => { if (g.state === 'line' && g.P.caught) swipe(); return g.state === 'card'; })); assert.equal(g.r.made, false); g.home(); });
test('letting every set go by still ends in a result', () => { g.autoPaddle = null; press('Surf'); press('Waikiki'); assert.ok(run(200, () => g.state === 'result'), g.state); });
test('settings change help and motion, and clearing progress needs two taps', () => { g.home(); press('Settings'); press('Sim'); assert.equal(g.help, 0); press('Cruise'); assert.equal(g.help, 1); press('Clear progress'); assert.ok(save.spots.waikiki); press('Tap again'); assert.ok(!save.spots.waikiki); });
