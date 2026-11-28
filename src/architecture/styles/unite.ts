/** Unité d'habitation : barre sur pilotis, brise-soleil. */
import { FLOOR_H } from '../../types';
import type { RNG } from '../../core/rng';
import { box, cyl, tree } from '../builder';
import type { StyleFn } from '../builder';

function sh(rng: RNG): number {
  return rng.range(0.9, 1.05);
}

export const unite: StyleFn = (c) => {
  const { rng } = c;
  const floors = Math.max(3, Math.min(c.maxFloors, 9));
  const pilotisH = 1.1;
  const slabH = floors * FLOOR_H * 1.05;

  const nP = Math.max(4, Math.round(c.w / 2.2));
  for (let i = 0; i < nP; i++) {
    const px = c.x - c.w / 2 + ((i + 0.5) * c.w) / nP;
    cyl(c.b, 'dark', px, c.baseY + pilotisH / 2, c.z - c.d * 0.22, 0.2, 0.28, pilotisH, 6, 0.9);
    cyl(c.b, 'dark', px, c.baseY + pilotisH / 2, c.z + c.d * 0.22, 0.2, 0.28, pilotisH, 6, 0.9);
  }

  const slabY = c.baseY + pilotisH;
  box(c.b, 'primary', c.x, slabY + slabH / 2, c.z, c.w, slabH, c.d, sh(rng));

  if (c.detail > 0) {
    const bands = Math.max(2, floors);
    for (let i = 0; i <= bands; i++) {
      const by = slabY + (i * slabH) / bands;
      box(c.b, 'secondary', c.x, by, c.z, c.w + 0.24, 0.12, c.d + 0.24, sh(rng));
    }
    box(c.b, 'glass', c.x, slabY + slabH * 0.5, c.z, c.w + 0.06, slabH * 0.82, c.d + 0.06, 1);
  }

  const roofY = slabY + slabH;
  box(c.b, 'dark', c.x, roofY + 0.08, c.z, c.w + 0.1, 0.16, c.d + 0.1, 0.9);
  box(c.b, 'secondary', c.x - c.w * 0.22, roofY + 0.5, c.z - c.d * 0.18, c.w * 0.3, 0.75, c.d * 0.3, sh(rng));
  box(c.b, 'accent', c.x + c.w * 0.25, roofY + 0.42, c.z + c.d * 0.2, 1, 0.6, 1, 1);

  if (c.detail > 0) {
    if (c.greenery) {
      tree(c.b, c.x + c.w * 0.05, roofY + 0.16, c.z - c.d * 0.15, rng.range(0.8, 1.1), rng);
    }
  }
  if (c.detail > 1 && rng.chance(0.5)) {
    box(c.b, 'dark', c.x - c.w * 0.3, roofY + 0.9, c.z + c.d * 0.28, 0.08, 1.5, 0.08, 1);
  }
};
