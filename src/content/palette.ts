import type { Settings } from '@/lib/types';
import { sendToBackground } from '@/lib/messaging';
import { patchSettings } from '@/storage/settings';
import { toggleFocusMode } from './focus-mode';
import { toggleToolbar } from './toolbar';
import { readPage, readSelection, stopReading } from '@/voice/tts';
import { toggleVoiceControl } from '@/voice/recognition';

/**
 * Floating command palette (Ctrl+Shift+P). Fuzzy-searchable list of
 * every TwoFocus action, fully keyboard operable, in a shadow root.
 */

interface PaletteAction {
  title: string;
  hint?: string;
  run: (settings: Settings) => void;
}

const ACTIONS: PaletteAction[] = [
  { title: 'Toggle Focus Mode (reader view)', hint: 'Alt+Shift+F', run: (s) => toggleFocusMode(s) },
  { title: 'Read page aloud', hint: 'Alt+Shift+R', run: (s) => readPage(s) },
  { title: 'Read selection aloud', run: (s) => readSelection(s) },
  { title: 'Stop reading', run: () => stopReading() },
  { title: 'Toggle voice control', run: (s) => toggleVoiceControl(s) },
  { title: 'Toggle floating toolbar', hint: 'Alt+Shift+T', run: () => toggleToolbar() },
  {
    title: 'Toggle reading guide',
    run: (s) => void patchSettings({ vision: { readingGuide: !s.vision.readingGuide } }),
  },
  {
    title: 'Toggle reading ruler',
    run: (s) => void patchSettings({ vision: { readingRuler: !s.vision.readingRuler } }),
  },
  {
    title: 'Toggle dyslexia-friendly font',
    run: (s) => void patchSettings({ vision: { dyslexicFont: !s.vision.dyslexicFont } }),
  },
  {
    title: 'Increase text size',
    run: (s) =>
      void patchSettings({ vision: { textScale: Math.min(250, s.vision.textScale + 10) } }),
  },
  {
    title: 'Decrease text size',
    run: (s) =>
      void patchSettings({ vision: { textScale: Math.max(50, s.vision.textScale - 10) } }),
  },
  {
    title: 'Toggle high contrast',
    run: (s) => void patchSettings({ vision: { highContrast: !s.vision.highContrast } }),
  },
  {
    title: 'Toggle dark page theme',
    run: (s) =>
      void patchSettings({
        vision: { pageTheme: s.vision.pageTheme === 'dark' ? 'none' : 'dark' },
      }),
  },
  {
    title: 'Toggle hide images',
    run: (s) => void patchSettings({ vision: { hideImages: !s.vision.hideImages } }),
  },
  {
    title: 'Toggle seizure protection',
    run: (s) => void patchSettings({ seizure: { enabled: !s.seizure.enabled } }),
  },
  {
    title: 'Toggle large click targets',
    run: (s) => void patchSettings({ motor: { largeTargets: !s.motor.largeTargets } }),
  },
  {
    title: 'Start focus session (Pomodoro)',
    run: () => void sendToBackground({ type: 'tf:pomodoro', action: 'start' }),
  },
  {
    title: 'Stop focus session',
    run: () => void sendToBackground({ type: 'tf:pomodoro', action: 'stop' }),
  },
  {
    title: 'Summarize page with AI',
    run: () =>
      void sendToBackground({ type: 'tf:open-sidepanel', intent: { action: 'summarize' } }),
  },
  {
    title: 'Translate selection to English',
    run: () => {
      const selection = window.getSelection()?.toString().trim() ?? '';
      void sendToBackground({
        type: 'tf:open-sidepanel',
        intent: { action: 'translate', text: selection, targetLanguage: 'en' },
      });
    },
  },
  {
    title: 'Open TwoFocus settings',
    run: () => void sendToBackground({ type: 'tf:open-options' }),
  },
];

let host: HTMLElement | null = null;
let settingsRef: Settings | null = null;

function fuzzyMatch(query: string, target: string): boolean {
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  if (t.includes(q)) return true;
  let i = 0;
  for (const ch of t) {
    if (ch === q[i]) i++;
    if (i === q.length) return true;
  }
  return false;
}

