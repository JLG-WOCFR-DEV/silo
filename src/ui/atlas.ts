/** Atlas personnel : villes sauvegardées dans le navigateur (localStorage). */
import { parseShareInput } from './url';

export interface AtlasEntry {
  id: string;
  name: string;
  seed: string;
  query: string;
  thumb: string;
  date: number;
}

const KEY = 'silo.atlas.v1';
export const ATLAS_MAX = 60;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Le stockage peut être bloqué (navigation privée, cadre restreint). */
function localStore(): Store | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function isEntry(v: unknown): v is AtlasEntry {
  const e = v as AtlasEntry;
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof e.id === 'string' &&
    typeof e.name === 'string' &&
    typeof e.seed === 'string' &&
    typeof e.query === 'string' &&
    parseShareInput(e.query) !== null &&
    typeof e.thumb === 'string' &&
    e.thumb.startsWith('data:image/') &&
    typeof e.date === 'number'
  );
}

export function loadAtlas(store: Store | null = localStore()): AtlasEntry[] {
  try {
    const raw: unknown = JSON.parse(store?.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter(isEntry) : [];
  } catch {
    return [];
  }
}

/** false si le stockage est plein, bloqué, ou l'atlas complet : rien n'est alors perdu. */
export function addToAtlas(entry: AtlasEntry, store: Store | null = localStore()): boolean {
  const list = loadAtlas(store);
  if (list.length >= ATLAS_MAX) return false;
  return write([entry, ...list], store);
}

export function removeFromAtlas(id: string, store: Store | null = localStore()): boolean {
  return write(loadAtlas(store).filter((e) => e.id !== id), store);
}

function write(list: AtlasEntry[], store: Store | null): boolean {
  if (!store) return false;
  try {
    store.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function renderAtlas(
  root: HTMLElement,
  copy: { title: string; empty: string; remove: string; close: string },
  open: (query: string) => void,
  close: () => void
): void {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = text;
    return n;
  };
  const entries = loadAtlas();
  const head = el('header', 'atlas-head');
  head.append(el('h2', '', `${copy.title} · ${entries.length}`));
  const x = el('button', 'x', '×');
  x.type = 'button';
  x.setAttribute('aria-label', copy.close);
  x.addEventListener('click', close);
  head.append(x);
  const grid = el('div', 'atlas-grid');
  if (entries.length === 0) grid.append(el('p', 'atlas-empty', copy.empty));
  for (const e of entries) {
    const card = el('div', 'atlas-card');
    const go = el('button', 'atlas-open');
    go.type = 'button';
    const img = el('img', '');
    img.src = e.thumb;
    img.alt = '';
    go.append(img, el('b', '', e.name), el('span', '', `${e.seed} · ${new Date(e.date).toLocaleDateString()}`));
    go.addEventListener('click', () => open(e.query));
    const del = el('button', 'x', '×');
    del.type = 'button';
    del.title = copy.remove;
    del.setAttribute('aria-label', `${copy.remove} ${e.name}`);
    del.addEventListener('click', () => {
      removeFromAtlas(e.id);
      renderAtlas(root, copy, open, close);
    });
    card.append(go, del);
    grid.append(card);
  }
  root.replaceChildren(head, grid);
}
