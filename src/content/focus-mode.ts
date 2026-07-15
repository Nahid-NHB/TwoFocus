import DOMPurify from 'dompurify';
import type { Settings } from '@/lib/types';
import { estimateReadingMinutes } from '@/utils';
import { showBanner } from './banner';
import { extractArticle } from './extract';

/**
 * Focus Mode: a distraction-free reader rendered as a full-page
 * overlay. The underlying page keeps its state; closing the reader
 * restores everything (scroll lock included).
 */

let readerEl: HTMLDivElement | null = null;
let previousOverflow = '';
let keyHandler: ((e: KeyboardEvent) => void) | null = null;
let scrollHandler: (() => void) | null = null;

export function isFocusModeActive(): boolean {
  return readerEl !== null;
}

export function closeFocusMode(): void {
  if (!readerEl) return;
  readerEl.remove();
  readerEl = null;
  document.documentElement.style.overflow = previousOverflow;
  if (keyHandler) {
    document.removeEventListener('keydown', keyHandler, true);
    keyHandler = null;
  }
  scrollHandler = null;
}

export function openFocusMode(settings: Settings): boolean {
  if (readerEl) return true;
  const article = extractArticle();
  if (!article) {
    showBanner('TwoFocus could not find a readable article on this page.', 'info');
    return false;
  }

  const prefersDark =
    settings.vision.pageTheme === 'dark' ||
    settings.theme === 'dark' ||
    (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);

  readerEl = document.createElement('div');
  readerEl.id = 'tf-reader';
  if (prefersDark) readerEl.classList.add('tf-reader-dark');
  readerEl.setAttribute('role', 'document');
  readerEl.setAttribute('aria-label', 'TwoFocus reader view');
  if (settings.vision.dyslexicFont) {
    readerEl.style.setProperty('--tf-reader-font', "'OpenDyslexic', Verdana, sans-serif");
  }

  const minutes = estimateReadingMinutes(article.wordCount);
  const inner = document.createElement('div');
  inner.className = 'tf-reader-inner';

  const title = document.createElement('h1');
  title.className = 'tf-reader-title';
  title.textContent = article.title;

  const meta = document.createElement('div');
  meta.className = 'tf-reader-meta';
  const parts: string[] = [];
  if (article.byline) parts.push(article.byline);
  if (settings.cognitive.readingTime) {
    parts.push(`${minutes} min read`, `${article.wordCount.toLocaleString()} words`);
  }
  meta.textContent = parts.join('  ·  ');

  const content = document.createElement('div');
  content.className = 'tf-reader-content';
  content.innerHTML = DOMPurify.sanitize(article.contentHtml, {
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe'],
    FORBID_ATTR: ['style', 'onerror', 'onclick'],
  });
  // Neutralize autoplay inside the reader.
  for (const video of content.querySelectorAll('video')) {
    video.removeAttribute('autoplay');
    video.setAttribute('controls', '');
  }

  const close = document.createElement('button');
  close.id = 'tf-reader-close';
  close.setAttribute('aria-label', 'Close reader view (Esc)');
  close.textContent = '✕';
  close.addEventListener('click', closeFocusMode);

  const progress = document.createElement('div');
  progress.id = 'tf-reader-progress';
  progress.setAttribute('aria-hidden', 'true');

  inner.append(title, meta, content);
  readerEl.append(progress, close, inner);
  document.documentElement.appendChild(readerEl);

  previousOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';

  scrollHandler = () => {
    if (!readerEl) return;
    const max = readerEl.scrollHeight - readerEl.clientHeight;
    const pct = max > 0 ? (readerEl.scrollTop / max) * 100 : 0;
    progress.style.width = `${pct}%`;
  };
  readerEl.addEventListener('scroll', scrollHandler, { passive: true });

  keyHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      closeFocusMode();
    }
  };
  document.addEventListener('keydown', keyHandler, true);

  close.focus();
  return true;
}

export function toggleFocusMode(settings: Settings): void {
  if (isFocusModeActive()) closeFocusMode();
  else openFocusMode(settings);
}
