/**
 * Macro-topologies urbaines :
 * - radial : citadelle concentrique, boulevards en anneaux, douve circulaire et portes
 * - arcology : méga-structure verticale à strates surélevées (mégapodiums + passerelles + tours hautes)
 * - archipelago : archipel d'îles escarpées reliées par des viaducs monumentaux habités
 */
import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import type { RNG } from '../core/rng';
import {
  BASE_DEPTH,
  CELL,
  FLOOR_H,
  GRID,
  HALF,
  LEVELS,
  STEP,
  WATER_LEVEL
} from '../types';
import type { District, StyleMode, TerrainMode, TopologyMode } from '../types';
import { box, cyl, tree } from '../architecture/builder';
import type { GeoBuckets } from '../architecture/builder';
import { pickStyleId, STYLES } from '../architecture/styles';
import type { Parcel } from './parcels';
import type { RiverPt } from './riverPath';
import type { Run } from './roadNetwork';
import { extractRuns } from './roadNetwork';
import { LAYER_YEAR } from '../core/era';
import type { BridgeSpan } from './bridges';
import type { Building } from './buildingInfo';
import type { Obstacle, Pad } from './walkable';
import { computeHeights, carveRiver } from './terrain';
import { planRoads } from './roadNetwork';
import { findBridgeSpans } from './bridges';

export interface ViaductSpan {
  axis: 'x' | 'z';
  line: number;
  from: number;
  to: number;
  level: number;
  inhabited: boolean;
}

export interface ArcologyDeck {
  cx: number;
  cz: number;
  w: number;
  d: number;
  deckY: number;
  groundY: number;
}

export interface SitePlan {
  heights: Int16Array;
  roadMask: Uint8Array;
  runs: Run[];
  riverMask: Uint8Array;
  riverPath: RiverPt[];
  bridges: BridgeSpan[];
  viaducts: ViaductSpan[];
  radialCenter: { x: number; z: number } | null;
}

const idx = (x: number, z: number): number => z * GRID + x;
const inBounds = (x: number, z: number): boolean => x >= 0 && z >= 0 && x < GRID && z < GRID;

/** Planifie terrain, routes, eau et ouvrages selon la macro-topologie choisie. */
export function planTopologySite(
  topology: TopologyMode,
  terrain: TerrainMode,
  rivers: boolean,
  rTer: RNG,
  rRoad: RNG,
  rRiv: RNG
): SitePlan {
  if (topology === 'radial') return planRadialSite(rivers, rTer, rRoad);
  if (topology === 'arcology') return planArcologySite(rivers, rTer, rRoad, rRiv);
  if (topology === 'archipelago') return planArchipelagoSite(rTer, rRoad);

  // Topologie 'grid' : comportement historique strictement inchangé.
  const heights = computeHeights(rTer, terrain);
  const plan = planRoads(heights, rRoad);
  let bridges: BridgeSpan[] = [];
  let riverPath: RiverPt[] = [];
  let riverMask: Uint8Array = new Uint8Array(GRID * GRID);
  if (rivers) {
    const carved = carveRiver(heights, rRiv);
    riverMask = carved.mask;
    riverPath = carved.path;
    bridges = findBridgeSpans(plan.runs, carved.mask);
    for (let i = 0; i < carved.mask.length; i++) {
      if (carved.mask[i]) plan.mask[i] = 0;
    }
  }
  return {
    heights,
    roadMask: plan.mask,
    runs: plan.runs,
    riverMask,
    riverPath,
    bridges,
    viaducts: [],
    radialCenter: null
  };
}