export function closePalette(): void {
  host?.remove();
  host = null;
}

export function openPalette(settings: Settings): void {
  settingsRef = settings;
  if (host) {
    closePalette();
    return;
  }
  host = document.createElement('div');
  host.id = 'tf-palette-host';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    :host { all: initial; }
    .backdrop {
      position: fixed; inset: 0; z-index: 2147483647;
      background: rgba(12, 12, 22, 0.4); backdrop-filter: blur(2px);
      display: flex; justify-content: center; align-items: flex-start;
      padding-top: 12vh; font-family: system-ui, sans-serif;
    }
    .panel {
      width: min(560px, 92vw);
      background: rgba(250, 250, 253, 0.97);
      border: 1px solid rgba(60,60,90,0.15);
      border-radius: 16px; overflow: hidden;
      box-shadow: 0 24px 80px rgba(10, 10, 30, 0.45);
      animation: pop 160ms ease-out;
    }
    @media (prefers-reduced-motion: reduce) { .panel { animation: none; } }
    @keyframes pop { from { opacity: 0; transform: scale(0.98) translateY(-6px); } }
    @media (prefers-color-scheme: dark) {
      .panel { background: rgba(26, 26, 34, 0.97); border-color: rgba(255,255,255,0.12); }
      input { color: #ecedf2 !important; }
      li { color: #d4d6de; }
      .hint { color: #8a8d99; }
    }
    input {
      all: unset; box-sizing: border-box; width: 100%;
      padding: 16px 18px; font-size: 16px; color: #1d1f27;
      border-bottom: 1px solid rgba(127,127,127,0.2);
    }
    ul { list-style: none; margin: 0; padding: 6px; max-height: 46vh; overflow-y: auto; }
    li {
      display: flex; justify-content: space-between; align-items: center; gap: 12px;
      padding: 11px 12px; border-radius: 10px; font-size: 14.5px;
      color: #2a2d38; cursor: pointer;
    }
    li[aria-selected="true"] { background: #4f46e5; color: #fff; }
    li[aria-selected="true"] .hint { color: rgba(255,255,255,0.75); }
    .hint { font-size: 12px; color: #9094a3; }
    .empty { padding: 18px; text-align: center; color: #9094a3; font-size: 14px; }
  `;

  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';
  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'TwoFocus command palette');

  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = 'Type a command…';
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'tf-palette-list');

  const list = document.createElement('ul');
  list.id = 'tf-palette-list';
  list.setAttribute('role', 'listbox');

  let filtered: PaletteAction[] = [...ACTIONS];
  let selected = 0;

  const renderList = () => {
    list.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No matching commands';
      list.appendChild(empty);
      return;
    }
    filtered.forEach((action, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === selected));
      const title = document.createElement('span');
      title.textContent = action.title;
      li.appendChild(title);
      if (action.hint) {
        const hint = document.createElement('span');
        hint.className = 'hint';
        hint.textContent = action.hint;
        li.appendChild(hint);
      }
      li.addEventListener('click', () => runAction(action));
      li.addEventListener('mousemove', () => {
        selected = i;
        renderList();
      });
      list.appendChild(li);
    });
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  };

  const runAction = (action: PaletteAction) => {
    closePalette();
    if (settingsRef) action.run(settingsRef);
  };

  input.addEventListener('input', () => {
    filtered = ACTIONS.filter((a) => fuzzyMatch(input.value.trim(), a.title));
    selected = 0;
    renderList();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selected = Math.min(filtered.length - 1, selected + 1);
      renderList();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selected = Math.max(0, selected - 1);
      renderList();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const action = filtered[selected];
      if (action) runAction(action);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  });
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closePalette();
  });

  panel.append(input, list);
  backdrop.appendChild(panel);
  shadow.append(style, backdrop);
  document.documentElement.appendChild(host);
  renderList();
  input.focus();
}

export function updatePaletteSettings(settings: Settings): void {
  settingsRef = settings;
}
