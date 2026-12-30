/**
 * 1 台ぶんの試合。部屋の記録・自分の体・コンピューターの役・ほかの人の居場所をまとめる。
 * コンピューターの役は、部屋の中の 1 台だけが動かす。便りがとだえたら、次の人がその場所から引きつぐ。描画は使わない。
 */
import { Guest, Keeper } from './actor.js';
import { KeeperBrain, MateBrain } from './brain.js';
import { FRAMES, SPAWN, STANDS } from './map.js';
import { Round } from './round.js';
import { Space } from './space.js';
import { FREE, packLobby, readState } from './states.js';

const MATES = [{ name: 'カイ', color: 5 }, { name: 'ノア', color: 6 }, { name: 'ユズ', color: 3 }];
export const KEEPER_NAME = '額主';

export class Match {
  /** @param {object} cfg CONFIG @param {import('../net/session.js').Session} net @param {{rnd?:()=>number, keep?:{load:(run:number)=>object|null, save:(o:object)=>void}}} [o] keep: 読み込み直しても続きから遊ぶための控え */
  constructor(cfg, net, o = {}) {
    this.cfg = cfg; this.net = net; this.rnd = o.rnd ?? Math.random; this.keep = o.keep ?? { load: () => null, save: () => {} }; this.space = new Space(); net.space = this.space; this.round = new Round(cfg, net);
    this.me = null; this.npcs = new Map(); this.want = 'g'; this.events = []; this.views = new Map(); this.guests = []; this.keeper = null; this.seenRun = 0; this.hidden = false; this.missing = 0; this.hostWait = 0; this.beatT = 0; this.over = 0; this.saveT = 0; this.w = null;
    net.onShared = (v) => { for (const e of this.round.read(v)) this.heard(e); };
  }
  emit(e) { this.events.push(e); if (this.events.length > 200) this.events.shift(); }
  heard(e) {
    this.emit(e); if (e.type !== 'flag') return; const m = /^l(\d)_/.exec(e.key), r = this.round; let at = null; if (m && r.full(Number(m[1]))) { at = STANDS[Number(m[1])]; this.emit({ type: 'stand', i: Number(m[1]) }); }
    if (e.key[0] === 'b' || (m && r.done === r.need && at)) this.emit({ type: e.key[0] === 'b' ? 'brazier' : 'called', key: e.key }); if (e.key[0] === 'r') { const id = e.key.slice(2, e.key.lastIndexOf('_')), g = this.guests.find((x) => x.id === id); if (g && g.frame >= 0) at = FRAMES[g.frame]; }
    if (at) this.npcs.get('keeper')?.brain.hint(at.x, at.z, e.t);
  }
  /** 溜まった出来事を渡して空にする。 */
  take() { const e = this.events; this.events = []; return e; }
  get uid() { return this.net.uid; }
  get now() { return this.net.now(); }
  get phase() { return this.net.code ? this.round.phase(this.now) : 'out'; }
  get isHost() { return this.net.host?.u === this.uid && !!this.uid; }
  /** 待ち合わせ中の、みんなの希望。 */
  wants() { return [{ id: this.uid, name: this.net.who?.name, color: this.net.who?.color, want: this.want, mine: true }, ...[...this.net.others.values()].map((o) => ({ id: o.id, name: o.name, color: o.color, want: readState(o.hold)?.want ?? 'g' }))]; }
  /** 始める。追いたい人が何人かいれば、その中から選ぶ。 @param {{mates:number, level:number}} o */
  start(o) {
    const all = this.wants(), hunters = all.filter((p) => p.want === 'k'), k = hunters.length ? hunters[Math.floor(this.rnd() * hunters.length)].id : '', people = all.length - (k ? 1 : 0), mates = Math.max(people ? 0 : 1, Math.min(3, o.mates, Math.max(0, 4 - people)));
    this.net.clearNpcs(); this.round.start(this.now, { k, b: mates, lv: o.level, g: Math.max(1, Math.min(5, people + mates)), s: Math.floor(this.rnd() * 4294967295) }); this.net.claimHost();
  }
  /** 新しい回に合わせて、自分の体を作る。 */
  enter() {
    const r = this.round; this.seenRun = r.run; this.npcs.clear(); this.views.clear(); this.over = 0; this.missing = 0; this.me = null; this.guests = []; this.keeper = null; this.lastKeeper = null; this.plan = new Map(); if (!r.active) return;
    const old = this.keep.load(r.run); if (r.keeper === this.uid) { this.me = new Keeper(this.uid, this.cfg, ...SPAWN.keeper); if (old?.role === 'keeper') { const { x, z, yaw, blowAt, listenAt } = old; Object.assign(this.me, { x, z, yaw, blowAt, listenAt }); this.space.slide(this.me, 0.5); } return; }
    this.me = this.spawn(this.uid, [this.uid, ...this.net.others.keys()].filter((u) => u !== r.keeper).sort().indexOf(this.uid)); if (old && old.role !== 'keeper') { Object.assign(this.me, old); this.me.seen = this.now; this.space.slide(this.me, 0.28); if (this.me.st === 'p') this.me.toFrame(); }
  }
  spawn(id, seat) { const [x, z] = SPAWN.guests[Math.max(0, seat) % 5], g = new Guest(id, this.cfg, x, z); g.yaw = seat % 2 ? 0.4 : -0.4; return g; }

