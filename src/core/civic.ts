/** Rythme civil 0–24 : trafic, foule, drones, volume sonore. */
import type { AppState } from './state';

export interface CivicPulse {
  traffic: number;
  peds: number;
  drones: number;
  audio: number;
}

export function civicPulse(hour: number): CivicPulse {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5 || h >= 23) return { traffic: 0.16, peds: 0.1, drones: 0.85, audio: 0.42 };
  if (h < 7) return { traffic: 0.38, peds: 0.22, drones: 0.5, audio: 0.58 };
  if (h < 9.5) return { traffic: 1, peds: 0.72, drones: 0.35, audio: 1 };
  if (h < 12) return { traffic: 0.52, peds: 0.48, drones: 0.4, audio: 0.74 };
  if (h < 14) return { traffic: 0.48, peds: 0.95, drones: 0.45, audio: 0.82 };
  if (h < 17) return { traffic: 0.58, peds: 0.55, drones: 0.4, audio: 0.78 };
  if (h < 19.5) return { traffic: 1, peds: 0.82, drones: 0.55, audio: 1 };
  if (h < 21.5) return { traffic: 0.42, peds: 0.38, drones: 0.7, audio: 0.68 };
  return { traffic: 0.26, peds: 0.18, drones: 0.8, audio: 0.52 };
}

function lerpPulse(a: CivicPulse, b: CivicPulse, t: number): CivicPulse {
  return {
    traffic: a.traffic + (b.traffic - a.traffic) * t,
    peds: a.peds + (b.peds - a.peds) * t,
    drones: a.drones + (b.drones - a.drones) * t,
    audio: a.audio + (b.audio - a.audio) * t
  };
}

export function civicFromState(state: AppState, nightMix: number): CivicPulse {
  if (state.sky === 'clock') return civicPulse(state.hour);
  if (state.sky === 'day') return civicPulse(14);
  if (state.sky === 'night') return civicPulse(22);
  return lerpPulse(civicPulse(14), civicPulse(22), nightMix);
}
