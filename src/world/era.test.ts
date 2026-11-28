import { describe, expect, it, vi } from 'vitest';

vi.mock('../render/labels', async () => {
  const THREE = await import('three');
  return { makeLabel: () => new THREE.Sprite() };
});

import * as THREE from 'three';
import { CityGenerator, edgeTags } from './city';
import { MaterialKit } from '../render/palettes';
import { defaultState } from '../core/state';
import type { AppState } from '../core/state';
import { buildingCard } from './buildingInfo';
import { canStand, groundAt } from './walkable';
import { setGeometryEra } from '../render/sectionGeometry';
import { exportScene } from '../ui/export3d';

const kit = new MaterialKit();
const build = (o: Partial<AppState>) => new CityGenerator(kit).build({ ...defaultState(), ...o });

describe('chronologie de la ville', () => {
  it('ne change pas la ville générée et date chaque bâtiment', () => {
    const m = build({ seed: 'ERA42' });
    const again = build({ seed: 'ERA42', era: 1900 });
    expect(again.buildings).toEqual(m.buildings);
    for (const b of m.buildings) {
      expect(b.year).toBeGreaterThanOrEqual(1852);
      expect(b.year).toBeLessThanOrEqual(2130);
      expect(buildingCard('ERA42', 0, b).year).toBe(b.year);
    }
    expect(new Set(m.buildings.map((b) => b.year)).size).toBeGreaterThan(5);
  });

  it('les volumes et leurs traits portent leur année', () => {
    const m = build({ seed: 'ERA42', wireframe: 'ink' });
    const solids = m.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.userData.solid);
    const years = solids.flatMap((o) => {
      const a = o.geometry.getAttribute('aEra');
      return a ? Array.from(a.array as Float32Array) : [];
    });
    expect(years.some((y) => y >= 1850 && y < 1900)).toBe(true);
    expect(years.some((y) => y > 1990)).toBe(true);
    const lines = m.group.children.filter((o): o is THREE.LineSegments => o instanceof THREE.LineSegments && o.userData.edges && !o.userData.terrain);
    expect(lines.some((l) => l.geometry.getAttribute('aEra') !== undefined)).toBe(true);
  });

  it('une arête prend l’année la plus tardive de ses sommets', () => {
    const src = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const n = src.getAttribute('position').count;
    const era = new Float32Array(n).fill(1900);
    const pos = src.getAttribute('position');
    for (let i = 0; i < n; i++) if (pos.getY(i) > 0) era[i] = 1970;
    src.setAttribute('aEra', new THREE.BufferAttribute(era, 1));
    src.setAttribute('aGrow', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const edges = new THREE.EdgesGeometry(src);
    const tags = edgeTags(src, edges);
    if (!tags) throw new Error('tags');
    const ep = edges.getAttribute('position');
    for (let s = 0; s < ep.count / 2; s++) {
      const top = ep.getY(s * 2) > 0 || ep.getY(s * 2 + 1) > 0;
      expect(tags.era[s]).toBe(top ? 1970 : 1900);
    }
  });

  it('un bâtiment pas encore construit ne bloque pas la marche', () => {
    const m = build({ seed: 'ERA42', density: 'many' });
    const b = m.buildings.filter((q) => q.year > 1900).sort((p, q) => q.w * q.d - p.w * p.d)[0];
    expect(b).toBeDefined();
    const ground = groundAt({ ...m.walk, era: 1855 }, b.x, b.z) ?? NaN;
    expect(Number.isFinite(ground)).toBe(true);
    m.walk.era = 0;
    expect(canStand(m.walk, b.x, b.z, ground)).toBeNull();
    m.walk.era = b.year - 30;
    expect(canStand(m.walk, b.x, b.z, groundAt(m.walk, b.x, b.z) ?? NaN)).not.toBeNull();
  });

  it('l’export 3D ne garde que ce qui est construit', () => {
    const m = build({ seed: 'ERA42' });
    const tris = (era: number): number => {
      setGeometryEra(era);
      let n = 0;
      exportScene(m, kit, false).traverse((o) => {
        if (o instanceof THREE.Mesh) n += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3;
      });
      return n;
    };
    const all = tris(0);
    const early = tris(1880);
    const late = tris(2150);
    setGeometryEra(0);
    expect(early).toBeLessThan(all * 0.6);
    expect(late).toBe(all);
  });
});
