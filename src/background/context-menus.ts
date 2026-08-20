import type { SidepanelIntent } from '@/lib/messaging';
import { addToQueue } from '@/storage/local';

/**
 * Right-click integration: send the selection (or whole page) to the
 * TwoFocus side panel with a specific AI intent, or read it aloud.
 */

const MENU_IDS = {
  summarizePage: 'tf-summarize-page',
  summarizeSelection: 'tf-summarize-selection',
  explainSelection: 'tf-explain-selection',
  simplifySelection: 'tf-simplify-selection',
  translateSelection: 'tf-translate-selection',
  readSelection: 'tf-read-selection',
  readFromHere: 'tf-read-from-here',
  queuePage: 'tf-queue-page',
  queueSelection: 'tf-queue-selection',
} as const;

export function createContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_IDS.summarizePage,
      title: 'Summarize page with TwoFocus',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.summarizeSelection,
      title: 'Summarize with TwoFocus',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.explainSelection,
      title: 'Explain this',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.simplifySelection,
      title: 'Simplify this',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.translateSelection,
      title: 'Translate this',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.readSelection,
      title: 'Read aloud',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.readFromHere,
      title: 'Read from here',
      contexts: ['page', 'selection'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.queuePage,
      title: 'Save to listen queue',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: MENU_IDS.queueSelection,
      title: 'Save to listen queue',
      contexts: ['selection'],
    });
  });
}

/** Persist the intent so the side panel can pick it up when it mounts. */
export async function stashSidepanelIntent(intent: SidepanelIntent): Promise<void> {
  await chrome.storage.session.set({ 'tf-sidepanel-intent': intent });
  // Also broadcast for a panel that is already open.
  try {
    await chrome.runtime.sendMessage({ type: 'tf:sidepanel-intent', intent });
  } catch {
    // No listener yet — the panel will read it from session storage.
  }
}

export async function takeSidepanelIntent(): Promise<SidepanelIntent | undefined> {
  const raw = await chrome.storage.session.get('tf-sidepanel-intent');
  const intent = raw['tf-sidepanel-intent'] as SidepanelIntent | undefined;
  if (intent) await chrome.storage.session.remove('tf-sidepanel-intent');
  return intent;
}

export function registerContextMenuHandler(): void {
  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (!tab?.id) return;
    const tabId = tab.id;
    const selection = info.selectionText ?? '';

    const openWithIntent = (intent: SidepanelIntent) => {
      void stashSidepanelIntent(intent).then(() => chrome.sidePanel.open({ tabId }));
    };

    switch (info.menuItemId) {
      case MENU_IDS.summarizePage:
        openWithIntent({ action: 'summarize' });
        break;
      case MENU_IDS.summarizeSelection:
        openWithIntent({ action: 'summarize', text: selection });
        break;
      case MENU_IDS.explainSelection:
        openWithIntent({ action: 'explain', text: selection });
        break;
      case MENU_IDS.simplifySelection:
        openWithIntent({ action: 'simplify', text: selection });
        break;
      case MENU_IDS.translateSelection:
        openWithIntent({ action: 'translate', text: selection });
        break;
      case MENU_IDS.readSelection:
        void chrome.tabs.sendMessage(tabId, { type: 'tf:tts', action: 'read-selection' });
        break;
      case MENU_IDS.readFromHere:
        void chrome.tabs.sendMessage(tabId, { type: 'tf:tts', action: 'read-from-here' });
        break;
      case MENU_IDS.queuePage:
        await addToQueue(tab.url ?? '', tab.title ?? '');
        break;
      case MENU_IDS.queueSelection:
        await addToQueue(tab.url ?? '', tab.title ?? '');
        break;
    }
  });
}
