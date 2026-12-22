// Droplets. One pool, one draw call.
import { THREE, env, FOG } from './gfx.js';
export class Spray {
  constructor(n) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3).fill(-99); this.v = new Float32Array(n * 3); this.l = new Float32Array(n); this.s = new Float32Array(n);
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...env, uPx: { value: 800 } }, transparent: true, depthWrite: false,
      vertexShader: `attribute float aS; uniform float uPx; varying float vDepth; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.0); vDepth = -v.z; gl_Position = projectionMatrix * v; gl_PointSize = clamp(aS * uPx / max(vDepth, 0.5), 0.0, 60.0); }`,
      fragmentShader: `precision mediump float; varying float vDepth; ${FOG.replace('float', 'highp float').replace('uniform float', 'uniform highp float')} void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; vec3 c = mix(vec3(1.0), vec3(0.72, 0.92, 0.98), smoothstep(0.1, 0.9, q.y * 0.6 + 0.3)); gl_FragColor = vec4(fogged(c, vDepth), smoothstep(1.0, 0.7, d)); }`
    });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  add(x, y, z, vx, vy, vz, life, size) { const i = this.i, k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz; this.l[i] = life; this.s[i] = size; this.i = (i + 1) % this.n; }
  step(dt) {
    const { p, v, l, s } = this;
    for (let i = 0; i < this.n; i++) { if (l[i] <= 0) continue; const k = i * 3; l[i] -= dt; if (l[i] <= 0) { p[k + 1] = -99; s[i] = 0; continue; } if (l[i] < 0.18) s[i] *= 0.86; v[k + 1] -= 9.8 * dt; p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt; }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.aS.needsUpdate = true;
  }
}
