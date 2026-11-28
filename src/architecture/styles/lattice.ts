/** Tour treillis : ossature ajourée. */
import type { RNG } from '../../core/rng';
import { box } from '../builder';
import type { StyleFn } from '../builder';

function sh(rng: RNG): number {
  return rng.range(0.9, 1.05);
}

export const lattice: StyleFn = (c) => {
  const { rng } = c;
  const H = Math.min(c.maxFloors, 14) * 0.72 + 2.2;
  const w0 = Math.min(c.w, c.d) * 0.92;
  const sections = 3;

  box(c.b, 'primary', c.x, c.baseY + H / 2, c.z, w0 * 0.34, H, w0 * 0.34, sh(rng));

  for (let s = 0; s < sections; s++) {
    const sw = w0 * (1 - s * 0.22);
    const sy = c.baseY + (s * H) / sections;
    const shh = H / sections;
    const ox = sw / 2;

    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      box(
        c.b,
        'dark',
        c.x + ox * dx,
        sy + shh / 2,
        c.z + ox * dz,
        0.24,
        shh,
        0.24,
        0.9
      );
    }

    const rings = Math.max(2, Math.round(shh / 1.05));
    for (let k = 1; k <= rings; k++) {
      const ry = sy + ((k * shh) / (rings + 1));
      for (const sz of [-1, 1]) {
        box(c.b, 'secondary', c.x, ry, c.z + ox * sz, sw + 0.16, 0.13, 0.2, sh(rng));
        box(c.b, 'secondary', c.x + ox * sz, ry, c.z, 0.2, 0.13, sw + 0.16, sh(rng));
      }
    }
  }

  box(c.b, 'accent', c.x, c.baseY + H + 0.14, c.z, w0 * 0.3, 0.28, w0 * 0.3, 1);
  if (c.detail > 0 && rng.chance(0.5)) {
    box(c.b, 'dark', c.x, c.baseY + H + 1, c.z, 0.06, 1.6, 0.06, 1);
  }
};
