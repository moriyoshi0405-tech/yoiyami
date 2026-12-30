/** Picks the render resolution from measured frame time. */
export class Resolution {
  /** @param {object} cfg CONFIG.render @param {number} dpr device pixel ratio */
  constructor(cfg, dpr) { this.cfg = cfg; this.top = Math.min(dpr, cfg.maxScale); this.scale = Math.min(this.top, cfg.startScale); this.probe = null; this.capped = 0; }
  /** Call about every 1.5 s with the average frame time in ms. Returns true when `scale` changed. */
  step(avg) {
    const c = this.cfg, before = this.scale;
    if (avg <= c.targetMs) { this.probe = null; this.capped = 0; if (avg < c.raiseMs && this.scale < this.top) this.scale = Math.min(this.top, this.scale * 1.05); return this.scale !== before; }
    if (this.capped && avg < this.capped * 1.2) return false;
    this.capped = 0;
    if (this.probe && avg < this.probe.avg * 0.93) { this.top = Math.min(this.top, this.probe.scale * 0.99); this.probe = null; } // it helped: do not climb back to what was too slow
    if (this.probe && this.probe.n >= 3) { this.scale = this.probe.scale; this.capped = avg; this.probe = null; return this.scale !== before; } // no help: the device limits the rate (e.g. low power mode), so keep it sharp
    this.probe ??= { avg, scale: this.scale, n: 0 }; this.probe.n++; this.scale = Math.max(c.minScale, this.scale * 0.88);
    return this.scale !== before;
  }
}
