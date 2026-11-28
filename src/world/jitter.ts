import * as THREE from 'three';

/** Attributs par segment source (pousse du chantier, année de naissance). */
export interface SegmentTags {
  grow: Float32Array;
  era: Float32Array;
}

/** Découpe et décale légèrement les arêtes pour un trait à la main. */
export function jitterLineGeometry(
  source: THREE.BufferGeometry,
  amp: number,
  seed: number,
  step = 2.6,
  tags: SegmentTags | null = null
): THREE.BufferGeometry {
  let s = seed >>> 0;
  const rand = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const pos = source.getAttribute('position');
  const arr = pos.array as ArrayLike<number>;
  const out: number[] = [];
  const grow: number[] = [];
  const era: number[] = [];

  for (let i = 0; i + 5 < arr.length; i += 6) {
    const ax = arr[i];
    const ay = arr[i + 1];
    const az = arr[i + 2];
    const bx = arr[i + 3];
    const by = arr[i + 4];
    const bz = arr[i + 5];
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    const n = Math.max(1, Math.min(24, Math.round(len / step)));

    let px = ax + (rand() - 0.5) * amp;
    let py = ay + (rand() - 0.5) * amp;
    let pz = az + (rand() - 0.5) * amp;
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const j = k === n ? amp * 0.5 : amp;
      const nx = ax + (bx - ax) * t + (rand() - 0.5) * j;
      const ny = ay + (by - ay) * t + (rand() - 0.5) * j;
      const nz = az + (bz - az) * t + (rand() - 0.5) * j;
      out.push(px, py, pz, nx, ny, nz);
      if (tags) {
        const s = i / 6;
        const g0 = tags.grow[s * 2];
        const g1 = tags.grow[s * 2 + 1];
        grow.push(g0, g1, g0, g1);
        era.push(tags.era[s], tags.era[s]);
      }
      px = nx;
      py = ny;
      pz = nz;
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  if (tags) {
    g.setAttribute('aGrow', new THREE.Float32BufferAttribute(grow, 2));
    g.setAttribute('aEra', new THREE.Float32BufferAttribute(era, 1));
  }
  return g;
}
