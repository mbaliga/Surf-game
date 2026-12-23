// The sea. Each wave is one swept sheet: back, over the crest, out along the thrown lip, back along its underside, down the face, out on the flats.
// So the curl is a real curved surface with a top, an edge and an inside, not a panel stuck on.
import { THREE, env, FOG } from './gfx.js';
import { clamp, smooth, lerp, rng } from '../sim/math.js';
import { column, heightC, lipAt } from '../sim/wave.js';

const WATER_VS = `attribute vec4 aD; attribute vec2 aF; varying vec4 vD; varying vec2 vF; varying vec3 vP, vN; varying float vX, vDepth;
  void main(){ vD = aD; vF = aF; vX = position.x; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; vec4 v = viewMatrix * w; vDepth = -v.z; gl_Position = projectionMatrix * v; }`;
const WATER_FS = `precision highp float; varying vec4 vD; varying vec2 vF; varying vec3 vP, vN; varying float vX, vDepth;
  uniform sampler2D uTex; uniform float uT, uZc, uX0; uniform vec4 uCut; uniform vec3 uSun, uSunCol, uDeep, uSea, uFace, uGlow, uSky; ${FOG}
  void main(){
    // the curtain of the lip thins to clear water around a rider behind it. The solid sheet leaves that part out and the veil draws it see-through
    #ifdef CUT
    float open = vF.y > 0.0 ? uCut.w * smoothstep(2.9, 0.8, distance(vP, uCut.xyz)) : 0.0;
    #ifdef VEIL
    if (open < 0.02) discard;
    #else
    if (open >= 0.02) discard;
    #endif
    #endif
    float foam = vD.x, hf = vD.y, lace = vD.z, ao = vD.w, lip = vF.y;                 // foam, height up the face, old foam, light reaching it, 1 on the lip
    vec2 g = vec2(vX + uX0, vF.x + uZc);                                              // where this water is on the ground: the wave moves through it
    vec4 big = texture2D(uTex, g * 0.011), mid = texture2D(uTex, g * vec2(0.055, 0.047) + vec2(uT * 0.006, 0.0));
    vec4 rip = texture2D(uTex, g * 0.21 + vec2(-uT * 0.021, uT * 0.017));
    vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
    float near = 1.0 - smoothstep(20.0, 90.0, vDepth), calm = 1.0 - 0.6 * smoothstep(0.1, 0.6, hf);
    N = normalize(N + vec3(mid.r - 0.5 + (rip.r - 0.5) * 0.8, 0.0, mid.a - 0.5 + (rip.a - 0.5) * 0.8) * vec3(0.22, 0.0, 0.22) * calm * (0.35 + 0.65 * near));
    float l = dot(N, uSun), nv = max(dot(N, V), 0.0);

    // body: sandy shallows and darker reef on the flats, deep at the foot of the face, lit from behind toward the crest
    float reef = smoothstep(0.40, 0.60, big.r + (mid.r - 0.5) * 0.10);
    vec3 c = mix(uDeep, uSea, 0.35 + 0.65 * reef);
    float face = smoothstep(0.03, 0.30, hf);
    c = mix(c, mix(uDeep, uFace, 0.55), face * 0.85);
    c = mix(c, uFace, smoothstep(0.22, 0.62, hf));
    float thin = smoothstep(0.45, 1.0, hf);
    c = mix(c, uGlow, thin * thin * 0.72 + lip * 0.18);
    // water drawn up the face, over and out along the lip
    float st = texture2D(uTex, vec2(g.x * 0.13 + mid.r * 0.10, g.y * 0.030)).b, st2 = texture2D(uTex, vec2(g.x * 0.36 + 0.3 + mid.r * 0.16, g.y * 0.055)).b;
    float up = smoothstep(0.08, 0.35, hf);
    float drawn = 0.35 + 0.65 * smoothstep(0.35, 0.65, mid.r);
    c += (smoothstep(0.52, 0.78, st) * 0.13 * drawn + smoothstep(0.55, 0.75, st2) * 0.06 - 0.035) * up * (0.35 + 0.65 * smoothstep(0.3, 0.8, hf)) * vec3(0.75, 1.0, 0.95);
    // light
    float k = smoothstep(0.36, 0.84, l);
    c *= mix(0.77, 1.07, k) * mix(0.42, 1.0, ao);
    float fres = pow(1.0 - nv, 4.0);
    c = mix(c, uSky, clamp(fres * 0.62, 0.0, 0.45) * (1.0 - 0.5 * lip) * ao);
    // sun sparks, hard edged
    vec3 H = normalize(uSun + V); float sp = dot(N, H); vec4 fl = texture2D(uTex, g * vec2(0.30, 0.52) + vec2(uT * 0.05, -uT * 0.03));
    c += uSunCol * smoothstep(0.80, 0.87, fl.a * 0.55 + fl.r * 0.45 + 0.10 * rip.r) * smoothstep(0.86, 0.985, sp) * 0.9 * ao;
    c += uSunCol * 0.13 * smoothstep(0.88, 0.995, sp) * ao;

    // old foam: thin lace that opens into holes as it ages
    float old = smoothstep(-2.0, -12.0, vF.x) * (1.0 - step(0.001, vF.y)); lace *= mix(1.0, smoothstep(0.34, 0.66, mid.r * 0.55 + big.a * 0.45), old);   // behind the wave it breaks into patches and fades
    float cell = texture2D(uTex, g * vec2(0.062, 0.050) + (mid.ra - 0.5) * 0.03).g, cell2 = texture2D(uTex, g * 0.15).g;
    float lc = smoothstep(lace * 0.52, lace * 0.52 - 0.13, min(cell, cell2 * 1.5 + 0.12)) * smoothstep(0.02, 0.2, lace) * step(0.01, lace);
    c = mix(c, vec3(0.90, 0.985, 1.0) * mix(0.82, 1.0, k), lc * (0.45 + 0.45 * lace) * mix(1.0, smoothstep(0.0, 0.55, lace) * 0.8, old));
    // fresh foam
    float cl = texture2D(uTex, g * vec2(0.10, 0.075) + vec2(0.0, -uT * 0.012)).r, fine = rip.r;
    float edge = foam * 1.45 + (cl - 0.5) * 1.5 * (1.0 - foam * 0.6) + (fine - 0.5) * 0.35 + (0.35 - cell) * 0.5 * (1.0 - foam);
    float mask = smoothstep(0.62, 0.74, edge) * step(0.02, foam);
    vec3 cool = mix(uSea, vec3(1.0), 0.52); vec3 fc = mix(cool, vec3(1.0), smoothstep(0.50, 0.80, cl * 0.55 + fine * 0.30 + fl.r * 0.25 + (l - 0.45) * 0.55 + (foam - 0.7) * 0.25));
    c = mix(c, fc * mix(mix(uSea, vec3(1.0), 0.35), vec3(1.0), ao), mask);
    float alpha = 1.0;
    #ifdef VEIL
    float run = smoothstep(0.30, 0.72, texture2D(uTex, vec2(vX * 0.16 + mid.r * 0.12, vF.x * 0.035 + uT * 0.10)).b);
    alpha = mix(1.0, 0.16 + 0.34 * run + 0.30 * mask, open);
    #endif
    gl_FragColor = vec4(fogged(c, vDepth), alpha);
  }`;

