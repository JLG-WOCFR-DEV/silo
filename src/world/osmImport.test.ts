import { describe, expect, it } from 'vitest';
import { footprintParcels, importedSite, importGeoJSON } from './osmImport';

const ring = (a: number, b: number) => [[a,a],[b,a],[b,b],[a,b],[a,a]];
const features = [
  { properties: { building: 'yes' }, geometry: { type: 'Polygon', coordinates: [ring(0, 1), ring(0.3, 0.7)] } },
  { properties: { highway: 'primary' }, geometry: { type: 'LineString', coordinates: [[0,0.5],[1,0.5]] } },
  { properties: { waterway: 'river' }, geometry: { type: 'MultiLineString', coordinates: [[[0.5,0],[0.5,1]]] } }
].map(f => ({ type: 'Feature', ...f }));

describe('GeoJSON local', () => {
  it('conserve les trous, les priorités et les proportions indépendamment de l’ordre', () => {
    const encode = (values: typeof features) => importGeoJSON(JSON.stringify({type: 'FeatureCollection', features: values}), 44);
    expect(encode(features)).toBe(encode([...features].reverse()));
    const site = importedSite(encode(features), 44);
    expect(site.riverMask[22*44+22]).toBe(1);
    expect(site.roadMask[22*44+5]).toBe(1);
    expect(site.footprints[19*44+19]).toBe(0);
    expect(site.footprints[5*44+5]).toBe(1);
    const cells = footprintParcels(site.footprints,44).flatMap(p => p.cells);
    expect(cells).toHaveLength(site.footprints.reduce((sum,v) => sum+v,0));
    expect(cells.every(({x,z}) => site.footprints[z*44+x])).toBe(true);
  });
  it('rejette les extraits inutilisables et les coordonnées hors WGS84', () => {
    expect(() => importGeoJSON('{}', 64)).toThrow();
    expect(() => importGeoJSON(JSON.stringify({...features[0], geometry: {type:'Polygon', coordinates:[ring(100,200)]}}), 88)).toThrow();
    expect(() => importedSite('bad', 44)).toThrow();
  });
});
