/** Affiche A3 (300 dpi) : vue, plan, coupe, légende et identité de la ville. */
import { CELL, GRID, HALF, STEP, WATER_LEVEL } from '../types';
import type { CityModel } from '../world/city';
import { toMeters } from '../world/buildingInfo';
import { paintMinimap } from './minimap';

export const POSTER_W = 3508;
export const POSTER_H = 4961;
const M = 170;
export const VIEW_W = POSTER_W - M * 2;
export const VIEW_H = 2520;

export interface PosterText {
  brand: string;
  name: string;
  seed: string;
  meta: string;
  mapCredit?: string;
  plan: string;
  section: string;
  legend: string;
  figures: string;
  items: { water: string; road: string; rail: string; metro: string; train: string };
  stats: { buildings: string; tallest: string; bridges: string; markets: string; districts: string; metro: string };
}

/** Profil est-ouest passant par la fosse de métro, sinon par le centre. */
export function sectionRow(model: Pick<CityModel, 'metroRect'>): number {
  return model.metroRect ? model.metroRect.z + Math.floor(model.metroRect.s / 2) : Math.floor(GRID / 2);
}

function drawSection(
  ctx: CanvasRenderingContext2D,
  model: CityModel,
  x: number,
  y: number,
  w: number,
  h: number,
  ink: string,
  paper: string
): void {
  const row = sectionRow(model);
  const z = (row + 0.5) * CELL - HALF;
  const cut = model.buildings.filter((b) => b.min[2] <= z + CELL && b.max[2] >= z - CELL);
  const top = Math.max(14, ...cut.map((b) => b.max[1])) + 1;
  const bottom = -3.4;
  const k = Math.min(w / (HALF * 2), h / (top - bottom));
  const x0 = x + (w - HALF * 2 * k) / 2;
  const px = (v: number): number => x0 + (v + HALF) * k;
  const py = (v: number): number => y + h - (v - bottom) * k;

  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  for (const b of cut) {
    const through = b.min[2] <= z && b.max[2] >= z;
    const bx = px(b.min[0]);
    const by = py(b.max[1]);
    const bw = (b.max[0] - b.min[0]) * k;
    const bh = (b.max[1] - b.baseY) * k;
    ctx.globalAlpha = through ? 0.16 : 0.05;
    ctx.fillStyle = ink;
    // Prolongé jusqu'en bas : le terrain, dessiné ensuite, recouvre le pied.
    ctx.fillRect(bx, by, bw, y + h - by);
    ctx.globalAlpha = through ? 1 : 0.35;
    ctx.strokeRect(bx, by, bw, y + h - by);
    if (through) {
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2;
      for (let f = 1; f < b.floors; f++) {
        const fy = by + (bh * f) / b.floors;
        ctx.beginPath();
        ctx.moveTo(bx, fy);
        ctx.lineTo(bx + bw, fy);
        ctx.stroke();
      }
      ctx.lineWidth = 4;
    }
  }
  ctx.globalAlpha = 1;

  const pit = model.metroRect;
  if (pit) {
    const top = (model.heights[row * GRID + Math.max(0, pit.x - 1)] + 1) * STEP;
    ctx.fillStyle = paper;
    ctx.fillRect(px(pit.x * CELL - HALF), py(top), pit.s * CELL * k, y + h - py(top));
  }
  for (let ix = 0; ix < GRID; ix++) {
    const lvl = model.heights[row * GRID + ix];
    const left = px(ix * CELL - HALF);
    const cw = CELL * k + 1;
    if (pit && ix >= pit.x && ix < pit.x + pit.s) continue;
    ctx.fillStyle = ink;
    const gy = py((lvl + 1) * STEP);
    ctx.fillRect(left, gy, cw, y + h - gy);
    if (lvl < WATER_LEVEL) {
      ctx.fillStyle = '#5a8aa0';
      const wy = py(WATER_LEVEL * STEP - 0.28);
      ctx.fillRect(left, Math.min(wy, gy - 12), cw, 12);
    }
  }
  if (pit) {
    const left = px(pit.x * CELL - HALF);
    const pw = pit.s * CELL * k;
    ctx.fillStyle = ink;
    ctx.fillRect(left, y + h - 10, pw, 10);
    ctx.fillStyle = '#7a6cff';
    for (let l = 1; l <= Math.max(1, model.metroLevels); l++) {
      ctx.fillRect(left, py(STEP - l * 1.5), pw, 12);
      ctx.fillRect(left + pw * 0.2, py(STEP - l * 1.5) - 0.7 * k, pw * 0.5, 0.6 * k);
    }
  }
}

