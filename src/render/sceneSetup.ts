/**
 * Caméra ortho, orbit, multi-vues, cinéma, surveillance et bloom néon.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { OrbitSpeed, PrintMode, RotationMode } from '../types';
import { PrintPass } from './printPass';
import {
  QUALITY_PROFILES,
  collectHardwareHints,
  detectHardwareQualityTier,
  stepDownQualityTier,
  type QualityMode,
  type QualityProfile,
  type QualityTier,
} from './quality';
import { t } from '../ui/i18n';
import { MIN_CAMERA_ZOOM, type CamView } from '../ui/url';

const CAM_DISTANCE = 150;
const TARGET = new THREE.Vector3(0, 6, 0);
const AZIMUTH = Math.PI / 4;
const ELEVATION = Math.atan(1 / Math.SQRT2);
const VIEW_SIZE = 40;
const MIN_QUALITY = 0.6;

const SPEEDS: Record<OrbitSpeed, number> = { slow: 0.35, drift: 0.8, brisk: 1.7 };
const RESUME_MS: Partial<Record<RotationMode, number>> = { resume6: 6000, resume20: 20000 };

export type ViewPreset = 'iso-se' | 'iso-sw' | 'iso-nw' | 'iso-ne' | 'top' | 'horizon';

const ISO_EL = Math.atan(1 / Math.SQRT2);
const PRESETS: Record<ViewPreset, { az: number; el: number }> = {
  'iso-se': { az: Math.PI * 0.25, el: ISO_EL },
  'iso-sw': { az: Math.PI * 0.75, el: ISO_EL },
  'iso-nw': { az: -Math.PI * 0.75, el: ISO_EL },
  'iso-ne': { az: -Math.PI * 0.25, el: ISO_EL },
  top: { az: Math.PI * 0.25, el: 1.52 },
  horizon: { az: Math.PI * 0.25, el: 0.21 }
};

/** GTAO qui ignore nuages, holos, pluie : seuls les meshes `userData.solid`. */
class SolidGTAOPass extends GTAOPass {
  _overrideVisibility(): void {
    // @ts-expect-error renommée en r187, absente des types
    super._overrideVisibility();
    this.scene.traverse((object) => {
      const o = object as THREE.Object3D & { isMesh?: boolean; isSprite?: boolean };
      if ((o.isMesh || o.isSprite) && !o.userData.solid) o.visible = false;
    });
  }
}

const CINE_ORDER: ViewPreset[] = ['iso-se', 'horizon', 'iso-ne', 'top', 'iso-nw', 'iso-sw'];
const CINE_MOVE_S = 6;
const CINE_HOLD_S = 3.5;

const MV_RIGHT = ['top', 'horizon', 'iso-sw'] as const;

function placeOrthoAt(cam: THREE.OrthographicCamera, az: number, el: number): void {
  cam.position.set(
    TARGET.x + CAM_DISTANCE * Math.sin(az) * Math.cos(el),
    TARGET.y + CAM_DISTANCE * Math.sin(el),
    TARGET.z + CAM_DISTANCE * Math.cos(az) * Math.cos(el)
  );
  cam.lookAt(TARGET);
}

export class SceneKit {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly controls: OrbitControls;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly beforeView: Array<(cam: THREE.Camera) => void> = [];

