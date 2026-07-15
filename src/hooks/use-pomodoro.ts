import { useCallback, useEffect, useState } from 'react';
import type { PomodoroState } from '@/lib/types';
import { sendToBackground } from '@/lib/messaging';
import { getPomodoro, IDLE_POMODORO } from '@/storage/local';

/** Live Pomodoro state with a ticking remaining-time clock. */
export function usePomodoro() {
  const [state, setState] = useState<PomodoroState>(IDLE_POMODORO);
  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    void getPomodoro().then(setState);
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: chrome.storage.AreaName,
    ) => {
      if (area === 'local' && changes['tf-pomodoro']) {
        setState((changes['tf-pomodoro'].newValue as PomodoroState) ?? IDLE_POMODORO);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  useEffect(() => {
    if (state.phase === 'idle') {
      setRemainingMs(0);
      return;
    }
    const tick = () => setRemainingMs(Math.max(0, state.endsAt - Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [state]);

  const start = useCallback(
    () => void sendToBackground({ type: 'tf:pomodoro', action: 'start' }),
    [],
  );
  const stop = useCallback(
    () => void sendToBackground({ type: 'tf:pomodoro', action: 'stop' }),
    [],
  );
  const skip = useCallback(
    () => void sendToBackground({ type: 'tf:pomodoro', action: 'skip' }),
    [],
  );

  return { state, remainingMs, start, stop, skip };
}
