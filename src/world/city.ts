/**
 * Générateur de ville : terrain, routes, parcelles, styles, métro, port, rail.
 */
import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { createRng } from '../core/rng';
import type { RNG } from '../core/rng';
import type { AppState } from '../core/state';
import { BASE_DEPTH, CELL, FLOOR_H, GRID, HALF, setGrid, STEP, WATER_LEVEL } from '../types';
import type { District } from '../types';
import { LAYER_YEAR, parcelYear, spreadYear, volumeYear } from '../core/era';
import { GeoBuckets, box, cyl, tree } from '../architecture/builder';
import { maxFloorsFor, pickStyleId, STYLES } from '../architecture/styles';
import type { MaterialKit } from '../render/palettes';
import { footprintParcels, importedSite } from './osmImport';
import { zoneParcel } from './districts';
import { composePlot } from './massing';
import { findLandBlocks, subdivide } from './parcels';
import type { Run } from './roadNetwork';
import { buildRail } from './rail';
import type { TrainRig } from './rail';
import { buildTerrainMeshes } from './terrain';
import { buildBridges } from './bridges';
import { buildMarket } from './market';
import type { Plaza } from './market';
import type { RiverPt } from './riverPath';
import { buildMetroPit, buildMetroShuttle, metroSectionLines, planMetroPit } from './metro';
import type { MetroShuttle } from './metro';
import { buildAntiqueWorks } from './antique';
import { buildHarbor } from './harbor';
import type { CraneRig } from './harbor';
import { jitterLineGeometry } from './jitter';
import type { SegmentTags } from './jitter';
import { makeLabel } from '../render/labels';
import { districtTitle, marketTitle } from './placeNames';
import type { StackEmitter } from '../render/smoke';
import type { Building } from './buildingInfo';
import type { WalkWorld, Pad, Obstacle } from './walkable';
import { extractRuns } from './roadNetwork';
import { buildArcologyStrata, buildViaducts, planTopologySite, zoneTopologyParcel } from './topology';
import {
  applyRoadEdits,
  applyTerrainEdits,
  cellKeyFromWorld,
  countEdits,
  decodeEdits,
  zoneOverrideForParcel
} from './edits';

/** Segment d'eau navigable (barges / port), en cellules de grille. */
export interface WaterLane {
  axis: 'x' | 'z';
  line: number;
  from: number;
  to: number;
}

export interface Berth {
  axis: 'x' | 'z';
  line: number;
  u: number;
}

export interface ZoneCounts {
  downtown: number;
  mid: number;
  low: number;
  industry: number;
}

export interface CityModel {
  group: THREE.Group;
  runs: Run[];
  waterLanes: WaterLane[];
  pads: RoofPad[];
  berths: Berth[];
  cranes: CraneRig[];
  train: TrainRig | null;
  structures: number;
  labels: THREE.Sprite[];
  metroLevels: number;
  metroShuttle: MetroShuttle | null;
  quays: number;
  zones: ZoneCounts;
  stacks: StackEmitter[];
  sector: 'CIVIC' | 'INDUSTRY' | 'ANTIQUE';
  minimapRoads: Uint8Array;
  minimapWater: Uint8Array;
  metroRect: { x: number; z: number; s: number } | null;
  railRx: number;
  railRz: number;
  bridges: number;
  viaducts: number;
  arcologyDecks: number;
  skyBuildings: number;
  editCount: number;
  riverPath: RiverPt[];
  plazas: Plaza[];
  markets: number;
  districts: DistrictSpot[];
  buildings: Building[];
  walk: WalkWorld;
  heights: Int16Array;
  water: THREE.Mesh;
  born: number;
  dispose(): void;
}

export interface DistrictSpot {
  id: District;
  title: string;
  x: number;
  y: number;
  z: number;
}

export interface RoofPad {
  x: number;
  y: number;
  z: number;
}

/** Repère les runs d'eau d'au moins 4 cellules (axes X et Z). */
function planWaterLanes(heights: Int16Array): WaterLane[] {
  const isWater = (x: number, z: number) =>
    x >= 0 && z >= 0 && x < GRID && z < GRID && heights[z * GRID + x] < WATER_LEVEL;

  const lanes: WaterLane[] = [];
  for (let z = 0; z < GRID; z++) {
    let x = 0;
    while (x < GRID) {
      if (!isWater(x, z)) {
        x++;
        continue;
      }
      const s = x;
      while (x < GRID && isWater(x, z)) x++;
      if (x - s >= 4) lanes.push({ axis: 'x', line: z, from: s, to: x - 1 });
    }
  }
  for (let x = 0; x < GRID; x++) {
    let z = 0;
    while (z < GRID) {
      if (!isWater(x, z)) {
        z++;
        continue;
      }
      const s = z;
      while (z < GRID && isWater(x, z)) z++;
      if (z - s >= 4) lanes.push({ axis: 'z', line: x, from: s, to: z - 1 });
    }
  }
  return lanes;
}

