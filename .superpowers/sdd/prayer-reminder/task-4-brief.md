# Task 4 Brief — Alarm scheduling primitives

## Context

Task 3 added storage helpers. Task 4 introduces the prayer alarm scheduler — the first piece of `src/background/prayer.ts`. This is pure scheduling: no notifications, no Friday logic yet (Tasks 5–6 add those).

## Files

- Create: `src/background/prayer.ts`
- Create: `src/background/prayer.test.ts`

## Step 1: Write failing tests

Create `src/background/prayer.test.ts` with this content:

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

## Step 2: Verify failure

`npx vitest run src/background/prayer.test.ts` → fails: `./prayer` module not found.

## Step 3: Create `src/background/prayer.ts`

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

## Step 4: Verify passing

`npx vitest run src/background/prayer.test.ts` → 8 tests pass.

## Step 5: Commit

```bash
git add src/background/prayer.ts src/background/prayer.test.ts
git commit -m "feat(prayer): alarm scheduling primitives + tests"
```

## Done means

- File `src/background/prayer.ts` created with the exports named above.
- File `src/background/prayer.test.ts` created; 8 tests pass.
- One commit, message above.
- No other files touched.