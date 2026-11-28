import { describe, expect, it } from 'vitest';
import { goldenFromHour, nightMixFromHour } from './sky';

describe('civil clock', () => {
  it('is full night around midnight and full day at noon', () => {
    expect(nightMixFromHour(0)).toBe(1);
    expect(nightMixFromHour(23)).toBe(1);
    expect(nightMixFromHour(12)).toBe(0);
    expect(nightMixFromHour(14)).toBe(0);
  });

  it('ramps through dawn and dusk', () => {
    expect(nightMixFromHour(6)).toBeGreaterThan(0);
    expect(nightMixFromHour(6)).toBeLessThan(1);
    expect(nightMixFromHour(18.5)).toBeGreaterThan(0);
    expect(nightMixFromHour(18.5)).toBeLessThan(1);
  });

  it('peaks golden hour near dawn and dusk', () => {
    expect(goldenFromHour(6.4)).toBeGreaterThan(0.9);
    expect(goldenFromHour(18.6)).toBeGreaterThan(0.9);
    expect(goldenFromHour(12)).toBe(0);
  });
});
