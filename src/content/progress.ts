import type { Settings } from '@/lib/types';
import { sendToBackground } from '@/lib/messaging';
import { addReadingMinutes, upsertReadingEntry } from '@/storage/local';
import { isReading } from '@/voice/tts';
import { throttle } from '@/utils';

/**
 * Reading progress bar + time tracking. Sends lightweight heartbeats
 * to the background stats collector while the tab is visible, and
 * keeps the reading-history entry for this URL up to date.
 */

let barEl: HTMLDivElement | null = null;
let scrollListener: (() => void) | null = null;
let heartbeat: ReturnType<typeof setInterval> | undefined;
let visitedTracked = false;

const HEARTBEAT_SECONDS = 15;

function progressFraction(): number {
  const doc = document.documentElement;
  const max = doc.scrollHeight - window.innerHeight;
  return max > 60 ? Math.min(1, window.scrollY / max) : 0;
}

const persistProgress = throttle(() => {
  void upsertReadingEntry(location.href, {
    title: document.title,
    progress: progressFraction(),
    lastVisited: Date.now(),
  });
}, 5000);

export function applyProgressBar(settings: Settings): void {
  const want = settings.cognitive.progressBar;
  if (want && !barEl) {
    barEl = document.createElement('div');
    barEl.id = 'tf-progress-bar';
    barEl.setAttribute('aria-hidden', 'true');
    document.documentElement.appendChild(barEl);
    scrollListener = throttle(() => {
      if (barEl) barEl.style.width = `${progressFraction() * 100}%`;
      persistProgress();
    }, 100);
    window.addEventListener('scroll', scrollListener, { passive: true });
    scrollListener();
  } else if (!want && barEl) {
    barEl.remove();
    barEl = null;
    if (scrollListener) window.removeEventListener('scroll', scrollListener);
    scrollListener = null;
  }
}

export function startTracking(): void {
  if (!visitedTracked) {
    visitedTracked = true;
    void sendToBackground({ type: 'tf:track', pagesVisited: 1 });
    void upsertReadingEntry(location.href, {
      title: document.title,
      lastVisited: Date.now(),
    });
  }
  if (heartbeat) return;
  heartbeat = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    void sendToBackground({ type: 'tf:track', browsingSeconds: HEARTBEAT_SECONDS });
    // Count as reading time when the user is actually moving through content.
    if (progressFraction() > 0.02) {
      void sendToBackground({ type: 'tf:track', readingSeconds: HEARTBEAT_SECONDS });
      void addReadingMinutes(location.href, HEARTBEAT_SECONDS / 60).catch(() => undefined);
    }
    // Track listen time separately so the user can see how much of
    // their reading time was consumed by the read-aloud engine.
    if (isReading()) {
      void sendToBackground({ type: 'tf:track', ttsSeconds: HEARTBEAT_SECONDS });
    }
  }, HEARTBEAT_SECONDS * 1000);
}

export function stopTracking(): void {
  clearInterval(heartbeat);
  heartbeat = undefined;
}
