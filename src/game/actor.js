/**
 * 絵の子(Guest)と額主(Keeper)の体。入力を受けて、動き・火・手の動作・さわられた判定を進める。
 * 人もコンピューターも同じ体を使う。描画は使わない。
 *
 * 判定の決まり: 額主が「いつ・どこからどこへ手をのばしたか」を送り、逃げる人の端末が、
 * その同じ時刻に自分がほんとうに居た場所と比べて決める(design/decisions.md)。
 */
import { BRAZIERS, DOORS, FOUNTAIN, FRAMES, GATE, HEARTH, HIDES, STANDS } from './map.js';
import { FREE, grabPath, packGuest, packKeeper } from './states.js';
import { wrap } from './space.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), ease = (k, dt) => 1 - Math.exp(-k * dt);
export const frontOf = (f, d) => ({ x: f.x + f.fx * d, z: f.z + f.fz * d });
/** 足音が届く距離。 */
export const noiseOf = (g, c) => (g.act?.[0] === 'h' || !FREE.has(g.st) ? 0 : g.speed > 3.6 ? c.hearRun : g.speed > 2.2 ? c.hearWalk : 0);
/** 近くに灯があって、火を持っていなくても見えてしまうか。 */
export function litUp(g, round) { if (Math.hypot(g.x - HEARTH.x, g.z - HEARTH.z) < 5) return true; for (const i of round.stands) if (round.candles(i) > 1 && dist(STANDS[i], g) < 5.5) return true; return false; }
/** 額主から見える距離。暗がりで動かなければ、かなり近づかれても気づかれない。 */
export function sightOf(g, round) { if (!FREE.has(g.st) || g.act?.[0] === 'h') return 0; if (g.flame) return 24; if (litUp(g, round)) return 16; const out = g.z > 14 ? 3 : 0; return (g.speed > 3.6 ? 12 : g.speed > 2 ? 9.5 : g.speed > 0.4 ? 6.5 : 4.5) + out; }

/** のびた手が、その時刻にそこに居た人へ届いたか。 @param {{t:number,x0:number,z0:number,x1:number,z1:number}} path @param {(t:number)=>{x:number,z:number}|null} where 本人の居場所の記録 */
export function grabbed(path, where, space, c, r) {
  for (let i = 1; i <= 7; i++) { const k = i / 7, p = where(path.t + k * c.grab * 1000); if (!p) continue; const hx = path.x0 + (path.x1 - path.x0) * k, hz = path.z0 + (path.z1 - path.z0) * k; if (Math.hypot(p.x - hx, p.z - hz) <= c.reach + r && space.sees(hx, hz, p.x, p.z)) return true; }
  return false;
}

class Body {
  constructor(id, x, z, yaw = 0) { this.id = id; this.x = x; this.z = z; this.yaw = yaw; this.speed = 0; this.vx = 0; this.vz = 0; this.act = ''; this.past = []; }
  /** 望む速さに近づけて進む。 */
  walk(dt, mx, mz, speed, r, turn, space) {
    const k = ease(13, dt); this.vx += (mx * speed - this.vx) * k; this.vz += (mz * speed - this.vz) * k; const x = this.x, z = this.z, door = space.move(this, this.vx * dt, this.vz * dt, r);
    const got = dt > 0 ? Math.hypot(this.x - x, this.z - z) / dt : 0; this.speed = got < 0.08 ? 0 : Math.min(12, got);
    if (Math.hypot(mx, mz) > 0.05) this.yaw = wrap(this.yaw + wrap(Math.atan2(mx, mz) - this.yaw) * ease(turn, dt)); return door;
  }
  remember(now) { this.past.push([now, this.x, this.z]); while (this.past.length > 4 && now - this.past[0][0] > 2800) this.past.shift(); }
  /** 少し前に居た場所。 */
  where(t) { const l = this.past; if (!l.length) return null; let i = l.length - 1; while (i > 0 && l[i][0] > t) i--; const a = l[i], b = l[i + 1]; if (!b || t <= a[0]) return { x: a[1], z: a[2] }; const k = (t - a[0]) / (b[0] - a[0]); return { x: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k }; }
}

