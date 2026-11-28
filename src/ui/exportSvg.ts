/** Dessin vectoriel de la caméra active. La profondeur n'est utilisée que pour masquer les traits. */
import * as THREE from 'three';
import { sectionMeshes } from '../render/sectionCut';
import { bornAt, visitTriangles } from '../render/sectionGeometry';

type Layer = 'terrain' | 'buildings' | 'annotations' | 'section';
const LAYERS: Layer[] = ['terrain', 'buildings', 'annotations', 'section'];
const EDGE_ANGLE = 20;
const LONG_SIDE = 1200;

interface SvgView {
  city: THREE.Group;
  shell: THREE.Group | null;
  camera: THREE.Camera;
  width: number;
  height: number;
  title: string;
  annotations: boolean;
  plane?: THREE.Plane | null;
  cap?: THREE.Mesh;
  hatch?: THREE.LineSegments;
}

type Distance<V> = (v: V) => number;
type Interpolate<V> = (a: V, b: V, t: number) => V;
const lerp3: Interpolate<THREE.Vector3> = (a, b, t) => a.clone().lerp(b, t);
const lerp4: Interpolate<THREE.Vector4> = (a, b, t) => a.clone().lerp(b, t);
const NEAR: Distance<THREE.Vector4> = (p) => p.w + p.z;
const FAR: Distance<THREE.Vector4> = (p) => p.w - p.z;
const FRUSTUM: Distance<THREE.Vector4>[] = [
  NEAR, FAR, (p) => p.w + p.x, (p) => p.w - p.x, (p) => p.w + p.y, (p) => p.w - p.y
];

function clip<V>(vertices: V[], distance: Distance<V>, interpolate: Interpolate<V>): V[] {
  const ds = vertices.map(distance);
  if (ds.every((d) => d >= 0)) return vertices;
  if (vertices.length === 2) {
    const [a, b] = ds;
    if (a < 0 && b < 0) return [];
    const cross = interpolate(vertices[0], vertices[1], a / (a - b));
    return a < 0 ? [cross, vertices[1]] : [vertices[0], cross];
  }
  const out: V[] = [];
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    if ((ds[j] < 0) !== (ds[i] < 0)) {
      out.push(interpolate(vertices[j], vertices[i], ds[j] / (ds[j] - ds[i])));
    }
    if (ds[i] >= 0) out.push(vertices[i]);
  }
  return out;
}

