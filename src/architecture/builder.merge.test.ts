import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { GeoBuckets, mergeCompatible, shade } from './builder';

describe('mergeCompatible', () => {
  it('merges indexed boxes with non-indexed icosahedra', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const box = shade(new THREE.BoxGeometry(1, 1, 1), 1);
    const ico = shade(new THREE.IcosahedronGeometry(0.5, 1), 1);
    const merged = mergeCompatible([box, ico]);
    expect(merged).not.toBeNull();
    if (!merged) return;
    expect(merged.getAttribute('position').count).toBeGreaterThan(24);
    expect(err.mock.calls.some((c) => String(c[0]).includes('mergeGeometries'))).toBe(false);
    err.mockRestore();
    merged.dispose();
  });

  it('merges pedestrian-style box + icosahedron heads', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const body = new THREE.BoxGeometry(0.12, 0.26, 0.1);
    const head = new THREE.IcosahedronGeometry(0.06, 0);
    const merged = mergeCompatible([body, head]);
    expect(merged).not.toBeNull();
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
    merged?.dispose();
  });
});

describe('GeoBuckets', () => {
  it('emits a mesh when a slot mixes box and dome geometry', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const b = new GeoBuckets();
    b.add('secondary', shade(new THREE.BoxGeometry(2, 1, 2), 1));
    const dome = new THREE.IcosahedronGeometry(1, 1);
    dome.scale(1, 0.78, 1);
    b.add('secondary', shade(dome, 1));
    const mat = new THREE.MeshBasicMaterial();
    const meshes = b.merged(() => mat);
    expect(meshes).toHaveLength(1);
    expect(err.mock.calls.some((c) => String(c[0]).includes('mergeGeometries'))).toBe(false);
    err.mockRestore();
    meshes[0].geometry.dispose();
    mat.dispose();
  });
});
