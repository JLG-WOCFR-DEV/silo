import { hostDownloads } from './host';
import { zipOne } from './zip';

/** Formats refusés par l'hôte claude.ai : livrés dans un ZIP. */
const ZIPPED = /\.(glb|stl)$/;

/** Enregistre un Blob sous un nom de fichier. */
export async function download(blob: Blob, filename: string): Promise<void> {
  const host = await hostDownloads();
  if (host) {
    const zip = ZIPPED.test(filename);
    await host.save({
      filename: zip ? `${filename}.zip` : filename,
      data: zip ? await zipOne(filename, blob) : blob
    });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
