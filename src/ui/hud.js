/** 遊んでいる間の文字とボタン。「次に何をするか」を、左上の一文・地図・場所の印の三つで伝える。 */
import * as THREE from 'three';
import { BRAZIERS, FRAMES, GATE, HEARTH, roomAt, STANDS } from '../game/map.js';
import { FREE } from '../game/states.js';
import { COLORS, PHRASES } from '../net/protocol.js';
import { Plan } from './map.js';

const $ = (s) => document.querySelector(s), css = (c) => `#${COLORS[c].toString(16).padStart(6, '0')}`;
const LABEL = { c: 'ともす', b: 'かがり火に\nともす', r: '呼び\nもどす', f: '墨を\nふく', w: '墨を\n洗う', h: 'かくれる', out: '出る', s: 'もがく' }, WANT = { fire: '火がいる', stands: '灯が\n足りない', busy: '仲間が\nともし中' };
const BUSY = { c: 'ともして\nいる', b: 'ともして\nいる', r: '呼びもど\nしている', f: '墨を\nふいている', w: '墨を\n洗っている', h: '隠れる\nところ', s: 'もがいて\nいる' };
const DOING = { c: 'ともしている', b: 'ともしている', r: '呼びもどしている', f: '墨をふいている', w: '墨を洗っている', h: '隠れている' };
const put = (el, t) => { if (el.dataset.t !== t) { el.dataset.t = t; el.textContent = t; } };

