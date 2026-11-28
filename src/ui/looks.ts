/** Presets d'ambiance : enchaînent palette, ciel, filaire, néon, grade PRINT. */
import type { AppState } from '../core/state';
import type { LookId, PrintMode } from '../types';

export type { LookId };

/** Grade affiche, sans toucher à la lumière studio. */
function poster(state: AppState, mode: PrintMode): void {
  state.print = mode;
  state.printMix = 1;
  state.printScale = 1;
  state.printContrast = 1;
  state.printGrain = 0.5;
}

export function applyLook(state: AppState, id: LookId): { regen: boolean } {
  state.look = id;
  switch (id) {
    case 'none':
      return { regen: false };
    case 'tyrell':
      state.palette = 'blade';
      state.sky = 'clock';
      state.hour = 21;
      state.season = 'winter';
      state.wireframe = 'off';
      state.neon = true;
      state.rain = true;
      state.paper = false;
      state.shell = false;
      state.lights = true;
      state.clouds = true;
      poster(state, 'crt');
      return { regen: false };
    case 'ink':
      state.palette = 'signal';
      state.sky = 'day';
      state.hour = 14;
      state.season = 'summer';
      state.wireframe = 'ink';
      state.neon = false;
      state.rain = false;
      state.paper = true;
      state.shell = false;
      state.lights = true;
      poster(state, 'ink');
      return { regen: false };
    case 'silo':
      state.palette = 'graphite';
      state.sky = 'night';
      state.hour = 22;
      state.season = 'winter';
      state.wireframe = 'off';
      state.neon = false;
      state.paper = false;
      state.shell = true;
      state.rain = false;
      state.lights = true;
      poster(state, 'off');
      return { regen: false };
    case 'industry':
      state.palette = 'alum';
      state.terrain = 'basin';
      state.sector = 'industry';
      state.sky = 'clock';
      state.hour = 19.5;
      state.season = 'autumn';
      state.wireframe = 'off';
      state.smoke = true;
      state.neon = true;
      state.rain = true;
      state.paper = false;
      state.shell = false;
      state.rivers = true;
      poster(state, 'heat');
      return { regen: true };
  }
}
