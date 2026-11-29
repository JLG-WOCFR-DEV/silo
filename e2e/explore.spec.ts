import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

type Modes = {
  walking: boolean; walkPos: { x: number; y: number; z: number }; following: boolean;
  building: boolean; progress: number; event: string; waterLift: number; buildings: number;
  view: { az: number; el: number; zoom: number; x: number; y: number; z: number } | null;
};
const BASE = '&debug&lang=en&density=minimal&detail=minimal&wireframe=off&rotation=stopped';

async function open(page: Page, q: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(`/?seed=PONT42${BASE}${q}`);
  await page.waitForFunction(() => document.getElementById('veil')?.classList.contains('done'), undefined, { timeout: 45_000 });
  return errors;
}
const modes = (page: Page): Promise<Modes> =>
  page.evaluate(() => (window as unknown as { __modes: () => Modes }).__modes());
async function click(page: Page, folder: string, label: string): Promise<void> {
  const tab = page.locator('.studio-bar').getByRole('button', { name: folder === 'CREATE' ? 'Prints' : 'Compose' });
  if ((await tab.getAttribute('aria-expanded')) !== 'true') await tab.click();
  const title = page.locator('.lil-gui .title').filter({ hasText: new RegExp(`^${folder}$`) });
  if ((await title.getAttribute('aria-expanded')) === 'false') await title.click();
  await page.locator('.lil-gui .controller').filter({ has: page.getByText(label, { exact: true }) }).locator('button').click();
}

test.describe.configure({ mode: 'serial' });
test.setTimeout(150_000);

test('un lien avec cadrage restaure la vue', async ({ page }) => {
  const errors = await open(page, '&rotation=always&cam=60_30_2.5_8_6_-4');
  await page.waitForTimeout(1500);
  const v = (await modes(page)).view;
  expect(v?.az).toBeCloseTo(60, 0);
  expect(v?.el).toBeCloseTo(30, 0);
  expect(v?.zoom).toBeCloseTo(2.5, 1);
  expect(v?.x).toBeCloseTo(8, 1);
  expect(errors).toEqual([]);
});

test('clic sur la ville : fiche de bâtiment', async ({ page }) => {
  await open(page, '');
  const size = page.viewportSize()!;
  let shown = false;
  for (const [dx, dy] of [[0, 0], [-60, 0], [60, 30], [0, -60], [-90, 50], [100, -20], [-140, 0]]) {
    await page.mouse.click(size.width / 2 + dx, size.height / 2 + dy);
    shown = await page.locator('#bcard.open').isVisible();
    if (shown) break;
  }
  expect(shown).toBe(true);
  await expect(page.locator('#bcard h2')).toHaveText(/^[A-Z]+ [A-Z ]+$/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#bcard')).toBeHidden();
});

test('marche : avance au clavier et sort avec Échap', async ({ page }) => {
  const errors = await open(page, '');
  await page.keyboard.press('v');
  const a = await modes(page);
  expect(a.walking).toBe(true);
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => {
    const p = (await modes(page)).walkPos;
    return Math.hypot(p.x - a.walkPos.x, p.z - a.walkPos.z);
  }, { timeout: 30_000 }).toBeGreaterThan(0.2);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('Escape');
  expect((await modes(page)).walking).toBe(false);
  expect(errors).toEqual([]);
});

test('suivi d’un train', async ({ page }) => {
  await open(page, '');
  await page.locator('.studio-bar').getByRole('button', { name: 'Explore', exact: true }).click();
  await page.locator('.lil-gui .title').filter({ hasText: /^EXPLORE$/ }).click();
  const sel = page.locator('.lil-gui .controller').filter({ has: page.getByText('FOLLOW', { exact: true }) }).locator('select');
  await sel.selectOption({ label: 'TRAIN' });
  expect((await modes(page)).following).toBe(true);
  await expect.poll(async () => (await modes(page)).view?.zoom ?? 0, { timeout: 30_000 }).toBeGreaterThan(2);
  await page.keyboard.press('r');
  expect((await modes(page)).following).toBe(false);
  await expect(sel).toHaveValue('NONE');
});

test('chantier animé : démarre puis se termine sans erreur', async ({ page }) => {
  const errors = await open(page, '');
  await page.keyboard.press('b');
  expect((await modes(page)).building).toBe(true);
  await expect.poll(async () => (await modes(page)).building, { timeout: 90_000 }).toBe(false);
  expect(errors).toEqual([]);
});

test('dériver change la variante dans le lien', async ({ page }) => {
  await open(page, '');
  await click(page, 'CITY', '⟳ DERIVE ARCHITECTURE');
  await expect.poll(() => new URL(page.url()).searchParams.get('variant')).toBe('1');
});

test('atlas : garder, retrouver, rouvrir, retirer', async ({ page }) => {
  await open(page, '');
  await click(page, 'CREATE', '+ SAVE TO ATLAS');
  await page.reload();
  await page.waitForFunction(() => document.getElementById('veil')?.classList.contains('done'));
  await page.keyboard.press('g');
  await expect(page.locator('.atlas-card')).toHaveCount(1);
  await page.locator('.atlas-open').click();
  await page.waitForURL(/cam=/);
  await page.waitForFunction(() => document.getElementById('veil')?.classList.contains('done'));
  await page.keyboard.press('g');
  await page.locator('.atlas-card .x').click();
  await expect(page.locator('.atlas-card')).toHaveCount(0);
});

test('affiche A3, GLB et STL se téléchargent', async ({ page }) => {
  // Rendu logiciel d'une image de 9 Mpx : lent sans GPU.
  test.setTimeout(400_000);
  const errors = await open(page, '');
  for (const [label, re] of [['SAVE A3 POSTER', /a3\.png$/], ['EXPORT GLB', /\.glb$/], ['EXPORT STL', /\.stl$/]] as const) {
    const wait = page.waitForEvent('download', { timeout: 180_000 });
    await click(page, 'CREATE', label);
    expect((await wait).suggestedFilename()).toMatch(re);
  }
  expect(errors).toEqual([]);
});

for (const ev of ['fireworks', 'market', 'fog', 'blackout', 'flood']) {
  test(`événement ${ev}`, async ({ page }) => {
    const errors = await open(page, `&event=${ev}&sky=night`);
    const m = await modes(page);
    expect(m.event).toBe(ev);
    if (ev === 'flood') expect(m.waterLift).toBeGreaterThan(1);
    expect(errors).toEqual([]);
  });
}
