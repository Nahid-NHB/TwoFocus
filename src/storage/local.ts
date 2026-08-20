import type { DayStats, PomodoroState, ReadingEntry } from '@/lib/types';
import { isoDate } from '@/utils';

/**
 * Device-local data (stats, pomodoro state, reading history).
 * Kept out of sync storage: it is high-churn and per-device.
 */

const STATS_KEY = 'tf-stats';
const POMODORO_KEY = 'tf-pomodoro';
const READING_KEY = 'tf-reading';

export const IDLE_POMODORO: PomodoroState = {
  phase: 'idle',
  endsAt: 0,
  completedInCycle: 0,
  completedToday: 0,
};

function emptyDay(date: string): DayStats {
  return {
    date,
    browsingSeconds: 0,
    readingSeconds: 0,
    ttsSeconds: 0,
    sessionsCompleted: 0,
    pagesVisited: 0,
  };
}

export async function getStats(days = 7): Promise<DayStats[]> {
  const raw = await chrome.storage.local.get(STATS_KEY);
  const map = (raw[STATS_KEY] ?? {}) as Record<string, DayStats>;
  const out: DayStats[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = isoDate(d);
    out.push(map[key] ?? emptyDay(key));
  }
  return out;
}

export async function bumpStats(patch: Partial<Omit<DayStats, 'date'>>): Promise<void> {
  const key = isoDate();
  const raw = await chrome.storage.local.get(STATS_KEY);
  const map = (raw[STATS_KEY] ?? {}) as Record<string, DayStats>;
  const day = map[key] ?? emptyDay(key);
  map[key] = {
    ...day,
    browsingSeconds: day.browsingSeconds + (patch.browsingSeconds ?? 0),
    readingSeconds: day.readingSeconds + (patch.readingSeconds ?? 0),
    ttsSeconds: day.ttsSeconds + (patch.ttsSeconds ?? 0),
    sessionsCompleted: day.sessionsCompleted + (patch.sessionsCompleted ?? 0),
    pagesVisited: day.pagesVisited + (patch.pagesVisited ?? 0),
  };
  // Keep only the last 30 days.
  const keys = Object.keys(map).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 30))) delete map[k];
  await chrome.storage.local.set({ [STATS_KEY]: map });
}

export async function getPomodoro(): Promise<PomodoroState> {
  const raw = await chrome.storage.local.get(POMODORO_KEY);
  return (raw[POMODORO_KEY] as PomodoroState | undefined) ?? IDLE_POMODORO;
}

export async function setPomodoro(state: PomodoroState): Promise<void> {
  await chrome.storage.local.set({ [POMODORO_KEY]: state });
}

// ---------------------------------------------------------------------------
// Reading assistant
// ---------------------------------------------------------------------------

export async function getReadingMap(): Promise<Record<string, ReadingEntry>> {
  const raw = await chrome.storage.local.get(READING_KEY);
  return (raw[READING_KEY] ?? {}) as Record<string, ReadingEntry>;
}

export async function upsertReadingEntry(
  url: string,
  patch: Partial<ReadingEntry>,
): Promise<ReadingEntry> {
  const map = await getReadingMap();
  const existing = map[url] ?? {
    url,
    title: '',
    progress: 0,
    readingMinutes: 0,
    lastVisited: Date.now(),
    bookmarked: false,
    highlights: [],
  };
  const next = { ...existing, ...patch, url };
  map[url] = next;
  // Cap history at 200 entries, dropping the oldest non-bookmarked first.
  const entries = Object.values(map);
  if (entries.length > 200) {
    entries
      .filter((e) => !e.bookmarked)
      .sort((a, b) => a.lastVisited - b.lastVisited)
      .slice(0, entries.length - 200)
      .forEach((e) => delete map[e.url]);
  }
  await chrome.storage.local.set({ [READING_KEY]: map });
  return next;
}

export async function addReadingMinutes(url: string, minutes: number): Promise<void> {
  const map = await getReadingMap();
  const entry = map[url];
  await upsertReadingEntry(url, {
    readingMinutes: (entry?.readingMinutes ?? 0) + minutes,
    lastVisited: Date.now(),
  });
}

// ---------------------------------------------------------------------------
// Listen queue
// ---------------------------------------------------------------------------

const QUEUE_CAP = 50;

/** Entries the user has saved to the listen queue, oldest-queued first. */
export async function getQueue(): Promise<ReadingEntry[]> {
  const map = await getReadingMap();
  return Object.values(map)
    .filter((e) => (e.queuedAt ?? 0) > 0)
    .sort((a, b) => (a.queuedAt ?? 0) - (b.queuedAt ?? 0));
}

/** Add (or refresh) an entry in the listen queue. */
export async function addToQueue(url: string, title?: string): Promise<ReadingEntry> {
  const map = await getReadingMap();
  const existing = map[url];
  const patch: Partial<ReadingEntry> = existing?.queuedAt
    ? { lastVisited: Date.now() }
    : { queuedAt: Date.now() };
  if (title && !existing?.title) patch.title = title;
  const next = await upsertReadingEntry(url, patch);
  await enforceQueueCap();
  return next;
}

/** Remove an entry from the listen queue. Keeps the rest of the
 *  reading-history record intact. */
export async function removeFromQueue(url: string): Promise<void> {
  const map = await getReadingMap();
  if (!map[url]) return;
  await upsertReadingEntry(url, { queuedAt: 0 });
}

/** Mark an entry as fully listened. */
export async function markListened(url: string): Promise<void> {
  await upsertReadingEntry(url, { listenedAt: Date.now() });
}

/** Drop the oldest non-bookmarked queued entries when over QUEUE_CAP. */
async function enforceQueueCap(): Promise<void> {
  const map = await getReadingMap();
  const queued = Object.values(map)
    .filter((e) => (e.queuedAt ?? 0) > 0)
    .sort((a, b) => (a.queuedAt ?? 0) - (b.queuedAt ?? 0));
  if (queued.length <= QUEUE_CAP) return;
  const overflow = queued.slice(0, queued.length - QUEUE_CAP);
  for (const e of overflow) {
    if (!e.bookmarked) map[e.url] = { ...e, queuedAt: 0 };
  }
  await chrome.storage.local.set({ [READING_KEY]: map });
}

export async function deleteReadingEntry(url: string): Promise<void> {
  const map = await getReadingMap();
  delete map[url];
  await chrome.storage.local.set({ [READING_KEY]: map });
}
