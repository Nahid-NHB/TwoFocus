import type { Settings } from '@/lib/types';
import { splitSentences } from '@/ai/extractive';

/**
 * Text-to-speech engine. Reads the article (or selection) sentence by
 * sentence, highlighting the sentence being spoken via the CSS Custom
 * Highlight API (no DOM mutation).
 */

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

const HIGHLIGHT_NAME = 'tf-speaking';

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

function pickVoice(settings: Settings): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  if (settings.tts.voiceURI) {
    const chosen = voices.find((v) => v.voiceURI === settings.tts.voiceURI);
    if (chosen) return chosen;
  }
  return voices.find((v) => v.default) ?? voices[0] ?? null;
}

function speakNext(): void {
  if (!speaking || index >= queue.length) {
    stopReading();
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
    speakNext();
  };
  utterance.onerror = () => {
    index++;
    speakNext();
  };
  speechSynthesis.speak(utterance);
}

export function readPage(settings: Settings): void {
  stopReading();
  currentSettings = settings;
  queue = collectPageChunks();
  if (queue.length === 0) return;
  index = 0;
  speaking = true;
  paused = false;
  speakNext();
}

export function readSelection(settings: Settings): void {
  const selection = window.getSelection();
  const text = selection?.toString().trim();
  if (!text) {
    readPage(settings);
    return;
  }
  stopReading();
  currentSettings = settings;
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  queue = splitSentences(text).map((sentence) => ({ text: sentence, range: null, block: null }));
  if (queue.length === 0) queue = [{ text, range: null, block: null }];
  if (settings.tts.highlight && range) setHighlight(range);
  index = 0;
  speaking = true;
  paused = false;
  speakNext();
}

export function pauseReading(): void {
  if (speaking && !paused) {
    paused = true;
    speechSynthesis.pause();
  }
}

export function resumeReading(): void {
  if (speaking && paused) {
    paused = false;
    speechSynthesis.resume();
  }
}

export function stopReading(): void {
  speaking = false;
  paused = false;
  queue = [];
  index = 0;
  speechSynthesis.cancel();
  setHighlight(null);
}

export function isReading(): boolean {
  return speaking;
}

export function toggleReading(settings: Settings): void {
  if (speaking) stopReading();
  else if (window.getSelection()?.toString().trim()) readSelection(settings);
  else readPage(settings);
}

/** Small helper for spoken feedback (voice control confirmations). */
export function speakFeedback(text: string, settings: Settings): void {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = Math.min(1.3, settings.tts.rate + 0.1);
  utterance.volume = settings.tts.volume;
  speechSynthesis.speak(utterance);
}
