/** Quais, postes d'amarrage et grues le long des chenaux. */
import * as THREE from 'three';
import type { RNG } from '../core/rng';
import { CELL, GRID, HALF, STEP, WATER_LEVEL } from '../types';
import { box, cyl } from '../architecture/builder';
import type { GeoBuckets } from '../architecture/builder';
import type { Berth, WaterLane } from './city';

const DECK_Y = WATER_LEVEL * STEP - 0.13;

export interface CraneRig {
  placement: [number, number, number, number];
  group: THREE.Object3D;
  update(dt: number, busyTarget: number): void;
}

export interface HarborResult {
  piers: number;
  berths: Berth[];
  cranes: CraneRig[];
}

type MatFor = (slot: 'primary' | 'secondary' | 'accent' | 'glass' | 'dark') => THREE.Material;

/** Place jusqu'à 5 quais sur des chenaux assez longs, avec grues aléatoires. */
export function buildHarbor(
  b: GeoBuckets,
  lanes: WaterLane[],
  heights: Int16Array,
  rng: RNG,
  matFor: MatFor
): HarborResult {
  const candidates = lanes.filter((l) => l.to - l.from + 1 >= 4);
  if (candidates.length === 0) return { piers: 0, berths: [], cranes: [] };

  const maxPiers = Math.min(5, candidates.length);
  const used = new Set<string>();
  const berths: Berth[] = [];
  const cranes: CraneRig[] = [];
  let built = 0;

  for (let n = 0; n < maxPiers * 4 && built < maxPiers; n++) {
    const lane = rng.pick(candidates);
    const c = lane.from + Math.floor(rng.next() * (lane.to - lane.from + 1));
    const key = `${lane.axis}:${lane.line}:${c}`;
    if (used.has(key)) continue;

    let dir = 0;
    if (lane.line > 0 && heights[(lane.line - 1) * GRID + c] >= WATER_LEVEL) dir = -1;
    else if (lane.line < GRID - 1 && heights[(lane.line + 1) * GRID + c] >= WATER_LEVEL) dir = 1;
    if (dir === 0) continue;

    used.add(key);
    const crane = buildPier(b, lane, c, dir, heights, rng, matFor);
    berths.push(berthOf(lane, c));
    if (crane) cranes.push(crane);
    built++;
  }
  return { piers: built, berths, cranes };
}

function berthOf(lane: WaterLane, c: number): Berth {
  const a = lane.from * CELL - HALF + 1.1;
  const w = (lane.to + 1) * CELL - HALF - 1.1 - a;
  const along = (c + 0.5) * CELL - HALF;
  const u = Math.min(0.93, Math.max(0.07, (along - a) / Math.max(1, w)));
  return { axis: lane.axis, line: lane.line, u };
}

function buildPier(
  b: GeoBuckets,
  lane: WaterLane,
  c: number,
  dir: number,
  heights: Int16Array,
  rng: RNG,
  matFor: MatFor
): CraneRig | null {
  const along = (c + 0.5) * CELL - HALF;
  const shore = (dir === 1 ? lane.line + 1 : lane.line) * CELL - HALF;
  const into = -dir;
  const mid = shore + into * 0.75;
  const end = shore + into * 1.35;
  let crane: CraneRig | null = null;

  if (lane.axis === 'x') {
    box(b, 'dark', along, DECK_Y, mid, 0.6, 0.1, 1.5, 0.88);
    for (const dz of [-0.55, 0.55]) {
      cyl(b, 'dark', along - 0.22, DECK_Y - 0.38, mid + dz, 0.045, 0.045, 0.72, 5, 0.82);
      cyl(b, 'dark', along + 0.22, DECK_Y - 0.38, mid + dz, 0.045, 0.045, 0.72, 5, 0.82);
    }
    box(b, 'accent', along, DECK_Y + 0.1, end, 0.1, 0.13, 0.1, 1);
  } else {
    box(b, 'dark', mid, DECK_Y, along, 1.5, 0.1, 0.6, 0.88);
    for (const dx of [-0.55, 0.55]) {
      cyl(b, 'dark', mid + dx, DECK_Y - 0.38, along - 0.22, 0.045, 0.045, 0.72, 5, 0.82);
      cyl(b, 'dark', mid + dx, DECK_Y - 0.38, along + 0.22, 0.045, 0.045, 0.72, 5, 0.82);
    }
    box(b, 'accent', end, DECK_Y + 0.1, along, 0.1, 0.13, 0.1, 1);
  }

  if (rng.chance(0.35)) {
    const cx = lane.axis === 'x' ? along : mid;
    const cz = lane.axis === 'x' ? mid : along;
    const base =
      lane.axis === 'x' ? (-into * Math.PI) / 2 : into === 1 ? 0 : Math.PI;
    crane = makeCrane(matFor, cx, cz, base, rng.next() * Math.PI * 2);
  }

  if (rng.chance(0.4)) {
    const li = (lane.line + dir) * GRID + c;
    const landY = (heights[li] + 1) * STEP;
    if (lane.axis === 'x') {
      box(b, 'secondary', along, landY + 0.26, shore + dir * 0.55, 1.15, 0.52, 0.85, 0.92);
      box(b, 'dark', along, landY + 0.55, shore + dir * 0.55, 1.25, 0.07, 0.95, 0.8);
    } else {
      box(b, 'secondary', shore + dir * 0.55, landY + 0.26, along, 0.85, 0.52, 1.15, 0.92);
      box(b, 'dark', shore + dir * 0.55, landY + 0.55, along, 0.95, 0.07, 1.25, 0.8);
    }
  }

  return crane;
}

export function makeCrane(matFor: MatFor, x: number, z: number, base: number, phase: number): CraneRig {
  const group = new THREE.Group();
  group.position.set(x, DECK_Y, z);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.3, 6), matFor('dark'));
  mast.position.y = 0.65;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.3), matFor('dark'));
  cab.position.y = 1.2;

  const pivot = new THREE.Group();
  pivot.position.y = 1.32;
  pivot.rotation.y = base;

  const jib = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.09), matFor('accent'));
  jib.position.set(0.45, 0.06, 0);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.24), matFor('dark'));
  counter.position.set(-0.35, 0.04, 0);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.55, 0.03), matFor('dark'));
  cable.position.set(0.98, -0.21, 0);
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.28), matFor('secondary'));
  hook.position.set(0.98, -0.56, 0);

  pivot.add(jib, counter, cable, hook);
  group.add(mast, cab, pivot);

  let t = rngPhaseSeed(phase);
  let busy = 0;

  return {
    group, placement: [x, z, base, phase],
    update(dt: number, busyTarget: number): void {
      t += dt;
      busy += (busyTarget - busy) * Math.min(1, dt * 2.5);
      const idleSway = Math.sin(t * 0.45 + phase) * 0.09 * (1 - busy);
      const sweep = Math.sin(t * (0.9 + (phase % 1) * 0.4) + phase * 3.1);
      pivot.rotation.y = base + idleSway + busy * sweep * 1.05;
      hook.position.y = -0.56 - busy * (0.12 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.7 + phase)));
    }
  };
}

function rngPhaseSeed(phase: number): number {
  return (phase * 0.37) % 100;
}

export function updateCranes(cranes: CraneRig[], dt: number, busy: number): void {
  const target = Math.min(1, busy * 1.6);
  for (const c of cranes) c.update(dt, target);
}