interface DimSpot {
  x: number;
  z: number;
  y: number;
  w: number;
  d: number;
}

const MARGIN = 1.15;
/** Ordre du chantier : faubourgs d'abord, centre en dernier. */
const BIRTH: Record<District, number> = { low: 0.28, industry: 0.38, mid: 0.48, downtown: 0.62, park: 0.8 };
const EDGE_ANGLE = 20;
const FLAT_DECK = new Set<string>(['tower', 'unite', 'plugin', 'bigroof', 'lattice']);

function addEdges(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  visMat: THREE.Material,
  hidMat: THREE.Material,
  jitterSeed: number,
  terrain = false,
  tags: SegmentTags | null = null
): void {
  const jitters = jitterLineGeometry(geo, 0.07, jitterSeed, 2.6, tags);
  geo.dispose();
  const vis = new THREE.LineSegments(jitters, visMat);
  vis.userData.edges = true;
  if (terrain) vis.userData.terrain = true;
  vis.renderOrder = 2;
  vis.visible = false;
  const hid = new THREE.LineSegments(jitters, hidMat);
  hid.userData.edgesHidden = true;
  hid.renderOrder = -1;
  hid.visible = false;
  parent.add(vis, hid);
}

function withEdges(
  mesh: THREE.Mesh,
  visMat: THREE.Material,
  hidMat: THREE.Material,
  jitterSeed: number
): void {
  const geo = new THREE.EdgesGeometry(mesh.geometry, EDGE_ANGLE);
  addEdges(mesh.parent as THREE.Object3D, geo, visMat, hidMat, jitterSeed, false, edgeTags(mesh.geometry, geo));
}

/** Clé numérique d'une position (grille de 1/256), sans chaîne : la ville compte des centaines de milliers de sommets. */
function posKey(x: number, y: number, z: number): number {
  const q = (v: number, off: number) => Math.round((v + off) * 256);
  return (q(x, 64) * 65536 + q(z, 64)) * 65536 + q(y, 64);
}

/**
 * Les arêtes n'ont que des positions : on leur rend la naissance du volume dont elles viennent,
 * pour que le trait encre pousse et disparaisse avec lui. Sommets partagés : le plus tardif l'emporte.
 */
export function edgeTags(src: THREE.BufferGeometry, edges: THREE.BufferGeometry): SegmentTags | null {
  const era = src.getAttribute('aEra');
  const grow = src.getAttribute('aGrow');
  if (!era || !grow) return null;
  const pos = src.getAttribute('position');
  const best = new Map<number, number>();
  for (let i = 0; i < pos.count; i++) {
    const k = posKey(pos.getX(i), pos.getY(i), pos.getZ(i));
    const prev = best.get(k);
    if (prev === undefined || era.getX(i) > era.getX(prev)) best.set(k, i);
  }
  const ep = edges.getAttribute('position');
  const n = Math.floor(ep.count / 2);
  const tags: SegmentTags = { grow: new Float32Array(n * 2), era: new Float32Array(n) };
  for (let s = 0; s < n; s++) {
    const a = best.get(posKey(ep.getX(s * 2), ep.getY(s * 2), ep.getZ(s * 2)));
    const b = best.get(posKey(ep.getX(s * 2 + 1), ep.getY(s * 2 + 1), ep.getZ(s * 2 + 1)));
    const i = a === undefined ? b : b === undefined ? a : era.getX(b) > era.getX(a) ? b : a;
    if (i === undefined) continue;
    tags.grow[s * 2] = grow.getX(i);
    tags.grow[s * 2 + 1] = grow.getY(i);
    tags.era[s] = era.getX(i);
  }
  return tags;
}

export class CityGenerator {
  constructor(private kit: MaterialKit, private label = makeLabel) {}

