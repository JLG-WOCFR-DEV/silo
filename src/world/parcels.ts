import type { RNG } from '../core/rng';
/** Découpe du sol constructible : îlots de terre, puis parcelles. */
import { GRID, WATER_LEVEL } from '../types';

export interface Parcel {
  cells: Array<{ x: number; z: number }>;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Composantes connexes de terre (hors route et hors eau). */
export function findLandBlocks(heights: Int16Array, roadMask: Uint8Array): Parcel[] {
  const visited = new Uint8Array(GRID * GRID);
  const blocks: Parcel[] = [];
  const stack: number[] = [];

  for (let start = 0; start < GRID * GRID; start++) {
    if (visited[start]) continue;
    if (roadMask[start] || heights[start] < WATER_LEVEL) continue;

    const cells: Array<{ x: number; z: number }> = [];
    stack.length = 0;
    stack.push(start);
    visited[start] = 1;

    while (stack.length > 0) {
      const i = stack.pop() as number;
      const x = i % GRID;
      const z = Math.floor(i / GRID);
      cells.push({ x, z });
      const neighbours = [
        [x - 1, z],
        [x + 1, z],
        [x, z - 1],
        [x, z + 1]
      ];
      for (const [nx, nz] of neighbours) {
        if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
        const ni = nz * GRID + nx;
        if (visited[ni] || roadMask[ni] || heights[ni] < WATER_LEVEL) continue;
        visited[ni] = 1;
        stack.push(ni);
      }
    }

    if (cells.length >= 4) {
      blocks.push(makeParcel(cells));
    }
  }

  return blocks;
}

function makeParcel(cells: Array<{ x: number; z: number }>): Parcel {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.z < minZ) minZ = c.z;
    if (c.z > maxZ) maxZ = c.z;
  }
  return { cells, minX, maxX, minZ, maxZ };
}

export function subdivide(block: Parcel, maxDim: number, rng: RNG): Parcel[] {
  const keySet = new Set(block.cells.map((c) => `${c.x},${c.z}`));
  const out: Parcel[] = [];
  const queue: Rect[] = [
    { x0: block.minX, z0: block.minZ, x1: block.maxX, z1: block.maxZ }
  ];

  while (queue.length > 0) {
    const r = queue.pop() as Rect;
    const w = r.x1 - r.x0 + 1;
    const d = r.z1 - r.z0 + 1;

    if (w <= maxDim && d <= maxDim) {
      emitLeaf(r, keySet, out);
      continue;
    }

    const splitAlongX = w > d ? true : d > w ? false : rng.chance(0.5);
    if (splitAlongX) {
      const cut = r.x0 + Math.max(1, Math.floor(w * rng.range(0.35, 0.65)));
      queue.push({ ...r, x1: cut - 1 });
      queue.push({ ...r, x0: cut });
    } else {
      const cut = r.z0 + Math.max(1, Math.floor(d * rng.range(0.35, 0.65)));
      queue.push({ ...r, z1: cut - 1 });
      queue.push({ ...r, z0: cut });
    }
  }

  return out.filter((p) => p.cells.length > 0);
}

function emitLeaf(r: Rect, keySet: Set<string>, out: Parcel[]): void {
  const cells: Array<{ x: number; z: number }> = [];
  for (let z = r.z0; z <= r.z1; z++) {
    for (let x = r.x0; x <= r.x1; x++) {
      if (keySet.has(`${x},${z}`)) cells.push({ x, z });
    }
  }
  if (cells.length === 0) return;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.z < minZ) minZ = c.z;
    if (c.z > maxZ) maxZ = c.z;
  }
  out.push({ cells, minX, maxX, minZ, maxZ });
}
