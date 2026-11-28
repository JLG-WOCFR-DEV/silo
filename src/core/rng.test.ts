import { describe, expect, it } from 'vitest';
import { createRng, randomSeedString } from './rng';

describe('createRng determinism', () => {
  it('produces identical sequences for identical seed and channel', () => {
    const a = createRng('HELLO12', 'zones');
    const b = createRng('HELLO12', 'zones');
    const seqA = Array.from({ length: 64 }, () => a.next());
    const seqB = Array.from({ length: 64 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('diverges on different channels or seeds', () => {
    const a = createRng('SEED1', 'arch');
    const b = createRng('SEED1', 'flow');
    const c = createRng('SEED2', 'arch');
    expect(a.next()).not.toBe(b.next());
    expect(a.next()).not.toBe(c.next());
  });

  it('range stays within bounds', () => {
    const r = createRng('BOUNDS', 't');
    for (let i = 0; i < 500; i++) {
      const v = r.range(-3, 7);
      expect(v).toBeGreaterThanOrEqual(-3);
      expect(v).toBeLessThan(7);
    }
  });

  it('int stays within bounds', () => {
    const r = createRng('INTS', 't');
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const v = r.int(2, 6);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThan(6);
      seen.add(v);
    }
    expect(seen.size).toBe(4);
  });

  it('pick returns members and chance respects extremes', () => {
    const r = createRng('PICKS', 't');
    const arr = ['a', 'b', 'c'] as const;
    for (let i = 0; i < 100; i++) expect(arr).toContain(r.pick(arr));
    expect(r.chance(0)).toBe(false);
    expect(r.chance(1)).toBe(true);
  });

  it('pickWeighted honors certain weights', () => {
    const r = createRng('WEIGHTS', 't');
    expect(r.pickWeighted([['x', 0], ['y', 5]])).toBe('y');
    expect(r.pickWeighted([['only', 1]])).toBe('only');
  });
});

describe('randomSeedString', () => {
  it('yields 8 chars from the unambiguous alphabet', () => {
    for (let i = 0; i < 40; i++) {
      expect(randomSeedString()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    }
  });
});