export class Guest extends Body {
  constructor(id, cfg, x, z) { super(id, x, z, 0); this.cfg = cfg; this.role = 'guest'; Object.assign(this, { st: 'o', flame: false, frame: -1, dry: cfg.guest.dry, hit: 0, times: 0, hits: 0, peek: 0, tries: 0, job: null, offer: null, puff: 0, warm: 0, cold: false, burst: 0, safe: 0, seen: 0, fear: 0, slam: 0 }); }
  pack(run) { return packGuest(run, this); }
  get hidden() { return this.job?.k === 'h' && this.job.in; }
  /** 火を消す。 */
  snuff(w, why) { if (!this.flame) return; this.flame = false; this.puff = 0; this.warm = 0; w.emit({ type: 'snuff', id: this.id, why }); }

  /** @param {{mx:number,mz:number,run?:boolean,sneak?:boolean,act?:boolean,snuff?:boolean,peek?:number}} inp @param {object} w まわりの様子(match.js が作る) */
  step(dt, inp, w) {
    const g = this.cfg.guest, now = w.now; if (this.st === 'e' || this.st === 'x') { this.speed = 0; this.act = ''; return; }
    const k = w.keeper; this.fear = k && FREE.has(this.st) ? Math.max(0, 1 - Math.max(0, dist(k, this) - 4) / (g.fear - 4)) : 0;
    this.judge(w); if (this.st === 'p') return this.inFrame(dt, inp, w);
    const m = Math.hypot(inp.mx, inp.mz), move = m > 0.05 && !this.hidden; let mx = inp.mx, mz = inp.mz; if (m > 1) { mx /= m; mz /= m; }
    if (this.job && this.job.k !== 'h' && m > 0.3) this.job = null;
    if (this.hidden) { this.speed = 0; this.offer = { k: 'out', ok: true }; if (inp.act || m > 0.6) this.leaveHide(); this.act = `h${this.job ? this.job.i : ''}`; if (!this.job) this.act = ''; this.remember(now); return; }
    // 進む。走ると火が消える
    const run = inp.run && m > 0.5, boost = now < this.burst; let v = boost ? g.burst : run ? g.run : inp.sneak ? g.sneak : g.walk; if (this.st === 'i' && !boost) v *= 0.96; if (this.job) v = 0;
    const len = Math.min(1, m), bump = this.walk(dt, move ? mx / Math.max(len, 1e-6) * (len > 0.05 ? 1 : 0) : 0, move ? mz / Math.max(len, 1e-6) * (len > 0.05 ? 1 : 0) : 0, v, g.r, g.turn, w.space);
    this.part(dt, w);
    this.puff = Math.max(0, Math.min(g.puff, this.puff + (this.speed > 3.6 ? dt : -g.puffBack * dt))); if (this.flame && this.puff >= g.puff) this.snuff(w, 'run'); if (inp.snuff && this.flame) { this.snuff(w, 'self'); this.cold = true; }
    if (bump >= 0) { this.slam += dt; if (this.slam > g.open) { this.slam = 0; w.round.door(bump, '0', now); w.emit({ type: 'door', i: bump, open: true, by: this.id }); } } else this.slam = 0;
    this.kindle(dt, w); this.offer = this.look(w);
    if (inp.act && this.offer?.ok && !this.job) this.begin(this.offer, w); else if (inp.act && this.job && this.job.k !== 'h') this.job = null;
    this.work(dt, w); this.act = this.job ? (this.job.k === 'c' ? `c${this.job.i}_${this.job.j}` : `${this.job.k}${this.job.i ?? ''}`) : '';
    if (w.space.gateOpen && this.z > GATE.z + 0.5) { this.st = 'e'; this.flame = false; this.job = null; w.round.claim(`e_${this.id}`, this.id, now); w.emit({ type: 'escape', id: this.id }); }
    this.remember(now);
  }
  /** 仲間と重なったら、自分のほうが少しよける。相手の体は動かさない。 */
  part(dt, w) { let px = 0, pz = 0; for (const o of w.guests) { if (o.id === this.id || !FREE.has(o.st) || o.act?.[0] === 'h') continue; let dx = this.x - o.x, dz = this.z - o.z; const d = Math.hypot(dx, dz); if (d > 0.52) continue; if (d < 0.02) { const a = this.id < o.id ? 1 : -1; dx = a; dz = 0.3 * a; } const l = Math.hypot(dx, dz), k = (0.52 - d) / l; px += dx * k; pz += dz * k; } if (px || pz) { const k = Math.min(1, dt * 7); w.space.move(this, px * k, pz * k, this.cfg.guest.r); } }
  /** 火のもとのそばで、火をもらう。 */
  kindle(dt, w) {
    const g = this.cfg.guest; let src = false; if (dist(HEARTH, this) < g.fireReach) src = true;
    for (const i of w.round.stands) if (w.round.candles(i) && dist(STANDS[i], this) < g.fireReach) src = true;
    BRAZIERS.forEach((b, i) => { if (w.round.bowl(i) && dist(b, this) < g.fireReach + 0.3) src = true; });
    if (!src) for (const o of w.guests) if (o.id !== this.id && o.flame && FREE.has(o.st) && dist(o, this) < g.friendReach) src = o;
    if (!src) { this.cold = false; this.warm = Math.max(0, this.warm - dt); return; }
    if (this.flame || this.cold || this.speed > 3.6) return; this.warm += dt; if (this.warm >= g.fireTime) { this.flame = true; this.warm = 0; this.puff = 0; w.emit({ type: 'kindle', id: this.id, from: src === true ? '' : src.id }); }
  }
  /** 今ここでできること。ok でなければ、足りないものを説明するだけ。 */
  look(w) {
    const g = this.cfg.guest, near = (p, r) => dist(p, this) < r, r = w.round;
    for (const o of w.guests) if (o.st === 'p' && near(frontOf(FRAMES[o.frame], 0.9), 1.5)) return { k: 'r', i: o.frame, ok: this.flame, need: 'fire' };
    for (const i of r.stands) if (!r.full(i) && near(STANDS[i], 1.6)) { const busy = new Set(w.guests.filter((o) => o.id !== this.id && o.act?.startsWith(`c${i}_`)).map((o) => Number(o.act.slice(3)))); let j = -1; for (let n = 0; n < r.wicks; n++) if (!r.flags.has(`l${i}_${n}`) && !busy.has(n)) { j = n; break; } return { k: 'c', i, j, ok: this.flame && j >= 0, need: this.flame ? 'busy' : 'fire' }; }
    for (const b of [0, 1]) if (!r.bowl(b) && near(BRAZIERS[b], 1.8)) return { k: 'b', i: b, ok: r.called && this.flame, need: r.called ? 'fire' : 'stands' };
    for (const o of w.guests) if (o.id !== this.id && o.st === 'i' && o.speed < 0.6 && !o.act && near(o, 1.5)) return { k: 'f', to: o.id, ok: true };
    if (this.st === 'i' && near(FOUNTAIN, FOUNTAIN.reach)) return { k: 'w', ok: true };
    for (const h of HIDES) if (near(frontOf(h, 0.95), 0.85) && !w.guests.some((o) => o.id !== this.id && o.act === `h${h.i}`)) return { k: 'h', i: h.i, ok: true };
    for (const d of DOORS) if (near(d, 1.6)) { const shut = w.space.shut[d.i]; if (shut) return { k: 'd', i: d.i, ok: true, open: true }; if (!r.jammed(d.i, w.now) && !this.inDoor(d, w)) return { k: 'd', i: d.i, ok: true, open: false }; }
    return null;
  }
  inDoor(d, w) { const inside = (p, r) => Math.abs(p.x - d.x) < (d.run === 'x' ? d.w / 2 : 0.1 + r) && Math.abs(p.z - d.z) < (d.run === 'z' ? d.w / 2 : 0.1 + r); return inside(this, 0.28) || w.guests.some((o) => o.id !== this.id && FREE.has(o.st) && inside(o, 0.28)) || (w.keeper && inside(w.keeper, 0.4)); }
  begin(o, w) {
    const g = this.cfg.guest, of = { r: g.call, c: g.candle, b: g.brazier, f: g.wipe, w: g.wash, h: g.hide, d: o.open ? g.open : g.shut }[o.k]; this.job = { ...o, t: 0, of }; this.vx = this.vz = 0;
    const at = { r: () => FRAMES[o.i], c: () => STANDS[o.i], b: () => BRAZIERS[o.i], w: () => FOUNTAIN, h: () => HIDES[o.i], d: () => DOORS[o.i], f: () => w.guests.find((x) => x.id === o.to) }[o.k]?.(); if (at) this.yaw = Math.atan2(at.x - this.x, at.z - this.z);
  }
  work(dt, w) {
    const j = this.job, r = w.round; if (!j) return; const stop = () => { this.job = null; };
    if ((j.k === 'c' || j.k === 'b' || j.k === 'r') && !this.flame) return stop();
    if (j.k === 'c' && r.flags.has(`l${j.i}_${j.j}`)) { const n = this.look(w); return n?.k === 'c' && n.ok ? this.begin(n, w) : stop(); } // 仲間が先にともした。次の1本へ
    if (j.k === 'b' && r.bowl(j.i)) return stop(); if (j.k === 'r' && !w.guests.some((o) => o.st === 'p' && o.frame === j.i)) return stop(); if (j.k === 'f') { const o = w.guests.find((x) => x.id === j.to); if (!o || o.st !== 'i' || dist(o, this) > 2) return stop(); } if (j.k === 'w' && this.st !== 'i') return stop();
    j.t += dt; if (j.t < j.of) return;
    if (j.k === 'c') { r.claim(`l${j.i}_${j.j}`, this.id, w.now); w.emit({ type: 'candle', id: this.id, i: j.i, j: j.j }); if (j.t > j.of + 3) return stop(); return; } // 印が返ってくるまで待つ
    if (j.k === 'b') { r.claim(`b${j.i}`, this.id, w.now); if (j.t > j.of + 3) stop(); return; }
    if (j.k === 'r') { for (const o of w.guests) if (o.st === 'p' && o.frame === j.i) r.claim(`r_${o.id}_${o.times}`, this.id, w.now); if (j.t > j.of + 3) stop(); return; }
    if (j.k === 'f') { const o = w.guests.find((x) => x.id === j.to); if (o) r.claim(`w_${o.id}_${o.hits}`, this.id, w.now); if (j.t > j.of + 3) stop(); return; }
    if (j.k === 'w') { this.st = 'o'; w.emit({ type: 'clean', id: this.id }); return stop(); }
    if (j.k === 'd') { r.door(j.i, j.open ? '0' : '1', w.now); w.emit({ type: 'door', i: j.i, open: j.open, by: this.id }); return stop(); }
    if (j.k === 'h' && !j.in) { j.in = true; this.snuff(w, 'hide'); const h = HIDES[j.i]; this.x = h.x; this.z = h.z; this.yaw = Math.atan2(h.fx, h.fz); this.vx = this.vz = 0; w.emit({ type: 'hide', id: this.id }); }
  }
  leaveHide() { const h = HIDES[this.job.i], p = frontOf(h, 0.95); this.x = p.x; this.z = p.z; this.job = null; }

