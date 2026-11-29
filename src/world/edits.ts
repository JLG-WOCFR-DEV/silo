/**
 * Couche d'éditions urbaines déterministe : sculpture du relief, voirie, zonage et
 * mutations directes par bâtiment, sérialisable en URL compacte avec Undo/Redo.
 */
import { CELL, GRID, HALF, LEVELS, WATER_LEVEL } from '../types';
import type { District, SculptTool, StyleId } from '../types';
import type { Parcel } from './parcels';

export const STYLE_CYCLE: readonly StyleId[] = [
  'tower', 'ziggurat', 'dome', 'lattice', 'hyperboloid', 'temple',
  'arch', 'unite', 'shell', 'vault', 'tensile', 'bigroof', 'plugin'
];

const ZONE_CODE: Record<District, string> = {
  downtown: 'd',
  mid: 'm',
  low: 'l',
  industry: 'i',
  park: 'p'
};

const CODE_ZONE: Record<string, District> = {
  d: 'downtown',
  m: 'mid',
  l: 'low',
  i: 'industry',
  p: 'park'
};

export interface BuildingEdit {
  style?: StyleId;
  floorDelta?: number;
  demolish?: boolean;
  landmark?: boolean;
}

export interface CityEdits {
  /** Clé "x,z" → décalage de niveau (-6..+6). */
  terrain: Record<string, number>;
  /** Clé "x,z" → 1 (route forcée) ou 0 (route effacée). */
  roads: Record<string, 0 | 1>;
  /** Clé "x,z" → quartier forcé. */
  zones: Record<string, District>;
  /** Clé cellule centre "gx,gz" → surcharge du bâtiment. */
  buildings: Record<string, BuildingEdit>;
}

const MAX_ENCODED_LEN = 1800;

export function emptyEdits(): CityEdits {
  return { terrain: {}, roads: {}, zones: {}, buildings: {} };
}

export function cloneEdits(e: CityEdits): CityEdits {
  const buildings: Record<string, BuildingEdit> = {};
  for (const [k, v] of Object.entries(e.buildings)) buildings[k] = { ...v };
  return {
    terrain: { ...e.terrain },
    roads: { ...e.roads },
    zones: { ...e.zones },
    buildings
  };
}

export function countEdits(e: CityEdits): number {
  return (
    Object.keys(e.terrain).length +
    Object.keys(e.roads).length +
    Object.keys(e.zones).length +
    Object.keys(e.buildings).length
  );
}

/** Clé cellule "x,z" à partir d'une coordonnée monde (clampée dans la grille). */
export function cellKeyFromWorld(x: number, z: number): string {
  const ix = Math.min(GRID - 1, Math.max(0, Math.floor((x + HALF) / CELL)));
  const iz = Math.min(GRID - 1, Math.max(0, Math.floor((z + HALF) / CELL)));
  return `${ix},${iz}`;
}

export function parseCellKey(key: string, size = GRID): [number, number] | null {
  const parts = key.split(',');
  if (parts.length !== 2) return null;
  const x = Number(parts[0]);
  const z = Number(parts[1]);
  if (!Number.isInteger(x) || !Number.isInteger(z)) return null;
  if (x < 0 || z < 0 || x >= size || z >= size) return null;
  return [x, z];
}

/** Sérialise les retouches en jeton URL compact et déterministe. */
export function encodeEdits(e: CityEdits, size = GRID): string {
  const tokens: string[] = [];

  for (const k of Object.keys(e.terrain).sort()) {
    const v = Math.round(e.terrain[k]);
    if (!v) continue;
    const p = parseCellKey(k, size);
    if (!p) continue;
    tokens.push(`t.${p[0]}.${p[1]}.${v > 0 ? `+${v}` : v}`);
  }
  for (const k of Object.keys(e.roads).sort()) {
    const p = parseCellKey(k, size);
    if (!p) continue;
    tokens.push(`r.${p[0]}.${p[1]}.${e.roads[k]}`);
  }
  for (const k of Object.keys(e.zones).sort()) {
    const p = parseCellKey(k, size);
    const code = ZONE_CODE[e.zones[k]];
    if (!p || !code) continue;
    tokens.push(`z.${p[0]}.${p[1]}.${code}`);
  }
  for (const k of Object.keys(e.buildings).sort()) {
    const p = parseCellKey(k, size);
    const b = e.buildings[k];
    if (!p || !b) continue;
    const sIdx = b.style ? STYLE_CYCLE.indexOf(b.style) : -1;
    const st = sIdx >= 0 ? String(sIdx) : '-';
    const fd = b.floorDelta ? Math.round(b.floorDelta) : 0;
    const flags = `${b.demolish ? 'X' : ''}${b.landmark ? 'L' : ''}`;
    if (st === '-' && fd === 0 && !flags) continue;
    tokens.push(`b.${p[0]}.${p[1]}.${st}.${fd}.${flags}`);
  }

  let out = '';
  for (const tok of tokens) {
    const next = out ? `${out}~${tok}` : tok;
    if (next.length > MAX_ENCODED_LEN) break;
    out = next;
  }
  return out;
}

