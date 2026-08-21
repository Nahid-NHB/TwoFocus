# Task 5 Brief — Reconcile + Friday detection + greeting builder

## Context

Task 4 added the alarm scheduling primitives. Task 5 adds three new exports that later tasks (6, 7, 12) rely on:
- `reconcilePrayerAlarms` — used by background wiring on `onInstalled`/`onStartup` and on every settings change.
- `isFriday` / `shouldShowFridayPrompt` — Friday detection.
- `greetingFor` — notification title/message builder used by `dispatchPrayerNotification` in Task 6.

## Files

- Modify: `src/background/prayer.ts` — append the new code shown in Step 3 below.
- Modify: `src/background/prayer.test.ts` — append the test block shown in Step 1 below.

## Step 1: Append to the existing test file

Append the following `describe` block to `src/background/prayer.test.ts` (after the existing `'prayer scheduling primitives'` describe):

```ts
const { reconcilePrayerAlarms, isFriday, shouldShowFridayPrompt, greetingFor } =
  await import('./prayer');
const { markFridayPromptShown, savePrayer } = await import('@/storage/prayer');

describe('prayer reconciliation & Friday detection', () => {
  beforeEach(async () => {
    await chrome.storage.sync.clear();
    await chrome.storage.local.clear();
    await clearPrayerAlarms();
  });

  it('isFriday returns true on day index 5', () => {
    expect(isFriday(new Date(2026, 7, 21))).toBe(true); // Aug 21 2026 is Fri
    expect(isFriday(new Date(2026, 7, 22))).toBe(false);
  });

  it('shouldShowFridayPrompt is true on Friday without prior show', async () => {
    expect(await shouldShowFridayPrompt(new Date(2026, 7, 21, 10, 0))).toBe(true);
  });

  it('shouldShowFridayPrompt is false on non-Friday', async () => {
    expect(await shouldShowFridayPrompt(new Date(2026, 7, 22, 10, 0))).toBe(false);
  });

  it('shouldShowFridayPrompt is false when already shown today', async () => {
    await markFridayPromptShown('2026-08-21');
    expect(await shouldShowFridayPrompt(new Date(2026, 7, 21, 10, 0))).toBe(false);
  });

  it('reconcilePrayerAlarms clears stale alarms when prayer disabled', async () => {
    await savePrayer({ enabled: true });
    await schedulePrayerAlarms(new Date(2026, 7, 21, 0, 0));
    expect((await getScheduledPrayerAlarms()).length).toBe(15);
    await savePrayer({ enabled: false });
    await reconcilePrayerAlarms(new Date(2026, 7, 21, 0, 0));
    expect(await getScheduledPrayerAlarms()).toHaveLength(0);
  });

  it('greetingFor builds the expected 10-minute copy', () => {
    const g = greetingFor('fajr', '10', '04:30');
    expect(g.title).toBe('Fajr in 10 minutes');
    expect(g.message).toBe('Fajr prayer will begin at 4:30 AM.');
  });

  it('greetingFor builds the at-time copy', () => {
    const g = greetingFor('isha', '0', '20:00');
    expect(g.title).toBe('Isha Prayer');
    expect(g.message).toBe("It's time for Isha prayer.");
  });
});
```

### Test-fixture correction

**NOTE from the controller:** Task 4 found that the brief's `savePrayer({})` left `prayer.enabled` at its `false` default. The brief above writes `savePrayer({ enabled: true })` in the reconcile test for that reason. Use the code above verbatim (already corrected).

## Step 2: Verify failure then success

Run `npx vitest run src/background/prayer.test.ts` — initially the new `describe` block will fail (functions not yet implemented). After Step 3, all 15 tests should pass (8 from Task 4 + 7 new).

## Step 3: Append to `src/background/prayer.ts`

```ts
import { isoDate } from '@/utils';
import { getPrayerPromptState } from '@/storage/prayer';

/** True iff `date` falls on a Friday in the user's local time. */
export function isFriday(date: Date): boolean {
  return date.getDay() === 5;
}

/** True iff today is Friday and we have not yet acked for today. */
export async function shouldShowFridayPrompt(now: Date): Promise<boolean> {
  if (!isFriday(now)) return false;
  const state = await getPrayerPromptState();
  return state.lastFridayShown !== isoDate(now);
}

/**
 * Idempotent: prune stale tf-prayer-* alarms not in the desired
 * schedule, then call schedulePrayerAlarms() to (re)create the
 * right ones.
 */
export async function reconcilePrayerAlarms(now: Date = new Date()): Promise<void> {
  const desired = new Set<string>();
  const prayer = await getPrayer();
  if (prayer.enabled) {
    for (const id of ALL_PRAYERS) {
      for (const off of ALL_OFFSETS) {
        if (prayer.offsets[off]) desired.add(prayerAlarmName(id, off));
      }
    }
  }
  const existing = await getScheduledPrayerAlarms();
  for (const name of existing) {
    if (!desired.has(name)) await chrome.alarms.clear(name);
  }
  await schedulePrayerAlarms(now);
}

/** Format an HH:MM string as "h:MM AM/PM". */
function formatTime12h(time: string): string {
  const { hour, minute } = parseHHMM(time);
  const h12 = ((hour + 11) % 12) + 1;
  const ampm = hour < 12 ? 'AM' : 'PM';
  return `${h12}:${String(minute).padStart(2, '0')} ${ampm}`;
}

/** Title/message for the (prayer, offset) notification. */
export function greetingFor(
  prayer: PrayerId,
  offset: ReminderOffset,
  time: string,
): { title: string; message: string } {
  const timeFmt = formatTime12h(time);
  const name = prayer.charAt(0).toUpperCase() + prayer.slice(1);
  if (offset === '0') {
    return { title: `${name} Prayer`, message: `It's time for ${name} prayer.` };
  }
  return {
    title: `${name} in ${offset} minutes`,
    message: `${name} prayer will begin at ${timeFmt}.`,
  };
}
```

### Implementation note

`parseHHMM` already exists in `src/background/prayer.ts` from Task 4. `formatTime12h` is a private helper that reuses it. Do not duplicate `parseHHMM`.

## Step 4: Verify passing

`npx vitest run src/background/prayer.test.ts` → 15 tests pass.
`npm run typecheck` → passes.

## Step 5: Commit

```bash
git add src/background/prayer.ts src/background/prayer.test.ts
git commit -m "feat(prayer): reconcile + Friday detection + greeting builder"
```

## Done means

- 4 new exports added to `src/background/prayer.ts`: `isFriday`, `shouldShowFridayPrompt`, `reconcilePrayerAlarms`, `greetingFor`.
- 7 new tests appended to the existing test file; all 15 pass.
- One commit, message above.
- No other files touched.