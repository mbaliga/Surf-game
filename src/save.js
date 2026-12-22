// Progress lives on this device only.
const KEY = 'surf-game-1';
const FRESH = () => ({
  look: { tone: 2, hair: 2, hairTone: 0, suit: 1, stance: 'regular' }, board: 'foamie', skins: { foamie: 'lemon', longboard: 'wood', fish: 'zigzag', shortboard: 'hibiscus' },
  set: { help: 'cruise', sound: true, music: true, ticks: true, buzz: true, calm: null }, learned: false, spots: {}, rides: 0
});
let S = FRESH(), ok = true;
try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && j.look) { const f = FRESH(); S = { ...f, ...j, look: { ...f.look, ...j.look }, skins: { ...f.skins, ...j.skins }, set: { ...f.set, ...j.set } }; } } catch { ok = false; }
export const save = S;
export function store() { if (!ok) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { ok = false; } }
export function reset() { const f = FRESH(); S.learned = false; S.spots = {}; S.rides = 0; for (const k in f.skins) S.skins[k] = f.skins[k]; store(); }
export const spotSave = id => S.spots[id] || (S.spots[id] = { done: {}, best: 0, two: 0, plays: 0 });
export const passed = id => { const s = S.spots[id]; return !!s && Object.values(s.done).some(Boolean); };
export const cleared = id => { const s = S.spots[id]; return !!s && ['ride', 'skill', 'score'].every(k => s.done[k]); };
export const calm = () => S.set.calm ?? (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
