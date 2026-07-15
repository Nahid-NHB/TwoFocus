import { create } from 'zustand';
import { DEFAULT_SETTINGS, PRESETS } from '@/lib/defaults';
import type { DeepPartial, PresetId, Settings } from '@/lib/types';
import {
  getSettings,
  patchSettings,
  resetSettings,
  saveSettings,
  watchSettings,
} from '@/storage/settings';
import { deepMerge } from '@/utils';

interface SettingsStore {
  settings: Settings;
  loaded: boolean;
  /** Load from chrome.storage and start watching for external changes. */
  init: () => Promise<void>;
  /** Optimistically apply a patch and persist it. */
  update: (patch: DeepPartial<Settings>) => Promise<void>;
  applyPreset: (preset: PresetId) => Promise<void>;
  reset: () => Promise<void>;
  importSettings: (json: string) => Promise<boolean>;
}

let watching = false;

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,

  init: async () => {
    const settings = await getSettings();
    set({ settings, loaded: true });
    if (!watching) {
      watching = true;
      watchSettings((next) => set({ settings: next }));
    }
  },

  update: async (patch) => {
    const optimistic = deepMerge(get().settings, patch);
    set({ settings: optimistic });
    await patchSettings(patch);
  },

  applyPreset: async (preset) => {
    if (preset === 'none') {
      await get().update({ preset });
      return;
    }
    const patch = { ...PRESETS[preset], preset } as DeepPartial<Settings>;
    await get().update(patch);
  },

  reset: async () => {
    const settings = await resetSettings();
    set({ settings });
  },

  importSettings: async (json) => {
    try {
      const parsed = JSON.parse(json) as DeepPartial<Settings>;
      if (typeof parsed !== 'object' || parsed === null) return false;
      const next = deepMerge(DEFAULT_SETTINGS, parsed);
      await saveSettings(next);
      set({ settings: next });
      return true;
    } catch {
      return false;
    }
  },
}));

export function exportSettingsJson(settings: Settings): string {
  return JSON.stringify(settings, null, 2);
}
