import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Headphones,
  Highlighter,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { sendToBackground, sendToActiveTab } from '@/lib/messaging';
import type { ReadingEntry } from '@/lib/types';
import {
  addToQueue,
  deleteReadingEntry,
  getQueue,
  getReadingMap,
  removeFromQueue,
  upsertReadingEntry,
} from '@/storage/local';
import { formatDuration } from '@/utils';

function formatAgo(ts: number): string {
  if (!ts) return '—';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

/** Reader tools: TTS transport + reading history, bookmarks, highlights. */
export function ReaderTab() {
  const [entries, setEntries] = useState<ReadingEntry[]>([]);
  const [queue, setQueue] = useState<ReadingEntry[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [map, q] = await Promise.all([getReadingMap(), getQueue()]);
    setEntries(Object.values(map).sort((a, b) => b.lastVisited - a.lastVisited));
    setQueue(q);
  }, []);

  useEffect(() => {
    void refresh();
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: chrome.storage.AreaName,
    ) => {
      if (area === 'local' && changes['tf-reading']) void refresh();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [refresh]);

  const bookmarks = entries.filter((e) => e.bookmarked);
  const history = entries.filter((e) => !e.bookmarked).slice(0, 25);

  const saveCurrentToQueue = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && tab.url.startsWith('http')) {
      await addToQueue(tab.url, tab.title ?? '');
    }
  };

  const renderEntry = (entry: ReadingEntry) => (
    <li key={entry.url} className="rounded-xl border bg-card p-2.5 shadow-soft">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <a
            href={entry.url}
            target="_blank"
            rel="noreferrer"
            className="block truncate text-xs font-semibold hover:text-primary hover:underline"
            title={entry.title || entry.url}
          >
            {entry.title || entry.url}
          </a>
          <div className="mt-1 flex items-center gap-2">
            <div
              className="h-1 w-24 overflow-hidden rounded-full bg-border"
              role="progressbar"
              aria-valuenow={Math.round(entry.progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Reading progress"
            >
              <div className="h-full bg-primary" style={{ width: `${entry.progress * 100}%` }} />
            </div>
            <span className="text-[10px] text-muted-foreground">
              {Math.round(entry.progress * 100)}% · {formatDuration(entry.readingMinutes * 60)}
            </span>
            {entry.highlights.length > 0 && (
              <button
                type="button"
                className="cursor-pointer text-[10px] font-medium text-primary hover:underline"
                onClick={() => setExpanded(expanded === entry.url ? null : entry.url)}
                aria-expanded={expanded === entry.url}
              >
                {entry.highlights.length} highlight{entry.highlights.length === 1 ? '' : 's'}
              </button>
            )}
          </div>
        </div>
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          aria-label={entry.bookmarked ? 'Remove bookmark' : 'Bookmark'}
          aria-pressed={entry.bookmarked}
          onClick={() => void upsertReadingEntry(entry.url, { bookmarked: !entry.bookmarked })}
        >
          <Bookmark className={entry.bookmarked ? 'fill-primary text-primary' : ''} />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-7"
          aria-label="Delete from history"
          onClick={() => void deleteReadingEntry(entry.url)}
        >
          <Trash2 />
        </Button>
      </div>
      {expanded === entry.url && entry.highlights.length > 0 && (
        <ul className="mt-2 space-y-1.5 border-t pt-2">
          {entry.highlights.map((h) => (
            <li
              key={h.id}
              className="rounded-lg bg-yellow-400/15 px-2 py-1.5 text-[11px] leading-snug"
            >
              “{h.text.length > 180 ? `${h.text.slice(0, 180)}…` : h.text}”
            </li>
          ))}
        </ul>
      )}
    </li>
  );

  return (
    <div className="space-y-3">
      <section
        aria-label="Read aloud controls"
        className="rounded-2xl border bg-card p-3.5 shadow-soft"
      >
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Volume2 className="size-4 text-primary" aria-hidden="true" /> Read aloud
        </h2>
        <div className="mt-2.5 grid grid-cols-4 gap-1.5">
          <Button
            size="sm"
            onClick={() => void sendToActiveTab({ type: 'tf:tts', action: 'read-page' })}
          >
            <Play /> Read
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void sendToActiveTab({ type: 'tf:tts', action: 'pause' })}
          >
            <Pause /> Pause
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void sendToActiveTab({ type: 'tf:tts', action: 'resume' })}
          >
            <Play /> Resume
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void sendToActiveTab({ type: 'tf:tts', action: 'stop' })}
          >
            <Square /> Stop
          </Button>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void sendToActiveTab({ type: 'tf:tts', action: 'prev' })}
          >
            <SkipBack /> Prev
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void sendToActiveTab({ type: 'tf:tts', action: 'next' })}
          >
            <SkipForward /> Next
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              void sendToActiveTab({ type: 'tf:tts', action: 'read-from-here' })
            }
            title="Read from the current paragraph"
          >
            From here
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="mt-2 w-full"
          onClick={() => void sendToActiveTab({ type: 'tf:highlight-selection' })}
        >
          <Highlighter /> Highlight selection on page
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="mt-1.5 w-full"
          onClick={() => void saveCurrentToQueue()}
          title="Save the current tab to the listen queue"
        >
          <Headphones /> Save current page to listen queue
        </Button>
      </section>

      <section aria-label="Listen queue">
        <h2 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Headphones className="size-3.5" aria-hidden="true" /> Listen queue
          <Badge variant="outline">{queue.length}</Badge>
        </h2>
        {queue.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            Save articles here and read them later — even on a different device tab.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {queue.map((entry) => (
              <li
                key={entry.url}
                className="flex items-start gap-2 rounded-xl border bg-card p-2.5 shadow-soft"
              >
                <div className="min-w-0 flex-1">
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate text-xs font-semibold hover:text-primary hover:underline"
                    title={entry.title || entry.url}
                  >
                    {entry.title || entry.url}
                  </a>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span>Queued {formatAgo(entry.queuedAt ?? 0)}</span>
                    {entry.listenedAt ? (
                      <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-600">
                        Listened
                      </span>
                    ) : null}
                  </div>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  aria-label="Listen now"
                  title="Open and start reading"
                  onClick={() => void sendToBackground({ type: 'tf:queue-play', url: entry.url })}
                >
                  <Play />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  aria-label="Remove from queue"
                  onClick={() => void removeFromQueue(entry.url)}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {bookmarks.length > 0 && (
        <section aria-label="Bookmarks">
          <h2 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Bookmark className="size-3.5" aria-hidden="true" /> Bookmarks
            <Badge variant="outline">{bookmarks.length}</Badge>
          </h2>
          <ul className="space-y-1.5">{bookmarks.map(renderEntry)}</ul>
        </section>
      )}

      <section aria-label="Reading history">
        <h2 className="mb-1.5 text-xs font-semibold text-muted-foreground">Reading history</h2>
        {history.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">
            Pages you read will appear here with progress and highlights.
          </p>
        ) : (
          <ul className="space-y-1.5">{history.map(renderEntry)}</ul>
        )}
      </section>
    </div>
  );
}
