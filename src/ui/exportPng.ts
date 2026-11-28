/** Export PNG haute résolution (option bloom + overlay papier + cartouche). */
import * as THREE from 'three';
import { download } from './download';
import { drawIdentityPlate, plateSlug, type IdentityPlate } from './identityPlate';

export function savePNG(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  scale = 2,
  overlay?: (renderer: THREE.WebGLRenderer) => void,
  frame?: (renderer: THREE.WebGLRenderer) => void,
  plate?: IdentityPlate
): void {
  const size = new THREE.Vector2();
  renderer.getSize(size);
  const prevRatio = renderer.getPixelRatio();

  const base = Math.max(prevRatio, Math.min(window.devicePixelRatio, 2));
  const maxPx = 4200;
  let sc = scale;
  if (size.x * base * sc > maxPx) {
    sc = maxPx / (size.x * base);
  }

  const draw = (): void => {
    if (frame) frame(renderer);
    else renderer.render(scene, camera);
    overlay?.(renderer);
  };

  renderer.setPixelRatio(base * sc);
  const gl = renderer.getContext();
  // Mémoire vidéo à court : le navigateur peut rendre un tampon réduit, on s'y aligne.
  const got = gl.drawingBufferWidth / renderer.domElement.width;
  if (got < 1) renderer.setPixelRatio(base * sc * got);
  draw();
  const shot = renderer.domElement.toDataURL('image/png');
  renderer.setPixelRatio(prevRatio);
  draw();

  const filename = plate ? `${plateSlug(plate.name, plate.seed)}.png` : `silo-${Date.now()}.png`;
  if (!plate) {
    void fetch(shot).then((r) => r.blob()).then((b) => download(b, filename)).catch(() => undefined);
    return;
  }

  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    drawIdentityPlate(ctx, c.width, c.height, plate);
    c.toBlob((b) => {
      if (b) void download(b, filename).catch(() => undefined);
    }, 'image/png');
  };
  img.src = shot;
}
