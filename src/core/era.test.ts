import { describe, expect, it } from 'vitest';
import { ERA_MAX, ERA_MIN, eraFlood, eraPeriod, eraPresence, normalizeEra, parcelYear, volumeYear } from './era';

describe('chronologie', () => {
  it('normalise : 0 coupe, sinon année entière bornée', () => {
    expect(normalizeEra(0)).toBe(0);
    expect(normalizeEra(-4)).toBe(0);
    expect(normalizeEra(Number.NaN)).toBe(0);
    expect(normalizeEra(12)).toBe(ERA_MIN);
    expect(normalizeEra(1937.6)).toBe(1938);
    expect(normalizeEra(9999)).toBe(ERA_MAX);
  });

  it('années stables et dans la fourchette du quartier', () => {
    const a = parcelYear('PONT42', 0, 3, 7, 'downtown');
    expect(parcelYear('PONT42', 0, 3, 7, 'downtown')).toBe(a);
    expect(a).toBeGreaterThanOrEqual(1948);
    expect(a).toBeLessThanOrEqual(2088);
    for (let i = 0; i < 40; i++) {
      const low = parcelYear('S' + i, 0, i, 1, 'low');
      expect(low).toBeGreaterThanOrEqual(1852);
      const v = volumeYear('S' + i, 0, low, i);
      expect(v).toBeGreaterThanOrEqual(low);
      expect(v).toBeLessThanOrEqual(ERA_MAX - 20);
    }
  });

  it('présence : enfoui avant, pousse, puis entier', () => {
    expect(eraPresence(0, 1990)).toBe(1);
    expect(eraPresence(1950, 0)).toBe(1);
    expect(eraPresence(1980, 1990)).toBe(0);
    const mid = eraPresence(1993.5, 1990);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(eraPresence(2000, 1990)).toBe(1);
  });

  it('crue et périodes', () => {
    expect(eraFlood(2000)).toBe(0);
    expect(eraFlood(ERA_MAX)).toBe(1);
    expect(eraPeriod(1850)).toBe('founding');
    expect(eraPeriod(1960)).toBe('modern');
    expect(eraPeriod(2150)).toBe('silo');
  });
});
