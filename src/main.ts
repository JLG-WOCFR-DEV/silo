/**
 * Point d'entrée de SILO : état, génération, effets, boucle d'animation et UI.
 */
import * as THREE from 'three';
import { defaultState } from './core/state';
import { createRng } from './core/rng';
import { MaterialKit } from './render/palettes';
import { SceneKit } from './render/sceneSetup';
import { readSavedQualityMode, saveQualityMode } from './render/quality';
import { SkyController } from './render/sky';
import { NightSky } from './render/nightsky';
import { Traffic } from './render/traffic';
import { berthWorld, CityLife } from './render/life';
import { SmokeField } from './render/smoke';
import { HoloField } from './render/holo';
import { CloudField } from './render/clouds';
import { CaveFog, ShaftDust, Storm, LightShafts, SparkField, RainField } from './render/atmosphere';
import { AmbientAudio } from './audio/ambient';
import { Zeppelin } from './render/air';
import { PaperOverlay } from './render/paper';
import { labelInkColor } from './render/labels';
import CityWorker from './world/worker?worker&inline';
import { unpackCity, type CityPacket } from './world/cityTransfer';
import { CityGenerator } from './world/city';
import type { CityModel } from './world/city';
import { CELL, HALF, GRID, setGrid } from './types';
import { updateTrain } from './world/rail';
import { updateCranes } from './world/harbor';
import { buildSiloShell } from './world/siloShell';
import { setupGUI } from './ui/controls';
import type { GUIHandlers } from './ui/controls';
import { savePNG } from './ui/exportPng';
import { MIN_CAMERA_ZOOM, sampleCameraPath, type CameraPath, applyBootState, shareLink, syncUrl } from './ui/url';
import { getQuery, onExternalQuery, setQuery } from './ui/host';
import { readCam, dropCam, shareQuery } from './ui/url';
import { guiBridge } from './ui/controls';
import type { FollowKind } from './ui/controls';
import { BUILD_SECONDS, Construction, setContactShade, setEraYear } from './render/construction';
import { setGeometryEra } from './render/sectionGeometry';
import { ERA_MAX, ERA_MIN, ERA_SWEEP_SECONDS, LAYER_YEAR, eraFlood, eraPeriod, eraPresence } from './core/era';
import { CityEvents } from './render/events';
import { eventHour, resolveEvent } from './core/events';
import { WalkController } from './ui/walk';
import { IMMERSION_LABELS, ImmersiveCamera } from './ui/drone';
import type { ImmersiveView } from './ui/drone';
import { buildingCard, pickBuilding } from './world/buildingInfo';
import type { Building } from './world/buildingInfo';
import { SculptUI, pickGridCell } from './ui/sculpt';
import {
  applyBrushEdit,
  applyBuildingMutation,
  cellKeyFromWorld,
  countEdits,
  decodeEdits,
  EditHistory,
  encodeEdits
} from './world/edits';
import type { BuildingAction } from './world/edits';
import { addToAtlas, renderAtlas } from './ui/atlas';
import { drawPoster, VIEW_H, VIEW_W } from './ui/poster';
import { previewPoster, savePoster, type PosterPrint } from './ui/posterPreview';
import { exportGLB, exportSTL } from './ui/export3d';
import { download } from './ui/download';
import { plateSlug } from './ui/identityPlate';
import { STEP, WATER_LEVEL } from './types';
import { recordWebm } from './ui/exportWebm';
import { buildChronicle, chronicleCaption, type Milestone } from './ui/chronicle';
import { browserLang, setActiveLang, t } from './ui/i18n';
import { applyLook } from './ui/looks';
import { applyScene, galleryMap } from './ui/gallery';
import { MAP_CREDIT, MAP_CREDIT_URL, PRINT_MAP_CREDIT } from './ui/galleryMaps';
import { paintMinimap, pickDistrict, worldFromMinimap } from './ui/minimap';
import { cityName } from './world/placeNames';
import { formatClock, mapLabel } from './ui/identityPlate';
import { civicFromState } from './core/civic';
import { WaterMirror } from './render/waterMirror';
import { SectionCut } from './render/sectionCut';
import type { ViewPreset } from './render/sceneSetup';
import { setupStudioHud, studioHudBridge } from './ui/studioHud';
import { makePlinth } from './render/plinth';
import { openingQuery } from './ui/opening';

const app = document.getElementById('app') as HTMLElement;
const guiRoot = document.getElementById('gui-root') as HTMLElement;
const studioRoot = document.getElementById('studio-root') as HTMLElement;
const commandRoot = document.getElementById('command-palette') as HTMLElement;
const compareRoot = document.getElementById('variant-compare') as HTMLElement;
const veil = document.getElementById('veil') as HTMLElement;
const veilLabel = veil.querySelector('span') as HTMLElement;
const fpsEl = document.getElementById('fps') as HTMLElement;
const minimapEl = document.getElementById('minimap') as HTMLCanvasElement | null;

const bootQuery = new URLSearchParams(getQuery());
let revealNext = [...bootQuery.keys()].every(key => key === 'lang');
let revealing = false;
const state = defaultState();
const bootLang = bootQuery.get('lang');
state.lang = bootLang === 'en' || bootLang === 'fr' ? bootLang : browserLang();
if (revealNext) setQuery(openingQuery(state.lang));
applyBootState(state);
setGrid(state.gridSize);
setActiveLang(state.lang);

let sceneKit: SceneKit;
try {
  sceneKit = new SceneKit(app);
} catch (err) {
  veilLabel.textContent = t().webglUnavailable;
  throw err;
}

const kit = new MaterialKit();
kit.apply(state.palette);
sceneKit.scene.add(new THREE.AmbientLight(0xffffff, 0.12));

const sky = new SkyController(sceneKit.scene, kit);
const nightSky = new NightSky();
sceneKit.scene.add(nightSky.group);

const generator = new CityGenerator(kit);
const trafficRng = createRng('traffic-lane', 'flow');
const traffic = new Traffic(sceneKit.scene, trafficRng);
const lifeRng = createRng('city-life', 'flow');
const life = new CityLife(sceneKit.scene, lifeRng);
const events = new CityEvents(sceneKit.scene, createRng('city-events', 'flow'));
for (const material of Object.values(kit.materials)) {
  if (material !== kit.materials.water && material !== kit.materials.foliage) events.grid.install(material);
}
const smoke = new SmokeField(sceneKit.scene, createRng('chimney-smoke', 'flow'));
const caveFog = new CaveFog();
sceneKit.scene.add(caveFog.group);
const shaftDust = new ShaftDust();
sceneKit.scene.add(shaftDust.points);
const lightShafts = new LightShafts();
sceneKit.scene.add(lightShafts.group);
const sparks = new SparkField();
sceneKit.scene.add(sparks.object);
const rain = new RainField();
sceneKit.scene.add(rain.group);
rain.setEnabled(state.rain);
rain.setShell(state.shell);
const holo = new HoloField(sceneKit.scene, events.grid);
holo.setEnabled(state.neon);
const clouds = new CloudField(sceneKit.scene);
clouds.setEnabled(state.clouds);
sceneKit.onQualityChange = (profile) => clouds.setQualitySteps(profile.cloudSteps);
sceneKit.setQualityMode(readSavedQualityMode());
sceneKit.beforeView.push((cam) => clouds.orient(cam));
const storm = new Storm();
const ambience = new AmbientAudio();
sceneKit.beforeView.push((cam) => smoke.orient(cam.quaternion));
const unlockSound = (): void => { if (state.sound) ambience.unlock(); };
document.addEventListener('pointerdown', unlockSound);
document.addEventListener('keydown', unlockSound);
const zeppelin = new Zeppelin(sceneKit.scene, kit, createRng(state.seed, 'air'));
const paper = new PaperOverlay();
const waterMirror = new WaterMirror(sceneKit.scene);
const sectionCut = new SectionCut(sceneKit.renderer, sceneKit.scene);
const tmpInk = new THREE.Color();
const rainSkyFallback = new THREE.Color('#8293a6');
const construction = new Construction();
const plinth = makePlinth();
sceneKit.scene.add(plinth);
const mapCredit = document.getElementById('map-credit') as HTMLElement;
const mapCreditName = mapCredit.querySelector('span') as HTMLSpanElement;
const mapCreditLink = mapCredit.querySelector('a') as HTMLAnchorElement;
mapCreditLink.href = MAP_CREDIT_URL;
mapCreditLink.textContent = MAP_CREDIT;
const cityPlate = document.getElementById('city-plate') as HTMLElement;
const plateName = cityPlate.querySelector('h1') as HTMLElement;
const plateMeta = cityPlate.querySelector('p') as HTMLElement;
const nextScene = cityPlate.querySelector('[data-next-scene]') as HTMLButtonElement;
const mapToggle = cityPlate.querySelector('[data-map-toggle]') as HTMLButtonElement;
let mapOpen = false;
nextScene.addEventListener('click', () => {
  if (!building) openLink(openingQuery(state.lang, state.seed), true);
});
mapToggle.addEventListener('click', () => {
  mapOpen = !mapOpen;
  refreshCityPlate();
  drawMinimap();
});
const walk = new WalkController(sceneKit.renderer.domElement, () => {
  setWalk(false);
  guiBridge.resetModes('walk');
});
const immersion = new ImmersiveCamera(sceneKit.renderer.domElement, leaveImmersion, immersionOverlayOpen);
const immersionHud = document.getElementById('immersion-hud');
const immersionMessage = document.getElementById('immersion-message');
const gpuWarning = document.getElementById('gpu-warn');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const mount = new THREE.Matrix4();
const trainAudioPosition = new THREE.Vector3();
let waterHeight = WATER_LEVEL * STEP - 0.28;
const initialCam = readCam();
let pathRun: { path: CameraPath; start: number; last: number; frames: number[]; triangles: number; calls: number; autoReset: boolean } | null = null;
let pathReport = '';
let measuredPath = '';
let pathPosition = 0;
let postcard: { path: CameraPath; start: number; cancel(): void } | null = null;

function stopCameraPath(): void {
  if (!pathRun) return;
  sceneKit.renderer.info.autoReset = pathRun.autoReset;
  pathRun = null;
  studioHudBridge.refresh();
}

sceneKit.onInteract = () => { stopCameraPath(); dropCam(); };
sceneKit.onFollowEnd = () => guiBridge.resetModes('follow');
const highlight = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#ff4300'));
highlight.visible = false;
sceneKit.scene.add(highlight);
const cardEl = document.getElementById('bcard') as HTMLElement;
const sculptBarEl = document.getElementById('sculpt-bar') as HTMLElement;
const atlasEl = document.getElementById('atlas') as HTMLElement;
const sculptUI = new SculptUI(sceneKit.scene, sculptBarEl);
const editHistory = new EditHistory(state.edits);
let pendingSelectKey: string | null = null;

