// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cityName } from '../world/placeNames';
import { drawIdentityPlate, formatClock, mapLabel, plateSlug } from './identityPlate';

describe('identity plate', () => {
  it('cityName is stable per seed and two uppercase words', () => {
    expect(cityName('PONT42')).toBe(cityName('PONT42'));
    expect(cityName('PONT42')).not.toBe(cityName('HARBOR1'));
    expect(cityName('PONT42')).toMatch(/^[A-Z]+ [A-Z]+$/);
  });

  it('formats hour as HH:MM', () => {
    expect(formatClock(21)).toBe('21:00');
    expect(formatClock(21.5)).toBe('21:30');
    expect(formatClock(24)).toBe('00:00');
  });

  it('maps i18n enums and slugs filenames', () => {
    expect(mapLabel({ TOWER: 'tower', AUTO: 'auto' }, 'tower')).toBe('TOWER');
    expect(plateSlug('IRON SPIRE', 'PONT42')).toBe('silo-iron-spire-PONT42');
  });

  it('draws a cartouche onto a canvas', () => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 360;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    drawIdentityPlate(ctx, 640, 360, {
      brand: 'SILO',
      name: 'IRON SPIRE',
      meta: 'TOWER  ·  21:00  ·  WINTER',
      seed: 'PONT42',
      night: false
    });
    const px = ctx.getImageData(40, 320, 1, 1).data;
    expect(px[3]).toBeGreaterThan(0);
  });
});
