/** 舞台: 館・人・火・扉をまとめて描く。試合の計算はせず、渡された様子を絵にするだけ。 */
import * as THREE from 'three';
import { BRAZIERS, DOOR_H, DOORS, FRAMES, GATE, HEARTH, STANDS } from '../game/map.js';
import { FREE } from '../game/states.js';
import { sightOf } from '../game/actor.js';
import { COLORS } from '../net/protocol.js';
import { Build } from './build.js';
import { Child, Master } from './figure.js';
import { Flames, Marks } from './fx.js';
import { makeHouse } from './house.js';
import { Lights } from './light.js';
import { bakeGround } from './moon.js';
import { paint, shared } from './paint.js';
import { makeTextures } from './textures.js';

const ease = (k, dt) => 1 - Math.exp(-k * dt), css = (c) => `#${COLORS[c].toString(16).padStart(6, '0')}`, WARM = [1, 0.56, 0.24], BLUE = [0.30, 0.52, 1.1];
/** 大燭台のろうそく 5 本の場所(台のまんなかから)。 */
export const WICKS = [[0, 1.62, 0], ...[0, 1, 2, 3].map((i) => { const a = i * Math.PI / 2 + 0.785; return [Math.sin(a) * 0.3, 1.43, Math.cos(a) * 0.3]; })];

