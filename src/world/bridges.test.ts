import { describe, expect, it } from 'vitest';
import { GRID } from '../types';
import { findBridgeSpans } from './bridges';
import type { Run } from './roadNetwork';

describe('findBridgeSpans', () => {
  it('keeps a span only when the road continues on both banks', () => {
    const river = new Uint8Array(GRID * GRID);
    for (let x = 8; x <= 12; x++) river[10 * GRID + x] = 1;
    const run: Run = { axis: 'x', line: 10, from: 2, to: 20, level: 3 };
    const spans = findBridgeSpans([run], river);
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ axis: 'x', line: 10, from: 8, to: 12, level: 3 });
  });

  it('ignores a river that eats a road end (no far bank)', () => {
    const river = new Uint8Array(GRID * GRID);
    for (let x = 16; x <= 20; x++) river[4 * GRID + x] = 1;
    const run: Run = { axis: 'x', line: 4, from: 10, to: 20, level: 2 };
    expect(findBridgeSpans([run], river)).toEqual([]);
  });

  it('caps at three longest spans', () => {
    const river = new Uint8Array(GRID * GRID);
    const runs: Run[] = [];
    for (let k = 0; k < 5; k++) {
      const line = 2 + k * 3;
      const from = 6;
      const to = 6 + k;
      for (let x = from; x <= to; x++) river[line * GRID + x] = 1;
      runs.push({ axis: 'x', line, from: 1, to: 20, level: 2 });
    }
    const spans = findBridgeSpans(runs, river);
    expect(spans.length).toBeLessThanOrEqual(3);
    const lengths = spans.map((s) => s.to - s.from);
    expect(lengths).toEqual([...lengths].sort((a, b) => b - a));
  });
});
