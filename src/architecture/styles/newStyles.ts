/** Styles additionnels : coque mince, voûte, toile tendue, grand toit, plug-in. */
import * as THREE from 'three';
import type { RNG } from '../../core/rng';
import { box, cyl, shade } from '../builder';
import type { GeoBuckets, StyleFn } from '../builder';

function sh(rng: RNG): number {
  return rng.range(0.88, 1.06);
}

function halfVault(
  b: GeoBuckets,
  slot: Parameters<GeoBuckets['add']>[0],
  x: number,
  y: number,
  z: number,
  r: number,
  len: number,
  s: number
): void {
  const g = new THREE.CylinderGeometry(r, r, len, 12, 1, true, 0, Math.PI);
  g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  b.add(slot, shade(g, s));
}

export const thinShell: StyleFn = (c) => {
  const { rng } = c;
  const W = Math.min(c.w, 7);
  const D = Math.min(c.d, 7);
  const nx = W > 4.5 ? 3 : 2;
  const ny = D > 4.5 ? 3 : 2;
  const H = Math.min(1.4 + c.maxFloors * 0.5, 7);
  const kind = rng.pick(['umbrella', 'barrel', 'folded'] as const);

  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const px = c.x + (i - (nx - 1) / 2) * (W / nx);
      const pz = c.z + (j - (ny - 1) / 2) * (D / ny);
      box(c.b, 'dark', px, c.baseY + 0.1, pz, 0.7, 0.2, 0.7, 0.85);
      cyl(c.b, 'secondary', px, c.baseY + H / 2 + 0.2, pz, 0.16, 0.3, H, 6, sh(rng));
    }
  }

  const th = 0.24;
  if (kind === 'barrel') {
    const r = D / 2;
    const g = new THREE.CylinderGeometry(r, r, W, 14, 1, false, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.scale(1, 1, 0.55);
    g.translate(c.x, c.baseY + H + 0.2, c.z);
    c.b.add('primary', shade(g, sh(rng)));
  } else if (kind === 'folded') {
    const bays = 4;
    for (let i = 0; i < bays; i++) {
      const bw = W / bays;
      box(
        c.b,
        i % 2 === 0 ? 'primary' : 'secondary',
        c.x - W / 2 + bw * (i + 0.5),
        c.baseY + H + 0.35 + (i % 2) * 0.18,
        c.z,
        bw + 0.06,
        th,
        D + 0.1,
        sh(rng)
      );
    }
  } else {
    box(c.b, 'primary', c.x, c.baseY + H + 0.32, c.z, W + 0.5, th, D + 0.5, sh(rng));
    box(c.b, 'accent', c.x, c.baseY + H + 0.62, c.z, W * 0.45, th * 0.8, D * 0.45, 1);
  }
  if (c.detail > 0) {
    box(c.b, 'dark', c.x, c.baseY + H + 0.16, c.z, W + 0.6, 0.12, 0.16, 0.9);
    box(c.b, 'dark', c.x, c.baseY + H + 0.16, c.z, 0.16, 0.12, D + 0.6, 0.9);
  }
};

export const vault: StyleFn = (c) => {
  const { rng } = c;
  const n = Math.max(2, Math.min(5, Math.round(c.w / 1.6)));
  const span = Math.min(1.6, (c.w / n) * 0.62);
  const len = Math.min(c.d * 0.94, 7);
  const lift = rng.range(0.55, 0.8);
  const pierH = rng.range(1.2, 2.2);

  for (let v = 0; v < n; v++) {
    const x = c.x + (v - (n - 1) / 2) * (span * 2.05);
    for (const sz of [-1, 1]) {
      box(c.b, 'dark', x + span * sz, c.baseY + pierH / 2, c.z + (len / 2) * sz, 0.42, pierH, 0.42, 0.85);
    }
    halfVault(c.b, v % 2 === 0 ? 'primary' : 'secondary', x, c.baseY + pierH, c.z, span, len, sh(rng));
    box(
      c.b,
      'glass',
      x,
      c.baseY + pierH + span * lift * 0.3,
      c.z - len / 2 - 0.05,
      span * 1.7,
      span * lift,
      0.14,
      0.95
    );
  }
  box(c.b, 'secondary', c.x, c.baseY + 0.14, c.z, n * span * 2.05 + 0.4, 0.28, len + 0.5, 0.9);
  if (c.detail > 1) {
    box(c.b, 'accent', c.x + c.w * 0.32, c.baseY + pierH + 0.3, c.z + len * 0.3, 0.5, 0.6, 0.5, 1);
  }
};

export const tensile: StyleFn = (c) => {
  const { rng } = c;
  const R = Math.min(c.w, c.d) * 0.62;
  const nM = 3 + Math.floor(rng.next() * 3);
  const masts: Array<{ x: number; z: number; h: number }> = [];
  for (let i = 0; i < nM; i++) {
    const a = (i / nM) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const d = rng.range(0.2, 0.5) * R;
    masts.push({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, h: rng.range(4.5, 7.5) });
  }
  const peak = Math.max(...masts.map((m) => m.h));

  const membrane = new THREE.IcosahedronGeometry(R, 1);
  membrane.scale(1, 0.32, 1);
  membrane.translate(c.x, c.baseY + peak * 0.42, c.z);
  c.b.add('secondary', shade(membrane, sh(rng)));

  for (const m of masts) {
    cyl(c.b, 'dark', m.x, c.baseY + m.h / 2, m.z, 0.09, 0.13, m.h, 6, 0.9);
    cyl(c.b, 'accent', m.x, c.baseY + m.h, m.z, 0.22, 0.05, 0.18, 8, 1);
  }
  const nA = 6;
  for (let i = 0; i < nA; i++) {
    const a = (i / nA) * Math.PI * 2;
    cyl(
      c.b,
      'dark',
      c.x + Math.cos(a) * R,
      c.baseY + 0.35,
      c.z + Math.sin(a) * R,
      0.08,
      0.1,
      0.7,
      5,
      0.85
    );
  }
};

