/** Dock Studio principal. Le pupitre lil-gui reste disponible derrière le mode Expert. */
import type { AppState } from '../core/state';
import { randomSeedString } from '../core/rng';
import { PALETTES } from '../render/palettes';
import type { PaletteId, SectionMode, StyleMode, TopologyMode } from '../types';
import type { ViewPreset } from '../render/sceneSetup';
import { selectSection, type GUIHandlers } from './controls';
import { SECTION_MAX, SECTION_MIN } from '../types';
import { mapLabel } from './identityPlate';
import { t } from './i18n';
import { SCENES } from './gallery';
import { applyIntentPatch, setupCommandPalette } from './commandPalette';
import type { IntentResult, StudioCommand } from './commandPalette';
import { decodeCameraPath, encodeCameraPath, syncUrl, type CameraPath, type CamView } from './url';
import { getQuery } from './host';
import { importGeoJSON } from '../world/osmImport';
import { IMMERSION_LABELS } from './drone';
import type { ImmersiveView } from './drone';
import { webmSupported } from './exportWebm';
import { setupPostcardDialog } from './postcardDialog';

type TabId = 'explore' | 'compose' | 'time' | 'camera' | 'draws';

const DOCK_ICONS: Record<TabId, string> = {
  explore: '<path d="m2 4 5-2 6 2 5-2v12l-5 2-6-2-5 2zM7 2v12m6-10v12"/>',
  compose: '<path d="m10 2 8 4-8 4-8-4zm-8 8 8 4 8-4M2 14l8 4 8-4"/>',
  time: '<circle cx="10" cy="10" r="7.5"/><path d="M10 5.5V10l3 2"/>',
  camera: '<path d="M2.5 6V3.5H6m8 0h3.5V6m0 8v2.5H14m-8 0H2.5V14"/><circle cx="10" cy="10" r="3"/>',
  draws: '<path d="M5 6V2.5h11.5V14H13m0 3.5H2.5V6H13zM5 13l2.5-2.5L10 13"/>'
};

interface StudioHudOptions {
  view(): CamView | null;
  play(path: CameraPath): void;
  seek(path: CameraPath, seconds: number): void;
  stop(): void;
  playing(): boolean;
  position(): number;
  report(): string;
  capture(): string;
  posterPreview(): void;
  postcard(path: CameraPath, signal: AbortSignal): Promise<void>;
  immersive(mode: ImmersiveView): boolean;
}

interface StudioCopy {
  tabs: Record<TabId, string>;
  expert: string;
  commands: string;
  topology: string;
  palette: string;
  moods: string;
  sky: string;
  year: string;
  camera: string;
  variants: string;
  compare: string;
  closeCompare: string;
  newDraw: string;
  derive: string;
  current: string;
  previous: string;
  next: string;
  present: string;
  exports: string;
  fit: string;
  reset: string;
  timeline: string;
}

const COPY: Record<'fr' | 'en', StudioCopy> = {
  fr: {
    tabs: { explore: 'Explorer', compose: 'Composer', time: 'Temps', camera: 'Caméra', draws: 'Tirages' },
    expert: 'Expert', commands: 'Commandes', topology: 'Topologies', palette: 'Palettes', moods: 'Ambiances',
    sky: 'Lumière', year: 'Chronologie', camera: 'Points de vue', variants: 'Variantes', compare: 'Comparer A/B',
    closeCompare: 'Fermer la comparaison', newDraw: 'Nouvelle ville', derive: 'Dériver', current: 'Variante',
    previous: 'Précédente', next: 'Suivante', present: 'Ville complète', exports: 'Sorties', fit: 'Cadrer',
    reset: 'Réinitialiser', timeline: 'Défiler 1850–2150'
  },
  en: {
    tabs: { explore: 'Explore', compose: 'Compose', time: 'Time', camera: 'Camera', draws: 'Draws' },
    expert: 'Expert', commands: 'Commands', topology: 'Topologies', palette: 'Palettes', moods: 'Moods',
    sky: 'Light', year: 'Timeline', camera: 'Viewpoints', variants: 'Variants', compare: 'Compare A/B',
    closeCompare: 'Close comparison', newDraw: 'New city', derive: 'Derive', current: 'Variant',
    previous: 'Previous', next: 'Next', present: 'Complete city', exports: 'Outputs', fit: 'Fit',
    reset: 'Reset', timeline: 'Sweep 1850–2150'
  }
};

