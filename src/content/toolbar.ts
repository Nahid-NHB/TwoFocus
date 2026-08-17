import type { Settings } from '@/lib/types';
import { sendToBackground } from '@/lib/messaging';
import { patchSettings } from '@/storage/settings';
import { clamp } from '@/utils';
import { toggleFocusMode } from './focus-mode';
import { toggleReading, isReading } from '@/voice/tts';
import { toggleVoiceControl, isVoiceRunning } from '@/voice/recognition';

/**
 * Floating accessibility toolbar rendered in a shadow root.
 * Gives one-tap access to the most used features without opening
 * the popup. Draggable vertically; position persists per tab.
 */

interface ToolbarButton {
  id: string;
  label: string;
  svg: string;
  isActive?: (s: Settings) => boolean;
  onClick: (s: Settings) => void;
}

const I = {
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  minus:
    '<svg viewBox="0 0 24 24"><path d="M5 12h14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  font: '<svg viewBox="0 0 24 24"><path d="M4 19L10.5 5h1L18 19M6.5 14h9" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 012-2h5v18H6a2 2 0 01-2-2zM13 3h5a2 2 0 012 2v14a2 2 0 01-2 2h-5z" stroke="currentColor" stroke-width="2" fill="none"/></svg>',
  speaker:
    '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  guide:
    '<svg viewBox="0 0 24 24"><path d="M3 8h18M3 16h18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="3" y="10.5" width="18" height="3" rx="1.5" fill="currentColor"/></svg>',
  ruler:
    '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="6" rx="1.5" stroke="currentColor" stroke-width="2" fill="none"/><path d="M3 4h18M3 20h18" stroke="currentColor" stroke-width="1.5" opacity="0.5"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 13A8 8 0 1111 4a6.5 6.5 0 009 9z" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" stroke-width="2" fill="none"/><path d="M5 11a7 7 0 0014 0M12 18v3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  translate:
    '<svg viewBox="0 0 24 24"><path d="M3 5h12M9 3v2M11 5c0 4.5-3.5 8-8 8M5.5 9.5C7 13 9 15 12 16M14 21l5-11 5 11M16 17h6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close:
    '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  grip: '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.4" fill="currentColor"/><circle cx="15" cy="6" r="1.4" fill="currentColor"/><circle cx="9" cy="12" r="1.4" fill="currentColor"/><circle cx="15" cy="12" r="1.4" fill="currentColor"/><circle cx="9" cy="18" r="1.4" fill="currentColor"/><circle cx="15" cy="18" r="1.4" fill="currentColor"/></svg>',
};

const BUTTONS: ToolbarButton[] = [
  {
    id: 'text-up',
    label: 'Increase text size',
    svg: I.plus,
    onClick: (s) =>
      void patchSettings({ vision: { textScale: clamp(s.vision.textScale + 10, 50, 250) } }),
  },
  {
    id: 'text-down',
    label: 'Decrease text size',
    svg: I.minus,
    onClick: (s) =>
      void patchSettings({ vision: { textScale: clamp(s.vision.textScale - 10, 50, 250) } }),
  },
  {
    id: 'dyslexic',
    label: 'Dyslexia-friendly font',
    svg: I.font,
    isActive: (s) => s.vision.dyslexicFont,
    onClick: (s) => void patchSettings({ vision: { dyslexicFont: !s.vision.dyslexicFont } }),
  },
  {
    id: 'focus',
    label: 'Focus Mode (reader view)',
    svg: I.book,
    onClick: (s) => toggleFocusMode(s),
  },
  {
    id: 'read',
    label: 'Read aloud',
    svg: I.speaker,
    isActive: () => isReading(),
    onClick: (s) => toggleReading(s),
  },
  {
    id: 'guide',
    label: 'Reading guide',
    svg: I.guide,
    isActive: (s) => s.vision.readingGuide,
    onClick: (s) => void patchSettings({ vision: { readingGuide: !s.vision.readingGuide } }),
  },
  {
    id: 'ruler',
    label: 'Reading ruler',
    svg: I.ruler,
    isActive: (s) => s.vision.readingRuler,
    onClick: (s) => void patchSettings({ vision: { readingRuler: !s.vision.readingRuler } }),
  },
  {
    id: 'dark',
    label: 'Dark page theme',
    svg: I.moon,
    isActive: (s) => s.vision.pageTheme === 'dark',
    onClick: (s) =>
      void patchSettings({
        vision: { pageTheme: s.vision.pageTheme === 'dark' ? 'none' : 'dark' },
      }),
  },
  {
    id: 'voice',
    label: 'Voice control',
    svg: I.mic,
    isActive: () => isVoiceRunning(),
    onClick: (s) => toggleVoiceControl(s),
  },
  {
    id: 'translate-en',
    label: 'Translate selection to English',
    svg: I.translate,
    onClick: () => {
      // Selection must be read at click time — toolbar buttons fire later.
      const selection = window.getSelection()?.toString().trim() ?? '';
      if (!selection) {
        // Still open the side panel so the user sees the friendly "Select some
        // text" hint rather than silently doing nothing.
        void sendToBackground({
          type: 'tf:open-sidepanel',
          intent: { action: 'translate', targetLanguage: 'en' },
        });
        return;
      }
      void sendToBackground({
        type: 'tf:open-sidepanel',
        intent: { action: 'translate', text: selection, targetLanguage: 'en' },
      });
    },
  },
  {
    id: 'hide',
    label: 'Hide toolbar',
    svg: I.close,
    onClick: () => void patchSettings({ toolbar: false }),
  },
];

