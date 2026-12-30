/**
 * コンピューターの額主と仲間の頭。見える・聞こえるものだけを手がかりに、人と同じ入力を返す。
 * 描画は使わない。人の代わりに試合を最後まで進める試験にも、同じものを使う。
 */
import { BRAZIERS, FOUNTAIN, FRAMES, GATE, HEARTH, HIDES, ROOMS, STANDS } from './map.js';
import { FREE } from './states.js';
import { frontOf, noiseOf, sightOf } from './actor.js';
import { wrap } from './space.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), still = () => ({ mx: 0, mz: 0 });
const go = (me, p, w, kind, near) => { const d = w.space.toward(me.x, me.z, p.x, p.z, kind, near); if (!d) return still(); const l = Math.hypot(d[0], d[1]) || 1; return { mx: d[0] / l, mz: d[1] / l }; };

export class KeeperBrain {
  /** @param {object} level CONFIG.levels のどれか */
  constructor(level) { this.lv = level; this.mode = 'patrol'; this.goal = null; this.target = ''; this.notice = new Map(); this.last = null; this.wait = 0; this.known = null; this.checked = new Set(); this.idle = 0; this.stuck = 0; }
  think(dt, k, w) {
    const lv = this.lv, now = w.now, c = w.cfg.keeper; k.pace = lv.speed; let inp = still(), seen = null;
    for (const g of w.guests) {
      const d = dist(g, k), r = sightOf(g, w.round) * lv.see, off = Math.abs(wrap(Math.atan2(g.x - k.x, g.z - k.z) - k.yaw)), ok = r > 0 && d < r && (off < 1.05 || d < 2.2) && w.space.sees(k.x, k.z, g.x, g.z), n = Math.max(0, Math.min(lv.wait + 0.3, (this.notice.get(g.id) ?? 0) + (ok ? dt * (d < 5 ? 2 : 1) : -dt * 0.7))); this.notice.set(g.id, n);
      if (ok && (n >= lv.wait || this.target === g.id) && (!seen || d - (g.id === this.target ? 2.5 : 0) < seen.d)) seen = { g, d, off };
    }
    if (seen) { this.mode = 'chase'; this.target = seen.g.id; this.last = { x: seen.g.x, z: seen.g.z, vx: Math.sin(seen.g.yaw) * seen.g.speed, vz: Math.cos(seen.g.yaw) * seen.g.speed, t: now, ink: seen.g.st === 'i' }; }
    this.listenFor(w, k, now);
    if (this.mode === 'chase') {
      const L = this.last, age = (now - L.t) / 1000;
      if (seen) { const lead = Math.min(0.5, seen.d / 8), p = { x: L.x + L.vx * lead, z: L.z + L.vz * lead }; w.space.slide(p, 0.3); inp = go(k, seen.d < 3 ? seen.g : p, w, 'keeper', 0.1); if (this.inReach(k, seen, w, lv) && seen.off < 0.6 && now > this.wait && now > k.rest) { const e = (w.rnd() - 0.5) * 2 * lv.err; k.yaw = wrap(k.yaw + e); inp.act = true; this.wait = now + 500; } else if (seen.g.flame && seen.d > 3 && seen.d < c.blow.range - 1 && now > k.blowAt && seen.off < 0.3 && w.rnd() < dt * 1.2) inp.blow = true; } else if (age < lv.memory * (L.ink ? 1.5 : 1)) {
        const p = { x: L.x + L.vx * Math.min(1.2, age), z: L.z + L.vz * Math.min(1.2, age) }; w.space.slide(p, 0.5); if (dist(p, k) < 1 || (this.goal && this.goal.near === L.t)) { if (this.goal?.near !== L.t || dist(this.goal, k) < 1.2) this.goal = { ...this.around(p, 6, w), near: L.t }; inp = go(k, this.goal, w, 'keeper', 0.6); this.peekHides(k, w, inp, p); } else inp = go(k, p, w, 'keeper', 0.5);
      } else { this.mode = 'patrol'; this.goal = null; this.target = ''; if (now > k.listenAt && w.rnd() < 0.7) inp.listen = true; }
    }
    if (this.mode === 'patrol') {
      if (this.known && now - this.known.t < 9000) { this.goal = { x: this.known.x, z: this.known.z, from: 'noise' }; this.known = null; }
      if (!this.goal || dist(this.goal, k) < (this.goal.from === 'noise' ? 1.5 : 2.4) || (this.until && now > this.until)) { this.goal = this.pick(k, w); this.until = now + 26000; if (now > k.listenAt && w.rnd() < 0.35) inp.listen = true; }
      if (!inp.listen) { inp = go(k, this.goal, w, 'keeper', 0.6); this.peekHides(k, w, inp, k, 0.35); }
    }
    if (inp.mx || inp.mz) { const moved = this.px === undefined ? 1 : Math.hypot(k.x - this.px, k.z - this.pz); this.stuck = moved < 0.01 && !k.job && now > k.rest ? this.stuck + dt : 0; if (this.stuck > 1.2) { this.stuck = 0; this.goal = null; if (this.mode === 'chase') this.last.t -= 2000; } } this.px = k.x; this.pz = k.z;
    return inp;
  }
  /** 手をのばし終えるころに、届きそうか。 */
  inReach(k, s, w, lv) { const c = w.cfg.keeper, t = c.grab, g = s.g, a = Math.atan2(g.x - k.x, g.z - k.z), px = g.x + Math.sin(g.yaw) * g.speed * t, pz = g.z + Math.cos(g.yaw) * g.speed * t, q = { x: k.x + Math.sin(a) * c.lunge, z: k.z + Math.cos(a) * c.lunge }; return Math.min(Math.hypot(px - q.x, pz - q.z), s.d < 1.2 ? 0 : 9) < c.reach + w.cfg.guest.r + lv.aim; }
  /** 音のしたほう。はっきりした場所は分からない。 */
  listenFor(w, k, now) { let best = null; for (const g of w.guests) { const n = (now < k.hearTo ? k.hears(g, now) : noiseOf(g, w.cfg.keeper)) * this.lv.hear, d = dist(g, k); if (n && d < n && (!best || d < best.d)) best = { d, g }; } if (best && this.mode !== 'chase' && (!this.known || now - this.known.t > 900)) { const e = 0.12 * best.d + 0.5, p = { x: best.g.x + (w.rnd() - 0.5) * 2 * e, z: best.g.z + (w.rnd() - 0.5) * 2 * e }; w.space.slide(p, 0.5); this.known = { ...p, t: now }; } }
  /** 館のざわめき(灯がともった、呼びもどされた)に気づく。 */
  hint(x, z, now) { if (this.mode !== 'chase') this.known = { x, z, t: now }; }
  around(p, r, w) { const free = w.space.free.keeper; for (let i = 0; i < 12; i++) { const a = w.rnd() * 7, d = 2 + w.rnd() * r, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (free[w.space.cell(x, z)] && w.space.way(x, z, p.x, p.z, 'keeper') < r * 1.8) return { x, z }; } return p; }
  /** 近くの隠れ場所を、ときどき開けてみる。 */
  peekHides(k, w, inp, p, odds = 1) { if (k.offer?.k !== 's') return; const key = `${k.offer.i}:${Math.floor(w.now / 12000)}`; if (this.checked.has(key)) return; this.checked.add(key); if (this.checked.size > 60) this.checked.clear(); if (w.rnd() < this.lv.check * odds) { inp.use = true; inp.mx = inp.mz = 0; } }
  /** 見回る先を選ぶ。まだの燭台、門、額のまわり。 */
  pick(k, w) {
    const r = w.round, list = []; if (r.called) { for (const b of BRAZIERS) list.push({ x: b.x, z: b.z - 1.5, w: 3 }); list.push({ x: GATE.x, z: 37, w: 2 }); }
    for (const i of r.stands) if (!r.full(i)) list.push({ ...STANDS[i], w: (r.called ? 0.4 : 1) + r.candles(i) * 0.35 }); list.push({ ...HEARTH, w: 0.5 }); for (const g of w.guests) if (g.st === 'p') list.push({ ...frontOf(FRAMES[g.frame], 3), w: 0.5 });
    if (w.alone) for (const o of ROOMS) list.push({ x: (o.rect[0] + o.rect[2]) / 2, z: (o.rect[1] + o.rect[3]) / 2, w: 0.7 }); // 一人きりの相手には、館じゅうをゆっくり見回る
    let sum = 0; for (const p of list) { const d = dist(p, k); p.w *= d < 6 ? 0.05 : 1 + 8 / d; sum += p.w; } let t = w.rnd() * sum; for (const p of list) if ((t -= p.w) <= 0) { const q = { x: p.x, z: p.z }; w.space.slide(q, 0.5); return q; } return { x: 0, z: 2 };
  }
}

