/** Grain papier + quadrillage, overlay plein écran (surtout en mode encre). */
import * as THREE from 'three';

const VERT = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform float uNight;
uniform float uOpacity;
uniform vec2 uRes;

float hash(vec2 p) {
  p = fract(p * vec2(233.34, 851.73));
  p += dot(p, p + 23.45);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  float a = 0.0;

  a += (hash(px) - 0.5) * 0.085;
  a += (vnoise(px / 240.0) - 0.5) * 0.06;
  a += (vnoise(px / 61.0) - 0.5) * 0.03;

  vec2 g1 = mod(px, 26.0);
  float minor = max(step(g1.x, 1.0), step(g1.y, 1.0));
  vec2 g2 = mod(px, 130.0);
  float major = max(step(g2.x, 1.7), step(g2.y, 1.7));
  a += minor * 0.026 + major * 0.048;

  vec2 q = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  a += smoothstep(0.42, 0.95, length(q)) * 0.13;

  vec3 ink = mix(vec3(0.102, 0.102, 0.11), vec3(0.902, 0.890, 0.863), uNight);
  gl_FragColor = vec4(ink, clamp(a, 0.0, 0.5) * uOpacity);
}
`;

export class PaperOverlay {
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private level = 0;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    this.mat.uniforms.uNight = { value: 0 };
    this.mat.uniforms.uOpacity = { value: 0 };
    this.mat.uniforms.uRes = { value: new THREE.Vector2(1, 1) };
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
  }

  render(
    renderer: THREE.WebGLRenderer,
    nightMix: number,
    inkOn: boolean,
    dt: number,
    snap = false
  ): void {
    const target = inkOn ? 1 : 0;
    if (snap) this.level = target;
    else this.level += (target - this.level) * Math.min(1, dt * 3.5);
    if (this.level < 0.01) return;

    const size = new THREE.Vector2();
    renderer.getSize(size);
    const pr = renderer.getPixelRatio();
    this.mat.uniforms.uRes.value.set(size.x * pr, size.y * pr);
    this.mat.uniforms.uNight.value = nightMix;
    this.mat.uniforms.uOpacity.value = this.level;

    const prev = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.scene, this.cam);
    renderer.autoClear = prev;
  }
}
