import type { Settings } from '@/lib/types';
import { patchSettings } from '@/storage/settings';
import { addToQueue, getQueue, removeFromQueue } from '@/storage/local';
import {
  jumpTo,
  pauseReading,
  resumeReading,
  setRate,
  setSleepTimer,
  skipNext,
  skipPrev,
  snapshot,
  stopReading,
  subscribeTts,
  type TtsState,
} from '@/voice/tts';

/**
 * Floating mini-player pinned to the page while read-aloud is active.
 * The mini-player is a small, draggable pill at the bottom of the
 * viewport that exposes play/pause, prev/next sentence, speed, and
 * a sleep timer. It mounts in a shadow root so page CSS can't bleed
 * in. It follows the TTS state via subscribeTts() — settings changes
 * (rate, voice, etc.) propagate from the popup too because we mirror
 * them into the TTS engine.
 *
 * The user can disable the mini-player entirely via settings.tts.miniPlayer.
 */

const HOST_ID = 'tf-player-host';
const STORAGE_KEY = 'tf-player-pos';
const IDLE_HIDE_MS = 4000;

const I = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 5v14l12-7z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor"/></svg>',
  prev:
    '<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zM20 6L10 12l10 6z" fill="currentColor"/></svg>',
  next:
    '<svg viewBox="0 0 24 24"><path d="M16 6h2v12h-2zM4 6l10 6L4 18z" fill="currentColor"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 13A8 8 0 1111 4a6.5 6.5 0 009 9z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>',
  close:
    '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  grip: '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.4" fill="currentColor"/><circle cx="15" cy="6" r="1.4" fill="currentColor"/><circle cx="9" cy="12" r="1.4" fill="currentColor"/><circle cx="15" cy="12" r="1.4" fill="currentColor"/><circle cx="9" cy="18" r="1.4" fill="currentColor"/><circle cx="15" cy="18" r="1.4" fill="currentColor"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24"><path d="M6 4h12v17l-6-4-6 4z" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/></svg>',
  bookmarkFilled: '<svg viewBox="0 0 24 24"><path d="M6 4h12v17l-6-4-6 4z" fill="currentColor"/></svg>',
};

const SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const SLEEP_OPTIONS: { label: string; minutes: number }[] = [
  { label: 'Off', minutes: 0 },
  { label: '5 min', minutes: 5 },
  { label: '15 min', minutes: 15 },
  { label: '30 min', minutes: 30 },
  { label: '60 min', minutes: 60 },
];

let host: HTMLElement | null = null;
let shadow: ShadowRoot | null = null;
let settings: Settings | null = null;
let unsubscribe: (() => void) | null = null;
let storageListener: ((changes: Record<string, chrome.storage.StorageChange>, area: chrome.storage.AreaName) => void) | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let lastState: TtsState | null = null;

interface Pos {
  x: number;
  y: number;
}