/** Cité radiale : acropole centrale, anneaux concentriques, douve circulaire et portes cardinales. */
function planRadialSite(rivers: boolean, rTer: RNG, rRoad: RNG): SitePlan {
  const noise = createNoise2D(() => rTer.next());
  const heights = new Int16Array(GRID * GRID);
  const roadMask = new Uint8Array(GRID * GRID);
  const riverMask = new Uint8Array(GRID * GRID);

  const cx = Math.round(GRID / 2 + rTer.range(-1.4, 1.4));
  const cz = Math.round(GRID / 2 + rTer.range(-1.4, 1.4));
  const innerRing = 7.4;
  const moatIn = 12.1;
  const moatOut = 14.3;
  const outerRing = 17.6;
  const seaEdge = 21.2;

  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const dx = x - cx;
      const dz = z - cz;
      const r = Math.hypot(dx, dz);
      const ang = Math.atan2(dz, dx);
      const wob = noise(Math.cos(ang) * 1.4, Math.sin(ang) * 1.4) * 1.1;
      const i = idx(x, z);

      if (r > seaEdge + wob) {
        heights[i] = 0;
        continue;
      }
      if (rivers && r >= moatIn && r <= moatOut) {
        heights[i] = 0;
        riverMask[i] = 1;
        continue;
      }

      let lvl: number;
      if (r <= 4.4) lvl = 6;
      else if (r <= innerRing) lvl = 5;
      else if (r < moatIn) lvl = 3 + (noise(x * 0.14, z * 0.14) > 0.25 ? 1 : 0);
      else if (r <= outerRing) lvl = 2 + (noise(x * 0.12, z * 0.12) > 0.1 ? 1 : 0);
      else lvl = 1 + (noise(x * 0.15, z * 0.15) > 0.3 ? 1 : 0);
      heights[i] = Math.min(LEVELS - 1, Math.max(WATER_LEVEL, lvl));
    }
  }

  // Anneaux concentriques (boulevards circulaires).
  const ringRadii = [innerRing, outerRing];
  for (const R of ringRadii) {
    for (let z = 1; z < GRID - 1; z++) {
      for (let x = 1; x < GRID - 1; x++) {
        const r = Math.hypot(x - cx, z - cz);
        const i = idx(x, z);
        if (Math.abs(r - R) <= 0.62 && heights[i] >= WATER_LEVEL) {
          roadMask[i] = 1;
        }
      }
    }
  }

  // 4 axes cardinaux traversant l'acropole jusqu'au pourtour + 2 diagonales secondaires.
  const viaducts: ViaductSpan[] = [];
  const paintRadialRoad = (x: number, z: number): void => {
    if (!inBounds(x, z)) return;
    const i = idx(x, z);
    if (riverMask[i]) return;
    if (heights[i] < WATER_LEVEL) return;
    roadMask[i] = 1;
  };

  for (let x = 2; x < GRID - 2; x++) paintRadialRoad(x, cz);
  for (let z = 2; z < GRID - 2; z++) paintRadialRoad(cx, z);

  // Diagonales sur l'anneau intérieur et extérieur.
  if (rRoad.chance(0.85)) {
    for (let d = -18; d <= 18; d++) {
      if (Math.abs(d) < 4) continue;
      paintRadialRoad(cx + d, cz + d);
      paintRadialRoad(cx + d, cz - d);
    }
  }

  // Ponts-portes monumentaux sur les 4 traversées cardinales de la douve circulaire.
  if (rivers) {
    const collectCardinalMoat = (axis: 'x' | 'z', line: number): void => {
      let i = 2;
      while (i < GRID - 2) {
        const cell = axis === 'x' ? idx(i, line) : idx(line, i);
        if (!riverMask[cell]) {
          i++;
          continue;
        }
        const s = i;
        while (i < GRID - 2 && riverMask[axis === 'x' ? idx(i, line) : idx(line, i)]) i++;
        const e = i - 1;
        if (e - s >= 0 && s > 2 && e < GRID - 3) {
          viaducts.push({ axis, line, from: s, to: e, level: 3, inhabited: false });
        }
      }
    };
    collectCardinalMoat('x', cz);
    collectCardinalMoat('z', cx);
  }

  // Trajectoire circulaire de la douve pour les barges.
  const riverPath: RiverPt[] = [];
  if (rivers) {
    const rMid = (moatIn + moatOut) / 2;
    const steps = 40;
    for (let k = 0; k <= steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      riverPath.push({
        x: (cx + 0.5 + Math.cos(a) * rMid) * CELL - HALF,
        z: (cz + 0.5 + Math.sin(a) * rMid) * CELL - HALF
      });
    }
  }

  // Crée des runs droits le long des axes cardinaux + cordes de l'anneau pour le trafic.
  const runs = extractRuns(roadMask, heights);
  return {
    heights,
    roadMask,
    runs,
    riverMask,
    riverPath,
    bridges: [],
    viaducts,
    radialCenter: { x: cx, z: cz }
  };
}

