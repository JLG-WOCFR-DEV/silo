import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { createRng } from '../core/rng';
import { STEP } from '../types';
import { DistrictPower } from './districtPower';
import { PALETTES } from './palettes';
import { Traffic } from './traffic';

describe('causalité urbaine', () => {
  it('coupe d’abord l’industrie, puis les quartiers par distance, avant de rétablir le réseau', () => {
    const grid = new DistrictPower();
    grid.attach([
      { id: 'low', title: 'Bas', x: 30, y: 0, z: 0 },
      { id: 'industry', title: 'Industrie', x: 0, y: 0, z: 0 },
      { id: 'mid', title: 'Mixte', x: 10, y: 0, z: 0 }
    ]);
    grid.update(0.4);
    expect(grid.at(1, 0)).toBe(0);
    expect(grid.at(9, 0)).toBe(1);
    grid.update(1.2);
    expect(grid.snapshot()).toEqual([{ id: 'industry', power: 0 }, { id: 'mid', power: 0 }, { id: 'low', power: 1 }]);
    grid.update(2);
    expect(grid.average).toBe(0);
    grid.update(null);
    expect(grid.at(0, 0)).toBe(1);
    expect(grid.average).toBe(1);
  });

  it('immobilise les voitures sur les axes submergés et les laisse repartir', () => {
    const traffic = new Traffic(new Scene(), createRng('FLOOD', 'flow'));
    traffic.attach([
      { axis: 'x', from: 1, to: 14, line: 4, level: 2 },
      { axis: 'x', from: 1, to: 14, line: 8, level: 5 }
    ], PALETTES.signal, 36);
    const point = new Vector3();
    const positions = (): Vector3[] => Array.from({ length: traffic.count }, (_, i) => {
      return traffic.pose(i, point)?.clone() ?? new Vector3();
    });
    traffic.update(0);
    const initial = positions();
    traffic.setWaterHeight(3 * STEP + 0.01);
    traffic.update(0.2);
    const flooded = positions();
    expect(traffic.floodedCount).toBeGreaterThan(0);
    expect(traffic.floodedCount).toBeLessThan(traffic.count);
    flooded.forEach((position, i) => {
      if (position.y < 4 * STEP) expect(position).toEqual(initial[i]);
      else expect(position).not.toEqual(initial[i]);
    });
    traffic.setWaterHeight(0);
    traffic.update(0.2);
    expect(traffic.floodedCount).toBe(0);
    positions().forEach((position, i) => expect(position).not.toEqual(flooded[i]));
  });
});
