/** Seuls les tableaux et les descriptions traversent la frontière du worker.
 * Les matériaux actifs, textures de texte et animations appartiennent à la scène. */
import * as THREE from 'three';
import { disposeCity, type CityModel } from './city';
import { makeCrane } from './harbor';
import { buildMetroShuttle } from './metro';
import { makeWagons } from './rail';
import { makeLabel } from '../render/labels';
import type { MaterialKit, MatSlot } from '../render/palettes';

type Slot = MatSlot | 'line' | 'lineHidden';
interface Attribute {
  array: THREE.TypedArray;
  size: number;
  normalized: boolean;
}
interface Geometry {
  attributes: Record<string, Attribute>;
  index?: Attribute;
  sphere: [number, number, number, number];
}
interface Part {
  kind: 'mesh' | 'line' | 'label';
  matrices?: Float32Array;
  colors?: Float32Array;
  slot?: Slot;
  geometry?: number;
  text?: string;
  height?: number;
  position: [number, number, number];
  flags: Record<string, unknown>;
  visible: boolean;
  order: number;
  cast: boolean;
  receive: boolean;
}

export function packCity(city: CityModel, kit: MaterialKit) {
  const { group, train, metroShuttle, cranes, water, labels, dispose, born, ...data } = city;
  void water; void labels; void dispose; void born;
  const rigs = new Set<THREE.Object3D | undefined>([train?.group, metroShuttle?.group, ...cranes.map(c => c.group)]);
  const slots = new Map<THREE.Material, Slot>();
  for (const key of Object.keys(kit.materials) as MatSlot[]) slots.set(kit.mat(key), key);
  slots.set(kit.line, 'line');
  slots.set(kit.lineHidden, 'lineHidden');
  const geometries: Geometry[] = [];
  const ids = new Map<THREE.BufferGeometry, number>();
  const buffers = new Set<ArrayBuffer>();
  const attribute = (a: THREE.BufferAttribute): Attribute => {
    buffers.add(a.array.buffer as ArrayBuffer);
    return { array: a.array, size: a.itemSize, normalized: a.normalized };
  };
  const parts: Part[] = [];
  for (const obj of group.children) {
    if (rigs.has(obj)) continue;
    const part: Part = {
      kind: 'label', position: obj.position.toArray(), visible: obj.visible, flags: obj.userData,
      order: obj.renderOrder, cast: obj.castShadow, receive: obj.receiveShadow
    };
    if (obj instanceof THREE.Sprite) {
      part.text = obj.userData.text;
      part.height = obj.scale.y;
    } else if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      const geo = obj.geometry as THREE.BufferGeometry;
      let id = ids.get(geo);
      if (id === undefined) {
        id = geometries.length;
        ids.set(geo, id);
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        const sphere = geo.boundingSphere;
        if (!sphere) throw new Error('Missing bounds');
        geometries.push({
          attributes: Object.fromEntries(Object.entries(geo.attributes).map(([key, a]) => [key, attribute(a as THREE.BufferAttribute)])),
          index: geo.index ? attribute(geo.index) : undefined,
          sphere: [...sphere.center.toArray(), sphere.radius]
        });
      }
      part.kind = obj instanceof THREE.Mesh ? 'mesh' : 'line';
      if (obj instanceof THREE.InstancedMesh) {
        part.matrices = obj.instanceMatrix.array as Float32Array;
        buffers.add(part.matrices.buffer as ArrayBuffer);
        if (obj.instanceColor) {
          part.colors = obj.instanceColor.array as Float32Array;
          buffers.add(part.colors.buffer as ArrayBuffer);
        }
      }
      part.geometry = id;
      part.slot = slots.get(obj.material);
      if (!part.slot) throw new Error('Unknown city material');
    } else throw new Error('Unknown city object');
    parts.push(part);
  }
  for (const a of [data.heights, data.minimapWater, data.minimapRoads]) buffers.add(a.buffer as ArrayBuffer);
  const trainData = train && { rx: train.rx, rz: train.rz, y: train.y, speed: train.speed,
    phase: train.phase, gap: train.gap, stops: train.stops, wait: train.wait };
  return { packet: { data, geometries, parts, trainData, cranes: cranes.map(c => c.placement) }, transfer: [...buffers] };
}

export type CityPacket = ReturnType<typeof packCity>['packet'];

export function unpackCity(packet: CityPacket, kit: MaterialKit): CityModel {
  const { data, parts, trainData } = packet;
  const group = new THREE.Group();
  const labels: THREE.Sprite[] = [];
  const geometries = packet.geometries.map(g => {
    const geo = new THREE.BufferGeometry();
    const attr = (a: Attribute) => new THREE.BufferAttribute(a.array, a.size, a.normalized);
    for (const [key, a] of Object.entries(g.attributes)) geo.setAttribute(key, attr(a));
    if (g.index) geo.setIndex(attr(g.index));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(...g.sphere.slice(0, 3)), g.sphere[3]);
    return geo;
  });
  let water: THREE.Mesh | undefined;
  for (const part of parts) {
    let obj: THREE.Object3D;
    if (part.kind === 'label') {
      if (part.text === undefined) throw new Error('Missing label');
      const label = makeLabel(part.text, part.height);
      labels.push(label);
      obj = label;
    } else {
      const slot = part.slot;
      if (!slot || part.geometry === undefined) throw new Error('Missing geometry');
      const material = slot === 'line' || slot === 'lineHidden' ? kit[slot] : kit.mat(slot);
      const geo = geometries[part.geometry];
      if (part.matrices) {
        const mesh = new THREE.InstancedMesh(geo, material, 0);
        mesh.count = part.matrices.length / 16;
        mesh.instanceMatrix = new THREE.InstancedBufferAttribute(part.matrices, 16);
        if (part.colors) mesh.instanceColor = new THREE.InstancedBufferAttribute(part.colors, 3);
        if (part.flags.enclosedTerrain) geo.setDrawRange(12, 12);
        obj = mesh;
      } else if (part.kind === 'mesh') {
        const mesh = new THREE.Mesh(geo, material);
        if (part.flags.water) water = mesh;
        obj = mesh;
      } else obj = new THREE.LineSegments(geo, material);
    }
    obj.position.fromArray(part.position);
    Object.assign(obj.userData, part.flags);
    obj.visible = part.visible;
    obj.renderOrder = part.order;
    obj.castShadow = part.cast;
    obj.receiveShadow = part.receive;
    group.add(obj);
  }
  if (!water) throw new Error('Missing water plane');
  const mat = kit.mat.bind(kit);
  const train = trainData && { ...trainData, ...makeWagons(mat) };
  const pit = data.metroRect;
  const metroShuttle = pit && buildMetroShuttle({ px: pit.x, pz: pit.z, size: pit.s, levels: data.metroLevels, skip: data.walk.holes }, mat);
  const cranes = packet.cranes.map(params => makeCrane(mat, ...params));
  if (train) group.add(train.group);
  if (metroShuttle) group.add(metroShuttle.group);
  for (const crane of cranes) group.add(crane.group);
  return { ...data, group, water, labels, train, metroShuttle, cranes,
    born: performance.now(), dispose: () => disposeCity(group) };
}
