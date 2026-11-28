/** Vie urbaine : barges, piétons, drones, oiseaux. */
import * as THREE from 'three';
import { mergeCompatible } from '../architecture/builder';
import type { RNG } from '../core/rng';
import { LAYER_YEAR } from '../core/era';
import { CELL, HALF, STEP, WATER_LEVEL } from '../types';
import type { Palette } from './palettes';
import type { Run } from '../world/roadNetwork';
import { runWorldLength } from '../world/roadNetwork';
import type { Berth, RoofPad, WaterLane } from '../world/city';
import type { Plaza } from '../world/market';
import { makePolyPath, nearestU, samplePoly } from '../world/riverPath';
import type { PolyPath, RiverPt } from '../world/riverPath';

const MAX_BARGES = 14;
const MAX_PEDS = 160;
const MAX_DRONES = 26;
const MAX_BIRDS = 36;

interface ConvoyState {
  u: number;
  dir: 1 | -1;
  wait: number;
  loaded: boolean;
  dockU: number | null;
  stopU: number | null;
  atBerth: boolean;
}

interface BargeLeg {
  axis: 'x' | 'z';
  line: number;
  a: number;
  b: number;
  baseY: number;
  k: number;
  speed: number;
  side: number;
  phase: number;
  cv: ConvoyState;
  market: MarketStop | null;
}

interface MarketStop {
  plaza: Plaza;
  u: number;
}

interface PedLeg {
  mode: 'street' | 'plaza';
  axis: 'x' | 'z';
  line: number;
  a: number;
  b: number;
  baseY: number;
  t: number;
  speed: number;
  side: number;
  phase: number;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  plaza?: Plaza;
  market?: MarketStop;
  gathered?: boolean;
}

function marketStop(plazas: Plaza[], near: (plaza: Plaza) => { u: number; distance: number }): MarketStop | null {
  let best: MarketStop | null = null;
  let distance = 18;
  for (const plaza of plazas) {
    const candidate = near(plaza);
    if (candidate.distance >= distance) continue;
    distance = candidate.distance;
    best = { plaza, u: candidate.u };
  }
  return best;
}

function laneStop(plazas: Plaza[], axis: 'x' | 'z', line: number, a: number, b: number): MarketStop | null {
  return marketStop(plazas, (p) => {
    const along = axis === 'x' ? p.x : p.z;
    const across = axis === 'x' ? p.z : p.x;
    const u = Math.max(0.03, Math.min(0.97, (along - a) / (b - a)));
    return { u, distance: Math.hypot(a + u * (b - a) - along, (line + 0.5) * CELL - HALF - across) };
  });
}

interface DroneFlight {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  dist: number;
  t: number;
  speed: number;
  wait: number;
  phase: number;
}

interface Bird {
  cx: number;
  cz: number;
  r: number;
  h: number;
  w: 1 | -1;
  speed: number;
  phase: number;
}

function mergedGeo(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeCompatible(parts) ?? new THREE.BoxGeometry(0.1, 0.1, 0.1);
}

function makeBargeGeo(): THREE.BufferGeometry {
  const hull = new THREE.BoxGeometry(1.55, 0.16, 0.62);
  hull.translate(0, 0.08, 0);
  const bow = new THREE.CylinderGeometry(0.31, 0.31, 0.16, 3, 1);
  bow.rotateX(Math.PI / 2);
  bow.rotateZ(Math.PI / 2);
  bow.scale(0.5, 1, 1);
  bow.translate(0.78, 0.08, 0);
  const cabin = new THREE.BoxGeometry(0.52, 0.24, 0.44);
  cabin.translate(-0.32, 0.28, 0);
  const mast = new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4);
  mast.translate(0.25, 0.5, 0);
  return mergedGeo([hull, bow, cabin, mast]);
}

function makeCargoGeo(): THREE.BufferGeometry {
  const a = new THREE.BoxGeometry(0.55, 0.18, 0.42);
  a.translate(0.22, 0.26, 0);
  const b = new THREE.BoxGeometry(0.38, 0.18, 0.34);
  b.translate(-0.38, 0.26, 0.06);
  const top = new THREE.BoxGeometry(0.3, 0.14, 0.28);
  top.translate(0.14, 0.42, 0);
  return mergedGeo([a, b, top]);
}

