import { MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { Matrix4 } from 'three';
import { canFly } from '../world/walkable';
import type { WalkWorld } from '../world/walkable';

export type ImmersiveView = 'drone' | 'train' | 'barge';

export const IMMERSION_LABELS = {
  fr: { drone: 'Vol FPV', train: 'Cabine du train', barge: 'Cabine de barge' },
  en: { drone: 'FPV flight', train: 'Train cab', barge: 'Barge cab' }
} as const;

const FLIGHT_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyX', 'ShiftLeft', 'ShiftRight'
]);
const UP = new Vector3(0, 1, 0);
const AXES = ['x', 'y', 'z'] as const;

export class ImmersiveCamera {
  readonly camera = new PerspectiveCamera(70, 1, 0.08, 320);
  mode: ImmersiveView | null = null;
  private readonly keys = new Set<string>();
  private readonly velocity = new Vector3();
  private readonly desired = new Vector3();
  private readonly bow = new Vector3();
  private readonly look = new Vector3();
  private readonly mountRotation = new Quaternion();
  private yaw = 0;
  private pitch = 0;
  private bank = 0;
  private tilt = 0;
  private drag: { id: number; x: number; y: number } | null = null;

  constructor(canvas: HTMLElement, exit: () => void, overlayOpen: () => boolean) {
    this.camera.rotation.order = 'YXZ';
    window.addEventListener('keydown', (e) => {
      if (!this.mode || e.metaKey || e.ctrlKey || e.altKey || overlayOpen()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        exit();
        return;
      }
      if (this.mode !== 'drone' || !FLIGHT_KEYS.has(e.code)) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, select, textarea, [contenteditable], dialog')) return;
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.press(e.code, true);
    }, true);
    window.addEventListener('keyup', (e) => this.press(e.code, false), true);
    const clearInput = (): void => {
      this.keys.clear();
      this.drag = null;
    };
    window.addEventListener('blur', clearInput);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearInput();
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (this.mode === 'drone' && e.button === 0) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (this.drag?.id !== e.pointerId) return;
      this.yaw -= (e.clientX - this.drag.x) * 0.004;
      this.pitch = MathUtils.clamp(this.pitch - (e.clientY - this.drag.y) * 0.004, -1.25, 1.25);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    const release = (e: PointerEvent): void => {
      if (this.drag?.id === e.pointerId) this.drag = null;
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  }

  press(code: string, held: boolean): void {
    if (held && this.mode === 'drone') this.keys.add(code);
    else this.keys.delete(code);
  }

  enter(mode: ImmersiveView): void {
    this.leave();
    this.mode = mode;
    this.yaw = 0;
    this.pitch = -0.24;
    this.bank = 0;
    this.tilt = 0;
    this.camera.position.set(0, 24, 18);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  leave(): void {
    this.mode = null;
    this.drag = null;
    this.keys.clear();
    this.velocity.set(0, 0, 0);
  }

  fly(world: WalkWorld, dt: number, water: number, reduceMotion: boolean, paused: boolean): void {
    if (paused) {
      this.keys.clear();
      this.drag = null;
    }
    const on = (key: string): number => Number(this.keys.has(key));
    const forward = on('KeyW') - on('KeyS');
    const side = on('KeyD') - on('KeyA');
    const turn = on('ArrowLeft') - on('ArrowRight');
    this.yaw += turn * dt * 1.55;
    this.pitch = MathUtils.clamp(this.pitch + (on('ArrowUp') - on('ArrowDown')) * dt, -1.25, 1.25);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const speed = on('ShiftLeft') || on('ShiftRight') ? 16 : 8;
    this.desired.set(cos * side - sin * forward, (on('Space') - on('KeyX')) * 0.75, -sin * side - cos * forward);
    this.desired.clampLength(0, 1).multiplyScalar(speed);
    this.velocity.lerp(this.desired, 1 - Math.exp(-dt * 5));

    const p = this.camera.position;
    // Une crue ou un saut d'époque peut déplacer la limite autour d'un drone immobile.
    while (!canFly(world, p.x, p.y, p.z, water) && p.y < 80) p.y = Math.min(80, p.y + 0.5);
    const steps = Math.max(1, Math.ceil(this.velocity.length() * dt / 0.18));
    for (let i = 0; i < steps; i++) {
      for (const axis of AXES) {
        const d = this.velocity[axis] * dt / steps;
        if (!d) continue;
        p[axis] += d;
        if (!canFly(world, p.x, p.y, p.z, water)) {
          p[axis] -= d;
          this.velocity[axis] = 0;
        }
      }
    }
    const response = 1 - Math.exp(-dt * 6);
    this.bank = reduceMotion ? 0 : MathUtils.lerp(this.bank, -0.15 * side + 0.08 * turn, response);
    this.tilt = reduceMotion ? 0 : MathUtils.lerp(this.tilt, -0.06 * forward, response);
    this.camera.rotation.set(this.pitch + this.tilt, this.yaw, this.bank);
  }

  ride(matrix: Matrix4, barge: boolean, dt: number): void {
    // +Z pour le wagon de tête, +X pour la proue de barge.
    this.bow.set(barge ? 1.05 : 0, barge ? 0.82 : 0.52, barge ? 0 : 1.01).applyMatrix4(matrix);
    this.look.set(barge ? 1 : 0, 0, barge ? 0 : 1).transformDirection(matrix);
    this.camera.position.copy(this.bow);
    this.mountRotation.copy(this.camera.quaternion);
    this.camera.up.copy(UP);
    this.camera.lookAt(this.look.add(this.bow));
    if (dt > 0) this.camera.quaternion.slerp(this.mountRotation, Math.exp(-dt * 8));
  }
}
