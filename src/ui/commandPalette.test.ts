import { expect, test } from 'vitest';
import { parseIntent } from './commandPalette';

test('la même intention française et anglaise configure les cinq réglages', () => {
  const expected = { topology: 'arcology', rain: true, sky: 'night', print: 'ink', palette: 'signal' };
  expect(parseIntent('Arcologie sous la pluie, la nuit, encre rouge')).toEqual(expected);
  expect(parseIntent('Rainy arcology at night in red ink')).toEqual(expected);
});
test('les négations et les mots inconnus ne changent que les réglages demandés', () => {
  expect(parseIntent('archipel sans pluie')).toEqual({ topology: 'archipelago', rain: false });
  expect(parseIntent('midnight train')).toEqual({});
});
