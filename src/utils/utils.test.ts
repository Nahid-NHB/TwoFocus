import { describe, expect, it, vi } from 'vitest';
import {
  clamp,
  countWords,
  deepMerge,
  debounce,
  estimateReadingMinutes,
  formatClock,
  formatDuration,
  hostMatches,
  isoDate,
} from './index';

describe('deepMerge', () => {
  it('merges nested objects immutably', () => {
    const base = { a: 1, nested: { x: 1, y: 2 } };
    const out = deepMerge(base, { nested: { y: 3 } });
    expect(out).toEqual({ a: 1, nested: { x: 1, y: 3 } });
    expect(base.nested.y).toBe(2);
  });

  it('replaces arrays instead of concatenating', () => {
    const out = deepMerge({ list: [1, 2] }, { list: [3] });
    expect(out.list).toEqual([3]);
  });

  it('ignores undefined patch values', () => {
    expect(deepMerge({ a: 1 }, { a: undefined })).toEqual({ a: 1 });
    expect(deepMerge({ a: 1 }, undefined)).toEqual({ a: 1 });
  });
});

describe('hostMatches', () => {
  it('matches exact hosts and subdomains', () => {
    expect(hostMatches('https://twitter.com/home', ['twitter.com'])).toBe(true);
    expect(hostMatches('https://www.twitter.com/', ['twitter.com'])).toBe(true);
    expect(hostMatches('https://nottwitter.com/', ['twitter.com'])).toBe(false);
  });

  it('handles wildcard and URL-ish patterns', () => {
    expect(hostMatches('https://news.ycombinator.com', ['*.ycombinator.com'])).toBe(true);
    expect(hostMatches('https://example.com/x', ['https://example.com/path'])).toBe(true);
  });

  it('returns false for invalid urls and empty patterns', () => {
    expect(hostMatches('not a url', ['example.com'])).toBe(false);
    expect(hostMatches('https://example.com', ['', '  '])).toBe(false);
  });
});

describe('formatting', () => {
  it('formats durations', () => {
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(90)).toBe('1m');
    expect(formatDuration(3700)).toBe('1h 1m');
  });

  it('formats clock strings', () => {
    expect(formatClock(65_000)).toBe('01:05');
    expect(formatClock(0)).toBe('00:00');
  });

  it('produces ISO dates', () => {
    expect(isoDate(new Date(2026, 6, 15))).toBe('2026-07-15');
  });
});

describe('reading estimates', () => {
  it('counts words and estimates minutes', () => {
    expect(countWords('  one two   three ')).toBe(3);
    expect(estimateReadingMinutes(220)).toBe(1);
    expect(estimateReadingMinutes(2200)).toBe(10);
  });
});

describe('clamp and debounce', () => {
  it('clamps values', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it('debounces calls', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = debounce(fn, 100);
    d();
    d();
    vi.advanceTimersByTime(99);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
