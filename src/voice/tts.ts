import type { Settings } from '@/lib/types';
import { splitSentences } from '@/ai/extractive';

/**
 * Text-to-speech engine. Reads the article (or selection) sentence by
 * sentence, highlighting the sentence being spoken via the CSS Custom
 * Highlight API (no DOM mutation).
 *
 * A small subscriber interface (TtsEvents) lets UI surfaces — the
 * floating mini-player, the popup, the side panel, and any other
 * listener — keep their controls in sync without each one having to
 * poll the engine state.
 */

export type TtsSource =
  | { kind: 'page'; title: string; url: string }
  | { kind: 'selection'; title: string; url: string };

export interface TtsState {
  /** True when the engine has something queued (playing or paused). */
  active: boolean;
  /** True when utterances are flowing through speechSynthesis. */
  playing: boolean;
  /** True when the user has paused. */
  paused: boolean;
  /** Total number of sentences queued. */
  total: number;
  /** Index of the sentence currently being spoken (0-based). */
  index: number;
  /** Source the engine is currently reading, if any. */
  source: TtsSource | null;
  /** Current speech rate (1 = normal). Mirrored from settings. */
  rate: number;
  /** Epoch ms when the sleep timer ends (0 = none). */
  sleepEndsAt: number;
}

export interface TtsEvents {
  state: TtsState;
}

interface SpeechChunk {
  text: string;
  /** Range to highlight; null for selection-only reads. */
  range: Range | null;
  block: Element | null;
}

let queue: SpeechChunk[] = [];
let index = 0;
let speaking = false;
let paused = false;
let currentSettings: Settings | null = null;
let currentSource: TtsSource | null = null;
let sleepEndsAt = 0;
let sleepTimer: ReturnType<typeof setTimeout> | null = null;

const HIGHLIGHT_NAME = 'tf-speaking';
const subscribers = new Set<(state: TtsState) => void>();
const completionListeners = new Set<(url: string) => void>();

function emit(): void {
  const state = snapshot();
  for (const fn of subscribers) fn(state);
}

export function subscribeTts(fn: (state: TtsState) => void): () => void {
  subscribers.add(fn);
  fn(snapshot());
  return () => subscribers.delete(fn);
}

/** Notify listeners when read-aloud reaches the end of its queue
 *  (natural completion, not user-initiated stop). The background uses
 *  this to mark the URL as listened. */
export function subscribeTtsCompletion(fn: (url: string) => void): () => void {
  completionListeners.add(fn);
  return () => completionListeners.delete(fn);
}

function fireCompletion(url: string): void {
  for (const fn of completionListeners) fn(url);
}

export function snapshot(): TtsState {
  return {
    active: speaking,
    playing: speaking && !paused,
    paused,
    total: queue.length,
    index,
    source: currentSource,
    rate: currentSettings?.tts.rate ?? 1,
    sleepEndsAt,
  };
}

function supportsHighlights(): boolean {
  return typeof CSS !== 'undefined' && 'highlights' in CSS;
}

function setHighlight(range: Range | null): void {
  if (!supportsHighlights()) return;
  CSS.highlights.delete(HIGHLIGHT_NAME);
  if (range) {
    CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(range));
  }
}

/** Map sentence character offsets inside a block to a DOM Range. */
function rangesForBlock(block: Element): SpeechChunk[] {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const nodes: { node: Text; start: number }[] = [];
  let text = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text;
    nodes.push({ node: t, start: text.length });
    text += t.data;
  }
  const locate = (offset: number): [Text, number] | null => {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const entry = nodes[i]!;
      if (offset >= entry.start) {
        return [entry.node, Math.min(offset - entry.start, entry.node.data.length)];
      }
    }
    return null;
  };
  const chunks: SpeechChunk[] = [];
  let cursor = 0;
  for (const sentence of splitSentences(text)) {
    const at = text.indexOf(sentence, cursor);
    if (at === -1) continue;
    cursor = at + sentence.length;
    const startLoc = locate(at);
    const endLoc = locate(at + sentence.length);
    let range: Range | null = null;
    if (startLoc && endLoc) {
      try {
        range = document.createRange();
        range.setStart(startLoc[0], startLoc[1]);
        range.setEnd(endLoc[0], endLoc[1]);
      } catch {
        range = null;
      }
    }
    chunks.push({ text: sentence, range, block });
  }
  // A block whose text produced no sentence (short headings etc.)
  if (chunks.length === 0 && text.trim().length > 0) {
    chunks.push({ text: text.trim(), range: null, block });
  }
  return chunks;
}

function collectPageChunks(): SpeechChunk[] {
  const reader = document.querySelector('#tf-reader .tf-reader-content');
  const scope = reader ?? document.querySelector('main, [role="main"], article') ?? document.body;
  if (!scope) return [];
  const blocks = scope.querySelectorAll<HTMLElement>(
    'h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption, td',
  );
  const chunks: SpeechChunk[] = [];
  const seen = new Set<Element>();
  for (const block of blocks) {
    if (seen.has(block) || block.closest('[aria-hidden="true"], nav, footer, script, style')) {
      continue;
    }
    if ((block.textContent ?? '').trim().length < 3) continue;
    // Skip nested blocks (li > p) — take the innermost only.
    if (block.querySelector('p, li')) continue;
    seen.add(block);
    chunks.push(...rangesForBlock(block));
  }
  return chunks;
}

function collectFromElement(root: Element): SpeechChunk[] {
  return rangesForBlock(root);
}

function pickVoice(settings: Settings): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  if (settings.tts.voiceURI) {
    const chosen = voices.find((v) => v.voiceURI === settings.tts.voiceURI);
    if (chosen) return chosen;
  }
  return voices.find((v) => v.default) ?? voices[0] ?? null;
}

