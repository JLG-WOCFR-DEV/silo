// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { dopplerRate } from '../audio/ambient';
import { GRID } from '../types';
import { canFly } from '../world/walkable';
import type { WalkWorld } from '../world/walkable';
import { ImmersiveCamera } from './drone';

function testWorld(): WalkWorld {
  return {
    heights: new Int16Array(GRID * GRID).fill(2),
    roads: new Uint8Array(GRID * GRID),
    decks: new Map(),
    holes: new Set(),
    pads: [],
    obstacles: [{ x: 0, z: 14, w: 3, d: 2, y0: 4, y1: 29, year: 2000 }]
  };
}

describe('caméras immersives', () => {
  it('freine avec inertie et ne traverse pas une façade', () => {
    const world = testWorld();
    const view = new ImmersiveCamera(document.createElement('canvas'), () => undefined, () => false);
    view.enter('drone');
    view.press('KeyW', true);
    view.fly(world, 0.1, 1, false, false);
    const released = view.camera.position.z;
    view.press('KeyW', false);
    view.fly(world, 0.1, 1, false, false);
    expect(view.camera.position.z).toBeLessThan(released);
    view.press('KeyW', true);
    view.press('ShiftLeft', true);
    for (let i = 0; i < 60; i++) view.fly(world, 0.05, 1, true, false);
    expect(view.camera.position.z).toBeGreaterThanOrEqual(15.4);
    world.era = 1950;
    for (let i = 0; i < 20; i++) view.fly(world, 0.05, 1, true, false);
    expect(view.camera.position.z).toBeLessThan(13);
    expect(canFly(world, 0, 2, 0, 3)).toBe(false);
  });

  it('place les cabines en avant et regarde dans l’axe propre au véhicule', () => {
    const view = new ImmersiveCamera(document.createElement('canvas'), () => undefined, () => false);
    const mount = new Matrix4().makeTranslation(10, 4, -2);
    view.ride(mount, false, 0);
    expect(view.camera.position.z).toBeGreaterThan(-1);
    expect(view.camera.getWorldDirection(new Vector3()).z).toBeCloseTo(1);
    view.ride(mount, true, 0);
    expect(view.camera.position.x).toBeGreaterThan(11);
    expect(view.camera.getWorldDirection(new Vector3()).x).toBeCloseTo(1);
  });

  it('monte le son d’un train qui approche et le baisse quand il s’éloigne', () => {
    expect(dopplerRate(-10)).toBeGreaterThan(1);
    expect(dopplerRate(0)).toBe(1);
    expect(dopplerRate(10)).toBeLessThan(1);
    expect(Number.isFinite(dopplerRate(-Infinity))).toBe(true);
  });
});
