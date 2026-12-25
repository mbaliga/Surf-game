// Touch, mouse and keys. The game reads `ride` while standing and listens for strokes, swipes and drift while paddling.
export class Input {
  constructor(el) {
    this.mode = 'none'; this.jx = this.jy = 0; this.on = false; this.tuck = false; this.drift = 0; this.keys = {}; this.touches = new Map(); this.stickId = null; this.onStroke = this.onSwipe = this.onAny = () => {};
    const o = { passive: false };
    el.addEventListener('pointerdown', e => { this.onAny(); if (this.mode === 'none') return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } const t = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), side: e.clientX < innerWidth / 2 ? -1 : 1, swiped: false, drag: false };
      this.touches.set(e.pointerId, t); if (this.mode === 'ride') { if (this.stickId === null) { this.stickId = e.pointerId; this.stick(t); } else this.tuck = true; } else this.onStroke(t.side); }, o);
    el.addEventListener('pointermove', e => { const t = this.touches.get(e.pointerId); if (!t) return; t.x = e.clientX; t.y = e.clientY; const dx = t.x - t.x0, dy = t.y - t.y0;
      if (this.mode === 'ride') { if (e.pointerId === this.stickId) this.stick(t); return; }
      if (!t.swiped && dy < -34 && Math.abs(dy) > Math.abs(dx) * 0.7) { t.swiped = true; this.onSwipe(dx, dy); }
      else if (!t.swiped && Math.abs(dx) > 22 && Math.abs(dx) > Math.abs(dy)) { t.drag = true; this.drift = Math.max(-1, Math.min(1, dx / 70)); } }, o);
    const up = e => { const t = this.touches.get(e.pointerId); if (!t) return; this.touches.delete(e.pointerId); if (t.drag) this.drift = 0; if (e.pointerId === this.stickId) { this.stickId = null; this.on = false; this.jx = this.jy = 0; this.ui(null); const n = [...this.touches.keys()][0]; if (n !== undefined && this.mode === 'ride') { const m = this.touches.get(n); m.x0 = m.x; m.y0 = m.y; this.stickId = n; this.tuck = false; this.stick(m); } } else this.tuck = this.touches.size > 1; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => { if (this.mode === 'none' || e.repeat) return; const k = e.key; this.keys[k] = true; if (k.startsWith('Arrow') || k === ' ') e.preventDefault(); if (this.mode === 'paddle') { if (k === ' ') this.onStroke(this.last = -(this.last || 1)); if (k === 'ArrowUp') this.onSwipe(0, -60); } });
    addEventListener('keyup', e => { this.keys[e.key] = false; }); addEventListener('blur', () => this.clear());
  }
  ui() {}
  stick(t) { let dx = t.x - t.x0, dy = t.y - t.y0; const R = 46, m = Math.hypot(dx, dy); if (m > R) { if (m > R * 1.6) { t.x0 += dx * (1 - R * 1.6 / m); t.y0 += dy * (1 - R * 1.6 / m); } dx *= R / m; dy *= R / m; } this.jx = dx / R; this.jy = -dy / R; this.on = Math.hypot(this.jx, this.jy) > 0.22; this.ui(t, dx, dy); }
  setMode(m) { if (m === this.mode) return; const carry = m === 'ride' && this.touches.size; this.mode = m; this.drift = 0; this.tuck = false; this.on = false; this.jx = this.jy = 0; this.stickId = null; this.ui(null); if (!carry) this.touches.clear(); else { const [id, t] = [...this.touches][0]; t.x0 = t.x; t.y0 = t.y; this.stickId = id; } }
  clear() { this.keys = {}; this.touches.clear(); this.stickId = null; this.on = this.tuck = false; this.drift = 0; this.ui(null); }
  read() { const k = this.keys, x = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0), y = (k.ArrowUp ? 1 : 0) - (k.ArrowDown ? 1 : 0); if (x || y) { const m = Math.hypot(x, y); return { on: true, x: x / m, y: y / m, tuck: !!k[' '] }; } const m = Math.hypot(this.jx, this.jy) || 1; return { on: this.on, x: this.jx / m, y: this.jy / m, tuck: this.tuck || !!k[' '] }; }
  readDrift() { return this.drift || ((this.keys.ArrowRight ? 1 : 0) - (this.keys.ArrowLeft ? 1 : 0)); }
}