export class Hud {
  constructor(cfg) { this.cfg = cfg; this.plan = new Plan($('#plan')); this.tags = new Map(); this.v3 = new THREE.Vector3(); this.newsT = 0; this.slow = 0; this.low = 240; this.hint = ''; }
  news(t, s = 3.2) { $('#news').textContent = t; $('#news').classList.add('on'); this.newsT = s; }
  big(t, sub = '') { const b = $('#big'), key = `${t}|${sub}`; if (b.dataset.t === key) return; b.dataset.t = key; b.replaceChildren(t); if (sub) b.append(Object.assign(document.createElement('small'), { textContent: sub })); }
  /** @param {object} v stage と同じ様子 + { t, spotted } @param {import('../view/camera.js').Eye} eye @param {object} inp { touched, runOn } */
  update(v, eye, inp, dt) {
    if (this.newsT > 0 && (this.newsT -= dt) <= 0) $('#news').classList.remove('on'); this.marks(v, eye); if ((this.slow -= dt) > 0) return; this.slow = 0.1; this.low = $('#small').getBoundingClientRect().bottom; const r = v.round, me = v.me; this.plan.draw(v);
    const left = r.left(v.now); put($('#clock'), `夜明けまで ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`); const done = Math.min(r.done, r.need), key = `${done}/${r.need}/${r.called}`; if (this.k !== key) { this.k = key; $('#count').replaceChildren('大燭台 ', ...Array.from({ length: r.need }, (_, i) => { const e = document.createElement('i'); if (i < done) e.className = 'on'; return e; }), ` ${done} / ${r.need}`); } put($('#tip'), this.tip(v));
    const list = v.side === 'keeper' || (me?.role === 'keeper') ? v.guests : v.guests.filter((g) => g.id !== me?.id), sig = list.map((g) => `${g.id}${g.name}${g.color}${this.state(g, v)}`).join(); if (this.m !== sig) { this.m = sig; $('#mates').replaceChildren(...list.map((g) => { const li = document.createElement('li'), i = document.createElement('i'), b = document.createElement('b'); i.style.background = css(g.color ?? 0); b.textContent = this.state(g, v); if (g.st === 'p' || g.st === 'x') li.className = 'bad'; li.append(i, g.name ?? '', b); return li; })); }
    this.buttons(v, inp);
  }
  state(g, v) { return g.st === 'p' ? `額の中 あと${Math.ceil(g.dry / 5) * 5}秒` : g.st === 'x' ? '絵になった' : g.st === 'e' ? '外へ出た' : v.side === 'keeper' ? (g.st === 'i' ? '墨つき' : '') : g.st === 'i' ? '墨つき' : DOING[g.act?.[0]] ?? (g.flame ? '火を持っている' : ''); }
  tip(v) {
    const r = v.round, me = v.me; if (!me) return 'みんなの様子を見ています'; if (me.role === 'keeper') { const n = v.guests.filter((g) => FREE.has(g.st)).length; return me.act === 'z' ? '門を閉めている。もうすぐ動ける' : r.called ? `門が開く前に止める。のこり${n}人` : `足音の波紋と、火の明かりをさがす。のこり${n}人`; }
    if (me.st === 'p') return v.guests.length === 1 ? 'もがけば、自分で抜け出せる' : v.spotted ? '額主が見えた！ 仲間の地図に出ている' : 'ほかの絵からのぞいて、額主をさがそう'; if (me.st === 'x') return '絵になった。仲間を見守ろう'; if (me.st === 'e') return '外へ出た。仲間を待とう';
    const lost = v.guests.find((g) => g.st === 'p'), spy = v.spotted && v.keeper ? `（額主は${roomAt(v.keeper.x, v.keeper.z).name}）` : ''; if (r.gateAt < Infinity) return lost ? `門が開く！ ${lost.name}が額の中に${spy}` : `門が開く！ 南の門から外へ${spy}`; if (lost) return (me.flame ? `${lost.name}の絵の前で「呼びもどす」` : `${lost.name}が額の中。火を持って助けに行こう`) + spy;
    if (r.called && r.setup.guests === 1) return me.flame ? `西のかがり火に、火をともす${spy}` : `門の東の火をもらって、西のかがり火へ${spy}`; if (r.called) return me.flame ? `門の両わきの、かがり火に火をともす${spy}` : `火を持って、南の門へ${spy}`; if (!me.flame) return r.done || [...r.lit.values()].some((n) => n) ? `ともした燭台か、暖炉で火をもらう${spy}` : `大広間の暖炉で、火をもらう${spy}`; return `地図の◯へ。大燭台に火をともす（走ると消える）${spy}`;
  }
  buttons(v, inp) {
    const me = v.me, A = $('#b-a'), B = $('#b-b'), C = $('#b-c'), touch = inp.touched, set = (el, text, on, cool = 0) => { el.hidden = false; put(el === A ? el.lastElementChild : el, text); el.classList.toggle('on', !!on); el.classList.toggle('off', !text || cool > 0); if (cool > 0.5) el.dataset.cool = Math.ceil(cool); else delete el.dataset.cool; }, now = v.now; let keys = ''; $('#peeks').hidden = !(me?.role === 'guest' && !FREE.has(me.st)) && !!me;
    if (!me || (me.role === 'guest' && !FREE.has(me.st) && me.st !== 'p')) { A.hidden = B.hidden = C.hidden = true; $('#peeks').hidden = !v.watching; put($('#where'), v.watching ?? ''); put($('#keys'), touch ? '' : 'A / D で見る人を変える'); return; }
    if (me.role === 'keeper') { const c = this.cfg.keeper; set(A, 'つかむ', now > me.rest); set(B, '夜風', false, (me.blowAt - now) / 1000); if (me.offer) set(C, me.offer.k === 's' ? 'さぐる' : 'あける', true); else set(C, '耳を\nすます', false, (me.listenAt - now) / 1000); C.dataset.do = me.offer ? 'Use' : 'Listen'; keys = `クリック つかむ　F 夜風　R 耳をすます　E ${me.offer?.k === 's' ? '隠れ場所をさぐる' : '扉をあける'}`; A.style.setProperty('--p', me.job ? me.job.t / me.job.of : 0); void c; } else if (me.st === 'p') { B.hidden = C.hidden = true; if (me.offer) set(A, me.job ? 'もがいて\nいる' : 'もがく', true); else A.hidden = true; A.style.setProperty('--p', me.job ? me.job.t / me.job.of : 0); put($('#where'), roomAt(FRAMES[me.peek].x + FRAMES[me.peek].fx, FRAMES[me.peek].z + FRAMES[me.peek].fz).name); keys = 'A / D でほかの絵からのぞく'; } else {
      const o = me.offer, t = o ? (o.ok ? (o.k === 'd' ? (o.open ? 'あける' : 'しめる') : LABEL[o.k]) : WANT[o.need]) : ''; set(A, me.job && !me.hidden ? (BUSY[me.job.k] ?? (me.job.k === 'd' ? (me.job.open ? 'あける' : 'しめる') : '…')) : t, o?.ok || me.job); A.style.setProperty('--p', me.job && !me.hidden ? Math.min(1, me.job.t / me.job.of) : 0); set(B, me.flame ? '火を\n消す' : '火なし', false); B.classList.toggle('off', !me.flame); set(C, inp.runOn ? '走って\nいる' : '走る', inp.runOn); keys = `Shift 走る　C しのび足　${me.flame ? 'Q 火を消す　' : ''}E ${o?.ok ? t.replace('\n', '') : '手を使う'}`;
    }
    put($('#keys'), touch ? '' : keys); document.body.classList.toggle('touch', !!touch);
  }
  /** 場所の印: 仲間の名前、額の中の仲間、火のもと、門。 */
  marks(v, eye) {
    const seen = new Set(), W = innerWidth, H = innerHeight, me = v.me, set = (id, cls, text, x, y, z, o = {}) => { const d = Math.hypot(x - eye.cam.position.x, z - eye.cam.position.z); if (o.far && d > o.far) return; this.v3.set(x, y, z).project(eye.cam); let px = ((this.v3.x + 1) / 2) * W, py = ((1 - this.v3.y) / 2) * H; const behind = this.v3.z > 1; if (behind || px < 0 || px > W || py < 0 || py > H) { if (!o.edge) return; if (behind) { px = W - px; py = H; } px = Math.max(54, Math.min(W - 54, px)); py = Math.max(H * 0.3, Math.min(H - 190, py)); if (px > W - 150) py = Math.max(py, Math.min(H * 0.62, this.low + 44)); } seen.add(id); let t = this.tags.get(id); if (!t) { t = document.createElement('div'); t.className = `tag ${cls}`; const q = document.createElement('q'), s = document.createElement('span'); q.hidden = true; t.append(q, s); $('#tags').append(t); this.tags.set(id, t); } put(t.lastElementChild, text); const say = o.say && o.say.until > v.now ? PHRASES[o.say.i] : ''; put(t.firstElementChild, say); t.firstElementChild.hidden = !say; t.style.opacity = say ? 1 : Math.max(0.35, 1 - d / 46); t.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-100%)`; };
    if (v.side !== 'none') { for (const g of v.guests) { if (g.id === me?.id) { if (g.bubble?.until > v.now) set('me', '', '', g.x, 1.62, g.z, { say: g.bubble }); continue; } const p = g.shown ?? g; if (g.st === 'p') { const f = FRAMES[g.frame]; if (me?.role !== 'keeper') set(`f${g.id}`, 'frame', `${g.name}（額の中）`, f.x + f.fx * 0.2, 2.75, f.z + f.fz * 0.2, { edge: true, say: g.bubble }); } else if (FREE.has(g.st) && v.side !== 'keeper') set(`n${g.id}`, '', g.name ?? '', p.x, 1.6, p.z, { far: 40, say: g.bubble }); }
      if (me?.role === 'guest' && FREE.has(me.st)) { const r = v.round; if (r.gateAt < Infinity) set('gate', 'goal', '門', GATE.x, 3.4, GATE.z, { edge: true }); else if (r.called && me.flame) for (const i of [0, 1]) { if (!r.bowl(i)) set(`b${i}`, 'goal', 'かがり火', i ? 4.6 : -4.6, 1.9, 39.4, { edge: !i }); } else if (!me.flame) { const src = [HEARTH, ...r.stands.filter((i) => r.candles(i)).map((i) => STANDS[i]), ...BRAZIERS.filter((_, i) => r.bowl(i))].sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; set('fire', 'goal', src === HEARTH ? '暖炉' : '火', src.x, 1.95, src.z, { edge: true }); } else for (const i of r.stands) if (!r.full(i) && Math.hypot(STANDS[i].x - me.x, STANDS[i].z - me.z) < 13) set(`s${i}`, 'goal', r.candles(i) ? `${r.candles(i)}/${r.wicks}` : '燭台', STANDS[i].x, 2.05, STANDS[i].z, {}); } }
    for (const [id, t] of this.tags) if (!seen.has(id)) { t.remove(); this.tags.delete(id); }
  }
}
