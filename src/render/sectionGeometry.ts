/** Intersections orientées et poché des volumes réellement traversés. */
import * as THREE from 'three';
import type { SectionMode } from '../types';

type Axis = 'x' | 'y' | 'z';
type Point = [number, number];
type Edge = [Point, Point];
const EPS = 1e-5;

/** La face conservée est celle dont la distance signée est positive. */
export function sectionPlane(mode: SectionMode, offset: number, flip: boolean): THREE.Plane | null {
  if (mode === 'off') return null;
  const normal = new THREE.Vector3();
  const axis = mode.slice(-1) as Axis;
  normal[axis] = flip ? 1 : -1;
  // Départage un sommet ou une face exactement coplanaire (notamment aux joints du terrain).
  return new THREE.Plane(normal, -normal[axis] * offset - 0.0002);
}

/** Les trois vecteurs sont réutilisés. Le visiteur ne doit pas les conserver. */
let geometryEra = 0;

/** Chronologie : la coupe et les exports ignorent ce qui n'est pas encore construit (0 = tout). */
export function setGeometryEra(year: number): void {
  geometryEra = year;
}

export function geometryEraOn(): boolean {
  return geometryEra > 0;
}

/** Le sommet `i` porte-t-il un volume déjà né à l'année courante ? */
export function bornAt(era: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined, i: number): boolean {
  if (geometryEra <= 0 || !era) return true;
  const y = era.getX(i);
  return y <= 0 || y <= geometryEra;
}

