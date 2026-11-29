import { expect, test } from '@playwright/test';

test.use({
  headless: true,
  viewport: { width: 1280, height: 600 },
  ...(process.platform === 'darwin' ? {
    channel: 'chrome',
    launchOptions: { args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--use-angle=metal'] }
  } : {})
});

test('parcours sur deux variantes et mesure locale en 88 × 88', async ({ page }) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(15_000);
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto('/?seed=PORT8&gridSize=88&detail=minimal&density=minimal&rotation=stopped&wireframe=off&lang=fr&debug');
  const ready = () => expect(page.locator('#veil')).toHaveClass(/done/, {timeout: 90_000});
  const camera = () => page.locator('[data-tab="camera"]').click();
  await ready();
  await camera();
  for (const [i, preset] of ['iso-se','horizon','iso-ne'].entries()) {
    await page.locator(`button[data-view="${preset}"]`).click();
    await page.locator(`[data-keyframe="${i}"]`).click();
  }
  const shared = new URL(page.url());
  expect(shared.searchParams.get('path')?.split('~')).toHaveLength(4);
  await page.keyboard.press('Meta+k');
  await page.locator('#command-input').fill('Enregistrer dans l’Atlas');
  await page.locator('#command-input').press('Enter');
  await page.locator('[data-action="path-clear"]').click();
  expect(new URL(page.url()).searchParams.has('path')).toBe(false);
  await page.keyboard.press('g');
  await page.locator('.atlas-open').click();
  await ready();
  expect(new URL(page.url()).searchParams.get('path')).toBe(shared.searchParams.get('path'));
  await page.setViewportSize({ width: 1280, height: 600 });
  const views = [];
  for (const variant of ['0','1']) {
    shared.searchParams.set('variant', variant);
    await page.goto(shared.href);
    await ready();
    await camera();
    await page.locator('input[data-path-seek]').evaluate((input: HTMLInputElement) => {
      input.value = '6';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    views.push(await page.evaluate(() => (window as unknown as {__modes(): {view: unknown}}).__modes().view));
    await page.locator('[data-action="path-play"]').click();
    const report = page.locator('[data-path-report]');
    await expect(report).toHaveText(/p95 [\d.]+ ms · [1-9]\d* triangles max · [1-9]\d* appels max/, {timeout: 40_000});
    console.log(`PORT8 variante ${variant} · ${await report.innerText()}`);
  }
  expect(views[0]).toBeTruthy();
  expect(views[1]).toEqual(views[0]);
});
