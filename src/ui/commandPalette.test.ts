import { describe, expect, it } from 'vitest';
import { applyIntentPatch, interpretIntent, searchCommands } from './commandPalette';
import { defaultState } from '../core/state';

describe('local studio intent parser', () => {
  it('understands a mixed French direction without a network service', () => {
    const result = interpretIntent('arcologie sous la pluie la nuit encre rouge');
    expect(result.patch).toMatchObject({
      topology: 'arcology',
      rain: true,
      sky: 'night',
      palette: 'signal',
      print: 'ink',
      wireframe: 'ink',
      paper: true
    });
    expect(result.needsRegeneration).toBe(true);
  });

  it('understands English and applies only matched fields', () => {
    const state = defaultState();
    state.traffic = false;
    const result = interpretIntent('dry graphite archipelago at night');
    expect(applyIntentPatch(state, result)).toBe(true);
    expect(state.topology).toBe('archipelago');
    expect(state.palette).toBe('graphite');
    expect(state.rain).toBe(false);
    expect(state.sky).toBe('night');
    expect(state.traffic).toBe(false);
  });

  it('ranks matching actions and removes unrelated ones', () => {
    const commands = [
      { id: 'rain', label: 'Rain', group: 'Time', keywords: 'pluie', run() {} },
      { id: 'top', label: 'Top view', group: 'Camera', run() {} }
    ];
    expect(searchCommands(commands, 'pluie').map((c) => c.id)).toEqual(['rain']);
  });
});
