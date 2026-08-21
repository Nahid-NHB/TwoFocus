# Task 7 Brief — Background wiring + message handlers

## Context

Task 6 finished the dispatch layer (`dispatchPrayerNotification`, `handlePrayerAlarm`, `registerPrayerAlarms`). Task 7 wires prayer into the existing background entrypoint: extend `BackgroundMessage` with prayer cases, add the handlers (`handlePrayerStatusMessage`, `handleFridayAck`, `firePrayerTestNotification`), and register prayer alarms + settings watcher in `src/background/index.ts`.

After this task, the popup can call `tf:prayer-status` and the Friday page can call `tf:friday-ack`, both verified through background handlers.

## Files

- Modify: `src/lib/messaging.ts` — add 4 prayer message cases + `PrayerStatusResponse` export.
- Modify: `src/background/prayer.ts` — append 3 message-handler helpers.
- Modify: `src/background/prayer.test.ts` — append a new `describe` block with 3 tests.
- Modify: `src/background/index.ts` — wire prayer alarms, settings watcher, and 3 message cases.

## Step 1: Extend `src/lib/messaging.ts`

Current relevant imports at top of `BackgroundMessage` block: `import type { ... } from './types';` (verify by reading the file). Update the import to also bring in `PrayerTimes, PrayerSettings`.

Add to the `BackgroundMessage` union (before the closing `;` of the union):

```ts
  | { type: 'tf:prayer-status' }
  | { type: 'tf:friday-ack'; action: 'keep' }
  | { type: 'tf:friday-ack'; action: 'update'; times: PrayerTimes }
  | { type: 'tf:prayer-test' };
```

Add a separate exported interface (place after the `BackgroundMessage` union, before `RuntimeBroadcast`):

```ts
export interface PrayerStatusResponse {
  shouldShowFridayPrompt: boolean;
  prayer: PrayerSettings;
}
```

## Step 2: Append tests to `src/background/prayer.test.ts`

Append after the existing `describe('prayer alarm dispatch', ...)` block. **The brief above already wrote `getPrayerPromptState` usage — note that the test file does NOT currently import `getPrayerPromptState` at the top of the existing tests; the brief's third test uses `getPrayerPromptState()`.** So add `getPrayerPromptState` to the dynamic import line for `markFridayPromptShown`:

```ts
const { handlePrayerStatusMessage, handleFridayAck } = await import('./prayer');
const { markFridayPromptShown, getPrayerPromptState } = await import('@/storage/prayer');

describe('background message handler (prayer)', () => {
  beforeEach(async () => {
    await chrome.storage.sync.clear();
    await chrome.storage.local.clear();
    await clearPrayerAlarms();
  });

  it('tf:prayer-status returns shouldShowFridayPrompt=true on a Friday without prior ack', async () => {
    const result = await handlePrayerStatusMessage(new Date(2026, 7, 21, 10, 0));
    expect(result.shouldShowFridayPrompt).toBe(true);
  });

  it('tf:friday-ack keep stamps today', async () => {
    await handleFridayAck('keep', new Date(2026, 7, 21, 10, 0));
    expect((await getPrayerPromptState()).lastFridayShown).toBe('2026-08-21');
  });

  it('tf:friday-ack update patches times and stamps today', async () => {
    await handleFridayAck(
      'update',
      new Date(2026, 7, 21, 10, 0),
      { fajr: '04:30', dhuhr: '13:15', asr: '16:45', maghrib: '18:30', isha: '20:00' },
    );
    const p = await getPrayer();
    expect(p.times.fajr).toBe('04:30');
    expect(p.times.dhuhr).toBe('13:15');
    expect((await getPrayerPromptState()).lastFridayShown).toBe('2026-08-21');
  });
});
```

### Test-fixture note

The handlePrayerStatusMessage test calls `shouldShowFridayPrompt` which reads `lastFridayShown` from storage.local — the `beforeEach` clears it, so this is fine. No `enabled: true` issue here since we're testing the Friday-ack path, not the scheduler path.

## Step 3: Append to `src/background/prayer.ts`

Append after the existing `registerPrayerAlarms` block:

