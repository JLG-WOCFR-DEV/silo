import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 760, height: 540 } });

function city(page: Page) {
  return page.evaluate(() => {
    const { gridSize, generatedByWorker, mapWater, mapRoads, children } = (window as unknown as {
    __city(): { gridSize: number; generatedByWorker: boolean; mapRoads: number; mapWater: number; children: number }
    }).__city();
    return { gridSize, generatedByWorker, mapWater, mapRoads, children };
  });
}
async function drawn(page: Page) {
  await expect(page.locator('#veil')).toHaveClass(/done/, { timeout: 120_000 });
}

test('large worker grids, local GeoJSON and shared map round trip', async ({ page }) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', err => { errors.push(err.message); });
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto('/?seed=SCALE7&debug&lang=fr&density=minimal&detail=minimal&gridSize=64&wireframe=off&clouds=0&rain=0&smoke=0&neon=0&rotation=stopped');
  await drawn(page);
  expect(await city(page)).toMatchObject({ gridSize: 64, generatedByWorker: true });
  await page.locator('[data-tab="explore"]').click();
  await page.locator('[data-size="88"]').click();
  await drawn(page);
  expect(await city(page)).toMatchObject({ gridSize: 88, generatedByWorker: true });
  const features = [
    { properties: { waterway: 'river' }, geometry: { type: 'LineString', coordinates: [[2,48], [2.004,48]] } },
    { properties: { highway: 'residential' }, geometry: { type: 'LineString', coordinates: [[2,48.001], [2.004,48.001]] } },
    { properties: { building: 'yes' }, geometry: { type: 'Polygon', coordinates: [[[2,48.002],[2.001,48.002],[2.001,48.003],[2,48.003],[2,48.002]]] } }
  ].map(f => ({ type: 'Feature', ...f }));
  const file = page.locator('[data-map-file]');
  await file.setInputFiles({ name: 'bad.geojson', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.locator('[data-map-status]')).toContainText('GeoJSON');
  await file.setInputFiles({ name: 'city.geojson', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })) });
  await expect(page).toHaveURL(/[?&]map=/);
  await drawn(page);
  const imported = await city(page);
  expect(imported.mapRoads).toBeGreaterThan(10);
  expect(imported.mapWater).toBeGreaterThan(10);
  expect(imported.generatedByWorker).toBe(true);
  await page.reload();
  await drawn(page);
  expect(await city(page)).toEqual(imported);
  expect(errors).toEqual([]);
});
