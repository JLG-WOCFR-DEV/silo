/** Composition des volumes sur une parcelle (simple, jumeau, cour, podium…). */
import { FLOOR_H } from '../types';
import type { MassingMode, District } from '../types';
import type { RNG } from '../core/rng';

export interface Volume {
  x: number;
  z: number;
  w: number;
  d: number;
  lift: number;
  floors: number;
  flat?: boolean;
}

export interface PlotComposition {
  vols: Volume[];
  bridge: { x: number; z: number; y: number; len: number; axis: 'x' | 'z' } | null;
}

export function autoMassing(district: District, w: number, d: number, rng: RNG): MassingMode {
  const big = Math.min(w, d) >= 6.5;
  const entries: Array<readonly [MassingMode, number]> =
    district === 'downtown'
      ? [
          ['single', 2.5],
          ['podium', big ? 3 : 1],
          ['twin', 2],
          ['bridge', big ? 1.5 : 0.5],
          ['courtyard', big ? 1.5 : 0],
          ['spine', big ? 1.2 : 0],
          ['graft', 1],
          ['totem', 1.2]
        ]
      : district === 'mid'
        ? [
            ['single', 3],
            ['twin', 2],
            ['courtyard', big ? 2 : 0],
            ['podium', 1.5],
            ['scatter', 1],
            ['spine', big ? 1.2 : 0],
            ['graft', 0.8]
          ]
        : district === 'industry'
          ? [
              ['single', 4],
              ['scatter', 2],
              ['spine', big ? 1.5 : 0]
            ]
          : [
              ['single', 3],
              ['scatter', 2.5],
              ['twin', 1.5],
              ['courtyard', big ? 1 : 0],
              ['graft', 0.5]
            ];
  return rng.pickWeighted(entries);
}

