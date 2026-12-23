// Screens and words over the sea. No boxes: type on water.
import { save, store, reset, spotSave, passed, cleared } from './save.js';
import { fx, settings, wake } from './audio.js';
import { tell, canBuzz } from './shell.js';
import { SPOTS } from './sim/spots.js';
import { BOARDS, feel } from './sim/boards.js';
import { CRITERIA } from './sim/judge.js';
import { SKINS, skinById } from './view/board3d.js';
import { SUITS, HAIRS, SKIN_TONES, HAIR_TONES } from './view/surfer.js';

const root = document.getElementById('ui');
export const el = (tag, cls, html, kids) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; if (kids) e.append(...kids); return e; };
const btn = (txt, cls, fn, snd = 'pick') => { const b = el('button', cls, txt); b.onclick = () => { wake(); fx[snd](); fn(b); }; b.onpointerenter = e => { if (e.pointerType === 'mouse') fx.tick(); }; b.onfocus = () => { if (b.matches(':focus-visible')) fx.tick(); }; return b; };
const ICON = { back: '<svg viewBox="0 0 24 24"><path d="M14 5l-7 7 7 7"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M9 6v12M15.5 6v12"/></svg>', info: '<svg viewBox="0 0 24 24"><path d="M12 11v7M12 6.2v.1"/></svg>' };
const ico = (k, label, fn, snd) => { const b = btn(ICON[k], 'ic', fn, snd); b.setAttribute('aria-label', label); return b; };
// one cell in three pieces, a piece for each goal
const PIECES = ['M15 2.6c4.5-.4 9.4 1.9 11.3 6.2.9 2-.4 3.700-2.300 4.100l-6.600 1.100c-1.700.200-3-.700-3.300-2.300l-1.100-6c-.300-1.700.400-2.900 2-3.100z', 'M26.900 15.900c.700 4.500-1.600 9.200-5.700 10.800-1.800.700-3.200-.300-3.700-1.900l-1.800-5.100c-.500-1.500.200-2.900 1.700-3.300l6.500-1.700c1.600-.400 2.800-.200 3 1.200z', 'M9.700 4.300l1.400 7.200c.500 2.500 1 4.700 2.200 7.900l2 5.300c.600 1.700-.300 3-2.200 2.900C6.900 27.300 2.800 21.900 2.900 15.300 3 10.400 5 6.300 8 4c.900-.700 1.500-.600 1.700.300z'];
export const cell = done => `<svg class="cell" viewBox="0 0 30 30" aria-hidden="true">${['ride', 'skill', 'score'].map((k, i) => `<path d="${PIECES[i]}" class="${done && done[k] ? 'y' : ''}"/>`).join('')}</svg>`;

const screens = {}; const screen = (id, ...kids) => { const s = el('div', 's', '', kids); s.id = 's-' + id; s.dataset.id = id; root.append(s); screens[id] = s; return s; };
export let G = null;                                               // the game's actions, set by main
export function build(actions) {
  G = actions;
  screen('title'); screen('pick'); screen('breaks'); screen('set'); screen('pause'); screen('card'); screen('result');
  const hud = screen('hud', el('div', 'top', '', [el('div', '', '<div class="v" id="spd"></div><div id="sub"></div>'), ico('pause', 'Pause', () => G.pause(), 'back')])); hud.querySelector('.top').parentNode.id = 'hud';
  root.append(el('div', '', '')); root.lastChild.id = 'say'; root.append(el('div', '', '')); root.lastChild.id = 'pop'; root.append(el('div', '', '')); root.lastChild.id = 'swipe';
  const paddle = '<svg viewBox="0 0 60 60" class="PS"><path d="M31 4c6 5 10 14 9 22-1 6-4 9-6 12-1 6 0 12-1 17-1 2-5 2-6 0-1-5 0-11-1-17-3-3-6-7-7-12C18 18 24 8 31 4z"/></svg>'; root.append(el('div', '', paddle.replace('PS', 'pl') + paddle.replace('PS', 'pr'))); root.lastChild.id = 'pads';
  root.append(el('div', '', '<svg viewBox="0 0 104 104"><path d="M20 30a40 40 0 0 1 24-17M62 13a40 40 0 0 1 24 20M91 48a40 40 0 0 1-9 27M66 88a40 40 0 0 1-30 0M20 74a40 40 0 0 1-7-26"/></svg><i></i>')); root.lastChild.id = 'stick';
  for (let i = 0; i < 3; i++) root.append(el('div', 'tag', '')); root.append(el('div', '', '')); root.lastChild.id = 'hint'; root.append(el('div', '', '')); root.lastChild.id = 'fade';
}
const $ = id => document.getElementById(id);
export function show(id) { for (const k in screens) (screens[k]).classList.toggle('on', k === id); $('hint').classList.remove('on'); tell({ play: id === 'hud' }); root.style.setProperty('--vig', id === 'hud' ? 0.3 : 1); root.classList.toggle('dusk', ['card', 'result', 'breaks', 'set', 'pause'].includes(id)); }
export const fade = on => $('fade').classList.toggle('on', on);
const info = (html) => ico('info', 'More', () => { const h = $('hint'); h.innerHTML = html; h.classList.toggle('on'); }, 'tick');

