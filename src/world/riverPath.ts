/** Polyligne du cours d'eau : échantillonnage et plus proche point. */
export interface RiverPt {
  x: number;
  z: number;
}

export interface PolyPath {
  pts: RiverPt[];
  cum: number[];
  total: number;
}

export function makePolyPath(pts: RiverPt[]): PolyPath | null {
  if (pts.length < 2) return null;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  }
  const total = cum[cum.length - 1];
  if (total < 2) return null;
  return { pts, cum, total };
}

/** u ∈ [0,1] le long du chenal. yaw oriente l'axe local +X (proue) dans le sens de u croissant. */
export function samplePoly(path: PolyPath, u: number): { x: number; z: number; yaw: number } {
  const t = Math.min(1, Math.max(0, u));
  const dist = t * path.total;
  let i = 0;
  const last = path.cum.length - 2;
  while (i < last && path.cum[i + 1] < dist) i++;
  const span = Math.max(1e-6, path.cum[i + 1] - path.cum[i]);
  const f = (dist - path.cum[i]) / span;
  const a = path.pts[i];
  const b = path.pts[i + 1];
  const x = a.x + (b.x - a.x) * f;
  const z = a.z + (b.z - a.z) * f;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return { x, z, yaw: Math.atan2(-dz, dx) };
}

export function nearestU(path: PolyPath, x: number, z: number): number {
  let bestI = 0;
  let bestD = Infinity;
  for (let i = 0; i < path.pts.length; i++) {
    const dx = path.pts[i].x - x;
    const dz = path.pts[i].z - z;
    const d = dx * dx + dz * dz;
    if (d < bestD) {
      bestD = d;
      bestI = i;
    }
  }
  return path.cum[bestI] / path.total;
}
