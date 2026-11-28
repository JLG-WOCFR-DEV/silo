import { Vector4 } from 'three';
import type { Material } from 'three';
import type { DistrictSpot } from '../world/city';

const MAX_DISTRICTS = 4;
const CASCADE_INTERVAL = 0.8;

/** Réseau électrique partagé par les shaders, les lumières et les sources audio. */
export class DistrictPower {
  private readonly areas = Array.from({ length: MAX_DISTRICTS }, () => new Vector4());
  private readonly count = { value: 0 };
  private readonly active = { value: 0 };
  private names: string[] = [];
  average = 1;

  attach(districts: DistrictSpot[]): void {
    // L'incident part du secteur industriel, ou du premier quartier présent.
    const ordered = districts.slice(0, MAX_DISTRICTS);
    const origin = ordered.find((d) => d.id === 'industry') ?? ordered[0];
    if (origin) {
      const distance = (d: DistrictSpot): number => (d.x - origin.x) ** 2 + (d.z - origin.z) ** 2;
      ordered.sort((a, b) => distance(a) - distance(b));
    }
    this.count.value = ordered.length;
    this.names = ordered.map((d) => d.id);
    ordered.forEach((d, i) => this.areas[i].set(d.x, d.z, 1, 0));
    this.update(null);
  }

  update(seconds: number | null): void {
    this.active.value = Number(seconds !== null);
    let sum = 0;
    for (let i = 0; i < this.count.value; i++) {
      const t = seconds === null ? -1 : seconds - i * CASCADE_INTERVAL;
      const power = t < 0 ? 1 : t < 0.3 ? 1 - t / 0.3 : 0;
      this.areas[i].z = power;
      sum += power;
    }
    this.average = this.count.value ? sum / this.count.value : 1 - this.active.value;
  }

  at(x: number, z: number): number {
    if (!this.active.value) return 1;
    let nearest = Infinity;
    let power = this.average;
    for (let i = 0; i < this.count.value; i++) {
      const area = this.areas[i];
      const d = (area.x - x) ** 2 + (area.y - z) ** 2;
      if (d >= nearest) continue;
      nearest = d;
      power = area.z;
    }
    return power;
  }

  snapshot(): Array<{ id: string; power: number }> {
    return this.names.map((id, i) => ({ id, power: this.areas[i].z }));
  }

  install(material: Material, neon = false): void {
    const previous = material.onBeforeCompile.bind(material);
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer);
      shader.uniforms.uGridAreas = { value: this.areas };
      shader.uniforms.uGridCount = this.count;
      shader.uniforms.uGridActive = this.active;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vGridXZ;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 gridPosition = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            gridPosition = instanceMatrix * gridPosition;
          #endif
          vGridXZ = (modelMatrix * gridPosition).xz;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vGridXZ;
        uniform vec4 uGridAreas[${MAX_DISTRICTS}];
        uniform int uGridCount;
        uniform float uGridActive;
        float districtPower() {
          if (uGridActive < 0.5) return 1.0;
          float best = 1e10;
          float power = 0.0;
          for (int i = 0; i < ${MAX_DISTRICTS}; ++i) {
            if (i >= uGridCount) break;
            vec2 delta = uGridAreas[i].xy - vGridXZ;
            float d = dot(delta, delta);
            if (d < best) {
              best = d;
              power = uGridAreas[i].z;
            }
          }
          return power;
        }`);
      const marker = neon ? '#include <color_fragment>' : '#include <lights_fragment_begin>';
      const effect = neon ? 'diffuseColor.a *= districtPower();' : 'totalEmissiveRadiance *= districtPower();';
      shader.fragmentShader = shader.fragmentShader.replace(marker, `${effect}\n${marker}`);
    };
    material.customProgramCacheKey = () => `${key}|district-power-${neon ? 'neon' : 'emissive'}`;
  }
}
