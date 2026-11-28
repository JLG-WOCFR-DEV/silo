import { describe, expect, it } from 'vitest';
import { PrintPass, PRINT_MODES } from './printPass';

describe('PrintPass', () => {
  it('lists one exclusive grade at a time', () => {
    expect(PRINT_MODES).toEqual(['off', 'ink', 'halftone', 'heat', 'crt']);
  });

  it('starts disabled and only enables a real grade', () => {
    const pass = new PrintPass();
    expect(pass.enabled).toBe(false);
    expect(pass.getMode()).toBe('off');
    pass.setMode('halftone');
    expect(pass.enabled).toBe(true);
    expect(pass.getMode()).toBe('halftone');
    pass.setMode('off');
    expect(pass.enabled).toBe(false);
  });

  it('accepts mix / scale / contrast / grain without enabling the pass', () => {
    const pass = new PrintPass();
    pass.setParams(0.4, 1.8, 1.4, 0.2);
    expect(pass.enabled).toBe(false);
    pass.setMode('crt');
    pass.setParams(0, 0.4, 0.35, 1);
    expect(pass.enabled).toBe(true);
  });

  it('keeps the miniature effect active with or without a print grade', () => {
    const pass = new PrintPass();
    pass.setMiniature(true, 0.62);
    expect(pass.enabled).toBe(true);
    pass.setMode('crt');
    pass.setMode('off');
    expect(pass.enabled).toBe(true);
    pass.setMode('ink');
    pass.setMiniature(false, 0.5);
    expect(pass.enabled).toBe(true);
    pass.setMode('off');
    expect(pass.enabled).toBe(false);
    pass.dispose();
  });
});
