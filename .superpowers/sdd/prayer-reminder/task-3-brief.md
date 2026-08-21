# Task 3 Brief — Prayer storage helpers

## Context

Task 2 introduced the domain types. Task 3 creates the storage helpers that read/write them, plus a test file. These helpers are imported by every later background and UI task.

## Files

- Create: `src/storage/prayer.ts`
- Create: `src/storage/prayer.test.ts`

## Step 1: Write the failing test

Create `src/storage/prayer.test.ts` with this exact content:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { installChromeMock } from '@/test/chrome-mock';

installChromeMock();

const { getPrayer, savePrayer, getPrayerPromptState, markFridayPromptShown } =
  await import('./prayer');

describe('prayer storage', () => {
  beforeEach(async () => {
    await chrome.storage.sync.clear();
    await chrome.storage.local.clear();
  });

  it('getPrayer returns defaults when nothing stored', async () => {
    const p = await getPrayer();
    expect(p.enabled).toBe(false);
    expect(p.times.fajr).toBe('05:00');
    expect(p.offsets['10']).toBe(true);
  });

  it('savePrayer patches the prayer slice and persists it', async () => {
    await savePrayer({ times: { fajr: '04:30' } });
    const p = await getPrayer();
    expect(p.times.fajr).toBe('04:30');
    expect(p.times.dhuhr).toBe('13:00'); // untouched
  });

  it('getPrayerPromptState defaults to { lastFridayShown: null }', async () => {
    const s = await getPrayerPromptState();
    expect(s.lastFridayShown).toBeNull();
  });

  it('markFridayPromptShown persists the date', async () => {
    await markFridayPromptShown('2026-08-21');
    const s = await getPrayerPromptState();
    expect(s.lastFridayShown).toBe('2026-08-21');
  });
});
```

## Step 2: Verify it fails

`npx vitest run src/storage/prayer.test.ts` → fails: `./prayer` module not found.

## Step 3: Create `src/storage/prayer.ts`

```ts
import { DEFAULT_PRAYER_SETTINGS } from '@/lib/defaults';
import type { DeepPartial, PrayerPromptState, PrayerSettings } from '@/lib/types';
import { getSettings, patchSettings } from './settings';

const SETTINGS_KEY = 'tf-settings';
const PROMPT_KEY = 'tf-prayer-state';

/**
 * Read the prayer slice of the user's settings. Always deepMerged
 * with DEFAULT_PRAYER_SETTINGS so missing fields don't break reads.
 */
export async function getPrayer(): Promise<PrayerSettings> {
  const settings = await getSettings();
  return settings.prayer;
}

/**
 * Patch the prayer slice. The patch follows the same DeepPartial
 * shape as the rest of the settings API.
 */
export async function savePrayer(patch: DeepPartial<PrayerSettings>): Promise<PrayerSettings> {
  const next = await patchSettings({ prayer: patch });
  return next.prayer;
}

/** Last Friday the prompt was shown. null = never. */
export async function getPrayerPromptState(): Promise<PrayerPromptState> {
  const raw = await chrome.storage.local.get(PROMPT_KEY);
  const stored = raw[PROMPT_KEY] as PrayerPromptState | undefined;
  return stored ?? { lastFridayShown: null };
}

/** Stamp today's (local) ISO date. */
export async function markFridayPromptShown(date: string): Promise<void> {
  await chrome.storage.local.set({ [PROMPT_KEY]: { lastFridayShown: date } });
}

/** Test helper: forget the last-shown Friday. */
export async function clearFridayPromptState(): Promise<void> {
  await chrome.storage.local.remove(PROMPT_KEY);
}
export { SETTINGS_KEY };
```

## Step 4: Verify passing

`npx vitest run src/storage/prayer.test.ts` → 4 tests pass.

## Step 5: Commit

```bash
git add src/storage/prayer.ts src/storage/prayer.test.ts
git commit -m "feat(prayer): storage helpers + tests"
```

## Done means

- File `src/storage/prayer.ts` created with the exports named above.
- File `src/storage/prayer.test.ts` created; 4 tests pass.
- One commit, message above.
- No other files touched.
