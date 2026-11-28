/** Plan 2D : eau, routes, rail, métro, train, quartiers. */
import { CELL, GRID, HALF } from '../types';
import type { CityModel, DistrictSpot } from '../world/city';

/** Pixel normalisé (0–1) du plan → XZ monde. */
export function worldFromMinimap(u: number, v: number): { x: number; z: number } {
  return {
    x: u * GRID * CELL - HALF,
    z: v * GRID * CELL - HALF
  };
}

/** Quartier le plus proche du clic, ou null si trop loin. */
export function pickDistrict(
  spots: readonly DistrictSpot[],
  x: number,
  z: number,
  maxDist = 22
): DistrictSpot | null {
  let best: DistrictSpot | null = null;
  let bestD = maxDist;
  for (const s of spots) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function paintMinimap(
  canvas: HTMLCanvasElement,
  model: CityModel | null,
  ink: boolean,
  night: boolean
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const paper = night ? '#141416' : '#eae8e4';
  const water = ink ? '#9aa3ad' : '#5a8aa0';
  const road = ink ? '#2a2a2c' : '#c4b9a4';
  const rail = '#e24a2e';
  const metro = '#7a6cff';
  const train = '#ffc233';

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  if (!model) return;

  const cell = w / GRID;
  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const i = z * GRID + x;
      if (model.minimapRoads[i]) {
        ctx.fillStyle = road;
        ctx.fillRect(x * cell, z * cell, cell + 0.5, cell + 0.5);
      } else if (model.minimapWater[i]) {
        ctx.fillStyle = water;
        ctx.fillRect(x * cell, z * cell, cell + 0.5, cell + 0.5);
      }
    }
  }

  if (model.railRx > 0) {
    ctx.strokeStyle = rail;
    ctx.lineWidth = Math.max(1.2, cell * 0.45);
    ctx.beginPath();
    const cx = w / 2;
    const cz = h / 2;
    const world = GRID * CELL;
    const sx = (model.railRx / world) * w;
    const sz = (model.railRz / world) * h;
    ctx.ellipse(cx, cz, sx, sz, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (model.train) {
      const a = model.train.phase;
      ctx.fillStyle = train;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * sx, cz + Math.sin(a) * sz, Math.max(2, cell * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (model.metroRect) {
    const r = model.metroRect;
    ctx.fillStyle = metro;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(r.x * cell, r.z * cell, r.s * cell, r.s * cell);
    ctx.globalAlpha = 1;
  }

  const world = GRID * CELL;
  const mark = night ? '#e6e3dc' : '#1a1a1c';
  const accent = '#ff4300';
  for (const d of model.districts) {
    const px = ((d.x + HALF) / world) * w;
    const pz = ((d.z + HALF) / world) * h;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(px, pz, Math.max(2.2, cell * 0.55), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = mark;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