export function visitTriangles(
  mesh: THREE.Mesh,
  visit: (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void
): void {
  const g = mesh.geometry;
  const pos = g.getAttribute('position');
  if (!pos) return;
  const era = g.getAttribute('aEra') as THREE.BufferAttribute | undefined;
  const index = g.getIndex();
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  const first = mesh.userData.enclosedTerrain ? 0 : g.drawRange.start;
  const end = Math.min(mesh.userData.enclosedTerrain ? Infinity : first + g.drawRange.count, index?.count ?? pos.count);
  const instance = mesh instanceof THREE.InstancedMesh ? mesh : null;
  const world = new THREE.Matrix4();
  for (let k = 0; k < (instance?.count ?? 1); k++) {
    if (instance) {
      instance.getMatrixAt(k, world);
      world.premultiply(mesh.matrixWorld);
    } else world.copy(mesh.matrixWorld);
    for (let i = first; i + 2 < end; i += 3) {
      if (era && !bornAt(era, index ? index.getX(i) : i)) continue;
      a.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(world);
      b.fromBufferAttribute(pos, index ? index.getX(i + 1) : i + 1).applyMatrix4(world);
      c.fromBufferAttribute(pos, index ? index.getX(i + 2) : i + 2).applyMatrix4(world);
      visit(a, b, c);
    }
  }
}

interface Crossing {
  lo: Point;
  hi: Point;
  sign: number;
}

function at(e: Crossing, y: number): number {
  return THREE.MathUtils.lerp(e.lo[0], e.hi[0], (y - e.lo[1]) / (e.hi[1] - e.lo[1]));
}

/** Balayage en 2D. Les faces internes de volumes contigus s'annulent par leur orientation. */
function sweeper(edges: Edge[]) {
  const pending: Crossing[] = [];
  for (const [a, b] of edges) {
    const dy = b[1] - a[1];
    if (Math.abs(dy) < EPS) continue;
    pending.push(dy > 0 ? { lo: a, hi: b, sign: 1 } : { lo: b, hi: a, sign: -1 });
  }
  pending.sort((a, b) => a.lo[1] - b.lo[1]);
  let next = 0;
  let active: Crossing[] = [];
  return (y: number, span: (left: Crossing, right: Crossing) => void): void => {
    while (next < pending.length && pending[next].lo[1] <= y) active.push(pending[next++]);
    active = active.filter((edge) => edge.hi[1] > y);
    const hits = active.map((edge) => ({ x: at(edge, y), edge })).sort((a, b) => a.x - b.x);
    let winding = 0;
    let left: Crossing | null = null;
    for (let i = 0; i < hits.length;) {
      const hit = hits[i++];
      let change = hit.edge.sign;
      while (i < hits.length && hits[i].x - hit.x < EPS) change += hits[i++].edge.sign;
      const previous = winding;
      winding += change;
      if (previous === 0 && winding !== 0) left = hit.edge;
      if (previous !== 0 && winding === 0 && left) {
        span(left, hit.edge);
        left = null;
      }
    }
  };
}

export interface SectionGeometry {
  faces: number[];
  lines: number[];
}

export function sliceMeshes(meshes: readonly THREE.Mesh[], plane: THREE.Plane): SectionGeometry {
  const axis = plane.normal.x !== 0 ? 'x' : plane.normal.y !== 0 ? 'y' : 'z';
  const coord = -plane.constant / plane.normal[axis];
  const crossAxis = axis === 'x' ? 'z' : 'x';
  const upAxis = axis === 'y' ? 'z' : 'y';
  const edges: Edge[] = [];
  const faces: number[] = [], lines: number[] = [];
  // Les lignes se trouvent très légèrement en avant du poché.
  const push = (to: number[], u: number, v: number, bias = 0): void => {
    const k = coord - bias * plane.normal[axis];
    if (axis === 'x') to.push(k, v, u);
    else if (axis === 'y') to.push(u, k, v);
    else to.push(u, v, k);
  };
  const hit = (a: THREE.Vector3, b: THREE.Vector3): Point => {
    const t = (coord - a[axis]) / (b[axis] - a[axis]);
    return [THREE.MathUtils.lerp(a[crossAxis], b[crossAxis], t), THREE.MathUtils.lerp(a[upAxis], b[upAxis], t)];
  };
  const box = new THREE.Box3();
  for (const mesh of meshes) {
    const bounded = mesh instanceof THREE.InstancedMesh ? mesh : mesh.geometry;
    if (!bounded.boundingBox) bounded.computeBoundingBox();
    const bounds = bounded.boundingBox;
    if (!bounds) continue;
    box.copy(bounds).applyMatrix4(mesh.matrixWorld);
    if (coord <= box.min[axis] || coord >= box.max[axis]) continue;
    visitTriangles(mesh, (a, b, c) => {
      const sa = a[axis] > coord, sb = b[axis] > coord, sc = c[axis] > coord;
      if (sa === sb && sb === sc) return;
      // Commence au sommet isolé pour conserver un sens cohérent entre les triangles.
      const [p, q, r] = sb === sc ? [a, b, c] : sc === sa ? [b, c, a] : [c, a, b];
      const start = hit(p, q), end = hit(p, r);
      if (mesh.userData.sectionSurface) {
        push(lines, ...start, 0.002);
        push(lines, ...end, 0.002);
      } else {
        edges.push(p[axis] > coord ? [start, end] : [end, start]);
      }
    });
  }

  const levels = edges.flatMap(([a, b]) => [a[1], b[1]]).sort((a, b) => a - b);
  const sweep = sweeper(edges);
  let lo = levels[0];
  for (const hi of levels) {
    if (hi - lo < EPS) continue;
    sweep((lo + hi) / 2, (left, right) => {
      const a = at(left, lo), c = at(left, hi);
      const b = Math.max(a, at(right, lo)), d = Math.max(c, at(right, hi));
      push(faces, a, lo); push(faces, b, lo); push(faces, c, hi);
      push(faces, c, hi); push(faces, b, lo); push(faces, d, hi);
    });
    lo = hi;
  }

  // Même balayage dans un repère oblique pour des hachures réellement vectorielles.
  const diagonal: Edge[] = edges.map(([a, b]) => [[a[0], a[1] - a[0]], [b[0], b[1] - b[0]]]);
  let low = Infinity, high = -Infinity;
  for (const [a, b] of diagonal) {
    low = Math.min(low, a[1], b[1]);
    high = Math.max(high, a[1], b[1]);
  }
  const hatch = sweeper(diagonal);
  const pitch = 0.62;
  for (let v = Math.ceil(low / pitch) * pitch; v < high; v += pitch) {
    hatch(v, (left, right) => {
      const a = at(left, v), b = at(right, v);
      push(lines, a, v + a, 0.002);
      push(lines, b, v + b, 0.002);
    });
  }
  return { faces, lines };
}
