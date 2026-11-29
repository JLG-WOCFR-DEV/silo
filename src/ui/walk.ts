/** Commandes de la marche : clavier (positions physiques WASD/ZQSD, flèches) et glisser pour regarder. */
import * as THREE from 'three';
import { spawn, step } from '../world/walkable';
import type { WalkWorld } from '../world/walkable';

const EYE = 0.36;
const SPEED = 1.5;
const TURN = 1.7;
const KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'
]);

export class WalkController {
  readonly camera = new THREE.PerspectiveCamera(68, 1, 0.08, 320);
  private world: WalkWorld | null = null;
  private pos = { x: 0, y: 0, z: 0 };
  private eyeY = 0;
  private yaw = 0;
  private pitch = 0;
  private held = new Set<string>();
  private drag: { id: number; x: number; y: number } | null = null;

  constructor(
    dom: HTMLElement,
    private onExit: () => void
  ) {
    this.camera.rotation.order = 'YXZ';
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.world || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
        if (e.code === 'Escape') {
          e.stopImmediatePropagation();
          this.onExit();
        } else if (KEYS.has(e.code)) {
          // Les raccourcis S, ← et → ne doivent pas se déclencher en marchant.
          e.preventDefault();
          e.stopImmediatePropagation();
          this.held.add(e.code);
        }
      },
      true
    );
    window.addEventListener('keyup', (e) => this.held.delete(e.code), true);
    window.addEventListener('blur', () => this.held.clear());
    dom.addEventListener('pointerdown', (e) => {
      if (this.world) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.yaw += (e.clientX - this.drag.x) * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - this.drag.y) * 0.004, -1.2, 1.2);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    const drop = (): void => {
      this.drag = null;
    };
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
  }

  get active(): boolean {
    return this.world !== null;
  }

  get position(): { x: number; y: number; z: number } {
    return { ...this.pos };
  }

  /** Renvoie false si la ville n'a aucune rue praticable. */
  enter(world: WalkWorld): boolean {
    const s = spawn(world);
    if (!s) return false;
    this.world = world;
    this.pos = { x: s.x, y: s.y, z: s.z };
    this.eyeY = s.y + EYE;
    this.yaw = s.yaw;
    this.pitch = 0;
    this.held.clear();
    this.place();
    return true;
  }

  leave(): void {
    this.world = null;
    this.drag = null;
    this.held.clear();
  }

  /** Bouton tactile : équivaut à une touche tenue. */
  press(code: string, on: boolean): void {
    if (on && this.world) this.held.add(code);
    else this.held.delete(code);
  }

  update(dt: number, floor = -Infinity): void {
    if (!this.world) return;
    const on = (a: string, b?: string): number => (this.held.has(a) || (b !== undefined && this.held.has(b)) ? 1 : 0);
    this.yaw += (on('ArrowLeft') - on('ArrowRight')) * TURN * dt;
    const fwd = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    const side = on('KeyD') - on('KeyA');
    const len = Math.hypot(fwd, side);
    if (len > 0) {
      const v = ((on('ShiftLeft', 'ShiftRight') ? 2.4 : 1) * SPEED * dt) / len;
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      this.pos = step(this.world, this.pos, (-sin * fwd + cos * side) * v, (-cos * fwd - sin * side) * v);
    }
    const eye = Math.max(this.pos.y + EYE, floor + EYE * 0.6);
    this.eyeY += (eye - this.eyeY) * Math.min(1, dt * 9);
    this.place();
  }

  private place(): void {
    this.camera.position.set(this.pos.x, this.eyeY, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