export const bigRoof: StyleFn = (c) => {
  const { rng } = c;
  const W = Math.min(c.w, 8);
  const D = Math.min(c.d, 8);
  const H = Math.min(3 + c.maxFloors * 0.55, 7.5);
  const th = rng.range(0.7, 1.1);

  box(c.b, 'secondary', c.x, c.baseY + H + th / 2, c.z, W + 0.6, th, D + 0.6, sh(rng));
  box(c.b, 'primary', c.x, c.baseY + H - 0.1, c.z, W * 0.96, 0.16, D * 0.96, 0.95);

  const cols: Array<readonly [number, number]> = [
    [-0.42, -0.34],
    [0, -0.34],
    [0.42, -0.34],
    [-0.42, 0.34],
    [0, 0.34],
    [0.42, 0.34]
  ];
  for (const [fx, fz] of cols) {
    const x = c.x + W * fx;
    const z = c.z + D * fz;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      box(c.b, 'dark', x + 0.26 * dx, c.baseY + H / 2, z + 0.26 * dz, 0.14, H, 0.14, 0.85);
    }
    box(c.b, 'dark', x, c.baseY + 0.1, z, 0.85, 0.2, 0.85, 0.8);
    if (c.detail > 0) {
      const rings = Math.max(2, Math.round(H / 1.4));
      for (let k = 1; k <= rings; k++) {
        box(c.b, 'secondary', x, c.baseY + (k * H) / (rings + 1), z, 0.62, 0.08, 0.62, 0.9);
      }
    }
  }

  const pods = 3 + Math.floor(rng.next() * 5);
  for (let k = 0; k < pods; k++) {
    const px = c.x + rng.range(-W * 0.38, W * 0.38);
    const pz = c.z + rng.range(-D * 0.38, D * 0.38);
    const s = rng.range(0.5, 0.85);
    box(
      c.b,
      rng.chance(0.4) ? 'accent' : 'glass',
      px,
      c.baseY + H - s * 0.85,
      pz,
      s * 1.6,
      s * 1.2,
      s * 1.4,
      0.95
    );
  }
  cyl(c.b, 'accent', c.x, c.baseY + H + th + 1.1, c.z, 0.28, 0.34, 2.2, 8, 1);
};

export const plugin: StyleFn = (c) => {
  const { rng } = c;
  const H = Math.min(2.5 + c.maxFloors * 0.75, 9);
  const cores = c.w > 4 ? 2 : 1;
  const coreW = 0.9;
  for (let i = 0; i < cores; i++) {
    const x = c.x + (i - (cores - 1) / 2) * Math.min(3, c.w * 0.55);
    box(c.b, 'dark', x, c.baseY + H / 2, c.z, coreW, H, coreW, 0.85);
  }

  const gx = Math.min(c.w * 0.9, 3.4);
  const nz = Math.max(2, Math.round(H / 1.15));
  const posts: Array<readonly [number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ];
  for (const [sx, sz] of posts) {
    box(c.b, 'secondary', c.x + (gx / 2) * sx, c.baseY + H / 2, c.z + (gx / 2) * sz, 0.12, H, 0.12, 0.9);
  }
  for (let k = 0; k <= nz; k++) {
    const y = c.baseY + k * (H / nz);
    box(c.b, 'secondary', c.x, y, c.z, gx + 0.12, 0.09, gx + 0.12, 0.92);
  }

  const pods = 6 + Math.floor(rng.next() * 8);
  for (let p = 0; p < pods; p++) {
    const lvl = 1 + Math.floor(rng.next() * nz);
    const y = c.baseY + (lvl * H) / nz;
    const dir = Math.floor(rng.next() * 4);
    const off = gx / 2 + 0.45;
    const px = c.x + (dir === 0 ? off : dir === 2 ? -off : rng.range(-gx * 0.3, gx * 0.3));
    const pz = c.z + (dir === 1 ? off : dir === 3 ? -off : rng.range(-gx * 0.3, gx * 0.3));
    const L = rng.range(1.1, 1.9);
    const s = rng.range(0.55, 0.8);
    const alongX = dir % 2 === 0;
    box(
      c.b,
      rng.chance(0.3) ? 'accent' : 'glass',
      px,
      y - s * 0.5,
      pz,
      alongX ? L : s * 1.5,
      s * 1.3,
      alongX ? s * 1.5 : L,
      0.95
    );
    if (c.detail > 1 && rng.chance(0.5)) {
      box(c.b, 'dark', px, y - s * 1.15, pz, 0.1, 0.3, 0.1, 0.85);
    }
  }
};
