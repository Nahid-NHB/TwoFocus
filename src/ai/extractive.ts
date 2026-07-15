/**
 * Offline extractive summarizer used when Chrome's built-in AI is not
 * available. Frequency-scored sentence extraction — no network, no models.
 */

const STOP_WORDS = new Set(
  (
    'a,an,the,and,or,but,if,then,so,of,in,on,at,to,for,from,by,with,about,as,into,than,' +
    'is,are,was,were,be,been,being,am,do,does,did,have,has,had,will,would,can,could,' +
    'shall,should,may,might,must,it,its,this,that,these,those,he,she,they,them,his,her,' +
    'their,we,us,our,you,your,i,me,my,not,no,yes,also,just,very,more,most,such,other'
  ).split(','),
);

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z"'“(0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20 && s.length < 600);
}

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z'-]+/g) ?? []).filter((w) => !STOP_WORDS.has(w));
}

function scoreSentences(sentences: string[]): { sentence: string; index: number; score: number }[] {
  const freq = new Map<string, number>();
  for (const s of sentences) {
    for (const w of tokenize(s)) freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  return sentences.map((sentence, index) => {
    const words = tokenize(sentence);
    const total = words.reduce((sum, w) => sum + (freq.get(w) ?? 0), 0);
    // Normalize so long sentences don't automatically win; favor the lede.
    const positionBoost = index === 0 ? 1.25 : index < 3 ? 1.1 : 1;
    return { sentence, index, score: (total / Math.max(6, words.length)) * positionBoost };
  });
}

export function extractiveSummary(text: string, style: 'concise' | 'detailed' | 'bullets'): string {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return text.slice(0, 400);
  const count = style === 'concise' ? 3 : style === 'bullets' ? 5 : 7;
  const top = scoreSentences(sentences)
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .sort((a, b) => a.index - b.index)
    .map((s) => s.sentence);
  return style === 'bullets' ? top.map((s) => `• ${s}`).join('\n') : top.join(' ');
}

/** Keyword-overlap answer extraction for "ask the page" fallback. */
export function extractiveAnswer(text: string, question: string): string {
  const sentences = splitSentences(text);
  const qWords = new Set(tokenize(question));
  if (sentences.length === 0 || qWords.size === 0) {
    return 'I could not find an answer on this page.';
  }
  const scored = sentences
    .map((sentence, index) => {
      const overlap = tokenize(sentence).filter((w) => qWords.has(w)).length;
      return { sentence, index, overlap };
    })
    .filter((s) => s.overlap > 0)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, 3)
    .sort((a, b) => a.index - b.index);
  if (scored.length === 0) return 'I could not find an answer on this page.';
  return scored.map((s) => s.sentence).join(' ');
}