  /** 額主の技が、自分に当たったかを決める。墨のふき取り・呼びもどしも、ここで受け取る。 */
  judge(w) {
    const r = w.round, ev = w.keeper?.ev, c = this.cfg.keeper; if (this.st === 'i' && r.flags.has(`w_${this.id}_${this.hits}`)) { this.st = 'o'; w.emit({ type: 'clean', id: this.id }); }
    if (this.st === 'p' && r.flags.has(`r_${this.id}_${this.times}`)) return this.free(w, r.flags.get(`r_${this.id}_${this.times}`).by);
    if (!ev || ev.t <= this.seen || !FREE.has(this.st)) return; const due = ev.t + (ev.k === 'g' ? c.grab * 1000 : ev.k === 'b' ? 350 : 0); if (w.now < due) return; this.seen = ev.t; if (w.now > due + 2500) return; // 古すぎる知らせは無かったことにする
    if (ev.k === 'b' && this.flame && !this.hidden) { const [x, z, a] = [ev.v[0] / 100, ev.v[1] / 100, ev.v[2] / 100], p = this.where(due) ?? this, d = Math.hypot(p.x - x, p.z - z); if (d < c.blow.range && (d < 1.2 || Math.abs(wrap(Math.atan2(p.x - x, p.z - z) - a)) < c.blow.half) && w.space.sees(x, z, p.x, p.z)) this.snuff(w, 'blow'); }
    if (ev.k === 's' && this.hidden && this.job.i === ev.v[0]) { this.leaveHide(); this.touch(ev.t, w); }
    if (ev.k === 'g' && !this.hidden && w.now > this.safe && grabbed(grabPath(ev), (t) => this.where(t), w.space, c, this.cfg.guest.r)) this.touch(ev.t, w);
  }
  /** さわられた。1回目は墨が付き、2回目は額の中へ。 */
  touch(t, w) {
    const g = this.cfg.guest; this.hit = t; this.hits++; this.job = null; this.snuff(w, 'touch');
    if (this.st === 'o') { this.st = 'i'; this.burst = w.now + g.burstTime * 1000; this.safe = w.now + g.safe * 1000; w.emit({ type: 'inked', id: this.id }); return; }
    const k = w.keeper ?? this, used = new Set(w.guests.filter((o) => o.st === 'p' && o.id !== this.id).map((o) => o.frame)), far = FRAMES.filter((f) => !used.has(f.i)).map((f) => ({ f, d: dist(f, k) })).sort((a, b) => b.d - a.d); // 額主から遠い額へ。居座りにくくする
    this.st = 'p'; this.times++; this.frame = far[Math.floor(w.rnd() * Math.min(4, far.length))].f.i; this.peek = this.frame; this.toFrame(); w.emit({ type: 'framed', id: this.id, i: this.frame });
  }
  toFrame() { const p = frontOf(FRAMES[this.frame], 0.35); this.x = p.x; this.z = p.z; this.yaw = Math.atan2(FRAMES[this.frame].fx, FRAMES[this.frame].fz); this.speed = 0; this.vx = this.vz = 0; this.past.length = 0; }
  /** 額の中。絵の具がかわいていく。ほかの絵から外をのぞける。 */
  inFrame(dt, inp, w) {
    const g = this.cfg.guest, c = this.cfg.keeper, k = w.keeper, f = FRAMES[this.frame]; this.speed = 0; this.offer = null; if (inp.peek) this.peek = (this.peek + inp.peek + FRAMES.length) % FRAMES.length;
    if (!(k && dist(k, f) < c.camp)) this.dry = Math.max(0, this.dry - dt);
    const e = FRAMES[this.peek], see = k && dist(k, e) < 15 && (k.x - e.x) * e.fx + (k.z - e.z) * e.fz > 0 && w.space.sees(e.x + e.fx * 0.4, e.z + e.fz * 0.4, k.x, k.z); this.act = see ? `y${this.peek}` : '';
    if (w.alone && this.tries < g.struggles) { this.offer = { k: 's', ok: true }; if (inp.act) this.job = this.job ? null : { k: 's', t: 0, of: g.struggle }; if (this.job) { this.job.t += dt; if (!see) this.act = 's'; if (this.job.t >= this.job.of) { this.tries++; return this.free(w, this.id); } } }
    if (this.dry <= 0) { this.st = 'x'; this.job = null; w.round.claim(`x_${this.id}`, this.id, w.now); w.emit({ type: 'dried', id: this.id }); }
  }
  free(w, by) { const p = frontOf(FRAMES[this.frame], 0.8); this.x = p.x; this.z = p.z; w.space.slide(this, this.cfg.guest.r); this.st = 'i'; this.frame = -1; this.job = null; this.act = ''; this.past.length = 0; this.seen = Math.max(this.seen, w.keeper?.ev.t ?? 0); this.safe = w.now + 4000; this.burst = w.now + 1800; w.emit({ type: 'freed', id: this.id, by }); }
}

