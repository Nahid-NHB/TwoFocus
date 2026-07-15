import type { A11yReport } from '@/lib/types';

/**
 * Lightweight accessibility audit for the current page — a quick,
 * client-side heuristic score (not a substitute for a full audit).
 */

export function auditPage(): A11yReport {
  const issues: { label: string; count: number }[] = [];
  let penalty = 0;

  const imgs = [...document.querySelectorAll('img')];
  const missingAlt = imgs.filter(
    (img) => !img.hasAttribute('alt') && img.getAttribute('role') !== 'presentation',
  ).length;
  if (missingAlt > 0) {
    issues.push({ label: 'Images missing alt text', count: missingAlt });
    penalty += Math.min(20, missingAlt * 3);
  }

  const inputs = [
    ...document.querySelectorAll<HTMLInputElement>(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea',
    ),
  ];
  const unlabeled = inputs.filter(
    (el) =>
      !el.labels?.length &&
      !el.getAttribute('aria-label') &&
      !el.getAttribute('aria-labelledby') &&
      !el.getAttribute('title'),
  ).length;
  if (unlabeled > 0) {
    issues.push({ label: 'Form fields without labels', count: unlabeled });
    penalty += Math.min(20, unlabeled * 4);
  }

  const emptyLinks = [...document.querySelectorAll('a[href]')].filter(
    (a) =>
      !(a.textContent ?? '').trim() &&
      !a.getAttribute('aria-label') &&
      !a.querySelector('img[alt]'),
  ).length;
  if (emptyLinks > 0) {
    issues.push({ label: 'Links without accessible text', count: emptyLinks });
    penalty += Math.min(15, emptyLinks * 3);
  }

  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')];
  if (headings.length === 0) {
    issues.push({ label: 'No headings on page', count: 1 });
    penalty += 10;
  } else {
    let skips = 0;
    let prev = 0;
    for (const h of headings) {
      const level = Number(h.tagName[1]);
      if (prev > 0 && level > prev + 1) skips++;
      prev = level;
    }
    if (skips > 0) {
      issues.push({ label: 'Skipped heading levels', count: skips });
      penalty += Math.min(10, skips * 2);
    }
  }

  if (!document.querySelector('main, [role="main"]')) {
    issues.push({ label: 'No main landmark', count: 1 });
    penalty += 8;
  }

  if (!document.documentElement.lang) {
    issues.push({ label: 'Page language not declared', count: 1 });
    penalty += 8;
  }

  const positiveTabIndex = document.querySelectorAll(
    '[tabindex]:not([tabindex="0"]):not([tabindex="-1"])',
  ).length;
  if (positiveTabIndex > 0) {
    issues.push({ label: 'Positive tabindex values', count: positiveTabIndex });
    penalty += Math.min(8, positiveTabIndex * 2);
  }

  return { score: Math.max(0, 100 - penalty), issues };
}
