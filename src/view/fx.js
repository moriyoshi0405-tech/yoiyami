/** 炎・光のにじみ・ほこり・墨の波紋と足あと。まとめて 1 回ずつで描く。 */
import * as THREE from 'three';
import { shared } from './paint.js';

const QUAD = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
function sheet(max, attrs, mat) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(QUAD, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const o = {}; for (const [n, k] of Object.entries(attrs)) { o[n] = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); o[n].setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, o[n]); } const m = new THREE.Mesh(g, mat); m.frustumCulled = false; g.instanceCount = 0; return { m, g, o, n: 0, max }; }

/** 炎とにじみ。kind 0: 炎 / 1: にじみ / 2: 小さな粒 */
export class Flames {
  constructor(max = 260) {
    this.s = sheet(max, { a: 4, b: 4 }, new THREE.ShaderMaterial({ uniforms: { time: shared.time, ink: shared.ink }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 a, b; varying vec2 u; varying vec4 k; uniform float time; void main(){ u = position.xy; k = b; vec4 c = viewMatrix * vec4(a.xyz, 1.0); vec2 q = position.xy * a.w; if (b.w < 0.5) { q *= vec2(0.52, 1.0); q.y += a.w * 0.62; } if (b.w > 0.5 && b.w < 1.5) c.z += 0.14; gl_Position = projectionMatrix * (c + vec4(q, 0.0, 0.0)); }', fragmentShader: 'varying vec2 u; varying vec4 k; uniform float time, ink; void main(){ vec3 hot = mix(vec3(1.0,0.52,0.14), vec3(0.16,0.42,1.0), k.x); if (k.w > 1.5) { float d = length(u); gl_FragColor = vec4(mix(hot, vec3(0.6,0.7,0.9), k.y) * smoothstep(1.0,0.0,d) * k.z, 1.0); return; } if (k.w > 0.5) { float d = length(u); float f = pow(max(0.0,1.0-d), 2.6) * k.z * (0.93+0.07*sin(time*9.0+k.y*40.0)); gl_FragColor = vec4(hot * f, 1.0); return; } float y = u.y*0.5+0.5, w = (sin(time*11.0+k.y*50.0+y*5.0)*0.10 + sin(time*17.0+k.y*21.0)*0.05) * y * (1.0+k.x*2.2); float r = 0.62*sqrt(max(0.0,y))*pow(max(0.0,1.0-y),0.72)*1.75; float d = abs(u.x - w)/max(r,0.001); float f = smoothstep(1.0,0.35,d)*smoothstep(0.0,0.10,y); vec3 c = mix(hot, mix(vec3(1.0,0.90,0.62), vec3(0.72,0.86,1.0), k.x), smoothstep(0.75,0.1,d)*smoothstep(0.92,0.25,y)); gl_FragColor = vec4(c * f * 1.5 * k.z, 1.0); }' })); this.mesh = this.s.m; this.mesh.renderOrder = 5;
  }
  begin() { this.s.n = 0; }
  add(x, y, z, size, blue, seed, power, kind) { const s = this.s; if (s.n >= s.max) return; s.o.a.setXYZW(s.n, x, y, z, size); s.o.b.setXYZW(s.n, blue, seed, power, kind); s.n++; }
  /** 炎とにじみをまとめて置く。 */
  fire(x, y, z, size, blue = 0, seed = 0, power = 1, halo = 6) { this.add(x, y, z, size, blue, seed, power, 0); if (halo) this.add(x, y + size * 0.6, z, size * halo, blue, seed, 0.2 * power, 1); }
  end() { this.s.g.instanceCount = this.s.n; this.s.o.a.needsUpdate = this.s.o.b.needsUpdate = true; }
}
/** 床に広がる墨。kind 0: 足音の波紋(壁ごしに見える) / 1: 墨の足あと / 2: 夜風 / 3: 床の印 */
export class Marks {
  constructor(max = 180) {
    const mat = (through) => new THREE.ShaderMaterial({ uniforms: { time: shared.time }, transparent: true, depthWrite: false, depthTest: !through, vertexShader: 'attribute vec4 a, b; varying vec2 u; varying vec4 k; void main(){ u = position.xy; k = b; float c = cos(b.z), s = sin(b.z); vec2 q = mat2(c,-s,s,c) * position.xy * a.w; gl_Position = projectionMatrix * viewMatrix * vec4(a.x + q.x, a.y, a.z + q.y, 1.0); }', fragmentShader: 'varying vec2 u; varying vec4 k; uniform float time; void main(){ float d = length(u), t = k.x; if (k.w < 0.5) { float e = 0.0; for (int i=0;i<3;i++){ float r = t*1.0 - float(i)*0.20; if (r > 0.0) e += smoothstep(0.045,0.0,abs(d-r))*(1.0-t)*(1.0-0.25*float(i)); } gl_FragColor = vec4(vec3(0.93,0.90,0.82), e*k.y); return; } if (k.w < 1.5) { float a = atan(u.y,u.x), r = 0.5+0.16*sin(a*3.0+k.y*9.0)+0.1*sin(a*7.0+k.y*17.0); gl_FragColor = vec4(vec3(0.010,0.012,0.026), smoothstep(r,r-0.16,d)*0.9*(1.0-t)); return; } if (k.w < 2.5) { float a = abs(atan(u.x,u.y)); float w = smoothstep(0.62,0.45,a)*smoothstep(1.0,0.85,d)*smoothstep(0.32,0.0,abs(d-t*1.15))*(0.6+0.4*sin(a*42.0+d*18.0-time*20.0)); gl_FragColor = vec4(vec3(0.75,0.80,0.90), w*(1.0-t)*0.9); return; } float r = smoothstep(0.06,0.0,abs(d-0.82-0.04*sin(time*2.0))); gl_FragColor = vec4(mix(vec3(1.0,0.76,0.36), vec3(0.65,0.75,1.0), k.y), (r*0.8 + smoothstep(0.85,0.2,d)*0.13)*(0.75+0.25*sin(time*2.0))*t); }' }); this.top = sheet(max, { a: 4, b: 4 }, mat(true)); this.low = sheet(max, { a: 4, b: 4 }, mat(false)); this.top.m.renderOrder = 8; this.low.m.renderOrder = 1; this.list = [];
  }
  get meshes() { return [this.low.m, this.top.m]; }
  /** @param {{x:number,z:number,size:number,life:number,kind:number,power?:number,turn?:number}} o */
  add(o) { this.list.push({ t: 0, power: 1, turn: 0, ...o }); if (this.list.length > 340) this.list.shift(); }
  update(dt, extra = []) { for (const s of [this.top, this.low]) s.n = 0; const put = (o, t) => { const s = o.kind === 0 ? this.top : this.low; if (s.n >= s.max) return; s.o.a.setXYZW(s.n, o.x, 0.03 + (s.n % 7) * 0.0012, o.z, o.size); s.o.b.setXYZW(s.n, t, o.power, o.turn, o.kind); s.n++; }; this.list = this.list.filter((o) => { o.t += dt / o.life; if (o.t >= 1) return false; put(o, o.t); return true; }); for (const o of extra) put({ power: 0, turn: 0, kind: 3, ...o }, o.t ?? 1); for (const s of [this.top, this.low]) { s.g.instanceCount = s.n; s.o.a.needsUpdate = s.o.b.needsUpdate = true; } }
}
