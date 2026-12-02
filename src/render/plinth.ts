import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASE_DEPTH } from '../types';
import { shade } from '../architecture/builder';

/** Trois strates dans un seul mesh. Le socle appartient à la présentation, pas à la ville exportée. */
export function makePlinth(): THREE.Mesh {
  let top = -BASE_DEPTH + 0.02;
  const layers = [
    { width: 1.014, height: 0.65, shade: 0.69 },
    { width: 1.028, height: 2.15, shade: 0.35 },
    { width: 1.036, height: 0.35, shade: 0.75 }
  ].map(layer => {
    const box = new THREE.BoxGeometry(layer.width, layer.height, layer.width);
    box.translate(0, top - layer.height / 2, 0);
    top -= layer.height;
    return shade(box, layer.shade);
  });
  const geometry = mergeGeometries(layers);
  layers.forEach(layer => layer.dispose());
  if (!geometry) throw new Error('Plinth geometry');
  const material = new THREE.MeshStandardMaterial({ color: '#b0a090', roughness: 0.95, vertexColors: true });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.visible = false;
  return mesh;
}
