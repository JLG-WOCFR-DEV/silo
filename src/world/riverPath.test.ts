import { describe, expect, it } from 'vitest';
import { GRID } from '../types';
import { createRng } from '../core/rng';
import { computeHeights, carveRiver } from './terrain';
import { makePolyPath, nearestU, samplePoly } from './riverPath';

describe('river meander path', () => {
  it('returns one world point per grid step', () => {
    const heights = computeHeights(createRng('RIVER01', 'terrain'), 'terraces');
    const carved = carveRiver(heights, createRng('RIVER01', 'river'));
    expect(carved.path.length).toBe(GRID);
    expect(carved.mask.reduce((n, v) => n + v, 0)).toBeGreaterThan(GRID - 2);
  });

  it('samples a continuous curve that turns (not a straight axis)', () => {
    const heights = computeHeights(createRng('MEANDER', 'terrain'), 'terraces');
    const { path } = carveRiver(heights, createRng('MEANDER', 'river'));
    const poly = makePolyPath(path);
    expect(poly).not.toBeNull();
    if (!poly) return;
    const a = samplePoly(poly, 0.2);
    const b = samplePoly(poly, 0.55);
    const c = samplePoly(poly, 0.85);
    const dx = Math.abs(b.x - a.x) + Math.abs(c.x - b.x);
    const dz = Math.abs(b.z - a.z) + Math.abs(c.z - b.z);
    expect(dx).toBeGreaterThan(1);
    expect(dz).toBeGreaterThan(1);
  });

  it('maps a point back near its parameter', () => {
    const pts = Array.from({ length: 20 }, (_, i) => ({ x: i * 2, z: Math.sin(i * 0.4) * 3 }));
    const poly = makePolyPath(pts);
    expect(poly).not.toBeNull();
    if (!poly) return;
    const s = samplePoly(poly, 0.4);
    const u = nearestU(poly, s.x, s.z);
    expect(u).toBeGreaterThan(0.3);
    expect(u).toBeLessThan(0.5);
  });
});
