import { expect, test } from '@playwright/test';

test.use({
  headless: true,
  ...(process.platform === 'darwin' ? {
    channel: 'chrome',
    launchOptions: { args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--use-angle=metal'] }
  } : {})
});

test('la maquette d’ouverture se visite et se partage en affichage mobile', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });

  const drawn = () => expect(page.locator('#veil')).toHaveClass(/done/, { timeout: 45_000 });
  await page.goto('/?lang=fr');
  await drawn();
  const plate = page.locator('#city-plate');
  const map = page.locator('#minimap-wrap');
  const next = plate.getByRole('button', { name: 'Autre maquette' });
  await expect(plate).toContainText('Archipel · PONTE99 · 18:12');
  await expect(map).toBeHidden();
  await plate.getByRole('button', { name: 'Plan' }).click();
  await expect(map).toBeVisible();

  await next.focus();
  await next.press('Enter');
  await drawn();
  await expect(next).toBeFocused();
  await expect(plate).toContainText('Citadelle radiale · RADIAL7');
  await expect(map).toBeHidden();

  await page.reload();
  await drawn();
  await expect(plate).toContainText('Citadelle radiale · RADIAL7');
  await page.locator('[data-tab="compose"]').click();
  await page.getByRole('button', { name: 'Socle maquette' }).click();
  await expect(plate).toBeHidden();
  expect(new URL(page.url()).searchParams.has('plinth')).toBe(false);

  await page.goto('/?seed=PONTE99&lang=fr&era=1920');
  await drawn();
  await expect(plate).toBeHidden();
  expect(new URL(page.url()).searchParams.get('era')).toBe('1920');
  expect(errors).toEqual([]);
});
