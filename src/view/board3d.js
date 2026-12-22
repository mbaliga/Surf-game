// Boards: one lofted shape per class, painted by a small canvas drawing.
import { THREE, toon, merge, paint } from './gfx.js';
import { BOARDS } from '../sim/boards.js';
import { lerp, smooth } from '../sim/math.js';

// Skins change looks only. `by` marks one earned by clearing every goal at a break.
export const SKINS = [
  { id: 'lemon', name: 'Lemon', a: '#ffd42e', b: '#ff5a5f', c: '#ffffff', art: 'rails' },
  { id: 'stripe', name: 'Three stripe', a: '#fff7e6', b: '#ff4f6d', c: '#1b9fd8', art: 'stripes' },
  { id: 'lagoon', name: 'Lagoon', a: '#17c3b2', b: '#0b6e8f', c: '#d9fff4', art: 'fade' },
  { id: 'zigzag', name: 'Zigzag', a: '#ffffff', b: '#7b3ff2', c: '#ffb703', art: 'zig' },
  { id: 'wood', name: 'Cedar', a: '#d99a5b', b: '#a8652e', c: '#f7dfb8', art: 'wood' },
  { id: 'hibiscus', name: 'Hibiscus', a: '#ff6b6b', b: '#ffe3d3', c: '#ffd166', art: 'flower' },
  { id: 'reef', name: 'Reef', a: '#0fb5ae', b: '#ff7e67', c: '#fff3b0', art: 'cells', by: 'waikiki' },
  { id: 'dusk', name: 'Dusk', a: '#ff8a5c', b: '#5b3b8c', c: '#ffd9a0', art: 'sun', by: 'malibu' },
  { id: 'ochre', name: 'Ochre cliff', a: '#d9622b', b: '#7a2f1d', c: '#ffd08a', art: 'strata', by: 'bells' }
];
export const skinById = id => SKINS.find(s => s.id === id) || SKINS[0];

// Drawn nose to the right. Also used flat on the pick screen.
export function drawSkin(g, w, h, skin) {
  const { a, b, c, art } = skin; g.save(); g.fillStyle = a; g.fillRect(0, 0, w, h);
  const line = (y, t, col) => { g.fillStyle = col; g.fillRect(0, y * h - t * h / 2, w, t * h); };
  if (art === 'rails') { line(0.09, 0.2, b); line(0.91, 0.2, b); line(0.225, 0.035, c); line(0.775, 0.035, c); }
  if (art === 'stripes') { for (const [x, col] of [[0.62, b], [0.69, c], [0.76, b]]) { g.fillStyle = col; g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * (x + 0.045), 0); g.lineTo(w * (x - 0.035), h); g.lineTo(w * (x - 0.08), h); g.fill(); } }
  if (art === 'fade') { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, b); q.addColorStop(0.55, a); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  if (art === 'zig') { g.lineWidth = h * 0.13; g.lineJoin = 'miter'; for (const [o, col] of [[0, b], [0.17, c]]) { g.strokeStyle = col; g.beginPath(); for (let i = -1; i <= 9; i++) g[i < 0 ? 'moveTo' : 'lineTo'](w * i / 8, h * (0.42 + o + (i % 2 ? 0.17 : -0.17))); g.stroke(); } }
  if (art === 'wood') { for (let i = 0; i < 22; i++) { g.fillStyle = i % 3 ? b + '55' : c + '66'; g.fillRect(0, h * i / 22, w, h * (0.008 + (i * 7 % 5) * 0.004)); } line(0.5, 0.09, c); line(0.5, 0.03, b); }
  if (art === 'flower') { for (let i = 0; i < 9; i++) { const x = w * (0.06 + i * 0.112), y = h * (i % 2 ? 0.3 : 0.7), r = h * 0.17; g.fillStyle = b; for (let k = 0; k < 5; k++) { const t = k * 1.2566 + i; g.beginPath(); g.ellipse(x + Math.cos(t) * r * 0.62, y + Math.sin(t) * r * 0.62, r * 0.52, r * 0.4, t, 0, 7); g.fill(); } g.fillStyle = c; g.beginPath(); g.arc(x, y, r * 0.26, 0, 7); g.fill(); } }
  if (art === 'cells') { const pts = []; for (let i = 0; i < 26; i++) pts.push([w * ((i * 0.381966) % 1), h * ((i * 0.7548) % 1)]); const s = 4; for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { let d1 = 1e9, d2 = 1e9, n = 0; pts.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < d1) { d2 = d1; d1 = d; n = i; } else if (d < d2) d2 = d; }); g.fillStyle = d2 - d1 < h * 0.05 ? c : n % 3 === 0 ? b : a; g.fillRect(x, y, s, s); } }
  if (art === 'sun') { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, b); q.addColorStop(0.6, a); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = c; g.beginPath(); g.arc(w * 0.6, h / 2, h * 0.36, 0, 7); g.fill(); g.fillStyle = b; for (let i = 0; i < 4; i++) g.fillRect(w * (0.535 - i * 0.035), 0, w * (0.012 + 0.004 * i), h); }
  if (art === 'strata') { const cs = [b, a, c, a, b, c, a]; let x = 0; for (let i = 0; x < w; i++) { const d = w * (0.05 + ((i * 37) % 11) / 90); g.fillStyle = cs[i % 7]; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + d + 2, 0); g.lineTo(x + d + 2 + h * 0.4, h); g.lineTo(x + h * 0.4, h); g.fill(); x += d; } }
  if (art !== 'wood') { g.globalAlpha = 0.3; line(0.5, 0.018, '#0a2f45'); }
  g.restore();
}

