import { Readability } from '@mozilla/readability';
import type { PageContent } from '@/lib/types';
import { countWords } from '@/utils';

/**
 * Article extraction shared by Focus Mode, TTS, and the AI layer.
 * Runs Readability on a cloned document so the live page is untouched.
 */

export interface ExtractedArticle {
  title: string;
  byline: string;
  /** Sanitize before injecting anywhere. */
  contentHtml: string;
  text: string;
  wordCount: number;
}

export function extractArticle(): ExtractedArticle | null {
  try {
    const clone = document.cloneNode(true) as Document;
    const article = new Readability(clone, { keepClasses: false }).parse();
    if (!article || !article.textContent || article.textContent.trim().length < 200) return null;
    return {
      title: article.title ?? document.title,
      byline: article.byline ?? '',
      contentHtml: article.content ?? '',
      text: article.textContent.trim(),
      wordCount: countWords(article.textContent),
    };
  } catch {
    return null;
  }
}

/** Fallback plain-text scrape when Readability finds no article. */
export function fallbackText(): string {
  const main =
    document.querySelector('main, [role="main"], article') ??
    document.body ??
    document.documentElement;
  return (main.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60_000);
}

export function getPageContent(): PageContent {
  const article = extractArticle();
  const text = article?.text ?? fallbackText();
  return {
    url: location.href,
    title: article?.title ?? document.title,
    text,
    selection: window.getSelection()?.toString() ?? '',
    lang: document.documentElement.lang || 'en',
    wordCount: countWords(text),
  };
}
