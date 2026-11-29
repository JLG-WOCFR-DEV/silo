// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { applyUrlState, syncUrl } from './url';
import { defaultState } from '../core/state';

function setUrl(search: string): void {
  const clean = search.startsWith('/') ? search.slice(1) : search;
  history.replaceState(null, '', `http://localhost:3000/${clean}`);
}

beforeEach(() => setUrl('/'));

describe('applyUrlState', () => {
  it('applies valid params onto defaults', () => {
    setUrl('?seed=AB12CD34&sky=night&paper=0&palette=alum&density=many');
    const s = defaultState();
    applyUrlState(s);
    expect(s.seed).toBe('AB12CD34');
    expect(s.sky).toBe('night');
    expect(s.paper).toBe(false);
    expect(s.palette).toBe('alum');
  });

  it('accepts the blade palette and neon flag', () => {
    setUrl('?seed=NEONCITY&palette=blade&neon=0&sky=night');
    const s = defaultState();
    applyUrlState(s);
    expect(s.palette).toBe('blade');
    expect(s.neon).toBe(false);
    expect(s.sky).toBe('night');
  });

  it('parses cloud numeric params and clamps them', () => {
    setUrl('?cloudSpread=0.25&cloudDensity=9&cloudSpeed=-1');
    const s = defaultState();
    applyUrlState(s);
    expect(s.cloudSpread).toBe(0.25);
    expect(s.cloudDensity).toBe(1.2);
    expect(s.cloudSpeed).toBe(0);
  });

  it('parses season, look, hour and clock sky', () => {
    setUrl('?season=winter&look=tyrell&hour=21.5&sky=clock');
    const s = defaultState();
    applyUrlState(s);
    expect(s.season).toBe('winter');
    expect(s.look).toBe('tyrell');
    expect(s.hour).toBe(21.5);
    expect(s.sky).toBe('clock');
  });

  it('parses print grades and ignores unknown ones', () => {
    setUrl('?print=heat');
    const s = defaultState();
    applyUrlState(s);
    expect(s.print).toBe('heat');
    setUrl('?print=sepia');
    const b = defaultState();
    applyUrlState(b);
    expect(b.print).toBe('off');
  });

  it('parses print mix/scale/contrast/grain and clamps them', () => {
    setUrl('?printMix=0.35&printScale=9&printContrast=0.1&printGrain=-1');
    const s = defaultState();
    applyUrlState(s);
    expect(s.printMix).toBe(0.35);
    expect(s.printScale).toBe(2.5);
    expect(s.printContrast).toBe(0.35);
    expect(s.printGrain).toBe(0);
  });

  it('ignores invalid or unknown values', () => {
    setUrl('?seed=%0Abad&sky=noon&density=huge&life=yes');
    const s = defaultState();
    applyUrlState(s);
    expect(s.sky).toBe('day');
    expect(s.density).toBe('moderate');
    expect(s.life).toBe(true);
  });

  it('parses boolean forms 1/0 and true/false', () => {
    setUrl('?metro=0&traffic=false&greenery=true');
    const s = defaultState();
    applyUrlState(s);
    expect(s.metro).toBe(false);
    expect(s.traffic).toBe(false);
    expect(s.greenery).toBe(true);
  });
});

describe('syncUrl', () => {
  it('restaure le rendu des surfaces et la mise au point de la maquette', () => {
    const a = { ...defaultState(), miniature: true, miniatureFocus: 0.7, wetSurfaces: false, interiors: false };
    syncUrl(a);
    const b = defaultState();
    applyUrlState(b);
    expect(b).toEqual(a);
  });

  it('restaure l’axe, la position et le côté d’une coupe partagée', () => {
    const a = { ...defaultState(), section: 'cut-z' as const, sectionOffset: -9.2, sectionFlip: true };
    syncUrl(a);
    const b = defaultState();
    applyUrlState(b);
    expect([b.section, b.sectionOffset, b.sectionFlip]).toEqual(['cut-z', -9.2, true]);
  });

  it('always keeps seed, omits defaults, preserves foreign params', () => {
    setUrl('/?debug&still');
    const s = defaultState();
    s.seed = 'ZZ99YY88';
    s.wireframe = 'edges';
    syncUrl(s);
    const q = new URLSearchParams(location.search);
    expect(q.get('seed')).toBe('ZZ99YY88');
    expect(q.get('wireframe')).toBe('edges');
    expect(q.has('debug')).toBe(true);
    expect(q.has('still')).toBe(false);
    expect(q.has('sky')).toBe(false);
    expect(q.has('paper')).toBe(false);
  });

  it('persists language when not the english default', () => {
    setUrl('/');
    const s = defaultState();
    s.seed = 'LANGSEED';
    s.lang = 'fr';
    syncUrl(s);
    const q = new URLSearchParams(location.search);
    expect(q.get('lang')).toBe('fr');

    const b = defaultState();
    applyUrlState(b);
    expect(b.lang).toBe('fr');
  });

  it('round-trips through applyUrlState', () => {
    setUrl('/');
    const a = defaultState();
    a.seed = 'ROUNDTRP';
    a.terrain = 'basin';
    a.lights = false;
    a.orbitSpeed = 'brisk';
    syncUrl(a);

    const b = defaultState();
    applyUrlState(b);
    for (const key of ['seed', 'terrain', 'lights', 'orbitSpeed', 'style', 'palette', 'hour', 'season', 'look', 'print'] as const) {
      expect(b[key]).toBe(a[key]);
    }
  });
});

