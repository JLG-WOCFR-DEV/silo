/** Étoiles et lune, visibles quand nightMix dépasse ~0,55. */
import * as THREE from 'three';

const STAR_COUNT = 460;
const SKY_R = 430;

export class NightSky {
  readonly group = new THREE.Group();
  private starMat: THREE.PointsMaterial;
  private moon: THREE.Sprite;

  constructor() {
    const pos = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const az = Math.random() * Math.PI * 2;
      const alt = 0.04 + Math.random() * 1.5;
      const r = SKY_R * (0.9 + Math.random() * 0.1);
      pos[i * 3] = r * Math.cos(alt) * Math.cos(az);
      pos[i * 3 + 1] = r * Math.sin(alt);
      pos[i * 3 + 2] = r * Math.cos(alt) * Math.sin(az);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xeceadf,
      size: 1.8,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false
    });
    const stars = new THREE.Points(geo, this.starMat);
    stars.frustumCulled = false;
    this.group.add(stars);

    this.moon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: NightSky.moonTexture(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false
      })
    );
    const az = Math.PI * 1.3;
    const alt = 0.95;
    this.moon.position.set(
      SKY_R * Math.cos(alt) * Math.cos(az),
      SKY_R * Math.sin(alt),
      SKY_R * Math.cos(alt) * Math.sin(az)
    );
    this.moon.scale.setScalar(72);
    this.moon.frustumCulled = false;
    this.group.add(this.moon);
  }

  update(nightMix: number): void {
    const o = Math.min(1, Math.max(0, (nightMix - 0.55) / 0.45));
    this.starMat.opacity = o * 0.85;
    (this.moon.material as THREE.SpriteMaterial).opacity = o * 0.95;
    this.group.visible = o > 0.01;
  }

  private static moonTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    if (!g) throw new Error('2D context unavailable');
    const halo = g.createRadialGradient(128, 128, 30, 128, 128, 126);
    halo.addColorStop(0, 'rgba(226,224,208,0.32)');
    halo.addColorStop(1, 'rgba(226,224,208,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#eceadf';
    g.beginPath();
    g.arc(128, 128, 34, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.14;
    g.fillStyle = '#8a8f9c';
    for (const [x, y, r] of [[116, 120, 7], [140, 138, 5], [130, 108, 4], [112, 142, 4]]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    return new THREE.CanvasTexture(c);
  }
}
