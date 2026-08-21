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