let current: CityModel | null = null;
let chronicle: Milestone[] = [];
let cardBuilding: Building | null = null;
let eraSweep: { t: number; record: boolean } | null = null;
let sectionEra = state.era;
let shownEra = -1;
let stackCount = -1;
const eraStamp = document.getElementById('era-stamp');
let building = false;
let generation = 0;
let worker: Worker | null = null;
let generatedByWorker = false;
let shellGroup: THREE.Group | null = null;

const SHELL_BG = new THREE.Color('#0e0c0b');
const SHELL_AMBER = new THREE.Color('#ffc07a');

function ensureShell(): void {
  if (!shellGroup) {
    shellGroup = buildSiloShell().group;
    shellGroup.scale.set(GRID / 44, 1, GRID / 44);
    shellGroup.visible = state.shell;
    sceneKit.scene.add(shellGroup);
  }
}

function applyShellLook(): void {
  const on = state.shell && !!shellGroup?.visible;
  if (on) {
    (sceneKit.scene.background as THREE.Color | null)?.set(SHELL_BG);
    const fog = sceneKit.scene.fog as THREE.Fog | null;
    if (fog) {
      fog.color.copy(SHELL_BG);
      fog.near = 55;
      fog.far = 210;
    }
    sceneKit.sun.color.lerp(SHELL_AMBER, 0.7);
    sceneKit.sun.intensity *= 0.6;
    sceneKit.hemi.intensity *= 0.45;
  } else {
    const fog = sceneKit.scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = 110;
      fog.far = 260;
    }
  }
}

function applyShellState(): void {
  ensureShell();
  const on = shellShown() !== null;
  if (shellGroup) shellGroup.visible = on;
  caveFog.setShell(on);
  shaftDust.setShell(on);
  lightShafts.setShell(on);
  rain.setShell(on);
}

function toggleShell(): void {
  applyShellState();
  syncUrl(state);
  refreshFrame();
}

function syncSection(): void {
  const display = Boolean(current && state.plinth && !shellShown() && state.wireframe !== 'ink');
  setContactShade(display);
  plinth.visible = display && state.section === 'off';
  plinth.scale.set(GRID * CELL, 1, GRID * CELL);
  plinth.position.y = revealing
    ? -2 * (1 - THREE.MathUtils.smoothstep(construction.progress, 0, 0.23))
    : 0;
  if (state.section !== 'off') {
    current?.group.scale.setScalar(1);
    waterMirror.mesh.visible = false;
  }
  sectionCut.update(
    state.section, state.sectionOffset, state.sectionFlip,
    current?.group ?? null, state.shell ? shellShown() : null, construction.active,
    eraSweep ? sectionEra : state.era
  );
  if (!eraSweep) sectionEra = state.era;
}

// ── Chronologie 1850 → 2150 ─────────────────────────────────────────────

/** Une couche née en `year` est-elle debout à l'année affichée ? */
function eraBuilt(year: number): boolean {
  return state.era <= 0 || state.era >= year;
}

function zeppelinEra(): boolean {
  const y = state.era;
  return y <= 0 || (y >= LAYER_YEAR.zeppelinFrom && y < LAYER_YEAR.zeppelinTo) || y >= LAYER_YEAR.zeppelinBack;
}

function shellShown(): THREE.Group | null {
  return state.shell && eraBuilt(LAYER_YEAR.shell) ? shellGroup : null;
}

/** Ce qui ne passe pas par le shader : groupes animés, effets, marche, fiche, tampon d'année. */
function applyEra(): void {
  const era = state.era;
  setEraYear(eraSweep ? eraSweepYear() : era);
  setGeometryEra(era);
  if (era === shownEra) return;
  shownEra = era;
  refreshCityPlate();
  if (current) current.walk.era = era;
  attachStacks();
  holo.setEnabled(state.neon && eraBuilt(LAYER_YEAR.neon));
  zeppelin.setEnabled(state.zeppelin && !construction.active && zeppelinEra());
  applyShellState();
  if (cardBuilding && !eraBuilt(cardBuilding.year)) closeCard();
  refreshEraStamp();
}

function refreshEraStamp(): void {
  const era = state.era;
  if (eraStamp) {
    eraStamp.classList.toggle('open', era > 0);
    const yearEl = eraStamp.querySelector('b');
    const nameEl = eraStamp.querySelector('span');
    const chapterEl = eraStamp.querySelector('small');
    const caption = chronicleCaption(chronicle, era, state.lang);
    if (chapterEl && chapterEl.textContent !== caption) chapterEl.textContent = caption;
    if (yearEl) yearEl.textContent = String(era);
    if (nameEl) nameEl.textContent = t().eraPeriods[eraPeriod(era)];
  }
}

/** Fumée et étincelles : seulement les cheminées déjà construites. */
function attachStacks(): void {
  if (!current) return;
  const standing = current.stacks.filter((s) => s.year === undefined || eraBuilt(s.year));
  if (standing.length === stackCount) return;
  stackCount = standing.length;
  smoke.attach(standing);
  sparks.attach(standing);
}

function eraSweepYear(): number {
  const t = eraSweep ? Math.min(1, eraSweep.t / ERA_SWEEP_SECONDS) : 1;
  return ERA_MIN + (ERA_MAX - ERA_MIN) * t;
}

/** Balaye 1850 → 2150 ; `record` filme le balayage en WebM. Un second appel l'arrête. */
function toggleEraSweep(record: boolean): boolean {
  if (eraSweep && !record) {
    endEraSweep();
    return false;
  }
  if (!current || building) return false;
  stopConstruction();
  closeCard();
  eraSweep = { t: 0, record };
  state.era = ERA_MIN;
  applyEra();
  guiBridge.setEra(state.era, true);
  if (record) {
    const name = `${plateSlug(cityName(state.seed), state.seed)}-${ERA_MIN}-${ERA_MAX}`;
    recordWebm(sceneKit.renderer.domElement, ERA_SWEEP_SECONDS + 1.5, drawEraStamp, name).catch(() => undefined);
  }
  return true;
}

/** Le parcours et l'année sont échantillonnés sur la même horloge, même à bas FPS. */
function stepPostcard(): void {
  if (!postcard) return;
  const { path, start } = postcard;
  const elapsed = Math.min(path.duration, (performance.now() - start) / 1000);
  const view = sampleCameraPath(path, elapsed);
  if (view) sceneKit.setView(view);
  state.era = Math.round(ERA_MIN + (ERA_MAX - ERA_MIN) * elapsed / path.duration);
  applyEra();
}

async function recordPostcard(path: CameraPath, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  const view = sceneKit.getView();
  if (!current || !view || building || construction.active || eraSweep || pathRun || postcard ||
      sceneKit.cinemaActive || sceneKit.following || sceneKit.flyActive || path.views.length < 2) {
    throw new DOMException(state.lang === 'fr'
      ? 'Terminez la lecture en cours et revenez à la vue orbitale pour filmer.'
      : 'Finish playback and return to orbit view to record.', 'InvalidStateError');
  }
  const era = state.era;
  const autoRotate = sceneKit.controls.autoRotate;
  const controller = new AbortController();
  const cancel = (): void => controller.abort();
  const hide = (): void => { if (document.hidden) cancel(); };
  const restore = (): void => {
    if (!postcard || postcard.cancel !== cancel) return;
    postcard = null;
    state.era = era;
    applyEra();
    sceneKit.setView(view);
    sceneKit.controls.autoRotate = autoRotate;
  };
  postcard = { path, start: performance.now(), cancel };
  signal.addEventListener('abort', cancel);
  controller.signal.addEventListener('abort', restore);
  document.addEventListener('visibilitychange', hide);
  try {
    stepPostcard();
    syncSection();
    sceneKit.render();
    overlayPaper(sceneKit.renderer);
    const name = plateSlug(cityName(state.seed), state.seed);
    await recordWebm(sceneKit.renderer.domElement, path.duration + 0.3, drawEraStamp,
      name + '-postcard', controller.signal);
  } finally {
    signal.removeEventListener('abort', cancel);
    controller.signal.removeEventListener('abort', restore);
    document.removeEventListener('visibilitychange', hide);
    restore();
  }
}

/** L'année incrustée dans la vidéo, comme le tampon de la page. */
function drawEraStamp(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  if (state.era <= 0) return;
  const dark = sky.nightMix > 0.5 || shellShown() !== null;
  const k = Math.max(0.6, Math.min(w, h) / 720);
  const font = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const year = String(state.era);
  const period = t().eraPeriods[eraPeriod(state.era)];
  const chapter = chronicleCaption(chronicle, state.era, state.lang);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${Math.round(44 * k)}px ${font}`;
  const yearWidth = ctx.measureText(year).width;
  const smallFont = `400 ${Math.round(10 * k)}px ${font}`;
  ctx.font = smallFont;
  const boxW = Math.max(yearWidth, period.length * 9 * k, ctx.measureText(chapter).width) + 32 * k;
  const boxH = (chapter ? 90 : 74) * k;
  const top = 12 * k;
  ctx.fillStyle = dark ? 'rgba(20,20,22,0.74)' : 'rgba(234,232,228,0.74)';
  ctx.fillRect(w / 2 - boxW / 2, top, boxW, boxH);
  ctx.fillStyle = dark ? '#e6e3dc' : '#1a1a1c';
  ctx.font = `600 ${Math.round(44 * k)}px ${font}`;
  ctx.fillText(year, w / 2, top + 46 * k);
  ctx.font = smallFont;
  ctx.fillText(period.split('').join(String.fromCharCode(8202)), w / 2, top + 64 * k);
  if (chapter) ctx.fillText(chapter, w / 2, top + 80 * k);
  ctx.restore();
}

function endEraSweep(): void {
  if (!eraSweep) return;
  eraSweep = null;
  applyEra();
  syncUrl(state);
  guiBridge.setEra(state.era, false);
}

function stepEraSweep(raw: number): void {
  if (!eraSweep) return;
  // Temps réel, comme le chantier : la vidéo dure ce qu'elle annonce même à bas FPS.
  // Plafond large : seul un onglet longtemps caché fait sauter des années.
  eraSweep.t += Math.min(raw, 2);
  const year = Math.round(eraSweepYear());
  if (year !== state.era) {
    if (state.sound && chronicle.some(event => event.year > state.era && event.year <= year)) {
      ambience.milestone();
    }
    state.era = year;
    guiBridge.setEra(year, true);
  }
  applyEra();
  if (eraSweep.t >= ERA_SWEEP_SECONDS + 1.2) endEraSweep();
}

function applyClockAndSeason(): void {
  sky.setMode(state.sky);
  sky.setHour(state.hour);
  sky.setSeason(state.season);
  kit.setSeason(state.season);
}

function refreshCityPlate(): void {
  const name = galleryMap(state.map)?.name;
  mapCredit.hidden = !name;
  if (name && mapCreditName.textContent !== name) mapCreditName.textContent = name;
  document.body.classList.toggle('maquette', state.plinth);
  document.body.classList.toggle('map-open', mapOpen);
  cityPlate.hidden = !state.plinth;
  if (!state.plinth) return;
  const fr = state.lang === 'fr';
  const topology = {
    grid: fr ? 'Trame urbaine' : 'Urban grid',
    radial: fr ? 'Citadelle radiale' : 'Radial citadel',
    archipelago: fr ? 'Archipel' : 'Archipelago',
    arcology: fr ? 'Arcologie' : 'Arcology'
  };
  plateName.textContent = name ?? cityName(state.seed).toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
  plateMeta.textContent = [
    topology[state.topology],
    state.variant ? `${state.seed} #${state.variant}` : state.seed,
    state.era || (state.sky === 'clock' ? formatClock(state.hour) : '')
  ].filter(Boolean).join(' · ');
  nextScene.textContent = fr ? 'Autre maquette' : 'Next model';
  mapToggle.textContent = fr ? 'Plan' : 'Map';
  mapToggle.setAttribute('aria-expanded', String(mapOpen));
}

