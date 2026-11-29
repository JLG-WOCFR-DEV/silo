import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

type Modes = { era: number; sweeping: boolean; standing: number; buildings: number; walking: boolean };
const BASE = '/?seed=PONT42&debug&lang=fr&density=minimal&detail=minimal&rotation=stopped';

async function open(page: Page, q: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(`${BASE}${q}`);
  await page.waitForFunction(() => document.getElementById('veil')?.classList.contains('done'), undefined, { timeout: 45_000 });
  return errors;
}
const modes = (page: Page): Promise<Modes> =>
  page.evaluate(() => (window as unknown as { __modes: () => Modes }).__modes());

test.describe.configure({ mode: 'serial' });
test.setTimeout(150_000);

test('une année dans le lien : ville partielle, tampon et pupitre', async ({ page }) => {
  const errors = await open(page, '&era=1905&wireframe=off');
  const m = await modes(page);
  expect(m.era).toBe(1905);
  expect(m.standing).toBeGreaterThan(0);
  expect(m.standing).toBeLessThan(m.buildings);
  await expect(page.locator('#era-stamp')).toBeVisible();
  await expect(page.locator('#era-stamp b')).toHaveText('1905');
  await expect(page.locator('#era-stamp span')).toHaveText('ÂGE INDUSTRIEL');
  const shot = await page.evaluate(() => (window as unknown as { __shot: () => string }).__shot());
  expect(shot.length).toBeGreaterThan(20_000);
  expect(errors).toEqual([]);
});

test('le pupitre coupe la chronologie et la retire du lien', async ({ page }) => {
  const errors = await open(page, '&era=1960');
  await page.locator('.studio-bar').getByRole('button', { name: 'Temps', exact: true }).click();
  const title = page.locator('.lil-gui .title').filter({ hasText: /^CHRONOLOGIE$/ });
  if ((await title.getAttribute('aria-expanded')) === 'false') await title.click();
  await page.locator('.lil-gui .controller').filter({ has: page.getByText('CHRONOLOGIE 1850–2150', { exact: true }) })
    .locator('input[type=checkbox]').click();
  await expect.poll(async () => (await modes(page)).era).toBe(0);
  await expect(page.locator('#era-stamp')).toBeHidden();
  expect(new URL(page.url()).searchParams.has('era')).toBe(false);
  const m = await modes(page);
  expect(m.standing).toBe(m.buildings);
  expect(errors).toEqual([]);
});

test('T fait défiler les années, T arrête et écrit l’année dans le lien', async ({ page }) => {
  const errors = await open(page, '');
  await page.keyboard.press('t');
  await expect.poll(async () => (await modes(page)).sweeping).toBe(true);
  await expect.poll(async () => (await modes(page)).era, { timeout: 30_000 }).toBeGreaterThan(1880);
  await page.keyboard.press('t');
  const m = await modes(page);
  expect(m.sweeping).toBe(false);
  expect(new URL(page.url()).searchParams.get('era')).toBe(String(m.era));
  expect(errors).toEqual([]);
});
