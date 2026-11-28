/**
 * Outil de sculpture urbaine : curseur 3D sur la grille, ray-march sur le relief
 * et barre flottante d'outils (relief, canal, route, zonage, undo/redo).
 */
import * as THREE from 'three';
import { CELL, GRID, HALF, LEVELS, STEP, WATER_LEVEL } from '../types';
import type { SculptTool } from '../types';

const TOOL_COLORS: Record<SculptTool, number> = {
  inspect: 0xffffff,
  raise: 0xff4300,
  lower: 0x5a8aa0,
  road: 0xffc233,
  downtown: 0xe8501f,
  industry: 0x8b9bd4,
  park: 0x58b58f
};

/**
 * Trouve la cellule (ix, iz) du terrain frappée par le rayon (ray-march exact sur la carte de hauteurs).
 */
export function pickGridCell(
  ray: THREE.Ray,
  heights: Int16Array
): { ix: number; iz: number; y: number } | null {
  const maxY = (LEVELS + 1) * STEP;
  const minY = -0.5;
  const box = new THREE.Box3(
    new THREE.Vector3(-HALF, minY, -HALF),
    new THREE.Vector3(HALF, maxY, HALF)
  );
  const entry = new THREE.Vector3();
  if (!ray.intersectBox(box, entry)) return null;

  const dir = ray.direction;
  const stepSize = 0.45;
  const maxSteps = 340;
  let px = entry.x;
  let py = entry.y;
  let pz = entry.z;

  for (let s = 0; s < maxSteps; s++) {
    const ix = Math.floor((px + HALF) / CELL);
    const iz = Math.floor((pz + HALF) / CELL);
    if (ix >= 0 && iz >= 0 && ix < GRID && iz < GRID) {
      const lvl = heights[iz * GRID + ix];
      const surfaceY = lvl < WATER_LEVEL ? WATER_LEVEL * STEP - 0.28 : (lvl + 1) * STEP;
      if (py <= surfaceY + 0.06) {
        return { ix, iz, y: surfaceY };
      }
    } else if (s > 4) {
      break;
    }
    px += dir.x * stepSize;
    py += dir.y * stepSize;
    pz += dir.z * stepSize;
    if (py < minY - 1) break;
  }

  // Repli sur le plan d'eau si le rayon rase le bord.
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(WATER_LEVEL * STEP - 0.28));
  const hit = new THREE.Vector3();
  if (!ray.intersectPlane(plane, hit)) return null;
  const ix = Math.floor((hit.x + HALF) / CELL);
  const iz = Math.floor((hit.z + HALF) / CELL);
  if (ix < 0 || iz < 0 || ix >= GRID || iz >= GRID) return null;
  const lvl = heights[iz * GRID + ix];
  return { ix, iz, y: lvl < WATER_LEVEL ? WATER_LEVEL * STEP - 0.28 : (lvl + 1) * STEP };
}

export interface SculptLabels {
  tools: Record<SculptTool, string>;
  undo: string;
  redo: string;
  clear: string;
  close: string;
}

export interface SculptCallbacks {
  onTool(tool: SculptTool): void;
  onRadius(r: 0 | 1): void;
  onUndo(): void;
  onRedo(): void;
  onClear(): void;
  onClose(): void;
}

const TOOL_ORDER: readonly SculptTool[] = [
  'inspect', 'raise', 'lower', 'road', 'downtown', 'industry', 'park'
];

export class SculptUI {
  readonly cursor: THREE.Group;
  private ringMat: THREE.LineBasicMaterial;
  private fillMat: THREE.MeshBasicMaterial;
  private open = false;
  private tool: SculptTool = 'inspect';
  private radius: 0 | 1 = 0;

