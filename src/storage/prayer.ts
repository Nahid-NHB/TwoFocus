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