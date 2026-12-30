/** 館のすべてを塗る素材。月明かり(焼きこみ)・火(8 つまで、影つき)・もや・額主の墨絵の目を、ひとつの式で扱う。 */
import * as THREE from 'three';
import { MAX } from './light.js';
import { GROUND, MOON } from './moon.js';

const l = Math.hypot(1, MOON.drop), dir = new THREE.Vector3(-MOON.dx / l, MOON.drop / l, -MOON.dz / l);
/** 全部の素材で共有する値。 */
export const shared = {
  ground: { value: null }, box: { value: new THREE.Vector4(GROUND.x, GROUND.z, 1 / GROUND.w, 1 / GROUND.h) }, polar: { value: null }, L: { value: null }, C: { value: null }, nL: { value: 0 },
  moonDir: { value: dir }, slope: { value: new THREE.Vector2(MOON.dx / MOON.drop, MOON.dz / MOON.drop) }, moonCol: { value: new THREE.Color(0.62, 0.78, 1.15) }, ambIn: { value: new THREE.Color(0.052, 0.062, 0.095) }, ambOut: { value: new THREE.Color(0.10, 0.135, 0.21) }, fogIn: { value: new THREE.Color(0.010, 0.012, 0.022) }, fogOut: { value: new THREE.Color(0.035, 0.052, 0.09) },
  eye: { value: new THREE.Vector3() }, me: { value: new THREE.Vector4(0, 0, 0, 6) }, meCol: { value: new THREE.Color(0.06, 0.075, 0.11) }, ink: { value: 0 }, time: { value: 0 }, gain: { value: 1.55 }, haze: { value: 1 },
};
const VERT = /* glsl */`
attribute vec3 tone; varying vec3 vW, vN, vT; varying vec2 vUv;
uniform float time;
#ifdef CLOTH
uniform vec4 sway; // x: 歩く速さ, y: 歩みの位相, z: 向きの変わり, w: 高さ
#endif
#ifdef LEAF
attribute float bend;
#endif
void main(){
  vec3 p = position, n = normal; vUv = uv; vT = tone;
  #ifdef CLOTH
  float k = clamp(1.0 - p.y / sway.w, 0.0, 1.0); k *= k; float a = atan(p.x, p.z);
  p.z -= k * sway.x * 0.30; p.x += k * (sin(sway.y) * 0.05 * min(1.0, sway.x) + sway.z * 0.16); float w = sin(a * 5.0 + time * 1.7) * 0.012 + sin(a * 3.0 - sway.y * 2.0) * 0.022 * min(1.0, sway.x); p.xz *= 1.0 + k * w * 6.0; p.y += k * w * 0.6;
  #endif
  #ifdef INSTANCE_COLORED
  #endif
  vec4 w4 = modelMatrix * vec4(p, 1.0); 
  #ifdef LEAF
  w4.x += sin(time * 1.1 + w4.x * 0.7 + w4.z) * 0.035 * bend; w4.z += cos(time * 0.9 + w4.z * 0.6) * 0.03 * bend;
  #endif
  vW = w4.xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * w4;
}`;
const FRAG = /* glsl */`
varying vec3 vW, vN, vT; varying vec2 vUv;
uniform sampler2D map, bump, ground, polar; uniform vec3 tint; uniform float gloss, bumpK, glow, rim, fade, time;
uniform vec4 L[${MAX}]; uniform vec4 C[${MAX}]; uniform int nL; uniform vec4 box, me; uniform vec3 moonDir, moonCol, ambIn, ambOut, fogIn, fogOut, eye, meCol; uniform vec2 slope; uniform float ink, gain, haze;
void main(){
  vec4 tex = vec4(1.0);
  #ifdef MAP
  tex = texture2D(map, vUv);
  #endif
  #ifdef CUT
  if (tex.a < 0.5) discard;
  #endif
  if (fade < 0.99) { float h = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); if (h > fade) discard; }
  vec3 alb = tex.rgb * tex.rgb * tint * vT, N = normalize(vN), V = eye - vW; float dist = length(V); V /= dist; if (!gl_FrontFacing) N = -N;
  #ifdef BUMP
  { vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 du1 = dFdx(vUv), du2 = dFdy(vUv); vec3 T = normalize(cross(dp2, N) * du1.x + cross(N, dp1) * du2.x), B = normalize(cross(dp2, N) * du1.y + cross(N, dp1) * du2.y); vec3 b = texture2D(bump, vUv).xyz * 2.0 - 1.0; N = normalize(N + (T * b.x + B * b.y) * bumpK * smoothstep(26.0, 6.0, dist)); }
  #endif
  vec4 g = texture2D(ground, (vW.xz - box.xy) * box.zw), m = texture2D(ground, (vW.xz + slope * max(0.0, vW.y - 0.02) - box.xy) * box.zw);
  float ao = mix(g.g, 1.0, clamp(vW.y / 0.7, 0.0, 1.0)), inside = g.b, nm = dot(N, moonDir);
  vec3 amb = mix(ambOut, ambIn, inside) * (0.72 + 0.28 * N.y) * ao, near = meCol * ao * pow(max(0.0, 1.0 - distance(vW, me.xyz) / me.w), 1.5) * (0.6 + 0.4 * max(0.0, dot(N, normalize(me.xyz - vW))));
  vec3 cold = amb + near + moonCol * m.r * max(0.0, nm * 0.88 + 0.12) * mix(0.62, 1.0, inside); vec3 warm = vec3(0.0); float sp = 0.0; vec3 spW = vec3(0.0);
  if (gloss > 0.0) { vec3 h = normalize(moonDir + V); sp = pow(max(0.0, dot(N, h)), 40.0) * m.r * gloss; }
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= nL) break; vec3 d = L[i].xyz - vW; float R = L[i].w, q = dot(d, d); if (q > R * R) continue; float r = sqrt(q), f = 1.0 - q / (R * R); f = f * f / (1.0 + 0.42 * q); vec3 ld = d / r; 
    #ifdef BODY
    float nl = dot(N, ld) * 0.62 + 0.38;
    #else
    float nl = dot(N, ld) * 0.82 + 0.18;
    #endif
    if (nl <= 0.0) continue;
    float a = atan(-d.z, -d.x) / 6.2831853 + 0.5, h = length(d.xz), row = C[i].w; vec2 s1 = texture2D(polar, vec2(a - 0.0012, row)).rg, s2 = texture2D(polar, vec2(a + 0.0012, row)).rg; float s = 0.5 * (step(h, s1.r + 0.16) + step(h, s2.r + 0.16));
    #ifndef BODY
    vec2 dc = vec2(s1.g, s2.g); vec2 yy = L[i].y - d.y * dc / max(h, 0.01); vec2 sh = step(dc + 0.05, vec2(h)) * step(yy, vec2(1.55)); s *= 1.0 - 0.36 * (sh.x + sh.y);
    #endif
    vec3 c = C[i].rgb * f * s; warm += c * nl; if (gloss > 0.0) { vec3 hv = normalize(ld + V); spW += c * pow(max(0.0, dot(N, hv)), 28.0) * gloss; }
  }
  warm *= mix(ao, 1.0, 0.35);
  float edge = pow(1.0 - max(0.0, dot(N, V)), 3.0) * rim; cold += edge * (mix(ambOut, ambIn, inside) * 7.0 + moonCol * m.r * 0.35);
  float fog = 1.0 - exp(-dist * mix(0.026, 0.030, inside) * haze); vec3 fc = mix(fogOut, fogIn, inside), base = alb * cold + sp * moonCol, fire = alb * warm + spW + alb * glow;
  vec3 col = mix(base, fc, fog) + fire * (1.0 - fog * 0.55);
  if (ink > 0.0) { float y = dot(alb, vec3(0.30, 0.55, 0.15)) * (dot(cold, vec3(0.34)) * 5.4 + 0.02); y = 1.0 - exp(-y * 3.2); y *= 1.0 - 0.55 * pow(1.0 - max(0.0, dot(N, V)), 4.0); vec3 paper = mix(vec3(0.012, 0.014, 0.02), vec3(0.50, 0.50, 0.47), y); paper = mix(paper, vec3(0.045, 0.05, 0.062), 1.0 - exp(-dist * 0.05)); col = mix(col, paper + fire * 1.15 * (1.0 - fog * 0.4), ink); }
  col = 1.0 - exp(-col * gain); gl_FragColor = vec4(pow(col, vec3(0.4545)), 1.0);
}`;
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;

/**
 * @param {{map?:THREE.Texture, bump?:THREE.Texture, color?:number|number[], gloss?:number, bumpK?:number, glow?:number, rim?:number, cut?:boolean, body?:boolean, cloth?:boolean, leaf?:boolean, side?:number}} o
 */
export function paint(o = {}) {
  const def = {}; if (o.map) def.MAP = 1; if (o.bump) def.BUMP = 1; if (o.cut) def.CUT = 1; if (o.body) def.BODY = 1; if (o.cloth) def.CLOTH = 1; if (o.leaf) def.LEAF = 1; const c = Array.isArray(o.color) ? new THREE.Color(...o.color) : new THREE.Color(o.color ?? 0xffffff);
  const u = { ...shared, map: { value: o.map ?? white }, bump: { value: o.bump ?? white }, tint: { value: c }, gloss: { value: o.gloss ?? 0 }, bumpK: { value: o.bumpK ?? 0.6 }, glow: { value: o.glow ?? 0 }, rim: { value: o.rim ?? 0 }, fade: { value: 1 } }; if (o.cloth) u.sway = { value: new THREE.Vector4(0, 0, 0, 1.2) };
  return new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, defines: def, side: o.side ?? THREE.FrontSide });
}
