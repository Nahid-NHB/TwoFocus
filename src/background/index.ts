import type { BackgroundMessage } from '@/lib/messaging';
import { addToQueue, bumpStats, getQueue, markListened, removeFromQueue } from '@/storage/local';
import { registerBlocker } from './blocker';
import { createContextMenus, registerContextMenuHandler } from './context-menus';
import {
  registerPomodoroAlarms,
  startPomodoro,
  stopPomodoro,
  advancePomodoro,
  updateBadge,
} from './pomodoro';
import {
  registerPrayerAlarms,
  reconcilePrayerAlarms,
  handlePrayerStatusMessage,
  handleFridayAck,
  firePrayerTestNotification,
} from './prayer';
import { watchSettings } from '@/storage/settings';

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

chrome.runtime.onInstalled.addListener((details) => {
  createContextMenus();
  void reconcilePrayerAlarms();
  if (details.reason === 'install') {
    void chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  }
});

chrome.runtime.onStartup.addListener(() => {
  void updateBadge();
  void reconcilePrayerAlarms();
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
    case 'tf:queue-add':
      void addToQueue(message.url, message.title).then(() => sendResponse(true));
      return true;
    case 'tf:queue-remove':
      void removeFromQueue(message.url).then(() => sendResponse(true));
      return true;
    case 'tf:queue-list':
      void getQueue().then((list) => sendResponse(list));
      return true;
    case 'tf:queue-play': {
      void playQueueItem(message.url).then((ok) => sendResponse(ok));
      return true;
    }
    case 'tf:listen-complete':
      void markListened(message.url).then(() => sendResponse(true));
      return true;
    case 'tf:prayer-status': {
      void handlePrayerStatusMessage(new Date()).then((res) => sendResponse(res));
      return true;
    }
    case 'tf:friday-ack': {
      void handleFridayAck(
        message.action,
        new Date(),
        message.action === 'update' ? message.times : undefined,
      ).then(() => sendResponse(true));
      return true;
    }
    case 'tf:prayer-test': {
      void firePrayerTestNotification().then(() => sendResponse(true));
      return true;
    }
    default:
      return false;
  }
});

// ---------------------------------------------------------------------------
// Listen queue: open a queued URL in a tab and start read-aloud there.
// ---------------------------------------------------------------------------

const PENDING_PLAY_KEY = 'tf-pending-play';
const PLAY_TIMEOUT_MS = 15_000;

interface PendingPlay {
  url: string;
  /** Epoch ms — after which we give up. */
  expiresAt: number;
}

async function playQueueItem(url: string): Promise<boolean> {
  // Reuse an existing tab for this URL if one is already open.
  const existing = await chrome.tabs.query({ url });
  const tab = existing[0] ?? (await chrome.tabs.create({ url, active: true }));
  if (tab.id === undefined) return false;

  // Tell the content script "play this URL when you're ready". It
  // acknowledges by removing the pending marker.
  const pending: PendingPlay = { url, expiresAt: Date.now() + PLAY_TIMEOUT_MS };
  await chrome.storage.session.set({ [PENDING_PLAY_KEY]: pending });

  // The content script will pick up the pending entry on its own (it
  // watches storage.session). But if the tab already had the content
  // script running, try sending a direct message immediately.
  try {
    await chrome.tabs.sendMessage(tab.id, {
      type: 'tf:pending-play',
      url,
    });
  } catch {
    // Content script not yet attached (fresh tab). The polling loop
    // in the content script will pick it up.
  }
  return true;
}

// ---------------------------------------------------------------------------
// Feature registration
// ---------------------------------------------------------------------------

// Reconcile prayer alarms whenever the prayer slice of settings changes.
watchSettings((settings) => {
  if (settings.prayer) void reconcilePrayerAlarms();
});

registerPrayerAlarms();
registerPomodoroAlarms();
registerBlocker();
registerContextMenuHandler();
void updateBadge();
