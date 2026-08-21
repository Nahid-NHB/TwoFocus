import type { A11yReport, PageContent, PrayerSettings, PrayerTimes } from './types';

/**
 * Typed message protocol between surfaces.
 * Settings changes never travel as messages — every surface watches
 * chrome.storage instead. Messages are for imperative, one-shot actions.
 */

export type TtsAction =
  | 'read-page'
  | 'read-selection'
  | 'pause'
  | 'resume'
  | 'stop'
  | 'toggle'
  | 'next'
  | 'prev'
  | 'read-from-here';
export type VoiceAction = 'start' | 'stop' | 'toggle';

/** Sent to a tab's content script. */
export type ContentMessage =
  | { type: 'tf:toggle-focus-mode' }
  | { type: 'tf:toggle-toolbar' }
  | { type: 'tf:open-palette' }
  | { type: 'tf:toggle-reading-guide' }
  | { type: 'tf:tts'; action: TtsAction }
  | { type: 'tf:voice'; action: VoiceAction }
  | { type: 'tf:get-page-content' }
  | { type: 'tf:get-a11y-report' }
  | { type: 'tf:highlight-selection' };

/** Sent to the background service worker. */
export type BackgroundMessage =
  | { type: 'tf:open-sidepanel'; intent?: SidepanelIntent }
  | { type: 'tf:open-options' }
  | { type: 'tf:new-tab'; url?: string }
  | { type: 'tf:pomodoro'; action: 'start' | 'stop' | 'skip' }
  | {
      type: 'tf:track';
      browsingSeconds?: number;
      readingSeconds?: number;
      ttsSeconds?: number;
      pagesVisited?: number;
    }
  | { type: 'tf:queue-add'; url: string; title?: string }
  | { type: 'tf:queue-remove'; url: string }
  | { type: 'tf:queue-play'; url: string }
  | { type: 'tf:queue-list' }
  | { type: 'tf:listen-complete'; url: string }
  | { type: 'tf:prayer-status' }
  | { type: 'tf:friday-ack'; action: 'keep' }
  | { type: 'tf:friday-ack'; action: 'update'; times: PrayerTimes }
  | { type: 'tf:prayer-test' };

export interface PrayerStatusResponse {
  shouldShowFridayPrompt: boolean;
  prayer: PrayerSettings;
}

/** Broadcast by background to extension pages (side panel). */
export type RuntimeBroadcast = { type: 'tf:sidepanel-intent'; intent: SidepanelIntent };

export interface SidepanelIntent {
  action: 'summarize' | 'explain' | 'simplify' | 'translate' | 'ask';
  text?: string;
  /** Optional target language override for the `translate` action (BCP-47, e.g. 'en'). */
  targetLanguage?: string;
}

export type AnyMessage = ContentMessage | BackgroundMessage | RuntimeBroadcast;

export interface ContentResponses {
  'tf:get-page-content': PageContent;
  'tf:get-a11y-report': A11yReport;
}

type ResponseFor<M extends ContentMessage> = M['type'] extends keyof ContentResponses
  ? ContentResponses[M['type']]
  : void;

export async function sendToTab<M extends ContentMessage>(
  tabId: number,
  message: M,
): Promise<ResponseFor<M> | undefined> {
  try {
    return (await chrome.tabs.sendMessage(tabId, message)) as ResponseFor<M>;
  } catch {
    // No content script on this page (chrome://, Web Store, etc.).
    return undefined;
  }
}

export async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

export async function sendToActiveTab<M extends ContentMessage>(
  message: M,
): Promise<ResponseFor<M> | undefined> {
  const tab = await getActiveTab();
  if (tab?.id === undefined) return undefined;
  return sendToTab(tab.id, message);
}

export async function sendToBackground(message: BackgroundMessage): Promise<unknown> {
  try {
    return await chrome.runtime.sendMessage(message);
  } catch {
    return undefined;
  }
}
