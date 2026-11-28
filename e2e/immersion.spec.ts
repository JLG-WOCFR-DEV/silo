import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

type Probe = {
  mode: 'drone' | 'train' | 'barge' | null;
  camera: number[];
  direction: number[];
  audio: {
    state: string;
    listener: number[];
    reverb: number;
    voices: Array<{ kind: string; model: string; level: number }>;
  };
  districts: Array<{ id: string; power: number }>;
  flood: number;
  market: { peds: number; barges: number };
};

test.use({ viewport: { width: 720, height: 480 }, headless: true });
test.setTimeout(150_000);

const read = (page: Page): Promise<Probe> =>
  page.evaluate(() => (window as unknown as { __immersion: () => Probe }).__immersion());

async function open(page: Page, extra = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?seed=PONT42&debug&lang=fr&density=minimal&detail=minimal&rotation=stopped'
    + '&clouds=0&smoke=0&rain=0&storm=0&zeppelin=0' + extra, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#veil')).toHaveClass(/done/, { timeout: 90_000 });
  const expert = page.locator('#gui-root .title').first();
  if (await expert.getAttribute('aria-expanded') === 'true') await expert.click();
  return errors;
}

test('pilote le drone, embarque et déplace l’écouteur HRTF', async ({ page }) => {
  const errors = await open(page);
  const hud = page.locator('#immersion-hud');
  const cameraTab = page.locator('#studio-root [data-tab="camera"]');
  expect((await read(page)).audio.state).toBe('none');
  await cameraTab.click();
  await page.getByRole('button', { name: 'Audio 3D', exact: true }).click();
  await expect.poll(async () => (await read(page)).audio.state, { timeout: 20_000 }).toBe('running');
  const audio = (await read(page)).audio;
  expect(new Set(audio.voices.map((v) => v.kind))).toEqual(new Set(['harbor', 'train', 'neon', 'market']));
  expect(audio.voices.every((v) => v.model === 'HRTF')).toBe(true);
  await page.getByRole('button', { name: 'Vol FPV', exact: true }).click();
  await expect(hud).toHaveAttribute('data-mode', 'drone');
  const start = (await read(page)).camera;
  await page.keyboard.down('KeyW');
  try {
    await expect.poll(async () => (await read(page)).camera[2], { timeout: 20_000 }).toBeLessThan(start[2] - 0.5);
  } finally {
    await page.keyboard.up('KeyW');
  }
  await expect.poll(async () => {
    const { camera, audio: { listener } } = await read(page);
    return Math.hypot(...camera.map((coordinate, i) => coordinate - listener[i]));
  }, { timeout: 15_000 }).toBeLessThan(1);
  await page.keyboard.press('Escape');
  await expect(hud).toBeHidden();
  await expect(cameraTab).toBeFocused();
  await page.keyboard.press('v');
  await expect.poll(async () => (await read(page)).audio.reverb, { timeout: 15_000 }).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await read(page)).audio.reverb).toBe(0);

  await page.keyboard.press('Meta+k');
  await page.locator('#command-input').fill('cabine du train');
  await page.locator('#command-input').press('Enter');
  await expect(hud).toHaveAttribute('data-mode', 'train');
  const train = (await read(page)).camera;
  await expect.poll(async () => {
    const { camera } = await read(page);
    return Math.hypot(...camera.map((coordinate, i) => coordinate - train[i]));
  }, { timeout: 20_000 }).toBeGreaterThan(0.4);
  await hud.getByRole('button', { name: 'Quitter · Échap' }).click();

  await cameraTab.click();
  await page.getByRole('button', { name: 'Cabine de barge', exact: true }).click();
  await expect(hud).toHaveAttribute('data-mode', 'barge');
  expect((await read(page)).camera[1]).toBeLessThan(6);
  await page.keyboard.press('Escape');
  await expect(hud).toBeHidden();
  await cameraTab.click();
  await page.getByRole('button', { name: 'Audio 3D', exact: true }).click();
  expect(new URL(page.url()).searchParams.has('sound')).toBe(false);
  expect(errors).toEqual([]);
});

test('les événements du Studio déclenchent cascade, crue et marché', async ({ page }) => {
  const errors = await open(page, '&wireframe=off&sky=night');
  await page.getByRole('button', { name: 'Temps', exact: true }).click();
  const event = (name: string) => page.getByRole('button', { name, exact: true });
  await event('Panne de courant').click();
  await expect.poll(async () => {
    const { districts } = await read(page);
    return districts.some((d) => d.power < 1) && districts.some((d) => d.power === 1);
  }, { timeout: 15_000 }).toBe(true);
  await expect.poll(async () => (await read(page)).districts.every((d) => d.power === 0), { timeout: 35_000 }).toBe(true);
  await event('Aucun').click();
  expect((await read(page)).districts.every((d) => d.power === 1)).toBe(true);
  await event('Crue').click();
  await expect.poll(async () => (await read(page)).flood, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.keyboard.press('Meta+k');
  await page.locator('#command-input').fill('market day');
  await page.locator('#command-input').press('Enter');
  await expect.poll(async () => (await read(page)).market.peds, { timeout: 20_000 }).toBeGreaterThan(0);
  expect(new URL(page.url()).searchParams.get('event')).toBe('market');
  expect(errors).toEqual([]);
});
