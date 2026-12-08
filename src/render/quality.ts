/**
 * Profils de qualité graphique (Very Low / Low / Standard) et détection automatique au démarrage.
 */

export type QualityTier = 'very-low' | 'low' | 'standard';
export type QualityMode = 'auto' | QualityTier;

export interface QualityProfile {
  readonly tier: QualityTier;
  /** Plafond du devicePixelRatio effectif. */
  readonly dprCap: number;
  /** Plancher du facteur dynamique de résolution. */
  readonly minDynamicScale: number;
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  readonly ao: boolean;
  readonly bloom: boolean;
  readonly bloomScale: number;
  /** Nombre d'étapes de raymarching des nuages (0 = nuages volumétriques coupés). */
  readonly cloudSteps: number;
  /** Plafond d'images par seconde (0 = illimité / natif). */
  readonly maxFps: number;
}

export const QUALITY_PROFILES: Readonly<Record<QualityTier, QualityProfile>> = Object.freeze({
  'very-low': Object.freeze({
    tier: 'very-low',
    dprCap: 0.75,
    minDynamicScale: 0.65,
    shadows: false,
    shadowMapSize: 512,
    ao: false,
    bloom: false,
    bloomScale: 0,
    cloudSteps: 0,
    maxFps: 30,
  }),
  low: Object.freeze({
    tier: 'low',
    dprCap: 1.0,
    minDynamicScale: 0.7,
    shadows: true,
    shadowMapSize: 1024,
    ao: false,
    bloom: true,
    bloomScale: 0.65,
    cloudSteps: 8,
    maxFps: 30,
  }),
  standard: Object.freeze({
    tier: 'standard',
    dprCap: 2.0,
    minDynamicScale: 0.6,
    shadows: true,
    shadowMapSize: 2048,
    ao: true,
    bloom: true,
    bloomScale: 1.0,
    cloudSteps: 18,
    maxFps: 0,
  }),
});

export const QUALITY_STORAGE_KEY = 'silo.quality.v1';

export function isQualityMode(value: unknown): value is QualityMode {
  return value === 'auto' || value === 'very-low' || value === 'low' || value === 'standard';
}

export function readSavedQualityMode(): QualityMode {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('quality');
    if (isQualityMode(param)) return param;
  }
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(QUALITY_STORAGE_KEY) : null;
    if (isQualityMode(saved)) return saved;
  } catch {
    // Stockage indisponible (navigation privée / sandbox)
  }
  return 'auto';
}

export function saveQualityMode(mode: QualityMode): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(QUALITY_STORAGE_KEY, mode);
  } catch {
    // Stockage indisponible
  }
}

export interface HardwareHints {
  renderer?: string;
  cores?: number;
  memoryGb?: number;
  reducedMotion?: boolean;
  coarsePointer?: boolean;
  onBattery?: boolean;
}

const SOFTWARE_GPU_RE = /(swiftshader|llvmpipe|softpipe|software|microsoft basic render|lavapipe|warp)/i;
const INTEGRATED_LOW_GPU_RE = /(intel.*(hd|uhd|iris|xe|graphics)|radeon\(tm\) graphics|radeon vega|amd radeon graphics|mali|adreno|powervr|vivante|tegra|apple a\d)/i;
const DISCRETE_OR_PRO_GPU_RE = /(rtx|gtx|radeon rx|radeon pro|firepro|quadro|arc a\d|apple m[1-9]\s*(pro|max|ultra)|apple m[3-9])/i;

export function readWebGLRendererName(gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined): string {
  if (!gl) return '';
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const unmasked = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
      if (typeof unmasked === 'string' && unmasked) return unmasked;
    }
    const fallback = gl.getParameter(gl.RENDERER);
    return typeof fallback === 'string' ? fallback : '';
  } catch {
    return '';
  }
}

export function collectHardwareHints(gl?: WebGLRenderingContext | WebGL2RenderingContext | null): HardwareHints {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  return {
    renderer: readWebGLRendererName(gl),
    cores: typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined,
    memoryGb: typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    reducedMotion: typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
    coarsePointer: typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false,
  };
}

/**
 * Choisit le palier initial en mode Auto à partir du GPU et des indices matériels.
 */
export function detectHardwareQualityTier(hints: HardwareHints): QualityTier {
  const gpu = (hints.renderer ?? '').trim();
  const cores = hints.cores;
  const mem = hints.memoryGb;

  if (gpu && SOFTWARE_GPU_RE.test(gpu)) return 'very-low';
  if ((cores !== undefined && cores <= 2) || (mem !== undefined && mem <= 2)) return 'very-low';

  if (gpu && DISCRETE_OR_PRO_GPU_RE.test(gpu)) {
    return hints.onBattery ? 'low' : 'standard';
  }

  if (gpu && INTEGRATED_LOW_GPU_RE.test(gpu)) {
    if ((cores !== undefined && cores <= 4) || (mem !== undefined && mem <= 4) || hints.onBattery) {
      return 'very-low';
    }
    return 'low';
  }

  if (
    hints.coarsePointer ||
    hints.reducedMotion ||
    hints.onBattery ||
    (cores !== undefined && cores <= 4) ||
    (mem !== undefined && mem <= 4)
  ) {
    return 'low';
  }

  return 'standard';
}

export function stepDownQualityTier(tier: QualityTier): QualityTier | null {
  if (tier === 'standard') return 'low';
  if (tier === 'low') return 'very-low';
  return null;
}
