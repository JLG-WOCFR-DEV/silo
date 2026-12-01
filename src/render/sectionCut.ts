import * as THREE from 'three';
import type { SectionMode } from '../types';
import { sectionPlane, sliceMeshes } from './sectionGeometry';

/** Solides statiques utiles au poché et à l'occultation de l'export. */
export function sectionMeshes(city: THREE.Group | null, shell: THREE.Group | null): THREE.Mesh[] {
  const result: THREE.Mesh[] = [];
  const collect = (root: THREE.Group | null, isCity: boolean): void => {
    root?.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh) || (o instanceof THREE.InstancedMesh && !o.userData.terrain)) return;
      const mat = o.material;
      if (Array.isArray(mat) || !mat.visible || mat.transparent || o.userData.water) return;
      if (!isCity || o.userData.solid) result.push(o);
    });
  };
  collect(city, true);
  collect(shell, false);
  return result;
}

export class SectionCut {
  readonly cap = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: '#463a35', side: THREE.DoubleSide, fog: false })
  );
  readonly hatch = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: '#d1b8a3', fog: false })
  );
  plane: THREE.Plane | null = null;
  private sources: [THREE.Group | null, THREE.Group | null] = [null, null];
  private materials = new Map<THREE.Material, { planes: THREE.Plane[] | null; shadows: boolean }>();
  private key = '';

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.cap.visible = this.hatch.visible = false;
    scene.add(this.cap, this.hatch);
  }

  update(
    mode: SectionMode, offset: number, flip: boolean,
    city: THREE.Group | null, shell: THREE.Group | null, growing: boolean, era = 0
  ): void {
    const on = mode !== 'off';
    const key = on ? `${mode}:${offset}:${flip}:${growing}:${era}` : 'off';
    const sourcesChanged = on && (city !== this.sources[0] || shell !== this.sources[1]);
    if (!sourcesChanged && key === this.key) return;
    this.key = key;
    const prev = this.plane;
    const next = sectionPlane(mode, offset, flip);
    if (prev && next) prev.copy(next);
    else this.plane = next;

    if (sourcesChanged || Boolean(prev) !== on) {
      for (const [mat, old] of this.materials) {
        mat.clippingPlanes = old.planes;
        mat.clipShadows = old.shadows;
      }
      this.materials.clear();
      this.renderer.localClippingEnabled = on;
      this.sources[0]?.children.forEach(o => {
        if (o instanceof THREE.Mesh && o.userData.enclosedTerrain) o.geometry.setDrawRange(12, 12);
      });
      this.sources = on ? [city, shell] : [null, null];
      const plane = this.plane;
      if (plane) {
        for (const root of this.sources) {
          root?.traverse((o) => {
            if (!(o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Sprite)) return;
            if (o instanceof THREE.Mesh && o.userData.enclosedTerrain) o.geometry.setDrawRange(0, Infinity);
            for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
              if (this.materials.has(mat) || mat instanceof THREE.ShaderMaterial) continue;
              this.materials.set(mat, { planes: mat.clippingPlanes, shadows: mat.clipShadows });
              mat.clippingPlanes = [...(mat.clippingPlanes ?? []), plane];
              mat.clipShadows = true;
            }
          });
        }
      }
    }

    const preview = this.plane && !growing ? this.plane : null;
    if (preview) {
      city?.updateWorldMatrix(true, true);
      shell?.updateWorldMatrix(true, true);
    }
    const cut = preview
      ? sliceMeshes(sectionMeshes(city, shell), preview)
      : { faces: [], lines: [] };
    this.replace(this.cap, cut.faces);
    this.replace(this.hatch, cut.lines);
  }

  private replace(o: THREE.Mesh | THREE.LineSegments, vertices: number[]): void {
    o.geometry.dispose();
    o.geometry = new THREE.BufferGeometry();
    o.geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    o.visible = vertices.length > 0;
  }
}