  /** Assemble une ville complète à partir de l'état (graine, densité, options). */
  build(state: AppState): CityModel {
    setGrid(state.gridSize);
    const seed = state.seed;
    const rTer = createRng(seed, 'terrain');
    const rRoad = createRng(seed, 'roads');
    const rZone = createRng(seed, 'zones');
    const rPar = createRng(seed, 'parcels');
    const rArch = createRng(seed, state.variant > 0 ? `arch#${state.variant}` : 'arch');
    // Secteur et fosse font partie du site : ils suivent le tirage d'origine, même en variante.
    const rSite = state.variant > 0 ? createRng(seed, 'arch') : rArch;
    const rShade = createRng(seed, 'shade');
    const rJit = createRng(seed, 'jitter');

    const imported = state.map ? importedSite(state.map, GRID) : null;
    const site = imported ?? planTopologySite(
      state.topology,
      state.terrain,
      state.rivers,
      rTer,
      rRoad,
      createRng(seed, 'river')
    );
    const heights = site.heights;
    const edits = decodeEdits(state.edits);
    const editCount = countEdits(edits);
    let runs = site.runs;
    if (editCount > 0) {
      applyTerrainEdits(heights, edits);
      applyRoadEdits(site.roadMask, heights, edits);
      if (Object.keys(edits.roads).length > 0 || Object.keys(edits.terrain).length > 0) {
        runs = extractRuns(site.roadMask, heights);
      }
    }
    const plan = { mask: site.roadMask, runs };
    const bridgeSpans = site.bridges;
    const viaductSpans = site.viaducts;
    const riverPath = site.riverPath;
    const sector =
      state.sector === 'auto'
        ? rSite.chance(0.24)
          ? 'ANTIQUE'
          : rSite.chance(0.3)
            ? 'INDUSTRY'
            : 'CIVIC'
        : (state.sector.toUpperCase() as 'CIVIC' | 'INDUSTRY' | 'ANTIQUE');

    const group = new THREE.Group();
    const labels: THREE.Sprite[] = [];
    const dimSpots: DimSpot[] = [];
    const metro = state.metro ? planMetroPit(heights, plan.mask, rSite) : null;
    const terrain = buildTerrainMeshes(
      heights,
      plan.mask,
      rShade,
      this.kit.mat('ground'),
      this.kit.mat('water'),
      metro?.skip
    );
    for (const land of terrain.land ? [terrain.land] : terrain.tiles) {
      land.userData.solid = true;
      land.userData.terrain = true;
      group.add(land);
    }
    terrain.water.userData.solid = true;
    group.add(terrain.water);
    if (terrain.stepEdges) {
      addEdges(group, terrain.stepEdges, this.kit.line, this.kit.lineHidden, Math.floor(rJit.next() * 1e9), true);
    }
    if (metro) {
      addEdges(
        group,
        metroSectionLines(metro),
        this.kit.line,
        this.kit.lineHidden,
        Math.floor(rJit.next() * 1e9)
      );
    }

    const zoneNoise = createNoise2D(() => rZone.next());
    const waterLanes = planWaterLanes(heights);
    const footprints = imported?.footprints;
    const hasFootprints = footprints?.some(Boolean);
    const blocks = footprints && hasFootprints
      ? footprintParcels(footprints.map((v, i) => heights[i] >= WATER_LEVEL && !plan.mask[i] && !metro?.skip.has(i) ? v : 0), GRID)
      : findLandBlocks(heights, plan.mask);
    const maxDim = state.density === 'minimal' ? 7 : state.density === 'moderate' ? 5 : 4;
    const detail = state.detail === 'minimal' ? 0 : state.detail === 'moderate' ? 1 : 2;

    const buckets = new GeoBuckets();
    const buildings: Building[] = [];
    const walkPads: Pad[] = [];
    const obstacles: Obstacle[] = [];
    const rGrow = createRng(seed, 'growth');
    const roadAdjacency = collectRoadAdjacent(plan.mask);
    const builtCells = new Set<string>();
    const pads: RoofPad[] = [];
    let heliPads = 0;
    let structures = 0;
    const zones: ZoneCounts = { downtown: 0, mid: 0, low: 0, industry: 0 };
    const stacks: StackEmitter[] = [];
    const plazas: Plaza[] = [];
    const wantMarkets = state.density === 'minimal' ? 1 : state.density === 'many' ? 2 : 2;
    const districtSpot: Record<District, { x: number; z: number; y: number; n: number }> = {
      downtown: { x: 0, z: 0, y: 0, n: 0 },
      mid: { x: 0, z: 0, y: 0, n: 0 },
      low: { x: 0, z: 0, y: 0, n: 0 },
      industry: { x: 0, z: 0, y: 0, n: 0 },
      park: { x: 0, z: 0, y: 0, n: 0 }
    };

    for (const block of blocks) {
      for (const parcel of (hasFootprints ? [block] : subdivide(block, maxDim, rPar))) {
        for (const c of parcel.cells) builtCells.add(`${c.x},${c.z}`);
        const baseDistrict = zoneParcel(parcel, rPar, zoneNoise);
        const topoDistrict =
          state.topology === 'grid'
            ? null
            : zoneTopologyParcel(state.topology, parcel, rPar, site.radialCenter);
        const district = zoneOverrideForParcel(parcel, edits) ?? topoDistrict ?? (hasFootprints && baseDistrict === 'park' ? 'low' : baseDistrict);

        const settled = parcelYear(seed, state.variant, parcel.minX, parcel.minZ, district);
        buckets.era = settled;
        if (district === 'park') {
          if (state.greenery) plantGrove(buckets, parcel, heights, rArch, detail);
          continue;
        }
        if (!hasFootprints && parcel.cells.length < 3) {
          if (state.greenery && rArch.chance(detail > 0 ? 0.7 : 0.4)) {
            plantGrove(buckets, parcel, heights, rArch, detail, 1);
          }
          continue;
        }

        let maxLvl = 0;
        for (const c of parcel.cells) {
          const l = heights[c.z * GRID + c.x];
          if (l > maxLvl) maxLvl = l;
        }
        if (maxLvl < 1) continue;

        if (
          !hasFootprints && plazas.length < wantMarkets &&
          district !== 'industry' &&
          parcel.cells.length >= 6 &&
          rArch.chance(plazas.length === 0 ? 0.34 : 0.1)
        ) {
          buckets.grow = [0.55, (maxLvl + 1) * STEP];
          buckets.era = spreadYear(seed, `market:${parcel.minX},${parcel.minZ}`, 1862, 1935);
          const plaza = buildMarket(buckets, parcel, rArch, maxLvl);
          plaza.year = buckets.era;
          plazas.push(plaza);
          const marketYear = buckets.era;
          walkPads.push({ x: plaza.x, z: plaza.z, w: plaza.w, d: plaza.d, y: plaza.y + 0.13, year: marketYear });
          obstacles.push({ x: plaza.x, z: plaza.z, w: 0.9, d: 0.9, y0: plaza.y, y1: plaza.y + 1, year: marketYear });
          continue;
        }

        zones[district]++;

        const wc = parcel.maxX - parcel.minX + 1;
        const dc = parcel.maxZ - parcel.minZ + 1;
        const cx = ((parcel.minX + parcel.maxX + 1) / 2) * CELL - HALF;
        const cz = ((parcel.minZ + parcel.maxZ + 1) / 2) * CELL - HALF;
        const w = Math.max(1.8, wc * CELL - MARGIN);
        const d = Math.max(1.8, dc * CELL - MARGIN);
        const baseY = (maxLvl + 1) * STEP;
        const spot = districtSpot[district];
        spot.x += cx;
        spot.z += cz;
        spot.y = Math.max(spot.y, baseY);
        spot.n++;

        box(
          buckets,
          'dark',
          cx,
          baseY - BASE_DEPTH / 2 + 0.04,
          cz,
          w + 0.35,
          BASE_DEPTH,
          d + 0.35,
          0.82
        );

        walkPads.push({ x: cx, z: cz, w: w + 0.35, d: d + 0.35, y: baseY + 0.04, year: settled });
        buckets.grow = [BIRTH[district] + rGrow.next() * 0.2, baseY];

        const composition = composePlot(
          w,
          d,
          state.massing,
          district,
          maxFloorsFor(district),
          rArch
        );

        if (composition.bridge) {
          const br = composition.bridge;
          box(
            buckets,
            'secondary',
            cx + br.x,
            baseY + br.y,
            cz + br.z,
            br.axis === 'x' ? br.len : 1.1,
            0.45,
            br.axis === 'z' ? br.len : 1.1,
            0.95
          );
          structures++;
        }

        for (const v of composition.vols) {
          buckets.era = settled;
          if (v.flat) {
            box(
              buckets,
              'secondary',
              cx + v.x,
              baseY + v.lift + 0.3,
              cz + v.z,
              v.w,
              0.6,
              v.d,
              0.95
            );
            if (v.lift < 0.7) {
              obstacles.push({
                x: cx + v.x,
                z: cz + v.z,
                w: v.w,
                d: v.d,
                y0: baseY + v.lift,
                y1: baseY + v.lift + 0.6,
                year: settled
              });
            }
            structures++;
            continue;
          }
          const rolledStyle = pickStyleId(state.style, district, rArch);
          const bx = cx + v.x;
          const bz = cz + v.z;
          const bEdit = editCount > 0 ? edits.buildings[cellKeyFromWorld(bx, bz)] : undefined;
          if (bEdit?.demolish) {
            if (state.greenery) {
              tree(buckets, bx, baseY + v.lift, bz, rArch.range(1.0, 1.45), rArch);
              tree(
                buckets,
                bx + Math.min(0.6, v.w * 0.25),
                baseY + v.lift,
                bz - Math.min(0.6, v.d * 0.25),
                rArch.range(0.75, 1.15),
                rArch
              );
            }
            continue;
          }
          const styleId = bEdit?.style ?? rolledStyle;
          const floors = Math.max(1, Math.min(28, v.floors + (bEdit?.floorDelta ?? 0)));
          const bounds = new THREE.Box3();
          const year = volumeYear(seed, state.variant, settled, buildings.length);
          buckets.era = year;
          buckets.watch = bounds;
          STYLES[styleId]({
            x: bx,
            z: bz,
            baseY: baseY + v.lift,
            w: v.w,
            d: v.d,
            maxFloors: floors,
            detail,
            greenery: state.greenery,
            rng: rArch,
            b: buckets
          });
          if (bEdit?.landmark && !bounds.isEmpty()) {
            const topY = bounds.max.y;
            const ringR = Math.max(0.45, Math.min(v.w, v.d) * 0.36);
            cyl(buckets, 'accent', bx, topY + 0.14, bz, ringR, ringR * 1.05, 0.24, 12, 1);
            cyl(buckets, 'dark', bx, topY + 1.5, bz, 0.06, 0.24, 2.6, 6, 0.9);
            cyl(buckets, 'accent', bx, topY + 2.95, bz, 0.22, 0.04, 0.45, 8, 1);
          }
          buckets.watch = null;
          if (!bounds.isEmpty()) {
            buildings.push({
              id: buildings.length,
              style: styleId,
              district,
              floors,
              x: bx,
              z: bz,
              w: v.w,
              d: v.d,
              baseY: baseY + v.lift,
              year,
              min: [bounds.min.x, bounds.min.y, bounds.min.z],
              max: [bounds.max.x, bounds.max.y, bounds.max.z]
            });
            obstacles.push({
              x: bx,
              z: bz,
              w: v.w * 0.96,
              d: v.d * 0.96,
              y0: baseY + v.lift,
              y1: bounds.max.y,
              year
            });
          }
          structures++;
          if (pads.length < 80 && rArch.chance(0.45)) {
            pads.push({
              x: bx,
              y: baseY + v.lift + floors * FLOOR_H + 0.6,
              z: bz
            });
          }
          if (state.life && heliPads < 12 && FLAT_DECK.has(styleId) && rArch.chance(0.5)) {
            heliPads++;
            const topY = baseY + v.lift + floors * FLOOR_H;
            cyl(buckets, 'dark', bx, topY + 0.05, bz, 0.55, 0.55, 0.1, 14, 0.92);
            cyl(buckets, 'secondary', bx, topY + 0.11, bz, 0.4, 0.4, 0.05, 14, 1);
            cyl(buckets, 'accent', bx, topY + 0.14, bz, 0.09, 0.09, 0.04, 8, 1);
          }
          if (detail >= 2 && structures % 21 === 0 && dimSpots.length < 7) {
            dimSpots.push({
              x: bx,
              z: bz,
              y: baseY + v.lift,
              w: v.w,
              d: v.d
            });
          }
          if (
            district === 'industry' &&
            stacks.length < 10 &&
            rArch.chance(0.4)
          ) {
            const stackH = 0.8 + rArch.next() * 0.9;
            const sx = bx + v.w * 0.3;
            const sz = bz + v.d * 0.3;
            const topY = baseY + v.lift + floors * FLOOR_H;
            cyl(buckets, 'dark', sx, topY + stackH / 2, sz, 0.075, 0.095, stackH, 6, 0.9);
            cyl(buckets, 'accent', sx, topY + stackH + 0.03, sz, 0.1, 0.075, 0.08, 6, 1);
            stacks.push({ x: sx, y: topY + stackH + 0.1, z: sz, year: buckets.era });
          }
        }

        if (state.greenery && district === 'low' && detail > 0 && rArch.chance(0.3)) {
          buckets.grow = [0.84, baseY];
          buckets.era = settled + 3;
          tree(
            buckets,
            cx + w * 0.5 + 0.4,
            baseY,
            cz + d * 0.5 + 0.4,
            rArch.range(0.8, 1.3),
            rArch
          );
        }
      }
    }

    buckets.grow = [0.84, 0];
    for (const key of roadAdjacency) {
      if (!state.greenery || !rArch.chance(0.05)) continue;
      if (builtCells.has(key)) continue;
      buckets.era = spreadYear(seed, `tree:${key}`, 1888, 1965);
      const [x, z] = key.split(',').map(Number);
      const i = z * GRID + x;
      if (plan.mask[i] || heights[i] < 1) continue;
      tree(
        buckets,
        (x + 0.5) * CELL - HALF + rArch.range(-0.5, 0.5),
        (heights[i] + 1) * STEP,
        (z + 0.5) * CELL - HALF + rArch.range(-0.5, 0.5),
        rArch.range(0.7, 1.2),
        rArch
      );
    }

    buckets.grow = [0.78, 0];
    buckets.era = LAYER_YEAR.monorail;
    const train = state.rail === 'loop' ? buildRail(group, buckets, heights, (slot) => this.kit.mat(slot), rArch) : null;

    buckets.grow = [0.2, 0];
    buckets.era = LAYER_YEAR.metro;
    let metroLevels = 0;
    const shuttle = metro ? buildMetroShuttle(metro, (slot) => this.kit.mat(slot)) : null;
    if (metro && shuttle) {
      metroLevels = buildMetroPit(buckets, metro, heights, rArch);
      group.add(shuttle.group);
    }

    // Les ruines sont là avant la ville.
    buckets.era = 0;
    if (sector === 'ANTIQUE') {
      buildAntiqueWorks(buckets, heights, plan.runs, plan.mask, rArch, builtCells);
    }

    let quays = 0;
    let berths: Berth[] = [];
    const cranes: CraneRig[] = [];
    if (state.life) {
      buckets.era = LAYER_YEAR.harbor;
      const harbor = buildHarbor(buckets, waterLanes, heights, rArch, (slot) => this.kit.mat(slot));
      quays = harbor.piers;
      berths = harbor.berths;
      for (const rig of harbor.cranes) {
        cranes.push(rig);
        group.add(rig.group);
      }
    }

    buckets.era = LAYER_YEAR.lamps;
    if (state.lights && detail > 0) plantStreetLamps(buckets, plan.mask, heights);
    buckets.era = LAYER_YEAR.bridges;
    if (bridgeSpans.length > 0) buildBridges(buckets, bridgeSpans);
    if (viaductSpans.length > 0) {
      buckets.grow = [0.72, 0];
      buckets.era = LAYER_YEAR.viaducts;
      structures += buildViaducts(buckets, viaductSpans, rArch);
    }
    let arcologyDecks = 0;
    let skyBuildings = 0;
    if (state.topology === 'arcology') {
      const arco = buildArcologyStrata(
        buckets,
        heights,
        state.style,
        detail,
        state.greenery,
        rArch,
        buildings,
        walkPads,
        obstacles,
        pads
      );
      arcologyDecks = arco.decks.length;
      skyBuildings = arco.skyBuildings;
      structures += arco.structuresAdded;
    }

    for (const mesh of buckets.merged((slot) => this.kit.mat(slot))) {
      mesh.userData.solid = true;
      group.add(mesh);
      withEdges(mesh, this.kit.line, this.kit.lineHidden, Math.floor(rJit.next() * 1e9));
    }

    if (detail >= 2 && dimSpots.length > 0) {
      const segs: number[] = [];
      const push = (a: number[], b: number[]) => segs.push(a[0], a[1], a[2], b[0], b[1], b[2]);

      dimSpots.forEach((s, idx) => {
        const alongX = s.w >= s.d;
        const off = 1.35;
        let A: number[];
        let B: number[];
        if (alongX) {
          A = [s.x - s.w / 2, s.y, s.z + s.d / 2];
          B = [s.x + s.w / 2, s.y, s.z + s.d / 2];
        } else {
          A = [s.x + s.w / 2, s.y, s.z - s.d / 2];
          B = [s.x + s.w / 2, s.y, s.z + s.d / 2];
        }
        const dir = alongX ? [1, 0, 0] : [0, 0, 1];
        const Ap = [A[0] + dir[0] * off, A[1], A[2] + dir[2] * off];
        const Bp = [B[0] + dir[0] * off, B[1], B[2] + dir[2] * off];
        const ext = off + 0.28;
        push(A, [A[0] + dir[0] * ext, A[1], A[2] + dir[2] * ext]);
        push(B, [B[0] + dir[0] * ext, B[1], B[2] + dir[2] * ext]);
        push(Ap, Bp);
        for (const P of [Ap, Bp]) {
          push(
            [P[0] - 0.16 - dir[0] * 0.16, P[1], P[2] - 0.16 - dir[2] * 0.16],
            [P[0] + 0.16 + dir[0] * 0.16, P[1], P[2] + 0.16 + dir[2] * 0.16]
          );
        }

        const label = this.label(((alongX ? s.w : s.d) * 3).toFixed(1), 1.15);
        label.position.set((Ap[0] + Bp[0]) / 2, s.y + 0.85, (Ap[2] + Bp[2]) / 2);
        label.userData.edges = true;
        label.userData.annotation = true;
        label.visible = false;
        labels.push(label);
        group.add(label);

        if (idx < 3) {
          const cx2 = s.x + s.w * 0.28;
          const cz2 = s.z - s.d * 0.28;
          const topY = s.y + 2.4;
          const cpts: number[][] = [];
          for (let k = 0; k <= 20; k++) {
            const a = (k / 20) * Math.PI * 2;
            cpts.push([cx2 + Math.cos(a) * 0.8, topY, cz2 + Math.sin(a) * 0.8]);
          }
          for (let k = 0; k < 20; k++) push(cpts[k], cpts[k + 1]);
          push([cx2, topY, cz2], [s.x + s.w * 0.55, topY + 1.6, s.z - s.d * 0.55]);
          const letter = this.label(String.fromCharCode(65 + idx), 1.5);
          letter.position.set(s.x + s.w * 0.55 + 1.1, topY + 2.1, s.z - s.d * 0.55);
          letter.userData.edges = true;
          letter.userData.annotation = true;
          letter.visible = false;
          labels.push(letter);
          group.add(letter);
        }
      });

      const dimGeo = new THREE.BufferGeometry();
      dimGeo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
      const dimLines = new THREE.LineSegments(
        jitterLineGeometry(dimGeo, 0.05, Math.floor(rJit.next() * 1e9)),
        this.kit.line
      );
        dimGeo.dispose();
        dimLines.userData.edges = true;
        dimLines.userData.annotation = true;
      dimLines.renderOrder = 2;
      dimLines.visible = false;
      group.add(dimLines);
    }

    const rName = createRng(seed, 'names');
    const districts: DistrictSpot[] = [];
    for (const id of ['downtown', 'mid', 'low', 'industry'] as District[]) {
      const s = districtSpot[id];
      if (s.n < 2) continue;
      const title = districtTitle(id, rName);
      const x = s.x / s.n;
      const z = s.z / s.n;
      const plate = this.label(title, 1.85);
      plate.position.set(x, s.y + 3.4, z);
      plate.userData.districtLabel = true;
      plate.visible = true;
      labels.push(plate);
      group.add(plate);
      districts.push({ id, title, x, y: s.y * 0.45 + 4, z });
    }
    for (const p of plazas) {
      const plate = this.label(marketTitle(rName), 1.5);
      plate.position.set(p.x, p.y + 2.5, p.z);
      plate.userData.districtLabel = true;
      plate.visible = true;
      labels.push(plate);
      group.add(plate);
    }

    const minimapRoads = new Uint8Array(plan.mask);
    const decks = new Map<number, number>();
    for (const s of bridgeSpans) {
      for (let i = s.from; i <= s.to; i++) {
        const x = s.axis === 'x' ? i : s.line;
        const z = s.axis === 'x' ? s.line : i;
        minimapRoads[z * GRID + x] = 1;
        decks.set(z * GRID + x, (s.level + 1) * STEP + 0.15);
      }
    }
    for (const s of viaductSpans) {
      for (let i = s.from; i <= s.to; i++) {
        const x = s.axis === 'x' ? i : s.line;
        const z = s.axis === 'x' ? s.line : i;
        minimapRoads[z * GRID + x] = 1;
        decks.set(z * GRID + x, (s.level + 1) * STEP + 0.28);
      }
    }

    return {
      group,
      runs: plan.runs,
      waterLanes,
      pads,
      berths,
      cranes,
      train,
      structures,
      labels,
      metroLevels,
      metroShuttle: shuttle,
      quays,
      zones,
      stacks,
      sector,
      minimapRoads,
      minimapWater: Uint8Array.from(heights, (h) => (h < WATER_LEVEL ? 1 : 0)),
      metroRect: metro ? { x: metro.px, z: metro.pz, s: metro.size } : null,
      railRx: train ? train.rx : 0,
      railRz: train ? train.rz : 0,
      bridges: bridgeSpans.length + viaductSpans.length,
      viaducts: viaductSpans.length,
      arcologyDecks,
      skyBuildings,
      editCount,
      riverPath,
      plazas,
      markets: plazas.length,
      districts,
      buildings,
      walk: {
        heights,
        roads: minimapRoads,
        decks,
        holes: metro?.skip ?? new Set<number>(),
        pads: walkPads,
        obstacles
      },
      heights,
      water: terrain.water,
      born: performance.now(),
      dispose: () => disposeCity(group)
    };
  }
}

