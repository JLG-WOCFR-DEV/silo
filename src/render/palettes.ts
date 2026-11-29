/** Palettes de matériaux + mode encre (hachures) et lueurs de nuit. */
import * as THREE from 'three';
import type { PaletteId, Season } from '../types';
import { installGrowth } from './construction';
import { SurfaceEffects } from './surfaceEffects';

export interface Palette {
  id: PaletteId;
  name: string;
  dayBg: string;
  nightBg: string;
  dayFog: string;
  nightFog: string;
  daySun: string;
  nightSun: string;
  dayHemiGround: string;
  ground: string;
  water: string;
  primary: string;
  secondary: string;
  accent: string;
  glass: string;
  dark: string;
  foliage: string;
  nightGlow: string;
}

export const PALETTES: Record<PaletteId, Palette> = {
  signal: {
    id: 'signal',
    name: 'RDS ORANGE SIGNAL',
    dayBg: '#ece5d8', nightBg: '#131521',
    dayFog: '#ece5d8', nightFog: '#131521',
    daySun: '#fff3e0', nightSun: '#8b9bd4',
    dayHemiGround: '#a89a80',
    ground: '#ddd2ba', water: '#6fa7bf',
    primary: '#e8501f', secondary: '#f4eee0',
    accent: '#ffc233', glass: '#23303e', dark: '#3a3631',
    foliage: '#7fae76',
    nightGlow: '#ffd98a'
  },
  mono: {
    id: 'mono',
    name: 'CHEROKEE MONOCHROME',
    dayBg: '#e9e9e6', nightBg: '#101114',
    dayFog: '#e9e9e6', nightFog: '#101114',
    daySun: '#ffffff', nightSun: '#96a0c0',
    dayHemiGround: '#9c9c98',
    ground: '#d8d8d4', water: '#9fb0b8',
    primary: '#2c2c30', secondary: '#efefec',
    accent: '#111114', glass: '#55565c', dark: '#232326',
    foliage: '#9aa39a',
    nightGlow: '#ffd98a'
  },
  blueprint: {
    id: 'blueprint',
    name: 'CLIMATRON BLUEPRINT',
    dayBg: '#dfe9f4', nightBg: '#0b1526',
    dayFog: '#dfe9f4', nightFog: '#0b1526',
    daySun: '#fdfdff', nightSun: '#7fa0d8',
    dayHemiGround: '#8fa5bc',
    ground: '#cbdcec', water: '#7fa8d9',
    primary: '#ffffff', secondary: '#dde8f4',
    accent: '#ff5a36', glass: '#1d3a63', dark: '#24344d',
    foliage: '#86b0a0',
    nightGlow: '#ffd98a'
  },
  autumn: {
    id: 'autumn',
    name: 'AUTUMN OXIDE',
    dayBg: '#eadfc6', nightBg: '#171310',
    dayFog: '#eadfc6', nightFog: '#171310',
    daySun: '#ffe8c4', nightSun: '#c08a5c',
    dayHemiGround: '#a58f68',
    ground: '#d5c191', water: '#7c93a8',
    primary: '#b4552d', secondary: '#ece0c4',
    accent: '#e8a13c', glass: '#33291f', dark: '#463a2c',
    foliage: '#c07a35',
    nightGlow: '#ffd98a'
  },
  graphite: {
    id: 'graphite',
    name: 'GRAPHITE OXIDE',
    dayBg: '#b9bcc0', nightBg: '#0d0f12',
    dayFog: '#b9bcc0', nightFog: '#0d0f12',
    daySun: '#f2f0ec', nightSun: '#8a93b8',
    dayHemiGround: '#77797c',
    ground: '#909398', water: '#5d6b74',
    primary: '#d7d9db', secondary: '#aeb1b4',
    accent: '#d64a2e', glass: '#23262b', dark: '#303338',
    foliage: '#6f7d6a',
    nightGlow: '#ffd98a'
  },
  alum: {
    id: 'alum',
    name: 'ALUM TRENCADIS',
    dayBg: '#e4efe9', nightBg: '#0f1518',
    dayFog: '#e4efe9', nightFog: '#0f1518',
    daySun: '#f4fff8', nightSun: '#79b0b8',
    dayHemiGround: '#93ab9d',
    ground: '#cde2d4', water: '#6db3c0',
    primary: '#c9ced4', secondary: '#eff3ee',
    accent: '#17b8a6', glass: '#1f3a3a', dark: '#37424a',
    foliage: '#58b58f',
    nightGlow: '#ffd98a'
  },
  blade: {
    id: 'blade',
    name: 'TYRELL NEON',
    dayBg: '#c8cdd6', nightBg: '#05060c',
    dayFog: '#c8cdd6', nightFog: '#070a14',
    daySun: '#e8eef8', nightSun: '#6a7cff',
    dayHemiGround: '#6e7a88',
    ground: '#1c222c', water: '#163044',
    primary: '#1a1d28', secondary: '#2a3142',
    accent: '#ff2bd6', glass: '#0b1c2a', dark: '#0a0c12',
    foliage: '#163832',
    nightGlow: '#5cf4ff'
  }
};

