/**
 * みんなで入る部屋ひとつ。
 *   islands/<prefix>_<コード>/p/<uid>  その人の名前・色・位置・状態・ひとこと。抜けると消える
 *   islands/<prefix>_<コード>/n/<番号> コンピューターの役(額主・仲間)。動かしている 1 台が書く
 *   islands/<prefix>_<コード>/h        いまコンピューターの役を動かしている人 { u, t }
 *   islands/<prefix>_<コード>/v        この回の進み(消えない印)。名前は入れない
 */
import { bodyCodec, Ghost, readPlayer } from './protocol.js';

export class Session {
  /** @param {object} cfg CONFIG.room @param {() => Promise<object>} open データベースを開く関数 @param {object} codec @param {object} [space] 先読みで壁を抜けないための計算 */
  constructor(cfg, open, codec = bodyCodec(70), space = null) {
    this.cfg = cfg; this.open = open; this.codec = codec; this.space = space; this.db = null; this.code = ''; this.others = new Map(); this.npcs = new Map(); this.host = null; this.stops = [];
    this.online = false; this.hold = ''; this.said = null; this.bubble = null; this.last = null; this.sent = ''; this.wait = 0; this.packed = new Map();
    /** 人・色・通信の状態が変わったとき / 部屋の共有記録(v)が変わったとき */
    this.onChange = () => {}; this.onShared = () => {};
  }
  get root() { return `islands/${this.cfg.prefix}_${this.code}`; }
  get mine() { return `${this.root}/p/${this.db.uid}`; }
  get uid() { return this.db?.uid ?? ''; }
  now() { return this.db?.serverNow() ?? 0; }

