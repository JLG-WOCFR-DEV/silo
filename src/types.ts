/** Grille de la ville (cellules). */
export type GridSize = 44 | 64 | 88;
export let GRID: GridSize = 44;
/** Taille d'une cellule en unités monde. */
export const CELL = 2;
/** Demi-étendue de la carte (origine au centre). */
export let HALF = (GRID * CELL) / 2;
/** Active la grille du modèle installé (chaque worker a son propre module). */
export function setGrid(size: GridSize): void {
  GRID = size;
  HALF = size * CELL / 2;
}
/** Hauteur d'un cran de terrain. */
export const STEP = 1.15;
/** Nombre de niveaux de hauteur possibles. */
export const LEVELS = 8;
/** En dessous de ce niveau, la cellule est de l'eau. */
export const WATER_LEVEL = 1;
/** Hauteur d'un étage de bâtiment. */
export const FLOOR_H = 0.62;
/** Profondeur des socles, pour qu'ils s'ancrent dans le sol. */
export const BASE_DEPTH = STEP * 3.4;

export type StyleId =
  | 'tower'
  | 'ziggurat'
  | 'dome'
  | 'lattice'
  | 'hyperboloid'
  | 'temple'
  | 'arch'
  | 'unite'
  | 'shell'
  | 'vault'
  | 'tensile'
  | 'bigroof'
  | 'plugin';
export type StyleMode = 'auto' | StyleId;
export type MassingMode =
  | 'auto'
  | 'single'
  | 'twin'
  | 'courtyard'
  | 'bridge'
  | 'scatter'
  | 'podium'
  | 'spine'
  | 'graft'
  | 'totem';
export type RailMode = 'none' | 'loop';
export type TerrainMode = 'terraces' | 'mesas' | 'ridge' | 'basin';
export type TopologyMode = 'grid' | 'radial' | 'arcology' | 'archipelago';
export type SculptTool = 'inspect' | 'raise' | 'lower' | 'road' | 'downtown' | 'industry' | 'park';
export type DensityMode = 'minimal' | 'moderate' | 'many';
export type DetailMode = 'minimal' | 'moderate' | 'detailed';
export type SkyMode = 'day' | 'night' | 'cycle' | 'clock';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type EventMode = 'none' | 'auto' | 'fireworks' | 'market' | 'fog' | 'blackout' | 'flood';
export type LookId = 'none' | 'tyrell' | 'ink' | 'silo' | 'industry';
export type RotationMode = 'always' | 'resume6' | 'resume20' | 'stopped';
export type OrbitSpeed = 'slow' | 'drift' | 'brisk';
export type WireframeMode = 'off' | 'edges' | 'ink';
export type SectionMode = 'off' | 'cut-x' | 'cut-y' | 'cut-z';
export const SECTION_MIN = -70;
export const SECTION_MAX = 90;
export type LightingMode = 'classic' | 'studio';
/** Grade papier plein écran : un seul à la fois, off par défaut. */
export type PrintMode = 'off' | 'ink' | 'halftone' | 'heat' | 'crt';
export type District = 'downtown' | 'mid' | 'low' | 'industry' | 'park';

export type PaletteId = 'signal' | 'mono' | 'blueprint' | 'autumn' | 'graphite' | 'alum' | 'blade';
