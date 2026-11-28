import { describe, expect, it } from 'vitest';
import { STYLE_IDS, rollCityStyle } from './index';

describe('rollCityStyle', () => {
  it('returns auto or a known style id', () => {
    const allowed = new Set(['auto', ...STYLE_IDS]);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const s = rollCityStyle();
      expect(allowed.has(s)).toBe(true);
      seen.add(s);
    }
    expect(seen.size).toBeGreaterThan(4);
  });
});
