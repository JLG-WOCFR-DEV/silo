import type { AppState } from '../core/state';

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

type Intent = Partial<Pick<AppState, 'topology' | 'sky' | 'rain' | 'palette' | 'print'>>;
export function parseIntent(text: string): Intent {
  const phrase = normalize(text);
  const patch: Intent = {};
  if (/\b(arcologie|arcology)\b/.test(phrase)) patch.topology = 'arcology';
  else if (/\b(archipel|archipelago)\b/.test(phrase)) patch.topology = 'archipelago';
  else if (/\b(radial|radiale|citadelle|citadel)\b/.test(phrase)) patch.topology = 'radial';
  else if (/\b(grid|grille)\b/.test(phrase)) patch.topology = 'grid';
  if (/\b(nuit|night)\b/.test(phrase)) patch.sky = 'night';
  else if (/\b(jour|day|daylight)\b/.test(phrase)) patch.sky = 'day';
  if (/\b(sans pluie|no rain|without rain|dry|sec)\b/.test(phrase)) patch.rain = false;
  else if (/\b(pluie|pluvieux|rain|rainy)\b/.test(phrase)) patch.rain = true;
  if (/\b(encre|ink)\b/.test(phrase)) patch.print = 'ink';
  if (/\b(rouge|red|orange)\b/.test(phrase)) patch.palette = 'signal';
  else if (/\b(bleu|blue|blueprint)\b/.test(phrase)) patch.palette = 'blueprint';
  else if (/\b(monochrome|mono)\b/.test(phrase)) patch.palette = 'mono';
  return patch;
}

export type Command = { label: string; run(): void; enabled?: () => boolean };

export function commandPalette(root: HTMLElement, fr: boolean, commands: Command[], apply: (intent: Intent) => void) {
  const dialog = document.createElement('dialog');
  dialog.className = 'studio-search';
  const field = document.createElement('input');
  field.type = 'search';
  field.placeholder = fr ? 'Rechercher ou décrire la ville…' : 'Search or describe the city…';
  field.setAttribute('aria-label', field.placeholder);
  dialog.setAttribute('aria-label', fr ? 'Commandes' : 'Commands');
  const results = document.createElement('div');
  function search() {
    const query = normalize(field.value);
    const patch = parseIntent(query);
    const matches = commands.filter(cmd => (!cmd.enabled || cmd.enabled()) &&
      query.split(' ').every(word => normalize(cmd.label).includes(word)));
    if (Object.keys(patch).length) {
      const intent = { label: (fr ? 'Appliquer' : 'Apply') + ' · ' + field.value, run: () => apply(patch) };
      if (matches.length === 0 || query.includes(' ')) matches.unshift(intent);
      else matches.push(intent);
    }
    results.replaceChildren();
    for (const command of matches) {
      const button = document.createElement('button');
      button.textContent = command.label;
      button.onclick = () => { dialog.close(); command.run(); };
      results.append(button);
    }
    if (!matches.length) results.textContent = fr ? 'Aucun résultat' : 'No results';
    results.scrollTop = 0;
  }
  field.oninput = search;
  dialog.onkeydown = e => {
    const buttons = Array.from(results.querySelectorAll('button'));
    if (e.key === 'Enter' && e.target === field) { e.preventDefault(); buttons[0]?.click(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowUp' && index <= 0) field.focus();
      else buttons[Math.min(buttons.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1))]?.focus();
    }
    e.stopPropagation();
  };
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  dialog.append(field, results);
  root.append(dialog);
  return () => { field.value = ''; search(); dialog.showModal(); field.focus(); };
}