function styles(): string {
  return `
    :host { all: initial; }
    .wrap {
      position: fixed; left: 50%; bottom: 18px;
      transform: translateX(-50%);
      z-index: 2147483645;
      font-family: system-ui, -apple-system, sans-serif;
      color: #f4f4f6;
      opacity: 0; transition: opacity 180ms ease-out, transform 180ms ease-out;
      pointer-events: none;
    }
    .wrap.visible { opacity: 1; pointer-events: auto; }
    .wrap.dragging { transition: none; cursor: grabbing; }

    .bar {
      display: flex; align-items: center; gap: 10px;
      padding: 10px 12px;
      background: rgba(20, 20, 28, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 16px;
      backdrop-filter: blur(14px);
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.4);
      min-width: 320px; max-width: min(640px, 92vw);
    }
    @media (prefers-color-scheme: light) {
      .bar { background: rgba(248, 248, 252, 0.96); color: #1d1f27; border-color: rgba(0,0,0,0.08); }
    }

    .grip {
      all: unset; cursor: grab; display: grid; place-items: center;
      width: 18px; height: 28px; color: rgba(255,255,255,0.45);
      padding: 0 2px;
    }
    .grip:active { cursor: grabbing; }
    .grip svg { width: 14px; height: 14px; }
    @media (prefers-color-scheme: light) { .grip { color: rgba(0,0,0,0.4); } }

    .play, .nav, .close {
      all: unset; cursor: pointer; display: grid; place-items: center;
      width: 36px; height: 36px; border-radius: 10px;
      color: inherit;
    }
    .play { background: #4f46e5; color: #fff; width: 42px; height: 42px; }
    .play:hover { background: #4338ca; }
    .nav:hover { background: rgba(255,255,255,0.1); }
    .close:hover { background: rgba(255,255,255,0.12); }
    .close { width: 28px; height: 28px; margin-left: 4px; color: rgba(255,255,255,0.7); }
    .queue {
      all: unset; cursor: pointer; display: grid; place-items: center;
      width: 32px; height: 32px; border-radius: 9px;
      color: rgba(255,255,255,0.7);
    }
    .queue:hover { background: rgba(255,255,255,0.12); color: #fff; }
    .queue[aria-pressed="true"] { color: #facc15; }
    @media (prefers-color-scheme: light) {
      .nav:hover { background: rgba(0,0,0,0.06); }
      .close:hover { background: rgba(0,0,0,0.08); }
      .close { color: rgba(0,0,0,0.55); }
      .queue { color: rgba(0,0,0,0.55); }
      .queue:hover { background: rgba(0,0,0,0.08); color: #1d1f27; }
    }
    .play svg, .nav svg, .close svg { width: 18px; height: 18px; }
    .play svg { width: 20px; height: 20px; }

    .play[disabled], .nav[disabled] { opacity: 0.4; cursor: default; }

    .progress {
      flex: 1; min-width: 80px;
      display: flex; flex-direction: column; gap: 4px;
    }
    .progress-meta {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 11px; font-weight: 500; opacity: 0.78;
    }
    .progress-title {
      max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .progress-bar {
      position: relative; height: 4px; border-radius: 2px;
      background: rgba(255,255,255,0.18); cursor: pointer;
    }
    @media (prefers-color-scheme: light) {
      .progress-bar { background: rgba(0,0,0,0.12); }
    }
    .progress-fill {
      position: absolute; top: 0; left: 0; bottom: 0;
      background: #4f46e5; border-radius: 2px;
      transition: width 250ms ease-out;
    }

    .pop {
      position: relative;
    }
    .pop-btn {
      all: unset; cursor: pointer; display: grid; place-items: center;
      padding: 4px 10px; min-width: 56px; height: 28px;
      border-radius: 8px; font-size: 12px; font-weight: 600;
      background: rgba(255,255,255,0.1); color: inherit;
    }
    .pop-btn:hover { background: rgba(255,255,255,0.18); }
    @media (prefers-color-scheme: light) {
      .pop-btn { background: rgba(0,0,0,0.06); }
      .pop-btn:hover { background: rgba(0,0,0,0.12); }
    }
    .pop-btn svg { width: 12px; height: 12px; margin-right: 4px; }

    .menu {
      position: absolute; bottom: calc(100% + 6px); right: 0;
      min-width: 140px; padding: 4px;
      background: rgba(28, 28, 36, 0.98); color: #f4f4f6;
      border: 1px solid rgba(255,255,255,0.14);
      border-radius: 10px;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
      display: none;
    }
    .pop.open .menu { display: block; }
    .menu button {
      all: unset; cursor: pointer; display: block; width: 100%;
      padding: 7px 10px; border-radius: 7px; font-size: 12px;
      color: inherit;
    }
    .menu button:hover { background: rgba(255,255,255,0.1); }
    .menu button[aria-checked="true"] { color: #a5b4fc; font-weight: 600; }
    .menu-section {
      padding: 6px 10px 4px; font-size: 10px; font-weight: 700;
      letter-spacing: 0.06em; text-transform: uppercase;
      opacity: 0.6;
    }
  `;
}

function ensureRoot(): ShadowRoot | null {
  if (shadow) return shadow;
  if (!document.documentElement) return null;
  host = document.createElement('div');
  host.id = HOST_ID;
  shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = styles();
  const wrap = document.createElement('div');
  wrap.className = 'wrap';
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', 'Read aloud controls');
  shadow.append(style, wrap);
  document.documentElement.appendChild(host);
  applyStoredPosition(wrap);
  return shadow;
}

