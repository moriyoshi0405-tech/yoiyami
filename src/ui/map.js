/** 右上の間取り図。自分・仲間・燭台・門を描く。額主は、額の中の仲間が見つけたときだけ出る。 */
import { BOUNDS, BRAZIERS, FRAMES, GATE, HEARTH, HEDGES, pieces, ROOMS, STANDS, WALLS } from '../game/map.js';
import { FREE } from '../game/states.js';
import { COLORS } from '../net/protocol.js';

const css = (c) => `#${COLORS[c].toString(16).padStart(6, '0')}`;
export class Plan {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.back = null; }
  /** @param {object} v { guests, keeper, round, me, side, spotted, t } */
  draw(v) {
    const r = Math.min(2, devicePixelRatio || 1), W = this.c.clientWidth, H = this.c.clientHeight; if (!W) return; const w = Math.round(W * r), h = Math.round(H * r); if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; this.back = null; }
    const pad = 5 * r, u = Math.min((w - pad * 2) / (BOUNDS.x1 - BOUNDS.x0), (h - pad * 2) / (BOUNDS.z1 - BOUNDS.z0)), X = (x) => w / 2 + x * u, Y = (z) => h / 2 + (z - 14) * u, g = this.g; this.back ??= this.plan(w, h, X, Y, u, r); g.clearRect(0, 0, w, h); g.drawImage(this.back, 0, 0); const R = v.round, dot = (x, z, s, c) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(z), s * r, 0, 7); g.fill(); };
    dot(HEARTH.x, HEARTH.z, 2.3, '#ff9a3c'); for (const i of R.stands) { const s = STANDS[i], n = R.candles(i), full = R.full(i); g.lineWidth = 1.4 * r; g.strokeStyle = full ? '#ffcf73' : '#ffffff70'; g.beginPath(); g.arc(X(s.x), Y(s.z), 3 * r, 0, 7); g.stroke(); if (full) dot(s.x, s.z, 3, '#ffc65c'); else if (n && v.side !== 'keeper') { g.strokeStyle = '#ffb347'; g.lineWidth = 2 * r; g.beginPath(); g.arc(X(s.x), Y(s.z), 3 * r, -1.57, -1.57 + (n / R.wicks) * 6.283); g.stroke(); } }
    if (R.called) BRAZIERS.forEach((b, i) => { const on = R.bowl(i); dot(b.x, b.z, on ? 3.2 : 2.4 + Math.sin(v.t * 5) * 0.6, on ? '#ffc65c' : '#ffcf7399'); });
    for (const o of v.guests) { if (v.side === 'keeper' && FREE.has(o.st)) continue; if (o.st === 'p') { const f = FRAMES[o.frame], s = 4 * r; g.strokeStyle = css(o.color); g.lineWidth = 2 * r; const k = 1 + 0.2 * Math.sin(v.t * 5); g.strokeRect(X(f.x) - (s * k) / 2, Y(f.z) - (s * k) / 2, s * k, s * k); } else if (FREE.has(o.st) && o.id !== v.me?.id) { dot(o.x, o.z, 3.1, '#0b0e16'); dot(o.x, o.z, 2.5, css(o.color)); } }
    if (v.keeper && v.spotted) { dot(v.keeper.x, v.keeper.z, 4.4 + Math.sin(v.t * 8), '#7fb2ff55'); dot(v.keeper.x, v.keeper.z, 2.8, '#a9ccff'); }
    if (v.me && (v.me.role === 'keeper' || FREE.has(v.me.st))) { const m = v.me; g.save(); g.translate(X(m.x), Y(m.z)); g.rotate(-m.yaw + Math.PI); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -5.4 * r); g.lineTo(3.4 * r, 3.6 * r); g.lineTo(0, 1.8 * r); g.lineTo(-3.4 * r, 3.6 * r); g.fill(); g.restore(); }
  }
  plan(w, h, X, Y, u, r) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); for (const q of ROOMS) { const [a, b, d, e] = q.rect; g.fillStyle = q.out ? '#2c3f3a66' : '#4a4356aa'; g.fillRect(X(a), Y(b), (d - a) * u, (e - b) * u); } g.fillStyle = '#5d7a5c99'; for (const [a, b, d, e] of HEDGES) g.fillRect(X(a), Y(b), (d - a) * u, (e - b) * u); g.strokeStyle = '#d8cba6cc'; g.lineWidth = 1.2 * r; g.beginPath(); for (const q of WALLS) for (const [a, b] of pieces(q)) { if (q.run === 'x') { g.moveTo(X(a), Y(q.at)); g.lineTo(X(b), Y(q.at)); } else { g.moveTo(X(q.at), Y(a)); g.lineTo(X(q.at), Y(b)); } } g.stroke(); g.strokeStyle = '#ffcf73'; g.lineWidth = 2 * r; g.beginPath(); g.moveTo(X(-GATE.half), Y(42)); g.lineTo(X(GATE.half), Y(42)); g.stroke(); return c; }
}
