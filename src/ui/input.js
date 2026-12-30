/** キーボード・マウス・指。左がわで動き、右がわで見回し、ボタンで手を使う。 */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 指のずれを、向きと強さに直す。輪の外まで引くと走る。 */
export function stick(dx, dy, c) { const d = Math.hypot(dx, dy), m = clamp((d / c.radius - c.dead) / (1 - c.dead), 0, 1); return m > 0 ? { x: (dx / d) * m, y: (-dy / d) * m, m, run: d > c.radius * c.runAt, sneak: m < c.sneakUntil } : { x: 0, y: 0, m: 0, run: false, sneak: false }; }

export class Input {
  /** @param {HTMLElement} view @param {object} cfg CONFIG.touch @param {(s:object|null)=>void} show 輪を見せる */
  constructor(view, cfg, show) {
    this.cfg = cfg; this.view = view; this.show = show; this.keys = new Set(); this.once = new Set(); this.dx = this.dy = 0; this.s = null; this.base = null; this.looks = new Map(); this.runOn = false; this.drag = false; this.touched = matchMedia('(pointer: coarse)').matches; this.locked = () => document.pointerLockElement === view;
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input')) return; if (e.target.closest?.('button') && ['Space', 'Enter'].includes(e.code)) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.once.add(e.code); this.keys.add(e.code); this.touched = false; });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.release());
    view.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.pointerType !== 'touch') { this.touched = false; if (e.button === 0) { if (this.locked()) this.once.add('Click'); else view.requestPointerLock?.()?.catch?.(() => {}); this.drag = true; } return; } this.touched = true; if (!this.base && e.clientX < innerWidth * cfg.stickZone) { this.base = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.steer(e); } else this.looks.set(e.pointerId, [e.clientX, e.clientY]); });
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') { if (this.locked() || this.drag) { this.dx += e.movementX; this.dy += e.movementY; } return; } if (this.base?.id === e.pointerId) return this.steer(e); const p = this.looks.get(e.pointerId); if (!p) return; this.dx += (e.clientX - p[0]) * cfg.look; this.dy += (e.clientY - p[1]) * cfg.look; p[0] = e.clientX; p[1] = e.clientY; });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { this.drag = false; if (this.base?.id === e.pointerId) { this.base = null; this.s = null; show(null); } this.looks.delete(e.pointerId); });
  }
  steer(e) { const b = this.base, c = this.cfg, far = c.radius * c.pull; let dx = e.clientX - b.x, dy = e.clientY - b.y; const d = Math.hypot(dx, dy); if (d > far) { const k = 1 - far / d; b.x += dx * k; b.y += dy * k; dx -= dx * k; dy -= dy * k; } this.s = stick(dx, dy, c); this.show({ x: b.x, y: b.y, dx, dy, run: this.s.run }); }
  /** 画面のボタン。押した瞬間を伝え、指をすべらせれば見回せる。 */
  button(el, code) { el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.once.add(code); if (e.pointerType === 'touch') { this.touched = true; this.looks.set(e.pointerId, [e.clientX, e.clientY]); } }); el.addEventListener('click', (e) => { if (e.detail === 0) this.once.add(code); }); }
  release() { this.keys.clear(); this.once.clear(); this.looks.clear(); this.base = null; this.s = null; this.drag = false; this.show(null); }
  /** この 1 コマの入力。yaw はカメラの向き。 */
  take(yaw) {
    const on = (...c) => c.some((x) => this.keys.has(x)), hit = (...c) => c.some((x) => this.once.has(x)); let x = this.s?.x ?? 0, y = this.s?.y ?? 0; x += +on('KeyD', 'ArrowRight') - +on('KeyA', 'ArrowLeft'); y += +on('KeyW', 'ArrowUp') - +on('KeyS', 'ArrowDown'); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } if (hit('Run')) this.runOn = !this.runOn; if (m < 0.05) this.runOn = this.runOn && !!this.base; const s = Math.sin(yaw), c = Math.cos(yaw);
    const o = { mx: s * y - c * x, mz: c * y + s * x, run: this.runOn || !!this.s?.run || on('ShiftLeft', 'ShiftRight'), sneak: !!this.s?.sneak || on('KeyC'), act: hit('Act', 'KeyE', 'Space', 'Click'), snuff: hit('Snuff', 'KeyQ'), grab: hit('Act', 'Space', 'Click'), use: hit('Use', 'KeyE'), blow: hit('Blow', 'KeyF'), listen: hit('Listen', 'KeyR'), b: hit('B'), c: hit('C'), next: hit('Next', 'ArrowRight', 'KeyD') ? 1 : hit('Prev', 'ArrowLeft', 'KeyA') ? -1 : 0, dx: this.dx, dy: this.dy }; this.dx = this.dy = 0; this.once.clear(); return o;
  }
}