function escapeXml(s: string): string {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  return s.replace(/[&<>"']/g, (c) => entities[c]);
}

/** Grille de profondeur en coordonnées écran, bornée indépendamment de la taille du canvas. */
class DepthGrid {
  private depth: Float32Array;

  constructor(readonly width: number, readonly height: number) {
    this.depth = new Float32Array(width * height).fill(Infinity);
  }

  triangle(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void {
    const ux = b.x - a.x, uy = b.y - a.y;
    const vx = c.x - a.x, vy = c.y - a.y;
    const area = ux * vy - uy * vx;
    if (Math.abs(area) < 0.0001) return;
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const right = Math.min(this.width - 1, Math.floor(Math.max(a.x, b.x, c.x)));
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const bottom = Math.min(this.height - 1, Math.floor(Math.max(a.y, b.y, c.y)));
    for (let y = top; y <= bottom; y++) {
      const dy = y + 0.5 - a.y;
      for (let x = left; x <= right; x++) {
        const dx = x + 0.5 - a.x;
        const u = (dx * vy - dy * vx) / area;
        const v = (ux * dy - uy * dx) / area;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const index = y * this.width + x;
        const d = a.z + u * (b.z - a.z) + v * (c.z - a.z);
        if (d < this.depth[index]) this.depth[index] = d;
      }
    }
  }

  visible(x: number, y: number, z: number, tolerance: number): boolean {
    const ix = Math.min(this.width - 1, Math.max(0, Math.floor(x)));
    const iy = Math.min(this.height - 1, Math.max(0, Math.floor(y)));
    return z <= this.depth[iy * this.width + ix] + tolerance;
  }
}

export function renderSvg(view: SvgView): string {
  const scale = LONG_SIDE / Math.max(1, view.width, view.height);
  const width = Math.max(1, Math.round(view.width * scale));
  const height = Math.max(1, Math.round(view.height * scale));
  const depth = new DepthGrid(width, height);
  const layer: Record<Layer, string[]> = { terrain: [], buildings: [], annotations: [], section: [] };

  view.city.updateWorldMatrix(true, true);
  view.shell?.updateWorldMatrix(true, true);
  view.camera.updateWorldMatrix(true, false);
  const projection = view.camera.projectionMatrix;
  const matrix = new THREE.Matrix4().multiplyMatrices(projection, view.camera.matrixWorldInverse);
  const homogeneous = (v: THREE.Vector3, out: THREE.Vector4): THREE.Vector4 =>
    out.set(v.x, v.y, v.z, 1).applyMatrix4(matrix);
  const screen = (v: THREE.Vector4, out: THREE.Vector3): THREE.Vector3 =>
    out.set((v.x / v.w + 1) * width / 2, (1 - v.y / v.w) * height / 2, v.z / v.w);
  const section = view.plane;
  const side = section ? (p: THREE.Vector3) => section.distanceToPoint(p) : null;
  const meshes = sectionMeshes(view.city, view.shell);
  const pa = new THREE.Vector4(), pb = pa.clone(), pc = pa.clone();
  const sa = new THREE.Vector3(), sb = sa.clone(), sc = sa.clone();

  for (const mesh of view.cap?.visible ? [...meshes, view.cap] : meshes) {
    const plane = mesh === view.cap ? null : side;
    mesh.updateWorldMatrix(true, false);
    visitTriangles(mesh, (a, b, c) => {
      const polygon = plane ? clip([a, b, c], plane, lerp3) : [a, b, c];
      if (polygon.length === 3) {
        homogeneous(polygon[0], pa); homogeneous(polygon[1], pb); homogeneous(polygon[2], pc);
        if (NEAR(pa) >= 0 && NEAR(pb) >= 0 && NEAR(pc) >= 0 && FAR(pa) >= 0 && FAR(pb) >= 0 && FAR(pc) >= 0) {
          depth.triangle(screen(pa, sa), screen(pb, sb), screen(pc, sc));
          return;
        }
      }
      const projected = polygon.map((v) => homogeneous(v, new THREE.Vector4()));
      const visible = clip(clip(projected, NEAR, lerp4), FAR, lerp4);
      for (let i = 1; i + 1 < visible.length; i++) {
        depth.triangle(screen(visible[0], sa), screen(visible[i], sb), screen(visible[i + 1], sc));
      }
    });
  }

  const coord = (n: number) => Number(n.toFixed(2)).toString();
  const emit = (which: Layer, a: THREE.Vector3, b: THREE.Vector3): void => {
    let points = side && which !== 'section' ? clip([a, b], side, lerp3) : [a, b];
    if (points.length < 2) return;
    let projected = [homogeneous(points[0], pa), homogeneous(points[1], pb)];
    for (const plane of FRUSTUM) {
      projected = clip(projected, plane, lerp4);
      if (projected.length < 2) return;
    }
    points = [screen(projected[0], sa), screen(projected[1], sb)];
    const [p, q] = points;
    const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
    const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length < 0.38) return;
    const steps = Math.ceil(length);
    let from = -1;
    const drawRun = (a: number, b: number): void => {
      if ((b - a) * length < 0.3) return;
      layer[which].push(`M${coord(p.x + dx * a)} ${coord(p.y + dy * a)}L${coord(p.x + dx * b)} ${coord(p.y + dy * b)}`);
    };
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const z = p.z + dz * t;
      // Tolérance sur le relief du trait tremblé et l'arrondi au pixel du tampon.
      const e = projection.elements;
      const bias = e[15] === 0 ? 0.12 * (z + e[10]) ** 2 / Math.abs(e[14]) : 0.12 * Math.abs(e[10]);
      if (depth.visible(p.x + dx * t, p.y + dy * t, z, bias + Math.abs(dz) / steps)) {
        if (from < 0) from = i;
      } else if (from >= 0) {
        drawRun(from / steps, i / steps);
        from = -1;
      }
    }
    if (from >= 0) drawRun(from / steps, 1);
  };

  const a = new THREE.Vector3(), b = a.clone();
  const edges = (g: THREE.BufferGeometry, matrix: THREE.Matrix4, which: Layer): void => {
    const pos = g.getAttribute('position');
    if (!pos) return;
    const era = g.getAttribute('aEra') as THREE.BufferAttribute | undefined;
    for (let i = 0; i + 1 < pos.count; i += 2) {
      if (era && !bornAt(era, i)) continue;
      a.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      b.fromBufferAttribute(pos, i + 1).applyMatrix4(matrix);
      emit(which, a, b);
    }
  };
  view.city.traverse((o) => {
    if (!(o instanceof THREE.LineSegments) || !o.userData.edges) return;
    if (o.userData.annotation && !view.annotations) return;
    const which = o.userData.annotation ? 'annotations' : o.userData.terrain ? 'terrain' : 'buildings';
    edges(o.geometry, o.matrixWorld, which);
  });
  view.shell?.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || Array.isArray(o.material) || o.material.transparent) return;
    const g = new THREE.EdgesGeometry(o.geometry, EDGE_ANGLE);
    edges(g, o.matrixWorld, 'buildings');
    g.dispose();
  });
  if (view.hatch?.visible) {
    view.hatch.updateWorldMatrix(true, false);
    edges(view.hatch.geometry, view.hatch.matrixWorld, 'section');
  }

  const groups = LAYERS.map((name) => {
    const paths = layer[name].length ? `<path d="${layer[name].join('')}"/>` : '';
    return `<g id="${name}"${name === 'section' ? ' stroke-width="0.8"' : ''}>${paths}</g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><title>${escapeXml(view.title)}</title><g fill="none" stroke="#1a1a1c" stroke-width="0.55" stroke-linecap="round">${groups.join('')}</g></svg>`;
}
