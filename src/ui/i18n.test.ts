import { describe, expect, it } from 'vitest';
import { STRINGS } from './i18n';

function keysOf(obj: object): string[] {
  return Object.keys(obj).sort();
}

describe('i18n dictionaries', () => {
  it('en and fr expose the same top-level keys', () => {
    expect(keysOf(STRINGS.fr)).toEqual(keysOf(STRINGS.en));
  });

  it('option maps keep the same values in both languages', () => {
    const maps = [
      'styles',
      'massings',
      'rails',
      'terrains',
      'sectors',
      'densities',
      'details',
      'wireframes',
      'skies',
      'lightings',
      'prints',
      'seasons',
      'looks',
      'scenes',
      'rotations',
      'speeds',
      'follows',
      'events',
      'districtNames',
      'langs'
    ] as const;
    for (const map of maps) {
      expect(Object.values(STRINGS.fr[map]).sort()).toEqual(Object.values(STRINGS.en[map]).sort());
    }
    expect(Object.keys(STRINGS.fr.views).sort()).toEqual(Object.keys(STRINGS.en.views).sort());
  });
});