function makePedGeo(): THREE.BufferGeometry {
  const body = new THREE.BoxGeometry(0.12, 0.26, 0.1);
  body.translate(0, 0.13, 0);
  const head = new THREE.IcosahedronGeometry(0.06, 0);
  head.translate(0, 0.31, 0);
  return mergedGeo([body, head]);
}

function makeDroneGeo(): THREE.BufferGeometry {
  const core = new THREE.OctahedronGeometry(0.15, 0);
  core.scale(1, 0.65, 1);
  const armA = new THREE.BoxGeometry(0.46, 0.03, 0.05);
  const armB = new THREE.BoxGeometry(0.05, 0.03, 0.46);
  armA.translate(0, 0.09, 0);
  armB.translate(0, 0.09, 0);
  return mergedGeo([core, armA, armB]);
}

function makeBirdGeo(): THREE.BufferGeometry {
  const v = new Float32Array([
    0, 0, 0.2, -0.26, 0.04, -0.1, 0, 0.015, -0.13,
    0, 0, 0.2, 0, 0.015, -0.13, 0.26, 0.04, -0.1
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

const PED_TONES = ['#22262e', '#f5f2ea', '#6b6f78', 'accent'];
const DRONE_TONES = ['accent', '#22262e', '#f5f2ea'];
const CARGO_TONES = ['#c94f3d', 'accent', '#f5f2ea', '#6b6f78'];
const BIRD_TONES = ['#22262e', '#3a3f49'];

const smooth = (t: number): number => t * t * (3 - 2 * t);

export class CityLife {
  private barges: THREE.InstancedMesh;
  private cargo: THREE.InstancedMesh;
  private peds: THREE.InstancedMesh;
  private drones: THREE.InstancedMesh;
  private birds: THREE.InstancedMesh;
  private wakes: THREE.LineSegments;
  private wakePos: Float32Array;
  private bargeLegs: BargeLeg[] = [];
  private convoys: ConvoyState[] = [];
  private pedLegs: PedLeg[] = [];
  private flights: DroneFlight[] = [];
  private flock: Bird[] = [];
  private pads: RoofPad[] = [];
  private poly: PolyPath | null = null;
  private rng: RNG;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();
  private time = 0;
  private enabled = true;
  private hidden = false;
  private pedBusy = 1;
  private droneBusy = 1;
  private waterLift = 0;
  private marketDay = false;
  private era = 0;
  private marketPeds = 0;
  private marketBarges = 0;
  private readonly bargeMatrix = new THREE.Matrix4();

  setMarket(on: boolean, era: number): void {
    this.marketDay = on;
    this.era = era;
  }

  private plazaOpen(plaza: Plaza): boolean {
    return !this.era || !plaza.year || plaza.year <= this.era;
  }

  get marketDebug(): { peds: number; barges: number } {
    return { peds: this.marketPeds, barges: this.marketBarges };
  }

  /** Matrice monde de la première proue, dont l'axe avant est +X. */
  bargeBow(out: THREE.Matrix4): boolean {
    if (!this.barges.visible || this.barges.count === 0) return false;
    this.barges.getMatrixAt(0, this.bargeMatrix);
    this.barges.updateWorldMatrix(true, false);
    out.multiplyMatrices(this.barges.matrixWorld, this.bargeMatrix);
    return true;
  }

  constructor(scene: THREE.Scene, rng: RNG) {
    this.rng = rng;

    this.barges = this.makeMesh(makeBargeGeo(), MAX_BARGES);
    this.cargo = this.makeMesh(makeCargoGeo(), MAX_BARGES);
    this.peds = this.makeMesh(makePedGeo(), MAX_PEDS);
    this.drones = this.makeMesh(makeDroneGeo(), MAX_DRONES);
    this.birds = this.makeMesh(makeBirdGeo(), MAX_BIRDS);

    const wakeGeo = new THREE.BufferGeometry();
    this.wakePos = new Float32Array(MAX_BARGES * 4 * 3);
    wakeGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.wakePos, 3).setUsage(THREE.DynamicDrawUsage)
    );
    wakeGeo.setDrawRange(0, 0);
    this.wakes = new THREE.LineSegments(
      wakeGeo,
      new THREE.LineBasicMaterial({ color: '#f5f2ea', transparent: true, opacity: 0.3 })
    );
    this.wakes.frustumCulled = false;
    this.wakes.visible = false;
    this.wakes.userData.persistent = true;

    scene.add(this.barges, this.cargo, this.peds, this.drones, this.birds, this.wakes);
  }

  private makeMesh(geo: THREE.BufferGeometry, max: number): THREE.InstancedMesh {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.1,
      flatShading: true
    });
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    mesh.userData.persistent = true;
    for (let i = 0; i < max; i++) mesh.setColorAt(i, this.color.set('#ffffff'));
    return mesh;
  }

  get counts(): { barges: number; peds: number; drones: number } {
    return { barges: this.bargeLegs.length, peds: this.pedLegs.length, drones: this.flights.length };
  }

  get bargeCount(): number {
    return this.bargeLegs.length;
  }

  /** Positions courantes des barges (tests / debug). */
  bargePoses(): Array<{ x: number; z: number; yaw: number }> {
    const out: Array<{ x: number; z: number; yaw: number }> = [];
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const e = new THREE.Euler();
    for (let i = 0; i < this.bargeLegs.length; i++) {
      this.barges.getMatrixAt(i, m);
      m.decompose(p, q, s);
      e.setFromQuaternion(q, 'YXZ');
      out.push({ x: p.x, z: p.z, yaw: e.y });
    }
    return out;
  }

  get portBusy(): number {
    if (this.convoys.length === 0) return 0;
    let docked = 0;
    for (const c of this.convoys) if (c.atBerth) docked++;
    return docked / this.convoys.length;
  }

  get portDebug(): Array<{ u: number; dockU: number | null; stopU: number | null; dir: number; wait: number; atBerth: boolean }> {
    return this.convoys.map((c) => ({
      u: Number(c.u.toFixed(3)),
      dockU: c.dockU === null ? null : Number(c.dockU.toFixed(3)),
      stopU: c.stopU === null ? null : Number(c.stopU.toFixed(3)),
      dir: c.dir,
      wait: Number(c.wait.toFixed(2)),
      atBerth: c.atBerth
    }));
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) this.hideAll();
  }

  setHidden(v: boolean): void {
    this.hidden = v;
    if (v) this.hideAll();
  }

  setWaterLift(y: number): void {
    this.waterLift = y;
  }

  /** Nombre d'habitants visibles d'un type (les instances masquées sont exclues). */
  liveCount(kind: 'ped' | 'barge' | 'drone'): number {
    if (!this.enabled || this.hidden) return 0;
    if (kind === 'barge') return this.barges.visible ? this.bargeLegs.length : 0;
    if (kind === 'drone') return this.drones.count;
    const streets = this.pedLegs.filter((p) => p.mode === 'street').length;
    return Math.floor(streets * this.pedBusy);
  }

  /** Position d'un habitant, ou null s'il n'existe pas. */
  pose(kind: 'ped' | 'barge' | 'drone', i: number, out: THREE.Vector3): THREE.Vector3 | null {
    const n = this.liveCount(kind);
    if (n === 0) return null;
    const mesh = kind === 'ped' ? this.peds : kind === 'barge' ? this.barges : this.drones;
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(i % n, m);
    return out.setFromMatrixPosition(m);
  }

  setBusy(peds: number, drones: number): void {
    this.pedBusy = Math.min(1, Math.max(0, peds));
    this.droneBusy = Math.min(1, Math.max(0, drones));
  }

  attach(
    runs: Run[],
    lanes: WaterLane[],
    pads: RoofPad[],
    berths: Berth[],
    palette: Palette,
    nBarges: number,
    nPeds: number,
    nDrones: number,
    nBirds: number,
    riverPath: RiverPt[] = [],
    plazas: Plaza[] = []
  ): void {
    this.time = 0;
    this.pads = pads;
    this.poly = makePolyPath(riverPath);

    this.paint(this.barges, palette, ['#f5f2ea', 'accent', '#c94f3d', '#22262e']);
    this.paint(this.cargo, palette, CARGO_TONES);
    this.paint(this.peds, palette, PED_TONES);
    this.paint(this.drones, palette, DRONE_TONES);
    this.paint(this.birds, palette, BIRD_TONES);

    this.bargeLegs = [];
    this.convoys = [];
    const berthMap = new Map<string, Berth[]>();
    for (const berth of berths) {
      const key = `${berth.axis}:${berth.line}`;
      const list = berthMap.get(key);
      if (list) list.push(berth);
      else berthMap.set(key, [berth]);
    }
    let berthIdx = 0;
    const swimmable = lanes.filter((l) => l.to - l.from + 1 >= 4);
    const wantBarges = Math.min(nBarges, MAX_BARGES);
    const pathDocks = this.poly
      ? berths
          .map((berth) => berthWorld(berth, lanes))
          .filter((p): p is { x: number; z: number } => p !== null)
          .map((p) => nearestU(this.poly as PolyPath, p.x, p.z))
      : [];
    let guard = 0;
    while (this.bargeLegs.length < wantBarges && guard++ < 200) {
      const onPath = Boolean(this.poly);
      if (!onPath && swimmable.length === 0) break;
      const lane = swimmable.length > 0 ? this.rng.pick(swimmable) : null;
      const pad = 1.1;
      const size = 1 + (this.rng.chance(0.45) ? 1 : 0) + (this.rng.chance(0.25) ? 1 : 0);
      let dockU: number | null = null;
      if (onPath && pathDocks.length > 0) {
        dockU = Math.min(0.92, Math.max(0.08, pathDocks[berthIdx++ % pathDocks.length]));
      } else if (lane) {
        const dockList = berthMap.get(`${lane.axis}:${lane.line}`);
        dockU =
          dockList && dockList.length > 0
            ? Math.min(0.92, Math.max(0.08, dockList[berthIdx++ % dockList.length].u))
            : null;
      }
      const cv: ConvoyState =
        dockU !== null
          ? {
              u: dockU > 0.5 ? this.rng.range(0.03, 0.14) : this.rng.range(0.86, 0.97),
              dir: dockU > 0.5 ? 1 : -1,
              wait: 0,
              loaded: this.rng.chance(0.5),
              dockU,
              stopU: dockU,
              atBerth: false
            }
          : {
              u: this.rng.range(0.1, 0.9),
              dir: this.rng.chance(0.5) ? 1 : -1,
              wait: 0,
              loaded: this.rng.chance(0.5),
              dockU: null,
              stopU: null,
              atBerth: false
            };
      this.convoys.push(cv);
      const speed = onPath ? this.rng.range(1.5, 2.6) : this.rng.range(0.35, 0.75);
      const side = this.rng.range(-0.28, 0.28);
      const phase = this.rng.next() * Math.PI * 2;
      const a = lane ? lane.from * CELL - HALF + pad : 0;
      const b = lane ? (lane.to + 1) * CELL - HALF - pad : 1;
      const poly = this.poly;
      const market = poly ? marketStop(plazas, (plaza) => {
        const u = Math.max(0.03, Math.min(0.97, nearestU(poly, plaza.x, plaza.z)));
        const point = samplePoly(poly, u);
        return { u, distance: Math.hypot(point.x - plaza.x, point.z - plaza.z) };
      }) : lane ? laneStop(plazas, lane.axis, lane.line, a, b) : null;
      for (let k = 0; k < size && this.bargeLegs.length < wantBarges; k++) {
        this.bargeLegs.push({
          axis: lane ? lane.axis : 'x',
          line: lane ? lane.line : 0,
          a, b,
          baseY: WATER_LEVEL * STEP - 0.18,
          k,
          speed,
          side,
          phase: phase + k * 0.8,
          cv, market
        });
      }
    }
    this.syncCount(this.barges, this.bargeLegs.length);
    this.syncCount(this.cargo, this.bargeLegs.length);
    this.wakes.geometry.setDrawRange(0, this.bargeLegs.length * 4);

    const walkable = runs.filter((r) => runWorldLength(r) > 6);
    this.pedLegs = [];
    for (let i = 0; i < Math.min(nPeds, MAX_PEDS) && walkable.length > 0; i++) {
      const run = this.rng.pick(walkable);
      const a = run.from * CELL - HALF;
      const b = (run.to + 1) * CELL - HALF;
      const market = laneStop(plazas, run.axis, run.line, a, b);
      this.pedLegs.push({
        mode: 'street',
        axis: run.axis,
        line: run.line,
        a, b,
        baseY: (run.level + 1) * STEP,
        t: this.rng.next(),
        speed: this.rng.range(0.5, 1.2),
        side: (this.rng.chance(0.5) ? 1 : -1) * this.rng.range(0.68, 0.85),
        phase: this.rng.next() * Math.PI * 2,
        cx: 0,
        cz: 0,
        rx: 0,
        rz: 0,
        market: market ?? undefined
      });
    }
    for (const plaza of plazas) {
      const crowd = Math.min(16, MAX_PEDS - this.pedLegs.length);
      for (let i = 0; i < crowd; i++) {
        this.pedLegs.push({
          mode: 'plaza',
          axis: 'x',
          line: 0,
          a: 0,
          b: 1,
          baseY: plaza.y,
          t: this.rng.next(),
          speed: this.rng.range(0.35, 0.85),
          side: 0,
          phase: this.rng.next() * Math.PI * 2,
          cx: plaza.x,
          cz: plaza.z,
          rx: plaza.w * 0.36,
          rz: plaza.d * 0.36,
          plaza,
          gathered: i >= 5
        });
      }
    }
    this.syncCount(this.peds, this.pedLegs.length);

    this.flights = [];
    if (pads.length >= 2) {
      for (let i = 0; i < Math.min(nDrones, MAX_DRONES); i++) {
        const A = this.rng.pick(pads);
        let B = this.rng.pick(pads);
        let guard = 0;
        while (B === A && guard++ < 8) B = this.rng.pick(pads);
        this.flights.push(this.makeFlight(A, B));
      }
    }
    this.syncCount(this.drones, this.flights.length);

    this.flock = [];
    for (let i = 0; i < Math.min(nBirds, MAX_BIRDS); i++) {
      const flockId = Math.floor(i / 7);
      this.flock.push({
        cx: Math.cos(flockId * 2.1) * 14 + this.rng.range(-6, 6),
        cz: Math.sin(flockId * 2.1) * 14 + this.rng.range(-6, 6),
        r: this.rng.range(5, 15),
        h: this.rng.range(11, 20),
        w: this.rng.chance(0.5) ? 1 : -1,
        speed: this.rng.range(0.18, 0.34),
        phase: this.rng.next() * Math.PI * 2
      });
    }
    this.syncCount(this.birds, this.flock.length);
  }

  private makeFlight(a: RoofPad, b: RoofPad): DroneFlight {
    return {
      ax: a.x,
      ay: a.y,
      az: a.z,
      bx: b.x,
      by: b.y,
      bz: b.z,
      dist: Math.max(1, Math.hypot(b.x - a.x, b.z - a.z)),
      t: 0,
      speed: this.rng.range(3.5, 7),
      wait: this.rng.range(0.5, 3),
      phase: this.rng.next() * Math.PI * 2
    };
  }

  private paint(mesh: THREE.InstancedMesh, palette: Palette, tones: string[]): void {
    for (let i = 0; i < mesh.instanceMatrix.count; i++) {
      const tone = tones[i % tones.length];
      const hex = tone === 'accent' ? palette.accent : tone;
      mesh.setColorAt(i, this.color.set(hex));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private syncCount(mesh: THREE.InstancedMesh, n: number): void {
    mesh.count = n;
    mesh.visible = false;
  }

  private hideAll(): void {
    this.barges.visible = this.cargo.visible = false;
    this.peds.visible = this.drones.visible = false;
    this.birds.visible = false;
    this.wakes.visible = false;
  }

  update(dt: number): void {
    this.marketPeds = 0;
    this.marketBarges = 0;
    if (!this.enabled || this.hidden) {
      this.hideAll();
      return;
    }
    this.time += dt;
    const harbor = !this.era || this.era >= LAYER_YEAR.harbor;
    const bargeCount = harbor ? this.bargeLegs.length : 0;
    this.barges.visible = this.cargo.visible = this.wakes.visible = bargeCount > 0;
    this.peds.visible = this.pedLegs.length > 0;
    this.drones.visible = this.flights.length > 0;
    this.birds.visible = this.flock.length > 0;

    for (let i = 0; i < bargeCount; i++) {
      const l = this.bargeLegs[i];
      const cv = l.cv;
      const len = this.poly ? this.poly.total : Math.max(1, l.b - l.a);
      const market = l.market;
      const marketU = this.marketDay && market && this.plazaOpen(market.plaza) ? market.u : null;
      if (l.k === 0 && marketU !== null) {
        const delta = marketU - cv.u;
        cv.wait = 0;
        cv.atBerth = false;
        cv.stopU = null;
        if (Math.abs(delta) > 1e-5) {
          cv.dir = delta > 0 ? 1 : -1;
          cv.u += cv.dir * Math.min(Math.abs(delta), l.speed * dt / len);
        }
      } else if (l.k === 0 && cv.wait > 0) {
        cv.wait -= dt;
        if (cv.wait <= 0) {
          cv.wait = 0;
          cv.atBerth = false;
        }
      } else if (l.k === 0) {
        cv.u += (cv.dir * l.speed * dt) / len;
        const reachedDock =
          cv.stopU !== null &&
          ((cv.dir === 1 && cv.u >= cv.stopU) || (cv.dir === -1 && cv.u <= cv.stopU));
        if (reachedDock) {
          cv.u = cv.stopU as number;
          cv.stopU = null;
          cv.atBerth = true;
          cv.wait = this.rng.range(4, 8);
          cv.loaded = !cv.loaded;
        } else if (cv.u >= 1 || cv.u <= 0) {
          cv.u = Math.min(1, Math.max(0, cv.u));
          cv.dir = cv.dir === 1 ? -1 : 1;
          cv.wait = this.rng.range(1.2, 3);
          if (cv.dockU === null) cv.loaded = !cv.loaded;
          else cv.stopU = cv.dockU;
        }
      }
      const gap = this.poly ? 2.1 / len : 0.16;
      const u = Math.min(1, Math.max(0, cv.u - l.k * gap * cv.dir));
      const bob = Math.sin(this.time * 0.9 + l.phase) * 0.035;
      const atMarket = marketU !== null && Math.abs(marketU - cv.u) <= 1e-5;
      if (atMarket) this.marketBarges++;
      const docked = cv.wait > 0 || atMarket;
      const tilt = docked ? 0 : 0.02;
      let px: number;
      let pz: number;
      let yaw: number;
      let fx: number;
      let fz: number;
      if (this.poly) {
        const s = samplePoly(this.poly, u);
        yaw = s.yaw + (cv.dir === -1 ? Math.PI : 0);
        const sideY = yaw;
        px = s.x + Math.sin(sideY) * l.side;
        pz = s.z + Math.cos(sideY) * l.side;
        fx = Math.cos(yaw);
        fz = -Math.sin(yaw);
      } else {
        const along = l.a + u * (l.b - l.a);
        const across = (l.line + 0.5) * CELL - HALF + l.side;
        if (l.axis === 'x') {
          px = along;
          pz = across;
        } else {
          px = across;
          pz = along;
        }
        yaw =
          l.axis === 'x'
            ? cv.dir === 1
              ? 0
              : Math.PI
            : cv.dir === 1
              ? -Math.PI / 2
              : Math.PI / 2;
        fx = l.axis === 'x' ? cv.dir : 0;
        fz = l.axis === 'z' ? cv.dir : 0;
      }
      this.dummy.position.set(px, l.baseY + this.waterLift + bob, pz);
      this.dummy.rotation.set(
        Math.sin(this.time * 0.7 + l.phase) * tilt,
        yaw,
        Math.cos(this.time * 0.8 + l.phase) * tilt
      );
      this.dummy.updateMatrix();
      this.barges.setMatrixAt(i, this.dummy.matrix);

      const cargoScale = cv.loaded ? 1 : 0.0001;
      this.dummy.scale.setScalar(cargoScale);
      this.dummy.updateMatrix();
      this.cargo.setMatrixAt(i, this.dummy.matrix);
      this.dummy.scale.setScalar(1);

      const wi = i * 12;
      const moving = !docked;
      const wakeL = moving ? 0.45 + l.speed * 0.55 : 0.04;
      const wx = l.axis === 'x' || this.poly ? 0 : 1;
      const wz = l.axis === 'z' && !this.poly ? 0 : 1;
      const wy = l.baseY + this.waterLift + 0.03;
      const sx = px - fx * 0.85;
      const sz = pz - fz * 0.85;
      const tx = sx - fx * wakeL;
      const tz = sz - fz * wakeL;
      const spread = 0.16 + wakeL * 0.32;
      const perpX = this.poly ? -fz : wx;
      const perpZ = this.poly ? fx : wz;
      this.wakePos[wi] = sx + perpX * 0.18;
      this.wakePos[wi + 1] = wy;
      this.wakePos[wi + 2] = sz + perpZ * 0.18;
      this.wakePos[wi + 3] = tx + perpX * spread;
      this.wakePos[wi + 4] = wy;
      this.wakePos[wi + 5] = tz + perpZ * spread;
      this.wakePos[wi + 6] = sx - perpX * 0.18;
      this.wakePos[wi + 7] = wy;
      this.wakePos[wi + 8] = sz - perpZ * 0.18;
      this.wakePos[wi + 9] = tx - perpX * spread;
      this.wakePos[wi + 10] = wy;
      this.wakePos[wi + 11] = tz - perpZ * spread;
    }
    this.barges.instanceMatrix.needsUpdate = true;
    this.cargo.instanceMatrix.needsUpdate = true;
    (this.wakes.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    const streetCap = Math.floor(
      this.pedLegs.filter((p) => p.mode === 'street').length * this.pedBusy
    );
    let streetI = 0;
    for (let i = 0; i < this.pedLegs.length; i++) {
      const l = this.pedLegs[i];
      let show = true;
      if (l.mode === 'street') {
        show = streetI < streetCap;
        streetI++;
      } else if (l.plaza) {
        show = this.plazaOpen(l.plaza) && (this.marketDay || !l.gathered);
        if (show && this.marketDay) this.marketPeds++;
      }
      this.dummy.scale.setScalar(show ? 1 : 0.0001);
      const sway = Math.sin(this.time * 7 + l.phase) * 0.015;
      if (l.mode === 'plaza') {
        l.t += l.speed * dt * 0.35;
        const wobble = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.time * 0.55 + l.phase * 1.7));
        const ang = l.t + l.phase;
        const x = l.cx + Math.cos(ang) * l.rx * wobble;
        const z = l.cz + Math.sin(ang * 0.82) * l.rz * wobble;
        this.dummy.position.set(x, l.baseY + 0.08, z);
        this.dummy.rotation.set(sway, ang + Math.PI / 2, 0);
      } else {
        const stride = l.speed * dt / Math.max(1, l.b - l.a);
        const stop = this.marketDay && l.market && this.plazaOpen(l.market.plaza) ? l.market.u : null;
        if (stop !== null) {
          const goal = l.t > 1 ? 2 - stop : stop;
          l.t += Math.max(-stride, Math.min(stride, goal - l.t));
        } else {
          l.t = (l.t + stride) % 2;
        }
        const back = l.t > 1;
        const u = back ? 2 - l.t : l.t;
        const along = l.a + u * (l.b - l.a);
        const across = (l.line + 0.5) * CELL - HALF + l.side;
        if (l.axis === 'x') this.dummy.position.set(along, l.baseY + 0.06, across);
        else this.dummy.position.set(across, l.baseY + 0.06, along);
        this.dummy.rotation.set(
          sway,
          l.axis === 'x' ? (back ? Math.PI : 0) : back ? -Math.PI / 2 : Math.PI / 2,
          0
        );
      }
      this.dummy.updateMatrix();
      this.peds.setMatrixAt(i, this.dummy.matrix);
    }
    this.peds.instanceMatrix.needsUpdate = true;
    this.dummy.scale.setScalar(1);

    const nDrone = Math.max(0, Math.floor(this.flights.length * this.droneBusy));
    this.drones.count = nDrone;
    for (let i = 0; i < nDrone; i++) {
      const f = this.flights[i];
      let x: number;
      let y: number;
      let z: number;
      let yaw: number;

      if (f.wait > 0) {
        f.wait -= dt;
        x = f.bx;
        y = f.by + Math.sin(this.time * 2.2 + f.phase) * 0.12;
        z = f.bz;
        yaw = Math.atan2(f.ax - f.bx, f.az - f.bz) + this.time * 0.6;
        if (f.wait <= 0) {
          const prev: RoofPad = { x: f.bx, y: f.by, z: f.bz };
          let next = this.rng.pick(this.pads);
          let guard = 0;
          while (next.x === prev.x && next.z === prev.z && guard++ < 8) next = this.rng.pick(this.pads);
          this.flights[i] = this.makeFlight(prev, next);
        }
      } else {
        f.t += (f.speed * dt) / f.dist;
        if (f.t >= 1) {
          f.t = 1;
          f.wait = this.rng.range(1.5, 5);
        }
        const u = smooth(f.t);
        const arc = Math.sin(Math.PI * u) * (1.2 + f.dist * 0.1);
        x = f.ax + (f.bx - f.ax) * u;
        y = f.ay + (f.by - f.ay) * u + arc + Math.sin(this.time * 2.2 + f.phase) * 0.12;
        z = f.az + (f.bz - f.az) * u;
        yaw = Math.atan2(f.bx - f.ax, f.bz - f.az) + this.time * 1.2;
      }

      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(f.wait > 0 ? 0 : -0.22, yaw, 0);
      this.dummy.updateMatrix();
      this.drones.setMatrixAt(i, this.dummy.matrix);
    }
    this.drones.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.flock.length; i++) {
      const b = this.flock[i];
      const a = b.phase + this.time * b.speed * b.w;
      const x = b.cx + Math.cos(a) * b.r;
      const z = b.cz + Math.sin(a) * b.r;
      const y = b.h + Math.sin(this.time * 2.3 + b.phase) * 0.5;
      const vx = -Math.sin(a) * b.w;
      const vz = Math.cos(a) * b.w;
      const flap = Math.sin(this.time * 11 + b.phase);
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(0, Math.atan2(vx, vz), flap * 0.28);
      this.dummy.scale.set(1 + flap * 0.22, 1, 1);
      this.dummy.updateMatrix();
      this.birds.setMatrixAt(i, this.dummy.matrix);
    }
    this.birds.instanceMatrix.needsUpdate = true;
    this.dummy.scale.setScalar(1);
  }
}

export function berthWorld(berth: Berth, lanes: WaterLane[]): { x: number; z: number } | null {
  const lane = lanes.find((l) => l.axis === berth.axis && l.line === berth.line && l.to - l.from + 1 >= 4);
  if (!lane) return null;
  const a = lane.from * CELL - HALF + 1.1;
  const b = (lane.to + 1) * CELL - HALF - 1.1;
  const along = a + berth.u * Math.max(1, b - a);
  const across = (lane.line + 0.5) * CELL - HALF;
  return berth.axis === 'x' ? { x: along, z: across } : { x: across, z: along };
}