  private rotationMode: RotationMode = 'always';
  private resumeTimer: ReturnType<typeof setTimeout> | null = null;
  private cinema = false;
  private cineIdx = 0;
  private cineHold = 0;
  private cineMoveT = 0;
  private cineMoving = false;
  private cineFrom = { az: AZIMUTH, el: ELEVATION };
  private cineTo = { az: AZIMUTH, el: ELEVATION };
  private multiview = false;
  private mvCams: THREE.OrthographicCamera[] = [];
  private surveillance = false;
  private survT = 0;
  private composer: EffectComposer;
  private renderPass: RenderPass;
  private aoPass: SolidGTAOPass;
  private bloomPass: UnrealBloomPass;
  private printPass: PrintPass;
  private miniature = false;
  private miniatureFocus = 0.5;
  private bloomAmount = 0;
  private aoEnabled = false;
  private flying = false;
  private walkCam: THREE.PerspectiveCamera | null = null;
  private followFn: (() => THREE.Vector3 | null) | null = null;
  private followT = 0;
  /** Appelé quand le suivi s'arrête de lui-même (vue changée). */
  onFollowEnd: (() => void) | null = null;
  /** Appelé quand la personne manipule la caméra. */
  onInteract: (() => void) | null = null;
  /** Appelé quand le palier de qualité effectif change (auto ou manuel). */
  onQualityChange: ((profile: QualityProfile) => void) | null = null;
  private qualityMode: QualityMode = 'auto';
  private resolvedTier: QualityTier = 'standard';
  private qualityProfile: QualityProfile = QUALITY_PROFILES.standard;
  private quality = 1;
  private slowFor = 0;
  private flyT = 0;
  private flyFrom = { az: AZIMUTH, el: ELEVATION, x: 0, y: 6, z: 0, zoom: 1 };
  private flyGoal = { az: AZIMUTH, el: ELEVATION, x: 0, y: 6, z: 0, zoom: 1 };

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.sizeBuffer();
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      const veil = document.getElementById('veil');
      if (veil) {
        veil.classList.remove('done');
        veil.innerHTML = `<span>${t().webglLost}</span>`;
      }
    });

    this.scene = new THREE.Scene();
    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.OrthographicCamera(
      -VIEW_SIZE * aspect, VIEW_SIZE * aspect,
      VIEW_SIZE, -VIEW_SIZE,
      1, 600
    );

    this.mvCams = MV_RIGHT.map((id) => {
      const cam = new THREE.OrthographicCamera(
        -VIEW_SIZE * aspect, VIEW_SIZE * aspect,
        VIEW_SIZE, -VIEW_SIZE,
        1, 600
      );
      placeOrthoAt(cam, PRESETS[id].az, PRESETS[id].el);
      return cam;
    });

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minZoom = MIN_CAMERA_ZOOM;
    this.controls.maxZoom = 6;
    this.controls.autoRotate = true;
    this.controls.addEventListener('start', () => {
      this.onInteract?.();
      this.onUserStart();
    });
    this.controls.addEventListener('end', () => this.onUserEnd());
    this.placeCamera();
    this.controls.update();

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a8a7a, 1.05);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff2df, 2.3);
    this.sun.position.set(70, 110, 40);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -72; sc.right = 72; sc.top = 72; sc.bottom = -72;
    sc.near = 20; sc.far = 340;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 1.2;
    this.scene.add(this.sun);

    window.addEventListener('resize', () => this.onResize());
    this.renderer.domElement.addEventListener('dblclick', () => this.resetView());

    this.renderPass = new RenderPass(this.scene, this.camera);
    const aoW = Math.max(1, Math.floor(window.innerWidth * 0.5));
    const aoH = Math.max(1, Math.floor(window.innerHeight * 0.5));
    this.aoPass = new SolidGTAOPass(this.scene, this.camera, aoW, aoH);
    this.aoPass.enabled = false;
    this.aoPass.output = GTAOPass.OUTPUT.Default;
    this.aoPass.blendIntensity = 0.75;
    this.aoPass.pdSamples = 8;
    this.aoPass.updateGtaoMaterial({
      radius: 2.2,
      distanceExponent: 1.2,
      thickness: 2,
      distanceFallOff: 0.9,
      scale: 1.05,
      samples: 8,
      screenSpaceRadius: false
    });
    this.aoPass.updatePdMaterial({ radius: 6 });
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.55,
      0.48,
      0.78
    );
    this.printPass = new PrintPass();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.aoPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.printPass);
    this.composer.addPass(new OutputPass());
    this.applyQualityTier(detectHardwareQualityTier(collectHardwareHints(this.renderer.getContext())));
  }

  setQualityMode(mode: QualityMode): void {
    this.qualityMode = mode;
    this.slowFor = 0;
    this.quality = 1;
    const tier = mode === 'auto'
      ? detectHardwareQualityTier(collectHardwareHints(this.renderer.getContext()))
      : mode;
    this.applyQualityTier(tier);
  }

  getQualityMode(): QualityMode {
    return this.qualityMode;
  }

  getQualityProfile(): QualityProfile {
    return this.qualityProfile;
  }

  private applyQualityTier(tier: QualityTier): void {
    this.resolvedTier = tier;
    this.qualityProfile = QUALITY_PROFILES[tier];
    const p = this.qualityProfile;
    this.renderer.shadowMap.enabled = p.shadows;
    this.sun.castShadow = p.shadows;
    if (p.shadows && (this.sun.shadow.mapSize.x !== p.shadowMapSize || this.sun.shadow.mapSize.y !== p.shadowMapSize)) {
      this.sun.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.aoPass.enabled = this.aoEnabled && p.ao;
    this.bloomPass.strength = this.bloomAmount * p.bloomScale;
    this.bloomPass.enabled = p.bloom && this.bloomAmount > 0.04;
    this.sizeBuffer();
    this.syncComposer();
    this.onQualityChange?.(p);
  }

  /** AO de contact : off en encre (dessin plat) et sur les paliers légers. */
  setAo(on: boolean): void {
    this.aoEnabled = on;
    this.aoPass.enabled = on && this.qualityProfile.ao;
  }

  /** 0 = pas de bloom ; le composer tourne dès qu'AO, bloom ou PRINT est actif. */
  setBloom(amount: number): void {
    this.bloomAmount = Math.max(0, amount);
    this.bloomPass.strength = this.bloomAmount * this.qualityProfile.bloomScale;
    this.bloomPass.enabled = this.qualityProfile.bloom && this.bloomAmount > 0.04;
  }

  /** Grade papier : un mode, ou off (passe désactivée, pas de coût). */
  setPrint(mode: PrintMode): void {
    this.printPass.setMode(mode);
  }

  setPrintGrade(nightMix: number, time: number): void {
    this.printPass.setGrade(nightMix, time);
  }

  setPrintParams(mix: number, scale: number, contrast: number, grain: number): void {
    this.printPass.setParams(mix, scale, contrast, grain);
  }

  setMiniature(on: boolean, focus: number): void {
    this.miniature = on;
    this.miniatureFocus = focus;
  }

  get miniatureActive(): boolean {
    return this.miniature && !this.walkCam && !this.multiview;
  }

  get aoActive(): boolean {
    return this.aoEnabled && this.qualityProfile.ao;
  }

  get printActive(): boolean {
    return this.printPass.getMode() !== 'off';
  }

  /**
   * Dimensionne le rendu. Quand la mémoire vidéo manque, le navigateur alloue un tampon plus petit
   * que le canvas et l'image serait rognée : on baisse alors la résolution jusqu'à ce qu'il tienne.
   */
  private sizeBuffer(): void {
    const r = this.renderer;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dprCap = this.qualityProfile.dprCap;
    const baseDpr = dprCap < 1 ? dprCap : Math.min(window.devicePixelRatio || 1, dprCap);
    r.setPixelRatio(baseDpr * this.quality);
    r.setSize(w, h);
    const gl = r.getContext();
    for (let i = 0; i < 3; i++) {
      const got = Math.min(gl.drawingBufferWidth / r.domElement.width, gl.drawingBufferHeight / r.domElement.height);
      if (!(got > 0 && got < 0.995)) break;
      r.setPixelRatio(r.getPixelRatio() * got);
      r.setSize(w, h);
    }
  }

  /** Baisse le palier puis la résolution si l'image reste sous 24 FPS en mode Auto. */
  adapt(dt: number): void {
    if (this.qualityMode !== 'auto' || dt > 0.5) return; // onglet caché ou mode manuel
    this.slowFor = dt > 1 / 24 ? this.slowFor + dt : Math.max(0, this.slowFor - dt * 2);
    if (this.slowFor < 2.5) return;
    this.slowFor = 0;
    const nextTier = stepDownQualityTier(this.resolvedTier);
    if (nextTier) {
      this.quality = 1;
      this.applyQualityTier(nextTier);
      return;
    }
    const minScale = Math.min(MIN_QUALITY, this.qualityProfile.minDynamicScale);
    if (this.quality <= minScale) return;
    this.quality = Math.max(minScale, this.quality * 0.8);
    this.sizeBuffer();
    this.syncComposer();
  }

  syncComposer(w = window.innerWidth, h = window.innerHeight): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.aoPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    this.bloomPass.setSize(w, h);
    this.printPass.setSize(w, h);
  }

  setRotation(mode: RotationMode, speed: OrbitSpeed): void {
    this.rotationMode = mode;
    this.controls.autoRotateSpeed = SPEEDS[speed];
    if (this.resumeTimer !== null) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
    this.controls.autoRotate = mode === 'always';
  }

  resetView(): void {
    this.stopFollow();
    this.flying = false;
    this.controls.target.copy(TARGET);
    this.placeCamera();
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.restoreSpin();
    this.controls.update();
  }

  setPreset(id: ViewPreset): void {
    const p = PRESETS[id];
    if (!p) return;
    this.stopFollow();
    this.flying = false;
    this.controls.target.copy(TARGET);
    this.placeCameraAt(p.az, p.el);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.restoreSpin();
    this.controls.update();
  }

  get flyActive(): boolean {
    return this.flying;
  }

  /** Vole le regard vers un point monde en gardant l'azimut / l'élévation. */
  flyTo(x: number, y: number, z: number): void {
    this.stopFollow();
    if (this.cinema) this.setCinema(false);
    if (this.surveillance) this.setSurveillance(false);
    if (this.multiview) this.setMultiView(false);
    const now = this.currentAzEl();
    this.flyFrom = {
      az: now.az,
      el: now.el,
      x: this.controls.target.x,
      y: this.controls.target.y,
      z: this.controls.target.z,
      zoom: this.camera.zoom
    };
    this.flyGoal = {
      az: now.az,
      el: now.el,
      x,
      y,
      z,
      zoom: THREE.MathUtils.clamp(Math.max(this.camera.zoom, 1.55), 0.5, 4)
    };
    this.flyT = 0;
    this.flying = true;
    if (this.resumeTimer !== null) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
    this.controls.autoRotate = false;
  }

  tickFly(dt: number): void {
    if (!this.flying) return;
    this.flyT += dt / 0.85;
    const t = Math.min(1, this.flyT);
    const e = t * t * (3 - 2 * t);
    const x = this.flyFrom.x + (this.flyGoal.x - this.flyFrom.x) * e;
    const y = this.flyFrom.y + (this.flyGoal.y - this.flyFrom.y) * e;
    const z = this.flyFrom.z + (this.flyGoal.z - this.flyFrom.z) * e;
    this.controls.target.set(x, y, z);
    this.placeCameraAt(this.flyFrom.az, this.flyFrom.el);
    this.camera.zoom = this.flyFrom.zoom + (this.flyGoal.zoom - this.flyFrom.zoom) * e;
    this.camera.updateProjectionMatrix();
    if (t >= 1) {
      this.flying = false;
      this.restoreSpin();
    }
  }

  get cinemaActive(): boolean {
    return this.cinema;
  }

  /** Visite automatique des presets ; la rotation reprend via restoreSpin(). */
  setCinema(on: boolean): void {
    if (on === this.cinema) return;
    this.cinema = on;
    if (on) {
      this.stopFollow();
      this.flying = false;
      if (this.surveillance) {
        this.surveillance = false;
      }
      this.controls.autoRotate = false;
      this.cineFrom = this.currentAzEl();
      this.controls.target.copy(TARGET);
      let best = 0;
      let bestD = Infinity;
      CINE_ORDER.forEach((id, i) => {
        const p = PRESETS[id];
        const d = Math.abs(this.wrapAngle(p.az - this.cineFrom.az)) + Math.abs(p.el - this.cineFrom.el);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      this.cineIdx = best;
      this.cineMoving = false;
      this.cineHold = 1.2;
    } else {
      this.cineMoving = false;
      this.restoreSpin();
      this.controls.update();
    }
  }

  tickCinema(dt: number): void {
    if (!this.cinema || !this.renderer.domElement.isConnected) return;
    if (!this.cineMoving) {
      this.cineHold -= dt;
      if (this.cineHold > 0) return;
      this.cineIdx = (this.cineIdx + 1) % CINE_ORDER.length;
      const pr = PRESETS[CINE_ORDER[this.cineIdx]];
      this.cineFrom = this.currentAzEl();
      this.cineTo = {
        az: this.cineFrom.az + this.wrapAngle(pr.az - this.cineFrom.az),
        el: pr.el
      };
      this.cineMoveT = 0;
      this.cineMoving = true;
      return;
    }
    this.cineMoveT += dt / CINE_MOVE_S;
    const t = Math.min(1, this.cineMoveT);
    const e = t * t * (3 - 2 * t);
    const az = this.cineFrom.az + (this.cineTo.az - this.cineFrom.az) * e;
    const el = this.cineFrom.el + (this.cineTo.el - this.cineFrom.el) * e;
    this.controls.target.copy(TARGET);
    this.placeCameraAt(az, el);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.controls.update();
    if (t >= 1) {
      this.cineMoving = false;
      this.cineHold = CINE_HOLD_S;
    }
  }

  private wrapAngle(a: number): number {
    let d = a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  private currentAzEl(): { az: number; el: number } {
    const pivot = this.controls.target;
    const off = this.camera.position.clone().sub(pivot);
    const dist = Math.max(0.001, off.length());
    return {
      az: Math.atan2(off.x, off.z),
      el: Math.asin(Math.max(-1, Math.min(1, off.y / dist)))
    };
  }

  fitTo(obj: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    this.stopFollow();
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    this.flying = false;
    this.controls.target.copy(center);
    const need = Math.max((size.x + size.z) * 0.62, size.y * 1.7, 20);
    this.camera.zoom = THREE.MathUtils.clamp((2 * VIEW_SIZE) / need, 0.5, 4);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  update(): void {
    if (!this.surveillance && !this.flying && !this.walkCam) this.controls.update();
  }

  get activeCamera(): THREE.Camera {
    return this.walkCam ?? this.camera;
  }

  /** Cadrage courant, ou null dans une vue qui n'en a pas (marche, surveillance, multi-vues). */
  getView(): CamView | null {
    if (this.walkCam || this.surveillance || this.multiview) return null;
    const { az, el } = this.currentAzEl();
    const p = this.controls.target;
    return {
      az: THREE.MathUtils.radToDeg(az),
      el: THREE.MathUtils.radToDeg(el),
      zoom: this.camera.zoom,
      x: p.x,
      y: p.y,
      z: p.z
    };
  }

  /** Restaure un cadrage partagé et le tient immobile jusqu'à la première manipulation. */
  setView(v: CamView): void {
    this.flying = false;
    if (this.resumeTimer !== null) clearTimeout(this.resumeTimer);
    this.resumeTimer = null;
    this.controls.autoRotate = false;
    // Épuise l’inertie orbitale avant d’appliquer une pose absolue.
    const damping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = damping;
    this.controls.target.set(v.x, v.y, v.z);
    this.placeCameraAt(THREE.MathUtils.degToRad(v.az), THREE.MathUtils.degToRad(v.el));
    this.camera.zoom = v.zoom;
    this.camera.updateProjectionMatrix();
    this.controls.autoRotate = false;
    this.controls.update();
  }

  setPerspective(cam: THREE.PerspectiveCamera | null): void {
    this.stopFollow();
    this.flying = false;
    this.walkCam = cam;
    this.controls.enabled = !cam;
    if (cam) {
      cam.aspect = window.innerWidth / window.innerHeight;
      cam.updateProjectionMatrix();
    }
  }

  /** Attache le regard à une cible mobile. */
  follow(fn: () => THREE.Vector3 | null): void {
    this.flying = false;
    this.followFn = fn;
    this.followT = 0;
  }

  get following(): boolean {
    return this.followFn !== null;
  }

  stopFollow(): void {
    if (!this.followFn) return;
    this.followFn = null;
    this.onFollowEnd?.();
  }

  tickFollow(dt: number): void {
    if (!this.followFn) return;
    const p = this.followFn();
    if (!p) {
      this.stopFollow();
      return;
    }
    const delta = p.clone().sub(this.controls.target).multiplyScalar(1 - Math.exp(-dt * 5));
    this.controls.target.add(delta);
    this.camera.position.add(delta);
    this.followT += dt;
    if (this.followT < 1.5) {
      this.camera.zoom += (4.5 - this.camera.zoom) * (1 - Math.exp(-dt * 4));
      this.camera.updateProjectionMatrix();
    }
  }

  /** Rend la vue courante à une taille donnée, la transmet, puis restaure l'écran. */
  capture(w: number, h: number, paint: (c: HTMLCanvasElement) => void, overlay?: (r: THREE.WebGLRenderer) => void): void {
    const r = this.renderer;
    const ratio = r.getPixelRatio();
    const mv = this.multiview;
    const c = this.camera;
    const keep = { l: c.left, r: c.right, t: c.top, b: c.bottom };
    const walkAspect = this.walkCam?.aspect ?? 1;
    const fit = Math.min(1, r.capabilities.maxTextureSize / Math.max(w, h), 4096 / Math.max(w, h));
    let pw = Math.round(w * fit);
    let ph = Math.round(h * fit);
    try {
      this.multiview = false;
      r.setPixelRatio(1);
      r.setSize(pw, ph, false);
      const gl = r.getContext();
      const got = Math.min(gl.drawingBufferWidth / pw, gl.drawingBufferHeight / ph);
      if (got > 0 && got < 0.995) {
        pw = Math.round(pw * got);
        ph = Math.round(ph * got);
        r.setSize(pw, ph, false);
      }
      const halfW = Math.min(66, keep.r);
      const halfH = Math.max(VIEW_SIZE, (halfW * ph) / pw);
      c.left = (-halfH * pw) / ph;
      c.right = (halfH * pw) / ph;
      c.top = halfH;
      c.bottom = -halfH;
      c.updateProjectionMatrix();
      if (this.walkCam) {
        this.walkCam.aspect = pw / ph;
        this.walkCam.updateProjectionMatrix();
      }
      this.syncComposer(pw, ph);
      this.render();
      overlay?.(r);
      paint(r.domElement);
    } finally {
      this.multiview = mv;
      c.left = keep.l;
      c.right = keep.r;
      c.top = keep.t;
      c.bottom = keep.b;
      c.updateProjectionMatrix();
      if (this.walkCam) {
        this.walkCam.aspect = walkAspect;
        this.walkCam.updateProjectionMatrix();
      }
      r.setPixelRatio(ratio);
      r.setSize(window.innerWidth, window.innerHeight);
      this.syncComposer();
      this.render();
    }
  }

  get surveillanceActive(): boolean {
    return this.surveillance;
  }

  setSurveillance(on: boolean): void {
    if (on === this.surveillance) return;
    this.surveillance = on;
    if (on) {
      this.stopFollow();
      this.flying = false;
      if (this.cinema) this.setCinema(false);
      if (this.multiview) this.setMultiView(false);
      this.controls.autoRotate = false;
      this.survT = Math.random() * 40;
    } else {
      this.resetView();
      this.restoreSpin();
    }
  }

  tickSurveillance(dt: number): void {
    if (!this.surveillance) return;
    this.survT += dt;
    const camPos = new THREE.Vector3(63, 15 + Math.sin(this.survT * 0.05) * 2, 67);
    const panX = Math.sin(this.survT * 0.09) * 18;
    const panZ = Math.cos(this.survT * 0.063) * 12;
    this.camera.position.copy(camPos);
    this.camera.lookAt(TARGET.x + panX, TARGET.y + 5 + Math.sin(this.survT * 0.13) * 2.5, TARGET.z + panZ);
    this.camera.zoom = 1.35;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    if (!this.multiview) {
      this.renderer.setScissorTest(false);
      const cam = this.activeCamera;
      for (const cb of this.beforeView) cb(cam);
      this.aoPass.enabled = this.aoEnabled && this.qualityProfile.ao && !this.walkCam && !this.renderer.localClippingEnabled;
      this.bloomPass.enabled = this.qualityProfile.bloom && this.bloomAmount > 0.04;
      this.printPass.setMiniature(this.miniatureActive, this.miniatureFocus);
      if (this.aoPass.enabled || this.bloomPass.enabled || this.printPass.enabled) {
        this.renderPass.camera = cam;
        this.aoPass.camera = this.camera;
        this.composer.render();
      } else {
        this.renderer.render(this.scene, cam);
      }
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const visW = w;
    const visH = h;
    const hw = Math.floor(visW / 2);
    const hh = Math.floor(visH / 2);
    const y0 = 0;
    const quads: Array<[number, number, number, number, THREE.OrthographicCamera]> = [
      [0, y0 + hh, hw, visH - hh, this.camera],
      [hw, y0 + hh, visW - hw, visH - hh, this.mvCams[0]],
      [0, y0, hw, hh, this.mvCams[1]],
      [hw, y0, visW - hw, hh, this.mvCams[2]]
    ];
    this.renderer.setScissorTest(true);
    for (const [x, y, qw, qh, cam] of quads) {
      for (const cb of this.beforeView) cb(cam);
      this.renderer.setViewport(x, y, qw, qh);
      this.renderer.setScissor(x, y, qw, qh);
      this.renderer.render(this.scene, cam);
    }
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
  }

  get multiViewActive(): boolean {
    return this.multiview;
  }

  setMultiView(on: boolean): void {
    if (on === this.multiview) return;
    this.multiview = on;
    if (on) {
      this.stopFollow();
      this.flying = false;
      if (this.cinema) this.setCinema(false);
      if (this.surveillance) this.surveillance = false;
      this.onUserStart();
    } else {
      this.restoreSpin();
    }
    this.controls.update();
  }

  /** Réactive l'auto-rotation selon le mode, sauf cinéma / surv / multivue. */
  private restoreSpin(): void {
    if (this.cinema || this.surveillance || this.multiview) {
      this.controls.autoRotate = false;
      return;
    }
    if (this.resumeTimer !== null) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
    this.controls.autoRotate = this.rotationMode === 'always';
    this.onUserEnd();
  }

  private placeCamera(): void {
    this.placeCameraAt(AZIMUTH, ELEVATION);
  }

  private placeCameraAt(az: number, el: number): void {
    const p = this.controls.target;
    this.camera.position.set(
      p.x + CAM_DISTANCE * Math.sin(az) * Math.cos(el),
      p.y + CAM_DISTANCE * Math.sin(el),
      p.z + CAM_DISTANCE * Math.cos(az) * Math.cos(el)
    );
    this.camera.lookAt(p);
  }

  private onUserStart(): void {
    this.flying = false;
    if (this.resumeTimer !== null) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
    this.controls.autoRotate = this.rotationMode === 'always';
  }

  private onUserEnd(): void {
    const ms = RESUME_MS[this.rotationMode];
    if (ms === undefined) return;
    this.resumeTimer = setTimeout(() => {
      this.controls.autoRotate = true;
      this.resumeTimer = null;
    }, ms);
  }

  private onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / h;
    for (const cam of [this.camera, ...this.mvCams]) {
      cam.left = -VIEW_SIZE * aspect;
      cam.right = VIEW_SIZE * aspect;
      cam.top = VIEW_SIZE;
      cam.bottom = -VIEW_SIZE;
      cam.updateProjectionMatrix();
    }
    if (this.walkCam) {
      this.walkCam.aspect = aspect;
      this.walkCam.updateProjectionMatrix();
    }
    this.sizeBuffer();
    this.syncComposer();
  }
}
