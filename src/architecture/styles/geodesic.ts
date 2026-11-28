/** Dôme géodésique (icosaèdre écrasé) sur socle. */
import { FLOOR_H } from '../../types';
import type { RNG } from '../../core/rng';
import { box, cyl, dome } from '../builder';
import type { StyleFn } from '../builder';

function sh(rng: RNG): number {
  return rng.range(0.9, 1.05);
}

export const geodesic: StyleFn = (c) => {
  const { rng } = c;
  const socleH = FLOOR_H * 1.6;
  box(c.b, 'secondary', c.x, c.baseY + socleH / 2, c.z, c.w, socleH, c.d, sh(rng));

  const r = Math.min(c.w, c.d) * 0.58;
  const domeMat = rng.chance(0.72) ? 'secondary' : 'glass';
  dome(c.b, domeMat, c.x, c.baseY + socleH + r * 0.32, c.z, r, 1);

  if (c.detail > 0) {
    cyl(
      c.b,
      'dark',
      c.x,
      c.baseY + socleH + r * 0.18,
      c.z,
      r * 0.92,
      r * 0.98,
      0.14,
      12,
      0.95
    );
    box(
      c.b,
      'accent',
      c.x,
      c.baseY + socleH * 0.7,
      c.z + c.d / 2 - 0.15,
      1.3,
      socleH * 1.15,
      0.4,
      1
    );
  }

  if (c.detail > 1 && rng.chance(0.6)) {
    dome(c.b, 'accent', c.x + r * 0.62, c.baseY + socleH + r * 0.16, c.z - r * 0.4, r * 0.28, 1);
  }
};
