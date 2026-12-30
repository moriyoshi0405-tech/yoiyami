/** 送り合う内容の作り方と読み方。届いたものはすべて疑って読む(部屋コードを知る人は誰でも書けるため)。ブラウザの機能は使わない。 */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 見まちがえやすい I O 0 1 は使わない
/** 自分の色の候補(外套の色)。 */
export const COLORS = [0xd8a24a, 0xb8433f, 0x3f6fb0, 0x4a8f63, 0x8059a8, 0x2f8f97, 0xd37c97, 0xd9d3c4];
export const COLOR_NAMES = ['金', '赤', '青', '緑', '紫', '水色', 'もも', '白'];
/** 決まった言葉。番号だけを送るので、自由な文章は送れない(荒らし対策)。 */
export const PHRASES = ['こっちだよ', '火をちょうだい', '助けて！', '近くにいる！', 'いま行く', 'ありがとう'];

/** 6 文字の部屋コードを作る。islands のルールは 6 文字以上を求める。 @param {()=>number} rnd */
export const newCode = (rnd = Math.random) => Array.from({ length: 6 }, () => ALPHA[Math.floor(rnd() * ALPHA.length)]).join('');
/** 入力された部屋コードを整える。使えなければ ''。全角や小文字も受け取る。 */
export function readCode(s) {
  const c = String(s ?? '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 6 && [...c].every((x) => ALPHA.includes(x)) ? c : '';
}
/** 名前。制御文字を除き、12 文字まで。 */
export function readName(s) {
  const n = [...String(typeof s === 'string' ? s : '').normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 12).join('');
  return n || '旅人';
}
/** 部屋でまだ誰も使っていない色。 @param {number[]} taken @param {number} mine */
export function freeColor(taken, mine) {
  if (!taken.includes(mine)) return mine;
  const i = COLORS.findIndex((_, k) => !taken.includes(k));
  return i < 0 ? mine : i;
}

/** 体の状態: 位置は cm、向きは 1/100 ラジアン、速さは 1/10 m/s の整数。 */
export const bodyCodec = (reach) => ({
  pack(b) { const q = (v, k) => Math.round(v * k), a = Math.atan2(Math.sin(b.yaw), Math.cos(b.yaw)); return [q(b.x, 100), q(b.z, 100), q(a, 100), q(b.speed, 10)].join(','); },
  /** 範囲の外・形がおかしいものは null。 */
  unpack(s) {
    if (typeof s !== 'string' || s.length > 40 || !/^-?\d+(,-?\d+){3}$/.test(s)) return null;
    const v = s.split(',').map(Number), b = { x: v[0] / 100, z: v[1] / 100, yaw: v[2] / 100, speed: v[3] / 10 };
    return Math.abs(b.x) > reach || Math.abs(b.z) > reach || Math.abs(b.yaw) > 3.2 || b.speed < 0 || b.speed > 12 ? null : b;
  },
});

/** 1 人ぶんの記録を読む。使えなければ null。h は今の役と状態(game/states.js が読む)。 */
export function readPlayer(p, codec) {
  if (!p || typeof p !== 'object' || !Number.isFinite(p.t)) return null;
  const body = codec.unpack(p.s);
  if (!body) return null;
  const e = typeof p.e === 'string' && /^\d{1,2}:\d{1,14}$/.test(p.e) ? p.e.split(':').map(Number) : null;
  return {
    name: readName(p.n), color: Number.isInteger(p.c) && COLORS[p.c] !== undefined ? p.c : 0, t: p.t, body,
    say: e && PHRASES[e[0]] ? { i: e[0], n: e[1] } : null, hold: typeof p.h === 'string' && p.h.length <= 110 && /^[\w.-]*$/.test(p.h) ? p.h : '',
  };
}

/**
 * ほかの人の、今の居場所の見込み。
 * 鬼ごっこでは「少し遅れてなめらかに」だと、追う人が実際よりずっと後ろに見えて不公平になる。
 * そこで、最後の知らせから今までの分を先読みし(壁は抜けない)、表示だけを短い時間でならす。
 */
export class Ghost {
  /** @param {{move:(p:object,dx:number,dz:number,r:number)=>number}|null} space 壁の計算 @param {number} r 体の半径 @param {number} ahead 先読みの上限(ms) */
  constructor(space, r = 0.28, ahead = 420) { this.space = space; this.r = r; this.ahead = ahead; this.t = -1; this.body = null; this.shown = null; }
  /** 知らせを足す。古い知らせは捨てる。 */
  add(t, body) {
    if (t <= this.t) return;
    const b = this.body; this.spin = b && t - this.t < 400 ? (Math.atan2(Math.sin(body.yaw - b.yaw), Math.cos(body.yaw - b.yaw)) / (t - this.t)) * 1000 : 0; // 曲がっている途中なら、曲がり続けると見こむ
    this.t = t; this.body = body;
  }
  /** 時刻 now(共通の時計)に居るはずの場所。 */
  at(now) {
    const b = this.body; if (!b) return null;
    const dt = Math.max(0, Math.min(this.ahead, now - this.t)) / 1000; if (b.speed < 0.3 || dt === 0) return { ...b };
    const p = { x: b.x, z: b.z, yaw: b.yaw, speed: b.speed }, n = 3, w = Math.max(-5, Math.min(5, this.spin));
    for (let i = 0; i < n; i++) { p.yaw += (w * dt) / n * 0.5; const dx = (Math.sin(p.yaw) * b.speed * dt) / n, dz = (Math.cos(p.yaw) * b.speed * dt) / n; if (this.space) this.space.move(p, dx, dz, this.r); else { p.x += dx; p.z += dz; } }
    return p;
  }
  /** 画面に見せる場所。とびとびの直しを、短い時間でならす。 */
  view(now, dt) {
    const p = this.at(now); if (!p) return null; const s = this.shown;
    if (!s || Math.hypot(p.x - s.x, p.z - s.z) > 4) return (this.shown = { ...p });
    const k = 1 - Math.exp(-13 * dt), vx = Math.sin(p.yaw) * p.speed, vz = Math.cos(p.yaw) * p.speed; // ならしたぶんの遅れを、速さで先に足しておく
    s.x += (p.x + vx * 0.05 - s.x) * k; s.z += (p.z + vz * 0.05 - s.z) * k; s.yaw += Math.atan2(Math.sin(p.yaw - s.yaw), Math.cos(p.yaw - s.yaw)) * k; s.speed += (p.speed - s.speed) * k; return s;
  }
}
