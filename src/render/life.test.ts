import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRng } from '../core/rng';
import { PALETTES } from './palettes';
import { CityLife } from './life';

describe('CityLife barges and plazas', () => {
  it('follows a meander in both X and Z', () => {
    const path = Array.from({ length: 28 }, (_, i) => ({
      x: i * 2.2,
      z: Math.sin(i * 0.38) * 10
    }));
    const scene = new THREE.Scene();
    const life = new CityLife(scene, createRng('BOATS', 'flow'));
    life.attach([], [], [], [], PALETTES.signal, 4, 0, 0, 0, path, []);
    life.setEnabled(true);
    life.update(0.016);
    const a = life.bargePoses();
    expect(a.length).toBeGreaterThan(0);
    for (let i = 0; i < 90; i++) life.update(0.2);
    const b = life.bargePoses();
    expect(a.some((p, i) => Math.abs(p.x - b[i].x) > 0.8)).toBe(true);
    expect(a.some((p, i) => Math.abs(p.z - b[i].z) > 0.4)).toBe(true);
  });

  it('adds plaza crowd on top of street peds', () => {
    const scene = new THREE.Scene();
    const life = new CityLife(scene, createRng('CROWD', 'flow'));
    life.attach(
      [],
      [],
      [],
      [],
      PALETTES.signal,
      0,
      0,
      0,
      0,
      [],
      [{ x: 0, z: 0, y: 2, w: 6, d: 5 }]
    );
    expect(life.counts.peds).toBeGreaterThan(8);
  });

  it('redirects barges and pedestrians to an existing market, then releases the boats', () => {
    const life = new CityLife(new THREE.Scene(), createRng('MARKET', 'flow'));
    const plaza = { x: 4, z: 4, y: 3, w: 6, d: 5, year: 1900 };
    life.attach([], [], [], [], PALETTES.signal, 4, 0, 0, 0,
      [{ x: -20, z: 0 }, { x: 4, z: 0 }, { x: 20, z: 0 }], [plaza]);
    life.setMarket(true, 1850);
    life.update(0.1);
    expect(life.marketDebug).toEqual({ peds: 0, barges: 0 });
    life.setMarket(true, 2000);
    for (let i = 0; i < 500; i++) life.update(0.1);
    expect(life.marketDebug).toEqual({ peds: 16, barges: 4 });
    expect(life.bargePoses()[0].x).toBeCloseTo(4);
    const bow = new THREE.Matrix4();
    expect(life.bargeBow(bow)).toBe(true);
    life.setMarket(false, 2000);
    life.update(0.5);
    expect(life.marketDebug).toEqual({ peds: 0, barges: 0 });
    expect(Math.abs(life.bargePoses()[0].x - 4)).toBeGreaterThan(0.5);
  });
});
