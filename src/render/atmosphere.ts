/** Effets d'atmosphère : brouillard de grotte, poussière, orage, pluie, étincelles. */
import * as THREE from 'three';

const WALL_TOP = 88;

function softDiscTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.26)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function blotchTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 14; i++) {
    const x = 40 + Math.random() * 176;
    const y = 40 + Math.random() * 176;
    const r = 30 + Math.random() * 70;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Brume au sol, uniquement avec la coque SILO. */
export class CaveFog {
  readonly group = new THREE.Group();
  private layers: { mesh: THREE.Mesh; phase: number; bob: number; y0: number; drift: number }[] = [];
  private shellOn = false;
  private inkHidden = false;

  constructor() {
    const tex = blotchTexture();
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: '#9a9184',
        transparent: true,
        opacity: 0.09 + i * 0.03,
        depthWrite: false
      });
      const size = 235 - i * 32;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 2;
      this.layers.push({ mesh, phase: i * 2.13, bob: 0.35 + i * 0.16, y0: 1.4 + i * 2.7, drift: 5 + i * 2.5 });
      this.group.add(mesh);
    }
    this.group.visible = false;
    this.group.userData.persistent = true;
  }

  private sync(): void {
    this.group.visible = this.shellOn && !this.inkHidden;
  }

  setHidden(hidden: boolean): void {
    this.inkHidden = hidden;
    this.sync();
  }

  setShell(on: boolean): void {
    this.shellOn = on;
    this.sync();
  }

  update(_dt: number, time: number): void {
    if (!this.group.visible) return;
    for (const l of this.layers) {
      l.mesh.position.y = l.y0 + Math.sin(time * 0.11 + l.phase) * l.bob;
      l.mesh.position.x = Math.sin(time * 0.023 + l.phase) * l.drift;
      l.mesh.position.z = Math.cos(time * 0.019 + l.phase * 1.7) * l.drift;
    }
  }
}

/** Poussière dans les puits de lumière (coque). */
export class ShaftDust {
  readonly points: THREE.Points;
  private n = 240;
  private base: Float32Array;
  private phase: Float32Array;
  private speed: Float32Array;
  private geo: THREE.BufferGeometry;
  private shellOn = false;
  private inkHidden = false;

  constructor() {
    const pos = new Float32Array(this.n * 3);
    this.base = new Float32Array(this.n * 3);
    this.phase = new Float32Array(this.n);
    this.speed = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const r = Math.sqrt(Math.random()) * 16;
      const az = Math.random() * Math.PI * 2;
      this.base[i * 3] = Math.sin(az) * r;
      this.base[i * 3 + 1] = 10 + Math.random() * 72;
      this.base[i * 3 + 2] = Math.cos(az) * r;
      this.phase[i] = Math.random() * Math.PI * 2;
      this.speed[i] = 0.5 + Math.random() * 1.1;
    }
    pos.set(this.base);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size: 0.7,
      map: softDiscTexture(),
      color: '#ffe2b0',
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.userData.persistent = true;
    this.points.renderOrder = 3;
  }

  setShell(on: boolean): void {
    this.shellOn = on;
    this.points.visible = on && !this.inkHidden;
  }

  setHidden(hidden: boolean): void {
    this.inkHidden = hidden;
    this.points.visible = this.shellOn && !hidden;
  }

  update(_dt: number, time: number): void {
    if (!this.points.visible) return;
    const attr = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.n; i++) {
      let y = this.base[i * 3 + 1] + time * this.speed[i];
      y = 10 + ((y - 10) % 72);
      arr[i * 3] = this.base[i * 3] + Math.sin(time * 0.4 + this.phase[i]) * 0.8;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = this.base[i * 3 + 2] + Math.cos(time * 0.33 + this.phase[i]) * 0.8;
    }
    attr.needsUpdate = true;
  }
}

const BOLT_MIN_NIGHT = 0.42;

/** Éclairs de nuit : pic d'intensité + tonnerre audio. */
export class Storm {
  private nextStrike = 7;
  private flash = 0;
  private flickerT = 0;