/** Méga-structure verticale : trame orthogonale monumentale en canyon + socles pour mégapodiums. */
function planArcologySite(rivers: boolean, rTer: RNG, rRoad: RNG, rRiv: RNG): SitePlan {
  const noise = createNoise2D(() => rTer.next());
  const heights = new Int16Array(GRID * GRID);
  const roadMask = new Uint8Array(GRID * GRID);

  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const dx = (x / GRID - 0.5) * 2;
      const dz = (z / GRID - 0.5) * 2;
      const rim = Math.hypot(dx, dz);
      const n = (noise(x * 0.08, z * 0.08) + 1) * 0.5;
      // Canyon profond au centre, contreforts en terrasses autour.
      const h = rim > 0.78 ? 3 + Math.floor(n * 3) : 1 + Math.floor(n * 2.3);
      heights[idx(x, z)] = Math.min(LEVELS - 1, Math.max(WATER_LEVEL, h));
    }
  }

  // Corridors monumentaux orthogonaux (super-îlots réguliers pour ancrer les mégapodiums).
  const jitter = () => Math.round(rRoad.range(-1, 1));
  const avenuesX = [9 + jitter(), 22 + jitter(), 35 + jitter()];
  const avenuesZ = [9 + jitter(), 22 + jitter(), 35 + jitter()];

  for (const az of avenuesZ) {
    for (let x = 1; x < GRID - 1; x++) {
      const i = idx(x, az);
      roadMask[i] = 1;
      heights[i] = Math.max(WATER_LEVEL, Math.min(heights[i], 2));
    }
  }
  for (const ax of avenuesX) {
    for (let z = 1; z < GRID - 1; z++) {
      const i = idx(ax, z);
      roadMask[i] = 1;
      heights[i] = Math.max(WATER_LEVEL, Math.min(heights[i], 2));
    }
  }

  let bridges: BridgeSpan[] = [];
  let riverPath: RiverPt[] = [];
  let riverMask: Uint8Array = new Uint8Array(GRID * GRID);
  if (rivers) {
    const carved = carveRiver(heights, rRiv);
    riverMask = carved.mask;
    riverPath = carved.path;
    const rawRuns = extractRuns(roadMask, heights);
    bridges = findBridgeSpans(rawRuns, carved.mask);
    for (let i = 0; i < carved.mask.length; i++) {
      if (carved.mask[i]) roadMask[i] = 0;
    }
  }

  const runs = extractRuns(roadMask, heights);
  return {
    heights,
    roadMask,
    runs,
    riverMask,
    riverPath,
    bridges,
    viaducts: [],
    radialCenter: null
  };
}

