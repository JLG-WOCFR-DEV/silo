/** Fabriques « antiques » (aqueducs, etc.) quand le secteur est ANTIQUE. */
import * as THREE from 'three';
import type { RNG } from '../core/rng';
import { CELL, GRID, HALF, STEP } from '../types';
import { box, cyl, shade } from '../architecture/builder';
import type { GeoBuckets } from '../architecture/builder';
import type { Run } from './roadNetwork';

function sh(rng: RNG): number {
  return rng.range(0.92, 1.06);
}

function archTorus(
  b: GeoBuckets,
  slot: Parameters<GeoBuckets['add']>[0],
  x: number,
  y: number,
  z: number,
  R: number,
  tube: number,
  alongZ: boolean,
  s: number
): void {
  const t = new THREE.TorusGeometry(R, tube, 6, 12, Math.PI);
  if (alongZ) t.rotateY(Math.PI / 2);
  t.translate(x, y, z);
  b.add(slot, shade(t, s));
}

function terrainTop(heights: Int16Array, x: number, z: number): number {
  const xi = Math.max(0, Math.min(GRID - 1, Math.round((x + HALF) / CELL - 0.5)));
  const zi = Math.max(0, Math.min(GRID - 1, Math.round((z + HALF) / CELL - 0.5)));
  return (heights[zi * GRID + xi] + 1) * STEP;
}

function buildAqueduct(b: GeoBuckets, heights: Int16Array, run: Run, rng: RNG): void {
  const alongZ = run.axis === 'z';
  const H = 2.3;
  const pierW = 0.5;
  const step = 2;
  const from = run.from;
  const to = run.to;
  const fixed = (run.line + 0.5) * CELL - HALF;

  const piers: number[] = [];
  for (let c = from; c <= to; c += step) {
    const t = c * CELL - HALF + CELL / 2;
    const x = alongZ ? fixed : t;
    const z = alongZ ? t : fixed;
    const y0 = terrainTop(heights, x, z);
    box(b, 'secondary', x, y0 + H / 2, z, pierW, H, pierW, sh(rng));
    box(b, 'dark', x, y0 + 0.12, z, pierW + 0.18, 0.24, pierW + 0.18, 0.85);
    piers.push(c);
  }
  if (piers.length < 2) return;

  const capY: number[] = [];
  for (const c of piers) {
    const t = c * CELL - HALF + CELL / 2;
    const x = alongZ ? fixed : t;
    const z = alongZ ? t : fixed;
    capY.push(terrainTop(heights, x, z) + H);
  }

  const channelW = 0.9;
  for (let i = 0; i < piers.length - 1; i++) {
    const c0 = piers[i];
    const c1 = piers[i + 1];
    const mid = (c0 + c1) / 2;
    const t = mid * CELL - HALF + CELL / 2;
    const x = alongZ ? fixed : t;
    const z = alongZ ? t : fixed;
    const y = (capY[i] + capY[i + 1]) / 2;
    const len = (c1 - c0) * CELL - pierW;
    const R = len / 2 - 0.05;

    archTorus(b, 'secondary', x, y, z, R, 0.16, alongZ, sh(rng));
    for (const s of [-1, 1]) {
      const wx = alongZ ? fixed + s * channelW * 0.5 : x;
      const wz = alongZ ? z : fixed + s * channelW * 0.5;
      box(
        b,
        'secondary',
        wx,
        y + R * 0.55,
        wz,
        alongZ ? channelW : len,
        R * 1.1,
        alongZ ? len : channelW,
        0.9
      );
    }
    box(
      b,
      'dark',
      x,
      y + R * 1.1 + 0.08,
      z,
      alongZ ? channelW + 0.24 : len + 0.2,
      0.16,
      alongZ ? len + 0.2 : channelW + 0.24,
      0.85
    );
  }
}

function buildStreetArch(
  b: GeoBuckets,
  heights: Int16Array,
  roadCells: Array<readonly [number, number]>,
  rng: RNG
): void {
  if (roadCells.length === 0) return;
  const [cx, cz] = rng.pick(roadCells);
  const x = (cx + 0.5) * CELL - HALF;
  const z = (cz + 0.5) * CELL - HALF;
  const y0 = terrainTop(heights, x, z);
  const alongX = rng.chance(0.5);
  const H = 1.7;
  const R = CELL * 0.52;

  for (const s of [-1, 1]) {
    const px = alongX ? x + s * (R + 0.22) : x;
    const pz = alongX ? z : z + s * (R + 0.22);
    box(b, 'secondary', px, y0 + H / 2, pz, alongX ? 0.44 : 0.9, H, alongX ? 0.9 : 0.44, sh(rng));
  }
  archTorus(b, 'secondary', x, y0 + H, z, R, 0.2, !alongX, sh(rng));
  box(
    b,
    'secondary',
    x,
    y0 + H + R + 0.25,
    z,
    alongX ? R * 2 + 0.7 : 1.1,
    0.5,
    alongX ? 1.1 : R * 2 + 0.7,
    0.95
  );
  box(
    b,
    'accent',
    x,
    y0 + H + R + 0.62,
    z,
    alongX ? 0.3 : 0.4,
    0.26,
    alongX ? 0.4 : 0.3,
    1
  );
}

