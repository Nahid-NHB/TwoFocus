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
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    tabs: {
      query: vi.fn(async () => []),
      sendMessage: vi.fn(async () => undefined),
    },
  };
  vi.stubGlobal('chrome', chromeMock);
  return chromeMock;
}
