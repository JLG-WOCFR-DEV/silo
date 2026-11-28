/** Hyperboloïde de révolution (LatheGeometry). */
import * as THREE from 'three';
import type { RNG } from '../../core/rng';
import { box, cyl } from '../builder';
import type { StyleFn } from '../builder';

function sh(rng: RNG): number {
  return rng.range(0.9, 1.05);
}

export const hyperboloid: StyleFn = (c) => {
  const { rng } = c;
  const H = Math.max(3.5, Math.min(c.maxFloors, 13) * 0.72);
  const rBase = Math.min(c.w, c.d) * 0.52;
  const rWaist = rBase * rng.range(0.28, 0.42);
  const segs = 10;
  const pts: THREE.Vector2[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = rWaist + (rBase - rWaist) * Math.pow(2 * t - 1, 2);
    pts.push(new THREE.Vector2(r, t * H));
  }
  const g = new THREE.LatheGeometry(pts, segs);
  g.translate(c.x, c.baseY, c.z);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const s = sh(rng);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = s;
    colors[i * 3 + 1] = s;
    colors[i * 3 + 2] = s;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  c.b.add('primary', g);

  box(c.b, 'dark', c.x, c.baseY + 0.06, c.z, rBase * 2.1, 0.14, rBase * 2.1, 0.9);
  cyl(c.b, 'accent', c.x, c.baseY + H + 0.1, c.z, rWaist * 1.5, rWaist * 1.5, 0.2, 10, 1);
  cyl(c.b, 'accent', c.x, c.baseY + H * 0.5, c.z, rWaist * 1.12, rWaist * 1.12, 0.12, 10, 1);

  if (c.detail > 0 && rng.chance(0.5)) {
    cyl(c.b, 'dark', c.x, c.baseY + H + 1.1, c.z, 0.04, 0.04, 2, 5, 1);
  }
  if (c.detail > 1) {
    const ringN = Math.max(2, Math.round(H / 2.2));
    for (let i = 1; i <= ringN; i++) {
      const t = i / (ringN + 1);
      const r = rWaist + (rBase - rWaist) * Math.pow(2 * t - 1, 2);
      cyl(c.b, 'secondary', c.x, c.baseY + t * H, c.z, r + 0.05, r + 0.05, 0.1, segs, 0.95);
    }
  }
};
