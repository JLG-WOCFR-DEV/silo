/**
 * Lecture / écriture de l'état dans l'URL (seed toujours, le reste seulement s'il diffère du défaut).
 * `still` est éphémère : on ne le recrôle pas pour ne pas figer l'animation.
 */
import type { AppState } from '../core/state';
import { defaultState } from '../core/state';
import { applyLook } from './looks';
import { normalizeEra } from '../core/era';
import { addressFor, getQuery, hashToQuery, setQuery } from './host';
import { decodeEdits, encodeEdits } from '../world/edits';
import { validMap } from '../world/osmImport';
import { SECTION_MAX, SECTION_MIN } from '../types';

const ENUMS: Record<string, readonly string[]> = {
  style: [
    'auto', 'tower', 'ziggurat', 'dome', 'lattice', 'hyperboloid', 'temple',
    'arch', 'unite', 'shell', 'vault', 'tensile', 'bigroof', 'plugin'
  ],
  massing: ['auto', 'single', 'twin', 'spine', 'courtyard', 'bridge', 'scatter', 'podium', 'graft', 'totem'],
  rail: ['none', 'loop'],
  palette: ['signal', 'mono', 'blueprint', 'autumn', 'graphite', 'alum', 'blade'],
  terrain: ['terraces', 'mesas', 'ridge', 'basin'],
  topology: ['grid', 'radial', 'arcology', 'archipelago'],
  sector: ['auto', 'civic', 'industry', 'antique'],
  event: ['none', 'auto', 'fireworks', 'market', 'fog', 'blackout', 'flood'],
  density: ['minimal', 'moderate', 'many'],
  detail: ['minimal', 'moderate', 'detailed'],
  wireframe: ['off', 'edges', 'ink'],
  section: ['off', 'cut-x', 'cut-y', 'cut-z'],
  sky: ['day', 'night', 'cycle', 'clock'],
  season: ['spring', 'summer', 'autumn', 'winter'],
  look: ['none', 'tyrell', 'ink', 'silo', 'industry'],
  lighting: ['classic', 'studio'],
  print: ['off', 'ink', 'halftone', 'heat', 'crt'],
  rotation: ['always', 'resume6', 'resume20', 'stopped'],
  orbitSpeed: ['slow', 'drift', 'brisk'],
  lang: ['en', 'fr']
};

const BOOLS: readonly string[] = [
  'metro', 'traffic', 'life', 'zeppelin', 'paper', 'annotations', 'greenery', 'rivers', 'lights', 'neon', 'clouds', 'smoke', 'storm', 'rain',
  'sound', 'shell', 'fps', 'sectionFlip', 'miniature', 'plinth', 'wetSurfaces', 'interiors'
];

const NUMS: Record<string, { min: number; max: number; int?: boolean }> = {
  variant: { min: 0, max: 999, int: true },
  sectionOffset: { min: SECTION_MIN, max: SECTION_MAX },
  miniatureFocus: { min: 0.2, max: 0.8 },
  era: { min: 0, max: 2150, int: true },
  cloudDensity: { min: 0.05, max: 1.2 },
  cloudSpread: { min: 0.08, max: 0.9 },
  cloudScale: { min: 0.4, max: 2.2 },
  cloudHeight: { min: 16, max: 44 },
  cloudSpeed: { min: 0, max: 3 },
  hour: { min: 0, max: 24 },
  printMix: { min: 0, max: 1 },
  printScale: { min: 0.4, max: 2.5 },
  printContrast: { min: 0.35, max: 2.2 },
  printGrain: { min: 0, max: 1 }
};

const KNOWN_KEYS: readonly string[] = ['seed', 'path', 'gridSize', 'map', 'edits', ...Object.keys(ENUMS), ...BOOLS, ...Object.keys(NUMS)];
const EPHEMERAL = ['still'] as const;
const SEED_MAX = 40;
// eslint-disable-next-line no-control-regex
const SEED_FORBIDDEN = /[\u0000-\u001f\u007f]/;

/** Graine saisie librement (espaces, accents) : rognée, sans caractères de contrôle, 40 max. */
export function normalizeSeed(raw: string): string | null {
  const seed = raw.trim();
  if (!seed || [...seed].length > SEED_MAX || SEED_FORBIDDEN.test(seed)) return null;
  return seed;
}

type StateBag = Record<string, string | boolean | number>;

