/** Plaques de quartiers et nom de ville, déterministes selon la graine. */
import { createRng, type RNG } from '../core/rng';
import type { District } from '../types';

const NAMES: Record<District, string[]> = {
  downtown: ['CORE', 'SPIRE', 'NEXUS', 'CROWN'],
  mid: ['MIDTOWN', 'BELT', 'RING', 'WARD'],
  low: ['FLATS', 'LOWTOWN', 'QUAY', 'STEPS'],
  industry: ['WORKS', 'YARDS', 'STACKS', 'KILN'],
  park: ['GREEN', 'GROVE', 'COMMON']
};

const MARKETS = ['FORUM', 'SOUK', 'EXCHANGE', 'BAZAAR'];

export function districtTitle(district: District, rng: RNG): string {
  return rng.pick(NAMES[district]);
}

export function marketTitle(rng: RNG): string {
  return rng.pick(MARKETS);
}

const ADJ = [
  'NORTH', 'IRON', 'SILENT', 'AMBER', 'HOLLOW', 'SIGNAL', 'GLASS', 'COPPER',
  'BLACK', 'PAPER', 'RIVER', 'STORM', 'QUIET', 'CROWN', 'LOW', 'HIGH',
  'OLD', 'EAST', 'WEST', 'HARBOR'
] as const;

const NOUN = [
  'SPIRE', 'HARBOR', 'KILN', 'WARD', 'FORUM', 'STACKS', 'QUAY', 'CROWN',
  'SILO', 'BRIDGE', 'YARD', 'NEXUS', 'GROVE', 'FLATS', 'DOCK', 'GATE',
  'HALL', 'WORKS', 'RING', 'BELT'
] as const;

/** Nom d'affiche dérivé de la graine (deux mots, stable). */
export function cityName(seed: string): string {
  const rng = createRng(seed, 'civic-name');
  return `${rng.pick(ADJ)} ${rng.pick(NOUN)}`;
}
