import { describe, expect, it, vi } from 'vitest';

vi.mock('../render/labels', async () => {
  const THREE = await import('three');
  return { makeLabel: () => new THREE.Sprite() };
});

import { CityGenerator } from './city';
import { MaterialKit } from '../render/palettes';
import { defaultState } from '../core/state';
import type { AppState } from '../core/state';
import { spawn } from './walkable';
import { GRID } from '../types';

function buildFor(seed: string, overrides: Partial<AppState> = {}): ReturnType<CityGenerator['build']> {
  const kit = new MaterialKit();
  const gen = new CityGenerator(kit);
  const state = { ...defaultState(), seed, ...overrides };
  return gen.build(state);
}

describe('Macro-topologies urbaines', () => {
  it('radial génère une citadelle concentrique avec douve, ponts-portes et rues praticables', () => {
    const m = buildFor('RADIAL7', { topology: 'radial', rivers: true });
    expect(m.structures).toBeGreaterThan(20);
    expect(m.viaducts).toBeGreaterThanOrEqual(2);
    expect(m.bridges).toBe(m.viaducts);
    expect(m.riverPath.length).toBeGreaterThan(20);
    expect(m.zones.downtown).toBeGreaterThan(0);
    expect(spawn(m.walk)).not.toBeNull();
    // Centre de la citadelle surélevé, bordure en eau.
    const center = m.heights[Math.floor(GRID / 2) * GRID + Math.floor(GRID / 2)];
    const corner = m.heights[0];
    expect(center).toBeGreaterThan(corner);
    m.dispose();
  });

  it('arcology génère des mégapodiums aériens, des bâtiments de strate haute et des pads', () => {
    const m = buildFor('KOWLOON', { topology: 'arcology' });
    expect(m.arcologyDecks).toBe(3);
    expect(m.skyBuildings).toBeGreaterThanOrEqual(6);
    expect(m.buildings.length).toBeGreaterThan(m.skyBuildings);
    expect(m.walk.pads.length).toBeGreaterThan(3);
    // Les bâtiments aériens culminent plus haut que le sol de base.
    const maxBaseY = Math.max(...m.buildings.map((b) => b.baseY));
    expect(maxBaseY).toBeGreaterThan(8);
    expect(spawn(m.walk)).not.toBeNull();
    m.dispose();
  });

  it('archipelago crée des îles séparées par l’eau et reliées par des viaducs monumentaux', () => {
    const m = buildFor('PONTE99', { topology: 'archipelago' });
    const wetCells = m.minimapWater.reduce((acc, v) => acc + v, 0);
    expect(wetCells).toBeGreaterThan(GRID * GRID * 0.25);
    expect(m.viaducts).toBeGreaterThanOrEqual(2);
    expect(m.waterLanes.length).toBeGreaterThan(0);
    expect(m.walk.decks.size).toBeGreaterThan(0);
    expect(spawn(m.walk)).not.toBeNull();
    m.dispose();
  });

  it('les topologies restent déterministes pour une même graine', () => {
    for (const topology of ['radial', 'arcology', 'archipelago'] as const) {
      const a = buildFor('DET001', { topology });
      const b = buildFor('DET001', { topology });
      expect(a.structures).toBe(b.structures);
      expect(a.viaducts).toBe(b.viaducts);
      expect(a.skyBuildings).toBe(b.skyBuildings);
      expect(a.buildings.length).toBe(b.buildings.length);
      a.dispose();
      b.dispose();
    }
  });
});
