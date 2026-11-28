import { describe, expect, it } from 'vitest';
import { pickDistrict, worldFromMinimap } from './minimap';
import type { DistrictSpot } from '../world/city';

describe('minimap picking', () => {
  it('maps the canvas origin to the west/north world corner', () => {
    const p = worldFromMinimap(0, 0);
    expect(p.x).toBe(-44);
    expect(p.z).toBe(-44);
    const c = worldFromMinimap(0.5, 0.5);
    expect(c.x).toBe(0);
    expect(c.z).toBe(0);
  });

  it('snaps to the nearest district within range', () => {
    const spots: DistrictSpot[] = [
      { id: 'downtown', title: 'CORE', x: 0, y: 8, z: 0 },
      { id: 'industry', title: 'YARDS', x: 20, y: 6, z: 18 }
    ];
    expect(pickDistrict(spots, 2, 1)?.title).toBe('CORE');
    expect(pickDistrict(spots, 19, 17)?.title).toBe('YARDS');
    expect(pickDistrict(spots, 40, -40)).toBeNull();
  });
});
