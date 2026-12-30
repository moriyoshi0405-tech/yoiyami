/**
 * 館と庭の間取り。当たり判定・明かり・経路・見た目が、すべてここの同じ数字を使う。
 * x は東、z は南。床はどこも高さ 0。家は x -22〜22 / z -14〜14、庭は z 14〜42、門は南のまんなか。
 */
const T = 0.3; // 壁の厚さ
export const BOUNDS = { x0: -22, z0: -14, x1: 22, z1: 42 };
export const WALL_H = 4.2, DOOR_H = 2.55, GAP_H = 1.35, HEDGE_H = 2.3;

/** 部屋。look は壁紙や床の選び方(見た目だけ)。 */
export const ROOMS = [
  { id: 'library', name: '書庫', rect: [-22, -14, -7, -4], look: 'library' },
  { id: 'music', name: '音楽室', rect: [-7, -14, 6, -4], look: 'music' },
  { id: 'dining', name: '食堂', rect: [6, -14, 22, -4], look: 'dining' },
  { id: 'gallery', name: '画廊', rect: [-22, -4, -12, 6], look: 'gallery' },
  { id: 'hall', name: '大広間', rect: [-12, -4, 10, 6], look: 'hall' },
  { id: 'kitchen', name: '台所', rect: [10, -4, 22, 6], look: 'kitchen' },
  { id: 'bedroom', name: '寝室', rect: [-22, 6, -8, 14], look: 'bedroom' },
  { id: 'foyer', name: '玄関', rect: [-8, 6, 8, 14], look: 'foyer' },
  { id: 'glass', name: '温室', rect: [8, 6, 22, 14], look: 'glass' },
  { id: 'maze', name: '生け垣の迷路', rect: [-22, 14, -5.5, 42], look: 'garden', out: true },
  { id: 'court', name: '噴水の庭', rect: [-5.5, 14, 6, 42], look: 'garden', out: true },
  { id: 'rose', name: 'ばらの庭', rect: [6, 14, 22, 42], look: 'garden', out: true },
];
export const roomAt = (x, z) => ROOMS.find((r) => x >= r.rect[0] && x < r.rect[2] && z >= r.rect[1] && z < r.rect[3]) ?? ROOMS[10];

/**
 * 壁。run: 伸びる向き、at: もう一方の座標、holes: 通り道、wins: 窓。
 * kind: arch(いつも開いている) / door(閉められる) / gap(絵の子だけが通れるすきま)
 */
export const WALLS = [
  { run: 'x', at: -14, from: -22, to: 22, holes: [], wins: [-19, -4.8, 1, 9.5, 14, 18.4] },
  { run: 'z', at: -22, from: -14, to: 14, holes: [], wins: [-10.2, -2.6, 3.4, 10] },
  { run: 'z', at: 22, from: -14, to: 14, holes: [], wins: [-10.6, -0.6, 8.4, 11.8] },
  { run: 'x', at: 14, from: -22, to: 22, holes: [{ at: -14, w: 2, kind: 'arch' }, { at: 0, w: 2.6, kind: 'arch' }, { at: 15, w: 2, kind: 'arch' }], wins: [-19, -10.6, -4.6, 4.6, 10.4, 12.6, 17.6, 20] },
  { run: 'x', at: -4, from: -22, to: 22, holes: [{ at: -17, w: 2, kind: 'arch' }, { at: -12.75, w: 0.95, kind: 'gap' }, { at: -4.25, w: 1.8, kind: 'door' }, { at: 4.75, w: 0.95, kind: 'gap' }, { at: 8, w: 2, kind: 'arch' }, { at: 16, w: 1.8, kind: 'door' }, { at: 20.25, w: 0.95, kind: 'gap' }], wins: [] },
  { run: 'x', at: 6, from: -22, to: 22, holes: [{ at: -17, w: 1.8, kind: 'door' }, { at: -9.75, w: 0.95, kind: 'gap' }, { at: 0, w: 3.4, kind: 'arch' }, { at: 16, w: 2, kind: 'arch' }], wins: [] },
  { run: 'z', at: -7, from: -14, to: -4, holes: [{ at: -9, w: 1.8, kind: 'door' }], wins: [] },
  { run: 'z', at: 6, from: -14, to: -4, holes: [{ at: -9, w: 1.8, kind: 'door' }], wins: [] },
  { run: 'z', at: -12, from: -4, to: 6, holes: [{ at: 1, w: 2.4, kind: 'arch' }], wins: [] },
  { run: 'z', at: 10, from: -4, to: 6, holes: [{ at: 2, w: 1.8, kind: 'door' }], wins: [] },
  { run: 'z', at: -8, from: 6, to: 14, holes: [{ at: 10, w: 1.8, kind: 'door' }], wins: [] },
  { run: 'z', at: 8, from: 6, to: 14, holes: [{ at: 10, w: 1.8, kind: 'door' }], wins: [] },
];
export const WIN = { w: 1.5, sill: 0.75, top: 3.45 };