/** Applique query string -> état (valeurs inconnues ignorées). */
export function applyUrlState(state: AppState): void {
  const q = new URLSearchParams(getQuery());
  const bag = state as unknown as StateBag;

  const seed = normalizeSeed(q.get('seed') ?? '');
  if (seed) bag.seed = seed;

  const size = Number(q.get('gridSize'));
  if (size === 44 || size === 64 || size === 88) state.gridSize = size;
  const map = q.get('map') ?? '';
  state.map = validMap(map, state.gridSize) ? map : '';

  const path = decodeCameraPath(q.get('path'));
  state.cameraPath = encodeCameraPath(path);
  const rawEdits = q.get('edits');
  if (rawEdits !== null) {
    bag.edits = encodeEdits(decodeEdits(rawEdits, state.gridSize), state.gridSize);
  }

  for (const [key, allowed] of Object.entries(ENUMS)) {
    const v = q.get(key);
    if (v !== null && allowed.includes(v)) bag[key] = v;
  }

  if (state.map) state.topology = 'grid';

  for (const key of BOOLS) {
    const v = q.get(key);
    if (v === '1' || v === 'true') bag[key] = true;
    else if (v === '0' || v === 'false') bag[key] = false;
  }

  for (const [key, range] of Object.entries(NUMS)) {
    const raw = q.get(key);
    if (raw === null) continue;
    const n = Number(raw);
    if (Number.isFinite(n)) {
      bag[key] = Math.min(range.max, Math.max(range.min, range.int ? Math.floor(n) : n));
    }
  }
  state.era = normalizeEra(state.era);
}

/** Réglages implicites de la palette blade, appliqués quand l'URL ne les fixe pas. */
function bladeDefaults(state: AppState, has: (key: string) => boolean): void {
  if (state.palette !== 'blade') return;
  if (!has('sky') && state.sky === 'day') state.sky = 'night';
  if (!has('wireframe') && state.wireframe === 'ink') state.wireframe = 'off';
}

/**
 * État de démarrage : URL, puis ambiance (look) recouverte par les valeurs explicites de l'URL,
 * puis réglages implicites de la palette blade.
 */
export function applyBootState(state: AppState): void {
  applyUrlState(state);
  if (state.look !== 'none') {
    applyLook(state, state.look);
    applyUrlState(state);
  }
  const q = new URLSearchParams(getQuery());
  bladeDefaults(state, (key) => q.has(key));
}

/**
 * Ce que le démarrage produirait si l'URL ne contenait que seed, look et palette :
 * toute valeur différente de cette base doit être écrite pour survivre au partage.
 */
function baselineFor(state: AppState): StateBag {
  const tpl = defaultState();
  if (state.look !== 'none') applyLook(tpl, state.look);
  // Le réglage blade dépend de la palette finale, qui est écrite si elle diffère.
  const lookPalette = tpl.palette;
  tpl.palette = state.palette;
  bladeDefaults(tpl, () => false);
  tpl.palette = lookPalette;
  tpl.look = 'none'; // le look lui-même s'écrit dès qu'il est actif
  return tpl as unknown as StateBag;
}

/** Écrit l'état dans l'URL sans recharger (history.replaceState). */
export function syncUrl(state: AppState): void {
  const q = new URLSearchParams(getQuery());
  for (const key of KNOWN_KEYS) q.delete(key);
  for (const key of EPHEMERAL) q.delete(key);

  const bag = state as unknown as StateBag;
  const tpl = baselineFor(state);

  q.set('seed', String(bag.seed));
  if (state.cameraPath) q.set('path', state.cameraPath);
  if (state.gridSize !== 44) q.set('gridSize', String(state.gridSize));
  if (state.map) q.set('map', state.map);
  const encodedEdits = encodeEdits(decodeEdits(state.edits, state.gridSize), state.gridSize);
  if (encodedEdits) q.set('edits', encodedEdits);
  for (const key of Object.keys(ENUMS)) {
    if (bag[key] !== tpl[key]) q.set(key, String(bag[key]));
  }
  for (const key of BOOLS) {
    if (bag[key] !== tpl[key]) q.set(key, bag[key] ? '1' : '0');
  }
  for (const key of Object.keys(NUMS)) {
    if (bag[key] !== tpl[key]) q.set(key, String(Math.round(Number(bag[key]) * 100) / 100));
  }

  setQuery(q.toString());
}

