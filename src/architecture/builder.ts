/**
 * Primitives d'architecture : seaux de géométrie par matériau, fusion, formes de base.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RNG } from '../core/rng';

export type Slot = 'primary' | 'secondary' | 'accent' | 'glass' | 'dark' | 'foliage';

export interface PlotCtx {
  x: number;
  z: number;
  baseY: number;
  w: number;
  d: number;
  maxFloors: number;
  detail: number;
  greenery: boolean;
  rng: RNG;
  b: GeoBuckets;
}

export type StyleFn = (c: PlotCtx) => void;

/**
 * Fusionne des géométries même si certaines sont indexées et d'autres non
 * (icosaèdre vs box) — sinon mergeGeometries renvoie null et tout le seau disparaît.
 */
export function mergeCompatible(list: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (list.length === 0) return null;
  const hasIndexed = list.some((g) => g.index !== null);
  const hasNonIndexed = list.some((g) => g.index === null);
  const prepared =
    hasIndexed && hasNonIndexed
      ? list.map((g) => {
          if (g.index === null) return g;
          const next = g.toNonIndexed();
          g.dispose();
          return next;
        })
      : list;
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged;
}

/** Accumule des morceaux par slot de matériau, puis les fusionne en un mesh. */
export class GeoBuckets {
  private map = new Map<Slot, THREE.BufferGeometry[]>();
  /** Si défini, englobe toute géométrie ajoutée (boîte du bâtiment en cours). */
  watch: THREE.Box3 | null = null;
  /** Chantier animé : naissance (0–1) et altitude de base des prochaines géométries. */
  grow: [number, number] = [0.2, 0];
  /** Chronologie : année de naissance des prochaines géométries (0 = toujours là). */
  era = 0;

  add(slot: Slot, g: THREE.BufferGeometry): void {
    if (this.watch) {
      g.computeBoundingBox();
      if (g.boundingBox) this.watch.union(g.boundingBox);
    }
    const n = g.getAttribute('position').count;
    const grow = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) grow.set(this.grow, i * 2);
    g.setAttribute('aGrow', new THREE.BufferAttribute(grow, 2));
    g.setAttribute('aEra', new THREE.BufferAttribute(new Float32Array(n).fill(this.era), 1));
    let list = this.map.get(slot);
    if (!list) {
      list = [];
      this.map.set(slot, list);
    }
    list.push(g);
  }

  merged(matFor: (slot: Slot) => THREE.Material): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    for (const [slot, list] of this.map) {
      if (list.length === 0) continue;
      const merged = mergeCompatible(list);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, matFor(slot));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      meshes.push(mesh);
    }
    return meshes;
  }
}

/** Teinte vertex (couleur unique) pour varier légèrement les volumes d'un même matériau. */
export function shade(g: THREE.BufferGeometry, s: number): THREE.BufferGeometry {
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = s;
    colors[i * 3 + 1] = s;
    colors[i * 3 + 2] = s;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

export function box(
  b: GeoBuckets,
  slot: Slot,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  s = 1,
  ry = 0
): void {
  const g = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Matrix4().makeRotationY(ry);
  m.setPosition(x, y, z);
  g.applyMatrix4(m);
  b.add(slot, shade(g, s));
}

export function cyl(
  b: GeoBuckets,
  slot: Slot,
  x: number,
  y: number,
  z: number,
  rTop: number,
  rBot: number,
  h: number,
  seg: number,
  s = 1,
  axis: 'x' | 'y' | 'z' = 'y'
): void {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  else if (axis === 'z') g.rotateX(Math.PI / 2);
  const m = new THREE.Matrix4().makeTranslation(x, y, z);
  g.applyMatrix4(m);
  b.add(slot, shade(g, s));
}

export function dome(
  b: GeoBuckets,
  slot: Slot,
  x: number,
  y: number,
  z: number,
  r: number,
  s = 1
): void {
  const g = new THREE.IcosahedronGeometry(r, 1);
  g.scale(1, 0.78, 1);
  g.translate(x, y, z);
  b.add(slot, shade(g, s));
}

export function tree(b: GeoBuckets, x: number, y: number, z: number, size: number, rng: RNG): void {
  cyl(b, 'dark', x, y + 0.3 * size, z, 0.07 * size, 0.09 * size, 0.6 * size, 5, 0.9);
  dome(b, 'foliage', x, y + 0.95 * size, z, 0.5 * size, rng.range(0.85, 1.1));
  if (size > 1.2) {
    dome(
      b,
      'foliage',
      x + rng.range(-0.25, 0.25),
      y + 1.35 * size,
      z + rng.range(-0.25, 0.25),
      0.32 * size,
      rng.range(0.8, 1)
    );
  }
}
