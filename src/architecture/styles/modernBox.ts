/** Tour moderne : socle optionnel, bandes de verre, étages en retrait. */
import { FLOOR_H } from '../../types';
import type { RNG } from '../../core/rng';
import { box, cyl } from '../builder';
import type { PlotCtx, StyleFn } from '../builder';

function sh(rng: RNG): number {
  return rng.range(0.88, 1.06);
}

export const modernBox: StyleFn = (c) => {
  const { rng } = c;
  let w = c.w;
  let d = c.d;
  let y = c.baseY;

  if (c.maxFloors <= 3 && Math.min(w, d) > 4.5) {
    buildShed(c);
    return;
  }

  let floors = 1 + Math.floor(rng.next() * c.maxFloors);

  const podium =
    c.maxFloors >= 10 && Math.min(w, d) > 6.5 && rng.chance(0.55);
  if (podium) {
    const ph = (2 + Math.floor(rng.next() * 2)) * FLOOR_H;
    box(c.b, 'primary', c.x, y + ph / 2, c.z, w, ph, d, sh(rng));
    y += ph;
    w = Math.max(2.4, w * rng.range(0.5, 0.64));
    d = Math.max(2.4, d * rng.range(0.5, 0.64));
    floors = Math.max(5, Math.floor(floors * 0.75));
  }

  let i = 0;
  while (floors > 0) {
    const seg = Math.min(floors, 2 + Math.floor(rng.next() * 4));
    const hh = seg * FLOOR_H;
    const glassBand = c.detail > 0 && i > 0 && seg <= 3 && rng.chance(0.6);
    if (glassBand) {
      box(
        c.b,
        'glass',
        c.x,
        y + hh / 2,
        c.z,
        Math.max(1.5, w - 0.26),
        hh,
        Math.max(1.5, d - 0.26),
        1
      );
    } else {
      box(c.b, i === 0 ? 'secondary' : 'primary', c.x, y + hh / 2, c.z, w, hh, d, sh(rng));
    }
    y += hh;
    floors -= seg;
    i++;
    if (floors > 2 && rng.chance(0.5)) {
      w = Math.max(2.1, w * rng.range(0.74, 0.92));
      d = Math.max(2.1, d * rng.range(0.74, 0.92));
    }
  }

  box(c.b, 'dark', c.x, y + 0.09, c.z, w + 0.12, 0.18, d + 0.12, 0.92);
  if (c.detail > 0) {
    box(c.b, 'accent', c.x + w * 0.18, y + 0.52, c.z - d * 0.14, 1.05, 0.66, 1.05, 1);
  }
  if (c.detail > 1) {
    box(c.b, 'dark', c.x - w * 0.2, y + 0.44, c.z + d * 0.18, 1.3, 0.48, 1.1, 0.85);
  }
  if (c.detail > 0 && c.maxFloors >= 10 && rng.chance(0.4)) {
    cyl(c.b, 'dark', c.x, y + 2, c.z, 0.045, 0.045, 3.2, 6, 1);
  }
};

function buildShed(c: PlotCtx): void {
  const { rng } = c;
  const hh = FLOOR_H * 1.7;
  box(c.b, 'secondary', c.x, c.baseY + hh / 2, c.z, c.w, hh, c.d, sh(rng));

  const n = Math.max(1, Math.floor(c.w / 1.8));
  for (let i = 0; i < n; i++) {
    const rx = c.x - c.w / 2 + ((i + 0.5) * c.w) / n;
    cyl(
      c.b,
      'dark',
      rx,
      c.baseY + hh,
      c.z,
      0.62,
      0.62,
      c.d - 0.5,
      7,
      sh(rng),
      'z'
    );
  }

  if (rng.chance(0.55)) {
    const tx = c.x + c.w * 0.3;
    const tz = c.z + c.d * 0.28;
    cyl(c.b, 'primary', tx, c.baseY + 1.15, tz, 0.85, 0.85, 2.3, 9, sh(rng));
  }
  if (rng.chance(0.4)) {
    box(c.b, 'dark', c.x - c.w * 0.25, c.baseY + hh + 0.5, c.z - c.d * 0.22, 1, 1, 1, 0.85);
  }
}
