/** Palette de commandes locale : recherche, clavier et interprétation FR/EN sans réseau. */
import type { AppState } from '../core/state';
import type {
  LookId,
  PaletteId,
  PrintMode,
  SkyMode,
  TopologyMode,
  WireframeMode
} from '../types';

export interface StudioCommand {
  id: string;
  label: string;
  group: string;
  keywords?: string;
  aliases?: string[];
  run(): void;
}

export interface IntentPatch {
  topology?: TopologyMode;
  sky?: SkyMode;
  rain?: boolean;
  palette?: PaletteId;
  print?: PrintMode;
  wireframe?: WireframeMode;
  look?: LookId;
  hour?: number;
  neon?: boolean;
  paper?: boolean;
}

export interface IntentResult {
  patch: IntentPatch;
  matched: string[];
  needsRegeneration: boolean;
}

const TOPOLOGIES: Array<[TopologyMode, string[]]> = [
  ['arcology', ['arcologie', 'arcology', 'megastructure', 'megastructure']],
  ['archipelago', ['archipel', 'archipelago', 'islands', 'iles']],
  ['radial', ['radial', 'citadelle', 'citadel', 'circulaire', 'circular']],
  ['grid', ['grille', 'grid', 'orthogonal', 'trame']]
];

const PALETTES: Array<[PaletteId, string[]]> = [
  ['blade', ['tyrell', 'blade', 'neon', 'cyberpunk']],
  ['blueprint', ['blueprint', 'plan bleu', 'blue plan']],
  ['autumn', ['automne', 'autumn', 'oxide', 'oxyde']],
  ['graphite', ['graphite', 'charbon', 'charcoal']],
  ['alum', ['alum', 'aluminium', 'trencadis']],
  ['mono', ['monochrome', 'monochrome', 'mono', 'noir et blanc', 'black and white']],
  ['signal', ['signal', 'orange', 'rouge', 'red ink']]
];

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function includesAny(haystack: string, words: string[]): boolean {
  return words.some((word) => haystack.includes(` ${normalize(word)} `));
}

/** Extrait des réglages explicites d'une phrase. Les mots inconnus sont simplement ignorés. */
export function interpretIntent(input: string): IntentResult {
  const text = ` ${normalize(input)} `;
  const patch: IntentPatch = {};
  const matched: string[] = [];

  for (const [value, words] of TOPOLOGIES) {
    if (includesAny(text, words)) {
      patch.topology = value;
      matched.push(`topology:${value}`);
      break;
    }
  }

  for (const [value, words] of PALETTES) {
    if (includesAny(text, words)) {
      patch.palette = value;
      matched.push(`palette:${value}`);
      break;
    }
  }

  if (includesAny(text, ['sous la pluie', 'pluie', 'rain', 'rainy', 'wet'])) {
    patch.rain = true;
    matched.push('rain:on');
  } else if (includesAny(text, ['sans pluie', 'sec', 'dry', 'clear weather'])) {
    patch.rain = false;
    matched.push('rain:off');
  }

  if (includesAny(text, ['nuit', 'nocturne', 'night', 'nighttime'])) {
    patch.sky = 'night';
    patch.hour = 22;
    matched.push('sky:night');
  } else if (includesAny(text, ['jour', 'day', 'diurne', 'sunny'])) {
    patch.sky = 'day';
    patch.hour = 14;
    matched.push('sky:day');
  } else if (includesAny(text, ['cycle', 'dynamique', 'dynamic sky'])) {
    patch.sky = 'cycle';
    matched.push('sky:cycle');
  }

  if (includesAny(text, ['encre rouge', 'red ink'])) {
    patch.palette = 'signal';
    patch.print = 'ink';
    patch.wireframe = 'ink';
    patch.paper = true;
    matched.push('print:red-ink');
  } else if (includesAny(text, ['encre', 'ink drawing', 'ink'])) {
    patch.print = 'ink';
    patch.wireframe = 'ink';
    patch.paper = true;
    matched.push('print:ink');
  } else if (includesAny(text, ['demi teinte', 'halftone', 'trame imprimee'])) {
    patch.print = 'halftone';
    matched.push('print:halftone');
  } else if (includesAny(text, ['thermique', 'heatmap', 'heat'])) {
    patch.print = 'heat';
    matched.push('print:heat');
  } else if (includesAny(text, ['crt', 'tube cathodique', 'scanlines'])) {
    patch.print = 'crt';
    matched.push('print:crt');
  }

  if (includesAny(text, ['tyrell', 'cyberpunk'])) {
    patch.look = 'tyrell';
    matched.push('look:tyrell');
  } else if (includesAny(text, ['mode silo', 'silo shell', 'coque silo'])) {
    patch.look = 'silo';
    matched.push('look:silo');
  } else if (includesAny(text, ['industriel', 'industrial'])) {
    patch.look = 'industry';
    matched.push('look:industry');
  }

  if (includesAny(text, ['neon', 'hologramme', 'hologram', 'holo'])) {
    patch.neon = true;
    matched.push('neon:on');
  } else if (includesAny(text, ['sans neon', 'no neon'])) {
    patch.neon = false;
    matched.push('neon:off');
  }

  return { patch, matched, needsRegeneration: patch.topology !== undefined };
}

