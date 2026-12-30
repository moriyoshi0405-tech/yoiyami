/** 調整できる値はすべてここに置く。長さは m、時間は特に書かなければ秒、room の時間は ms。 */
export const CONFIG = {
  /**
   * prefix: Firebase の islands/<prefix>_<部屋コード> に使う。ほかのゲームと重ねない。
   * rate: 動いている間の送信回数/秒。ahead: 知らせが届くまでの間を先読みする上限(ms)。
   * stale: これだけ便りが無い人は、いないとみなす。keepAlive: 止まっていても送る間隔。
   * away: 額主の人がいなくなってから、館が役を引きつぐまで(秒)。読み込み直しなら、この間に戻れる。
   * lease: コンピューターの役を動かす人から便りがなくなって、次の人が代わるまで(ms)。
   */
  room: { prefix: 'yoi', players: 5, rate: 8, ahead: 420, stale: 8000, keepAlive: 2000, bubble: 5000, timeout: 15000, lease: 2200, leaseBeat: 700, away: 7 },
  reach: 70,

  round: {
    count: 5000, // はじめる、を押してから動けるまで(ms)
    length: 720, // 夜明けまで
    headStart: 9, // 額主が動きだすまで
    need: [0, 2, 3, 5, 6, 7], // 逃げる人数ごとの、ともす大燭台の数
    spare: 2, // それより多く置いておく数(最後の一つに居座られないように)
    candles: 5, // 大燭台 1 つのろうそくの数(見た目)
    wicks: [0, 3, 4, 4, 5, 5], // 逃げる人数ごとの、実際にともす本数。足りると、残りにも火が回る
    gateDelay: 2.5, // かがり火がそろってから門が開くまで
  },

  guest: {
    r: 0.28, sneak: 1.5, walk: 2.9, run: 4.5, turn: 12,
    burst: 6.1, burstTime: 1.7, safe: 3.2, // さわられた直後: 速さ、その長さ、次にさわられない長さ
    puff: 1.3, puffBack: 0.8, // 火を持って走れる長さ / 歩いて戻る速さ(1秒あたり)
    fireReach: 1.75, fireTime: 0.9, friendReach: 1.5, // 火をもらう
    candle: 6.6, brazier: 8, call: 4, wash: 6, wipe: 4.5, shut: 0.2, open: 0.45, hide: 0.5,
    dry: 100, struggle: 11, struggles: 3,
    fear: 15, // 炎が青くなり始める距離
  },
  keeper: {
    r: 0.5, speed: 4.7, turn: 7, few: [1, 0.87, 0.93, 0.975, 1.01, 1.03], // few: 逃げる人数ごとの、足の速さの倍率
    grab: 0.28, lunge: 2, reach: 0.95, // 手をのばす時間(秒)・進む長さ・届く幅
    miss: 1.35, missSpeed: 1.5, touch: 2.8, touchSpeed: 0.9,
    door: 1.5, jam: 30, search: 1.3, // 扉を開ける時間 / 開けられた扉が閉まらなくなる時間 / 隠れ場所を調べる時間
    blow: { cool: 15, range: 10, half: 0.55, time: 0.7 },
    listen: { cool: 22, time: 1.1, show: 4, range: 42 },
    hearRun: 17, hearWalk: 6, camp: 9,
  },
  /** コンピューターの額主の強さ。speed: 足の速さの倍率、see: 見える距離の倍率、wait: 気づいてから動くまで、aim: 届かなくても手をのばしてしまう余り(m)、err: ねらいのずれ、hear: 足音に気づく距離の倍率 */
  levels: [
    { name: 'やさしい', speed: 0.89, see: 0.75, wait: 1.1, aim: 0.35, err: 0.4, memory: 3.5, check: 0.15, hear: 0.7 },
    { name: 'ふつう', speed: 0.96, see: 0.95, wait: 0.7, aim: 0.12, err: 0.2, memory: 5.5, check: 0.35, hear: 0.9 },
    { name: 'こわい', speed: 1.03, see: 1.15, wait: 0.4, aim: -0.05, err: 0.08, memory: 8, check: 0.6, hear: 1 },
  ],
  /** 逃げる人が一人だけのとき、コンピューターの額主にかける手加減(強さの値への倍率)。二人なら、この半分 */
  lone: { speed: 1.05, see: 0.85, wait: 1.2, aim: 1, err: 1.2, memory: 0.75, check: 0.7, hear: 0.75 },
  /** コンピューターの仲間。wait: 気づくまで、brave: 助けに行く度合い */
  mate: { wait: 0.55, notice: 11, close: 7, brave: 0.8 },

  camera: { fov: 58, minWide: 62, maxTall: 84, height: 1.42, distance: 3.5, keeperHeight: 2.15, keeperDistance: 3.9, side: 0.42, pitch: 0.2, sensitivity: 0.0026, swing: 1.6, idle: 1.1 },
  touch: { radius: 54, dead: 0.12, runAt: 1.4, pull: 1.7, sneakUntil: 0.5, look: 2.1, stickZone: 0.46 },
  render: { targetMs: 22, raiseMs: 14, minScale: 0.6, maxScale: 2, startScale: 1.25 },
};