export type MatSlot =
  | 'ground' | 'water' | 'primary' | 'secondary'
  | 'accent' | 'glass' | 'dark' | 'foliage';

export const PAPER_DAY = '#eae8e4';
export const PAPER_NIGHT = '#141416';
export const INK_DAY = '#1a1a1c';
export const INK_NIGHT = '#e6e3dc';
const INK_WASH = 0.26;
const HIDDEN_FADE = 0.72;

type ToneKind = 'none' | 'dots' | 'grid' | 'hatch' | 'cross' | 'stipple' | 'rule';

interface ToneSpec {
  kind: ToneKind;
  alpha: number;
  gate: number;
}

const TONE_SPECS: Record<MatSlot, ToneSpec> = {
  ground: { kind: 'stipple', alpha: 0.1, gate: 0.95 },
  water: { kind: 'none', alpha: 0, gate: 0 },
  primary: { kind: 'hatch', alpha: 0.22, gate: 0.5 },
  secondary: { kind: 'grid', alpha: 0.18, gate: 0.45 },
  accent: { kind: 'none', alpha: 0, gate: 0 },
  glass: { kind: 'rule', alpha: 0.16, gate: 0.55 },
  dark: { kind: 'cross', alpha: 0.14, gate: 0.35 },
  foliage: { kind: 'dots', alpha: 0.2, gate: 0.5 }
};

const TONE_GLSL = `
varying vec3 vTonePos;
varying vec3 vToneNrm;
uniform vec3 uToneInk;
uniform float uToneMix;
uniform float uToneKind;
uniform float uToneAlpha;
uniform float uToneGate;

float tHash(vec2 p) {
  p = fract(p * vec2(233.34, 851.73));
  p += dot(p, p + 23.45);
  return fract(p.x * p.y);
}

float tonePat(float kind, vec2 px) {
  if (kind < 0.5) {
    float d = length(mod(px, 6.0) - 2.0);
    return 1.0 - step(0.95, d);
  } else if (kind < 1.5) {
    return max(step(mod(px.x, 4.0), 0.8), step(mod(px.y, 4.0), 0.8)) * 0.8;
  } else if (kind < 2.5) {
    return 1.0 - step(0.75, mod(px.x + px.y, 5.0));
  } else if (kind < 3.5) {
    return max(1.0 - step(0.8, mod(px.x + px.y, 6.0)), 1.0 - step(0.8, mod(px.x - px.y, 6.0)));
  } else if (kind < 4.5) {
    return step(0.93, tHash(floor(px / 2.0)));
  }
  return 1.0 - step(1.4, mod(px.y, 3.0));
}
`;

const TONE_KIND_ID: Record<ToneKind, number> = {
  none: 0, dots: 0, grid: 1, hatch: 2, cross: 3, stipple: 4, rule: 5
};

export class MaterialKit {
  readonly materials: Record<MatSlot, THREE.MeshStandardMaterial>;
  readonly surfaces = new SurfaceEffects();
  readonly line: THREE.LineBasicMaterial;
  readonly lineHidden: THREE.LineBasicMaterial;
  inkMode = false;
  private current: Palette = PALETTES.signal;
  private season: Season = 'summer';
  private lastNightT = 0;

