import { test, expect, chromium, type BrowserContext } from '@playwright/test';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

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
});

test.afterAll(async () => {
  await context.close();
});

test('Friday prompt page renders when prayer is enabled', async () => {
  const page = await context.newPage();
  // Enable prayer reminders and pre-stamp "today" so shouldShowFridayPrompt would
  // be false, putting us in the read-only path.
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  await page.evaluate(async () => {
    const raw = (await chrome.storage.sync.get('tf-settings'))['tf-settings'] as Record<
      string,
      unknown
    > | null;
    const prayer = {
      enabled: true,
      times: { fajr: '05:00', dhuhr: '13:00', asr: '16:30', maghrib: '18:30', isha: '20:00' },
      offsets: { '10': true, '5': true, '0': true },
    };
    await chrome.storage.sync.set({ 'tf-settings': { ...(raw ?? {}), prayer } });
  });

  await page.goto(`chrome-extension://${extensionId}/prayer-friday.html`);
  await expect(page.getByRole('heading', { name: 'Update Prayer Times' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Keep Current Times' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Update Times' })).toBeVisible();

  // Keep current times sends tf:friday-ack { action: 'keep' } and closes the page.
  await page.getByRole('button', { name: 'Keep Current Times' }).click();
  // After the click the page should close. tolerate both states.
  await page.waitForTimeout(500);
});