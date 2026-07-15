import type { Settings } from '@/lib/types';
import { showBanner } from './banner';

/**
 * Seizure protection. Pauses CSS animations, freezes GIFs (canvas
 * snapshot overlaid on the original), and stops autoplaying videos.
 * A dismissible banner explains what was paused.
 */

let observer: MutationObserver | null = null;
let active = false;
let pausedCount = 0;
let bannerShown = false;
let scanTimer: ReturnType<typeof setTimeout> | undefined;

const isGif = (img: HTMLImageElement) =>
  /\.gif($|\?)/i.test(img.currentSrc || img.src) && img.naturalWidth > 24;

function freezeGif(img: HTMLImageElement): void {
  if (img.dataset.tfFrozen || !img.complete || img.naturalWidth === 0) return;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    // Tainted-canvas check: toDataURL throws for cross-origin GIFs.
    const still = canvas.toDataURL('image/png');
    img.dataset.tfFrozen = img.src;
    img.src = still;
    pausedCount++;
  } catch {
    // Cross-origin GIF we can't snapshot — hide its animation instead.
    img.dataset.tfFrozen = img.src;
    img.style.setProperty('visibility', 'hidden', 'important');
    pausedCount++;
  }
}

function unfreezeGif(img: HTMLImageElement): void {
  const original = img.dataset.tfFrozen;
  if (!original) return;
  img.src = original;
  img.style.removeProperty('visibility');
  delete img.dataset.tfFrozen;
}

function pauseVideo(video: HTMLVideoElement): void {
  if (video.dataset.tfPausedByGuard) return;
  video.autoplay = false;
  video.removeAttribute('autoplay');
  if (!video.paused && (video.muted || video.currentTime < 3)) {
    video.pause();
    video.dataset.tfPausedByGuard = '1';
    pausedCount++;
  }
}

function scan(settings: Settings): void {
  const s = settings.seizure;
  if (s.freezeGifs) {
    for (const img of document.querySelectorAll<HTMLImageElement>('img')) {
      if (isGif(img)) {
        if (img.complete) freezeGif(img);
        else img.addEventListener('load', () => active && freezeGif(img), { once: true });
      }
    }
  }
  if (s.blockAutoplay) {
    for (const video of document.querySelectorAll<HTMLVideoElement>('video')) {
      pauseVideo(video);
    }
  }
  if (s.showBanner && pausedCount > 0 && !bannerShown) {
    bannerShown = true;
    showBanner(
      `Seizure protection paused ${pausedCount} moving element${pausedCount === 1 ? '' : 's'} on this page.`,
      'shield',
    );
  }
}

export function applySeizureGuard(settings: Settings): void {
  const s = settings.seizure;
  const enable = s.enabled;
  document.documentElement.toggleAttribute('data-tf-pause-animations', enable && s.pauseAnimations);

  if (enable && !active) {
    active = true;
    scan(settings);
    observer = new MutationObserver(() => {
      // Debounce bursts of DOM churn into one scan.
      clearTimeout(scanTimer);
      scanTimer = setTimeout(() => active && scan(settings), 400);
    });
    observer.observe(document.body ?? document.documentElement, {
      childList: true,
      subtree: true,
    });
  } else if (!enable && active) {
    active = false;
    observer?.disconnect();
    observer = null;
    clearTimeout(scanTimer);
    pausedCount = 0;
    bannerShown = false;
    for (const img of document.querySelectorAll<HTMLImageElement>('img[data-tf-frozen]')) {
      unfreezeGif(img);
    }
    for (const video of document.querySelectorAll<HTMLVideoElement>(
      'video[data-tf-paused-by-guard]',
    )) {
      delete video.dataset.tfPausedByGuard;
    }
  } else if (enable && active) {
    scan(settings);
  }
}
