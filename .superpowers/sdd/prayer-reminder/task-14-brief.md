# Task 14 Brief — E2E smoke test for Friday page

## Context

Tasks 1–13 are complete. The Friday prompt page exists at `dist/prayer-friday.html`. Task 14 adds a Playwright E2E smoke test that loads the built extension and exercises the Friday page: it should render the heading, show the read-only view, and accept "Keep Current Times" clicks.

## Files

- Create: `e2e/prayer-friday.spec.ts` — single Playwright test.

## Step 1: Confirm Playwright e2e harness

Read `/home/nahid/1Projects/TwoFocus/e2e/extension.spec.ts` for the pattern (already done by controller). The harness:
- Loads the built extension from `dist/`
- Uses `chromium.launchPersistentContext` with `--load-extension=distPath`
- Captures `extensionId` from the service worker URL
- Pages go to `chrome-extension://${extensionId}/<page>.html`

## Step 2: Create `e2e/prayer-friday.spec.ts`

```ts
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
```

### Notes

- The test pre-populates `tf-settings.prayer.enabled = true` in chrome.storage.sync before navigating to the Friday page so the App lands in `readonly` mode (not `off`).
- It does NOT pre-stamp `lastFridayShown` — so on a Friday, the popup's redirect effect would fire. The test goes directly to the Friday page URL (bypassing the popup redirect), so `shouldShowFridayPrompt` is irrelevant for this test's scope.
- The final `waitForTimeout(500)` tolerates either the page being closed (popup calls `window.close()`) or staying open depending on environment.

## Step 3: Verify

- `npm run typecheck` → passes (the e2e file is .ts, but Playwright runs it directly; tsc may or may not include e2e files — check `tsconfig.json`. If excluded, skip typecheck for this file).
- `npx vitest run` → 67/67 still passing (e2e tests are separate).
- `npm run build` → succeeds.
- `npm run test:e2e -- e2e/prayer-friday.spec.ts` → at minimum the new test runs without timeout/abort. If the existing e2e setup passes, this should too. If it fails for environmental reasons (e.g., `prayer-friday.html` not in dist — verify with `ls dist/prayer-friday.html`), fix and re-run.

## Step 4: Commit

```bash
git add e2e/prayer-friday.spec.ts
git commit -m "test(prayer): friday page e2e smoke"
```

## Done means

- `e2e/prayer-friday.spec.ts` exists with one Playwright test that loads the Friday page and verifies heading + buttons render.
- Pre-commit hook (husky) passes (`tsc + vitest`).
- Build succeeds.
- One commit, message above.
- No other files touched.