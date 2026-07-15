import { useEffect } from 'react';
import { useSettingsStore } from '@/stores/settings-store';

/** Loads settings on mount and keeps the store in sync with storage. */
export function useSettings() {
  const store = useSettingsStore();
  useEffect(() => {
    void store.init();
    // init is idempotent; run once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return store;
}
