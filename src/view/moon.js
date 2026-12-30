/**
 * 月明かりの下ごしらえ。床を細かい升に分け、月の光が窓や壁のすきまを通って届くかを一度だけ計算する。
 * 高さのある所(壁・人)は、同じ光の筋が床に着く場所の値を使う。だから人が窓の明かりに入ると、体にも光が当たる。
 */
import * as THREE from 'three';
import { BOUNDS, DOOR_H, GAP_H, ROOMS, SOLIDS, WALL_H, WALLS, WIN } from '../game/map.js';

/** 月の光が進む向き(水平)と、1m 進む間に下がる高さ。 */
export const MOON = { dx: 0.62, dz: -0.785, drop: 0.86 };
const PAD = 4, STEP = 0.125, X0 = BOUNDS.x0 - PAD, Z0 = BOUNDS.z0 - PAD, W = Math.round((BOUNDS.x1 - BOUNDS.x0 + PAD * 2) / STEP), H = Math.round((BOUNDS.z1 - BOUNDS.z0 + PAD * 2) / STEP);
export const GROUND = { x: X0, z: Z0, w: W * STEP, h: H * STEP };

/** R: 月明かり、G: 物のきわの暗さ、B: 屋根の下か。 */
export function bakeGround() {
  const top = new Float32Array(W * H), hole = new Int8Array(W * H).fill(-1), low = new Uint8Array(W * H), roof = new Uint8Array(W * H), holes = [];
  const each = (x0, z0, x1, z1, f) => { for (let j = Math.max(0, Math.floor((z0 - Z0) / STEP)); j < Math.min(H, Math.ceil((z1 - Z0) / STEP)); j++) for (let i = Math.max(0, Math.floor((x0 - X0) / STEP)); i < Math.min(W, Math.ceil((x1 - X0) / STEP)); i++) f(j * W + i, X0 + (i + 0.5) * STEP, Z0 + (j + 0.5) * STEP); };
  for (const r of ROOMS) if (!r.out) each(...r.rect, (c) => { roof[c] = 1; });
  for (const s of SOLIDS) { const r = s.r; each(r ? s.x - r : s.x0, r ? s.z - r : s.z0, r ? s.x + r : s.x1, r ? s.z + r : s.z1, (c, x, z) => { if (r && Math.hypot(x - s.x, z - s.z) > r) return; low[c] = 1; const h = s.kind === 'tree' ? 0 : s.kind === 'planter' ? 1.2 : s.h; top[c] = Math.max(top[c], h); }); }
  for (const t of SOLIDS.filter((s) => s.kind === 'tree')) each(t.x - 1.7, t.z - 1.7, t.x + 1.7, t.z + 1.7, (c, x, z) => { const d = Math.hypot(x - t.x, z - t.z), n = Math.sin(x * 7.1 + z * 3.3) * Math.sin(z * 6.3 - x * 2.1); if (d < 1.35 + n * 0.35 && n > -0.55) top[c] = Math.max(top[c], 4.2); });
  for (const w of WALLS) for (const [list, kind] of [[w.holes, 'h'], [w.wins, 'w']]) for (const o of list) { const at = kind === 'h' ? o.at : o, half = (kind === 'h' ? o.w : WIN.w) / 2, id = holes.push(kind === 'h' ? { y0: 0, y1: o.kind === 'gap' ? GAP_H : DOOR_H } : { y0: WIN.sill, y1: WIN.top, at, run: w.run }) - 1; each(...(w.run === 'x' ? [at - half, w.at - 0.2, at + half, w.at + 0.2] : [w.at - 0.2, at - half, w.at + 0.2, at + half]), (c) => { hole[c] = id; top[c] = WALL_H + 0.9; }); }
  // 家の屋根。家の外から来る光は、壁の上も越えられない
  for (let c = 0; c < W * H; c++) if (top[c] >= WALL_H) top[c] = WALL_H + 0.9;
  const lit = new Float32Array(W * H), back = [-MOON.dx, -MOON.dz], ds = STEP * 0.9, reach = Math.ceil((WALL_H + 1) / MOON.drop / ds);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let sum = 0;
    for (let q = 0; q < 2; q++) {
      const px = i + 0.25 + q * 0.5, pz = j + 0.75 - q * 0.5; let ok = 1;
      for (let s = 1; s < reach; s++) {
        const u = px + (back[0] * ds * s) / STEP, v = pz + (back[1] * ds * s) / STEP, a = u | 0, b = v | 0; if (a < 0 || b < 0 || a >= W || b >= H) break; const c = b * W + a, y = s * ds * MOON.drop;
        if (roof[c] && y > WALL_H) { ok = 0; break; }
        if (top[c] <= y) continue;
        const h = hole[c]; if (h < 0) { ok = 0; break; } const o = holes[h]; if (y < o.y0 || y > o.y1) { ok = 0; break; }
        if (o.run) { const t = (o.run === 'x' ? X0 + u * STEP : Z0 + v * STEP) - o.at, m = Math.abs(t); if (m < 0.05 || m > 0.7 || Math.abs(((y - o.y0) % 0.9) - 0.45) > 0.415) { ok = 0; break; } } // 窓の桟
      }
      sum += ok;
    }
    lit[j * W + i] = sum / 2;
  }
  // 物のきわを暗くする: 物のある升をぼかす
  const blur = (src, r) => { const t = new Float32Array(W * H), o = new Float32Array(W * H), k = 1 / (2 * r + 1); for (let j = 0; j < H; j++) { let s = 0; for (let i = -r; i <= r; i++) s += src[j * W + Math.max(0, i)]; for (let i = 0; i < W; i++) { t[j * W + i] = s * k; s += src[j * W + Math.min(W - 1, i + r + 1)] - src[j * W + Math.max(0, i - r)]; } } for (let i = 0; i < W; i++) { let s = 0; for (let j = -r; j <= r; j++) s += t[Math.max(0, j) * W + i]; for (let j = 0; j < H; j++) { o[j * W + i] = s * k; s += t[Math.min(H - 1, j + r + 1) * W + i] - t[Math.max(0, j - r) * W + i]; } } return o; };
  const a1 = blur(blur(Float32Array.from(low), 3), 2), a2 = blur(Float32Array.from(low), 9), in1 = blur(Float32Array.from(roof), 2), px = new Uint8Array(W * H * 4);
  for (let c = 0; c < W * H; c++) { px[c * 4] = lit[c] * 255; px[c * 4 + 1] = 255 * Math.max(0.12, 1 - Math.min(1, a1[c] * 1.05) * 0.62 - Math.min(1, a2[c]) * 0.38); px[c * 4 + 2] = in1[c] * 255; px[c * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