function plantGrove(
  buckets: GeoBuckets,
  parcel: { cells: Array<{ x: number; z: number }> },
  heights: Int16Array,
  rng: RNG,
  detail: number,
  densityScale = 1.6
): void {
  const n = Math.min(
    8,
    Math.max(2, Math.round(parcel.cells.length * 0.45 * densityScale))
  );
  for (let i = 0; i < n; i++) {
    const c = rng.pick(parcel.cells);
    const lvl = heights[c.z * GRID + c.x];
    if (lvl < 1) continue;
    buckets.grow = [0.84, (lvl + 1) * STEP];
    tree(
      buckets,
      (c.x + 0.5) * CELL - HALF + rng.range(-0.55, 0.55),
      (lvl + 1) * STEP,
      (c.z + 0.5) * CELL - HALF + rng.range(-0.55, 0.55),
      rng.range(0.8, detail > 0 ? 1.5 : 1.2),
      rng
    );
  }
}

function collectRoadAdjacent(mask: Uint8Array): Set<string> {
  const out = new Set<string>();
  const isRoad = (x: number, z: number) =>
    x >= 0 && z >= 0 && x < GRID && z < GRID && mask[z * GRID + x] === 1;

  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      if (
        isRoad(x - 1, z) || isRoad(x + 1, z) ||
        isRoad(x, z - 1) || isRoad(x, z + 1)
      ) {
        out.add(`${x},${z}`);
      }
    }
  }
  return out;
}

