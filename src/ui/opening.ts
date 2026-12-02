import type { Lang } from './i18n';
import type { PaletteId, TerrainMode, TopologyMode } from '../types';

const scenes: ReadonlyArray<{
  seed: string;
  topology: TopologyMode;
  terrain: TerrainMode;
  palette: PaletteId;
  hour: number;
}> = [
  { seed: 'PONTE99', topology: 'archipelago', terrain: 'basin', palette: 'autumn', hour: 18.2 },
  { seed: 'RADIAL7', topology: 'radial', terrain: 'terraces', palette: 'signal', hour: 17.8 },
  { seed: 'RIVER01', topology: 'grid', terrain: 'basin', palette: 'alum', hour: 18.4 },
  { seed: 'KOWLOON', topology: 'arcology', terrain: 'ridge', palette: 'blueprint', hour: 18.9 },
  { seed: 'CROSS11', topology: 'grid', terrain: 'terraces', palette: 'autumn', hour: 6.6 }
];

/** Les scènes utilisent les mêmes paramètres que les liens existants. */
export function openingQuery(lang: Lang, previousSeed?: string): string {
  const index = scenes.findIndex(scene => scene.seed === previousSeed);
  const scene = scenes[(index + 1) % scenes.length];
  const query = new URLSearchParams({
    ...scene,
    hour: String(scene.hour),
    lang,
    plinth: '1',
    sky: 'clock',
    wireframe: 'off',
    rotation: 'stopped',
    annotations: '0',
    clouds: '0',
    zeppelin: '0',
    neon: '0',
    rain: '0'
  });
  return query.toString();
}
