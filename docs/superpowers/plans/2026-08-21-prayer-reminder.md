# Prayer Reminder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a daily prayer reminder feature to TwoFocus — five editable prayer times, three configurable offsets (10/5/at), and a weekly Friday review prompt.

**Architecture:** Settings live in `chrome.storage.sync` under the existing `tf-settings` key as a new `prayer` field. A new `chrome.storage.local` key `tf-prayer-state` tracks the last-shown Friday date. The MV3 service worker (`src/background/prayer.ts`) owns alarm scheduling, notification dispatch, and Friday prompt eligibility. Friday-prompt UI lives in a new extension page `prayer-friday.html`. Editor lives in the existing options page as a new section.

**Tech Stack:** Manifest V3, TypeScript, React 18, Zustand (existing), Tailwind v4 (existing), Vitest + `@types/chrome`, `lucide-react` (existing).

**Spec:** `docs/superpowers/specs/2026-08-21-prayer-reminder-design.md`

## Global Constraints

- Storage-version migration: bump `SETTINGS_VERSION` from 1 to 2; new `prayer` field is filled by `deepMerge(DEFAULT_SETTINGS, stored)` — no migration code needed (matches existing convention).
- Manifest: add `"notifications"` permission. Existing `alarms` permission is already present.
- Vite: add `prayer-friday: resolve(__dirname, 'prayer-friday.html')` to rollup `input`.
- Naming: alarm names follow `${PREFIX}${prayer}-${offset}`; storage keys under `tf-*` prefix.
- All new TypeScript files use the existing `@/...` alias import (vite + tsconfig already configured).
- Tests use Vitest with the existing `installChromeMock()` helper from `src/test/chrome-mock.ts`. The mock must be extended to cover `chrome.alarms`, `chrome.notifications`, `chrome.action.openPopup`, `chrome.tabs.create`, and `chrome.runtime.openOptionsPage` (see Task 1).
- Lint/typecheck/test all run on each commit via the existing husky pre-commit hook — keep each commit green.
- "Friday" means the user's local timezone, computed via `new Date().getDay() === 5`.
- Times stored as 24h `"HH:MM"` strings internally; rendered as 12h in UI.

---

## File Structure

### New files
| Path | Responsibility |
|---|---|
| `src/storage/prayer.ts` | Read/write prayer settings + prompt state. Pure helpers, no chrome.alarms side effects. |
| `src/background/prayer.ts` | Alarm scheduling, notification dispatch, Friday detection. Imports `src/storage/prayer.ts` and `src/storage/settings.ts`. |
| `src/hooks/use-prayer.ts` | React hook exposing live `PrayerSettings` + computed next-prayer info. |
| `src/options/prayer-section.tsx` | Options page "Prayer reminder" section card. |
| `prayer-friday.html` | HTML entry for the Friday prompt page. |
| `src/prayer-friday/main.tsx` | React mount. |
| `src/prayer-friday/App.tsx` | Friday prompt UI (Update / Keep). |
| `src/storage/prayer.test.ts` | Storage helper unit tests. |
| `src/background/prayer.test.ts` | Alarm scheduling + Friday logic unit tests. |

### Modified files
| Path | Change |
|---|---|
| `public/manifest.json` | Add `"notifications"` permission. |
| `vite.config.ts` | Add `prayer-friday` rollup input. |
| `src/lib/types.ts` | Add types, `prayer` field on `Settings`. |
| `src/lib/defaults.ts` | Add `DEFAULT_PRAYER_SETTINGS`. |
| `src/storage/settings.ts` | Bump `SETTINGS_VERSION` to 2. |
| `src/lib/messaging.ts` | Extend `BackgroundMessage` union. |
| `src/background/index.ts` | Register prayer alarms + Friday flow + message handler. |
| `src/options/App.tsx` | Add `prayer` section. |
| `src/popup/App.tsx` | Friday redirect + next-prayer card. |
| `src/test/chrome-mock.ts` | Mock `alarms`, `notifications`, `action.openPopup`, `tabs.create`, `runtime.openOptionsPage`. |

---

## Task 1: Extend Chrome mock for tests

**Files:**
- Modify: `src/test/chrome-mock.ts`

**Interfaces:**
- Produces: `installChromeMock()` returns an object whose `chrome` global now has `alarms`, `notifications`, `action`, `tabs.create`, `runtime.openOptionsPage`. Tests in later tasks rely on this.

**Why first:** Every storage/alarm/notification test depends on this mock surface. Building it now unblocks Task 4 (storage tests), Task 9 (alarm tests), and Task 14 (background tests).

- [ ] **Step 1: Read existing mock and surrounding tests**

Run: read `src/test/chrome-mock.ts` and one existing test file (`src/storage/local.test.ts`) so the next step matches the current style.

- [ ] **Step 2: Replace `src/test/chrome-mock.ts` with the extended mock**

The current mock provides `storage.sync`, `storage.local`, `storage.session`, `runtime.getURL`, `runtime.sendMessage`, `runtime.onMessage`, `tabs.query`, `tabs.sendMessage`. Add the missing APIs and a tiny `tabs.create` recorder. Implementation:

```ts
import { vi } from 'vitest';

/**
 * Minimal chrome.* mock for unit tests. Storage areas are in-memory
 * maps; onChanged fires synchronously like the real API (per area).
 */

type Listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void;

function makeArea(name: string, listeners: Set<Listener>) {
  const data = new Map<string, unknown>();
  return {
    data,
    get: vi.fn(async (keys?: string | string[]) => {
      const out: Record<string, unknown> = {};
      const list = keys === undefined ? [...data.keys()] : Array.isArray(keys) ? keys : [keys];
      for (const k of list) if (data.has(k)) out[k] = data.get(k);
      return out;
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: data.get(k), newValue: v };
        data.set(k, v);
      }
      for (const l of listeners) l(changes, name);
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) data.delete(k);
    }),
    clear: vi.fn(async () => data.clear()),
  };
}

export function installChromeMock() {
  const listeners = new Set<Listener>();
  const sync = makeArea('sync', listeners);
  const local = makeArea('local', listeners);
  const session = makeArea('session', listeners);

  // ---- alarms ----
  const alarms = new Map<string, chrome.alarms.AlarmCreateInfo & { scheduledAt: number }>();
  const alarmListeners = new Set<(alarm: chrome.alarms.Alarm) => void>();
  const chromeAlarms = {
    create: vi.fn(async (name: string, info: chrome.alarms.AlarmCreateInfo) => {
      alarms.set(name, { ...info, scheduledAt: info.when ?? Date.now() });
    }),
    clear: vi.fn(async (name: string) => {
      alarms.delete(name);
    }),
    get: vi.fn(async (name: string) => alarms.get(name)),
    getAll: vi.fn(async () => [...alarms.entries()].map(([name, info]) => ({
      name,
      scheduledTime: info.scheduledAt,
      periodInMinutes: info.periodInMinutes,
    }))),
    onAlarm: {
      addListener: (l: (a: chrome.alarms.Alarm) => void) => alarmListeners.add(l),
      removeListener: (l: (a: chrome.alarms.Alarm) => void) => alarmListeners.delete(l),
    },
    /** Test helper: fire an alarm by name. */
    __fire: (name: string) => {
      const info = alarms.get(name);
      if (!info) return;
      const cb = (handler: (a: chrome.alarms.Alarm) => void) =>
        handler({ name, scheduledTime: info.scheduledAt, periodInMinutes: info.periodInMinutes });
      [...alarmListeners].forEach(cb);
    },
  };

  // ---- notifications ----
  const notifications = new Map<string, chrome.notifications.NotificationOptions>();
  const notifClickListeners = new Set<(id: string) => void>();
  const notifButtonListeners = new Set<(id: string, idx: number) => void>();
  const chromeNotifications = {
    create: vi.fn(async (id: string, options: chrome.notifications.NotificationOptions) => {
      notifications.set(id, options);
      return id;
    }),
    clear: vi.fn(async (id: string) => notifications.delete(id)),
    getAll: vi.fn(async () => Object.fromEntries(notifications)),
    onClicked: {
      addListener: (l: (id: string) => void) => notifClickListeners.add(l),
      removeListener: (l: (id: string) => void) => notifClickListeners.delete(l),
    },
    onButtonClicked: {
      addListener: (l: (id: string, idx: number) => void) => notifButtonListeners.add(l),
      removeListener: (l: (id: string, idx: number) => void) => notifButtonListeners.delete(l),
    },
  };

  const chromeMock = {
    storage: {
      sync,
      local,
      session,
      onChanged: {
        addListener: (l: Listener) => listeners.add(l),
        removeListener: (l: Listener) => listeners.delete(l),
      },
    },
    runtime: {
      getURL: (path: string) => `chrome-extension://test-id/${path}`,
      sendMessage: vi.fn(async () => undefined),
      openOptionsPage: vi.fn(async () => undefined),
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      onStartup: { addListener: vi.fn(), removeListener: vi.fn() },
      onInstalled: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    tabs: {
      query: vi.fn(async () => []),
      sendMessage: vi.fn(async () => undefined),
      create: vi.fn(async () => ({ id: 1 })),
    },
    action: {
      setBadgeText: vi.fn(async () => undefined),
      setBadgeBackgroundColor: vi.fn(async () => undefined),
      openPopup: vi.fn(async () => undefined),
    },
    alarms: chromeAlarms,
    notifications: chromeNotifications,
  };

  vi.stubGlobal('chrome', chromeMock);
  return chromeMock;
}
```

- [ ] **Step 3: Run the existing test suite to confirm nothing broke**

Run: `npm test`
Expected: same passing count as before (currently 39 tests across 6 files).

- [ ] **Step 4: Commit**

```bash
git add src/test/chrome-mock.ts
git commit -m "test: extend chrome mock with alarms, notifications, action"
```

---

## Task 2: Add prayer domain types

**Files:**
- Modify: `src/lib/types.ts`

**Interfaces:**
- Produces (consumed by every later task):
  - `PrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'`
  - `ReminderOffset = '10' | '5' | '0'` (string keys to keep JSON tidy)
  - `PrayerTimes { fajr, dhuhr, asr, maghrib, isha: string }` (each `"HH:MM"`)
  - `PrayerSettings { enabled: boolean; times: PrayerTimes; offsets: { '10': boolean; '5': boolean; '0': boolean } }`
  - `PrayerPromptState { lastFridayShown: string | null }`
  - New field on `Settings`: `prayer: PrayerSettings`

