/**
 * 1 回の試合の進み。全員が同じ記録を読み、同じ答えになる。
 * 記録は「増えるだけの印」(f/<鍵> = 回:だれ:いつ)なので、同時に書いても、途中で誰かが抜けても失われない。
 *   l<燭台>_<本>  ろうそくがともった    b0 b1  かがり火    aik  額主をコンピューターが引きついだ
 *   r_<人>_<回数> 額から呼びもどした    w_<人>_<回数> 墨をふき取った    e_<人> 脱出した    x_<人> 絵になった
 */
import { pickStands } from './map.js';

const FLAG = /^(l\d_[0-4]|b[01]|aik|[rw]_[\w-]{1,64}_\d{1,3}|[ex]_[\w-]{1,64})$/;
const int = (v, a, b, d) => (Number.isInteger(v) && v >= a && v <= b ? v : d);

export class Round {
  /** @param {object} cfg CONFIG @param {{put:Function, claim:Function}} store 共有記録への書きこみ(Session) */
  constructor(cfg, store) { this.cfg = cfg; this.store = store; this.known = false; this.clear(0, null); }
  clear(run, c) {
    this.run = run; this.flags = new Map(); this.doors = new Map(); this.end = null; this.asked = new Map(); this.lit = new Map();
    const g = int(c?.g, 1, 5, 1); this.setup = { keeper: typeof c?.k === 'string' && /^[\w-]{1,64}$/.test(c.k) ? c.k : '', mates: int(c?.b, 0, 3, 0), level: int(c?.lv, 0, 2, 1), guests: g, seed: int(c?.s, 0, 4294967295, 1) };
    this.need = this.cfg.round.need[g]; this.wicks = this.cfg.round.wicks[g]; this.stands = run ? pickStands(this.setup.seed, Math.min(9, this.need + this.cfg.round.spare)) : [];
  }
  /** 共有記録を取りこむ。新しく起きたことを返すので、音や演出はこれを使う。 */
  read(raw) {
    const out = [], v = raw && typeof raw === 'object' ? raw : {}, run = Number.isFinite(v.r) && v.r > 0 ? Math.floor(v.r) : 0;
    if (run !== this.run) { this.clear(run, v.c); out.push({ type: 'run', run }); }
    for (const [k, s] of Object.entries(v.f && typeof v.f === 'object' ? v.f : {}).slice(0, 200)) {
      if (this.flags.has(k) || !FLAG.test(k)) continue; const f = this.mark(s); if (!f) continue; if (k[0] === 'l' && !this.stands.includes(Number(k[1]))) continue;
      this.flags.set(k, f); if (k[0] === 'l') this.lit.set(Number(k[1]), (this.lit.get(Number(k[1])) ?? 0) + 1); if (this.known) out.push({ type: 'flag', key: k, ...f });
    }
    this.doors.clear(); for (const [k, s] of Object.entries(v.d && typeof v.d === 'object' ? v.d : {}).slice(0, 8)) { const m = /^(\d{1,14}):([01j]):(\d{1,14})$/.exec(typeof s === 'string' ? s : ''); if (m && /^\d$/.test(k) && Number(m[1]) === run) this.doors.set(Number(k), { s: m[2], t: Number(m[3]) }); }
    const z = /^(\d{1,14}):([\w-]{1,64}):(\d{1,14}):(\d):(\d)$/.exec(typeof v.z === 'string' ? v.z : '');
    if (z && Number(z[1]) === run && !this.end) { this.end = { t: Number(z[3]), out: Number(z[4]), of: Number(z[5]) }; out.push({ type: 'end', first: !this.known }); }
    this.known = true; return out;
  }
  mark(s) { const m = /^(\d{1,14}):([\w-]{1,64}):(\d{1,14})$/.exec(typeof s === 'string' ? s : ''); return m && Number(m[1]) === this.run ? { by: m[2], t: Number(m[3]) } : null; }
  get active() { return this.run > 0 && !this.end; }
  /** lobby(まだ) / count(始まる前) / play / end */
  phase(now) { return !this.run ? 'lobby' : this.end ? 'end' : now < this.run ? 'count' : 'play'; }
  left(now) { return Math.max(0, this.cfg.round.length - Math.max(0, now - this.run) / 1000); }
  /** 額主はだれか。'keeper' はコンピューター。 */
  get keeper() { return this.setup.keeper && !this.flags.has('aik') ? this.setup.keeper : 'keeper'; }
  candles(i) { return this.lit.get(i) ?? 0; }
  full(i) { return this.candles(i) >= this.wicks; }
  get done() { let n = 0; for (const i of this.stands) if (this.full(i)) n++; return n; }
  /** かがり火に火を付けられるようになったか。 */
  get called() { return this.run > 0 && this.done >= this.need; }
  /** かがり火がともっているか。逃げる人が一人だけのときは、灯がそろうと東の火がひとりでにともる(その火を西へ移せばよい)。 */
  bowl(i) { return this.flags.has(`b${i}`) || (i === 1 && this.setup.guests === 1 && this.called); }
  get gateAt() { const a = this.flags.get('b0'), b = this.flags.get('b1'); return a && this.bowl(1) ? Math.max(a.t, b?.t ?? 0) + this.cfg.round.gateDelay * 1000 : Infinity; }
  escaped(id) { return this.flags.has(`e_${id}`); }
  gone(id) { return this.flags.has(`x_${id}`); }
  /** 扉の様子を写す。 */
  apply(space, now) { for (let i = 0; i < space.shut.length; i++) space.shut[i] = this.doors.get(i)?.s === '1'; space.gateOpen = now >= this.gateAt; }
  jammed(i, now) { const d = this.doors.get(i); return d?.s === 'j' && now - d.t < this.cfg.keeper.jam * 1000; }
  door(i, s, now) { const v = `${this.run}:${s}:${Math.round(now)}`; this.doors.set(i, { s, t: Math.round(now) }); this.store.put(`d/${i}`, v); }
  /** 印をひとつ書く。届かなかったときのために、しばらくしてから書き直す。 */
  claim(key, by, now) { if (!this.active || this.flags.has(key) || now - (this.asked.get(key) ?? -1e12) < 2500) return; this.asked.set(key, now); this.store.claim(`f/${key}`, `${this.run}:${by}:${Math.round(now)}`); }
  finish(by, now, out, of) { if (this.end || now - (this.asked.get('z') ?? -1e12) < 2500) return; this.asked.set('z', now); this.store.claim('z', `${this.run}:${by}:${Math.round(now)}:${out}:${of}`); }
  /** 新しい回を始める。 @param {{k:string,b:number,lv:number,g:number,s:number}} c 額主の人(空ならコンピューター)、仲間の数、強さ、逃げる人数、種 */
  start(now, c) { this.store.put('', { r: Math.round(now + this.cfg.round.count), c }); }
  /** 部屋を待ち合わせに戻す。 */
  reset() { this.store.put('', { r: 0 }); }
  /** 人ごとの、ともした数と助けた数。 */
  get tally() { const m = new Map(), of = (id) => { if (!m.has(id)) m.set(id, { lit: 0, saved: 0 }); return m.get(id); }; for (const [k, f] of this.flags) { if (k[0] === 'l' || k[0] === 'b') of(f.by).lit++; if (k[0] === 'r') of(f.by).saved++; } return m; }
}
