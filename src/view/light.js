/**
 * 火の明かり。ひとつひとつの火から、水平に全方向の「壁までの距離」を測って絵(1 行)にしておき、
 * 塗るときにそれと比べて影にする。壁の向こうへ光がもれないので、火の明かりが本当の手がかりになる。
 */
import * as THREE from 'three';

export const MAX = 8, RAYS = 512, ROWS = 24;
export class Lights {
  /** @param {import('../game/space.js').Space} space @param {number} count 同時に数える火の数 */
  constructor(space, count = MAX) {
    this.space = space; this.count = count; this.data = new Uint16Array(RAYS * ROWS * 2); this.tex = new THREE.DataTexture(this.data, RAYS, ROWS, THREE.RGFormat, THREE.HalfFloatType); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.wrapS = THREE.RepeatWrapping; this.tex.needsUpdate = true;
    this.L = Array.from({ length: MAX }, () => new THREE.Vector4()); this.C = Array.from({ length: MAX }, () => new THREE.Vector4()); this.n = { value: 0 }; this.list = new Map(); this.rows = Array.from({ length: ROWS }, (_, i) => i); this.dir = Array.from({ length: RAYS }, (_, i) => { const a = ((i + 0.5) / RAYS) * Math.PI * 2 - Math.PI; return [Math.cos(a), Math.sin(a)]; }); this.doors = ''; this.buf = new Float32Array(RAYS); this.body = new Float32Array(RAYS);
  }
  /** 火を置く・動かす。 @param {string} id @param {{x:number,y:number,z:number,r:number,c:number[],p:number,still?:boolean,own?:string}|null} o r: 届く距離、c: 色、p: 強さ、own: 持っている人(自分の影は作らない) */
  set(id, o) { if (!o) { const l = this.list.get(id); if (l) { if (l.row >= 0) this.rows.push(l.row); this.list.delete(id); } return; } const l = this.list.get(id) ?? { row: -1, x: 1e9, z: 1e9 }; l.moved ||= Math.abs(l.x - o.x) + Math.abs(l.z - o.z) > 0.012; Object.assign(l, o); this.list.set(id, l); }
  /** @param {{x:number,z:number}} at 見ている所 @param {{id:string,x:number,z:number,r:number}[]} people 影を落とす人 */
  update(at, people) {
    const key = this.space.shut.map(Number).join('') + this.space.gateOpen, all = [...this.list.entries()].map(([id, l]) => ({ id, l, s: (l.p * l.r) / (3 + Math.max(0, Math.hypot(l.x - at.x, l.z - at.z) - l.r * 0.5)) })).filter((x) => x.l.p > 0.01).sort((a, b) => b.s - a.s); const pick = all.slice(0, this.count); if (key !== this.doors) { this.doors = key; for (const l of this.list.values()) l.moved = true; }
    for (const { l } of all.slice(this.count)) if (l.row >= 0) { this.rows.push(l.row); l.row = -1; } let fresh = false;
    pick.forEach(({ l }, i) => {
      if (l.row < 0) { l.row = this.rows.pop(); l.moved = true; } if (l.moved) { this.scan(l); l.moved = false; fresh = true; } if (this.shade(l, people)) fresh = true;
      this.L[i].set(l.x, l.y, l.z, l.r); this.C[i].set(l.c[0] * l.p, l.c[1] * l.p, l.c[2] * l.p, (l.row + 0.5) / ROWS);
    });
    this.n.value = pick.length; if (fresh) this.tex.needsUpdate = true;
  }
  /** 壁までの距離を測る。 */
  scan(l) {
    const b = this.buf.fill(l.r + 1), x = l.x, z = l.z, R = l.r, D = this.dir;
    const cast = (s) => {
      if (s.r) { const ox = x - s.x, oz = z - s.z, d = Math.hypot(ox, oz); if (d > R + s.r || d < s.r) return; const mid = Math.atan2(-oz, -ox), half = Math.asin(Math.min(1, s.r / d)); this.arc(mid, half + 0.01, (i) => { const c = D[i], p = -(ox * c[0] + oz * c[1]), q = ox * ox + oz * oz - p * p; if (q < s.r * s.r) { const t = p - Math.sqrt(s.r * s.r - q); if (t > 0 && t < b[i]) b[i] = t; } }); return; }
      if (s.x0 - x > R || x - s.x1 > R || s.z0 - z > R || z - s.z1 > R) return; if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) return;
      let lo = 9, hi = -9; const m = Math.atan2((s.z0 + s.z1) / 2 - z, (s.x0 + s.x1) / 2 - x); for (const cx of [s.x0, s.x1]) for (const cz of [s.z0, s.z1]) { let a = Math.atan2(cz - z, cx - x) - m; a = Math.atan2(Math.sin(a), Math.cos(a)); lo = Math.min(lo, a); hi = Math.max(hi, a); }
      const wide = hi - lo > Math.PI; this.arc(wide ? 0 : m + (lo + hi) / 2, wide ? Math.PI : (hi - lo) / 2 + 0.01, (i) => { const c = D[i], ax = c[0] || 1e-9, az = c[1] || 1e-9, p = (s.x0 - x) / ax, q = (s.x1 - x) / ax, u = (s.z0 - z) / az, v = (s.z1 - z) / az, t0 = Math.max(Math.min(p, q), Math.min(u, v)), t1 = Math.min(Math.max(p, q), Math.max(u, v)); if (t0 <= t1 && t0 > 0 && t0 < b[i]) b[i] = t0; });
    };
    for (const s of this.space.tall) cast(s); for (let i = 0; i < this.space.doors.length; i++) if (this.space.shut[i]) cast(this.space.doors[i]);
    const o = l.row * RAYS * 2; for (let i = 0; i < RAYS; i++) this.data[o + i * 2] = THREE.DataUtils.toHalfFloat(b[i]);
  }
  arc(mid, half, fn) { const k = RAYS / (Math.PI * 2), a = Math.floor((mid - half + Math.PI) * k), e = Math.ceil((mid + half + Math.PI) * k); if (e - a >= RAYS) { for (let i = 0; i < RAYS; i++) fn(i); return; } for (let i = a; i <= e; i++) fn(((i % RAYS) + RAYS) % RAYS); }
  /** 人の影。 */
  shade(l, people) {
    const near = people.filter((p) => p.id !== l.own && Math.hypot(p.x - l.x, p.z - l.z) < l.r && Math.hypot(p.x - l.x, p.z - l.z) > p.r + 0.1); if (!near.length && !l.dark) return false; l.dark = near.length > 0; const b = this.body.fill(60), D = this.dir;
    for (const p of near) { const ox = l.x - p.x, oz = l.z - p.z, d = Math.hypot(ox, oz); this.arc(Math.atan2(-oz, -ox), Math.asin(Math.min(1, p.r / d)), (i) => { const c = D[i], q = -(ox * c[0] + oz * c[1]); if (q > 0 && q < b[i]) b[i] = q; }); }
    const o = l.row * RAYS * 2; for (let i = 0; i < RAYS; i++) this.data[o + i * 2 + 1] = THREE.DataUtils.toHalfFloat(b[i]); return true;
  }
}