- [ ] **Step 1: Edit `src/lib/types.ts` to add types**

Append at the end of the file (after the `A11yReport` interface, before any closing brackets):

```ts
// ---------------------------------------------------------------------------
// Prayer reminder
// ---------------------------------------------------------------------------

export type PrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type ReminderOffset = '10' | '5' | '0';

/** 24h "HH:MM". UI renders as 12h. */
export interface PrayerTimes {
  fajr: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface PrayerSettings {
  enabled: boolean;
  times: PrayerTimes;
  /** Each offset is independently enabled. */
  offsets: { '10': boolean; '5': boolean; '0': boolean };
}

/** Stored under chrome.storage.local key 'tf-prayer-state'. */
export interface PrayerPromptState {
  /** ISO date 'YYYY-MM-DD' of the most recent Friday the prompt was shown. */
  lastFridayShown: string | null;
}
```

Then add `prayer: PrayerSettings;` to the `Settings` interface, immediately after `timer: TimerSettings;`.

- [ ] **Step 2: Bump settings version and add defaults**

Modify `src/storage/settings.ts`:

```ts
export const SETTINGS_VERSION = 2;
```

Modify `src/lib/defaults.ts` — add at the bottom (before any future additions; not inside the catch-all):

```ts
import type { PrayerSettings } from './types';

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  enabled: false,
  times: { fajr: '05:00', dhuhr: '13:00', asr: '16:30', maghrib: '18:30', isha: '20:00' },
  offsets: { '10': true, '5': true, '0': true },
};
```

Then merge into `DEFAULT_SETTINGS`:

```ts
export const DEFAULT_SETTINGS: Settings = {
  // ...
  timer: { ... },
  prayer: DEFAULT_PRAYER_SETTINGS,
};
```

- [ ] **Step 3: Run typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Run existing tests**

Run: `npm test`
Expected: same 39 passing (the new `prayer` field gets merged in via `deepMerge`).

- [ ] **Step 5: Commit**

```bash
git add src/lib/types.ts src/lib/defaults.ts src/storage/settings.ts
git commit -m "feat(prayer): domain types, defaults, settings v2"
```

---

## Task 3: Add prayer storage helpers

**Files:**
- Create: `src/storage/prayer.ts`
- Test: `src/storage/prayer.test.ts`

**Interfaces:**
- Produces:
  - `getPrayer(): Promise<PrayerSettings>` — reads from `chrome.storage.sync.tf-settings.prayer` (deepMerged with `DEFAULT_PRAYER_SETTINGS`).
  - `savePrayer(patch: DeepPartial<PrayerSettings>): Promise<PrayerSettings>` — patches `tf-settings.prayer`.
  - `getPrayerPromptState(): Promise<PrayerPromptState>`
  - `markFridayPromptShown(date: string): Promise<void>`
  - `clearFridayPromptState(): Promise<void>` (test helper)

These functions are *only* for the prayer feature; they read/write under the existing `tf-settings` key for the config and the new `tf-prayer-state` key for prompt state.

- [ ] **Step 1: Write the failing test**

Create `src/storage/prayer.test.ts`:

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

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/storage/prayer.test.ts`
Expected: FAIL — `./prayer` module not found.

- [ ] **Step 3: Implement `src/storage/prayer.ts`**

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

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/storage/prayer.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add src/storage/prayer.ts src/storage/prayer.test.ts
git commit -m "feat(prayer): storage helpers + tests"
```

---

## Task 4: Add prayer scheduling primitives

**Files:**
- Create: `src/background/prayer.ts` (initial version with pure scheduling functions; full notification/Friday behavior comes in Task 6)
- Test: `src/background/prayer.test.ts` (initial scheduling tests)

**Interfaces:**
- Produces:
  - `PRAYER_ALARM_PREFIX = 'tf-prayer-'`
  - `PRAYER_DAY_ROLL_ALARM = 'tf-prayer-day-roll'`
  - `prayerAlarmName(prayer: PrayerId, offset: ReminderOffset): string`
  - `nextOccurrence(timeHHMM: string, offsetMinutes: number, now: Date): Date` — returns the next absolute Date when (HH:MM - offset) > now; else tomorrow same wall-time.
  - `schedulePrayerAlarms(now?: Date): Promise<void>` — schedules up to 15 alarms plus the day-roll alarm.
  - `scheduleDayRollAlarm(now?: Date): Promise<void>`
  - `getScheduledPrayerAlarms(): Promise<string[]>` — names of currently-scheduled prayer alarms.
  - `clearPrayerAlarms(): Promise<void>` — removes all `tf-prayer-*` alarms.

These are pure-ish (depend only on `chrome.alarms` and `getPrayer()`). No notifications here.

- [ ] **Step 1: Write failing tests for scheduling primitives**

