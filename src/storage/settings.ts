import { DEFAULT_SETTINGS } from '@/lib/defaults';
import type { DeepPartial, Settings } from '@/lib/types';
import { deepMerge } from '@/utils';

const KEY = 'tf-settings';

/**
 * Settings live in chrome.storage.sync so they roam with the user's
 * Chrome profile. Values are always merged over DEFAULT_SETTINGS so
 * adding new fields never breaks existing installs.
 */
export async function getSettings(): Promise<Settings> {
  try {
    const raw = await chrome.storage.sync.get(KEY);
    return deepMerge(DEFAULT_SETTINGS, raw[KEY] as DeepPartial<Settings> | undefined);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.sync.set({ [KEY]: settings });
}

export async function patchSettings(patch: DeepPartial<Settings>): Promise<Settings> {
  const next = deepMerge(await getSettings(), patch);
  await saveSettings(next);
  return next;
}

export async function resetSettings(): Promise<Settings> {
  await saveSettings(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

/** Subscribe to settings changes from any surface. Returns unsubscribe. */
export function watchSettings(callback: (settings: Settings) => void): () => void {
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: chrome.storage.AreaName,
  ) => {
    if (area !== 'sync' || !(KEY in changes)) return;
    callback(deepMerge(DEFAULT_SETTINGS, changes[KEY]?.newValue as DeepPartial<Settings>));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