export function applyIntentPatch(state: AppState, result: IntentResult): boolean {
  let changed = false;
  if (result.patch.topology && state.map) {
    state.map = '';
    changed = true;
  }
  for (const [key, value] of Object.entries(result.patch)) {
    if (value !== undefined && state[key as keyof AppState] !== value) {
      (state as unknown as Record<string, unknown>)[key] = value;
      changed = true;
    }
  }
  return changed;
}

export function searchCommands(commands: StudioCommand[], query: string): StudioCommand[] {
  const terms = normalize(query).split(' ').filter(Boolean);
  if (terms.length === 0) return commands.slice(0, 12);
  return commands
    .map((command) => {
      const source = normalize([command.label, command.group, command.keywords, ...(command.aliases ?? [])].join(' '));
      const score = terms.reduce((sum, term) => sum + (source.startsWith(term) ? 3 : source.includes(term) ? 1 : -20), 0);
      return { command, score };
    })
    .filter(({ score }) => score >= terms.length)
    .sort((a, b) => b.score - a.score || a.command.label.localeCompare(b.command.label))
    .map(({ command }) => command)
    .slice(0, 20);
}

interface PaletteOptions {
  lang: 'fr' | 'en';
  commands: StudioCommand[];
  applyIntent(result: IntentResult): void;
}

let paletteAbort: AbortController | null = null;

export function setupCommandPalette(root: HTMLElement, options: PaletteOptions): { open(): void; close(): void } {
  paletteAbort?.abort();
  paletteAbort = new AbortController();
  const signal = paletteAbort.signal;
  const fr = options.lang === 'fr';
  let active = 0;
  let trigger: HTMLElement | null = null;

  root.innerHTML = `
    <div class="command-backdrop" data-close></div>
    <section class="command-card" role="dialog" aria-modal="true" aria-labelledby="command-title">
      <header>
        <label id="command-title" for="command-input">${fr ? 'Commandes et intentions' : 'Commands and intents'}</label>
        <kbd>esc</kbd>
      </header>
      <input id="command-input" name="studio-command" type="search" autocomplete="off" spellcheck="false"
        placeholder="${fr ? 'Ex. arcologie sous la pluie la nuit…' : 'E.g. rainy arcology at night…'}" />
      <div class="command-results" role="listbox" aria-label="${fr ? 'Résultats' : 'Results'}"></div>
      <p class="command-hint">${fr ? 'Entrée applique l’intention ou lance l’action.' : 'Enter applies the intent or runs the action.'}</p>
    </section>`;

  const input = root.querySelector<HTMLInputElement>('#command-input');
  const results = root.querySelector<HTMLElement>('.command-results');
  if (!input || !results) return { open() {}, close() {} };

  const render = (): void => {
    const commands = searchCommands(options.commands, input.value);
    active = Math.min(active, Math.max(0, commands.length - 1));
    results.replaceChildren();
    for (const [index, command] of commands.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.role = 'option';
      button.className = 'command-result';
      button.dataset.command = command.id;
      button.setAttribute('aria-selected', String(index === active));
      button.innerHTML = `<span>${command.label}</span><small>${command.group}</small>`;
      button.addEventListener('click', () => {
        command.run();
        close();
      }, { signal });
      results.append(button);
    }
    if (commands.length === 0) {
      const intent = interpretIntent(input.value);
      const empty = document.createElement('div');
      empty.className = 'command-empty';
      empty.textContent = intent.matched.length
        ? (fr ? 'Entrée pour appliquer cette direction.' : 'Press Enter to apply this direction.')
        : (fr ? 'Précisez une ambiance, une topologie ou une action.' : 'Try a mood, topology, or action.');
      results.append(empty);
    }
  };

  const open = (): void => {
    trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.classList.add('open');
    root.setAttribute('aria-hidden', 'false');
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('command-open');
    active = 0;
    input.value = '';
    render();
    requestAnimationFrame(() => input.focus());
  };

  const close = (): void => {
    if (!root.classList.contains('open')) return;
    root.classList.remove('open');
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('command-open');
    trigger?.focus();
  };

  input.addEventListener('input', () => {
    active = 0;
    render();
  }, { signal });
  input.addEventListener('keydown', (event) => {
    const commands = searchCommands(options.commands, input.value);
    if (event.key === 'ArrowDown' && commands.length) {
      event.preventDefault();
      active = (active + 1) % commands.length;
      render();
    } else if (event.key === 'ArrowUp' && commands.length) {
      event.preventDefault();
      active = (active - 1 + commands.length) % commands.length;
      render();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const query = normalize(input.value);
      const exact = commands.filter((command) =>
        [command.label, ...(command.aliases ?? [])].some((label) => normalize(label) === query)
      );
      const intent = interpretIntent(input.value);
      if (exact.length === 1) exact[0].run();
      else if (intent.matched.length > 0) options.applyIntent(intent);
      else if (commands[active]) commands[active].run();
      else return;
      close();
    } else if (event.key === 'Tab') {
      event.preventDefault();
    }
  }, { signal });
  root.querySelector('[data-close]')?.addEventListener('click', close, { signal });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }, { signal });

  return { open, close };
}