Create `src/background/prayer.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { installChromeMock } from '@/test/chrome-mock';

installChromeMock();

const {
  PRAYER_ALARM_PREFIX,
  PRAYER_DAY_ROLL_ALARM,
  prayerAlarmName,
  nextOccurrence,
  schedulePrayerAlarms,
  scheduleDayRollAlarm,
  getScheduledPrayerAlarms,
  clearPrayerAlarms,
} = await import('./prayer');
const { savePrayer } = await import('@/storage/prayer');

function at(h: number, m: number, dayOffset = 0): Date {
  const d = new Date(2026, 7, 21, h, m, 0, 0); // Friday Aug 21 2026
  d.setDate(d.getDate() + dayOffset);
  return d;
}

describe('prayer scheduling primitives', () => {
  beforeEach(async () => {
    await chrome.storage.sync.clear();
    await chrome.storage.local.clear();
    await clearPrayerAlarms();
  });

  it('prayerAlarmName composes correctly', () => {
    expect(prayerAlarmName('fajr', '10')).toBe('tf-prayer-fajr-10');
    expect(prayerAlarmName('isha', '0')).toBe('tf-prayer-isha-0');
  });

  it('nextOccurrence returns today when the offset moment is in the future', () => {
    const now = at(1, 0); // 1:00 AM
    // Fajr at 04:30; 10-min reminder fires at 04:20 — still in the future at 1:00 AM.
    const next = nextOccurrence('04:30', 10, now);
    expect(next.getDate()).toBe(now.getDate());
    expect(next.getHours()).toBe(4);
    expect(next.getMinutes()).toBe(20);
  });

  it('nextOccurrence rolls to tomorrow when the offset moment is in the past', () => {
    const now = at(12, 0);
    // Dhuhr at 13:00; 10-min reminder fires at 12:50 — already past noon.
    const next = nextOccurrence('13:00', 10, now);
    expect(next.getDate()).toBe(now.getDate() + 1);
    expect(next.getHours()).toBe(12);
    expect(next.getMinutes()).toBe(50);
  });

  it('schedulePrayerAlarms creates up to 15 prayer alarms when all enabled', async () => {
    await savePrayer({});
    await schedulePrayerAlarms(at(0, 0));
    const names = await getScheduledPrayerAlarms();
    expect(names).toHaveLength(15);
    expect(new Set(names).size).toBe(15);
    names.forEach((n) => expect(n.startsWith(PRAYER_ALARM_PREFIX)).toBe(true));
  });

  it('schedulePrayerAlarms respects disabled offsets', async () => {
    await savePrayer({ offsets: { '10': false } });
    await schedulePrayerAlarms(at(0, 0));
    const names = await getScheduledPrayerAlarms();
    expect(names).toHaveLength(10);
    expect(names.every((n) => !n.endsWith('-10'))).toBe(true);
  });

  it('schedulePrayerAlarms is idempotent (no duplicates on re-run)', async () => {
    await savePrayer({});
    await schedulePrayerAlarms(at(0, 0));
    await schedulePrayerAlarms(at(0, 0));
    expect(await getScheduledPrayerAlarms()).toHaveLength(15);
  });

  it('scheduleDayRollAlarm sets the day-roll alarm', async () => {
    await scheduleDayRollAlarm(at(12, 0, 0));
    const all = await chrome.alarms.getAll();
    const roll = all.find((a) => a.name === PRAYER_DAY_ROLL_ALARM);
    expect(roll).toBeDefined();
  });

  it('clearPrayerAlarms removes every tf-prayer-* alarm', async () => {
    await savePrayer({});
    await schedulePrayerAlarms(at(0, 0));
    await clearPrayerAlarms();
    expect(await getScheduledPrayerAlarms()).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/background/prayer.test.ts`
Expected: FAIL — `./prayer` module not found.

- [ ] **Step 3: Implement `src/background/prayer.ts` (initial)**

```ts
import type { PrayerId, ReminderOffset } from '@/lib/types';
import { getPrayer } from '@/storage/prayer';

/**
 * Prayer reminder scheduler. Lives in the MV3 service worker so
 * chrome.alarms persists across service-worker suspensions.
 */

export const PRAYER_ALARM_PREFIX = 'tf-prayer-';
export const PRAYER_DAY_ROLL_ALARM = 'tf-prayer-day-roll';

export const ALL_PRAYERS: readonly PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const ALL_OFFSETS: readonly ReminderOffset[] = ['10', '5', '0'];
const ALL_PRAYER_OFFSETS: ReadonlyArray<{ prayer: PrayerId; offset: ReminderOffset }> =
  ALL_PRAYERS.flatMap((prayer) => ALL_OFFSETS.map((offset) => ({ prayer, offset })));

export function prayerAlarmName(prayer: PrayerId, offset: ReminderOffset): string {
  return `${PRAYER_ALARM_PREFIX}${prayer}-${offset}`;
}

/** Parse "HH:MM" into {hour, minute}, throwing on bad input. */
function parseHHMM(time: string): { hour: number; minute: number } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) throw new Error(`Invalid HH:MM time: ${time}`);
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error(`Out-of-range HH:MM time: ${time}`);
  }
  return { hour, minute };
}

/**
 * Return the next absolute Date at which the (prayerTime - offset) moment
 * falls strictly after `now`. If the moment for today is in the past or
 * exactly equal to now, roll to tomorrow.
 */
export function nextOccurrence(timeHHMM: string, offsetMinutes: number, now: Date): Date {
  const { hour, minute } = parseHHMM(timeHHMM);
  const totalMinutes = hour * 60 + minute - offsetMinutes;
  // Normalize negative or >= 1440 values into [0, 1440).
  const normMinutes = ((totalMinutes % 1440) + 1440) % 1440;
  const candidate = new Date(now);
  candidate.setHours(Math.floor(normMinutes / 60), normMinutes % 60, 0, 0);
  if (candidate.getTime() <= now.getTime()) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate;
}

/**
 * Re-create every prayer alarm based on current settings. Idempotent.
 * Optionally accepts `now` to make tests deterministic.
 */
export async function schedulePrayerAlarms(now: Date = new Date()): Promise<void> {
  const prayer = await getPrayer();
  for (const { prayer: id, offset } of ALL_PRAYER_OFFSETS) {
    const name = prayerAlarmName(id, offset);
    if (!prayer.enabled || !prayer.offsets[offset]) {
      await chrome.alarms.clear(name);
      continue;
    }
    const offsetMin = offset === '0' ? 0 : offset === '5' ? 5 : 10;
    const when = nextOccurrence(prayer.times[id], offsetMin, now).getTime();
    await chrome.alarms.clear(name);
    await chrome.alarms.create(name, { when });
  }
  await scheduleDayRollAlarm(now);
}

/**
 * Schedule (or reschedule) the alarm that re-arms next-day reminders
 * at local midnight + 30 seconds. Idempotent.
 */
export async function scheduleDayRollAlarm(now: Date = new Date()): Promise<void> {
  const next = new Date(now);
  next.setHours(24, 0, 30, 0); // today midnight + 30s. If past, setHours auto-rolls to tomorrow.
  await chrome.alarms.clear(PRAYER_DAY_ROLL_ALARM);
  await chrome.alarms.create(PRAYER_DAY_ROLL_ALARM, { when: next.getTime() });
}

/** Names of all currently-scheduled prayer alarms (excludes the day-roll). */
export async function getScheduledPrayerAlarms(): Promise<string[]> {
  const all = await chrome.alarms.getAll();
  return all
    .map((a) => a.name)
    .filter((n): n is string => typeof n === 'string' && n.startsWith(PRAYER_ALARM_PREFIX));
}

/** Remove every tf-prayer-* alarm (incl. the day-roll). */
export async function clearPrayerAlarms(): Promise<void> {
  const all = await chrome.alarms.getAll();
  for (const a of all) {
    if (typeof a.name === 'string' && a.name.startsWith(PRAYER_ALARM_PREFIX)) {
      await chrome.alarms.clear(a.name);
    }
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/background/prayer.test.ts`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add src/background/prayer.ts src/background/prayer.test.ts
git commit -m "feat(prayer): alarm scheduling primitives + tests"
```

---

## Task 5: Add reconcile + Friday detection

**Files:**
- Modify: `src/background/prayer.ts`
- Modify: `src/background/prayer.test.ts`

**Interfaces:**
- Adds:
  - `reconcilePrayerAlarms(now?: Date): Promise<void>` — clears stale prayer alarms and reschedules. Used on `onInstalled`, `onStartup`, and on every storage change to `tf-settings`.
  - `isFriday(date: Date): boolean` — true when `date.getDay() === 5`.
  - `shouldShowFridayPrompt(now: Date): Promise<boolean>` — true iff Friday and `lastFridayShown !== isoDate(now)`.
  - `greetingFor(prayer: PrayerId, offset: ReminderOffset, time: string): { title: string; message: string }` — builds the notification copy.

- [ ] **Step 1: Add failing tests**

Append to `src/background/prayer.test.ts`:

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
    await savePrayer({});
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

- [ ] **Step 2: Run tests to verify the new ones fail**

Run: `npx vitest run src/background/prayer.test.ts`
Expected: 2 of the new tests fail (the others may also fail because `savePrayer`/`markFridayPromptShown` round-trips depend on this work).

- [ ] **Step 3: Implement in `src/background/prayer.ts`**

Append to the existing file:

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

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/background/prayer.test.ts`
Expected: PASS, all 15 tests.

