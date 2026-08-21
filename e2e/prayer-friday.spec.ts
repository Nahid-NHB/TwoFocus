import { test, expect, chromium, type BrowserContext } from '@playwright/test';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const distPath = resolve(__dirname, '../dist');

let context: BrowserContext;
let extensionId: string;
let worker: import('@playwright/test').Worker;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${distPath}`, `--load-extension=${distPath}`],
  });
  [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  extensionId = new URL(worker.url()).host;
});

test.afterAll(async () => {
  await context.close();
});

test('Friday prompt page renders when prayer is enabled', async () => {
  // Enable prayer reminders via the service-worker context (popup.html self-closes
  // on Fridays when shouldShowFridayPrompt fires, so we can't use it as a setup
  // surface — the brief explicitly notes this is OK to bypass via the page URL).
  await worker.evaluate(async () => {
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

  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/prayer-friday.html`);
  await expect(page.getByRole('heading', { name: 'Update Prayer Times' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Keep Current Times' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Update Times' })).toBeVisible();

  // Keep current times sends tf:friday-ack { action: 'keep' } and closes the page.
  await page.getByRole('button', { name: 'Keep Current Times' }).click();
  // After the click the page closes (window.close). Tolerate both closed/closing.
  await page.close().catch(() => {});
});