  constructor(
    scene: THREE.Scene,
    private barEl: HTMLElement
  ) {
    this.cursor = new THREE.Group();
    this.ringMat = new THREE.LineBasicMaterial({ color: 0xff4300, depthTest: false });
    const pts = [
      new THREE.Vector3(-0.5, 0, -0.5),
      new THREE.Vector3(0.5, 0, -0.5),
      new THREE.Vector3(0.5, 0, 0.5),
      new THREE.Vector3(-0.5, 0, 0.5)
    ];
    const loop = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), this.ringMat);
    loop.renderOrder = 10;
    this.fillMat = new THREE.MeshBasicMaterial({
      color: 0xff4300,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.fillMat);
    plane.rotation.x = -Math.PI / 2;
    plane.renderOrder = 9;
    this.cursor.add(plane, loop);
    this.cursor.visible = false;
    scene.add(this.cursor);
  }

  get isOpen(): boolean {
    return this.open;
  }

  get activeTool(): SculptTool {
    return this.open ? this.tool : 'inspect';
  }

  get brushRadius(): 0 | 1 {
    return this.radius;
  }

  setOpen(on: boolean): void {
    this.open = on;
    if (on && this.tool === 'inspect') this.tool = 'raise';
    if (!on) this.cursor.visible = false;
    this.barEl.classList.toggle('open', on);
  }

  setTool(tool: SculptTool): void {
    this.tool = tool;
    const c = TOOL_COLORS[tool];
    this.ringMat.color.setHex(c);
    this.fillMat.color.setHex(c);
    if (tool === 'inspect') this.cursor.visible = false;
  }

  setRadius(r: 0 | 1): void {
    this.radius = r;
  }

  hover(cell: { ix: number; iz: number; y: number } | null): void {
    if (!this.open || this.tool === 'inspect' || !cell) {
      this.cursor.visible = false;
      return;
    }
    const span = (this.radius * 2 + 1) * CELL;
    this.cursor.scale.set(span, 1, span);
    this.cursor.position.set(
      (cell.ix + 0.5) * CELL - HALF,
      cell.y + 0.14,
      (cell.iz + 0.5) * CELL - HALF
    );
    this.cursor.visible = true;
  }

  renderBar(
    labels: SculptLabels,
    state: { editCount: number; canUndo: boolean; canRedo: boolean },
    cb: SculptCallbacks
  ): void {
    const frag = document.createDocumentFragment();

    for (const id of TOOL_ORDER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sb-tool${this.tool === id ? ' on' : ''}`;
      btn.dataset.tool = id;
      btn.textContent = labels.tools[id];
      btn.addEventListener('click', () => cb.onTool(id));
      frag.appendChild(btn);
    }

    const sep = document.createElement('span');
    sep.className = 'sb-sep';
    frag.appendChild(sep);

    const radBtn = document.createElement('button');
    radBtn.type = 'button';
    radBtn.className = 'sb-act';
    radBtn.textContent = this.radius === 0 ? '1×1' : '3×3';
    radBtn.addEventListener('click', () => cb.onRadius(this.radius === 0 ? 1 : 0));
    frag.appendChild(radBtn);

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'sb-act';
    undoBtn.textContent = labels.undo;
    undoBtn.disabled = !state.canUndo;
    undoBtn.addEventListener('click', () => cb.onUndo());
    frag.appendChild(undoBtn);

    const redoBtn = document.createElement('button');
    redoBtn.type = 'button';
    redoBtn.className = 'sb-act';
    redoBtn.textContent = labels.redo;
    redoBtn.disabled = !state.canRedo;
    redoBtn.addEventListener('click', () => cb.onRedo());
    frag.appendChild(redoBtn);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'sb-act sb-clear';
    clearBtn.textContent = state.editCount > 0 ? `${labels.clear} (${state.editCount})` : labels.clear;
    clearBtn.disabled = state.editCount === 0;
    clearBtn.addEventListener('click', () => cb.onClear());
    frag.appendChild(clearBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sb-act sb-x';
    closeBtn.title = labels.close;
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => cb.onClose());
    frag.appendChild(closeBtn);

    this.barEl.replaceChildren(frag);
  }
}
