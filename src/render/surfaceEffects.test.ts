import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { GRID } from '../types';
import { buildTerrainMeshes } from '../world/terrain';
import { MaterialKit } from './palettes';

function compile(mat: THREE.MeshStandardMaterial) {
  const shader = {
    uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader
  };
  mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0], {} as THREE.WebGLRenderer);
  return shader;
}

it('chains the interior shader with ink tone and growth and shares the blackout uniforms', () => {
  const kit = new MaterialKit();
  const mat = kit.materials.glass;
  const shader = compile(mat);
  const nextVariant = compile(mat);
  expect(shader.vertexShader).toContain('growDelta');
  expect(shader.fragmentShader).toContain('tonePat');
  expect(shader.fragmentShader).toContain('siloRoom(diffuseColor.rgb, totalEmissiveRadiance)');
  expect(mat.customProgramCacheKey()).toContain('|grow|silo-surface-glass');
  kit.surfaces.update(true, true, 0.9, 0, true, new THREE.Color('#123456'), '#ff9911');
  expect(shader.uniforms.uSiloRooms.value).toBe(1);
  expect(shader.uniforms.uSiloNight.value).toBe(0.9);
  expect(shader.uniforms.uSiloPower.value).toBe(0);
  expect(nextVariant.uniforms.uSiloUrbanLight.value).toBe(0);
  expect(nextVariant.uniforms.uSiloWet.value).toBe(1);
});

it('marks only the upward dry-land road faces as wettable terrain', () => {
  const heights = new Int16Array(GRID * GRID);
  heights[0] = heights[2] = 2;
  const roads = new Uint8Array(heights.length);
  roads[0] = roads[1] = 1;
  const skip = new Set(Array.from({ length: heights.length - 3 }, (_, i) => i + 3));
  const kit = new MaterialKit();
  const terrain = buildTerrainMeshes(heights, roads, createRng('RAIN', 'shade'), kit.mat('ground'), kit.mat('water'), skip);
  expect(terrain.land).not.toBeNull();
  const road = terrain.land?.geometry.getAttribute('aSiloRoad');
  expect(road?.count).toBe(72);
  expect(Array.from(road?.array ?? []).flatMap((v, i) => v === 1 ? [i] : [])).toEqual([8, 9, 10, 11]);
  const shader = compile(kit.materials.ground);
  expect(shader.vertexShader).toContain('vSiloSurfaceTag = aSiloRoad;');
  expect(shader.fragmentShader).toContain('roughnessFactor = mix(roughnessFactor, 0.13, siloWet.x);');
  terrain.land?.geometry.dispose();
  terrain.water.geometry.dispose();
  terrain.stepEdges?.dispose();
});
