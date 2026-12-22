// Shared drawing bits: the tiling noise sheet every water pixel reads, and the toon shader for solid things.
import * as THREE from '../../vendor/three.module.min.js';
import { rng, smooth } from '../sim/math.js';

THREE.ColorManagement.enabled = false;                         // colours are painted as written
export { THREE };
export const SUN = new THREE.Vector3(-0.42, 0.74, 0.52).normalize();

// One 256 px sheet, made once. r: soft cloud, g: foam cells (0 on a cell's edge), b: streaks, a: fine grain. It tiles.
export function noiseSheet(n = 256) {
  const R = rng(7), data = new Uint8Array(n * n * 4);
  const lattice = f => { const a = new Float32Array(f * f); for (let i = 0; i < a.length; i++) a[i] = R(); return a; };
  const val = (a, f, x, y, fy = f) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi), g = (i, j) => a[((j % fy + fy) % fy) * f + (i % f + f) % f];
    return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
  };
  const L = [4, 8, 16, 32, 64].map(f => [lattice(f), f]), S = [[lattice(32), 32], [lattice(64), 64]];
  const NC = 9, cells = []; for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) cells.push([(i + 0.15 + 0.7 * R()) / NC, (j + 0.15 + 0.7 * R()) / NC]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, k = (y * n + x) * 4;
    let r = 0, w = 0.5; for (let o = 0; o < 4; o++) { r += w * val(L[o][0], L[o][1], u * L[o][1], v * L[o][1]); w *= 0.5; }
    const wx = u + 0.02 * (val(L[2][0], 16, u * 16, v * 16) - 0.5) * 2, wy = v + 0.02 * (val(L[2][0], 16, u * 16 + 5, v * 16 + 3) - 0.5) * 2;
    let a = 9, b = 9; const ci = Math.floor(wx * NC), cj = Math.floor(wy * NC);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const c = cells[((cj + j) % NC + NC) % NC * NC + ((ci + i) % NC + NC) % NC];
      const dx = c[0] + Math.floor((ci + i) / NC) - wx, dy = c[1] + Math.floor((cj + j) / NC) - wy, d = Math.sqrt(dx * dx + dy * dy) * NC;
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    data[k] = 255 * Math.min(1, r * 1.07); data[k + 1] = 255 * Math.min(1, (b - a) * 1.25);
    data[k + 2] = 255 * (0.6 * val(S[0][0], 32, u * 32, v * 5, 5) + 0.4 * val(S[1][0], 64, u * 64, v * 9, 9));
    data[k + 3] = 255 * val(L[4][0], 64, u * 64, v * 64);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// Light, haze and sea colours, one object shared by every material.
export const env = {
  uSun: { value: SUN }, uHaze: { value: new THREE.Color(0xd6f6fb) }, uNear: { value: 60 }, uFar: { value: 240 }, uShade: { value: new THREE.Color(0x3aa6cf) }, uSunCol: { value: new THREE.Color(0xfff1b8) }
};
export const FOG = `uniform vec3 uHaze; uniform float uNear, uFar; vec3 fogged(vec3 c, float d){ return mix(c, uHaze, smoothstep(uNear, uFar, d) * 0.96); }`;

// Two-tone paint with a cool shadow side and a thin bright rim. bones: rigid parts moved by a matrix list. ink: the outline shell.
export function toon({ bones = 0, map = null, ink = 0, alpha = 1, flat = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...env, uInk: { value: ink }, uMap: { value: map }, uB: { value: bones ? Array.from({ length: bones }, () => new THREE.Matrix4()) : null }, uTint: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: alpha } },
    side: ink ? THREE.BackSide : map ? THREE.DoubleSide : THREE.FrontSide, transparent: alpha < 1,
    vertexShader: `${bones ? `uniform mat4 uB[${bones}]; attribute float aPart;` : ''} attribute vec3 color; uniform float uInk;
      varying vec3 vC, vN, vP; varying vec2 vUv; varying float vDepth;
      void main(){ vC = color; vUv = uv; mat4 M = modelMatrix; ${bones ? 'M = M * uB[int(aPart + 0.5)];' : ''} ${''}
        #ifdef USE_INSTANCING
          M = M * instanceMatrix;
        #endif
        vec4 w = M * vec4(position, 1.0); vN = normalize(mat3(M) * normal); vec4 v = viewMatrix * w; vDepth = -v.z;
        if (uInk > 0.0) { w.xyz += vN * uInk * (0.35 + 0.065 * vDepth); v = viewMatrix * w; }
        vP = w.xyz; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `precision highp float; varying vec3 vC, vN, vP; varying vec2 vUv; varying float vDepth; uniform vec3 uSun, uShade, uTint; uniform float uInk, uAlpha; ${map ? 'uniform sampler2D uMap;' : ''} ${FOG}
      void main(){ ${ink ? `gl_FragColor = vec4(fogged(vec3(0.03, 0.13, 0.22), vDepth * 1.2), 1.0);` : `
        vec3 c = vC * uTint; ${map ? 'if (vUv.x >= 0.0) c = texture2D(uMap, vUv).rgb;' : ''}
        vec3 N = normalize(vN); ${map ? 'if (!gl_FrontFacing) N = N;' : ''} float l = dot(N, uSun);
        float k = ${flat ? '0.5 + 0.5 * l' : 'smoothstep(0.02, 0.14, l) * 0.8 + smoothstep(0.55, 0.75, l) * 0.2'};
        vec3 sh = mix(c * 0.70, c * uShade * 1.25, 0.45);
        vec3 V = normalize(cameraPosition - vP);
        c = mix(sh, c * 1.04, k) + pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.16 * (0.4 + k);
        gl_FragColor = vec4(fogged(c, vDepth), uAlpha);`}
      }`
  });
}
export const paint = (geo, hex) => { const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };

// Join simple geometries into one so they cost one draw.
export function merge(list) {
  const attrs = ['position', 'normal', 'uv', 'color', 'aPart'].filter(k => list.every(g => g.attributes[k]));
  const out = new THREE.BufferGeometry(), idx = []; let base = 0;
  for (const k of attrs) { const s = list[0].attributes[k].itemSize, tot = list.reduce((a, g) => a + g.attributes[k].count, 0), arr = new Float32Array(tot * s); let o = 0; for (const g of list) { arr.set(g.attributes[k].array, o); o += g.attributes[k].count * s; } out.setAttribute(k, new THREE.BufferAttribute(arr, s)); }
  for (const g of list) { const n = g.attributes.position.count; if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base); else for (let i = 0; i < n; i++) idx.push(i + base); base += n; }
  out.setIndex(idx); return out;
}