/** 庭の生け垣。[x0, z0, x1, z1] */
export const HEDGES = [
  // 迷路の外まわり(北・東・南に出入り口、西にすきま)
  [-19.4, 18, -14, 18.9], [-12, 18, -6.6, 18.9], [-7.5, 18.9, -6.6, 27], [-7.5, 29, -6.6, 38], [-15, 37.1, -7.5, 38], [-19.4, 37.1, -17, 38], [-19.4, 18.9, -18.5, 23.8], [-19.4, 24.75, -18.5, 37.1],
  // 迷路の内がわ
  [-16.4, 21.4, -9.6, 22.3], [-10.5, 24.3, -9.6, 33.6], [-16.4, 22.3, -15.5, 30.4], [-16.4, 32.4, -15.5, 33.6], [-16.4, 33.6, -13.25, 34.5], [-12.3, 33.6, -9.6, 34.5],
  // ばらの庭
  [6.8, 19, 12.2, 19.9], [14.2, 19, 19.6, 19.9], [6.8, 22.4, 7.7, 26.8], [6.8, 29, 7.7, 30.4], [6.8, 31.35, 7.7, 36.6], [18.7, 19.9, 19.6, 25.6], [18.7, 27.6, 19.6, 35.4], [9.8, 36.1, 16.6, 37],
];

