// Scripted moments for pictures, shared by the Chrome run and the iPhone and iPad run.
// helpers that live in the page: run the game at a fixed step with drawing off, then draw once
export const PAGE = `
  const { game: g, stage: st } = surfTest; g.still = true; st.fixedRes = true; const F = 1 / 60;
  const go = (s, until) => { st.skip = true; let n = Math.round(s / F); while (n-- > 0 && !(until && until())) g.frame(F); st.skip = false; };
  const { makeBot } = await surfTest.load('/src/sim/bots.js'); const { save } = await surfTest.load('/src/save.js');
  const { placeOnWave } = await surfTest.load('/src/sim/rider.js'); const { makeWave, stepWave } = await surfTest.load('/src/sim/wave.js'); const { spotById } = await surfTest.load('/src/sim/spots.js');
  while (g.cutting) await new Promise(r => setTimeout(r, 60)); (await surfTest.load('/src/ui.js')).fade(false);
  save.learned = true; save.look.picked = true; g.bot = null; g.autoPaddle = null;
  const ride = (spot, bot, k = 1.1, ahead = 6) => { g.surf(spot); g.waves = [g.W = makeWave({ ...g.spot, H: g.spot.H * k }, { eta: 0, life: g.spot.life, vary: 0.6, phase: 1 })]; for (let i = 0; i < 300; i++) stepWave(g.W, 1 / 120); g.S = placeOnWave(g.W, ahead, 0.35); g.state = 'ride'; g.in.setMode('ride'); g.shown = 20; g.bot = makeBot(bot); st.fresh = true; document.getElementById('sub').innerHTML = ''; };
  const paddle = () => { let n = 0; g.autoPaddle = (P, W) => { if (W && !P.caught && P.zg - W.zc < W.c * 3 && P.t - P.lastTap > 0.33) g.tap(n++ % 2 ? 1 : -1); }; };
`;
export const SHOTS = {
  title: `g.home(); go(7);`,
  late: `ride('bells', 'trim', 1, 7); go(40, () => g.S.closing > 0.8);`,
  pick: `save.look = Object.assign(save.look, { tone: 3, hair: 2, hairTone: 0, suit: 1 }); g.pick(); go(1.5);`,
  board: `save.board = 'fish'; g.pick(); g.boardTab = true; (await surfTest.load('/src/ui.js')).pickTab('board'); (await surfTest.load('/src/ui.js')).pick(); go(2.5); g.boardTab = false; save.board = 'foamie';`,
  breaks: `save.spots.waikiki = { done: { ride: true, skill: true }, best: 6.17, two: 11.2, plays: 3 }; g.home(); go(5); (await surfTest.load('/src/ui.js')).breaks();`,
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
  settings: `g.home(); go(5); g.settings();`,
  paused: `g.surf('waikiki'); go(2.4); g.pause();`,
  result: `ride('waikiki', 'cutback'); g.Q.scores = [4.5, 6.17]; g.Q.set = 3; g.Q.made = 1; go(40, () => g.state === 'card'); g.results(); go(4);`
};
// node tools/moments.mjs trim pocket   prints them for the iPhone and iPad test
if (process.argv[1] && process.argv[1].endsWith('moments.mjs')) console.log(JSON.stringify(process.argv.slice(2).map(n => [n, PAGE + SHOTS[n] + ' await document.fonts.ready; g.frame(F); st.render(0); return g.state;'])));
