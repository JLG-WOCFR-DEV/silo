/**
 * Chronologie 1850 → 2150 : chaque couche de la ville reçoit une année de naissance stable
 * (canal RNG dédié, la génération elle-même n'en dépend pas). 0 = chronologie coupée.
 */
import { createRng } from './rng';
import type { District } from '../types';

export const ERA_MIN = 1850;
export const ERA_MAX = 2150;
/** Années pour qu'un volume sorte entièrement de terre. */
export const ERA_RISE = 7;
/** Durée du balayage 1850 → 2150 (et de sa vidéo). */
export const ERA_SWEEP_SECONDS = 24;

/** 0 (coupée) ou une année entière entre 1850 et 2150. */
export function normalizeEra(n: number): number {
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(Math.min(ERA_MAX, Math.max(ERA_MIN, n)));
}

/** Premiers lotissements de chaque quartier. */
const SETTLE: Record<District, [number, number]> = {
  low: [1852, 1990],
  industry: [1874, 1962],
  park: [1880, 1990],
  mid: [1902, 2045],
  downtown: [1948, 2088]
};

/** Années fixes des infrastructures. */
export const LAYER_YEAR = {
  harbor: 1866,
  cranes: 1882,
  bridges: 1886,
  viaducts: 1898,
  lamps: 1906,
  cars: 1912,
  zeppelinFrom: 1910,
  zeppelinTo: 1937,
  zeppelinBack: 2034,
  monorail: 1958,
  train: 1964,
  metro: 1968,
  shuttle: 1972,
  neon: 2004,
  drones: 2016,
  arcology: 2040,
  floodFrom: 2088,
  shell: 2112
} as const;

/** Année de lotissement d'une parcelle, d'après sa première cellule. */
export function parcelYear(seed: string, variant: number, x: number, z: number, district: District): number {
  const r = createRng(seed, `era:${variant}:${x},${z}`);
  const [a, b] = SETTLE[district];
  // Le centre se densifie avec le temps : plus de chantiers tardifs que précoces.
  return Math.round(a + (b - a) * Math.pow(r.next(), 0.85));
}

/** Un volume de la parcelle : livré quelques années après le lotissement. */
export function volumeYear(seed: string, variant: number, parcel: number, id: number): number {
  const r = createRng(seed, `era-vol:${variant}:${id}`);
  return Math.min(ERA_MAX - 20, parcel + r.int(0, 11));
}

/** Arbres d'alignement, réverbères, marchés : une année dans une fourchette, par index. */
export function spreadYear(seed: string, key: string, from: number, to: number): number {
  return createRng(seed, `era-spread:${key}`).int(from, to);
}

/** Part visible (0 → 1) d'une couche née en `born`, à l'année `era` (0 = tout est là). */
export function eraPresence(era: number, born: number, rise = ERA_RISE): number {
  if (era <= 0 || born <= 0) return 1;
  const t = (era - born) / rise;
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

/** Montée des eaux climatique (0 → 1) en fin de chronologie. */
export function eraFlood(era: number): number {
  if (era <= 0) return 0;
  return Math.min(1, Math.max(0, (era - LAYER_YEAR.floodFrom) / (ERA_MAX - LAYER_YEAR.floodFrom)));
}

export type EraPeriod =
  | 'founding' | 'industrial' | 'interwar' | 'modern' | 'postmodern' | 'glass' | 'arcology' | 'climate' | 'silo';

const PERIODS: Array<[number, EraPeriod]> = [
  [1880, 'founding'],
  [1914, 'industrial'],
  [1945, 'interwar'],
  [1975, 'modern'],
  [2000, 'postmodern'],
  [2040, 'glass'],
  [2088, 'arcology'],
  [2112, 'climate'],
  [Infinity, 'silo']
];

export function eraPeriod(year: number): EraPeriod {
  for (const [until, id] of PERIODS) if (year < until) return id;
  return 'silo';
}