let host: HTMLElement | null = null;
let shadow: ShadowRoot | null = null;
let currentSettings: Settings | null = null;

function styles(): string {
  return `
    :host { all: initial; }
    .bar {
      position: fixed; right: 14px; top: 50%; transform: translateY(-50%);
      display: flex; flex-direction: column; gap: 2px;
      background: rgba(250, 250, 253, 0.86);
      backdrop-filter: blur(14px);
      border: 1px solid rgba(60, 60, 90, 0.16);
      border-radius: 16px; padding: 6px;
      box-shadow: 0 10px 40px rgba(20, 20, 45, 0.22);
      z-index: 2147483646; font-family: system-ui, sans-serif;
    }
    @media (prefers-color-scheme: dark) {
      .bar { background: rgba(28, 28, 36, 0.88); border-color: rgba(255,255,255,0.14); }
      button { color: #d6d8e0; }
      .grip { color: #6d7078; }
    }
    button {
      all: unset; box-sizing: border-box; cursor: pointer;
      width: 40px; height: 40px; border-radius: 11px;
      display: grid; place-items: center; color: #3d4152;
    }
    button svg { width: 21px; height: 21px; }
    button:hover { background: rgba(79, 70, 229, 0.14); }
    button:focus-visible { outline: 2px solid #4f46e5; outline-offset: 1px; }
    button[aria-pressed="true"] { background: #4f46e5; color: #fff; }
    .grip { cursor: grab; color: #9a9db0; height: 22px; }
    .grip:active { cursor: grabbing; }
    .grip svg { width: 16px; height: 16px; }
  `;
}

function render(): void {
  if (!shadow || !currentSettings) return;
  const bar = shadow.querySelector('.bar');
  if (!bar) return;
  for (const button of BUTTONS) {
    const el = bar.querySelector<HTMLButtonElement>(`[data-id="${button.id}"]`);
    if (el && button.isActive) {
      el.setAttribute('aria-pressed', String(button.isActive(currentSettings)));
    }
  }
}

function mount(): void {
  if (host) return;
  host = document.createElement('div');
  host.id = 'tf-toolbar-host';
  shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = styles();

  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'TwoFocus accessibility toolbar');
  bar.setAttribute('aria-orientation', 'vertical');

  const grip = document.createElement('button');
  grip.className = 'grip';
  grip.setAttribute('aria-label', 'Move toolbar');
  grip.innerHTML = I.grip;
  bar.appendChild(grip);

  for (const button of BUTTONS) {
    const el = document.createElement('button');
    el.dataset.id = button.id;
    el.title = button.label;
    el.setAttribute('aria-label', button.label);
    if (button.isActive) el.setAttribute('aria-pressed', 'false');
    el.innerHTML = button.svg;
    el.addEventListener('click', () => {
      if (currentSettings) button.onClick(currentSettings);
      // Re-render shortly after: some toggles (TTS/voice) are not settings-driven.
      setTimeout(render, 150);
    });
    bar.appendChild(el);
  }

  // Vertical dragging via the grip.
  let dragging = false;
  grip.addEventListener('pointerdown', (e) => {
    dragging = true;
    grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const y = clamp(e.clientY, 80, window.innerHeight - 80);
    bar.style.top = `${y}px`;
  });
  grip.addEventListener('pointerup', () => (dragging = false));

  shadow.append(style, bar);
  document.documentElement.appendChild(host);
}

function unmount(): void {
  host?.remove();
  host = null;
  shadow = null;
}

export function applyToolbar(settings: Settings): void {
  currentSettings = settings;
  if (settings.toolbar) {
    mount();
    render();
  } else {
    unmount();
  }
}

export function toggleToolbar(): void {
  void patchSettings({ toolbar: !(currentSettings?.toolbar ?? false) });
}
