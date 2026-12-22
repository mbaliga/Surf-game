// Scripted riders. They steer through the same input the player has. Used by the tests, the title screen and the screenshots.
const dir = (o, x, z) => { const m = Math.hypot(x, z) || 1; o.active = true; o.x = x / m; o.z = z / m; return o; };
const hold = (o, S, u, x = 1) => dir(o, x, (u - S.u) * 2.4 - S.wz * 0.25);

export function makeBot(kind) {
  const M = { phase: 0, t: 0, o: { active: false, x: 1, z: 0, tuck: false } };
  return (S, W, dt) => {
    const o = M.o; M.t += dt; o.tuck = false; o.active = false;
    if (S.u === undefined) return dir(o, 1, 0.2);
    switch (kind) {
      case 'none': return o;
      case 'straight': return dir(o, 0, 1);
      case 'trim': return hold(o, S, 0.32);
      case 'exit':                                            // hold a line, leave when the inside section starts to go
        return S.closing > 0.15 || S.t > 45 ? dir(o, 0.25, -1) : hold(o, S, 0.32);
      case 'carve': {                                         // bottom turn, top turn, bottom turn, and out before it shuts
        if (S.closing > 0.2) return dir(o, 0.25, -1);
        if (M.phase === 0) { if (S.u > 0.78) M.phase = 1; return dir(o, 0.75, 0.75); }
        if (S.u < 0.24) M.phase = 0; o.tuck = S.u > 0.62; return dir(o, 0.62, -0.8);
      }
      case 'cutback': {                                       // run out ahead, carve back to the foam, go again
        if (S.closing > 0.2) return dir(o, 0.25, -1);
        if (M.phase === 0) { if (S.dPeel > 9 && S.u < 0.45) M.phase = 1; return hold(o, S, 0.28); }
        if (M.phase === 1) { if (S.dPeel < 5.5 || S.wx < -2.5) M.phase = 2; return dir(o, -0.85, 0.45); }
        if (S.wx > 2) M.phase = 0; return hold(o, S, 0.45);
      }
      case 'over': return dir(o, 0.1, -1);
      case 'stall': return S.dPeel > 1 ? dir(o, -0.5, 0.2) : hold(o, S, 0.3);
      case 'tube': {
        if (S.closing > 0.2) return dir(o, 0.25, -1);
        o.tuck = S.dPeel < W.lip + 1.5;                       // slow down on the shoulder, then hold a high line under the lip
        if (S.dPeel > W.lip * 0.75) return S.t > 1 ? dir(o, 0.3, (0.24 - S.u) * 2) : hold(o, S, 0.3);
        return hold(o, S, S.dPeel < 1.4 ? 0.3 : 0.2);
      }
    }
    return o;
  };
}
