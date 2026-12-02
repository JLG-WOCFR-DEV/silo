/** Ciel jour/nuit/cycle : fond, brouillard, intensité des lumières. */
import * as THREE from 'three';
import type { Season, SkyMode } from '../types';
import { INK_DAY, INK_NIGHT, PAPER_DAY, PAPER_NIGHT } from './palettes';
import type { MaterialKit } from './palettes';

function hexLerp(a: string, b: string, t: number, out: THREE.Color): THREE.Color {
  out.set(a);
  const tmp = new THREE.Color(b);
  out.lerp(tmp, t);
  return out;
}

/** Mix nuit 0–1 à partir d'une heure civile (0–24). Aube ~6h, crépuscule ~19h. */
export function nightMixFromHour(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5 || h >= 21.5) return 1;
  if (h < 7) return 1 - (h - 5) / 2;
  if (h < 17) return 0;
  if (h < 19) return ((h - 17) / 2) * 0.35;
  return 0.35 + ((h - 19) / 2.5) * 0.65;
}

/** 1 autour de l'heure dorée (aube / couchant). */
export function goldenFromHour(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  const dawn = 1 - Math.min(1, Math.abs(h - 6.4) / 1.2);
  const dusk = 1 - Math.min(1, Math.abs(h - 18.6) / 1.4);
  return Math.max(0, dawn, dusk);
}

export class SkyController {
  private mix = 0;
  private mode: SkyMode = 'day';
  private cycleT = 0;
  private hour = 14;
  private season: Season = 'summer';

  private bg = new THREE.Color();
  private fogC = new THREE.Color();
  private sunC = new THREE.Color();

  constructor(
    private scene: THREE.Scene,
    private kit: MaterialKit
  ) {}

  get nightMix(): number {
    return this.mix;
  }

  setMode(mode: SkyMode): void {
    this.mode = mode;
    this.cycleT = Math.asin(Math.max(-1, Math.min(1, this.mix * 2 - 1)));
  }

  setHour(hour: number): void {
    this.hour = hour;
  }

  setSeason(season: Season): void {
    this.season = season;
  }

  update(dt: number): void {
    const p = this.kit.palette;
    if (this.mode === 'cycle') {
      this.cycleT += dt / 75;
      const target = Math.sin(this.cycleT) * 0.5 + 0.5;
      this.mix += (target - this.mix) * Math.min(1, dt * 1.5);
    } else if (this.mode === 'clock') {
      const target = nightMixFromHour(this.hour);
      this.mix += (target - this.mix) * Math.min(1, dt * 2.4);
    } else {
      const target = this.mode === 'night' ? 1 : 0;
      this.mix += (target - this.mix) * Math.min(1, dt * 2.2);
    }
    const n = this.mix;

    if (this.kit.inkMode) {
      hexLerp(PAPER_DAY, PAPER_NIGHT, n, this.bg);
    } else {
      hexLerp(p.dayBg, p.nightBg, n, this.bg);
    }
    if (this.scene.background === null) this.scene.background = new THREE.Color();
    (this.scene.background as THREE.Color).copy(this.bg);

    if (this.scene.fog === null) {
      this.scene.fog = new THREE.Fog(this.bg.getHex(), 110, 260);
    }
    const fog = this.scene.fog as THREE.Fog;
    const winter = this.season === 'winter' ? 1 : 0;
    fog.near = 110 - winter * 40;
    fog.far = 260 - winter * 70;
    if (this.kit.inkMode) {
      fog.color.copy(this.bg);
    } else {
      hexLerp(p.dayFog, p.nightFog, n, this.fogC);
      if (this.season === 'winter') this.fogC.lerp(new THREE.Color('#c5ccd4'), 0.25 * (1 - n));
      fog.color.copy(this.fogC);
    }

    hexLerp(p.daySun, p.nightSun, n, this.sunC);
  }

  applyLights(sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, maquette = false): void {
    const p = this.kit.palette;
    const n = this.mix;
    const gold = this.mode === 'clock' ? goldenFromHour(this.hour) : 0;
    // Lumière rasante sur le socle, avec retour à la pose historique hors maquette.
    sun.position.set(70, 110 - (maquette ? gold * 72 : 0), 40);
    sun.intensity = this.kit.inkMode ? 1.6 + (0.7 - 1.6) * n : 2.3 + (0.55 - 2.3) * n + gold * 0.35;
    hexLerp(p.daySun, p.nightSun, n, this.sunC);
    if (gold > 0.05 && !this.kit.inkMode) this.sunC.lerp(new THREE.Color('#ffb070'), gold * 0.65);
    sun.color.copy(this.kit.inkMode ? hexLerp(INK_DAY, INK_NIGHT, n, this.sunC) : this.sunC);
    hemi.intensity = this.kit.inkMode ? 0.95 + (0.5 - 0.95) * n : 1.05 + (0.34 - 1.05) * n;
    const ground = new THREE.Color();
    hemi.groundColor.copy(hexLerp(p.dayHemiGround, '#1a2030', n, ground));
  }
}
