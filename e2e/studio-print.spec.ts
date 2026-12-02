import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.use({
  headless: true,
  viewport: { width: 900, height: 650 },
  ...(process.platform === 'darwin' ? {
    channel: 'chrome',
    launchOptions: { args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--use-angle=metal'] }
  } : {})
});

test('pilote la coupe et prépare le tirage A3 dans le Studio', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?seed=PONT42&lang=fr&detail=minimal&density=minimal&wireframe=off&rotation=stopped');
  const drawn = () => expect(page.locator('#veil')).toHaveClass(/done/, { timeout: 45_000 });
  await drawn();

  await page.getByRole('button', { name: 'Composer', exact: true }).click();
  await page.getByRole('button', { name: 'Horizontale' }).click();
  const cut = page.getByRole('slider', { name: /Position du plan/ });
  await expect(cut).toHaveValue('12');
  await cut.press('ArrowRight');
  await expect(cut).toBeFocused();
  expect(new URL(page.url()).searchParams.get('sectionOffset')).toBe('12.1');
  await page.getByRole('button', { name: 'Inverser', exact: true }).click();
  expect(new URL(page.url()).searchParams.get('sectionFlip')).toBe('1');
  await page.getByRole('button', { name: 'Entière' }).click();
  expect(new URL(page.url()).searchParams.has('section')).toBe(false);

  await page.getByRole('button', { name: 'Tirages', exact: true }).click();
  const trigger = page.getByRole('button', { name: 'Atelier A3', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Atelier A3' });
  await expect(dialog.getByRole('img')).toHaveAttribute('width', '3508', { timeout: 45_000 });
  await expect(dialog.getByRole('img')).toHaveAttribute('height', '4961');
  const pendingDownload = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Télécharger le PNG' }).click();
  const download = await pendingDownload;
  expect(download.suggestedFilename()).toMatch(/-a3\.png$/);
  const png = await readFile(await download.path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([3508, 4961]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.getByRole('button', { name: 'Explorer', exact: true }).click();
  await page.getByLabel('Scènes de la galerie').selectOption('arcology');
  await drawn();
  await expect.poll(() => new URL(page.url()).searchParams.get('topology')).toBe('arcology');

  await page.getByRole('button', { name: 'Temps', exact: true }).click();
  const years = page.locator('.studio-panel input[type="range"]');
  await years.fill('2040');
  await expect(page.locator('#era-stamp small')).toHaveText('2040 · Première dalle d’arcologie');
  await years.fill('1850');
  await expect(page.locator('#era-stamp small')).toHaveText('');
  expect(errors).toEqual([]);
});
