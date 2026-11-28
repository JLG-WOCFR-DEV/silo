import { describe, expect, it } from 'vitest';
import { defaultState } from '../core/state';
import { applyLook } from './looks';

describe('applyLook', () => {
  it('leaves the city identity alone for none', () => {
    const s = defaultState();
    s.palette = 'mono';
    const { regen } = applyLook(s, 'none');
    expect(regen).toBe(false);
    expect(s.palette).toBe('mono');
    expect(s.look).toBe('none');
  });

  it('tyrell is a night neon display preset without regen', () => {
    const s = defaultState();
    const { regen } = applyLook(s, 'tyrell');
    expect(regen).toBe(false);
    expect(s.palette).toBe('blade');
    expect(s.sky).toBe('clock');
    expect(s.hour).toBe(21);
    expect(s.wireframe).toBe('off');
    expect(s.neon).toBe(true);
    expect(s.paper).toBe(false);
    expect(s.lighting).toBe('classic');
    expect(s.print).toBe('crt');
  });

  it('ink look takes the ink print grade without studio', () => {
    const s = defaultState();
    applyLook(s, 'ink');
    expect(s.print).toBe('ink');
    expect(s.paper).toBe(true);
    expect(s.lighting).toBe('classic');
  });

  it('industry changes generation inputs and heat print', () => {
    const s = defaultState();
    const { regen } = applyLook(s, 'industry');
    expect(regen).toBe(true);
    expect(s.terrain).toBe('basin');
    expect(s.sector).toBe('industry');
    expect(s.look).toBe('industry');
    expect(s.print).toBe('heat');
    expect(s.lighting).toBe('classic');
  });

  it('silo clears a leftover print grade', () => {
    const s = defaultState();
    applyLook(s, 'tyrell');
    applyLook(s, 'silo');
    expect(s.print).toBe('off');
    expect(s.shell).toBe(true);
  });
});