function applyStoredPosition(wrap: HTMLElement): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const pos = JSON.parse(raw) as Pos;
    if (typeof pos.x === 'number' && typeof pos.y === 'number') {
      wrap.style.left = `${pos.x}px`;
      wrap.style.top = `${pos.y}px`;
      wrap.style.bottom = 'auto';
      wrap.style.transform = 'none';
    }
  } catch {
    // ignore
  }
}

function persistPosition(wrap: HTMLElement): void {
  const rect = wrap.getBoundingClientRect();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ x: rect.left, y: rect.top }));
  } catch {
    // ignore
  }
}

function render(state: TtsState): void {
  if (!settings) return;
  lastState = state;
  const root = ensureRoot();
  if (!root || !host) return;
  const wrap = root.querySelector<HTMLElement>('.wrap');
  if (!wrap) return;
  if (!state.active) {
    wrap.classList.remove('visible');
    return;
  }
  wrap.classList.add('visible');

  const playing = state.playing;
  const playBtn = wrap.querySelector<HTMLButtonElement>('.play');
  if (playBtn) {
    playBtn.innerHTML = playing ? I.pause : I.play;
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Resume');
  }

  const prevBtn = wrap.querySelector<HTMLButtonElement>('[data-action="prev"]');
  const nextBtn = wrap.querySelector<HTMLButtonElement>('[data-action="next"]');
  if (prevBtn) prevBtn.toggleAttribute('disabled', state.index <= 0);
  if (nextBtn) nextBtn.toggleAttribute('disabled', state.index >= state.total - 1);

  const meta = wrap.querySelector<HTMLElement>('.progress-meta');
  if (meta) {
    const title = state.source?.title ?? document.title;
    const truncated = title.length > 28 ? `${title.slice(0, 28)}…` : title;
    meta.innerHTML = `
      <span class="progress-title" title="${escapeAttr(title)}">${escapeText(truncated)}</span>
      <span>${state.index + 1} / ${state.total}${state.sleepEndsAt ? ' · 💤' : ''}</span>
    `;
  }
  const fill = wrap.querySelector<HTMLElement>('.progress-fill');
  if (fill) {
    const pct = state.total > 0 ? ((state.index + 1) / state.total) * 100 : 0;
    fill.style.width = `${pct}%`;
  }

  const speedBtn = wrap.querySelector<HTMLElement>('.speed .pop-btn');
  if (speedBtn?.firstChild) {
    speedBtn.firstChild.textContent = `${state.rate.toFixed(2).replace(/\.?0+$/, '')}×`;
  }
  const sleepBtn = wrap.querySelector<HTMLElement>('.sleep .pop-btn');
  if (sleepBtn?.firstChild) {
    const remaining = state.sleepEndsAt
      ? formatRemaining(state.sleepEndsAt - Date.now())
      : 'Sleep';
    sleepBtn.firstChild.textContent = remaining;
  }
}

function escapeText(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c);
}
function escapeAttr(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
}

function formatRemaining(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return m > 0 ? `💤 ${m}m` : `💤 ${s}s`;
}

