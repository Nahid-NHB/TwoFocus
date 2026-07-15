import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installChromeMock } from '@/test/chrome-mock';

installChromeMock();

const { getSettings, patchSettings, resetSettings, watchSettings } = await import('./settings');
const { DEFAULT_SETTINGS } = await import('@/lib/defaults');

describe('settings storage', () => {
  beforeEach(async () => {
    await chrome.storage.sync.clear();
  });

  it('returns defaults when storage is empty', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('patches deeply and persists', async () => {
    const next = await patchSettings({ vision: { textScale: 150 } });
    expect(next.vision.textScale).toBe(150);
    expect(next.vision.dyslexicFont).toBe(false);
    expect((await getSettings()).vision.textScale).toBe(150);
  });

  it('merges stored partials over defaults (forward compatibility)', async () => {
    await chrome.storage.sync.set({ 'tf-settings': { vision: { textScale: 120 } } });
    const settings = await getSettings();
    expect(settings.vision.textScale).toBe(120);
    expect(settings.tts.rate).toBe(DEFAULT_SETTINGS.tts.rate);
  });

  it('resets to defaults', async () => {
    await patchSettings({ toolbar: true });
    await resetSettings();
    expect((await getSettings()).toolbar).toBe(false);
  });

  it('notifies watchers on change and supports unsubscribe', async () => {
    const seen = vi.fn();
    const unwatch = watchSettings(seen);
    await patchSettings({ vision: { hideImages: true } });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen.mock.calls[0]![0].vision.hideImages).toBe(true);
    unwatch();
    await patchSettings({ vision: { hideImages: false } });
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
