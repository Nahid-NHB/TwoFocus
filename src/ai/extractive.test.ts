import { describe, expect, it } from 'vitest';
import { extractiveAnswer, extractiveSummary, splitSentences } from './extractive';

const ARTICLE = `The web is the most important information platform ever built. It reaches billions of people every single day across the planet. Accessibility ensures that people with disabilities can use websites effectively without barriers. Screen readers translate visual interfaces into speech for blind users everywhere. Keyboard navigation matters for people who cannot operate a pointing device at all. Color contrast requirements protect readers with low vision from illegible interfaces. Captions make video content usable for deaf and hard of hearing audiences. Building accessible software is both an ethical duty and a legal requirement in many countries.`;

describe('splitSentences', () => {
  it('splits prose into sentences', () => {
    const sentences = splitSentences(ARTICLE);
    expect(sentences.length).toBeGreaterThan(5);
    expect(sentences[0]).toContain('information platform');
  });

  it('drops fragments that are too short', () => {
    expect(splitSentences('Hi. Ok.')).toEqual([]);
  });
});

describe('extractiveSummary', () => {
  it('returns fewer sentences than the source, in order', () => {
    const summary = extractiveSummary(ARTICLE, 'concise');
    expect(splitSentences(summary).length).toBeLessThanOrEqual(3);
    expect(ARTICLE.indexOf(summary.split('.')[0]!)).toBeGreaterThanOrEqual(0);
  });

  it('formats bullet summaries', () => {
    const summary = extractiveSummary(ARTICLE, 'bullets');
    expect(summary.startsWith('• ')).toBe(true);
    expect(summary.split('\n').length).toBeGreaterThan(1);
  });

  it('handles empty-ish input', () => {
    expect(extractiveSummary('short', 'concise')).toBe('short');
  });
});

describe('extractiveAnswer', () => {
  it('finds sentences overlapping the question', () => {
    const answer = extractiveAnswer(ARTICLE, 'What do screen readers do?');
    expect(answer.toLowerCase()).toContain('screen readers');
  });

  it('admits when nothing matches', () => {
    const answer = extractiveAnswer(ARTICLE, 'zebra quantum spaghetti');
    expect(answer).toContain('could not find');
  });
});
