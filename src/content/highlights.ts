import { upsertReadingEntry, getReadingMap } from '@/storage/local';
import { uid } from '@/utils';
import { showBanner } from './banner';

/**
 * Reading assistant highlights: save the current selection as a
 * persistent highlight for this URL and mark it visually.
 */

const MARK_STYLE =
  'background: rgba(250, 204, 21, 0.5); color: inherit; border-radius: 2px; padding: 0 1px;';

export async function highlightSelection(): Promise<void> {
  const selection = window.getSelection();
  const text = selection?.toString().trim();
  if (!selection || !text) {
    showBanner('Select some text first, then highlight it.', 'info', 3500);
    return;
  }
  const map = await getReadingMap();
  const entry = map[location.href];
  const highlights = entry?.highlights ?? [];
  highlights.push({ id: uid(), text, note: '', color: 'yellow', createdAt: Date.now() });
  await upsertReadingEntry(location.href, {
    title: document.title,
    highlights,
    lastVisited: Date.now(),
  });

  // Best-effort visual mark; fails silently across element boundaries.
  try {
    const range = selection.getRangeAt(0);
    const mark = document.createElement('mark');
    mark.dataset.tfHighlight = '1';
    mark.setAttribute('style', MARK_STYLE);
    range.surroundContents(mark);
    selection.removeAllRanges();
  } catch {
    // Selection spanned multiple elements — the highlight is still saved.
  }
  showBanner('Highlight saved to TwoFocus.', 'info', 2500);
}

/** Re-mark saved highlights when revisiting a page. */
export async function restoreHighlights(): Promise<void> {
  const map = await getReadingMap();
  const entry = map[location.href];
  if (!entry || entry.highlights.length === 0) return;
  const body = document.body;
  if (!body) return;
  for (const h of entry.highlights) {
    const needle = h.text.slice(0, 200);
    if (needle.length < 4) continue;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n as Text;
      if (t.parentElement?.closest('mark[data-tf-highlight], script, style')) continue;
      const at = t.data.indexOf(needle);
      if (at === -1) continue;
      try {
        const range = document.createRange();
        range.setStart(t, at);
        range.setEnd(t, at + needle.length);
        const mark = document.createElement('mark');
        mark.dataset.tfHighlight = '1';
        mark.setAttribute('style', MARK_STYLE);
        range.surroundContents(mark);
      } catch {
        // skip un-markable ranges
      }
      break;
    }
  }
}
