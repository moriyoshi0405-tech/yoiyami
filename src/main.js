/** 『宵闇の館』の入口。試合(game/)・見た目(view/)・画面(ui/)をつなぐ。 */
import { CONFIG } from './config.js';
import { FREE } from './game/states.js';
import { DOORS, FRAMES, HIDES, STANDS } from './game/map.js';
import { Match } from './game/match.js';
import { Space } from './game/space.js';
import { createFirebaseDB, createLocalDB, createMemoryDB } from './net/db.js';
import { bodyCodec } from './net/protocol.js';
import { Session } from './net/session.js';
import { Hud } from './ui/hud.js';
import { Input } from './ui/input.js';
import { lobby, results } from './ui/lobby.js';
import { Sound } from './ui/sound.js';
import { Eye } from './view/camera.js';
import { shared } from './view/paint.js';
import { Resolution } from './view/quality.js';
import { Stage } from './view/stage.js';

const $ = (s) => document.querySelector(s), query = new URLSearchParams(location.search), local = query.get('db') === 'local', small = matchMedia('(pointer: coarse)').matches || query.has('small');
const canvas = $('#view'), idle = new Space(), sound = new Sound(), eye = new Eye(CONFIG.camera, innerWidth / innerHeight), hud = new Hud(CONFIG), res = new Resolution(CONFIG.render, devicePixelRatio || 1); let game = null, stage = null, ready = false, watch = 0, wasPhase = '';
const input = new Input(canvas, CONFIG.touch, (s) => { const e = $('#stick'); e.hidden = !s; if (!s) return; e.style.left = `${s.x}px`; e.style.top = `${s.y}px`; e.classList.toggle('run', s.run); e.firstElementChild.style.transform = `translate(${s.dx * 0.62}px,${s.dy * 0.62}px)`; });
/** 読み込み直しても、同じ回の続きから遊べるように控えておく。 */
const keep = { load: (run) => { try { const o = JSON.parse(sessionStorage.getItem(`${CONFIG.room.prefix}_run`) ?? 'null'); if (o?.run !== run) return null; const { run: _, ...rest } = o; return rest; } catch { return null; } }, save: (o) => { try { sessionStorage.setItem(`${CONFIG.room.prefix}_run`, JSON.stringify(o)); } catch { /* 保存できない設定 */ } } };

