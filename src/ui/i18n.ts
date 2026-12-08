/** Textes UI anglais / français (pupitre, raccourcis, voile). */
import type { EraPeriod } from '../core/era';
export type Lang = 'en' | 'fr';

export interface Copy {
  deck: string;
  lang: string;
  seed: string;
  newSeed: string;
  prevSeed: string;
  nextSeed: string;
  style: string;
  massing: string;
  rail: string;
  palette: string;
  land: string;
  topology: string;
  sector: string;
  metro: string;
  rivers: string;
  density: string;
  detail: string;
  wireframe: string;
  section: string;
  sectionOffset: string;
  sectionFlip: string;
  sections: Record<string, string>;
  sky: string;
  hour: string;
  season: string;
  look: string;
  scene: string;
  rotation: string;
  orbitSpeed: string;
  traffic: string;
  life: string;
  zeppelin: string;
  paper: string;
  annotations: string;
  greenery: string;
  lights: string;
  lighting: string;
  print: string;
  printMix: string;
  printScale: string;
  printContrast: string;
  printGrain: string;
  miniature: string;
  plinth: string;
  miniatureFocus: string;
  neon: string;
  clouds: string;
  cloudDensity: string;
  cloudSpread: string;
  cloudScale: string;
  cloudHeight: string;
  cloudSpeed: string;
  smoke: string;
  folderSeed: string;
  folderCity: string;
  folderAtmos: string;
  folderLife: string;
  folderView: string;
  folderPrint: string;
  folderGpu: string;
  gpuWarnTitle: string;
  gpuWarnBody: string;
  gpuWarnOk: string;
  gpuWarnNo: string;
  storm: string;
  rain: string;
  wetSurfaces: string;
  interiors: string;
  fps: string;
  quality: string;
  qualityOpts: Record<string, string>;
  sound: string;
  shell: string;
  viewPreset: string;
  draw: string;
  fit: string;
  savePng: string;
  recWebm: string;
  recording: string;
  cinema: string;
  cinemaNa: string;
  multiview: string;
  copyLink: string;
  copied: string;
  copyFailed: string;
  surveillance: string;
  shortcuts: string;
  drawing: string;
  webglUnavailable: string;
  webglLost: string;
  styles: Record<string, string>;
  massings: Record<string, string>;
  rails: Record<string, string>;
  terrains: Record<string, string>;
  topologies: Record<string, string>;
  sectors: Record<string, string>;
  densities: Record<string, string>;
  details: Record<string, string>;
  wireframes: Record<string, string>;
  skies: Record<string, string>;
  lightings: Record<string, string>;
  prints: Record<string, string>;
  seasons: Record<string, string>;
  looks: Record<string, string>;
  scenes: Record<string, string>;
  rotations: Record<string, string>;
  speeds: Record<string, string>;
  views: Record<string, string>;
  langs: Record<string, string>;
  shortcutsHtml: string;
  survTag: string;
  minimapWater: string;
  minimapRoad: string;
  minimapRail: string;
  minimapMetro: string;
  minimapTrain: string;
  minimapClick: string;
  plateBrand: string;
  folderExplore: string;
  folderWorks: string;
  walk: string;
  walkHint: string;
  followK: string;
  followNext: string;
  construct: string;
  recConstruct: string;
  folderTime: string;
  eraOn: string;
  eraYear: string;
  eraSweep: string;
  eraStop: string;
  recEra: string;
  eraPeriods: Record<EraPeriod, string>;
  derive: string;
  variant: string;
  event: string;
  atlasSave: string;
  atlasOpen: string;
  atlasTitle: string;
  atlasEmpty: string;
  atlasRemove: string;
  atlasSaved: string;
  atlasFull: string;
  close: string;
  poster: string;
  exportGlb: string;
  exportStl: string;
  exportSvg: string;
  working: string;
  failed: string;
  posterPlan: string;
  posterSection: string;
  posterLegend: string;
  posterFigures: string;
  statBuildings: string;
  statTallest: string;
  statBridges: string;
  statMarkets: string;
  statDistricts: string;
  statMetro: string;
  cardDistrict: string;
  cardStyle: string;
  cardHeight: string;
  cardFloors: string;
  cardYear: string;
  cardPeople: string;
  cardCycleStyle: string;
  cardGrow: string;
  cardShrink: string;
  cardLandmark: string;
  cardDemolish: string;
  cardReset: string;
  sculpt: string;
  sculptClear: string;
  sculptUndo: string;
  sculptRedo: string;
  sculptTools: Record<'inspect' | 'raise' | 'lower' | 'road' | 'downtown' | 'industry' | 'park', string>;
  follows: Record<string, string>;
  events: Record<string, string>;
  districtNames: Record<string, string>;
}