/** 置き物。t: 見た目の種類。w は x 方向、d は z 方向、h は高さ。r があれば円。 */
export const THINGS = [
  // 書庫
  { t: 'shelf', x: -17.6, z: -9.1, w: 0.7, d: 4.4, h: 2.7 }, { t: 'shelf', x: -13.9, z: -10.6, w: 0.7, d: 2.2, h: 2.7 }, { t: 'shelf', x: -13.9, z: -7.3, w: 0.7, d: 2.45, h: 2.7 }, { t: 'shelf', x: -10.2, z: -9.6, w: 0.7, d: 4.2, h: 2.7 },
  { t: 'shelf', x: -13.4, z: -13.58, w: 7.4, d: 0.5, h: 3 }, { t: 'desk', x: -9.4, z: -5.2, w: 2, d: 0.9, h: 0.8 }, { t: 'globe', x: -20.9, z: -4.9, r: 0.38, h: 1.2 },
  // 音楽室
  { t: 'piano', x: 0.4, z: -9, w: 1.6, d: 2.3, h: 1.05 }, { t: 'harp', x: -5.6, z: -12.4, r: 0.45, h: 1.7 }, { t: 'stool', x: 0.4, z: -7.2, r: 0.28, h: 0.5 }, { t: 'sofa', x: 3.9, z: -6, w: 1.9, d: 0.8, h: 0.85 },
  // 食堂
  { t: 'table', x: 14, z: -9, w: 8.4, d: 2.3, h: 0.8 }, { t: 'sideboard', x: 11.8, z: -13.5, w: 2.6, d: 0.6, h: 1 }, { t: 'sideboard', x: 16.2, z: -13.5, w: 2.2, d: 0.6, h: 1 },
  // 画廊
  { t: 'panel', x: -16.8, z: 0.9, w: 4.6, d: 0.3, h: 2.9 }, { t: 'bust', x: -13.2, z: -3.1, r: 0.35, h: 1.7 }, { t: 'bench', x: -17.8, z: 3.2, w: 1.6, d: 0.5, h: 0.45 },
  // 大広間
  { t: 'hearth', x: 0.5, z: -3.5, w: 2.8, d: 0.8, h: 4.2 }, { t: 'pillar', x: -7, z: -0.8, r: 0.36, h: 4.2 }, { t: 'pillar', x: 5.6, z: -0.8, r: 0.36, h: 4.2 }, { t: 'pillar', x: -7, z: 3.4, r: 0.36, h: 4.2 }, { t: 'pillar', x: 5.6, z: 3.4, r: 0.36, h: 4.2 },
  { t: 'sofa', x: 0.5, z: 1.6, w: 2.8, d: 0.9, h: 0.85, turn: 1 }, { t: 'clock', x: -11.6, z: -2.4, w: 0.5, d: 0.7, h: 2.5 },
  // 台所
  { t: 'block', x: 16, z: 0.9, w: 3.6, d: 1.4, h: 0.92 }, { t: 'stove', x: 13.9, z: 5.5, w: 2.4, d: 0.7, h: 1 }, { t: 'counter', x: 21.45, z: 0.6, w: 0.7, d: 3, h: 0.95 }, { t: 'barrel', x: 21.2, z: 5.2, r: 0.42, h: 1 },
  // 寝室
  { t: 'bed', x: -20.4, z: 9.2, w: 2.7, d: 1.9, h: 0.7 }, { t: 'screen', x: -14.2, z: 9.6, w: 2.8, d: 0.25, h: 2 }, { t: 'desk', x: -10.2, z: 13.4, w: 1.6, d: 0.7, h: 0.8 },
  // 玄関
  { t: 'statue', x: 0, z: 10, r: 0.85, h: 2.9 }, { t: 'pillar', x: -4.4, z: 9.9, r: 0.32, h: 4.2 }, { t: 'pillar', x: 4.4, z: 9.9, r: 0.32, h: 4.2 },
  // 温室
  { t: 'planter', x: 12.3, z: 10.6, w: 3.4, d: 1.3, h: 1.7 }, { t: 'planter', x: 18.4, z: 9.6, w: 2.8, d: 1.3, h: 1.7 }, { t: 'pot', x: 9, z: 6.9, r: 0.4, h: 1.2 }, { t: 'pot', x: 21.1, z: 7, r: 0.4, h: 1.2 },
  // 庭
  { t: 'fountain', x: 0, z: 27, r: 2.3, h: 1 },
  ...Array.from({ length: 8 }, (_, i) => ({ t: 'post', x: 13.2 + Math.cos((i + 0.5) * Math.PI / 4) * 3.1, z: 28 + Math.sin((i + 0.5) * Math.PI / 4) * 3.1, r: 0.17, h: 3 })),
  { t: 'tree', x: -4.2, z: 18.6, r: 0.36, h: 5 }, { t: 'tree', x: 4.4, z: 17.6, r: 0.36, h: 5 }, { t: 'tree', x: -3.8, z: 34.4, r: 0.36, h: 5 }, { t: 'tree', x: 4.2, z: 34.9, r: 0.36, h: 5 }, { t: 'tree', x: 20.8, z: 39.6, r: 0.36, h: 5 }, { t: 'tree', x: -20.6, z: 16, r: 0.36, h: 5 }, { t: 'tree', x: 10.4, z: 40, r: 0.36, h: 5 },
  { t: 'stone', x: -3.4, z: 22.6, r: 0.42, h: 1.9 }, { t: 'stone', x: 3.4, z: 22.6, r: 0.42, h: 1.9 }, { t: 'stone', x: 3.4, z: 31.4, r: 0.42, h: 1.9 }, { t: 'stone', x: -3.4, z: 31.4, r: 0.42, h: 1.9 },
];