export function title() {
  const s = screens.title; s.replaceChildren(el('h1', 'fast', 'Surf<br>game'), el('div', 'sp'),
    el('nav', 'menu', '', [btn('Surf', 'go', G.play), btn('Surfer and board', '', () => G.pick()), ...(save.learned ? [btn('Practice', '', G.lesson)] : []), btn('Settings', '', () => G.settings())])); show('title');
}

let tab = 'surfer';
export function pick(first) {
  const s = screens.pick, L = save.look, step = (arr, i, d) => (i + d + arr.length) % arr.length;
  const opt = (name, value, turn) => { const a = btn('Previous ' + name, '', () => { turn(-1); G.dress(); pick(first); }, 'tick'), b = btn('Next ' + name, '', () => { turn(1); G.dress(); pick(first); }, 'tick'); return el('div', 'opt', '', [a, el('div', '', `<small>${name}</small>${value}`), b]); };
  const tabs = el('div', 'tabs', '', ['surfer', 'board'].map(t => { const b = btn(t === 'surfer' ? 'Surfer' : 'Board', '', () => { tab = t; G.view(t); pick(first); }, 'tick'); b.setAttribute('aria-selected', tab === t); return b; }));
  const dot = c => `<span style="display:inline-block;width:46px;height:15px;border-radius:9px 9px 9px 3px;background:${c};vertical-align:1px"></span>`;
  let body;
  if (tab === 'surfer') body = [opt('Suit', SUITS[L.suit].name, d => L.suit = step(SUITS, L.suit, d)), opt('Hair', HAIRS[L.hair], d => L.hair = step(HAIRS, L.hair, d)), opt('Hair colour', dot(HAIR_TONES[L.hairTone]), d => L.hairTone = step(HAIR_TONES, L.hairTone, d)), opt('Skin', dot(SKIN_TONES[L.tone]), d => L.tone = step(SKIN_TONES, L.tone, d)), opt('Stance', L.stance === 'goofy' ? 'Goofy, right foot forward' : 'Regular, left foot forward', () => L.stance = L.stance === 'goofy' ? 'regular' : 'goofy')];
  else { const ks = Object.keys(BOARDS), own = SKINS.filter(k => !k.by || cleared(k.by)), f = feel(BOARDS[save.board]);
    body = [opt('Shape', BOARDS[save.board].name, d => save.board = ks[step(ks, ks.indexOf(save.board), d)]), el('div', 'feel', Object.keys(f).map(k => `<span>${k}</span><i style="--v:${Math.round(12 + 88 * Math.max(0, Math.min(1, f[k])))}%"></i>`).join('')), opt('Skin', skinById(save.skins[save.board]).name, d => { const i = Math.max(0, own.findIndex(k => k.id === save.skins[save.board])); save.skins[save.board] = own[step(own, i, d)].id; })]; }
  store(); const on = screens.pick.classList.contains('on');
  s.replaceChildren(el('div', 'top', '', [ico('back', 'Back', G.home, 'back'), info(tab === 'surfer' ? 'Stance decides which waves you face and which you ride with your back to them. Everything else is looks.' : 'Shape changes how the board rides. Skins change only its looks. Clear all three goals at a break to earn its skin.')]), el('div', 'sp'), tabs, ...body, el('div', 'row', '', [el('span'), btn(first ? 'Paddle out' : 'Done', 'go', first ? G.play : G.home)])); s.firstChild.firstChild.style.margin = '-8px 0 0 -12px';
  if (!on) show('pick');
}
export const pickTab = t => { tab = t; };