  update(dt: number, nightMix: number, onStrike?: () => void): number {
    if (nightMix > BOLT_MIN_NIGHT) {
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) {
        this.flash = 0.7 + Math.random() * 0.3;
        this.flickerT = 0.22 + Math.random() * 0.3;
        this.nextStrike = 9 + Math.random() * 17;
        onStrike?.();
      }
    } else {
      this.nextStrike = Math.max(this.nextStrike, 3);
    }
    let f = this.flash;
    if (this.flickerT > 0) {
      this.flickerT -= dt;
      f *= 0.55 + 0.45 * Math.abs(Math.sin(this.flickerT * 47));
    }
    this.flash = Math.max(0, this.flash - dt * 1.35);
    const gate = Math.max(0, Math.min(1, (nightMix - 0.35) / 0.25));
    return Math.min(1, f) * gate;
  }
}

/** Cônes de lumière volumétrique (coque / nuit). */
export class LightShafts {
  readonly group = new THREE.Group();
  private cones: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; base: number }[] = [];
  private shellOn = false;
  private inkHidden = false;

  constructor() {
    const defs = [
      { top: 4.2, bot: 11, h: 76, tilt: 0.1, az: 0.5, base: 0.05 },
      { top: 6.5, bot: 14, h: 80, tilt: -0.07, az: 2.6, base: 0.04 },
      { top: 3.2, bot: 9, h: 70, tilt: 0.16, az: 4.4, base: 0.045 },
      { top: 5, bot: 12, h: 78, tilt: -0.13, az: 5.6, base: 0.038 }
    ];
    for (const d of defs) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffe9c4',
        transparent: true,
        opacity: d.base,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false
      });
      const geo = new THREE.CylinderGeometry(d.top, d.bot, d.h, 18, 1, true);
      const mesh = new THREE.Mesh(geo, mat);
      const offR = 3 + d.az * 0.8;
      mesh.position.set(Math.sin(d.az) * offR, WALL_TOP - d.h / 2 + 4, Math.cos(d.az) * offR);
      mesh.rotation.z = d.tilt;
      mesh.rotation.x = d.tilt * 0.4;
      mesh.renderOrder = 2;
      this.cones.push({ mesh, mat, phase: d.az, base: d.base });
      this.group.add(mesh);
    }
    this.group.visible = false;
    this.group.userData.persistent = true;
  }

  private sync(): void {
    this.group.visible = this.shellOn && !this.inkHidden;
  }

  setShell(on: boolean): void {
    this.shellOn = on;
    this.sync();
  }

  setHidden(hidden: boolean): void {
    this.inkHidden = hidden;
    this.sync();
  }

  update(_dt: number, time: number, nightMix: number): void {
    if (!this.group.visible) return;
    const dayBoost = 1 - nightMix * 0.55;
    for (const c of this.cones) {
      c.mat.opacity = c.base * dayBoost * (0.72 + 0.28 * Math.sin(time * 0.23 + c.phase));
    }
  }
}

interface SparkEmitter {
  x: number;
  y: number;
  z: number;
}

const MAX_SPARKS = 160;

/** Étincelles au-dessus des cheminées. */
export class SparkField {
  private points: THREE.Points;
  private geo: THREE.BufferGeometry;
  private stacks: SparkEmitter[] = [];
  private px: Float32Array;
  private py: Float32Array;
  private pz: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private vz: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private active = 0;
  private nextBurst: number[] = [];
  private enabled = true;
  private hidden = false;

