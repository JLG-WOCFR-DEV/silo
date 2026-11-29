/** Scènes nommées : graine + look, pour une galerie d'un clic. */
import type { AppState } from '../core/state';
import type { LightingMode, LookId, TopologyMode } from '../types';
import { applyLook } from './looks';

export interface SceneCard {
  id: string;
  seed: string;
  look: LookId;
  lighting?: LightingMode;
  topology?: TopologyMode;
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
  { id: 'archipelago', seed: 'PONTE99', look: 'none', topology: 'archipelago' }
];

export function applyScene(state: AppState, id: string): boolean {
  const card = SCENES.find((s) => s.id === id);
  if (!card) return false;
  state.seed = card.seed;
  state.gridSize = 44;
  state.map = '';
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
