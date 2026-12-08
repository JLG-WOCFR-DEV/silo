/**
 * Nuages volumétriques : raymarch dans un ellipsoïde (pas une dalle, pour éviter les coupes nettes).
 */
import * as THREE from 'three';
import type { Palette } from './palettes';

const VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorldPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** Raymarch : ellipsoïde + FBM, pour des puffs arrondis sans coupe en dalle. */
const FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorldPos;
uniform vec3 uCamFwd;
uniform float uTime;
uniform float uNight;
uniform float uDensity;
uniform float uSpread;
uniform float uScale;
uniform float uSpeed;
uniform vec3 uCenter;
uniform vec3 uRadii;
uniform vec3 uDayCol;
uniform vec3 uNightCol;
uniform vec3 uLitCol;
uniform float uSteps;

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash(i);
  float n100 = hash(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}

float fbm(vec3 p) {
  float a = 0.52;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.12 + vec3(0.17, 0.31, 0.09);
    a *= 0.5;
  }
  return s;
}

vec2 ellHit(vec3 ro, vec3 rd, vec3 c, vec3 r) {
  vec3 o = (ro - c) / r;
  vec3 d = rd / r;
  float a = dot(d, d);
  float b = 2.0 * dot(o, d);
  float ct = dot(o, o) - 1.0;
  float disc = b * b - 4.0 * a * ct;
  if (disc < 0.0) return vec2(-1.0);
  float s = sqrt(disc);
  return vec2((-b - s) / (2.0 * a), (-b + s) / (2.0 * a));
}

float puffField(vec3 p, float t) {
  float acc = 0.0;
  float spread = mix(0.4, 0.9, clamp(uSpread, 0.0, 1.0));
  float R = min(uRadii.x, uRadii.z);
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float h1 = hash(vec3(fi, 2.1, 7.7));
    float h2 = hash(vec3(fi, 8.3, 1.4));
    float h3 = hash(vec3(fi, 0.6, 5.2));
    float h4 = hash(vec3(fi, 4.4, 3.3));
    float dir = h1 > 0.5 ? 1.0 : -1.0;
    float wAng = (0.055 + h1 * 0.085) * uSpeed * dir;
    float wAng2 = (0.02 + h3 * 0.04) * uSpeed;
    float ang = fi * 2.09 + h2 * 4.2 + t * wAng;
    float rad = spread * R * mix(0.28, 0.92, h3);
    float rad2 = rad * (0.18 + h4 * 0.22);
    vec3 c = uCenter + vec3(
      cos(ang) * rad + cos(t * wAng2 + h2 * 6.0) * rad2,
      (h4 - 0.5) * uRadii.y * 0.62 + sin(t * (0.35 + h2) * uSpeed + fi) * 0.7,
      sin(ang * mix(0.85, 1.12, h2) + h3) * rad + sin(t * wAng2 * 0.7 + h4) * rad2
    );
    vec3 q = p - c;
    float yaw = h1 * 6.2832 + t * 0.08 * dir * uSpeed;
    float cy = cos(yaw);
    float sy = sin(yaw);
    q = vec3(cy * q.x + sy * q.z, q.y, -sy * q.x + cy * q.z);
    float pr = (2.6 + uScale * 1.5) * mix(0.5, 1.55, h1);
    vec3 axes = vec3(
      pr * mix(0.9, 2.0, h2),
      pr * mix(0.32, 0.78, h3),
      pr * mix(0.7, 1.6, h4)
    );
    float d = length(q / axes);
    vec3 npos = q * mix(0.16, 0.38, h2) * uScale + vec3(h1, h3, h4) * 17.0;
    npos.x *= mix(1.0, 2.4, h4);
    npos += vec3(
      t * mix(0.18, 0.42, h1) * uSpeed,
      t * 0.05 * uSpeed,
      t * mix(0.1, 0.28, h3) * uSpeed * dir
    );
    npos += 0.45 * vec3(vnoise(npos + 3.1), vnoise(npos + 7.7), vnoise(npos + 1.4));
    float n = fbm(npos);
    float core = 1.0 - smoothstep(0.08, 1.08, d);
    float lo = mix(0.26, 0.46, h3);
    float hi = mix(0.5, 0.74, h1);
    float wisp = mix(0.5, 1.2, h4);
    acc += core * smoothstep(lo, hi, n) * wisp;
    if (h2 > 0.4) {
      vec3 q2 = q - vec3(axes.x * 0.42 * (h3 - 0.5), -axes.y * 0.18, axes.z * 0.38 * (h1 - 0.5));
      float d2 = length(q2 / (axes * mix(0.42, 0.7, h4)));
      float core2 = 1.0 - smoothstep(0.1, 1.0, d2);
      acc += core2 * smoothstep(lo, hi, fbm(npos + 5.5)) * 0.75 * wisp;
    }
  }
  return acc;
}