function frameMaquette(): void {
  const aspect = window.innerWidth / window.innerHeight;
  const zoom = Math.max(MIN_CAMERA_ZOOM, (44 / state.gridSize) * Math.min(0.74, aspect * 0.56));
  sceneKit.setView({ az: 39, el: 34, zoom, x: 0, y: 3, z: 0 });
}

function drawMinimap(): void {
  if (!minimapEl || (state.plinth && !mapOpen)) return;
  paintMinimap(minimapEl, current, state.wireframe === 'ink', sky.nightMix > 0.5);
}

function minimapPoint(e: MouseEvent): { x: number; z: number } | null {
  if (!minimapEl) return null;
  const rect = minimapEl.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return null;
  const u = (e.clientX - rect.left) / rect.width;
  const v = (e.clientY - rect.top) / rect.height;
  if (u < 0 || v < 0 || u > 1 || v > 1) return null;
  return worldFromMinimap(u, v);
}

if (minimapEl) {
  minimapEl.addEventListener('click', (e) => {
    if (!current) return;
    const p = minimapPoint(e);
    if (!p) return;
    const hit = pickDistrict(current.districts, p.x, p.z) ?? {
      x: p.x,
      y: 6,
      z: p.z
    };
    leaveImmersion();
    sceneKit.flyTo(hit.x, hit.y, hit.z);
  });
  minimapEl.addEventListener('mousemove', (e) => {
    if (!current) {
      minimapEl.title = '';
      return;
    }
    const p = minimapPoint(e);
    if (!p) {
      minimapEl.title = '';
      return;
    }
    const hit = pickDistrict(current.districts, p.x, p.z);
    minimapEl.title = hit ? hit.title : t().minimapClick;
  });
}

let lastBolt = 0;

function stepStorm(dt: number): void {
  const bolt = state.storm ? storm.update(dt, sky.nightMix) : 0;
  if (bolt > 0) {
    sceneKit.sun.intensity += bolt * 2.1;
    sceneKit.hemi.intensity += bolt * 1.5;
  }
  if (bolt > 0.45 && lastBolt <= 0.45 && state.sound && ambience.active) ambience.thunder();
  lastBolt = bolt;
}

/** Reconstruit la ville (file d'attente si un dessin est déjà en cours). */
function regenerate(): void {
  // L'intention est partageable immédiatement, même si une reconstruction lourde est déjà en file.
  syncUrl(state);
  studioHudBridge.refresh();
  stopCameraPath();
  pathReport = '';
  const request = ++generation;
  worker?.terminate();
  worker = null;
  const requested = { ...state };
  const reveal = revealNext;
  revealNext = false;
  nextScene.setAttribute('aria-disabled', 'true');
  leaveImmersion();
  building = true;
  veilLabel.title = '';
  veilLabel.textContent = reveal
    ? (state.lang === 'fr' ? 'Préparation de la maquette…' : 'Preparing the maquette…')
    : t().drawing;
  veil.classList.toggle('rebuilding', Boolean(current));
  veil.classList.remove('done');

  function fail(error: unknown): void {
    building = false;
    nextScene.removeAttribute('aria-disabled');
    veilLabel.title = String(error);
    veilLabel.textContent = state.lang === 'fr' ? 'Échec de la génération' : 'City generation failed';
    setTimeout(() => { if (generation === request) veil.classList.add('done'); }, 2400);
  }

  function install(packet?: CityPacket): void {
    if (request !== generation) return;
    const previous = current;
    const oldSize = GRID;
    setGrid(requested.gridSize);
    try {
      current = packet ? unpackCity(packet, kit) : generator.build(requested);
      chronicle = buildChronicle(current);
      generatedByWorker = Boolean(packet);
    } catch (error) {
      setGrid(oldSize);
      fail(error);
      return;
    }
    if (state.edits !== editHistory.current) editHistory.reset(state.edits);
    stopConstruction();
    closeCard();
    sceneKit.stopFollow();
    shellGroup?.scale.set(GRID / 44, 1, GRID / 44);
    if (!readCam()) {
      if (state.plinth && (reveal || !previous || oldSize !== GRID)) frameMaquette();
      else if (oldSize !== GRID || (!previous && GRID !== 44)) sceneKit.fitTo(current.group);
    }
    if (state.plinth || reducedMotion.matches) {
      current.born = performance.now() - 700;
    }
    zeppelin.reseed(createRng(state.seed, 'air'));
    sceneKit.scene.add(current.group);
    if (previous) {
      sceneKit.scene.remove(previous.group);
      previous.dispose();
    }
    traffic.attach(
      current.runs,
      kit.palette,
      state.density === 'minimal' ? 36 : state.density === 'moderate' ? 85 : 150,
      current.group
    );
    traffic.setEnabled(state.traffic);
    const lifeCounts: [number, number, number, number] =
      state.density === 'minimal'
        ? [4, 40, 10, 8]
        : state.density === 'moderate'
          ? [8, 80, 18, 16]
          : [12, 120, 26, 28];
    life.attach(
      current.runs,
      current.waterLanes,
      current.pads,
      current.berths,
      kit.palette,
      ...lifeCounts,
      current.riverPath,
      current.plazas
    );
    life.setEnabled(state.life);
    stackCount = -1;
    attachStacks();
    smoke.setEnabled(state.smoke);
    sparks.setEnabled(state.smoke);
    rain.attach(current.waterLanes, CELL, HALF);
    zeppelin.setEnabled(state.zeppelin);
    const holoCount =
      state.density === 'minimal' ? 6 : state.density === 'moderate' ? 12 : 18;
    holo.attach(current.runs, current.pads, kit.palette, createRng(state.seed, 'holo'), holoCount);
    holo.setEnabled(state.neon);
    waterMirror.attach(current.group);
    construction.attach(current.group, kit.mat('ground'));
    shownEra = -1;
    applyEra();
    events.attach(current.plazas, current.heights, current.districts);
    const lanes = current.waterLanes;
    ambience.attach({
      harbor: current.berths.flatMap((berth) => {
        const pos = berthWorld(berth, lanes);
        return pos ? [{ ...pos, y: WATER_LEVEL * STEP + 0.7 }] : [];
      }),
      neon: holo.audioPositions(),
      market: current.plazas
    });
    // La ville a changé sous nos pieds : on repart d'une rue praticable.
    if (walk.active && !walk.enter(current.walk)) {
      setWalk(false);
      guiBridge.resetModes('walk');
    }

    if (reveal && state.plinth && state.era === 0 && state.section === 'off' && !reducedMotion.matches) {
      revealing = true;
      construction.start(1.5);
      zeppelin.setEnabled(false);
    }
    applyWireframe();
    applyHourLife();
    drawMinimap();
    refreshFrame();
    syncUrl(state);
    renderSculptBar();
    studioHudBridge.refresh();

    if (pendingSelectKey && current) {
      const targetKey = pendingSelectKey;
      pendingSelectKey = null;
      const match = current.buildings.find((b) => cellKeyFromWorld(b.x, b.z) === targetKey);
      if (match) openBuildingCard(match);
    }

    veil.classList.add('done');
    building = false;
    nextScene.removeAttribute('aria-disabled');
    setTimeout(() => {
      if (current && performance.now() - current.born > 800) {
        current.group.scale.setScalar(1);
      }
    }, 950);
  }

  setTimeout(() => {
    if (request !== generation) return;
    try {
      worker = new CityWorker();
      worker.onmessage = ({ data }: MessageEvent<{ packet?: CityPacket; error?: string }>) => {
        if (request !== generation) return;
        worker?.terminate();
        worker = null;
        if (data.packet) install(data.packet);
        else fail(data.error);
      };
      worker.onerror = (event) => {
        if (request !== generation) return;
        event.preventDefault();
        worker?.terminate();
        worker = null;
        // Certains hôtes interdisent les workers blob via leur CSP.
        install();
      };
      worker.postMessage(requested);
    } catch {
      worker?.terminate();
      worker = null;
      install();
    }
  }, 40);
}