  /** 部屋に入る。だれもいなければ作る。読める言葉の Error を投げる。 @param {{name:string,color:number}} who @returns {Promise<number[]>} ほかの人の色 */
  async join(code, who) {
    if (this.code) await this.leave();
    const root = `islands/${this.cfg.prefix}_${code}`;
    let timer, taken = [];
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('つながりませんでした。通信の状態を確かめて、もう一度押してください。')), this.cfg.timeout); });
    try {
      await Promise.race([late, (async () => {
        this.db ??= await this.open();
        const all = (await this.db.get(`${root}/p`)) ?? {}, now = this.db.serverNow();
        const here = Object.entries(all).filter(([u, p]) => u !== this.db.uid && now - (p?.t ?? 0) < this.cfg.stale);
        if (here.length >= this.cfg.players) throw new Error(`この部屋は満員です（${this.cfg.players}人まで）。`);
        taken = here.map(([, p]) => p.c);
        for (const [u, p] of Object.entries(all)) if (u !== this.db.uid && now - (p?.t ?? 0) > 60000) this.db.remove(`${root}/p/${u}`).catch(() => {}); // 落ちた端末の置き土産
      })()]);
    } finally { clearTimeout(timer); }
    this.code = code; this.who = who; this.sent = ''; this.wait = 0; this.since = this.now();
    this.stops = [
      this.db.onConnected((on) => { this.online = on; if (on && this.code) Promise.resolve(this.db.onDisconnectRemove(this.mine)).catch(() => {}); this.sent = ''; this.onChange(); }), // つなぎ直すたびに予約し直す
      this.db.onValue(`${this.root}/p`, (v) => this.read(v ?? {})),
      this.db.onValue(`${this.root}/n`, (v) => this.readNpcs(v ?? {})),
      this.db.onValue(`${this.root}/h`, (v) => { this.host = v && typeof v === 'object' && typeof v.u === 'string' && Number.isFinite(v.t) ? v : null; }),
      this.db.onValue(`${this.root}/v`, (v) => this.onShared(v)),
    ];
    this.beat = setInterval(() => this.pulse(), this.cfg.keepAlive); this.beat.unref?.();
    this.onChange();
    return taken;
  }
  take(o, p) {
    Object.assign(o, { name: p.name, color: p.color, t: p.t, hold: p.hold, body: p.body }); o.ghost.add(p.t, p.body);
    if (p.say && p.say.n !== o.heard) { o.heard = p.say.n; o.bubble = { i: p.say.i, until: p.say.n + this.cfg.bubble }; } // 時刻で決めるので、入る前の古いひとことは出ない
  }
  /** ほかの人の記録を取りこむ。 */
  read(all) {
    let changed = false;
    for (const [u, raw] of Object.entries(all).slice(0, 40)) {
      if (u === this.db.uid || !/^[\w-]{1,64}$/.test(u)) continue;
      const p = readPlayer(raw, this.codec);
      if (!p || this.db.serverNow() - p.t > this.cfg.stale) continue;
      let o = this.others.get(u);
      if (!o) {
        if (this.others.size >= this.cfg.players - 1) continue;
        this.others.set(u, (o = { id: u, ghost: new Ghost(this.space, 0.28, this.cfg.ahead), bubble: null, heard: 0 })); changed = true;
      }
      if (o.name !== p.name || o.color !== p.color || o.hold !== p.hold) changed = true;
      this.take(o, p);
    }
    for (const u of [...this.others.keys()]) if (!all[u]) { this.others.delete(u); changed = true; }
    if (changed) this.onChange();
  }
  /** コンピューターの役の記録を取りこむ。 */
  readNpcs(all) {
    for (const [u, raw] of Object.entries(all).slice(0, 8)) {
      if (!/^(keeper|m[0-3])$/.test(u)) continue; const p = readPlayer(raw, this.codec); if (!p) continue;
      let o = this.npcs.get(u); if (!o) this.npcs.set(u, (o = { id: u, ghost: new Ghost(this.space, u === 'keeper' ? 0.5 : 0.28, this.cfg.ahead), bubble: null, heard: 0 }));
      this.take(o, p);
    }
    for (const u of [...this.npcs.keys()]) if (!all[u]) this.npcs.delete(u);
  }
  /** 止まっていても、ときどき便りを出す。 */
  pulse() { if (this.code && this.last) this.send(this.last); this.sweep(); }
  /** 便りのない人を外す。 */
  sweep() { let gone = false; for (const [u, o] of this.others) if (this.db.serverNow() - o.t > this.cfg.stale) { this.others.delete(u); gone = true; } if (gone) this.onChange(); }
  send(body) {
    const v = { n: this.who.name, c: this.who.color, t: this.db.serverNow(), s: (this.sent = this.codec.pack(body)) };
    if (this.hold) v.h = this.hold;
    if (this.said) v.e = `${this.said.i}:${this.said.n}`;
    return Promise.resolve(this.db.set(this.mine, v)).catch(() => {});
  }
  /** 毎フレーム呼ぶ。変わったときだけ、決まった回数で送る。 */
  update(dt, body) { if (!this.code) return; this.last = { ...body }; this.wait -= dt; if (this.wait <= 0 && this.codec.pack(body) !== this.sent) { this.wait = 1 / this.cfg.rate; this.send(body); } }
  /** 今の状態を知らせる。急ぎ(つかむ、さわられた など)のときは間をあけずに送る。 */
  doing(what, now = false) { if (what !== this.hold) { this.hold = what; this.sent = ''; if (now) this.wait = 0; } }
  /** コンピューターの役を送る。変わったときか、keepAlive ごと。 */
  sendNpc(id, who, body, hold, dt, urgent = false) {
    const o = this.packed.get(id) ?? { wait: 0, idle: 0, was: '' }; this.packed.set(id, o); o.wait -= dt; o.idle += dt; const s = this.codec.pack(body), sig = `${s}|${hold}`;
    if ((sig !== o.was && (o.wait <= 0 || urgent)) || o.idle > this.cfg.keepAlive / 1000) { o.wait = 1 / this.cfg.rate; o.idle = 0; o.was = sig; Promise.resolve(this.db.set(`${this.root}/n/${id}`, { n: who.name, c: who.color, t: this.db.serverNow(), s, h: hold })).catch(() => {}); }
  }
  /** コンピューターの役を、自分が動かすと名のる。まだほかの人が動かしていれば何もしない。 */
  claimHost() { const now = this.db.serverNow(), me = this.uid; return Promise.resolve(this.db.transaction(`${this.root}/h`, (cur) => (cur && cur.u !== me && this.db.serverNow() - cur.t < this.cfg.lease ? undefined : { u: me, t: now }))).catch(() => {}); }
  beatHost() { Promise.resolve(this.db.set(`${this.root}/h`, { u: this.uid, t: this.db.serverNow() })).catch(() => {}); }
  dropHost() { if (this.host?.u === this.uid) { this.host = null; Promise.resolve(this.db.remove(`${this.root}/h`)).catch(() => {}); } }
  /** 部屋の共有記録に書く。path が空なら全部を置きかえる。 */
  put(path, value) { if (this.code) Promise.resolve(this.db.set(`${this.root}/v${path ? `/${path}` : ''}`, value)).catch(() => {}); }
  clearNpcs() { this.packed.clear(); if (this.code) Promise.resolve(this.db.remove(`${this.root}/n`)).catch(() => {}); }
  /** 先に書いた人の値を残す。'<回>:…' の形の印に使い、同じ回の印がもうあれば何もしない。時刻や「だれが」を全員で同じにするため。 */
  claim(path, value) { if (this.code) Promise.resolve(this.db.transaction(`${this.root}/v/${path}`, (cur) => (typeof cur === 'string' && cur.split(':')[0] === value.split(':')[0] ? undefined : value))).catch(() => {}); }
  /** 決まった言葉をひとこと。 */
  say(i) { if (!this.code) return; const now = this.db.serverNow(); this.said = { i, n: Math.round(now) }; this.bubble = { i, until: now + this.cfg.bubble }; if (this.last) this.send(this.last); }
  /** 部屋を出て、自分の記録を消す。最後の一人なら、部屋の記録も片づける。 */
  async leave() {
    if (!this.code) return;
    clearInterval(this.beat); for (const f of this.stops) f?.(); this.stops = [];
    const mine = this.mine, root = this.root, alone = this.others.size === 0 && this.online && this.now() - this.since > 3000, host = this.host?.u === this.uid;
    this.code = ''; this.others.clear(); this.npcs.clear(); this.packed.clear(); this.last = this.said = this.bubble = this.host = null; this.hold = ''; this.onChange();
    // 消してから予約を取り消す。逆にすると、ページを閉じる途中で通信が切れたとき、抜けた人の記録が残ってしまう
    try { if (host) this.db.remove(`${root}/h`)?.catch?.(() => {}); await this.db.remove(mine); await this.db.cancelOnDisconnect(mine); if (alone) for (const k of ['n', 'v', 'h']) await this.db.remove(`${root}/${k}`); } catch { /* 切れていれば、予約のほうが消してくれる */ }
  }
}
