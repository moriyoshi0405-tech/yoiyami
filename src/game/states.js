/**
 * 1 人の「今の役と状態」を短い文字列にする決まり。位置とは別に、記録の h に入れて送る。
 *   待っている人   l.<希望 g|k>
 *   絵の子         g.<回>.<状態>.<火>.<していること>.<額>.<残り秒>.<当たった手>.<額に入った回数>.<さわられた回数>.<のぞく絵>
 *   額主           k.<回>.<していること>.<技>.<技の時刻>.<数字>.<数字>.<数字>.<数字>
 * 状態: o 無事 / i 墨が付いた / p 額の中 / x 絵になった / e 脱出した
 */
const b36 = (n) => Math.max(0, Math.round(n)).toString(36), n36 = (s) => (/^[0-9a-z]{1,10}$/.test(s) ? parseInt(s, 36) : NaN), int = (s) => (/^-?\d{1,6}$/.test(s) ? Number(s) : NaN);
export const FREE = new Set(['o', 'i']);

export const packLobby = (want) => `l.${want}`;
export const packGuest = (run, g) => ['g', b36(run), g.st, g.flame ? 1 : 0, g.act || '-', g.frame, Math.ceil(g.dry), b36(g.hit), g.times, g.hits, g.peek].join('.');
export const packKeeper = (run, k) => ['k', b36(run), k.act || '-', k.ev.k, b36(k.ev.t), ...k.ev.v.map((v) => Math.round(v))].join('.');

/** 読む。形がおかしければ null。 */
export function readState(s) {
  const a = typeof s === 'string' ? s.split('.') : [];
  if (a[0] === 'l') return { role: 'lobby', want: a[1] === 'k' ? 'k' : 'g' };
  const run = n36(a[1] ?? ''); if (!Number.isFinite(run)) return null;
  if (a[0] === 'g' && a.length === 11) {
    const o = { role: 'guest', run, st: a[2], flame: a[3] === '1', act: a[4] === '-' ? '' : a[4], frame: int(a[5]), dry: int(a[6]), hit: n36(a[7]), times: int(a[8]), hits: int(a[9]), peek: int(a[10]) };
    return /^[oipxe]$/.test(o.st) && /^([a-z]\d?(_\d)?)?$/.test(o.act) && [o.frame, o.dry, o.hit, o.times, o.hits, o.peek].every(Number.isFinite) && o.frame >= -1 && o.frame < 8 && o.peek >= 0 && o.peek < 8 ? o : null;
  }
  if (a[0] === 'k' && a.length === 9) {
    const v = a.slice(5).map(int), t = n36(a[4]); if (!/^[-gbls]$/.test(a[3]) || !Number.isFinite(t) || !v.every(Number.isFinite) || !/^(-|[a-z]\d?)$/.test(a[2])) return null;
    return { role: 'keeper', run, act: a[2] === '-' ? '' : a[2], ev: { k: a[3], t, v } };
  }
  return null;
}
/** つかむ手の道すじ。技の数字は cm。 */
export const grabPath = (ev) => ({ t: ev.t, x0: ev.v[0] / 100, z0: ev.v[1] / 100, x1: ev.v[2] / 100, z1: ev.v[3] / 100 });