- [ ] **Step 5: Commit**

```bash
git add src/background/prayer.ts src/background/prayer.test.ts
git commit -m "feat(prayer): reconcile + Friday detection + greeting builder"
```

---

## Task 6: Wire background dispatch (alarms + notifications)

**Files:**
- Modify: `src/background/prayer.ts`
- Modify: `src/background/prayer.test.ts`

**Interfaces:**
- Adds:
  - `dispatchPrayerNotification(prayer: PrayerId, offset: ReminderOffset): Promise<void>` — looks up current time, builds greeting, creates notification.
  - `handlePrayerAlarm(alarm: chrome.alarms.Alarm): Promise<void>` — dispatches by name. Used by `chrome.alarms.onAlarm`.
  - `openPrayerNotification(id: string): Promise<void>` — click handler: `chrome.action.openPopup()` or fallback to options page.
  - `registerPrayerAlarms(): void` — attaches the alarm + notification listeners (idempotent in tests via a module-level guard).

- [ ] **Step 1: Add failing tests**

Append to `src/background/prayer.test.ts`:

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
    await savePrayer({ times: { fajr: '04:30' }, offsets: { '10': true, '5': false, '0': false } });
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
    await savePrayer({ offsets: { '10': false, '5': true, '0': true } });
    await handlePrayerAlarm({ name: 'tf-prayer-fajr-10', scheduledTime: Date.now() });
    expect(Object.keys(await chrome.notifications.getAll())).toHaveLength(0);
  });

  it('dispatchPrayerNotification creates a basic notification with the right icon', async () => {
    await savePrayer({ times: { dhuhr: '13:15' } });
    await dispatchPrayerNotification('dhuhr', '5');
    const all = await chrome.notifications.getAll();
    expect(Object.keys(all).some((i) => i.includes('dhuhr-5'))).toBe(true);
  });

  it('registerPrayerAlarms wires chrome.alarms.onAlarm and notifications.onClicked', () => {
    // Spy by adding a listener ourselves and verifying ours doesn't throw.
    const alarmSpy = vi.fn();
    const clickSpy = vi.fn();
    chrome.alarms.onAlarm.addListener(alarmSpy);
    chrome.notifications.onClicked.addListener(clickSpy);
    expect(() => registerPrayerAlarms()).not.toThrow();
  });
});
```

You'll also need to import `vi` at the top:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
```

- [ ] **Step 2: Run tests to verify failures**

Run: `npx vitest run src/background/prayer.test.ts`
Expected: failures on the new tests.

- [ ] **Step 3: Implement in `src/background/prayer.ts`**

Append to the file:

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

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/background/prayer.test.ts`
Expected: PASS, all 21 tests.

- [ ] **Step 5: Commit**

```bash
git add src/background/prayer.ts src/background/prayer.test.ts
git commit -m "feat(prayer): alarm dispatch + notification wiring"
```

---

## Task 7: Extend messaging + background index wiring

**Files:**
- Modify: `src/lib/messaging.ts`
- Modify: `src/background/index.ts`
- Modify: `src/background/prayer.test.ts` (one new test for the message handler)

**Interfaces:**
- New `BackgroundMessage` cases:
  - `{ type: 'tf:prayer-status' }` → response: `{ shouldShowFridayPrompt: boolean; prayer: PrayerSettings }`
  - `{ type: 'tf:friday-ack'; action: 'keep' }` → marks today shown.
  - `{ type: 'tf:friday-ack'; action: 'update'; times: PrayerTimes }` → patches prayer.times and marks shown.
  - `{ type: 'tf:prayer-test' }` → fires a one-shot test notification for Fajr/10-min.

- [ ] **Step 1: Extend `src/lib/messaging.ts`**

Add to the `BackgroundMessage` union (keep the existing cases):

```ts
  | { type: 'tf:prayer-status' }
  | { type: 'tf:friday-ack'; action: 'keep' }
  | { type: 'tf:friday-ack'; action: 'update'; times: PrayerTimes }
  | { type: 'tf:prayer-test' };
```

Add a separate exported response type so callers can type their `Promise<...>`:

```ts
export interface PrayerStatusResponse {
  shouldShowFridayPrompt: boolean;
  prayer: PrayerSettings;
}
```

Also export the new imports — make sure the union imports `PrayerTimes, PrayerSettings` from `./types`:

```ts
import type { PrayerTimes, PrayerSettings } from './types';
```

- [ ] **Step 2: Add failing test for the message-handler path**

Append to `src/background/prayer.test.ts`:

```ts
const { markFridayPromptShown } = await import('@/storage/prayer');
const { savePrayer } = await import('@/storage/prayer');

