import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { updateTrain } from './rail';
import type { TrainRig } from './rail';

function dummyRig(phase: number): TrainRig {
  const wagon = new THREE.Object3D() as unknown as THREE.Mesh;
  return {
    group: new THREE.Group(),
    rx: 10,
    rz: 8,
    y: 4,
    speed: 0.4,
    phase,
    gap: 0.16,
    wagons: [wagon],
    stops: [0, Math.PI],
    wait: 0
  };
}

describe('updateTrain stations', () => {
  it('pauses at a stop then leaves instead of sticking', () => {
    const rig = dummyRig(-0.02);
    let paused = false;
    for (let i = 0; i < 40; i++) {
      updateTrain(rig, 0.05);
      if (rig.wait > 0) {
        paused = true;
        break;
      }
    }
    expect(paused).toBe(true);
    expect(rig.phase).toBe(0);

    for (let i = 0; i < 50; i++) updateTrain(rig, 0.05);
    expect(rig.wait).toBe(0);
    expect(rig.phase).not.toBe(0);
    expect(Math.abs(rig.phase) > 0.04 || rig.phase > 0.04).toBe(true);
  });
});
