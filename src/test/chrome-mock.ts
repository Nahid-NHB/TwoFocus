import { vi } from 'vitest';

/**
 * Minimal chrome.* mock for unit tests. Storage areas are in-memory
 * maps; onChanged fires synchronously like the real API (per area).
 */

type Listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void;

function makeArea(name: string, listeners: Set<Listener>) {
  const data = new Map<string, unknown>();
  return {
    data,
    get: vi.fn(async (keys?: string | string[]) => {
      const out: Record<string, unknown> = {};
      const list = keys === undefined ? [...data.keys()] : Array.isArray(keys) ? keys : [keys];
      for (const k of list) if (data.has(k)) out[k] = data.get(k);
      return out;
    }),
    set: vi.fn(async (items: Record<string, unknown>) => {
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: data.get(k), newValue: v };
        data.set(k, v);
      }
      for (const l of listeners) l(changes, name);
    }),
    remove: vi.fn(async (keys: string | string[]) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) data.delete(k);
    }),
    clear: vi.fn(async () => data.clear()),
  };
}

export function installChromeMock() {
  const listeners = new Set<Listener>();
  const sync = makeArea('sync', listeners);
  const local = makeArea('local', listeners);
  const session = makeArea('session', listeners);

  // ---- alarms ----
  const alarms = new Map<string, chrome.alarms.AlarmCreateInfo & { scheduledAt: number }>();
  const alarmListeners = new Set<(alarm: chrome.alarms.Alarm) => void>();
  const chromeAlarms = {
    create: vi.fn(async (name: string, info: chrome.alarms.AlarmCreateInfo) => {
      alarms.set(name, { ...info, scheduledAt: info.when ?? Date.now() });
    }),
    clear: vi.fn(async (name: string) => {
      alarms.delete(name);
    }),
    get: vi.fn(async (name: string) => alarms.get(name)),
    getAll: vi.fn(async () => [...alarms.entries()].map(([name, info]) => ({
      name,
      scheduledTime: info.scheduledAt,
      periodInMinutes: info.periodInMinutes,
    }))),
    onAlarm: {
      addListener: (l: (a: chrome.alarms.Alarm) => void) => alarmListeners.add(l),
      removeListener: (l: (a: chrome.alarms.Alarm) => void) => alarmListeners.delete(l),
    },
    /** Test helper: fire an alarm by name. */
    __fire: (name: string) => {
      const info = alarms.get(name);
      if (!info) return;
      const cb = (handler: (a: chrome.alarms.Alarm) => void) =>
        handler({ name, scheduledTime: info.scheduledAt, periodInMinutes: info.periodInMinutes });
      [...alarmListeners].forEach(cb);
    },
  };

  // ---- notifications ----
  const notifications = new Map<string, chrome.notifications.NotificationOptions>();
  const notifClickListeners = new Set<(id: string) => void>();
  const notifButtonListeners = new Set<(id: string, idx: number) => void>();
  const chromeNotifications = {
    create: vi.fn(async (id: string, options: chrome.notifications.NotificationOptions) => {
      notifications.set(id, options);
      return id;
    }),
    clear: vi.fn(async (id: string) => notifications.delete(id)),
    getAll: vi.fn(async () => Object.fromEntries(notifications)),
    onClicked: {
      addListener: (l: (id: string) => void) => notifClickListeners.add(l),
      removeListener: (l: (id: string) => void) => notifClickListeners.delete(l),
    },
    onButtonClicked: {
      addListener: (l: (id: string, idx: number) => void) => notifButtonListeners.add(l),
      removeListener: (l: (id: string, idx: number) => void) => notifButtonListeners.delete(l),
    },
  };

  const chromeMock = {
    storage: {
      sync,
      local,
      session,
      onChanged: {
        addListener: (l: Listener) => listeners.add(l),
        removeListener: (l: Listener) => listeners.delete(l),
      },
    },
    runtime: {
      getURL: (path: string) => `chrome-extension://test-id/${path}`,
      sendMessage: vi.fn(async () => undefined),
      openOptionsPage: vi.fn(async () => undefined),
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      onStartup: { addListener: vi.fn(), removeListener: vi.fn() },
      onInstalled: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    tabs: {
      query: vi.fn(async () => []),
      sendMessage: vi.fn(async () => undefined),
      create: vi.fn(async () => ({ id: 1 })),
    },
    action: {
      setBadgeText: vi.fn(async () => undefined),
      setBadgeBackgroundColor: vi.fn(async () => undefined),
      openPopup: vi.fn(async () => undefined),
    },
    alarms: chromeAlarms,
    notifications: chromeNotifications,
  };

  vi.stubGlobal('chrome', chromeMock);
  return chromeMock;
}