describe('background message handler (prayer)', () => {
  beforeEach(async () => {
    await chrome.storage.sync.clear();
    await chrome.storage.local.clear();
    await clearPrayerAlarms();
  });

  it('tf:prayer-status returns shouldShowFridayPrompt=true on a Friday without prior ack', async () => {
    // No prior ack; we need the test to run on a Friday for this to be true.
    // Easier: directly invoke the handler with a stubbed `now` via the
    // exported `handlePrayerStatusMessage(now)` helper if we expose it.
    const { handlePrayerStatusMessage } = await import('./prayer');
    const result = await handlePrayerStatusMessage(new Date(2026, 7, 21, 10, 0));
    expect(result.shouldShowFridayPrompt).toBe(true);
  });

  it('tf:friday-ack keep stamps today', async () => {
    const { handleFridayAck } = await import('./prayer');
    await handleFridayAck('keep', new Date(2026, 7, 21, 10, 0));
    expect((await getPrayerPromptState()).lastFridayShown).toBe('2026-08-21');
  });

  it('tf:friday-ack update patches times and stamps today', async () => {
    const { handleFridayAck } = await import('./prayer');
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

- [ ] **Step 3: Run tests to verify the new ones fail**

Run: `npx vitest run src/background/prayer.test.ts`
Expected: FAIL on the new test file additions.

- [ ] **Step 4: Add the message-handler helpers in `src/background/prayer.ts`**

Append to the file:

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

- [ ] **Step 5: Wire into `src/background/index.ts`**

Modify `src/background/index.ts` with the following changes (do not rewrite the file):

1. Update the import block at the top:

```ts
import {
  registerPrayerAlarms,
  reconcilePrayerAlarms,
  handlePrayerStatusMessage,
  handleFridayAck,
  firePrayerTestNotification,
} from './prayer';
import { watchSettings } from '@/storage/settings';
import { isoDate } from '@/utils';
```

2. Inside `chrome.runtime.onInstalled.addListener`:

```ts
chrome.runtime.onInstalled.addListener((details) => {
  createContextMenus();
  void reconcilePrayerAlarms();
  if (details.reason === 'install') {
    void chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  }
});
```

3. Inside `chrome.runtime.onStartup.addListener`:

```ts
chrome.runtime.onStartup.addListener(() => {
  void updateBadge();
  void reconcilePrayerAlarms();
});
```

4. Add at module scope, after `void updateBadge();`:

```ts
// Reconcile prayer alarms whenever the prayer slice of settings changes.
watchSettings((settings) => {
  if (settings.prayer) void reconcilePrayerAlarms();
});

registerPrayerAlarms();
```

5. Add new cases in the `chrome.runtime.onMessage.addListener` switch (before `default:`):

```ts
    case 'tf:prayer-status': {
      void handlePrayerStatusMessage(new Date()).then((res) => sendResponse(res));
      return true;
    }
    case 'tf:friday-ack': {
      void handleFridayAck(message.action, new Date(), message.action === 'update' ? message.times : undefined)
        .then(() => sendResponse(true));
      return true;
    }
    case 'tf:prayer-test': {
      void firePrayerTestNotification().then(() => sendResponse(true));
      return true;
    }
```

- [ ] **Step 6: Run tests**

Run: `npm test`
Expected: all tests still pass. (Background `index.ts` is not unit-tested directly; we rely on typecheck.)

- [ ] **Step 7: Commit**

```bash
git add src/lib/messaging.ts src/background/index.ts src/background/prayer.ts src/background/prayer.test.ts
git commit -m "feat(prayer): background wiring + message handlers"
```

---

## Task 8: Manifest + Vite entry for Friday page

**Files:**
- Modify: `public/manifest.json`
- Modify: `vite.config.ts`
- Create: `prayer-friday.html`

- [ ] **Step 1: Add `"notifications"` to manifest permissions**

In `public/manifest.json`, in the `permissions` array, add `"notifications"` after `"alarms"`:

```json
  "permissions": [
    "storage",
    "activeTab",
    "scripting",
    "sidePanel",
    "contextMenus",
    "tabs",
    "alarms",
    "notifications"
  ],
```

- [ ] **Step 2: Add `prayer-friday` to the Vite rollup input**

In `vite.config.ts`, extend the `rollupOptions.input` object:

```ts
      input: {
        popup: resolve(__dirname, 'popup.html'),
        sidepanel: resolve(__dirname, 'sidepanel.html'),
        options: resolve(__dirname, 'options.html'),
        onboarding: resolve(__dirname, 'onboarding.html'),
        blocked: resolve(__dirname, 'blocked.html'),
        prayerFriday: resolve(__dirname, 'prayer-friday.html'),
        background: resolve(__dirname, 'src/background/index.ts'),
      },
```

- [ ] **Step 3: Create `prayer-friday.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>TwoFocus — Prayer Reminder</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/prayer-friday/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Run typecheck + build**

Run: `npm run typecheck && npm run build`
Expected: PASS. Build should emit `dist/prayerFriday.html`.

- [ ] **Step 5: Commit**

```bash
git add public/manifest.json vite.config.ts prayer-friday.html
git commit -m "feat(prayer): manifest permission + friday page vite entry"
```

---

## Task 9: Friday prompt UI (read-only state)

**Files:**
- Create: `src/prayer-friday/main.tsx`
- Create: `src/prayer-friday/App.tsx`

**Interfaces:**
- Page renders a centered Card with title, subtitle, and either:
  - **Five read-only rows** + two buttons (`Update Times`, `Keep Current Times`).
  - If `prayer.enabled === false`, a single "Open settings" button pointing to `options.html#prayer`.
- Clicking `Keep Current Times` → sends `tf:friday-ack { action: 'keep' }` then `window.close()`.
- Clicking `Update Times` → flips to the **edit** state (Task 10).
- Stops re-rendering after a successful ack (avoids late `tf:prayer-status` races).

- [ ] **Step 1: Create `src/prayer-friday/main.tsx`**

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/globals.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

- [ ] **Step 2: Create `src/prayer-friday/App.tsx`**

```tsx
import { useEffect, useState } from 'react';
import { sendToBackground } from '@/lib/messaging';
import type { PrayerSettings, PrayerTimes } from '@/lib/types';
import { ReadOnlyView } from './read-only-view';
import { EditView } from './edit-view';

type Mode = 'loading' | 'off' | 'readonly' | 'edit';

export function App() {
  const [prayer, setPrayer] = useState<PrayerSettings | null>(null);
  const [mode, setMode] = useState<Mode>('loading');

  useEffect(() => {
    void sendToBackground({ type: 'tf:prayer-status' }).then((res) => {
      if (!res) {
        setMode('off');
        return;
      }
      setPrayer(res.prayer);
      setMode(res.prayer.enabled ? 'readonly' : 'off');
    });
  }, []);

  if (mode === 'loading') {
    return <Centered>Loading…</Centered>;
  }

  if (mode === 'off' || !prayer) {
    return (
      <Centered>
        <Card>
          <h1 className="text-lg font-semibold">Prayer reminders are off</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Turn on Prayer Reminders in TwoFocus settings to receive daily notifications.
          </p>
          <button
            className="mt-4 inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
            onClick={() => {
              void chrome.runtime.openOptionsPage();
              window.close();
            }}
          >
            Open settings
          </button>
        </Card>
      </Centered>
    );
  }

  const onKeep = () => {
    void sendToBackground({ type: 'tf:friday-ack', action: 'keep' }).then(() => window.close());
  };

  const onSave = (times: PrayerTimes) => {
    void sendToBackground({ type: 'tf:friday-ack', action: 'update', times }).then(() =>
      window.close(),
    );
  };

  return (
    <Centered>
      <Card>
        {mode === 'readonly' ? (
          <ReadOnlyView prayer={prayer} onUpdate={() => setMode('edit')} onKeep={onKeep} />
        ) : (
          <EditView initial={prayer.times} onCancel={() => setMode('readonly')} onSave={onSave} />
        )}
      </Card>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">{children}</div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-card-foreground shadow-soft">
      {children}
    </div>
  );
}
```

- [ ] **Step 3: Create the two view components (in this task, just the read-only view)**

Create `src/prayer-friday/read-only-view.tsx`:

```tsx
import type { PrayerSettings } from '@/lib/types';
import { formatTime12h } from './time';

const PRAYER_NAMES: Record<keyof PrayerSettings['times'], string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

export function ReadOnlyView({
  prayer,
  onUpdate,
  onKeep,
}: {
  prayer: PrayerSettings;
  onUpdate: () => void;
  onKeep: () => void;
}) {
  return (
    <>
      <h1 className="text-lg font-semibold">Update Prayer Times</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        It's Friday. Please review your prayer times for the upcoming week.
      </p>
      <ul className="mt-4 divide-y rounded-xl border bg-background">
        {(Object.keys(prayer.times) as (keyof PrayerSettings['times'])[]).map((id) => (
          <li key={id} className="flex items-center justify-between px-3 py-2 text-sm">
            <span className="font-medium">{PRAYER_NAMES[id]}</span>
            <span className="font-mono">{formatTime12h(prayer.times[id])}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-end gap-2">
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl border bg-transparent px-4 text-sm font-medium hover:bg-muted"
          onClick={onKeep}
        >
          Keep Current Times
        </button>
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-soft hover:opacity-90"
          onClick={onUpdate}
        >
          Update Times
        </button>
      </div>
    </>
  );
}
```

Create `src/prayer-friday/time.ts` (shared formatter):

```ts
/** Format "HH:MM" 24h to "h:MM AM/PM". */
export function formatTime12h(time: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) return time;
  const h = Number(m[1]);
  const min = m[2];
  const h12 = ((h + 11) % 12) + 1;
  const ampm = h < 12 ? 'AM' : 'PM';
  return `${h12}:${min} ${ampm}`;
}

/** Parse "h:MM AM/PM" to "HH:MM". Returns null on invalid input. */
export function parse12h(input: string): string | null {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(input.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2];
  const ampm = m[3].toUpperCase();
  if (h < 1 || h > 12 || Number(min) > 59) return null;
  if (ampm === 'AM' && h === 12) h = 0;
  else if (ampm === 'PM' && h !== 12) h += 12;
  return `${String(h).padStart(2, '0')}:${min}`;
}
```

- [ ] **Step 4: Typecheck**

Run: `npm run typecheck`
Expected: PASS — `EditView` is the next task, but to keep this step green, temporarily export a stub from a placeholder file:

Create `src/prayer-friday/edit-view.tsx`:

```tsx
import type { PrayerTimes } from '@/lib/types';

export function EditView({
  initial,
  onCancel,
  onSave,
}: {
  initial: PrayerTimes;
  onCancel: () => void;
  onSave: (t: PrayerTimes) => void;
}) {
  return (
    <div>
      <h1 className="text-lg font-semibold">Edit Prayer Times</h1>
      <p className="mt-1 text-sm text-muted-foreground">Coming in next task…</p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl border bg-transparent px-4 text-sm font-medium hover:bg-muted"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
      <button className="sr-only" onClick={() => onSave(initial)}>
        save
      </button>
    </div>
  );
}
```

- [ ] **Step 5: Commit**

```bash
git add src/prayer-friday/
git commit -m "feat(prayer): friday prompt page (read-only view + scaffold)"
```

---

## Task 10: Friday prompt — edit view

**Files:**
- Modify: `src/prayer-friday/edit-view.tsx`

**Interfaces:**
- 5 rows: each row has a label, hour input (1–12), minute input (0–59), AM/PM `<select>`.
- "Save changes" calls `onSave(updatedTimes)`.
- "Cancel" returns to read-only mode.
- Input validation: invalid times are highlighted with an aria-invalid attribute; Save is disabled when any row is invalid.

- [ ] **Step 1: Replace the placeholder `edit-view.tsx` with the real implementation**

```tsx
import { useState } from 'react';
import type { PrayerTimes } from '@/lib/types';
import { parse12h, formatTime12h } from './time';

const ROWS: Array<{ id: keyof PrayerTimes; label: string }> = [
  { id: 'fajr', label: 'Fajr' },
  { id: 'dhuhr', label: 'Dhuhr' },
  { id: 'asr', label: 'Asr' },
  { id: 'maghrib', label: 'Maghrib' },
  { id: 'isha', label: 'Isha' },
];

interface RowState {
  hour: string;
  minute: string;
  ampm: 'AM' | 'PM';
}

function rowFromHHMM(hhmm: string): RowState {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return { hour: '5', minute: '00', ampm: 'AM' };
  const h = Number(m[1]);
  const min = m[2];
  return {
    hour: String(((h + 11) % 12) + 1),
    minute: min,
    ampm: h < 12 ? 'AM' : 'PM',
  };
}

function rowToHHMM(row: RowState): string | null {
  const h = Number(row.hour);
  const min = Number(row.minute);
  if (!Number.isInteger(h) || h < 1 || h > 12) return null;
  if (!Number.isInteger(min) || min < 0 || min > 59) return null;
  const ampm = row.ampm;
  let hr24 = h % 12;
  if (ampm === 'PM') hr24 += 12;
  return `${String(hr24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function EditView({
  initial,
  onCancel,
  onSave,
}: {
  initial: PrayerTimes;
  onCancel: () => void;
  onSave: (t: PrayerTimes) => void;
}) {
  const [rows, setRows] = useState<Record<keyof PrayerTimes, RowState>>(() => ({
    fajr: rowFromHHMM(initial.fajr),
    dhuhr: rowFromHHMM(initial.dhuhr),
    asr: rowFromHHMM(initial.asr),
    maghrib: rowFromHHMM(initial.maghrib),
    isha: rowFromHHMM(initial.isha),
  }));

  const setRow = (id: keyof PrayerTimes, patch: Partial<RowState>) =>
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const errors = ROWS.map(({ id }) => rowToHHMM(rows[id]));
  const hasError = errors.some((e) => e === null);

  const submit = () => {
    if (hasError) return;
    const next: PrayerTimes = {
      fajr: errors[0]!,
      dhuhr: errors[1]!,
      asr: errors[2]!,
      maghrib: errors[3]!,
      isha: errors[4]!,
    };
    onSave(next);
  };

  return (
    <>
      <h1 className="text-lg font-semibold">Update Prayer Times</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Edit any time below. Saved changes apply to next-day reminders.
      </p>
      <div className="mt-4 space-y-2.5">
        {ROWS.map(({ id, label }) => {
          const hhmm = rowToHHMM(rows[id]);
          const ok = hhmm !== null;
          return (
            <div
              key={id}
              className="flex items-center justify-between gap-3 rounded-xl border bg-background px-3 py-2"
            >
              <span className="w-20 text-sm font-medium">{label}</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={12}
                  className="h-9 w-14 rounded-xl border bg-card px-2 text-center text-sm"
                  aria-label={`${label} hour`}
                  value={rows[id].hour}
                  onChange={(e) => setRow(id, { hour: e.target.value })}
                  aria-invalid={!ok}
                />
                <span aria-hidden="true">:</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  className="h-9 w-16 rounded-xl border bg-card px-2 text-center text-sm"
                  aria-label={`${label} minute`}
                  value={rows[id].minute}
                  onChange={(e) => setRow(id, { minute: e.target.value })}
                  aria-invalid={!ok}
                />
                <select
                  className="h-9 rounded-xl border bg-card px-2 text-sm"
                  aria-label={`${label} AM/PM`}
                  value={rows[id].ampm}
                  onChange={(e) => setRow(id, { ampm: e.target.value as 'AM' | 'PM' })}
                >
                  <option>AM</option>
                  <option>PM</option>
                </select>
                <span className="sr-only">Currently {formatTime12h(hhmm ?? '00:00')}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl border bg-transparent px-4 text-sm font-medium hover:bg-muted"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-soft hover:opacity-90 disabled:opacity-50"
          onClick={submit}
          disabled={hasError}
        >
          Save changes
        </button>
      </div>
    </>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/prayer-friday/edit-view.tsx
git commit -m "feat(prayer): friday prompt edit view with validation"
```

---

## Task 11: Options page section

**Files:**
- Modify: `src/options/App.tsx`
- Create: `src/options/prayer-section.tsx`

**Interfaces:**
- New section in `App.tsx` (id `prayer`, title "Prayer reminder", description, lucide icon `Bell`, render `<PrayerSection />`).
- `PrayerSection` reads settings via `useSettings()`, keeps local form state, has **Save**, **Reset**, **Send test notification** buttons. Uses existing `Card`, `Switch`, `Input`, `Select`, `Button`, and the `Row` helper.

- [ ] **Step 1: Create `src/options/prayer-section.tsx`**

```tsx
import { useState } from 'react';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useSettings } from '@/hooks/use-settings';
import { sendToBackground } from '@/lib/messaging';
import type { PrayerSettings, PrayerTimes, ReminderOffset } from '@/lib/types';
import { formatTime12h, parse12h } from '@/prayer-friday/time';

const PRAYER_ROWS: Array<{ id: keyof PrayerTimes; label: string }> = [
  { id: 'fajr', label: 'Fajr' },
  { id: 'dhuhr', label: 'Dhuhr' },
  { id: 'asr', label: 'Asr' },
  { id: 'maghrib', label: 'Maghrib' },
  { id: 'isha', label: 'Isha' },
];

interface RowState {
  hour: string;
  minute: string;
  ampm: 'AM' | 'PM';
}

function rowFromHHMM(hhmm: string): RowState {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return { hour: '5', minute: '00', ampm: 'AM' };
  const h = Number(m[1]);
  return {
    hour: String(((h + 11) % 12) + 1),
    minute: m[2],
    ampm: h < 12 ? 'AM' : 'PM',
  };
}

function rowToHHMM(row: RowState): string | null {
  const h = Number(row.hour);
  const min = Number(row.minute);
  if (!Number.isInteger(h) || h < 1 || h > 12) return null;
  if (!Number.isInteger(min) || min < 0 || min > 59) return null;
  const ampm = row.ampm;
  let hr24 = h % 12;
  if (ampm === 'PM') hr24 += 12;
  return `${String(hr24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function PrayerSection() {
  const { settings, update } = useSettings();
  const initial = settings.prayer;
  const [enabled, setEnabled] = useState(initial.enabled);
  const [offsets, setOffsets] = useState(initial.offsets);
  const [rows, setRows] = useState<Record<keyof PrayerTimes, RowState>>(() => ({
    fajr: rowFromHHMM(initial.times.fajr),
    dhuhr: rowFromHHMM(initial.times.dhuhr),
    asr: rowFromHHMM(initial.times.asr),
    maghrib: rowFromHHMM(initial.times.maghrib),
    isha: rowFromHHMM(initial.times.isha),
  }));
  const [saved, setSaved] = useState(false);

  const errors = PRAYER_ROWS.map(({ id }) => rowToHHMM(rows[id]));
  const hasError = errors.some((e) => e === null);

  const setRow = (id: keyof PrayerTimes, patch: Partial<RowState>) => {
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    setSaved(false);
  };

  const reset = () => {
    setEnabled(initial.enabled);
    setOffsets(initial.offsets);
    setRows({
      fajr: rowFromHHMM(initial.times.fajr),
      dhuhr: rowFromHHMM(initial.times.dhuhr),
      asr: rowFromHHMM(initial.times.asr),
      maghrib: rowFromHHMM(initial.times.maghrib),
      isha: rowFromHHMM(initial.times.isha),
    });
    setSaved(false);
  };

  const save = async () => {
    if (hasError) return;
    const times: PrayerTimes = {
      fajr: errors[0]!,
      dhuhr: errors[1]!,
      asr: errors[2]!,
      maghrib: errors[3]!,
      isha: errors[4]!,
    };
    await update({ prayer: { enabled, times, offsets } });
    setSaved(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-6">
        <div>
          <p className="text-sm font-medium">Enable prayer reminders</p>
          <p className="text-xs text-muted-foreground">
            Master switch. When off, no notifications or Friday prompts fire.
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={(v) => {
            setEnabled(v);
            setSaved(false);
          }}
          aria-label="Enable prayer reminders"
        />
      </div>

      <div className="space-y-2.5">
        {PRAYER_ROWS.map(({ id, label }) => {
          const hhmm = rowToHHMM(rows[id]);
          const ok = hhmm !== null;
          return (
            <div
              key={id}
              className="flex items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2"
            >
              <span className="w-20 text-sm font-medium">{label}</span>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min={1}
                  max={12}
                  className="w-14 text-center"
                  aria-label={`${label} hour`}
                  value={rows[id].hour}
                  onChange={(e) => setRow(id, { hour: e.target.value })}
                  aria-invalid={!ok}
                />
                <span aria-hidden="true">:</span>
                <Input
                  type="number"
                  min={0}
                  max={59}
                  className="w-16 text-center"
                  aria-label={`${label} minute`}
                  value={rows[id].minute}
                  onChange={(e) => setRow(id, { minute: e.target.value })}
                  aria-invalid={!ok}
                />
                <Select
                  className="w-20"
                  aria-label={`${label} AM/PM`}
                  value={rows[id].ampm}
                  onChange={(e) => setRow(id, { ampm: e.target.value as 'AM' | 'PM' })}
                >
                  <option>AM</option>
                  <option>PM</option>
                </Select>
                <span className="sr-only">Currently {formatTime12h(hhmm ?? '00:00')}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="divide-y">
        {(['10', '5', '0'] as ReminderOffset[]).map((off) => (
          <div key={off} className="flex items-center justify-between gap-6 py-2.5">
            <div>
              <p className="text-sm font-medium">
                {off === '0' ? 'At prayer time' : `${off} minutes before`}
              </p>
              <p className="text-xs text-muted-foreground">
                {off === '0'
                  ? 'Notify at the exact prayer time.'
                  : `Notify ${off} minutes before each prayer.`}
              </p>
            </div>
            <Switch
              checked={offsets[off]}
              onCheckedChange={(v) => {
                setOffsets((prev) => ({ ...prev, [off]: v }));
                setSaved(false);
              }}
              aria-label={`${off} minutes before reminder`}
            />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void save()} disabled={hasError}>
          Save
        </Button>
        <Button variant="outline" onClick={reset} disabled={hasError}>
          Reset
        </Button>
        <Button
          variant="outline"
          onClick={() => void sendToBackground({ type: 'tf:prayer-test' })}
        >
          <Bell aria-hidden="true" /> Send test notification
        </Button>
        {saved && (
          <span role="status" className="text-xs text-muted-foreground">
            Saved.
          </span>
        )}
      </div>
    </div>
  );
}
```

The unused imports (`Card`, `CardContent`, `CardDescription`, `CardHeader`, `CardTitle`, `parse12h`) are fine if your editor flags them — remove them locally. (`parse12h` is imported for parity with the Friday page; remove if you don't reference it.)

- [ ] **Step 2: Add the section entry to `src/options/App.tsx`**

In the `sections` array (after `voice`, before `ai`, or wherever fits your ordering preference), add:

```tsx
import { Bell } from 'lucide-react';
import { PrayerSection } from './prayer-section';
```

Then in the `sections` array:

```tsx
      {
        id: 'prayer',
        title: 'Prayer reminder',
        description: 'Daily prayer notifications and weekly time review.',
        icon: <Bell aria-hidden="true" />,
        keywords: 'prayer fajr dhuhr asr maghrib isha reminder friday',
        render: () => <PrayerSection />,
      },
```

Make sure the new section is inside the array literal and the `Bell` icon is imported only once (the existing imports may already include it — adjust accordingly).

- [ ] **Step 3: Typecheck + build**

Run: `npm run typecheck && npm run build`
Expected: PASS.

- [ ] **Step 4: Run all tests**

Run: `npm test`
Expected: same pass count as before.

- [ ] **Step 5: Commit**

```bash
git add src/options/prayer-section.tsx src/options/App.tsx
git commit -m "feat(prayer): options page section with editor and test notif"
```

---

## Task 12: Popup — Friday redirect + next-prayer card

**Files:**
- Create: `src/hooks/use-prayer.ts`
- Modify: `src/popup/App.tsx`

**Interfaces:**
- `usePrayer()` hook returns `{ prayer: PrayerSettings | null; next: { prayer: PrayerId; label: string; time: string; minutesAway: number } | null }`.
  - `next` = the smallest `(prayer time - offset, in minutes)` that is strictly in the future, across all enabled (prayer, offset) pairs.
  - Updates every 30 seconds via `setInterval`.
- On popup mount: call `sendToBackground({ type: 'tf:prayer-status' })`; if `shouldShowFridayPrompt`, `chrome.tabs.create({ url: chrome.runtime.getURL('prayer-friday.html') })` then `window.close()`.

- [ ] **Step 1: Create `src/hooks/use-prayer.ts`**

```ts
import { useEffect, useState } from 'react';
import { sendToBackground } from '@/lib/messaging';
import type { PrayerId, PrayerSettings, ReminderOffset } from '@/lib/types';
import { isoDate } from '@/utils';

const PRAYER_ORDER: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_LABEL: Record<PrayerId, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

export interface NextPrayer {
  prayer: PrayerId;
  label: string;
  /** "HH:MM" 24h */
  time: string;
  minutesAway: number;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function usePrayer(): { prayer: PrayerSettings | null; next: NextPrayer | null } {
  const [prayer, setPrayer] = useState<PrayerSettings | null>(null);
  const [next, setNext] = useState<NextPrayer | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      void sendToBackground({ type: 'tf:prayer-status' }).then((res) => {
        if (cancelled || !res) return;
        setPrayer(res.prayer);
        setNext(computeNext(res.prayer, new Date()));
      });
    };
    refresh();
    const handle = setInterval(refresh, 30_000);
    return () => {
      cancelled = true;
      clearInterval(handle);
    };
  }, []);

  return { prayer, next };
}

function computeNext(prayer: PrayerSettings, now: Date): NextPrayer | null {
  if (!prayer.enabled) return null;
  const enabledOffsets: number[] = (['10', '5', '0'] as ReminderOffset[])
    .filter((o) => prayer.offsets[o])
    .map((o) => (o === '0' ? 0 : Number(o)));
  if (enabledOffsets.length === 0) return null;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let best: NextPrayer | null = null;
  for (const id of PRAYER_ORDER) {
    const t = timeToMinutes(prayer.times[id]);
    for (const off of enabledOffsets) {
      const fire = t - off;
      const delta = fire > nowMinutes ? fire - nowMinutes : fire + 24 * 60 - nowMinutes;
      if (delta <= 0) continue;
      if (!best || delta < best.minutesAway) {
        best = { prayer: id, label: PRAYER_LABEL[id], time: prayer.times[id], minutesAway: delta };
      }
    }
  }
  return best;
}

// Re-exported so tests can use it.
export const _internal = { isoDate };
```

- [ ] **Step 2: Modify `src/popup/App.tsx`**

At the top of the file, add imports:

```tsx
import { useEffect } from 'react';
import { Bell } from 'lucide-react';
import { sendToBackground } from '@/lib/messaging';
import { usePrayer } from '@/hooks/use-prayer';
```

Inside the `App` component, after the `useA11yScore()` call:

```tsx
  const { prayer, next } = usePrayer();

  useEffect(() => {
    // Friday redirect: only on Friday when not yet acknowledged today.
    void sendToBackground({ type: 'tf:prayer-status' }).then((res) => {
      if (res?.shouldShowFridayPrompt) {
        void chrome.tabs.create({ url: chrome.runtime.getURL('prayer-friday.html') });
        window.close();
      }
    });
  }, []);
```

Add the next-prayer card above the `<PomodoroBar />`:

```tsx
      {prayer && prayer.enabled && next && (
        <div className="flex items-center justify-between rounded-2xl border bg-card px-3.5 py-2.5 text-xs shadow-soft">
          <span className="flex items-center gap-2 font-semibold">
            <Bell className="size-3.5" aria-hidden="true" /> Next prayer
          </span>
          <span className="font-mono">
            {next.label} · {next.time} · in {next.minutesAway} min
          </span>
        </div>
      )}
```

If `prayer` is enabled but the user is on the options page, the popup will simply not show the card (the popup is still 380px and the card is hidden via the conditional).

- [ ] **Step 3: Typecheck + build**

Run: `npm run typecheck && npm run build`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/hooks/use-prayer.ts src/popup/App.tsx
git commit -m "feat(prayer): popup next-prayer card + friday redirect"
```

---

## Task 13: Hash-based deep link to options prayer section

**Files:**
- Modify: `src/options/App.tsx`

**Interfaces:**
- If `window.location.hash === '#prayer'`, scroll the prayer section into view on mount.

- [ ] **Step 1: Add a small scroll effect**

In `src/options/App.tsx`, inside the `App` component, near the top:

```tsx
  useEffect(() => {
    if (window.location.hash === '#prayer') {
      // Wait one paint so the section card exists in the DOM.
      requestAnimationFrame(() => {
        document.getElementById('prayer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, []);
```

You'll need `useEffect` from React (already imported via `useMemo, useRef, useState` block — extend it).

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/options/App.tsx
git commit -m "feat(prayer): options deep-link via #prayer hash"
```

---

## Task 14: E2E sanity test for the Friday flow

**Files:**
- Modify: `e2e/` (existing Playwright config)

If an e2e test harness already exists for TwoFocus, add one Playwright test that exercises the Friday flow with the chrome mock. Otherwise, skip this task and rely on unit tests.

- [ ] **Step 1: Check if Playwright is configured for the prayer feature**

Run: `ls e2e/`
Expected: existing test files. Read one to learn the conventions.

- [ ] **Step 2: Add a prayer Friday e2e**

Create `e2e/prayer-friday.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test('Friday prompt page renders and Keep closes', async ({ page }) => {
  await page.goto('chrome-extension://test-id/prayer-friday.html');
  await expect(page.getByRole('heading', { name: 'Update Prayer Times' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep Current Times' }).click();
  // After clicking, the page calls window.close(). In Playwright that
  // surfaces as a "closed" page, so we tolerate that.
});
```

If the existing e2e setup does not load the extension via `dist/`, skip this task and document in the commit message.

- [ ] **Step 3: Run e2e**

Run: `npm run build && npm run test:e2e`
Expected: existing tests pass; the new test passes (or is skipped).

- [ ] **Step 4: Commit**

```bash
git add e2e/prayer-friday.spec.ts
git commit -m "test(prayer): friday page e2e smoke"
```

---

## Task 15: Final verification

- [ ] **Step 1: Run the full suite**

Run: `npm run typecheck && npm test && npm run lint && npm run build`
Expected: all green.

- [ ] **Step 2: Manual smoke check (build + load unpacked)**

Run:

```bash
npm run build
ls dist/prayerFriday.html dist/background.js dist/options.html
```

Expected: all three files exist.

- [ ] **Step 3: Update README**

Open `README.md`. Add a "Daily prayer reminders" bullet under **Features**:

```markdown
- **Daily prayer reminders** — configurable Fajr / Dhuhr / Asr / Maghrib / Isha notifications
  (10 min / 5 min / at-time); weekly Friday review prompt on the first browser session of the day.
```

- [ ] **Step 4: Final commit**

```bash
git add README.md
git commit -m "docs: prayer reminder feature in README"
```

---

## Self-Review

**1. Spec coverage** — every section in `docs/superpowers/specs/2026-08-21-prayer-reminder-design.md` is mapped:

| Spec section | Covered by task |
|---|---|
| §2.1 Configuration surface (Options page) | Tasks 11, 13 |
| §2.2 Friday prompt | Tasks 9, 10 |
| §2.3 Daily notifications (titles/messages) | Task 5 (`greetingFor`), Task 6 (`dispatchPrayerNotification`) |
| §3 Architecture overview | Tasks 1, 4, 6, 7 |
| §4 File changes | Tasks 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 |
| §5 Data model | Tasks 2, 3 |
| §6.1–6.7 Background behavior | Tasks 4, 5, 6, 7 |
| §7 UI surfaces | Tasks 9, 10, 11, 12, 13 |
| §8 Data flow | Tasks 6, 7, 11, 12 |
| §9 Testing | Tasks 3, 4, 5, 6, 14, 15 |
| §11 Risks | Mitigated in Tasks 4 (idempotent scheduling), 5 (reconcile on storage change), 6 (openPopup fallback). |

**2. Placeholder scan** — no "TODO"/"TBD"/"implement later" in any task body. Every code block is concrete.

**3. Type consistency** — names that recur:
- `getPrayer`, `savePrayer`, `getPrayerPromptState`, `markFridayPromptShown`, `clearFridayPromptState` — Task 3, used by Tasks 4–7 and the Friday page.
- `schedulePrayerAlarms`, `scheduleDayRollAlarm`, `reconcilePrayerAlarms`, `getScheduledPrayerAlarms`, `clearPrayerAlarms` — Task 4, used by Task 5, 6, 7.
- `handlePrayerAlarm`, `dispatchPrayerNotification`, `openPrayerNotification`, `registerPrayerAlarms` — Task 6, used by Task 7.
- `handlePrayerStatusMessage`, `handleFridayAck`, `firePrayerTestNotification` — Task 7.
- `usePrayer`, `prayerAlarmName`, `nextOccurrence`, `greetingFor`, `formatTime12h`, `parse12h`, `parseHHMM` — used by Tasks 5, 9, 10, 11, 12.
- All cross-task type references match (e.g., `PrayerSettings`, `PrayerTimes`, `ReminderOffset`, `PrayerId`).

No mismatches detected.
