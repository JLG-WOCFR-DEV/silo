import { describe, expect, it } from 'vitest';
import { addToAtlas, ATLAS_MAX, loadAtlas, removeFromAtlas } from './atlas';

function fake(initial: string | null = null) {
  let v = initial;
  return { getItem: () => v, setItem: (_k: string, s: string) => void (v = s) };
}
const entry = (id: string) => ({
  id, name: 'A', seed: 'S', query: '?seed=S', thumb: 'data:image/jpeg;base64,x', date: 1
});

describe('atlas', () => {
  it('ajoute, relit et retire', () => {
    const s = fake();
    expect(addToAtlas(entry('1'), s)).toBe(true);
    expect(addToAtlas(entry('2'), s)).toBe(true);
    expect(loadAtlas(s).map((e) => e.id)).toEqual(['2', '1']);
    removeFromAtlas('2', s);
    expect(loadAtlas(s).map((e) => e.id)).toEqual(['1']);
  });

  it('survit à un stockage corrompu, plein ou saturé', () => {
    expect(loadAtlas(fake('{oops'))).toEqual([]);
    expect(loadAtlas(fake('[{"id":1},null]'))).toEqual([]);
    const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    expect(addToAtlas(entry('1'), full)).toBe(false);
    const s = fake(JSON.stringify(Array.from({ length: ATLAS_MAX }, (_, i) => entry(String(i)))));
    expect(addToAtlas(entry('x'), s)).toBe(false);
    expect(loadAtlas(s).length).toBe(ATLAS_MAX);
  });
});
