/** Arc colossal (tore demi-cercle + piles). */
import * as THREE from 'three';
import type { RNG } from '../../core/rng';
import { box } from '../builder';
import type { StyleFn } from '../builder';

function sh(rng: RNG): number {
  return rng.range(0.9, 1.05);
}

export const colossalArch: StyleFn = (c) => {
  const { rng } = c;
  const along = c.w >= c.d ? 'x' : 'z';
  const span = (along === 'x' ? c.w : c.d) * 0.92;
  const depth = (along === 'x' ? c.d : c.w) * 0.8;
  const pierW = Math.max(1.4, span * 0.24);
  const pierD = Math.max(1.4, depth * 0.55);
  const H = Math.max(3, Math.min(c.maxFloors, 12) * 0.62);

  const off = span / 2 - pierW / 2;
  for (const s of [-1, 1]) {
    const px = along === 'x' ? c.x + off * s : c.x;
    const pz = along === 'x' ? c.z : c.z + off * s;
    const pw = along === 'x' ? pierW : pierD;
    const pd = along === 'x' ? pierD : pierW;
    box(c.b, 'secondary', px, c.baseY + H / 2, pz, pw, H, pd, sh(rng));
    box(c.b, 'dark', px, c.baseY + H + 0.14, pz, pw + 0.3, 0.28, pd + 0.3, 0.9);

    if (c.detail > 0) {
      const bands = Math.max(1, Math.round(H / 2.4));
      for (let b = 1; b <= bands; b++) {
        const by = c.baseY + (b * H) / (bands + 1);
        box(c.b, 'accent', px, by, pz, pw + 0.12, 0.14, pd + 0.12, 1);
      }
    }
  }

  const R = span / 2 - pierW / 2;
  const torus = new THREE.TorusGeometry(R, pierW * 0.42, 7, 14, Math.PI);
  if (along === 'z') torus.rotateY(Math.PI / 2);
  torus.translate(c.x, c.baseY + H, c.z);
  const count = torus.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const s = sh(rng);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = s;
    colors[i * 3 + 1] = s;
    colors[i * 3 + 2] = s;
  }
  torus.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  c.b.add('secondary', torus);

  box(
    c.b,
    'accent',
    c.x,
    c.baseY + H + R + 0.2,
    c.z,
    along === 'x' ? 0.5 : 0.7,
    0.4,
    along === 'x' ? 0.7 : 0.5,
    1
  );

  if (c.detail > 1 && rng.chance(0.6)) {
    box(
      c.b,
      'dark',
      c.x,
      c.baseY + H * 0.35,
      c.z,
      along === 'x' ? span * 0.4 : 0.5,
      0.24,
      along === 'x' ? 0.5 : span * 0.4,
      0.85
    );
  }
};
