import type { SummaryStyle } from '@/lib/types';
import { extractiveAnswer, extractiveSummary } from './extractive';

/**
 * AI service. Prefers Chrome's built-in on-device AI (Gemini Nano task
 * APIs) and degrades to a fully offline extractive engine when the
 * device or channel doesn't support it. Nothing ever leaves the device.
 */

export interface AiResult {
  text: string;
  engine: 'chrome-ai' | 'fallback';
  note?: string;
}

const FALLBACK_NOTE =
  'Chrome built-in AI is not available on this device — showing an offline extractive result instead.';

const MAX_INPUT = 12_000;

function trimInput(text: string): string {
  return text.length > MAX_INPUT ? `${text.slice(0, MAX_INPUT)}…` : text;
}

async function summarizerFor(style: SummaryStyle): Promise<SummarizerInstance | null> {
  try {
    if (typeof Summarizer === 'undefined' || !Summarizer) return null;
    const options: SummarizerCreateOptions = {
      type: style === 'bullets' ? 'key-points' : 'tldr',
      length: style === 'detailed' ? 'long' : style === 'concise' ? 'short' : 'medium',
      format: 'plain-text',
    };
    if ((await Summarizer.availability(options)) === 'unavailable') return null;
    return await Summarizer.create(options);
  } catch {
    return null;
  }
}

async function languageModel(system: string): Promise<LanguageModelInstance | null> {
  try {
    if (typeof LanguageModel === 'undefined' || !LanguageModel) return null;
    if ((await LanguageModel.availability()) === 'unavailable') return null;
    return await LanguageModel.create({
      initialPrompts: [{ role: 'system', content: system }],
    });
  } catch {
    return null;
  }
}

export async function summarize(text: string, style: SummaryStyle): Promise<AiResult> {
  const input = trimInput(text);
  const summarizer = await summarizerFor(style);
  if (summarizer) {
    try {
      const out = await summarizer.summarize(input);
      summarizer.destroy();
      return { text: out, engine: 'chrome-ai' };
    } catch {
      summarizer.destroy();
    }
  }
  return { text: extractiveSummary(input, style), engine: 'fallback', note: FALLBACK_NOTE };
}

export async function askPage(pageText: string, question: string): Promise<AiResult> {
  const model = await languageModel(
    'You answer questions about a web page for a reader who may have a cognitive or reading disability. Answer briefly and in plain language, using only the page content provided.',
  );
  if (model) {
    try {
      const out = await model.prompt(
        `PAGE CONTENT:\n${trimInput(pageText)}\n\nQUESTION: ${question}\n\nAnswer:`,
      );
      model.destroy();
      return { text: out, engine: 'chrome-ai' };
    } catch {
      model.destroy();
    }
  }
  return {
    text: extractiveAnswer(pageText, question),
    engine: 'fallback',
    note: FALLBACK_NOTE,
  };
}

export async function explain(text: string): Promise<AiResult> {
  const model = await languageModel(
    'You explain text in simple, plain language for readers with cognitive or reading disabilities. Use short sentences and everyday words.',
  );
  if (model) {
    try {
      const out = await model.prompt(`Explain this simply:\n\n${trimInput(text)}`);
      model.destroy();
      return { text: out, engine: 'chrome-ai' };
    } catch {
      model.destroy();
    }
  }
  return {
    text: extractiveSummary(text, 'concise'),
    engine: 'fallback',
    note: FALLBACK_NOTE,
  };
}

export async function simplify(text: string): Promise<AiResult> {
  const model = await languageModel(
    'Rewrite text at roughly a 5th-grade reading level. Keep the meaning. Use short sentences, active voice, and common words.',
  );
  if (model) {
    try {
      const out = await model.prompt(`Rewrite simply:\n\n${trimInput(text)}`);
      model.destroy();
      return { text: out, engine: 'chrome-ai' };
    } catch {
      model.destroy();
    }
  }
  return {
    text: extractiveSummary(text, 'detailed'),
    engine: 'fallback',
    note: FALLBACK_NOTE,
  };
}

export async function translate(text: string, targetLanguage: string): Promise<AiResult> {
  try {
    if (typeof Translator !== 'undefined' && Translator) {
      let source = 'en';
      if (typeof LanguageDetector !== 'undefined' && LanguageDetector) {
        try {
          const detector = await LanguageDetector.create();
          const [best] = await detector.detect(text.slice(0, 1000));
          if (best) source = best.detectedLanguage;
          detector.destroy();
        } catch {
          // keep default source
        }
      }
      const pair = { sourceLanguage: source, targetLanguage };
      if ((await Translator.availability(pair)) !== 'unavailable') {
        const translator = await Translator.create(pair);
        const out = await translator.translate(trimInput(text));
        translator.destroy();
        return { text: out, engine: 'chrome-ai' };
      }
    }
  } catch {
    // fall through
  }
  return {
    text,
    engine: 'fallback',
    note: 'Translation needs Chrome built-in AI, which is not available on this device.',
  };
}

/** Availability probe for the UI's AI status badge. */
export async function aiAvailability(): Promise<{
  summarizer: boolean;
  prompt: boolean;
  translator: boolean;
}> {
  const safe = async (fn: () => Promise<boolean>) => {
    try {
      return await fn();
    } catch {
      return false;
    }
  };
  return {
    summarizer: await safe(async () =>
      typeof Summarizer !== 'undefined' && !!Summarizer
        ? (await Summarizer.availability()) !== 'unavailable'
        : false,
    ),
    prompt: await safe(async () =>
      typeof LanguageModel !== 'undefined' && !!LanguageModel
        ? (await LanguageModel.availability()) !== 'unavailable'
        : false,
    ),
    translator: await safe(async () =>
      typeof Translator !== 'undefined' && !!Translator
        ? (await Translator.availability({ sourceLanguage: 'en', targetLanguage: 'es' })) !==
          'unavailable'
        : false,
    ),
  };
}
