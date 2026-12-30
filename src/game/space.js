/**
 * 平面の上の計算: 体と壁の当たり、視線、道さがし。描画は使わない。
 * 床はどこも同じ高さなので、x と z だけで考える。高さは「視線をさえぎるか(1.5m 以上)」にだけ使う。
 */
import { BOUNDS, DOORS, doorBox, GAPS, GATE_BOX, SOLIDS } from './map.js';

const TALL = 1.5, B = 2; // B: 近くの障害物を引くための升の大きさ
export const CELL = 0.5, OX = BOUNDS.x0, OZ = BOUNDS.z0, NX = Math.round((BOUNDS.x1 - BOUNDS.x0) / CELL), NZ = Math.round((BOUNDS.z1 + 2 - BOUNDS.z0) / CELL);
const BIG = 1e9, DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 点から障害物までの距離(中なら負)。 */
function gap(s, x, z) {
  if (s.r) return Math.hypot(x - s.x, z - s.z) - s.r;
  const dx = Math.max(s.x0 - x, x - s.x1), dz = Math.max(s.z0 - z, z - s.z1);
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}
/** 線 (x,z)→+(dx,dz) が障害物に当たる割合 0〜1。当たらなければ 2。 */
function hit(s, x, z, dx, dz) {
  if (s.r) {
    const ox = x - s.x, oz = z - s.z, a = dx * dx + dz * dz, b = ox * dx + oz * dz, c = ox * ox + oz * oz - s.r * s.r; if (c < 0) return 0;
    const q = b * b - a * c; if (q < 0 || a === 0) return 2; const t = (-b - Math.sqrt(q)) / a; return t >= 0 && t <= 1 ? t : 2;
  }
  let t0 = 0, t1 = 1;
  if (dx === 0) { if (x < s.x0 || x > s.x1) return 2; } else { const a = (s.x0 - x) / dx, b = (s.x1 - x) / dx; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
  if (dz === 0) { if (z < s.z0 || z > s.z1) return 2; } else { const a = (s.z0 - z) / dz, b = (s.z1 - z) / dz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
  return t0 <= t1 ? t0 : 2;
}

export class Space {
  constructor() {
    /** 閉まっている扉。番号 → true。round.js の記録から毎回写す。 */
    this.shut = DOORS.map(() => false); this.gateOpen = false; this.doors = DOORS.map(doorBox);
    this.solids = SOLIDS; /** カメラだけがぶつかる、すきまの上の壁 */ this.plugs = GAPS.map((g) => (g.run === 'x' ? { x0: g.x - g.w / 2, z0: g.z - 0.15, x1: g.x + g.w / 2, z1: g.z + 0.15 } : { x0: g.x - 0.15, z0: g.z - g.w / 2, x1: g.x + 0.15, z1: g.z + g.w / 2 })); this.tall = SOLIDS.filter((s) => s.h >= TALL); this.buckets = new Map();
    for (const s of SOLIDS) { const m = 0.7, x0 = (s.r ? s.x - s.r : s.x0) - m, x1 = (s.r ? s.x + s.r : s.x1) + m, z0 = (s.r ? s.z - s.r : s.z0) - m, z1 = (s.r ? s.z + s.r : s.z1) + m; for (let i = Math.floor(x0 / B); i <= Math.floor(x1 / B); i++) for (let j = Math.floor(z0 / B); j <= Math.floor(z1 / B); j++) { const k = i * 1000 + j; if (!this.buckets.has(k)) this.buckets.set(k, []); this.buckets.get(k).push(s); } }
    this.fields = new Map(); this.free = { guest: this.raster(0.34), keeper: this.raster(0.5) };
    this.doorCell = new Int8Array(NX * NZ).fill(-1);
    for (const d of DOORS) { const b = this.doors[d.i]; for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const x = OX + (i + 0.5) * CELL, z = OZ + (j + 0.5) * CELL; if (gap(b, x, z) < 0.3) this.doorCell[j * NX + i] = d.i; } }
  }
  near(x, z) { return this.buckets.get(Math.floor(x / B) * 1000 + Math.floor(z / B)) ?? []; }

  /** 背の高い物の中(まわり r まで)か。カメラが物に入らないようにするため。 */
  inside(x, z, r) { for (const s of this.near(x, z)) if (s.h >= 1.9 && gap(s, x, z) < r) return true; for (const d of this.doors) if (this.shut[d.i ?? this.doors.indexOf(d)] && gap(d, x, z) < r) return true; return false; }
  /** 半径 r の体を障害物の外へ押し出す。p を直接書きかえる。ぶつかった扉の番号(なければ -1)を返す。 */
  slide(p, r) {
    let door = -1;
    for (let k = 0; k < 3; k++) {
      let moved = false;
      const push = (s) => {
        if (s.r) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), n = r + s.r - d; if (n > 0) { const u = d || 1e-6; p.x += ((d ? dx : 1e-6) / u) * n; p.z += (dz / u) * n; moved = true; return true; } return false; }
        const cx = clamp(p.x, s.x0, s.x1), cz = clamp(p.z, s.z0, s.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) return false;
        if (d2 > 1e-9) { const d = Math.sqrt(d2), n = (r - d) / d; p.x += dx * n; p.z += dz * n; } else { const a = [p.x - s.x0 + r, s.x1 - p.x + r, p.z - s.z0 + r, s.z1 - p.z + r], i = a.indexOf(Math.min(...a)); if (i === 0) p.x = s.x0 - r; else if (i === 1) p.x = s.x1 + r; else if (i === 2) p.z = s.z0 - r; else p.z = s.z1 + r; }
        moved = true; return true;
      };
      for (const s of this.near(p.x, p.z)) push(s);
      for (let i = 0; i < this.doors.length; i++) if (this.shut[i] && push(this.doors[i])) door = i;
      if (!this.gateOpen) push(GATE_BOX);
      if (!moved) break;
    }
    p.x = clamp(p.x, BOUNDS.x0 + r, BOUNDS.x1 - r); p.z = clamp(p.z, BOUNDS.z0 + r, BOUNDS.z1 + (this.gateOpen ? 1.8 : -r));
    return door;
  }
  /** 進む。速いときも壁を抜けないように刻む。 */
  move(p, dx, dz, r) { const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.6))); let door = -1; for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n; const d = this.slide(p, r); if (d >= 0) door = d; } return door; }

  /** a から b まで、背の高い物にさえぎられる所の距離。さえぎられなければ、b までの距離。 */
  ray(ax, az, bx, bz, camera = false) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz); let t = 1;
    const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
    for (const s of this.tall) { if (s.r ? s.x + s.r < x0 || s.x - s.r > x1 || s.z + s.r < z0 || s.z - s.r > z1 : s.x1 < x0 || s.x0 > x1 || s.z1 < z0 || s.z0 > z1) continue; const h = hit(s, ax, az, dx, dz); if (h < t) t = h; }
    if (camera) for (const s of this.plugs) { const h = hit(s, ax, az, dx, dz); if (h < t) t = h; }
    for (let i = 0; i < this.doors.length; i++) if (this.shut[i]) { const h = hit(this.doors[i], ax, az, dx, dz); if (h < t) t = h; }
    return len * t;
  }
  sees(ax, az, bx, bz) { return this.ray(ax, az, bx, bz) >= Math.hypot(bx - ax, bz - az) - 1e-6; }

  // --- 道さがし
  raster(r) { const g = new Uint8Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = OX + (i + 0.5) * CELL, z = OZ + (j + 0.5) * CELL; let ok = 1; for (const s of this.near(x, z)) if (gap(s, x, z) < r - 0.04) { ok = 0; break; } if (z > BOUNDS.z1 - 0.3 && Math.abs(x) > 1.6) ok = 0; g[j * NX + i] = ok; } return g; }
  cell(x, z) { return clamp(Math.floor((z - OZ) / CELL), 0, NZ - 1) * NX + clamp(Math.floor((x - OX) / CELL), 0, NX - 1); }
  at(c) { return [OX + ((c % NX) + 0.5) * CELL, OZ + (Math.floor(c / NX) + 0.5) * CELL]; }
  /** いちばん近い、歩ける升。 */
  open(x, z, kind) { const g = this.free[kind], c = this.cell(x, z); if (g[c]) return c; const ci = c % NX, cj = Math.floor(c / NX); let best = c, d = 1e9; for (let j = Math.max(0, cj - 4); j <= Math.min(NZ - 1, cj + 4); j++) for (let i = Math.max(0, ci - 4); i <= Math.min(NX - 1, ci + 4); i++) if (g[j * NX + i]) { const [px, pz] = this.at(j * NX + i), e = Math.hypot(px - x, pz - z); if (e < d) { d = e; best = j * NX + i; } } return best; }
  /**
   * 目的地からの道のりを、全部の升について求める。近い目的地どうしは使い回す。
   * @param {'guest'|'keeper'} kind 体の大きさ。keeper はすきまを通れない
   */
  field(x, z, kind) {
    const start = this.open(x, z, kind), key = `${kind}${start}:${this.shut.map(Number).join('')}${this.gateOpen ? 1 : 0}`, old = this.fields.get(key); if (old) return old;
    // 道のりは 5cm 刻みの整数で数え、近い順に升を広げる(順番待ちの箱を使うので、並べかえが要らない)
    const g = this.free[kind], N = NX * NZ, W = new Int32Array(N).fill(BIG), cost = (kind === 'keeper' ? 7 : 2) * 10, wallRow = Math.floor((BOUNDS.z1 - 0.2 - OZ) / CELL), ring = Array.from({ length: 128 }, () => []); W[start] = 0; ring[0].push(start);
    for (let d = 0, left = 1; left > 0; d++) {
      const box = ring[d & 127];
      for (let b = 0; b < box.length; b++) {
        const c = box[b]; left--; if (W[c] !== d) continue; const ci = c % NX, cj = (c / NX) | 0;
        for (let k = 0; k < 8; k++) {
          const i = ci + DI[k], j = cj + DJ[k]; if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const n = j * NX + i;
          if (!g[n] || (j > wallRow && !this.gateOpen)) continue; if (k > 3 && (!g[cj * NX + i] || !g[j * NX + ci])) continue;
          const dc = this.doorCell[n], e = d + (k > 3 ? 14 : 10) + (dc >= 0 && this.shut[dc] ? cost : 0); if (e < W[n]) { W[n] = e; ring[e & 127].push(n); left++; }
        }
      }
      box.length = 0;
    }
    const D = new Float32Array(N); for (let c = 0; c < N; c++) D[c] = W[c] === BIG ? 1e9 : W[c] * 0.05;
    this.fields.set(key, D); if (this.fields.size > 260) this.fields.delete(this.fields.keys().next().value);
    return D;
  }
  /** 目的地までの道のり(m)。着けなければ 1e9 に近い値。 */
  way(ax, az, bx, bz, kind) { return this.field(Math.round(bx - 0.5) + 0.5, Math.round(bz - 0.5) + 0.5, kind)[this.open(ax, az, kind)]; } // 動く相手のために、1m 刻みで使い回す
  /** 自分からの道のり D をさかのぼって、目的地 (x,z) へ行くときに最初に通る、far メートル先の場所。 */
  first(D, x, z, kind, far = 2) { let c = this.open(x, z, kind); if (D[c] > 1e8) return null; for (let k = 0; k < 200 && D[c] > far; k++) { const ci = c % NX, cj = (c / NX) | 0; let best = c; for (let n = 0; n < 8; n++) { const i = ci + DI[n], j = cj + DJ[n]; if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const m = j * NX + i; if (D[m] < D[best]) best = m; } if (best === c) break; c = best; } return this.at(c); }
  /** 半径ぶんの余裕をもって、まっすぐ歩けるか。 */
  clear(ax, az, bx, bz, kind) { const g = this.free[kind], d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.2); for (let i = 1; i <= n; i++) if (!g[this.cell(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)]) return false; return true; }
  /** 目的地へ向かう、今の一歩の向き。着いていれば null。 */
  toward(ax, az, bx, bz, kind, near = 0.25) {
    if (Math.hypot(bx - ax, bz - az) < near) return null;
    const D = this.field(bx, bz, kind); let c = this.open(ax, az, kind); if (D[c] > 1e8) return null;
    if (D[c] < 4 && this.clear(ax, az, bx, bz, kind)) return [bx - ax, bz - az];
    let aim = this.at(c);
    for (let k = 0; k < 9; k++) { const ci = c % NX, cj = (c / NX) | 0; let best = c; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const n = j * NX + i; if (D[n] < D[best] && (!di || !dj || (D[cj * NX + i] < 1e8 && D[j * NX + ci] < 1e8))) best = n; } if (best === c) break; c = best; const p = this.at(c); if (k > 0 && !this.clear(ax, az, p[0], p[1], kind)) break; aim = p; }
    const dx = aim[0] - ax, dz = aim[1] - az; return Math.hypot(dx, dz) < 1e-3 ? [bx - ax, bz - az] : [dx, dz];
  }
}
