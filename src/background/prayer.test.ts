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
    const now = at(13, 0);
    // Dhuhr at 13:00; 10-min reminder fires at 12:50 — already past noon.
    const next = nextOccurrence('13:00', 10, now);
    expect(next.getDate()).toBe(now.getDate() + 1);
    expect(next.getHours()).toBe(12);
    expect(next.getMinutes()).toBe(50);
  });

  it('schedulePrayerAlarms creates up to 15 prayer alarms when all enabled', async () => {
    await savePrayer({ enabled: true });
    await schedulePrayerAlarms(at(0, 0));
    const names = await getScheduledPrayerAlarms();
    expect(names).toHaveLength(15);
    expect(new Set(names).size).toBe(15);
    names.forEach((n) => expect(n.startsWith(PRAYER_ALARM_PREFIX)).toBe(true));
  });

  it('schedulePrayerAlarms respects disabled offsets', async () => {
    await savePrayer({ enabled: true, offsets: { '10': false } });
    await schedulePrayerAlarms(at(0, 0));
    const names = await getScheduledPrayerAlarms();
    expect(names).toHaveLength(10);
    expect(names.every((n) => !n.endsWith('-10'))).toBe(true);
  });

  it('schedulePrayerAlarms is idempotent (no duplicates on re-run)', async () => {
    await savePrayer({ enabled: true });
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
    await savePrayer({ enabled: true });
    await schedulePrayerAlarms(at(0, 0));
    await clearPrayerAlarms();
    expect(await getScheduledPrayerAlarms()).toHaveLength(0);
  });
});
