/** Ambiance synthétisée localement avec un seul contexte Web Audio. */
import { Vector3 } from 'three';
import type { Camera } from 'three';

type Point = { x: number; y: number; z: number };
type SourceKind = 'harbor' | 'train' | 'neon' | 'market';
type CitySources = Record<Exclude<SourceKind, 'train'>, readonly (Point & { year?: number })[]>;

interface Voice {
  kind: SourceKind;
  index: number;
  panner: PannerNode;
  gain: GainNode;
  speed?: AudioParam;
  level: number;
}

const VOICE_COUNTS = { harbor: 2, train: 1, neon: 3, market: 3 } as const;
const GAINS = { harbor: 0.48, train: 0.65, neon: 0.13, market: 0.45 } as const;

/** Vitesse du son adaptée à l'échelle du monde SILO. */
export function dopplerRate(radialSpeed: number): number {
  return 70 / (70 + Math.max(-25, Math.min(25, radialSpeed)));
}

function setPosition(node: AudioListener | PannerNode, p: Point, now: number): void {
  node.positionX.setTargetAtTime(p.x, now, 0.025);
  node.positionY.setTargetAtTime(p.y, now, 0.025);
  node.positionZ.setTargetAtTime(p.z, now, 0.025);
}

/** Garde des sources éloignées les unes des autres quand le nombre de panners est borné. */
function spread<T extends Point>(points: readonly T[], limit: number): T[] {
  if (points.length <= limit) return Array.from(points);
  const selected = [points[0]];
  while (selected.length < limit) {
    let next: T | undefined;
    let best = -1;
    for (const p of points) {
      if (selected.includes(p)) continue;
      const distance = Math.min(...selected.map((a) => (p.x - a.x) ** 2 + (p.z - a.z) ** 2));
      if (distance <= best) continue;
      best = distance;
      next = p;
    }
    if (!next) break;
    selected.push(next);
  }
  return selected;
}