void main() {
  vec3 rd = normalize(uCamFwd + vec3(1e-5));
  vec3 ro = vWorldPos - rd * 120.0;
  vec2 hit = ellHit(ro, rd, uCenter, uRadii);
  if (hit.y < 0.0 || hit.x > hit.y) discard;
  float t0 = max(hit.x, 0.0);
  float t1 = hit.y;
  const int MAX_STEPS = 18;
  float activeSteps = clamp(uSteps, 1.0, float(MAX_STEPS));
  float stepLen = (t1 - t0) / activeSteps;
  vec3 p = ro + rd * (t0 + stepLen * 0.3);
  float T = 1.0;
  vec3 col = vec3(0.0);
  for (int i = 0; i < MAX_STEPS; i++) {
    if (float(i) >= activeSteps) break;
    vec3 q = (p - uCenter) / max(uRadii, vec3(0.001));
    if (length(q) < 1.08) {
      float dens = puffField(p, uTime) * uDensity * 0.42;
      if (dens > 0.001) {
        float light = 0.38 + 0.62 * vnoise(p * 0.09 + vec3(2.1, uTime * 0.08, 0.4));
        vec3 cld = mix(uDayCol, uNightCol, uNight);
        cld *= 0.68 + 0.45 * light;
        cld = mix(cld, uLitCol, light * 0.2 * (1.0 - uNight * 0.5));
        float a = 1.0 - exp(-dens * stepLen * 0.7);
        col += T * a * cld;
        T *= (1.0 - a);
        if (T < 0.08) break;
      }
    }
    p += rd * stepLen;
  }
  float alpha = (1.0 - T) * 0.62;
  if (alpha < 0.016) discard;
  gl_FragColor = vec4(col / max(1.0 - T, 0.001), alpha);
}
`;

export class CloudField {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private enabled = true;
  private hidden = false;
  private qualitySuppressed = false;
  private camFwd = new THREE.Vector3();
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uCamFwd: { value: new THREE.Vector3(0, -0.4, 1) },
        uTime: { value: 0 },
        uNight: { value: 0 },
        uDensity: { value: 0.55 },
        uSpread: { value: 0.32 },
        uScale: { value: 1.15 },
        uSpeed: { value: 1 },
        uCenter: { value: new THREE.Vector3(0, 27, 0) },
        uRadii: { value: new THREE.Vector3(26, 8.5, 26) },
        uDayCol: { value: new THREE.Color('#d2cec6') },
        uNightCol: { value: new THREE.Color('#3a455c') },
        uLitCol: { value: new THREE.Color('#fff4dc') },
        uSteps: { value: 18 }
      }
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.mat);
    this.mesh.position.y = 27;
    this.mesh.scale.set(36, 13, 36);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    this.sync();
  }

  setHidden(v: boolean): void {
    this.hidden = v;
    this.sync();
  }

  setQualitySteps(steps: number): void {
    this.qualitySuppressed = steps <= 0;
    if (steps > 0) this.mat.uniforms.uSteps.value = Math.max(1, Math.min(18, Math.round(steps)));
    this.sync();
  }

  private sync(): void {
    this.mesh.visible = this.enabled && !this.hidden && !this.qualitySuppressed;
  }

  orient(cam: THREE.Camera): void {
    cam.getWorldDirection(this.camFwd);
    this.mat.uniforms.uCamFwd.value.copy(this.camFwd);
  }

  setParams(p: {
    density: number;
    spread: number;
    scale: number;
    height: number;
    speed: number;
  }): void {
    this.mat.uniforms.uDensity.value = p.density;
    this.mat.uniforms.uSpread.value = p.spread;
    this.mat.uniforms.uScale.value = p.scale;
    this.mat.uniforms.uSpeed.value = p.speed;
    this.mesh.position.y = p.height;
    const rx = 18 + p.spread * 24;
    const ry = 6.2 + p.spread * 7;
    (this.mat.uniforms.uCenter.value as THREE.Vector3).set(0, p.height, 0);
    (this.mat.uniforms.uRadii.value as THREE.Vector3).set(rx, ry, rx);
    this.mesh.scale.set(rx * 1.28, ry * 1.4, rx * 1.28);
  }

  update(dt: number, nightMix: number, palette: Palette): void {
    if (!this.enabled || this.hidden) return;
    this.time += dt;
    this.mat.uniforms.uTime.value = this.time;
    this.mat.uniforms.uNight.value = nightMix;
    (this.mat.uniforms.uDayCol.value as THREE.Color).set('#e6e2da').lerp(new THREE.Color(palette.dayBg), 0.2);
    (this.mat.uniforms.uNightCol.value as THREE.Color).set('#6a7388').lerp(new THREE.Color(palette.nightBg), 0.2);
    (this.mat.uniforms.uLitCol.value as THREE.Color).set(palette.nightGlow).lerp(new THREE.Color('#fff1d2'), 0.4);
  }
}
