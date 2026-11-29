import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 800, height: 520 } });

test('renders the glass, rain and miniature shaders together with a section', async ({ page }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(15_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && /THREE|WebGL/.test(message.text())) errors.push(message.text());
  });
  await page.goto(
    '/?seed=PONT42&debug&lang=en&style=unite&detail=moderate&density=minimal&rotation=stopped'
    + '&sky=night&wireframe=off&section=cut-x&sectionOffset=16&miniature=1&miniatureFocus=0.68'
    + '&print=crt&traffic=0&life=0&neon=0&clouds=0&smoke=0&zeppelin=0&storm=0',
    { waitUntil: 'domcontentloaded', timeout: 30_000 }
  );
  await expect(page.locator('#veil')).toHaveClass(/done/, { timeout: 45_000 });

  const grade = () => page.evaluate(() => (window as unknown as {
    __kit(): { miniatureActive: boolean; printActive: boolean };
  }).__kit());
  expect(await grade()).toMatchObject({ miniatureActive: true, printActive: true });
  const pixels = await page.evaluate(async () => {
    const url = (window as unknown as { __shot(): string }).__shot();
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas unavailable');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return new Set(ctx.getImageData(0, 0, canvas.width, canvas.height).data).size;
  });
  expect(pixels).toBeGreaterThan(32);

  await page.locator('.studio-bar').getByRole('button', { name: 'Prints', exact: true }).click();
  const focus = page.getByLabel('FOCUS HEIGHT', { exact: true });
  await expect(focus).toHaveValue('0.68');
  await focus.fill('0.63');
  await focus.press('Enter');
  await page.locator('.studio-bar').getByRole('button', { name: 'Time', exact: true }).click();
  await page.getByLabel('GLASS INTERIORS', { exact: true }).uncheck();
  await page.getByLabel('WET SURFACES', { exact: true }).uncheck();
  const url = new URL(page.url());
  expect(url.searchParams.get('miniatureFocus')).toBe('0.63');
  expect(url.searchParams.get('interiors')).toBe('0');
  expect(url.searchParams.get('wetSurfaces')).toBe('0');
  await page.locator('.studio-bar').getByRole('button', { name: 'Prints', exact: true }).click();
  await page.getByLabel('MINIATURE', { exact: true }).uncheck();
  expect(await grade()).toMatchObject({ miniatureActive: false, printActive: true });
  expect(errors).toEqual([]);
});
