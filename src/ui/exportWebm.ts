import { download } from './download';

/** Enregistrement WebM 8 s via MediaRecorder sur le canvas. */
const MIME_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm'
];

export function webmSupported(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    MIME_CANDIDATES.some((m) => MediaRecorder.isTypeSupported(m))
  );
}

/** Dessin ajouté par-dessus chaque image filmée (ex. l'année de la chronologie). */
export type FrameOverlay = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

/**
 * Recopie le canvas WebGL dans un canvas 2D à chaque image, puis y dessine l'incrustation.
 * La copie passe après le rendu de la même image : le tampon WebGL est encore lisible.
 */
function overlaid(source: HTMLCanvasElement, overlay: FrameOverlay): { canvas: HTMLCanvasElement; stop(): void } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let raf = 0;
  const tick = (): void => {
    raf = requestAnimationFrame(tick);
    if (!ctx) return;
    if (canvas.width !== source.width || canvas.height !== source.height) {
      canvas.width = source.width;
      canvas.height = source.height;
    }
    ctx.drawImage(source, 0, 0);
    overlay(ctx, canvas.width, canvas.height);
  };
  tick();
  return { canvas, stop: () => cancelAnimationFrame(raf) };
}

export function recordWebm(
  source: HTMLCanvasElement,
  seconds = 8,
  overlay?: FrameOverlay,
  name = `silo-${Date.now()}`
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!webmSupported()) {
      reject(new Error('MediaRecorder/webm unsupported'));
      return;
    }
    const mime = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) as string;
    const copy = overlay ? overlaid(source, overlay) : null;
    const canvas = copy?.canvas ?? source;
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      copy?.stop();
      const blob = new Blob(chunks, { type: mime });
      download(blob, `${name}.webm`).then(resolve, reject);
    };
    rec.onerror = () => {
      copy?.stop();
      reject(new Error('recorder error'));
    };
    rec.start();
    setTimeout(() => {
      if (rec.state !== 'inactive') rec.stop();
    }, seconds * 1000);
  });
}
