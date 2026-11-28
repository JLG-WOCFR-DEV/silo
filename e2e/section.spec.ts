import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 800, height: 520 } });

async function openExpert(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Explore', exact: true }).click();
  await page.locator('.studio-panel-head').getByRole('button', { name: 'Expert' }).click();
  await page.getByRole('button', { name: 'Explore', exact: true }).click();
}

test('règle une coupe, exporte ses hachures et restaure la coupe depuis son lien', async ({ page, context }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(45_000);
  const errors: string[] = [];
  const watchErrors = (tab: Page): void => {
    tab.on('pageerror', (error) => errors.push(error.message));
    tab.on('console', (message) => {
      if (message.type() === 'error' && /THREE|WebGL/.test(message.text())) errors.push(message.text());
    });
  };
  watchErrors(page);
  await page.goto(
    '/?seed=PONT42&lang=en&density=minimal&detail=minimal&rotation=stopped&wireframe=off'
    + '&traffic=0&life=0&neon=0&clouds=0&rain=0&smoke=0&zeppelin=0',
    { waitUntil: 'domcontentloaded', timeout: 30_000 }
  );
  await expect(page.locator('#veil')).toHaveClass(/done/, { timeout: 45_000 });

  await openExpert(page);
  await page.locator('.lil-gui .title').filter({ hasText: /^EXPLORE$/ }).click();
  const axis = page.getByLabel('SECTION CUT', { exact: true });
  await axis.selectOption({ label: 'X · VERTICAL' });
  const position = page.getByLabel('CUT POSITION', { exact: true });
  await position.fill('3.5');
  await page.keyboard.press('Enter');
  await page.getByLabel('REVERSE CUT', { exact: true }).check();
  await page.getByLabel('REVERSE CUT', { exact: true }).uncheck();
  await expect.poll(() => new URL(page.url()).searchParams.get('sectionOffset')).toBe('3.5');

  await page.locator('.lil-gui .title').filter({ hasText: /^CREATE$/ }).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'EXPORT SVG · VIEW', exact: true }).click();
  const svg = await downloaded;
  expect(svg.suggestedFilename()).toMatch(/\.svg$/);
  const xml = await readFile(await svg.path(), 'utf8');
  expect(xml).toMatch(/<g id="terrain"><path/);
  expect(xml).toMatch(/<g id="buildings"><path/);
  expect(xml).toMatch(/<g id="section"[^>]*><path/);
  expect(xml).not.toMatch(/NaN|Infinity/);

  const url = page.url();
  await page.close();
  const reopened = await context.newPage();
  watchErrors(reopened);
  await reopened.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await expect(reopened.locator('#veil')).toHaveClass(/done/, { timeout: 45_000 });
  await openExpert(reopened);
  await expect(reopened.getByLabel('SECTION CUT', { exact: true })).toHaveValue('X · VERTICAL');
  await expect(reopened.getByLabel('CUT POSITION', { exact: true })).toHaveValue('3.5');
  expect(errors).toEqual([]);
});