export function drawPoster(
  view: CanvasImageSource,
  model: CityModel,
  txt: PosterText,
  look: { night: boolean; ink: boolean }
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = POSTER_W;
  c.height = POSTER_H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas 2d');
  const paper = look.night ? '#141416' : '#eae8e4';
  const ink = look.night ? '#e6e3dc' : '#1a1a1c';
  const accent = '#ff4300';
  const font = (weight: number, size: number): string =>
    `${weight} ${size}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const text = (s: string, x: number, y: number, weight: number, size: number, maxW?: number): void => {
    ctx.font = font(weight, size);
    ctx.fillText(s, x, y, maxW);
  };

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accent;
  ctx.fillRect(M, M, 26, 262);
  ctx.fillStyle = ink;
  text(txt.brand, M + 74, M + 46, 600, 46);
  if (txt.mapCredit) {
    ctx.textAlign = 'right';
    text(txt.mapCredit, POSTER_W - M, M + 46, 500, 35, VIEW_W * 0.7);
    ctx.textAlign = 'left';
  }
  text(txt.name, M + 70, M + 186, 700, 152, VIEW_W - 80);
  text(`${txt.seed}   ·   ${txt.meta}`, M + 74, M + 258, 500, 46, VIEW_W - 80);

  const vy = M + 330;
  ctx.drawImage(view, M, vy, VIEW_W, VIEW_H);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.strokeRect(M, vy, VIEW_W, VIEW_H);

  const heading = (s: string, x: number, y: number, w: number): void => {
    ctx.fillStyle = ink;
    text(s, x, y, 600, 42, w);
    ctx.fillRect(x, y + 20, w, 4);
  };

  const by = vy + VIEW_H + 100;
  const planS = 1540;
  heading(txt.plan, M, by, planS);
  const map = document.createElement('canvas');
  map.width = map.height = GRID * 24;
  // Rendu processeur : un canvas accéléré peut revenir vide quand la mémoire vidéo manque.
  map.getContext('2d', { willReadFrequently: true });
  paintMinimap(map, model, look.ink, look.night);
  ctx.drawImage(map, M, by + 60, planS, planS);
  ctx.strokeRect(M, by + 60, planS, planS);
  ctx.textAlign = 'center';
  for (const d of model.districts) {
    const x = M + ((d.x + HALF) / (HALF * 2)) * planS;
    const y = by + 60 + ((d.z + HALF) / (HALF * 2)) * planS - 34;
    ctx.font = font(700, 40);
    const tw = ctx.measureText(d.title).width + 28;
    ctx.fillStyle = paper;
    ctx.fillRect(x - tw / 2, y - 42, tw, 56);
    ctx.fillStyle = ink;
    ctx.fillText(d.title, x, y);
  }
  ctx.textAlign = 'left';

  const rx = M + planS + 120;
  const rw = POSTER_W - M - rx;
  heading(txt.section, rx, by, rw);
  drawSection(ctx, model, rx, by + 70, rw, 720, ink, paper);

  const ly = by + 930;
  const half = (rw - 80) / 2;
  heading(txt.legend, rx, ly, half);
  const road = look.ink ? '#2a2a2c' : '#c4b9a4';
  const keys: Array<[string, string]> = [
    [look.ink ? '#9aa3ad' : '#5a8aa0', txt.items.water],
    [road, txt.items.road]
  ];
  if (model.train) keys.push(['#e24a2e', txt.items.rail], ['#ffc233', txt.items.train]);
  if (model.metroRect) keys.push(['#7a6cff', txt.items.metro]);
  keys.forEach(([color, label], i) => {
    const y = ly + 92 + i * 84;
    ctx.fillStyle = color;
    ctx.fillRect(rx, y - 36, 44, 44);
    ctx.fillStyle = ink;
    text(label, rx + 74, y, 500, 42, half - 74);
  });

  const fx = rx + half + 80;
  heading(txt.figures, fx, ly, half);
  const tallest = model.buildings.reduce((m, b) => Math.max(m, b.max[1] - b.baseY), 0);
  const rows: Array<[string, string]> = [
    [txt.stats.buildings, String(model.buildings.length)],
    [txt.stats.tallest, `${toMeters(tallest)} m`],
    [txt.stats.districts, String(model.districts.length)],
    [txt.stats.bridges, String(model.bridges)],
    [txt.stats.markets, String(model.markets)]
  ];
  if (model.metroRect) rows.push([txt.stats.metro, String(model.metroLevels)]);
  rows.forEach(([label, value], i) => {
    const y = ly + 92 + i * 84;
    ctx.fillStyle = ink;
    text(label, fx, y, 500, 42, half - 200);
    ctx.textAlign = 'right';
    text(value, fx + half, y, 700, 42);
    ctx.textAlign = 'left';
  });
  return c;
}
