/** Ambiance Web Audio : vent, houle, ronronnement, cloches, tonnerre. */
type Ctor = typeof AudioContext;

export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private humGain: GainNode | null = null;
  private pulse = 1;
  private bellTimer: ReturnType<typeof setTimeout> | null = null;
  private enabled = false;
  private lastMix = -1;

  get active(): boolean {
    return this.enabled;
  }

  debugInfo(): { state: string; gain: number; windHz: number } {
    return {
      state: this.ctx?.state ?? 'none',
      gain: this.master?.gain.value ?? -1,
      windHz: Math.round(this.windFilter?.frequency.value ?? -1)
    };
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) this.start();
    else this.stop();
  }

  setNight(mix: number): void {
    if (!this.ctx || !this.windFilter || Math.abs(mix - this.lastMix) < 0.02) return;
    this.lastMix = mix;
    this.windFilter.frequency.setTargetAtTime(
      680 - mix * 260,
      this.ctx.currentTime,
      1.2
    );
    if (this.humGain) this.humGain.gain.setTargetAtTime(0.04 + mix * 0.06, this.ctx.currentTime, 1.1);
  }

  setPulse(level: number): void {
    this.pulse = Math.min(1.2, Math.max(0, level));
    if (!this.ctx || !this.master || !this.enabled) return;
    this.master.gain.setTargetAtTime(0.14 * this.pulse, this.ctx.currentTime, 0.8);
  }

  private start(): void {
    const ctx = this.ensureCtx();
    void ctx.resume();
    this.master?.gain.setTargetAtTime(0.14 * this.pulse, ctx.currentTime, 0.9);
    this.scheduleBell();
  }

  private stop(): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.45);
    if (this.bellTimer) clearTimeout(this.bellTimer);
    this.bellTimer = null;
    setTimeout(() => {
      if (!this.enabled && this.ctx?.state === 'running') void this.ctx.suspend();
    }, 2200);
  }

  private ensureCtx(): AudioContext {
    if (!this.ctx || !this.master) {
      const AC: Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: Ctor }).webkitAudioContext;
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      this.buildWind(ctx, master);
      this.buildWaves(ctx, master);
      this.buildHum(ctx, master);
    }
    return this.ctx as AudioContext;
  }

  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buf;
  }

  private buildWind(ctx: AudioContext, out: AudioNode): void {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 640;
    bp.Q.value = 0.85;
    const g = ctx.createGain();
    g.gain.value = 0.55;
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.07;
    const gustAmt = ctx.createGain();
    gustAmt.gain.value = 0.24;
    gust.connect(gustAmt).connect(g.gain);
    const drift = ctx.createOscillator();
    drift.frequency.value = 0.041;
    const driftAmt = ctx.createGain();
    driftAmt.gain.value = 170;
    drift.connect(driftAmt).connect(bp.frequency);
    src.connect(bp).connect(g).connect(out);
    src.start();
    gust.start();
    drift.start();
    this.windFilter = bp;
  }

  private buildWaves(ctx: AudioContext, out: AudioNode): void {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 240;
    const g = ctx.createGain();
    g.gain.value = 0.42;
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.09;
    const swellAmt = ctx.createGain();
    swellAmt.gain.value = 0.22;
    swell.connect(swellAmt).connect(g.gain);
    src.connect(lp).connect(g).connect(out);
    src.start();
    swell.start();
  }

  private buildHum(ctx: AudioContext, out: AudioNode): void {
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = 58;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 58.4;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    this.humGain = g;
    o1.connect(g);
    o2.connect(g);
    g.connect(out);
    o1.start();
    o2.start();
  }

  thunder(): void {
    if (!this.ctx || !this.master || !this.enabled || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.12;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, t);
    lp.frequency.exponentialRampToValueAtTime(70, t + 2.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.9);
    src.connect(lp).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + 3.1);
  }

  private scheduleBell(): void {
    if (!this.ctx || !this.enabled) return;
    this.bellTimer = setTimeout(() => {
      this.ringBell();
      this.scheduleBell();
    }, 8000 + Math.random() * 14000);
  }

  private ringBell(): void {
    const ctx = this.ctx;
    const out = this.master;
    if (!ctx || !out || !this.enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    [1, 2.76, 5.4].forEach((mult, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 660 * mult * (0.98 + Math.random() * 0.04);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.05 / (i + 1.2), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9 - i * 0.4);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 2.1);
    });
  }
}
