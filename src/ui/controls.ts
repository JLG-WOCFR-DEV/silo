/** Pupitre lil-gui : dossiers SEED / CITY / ATMOS / LIFE / VIEW, raccourcis clavier. */
import GUI from 'lil-gui';
import type { Controller } from 'lil-gui';
import type { AppState } from '../core/state';
import { randomSeedString } from '../core/rng';
import { PALETTES } from '../render/palettes';
import type { ViewPreset } from '../render/sceneSetup';
import { readSavedQualityMode, type QualityMode } from '../render/quality';
import { webmSupported } from './exportWebm';
import { t } from './i18n';
import { normalizeSeed, parseShareInput } from './url';
import { SECTION_MAX, SECTION_MIN } from '../types';
import { ERA_MAX, ERA_MIN } from '../core/era';
import type { PaletteId, SectionMode, StyleMode } from '../types';
import { rollCityStyle } from '../architecture/styles';

export interface GUIHandlers {
  regenerate(): void;
  paletteChanged(): void;
  skyChanged(): void;
  rotationChanged(): void;
  trafficChanged(v: boolean): void;
  lifeChanged(v: boolean): void;
  zeppelinChanged(v: boolean): void;
  paperChanged(v: boolean): void;
  annotationsChanged(v: boolean): void;
  greeneryChanged(): void;
  lightsChanged(): void;
  neonChanged(v: boolean): void;
  cloudsChanged(v: boolean): void;
  cloudsParamsChanged(): void;
  smokeChanged(v: boolean): void;
  stormChanged(v: boolean): void;
  rainChanged(v: boolean): void;
  surfacesChanged(): void;
  fpsChanged(v: boolean): void;
  qualityChanged(mode: QualityMode): void;
  surveillanceChanged(on: boolean): void;
  soundChanged(v: boolean): void;
  shellChanged(v: boolean): void;
  wireframeChanged(): void;
  presetChanged(id: ViewPreset): void;
  openLink(query: string): void;
  copyLink(): Promise<boolean>;
  cinemaChanged(on: boolean): void;
  multiviewChanged(on: boolean): void;
  recordWebm(): void;
  fit(): void;
  resetView(): void;
  savePNG(): void;
  langChanged(): void;
  hourChanged(): void;
  seasonChanged(): void;
  lookChanged(): void;
  lightingChanged(): void;
  printChanged(): void;
  confirmStudio(): Promise<boolean>;
  sceneChanged(id: string): void;
  eventChanged(): void;
  sectionChanged(): void;
  walkChanged(on: boolean): boolean;
  sculptChanged(on: boolean): void;
  editsUndo(): void;
  editsRedo(): void;
  followChanged(kind: FollowKind, index: number): boolean;
  construct(record: boolean): void;
  atlasSave(): boolean;
  atlasToggle(): void;
  poster(): Promise<void>;
  export3d(kind: 'glb' | 'stl'): Promise<void>;
  exportSvg(): Promise<void>;
  /** `final` : fin de glissement, l'URL et la coupe se mettent à jour. */
  eraChanged(final: boolean): void;
  eraSweep(record: boolean): boolean;
}

export type FollowKind = 'none' | 'ped' | 'car' | 'barge' | 'drone' | 'train';

/** Permet à la scène de refléter un mode arrêté hors du pupitre. */
export const guiBridge = {
  resetModes: (_which: 'walk' | 'follow' | 'tour' | 'sculpt'): void => undefined,
  syncSection: (): void => undefined,
  /** Le balayage de la chronologie avance l'année hors du pupitre. */
  setEra: (_year: number, _sweeping: boolean): void => undefined
};

export function selectSection(state: AppState, mode: SectionMode, previous = state.section): void {
  if (mode === previous) return;
  state.section = mode;
  if (mode === 'off') return;
  if (mode === 'cut-y') state.sectionOffset = 12;
  else if (previous === 'cut-y' || previous === 'off') state.sectionOffset = 0;
}

