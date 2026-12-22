// Sky, sun, clouds and the one landmark that says where you are.
import { THREE, env, FOG, toon, merge, paint } from './gfx.js';
import { rng, smooth, lerp } from '../sim/math.js';

export class Backdrop {
  constructor() {
    this.group = new THREE.Group();
    const g = new THREE.SphereGeometry(900, 24, 16);
    this.sky = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...env, uTop: { value: new THREE.Color() } }, side: THREE.DoubleSide, depthWrite: false, depthTest: false,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 v = viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `precision highp float; varying vec3 vD; uniform vec3 uTop, uHaze, uSun, uSunCol; void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
        vec3 c = mix(uHaze, uTop, smoothstep(-0.02, 0.30, h)); vec3 s = normalize(vec3(uSun.x, 0.30, -0.8)); float a = max(dot(d, s), 0.0);
        c += uSunCol * (0.13 * pow(a, 8.0) + 0.35 * pow(a, 60.0)); c = mix(c, vec3(1.0, 0.99, 0.93), smoothstep(0.9975, 0.9982, a)); gl_FragColor = vec4(min(c, 1.0), 1.0); }`
    })); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.group.add(this.sky);
    this.land = new THREE.Group(); this.group.add(this.land);
  }
  set(look) {
    this.sky.material.uniforms.uTop.value.set(look.sky); env.uHaze.value.set(look.haze); env.uSunCol.value.set(look.sun);
    for (const m of this.land.children) m.geometry.dispose(); this.land.clear();
    const r = rng(5), solid = [];
    // clouds: heaps of round puffs, low over the sea
    const cl = [];
    for (let i = 0; i < 11; i++) { const a = -2.9 + i * 0.56 + r() * 0.3, d = 620 + r() * 120, y = 60 + r() * 95, w = 26 + r() * 34; for (let k = 0; k < 6; k++) { const s = w * (0.32 + 0.4 * r()) * (1 - Math.abs(k - 2.5) * 0.13); const p = new THREE.IcosahedronGeometry(s, 2); p.scale(1.25, 0.62, 1); p.translate(Math.sin(a) * d + (k - 2.5) * w * 0.55 * Math.cos(a), y + s * 0.3, -Math.cos(a) * d + (k - 2.5) * w * 0.55 * Math.sin(a)); cl.push(paint(p, 0xffffff)); } }
    const cm = toon({ flat: true }); cm.uniforms.uNear = { value: 500 }; cm.uniforms.uFar = { value: 1700 }; cm.uniforms.uShade = { value: new THREE.Color(look.sky).lerp(new THREE.Color(0xffffff), 0.55) }; this.land.add(new THREE.Mesh(merge(cl), cm));
    const lm = toon(); lm.uniforms.uNear = { value: 120 }; lm.uniforms.uFar = { value: 900 };
    const hill = (pts, depth, z0, hex, hex2, x0, seed) => solid.push(ridge(pts, depth, z0, hex, hex2, x0, seed));
    if (look.back === 'crater') {                               // the long tuff ridge that ends in a high seaward corner
      hill([[0, 0], [20, 16], [60, 22], [110, 24], [150, 30], [186, 50], [205, 58], [222, 40], [240, 14], [262, 0]], 95, 0, look.land, look.land2, 190, 1);
      hill([[0, 0], [60, 16], [140, 26], [230, 18], [330, 0]], 90, 110, 0x7fc08a, 0x5a9a7a, 60, 2);
      for (let i = 0; i < 17; i++) solid.push(...palm(150 + i * 17 + r() * 9, 66 + r() * 26, 9 + r() * 5, r));
    } else if (look.back === 'pier') {
      hill([[0, 0], [50, 22], [120, 40], [200, 34], [270, 52], [360, 36], [440, 0]], 130, 60, look.land, look.land2, 120, 3);
      const wood = 0x7a5236; for (let i = 0; i < 15; i++) for (const s of [-3, 3]) { const p = new THREE.CylinderGeometry(0.5, 0.5, 11, 6); p.translate(175 + s, 4, -14 + i * 9); solid.push(paint(p.toNonIndexed(), wood)); }
      const deck = new THREE.BoxGeometry(9, 1, 142); deck.translate(175, 9.6, 48); solid.push(paint(deck.toNonIndexed(), 0xa9764c));
      for (const z of [-14, 4]) { const b = new THREE.BoxGeometry(8, 6, 11); b.translate(175, 13, z); solid.push(paint(b.toNonIndexed(), 0xf7f1e3)); const f = new THREE.ConeGeometry(8.6, 5, 4); f.rotateY(Math.PI / 4); f.translate(175, 18.5, z); solid.push(paint(f.toNonIndexed(), 0x2f8fc0)); }
    } else {                                                    // stepped ochre cliffs with scrub on top
      hill([[0, 0], [6, 26], [70, 34], [150, 31], [158, 40], [260, 46], [268, 37], [360, 40], [372, 0]], 120, 26, look.land, look.land2, 130, 4);
      hill([[0, 0], [8, 18], [60, 22], [66, 0]], 40, -4, 0xc4762f, look.land2, 110, 6);
    }
    // the beach
    const b = new THREE.PlaneGeometry(1200, 70, 40, 2); b.rotateX(-Math.PI / 2); const p = b.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, z > 0 ? 3 : z > -20 ? 0.6 : -0.6); p.setZ(i, z + 170 + 10 * Math.sin(p.getX(i) * 0.02)); } b.computeVertexNormals(); solid.push(paint(b.toNonIndexed(), look.sand));
    const m = new THREE.Mesh(merge(solid), lm); m.frustumCulled = false; this.land.add(m);
  }
}
function ridge(pts, depth, z0, hex, hex2, x0, seed) {
  const r = rng(seed), L = pts[pts.length - 1][0], nx = 56, nz = 9, at = x => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return 0; };
  const pos = [], col = [], idx = [], A = new THREE.Color(hex), B = new THREE.Color(hex2), C = new THREE.Color();
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = L * i / nx, t = j / nz, sh = Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.62)), 0.7), gully = 1 - 0.16 * Math.abs(Math.sin(i * 0.9 + seed)) * (1 - t) * 1.2; const y = at(x) * (j === 0 ? 0 : sh) * gully + (r() - 0.5) * 1.6; pos.push(x0 + x + (r() - 0.5) * 2, j === 0 ? -2 : Math.max(-2, y), z0 + depth * t); C.copy(A).lerp(B, smooth(t * 1.5) * 0.8 + r() * 0.12); col.push(C.r, C.g, C.b); }
  const M = nx + 1; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * M + i; idx.push(a, a + M, a + 1, a + 1, a + M, a + M + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx.reverse()); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}
function palm(x, z, h, r) {
  const out = [], bend = (r() - 0.5) * 3; let px = x; for (let i = 0; i < 4; i++) { const c = new THREE.CylinderGeometry(0.28, 0.36, h / 4 + 0.2, 5); px = x + bend * (i / 4) * (i / 4); c.translate(px, h * (i + 0.5) / 4 + 1, z); out.push(paint(c.toNonIndexed(), 0x9a7048)); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + r(), g = new THREE.ConeGeometry(0.85, 5, 4); g.scale(1, 1, 0.22); g.rotateX(Math.PI / 2 + 0.45); g.translate(0, -0.6, 2.2); g.rotateY(a); g.translate(px, h + 1.6, z); out.push(paint(g.toNonIndexed(), i % 2 ? 0x2e9e58 : 0x49b862)); }
  return out;
}
