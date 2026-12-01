import { describe, expect, it, vi } from 'vitest';

vi.mock('../render/labels', async () => {
  const THREE = await import('three');
  return { makeLabel: () => new THREE.Sprite() };
});

import * as THREE from 'three';
import { CityGenerator } from './city';
import { MaterialKit } from '../render/palettes';
import { defaultState } from '../core/state';
import type { AppState } from '../core/state';
import { buildingCard, pickBuilding } from './buildingInfo';
import { canStand, groundAt, spawn, step } from './walkable';
import { exportScene } from '../ui/export3d';

const kit = new MaterialKit();
const build = (o: Partial<AppState>) => new CityGenerator(kit).build({ ...defaultState(), ...o });

describe('variantes', () => {
  it.each(['PONT42', 'VAR1', 'METRO99'])('gardent le site et changent l’architecture (%s)', seed => {
    const options = { seed, detail: 'minimal', density: 'minimal' } as const;
    const a = build(options);
    const b = build({ ...options, variant: 1 });
    const c = build({ ...options, variant: 1 });
    expect(Array.from(b.heights)).toEqual(Array.from(a.heights));
    expect(Array.from(b.minimapRoads)).toEqual(Array.from(a.minimapRoads));
    expect(b.sector).toBe(a.sector);
    expect(b.metroRect).toEqual(a.metroRect);
    expect(b.buildings).not.toEqual(a.buildings);
    expect(c.buildings).toEqual(b.buildings);
  });
});

describe('bâtiments', () => {
  it('se visent au rayon et portent une identité stable', () => {
    const m = build({ seed: 'PICK1' });
    expect(m.buildings.length).toBeGreaterThan(5);
    const b = m.buildings.reduce((p, q) => (q.max[1] > p.max[1] ? q : p));
    const ray = new THREE.Ray(
      new THREE.Vector3((b.min[0] + b.max[0]) / 2, 200, (b.min[2] + b.max[2]) / 2),
      new THREE.Vector3(0, -1, 0)
    );
    expect(pickBuilding(m.buildings, ray)?.id).toBe(b.id);
    ray.direction.set(0, 1, 0);
    expect(pickBuilding(m.buildings, ray)).toBeNull();
    expect(buildingCard('PICK1', 0, b)).toEqual(buildingCard('PICK1', 0, b));
    expect(buildingCard('PICK1', 0, b).meters).toBeGreaterThan(0);
  });
});

describe('marche', () => {
  it('démarre dans une rue et ne traverse jamais eau ni murs', () => {
    for (const seed of ['WALK1', 'PONT42', 'RIVER01']) {
      const w = build({ seed }).walk;
      const s = spawn(w);
      expect(s).not.toBeNull();
      if (!s) continue;
      let p = { x: s.x, y: s.y, z: s.z };
      for (let i = 0; i < 600; i++) {
        const a = i * 0.37;
        p = step(w, p, Math.cos(a) * 0.5, Math.sin(a * 0.7) * 0.5);
        expect(groundAt(w, p.x, p.z)).not.toBeNull();
        expect(canStand(w, p.x, p.z, p.y)).not.toBeNull();
      }
    }
  });
});

describe('export 3D', () => {
  it('ne contient que des volumes, avec ou sans eau', () => {
    const m = build({ seed: 'EXP1' });
    const full = exportScene(m, kit, true);
    expect(full.children.every((o) => o instanceof THREE.Mesh)).toBe(true);
    expect(full.children.some((o) => o.name === 'water')).toBe(true);
    expect(exportScene(m, kit, false).children.some((o) => o.name === 'water')).toBe(false);
  });
});