const EN: Copy = {
  deck: 'CONTROL DECK',
  lang: 'LANGUAGE',
  seed: 'SEED',
  newSeed: '⟳ NEW SEED',
  prevSeed: '◀ PREV SEED',
  nextSeed: '▶ NEXT SEED',
  style: 'STYLE',
  massing: 'MASSING',
  rail: 'RAIL',
  palette: 'PALETTE',
  land: 'LAND',
  topology: 'TOPOLOGY',
  sector: 'SECTOR',
  metro: 'METRO CUTAWAY',
  rivers: 'RIVERS',
  density: 'DENSITY',
  detail: 'DETAIL',
  wireframe: 'WIREFRAME',
  section: 'SECTION CUT',
  sectionOffset: 'CUT POSITION',
  sectionFlip: 'REVERSE CUT',
  sections: { OFF: 'off', 'X · VERTICAL': 'cut-x', 'Y · HORIZONTAL': 'cut-y', 'Z · VERTICAL': 'cut-z' },
  sky: 'SKY',
  hour: 'HOUR',
  season: 'SEASON',
  look: 'LOOK',
  scene: 'SCENE',
  rotation: 'ROTATION',
  orbitSpeed: 'ORBIT SPEED',
  traffic: 'TRAFFIC',
  life: 'LIFE · BARGES / PEDS / DRONES',
  zeppelin: 'ZEPPELIN',
  paper: 'PAPER GRAIN',
  annotations: 'ANNOTATIONS · DIMS',
  greenery: 'GREENERY',
  lights: 'NIGHT LIGHTS',
  lighting: 'QUALITY',
  print: 'GRADE',
  printMix: 'MIX',
  printScale: 'SCALE',
  printContrast: 'CONTRAST',
  printGrain: 'GRAIN',
  miniature: 'MINIATURE',
  plinth: 'MODEL BASE',
  miniatureFocus: 'FOCUS HEIGHT',
  neon: 'NEON · HOLO',
  clouds: 'CLOUDS',
  cloudDensity: 'CLOUD DENSITY',
  cloudSpread: 'CLOUD SPREAD',
  cloudScale: 'CLOUD PUFFS',
  cloudHeight: 'CLOUD HEIGHT',
  cloudSpeed: 'CLOUD DRIFT',
  smoke: 'FACTORY SMOKE',
  folderSeed: 'SEED',
  folderCity: 'CITY',
  folderAtmos: 'ATMOS',
  folderLife: 'LIFE',
  folderView: 'VIEW',
  folderPrint: 'PRINT',
  folderGpu: 'GPU · HEAVY',
  gpuWarnTitle: 'STUDIO LIGHTING',
  gpuWarnBody: 'Contact AO and neon point lights. Much heavier on the GPU — frame rate may drop.',
  gpuWarnOk: 'ENABLE',
  gpuWarnNo: 'CANCEL',
  storm: 'NIGHT STORM',
  rain: 'RAIN',
  wetSurfaces: 'WET SURFACES',
  interiors: 'GLASS INTERIORS',
  fps: 'FPS COUNTER',
  quality: 'QUALITY',
  qualityOpts: { Auto: 'auto', 'Very Low': 'very-low', Low: 'low', Standard: 'standard' },
  sound: 'AMBIENT SOUND',
  shell: 'SILO SHELL',
  viewPreset: 'VIEW PRESET',
  draw: '▶ DRAW',
  fit: '⤢ FIT',
  savePng: 'SAVE PNG',
  recWebm: 'REC WEBM · 8S',
  recording: 'RECORDING…',
  cinema: 'CINEMA TOUR',
  cinemaNa: 'CINEMA N/A',
  multiview: 'MULTIVIEW · 4×',
  copyLink: 'COPY LINK',
  copied: 'LINK COPIED',
  copyFailed: 'COPY FAILED',
  surveillance: 'SURVEILLANCE',
  shortcuts: '? SHORTCUTS',
  drawing: 'DRAWING…',
  webglUnavailable: 'WEBGL UNAVAILABLE',
  webglLost: 'WEBGL CONTEXT LOST — RELOAD',
  styles: {
    AUTO: 'auto',
    'TOWER MODERNE': 'tower',
    ZIGGURAT: 'ziggurat',
    GEODESIC: 'dome',
    LATTICE: 'lattice',
    HYPERBOLOID: 'hyperboloid',
    TEMPLE: 'temple',
    'COLOSSAL ARCH': 'arch',
    'UNITÉ HAB': 'unite',
    'THIN SHELL': 'shell',
    VAULT: 'vault',
    TENSILE: 'tensile',
    'BIG ROOF': 'bigroof',
    'PLUG-IN': 'plugin'
  },
  massings: {
    AUTO: 'auto',
    SINGLE: 'single',
    'SOLITARY TWIN': 'twin',
    SPINE: 'spine',
    COURTYARD: 'courtyard',
    BRIDGE: 'bridge',
    'SCATTER GRAFT': 'scatter',
    'PODIUM+TOWER': 'podium',
    GRAFT: 'graft',
    TOTEM: 'totem'
  },
  rails: { NONE: 'none', 'LOOP MONORAIL': 'loop' },
  terrains: {
    'SLOPE TERRACES': 'terraces',
    MESAS: 'mesas',
    'RIDGE VALLEY': 'ridge',
    BASIN: 'basin'
  },
  topologies: {
    'GRID · CLASSIC': 'grid',
    'RADIAL CITADEL': 'radial',
    'ARCOLOGY · STRATA': 'arcology',
    'ARCHIPELAGO · VIADUCTS': 'archipelago'
  },
  sectors: { AUTO: 'auto', CIVIC: 'civic', INDUSTRY: 'industry', ANTIQUE: 'antique' },
  densities: { MINIMAL: 'minimal', MODERATE: 'moderate', MANY: 'many' },
  details: { MINIMAL: 'minimal', MODERATE: 'moderate', DETAILED: 'detailed' },
  wireframes: { OFF: 'off', EDGES: 'edges', 'INK · HIDDEN LINES': 'ink' },
  skies: { DAY: 'day', NIGHT: 'night', CYCLE: 'cycle', CLOCK: 'clock' },
  lightings: { CLASSIC: 'classic', 'STUDIO · GPU': 'studio' },
  prints: { OFF: 'off', INK: 'ink', HALFTONE: 'halftone', HEAT: 'heat', CRT: 'crt' },
  seasons: { SPRING: 'spring', SUMMER: 'summer', AUTUMN: 'autumn', WINTER: 'winter' },
  looks: { NONE: 'none', TYRELL: 'tyrell', INK: 'ink', SILO: 'silo', INDUSTRY: 'industry' },
  scenes: {
    '·': '',
    'TYRELL NIGHT': 'tyrell',
    'INK PAPER': 'ink',
    'SILO SHELL': 'silo',
    'INDUSTRY DUSK': 'industry',
    BRIDGES: 'bridges',
    FORUM: 'forum',
    BASIN: 'basin',
    'HARBOR DUSK': 'dusk',
    'RADIAL CITADEL': 'citadel',
    'KOWLOON ARCOLOGY': 'arcology',
    'VIADUCT ARCHIPELAGO': 'archipelago',
    'Paris · Île de la Cité': 'paris',
    'Amsterdam · Canal ring': 'amsterdam'
  },
  rotations: {
    'ALWAYS ROTATING': 'always',
    'RESUME AFTER 6S': 'resume6',
    'RESUME AFTER 20S': 'resume20',
    STOPPED: 'stopped'
  },
  speeds: { SLOW: 'slow', DRIFT: 'drift', BRISK: 'brisk' },
  views: {
    'iso-se': 'ISO · SE',
    'iso-sw': 'ISO · SW',
    'iso-nw': 'ISO · NW',
    'iso-ne': 'ISO · NE',
    top: 'PLAN · TOP',
    horizon: 'HORIZON'
  },
  langs: { EN: 'en', FR: 'fr' },
  shortcutsHtml: [
    '<div><b>N</b>NEW SEED</div>',
    '<div><b>← →</b>SEED HISTORY</div>',
    '<div><b>1–6</b>VIEW PRESETS</div>',
    '<div><b>F</b>FIT</div>',
    '<div><b>R</b>RESET VIEW</div>',
    '<div><b>C</b>CINEMA TOUR</div>',
    '<div><b>M</b>MULTIVIEW</div>',
    '<div><b>S</b>SURVEILLANCE</div>',
    '<div><b>V</b>WALK</div>',
    '<div><b>G</b>ATLAS</div>',
    '<div><b>B</b>BUILD ANIMATION</div>',
    '<div><b>T</b>TIMELINE 1850 → 2150</div>',
    '<div><b>E</b>SCULPT CITY</div>',
    '<div><b>CLICK</b>BUILDING CARD</div>',
    '<div><b>H</b>TOGGLE HELP</div>'
  ].join(''),
  survTag: '<i></i>SURVEILLANCE · CAM 01',
  minimapWater: 'WATER',
  minimapRoad: 'ROAD',
  minimapRail: 'RAIL',
  minimapMetro: 'METRO',
  minimapTrain: 'TRAIN',
  minimapClick: 'CLICK A DISTRICT',
  plateBrand: 'SILO',
  folderExplore: 'EXPLORE',
  folderWorks: 'CREATE',
  walk: 'WALK THE STREETS',
  walkHint: 'WASD / ARROWS · DRAG TO LOOK · SHIFT RUN · ESC EXIT',
  followK: 'FOLLOW',
  followNext: '▶ NEXT SUBJECT',
  construct: '▶ BUILD ANIMATION',
  recConstruct: 'REC CONSTRUCTION',
  folderTime: 'TIMELINE',
  eraOn: 'TIMELINE 1850–2150',
  eraYear: 'YEAR',
  eraSweep: '▶ PLAY 1850 → 2150',
  eraStop: '■ STOP',
  recEra: 'REC TIMELAPSE',
  eraPeriods: {
    founding: 'FOUNDING', industrial: 'INDUSTRIAL AGE', interwar: 'INTERWAR', modern: 'MODERNISM',
    postmodern: 'POSTMODERN', glass: 'GLASS AGE', arcology: 'ARCOLOGIES', climate: 'RISING WATERS', silo: 'THE SILO'
  },
  derive: '⟳ DERIVE ARCHITECTURE',
  variant: 'VARIANT',
  event: 'EVENT',
  atlasSave: '+ SAVE TO ATLAS',
  atlasOpen: 'OPEN ATLAS',
  atlasTitle: 'ATLAS',
  atlasEmpty: 'No saved city yet.',
  atlasRemove: 'Remove',
  atlasSaved: 'SAVED',
  atlasFull: 'ATLAS FULL OR STORAGE BLOCKED',
  close: 'Close',
  poster: 'SAVE A3 POSTER',
  exportGlb: 'EXPORT GLB',
  exportStl: 'EXPORT STL',
  exportSvg: 'EXPORT SVG · VIEW',
  working: 'WORKING…',
  failed: 'FAILED',
  posterPlan: 'PLAN',
  posterSection: 'SECTION W–E',
  posterLegend: 'LEGEND',
  posterFigures: 'FIGURES',
  statBuildings: 'BUILDINGS',
  statTallest: 'TALLEST',
  statBridges: 'BRIDGES',
  statMarkets: 'MARKETS',
  statDistricts: 'DISTRICTS',
  statMetro: 'METRO LEVELS',
  cardDistrict: 'DISTRICT',
  cardStyle: 'STYLE',
  cardHeight: 'HEIGHT',
  cardFloors: 'FLOORS',
  cardYear: 'BUILT',
  cardPeople: 'OCCUPANTS',
  cardCycleStyle: '↻ STYLE',
  cardGrow: '+2 FL',
  cardShrink: '-2 FL',
  cardLandmark: '★ MONUMENT',
  cardDemolish: '♣ PARK',
  cardReset: '↺ RESET',
  sculpt: 'SCULPT CITY',
  sculptClear: 'CLEAR',
  sculptUndo: '↶ UNDO',
  sculptRedo: '↷ REDO',
  sculptTools: {
    inspect: 'INSPECT',
    raise: '▲ RAISE',
    lower: '▼ CANAL',
    road: '═ ROAD',
    downtown: '■ CENTER',
    industry: '⚙ INDUS',
    park: '♣ PARK'
  },
  follows: { NONE: 'none', PEDESTRIAN: 'ped', CAR: 'car', BARGE: 'barge', DRONE: 'drone', TRAIN: 'train' },
  events: { NONE: 'none', 'AUTO · HOUR + SEASON': 'auto', FIREWORKS: 'fireworks', 'MARKET DAY': 'market', FOG: 'fog', BLACKOUT: 'blackout', FLOOD: 'flood' },
  districtNames: { DOWNTOWN: 'downtown', MIDTOWN: 'mid', LOWTOWN: 'low', INDUSTRY: 'industry' }
};

