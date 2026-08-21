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