export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private streetReverb: GainNode | null = null;
  private sources: CitySources = { harbor: [], neon: [], market: [] };
  private voices: Voice[] = [];
  private readonly ear = new Vector3();
  private readonly front = new Vector3();
  private readonly up = new Vector3();
  private lastCamera: Camera | null = null;
  private lastDistance: number | null = null;
  private sinceSpatialUpdate = 0;
  private reverbLevel = 0;
  private trainRate = 1;
  private noise: AudioBuffer | null = null;
  private pulse = 1;
  private gullTimer: ReturnType<typeof setTimeout> | null = null;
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

  spatialDebug(): object {
    return {
      listener: this.ear.toArray(),
      trainRate: this.trainRate,
      reverb: this.reverbLevel,
      voices: this.voices.map(({ kind, panner, level }) => ({ kind, model: panner.panningModel, level }))
    };
  }

  attach(sources: CitySources): void {
    this.sources = {
      harbor: spread(sources.harbor, VOICE_COUNTS.harbor),
      neon: spread(sources.neon, VOICE_COUNTS.neon),
      market: spread(sources.market, VOICE_COUNTS.market)
    };
    this.lastDistance = null;
  }

  updateSpatial(
    camera: Camera, dt: number, walking: boolean, train: Point | null,
    harbor: boolean, neon: (p: Point) => number, market: (p: Point & { year?: number }) => number
  ): void {
    const ctx = this.ctx;
    if (!this.enabled || !ctx || ctx.state !== 'running') return;
    this.sinceSpatialUpdate += dt;
    if (this.sinceSpatialUpdate < 0.045 && camera === this.lastCamera) return;
    camera.getWorldPosition(this.ear);
    camera.getWorldDirection(this.front);
    this.up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    const now = ctx.currentTime;
    const listener = ctx.listener;
    setPosition(listener, this.ear, now);
    listener.forwardX.setTargetAtTime(this.front.x, now, 0.025);
    listener.forwardY.setTargetAtTime(this.front.y, now, 0.025);
    listener.forwardZ.setTargetAtTime(this.front.z, now, 0.025);
    listener.upX.setTargetAtTime(this.up.x, now, 0.025);
    listener.upY.setTargetAtTime(this.up.y, now, 0.025);
    listener.upZ.setTargetAtTime(this.up.z, now, 0.025);
    const distance = train ? Math.hypot(train.x - this.ear.x, train.y - this.ear.y, train.z - this.ear.z) : null;
    const elapsed = this.sinceSpatialUpdate;
    const delta = distance === null || this.lastDistance === null ? 0 : distance - this.lastDistance;
    this.trainRate = camera === this.lastCamera && elapsed > 0 && Math.abs(delta) < 4 ? dopplerRate(delta / elapsed) : 1;
    this.lastDistance = distance;
    this.lastCamera = camera;
    this.sinceSpatialUpdate = 0;
    for (const voice of this.voices) {
      const point = voice.kind === 'train' ? train : this.sources[voice.kind][voice.index];
      let level = 0;
      if (point) {
        setPosition(voice.panner, point, now);
        if (voice.kind === 'train') level = 1;
        else if (voice.kind === 'harbor') level = Number(harbor);
        else if (voice.kind === 'neon') level = neon(point);
        else level = market(point);
      }
      const next = level * GAINS[voice.kind];
      if (Math.abs(next - voice.level) > 0.002 || (next === 0 && voice.level !== 0)) {
        voice.gain.gain.setTargetAtTime(next, now, 0.14);
        voice.level = next;
      }
      voice.speed?.setTargetAtTime(this.trainRate, now, 0.075);
    }
    const wet = walking ? 0.32 : 0;
    if (wet !== this.reverbLevel) {
      this.streetReverb?.gain.setTargetAtTime(wet, now, 0.14);
      this.reverbLevel = wet;
    }
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) this.start();
    else this.stop();
  }

  unlock(): void {
    if (!this.enabled) this.setEnabled(true);
    else if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  setNight(mix: number): void {
    if (!this.ctx || !this.windFilter || Math.abs(mix - this.lastMix) < 0.02) return;
    this.lastMix = mix;
    this.windFilter.frequency.setTargetAtTime(
      680 - mix * 260,
      this.ctx.currentTime,
      1.2
    );
  }

  setPulse(level: number): void {
    const next = Math.min(1.2, Math.max(0, level));
    if (Math.abs(this.pulse - next) < 0.01) return;
    this.pulse = next;
    if (!this.ctx || !this.master || !this.enabled) return;
    this.master.gain.setTargetAtTime(0.14 * this.pulse, this.ctx.currentTime, 0.8);
  }

  private start(): void {
    const ctx = this.ensureCtx();
    if (!ctx) {
      this.enabled = false;
      return;
    }
    this.lastDistance = null;
    void ctx.resume().catch(() => undefined);
    this.master?.gain.setTargetAtTime(0.14 * this.pulse, ctx.currentTime, 0.9);
    this.scheduleGull();
  }

  private stop(): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.45);
    if (this.gullTimer) clearTimeout(this.gullTimer);
    this.gullTimer = null;
    setTimeout(() => {
      if (!this.enabled && this.ctx?.state === 'running') void this.ctx.suspend().catch(() => undefined);
    }, 2200);
  }

  private ensureCtx(): AudioContext | null {
    if (!this.ctx || !this.master) {
      const AC =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
      this.noise = this.noiseBuffer(ctx);
      const wind = this.buildWind(ctx, master);
      this.buildSpatial(ctx, master, wind);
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

  private buildWind(ctx: AudioContext, out: AudioNode): GainNode {
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 640;
    bp.Q.value = 0.85;
    const g = ctx.createGain();
    g.gain.value = 0.29;
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.07;
    const gustAmt = ctx.createGain();
    gustAmt.gain.value = 0.13;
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
    return g;
  }

  private buildSpatial(ctx: AudioContext, out: AudioNode, wind: AudioNode): void {
    const echo = ctx.createConvolver();
    const impulse = ctx.createBuffer(2, Math.round(ctx.sampleRate * 0.63), ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = impulse.getChannelData(channel);
      for (let i = Math.round(ctx.sampleRate * 0.018); i < samples.length; i++) {
        samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
      }
    }
    echo.buffer = impulse;
    wind.connect(echo);
    const wet = ctx.createGain();
    wet.gain.value = 0;
    echo.connect(wet).connect(out);
    this.streetReverb = wet;

    for (const kind of Object.keys(VOICE_COUNTS) as SourceKind[]) {
      for (let index = 0; index < VOICE_COUNTS[kind]; index++) {
        const panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = kind === 'harbor' ? 14 : 8;
        panner.rolloffFactor = 1.15;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(panner).connect(out);
        panner.connect(echo);
        const voice: Voice = { kind, index, panner, gain, level: 0 };
        this.voices.push(voice);
        if (kind === 'neon') {
          const hum = ctx.createOscillator();
          hum.type = 'triangle';
          hum.frequency.value = 60 + index * 0.7;
          hum.connect(gain);
          hum.start();
          continue;
        }
        const source = ctx.createBufferSource();
        source.buffer = this.noise;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = kind === 'market' ? 'bandpass' : 'lowpass';
        filter.frequency.value = kind === 'market' ? 780 : kind === 'train' ? 175 : 265;
        if (kind === 'train') voice.speed = source.playbackRate;
        const modulation = ctx.createGain();
        modulation.gain.value = 0.67;
        const oscillation = ctx.createOscillator();
        oscillation.frequency.value = kind === 'harbor' ? 0.13 : kind === 'train' ? 8.7 : 3.3;
        const depth = ctx.createGain();
        depth.gain.value = kind === 'harbor' ? 0.32 : 0.16;
        oscillation.connect(depth).connect(modulation.gain);
        source.connect(filter).connect(modulation).connect(gain);
        source.start(0, index * 0.31);
        oscillation.start();
      }
    }
  }

  sculptStroke(): void {
    this.playCue(410, 180, 0.09);
  }

  milestone(): void {
    this.playCue(520, 780, 0.22);
  }

  private playCue(fromHz: number, toHz: number, duration: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!this.enabled || !ctx || !master || ctx.state !== 'running') return;

    const start = ctx.currentTime;
    const tone = ctx.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(fromHz, start);
    tone.frequency.exponentialRampToValueAtTime(toHz, start + duration * 0.72);
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(0.12, start + 0.006);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration - 0.005);
    tone.connect(envelope).connect(master);
    tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
    tone.start(start);
    tone.stop(start + duration);
  }

  thunder(): void {
    if (!this.ctx || !this.master || !this.enabled || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.12;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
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
    src.onended = () => { src.disconnect(); lp.disconnect(); g.disconnect(); };
    src.start(t);
    src.stop(t + 3.1);
  }

  private scheduleGull(): void {
    if (!this.ctx || !this.enabled) return;
    this.gullTimer = setTimeout(() => {
      this.callGull();
      this.scheduleGull();
    }, 8000 + Math.random() * 14000);
  }

  private callGull(): void {
    const ctx = this.ctx;
    const voice = this.voices.find((v) => v.kind === 'harbor' && v.level > 0);
    if (!ctx || !voice || !this.enabled || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const start = t + i * 0.21;
      const call = ctx.createOscillator();
      call.type = 'triangle';
      call.frequency.setValueAtTime(920, start);
      call.frequency.exponentialRampToValueAtTime(1460, start + 0.07);
      call.frequency.exponentialRampToValueAtTime(670, start + 0.28);
      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(0.12, start + 0.05);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.29);
      call.connect(envelope).connect(voice.gain);
      call.onended = () => { call.disconnect(); envelope.disconnect(); };
      call.start(start);
      call.stop(start + 0.3);
    }
  }
}
