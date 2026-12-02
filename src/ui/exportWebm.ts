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

let recording = false;

export function recordWebm(
  source: HTMLCanvasElement,
  seconds = 8,
  overlay?: FrameOverlay,
  name = `silo-${Date.now()}`,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    if (recording) {
      reject(new Error('A WebM recording is already in progress'));
      return;
    }
    const mime = typeof MediaRecorder !== 'undefined'
      ? MIME_CANDIDATES.find((candidate) => MediaRecorder.isTypeSupported(candidate))
      : undefined;
    if (!mime) {
      reject(new Error('MediaRecorder/webm unsupported'));
      return;
    }

    recording = true;
    const chunks: Blob[] = [];
    let stream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame: number | undefined;
    let settled = false;

    const cleanup = (): void => {
      settled = true;
      signal?.removeEventListener('abort', abort);
      if (timer !== undefined) clearTimeout(timer);
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // Les pistes sont arrêtées même si le recorder ne peut plus être arrêté.
          }
        }
      }
      stream?.getTracks().forEach((track) => track.stop());
      recording = false;
    };

    const fail = (error: unknown): void => {
      if (settled) return;
      cleanup();
      reject(error);
    };

    const abort = (): void => fail(signal?.reason);
    signal?.addEventListener('abort', abort, { once: true });

    try {
      let canvas = source;
      if (overlay) {
        const copy = document.createElement('canvas');
        const ctx = copy.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable');

        // La copie passe après le rendu de la même image, tant que le tampon WebGL est lisible.
        const draw = (): void => {
          try {
            if (copy.width !== source.width || copy.height !== source.height) {
              copy.width = source.width;
              copy.height = source.height;
            }
            ctx.drawImage(source, 0, 0);
            overlay(ctx, copy.width, copy.height);
            if (!settled) frame = requestAnimationFrame(draw);
          } catch (error) {
            fail(error);
          }
        };
        draw();
        if (settled) return;
        canvas = copy;
      }

      stream = canvas.captureStream(30);
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12_000_000 });
      const rec = recorder;
      rec.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      rec.onerror = (event) => {
        fail('error' in event ? event.error : new Error('WebM recorder error'));
      };
      rec.onstop = () => {
        if (settled) return;
        if (!chunks.length) {
          fail(new Error('WebM recorder produced no data'));
          return;
        }
        cleanup();
        const blob = new Blob(chunks, { type: mime });
        download(blob, `${name}.webm`).then(resolve, reject);
      };
      rec.start();
      if (settled) return;
      timer = setTimeout(() => {
        try {
          if (rec.state !== 'inactive') rec.stop();
        } catch (error) {
          fail(error);
        }
      }, seconds * 1000);
    } catch (error) {
      fail(error);
    }
  });
}
