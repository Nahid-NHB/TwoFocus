import './content.css';
import type { ContentMessage } from '@/lib/messaging';
import type { Settings } from '@/lib/types';
import { getSettings, patchSettings, watchSettings } from '@/storage/settings';
import { applyVisionStyles } from '@/accessibility/page-styles';
import { auditPage } from '@/accessibility/audit';
import { applyReadingGuide } from './reading-guide';
import { applyMotor } from './motor';
import { applySeizureGuard } from './seizure-guard';
import { applyProgressBar, startTracking } from './progress';
import { applyToolbar, toggleToolbar } from './toolbar';
import { applyPlayer } from './player';
import { toggleFocusMode } from './focus-mode';
import { openPalette, updatePaletteSettings } from './palette';
import { getPageContent } from './extract';
import { highlightSelection, restoreHighlights } from './highlights';
import {
  pauseReading,
  readFromElement,
  readPage,
  readSelection,
  resumeReading,
  skipNext,
  skipPrev,
  stopReading,
  subscribeTts,
  toggleReading,
} from '@/voice/tts';
import {
  startVoiceControl,
  stopVoiceControl,
  toggleVoiceControl,
  updateVoiceSettings,
} from '@/voice/recognition';

/**
 * Content script bootstrap. Settings are the single source of truth:
 * every feature module is a pure function of the Settings object and
 * is re-applied whenever storage changes (from any surface).
 */

let settings: Settings | null = null;

function applyAll(next: Settings): void {
  settings = next;
  applyVisionStyles(next);
  applyReadingGuide(next);
  applyMotor(next);
  applySeizureGuard(next);
  applyProgressBar(next);
  applyToolbar(next);
  applyPlayer(next);
  updateVoiceSettings(next);
  updatePaletteSettings(next);
}

function handleMessage(
  message: ContentMessage,
  sendResponse: (response?: unknown) => void,
): boolean {
  if (!settings) return false;
  switch (message.type) {
    case 'tf:toggle-focus-mode':
      toggleFocusMode(settings);
      sendResponse(true);
      return false;
    case 'tf:toggle-toolbar':
      toggleToolbar();
      sendResponse(true);
      return false;
    case 'tf:open-palette':
      openPalette(settings);
      sendResponse(true);
      return false;
    case 'tf:toggle-reading-guide':
      void patchSettings({ vision: { readingGuide: !settings.vision.readingGuide } });
      sendResponse(true);
      return false;
    case 'tf:tts':
      switch (message.action) {
        case 'read-page':
          readPage(settings);
          break;
        case 'read-selection':
          readSelection(settings);
          break;
        case 'pause':
          pauseReading();
          break;
        case 'resume':
          resumeReading();
          break;
        case 'stop':
          stopReading();
          break;
        case 'toggle':
          toggleReading(settings);
          break;
        case 'next':
          skipNext();
          break;
        case 'prev':
          skipPrev();
          break;
        case 'read-from-here': {
          // Prefer the selection's anchor; fall back to the active element
          // or a heuristic paragraph search.
          let target: Element | null = null;
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            const node = range.commonAncestorContainer;
            const container: Element | null =
              node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
            target = container
              ? container.closest<Element>(
                  'p, li, h1, h2, h3, h4, h5, h6, blockquote, article, section',
                )
              : null;
          }
          if (!target) {
            const active = document.activeElement as Element | null | undefined;
            target = active
              ? active.closest<Element>(
                  'p, li, h1, h2, h3, h4, h5, h6, blockquote, article, section',
                )
              : null;
          }
          if (target) readFromElement(target, settings);
          else readPage(settings);
          break;
        }
      }
      sendResponse(true);
      return false;
    case 'tf:voice':
      if (message.action === 'start') startVoiceControl(settings);
      else if (message.action === 'stop') stopVoiceControl();
      else toggleVoiceControl(settings);
      sendResponse(true);
      return false;
    case 'tf:get-page-content':
      sendResponse(getPageContent());
      return false;
    case 'tf:get-a11y-report':
      sendResponse(auditPage());
      return false;
    case 'tf:highlight-selection':
      void highlightSelection().then(() => sendResponse(true));
      return true;
    default:
      return false;
  }
}

async function main(): Promise<void> {
  const initial = await getSettings();
  applyAll(initial);
  watchSettings(applyAll);

  chrome.runtime.onMessage.addListener((message: ContentMessage, _sender, sendResponse) =>
    handleMessage(message, sendResponse),
  );

  startTracking();
  void restoreHighlights();
  checkPendingPlay(initial);
  watchListenCompletion();
}

/** Send a `tf:listen-complete` to the background when read-aloud
 *  finishes naturally (queue exhausted). User-initiated stops fire
 *  via `stopReading()` directly so we don't double-fire. */
function watchListenCompletion(): void {
  let wasActive = false;
  subscribeTts((state) => {
    const isActive = state.active;
    if (wasActive && !isActive && state.source?.url) {
      void chrome.runtime.sendMessage({
        type: 'tf:listen-complete',
        url: state.source.url,
      });
    }
    wasActive = isActive;
  });
}

/** If the background left a pending-play entry for this URL, start
 *  read-aloud now. The entry is consumed on first match so a refresh
 *  doesn't re-trigger. */
async function checkPendingPlay(current: Settings): Promise<void> {
  try {
    const raw = await chrome.storage.session.get('tf-pending-play');
    const pending = raw['tf-pending-play'] as { url: string; expiresAt: number } | undefined;
    if (!pending) return;
    if (Date.now() > pending.expiresAt) {
      await chrome.storage.session.remove('tf-pending-play');
      return;
    }
    if (pending.url !== location.href) return;
    await chrome.storage.session.remove('tf-pending-play');
    readPage(current);
  } catch {
    // ignore
  }
}

void main();