/** Avance le ciel et les effets d'un coup, puis rend une image (GUI, mode still). */
function refreshFrame(): void {
  shownEra = -1;
  applyEra();
  const now = performance.now() / 1000;
  for (let i = 0; i < 80; i++) sky.update(0.05);
  kit.setInk(state.wireframe === 'ink', sky.nightMix);
  kit.setNight(state.lights ? sky.nightMix : 0);
  traffic.setNight(state.lights ? sky.nightMix : 0, kit.palette.nightGlow);
  applyPrint();
  sky.applyLights(sceneKit.sun, sceneKit.hemi, state.plinth && !state.shell);
  applyShellLook();
  stepStorm(4);
  stepEvents(4);
  applyNeonLook();
  applyHourLife();
  traffic.update(0.016);
  life.update(0.016);
  smoke.update(0.016);
  sparks.update(0.016);
  caveFog.update(0.016, now);
  shaftDust.update(0.016, now);
  lightShafts.update(0.016, now, sky.nightMix);
  rain.update(0.016);
  holo.update(0.016);
  applySurfaces();
  applyCloudParams();
  clouds.update(0.016, sky.nightMix, kit.palette);
  if (current) updateCranes(current.cranes, 0.016, life.portBusy);
  stepTrain(0.016);
  current?.metroShuttle?.update(0.016);
  nightSky.update(sky.nightMix);
  tintLabels();
  syncSection();
  stepImmersion(0.016);
  sceneKit.render();
  if (state.paper) paper.render(sceneKit.renderer, sky.nightMix, state.wireframe === 'ink', 0.05);
  document.body.classList.toggle('night', sky.nightMix > 0.5);
  waterMirror.setNight(sky.nightMix, state.section !== 'off' || state.wireframe === 'ink' || state.lighting !== 'studio');
  drawMinimap();
  syncUrl(state);
  studioHudBridge.refresh();
}

/** Pousse densité / étendue / hauteur des nuages vers le shader. */
function applyCloudParams(): void {
  clouds.setParams({
    density: state.cloudDensity,
    spread: state.cloudSpread,
    scale: state.cloudScale,
    height: state.cloudHeight,
    speed: state.cloudSpeed
  });
}

/** Intensité du bloom et visibilité holo selon nuit, néon et mode encre. */
function applyNeonLook(): void {
  const night = state.lights && eraBuilt(LAYER_YEAR.neon) ? sky.nightMix : 0;
  holo.setNight(state.neon && events.power > 0 ? night : 0);
  const ink = state.wireframe === 'ink';
  const studio = state.lighting === 'studio' && !ink;
  holo.setStudio(studio);
  sceneKit.setAo(studio && !construction.active);
  const punch = state.palette === 'blade' ? 1.15 : 0.72;
  sceneKit.setBloom(state.neon && night > 0.2 ? night * 0.58 * (ink ? 0.22 : 1) * punch * events.power : 0);
}

/** Grade PRINT : un mode, indépendant de la lumière studio. */
function applyPrint(): void {
  sceneKit.setPrint(state.print);
  sceneKit.setMiniature(state.miniature, state.miniatureFocus);
  sceneKit.setPrintGrade(sky.nightMix, performance.now() / 1000);
  sceneKit.setPrintParams(state.printMix, state.printScale, state.printContrast, state.printGrain);
}

function applySurfaces(): void {
  const bg = sceneKit.scene.background;
  const color = state.wireframe !== 'ink' && !construction.active;
  kit.surfaces.update(
    color && state.interiors,
    color && state.rain && !state.shell && state.wetSurfaces,
    sky.nightMix,
    Number(state.lights),
    state.neon,
    bg instanceof THREE.Color ? bg : rainSkyFallback,
    kit.palette.nightGlow
  );
}

function applyPalette(): void {
  kit.apply(state.palette);
  if (state.palette === 'blade') {
    if (state.sky === 'day') {
      state.sky = 'night';
      sky.setMode('night');
    }
    if (state.wireframe === 'ink') {
      state.wireframe = 'off';
      applyWireframe();
    }
  }
}

/** Affiche/masque arêtes, eau, vie, pluie, holos selon le mode filaire. */
function applyWireframe(): void {
  if (!current) return;
  const mode = state.wireframe;
  const building = construction.active;
  const hide = mode === 'ink' || building;
  const bargeCab = immersion.mode === 'barge';
  kit.inkMode = mode === 'ink';
  current.group.traverse((o) => {
    if (o.userData.annotation) o.visible = state.annotations && mode !== 'off' && !building;
    else if (o.userData.districtLabel) o.visible = !building && !walk.active && !immersion.mode;
    else if (o.userData.edges) o.visible = mode !== 'off' && !building;
    else if (o.userData.edgesHidden) o.visible = mode === 'ink' && !building;
    else if (o === current?.water) o.visible = mode !== 'ink' || bargeCab || events.waterLift > 0.05;
    else if (o.userData.water) o.visible = mode !== 'ink';
  });
  traffic.setHidden(hide);
  life.setHidden(hide && !bargeCab);
  smoke.setHidden(hide);
  caveFog.setHidden(hide);
  shaftDust.setHidden(hide);
  lightShafts.setHidden(hide);
  sparks.setHidden(hide);
  rain.setHidden(hide);
  holo.setHidden(hide);
  clouds.setHidden(false);
}

function currentEvent(): ReturnType<typeof resolveEvent> {
  return resolveEvent(state.event, eventHour(state.sky, state.hour, sky.nightMix), state.season);
}

function displayedWaterHeight(): number {
  // En présentation, l'eau affleure au-dessus des cellules basses du socle.
  return state.plinth && !shellShown() && state.section === 'off' && state.wireframe !== 'ink'
    ? waterHeight + 0.34
    : waterHeight;
}

/** Avance l'événement en cours et l'applique à l'eau, au brouillard, à l'éclairage et à la foule. */
function stepEvents(dt: number): void {
  events.set(currentEvent());
  events.setHidden(construction.active);
  events.update(dt, state.era);
  // Fin de chronologie : la montée des eaux climatique rejoint la crue de l'événement.
  const lift = Math.max(events.waterLift, eraFlood(state.era) * events.maxLift);
  waterHeight = WATER_LEVEL * STEP - 0.28 + lift;
  life.setWaterLift(lift);
  life.setMarket(events.current === 'market', state.era);
  traffic.setWaterHeight(waterHeight);
  const surfaceY = displayedWaterHeight();
  waterMirror.mesh.position.y = surfaceY + 0.04;
  if (current) {
    current.water.position.y = revealing
      ? THREE.MathUtils.lerp(0, surfaceY, THREE.MathUtils.smoothstep(construction.progress, 0.12, 0.42))
      : surfaceY;
    current.water.visible = state.wireframe !== 'ink' || immersion.mode === 'barge' || lift > 0.05;
  }
  const power = events.power;
  if (power < 1) {
    sceneKit.hemi.intensity *= 1 - 0.35 * sky.nightMix * (1 - power);
  }
  if (walk.active || immersion.mode) {
    const fog = sceneKit.scene.fog as THREE.Fog | null;
    if (fog && !state.shell) {
      fog.near = 30;
      fog.far = 150;
    }
  }
  if (events.fog > 0) {
    const fog = sceneKit.scene.fog as THREE.Fog | null;
    if (fog) {
      // La caméra orbitale est à 150 unités : la nappe doit tomber dans cette plage.
      const near = walk.active || immersion.mode ? 0.5 : 118;
      const far = walk.active || immersion.mode ? 22 : 178;
      fog.near += (near - fog.near) * events.fog;
      fog.far += (far - fog.far) * events.fog;
    }
  }
}

function stopConstruction(): void {
  if (!construction.active) return;
  construction.stop();
  endConstruction();
}

function endConstruction(): void {
  if (revealing) {
    revealing = false;
    plinth.position.y = 0;
    if (current) current.water.position.y = displayedWaterHeight();
  }
  applyWireframe();
  shownEra = -1;
  applyEra();
}

function startConstruction(record: boolean): void {
  if (!current || building) return;
  if (construction.active && !record) {
    stopConstruction();
    return;
  }
  setWalk(false);
  leaveImmersion();
  guiBridge.resetModes('walk');
  closeCard();
  current.born = performance.now() - 5000;
  current.group.scale.setScalar(1);
  construction.start();
  applyWireframe();
  zeppelin.setEnabled(false);
  if (record) recordWebm(sceneKit.renderer.domElement, BUILD_SECONDS + 1.5).catch(() => undefined);
}

function setWalk(on: boolean): boolean {
  if (on === walk.active) return on;
  if (on) {
    if (!current || building) return false;
    leaveImmersion();
    stopConstruction();
    sceneKit.setCinema(false);
    sceneKit.setSurveillance(false);
    sceneKit.setMultiView(false);
    document.body.classList.remove('mv');
    if (!walk.enter(current.walk)) return false;
    sceneKit.setPerspective(walk.camera);
  } else {
    walk.leave();
    sceneKit.setPerspective(null);
  }
  applyWireframe();
  document.body.classList.toggle('walking', on);
  closeCard();
  return on;
}

document.querySelectorAll<HTMLButtonElement>('#walk-pad button').forEach((b) => {
  const code = b.dataset.code ?? '';
  if (code === 'Escape') {
    b.addEventListener('click', leaveWalk);
    return;
  }
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    walk.press(code, true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) {
    b.addEventListener(ev, () => walk.press(code, false));
  }
});

const followPos = new THREE.Vector3();

function followPose(kind: FollowKind, i: number): THREE.Vector3 | null {
  if (kind === 'car') return traffic.pose(i, followPos);
  if (kind === 'train') {
    const wagon = current?.train?.wagons[0];
    return wagon ? followPos.copy(wagon.position) : null;
  }
  if (kind === 'none') return null;
  return life.pose(kind, i, followPos);
}

function setFollow(kind: FollowKind, index: number): boolean {
  if (kind === 'none') {
    sceneKit.stopFollow();
    return false;
  }
  if (!followPose(kind, index)) return false;
  leaveImmersion();
  setWalk(false);
  guiBridge.resetModes('walk');
  sceneKit.setCinema(false);
  sceneKit.setSurveillance(false);
  sceneKit.setMultiView(false);
  document.body.classList.remove('mv');
  sceneKit.follow(() => followPose(kind, index));
  return true;
}

function leaveWalk(): void {
  if (!setWalk(false)) guiBridge.resetModes('walk');
}

function immersionOverlayOpen(): boolean {
  return commandRoot.classList.contains('open') || compareRoot.classList.contains('open')
    || atlasEl.classList.contains('open') || Boolean(gpuWarning?.classList.contains('open'));
}

function trainWagon(): THREE.Mesh | null {
  if (!current?.train || construction.active || !eraBuilt(LAYER_YEAR.train)) return null;
  return current.train.wagons[0] ?? null;
}

function stepTrain(dt: number): void {
  if (!current?.train) return;
  updateTrain(current.train, dt);
  current.train.group.visible = trainWagon() !== null;
}

function readMount(mode: 'train' | 'barge'): boolean {
  if (mode === 'barge') return eraBuilt(LAYER_YEAR.harbor) && life.bargeBow(mount);
  const wagon = trainWagon();
  if (!wagon) return false;
  wagon.updateWorldMatrix(true, false);
  mount.copy(wagon.matrixWorld);
  return true;
}