export class MateBrain {
  /** @param {object} cfg CONFIG.mate */
  constructor(cfg, seat = 0) { this.c = cfg; this.seat = seat; this.mode = 'work'; this.aware = 0; this.until = 0; this.goal = null; this.pickAt = 0; this.stand = -1; this.lost = 0; this.hideFrom = 0; this.shutAt = 0; this.stuck = 0; this.jink = 0; this.inframe = 0; }
  think(dt, g, w) {
    const now = w.now, k = w.keeper; if (g.st === 'p') { this.mode = 'work'; const i = {}; if (w.alone && !g.job && g.offer) i.act = true; if ((this.inframe += dt) > 4) { this.inframe = 0; i.peek = 1; } return { ...still(), ...i }; }
    if (!FREE.has(g.st)) return still();
    const d = k ? dist(k, g) : 99, sees = k && d < 26 && w.space.sees(g.x, g.z, k.x, k.z), way = k && d < 24 ? w.space.way(g.x, g.z, k.x, k.z, 'guest') : 99, spied = w.guests.some((o) => o.st === 'p' && o.act?.[0] === 'y');
    const sense = k && k.act !== 'z' && ((sees && d < 16) || (g.flame && g.fear > 0.25) || d < 6 || (spied && d < 14)); this.aware = Math.max(0, Math.min(1.5, this.aware + (sense ? dt : -dt * 0.5)));
    const facing = k && Math.abs(wrap(Math.atan2(g.x - k.x, g.z - k.z) - k.yaw)) < 1.1, risk = this.aware > this.c.wait && k && (way < this.c.close || (sees && (d < 7 || (facing && d < this.c.notice + 3)))); // 背を向けて遠ざかる額主からは、逃げない
    if (g.hidden) { this.lost += dt; if ((way > 13 && this.lost > 2) || this.lost > 9) return { ...still(), act: true }; return still(); }
    if (risk && this.mode !== 'flee') { this.mode = 'flee'; this.until = now + 2500; this.goal = null; this.pickAt = 0; this.lost = 0; }
    if (this.mode === 'flee') { this.lost = sees ? 0 : this.lost + dt; if (now > this.until && (way > 16 || (this.lost > 2.4 && way > 8))) { this.mode = 'work'; this.goal = null; } else return this.flee(dt, g, w, way, sees, d); }
    return this.unstick(dt, g, w, this.work(dt, g, w, k));
  }
  /** 逃げる: 額主より先に着ける、遠い場所へ。すきま・扉・隠れ場所を使う。 */
  flee(dt, g, w, way, sees, d) {
    const now = w.now, k = w.keeper, s = w.space;
    if (!sees && this.lost > 0.9 && way > 7 && now > this.hideFrom) { const h = HIDES.find((x) => dist(frontOf(x, 0.95), g) < 4 && !w.guests.some((o) => o.act === `h${x.i}`)); if (h) { if (g.offer?.k === 'h' && !g.job) { this.lost = 0; this.hideFrom = now + 25000; return { ...still(), act: true }; } if (g.job?.k === 'h') return still(); return { ...go(g, frontOf(h, 0.95), w, 'guest', 0.2), run: true }; } }
    if (g.offer?.k === 'd' && !g.offer.open && d > 2.6 && d < 9 && now > this.shutAt && (k.x - g.x) * Math.sin(g.yaw) + (k.z - g.z) * Math.cos(g.yaw) < 0) { this.shutAt = now + 5000; if (w.rnd() < 0.65) return { ...still(), act: true }; } if (g.job?.k === 'd') return still();
    if (now > this.pickAt || !this.goal || dist(this.goal, g) < 1.5) {
      this.pickAt = now + 900; const K = s.field(k.x, k.z, 'keeper'), G = s.field(g.x, g.z, 'guest'), free = s.free.keeper; let best = null, bs = -1e9;
      for (let i = 0; i < 70; i++) { const a = w.rnd() * 6.2832, r = 5 + w.rnd() * 20, x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r, c = s.cell(x, z); if (x < -21.5 || x > 21.5 || z < -13.5 || z > 41 || !free[c] || G[c] > 34) continue; const q = s.first(G, x, z, 'guest'); if (!q) continue; const turn = Math.hypot(q[0] - k.x, q[1] - k.z) - d; const v = Math.min(14, K[c] - G[c] * 1.05) + Math.min(24, K[c]) * 0.25 + turn * 2.2 + (this.goal && Math.hypot(this.goal.x - x, this.goal.z - z) < 4 ? 2 : 0); if (v > bs) { bs = v; best = { x, z }; } }
      if (best) this.goal = best;
    }
    if (!this.goal) return { ...still(), run: true }; const m = go(g, this.goal, w, 'guest', 0.4); return this.unstick(dt, g, w, { ...m, run: true });
  }
  /** 引っかかったら、少し横へずれる。 */
  unstick(dt, g, w, inp) { if (inp.mx || inp.mz) { this.stuck = g.speed < 0.3 ? this.stuck + dt : 0; if (this.stuck > 0.7) { this.stuck = 0; this.jink = 0.45; this.goal = null; this.ja = w.rnd() * 6.28; } } if (this.jink > 0) { this.jink -= dt; return { ...inp, mx: Math.sin(this.ja), mz: Math.cos(this.ja) }; } return inp; }
  /** 額主のほうへ向かう道になりそうなら、別の部屋を通って回り道する。道がなければ、少し待つ。 */
  route(g, p, w, k, near) {
    const now = w.now; if (!k || this.aware < 0.08 || w.space.way(g.x, g.z, k.x, k.z, 'guest') > 17) { this.via = null; return go(g, p, w, 'guest', near); }
    if (this.via && now < this.via.t && dist(this.via, g) > 2 && this.via.for === p.x) return go(g, this.via, w, 'guest', 1.5);
    const kx = (k.x - g.x) / (dist(k, g) || 1), kz = (k.z - g.z) / (dist(k, g) || 1), bad = (q) => { const m = go(g, q, w, 'guest', 0.3); return m.mx * kx + m.mz * kz > 0.3; }; if (dist(p, g) < dist(k, g) * 0.6 || !bad(p)) { this.via = null; return go(g, p, w, 'guest', near); }
    let best = null, bs = 1e9; for (const o of ROOMS) { const c = { x: (o.rect[0] + o.rect[2]) / 2, z: (o.rect[1] + o.rect[3]) / 2 }; w.space.slide(c, 0.3); if (dist(c, k) < 8 || dist(c, g) < 2.5) continue; const s = w.space.way(g.x, g.z, c.x, c.z, 'guest') + w.space.way(c.x, c.z, p.x, p.z, 'guest'); if (s < bs && s < 75 && !bad(c)) { bs = s; best = c; } }
    if (!best) return still(); this.via = { ...best, t: now + 7000, for: p.x }; return go(g, best, w, 'guest', 1.5);
  }
  /** ふだんの仕事: 助ける → 火をもらう → ともす → 門へ。 */
  work(dt, g, w, k) {
    const r = w.round, now = w.now, mates = w.guests.filter((o) => o.id !== g.id), walk = (p, near, quick) => ({ ...this.route(g, p, w, k, near), run: !!quick && !g.flame && dist(p, g) > 7 && !(k && dist(k, g) < 18) }), waysTo = (p) => w.space.way(g.x, g.z, p.x, p.z, 'guest'); if (g.job) return still();
    const lost = mates.filter((o) => o.st === 'p').map((o) => ({ o, p: frontOf(FRAMES[o.frame], 0.9) })).filter((x) => !(k && dist(k, x.p) < 7) && x.o.dry > 6).sort((a, b) => waysTo(a.p) - waysTo(b.p))[0]; let save = null;
    if (lost) { const mine = waysTo(lost.p) - (g.flame ? 14 : 0), better = mates.filter((o) => FREE.has(o.st) && w.space.way(o.x, o.z, lost.p.x, lost.p.z, 'guest') - (o.flame ? 14 : 0) < mine - 1).length; if (better === 0 || (lost.o.dry < 45 && better < 2)) save = lost; }
    if (w.space.gateOpen && !save) return walk({ x: 0, z: GATE.z + 1.5 }, 0.2, true);
    if (save && g.flame) { if (g.offer?.k === 'r' && g.offer.ok) return { ...still(), act: true }; return walk(save.p, 0.25); }
    if (!save) {
      if (g.st === 'i') { const by = mates.find((o) => o.st === 'o' && dist(o, g) < 3 && o.speed > 0.3); if (by && (this.halt ?? 0) < 5) { this.halt = (this.halt ?? 0) + dt; return still(); } this.halt = Math.max(0, (this.halt ?? 0) - dt * 0.2); if (g.offer?.k === 'w') return { ...still(), act: true }; if (waysTo(FOUNTAIN) < 18 && !(k && dist(k, FOUNTAIN) < 12)) return walk(frontOf({ ...FOUNTAIN, fx: (g.x - FOUNTAIN.x) / (dist(g, FOUNTAIN) || 1), fz: (g.z - FOUNTAIN.z) / (dist(g, FOUNTAIN) || 1) }, 2.9), 0.3, true); }
      else { const ink = mates.find((o) => o.st === 'i' && dist(o, g) < 7); if (ink) { if (g.offer?.k === 'f') return { ...still(), act: true }; if ((this.nurse ?? 0) < 6) { this.nurse = (this.nurse ?? 0) + dt; return walk(ink, 1.1); } } else this.nurse = Math.max(0, (this.nurse ?? 0) - dt * 0.3); }
    }
    if (!g.flame) { const src = [HEARTH, ...r.stands.filter((i) => r.candles(i)).map((i) => STANDS[i]), ...BRAZIERS.filter((_, i) => r.bowl(i)), ...mates.filter((o) => o.flame && FREE.has(o.st))].map((p) => ({ p, d: waysTo(p) })).sort((a, b) => a.d - b.d)[0].p; return walk(src, 1.3, true); }
    if (r.called) { const b = [0, 1].filter((i) => !r.bowl(i)).sort((p, q) => this.crowd(w, g, BRAZIERS[p]) - this.crowd(w, g, BRAZIERS[q]) || (this.seat % 2 ? q - p : p - q))[0]; if (b === undefined) return walk({ x: 0, z: 40 }, 0.6); if (g.offer?.k === 'b' && g.offer.ok) return { ...still(), act: true }; return walk({ x: BRAZIERS[b].x, z: BRAZIERS[b].z - 0.9 }, 0.35); }
    if (this.stand < 0 || r.full(this.stand) || now > (this.review ?? 0)) { this.review = now + 7000; let best = -1, bs = 1e9; for (const i of r.stands) { if (r.full(i)) continue; const s = waysTo(STANDS[i]) + this.taken(w, g, i) * 11 - r.candles(i) * 2.5 - (i === this.stand ? 6 : 0) + (k && this.aware > 0.3 && dist(k, STANDS[i]) < 10 ? 25 : 0); if (s < bs) { bs = s; best = i; } } this.stand = best; } w.plan?.set(g.id, this.stand);
    if (this.stand < 0) return still(); if (g.offer?.k === 'c' && g.offer.ok) return { ...still(), act: true }; const s = STANDS[this.stand]; if (dist(s, g) < 1.4) return still(); return walk(s, 0.6);
  }
  /** その燭台へ向かっている人の数。手分けするために使う。 */
  taken(w, g, i) { let n = 0; for (const o of w.guests) if (o.id !== g.id && FREE.has(o.st) && (w.plan?.has(o.id) ? w.plan.get(o.id) === i : dist(o, STANDS[i]) < 4)) n++; return n; }
  crowd(w, g, p) { return w.guests.filter((o) => o.id !== g.id && FREE.has(o.st) && dist(o, p) < 4).length; }
}
