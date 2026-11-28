import * as THREE from 'three';

/** Sprite de cote / annotation (texture canvas). */
export function makeLabel(text: string, height = 1.3): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 46px "SFMono-Regular", Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const spaced = [...text].join('\u2009');
  ctx.fillText(spaced, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  const aspect = canvas.width / canvas.height;
  sprite.scale.set(height * aspect, height, 1);
  sprite.renderOrder = 4;
  sprite.userData.labelSprite = true;
  return sprite;
}

export function labelInkColor(out: THREE.Color, inkMode: boolean, nightMix: number, fallback: THREE.Color): THREE.Color {
  if (!inkMode) return out.copy(fallback);
  out.set('#1a1a1c').lerp(new THREE.Color('#e6e3dc'), nightMix);
  return out;
}
