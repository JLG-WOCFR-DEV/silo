/** Construction animée : le shader fait pousser terrain puis bâtiments, un par un. */
import * as THREE from 'three';
import { ERA_RISE } from '../core/era';

export const BUILD_SECONDS = 14;

const uniforms = {
  uGrow: { value: 1 },
  uGrowOn: { value: 0 },
  /** Chronologie : année affichée, 0 = coupée. */
  uEra: { value: 0 },
  uContactShade: { value: 0 }
};

/** Année de la chronologie partagée par tous les matériaux (0 = tout est construit). */
export function setEraYear(year: number): void {
  uniforms.uEra.value = year;
}

/** Approximation de l’ombre de contact par la hauteur au-dessus du pied. */
export function setContactShade(on: boolean): void {
  uniforms.uContactShade.value = on ? 1 : 0;
}

const GLSL = /* glsl */ `
uniform float uGrow;
uniform float uGrowOn;
uniform float uEra;
uniform float uContactShade;
attribute vec2 aGrow;
attribute float aEra;
float growDelta(vec3 w) {
  if (uGrowOn < 0.5) {
    #ifdef GROW_GROUND
      return 0.0;
    #else
      // Chronologie : sous terre avant sa naissance, puis le volume monte en ERA_RISE ans.
      if (uEra < 1.0 || aEra < 1.0) return 0.0;
      float e = smoothstep(aEra, aEra + ${ERA_RISE.toFixed(1)}, uEra);
      if (e <= 0.0) return -3.0 - w.y;
      if (w.y <= aGrow.y + 0.02) return 0.0;
      return (aGrow.y + (w.y - aGrow.y) * e) - w.y;
    #endif
  }
  float land = smoothstep(0.0, 0.18, uGrow);
  float ground = w.y * (land - 1.0);
  #ifdef GROW_GROUND
    return ground;
  #else
    vec2 g = aGrow;
    float k = smoothstep(g.x, g.x + 0.1, uGrow);
    // Pas encore né : tout (fondations comprises) reste enfoui sous le terrain.
    if (k <= 0.0) return -3.0 - w.y;
    if (w.y <= g.y + 0.02) return ground;
    return (g.y + (w.y - g.y) * k) - w.y;
  #endif
}
`;

/** Ajoute la pousse à un matériau, en conservant son onBeforeCompile. */
export function installGrowth(mat: THREE.Material, ground = false): void {
  const prev = mat.onBeforeCompile.bind(mat);
  const prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${ground ? '#define GROW_GROUND\n' : ''}${GLSL}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.y += growDelta((modelMatrix * vec4(transformed, 1.0)).xyz);'
      );
    if (!ground && mat.vertexColors) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
         #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
           if (uContactShade > 0.0 && aGrow.x > 0.0) {
             float contact = 1.0 - smoothstep(0.0, 3.2, position.y - aGrow.y);
             vColor.rgb *= 1.0 - 0.28 * contact;
           }
         #endif`
      );
    }
  };
  mat.customProgramCacheKey = () => `${prevKey()}|grow${ground ? 'G' : ''}`;
}

function depthMaterial(ground: boolean): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  installGrowth(m, ground);
  return m;
}

export class Construction {
  private t = 0;
  private on = false;
  private duration = BUILD_SECONDS;
  private depth = depthMaterial(false);
  private depthGround = depthMaterial(true);

  get active(): boolean {
    return this.on;
  }

  get progress(): number {
    return this.on ? uniforms.uGrow.value : 1;
  }

  /** Prépare une ville fraîchement générée (ombres synchronisées). */
  attach(group: THREE.Group, groundMat: THREE.Material): void {
    group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.userData.solid) {
        o.customDepthMaterial = o.material === groundMat ? this.depthGround : this.depth;
      }
    });
  }

  start(duration = BUILD_SECONDS): void {
    this.duration = duration;
    this.t = 0;
    this.on = true;
    uniforms.uGrow.value = 0;
    uniforms.uGrowOn.value = 1;
  }

  stop(): void {
    this.on = false;
    uniforms.uGrow.value = 1;
    uniforms.uGrowOn.value = 0;
  }

  /** Renvoie true à l'image où le chantier se termine. */
  update(dt: number): boolean {
    if (!this.on) return false;
    this.t += dt;
    uniforms.uGrow.value = Math.min(1, this.t / this.duration);
    if (this.t < this.duration) return false;
    this.stop();
    return true;
  }
}