  /** @param {number} dt 秒 @param {object} [inp] 自分の入力 */
  tick(dt, inp = { mx: 0, mz: 0 }) {
    const net = this.net, r = this.round; if (!net.code) return; const now = this.now; if (r.run !== this.seenRun) this.enter(); const phase = r.phase(now); r.apply(this.space, now);
    if (!this.me || phase === 'lobby') { net.doing(packLobby(this.want)); net.update(dt, { x: 0, z: 0, yaw: 0, speed: 0 }); if (phase === 'lobby') { this.npcs.clear(); return; } }
    if (this.me?.role === 'keeper' && r.keeper !== this.uid) { this.me = this.spawn(this.uid, 0); this.emit({ type: 'demoted' }); } // 通信が切れている間に、館が代わりに動きはじめた
    this.look(now, dt); this.host(dt, now, phase); const live = phase === 'play'; const w = (this.w = this.world(now));
    if (this.me) { if (live) this.me.step(dt, inp, w); else this.me.speed = 0; }
    for (const [id, n] of this.npcs) { if (live) n.actor.step(dt, this.mind(n, dt, w), w); net.sendNpc(id, n.who, n.actor, n.actor.pack(r.run), dt, this.urgent(n)); }
    if (this.me && r.run) { const s = this.me.pack(r.run), hot = this.urgent({ actor: this.me, was: this.was, set: (v) => { this.was = v; } }); net.doing(s, hot); net.update(dt, this.me); if ((this.saveT -= dt) < 0) { this.saveT = 0.5; if (this.me.role === 'keeper') { const { role, x, z, yaw, blowAt, listenAt } = this.me; this.keep.save({ run: r.run, role, x, z, yaw, blowAt, listenAt }); } else { const { st, dry, times, hits, frame, peek, tries, x, z, flame } = this.me; this.keep.save({ run: r.run, st, dry, times, hits, frame, peek, tries, x, z, flame }); } } }
    if (live) this.finish(dt, now);
  }
  /** コンピューターは 0.1 秒ごとに考える。間は同じ向きに進み続ける。 */
  mind(n, dt, w) { n.lag = (n.lag ?? 0) + dt; if (n.lag >= 0.099 || !n.inp) { n.inp = n.brain.think(n.lag, n.actor, w); n.lag = 0; return n.inp; } const { mx, mz, run, sneak } = n.inp; return { mx, mz, run, sneak }; }
  /** 状態が変わったときは、次の順番を待たずに送る。 */
  urgent(n) { const a = n.actor, s = a.role === 'keeper' ? `${a.ev.t}` : `${a.st}${a.flame}${a.hit}`, was = n.was; if (n.set) n.set(s); else n.was = s; return was !== undefined && was !== s; }
  /** ほかの人とコンピューターの、今の居場所をまとめる。 */
  look(now, dt) {
    const r = this.round, guests = [], keep = new Set(); this.keeper = null;
    const add = (o, npc) => {
      if (npc && this.npcs.has(o.id)) return; const s = readState(o.hold); if (!s || s.role === 'lobby' || s.run !== r.run) return; if ((s.role === 'keeper') !== (o.id === r.keeper)) return; const p = o.ghost.at(now); if (!p) return; o.ghost.r = s.role === 'keeper' ? 0.5 : 0.28;
      let v = this.views.get(o.id); if (!v) this.views.set(o.id, (v = { id: o.id })); keep.add(o.id); const still = s.role === 'guest' && (!FREE.has(s.st) || s.act[0] === 'h'); Object.assign(v, s, { name: o.name, color: o.color, bubble: o.bubble, x: still ? o.body.x : p.x, z: still ? o.body.z : p.z, yaw: p.yaw, speed: still ? 0 : p.speed, t: o.t, npc, shown: o.ghost.view(now, dt) }); if (s.role === 'keeper') this.keeper = v; else guests.push(v);
    };
    for (const o of this.net.others.values()) add(o, false); for (const o of this.net.npcs.values()) add(o, true);
    if (this.me) { this.me.name = this.net.who?.name; this.me.color = this.net.who?.color; this.me.bubble = this.net.bubble; this.me.shown = this.me; if (this.me.role === 'keeper') this.keeper = this.me; else guests.push(this.me); }
    for (const n of this.npcs.values()) { n.actor.name = n.who.name; n.actor.color = n.who.color; n.actor.shown = n.actor; n.actor.npc = true; if (n.actor.role === 'keeper') this.keeper = n.actor; else guests.push(n.actor); }
    for (const id of this.views.keys()) if (!keep.has(id)) this.views.delete(id); this.guests = guests;
  }
  world(now) { return { now, space: this.space, round: this.round, guests: this.guests, keeper: this.keeper, cfg: this.cfg, rnd: this.rnd, plan: this.plan, alone: this.guests.length === 1, emit: (e) => this.emit(e) }; }
  /** コンピューターの役を動かすか決める。 */
  host(dt, now, phase) {
    const r = this.round, net = this.net; if (r.setup.keeper && r.keeper !== 'keeper' && r.setup.keeper !== this.uid && !net.others.has(r.setup.keeper)) { this.missing ||= now; if (now - this.missing > this.cfg.room.away * 1000) r.claim('aik', this.uid, now); } else this.missing = net.others.get(r.setup.keeper)?.t ?? 0; // 額主の人が抜けた。最後の便りから数える
    const need = []; if (r.keeper === 'keeper') need.push('keeper'); for (let i = 0; i < r.setup.mates; i++) need.push(`m${i}`);
    if (!need.length || phase === 'end' || (this.hidden && net.others.size)) { if (this.isHost) net.dropHost(); this.npcs.clear(); return; }
    if (!this.isHost) { this.npcs.clear(); const h = net.host, dead = !h || (!net.others.has(h.u) && h.u !== this.uid) || now - h.t > this.cfg.room.lease; this.hostWait = dead ? this.hostWait + dt : 0; const rank = [this.uid, ...net.others.keys()].sort().indexOf(this.uid); if (dead && this.hostWait > 0.15 + rank * 0.45) { this.hostWait = -1.2; net.claimHost(); } return; }
    if ((this.beatT -= dt) < 0) { this.beatT = this.cfg.room.leaseBeat / 1000; net.beatHost(); }
    for (const id of need) if (!this.npcs.has(id)) this.npcs.set(id, this.wake(id)); for (const id of this.npcs.keys()) if (!need.includes(id)) this.npcs.delete(id);
  }
  /** 額主の強さ。逃げる人が少ないときは、手加減する。 */
  temper(s) { const l = { ...this.cfg.levels[s.level] }; const q = [0, 1, 0.5][s.guests] ?? 0; for (const [k, v] of Object.entries(this.cfg.lone)) l[k] *= 1 + (v - 1) * q; return l; }
  /** コンピューターの役を起こす。前の人が動かしていた記録があれば、その続きから。 */
  wake(id) {
    const r = this.round, rec = this.net.npcs.get(id) ?? (id === 'keeper' && r.setup.keeper ? this.lastKeeper : null), s = rec && readState(rec.hold), ok = s && s.run === r.run;
    if (id === 'keeper') { const a = new Keeper(id, this.cfg, ...SPAWN.keeper); if (this.lastKeeper) Object.assign(a, this.lastKeeper); if (ok) { Object.assign(a, rec.body); a.ev = s.ev; } a.speed = 0; return { actor: a, brain: new KeeperBrain(this.temper(r.setup)), who: { name: KEEPER_NAME, color: 0 } }; }
    const i = Number(id[1]), a = this.spawn(id, 4 - i); if (ok) { Object.assign(a, rec.body, { st: s.st, flame: s.flame, frame: s.frame, dry: s.dry, hit: s.hit, times: s.times, hits: s.hits, peek: s.peek }); if (s.st === 'p') a.toFrame(); a.seen = this.now; this.space.slide(a, 0.28); } return { actor: a, brain: new MateBrain(this.cfg.mate, i), who: MATES[i] };
  }
  /** 終わりを決める。全員の画面で同じ答えになるので、だれが書いてもよい。 */
  finish(dt, now) {
    const r = this.round, k = this.keeper; if (k) this.lastKeeper = { x: k.x, z: k.z, yaw: k.yaw }; const g = this.guests, late = r.left(now) <= 0; if (late && this.me?.role === 'guest' && FREE.has(this.me.st)) { this.me.st = 'x'; r.claim(`x_${this.uid}`, this.uid, now); } if (late) for (const n of this.npcs.values()) if (n.actor.role === 'guest' && FREE.has(n.actor.st)) { n.actor.st = 'x'; r.claim(`x_${n.actor.id}`, n.actor.id, now); }
    const free = g.some((x) => FREE.has(x.st)), self = g.length === 1 && g[0].st === 'p' && (g[0].id !== this.uid || g[0].tries < this.cfg.guest.struggles), done = g.length > 0 ? !free && !self : now - r.run > 6000; this.over = done ? this.over + dt : 0; const rank = [this.uid, ...this.net.others.keys()].sort().indexOf(this.uid);
    if (this.over > 1.2 + rank * 0.6) { let out = 0; for (const f of r.flags.keys()) if (f[0] === 'e') out++; r.finish(this.uid, now, Math.min(9, out), Math.min(9, Math.max(out, out + g.filter((x) => x.st !== 'e').length))); }
  }
}
