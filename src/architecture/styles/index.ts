/** Catalogue des styles de bâtiments et pondérations AUTO par quartier. */
import type { RNG } from '../../core/rng';
import type { District, StyleId, StyleMode } from '../../types';
import type { StyleFn } from '../builder';
import { colossalArch } from './arch';
import { geodesic } from './geodesic';
import { hyperboloid } from './hyperboloid';
import { lattice } from './lattice';
import { modernBox } from './modernBox';
import { bigRoof, plugin, tensile, thinShell, vault } from './newStyles';
import { temple } from './temple';
import { unite } from './unite';
import { ziggurat } from './ziggurat';

export const STYLE_IDS: StyleId[] = [
  'tower',
  'ziggurat',
  'dome',
  'lattice',
  'hyperboloid',
  'temple',
  'arch',
  'unite',
  'shell',
  'vault',
  'tensile',
  'bigroof',
  'plugin'
];

export const STYLES: Record<StyleId, StyleFn> = {
  tower: modernBox,
  ziggurat,
  dome: geodesic,
  lattice,
  hyperboloid,
  temple,
  arch: colossalArch,
  unite,
  shell: thinShell,
  vault,
  tensile,
  bigroof: bigRoof,
  plugin
};

const AUTO_WEIGHTS: Record<District, Array<readonly [StyleId, number]>> = {
  downtown: [
    ['tower', 4],
    ['lattice', 1.6],
    ['hyperboloid', 1.8],
    ['unite', 1],
    ['ziggurat', 0.8],
    ['dome', 0.8],
    ['arch', 0.4],
    ['temple', 0.2],
    ['plugin', 1.6],
    ['bigroof', 0.6]
  ],
  mid: [
    ['tower', 2],
    ['unite', 2],
    ['ziggurat', 1.8],
    ['dome', 1.8],
    ['hyperboloid', 1.2],
    ['temple', 1],
    ['lattice', 1],
    ['arch', 0.6],
    ['shell', 1.6],
    ['plugin', 1],
    ['vault', 0.8]
  ],
  low: [
    ['dome', 2.5],
    ['ziggurat', 2.5],
    ['temple', 2],
    ['tower', 1.5],
    ['unite', 1],
    ['arch', 1],
    ['lattice', 0.5],
    ['shell', 2],
    ['vault', 1.6],
    ['tensile', 1.2],
    ['bigroof', 1]
  ],
  industry: [
    ['tower', 4],
    ['dome', 1],
    ['unite', 1],
    ['vault', 1.5],
    ['bigroof', 1.5],
    ['shell', 1]
  ],
  park: [['dome', 1], ['tensile', 1]]
};

export function pickStyle(mode: StyleMode, district: District, rng: RNG): StyleFn {
  if (mode !== 'auto') return STYLES[mode];
  return STYLES[rng.pickWeighted(AUTO_WEIGHTS[district])];
}

export function pickStyleId(mode: StyleMode, district: District, rng: RNG): StyleId {
  if (mode !== 'auto') return mode;
  return rng.pickWeighted(AUTO_WEIGHTS[district]);
}

/** Tire un style pour une nouvelle graine (souvent un style franc, parfois AUTO). */
export function rollCityStyle(): StyleMode {
  if (Math.random() < 0.2) return 'auto';
  return STYLE_IDS[Math.floor(Math.random() * STYLE_IDS.length)];
}

export function maxFloorsFor(district: District): number {
  switch (district) {
    case 'downtown':
      return 15;
    case 'mid':
      return 8;
    case 'industry':
      return 3;
    default:
      return 4;
  }
}
