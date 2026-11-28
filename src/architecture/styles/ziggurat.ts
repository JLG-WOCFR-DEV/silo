/** Ziggurat : terrasses empilées. */
import { FLOOR_H } from '../../types';
import type { RNG } from '../../core/rng';
import { box } from '../builder';
import type { StyleFn } from '../builder';

function sh(rng: RNG): number {
  return rng.range(0.88, 1.06);
}

export const ziggurat: StyleFn = (c) => {
  const { rng } = c;
  const tiers = 3 + Math.floor(rng.next() * 3);
  const w = c.w;
  const d = c.d;
  let y = c.baseY;
  const th = FLOOR_H * 1.45 * (tiers >= 5 ? 1.15 : 1);

  for (let i = 0; i < tiers; i++) {
    const t = tiers > 1 ? i / (tiers - 1) : 0;
    const s = 1 - t * 0.55;
    box(c.b, i % 2 === 0 ? 'primary' : 'secondary', c.x, y + th / 2, c.z, w * s, th, d * s, sh(rng));
    y += th;
  }

  const capW = Math.max(0.8, w * 0.2);
  const capD = Math.max(0.8, d * 0.2);
  box(c.b, 'accent', c.x, y + 0.42, c.z, capW, 0.84, capD, 1);

  if (c.detail > 1) {
    const s = 0.45;
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      box(
        c.b,
        'dark',
        c.x + (w * s / 2) * ox,
        y - th + 0.25,
        c.z + (d * s / 2) * oz,
        0.22,
        0.5,
        0.22,
        0.9
      );
    }
  }
};
