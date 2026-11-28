/** Affectation des parcelles à un quartier. */
import type { RNG } from '../core/rng';
import type { District } from '../types';
import { GRID } from '../types';
import type { Parcel } from './parcels';

/** Attribue un quartier (centre, mixte, bas, industrie, parc) selon bruit + RNG. */
export function zoneParcel(
  parcel: Parcel,
  rng: RNG,
  zoneNoise: (x: number, z: number) => number
): District {
  const cx = (parcel.minX + parcel.maxX) / 2 - GRID / 2;
  const cz = (parcel.minZ + parcel.maxZ) / 2 - GRID / 2;
  const dist = Math.hypot(cx, cz) / (GRID * 0.5);
  const centrality = Math.pow(Math.max(0, 1 - dist), 1.7);
  const noise01 = (zoneNoise(cx * 0.09, cz * 0.09) + 1) / 2;
  const score = centrality * 0.7 + noise01 * 0.4;
  const industryCorner = cx > GRID * 0.12 && cz > GRID * 0.12;

  if (rng.chance(industryCorner ? 0.22 : 0.07)) return 'park';
  if (score < 0.34) return industryCorner ? 'industry' : 'low';
  if (score > 0.66) return 'downtown';
  if (score > 0.44) return 'mid';
  return 'low';
}