```ts
import { savePrayer, markFridayPromptShown } from '@/storage/prayer';
import type { PrayerStatusResponse } from '@/lib/messaging';
import type { PrayerTimes } from '@/lib/types';

/**
 * Compute the prayer-status payload the popup needs to decide whether
 * to redirect to the Friday page.
 */
export async function handlePrayerStatusMessage(now: Date): Promise<PrayerStatusResponse> {
  const [prayer, shouldShow] = await Promise.all([getPrayer(), shouldShowFridayPrompt(now)]);
  return { shouldShowFridayPrompt: shouldShow, prayer };
}

/**
 * Friday-page ack. `action='keep'` only stamps the date. `action='update'`
 * also patches the times and reschedules alarms via the storage watch.
 */
export async function handleFridayAck(
  action: 'keep' | 'update',
  now: Date,
  times?: PrayerTimes,
): Promise<void> {
  const today = isoDate(now);
  if (action === 'update' && times) {
    await savePrayer({ times });
  }
  await markFridayPromptShown(today);
}

/** Fire a one-shot test notification (Fajr at "now + 10 min"). */
export async function firePrayerTestNotification(): Promise<void> {
  await dispatchPrayerNotification('fajr', '10');
}
```

### Implementation note

`savePrayer` is already exported from `@/storage/prayer`. `markFridayPromptShown` likewise. `getPrayer`, `shouldShowFridayPrompt`, `dispatchPrayerNotification`, `isoDate` already in module scope. No new imports beyond what the brief specifies above.

## Step 4: Wire into `src/background/index.ts`

Current relevant snippets from the file (already read by you):

```ts
import type { BackgroundMessage } from '@/lib/messaging';
import { addToQueue, bumpStats, getQueue, markListened, removeFromQueue } from '@/storage/local';
import { registerBlocker } from './blocker';
import { createContextMenus, registerContextMenuHandler } from './context-menus';
import { registerPomodoroAlarms, startPomodoro, stopPomodoro, advancePomodoro, updateBadge } from './pomodoro';

// onInstalled:
chrome.runtime.onInstalled.addListener((details) => {
  createContextMenus();
  if (details.reason === 'install') {
    void chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  }
});

// onStartup:
chrome.runtime.onStartup.addListener(() => {
  void updateBadge();
});

// bottom of file:
registerPomodoroAlarms();
registerBlocker();
registerContextMenuHandler();
void updateBadge();
```

### Changes

1. **Update the import block** at the top to add the prayer wiring:

```ts
import {
  registerPrayerAlarms,
  reconcilePrayerAlarms,
  handlePrayerStatusMessage,
  handleFridayAck,
  firePrayerTestNotification,
} from './prayer';
import { watchSettings } from '@/storage/settings';
```

2. **Update `onInstalled`** to reconcile prayer alarms:

```ts
chrome.runtime.onInstalled.addListener((details) => {
  createContextMenus();
  void reconcilePrayerAlarms();
  if (details.reason === 'install') {
    void chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  }
});
```

3. **Update `onStartup`** to reconcile:

```ts
chrome.runtime.onStartup.addListener(() => {
  void updateBadge();
  void reconcilePrayerAlarms();
});
```

4. **Add at module scope, just before the existing `registerPomodoroAlarms();` line**:

```ts
// Reconcile prayer alarms whenever the prayer slice of settings changes.
watchSettings((settings) => {
  if (settings.prayer) void reconcilePrayerAlarms();
});

registerPrayerAlarms();
```

5. **Add new cases in the `chrome.runtime.onMessage.addListener` switch** before `default:`:

```ts
    case 'tf:prayer-status': {
      void handlePrayerStatusMessage(new Date()).then((res) => sendResponse(res));
      return true;
    }
    case 'tf:friday-ack': {
      void handleFridayAck(
        message.action,
        new Date(),
        message.action === 'update' ? message.times : undefined,
      ).then(() => sendResponse(true));
      return true;
    }
    case 'tf:prayer-test': {
      void firePrayerTestNotification().then(() => sendResponse(true));
      return true;
    }
```

## Step 5: Verify passing

`npx vitest run src/background/prayer.test.ts` → 24 tests pass (21 existing + 3 new).
`npm run typecheck` → passes (verify the new BackgroundMessage union members and PrayerStatusResponse export).
`npm test` → full suite passes.

## Step 6: Commit

```bash
git add src/lib/messaging.ts src/background/prayer.ts src/background/prayer.test.ts src/background/index.ts
git commit -m "feat(prayer): background wiring + message handlers"
```

## Done means

- 4 new `BackgroundMessage` cases: `tf:prayer-status`, `tf:friday-ack` (keep/update), `tf:prayer-test`.
- New `PrayerStatusResponse` interface exported.
- 3 new exports on `src/background/prayer.ts`: `handlePrayerStatusMessage`, `handleFridayAck`, `firePrayerTestNotification`.
- 3 new tests appended; all 24 in `prayer.test.ts` pass.
- `src/background/index.ts` wires prayer into onInstalled/onStartup, registers alarms, watches settings, and handles 3 new message cases.
- One commit, message above.
- No other files touched.
