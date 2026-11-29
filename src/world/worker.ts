import { Sprite } from 'three';
import type { AppState } from '../core/state';
import { MaterialKit } from '../render/palettes';
import { CityGenerator } from './city';
import { packCity } from './cityTransfer';

self.onmessage = ({ data }: MessageEvent<AppState>) => {
  try {
    const kit = new MaterialKit();
    const generator = new CityGenerator(kit, (text, height = 1.3) => {
      const sprite = new Sprite();
      sprite.scale.y = height;
      sprite.renderOrder = 4;
      sprite.userData.text = text;
      return sprite;
    });
    const { packet, transfer } = packCity(generator.build(data), kit);
    self.postMessage({ packet }, { transfer });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
