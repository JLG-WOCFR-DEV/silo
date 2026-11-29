/** Extrait GeoJSON WGS84 → cellules SILO. Nord en haut, proportions locales conservées.
 * Deux bits par cellule suffisent pour partager le plan sans conserver le fichier source. */
import type { GridSize } from '../types';
import type { Parcel } from './parcels';
import { extractRuns } from './roadNetwork';
import type { SitePlan } from './topology';

type Point = [number, number];
type Kind = 1 | 2 | 3; // emprise, voirie, eau (priorité croissante)
interface Shape { kind: Kind; polygon: boolean; paths: Point[][] }

export function validMap(token: string, size: GridSize): boolean {
  return token.length === Math.ceil(size * size / 3) && /^[A-Za-z0-9_-]+$/.test(token);
}

export function importGeoJSON(raw: string, size: GridSize): string {
  if (raw.length > 4_000_000) throw new Error('size');
  const input = JSON.parse(raw);
  const features = input?.type === 'FeatureCollection' ? input.features : [input];
  if (!Array.isArray(features)) throw new Error('features');
  const shapes: Shape[] = [];
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  let points = 0;
  function path(coords: unknown): Point[] {
    if (!Array.isArray(coords) || coords.length < 2) throw new Error('path');
    return coords.map(p => {
      if (++points > 100_000 || !Array.isArray(p)) throw new Error('coordinates');
      const [x, y] = p;
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 180 || Math.abs(y) > 90) throw new Error('WGS84');
      west = Math.min(x, west); east = Math.max(x, east);
      north = Math.max(y, north); south = Math.min(y, south);
      return [x, y];
    });
  }
  for (const f of features) {
    const g = f?.geometry;
    if (!g || !Array.isArray(g.coordinates)) continue;
    const tags = { ...f.properties, ...f.properties?.tags };
    const polygon = g.type === 'Polygon' || g.type === 'MultiPolygon';
    if (!polygon && g.type !== 'LineString' && g.type !== 'MultiLineString') continue;
    let kind: Kind;
    if (tags.natural === 'water' || tags.waterway || tags.water || tags.landuse === 'reservoir') kind = 3;
    else if (tags.highway) kind = 2;
    else if (polygon && tags.building && tags.building !== 'no') kind = 1;
    else continue;
    const parts = g.type.startsWith('Multi') ? g.coordinates : [g.coordinates];
    for (const part of parts) {
      const paths: Point[][] = polygon ? part.map(path) : [path(part)];
      if (!paths.length || (polygon && paths.some(r => r.length < 4))) throw new Error('polygon');
      shapes.push({ kind, polygon, paths });
    }
  }
  if (!shapes.length) throw new Error('empty');
  const aspect = Math.cos((north + south) * Math.PI / 360);
  const span = Math.max((east - west) * aspect, north - south);
  if (!span || east - west > 180) throw new Error('extent');
  const scale = (size - 2) / span;
  const cells = new Uint8Array(size * size);
  const put = (x: number, z: number, kind: Kind) => {
    const i = Math.floor(z) * size + Math.floor(x);
    cells[i] = Math.max(cells[i], kind);
  };
  let work = 0;
  for (const shape of shapes) {
    const rows: number[][] = Array.from({ length: size }, () => []);
    for (const ring of shape.paths) {
      const projected = ring.map(([x, y]) => [(x - (west + east) / 2) * aspect * scale + size / 2,
        ((north + south) / 2 - y) * scale + size / 2]);
      for (let i = 1; i < projected.length; i++) {
        const [x, z] = projected[i - 1], [u, v] = projected[i];
        if (shape.polygon) {
          for (let row = Math.ceil(Math.min(z, v) - 0.5); row + 0.5 < Math.max(z, v); row++) {
            rows[row].push(x + (row + 0.5 - z) * (u - x) / (v - z));
            if (++work > 2_000_000) throw new Error('complexity');
          }
        } else {
          const steps = Math.max(1, Math.ceil(2 * Math.max(Math.abs(u-x), Math.abs(v-z))));
          for (let s = 0; s <= steps; s++) put(x + (u-x)*s/steps, z + (v-z)*s/steps, shape.kind);
          work += steps;
          if (work > 2_000_000) throw new Error('complexity');
        }
      }
    }
    for (let z = 0; z < size; z++) {
      const row = rows[z].sort((a, b) => a-b);
      for (let i = 1; i < row.length; i += 2) {
        for (let x = Math.ceil(row[i-1]-0.5); x+0.5 < row[i]; x++) put(x,z,shape.kind);
      }
    }
  }
  if (!cells.some(Boolean)) throw new Error('empty raster');
  const bytes = new Uint8Array(cells.length / 4);
  cells.forEach((v, i) => { bytes[i >> 2] |= v << ((i % 4) * 2); });
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function importedSite(token: string, size: GridSize): SitePlan & { footprints: Uint8Array } {
  if (!validMap(token, size)) throw new Error('Invalid map');
  const bytes = atob(token.replaceAll('-', '+').replaceAll('_', '/'));
  const cells = Uint8Array.from({ length: size * size }, (_, i) => (bytes.charCodeAt(i >> 2) >> ((i % 4)*2)) & 3);
  const heights = Int16Array.from(cells, v => v === 3 ? 0 : 1);
  const roadMask = Uint8Array.from(cells, v => Number(v === 2));
  return { heights, roadMask, runs: extractRuns(roadMask, heights), riverMask: Uint8Array.from(cells, v => Number(v === 3)),
    riverPath: [], bridges: [], viaducts: [], radialCenter: null, footprints: Uint8Array.from(cells, v => Number(v === 1)) };
}

/** Rectangles inscrits dans les emprises, y compris autour des cours intérieures. */
export function footprintParcels(mask: Uint8Array, size: number): Parcel[] {
  const cells = mask.slice();
  const parcels: Parcel[] = [];
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const x = i % size, z = Math.floor(i / size);
    let right = x;
    while (right + 1 < size && cells[z * size + right + 1]) right++;
    let bottom = z;
    while (bottom + 1 < size && cells.subarray((bottom+1)*size+x, (bottom+1)*size+right+1).every(Boolean)) bottom++;
    const parcel: Parcel = { minX: x, maxX: right, minZ: z, maxZ: bottom, cells: [] };
    for (let r = z; r <= bottom; r++) for (let c = x; c <= right; c++) {
      cells[r*size+c] = 0;
      parcel.cells.push({ x: c, z: r });
    }
    parcels.push(parcel);
  }
  return parcels;
}