export const MIN_CAMERA_ZOOM = 0.12;

/** Point de vue partageable : angles en degrés, zoom, cible. */
export interface CamView {
  az: number;
  el: number;
  zoom: number;
  x: number;
  y: number;
  z: number;
}

export function formatCam(v: CamView): string {
  return [v.az, v.el, v.zoom, v.x, v.y, v.z].map((n) => String(Math.round(n * 100) / 100)).join('_');
}

export function parseCam(raw: string | null): CamView | null {
  if (!raw) return null;
  const n = raw.split('_').map((s) => (s.trim() === '' ? NaN : Number(s)));
  if (n.length !== 6 || n.some((v) => !Number.isFinite(v))) return null;
  const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
  return {
    az: n[0] % 360,
    el: clamp(n[1], -5, 89.5),
    zoom: clamp(n[2], MIN_CAMERA_ZOOM, 6),
    x: clamp(n[3], -80, 80),
    y: clamp(n[4], -10, 60),
    z: clamp(n[5], -80, 80)
  };
}

export function readCam(): CamView | null {
  return parseCam(new URLSearchParams(getQuery()).get('cam'));
}

/** Oublie le cadrage reçu dès que la personne bouge la caméra. */
export function dropCam(): void {
  const q = new URLSearchParams(getQuery());
  if (!q.has('cam')) return;
  q.delete('cam');
  setQuery(q.toString());
}

/** Requête complète de l'état courant, avec le cadrage si fourni. */
export function shareQuery(cam: CamView | null): string {
  const q = new URLSearchParams(getQuery());
  q.delete('debug');
  q.delete('cam');
  if (cam) q.set('cam', formatCam(cam));
  return `?${q.toString()}`;
}

/**
 * Lien à partager. Sur le web c'est l'URL ; dans l'app desktop (file:) seule la requête
 * a du sens, à recoller dans le champ graine ou à passer en argument au lanceur.
 */
export function shareLink(cam: CamView | null = null): string {
  return addressFor(shareQuery(cam));
}

/** Extrait une requête de partage d'un texte collé (URL complète ou « ?seed=… »), sinon null. */
export function parseShareInput(raw: string): string | null {
  const text = raw.trim();
  const inHash = hashToQuery(text.slice(Math.max(0, text.indexOf('#'))));
  if (inHash) return parseShareInput(inHash);
  const at = text.indexOf('?');
  const query = at >= 0 ? text.slice(at + 1) : text;
  if (!/(^|&)seed=/.test(query)) return null;
  const q = new URLSearchParams(query.split('#')[0]);
  return normalizeSeed(q.get('seed') ?? '') ? `?${q.toString()}` : null;
}

export interface CameraPath {
  duration: number;
  views: CamView[];
}

export function decodeCameraPath(raw: string | null): CameraPath {
  const empty = { duration: 12, views: [] };
  if (!raw || raw.length > 400) return empty;
  const [seconds, ...frames] = raw.split('~');
  const duration = Number(seconds);
  if (!Number.isInteger(duration) || duration < 2 || duration > 120 || frames.length > 3) return empty;
  const views: CamView[] = [];
  for (const frame of frames) {
    const view = parseCam(frame);
    if (!view) return empty;
    views.push(view);
  }
  return { duration, views };
}

export function encodeCameraPath(path: CameraPath): string {
  return path.views.length || path.duration !== 12 ? [path.duration, ...path.views.map(formatCam)].join('~') : '';
}

/** Temps absolu en secondes. L’azimut emprunte le plus court arc entre deux vues. */
export function sampleCameraPath(path: CameraPath, seconds: number): CamView | null {
  const { views, duration } = path;
  if (views.length < 2) return views[0] ?? null;
  const t = Math.max(0, Math.min(1, seconds / duration)) * (views.length - 1);
  const index = Math.floor(t);
  const a = views[index];
  const b = views[index + 1];
  if (!b || t === index) return { ...a };
  const u = t - index;
  const mix = u * u * (3 - 2 * u);
  const linear = (x: number, y: number) => x + (y - x) * mix;
  const angle = (((b.az - a.az + 180) % 360 + 360) % 360) - 180;
  return { az: a.az + angle * mix, el: linear(a.el,b.el), zoom: linear(a.zoom,b.zoom),
    x: linear(a.x,b.x), y: linear(a.y,b.y), z: linear(a.z,b.z) };
}
