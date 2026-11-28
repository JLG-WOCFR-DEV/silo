// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SmokeField } from './smoke';
import { createRng } from '../core/rng';

function makeField(): { scene: THREE.Scene; field: SmokeField; mesh: THREE.InstancedMesh } {
  const scene = new THREE.Scene();
  const field = new SmokeField(scene, createRng('smoke-test', 'flow'));
  field.attach([{ x: 0, y: 5, z: 0 }]);
  field.setEnabled(true);
  const mesh = scene.children.find((c) => c instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
  return { scene, field, mesh };
}

describe('SmokeField', () => {
  it('reorients instances toward whichever camera renders', () => {
    const { field, mesh } = makeField();
    field.update(1);
    const qa = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0.4, 0));
    const qb = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.1, 0.9, 0.5));
    const m = new THREE.Matrix4();
    field.orient(qa);
    mesh.getMatrixAt(0, m);
    const ma = m.elements.slice();
    field.orient(qb);
    mesh.getMatrixAt(0, m);
    const mb = m.elements.slice();
    expect(ma.some((v, i) => v !== mb[i])).toBe(true);
  });

  it('grows puffs then collapses them before recycling', () => {
    const { field, mesh } = makeField();
    field.update(6.8);
    field.orient(new THREE.Quaternion());
    let minScale = Infinity;
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const m = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      m.decompose(pos, quat, scl);
      minScale = Math.min(minScale, scl.x);
    }
    expect(minScale).toBeLessThan(0.05);
  });

  it('orient is a no-op while hidden', () => {
    const { field, mesh } = makeField();
    field.setHidden(true);
    field.update(1);
    const q = new THREE.Quaternion();
    expect(() => field.orient(q)).not.toThrow();
    expect(mesh.visible).toBe(false);
  });
});
