/** Panneaux hologrammes, halos au sol et tubes néon (nuit / palette Tyrell). */
import * as THREE from 'three';
import type { RNG } from '../core/rng';
import { CELL, HALF, STEP } from '../types';
import type { Palette } from './palettes';
import type { Run } from '../world/roadNetwork';
import { runWorldLength } from '../world/roadNetwork';
import type { RoofPad } from '../world/city';
import type { DistrictPower } from './districtPower';

const MAX_ADS = 18;
const MAX_NEON = 72;
const MAX_NEON_LIGHTS = 6;

interface Ad {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  kind: number;
  cycle: number;
  phase: number;
  baseY: number;
  baseS: number;
  ink: string;
  alt: string;
  glitch: number;
}

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex: string, a: number): string {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Dessine une pub holo (scanlines + lettrage) sur un canvas 256×384. */
export function paintHoloAd(
  kind: number,
  ink: string,
  alt: string,
  target?: HTMLCanvasElement
): HTMLCanvasElement {
  const c = target ?? document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const g = c.getContext('2d');
  if (!g) return c;
  g.clearRect(0, 0, 256, 384);

  g.strokeStyle = rgba(ink, 0.85);
  g.lineWidth = 6;
  g.strokeRect(10, 10, 236, 364);
  g.strokeStyle = rgba(alt, 0.4);
  g.lineWidth = 2;
  g.strokeRect(22, 22, 212, 340);

  for (let y = 28; y < 360; y += 4) {
    g.fillStyle = rgba(ink, y % 12 === 0 ? 0.07 : 0.03);
    g.fillRect(24, y, 208, 2);
  }

  const k = kind % 5;
  g.fillStyle = rgba(ink, 0.92);
  g.font = '700 28px ui-monospace, monospace';
  if (k === 0) {
    g.fillText('OFF-WORLD', 40, 86);
    g.fillStyle = rgba(alt, 0.9);
    g.font = '700 42px ui-monospace, monospace';
    g.fillText('NEXUS', 48, 148);
    g.fillStyle = rgba(ink, 0.7);
    g.font = '20px ui-monospace, monospace';
    g.fillText('EMIGRATION', 52, 188);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = rgba(i % 2 ? alt : ink, 0.55);
      g.fillRect(48 + i * 20, 220, 14, 90 + (i % 3) * 18);
    }
  } else if (k === 1) {
    g.font = '700 64px ui-monospace, monospace';
    g.fillText('複製', 70, 140);
    g.strokeStyle = rgba(alt, 0.8);
    g.lineWidth = 3;
    g.beginPath();
    g.arc(128, 230, 62, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(128, 230, 28, 0, Math.PI * 1.4);
    g.stroke();
    g.fillStyle = rgba(alt, 0.85);
    g.font = '18px ui-monospace, monospace';
    g.fillText('REPLICANT', 68, 330);
  } else if (k === 2) {
    g.font = '700 36px ui-monospace, monospace';
    g.fillText('TYRELL', 58, 90);
    g.fillStyle = rgba(alt, 0.9);
    g.fillRect(40, 110, 176, 8);
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 5; col++) {
        if ((row + col + kind) % 3 === 0) continue;
        g.fillStyle = rgba(row % 2 ? ink : alt, 0.75);
        g.fillRect(48 + col * 34, 140 + row * 28, 28, 22);
      }
    }
  } else if (k === 3) {
    g.fillStyle = rgba(alt, 0.9);
    g.beginPath();
    g.moveTo(128, 70);
    g.lineTo(200, 200);
    g.lineTo(56, 200);
    g.closePath();
    g.fill();
    g.fillStyle = rgba(ink, 0.95);
    g.beginPath();
    g.arc(128, 168, 22, 0, Math.PI * 2);
    g.fill();
    g.font = '700 22px ui-monospace, monospace';
    g.fillText('VOIGHT', 78, 268);
    g.fillText('KAMPFF', 74, 300);
  } else {
    g.font = '700 26px ui-monospace, monospace';
    g.fillText('LOS ANGELES', 38, 80);
    g.fillText('2019', 96, 118);
    g.strokeStyle = rgba(alt, 0.7);
    g.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      g.strokeRect(48 + i * 8, 150 + i * 8, 160 - i * 16, 120 - i * 16);
    }
    g.fillStyle = rgba(ink, 0.85);
    g.fillRect(70, 300, 116, 18);
  }

  g.fillStyle = rgba(alt, 0.35);
  g.fillRect(0, 40 + (kind % 3) * 90, 256, 10);
  g.fillStyle = rgba(ink, 0.8);
  g.font = '700 16px ui-monospace, monospace';
  const ticker = ['NEXUS-6  ·  OFF-WORLD  ·  TYRELL  ·  ', 'LOS ANGELES 2019  ·  MORE HUMAN  ·  '][kind % 2];
  g.fillText(ticker + ticker, 16, 372);
  return c;
}