function stepImmersion(dt: number): void {
  if (!immersion.mode || !current) return;
  if (immersion.mode === 'drone') {
    immersion.fly(current.walk, dt, waterHeight, reducedMotion.matches, immersionOverlayOpen());
  } else if (readMount(immersion.mode)) {
    immersion.ride(mount, immersion.mode === 'barge', reducedMotion.matches ? 0 : dt);
  } else {
    leaveImmersion();
  }
}

function refreshImmersionCopy(): void {
  if (!immersionHud) return;
  const fr = state.lang === 'fr';
  const label = immersionHud.querySelector('[data-immersion-name]');
  const hint = immersionHud.querySelector('[data-immersion-hint]');
  const exit = immersionHud.querySelector('[data-immersion-exit]');
  if (label) label.textContent = immersion.mode ? IMMERSION_LABELS[state.lang][immersion.mode] : '';
  if (hint) hint.textContent = fr
    ? 'ZQSD pour voler · Flèches ou glisser pour viser · Espace ↑ · X ↓ · Maj accélère'
    : 'WASD to fly · Arrows or drag to look · Space ↑ · X ↓ · Shift boosts';
  if (exit) exit.textContent = fr ? 'Quitter · Échap' : 'Exit · Esc';
  const touchLabels = fr
    ? ['À gauche', 'Avancer', 'Reculer', 'À droite', 'Monter', 'Descendre']
    : ['Left', 'Forward', 'Back', 'Right', 'Ascend', 'Descend'];
  immersionHud.querySelectorAll<HTMLButtonElement>('[data-flight]').forEach((button, i) => {
    button.setAttribute('aria-label', touchLabels[i]);
  });
}

function setImmersion(mode: ImmersiveView): boolean {
  if (immersionMessage) immersionMessage.hidden = true;
  const available = mode === 'train' ? trainWagon() !== null
    : mode === 'barge' ? eraBuilt(LAYER_YEAR.harbor) && state.life && life.bargeCount > 0
      : true;
  if (!current || building || !available) {
    if (immersionMessage) {
      const fr = state.lang === 'fr';
      immersionMessage.textContent = building
        ? (fr ? 'La ville est en cours de dessin.' : 'The city is being drawn.')
        : mode === 'barge'
          ? (fr ? 'Aucune barge disponible. Vérifiez le port, l’option Vie et l’époque.' : 'No barge available. Check the harbor, Life and the era.')
          : (fr ? 'Aucun train disponible à cette époque ou sur ce tirage.' : 'No train available in this era or draw.');
      immersionMessage.hidden = false;
    }
    return false;
  }
  leaveWalk();
  stopConstruction();
  if (sculptUI.isOpen) {
    setSculpt(false);
    guiBridge.resetModes('sculpt');
  }
  closeCard();
  sceneKit.setCinema(false);
  sceneKit.setSurveillance(false);
  sceneKit.setMultiView(false);
  guiBridge.resetModes('tour');
  document.body.classList.remove('mv');
  immersion.enter(mode);
  applyWireframe();
  if (mode === 'barge') life.update(0);
  stepImmersion(0);
  if (!immersion.mode) return false;
  sceneKit.setPerspective(immersion.camera);
  if (immersionHud) {
    immersionHud.dataset.mode = mode;
    immersionHud.hidden = false;
  }
  refreshImmersionCopy();
  queueMicrotask(() => {
    if (immersion.mode) sceneKit.renderer.domElement.focus({ preventScroll: true });
  });
  return true;
}

function leaveImmersion(): void {
  if (immersionMessage) immersionMessage.hidden = true;
  if (!immersion.mode) return;
  immersion.leave();
  sceneKit.setPerspective(null);
  const restoreFocus = document.activeElement === sceneKit.renderer.domElement || immersionHud?.contains(document.activeElement);
  if (immersionHud) immersionHud.hidden = true;
  applyWireframe();
  if (restoreFocus) studioRoot.querySelector<HTMLButtonElement>('[data-tab="camera"]')?.focus();
}

function leavePerspective(): void {
  leaveWalk();
  leaveImmersion();
}

sceneKit.renderer.domElement.tabIndex = -1;
immersionHud?.querySelector('[data-immersion-exit]')?.addEventListener('click', leaveImmersion);
immersionHud?.querySelectorAll<HTMLButtonElement>('[data-flight]').forEach((button) => {
  const code = button.dataset.flight ?? '';
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    immersion.press(code, true);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(event, () => immersion.press(code, false));
  }
});

function closeCard(): void {
  cardBuilding = null;
  highlight.visible = false;
  cardEl.classList.remove('open');
}

function renderSculptBar(): void {
  const copy = t();
  const editCount = countEdits(decodeEdits(state.edits));
  sculptUI.renderBar(
    {
      tools: copy.sculptTools,
      undo: copy.sculptUndo,
      redo: copy.sculptRedo,
      clear: copy.sculptClear,
      close: copy.close
    },
    {
      editCount,
      canUndo: editHistory.canUndo,
      canRedo: editHistory.canRedo
    },
    {
      onTool: (tool) => {
        sculptUI.setTool(tool);
        if (tool !== 'inspect') closeCard();
        renderSculptBar();
      },
      onRadius: (r) => {
        sculptUI.setRadius(r);
        renderSculptBar();
      },
      onUndo: undoEdits,
      onRedo: redoEdits,
      onClear: clearEdits,
      onClose: () => {
        setSculpt(false);
        guiBridge.resetModes('sculpt');
      }
    }
  );
}

function setSculpt(on: boolean): void {
  if (on) {
    if (state.section !== 'off') {
      state.section = 'off';
      syncSection();
      syncUrl(state);
    }
    leavePerspective();
    stopConstruction();
    closeCard();
    sceneKit.setCinema(false);
    sceneKit.setSurveillance(false);
    sceneKit.setMultiView(false);
    document.body.classList.remove('mv');
  }
  sculptUI.setOpen(on);
  renderSculptBar();
}

function commitEdits(encoded: string, reselectKey?: string): boolean {
  if (encoded === state.edits) return false;
  state.edits = encoded;
  editHistory.push(encoded);
  pendingSelectKey = reselectKey ?? null;
  renderSculptBar();
  regenerate();
  return true;
}

function undoEdits(): void {
  const prev = editHistory.undo();
  if (prev === null) return;
  state.edits = prev;
  pendingSelectKey = null;
  renderSculptBar();
  regenerate();
}

function redoEdits(): void {
  const next = editHistory.redo();
  if (next === null) return;
  state.edits = next;
  pendingSelectKey = null;
  renderSculptBar();
  regenerate();
}

function clearEdits(): void {
  if (!state.edits) return;
  commitEdits('');
}

function mutateBuilding(hit: Building, action: BuildingAction): void {
  const key = cellKeyFromWorld(hit.x, hit.z);
  const next = applyBuildingMutation(decodeEdits(state.edits), key, action, hit.style);
  commitEdits(encodeEdits(next), action === 'demolish' ? undefined : key);
}

function openBuildingCard(hit: Building): void {
  if (!current) return;
  const copy = t();
  cardBuilding = hit;
  const info = buildingCard(state.seed, state.variant, hit);
  const title = current.districts.find((d) => d.id === hit.district)?.title;
  const rows: Array<[string, string]> = [
    [copy.cardDistrict, title ?? mapLabel(copy.districtNames, hit.district)],
    [copy.cardStyle, mapLabel(copy.styles, hit.style)],
    [copy.cardHeight, `${info.meters} m`],
    [copy.cardFloors, String(hit.floors)],
    [copy.cardYear, String(info.year)],
    [copy.cardPeople, String(info.people)]
  ];
  const h = document.createElement('h2');
  h.textContent = info.name;
  const dl = document.createElement('dl');
  for (const [k, v] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.append(dt, dd);
  }
  const bKey = cellKeyFromWorld(hit.x, hit.z);
  const curEdit = decodeEdits(state.edits).buildings[bKey];
  const actions = document.createElement('div');
  actions.className = 'bcard-actions';
  const defs: Array<[BuildingAction, string, boolean]> = [
    ['cycleStyle', copy.cardCycleStyle, Boolean(curEdit?.style)],
    ['grow', copy.cardGrow, (curEdit?.floorDelta ?? 0) > 0],
    ['shrink', copy.cardShrink, (curEdit?.floorDelta ?? 0) < 0],
    ['landmark', copy.cardLandmark, Boolean(curEdit?.landmark)],
    ['demolish', copy.cardDemolish, Boolean(curEdit?.demolish)],
    ['reset', copy.cardReset, false]
  ];
  for (const [action, label, active] of defs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    if (active) btn.className = 'on';
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      mutateBuilding(hit, action);
    });
    actions.appendChild(btn);
  }
  cardEl.replaceChildren(h, dl, actions);
  cardEl.classList.add('open');
  highlight.box.min.fromArray(hit.min);
  highlight.box.max.fromArray(hit.max);
  if (sectionCut.plane) {
    const { normal, constant } = sectionCut.plane;
    for (const axis of ['x', 'y', 'z'] as const) {
      if (normal[axis] > 0) highlight.box.min[axis] = Math.max(highlight.box.min[axis], -constant);
      if (normal[axis] < 0) highlight.box.max[axis] = Math.min(highlight.box.max[axis], constant);
    }
  }
  highlight.visible = true;
}

/** Clic sans glisser sur la ville : fiche du bâtiment visé ou coup de pinceau en mode sculpture. */
{
  const dom = sceneKit.renderer.domElement;
  let down: { x: number; y: number; t: number } | null = null;
  const ray = new THREE.Raycaster();
  const rayFromEvent = (e: PointerEvent): THREE.Ray => {
    const r = dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2
    );
    ray.setFromCamera(ndc, sceneKit.activeCamera);
    return ray.ray;
  };
  dom.addEventListener('pointermove', (e) => {
    if (sculptUI.activeTool === 'inspect' || !current || building || construction.active || walk.active || sceneKit.multiViewActive) {
      sculptUI.hover(null);
      return;
    }
    sculptUI.hover(pickGridCell(rayFromEvent(e), current.heights));
  });
  dom.addEventListener('pointerleave', () => sculptUI.hover(null));
  dom.addEventListener('pointerdown', (e) => {
    down = e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  });
  dom.addEventListener('pointerup', (e) => {
    const start = down;
    down = null;
    if (!start || !current || building || construction.active || immersion.mode || sceneKit.multiViewActive) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5 || performance.now() - start.t > 500) return;
    const worldRay = rayFromEvent(e);
    const activeTool = sculptUI.activeTool;
    if (activeTool !== 'inspect') {
      const cell = pickGridCell(worldRay, current.heights);
      if (!cell) return;
      const next = applyBrushEdit(decodeEdits(state.edits), activeTool, cell.ix, cell.iz, sculptUI.brushRadius);
      if (commitEdits(encodeEdits(next)) && state.sound) ambience.sculptStroke();
      return;
    }
    const standing = state.era > 0 ? current.buildings.filter((b) => eraBuilt(b.year)) : current.buildings;
    const hit = pickBuilding(standing, worldRay, sectionCut.plane);
    if (!hit) {
      closeCard();
      return;
    }
    openBuildingCard(hit);
  });
}

