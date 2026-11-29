/** Plan d'eau réfléchissant (Reflector), visible surtout la nuit. */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { CELL, GRID, STEP, WATER_LEVEL } from '../types';

export class WaterMirror {
  readonly mesh: Reflector;

  constructor(scene: THREE.Scene) {
    const span = GRID * CELL;
    const geo = new THREE.PlaneGeometry(1, 1);
    this.mesh = new Reflector(geo, {
      clipBias: 0.004,
      textureWidth: 256,
      textureHeight: 256,
      color: 0x6a7c88,
      multisample: 0
    });
    this.mesh.scale.set(span, span, 1);
    this.mesh.userData.persistent = true;
    this.mesh.rotateX(-Math.PI / 2);
    this.mesh.position.y = WATER_LEVEL * STEP - 0.24;
    this.mesh.userData.water = true;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  attach(parent: THREE.Object3D): void {
    this.mesh.scale.set(GRID * CELL, GRID * CELL, 1);
    if (this.mesh.parent !== parent) parent.add(this.mesh);
  }

  setNight(mix: number, ink: boolean): void {
    const on = !ink && mix > 0.22;
    this.mesh.visible = on;
    const mat = this.mesh.material as THREE.ShaderMaterial;
    const col = mat.uniforms.color?.value as THREE.Color | undefined;
    if (col) col.set(mix > 0.5 ? '#1c2430' : '#5e7380');
  }
}
