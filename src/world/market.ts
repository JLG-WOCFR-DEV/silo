/** Place de marché : dalle, stalles, auvents, kiosque. */
import type { RNG } from '../core/rng';
import { CELL, HALF, STEP } from '../types';
import { box, cyl } from '../architecture/builder';
import type { GeoBuckets } from '../architecture/builder';
import type { Parcel } from './parcels';

export interface Plaza {
  x: number;
  z: number;
  y: number;
  w: number;
  d: number;
  year?: number;
}

const AWNING: Array<'accent' | 'primary' | 'secondary'> = ['accent', 'primary', 'secondary'];

export function buildMarket(b: GeoBuckets, parcel: Parcel, rng: RNG, maxLvl: number): Plaza {
  const wc = parcel.maxX - parcel.minX + 1;
  const dc = parcel.maxZ - parcel.minZ + 1;
  const cx = ((parcel.minX + parcel.maxX + 1) / 2) * CELL - HALF;
  const cz = ((parcel.minZ + parcel.maxZ + 1) / 2) * CELL - HALF;
  const w = Math.max(2.4, wc * CELL - 0.55);
  const d = Math.max(2.4, dc * CELL - 0.55);
  const y = (maxLvl + 1) * STEP;

  box(b, 'secondary', cx, y + 0.04, cz, w, 0.08, d, 0.92);
  box(b, 'dark', cx, y + 0.1, cz, w + 0.12, 0.06, d + 0.12, 0.78);

  const cols = Math.max(2, Math.min(4, Math.floor(w / 1.35)));
  const rows = Math.max(2, Math.min(3, Math.floor(d / 1.45)));
  const gapX = w / (cols + 1);
  const gapZ = d / (rows + 1);
  let n = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (row === Math.floor(rows / 2) && col === Math.floor(cols / 2)) continue;
      if (rng.chance(0.12)) continue;
      const sx = cx - w / 2 + gapX * (col + 1) + rng.range(-0.08, 0.08);
      const sz = cz - d / 2 + gapZ * (row + 1) + rng.range(-0.08, 0.08);
      const yaw = rng.chance(0.5) ? 0 : Math.PI / 2;
      const aw = rng.range(0.72, 0.95);
      const ad = rng.range(0.55, 0.72);
      box(b, 'dark', sx, y + 0.22, sz, aw, 0.28, ad, 0.88, yaw);
      const cloth = AWNING[n % AWNING.length];
      box(b, cloth, sx, y + 0.58, sz, aw + 0.12, 0.07, ad + 0.1, 1, yaw);
      cyl(b, 'dark', sx - 0.32, y + 0.42, sz - 0.22, 0.03, 0.03, 0.55, 4, 0.8);
      cyl(b, 'dark', sx + 0.32, y + 0.42, sz + 0.22, 0.03, 0.03, 0.55, 4, 0.8);
      if (rng.chance(0.7)) {
        box(b, 'primary', sx + rng.range(-0.15, 0.15), y + 0.4, sz, 0.22, 0.16, 0.18, 0.95, yaw);
      }
      n++;
    }
  }

  cyl(b, 'dark', cx, y + 0.16, cz, 0.42, 0.48, 0.18, 8, 0.85);
  cyl(b, 'glass', cx, y + 0.32, cz, 0.22, 0.28, 0.22, 8, 1);
  cyl(b, 'accent', cx, y + 0.7, cz, 0.04, 0.04, 0.55, 5, 1);

  const pw = w * 0.42;
  const pd = d * 0.32;
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ] as const) {
    cyl(b, 'dark', cx + (pw / 2) * sx, y + 0.7, cz + (pd / 2) * sz, 0.05, 0.06, 1.25, 5, 0.82);
  }
  box(b, 'dark', cx, y + 1.35, cz, pw + 0.2, 0.07, pd + 0.2, 0.88);
  box(b, 'accent', cx, y + 1.42, cz, pw, 0.05, pd, 1);

  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ] as const) {
    const px = cx + (w / 2 - 0.22) * sx;
    const pz = cz + (d / 2 - 0.22) * sz;
    cyl(b, 'dark', px, y + 0.55, pz, 0.035, 0.05, 1.05, 5, 0.85);
    box(b, 'accent', px, y + 1.12, pz, 0.16, 0.08, 0.16, 1);
  }

  return { x: cx, z: cz, y, w, d };
}
