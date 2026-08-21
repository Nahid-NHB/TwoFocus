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
    .filter(
      (n): n is string =>
        typeof n === 'string' &&
        n.startsWith(PRAYER_ALARM_PREFIX) &&
        n !== PRAYER_DAY_ROLL_ALARM,
    );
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