/** Archipel : 5 îles escarpées reliées par des viaducs monumentaux habités au-dessus des chenaux. */
function planArchipelagoSite(rTer: RNG, rRoad: RNG): SitePlan {
  const noise = createNoise2D(() => rTer.next());
  const heights = new Int16Array(GRID * GRID);
  const roadMask = new Uint8Array(GRID * GRID);
  const riverMask = new Uint8Array(GRID * GRID);

  const islands: Array<{ x: number; z: number; rx: number; rz: number; peak: number }> = [
    {
      x: Math.round(GRID * 0.5 + rTer.range(-2, 2)),
      z: Math.round(GRID * 0.5 + rTer.range(-2, 2)),
      rx: rTer.range(6.4, 7.6),
      rz: rTer.range(6.4, 7.6),
      peak: 6
    },
    {
      x: Math.round(GRID * 0.23 + rTer.range(-2, 2)),
      z: Math.round(GRID * 0.25 + rTer.range(-2, 2)),
      rx: rTer.range(5.4, 6.8),
      rz: rTer.range(5.2, 6.5),
      peak: 5
    },
    {
      x: Math.round(GRID * 0.77 + rTer.range(-2, 2)),
      z: Math.round(GRID * 0.24 + rTer.range(-2, 2)),
      rx: rTer.range(5.4, 6.8),
      rz: rTer.range(5.2, 6.6),
      peak: 5
    },
    {
      x: Math.round(GRID * 0.24 + rTer.range(-2, 2)),
      z: Math.round(GRID * 0.76 + rTer.range(-2, 2)),
      rx: rTer.range(5.6, 7.0),
      rz: rTer.range(5.4, 6.6),
      peak: 5
    },
    {
      x: Math.round(GRID * 0.76 + rTer.range(-2, 2)),
      z: Math.round(GRID * 0.75 + rTer.range(-2, 2)),
      rx: rTer.range(5.4, 6.8),
      rz: rTer.range(5.2, 6.5),
      peak: 4
    }
  ];

  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      let best = 0;
      for (const isl of islands) {
        const nx = (x - isl.x) / isl.rx;
        const nz = (z - isl.z) / isl.rz;
        const d = Math.hypot(nx, nz) + noise(x * 0.14, z * 0.14) * 0.22;
        if (d < 1.0) {
          const elev = Math.ceil((1 - d * d) * isl.peak);
          if (elev > best) best = elev;
        }
      }
      const i = idx(x, z);
      heights[i] = Math.min(LEVELS - 1, Math.max(0, best));
      if (heights[i] === 0) riverMask[i] = 1;
    }
  }

  // Voirie locale en croix sur chaque île.
  for (const isl of islands) {
    for (let d = -6; d <= 6; d++) {
      if (inBounds(isl.x + d, isl.z) && heights[idx(isl.x + d, isl.z)] >= WATER_LEVEL) {
        roadMask[idx(isl.x + d, isl.z)] = 1;
      }
      if (inBounds(isl.x, isl.z + d) && heights[idx(isl.x, isl.z + d)] >= WATER_LEVEL) {
        roadMask[idx(isl.x, isl.z + d)] = 1;
      }
    }
  }

  // Chaussées cardinales reliant l'île centrale aux 4 îles périphériques (+ 1 liaison périphérique).
  const links: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    rRoad.chance(0.5) ? [1, 2] : [3, 4]
  ];
  const viaducts: ViaductSpan[] = [];
  const seenViaduct = new Set<string>();

  const traceLink = (a: { x: number; z: number }, b: { x: number; z: number }, horizFirst: boolean): void => {
    const segs: Array<{ axis: 'x' | 'z'; line: number; from: number; to: number }> = horizFirst
      ? [
          { axis: 'x', line: a.z, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x) },
          { axis: 'z', line: b.x, from: Math.min(a.z, b.z), to: Math.max(a.z, b.z) }
        ]
      : [
          { axis: 'z', line: a.x, from: Math.min(a.z, b.z), to: Math.max(a.z, b.z) },
          { axis: 'x', line: b.z, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x) }
        ];

    for (const seg of segs) {
      let i = seg.from;
      while (i <= seg.to) {
        const cx = seg.axis === 'x' ? i : seg.line;
        const cz = seg.axis === 'x' ? seg.line : i;
        if (!inBounds(cx, cz)) {
          i++;
          continue;
        }
        const cell = idx(cx, cz);
        if (heights[cell] >= WATER_LEVEL) {
          roadMask[cell] = 1;
          i++;
          continue;
        }
        // Traversée maritime → viaduc monumental !
        const s = i;
        while (i <= seg.to) {
          const tx = seg.axis === 'x' ? i : seg.line;
          const tz = seg.axis === 'x' ? seg.line : i;
          if (!inBounds(tx, tz) || heights[idx(tx, tz)] >= WATER_LEVEL) break;
          i++;
        }
        const e = i - 1;
        if (e - s >= 1 && s > seg.from && e < seg.to) {
          const key = `${seg.axis}:${seg.line}:${s}:${e}`;
          if (!seenViaduct.has(key)) {
            seenViaduct.add(key);
            viaducts.push({
              axis: seg.axis,
              line: seg.line,
              from: s,
              to: e,
              level: 3,
              inhabited: e - s >= 3
            });
          }
        }
      }
    }
  };

  links.forEach(([ia, ib], k) => traceLink(islands[ia], islands[ib], k % 2 === 0));

  // Chenal navigable sinueux entre les îles pour les barges.
  const riverPath: RiverPt[] = [];
  const midZ = Math.round(GRID * 0.5);
  for (let t = 1; t < GRID - 1; t++) {
    // Cherche la cellule d'eau la plus proche de l'axe central en contournant l'île centrale.
    const zTarget = Math.round(midZ + Math.sin(t * 0.16) * 10);
    let bestZ = zTarget;
    for (let dz = 0; dz < 14; dz++) {
      const c1 = zTarget + dz;
      const c2 = zTarget - dz;
      if (inBounds(t, c1) && heights[idx(t, c1)] < WATER_LEVEL) {
        bestZ = c1;
        break;
      }
      if (inBounds(t, c2) && heights[idx(t, c2)] < WATER_LEVEL) {
        bestZ = c2;
        break;
      }
    }
    riverPath.push({
      x: (t + 0.5) * CELL - HALF,
      z: (bestZ + 0.5) * CELL - HALF
    });
  }

  const runs = extractRuns(roadMask, heights);
  return {
    heights,
    roadMask,
    runs,
    riverMask,
    riverPath,
    bridges: [],
    viaducts,
    radialCenter: null
  };
}

