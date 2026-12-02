import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Download } from '@playwright/test';

test.use({
  headless: true,
  viewport: { width: 900, height: 650 },
  ...(process.platform === 'darwin' ? {
    channel: 'chrome',
    launchOptions: { args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--use-angle=metal'] }
  } : {})
});

type Pose = { era: number; view: Record<'az' | 'el' | 'zoom' | 'x' | 'y' | 'z', number> };

test('annule puis enregistre une carte postale vidéo et restaure le cadrage et l’année', async ({ page }) => {
  test.setTimeout(120_000);
  const downloads: Download[] = [];
  page.on('download', download => downloads.push(download));
  const path = '4~10_35_1_0_4_0~110_45_2_0_4_0';
  await page.goto('/?seed=PONT42&debug&lang=fr&gridSize=24&density=minimal&detail=minimal&wireframe=off&rotation=stopped&era=1962&cam=42_40_1_0_4_0&path=' + path);
  await expect(page.locator('#veil')).toHaveClass(/done/, { timeout: 45_000 });
  await page.getByRole('button', { name: 'Tirages', exact: true }).click();
  const pose = () => page.evaluate(() => {
    const { era, view } = (window as unknown as { __modes(): Pose }).__modes();
    return { era, view };
  });
  const initial = await pose();
  const assertRestored = async () => {
    await expect.poll(async () => (await pose()).era).toBe(initial.era);
    const { view } = await pose();
    for (const key of Object.keys(initial.view) as (keyof Pose['view'])[]) {
      expect(view[key]).toBeCloseTo(initial.view[key], 5);
    }
    const query = new URL(page.url()).searchParams;
    expect(query.get('era')).toBe('1962');
    expect(query.get('path')).toBe(path);
  };

  const trigger = page.getByRole('button', { name: /Carte postale vidéo/i });
  await trigger.click();
  await page.waitForFunction(() => {
    const { era, view } = (window as unknown as { __modes(): Pose }).__modes();
    return era !== 1962 && view.az > 11 && view.az < 109;
  }, undefined, { polling: 'raf' });
  await page.keyboard.press('Escape');
  await expect(page.locator('#postcard-dialog')).toBeHidden();
  await assertRestored();
  expect(downloads).toHaveLength(0);

  const completed = page.waitForEvent('download', { timeout: 45_000 });
  await trigger.click();
  const download = await completed;
  expect(download.suggestedFilename()).toMatch(/\.webm$/i);
  const file = await readFile(await download.path());
  expect(file.readUInt32BE(0)).toBe(0x1a45dfa3);
  expect(file.includes(Buffer.from('webm'))).toBe(true);
  expect(file.length).toBeGreaterThan(1024);
  await assertRestored();
  expect(downloads).toHaveLength(1);
});
