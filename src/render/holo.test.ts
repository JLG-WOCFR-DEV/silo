// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HoloField, paintHoloAd, paintHoloBanner } from './holo';
import { PALETTES } from './palettes';
import { createRng } from '../core/rng';

describe('holo ads', () => {
  it('paints a canvas for each ad kind', () => {
    for (let k = 0; k < 5; k++) {
      const c = paintHoloAd(k, '#5cf4ff', '#ff2bd6');
      expect(c.width).toBe(256);
      expect(c.height).toBe(384);
    }
  });

  it('repaints into an existing canvas on panel change', () => {
    const c = paintHoloAd(0, '#5cf4ff', '#ff2bd6');
    const again = paintHoloAd(3, '#5cf4ff', '#ff2bd6', c);
    expect(again).toBe(c);
    expect(c.width).toBe(256);
  });

  it('paints a wide airship banner', () => {
    const c = paintHoloBanner(1, '#5cf4ff', '#ff2bd6');
    expect(c.width).toBe(512);
    expect(c.height).toBe(128);
  });

  it('lights neon pockets at night and shuts them in ink', () => {
    const scene = new THREE.Scene();
    const field = new HoloField(scene);
    field.setEnabled(true);
    field.attach([], [], PALETTES.blade, createRng('NEONL', 'holo'), 12);
    field.setNight(0);
    expect(field.lightDebug().every((n) => n === 0)).toBe(true);
    field.setNight(1);
    expect(field.lightDebug().every((n) => n === 0)).toBe(true);
    field.setStudio(true);
    expect(field.lightDebug().some((n) => n > 1)).toBe(true);
    expect(field.lightDebug().filter((n) => n > 0).length).toBeGreaterThanOrEqual(4);
    field.setHidden(true);
    expect(field.lightDebug().every((n) => n === 0)).toBe(true);
  });

  it('scrolls and eventually swaps the panel', () => {
    const scene = new THREE.Scene();
    const field = new HoloField(scene);
    field.setEnabled(true);
    field.setNight(1);
    field.attach([], [], PALETTES.blade, createRng('HOLO1', 'holo'), 6);
    field.update(0.5);
    const a = field.adState();
    expect(a.length).toBeGreaterThan(0);
    expect(Math.abs(a[0].scroll)).toBeGreaterThan(0);
    const kind0 = a[0].kind;
    field.update(8);
    const b = field.adState();
    expect(b[0].kind).not.toBe(kind0);
  });
});
