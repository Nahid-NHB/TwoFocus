import type { PomodoroState, Settings } from '@/lib/types';
import { getPomodoro, setPomodoro, bumpStats } from '@/storage/local';
import { getSettings } from '@/storage/settings';

/**
 * Pomodoro engine. State lives in storage.local; phase transitions are
 * driven by chrome.alarms so they survive service-worker suspension.
 */

export const POMODORO_ALARM = 'tf-pomodoro-phase-end';
const BADGE_ALARM = 'tf-badge-tick';

function minutesFor(phase: PomodoroState['phase'], settings: Settings): number {
  switch (phase) {
    case 'work':
      return settings.timer.workMinutes;
    case 'break':
      return settings.timer.breakMinutes;
    case 'long-break':
      return settings.timer.longBreakMinutes;
    default:
      return 0;
  }
}

async function enterPhase(
  phase: PomodoroState['phase'],
  previous: PomodoroState,
): Promise<PomodoroState> {
  const settings = await getSettings();
  const state: PomodoroState = {
    ...previous,
    phase,
    endsAt: phase === 'idle' ? 0 : Date.now() + minutesFor(phase, settings) * 60_000,
  };
  await setPomodoro(state);
  await chrome.alarms.clear(POMODORO_ALARM);
  await chrome.alarms.clear(BADGE_ALARM);
  if (phase !== 'idle') {
    await chrome.alarms.create(POMODORO_ALARM, { when: state.endsAt });
    await chrome.alarms.create(BADGE_ALARM, { periodInMinutes: 1 });
  }
  await updateBadge(state);
  return state;
}

export async function startPomodoro(): Promise<PomodoroState> {
  return enterPhase('work', await getPomodoro());
}

export async function stopPomodoro(): Promise<PomodoroState> {
  const state = await enterPhase('idle', await getPomodoro());
  return state;
}

/** Move to whatever phase comes after the current one. */
export async function advancePomodoro(): Promise<PomodoroState> {
  const current = await getPomodoro();
  const settings = await getSettings();
  if (current.phase === 'work') {
    const completedInCycle = current.completedInCycle + 1;
    const completedToday = current.completedToday + 1;
    await bumpStats({ sessionsCompleted: 1 });
    const next: PomodoroState = { ...current, completedInCycle, completedToday };
    const isLong = completedInCycle >= settings.timer.sessionsPerCycle;
    return enterPhase(isLong ? 'long-break' : 'break', {
      ...next,
      completedInCycle: isLong ? 0 : completedInCycle,
    });
  }
  if (current.phase === 'break' || current.phase === 'long-break') {
    return enterPhase('work', current);
  }
  return current;
}

export async function updateBadge(state?: PomodoroState): Promise<void> {
  const s = state ?? (await getPomodoro());
  if (s.phase === 'idle' || s.endsAt === 0) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  const minutes = Math.max(0, Math.ceil((s.endsAt - Date.now()) / 60_000));
  await chrome.action.setBadgeBackgroundColor({
    color: s.phase === 'work' ? '#4f46e5' : '#059669',
  });
  await chrome.action.setBadgeText({ text: `${minutes}m` });
}

export function registerPomodoroAlarms(): void {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === POMODORO_ALARM) void advancePomodoro();
    if (alarm.name === BADGE_ALARM) void updateBadge();
  });
}
