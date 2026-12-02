import { download } from './download';
import type { Lang } from './i18n';

export interface PosterPrint {
  canvas: HTMLCanvasElement;
  filename: string;
}

export async function savePoster({ canvas, filename }: PosterPrint): Promise<void> {
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('poster');
  await download(blob, filename);
}

export function previewPoster(capture: () => PosterPrint, lang: Lang): void {
  const dialog = document.getElementById('poster-preview') as HTMLDialogElement;
  if (dialog.open) return;
  const title = dialog.querySelector('h2') as HTMLElement;
  const close = dialog.querySelector('[data-poster-close]') as HTMLButtonElement;
  const save = dialog.querySelector('[data-poster-save]') as HTMLButtonElement;
  const status = dialog.querySelector('[data-poster-status]') as HTMLElement;
  const sheet = dialog.querySelector('[data-poster-sheet]') as HTMLElement;
  const fr = lang === 'fr';
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let print: PosterPrint | null = null;

  title.textContent = fr ? 'Atelier A3' : 'A3 print studio';
  close.textContent = fr ? 'Fermer' : 'Close';
  save.textContent = fr ? 'Télécharger le PNG' : 'Download PNG';
  save.disabled = true;
  status.textContent = fr ? 'Préparation de la planche…' : 'Preparing the print…';
  dialog.addEventListener('keydown', event => event.stopPropagation(), { signal });
  close.addEventListener('click', () => dialog.close(), { signal });
  dialog.addEventListener('close', () => {
    lifetime.abort();
    sheet.replaceChildren();
    if (print) {
      print.canvas.width = 0;
      print.canvas.height = 0;
    }
  }, { once: true, signal });
  save.addEventListener('click', async () => {
    if (!print || save.disabled) return;
    save.disabled = true;
    try {
      await savePoster(print);
    } catch {
      if (!signal.aborted) status.textContent = fr ? 'Téléchargement impossible.' : 'Download failed.';
    } finally {
      if (!signal.aborted) save.disabled = false;
    }
  }, { signal });
  dialog.showModal();
  // Laisse le navigateur afficher le dialogue avant la capture haute définition.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (signal.aborted || !dialog.open) return;
    try {
      print = capture();
      print.canvas.setAttribute('role', 'img');
      print.canvas.setAttribute('aria-label', fr ? 'Planche avec la vue, le plan et la coupe de la ville' : 'Print with the city view, plan and section');
      sheet.replaceChildren(print.canvas);
      status.textContent = '';
      save.disabled = false;
    } catch {
      status.textContent = fr ? 'Impossible de préparer la planche. Fermez puis réessayez.' : 'Could not prepare the print. Close and try again.';
    }
  }));
}
