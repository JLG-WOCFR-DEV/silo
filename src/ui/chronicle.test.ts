import { describe, expect, it } from 'vitest';
import { buildChronicle, chronicleCaption } from './chronicle';
import { LAYER_YEAR } from '../core/era';

const empty = { buildings: [], quays: 0, bridges: 0, viaducts: 0, railRx: 0, metroLevels: 0, arcologyDecks: 0 };

describe('city chronicle', () => {
  it('uses the earliest generated building and omits absent infrastructure', () => {
    expect(buildChronicle(empty)).toEqual([]);
    const events = buildChronicle({ ...empty, buildings: [{ year: 2011 }, { year: 1892 }], quays: 2 });
    expect(events).toEqual([{ year: LAYER_YEAR.harbor, chapter: 'harbor' }, { year: 1892, chapter: 'buildings' }]);
    expect(chronicleCaption(events, 2150, 'en')).toBe('1892 · First building');
    expect(chronicleCaption(events, 1891, 'fr')).toBe('1866 · Ouverture des quais');
    expect(chronicleCaption(events, 1850, 'fr')).toBe('');
    expect(chronicleCaption(events, 0, 'en')).toBe('');
  });

  it('dates the present infrastructure from its rendered layer', () => {
    const events = buildChronicle({ ...empty, bridges: 1, viaducts: 2, railRx: 24, metroLevels: 3, arcologyDecks: 2 });
    for (const chapter of ['bridges', 'viaducts', 'monorail', 'metro', 'arcology'] as const) {
      expect(events).toContainEqual({ chapter, year: LAYER_YEAR[chapter] });
    }
    expect(chronicleCaption(events, LAYER_YEAR.arcology, 'fr')).toBe('2040 · Première dalle d’arcologie');
    expect(chronicleCaption(events, LAYER_YEAR.metro, 'en')).toBe('1968 · Metro construction');
  });
});
