import type { Settings } from '@/lib/types';

/**
 * Motor accessibility: large click targets, sticky focus outline,
 * skip-to-content link, and a keyboard tab indicator that labels
 * the focused element.
 */

let tabIndicator: HTMLDivElement | null = null;
let keyboardNavActive = false;

function accessibleName(el: Element): string {
  const aria = el.getAttribute('aria-label');
  if (aria) return aria;
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
      .filter(Boolean);
    if (parts.length) return parts.join(' ');
  }
  if (el instanceof HTMLInputElement && el.labels?.length) {
    return el.labels[0]?.textContent?.trim() ?? '';
  }
  const text = (el.textContent ?? '').trim();
  if (text) return text.slice(0, 60);
  if (el instanceof HTMLInputElement) return el.placeholder || el.type;
  return el.tagName.toLowerCase();
}

function moveTabIndicator(): void {
  const el = document.activeElement;
  if (!tabIndicator || !el || el === document.body || el === document.documentElement) {
    tabIndicator?.style.setProperty('display', 'none');
    return;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    tabIndicator.style.display = 'none';
    return;
  }
  tabIndicator.style.display = 'block';
  tabIndicator.style.top = `${rect.top + window.scrollY - 4}px`;
  tabIndicator.style.left = `${rect.left + window.scrollX - 4}px`;
  tabIndicator.style.width = `${rect.width + 8}px`;
  tabIndicator.style.height = `${rect.height + 8}px`;
  const label = tabIndicator.querySelector<HTMLElement>('.tf-tab-label');
  if (label) label.textContent = accessibleName(el);
}

function onFocusIn(): void {
  if (keyboardNavActive) moveTabIndicator();
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Tab') {
    keyboardNavActive = true;
    // Wait for focus to land.
    setTimeout(moveTabIndicator, 0);
  }
}

function onPointerDown(): void {
  keyboardNavActive = false;
  tabIndicator?.style.setProperty('display', 'none');
}

function findMainTarget(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('main, [role="main"]') ??
    document.querySelector<HTMLElement>('article') ??
    document.querySelector<HTMLElement>('#content, #main, .content, .main')
  );
}

export function applyMotor(settings: Settings): void {
  const m = settings.motor;
  const html = document.documentElement;

  html.toggleAttribute('data-tf-large-targets', m.largeTargets);
  html.toggleAttribute('data-tf-sticky-focus', m.stickyFocus);

  // Skip link
  let skip = document.getElementById('tf-skip-link') as HTMLAnchorElement | null;
  if (m.skipLink && !skip) {
    const main = findMainTarget();
    if (main) {
      if (!main.id) main.id = 'tf-main-content';
      skip = document.createElement('a');
      skip.id = 'tf-skip-link';
      skip.href = `#${main.id}`;
      skip.textContent = 'Skip to main content';
      skip.addEventListener('click', () => {
        main.setAttribute('tabindex', '-1');
        main.focus();
      });
      document.body.prepend(skip);
    }
  } else if (!m.skipLink && skip) {
    skip.remove();
  }

  // Keyboard tab indicator
  if (m.keyboardNav && !tabIndicator) {
    tabIndicator = document.createElement('div');
    tabIndicator.id = 'tf-tab-indicator';
    tabIndicator.setAttribute('aria-hidden', 'true');
    tabIndicator.style.display = 'none';
    tabIndicator.innerHTML = '<span class="tf-tab-label"></span>';
    document.documentElement.appendChild(tabIndicator);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
  } else if (!m.keyboardNav && tabIndicator) {
    tabIndicator.remove();
    tabIndicator = null;
    document.removeEventListener('focusin', onFocusIn, true);
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('pointerdown', onPointerDown, true);
  }
}