function closeAtlas(): void {
  atlasEl.classList.remove('open');
}

function toggleAtlas(): void {
  if (atlasEl.classList.toggle('open')) {
    const copy = t();
    renderAtlas(
      atlasEl,
      { title: copy.atlasTitle, empty: copy.atlasEmpty, remove: copy.atlasRemove, close: copy.close },
      (query) => {
        closeAtlas();
        openLink(query);
      },
      closeAtlas
    );
  }
}

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  closeAtlas();
  closeCard();
  if (sculptUI.isOpen) {
    setSculpt(false);
    guiBridge.resetModes('sculpt');
  }
  sceneKit.stopFollow();
});

const overlayPaper = (r: THREE.WebGLRenderer): void => {
  if (state.paper) paper.render(r, sky.nightMix, state.wireframe === 'ink', 1, true);
};

function saveToAtlas(): boolean {
  let thumb = '';
  highlight.visible = false;
  sceneKit.capture(640, 400, (src) => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    c.getContext('2d')?.drawImage(src, 0, 0, c.width, c.height);
    thumb = c.toDataURL('image/jpeg', 0.8);
  }, overlayPaper);
  highlight.visible = cardEl.classList.contains('open');
  return addToAtlas({
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: cityName(state.seed),
    seed: state.variant > 0 ? `${state.seed} #${state.variant}` : state.seed,
    query: shareQuery(sceneKit.getView()),
    thumb,
    date: Date.now()
  });
}

function cityMeta(): string {
  return [
    mapLabel(t().styles, state.style),
    formatClock(state.hour),
    mapLabel(t().seasons, state.season)
  ].join('  ·  ');
}

function capturePoster(): PosterPrint {
  const model = current;
  if (!model || building) throw new Error('no city');
  stopConstruction();
  const copy = t();
  let out: HTMLCanvasElement | null = null;
  const highlightWasVisible = highlight.visible;
  highlight.visible = false;
  try {
    sceneKit.capture(VIEW_W, VIEW_H, (view) => {
      const standing = state.era > 0 ? { ...model, buildings: model.buildings.filter((b) => eraBuilt(b.year)) } : model;
      out = drawPoster(view, standing, {
        brand: copy.plateBrand,
        name: galleryMap(state.map)?.name ?? cityName(state.seed),
        seed: state.variant > 0 ? `${state.seed} #${state.variant}` : state.seed,
        meta: cityMeta(),
        mapCredit: galleryMap(state.map) ? PRINT_MAP_CREDIT : undefined,
        plan: copy.posterPlan,
        section: copy.posterSection,
        legend: copy.posterLegend,
        figures: copy.posterFigures,
        items: {
          water: copy.minimapWater,
          road: copy.minimapRoad,
          rail: copy.minimapRail,
          metro: copy.minimapMetro,
          train: copy.minimapTrain
        },
        stats: {
          buildings: copy.statBuildings,
          tallest: copy.statTallest,
          bridges: copy.statBridges,
          markets: copy.statMarkets,
          districts: copy.statDistricts,
          metro: copy.statMetro
        }
      }, { night: sky.nightMix > 0.5, ink: state.wireframe === 'ink' });
    }, overlayPaper);
  } finally {
    highlight.visible = highlightWasVisible;
  }
  if (!out) throw new Error('poster');
  return { canvas: out, filename: `${plateSlug(cityName(state.seed), state.seed)}-a3.png` };
}

async function makePoster(): Promise<void> {
  await savePoster(capturePoster());
}

async function export3d(kind: 'glb' | 'stl'): Promise<void> {
  if (!current || building) throw new Error('no city');
  const blob = kind === 'glb' ? await exportGLB(current, kit) : await exportSTL(current, kit);
  await download(blob, `${plateSlug(cityName(state.seed), state.seed)}.${kind}`);
}

async function exportSvg(): Promise<void> {
  if (!current || building) throw new Error('no city');
  const { renderSvg } = await import('./ui/exportSvg');
  if (!current || building) throw new Error('no city');
  stopConstruction();
  syncSection();
  const name = cityName(state.seed);
  const canvas = sceneKit.renderer.domElement;
  const svg = renderSvg({
    city: current.group,
    shell: shellShown(),
    camera: sceneKit.activeCamera,
    width: canvas.clientWidth,
    height: canvas.clientHeight,
    title: name,
    annotations: state.annotations,
    plane: sectionCut.plane,
    cap: sectionCut.cap,
    hatch: sectionCut.hatch
  });
  await download(new Blob([svg], { type: 'image/svg+xml' }), `${plateSlug(name, state.seed)}.svg`);
}

document.querySelectorAll<HTMLSpanElement>('#mv-labels span').forEach((sp) => {
  sp.addEventListener('click', () => {
    const v = sp.dataset.view as ViewPreset | undefined;
    if (v) sceneKit.setPreset(v);
  });
});

/** Ouvre une ville partagée sans recharger la page. */
function openLink(query: string, reveal = false): void {
  postcard?.cancel();
  leavePerspective();
  stopConstruction();
  const lang = state.lang;
  setQuery(query);
  Object.assign(state, defaultState(), { lang });
  applyBootState(state);
  editHistory.reset(state.edits);
  setActiveLang(state.lang);
  applyClockAndSeason();
  applyPalette();
  applyWireframe();
  traffic.setEnabled(state.traffic);
  life.setEnabled(state.life);
  holo.setEnabled(state.neon);
  rain.setEnabled(state.rain);
  clouds.setEnabled(state.clouds);
  smoke.setEnabled(state.smoke);
  sparks.setEnabled(state.smoke);
  ambience.setEnabled(state.sound);
  fpsEl.classList.toggle('open', state.fps);
  applyShellState();
  if (state.section !== 'off' && sculptUI.isOpen) {
    setSculpt(false);
    guiBridge.resetModes('sculpt');
  }
  applyNeonLook();
  sceneKit.setCinema(false);
  sceneKit.setSurveillance(false);
  sceneKit.setMultiView(false);
  document.body.classList.remove('mv');
  sceneKit.resetView();
  sceneKit.setRotation(state.rotation, state.orbitSpeed);
  const cam = readCam();
  if (cam) sceneKit.setView(cam);
  else if (state.plinth) frameMaquette();
  revealNext = reveal;
  mapOpen = false;
  setTimeout(() => bindGUI(), 0);
  regenerate();
}
onExternalQuery(openLink);

