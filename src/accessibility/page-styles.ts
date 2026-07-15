import type { ColorFilter, Settings } from '@/lib/types';

/**
 * Vision engine. Translates vision settings into one injected <style>
 * element plus an SVG <filter> palette for color-blindness support.
 * Idempotent: every call recomputes from the full settings object.
 */

const STYLE_ID = 'tf-vision-styles';
const SVG_ID = 'tf-color-filters';

/** Color matrices adapted from the standard Machado/Brettel approximations. */
const FILTER_MATRICES: Record<Exclude<ColorFilter, 'none'>, string> = {
  protanopia: '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0',
  deuteranopia: '0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0',
  tritanopia: '0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0',
  achromatopsia: '0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0',
};

const BIG_CURSOR_DEFAULT =
  `url("data:image/svg+xml;utf8,` +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 24 24'><path d='M5 2l14 10.5-6.2 1.1 3.4 6.6-3 1.5-3.4-6.6L5 19.5z' fill='black' stroke='white' stroke-width='1.4'/></svg>`,
  ) +
  `") 4 2, auto`;

const BIG_CURSOR_POINTER =
  `url("data:image/svg+xml;utf8,` +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 24 24'><path d='M9 2v10.3l-2.6-2.1-1.9 1.6L10 17h9.5l1.6-6.6-6.6-2V2z' fill='black' stroke='white' stroke-width='1.4'/></svg>`,
  ) +
  `") 10 2, pointer`;

function ensureSvgFilters(): void {
  if (document.getElementById(SVG_ID)) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = SVG_ID;
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none';
  let defs = '';
  for (const [name, matrix] of Object.entries(FILTER_MATRICES)) {
    defs += `<filter id="tf-${name}"><feColorMatrix type="matrix" values="${matrix}"/></filter>`;
  }
  svg.innerHTML = `<defs>${defs}</defs>`;
  document.documentElement.appendChild(svg);
}

function fontFaceCss(): string {
  const woff = (file: string) => chrome.runtime.getURL(`fonts/${file}`);
  return `
@font-face {
  font-family: 'OpenDyslexic';
  src: url('${woff('opendyslexic-latin-400-normal.woff2')}') format('woff2');
  font-weight: 400; font-style: normal; font-display: swap;
}
@font-face {
  font-family: 'OpenDyslexic';
  src: url('${woff('opendyslexic-latin-700-normal.woff2')}') format('woff2');
  font-weight: 700; font-style: normal; font-display: swap;
}
@font-face {
  font-family: 'OpenDyslexic';
  src: url('${woff('opendyslexic-latin-400-italic.woff2')}') format('woff2');
  font-weight: 400; font-style: italic; font-display: swap;
}`;
}

export function buildVisionCss(settings: Settings): string {
  const v = settings.vision;
  const rules: string[] = [];
  const rootFilters: string[] = [];

  if (v.textScale !== 100) {
    rules.push(`html { font-size: ${v.textScale}% !important; }`);
  }

  if (v.dyslexicFont) {
    rules.push(fontFaceCss());
    rules.push(
      `body, body :not(i):not(pre):not(code):not(kbd):not(samp):not([class*="icon"]):not([class*="fa-"]):not([class*="material"]) {
        font-family: 'OpenDyslexic', Verdana, sans-serif !important;
        letter-spacing: 0.01em;
      }`,
    );
  }

  if (v.highContrast) {
    rootFilters.push('contrast(1.25) saturate(1.15)');
    rules.push(
      `a, a * { text-decoration: underline !important; }`,
      `* { text-shadow: none !important; }`,
    );
  }

  if (v.pageTheme === 'dark') {
    rootFilters.push('invert(1) hue-rotate(180deg)');
    rules.push(
      `img, picture, video, canvas, iframe, svg image, [style*="background-image"] {
        filter: invert(1) hue-rotate(180deg) !important;
      }`,
      `html { background: #fff; }`,
    );
  } else if (v.pageTheme === 'light') {
    rules.push(
      `html, body { background: #ffffff !important; color: #16181d !important; }`,
      `body :is(main, article, section, div, p, li, td, th, span, h1, h2, h3, h4, h5, h6) {
        background-color: transparent !important; color: inherit !important;
      }`,
      `a, a * { color: #1d4ed8 !important; }`,
    );
  }

  if (v.colorFilter !== 'none') {
    rootFilters.push(`url(#tf-${v.colorFilter})`);
  }

  if (v.brightness !== 100) {
    rootFilters.push(`brightness(${v.brightness / 100})`);
  }

  if (rootFilters.length > 0) {
    rules.push(`html { filter: ${rootFilters.join(' ')} !important; }`);
  }

  if (v.hideImages) {
    rules.push(
      `img, picture, svg image, video, [role="img"] { visibility: hidden !important; }`,
      `* { background-image: none !important; }`,
    );
  }

  if (v.bigCursor) {
    rules.push(
      `*, html, body { cursor: ${BIG_CURSOR_DEFAULT} !important; }`,
      `a, button, [role="button"], [role="link"], label, select, summary,
       input[type="checkbox"], input[type="radio"], input[type="submit"] {
         cursor: ${BIG_CURSOR_POINTER} !important;
       }`,
    );
  }

  rules.push(`#tf-reader { --tf-reader-scale: ${Math.max(0.8, v.textScale / 100)}; }`);
  return rules.join('\n');
}

export function applyVisionStyles(settings: Settings): void {
  ensureSvgFilters();
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.documentElement.appendChild(style);
  }
  style.textContent = buildVisionCss(settings);
}