const TOPOLOGY_LABELS: Record<'fr' | 'en', Record<TopologyMode, string>> = {
  fr: { grid: 'Trame', radial: 'Citadelle', arcology: 'Arcologie', archipelago: 'Archipel' },
  en: { grid: 'Grid', radial: 'Citadel', arcology: 'Arcology', archipelago: 'Archipelago' }
};

const LOOK_LABELS = {
  fr: { none: 'Brut', tyrell: 'Tyrell', ink: 'Encre', silo: 'Silo', industry: 'Industrie' },
  en: { none: 'Raw', tyrell: 'Tyrell', ink: 'Ink', silo: 'Silo', industry: 'Industry' }
} as const;

const STYLE_IDS: StyleMode[] = [
  'auto', 'tower', 'ziggurat', 'dome', 'lattice', 'hyperboloid', 'temple', 'arch', 'unite',
  'shell', 'vault', 'tensile', 'bigroof', 'plugin'
];

const VIEWS: ViewPreset[] = ['iso-se', 'iso-sw', 'iso-nw', 'iso-ne', 'top', 'horizon'];
const IMMERSIVE_KEYWORDS: Record<ImmersiveView, string> = {
  drone: 'drone fpv flight vol',
  train: 'train cabin cabine monorail',
  barge: 'barge cabin cabine boat bateau'
};
const CITY_EVENTS = {
  fr: { none: 'Aucun', auto: 'Auto', market: 'Jour de marché', flood: 'Crue', blackout: 'Panne de courant' },
  en: { none: 'None', auto: 'Auto', market: 'Market day', flood: 'Flood', blackout: 'Blackout' }
} as const;
type StudioEvent = keyof typeof CITY_EVENTS.en;
const VIEW_LABELS: Record<'fr' | 'en', Record<ViewPreset, string>> = {
  fr: { 'iso-se': 'Iso SE', 'iso-sw': 'Iso SO', 'iso-nw': 'Iso NO', 'iso-ne': 'Iso NE', top: 'Plan', horizon: 'Horizon' },
  en: { 'iso-se': 'Iso SE', 'iso-sw': 'Iso SW', 'iso-nw': 'Iso NW', 'iso-ne': 'Iso NE', top: 'Plan', horizon: 'Horizon' }
};

let hudAbort: AbortController | null = null;
let currentRefresh = (): void => undefined;

export const studioHudBridge = {
  refresh(): void {
    currentRefresh();
  }
};

function button(label: string, attrs = ''): string {
  return `<button type="button" ${attrs}><span>${label}</span></button>`;
}

