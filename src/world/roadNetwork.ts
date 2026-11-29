/** Tracé des routes : masque de cellules + segments (runs) pour le trafic. */
import type { RNG } from '../core/rng';
import { CELL, GRID, WATER_LEVEL } from '../types';

export interface Run {
  axis: 'x' | 'z';
  line: number;
  from: number;
  to: number;
  level: number;
}

export interface RoadPlan {
  mask: Uint8Array;
  runs: Run[];
}

/** Trace des routes EW/NS sinueuses ; les cellules route sont haussées hors de l'eau. */
export function planRoads(heights: Int16Array, rng: RNG): RoadPlan {
  const mask = new Uint8Array(GRID * GRID);
  const idx = (x: number, z: number) => z * GRID + x;

  const inBounds = (x: number, z: number) => x >= 0 && z >= 0 && x < GRID && z < GRID;

  const mark = (x: number, z: number, travelAxis: 'x' | 'z'): void => {
    if (!inBounds(x, z)) return;
    const i = idx(x, z);
    if (mask[i]) return;
    mask[i] = 1;
    const samples: number[] = [];
    for (let d = -2; d <= 2; d++) {
      const px = travelAxis === 'x' ? x : x + d;
      const pz = travelAxis === 'x' ? z + d : z;
      if (inBounds(px, pz)) {
        samples.push(heights[idx(px, pz)]);
      }
    }
    samples.sort((a, b) => a - b);
    const median = samples[Math.floor(samples.length / 2)];
    heights[i] = Math.max(WATER_LEVEL, median);
  };

  const carveEW = (zOf: (x: number) => number): void => {
    let prev = Math.max(1, Math.min(GRID - 2, zOf(0)));
    for (let x = 0; x < GRID; x++) {
      const z = Math.max(1, Math.min(GRID - 2, zOf(x)));
      const stepDir = z > prev ? 1 : -1;
      for (let zz = prev; stepDir > 0 ? zz <= z : zz >= z; zz += stepDir) {
        mark(x, zz, 'x');
      }
      prev = z;
    }
  };

  const carveNS = (xOf: (z: number) => number): void => {
    let prev = Math.max(1, Math.min(GRID - 2, xOf(0)));
    for (let z = 0; z < GRID; z++) {
      const x = Math.max(1, Math.min(GRID - 2, xOf(z)));
      const stepDir = x > prev ? 1 : -1;
      for (let xx = prev; stepDir > 0 ? xx <= x : xx >= x; xx += stepDir) {
        mark(xx, z, 'z');
      }
      prev = x;
    }
  };

  const baseZ = Math.round(GRID * (0.32 + rng.next() * 0.28));
  const ampZ = 2 + rng.next() * 3;
  const fZ = 0.1 + rng.next() * 0.06;
  const phZ = rng.next() * Math.PI * 2;
  carveEW(
    (x) => Math.round(baseZ + Math.sin(x * fZ + phZ) * ampZ + Math.sin(x * 0.023 + phZ * 1.7) * 1.5)
  );

  if (rng.chance(0.5)) {
    const baseZ2raw = GRID * (0.55 + rng.next() * 0.3);
    const baseZ2 = Math.abs(baseZ2raw - baseZ) < 6 ? baseZ + 10 : baseZ2raw;
    const ampZ2 = 1.6 + rng.next() * 2.4;
    const fZ2 = 0.12 + rng.next() * 0.06;
    const phZ2 = rng.next() * Math.PI * 2;
    carveEW(
      (x) => Math.round(baseZ2 + Math.sin(x * fZ2 + phZ2) * ampZ2 + Math.sin(x * 0.03 + phZ2) * 1.1)
    );
  }

  let ax = 2 + Math.floor(rng.next() * 4);
  while (ax < GRID - 2) {
    const ampX = 1 + rng.next() * 1.8;
    const fX = 0.11 + rng.next() * 0.05;
    const phX = rng.next() * Math.PI * 2;
    carveNS((z) => Math.round(ax + Math.sin(z * fX + phX) * ampX));
    ax += 6 + Math.floor(rng.next() * 5);
  }

  const runs = extractRuns(mask, heights);
  return { mask, runs };
}

export function extractRuns(mask: Uint8Array, heights: Int16Array): Run[] {
  const size = Math.sqrt(mask.length);
  const runs: Run[] = [];
  const idx = (x: number, z: number) => z * size + x;

  for (let z = 0; z < size; z++) {
    let x = 0;
    while (x < size) {
      if (!mask[idx(x, z)]) {
        x++;
        continue;
      }
      let j = x;
      while (j < size && mask[idx(j, z)]) j++;
      if (j - x >= 6) {
        runs.push({
          axis: 'x',
          line: z,
          from: x,
          to: j - 1,
          level: avgLevel(heights, size, x, z, j - 1, z)
        });
      }
      x = j;
    }
  }

  for (let x = 0; x < size; x++) {
    let z = 0;
    while (z < size) {
      if (!mask[idx(x, z)]) {
        z++;
        continue;
      }
      let j = z;
      while (j < size && mask[idx(x, j)]) j++;
      if (j - z >= 6) {
        runs.push({
          axis: 'z',
          line: x,
          from: z,
          to: j - 1,
          level: avgLevel(heights, size, x, z, x, j - 1)
        });
      }
      z = j;
    }
  }

  return runs;
}

function avgLevel(heights: Int16Array, size: number, x0: number, z0: number, x1: number, z1: number): number {
  let sum = 0;
  let n = 0;
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      sum += heights[z * size + x];
      n++;
    }
  }
  return Math.max(WATER_LEVEL, Math.round(sum / Math.max(1, n)));
}

export function runWorldLength(run: Run): number {
  return (run.to - run.from + 1) * CELL;
}