  constructor() {
    this.px = new Float32Array(MAX_SPARKS);
    this.py = new Float32Array(MAX_SPARKS);
    this.pz = new Float32Array(MAX_SPARKS);
    this.vx = new Float32Array(MAX_SPARKS);
    this.vy = new Float32Array(MAX_SPARKS);
    this.vz = new Float32Array(MAX_SPARKS);
    this.age = new Float32Array(MAX_SPARKS);
    this.life = new Float32Array(MAX_SPARKS);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    const mat = new THREE.PointsMaterial({
      size: 0.55,
      map: softDiscTexture(),
      color: '#ffb35c',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.userData.persistent = true;
    this.points.renderOrder = 4;
  }

  get object(): THREE.Points {
    return this.points;
  }

  attach(stacks: SparkEmitter[]): void {
    this.stacks = stacks.slice(0, 10);
    this.active = 0;
    this.nextBurst = this.stacks.map((_, i) => 1.5 + i * 0.7);
    this.geo.setDrawRange(0, 0);
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) {
      this.active = 0;
      this.points.visible = false;
    }
  }

  setHidden(v: boolean): void {
    this.hidden = v;
    if (v) {
      this.active = 0;
      this.points.visible = false;
    }
  }

  update(dt: number): void {
    const visible = this.enabled && !this.hidden && this.stacks.length > 0;
    this.points.visible = visible;
    if (!visible) return;

    for (let s = 0; s < this.stacks.length; s++) {
      this.nextBurst[s] -= dt;
      if (this.nextBurst[s] <= 0 && this.active <= MAX_SPARKS - 10) {
        this.nextBurst[s] = 2.2 + Math.random() * 3.5;
        const st = this.stacks[s];
        const count = 5 + Math.floor(Math.random() * 4);
        for (let k = 0; k < count && this.active < MAX_SPARKS; k++) {
          const i = this.active++;
          const az = Math.random() * Math.PI * 2;
          const sp = 1.4 + Math.random() * 2.2;
          this.px[i] = st.x;
          this.py[i] = st.y;
          this.pz[i] = st.z;
          this.vx[i] = Math.sin(az) * sp;
          this.vy[i] = 2.6 + Math.random() * 2;
          this.vz[i] = Math.cos(az) * sp;
          this.age[i] = 0;
          this.life[i] = 0.45 + Math.random() * 0.45;
        }
      }
    }

    let i = 0;
    while (i < this.active) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        const last = --this.active;
        this.px[i] = this.px[last];
        this.py[i] = this.py[last];
        this.pz[i] = this.pz[last];
        this.vx[i] = this.vx[last];
        this.vy[i] = this.vy[last];
        this.vz[i] = this.vz[last];
        this.age[i] = this.age[last];
        this.life[i] = this.life[last];
        continue;
      }
      this.vy[i] -= 6.2 * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      i++;
    }

    const attr = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let k = 0; k < this.active; k++) {
      arr[k * 3] = this.px[k];
      arr[k * 3 + 1] = this.py[k];
      arr[k * 3 + 2] = this.pz[k];
    }
    this.geo.setDrawRange(0, this.active);
    attr.needsUpdate = true;
  }
}

interface WaterRect {
  axis: 'x' | 'z';
  aMin: number;
  aMax: number;
  bMin: number;
  bMax: number;
}

const DROP_COUNT = 420;
const RAIN_TOP = 72;
const RAIN_FLOOR = 0.35;

/** Pluie + ronds à la surface de l'eau ; masquée sous la coque. */
export class RainField {
  readonly group = new THREE.Group();
  private lines: THREE.LineSegments;
  private geo: THREE.BufferGeometry;
  private drops: { x: number; z: number; head: number; speed: number; len: number }[] = [];
  private water: WaterRect[] = [];
  private splashes: THREE.InstancedMesh;
  private splashAge: Float32Array;
  private splashX = new Float32Array(40);
  private splashZ = new Float32Array(40);
  private splashRot = new Float32Array(40);
  private splashLife = 0.55;
  private dummy = new THREE.Object3D();
  private enabled = true;
  private hidden = false;
  private shellOn = false;

