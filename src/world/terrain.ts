import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createNoise2D } from 'simplex-noise';
import type { RNG } from '../core/rng';
import {
  BASE_DEPTH,
  CELL,
  GRID,
  HALF,
  LEVELS,
  STEP,
  WATER_LEVEL
} from '../types';
import type { TerrainMode } from '../types';

/** Construit la carte de hauteurs (bruit + mode : terrasses, mesas, crête, bassin). */
export function computeHeights(rng: RNG, mode: TerrainMode): Int16Array {
  const noise = createNoise2D(() => rng.next());
  const heights = new Int16Array(GRID * GRID);
  const fbm = (x: number, z: number) => {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < 4; o++) {
      sum += amp * noise(x * freq, z * freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  };

  for (let iz = 0; iz < GRID; iz++) {
    for (let ix = 0; ix < GRID; ix++) {
      const raw = fbm(ix * 0.055, iz * 0.055);
      const base = (raw + 1) / 2;
      let n01: number;
      switch (mode) {
        case 'mesas':
          n01 = Math.pow(base, 1.6) * 1.35 - 0.12;
          break;
        case 'ridge': {
          let r = 1 - Math.abs(raw) * 1.4;
          r = Math.max(0, r);
          n01 = Math.min(1, r * r * 1.35);
          break;
        }
        case 'basin': {
          const dx = (ix / GRID - 0.5) * 2;
          const dz = (iz / GRID - 0.5) * 2;
          const d = Math.hypot(dx, dz);
          n01 = Math.max(0, base * 1.4 - Math.pow(Math.min(1, d), 2.4) * 0.7 + 0.05);
          break;
        }
        default:
          n01 = base * 1.45 - 0.18;
      }
      n01 = Math.max(0, Math.min(1, n01));
      heights[iz * GRID + ix] = Math.min(LEVELS - 1, Math.max(0, Math.floor(n01 * LEVELS)));
    }
  }
  return heights;
}

export interface RiverCarve {
  mask: Uint8Array;
  /** Axe du méandre, en coordonnées monde (un point par cellule). */
  path: Array<{ x: number; z: number }>;
}

/** Creuse un chenal sinueux d'un bord à l'autre (hauteur 0 = eau). */
export function carveRiver(heights: Int16Array, rng: RNG): RiverCarve {
  const mask = new Uint8Array(GRID * GRID);
  const alongX = rng.chance(0.5);
  const noise = createNoise2D(() => rng.next());
  const amp = 2.4 + rng.next() * 3.2;
  const freq = 0.09 + rng.next() * 0.07;
  const phase = rng.next() * 8;
  const base = Math.floor(GRID * (0.3 + rng.next() * 0.4));
  const width = rng.chance(0.4) ? 1 : 2;
  const path: Array<{ x: number; z: number }> = [];

  const put = (x: number, z: number): void => {
    if (x < 0 || z < 0 || x >= GRID || z >= GRID) return;
    const i = z * GRID + x;
    mask[i] = 1;
    heights[i] = 0;
  };

  for (let t = 0; t < GRID; t++) {
    const n = noise(t * freq, phase);
    let c = Math.round(base + n * amp + Math.sin(t * 0.31 + phase) * 1.4);
    c = Math.max(1, Math.min(GRID - 2 - width, c));
    for (let w = 0; w < width; w++) {
      if (alongX) put(t, c + w);
      else put(c + w, t);
    }
    const mid = c + (width - 1) / 2;
    if (alongX) {
      path.push({ x: (t + 0.5) * CELL - HALF, z: (mid + 0.5) * CELL - HALF });
    } else {
      path.push({ x: (mid + 0.5) * CELL - HALF, z: (t + 0.5) * CELL - HALF });
    }
  }
  return { mask, path };
}

export interface TerrainMeshes {
  land: THREE.Mesh | null;
  tiles: THREE.InstancedMesh[];
  water: THREE.Mesh;
  stepEdges: THREE.BufferGeometry | null;
}

function paint(g: THREE.BufferGeometry, topShade: number, sideShade: number, wetRoad: boolean): void {
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const road = new Float32Array(count);
  for (let v = 0; v < count; v++) {
    const top = v >= 8 && v < 12;
    const s = top ? topShade : sideShade;
    colors[v * 3] = s;
    colors[v * 3 + 1] = s;
    colors[v * 3 + 2] = s;
    if (top && wetRoad) road[v] = 1;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aSiloRoad', new THREE.BufferAttribute(road, 1));
}

/** Fusionne les voxels de sol + plan d'eau + arêtes des marches. */
export function buildTerrainMeshes(
  heights: Int16Array,
  roadMask: Uint8Array,
  rng: RNG,
  groundMat: THREE.Material,
  waterMat: THREE.Material,
  skip?: Set<number>
): TerrainMeshes {
  const geos: THREE.BufferGeometry[] = [];
  // Une géométrie par niveau et par revêtement. Les instances ne déplacent que X/Z,
  // ce qui conserve les hauteurs monde attendues par le shader de construction.
  const batches = new Map<number, Array<{ x: number; z: number; shade: number }>>();

  for (let iz = 0; iz < GRID; iz++) {
    for (let ix = 0; ix < GRID; ix++) {
      const i = iz * GRID + ix;
      if (skip?.has(i)) continue;
      const lvl = heights[i];
      const isRoad = roadMask[i] === 1;
      const underwater = lvl < WATER_LEVEL;

      const topY = (lvl + 1) * STEP;
      const boxH = topY + BASE_DEPTH;
      const cy = topY - boxH / 2;
      const wx = (ix + 0.5) * CELL - HALF;
      const wz = (iz + 0.5) * CELL - HALF;

      let top: number;
      if (isRoad) {
        top = 0.34 + rng.next() * 0.04;
      } else if (underwater) {
        top = 0.52 + rng.next() * 0.06;
      } else {
        top = 0.86 + (lvl / (LEVELS - 1)) * 0.2 + rng.next() * 0.05;
      }
      const side = isRoad ? top * 1.05 : top * 0.62;

      if (GRID > 44) {
        // Les quatre flancs sont enfouis, même pendant la pousse uniforme du sol.
        const enclosed = ix > 0 && ix + 1 < GRID && iz > 0 && iz + 1 < GRID
          && [i - 1, i + 1, i - GRID, i + GRID].every(n => heights[n] >= lvl && !skip?.has(n));
        const key = lvl * 4 + Number(enclosed) * 2 + Number(isRoad && !underwater);
        let batch = batches.get(key);
        if (!batch) {
          batch = [];
          batches.set(key, batch);
        }
        batch.push({ x: wx, z: wz, shade: top });
        continue;
      }
      const g = new THREE.BoxGeometry(CELL, boxH, CELL);
      paint(g, top, side, isRoad && !underwater);
      g.translate(wx, cy, wz);
      geos.push(g);
    }
  }

  const tiles: THREE.InstancedMesh[] = [];
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  for (const [key, batch] of batches) {
    const road = key % 2 === 1;
    const topY = (Math.floor(key / 4) + 1) * STEP;
    const h = topY + BASE_DEPTH;
    const geo = new THREE.BoxGeometry(CELL, h, CELL);
    geo.translate(0, topY - h / 2, 0);
    paint(geo, 1, road ? 1.05 : 0.62, road);
    const mesh = new THREE.InstancedMesh(geo, groundMat, batch.length);
    if (key % 4 >= 2) {
      // BoxGeometry : dessus et dessous occupent les indices 12 à 23.
      mesh.userData.enclosedTerrain = true;
      geo.setDrawRange(12, 12);
    }
    batch.forEach(({ x, z, shade }, i) => {
      mesh.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
      mesh.setColorAt(i, color.setRGB(shade, shade, shade));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    tiles.push(mesh);
  }
  const merged = geos.length ? mergeGeometries(geos, false) : null;
  for (const g of geos) g.dispose();
  let land: THREE.Mesh | null = null;
  if (merged) {
    merged.computeBoundingSphere();
    land = new THREE.Mesh(merged, groundMat);
    land.castShadow = true;
    land.receiveShadow = true;
  }

  const span = GRID * CELL;
  const waterGeo = new THREE.PlaneGeometry(span, span);
  waterGeo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = WATER_LEVEL * STEP - 0.28;
  water.receiveShadow = true;
  water.userData.water = true;

  return { land, tiles, water, stepEdges: buildStepEdgeGeometry(heights) };
}

function buildStepEdgeGeometry(heights: Int16Array): THREE.BufferGeometry | null {
  const pos: number[] = [];
  const lvlAt = (x: number, z: number) =>
    x < 0 || z < 0 || x >= GRID || z >= GRID ? -1 : heights[z * GRID + x];

  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const lvl = lvlAt(x, z);
      const y = (lvl + 1) * STEP;
      const x0 = x * CELL - HALF;
      const x1 = (x + 1) * CELL - HALF;
      const z0 = z * CELL - HALF;
      const z1 = (z + 1) * CELL - HALF;
      if (lvlAt(x + 1, z) < lvl) pos.push(x1, y, z0, x1, y, z1);
      if (lvlAt(x - 1, z) < lvl) pos.push(x0, y, z0, x0, y, z1);
      if (lvlAt(x, z + 1) < lvl) pos.push(x0, y, z1, x1, y, z1);
      if (lvlAt(x, z - 1) < lvl) pos.push(x0, y, z0, x1, y, z0);
    }
  }
  if (pos.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
