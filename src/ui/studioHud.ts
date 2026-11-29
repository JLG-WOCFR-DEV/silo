import { OptionController, type Controller, type GUI } from 'lil-gui';
import type { AppState } from '../core/state';
import { PALETTES } from '../render/palettes';
import { commandPalette, type Command, type parseIntent } from './commandPalette';

type Comparison = { a: string; b: string; first: number; second: number };
let selected = -1;

export function studioHud(root: HTMLElement, gui: GUI, groups: GUI[][], state: AppState,
  signal: AbortSignal, compare: () => Promise<Comparison | null>, commands: Command[]) {
  const fr = state.lang === 'fr';
  const names = fr ? ['Explorer', 'Composer', 'Temps', 'Caméra', 'Tirages'] :
    ['Explore', 'Compose', 'Time', 'Camera', 'Prints'];
  const bar = document.createElement('nav');
  bar.className = 'studio-bar';
  bar.setAttribute('aria-label', 'Studio');
  const panel = gui.domElement;
  panel.id = 'studio-panel';
  function show(index: number) {
    selected = index;
    panel.hidden = index < 0;
    groups.forEach((folders, i) => {
      tabs[i].setAttribute('aria-expanded', String(index === i));
      for (const folder of folders) folder.domElement.hidden = index !== i;
    });
  }
  const tabs = names.map((name, i) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.setAttribute('aria-controls', panel.id);
    button.onclick = () => show(selected === i ? -1 : i);
    bar.append(button);
    return button;
  });
  root.append(bar);
  const controllers = gui.controllersRecursive();
  const swatches: Array<() => void> = [];
  for (const c of controllers) {
    const enabled = () => !c._disabled;
    const label = c._name;
    if (c instanceof OptionController) {
      const visual = ['palette', 'look', 'topology'].includes(c.property);
      const cards = document.createElement('div');
      if (visual) {
        cards.className = 'studio-cards';
        c.domElement.after(cards);
      }
      c._values.forEach((value, i) => {
        if (value === '') return;
        const run = () => { c.setValue(value); refresh(); };
        commands.push({ label: label + ' · ' + c._names[i], run, enabled });
        if (!visual) return;
        const button = document.createElement('button');
        const chip = document.createElement('i');
        chip.dataset.preview = String(value);
        if (c.property === 'palette') {
          const p = PALETTES[value as keyof typeof PALETTES];
          chip.style.background = 'linear-gradient(110deg,' + p.primary + ' 42%,' + p.secondary + ' 42% 72%,' + p.accent + ' 72%)';
        }
        button.append(chip, String(c._names[i]));
        button.onclick = run;
        swatches.push(() => button.setAttribute('aria-pressed', String(c.getValue() === value)));
        cards.append(button);
      });
    } else {
      commands.push({ label, enabled, run: () => {
        const button = c.domElement.querySelector('button');
        if (button) button.click();
        else if (typeof c.getValue() === 'boolean') c.setValue(!c.getValue());
        else {
          show(groups.findIndex(group => group.includes(c.parent)));
          c.parent.open();
          c.domElement.querySelector('input')?.focus();
        }
      } });
    }
  }
  function refresh() { swatches.forEach(update => update()); }
  gui.onChange(refresh);
  refresh();
  const byKey = new Map<string, Controller>(controllers.map(c => [c.property, c]));
  const apply = (patch: ReturnType<typeof parseIntent>) => {
    for (const [key, value] of Object.entries(patch)) byKey.get(key)?.setValue(value);
    refresh();
  };

  const comparison = document.createElement('dialog');
  comparison.className = 'studio-compare';
  const compareLabel = fr ? 'Comparer A ↔ B' : 'Compare A ↔ B';
  comparison.setAttribute('aria-label', compareLabel);
  let comparisonRun = 0;
  async function compareVariants() {
    const run = ++comparisonRun;
    comparison.textContent = fr ? 'Calcul de la variante…' : 'Drawing variant…';
    comparison.showModal();
    let failed = false;
    const pair = await compare().catch(() => { failed = true; return null; });
    if (run !== comparisonRun || !comparison.open || signal.aborted) return;
    comparison.replaceChildren();
    const close = document.createElement('button');
    close.textContent = fr ? 'Fermer' : 'Close';
    close.onclick = () => comparison.close();
    if (pair) {
      const frame = document.createElement('div');
      frame.className = 'comparison-frame';
      const left = new Image(), right = new Image();
      left.src = pair.a; right.src = pair.b;
      left.alt = 'A · ' + pair.first; right.alt = 'B · ' + pair.second;
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.setAttribute('aria-label', compareLabel);
      slider.value = '50';
      const update = () => frame.style.setProperty('--split', slider.value + '%');
      slider.oninput = update;
      function drag(e: PointerEvent) {
        const bounds = frame.getBoundingClientRect();
        slider.value = String(100 * (e.clientX - bounds.left) / bounds.width);
        update();
      }
      frame.onpointerdown = e => { frame.setPointerCapture(e.pointerId); drag(e); };
      frame.onpointermove = e => { if (frame.hasPointerCapture(e.pointerId)) drag(e); };
      update();
      frame.append(right, left);
      const caption = document.createElement('strong');
      caption.textContent = 'A · ' + pair.first + '　↔　B · ' + pair.second;
      comparison.append(frame, caption, slider);
    } else if (failed) comparison.append(fr ? 'Échec de la capture.' : 'Capture failed.');
    else comparison.append(fr ? 'Disponible en vue orbitale après le dessin.' : 'Available in orbit view once drawing finishes.');
    comparison.append(close);
    close.focus();
  }
  const compareBtn = document.createElement('button');
  compareBtn.textContent = compareLabel;
  compareBtn.className = 'studio-action';
  compareBtn.onclick = compareVariants;
  groups[1][0].domElement.prepend(compareBtn);
  root.append(comparison);
  comparison.onkeydown = e => e.stopPropagation();
  commands.push({ label: compareLabel, run: compareVariants });
  const openSearch = commandPalette(root, fr, commands, apply);
  const key = document.createElement('button');
  key.textContent = '⌘K';
  key.setAttribute('aria-label', fr ? 'Commandes' : 'Commands');
  key.onclick = openSearch;
  bar.append(key);
  window.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      openSearch();
    }
  }, { signal });
  show(selected);
  return refresh;
}
