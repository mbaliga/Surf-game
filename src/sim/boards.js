// Shape changes the ride. Skins never do.
// turn: rad/s at the most, hold: side force the fins and rail can take, cd: drag, crail: speed lost in a turn,
// stroke: push from one paddle stroke, glide: how easily it is carried, pump: speed from extending on the face
export const BOARDS = {
  foamie:     { name: 'Foamie',     len: 2.45, wide: 0.30, turn: 1.55, hold: 10, cd1: 0.05, cd2: 0.0140, crail: 0.08, clat: 7, stroke: 0.62, glide: 1.15, pump: 3.0 },
  longboard:  { name: 'Longboard',  len: 2.80, wide: 0.29, turn: 1.35, hold: 9,  cd1: 0.05, cd2: 0.0125, crail: 0.10, clat: 7, stroke: 0.60, glide: 1.2,  pump: 2.6 },
  fish:       { name: 'Fish',       len: 1.75, wide: 0.27, turn: 2.40, hold: 12, cd1: 0.05, cd2: 0.0118, crail: 0.07, clat: 8, stroke: 0.52, glide: 1.0,  pump: 5.0 },
  shortboard: { name: 'Shortboard', len: 1.85, wide: 0.235, turn: 3.0, hold: 16, cd1: 0.06, cd2: 0.0135, crail: 0.05, clat: 9, stroke: 0.48, glide: 0.92, pump: 5.6 }
};
// Shown as four strokes on the pick screen, 0..1
export const feel = B => ({
  Paddle: (B.stroke - 0.40) / 0.24, Speed: (0.0160 - B.cd2) / 0.0046, Turn: (B.turn - 1) / 2.1, Hold: (B.hold - 6) / 10.5
});