const FR: Copy = {
  deck: 'PUPITRE',
  lang: 'LANGUE',
  seed: 'GRAINE',
  newSeed: '⟳ NOUVELLE GRAINE',
  prevSeed: '◀ GRAINE PRÉC.',
  nextSeed: '▶ GRAINE SUIV.',
  style: 'STYLE',
  massing: 'VOLUME',
  rail: 'RAIL',
  palette: 'PALETTE',
  land: 'TERRAIN',
  topology: 'TOPOLOGIE',
  sector: 'SECTEUR',
  metro: 'MÉTRO · COUPE',
  rivers: 'COURS D’EAU',
  density: 'DENSITÉ',
  detail: 'DÉTAIL',
  wireframe: 'FILAIRE',
  section: 'COUPE',
  sectionOffset: 'POSITION DE COUPE',
  sectionFlip: 'INVERSER LA COUPE',
  sections: { AUCUNE: 'off', 'X · VERTICALE': 'cut-x', 'Y · HORIZONTALE': 'cut-y', 'Z · VERTICALE': 'cut-z' },
  sky: 'CIEL',
  hour: 'HEURE',
  season: 'SAISON',
  look: 'AMBIANCE',
  scene: 'SCÈNE',
  rotation: 'ROTATION',
  orbitSpeed: 'ORBITE',
  traffic: 'TRAFFIC',
  life: 'VIE · BARGES / PIÉTONS / DRONES',
  zeppelin: 'ZEPPELIN',
  paper: 'GRAIN PAPIER',
  annotations: 'ANNOTATIONS · COTES',
  greenery: 'VÉGÉTATION',
  lights: 'LUMIÈRES NUIT',
  lighting: 'QUALITÉ',
  print: 'GRADE',
  printMix: 'MIX',
  printScale: 'ÉCHELLE',
  printContrast: 'CONTRASTE',
  printGrain: 'GRAIN',
  miniature: 'MODE MAQUETTE',
  plinth: 'SOCLE MAQUETTE',
  miniatureFocus: 'ZONE NETTE',
  neon: 'NÉON · HOLO',
  clouds: 'NUAGES',
  cloudDensity: 'DENSITÉ NUAGES',
  cloudSpread: 'ÉTENDUE NUAGES',
  cloudScale: 'GRAINS NUAGES',
  cloudHeight: 'HAUTEUR NUAGES',
  cloudSpeed: 'DÉRIVE NUAGES',
  smoke: 'FUMÉE D’USINE',
  folderSeed: 'GRAINE',
  folderCity: 'VILLE',
  folderAtmos: 'ATMOS',
  folderLife: 'VIE',
  folderView: 'VUE',
  folderPrint: 'PRINT',
  folderGpu: 'GPU · LOURD',
  gpuWarnTitle: 'LUMIÈRE STUDIO',
  gpuWarnBody: 'Occlusion de contact et lumières néon. Beaucoup plus lourd pour le GPU — le framerate peut chuter.',
  gpuWarnOk: 'ACTIVER',
  gpuWarnNo: 'ANNULER',
  storm: 'ORAGE NOCTURNE',
  rain: 'PLUIE',
  wetSurfaces: 'SURFACES MOUILLÉES',
  interiors: 'INTÉRIEURS VITRÉS',
  fps: 'COMPTEUR FPS',
  quality: 'QUALITÉ',
  qualityOpts: { Auto: 'auto', 'Très léger': 'very-low', Léger: 'low', Standard: 'standard' },
  sound: 'AMBIANCE SONORE',
  shell: 'COQUE SILO',
  viewPreset: 'VUE',
  draw: '▶ DESSINER',
  fit: '⤢ CADRER',
  savePng: 'SAUVER PNG',
  recWebm: 'REC WEBM · 8S',
  recording: 'ENREGISTREMENT…',
  cinema: 'VISITE CINÉMA',
  cinemaNa: 'CINÉMA N/D',
  multiview: 'MULTI-VUES · 4×',
  copyLink: 'COPIER LE LIEN',
  copied: 'LIEN COPIÉ',
  copyFailed: 'COPIE ÉCHOUÉE',
  surveillance: 'SURVEILLANCE',
  shortcuts: '? RACCOURCIS',
  drawing: 'DESSIN…',
  webglUnavailable: 'WEBGL INDISPONIBLE',
  webglLost: 'CONTEXTE WEBGL PERDU — RECHARGER',
  styles: {
    AUTO: 'auto',
    'TOUR MODERNE': 'tower',
    ZIGGURAT: 'ziggurat',
    GÉODÉSIQUE: 'dome',
    TREILLIS: 'lattice',
    HYPERBOLOÏDE: 'hyperboloid',
    TEMPLE: 'temple',
    'ARC COLOSSAL': 'arch',
    'UNITÉ HAB': 'unite',
    'COQUE MINCE': 'shell',
    VOÛTE: 'vault',
    'TOILE TENDUE': 'tensile',
    'GRAND TOIT': 'bigroof',
    'PLUG-IN': 'plugin'
  },
  massings: {
    AUTO: 'auto',
    SIMPLE: 'single',
    JUMEAU: 'twin',
    ÉPINE: 'spine',
    COUR: 'courtyard',
    PONT: 'bridge',
    DISPERSION: 'scatter',
    'PODIUM+TOUR': 'podium',
    GREFFE: 'graft',
    TOTEM: 'totem'
  },
  rails: { AUCUN: 'none', 'MONORAIL EN BOUCLE': 'loop' },
  terrains: {
    TERRASSES: 'terraces',
    MESAS: 'mesas',
    'CRÊTE / VALLÉE': 'ridge',
    BASSIN: 'basin'
  },
  topologies: {
    'GRILLE · CLASSIQUE': 'grid',
    'CITADELLE RADIALE': 'radial',
    'ARCOLOGIE · STRATES': 'arcology',
    'ARCHIPEL · VIADUCS': 'archipelago'
  },
  sectors: { AUTO: 'auto', CIVIQUE: 'civic', INDUSTRIE: 'industry', ANTIQUE: 'antique' },
  densities: { MINIMALE: 'minimal', MODÉRÉE: 'moderate', DENSE: 'many' },
  details: { MINIMAL: 'minimal', MODÉRÉ: 'moderate', DÉTAILLÉ: 'detailed' },
  wireframes: { OFF: 'off', ARÊTES: 'edges', 'ENCRE · LIGNES CACHÉES': 'ink' },
  skies: { JOUR: 'day', NUIT: 'night', CYCLE: 'cycle', HORLOGE: 'clock' },
  lightings: { CLASSIQUE: 'classic', 'STUDIO · GPU': 'studio' },
  prints: { OFF: 'off', ENCRE: 'ink', TRAME: 'halftone', CHALEUR: 'heat', CRT: 'crt' },
  seasons: { PRINTEMPS: 'spring', ÉTÉ: 'summer', AUTOMNE: 'autumn', HIVER: 'winter' },
  looks: { AUCUNE: 'none', TYRELL: 'tyrell', ENCRE: 'ink', SILO: 'silo', INDUSTRIE: 'industry' },
  scenes: {
    '·': '',
    'NUIT TYRELL': 'tyrell',
    'ENCRE PAPIER': 'ink',
    'COQUE SILO': 'silo',
    'INDUSTRIE CRÉPUSCULE': 'industry',
    PONTS: 'bridges',
    FORUM: 'forum',
    BASSIN: 'basin',
    'PORT CRÉPUSCULE': 'dusk',
    'CITADELLE RADIALE': 'citadel',
    'ARCOLOGIE KOWLOON': 'arcology',
    'ARCHIPEL VIADUCS': 'archipelago',
    'Paris · Île de la Cité': 'paris',
    'Amsterdam · Ceinture de canaux': 'amsterdam'
  },
  rotations: {
    'TOUJOURS': 'always',
    'REPRISE 6S': 'resume6',
    'REPRISE 20S': 'resume20',
    ARRÊTÉE: 'stopped'
  },
  speeds: { LENTE: 'slow', DÉRIVE: 'drift', VIVE: 'brisk' },
  views: {
    'iso-se': 'ISO · SE',
    'iso-sw': 'ISO · SO',
    'iso-nw': 'ISO · NO',
    'iso-ne': 'ISO · NE',
    top: 'PLAN · DESSUS',
    horizon: 'HORIZON'
  },
  langs: { EN: 'en', FR: 'fr' },
  shortcutsHtml: [
    '<div><b>N</b>NOUVELLE GRAINE</div>',
    '<div><b>← →</b>HISTORIQUE</div>',
    '<div><b>1–6</b>VUES</div>',
    '<div><b>F</b>CADRER</div>',
    '<div><b>R</b>RÉINITIALISER</div>',
    '<div><b>C</b>VISITE CINÉMA</div>',
    '<div><b>M</b>MULTI-VUES</div>',
    '<div><b>S</b>SURVEILLANCE</div>',
    '<div><b>V</b>MARCHER</div>',
    '<div><b>G</b>ATLAS</div>',
    '<div><b>B</b>CHANTIER ANIMÉ</div>',
    '<div><b>T</b>CHRONOLOGIE 1850 → 2150</div>',
    '<div><b>E</b>SCULPTER LA VILLE</div>',
    '<div><b>CLIC</b>FICHE BÂTIMENT</div>',
    '<div><b>H</b>AIDE</div>'
  ].join(''),
  survTag: '<i></i>SURVEILLANCE · CAM 01',
  minimapWater: 'EAU',
  minimapRoad: 'ROUTE',
  minimapRail: 'RAIL',
  minimapMetro: 'MÉTRO',
  minimapTrain: 'TRAIN',
  minimapClick: 'CLIC QUARTIER',
  plateBrand: 'SILO',
  folderExplore: 'EXPLORER',
  folderWorks: 'CRÉER',
  walk: 'MARCHER EN VILLE',
  walkHint: 'ZQSD / FLÈCHES · GLISSER POUR REGARDER · MAJ COURIR · ÉCHAP SORTIR',
  followK: 'SUIVRE',
  followNext: '▶ SUJET SUIVANT',
  construct: '▶ CHANTIER ANIMÉ',
  recConstruct: 'FILMER LE CHANTIER',
  folderTime: 'CHRONOLOGIE',
  eraOn: 'CHRONOLOGIE 1850–2150',
  eraYear: 'ANNÉE',
  eraSweep: '▶ DÉFILER 1850 → 2150',
  eraStop: '■ ARRÊTER',
  recEra: 'FILMER LA CHRONOLOGIE',
  eraPeriods: {
    founding: 'FONDATION', industrial: 'ÂGE INDUSTRIEL', interwar: 'ENTRE-DEUX-GUERRES', modern: 'MODERNISME',
    postmodern: 'POSTMODERNE', glass: 'ÂGE DU VERRE', arcology: 'ARCOLOGIES', climate: 'MONTÉE DES EAUX', silo: 'LE SILO'
  },
  derive: '⟳ DÉRIVER L’ARCHITECTURE',
  variant: 'VARIANTE',
  event: 'ÉVÉNEMENT',
  atlasSave: '+ GARDER DANS L’ATLAS',
  atlasOpen: 'OUVRIR L’ATLAS',
  atlasTitle: 'ATLAS',
  atlasEmpty: 'Aucune ville gardée pour le moment.',
  atlasRemove: 'Retirer',
  atlasSaved: 'GARDÉE',
  atlasFull: 'ATLAS PLEIN OU STOCKAGE BLOQUÉ',
  close: 'Fermer',
  poster: 'AFFICHE A3',
  exportGlb: 'EXPORTER GLB',
  exportStl: 'EXPORTER STL',
  exportSvg: 'EXPORTER SVG · VUE',
  working: 'EN COURS…',
  failed: 'ÉCHEC',
  posterPlan: 'PLAN',
  posterSection: 'COUPE O–E',
  posterLegend: 'LÉGENDE',
  posterFigures: 'CHIFFRES',
  statBuildings: 'BÂTIMENTS',
  statTallest: 'POINT HAUT',
  statBridges: 'PONTS',
  statMarkets: 'MARCHÉS',
  statDistricts: 'QUARTIERS',
  statMetro: 'NIVEAUX MÉTRO',
  cardDistrict: 'QUARTIER',
  cardStyle: 'STYLE',
  cardHeight: 'HAUTEUR',
  cardFloors: 'ÉTAGES',
  cardYear: 'ANNÉE',
  cardPeople: 'OCCUPANTS',
  cardCycleStyle: '↻ STYLE',
  cardGrow: '+2 ÉT.',
  cardShrink: '-2 ÉT.',
  cardLandmark: '★ MONUMENT',
  cardDemolish: '♣ PARC',
  cardReset: '↺ RÀZ',
  sculpt: 'SCULPTER LA VILLE',
  sculptClear: 'EFFACER',
  sculptUndo: '↶ ANNULER',
  sculptRedo: '↷ RÉTABLIR',
  sculptTools: {
    inspect: 'INSPECTER',
    raise: '▲ ÉLEVER',
    lower: '▼ CANAL',
    road: '═ ROUTE',
    downtown: '■ CENTRE',
    industry: '⚙ INDUS.',
    park: '♣ PARC'
  },
  follows: { AUCUN: 'none', PIÉTON: 'ped', VOITURE: 'car', BARGE: 'barge', DRONE: 'drone', TRAIN: 'train' },
  events: { AUCUN: 'none', 'AUTO · HEURE + SAISON': 'auto', 'FEUX D’ARTIFICE': 'fireworks', 'JOUR DE MARCHÉ': 'market', BROUILLARD: 'fog', 'PANNE DE COURANT': 'blackout', CRUE: 'flood' },
  districtNames: { CENTRE: 'downtown', MIXTE: 'mid', FAUBOURG: 'low', INDUSTRIE: 'industry' }
};

