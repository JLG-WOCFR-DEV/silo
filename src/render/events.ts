/** Effets des événements urbains : feux d'artifice, lanternes de marché, crue, brouillard, panne. */
import * as THREE from 'three';
import type { CityEvent } from '../core/events';
import type { RNG } from '../core/rng';
import { STEP, WATER_LEVEL } from '../types';
import type { DistrictSpot } from '../world/city';
import type { Plaza } from '../world/market';
import { DistrictPower } from './districtPower';

const MAX_SPARKS = 3000;
const MAX_LANTERNS = 120;
const COLORS = ['#ff4300', '#ffc233', '#5cf4ff', '#ff2bd6', '#58b58f', '#8b9bd4'];

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  rocket: boolean;
}

export class CityEvents {
  readonly grid = new DistrictPower();
  readonly points: THREE.Points;
  readonly lanterns: THREE.InstancedMesh;
  private pos = new Float32Array(MAX_SPARKS * 3);
  private col = new Float32Array(MAX_SPARKS * 4);
  private sparks: Array<Spark | null> = new Array<Spark | null>(MAX_SPARKS).fill(null);
  private cursor = 0;
  private wait = 0;
  private time = 0;
  private plazas: Plaza[] = [];
  private openPlazas: Plaza[] = [];
  private era = -1;
  private kind: CityEvent = 'none';
  private floodLevel = 0;
  private floodRise = 2;
  private fogLevel = 0;
  private darkT = 0;
  private hidden = false;
  private dummy = new THREE.Object3D();
  private tint = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    private rng: RNG
  ) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 5 * Math.min(globalThis.devicePixelRatio || 1, 2),
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        fog: false
      })
    );
    this.points.frustumCulled = false;
    this.points.visible = false;

    this.lanterns = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.34, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffa040, emissiveIntensity: 0.3 }),
      MAX_LANTERNS
    );
    this.lanterns.frustumCulled = false;
    this.lanterns.visible = false;
    for (let i = 0; i < MAX_LANTERNS; i++) {
      this.lanterns.setColorAt(i, this.tint.set(COLORS[i % COLORS.length]));
    }
    scene.add(this.points, this.lanterns);
  }

  get current(): CityEvent {
    return this.kind;
  }

  /** Montée des eaux, en unités monde. */
  get waterLift(): number {
    return this.floodLevel * this.floodRise;
  }

  /** Hauteur que prendrait l'eau en crue sur ce relief. */
  get maxLift(): number {
    return this.floodRise;
  }

  get fog(): number {
    return this.fogLevel;
  }

  /** Alimentation moyenne, pour les effets globaux uniquement. */
  get power(): number {
    return this.grid.average;
  }

  setHidden(v: boolean): void {
    this.hidden = v;
  }

  /** Lieux de fête, et relief pour noyer environ un tiers des terres. */
  attach(plazas: Plaza[], heights: Int16Array, districts: DistrictSpot[]): void {
    this.plazas = plazas;
    this.era = -1;
    this.grid.attach(districts);
    this.darkT = 0;
    const land = Array.from(heights).filter((h) => h >= WATER_LEVEL).sort((a, b) => a - b);
    const lvl = land[Math.floor(land.length * 0.3)] ?? WATER_LEVEL;
    this.floodRise = Math.min(5.5, (lvl + 1 - WATER_LEVEL) * STEP + 0.6);
  }

  set(kind: CityEvent): void {
    if (kind === this.kind) return;
    this.kind = kind;
    this.darkT = 0;
    this.grid.update(kind === 'blackout' ? 0 : null);
    this.wait = 0;
    if (kind !== 'fireworks') this.sparks.fill(null);
  }

  update(dt: number, era = 0): void {
    if (era !== this.era) {
      this.openPlazas = this.plazas.filter((p) => !era || !p.year || p.year <= era);
      this.era = era;
    }
    this.time += dt;
    // Un rafraîchissement des effets peut avancer la crue de 4 s d'un coup.
    // Il doit quand même laisser voir le début de la cascade électrique.
    this.darkT += Math.min(dt, 0.1);
    if (this.kind === 'blackout') this.grid.update(this.darkT);
    const ease = Math.min(1, dt * 0.8);
    this.floodLevel += ((this.kind === 'flood' ? 1 : 0) - this.floodLevel) * ease;
    if (this.floodLevel < 0.002) this.floodLevel = 0;
    this.fogLevel += ((this.kind === 'fog' ? 1 : 0) - this.fogLevel) * ease;
    if (this.fogLevel < 0.002) this.fogLevel = 0;
    this.stepFireworks(dt);
    this.stepLanterns();
  }

  private emit(s: Spark, hex: string): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_SPARKS;
    this.sparks[i] = s;
    this.tint.set(hex);
    this.col.set([this.tint.r, this.tint.g, this.tint.b, 1], i * 4);
  }

  private stepFireworks(dt: number): void {
    const on = this.kind === 'fireworks' && !this.hidden;
    this.points.visible = on;
    if (!on) return;
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = this.rng.range(0.22, 0.55);
      const life = this.rng.range(1.1, 1.6);
      this.emit(
        {
          x: this.rng.range(-30, 30), y: 6, z: this.rng.range(-30, 30),
          vx: this.rng.range(-1, 1), vy: this.rng.range(23, 29), vz: this.rng.range(-1, 1),
          life, max: life, rocket: true
        },
        '#ffd98a'
      );
    }
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = this.sparks[i];
      if (!s) {
        this.col[i * 4 + 3] = 0;
        continue;
      }
      s.life -= dt;
      s.vy -= (s.rocket ? 6 : 3.2) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.life <= 0) {
        this.sparks[i] = null;
        this.col[i * 4 + 3] = 0;
        if (s.rocket) this.burst(s);
        continue;
      }
      this.pos.set([s.x, s.y, s.z], i * 3);
      this.col[i * 4 + 3] = s.rocket ? 1 : Math.min(1, (s.life / s.max) * 1.6);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  private burst(at: Spark): void {
    const hex = this.rng.pick(COLORS);
    const speed = this.rng.range(5, 9);
    for (let k = 0; k < 130; k++) {
      const a = this.rng.next() * Math.PI * 2;
      const u = this.rng.range(-1, 1);
      const q = Math.sqrt(1 - u * u) * speed;
      const life = this.rng.range(1, 2);
      this.emit(
        { x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * q, vy: u * speed, vz: Math.sin(a) * q, life, max: life, rocket: false },
        hex
      );
    }
  }

  private stepLanterns(): void {
    const on = this.kind === 'market' && !this.hidden && this.openPlazas.length > 0;
    this.lanterns.visible = on;
    if (!on) return;
    for (let i = 0; i < MAX_LANTERNS; i++) {
      const s = this.openPlazas[i % this.openPlazas.length];
      const a = i * 2.399963;
      const r = Math.max(s.w, s.d) * 0.6 * Math.sqrt(((i * 0.618) % 1) * 0.9 + 0.1);
      this.dummy.position.set(
        s.x + Math.cos(a) * r,
        s.y + 3 + Math.sin(this.time * 1.3 + i) * 0.18 + (i % 5) * 0.6,
        s.z + Math.sin(a) * r
      );
      this.dummy.updateMatrix();
      this.lanterns.setMatrixAt(i, this.dummy.matrix);
    }
    this.lanterns.instanceMatrix.needsUpdate = true;
  }
}
