/** Monorail en boucle et train animé. */
import * as THREE from 'three';
import type { RNG } from '../core/rng';
import { CELL, GRID, HALF, STEP } from '../types';
import { box, cyl } from '../architecture/builder';
import type { GeoBuckets } from '../architecture/builder';

export interface TrainRig {
  group: THREE.Group;
  rx: number;
  rz: number;
  y: number;
  speed: number;
  phase: number;
  gap: number;
  wagons: THREE.Mesh[];
  /** Angles (rad) des gares où le train s'arrête. */
  stops: number[];
  wait: number;
}

export function buildRail(
  group: THREE.Group,
  buckets: GeoBuckets,
  heights: Int16Array,
  kitMat: (slot: 'primary' | 'secondary' | 'accent' | 'dark') => THREE.Material,
  rng: RNG
): TrainRig {
  const rx = GRID * CELL * 0.3;
  const rz = GRID * CELL * 0.235;
  const N = 56;

  const pts: THREE.Vector2[] = [];
  let maxLvl = 0;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const z = Math.sin(a) * rz;
    const ix = Math.min(GRID - 1, Math.max(0, Math.round((x + HALF) / CELL - 0.5)));
    const iz = Math.min(GRID - 1, Math.max(0, Math.round((z + HALF) / CELL - 0.5)));
    maxLvl = Math.max(maxLvl, heights[iz * GRID + ix]);
    pts.push(new THREE.Vector2(x, z));
  }
  const deckY = (maxLvl + 1) * STEP + 3;

  for (let i = 0; i < N; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % N];
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const len = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const mx = (a.x + b.x) / 2;
    const mz = (a.y + b.y) / 2;

    box(buckets, 'dark', mx, deckY, mz, 1.25, 0.3, len + 0.12, 0.92, yaw);

    const px = -dz / len;
    const pz = dx / len;
    for (const s of [-1, 1]) {
      box(
        buckets,
        'accent',
        mx + px * 0.52 * s,
        deckY + 0.22,
        mz + pz * 0.52 * s,
        0.14,
        0.16,
        len + 0.12,
        1,
        yaw
      );
    }

    const isStop = i === 0 || i === Math.floor(N / 2);
    if (isStop) {
      const px = -dz / len;
      const pz = dx / len;
      box(buckets, 'secondary', mx + px * 1.35, deckY + 0.08, mz + pz * 1.35, 2.4, 0.12, 1.1, 0.95, yaw);
      box(buckets, 'dark', mx + px * 1.35, deckY + 0.55, mz + pz * 1.35, 2.2, 0.08, 0.9, 0.9, yaw);
      cyl(buckets, 'accent', mx + px * 1.7, deckY + 1.1, mz + pz * 1.7, 0.07, 0.09, 1.6, 6, 1);
      box(buckets, 'accent', mx + px * 1.7, deckY + 1.95, mz + pz * 1.7, 0.45, 0.22, 0.45, 1);
    }

    if (i % 7 === 0) {
      const ix = Math.min(GRID - 1, Math.max(0, Math.round((mx + HALF) / CELL - 0.5)));
      const iz = Math.min(GRID - 1, Math.max(0, Math.round((mz + HALF) / CELL - 0.5)));
      const groundY = (heights[iz * GRID + ix] + 1) * STEP;
      const ph = Math.max(0.5, deckY - groundY - 0.15);
      cyl(buckets, 'dark', mx, groundY + ph / 2, mz, 0.16, 0.24, ph, 6, 0.9);
    }
  }

  const train = makeWagons(kitMat);
  group.add(train.group);
  return {
    ...train,
    rx,
    rz,
    y: deckY + 0.55,
    speed: 0.22 + rng.next() * 0.08,
    phase: rng.next() * Math.PI * 2,
    gap: 0.16,
    stops: [0, Math.PI],
    wait: 0
  };
}

export function makeWagons(kitMat: (slot: 'primary' | 'secondary' | 'accent') => THREE.Material) {
  const trainGroup = new THREE.Group();
  const wagons: THREE.Mesh[] = [];
  const slots: Array<'primary' | 'secondary' | 'accent'> = ['accent', 'primary', 'primary'];
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.BoxGeometry(0.85, 0.5, 1.9);
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = kitMat(slots[i]);
    const wagon = new THREE.Mesh(geo, mat);
    wagon.castShadow = true;
    wagons.push(wagon);
    trainGroup.add(wagon);
  }
  return { group: trainGroup, wagons };
}

function wrapPi(a: number): number {
  let d = a % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d;
}

export function updateTrain(rig: TrainRig, dt: number): void {
  if (rig.wait > 0) {
    rig.wait -= dt;
    if (rig.wait <= 0) {
      // Sortir du rayon de capture, sinon le train resterait collé à la gare.
      rig.phase += 0.055;
      rig.wait = 0;
    }
  } else {
    const prev = wrapPi(rig.phase);
    rig.phase += rig.speed * dt;
    const step = rig.speed * dt + 1e-4;
    for (const stop of rig.stops) {
      const ahead = wrapPi(stop - prev);
      if (ahead > 0 && ahead <= step * 1.8) {
        rig.phase = stop;
        rig.wait = 1.8;
        break;
      }
    }
  }
  for (let i = 0; i < rig.wagons.length; i++) {
    const a = rig.phase - i * rig.gap;
    const x = Math.cos(a) * rig.rx;
    const z = Math.sin(a) * rig.rz;
    const tx = -Math.sin(a) * rig.rx;
    const tz = Math.cos(a) * rig.rz;
    const wagon = rig.wagons[i];
    wagon.position.set(x, rig.y, z);
    wagon.rotation.set(0, Math.atan2(tx, tz), 0);
  }
}
