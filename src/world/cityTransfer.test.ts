import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { CityGenerator } from './city';
import { packCity, unpackCity } from './cityTransfer';
import { importGeoJSON } from './osmImport';
import { setGrid } from '../types';
import { MaterialKit } from '../render/palettes';
import { defaultState } from '../core/state';
import { exportScene } from '../ui/export3d';
import { SectionCut, sectionMeshes } from '../render/sectionCut';
import { sectionPlane, sliceMeshes } from '../render/sectionGeometry';

vi.mock('../render/labels', async () => {
  const { Sprite } = await import('three');
  return { makeLabel(text: string, height: number) {
    const sprite = new Sprite();
    sprite.scale.y = height;
    sprite.userData.text = text;
    return sprite;
  } };
});
afterEach(() => setGrid(44));

it('transfère les tampons, partage les arêtes et restitue les cellules aux coupes et aux exports', () => {
  setGrid(64);
  const kit = new MaterialKit();
  const map = importGeoJSON(JSON.stringify({
    type: 'Feature', properties: { building: 'yes' },
    geometry: { type: 'Polygon', coordinates: [[[2,48],[2.0001,48],[2.0001,48.002],[2,48.002],[2,48]]] }
  }), 64);
  const original = new CityGenerator(kit).build({ ...defaultState(), gridSize: 64, map, seed: 'TRANSFER7', metro: false });
  const { packet, transfer } = packCity(original, kit);
  const first = packet.geometries[0].attributes.position.array;
  const copy = unpackCity(structuredClone(packet, { transfer }), kit);
  expect(first.byteLength).toBe(0);
  expect(copy.walk.heights).toBe(copy.heights);
  expect(copy.buildings).toEqual(original.buildings);
  expect(copy.walk.decks).toBeInstanceOf(Map);
  const tiles = copy.group.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
  expect(tiles.reduce((n,o) => n+o.count, 0)).toBe(64*64);
  const enclosed = tiles.filter(o => o.userData.enclosedTerrain);
  expect(enclosed.length).toBeGreaterThan(0);
  expect(enclosed.every(o => o.geometry.drawRange.count === 12)).toBe(true);
  const section = new SectionCut({} as THREE.WebGLRenderer, new THREE.Scene());
  section.update('cut-x', 42, false, copy.group, null, true);
  expect(enclosed.every(o => o.geometry.drawRange.count === Infinity)).toBe(true);
  section.update('off', 42, false, copy.group, null, false);
  expect(enclosed.every(o => o.geometry.drawRange.count === 12)).toBe(true);
  const lines = copy.group.children.filter((o): o is THREE.LineSegments => o instanceof THREE.LineSegments);
  expect(lines[0].geometry).toBe(lines[1].geometry);
  const plane = sectionPlane('cut-x', 42, false);
  if (!plane) throw new Error('missing plane');
  const cut = sliceMeshes(sectionMeshes(copy.group, null).filter(o => o.userData.terrain), plane);
  expect(cut.faces.length).toBeGreaterThan(0);
  const out = exportScene(copy, kit, false);
  const ground = out.children.filter((o): o is THREE.Mesh => o.name === 'ground');
  expect(ground.reduce((n,o) => n+o.geometry.getAttribute('position').count,0)).toBe(64*64*24);
  expect(ground.reduce((n,o) => n + (o.geometry.index?.count ?? 0), 0)).toBe(64*64*36);
  copy.dispose();
}, 120_000);
