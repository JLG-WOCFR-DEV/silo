import { expect, test } from '@playwright/test';

async function waitDrawn(page: import('@playwright/test').Page): Promise<void> {
  await page.waitForFunction(
    () => document.getElementById('veil')?.classList.contains('done'),
    undefined,
    { timeout: 45_000 }
  );
}

test.describe.configure({ mode: 'serial' });

test('app draws a non-empty canvas and exposes debug probes', async ({ page }) => {
  await page.goto('/?seed=E2ESEED&debug&lang=en');
  await waitDrawn(page);
  const city = await page.evaluate(() => {
    const fn = (window as unknown as Record<string, () => unknown>).__city;
    return fn ? (fn() as { children: number }) : null;
  });
  expect(city).not.toBeNull();
  expect(city!.children).toBeGreaterThan(0);

  const pixels = await page.evaluate(async () => {
    const shot = (window as unknown as Record<string, () => string>).__shot;
    if (!shot) return -1;
    const url = shot();
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
      img.src = url;
    });
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 48;
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    ctx.drawImage(img, 0, 0, 64, 48);
    const d = ctx.getImageData(0, 0, 64, 48).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    return sum / (d.length / 4);
  });
  expect(pixels).toBeGreaterThan(5);
});

test('same seed yields the same structure count across reloads', async ({ page }) => {
  const count = async (): Promise<number> => {
    await page.goto('/?seed=DETERM1&debug&still&lang=en');
    await waitDrawn(page);
    return page.evaluate(() => {
      const fn = (window as unknown as Record<string, () => unknown>).__city;
      return ((fn() as { children: number }).children);
    });
  };
  const a = await count();
  const b = await count();
  expect(a).toBe(b);
  expect(a).toBeGreaterThan(0);
});

test('SILO SHELL toggle activates shell with fog and dust', async ({ page }) => {
  await page.goto('/?seed=SHELLT1&debug&wireframe=off&shell=1&lang=en');
  await waitDrawn(page);
  const kit = await page.evaluate(
    () =>
      (
        window as unknown as Record<string, () => Record<string, unknown>>
      ).__kit() as { fogVisible: boolean; dustVisible: boolean }
  );
  expect(kit.fogVisible).toBe(true);
  expect(kit.dustVisible).toBe(true);

  const shell = await page.evaluate(() =>
    (window as unknown as Record<string, () => Record<string, unknown>>).__shell()
  );
  expect(shell.active).toBe(true);
});

test('FPS counter toggles from GUI and URL param', async ({ page }) => {
  await page.goto('/?seed=FPSTEST&debug&fps=1&lang=en');
  await expect(page.locator('#fps')).toBeVisible();

  await page.goto('/?seed=FPSTEST&debug&lang=en');
  await waitDrawn(page);
  await expect(page.locator('#fps')).toBeHidden();
  await page.locator('.studio-bar').getByRole('button', { name: 'Camera', exact: true }).click();
  // Le contrôle vit dans le dossier VIEW, fermé au démarrage.
  await page.locator('.lil-gui .title').filter({ hasText: /^VIEW$/ }).first().click();
  const ctrl = page.locator('.lil-gui .controller', { hasText: 'FPS COUNTER' }).locator('input');
  await ctrl.check();
  await expect(page.locator('#fps')).toBeVisible();
});

test('french UI labels when lang=fr', async ({ page }) => {
  await page.goto('/?seed=FRUI11&debug&lang=fr');
  await waitDrawn(page);
  await page.locator('.studio-bar').getByRole('button', { name: 'Explorer', exact: true }).click();
  await expect(page.locator('.lil-gui .title').first()).toHaveText('PUPITRE');
  await expect(page.locator('.lil-gui .controller .name', { hasText: 'GRAINE' }).first()).toBeVisible();
});

test('PRINT grade from URL enables the cheap pass', async ({ page }) => {
  await page.goto('/?seed=PRINT1&debug&print=heat&lang=en');
  await waitDrawn(page);
  await page.locator('.studio-bar').getByRole('button', { name: 'Prints', exact: true }).click();
  await expect(page.locator('.lil-gui .title', { hasText: 'PRINT' })).toBeVisible();
  const kit = await page.evaluate(() =>
    (window as unknown as Record<string, () => Record<string, unknown>>).__kit()
  );
  expect((kit as { printActive: boolean }).printActive).toBe(true);
});

test('minimap, hour and look land in the UI', async ({ page }) => {
  await page.goto('/?seed=LOOKUI1&debug&look=tyrell&lang=en');
  await waitDrawn(page);
  await expect(page.locator('#minimap')).toBeVisible();
  await expect(page.locator('#minimap-legend [data-leg="water"] span')).toHaveText('WATER');
  await page.locator('.studio-bar').getByRole('button', { name: 'Compose', exact: true }).click();
  await expect(page.locator('.lil-gui .controller .name', { hasText: 'LOOK' })).toBeVisible();
  await page.locator('.studio-bar').getByRole('button', { name: 'Time', exact: true }).click();
  await expect(page.locator('.lil-gui .controller .name', { hasText: 'HOUR' })).toBeVisible();
  const probe = await page.evaluate(() => {
    const fn = (window as unknown as Record<string, () => Record<string, unknown>>).__city;
    return fn ? fn() : null;
  });
  expect(probe).not.toBeNull();
  expect((probe as { look: string }).look).toBe('tyrell');
  expect((probe as { hour: number }).hour).toBe(21);
  expect((probe as { print: string }).print).toBe('crt');
  expect((probe as { name: string }).name).toMatch(/^[A-Z]+ [A-Z]+$/);
});

test('minimap click flies the camera toward a district', async ({ page }) => {
  await page.goto('/?seed=PONT42&debug&lang=en&wireframe=off');
  await waitDrawn(page);
  const moved = await page.evaluate(() => {
    const canvas = document.getElementById('minimap') as HTMLCanvasElement;
    const r = canvas.getBoundingClientRect();
    const cam = (window as unknown as Record<string, () => { target: number[] }>).__cam;
    const fly = (window as unknown as Record<string, (s: number) => { target: number[]; flying: boolean }>).__fly;
    const before = cam().target;
    canvas.dispatchEvent(
      new MouseEvent('click', {
        bubbles: true,
        clientX: r.left + r.width * 0.22,
        clientY: r.top + r.height * 0.22
      })
    );
    const after = fly(1);
    return { before, target: after.target, flying: after.flying };
  });
  expect(moved.flying).toBe(false);
  expect(moved.target).not.toEqual(moved.before);
});

test('still night applies the chrome night class', async ({ page }) => {
  await page.goto('/?seed=STILLN1&debug&still&sky=night&lang=en');
  await waitDrawn(page);
  await expect(page.locator('body')).toHaveClass(/night/);
});

test('rain hides under the shell and shows outside', async ({ page }) => {
  await page.goto('/?seed=RAINTE1&debug&wireframe=off&lang=en');
  await waitDrawn(page);
  let kit = await page.evaluate(() =>
    (window as unknown as Record<string, () => Record<string, unknown>>).__kit()
  );
  expect((kit as { rainVisible: boolean }).rainVisible).toBe(true);

  await page.goto('/?seed=RAINTE1&debug&wireframe=off&shell=1&lang=en');
  await waitDrawn(page);
  kit = await page.evaluate(() =>
    (window as unknown as Record<string, () => Record<string, unknown>>).__kit()
  );
  expect((kit as { rainVisible: boolean }).rainVisible).toBe(false);
});