export const STRINGS: Record<Lang, Copy> = { en: EN, fr: FR };

let active: Lang = 'en';

export function browserLang(): Lang {
  const nav = (typeof navigator !== 'undefined' ? navigator.language : 'en').toLowerCase();
  return nav.startsWith('fr') ? 'fr' : 'en';
}

export function t(): Copy {
  return STRINGS[active];
}

export function setActiveLang(lang: Lang): void {
  active = lang;
  applyChrome(lang);
}

/** Met à jour html lang, raccourcis, tag surveillance et libellés multi-vues. */
export function applyChrome(lang: Lang): void {
  active = lang;
  const t = STRINGS[lang];
  document.documentElement.lang = lang;
  const shortcuts = document.getElementById('shortcuts');
  if (shortcuts) shortcuts.innerHTML = t.shortcutsHtml;
  const surv = document.getElementById('surv-tag');
  if (surv) surv.innerHTML = t.survTag;
  document.querySelectorAll<HTMLSpanElement>('#mv-labels span').forEach((sp) => {
    const key = sp.dataset.view;
    if (key && t.views[key]) sp.textContent = t.views[key];
  });
  const legend: Record<string, string> = {
    water: t.minimapWater,
    road: t.minimapRoad,
    rail: t.minimapRail,
    metro: t.minimapMetro,
    train: t.minimapTrain
  };
  const warnTitle = document.getElementById('gpu-warn-title');
  if (warnTitle) warnTitle.textContent = t.gpuWarnTitle;
  const warnBody = document.getElementById('gpu-warn-body');
  if (warnBody) warnBody.textContent = t.gpuWarnBody;
  const warnOk = document.getElementById('gpu-warn-ok');
  if (warnOk) warnOk.textContent = t.gpuWarnOk;
  const warnNo = document.getElementById('gpu-warn-no');
  if (warnNo) warnNo.textContent = t.gpuWarnNo;
  document.body.classList.toggle(
    'compact',
    window.matchMedia('(max-width: 700px)').matches
  );
  const hint = document.getElementById('walk-hint');
  if (hint) hint.textContent = t.walkHint;
  const mini = document.getElementById('minimap-wrap');
  if (mini) mini.setAttribute('aria-label', t.minimapClick);
  document.querySelectorAll<HTMLElement>('#minimap-legend [data-leg]').forEach((el) => {
    const key = el.dataset.leg ?? '';
    const span = el.querySelector('span');
    if (span && legend[key]) span.textContent = legend[key];
  });
}