const session = {
  walk: false,
  sculpt: false,
  follow: 'none' as FollowKind,
  followIndex: 0,
  view: 'iso-se' as ViewPreset,
  cinema: false,
  multiview: false,
  surveillance: false,
  helpOpen: false,
  seedHistory: [] as Array<{ seed: string; style: StyleMode; variant: number }>,
  histIndex: 0,
  closed: null as boolean | null
};

let keyAbort: AbortController | null = null;

export function setupGUI(root: HTMLElement, state: AppState, h: GUIHandlers): void {
  const copy = t();
  const prevClosed = root.querySelector('.lil-gui')?.classList.contains('closed') ?? null;
  root.replaceChildren();
  keyAbort?.abort();
  keyAbort = new AbortController();

  if (session.seedHistory.length === 0) {
    session.seedHistory = [{ seed: state.seed, style: state.style, variant: state.variant }];
    session.histIndex = 0;
  }

  const mobile = window.matchMedia('(max-width: 700px)').matches;
  const gui = new GUI({ container: root, title: copy.deck, width: mobile ? 220 : 264 });
  const folded = prevClosed ?? session.closed ?? window.matchMedia('(max-width: 700px)').matches;
  if (folded) gui.close();
  session.closed = folded;
  gui.domElement.querySelector('.title')?.addEventListener('click', () => {
    requestAnimationFrame(() => {
      session.closed = gui.domElement.classList.contains('closed');
    });
  });

  const api = {
    view: session.view,
    cinema: session.cinema,
    multiview: session.multiview,
    surveillance: session.surveillance,
    walk: session.walk,
    sculpt: session.sculpt,
    follow: session.follow,
    newSeed() {
      session.seedHistory.splice(session.histIndex + 1);
      state.seed = randomSeedString();
      state.variant = 0;
      state.edits = '';
      state.style = rollCityStyle();
      session.seedHistory.push({ seed: state.seed, style: state.style, variant: state.variant });
      session.histIndex = session.seedHistory.length - 1;
      syncHistory();
      sync();
      h.regenerate();
    },
    prevSeed() {
      if (session.histIndex <= 0) return;
      session.histIndex -= 1;
      const snap = session.seedHistory[session.histIndex];
      state.seed = snap.seed;
      state.style = snap.style;
      state.variant = snap.variant;
      syncHistory();
      sync();
      h.regenerate();
    },
    nextSeed() {
      if (session.histIndex >= session.seedHistory.length - 1) return;
      session.histIndex += 1;
      const snap = session.seedHistory[session.histIndex];
      state.seed = snap.seed;
      state.style = snap.style;
      state.variant = snap.variant;
      syncHistory();
      sync();
      h.regenerate();
    },
    derive() {
      session.seedHistory.splice(session.histIndex + 1);
      state.variant = (state.variant + 1) % 1000;
      session.seedHistory.push({ seed: state.seed, style: state.style, variant: state.variant });
      session.histIndex = session.seedHistory.length - 1;
      syncHistory();
      sync();
      h.regenerate();
    },
    followNext() {
      if (api.follow === 'none') return;
      session.followIndex += 1;
      applyFollow(api.follow);
    },
    construct() {
      h.construct(false);
    },
    recConstruct() {
      h.construct(true);
    },
    atlasSave() {
      flash(atlasBtn, h.atlasSave() ? copy.atlasSaved : copy.atlasFull, copy.atlasSave);
    },
    atlasOpen() {
      h.atlasToggle();
    },
    poster() {
      job(posterBtn, copy.poster, () => h.poster());
    },
    glb() {
      job(glbBtn, copy.exportGlb, () => h.export3d('glb'));
    },
    stl() {
      job(stlBtn, copy.exportStl, () => h.export3d('stl'));
    },
    svg() {
      job(svgBtn, copy.exportSvg, () => h.exportSvg());
    },
    draw() {
      h.regenerate();
    },
    fit() {
      h.fit();
    },
    resetView() {
      h.resetView();
    },
    savePNG() {
      h.savePNG();
    },
    copyLink() {
      void h.copyLink().then((ok) => {
        linkBtn.name(ok ? copy.copied : copy.copyFailed);
        setTimeout(() => linkBtn.name(copy.copyLink), 1600);
      });
    },
    recordVideo() {
      if (!api.cinema) {
        h.cinemaChanged(true);
        api.cinema = true;
        session.cinema = true;
        sync();
      }
      recBtn.name(copy.recording);
      setTimeout(() => recBtn.name(copy.recWebm), 8500);
      h.recordWebm();
    }
  };

  const seedF = gui.addFolder(copy.folderSeed);
  const cityF = gui.addFolder(copy.folderCity);
  const printF = gui.addFolder(copy.folderPrint);
  const atmosF = gui.addFolder(copy.folderAtmos);
  const timeF = gui.addFolder(copy.folderTime);
  const gpuF = gui.addFolder(copy.folderGpu);
  const lifeF = gui.addFolder(copy.folderLife);
  const exploreF = gui.addFolder(copy.folderExplore);
  const worksF = gui.addFolder(copy.folderWorks);
  const viewF = gui.addFolder(copy.folderView);

  seedF
    .add(state, 'lang', copy.langs)
    .name(copy.lang)
    .onChange(() => h.langChanged());

  seedF
    .add(state, 'seed')
    .name(copy.seed)
    .onFinishChange(() => {
      const shared = parseShareInput(String(state.seed));
      if (shared) {
        // Lien collé (web ou requête copiée depuis l'app desktop) : on recharge avec tout l'état.
        h.openLink(shared);
        return;
      }
      const seed = normalizeSeed(String(state.seed));
      const previous = session.seedHistory[session.histIndex]?.seed;
      if (!seed) {
        state.seed = previous ?? state.seed;
        sync();
        return;
      }
      state.seed = seed;
      state.variant = 0;
      sync();
      session.seedHistory.splice(session.histIndex + 1);
      session.seedHistory.push({ seed: state.seed, style: state.style, variant: state.variant });
      session.histIndex = session.seedHistory.length - 1;
      syncHistory();
      h.regenerate();
    });
  seedF.add({ scene: '' }, 'scene', copy.scenes).name(copy.scene).onChange((id: unknown) => {
    const v = String(id);
    if (!v) return;
    h.sceneChanged(v);
    sync();
  });
  seedF.add(api, 'newSeed').name(copy.newSeed);
  const prevBtn = seedF.add(api, 'prevSeed').name(copy.prevSeed);
  const nextBtn = seedF.add(api, 'nextSeed').name(copy.nextSeed);

  function syncHistory() {
    prevBtn.disable(session.histIndex <= 0);
    nextBtn.disable(session.histIndex >= session.seedHistory.length - 1);
  }
  syncHistory();

  cityF.add(state, 'style', copy.styles).name(copy.style).onChange(() => h.regenerate());
  cityF.add(state, 'massing', copy.massings).name(copy.massing).onChange(() => h.regenerate());
  cityF.add(state, 'rail', copy.rails).name(copy.rail).onChange(() => h.regenerate());

  const paletteOptions: Record<string, PaletteId> = {};
  for (const id of Object.keys(PALETTES) as PaletteId[]) {
    paletteOptions[PALETTES[id].name] = id;
  }
  cityF.add(state, 'palette', paletteOptions).name(copy.palette).onChange(() => {
    h.paletteChanged();
    sync();
  });

  cityF.add(state, 'terrain', copy.terrains).name(copy.land).onChange(() => h.regenerate());
  cityF.add(state, 'topology', copy.topologies).name(copy.topology).onChange(() => { state.map = ''; h.regenerate(); });
  cityF.add(state, 'sector', copy.sectors).name(copy.sector).onChange(() => h.regenerate());
  cityF.add(state, 'metro').name(copy.metro).onChange(() => h.regenerate());
  cityF.add(state, 'rivers').name(copy.rivers).onChange(() => h.regenerate());
  cityF.add(state, 'density', copy.densities).name(copy.density).onChange(() => h.regenerate());
  cityF.add(state, 'detail', copy.details).name(copy.detail).onChange(() => h.regenerate());
  cityF.add(state, 'look', copy.looks).name(copy.look).onChange(() => {
    h.lookChanged();
    sync();
  });
  cityF.add(state, 'greenery').name(copy.greenery).onChange(() => h.greeneryChanged());
  cityF.add(state, 'variant', 0, 999, 1).name(copy.variant).onFinishChange(() => h.regenerate());
  cityF.add(api, 'derive').name(copy.derive);
  cityF.add(api, 'draw').name(copy.draw);

  atmosF.add(state, 'sky', copy.skies).name(copy.sky).onChange(() => h.skyChanged());
  atmosF.add(state, 'hour', 0, 24, 0.1).name(copy.hour).onChange(() => {
    if (state.sky !== 'clock') state.sky = 'clock';
    sync();
    h.hourChanged();
  });
  atmosF.add(state, 'season', copy.seasons).name(copy.season).onChange(() => h.seasonChanged());
  atmosF.add(state, 'event', copy.events).name(copy.event).onChange(() => h.eventChanged());
  atmosF.add(state, 'wireframe', copy.wireframes).name(copy.wireframe).onChange(() => h.wireframeChanged());
  atmosF.add(state, 'paper').name(copy.paper).onChange((v: unknown) => h.paperChanged(Boolean(v)));
  atmosF.add(state, 'lights').name(copy.lights).onChange(() => h.lightsChanged());
  atmosF.add(state, 'neon').name(copy.neon).onChange((v: unknown) => h.neonChanged(Boolean(v)));
  atmosF.add(state, 'clouds').name(copy.clouds).onChange((v: unknown) => h.cloudsChanged(Boolean(v)));
  atmosF.add(state, 'cloudDensity', 0.05, 1.2, 0.05).name(copy.cloudDensity).onChange(() => h.cloudsParamsChanged());
  atmosF.add(state, 'cloudSpread', 0.08, 0.9, 0.01).name(copy.cloudSpread).onChange(() => h.cloudsParamsChanged());
  atmosF.add(state, 'cloudScale', 0.4, 2.2, 0.05).name(copy.cloudScale).onChange(() => h.cloudsParamsChanged());
  atmosF.add(state, 'cloudHeight', 16, 44, 0.5).name(copy.cloudHeight).onChange(() => h.cloudsParamsChanged());
  atmosF.add(state, 'cloudSpeed', 0, 3, 0.05).name(copy.cloudSpeed).onChange(() => h.cloudsParamsChanged());
  atmosF.add(state, 'rain').name(copy.rain).onChange((v: unknown) => h.rainChanged(Boolean(v)));
  atmosF.add(state, 'wetSurfaces').name(copy.wetSurfaces).onChange(() => h.surfacesChanged());
  atmosF.add(state, 'interiors').name(copy.interiors).onChange(() => h.surfacesChanged());
  atmosF.add(state, 'storm').name(copy.storm).onChange((v: unknown) => h.stormChanged(Boolean(v)));
  atmosF.add(state, 'smoke').name(copy.smoke).onChange((v: unknown) => h.smokeChanged(Boolean(v)));
  atmosF.add(state, 'shell').name(copy.shell).onChange((v: unknown) => h.shellChanged(Boolean(v)));

  // Chronologie : un interrupteur et une année ; « coupée » vaut 0 dans l'état et l'URL.
  const era = { on: state.era > 0, year: state.era > 0 ? state.era : 2025 };
  const eraOn = timeF.add(era, 'on').name(copy.eraOn).onChange(() => {
    state.era = era.on ? era.year : 0;
    h.eraChanged(true);
  });
  const eraYear = timeF.add(era, 'year', ERA_MIN, ERA_MAX, 1).name(copy.eraYear);
  eraYear.onChange(() => {
    if (!era.on) {
      era.on = true;
      eraOn.updateDisplay();
    }
    state.era = era.year;
    h.eraChanged(false);
  });
  eraYear.onFinishChange(() => h.eraChanged(true));
  const sweepApi = {
    sweep() {
      h.eraSweep(false);
    },
    rec() {
      h.eraSweep(true);
    }
  };
  const sweepBtn = timeF.add(sweepApi, 'sweep').name(copy.eraSweep);
  if (webmSupported()) timeF.add(sweepApi, 'rec').name(copy.recEra);
  guiBridge.setEra = (year, sweeping) => {
    era.on = year > 0;
    if (year > 0) era.year = year;
    eraOn.updateDisplay();
    eraYear.updateDisplay();
    sweepBtn.name(sweeping ? copy.eraStop : copy.eraSweep);
  };

  printF.add(state, 'print', copy.prints).name(copy.print).onChange(() => {
    h.printChanged();
    sync();
  });
  printF.add(state, 'printMix', 0, 1, 0.01).name(copy.printMix).onChange(() => h.printChanged());
  printF.add(state, 'printScale', 0.4, 2.5, 0.05).name(copy.printScale).onChange(() => h.printChanged());
  printF.add(state, 'printContrast', 0.35, 2.2, 0.05).name(copy.printContrast).onChange(() => h.printChanged());
  printF.add(state, 'printGrain', 0, 1, 0.01).name(copy.printGrain).onChange(() => h.printChanged());
  printF.add(state, 'plinth').name(copy.plinth).onChange(() => h.printChanged());
  const miniature = printF.add(state, 'miniature').name(copy.miniature);
  const focus = printF.add(state, 'miniatureFocus', 0.2, 0.8, 0.01)
    .name(copy.miniatureFocus).onChange(() => h.printChanged());
  miniature.onChange(() => {
    focus.disable(!state.miniature);
    h.printChanged();
  });
  focus.disable(!state.miniature);

  gpuF.add(state, 'lighting', copy.lightings).name(copy.lighting).onChange((v: unknown) => {
    if (v === 'studio') {
      state.lighting = 'classic';
      sync();
      void h.confirmStudio().then((ok) => {
        state.lighting = ok ? 'studio' : 'classic';
        sync();
        h.lightingChanged();
      });
      return;
    }
    h.lightingChanged();
  });

  lifeF.add(state, 'traffic').name(copy.traffic).onChange((v: unknown) => h.trafficChanged(Boolean(v)));
  lifeF.add(state, 'life').name(copy.life).onChange((v: unknown) => h.lifeChanged(Boolean(v)));
  lifeF.add(state, 'zeppelin').name(copy.zeppelin).onChange((v: unknown) => h.zeppelinChanged(Boolean(v)));
  lifeF.add(state, 'annotations').name(copy.annotations).onChange((v: unknown) => h.annotationsChanged(Boolean(v)));

  exploreF.add(api, 'walk').name(copy.walk).onChange((v: unknown) => applyWalk(Boolean(v)));
  exploreF.add(api, 'sculpt').name(copy.sculpt).onChange((v: unknown) => applySculpt(Boolean(v)));
  exploreF.add(api, 'follow', copy.follows).name(copy.followK).onChange((v: unknown) => {
    session.followIndex = 0;
    applyFollow(v as FollowKind);
  });
  exploreF.add(api, 'followNext').name(copy.followNext);
  exploreF.add(api, 'construct').name(copy.construct);
  let previousSection = state.section;
  const cutAxis = exploreF.add(state, 'section', copy.sections).name(copy.section).onChange(() => {
    selectSection(state, state.section, previousSection);
    h.sectionChanged();
  });
  const cutOffset = exploreF.add(state, 'sectionOffset', SECTION_MIN, SECTION_MAX, 0.1)
    .name(copy.sectionOffset).onFinishChange(() => h.sectionChanged());
  const cutFlip = exploreF.add(state, 'sectionFlip').name(copy.sectionFlip).onChange(() => h.sectionChanged());
  function syncSectionControls(): void {
    const off = state.section === 'off';
    previousSection = state.section;
    cutAxis.updateDisplay();
    cutOffset.disable(off).updateDisplay();
    cutFlip.disable(off).updateDisplay();
  }
  guiBridge.syncSection = syncSectionControls;
  syncSectionControls();

  const atlasBtn = worksF.add(api, 'atlasSave').name(copy.atlasSave);
  worksF.add(api, 'atlasOpen').name(copy.atlasOpen);
  const posterBtn = worksF.add(api, 'poster').name(copy.poster);
  const glbBtn = worksF.add(api, 'glb').name(copy.exportGlb);
  const stlBtn = worksF.add(api, 'stl').name(copy.exportStl);
  const svgBtn = worksF.add(api, 'svg').name(copy.exportSvg);
  if (webmSupported()) worksF.add(api, 'recConstruct').name(copy.recConstruct);

  function flash(btn: Controller, msg: string, back: string): void {
    btn.name(msg);
    setTimeout(() => btn.name(back), 1800);
  }

  function job(btn: Controller, label: string, run: () => Promise<void>): void {
    btn.disable().name(copy.working);
    // Laisse le libellé s'afficher avant un calcul qui bloque l'image.
    setTimeout(() => {
      run()
        .then(() => btn.name(label))
        .catch(() => flash(btn, copy.failed, label))
        .finally(() => btn.enable());
    }, 60);
  }

  function clearTours(): void {
    api.cinema = session.cinema = false;
    api.multiview = session.multiview = false;
    api.surveillance = session.surveillance = false;
  }

  function applyWalk(on: boolean): void {
    if (on) {
      clearTours();
      if (api.sculpt) applySculpt(false);
    }
    api.walk = session.walk = h.walkChanged(on);
    sync();
  }

  function applySculpt(on: boolean): void {
    if (on) clearTours();
    api.sculpt = session.sculpt = on;
    h.sculptChanged(on);
    sync();
  }

  function applyFollow(kind: FollowKind): void {
    if (kind !== 'none') clearTours();
    const ok = h.followChanged(kind, session.followIndex);
    api.follow = session.follow = ok ? kind : 'none';
    sync();
  }

  guiBridge.resetModes = (which) => {
    if (which === 'walk') api.walk = session.walk = false;
    else if (which === 'sculpt') api.sculpt = session.sculpt = false;
    else if (which === 'follow') api.follow = session.follow = 'none';
    else clearTours();
    sync();
  };

  viewF.add(state, 'rotation', copy.rotations).name(copy.rotation).onChange(() => h.rotationChanged());
  viewF.add(state, 'orbitSpeed', copy.speeds).name(copy.orbitSpeed).onChange(() => h.rotationChanged());

  const viewOptions: Record<string, ViewPreset> = {
    [copy.views['iso-se']]: 'iso-se',
    [copy.views['iso-sw']]: 'iso-sw',
    [copy.views['iso-nw']]: 'iso-nw',
    [copy.views['iso-ne']]: 'iso-ne',
    [copy.views.top]: 'top',
    [copy.views.horizon]: 'horizon'
  };
  viewF.add(api, 'view', viewOptions).name(copy.viewPreset).onChange((v: unknown) => {
    session.view = v as ViewPreset;
    h.presetChanged(v as ViewPreset);
  });

  viewF.add(api, 'fit').name(copy.fit);
  viewF.add(api, 'savePNG').name(copy.savePng);
  const recBtn = viewF.add(api, 'recordVideo').name(copy.recWebm);

  if (webmSupported()) {
    viewF.add(api, 'cinema').name(copy.cinema).onChange((v: unknown) => {
      session.cinema = Boolean(v);
      h.cinemaChanged(session.cinema);
    });
  } else {
    viewF.add({ cinema: false }, 'cinema').name(copy.cinemaNa).disable();
  }

  const applyMultiview = (on: boolean): void => {
    if (on && api.cinema) {
      api.cinema = false;
      session.cinema = false;
      h.cinemaChanged(false);
    }
    if (on && api.surveillance) {
      api.surveillance = false;
      session.surveillance = false;
      h.surveillanceChanged(false);
    }
    api.multiview = on;
    session.multiview = on;
    sync();
    h.multiviewChanged(on);
  };
  viewF.add(api, 'multiview').name(copy.multiview).onChange((v: unknown) => applyMultiview(Boolean(v)));

  const linkBtn = viewF.add(api, 'copyLink').name(copy.copyLink);

  viewF.add(api, 'surveillance').name(copy.surveillance).onChange((v: unknown) => {
    const on = Boolean(v);
    session.surveillance = on;
    if (on && api.cinema) {
      api.cinema = false;
      session.cinema = false;
      h.cinemaChanged(false);
    }
    if (on && api.multiview) {
      api.multiview = false;
      session.multiview = false;
      h.multiviewChanged(false);
    }
    h.surveillanceChanged(on);
  });

  viewF.add({ quality: readSavedQualityMode() }, 'quality', copy.qualityOpts)
    .name(copy.quality)
    .onChange((v: unknown) => h.qualityChanged(v as QualityMode));
  viewF.add(state, 'fps').name(copy.fps).onChange((v: unknown) => h.fpsChanged(Boolean(v)));
  viewF.add(state, 'sound').name(copy.sound).onChange((v: unknown) => h.soundChanged(Boolean(v)));

  const help = document.getElementById('shortcuts') as HTMLElement | null;
  function toggleHelp(): void {
    session.helpOpen = !session.helpOpen;
    if (help) help.classList.toggle('open', session.helpOpen);
  }
  viewF.add({ help: session.helpOpen }, 'help').name(copy.shortcuts).onChange(toggleHelp);
  if (help) help.classList.toggle('open', session.helpOpen);

  lifeF.close();
  if (state.era <= 0) timeF.close();
  exploreF.close();
  worksF.close();
  viewF.close();

  function sync() {
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    focus.disable(!state.miniature);
    syncSectionControls();
  }

  const presetKeys: Record<string, ViewPreset> = {
    '1': 'iso-se',
    '2': 'iso-sw',
    '3': 'iso-nw',
    '4': 'iso-ne',
    '5': 'top',
    '6': 'horizon'
  };

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          h.editsUndo();
          return;
        }
        if (k === 'y' || (k === 'z' && e.shiftKey)) {
          e.preventDefault();
          h.editsRedo();
          return;
        }
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'n' || e.key === 'N') api.newSeed();
      if (e.key === 'r' || e.key === 'R') api.resetView();
      if (e.key === 'f' || e.key === 'F') api.fit();
      if (e.key === 'h' || e.key === 'H') {
        toggleHelp();
        sync();
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        api.prevSeed();
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        api.nextSeed();
      }
      if (e.key === 'c' || e.key === 'C') {
        api.cinema = !api.cinema;
        session.cinema = api.cinema;
        if (api.cinema && api.surveillance) {
          api.surveillance = false;
          session.surveillance = false;
          h.surveillanceChanged(false);
        }
        sync();
        h.cinemaChanged(api.cinema);
      }
      if (e.key === 'm' || e.key === 'M') applyMultiview(!api.multiview);
      if (e.key === 's' || e.key === 'S') {
        api.surveillance = !api.surveillance;
        session.surveillance = api.surveillance;
        const on = api.surveillance;
        if (on && api.cinema) {
          api.cinema = false;
          session.cinema = false;
          h.cinemaChanged(false);
        }
        if (on && api.multiview) {
          api.multiview = false;
          session.multiview = false;
          h.multiviewChanged(false);
        }
        sync();
        h.surveillanceChanged(on);
      }
      if (e.key === 'v' || e.key === 'V') applyWalk(!api.walk);
      if (e.key === 'e' || e.key === 'E') applySculpt(!api.sculpt);
      if (e.key === 'g' || e.key === 'G') h.atlasToggle();
      if (e.key === 'b' || e.key === 'B') h.construct(false);
      if (e.key === 't' || e.key === 'T') h.eraSweep(false);
      const preset = presetKeys[e.key];
      if (preset) {
        api.view = preset;
        session.view = preset;
        sync();
        h.presetChanged(preset);
      }
    },
    { signal: keyAbort.signal }
  );
}