  constructor() {
    const base = {
      roughness: 1, metalness: 0, flatShading: true,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
    };
    this.materials = {
      ground: new THREE.MeshStandardMaterial({ ...base, vertexColors: true }),
      water: new THREE.MeshStandardMaterial({
        color: 0xffffff, transparent: true, opacity: 0.82,
        roughness: 0.35, metalness: 0.05
      }),
      primary: new THREE.MeshStandardMaterial({ ...base, vertexColors: true }),
      secondary: new THREE.MeshStandardMaterial({ ...base, vertexColors: true }),
      accent: new THREE.MeshStandardMaterial({
        ...base, vertexColors: true,
        emissive: new THREE.Color('#000000'), emissiveIntensity: 0
      }),
      glass: new THREE.MeshStandardMaterial({
        ...base, vertexColors: true,
        emissive: new THREE.Color('#ffd98a'), emissiveIntensity: 0.06
      }),
      dark: new THREE.MeshStandardMaterial({ ...base, vertexColors: true }),
      foliage: new THREE.MeshStandardMaterial({ ...base, vertexColors: true })
    };
    this.line = new THREE.LineBasicMaterial({ color: 0x000000 });
    this.line.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n gl_Position.z -= 0.0004 * gl_Position.w;'
      );
    };
    this.line.customProgramCacheKey = () => 'edge-bias';
    this.lineHidden = new THREE.LineBasicMaterial({ color: 0x000000, depthWrite: false });
    // Les traits suivent la chronologie de leurs volumes (attributs portés par les arêtes).
    installGrowth(this.line);
    installGrowth(this.lineHidden);
    for (const s of Object.keys(this.materials) as MatSlot[]) {
      const spec = TONE_SPECS[s];
      if (spec.kind !== 'none') this.applyTone(this.materials[s], spec);
    }
    for (const s of Object.keys(this.materials) as MatSlot[]) {
      if (s !== 'water') installGrowth(this.materials[s], s === 'ground');
    }
    this.surfaces.install(this.materials.glass, 'glass');
    this.surfaces.install(this.materials.ground, 'road');
    for (const s of ['primary', 'secondary', 'accent', 'dark'] as const) {
      this.surfaces.install(this.materials[s], 'roof');
    }
    this.apply('signal');
  }

  private applyTone(mat: THREE.MeshStandardMaterial, spec: ToneSpec): void {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uToneInk = { value: new THREE.Color(INK_DAY) };
      shader.uniforms.uToneMix = { value: 0 };
      shader.uniforms.uToneKind = { value: TONE_KIND_ID[spec.kind] };
      shader.uniforms.uToneAlpha = { value: spec.alpha };
      shader.uniforms.uToneGate = { value: spec.gate };
      mat.userData.toneShader = shader;

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTonePos;\nvarying vec3 vToneNrm;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n vec4 tonePosition = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n tonePosition = instanceMatrix * tonePosition;\n#endif\n vTonePos = (modelMatrix * tonePosition).xyz;\n vToneNrm = normalize((modelMatrix * vec4(normal, 0.0)).xyz);'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + TONE_GLSL)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  {
    float cellH = tHash(floor(vTonePos.xz * 0.35) + floor(vTonePos.y * 0.5 + 3.17));
    float on = step(cellH, uToneGate);
    float topFade = mix(1.0, 0.25, step(0.5, abs(vToneNrm.y)));
    float pat = tonePat(uToneKind, gl_FragCoord.xy) * on * topFade * uToneMix * uToneAlpha;
    diffuseColor.rgb = mix(diffuseColor.rgb, uToneInk, clamp(pat, 0.0, 1.0));
  }`
        );
    };
    mat.customProgramCacheKey = () => 'tone-' + spec.kind;
  }

  get palette(): Palette {
    return this.current;
  }

  mat(slot: MatSlot): THREE.Material {
    return this.materials[slot];
  }

  apply(id: PaletteId): void {
    this.current = PALETTES[id];
    this.refreshColors(0);
  }

  setInk(on: boolean, nightT: number): void {
    this.inkMode = on;
    this.lastNightT = nightT;
    this.refreshColors(nightT);
  }

  setSeason(season: Season): void {
    this.season = season;
    this.refreshColors(this.lastNightT);
  }

  /** Lueurs vitrage/accent + eau plus miroir (palette blade). */
  setNight(mix: number): void {
    const dim = this.inkMode ? 0.45 : 1;
    const g = this.materials.glass;
    g.emissive.set(this.current.nightGlow);
    g.emissiveIntensity = 0.06 + mix * 1.35 * dim;
    const a = this.materials.accent;
    if (mix > 0.01) a.emissive.set(this.current.accent);
    a.emissiveIntensity = mix * (this.current.id === 'blade' ? 1.35 : 0.9) * dim;
    const wet = this.inkMode ? 0 : mix;
    this.materials.water.roughness = 0.35 - wet * 0.28;
    this.materials.water.metalness = 0.05 + wet * 0.5;
    this.materials.water.opacity = 0.82 + wet * 0.12;
  }

  private toneLevel = 0;

  refreshColors(nightT: number): void {
    const p = this.current;
    const paper = new THREE.Color(PAPER_DAY).lerp(new THREE.Color(PAPER_NIGHT), nightT);
    const ink = new THREE.Color(INK_DAY).lerp(new THREE.Color(INK_NIGHT), nightT);

    const slots: MatSlot[] = ['primary', 'secondary', 'accent', 'glass', 'dark', 'foliage', 'ground'];
    for (const s of slots) {
      const base = new THREE.Color(p[s]);
      this.materials[s].color.copy(
        this.inkMode ? paper.clone().lerp(base, s === 'ground' ? 0.22 : INK_WASH) : base
      );
    }
    this.materials.water.color.set(p.water);
    if (this.season === 'winter') {
      this.materials.foliage.color.lerp(new THREE.Color('#9a958c'), 0.7);
      this.materials.water.color.lerp(new THREE.Color('#c5d0d6'), 0.45);
      this.materials.ground.color.lerp(new THREE.Color('#d8d4cc'), 0.25);
    } else if (this.season === 'autumn') {
      this.materials.foliage.color.lerp(new THREE.Color('#c45a22'), 0.65);
    } else if (this.season === 'spring') {
      this.materials.foliage.color.lerp(new THREE.Color('#8fd08a'), 0.4);
    }

    this.line.color.copy(this.inkMode ? ink : new THREE.Color(p.dark));
    this.lineHidden.color.copy(ink).lerp(paper, HIDDEN_FADE);

    const target = this.inkMode ? 1 : 0.3;
    this.toneLevel += (target - this.toneLevel) * 0.08;
    for (const s of Object.keys(this.materials) as MatSlot[]) {
      const shader = this.materials[s].userData.toneShader as
        | { uniforms: Record<string, { value: unknown }> }
        | undefined;
      if (!shader) continue;
      shader.uniforms.uToneInk.value = ink.clone();
      shader.uniforms.uToneMix.value = this.toneLevel;
    }
  }
}
