/** Événements urbains : choix explicite, ou déduit de l'heure et de la saison. */
import type { Season, SkyMode } from '../types';
import type { EventMode } from '../types';

export type CityEvent = Exclude<EventMode, 'auto'>;

export function eventHour(sky: SkyMode, hour: number, nightMix: number): number {
  if (sky === 'clock') return ((hour % 24) + 24) % 24;
  if (sky === 'day') return 14;
  if (sky === 'night') return 22.5;
  return 14 + nightMix * 8.5;
}

export function resolveEvent(mode: EventMode, hour: number, season: Season): CityEvent {
  if (mode !== 'auto') return mode;
  if (season === 'summer' && hour >= 22) return 'fireworks';
  if (season === 'winter' && hour >= 18 && hour < 20) return 'blackout';
  if (season === 'spring' && hour >= 14 && hour < 17) return 'flood';
  if ((season === 'autumn' || season === 'winter') && hour >= 5 && hour < 8) return 'fog';
  if (hour >= 9 && hour < 15) return 'market';
  return 'none';
}