/** Zonage spécifique aux macro-topologies (citadelle radiale, arcologie, archipel). */
export function zoneTopologyParcel(
  topology: TopologyMode,
  parcel: Parcel,
  rng: RNG,
  radialCenter: { x: number; z: number } | null
): District | null {
  const px = (parcel.minX + parcel.maxX) / 2;
  const pz = (parcel.minZ + parcel.maxZ) / 2;

  if (topology === 'radial' && radialCenter) {
    const r = Math.hypot(px - radialCenter.x, pz - radialCenter.z);
    if (r < 6.4) return 'downtown';
    if (r < 12.1) return rng.chance(0.14) ? 'park' : 'mid';
    if (r > 18.2 && px > radialCenter.x && pz > radialCenter.z) return 'industry';
    if (rng.chance(0.12)) return 'park';
    return r < 17 ? 'mid' : 'low';
  }

  if (topology === 'arcology') {
    const dist = Math.hypot(px - GRID / 2, pz - GRID / 2) / (GRID * 0.5);
    if (dist < 0.45) return rng.chance(0.1) ? 'park' : 'downtown';
    if (dist < 0.72) return rng.chance(0.25) ? 'industry' : 'mid';
    return rng.chance(0.35) ? 'industry' : 'low';
  }

  if (topology === 'archipelago') {
    const dist = Math.hypot(px - GRID / 2, pz - GRID / 2);
    if (dist < 9.5) return rng.chance(0.1) ? 'park' : 'downtown';
    if (px > GRID * 0.55 && pz > GRID * 0.55) return rng.chance(0.5) ? 'industry' : 'mid';
    if (rng.chance(0.14)) return 'park';
    return dist < 17 ? 'mid' : 'low';
  }

  return null;
}