/** 大燭台を置く場所。毎回この中から選ぶ。 */
export const STANDS = [
  { x: -20.4, z: -12.2 }, { x: 4.3, z: -12.3 }, { x: 20.4, z: -12.3 }, { x: -20.4, z: 5 - 0.5 }, { x: 12, z: -2.4 },
  { x: -10.2, z: 11.6 }, { x: -6.2, z: 12.4 }, { x: 20.4, z: 12.4 }, { x: -13, z: 28.4 }, { x: 13.2, z: 28 },
].map((p, i) => ({ ...p, i, r: 0.3, room: roomAt(p.x, p.z).id }));
export const HEARTH = { x: 0.5, z: -2.75 };
export const FOUNTAIN = { x: 0, z: 27, r: 2.3, reach: 3.3 };
export const GATE = { x: 0, z: 42, half: 2 };
export const BRAZIERS = [{ x: -4.6, z: 39.4, r: 0.38 }, { x: 4.6, z: 39.4, r: 0.38 }];

/** 子どもがもどされる大きな額。(fx, fz) は絵の向き。 */
export const FRAMES = [
  { x: -21.85, z: 0.4, fx: 1, fz: 0 }, { x: -7.15, z: -12.1, fx: -1, fz: 0 }, { x: -6.85, z: -6.2, fx: 1, fz: 0 }, { x: 21.85, z: -7.2, fx: -1, fz: 0 },
  { x: -12.4, z: 6.15, fx: 0, fz: 1 }, { x: 21.85, z: 3.6, fx: -1, fz: 0 }, { x: 4.6, z: 6.15, fx: 0, fz: 1 }, { x: -9.4, z: -3.85, fx: 0, fz: 1 },
].map((p, i) => ({ ...p, i, room: roomAt(p.x + p.fx, p.z + p.fz).id }));

/** 隠れ場所。(fx, fz) は正面の向き。 */
export const HIDES = [
  { t: 'wardrobe', x: -21.35, z: -7, fx: 1, fz: 0 }, { t: 'curtain', x: -2.2, z: -13.45, fx: 0, fz: 1 }, { t: 'wardrobe', x: 7, z: -13.4, fx: 0, fz: 1 }, { t: 'wardrobe', x: 9.35, z: -2.4, fx: -1, fz: 0 },
  { t: 'wardrobe', x: 11.4, z: 5.35, fx: 0, fz: -1 }, { t: 'wardrobe', x: -21.35, z: 12.6, fx: 1, fz: 0 }, { t: 'curtain', x: 6.6, z: 13.45, fx: 0, fz: -1 }, { t: 'shed', x: 20.9, z: 32, fx: -1, fz: 0 }, { t: 'shed', x: -21, z: 34, fx: 1, fz: 0 },
].map((p, i) => ({ ...p, i }));

/** 始まりの場所。子どもは暖炉の前、額主は門の前。 */
export const SPAWN = { guests: [[-0.6, -1.4], [1.6, -1.4], [-1.7, -0.6], [2.7, -0.6], [0.5, -0.6]], keeper: [0, 37.5] };

/** 扉の一覧。閉まると壁になる。 */
export const DOORS = WALLS.flatMap((w) => w.holes.filter((h) => h.kind === 'door').map((h) => (w.run === 'x' ? { x: h.at, z: w.at, run: 'x', w: h.w } : { x: w.at, z: h.at, run: 'z', w: h.w }))).map((d, i) => ({ ...d, i }));
/** すきまの一覧(見た目と地図に使う)。 */
export const GAPS = WALLS.flatMap((w) => w.holes.filter((h) => h.kind === 'gap').map((h) => (w.run === 'x' ? { x: h.at, z: w.at, run: 'x', w: h.w } : { x: w.at, z: h.at, run: 'z', w: h.w })));

