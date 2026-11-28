import { describe, expect, it, vi } from 'vitest';

vi.mock('../render/labels', async () => {
  const THREE = await import('three');
  return { makeLabel: () => new THREE.Sprite() };
});

import { CityGenerator } from './city';
import { MaterialKit } from '../render/palettes';
import { defaultState } from '../core/state';
import type { AppState } from '../core/state';

function buildFor(seed: string, overrides: Partial<AppState> = {}): ReturnType<CityGenerator['build']> {
  const kit = new MaterialKit();
  const gen = new CityGenerator(kit);
  const state = { ...defaultState(), seed, ...overrides };
  return gen.build(state);
}

function fingerprint(m: {
  structures: number;
  zones: { downtown: number; mid: number; low: number; industry: number };
  quays: number;
  metroLevels: number;
  waterLanes: unknown[];
  berths: unknown[];
}): string {
  return JSON.stringify([
    m.structures,
    m.zones,
    m.quays,
    m.metroLevels,
    m.waterLanes,
    m.berths
  ]);
}

describe('CityGenerator determinism', () => {
  it('geodesic cities merge without dropping secondary volumes', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const m = buildFor('DOMEFIX1', { style: 'dome', terrain: 'basin' });
    const mergeFails = err.mock.calls.filter((c) => String(c[0]).includes('mergeGeometries'));
    err.mockRestore();
    expect(mergeFails).toEqual([]);
    expect(m.group.children.length).toBeGreaterThan(10);
    m.dispose();
  });

  it('metro cutaway exposes a shuttle and a minimap rect', () => {
    const m = buildFor('METRO99', { metro: true, rail: 'loop' });
    if (m.metroLevels > 0) {
      expect(m.metroShuttle).not.toBeNull();
      expect(m.metroRect).not.toBeNull();
    }
    expect(m.train).not.toBeNull();
    expect(m.train?.stops.length).toBe(2);
    m.dispose();
  });

  it('exposes named district spots for the minimap', () => {
    const m = buildFor('PONT42');
    expect(m.districts.length).toBeGreaterThan(0);
    for (const d of m.districts) {
      expect(d.title.length).toBeGreaterThan(2);
      expect(Number.isFinite(d.x + d.y + d.z)).toBe(true);
    }
    m.dispose();
  });

  it('rivers carve a water channel across the grid', () => {
    const wet = buildFor('RIVER01', { terrain: 'terraces', rivers: true });
    const dry = buildFor('RIVER01', { terrain: 'terraces', rivers: false });
    expect(wet.waterLanes.length).toBeGreaterThan(dry.waterLanes.length);
    wet.dispose();
    dry.dispose();
  });

  it('same seed produces an identical city fingerprint', () => {
    const a = buildFor('REGRESS1', { terrain: 'basin' });
    const b = buildFor('REGRESS1', { terrain: 'basin' });
    expect(fingerprint(a)).toBe(fingerprint(b));
    expect(a.group.children.length).toBe(b.group.children.length);
    a.dispose();
    b.dispose();
  });

  it('different seeds produce different cities', () => {
    const a = buildFor('ALPHA77', { terrain: 'terraces' });
    const b = buildFor('BRAVO33', { terrain: 'terraces' });
    expect(fingerprint(a)).not.toBe(fingerprint(b));
    a.dispose();
    b.dispose();
  });

  it('harbor appears with water and life on, disappears when life is off', () => {
    const wet = buildFor('HARBOR1', { terrain: 'basin' });
    if (wet.waterLanes.length > 0) {
      expect(wet.quays).toBeGreaterThan(0);
      expect(wet.berths.length).toBe(wet.quays);
      expect(wet.cranes.length).toBeLessThanOrEqual(wet.quays);
    }
    wet.dispose();

    const dry = buildFor('HARBOR1', { terrain: 'basin', life: false });
    expect(dry.quays).toBe(0);
    expect(dry.berths.length).toBe(0);
    dry.dispose();
  });

  it('berths always land inside their lane span', () => {
    const m = buildFor('BERTHS9', { terrain: 'basin' });
    for (const berth of m.berths) {
      const lane = m.waterLanes.find((l) => l.axis === berth.axis && l.line === berth.line);
      expect(lane).toBeDefined();
      expect(berth.u).toBeGreaterThan(0);
      expect(berth.u).toBeLessThan(1);
    }
    m.dispose();
  });

  it('zone counts stay consistent with structure totals', () => {
    const m = buildFor('ZONES22');
    const z = m.zones;
    const zoned = z.downtown + z.mid + z.low + z.industry;
    expect(zoned).toBeGreaterThan(0);
    expect(zoned).toBeLessThanOrEqual(m.structures);
    m.dispose();
  });

  it('rivers expose a meander path and usually a market plaza', () => {
    const m = buildFor('PONT42', { terrain: 'terraces', rivers: true, density: 'many' });
    expect(m.riverPath.length).toBeGreaterThan(10);
    expect(m.markets).toBeGreaterThanOrEqual(0);
    expect(m.markets).toBeLessThanOrEqual(2);
    m.dispose();

    const seeds = ['PONT42', 'MARKET1', 'PLAZA9', 'FORUM22', 'SOUK77'];
    let found = 0;
    for (const seed of seeds) {
      const c = buildFor(seed, { density: 'many', rivers: true });
      found = Math.max(found, c.markets);
      c.dispose();
    }
    expect(found).toBeGreaterThan(0);
  });

  it('rivers produce minimap water and at most three bridges', () => {
    const m = buildFor('RIVER01', { terrain: 'terraces', rivers: true });
    const wet = m.minimapWater.reduce((n, v) => n + v, 0);
    expect(wet).toBeGreaterThan(10);
    expect(m.bridges).toBeGreaterThanOrEqual(0);
    expect(m.bridges).toBeLessThanOrEqual(3);
    m.dispose();
  });

  it('places a bridge on a seed where a road crosses the river', () => {
    const seeds = ['RIVER01', 'BRIDGE9', 'CROSS11', 'SPANNER', 'PONT42'];
    let found = 0;
    for (const seed of seeds) {
      const m = buildFor(seed, { terrain: 'terraces', rivers: true });
      found = Math.max(found, m.bridges);
      m.dispose();
    }
    expect(found).toBeGreaterThan(0);
  });

  it('train exists only when rail mode is loop', () => {
    const withRail = buildFor('RAILYES');
    expect(withRail.train).not.toBeNull();
    withRail.dispose();
    const noRail = buildFor('RAILNO', { rail: 'none' });
    expect(noRail.train).toBeNull();
    noRail.dispose();
  });
});
