/** Identité fictive d'un bâtiment, stable pour une graine donnée. */
import { createRng } from '../core/rng';
import { FLOOR_H } from '../types';
import type { District, StyleId } from '../types';

export interface Building {
  id: number;
  style: StyleId;
  district: District;
  floors: number;
  /** Emprise de collision. */
  x: number;
  z: number;
  w: number;
  d: number;
  baseY: number;
  /** Année de construction : celle de la fiche et de la chronologie. */
  year: number;
  /** Boîte réelle de la géométrie. */
  min: [number, number, number];
  max: [number, number, number];
}

export interface BuildingCard {
  name: string;
  year: number;
  meters: number;
  people: number;
}

const ADJ = [
  'AMBER', 'NORTH', 'IRON', 'SILENT', 'COPPER', 'GLASS', 'OLD', 'CROWN',
  'PAPER', 'RIVER', 'STORM', 'HOLLOW', 'SIGNAL', 'LOW', 'HIGH', 'QUIET'
] as const;

const NOUN: Record<StyleId, string[]> = {
  tower: ['TOWER', 'HOUSE', 'COURT'],
  ziggurat: ['STEPS', 'TERRACES', 'MOUNT'],
  dome: ['DOME', 'OBSERVATORY', 'SPHERE'],
  lattice: ['LATTICE', 'FRAME', 'EXCHANGE'],
  hyperboloid: ['MAST', 'COIL', 'SPIRE'],
  temple: ['TEMPLE', 'HALL', 'LIBRARY'],
  arch: ['ARCH', 'GATE', 'PORTAL'],
  unite: ['UNIT', 'ESTATE', 'BLOCK'],
  shell: ['SHELL', 'AUDITORIUM', 'STATION'],
  vault: ['VAULT', 'ARCHIVE', 'DEPOT'],
  tensile: ['PAVILION', 'SAIL', 'ARENA'],
  bigroof: ['ROOF', 'TERMINAL', 'MARKET HALL'],
  plugin: ['CAPSULES', 'CLUSTER', 'STACK']
};

/** 1 étage = 3,2 m. */
export function toMeters(units: number): number {
  return Math.round((units / FLOOR_H) * 3.2);
}

export function buildingCard(seed: string, variant: number, b: Building): BuildingCard {
  const rng = createRng(seed, `building:${variant}:${b.id}`);
  return {
    name: `${rng.pick(ADJ)} ${rng.pick(NOUN[b.style])}`,
    year: b.year,
    meters: toMeters(b.max[1] - b.baseY),
    people: Math.max(2, Math.round(b.w * b.d * b.floors * rng.range(0.6, 1.6)))
  };
}

export interface RayLike {
  origin: { x: number; y: number; z: number };
  direction: { x: number; y: number; z: number };
}

/** Bâtiment le plus proche traversé par la partie visible du rayon (boîtes alignées). */
export function pickBuilding(
  list: readonly Building[],
  ray: RayLike,
  clip?: { normal: RayLike['direction']; constant: number } | null
): Building | null {
  const o = [ray.origin.x, ray.origin.y, ray.origin.z];
  const d = [ray.direction.x, ray.direction.y, ray.direction.z];
  let near = 0, far = Infinity;
  if (clip) {
    const { x, y, z } = clip.normal;
    const distance = x * o[0] + y * o[1] + z * o[2] + clip.constant;
    const slope = x * d[0] + y * d[1] + z * d[2];
    if (Math.abs(slope) < 1e-9) {
      if (distance < 0) return null;
    } else if (slope > 0) near = Math.max(near, -distance / slope);
    else far = -distance / slope;
  }
  let best: Building | null = null;
  let bestT = Infinity;
  for (const b of list) {
    let t0 = near;
    let t1 = far;
    for (let k = 0; k < 3 && t0 <= t1; k++) {
      if (Math.abs(d[k]) < 1e-9) {
        if (o[k] < b.min[k] || o[k] > b.max[k]) t1 = -1;
        continue;
      }
      const a = (b.min[k] - o[k]) / d[k];
      const c = (b.max[k] - o[k]) / d[k];
      t0 = Math.max(t0, Math.min(a, c));
      t1 = Math.min(t1, Math.max(a, c));
    }
    if (t0 <= t1 && t0 < bestT) {
      bestT = t0;
      best = b;
    }
  }
  return best;
}
