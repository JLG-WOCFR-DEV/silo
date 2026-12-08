/** Scènes nommées : graine + look, pour une galerie d'un clic. */
import type { AppState } from '../core/state';
import type { LightingMode, LookId, TopologyMode } from '../types';
import { applyLook } from './looks';
import { GALLERY_MAPS, MAP_GRID_SIZE } from './galleryMaps';

export interface SceneCard {
  id: string;
  seed: string;
  look: LookId;
  lighting?: LightingMode;
  topology?: TopologyMode;
  map?: (typeof GALLERY_MAPS)[keyof typeof GALLERY_MAPS];
}

export const SCENES: SceneCard[] = [
  { id: 'tyrell', seed: 'PONT42', look: 'tyrell' },
  { id: 'ink', seed: 'PONT42', look: 'ink' },
  { id: 'silo', seed: 'SHELLT1', look: 'silo' },
  { id: 'industry', seed: 'HARBOR1', look: 'industry' },
  { id: 'bridges', seed: 'CROSS11', look: 'none' },
  { id: 'forum', seed: 'MARKET1', look: 'none' },
  { id: 'basin', seed: 'RIVER01', look: 'none' },
  { id: 'dusk', seed: 'PONT42', look: 'industry' },
  { id: 'citadel', seed: 'RADIAL7', look: 'none', topology: 'radial' },
  { id: 'arcology', seed: 'KOWLOON', look: 'tyrell', topology: 'arcology' },
  { id: 'archipelago', seed: 'PONTE99', look: 'none', topology: 'archipelago' },
  { id: 'paris', seed: 'PARIS', look: 'ink', map: GALLERY_MAPS.paris },
  { id: 'amsterdam', seed: 'AMSTERDAM', look: 'ink', map: GALLERY_MAPS.amsterdam }
];

export function applyScene(state: AppState, id: string): boolean {
  const card = SCENES.find((s) => s.id === id);
  if (!card) return false;
  state.seed = card.seed;
  state.gridSize = card.map ? MAP_GRID_SIZE : 44;
  state.map = card.map?.token ?? '';
  state.variant = 0;
  state.topology = card.topology ?? 'grid';
  state.edits = '';
  applyLook(state, card.look);
  if (card.lighting) state.lighting = card.lighting;
  if (card.id === 'bridges' || card.id === 'forum' || card.id === 'basin' || card.id === 'citadel' || card.id === 'archipelago') {
    state.rivers = true;
    state.wireframe = 'off';
    state.paper = false;
  }
  if (card.id === 'basin' || card.id === 'dusk') state.terrain = 'basin';
  return true;
}

/** Reconnaît la source après partage, y compris si la graine ou la variante a changé. */
export function galleryMap(token: string): SceneCard['map'] {
  return token ? SCENES.find(scene => scene.map?.token === token)?.map : undefined;
}
