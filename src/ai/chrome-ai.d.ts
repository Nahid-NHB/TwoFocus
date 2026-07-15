/**
 * Ambient declarations for Chrome's built-in AI task APIs
 * (Summarizer, Prompt, Translator, Rewriter). These ship behind
 * progressive availability, so every call site feature-detects first.
 */

type AIAvailability = 'unavailable' | 'downloadable' | 'downloading' | 'available';

interface AICreateMonitor extends EventTarget {
  addEventListener(
    type: 'downloadprogress',
    listener: (e: ProgressEvent) => void,
    options?: AddEventListenerOptions,
  ): void;
}

interface AICreateOptions {
  monitor?: (m: AICreateMonitor) => void;
  signal?: AbortSignal;
}

interface SummarizerCreateOptions extends AICreateOptions {
  type?: 'tldr' | 'key-points' | 'teaser' | 'headline';
  format?: 'plain-text' | 'markdown';
  length?: 'short' | 'medium' | 'long';
  sharedContext?: string;
}

interface SummarizerInstance {
  summarize(text: string, options?: { context?: string }): Promise<string>;
  destroy(): void;
}

interface LanguageModelCreateOptions extends AICreateOptions {
  initialPrompts?: { role: 'system' | 'user' | 'assistant'; content: string }[];
  temperature?: number;
  topK?: number;
}

interface LanguageModelInstance {
  prompt(input: string, options?: { signal?: AbortSignal }): Promise<string>;
  destroy(): void;
}

interface TranslatorCreateOptions extends AICreateOptions {
  sourceLanguage: string;
  targetLanguage: string;
}

interface TranslatorInstance {
  translate(text: string): Promise<string>;
  destroy(): void;
}

interface LanguageDetectorInstance {
  detect(text: string): Promise<{ detectedLanguage: string; confidence: number }[]>;
  destroy(): void;
}

declare const Summarizer:
  | {
      availability(options?: SummarizerCreateOptions): Promise<AIAvailability>;
      create(options?: SummarizerCreateOptions): Promise<SummarizerInstance>;
    }
  | undefined;

declare const LanguageModel:
  | {
      availability(): Promise<AIAvailability>;
      create(options?: LanguageModelCreateOptions): Promise<LanguageModelInstance>;
    }
  | undefined;

declare const Translator:
  | {
      availability(options: {
        sourceLanguage: string;
        targetLanguage: string;
      }): Promise<AIAvailability>;
      create(options: TranslatorCreateOptions): Promise<TranslatorInstance>;
    }
  | undefined;

declare const LanguageDetector:
  | {
      availability(): Promise<AIAvailability>;
      create(options?: AICreateOptions): Promise<LanguageDetectorInstance>;
    }
  | undefined;