const NB = 13, NL = 7, NF = 20, NA = 11;                          // rows: back, lip top (and again underneath), face, flats
const ROWS = NB + NL * 2 + NF + NA;

export function waterMaterial(tex) {
  const u = { uTex: { value: tex }, uT: { value: 0 }, uZc: { value: 0 }, uX0: { value: 0 }, uCut: { value: new THREE.Vector4() } };
  for (const k of ['uDeep', 'uSea', 'uFace', 'uGlow', 'uSky']) u[k] = { value: new THREE.Color() };
  return new THREE.ShaderMaterial({ uniforms: { ...env, ...u }, vertexShader: WATER_VS, fragmentShader: WATER_FS, side: THREE.DoubleSide });
}

// One wave's surface. cols: detail along the crest.
export class WaveSheet {
  constructor(mat, cols, reachBack, reachFront) {
    this.nx = cols; this.back = reachBack; this.front = reachFront; this.C = {}; this.L = {};
    const n = cols * ROWS; this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); this.d = new Float32Array(n * 4); this.f = new Float32Array(n * 2);
    const idx = new Uint16Array((cols - 1) * (ROWS - 1) * 6); let q = 0;
    for (let i = 0; i < cols - 1; i++) for (let j = 0; j < ROWS - 1; j++) { const a = i * ROWS + j, b = a + ROWS; idx[q++] = a; idx[q++] = a + 1; idx[q++] = b; idx[q++] = b; idx[q++] = a + 1; idx[q++] = b + 1; }
    const g = this.geo = new THREE.BufferGeometry(), dyn = (a, s) => new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(this.pos, 3)); g.setAttribute('normal', dyn(this.nor, 3)); g.setAttribute('aD', dyn(this.d, 4)); g.setAttribute('aF', dyn(this.f, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = mat.clone(); for (const k in mat.uniforms) this.mat.uniforms[k] = mat.uniforms[k];           // shared colours and clock
    this.mat.uniforms.uZc = { value: 0 };
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
  }
  // The top of the lip once more, see-through, for when someone is behind it. Shares the sheet's points, so it costs one small draw.
  makeVeil() {
    const idx = []; for (let i = 0; i < this.nx - 1; i++) for (let j = NB - 1; j < NB + NL - 1; j++) { const a = i * ROWS + j, b = a + ROWS; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); for (const k in this.geo.attributes) g.setAttribute(k, this.geo.attributes[k]); g.setIndex(idx);
    const m = this.mat.clone(); for (const k in this.mat.uniforms) m.uniforms[k] = this.mat.uniforms[k]; m.defines = { CUT: 1, VEIL: 1 }; m.transparent = true; m.depthWrite = false;
    this.veil = new THREE.Mesh(g, m); this.veil.frustumCulled = false; this.veil.renderOrder = 1.5; this.veil.visible = false; this.mesh.add(this.veil);
  }
  // How broken the wave was when it went over the water it left `ago` seconds back. This lays the old foam along the path of the break.
  wake(W, x, C, ago) {
    const then = W.t - ago; if (then < W.tb) return 0;
    let m = smooth((then - W.tb) / 1.6) * smooth((-C.lip - C.d - W.vPeel * ago * (C.right ? 1 : 0.4)) / 6);
    if (W.te !== Infinity) m = Math.max(m, smooth((then - W.te - Math.abs(x - W.xe) / 14) / 1.1)); return smooth(m * 1.3);
  }
  // focus: x the detail gathers around. span: metres shown each side.
  update(W, focus, ahead, behind) {
    const { nx, pos, nor, d, f, C, L } = this, mid = Math.round(nx * 0.46);
    this.mesh.position.set(0, 0, W.zc); this.mat.uniforms.uZc.value = W.zc % 1000;
    for (let i = 0; i < nx; i++) {
      const s = i < mid ? -(mid - i) / mid : (i - mid) / (nx - 1 - mid), a = Math.abs(s);
      const x = focus + Math.sign(s) * (s < 0 ? behind : ahead) * (0.32 * a + 0.68 * a * a * a);
      column(W, x, C); lipAt(W, C, L);
      const drift = C.right ? smooth((W.t - W.tb - 0.5) / 2.5) : 0, edge = 1 - smooth((a - 0.8) / 0.2), base = i * ROWS, m = C.m, broken = smooth(m * 1.3);
      const shoulder = (1 - 0.6 * m) * smooth(C.Heff / W.H * 1.6 - 0.5), lump = m > 0.02 ? m * W.H : 0, crestY = heightC(C, 0) * edge;
      let v = base;
      const put = (y, z, foam, hf, lace, ao, flow, lp) => { const k = v * 3, q = v * 4, r = v * 2; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; d[q] = foam; d[q + 1] = hf; d[q + 2] = lace; d[q + 3] = ao; f[r] = flow; f[r + 1] = lp; v++; };
      const boil = z => lump ? lump * (0.10 * Math.sin(x * 1.9 + W.t * 3.1) * Math.sin((z + W.zc) * 1.4) + 0.07 * Math.sin(x * 3.7 - W.t * 4.3 + (z + W.zc) * 2.2)) : 0;
      // back: old foam trails out to sea behind the broken part
      for (let j = 0; j < NB; j++) {
        const t = 1 - j / (NB - 1), z = -this.back * (0.25 * t + 0.75 * t * t), near = Math.exp(z / 9), left = this.wake(W, x, C, -z / W.c);
        const y = heightC(C, z) * edge + boil(z) * near;
        put(y, z, Math.min(broken, left) * smooth(1.25 + z / 5) * 0.95, clamp(y / C.Heff, 0, 1) * (0.55 + 0.45 * Math.exp(z / 0.7)) * shoulder, 0.05 + 0.90 * left * Math.exp(z / 18) * (1 - smooth((-z - 0.42 * this.back) / (0.5 * this.back))), 1, z, 0);
      }
      // lip, on top then underneath
      const p = L.p, y0 = crestY, tipFoam = smooth((p - 0.12) * 3);
      let arc = 0, py = y0, pz = 0;
      for (let j = 0; j < NL; j++) {
        const a2 = j / (NL - 1), z = L.z * a2, y = y0 + (L.up * a2 - (L.drop + L.up) * a2 * a2) * edge, th = L.th * (1 - 0.75 * a2) * Math.min(1, a2 * 5);
        const ty = L.up - 2 * (L.drop + L.up) * a2, tz = L.z || 1e-4, tl = Math.hypot(ty, tz) || 1;
        arc += Math.hypot(y - py, z - pz); py = y; pz = z;
        put(y + th * tz / tl, z - th * ty / tl, clamp(Math.max(broken, tipFoam * smooth((a2 - 0.62) / 0.36) * 0.95), 0, 1), 0.98 - 0.36 * smooth(a2 * 1.2) * p, 0.12 * p, 1, -arc, p);
      }
      const arcMax = arc;
      for (let j = 0; j < NL; j++) {
        const a2 = 1 - j / (NL - 1), z = L.z * a2, y = y0 + (L.up * a2 - (L.drop + L.up) * a2 * a2) * edge;
        put(y, z, clamp(broken + tipFoam * smooth((a2 - 0.72) / 0.28) * 0.9, 0, 1), 0.86, 0, 1 - 0.55 * p * (1 - a2 * 0.5) * smooth(a2 * 3), -arcMax * a2, p * 0.6);
      }
      // face
      const shadeTo = L.z * 0.92 + 0.1;
      for (let j = 0; j < NF; j++) {
        const t = j / (NF - 1), z = C.width * (0.55 * t + 0.45 * t * t), h = heightC(C, z), y = h * edge + boil(z);
        const under = p > 0 ? p * (1 - smooth((z - shadeTo * 0.55) / (shadeTo * 0.7))) : 0;
        const fall = tipFoam * Math.exp(-Math.pow((z - L.z - 0.1) / (0.22 + 0.10 * W.H), 2)) * smooth((p - 0.75) * 5) * 0.62;
        const feather = 0.52 * smooth((C.s - 0.5) / 0.35) * Math.exp(-z / (0.10 + 0.07 * W.H)) * (1 - p);
        const crumble = (C.right ? smooth((4 - C.d) / 4) * smooth((W.t - W.tb + 1.2) / 1.6) : 0) * (1 - W.hol) * Math.exp(-z / (0.5 + 0.5 * W.H)) * 0.7;
        put(y, z, clamp(Math.max(m * (1.15 - 0.45 * smooth(t * 1.2 - 0.3)), fall, crumble, feather, C.warn * 0.95 * Math.exp(-z * 1.1)), 0, 1), clamp(h / C.Heff, 0, 1) * shoulder,
          Math.max(m * 0.9, 0.32 * drift * smooth(1 - C.d / 11) * smooth((z - 0.2) / 0.8)), 1 - 0.66 * under - 0.30 * C.form * (1 - m) * Math.exp(-Math.pow((z / C.width - 0.92) / 0.22, 2)), z, 0);
      }
      // flats
      for (let j = 0; j < NA; j++) {
        const t = j / (NA - 1), z = C.width + 0.05 + (this.front) * (0.2 * t + 0.8 * t * t), push = Math.exp(-(z - C.width) / 5);
        put(heightC(C, z) * edge + boil(z) * push, z, m * 0.85 * Math.exp(-(z - C.width) / 1.6), 0, Math.max(m * push * 0.9, 0.30 * drift * smooth(1 - C.d / 9) * push), 1 - 0.30 * C.form * (1 - m) * Math.exp(-Math.pow(((z - C.width) / C.width + 0.08) / 0.22, 2)), z, 0);
      }
    }
    // normals from the sheet itself
    for (let i = 0; i < nx; i++) for (let j = 0; j < ROWS; j++) {
      const v = i * ROWS + j, k = v * 3, l = (i > 0 ? v - ROWS : v) * 3, r = (i < nx - 1 ? v + ROWS : v) * 3;
      let zone0 = 0, zone1 = NB - 1;
      if (j >= NB + 2 * NL + NF) { zone0 = NB + 2 * NL + NF; zone1 = ROWS - 1; } else if (j >= NB + 2 * NL) { zone0 = NB + 2 * NL; zone1 = zone0 + NF - 1; } else if (j >= NB + NL) { zone0 = NB + NL; zone1 = zone0 + NL - 1; } else if (j >= NB) { zone0 = NB; zone1 = NB + NL - 1; }
      const a = (i * ROWS + Math.max(zone0, j - 1)) * 3, b = (i * ROWS + Math.min(zone1, j + 1)) * 3;
      const ry = pos[b + 1] - pos[a + 1], rz = pos[b + 2] - pos[a + 2], cx = pos[r] - pos[l], cy = pos[r + 1] - pos[l + 1], cz = pos[r + 2] - pos[l + 2];
      let X = ry * cz - rz * cy, Y = rz * cx, Z = -ry * cx;                                            // row tangent × column tangent
      const m = Math.hypot(X, Y, Z);
      if (m < 1e-6) { X = 0; Y = 1; Z = 0; } else { X /= m; Y /= m; Z /= m; }
      nor[k] = X; nor[k + 1] = Y; nor[k + 2] = Z;
    }
    const g = this.geo.attributes; g.position.needsUpdate = g.normal.needsUpdate = g.aD.needsUpdate = g.aF.needsUpdate = true;
  }
}

