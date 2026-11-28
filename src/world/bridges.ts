/** Ponts là où une route traverse le cours d'eau. */
import { box, cyl } from '../architecture/builder';
import type { GeoBuckets } from '../architecture/builder';
import { CELL, GRID, HALF, STEP, WATER_LEVEL } from '../types';
import type { Run } from './roadNetwork';

export interface BridgeSpan {
  axis: 'x' | 'z';
  line: number;
  from: number;
  to: number;
  level: number;
}

export function findBridgeSpans(runs: Run[], river: Uint8Array): BridgeSpan[] {
  const idx = (x: number, z: number) => z * GRID + x;
  const found: BridgeSpan[] = [];

  for (const run of runs) {
    let i = run.from;
    while (i <= run.to) {
      const cell = run.axis === 'x' ? idx(i, run.line) : idx(run.line, i);
      if (!river[cell]) {
        i++;
        continue;
      }
      const s = i;
      while (i <= run.to) {
        const c = run.axis === 'x' ? idx(i, run.line) : idx(run.line, i);
        if (!river[c]) break;
        i++;
      }
      const e = i - 1;
      if (s > run.from && e < run.to) {
        found.push({ axis: run.axis, line: run.line, from: s, to: e, level: run.level });
      }
    }
  }

  found.sort((a, b) => b.to - b.from - (a.to - a.from));
  return found.slice(0, 3);
}

export function buildBridges(b: GeoBuckets, spans: BridgeSpan[]): void {
  for (const s of spans) {
    const along = ((s.from + s.to + 1) / 2) * CELL - HALF;
    const cross = (s.line + 0.5) * CELL - HALF;
    const cx = s.axis === 'x' ? along : cross;
    const cz = s.axis === 'x' ? cross : along;
    const span = (s.to - s.from + 1) * CELL + 0.55;
    const deckY = (s.level + 1) * STEP - 0.02;
    const deckW = s.axis === 'x' ? span : 1.55;
    const deckD = s.axis === 'z' ? span : 1.55;

    box(b, 'secondary', cx, deckY, cz, deckW, 0.16, deckD, 0.96);
    box(b, 'dark', cx, deckY + 0.14, cz, deckW + 0.06, 0.06, deckD + 0.06, 0.88);

    const railOff = 0.68;
    if (s.axis === 'x') {
      box(b, 'accent', cx, deckY + 0.28, cz + railOff, span, 0.22, 0.08, 1);
      box(b, 'accent', cx, deckY + 0.28, cz - railOff, span, 0.22, 0.08, 1);
    } else {
      box(b, 'accent', cx + railOff, deckY + 0.28, cz, 0.08, 0.22, span, 1);
      box(b, 'accent', cx - railOff, deckY + 0.28, cz, 0.08, 0.22, span, 1);
    }

    const waterY = WATER_LEVEL * STEP - 0.2;
    const pierH = Math.max(0.6, deckY - waterY - 0.1);
    const nPiers = Math.max(2, s.to - s.from + 1);
    for (let k = 0; k < nPiers; k++) {
      const t = s.from + k;
      const px = s.axis === 'x' ? (t + 0.5) * CELL - HALF : cx;
      const pz = s.axis === 'z' ? (t + 0.5) * CELL - HALF : cz;
      cyl(b, 'dark', px, waterY + pierH / 2, pz, 0.12, 0.16, pierH, 5, 0.82);
    }
  }
}