/** Construit les viaducs monumentaux (arches sur piles + pavillons habités type Ponte Vecchio). */
export function buildViaducts(
  b: GeoBuckets,
  viaducts: ViaductSpan[],
  rng: RNG
): number {
  let count = 0;
  const waterY = WATER_LEVEL * STEP - 0.25;

  for (const s of viaducts) {
    const along = ((s.from + s.to + 1) / 2) * CELL - HALF;
    const cross = (s.line + 0.5) * CELL - HALF;
    const cx = s.axis === 'x' ? along : cross;
    const cz = s.axis === 'x' ? cross : along;
    const spanLen = (s.to - s.from + 1) * CELL + 0.9;
    const deckY = (s.level + 1) * STEP + 0.08;
    const deckW = s.axis === 'x' ? spanLen : 2.1;
    const deckD = s.axis === 'z' ? spanLen : 2.1;

    // Tablier massif + parapets.
    box(b, 'secondary', cx, deckY, cz, deckW, 0.26, deckD, 0.96);
    box(b, 'dark', cx, deckY + 0.16, cz, deckW + 0.06, 0.07, deckD + 0.06, 0.88);
    const railOff = 0.92;
    if (s.axis === 'x') {
      box(b, 'accent', cx, deckY + 0.34, cz + railOff, spanLen, 0.26, 0.1, 1);
      box(b, 'accent', cx, deckY + 0.34, cz - railOff, spanLen, 0.26, 0.1, 1);
    } else {
      box(b, 'accent', cx + railOff, deckY + 0.34, cz, 0.1, 0.26, spanLen, 1);
      box(b, 'accent', cx - railOff, deckY + 0.34, cz, 0.1, 0.26, spanLen, 1);
    }

    // Piles monumentales et arches sous le tablier.
    const pierH = Math.max(1.2, deckY - waterY + BASE_DEPTH * 0.4);
    const nCells = s.to - s.from + 1;
    for (let k = 0; k <= nCells; k += 2) {
      const cellCoord = s.from + Math.min(k, nCells - 1);
      const px = s.axis === 'x' ? (cellCoord + 0.5) * CELL - HALF : cx;
      const pz = s.axis === 'z' ? (cellCoord + 0.5) * CELL - HALF : cz;
      box(
        b,
        'dark',
        px,
        deckY - 0.13 - pierH / 2,
        pz,
        s.axis === 'x' ? 0.58 : 2.25,
        pierH,
        s.axis === 'z' ? 0.58 : 2.25,
        0.84
      );
      // Têtes de pile en encorbellement.
      box(
        b,
        'primary',
        px,
        deckY - 0.36,
        pz,
        s.axis === 'x' ? 0.95 : 2.55,
        0.34,
        s.axis === 'z' ? 0.95 : 2.55,
        0.92
      );

      // Pavillons habités en encorbellement sur les viaducs longs (Ponte Vecchio futuriste).
      if (s.inhabited && k > 0 && k < nCells) {
        const side = k % 4 === 0 ? 1 : -1;
        const off = side * 1.48;
        const hx = s.axis === 'x' ? px : px + off;
        const hz = s.axis === 'z' ? pz : pz + off;
        const hFloors = rng.int(2, 4);
        const hHeight = hFloors * FLOOR_H;
        // Console porteuse sous le pavillon.
        box(b, 'dark', hx, deckY - 0.22, hz, 1.35, 0.42, 1.35, 0.82);
        // Volume habité + bande vitrée + toiture accent.
        box(b, 'primary', hx, deckY + hHeight / 2, hz, 1.28, hHeight, 1.28, rng.range(0.9, 1.04));
        box(b, 'glass', hx, deckY + hHeight * 0.55, hz, 1.34, hHeight * 0.38, 1.34, 1);
        box(b, 'accent', hx, deckY + hHeight + 0.12, hz, 1.08, 0.2, 1.08, 1);
        count++;
      }
    }

    // Portiques d'entrée pour les ponts-portes (radial / non habité).
    if (!s.inhabited) {
      const midGateH = 2.6;
      const gW = s.axis === 'x' ? 0.46 : 2.5;
      const gD = s.axis === 'z' ? 0.46 : 2.5;
      if (s.axis === 'x') {
        box(b, 'primary', cx, deckY + midGateH / 2, cz + 1.08, 0.52, midGateH, 0.38, 0.95);
        box(b, 'primary', cx, deckY + midGateH / 2, cz - 1.08, 0.52, midGateH, 0.38, 0.95);
      } else {
        box(b, 'primary', cx + 1.08, deckY + midGateH / 2, cz, 0.38, midGateH, 0.52, 0.95);
        box(b, 'primary', cx - 1.08, deckY + midGateH / 2, cz, 0.38, midGateH, 0.52, 0.95);
      }
      box(b, 'accent', cx, deckY + midGateH + 0.2, cz, gW, 0.36, gD, 1);
    }

    count++;
  }

  return count;
}

export interface ArcologyBuildResult {
  decks: ArcologyDeck[];
  structuresAdded: number;
  skyBuildings: number;
}

/**
 * Construit les strates supérieures d'une arcologie : mégapodiums sur pilotis,
 * passerelles aériennes et une seconde couche de bâtiments + jardins en altitude.
 */
