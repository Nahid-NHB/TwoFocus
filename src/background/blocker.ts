import { getPomodoro } from '@/storage/local';
import { getSettings } from '@/storage/settings';
import { hostMatches } from '@/utils';

/**
 * Website blocker. Redirects blacklisted sites to the extension's
 * blocked page — always, or only while a focus session is running,
 * depending on settings. The whitelist always wins.
 */

async function shouldBlock(url: string): Promise<boolean> {
  if (!/^https?:/i.test(url)) return false;
  const settings = await getSettings();
  if (!settings.blocker.enabled) return false;
  if (hostMatches(url, settings.blocker.whitelist)) return false;
  if (!hostMatches(url, settings.blocker.blacklist)) return false;
  if (settings.blocker.duringFocusOnly) {
    const pomodoro = await getPomodoro();
    return pomodoro.phase === 'work';
  }
  return true;
}

export function registerBlocker(): void {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    const url = changeInfo.url ?? (changeInfo.status === 'loading' ? tab.url : undefined);
    if (!url) return;
    void shouldBlock(url).then((block) => {
      if (!block) return;
      const target = chrome.runtime.getURL(`blocked.html?from=${encodeURIComponent(url)}`);
      void chrome.tabs.update(tabId, { url: target });
    });
  });
}