function mount(): void {
  const root = ensureRoot();
  if (!root || !host) return;
  const wrap = root.querySelector<HTMLElement>('.wrap');
  if (!wrap) return;
  if (wrap.dataset.mounted === '1') return;
  wrap.dataset.mounted = '1';

  wrap.innerHTML = `
    <div class="bar">
      <button class="grip" aria-label="Move player" title="Drag to move">${I.grip}</button>
      <button class="nav" data-action="prev" aria-label="Previous sentence">${I.prev}</button>
      <button class="play" aria-label="Play">${I.play}</button>
      <button class="nav" data-action="next" aria-label="Next sentence">${I.next}</button>
      <div class="progress">
        <div class="progress-meta">
          <span class="progress-title"></span>
          <span></span>
        </div>
        <div class="progress-bar" role="slider"
             aria-label="Reading progress" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0">
          <div class="progress-fill"></div>
        </div>
      </div>
      <div class="pop speed">
        <button class="pop-btn" aria-haspopup="true" aria-expanded="false">1×</button>
        <div class="menu" role="menu">
          <div class="menu-section">Speed</div>
          ${SPEED_PRESETS.map(
            (r) =>
              `<button data-speed="${r}" role="menuitemradio">${r}×</button>`,
          ).join('')}
        </div>
      </div>
      <div class="pop sleep">
        <button class="pop-btn" aria-haspopup="true" aria-expanded="false">Sleep</button>
        <div class="menu" role="menu">
          <div class="menu-section">Sleep timer</div>
          ${SLEEP_OPTIONS.map(
            (o) =>
              `<button data-sleep="${o.minutes}" role="menuitemradio">${o.label}</button>`,
          ).join('')}
        </div>
      </div>
      <button class="queue" data-action="queue" aria-label="Save to listen queue" title="Save to listen queue">${I.bookmark}</button>
      <button class="close" aria-label="Close read aloud">${I.close}</button>
    </div>
  `;

  // Wire interactions
  const playBtn = wrap.querySelector<HTMLButtonElement>('.play');
  playBtn?.addEventListener('click', () => {
    if (!lastState) return;
    if (lastState.playing) pauseReading();
    else resumeReading();
  });
  wrap.querySelector<HTMLButtonElement>('[data-action="prev"]')?.addEventListener('click', () =>
    skipPrev(),
  );
  wrap.querySelector<HTMLButtonElement>('[data-action="next"]')?.addEventListener('click', () =>
    skipNext(),
  );
  wrap.querySelector<HTMLButtonElement>('.close')?.addEventListener('click', () => {
    stopReading();
    void patchSettings({ tts: { miniPlayer: false } });
  });
  wrap
    .querySelector<HTMLButtonElement>('[data-action="queue"]')
    ?.addEventListener('click', () => {
      void toggleQueue();
    });

  // Progress bar click → jump
  const bar = wrap.querySelector<HTMLDivElement>('.progress-bar');
  bar?.addEventListener('click', (e) => {
    if (!lastState || lastState.total <= 0) return;
    const rect = bar.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    jumpTo(Math.floor((lastState.total - 1) * ratio));
  });

  // Popovers
  wrap.querySelectorAll<HTMLElement>('.pop').forEach((pop) => {
    const btn = pop.querySelector<HTMLButtonElement>('.pop-btn');
    btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      // Close any other popovers first
      wrap.querySelectorAll<HTMLElement>('.pop.open').forEach((p) => {
        if (p !== pop) {
          p.classList.remove('open');
          p.querySelector<HTMLButtonElement>('.pop-btn')?.setAttribute('aria-expanded', 'false');
        }
      });
      const open = pop.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(open));
    });
  });
  speedMenu(wrap);
  sleepMenu(wrap);
  document.addEventListener('click', () => closeAllPops(wrap));

  // Dragging
  const grip = wrap.querySelector<HTMLButtonElement>('.grip');
  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;
  grip?.addEventListener('pointerdown', (e) => {
    dragging = true;
    const rect = wrap.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    grip.setPointerCapture(e.pointerId);
    wrap.classList.add('dragging');
  });
  grip?.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const x = Math.max(8, Math.min(window.innerWidth - wrap.offsetWidth - 8, e.clientX - offsetX));
    const y = Math.max(8, Math.min(window.innerHeight - 60, e.clientY - offsetY));
    wrap.style.left = `${x}px`;
    wrap.style.top = `${y}px`;
    wrap.style.bottom = 'auto';
    wrap.style.transform = 'none';
  });
  grip?.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    wrap.classList.remove('dragging');
    persistPosition(wrap);
  });

  // Keyboard when player is focused
  wrap.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'k') {
      e.preventDefault();
      if (lastState?.playing) pauseReading();
      else resumeReading();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      skipNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      skipPrev();
    } else if (e.key === 'Escape') {
      stopReading();
    }
  });

  // Auto-hide when idle (no interaction, no speech).
  wrap.addEventListener('pointermove', () => scheduleIdleHide());
  wrap.addEventListener('pointerdown', () => scheduleIdleHide());
  scheduleIdleHide();
}

function scheduleIdleHide(): void {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!lastState) return;
    if (lastState.playing) return; // never hide while speaking
    const wrap = shadow?.querySelector<HTMLElement>('.wrap');
    if (!wrap) return;
    if (wrap.dataset.dragging === '1') return;
    wrap.classList.remove('visible');
  }, IDLE_HIDE_MS);
}

