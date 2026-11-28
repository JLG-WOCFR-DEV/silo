import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function waitDrawn(page: Page): Promise<void> {
  await page.waitForFunction(
    () => document.getElementById('veil')?.classList.contains('done'),
    undefined,
    { timeout: 45_000 }
  );
}

test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

test('dock Studio, intention locale, mode Expert et rideau A/B', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/?seed=STUDIO5&lang=fr&density=minimal&detail=minimal&rotation=stopped');
  await waitDrawn(page);

  const dock = page.locator('.studio-dock');
  await expect(dock).toBeVisible();
  for (const label of ['Explorer', 'Composer', 'Temps', 'Caméra', 'Tirages']) {
    await expect(dock.getByRole('button', { name: label, exact: true })).toBeVisible();
  }
  await expect(page.locator('#gui-root')).toBeHidden();

  await dock.getByRole('button', { name: 'Composer', exact: true }).click();
  await expect(page.locator('.palette-thumb')).toHaveCount(7);
  await expect(page.locator('.studio-panel')).toContainText('Ambiances');

  await page.keyboard.press('Meta+k');
  await expect(page.locator('#command-palette')).toBeVisible();
  await page.locator('#command-input').fill('arcologie sous la pluie la nuit encre rouge');
  await page.locator('#command-input').press('Enter');
  await waitDrawn(page);
  await expect(page.locator('#command-palette')).toBeHidden();
  await expect.poll(() => new URL(page.url()).searchParams.get('topology')).toBe('arcology');
  await expect.poll(() => new URL(page.url()).searchParams.get('sky')).toBe('night');
  await expect.poll(() => new URL(page.url()).searchParams.get('print')).toBe('ink');

  await dock.getByRole('button', { name: 'Tirages', exact: true }).click();
  await page.getByRole('button', { name: 'Comparer A/B', exact: true }).click();
  await waitDrawn(page);
  await expect(page.locator('#variant-compare')).toBeVisible();
  await expect(page.locator('#variant-compare img')).toHaveAttribute('src', /^data:image\/png/);
  await expect.poll(() => new URL(page.url()).searchParams.get('variant')).toBe('1');
  await page.getByRole('button', { name: 'Fermer la comparaison' }).click();
  await expect(page.locator('#variant-compare')).toBeHidden();

  await dock.getByRole('button', { name: 'Explorer', exact: true }).click();
  await page.locator('.studio-panel-head').getByRole('button', { name: 'Expert' }).click();
  await expect(page.locator('#gui-root')).toBeVisible();
  await expect(page.locator('.lil-gui .title').first()).toHaveText('PUPITRE');
  expect(errors).toEqual([]);
});
