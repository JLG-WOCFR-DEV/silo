import { describe, expect, it } from 'vitest';
import { civicPulse, civicFromState } from './civic';
import { defaultState } from './state';

describe('civicPulse', () => {
  it('is quiet after midnight and busy at rush hour', () => {
    expect(civicPulse(3).traffic).toBeLessThan(civicPulse(8).traffic);
    expect(civicPulse(3).peds).toBeLessThan(civicPulse(13).peds);
    expect(civicPulse(8).traffic).toBe(1);
    expect(civicPulse(22).drones).toBeGreaterThan(civicPulse(8).drones);
  });

  it('uses the civil hour in clock mode', () => {
    const s = defaultState();
    s.sky = 'clock';
    s.hour = 3;
    expect(civicFromState(s, 1).traffic).toBe(civicPulse(3).traffic);
  });
});
