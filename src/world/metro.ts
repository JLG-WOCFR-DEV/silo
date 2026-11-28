/** Fosse de métro en coupe + navette qui circule sur les niveaux. */
import * as THREE from 'three';
import type { RNG } from '../core/rng';
import { CELL, GRID, HALF, STEP } from '../types';
import { box, cyl } from '../architecture/builder';
import type { GeoBuckets } from '../architecture/builder';

export interface MetroPit {
  skip: Set<number>;
  px: number;
  pz: number;
  size: number;
  levels: number;
}

const PIT_SIZE = 5;
const LV_H = 1.5;

export function planMetroPit(heights: Int16Array, roadMask: Uint8Array, rng: RNG): MetroPit | null {
  for (let attempt = 0; attempt < 60; attempt++) {
    const px = 2 + Math.floor(rng.next() * (GRID - PIT_SIZE - 4));
    const pz = 2 + Math.floor(rng.next() * (GRID - PIT_SIZE - 4));
    let ok = true;
    for (let z = pz; z < pz + PIT_SIZE && ok; z++) {
      for (let x = px; x < px + PIT_SIZE; x++) {
        const i = z * GRID + x;
        if (roadMask[i] === 1 || heights[i] < 1) {
          ok = false;
          break;
        }
      }
    }
    if (ok) {
      const skip = new Set<number>();
      for (let z = pz; z < pz + PIT_SIZE; z++) {
        for (let x = px; x < px + PIT_SIZE; x++) {
          skip.add(z * GRID + x);
        }
      }
      return { skip, px, pz, size: PIT_SIZE, levels: rng.chance(0.4) ? 2 : 1 };
    }
  }
  return null;
}

export function buildMetroPit(b: GeoBuckets, pit: MetroPit, heights: Int16Array, rng: RNG): number {
  const cx = (pit.px + pit.size / 2) * CELL - HALF;
  const cz = (pit.pz + pit.size / 2) * CELL - HALF;
  const span = pit.size * CELL - 0.5;
  const floorY = STEP - 0.5 - pit.levels * LV_H;

  box(b, 'dark', cx, floorY - 0.15, cz, span, 0.3, span, 0.7);

  for (let k = 1; k <= pit.levels; k++) {
    const yk = STEP - k * LV_H;
    box(b, 'secondary', cx, yk, cz, span, 0.12, span, 0.9);

    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      box(
        b,
        'dark',
        cx + (span / 2 - 0.3) * sx,
        (floorY + yk) / 2,
        cz + (span / 2 - 0.3) * sz,
        0.16,
        yk - floorY,
        0.16,
        0.8
      );
    }

    for (const sz of [-1, 1]) {
      box(b, 'glass', cx, yk + 0.42, cz + sz * 0.62, span - 0.6, 0.5, 0.55, 0.95);
      box(b, 'dark', cx, yk + 0.62, cz + sz * 0.62, span - 0.6, 0.08, 0.3, 0.85);
    }
  }

  const topY = STEP - pit.levels * LV_H;
  box(b, 'dark', cx, topY + 0.08, cz - span / 2 + 0.22, span - 0.4, 0.12, 0.55, 0.85);
  box(b, 'secondary', cx, topY + 0.22, cz - span / 2 + 0.22, span - 0.8, 0.08, 0.4, 0.95);
  const kioskX = cx + span / 2 + 0.85;
  box(b, 'dark', kioskX, STEP + 0.55, cz, 0.7, 1.1, 0.7, 0.88);
  box(b, 'accent', kioskX, STEP + 1.25, cz, 0.35, 0.18, 0.35, 1);
  cyl(b, 'glass', kioskX, STEP + 1.7, cz, 0.06, 0.06, 0.7, 6, 1);

  const cars = 2 + Math.floor(rng.next() * 2);
  for (let i = 0; i < cars; i++) {
    box(
      b,
      i === 0 ? 'accent' : 'secondary',
      cx - 1.1 + i * 1.0,
      topY + 0.75,
      cz + 0.62,
      0.92,
      0.5,
      0.5,
      0.95
    );
  }

  void heights;
  return pit.levels;
}

export function metroSectionLines(pit: MetroPit): THREE.BufferGeometry {
  const pos: number[] = [];
  const x0 = pit.px * CELL - HALF;
  const x1 = (pit.px + pit.size) * CELL - HALF;
  const z0 = pit.pz * CELL - HALF;
  const z1 = (pit.pz + pit.size) * CELL - HALF;
  const floorY = STEP - 0.5 - pit.levels * LV_H;
  const corners: Array<readonly [number, number]> = [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1]
  ];
  for (const [x, z] of corners) {
    pos.push(x, STEP, z, x, floorY, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

export interface MetroShuttle {
  group: THREE.Group;
  update(dt: number): void;
}

export function buildMetroShuttle(
  pit: MetroPit,
  matFor: (slot: 'primary' | 'secondary' | 'accent' | 'glass' | 'dark') => THREE.Material
): MetroShuttle {
  const group = new THREE.Group();
  const cx = (pit.px + pit.size / 2) * CELL - HALF;
  const cz = (pit.pz + pit.size / 2) * CELL - HALF;
  const topY = STEP - pit.levels * LV_H;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.12, 0.4), matFor('dark'));
  chassis.position.y = 0.06;
  group.add(chassis);
  for (const dx of [-0.92, 0, 0.92]) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.3, 0.42), matFor('accent'));
    car.position.set(dx, 0.28, 0);
    group.add(car);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.09, 0.44), matFor('glass'));
    win.position.set(dx, 0.34, 0);
    group.add(win);
  }
  for (const dx of [-1.38, 1.38]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.2), matFor('secondary'));
    light.position.set(dx, 0.22, 0);
    group.add(light);
  }

  group.position.set(cx, topY + 0.5, cz);

  const travel = pit.size * CELL - 1.6;
  const speed = 2.3;
  const moveDur = travel / speed;
  let t = Math.random() * (moveDur + 5);
  const cycle = moveDur * 2 + 9;
  const smooth = (u: number): number => u * u * (3 - 2 * u);

  function place(): number {
    if (t < moveDur) return -travel / 2 + smooth(t / moveDur) * travel;
    if (t < moveDur + 4.5) return travel / 2;
    if (t < moveDur * 2 + 4.5) return travel / 2 - smooth((t - moveDur - 4.5) / moveDur) * travel;
    return -travel / 2;
  }

  return {
    group,
    update(dt: number): void {
      t = (t + dt) % cycle;
      const prev = group.position.x;
      const x = cx + place();
      group.position.x = x;
      const v = x - prev;
      group.rotation.z = Math.abs(v) > 1e-5 ? Math.sin(t * 7) * 0.012 : 0;
      group.visible = true;
    }
  };
}