function closeAllPops(wrap: HTMLElement): void {
  wrap.querySelectorAll<HTMLElement>('.pop.open').forEach((p) => {
    p.classList.remove('open');
    p.querySelector<HTMLButtonElement>('.pop-btn')?.setAttribute('aria-expanded', 'false');
  });
}

function speedMenu(wrap: HTMLElement): void {
  const menu = wrap.querySelector<HTMLElement>('.speed .menu');
  if (!menu) return;
  menu.querySelectorAll<HTMLButtonElement>('button[data-speed]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const rate = Number(b.dataset.speed);
      if (settings) {
        setRate(settings, rate);
        void patchSettings({ tts: { rate } });
      }
      closeAllPops(wrap);
    });
  });
}

function sleepMenu(wrap: HTMLElement): void {
  const menu = wrap.querySelector<HTMLElement>('.sleep .menu');
  if (!menu) return;
  menu.querySelectorAll<HTMLButtonElement>('button[data-sleep]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const minutes = Number(b.dataset.sleep ?? 0);
      setSleepTimer(minutes);
      void patchSettings({ tts: { sleepMinutes: minutes } });
      closeAllPops(wrap);
    });
  });
}

function refreshSleepMenuChecks(): void {
  if (!shadow) return;
  const menu = shadow.querySelector<HTMLElement>('.sleep .menu');
  if (!menu) return;
  const state = snapshot();
  menu.querySelectorAll<HTMLButtonElement>('button[data-sleep]').forEach((b) => {
    const minutes = Number(b.dataset.sleep ?? 0);
    const active =
      (minutes === 0 && state.sleepEndsAt === 0) ||
      (minutes > 0 && state.sleepEndsAt > 0 && state.sleepEndsAt - Date.now() > minutes * 60_000 - 5000);
    b.setAttribute('aria-checked', String(active));
  });
}

function refreshSpeedMenuChecks(): void {
  if (!shadow) return;
  const menu = shadow.querySelector<HTMLElement>('.speed .menu');
  if (!menu) return;
  const state = snapshot();
  menu.querySelectorAll<HTMLButtonElement>('button[data-speed]').forEach((b) => {
    const rate = Number(b.dataset.speed);
    b.setAttribute('aria-checked', String(Math.abs(rate - state.rate) < 0.01));
  });
}

async function isCurrentQueued(): Promise<boolean> {
  const queue = await getQueue();
  return queue.some((e) => e.url === location.href);
}

async function refreshQueueButton(): Promise<void> {
  if (!shadow) return;
  const btn = shadow.querySelector<HTMLButtonElement>('[data-action="queue"]');
  if (!btn) return;
  const queued = await isCurrentQueued();
  btn.setAttribute('aria-pressed', String(queued));
  btn.innerHTML = queued ? I.bookmarkFilled : I.bookmark;
  btn.setAttribute(
    'title',
    queued ? 'Remove from listen queue' : 'Save to listen queue',
  );
  btn.setAttribute(
    'aria-label',
    queued ? 'Remove from listen queue' : 'Save to listen queue',
  );
}

async function toggleQueue(): Promise<void> {
  const queued = await isCurrentQueued();
  if (queued) {
    await removeFromQueue(location.href);
  } else {
    await addToQueue(location.href, document.title);
  }
  await refreshQueueButton();
}

export function applyPlayer(next: Settings): void {
  settings = next;
  if (!next.tts.miniPlayer) {
    unmount();
    return;
  }
  mount();
  if (!unsubscribe) {
    unsubscribe = subscribeTts((state) => {
      render(state);
      refreshSleepMenuChecks();
      refreshSpeedMenuChecks();
    });
  }
  if (!storageListener) {
    storageListener = (changes, area) => {
      if (area === 'local' && changes['tf-reading']) void refreshQueueButton();
    };
    chrome.storage.onChanged.addListener(storageListener);
  }
  void refreshQueueButton();
  // Apply sleep timer if a previous value survived a reload.
  if (next.tts.sleepMinutes > 0) {
    setSleepTimer(next.tts.sleepMinutes);
  }
}

function unmount(): void {
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
  if (storageListener) {
    chrome.storage.onChanged.removeListener(storageListener);
    storageListener = null;
  }
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  host?.remove();
  host = null;
  shadow = null;
}