export class Stage {
  /** @param {HTMLCanvasElement} canvas @param {import('../game/space.js').Space} space @param {{small:boolean}} o */
  constructor(canvas, space, o) {
    this.space = space; this.small = o.small; this.gl = new THREE.WebGLRenderer({ canvas, antialias: !o.small, powerPreference: 'high-performance' }); this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.info.autoReset = true; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.t = 0; this.kids = new Map(); this.fades = new Map(); this.trail = new Map(); this.ring = 0;
  }
  /** 重い下ごしらえ。間に画面を出せるよう、段に分ける。 */
  async load(say = () => {}) {
    const rest = () => new Promise((r) => setTimeout(r, 0)); say(0.1); await rest(); const T = (this.T = makeTextures()); say(0.45); await rest(); shared.ground.value = bakeGround(); say(0.65); await rest(); const h = makeHouse(T); this.house = h.root; this.mats = h.mats; this.scene.add(h.root); say(0.85); await rest();
    this.lights = new Lights(this.space, this.small ? 6 : 8); this.lights.n = shared.nL; shared.polar.value = this.lights.tex; shared.L.value = this.lights.L; shared.C.value = this.lights.C;
    this.flames = new Flames(); this.marks = new Marks(); this.scene.add(this.flames.mesh, ...this.marks.meshes); this.things(T); this.master = new Master(); this.scene.add(this.master.root); this.dust = Array.from({ length: this.small ? 26 : 60 }, (_, i) => ({ a: i * 2.4, r: 1 + (i % 9) * 0.8, y: 0.4 + (i % 13) * 0.21, s: 0.2 + (i % 7) * 0.08 })); say(1); await rest();
  }
  /** 動く物: 燭台・かがり火・扉・門・額の絵。 */
  things(T) {
    const own = { gold: paint({ gloss: 1.1, rim: 0.15 }), wax: paint({ rim: 0.15 }), wood: paint({ map: T.wood.map, bump: T.wood.bump, gloss: 0.3 }), metal: paint({ gloss: 0.8, rim: 0.2 }) }, make = (fn, x, y, z, ry = 0, mats = own) => { const g = new THREE.Group(), b = new Build(); fn(b); b.finish(mats, g); g.position.set(x, y, z); g.rotation.y = ry; this.scene.add(g); return g; };
    this.stands = STANDS.map((s) => make((b) => { b.use('gold', 0xb08a48, 1.05); b.lathe(0, 0, [[0.24, 0.1], [0.22, 0.15], [0.07, 0.22], [0.04, 0.4], [0.075, 0.55], [0.035, 0.66], [0.03, 1.02], [0.07, 1.1], [0.035, 1.18], [0.03, 1.4], [0.06, 1.46], [0.07, 1.47], [0.02, 1.48]], 12); WICKS.forEach(([x, y, z], i) => { if (i) { const p = [[0, 1.14, 0], [x * 0.55, 1.08, z * 0.55], [x * 0.95, 1.16, z * 0.95], [x, 1.27, z]]; for (let k = 0; k < 3; k++) b.rod(p[k], p[k + 1], 0.017, 0.015, 6); b.lathe(x, z, [[0.012, 1.25], [0.05, 1.28], [0.056, 1.295], [0.02, 1.29]], 9); } b.use('wax', 0xeee2c8, 1.5); b.lathe(x, z, [[0.021, y - 0.15], [0.02, y - 0.012], [0, y - 0.008]], 8); b.use('gold', 0xb08a48, 1.05); }); }, s.x, 0, s.z));
    this.bowls = BRAZIERS.map((s) => make((b) => { b.use('metal', 0x3c3a3e, 1.5); for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283; b.rod([Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36], [Math.sin(a) * 0.14, 0.86, Math.cos(a) * 0.14], 0.028); } b.lathe(0, 0, [[0.1, 0.78], [0.3, 0.88], [0.42, 1.06], [0.45, 1.1], [0.4, 1.09], [0.2, 0.96], [0, 0.95]], 14); b.use('wood', 0x4a3020, 1.6); for (let i = 0; i < 4; i++) b.rod([Math.sin(i * 1.7) * 0.26, 1.06, Math.cos(i * 1.7) * 0.26], [-Math.sin(i * 1.7) * 0.2, 1.16, -Math.cos(i * 1.7 + 0.4) * 0.2], 0.05); }, s.x, 0, s.z));
    this.leafM = DOORS.map(() => ({ gold: paint({ gloss: 1.1, rim: 0.15 }), wood: paint({ map: T.wood.map, bump: T.wood.bump, gloss: 0.3 }) })); this.leaves = DOORS.map((d) => { const X = d.run === 'x'; return make((b) => { b.use('wood', 0x7a4c30, 2); b.box(0.02, 0.02, -0.035, d.w - 0.02, DOOR_H - 0.03, 0.035, { s: 1.5 }); b.use('wood', 0x8e5c3c, 2); for (const [x, y, w, h] of [[0.16, 0.2, 0.66, 0.9], [0.98, 0.2, 0.66, 0.9], [0.16, 1.25, 0.66, 1.1], [0.98, 1.25, 0.66, 1.1]]) for (const s of [-1, 1]) b.box(x, y, s > 0 ? 0.035 : -0.055, x + w, y + h, s > 0 ? 0.055 : -0.035, { s: 1.1 }); b.use('gold', 0xc09848, 1.1); for (const s of [-1, 1]) b.ball(d.w - 0.14, 1.12, s * 0.085, 0.036, { seg: 8 }); }, X ? d.x - d.w / 2 : d.x, 0, X ? d.z : d.z + d.w / 2, X ? 0 : Math.PI / 2, this.leafM[d.i]); }); this.leafA = DOORS.map(() => 1);
    this.gates = [-1, 1].map((s) => make((b) => { b.use('metal', 0x2a2d34, 1.5); const w = GATE.half; for (const y of [0.18, 1.2, 2.55]) b.box(0, y, -0.03, -s * w, y + 0.07, 0.03); for (let i = 0; i <= 9; i++) { const x = (-s * w * i) / 9, h = 2.6 + 0.55 * (i / 9); b.rod([x, 0.08, 0], [x, h, 0], 0.02, 0.02, 5); b.lathe(x, 0, [[0.035, h], [0.045, h + 0.05], [0, h + 0.16]], 5); } b.use('gold', 0xb08a48, 1); for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, e = ((i + 1) / 14) * 6.283, cx = -s * w * 0.55; b.rod([cx + Math.cos(a) * 0.4, 1.9 + Math.sin(a) * 0.4, 0], [cx + Math.cos(e) * 0.4, 1.9 + Math.sin(e) * 0.4, 0], 0.022, 0.022, 5); } }, s * GATE.half, 0, 42.1)); this.gateA = 0;
    this.pics = FRAMES.map((f) => { const m = paint({ map: T.pictures.make(f.i, []), gloss: 0.08 }), g = new THREE.PlaneGeometry(1.32, 1.76), n = g.attributes.position.count; g.setAttribute('tone', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1.7), 3)); const o = new THREE.Mesh(g, m); o.position.set(f.x + f.fx * 0.02, 1.62, f.z + f.fz * 0.02); o.rotation.y = Math.atan2(f.fx, f.fz); this.scene.add(o); return { o, m, key: '', maps: new Map([['', m.uniforms.map.value]]) }; });
  }
  resize(w, h, scale) { this.gl.setPixelRatio(scale); this.gl.setSize(w, h, false); }
  splash(x, z, n = 7) { for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.2 + (i % 4) * 0.28; this.marks.add({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, size: 0.16 + (i % 3) * 0.13, life: 16, kind: 1, power: i * 0.37, turn: a }); } }
  wind(x, z, yaw) { this.marks.add({ x, z, size: 10.5, life: 0.75, kind: 2, turn: yaw }); }
  /**
   * @param {object} v { guests, keeper, round, now, me(自分の体か null), side: 'guest'|'keeper'|'watch', at:{x,z} 見ている所, hears }
   * @param {import('./camera.js').Eye} eye
   */
  draw(v, eye, dt) {
    const t = (this.t += dt), F = this.flames, r = v.round, k = v.keeper, hunt = v.side === 'keeper'; shared.time.value = t; shared.eye.value.copy(eye.cam.position); shared.ink.value += ((hunt ? 1 : 0) - shared.ink.value) * ease(6, dt); shared.me.value.set(v.at.x, 1.1, v.at.z, hunt ? 15 : 7.5); shared.meCol.value.setRGB(...(hunt ? [0.09, 0.095, 0.11] : [0.062, 0.078, 0.118])); shared.haze.value = v.side === 'watch' ? 0.42 : 1; F.begin(); const people = [], L = this.lights, flick = (s) => 0.9 + 0.1 * Math.sin(t * 9 + s) * Math.sin(t * 5.3 + s * 2);
    // 人
    const seen = new Set(); for (const g of v.guests) { seen.add(g.id); this.child(g, v, eye, dt, people, flick); } for (const [id, c] of this.kids) if (!seen.has(id)) { c.dispose(); this.kids.delete(id); L.set(`g${id}`, null); }
    if (k) { const p = k.shown ?? k, mad = v.guests.some((g) => FREE.has(g.st) && Math.hypot(g.x - k.x, g.z - k.z) < 7) ? 1 : 0; this.master.update(k, p, dt, mad, k.act === 'z' && !hunt ? 0 : hunt ? (eye.dist < 1.1 ? 0.35 : 1) : (this.kFade = (this.kFade ?? 1) + ((this.over(p, eye.cam.position, v.at, 0.75) ? 0.22 : 1) - (this.kFade ?? 1)) * ease(12, dt))); people.push({ id: k.id, x: p.x, z: p.z, r: 0.42 }); if (!hunt && this.master.root.visible) { const e = this.master.eyes; for (const s of [-1, 1]) F.add(e.x + Math.cos(p.yaw) * 0.095 * s, e.y, e.z - Math.sin(p.yaw) * 0.095 * s, 0.16, 0, s, 0.5, 1); } } else this.master.root.visible = false;
    // 火
    const h = flick(1) * 1.05; L.set('hearth', { x: HEARTH.x, y: 0.8, z: -2.95, r: 11.5, c: WARM, p: 3.4 * h }); for (let i = 0; i < 9; i++) F.fire(0.5 + (i - 4) * 0.105, 0.17 + (i % 3) * 0.05, -3.46 + (i % 4) * 0.045, 0.30 + 0.11 * Math.sin(i * 2.2) + 0.05 * Math.sin(t * (5 + (i % 3)) + i), 0, i * 1.7, 0.62, i === 4 ? 4.6 : 0);
    STANDS.forEach((s, i) => { const on = r.stands.includes(i) || (!r.run && i % 2 === 0), all = r.run && r.full(i), n = on ? (all ? 5 : r.run ? r.candles(i) : i === 4 || i === 6 ? 5 : 0) : 0; this.stands[i].visible = on; L.set(`s${i}`, n ? { x: s.x, y: 1.75, z: s.z, r: 5.5 + n * 0.9, c: WARM, p: (0.5 + n * 0.42) * flick(i) } : null); if (!n) return; for (let j = 0, q = 0; j < 5; j++) if (r.run && !all ? r.flags.has(`l${i}_${j}`) : j < n) { const w = WICKS[j]; F.fire(s.x + w[0], w[1] - 0.012, s.z + w[2], 0.062, 0, i * 5 + j, 1, q++ ? 0 : 0); } F.add(s.x, 1.55, s.z, 0.55 + n * 0.12, 0, i, 0.10 + n * 0.03, 1); });
    BRAZIERS.forEach((s, i) => { const on = r.bowl(i); L.set(`b${i}`, on ? { x: s.x, y: 1.6, z: s.z, r: 13, c: WARM, p: 3.6 * flick(i + 3) } : null); if (on) { for (let j = 0; j < 4; j++) F.fire(s.x + Math.sin(j * 2) * 0.13, 1.08, s.z + Math.cos(j * 2) * 0.13, 0.36 + 0.06 * Math.sin(t * 7 + j), 0, j, 0.9, j ? 0 : 6); } });
    // 扉と門と額
    DOORS.forEach((d, i) => { const a = this.space.shut[i] ? 0 : 1; this.leafA[i] += (a - this.leafA[i]) * ease(a ? 7 : 16, dt); this.leaves[i].rotation.y = (d.run === 'x' ? 0 : Math.PI / 2) + this.leafA[i] * 1.72; const o = this.leaves[i], c = eye.cam.position, w = this.blocks(o.position.x, o.position.z, o.rotation.y, d.w, c, v.at) ? 0.12 : 1, u = this.leafM[i].wood.uniforms.fade; u.value += (w - u.value) * ease(12, dt); this.leafM[i].gold.uniforms.fade.value = u.value; }); this.gateA += ((this.space.gateOpen ? 1 : 0) - this.gateA) * ease(1.1, dt); this.gates.forEach((g, i) => { g.rotation.y = (i ? 1 : -1) * -this.gateA * 1.5; });
    FRAMES.forEach((f, i) => { const inside = v.guests.filter((g) => (g.st === 'p' || g.st === 'x') && g.frame === i), key = inside.map((g) => g.color).join(), p = this.pics[i], live = inside.some((g) => g.st === 'p'); if (key !== p.key) { p.key = key; if (!p.maps.has(key)) p.maps.set(key, this.T.pictures.make(i, inside.map((g) => css(g.color)))); p.m.uniforms.map.value = p.maps.get(key); } p.m.uniforms.glow.value = live ? 0.5 + 0.2 * Math.sin(t * 2.4) : 0; if (live) F.add(f.x + f.fx * 0.25, 1.7, f.z + f.fz * 0.25, 1.5, 0.35, i, 0.2 + 0.05 * Math.sin(t * 2.4), 1); });
    // 題の画面: 広間の窓に、まだ残っている灯
    for (const [i, x] of [-4.6, 4.6, 0].entries()) { L.set(`t${i}`, r.run ? null : { x, y: 1.9, z: 12.4, r: 9, c: WARM, p: (i === 2 ? 2 : 2.6) * flick(i + 2) }); if (!r.run) { F.add(x, 2.0, 13.4, i === 2 ? 2.2 : 1.5, 0, i, 0.42, 1); if (i < 2) for (const s of [-0.22, 0.2]) F.fire(x + s, 1.42, 13.2, 0.11, 0, s * 9, 1, 0); } }
    // ほこり
    for (const d of this.dust) { const a = d.a + t * 0.05, x = v.at.x + Math.cos(a) * d.r, z = v.at.z + Math.sin(a * 1.3) * d.r; F.add(x, d.y + Math.sin(t * d.s + d.a) * 0.2, z, 0.011, 1, 0.8, 0.28, 2); }
    F.end(); this.marks.update(dt, v.spots); L.update(v.at, people); this.gl.render(this.scene, eye.cam);
  }
  /** 人が、カメラのすぐ前(カメラと見たい人の間)をふさいでいるか。ふさいでいたら透かす。 */
  over(p, c, at, r) { const dx = at.x - c.x, dz = at.z - c.z, l = dx * dx + dz * dz || 1, k = ((p.x - c.x) * dx + (p.z - c.z) * dz) / l; if (k < -0.35 || k > 0.8) return false; const q = Math.max(0, k); return Math.hypot(p.x - c.x - dx * q, p.z - c.z - dz * q) < r; }
  /** 開いた扉の板が、カメラと見たい人の間にあるか(あれば透かす)。 */
  blocks(hx, hz, a, w, c, at) {
    const ex = hx + Math.cos(a) * w, ez = hz - Math.sin(a) * w; for (let i = 0; i <= 8; i++) { const k = i / 8, px = c.x + (at.x - c.x) * k, pz = c.z + (at.z - c.z) * k, t = Math.max(0, Math.min(1, ((px - hx) * (ex - hx) + (pz - hz) * (ez - hz)) / (w * w))); if (Math.hypot(px - hx - (ex - hx) * t, pz - hz - (ez - hz) * t) < (i > 6 ? 0.05 : 0.3)) return true; } return false;
  }
  child(g, v, eye, dt, people, flick) {
    let c = this.kids.get(g.id); if (c && c.color !== g.color) { c.dispose(); c = null; } if (!c) { c = new Child(this.T, g.color ?? 0); this.kids.set(g.id, c); this.scene.add(c.root); } const p = g.shown ?? g, hunt = v.side === 'keeper', free = FREE.has(g.st), k = v.keeper; let want = 1;
    if (hunt && k && free) want = Math.hypot(g.x - k.x, g.z - k.z) < sightOf(g, v.round) && this.space.sees(k.x, k.z, g.x, g.z) ? 1 : 0; if (v.me?.id === g.id ? eye.near : this.over(p, eye.cam.position, v.at, 0.5)) want = Math.min(want, 0.25); const f = (this.fades.get(g.id) ?? want) + (want - (this.fades.get(g.id) ?? want)) * ease(want ? 9 : 3.5, dt); this.fades.set(g.id, f); c.update(g, p, dt, f);
    const fear = g.fear ?? (k && free ? Math.max(0, 1 - Math.max(0, Math.hypot(k.x - g.x, k.z - g.z) - 4) / 11) : 0), show = g.flame && free && g.act?.[0] !== 'h'; if (show) { const b = Math.min(1, fear * 1.25), q = c.fire, z = flick(g.color) * (1 - b * 0.18 + b * 0.16 * Math.sin(this.t * 23)), y = Math.max(0.7, q.y); this.lights.set(`g${g.id}`, { x: q.x, y, z: q.z, r: 8.2, c: WARM.map((w, i) => w + (BLUE[i] - w) * b), p: 1.75 * z, own: g.id }); this.flames.fire(q.x, q.y - 0.045, q.z, 0.075, b, g.color, 1, 7); } else this.lights.set(`g${g.id}`, null);
    if (c.root.visible) people.push({ id: g.id, x: p.x, z: p.z, r: 0.2 });
    if (free && g.st === 'i' && g.speed > 0.5) { const l = this.trail.get(g.id); if (!l || Math.hypot(l.x - g.x, l.z - g.z) > 0.55) { this.trail.set(g.id, { x: g.x, z: g.z, s: !l?.s }); const s = l?.s ? 0.09 : -0.09; this.marks.add({ x: g.x + Math.cos(g.yaw) * s, z: g.z - Math.sin(g.yaw) * s, size: 0.13, life: 18, kind: 1, power: g.x, turn: g.yaw }); } }
    if (hunt && k && v.hears) { const n = v.hears(g), d = Math.hypot(g.x - k.x, g.z - k.z); if (n && d < n) { g.beat = (g.beat ?? 0) - dt; if (g.beat <= 0) { g.beat = g.speed > 3.6 ? 0.34 : 0.62; this.marks.add({ x: g.x, z: g.z, size: g.speed > 3.6 ? 2.6 : 1.6, life: 1.1, kind: 0, power: Math.max(0.35, 1 - d / n) }); } } }
  }
}