/** Décode un jeton URL d'éditions ; ignore silencieusement toute entrée invalide. */
export function decodeEdits(raw: string | null | undefined, size = GRID): CityEdits {
  const out = emptyEdits();
  if (!raw || typeof raw !== 'string') return out;
  const trimmed = raw.trim().slice(0, MAX_ENCODED_LEN * 2);
  if (!trimmed) return out;

  for (const tok of trimmed.split('~')) {
    const parts = tok.split('.');
    if (parts.length < 4) continue;
    const kind = parts[0];
    const x = Number(parts[1]);
    const z = Number(parts[2]);
    if (!Number.isInteger(x) || !Number.isInteger(z) || x < 0 || z < 0 || x >= size || z >= size) continue;
    const key = `${x},${z}`;

    if (kind === 't' && parts.length === 4) {
      const d = Number(parts[3]);
      if (Number.isInteger(d) && d !== 0 && d >= -8 && d <= 8) out.terrain[key] = d;
    } else if (kind === 'r' && parts.length === 4) {
      if (parts[3] === '1') out.roads[key] = 1;
      else if (parts[3] === '0') out.roads[key] = 0;
    } else if (kind === 'z' && parts.length === 4) {
      const d = CODE_ZONE[parts[3]];
      if (d) out.zones[key] = d;
    } else if (kind === 'b' && parts.length === 6) {
      const b: BuildingEdit = {};
      if (parts[3] !== '-') {
        const sIdx = Number(parts[3]);
        if (Number.isInteger(sIdx) && sIdx >= 0 && sIdx < STYLE_CYCLE.length) {
          b.style = STYLE_CYCLE[sIdx];
        }
      }
      const fd = Number(parts[4]);
      if (Number.isInteger(fd) && fd !== 0) {
        b.floorDelta = Math.max(-8, Math.min(14, fd));
      }
      if (parts[5].includes('X')) b.demolish = true;
      if (parts[5].includes('L')) b.landmark = true;
      if (b.style || b.floorDelta || b.demolish || b.landmark) {
        out.buildings[key] = b;
      }
    }
  }
  return out;
}

/** Applique un coup de pinceau de sculpture sur la grille (rayon 0 = 1×1, rayon 1 = 3×3). */
export function applyBrushEdit(
  edits: CityEdits,
  tool: Exclude<SculptTool, 'inspect'>,
  cx: number,
  cz: number,
  radius: 0 | 1
): CityEdits {
  const next = cloneEdits(edits);
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx;
      const z = cz + dz;
      if (x < 0 || z < 0 || x >= GRID || z >= GRID) continue;
      const key = `${x},${z}`;
      if (tool === 'raise') {
        const cur = next.terrain[key] ?? 0;
        const v = Math.min(7, cur + 1);
        if (v === 0) delete next.terrain[key];
        else next.terrain[key] = v;
      } else if (tool === 'lower') {
        const cur = next.terrain[key] ?? 0;
        const v = Math.max(-7, cur - 1);
        if (v === 0) delete next.terrain[key];
        else next.terrain[key] = v;
        // Creuser un canal retire une route forcée sur cette cellule.
        if (v <= -2) delete next.roads[key];
      } else if (tool === 'road') {
        next.roads[key] = 1;
      } else {
        // Zonage direct : downtown / industry / park
        next.zones[key] = tool;
        // Retire une route peinte si on zone en parc ou quartier sur une cellule.
        if (next.roads[key] === 1) delete next.roads[key];
      }
    }
  }
  return next;
}