export function setupStudioHud(
  root: HTMLElement,
  commandRoot: HTMLElement,
  compareRoot: HTMLElement,
  state: AppState,
  h: GUIHandlers,
  options: StudioHudOptions
): void {
  hudAbort?.abort();
  hudAbort = new AbortController();
  const signal = hudAbort.signal;
  const lang = state.lang;
  const copy = COPY[lang];
  const fr = lang === 'fr';
  const sectionName = fr ? 'Coupe 3D' : '3D section';
  const posterName = fr ? 'Atelier A3' : 'A3 print studio';
  const postcardName = fr ? 'Carte postale vidéo' : 'Video postcard';
  const openPostcard = setupPostcardDialog(lang, postcardName, options.postcard, signal);
  const immersiveLabels = IMMERSION_LABELS[lang];
  const immersiveViews: ImmersiveView[] = ['drone', 'train', 'barge'];
  const soundLabel = lang === 'fr' ? 'Audio 3D' : 'Spatial audio';
  const eventLabels = CITY_EVENTS[lang];
  const cityEvents = Object.keys(eventLabels) as StudioEvent[];
  let tab: TabId | null = null;

  const enterImmersion = (mode: ImmersiveView): void => {
    if (!options.immersive(mode)) return;
    tab = null;
    render();
  };
  const toggleSound = (): void => {
    state.sound = !state.sound;
    h.soundChanged(state.sound);
    render();
    root.querySelector<HTMLButtonElement>('[data-action="sound"]')?.focus();
  };
  const setEvent = (event: StudioEvent): void => {
    state.event = event;
    h.eventChanged();
    root.querySelector<HTMLButtonElement>(`[data-city-event="${event}"]`)?.focus();
  };

  if (new URLSearchParams(getQuery()).has('debug')) document.body.classList.add('expert');

  const applySimple = (fn: () => void): void => {
    fn();
    render();
  };

  const setTopology = (value: TopologyMode): void => applySimple(() => {
    if (state.topology === value && !state.map) return;
    state.map = '';
    state.topology = value;
    h.regenerate();
  });
  const setPalette = (value: PaletteId): void => applySimple(() => {
    state.palette = value;
    state.look = 'none';
    h.paletteChanged();
  });
  const setLook = (value: AppState['look']): void => applySimple(() => {
    state.look = value;
    h.lookChanged();
  });
  const setCut = (mode: SectionMode): void => {
    selectSection(state, mode);
    h.sectionChanged();
    root.querySelector<HTMLButtonElement>(`[data-section-mode="${mode}"]`)?.focus();
  };
  const setView = (value: ViewPreset): void => applySimple(() => h.presetChanged(value));
  const setVariant = (value: number): void => applySimple(() => {
    const next = Math.max(0, Math.min(999, value));
    if (next === state.variant) return;
    state.variant = next;
    h.regenerate();
  });

  const closeComparison = (): void => {
    compareRoot.classList.remove('open');
    compareRoot.setAttribute('aria-hidden', 'true');
    const image = compareRoot.querySelector<HTMLImageElement>('img');
    if (image) image.removeAttribute('src');
  };

  const compare = (): void => {
    closeComparison();
    const variantA = state.variant;
    const variantB = (variantA + 1) % 1000;
    const imageUrl = options.capture();
    compareRoot.innerHTML = `
      <div class="compare-live" aria-hidden="true"></div>
      <div class="compare-line" aria-hidden="true"><i></i></div>
      <div class="compare-label compare-a">A · ${variantA}</div>
      <div class="compare-label compare-b">B · ${variantB}</div>
      <label class="compare-control">
        <span>${copy.compare}</span>
        <input type="range" min="0" max="100" value="50" aria-label="${copy.compare}" />
      </label>
      <button type="button" class="compare-close" aria-label="${copy.closeCompare}">×</button>`;
    const image = document.createElement('img');
    image.alt = lang === 'fr' ? `Variante A · ${variantA}` : `Variant A · ${variantA}`;
    image.src = imageUrl;
    compareRoot.querySelector('.compare-live')?.after(image);
    const slider = compareRoot.querySelector<HTMLInputElement>('input');
    const line = compareRoot.querySelector<HTMLElement>('.compare-line');
    if (!slider || !line) return;
    const update = (): void => {
      const value = Number(slider.value);
      image.style.clipPath = `inset(0 ${100 - value}% 0 0)`;
      line.style.left = `${value}%`;
    };
    slider.addEventListener('input', update, { signal });
    compareRoot.querySelector('.compare-close')?.addEventListener('click', closeComparison, { signal });
    update();
    compareRoot.classList.add('open');
    compareRoot.setAttribute('aria-hidden', 'false');
    setVariant(variantB);
  };

  const toggleExpert = (): void => {
    document.body.classList.toggle('expert');
    render();
  };

  const commands: StudioCommand[] = [
    { id: 'new-city', label: copy.newDraw, group: copy.tabs.draws, keywords: 'new seed nouvelle graine', run: () => {
      state.seed = randomSeedString(); state.variant = 0; state.edits = ''; h.regenerate();
    } },
    { id: 'derive', label: copy.derive, group: copy.tabs.draws, keywords: 'variant variante', run: () => setVariant((state.variant + 1) % 1000) },
    { id: 'compare', label: copy.compare, group: copy.tabs.draws, keywords: 'curtain rideau before after', run: compare },
    { id: 'fit', label: copy.fit, group: copy.tabs.camera, keywords: 'frame cadrer', run: h.fit },
    { id: 'reset-view', label: copy.reset, group: copy.tabs.camera, keywords: 'camera caméra', run: h.resetView },
    { id: 'spatial-audio', label: soundLabel, group: copy.tabs.camera, keywords: 'sound son audio hrtf', run: toggleSound },
    ...immersiveViews.map((mode) => ({
      id: `immersive-${mode}`, label: immersiveLabels[mode], group: copy.tabs.camera,
      keywords: IMMERSIVE_KEYWORDS[mode],
      aliases: [IMMERSION_LABELS.fr[mode], IMMERSION_LABELS.en[mode]],
      run: () => enterImmersion(mode)
    })),
    ...cityEvents.map((event) => ({
      id: `city-event-${event}`, label: eventLabels[event], group: copy.tabs.time,
      keywords: 'event événement',
      aliases: [CITY_EVENTS.fr[event], CITY_EVENTS.en[event]],
      run: () => setEvent(event)
    })),
    { id: 'timeline', label: copy.timeline, group: copy.tabs.time, keywords: 'era chronologie history', run: () => h.eraSweep(false) },
    { id: 'rain', label: lang === 'fr' ? 'Activer / couper la pluie' : 'Toggle rain', group: copy.tabs.time, keywords: 'rain pluie', run: () => {
      state.rain = !state.rain; h.rainChanged(state.rain); render();
    } },
    { id: 'atlas', label: lang === 'fr' ? 'Ouvrir l’Atlas' : 'Open Atlas', group: copy.tabs.draws, keywords: 'gallery galerie', run: h.atlasToggle },
    { id: 'save-atlas', label: lang === 'fr' ? 'Enregistrer dans l’Atlas' : 'Save to Atlas', group: copy.tabs.draws, run: () => { h.atlasSave(); } },
    { id: 'section', label: sectionName, group: copy.tabs.compose, keywords: 'cut coupe trancher section', run: () => {
      tab = 'compose';
      setCut(state.section === 'off' ? 'cut-x' : state.section);
    } },
    { id: 'poster', label: posterName, group: copy.exports, keywords: 'print poster affiche aperçu preview a3', run: () => queueMicrotask(options.posterPreview) },
    { id: 'png', label: 'PNG', group: copy.exports, keywords: 'export image', run: h.savePNG },
    { id: 'svg', label: 'SVG', group: copy.exports, keywords: 'export vectoriel vector', run: () => { void h.exportSvg(); } },
    { id: 'glb', label: 'GLB', group: copy.exports, keywords: 'export 3d', run: () => { void h.export3d('glb'); } },
    { id: 'stl', label: 'STL', group: copy.exports, keywords: 'export 3d print', run: () => { void h.export3d('stl'); } },
    { id: 'expert', label: `${copy.expert} · lil-gui`, group: 'Studio', keywords: 'advanced avance pupitre', run: toggleExpert },
    ...Object.keys(TOPOLOGY_LABELS[lang]).map((value) => ({
      id: `topology-${value}`, label: TOPOLOGY_LABELS[lang][value as TopologyMode], group: copy.topology,
      keywords: `topology topologie ${value}`, run: () => setTopology(value as TopologyMode)
    })),
    ...(Object.keys(PALETTES) as PaletteId[]).map((value) => ({
      id: `palette-${value}`, label: PALETTES[value].name, group: copy.palette,
      keywords: `palette color couleur ${value}`, run: () => setPalette(value)
    })),
    ...Object.entries(LOOK_LABELS[lang]).map(([value, label]) => ({
      id: `look-${value}`, label, group: copy.moods, keywords: `look ambiance mood ${value}`,
      run: () => setLook(value as AppState['look'])
    })),
    ...STYLE_IDS.map((value) => ({
      id: `style-${value}`, label: value, group: lang === 'fr' ? 'Styles' : 'Styles',
      keywords: `architecture ${value}`, run: () => { state.style = value; h.regenerate(); }
    })),
    ...SCENES.map((scene) => ({
      id: `scene-${scene.id}`, label: mapLabel(t().scenes, scene.id), group: lang === 'fr' ? 'Scènes' : 'Scenes',
      keywords: `scene scène ${scene.look} ${scene.topology ?? ''}`, run: () => h.sceneChanged(scene.id)
    })),
    ...VIEWS.map((view) => ({
      id: `view-${view}`, label: VIEW_LABELS[lang][view], group: copy.camera,
      keywords: `camera caméra view vue ${view}`, run: () => setView(view)
    }))
  ];

  const palette = setupCommandPalette(commandRoot, {
    lang,
    commands,
    applyIntent(result: IntentResult): void {
      const requestedLook = result.patch.look;
      if (requestedLook !== undefined) {
        state.look = requestedLook;
        h.lookChanged();
      }
      if (!applyIntentPatch(state, result)) return;
      if (result.patch.look) {
        h.lookChanged();
        return;
      }
      if (result.needsRegeneration) h.regenerate();
      else {
        if (result.patch.palette) h.paletteChanged();
        if (result.patch.sky || result.patch.hour !== undefined) h.skyChanged();
        if (result.patch.rain !== undefined) h.rainChanged(state.rain);
        if (result.patch.print) h.printChanged();
        if (result.patch.wireframe) h.wireframeChanged();
        if (result.patch.neon !== undefined) h.neonChanged(state.neon);
        if (result.patch.paper !== undefined) h.paperChanged(state.paper);
      }
      render();
    }
  });

  const renderExplore = (): string => `
    <h2>${copy.topology}</h2>
    <div class="studio-thumbs topology-thumbs">
      ${(Object.keys(TOPOLOGY_LABELS[lang]) as TopologyMode[]).map((value) => `
        <button type="button" class="studio-thumb topology-thumb topology-${value} ${!state.map && state.topology === value ? 'selected' : ''}"
          data-topology="${value}" aria-pressed="${!state.map && state.topology === value}">
          <i aria-hidden="true"></i><span>${TOPOLOGY_LABELS[lang][value]}</span>
        </button>`).join('')}
    </div>
    <h2>${lang === 'fr' ? 'Taille de la grille' : 'Grid size'}</h2>
    <div class="studio-segments">
      ${([44, 64, 88] as const).map(size => button(`${size} × ${size}`, `data-size="${size}" aria-pressed="${state.gridSize === size}" ${state.map ? 'disabled' : ''}`)).join('')}
    </div>
    <label class="studio-field">${fr ? 'Scènes de la galerie' : 'Gallery scenes'}
      <select data-gallery>
        <option value="">${fr ? 'Choisir une scène…' : 'Choose a scene…'}</option>
        ${SCENES.map(scene => `<option value="${scene.id}">${mapLabel(t().scenes, scene.id)}</option>`).join('')}
      </select>
    </label>
    <h2>${lang === 'fr' ? 'Carte réelle' : 'Real map'}</h2>
    <div class="studio-actions">
      ${button(lang === 'fr' ? 'Importer un GeoJSON' : 'Import GeoJSON', 'data-action="import-map"')}
      <input type="file" hidden data-map-file accept=".geojson,.json,application/geo+json,application/json">
      ${state.map ? button(lang === 'fr' ? 'Retirer la carte' : 'Remove map', 'data-action="remove-map"') : ''}
    </div>
    <output data-map-status role="status"></output>
    <div class="studio-actions">
      ${button(lang === 'fr' ? 'Marche' : 'Walk', 'data-action="walk"')}
      ${button(lang === 'fr' ? 'Sculpter' : 'Sculpt', 'data-action="sculpt"')}
      ${button(lang === 'fr' ? 'Atlas' : 'Atlas', 'data-action="atlas"')}
    </div>`;

  const renderCompose = (): string => `
    <h2>${sectionName}</h2>
    <div class="studio-segments">
      ${([
        ['off', fr ? 'Entière' : 'Whole'],
        ['cut-x', fr ? 'Verticale X' : 'Vertical X'],
        ['cut-z', fr ? 'Verticale Z' : 'Vertical Z'],
        ['cut-y', fr ? 'Horizontale' : 'Horizontal']
      ] as const).map(([mode, label]) => button(label, `data-section-mode="${mode}" aria-pressed="${state.section === mode}"`)).join('')}
    </div>
    ${state.section === 'off' ? '' : `
      <div class="studio-cut">
        <label for="studio-cut-offset">${fr ? 'Position du plan' : 'Plane position'} <output aria-hidden="true" data-cut-value>${state.sectionOffset}</output>
          <input id="studio-cut-offset" type="range" data-cut-offset min="${SECTION_MIN}" max="${SECTION_MAX}" step="0.1" value="${state.sectionOffset}">
        </label>
        ${button(fr ? 'Inverser' : 'Reverse', `data-action="cut-flip" aria-pressed="${state.sectionFlip}"`)}
      </div>`}
    <h2>${copy.palette}</h2>
    <div class="studio-thumbs palette-thumbs">
      ${(Object.keys(PALETTES) as PaletteId[]).map((value) => {
        const p = PALETTES[value];
        return `<button type="button" class="studio-thumb palette-thumb ${state.palette === value ? 'selected' : ''}"
          style="--swatch-a:${p.ground};--swatch-b:${p.primary};--swatch-c:${p.accent};--swatch-d:${p.water}"
          data-palette="${value}" aria-pressed="${state.palette === value}">
          <i aria-hidden="true"><b></b><b></b><b></b><b></b></i><span>${p.name.replace(/^(RDS|CHEROKEE|CLIMATRON) /, '')}</span>
        </button>`;
      }).join('')}
    </div>
    <h2>${copy.moods}</h2>
    <div class="studio-thumbs look-thumbs">
      ${Object.entries(LOOK_LABELS[lang]).map(([value, label]) => `
        <button type="button" class="studio-thumb look-thumb look-${value} ${state.look === value ? 'selected' : ''}"
          data-look="${value}" aria-pressed="${state.look === value}">
          <i aria-hidden="true"></i><span>${label}</span>
        </button>`).join('')}
    </div>
    <div class="studio-actions">
      ${button(lang === 'fr' ? 'Socle maquette' : 'Model base', `data-action="plinth" aria-pressed="${state.plinth}"`)}
    </div>`;

  const renderTime = (): string => `
    <h2>${copy.sky}</h2>
    <div class="studio-segments">
      ${button(lang === 'fr' ? 'Jour' : 'Day', `data-sky="day" aria-pressed="${state.sky === 'day'}"`)}
      ${button(lang === 'fr' ? 'Nuit' : 'Night', `data-sky="night" aria-pressed="${state.sky === 'night'}"`)}
      ${button(lang === 'fr' ? 'Cycle' : 'Cycle', `data-sky="cycle" aria-pressed="${state.sky === 'cycle'}"`)}
      ${button(lang === 'fr' ? 'Pluie' : 'Rain', `data-action="rain" aria-pressed="${state.rain}"`)}
    </div>
    <h2>${copy.year}</h2>
    <div class="studio-range">
      <button type="button" data-era="0" aria-pressed="${state.era === 0}">${copy.present}</button>
      <label><span>${state.era > 0 ? state.era : 2025}</span><input type="range" min="1850" max="2150" step="1" value="${state.era > 0 ? state.era : 2025}" /></label>
      <button type="button" data-action="era-sweep">${copy.timeline}</button>
    </div>
    <h2>${lang === 'fr' ? 'Événements' : 'City events'}</h2>
    <div class="studio-segments">
      ${cityEvents.map((event) => button(eventLabels[event], `data-city-event="${event}" aria-pressed="${state.event === event}"`)).join('')}
    </div>`;


  function pathPanel(): string {
    const path = decodeCameraPath(state.cameraPath);
    const active = options.playing();
    return `<h2 data-path-playback>${fr ? 'Parcours caméra' : 'Camera path'}</h2>
      <div class="studio-segments">
        ${[0,1,2].map(i => button(`${path.views[i] ? (fr ? 'Remplacer' : 'Replace') : (fr ? 'Enregistrer' : 'Record')} ${i+1}`,
          `data-keyframe="${i}" ${active || i > path.views.length || !options.view() ? 'disabled' : ''}`)).join('')}
      </div>
      <div class="studio-actions">
        <label>${fr ? 'Durée (s)' : 'Duration (s)'} <input type="number" data-duration min="2" max="120" value="${path.duration}" ${active ? 'disabled' : ''}></label>
        ${button(active ? (fr ? 'Arrêter' : 'Stop') : (fr ? 'Lire' : 'Play'), `data-action="path-play" ${path.views.length < 2 || !options.view() ? 'disabled' : ''}`)}
        ${button(fr ? 'Effacer' : 'Clear', 'data-action="path-clear"')}
      </div>
      ${path.views.length > 1 ? `<label class="studio-range">Position <output data-path-time>${Math.min(options.position(), path.duration)} s</output>
        <input type="range" data-path-seek min="0" max="${path.duration}" step="0.1" value="${Math.min(options.position(), path.duration)}" ${active ? 'disabled' : ''}></label>` : ''}
      <output data-path-report>${options.report()}</output>`;
  }
  const renderCamera = (): string => `
    ${pathPanel()}
    <h2>${copy.camera}</h2>
    <div class="camera-grid">
      ${VIEWS.map((view) => button(VIEW_LABELS[lang][view], `data-view="${view}"`)).join('')}
    </div>
    <h2>${lang === 'fr' ? 'Immersion' : 'Immersive views'}</h2>
    <div class="studio-segments">
      ${immersiveViews.map((mode) => button(immersiveLabels[mode], `data-immersive="${mode}"`)).join('')}
      ${button(soundLabel, `data-action="sound" aria-pressed="${state.sound}"`)}
    </div>
    <div class="studio-actions">
      ${button(copy.fit, 'data-action="fit"')}
      ${button(copy.reset, 'data-action="reset"')}
      ${button(lang === 'fr' ? 'Tour cinéma' : 'Cinema tour', 'data-action="cinema"')}
    </div>`;

  const postcardHint = (): string => {
    if (!webmSupported()) return fr
      ? 'L’export WebM est indisponible sur cet appareil.'
      : 'WebM export is unavailable on this device.';
    if (decodeCameraPath(state.cameraPath).views.length < 2) return fr
      ? 'Enregistrez au moins deux points dans Caméra → Parcours caméra.'
      : 'Record at least two viewpoints in Camera → Camera path.';
    return '';
  };

  const renderDraws = (): string => {
    const hint = postcardHint();
    return `
    <h2>${copy.variants}</h2>
    <div class="variant-row">
      <button type="button" data-variant="${Math.max(0, state.variant - 1)}" aria-label="${copy.previous}">←</button>
      <output><small>${copy.current}</small><strong>${state.variant}</strong></output>
      <button type="button" data-variant="${(state.variant + 1) % 1000}" aria-label="${copy.next}">→</button>
    </div>
    <div class="studio-actions">
      ${button(copy.newDraw, 'data-action="new"')}
      ${button(copy.derive, 'data-action="derive"')}
      ${button(copy.compare, 'data-action="compare" class="primary"')}
    </div>
    <h2>${copy.exports}</h2>
    <div class="studio-segments">
      ${button(posterName, 'data-action="poster"')}
      ${button('PNG', 'data-action="png"')}${button('SVG', 'data-action="svg"')}
      ${button('GLB', 'data-action="glb"')}${button('STL', 'data-action="stl"')}
      ${button(postcardName, `data-action="postcard" ${hint ? 'disabled aria-describedby="postcard-hint"' : ''}`)}
    </div>
    ${hint ? `<p class="studio-postcard-hint" id="postcard-hint">${hint}</p>` : ''}`;
  };

  const panels: Record<TabId, () => string> = {
    explore: renderExplore, compose: renderCompose, time: renderTime, camera: renderCamera, draws: renderDraws
  };

  function render(): void {
    const before = root.querySelector<HTMLElement>('.studio-panel-body');
    const scroll = before?.closest<HTMLElement>('.studio-panel')?.dataset.panel === tab ? before?.scrollTop ?? 0 : 0;
    root.innerHTML = `
      ${tab ? `<section class="studio-panel" id="studio-panel" data-panel="${tab}" aria-label="${copy.tabs[tab]}">
        <div class="studio-panel-head">
          <span>${copy.tabs[tab]}</span>
          <button type="button" data-action="expert" aria-pressed="${document.body.classList.contains('expert')}">${copy.expert}</button>
        </div>
        <div class="studio-panel-body">${panels[tab]()}</div>
      </section>` : ''}
      <nav class="studio-dock" aria-label="Studio">
        ${(Object.keys(copy.tabs) as TabId[]).map((value) => `
          <button type="button" data-tab="${value}" ${tab === value ? 'aria-controls="studio-panel"' : ''} aria-pressed="${tab === value}">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">${DOCK_ICONS[value]}</svg><span>${copy.tabs[value]}</span>
          </button>`).join('')}
        <button type="button" class="command-trigger" data-action="commands" aria-label="${copy.commands}"><span>⌘K</span></button>
      </nav>`;
    if (scroll) root.querySelector('.studio-panel-body')?.scrollTo(0, scroll);
  }

  root.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!target) return;
    const nextTab = target.dataset.tab as TabId | undefined;
    if (nextTab) {
      tab = tab === nextTab ? null : nextTab;
      render();
      root.querySelector<HTMLButtonElement>(`[data-tab="${nextTab}"]`)?.focus();
      return;
    }
    if (target.dataset.size) {
      const size = Number(target.dataset.size);
      if (!state.map && size !== state.gridSize && (size === 44 || size === 64 || size === 88)) {
        state.gridSize = size;
        h.regenerate();
      }
      return;
    }
    if (target.dataset.topology) { setTopology(target.dataset.topology as TopologyMode); return; }
    if (target.dataset.palette) { setPalette(target.dataset.palette as PaletteId); return; }
    if (target.dataset.sky) {
      state.sky = target.dataset.sky as AppState['sky'];
      h.skyChanged();
      render();
      return;
    }
    if (target.dataset.sectionMode) { setCut(target.dataset.sectionMode as SectionMode); return; }
    if (target.dataset.look) { setLook(target.dataset.look as AppState['look']); return; }
    if (target.dataset.view) { setView(target.dataset.view as ViewPreset); return; }
    if (target.dataset.immersive) { enterImmersion(target.dataset.immersive as ImmersiveView); return; }
    if (target.dataset.cityEvent) { setEvent(target.dataset.cityEvent as StudioEvent); return; }
    if (target.dataset.variant) { setVariant(Number(target.dataset.variant)); return; }
    if (target.dataset.era === '0') { state.era = 0; h.eraChanged(true); render(); return; }
    if (target.dataset.keyframe !== undefined) {
      const view = options.view();
      if (!view) return;
      const path = decodeCameraPath(state.cameraPath);
      path.views[Number(target.dataset.keyframe)] = view;
      state.cameraPath = encodeCameraPath(path);
      syncUrl(state);
      render();
      return;
    }
    switch (target.dataset.action) {
      case 'path-play':
        if (options.playing()) options.stop();
        else options.play(decodeCameraPath(state.cameraPath));
        render();
        break;
      case 'path-clear': options.stop(); state.cameraPath = ''; syncUrl(state); render(); break;
      case 'import-map': root.querySelector<HTMLInputElement>('[data-map-file]')?.click(); break;
      case 'remove-map': state.map = ''; h.regenerate(); break;
      case 'commands': palette.open(); break;
      case 'expert': toggleExpert(); break;
      case 'walk': h.walkChanged(true); break;
      case 'sculpt': h.sculptChanged(true); break;
      case 'atlas': h.atlasToggle(); break;
      case 'cut-flip':
        state.sectionFlip = !state.sectionFlip;
        h.sectionChanged();
        root.querySelector<HTMLButtonElement>('[data-action="cut-flip"]')?.focus();
        break;
      case 'plinth':
        state.plinth = !state.plinth;
        h.printChanged();
        root.querySelector<HTMLButtonElement>('[data-action="plinth"]')?.focus();
        break;
      case 'rain': state.rain = !state.rain; h.rainChanged(state.rain); render(); break;
      case 'era-sweep': h.eraSweep(false); break;
      case 'fit': h.fit(); break;
      case 'reset': h.resetView(); break;
      case 'cinema': h.cinemaChanged(true); break;
      case 'sound': toggleSound(); break;
      case 'new': state.seed = randomSeedString(); state.variant = 0; state.edits = ''; h.regenerate(); break;
      case 'derive': setVariant((state.variant + 1) % 1000); break;
      case 'compare': compare(); break;
      case 'poster': options.posterPreview(); break;
      case 'postcard':
        if (!postcardHint()) {
          target.focus({ preventScroll: true });
          void openPostcard(decodeCameraPath(state.cameraPath));
        }
        break;
      case 'png': h.savePNG(); break;
      case 'svg': void h.exportSvg(); break;
      case 'glb': void h.export3d('glb'); break;
      case 'stl': void h.export3d('stl'); break;
    }
  }, { signal });

  root.addEventListener('input', (event) => {
    const range = event.target as HTMLInputElement;
    if (range.hasAttribute('data-cut-offset')) {
      const out = root.querySelector('[data-cut-value]');
      if (out) out.textContent = range.value;
      return;
    }
    if (range.hasAttribute('data-path-seek')) {
      const pathCursor = Number(range.value);
      options.seek(decodeCameraPath(state.cameraPath), pathCursor);
      const out = root.querySelector('[data-path-time]');
      if (out) out.textContent = `${pathCursor} s`;
      return;
    }
    if (range.type !== 'range') return;
    state.era = Number(range.value);
    h.eraChanged(false);
    const output = range.previousElementSibling;
    if (output) output.textContent = range.value;
  }, { signal });
  root.addEventListener('change', async (event) => {
    const range = event.target as HTMLInputElement;
    if (range.matches('select[data-gallery]')) {
      if (range.value) {
        h.sceneChanged(range.value);
        root.querySelector<HTMLSelectElement>('[data-gallery]')?.focus();
      }
      return;
    }
    if (range.hasAttribute('data-cut-offset')) {
      state.sectionOffset = range.valueAsNumber;
      const out = root.querySelector('[data-cut-value]');
      if (out) out.textContent = range.value;
      h.sectionChanged();
      root.querySelector<HTMLInputElement>('[data-cut-offset]')?.focus();
      return;
    }
    if (range.hasAttribute('data-path-seek')) return;
    if (range.type === 'range') h.eraChanged(true);
    if (range.hasAttribute('data-duration')) {
      const path = decodeCameraPath(state.cameraPath);
      if (range.validity.valid && range.value) path.duration = Number(range.value);
      state.cameraPath = encodeCameraPath(path);
      syncUrl(state);
      render();
      return;
    }
    const file = range.files?.[0];
    if (!file) return;
    try {
      if (file.size > 4_000_000) throw new Error('size');
      const raw = await file.text();
      if (!range.isConnected) return;
      state.map = importGeoJSON(raw, state.gridSize);
      state.topology = 'grid';
      state.edits = '';
      h.regenerate();
    } catch {
      const status = root.querySelector('[data-map-status]');
      if (status) status.textContent = lang === 'fr'
        ? 'GeoJSON illisible ou sans voirie, eau ou bâtiment OSM. Limite : 4 Mo.'
        : 'Invalid GeoJSON or missing OSM roads, water or buildings. Limit: 4 MB.';
      range.value = '';
    }
  }, { signal });

  window.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      palette.open();
    } else if (event.key === 'Escape' && compareRoot.classList.contains('open')) {
      event.preventDefault();
      closeComparison();
    }
  }, { signal });

  currentRefresh = render;
  render();
}
