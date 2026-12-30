/** 肩ごしのカメラ。壁にめりこまず、見回していない間は進む向きへゆっくり回りこむ。額の中では、絵の目になる。 */
import * as THREE from 'three';
import { DOOR_H, FRAMES, GAP_H, WALLS } from '../game/map.js';

const ease = (k, dt) => 1 - Math.exp(-k * dt), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class Eye {
  constructor(cfg, aspect) { this.cfg = cfg; this.cam = new THREE.PerspectiveCamera(cfg.fov, aspect, 0.06, 320); this.yaw = Math.PI; this.pitch = cfg.pitch; this.at = new THREE.Vector3(); this.dist = cfg.distance; this.idle = 9; this.shake = 0; this.fresh = true; this.resize(aspect); }
  resize(aspect) { const c = this.cfg, wide = Math.tan((c.minWide * Math.PI) / 360), need = (Math.atan(wide / aspect) * 360) / Math.PI; this.base = Math.max(c.fov, Math.min(c.maxTall, need)); this.cam.fov = this.base; this.cam.aspect = aspect; this.shift = Math.min(1, aspect * 0.9); this.cam.updateProjectionMatrix(); }
  look(dx, dy) { if (!dx && !dy) return; this.idle = 0; this.yaw = wrap(this.yaw - dx * this.cfg.sensitivity); this.pitch = Math.max(-0.42, Math.min(1.0, this.pitch + dy * this.cfg.sensitivity)); }
  /** @param {{x:number,z:number,yaw:number,speed:number}} p @param {boolean} big 額主なら true @param {boolean} [auto] 進む向きへ回りこむか */
  follow(p, big, space, dt, auto = true) {
    const c = this.cfg, H = big ? c.keeperHeight : c.height, D = big ? c.keeperDistance : c.distance; this.idle += dt; if (auto && this.idle > c.idle && p.speed > 0.8) { const e = wrap(p.yaw - this.yaw); if (Math.abs(e) < 2.5) this.yaw = wrap(this.yaw + e * ease(c.swing * Math.min(1, p.speed / 3), dt)); this.pitch += (c.pitch - this.pitch) * ease(0.5, dt); }
    const jump = this.fresh || Math.hypot(this.at.x - p.x, this.at.z - p.z) > 5; if (jump) { this.at.set(p.x, H, p.z); this.fresh = false; this.dist = D; } const k = ease(16, dt); this.at.x += (p.x - this.at.x) * k; this.at.z += (p.z - this.at.z) * k; this.at.y += (H - this.at.y) * ease(8, dt);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), sp = Math.sin(this.pitch), cp = Math.cos(this.pitch), want = c.side * this.shift, room = space.ray(this.at.x, this.at.z, this.at.x - cy * (want + 0.25), this.at.z + sy * (want + 0.25), true) - 0.25, s = Math.max(0, Math.min(want, room)), ox = this.at.x - cy * s, oz = this.at.z + sy * s, far = D * cp;
    const free = Math.max(0.05, space.ray(ox, oz, ox - sy * (far + 0.3), oz - cy * (far + 0.3), true) - 0.28), t = Math.min(D, free / Math.max(0.2, cp)); this.dist = t < this.dist ? t : this.dist + (t - this.dist) * ease(4.5, dt); let x = ox - sy * cp * this.dist, z = oz - cy * cp * this.dist; for (let i = 0; i < 9 && space.inside(x, z, 0.13); i++) { this.dist *= i < 8 ? 0.7 : 0; x = ox - sy * cp * this.dist; z = oz - cy * cp * this.dist; } if (space.inside(x, z, 0.1)) { x = this.at.x; z = this.at.z; } let y = this.at.y + sp * this.dist + Math.max(0, 1 - this.dist / 1.3) * (big ? 0.5 : 0.62); if (z < 14) y = Math.min(y, 3.85); y = Math.max(0.25, y);
    // 戸口をはさんで見ているときは、扉の上の壁に頭が隠れない高さまで下げる
    for (const w of WALLS) { const X = w.run === 'x', o = X ? z : x, a = X ? oz : ox, c0 = X ? ox : oz, c1 = X ? x : z, f = Math.abs(o - a) < 1e-4 ? -1 : (w.at - a) / (o - a), cut = f > 0.02 && f < 1, k = Math.min(1, Math.max(0, f)); if (!cut && Math.abs(o - w.at) > 0.32) continue; const t2 = c0 + (c1 - c0) * k, h = w.holes.find((q) => Math.abs(t2 - q.at) < q.w / 2 + 0.05); if (!h) continue; const top = (h.kind === 'gap' ? GAP_H : DOOR_H) - 0.2; y = Math.min(y, cut ? Math.max(top - 0.35, this.at.y + (top - this.at.y) / k) : top); }
    this.high = this.high === undefined || jump ? y : this.high + (y - this.high) * ease(y < this.high ? 16 : 5, dt); y = this.high;
    this.shake = Math.max(0, this.shake - dt * 2.2); const q = this.shake * this.shake * 0.12; this.cam.position.set(x + (Math.random() - 0.5) * q, y + (Math.random() - 0.5) * q, z + (Math.random() - 0.5) * q); const down = Math.max(0, 1 - this.dist / 1.3) * 0.6; this.cam.lookAt(ox + sy * 3, this.at.y - sp * 3 - down, oz + cy * 3); this.near = this.dist < 0.9;
  }
  /** 額の中から外をのぞく。 */
  peek(i, dt, time) { const f = FRAMES[i], a = Math.atan2(f.fx, f.fz); if (this.idle < 0.1) this.off = Math.max(-0.95, Math.min(0.95, wrap(this.yaw - a))); else this.off = (this.off ?? 0) * (1 - ease(0.4, dt)); const y = a + this.off + Math.sin(time * 0.4) * 0.04; this.idle += dt; this.yaw = y; this.cam.position.set(f.x + f.fx * 0.3, 1.85, f.z + f.fz * 0.3); this.cam.lookAt(f.x + Math.sin(y) * 5, 1.35, f.z + Math.cos(y) * 5); this.at.copy(this.cam.position); this.fresh = true; this.near = false; }
  /** 決まった場所から、決まった所を見る(題の画面・動画)。 */
  still(p, q) { this.cam.position.set(...p); this.cam.lookAt(...q); this.at.set(q[0], q[1], q[2]); this.fresh = true; this.near = false; }
}
