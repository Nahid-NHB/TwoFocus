import { beforeEach, describe, expect, it } from 'vitest';
import { installChromeMock } from '@/test/chrome-mock';

installChromeMock();

const {
  addToQueue,
  getQueue,
  getReadingMap,
  markListened,
  removeFromQueue,
} = await import('./local');

describe('listen queue', () => {
  beforeEach(async () => {
    await chrome.storage.local.clear();
  });

  it('adds and lists queue entries in queued order', async () => {
    await addToQueue('https://a.example', 'A');
    await new Promise((r) => setTimeout(r, 5));
    await addToQueue('https://b.example', 'B');
    const queue = await getQueue();
    expect(queue.map((e) => e.url)).toEqual(['https://a.example', 'https://b.example']);
  });

  it('removes an entry from the queue but keeps the history', async () => {
    await addToQueue('https://a.example', 'A');
    await removeFromQueue('https://a.example');
    expect(await getQueue()).toHaveLength(0);
    const map = await getReadingMap();
    expect(map['https://a.example']).toBeDefined();
    expect(map['https://a.example']!.queuedAt).toBe(0);
  });

  it('marks an entry as listened', async () => {
    await addToQueue('https://a.example', 'A');
    const before = Date.now();
    await markListened('https://a.example');
    const map = await getReadingMap();
    expect((map['https://a.example']!.listenedAt ?? 0)).toBeGreaterThanOrEqual(before);
  });

  it('caches the title on first add but does not overwrite an existing title', async () => {
    await addToQueue('https://a.example', 'First title');
    await addToQueue('https://a.example', 'Different title');
    const queue = await getQueue();
    expect(queue[0]!.title).toBe('First title');
  });

  it('caps the queue at 50, dropping oldest non-bookmarked first', async () => {
    // Seed 52 entries directly into the reading map. Spread queuedAt
    // timestamps one second apart so the test isn't sensitive to
    // Date.now() resolution collisions.
    const map: Record<string, unknown> = {};
    const base = Date.now() - 60_000;
    for (let i = 0; i < 52; i++) {
      map[`https://${i}.example`] = {
        url: `https://${i}.example`,
        title: `${i}`,
        progress: 0,
        readingMinutes: 0,
        lastVisited: base,
        bookmarked: false,
        highlights: [],
        queuedAt: base + i * 1000,
      };
    }
    await chrome.storage.local.set({ 'tf-reading': map });

    await addToQueue('https://new.example', 'new');

    const queue = await getQueue();
    expect(queue.length).toBe(50);
    // The newest entry survives.
    expect(queue.some((e) => e.url === 'https://new.example')).toBe(true);
    // The very oldest is the first to be dropped.
    expect(queue.some((e) => e.url === 'https://0.example')).toBe(false);
  });

  it('keeps bookmarked entries even when they overflow the queue cap', async () => {
    const map: Record<string, unknown> = {};
    const base = Date.now() - 60_000;
    for (let i = 0; i < 52; i++) {
      map[`https://${i}.example`] = {
        url: `https://${i}.example`,
        title: `${i}`,
        progress: 0,
        readingMinutes: 0,
        lastVisited: base,
        bookmarked: i === 0, // only the very oldest is bookmarked
        highlights: [],
        queuedAt: base + i * 1000,
      };
    }
    await chrome.storage.local.set({ 'tf-reading': map });

    await addToQueue('https://new.example', 'new');

    const queue = await getQueue();
    // Bookmarked entry is preserved; queue is at most 50 + 1 (the bookmarked one).
    expect(queue.some((e) => e.url === 'https://0.example')).toBe(true);
    expect(queue.length).toBeLessThanOrEqual(51);
  });
});
