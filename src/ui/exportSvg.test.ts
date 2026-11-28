// @vitest-environment jsdom
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { renderSvg } from './exportSvg';
import { sectionPlane } from '../render/sectionGeometry';

function line(x0: number, x1: number, z: number, tag: string): THREE.LineSegments {
  const geometry = new THREE.BufferGeometry().setAttribute(
    'position', new THREE.Float32BufferAttribute([x0, 0, z, x1, 0, z], 3)
  );
  const edges = new THREE.LineSegments(geometry);
  edges.userData = { edges: true, [tag]: true };
  return edges;
}

it('écrit les calques SVG, retire un trait occulté, puis le révèle en coupant le volume', () => {
  const city = new THREE.Group();
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 1, 30);
  camera.position.z = 10;
  const block = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 2));
  block.userData.solid = true;
  const hidden = line(-1, 1, -2, 'building');
  const terrain = line(-1, 1, 2, 'terrain');
  const annotation = line(2, 4, 0, 'annotation');
  city.add(block, hidden, terrain, annotation);
  const view = { city, shell: null, camera, width: 640, height: 480, title: 'A & <B>', annotations: true };
  const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');
  const source = renderSvg(view);
  const flat = parse(source);
  expect(flat.querySelector('parsererror')).toBeNull();
  expect(flat.querySelector('title')?.textContent).toBe(view.title);
  expect(flat.querySelector('#terrain path')).not.toBeNull();
  expect(flat.querySelector('#buildings path')).toBeNull();
  expect(flat.querySelector('#annotations path')).not.toBeNull();
  expect(source).not.toMatch(/NaN|Infinity/);
  const cut = parse(renderSvg({ ...view, plane: sectionPlane('cut-z', -1.2, false) }));
  expect(cut.querySelector('#terrain path')).toBeNull();
  expect(cut.querySelector('#buildings path')).not.toBeNull();
});