// Flat sea to the horizon, under the waves.
export function openSea(mat) {
  const g = new THREE.PlaneGeometry(2400, 2400, 1, 1); g.rotateX(-Math.PI / 2);
  const n = g.attributes.position.count, d = new Float32Array(n * 4), f = new Float32Array(n * 2), p = g.attributes.position;
  for (let i = 0; i < n; i++) { d[i * 4 + 2] = 0.05; d[i * 4 + 3] = 1; f[i * 2] = p.getZ(i); }
  g.setAttribute('aD', new THREE.BufferAttribute(d, 4)); g.setAttribute('aF', new THREE.BufferAttribute(f, 2));
  const m = mat.clone(); for (const k in mat.uniforms) m.uniforms[k] = mat.uniforms[k]; m.uniforms.uZc = { value: 0 }; m.uniforms.uX0 = { value: 0 };
  m.polygonOffset = true; m.polygonOffsetFactor = 2; m.polygonOffsetUnits = 40;
  const mesh = new THREE.Mesh(g, m); mesh.position.y = -0.03; mesh.frustumCulled = false;
  return mesh;
}

// Whitewater: round billows that roll down the front of the broken wave and burst where the lip lands.
export class Billows {
  constructor(count) {
    const g = blob(); this.n = count; this.m = new THREE.Matrix4(); this.C = {}; this.L = {};
    const r = rng(11); this.h = Float32Array.from({ length: 2048 }, r);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...env, uLow: { value: new THREE.Color(0x8fd8ee) } },
      vertexShader: `varying vec3 vN; varying float vDepth, vY; void main(){ mat4 M = modelMatrix * instanceMatrix; vec4 w = M * vec4(position, 1.0); vN = normalize(mat3(M) * normal); vY = position.y; vec4 v = viewMatrix * w; vDepth = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `precision highp float; varying vec3 vN; varying float vDepth, vY; uniform vec3 uSun, uLow; ${FOG}
        void main(){ float l = dot(normalize(vN), uSun); vec3 c = mix(uLow, vec3(1.0), smoothstep(-0.15, 0.85, l * 0.8 + vY * 0.35)); gl_FragColor = vec4(fogged(c, vDepth), 1.0); }`
    });
    this.mesh = new THREE.InstancedMesh(g, this.mat, count); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  rnd(n) { return this.h[(n % 2048 + 2048) % 2048]; }
  update(waves, focus, main) {
    const a = this.mesh.instanceMatrix.array; let q = 0;
    const put = (x, y, z, r, sy, turn = x * 7) => { if (q >= this.n || r < 0.03) return; const k = q * 16, cs = Math.cos(turn) * r, sn = Math.sin(turn) * r; a.fill(0, k, k + 16); a[k] = cs; a[k + 2] = -sn; a[k + 5] = r * sy; a[k + 8] = sn; a[k + 10] = cs; a[k + 12] = x; a[k + 13] = y; a[k + 14] = z; a[k + 15] = 1; q++; };
    for (const W of waves) {
      if (W.t < W.tb) continue;
      const { C, L } = this, big = 0.17 + 0.115 * W.H, slot = 0.30 * Math.sqrt(W.H), mainW = W === main;
      const x0 = Math.max(W.xl - 1, focus - 26), x1 = Math.min(W.te < Infinity && W.t > W.te - 0.5 ? focus + 40 : W.xp + 4, focus + 45);
      const step = mainW ? 1 : 3;
      for (let n = Math.floor(x0 / slot); n < x1 / slot; n += step) {
        const j = this.rnd(n * 7 + 3), x = (n + j) * slot; column(W, x, C);
        if (C.m > 0.04) {
          const amt = smooth(C.m * 1.6), rate = 0.55 + 0.35 * this.rnd(n + 91);
          for (let s = 0; s < 3; s++) {
            const ph = (W.t * rate + this.rnd(n * 3 + s * 577)) % 1, z = C.width * lerp(0.02, [0.5, 0.95, 0.75][s], Math.pow(ph, 0.8)) + (this.rnd(n + s * 31) - 0.5) * 0.4;
            const r = big * amt * Math.pow(Math.sin(Math.PI * Math.min(1, ph * 1.02 + 0.03)), 0.55) * (0.55 + 0.75 * this.rnd(n * 5 + s * 13)) * (step > 1 ? 1.5 : 1);
            put(x, heightC(C, z) + r * 0.25, W.zc + z, r, 0.85);
          }
        } else if (C.right && mainW) {                                     // the burst where the lip meets the face, and the crumble along a soft crest
          lipAt(W, C, L);
          if (L.p > 0.5) { const e = (L.p - 0.5) * 2, ph = (W.t * 2.2 + j) % 1, r = big * e * (1 - ph * 0.6) * (0.5 + 0.7 * this.rnd(n + 200)); put(x + (j - 0.5) * 0.3, heightC(C, L.z) + ph * 0.5 * W.H * e, W.zc + L.z + ph * 0.6, r, 1); }
          else if (L.p > 0.06 && W.hol < 0.3) { const ph = (W.t * 0.9 + j) % 1; put(x, heightC(C, ph * 0.8) + 0.02, W.zc + 0.1 + ph * 0.9 * W.H, big * 0.95 * L.p * 2 * Math.sin(Math.PI * ph), 0.8); }
        }
      }
    }
    this.mesh.count = q; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// a cauliflower: a small sphere pushed out in lobes
function blob() {
  const g = new THREE.SphereGeometry(1, 12, 8), p = g.attributes.position, v = new THREE.Vector3(), L = [[0.3, 0.9, 0.2], [-0.8, 0.4, 0.3], [0.8, 0.3, -0.3], [0.1, 0.3, 0.95], [-0.3, 0.5, -0.8], [0.6, 0.55, 0.6], [-0.5, -0.1, 0.85]].map(a => new THREE.Vector3(...a).normalize());
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let d = 0; for (const l of L) d = Math.max(d, smooth((v.dot(l) - 0.72) / 0.28)); v.multiplyScalar(0.80 + 0.30 * d); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g;
}

// The line the board leaves. Kept on the ground, so the wave lifts it and rolls it over the back.
export class Track {
  constructor(tex, max = 90) {
    this.max = max; this.pts = []; this.C = {};
    this.pos = new Float32Array(max * 6); this.uv = new Float32Array(max * 4); const idx = [];
    for (let i = 0; i < max - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...env, uTex: { value: tex } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -20,
      vertexShader: `varying vec2 vUv; varying vec2 vG; varying float vDepth; void main(){ vUv = uv; vG = position.xz; vec4 v = modelViewMatrix * vec4(position, 1.0); vDepth = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `precision highp float; varying vec2 vUv, vG; varying float vDepth; uniform sampler2D uTex; ${FOG}
        void main(){ float e = abs(vUv.x), age = vUv.y; vec4 t = texture2D(uTex, vG * 0.16);
          vec4 f = texture2D(uTex, vG * 0.55); float a = smoothstep(1.0, 0.80, e + (t.r - 0.5) * 0.4);
          a *= max(smoothstep(0.52, 0.72, e + (f.r - 0.5) * 0.7), smoothstep(0.62, 0.78, 0.9 - age * 1.6 + (f.r - 0.5) * 1.3)) * mix(1.0, smoothstep(0.30, 0.12, t.g), smoothstep(0.25, 0.8, age)); gl_FragColor = vec4(fogged(vec3(0.95, 1.0, 1.0), vDepth), a * (1.0 - age) * 0.9); }`
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  clear() { this.pts.length = 0; }
  add(x, zg, w, t) { const l = this.pts[this.pts.length - 1]; if (l && Math.hypot(l.x - x, l.z - zg) < 0.28) return; this.pts.push({ x, z: zg, w, t }); if (this.pts.length > this.max) this.pts.shift(); }
  update(W, t) {
    const P = this.pts, n = P.length, { pos, uv, C } = this; this.mesh.visible = n > 2;
    for (let i = 0; i < n; i++) {
      const p = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, age = clamp((t - p.t) / 3.2, 0, 1), w = p.w * (1 + age * 2.4);
      for (let s = 0; s < 2; s++) { const e = s ? 1 : -1, x = p.x - dz / l * w * e, z = p.z + dx / l * w * e, k = (i * 2 + s) * 3; pos[k] = x; pos[k + 1] = heightC(column(W, x, C), z - W.zc) + 0.03; pos[k + 2] = z; uv[(i * 2 + s) * 2] = e; uv[(i * 2 + s) * 2 + 1] = i === n - 1 ? 0 : age; }
    }
    this.geo.setDrawRange(0, Math.max(0, n - 1) * 6); this.geo.attributes.position.needsUpdate = this.geo.attributes.uv.needsUpdate = true;
  }
}
