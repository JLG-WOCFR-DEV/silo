/** Zeppelin en orbite lente + dirigeable publicitaire (bannière holo). */
import * as THREE from 'three';
import type { RNG } from '../core/rng';
import type { MaterialKit } from './palettes';
import { paintHoloBanner } from './holo';

export class Zeppelin {
  private group = new THREE.Group();
  private blimp = new THREE.Group();
  private bannerMat: THREE.MeshBasicMaterial;
  private t = 0;
  private lane = 40;
  private enabled = true;

  setEnabled(v: boolean): void {
    this.enabled = v;
    this.group.visible = v;
    this.blimp.visible = v;
  }

  reseed(rng: RNG): void {
    this.t = rng.next();
    this.lane = 30 + rng.next() * 40;
  }

  constructor(scene: THREE.Scene, kit: MaterialKit, rng: RNG) {
    this.buildShip(this.group, kit, 1);
    this.buildShip(this.blimp, kit, 0.68);

    const bannerTex = new THREE.CanvasTexture(paintHoloBanner(0, '#5cf4ff', '#ff2bd6'));
    bannerTex.wrapS = THREE.RepeatWrapping;
    bannerTex.wrapT = THREE.ClampToEdgeWrapping;
    bannerTex.minFilter = THREE.LinearFilter;
    bannerTex.magFilter = THREE.LinearFilter;
    this.bannerMat = new THREE.MeshBasicMaterial({
      map: bannerTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      opacity: 0.92
    });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.15), this.bannerMat);
    banner.position.set(0.15, -2.35, 0);
    this.blimp.add(banner);
    for (const sx of [-2.4, 2.4]) {
      const cable = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, 1.05, 0.025),
        kit.mat('dark')
      );
      cable.position.set(sx, -1.75, 0);
      this.blimp.add(cable);
    }

    this.reseed(rng);
    scene.add(this.group, this.blimp);
  }

  private buildShip(root: THREE.Group, kit: MaterialKit, scale: number): void {
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1.5 * scale, 12, 9), kit.mat('secondary'));
    hull.scale.set(2.4, 1, 1);
    hull.castShadow = true;
    root.add(hull);

    const finGeo = new THREE.BoxGeometry(0.9 * scale, 0.08 * scale, 0.9 * scale);
    const finTop = new THREE.Mesh(finGeo, kit.mat('dark'));
    finTop.position.set(-2.6 * scale, 0.7 * scale, 0);
    root.add(finTop);
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(finGeo, kit.mat('dark'));
      fin.position.set(-2.6 * scale, 0, 0.75 * scale * s);
      fin.rotation.x = Math.PI / 2;
      root.add(fin);
    }

    const gondola = new THREE.Mesh(
      new THREE.BoxGeometry(1.1 * scale, 0.4 * scale, 0.5 * scale),
      kit.mat('accent')
    );
    gondola.position.set(0.2 * scale, -1.35 * scale, 0);
    gondola.castShadow = true;
    root.add(gondola);
  }

  update(dt: number): void {
    if (!this.enabled) return;
    this.t += dt * 0.012;
    this.place(this.group, this.t, this.lane, 30);
    this.place(this.blimp, this.t - 0.055, this.lane + 7, 18.5);
    const map = this.bannerMat.map;
    if (map) {
      map.offset.x = (this.t * 1.8) % 1;
    }
  }

  private place(obj: THREE.Group, t: number, lane: number, y0: number): void {
    const frac = ((t % 1) + 1) % 1;
    const x = -170 + frac * 340;
    const z = lane - frac * 90;
    const y = y0 + Math.sin(t * 6) * 1.2;
    obj.position.set(x, y, z);
    obj.rotation.y = Math.atan2(90, 340);
    obj.rotation.z = Math.sin(t * 5) * 0.03;
  }
}