/** 今いる部屋の控え。読み込み直したら、押さなくても同じ部屋へ戻る。 */
const note = (code) => { try { if (code) sessionStorage.setItem(`${CONFIG.room.prefix}_in`, code); else sessionStorage.removeItem(`${CONFIG.room.prefix}_in`); } catch { /* 保存できない設定 */ } }, noted = () => { try { return sessionStorage.getItem(`${CONFIG.room.prefix}_in`); } catch { return null; } };
const ui = lobby({
  prefix: CONFIG.room.prefix, local, sound, bright: (v) => { shared.gain.value = v ? 2.6 : 1.7; }, get: () => game, ui: () => { const p = ui?.S.page; $('#hud').hidden = p !== 'play' && p !== 'menu'; $('#news').hidden = $('#tags').hidden = p !== 'play'; if (game?.solo) game.db?.hold(p === 'menu' || p === 'help' || document.hidden); if (p !== 'play') { input.release(); document.exitPointerLock?.(); } },
  enter: async (solo, code, who) => {
    await game?.match.net.leave(); let db = null; const open = solo ? async () => (db = createMemoryDB()) : local ? async () => createLocalDB() : async () => { const { firebaseConfig } = await import('./net/firebase-config.js'); return createFirebaseDB(firebaseConfig, CONFIG.room.prefix); };
    const net = new Session(CONFIG.room, open, bodyCodec(CONFIG.reach)), match = new Match(CONFIG, net, { keep }), g = { match, solo, db: null }; match.back = () => { if (match.round.end) match.round.reset(); }; net.onChange = () => { if (ui.S.page === 'setup') ui.draw(); }; const taken = await net.join(code, who); g.db = db; game = g; stage.space = match.space; stage.lights.space = match.space; stage.lights.doors = '-'; wasPhase = ''; if (!solo) note(code); return taken;
  },
  leave: async () => { note('');  const g = game; game = null; if (stage) { stage.space = stage.lights.space = idle; stage.lights.doors = '-'; } hud.big(''); await g?.match.net.leave(); }, start: (o) => { sound.play('ui'); game?.match.start(o); },
});
for (const [id, code] of [['#b-a', 'Act'], ['#prev', 'Prev'], ['#next', 'Next']]) input.button($(id), code); input.button($('#b-b'), 'B'); input.button($('#b-c'), 'C');
addEventListener('pointerdown', () => sound.start(), { passive: true }); addEventListener('pagehide', () => { game?.match.net.leave(); }); document.addEventListener('visibilitychange', () => { const g = game; if (!g) return; g.match.hidden = document.hidden; if (g.solo) g.db.hold(document.hidden || ui.S.page !== 'play'); else if (document.hidden) g.match.tick(0); input.release(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape' && ['play', 'menu'].includes(ui.S.page)) ui.show(ui.S.page === 'play' ? 'menu' : 'play'); });

/** 出来事を、音とひとことにする。 */
function react(list, m) {
  const who = (id) => m.guests.find((g) => g.id === id), name = (id) => (id === m.uid ? 'あなた' : who(id)?.name ?? 'だれか'), hunt = m.me?.role === 'keeper';
  for (const e of list) {
    const g = who(e.id), mine = e.id === m.uid; if (e.type === 'kindle') sound.play('kindle', g); if (e.type === 'snuff') { sound.play('snuff', g); if (mine) hud.news({ run: '走ったので、火が消えた', blow: '夜風で、火が消えた', self: '火を消した', touch: '', hide: '' }[e.why] ?? '', 2); } if (e.type === 'flag' && /^l/.test(e.key)) sound.play('candle', STANDS[Number(e.key[1])]); if (e.type === 'stand') { sound.play('stand', STANDS[e.i]); if (!m.round.called) hud.news(`灯がともった（${Math.min(m.round.done, m.round.need)} / ${m.round.need}）`); }
    if (e.type === 'called') { sound.play('called'); hud.news(hunt ? '灯がそろった。子どもたちは、門のかがり火へ向かう' : m.guests.length === 1 ? '灯がそろった！ 門の東の火を、西のかがり火へ' : '灯がそろった！ 南の門の、かがり火へ', 5); } if (e.type === 'brazier') { sound.play('brazier'); hud.news(m.round.gateAt < Infinity ? (hunt ? '門が開く。止めろ' : '門が開く！ 外へ！') : 'かがり火が、ひとつともった', 4); if (m.round.gateAt < Infinity) setTimeout(() => sound.play('gate', { x: 0, z: 42 }), 2300); }
    if (e.type === 'door') sound.play(e.hard ? 'bang' : 'door', DOORS[e.i]); if (e.type === 'hide') sound.play('hide', g); if (e.type === 'clean') { sound.play('clean', g); if (mine) hud.news('墨が落ちた'); } if (e.type === 'freed' && mine) hud.news(e.by === e.id ? '絵から抜け出した' : `${name(e.by)}が、呼びもどしてくれた`, 4); if (e.type === 'demoted') hud.news('つながりが切れたので、額主は館がやっています。あなたは絵の子です', 6); if (e.type === 'caught' && hunt) sound.play('caught');
  }
}
/** ほかの端末で起きたことも、様子の変化から拾う。 */
const seen = new Map(); let evT = 0;
function changes(m) {
  for (const g of m.guests) { const o = seen.get(g.id), s = { st: g.st }; seen.set(g.id, s); if (!o || o.st === g.st) continue; const mine = g.id === m.uid, n = mine ? 'あなた' : g.name, hunt = m.me?.role === 'keeper'; if (g.st === 'i' && o.st === 'o') { sound.play('inked', g); if (mine) { eye.shake = 1; navigator.vibrate?.(120); hud.news('墨が付いた。もう一度さわられると、額の中へ', 4); } else if (!hunt) hud.news(`${n}に墨が付いた`); if (stage) stage.splash(g.x, g.z); } if (g.st === 'p') { sound.play('framed', FRAMES[g.frame]); eye.shake = mine ? 1 : eye.shake; if (mine) navigator.vibrate?.([80, 60, 160]); hud.news(mine ? '額の中にもどされた' : hunt ? `${n}を、額にもどした` : `${n}が、額にもどされた`, 4); } if (o.st === 'p' && g.st === 'i') { sound.play('freed', g); if (!mine) hud.news(`${n}が、絵から出てきた`); } if (g.st === 'x') { sound.play('dried'); hud.news(`${n}は、絵になった`, 4); } if (g.st === 'e') { sound.play('escape'); hud.news(`${n}が、外へ出た`); } }
  const k = m.keeper; if (k?.ev && k.ev.t > evT) { if (evT && m.now - k.ev.t < 2500) { if (k.ev.k === 'g') sound.play('grab', k); if (k.ev.k === 'b') { sound.play('blow', k); stage.wind(k.x, k.z, k.yaw); } if (k.ev.k === 'l') sound.play('listen', k); if (k.ev.k === 's') sound.play('search', HIDES[k.ev.v[0]]); } evT = k.ev.t; }
}

/** 題の画面で、庭に立っている額主。 */
const ghost = { id: 'title', x: 1.6, z: 18.4, yaw: 0, speed: 0, act: '', ev: { k: '-', t: 0, v: [0, 0, 0, 0] } };
const blank = { run: 0, stands: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((i) => i !== 9), flags: new Map(), called: false, gateAt: Infinity, candles: () => 0, full: () => false, bowl: () => false };
/** ゲームを dt 秒進めて描く。画面が裏にあっても、試験から進められる。 */
export function tick(dt) {
  const g = game, m = g?.match, page = ui.S.page, raw = input.take(eye.yaw), playing = page === 'play' || (page === 'menu' && !g?.solo), hudKey = (c) => { if (!m?.me) return; const k = m.me.role === 'keeper'; if (c === 'B') raw[k ? 'blow' : 'snuff'] = true; if (c === 'C') { if (k) raw[m.me.offer ? 'use' : 'listen'] = true; else input.runOn = !input.runOn; } }; if (raw.b) hudKey('B'); if (raw.c) hudKey('C');
  if (m) {
    const me = m.me, inp = page === 'play' && me ? (me.role === 'keeper' ? { mx: raw.mx, mz: raw.mz, act: raw.grab, use: raw.use, blow: raw.blow, listen: raw.listen } : { mx: raw.mx, mz: raw.mz, run: raw.run, sneak: raw.sneak, act: raw.act, snuff: raw.snuff, peek: me.st === 'p' ? raw.next : 0 }) : { mx: 0, mz: 0 }; if (!(g.solo && page !== 'play' && m.phase === 'play')) m.tick(dt, window.__game.pilot?.(m, dt) ?? inp); react(m.take(), m); changes(m); const phase = m.phase;
    if (phase !== wasPhase) { if (phase === 'count') { ui.show('play'); seen.clear(); evT = 0; watch = 0; eye.fresh = true; eye.idle = 9; eye.pitch = CONFIG.camera.pitch; eye.yaw = m.me?.role === 'keeper' ? Math.PI : 0.6; hud.k = hud.m = ''; } if (phase === 'play') { hud.big(''); if (wasPhase !== 'count') { ui.show('play'); eye.fresh = true; } } if (phase === 'end') { hud.big(''); setTimeout(() => { if (m.round.end && game === g && ['play', 'menu'].includes(ui.S.page)) { results(m); ui.show('end'); } }, wasPhase ? 2200 : 0); } if (phase === 'lobby' && wasPhase && page !== 'title') { hud.big(''); ui.show('setup'); } wasPhase = phase; }
    if (phase === 'count') { const s = Math.ceil((m.round.run - m.now) / 1000), k = m.me?.role === 'keeper'; hud.big(k ? 'あなたは、額主' : 'あなたは、絵の子', k ? `逃げ出した子どもたちを、額にもどす　${s}` : `灯をともして、門から全員で外へ　${s}`); } else if (phase === 'play' && m.me?.role === 'keeper' && m.me.act === 'z') hud.big(`${Math.ceil((m.round.run + CONFIG.round.headStart * 1000 - m.now) / 1000)}`, '門を閉めています'); else if (phase === 'play') hud.big('');
  }
  if (!ready) return; const t = (tick.t = (tick.t ?? 0) + dt), me = m?.me, live = m && me && m.phase !== 'lobby' && page !== 'title' && page !== 'setup';
  let v; if (live) {
    const guests = m.guests, ghost = me.role === 'guest' && !FREE.has(me.st), spotted = guests.some((q) => q.st === 'p' && q.act?.[0] === 'y'); eye.look(playing ? raw.dx : 0, playing ? raw.dy : 0); let at = me, side = me.role, watching = ''; if (ghost && me.st === 'p') { eye.peek(me.peek, dt, t); at = { x: eye.cam.position.x, z: eye.cam.position.z }; side = 'watch'; } else if (ghost) { const free = guests.filter((q) => FREE.has(q.st)); if (raw.next) watch += raw.next; const w = free[((watch % free.length) + free.length) % free.length]; if (w) { eye.follow(w.shown ?? w, false, m.space, dt); at = w; watching = w.name; } else eye.still([1.4 + Math.sin(t * 0.2) * 0.4, 2.2, 35.2], [0, 1.5, 42]); side = 'guest'; } else eye.follow(me, me.role === 'keeper', m.space, dt, true);
    v = { guests, keeper: m.keeper, round: m.round, now: m.now, me, side, at, spotted, t, watching, hears: me.role === 'keeper' ? (q) => me.hears(q, m.now) : null }; const fear = FREE.has(me.st) ? me.fear ?? 0 : me.role === 'guest' && m.keeper ? Math.max(0, 1 - Math.hypot(m.keeper.x - at.x, m.keeper.z - at.z) / 14) : 0; $('#veil').classList.toggle('ink', me.st === 'i'); stage.draw(v, eye, dt); hud.update(v, eye, input, dt); sound.update(v, eye.yaw, fear, dt);
  } else { const a = t * 0.035; eye.still([Math.sin(a) * 2.2 + 1.2, 1.75 + Math.sin(t * 0.11) * 0.2, 37.5 - Math.sin(a * 0.7) * 1.5], [(innerWidth > innerHeight ? -3.4 : 0) + Math.sin(a) * 0.8, 3.1, 14]); ghost.yaw = Math.sin(t * 0.13) * 0.5; ghost.act = t % 17 > 14 ? 'l' : ''; v = { guests: [], keeper: ghost, round: blank, now: 0, me: null, side: 'watch', at: { x: 0, z: 22 }, t }; stage.draw(v, eye, dt); hud.marks({ ...v, side: 'none' }, eye); }
  window.__view = v;
}
const size = () => { eye.resize(innerWidth / innerHeight); stage?.resize(innerWidth, innerHeight, res.scale); }; addEventListener('resize', size);
let last = performance.now(), sum = 0, count = 0; const frame = (now) => { if (window.__still) return; const raw = now - last; last = now; const dt = Math.max(0, Math.min(0.1, raw / 1000)); try { tick(dt); } catch (e) { console.error(e); } if (raw < 200) { sum += raw; if (++count >= 70) { if (!document.hidden && res.step(sum / count)) size(); sum = count = 0; } } requestAnimationFrame(frame); };
/** 試験用の取っ手。 */
window.__game = { get match() { return game?.match; }, get game() { return game; }, get stage() { return stage; }, eye, ui, hud, input, tick, res, sound, CONFIG, frame, idle, pilot: null };
(async () => {
  try { const bar = $('#load i'); stage = new Stage(canvas, idle, { small }); size(); await stage.load((k) => { bar.style.width = `${k * 100}%`; }); ready = true; $('#load').hidden = true; requestAnimationFrame(frame); if (query.get('room')) { ui.show('join'); if (noted() && noted() === query.get('room')) ui.go(false, noted()); } if (local && query.has('bots')) import('./dev/bots.js').then((d) => d.start(window.__game, Number(query.get('bots')) || 2)); } catch (e) { console.error(e); $('#load').className = 'bad'; $('#load p').textContent = 'この端末では、館の絵を描けませんでした。ブラウザを新しくするか、別のブラウザで開いてください。'; }
})();