export type BuildingAction = 'cycleStyle' | 'grow' | 'shrink' | 'demolish' | 'landmark' | 'reset';

/** Applique une mutation directe sur un bâtiment cliqué. */
export function applyBuildingMutation(
  edits: CityEdits,
  key: string,
  action: BuildingAction,
  currentStyle: StyleId
): CityEdits {
  const next = cloneEdits(edits);
  if (action === 'reset') {
    delete next.buildings[key];
    return next;
  }
  const cur: BuildingEdit = { ...(next.buildings[key] ?? {}) };
  if (action === 'cycleStyle') {
    const base = cur.style ?? currentStyle;
    const i = STYLE_CYCLE.indexOf(base);
    cur.style = STYLE_CYCLE[(i + 1) % STYLE_CYCLE.length];
    delete cur.demolish;
  } else if (action === 'grow') {
    cur.floorDelta = Math.min(14, (cur.floorDelta ?? 0) + 2);
    delete cur.demolish;
  } else if (action === 'shrink') {
    cur.floorDelta = Math.max(-8, (cur.floorDelta ?? 0) - 2);
    delete cur.demolish;
  } else if (action === 'demolish') {
    if (cur.demolish) delete cur.demolish;
    else {
      cur.demolish = true;
      delete cur.landmark;
    }
  } else if (action === 'landmark') {
    if (cur.landmark) delete cur.landmark;
    else {
      cur.landmark = true;
      delete cur.demolish;
      cur.floorDelta = Math.max(cur.floorDelta ?? 0, 4);
    }
  }

  if (!cur.style && !cur.floorDelta && !cur.demolish && !cur.landmark) {
    delete next.buildings[key];
  } else {
    next.buildings[key] = cur;
  }
  return next;
}

/** Applique les décalages de terrain sur la carte de hauteurs. */
export function applyTerrainEdits(heights: Int16Array, edits: CityEdits): void {
  for (const [k, delta] of Object.entries(edits.terrain)) {
    const p = parseCellKey(k);
    if (!p) continue;
    const i = p[1] * GRID + p[0];
    heights[i] = Math.min(LEVELS - 1, Math.max(0, heights[i] + delta));
  }
}

/** Applique les surcharges de voirie (et rehausse hors de l'eau les routes peintes). */
export function applyRoadEdits(roadMask: Uint8Array, heights: Int16Array, edits: CityEdits): void {
  for (const [k, v] of Object.entries(edits.roads)) {
    const p = parseCellKey(k);
    if (!p) continue;
    const i = p[1] * GRID + p[0];
    roadMask[i] = v;
    if (v === 1 && heights[i] < WATER_LEVEL) {
      heights[i] = WATER_LEVEL;
    }
  }
}

/** Renvoie le quartier forcé si une parcelle contient au moins une cellule rezonée. */
export function zoneOverrideForParcel(parcel: Parcel, edits: CityEdits): District | null {
  if (Object.keys(edits.zones).length === 0) return null;
  const votes: Partial<Record<District, number>> = {};
  let best: District | null = null;
  let bestN = 0;
  for (const c of parcel.cells) {
    const z = edits.zones[`${c.x},${c.z}`];
    if (!z) continue;
    const n = (votes[z] ?? 0) + 1;
    votes[z] = n;
    if (n > bestN) {
      bestN = n;
      best = z;
    }
  }
  return best;
}

/** Pile Undo / Redo bornée pour les retouches de la ville. */
export class EditHistory {
  private stack: string[] = [''];
  private idx = 0;

  constructor(initial = '') {
    this.stack = [initial];
    this.idx = 0;
  }

  get current(): string {
    return this.stack[this.idx];
  }

  get canUndo(): boolean {
    return this.idx > 0;
  }

  get canRedo(): boolean {
    return this.idx < this.stack.length - 1;
  }

  reset(encoded = ''): void {
    this.stack = [encoded];
    this.idx = 0;
  }

  push(encoded: string): void {
    if (encoded === this.current) return;
    this.stack.splice(this.idx + 1);
    this.stack.push(encoded);
    if (this.stack.length > 60) this.stack.shift();
    this.idx = this.stack.length - 1;
  }

  undo(): string | null {
    if (!this.canUndo) return null;
    this.idx -= 1;
    return this.current;
  }

  redo(): string | null {
    if (!this.canRedo) return null;
    this.idx += 1;
    return this.current;
  }
}
