import { LAYER_YEAR } from '../core/era';
import type { CityModel } from '../world/city';
import type { Lang } from './i18n';

const chapters = {
  buildings: { fr: 'Premier bâtiment', en: 'First building' },
  harbor: { fr: 'Ouverture des quais', en: 'Quays open' },
  bridges: { fr: 'Premiers ponts', en: 'First bridges' },
  viaducts: { fr: 'Premiers viaducs', en: 'First viaducts' },
  monorail: { fr: 'Pose du monorail', en: 'Monorail tracks laid' },
  metro: { fr: 'Construction du métro', en: 'Metro construction' },
  arcology: { fr: 'Première dalle d’arcologie', en: 'First arcology platform' }
};

type Chapter = keyof typeof chapters;
type CityHistory = Pick<CityModel, 'quays' | 'bridges' | 'viaducts' | 'railRx' | 'metroLevels' | 'arcologyDecks'> & {
  buildings: readonly { year: number }[];
};

export interface Milestone {
  year: number;
  chapter: Chapter;
}

export function buildChronicle(city: CityHistory): Milestone[] {
  const events: Milestone[] = [];
  if (city.buildings.length) {
    const year = city.buildings.reduce((first, building) => Math.min(first, building.year), Infinity);
    events.push({ year, chapter: 'buildings' });
  }
  const layers: [Exclude<Chapter, 'buildings'>, number][] = [
    ['harbor', city.quays], ['bridges', city.bridges], ['viaducts', city.viaducts],
    ['monorail', city.railRx], ['metro', city.metroLevels], ['arcology', city.arcologyDecks]
  ];
  for (const [chapter, count] of layers) {
    if (count > 0) events.push({ year: LAYER_YEAR[chapter], chapter });
  }
  return events.sort((a, b) => a.year - b.year);
}

export function chronicleCaption(events: readonly Milestone[], year: number, lang: Lang): string {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.year <= year) return `${event.year} · ${chapters[event.chapter][lang]}`;
  }
  return '';
}