function bindGUI(): void {
  const handlers: GUIHandlers = {
    regenerate,
    paletteChanged: () => {
      applyPalette();
      refreshFrame();
    },
    skyChanged: () => {
      sky.setMode(state.sky);
      sky.setHour(state.hour);
      refreshFrame();
    },
    hourChanged: () => {
      if (state.sky !== 'clock') state.sky = 'clock';
      sky.setMode(state.sky);
      sky.setHour(state.hour);
      applyHourLife();
      refreshFrame();
    },
    sceneChanged: (id: string) => {
      applyScene(state, id);
      editHistory.reset(state.edits);
      applyClockAndSeason();
      applyPalette();
      applyWireframe();
      holo.setEnabled(state.neon);
      rain.setEnabled(state.rain);
      clouds.setEnabled(state.clouds);
      smoke.setEnabled(state.smoke);
      sparks.setEnabled(state.smoke);
      applyShellState();
      applyNeonLook();
      regenerate();
    },
    seasonChanged: () => {
      sky.setSeason(state.season);
      kit.setSeason(state.season);
      refreshFrame();
    },
    lookChanged: () => {
      const { regen } = applyLook(state, state.look);
      applyClockAndSeason();
      applyPalette();
      applyWireframe();
      holo.setEnabled(state.neon);
      rain.setEnabled(state.rain);
      clouds.setEnabled(state.clouds);
      smoke.setEnabled(state.smoke);
      sparks.setEnabled(state.smoke);
      applyShellState();
      if (regen) regenerate();
      else refreshFrame();
    },
    rotationChanged: () => {
      sceneKit.setRotation(state.rotation, state.orbitSpeed);
      syncUrl(state);
    },
    trafficChanged: (v) => {
      traffic.setEnabled(v);
      refreshFrame();
    },
    lifeChanged: (v) => {
      life.setEnabled(v);
      refreshFrame();
    },
    greeneryChanged: () => regenerate(),
    lightsChanged: () => regenerate(),
    neonChanged: (v) => {
      holo.setEnabled(v);
      applyNeonLook();
      refreshFrame();
    },
    lightingChanged: () => {
      applyNeonLook();
      refreshFrame();
    },
    printChanged: () => {
      applyPrint();
      refreshFrame();
    },
    confirmStudio: () => confirmStudio(),
    cloudsChanged: (v) => {
      clouds.setEnabled(v);
      refreshFrame();
    },
    cloudsParamsChanged: () => {
      applyCloudParams();
      refreshFrame();
    },
    smokeChanged: (v) => {
      smoke.setEnabled(v);
      sparks.setEnabled(v);
      refreshFrame();
    },
    stormChanged: () => {
      refreshFrame();
    },
    rainChanged: (v) => {
      rain.setEnabled(v);
      refreshFrame();
    },
    surfacesChanged: () => refreshFrame(),
    fpsChanged: (v) => {
      fpsEl.classList.toggle('open', v);
      if (!v) fpsEl.textContent = '-- FPS';
      syncUrl(state);
    },
    qualityChanged: (mode) => {
      saveQualityMode(mode);
      sceneKit.setQualityMode(mode);
      refreshFrame();
    },
    surveillanceChanged: (on: boolean) => {
      if (on) leavePerspective();
      sceneKit.setSurveillance(on);
      if (!on) refreshFrame();
    },
    soundChanged: (v) => {
      ambience.setEnabled(v);
      syncUrl(state);
    },
    shellChanged: () => toggleShell(),
    zeppelinChanged: (v) => {
      zeppelin.setEnabled(v);
      refreshFrame();
    },
    paperChanged: () => {
      refreshFrame();
    },
    annotationsChanged: () => {
      applyWireframe();
      refreshFrame();
    },
    wireframeChanged: () => {
      applyWireframe();
      refreshFrame();
    },
    presetChanged: (id: ViewPreset) => {
      leavePerspective();
      dropCam();
      sceneKit.setPreset(id);
    },
    eventChanged: () => refreshFrame(),
    sectionChanged: () => {
      if (state.section !== 'off') {
        leaveImmersion();
        stopConstruction();
        closeCard();
        if (sculptUI.isOpen) {
          setSculpt(false);
          guiBridge.resetModes('sculpt');
        }
      }
      syncSection();
      syncUrl(state);
      guiBridge.syncSection();
      studioHudBridge.refresh();
    },
    walkChanged: setWalk,
    sculptChanged: setSculpt,
    editsUndo: undoEdits,
    editsRedo: redoEdits,
    followChanged: setFollow,
    construct: startConstruction,
    eraChanged: (final: boolean) => {
      if (eraSweep) {
        eraSweep = null;
        guiBridge.setEra(state.era, false);
      }
      applyEra();
      if (final) {
        syncUrl(state);
        refreshFrame();
      }
    },
    eraSweep: toggleEraSweep,
    atlasSave: saveToAtlas,
    atlasToggle: toggleAtlas,
    poster: makePoster,
    export3d,
    exportSvg,
    cinemaChanged: (on: boolean) => {
      if (on) leavePerspective();
      sceneKit.setCinema(on);
    },
    multiviewChanged: (on) => {
      if (on) leavePerspective();
      sceneKit.setMultiView(on);
      document.body.classList.toggle('mv', on);
    },
    recordWebm: () => {
      recordWebm(sceneKit.renderer.domElement, 8).catch(() => undefined);
    },
    openLink,
    copyLink: async () => {
      try {
        if (!navigator.clipboard?.writeText) return false;
        await navigator.clipboard.writeText(shareLink(sceneKit.getView()));
        return true;
      } catch {
        return false;
      }
    },
    fit: () => {
      leavePerspective();
      if (current) sceneKit.fitTo(current.group);
    },
    resetView: () => {
      leavePerspective();
      sceneKit.resetView();
    },
    savePNG: () =>
      savePNG(sceneKit.renderer, sceneKit.scene, sceneKit.activeCamera, 2, (r) => {
        if (state.paper) paper.render(r, sky.nightMix, state.wireframe === 'ink', 1, true);
      }, () => {
        sceneKit.syncComposer();
        sceneKit.render();
      }, {
        brand: t().plateBrand,
        name: galleryMap(state.map)?.name ?? cityName(state.seed),
        meta: cityMeta(),
        mapCredit: galleryMap(state.map) ? PRINT_MAP_CREDIT : undefined,
        seed: state.seed,
        night: sky.nightMix > 0.5
      }),
    langChanged: () => {
      setActiveLang(state.lang);
      refreshEraStamp();
      refreshImmersionCopy();
      refreshCityPlate();
      renderSculptBar();
      syncUrl(state);
      setTimeout(() => bindGUI(), 0);
    }
  };
  setupGUI(guiRoot, state, handlers);
  setupStudioHud(studioRoot, commandRoot, compareRoot, state, handlers, {
    postcard: recordPostcard,
    posterPreview: () => previewPoster(capturePoster, state.lang),
    view: () => sceneKit.getView(),
    position: () => pathPosition,
    seek: (path, seconds) => {
      const view = sampleCameraPath(path, seconds);
      if (view && sceneKit.getView()) {
        sceneKit.setCinema(false);
        sceneKit.stopFollow();
        pathPosition = seconds;
        sceneKit.setView(view);
      }
    },
    playing: () => Boolean(pathRun),
    report: () => state.cameraPath === measuredPath ? pathReport : '',
    stop: stopCameraPath,
    play: path => {
      if (building || !sceneKit.getView() || path.views.length < 2) return;
      sceneKit.setCinema(false);
      sceneKit.stopFollow();
      sceneKit.setView(path.views[0]);
      pathReport = '';
      pathPosition = 0;
      pathRun = { path, start: 0, last: 0, frames: [], triangles: 0, calls: 0,
        autoReset: sceneKit.renderer.info.autoReset };
      sceneKit.renderer.info.autoReset = false;
    },
    capture: () => {
      leaveImmersion();
      sceneKit.render();
      overlayPaper(sceneKit.renderer);
      return sceneKit.renderer.domElement.toDataURL('image/png');
    },
    immersive: setImmersion
  });
}

bindGUI();

applyPalette();
applyClockAndSeason();
sceneKit.setRotation(state.rotation, state.orbitSpeed);
if (initialCam) sceneKit.setView(initialCam);
if (state.shell) {
  ensureShell();
  caveFog.setShell(true);
  shaftDust.setShell(true);
  lightShafts.setShell(true);
}
regenerate();

const clock = new THREE.Timer();
let fpsAcc = 0;
let fpsFrames = 0;
const stopReveal = (): void => { if (revealing) stopConstruction(); };
document.addEventListener('pointerdown', stopReveal, { capture: true });
document.addEventListener('keydown', stopReveal, { capture: true });
document.addEventListener('click', stopReveal, { capture: true });
reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) stopReveal(); });

const EASE_C1 = 1.70158;
const EASE_C3 = EASE_C1 + 1;

let lastFrameMs = 0;

/** Boucle rAF : caméra, ciel, trafic, effets, rendu. */
function animate(): void {
  requestAnimationFrame(animate);
  const maxFps = sceneKit.getQualityProfile().maxFps;
  if (maxFps > 0 && !pathRun) {
    const nowMs = performance.now();
    if (nowMs - lastFrameMs < 1000 / maxFps - 1) return;
    lastFrameMs = nowMs;
  }
  clock.update();
  if (building) return;
  const raw = clock.getDelta();
  const dt = Math.min(raw, 0.05);

  if (state.fps) {
    fpsAcc += raw;
    fpsFrames++;
    if (fpsAcc >= 0.5) {
      fpsEl.textContent = `${Math.round(fpsFrames / fpsAcc)} FPS`;
      fpsAcc = 0;
      fpsFrames = 0;
    }
  }

  if (current && state.section === 'off' && !state.plinth && !reducedMotion.matches) {
    const t = (performance.now() - current.born) / 700;
    if (t < 1) {
      const p = t - 1;
      const s = Math.max(0.001, 1 + EASE_C3 * p * p * p + EASE_C1 * p * p);
      current.group.scale.setScalar(s);
    } else if (current.group.scale.x !== 1) {
      current.group.scale.setScalar(1);
    }
  }

  if (current && (state.plinth || reducedMotion.matches) && current.group.scale.x !== 1) {
    current.group.scale.setScalar(1);
  }
  if (!pathRun && current) sceneKit.adapt(raw);
  sceneKit.update();
  // Temps réel : la durée du chantier doit coller à celle de la vidéo, même à bas FPS.
  if (construction.update(Math.min(raw, 0.5))) endConstruction();
  sceneKit.tickFly(dt);
  sceneKit.tickFollow(dt);
  sceneKit.tickCinema(dt);
  sceneKit.tickSurveillance(dt);
  document.body.classList.toggle('surv', sceneKit.surveillanceActive);
  sky.update(dt);
  kit.setInk(state.wireframe === 'ink', sky.nightMix);
  kit.setNight(state.lights ? sky.nightMix : 0);
  traffic.setNight(state.lights ? sky.nightMix : 0, kit.palette.nightGlow);
  applyPrint();
  sky.applyLights(sceneKit.sun, sceneKit.hemi, state.plinth && !state.shell);
  applyShellLook();
  stepStorm(dt);
  stepEraSweep(raw);
  stepPostcard();
  stepEvents(dt);
  applyNeonLook();
  applyHourLife();
  walk.update(dt, waterHeight);
  applySurfaces();
  traffic.update(dt);
  life.update(dt);
  smoke.update(dt);
  const nowSec = performance.now() / 1000;
  caveFog.update(dt, nowSec);
  shaftDust.update(dt, nowSec);
  lightShafts.update(dt, nowSec, sky.nightMix);
  sparks.update(dt);
  rain.update(dt);
  holo.update(dt);
  applyCloudParams();
  clouds.update(dt, sky.nightMix, kit.palette);
  if (current) {
    updateCranes(current.cranes, dt, life.portBusy);
    const cranesUp = eraBuilt(LAYER_YEAR.cranes);
    for (const c of current.cranes) c.group.visible = cranesUp;
  }
  stepTrain(dt);
  current?.metroShuttle?.update(dt);
  if (current?.metroShuttle) current.metroShuttle.group.visible = eraBuilt(LAYER_YEAR.shuttle);
  nightSky.update(sky.nightMix);
  if (state.zeppelin) zeppelin.update(dt);
  tintLabels();
  syncSection();
  stepImmersion(dt);
  const run = pathRun;
  const now = performance.now();
  if (run && (!sceneKit.getView() || sceneKit.cinemaActive || document.hidden)) stopCameraPath();
  if (run && pathRun) {
    if (!run.start) run.start = now;
    if (run.last) run.frames.push(now - run.last);
    run.last = now;
    const position = Math.min(run.path.duration, (now - run.start) / 1000);
    const displayed = Math.floor(position * 10) / 10;
    if (displayed !== pathPosition) {
      pathPosition = displayed;
      const slider = studioRoot.querySelector<HTMLInputElement>('[data-path-seek]');
      const output = studioRoot.querySelector('[data-path-time]');
      if (slider) slider.value = String(displayed);
      if (output) output.textContent = `${displayed} s`;
    }
    const view = sampleCameraPath(run.path, position);
    if (view) sceneKit.setView(view);
    sceneKit.renderer.info.reset();
  }
  sceneKit.render();
  if (state.paper) paper.render(sceneKit.renderer, sky.nightMix, state.wireframe === 'ink', dt);
  if (run && pathRun) {
    const info = sceneKit.renderer.info.render;
    run.triangles = Math.max(run.triangles, info.triangles);
    run.calls = Math.max(run.calls, info.calls);
    if (now - run.start >= run.path.duration * 1000) {
      run.frames.sort((a,b) => a-b);
      const p95 = run.frames[Math.ceil(run.frames.length * 0.95) - 1];
      measuredPath = state.cameraPath;
      pathReport = `p95 ${p95.toFixed(1)} ms · ${run.triangles} triangles max · ${run.calls} ${state.lang === 'fr' ? 'appels max' : 'calls max'}`;
      stopCameraPath();
    }
  }
  document.body.classList.toggle('night', sky.nightMix > 0.5);
  ambience.setNight(sky.nightMix);
  if (ambience.active) {
    const train = trainWagon()?.getWorldPosition(trainAudioPosition) ?? null;
    ambience.updateSpatial(sceneKit.activeCamera, dt, walk.active, train,
      !construction.active && eraBuilt(LAYER_YEAR.harbor), neonAudio, marketAudio);
  }
  waterMirror.setNight(sky.nightMix, state.section !== 'off' || state.wireframe === 'ink' || state.lighting !== 'studio');
  drawMinimap();
}

