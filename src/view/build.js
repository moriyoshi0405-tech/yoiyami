/** 形を組み立てる小さな道具。動かない物は、部屋と素材ごとに 1 つの形へまとめる(描く回数を減らすため)。 */
import * as THREE from 'three';

const lin = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }, memo = new Map();
/** 色。数字(0xrrggbb)か [r,g,b](そのままの強さ)。k 倍の明るさにする。 */
export const hue = (c, k = 1) => { const key = `${c}:${k}`; let v = memo.get(key); if (!v) { v = (Array.isArray(c) ? c : lin(c)).map((x) => x * k); memo.set(key, v); } return v; };

export class Build {
  constructor() { this.parts = new Map(); this.zone = ''; this.m = null; this.use('flat'); }
  use(mat, tone = 0xffffff, k = 1) { this.mat = mat; this.tone = hue(tone, k); const key = `${this.zone}|${mat}`; let p = this.parts.get(key); if (!p) this.parts.set(key, (p = { pos: [], nor: [], uv: [], tone: [], bend: [] })); this.p = p; return this; }
  room(z) { this.zone = z; return this; }
  /** これから足す形の置き場所と向き。 */
  at(x = 0, y = 0, z = 0, ry = 0, s = 1) { this.m = x || y || z || ry || s !== 1 ? new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s)) : null; return this; }
  v(x, y, z, nx, ny, nz, u, w, t = this.tone, bend = 0) { const p = this.p; if (this.m) { const e = this.m.elements, a = e[0] * x + e[4] * y + e[8] * z + e[12], b = e[1] * x + e[5] * y + e[9] * z + e[13], c = e[2] * x + e[6] * y + e[10] * z + e[14], k = 1 / Math.hypot(e[0], e[1], e[2]); p.pos.push(a, b, c); p.nor.push((e[0] * nx + e[4] * ny + e[8] * nz) * k, (e[1] * nx + e[5] * ny + e[9] * nz) * k, (e[2] * nx + e[6] * ny + e[10] * nz) * k); } else { p.pos.push(x, y, z); p.nor.push(nx, ny, nz); } p.uv.push(u, w); p.tone.push(...t); p.bend.push(bend); }
  /** 四角。a→b が横、b→c が縦(表から見て左回り)。s は模様 1 枚の大きさ(m)、uv なら [u0,v0,u1,v1]。 */
  quad(a, b, c, d, o = {}) {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ad = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [ab[1] * ad[2] - ab[2] * ad[1], ab[2] * ad[0] - ab[0] * ad[2], ab[0] * ad[1] - ab[1] * ad[0]]; const k = Math.hypot(...n) || 1; n = n.map((v) => v / k);
    const s = o.s ?? 1, su = Array.isArray(s) ? s[0] : s, sv = Array.isArray(s) ? s[1] : s, w = Math.hypot(...ab) / su, h = Math.hypot(...ad) / sv, off = o.off ?? [0, 0], [u0, v0, u1, v1] = o.uv ?? [off[0], off[1], off[0] + w, off[1] + h], t = o.t ?? [1, 1, 1, 1], T = t.map((q) => this.tone.map((x) => x * q)), q = [[a, u0, v0, T[0]], [b, u1, v0, T[1]], [c, u1, v1, T[2]], [d, u0, v1, T[3]]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(...q[i][0], ...n, q[i][1], q[i][2], q[i][3]); return this;
  }
  /** 箱。skip に b(底) t(上) n s e w を書くと、その面を作らない。 */
  box(x0, y0, z0, x1, y1, z1, o = {}) {
    const k = o.skip ?? '', q = (f, ...a) => { if (!k.includes(f)) this.quad(...a, o); };
    q('s', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q('n', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); q('e', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); q('w', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); q('t', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); q('b', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]); return this;
  }
  /** まんなかを決めて箱を置く。 */
  cube(x, y, z, w, h, d, o) { return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, o); }
  /** ろくろで回した形。p = [[半径, 高さ], …] を下から上へ。 */
  lathe(x, z, p, seg = 14, o = {}) {
    const s = o.s ?? 1, wob = o.wob ?? (() => 1), len = [0]; for (let i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const P = (i, j) => { const a = (j / seg) * Math.PI * 2, r = p[i][0] * wob(a, p[i][1]); return [x + Math.sin(a) * r, p[i][1], z + Math.cos(a) * r]; };
    const N = (i, j) => { const a = (j / seg) * Math.PI * 2, i0 = Math.max(0, i - 1), i1 = Math.min(p.length - 1, i + 1), dr = p[i1][0] - p[i0][0], dy = p[i1][1] - p[i0][1], k = Math.hypot(dr, dy) || 1, e = 0.01, g = (wob(a + e, p[i][1]) - wob(a - e, p[i][1])) / (2 * e), q = [Math.sin(a) * dy / k - Math.cos(a) * g, -dr / k, Math.cos(a) * dy / k + Math.sin(a) * g], l = Math.hypot(...q) || 1; return q.map((v) => v / l); };
    for (let i = 0; i < p.length - 1; i++) for (let j = 0; j < seg; j++) { const c = [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]; for (const [a, b] of c) this.v(...P(a, b), ...N(a, b), ((b / seg) * Math.PI * 2 * Math.max(0.1, p[a][0])) / s, len[a] / s); } return this;
  }
  /** 二点を結ぶ丸い棒。 */
  rod(a, b, r0, r1 = r0, seg = 6) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map((v) => v / l), h = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let u = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]]; const k = Math.hypot(...u); u = u.map((v) => v / k); const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    const P = (j, e) => { const t = (j / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), n = [0, 1, 2].map((i) => u[i] * c + v[i] * s), r = e ? r1 : r0, o = e ? b : a; return [n.map((q, i) => o[i] + q * r), n]; };
    for (let j = 0; j < seg; j++) for (const [x, e] of [[j, 0], [j + 1, 0], [j + 1, 1], [j, 0], [j + 1, 1], [j, 1]]) { const [p, n] = P(x, e); this.v(...p, ...n, x / seg, e * l); } return this;
  }
  /** 丸い玉。sx, sy, sz で、のばせる。 */
  ball(x, y, z, r, o = {}) {
    const [sx, sy, sz] = o.s3 ?? [1, 1, 1], U = o.seg ?? 12, V = Math.max(5, Math.round(U * 0.6)), wob = o.wob ?? (() => 1), s = o.s ?? 1, bend = o.bend ?? 0; const P = (i, j) => { const a = (i / U) * Math.PI * 2, b = (j / V) * Math.PI, n = [Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)], k = r * wob(n); return [x + n[0] * k * sx, y + n[1] * k * sy, z + n[2] * k * sz, n[0], n[1], n[2], (i / U) * (o.uvk ?? 2) / s, (1 - j / V) / s]; };
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) for (const [a, b] of [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j + 1], [i + 1, j], [i, j]]) this.v(...P(a, b), this.tone, bend); return this;
  }
  /** 素材ごとの形にする。 @param {Record<string, THREE.Material>} mats @param {THREE.Object3D} root */
  finish(mats, root) {
    for (const [key, p] of this.parts) {
      if (!p.pos.length) continue; const m = mats[key.split('|')[1]]; if (!m) throw new Error(`素材がない: ${key}`); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); g.setAttribute('tone', new THREE.Float32BufferAttribute(p.tone, 3)); if (m.defines?.LEAF) g.setAttribute('bend', new THREE.Float32BufferAttribute(p.bend, 1));
      const o = new THREE.Mesh(g, m); o.name = key; o.matrixAutoUpdate = false; if (m.transparent) o.renderOrder = 2; root.add(o);
    }
    return root;
  }
}