export function buildArcologyStrata(
  buckets: GeoBuckets,
  heights: Int16Array,
  style: StyleMode,
  detail: number,
  greenery: boolean,
  rng: RNG,
  buildings: Building[],
  walkPads: Pad[],
  obstacles: Obstacle[],
  pads: Array<{ x: number; y: number; z: number }>
): ArcologyBuildResult {
  const decks: ArcologyDeck[] = [];
  let structuresAdded = 0;
  let skyBuildings = 0;

  // 3 emplacements de mégapodiums répartis sur les super-îlots centraux.
  const candidates: Array<{ gx: number; gz: number; w: number; d: number; liftFloors: number }> = [
    { gx: 15, gz: 15, w: 12.5, d: 12.5, liftFloors: 7 },
    { gx: 29, gz: 15, w: 11.5, d: 11.5, liftFloors: 9 },
    { gx: 22, gz: 29, w: 14.0, d: 11.5, liftFloors: 6 }
  ];

  for (const cand of candidates) {
    const cx = (cand.gx + 0.5) * CELL - HALF + rng.range(-1.2, 1.2);
    const cz = (cand.gz + 0.5) * CELL - HALF + rng.range(-1.2, 1.2);
    // Altitude max du terrain sous la dalle.
    let maxLvl = WATER_LEVEL;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const ix = Math.min(GRID - 1, Math.max(0, cand.gx + dx));
        const iz = Math.min(GRID - 1, Math.max(0, cand.gz + dz));
        if (heights[idx(ix, iz)] > maxLvl) maxLvl = heights[idx(ix, iz)];
      }
    }
    const groundY = (maxLvl + 1) * STEP;
    const deckY = groundY + cand.liftFloors * FLOOR_H + 1.8;
    const deck: ArcologyDeck = { cx, cz, w: cand.w, d: cand.d, deckY, groundY };
    decks.push(deck);

    buckets.grow = [0.68, groundY];
    // Chronologie : une mégadalle tous les sept ans, sans toucher au tirage.
    const deckYear = LAYER_YEAR.arcology + (decks.length - 1) * 7;
    buckets.era = deckYear;

    // 4 méga-pilotis d'angle ancrés dans le socle + contreforts.
    const pillarH = deckY - groundY + BASE_DEPTH * 0.7;
    const pxOff = cand.w * 0.42;
    const pzOff = cand.d * 0.42;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cx + sx * pxOff;
        const pz = cz + sz * pzOff;
        box(buckets, 'dark', px, deckY - pillarH / 2 - 0.35, pz, 1.35, pillarH, 1.35, 0.8);
        box(buckets, 'primary', px, deckY - 1.15, pz, 1.85, 0.7, 1.85, 0.9);
      }
    }

    // Dalle structurale en caisson + liseré signalétique.
    box(buckets, 'dark', cx, deckY - 0.55, cz, cand.w + 0.4, 0.65, cand.d + 0.4, 0.86);
    box(buckets, 'secondary', cx, deckY - 0.08, cz, cand.w, 0.32, cand.d, 0.98);
    box(buckets, 'accent', cx, deckY + 0.14, cz + cand.d / 2, cand.w, 0.14, 0.14, 1);
    box(buckets, 'accent', cx, deckY + 0.14, cz - cand.d / 2, cand.w, 0.14, 0.14, 1);
    box(buckets, 'accent', cx + cand.w / 2, deckY + 0.14, cz, 0.14, 0.14, cand.d, 1);
    box(buckets, 'accent', cx - cand.w / 2, deckY + 0.14, cz, 0.14, 0.14, cand.d, 1);
    structuresAdded++;

    walkPads.push({ x: cx, z: cz, w: cand.w, d: cand.d, y: deckY + 0.08, year: deckYear });

    // Seconde strate urbaine : 3 bâtiments + bosquets posés sur la dalle aérienne !
    const slots: Array<{ ox: number; oz: number; bw: number; bd: number; floors: number }> = [
      { ox: -cand.w * 0.24, oz: -cand.d * 0.22, bw: cand.w * 0.36, bd: cand.d * 0.38, floors: rng.int(5, 11) },
      { ox: cand.w * 0.24, oz: -cand.d * 0.18, bw: cand.w * 0.32, bd: cand.d * 0.36, floors: rng.int(4, 9) },
      { ox: 0, oz: cand.d * 0.24, bw: cand.w * 0.44, bd: cand.d * 0.3, floors: rng.int(3, 7) }
    ];

    for (const [slotIndex, sl] of slots.entries()) {
      buckets.grow = [0.76 + rng.next() * 0.12, deckY + 0.08];
      const year = deckYear + 4 + slotIndex * 5;
      buckets.era = year;
      const styleId = pickStyleId(style, 'downtown', rng);
      const bx = cx + sl.ox;
      const bz = cz + sl.oz;
      const bounds = new THREE.Box3();
      buckets.watch = bounds;
      STYLES[styleId]({
        x: bx,
        z: bz,
        baseY: deckY + 0.08,
        w: Math.max(2.2, sl.bw),
        d: Math.max(2.2, sl.bd),
        maxFloors: sl.floors,
        detail,
        greenery,
        rng,
        b: buckets
      });
      buckets.watch = null;
      if (!bounds.isEmpty()) {
        buildings.push({
          id: buildings.length,
          style: styleId,
          district: 'downtown',
          floors: sl.floors,
          x: bx,
          z: bz,
          w: Math.max(2.2, sl.bw),
          d: Math.max(2.2, sl.bd),
          baseY: deckY + 0.08,
          year,
          min: [bounds.min.x, bounds.min.y, bounds.min.z],
          max: [bounds.max.x, bounds.max.y, bounds.max.z]
        });
        obstacles.push({
          x: bx,
          z: bz,
          w: sl.bw * 0.94,
          d: sl.bd * 0.94,
          y0: deckY + 0.08,
          y1: bounds.max.y,
          year
        });
        skyBuildings++;
      }
      structuresAdded++;
      pads.push({ x: bx, y: deckY + 0.08 + sl.floors * FLOOR_H + 0.6, z: bz });
    }

    // Jardins suspendus sur le bord de la mégadalle.
    if (greenery) {
      buckets.grow = [0.88, deckY + 0.08];
      buckets.era = deckYear + 2;
      for (let t = 0; t < 4; t++) {
        const tx = cx + (t % 2 === 0 ? -1 : 1) * (cand.w * 0.36) + rng.range(-0.6, 0.6);
        const tz = cz + (t < 2 ? 1 : -1) * (cand.d * 0.34) + rng.range(-0.5, 0.5);
        tree(buckets, tx, deckY + 0.08, tz, rng.range(0.7, 1.15), rng);
      }
    }
  }

  // Passerelles aériennes (skybridges) reliant les mégapodiums entre eux.
  for (let i = 0; i < decks.length; i++) {
    const a = decks[i];
    const bDeck = decks[(i + 1) % decks.length];
    const midX = (a.cx + bDeck.cx) / 2;
    const midZ = (a.cz + bDeck.cz) / 2;
    const bridgeY = Math.min(a.deckY, bDeck.deckY) - 0.1;
    const dx = bDeck.cx - a.cx;
    const dz = bDeck.cz - a.cz;
    const len = Math.hypot(dx, dz);
    const ry = -Math.atan2(dz, dx);
    buckets.grow = [0.74, bridgeY];
    buckets.era = LAYER_YEAR.arcology + decks.length * 7 + 2;
    box(buckets, 'secondary', midX, bridgeY, midZ, len, 0.36, 1.9, 0.96, ry);
    box(buckets, 'glass', midX, bridgeY + 0.62, midZ, len * 0.92, 0.85, 1.55, 1, ry);
    box(buckets, 'accent', midX, bridgeY + 1.12, midZ, len * 0.94, 0.14, 1.7, 1, ry);
    // Pylône intermédiaire sous la passerelle si la portée est longue.
    if (len > 16) {
      const h = bridgeY + BASE_DEPTH * 0.5;
      cyl(buckets, 'dark', midX, bridgeY - h / 2, midZ, 0.32, 0.45, h, 6, 0.84);
    }
    structuresAdded++;
  }

  return { decks, structuresAdded, skyBuildings };
}
