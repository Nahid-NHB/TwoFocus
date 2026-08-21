import { test, expect, chromium, type BrowserContext } from '@playwright/test';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * End-to-end smoke tests: load the built extension (run `npm run build`
 * first), then exercise the popup dashboard, options page, and the
 * content script on a real page.
 */

const distPath = resolve(__dirname, '../dist');

let context: BrowserContext;
let extensionId: string;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${distPath}`, `--load-extension=${distPath}`],
  });
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  extensionId = new URL(worker.url()).host;

  // Pre-stamp the prayer Friday prompt so the popup does not self-redirect
  // to the Friday page when the tests run on a Friday. Tests that exercise
  // the Friday page directly (`prayer-friday.spec.ts`) reset storage locally.
  await worker.evaluate(async () => {
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const iso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    await chrome.storage.local.set({ 'tf-prayer-state': { lastFridayShown: iso } });
  });
});

test.afterAll(async () => {
  await context.close();
});

test('popup dashboard renders feature cards and toggles persist', async () => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/popup.html`);

  await expect(page.getByText('TwoFocus')).toBeVisible();
  await expect(page.getByRole('tab', { name: /vision/i })).toBeVisible();
  await expect(page.getByText('OpenDyslexic Font')).toBeVisible();

  // Toggle a feature and confirm it lands in chrome.storage.sync.
  await page.getByRole('switch', { name: 'OpenDyslexic Font' }).click();
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const raw = await chrome.storage.sync.get('tf-settings');
        return (raw['tf-settings'] as { vision?: { dyslexicFont?: boolean } })?.vision
          ?.dyslexicFont;
      }),
    )
    .toBe(true);

  // Tabs are keyboard/AT accessible.
  await page.getByRole('tab', { name: /motor/i }).click();
  await expect(page.getByText('Large Click Targets')).toBeVisible();
  await page.close();
});

test('options page searches and edits the block list', async () => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/options.html`);

  await expect(page.getByText('Website blocker')).toBeVisible();
  await page.getByLabel('Search settings').fill('pomodoro');
  await expect(page.getByText('Focus timer')).toBeVisible();
  await expect(page.getByText('Website blocker')).toHaveCount(0);
  await page.getByLabel('Search settings').fill('');

  await page.getByLabel('Add site to Blocklist').fill('example-distraction.com');
  await page.getByRole('button', { name: 'Add to Blocklist' }).click();
  await expect(page.getByText('example-distraction.com')).toBeVisible();
  await page.close();
});

test('content script applies text scaling to a real page', async () => {
  const page = await context.newPage();
  await page.goto('https://example.com');
  // Content script injects its vision <style> element.
  await page.waitForSelector('#tf-vision-styles', { state: 'attached' });

  // Turn on text scaling from another surface (storage-driven).
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.evaluate(async () => {
    const raw = await chrome.storage.sync.get('tf-settings');
    const settings = (raw['tf-settings'] as Record<string, unknown>) ?? {};
    await chrome.storage.sync.set({
      'tf-settings': { ...settings, vision: { ...(settings.vision as object), textScale: 150 } },
    });
  });

  await expect
    .poll(() => page.evaluate(() => document.getElementById('tf-vision-styles')?.textContent ?? ''))
    .toContain('font-size: 150%');
  await popup.close();
  await page.close();
});
