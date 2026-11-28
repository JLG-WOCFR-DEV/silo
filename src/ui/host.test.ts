import { describe, expect, it } from 'vitest';
import { hashToQuery, queryToHash } from './host';
import { crc32, zipOne } from './zip';

describe('état dans le # (artefact)', () => {
  it('aller-retour, accents compris, en lettres/chiffres/tirets', () => {
    const q = '?seed=%C3%89t%C3%A9 é&cam=45_35_3_10_0_-10';
    const h = queryToHash(q);
    expect(h).toMatch(/^[a-z0-9-]+$/);
    expect(hashToQuery(`#${h}`)).toBe(q);
  });
  it('ignore un # étranger ou abîmé', () => {
    for (const bad of ['', '#', '#foo', '#c-', '#c-abc', '#c-ff']) expect(hashToQuery(bad)).toBeNull();
  });
});

describe('zip', () => {
  it('CRC de référence', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('en-têtes et taille', async () => {
    const z = await zipOne('a.stl', new Blob(['hello']));
    expect(z.size).toBe(30 + 5 + 5 + 46 + 5 + 22);
  });
});
