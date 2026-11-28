/** Sol praticable et collisions pour la marche à hauteur de rue. */
import { CELL, GRID, HALF, STEP, WATER_LEVEL } from '../types';

export interface Pad {
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  /** Chronologie : année de construction (absent = toujours là). */
  year?: number;
}

export interface Obstacle {
  x: number;
  z: number;
  w: number;
  d: number;
  y0: number;
  y1: number;
  year?: number;
}

export interface WalkWorld {
  heights: Int16Array;
  roads: Uint8Array;
  /** Cellule → hauteur du tablier de pont. */
  decks: Map<number, number>;
  /** Cellules ouvertes (fosse du métro). */
  holes: Set<number>;
  pads: Pad[];
  obstacles: Obstacle[];
  /** Année affichée : ce qui n'est pas encore construit ne porte ni ne bloque (0 = tout). */
  era?: number;
}

const built = (w: WalkWorld, item: { year?: number }): boolean =>
  !w.era || item.year === undefined || item.year <= w.era;

const RADIUS = 0.12;
const BODY = 0.5;
const CLIMB = STEP + 0.2;

const inside = (r: { x: number; z: number; w: number; d: number }, x: number, z: number, m = 0): boolean =>
  Math.abs(x - r.x) <= r.w / 2 + m && Math.abs(z - r.z) <= r.d / 2 + m;

const DRONE_RADIUS = 0.4;
const FLIGHT_RADIUS = 62; // La spirale de la coque commence au-delà.

/** Volume libre autour du drone, avec tabliers traversables par-dessous. */
export function canFly(w: WalkWorld, x: number, y: number, z: number, water: number): boolean {
  const r = DRONE_RADIUS;
  if (x * x + z * z > FLIGHT_RADIUS ** 2 || y < water + r || y > 80) return false;
  const x0 = Math.max(0, Math.floor((x - r + HALF) / CELL));
  const x1 = Math.min(GRID - 1, Math.floor((x + r + HALF) / CELL));
  const z0 = Math.max(0, Math.floor((z - r + HALF) / CELL));
  const z1 = Math.min(GRID - 1, Math.floor((z + r + HALF) / CELL));
  for (let iz = z0; iz <= z1; iz++) {
    for (let ix = x0; ix <= x1; ix++) {
      const i = iz * GRID + ix;
      if (!w.holes.has(i) && w.heights[i] >= WATER_LEVEL && y < (w.heights[i] + 1) * STEP + r) return false;
      const deck = w.decks.get(i);
      if (deck !== undefined && Math.abs(y - deck) < r + 0.15) return false;
    }
  }
  for (const pad of w.pads) {
    if (Math.abs(y - pad.y) < r + 0.18 && built(w, pad) && inside(pad, x, z, r)) return false;
  }
  return !w.obstacles.some((o) => y + r > o.y0 && y - r < o.y1 && built(w, o) && inside(o, x, z, r));
}

/** Hauteur du sol, ou null (eau, fosse, hors carte). */
export function groundAt(w: WalkWorld, x: number, z: number): number | null {
  const ix = Math.floor((x + HALF) / CELL);
  const iz = Math.floor((z + HALF) / CELL);
  if (ix < 0 || iz < 0 || ix >= GRID || iz >= GRID) return null;
  const i = iz * GRID + ix;
  const deck = w.decks.get(i);
  if (deck !== undefined) return deck;
  if (w.holes.has(i) || w.heights[i] < WATER_LEVEL) return null;
  let y = (w.heights[i] + 1) * STEP;
  for (const p of w.pads) if (p.y > y && built(w, p) && inside(p, x, z)) y = p.y;
  return y;
}

/** Sol atteignable depuis `fromY` (marche d'un cran max, sans mur), sinon null. */
export function canStand(w: WalkWorld, x: number, z: number, fromY: number): number | null {
  const y = groundAt(w, x, z);
  if (y === null || y - fromY > CLIMB) return null;
  for (const o of w.obstacles) {
    if (o.y0 < y + BODY && o.y1 > y + 0.1 && built(w, o) && inside(o, x, z, RADIUS)) return null;
  }
  return y;
}

/** Déplacement avec glissement le long des murs. */
export function step(
  w: WalkWorld,
  pos: { x: number; y: number; z: number },
  dx: number,
  dz: number
): { x: number; y: number; z: number } {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
  let { x, y, z } = pos;
  for (let i = 0; i < n; i++) {
    const gx = canStand(w, x + dx / n, z, y);
    if (gx !== null) {
      x += dx / n;
      y = gx;
    }
    const gz = canStand(w, x, z + dz / n, y);
    if (gz !== null) {
      z += dz / n;
      y = gz;
    }
  }
  return { x, y, z };
}

/** Cellule de route la plus proche du centre, orientée dans l'axe de la rue. */
export function spawn(w: WalkWorld): { x: number; y: number; z: number; yaw: number } | null {
  const road = (x: number, z: number): boolean =>
    x >= 0 && z >= 0 && x < GRID && z < GRID && w.roads[z * GRID + x] === 1;
  let best: { x: number; y: number; z: number; yaw: number } | null = null;
  let bestD = Infinity;
  for (let iz = 0; iz < GRID; iz++) {
    for (let ix = 0; ix < GRID; ix++) {
      if (!road(ix, iz)) continue;
      const x = (ix + 0.5) * CELL - HALF;
      const z = (iz + 0.5) * CELL - HALF;
      const d = Math.hypot(x, z);
      if (d >= bestD) continue;
      const y = canStand(w, x, z, Infinity);
      if (y === null) continue;
      bestD = d;
      best = { x, y, z, yaw: road(ix - 1, iz) || road(ix + 1, iz) ? Math.PI / 2 : 0 };
    }
  }
  return best;
}
