/** Voitures instanciées qui circulent sur les runs de route. */
import * as THREE from 'three';
import type { RNG } from '../core/rng';
import { CELL, HALF, STEP } from '../types';
import type { Palette } from './palettes';
import type { Run } from '../world/roadNetwork';
import { runWorldLength } from '../world/roadNetwork';

const MAX_CARS = 220;
const CAR_COLORS = ['#f5f2ea', '#22262e', 'accent', '#c94f3d'];

interface Car {
  run: Run;
  dir: 1 | -1;
  t: number;
  speed: number;
}

export class Traffic {
  private mesh: THREE.InstancedMesh;
  private mat: THREE.MeshStandardMaterial;
  private cars: Car[] = [];
  private runs: Run[] = [];
  private rng: RNG;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  private enabled = true;
  private hidden = false;
  private busy = 1;
  private waterHeight = -Infinity;
  private stalled = 0;

  setWaterHeight(y: number): void {
    this.waterHeight = y;
  }

  get floodedCount(): number {
    return this.stalled;
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) this.mesh.visible = false;
  }

  setHidden(v: boolean): void {
    this.hidden = v;
    if (v) this.mesh.visible = false;
  }

  setBusy(k: number): void {
    this.busy = Math.min(1, Math.max(0, k));
  }

  setNight(mix: number, glow = '#ffd98a'): void {
    this.mat.emissive.set(glow);
    this.mat.emissiveIntensity = mix * 0.55;
  }

  constructor(scene: THREE.Scene, rng: RNG) {
    this.rng = rng;
    const geo = new THREE.BoxGeometry(0.55, 0.24, 0.3);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.1,
      flatShading: true
    });
    this.mat = mat;
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_CARS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.userData.persistent = true;
    for (let i = 0; i < MAX_CARS; i++) this.mesh.setColorAt(i, this.color.set('#ffffff'));
    scene.add(this.mesh);
  }

  pose(i: number, out: THREE.Vector3): THREE.Vector3 | null {
    if (!this.enabled || this.hidden || this.mesh.count === 0) return null;
    const m = new THREE.Matrix4();
    this.mesh.getMatrixAt(i % this.mesh.count, m);
    return out.setFromMatrixPosition(m);
  }

  get count(): number {
    return this.cars.length;
  }

  attach(runs: Run[], palette: Palette, targetCount: number, parent?: THREE.Object3D): void {
    if (parent && this.mesh.parent !== parent) parent.add(this.mesh);
    this.runs = runs.filter((r) => runWorldLength(r) > 10);
    this.cars = [];
    if (this.runs.length === 0) {
      this.mesh.count = 0;
      this.mesh.visible = false;
      return;
    }

    for (let i = 0; i < MAX_CARS; i++) {
      const colorKey = CAR_COLORS[i % CAR_COLORS.length];
      const hex = colorKey === 'accent' ? palette.accent : colorKey;
      this.mesh.setColorAt(i, this.color.set(hex));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    const n = Math.min(MAX_CARS, Math.max(12, targetCount));
    for (let i = 0; i < n; i++) {
      this.cars.push({
        run: this.rng.pick(this.runs),
        dir: this.rng.chance(0.5) ? 1 : -1,
        t: this.rng.next(),
        speed: this.rng.range(2.6, 6.5)
      });
    }
    this.mesh.count = this.cars.length;
  }

  update(dt: number): void {
    this.stalled = 0;
    if (!this.enabled || this.hidden || this.cars.length === 0) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    const n = Math.max(0, Math.floor(this.cars.length * this.busy));
    this.mesh.count = n;

    for (let i = 0; i < n; i++) {
      const car = this.cars[i];
      const len = runWorldLength(car.run);
      const roadHeight = (car.run.level + 1) * STEP;
      if (this.waterHeight >= roadHeight) this.stalled++;
      else car.t += (car.dir * car.speed * dt) / len;
      car.t = ((car.t % 1) + 1) % 1;

      const startX = car.run.from * CELL - HALF;
      const endX = (car.run.to + 1) * CELL - HALF;
      let x: number;
      let z: number;
      if (car.run.axis === 'x') {
        x = startX + car.t * (endX - startX);
        z = (car.run.line + 0.5) * CELL - HALF + car.dir * 0.42;
      } else {
        z = startX + car.t * (endX - startX);
        x = (car.run.line + 0.5) * CELL - HALF - car.dir * 0.42;
      }
      const y = roadHeight + 0.16;

      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(0, car.run.axis === 'x' ? 0 : Math.PI / 2, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