function clearSleepTimer(): void {
  if (sleepTimer) {
    clearTimeout(sleepTimer);
    sleepTimer = null;
  }
  sleepEndsAt = 0;
}

function speakNext(): void {
  if (!speaking || index >= queue.length) {
    const completedUrl = currentSource?.url ?? null;
    stopReading();
    if (completedUrl) fireCompletion(completedUrl);
    return;
  }
  const chunk = queue[index]!;
  const settings = currentSettings;
  const utterance = new SpeechSynthesisUtterance(chunk.text);
  if (settings) {
    utterance.rate = settings.tts.rate;
    utterance.pitch = settings.tts.pitch;
    utterance.volume = settings.tts.volume;
    const voice = pickVoice(settings);
    if (voice) utterance.voice = voice;
    if (settings.tts.highlight && chunk.range) {
      setHighlight(chunk.range);
    }
  }
  chunk.block?.scrollIntoView({ block: 'center', behavior: 'auto' });
  utterance.onend = () => {
    index++;
    emit();
    speakNext();
  };
  utterance.onerror = () => {
    index++;
    emit();
    speakNext();
  };
  speechSynthesis.speak(utterance);
  emit();
}

export function readPage(settings: Settings, startAt?: number): void {
  stopReading();
  currentSettings = settings;
  queue = collectPageChunks();
  if (queue.length === 0) return;
  index = clampIndex(startAt ?? 0, queue.length);
  currentSource = { kind: 'page', title: document.title, url: location.href };
  speaking = true;
  paused = false;
  speakNext();
}

/**
 * Read from a specific DOM element (paragraph, heading, etc.). Used by
 * "Read from here" — pass the element the user clicked or selected.
 */
export function readFromElement(el: Element, settings: Settings): void {
  stopReading();
  currentSettings = settings;
  queue = collectFromElement(el);
  if (queue.length === 0) return;
  index = 0;
  currentSource = { kind: 'page', title: document.title, url: location.href };
  speaking = true;
  paused = false;
  speakNext();
}

export function readSelection(settings: Settings, startAt?: number): void {
  const selection = window.getSelection();
  const text = selection?.toString().trim();
  if (!text) {
    readPage(settings, startAt);
    return;
  }
  stopReading();
  currentSettings = settings;
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  queue = splitSentences(text).map((sentence) => ({ text: sentence, range: null, block: null }));
  if (queue.length === 0) queue = [{ text, range: null, block: null }];
  if (settings.tts.highlight && range) setHighlight(range);
  index = clampIndex(startAt ?? 0, queue.length);
  currentSource = { kind: 'selection', title: document.title, url: location.href };
  speaking = true;
  paused = false;
  speakNext();
}

export function pauseReading(): void {
  if (speaking && !paused) {
    paused = true;
    speechSynthesis.pause();
    emit();
  }
}

export function resumeReading(): void {
  if (speaking && paused) {
    paused = false;
    speechSynthesis.resume();
    emit();
  }
}

export function stopReading(): void {
  const wasActive = speaking;
  speaking = false;
  paused = false;
  queue = [];
  index = 0;
  currentSource = null;
  clearSleepTimer();
  speechSynthesis.cancel();
  setHighlight(null);
  if (wasActive) emit();
}

/** Returns true if the engine is currently producing speech. Used by
 *  the content script to detect a natural completion (active → idle
 *  without an explicit stop). */
export function isActivelyReading(): boolean {
  return speaking && !paused;
}

export function isReading(): boolean {
  return speaking;
}

export function toggleReading(settings: Settings): void {
  if (speaking) stopReading();
  else if (window.getSelection()?.toString().trim()) readSelection(settings);
  else readPage(settings);
}

/** Skip ahead one sentence. */
export function skipNext(): void {
  if (!speaking || index >= queue.length - 1) return;
  speechSynthesis.cancel();
  index++;
  speakNext();
}

/** Skip back one sentence; if we're more than 1s into the current
 *  sentence, just restart it. */
export function skipPrev(): void {
  if (!speaking || index <= 0) return;
  speechSynthesis.cancel();
  index--;
  speakNext();
}

export function jumpTo(targetIndex: number): void {
  if (!speaking || queue.length === 0) return;
  const clamped = clampIndex(targetIndex, queue.length);
  if (clamped === index) return;
  speechSynthesis.cancel();
  index = clamped;
  speakNext();
}

/** Update the rate immediately and re-queue the current sentence. */
export function setRate(settings: Settings, rate: number): void {
  if (currentSettings) {
    currentSettings = { ...currentSettings, tts: { ...currentSettings.tts, rate } };
  } else {
    currentSettings = settings;
  }
  if (speaking) {
    speechSynthesis.cancel();
    speakNext();
  }
  emit();
}

/** Set a sleep timer. Pass 0 / undefined to cancel. */
export function setSleepTimer(minutes: number): void {
  clearSleepTimer();
  if (minutes <= 0) {
    emit();
    return;
  }
  sleepEndsAt = Date.now() + minutes * 60_000;
  sleepTimer = setTimeout(
    () => {
      sleepEndsAt = 0;
      sleepTimer = null;
      stopReading();
      emit();
    },
    minutes * 60_000,
  );
  emit();
}

function clampIndex(value: number, total: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(total - 1, Math.max(0, Math.floor(value)));
}

/** Small helper for spoken feedback (voice control confirmations). */
export function speakFeedback(text: string, settings: Settings): void {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = Math.min(1.3, settings.tts.rate + 0.1);
  utterance.volume = settings.tts.volume;
  speechSynthesis.speak(utterance);
}
