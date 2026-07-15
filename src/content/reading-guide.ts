import type { Settings } from '@/lib/types';

/**
 * Reading guide (a tinted bar that follows the cursor) and reading
 * ruler (page dimmed except a clear window around the cursor).
 * Both are pointer-events:none overlays updated on rAF.
 */

let guideEl: HTMLDivElement | null = null;
let rulerEl: HTMLDivElement | null = null;
let rulerWindow: HTMLDivElement | null = null;
let cursorY = window.innerHeight / 2;
let rafPending = false;
let listening = false;

let guideHeight = 32;
let rulerHeight = 120;

function render(): void {
  rafPending = false;
  if (guideEl) {
    guideEl.style.top = `${Math.round(cursorY - guideHeight / 2)}px`;
    guideEl.style.height = `${guideHeight}px`;
  }
  if (rulerWindow) {
    rulerWindow.style.top = `${Math.round(cursorY - rulerHeight / 2)}px`;
    rulerWindow.style.height = `${rulerHeight}px`;
  }
}

function onPointerMove(e: PointerEvent): void {
  cursorY = e.clientY;
  if (!rafPending) {
    rafPending = true;
    requestAnimationFrame(render);
  }
}

function ensureListener(): void {
  if (!listening) {
    listening = true;
    window.addEventListener('pointermove', onPointerMove, { passive: true });
  }
}

function maybeRemoveListener(): void {
  if (listening && !guideEl && !rulerEl) {
    listening = false;
    window.removeEventListener('pointermove', onPointerMove);
  }
}

export function applyReadingGuide(settings: Settings): void {
  const v = settings.vision;
  guideHeight = v.readingGuideHeight;
  rulerHeight = v.readingRulerHeight;

  if (v.readingGuide && !guideEl) {
    guideEl = document.createElement('div');
    guideEl.id = 'tf-reading-guide';
    guideEl.setAttribute('aria-hidden', 'true');
    document.documentElement.appendChild(guideEl);
    ensureListener();
  } else if (!v.readingGuide && guideEl) {
    guideEl.remove();
    guideEl = null;
  }
  if (guideEl) {
    guideEl.style.setProperty('--tf-guide-opacity', String(v.readingGuideOpacity));
  }

  if (v.readingRuler && !rulerEl) {
    rulerEl = document.createElement('div');
    rulerEl.id = 'tf-reading-ruler';
    rulerEl.setAttribute('aria-hidden', 'true');
    rulerWindow = document.createElement('div');
    rulerWindow.className = 'tf-ruler-window';
    rulerEl.appendChild(rulerWindow);
    document.documentElement.appendChild(rulerEl);
    ensureListener();
  } else if (!v.readingRuler && rulerEl) {
    rulerEl.remove();
    rulerEl = null;
    rulerWindow = null;
  }

  maybeRemoveListener();
  if (guideEl || rulerEl) render();
}