describe('partage', () => {
  it('garde les réglages modifiés après un look (Tyrell sans filtre, été)', async () => {
    const { applyBootState } = await import('./url');
    const { applyLook } = await import('./looks');
    setUrl('/');
    const a = defaultState();
    a.seed = 'TYRELL01';
    applyLook(a, 'tyrell');
    a.print = 'off';
    a.season = 'summer';
    syncUrl(a);
    const q = new URLSearchParams(location.search);
    expect(q.get('print')).toBe('off');
    expect(q.get('season')).toBe('summer');
    expect(q.has('palette')).toBe(false);
    expect(q.has('neon')).toBe(false);

    const b = defaultState();
    applyBootState(b);
    for (const key of Object.keys(a) as Array<keyof typeof a>) expect(b[key]).toEqual(a[key]);
  });

  it('écrit le ciel de jour choisi avec la palette blade', async () => {
    const { applyBootState } = await import('./url');
    setUrl('/');
    const a = defaultState();
    a.seed = 'BLADEDAY';
    a.palette = 'blade';
    a.sky = 'day';
    syncUrl(a);
    const b = defaultState();
    applyBootState(b);
    expect(b.sky).toBe('day');
  });

  it('accepte une graine avec espaces et accents', async () => {
    const { normalizeSeed } = await import('./url');
    setUrl('/');
    const a = defaultState();
    a.seed = 'Paris 2026 été';
    syncUrl(a);
    const b = defaultState();
    applyUrlState(b);
    expect(b.seed).toBe('Paris 2026 été');
    expect(normalizeSeed('  x  ')).toBe('x');
    expect(normalizeSeed('a'.repeat(41))).toBeNull();
    expect(normalizeSeed('a\nb')).toBeNull();
  });

  it('reconnaît un lien ou une requête collée', async () => {
    const { parseShareInput } = await import('./url');
    expect(parseShareInput('https://x.y/?seed=AB&look=ink')).toBe('?seed=AB&look=ink');
    expect(parseShareInput('?seed=Paris+2026')).toBe('?seed=Paris+2026');
    expect(parseShareInput('Paris 2026')).toBeNull();
  });
});

describe('cadrage et variante', () => {
  it('fait l’aller-retour du cadrage dans le lien', async () => {
    const { shareLink, parseCam, readCam, dropCam } = await import('./url');
    setUrl('/?seed=CAM1');
    const cam = { az: -135.25, el: 35.26, zoom: 2.4, x: 10.5, y: 6, z: -3 };
    const link = shareLink(cam);
    expect(parseCam(new URL(link).searchParams.get('cam'))).toEqual(cam);
    setUrl(`/${new URL(link).search}`);
    expect(readCam()).toEqual(cam);
    dropCam();
    expect(readCam()).toBeNull();
    expect(new URLSearchParams(location.search).get('seed')).toBe('CAM1');
  });

  it('refuse un cadrage invalide', async () => {
    const { parseCam } = await import('./url');
    for (const bad of [null, '', '1_2_3', 'a_b_c_d_e_f', '1_2_3_4_5_', '1_2_3_4_5_Infinity']) {
      expect(parseCam(bad)).toBeNull();
    }
    expect(parseCam('0_20_999_0_0_0')?.zoom).toBe(6);
  });

  it('conserve variante et événement', () => {
    setUrl('/');
    const a = defaultState();
    a.variant = 7;
    a.event = 'flood';
    syncUrl(a);
    const b = defaultState();
    applyUrlState(b);
    expect([b.variant, b.event]).toEqual([7, 'flood']);
  });

  it('conserve topologie et retouches de sculpture', () => {
    setUrl('/');
    const a = defaultState();
    a.topology = 'arcology';
    a.edits = 'r.10.12.1~t.4.5.+2';
    syncUrl(a);
    const q = new URLSearchParams(location.search);
    expect(q.get('topology')).toBe('arcology');
    expect(q.get('edits')).toBe('t.4.5.+2~r.10.12.1');
    const b = defaultState();
    applyUrlState(b);
    expect(b.topology).toBe('arcology');
    expect(b.edits).toBe('t.4.5.+2~r.10.12.1');
  });
});

describe('chronologie dans le lien', () => {
  it('lit, borne et réécrit l’année', () => {
    for (const [raw, want] of [['1937', 1937], ['12', 1850], ['9999', 2150], ['0', 0], ['-3', 0], ['abc', 0]] as const) {
      setUrl(`?seed=ERA1&era=${raw}`);
      const s = defaultState();
      applyUrlState(s);
      expect(s.era).toBe(want);
    }
    setUrl('/');
    const s = { ...defaultState(), seed: 'ERA1', era: 1962 };
    syncUrl(s);
    expect(new URLSearchParams(location.search).get('era')).toBe('1962');
    syncUrl({ ...s, era: 0 });
    expect(new URLSearchParams(location.search).has('era')).toBe(false);
  });
});

describe('parcours de caméra', () => {
  it('restaure les trois cadrages et traverse le méridien par le chemin court', async () => {
    const { decodeCameraPath, sampleCameraPath } = await import('./url');
    const raw = '12~170_30_1_0_4_0~-170_40_2_2_6_4~0_45_1_0_4_0';
    const state = defaultState();
    state.cameraPath = raw;
    syncUrl(state);
    const restored = defaultState();
    applyUrlState(restored);
    expect(restored.cameraPath).toBe(raw);
    const path = decodeCameraPath(restored.cameraPath);
    expect(sampleCameraPath(path, 3)?.az).toBe(180);
    expect(sampleCameraPath(path, 6)).toEqual(path.views[1]);
    expect(sampleCameraPath(path, 20)).toEqual(path.views[2]);
    expect(decodeCameraPath('2~broken').views).toEqual([]);
  });
});
