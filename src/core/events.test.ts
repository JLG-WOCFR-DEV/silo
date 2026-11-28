import { describe, expect, it } from 'vitest';
import { eventHour, resolveEvent } from './events';

describe('événements', () => {
  it('déduit selon heure et saison, ou respecte le choix', () => {
    expect(resolveEvent('auto', 22.5, 'summer')).toBe('fireworks');
    expect(resolveEvent('auto', 19, 'winter')).toBe('blackout');
    expect(resolveEvent('auto', 15, 'spring')).toBe('flood');
    expect(resolveEvent('auto', 6, 'autumn')).toBe('fog');
    expect(resolveEvent('auto', 10, 'summer')).toBe('market');
    expect(resolveEvent('auto', 3, 'summer')).toBe('none');
    expect(resolveEvent('fog', 3, 'summer')).toBe('fog');
    expect(eventHour('clock', 25, 0)).toBe(1);
  });
});
