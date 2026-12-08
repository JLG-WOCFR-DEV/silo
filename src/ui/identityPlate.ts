/** Cartouche d'identité pour l'export PNG (nom, style, heure, graine). */

export interface IdentityPlate {
  brand: string;
  name: string;
  meta: string;
  mapCredit?: string;
  seed: string;
  night: boolean;
}

export function formatClock(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60) % 60;
  const wrappedH = mm === 60 ? (hh + 1) % 24 : hh;
  const wrappedM = mm === 60 ? 0 : mm;
  return `${String(wrappedH).padStart(2, '0')}:${String(wrappedM).padStart(2, '0')}`;
}

/** Libellé d'un enum i18n (clé affichée, valeur stockée). */
export function mapLabel(map: Record<string, string>, value: string): string {
  const hit = Object.entries(map).find(([, v]) => v === value);
  return hit ? hit[0] : value.toUpperCase();
}

export function plateSlug(name: string, seed: string): string {
  const n = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const s = seed.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
  return `silo-${n || 'city'}-${s || 'seed'}`;
}

/** Dessine le cartouche papier en bas à gauche, à l'échelle de l'export. */
export function drawIdentityPlate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plate: IdentityPlate
): void {
  const s = Math.max(0.7, Math.min(w, h) / 900);
  const pad = 26 * s;
  const boxW = Math.min(w * 0.36, 480 * s);
  const boxH = (plate.mapCredit ? 126 : 112) * s;
  const x = pad;
  const y = h - pad - boxH;
  const paper = plate.night ? '#141416' : '#eae8e4';
  const ink = plate.night ? '#e6e3dc' : '#1a1a1c';

  ctx.save();
  ctx.fillStyle = paper;
  ctx.globalAlpha = 0.92;
  ctx.fillRect(x, y, boxW, boxH);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ff4300';
  ctx.fillRect(x, y, Math.max(3, 4 * s), boxH);
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = Math.max(1, s);
  ctx.strokeRect(x + 0.5, y + 0.5, boxW - 1, boxH - 1);
  ctx.globalAlpha = 1;

  const tx = x + 16 * s;
  ctx.fillStyle = ink;
  ctx.textBaseline = 'top';
  ctx.font = `600 ${Math.round(9 * s)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(plate.brand, tx, y + 12 * s);
  ctx.font = `600 ${Math.round(18 * s)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(plate.name, tx, y + 30 * s);
  ctx.globalAlpha = 0.72;
  ctx.font = `500 ${Math.round(10 * s)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(plate.meta, tx, y + 60 * s);
  ctx.fillText(plate.seed, tx, y + 80 * s);
  if (plate.mapCredit) ctx.fillText(plate.mapCredit, tx, y + 101 * s, boxW - 24 * s);
  ctx.restore();
}
