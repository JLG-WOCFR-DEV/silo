import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { sectionPlane, sliceMeshes } from './sectionGeometry';

function plane(mode: 'cut-x' | 'cut-y' | 'cut-z', offset = 0, flip = false): THREE.Plane {
  const cut = sectionPlane(mode, offset, flip);
  if (!cut) throw new Error('section inactive');
  return cut;
}

function area(vertices: number[]): number {
  const t = new THREE.Triangle();
  let sum = 0;
  for (let i = 0; i < vertices.length; i += 9) {
    t.a.fromArray(vertices, i);
    t.b.fromArray(vertices, i + 3);
    t.c.fromArray(vertices, i + 6);
    sum += t.getArea();
  }
  return sum;
}

describe('section architecturale', () => {
  it('conserve ou inverse le côté attendu sur chacun des axes', () => {
    for (const a of ['x', 'y', 'z'] as const) {
      const v = new THREE.Vector3();
      v[a] = 2;
      expect(plane(`cut-${a}`, 1, false).distanceToPoint(v)).toBeLessThan(0);
      expect(plane(`cut-${a}`, 1, true).distanceToPoint(v)).toBeGreaterThan(0);
    }
    expect(sectionPlane('off', 0, false)).toBeNull();
  });

  it('remplit une seule fois les volumes contigus et laisse la fosse entre eux vide', () => {
    const boxes = [-2, 0, 4].map((z) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
      box.position.z = z;
      box.updateMatrixWorld(true);
      return box;
    });
    const { faces, lines } = sliceMeshes(boxes, plane('cut-x'));
    expect(area(faces)).toBeCloseTo(12, 4);
    expect(lines.length).toBeGreaterThan(0);
    for (let i = 0; i < lines.length; i += 6) {
      const [a, b] = [lines[i + 2], lines[i + 5]].sort((x, y) => x - y);
      expect(b <= 1.00001 || a >= 2.99999).toBe(true);
    }
  });

  it('dessine le bord d’une paroi ouverte sans la remplir', () => {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    wall.userData.sectionSurface = true;
    const cut = sliceMeshes([wall], plane('cut-x'));
    expect(cut.faces).toEqual([]);
    expect(cut.lines.length).toBeGreaterThan(0);
  });

  it('renvoie une section vide hors du volume', () => {
    const box = new THREE.Mesh(new THREE.BoxGeometry());
    expect(sliceMeshes([box], plane('cut-y', 1))).toEqual({ faces: [], lines: [] });
  });
});