function buildColonnade(
  b: GeoBuckets,
  heights: Int16Array,
  rng: RNG,
  built: Set<string>
): void {
  for (let attempt = 0; attempt < 30; attempt++) {
    const cx = 3 + Math.floor(rng.next() * (GRID - 6));
    const cz = 3 + Math.floor(rng.next() * (GRID - 6));
    if (built.has(`${cx},${cz}`)) continue;
    const n = 5 + Math.floor(rng.next() * 4);
    const alongX = rng.chance(0.5);
    const r = rng.range(0.14, 0.2);
    const colH = rng.range(1.6, 2.4);
    const cols: Array<readonly [number, number, number]> = [];
    let ok = true;
    for (let i = 0; i < n; i++) {
      const x = alongX ? (cx + i) * CELL - HALF + CELL / 2 : cx * CELL - HALF + CELL / 2;
      const z = alongX ? cz * CELL - HALF + CELL / 2 : (cz + i) * CELL - HALF + CELL / 2;
      if (terrainTop(heights, x, z) < STEP * 1.5) {
        ok = false;
        break;
      }
      cols.push([x, z, terrainTop(heights, x, z)]);
    }
    if (!ok || cols.length < 4) continue;

    let intact = 0;
    for (let i = 0; i < cols.length; i++) {
      const [x, z, y0] = cols[i];
      const broken = rng.chance(0.3);
      const h = broken ? colH * rng.range(0.25, 0.5) : colH;
      cyl(b, 'secondary', x, y0 + h / 2, z, r * 0.85, r, h, 8, sh(rng));
      if (!broken) {
        box(b, 'dark', x, y0 + 0.08, z, r * 3, 0.16, r * 3, 0.85);
        intact++;
      }
    }
    if (intact >= 3) {
      const beamLen = (intact - 1) * CELL;
      const [x0, z0, y00] = cols[0];
      box(
        b,
        'secondary',
        alongX ? x0 + (beamLen / 2) : x0,
        y00 + colH + 0.14,
        alongX ? z0 : z0 + beamLen / 2,
        alongX ? beamLen : 0.5,
        0.28,
        alongX ? 0.5 : beamLen,
        0.95
      );
    }
    return;
  }
}

function buildPortico(
  b: GeoBuckets,
  heights: Int16Array,
  rng: RNG,
  built: Set<string>
): void {
  for (let attempt = 0; attempt < 30; attempt++) {
    const cx = 4 + Math.floor(rng.next() * (GRID - 8));
    const cz = 4 + Math.floor(rng.next() * (GRID - 8));
    if (built.has(`${cx},${cz}`)) continue;
    const alongX = rng.chance(0.5);
    const n = 4;
    const H = 1.5;
    const R = CELL * 0.42;
    const y0 = terrainTop(
      heights,
      alongX ? (cx + n / 2) * CELL - HALF : cx * CELL - HALF,
      alongX ? cz * CELL - HALF : (cz + n / 2) * CELL - HALF
    );
    if (y0 < STEP * 1.5) continue;

    for (let i = 0; i <= n; i++) {
      const t = (cx + i * 0.9) * CELL - HALF;
      const x = alongX ? t : cx * CELL - HALF;
      const z = alongX ? cz * CELL - HALF : (cz + i * 0.9) * CELL - HALF;
      box(b, 'secondary', x, y0 + H / 2, z, alongX ? 0.4 : 0.8, H, alongX ? 0.8 : 0.4, sh(rng));
      if (i < n) {
        const mx = alongX ? (cx + i * 0.9 + 0.45) * CELL - HALF : cx * CELL - HALF;
        const mz = alongX ? cz * CELL - HALF : (cz + i * 0.9 + 0.45) * CELL - HALF;
        archTorus(b, 'secondary', mx, y0 + H, mz, R, 0.15, !alongX, sh(rng));
      }
    }
    const len = n * 0.9 * CELL;
    box(
      b,
      'secondary',
      alongX ? (cx + n * 0.45) * CELL - HALF : cx * CELL - HALF,
      y0 + H + R + 0.2,
      alongX ? cz * CELL - HALF : (cz + n * 0.45) * CELL - HALF,
      alongX ? len : 1.0,
      0.4,
      alongX ? 1.0 : len,
      0.95
    );
    return;
  }
}

export function buildAntiqueWorks(
  b: GeoBuckets,
  heights: Int16Array,
  runs: Run[],
  roadMask: Uint8Array,
  rng: RNG,
  built: Set<string>
): void {
  let longest: Run | null = null;
  for (const r of runs) {
    if (!longest || r.to - r.from > longest.to - longest.from) longest = r;
  }
  if (longest && longest.to - longest.from > 8) {
    buildAqueduct(b, heights, longest, rng);
  }

  const roadCells: Array<readonly [number, number]> = [];
  for (let z = 1; z < GRID - 1; z++) {
    for (let x = 1; x < GRID - 1; x++) {
      if (roadMask[z * GRID + x] === 1) roadCells.push([x, z]);
    }
  }
  buildStreetArch(b, heights, roadCells, rng);

  const extras = 1 + Math.floor(rng.next() * 2);
  for (let i = 0; i < extras; i++) {
    if (rng.chance(0.5)) buildColonnade(b, heights, rng, built);
    else buildPortico(b, heights, rng, built);
  }
}
