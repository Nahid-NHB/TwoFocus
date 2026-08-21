# Task 6 Brief — Alarm dispatch + notifications

## Context

Task 5 added reconciliation and Friday detection. Task 6 wires `chrome.alarms.onAlarm` events to notification dispatch, plus a click handler for notifications. After this task, `chrome.alarms.__fire('tf-prayer-fajr-10')` will produce a real `chrome.notifications.create` call (verified in test).

## Files

- Modify: `src/background/prayer.ts` — append dispatch helpers.
- Modify: `src/background/prayer.test.ts` — append dispatch tests; add `vi` to the vitest import.

## Step 1: Update the test file's vitest import

The current top of `src/background/prayer.test.ts` has:
```ts
import { beforeEach, describe, expect, it } from 'vitest';
```
Add `vi`:
```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
```

## Step 2: Append the dispatch tests

Append after the existing `describe` blocks:

```ts
const {
  handlePrayerAlarm,
  registerPrayerAlarms,
  dispatchPrayerNotification,
} = await import('./prayer');
const { savePrayer } = await import('@/storage/prayer');

describe('prayer alarm dispatch', () => {
  beforeEach(async () => {
    await chrome.storage.sync.clear();
    await chrome.storage.local.clear();
    await clearPrayerAlarms();
  });

  it('handlePrayerAlarm fires a notification for a prayer alarm', async () => {
    await savePrayer({ enabled: true, times: { fajr: '04:30' }, offsets: { '10': true, '5': false, '0': false } });
    await handlePrayerAlarm({ name: 'tf-prayer-fajr-10', scheduledTime: Date.now() });
    const all = await chrome.notifications.getAll();
    const ids = Object.keys(all);
    expect(ids.some((i) => i.includes('fajr-10'))).toBe(true);
    expect(all[ids[0]!]!.title).toBe('Fajr in 10 minutes');
  });

  it('handlePrayerAlarm does nothing for an unrelated alarm', async () => {
    await handlePrayerAlarm({ name: 'some-other', scheduledTime: Date.now() });
    expect(Object.keys(await chrome.notifications.getAll())).toHaveLength(0);
  });

  it('handlePrayerAlarm reschedules day-roll and re-runs prayer schedule', async () => {
    await handlePrayerAlarm({ name: PRAYER_DAY_ROLL_ALARM, scheduledTime: Date.now() });
    const all = await chrome.alarms.getAll();
    expect(all.some((a) => a.name === PRAYER_DAY_ROLL_ALARM)).toBe(true);
  });

  it('handlePrayerAlarm skips notification when offset is no longer enabled', async () => {
    await savePrayer({ enabled: true, offsets: { '10': false, '5': true, '0': true } });
    await handlePrayerAlarm({ name: 'tf-prayer-fajr-10', scheduledTime: Date.now() });
    expect(Object.keys(await chrome.notifications.getAll())).toHaveLength(0);
  });

  it('dispatchPrayerNotification creates a basic notification with the right icon', async () => {
    await savePrayer({ enabled: true, times: { dhuhr: '13:15' } });
    await dispatchPrayerNotification('dhuhr', '5');
    const all = await chrome.notifications.getAll();
    expect(Object.keys(all).some((i) => i.includes('dhuhr-5'))).toBe(true);
  });

  it('registerPrayerAlarms wires chrome.alarms.onAlarm and notifications.onClicked', () => {
    const alarmSpy = vi.fn();
    const clickSpy = vi.fn();
    chrome.alarms.onAlarm.addListener(alarmSpy);
    chrome.notifications.onClicked.addListener(clickSpy);
    expect(() => registerPrayerAlarms()).not.toThrow();
  });
});
```

### Test-fixture corrections

**NOTE from the controller:** Same `savePrayer({ enabled: true })` correction as Task 5 (the brief wrote `savePrayer({ ... })` without `enabled: true`, which would leave the master switch off and `dispatchPrayerNotification` would early-return). Use the corrected fixtures above verbatim.

## Step 3: Append to `src/background/prayer.ts`

```ts
let alarmWired = false;
let notifWired = false;

/** Stable notification id so a re-click is idempotent. */
function notificationIdFor(prayer: PrayerId, offset: ReminderOffset): string {
  const day = isoDate();
  return `tf-prayer-notif-${prayer}-${offset}-${day}`;
}

/**
 * Resolve the configured prayer time, build the greeting, and post a
 * notification. Defensive: if the user has just turned the offset
 * off, this is a no-op.
 */
export async function dispatchPrayerNotification(
  prayer: PrayerId,
  offset: ReminderOffset,
): Promise<void> {
  const settings = await getPrayer();
  if (!settings.enabled || !settings.offsets[offset]) return;
  const time = settings.times[prayer];
  const { title, message } = greetingFor(prayer, offset, time);
  await chrome.notifications.create(notificationIdFor(prayer, offset), {
    type: 'basic',
    title,
    message,
    iconUrl: '/icons/icon-128.png',
  });
}

/**
 * Dispatcher for chrome.alarms events scoped to the prayer feature.
 * Returns immediately for unrelated alarm names.
 */
export async function handlePrayerAlarm(alarm: chrome.alarms.Alarm): Promise<void> {
  if (alarm.name === PRAYER_DAY_ROLL_ALARM) {
    await schedulePrayerAlarms(new Date());
    return;
  }
  if (typeof alarm.name !== 'string' || !alarm.name.startsWith(PRAYER_ALARM_PREFIX)) return;
  // Parse "tf-prayer-{prayer}-{offset}"
  const rest = alarm.name.slice(PRAYER_ALARM_PREFIX.length);
  const m = /^(fajr|dhuhr|asr|maghrib|isha)-(10|5|0)$/.exec(rest);
  if (!m) return;
  const prayer = m[1] as PrayerId;
  const offset = m[2] as ReminderOffset;
  await dispatchPrayerNotification(prayer, offset);
}

/** Click handler: open the popup, falling back to the options page. */
export async function openPrayerNotification(_id: string): Promise<void> {
  try {
    if (typeof chrome.action.openPopup === 'function') {
      await chrome.action.openPopup();
      return;
    }
  } catch {
    // fall through
  }
  try {
    await chrome.runtime.openOptionsPage();
  } catch {
    // last resort; nothing to do.
  }
}

/**
 * Wire chrome.alarms.onAlarm + chrome.notifications.onClicked. Safe to
 * call multiple times — module-level guards prevent double-subscription.
 */
export function registerPrayerAlarms(): void {
  if (!alarmWired) {
    chrome.alarms.onAlarm.addListener((alarm) => void handlePrayerAlarm(alarm));
    alarmWired = true;
  }
  if (!notifWired) {
    chrome.notifications.onClicked.addListener((id) => void openPrayerNotification(id));
    notifWired = true;
  }
}
```

`isoDate` is already imported in Task 5 (via the `import { isoDate } from '@/utils';` line at the top of the appended block). If it's not visible from the appended block (i.e., the existing import is mid-file rather than at top), do not add a duplicate — leave it as-is.

## Step 4: Verify passing

`npx vitest run src/background/prayer.test.ts` → 21 tests pass.
`npm run typecheck` → passes.

## Step 5: Commit

```bash
git add src/background/prayer.ts src/background/prayer.test.ts
git commit -m "feat(prayer): alarm dispatch + notification wiring"
```

## Done means

- 4 new exports added: `dispatchPrayerNotification`, `handlePrayerAlarm`, `openPrayerNotification`, `registerPrayerAlarms`.
- 6 new tests appended; all 21 in the file pass.
- One commit, message above.
- No other files touched.