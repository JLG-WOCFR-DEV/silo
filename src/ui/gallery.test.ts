import { describe, expect, it } from 'vitest';
import { defaultState } from '../core/state';
import { applyScene, SCENES } from './gallery';

describe('gallery scenes', () => {
  it('exposes unique ids and applies tyrell without forcing studio lighting', () => {
    const ids = SCENES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const s = defaultState();
    expect(applyScene(s, 'tyrell')).toBe(true);
    expect(s.seed).toBe('PONT42');
    expect(s.look).toBe('tyrell');
    expect(s.lighting).toBe('classic');
    expect(s.palette).toBe('blade');
    expect(s.print).toBe('crt');
  });
});