export function breaks() {
  const s = screens.breaks; const list = SPOTS.map((p, i) => { const open = i === 0 || passed(SPOTS[i - 1].id), v = save.spots[p.id], b = btn(`<b class="fast" style="transform-origin:0 100%">${p.name}</b><span>${open ? cell(v && v.done) + p.place + ' / ' + p.H.toFixed(1) + ' m' + (v && v.best ? ' / best ' + v.best.toFixed(2) : '') : 'Pass ' + SPOTS[i - 1].name + ' to open'}</span>`, 'spot', () => G.surf(p.id)); if (!open) b.disabled = true; return b; });
  s.replaceChildren(el('div', 'top', '', [ico('back', 'Back', G.home, 'back'), info('Three goals at every break: ride a wave and kick out, do its skill, and hit its score. One opens the next break. All three earn its board skin.')]), el('div', 'sp'), el('nav', 'menu', '', list)); s.firstChild.firstChild.style.margin = '-8px 0 0 -12px'; s.lastChild.style.gap = '16px'; show('breaks');
}

export function settingsScreen(back) {
  const s = screens.set, S = save.set, row = (name, opts, get, set) => [el('span', '', name), el('div', '', '', opts.map(([v, t]) => { const b = btn(t, '', () => { set(v); store(); settings(); G.applySettings(); settingsScreen(back); }, 'tick'); b.setAttribute('aria-pressed', get() === v); return b; }))];
  const yes = [[true, 'On'], [false, 'Off']], r = (n, k) => row(n, yes, () => S[k], v => S[k] = v);
  s.replaceChildren(el('div', 'top', '', [ico('back', 'Back', back, 'back'), info('Cruise gives a longer stand-up window, slows time for it, pumps for you and holds you under the lip. Standard helps a little. Sim does not help. The wave and the judges never change.')]), el('div', 'sp'),
    el('div', 'set', '', [...row('Help', [['cruise', 'Cruise'], ['standard', 'Standard'], ['sim', 'Sim']], () => S.help, v => S.help = v), ...r('Sound', 'sound'), ...r('Music', 'music'), ...r('Menu ticks', 'ticks'), ...(canBuzz() ? r('Vibration', 'buzz') : []), ...row('Less motion', yes, () => S.calm ?? G.isCalm(), v => S.calm = v)]),
    el('div', 'menu', '', [(() => { const b = btn('Clear progress', 'dim', x => { if (x.dataset.sure) { reset(); G.home(); } else { x.dataset.sure = 1; x.textContent = 'Tap again to clear progress'; } }, 'tick'); b.style.fontSize = '17px'; b.style.marginTop = '14px'; return b; })()])); s.firstChild.firstChild.style.margin = '-8px 0 0 -12px'; show('set');
}
export function pause(goals) {
  screens.pause.replaceChildren(el('div', 'fast', 'Paused'), el('div', 'sp'), ...(goals ? [goalList(goals)] : []), el('div', '', '&nbsp;'), el('nav', 'menu', '', [btn('Go on', 'go', G.resume), btn('Settings', '', () => settingsScreen(() => pause(goals))), btn('Leave the water', '', G.home, 'back')])); screens.pause.firstChild.style.fontSize = '46px'; show('pause');
}
const goalList = (goals, fresh = {}) => el('div', 'goals', goals.map(g => `<div class="goal ${g.done ? 'y' : ''}"><span>${g.name}</span><em>${g.done ? 'Done' : g.id === 'score' ? g.have.toFixed(1) : g.have + ' / ' + g.need}</em></div>`).join(''));

