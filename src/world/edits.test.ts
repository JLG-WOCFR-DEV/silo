import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../render/labels', async () => {
  const T = await import('three');
  return { makeLabel: () => new T.Sprite() };
});

import {
  applyBrushEdit,
  applyBuildingMutation,
  cellKeyFromWorld,
  countEdits,
  decodeEdits,
  EditHistory,
  emptyEdits,
  encodeEdits
} from './edits';
import { pickGridCell } from '../ui/sculpt';
import { CityGenerator } from './city';
import { MaterialKit } from '../render/palettes';
import { defaultState } from '../core/state';
import { GRID, STEP } from '../types';

describe('Couche d’éditions urbaines', () => {
  it('sérialise et désérialise fidèlement relief, routes, zones et mutations bâtiments', () => {
    let e = emptyEdits();
    e = applyBrushEdit(e, 'raise', 10, 12, 0);
    e = applyBrushEdit(e, 'raise', 10, 12, 0);
    e = applyBrushEdit(e, 'lower', 5, 6, 0);
    e = applyBrushEdit(e, 'road', 15, 16, 0);
    e = applyBrushEdit(e, 'park', 20, 21, 0);
    e = applyBuildingMutation(e, '18,19', 'cycleStyle', 'tower');
    e = applyBuildingMutation(e, '18,19', 'grow', 'tower');
    e = applyBuildingMutation(e, '18,19', 'landmark', 'tower');

    const encoded = encodeEdits(e);
    expect(encoded.length).toBeGreaterThan(10);
    const decoded = decodeEdits(encoded);
    expect(decoded).toEqual(e);
    expect(countEdits(decoded)).toBe(5);
  });

  it('ignore les jetons corrompus ou hors grille', () => {
    const parsed = decodeEdits('t.999.1.+2~t.4.5.+99~b.10.10.abc.0.~r.3.3.1~garbage');
    expect(parsed.terrain).toEqual({});
    expect(parsed.buildings).toEqual({});
    expect(parsed.roads).toEqual({ '3,3': 1 });
  });

  it('gère la pile Undo / Redo correctement', () => {
    const hist = new EditHistory('');
    expect(hist.canUndo).toBe(false);
    expect(hist.canRedo).toBe(false);
    hist.push('t.5.5.+1');
    hist.push('t.5.5.+2');
    expect(hist.canUndo).toBe(true);
    expect(hist.undo()).toBe('t.5.5.+1');
    expect(hist.canRedo).toBe(true);
    expect(hist.redo()).toBe('t.5.5.+2');
    expect(hist.undo()).toBe('t.5.5.+1');
    hist.push('r.7.7.1');
    expect(hist.canRedo).toBe(false);
    expect(hist.current).toBe('r.7.7.1');
  });

  it('mute réellement un bâtiment dans CityGenerator (style, étages, monument, parc)', () => {
    const kit = new MaterialKit();
    const gen = new CityGenerator(kit);
    const baseState = { ...defaultState(), seed: 'SCULPT01' };
    const base = gen.build(baseState);
    const target = base.buildings[0];
    expect(target).toBeDefined();
    const key = cellKeyFromWorld(target.x, target.z);

    // Changement de style + élévation + monument
    let ed = applyBuildingMutation(emptyEdits(), key, 'cycleStyle', target.style);
    ed = applyBuildingMutation(ed, key, 'grow', target.style);
    ed = applyBuildingMutation(ed, key, 'landmark', target.style);
    const mutated = gen.build({ ...baseState, edits: encodeEdits(ed) });
    const after = mutated.buildings.find((b) => cellKeyFromWorld(b.x, b.z) === key);
    expect(after).toBeDefined();
    expect(after?.style).not.toBe(target.style);
    expect(after?.floors).toBeGreaterThan(target.floors);
    expect(mutated.editCount).toBe(1);

    // Démolition en parc
    const demolished = gen.build({
      ...baseState,
      edits: encodeEdits(applyBuildingMutation(emptyEdits(), key, 'demolish', target.style))
    });
    expect(demolished.buildings.find((b) => cellKeyFromWorld(b.x, b.z) === key)).toBeUndefined();

    base.dispose();
    mutated.dispose();
    demolished.dispose();
  });

  it('pickGridCell touche exactement la cellule sous un rayon vertical', () => {
    const heights = new Int16Array(GRID * GRID).fill(2);
    const ray = new THREE.Ray(new THREE.Vector3(0.5, 40, 0.5), new THREE.Vector3(0, -1, 0));
    const hit = pickGridCell(ray, heights);
    expect(hit).not.toBeNull();
    expect(hit?.ix).toBe(22);
    expect(hit?.iz).toBe(22);
    expect(hit?.y).toBeCloseTo(3 * STEP, 2);
  });
});