/** Décide le mode de massing puis pose les volumes (et pont éventuel). */
export function composePlot(
  w: number,
  d: number,
  mode: MassingMode,
  district: District,
  maxFloors: number,
  rng: RNG
): PlotComposition {
  const resolved = mode === 'auto' ? autoMassing(district, w, d, rng) : mode;
  const minDim = 1.9;

  switch (resolved) {
    case 'twin': {
      const alongX = w >= d;
      const gap = 0.8;
      if (alongX) {
        const vw = Math.max(minDim, (w - gap) / 2);
        return {
          vols: [
            { x: -(vw / 2 + gap / 2), z: 0, w: vw, d, lift: 0, floors: maxFloors },
            { x: vw / 2 + gap / 2, z: 0, w: vw, d, lift: 0, floors: maxFloors }
          ],
          bridge: null
        };
      }
      const vd = Math.max(minDim, (d - gap) / 2);
      return {
        vols: [
          { x: 0, z: -(vd / 2 + gap / 2), w, d: vd, lift: 0, floors: maxFloors },
          { x: 0, z: vd / 2 + gap / 2, w, d: vd, lift: 0, floors: maxFloors }
        ],
        bridge: null
      };
    }

    case 'courtyard': {
      if (Math.min(w, d) < 6.5) {
        return { vols: [{ x: 0, z: 0, w, d, lift: 0, floors: maxFloors }], bridge: null };
      }
      const strip = 0.34;
      const dw = Math.max(1.8, w * strip);
      const dd = Math.max(1.8, d * strip);
      const frontD = dd;
      const sideD = Math.max(1.8, d - 2 * dd);
      return {
        vols: [
          { x: 0, z: d / 2 - dd / 2, w, d: frontD, lift: 0, floors: maxFloors },
          { x: 0, z: -d / 2 + dd / 2, w, d: frontD, lift: 0, floors: maxFloors },
          { x: -w / 2 + dw / 2, z: 0, w: dw, d: sideD, lift: 0, floors: maxFloors },
          { x: w / 2 - dw / 2, z: 0, w: dw, d: sideD, lift: 0, floors: maxFloors }
        ],
        bridge: null
      };
    }

    case 'bridge': {
      const alongX = w >= d;
      const frac = 0.36;
      if (alongX) {
        const vw = Math.max(minDim, w * frac);
        const off = w / 2 - vw / 2;
        return {
          vols: [
            { x: -off, z: 0, w: vw, d, lift: 0, floors: maxFloors },
            { x: off, z: 0, w: vw, d, lift: 0, floors: maxFloors }
          ],
          bridge: {
            x: 0,
            z: 0,
            y: FLOOR_H * Math.max(2.5, maxFloors * 0.55),
            len: Math.max(1.2, w - 2 * vw),
            axis: 'x'
          }
        };
      }
      const vd = Math.max(minDim, d * frac);
      const off = d / 2 - vd / 2;
      return {
        vols: [
          { x: 0, z: -off, w, d: vd, lift: 0, floors: maxFloors },
          { x: 0, z: off, w, d: vd, lift: 0, floors: maxFloors }
        ],
        bridge: {
          x: 0,
          z: 0,
          y: FLOOR_H * Math.max(2.5, maxFloors * 0.55),
          len: Math.max(1.2, d - 2 * vd),
          axis: 'z'
        }
      };
    }

    case 'scatter': {
      const s = Math.min(w, d) * rng.range(0.3, 0.42);
      const slots: Array<readonly [number, number]> = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
        [0, 0]
      ];
      const picked = slots.sort(() => rng.next() - 0.5).slice(0, 2 + Math.floor(rng.next() * 3));
      const vols: Volume[] = [];
      for (const [sx, sz] of picked) {
        vols.push({
          x: sx * (s * 1.15),
          z: sz * (s * 1.15),
          w: s,
          d: s * rng.range(0.85, 1.15),
          lift: 0,
          floors: 2 + Math.floor(rng.next() * 4)
        });
      }
      return { vols, bridge: null };
    }

    case 'podium': {
      if (Math.min(w, d) < 5.5 || maxFloors < 6) {
        return { vols: [{ x: 0, z: 0, w, d, lift: 0, floors: maxFloors }], bridge: null };
      }
      const podiumFloors = 2 + Math.floor(rng.next() * 2);
      const podiumH = podiumFloors * FLOOR_H;
      const towerFloors = Math.max(3, maxFloors - podiumFloors);
      return {
        vols: [
          { x: 0, z: 0, w, d, lift: 0, floors: podiumFloors, flat: true },
          {
            x: 0,
            z: 0,
            w: Math.max(minDim, w * 0.58),
            d: Math.max(minDim, d * 0.58),
            lift: podiumH,
            floors: towerFloors
          }
        ],
        bridge: null
      };
    }

    case 'spine': {
      if (Math.min(w, d) < 4.5) {
        return { vols: [{ x: 0, z: 0, w, d, lift: 0, floors: maxFloors }], bridge: null };
      }
      const alongX = w >= d;
      const spineW = Math.max(minDim, (alongX ? d : w) * 0.34);
      const wings = 2 + Math.floor(rng.next() * 2);
      const vols: Volume[] = alongX
        ? [{ x: 0, z: 0, w, d: spineW, lift: 0, floors: maxFloors }]
        : [{ x: 0, z: 0, w: spineW, d, lift: 0, floors: maxFloors }];
      for (let i = 0; i < wings; i++) {
        const t = (i + 1) / (wings + 1);
        const wingLen = Math.max(minDim, (alongX ? d : w) * rng.range(0.3, 0.45));
        const wingFloors = Math.max(1, Math.round(maxFloors * rng.range(0.4, 0.7)));
        if (alongX) {
          vols.push({
            x: -w / 2 + w * t,
            z: (rng.chance(0.5) ? 1 : -1) * (d / 2 - wingLen / 2),
            w: Math.max(minDim, w * 0.14),
            d: wingLen,
            lift: 0,
            floors: wingFloors
          });
        } else {
          vols.push({
            x: (rng.chance(0.5) ? 1 : -1) * (w / 2 - wingLen / 2),
            z: -d / 2 + d * t,
            w: wingLen,
            d: Math.max(minDim, d * 0.14),
            lift: 0,
            floors: wingFloors
          });
        }
      }
      return { vols, bridge: null };
    }

    case 'graft': {
      const mainW = Math.max(minDim, w * rng.range(0.6, 0.78));
      const mainD = Math.max(minDim, d * rng.range(0.6, 0.78));
      const gW = Math.max(minDim, w * rng.range(0.3, 0.42));
      const gD = Math.max(minDim, d * rng.range(0.3, 0.42));
      const gLift = Math.max(FLOOR_H * 2, maxFloors * FLOOR_H * rng.range(0.45, 0.7));
      return {
        vols: [
          { x: -w * 0.08, z: 0, w: mainW, d: mainD, lift: 0, floors: maxFloors },
          {
            x: w * 0.28,
            z: d * 0.12,
            w: gW,
            d: gD,
            lift: gLift,
            floors: Math.max(1, Math.round(maxFloors * 0.35))
          }
        ],
        bridge: null
      };
    }

    case 'totem': {
      const slim = Math.max(minDim * 0.8, Math.min(w, d) * 0.42);
      return {
        vols: [
          {
            x: 0,
            z: 0,
            w: slim,
            d: slim * rng.range(0.85, 1.1),
            lift: 0,
            floors: Math.min(18, Math.round(maxFloors * 1.7))
          }
        ],
        bridge: null
      };
    }

    default:
      return { vols: [{ x: 0, z: 0, w, d, lift: 0, floors: maxFloors }], bridge: null };
  }
}