  constructor() {
    this.geo = new THREE.BufferGeometry();
    const pos = new Float32Array(DROP_COUNT * 2 * 3);
    for (let i = 0; i < DROP_COUNT; i++) {
      this.drops.push(this.makeDrop(pos, i, true));
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.LineBasicMaterial({
      color: '#9fb0bf',
      transparent: true,
      opacity: 0.16
    });
    this.lines = new THREE.LineSegments(this.geo, mat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.lines.userData.persistent = true;
    this.lines.renderOrder = 4;

    this.splashes = new THREE.InstancedMesh(
      new THREE.RingGeometry(0.16, 0.21, 14),
      new THREE.MeshBasicMaterial({ color: '#cfd8e2', transparent: true, opacity: 0.26, depthWrite: false }),
      40
    );
    this.splashAge = new Float32Array(40).fill(Infinity);
    this.splashes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.splashes.frustumCulled = false;
    this.splashes.visible = false;
    this.splashes.userData.persistent = true;
    this.dummy.position.set(0, -999, 0);
    this.dummy.scale.setScalar(0.001);
    this.dummy.updateMatrix();
    for (let s = 0; s < 40; s++) this.splashes.setMatrixAt(s, this.dummy.matrix);

    this.group.add(this.lines, this.splashes);
  }

  private makeDrop(pos: Float32Array, i: number, randomY: boolean) {
    const d = {
      x: (Math.random() * 2 - 1) * 46,
      z: (Math.random() * 2 - 1) * 46,
      head: randomY ? Math.random() * RAIN_TOP : RAIN_TOP,
      speed: 24 + Math.random() * 12,
      len: 1 + Math.random() * 0.8
    };
    pos[i * 6] = d.x;
    pos[i * 6 + 1] = d.head;
    pos[i * 6 + 2] = d.z;
    pos[i * 6 + 3] = d.x;
    pos[i * 6 + 4] = d.head + d.len;
    pos[i * 6 + 5] = d.z;
    return d;
  }

  attach(lanes: { axis: 'x' | 'z'; line: number; from: number; to: number }[], cellSize: number, half: number): void {
    this.water = lanes.map((l) => ({
      axis: l.axis,
      aMin: l.from * cellSize - half,
      aMax: (l.to + 1) * cellSize - half,
      bMin: l.line * cellSize - half,
      bMax: (l.line + 1) * cellSize - half
    }));
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    this.sync();
  }

  setHidden(v: boolean): void {
    this.hidden = v;
    this.sync();
  }

  setShell(on: boolean): void {
    this.shellOn = on;
    this.sync();
  }

  private sync(): void {
    this.group.visible = this.enabled && !this.hidden && !this.shellOn;
  }

  private inWater(x: number, z: number): boolean {
    for (const w of this.water) {
      if (w.axis === 'x') {
        if (x >= w.aMin && x <= w.aMax && z >= w.bMin && z <= w.bMax) return true;
      } else {
        if (x >= w.bMin && x <= w.bMax && z >= w.aMin && z <= w.aMax) return true;
      }
    }
    return false;
  }

  update(dt: number): void {
    if (!this.group.visible) {
      this.lines.visible = false;
      this.splashes.visible = false;
      return;
    }
    this.lines.visible = true;
    const attr = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < DROP_COUNT; i++) {
      const d = this.drops[i];
      d.head -= d.speed * dt;
      let landedWater = false;
      if (d.head < RAIN_FLOOR) {
        landedWater = this.inWater(d.x, d.z);
        Object.assign(d, this.makeDrop(arr, i, false));
      } else {
        arr[i * 6] = d.x;
        arr[i * 6 + 1] = d.head;
        arr[i * 6 + 2] = d.z;
        arr[i * 6 + 3] = d.x;
        arr[i * 6 + 4] = d.head + d.len;
        arr[i * 6 + 5] = d.z;
      }
      if (landedWater) {
        for (let s = 0; s < 40; s++) {
          if (this.splashAge[s] !== Infinity) continue;
          this.splashAge[s] = 0;
          this.splashX[s] = d.x;
          this.splashZ[s] = d.z;
          this.splashRot[s] = Math.random() * Math.PI;
          break;
        }
      }
    }
    attr.needsUpdate = true;

    let live = 0;
    for (let s = 0; s < 40; s++) {
      if (this.splashAge[s] === Infinity) continue;
      this.splashAge[s] += dt;
      if (this.splashAge[s] >= this.splashLife) {
        this.splashAge[s] = Infinity;
        continue;
      }
      live++;
      const t = this.splashAge[s] / this.splashLife;
      this.dummy.position.set(this.splashX[s], WATER_Y, this.splashZ[s]);
      this.dummy.rotation.set(-Math.PI / 2, 0, this.splashRot[s]);
      this.dummy.scale.setScalar(0.4 + t * 1.9);
      this.dummy.updateMatrix();
      this.splashes.setMatrixAt(s, this.dummy.matrix);
    }
    this.splashes.visible = live > 0;
    if (!live) {
      this.dummy.position.set(0, -999, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      for (let s = 0; s < 40; s++) this.splashes.setMatrixAt(s, this.dummy.matrix);
    }
    this.splashes.instanceMatrix.needsUpdate = true;
  }
}

const WATER_Y = 1.15;
