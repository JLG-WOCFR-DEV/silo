import type {
  GridSize,
  DensityMode,
  DetailMode,
  LookId,
  MassingMode,
  OrbitSpeed,
  PaletteId,
  RailMode,
  RotationMode,
  Season,
  SectionMode,
  SkyMode,
  StyleMode,
  TerrainMode,
  TopologyMode,
  WireframeMode,
  LightingMode,
  PrintMode,
  EventMode
} from '../types';
import type { Lang } from '../ui/i18n';
import { randomSeedString } from './rng';

/** Réglages de génération et d'affichage, synchronisés avec l'URL. */
export interface AppState {
  seed: string;
  gridSize: GridSize;
  cameraPath: string;
  map: string;
  /** Tirage d'architecture : 0 = original ; terrain et routes ne changent pas. */
  variant: number;
  event: EventMode;
  style: StyleMode;
  massing: MassingMode;
  rail: RailMode;
  palette: PaletteId;
  terrain: TerrainMode;
  topology: TopologyMode;
  edits: string;
  sector: 'auto' | 'civic' | 'industry' | 'antique';
  metro: boolean;
  rivers: boolean;
  density: DensityMode;
  detail: DetailMode;
  wireframe: WireframeMode;
  section: SectionMode;
  sectionOffset: number;
  sectionFlip: boolean;
  sky: SkyMode;
  hour: number;
  season: Season;
  look: LookId;
  rotation: RotationMode;
  orbitSpeed: OrbitSpeed;
  traffic: boolean;
  life: boolean;
  zeppelin: boolean;
  paper: boolean;
  annotations: boolean;
  greenery: boolean;
  lights: boolean;
  lighting: LightingMode;
  print: PrintMode;
  printMix: number;
  printScale: number;
  printContrast: number;
  printGrain: number;
  miniature: boolean;
  plinth: boolean;
  miniatureFocus: number;
  /** Chronologie : année affichée (1850–2150), 0 = ville actuelle complète. */
  era: number;
  neon: boolean;
  clouds: boolean;
  cloudDensity: number;
  cloudSpread: number;
  cloudScale: number;
  cloudHeight: number;
  cloudSpeed: number;
  smoke: boolean;
  storm: boolean;
  rain: boolean;
  wetSurfaces: boolean;
  interiors: boolean;
  sound: boolean;
  fps: boolean;
  shell: boolean;
  lang: Lang;
}

/** Valeurs par défaut : aussi le gabarit pour omettre les params URL inchangés. */
export function defaultState(): AppState {
  return {
    seed: randomSeedString(),
    gridSize: 44,
    cameraPath: '',
    map: '',
    variant: 0,
    event: 'none',
    style: 'auto',
    massing: 'auto',
    rail: 'loop',
    palette: 'signal',
    terrain: 'terraces',
    topology: 'grid',
    edits: '',
    sector: 'auto',
    metro: true,
    rivers: true,
    density: 'moderate',
    detail: 'moderate',
    wireframe: 'ink',
    section: 'off',
    sectionOffset: 0,
    sectionFlip: false,
    sky: 'day',
    hour: 14,
    season: 'summer',
    look: 'none',
    rotation: 'always',
    orbitSpeed: 'drift',
    traffic: true,
    life: true,
    zeppelin: true,
    paper: false,
    annotations: true,
    greenery: true,
    lights: true,
    lighting: 'classic',
    print: 'off',
    printMix: 1,
    printScale: 1,
    printContrast: 1,
    printGrain: 0.5,
    miniature: false,
    plinth: false,
    miniatureFocus: 0.5,
    era: 0,
    neon: true,
    clouds: true,
    cloudDensity: 0.55,
    cloudSpread: 0.32,
    cloudScale: 1.15,
    cloudHeight: 27,
    cloudSpeed: 1,
    smoke: true,
    storm: true,
    rain: true,
    wetSurfaces: true,
    interiors: true,
    sound: false,
    fps: false,
    shell: false,
    lang: 'en'
  };
}
