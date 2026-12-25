// The breaks. A spot is data: swell, seabed, wind and what a good session there looks like.
// Heights are face heights in metres and are game tuning, not forecasts.
// way: 1 breaks to the surfer's left, -1 to the right. All three here are rights.
export const SPOTS = [
  {
    id: 'waikiki', name: 'Waikiki', place: 'Hawaii', way: -1, H: 1.15, T: 13, slope: 0.013, peel: 60, wind: 0.15, vary: 0.7, life: 24, spread: 5,
    par: 3.2, skill: 'cutback', skillName: 'Clean cutbacks', skillNeed: 3, score: 5.0, signature: 'reef',
    sets: [[0.86, 0.95, 1.0], [0.9, 1.0, 1.12], [0.85, 1.05, 1.2], [0.95, 1.1, 1.28]],
    look: { deep: 0x0a7fc4, sea: 0x14b4dc, face: 0x10a9c9, glow: 0x7af5d4, sky: 0x36b3f5, haze: 0xcdf3fb, sun: 0xfff1b8, sand: 0xffe3a8, land: 0x5fae6a, land2: 0x3f8f63, back: 'crater' }
  },
  {
    id: 'malibu', name: 'Malibu', place: 'California', way: -1, H: 1.65, T: 14, slope: 0.027, peel: 51, wind: 0.2, vary: 1, life: 26, spread: 7,
    par: 4.2, hint: 'Second thumb: hold, then let go to pump', skill: 'top', skillName: 'Clean top turns', skillNeed: 3, score: 5.5, signature: 'dusk',
    sets: [[0.86, 0.95, 1.05], [0.9, 1.0, 1.15], [0.95, 1.05, 1.2], [0.95, 1.12, 1.28]],
    look: { deep: 0x1477cc, sea: 0x2bb2e4, face: 0x1fb2cc, glow: 0xc4f7b4, sky: 0x6fb2f5, haze: 0xffe9cf, sun: 0xffd98a, sand: 0xf4cf94, land: 0xb98d5a, land2: 0x8c7a52, back: 'pier' }
  },
  {
    id: 'bells', name: 'Bells Beach', place: 'Australia', way: -1, H: 2.35, T: 15, slope: 0.066, peel: 47, wind: 0.5, vary: 1, life: 24, spread: 8,
    par: 5, hint: 'Second thumb: hold to stall for the barrel', skill: 'bottom', skillName: 'Clean bottom turns', skillNeed: 3, score: 6.0, signature: 'ochre',
    sets: [[0.82, 0.92, 1.02], [0.88, 1.0, 1.15], [0.92, 1.05, 1.2], [0.95, 1.12, 1.3]],
    look: { deep: 0x086f9e, sea: 0x14a8c6, face: 0x0fa89e, glow: 0x9cf7c8, sky: 0x4fa6e8, haze: 0xdff3f2, sun: 0xffffff, sand: 0xf0c890, land: 0xd98d4a, land2: 0x6f9a4a, back: 'cliff' }
  }
];
export const spotById = id => SPOTS.find(s => s.id === id) || SPOTS[0];