function confirmStudio(): Promise<boolean> {
  const el = document.getElementById('gpu-warn');
  if (!el) return Promise.resolve(false);
  el.classList.add('open');
  return new Promise((resolve) => {
    const ok = document.getElementById('gpu-warn-ok');
    const no = document.getElementById('gpu-warn-no');
    const finish = (value: boolean) => {
      el.classList.remove('open');
      el.removeEventListener('click', onBackdrop);
      ok?.removeEventListener('click', onOk);
      no?.removeEventListener('click', onNo);
      resolve(value);
    };
    const onOk = () => finish(true);
    const onNo = () => finish(false);
    const onBackdrop = (e: Event) => {
      if (e.target === el) finish(false);
    };
    ok?.addEventListener('click', onOk);
    no?.addEventListener('click', onNo);
    el.addEventListener('click', onBackdrop);
  });
}

function applyHourLife(): void {
  const pulse = civicFromState(state, sky.nightMix);
  const ev = currentEvent();
  const cars = pulse.traffic * eraPresence(state.era, LAYER_YEAR.cars, 18);
  const peds = ev === 'market' ? 1 : ev === 'flood' ? pulse.peds * 0.2 : pulse.peds;
  traffic.setBusy(state.traffic ? cars : 0);
  life.setBusy(state.life ? peds : 0, state.life ? pulse.drones * eraPresence(state.era, LAYER_YEAR.drones, 8) : 0);
  if (state.sound) ambience.setPulse(pulse.audio);
}

function neonAudio(p: { x: number; z: number }): number {
  if (!state.neon || !state.lights || !holo.group.visible || !eraBuilt(LAYER_YEAR.neon)) return 0;
  return sky.nightMix * events.grid.at(p.x, p.z);
}

function marketAudio(p: { year?: number }): number {
  if (construction.active || !state.life || (p.year && !eraBuilt(p.year))) return 0;
  return events.current === 'market' ? 1 : civicFromState(state, sky.nightMix).peds * 0.3;
}

function tintLabels(): void {
  if (!current || current.labels.length === 0) return;
  labelInkColor(tmpInk, state.wireframe === 'ink', sky.nightMix, kit.line.color);
  for (const l of current.labels) {
    (l.material as THREE.SpriteMaterial).color.copy(tmpInk);
  }
}

animate();

if (state.fps) fpsEl.classList.add('open');

if (new URLSearchParams(getQuery()).has('debug')) {
  (window as unknown as Record<string, unknown>).__city = () => ({
    gridSize: GRID, generatedByWorker,
    mapWater: current?.minimapWater.reduce((a,b) => a+b, 0),
    mapRoads: current?.minimapRoads.reduce((a,b) => a+b, 0),
    children: current?.group.children.length,
    labels: current?.labels.length,
    quays: current?.quays,
    berths: current?.berths.length,
    cranes: current?.cranes.length,
    stacks: current?.stacks.length,
    portBusy: Number(life.portBusy.toFixed(2)),
    convoys: life.portDebug,
    berthKeys: current?.berths.map((b) => `${b.axis}:${b.line}:${b.u.toFixed(2)}`),
    laneKeys: current?.waterLanes.map((l) => `${l.axis}:${l.line}:${l.from}-${l.to}`),
    bridges: current?.bridges,
    topology: state.topology,
    viaducts: current?.viaducts,
    arcologyDecks: current?.arcologyDecks,
    skyBuildings: current?.skyBuildings,
    editCount: current?.editCount,
    hour: state.hour,
    season: state.season,
    look: state.look,
    name: cityName(state.seed),
    districts: current?.districts.map((d) => d.title),
    print: state.print,
    printMix: state.printMix,
    printScale: state.printScale,
    printContrast: state.printContrast,
    printGrain: state.printGrain,
    riverPts: current?.riverPath.length,
    markets: current?.markets,
    barges: life.counts.barges,
    peds: life.counts.peds,
    lineSegs: current ? current.group.children.filter((o) => o instanceof THREE.LineSegments).length : 0
  });
  (window as unknown as Record<string, unknown>).__kit = () => ({
    glassEmissive: kit.materials.glass.emissiveIntensity,
    accentEmissive: kit.materials.accent.emissiveIntensity,
    nightMix: sky.nightMix,
    bolt: Number(lastBolt.toFixed(2)),
    fogVisible: caveFog.group.visible,
    dustVisible: shaftDust.points.visible,
    shaftsVisible: lightShafts.group.visible,
    sparksActive: Boolean(sparks.object.visible),
    rainVisible: rain.group.visible,
    holoVisible: holo.group.visible,
    holoAds: holo.group.children.length,
    neonLights: holo.lightDebug().filter((n) => n > 0.05).length,
    aoActive: sceneKit.aoActive,
    printActive: sceneKit.printActive,
    miniatureActive: sceneKit.miniatureActive,
    cloudsVisible: clouds.mesh.visible
  });
  (window as unknown as Record<string, unknown>).__modes = () => ({
    walking: walk.active,
    walkPos: walk.position,
    following: sceneKit.following,
    building: construction.active,
    progress: construction.progress,
    event: events.current,
    waterLift: events.waterLift,
    era: state.era,
    sweeping: eraSweep !== null,
    standing: current ? current.buildings.filter((b) => eraBuilt(b.year)).length : 0,
    buildings: current?.buildings.length ?? 0,
    view: sceneKit.getView()
  });
  (window as unknown as Record<string, unknown>).__immersion = () => ({
    mode: immersion.mode,
    camera: sceneKit.activeCamera.position.toArray(),
    direction: sceneKit.activeCamera.getWorldDirection(new THREE.Vector3()).toArray(),
    audio: { ...ambience.debugInfo(), ...ambience.spatialDebug() },
    districts: events.grid.snapshot(),
    flood: traffic.floodedCount,
    market: life.marketDebug
  });
  (window as unknown as Record<string, unknown>).__glb = async () => {
    if (!current) return null;
    const [g, s] = [await exportGLB(current, kit), await exportSTL(current, kit)];
    return { glb: g.size, stl: s.size, magic: (await g.slice(0, 4).text()) };
  };
  (window as unknown as Record<string, unknown>).__mv = () => ({
    active: sceneKit.multiViewActive
  });
  (window as unknown as Record<string, unknown>).__cam = () => ({
    pos: sceneKit.camera.position.toArray().map((n) => Math.round(n * 10) / 10),
    zoom: Number(sceneKit.camera.zoom.toFixed(2)),
    target: sceneKit.controls.target.toArray().map((n) => Math.round(n * 10) / 10),
    flying: sceneKit.flyActive,
    autoRotate: sceneKit.controls.autoRotate
  });
  (window as unknown as Record<string, unknown>).__fly = (seconds: number) => {
    const steps = Math.max(1, Math.round(seconds / 0.05));
    for (let i = 0; i < steps; i++) sceneKit.tickFly(0.05);
    return {
      flying: sceneKit.flyActive,
      target: sceneKit.controls.target.toArray().map((n) => Math.round(n * 10) / 10),
      zoom: Number(sceneKit.camera.zoom.toFixed(2))
    };
  };
  (window as unknown as Record<string, unknown>).__cine = (seconds: number) => {
    const steps = Math.max(1, Math.round(seconds / 0.05));
    for (let i = 0; i < steps; i++) sceneKit.tickCinema(0.05);
    return {
      active: sceneKit.cinemaActive,
      pos: sceneKit.camera.position.toArray().map((n) => Math.round(n * 10) / 10)
    };
  };
  (window as unknown as Record<string, unknown>).__surv = (seconds: number) => {
    const steps = Math.max(1, Math.round(seconds / 0.05));
    for (let i = 0; i < steps; i++) sceneKit.tickSurveillance(0.05);
    sceneKit.render();
    return {
      active: sceneKit.surveillanceActive,
      pos: sceneKit.camera.position.toArray().map((n) => Math.round(n * 10) / 10),
      zoom: Number(sceneKit.camera.zoom.toFixed(2))
    };
  };
  (window as unknown as Record<string, unknown>).__cranes = () =>
    current?.cranes.map((c) => {
      const p = c.group.children[2] as THREE.Object3D;
      return Number(p.rotation.y.toFixed(3));
    });
  (window as unknown as Record<string, unknown>).__tick = (steps: number) => {
    const nowSec = performance.now() / 1000;
    for (let i = 0; i < steps; i++) {
      sky.update(0.05);
      traffic.update(0.05);
      life.update(0.05);
      smoke.update(0.05);
      caveFog.update(0.05, nowSec + i * 0.05);
      shaftDust.update(0.05, nowSec + i * 0.05);
      lightShafts.update(0.05, nowSec + i * 0.05, sky.nightMix);
      sparks.update(0.05);
      rain.update(0.05);
      holo.update(0.05);
      clouds.update(0.05, sky.nightMix, kit.palette);
      if (current) updateCranes(current.cranes, 0.05, life.portBusy);
      if (current?.train) updateTrain(current.train, 0.05);
      current?.metroShuttle?.update(0.05);
    }
    stepStorm(steps * 0.05);
    sceneKit.render();
    return { portBusy: Number(life.portBusy.toFixed(2)) };
  };
  (window as unknown as Record<string, unknown>).__shot = () => {
    sceneKit.render();
    return sceneKit.renderer.domElement.toDataURL('image/png');
  };
  (window as unknown as Record<string, unknown>).__shell = () => {
    if (!shellGroup) return { active: false };
    let verts = 0;
    let lights = 0;
    let sprites = 0;
    shellGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      const geo = m.geometry as THREE.BufferGeometry | undefined;
      const pos = geo?.getAttribute('position');
      if (pos) verts += pos.count;
      if ((o as THREE.Light).isLight) lights++;
      if ((o as THREE.Sprite).isSprite) sprites++;
    });
    return {
      active: shellGroup.visible,
      children: shellGroup.children.length,
      verts,
      lights,
      sprites,
      hasPlate: shellGroup.children.some((o) => (o as THREE.Mesh).material instanceof THREE.MeshStandardMaterial && Boolean((o as THREE.Mesh).material && ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveMap))
    };
  };
}
