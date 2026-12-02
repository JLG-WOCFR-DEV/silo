import type { Lang } from './i18n';
import type { CameraPath } from './url';

export function setupPostcardDialog(
  lang: Lang,
  name: string,
  capture: (path: CameraPath, signal: AbortSignal) => Promise<void>,
  signal: AbortSignal
): (path: CameraPath) => Promise<void> {
  const dialog = document.querySelector<HTMLDialogElement>('#postcard-dialog');
  const title = dialog?.querySelector<HTMLElement>('h2');
  const status = dialog?.querySelector<HTMLElement>('[data-postcard-status]');
  const close = dialog?.querySelector<HTMLButtonElement>('[data-postcard-close]');
  if (!dialog || !title || !status || !close) throw new Error('Missing postcard dialog controls');
  const fr = lang === 'fr';
  let recording: AbortController | null = null;

  const cancelOrClose = (): void => {
    if (!recording) {
      dialog.close();
      return;
    }
    if (recording.signal.aborted) return;
    status.textContent = fr ? 'Annulation…' : 'Cancelling…';
    recording.abort();
  };

  dialog.addEventListener('keydown', event => event.stopPropagation(), { signal });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    cancelOrClose();
  }, { signal });
  close.addEventListener('click', cancelOrClose, { signal });
  signal.addEventListener('abort', () => {
    recording?.abort();
    dialog.close();
  }, { once: true });

  return async (path) => {
    if (dialog.open || recording || signal.aborted) return;
    const controller = new AbortController();
    recording = controller;
    title.textContent = name;
    status.textContent = fr ? 'Enregistrement du parcours caméra…' : 'Recording the camera path…';
    close.textContent = fr ? 'Annuler' : 'Cancel';
    try {
      dialog.showModal();
      await capture(path, controller.signal);
      if (!signal.aborted) dialog.close();
    } catch (error) {
      if (signal.aborted) return;
      if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
        dialog.close();
      } else {
        status.textContent = error instanceof DOMException && error.name === 'InvalidStateError' ? error.message
          : fr ? 'Impossible d’exporter la carte postale.' : 'Could not export the video postcard.';
        close.textContent = fr ? 'Fermer' : 'Close';
      }
    } finally {
      recording = null;
    }
  };
}
