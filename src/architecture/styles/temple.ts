/** Temple : colonnade et fronton. */
import type { RNG } from '../../core/rng';
import { box, cyl } from '../builder';
import type { StyleFn } from '../builder';

function sh(rng: RNG): number {
  return rng.range(0.9, 1.05);
}

export const temple: StyleFn = (c) => {
  const { rng } = c;
  const steps = rng.chance(0.5) ? 2 : 1;
  let y = c.baseY;
  let w = c.w;
  let d = c.d;
  for (let i = 0; i < steps; i++) {
    const h = 0.28;
    box(c.b, 'secondary', c.x, y + h / 2, c.z, w, h, d, sh(rng));
    y += h;
    w = Math.max(2, w - 0.7);
    d = Math.max(2, d - 0.7);
  }

  const colH = Math.max(1.4, Math.min(c.maxFloors, 6) * 0.55);
  const nx = Math.max(2, Math.round(w / 1.5));
  const nz = Math.max(2, Math.round(d / 1.5));
  const colR = 0.15;
  for (let i = 0; i < nx; i++) {
    const x = c.x - w / 2 + ((i + 0.5) * w) / nx;
    cyl(c.b, 'secondary', x, y + colH / 2, c.z - d / 2 + 0.32, colR, colR * 1.15, colH, 7, sh(rng));
    cyl(c.b, 'secondary', x, y + colH / 2, c.z + d / 2 - 0.32, colR, colR * 1.15, colH, 7, sh(rng));
  }
  for (let i = 1; i < nz - 1; i++) {
    const z = c.z - d / 2 + ((i + 0.5) * d) / nz;
    cyl(c.b, 'secondary', c.x - w / 2 + 0.32, y + colH / 2, z, colR, colR * 1.15, colH, 7, sh(rng));
    cyl(c.b, 'secondary', c.x + w / 2 - 0.32, y + colH / 2, z, colR, colR * 1.15, colH, 7, sh(rng));
  }

  y += colH;
  box(c.b, 'primary', c.x, y + 0.18, c.z, w + 0.25, 0.36, d + 0.25, sh(rng));
  y += 0.36;

  box(c.b, 'primary', c.x, y + 0.3, c.z, w * 0.62, 0.6, d * 0.62, sh(rng));
  y += 0.6;
  box(c.b, 'accent', c.x, y + 0.22, c.z, w * 0.3, 0.44, d * 0.3, 1);

  if (c.detail > 0) {
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      box(
        c.b,
        'accent',
        c.x + (w / 2 - 0.3) * ox,
        y - 0.1,
        c.z + (d / 2 - 0.3) * oz,
        0.24,
        0.5,
        0.24,
        1
      );
    }
  }
};