function plantStreetLamps(buckets: GeoBuckets, mask: Uint8Array, heights: Int16Array): void {
  const isRoad = (x: number, z: number) =>
    x >= 0 && z >= 0 && x < GRID && z < GRID && mask[z * GRID + x] === 1;

  for (let z = 1; z < GRID - 1; z++) {
    for (let x = 1; x < GRID - 1; x++) {
      const i = z * GRID + x;
      if (mask[i] !== 1) continue;
      const ns = isRoad(x, z - 1) && isRoad(x, z + 1);
      const ew = isRoad(x - 1, z) && isRoad(x + 1, z);
      if (!(ns !== ew)) continue;
      if ((x * 7 + z * 13) % 5 !== 0) continue;
      const wx = (x + 0.5) * CELL - HALF + 0.72;
      const wz = (z + 0.5) * CELL - HALF + 0.72;
      const y = (heights[i] + 1) * STEP;
      cyl(buckets, 'dark', wx, y + 0.55, wz, 0.028, 0.05, 1.1, 5, 0.85);
      box(buckets, 'accent', wx, y + 1.14, wz, 0.17, 0.09, 0.17, 1);
    }
  }
}

export function disposeCity(group: THREE.Group): void {
  group.traverse((o) => {
    if (o.userData.labelSprite) {
      const m = (o as THREE.Sprite).material;
      m.map?.dispose();
      m.dispose();
    } else if ((o instanceof THREE.Mesh || o instanceof THREE.LineSegments) && !o.userData.persistent) {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      o.geometry.dispose();
    }
  });
}