const SHAPE = {
  foamie: { nose: 0.55, tail: 0.6, thick: 0.095, rock: 0.13, swallow: 0 }, longboard: { nose: 0.5, tail: 0.55, thick: 0.075, rock: 0.12, swallow: 0 },
  fish: { nose: 0.85, tail: 0.72, thick: 0.065, rock: 0.09, swallow: 0.16 }, shortboard: { nose: 1.12, tail: 0.5, thick: 0.058, rock: 0.13, swallow: 0 }
};
export function boardOutline(kind, t) {                          // half width at t: 0 tail .. 1 nose
  const s = SHAPE[kind], n = Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, t - 0.42) / 0.58, 2.1 + 0.4 / s.nose)), 0.5 + s.nose * 0.45);
  return t < 0.42 ? lerp(s.tail, 1, smooth(0.5 + 0.5 * t / 0.42) * 2 - 1) * Math.min(1, Math.sqrt(t * 14 + 0.03)) : n;
}
export class Board3D {
  constructor() {
    this.cv = document.createElement('canvas'); this.cv.width = 512; this.cv.height = 128; this.tex = new THREE.CanvasTexture(this.cv); this.tex.anisotropy = 4;
    this.mat = toon({ map: this.tex }); this.group = new THREE.Group(); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.ink = new THREE.Mesh(this.mesh.geometry, toon({ ink: 0.012 }));
    this.group.add(this.mesh, this.ink);
  }
  set(kind, skin) {
    drawSkin(this.cv.getContext('2d'), 512, 128, skin); this.tex.needsUpdate = true;
    if (kind !== this.kind) { this.kind = kind; const old = this.mesh.geometry; this.mesh.geometry = this.ink.geometry = build(kind); old.dispose(); }
  }
}
export const boardScale = 1.18;                                 // drawn a little larger than life so it reads from above
function build(kind) {
  const B = BOARDS[kind], S = SHAPE[kind], len = B.len * boardScale, wid = B.wide * boardScale * 1.05, NT = 34, NR = 14;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= NT; i++) {
    const t = i / NT, w = Math.max(0.004, boardOutline(kind, t)) * wid, x = (t - 0.47) * len, rock = S.rock * (Math.pow(Math.max(0, t - 0.55) / 0.45, 2.2) * 1.3 + Math.pow(Math.max(0, 0.25 - t) / 0.25, 2) * 0.35), th = S.thick * Math.pow(Math.max(0.08, Math.sin(Math.PI * (0.06 + t * 0.9))), 0.5);
    for (let j = 0; j <= NR; j++) {
      const a = j / NR * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a), z = w * Math.sign(cs) * Math.pow(Math.abs(cs), 0.6);
      const back = S.swallow && t < 0.12 ? S.swallow * (1 - t / 0.12) * Math.max(0, 1 - Math.abs(z) / (w + 1e-6)) : 0;
      pos.push(x + back, rock + th * 0.5 * Math.sign(sn) * Math.pow(Math.abs(sn), 0.75), z); uv.push(t, 0.5 + 0.5 * z / wid);
    }
  }
  const M = NR + 1; for (let i = 0; i < NT; i++) for (let j = 0; j < NR; j++) { const a = i * M + j, b = a + 1, c = a + M, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); paint(g, 0xffffff);
  const parts = [g], fin = (x, z, s) => { const f = new THREE.ConeGeometry(0.075 * s, 0.24 * s, 4, 1); f.scale(1.2, 1, 0.16); f.rotateX(Math.PI); f.translate((x - 0.47) * len, -0.12 * s, z); paint(f, 0x12384f); const u = f.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, -1, 0); parts.push(f); };
  if (kind === 'longboard') fin(0.09, 0, 1.35); else if (kind === 'fish') { fin(0.13, wid * 0.55, 1.1); fin(0.13, -wid * 0.55, 1.1); } else { fin(0.07, 0, 1); fin(0.15, wid * 0.55, 0.95); fin(0.15, -wid * 0.55, 0.95); }
  return merge(parts);
}
