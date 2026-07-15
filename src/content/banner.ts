/**
 * Toast/banner notifications rendered in a shadow root so page CSS
 * can't leak in. Used for seizure warnings, voice feedback, etc.
 */

let host: HTMLElement | null = null;
let shadow: ShadowRoot | null = null;

const ICONS: Record<string, string> = {
  shield:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M12 11v5"/></svg>',
};

function ensureRoot(): ShadowRoot {
  if (shadow) return shadow;
  host = document.createElement('div');
  host.id = 'tf-banner-host';
  host.style.cssText = 'all:initial; position:fixed; z-index:2147483647;';
  shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    .stack {
      position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
      display: flex; flex-direction: column; gap: 8px; z-index: 2147483647;
      font-family: system-ui, sans-serif;
    }
    .banner {
      display: flex; align-items: center; gap: 10px;
      background: rgba(23, 23, 30, 0.92); color: #f4f4f6;
      backdrop-filter: blur(8px);
      border: 1px solid rgba(255,255,255,0.14);
      border-radius: 12px; padding: 10px 14px;
      font-size: 14px; line-height: 1.4; max-width: 480px;
      box-shadow: 0 8px 30px rgba(0,0,0,0.35);
      animation: slide-in 220ms ease-out;
    }
    @media (prefers-reduced-motion: reduce) { .banner { animation: none; } }
    @keyframes slide-in { from { opacity: 0; transform: translateY(-8px); } }
    .banner svg { width: 20px; height: 20px; flex: none; color: #a5b4fc; }
    .banner button {
      all: unset; cursor: pointer; margin-left: 6px; color: #c7c9d1;
      font-size: 16px; line-height: 1; padding: 6px; border-radius: 6px;
    }
    .banner button:hover { background: rgba(255,255,255,0.12); }
    .banner button:focus-visible { outline: 2px solid #a5b4fc; }
  `;
  const stack = document.createElement('div');
  stack.className = 'stack';
  stack.setAttribute('role', 'status');
  stack.setAttribute('aria-live', 'polite');
  shadow.append(style, stack);
  document.documentElement.appendChild(host);
  return shadow;
}

export function showBanner(message: string, icon: keyof typeof ICONS = 'info', ms = 6000): void {
  const root = ensureRoot();
  const stack = root.querySelector('.stack');
  if (!stack) return;
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.innerHTML = `${ICONS[icon] ?? ICONS.info}<span></span><button aria-label="Dismiss">✕</button>`;
  banner.querySelector('span')!.textContent = message;
  const close = () => banner.remove();
  banner.querySelector('button')!.addEventListener('click', close);
  stack.appendChild(banner);
  if (ms > 0) setTimeout(close, ms);
}
