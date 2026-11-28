/**
 * Où vit la page : web classique / desktop (état dans ?query) ou artefact claude.ai,
 * dont le cadre n'a pas de query et n'accepte qu'un #nom simple (lettres, chiffres, tirets).
 */
interface DownloadsApi {
  save(req: { filename: string; data: Blob }): Promise<unknown>;
}
interface ClaudeHost {
  use(name: 'downloads'): Promise<DownloadsApi | null>;
}

const EMBED = import.meta.env.MODE === 'artifact';
const SHARE_BASE = (import.meta.env.VITE_SHARE_BASE as string | undefined) ?? '';
const PREFIX = 'c-';

export function queryToHash(query: string): string {
  const bytes = new TextEncoder().encode(query.replace(/^\?/, ''));
  return PREFIX + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hashToQuery(hash: string): string | null {
  const m = /^#?c-((?:[0-9a-f]{2})+)$/.exec(hash);
  if (!m) return null;
  const bytes = Uint8Array.from(m[1].match(/../g) ?? [], (h) => parseInt(h, 16));
  try {
    return `?${new TextDecoder('utf-8', { fatal: true }).decode(bytes)}`;
  } catch {
    return null;
  }
}

let embedded = EMBED ? (hashToQuery(location.hash) ?? '') : '';
const written = new Set<string>();

/** Requête courante, avec son « ? » (ou vide). */
export function getQuery(): string {
  return EMBED ? embedded : location.search;
}

/** Remplace la requête sans recharger. */
export function setQuery(query: string): void {
  const q = query.replace(/^\?/, '');
  if (!EMBED) {
    history.replaceState(null, '', `${location.pathname}${q ? `?${q}` : ''}`);
    return;
  }
  const next = q ? `?${q}` : '';
  if (next === embedded) return;
  embedded = next;
  const hash = queryToHash(next);
  written.add(hash);
  try {
    history.replaceState(null, '', `#${hash}`);
  } catch {
    // Cadre trop strict : l'état reste en mémoire, la copie de lien marche toujours.
  }
}

/** Artefact : un autre lien ouvert dans la même page ne change que le #. */
export function onExternalQuery(open: (query: string) => void): void {
  if (!EMBED) return;
  window.addEventListener('hashchange', () => {
    if (written.has(location.hash.slice(1))) return; // notre propre écriture renvoyée par l'hôte
    const q = hashToQuery(location.hash);
    if (q) open(q);
  });
}

/** Adresse partageable pour une requête, ou la requête seule si la page n'a pas d'adresse web. */
export function addressFor(query: string): string {
  if (EMBED) return SHARE_BASE ? `${SHARE_BASE}#${queryToHash(query)}` : query;
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    return `${location.origin}${location.pathname}${query}`;
  }
  return query;
}

/** Téléchargement par l'hôte (artefact) ; null hors artefact. */
export async function hostDownloads(): Promise<DownloadsApi | null> {
  if (!EMBED) return null;
  const claude = (window as unknown as { claude?: ClaudeHost }).claude;
  const api = (await claude?.use('downloads')) ?? null;
  if (!api) throw new Error('downloads unavailable');
  return api;
}