/** Bannière large pour le dirigeable publicitaire. */
export function paintHoloBanner(kind: number, ink: string, alt: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  if (!g) return c;
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = rgba(ink, 0.12);
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = rgba(ink, 0.9);
  g.lineWidth = 5;
  g.strokeRect(6, 6, 500, 116);
  g.strokeStyle = rgba(alt, 0.5);
  g.lineWidth = 2;
  g.strokeRect(16, 16, 480, 96);
  const labels = ['TYRELL CORP', 'NEXUS-6', 'OFF-WORLD', 'MORE HUMAN', 'LOS ANGELES'];
  g.fillStyle = rgba(ink, 0.95);
  g.font = '700 42px ui-monospace, monospace';
  g.fillText(labels[kind % labels.length], 36, 78);
  g.fillStyle = rgba(alt, 0.85);
  g.fillRect(36, 92, 180, 8);
  for (let x = 0; x < 512; x += 6) {
    g.fillStyle = rgba(ink, x % 18 === 0 ? 0.08 : 0.03);
    g.fillRect(x, 0, 3, 128);
  }
  return c;
}

function texFromCanvas(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class HoloField {
  readonly group = new THREE.Group();
  private ads: Ad[] = [];
  private neon: THREE.InstancedMesh;
  private glows: THREE.Mesh[] = [];
  private dummy = new THREE.Object3D();
  private enabled = true;
  private hidden = false;
  private mix = 0;
  private studio = false;
  private time = 0;
  private neonCount = 0;
  private lamps: THREE.PointLight[] = [];

  constructor(scene: THREE.Scene, private readonly power?: DistrictPower) {
    const tube = new THREE.BoxGeometry(1, 0.07, 0.07);
    const neonMat = new THREE.MeshBasicMaterial({
      color: 0x5cf4ff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    power?.install(neonMat, true);
    this.neon = new THREE.InstancedMesh(tube, neonMat, MAX_NEON);
    this.neon.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.neon.frustumCulled = false;
    this.neon.count = 0;
    this.neon.userData.persistent = true;
    this.group.add(this.neon);
    this.group.visible = false;
    scene.add(this.group);
    for (let i = 0; i < MAX_NEON_LIGHTS; i++) {
      const lamp = new THREE.PointLight(0x5cf4ff, 0, 15, 2);
      lamp.castShadow = false;
      scene.add(lamp);
      this.lamps.push(lamp);
    }
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    this.sync();
  }

  setHidden(v: boolean): void {
    this.hidden = v;
    this.sync();
  }

  setNight(mix: number): void {
    this.mix = mix;
    this.sync();
  }

  setStudio(on: boolean): void {
    this.studio = on;
    this.sync();
  }

  adState(): Array<{ kind: number; scroll: number; glitch: number }> {
    return this.ads.map((a) => ({ kind: a.kind, scroll: a.tex.offset.y, glitch: a.glitch }));
  }

  lightDebug(): number[] {
    return this.lamps.map((l) => l.intensity);
  }

  audioPositions(): ReadonlyArray<THREE.Vector3> {
    return this.ads.map((ad) => ad.sprite.position);
  }

  private localPower({ x, z }: THREE.Vector3): number {
    return this.power?.at(x, z) ?? 1;
  }

  private sync(): void {
    const on = this.enabled && !this.hidden && this.mix > 0.18;
    this.group.visible = on;
    const k = on && this.studio ? Math.max(0, this.mix - 0.18) / 0.82 : 0;
    for (let i = 0; i < this.lamps.length; i++) {
      const lamp = this.lamps[i];
      lamp.intensity = this.ads[i] ? k * 2.6 * this.localPower(lamp.position) : 0;
      lamp.visible = k > 0 && Boolean(this.ads[i]);
    }
  }

  attach(runs: Run[], pads: RoofPad[], palette: Palette, rng: RNG, count: number): void {
    for (const ad of this.ads) {
      const mat = ad.sprite.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
      this.group.remove(ad.sprite);
    }
    for (const g of this.glows) {
      g.geometry.dispose();
      (g.material as THREE.Material).dispose();
      this.group.remove(g);
    }
    this.ads = [];
    this.glows = [];

    const ink = palette.nightGlow;
    const alt = palette.accent;
    (this.neon.material as THREE.MeshBasicMaterial).color.set(ink);

    const walkable = runs.filter((r) => runWorldLength(r) > 8);
    const want = Math.min(MAX_ADS, Math.max(4, count));
    for (let i = 0; i < want; i++) {
      const kind = i % 5;
      const canvas = paintHoloAd(kind, ink, alt);
      const tex = texFromCanvas(canvas);
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0
        })
      );
      sprite.frustumCulled = false;
      sprite.userData.persistent = true;
      const usePad = pads.length > 0 && rng.chance(0.45);
      let x: number;
      let y: number;
      let z: number;
      if (usePad) {
        const p = rng.pick(pads);
        x = p.x + rng.range(-0.6, 0.6);
        y = p.y + 2.4 + rng.range(0, 2.2);
        z = p.z + rng.range(-0.6, 0.6);
      } else if (walkable.length > 0) {
        const run = rng.pick(walkable);
        const t = rng.range(0.12, 0.88);
        const a = run.from * CELL - HALF;
        const b = (run.to + 1) * CELL - HALF;
        const along = a + t * (b - a);
        const side = (rng.chance(0.5) ? 1 : -1) * rng.range(1.1, 1.8);
        x = run.axis === 'x' ? along : (run.line + 0.5) * CELL - HALF + side;
        z = run.axis === 'z' ? along : (run.line + 0.5) * CELL - HALF + side;
        y = (run.level + 1) * STEP + rng.range(3.2, 8.5);
      } else {
        x = rng.range(-18, 18);
        z = rng.range(-18, 18);
        y = rng.range(5, 12);
      }
      sprite.position.set(x, y, z);
      const s = rng.range(1.6, 2.6);
      sprite.scale.set(s, s * 1.5, 1);
      this.group.add(sprite);
      this.ads.push({
        sprite,
        canvas,
        tex,
        kind,
        cycle: 0,
        phase: rng.next() * 6.2,
        baseY: y,
        baseS: s,
        ink,
        alt,
        glitch: 0
      });

      const glowGeo = new THREE.CircleGeometry(1.6, 16);
      glowGeo.rotateX(-Math.PI / 2);
      const glow = new THREE.Mesh(
        glowGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 ? alt : ink,
          transparent: true,
          opacity: 0.18,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      glow.position.set(x, Math.max(0.08, y - 3.4), z);
      glow.userData.persistent = true;
      this.group.add(glow);
      this.glows.push(glow);
    }

    this.neonCount = 0;
    const lampRuns = runs.filter((r) => runWorldLength(r) > 6);
    for (let i = 0; i < MAX_NEON && lampRuns.length > 0; i++) {
      const run = rng.pick(lampRuns);
      const t = rng.next();
      const a = run.from * CELL - HALF;
      const b = (run.to + 1) * CELL - HALF;
      const along = a + t * (b - a);
      const side = (i % 2 === 0 ? 1 : -1) * 0.72;
      const x = run.axis === 'x' ? along : (run.line + 0.5) * CELL - HALF + side;
      const z = run.axis === 'z' ? along : (run.line + 0.5) * CELL - HALF + side;
      const y0 = (run.level + 1) * STEP;
      const vertical = rng.chance(0.55);
      this.dummy.position.set(x, vertical ? y0 + 1.4 : y0 + 0.08, z);
      this.dummy.rotation.set(0, run.axis === 'x' ? 0 : Math.PI / 2, vertical ? 0 : 0);
      this.dummy.scale.set(vertical ? 0.08 : rng.range(1.4, 2.8), vertical ? rng.range(2.2, 4.4) : 1, 1);
      this.dummy.updateMatrix();
      this.neon.setMatrixAt(this.neonCount, this.dummy.matrix);
      this.neonCount++;
    }
    this.neon.count = this.neonCount;
    this.neon.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.lamps.length; i++) {
      const lamp = this.lamps[i];
      const ad = this.ads[i];
      if (!ad) {
        lamp.intensity = 0;
        lamp.distance = 0.01;
        continue;
      }
      const street = i % 2 === 1 && this.glows[i];
      if (street) {
        lamp.position.copy(this.glows[i].position);
        lamp.position.y += 1.1;
      } else {
        lamp.position.copy(ad.sprite.position);
      }
      lamp.color.set(i % 2 ? alt : ink);
      lamp.distance = street ? 11 : 16;
    }
    this.sync();
  }

  update(dt: number): void {
    if (!this.enabled || this.hidden) return;
    this.time += dt;
    const m = this.mix;
    if (m < 0.18) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    if (this.studio) {
      for (let i = 0; i < this.lamps.length; i += 2) {
        const ad = this.ads[i];
        if (ad) this.lamps[i].position.copy(ad.sprite.position);
      }
    }
    const neonMat = this.neon.material as THREE.MeshBasicMaterial;
    neonMat.opacity = 0.35 + m * 0.65;
    for (let i = 0; i < this.ads.length; i++) {
      const ad = this.ads[i];
      ad.tex.offset.y = (this.time * 0.07 + ad.phase * 0.05) % 1;
      const cycle = Math.floor((this.time + ad.phase * 1.7) / 7.5);
      if (cycle !== ad.cycle) {
        ad.cycle = cycle;
        ad.kind = (ad.kind + 1 + (cycle % 2)) % 5;
        paintHoloAd(ad.kind, ad.ink, ad.alt, ad.canvas);
        ad.tex.needsUpdate = true;
      }
      if (ad.glitch > 0) ad.glitch -= dt;
      else if (Math.sin(this.time * 11 + ad.phase * 5) > 0.97) ad.glitch = 0.09 + (ad.phase % 1) * 0.08;
      const glitching = ad.glitch > 0;
      ad.tex.offset.x = glitching ? Math.sin(this.time * 80 + ad.phase) * 0.08 : 0;
      const drop = glitching ? 0.25 + 0.4 * Math.abs(Math.sin(this.time * 40)) : 1;
      const pulse = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(this.time * 3.1 + ad.phase));
      const mat = ad.sprite.material as THREE.SpriteMaterial;
      mat.opacity = m * pulse * drop * this.localPower(ad.sprite.position);
      ad.sprite.position.y = ad.baseY + Math.sin(this.time * 1.4 + ad.phase) * 0.18;
      const squash = glitching ? 1.35 + Math.sin(this.time * 60) * 0.2 : 1;
      const s = ad.baseS * (0.96 + 0.04 * Math.sin(this.time * 2.2 + ad.phase));
      ad.sprite.scale.set(s * squash, s * 1.5 * (glitching ? 0.82 : 1), 1);
    }
    for (let i = 0; i < this.glows.length; i++) {
      const mat = this.glows[i].material as THREE.MeshBasicMaterial;
      mat.opacity = m * (0.08 + 0.12 * (0.5 + 0.5 * Math.sin(this.time * 2 + i))) * this.localPower(this.glows[i].position);
    }
  }
}