/** 壁を、通り道をのぞいた線分に分ける。 */
export function pieces(w) {
  const out = []; let a = w.from - T / 2;
  for (const h of [...w.holes].sort((p, q) => p.at - q.at)) { out.push([a, h.at - h.w / 2]); a = h.at + h.w / 2; }
  out.push([a, w.to + T / 2]); return out;
}
const slab = (w, a, b, h, kind) => (w.run === 'x' ? { x0: a, z0: w.at - T / 2, x1: b, z1: w.at + T / 2, h, kind } : { x0: w.at - T / 2, z0: a, x1: w.at + T / 2, z1: b, h, kind });
export const THICK = T;

/** 動かない障害物すべて。h が 1.5 以上なら、視線と明かりもさえぎる。 */
export const SOLIDS = [
  ...WALLS.flatMap((w) => pieces(w).map(([a, b]) => slab(w, a, b, WALL_H, 'wall'))),
  // 庭のまわりの塀(門の所は別)
  { x0: -22.4, z0: 14, x1: -21.85, z1: 42.4, h: 3, kind: 'fence' }, { x0: 21.85, z0: 14, x1: 22.4, z1: 42.4, h: 3, kind: 'fence' }, { x0: -22.4, z0: 41.85, x1: -GATE.half, z1: 42.4, h: 3, kind: 'fence' }, { x0: GATE.half, z0: 41.85, x1: 22.4, z1: 42.4, h: 3, kind: 'fence' },
  ...HEDGES.map(([x0, z0, x1, z1]) => ({ x0, z0, x1, z1, h: HEDGE_H, kind: 'hedge' })),
  ...THINGS.map((t) => (t.r ? { x: t.x, z: t.z, r: t.r, h: t.h, kind: t.t } : { x0: t.x - t.w / 2, z0: t.z - t.d / 2, x1: t.x + t.w / 2, z1: t.z + t.d / 2, h: t.h, kind: t.t })),
  ...HIDES.map((h) => { const a = 0.55, b = h.t === 'curtain' ? 0.4 : 0.5; return { x0: h.x - (h.fx ? b : a), z0: h.z - (h.fx ? a : b), x1: h.x + (h.fx ? b : a), z1: h.z + (h.fx ? a : b), h: 2.2, kind: 'hide' }; }),
  ...BRAZIERS.map((b) => ({ x: b.x, z: b.z, r: b.r, h: 1.2, kind: 'brazier' })),
  ...STANDS.map((b) => ({ x: b.x, z: b.z, r: b.r, h: 1.3, kind: 'stand' })), // 使わない場所にも台座は残る
];
/** 門(開くまでは壁)。 */
export const GATE_BOX = { x0: -GATE.half, z0: 41.95, x1: GATE.half, z1: 42.3, h: 3, kind: 'gate' };
export const doorBox = (d) => (d.run === 'x' ? { x0: d.x - d.w / 2, z0: d.z - 0.08, x1: d.x + d.w / 2, z1: d.z + 0.08, h: DOOR_H, kind: 'door' } : { x0: d.x - 0.08, z0: d.z - d.w / 2, x1: d.x + 0.08, z1: d.z + d.w / 2, h: DOOR_H, kind: 'door' });

/** 決まった種から、いつも同じ並びの乱数を作る。 */
export function seeded(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** この回に使う大燭台の番号。庭に少なくとも 1 つ、近すぎる二つ(寝室と玄関)は片方だけ。 */
export function pickStands(seed, count) {
  const rnd = seeded(seed), all = STANDS.map((s) => s.i); for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const out = [], garden = all.find((i) => i >= 8); out.push(garden);
  for (const i of all) if (out.length < count && !out.includes(i) && !((i === 5 && out.includes(6)) || (i === 6 && out.includes(5)))) out.push(i);
  for (const i of all) if (out.length < count && !out.includes(i)) out.push(i);
  return out.sort((a, b) => a - b);
}
