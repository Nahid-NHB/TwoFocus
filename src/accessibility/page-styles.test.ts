import { describe, expect, it } from 'vitest';
import { installChromeMock } from '@/test/chrome-mock';

installChromeMock();

const { buildVisionCss } = await import('./page-styles');
const { DEFAULT_SETTINGS } = await import('@/lib/defaults');
const { deepMerge } = await import('@/utils');
type SettingsPatch = Parameters<typeof deepMerge<typeof DEFAULT_SETTINGS>>[1];

const withVision = (patch: SettingsPatch) => deepMerge(DEFAULT_SETTINGS, patch);

describe('buildVisionCss', () => {
  it('emits nothing destructive for default settings', () => {
    const css = buildVisionCss(DEFAULT_SETTINGS);
    expect(css).not.toContain('font-size');
    expect(css).not.toContain('filter:');
    expect(css).not.toContain('cursor:');
  });

  it('scales root font size', () => {
    const css = buildVisionCss(withVision({ vision: { textScale: 150 } }));
    expect(css).toContain('font-size: 150%');
  });

  it('injects the OpenDyslexic font face from the extension bundle', () => {
    const css = buildVisionCss(withVision({ vision: { dyslexicFont: true } }));
    expect(css).toContain("font-family: 'OpenDyslexic'");
    expect(css).toContain('chrome-extension://test-id/fonts/');
  });

  it('composes root filters (contrast + color filter + brightness)', () => {
    const css = buildVisionCss(
      withVision({ vision: { highContrast: true, colorFilter: 'protanopia', brightness: 70 } }),
    );
    expect(css).toMatch(/filter: contrast\(1\.25\).*url\(#tf-protanopia\).*brightness\(0\.7\)/);
  });

  it('inverts page and re-inverts media for dark theme', () => {
    const css = buildVisionCss(withVision({ vision: { pageTheme: 'dark' } }));
    expect(css).toContain('invert(1) hue-rotate(180deg)');
    expect(css).toMatch(/img, picture, video/);
  });

  it('hides images without breaking layout', () => {
    const css = buildVisionCss(withVision({ vision: { hideImages: true } }));
    expect(css).toContain('visibility: hidden');
  });
});