export class Keeper extends Body {
  constructor(id, cfg, x, z) { super(id, x, z, Math.PI); this.cfg = cfg; this.role = 'keeper'; this.ev = { k: '-', t: 0, v: [0, 0, 0, 0] }; this.pace = 1; Object.assign(this, { rest: 0, restSpeed: 0, reach: null, job: null, offer: null, blowAt: 0, listenAt: 0, hearFrom: 0, hearTo: 0, sure: false }); }
  pack(run) { return packKeeper(run, this); }
  /** @param {{mx:number,mz:number,act?:boolean,blow?:boolean,listen?:boolean,use?:boolean}} inp act: つかむ / use: 扉・隠れ場所 */
  step(dt, inp, w) {
    const c = this.cfg.keeper, now = w.now; this.offer = this.look(w);
    if (now < w.round.run + this.cfg.round.headStart * 1000) { this.speed = 0; this.act = 'z'; return; } // まだ門を閉めに行っている
    if (this.reach) { // 手をのばしている間は、決めた道をまっすぐ進む
      const p = this.reach, k = Math.min(1, (now - p.t) / (c.grab * 1000)); this.x = p.x0 + (p.x1 - p.x0) * k; this.z = p.z0 + (p.z1 - p.z0) * k; this.speed = 0; this.act = 'g'; if (k >= 1) { this.reach = null; this.rest = now + 900; this.restSpeed = c.missSpeed; this.sure = false; this.grabT = p.t; } return;
    }
    if (this.grabT && !this.sure && w.guests.some((g) => g.hit === this.grabT)) { this.sure = true; this.rest = this.grabT + c.touch * 1000; this.restSpeed = c.touchSpeed; this.vx = this.vz = 0; w.emit({ type: 'caught', id: this.id }); } // 相手の端末から「さわられた」が返ってきた
    if (this.grabT && !this.sure && now > this.grabT + 1000) { this.rest = this.grabT + c.miss * 1000; this.grabT = 0; } if (this.sure && now > this.rest) { this.grabT = 0; this.sure = false; }
    let mx = inp.mx, mz = inp.mz; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    if (this.job) { this.speed = 0; this.vx = this.vz = 0; this.act = `${this.job.k}${this.job.i ?? ''}`; if (this.job.k === 's' && m > 0.5 && this.job.t > 0.25) { this.job = null; return; } this.job.t += dt; if (this.job.t >= this.job.of) this.finish(w); this.remember(now); return; }
    const resting = now < this.rest, v = resting ? this.restSpeed : c.speed * this.pace * c.few[w.round.setup.guests]; this.act = resting ? (this.sure ? 't' : 'm') : '';
    const door = this.walk(dt, mx, mz, v, c.r, c.turn, w.space); this.remember(now); if (resting) return;
    if (door >= 0 && m > 0.3) { this.start('d', door, c.door); return; }
    if (inp.use && this.offer) { this.start(this.offer.k, this.offer.i, this.offer.k === 'd' ? c.door : c.search); return; }
    if (inp.act) return this.grab(w); if (inp.blow && now > this.blowAt) { this.blowAt = now + c.blow.cool * 1000; this.rest = now + c.blow.time * 1000; this.restSpeed = 0.6; this.ev = { k: 'b', t: Math.round(now), v: [this.x * 100, this.z * 100, this.yaw * 100, 0] }; w.emit({ type: 'blow', id: this.id }); }
    if (inp.listen && now > this.listenAt) { this.listenAt = now + c.listen.cool * 1000; this.start('l', null, c.listen.time); this.ev = { k: 'l', t: Math.round(now), v: [this.x * 100, this.z * 100, 0, 0] }; }
  }
  start(k, i, of) { this.job = { k, i, t: 0, of }; const p = k === 'd' ? DOORS[i] : k === 's' ? HIDES[i] : null; if (p) this.yaw = Math.atan2(p.x - this.x, p.z - this.z); }
  finish(w) {
    const j = this.job; this.job = null; if (j.k === 'd') { w.round.door(j.i, 'j', w.now); w.emit({ type: 'door', i: j.i, open: true, by: this.id, hard: true }); }
    if (j.k === 's') { this.ev = { k: 's', t: Math.round(w.now), v: [j.i, 0, 0, 0] }; this.grabT = this.ev.t; this.rest = w.now + 600; this.restSpeed = 1; this.sure = false; w.emit({ type: 'search', i: j.i }); }
    if (j.k === 'l') { this.hearFrom = w.now; this.hearTo = w.now + this.cfg.keeper.listen.show * 1000; w.emit({ type: 'listen', id: this.id }); }
  }
  /** 手をのばす。近くに居る人のほうへ、向きを少し助ける。 */
  grab(w) {
    const c = this.cfg.keeper; let a = this.yaw, best = 0.75; for (const g of w.guests) { if (!FREE.has(g.st) || g.act?.[0] === 'h') continue; const d = dist(g, this), t = Math.atan2(g.x + Math.sin(g.yaw) * g.speed * 0.12 - this.x, g.z + Math.cos(g.yaw) * g.speed * 0.12 - this.z), off = Math.abs(wrap(t - this.yaw)); if (d < 3.4 && off < best) { best = off; a = t; } }
    this.yaw = a; const p = { x: this.x, z: this.z }; w.space.move(p, Math.sin(a) * c.lunge, Math.cos(a) * c.lunge, c.r); const t = Math.round(w.now); this.reach = { t, x0: this.x, z0: this.z, x1: p.x, z1: p.z }; this.ev = { k: 'g', t, v: [this.x * 100, this.z * 100, p.x * 100, p.z * 100] }; this.act = 'g'; w.emit({ type: 'grab', id: this.id });
  }
  look(w) { for (const d of DOORS) if (w.space.shut[d.i] && dist(d, this) < 1.7) return { k: 'd', i: d.i, ok: true }; for (const h of HIDES) if (dist(frontOf(h, 1.1), this) < 1.1) return { k: 's', i: h.i, ok: true }; return null; }
  /** 今、足音の波紋が見える距離。 */
  hears(g, now) { const c = this.cfg.keeper; const n = noiseOf(g, c); if (now < this.hearTo && g.speed > 0.4 && g.act?.[0] !== 'h') return c.listen.range; return n; }
}
