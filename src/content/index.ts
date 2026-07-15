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
import { toggleFocusMode } from './focus-mode';
import { openPalette, updatePaletteSettings } from './palette';
import { getPageContent } from './extract';
import { highlightSelection, restoreHighlights } from './highlights';
import {
  pauseReading,
  readPage,
  readSelection,
  resumeReading,
  stopReading,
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
}

void main();
