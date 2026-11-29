/** Export 3D : GLB (Blender) et STL (impression), avec matériaux simplifiés. */
import * as THREE from 'three';
import type { MaterialKit, MatSlot } from '../render/palettes';
import type { CityModel } from '../world/city';
import { BASE_DEPTH, HALF } from '../types';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bornAt, geometryEraOn } from '../render/sectionGeometry';

/** Garde seulement ce que lisent les logiciels 3D (tampons partagés, rien n'est copié). */
function slim(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) {
    if (src.hasAttribute(k)) g.setAttribute(k, src.getAttribute(k));
  }
  const era = src.getAttribute('aEra') as THREE.BufferAttribute | undefined;
  if (!era || !geometryEraOn()) {
    g.setIndex(src.index);
    return g;
  }
  // Chronologie : seuls les triangles déjà construits partent dans le fichier.
  const n = src.index ? src.index.count : src.getAttribute('position').count;
  const keep: number[] = [];
  for (let i = 0; i + 2 < n; i += 3) {
    const v = [i, i + 1, i + 2].map((k) => (src.index ? src.index.getX(k) : k));
    if (v.every((k) => bornAt(era, k))) keep.push(...v);
  }
  g.setIndex(keep);
  return g;
}

/** Déplie les cellules uniquement pour les formats qui attendent des triangles. */
function terrainGeometry(mesh: THREE.InstancedMesh): THREE.BufferGeometry {
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const cells: THREE.BufferGeometry[] = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const cell = slim(mesh.geometry).clone().applyMatrix4(matrix);
    if (mesh.instanceColor) {
      mesh.getColorAt(i, color);
      const attr = cell.getAttribute('color');
      for (let v = 0; v < attr.count; v++) attr.setXYZ(v, attr.getX(v)*color.r, attr.getY(v)*color.g, attr.getZ(v)*color.b);
    }
    cells.push(cell);
  }
  const merged = mergeGeometries(cells);
  if (!merged) throw new Error('Terrain export');
  return merged;
}

/** Copie exportable : terrain, eau, bâtiments et véhicules sur rails ; ni traits ni étiquettes. */
export function exportScene(model: CityModel, kit: MaterialKit, withWater: boolean): THREE.Group {
  const slots = new Map<THREE.Material, MatSlot>(
    (Object.keys(kit.materials) as MatSlot[]).map((s) => [kit.materials[s], s])
  );
  const mats = new Map<MatSlot, THREE.MeshStandardMaterial>();
  const matFor = (slot: MatSlot): THREE.MeshStandardMaterial => {
    let m = mats.get(slot);
    if (!m) {
      const src = kit.materials[slot];
      m = new THREE.MeshStandardMaterial({
        name: slot,
        color: src.color.clone(),
        vertexColors: src.vertexColors,
        roughness: slot === 'glass' || slot === 'water' ? 0.25 : 0.9,
        metalness: 0
      });
      if (slot === 'water') {
        m.transparent = true;
        m.opacity = 0.8;
      }
      mats.set(slot, m);
    }
    return m;
  };

  const out = new THREE.Group();
  out.name = 'SILO';
  const scale = model.group.scale.clone();
  model.group.scale.setScalar(1);
  model.group.updateMatrixWorld(true);
  model.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || (o instanceof THREE.InstancedMesh && !o.userData.terrain)) return;
    const slot = slots.get(o.material as THREE.Material);
    if (!slot || (slot === 'water' && !withWater)) return;
    const mesh = new THREE.Mesh(o instanceof THREE.InstancedMesh ? terrainGeometry(o) : slim(o.geometry), matFor(slot));
    mesh.name = slot;
    o.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    out.add(mesh);
  });
  model.group.scale.copy(scale);
  model.group.updateMatrixWorld(true);
  return out;
}

export async function exportGLB(model: CityModel, kit: MaterialKit): Promise<Blob> {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const data = await new GLTFExporter().parseAsync(exportScene(model, kit, true), { binary: true });
  return new Blob([data as ArrayBuffer], { type: 'model/gltf-binary' });
}

export async function exportSTL(model: CityModel, kit: MaterialKit): Promise<Blob> {
  const { STLExporter } = await import('three/addons/exporters/STLExporter.js');
  const root = exportScene(model, kit, false);
  const base = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 1.6, HALF * 2));
  base.position.y = -BASE_DEPTH - 0.7;
  root.add(base);
  // Z vers le haut, comme l'attendent les logiciels d'impression.
  root.rotation.x = Math.PI / 2;
  root.updateMatrixWorld(true);
  const data = new STLExporter().parse(root, { binary: true });
  base.geometry.dispose();
  return new Blob([data as unknown as ArrayBuffer], { type: 'model/stl' });
}
