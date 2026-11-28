import { Color, MathUtils } from 'three';
import type { MeshStandardMaterial } from 'three';
import { FLOOR_H } from '../types';

type Surface = 'glass' | 'road' | 'roof';

const VARYINGS = /* glsl */ `
varying vec3 vSiloSurfacePos;
varying vec3 vSiloSurfaceNormal;
varying float vSiloSurfaceTag;
`;

const WORLD = /* glsl */ `
vec4 siloSurfacePosition = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  siloSurfacePosition = batchingMatrix * siloSurfacePosition;
#endif
#ifdef USE_INSTANCING
  siloSurfacePosition = instanceMatrix * siloSurfacePosition;
#endif
vSiloSurfacePos = (modelMatrix * siloSurfacePosition).xyz;
vSiloSurfaceNormal = transformDirectionByInverseViewMatrix(transformedNormal, viewMatrix);
`;

const COMMON = /* glsl */ `
vec3 siloEye() {
  return isOrthographic
    ? transformDirectionByInverseViewMatrix(vec3(0.0, 0.0, 1.0), viewMatrix)
    : normalize(cameraPosition - vSiloSurfacePos);
}

float siloSurfaceHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;

const ROOMS = /* glsl */ `
uniform float uSiloRooms;
uniform float uSiloNight;
uniform float uSiloPower;

void siloRoom(inout vec3 glass, inout vec3 glow) {
  if (uSiloRooms < 0.5) return;
  vec3 n = normalize(vSiloSurfaceNormal);
  if (abs(n.y) > 0.6) return;
  vec3 tangent = normalize(cross(vec3(0.0, 1.0, 0.0), n));
  vec3 up = cross(n, tangent);
  vec3 eye = siloEye();
  float incidence = dot(n, eye);
  if (incidence <= 0.0) return;
  vec2 grid = vec2(dot(vSiloSurfacePos, tangent) / 0.94, (vSiloSurfacePos.y - vSiloSurfaceTag) / ${FLOOR_H});
  vec2 footprint = fwidth(grid);
  float resolveRoom = 1.0 - smoothstep(0.26, 0.92, max(footprint.x, footprint.y));
  vec2 cell = floor(grid);
  vec2 front = fract(grid);
  float id = siloSurfaceHash(cell + floor(dot(vSiloSurfacePos, n) * 7.0 + 0.5) * vec2(3.7, 5.3));
  float lit = step(0.34 + fract(id * 9.3) * 0.25, uSiloNight) * uSiloPower;
  vec3 lamp = mix(vec3(1.0, 0.51, 0.21), vec3(0.48, 0.78, 1.0), step(0.6, id));
  vec3 room = vec3(0.06, 0.075, 0.095);
  if (resolveRoom > 0.02) {
    // Rayon depuis la vitre (z=0) jusqu’au premier mur du volume unité.
    vec3 origin = vec3(front, 0.0);
    vec3 ray = vec3(-dot(eye, tangent) * 0.82, -dot(eye, up) * 1.24, max(incidence, 0.015));
    vec3 travel = abs(step(vec3(0.0), ray) - origin) / max(abs(ray), vec3(0.0001));
    vec3 hit = clamp(origin + ray * min(travel.x, min(travel.y, travel.z)), 0.0, 1.0);
    float back = step(0.999, hit.z);
    float floorFace = step(hit.y, 0.001);
    float ceiling = step(0.999, hit.y);
    float desk = step(0.16, hit.x) * step(hit.x, 0.8)
      * step(0.2, hit.y) * step(hit.y, 0.45) * back;
    float strip = smoothstep(0.3, 0.36, hit.x) * (1.0 - smoothstep(0.62, 0.7, hit.x)) * ceiling;
    vec3 detail = mix(vec3(0.025, 0.032, 0.047), vec3(0.18, 0.15, 0.12), back);
    detail = mix(detail, vec3(0.095, 0.066, 0.045), max(floorFace, desk));
    detail *= 0.7 + 0.3 * hit.y;
    detail += lamp * lit * (0.26 * (0.46 + hit.y * 0.54) + strip * 0.8);
    float blind = step(0.73, id) * step(0.54, front.y);
    float slats = 0.3 + 0.7 * smoothstep(0.25, 0.48, fract(front.y * 13.0));
    room = mix(room, mix(detail, vec3(0.06, 0.057, 0.05) * slats, blind * 0.86), resolveRoom);
  }
  float frame = smoothstep(0.035, 0.08, min(front.x, 1.0 - front.x))
    * smoothstep(0.05, 0.105, min(front.y, 1.0 - front.y));
  frame = mix(0.78, frame, resolveRoom);
  float clarity = frame * smoothstep(0.03, 0.5, incidence);
  glass *= mix(0.32, 0.68, clarity);
  vec3 litRoom = room * (0.46 + lit * 1.45);
  // Au-delà d’un étage par pixel, moyenner les luminaires pour limiter le scintillement.
  float averageLight = smoothstep(0.34, 0.59, uSiloNight) * uSiloPower;
  litRoom = mix(vec3(0.03, 0.04, 0.052) + vec3(0.22, 0.14, 0.075) * averageLight, litRoom, resolveRoom);
  glow = mix(glow * 0.12, litRoom, clarity);
}
`;

const WET = /* glsl */ `
uniform float uSiloWet;
uniform float uSiloUrbanLight;
uniform vec3 uSiloRainSky;
uniform vec3 uSiloRainTint;

float siloWetNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(siloSurfaceHash(i), siloSurfaceHash(i + vec2(1.0, 0.0)), f.x),
    mix(siloSurfaceHash(i + vec2(0.0, 1.0)), siloSurfaceHash(i + vec2(1.0)), f.x),
    f.y
  );
}

vec2 siloWetSurface() {
  if (uSiloWet < 0.001 || vSiloSurfaceTag < 0.5 || vSiloSurfaceNormal.y < 0.96) return vec2(0.0);
  vec2 p = vSiloSurfacePos.xz;
  float poolNoise = siloWetNoise(p * 0.61) * 0.72 + siloWetNoise(p * 1.91) * 0.28;
  float puddle = smoothstep(0.50, 0.69, poolNoise);
  return uSiloWet * vec2(mix(0.26, 0.91, puddle), puddle);
}

vec3 siloWetReflection(vec2 wet) {
  if (wet.x < 0.001) return vec3(0.0);
  vec3 reflected = reflect(-siloEye(), vec3(0.0, 1.0, 0.0));
  float grazing = pow(1.0 - clamp(reflected.y, 0.0, 1.0), 3.0);
  vec3 sky = uSiloRainSky * (0.12 + 0.42 * grazing);
  vec2 p = vSiloSurfacePos.xz + reflected.xz * 0.8;
  float streak = smoothstep(0.58, 0.82, siloWetNoise(p * vec2(1.35, 0.23)));
  return wet.x * sky + wet.y * uSiloRainTint * (uSiloUrbanLight * streak * (0.43 + grazing));
}
`;

/** Les uniformes sont partagés par toutes les variantes compilées (ombres, coupe, vues). */
export class SurfaceEffects {
  private uniforms = {
    uSiloRooms: { value: 0 },
    uSiloNight: { value: 0 },
    uSiloPower: { value: 0 },
    uSiloWet: { value: 0 },
    uSiloUrbanLight: { value: 0 },
    uSiloRainSky: { value: new Color() },
    uSiloRainTint: { value: new Color() }
  };

  install(mat: MeshStandardMaterial, surface: Surface): void {
    const previous = mat.onBeforeCompile.bind(mat);
    const previousKey = mat.customProgramCacheKey.bind(mat);
    const road = surface === 'road';
    const rooms = surface === 'glass';
    const tag = road ? 'aSiloRoad' : rooms ? 'aGrow.y' : 'step(aGrow.y + 0.35, position.y)';
    mat.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      const attr = road ? 'attribute float aSiloRoad;\n' : '';
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${attr}${VARYINGS}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${WORLD}\nvSiloSurfaceTag = ${tag};`);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>', `#include <common>\n${VARYINGS}${COMMON}${rooms ? ROOMS : WET}`
      );
      if (rooms) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\nsiloRoom(diffuseColor.rgb, totalEmissiveRadiance);'
        );
      } else {
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
vec2 siloWet = siloWetSurface();
roughnessFactor = mix(roughnessFactor, 0.13, siloWet.x);
diffuseColor.rgb *= 1.0 - 0.38 * siloWet.x;`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += siloWetReflection(siloWet);');
      }
    };
    mat.customProgramCacheKey = () => `${previousKey()}|silo-surface-${surface}`;
  }

  update(rooms: boolean, wet: boolean, night: number, power: number, neon: boolean, sky: Color, tint: string): void {
    const u = this.uniforms;
    u.uSiloRooms.value = Number(rooms);
    u.uSiloNight.value = MathUtils.clamp(night, 0, 1);
    u.uSiloPower.value = MathUtils.clamp(power, 0, 1);
    u.uSiloWet.value = Number(wet);
    u.uSiloUrbanLight.value = neon ? u.uSiloNight.value * u.uSiloPower.value : 0;
    u.uSiloRainSky.value.copy(sky);
    u.uSiloRainTint.value.set(tint);
  }
}
