// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CaveFog, LightShafts, RainField, ShaftDust, SparkField, Storm } from './atmosphere';

beforeAll(() => {
  const fakeGradient = { addColorStop: () => {} };
  const fakeCtx = {
    createRadialGradient: () => fakeGradient,
    fillRect: () => {},
    clearRect: () => {},
    beginPath: () => {},
    arc: () => {},
    fill: () => {},
    fillStyle: null
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    fakeCtx as unknown as CanvasRenderingContext2D
  );
});

function countChildren(obj: THREE.Object3D): number {
  return obj.children.length;
}

describe('CaveFog / ShaftDust / LightShafts visibility', () => {
  it('fog and dust only show when shell is on and ink mode is off', () => {
    const fog = new CaveFog();
    expect(fog.group.visible).toBe(false);
    fog.setShell(true);
    expect(fog.group.visible).toBe(true);
    fog.setHidden(true);
    expect(fog.group.visible).toBe(false);
    fog.setHidden(false);
    fog.setShell(false);
    expect(fog.group.visible).toBe(false);

    const dust = new ShaftDust();
    dust.setShell(true);
    expect(dust.points.visible).toBe(true);
    dust.setHidden(true);
    expect(dust.points.visible).toBe(false);

    const shafts = new LightShafts();
    shafts.setShell(true);
    expect(shafts.group.visible).toBe(true);
    shafts.update(0.016, 1.2, 1);
    expect(shafts.group.children.length).toBeGreaterThan(0);
  });

  it('shaft opacity pulses within a sane band over time', () => {
    const shafts = new LightShafts();
    shafts.setShell(true);
    const mat = (shafts.group.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial;
    let min = Infinity;
    let max = -Infinity;
    for (let t = 0; t < 200; t += 0.37) {
      shafts.update(0.016, t, 0);
      min = Math.min(min, mat.opacity);
      max = Math.max(max, mat.opacity);
    }
    expect(min).toBeGreaterThanOrEqual(0);
    expect(max).toBeLessThan(0.08);
    expect(max).toBeGreaterThan(min);
  });
});

describe('Storm', () => {
  it('never strikes in daylight', () => {
    const storm = new Storm();
    for (let i = 0; i < 500; i++) {
      expect(storm.update(0.05, 0)).toBe(0);
    }
  });

  it('strikes at night with decaying flashes', () => {
    const storm = new Storm();
    let strikes = 0;
    let peak = 0;
    for (let i = 0; i < 1200; i++) {
      const bolt = storm.update(0.05, 1, () => strikes++);
      peak = Math.max(peak, bolt);
    }
    expect(strikes).toBeGreaterThan(0);
    expect(peak).toBeGreaterThan(0.4);
    expect(peak).toBeLessThanOrEqual(1);
  });

  it('gates flashes near dawn and dusk', () => {
    const storm = new Storm();
    // prime a strike
    for (let i = 0; i < 400 && storm.update(0.05, 1) === 0; i++);
    const gate = storm.update(0.05, 0.36);
    if (gate > 0) expect(gate).toBeLessThan(0.2);
  });
});

describe('RainField', () => {
  function makeRain(): { scene: THREE.Scene; rain: RainField } {
    const scene = new THREE.Scene();
    const rain = new RainField();
    scene.add(rain.group);
    return { scene, rain };
  }

  it('is hidden unless enabled outside the shell', () => {
    const { rain } = makeRain();
    expect(rain.group.visible).toBe(true);
    rain.setEnabled(false);
    expect(rain.group.visible).toBe(false);
    rain.setEnabled(true);
    expect(rain.group.visible).toBe(true);
    rain.setShell(true);
    expect(rain.group.visible).toBe(false);
    rain.setShell(false);
    rain.setHidden(true);
    expect(rain.group.visible).toBe(false);
  });

  it('drops fall and wrap without leaving NaNs behind', () => {
    const { rain } = makeRain();
    rain.setEnabled(true);
    rain.attach([{ axis: 'x', line: 5, from: 3, to: 12 }], 2, 44);
    for (let f = 0; f < 600; f++) rain.update(0.033);
    const lines = rain.group.children.find((c) => c instanceof THREE.LineSegments) as THREE.LineSegments;
    const attr = lines.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < attr.count * 3; i++) {
      expect(Number.isFinite(attr.array[i])).toBe(true);
    }
  });

  it('splash rings stay near water level', () => {
    const { rain } = makeRain();
    rain.setEnabled(true);
    rain.attach(
      Array.from({ length: 20 }, (_, i) => ({ axis: 'x' as const, line: i + 2, from: 2, to: 30 })),
      2,
      44
    );
    const splashes = rain.group.children.find((c) => c instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    for (let f = 0; f < 900; f++) {
      rain.update(0.016);
      for (let s = 0; s < splashes.count; s++) {
        splashes.getMatrixAt(s, m);
        m.decompose(pos, quat, scl);
        if (pos.y > -500) expect(pos.y).toBeCloseTo(1.15, 1);
        expect(scl.x).toBeLessThan(2.5);
      }
    }
  });
});

describe('SparkField', () => {
  it('bursts then dies out when disabled mid-flight', () => {
    const scene = new THREE.Scene();
    const sparks = new SparkField();
    scene.add(sparks.object);
    sparks.attach([
      { x: 0, y: 10, z: 0 },
      { x: 5, y: 8, z: 2 }
    ]);
    sparks.setEnabled(true);
    let seen = false;
    for (let f = 0; f < 400; f++) {
      sparks.update(0.05);
      if (sparks.object.visible) seen = true;
    }
    expect(seen).toBe(true);

    sparks.setEnabled(false);
    sparks.update(0.05);
    expect(sparks.object.visible).toBe(false);
    expect(countChildren(scene)).toBe(1);
  });

  it('hidden state suppresses rendering entirely', () => {
    const sparks = new SparkField();
    sparks.attach([{ x: 0, y: 1, z: 0 }]);
    sparks.setEnabled(true);
    sparks.setHidden(true);
    for (let f = 0; f < 100; f++) sparks.update(0.05);
    expect(sparks.object.visible).toBe(false);
  });
});