// after each wave
export function card(res, r, goals, more, next) {
  const s = screens.card, order = res.panel.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), cut = new Set([order[0][1], order[4][1]]);
  const num = el('div', 'big fast', '0.00'), left = el('div', '', '', [num, el('div', 'word', res.band), el('div', 'jd', res.panel.map((v, i) => `<span class="${cut.has(i) ? 'x' : ''}">${v.toFixed(1)}</span>`).join('')), el('div', 'tip', res.tip)]);
  const right = el('div', '', '', [el('div', 'crit', CRITERIA.map(k => `<span>${k[0].toUpperCase() + k.slice(1)}</span><i style="--v:${Math.round(res.sub[k] * 100)}%"></i>`).join('')), el('div', '', '&nbsp;'), goalList(goals), el('div', 'sp'), el('div', 'row', '', [el('span', 'dim', Math.round(r.length) + ' m / ' + Math.round(r.top * 3.6) + ' km/h'), btn(more ? 'Next set' : 'Finish', 'go', next)])]);
  const body = el('div', 'two', '', [left, right]); body.style.cssText = 'display:flex;flex:1;min-height:0' + (matchMedia('(orientation:landscape)').matches ? '' : ';flex-direction:column'); if (!matchMedia('(orientation:landscape)').matches) { left.style.flex = '0 0 auto'; right.style.cssText = 'flex:1;display:flex;flex-direction:column'; } else left.style.flex = '0 0 38%';
  const i = info('Five judges score 0 to 10. The highest and lowest are dropped and the rest averaged. Repeating one turn counts for less each time.'); i.style.cssText = 'position:absolute;right:calc(var(--r) + 16px);top:calc(var(--t) + 18px);margin:0';
  s.replaceChildren(body, i); show('card'); const t0 = performance.now(), T = G.isCalm() || G.still ? 1 : 900; let last = -1;
  const run = () => { const k = Math.min(1, (performance.now() - t0) / T), v = res.score * (1 - Math.pow(1 - k, 3)); num.textContent = v.toFixed(2); const st = Math.floor(v * 4); if (st !== last) { last = st; fx.count(); } if (k < 1) requestAnimationFrame(run); else fx.done(res.score >= 5); }; if (G.still) num.textContent = res.score.toFixed(2); else run();
}
export function result(o) {
  const s = screens.result, land = matchMedia('(orientation:landscape)').matches; const left = el('div', '', '', [el('div', 'fast', o.spot.name), el('div', 'big fast', o.two.toFixed(2)), el('div', 'dim', `Best two waves of ${o.count}`)]); left.firstChild.style.fontSize = '40px'; left.children[1].style.margin = '18px 0 8px';
  const right = el('div', '', '', [el('div', '', cell(o.done)), goalList(o.goals), ...o.news.map(n => el('div', 'new', n)), el('div', 'sp'), el('nav', 'menu', '', [btn(o.next ? o.next.name : 'Again', 'go', o.next ? () => G.surf(o.next.id) : o.again), ...(o.next ? [btn('Again', '', o.again)] : []), btn('Menu', '', G.home, 'back')])]); right.firstChild.firstChild.style.cssText = 'width:74px;height:74px;margin:0 0 10px -4px';
  const body = el('div', 'two', '', [left, right]); body.style.cssText = 'display:flex;flex:1;min-height:0;' + (land ? '' : 'flex-direction:column;gap:26px'); right.style.cssText = 'flex:1;display:flex;flex-direction:column'; s.replaceChildren(body); show('result');
}

// ---------- on the water ----------
let said = '', sayT = 0;
export function say(txt, bar) { const e = $('say'); const key = txt + (bar === undefined ? '' : '|'); if (key !== said) { said = key; if (txt) e.innerHTML = txt + (bar === undefined ? '' : '<i></i>'); e.classList.toggle('on', !!txt); } if (bar !== undefined && e.lastElementChild) e.lastElementChild.style.setProperty('--v', Math.round(bar * 100) + '%'); }
export function pop(txt, note) { const p = $('pop'), s = el('span', 'fast', txt + (note ? ` <em>${note}</em>` : '')); p.replaceChildren(s); clearTimeout(sayT); if (!txt) return p.replaceChildren(); sayT = setTimeout(() => s.remove(), 1200); }
export function hud(v, sub) { const a = $('spd'), b = $('sub'), t = v === null ? '' : Math.round(v) + '<small>km/h</small>'; if (a.dataset.t !== t) { a.dataset.t = t; a.innerHTML = t; } if (b.dataset.t !== sub) { b.dataset.t = sub; b.innerHTML = sub; } }
export function pads(on, side) { const p = $('pads'); p.classList.toggle('on', on); if (side) { const s = p.children[side < 0 ? 0 : 1]; s.classList.add('hit'); setTimeout(() => s.classList.remove('hit'), 130); } }
export const swipe = on => $('swipe').classList.toggle('on', on);
export function stick(t, dx, dy) { const s = $('stick'); if (!t) { s.style.display = 'none'; return; } s.style.display = 'block'; s.style.left = t.x0 + 'px'; s.style.top = t.y0 + 'px'; s.lastElementChild.style.transform = `translate(${dx}px,${dy}px)`; }
export function tags(list) { const t = root.querySelectorAll('.tag'); t.forEach((e, i) => { const g = list[i]; if (!g) { e.style.opacity = 0; return; } if (e.dataset.k !== g.txt) { e.dataset.k = g.txt; e.innerHTML = g.txt; } e.style.transform = `translate(${g.x.toFixed(1)}px,${g.y.toFixed(1)}px) translate(-50%,-100%)`; e.style.opacity = g.a; }); }
export { spotSave };
