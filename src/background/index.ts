import type { BackgroundMessage } from '@/lib/messaging';
import { bumpStats } from '@/storage/local';
import { registerBlocker } from './blocker';
import { createContextMenus, registerContextMenuHandler } from './context-menus';
import {
  registerPomodoroAlarms,
  startPomodoro,
  stopPomodoro,
  advancePomodoro,
  updateBadge,
} from './pomodoro';

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

chrome.runtime.onInstalled.addListener((details) => {
  createContextMenus();
  if (details.reason === 'install') {
    void chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  }
});

chrome.runtime.onStartup.addListener(() => {
  void updateBadge();
});

// Clicking the toolbar icon opens the popup (manifest); the side panel is
// available on all tabs and opens from the popup, context menu, or command.
void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => undefined);

// ---------------------------------------------------------------------------
// Keyboard commands → forward to the active tab's content script
// ---------------------------------------------------------------------------

const COMMAND_TO_MESSAGE: Record<string, { type: string; action?: string }> = {
  'open-command-palette': { type: 'tf:open-palette' },
  'toggle-focus-mode': { type: 'tf:toggle-focus-mode' },
  'read-aloud': { type: 'tf:tts', action: 'toggle' },
  'toggle-toolbar': { type: 'tf:toggle-toolbar' },
  'toggle-reading-guide': { type: 'tf:toggle-reading-guide' },
  'toggle-voice-control': { type: 'tf:voice', action: 'toggle' },
};

chrome.commands.onCommand.addListener((command, tab) => {
  const message = COMMAND_TO_MESSAGE[command];
  if (!message || tab?.id === undefined) return;
  void chrome.tabs.sendMessage(tab.id, message).catch(() => undefined);
});

// ---------------------------------------------------------------------------
// Messages from UI surfaces and content scripts
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((message: BackgroundMessage, sender, sendResponse) => {
  switch (message.type) {
    case 'tf:open-sidepanel': {
      const open = async () => {
        const tabId =
          sender.tab?.id ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
        if (message.intent) {
          await chrome.storage.session.set({ 'tf-sidepanel-intent': message.intent });
        }
        if (tabId !== undefined) await chrome.sidePanel.open({ tabId });
      };
      void open().then(() => sendResponse(true));
      return true;
    }
    case 'tf:open-options':
      void chrome.runtime.openOptionsPage();
      sendResponse(true);
      return false;
    case 'tf:new-tab':
      void chrome.tabs.create({ url: message.url ?? 'chrome://newtab' });
      sendResponse(true);
      return false;
    case 'tf:pomodoro': {
      const run =
        message.action === 'start'
          ? startPomodoro()
          : message.action === 'stop'
            ? stopPomodoro()
            : advancePomodoro();
      void run.then((state) => sendResponse(state));
      return true;
    }
    case 'tf:track':
      void bumpStats({
        browsingSeconds: message.browsingSeconds ?? 0,
        readingSeconds: message.readingSeconds ?? 0,
        ttsSeconds: message.ttsSeconds ?? 0,
        pagesVisited: message.pagesVisited ?? 0,
      }).then(() => sendResponse(true));
      return true;
    default:
      return false;
  }
});

// ---------------------------------------------------------------------------
// Feature registration
// ---------------------------------------------------------------------------

registerPomodoroAlarms();
registerBlocker();
registerContextMenuHandler();
void updateBadge();
