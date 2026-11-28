/** Fumée des cheminées industrielles (billboards orientés caméra). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RNG } from '../core/rng';

export interface StackEmitter {
  x: number;
  y: number;
  z: number;
  /** Chronologie : année de l'usine (absent = toujours là). */
  year?: number;
}

interface Particle {
  ex: number;
  ey: number;
  ez: number;
  ox: number;
  oy: number;
  oz: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  seed: number;
  wx: number;
  wy: number;
  wz: number;
  scl: number;
}

const PER_STACK = 14;
const MAX_PARTICLES = 140;

function puffGeo(): THREE.BufferGeometry {
  const disc = new THREE.CircleGeometry(0.5, 9);
  disc.translate(0, 0, 0);
  const g = mergeGeometries([disc], false) ?? new THREE.PlaneGeometry(1, 1);
  return g;
}

export class SmokeField {
  private mesh: THREE.InstancedMesh;
  private mat: THREE.MeshStandardMaterial;
  private particles: Particle[] = [];
  private stacks: StackEmitter[] = [];
  private rng: RNG;
  private dummy = new THREE.Object3D();
  private time = 0;
  private enabled = true;
  private hidden = false;

  constructor(scene: THREE.Scene, rng: RNG) {
    this.rng = rng;
    this.mat = new THREE.MeshStandardMaterial({
      color: '#e8e4da',
      roughness: 1,
      metalness: 0,
      emissive: new THREE.Color('#000000'),
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    });
    this.mesh = new THREE.InstancedMesh(puffGeo(), this.mat, MAX_PARTICLES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.userData.persistent = true;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) this.mesh.visible = false;
  }

  setHidden(v: boolean): void {
    this.hidden = v;
    if (v) this.mesh.visible = false;
  }

  setNight(mix: number): void {
    this.mat.color.setStyle('#e8e4da');
    const dark = new THREE.Color('#39404c').lerp(new THREE.Color('#e8e4da'), 1 - mix * 0.75);
    this.mat.color.copy(dark);
  }

  attach(stacks: StackEmitter[]): void {
    this.stacks = stacks.slice(0, 10);
    this.particles = [];
    const want = Math.min(MAX_PARTICLES, this.stacks.length * PER_STACK);
    for (let i = 0; i < want; i++) {
      const s = this.stacks[i % this.stacks.length];
      const p: Particle = {
        ex: s.x,
        ey: s.y,
        ez: s.z,
        ox: 0,
        oy: 0,
        oz: 0,
        vx: this.rng.range(0.1, 0.35),
        vy: this.rng.range(0.55, 0.95),
        vz: this.rng.range(-0.12, 0.12),
        age: this.rng.next() * 6,
        life: this.rng.range(5, 7.5),
        seed: this.rng.next() * Math.PI * 2,
        wx: s.x,
        wy: s.y,
        wz: s.z,
        scl: 0
      };
      this.particles.push(p);
    }
    this.mesh.count = this.particles.length;
    this.mesh.visible = false;
  }

  update(dt: number): void {
    if (!this.enabled || this.hidden || this.particles.length === 0) {
      this.mesh.visible = false;
      return;
    }
    this.time += dt;
    this.mesh.visible = true;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        const s = this.stacks[i % this.stacks.length];
        p.ex = s.x;
        p.ey = s.y;
        p.ez = s.z;
        p.age = 0;
        p.seed = this.rng.next() * Math.PI * 2;
      }
      const t = p.age;
      const tn = t / p.life;
      p.ox += p.vx * dt;
      p.oy += p.vy * dt * (1 - t / (p.life * 1.6));
      p.oz += p.vz * dt + Math.sin(this.time * 0.7 + p.seed) * dt * 0.18;

      const wob = Math.sin(this.time * 1.3 + p.seed) * 0.05;
      const env = Math.max(
        0,
        Math.min(1, Math.min(tn / 0.09, (1 - tn) / 0.16))
      );
      p.wx = p.ex + p.ox + wob;
      p.wy = p.ey + p.oy;
      p.wz = p.ez + p.oz;
      p.scl = (0.07 + tn * 0.3) * env;
    }
  }

  orient(camQuat: THREE.Quaternion): void {
    if (!this.mesh.visible) return;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      this.dummy.position.set(p.wx, p.wy, p.wz);
      this.dummy.quaternion.copy(camQuat);
      this.dummy.scale.setScalar(Math.max(0.001, p.scl));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
