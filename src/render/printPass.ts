/** Grade papier et flou maquette dans la même passe plein écran. */
import {
  ShaderMaterial,
  Vector2,
  Color
} from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { WebGLRenderer, WebGLRenderTarget } from 'three';
import type { PrintMode } from '../types';

export type { PrintMode };
export const PRINT_MODES: PrintMode[] = ['off', 'ink', 'halftone', 'heat', 'crt'];

const MODE_ID: Record<PrintMode, number> = {
  off: 0,
  ink: 1,
  halftone: 2,
  heat: 3,
  crt: 4
};

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec2 uRes;
uniform float uTime;
uniform float uNight;
uniform float uMode;
uniform float uMix;
uniform float uScale;
uniform float uContrast;
uniform float uGrain;
uniform float uMiniature;
uniform float uFocus;
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uAccent;
varying vec2 vUv;

float focusBlur(vec2 uv) {
  return uMiniature * smoothstep(0.115, 0.43, abs(uv.y - uFocus));
}

vec3 miniatureSource(vec2 uv, float blur) {
  vec3 src = texture2D(tDiffuse, uv).rgb;
  if (blur < 0.01) return src;
  vec2 d = blur * 0.017 * min(uRes.x, uRes.y) / uRes;
  vec2 dx = vec2(d.x, 0.0), dy = vec2(0.0, d.y);
  vec2 a = d * 0.71, b = vec2(a.x, -a.y);
  vec3 cardinal = texture2D(tDiffuse, uv + dx).rgb + texture2D(tDiffuse, uv - dx).rgb
    + texture2D(tDiffuse, uv + dy).rgb + texture2D(tDiffuse, uv - dy).rgb;
  vec3 diagonal = texture2D(tDiffuse, uv + a).rgb + texture2D(tDiffuse, uv - a).rgb
    + texture2D(tDiffuse, uv + b).rgb + texture2D(tDiffuse, uv - b).rgb;
  return src * 0.24 + cardinal * 0.12 + diagonal * 0.07;
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float bayer4(vec2 p) {
  vec2 i = mod(floor(p), 4.0);
  float x = i.x;
  float y = i.y;
  float v = 0.0;
  if (y < 1.5) {
    if (x < 1.5) v = 0.0;
    else if (x < 2.5) v = 8.0;
    else if (x < 3.5) v = 2.0;
    else v = 10.0;
  } else if (y < 2.5) {
    if (x < 1.5) v = 12.0;
    else if (x < 2.5) v = 4.0;
    else if (x < 3.5) v = 14.0;
    else v = 6.0;
  } else if (y < 3.5) {
    if (x < 1.5) v = 3.0;
    else if (x < 2.5) v = 11.0;
    else if (x < 3.5) v = 1.0;
    else v = 9.0;
  } else {
    if (x < 1.5) v = 15.0;
    else if (x < 2.5) v = 7.0;
    else if (x < 3.5) v = 13.0;
    else v = 5.0;
  }
  return v / 16.0;
}

vec3 heatMap(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(vec3(0.04, 0.08, 0.28), vec3(0.08, 0.42, 0.82), smoothstep(0.0, 0.28, t));
  c = mix(c, vec3(0.12, 0.78, 0.42), smoothstep(0.22, 0.5, t));
  c = mix(c, vec3(0.96, 0.86, 0.12), smoothstep(0.46, 0.72, t));
  c = mix(c, vec3(0.9, 0.16, 0.06), smoothstep(0.66, 1.0, t));
  return c;
}

float remapLuma(float l) {
  return clamp((l - 0.5) * uContrast + 0.5, 0.0, 1.0);
}

vec3 gradeInk(vec3 src) {
  float l = remapLuma(luma(src));
  float d = bayer4(gl_FragCoord.xy / max(uScale, 0.2)) - 0.47;
  float q = clamp(l + d * (0.04 + uGrain * 0.11), 0.0, 1.0);
  float steps = mix(8.0, 3.0, uGrain);
  q = floor(q * steps + 0.5) / max(steps, 1.0);
  vec3 plate = mix(uInk, uPaper, q);
  return mix(plate, uAccent, smoothstep(0.62, 0.92, l) * (0.08 + uGrain * 0.2));
}

vec3 gradeHalftone(vec3 src) {
  float l = remapLuma(luma(src));
  vec2 px = vUv * uRes;
  float cell = 6.4 * uScale;
  float a1 = 0.785398;
  float a2 = 1.178097;
  vec2 r1 = vec2(cos(a1), sin(a1));
  vec2 r2 = vec2(-sin(a1), cos(a1));
  vec2 s1 = vec2(dot(px, r1), dot(px, r2)) / cell;
  vec2 f1 = fract(s1) - 0.5;
  float rad = 0.05 + l * (0.38 + uGrain * 0.32);
  float dots = 1.0 - smoothstep(rad, rad + 0.05, length(f1));
  vec2 r3 = vec2(cos(a2), sin(a2));
  vec2 r4 = vec2(-sin(a2), cos(a2));
  vec2 s2 = vec2(dot(px, r3), dot(px, r4)) / (cell * 1.125);
  vec2 f2 = fract(s2) - 0.5;
  float acc = smoothstep(0.45, 0.85, l) * (1.0 - smoothstep(0.16, 0.3, length(f2)));
  vec3 plate = mix(uPaper, uInk, dots);
  return mix(plate, uAccent, acc * (0.5 + uGrain * 0.5));
}

vec3 gradeHeat(vec3 src) {
  float l = remapLuma(luma(src));
  l = pow(clamp(l, 0.001, 1.0), 1.0 / max(uScale, 0.2));
  float steps = mix(32.0, 6.0, uGrain);
  l = floor(l * steps + 0.5) / max(steps, 1.0);
  return heatMap(l);
}

vec3 gradeCrt(vec3 src, vec2 uv, float blur) {
  float ca = (0.4 + uGrain * 2.0) / max(uRes.x, 1.0);
  vec3 col;
  col.r = texture2D(tDiffuse, uv + vec2(ca, 0.0)).r;
  col.g = src.g;
  col.b = texture2D(tDiffuse, uv - vec2(ca, 0.0)).b;
  col = mix(col, src, smoothstep(0.0, 0.25, blur));
  float freq = uRes.y * 3.14159265 / max(uScale, 0.2);
  float scanAmp = 0.04 + uGrain * 0.2;
  float scan = (1.0 - scanAmp) + scanAmp * sin(uv.y * freq);
  float roll = 0.94 + 0.06 * uGrain * sin((uv.y + uTime * 0.07) * 52.0);
  float vig = 1.0 - (0.12 + uGrain * 0.32) * smoothstep(0.32, 0.98, length((uv - 0.5) * vec2(uRes.x / max(uRes.y, 1.0), 1.0)));
  col *= scan * roll * vig;
  col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
  col *= mix(vec3(1.0), vec3(0.92, 1.0, 0.9), 0.35 + uNight * 0.25);
  return col;
}

void main() {
  float blur = focusBlur(vUv);
  vec3 src = miniatureSource(vUv, blur);
  vec3 outc = src;
  if (uMode < 0.5) {
    outc = src;
  } else if (uMode < 1.5) {
    outc = gradeInk(src);
  } else if (uMode < 2.5) {
    outc = gradeHalftone(src);
  } else if (uMode < 3.5) {
    outc = gradeHeat(src);
  } else {
    outc = gradeCrt(src, vUv, blur);
  }
  gl_FragColor = vec4(mix(src, outc, clamp(uMix, 0.0, 1.0)), 1.0);
}
`;

export class PrintPass extends Pass {
  private mat: ShaderMaterial;
  private fsQuad: FullScreenQuad;
  private mode: PrintMode = 'off';
  private miniature = false;

  constructor() {
    super();
    this.mat = new ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uRes: { value: new Vector2(1, 1) },
        uTime: { value: 0 },
        uNight: { value: 0 },
        uMode: { value: 0 },
        uMix: { value: 1 },
        uScale: { value: 1 },
        uContrast: { value: 1 },
        uGrain: { value: 0.5 },
        uMiniature: { value: 0 },
        uFocus: { value: 0.5 },
        uInk: { value: new Color('#1a1a1c') },
        uPaper: { value: new Color('#eae8e4') },
        uAccent: { value: new Color('#ff4300') }
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    this.fsQuad = new FullScreenQuad(this.mat);
    this.enabled = false;
  }

  setMode(mode: PrintMode): void {
    this.mode = mode;
    this.enabled = this.miniature || mode !== 'off';
    this.mat.uniforms.uMode.value = MODE_ID[mode];
  }

  getMode(): PrintMode {
    return this.mode;
  }

  setMiniature(on: boolean, focus: number): void {
    this.miniature = on;
    this.mat.uniforms.uMiniature.value = Number(on);
    this.mat.uniforms.uFocus.value = focus;
    this.enabled = on || this.mode !== 'off';
  }

  setGrade(nightMix: number, time: number): void {
    this.mat.uniforms.uNight.value = nightMix;
    this.mat.uniforms.uTime.value = time;
    const ink = this.mat.uniforms.uInk.value as Color;
    const paper = this.mat.uniforms.uPaper.value as Color;
    ink.setRGB(0.1, 0.1, 0.11).lerp(new Color('#e6e3dc'), nightMix);
    paper.setRGB(0.918, 0.91, 0.894).lerp(new Color('#141416'), nightMix);
  }

  /** Mix / échelle / contraste / grain — même shader, un mode à la fois. */
  setParams(mix: number, scale: number, contrast: number, grain: number): void {
    this.mat.uniforms.uMix.value = mix;
    this.mat.uniforms.uScale.value = scale;
    this.mat.uniforms.uContrast.value = contrast;
    this.mat.uniforms.uGrain.value = grain;
  }

  setSize(width: number, height: number): void {
    this.mat.uniforms.uRes.value.set(width, height);
  }

  render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget
  ): void {
    this.mat.uniforms.tDiffuse.value = readBuffer.texture;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
      this.fsQuad.render(renderer);
    }
  }

  dispose(): void {
    this.mat.dispose();
    this.fsQuad.dispose();
  }
}
