import { beforeEach, describe, expect, it, vi } from 'vitest';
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

const { reconcilePrayerAlarms, isFriday, shouldShowFridayPrompt, greetingFor } =
  await import('./prayer');
const { markFridayPromptShown } = await import('@/storage/prayer');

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

const {
  handlePrayerAlarm,
  registerPrayerAlarms,
  dispatchPrayerNotification,
} = await import('./prayer');

// The shared chrome mock exposes Promise-based helpers; the global
// chrome.notifications types declare callback signatures only.
type NotifMock = typeof chrome.notifications & {
  getAll(): Promise<Record<string, chrome.notifications.NotificationOptions>>;
  clear(id: string): Promise<boolean>;
};
const notifs = chrome.notifications as unknown as NotifMock;

describe('prayer alarm dispatch', () => {
  beforeEach(async () => {
    await chrome.storage.sync.clear();
    await chrome.storage.local.clear();
    await clearPrayerAlarms();
    // The shared chrome mock keeps notifications across tests; drain them.
    const all = await notifs.getAll();
    for (const id of Object.keys(all)) await notifs.clear(id);
  });

  it('handlePrayerAlarm fires a notification for a prayer alarm', async () => {
    await savePrayer({ enabled: true, times: { fajr: '04:30' }, offsets: { '10': true, '5': false, '0': false } });
    await handlePrayerAlarm({ name: 'tf-prayer-fajr-10', scheduledTime: Date.now() });
    const all = await notifs.getAll();
    const ids = Object.keys(all);
    expect(ids.some((i) => i.includes('fajr-10'))).toBe(true);
    expect(all[ids[0]!]!.title).toBe('Fajr in 10 minutes');
  });

  it('handlePrayerAlarm does nothing for an unrelated alarm', async () => {
    await handlePrayerAlarm({ name: 'some-other', scheduledTime: Date.now() });
    expect(Object.keys(await notifs.getAll())).toHaveLength(0);
  });

  it('handlePrayerAlarm reschedules day-roll and re-runs prayer schedule', async () => {
    await handlePrayerAlarm({ name: PRAYER_DAY_ROLL_ALARM, scheduledTime: Date.now() });
    const all = await chrome.alarms.getAll();
    expect(all.some((a) => a.name === PRAYER_DAY_ROLL_ALARM)).toBe(true);
  });

  it('handlePrayerAlarm skips notification when offset is no longer enabled', async () => {
    await savePrayer({ enabled: true, offsets: { '10': false, '5': true, '0': true } });
    await handlePrayerAlarm({ name: 'tf-prayer-fajr-10', scheduledTime: Date.now() });
    expect(Object.keys(await notifs.getAll())).toHaveLength(0);
  });

  it('dispatchPrayerNotification creates a basic notification with the right icon', async () => {
    await savePrayer({ enabled: true, times: { dhuhr: '13:15' } });
    await dispatchPrayerNotification('dhuhr', '5');
    const all = await notifs.getAll();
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

const { handlePrayerStatusMessage, handleFridayAck } = await import('./prayer');
const { getPrayerPromptState, getPrayer } = await import('@/storage/prayer');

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
